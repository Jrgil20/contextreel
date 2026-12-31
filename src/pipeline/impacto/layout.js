import fs from "node:fs";
import { isDanglingWord } from "../quality.js";
import { scaleSafeZone } from "../social-presets.js";

/** Glyph advances read from the bundled fonts, so text is fitted exactly without opening a browser. */
export const FONT_METRICS = JSON.parse(fs.readFileSync(new URL("./fonts/metrics.json", import.meta.url), "utf8"));

const LINE_GAP = 0.13;
export const ACCENT_GAP = 0.2; // extra room for accents on capitals
export const ACCENTED = /[ÁÉÍÓÚÑÜÀÈÌÒÙÂÊÎÔÛÄËÏÖÇ]/;
const MAX_LINES = 5;

/** Width of `text` in ems. Kerning is disabled in the composition so this matches what Chrome draws. */
export function textEms(text, font = "anton") {
  const { adv } = FONT_METRICS[font];
  let total = 0;
  for (const char of String(text)) total += adv[char] ?? adv.M;
  return total;
}

export function upper(text) {
  return String(text ?? "").toLocaleUpperCase("es");
}

/** Largest font size at which one line fits in `width`, capped at `max`. */
export function fitLine(text, width, max, font = "anton") {
  return Math.min(max, width / Math.max(0.1, textEms(text, font)));
}

function lineBreaks(count, maxLines) {
  const out = [];
  // Very long texts only break every few words, so the search stays small whatever the input.
  const stride = Math.ceil(count / 14);
  const visit = (start, lines) => {
    if (start === count) return void out.push(lines);
    if (lines.length === maxLines) return;
    for (let end = Math.min(count, start + stride); ; end = Math.min(count, end + stride)) {
      visit(end, [...lines, [start, end]]);
      if (end === count) break;
    }
  };
  visit(0, []);
  return out;
}

function lineHeight(size, text, first) {
  const { cap } = FONT_METRICS.anton;
  return size * (cap + (first ? 0 : LINE_GAP) + (ACCENTED.test(text) ? ACCENT_GAP : 0));
}

/**
 * Poster layout: every line grows until it fills the box, as in a printed poster. Picks the line
 * breaks that cover the most area. Returns absolute positions for each word.
 */
export function fitPoster(rawWords, box, { maxSize = box.h, align = "left", valign = "middle", maxLines = MAX_LINES } = {}) {
  const words = rawWords.map(upper).filter(Boolean);
  if (!words.length) return { words: [], height: 0, top: box.y, lines: 0 };
  const limit = words.length > 12 ? 4 : maxLines;
  let best = null;
  for (const lines of lineBreaks(words.length, Math.min(limit, words.length))) {
    const texts = lines.map(([a, b]) => words.slice(a, b).join(" "));
    let sizes = texts.map((text) => fitLine(text, box.w, maxSize));
    // Neighbouring lines may differ in size, but not so much that one becomes a footnote.
    const smallest = Math.min(...sizes);
    sizes = sizes.map((size) => Math.min(size, smallest * 2.1));
    const total = sizes.reduce((sum, size, i) => sum + lineHeight(size, texts[i], i === 0), 0);
    const scale = Math.min(1, box.h / total);
    sizes = sizes.map((size) => size * scale);
    const area = sizes.reduce((sum, size, i) => sum + size * size * textEms(texts[i]), 0);
    const dangling = lines.filter(([, b]) => b < words.length && isDanglingWord(words[b - 1])).length;
    const score = area * (1 - 0.12 * dangling) * (0.7 + 0.3 * (Math.min(...sizes) / Math.max(...sizes)));
    if (!best || score > best.score) best = { score, lines, texts, sizes, height: total * scale };
  }
  const { baseline, cap } = FONT_METRICS.anton;
  const top = valign === "top" ? box.y : valign === "bottom" ? box.y + box.h - best.height : box.y + (box.h - best.height) / 2;
  const placed = [];
  let cursor = top;
  best.lines.forEach(([a, b], line) => {
    const size = best.sizes[line];
    cursor += lineHeight(size, best.texts[line], line === 0);
    const width = textEms(best.texts[line]) * size;
    let x = align === "center" ? box.x + (box.w - width) / 2 : box.x;
    for (let i = a; i < b; i += 1) {
      const w = textEms(words[i]) * size;
      placed.push({ t: words[i], x, y: cursor - baseline * size, size, w, cap: cap * size, line });
      x += w + textEms(" ") * size;
    }
  });
  return { words: placed, height: best.height, top, lines: best.lines.length };
}

/** Text area and caption strip for a format, honouring the preset's covered margins. */
export function impactoBoxes(format, preset, hasCaption) {
  const { width: W, height: H } = format;
  const portrait = H > W;
  const sz = preset ? scaleSafeZone(preset, { width: W, height: H }) : null;
  const side = Math.round(W * 0.062);
  const top = sz ? Math.max(sz.top, Math.round(H * 0.07)) : Math.round(H * (portrait ? 0.12 : 0.08));
  const bottom = H - (sz ? sz.bottom : Math.round(H * (portrait ? 0.2 : 0.08)));
  const capH = hasCaption ? Math.round(H * (portrait ? 0.075 : 0.13)) : 0;
  const gap = hasCaption ? Math.round(H * 0.02) : 0;
  // Reels only asks for 6 % at the sides; TikTok and Shorts put wider buttons on the right.
  const rail = portrait && preset && preset.id !== "instagram-reels" ? Math.round(W * 0.13) : side;
  const main = { x: side, y: top, w: W - side - rail, h: bottom - top - capH - gap };
  // The buttons of vertical networks cover the lower right side: captions stay clear of them.
  const right = sz ? Math.max(side, sz.right) : side;
  const caption = { x: side, y: bottom - capH, w: W - side - right, h: capH };
  return { main, caption };
}
