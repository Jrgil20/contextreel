# Plan de Remediación de Seguridad por Olas — ContextReel

- **Fecha:** 2026-12-30
- **Auditoría base:** [`2026-12-30-auditoria-seguridad.md`](2026-12-30-auditoria-seguridad.md) (43 hallazgos confirmados + 4 primitivas)
- **Modelo de amenazas:** [`THREAT-MODEL.md`](../../THREAT-MODEL.md)

## 1. Estado Actual

| Bloque | Hallazgos confirmados | Primitivas | Estado |
| --- | ---: | ---: | --- |
| **Lote ejecutado en PR #2 (P0 + P1 crítico)** | **9** | **1** | **Cerrado y verificado (`pnpm test`: 64/64)** |
| **Ola A** — Validación determinista y complejidad lineal (`brief`, `social-presets`, `quality`, `scriptwriter`, `composition`) | 13 | 0 | Cerrada (2026-12-31) |
| **Ola B** — Clientes HTTP LLM/ElevenLabs y presupuestos del pipeline (`llm`, `tts`, `index`) | 18 | 0 | Cerrada (2026-12-31) |
| **Ola C** — Subprocesos, FFmpeg y Kokoro Python (`audio`, `proc`, `kokoro-batch.py`) | 3 | 3 | Cerrada (2026-12-31) |
| **Ola D** — Verificación integral (`pnpm test`, `pnpm test:integration` y re-auditoría incremental) | — | — | Cerrada (2026-12-31) |
| **Total** | **43** | **4** | **43/43 cerrados**; ver [`cierre`](2026-12-31-cierre-remediacion.md) |

## 2. Controles Ya Implementados (PR #2)

| ID | Severidad | Archivo | Control aplicado |
| --- | --- | --- | --- |
| `F-bfe9d7b571` | Alta | `src/server.js:379` | Validación estricta de `Host` y `req.url` relativo en `src/server.js` (403/400) + test en `test/server.test.js`. |
| `F-f1c0c470d5` | Alta | `src/server.js:408` | Exige `Content-Type: application/json` (415) y valida `Origin`/`Sec-Fetch-Site` (403) en `POST /api/projects` + test. |
| `F-e8e8414388` | Media | `src/cli.js:50` | `VALUE_OPTIONS` y soporte `--` en `parseArgv` (`src/cli.js`) + tests en `test/cli.test.js`. |
| `F-f6cf20646e` | Media | `src/cli.js:238` | `doctor --json` usa `safePublicCapabilities(caps)` (`src/cli.js`, `src/config.js`) + test. |
| `X-15d477e360` | Media | `src/config.js:272` | TTS local forzado no disponible cae *fail-closed* a `silent` sin invocar ElevenLabs (`src/config.js`) + test. |
| `X-00b85bfac0` | Media | `src/server.js:204` | Límites `MAX_QUEUED_JOBS=16`, `MAX_IN_MEMORY_JOBS=64`, `MAX_SSE_LISTENERS_PER_JOB=16`, poda y limpieza de `job.script` (`src/server.js`). |
| `X-83472b6dfa` | Baja | `src/cli.js:185` | `printDoctor` usa `redactUrlForDisplay(baseUrl)` eliminando credenciales, query y hash (`src/cli.js`, `src/config.js`) + test. |
| `F-1d74af14cb` | Baja | `src/server.js:138` | Cabecera `Cross-Origin-Resource-Policy: same-origin` en todas las respuestas HTTP/SSE (`src/server.js`) + test. |
| `X-2e1e69358a` | Baja | `src/server.js:137` | Cabeceras `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Content-Security-Policy: frame-ancestors 'none'` (`src/server.js`) + test. |
| `X-b33ff326d7` *(primitiva)* | Baja | `src/config.js:215` | `childEnv` elimina `ELEVENLABS_API_KEY`, `CONTEXTREEL_LLM_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY` y `OPENROUTER_API_KEY` antes de lanzar subprocesos (`src/config.js`) + test. |

## 3. Ola A — Validación determinista y complejidad lineal (Pipeline puro)

- **Objetivo:** Eliminar lookups en prototipo (`FORMATS`), complejidades cuadráticas/cúbicas y ReDoS, y hacer cumplir los límites de escena/duración en funciones puras sin red ni render.
- **Archivos alcance:** `src/pipeline/brief.js`, `src/pipeline/composition.js`, `src/pipeline/quality.js`, `src/pipeline/scriptwriter.js`, `src/pipeline/social-presets.js`
- **Verificación:** `pnpm test`
- **Pruebas nuevas requeridas:** Tests unitarios con `format: "constructor"`, `keyPoints` duplicados grandes, `scene.voice` largo (>2000 chars), cadenas con puntuación repetida sin backtracking, y `planVisualRepairs` respetando `hardMax`.

