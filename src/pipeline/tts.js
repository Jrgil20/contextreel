import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { respellForVoice } from "./pronunciation.js";
import { childEnv, detectCapabilities, getTtsSettings } from "../config.js";
import { probeAudioDuration, requireFfmpeg } from "./audio.js";
import { runCommand } from "./proc.js";
import { BodyLimitError, cancelBody, readCappedBody, readErrorDetail, redactSecrets, remoteError } from "./http.js";
import { BudgetError, createJobBudget } from "./job.js";

export function getTtsSpeed(runtime) {
  const raw = Number(runtime.env.CONTEXTREEL_TTS_SPEED);
  if (!Number.isFinite(raw)) return 1;
  return Math.round(Math.max(0.7, Math.min(1.25, raw)) * 100) / 100;
}

/**
 * Level every synthesized scene clip to a consistent speech loudness target (-16 LUFS, -1.5 dBTP)
 * so voice volume stays clear and even across scenes. Keep the original on ordinary FFmpeg failures.
 */
export async function normalizeClipLoudness(runtime, file, { signal, timeoutMs = 60000 } = {}) {
  if (!runtime.tools.ffmpegPath || !fs.existsSync(file)) return false;
  const ext = path.extname(file).toLowerCase();
  if (ext !== ".mp3" && ext !== ".wav") return false;
  const tmp = file.replace(/(\.[^.]+)$/, ".norm$1");
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-protocol_whitelist",
    "file",
    "-f",
    ext.slice(1),
    "-i",
    file,
    "-af",
    "loudnorm=I=-16:TP=-1.5:LRA=11",
    "-ar",
    "44100",
  ];
  if (ext === ".wav") args.push("-c:a", "pcm_s16le", "-ac", "1");
  else args.push("-c:a", "libmp3lame", "-b:a", "128k", "-ac", "1");
  args.push(tmp);
  try {
    const res = await runCommand(runtime.tools.ffmpegPath, args, {
      env: childEnv(runtime),
      timeoutMs,
      signal,
    });
    if (res.code === 0 && !res.aborted && !res.timedOut && fs.existsSync(tmp) && fs.statSync(tmp).size > 500) {
      fs.renameSync(tmp, file);
      return true;
    }
  } catch {
    // keep original clip
  }
  try {
    fs.rmSync(tmp, { force: true });
  } catch {
    // ignore temp cleanup
  }
  return false;
}

function kokoroCacheFiles(env) {
  const root = path.join(os.homedir(), ".cache", "hyperframes", "tts");
  return {
    model: env.HYPERFRAMES_KOKORO_MODEL || path.join(root, "models", "kokoro-v1.0.onnx"),
    voices: env.HYPERFRAMES_KOKORO_VOICES || path.join(root, "voices", "voices-v1.0.bin"),
  };
}

export const KOKORO_VOICES = {
  es: ["ef_dora"],
  en: ["af_heart", "af_nova", "af_sky", "am_adam", "am_michael", "bf_emma", "bf_isabella", "bm_george"],
};

export const KOKORO_VOICE_LABELS = {
  ef_dora: "Dora (español, femenina)",
  af_heart: "Heart (inglés, femenina)",
  af_nova: "Nova (inglés, femenina)",
  af_sky: "Sky (inglés, femenina)",
  am_adam: "Adam (inglés, masculina)",
  am_michael: "Michael (inglés, masculina)",
  bf_emma: "Emma (inglés, femenina)",
  bf_isabella: "Isabella (inglés, femenina)",
  bm_george: "George (inglés, masculina)",
};

const PROVIDER_PRIORITY = ["elevenlabs", "kokoro", "sapi", "silent"];

export function requireEngine(runtime) {
  requireFfmpeg(runtime);
  if (!runtime.tools.hyperframesCli) {
    throw new Error(
      "No se encontró el motor HyperFrames. Ejecuta `pnpm install` en la raíz del proyecto (dependencia hyperframes).",
    );
  }
}

export function resolveKokoroVoice(brief) {
  const lang = brief.language === "en" ? "en" : "es";
  const allowed = KOKORO_VOICES[lang];
  const requested = brief.voice && brief.voice !== "auto" ? brief.voice : null;
  if (requested && allowed.includes(requested)) return requested;
  return allowed[0];
}

