import fs from "node:fs";
import path from "node:path";
import { childEnv } from "../config.js";
import { runCommand } from "./proc.js";
import { estimateSpeechSeconds, MIN_SCENE_DURATION, round2, scenePad } from "./quality.js";

// Capture caps: probe JSON and `-loglevel error` output are tiny unless the input is hostile.
const PROBE_MAX_BYTES = 4 * 1024 * 1024;
const POSTER_MAX_BYTES = 1024 * 1024;

export function requireFfmpeg(runtime) {
  const { ffmpegPath, ffprobePath } = runtime.tools;
  if (ffmpegPath && ffprobePath) return;
  const missing = [!ffmpegPath && "ffmpeg", !ffprobePath && "ffprobe"].filter(Boolean).join(" y ");
  throw new Error(
    `Falta ${missing} en el PATH. Instala FFmpeg (por ejemplo: winget install --id Gyan.FFmpeg -e) o define HYPERFRAMES_FFMPEG_PATH y HYPERFRAMES_FFPROBE_PATH en tu .env.`,
  );
}

export async function probeMedia(runtime, file, { signal, timeoutMs = 30000 } = {}) {
  requireFfmpeg(runtime);
  if (!fs.existsSync(file)) throw new Error(`No existe el archivo multimedia: ${file}`);
  const res = await runCommand(
    runtime.tools.ffprobePath,
    ["-v", "error", "-protocol_whitelist", "file", "-print_format", "json", "-show_format", "-show_streams", file],
    { env: childEnv(runtime), timeoutMs, signal, maxBytes: PROBE_MAX_BYTES },
  );
  const interrupted =
    (res.aborted && "se canceló") ||
    (res.timedOut && "agotó el tiempo") ||
    (res.outputExceeded && "produjo una salida demasiado grande");
  if (interrupted) {
    const error = new Error(`El análisis con ffprobe de ${path.basename(file)} ${interrupted}.`);
    throw Object.assign(error, {
      aborted: res.aborted,
      timedOut: res.timedOut,
      outputExceeded: res.outputExceeded,
    });
  }
  if (res.code !== 0) {
    throw new Error(`ffprobe falló para ${path.basename(file)}: ${(res.stderr || "error desconocido").trim().slice(0, 300)}`);
  }
  let data;
  try {
    data = JSON.parse(res.stdout);
  } catch {
    throw new Error(`ffprobe devolvió una salida ilegible para ${path.basename(file)}.`);
  }
  const streams = data.streams || [];
  const videoStream = streams.find((stream) => stream.codec_type === "video");
  const audioStream = streams.find((stream) => stream.codec_type === "audio");
  const format = data.format || {};
  const duration = Number(format.duration ?? videoStream?.duration ?? audioStream?.duration ?? 0) || 0;
  let fps = null;
  if (videoStream?.avg_frame_rate && videoStream.avg_frame_rate !== "0/0") {
    const [num, den] = videoStream.avg_frame_rate.split("/").map(Number);
    if (den) fps = num / den;
  }
  const stat = fs.statSync(file);
  return {
    duration,
    sizeBytes: Number(format.size || stat.size || 0),
    bitrate: Number(format.bit_rate || 0) || null,
    width: videoStream?.width ?? null,
    height: videoStream?.height ?? null,
    fps,
    videoCodec: videoStream?.codec_name ?? null,
    audioCodec: audioStream?.codec_name ?? null,
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
  };
}

export async function probeAudioDuration(runtime, file, { signal, timeoutMs } = {}) {
  const info = await probeMedia(runtime, file, { signal, timeoutMs });
  if (!info.hasAudio) throw new Error(`El archivo ${path.basename(file)} no contiene audio.`);
  if (!Number.isFinite(info.duration) || info.duration <= 0.05) {
    throw new Error(`El audio ${path.basename(file)} tiene una duración inválida (${info.duration}).`);
  }
  return info.duration;
}


/**
 * Turn a plan + audio result into an absolute timeline. Scene durations come from the
 * real synthesized audio (audio-first) plus a short breathing tail.
 */
