import fs from "node:fs";
import path from "node:path";
import { childEnv } from "../../config.js";
import { runCommand } from "../proc.js";
import { plain, voicePauses } from "./voice-sync.js";

const MODELS = ["small", "medium"]; // The ones tried and credited.
const EARLY = 0.08; // Seconds. A word heard this little before a pause belongs after it.
const LATE = 0.3; // Seconds. A word heard later than this after the sound returns is another word.
const SHORTEST = 0.05; // Seconds between the starts of two words.

const NUMBERS = new Map(Object.entries({
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500,
  seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}));

/** Comparable form of a word. Figures keep their inner marks: «1,5» is not «15». */
const keyOf = (word) => (/\d/.test(word) ? word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "") : plain(word));

/** Value of a figure written with words, or null. */
function valueOf(words) {
  let total = 0;
  let part = 0;
  for (const word of words) {
    if (word === "y" || word === "and") continue;
    if (word === "mil" || word === "thousand") {
      total += (part || 1) * 1000;
      part = 0;
    } else if (word === "hundred") part = (part || 1) * 100;
    else if (NUMBERS.has(word)) part += NUMBERS.get(word);
    else return null;
  }
  return total + part;
}

/**
 * «treinta y nueve» heard as «39», or «seis, seis» as «6, 6», are the same figures. Decimals and
 * anything else that cannot be confirmed are a doubt.
 */
function sameFigures(written, heard) {
  const words = written.flatMap((word) => word.split("-")).map(plain);
  const figures = heard.map(([word]) => keyOf(word)).map((word) => (/^(\d{1,9}|\d{1,3}(\.\d{3})+)$/.test(word) ? Number(word.replaceAll(".", "")) : null));
  const fits = (from, n) => {
    if (n === figures.length) return from === words.length;
    for (let to = from + 1; to <= words.length; to += 1) if (valueOf(words.slice(from, to)) === figures[n] && fits(to, n + 1)) return true;
    return false;
  };
  return figures.length > 0 && !figures.includes(null) && fits(0, 0);
}

/**
 * The heard word for each written word, or -1: the pairing with more words, and between equal ones the
 * one with more words in a row. «Ese lo tumba. El que» heard as «es el otumba, el que» keeps «el que».
 */
function matchWords(written, heard) {
  const table = () => Array.from({ length: written.length + 2 }, () => new Float32Array(heard.length + 2));
  const best = table();
  const pair = table();
  for (let i = written.length - 1; i >= 0; i -= 1) {
    for (let j = heard.length - 1; j >= 0; j -= 1) {
      if (written[i] === heard[j]) pair[i][j] = 1 + Math.max(best[i + 1][j + 1], pair[i + 1][j + 1] ? pair[i + 1][j + 1] + 0.01 : 0);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], pair[i][j]);
    }
  }
  const out = written.map(() => -1);
  for (let i = 0, j = 0, row = false; i < written.length && j < heard.length; ) {
    if (pair[i][j] && (pair[i][j] >= best[i][j] || (row && pair[i][j] + 0.01 > best[i][j]))) {
      out[i] = j;
      i += 1;
      j += 1;
      row = true;
    } else {
      row = false;
      if (best[i + 1][j] >= best[i][j + 1]) i += 1;
      else j += 1;
    }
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
  const match = matchWords(words.map(keyOf), clean.map(([word]) => keyOf(word)));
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
    const count = end - i;
    const to = end < words.length ? clean[after][1] : duration;
    let from = between[0]?.[1] ?? (i ? clean[before][2] : 0);
    // Nothing was heard and there is no room: share the time of the word before.
    if (i && to - from < count * SHORTEST) from = clean[before][1] + (to - clean[before][1]) / (count + 1);
    for (let k = i; k < end; k += 1) {
      starts[k] = between.length === count ? between[k - i][1] : from + ((to - from) * (k - i)) / count;
    }
    if (!sameFigures(words.slice(i, end), between)) {
      doubts.push({ written: words.slice(i, end).join(" "), heard: between.map(([word]) => word).join(" ") });
    }
    i = end - 1;
  }
  // Words heard between two written words that follow each other.
  let last = -1;
  match.forEach((j, i) => {
    if (j < 0) return;
    const extra = i === 0 || match[i - 1] >= 0 ? clean.slice(last + 1, j) : [];
    if (extra.length) doubts.push({ written: "", heard: extra.map(([word]) => word).join(" ") });
    last = j;
  });
  if (match.at(-1) >= 0 && last < clean.length - 1) doubts.push({ written: "", heard: clean.slice(last + 1).map(([word]) => word).join(" ") });

  (envelope ? voicePauses(envelope) : []).forEach((pause, n) => {
    const at = n ? starts.findIndex((start) => start >= pause.start - EARLY) : 0;
    if (at >= 0 && starts[at] <= pause.end + LATE) starts[at] = pause.end;
  });
  const gap = Math.min(SHORTEST, duration / (words.length + 1));
  for (let i = 0; i < starts.length; i += 1) starts[i] = Math.max(i ? starts[i - 1] + gap : 0, starts[i]);
  for (let i = starts.length - 1; i >= 0; i -= 1) starts[i] = Math.min(starts[i + 1] ?? duration, starts[i] + gap) - gap;
  return {
    doubts,
    words: words.map((t, i) => {
      const next = starts[i + 1] ?? duration;
      const end = match[i] < 0 ? next : Math.min(next, Math.max(starts[i] + gap, clean[match[i]][2]));
      return { t, start: Number(starts[i].toFixed(3)), end: Number(end.toFixed(3)) };
    }),
  };
}

/** Optional: measure the words of every clip. Any failure keeps the estimate made from the pauses. */
export async function listenVoices(runtime, timeline, voices, { language = "es", onWarning = () => {}, budget }) {
  const scenes = timeline.scenes.filter((scene) => voices[scene.id] && scene.audioFile);
  if (!scenes.length) return 0;
  let folder = null;
  try {
    folder = fs.mkdtempSync(path.join(path.dirname(scenes[0].audioFile), ".listen-"));
    if (!runtime.tools.pythonPath) throw new Error("no se encontró Python");
    const model = runtime.env.CONTEXTREEL_WHISPER_MODEL || "small";
    if (!MODELS.includes(model)) throw new Error(`CONTEXTREEL_WHISPER_MODEL debe ser ${MODELS.join(" o ")}`);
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
    fs.writeFileSync(manifest, JSON.stringify({ model, language, items }), "utf8");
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
        const difference = written ? `el guion dice «${written}» y ${sound ? `se oye «${sound}»` : "no se oye"}` : `se oye «${sound}», que no está en el guion`;
        onWarning(`${scene.id}: ${difference}. Escúchalo: puede ser la voz o un error de Whisper.`);
      }
    }
    return measured;
  } catch (error) {
    budget.check();
    onWarning(`No se pudieron medir las palabras (${error.message}); se estiman con las pausas. Requisitos en docs/HERRAMIENTAS.md.`);
    return 0;
  } finally {
    try {
      if (folder) fs.rmSync(folder, { recursive: true, force: true });
    } catch {
      // A leftover copy of the voice must not hide the real result.
    }
  }
}