function voiceLabel(provider, brief, caps, runtime) {
  const lang = brief.language === "en" ? "en" : "es";
  if (provider === "kokoro") {
    const voice = resolveKokoroVoice(brief);
    return { voice, label: `Kokoro · ${KOKORO_VOICE_LABELS[voice] || voice}` };
  }
  if (provider === "elevenlabs") {
    const settings = getTtsSettings(runtime);
    return { voice: settings.elevenlabsVoiceId, label: `ElevenLabs · ${settings.elevenlabsModelId}` };
  }
  if (provider === "sapi") {
    return { voice: `sapi-${lang}`, label: `Windows SAPI (${lang === "es" ? "español" : "inglés"})` };
  }
  return { voice: "none", label: "Sin locución" };
}

/**
 * Classify ElevenLabs HTTP/API errors into actionable categories (quota, rate_limit, auth, server, other)
 * so the pipeline can avoid pointless retries and fall back cleanly to a local TTS engine.
 */
export function classifyElevenLabsError(status, detailText = "") {
  const clean = redactSecrets({}, detailText).replace(/\s+/g, " ").trim();
  const detail = clean.slice(0, 260);
  const lower = clean.toLowerCase();
  const isQuotaText =
    lower.includes("quota_exceeded") ||
    lower.includes("insufficient_credits") ||
    lower.includes("credit") && lower.includes("limit") ||
    lower.includes("paid_plan_required") ||
    lower.includes("exceeds your quota");

  if (status === 402 || isQuotaText) {
    return {
      kind: "quota",
      httpStatus: status,
      retryable: false,
      quotaExhausted: true,
      userMessage: `ElevenLabs rechazó la solicitud por cuota/créditos insuficientes o plan requerido (HTTP ${status || "?"})${detail ? `: ${detail}` : ""}`,
    };
  }
  if (status === 401 || status === 403 || lower.includes("invalid_api_key") || lower.includes("unauthorized")) {
    return {
      kind: "auth",
      httpStatus: status,
      retryable: false,
      quotaExhausted: false,
      userMessage: `ElevenLabs rechazó la autenticación o permisos (HTTP ${status || "?"})${detail ? `: ${detail}` : ""}`,
    };
  }
  if ([408, 504, 524].includes(status) || lower.includes("timeout") || lower.includes("timed out")) {
    return {
      kind: "timeout",
      httpStatus: status,
      retryable: false,
      quotaExhausted: false,
      userMessage: `ElevenLabs agotó el tiempo de espera (HTTP ${status}).`,
    };
  }
  if (status === 429 || lower.includes("rate_limit") || lower.includes("too_many_requests")) {
    return {
      kind: "rate_limit",
      httpStatus: status,
      retryable: true,
      quotaExhausted: false,
      userMessage: `ElevenLabs alcanzó el límite de peticiones (HTTP ${status || 429})${detail ? `: ${detail}` : ""}`,
    };
  }
  if (status >= 500) {
    return {
      kind: "server",
      httpStatus: status,
      retryable: true,
      quotaExhausted: false,
      userMessage: `ElevenLabs devolvió un error temporal del servidor (HTTP ${status})${detail ? `: ${detail}` : ""}`,
    };
  }
  return {
    kind: "other",
    httpStatus: status,
    retryable: false,
    quotaExhausted: false,
    userMessage: `ElevenLabs respondió HTTP ${status || "?"}${detail ? `: ${detail}` : ""}`,
  };
}

function voiceChars(plan) {
  return plan.scenes.reduce((sum, scene) => sum + scene.voice.length, 0);
}

