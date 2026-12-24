import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { childEnv, detectCapabilities, getTtsSettings } from "../config.js";
import { probeAudioDuration, requireFfmpeg } from "./audio.js";
import { runCommand } from "./proc.js";

export function getTtsSpeed(runtime) {
  const raw = Number(runtime.env.CONTEXTREEL_TTS_SPEED);
  if (!Number.isFinite(raw)) return 1;
  return Math.round(Math.max(0.7, Math.min(1.25, raw)) * 100) / 100;
}

/**
 * Level every synthesized scene clip to a consistent speech loudness target (-16 LUFS, -1.5 dBTP)
 * so voice volume stays clear and even across scenes. Never throws; falls back to the original clip.
 */
export async function normalizeClipLoudness(runtime, file) {
  if (!runtime.tools.ffmpegPath || !fs.existsSync(file)) return false;
  const ext = path.extname(file).toLowerCase();
  const tmp = file.replace(/(\.[^.]+)$/, ".norm$1");
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    file,
    "-af",
    "loudnorm=I=-16:TP=-1.5:LRA=11",
    "-ar",
    "44100",
  ];
  if (ext === ".wav") args.push("-c:a", "pcm_s16le", "-ac", "1");
  else if (ext === ".mp3") args.push("-c:a", "libmp3lame", "-b:a", "128k", "-ac", "1");
  else args.push("-c:a", "aac", "-b:a", "128k", "-ac", "1");
  args.push(tmp);
  try {
    const res = await runCommand(runtime.tools.ffmpegPath, args, {
      env: runtime.env,
      timeoutMs: 60000,
    });
    if (res.code === 0 && fs.existsSync(tmp) && fs.statSync(tmp).size > 500) {
      fs.rmSync(file, { force: true });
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

function kokoroCacheFiles() {
  const root = path.join(os.homedir(), ".cache", "hyperframes", "tts");
  return {
    model: process.env.HYPERFRAMES_KOKORO_MODEL || path.join(root, "models", "kokoro-v1.0.onnx"),
    voices: process.env.HYPERFRAMES_KOKORO_VOICES || path.join(root, "voices", "voices-v1.0.bin"),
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
  const detail = String(detailText || "").replace(/\s+/g, " ").trim().slice(0, 260);
  const lower = detail.toLowerCase();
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

export async function synthesizeWithElevenLabs(runtime, plan, brief, audioDir, { fetchImpl = fetch, onEvent, retryDelayMs = 1200 } = {}) {
  if (!String(runtime.env.ELEVENLABS_API_KEY || "").trim()) {
    const err = new Error("ELEVENLABS_API_KEY no está configurada.");
    err.provider = "elevenlabs";
    err.errorKind = "auth";
    throw err;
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
    let lastError = null;
    let response = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        response = await fetchImpl(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "xi-api-key": runtime.env.ELEVENLABS_API_KEY },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(60000),
        });
        if (response.ok) break;
        const detail = (await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 260);
        const info = classifyElevenLabsError(response.status, detail);
        const err = new Error(info.userMessage);
        err.provider = "elevenlabs";
        err.httpStatus = info.httpStatus;
        err.errorKind = info.kind;
        err.quotaExhausted = info.quotaExhausted;
        lastError = err;
        if (info.retryable && attempt === 0) {
          if (retryDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          continue;
        }
        break;
      } catch (error) {
        lastError = error;
        if (attempt === 0) {
          if (retryDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(800, retryDelayMs)));
          continue;
        }
      }
    }
    if (!response || !response.ok) {
      throw lastError || new Error("ElevenLabs no respondió.");
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 800) throw new Error("ElevenLabs devolvió un audio vacío o demasiado corto.");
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

async function synthesizeWithKokoro(runtime, plan, brief, audioDir, { onEvent }) {
  requireEngine(runtime);
  const voice = resolveKokoroVoice(brief);
  const lang = brief.language === "en" ? "en" : "es";
  const langArg = lang === "en" ? "en-us" : "es";
  const speed = getTtsSpeed(runtime);
  const meta = voiceLabel("kokoro", brief, null, runtime);
  const cache = kokoroCacheFiles();
  const batchScript = path.join(runtime.rootDir, "scripts", "kokoro-batch.py");

  // Fast path: load the cached Kokoro ONNX model once and render every scene in one Python process.
  if (
    runtime.tools.pythonPath &&
    fs.existsSync(batchScript) &&
    fs.existsSync(cache.model) &&
    fs.existsSync(cache.voices)
  ) {
    const manifestPath = path.join(audioDir, ".kokoro-manifest.json");
    const resultsPath = path.join(audioDir, ".kokoro-results.json");
    const outputs = plan.scenes.map((scene) => ({
      id: scene.id,
      text: scene.voice,
      output: path.join(audioDir, `${scene.id}.wav`),
    }));
    fs.writeFileSync(manifestPath, JSON.stringify({ voice, speed, lang: langArg, items: outputs }), "utf8");
    try {
      onEvent?.({
        type: "info",
        message: `Sintetizando voz local con Kokoro en lote (${plan.scenes.length} escena${plan.scenes.length === 1 ? "" : "s"}, velocidad ${speed})…`,
      });
      const res = await runCommand(
        runtime.tools.pythonPath,
        [batchScript, cache.model, cache.voices, manifestPath, resultsPath],
        { cwd: runtime.rootDir, env: childEnv(runtime), timeoutMs: 900000 },
      );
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
        { cwd: runtime.rootDir, env: childEnv(runtime), timeoutMs: 300000 },
      );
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

async function synthesizeWithSapi(runtime, plan, brief, audioDir, { onEvent }) {
  requireFfmpeg(runtime);
  if (process.platform !== "win32" || !runtime.tools.powershellPath) {
    throw new Error("La voz SAPI solo está disponible en Windows con PowerShell.");
  }
  const scriptPath = path.join(runtime.rootDir, "scripts", "sapi-tts.ps1");
  if (!fs.existsSync(scriptPath)) throw new Error("No se encontró scripts/sapi-tts.ps1.");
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
        timeoutMs: 180000,
      });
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

function clearAudioDir(audioDir) {
  fs.rmSync(audioDir, { recursive: true, force: true });
  fs.mkdirSync(audioDir, { recursive: true });
}

/**
 * Synthesize every scene's voice line. Auto mode falls back to the next available engine if one fails.
 * Returns { provider, providerLabel, voice, voiceLabel, hasAudio, perScene[], warnings[] }.
 */
export async function synthesizePlan(runtime, plan, brief, compositionDir, options = {}) {
  const { fetchImpl = fetch, onEvent, retryDelayMs = 1200, providers = {} } = options;
  const caps = options.caps || (await detectCapabilities(runtime));
  const audioDir = path.join(compositionDir, "assets", "audio");
  clearAudioDir(audioDir);
  const selected = caps.tts.selected;
  const preference = runtime.ttsPreference || "auto";
  const order = [selected, ...PROVIDER_PRIORITY.filter((name) => name !== selected)];
  const candidates = [];
  for (const name of order) {
    if (name === "elevenlabs" && !caps.tts.available.elevenlabs.available) continue;
    if (name === "kokoro" && !caps.tts.available.kokoro.available) continue;
    if (name === "sapi" && !caps.tts.available.sapi.available) continue;
    candidates.push(name);
  }
  if (!candidates.length) candidates.push("silent");
  const warnings = [];
  let lastError = null;
  let fallback = null;
  for (const provider of candidates) {
    try {
      let result;
      if (typeof providers[provider] === "function") {
        result = await providers[provider](runtime, plan, brief, audioDir, { fetchImpl, onEvent, retryDelayMs });
      } else if (provider === "elevenlabs") {
        result = await synthesizeWithElevenLabs(runtime, plan, brief, audioDir, { fetchImpl, onEvent, retryDelayMs });
      } else if (provider === "kokoro") {
        result = await synthesizeWithKokoro(runtime, plan, brief, audioDir, { onEvent });
      } else if (provider === "sapi") {
        result = await synthesizeWithSapi(runtime, plan, brief, audioDir, { onEvent });
      } else {
        result = synthesizeSilent(plan, brief);
      }
      const audioItems = result.perScene.filter((item) => item.hasAudio && item.file);
      if (audioItems.length && !options.skipLoudnessAndProbe) {
        // Level every clip to the same speech loudness before timing, so volume is even and clear.
        onEvent?.({
          type: "info",
          message: `Normalizando volumen de la voz a -16 LUFS (${audioItems.length} clip${audioItems.length === 1 ? "" : "s"})…`,
        });
        for (const item of audioItems) await normalizeClipLoudness(runtime, item.file);
        // Probe real durations with ffprobe (audio-first timing).
        for (const item of audioItems) {
          item.durationSeconds = await probeAudioDuration(runtime, item.file);
        }
      }
      result.warnings = warnings;
      result.fallback = fallback
        ? { ...fallback, to: provider, toLabel: result.providerLabel || provider }
        : null;
      return result;
    } catch (error) {
      lastError = error;
      const reason = String(error.message || error).slice(0, 320);
      const nextIndex = candidates.indexOf(provider) + 1;
      const nextProvider = candidates[nextIndex] || null;
      const isQuotaOrAuth =
        error?.errorKind === "quota" || error?.errorKind === "auth" || error?.errorKind === "rate_limit";
      const message =
        preference === "auto" && nextProvider
          ? `El motor de voz ${provider} falló (${reason}). Se aplica fallback automático a ${nextProvider}.`
          : `El motor de voz ${provider} falló: ${reason}`;
      warnings.push(message);
      onEvent?.({ type: "warning", message });
      if (preference !== "auto") {
        const strictErr = new Error(
          `El motor de voz forzado (${preference}) falló: ${String(error.message || error)}`,
        );
        strictErr.provider = error?.provider || provider;
        strictErr.httpStatus = error?.httpStatus;
        strictErr.errorKind = error?.errorKind;
        strictErr.quotaExhausted = Boolean(error?.quotaExhausted);
        throw strictErr;
      }
      fallback = {
        from: provider,
        reason,
        kind: error?.errorKind || (isQuotaOrAuth ? "quota" : "error"),
        httpStatus: error?.httpStatus ?? null,
        quotaExhausted: Boolean(error?.quotaExhausted),
      };
      // Before trying a different engine, clear partially written files.
      clearAudioDir(audioDir);
    }
  }
  throw lastError || new Error("No se pudo sintetizar la voz con ningún motor disponible.");
}
