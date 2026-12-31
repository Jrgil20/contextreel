import fs from "node:fs";
import path from "node:path";
import { FORMATS } from "./brief.js";
import { resolvePreset, scaleSafeZone } from "./social-presets.js";
import {
  isDanglingWord,
  hexToRgb,
  mixHex,
  relativeLuminance,
  shortenText,
  wordCount,
} from "./quality.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function rgba(hex, alpha) {
  const rgb = hexToRgb(hex) || { r: 255, g: 255, b: 255 };
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function num(value) {
  return Number(Number(value).toFixed(2));
}

function headlineBaseSize(formatId, text) {
  const len = String(text || "").length;
  if (formatId === "landscape") {
    if (len <= 18) return 88;
    if (len <= 32) return 72;
    if (len <= 46) return 60;
    if (len <= 58) return 52;
    return 46;
  }
  if (formatId === "square") {
    if (len <= 12) return 64;
    if (len <= 22) return 54;
    if (len <= 32) return 46;
    if (len <= 40) return 42;
    return 38;
  }
  // portrait
  if (len <= 14) return 78;
  if (len <= 26) return 66;
  if (len <= 38) return 58;
  if (len <= 48) return 52;
  return 46;
}

function headlineVisualBaseSize(text) {
  const len = String(text || "").length;
  if (len <= 18) return 76;
  if (len <= 32) return 62;
  if (len <= 46) return 52;
  if (len <= 58) return 46;
  return 42;
}

function bodyBaseSize(formatId, text) {
  const len = String(text || "").length;
  if (formatId === "landscape") return len > 110 ? 27 : 30;
  if (formatId === "square") return len > 64 ? 21 : 23;
  return len > 72 ? 27 : 30;
}

function typography(formatId, scene, density = 0, withVisual = false) {
  const d = Math.max(0, Math.min(2, Number(density) || 0));
  const hlFactor = [1, 0.88, 0.8][d];
  const bodyFactor = [1, 0.92, 0.92][d];
  const capBase = formatId === "landscape" ? 27 : formatId === "square" ? 24 : 29;
  const capSize = Math.round(capBase * [1, 0.94, 0.9][d]);
  let hlBase;
  let bodyBase;
  if (withVisual && formatId === "landscape") {
    hlBase = headlineVisualBaseSize(scene.headline);
    bodyBase = String(scene.body || "").length > 110 ? 24 : 26;
  } else if (withVisual && formatId === "portrait") {
    hlBase = Math.round(headlineBaseSize("portrait", scene.headline) * 0.84);
    bodyBase = String(scene.body || "").length > 72 ? 24 : 26;
  } else if (withVisual && formatId === "square") {
    hlBase = Math.round(headlineBaseSize("square", scene.headline) * 0.78);
    bodyBase = 20;
  } else {
    hlBase = headlineBaseSize(formatId, scene.headline);
    bodyBase = bodyBaseSize(formatId, scene.body);
  }
  const headlineSize = Math.max(30, Math.round(hlBase * hlFactor));
  const bodySize = Math.max(18, Math.round(bodyBase * bodyFactor));
  return { headlineSize, bodySize, capSize };
}

// Balanced partitioning is reserved for normal lines; longer ones use the linear splitter.
const MAX_BALANCED_WORDS = 120;

/**
 * Split a long narration line into balanced caption chunks that fit the caption band.
 * Single-caption scenes (short voice lines) return a one-element array.
 */