async function requestClip(runtime, url, payload, { budget, fetchImpl, retryDelayMs }) {
  // Only an explicit transient HTTP status can trigger a second paid request.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    budget.check();
    if (budget.paidChars < payload.text.length) throw new BudgetError("Presupuesto de caracteres de ElevenLabs agotado.");
    if (budget.audioBytes < 800) throw new BudgetError("Presupuesto de bytes de audio agotado.");
    budget.paidChars -= payload.text.length;
    const signal = AbortSignal.any([budget.signal, AbortSignal.timeout(60000)]);
    const response = await fetchImpl(url, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json", "xi-api-key": runtime.env.ELEVENLABS_API_KEY },
      body: JSON.stringify(payload),
      signal,
    });
    // A rejected request is written down without characters: the provider does not bill it.
    runtime.onSpend?.({ kind: "voz", provider: "ElevenLabs", model: payload.model_id, chars: response.ok ? payload.text.length : 0, ok: response.ok });
    if (!response.ok) {
      const info = classifyElevenLabsError(response.status, await readErrorDetail(runtime, response, signal));
      if (info.retryable && attempt === 0) {
        if (retryDelayMs > 0) await delay(retryDelayMs, undefined, { signal: budget.signal });
        continue;
      }
      throw Object.assign(new Error(info.userMessage), {
        httpStatus: info.httpStatus,
        errorKind: info.kind,
        quotaExhausted: info.quotaExhausted,
      });
    }
    const type = response.headers?.get?.("content-type")?.split(";")[0].trim().toLowerCase();
    if (response.headers && !["audio/mpeg", "audio/mp3"].includes(type)) {
      cancelBody(response);
      throw new Error("ElevenLabs no devolvió un tipo de contenido MP3.");
    }
    const maxBytes = Math.min(budget.clipBytes, budget.audioBytes);
    let buffer;
    try {
      buffer = await readCappedBody(response, maxBytes, signal);
    } catch (error) {
      if (error instanceof BodyLimitError && maxBytes === budget.audioBytes) {
        throw new BudgetError(`La respuesta supera el presupuesto de audio restante de ${maxBytes} bytes.`);
      }
      throw error;
    }
    budget.audioBytes -= buffer.length;
    if (buffer.length < 800) throw new Error("ElevenLabs devolvió un audio vacío o demasiado corto.");
    const frameSync = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
    if (!frameSync && buffer.toString("latin1", 0, 3) !== "ID3") {
      throw new Error("ElevenLabs devolvió audio sin cabecera MP3 válida.");
    }
    return buffer;
  }
}

export async function synthesizeWithElevenLabs(runtime, plan, brief, audioDir, options = {}) {
  const { fetchImpl = fetch, onEvent, retryDelayMs = 1200, budget = createJobBudget(runtime, options.signal) } = options;
  if (!String(runtime.env.ELEVENLABS_API_KEY || "").trim()) {
    const err = new Error("ELEVENLABS_API_KEY no está configurada.");
    err.provider = "elevenlabs";
    err.errorKind = "auth";
    throw err;
  }
  if (voiceChars(plan) > budget.paidChars) {
    throw new BudgetError("El guion supera el presupuesto de caracteres restante de ElevenLabs.");
  }
  const settings = getTtsSettings(runtime);
  const voiceId = settings.elevenlabsVoiceId;
  const perScene = [];
  let index = 0;
  for (const scene of plan.scenes) {
    index += 1;
    onEvent?.({
      type: "info",
      message: `Sintetizando voz con ElevenLabs (${index}/${plan.scenes.length})…`,
    });
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
    const payload = {
      text: scene.voice,
      model_id: settings.elevenlabsModelId,
      voice_settings: {
        stability: 0.45,
        similarity_boost: 0.75,
        style: 0.2,
        use_speaker_boost: true,
      },
    };
    let buffer;
    try {
      buffer = await requestClip(runtime, url, payload, { budget, fetchImpl, retryDelayMs });
    } catch (error) {
      budget.check();
      if (error instanceof BudgetError) throw error;
      const timeout = error.name === "TimeoutError" || error.name === "AbortError";
      throw Object.assign(remoteError(runtime, error), {
        provider: "elevenlabs",
        httpStatus: error.httpStatus,
        errorKind: timeout ? "timeout" : error.errorKind,
        quotaExhausted: Boolean(error.quotaExhausted),
      });
    }
    budget.check();
    const fileName = `${scene.id}.mp3`;
    const file = path.join(audioDir, fileName);
    fs.writeFileSync(file, buffer);
    perScene.push({
      id: scene.id,
      file,
      relPath: `assets/audio/${fileName}`,
      text: scene.voice,
      hasAudio: true,
      durationSeconds: null,
      provider: "elevenlabs",
    });
  }
  const voice = voiceLabel("elevenlabs", brief, null, runtime);
  return {
    provider: "elevenlabs",
    providerLabel: "ElevenLabs",
    voice: voice.voice,
    voiceLabel: voice.label,
    hasAudio: true,
    perScene,
  };
}

