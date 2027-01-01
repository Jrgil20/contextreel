import { shortenText, wordsOf } from "../text.js";

/** Collapse spaces and cut at a whole word. */
export const clean = (value, max) => shortenText(String(value ?? "").replace(/\s+/g, " ").trim(), max);

/** Read a list of `{ text, tag? }` (or plain strings) from a script. */
export function readItems(raw, { min, max, chars, name, tagChars = 30 }) {
  const items = (Array.isArray(raw) ? raw : [])
    .slice(0, max)
    .map((item) => {
      const source = item && typeof item === "object" ? item : { text: item };
      const tag = clean(source.tag, tagChars);
      return { text: clean(source.text, chars), ...(tag ? { tag } : {}) };
    })
    .filter((item) => item.text);
  if (items.length < min) throw new Error(`El efecto «${name}» necesita al menos ${min} elementos en "items".`);
  return items;
}

const capital = (text) => text.charAt(0).toLocaleUpperCase("es") + text.slice(1);
const strip = (text) => String(text || "").replaceAll("*", "").trim();
const letters = (text) => wordsOf(text).length > 0 && /[\p{L}\p{N}]/u.test(text);

/** Short fragments of a sentence, split only where the author already paused. */
export function fragments(text, { min = 2, max = 4, chars = 40 } = {}) {
  const parts = strip(text)
    .split(/\s*[;:.!?•]\s+|,\s+|\s+(?:y|e|and)\s+/iu)
    .map((part) => part.replace(/[.,;:!?]+$/u, "").trim())
    .filter(letters);
  if (parts.length < min || parts.length > max || parts.some((part) => part.length > chars || part.length < 3)) return null;
  return parts.map(capital);
}

const CONTRASTS = [
  { re: /^(.{4,60}?)[,;:.]?\s+(?:vs\.?|versus|frente a)\s+(.{3,60})$/iu, labels: null },
  { re: /^antes[,:]?\s+(.{3,60}?)[,;.]\s*(?:ahora|después|hoy)[,:]?\s+(.{3,60})$/iu, labels: ["Antes", "Ahora"] },
  { re: /^before[,:]?\s+(.{3,60}?)[,;.]\s*(?:now|after|today)[,:]?\s+(.{3,60})$/iu, labels: ["Before", "Now"] },
  { re: /^no\s+(?:es\s+)?(.{3,60}?)[,;]\s*(?:sino|es)\s+(.{3,60})$/iu, labels: ["No", "Sí"] },
  { re: /^(.{3,60}?)\s+(?:en vez de|en lugar de|instead of)\s+(.{3,60})$/iu, labels: ["Antes", "Ahora"], swap: true },
];

/** Two opposed ideas written by the author ("antes…, ahora…", "X vs Y"); null when there are none. */
export function contrastOf(...texts) {
  for (const text of texts) {
    const source = strip(text).replace(/[.!?…]+$/u, "");
    for (const { re, labels, swap } of CONTRASTS) {
      const match = re.exec(source);
      if (!match) continue;
      const [a, b] = swap ? [match[2], match[1]] : [match[1], match[2]];
      return { left: { label: labels?.[0] || "", text: capital(clean(a, 48)) }, right: { label: labels?.[1] || "", text: capital(clean(b, 48)) } };
    }
  }
  return null;
}

/** First figure in a text, with its unit: "10 000", "79,8 %", "3x". Years and lists do not count. */
export function figureOf(...texts) {
  for (const text of texts) {
    const match = /(?<![\p{L}\p{N}.,])([+−-]?[$€]?\d{1,3}(?:(?:[ .]\d{3})+|[.,]\d{1,2})?|\d{1,6})(\s?%|x\b|\s?(?:ms|kb|mb|gb|km|kg|min|h|s)\b)?(?![\p{L}\p{N}])/iu.exec(strip(text));
    if (!match) continue;
    const value = `${match[1]}${(match[2] || "").replace(/\s+/g, " ")}`;
    if (/^(19|20)\d\d$/.test(value)) continue;
    return value;
  }
  return null;
}