export function splitCaptionChunks(text, format) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [""];
  const maxWords = format.captionChunkWords || 8;
  const maxChars = format.captionChunkChars || 52;
  const words = clean.split(" ");
  const n = words.length;
  if (n <= maxWords && clean.length <= maxChars) return [clean];

  // Balanced partition: use the fewest chunks that fit, distributing words evenly so the final
  // chunk never becomes a tiny 1-2 word flash (important for closing-line reading floors).
  const prefixChars = [0];
  for (const word of words) prefixChars.push(prefixChars[prefixChars.length - 1] + word.length);
  const chunkLength = (from, to) => prefixChars[to] - prefixChars[from] + (to - from - 1);
  const minChunksByWords = Math.ceil(n / maxWords);
  let best = null;
  let bestCost = Infinity;
  for (let k = minChunksByWords; n <= MAX_BALANCED_WORDS && k <= minChunksByWords + 5 && k <= n; k += 1) {
    const targetWords = n / k;
    const targetChars = (clean.length + (k - 1)) / k;
    const dp = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(Infinity));
    const prev = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(-1));
    dp[0][0] = 0;
    for (let chunk = 1; chunk <= k; chunk += 1) {
      for (let end = chunk; end <= n; end += 1) {
        for (let start = Math.max(chunk - 1, end - maxWords); start < end; start += 1) {
          if (dp[chunk - 1][start] === Infinity) continue;
          const wc = end - start;
          const len = chunkLength(start, end);
          const singleLongWord = wc === 1 && words[start].length > maxChars;
          if (len > maxChars && !singleLongWord) continue;
          // Balance words and characters; lightly penalise very short chunks.
          const cost =
            4 * (wc - targetWords) ** 2 +
            ((len - targetChars) / 9) ** 2 +
            (wc < Math.max(3, Math.floor(targetWords * 0.6)) ? 30 : 0) +
            (singleLongWord ? 15 : 0) +
            // Do not leave "con", "la" or "the" hanging, and prefer to break after punctuation.
            (end < n && isDanglingWord(words[end - 1]) ? 60 : 0) +
            (end < n && !/[.,;:!?…]$/.test(words[end - 1]) ? 8 : 0);
          const total = dp[chunk - 1][start] + cost;
          if (total < dp[chunk][end]) {
            dp[chunk][end] = total;
            prev[chunk][end] = start;
          }
        }
      }
    }
    // One more caption is only worth it when it avoids an awkward break.
    if (dp[k][n] + (best ? 30 : 0) < bestCost) {
      const isFirst = !best;
      bestCost = dp[k][n];
      const parts = [];
      let end = n;
      for (let chunk = k; chunk >= 1; chunk -= 1) {
        const start = prev[chunk][end];
        parts.unshift(words.slice(start, end).join(" "));
        end = start;
      }
      best = parts;
      if (!isFirst) break;
    } else if (best) {
      break;
    }
  }
  if (best) return best;

  // Fallback: greedy fill by words/characters (very long or pathological inputs).
  const chunks = [];
  let current = [];
  const flush = () => {
    if (current.length) {
      chunks.push(current.join(" "));
      current = [];
    }
  };
  for (const word of words) {
    const candidate = current.length ? `${current.join(" ")} ${word}` : word;
    if (current.length && (current.length >= maxWords || candidate.length > maxChars)) flush();
    current.push(word);
  }
  flush();
  return chunks.filter(Boolean);
}

