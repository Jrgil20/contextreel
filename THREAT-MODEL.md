# Threat model: ContextReel
<!-- threat-model-format: 1 -->

## System
ContextReel is a local, audio-first video generator (Node.js ESM) consumed both as a command-line tool (`contextreel` in `src/cli.js`, invoked directly by developers or via `--json` by scripts and AI coding assistants) and as a local HTTP/SSE studio server (`src/server.js`, bound to `127.0.0.1:4317` by default and configurable via `CONTEXTREEL_HOST`/`CONTEXTREEL_PORT`).
It turns a brief and optional structured script into scenes, TTS narration, self-contained HTML/CSS/GSAP compositions rendered to MP4 via local `hyperframes` (headless Chrome) and `ffmpeg`, and persisted artifacts under `./data/projects/`.
By default it runs offline (local script composer + local Kokoro/SAPI/silent TTS) on a single-user workstation without an upstream reverse proxy, TLS terminator, or authentication layer `(assumed)`.
Optional outbound integrations connect to an OpenAI-compatible LLM endpoint and ElevenLabs TTS when API keys are configured in `.env` or environment variables.
`test/`, `examples/`, and `docs/` contain test suites, sample briefs/scripts, and academic case-study documentation and do not ship as runtime service code.

## Principals
- P1 Cross-origin web page: Any website visited in the operator's browser while `contextreel serve` is running. Controls: cross-origin HTTP requests (`POST /api/projects`, simple requests, media/image loads) and `Host` headers (DNS rebinding) sent to the local server port. Trusted for: nothing.
- P2 Untrusted brief/script/context author: Third party whose `brief.json`, `guion.json` (`--script`), `--context-file`, or prompt text is passed to the CLI, an AI coding assistant, or `POST /api/projects`. Controls: brief text/style/brand/preset fields, structured `script.scenes[]` (`kicker`, `headline`, `body`, `voice`, `visual`), and forwarded CLI option values. Trusted for: providing narrative copy and data-panel content for a video job, nothing else.
- P3 Remote LLM and TTS APIs: Configured OpenAI-compatible `/chat/completions` service (`CONTEXTREEL_LLM_BASE_URL`, DeepSeek, OpenAI) and ElevenLabs (`/v1/text-to-speech/:voiceId`). Controls: HTTP status codes, response payloads, generated LLM JSON text (`src/pipeline/llm.js`), and synthesized MP3 bytes (`src/pipeline/tts.js`). Trusted for: returning script JSON and audio streams for requested prompts, nothing else.
- P4 Local HTTP API / CLI caller: Local browser tab on the studio origin, developer shell, or local AI coding assistant invoking `contextreel` commands or `http://127.0.0.1:4317`. Controls: CLI subcommands and flags (`--data-dir`, `--project-id`, `--port`, `--host`, `--open`, `--tts`, `--tts-speed`, `--script`), HTTP calls to `/api/*` and `/media/*`, and files accessible to the local user. Trusted for: creating and inspecting local video projects under the operator's OS account `(assumed)`.
- P5 Local operator: Workstation owner operating ContextReel. Controls: `.env`, process environment variables (`ELEVENLABS_API_KEY`, `CONTEXTREEL_LLM_*`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, `HYPERFRAMES_FFMPEG_PATH`, `CONTEXTREEL_PYTHON`, `CONTEXTREEL_HOST`, `CONTEXTREEL_DATA_DIR`), and local binaries. Trusted for: full local configuration and execution.

## Assets
- A1 Local OS execution and filesystem integrity: Arbitrary command execution or unintended file read, overwrite, or deletion under the operator's OS user via child processes or path traversal outside `<dataDir>/projects/<id>/`.
- A2 API credentials and paid quotas: `ELEVENLABS_API_KEY`, `CONTEXTREEL_LLM_API_KEY`, `DEEPSEEK_API_KEY`, and `OPENAI_API_KEY` in `.env`/environment, plus paid ElevenLabs character credits and LLM token budgets.
- A3 Studio web origin and headless Chrome render context: DOM integrity of the studio web UI (`src/web/*`) and generated HyperFrames HTML/GSAP compositions opened in headless Chrome during `check` and `render`.
- A4 Local project data and rendered media: Unpublished briefs, scripts, QA reports, event logs, posters, and MP4 videos persisted under `<dataDir>/projects/<id>/`.
- A5 Workstation compute and render queue availability: CPU, memory, disk, and the single-concurrency HyperFrames/studio render queue.

