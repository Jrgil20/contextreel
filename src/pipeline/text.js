export function wordsOf(text) {
  return String(text || "").trim().split(/\s+/).filter(Boolean);
}

export function wordCount(text) {
  return wordsOf(text).length;
}

const TRAILING_PUNCTUATION = /[\s,;:.\-–—]/u;

/** Linear on purpose: a `[...]+$` regex backtracks quadratically on long punctuation runs. */
export function trimTrailingPunctuation(text) {
  const source = String(text || "");
  let end = source.length;
  while (end > 0 && TRAILING_PUNCTUATION.test(source[end - 1])) end -= 1;
  return source.slice(0, end).trim();
}

/** True when a voice engine has something to say: at least one letter or digit. */
export function isSpeakable(text) {
  return /[\p{L}\p{N}]/u.test(String(text || ""));
}

/** First word with letters or digits, used when loose punctuation would leave the text empty. */
function firstSpokenWord(text) {
  return trimTrailingPunctuation(wordsOf(text).find(isSpeakable));
}

export function shortenText(text, max) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  let cut = clean.slice(0, Math.max(0, max - 1));
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > Math.max(6, Math.floor(max * 0.45))) cut = cut.slice(0, lastSpace);
  // Never stop at a connector: "Pides, y se" says nothing.
  let words = wordsOf(cut);
  while (words.length > 1 && isDanglingWord(words[words.length - 1])) words = words.slice(0, -1);
  cut = words.join(" ");
  cut = trimTrailingPunctuation(cut);
  if (!cut) cut = clean.slice(0, max);
  return cut;
}

export function trimToCharLimit(text, maxChars) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  let cut = shortenText(clean, maxChars);
  cut = trimTrailingPunctuation(cut);
  if (!isSpeakable(cut)) cut = firstSpokenWord(clean).slice(0, maxChars);
  return !cut || /[.!?…]$/.test(cut) || cut.length >= maxChars ? cut : `${cut}.`;
}

const DANGLING_WORDS = new Set([
  "y", "o", "e", "u", "de", "del", "la", "el", "los", "las", "un", "una", "unos", "unas",
  "para", "por", "con", "sin", "que", "en", "a", "al", "su", "sus", "tu", "tus", "mi", "mis", "pero", "se", "lo", "le", "les",
  "and", "or", "the", "of", "to", "for", "with", "in", "on", "a", "an", "that", "your", "you", "my", "but",
]);

/** True when a line or caption should not stop at this word ("videos con", "la"). */
export function isDanglingWord(word) {
  return DANGLING_WORDS.has(String(word || "").toLowerCase().replace(/[^\p{L}]/gu, "")) && !/[.,;:!?…]$/.test(word);
}

export function truncateWords(text, maxWords) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  const words = wordsOf(clean);
  if (words.length <= maxWords) return clean;
  const kept = words.slice(0, Math.max(1, maxWords));
  while (kept.length > 1 && DANGLING_WORDS.has(kept[kept.length - 1].toLowerCase().replace(/[^\p{L}]/gu, ""))) {
    kept.pop();
  }
  let out = trimTrailingPunctuation(kept.join(" "));
  if (!isSpeakable(out)) out = firstSpokenWord(clean);
  if (out && !/[.!?…]$/.test(out)) out += ".";
  return out;
}

export function lowerFirst(text) {
  const clean = String(text || "").trim();
  if (!clean) return clean;
  const first = clean.split(/\s+/)[0];
  if (first.length > 1 && first === first.toUpperCase()) return clean;
  return clean[0].toLocaleLowerCase("es") + clean.slice(1);
}

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