| ID | Sev. | Ubicación | Remediación puntual |
| --- | --- | --- | --- |
| `F-b410d1a273` | Media | `src/pipeline/brief.js:141` | Stop iterating in normalizeKeyPoints as soon as cleaned.length >= MAX_KEY_POINTS, and track lowercase keys in a Set while capping scanned input elements. |
| `F-632746d904` | Media | `src/pipeline/brief.js:163` | Guard format lookups with Object.hasOwn(FORMATS, source.format) at src/pipeline/brief.js:163 and Object.hasOwn(FORMATS, formatId) at src/pipeline/brief.js:235, and bypass the DP loop in splitCaptionChunks (src/pipeline/composition.js:108) when words.length exceeds 80. |
| `X-f28eeadf9f` | Media | `src/pipeline/composition.js:125` | In splitCaptionChunks (src/pipeline/composition.js:112-158), fall back immediately to the existing O(n) greedy splitter (lines 161-175) when n exceeds a safe cap (e.g., 120 words), and change line 125 to `for (let start = Math.max(chunk - 1, end - maxWords); start < end; start += 1)` so unreachable transitions where wc > maxWords are never iterated. |
| `F-9a3f47c8bd` | Media | `src/pipeline/quality.js:50` | Cap scene.voice length in normalizeScriptPlan and normalizeLlmPlan, and replace /[\s,;:.\-–—]+$/u in truncateWords (and stripTrailingPunctuation) with a linear backward character trim loop or slice to maxChars before trimming. |
| `X-a79c2d0a96` | Media | `src/pipeline/quality.js:659` | Compress toward allowedDuration without stopping prematurely at 12 iterations (or mark excess script plans unaccepted and abort at src/pipeline/index.js:199 before paid TTS synthesis), and define an explicit compression/rejection policy for role="section" scenes. |
| `X-f5880a6539` | Media | `src/pipeline/quality.js:550` | Cap scene.voice length in normalizeScriptPlan and normalizeLlmPlan, replace /[\s,;:.\-–—]+$/u in truncateWords with a linear backward character-trim loop, and guard FORMATS/SOCIAL_PRESETS lookups with Object.hasOwn (F-632746d904). |
| `X-9f295bd5e8` | Media | `src/pipeline/scriptwriter.js:419` | Cap kicker, headline, body, and voice lengths on ingest, enforce an aggregate word/character budget tied to brief.duration (and operator-configured maximum), and require explicit brief/CLI opt-in rather than raw.longform or single-scene overflow to enable longform mode. |
| `X-f41199ba15` | Media | `src/pipeline/composition.js:117` | Cap scene.voice length/word count in normalizeScriptPlan and normalizeLlmPlan, guard FORMATS lookups with Object.hasOwn (F-632746d904), and in splitCaptionChunks lower-bound start to Math.max(chunk - 1, end - maxWords) (making the DP O(n * maxWords) per chunk) and fall back immediately to greedy chunking above a safe word limit. |
| `X-8259bbcb08` | Baja | `src/pipeline/quality.js:328` | Export MIN_SCENE_DURATION from src/pipeline/audio.js (or share a constant) and apply Math.max(MIN_SCENE_DURATION, speechSeconds + scenePad(scene)) inside estimatePlanDuration (src/pipeline/quality.js:328-333). |
| `X-5d187ff586` | Baja | `src/pipeline/scriptwriter.js:497` | Cap scene.voice length in normalizeLlmPlan (e.g., to format.voiceMaxChars * 2 or throw on excessive input) before returning the plan. |
| `X-7cbeb8dc59` | Baja | `src/pipeline/quality.js:848` | Cap the cumulative reading-time extension inside planVisualRepairs/retimeWithReadingBoosts against allowedDuration(brief.duration) and preset.durationRange.hardMax (failing cleanly when the remaining budget is exceeded) rather than adding up to 6 s per scene unconditionally. |
| `X-7726908928` | Baja | `src/pipeline/quality.js:848` | Cap cumulative reading-time extensions in retimeWithReadingBoosts/planVisualRepairs against allowedDuration(brief.duration) and preset.durationRange.hardMax (or fail Stage C when extended duration exceeds the allowed maximum). |
| `X-627e6b7f4f` | Baja | `src/pipeline/scriptwriter.js:134` | Replace /[\s,;:.\-–—]+$/u in stripTrailingPunctuation (src/pipeline/scriptwriter.js:134) with a linear backward character-trim loop, and truncate before punctuation trimming in extractPointsFromContext. |

## 4. Ola B — Clientes HTTP LLM/ElevenLabs y presupuestos acumulados