function chargeLocalVoice(plan, budget, runtime, provider) {
  budget.check();
  const chars = voiceChars(plan);
  if (chars > budget.localChars) throw new BudgetError("Presupuesto de caracteres de voz local agotado.");
  budget.localChars -= chars;
  runtime.onSpend?.({ kind: "voz", provider, local: true, chars });
}

function checkLocalResult(result, budget, batch = false) {
  budget.check();
  if (result.timedOut || result.aborted || (batch && result.code === 124)) {
    throw Object.assign(new Error("Se agotó el tiempo de síntesis de voz local."), { errorKind: "timeout" });
  }
  if (result.outputExceeded || (batch && result.code === 65)) {
    throw new BudgetError("La síntesis de voz local superó sus límites de entrada o salida.");
  }
}

async function synthesizeWithKokoro(runtime, originalPlan, brief, audioDir, { onEvent, budget }) {
  requireEngine(runtime);
  // Respelled before charging the budget: it is the text the voice really reads.
  const plan = {
    ...originalPlan,
    scenes: originalPlan.scenes.map((scene) => ({ ...scene, voice: respellForVoice(scene.voice, brief) })),
  };
  const voice = resolveKokoroVoice(brief);
  const lang = brief.language === "en" ? "en" : "es";
  const langArg = lang === "en" ? "en-us" : "es";
  const speed = getTtsSpeed(runtime);
  const meta = voiceLabel("kokoro", brief, null, runtime);
  const cache = kokoroCacheFiles(runtime.env);
  const batchScript = path.join(runtime.rootDir, "scripts", "kokoro-batch.py");

  // Fast path: load the cached Kokoro ONNX model once and render every scene in one Python process.
  if (
    runtime.tools.pythonPath &&
    fs.existsSync(batchScript) &&
    fs.existsSync(cache.model) &&
    fs.existsSync(cache.voices)
  ) {
    chargeLocalVoice(plan, budget, runtime, "Kokoro");
    const manifestPath = path.join(audioDir, ".kokoro-manifest.json");
    const resultsPath = path.join(audioDir, ".kokoro-results.json");
    const outputs = plan.scenes.map((scene) => ({
      id: scene.id,
      text: scene.voice,
      output: path.join(audioDir, `${scene.id}.wav`),
    }));
    fs.writeFileSync(manifestPath, JSON.stringify({
      voice,
      speed,
      lang: langArg,
      maxTotalChars: voiceChars(plan), // already charged to the job budget
      items: outputs,
    }), "utf8");
    try {
      onEvent?.({
        type: "info",
        message: `Sintetizando voz local con Kokoro en lote (${plan.scenes.length} escena${plan.scenes.length === 1 ? "" : "s"}, velocidad ${speed})…`,
      });
      const res = await runCommand(
        runtime.tools.pythonPath,
        [batchScript, cache.model, cache.voices, manifestPath, resultsPath],
        { cwd: runtime.rootDir, env: childEnv(runtime), ...budget.limit(900000) },
      );
      checkLocalResult(res, budget, true);
      if (res.code !== 0 || !fs.existsSync(resultsPath)) {
        const detail = (res.stderr || res.stdout || "").trim().split(/\r?\n/).slice(-3).join(" ").slice(0, 300);
        throw new Error(`código ${res.code}${res.timedOut ? ", tiempo agotado" : ""}: ${detail || "sin detalle"}`);
      }
      const data = JSON.parse(fs.readFileSync(resultsPath, "utf8"));
      const byId = new Map((data.results || []).map((item) => [item.id, item]));
      const missing = outputs.filter(
        (item) => !byId.has(item.id) || !fs.existsSync(item.output) || fs.statSync(item.output).size < 500,
      );
      if (missing.length) throw new Error(`faltan ${missing.length} escena(s) en el lote`);
      const perScene = outputs.map((item) => ({
        id: item.id,
        file: item.output,
        relPath: `assets/audio/${item.id}.wav`,
        text: item.text,
        hasAudio: true,
        durationSeconds: null,
        provider: "kokoro",
      }));
      return {
        provider: "kokoro",
        providerLabel: "Kokoro (local)",
        voice: meta.voice,
        voiceLabel: meta.label,
        speed,
        hasAudio: true,
        perScene,
      };
    } catch (error) {
      if (error instanceof BudgetError || error.errorKind === "timeout") throw error;
      onEvent?.({
        type: "warning",
        message: `Kokoro en lote no estuvo disponible (${String(error.message || error).slice(0, 220)}); se sintetiza escena por escena con HyperFrames TTS.`,
      });
      for (const item of outputs) {
        try {
          fs.rmSync(item.output, { force: true });
        } catch {
          // ignore partial cleanup
        }
      }
    } finally {
      try {
        fs.rmSync(manifestPath, { force: true });
      } catch {
        // ignore
      }
      try {
        fs.rmSync(resultsPath, { force: true });
      } catch {
        // ignore
      }
    }
  }

  // Portable path: HyperFrames CLI per scene (it also downloads the model on first use if needed).
  chargeLocalVoice(plan, budget, runtime, "Kokoro");
  const perScene = [];
  let index = 0;
  for (const scene of plan.scenes) {
    index += 1;
    onEvent?.({
      type: "info",
      message: `Sintetizando voz local con Kokoro (${index}/${plan.scenes.length})…`,
    });
    const textFile = path.join(audioDir, `.${scene.id}.txt`);
    const outFile = path.join(audioDir, `${scene.id}.wav`);
    fs.writeFileSync(textFile, scene.voice, "utf8");
    try {
      const res = await runCommand(
        process.execPath,
        [
          runtime.tools.hyperframesCli,
          "tts",
          "--text-file",
          textFile,
          "--voice",
          voice,
          "--lang",
          langArg,
          "--speed",
          String(speed),
          "--output",
          outFile,
          "--json",
        ],
        { cwd: runtime.rootDir, env: childEnv(runtime), ...budget.limit(300000) },
      );
      checkLocalResult(res, budget);
      if (res.code !== 0 || !fs.existsSync(outFile)) {
        const detail = (res.stderr || res.stdout || "").trim().split(/\r?\n/).slice(-3).join(" ").slice(0, 400);
        throw new Error(`HyperFrames TTS falló (código ${res.code}${res.timedOut ? ", tiempo agotado" : ""}): ${detail || "sin detalle"}`);
      }
    } finally {
      try {
        fs.rmSync(textFile, { force: true });
      } catch {
        // ignore temp cleanup failures
      }
    }
    perScene.push({
      id: scene.id,
      file: outFile,
      relPath: `assets/audio/${scene.id}.wav`,
      text: scene.voice,
      hasAudio: true,
      durationSeconds: null,
      provider: "kokoro",
    });
  }
  return {
    provider: "kokoro",
    providerLabel: "Kokoro (local)",
    voice: meta.voice,
    voiceLabel: meta.label,
    speed,
    hasAudio: true,
    perScene,
  };
}

