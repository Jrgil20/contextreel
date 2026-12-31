"""Batch Kokoro-82M synthesis used by ContextReel.

Loads the ONNX model once and renders every scene in a manifest, instead of paying the model
load cost for every scene. Mirrors HyperFrames' own single-scene synthesis logic so voices,
language handling and long-line retry behave identically.

Usage: python kokoro-batch.py <model.onnx> <voices.bin> <manifest.json> <results.json>
Manifest: {"voice": "ef_dora", "speed": 0.95, "lang": "es", "items": [{"id": "s1", "text": "...", "output": "s1.wav"}]}
Optional limits in the manifest: deadlineSeconds, maxTotalChars, maxChunksPerScene, maxRetryDepth.

Exit codes: 124 when the deadline expires, 65 when an input limit is exceeded. In both cases the
results file holds {"ok": false, "error": {"code": ..., "message": ...}, "results": [...]} and the
caller should not retry the same text scene by scene.
"""

import atexit
import inspect
import json
import os
import re
import shutil
import stat
import sys
import tempfile
import time

import kokoro_onnx
import soundfile as sf


EXIT_DEADLINE = 124
EXIT_LIMIT = 65
# The deadline leaves a margin under the caller's 900 s timeout. A six-minute script has about
# 5,800 characters.
DEFAULT_LIMITS = {
    "deadlineSeconds": 840,
    "maxTotalChars": 20000,
    "maxChunksPerScene": 64,
    "maxRetryDepth": 8,
}
FILE_ATTRIBUTE_REPARSE_POINT = 0x400


class BatchLimitError(Exception):
    def __init__(self, code, message, exit_code=EXIT_LIMIT):
        super().__init__(message)
        self.code = code
        self.exit_code = exit_code


def read_limit(manifest, name):
    value = manifest.get(name)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 < value < float("inf"):
        return DEFAULT_LIMITS[name]
    return value


def check_deadline(deadline):
    if time.monotonic() >= deadline:
        raise BatchLimitError(
            "deadline_exceeded", "Se agotó el tiempo máximo de síntesis de Kokoro.", EXIT_DEADLINE
        )


def is_link_or_reparse(path):
    """True for symlinks and, on Windows, any reparse point (junctions included)."""
    info = os.lstat(path)
    return stat.S_ISLNK(info.st_mode) or bool(
        getattr(info, "st_file_attributes", 0) & FILE_ATTRIBUTE_REPARSE_POINT
    )


def require_real_directory(path):
    if is_link_or_reparse(path) or not stat.S_ISDIR(os.lstat(path).st_mode):
        raise SystemExit(f"Directorio de datos de espeak-ng no seguro (enlace o punto de reanálisis): {path}")


def private_data_base():
    base = os.environ.get("LOCALAPPDATA", "")
    if base and os.path.isabs(base):
        return base
    base = tempfile.mkdtemp(prefix="contextreel-")
    atexit.register(shutil.rmtree, base, True)
    return base


def private_espeak_data(source, base):
    """Copy the espeak-ng data under a per-user directory, refusing redirected paths."""
    parent = base
    for name in ("contextreel", "espeak"):
        parent = os.path.join(parent, name)
        try:
            os.mkdir(parent, 0o700)
        except FileExistsError:
            pass
        require_real_directory(parent)
    target = os.path.join(parent, "espeak-ng-data")
    if not os.path.lexists(target):
        staging = tempfile.mkdtemp(prefix="staging-", dir=parent)
        try:
            data = os.path.join(staging, "data")
            shutil.copytree(source, data)
            try:
                os.rename(data, target)
            except OSError:
                if not os.path.lexists(target):  # otherwise another process won the race
                    raise
        finally:
            shutil.rmtree(staging, ignore_errors=True)
    require_real_directory(target)
    for root, dirs, files in os.walk(target):
        for name in dirs + files:
            if is_link_or_reparse(os.path.join(root, name)):
                raise SystemExit(f"Los datos de espeak-ng contienen un enlace no permitido: {os.path.join(root, name)}")
    return target


def espeak_config_for_long_data_path():
    if os.name != "nt" or "espeak_config" not in inspect.signature(kokoro_onnx.Kokoro.__init__).parameters:
        return {}
    import espeakng_loader
    from kokoro_onnx.config import EspeakConfig

    source = espeakng_loader.get_data_path()
    if len(source) < 200:
        return {}
    return {"espeak_config": EspeakConfig(data_path=private_espeak_data(source, private_data_base()))}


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


def synthesize_scene(model, text, kwargs, deadline, max_depth, max_chunks):
    """Synthesize one scene, splitting it on voice-token overflow within fixed bounds."""
    chunks = []
    rates = set()
    splits = 0

    def visit(value, depth):
        nonlocal splits
        check_deadline(deadline)
        try:
            samples, rate = model.create(value, **kwargs)
        except IndexError as error:
            if not is_voice_token_overflow(error) or len(value) < 2:
                raise
        else:
            check_deadline(deadline)  # one slow call may have crossed it
            chunks.append(samples)
            rates.add(rate)
            return
        if depth >= max_depth:
            raise BatchLimitError("depth_limit", "Una escena requiere demasiados niveles de división para Kokoro.")
        splits += 1
        if splits + 1 > max_chunks:
            raise BatchLimitError("chunk_limit", "Una escena requiere demasiados fragmentos para Kokoro.")
        for part in split_for_retry(value):
            visit(part, depth + 1)

    visit(text, 0)
    if len(rates) != 1:
        raise RuntimeError("Kokoro returned inconsistent sample rates across text chunks")
    if len(chunks) == 1:
        return chunks[0], rates.pop()
    import numpy

    return numpy.concatenate(chunks), rates.pop()


def main():
    started = time.monotonic()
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

    deadline = started + read_limit(manifest, "deadlineSeconds")
    max_depth = read_limit(manifest, "maxRetryDepth")
    max_chunks = read_limit(manifest, "maxChunksPerScene")
    results = []
    supports_lang = False

    def write_results(payload):
        with open(results_path, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, ensure_ascii=False)

    try:
        max_chars = read_limit(manifest, "maxTotalChars")
        total_chars = sum(len(item["text"]) for item in items)
        if total_chars > max_chars:
            raise BatchLimitError(
                "text_too_long", f"El guion tiene {total_chars} caracteres; Kokoro admite hasta {max_chars}."
            )

        model = kokoro_onnx.Kokoro(model_path, voices_path, **espeak_config_for_long_data_path())
        kwargs = {"voice": voice, "speed": speed}
        supports_lang = "lang" in inspect.signature(model.create).parameters
        if lang and supports_lang:
            kwargs["lang"] = lang

        for index, item in enumerate(items):
            output_path = item["output"]
            samples, sample_rate = synthesize_scene(model, item["text"], kwargs, deadline, max_depth, max_chunks)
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
    except BatchLimitError as error:
        write_results({"ok": False, "error": {"code": error.code, "message": str(error)}, "results": results})
        print(str(error), file=sys.stderr, flush=True)
        raise SystemExit(error.exit_code)

    write_results(
        {"ok": True, "voice": voice, "speed": speed, "langApplied": bool(lang and supports_lang), "results": results}
    )


if __name__ == "__main__":
    main()