export function buildCss(palette, format, preset = null) {
  const { width, height } = format;
  const activePreset = preset || (format.presetId ? resolvePreset(format.presetId) : null);
  const dark = palette.dark;
  const groundEnd = dark ? mixHex(palette.ground, "#000000", 0.32) : mixHex(palette.ground, "#ffffff", 0.3);
  const glowA = rgba(palette.accent, dark ? 0.5 : 0.2);
  const glowB = rgba(dark ? "#38bdf8" : "#0ea5e9", dark ? 0.24 : 0.16);
  const accentSoft = rgba(palette.accent, dark ? 0.22 : 0.16);
  const sz = activePreset ? scaleSafeZone(activePreset, { width, height }) : null;

  const formatCss = {
    portrait: `
      html, body { width: 720px; height: 1280px; }
      .scene {
        width: 720px; height: 1280px;
        padding: ${sz ? `${sz.top}px ${sz.right}px ${sz.bottom}px ${sz.left}px` : "204px 128px 448px 84px"};
      }
      .main {
        width: ${sz ? "100%" : "436px"}; flex: 1 1 auto; min-height: 0;
        display: flex; flex-direction: column; justify-content: center; align-items: flex-start;
        gap: 14px; padding: 14px 0;
      }
      .caption-zone { width: ${sz ? "100%" : "436px"}; height: 128px; flex: 0 0 auto; display: flex; align-items: flex-end; }
      .kicker { font-size: 21px; padding: 8px 13px; border-radius: 10px; letter-spacing: 0.07em; }
      .brand-name { font-size: 21px; }
      .counter { font-size: 20px; }
      .cap { border-radius: 14px; padding: 12px 16px; line-height: 1.2; border-left-width: 5px; }
      .blob-a { width: 620px; height: 620px; top: -190px; left: -180px; }
      .blob-b { width: 540px; height: 540px; bottom: 40px; right: -200px; }`,
    landscape: `
      html, body { width: 1280px; height: 720px; }
      .scene {
        width: 1280px; height: 720px;
        padding: ${sz ? `${sz.top}px ${sz.right}px ${sz.bottom}px ${sz.left}px` : "84px 132px 82px 132px"};
      }
      .main {
        width: 100%; flex: 1 1 auto; min-height: 0;
        display: flex; flex-direction: column; justify-content: center; align-items: flex-start;
        gap: 16px; padding: 10px 0;
      }
      .caption-zone { width: 100%; height: ${sz ? "96px" : "104px"}; flex: 0 0 auto; display: flex; align-items: flex-end; }
      .kicker { font-size: 20px; padding: 8px 14px; border-radius: 10px; letter-spacing: 0.07em; }
      .brand-name { font-size: 21px; }
      .counter { font-size: 20px; }
      .cap { border-radius: 14px; padding: 12px 18px; line-height: 1.2; border-left-width: 5px; }
      .blob-a { width: 760px; height: 760px; top: -360px; left: -220px; }
      .blob-b { width: 700px; height: 700px; bottom: -380px; right: -160px; }`,
    square: `
      html, body { width: 720px; height: 720px; }
      .scene {
        width: 720px; height: 720px;
        padding: ${sz ? `${sz.top}px ${sz.right}px ${sz.bottom}px ${sz.left}px` : "76px 84px 72px 84px"};
      }
      .main {
        width: 100%; flex: 1 1 auto; min-height: 0;
        display: flex; flex-direction: column; justify-content: center; align-items: flex-start;
        gap: 12px; padding: 10px 0;
      }
      .caption-zone { width: 100%; height: ${sz ? "96px" : "108px"}; flex: 0 0 auto; display: flex; align-items: flex-end; }
      .kicker { font-size: 20px; padding: 7px 12px; border-radius: 9px; letter-spacing: 0.06em; }
      .brand-name { font-size: 21px; }
      .counter { font-size: 20px; }
      .cap { border-radius: 13px; padding: 10px 16px; line-height: 1.2; border-left-width: 5px; }
      .blob-a { width: 520px; height: 520px; top: -220px; left: -180px; }
      .blob-b { width: 480px; height: 480px; bottom: -200px; right: -170px; }`,
  }[format.id];

  return `
      :root {
        --ground: ${palette.ground};
        --ground-end: ${groundEnd};
        --ground-alt: ${palette.groundAlt};
        --surface: ${palette.surface};
        --text: ${palette.text};
        --muted: ${palette.muted};
        --accent: ${palette.accent};
        --accent-ink: ${palette.accentInk};
        --caption-text: ${palette.captionText};
        --glow-a: ${glowA};
        --glow-b: ${glowB};
        --glow-transparent: ${rgba(palette.accent, 0)};
        --glow-b-transparent: ${rgba(dark ? "#38bdf8" : "#0ea5e9", 0)};
        --accent-soft: ${accentSoft};
        --font: "Inter", sans-serif;
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        overflow: hidden;
        background: var(--ground);
        color: var(--text);
        font-family: var(--font);
        -webkit-font-smoothing: antialiased;
      }
      #root {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: var(--ground);
      }
      .backdrop {
        position: absolute;
        inset: 0;
        z-index: 0;
        overflow: hidden;
        background:
          radial-gradient(120% 80% at 100% 0%, var(--ground-alt) 0%, var(--glow-transparent) 60%),
          linear-gradient(180deg, var(--ground) 0%, var(--ground-end) 100%);
      }
      .blob { position: absolute; border-radius: 50%; pointer-events: none; }
      .blob-a { background: radial-gradient(circle at 35% 35%, var(--glow-a) 0%, var(--glow-transparent) 66%); }
      .blob-b { background: radial-gradient(circle at 50% 50%, var(--glow-b) 0%, var(--glow-b-transparent) 68%); }
      ${formatCss}
      .scene {
        display: flex;
        flex-direction: column;
        color: var(--text);
      }
      .topbar {
        width: 100%;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex: 0 0 auto;
      }
      .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .brand-dot { width: 12px; height: 12px; border-radius: 50%; background: var(--accent); flex: 0 0 auto; }
      .brand-name {
        line-height: 1;
        font-weight: 700;
        letter-spacing: 0.01em;
        color: var(--text);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .counter { line-height: 1; font-weight: 700; color: var(--muted); letter-spacing: 0.06em; white-space: nowrap; flex: 0 0 auto; }
      .counter strong { color: var(--text); font-weight: 900; }
      .track {
        width: 100%;
        height: 4px;
        border-radius: 4px;
        background: var(--accent-soft);
        margin-top: 12px;
        overflow: hidden;
        flex: 0 0 auto;
      }
      .track-fill { width: 100%; height: 100%; border-radius: 4px; background: var(--accent); transform-origin: left center; }
      .kicker {
        display: inline-block;
        max-width: 100%;
        background: var(--accent);
        color: var(--accent-ink);
        line-height: 1.1;
        font-weight: 900;
        text-transform: uppercase;
        flex: 0 0 auto;
      }
      .headline {
        width: 100%;
        color: var(--text);
        font-weight: 900;
        letter-spacing: -0.035em;
        line-height: 1.03;
        overflow-wrap: break-word;
        flex: 0 0 auto;
      }
      .body {
        width: 100%;
        color: var(--muted);
        line-height: 1.3;
        font-weight: 400;
        overflow-wrap: break-word;
        flex: 0 0 auto;
      }
      .cap {
        width: 100%;
        background: var(--surface);
        color: var(--caption-text);
        border-left-style: solid;
        border-left-color: var(--accent);
        font-weight: 700;
        letter-spacing: -0.01em;
        overflow-wrap: break-word;
      }
      .caption-zone.is-chunked { display: block; position: relative; }
      .caption-stack { position: relative; width: 100%; height: 100%; }
      .cap.cap-chunk {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 100%;
        opacity: 0;
        visibility: hidden;
      }
      .main.has-visual {
        display: grid;
        grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
        gap: 22px;
        align-items: center;
      }
      .main.has-visual.visual-portrait {
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: stretch;
        gap: 16px;
      }
      .main.has-visual.visual-square {
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: stretch;
        gap: 12px;
      }
      .main.has-visual.visual-portrait .copy,
      .main.has-visual.visual-square .copy {
        gap: 10px;
      }
      .main.has-visual.visual-portrait .visual-metrics {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .main.has-visual.visual-portrait .visual-metrics.metrics-count-1,
      .main.has-visual.visual-portrait .visual-metrics.metrics-count-3 .metric-card:last-child {
        grid-column: 1 / -1;
      }
      .main.has-visual.visual-square .visual-metrics {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .main.has-visual.visual-square .visual-metrics.metrics-count-1 {
        grid-template-columns: 1fr;
      }
      .main.has-visual.visual-square .visual-metrics.metrics-count-3 {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .main.has-visual.visual-portrait .metric-card,
      .main.has-visual.visual-square .metric-card {
        padding: 10px 13px;
        border-radius: 13px;
        border-left-width: 4px;
      }
      .main.has-visual.visual-portrait .metric-value { font-size: 34px; }
      .main.has-visual.visual-portrait .metric-value.size-md { font-size: 28px; }
      .main.has-visual.visual-portrait .metric-value.size-sm { font-size: 24px; }
      .main.has-visual.visual-portrait .metric-label { font-size: 19px; line-height: 1.2; }
      .main.has-visual.visual-square .metric-value { font-size: 28px; }
      .main.has-visual.visual-square .metric-value.size-md { font-size: 24px; }
      .main.has-visual.visual-square .metric-value.size-sm { font-size: 20px; }
      .main.has-visual.visual-square .metric-label { font-size: 19px; line-height: 1.2; }
      .main.has-visual.visual-portrait .bars-card { padding: 12px 14px; gap: 8px; border-radius: 14px; }
      .main.has-visual.visual-portrait .bar-label,
      .main.has-visual.visual-portrait .bar-value { font-size: 19px; }
      .main.has-visual.visual-portrait .bar-track { height: 8px; }
      .main.has-visual.visual-square .bars-card { padding: 10px 12px; gap: 6px; border-radius: 13px; }
      .main.has-visual.visual-square .bar-label,
      .main.has-visual.visual-square .bar-value { font-size: 19px; }
      .main.has-visual.visual-square .bar-track { height: 7px; }
      .main.has-visual .copy {
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: flex-start;
        gap: 14px;
        min-width: 0;
        width: 100%;
      }
      .visual { min-width: 0; width: 100%; display: flex; flex-direction: column; gap: 10px; }
      .metric-card {
        background: var(--surface);
        border: 1px solid var(--accent-soft);
        border-left: 5px solid var(--accent);
        border-radius: 16px;
        padding: 11px 16px 12px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .metric-value { color: var(--accent); font-size: 46px; line-height: 1.04; font-weight: 900; letter-spacing: -0.03em; }
      .metric-value.size-md { font-size: 38px; }
      .metric-value.size-sm { font-size: 32px; }
      .metric-label { color: var(--muted); font-size: 20px; line-height: 1.25; font-weight: 600; }
      .bars-card {
        background: var(--surface);
        border: 1px solid var(--accent-soft);
        border-radius: 18px;
        padding: 14px 18px 15px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .terminal-card { background: #0b0f17; border: 1px solid var(--accent-soft); border-radius: 16px; overflow: hidden; }
      .terminal-head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #171d2a; color: #cbd5e1; font-size: 19px; line-height: 1; font-weight: 600; }
      .terminal-dot { width: 10px; height: 10px; border-radius: 50%; background: #475569; flex: 0 0 auto; }
      .terminal-body { padding: 12px 16px 14px; display: flex; flex-direction: column; gap: 6px; }
      .terminal-line { color: #cbd5e1; font-family: "JetBrains Mono", monospace; font-size: 20px; line-height: 1.35; font-weight: 400; overflow-wrap: anywhere; }
      .terminal-line.is-command { color: #ffffff; font-weight: 700; }
      .main.has-visual.visual-square .terminal-line { font-size: 19px; line-height: 1.25; }
      .bar-row { display: flex; flex-direction: column; gap: 4px; }
      .bar-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
      .bar-label { color: var(--muted); font-size: 20px; line-height: 1.25; font-weight: 600; overflow-wrap: anywhere; }
      .bar-value { color: var(--text); font-size: 20px; line-height: 1.25; font-weight: 800; white-space: nowrap; flex: 0 0 auto; }
      .bar-track { width: 100%; height: 10px; border-radius: 999px; background: var(--accent-soft); overflow: hidden; }
      .bar-fill { width: 100%; height: 100%; border-radius: 999px; background: var(--accent); transform-origin: left center; }
      .safe-zone-overlay { position: absolute; inset: 0; z-index: 50; pointer-events: none; }
      .safe-zone-frame {
        position: absolute;
        border: 2px dashed rgba(52, 211, 153, 0.9);
        box-shadow: inset 0 0 0 1px rgba(52, 211, 153, 0.25);
      }
      .safe-zone-block {
        position: absolute;
        background: rgba(251, 113, 133, 0.24);
        border: 1px solid rgba(251, 113, 133, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #ffe4e6;
        font-size: 14px;
        font-weight: 700;
        letter-spacing: 0.02em;
        text-align: center;
      }
      .safe-zone-crop {
        position: absolute;
        left: 0;
        right: 0;
        border-top: 2px dotted rgba(251, 191, 36, 0.9);
        border-bottom: 2px dotted rgba(251, 191, 36, 0.9);
      }
      html[data-density="1"] .main { gap: 10px; padding: 8px 0; }
      html[data-density="1"] .main.has-visual { gap: 16px; }
      html[data-density="1"] .main.has-visual.visual-portrait { gap: 12px; }
      html[data-density="1"] .main.has-visual.visual-square { gap: 8px; }
      html[data-density="1"] .metric-value { font-size: 38px; }
      html[data-density="1"] .metric-label, html[data-density="1"] .bar-label, html[data-density="1"] .bar-value { font-size: 20px; }
      html[data-density="1"] .main.has-visual.visual-portrait .metric-value { font-size: 28px; }
      html[data-density="1"] .main.has-visual.visual-square .metric-value { font-size: 24px; }
      html[data-density="1"] .main.has-visual.visual-portrait .metric-label,
      html[data-density="1"] .main.has-visual.visual-portrait .bar-label,
      html[data-density="1"] .main.has-visual.visual-portrait .bar-value { font-size: 19px; }
      html[data-density="1"] .main.has-visual.visual-square .metric-label,
      html[data-density="1"] .main.has-visual.visual-square .bar-label,
      html[data-density="1"] .main.has-visual.visual-square .bar-value { font-size: 19px; }
      html[data-density="1"] .kicker { font-size: 20px; padding: 7px 11px; }
      html[data-density="2"] .main { gap: 8px; padding: 6px 0; }
      html[data-density="2"] .kicker { font-size: 20px; padding: 6px 10px; }
      html[data-density="2"] .body { display: none; }
      audio.clip { display: none; }
  `;
}