## Wanted
- W1 Untrusted brief, structured script, or LLM response executes arbitrary JavaScript or loads external/`file://` resources inside HyperFrames headless Chrome, or triggers DOM XSS in the studio web UI. Where: S1, S3, S4. Why: hijacks the studio origin or breaks headless browser isolation (`A1`, `A3`). `(assumed)`
- W2 Command or argument injection into `hyperframes`, `ffmpeg`, `ffprobe`, `python` (`scripts/kokoro-batch.py`), `powershell` (`scripts/sapi-tts.ps1`), or the browser launcher from brief, script, CLI, or HTTP inputs. Where: S1, S2, S4, S5. Why: achieves local code execution (`A1`). `(assumed)`
- W3 A cross-origin web page (`P1`) starts video jobs, drains ElevenLabs/LLM quotas, or reads project metadata, SSE events, or rendered media from `contextreel serve` via cross-origin requests or DNS rebinding. Where: S1. Why: exposes local actions, paid quotas, and private drafts to arbitrary websites (`A2`, `A4`, `A5`). `(assumed)`
- W4 Path traversal or arbitrary file overwrite/deletion/read outside `<dataDir>/projects/<id>/` or `src/web/` through project IDs, composition paths, audio filenames, or HTTP routes. Where: S1, S2, S4, S5, S6. Why: `createVideo` recursively deletes existing project directories and serves outputs over HTTP (`A1`, `A4`). `(assumed)`
- W5 Disclosure of `ELEVENLABS_API_KEY`, `CONTEXTREEL_LLM_API_KEY`, `DEEPSEEK_API_KEY`, or `OPENAI_API_KEY` through `/api/status`, SSE streams, persisted `project.json` / `events.ndjson`, or CLI JSON output. Where: S1, S2, S3, S5, S6. Why: leaks operator secrets (`A2`, stated in `AGENTS.md`).
- W6 Malformed or hostile responses from a configured LLM or ElevenLabs endpoint (`P3`) crash the studio server, exhaust memory/disk, or inject unsafe markup or media into downstream stages. Where: S3, S4, S5. Why: allows remote API responses to corrupt local execution or availability (`A1`, `A3`, `A5`). `(assumed)`

## Not wanted
- N1 Code execution or file access that requires the local operator (`P5`) to set malicious executable paths (`HYPERFRAMES_FFMPEG_PATH`, `CONTEXTREEL_PYTHON`, `CONTEXTREEL_POWERSHELL`) or bind settings in `.env` / environment. Reason: trusted principal. Source: `README.md` §2, §9 and `.env.example`.
- N2 Single-worker queueing and high CPU render duration (2x+ real time, serialized by the server queue and HyperFrames lock) when intentionally triggered by an authorized local caller (`P4`). Reason: accepted risk. Source: `README.md` §11 and `AGENTS.md`.
- N3 Hardening or content findings confined to `test/**`, `examples/**`, or `docs/**`. Reason: does not ship. Source: `README.md` §6, §10 and `package.json`.

## Validation
- V1 A finding must name the acting principal (`P1`–`P4`), the entry point (HTTP route in `src/server.js`, CLI argument/file in `src/cli.js`, or remote response parser in `src/pipeline/llm.js` / `src/pipeline/tts.js`), every validation or escaping function traversed, and the sink reached.
- V2 Findings on `S1` must state whether exploitation works against the default `127.0.0.1:4317` bind (e.g., from `P1` via browser requests or DNS rebinding) or requires a non-loopback `CONTEXTREEL_HOST` / `--host`.
- V3 Run `pnpm test` (`node --test test/*.test.js`) to verify HTTP route handling, secret redaction, brief/script/LLM normalization, and HTML composition escaping without running a browser render.
- V4 Only inside an isolated audit sandbox, `pnpm test:integration` (`node --test test/render.integration.js`) verifies an end-to-end silent 720p HyperFrames + FFmpeg render; never run it in parallel with another render because HyperFrames uses a per-user lock.

