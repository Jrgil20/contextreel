# Auditoría de Seguridad Defensiva — ContextReel

- **Fecha:** 2026-12-30
- **Commit auditado (`main`):** `70e900213a93aea059c367b2196c6d4ad3c45cd8`
- **Modelo de amenazas:** [`THREAT-MODEL.md`](../../THREAT-MODEL.md) (6 superficies `S1`–`S6`, invariantes `I1`–`I21` y globales `G1`–`G3`)
- **Metodología:** Revisión defensiva por unidades (`cloudflare-security-audit` Unit Review en 5 unidades `u001`–`u005`, segunda verificación independiente, análisis cross-unit, 10 búsquedas de variantes, análisis de cadenas), matriz de riesgo CWE/OWASP Top 10:2025 + OWASP LLM Top 10 (`ai-first-security-auditor`), escaneo de dependencias OSV (`scan-deps`) y reconocimiento estático.
- **Política de publicación:** Documento estrictamente defensivo (repositorio público). No incluye exploits funcionales, payloads ofensivos ni archivos de línea base sin remediar.

## 1. Resumen Ejecutivo

| Severidad / Categoría | Cantidad | Prioridad sugerida |
| --- | ---: | --- |
| Crítica | 0 | — |
| Alta | 2 | **P0 — Inmediato** |
| Media | 20 | **P1/P2 — Corto plazo** |
| Baja | 21 | **P2/P3 — Endurecimiento** |
| **Total hallazgos confirmados** | **43** | **0 brechas (`gaps: 0`)** |
| Primitivas (requieren otra falla para explotarse) | 4 | Defensa en profundidad |
| Hechos abiertos (dependencias externas / entorno) | 14 | Verificación operativa |
| Hipótesis refutadas / no seguridad | 3 | Descartadas en segunda revisión |

### Dependencias y reconocimiento estático

- **OSV / Advisories (`pnpm-lock.yaml`):** 143 paquetes analizados, **0 CVEs / avisos conocidos**.
- **Dependencias directas detrás de la última versión:**
- `?`: fijado en `0.10.46`, última disponible `0.10.82`
- **Reconocimiento estático (`recon_audit.sh`):** 0 secretos embebidos, 0 usos de `eval`/`new Function`, 0 cabeceras CORS permisivas (`*`).

### Principales riesgos para uso con asistentes de código y estudio local

1. **Exposición del estudio local (`src/server.js`, P0):** Sin validación estricta del encabezado `Host` ni protección CSRF (`Origin`/`Sec-Fetch-Site` y `Content-Type: application/json`), una pestaña del navegador puede interactuar con `127.0.0.1:4317` mediante DNS rebinding o peticiones `POST` simples, leyendo proyectos o disparando renders y consumo de cuotas.
2. **Interfaz CLI invocada por agentes (`src/cli.js`, `src/config.js`, P1):** `contextreel doctor --json` serializa `capabilities.llm.apiKey` en texto plano por `stdout`; `parseArgv` acepta valores que empiezan por `--` como nuevas banderas; y un motor TTS local forzado (`kokoro`) cae en modo *fail-open* a ElevenLabs de pago si falla el *probe*.
3. **Límites de consumo, validación y DoS algorítmico (`src/pipeline/*`, P1/P2):** Búsqueda sin `Object.hasOwn` sobre `FORMATS`, deduplicación cuadrática y particionado de subtítulos cúbico, respuestas HTTP de LLM/ElevenLabs sin tope de tamaño ni `redirect: "error"`, y falta de presupuestos globales por trabajo.

## 2. Matriz de Riesgo CWE / OWASP (43 Hallazgos Confirmados)

