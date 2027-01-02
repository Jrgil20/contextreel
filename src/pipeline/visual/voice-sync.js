import { runCommand } from "../proc.js";
import { childEnv } from "../../config.js";

export const SAMPLE_RATE = 48000;
const FRAME = 480; // 10 ms
const BREAK = /[,.;:!?…—]["»”)]*$/u;

/** Decode one voice clip to mono floats. */
export async function decodeVoice(runtime, file, limits = {}) {
  const res = await runCommand(
    runtime.tools.ffmpegPath,
    ["-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe", "-i", file, "-ac", "1", "-ar", String(SAMPLE_RATE), "-c:a", "pcm_f32le", "-y", `${file}.f32.wav`],
    { env: childEnv(runtime), ...limits },
  );
  if (res.code !== 0) throw new Error(`No se pudo leer la voz para sincronizar el texto: ${String(res.stderr).slice(0, 200)}`);
  return `${file}.f32.wav`;
}

/** Minimal reader for the float WAV written above. */
export function readFloatWav(buffer) {
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString("ascii", offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    if (id === "data") {
      const end = Math.min(buffer.length, offset + 8 + size);
      const out = new Float32Array(Math.floor((end - offset - 8) / 4));
      for (let i = 0; i < out.length; i += 1) out[i] = buffer.readFloatLE(offset + 8 + i * 4);
      return out;
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error("El audio de voz no contiene datos.");
}

/** RMS level every 10 ms, normalized to 0..1. */
export function voiceEnvelope(samples) {
  const frames = Math.max(1, Math.ceil(samples.length / FRAME));
  const out = new Float32Array(frames);
  let peak = 1e-6;
  for (let f = 0; f < frames; f += 1) {
    let sum = 0;
    const end = Math.min(samples.length, (f + 1) * FRAME);
    for (let i = f * FRAME; i < end; i += 1) sum += samples[i] * samples[i];
    out[f] = Math.sqrt(sum / FRAME);
    peak = Math.max(peak, out[f]);
  }
  for (let f = 0; f < frames; f += 1) out[f] /= peak;
  return out;
}

function silences(envelope) {
  const loud = (value) => value > 0.06;
  let first = envelope.findIndex(loud);
  if (first < 0) return null;
  let last = envelope.length - 1;
  while (last > first && !loud(envelope[last])) last -= 1;
  const gaps = [];
  let start = -1;
  for (let f = first; f <= last; f += 1) {
    if (loud(envelope[f])) {
      if (start >= 0 && f - start >= 8) gaps.push({ start, end: f });
      start = -1;
    } else if (start < 0) start = f;
  }
  return { first, last: last + 1, gaps };
}

/** Pauses of 180 ms or more, in seconds, and where the voice first sounds. */
export function voicePauses(envelope) {
  const found = silences(envelope);
  if (!found) return [];
  return [{ start: 0, end: found.first / 100 }, ...found.gaps.filter((gap) => gap.end - gap.start >= 18).map((gap) => ({ start: gap.start / 100, end: gap.end / 100 }))];
}

const weight = (word) => {
  const letters = word.replace(/[^\p{L}\p{N}]/gu, "");
  const digits = (letters.match(/\p{N}/gu) || []).length;
  return Math.max(1.2, letters.length + digits * 3) + 0.6;
};

/**
 * Estimate when each word is spoken. The local voices give no timestamps, so the longest silences
 * of the real audio are matched with the punctuation, and words share each phrase by length.
 */
export function alignWords(text, duration, envelope = null) {
  const words = String(text).split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (!words.length) return [];
  const phrases = [[]];
  words.forEach((word, i) => {
    phrases.at(-1).push(word);
    if (BREAK.test(word) && i < words.length - 1) phrases.push([]);
  });
  const found = envelope ? silences(envelope) : null;
  const from = found ? found.first / 100 : 0;
  const to = found ? Math.min(duration, found.last / 100) : duration;
  // Speakers stretch the last word before a pause.
  const cost = (list, i) => weight(list[i]) * (i === list.length - 1 && list.length > 1 ? 1.3 : 1);
  const phraseWeight = phrases.map((list) => list.reduce((sum, _, i) => sum + cost(list, i), 0));
  const total = phraseWeight.reduce((a, b) => a + b, 0);
  let bounds = null;
  const needed = phrases.length - 1;
  if (found && needed > 0 && found.gaps.length >= needed) {
    // Expected position of each pause, used to reject silences that belong inside a phrase.
    let acc = 0;
    const free = [...found.gaps];
    const picked = [];
    for (let i = 0; i < needed; i += 1) {
      acc += phraseWeight[i];
      const expected = (from + ((to - from) * acc) / total) * 100;
      const score = (gap) => (gap.end - gap.start) / 10 - Math.abs((gap.start + gap.end) / 2 - expected) / 12;
      const options = free.filter((gap) => !picked.length || gap.start > picked.at(-1).start);
      if (!options.length) break;
      picked.push(options.reduce((a, b) => (score(b) > score(a) ? b : a)));
    }
    if (picked.length === needed) bounds = picked;
  }
  const out = [];
  let cursor = from;
  let consumed = 0;
  phrases.forEach((list, p) => {
    const start = bounds ? (p === 0 ? from : bounds[p - 1].end / 100) : cursor;
    consumed += phraseWeight[p];
    const end = bounds ? (p === needed ? to : bounds[p].start / 100) : from + ((to - from) * consumed) / total;
    let at = start;
    for (const [i, word] of list.entries()) {
      const length = ((end - start) * cost(list, i)) / phraseWeight[p];
      out.push({ t: word, start: Number(at.toFixed(3)), end: Number((at + length).toFixed(3)) });
      at += length;
    }
    cursor = end;
  });
  return out;
}

/** Words of a clip: measured with `--listen`, or estimated. */
export const spokenWords = (text, duration, voice) => voice?.words || alignWords(text, duration, voice?.envelope);

export const plain = (word) =>
  word.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Give each on-screen word the moment it is spoken. Words that are not in the voice line fall
 * between their neighbours. `coverage` is the share of the voice already readable in the headline.
 */
export function syncToVoice(shown, spoken, { from, until }) {
  const times = shown.map(() => null);
  let next = 0;
  let hits = 0;
  shown.forEach((word, i) => {
    const key = plain(word);
    if (!key) return;
    const at = spoken.findIndex((item, j) => j >= next && plain(item.t) === key);
    if (at < 0 || at - next > 6) return;
    times[i] = spoken[at].start;
    next = at + 1;
    hits += 1;
  });
  const coverage = spoken.length ? hits / spoken.length : 0;
  if (hits < Math.max(1, shown.length * 0.4)) {
    const step = Math.min(0.22, (until - from) / Math.max(1, shown.length));
    return { times: shown.map((_, i) => from + i * step), coverage: 0 };
  }
  for (let i = 0; i < times.length; i += 1) {
    if (times[i] !== null) continue;
    const before = i ? times[i - 1] : null;
    let j = i;
    while (j < times.length && times[j] === null) j += 1;
    const after = j < times.length ? times[j] : null;
    if (before === null) times[i] = Math.max(from, after - 0.16 * (j - i));
    else if (after === null) times[i] = before + 0.16;
    else times[i] = before + (after - before) / (j - i + 1);
  }
  return { times, coverage };
}
