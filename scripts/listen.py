"""Listen to the voice clips and write when each word starts and ends.

Optional helper of `create --listen`. Uses faster-whisper (MIT, SYSTRAN) with the Whisper models
(MIT, OpenAI). See docs/HERRAMIENTAS.md.

Usage: python listen.py <manifest.json> <results.json>
Manifest: {"model": "small", "language": "es", "items": [{"id": "s1", "file": "s1.16k.wav"}]}
The clips must be 16 kHz mono 16-bit WAV files.
"""

import json
import sys
import wave

import numpy as np
from faster_whisper import WhisperModel


def read(path):
    with wave.open(path, "rb") as clip:
        return np.frombuffer(clip.readframes(clip.getnframes()), np.int16).astype(np.float32) / 32768


def main():
    with open(sys.argv[1], encoding="utf-8") as source:
        job = json.load(source)
    model = WhisperModel(job["model"], device="cpu", compute_type="int8")
    results = {}
    for item in job["items"]:
        segments, _ = model.transcribe(
            read(item["file"]), language=job["language"], word_timestamps=True, condition_on_previous_text=False
        )
        results[item["id"]] = [
            [word.word.strip(), round(float(word.start), 3), round(float(word.end), 3)]
            for segment in segments
            for word in segment.words or []
        ]
    with open(sys.argv[2], "w", encoding="utf-8") as target:
        json.dump(results, target, ensure_ascii=False)


if __name__ == "__main__":
    main()