function pickRootMotion(formatId) {
  if (formatId === "landscape") {
    return {
      aFrom: "{ x: -44, y: -22, scale: 1 }",
      aTo: "{ x: 72, y: 32, scale: 1.1, duration: TOTAL, ease: 'none' }",
      bFrom: "{ x: 42, y: 18, scale: 1.03 }",
      bTo: "{ x: -54, y: -26, scale: 0.97, duration: TOTAL, ease: 'none' }",
    };
  }
  return {
    aFrom: "{ x: -30, y: -16, scale: 1 }",
    aTo: "{ x: 48, y: 34, scale: 1.12, duration: TOTAL, ease: 'none' }",
    bFrom: "{ x: 26, y: 18, scale: 1.04 }",
    bTo: "{ x: -36, y: -22, scale: 0.96, duration: TOTAL, ease: 'none' }",
  };
}

function renderVisualHtml(visual, id) {
  if (!visual || !Array.isArray(visual.items) || !visual.items.length) return "";
  if (visual.type === "metrics") {
    const maxLen = Math.max(...visual.items.map((item) => String(item.value).length));
    const sizeClass = maxLen > 11 ? " size-sm" : maxLen > 8 ? " size-md" : "";
    const countClass = ` metrics-count-${Math.min(3, visual.items.length)}`;
    const cards = visual.items
      .map(
        (item) =>
          `<div class="metric-card"><span class="metric-value${sizeClass}">${escapeHtml(item.value)}</span><span class="metric-label">${escapeHtml(item.label)}</span></div>`,
      )
      .join("");
    return `<div class="visual visual-metrics${countClass} anim-visual">${cards}</div>`;
  }
  if (visual.type === "terminal") {
    const lines = visual.items
      .map(
        (item, index) =>
          `<div class="terminal-line${item.command ? " is-command" : ""}" id="${id}-line-${index + 1}">${escapeHtml(item.text)}</div>`,
      )
      .join("");
    const dots = '<span class="terminal-dot"></span>'.repeat(3);
    return `<div class="visual visual-terminal anim-visual"><div class="terminal-card"><div class="terminal-head">${dots}<span>${escapeHtml(visual.title)}</span></div><div class="terminal-body">${lines}</div></div></div>`;
  }
  if (visual.type === "bars") {
    const rows = visual.items
      .map((item, index) => {
        const pct = Math.max(3, Math.min(100, Number(item.pct) || 0));
        return `<div class="bar-row"><div class="bar-head"><span class="bar-label">${escapeHtml(item.label)}</span><span class="bar-value">${escapeHtml(item.display)}</span></div><div class="bar-track"><div class="bar-fill" id="${id}-bar-${index + 1}" style="width:${pct}%"></div></div></div>`;
      })
      .join("");
    return `<div class="visual visual-bars anim-visual"><div class="bars-card">${rows}</div></div>`;
  }
  return "";
}