## Surfaces
### S1 Studio HTTP/SSE server and web UI
- paths: `src/server.js`, `src/web/**`
- reached by: P1, P2, P4
- input: HTTP method, URL pathname, `Host` and `Range` headers, JSON body on `POST /api/projects` (`brief`, `script`), `:id` route parameters, and stored/live project fields rendered into the browser DOM.
- invariants:
  - I1 The studio server binds to `127.0.0.1` unless overridden by `options.host` or `CONTEXTREEL_HOST`. Enforced: `src/server.js` `startServer`.
  - I2 `POST /api/projects` aborts and returns HTTP 413 when the request body exceeds `MAX_BODY_BYTES` (`1_000_000` bytes). Enforced: `src/server.js` `readJsonBody`.
  - I3 `GET /api/status` filters runtime capabilities through `safePublicCapabilities`, omitting LLM and ElevenLabs API keys and `llm.baseUrl`. Enforced: `src/server.js` `safePublicCapabilities`.
  - I4 Every `/api/projects/:id*` and `/media/:id/*` handler validates `id` against `SAFE_ID` before reading state or serving files, and `POST /api/projects` always assigns a server-generated ID via `newProjectId()`. Enforced: `src/server.js` `startServer`, `src/server.js` `createJob`.
  - I5 Static UI routes serve only the fixed pathname allowlist in `staticMap` under `WEB_DIR`. Enforced: `src/server.js` `startServer`.
  - I6 Dynamic strings interpolated into `innerHTML` in the studio web UI are escaped via `esc()` (or written via `textContent`). Enforced: `src/web/app.js` `esc`.
- sinks: `createVideo` job scheduling, `fs.createReadStream` file responses (`serveFile`), SSE event streams, browser DOM `innerHTML` in `src/web/app.js`, and `openBrowser` child process spawn when `--open` is enabled.

### S2 CLI entrypoint and runtime configuration
- paths: `src/cli.js`, `src/config.js`
- reached by: P2, P4, P5
- input: CLI subcommands, positional `brief.json`, `--script`, `--context-file`, `--project-id`, `--data-dir`, `--tts`, `--tts-speed`, `--host`, `--port`, `--open`, `.env` lines, and `process.env`.
- invariants:
  - I7 `loadEnvFile` parses only `[A-Za-z_][A-Za-z0-9_]*` keys without executing shell syntax and never overwrites keys already present in `env`. Enforced: `src/config.js` `loadEnvFile`.
  - I8 `--tts` is restricted to `auto`, `elevenlabs`, `kokoro`, `sapi`, or `silent`, and `--tts-speed` must be a finite number in `[0.7, 1.25]`. Enforced: `src/cli.js` `setTtsOverride`, `src/cli.js` `main`.
  - I9 Python Kokoro availability probing executes a static import check via `spawnSync` without shell interpolation and with a 10 s timeout. Enforced: `src/config.js` `probeKokoro`.
  - I23 Author drawing code runs only when the local caller passes `--shot-dir`; no brief, script or HTTP field can enable it. Its page has a Content-Security-Policy limited to the composition files, and links inside the folder are not followed. The script only adds `sound` data, checked against fixed names and ranges. Running someone else's `plano.js` is a decision of the operator, like running any script. Enforced: `src/cli.js` `main`, `src/pipeline/visual/shot.js` `shotFiles`, `readSound`, `writeShot`.
- sinks: `fs.readFileSync` on `--context-file`/brief/script paths, `startServer`, `createVideo`, `runHyperframesDoctor`, and stdout JSON output (`--json`).