async function synthesizeWithSapi(runtime, plan, brief, audioDir, { onEvent, budget }) {
  requireFfmpeg(runtime);
  if (process.platform !== "win32" || !runtime.tools.powershellPath) {
    throw new Error("La voz SAPI solo está disponible en Windows con PowerShell.");
  }
  const scriptPath = path.join(runtime.rootDir, "scripts", "sapi-tts.ps1");
  if (!fs.existsSync(scriptPath)) throw new Error("No se encontró scripts/sapi-tts.ps1.");
  chargeLocalVoice(plan, budget, runtime, "Windows SAPI");
  const lang = brief.language === "en" ? "en" : "es";
  const rate = Number.isFinite(Number(runtime.env.CONTEXTREEL_SAPI_RATE))
    ? Math.round(Number(runtime.env.CONTEXTREEL_SAPI_RATE))
    : 1;
  const voiceParam = brief.voice && brief.voice !== "auto" && providerLooksLikeSapiVoice(brief.voice) ? brief.voice : "";
  const perScene = [];
  let index = 0;
  for (const scene of plan.scenes) {
    index += 1;
    onEvent?.({
      type: "info",
      message: `Sintetizando voz del sistema con Windows SAPI (${index}/${plan.scenes.length})…`,
    });
    const textFile = path.join(audioDir, `.${scene.id}.txt`);
    const outFile = path.join(audioDir, `${scene.id}.wav`);
    fs.writeFileSync(textFile, scene.voice, "utf8");
    try {
      const args = [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptPath,
        "-TextFile",
        textFile,
        "-OutFile",
        outFile,
        "-Language",
        lang,
        "-Rate",
        String(rate),
      ];
      if (voiceParam) args.push("-Voice", voiceParam);
      const res = await runCommand(runtime.tools.powershellPath, args, {
        cwd: runtime.rootDir,
        env: childEnv(runtime),
        ...budget.limit(180000),
      });
      checkLocalResult(res, budget);
      if (res.code !== 0 || !fs.existsSync(outFile)) {
        const detail = (res.stderr || res.stdout || "").trim().slice(0, 400);
        throw new Error(`SAPI falló (código ${res.code}): ${detail || "sin detalle"}`);
      }
    } finally {
      try {
        fs.rmSync(textFile, { force: true });
      } catch {
        // ignore
      }
    }
    perScene.push({
      id: scene.id,
      file: outFile,
      relPath: `assets/audio/${scene.id}.wav`,
      text: scene.voice,
      hasAudio: true,
      durationSeconds: null,
      provider: "sapi",
    });
  }
  const meta = voiceLabel("sapi", brief, null, runtime);
  return {
    provider: "sapi",
    providerLabel: "Windows SAPI",
    voice: meta.voice,
    voiceLabel: meta.label,
    hasAudio: true,
    perScene,
  };
}