| # | ID | Severidad | CWE | OWASP Top 10:2025 / LLM | Ubicación | Invariantes | Hallazgo |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | `F-bfe9d7b571` | **ALTA** | CWE-346 | A01:2025 Broken Access Control | `src/server.js:379` | — | Missing Host header validation allows DNS rebinding against the local studio server |
| 2 | `F-f1c0c470d5` | **ALTA** | CWE-352 | A01:2025 Broken Access Control | `src/server.js:408` | — | Cross-origin simple POST to /api/projects enqueues renders and drains quotas without CSRF or Content-Type checks |
| 3 | `F-e8e8414388` | **MEDIA** | CWE-88 | A05:2025 Injection / LLM06 Excessive Agency | `src/cli.js:50` | — | CLI parseArgv allows option injection when forwarded option values begin with -- |
| 4 | `F-f6cf20646e` | **MEDIA** | CWE-200 | A04:2025 Cryptographic Failures / LLM02 Sensitive Info Disclosure | `src/cli.js:238` | — | contextreel doctor --json discloses the plaintext LLM API key on stdout |
| 5 | `X-15d477e360` | **MEDIA** | CWE-636 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/config.js:272` | — | Forced local TTS preference fails open to paid ElevenLabs when unavailable or probe times out |
| 6 | `F-b410d1a273` | **MEDIA** | CWE-407 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/brief.js:141` | — | Quadratic key-point deduplication freezes studio HTTP event loop |
| 7 | `F-632746d904` | **MEDIA** | CWE-20 | A05:2025 Injection / A06:2025 Insecure Design | `src/pipeline/brief.js:163` | I10 | Prototype property lookup on FORMATS bypasses format allowlist and per-scene text/voice limits |
| 8 | `X-f28eeadf9f` | **MEDIA** | CWE-407 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/composition.js:125` | — | Cubic-time, quadratic-memory DP caption chunking freezes studio event loop on long scene voice text |
| 9 | `F-2b92cc9d22` | **MEDIA** | CWE-636 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/index.js:199` | — | Unaccepted plan and timing stages proceed to multi-pass paid TTS synthesis and video render |
| 10 | `F-1513a9a8f0` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/llm.js:93` | — | Unbounded LLM HTTP response body buffering allows memory exhaustion and server crash |
| 11 | `F-9a3f47c8bd` | **MEDIA** | CWE-400 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/quality.js:50` | — | Polynomial ReDoS in truncateWords on unbounded scene voice text |
| 12 | `X-a79c2d0a96` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/quality.js:659` | — | revisePlan skips role=section scenes and caps compressLongestVoice at 12 iterations |
| 13 | `X-f5880a6539` | **MEDIA** | CWE-400 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/quality.js:550` | — | Polynomial ReDoS in compressLongestVoice caller of truncateWords when brief.format bypasses FORMATS |
| 14 | `X-9f295bd5e8` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/scriptwriter.js:419` | — | normalizeScriptPlan accepts up to 200 unbudgeted scenes and lets scripts self-enable longform mode |
| 15 | `F-bf7bfd74f9` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/tts.js:189` | — | Missing cumulative TTS budget, total timeout, and unsafe timeout retries across scenes |
| 16 | `F-e6b7f5764f` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/tts.js:241` | — | Unbounded ElevenLabs HTTP response buffering in memory and disk |
| 17 | `X-6983bcf996` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/tts.js:217` | — | Unbounded ElevenLabs HTTP error body buffering before slicing in synthesizeWithElevenLabs |
| 18 | `X-b9b171d418` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/tts.js:330` | — | Kokoro batch synthesis timeout unconditionally falls back to 16.7-hour per-scene TTS loop |
| 19 | `X-1936bd2a48` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/tts.js:551` | — | synthesizePlan fallback loop lacks cumulative deadline and discards synthesized clips on post-synthesis errors |
| 20 | `X-00b85bfac0` | **MEDIA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/server.js:204` | — | Unbounded in-memory jobs Map, render queue, and SSE listeners allow memory exhaustion |
| 21 | `X-f41199ba15` | **MEDIA** | CWE-400 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/composition.js:117` | — | Cubic-time and quadratic-space DP in splitCaptionChunks on unbounded scene.voice |
| 22 | `F-13b92de6f5` | **MEDIA** | CWE-20 | A08:2025 Software or Data Integrity Failures | `src/pipeline/tts.js:245` | — | Unvalidated ElevenLabs response written as .mp3 and passed to FFmpeg without demuxer or protocol restrictions |
| 23 | `X-97d6cc2fc3` | **BAJA** | CWE-377 | A01:2025 Broken Access Control | `scripts/kokoro-batch.py:32` | — | Predictable shared temp directory in espeak_config_for_long_data_path on multi-user Windows hosts |
| 24 | `X-83472b6dfa` | **BAJA** | CWE-200 | A04:2025 Cryptographic Failures / LLM02 Sensitive Info Disclosure | `src/cli.js:185` | I3 | contextreel doctor text output prints unfiltered llm.baseUrl |
| 25 | `X-89397429d0` | **BAJA** | CWE-636 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/index.js:215` | — | Stage B retries a failed-over ElevenLabs provider on pass 2 using stale caps |
| 26 | `X-5e7e1f93da` | **BAJA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/index.js:221` | — | Stage B second voice pass reuses stale capabilities and retries providers that failed with quota, auth, or timeout errors |
| 27 | `X-9e9ca68b68` | **BAJA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/index.js:277` | — | Stage C check/repair loop, render, and verification lack a cumulative job deadline and ignore runCheck timeouts |
| 28 | `F-031ca25ade` | **BAJA** | CWE-1333 | A06:2025 Insecure Design | `src/pipeline/llm.js:3` | — | Quadratic regex backtracking on unclosed code fence in extractJsonObject |
| 29 | `X-2f932598af` | **BAJA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/llm.js:88` | — | Unbounded LLM HTTP error body buffering before slicing in callChatCompletions |
| 30 | `X-37edc9cd91` | **BAJA** | CWE-918 | A01:2025 Broken Access Control (SSRF) | `src/pipeline/llm.js:81` | — | LLM chat completions fetch follows HTTP redirects by default, enabling SSRF and brief exfiltration |
| 31 | `X-6e317daf6c` | **BAJA** | CWE-209 | A10:2025 Mishandling of Exceptional Conditions / LLM02 | `src/pipeline/llm.js:89` | — | LLM HTTP error bodies are persisted and emitted without redacting the LLM API key |
| 32 | `X-83f109c437` | **BAJA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/llm.js:75` | — | LLM client omits max_tokens cap and shares no cumulative token budget or deadline across retry attempts |
| 33 | `X-8259bbcb08` | **BAJA** | CWE-636 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/quality.js:328` | — | estimatePlanDuration omits MIN_SCENE_DURATION floor, bypassing Stage A and triggering two full TTS passes |
| 34 | `X-5d187ff586` | **BAJA** | CWE-20 | A05:2025 Injection / A06:2025 Insecure Design | `src/pipeline/scriptwriter.js:497` | I12 | normalizeLlmPlan leaves scene.voice unbounded in length, violating I12 and feeding downstream ReDoS |
| 35 | `F-f1c0b3432b` | **BAJA** | CWE-918 | A01:2025 Broken Access Control (SSRF) | `src/pipeline/tts.js:210` | — | ElevenLabs fetch follows HTTP redirects by default, enabling SSRF and xi-api-key forwarding |
| 36 | `F-1d74af14cb` | **BAJA** | CWE-346 | A02:2025 Security Misconfiguration | `src/server.js:138` | — | Missing Cross-Origin-Resource-Policy header permits cross-origin media embedding and service probing |
| 37 | `X-2e1e69358a` | **BAJA** | CWE-693 | A02:2025 Security Misconfiguration | `src/server.js:137` | — | Studio HTTP responses omit frame-ancestors CSP, X-Frame-Options, and X-Content-Type-Options headers |
| 38 | `X-b63c929a75` | **BAJA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `scripts/kokoro-batch.py:84` | — | Kokoro batch script performs unbounded recursive token-overflow retries and lacks per-scene or total deadlines |
| 39 | `X-b199095d70` | **BAJA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/proc.js:55` | — | Unbounded child stdout/stderr and line-buffer accumulation in runCommand |
| 40 | `X-7cbeb8dc59` | **BAJA** | CWE-770 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/quality.js:848` | — | Unbounded cumulative scene-duration expansion in planVisualRepairs bypasses duration targets and preset hardMax |
| 41 | `X-7726908928` | **BAJA** | CWE-636 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/quality.js:848` | — | Stage C planVisualRepairs extends timeline duration without checking allowedDuration or preset hardMax |
| 42 | `X-627e6b7f4f` | **BAJA** | CWE-400 | A06:2025 Insecure Design / LLM10 Unbounded Consumption | `src/pipeline/scriptwriter.js:134` | — | Polynomial regex backtracking in stripTrailingPunctuation on brief.context |
| 43 | `F-61cb44be97` | **BAJA** | CWE-209 | A10:2025 Mishandling of Exceptional Conditions / LLM02 | `src/pipeline/tts.js:217` | — | ElevenLabs HTTP error bodies are persisted and emitted without redacting ELEVENLABS_API_KEY |

## 3. Detalle Técnico y Plan de Remediación

### 3.1 Prioridad P0 — Severidad Alta (Corregir primero)

#### #1 · `F-bfe9d7b571` — Missing Host header validation allows DNS rebinding against the local studio server
- **Severidad:** Alta · **Clasificación:** CWE-346 / A01:2025 Broken Access Control
- **Ubicación:** `src/server.js:379` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** The HTTP server never validates `req.headers.host` against an allowlist of the bound host and port (`127.0.0.1:<port>`, `localhost:<port>`, `[::1]:<port>`, or an explicit configured `host`).
- **Impacto defensivo:** An arbitrary website (`P1`) can read all unpublished project briefs, scripts, QA reports, live SSE streams, posters, and rendered MP4s (`A4`), and enqueue video jobs that drain ElevenLabs/LLM quotas (`A2`) and compute/disk capacity (`A5`).
- **Remediación recomendada:** Validate `req.headers.host` at the top of `http.createServer` against the expected loopback/bound hostnames (with and without `actualPort`) before routing, and reject mismatches with HTTP 403.

#### #2 · `F-f1c0c470d5` — Cross-origin simple POST to /api/projects enqueues renders and drains quotas without CSRF or Content-Type checks
- **Severidad:** Alta · **Clasificación:** CWE-352 / A01:2025 Broken Access Control
- **Ubicación:** `src/server.js:408` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** `POST /api/projects` and `readJsonBody` neither enforce `Content-Type: application/json` nor check `Origin`/`Sec-Fetch-Site` for same-origin requests, and `createJob` imposes no queue cap or eviction of retained `job.script` payloads.
- **Impacto defensivo:** Any visited web page (`P1`) can silently enqueue arbitrary renders (including 200-scene longform scripts) to exhaust ElevenLabs character credits and LLM tokens (`A2`), pollute `<dataDir>/projects/` (`A4`), and tie up the render queue or exhaust Node.js memory via 1 MB retained `job.script` objects (`A5`).
- **Remediación recomendada:** Require `Content-Type: application/json` on `POST /api/projects`, reject requests whose `Sec-Fetch-Site` is `cross-site` or whose `Origin` header is present and does not match the server origin, and bound `queue.length` while clearing `job.script` once `runJob` finishes.

### 3.2 Prioridad P1 — Medios Críticos para CLI, Agentes, Costos y Estudio

#### #3 · `F-e8e8414388` — CLI parseArgv allows option injection when forwarded option values begin with --
- **Severidad:** Media · **Clasificación:** CWE-88 / A05:2025 Injection / LLM06 Excessive Agency
- **Ubicación:** `src/cli.js:50` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** `parseArgv` lacks a fixed set of value-taking options that unconditionally consume `argv[i + 1]`, does not reject unknown `--*` flags, and does not implement `--` as an end-of-options delimiter.
- **Impacto defensivo:** An untrusted option value (`P2`) can inject `--context-file`, `--script`, `--data-dir`, `--project-id`, or `--tts`, disclosing up to 6,000 bytes of `.env` secrets or local files (`A2`, `A4`) into project outputs/LLM prompts or redirecting `fs.rmSync` deletion to `<dataDir>/projects/<id>` (`A1`, `A4`).
- **Remediación recomendada:** Define an explicit allowlist of value-taking options in `parseArgv` that always consume `argv[i + 1]` (throwing if missing), honor `--` to terminate option parsing, and reject unknown `--*` flags.

#### #4 · `F-f6cf20646e` — contextreel doctor --json discloses the plaintext LLM API key on stdout
- **Severidad:** Media · **Clasificación:** CWE-200 / A04:2025 Cryptographic Failures / LLM02 Sensitive Info Disclosure
- **Ubicación:** `src/cli.js:238` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** `detectCapabilities` and the `doctor --json` handler do not redact `llm.apiKey` (or credentials in `llm.baseUrl`) before serializing capabilities to CLI JSON output.
- **Impacto defensivo:** The operator's plaintext `CONTEXTREEL_LLM_API_KEY`, `DEEPSEEK_API_KEY`, or `OPENAI_API_KEY` (`A2`) is leaked to AI coding assistant contexts, third-party model providers, CI logs, or shared diagnostic transcripts.
- **Remediación recomendada:** Omit `apiKey` from `caps.llm` inside `detectCapabilities` (`src/config.js:292`) or filter `caps` through a shared `safePublicCapabilities` helper before serializing `result` in `src/cli.js:238`.

#### #5 · `X-15d477e360` — Forced local TTS preference fails open to paid ElevenLabs when unavailable or probe times out
- **Severidad:** Media · **Clasificación:** CWE-636 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/config.js:272` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** Unlike sibling resolveLlmConfig (src/config.js:180-181, which blocks LLM calls when scriptwriterMode is "offline"), synthesizePlan (src/pipeline/tts.js:596, which throws when a forced provider errors), and README.md:286 ("Si se fuerza un motor no disponible, el pipeline falla con mensaje claro"), neither detectCapabilities (src/config.js:269-287) nor createVideo (src/pipeline/index.js:134) aborts when runtime.ttsPreference !== "auto" and that forced provider is unavailable (or invalid in env).
- **Impacto defensivo:** Silently violates the operator's forced local-only TTS choice, draining paid ElevenLabs credits (A2) and transmitting local brief/script narration to api.elevenlabs.io on every CLI or POST /api/projects job (including unauthenticated cross-origin P1 triggers).
- **Remediación recomendada:** When preference !== "auto" and !prefAvailable in detectCapabilities (src/config.js:269-287), keep selected as preference (or null) with a forcedUnavailable flag instead of falling back to elevenlabs, and throw in createVideo / synthesizePlan when runtime.ttsPreference !== "auto" and the forced provider is unavailable.