### S3 Brief normalization, presets, script authoring, and LLM client
- paths: `src/pipeline/brief.js`, `src/pipeline/social-presets.js`, `src/pipeline/scriptwriter.js`, `src/pipeline/llm.js`
- reached by: P2, P3, P4
- input: Raw `brief` objects, preset IDs, explicit `script` JSON (`scenes[]`, `visual`), and remote LLM `/chat/completions` JSON responses.
- invariants:
  - I10 `normalizeBrief` restricts `language`, `tone`, `style`, `format`, `preset`, and `resolution` to fixed allowlists, clamps `duration` to `[8, 420]`, caps text lengths and key points (`5`), validates custom brand colors as `#rrggbb`, and restricts `voice` to `/^[A-Za-z0-9_-]+$/`. Enforced: `src/pipeline/brief.js` `normalizeBrief`, `src/pipeline/brief.js` `normalizeHexColor`, `src/pipeline/social-presets.js` `resolvePreset`.
  - I11 `normalizeScriptPlan` requires `2..200` scenes with non-empty `headline` and `voice`, and `sanitizeVisual` allows only `metrics` (2–3 truncated items) or `bars` (2–5 items with finite positive numbers and `pct` clamped to `[3, 100]`). Enforced: `src/pipeline/scriptwriter.js` `normalizeScriptPlan`, `src/pipeline/scriptwriter.js` `sanitizeVisual`.
  - I12 LLM HTTP requests enforce a 60 s timeout, parse balanced JSON without `eval`, and `normalizeLlmPlan` enforces `3..9` scenes with allowlisted roles and truncated text fields while discarding extra properties. Enforced: `src/pipeline/llm.js` `callChatCompletions`, `src/pipeline/llm.js` `extractJsonObject`, `src/pipeline/scriptwriter.js` `normalizeLlmPlan`.
- sinks: Outbound HTTPS `fetch` to `${baseUrl}/chat/completions` with `Bearer ${apiKey}`, and plan objects fed to TTS synthesis and HTML composition generation.

### S4 Pipeline orchestrator, HTML/GSAP composition builder, QA loop, and HyperFrames runner
- paths: `src/pipeline/index.js`, `src/pipeline/composition.js`, `src/pipeline/hyperframes.js`, `src/pipeline/quality.js`
- reached by: P2, P3, P4
- input: Normalized `brief`, `plan`, `timeline`, palette colors, and `hyperframes check --json` stdout/stderr reports.
- invariants:
  - I13 Every brief, brand, scene, caption-chunk, visual-panel, audio-path, and preset string interpolated into generated HTML or attributes is escaped with `escapeHtml`. Enforced: `src/pipeline/composition.js` `escapeHtml`, `src/pipeline/composition.js` `renderSceneTemplate`, `src/pipeline/composition.js` `buildCompositionFiles`.
  - I14 Generated compositions reference no remote scripts, stylesheets, or fonts; `writeComposition` copies `gsap.min.js` from the local `hyperframes` package into `composition/assets/gsap.min.js`. Enforced: `src/pipeline/composition.js` `buildCompositionFiles`, `src/pipeline/composition.js` `writeComposition`.
  - I15 CSS custom properties in `buildCss` are derived exclusively from built-in `STYLE_PRESETS` hex constants or `normalizeHexColor`-validated `#rrggbb` colors converted via `hexToRgb`/`rgbToHex`. Enforced: `src/pipeline/quality.js` `computePalette`, `src/pipeline/composition.js` `buildCss`.
  - I16 Auto-revision loops are bounded (`maxPlanPasses = 3`, `maxVoicePasses = 2`, `maxVisualPasses = 3`), and HyperFrames CLI calls run via `process.execPath` without a shell under bounded timeouts. Enforced: `src/pipeline/index.js` `createVideo`, `src/pipeline/hyperframes.js` `runHyperframes`.
  - I22 The backup renderer drives Chrome through a private pipe (no debugging port) and answers requests only with regular files whose real path is inside the composition folder, plus two bundled fonts. Enforced: `src/pipeline/browser-render.js` `resolveRequest`, `src/pipeline/browser-render.js` `openPage`.
- sinks: `fs.rmSync(paths.dir, { recursive: true, force: true })` when `overwrite` is true, `fs.writeFileSync` under `composition/`, and headless Chrome execution inside `hyperframes check` and `hyperframes render`.