function renderSafeZoneOverlay(preset, format) {
  if (!preset) return "";
  const sz = scaleSafeZone(preset, { width: format.width, height: format.height });
  const blocks = (preset.overlayZones || [])
    .map((zone) => {
      const top = Math.round(zone.top * format.height);
      const left = Math.round(zone.left * format.width);
      const width = Math.round(zone.width * format.width);
      const height = Math.round(zone.height * format.height);
      return `<div class="safe-zone-block" style="top:${top}px;left:${left}px;width:${width}px;height:${height}px;">${escapeHtml(zone.label)}</div>`;
    })
    .join("");
  const crop = preset.profileCrop4x5
    ? `<div class="safe-zone-crop" style="top:${Math.round(preset.profileCrop4x5.topRatio * format.height)}px;bottom:${Math.round(preset.profileCrop4x5.bottomRatio * format.height)}px;"></div>`
    : "";
  return `<div class="safe-zone-overlay" aria-hidden="true" data-layout-ignore>${blocks}${crop}<div class="safe-zone-frame" style="top:${sz.top}px;right:${sz.right}px;bottom:${sz.bottom}px;left:${sz.left}px;"></div></div>`;
}

function renderSceneTemplate(timelineScene, { brief, format, density, compositionId, totalScenes, brandName }) {
  const id = timelineScene.id;
  const visual =
    timelineScene.visual && Array.isArray(timelineScene.visual.items) && timelineScene.visual.items.length
      ? timelineScene.visual
      : null;
  const ty = typography(format.id, timelineScene, density, Boolean(visual));
  const es = brief.language === "en" ? "en" : "es";
  const parts = [];
  parts.push(`<template>`);
  parts.push(
    `  <div id="scene-${id}" data-composition-id="${id}" data-width="${format.width}" data-height="${format.height}" class="scene" data-role="${escapeHtml(timelineScene.role)}" lang="${es}" style="position:absolute;inset:0;">`,
  );
  parts.push(`    <div class="topbar">`);
  parts.push(
    `      <div class="brand"><span class="brand-dot"></span><span class="brand-name">${escapeHtml(brandName)}</span></div>`,
  );
  parts.push(
    `      <div class="counter"><strong>${String(timelineScene.number).padStart(2, "0")}</strong> / ${String(totalScenes).padStart(2, "0")}</div>`,
  );
  parts.push(`    </div>`);
  parts.push(`    <div class="track"><div class="track-fill" id="${id}-progress"></div></div>`);

  const hasKicker = Boolean(timelineScene.kicker && timelineScene.kicker.trim());
  const hasBody = Boolean(timelineScene.body && timelineScene.body.trim());
  const copyParts = [];
  if (hasKicker) {
    copyParts.push(`<div class="kicker anim-kicker">${escapeHtml(timelineScene.kicker)}</div>`);
  }
  copyParts.push(
    `<h1 class="headline anim-headline" style="font-size:${ty.headlineSize}px">${escapeHtml(timelineScene.headline)}</h1>`,
  );
  if (hasBody) {
    copyParts.push(
      `<p class="body anim-body" style="font-size:${ty.bodySize}px">${escapeHtml(timelineScene.body)}</p>`,
    );
  }
  if (visual) {
    const layoutClass =
      format.id === "portrait"
        ? " visual-portrait"
        : format.id === "square"
          ? " visual-square"
          : "";
    parts.push(`    <div class="main has-visual${layoutClass}">`);
    parts.push(`      <div class="copy">`);
    for (const line of copyParts) parts.push(`        ${line}`);
    parts.push(`      </div>`);
    parts.push(`      ${renderVisualHtml(visual, id)}`);
    parts.push(`    </div>`);
  } else {
    parts.push(`    <div class="main">`);
    for (const line of copyParts) parts.push(`      ${line}`);
    parts.push(`    </div>`);
  }

  const chunks = splitCaptionChunks(timelineScene.voice, format);
  const chunked = chunks.length > 1;
  if (!chunked) {
    parts.push(`    <div class="caption-zone">`);
    parts.push(
      `      <p class="cap anim-cap" style="font-size:${ty.capSize}px">${escapeHtml(chunks[0])}</p>`,
    );
    parts.push(`    </div>`);
  } else {
    parts.push(`    <div class="caption-zone is-chunked">`);
    parts.push(`      <div class="caption-stack">`);
    chunks.forEach((chunk, index) => {
      parts.push(
        `        <p class="cap cap-chunk" id="${id}-cap-${index + 1}" style="font-size:${ty.capSize}px">${escapeHtml(chunk)}</p>`,
      );
    });
    parts.push(`      </div>`);
    parts.push(`    </div>`);
  }
  parts.push(`  </div>`);

  const animLines = [];
  if (hasKicker) {
    animLines.push(
      `tl.fromTo("#scene-${id} .anim-kicker", { y: 14 }, { y: 0, duration: 0.36, ease: "power3.out" }, 0.02);`,
    );
  }
  animLines.push(
    `tl.fromTo("#scene-${id} .anim-headline", { y: 32 }, { y: 0, duration: 0.54, ease: "power3.out" }, 0.06);`,
  );
  if (hasBody) {
    animLines.push(
      `tl.fromTo("#scene-${id} .anim-body", { y: 22 }, { y: 0, duration: 0.44, ease: "power3.out" }, 0.16);`,
    );
  }
  if (visual) {
    animLines.push(
      `tl.fromTo("#scene-${id} .anim-visual", { y: 22 }, { y: 0, duration: 0.5, ease: "power3.out" }, 0.2);`,
    );
    if (visual.type === "terminal") {
      visual.items.forEach((_, index) => {
        animLines.push(
          `tl.fromTo("#${id}-line-${index + 1}", { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.24, ease: "power2.out" }, ${num(0.35 + index * 0.28)});`,
        );
      });
    }
    if (visual.type === "bars") {
      visual.items.forEach((_, index) => {
        animLines.push(
          `tl.fromTo("#${id}-bar-${index + 1}", { scaleX: 0 }, { scaleX: 1, duration: 0.65, ease: "power3.out" }, ${num(0.28 + index * 0.08)});`,
        );
      });
    }
  }
  if (!chunked) {
    animLines.push(
      `tl.fromTo("#scene-${id} .anim-cap", { y: 14 }, { y: 0, duration: 0.4, ease: "power3.out" }, 0.2);`,
    );
  } else {
    const weights = chunks.map((chunk) => wordCount(chunk) + 0.5);
    const totalWeight = weights.reduce((sum, value) => sum + value, 0);
    const duration = Math.max(1, Number(timelineScene.duration) || 1);
    const usable = Math.max(0.5, duration - 0.04);
    let cumulative = 0;
    chunks.forEach((_, index) => {
      const start = Number((0.02 + (usable * cumulative) / totalWeight).toFixed(3));
      cumulative += weights[index];
      const end = Number((0.02 + (usable * cumulative) / totalWeight).toFixed(3));
      const fadeDuration = Math.min(0.14, Math.max(0.06, (end - start) * 0.2));
      const fadeStart = Number(Math.max(start + fadeDuration + 0.01, end - fadeDuration).toFixed(3));
      const selector = `#${id}-cap-${index + 1}`;
      animLines.push(`tl.set("${selector}", { visibility: "hidden", opacity: 0, y: 10 }, 0);`);
      animLines.push(`tl.set("${selector}", { visibility: "visible", opacity: 0, y: 10 }, ${start});`);
      animLines.push(
        `tl.to("${selector}", { opacity: 1, y: 0, duration: ${Number(fadeDuration.toFixed(3))}, ease: "power1.out" }, ${start});`,
      );
      animLines.push(
        `tl.to("${selector}", { opacity: 0, duration: ${Number(fadeDuration.toFixed(3))}, ease: "power1.in" }, ${fadeStart});`,
      );
      animLines.push(`tl.set("${selector}", { opacity: 0, visibility: "hidden", y: 10 }, ${end});`);
    });
  }
  animLines.push(
    `tl.fromTo("#${id}-progress", { scaleX: 0 }, { scaleX: 1, duration: ${num(timelineScene.duration)}, ease: "none" }, 0);`,
  );

  parts.push(`  <script>`);
  parts.push(`    (function () {`);
  parts.push(`      const tl = gsap.timeline({ paused: true });`);
  for (const line of animLines) parts.push(`      ${line}`);
  parts.push(`      window.__timelines = window.__timelines || {};`);
  parts.push(`      window.__timelines["${id}"] = tl;`);
  parts.push(`      tl.seek(0);`);
  parts.push(`    })();`);
  parts.push(`  </script>`);
  parts.push(`</template>`);
  return parts.join("\n") + "\n";
}