/** Repository written by the author as a GitHub address, or as the query of a closing scene. */
export function repoOf(...texts) {
  for (const text of texts) {
    const match = /github\.com\/([\w-]{1,39}\/[\w.-]{1,60})/i.exec(String(text || ""));
    if (match) return match[1].replace(/\.git$|\.+$/i, "");
  }
  return null;
}

/** Phrases of a sentence, cut where the author paused. Used to know how many there will be. */
export const phrasesOf = (text) => strip(text).split(/(?<=[.,;:!?…])\s+/u).filter(letters);

export const isRepo = (text) => /^[\w-]{1,39}\/[\w.-]{1,60}$/.test(String(text || ""));

/**
 * A scene archetype lives in one file:
 *   sanitize(raw)      validates what a script writes in `visual` and returns clean data
 *   derive(scene, info) data for a scene without `visual`, taken only from the author's own text;
 *                      null when that text does not fit this archetype
 *   hidesHeadline      true when the headline is not drawn, so the subtitles have to carry the voice
 *   composition        how the screen is divided; two scenes in a row never share it
 *   voiced             true when the spoken words are part of the drawing, so there is no subtitle box
 *   tail               silence kept after the voice, in seconds
 *   captionPlate       true when the background changes under the subtitles, so they need their own
 *   plan(ctx, out)     positions and times, computed in Node with the real font metrics
 *   draw(scene, box, kit) DOM and animation. It is copied into the composition as text, so it can
 *                      only use its arguments, and every colour, font and shape comes from `kit`
 */
/** File name of a recording: no folders, only formats that FFmpeg reads as picture. */
export function readClip(raw, name) {
  const clip = String(raw.clip ?? "").trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,80}\.(mp4|webm|mov|png|jpe?g|webp)$/iu.test(clip)) throw new Error(`El efecto «${name}» necesita "clip": el nombre de un MP4, WebM, MOV, PNG, JPG o WebP de la carpeta --media-dir.`);
  return { clip };
}

export function defineScene(scene) {
  for (const key of ["id", "kind", "composition", "moods", "plan", "draw"]) if (scene[key] === undefined) throw new Error(`Escena ${scene.id || "?"}: falta ${key}.`);
  return Object.freeze({ seconds: 0, tail: 0, voiced: false, sanitize: () => ({}), derive: () => ({}), reads: () => "", aliases: [], ...scene });
}

/** Rows shared by the `metrics` and `bars` panels. */
export function dataBands(ctx, body, read) {
  const { S, E, unit: U, visual, type } = ctx;
  const n = visual.items.length;
  const rowH = body.h / n;
  // A band with the colour of the background would disappear.
  const cycle = ["accent", "pop", "invert", "base"].filter((name) => ctx.tones[name].bg !== ctx.tone.bg);
  const from = S + Math.min(0.5, (E - S) * 0.18);
  const step = Math.min(0.55, ((E - S) * 0.6) / n);
  return visual.items.map((item, i) => {
    const value = type.cased(read(item), "display");
    const h = rowH - 12 * U;
    const at = from + i * step;
    ctx.sound(at + 0.05, "golpe", 0.6);
    const size = type.line(value, body.w * 0.46, h * 0.74);
    const labelW = body.w - type.ems(value) * size - 80 * U;
    const longest = item.label.split(/\s+/).reduce((a, b) => (type.ems(b, "body") > type.ems(a, "body") ? b : a), "");
    const labelSize = Math.min(34 * U, h * 0.3, type.line(longest, labelW, 99 * U, "body"));
    return { value, label: item.label, y: body.y + i * rowH, h, size, labelSize, valueW: type.ems(value) * size, pct: item.pct ?? 100, at, tone: ctx.tones[cycle[i % cycle.length]] };
  });
}