### S5 TTS synthesis, media probing/verification, process execution, and helper scripts
- paths: `src/pipeline/tts.js`, `src/pipeline/audio.js`, `src/pipeline/proc.js`, `scripts/**`
- reached by: P2, P3, P4, P5
- input: Scene `voice` text, `brief.voice` / `brief.language`, ElevenLabs env settings and HTTP audio/error responses, synthesized `.mp3`/`.wav` clips, and rendered `video.mp4`.
- invariants:
  - I17 Scene narration is passed to local TTS engines through files (`.kokoro-manifest.json` for `scripts/kokoro-batch.py`, `--text-file` for `hyperframes tts`, and `-TextFile` read via `[System.IO.File]::ReadAllText` in `scripts/sapi-tts.ps1`) rather than inline CLI text arguments. Enforced: `src/pipeline/tts.js` `synthesizeWithKokoro`, `src/pipeline/tts.js` `synthesizeWithSapi`.
  - I18 Kokoro voice IDs are restricted to `KOKORO_VOICES[lang]`, and ElevenLabs requests URL-encode `voiceId` via `encodeURIComponent` with a 60 s timeout. Enforced: `src/pipeline/tts.js` `resolveKokoroVoice`, `src/pipeline/tts.js` `synthesizeWithElevenLabs`.
  - I19 Rendered videos must pass `ffprobe` checks (`sizeBytes > 5000`, `h264` codec, expected dimensions, duration tolerance, and audio presence) before a project is marked `completed`. Enforced: `src/pipeline/audio.js` `verifyRenderedVideo`.
- sinks: Outbound HTTPS `fetch` to `api.elevenlabs.io` with `xi-api-key`, `fs.writeFileSync` of audio clips, and `spawn` of `python`, `powershell`, `hyperframes tts`, `ffmpeg`, and `ffprobe`.

### S6 Project filesystem store
- paths: `src/pipeline/store.js`
- reached by: P1, P4
- input: Project `id` strings (from HTTP routes, `--project-id`, directory entries, or `newProjectId()`) and project JSON objects.
- invariants:
  - I20 `projectDir` rejects any `id` not matching `SAFE_ID` (`/^[a-zA-Z0-9_-]{3,80}$/`), and `listStoredProjects` ignores non-matching directory names. Enforced: `src/pipeline/store.js` `SAFE_ID`, `src/pipeline/store.js` `projectDir`, `src/pipeline/store.js` `listStoredProjects`.
  - I21 Server-generated project IDs include 3 cryptographically random bytes (`crypto.randomBytes(3)`), and `writeJsonFile` writes via `${file}.tmp` plus `fs.renameSync`. Enforced: `src/pipeline/store.js` `newProjectId`, `src/pipeline/store.js` `writeJsonFile`.
- sinks: `fs.mkdirSync`, `fs.readFileSync`, `fs.writeFileSync`, and `fs.renameSync` under `<dataDir>/projects/<id>/`.

## Global invariants
- G1 Every subprocess in the rendering, probing, and TTS pipeline (`hyperframes`, `ffmpeg`, `ffprobe`, `python`, `powershell`) is spawned with an explicit argument array and without `shell: true`. Enforced: `src/pipeline/proc.js` `runCommand`, `src/config.js` `probeKokoro`.
- G2 Every stored project filesystem path is resolved beneath `<dataDir>/projects/<id>` only after `id` passes `SAFE_ID` (`/^[a-zA-Z0-9_-]{3,80}$/`), blocking `..` and path separators across HTTP routes, CLI commands, and pipeline stages. Enforced: `src/pipeline/store.js` `projectDir`, `src/server.js` `startServer`.
- G3 Scene identifiers (`scene.id`) used in composition filenames (`compositions/sN.html`), HTML element IDs, and inline GSAP selectors are never taken from caller or LLM input; every plan builder and reindexer overwrites them with sequential `s<1..N>` tokens. Enforced: `src/pipeline/scriptwriter.js` `normalizeScriptPlan`, `src/pipeline/scriptwriter.js` `normalizeLlmPlan`, `src/pipeline/quality.js` `reindexPlan`.