/**
 * Pure builder for the whole HyperFrames project. Returns a map of relative file path -> content.
 * Audio files are referenced but not created here (see tts.js).
 */
export function buildCompositionFiles({
  brief,
  plan,
  timeline,
  palette,
  format,
  preset = null,
  state = {},
  projectId = "contextreel-video",
}) {
  const activePreset = preset || resolvePreset(brief.preset || format.presetId);
  const showSafeZones = Boolean(state.showSafeZones ?? brief.showSafeZones);
  const density = Math.max(0, Math.min(2, Number(state.density) || 0));
  const styleId = palette.styleId || "nocturno";
  const htmlLang = brief.language === "en" ? "en" : "es";
  const brandName = shortenText(brief.brand?.name || "ContextReel", format.brandMax);
  const total = num(timeline.totalDuration);
  const compositionId = "contextreel";
  const sceneTemplates = timeline.scenes.map((scene) =>
    renderSceneTemplate(scene, {
      brief,
      format,
      density,
      compositionId,
      totalScenes: timeline.scenes.length,
      brandName,
    }),
  );
  const hosts = timeline.scenes
    .map(
      (scene) =>
        `      <div id="host-${scene.id}" data-composition-id="${scene.id}" data-composition-src="compositions/${scene.id}.html" data-start="${num(scene.start)}" data-duration="${num(scene.duration)}" data-track-index="0" data-track-kind="graphics" data-width="${format.width}" data-height="${format.height}" style="position:absolute;inset:0;z-index:1"></div>`,
    )
    .join("\n");
  const audioClips = timeline.hasAudio
    ? timeline.scenes
        .filter((scene) => scene.hasAudio && scene.audioRelPath)
        .map(
          (scene) =>
            `      <audio id="vo-${scene.id}" class="clip" src="${escapeHtml(scene.audioRelPath)}" data-start="${num(scene.start)}" data-duration="${num(scene.audioDuration)}" data-track-index="1" data-volume="1"></audio>`,
        )
        .join("\n")
    : "";
  const safeZoneOverlay = showSafeZones && activePreset ? `      ${renderSafeZoneOverlay(activePreset, format)}\n` : "";
  const presetAttrs = activePreset
    ? ` data-preset="${escapeHtml(activePreset.id)}" data-preset-quarter="${escapeHtml(activePreset.quarter)}"`
    : "";
  const motion = pickRootMotion(format.id);
  const css = buildCss(palette, format, activePreset);
  const indexHtml = `<!doctype html>
<html lang="${htmlLang}" data-resolution="${format.id}" data-format="${format.id}" data-density="${density}"${presetAttrs}>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${format.width}, height=${format.height}" />
    <title>${escapeHtml(shortenText(brief.title, 80))}</title>
    <script src="assets/gsap.min.js"></script>
    <style>${css}</style>
  </head>
  <body>
    <div id="root" data-composition-id="${compositionId}" data-start="0" data-duration="${total}" data-width="${format.width}" data-height="${format.height}" data-fps="30">
      <div class="backdrop" aria-hidden="true" data-layout-ignore>
        <div class="blob blob-a"></div>
        <div class="blob blob-b"></div>
      </div>
${hosts}
${audioClips}
${safeZoneOverlay}    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      const TOTAL = ${total};
      tl.fromTo(".blob-a", ${motion.aFrom}, ${motion.aTo}, 0);
      tl.fromTo(".blob-b", ${motion.bFrom}, ${motion.bTo}, 0);
      window.__timelines["${compositionId}"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
`;
  const files = {
    "index.html": indexHtml,
    "hyperframes.json": JSON.stringify(
      {
        $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
        registry: "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
        paths: { blocks: "compositions", components: "compositions/components", assets: "assets" },
        media: { autoProxy: true },
      },
      null,
      2,
    ),
    "meta.json": JSON.stringify(
      {
        id: projectId,
        name: shortenText(brief.title, 60),
        style: styleId,
        format: format.id,
        ...(activePreset
          ? {
              preset: activePreset.id,
              presetQuarter: activePreset.quarter,
              specId: activePreset.specId,
              safeZoneOverlay: showSafeZones,
            }
          : {}),
        density,
      },
      null,
      2,
    ),
  };
  timeline.scenes.forEach((scene, index) => {
    files[`compositions/${scene.id}.html`] = sceneTemplates[index];
  });
  return files;
}

/** Write the composition to disk. Keeps assets/audio intact so visual revisions do not resynthesize voice. */
export function writeComposition(runtime, compositionDir, params) {
  const files = buildCompositionFiles(params);
  const compositionsDir = path.join(compositionDir, "compositions");
  const assetsDir = path.join(compositionDir, "assets");
  fs.mkdirSync(compositionDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.rmSync(compositionsDir, { recursive: true, force: true });
  fs.mkdirSync(compositionsDir, { recursive: true });
  for (const [relPath, content] of Object.entries(files)) {
    const target = path.join(compositionDir, ...relPath.split("/"));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
  }
  // Copy the locally bundled GSAP that ships inside HyperFrames, so rendering never needs a CDN.
  const gsapTarget = path.join(assetsDir, "gsap.min.js");
  if (!runtime.tools.gsapPath || !fs.existsSync(runtime.tools.gsapPath)) {
    throw new Error("No se encontró gsap.min.js dentro de HyperFrames; reinstala con `pnpm install`.");
  }
  fs.copyFileSync(runtime.tools.gsapPath, gsapTarget);
  return { files, compositionDir, compositionId: "contextreel" };
}
