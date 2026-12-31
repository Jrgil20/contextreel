import fs from "node:fs";
import { isDanglingWord } from "../text.js";
import { scaleSafeZone } from "../social-presets.js";

/** Glyph advances read from the bundled fonts, so text is fitted exactly without opening a browser. */
export const FONT_METRICS = JSON.parse(fs.readFileSync(new URL("./fonts/metrics.json", import.meta.url), "utf8"));

const LINE_GAP = 0.13;
export const ACCENT_GAP = 0.2; // extra room for accents on capitals
export const ACCENTED = /[ÁÉÍÓÚÑÜÀÈÌÒÙÂÊÎÔÛÄËÏÖÇ]/;
const MAX_LINES = 5;

/** Width of `text` in ems. Kerning is disabled in the composition so this matches what Chrome draws. */
export function textEms(text, font = "anton", spacing = 0) {
  const { adv } = FONT_METRICS[font];
  let total = 0;
  for (const char of String(text)) total += (adv[char] ?? adv.M) + spacing;
  return total;
}

export function upper(text) {
  return String(text ?? "").toLocaleUpperCase("es");
}

/** Largest font size at which one line fits in `width`, capped at `max`. */
export function fitLine(text, width, max, font = "anton", spacing = 0) {
  return Math.min(max, width / Math.max(0.1, textEms(text, font, spacing)));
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

const POSTER = { font: "anton", hotFont: "anton", spacing: 0, upper: true };

/** Height a line adds above its baseline. Lower case needs room for descenders and accents. */
function lineHeight(size, text, first, face) {
  const { cap } = FONT_METRICS[face.font];
  if (!face.upper) return size * (first ? cap + 0.1 : cap + 0.36);
  return size * (cap + (first ? 0 : LINE_GAP) + (ACCENTED.test(text) ? ACCENT_GAP : 0));
}

function measure(rawWords, hot, face) {
  const words = rawWords.map((word) => (face.upper ? upper(word) : String(word)));
  const fonts = words.map((_, i) => (hot.includes(i) ? face.hotFont : face.font));
  const ems = words.map((word, i) => textEms(word, fonts[i], face.spacing));
  const space = textEms(" ", face.font, face.spacing);
  return { words, fonts, ems, space, line: (a, b) => ems.slice(a, b).reduce((sum, w) => sum + w, 0) + space * (b - a - 1) };
}

function place(best, m, box, face, align, valign) {
  const descent = face.upper ? 0 : best.sizes.at(-1) * 0.22;
  const height = best.height + descent;
  const top = valign === "top" ? box.y : valign === "bottom" ? box.y + box.h - height : box.y + (box.h - height) / 2;
  const placed = [];
  let cursor = top;
  best.lines.forEach(([a, b], line) => {
    const size = best.sizes[line];
    cursor += lineHeight(size, m.words.slice(a, b).join(" "), line === 0, face);
    let x = align === "center" ? box.x + (box.w - m.line(a, b) * size) / 2 : box.x;
    for (let i = a; i < b; i += 1) {
      const { baseline, cap } = FONT_METRICS[m.fonts[i]];
      placed.push({ t: m.words[i], x, y: cursor - baseline * size, size, w: m.ems[i] * size, cap: cap * size, base: baseline * size, line });
      x += (m.ems[i] + m.space) * size;
    }
  });
  return { words: placed, height, top, lines: best.lines.length };
}

const EMPTY = (box) => ({ words: [], height: 0, top: box.y, lines: 0 });

/**
 * Poster layout: every line grows until it fills the box, as in a printed poster. Picks the line
 * breaks that cover the most area. Returns absolute positions for each word.
 */
export function fitPoster(rawWords, box, { maxSize = box.h, align = "left", valign = "middle", maxLines = MAX_LINES, face = POSTER, hot = [] } = {}) {
  const m = measure(rawWords.filter(Boolean), hot, face);
  const count = m.words.length;
  if (!count) return EMPTY(box);
  let best = null;
  for (const lines of lineBreaks(count, Math.min(count > 12 ? 4 : maxLines, count))) {
    const widths = lines.map(([a, b]) => m.line(a, b));
    const texts = lines.map(([a, b]) => m.words.slice(a, b).join(" "));
    let sizes = widths.map((width) => Math.min(maxSize, box.w / Math.max(0.1, width)));
    // Neighbouring lines may differ in size, but not so much that one becomes a footnote.
    const smallest = Math.min(...sizes);
    sizes = sizes.map((size) => Math.min(size, smallest * 2.1));
    const total = sizes.reduce((sum, size, i) => sum + lineHeight(size, texts[i], i === 0, face), face.upper ? 0 : sizes.at(-1) * 0.22);
    const scale = Math.min(1, box.h / total);
    sizes = sizes.map((size) => size * scale);
    const area = sizes.reduce((sum, size, i) => sum + size * size * widths[i], 0);
    const dangling = lines.filter(([, b]) => b < count && isDanglingWord(m.words[b - 1])).length;
    const score = area * (1 - 0.12 * dangling) * (0.7 + 0.3 * (Math.min(...sizes) / Math.max(...sizes)));
    if (!best || score > best.score) best = { score, lines, sizes, height: total * scale - (face.upper ? 0 : sizes.at(-1) * 0.22) };
  }
  return place(best, m, box, face, align, valign);
}

/** Running text at a single size: as large as fits, with balanced lines and no loose connectors. */
export function fitBlock(rawWords, box, { maxSize = box.h, align = "left", valign = "middle", maxLines = MAX_LINES, face = POSTER, hot = [] } = {}) {
  const m = measure(rawWords.filter(Boolean), hot, face);
  const count = m.words.length;
  if (!count) return EMPTY(box);
  let best = null;
  for (const lines of lineBreaks(count, Math.min(maxLines, count))) {
    const widths = lines.map(([a, b]) => m.line(a, b));
    const texts = lines.map(([a, b]) => m.words.slice(a, b).join(" "));
    const unit = texts.reduce((sum, text, i) => sum + lineHeight(1, text, i === 0, face), 0);
    const size = Math.min(maxSize, box.w / Math.max(...widths), box.h / (unit + (face.upper ? 0 : 0.22)));
    const dangling = lines.filter(([, b]) => b < count && isDanglingWord(m.words[b - 1])).length;
    const score = size ** 2 * (1 - 0.1 * dangling) * (0.8 + 0.2 * (Math.min(...widths) / Math.max(...widths))) * (1 - 0.03 * lines.length);
    if (!best || score > best.score) best = { score, lines, sizes: lines.map(() => size), height: unit * size };
  }
  return place(best, m, box, face, align, valign);
}

/** Text measuring and fitting with the fonts of a theme. */
export function createType(theme) {
  const { typography: t } = theme;
  const faces = {
    display: { font: t.displayFont, hotFont: t.emphasisFont, spacing: t.letterSpacing, upper: t.uppercase },
    body: { font: t.bodyFont, hotFont: t.bodyFont, spacing: 0, upper: false },
    mono: { font: t.monoFont, hotFont: t.monoFont, spacing: 0, upper: false },
  };
  const cased = (text, role) => (faces[role].upper ? upper(text) : String(text));
  return {
    faces,
    cased,
    ems: (text, role = "display") => textEms(cased(text, role), faces[role].font, faces[role].spacing),
    line: (text, width, max, role = "display") => fitLine(cased(text, role), width, max, faces[role].font, faces[role].spacing),
    /** Headline in the style of the theme: a poster that fills the box or a block with air. */
    headline: (words, box, options = {}) => (options.poster ?? t.layout === "poster" ? fitPoster : fitBlock)(words, box, { face: faces.display, align: t.align, ...options }),
    /** Words of a paragraph, each one with its own position. */
    words: (list, box, role = "body", options = {}) => fitBlock(list, box, { face: faces[role], ...options }),
    /** Several lines of text: { size, lines: [{ t, x, y }] } ready to draw. */
    text(value, box, role = "body", { max = box.h, maxLines = 4, align = "left", valign = "top" } = {}) {
      const { words, height, top } = fitBlock(String(value).split(/\s+/), box, { face: faces[role], maxSize: max, maxLines, align, valign });
      const lines = [];
      for (const word of words) {
        const line = lines[word.line];
        if (line) line.t += ` ${word.t}`;
        else lines[word.line] = { t: word.t, x: word.x, y: word.y };
      }
      return { role, size: words[0]?.size || 0, w: box.w, height, top, lines };
    },
  };
}

/** Text area and caption strip for a format, honouring the preset's covered margins. */
export function frameBoxes(format, preset, hasCaption) {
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