- **Objetivo:** Acotar tamaño de respuesta, desactivar redirecciones (`redirect: "error"`), redactar API keys en cuerpos de error, aplicar `max_tokens`/presupuestos acumulados y respetar fallos de Etapa A/B sin quemar cuota.
- **Archivos alcance:** `src/pipeline/index.js`, `src/pipeline/llm.js`, `src/pipeline/tts.js`
- **Verificación:** `pnpm test`
- **Pruebas nuevas requeridas:** Mocks de `fetch` verificando rechazo en respuestas > tope, `redirect: "error"`, redacción de `ELEVENLABS_API_KEY` y `CONTEXTREEL_LLM_API_KEY` en errores HTTP, y aborto ante Etapa A/B no aceptada o presupuesto agotado.

| ID | Sev. | Ubicación | Remediación puntual |
| --- | --- | --- | --- |
| `F-2b92cc9d22` | Media | `src/pipeline/index.js:199` | Throw an error when !evaluation?.passed after the Stage A loop (src/pipeline/index.js:199) and when !timingEval?.passed after the Stage B loop (src/pipeline/index.js:269) before starting TTS synthesis or HyperFrames rendering. |
| `F-1513a9a8f0` | Media | `src/pipeline/llm.js:93` | Stream-read res.body with a strict byte cap (for example 256 KB), aborting the response if exceeded before UTF-8 decoding or JSON.parse, and set a bounded max_tokens in the request payload. |
| `F-bf7bfd74f9` | Media | `src/pipeline/tts.js:189` | Enforce a configurable per-job total character cap and cumulative elapsed-time deadline across all per-scene loops in src/pipeline/tts.js (propagating an AbortSignal deadline into every fetch/runCommand), and do not retry ElevenLabs requests when error.name === 'TimeoutError' or 'AbortError'. |
| `F-e6b7f5764f` | Media | `src/pipeline/tts.js:241` | Reject responses whose Content-Length exceeds a strict cap (e.g., 10 MB for audio, 64 KB for error text) and read response.body incrementally with a hard byte counter that cancels the stream once exceeded, plus a total per-job audio byte cap. |
| `X-6983bcf996` | Media | `src/pipeline/tts.js:217` | Read response.body via a shared stream reader helper with a strict byte cap (for example 4 KB) that cancels the reader once exceeded, then UTF-8 decode, normalize whitespace, and slice to 260 characters; enforce the same byte cap when handling 2xx responses (F-e6b7f5764f) and LLM responses (F-1513a9a8f0, X-2f932598af). |
| `X-b9b171d418` | Media | `src/pipeline/tts.js:330` | Pass a shared job AbortSignal deadline into synthesizeWithKokoro, enforce a cumulative character/duration cap, and rethrow instead of falling back to the per-scene hyperframes tts loop when the batch attempt failed due to timeout (res.timedOut). |
| `X-1936bd2a48` | Media | `src/pipeline/tts.js:551` | Track a single job-level deadline across the candidates loop in synthesizePlan, stop fallback when the deadline is exhausted (or after partial paid synthesis without explicit opt-in), and separate post-synthesis probe/loudness errors from provider-level fallback so valid paid clips are not wiped by clearAudioDir. |
| `F-13b92de6f5` | Media | `src/pipeline/tts.js:245` | Validate that response.headers.get('content-type') indicates audio (e.g., audio/mpeg) and check MP3 header bytes before writing; pass -protocol_whitelist file and explicit -f mp3 (for .mp3) or -f wav (for .wav) in normalizeClipLoudness. |
| `X-89397429d0` | Baja | `src/pipeline/index.js:215` | When audioResult?.fallback?.from is returned after a Stage B pass, clone caps for subsequent passes with caps.tts.available[from].available = false and caps.tts.selected = audioResult.provider so a failed or quota-exhausted provider is not retried in the same job. |
| `X-5e7e1f93da` | Baja | `src/pipeline/index.js:221` | Record failed providers from audioResult.fallback (at minimum quota, auth, and timeout failures) across Stage B attempts and exclude them from candidates on subsequent passes in synthesizePlan. |
| `X-9e9ca68b68` | Baja | `src/pipeline/index.js:277` | Create a single configurable job deadline/AbortSignal in createVideo (and enforce/support cancellation in src/server.js runJob), compute remaining timeoutMs for every runCheck, renderComposition, probeMedia, and extractPoster call, and fail immediately when latestCheck.timedOut is true. |
| `F-031ca25ade` | Baja | `src/pipeline/llm.js:3` | Reject oversized LLM content strings (for example > 100 KB) in extractJsonObject and strip markdown code fences using indexOf("```") string slicing rather than /```(?:json)?\s*([\s\S]*?)```/i. |
| `X-2f932598af` | Baja | `src/pipeline/llm.js:88` | Read res.body through a shared streaming helper that aborts and cancels the reader once a small cap (e.g., 16 KB for error bodies) is exceeded; reuse it for llm.js:93 (F-1513a9a8f0) and tts.js:241 (F-e6b7f5764f). |
| `X-37edc9cd91` | Baja | `src/pipeline/llm.js:81` | Pass redirect: "error" in the fetchImpl options at src/pipeline/llm.js:81 (matching the fix for F-f1c0b3432b at src/pipeline/tts.js:210). |
| `X-6e317daf6c` | Baja | `src/pipeline/llm.js:89` | Add a shared secret-redaction helper that removes runtime.llm.apiKey and ELEVENLABS_API_KEY (when non-empty) plus sk_/sk- token prefixes from remote error bodies before building errors at src/pipeline/llm.js:89 and src/pipeline/tts.js:217 (F-61cb44be97). |
| `X-83f109c437` | Baja | `src/pipeline/llm.js:75` | Send a bounded max_tokens cap appropriate for 3-9 short scenes in callChatCompletions, pass a single shared AbortSignal deadline across both attempts in requestLlmPlan, and cap/skip echoing invalid output on retry (exiting immediately when attempt === 1 fails). |
| `F-f1c0b3432b` | Baja | `src/pipeline/tts.js:210` | Pass redirect: 'error' to fetchImpl at src/pipeline/tts.js:210 so redirects from the TTS endpoint are rejected immediately. |
| `F-61cb44be97` | Baja | `src/pipeline/tts.js:217` | Redact exact occurrences of runtime.env.ELEVENLABS_API_KEY (when non-empty) and sk_-prefixed tokens from detail and thrown error messages before returning, emitting, or persisting them. |