#### #6 · `F-b410d1a273` — Quadratic key-point deduplication freezes studio HTTP event loop
- **Severidad:** Media · **Clasificación:** CWE-407 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/brief.js:141` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** normalizeKeyPoints does not cap the number of input lines/elements scanned and does not break out of the deduplication loop once cleaned.length reaches MAX_KEY_POINTS (5).
- **Impacto defensivo:** A single sub-1 MB request blocks the single-threaded Node.js studio HTTP/SSE event loop at 100% CPU for minutes, denying availability of all studio routes and SSE streams (A5).
- **Remediación recomendada:** Stop iterating in normalizeKeyPoints as soon as cleaned.length >= MAX_KEY_POINTS, and track lowercase keys in a Set while capping scanned input elements.

#### #7 · `F-632746d904` — Prototype property lookup on FORMATS bypasses format allowlist and per-scene text/voice limits
- **Severidad:** Media · **Clasificación:** CWE-20 / A05:2025 Injection / A06:2025 Insecure Design
- **Ubicación:** `src/pipeline/brief.js:163` · **Invariantes:** I10 · **Origen:** unit review
- **Control ausente / causa raíz:** normalizeBrief (src/pipeline/brief.js:163) and formatToSpec (src/pipeline/brief.js:235) test truthiness with FORMATS[key] on a prototype-bearing object instead of checking own properties with Object.hasOwn(FORMATS, key).
- **Impacto defensivo:** Attackers bypass Invariant I10 and all per-scene narration/copy length limits, draining ~700,000+ paid ElevenLabs character credits in one sub-1 MB request on a guaranteed-failing render (A2) and freezing the Node.js event loop in splitCaptionChunks (A5).
- **Remediación recomendada:** Guard format lookups with Object.hasOwn(FORMATS, source.format) at src/pipeline/brief.js:163 and Object.hasOwn(FORMATS, formatId) at src/pipeline/brief.js:235, and bypass the DP loop in splitCaptionChunks (src/pipeline/composition.js:108) when words.length exceeds 80.

#### #8 · `X-f28eeadf9f` — Cubic-time, quadratic-memory DP caption chunking freezes studio event loop on long scene voice text
- **Severidad:** Media · **Clasificación:** CWE-407 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/composition.js:125` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** splitCaptionChunks neither caps the input word count n before running dynamic programming and allocating (k+1)x(n+1) DP tables (instead of using its existing O(n) greedy fallback) nor restricts the inner loop start index to Math.max(chunk - 1, end - maxWords) to avoid scanning unreachable windows where wc > maxWords.
- **Impacto defensivo:** A single sub-1 MB request allocates hundreds of megabytes of DP arrays per pass and synchronously blocks the single-threaded Node.js studio HTTP/SSE event loop at 100% CPU for minutes (or risks V8 OOM under tighter memory limits), denying availability of all studio routes and SSE streams (A5). Under normal valid formats, evaluatePlan/revisePlan trims scene.voice to <= 56 words, so exploitation via createVideo requires bypassing VOICE_TOO_LONG (via F-632746d904).
- **Remediación recomendada:** In splitCaptionChunks (src/pipeline/composition.js:112-158), fall back immediately to the existing O(n) greedy splitter (lines 161-175) when n exceeds a safe cap (e.g., 120 words), and change line 125 to `for (let start = Math.max(chunk - 1, end - maxWords); start < end; start += 1)` so unreachable transitions where wc > maxWords are never iterated.

#### #9 · `F-2b92cc9d22` — Unaccepted plan and timing stages proceed to multi-pass paid TTS synthesis and video render
- **Severidad:** Media · **Clasificación:** CWE-636 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/index.js:199` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** Unlike sibling Stage C (src/pipeline/index.js:336, which throws when !visualEval?.accepted) and contrary to README.md:35, createVideo does not abort when Stage A finishes with !evaluation?.passed (src/pipeline/index.js:199) or Stage B finishes with !timingEval?.passed (src/pipeline/index.js:269).
- **Impacto defensivo:** An untrusted script rejected with blocking duration/plan errors still triggers up to two full paid ElevenLabs synthesis passes (~125,000 characters, 12.5x the free monthly quota, A2) and locks the single-worker headless-Chrome render queue for up to 15 minutes per job (A5).
- **Remediación recomendada:** Throw an error when !evaluation?.passed after the Stage A loop (src/pipeline/index.js:199) and when !timingEval?.passed after the Stage B loop (src/pipeline/index.js:269) before starting TTS synthesis or HyperFrames rendering.

#### #10 · `F-1513a9a8f0` — Unbounded LLM HTTP response body buffering allows memory exhaustion and server crash
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/llm.js:93` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** callChatCompletions enforces no maximum byte limit on the HTTP response stream before buffering and JSON parsing, and sets no max_tokens cap in the request body.
- **Impacto defensivo:** A hostile, compromised, or malfunctioning LLM endpoint (P3) can stream hundreds of megabytes within 60 seconds, exhausting V8 heap memory and crashing the studio server process (A5, W6).
- **Remediación recomendada:** Stream-read res.body with a strict byte cap (for example 256 KB), aborting the response if exceeded before UTF-8 decoding or JSON.parse, and set a bounded max_tokens in the request payload.

#### #15 · `F-bf7bfd74f9` — Missing cumulative TTS budget, total timeout, and unsafe timeout retries across scenes
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/tts.js:189` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** No cumulative character/credit cap or total elapsed-time deadline across plan.scenes in synthesizeWithElevenLabs, synthesizeWithKokoro, synthesizeWithSapi, or post-synthesis loudness/probe loops, and the catch block at src/pipeline/tts.js:230-235 retries TimeoutError unconditionally even when the upstream request may already have been billed.
- **Impacto defensivo:** A single landscape script under 80 KB (200 scenes x ~300-340 chars, ignoring brief.duration) can push over 100,000 characters to ElevenLabs across two voice passes (10x+ the documented 10,000-credit free quota, draining A2), and slow or timing-out requests can stall the single studio render worker for hours (A5; up to 400 min per ElevenLabs pass or 16.7 h in Kokoro portable fallback).
- **Remediación recomendada:** Enforce a configurable per-job total character cap and cumulative elapsed-time deadline across all per-scene loops in src/pipeline/tts.js (propagating an AbortSignal deadline into every fetch/runCommand), and do not retry ElevenLabs requests when error.name === 'TimeoutError' or 'AbortError'.

#### #20 · `X-00b85bfac0` — Unbounded in-memory jobs Map, render queue, and SSE listeners allow memory exhaustion
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/server.js:204` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** The studio server enforces no maximum queue length, no TTL or capacity eviction for finished/failed jobs in the jobs Map (nor clears job.script after completion), and no limit on concurrent SSE listeners per job.
- **Impacto defensivo:** Repeated requests (including from a cross-origin page while F-f1c0c470d5 remains unfixed) accumulate queued and completed job objects, raw scripts, and disk files indefinitely until Node.js runs out of memory or disk.
- **Remediación recomendada:** Reject POST /api/projects with HTTP 429/503 when queue.length exceeds a small cap (e.g., 10), clear job.script once createVideo starts, evict completed/failed entries from jobs after a short TTL or max count (serving history from disk), and cap job.listeners per job.

#### #22 · `F-13b92de6f5` — Unvalidated ElevenLabs response written as .mp3 and passed to FFmpeg without demuxer or protocol restrictions
- **Severidad:** Media · **Clasificación:** CWE-20 / A08:2025 Software or Data Integrity Failures
- **Ubicación:** `src/pipeline/tts.js:245` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** synthesizeWithElevenLabs does not verify Content-Type (e.g., audio/mpeg) or MP3 magic bytes (ID3 or MPEG frame sync), and normalizeClipLoudness does not pass an explicit -f demuxer (mp3/wav) or -protocol_whitelist file to FFmpeg, which auto-probes formats from content regardless of file extension.
- **Impacto defensivo:** A hostile P3 payload can trigger unintended FFmpeg/FFprobe demuxers, playlist parsers, or decoders, risking parser crashes, excessive CPU/memory use, or local/network sub-resource access depending on the installed FFmpeg build.
- **Remediación recomendada:** Validate that response.headers.get('content-type') indicates audio (e.g., audio/mpeg) and check MP3 header bytes before writing; pass -protocol_whitelist file and explicit -f mp3 (for .mp3) or -f wav (for .wav) in normalizeClipLoudness.

### 3.3 Prioridad P2 — Resto de Hallazgos Medios

