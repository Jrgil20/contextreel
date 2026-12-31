---
name: contextreel-video
description: "Create, diagnose, inspect, and render audio-first MP4 videos locally with ContextReel and HyperFrames (HTML/CSS/GSAP + Kokoro/ElevenLabs TTS + FFmpeg). Use when the user asks to generate a video, reel, short, social clip, or academic/explainer video from a brief or structured script (crear video, guion.json, brief.json, ContextReel, HyperFrames, presets sociales, safe zones, Kokoro)."
---

# ContextReel Video Production Skill

Operate this ContextReel repository (`.`) through its structured CLI (`--json`) and HyperFrames engine (`hyperframes@0.10.46`, managed exclusively with `pnpm`).

## Fixed Decision Order

1. **Short video (15–75 s, 3–6 scenes)** -> Write or pass a `brief.json` (or CLI flags) to `node src/cli.js create <brief.json> --json`.
2. **Longform / academic / data-driven explainer (> 75 s or custom panels)** -> Author both `brief.json` and structured `guion.json` (`longform: true`, optional `visual` panels `metrics` or `bars`) and run `node src/cli.js create <brief.json> --script <guion.json> --json`.
3. **Custom scene animation / low-level HTML+CSS+GSAP editing** -> Inspect or edit the generated project's `composition/` folder (`index.html` + `compositions/sN.html`) and validate with `pnpm exec hyperframes check --json --no-cache --samples 9` before `pnpm exec hyperframes render`.
4. **Interactive visual form / live SSE studio** -> Start the web studio (`pnpm start` on `127.0.0.1:4317`).

## Core CLI Commands (run from repository root)

> **Important (`pnpm` v12 papercut):** `pnpm doctor` runs pnpm's own package-manager check. Always use `pnpm run doctor` or `node src/cli.js doctor [--json]` to run ContextReel's engine diagnosis.

```bash
# 1. Diagnose engine, FFmpeg, headless Chrome, TTS (Kokoro/ElevenLabs), LLM, and 2026-Q4 presets
node src/cli.js doctor --json

# 2. Render a short video from a brief JSON (with optional social preset)
node src/cli.js create examples/brief-demo-es.json --preset x-feed-landscape --tts kokoro --json

# 3. Render a longform / academic video with structured script and data panels
node src/cli.js create examples/articulo-discord/brief.json \
  --script examples/articulo-discord/guion.json \
  --tts kokoro --tts-speed 0.95 --json

# 4. List generated projects and output paths
node src/cli.js projects --json

# 5. Run unit/server tests and real render integration test (never concurrently with another render)
pnpm test
pnpm test:integration
```

## Social Presets (`2026-Q4` Safe Zones)

Pass `--preset <id>` (add `--extended-duration` if intentionally exceeding standard duration, or `--debug-safe-zones` only when debugging overlays):
- `x-feed-landscape` (16:9, rec <= 120 s)
- `x-feed-square` (1:1, rec <= 120 s)
- `x-vertical` (9:16, rec <= 120 s)
- `instagram-reels` (9:16, rec <= 90 s)
- `tiktok` (9:16, rec <= 60 s / std 180 s)
- `youtube-shorts` (9:16, rec <= 60 s / hard max 180 s)

## HyperFrames Composition & QA Invariants

- **Package manager:** `pnpm` exclusively (never `npm`, `npx`, or `yarn`).
- **Concurrency lock:** HyperFrames serializes renders per user. Never run two renders or `pnpm test:integration` in parallel.
- **Root vs sub-compositions:** `composition/index.html` mounts only `[data-composition-src="compositions/sN.html"]` and `<audio>` clips as direct children; scene markup lives inside `<template>` in `compositions/sN.html`.
- **GSAP rules:** Each sub-composition registers its paused timeline on `window.__timelines[id]`. Never animate the host `.clip` element—only its children. Copy local GSAP from `hyperframes` (`assets/gsap.min.js`); zero CDNs or Google Fonts.
- **Chunked captions:** Toggle fragments via `tl.set(..., { visibility, opacity }, t)` so hidden chunks do not overlap in layout checks.
- **Fix `craft/line_unread`:** Extend scene dwell/reading duration (`READING_TIME_ADDED`), do not speed up TTS.
- **Verification before completion:** Confirm `project.status === "completed"`, `project.summary.checkPassed === true`, `project.video.ok === true`, and inspect `data/projects/<id>/output/video.mp4` with `ffprobe`.