## 5. Ola C — Subprocesos, validación multimedia FFmpeg y Kokoro Python

- **Objetivo:** Validar firmas/demuxer y `-protocol_whitelist file` en entradas de audio para FFmpeg, acotar `stdout`/`stderr` y escalar `SIGKILL` en `runCommand`, y endurecer `scripts/kokoro-batch.py` (directorio temporal seguro y límites de recursión/tiempo).
- **Archivos alcance:** `scripts/kokoro-batch.py`, `src/pipeline/audio.js`, `src/pipeline/proc.js`
- **Verificación:** `pnpm test`
- **Pruebas nuevas requeridas:** Tests en `test/tts.test.js` y `test/config.test.js` cubriendo encabezados inválidos de `.mp3`, argumentos de FFmpeg con `-protocol_whitelist file`, truncado de buffers en `runCommand` y validación de `scripts/kokoro-batch.py`.

| ID | Sev. | Ubicación | Remediación puntual |
| --- | --- | --- | --- |
| `X-97d6cc2fc3` | Baja | `scripts/kokoro-batch.py:32` | Use a per-user directory under LOCALAPPDATA (or tempfile.mkdtemp with restricted ACLs) and reject reparse points/symlinks before passing data_path to EspeakConfig. |
| `X-b63c929a75` | Baja | `scripts/kokoro-batch.py:84` | Add a maximum recursion depth and retry/chunk cap per scene in synthesize_text, avoid repeated list copies (use numpy.concatenate once or bounded chunk arrays), and enforce a cumulative character cap and elapsed-time deadline inside main() (returning a structured timeout error so the parent does not blindly retry per scene). |
| `X-b199095d70` | Baja | `src/pipeline/proc.js:55` | Add a configurable maxBytes cap (and optional discard/tail-only mode for callers like normalizeClipLoudness and extractPoster that ignore output or only log tails) in runCommand, killing the child process if exceeded before further buffering or JSON.parse; only allocate and split stdoutBuffer/stderrBuffer when onStdoutLine/onStderrLine callbacks are actually provided. |

### Primitivas restantes a cubrir en Ola C

- **`X-adf56de6ab`** (`src/pipeline/audio.js:21`): probeMedia and extractPoster pass full runtime.env containing API keys to ffprobe and ffmpeg
- **`X-5dac1dc8f8`** (`src/pipeline/proc.js:31`): runCommand timeout sends non-escalating child.kill() without process-tree termination or AbortSignal support
- **`F-e16cc14e68`** (`src/pipeline/tts.js:40`): Full runtime environment containing API keys is passed to FFmpeg and TTS subprocesses

## 6. Ola D — Verificación Integral y Cierre de Auditoría

1. Ejecutar `pnpm test` (suite unitaria completa en verde).
2. Ejecutar `pnpm test:integration` en solitario (sin otro render en paralelo) para verificar un render MP4 real completo.
3. Actualizar el estado de cada hallazgo en [`2026-12-30-auditoria-seguridad.md`](2026-12-30-auditoria-seguridad.md) y registrar el commit de cierre.
4. Para ejecutar las Olas A–C con mínimo consumo de cuota del modelo principal, ver la estrategia de delegación por archivo en [`docs/SETUP-ENTORNO-Y-AGENTES.md`](../SETUP-ENTORNO-Y-AGENTES.md).