#### #11 · `F-9a3f47c8bd` — Polynomial ReDoS in truncateWords on unbounded scene voice text
- **Severidad:** Media · **Clasificación:** CWE-400 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/quality.js:50` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** Neither normalizeScriptPlan (src/pipeline/scriptwriter.js:423) nor normalizeLlmPlan (src/pipeline/scriptwriter.js:497) caps scene.voice character length, and revisePlan calls truncateWords before trimToCharLimit while truncateWords runs the unanchored polynomial regex /[\s,;:.\-–—]+$/u on kept.join(" ") without a length bound.
- **Impacto defensivo:** A single ~500 KB voice token of repeated commas/punctuation followed by short words causes quadratic O(N^2) regex backtracking on the main Node.js thread, freezing the studio HTTP/SSE server or CLI process for tens of seconds to minutes (A5).
- **Remediación recomendada:** Cap scene.voice length in normalizeScriptPlan and normalizeLlmPlan, and replace /[\s,;:.\-–—]+$/u in truncateWords (and stripTrailingPunctuation) with a linear backward character trim loop or slice to maxChars before trimming.

#### #12 · `X-a79c2d0a96` — revisePlan skips role=section scenes and caps compressLongestVoice at 12 iterations
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/quality.js:659` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** Duration compression neither handles role="section" scenes nor continues compressing until estimated duration fits allowedDuration (instead stopping after 12 word-cuts per pass).
- **Impacto defensivo:** An oversized 200-scene script stays near ~9,000+ words even after all plan and timing revision passes, leading to massive paid ElevenLabs credit drain or prolonged local Kokoro synthesis and rendering when combined with F-2b92cc9d22.
- **Remediación recomendada:** Compress toward allowedDuration without stopping prematurely at 12 iterations (or mark excess script plans unaccepted and abort at src/pipeline/index.js:199 before paid TTS synthesis), and define an explicit compression/rejection policy for role="section" scenes.

#### #13 · `X-f5880a6539` — Polynomial ReDoS in compressLongestVoice caller of truncateWords when brief.format bypasses FORMATS
- **Severidad:** Media · **Clasificación:** CWE-400 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/quality.js:550` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** compressLongestVoice (src/pipeline/quality.js:550) is a sibling caller of truncateWords that passes unbounded scene.voice with targetWords = Math.floor(currentWords * 0.72) and neither bounds before nor calls trimToCharLimit; combined with uncapped scene.voice in normalizeScriptPlan/normalizeLlmPlan and prototype lookup in FORMATS (F-632746d904), this reaches the O(N^2) regex in truncateWords while completely bypassing revisePlan line 613 (so patching only line 613 leaves this path exploitable).
- **Impacto defensivo:** A ~500 KB voice string of repeated punctuation followed by short non-dangling words triggers quadratic O(N^2) backtracking in V8 Irregexp on the main Node.js thread, freezing the studio HTTP/SSE server or CLI process for tens of seconds to minutes (A5). Works against default 127.0.0.1:4317 via P1 simple POST (F-f1c0c470d5) or P2 CLI/API.
- **Remediación recomendada:** Cap scene.voice length in normalizeScriptPlan and normalizeLlmPlan, replace /[\s,;:.\-–—]+$/u in truncateWords with a linear backward character-trim loop, and guard FORMATS/SOCIAL_PRESETS lookups with Object.hasOwn (F-632746d904).

#### #14 · `X-9f295bd5e8` — normalizeScriptPlan accepts up to 200 unbudgeted scenes and lets scripts self-enable longform mode
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/scriptwriter.js:419` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** normalizeScriptPlan imposes no aggregate voice word/character budget, no per-field length cap, and lets untrusted scripts opt into longform mode regardless of brief.duration.
- **Impacto defensivo:** A small JSON payload (~70 KB for 200 scenes at 340 chars each) yields ~10,000-11,200 words (~60+ minutes) regardless of brief.duration=8, exhausting paid ElevenLabs quotas across passes (10,000-credit free quota drained by a single pass) or tying up the single-worker render queue for hours.
- **Remediación recomendada:** Cap kicker, headline, body, and voice lengths on ingest, enforce an aggregate word/character budget tied to brief.duration (and operator-configured maximum), and require explicit brief/CLI opt-in rather than raw.longform or single-scene overflow to enable longform mode.

#### #16 · `F-e6b7f5764f` — Unbounded ElevenLabs HTTP response buffering in memory and disk
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/tts.js:241` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** No Content-Length check and no incremental streaming byte cap on either success audio bodies or error response bodies; AbortSignal.timeout(60000) at src/pipeline/tts.js:214 only bounds elapsed time, not bytes read.
- **Impacto defensivo:** A hostile or malfunctioning P3 response can transfer gigabytes within the 60-second window (and across multiple scenes), exhausting Node.js memory (OOM crash of the studio server or CLI) and filling local disk space (A5).
- **Remediación recomendada:** Reject responses whose Content-Length exceeds a strict cap (e.g., 10 MB for audio, 64 KB for error text) and read response.body incrementally with a hard byte counter that cancels the stream once exceeded, plus a total per-job audio byte cap.

#### #17 · `X-6983bcf996` — Unbounded ElevenLabs HTTP error body buffering before slicing in synthesizeWithElevenLabs
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/tts.js:217` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** synthesizeWithElevenLabs imposes no maximum byte limit on non-2xx HTTP response streams before buffering the entire body into a UTF-8 string via response.text() and copying it via .replace(/\s+/g, " ") prior to slicing to 260 characters (and does not cancel response.body when a byte budget is exceeded).
- **Impacto defensivo:** A hostile, compromised, or malfunctioning ElevenLabs endpoint (P3) can stream hundreds of megabytes on a non-2xx response within the 60 s timeout (and retry once on 429/5xx), allocating both the raw response buffer/string and a regex-copied string before slicing to 260 chars, exhausting V8 heap memory and crashing the studio server or CLI process (A5, W6). While a RangeError from exceeding V8's max string length is swallowed by .catch(() => ""), a fatal heap OOM cannot be caught by .catch() or try/catch at src/pipeline/tts.js:230. Note: this error-branch defect is separate from F-e6b7f5764f (2xx response.arrayBuffer() and disk write at src/pipeline/tts.js:241-245) and F-61cb44be97 (API key redaction at src/pipeline/tts.js:217), mirroring how X-2f932598af (llm.js:88) is separate from F-1513a9a8f0 (llm.js:93).
- **Remediación recomendada:** Read response.body via a shared stream reader helper with a strict byte cap (for example 4 KB) that cancels the reader once exceeded, then UTF-8 decode, normalize whitespace, and slice to 260 characters; enforce the same byte cap when handling 2xx responses (F-e6b7f5764f) and LLM responses (F-1513a9a8f0, X-2f932598af).

#### #18 · `X-b9b171d418` — Kokoro batch synthesis timeout unconditionally falls back to 16.7-hour per-scene TTS loop
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/tts.js:330` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** The catch block at src/pipeline/tts.js:330-354 does not abort on batch timeout (res.timedOut) and shares no cumulative elapsed-time deadline or character cap between the 900 s batch attempt and the slower per-scene fallback loop.
- **Impacto defensivo:** When Kokoro batch synthesis times out after 15 minutes (when Python, scripts/kokoro-batch.py, and cached ONNX model files are present), partial audio is discarded and the single studio render worker immediately retries all up to 200 scenes individually (reloading the model per scene, up to 16.7 hours per pass), stalling workstation compute and the render queue (A5).
- **Remediación recomendada:** Pass a shared job AbortSignal deadline into synthesizeWithKokoro, enforce a cumulative character/duration cap, and rethrow instead of falling back to the per-scene hyperframes tts loop when the batch attempt failed due to timeout (res.timedOut).

#### #19 · `X-1936bd2a48` — synthesizePlan fallback loop lacks cumulative deadline and discards synthesized clips on post-synthesis errors
- **Severidad:** Media · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/tts.js:551` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** No cumulative elapsed-time deadline or total synthesis budget spans the provider fallback loop in synthesizePlan, and post-synthesis normalization/probing failures are caught alongside provider errors without preserving valid paid clips or halting fallback when the elapsed budget is exhausted.
- **Impacto defensivo:** Under default CONTEXTREEL_TTS=auto with multiple engines available, a single late-scene or ffprobe failure discards up to 200 already-billed ElevenLabs clips and triggers full re-synthesis plus loudness normalization and probing across every remaining engine (compounding ElevenLabs + Kokoro + SAPI runtimes to 33+ hours per voice pass; A2, A5).
- **Remediación recomendada:** Track a single job-level deadline across the candidates loop in synthesizePlan, stop fallback when the deadline is exhausted (or after partial paid synthesis without explicit opt-in), and separate post-synthesis probe/loudness errors from provider-level fallback so valid paid clips are not wiped by clearAudioDir.

