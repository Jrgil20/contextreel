"""Batch Kokoro-82M synthesis used by ContextReel.

Loads the ONNX model once and renders every scene in a manifest, instead of paying the model
load cost for every scene. Mirrors HyperFrames' own single-scene synthesis logic so voices,
language handling and long-line retry behave identically.

Usage: python kokoro-batch.py <model.onnx> <voices.bin> <manifest.json> <results.json>
Manifest: {"voice": "ef_dora", "speed": 0.95, "lang": "es", "items": [{"id": "s1", "text": "...", "output": "s1.wav"}]}
"""

import inspect
import json
import os
import re
import shutil
import sys
import tempfile

import kokoro_onnx
import soundfile as sf


def espeak_config_for_long_data_path():
    if os.name != "nt" or "espeak_config" not in inspect.signature(kokoro_onnx.Kokoro.__init__).parameters:
        return {}
    import espeakng_loader
    from kokoro_onnx.config import EspeakConfig

    source = espeakng_loader.get_data_path()
    if len(source) < 200:
        return {}
    target = os.path.join(tempfile.gettempdir(), "hyperframes-espeak-ng-data")
    if not os.path.isdir(target):
        staging = target + "." + str(os.getpid())
        shutil.copytree(source, staging)
        try:
            os.rename(staging, target)
        except OSError:
            shutil.rmtree(staging, ignore_errors=True)
    return {"espeak_config": EspeakConfig(data_path=target)}


def is_voice_token_overflow(error):
    return bool(
        re.search(r"index \d+ is out of bounds for axis 0 with size 510", str(error), re.IGNORECASE)
    )


def split_for_retry(value):
    midpoint = len(value) // 2
    boundaries = [
        index + 1
        for index, char in enumerate(value)
        if (char in "\u3002\uff01\uff1f!?\n" or char.isspace()) and 0 < index < len(value) - 1
    ]
    split_at = min(boundaries, key=lambda index: abs(index - midpoint)) if boundaries else midpoint
    return value[:split_at], value[split_at:]


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")
    if len(sys.argv) != 5:
        raise SystemExit("usage: kokoro-batch.py <model.onnx> <voices.bin> <manifest.json> <results.json>")
    model_path, voices_path, manifest_path, results_path = sys.argv[1:5]
    with open(manifest_path, "r", encoding="utf-8") as handle:
        manifest = json.load(handle)

    voice = manifest["voice"]
    speed = float(manifest.get("speed", 1.0))
    lang = manifest.get("lang", "")
    items = manifest.get("items", [])
    if not items:
        raise SystemExit("empty manifest")

    model = kokoro_onnx.Kokoro(model_path, voices_path, **espeak_config_for_long_data_path())
    kwargs = {"voice": voice, "speed": speed}
    supports_lang = "lang" in inspect.signature(model.create).parameters
    if lang and supports_lang:
        kwargs["lang"] = lang

    def synthesize_text(value):
        try:
            return model.create(value, **kwargs)
        except IndexError as error:
            if not is_voice_token_overflow(error) or len(value) < 2:
                raise
            left, right = split_for_retry(value)
            left_samples, left_rate = synthesize_text(left)
            right_samples, right_rate = synthesize_text(right)
            if left_rate != right_rate:
                raise RuntimeError("Kokoro returned inconsistent sample rates across text chunks")
            samples = list(left_samples)
            samples.extend(right_samples)
            return samples, left_rate

    results = []
    for index, item in enumerate(items):
        text = item["text"]
        output_path = item["output"]
        samples, sample_rate = synthesize_text(text)
        sf.write(output_path, samples, sample_rate)
        duration = len(samples) / sample_rate
        entry = {
            "id": item["id"],
            "output": output_path,
            "sampleRate": sample_rate,
            "durationSeconds": round(duration, 3),
        }
        results.append(entry)
        print(json.dumps({"event": "scene", "index": index + 1, "total": len(items), **entry}), flush=True)

    with open(results_path, "w", encoding="utf-8") as handle:
        json.dump({"ok": True, "voice": voice, "speed": speed, "langApplied": bool(lang and supports_lang), "results": results}, handle, ensure_ascii=False)


if __name__ == "__main__":
    main()