function providerLooksLikeSapiVoice(voice) {
  // Kokoro IDs use "xx_name"; SAPI voice names are human names like "Microsoft Zira Desktop".
  return /\s/.test(voice);
}

function synthesizeSilent(plan, brief) {
  const meta = voiceLabel("silent", brief, null, null);
  return {
    provider: "silent",
    providerLabel: "Sin locución",
    voice: "none",
    voiceLabel: meta.label,
    hasAudio: false,
    perScene: plan.scenes.map((scene) => ({
      id: scene.id,
      file: null,
      relPath: null,
      text: scene.voice,
      hasAudio: false,
      durationSeconds: null,
      provider: "silent",
    })),
  };
}

const VOICE_FILE_TYPES = [".wav", ".mp3", ".m4a", ".flac", ".ogg"];
const MAX_VOICE_FILE_BYTES = 50 * 1024 * 1024;

/**
 * Use recordings instead of a synthetic voice: one file per scene (s1.wav, s2.mp3…) in `folder`.
 * Every clip is re-encoded, so no file of the user is modified or copied as is.
 */
export function voiceFromFolder(folder) {
  return async (runtime, plan, _brief, compositionDir, { budget }) => {
    const ffmpeg = requireFfmpeg(runtime);
    const audioDir = path.join(compositionDir, "assets", "audio");
    fs.mkdirSync(audioDir, { recursive: true });
    const perScene = [];
    for (const scene of plan.scenes) {
      const source = VOICE_FILE_TYPES.map((ext) => path.join(folder, `${scene.id}${ext}`)).find((file) => fs.existsSync(file));
      if (!source) throw new Error(`Falta la voz de la escena ${scene.id} en ${folder} (por ejemplo, ${scene.id}.wav).`);
      if (fs.statSync(source).size > MAX_VOICE_FILE_BYTES) throw new Error(`El audio ${path.basename(source)} supera 50 MB.`);
      const file = path.join(audioDir, `${scene.id}.wav`);
      const res = await runCommand(
        ffmpeg || runtime.tools.ffmpegPath,
        ["-y", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file", "-i", source, "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", file],
        { env: childEnv(runtime), ...budget.limit(60000) },
      );
      if (res.code !== 0) throw new Error(`No se pudo leer ${path.basename(source)}: ${String(res.stderr).trim().slice(0, 200)}`);
      await normalizeClipLoudness(runtime, file, budget.limit(60000));
      perScene.push({
        id: scene.id, file, relPath: `assets/audio/${scene.id}.wav`, text: scene.voice, hasAudio: true,
        durationSeconds: await probeAudioDuration(runtime, file, budget.limit(30000)), provider: "archivos",
      });
    }
    return { provider: "archivos", providerLabel: "Voz propia", voice: "archivos", voiceLabel: "Voz propia (archivos)", speed: null, hasAudio: true, perScene, warnings: [], fallback: null };
  };
}

const SYNTHESIZERS = {
  elevenlabs: synthesizeWithElevenLabs,
  kokoro: synthesizeWithKokoro,
  sapi: synthesizeWithSapi,
  silent: (_runtime, plan, brief) => synthesizeSilent(plan, brief),
};

/**
 * Only provider failures can trigger fallback. Never discard paid MP3s on a local
 * fallback, a failed probe or a second pass that cannot start.
 */
export async function synthesizePlan(runtime, plan, brief, compositionDir, options = {}) {
  const { onEvent, providers = {}, budget = createJobBudget(runtime, options.signal) } = options;
  const caps = options.caps || (await detectCapabilities(runtime));
  budget.check();
  const audioDir = path.join(compositionDir, "assets", "audio");
  fs.mkdirSync(audioDir, { recursive: true });
  const preference = runtime.ttsPreference || "auto";
  if (preference !== "auto" && caps.tts.selected !== preference) {
    throw new Error(`El motor de voz forzado (${preference}) no está disponible. Revisa CONTEXTREEL_TTS y sus requisitos.`);
  }
  const candidates = PROVIDER_PRIORITY.slice(PROVIDER_PRIORITY.indexOf(caps.tts.selected))
    .filter((name) => !budget.failedProviders.has(name) && (name === "silent" || caps.tts.available[name]?.available));
  const warnings = [];
  let fallback = null;
  let result;
  for (const [index, provider] of candidates.entries()) {
    budget.check();
    if (provider === "kokoro" || provider === "sapi") {
      // Do not mistake a previous local pass's output for a new synthesis.
      for (const scene of plan.scenes) fs.rmSync(path.join(audioDir, `${scene.id}.wav`), { force: true });
    }
    try {
      const synthesize = providers[provider] || SYNTHESIZERS[provider];
      result = await synthesize(runtime, plan, brief, audioDir, { ...options, budget, signal: budget.signal });
      break;
    } catch (error) {
      budget.check();
      if (error instanceof BudgetError) throw error;
      budget.failedProviders.add(provider);
      const reason = redactSecrets(runtime, error.message || error).slice(0, 320);
      const nextProvider = candidates[index + 1];
      const message =
        preference === "auto" && nextProvider
          ? `El motor de voz ${provider} falló (${reason}). Se aplica fallback automático a ${nextProvider}.`
          : `El motor de voz ${provider} falló: ${reason}`;
      warnings.push(message);
      onEvent?.({ type: "warning", message });
      if (preference !== "auto") {
        throw Object.assign(new Error(`El motor de voz forzado (${preference}) falló: ${reason}`), {
          provider,
          httpStatus: error.httpStatus,
          errorKind: error.errorKind,
          quotaExhausted: Boolean(error.quotaExhausted),
        });
      }
      fallback = {
        from: provider,
        reason,
        kind: error.errorKind || "error",
        httpStatus: error.httpStatus ?? null,
        quotaExhausted: Boolean(error.quotaExhausted),
      };
    }
  }
  budget.check();
  if (!result) throw new Error("No se pudo sintetizar la voz con ningún motor disponible.");
  const audioItems = result.perScene.filter((item) => item.hasAudio && item.file);
  if (audioItems.length && !options.skipLoudnessAndProbe) {
    onEvent?.({
      type: "info",
      message: `Normalizando volumen de la voz a -16 LUFS (${audioItems.length} clip${audioItems.length === 1 ? "" : "s"})…`,
    });
    for (const item of audioItems) await normalizeClipLoudness(runtime, item.file, budget.limit(60000));
    for (const item of audioItems) {
      item.durationSeconds = await probeAudioDuration(runtime, item.file, budget.limit(30000));
    }
    budget.check();
  }
  result.warnings = warnings;
  result.fallback = fallback
    ? { ...fallback, to: result.provider, toLabel: result.providerLabel || result.provider }
    : null;
  return result;
}