#### #21 · `X-f41199ba15` — Cubic-time and quadratic-space DP in splitCaptionChunks on unbounded scene.voice
- **Severidad:** Media · **Clasificación:** CWE-400 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/composition.js:117` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** Neither normalizeScriptPlan (src/pipeline/scriptwriter.js:423) nor normalizeLlmPlan (src/pipeline/scriptwriter.js:497) caps scene.voice length, FORMATS lookup (src/pipeline/brief.js:163) allows bypassing evaluatePlan voice limits (F-632746d904), and splitCaptionChunks (src/pipeline/composition.js:117-145) neither caps word count before allocating its O(n^2) DP tables nor restricts the inner start loop to [max(chunk-1, end-maxWords), end), yielding O(n^3) CPU and O(n^2) memory complexity on the same uncapped scene.voice input.
- **Impacto defensivo:** For a single 12000-word scene (~24 KB of 'a ' repeated), k=1500 allocates ~216-288 MB for dp/prev and executes ~95 billion loop iterations (up to 6x if maxChars makes all k infeasible, e.g., 20-char words), freezing the studio HTTP/SSE event loop for minutes or exhausting Node.js heap memory (A5). Works on default 127.0.0.1:4317 via P1 simple POST when TTS resolves or falls back to silent, or via P2 CLI --script.
- **Remediación recomendada:** Cap scene.voice length/word count in normalizeScriptPlan and normalizeLlmPlan, guard FORMATS lookups with Object.hasOwn (F-632746d904), and in splitCaptionChunks lower-bound start to Math.max(chunk - 1, end - maxWords) (making the DP O(n * maxWords) per chunk) and fall back immediately to greedy chunking above a safe word limit.

### 3.4 Prioridad P3 — Hallazgos de Severidad Baja (Endurecimiento)

#### #23 · `X-97d6cc2fc3` — Predictable shared temp directory in espeak_config_for_long_data_path on multi-user Windows hosts
- **Severidad:** Baja · **Clasificación:** CWE-377 / A01:2025 Broken Access Control
- **Ubicación:** `scripts/kokoro-batch.py:32` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** The helper uses a fixed shared directory name and predictable PID suffix without creating a private per-user directory, checking directory ownership/ACLs, or rejecting symlinks/junctions.
- **Impacto defensivo:** Another local user on a host with a shared temp directory can pre-create or tamper with hyperframes-espeak-ng-data (or staging) to feed attacker-controlled espeak-ng data files into the operator's Kokoro process or cause synthesis failure.
- **Remediación recomendada:** Use a per-user directory under LOCALAPPDATA (or tempfile.mkdtemp with restricted ACLs) and reject reparse points/symlinks before passing data_path to EspeakConfig.

#### #24 · `X-83472b6dfa` — contextreel doctor text output prints unfiltered llm.baseUrl
- **Severidad:** Baja · **Clasificación:** CWE-200 / A04:2025 Cryptographic Failures / LLM02 Sensitive Info Disclosure
- **Ubicación:** `src/cli.js:185` · **Invariantes:** I3 · **Origen:** variant search
- **Control ausente / causa raíz:** detectCapabilities and printDoctor do not filter capabilities through safePublicCapabilities (which omits llm.baseUrl per THREAT-MODEL.md invariant I3) or strip userinfo, secret path segments, and query parameters from llm.baseUrl before printing it to stdout.
- **Impacto defensivo:** Any credentials embedded in CONTEXTREEL_LLM_BASE_URL (for example Basic-auth userinfo https://user:pass@host/v1, gateway URLs with secret path tokens, or accidental query parameters) and private/internal LLM endpoint URLs are disclosed in plaintext on stdout to AI assistant contexts, CI logs, or shared diagnostic transcripts (W5 / A2), even after doctor --json is fixed. Unlike F-f6cf20646e, printDoctor does not emit runtime.llm.apiKey itself.
- **Remediación recomendada:** Share safePublicCapabilities (src/server.js:34-42) between /api/status and doctor (omitting llm.baseUrl), or omit/redact llm.baseUrl (stripping userinfo, path, and query) in printDoctor (src/cli.js:185) and detectCapabilities (src/config.js:292).

#### #25 · `X-89397429d0` — Stage B retries a failed-over ElevenLabs provider on pass 2 using stale caps
- **Severidad:** Baja · **Clasificación:** CWE-636 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/index.js:215` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** The Stage B retry loop (src/pipeline/index.js:207-268) never checks audioResult.fallback to disable a failed/quota-exhausted provider or pin caps.tts.selected to audioResult.provider before running pass 2.
- **Impacto defensivo:** After a partial pass-1 ElevenLabs failure and fallback, Stage B pass 2 ignores the failure state and re-sends all scenes to ElevenLabs from scene 1 — re-billing earlier scenes on transient 429/5xx/timeout errors or consuming remaining credits below the failed scene's cost on quota_exceeded (A2) — while trimming the script against durations measured on a different TTS provider.
- **Remediación recomendada:** When audioResult?.fallback?.from is returned after a Stage B pass, clone caps for subsequent passes with caps.tts.available[from].available = false and caps.tts.selected = audioResult.provider so a failed or quota-exhausted provider is not retried in the same job.

#### #26 · `X-5e7e1f93da` — Stage B second voice pass reuses stale capabilities and retries providers that failed with quota, auth, or timeout errors
- **Severidad:** Baja · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/index.js:221` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** Stage B never tracks providers that already failed (especially quota, auth, or timeout errors) across maxVoicePasses and passes the original caps unchanged to pass 2.
- **Impacto defensivo:** When pass 1 falls back from ElevenLabs to Kokoro (or Kokoro to SAPI) and the fallback exceeds brief.duration, pass 2 retries the already-exhausted, rejected, or timed-out provider from scene 1 — wasting any remaining partial ElevenLabs credits on early scenes before failing again (A2) and repeating full retry/batch-timeout waits (A5).
- **Remediación recomendada:** Record failed providers from audioResult.fallback (at minimum quota, auth, and timeout failures) across Stage B attempts and exclude them from candidates on subsequent passes in synthesizePlan.

#### #27 · `X-9e9ca68b68` — Stage C check/repair loop, render, and verification lack a cumulative job deadline and ignore runCheck timeouts
- **Severidad:** Baja · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/index.js:277` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** No cumulative elapsed-time deadline or AbortSignal spans Stage C check passes, render, ffprobe verification, and poster extraction in createVideo (or wraps runJob in src/server.js), and createVideo does not stop auto-repair when latestCheck.timedOut is true.
- **Impacto defensivo:** A single job can stack up to 12 minutes of hyperframes check passes (including retrying after a timed-out check if partial JSON contained repairable findings), 15 minutes of rendering, and 90 seconds of verify/poster calls (28.5 minutes on top of TTS stages), blocking the single-concurrency studio queue with no cancellation path (A5).
- **Remediación recomendada:** Create a single configurable job deadline/AbortSignal in createVideo (and enforce/support cancellation in src/server.js runJob), compute remaining timeoutMs for every runCheck, renderComposition, probeMedia, and extractPoster call, and fail immediately when latestCheck.timedOut is true.

#### #28 · `F-031ca25ade` — Quadratic regex backtracking on unclosed code fence in extractJsonObject
- **Severidad:** Baja · **Clasificación:** CWE-1333 / A06:2025 Insecure Design
- **Ubicación:** `src/pipeline/llm.js:3` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** Greedy \s* immediately precedes lazy ([\s\S]*?) in /```(?:json)?\s*([\s\S]*?)```/i without an input length cap, causing O(N^2) backtracking across all whitespace positions when no closing ``` fence is present.
- **Impacto defensivo:** A modest (~100-300 KB) malformed LLM response triggers billions of regex backtracking steps across two attempts, stalling the single-threaded Node.js studio event loop (A5, W6).
- **Remediación recomendada:** Reject oversized LLM content strings (for example > 100 KB) in extractJsonObject and strip markdown code fences using indexOf("```") string slicing rather than /```(?:json)?\s*([\s\S]*?)```/i.