export function buildTimeline(plan, audioResult, brief, format) {
  const language = brief.language === "en" ? "en" : "es";
  let cursor = 0;
  const scenes = plan.scenes.map((scene, index) => {
    const audio = audioResult?.perScene?.[index] || null;
    const hasAudio = Boolean(audio?.hasAudio && audio?.durationSeconds > 0);
    const speechDuration = hasAudio
      ? audio.durationSeconds
      : estimateSpeechSeconds(scene.voice, language, 1);
    const rawDuration = speechDuration + scenePad(scene);
    const duration = round2(Math.max(MIN_SCENE_DURATION, rawDuration));
    const start = round2(cursor);
    const end = round2(start + duration);
    cursor = end;
    return {
      ...scene,
      index,
      number: index + 1,
      start,
      duration,
      end,
      audioDuration: hasAudio ? round2(audio.durationSeconds) : 0,
      hasAudio,
      audioRelPath: audio?.relPath || null,
      audioFile: audio?.file || null,
      caption: scene.voice,
      visualDuration: duration,
    };
  });
  return {
    scenes,
    totalDuration: round2(cursor),
    fps: 30,
    hasAudio: Boolean(audioResult?.hasAudio),
    provider: audioResult?.provider || "silent",
    voice: audioResult?.voice || null,
    language,
    format: format.id,
  };
}

export async function extractPoster(runtime, videoFile, outFile, atSeconds = 1.0, { signal, timeoutMs = 60000 } = {}) {
  requireFfmpeg(runtime);
  try {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    const res = await runCommand(
      runtime.tools.ffmpegPath,
      ["-y", "-hide_banner", "-loglevel", "error", "-ss", String(Math.max(0, atSeconds)), "-protocol_whitelist", "file", "-i", videoFile, "-frames:v", "1", "-q:v", "3", outFile],
      { env: childEnv(runtime), timeoutMs, signal, maxBytes: POSTER_MAX_BYTES },
    );
    return res.code === 0 && fs.existsSync(outFile) && fs.statSync(outFile).size > 0;
  } catch {
    return false;
  }
}

export function outputDimensions(format, resolution = "720p") {
  const hd = resolution === "1080p";
  if (format.id === "portrait") return hd ? { width: 1080, height: 1920 } : { width: 720, height: 1280 };
  if (format.id === "landscape") return hd ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
  return hd ? { width: 1080, height: 1080 } : { width: 720, height: 720 };
}

export async function verifyRenderedVideo(
  runtime,
  file,
  { format, resolution = "720p", expectedDuration, hasAudio, signal, timeoutMs },
) {
  const expected = outputDimensions(format, resolution);
  const checks = [];
  if (!fs.existsSync(file)) {
    return {
      ok: false,
      checks: [{ id: "file", ok: false, detail: "El MP4 no existe." }],
      problems: ["El MP4 no existe."],
    };
  }
  const info = await probeMedia(runtime, file, { signal, timeoutMs });
  const sizeOk = info.sizeBytes > 5000;
  checks.push({ id: "size", ok: sizeOk, detail: `${Math.round(info.sizeBytes / 1024)} KB` });
  const videoOk = info.hasVideo && info.videoCodec === "h264";
  checks.push({ id: "video-codec", ok: videoOk, detail: info.videoCodec || "sin video" });
  const dimsOk = info.width === expected.width && info.height === expected.height;
  checks.push({
    id: "dimensions",
    ok: dimsOk,
    detail: `${info.width}x${info.height} (esperado ${expected.width}x${expected.height})`,
  });
  const durationTolerance = Math.max(0.35, expectedDuration * 0.03);
  const durationOk = Math.abs(info.duration - expectedDuration) <= durationTolerance;
  checks.push({
    id: "duration",
    ok: durationOk,
    detail: `${info.duration.toFixed(2)} s (esperado ${expectedDuration.toFixed(2)} s ± ${durationTolerance.toFixed(2)} s)`,
  });
  const audioOk = hasAudio ? info.hasAudio : true;
  checks.push({
    id: "audio",
    ok: audioOk,
    detail: hasAudio ? info.audioCodec || "sin pista de audio" : "video sin locución (silencioso)",
  });
  const problems = checks.filter((check) => !check.ok).map((check) => `${check.id}: ${check.detail}`);
  return {
    ok: problems.length === 0,
    checks,
    problems,
    width: info.width,
    height: info.height,
    duration: round2(info.duration),
    expectedDuration: round2(expectedDuration),
    fps: info.fps ? Math.round(info.fps * 100) / 100 : null,
    sizeBytes: info.sizeBytes,
    bitrate: info.bitrate,
    videoCodec: info.videoCodec,
    audioCodec: info.audioCodec,
    hasAudio: info.hasAudio,
  };
}
