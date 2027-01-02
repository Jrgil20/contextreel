import fs from "node:fs";
import path from "node:path";
import { childEnv } from "../../config.js";
import { runCommand } from "../proc.js";
import { plain, voiceOnsets } from "./voice-sync.js";

const SNAP = 0.3; // Seconds. Whisper often starts a word inside the pause before it.

/** Longest common sequence: the index of the heard word for each written word, or -1. */
function matchWords(written, heard) {
  const size = Array.from({ length: written.length + 1 }, () => new Uint16Array(heard.length + 1));
  for (let i = written.length - 1; i >= 0; i -= 1) {
    for (let j = heard.length - 1; j >= 0; j -= 1) {
      size[i][j] = written[i] === heard[j] ? size[i + 1][j + 1] + 1 : Math.max(size[i + 1][j], size[i][j + 1]);
    }
  }
  const out = written.map(() => -1);
  for (let i = 0, j = 0; i < written.length && j < heard.length; ) {
    if (written[i] === heard[j]) {
      out[i] = j;
      i += 1;
      j += 1;
    } else if (size[i + 1][j] >= size[i][j + 1]) i += 1;
    else j += 1;
  }
  return out;
}

/**
 * Give the written words the moments heard by Whisper. After a real pause, the sound itself says when
 * the word starts. `doubts` are the words that were heard differently; figures are not doubts, because
 * Whisper writes «39» for «treinta y nueve». Returns null when the clip does not match the text.
 */
export function heardWords(text, heard, { duration, envelope = null }) {
  const words = String(text).split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  const clean = heard.filter(([word]) => plain(word));
  const match = matchWords(words.map(plain), clean.map(([word]) => plain(word)));
  if (match.filter((j) => j >= 0).length < words.length / 2) return null;
  const starts = match.map((j) => (j < 0 ? null : clean[j][1]));
  const doubts = [];
  for (let i = 0; i < words.length; i += 1) {
    if (match[i] >= 0) continue;
    let end = i;
    while (end < words.length && match[end] < 0) end += 1;
    const before = i ? match[i - 1] : -1;
    const after = end < words.length ? match[end] : clean.length;
    const between = clean.slice(before + 1, after);
    const from = between[0]?.[1] ?? (i ? clean[before][2] : 0);
    const to = end < words.length ? clean[after][1] : duration;
    for (let k = i; k < end; k += 1) {
      starts[k] = between.length === end - i ? between[k - i][1] : from + ((to - from) * (k - i)) / (end - i);
    }
    if (!between.some(([word]) => /\d/.test(word))) {
      doubts.push({ written: words.slice(i, end).join(" "), heard: between.map(([word]) => word).join(" ") });
    }
    i = end - 1;
  }
  for (const onset of envelope ? voiceOnsets(envelope) : []) {
    let near = -1;
    starts.forEach((start, i) => {
      if (Math.abs(start - onset) <= SNAP && (near < 0 || Math.abs(start - onset) < Math.abs(starts[near] - onset))) near = i;
    });
    if (near >= 0) starts[near] = onset;
  }
  for (let i = 0; i < starts.length; i += 1) starts[i] = Math.min(duration, Math.max(i ? starts[i - 1] : 0, starts[i]));
  return {
    doubts,
    words: words.map((t, i) => {
      const next = starts[i + 1] ?? duration;
      const end = match[i] < 0 ? next : Math.min(next, Math.max(starts[i], clean[match[i]][2]));
      return { t, start: Number(starts[i].toFixed(3)), end: Number(end.toFixed(3)) };
    }),
  };
}

/** Optional: measure the words of every clip. Any failure keeps the estimate made from the pauses. */
export async function listenVoices(runtime, timeline, voices, { language = "es", onWarning = () => {}, budget }) {
  const scenes = timeline.scenes.filter((scene) => voices[scene.id] && scene.audioFile);
  if (!scenes.length) return 0;
  const folder = fs.mkdtempSync(path.join(path.dirname(scenes[0].audioFile), ".listen-"));
  try {
    if (!runtime.tools.pythonPath) throw new Error("no se encontró Python");
    const items = [];
    for (const scene of scenes) {
      const file = path.join(folder, `${scene.id}.wav`);
      const res = await runCommand(
        runtime.tools.ffmpegPath,
        ["-y", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file", "-i", scene.audioFile, "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", file],
        { env: childEnv(runtime), ...budget.limit(60000) },
      );
      if (res.code !== 0) throw new Error(`no se pudo leer la voz de ${scene.id}`);
      items.push({ id: scene.id, file });
    }
    const manifest = path.join(folder, "manifest.json");
    const results = path.join(folder, "results.json");
    fs.writeFileSync(manifest, JSON.stringify({ model: runtime.env.CONTEXTREEL_WHISPER_MODEL || "small", language, items }), "utf8");
    const res = await runCommand(
      runtime.tools.pythonPath,
      [path.join(runtime.rootDir, "scripts", "listen.py"), manifest, results],
      { cwd: runtime.rootDir, env: childEnv(runtime), ...budget.limit(900000) },
    );
    if (res.code !== 0) throw new Error(String(res.stderr || "").trim().split(/\r?\n/).at(-1)?.slice(0, 200) || `código ${res.code}`);
    const heard = JSON.parse(fs.readFileSync(results, "utf8"));
    let measured = 0;
    for (const scene of scenes) {
      const voice = voices[scene.id];
      const found = heardWords(scene.voice, heard[scene.id] || [], { duration: scene.audioDuration || voice.samples.length / 48000, envelope: voice.envelope });
      if (!found) {
        onWarning(`${scene.id}: lo que se oye no coincide con el guion. Escucha ese audio.`);
        continue;
      }
      voice.words = found.words;
      measured += 1;
      for (const { written, heard: sound } of found.doubts) {
        onWarning(`${scene.id}: el guion dice «${written}» y se oye ${sound ? `«${sound}»` : "otra cosa"}. Escúchalo: puede ser mala pronunciación o un nombre que Whisper no conoce.`);
      }
    }
    return measured;
  } catch (error) {
    budget.check();
    onWarning(`No se pudieron medir las palabras (${error.message}); se estiman con las pausas. Requisitos en docs/HERRAMIENTAS.md.`);
    return 0;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