#### #29 · `X-2f932598af` — Unbounded LLM HTTP error body buffering before slicing in callChatCompletions
- **Severidad:** Baja · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/llm.js:88` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** No Content-Length pre-check or streaming byte limit is applied before reading non-2xx response bodies into memory.
- **Impacto defensivo:** A hostile or malfunctioning LLM endpoint can exhaust Node.js heap memory and crash the studio server or CLI even when returning an HTTP error status.
- **Remediación recomendada:** Read res.body through a shared streaming helper that aborts and cancels the reader once a small cap (e.g., 16 KB for error bodies) is exceeded; reuse it for llm.js:93 (F-1513a9a8f0) and tts.js:241 (F-e6b7f5764f).

#### #30 · `X-37edc9cd91` — LLM chat completions fetch follows HTTP redirects by default, enabling SSRF and brief exfiltration
- **Severidad:** Baja · **Clasificación:** CWE-918 / A01:2025 Broken Access Control (SSRF)
- **Ubicación:** `src/pipeline/llm.js:81` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** Outbound fetch does not set redirect: "error" or "manual" to reject redirects to unintended origins or internal/loopback services.
- **Impacto defensivo:** A compromised or misconfigured LLM endpoint can cause SSRF requests to loopback or private-network hosts and exfiltrate brief context (plus Authorization on same-origin redirects).
- **Remediación recomendada:** Pass redirect: "error" in the fetchImpl options at src/pipeline/llm.js:81 (matching the fix for F-f1c0b3432b at src/pipeline/tts.js:210).

#### #31 · `X-6e317daf6c` — LLM HTTP error bodies are persisted and emitted without redacting the LLM API key
- **Severidad:** Baja · **Clasificación:** CWE-209 / A10:2025 Mishandling of Exceptional Conditions / LLM02
- **Ubicación:** `src/pipeline/llm.js:89` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** callChatCompletions does not strip runtime.llm.apiKey (or key-like prefixes) from remote HTTP error text before constructing the Error message.
- **Impacto defensivo:** If an LLM endpoint or proxy echoes part or all of the Bearer key within the first 220 characters of an error body, the credential is persisted on disk and disclosed to readers of logs, project JSON, SSE, API responses (including via DNS rebinding), or CLI output.
- **Remediación recomendada:** Add a shared secret-redaction helper that removes runtime.llm.apiKey and ELEVENLABS_API_KEY (when non-empty) plus sk_/sk- token prefixes from remote error bodies before building errors at src/pipeline/llm.js:89 and src/pipeline/tts.js:217 (F-61cb44be97).

#### #32 · `X-83f109c437` — LLM client omits max_tokens cap and shares no cumulative token budget or deadline across retry attempts
- **Severidad:** Baja · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/llm.js:75` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** callChatCompletions sets no max_tokens (or max_completion_tokens) ceiling despite expecting only 3-9 short scenes, and requestLlmPlan enforces no cumulative token budget or shared AbortSignal deadline across its two attempts (nor skips building retry messages after attempt 1 fails).
- **Impacto defensivo:** A verbose or prompt-injected LLM completion can consume the provider's full default output token ceiling on each of two attempts, plus up to 6,000 extra echoed characters of invalid output as billable input on retry (draining LLM token budgets, A2), and two slow calls can hold the single render worker for up to 120 s per job (A5).
- **Remediación recomendada:** Send a bounded max_tokens cap appropriate for 3-9 short scenes in callChatCompletions, pass a single shared AbortSignal deadline across both attempts in requestLlmPlan, and cap/skip echoing invalid output on retry (exiting immediately when attempt === 1 fails).

#### #33 · `X-8259bbcb08` — estimatePlanDuration omits MIN_SCENE_DURATION floor, bypassing Stage A and triggering two full TTS passes
- **Severidad:** Baja · **Clasificación:** CWE-636 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/quality.js:328` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** estimatePlanDuration (src/pipeline/quality.js:328-333) used by both Stage A's evaluatePlan gate and Stage B's revisePlan duration ceiling does not apply the MIN_SCENE_DURATION = 2.7 s floor enforced downstream by buildTimeline (src/pipeline/audio.js:66,82), so the pre-TTS duration gate underestimates multi-scene scripts by up to 3.45x (0.78 s vs 2.7 s per 1-word section scene).
- **Impacto defensivo:** Even with Stage A/B abort gates from F-2b92cc9d22 in place, an untrusted 200-scene script passes Stage A and triggers two full paid TTS synthesis passes (400 ElevenLabs HTTP requests, ~14,776 chars with 71-char 6-word scenes = ~1.48x the documented 10,000-credit free quota, A2; up to ~21,600 chars at 105 chars/scene) plus 400 ffmpeg loudnorm and 400 ffprobe invocations (A5). Similarly, a brief with duration = 160 and 1 x 6-word + 199 x 1-word scenes passes Stage A at 158.79 s while expanding to 540.0 s (3.375x target) across two 200-scene passes.
- **Remediación recomendada:** Export MIN_SCENE_DURATION from src/pipeline/audio.js (or share a constant) and apply Math.max(MIN_SCENE_DURATION, speechSeconds + scenePad(scene)) inside estimatePlanDuration (src/pipeline/quality.js:328-333).

#### #34 · `X-5d187ff586` — normalizeLlmPlan leaves scene.voice unbounded in length, violating I12 and feeding downstream ReDoS
- **Severidad:** Baja · **Clasificación:** CWE-20 / A05:2025 Injection / A06:2025 Insecure Design
- **Ubicación:** `src/pipeline/scriptwriter.js:497` · **Invariantes:** I12 · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** normalizeLlmPlan does not truncate or reject oversized scene.voice strings, violating stated invariant I12.
- **Impacto defensivo:** A hostile LLM response can amplify memory usage across draftPlan cloning and trigger polynomial ReDoS in truncateWords (F-9a3f47c8bd) or excessive TTS synthesis if plan revision passes are disabled.
- **Remediación recomendada:** Cap scene.voice length in normalizeLlmPlan (e.g., to format.voiceMaxChars * 2 or throw on excessive input) before returning the plan.

#### #35 · `F-f1c0b3432b` — ElevenLabs fetch follows HTTP redirects by default, enabling SSRF and xi-api-key forwarding
- **Severidad:** Baja · **Clasificación:** CWE-918 / A01:2025 Broken Access Control (SSRF)
- **Ubicación:** `src/pipeline/tts.js:210` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** fetchImpl is called without redirect: 'error' (or manual redirect validation restricting destination origin to https://api.elevenlabs.io).
- **Impacto defensivo:** A hostile or compromised P3 redirect can cause SSRF to loopback/internal services (for example, a 307/308 to http://127.0.0.1:4317/api/projects passes JSON that src/server.js:410 normalizes into a new queued video job, or returns internal error text via detail) and forwards ELEVENLABS_API_KEY to a third-party redirect target.
- **Remediación recomendada:** Pass redirect: 'error' to fetchImpl at src/pipeline/tts.js:210 so redirects from the TTS endpoint are rejected immediately.

#### #36 · `F-1d74af14cb` — Missing Cross-Origin-Resource-Policy header permits cross-origin media embedding and service probing
- **Severidad:** Baja · **Clasificación:** CWE-346 / A02:2025 Security Misconfiguration
- **Ubicación:** `src/server.js:138` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** `serveFile` (and JSON/SSE responses) do not set `Cross-Origin-Resource-Policy: same-origin` (or `X-Content-Type-Options: nosniff`) to block cross-origin subresource embedding.
- **Impacto defensivo:** An external site (`P1`) can fingerprint that ContextReel Studio is running via `/favicon.svg` or `/app.js`, and for projects created with known or predictable CLI `--project-id` values (`A4`), visually render private videos/posters and read side-channel metadata (`duration`, `videoWidth`, `videoHeight`).
- **Remediación recomendada:** Add `"Cross-Origin-Resource-Policy": "same-origin"` and `"X-Content-Type-Options": "nosniff"` to the response headers in `serveFile`, `sendJson`, `sendText`, and the SSE handler.

#### #37 · `X-2e1e69358a` — Studio HTTP responses omit frame-ancestors CSP, X-Frame-Options, and X-Content-Type-Options headers
- **Severidad:** Baja · **Clasificación:** CWE-693 / A02:2025 Security Misconfiguration
- **Ubicación:** `src/server.js:137` · **Invariantes:** — · **Origen:** cross-unit pass
- **Control ausente / causa raíz:** HTTP responses do not set Content-Security-Policy (with default-src 'self' and frame-ancestors 'none'), X-Frame-Options: DENY, or X-Content-Type-Options: nosniff.
- **Impacto defensivo:** Even after CSRF/Origin checks fix F-f1c0c470d5, a cross-origin page can clickjack the operator into launching same-origin video jobs that consume compute and API quotas; omitting nosniff also removes MIME-sniffing hardening.
- **Remediación recomendada:** Set X-Content-Type-Options: nosniff, X-Frame-Options: DENY, and Content-Security-Policy: default-src 'self'; media-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none' via a shared response-header helper in src/server.js (alongside CORP for F-1d74af14cb).

#### #38 · `X-b63c929a75` — Kokoro batch script performs unbounded recursive token-overflow retries and lacks per-scene or total deadlines
- **Severidad:** Baja · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `scripts/kokoro-batch.py:84` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** synthesize_text enforces no maximum recursion depth, retry count, or per-scene synthesis budget, and the main item loop enforces no cumulative character limit or elapsed-time deadline inside the batch process.
- **Impacto defensivo:** Token-overflowing inputs can multiply ONNX model.create() calls up to 2 * len(text) - 1 per scene (up to 679 calls for a 340-char scene, or unbounded amplification when paired with F-632746d904) and copy audio buffers at each tree level, exhausting CPU/memory until the 900 s parent timeout fires — which then cascades into the 16.7-hour per-scene fallback at src/pipeline/tts.js:330-354 (A5).
- **Remediación recomendada:** Add a maximum recursion depth and retry/chunk cap per scene in synthesize_text, avoid repeated list copies (use numpy.concatenate once or bounded chunk arrays), and enforce a cumulative character cap and elapsed-time deadline inside main() (returning a structured timeout error so the parent does not blindly retry per scene).

#### #39 · `X-b199095d70` — Unbounded child stdout/stderr and line-buffer accumulation in runCommand
- **Severidad:** Baja · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/proc.js:55` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** runCommand enforces no maximum byte limit on captured child stdout/stderr streams (unlike child_process.execFile's maxBuffer) before buffering them into memory, buffers duplicate copies in stdoutBuffer/stderrBuffer and calls .split(/\r?\n/) on every data event even when onStdoutLine and onStderrLine are absent, and only terminates the child after timeoutMs (30 s to 900 s).
- **Impacto defensivo:** Even if the downloaded media file size is capped (fixing F-e6b7f5764f), a crafted/corrupt P3 audio file (or verbose ffmpeg/ffprobe/hyperframes output triggered by P3/P2 inputs) can stream large volumes of metadata JSON or repeated per-frame error lines to stdout/stderr within the 30-60 s timeout (240-900 s for HyperFrames), duplicating the output across stdout/stderr and stdoutBuffer/stderrBuffer in V8 heap memory and causing severe CPU stall (repeated split on long newline-free output) or fatal OOM crashing the studio server or CLI process (A5, W6).
- **Remediación recomendada:** Add a configurable maxBytes cap (and optional discard/tail-only mode for callers like normalizeClipLoudness and extractPoster that ignore output or only log tails) in runCommand, killing the child process if exceeded before further buffering or JSON.parse; only allocate and split stdoutBuffer/stderrBuffer when onStdoutLine/onStderrLine callbacks are actually provided.

#### #40 · `X-7cbeb8dc59` — Unbounded cumulative scene-duration expansion in planVisualRepairs bypasses duration targets and preset hardMax
- **Severidad:** Baja · **Clasificación:** CWE-770 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/quality.js:848` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** readingTimeNeeded caps only each individual scene boost (6 s/scene/pass), while planVisualRepairs and retimeWithReadingBoosts enforce no cumulative total-duration budget against brief.duration, allowedDuration(brief.duration), or preset.durationRange.hardMax, and createVideo does not re-check timing before rendering.
- **Impacto defensivo:** Across 200 scenes and 2 repair passes, auto-repair can add up to 2,400 seconds (40 extra minutes, ~72,000 extra frames at 30 fps) to timeline.totalDuration, silently bypassing duration limits and preset hardMax or driving headless Chrome rendering into CPU/disk exhaustion until the 900 s render timeout (A5).
- **Remediación recomendada:** Cap the cumulative reading-time extension inside planVisualRepairs/retimeWithReadingBoosts against allowedDuration(brief.duration) and preset.durationRange.hardMax (failing cleanly when the remaining budget is exceeded) rather than adding up to 6 s per scene unconditionally.

#### #41 · `X-7726908928` — Stage C planVisualRepairs extends timeline duration without checking allowedDuration or preset hardMax
- **Severidad:** Baja · **Clasificación:** CWE-636 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/quality.js:848` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** Neither planVisualRepairs / retimeWithReadingBoosts (src/pipeline/quality.js:794-811,848-869) nor the Stage C loop (src/pipeline/index.js:277-341) enforces a total-duration ceiling or re-runs evaluateTiming after adding reading-time extensions.
- **Impacto defensivo:** Can inflate a passing video's timeline by up to +360 s (30 findings * 6 s * 2 passes; +36 s using the 0.6 s fallback) past brief.duration, allowedDuration, and preset.durationRange.hardMax (e.g. pushing a 502.2 s timeline to 862.2 s / 14.4 min, or a 24.3 s timeline to 132.3 s), increasing CPU render time on the single-worker queue up to the 900 s renderComposition timeout (A5, src/pipeline/hyperframes.js:75).
- **Remediación recomendada:** Cap cumulative reading-time extensions in retimeWithReadingBoosts/planVisualRepairs against allowedDuration(brief.duration) and preset.durationRange.hardMax (or fail Stage C when extended duration exceeds the allowed maximum).

#### #42 · `X-627e6b7f4f` — Polynomial regex backtracking in stripTrailingPunctuation on brief.context
- **Severidad:** Baja · **Clasificación:** CWE-400 / A06:2025 Insecure Design / LLM10 Unbounded Consumption
- **Ubicación:** `src/pipeline/scriptwriter.js:134` · **Invariantes:** — · **Origen:** variant search
- **Control ausente / causa raíz:** stripTrailingPunctuation (src/pipeline/scriptwriter.js:134) executes the same unanchored polynomial regex /[\s,;:.\-–—]+$/u as truncateWords on the full 6000-char context line before extractPointsFromContext truncates title to 58 chars (line 196) and buildOfflinePlan truncates detail to fmt.bodyMax (line 315).
- **Impacto defensivo:** A 6 KB brief.context string triggers up to ~18 million O(N^2) regex backtracking steps synchronously on the main Node.js thread (worse with 2-byte UTF-16 characters like U+2014 or U+2003 that bypass ASCII whitespace collapsing and 1-byte bitmap checks), briefly stalling the studio HTTP/SSE event loop per queued job. Impact is bounded to sub-second stalls by the 6000-char cap at src/pipeline/brief.js:182 and serial job execution in src/server.js:303-321.
- **Remediación recomendada:** Replace /[\s,;:.\-–—]+$/u in stripTrailingPunctuation (src/pipeline/scriptwriter.js:134) with a linear backward character-trim loop, and truncate before punctuation trimming in extractPointsFromContext.

#### #43 · `F-61cb44be97` — ElevenLabs HTTP error bodies are persisted and emitted without redacting ELEVENLABS_API_KEY
- **Severidad:** Baja · **Clasificación:** CWE-209 / A10:2025 Mishandling of Exceptional Conditions / LLM02
- **Ubicación:** `src/pipeline/tts.js:217` · **Invariantes:** — · **Origen:** unit review
- **Control ausente / causa raíz:** Neither synthesizeWithElevenLabs nor classifyElevenLabsError strips runtime.env.ELEVENLABS_API_KEY (or key-like prefixes) from remote HTTP error text before logging, emitting, or storing it.
- **Impacto defensivo:** If the upstream response echoes the key value within the first 260 characters, ELEVENLABS_API_KEY is written to disk and returned through SSE, GET /api/projects/:id, and CLI JSON output, exposing A2 to anyone viewing logs, exported projects, or reading the API via DNS rebinding.
- **Remediación recomendada:** Redact exact occurrences of runtime.env.ELEVENLABS_API_KEY (when non-empty) and sk_-prefixed tokens from detail and thrown error messages before returning, emitting, or persisting them.

## 4. Primitivas de Defensa en Profundidad

Estas condiciones no constituyen una vulnerabilidad directa por sí solas, pero amplifican el impacto si se combinan con otra falla:

### P1 · `X-b33ff326d7` — childEnv inherits operator API keys into HyperFrames, Kokoro, SAPI, and probe subprocesses
- **Ubicación:** `src/config.js:215` · **Severidad base:** Baja
- **Requisito para impacto:** A separate vulnerability, environment-dumping debug/error path, or compromised dependency inside a spawned subprocess (HyperFrames/Chrome, Python/kokoro_onnx, PowerShell, or child FFmpeg/FFprobe) that reads or emits its inherited environment variables.
- **Efecto potencial:** Disclosure of ELEVENLABS_API_KEY, CONTEXTREEL_LLM_API_KEY, DEEPSEEK_API_KEY, and OPENAI_API_KEY from the child environment without reading .env from disk (including secrets set only in parent process.env).

### P2 · `X-adf56de6ab` — probeMedia and extractPoster pass full runtime.env containing API keys to ffprobe and ffmpeg
- **Ubicación:** `src/pipeline/audio.js:21` · **Severidad base:** Baja
- **Requisito para impacto:** A separate vulnerability, environment-dumping error/debug path, or compromised dependency inside ffprobe or ffmpeg that reads or outputs its inherited process environment.
- **Efecto potencial:** Immediate access to operator API keys in runtime.env without reading .env from disk (including secrets present only in parent process.env).

### P3 · `X-5dac1dc8f8` — runCommand timeout sends non-escalating child.kill() without process-tree termination or AbortSignal support
- **Ubicación:** `src/pipeline/proc.js:31` · **Severidad base:** Baja
- **Requisito para impacto:** An external subprocess (hyperframes, headless Chrome, ffmpeg, ffprobe, or Python/ONNX native code) that traps, ignores, or defers SIGTERM on POSIX or spawns a grandchild that inherits stdout/stderr pipes and outlives the parent after child.kill() (neither scripts/kokoro-batch.py nor scripts/sapi-tts.ps1 spawns grandchildren or traps SIGTERM in repository code).
- **Efecto potencial:** Per-call timeouts across tts.js, audio.js, and hyperframes.js hang indefinitely instead of returning, leaking orphan processes, holding the HyperFrames lock, and permanently stalling the single-concurrency studio queue until server restart.

### P4 · `F-e16cc14e68` — Full runtime environment containing API keys is passed to FFmpeg and TTS subprocesses
- **Ubicación:** `src/pipeline/tts.js:40` · **Severidad base:** Baja
- **Requisito para impacto:** A separate vulnerability, debug/crash environment dump, or compromised dependency inside ffmpeg, python/kokoro_onnx, powershell, or hyperframes tts that reads or outputs process environment variables.
- **Efecto potencial:** Exposure of ELEVENLABS_API_KEY, CONTEXTREEL_LLM_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY, and other operator environment variables loaded into runtime.env without needing to read .env from disk.

## 5. Hechos Abiertos para Verificación Operativa

Puntos dependientes de binarios externos (`hyperframes`, `ffmpeg`, `kokoro-onnx`) o del entorno del operador que quedan fuera del código fuente propio:

1. **`C-1-v001`:** External dependency hyperframes@0.10.46 invoked by runCheck and renderComposition may start a local HTTP server (it depends on @hono/node-server and hono) without Host header validation during check or render. — *Qué decide:* Whether hyperframes@0.10.46 binds a local HTTP server during check or render (as opposed to only studio/serve commands) and whether that server validates Host headers; readable in https://github.com/heygen-com/hyperframes at version 0.10.46 (or its compiled node_modules/hyperframes/dist/ artifacts).
2. **`C-1-v004`:** contextreel doctor emits unfiltered hyperframesDoctor.stdout and hyperframesDoctor.stderr on stdout/JSON while hyperframes runs with childEnv(runtime) containing operator API keys — *Qué decide:* Whether the external hyperframes@0.10.46 doctor subcommand prints any inherited environment variables (CONTEXTREEL_LLM_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY, or ELEVENLABS_API_KEY) to stdout or stderr; readable in the hyperframes@0.10.46 package CLI source for the doctor command.
3. **`C-2-v004`:** Error tails from hyperframes tts, check, and render are emitted and persisted unredacted while hyperframes runs with childEnv(runtime) containing operator API keys — *Qué decide:* Whether the external hyperframes@0.10.46 tts, check, or render subcommands print inherited API key environment variables to stdout or stderr on failure; readable in the hyperframes@0.10.46 package CLI source.
4. **`C-1-v007`:** normalizeCheckReport and Stage C ignore section.ok === false, section.errorCount > 0, latestCheck.timedOut, and latestCheck.exitCode, potentially accepting a failed or timed-out hyperframes check run. — *Qué decide:* Whether hyperframes@0.10.46 `check --json --no-cache --samples 9` can emit `ok: true` while a section reports `ok: false` or `errorCount > 0` without a `severity: "error"` entry in `findings`, or emit an earlier `{ "ok": true }` JSON line before timing out or failing; readable in the installed `hyperframes@0.10.46` package source (not part of this repository).
5. **`C-1-v009`:** Unbounded scene.headline and scene.body from normalizeScriptPlan bypass evaluatePlan when brief.format is an Object.prototype key (F-632746d904) and reach shortenText (/[\s,;:.\-–—]+$/u) via planVisualRepairs with max set to 86% or 80% of the unbounded length, causing O(N^2) ReDoS. — *Qué decide:* Whether hyperframes@0.10.46 check --json --no-cache --samples 9 (outside repository source) returns a JSON report containing a layout or motion finding (rather than failing without a report or emitting only lint/runtime findings) for a generated index.html with data-width='undefined' data-height='undefined' and a ~500 KB headline/body.
6. **`C-2-v009`:** Polynomial backtracking in readingTimeNeeded (/on screen\s+([\d.]+)\s*s[\s\S]*?under (?:its|the)\s+([\d.]+)\s*s/i) on untrusted scene text echoed inside a craft/line_unread finding message when brief.format bypasses evaluatePlan limits (F-632746d904). — *Qué decide:* Whether hyperframes@0.10.46 check --json --no-cache --samples 9 (outside repository source) interpolates raw scene text into craft/line_unread finding.message and returns such a finding for a composition with data-width='undefined'.
7. **`C-1-c001`:** F-13b92de6f5 -> F-e16cc14e68 / X-adf56de6ab: P3 (ElevenLabs HTTPS endpoint or TLS intermediary) returns a crafted non-MP3 HTTP 200 payload (>= 800 bytes) written verbatim to assets/audio/sN.mp3 and passed without -f or -protocol_whitelist to ffmpeg (normalizeClipLoudness) and ffprobe (probeAudioDuration -> probeMedia), both inheriting raw runtime.env containing CONTEXTREEL_LLM_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY, and ELEVENLABS_API_KEY. — *Qué decide:* Whether the operator's installed ffmpeg/ffprobe binaries (outside this repository) allow an auto-probed .mp3-named local file without -f or -protocol_whitelist to read and exfiltrate process environment variables (for example, via a playlist/protocol feature reading /proc/self/environ on Linux combined with outbound sub-resource fetch, or a demuxer/decoder memory-disclosure or code-execution vulnerability); verifiable against the exact ffmpeg/ffprobe build version and enabled demuxers/protocols on the operator host.
8. **`C-2-c001`:** X-97d6cc2fc3 -> F-e16cc14e68 / X-b33ff326d7: On a multi-user Windows host with a shared writable TEMP/TMP directory and espeakng_loader.get_data_path() length >= 200, an unprivileged co-tenant pre-creates hyperframes-espeak-ng-data (or a symlink/junction) to feed crafted espeak-ng data files into scripts/kokoro-batch.py or hyperframes tts, both of which inherit operator API keys via childEnv(runtime). — *Qué decide:* Whether the installed espeak-ng / espeakng_loader / kokoro_onnx native library (outside this repository) allows crafted data files in EspeakConfig(data_path=...) to read or emit inherited process environment variables (or achieve code execution exposing secrets present solely in parent process.env); verifiable by auditing the installed espeak-ng version and data-file parser.
9. **`C-3-c001`:** F-f1c0c470d5 / X-9e9ca68b68 / F-13b92de6f5 -> X-5dac1dc8f8: A job started by P1 (CSRF POST /api/projects) or P2 (--script) or fed crafted media by P3 reaches a runCommand timeout in hyperframes, ffmpeg, ffprobe, or Kokoro; runCommand sends only a single non-escalating child.kill() (SIGTERM) without process-group/tree termination and waits for close/error, stalling the single-concurrency studio worker indefinitely. — *Qué decide:* Whether any registerBrowserSessionCleanup callback or pending browser-launch promise in hyperframes@0.10.46, or the installed ffmpeg/ffprobe/Python ONNX native binaries (outside this repository), can remain unsettled or keep inherited stdout/stderr pipes open indefinitely after SIGTERM; verifiable by auditing all registerBrowserSessionCleanup callers in hyperframes@0.10.46 and testing signal termination of the installed binaries.
10. **`F-13b92de6f5`:**  — *Qué decide:* The operator's installed FFmpeg/FFprobe build enables container/playlist demuxers or non-file protocols when auto-probing an .mp3-named local file without -f or -protocol_whitelist.
11. **`X-97d6cc2fc3`:**  — *Qué decide:* ContextReel runs on a multi-user Windows host where tempfile.gettempdir() resolves to a directory writable by other local users (for example, a shared TEMP/TMP path or fallback C:\Temp) and espeakng_loader.get_data_path() is at least 200 characters long.
12. **`X-6e317daf6c`:**  — *Qué decide:* The configured LLM endpoint or an intermediary proxy echoes part or all of the submitted Bearer API key in a non-2xx HTTP error response body.
13. **`X-83f109c437`:**  — *Qué decide:* The configured LLM endpoint allows large default output completions when max_tokens is omitted (or returns malformed non-JSON on the first attempt).
14. **`F-61cb44be97`:**  — *Qué decide:* The ElevenLabs API or an intermediary proxy echoes part or all of the submitted xi-api-key header in a non-2xx HTTP response body.

## 6. Hoja de Ruta de Remediación Sugerida

1. **Lote 1 (P0 — `src/server.js`):** Validar `Host` contra lista blanca (`127.0.0.1:<port>`, `localhost:<port>`, `[::1]:<port>`), exigir `Content-Type: application/json` y `Origin`/`Sec-Fetch-Site` en `POST /api/*`, añadir `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `Cross-Origin-Resource-Policy: same-origin`, y acotar `jobs`, `queue` y conexiones SSE.
2. **Lote 2 (P1 — `src/cli.js` y `src/config.js`):** Redactar secretos en `doctor --json` (reutilizando `safePublicCapabilities`) y en la salida de texto (`llm.baseUrl`), endurecer `parseArgv` para no reinterpretar valores que inicien con `--`, y hacer *fail-closed* cuando se solicita un motor TTS específico (`--tts kokoro` / `CONTEXTREEL_TTS=kokoro`).
3. **Lote 3 (P1/P2 — `src/pipeline/*`):** Sustituir `FORMATS[x]` por `Object.hasOwn(FORMATS, x)`, eliminar complejidades cuadráticas/cúbicas y regex con backtracking, fijar `redirect: "error"` y topes de tamaño/tiempo/presupuesto en clientes LLM y ElevenLabs, redactar claves en cuerpos de error, restringir demuxer/protocolo en `ffmpeg`, y aislar `childEnv` para no heredar API keys a subprocesos que no las requieren.
