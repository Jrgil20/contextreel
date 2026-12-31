import { findFormat, FORMATS } from "./brief.js";
import { sceneMinimum } from "./scenes/index.js";
import { resolvePreset, scaleSafeZone } from "./social-presets.js";

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Color and WCAG contrast helpers
// ---------------------------------------------------------------------------

export function hexToRgb(hex) {
  const raw = String(hex || "").trim().replace(/^#/, "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }) {
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex({
    r: ca.r + (cb.r - ca.r) * k,
    g: ca.g + (cb.g - ca.g) * k,
    b: ca.b + (cb.b - ca.b) * k,
  });
}

export function relativeLuminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

function minContrast(color, backgrounds) {
  return Math.min(...backgrounds.map((bg) => contrastRatio(color, bg)));
}

/** Adjust a foreground color toward black/white until it reaches `min` contrast on every background. */
export function adjustForContrast(color, backgrounds, min = 4.5) {
  const bgs = backgrounds.filter(Boolean);
  if (!hexToRgb(color) || !bgs.length) return color;
  if (minContrast(color, bgs) >= min - 1e-6) return color;
  // Medium backgrounds (a grey, an orange) read better with black well before they look light.
  const target = minContrast("#000000", bgs) >= minContrast("#ffffff", bgs) ? "#000000" : "#ffffff";
  let lo = 0;
  let hi = 1;
  let best = target;
  for (let i = 0; i < 28; i += 1) {
    const mid = (lo + hi) / 2;
    const candidate = mixHex(color, target, mid);
    if (minContrast(candidate, bgs) >= min - 1e-6) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

function bestTextOn(background, candidates = ["#0b1020", "#ffffff"]) {
  let best = candidates[0];
  let bestRatio = 0;
  for (const candidate of candidates) {
    const ratio = contrastRatio(candidate, background);
    if (ratio > bestRatio) {
      best = candidate;
      bestRatio = ratio;
    }
  }
  return { color: best, ratio: bestRatio };
}

// ---------------------------------------------------------------------------
// Visual styles and accessible palette
// ---------------------------------------------------------------------------

export const STYLE_PRESETS = {
  nocturno: {
    label: "Nocturno",
    ground: "#0b1020",
    groundAlt: "#141c38",
    surface: "#080d1e",
    text: "#f8fafc",
    muted: "#cbd5e1",
    accent: "#8b6cff",
  },
  papel: {
    label: "Papel",
    ground: "#f6f0e4",
    groundAlt: "#efe4cf",
    surface: "#fffdf8",
    text: "#1b1712",
    muted: "#3f3a33",
    accent: "#b23a1a",
  },
  menta: {
    label: "Menta",
    ground: "#05211d",
    groundAlt: "#0b332d",
    surface: "#031512",
    text: "#f0fdfa",
    muted: "#b8e6dd",
    accent: "#34d399",
  },
  coral: {
    label: "Coral",
    ground: "#1d0b23",
    groundAlt: "#31143a",
    surface: "#120616",
    text: "#fff7ed",
    muted: "#f2d5c4",
    accent: "#ff8a6b",
  },
  impacto: {
    label: "Impacto",
    ground: "#0b0a09",
    groundAlt: "#191613",
    surface: "#0b0a09",
    text: "#f6f0e6",
    muted: "#cfc6b8",
    accent: "#ff5a1f",
  },
};

export function styleForBrief(brief) {
  if (brief.style && brief.style !== "auto" && Object.hasOwn(STYLE_PRESETS, brief.style)) return brief.style;
  if (brief.tone === "energico") return "coral";
  if (brief.tone === "didactico") return "menta";
  if (brief.tone === "profesional") return "papel";
  return "nocturno";
}

function rawPaletteForBrief(brief) {
  const styleId = styleForBrief(brief);
  const preset = STYLE_PRESETS[styleId] || STYLE_PRESETS.nocturno;
  const customBg = brief.brand?.background || null;
  const customAccent = brief.brand?.accent || null;
  if (!customBg && !customAccent) {
    return { raw: { ...preset }, styleId, label: preset.label, baseGround: preset.ground };
  }
  const ground = customBg || preset.ground;
  const accent = customAccent || preset.accent;
  const lightGround = relativeLuminance(ground) > 0.4;
  const baseTokens = lightGround
    ? { text: "#1b1712", muted: "#3f3a33" }
    : { text: "#f8fafc", muted: "#cbd5e1" };
  const groundAlt = lightGround ? mixHex(ground, "#ffffff", 0.35) : mixHex(ground, accent, 0.16);
  const surface = lightGround ? mixHex(ground, "#ffffff", 0.72) : mixHex(ground, "#000000", 0.42);
  return {
    raw: { ground, groundAlt, surface, text: baseTokens.text, muted: baseTokens.muted, accent },
    styleId: "marca",
    label: "Marca",
    baseGround: ground,
  };
}

/**
 * Build a WCAG-safe palette. `adjustments` lists only real changes made to contrast.
 * `highContrast` ignores the brand and forces a black/white + high-visibility accent palette.
 */
export function computePalette(brief, { highContrast = false, rawPalette = null } = {}) {
  const source = rawPalette || rawPaletteForBrief(brief);
  const raw = source.raw;
  if (highContrast) {
    const dark = relativeLuminance(raw.ground) <= 0.4;
    const hcRaw = dark
      ? { ground: "#000000", groundAlt: "#000000", surface: "#000000", text: "#ffffff", muted: "#ffffff", accent: "#ffe066" }
      : { ground: "#ffffff", groundAlt: "#ffffff", surface: "#ffffff", text: "#000000", muted: "#000000", accent: "#0033a0" };
    const ink = bestTextOn(hcRaw.accent);
    const norm = {
      ...hcRaw,
      accentInk: ink.color,
      captionText: bestTextOn(hcRaw.surface, [hcRaw.text, "#000000", "#ffffff"]).color,
      adjustments: [],
      dark,
      styleId: "alto-contraste",
      label: "Alto contraste",
    };
    return norm;
  }
  const grounds = [raw.ground, raw.groundAlt];
  const adjustments = [];
  const text = adjustForContrast(raw.text, grounds, 7);
  if (text !== raw.text) {
    adjustments.push({
      field: "text",
      detail: `Se ajustó el texto principal (${raw.text} → ${text}) para mantener contraste AAA sobre el fondo.`,
    });
  }
  const muted = adjustForContrast(raw.muted, grounds, 4.5);
  if (muted !== raw.muted) {
    adjustments.push({
      field: "muted",
      detail: `Se ajustó el texto secundario (${raw.muted} → ${muted}) para mantener contraste AA sobre el fondo.`,
    });
  }
  let accent = adjustForContrast(raw.accent, [raw.ground, raw.groundAlt, raw.surface], 3);
  const ink = bestTextOn(accent, ["#0b1020", "#ffffff", text]);
  let accentInk = ink.color;
  if (ink.ratio < 4.5) {
    const target = relativeLuminance(accent) < 0.4 ? "#ffffff" : "#0b1020";
    accent = adjustForContrast(accent, [target], 4.6);
    accentInk = target;
  }
  if (accent !== raw.accent) {
    adjustments.push({
      field: "accent",
      detail: `Se ajustó el color de acento (${raw.accent} → ${accent}) para cumplir contraste AA sobre el fondo.`,
    });
  }
  let captionText = bestTextOn(raw.surface, [text, "#ffffff", "#000000"]).color;
  if (contrastRatio(captionText, raw.surface) < 7) {
    captionText = adjustForContrast(captionText, [raw.surface], 7);
  }
  if (captionText !== text) {
    // Not an issue: light themes intentionally use dark caption text on a light plate.
  }
  return {
    styleId: source.styleId,
    label: source.label,
    ground: raw.ground,
    groundAlt: raw.groundAlt,
    surface: raw.surface,
    text,
    muted,
    accent,
    accentInk,
    captionText,
    adjustments,
    dark: relativeLuminance(raw.ground) <= 0.4,
  };
}

// ---------------------------------------------------------------------------
// Plan metrics, evaluation and deterministic auto-revision
// ---------------------------------------------------------------------------

export function estimateSpeechSeconds(text, language = "es", speed = 1) {
  const words = wordCount(text);
  const wps = language === "en" ? 2.85 : 2.75;
  return words / (wps * Math.max(0.5, speed));
}

export function scenePad(scene) {
  if (scene.role === "cta") return 0.6;
  if (scene.role === "hook") return 0.48;
  return 0.42;
}

export function allowedDuration(targetDuration) {
  return Number(targetDuration) * 1.2 + 0.8;
}

/** Shortest time a scene stays on screen, whatever its voice line lasts. */
export const MIN_SCENE_DURATION = 2.7;

/** True for briefs and plans drawn by the theme engine; the rest use the classic one. */
export function usesThemes(source) {
  return Boolean(source?.theme) && source.theme !== "classic";
}

// The theme engine cuts on the beat of its soundtrack (120 BPM), with almost no silence.
const BEAT_SECONDS = 0.5;
const MIN_BEAT_SCENE = 1.5;
export const IMPACTO_VOICE_LEAD = 0.1;

export function minSceneSeconds(source) {
  return usesThemes(source) ? MIN_BEAT_SCENE : MIN_SCENE_DURATION;
}

/** Time a scene stays on screen for a given amount of speech. `source` is its brief or plan. */
export function sceneSeconds(scene, speech, source) {
  if (!usesThemes(source)) return Math.max(MIN_SCENE_DURATION, speech + scenePad(scene));
  const tail = { cta: 1.4, hook: 0.7 }[scene.role] ?? 0.12;
  return Math.ceil((Math.max(MIN_BEAT_SCENE, sceneMinimum(scene.visual?.type), IMPACTO_VOICE_LEAD + speech + tail) - 0.02) / BEAT_SECONDS) * BEAT_SECONDS;
}

function presetHardMax(brief, format) {
  return resolvePreset(brief.preset || format?.presetId)?.durationRange?.hardMax ?? Infinity;
}

/** Longest plan allowed: the brief's own margin, never beyond what the social network accepts. */
export function maxPlanDuration(brief, format) {
  return Math.min(allowedDuration(brief.duration), presetHardMax(brief, format));
}

/** Same limit once the real voice is measured, with a small rounding margin. */
function maxTimelineDuration(brief, format) {
  return round2(Math.min(allowedDuration(brief.duration) + 0.25, presetHardMax(brief, format)));
}

/** `speechScale` corrects the estimate with the pace measured on real audio. */
export function estimatePlanDuration(plan, { language = plan.language || "es", speechScale = 1 } = {}) {
  return (plan.scenes || []).reduce(
    (sum, scene) =>
      sum + sceneSeconds(scene, estimateSpeechSeconds(scene.voice, language, 1) * speechScale, plan),
    0,
  );
}

export function reindexPlan(plan, language = plan.language || "es") {
  const es = language !== "en";
  let pointNumber = 0;
  plan.scenes.forEach((scene, index) => {
    scene.id = `s${index + 1}`;
    if (scene.role === "point") {
      pointNumber += 1;
      scene.pointIndex = pointNumber;
      scene.kicker = `${es ? "Punto" : "Point"} ${String(pointNumber).padStart(2, "0")}`;
    }
  });
  return plan;
}

/**
 * Estimate whether a scene's copy, visual panel and caption fit cleanly inside a preset's safe zone.
 * Pure heuristic used in plan evaluation and the visual auto-revision loop without spawning a browser.
 */
export function checkSafeZoneFit(scene, format, preset, density = 0) {
  if (!preset) return { fits: true, estimatedHeight: 0, usableHeight: Infinity, suggestedDensity: density };
  const sz = scaleSafeZone(preset, { width: format.width, height: format.height });
  const d = Math.max(0, Math.min(2, Number(density) || 0));
  const topChrome = 44;
  const captionHeight = format.id === "portrait" ? 128 : 96;
  const availableMainHeight = Math.max(80, sz.usableHeight - topChrome - captionHeight);
  const usableWidth = sz.usableWidth;
  const hlScale = [1, 0.88, 0.8][d];
  const headline = String(scene?.headline || "");
  const body = String(scene?.body || "");
  const hasVisual = Boolean(scene?.visual && Array.isArray(scene.visual.items) && scene.visual.items.length);

  const baseHeadlinePx =
    format.id === "landscape"
      ? (hasVisual ? 62 : 72)
      : format.id === "square"
        ? (hasVisual ? 40 : 48)
        : (hasVisual ? 49 : 58);
  const hlPx = Math.max(30, baseHeadlinePx * hlScale);
  const charsPerLineHl = Math.max(10, Math.floor((usableWidth * (format.id === "landscape" && hasVisual ? 0.52 : 1)) / (hlPx * 0.58)));
  const hlLines = Math.max(1, Math.ceil(headline.length / charsPerLineHl));
  const hlHeight = hlLines * hlPx * 1.06;

  const kickerHeight = scene?.kicker ? 40 : 0;
  const bodyPx = d >= 2 ? 0 : format.id === "square" ? 20 : format.id === "portrait" ? 27 : 23;
  const charsPerLineBody = Math.max(16, Math.floor((usableWidth * (format.id === "landscape" && hasVisual ? 0.52 : 1)) / Math.max(11, bodyPx * 0.52)));
  const bodyLines = body && d < 2 ? Math.ceil(body.length / charsPerLineBody) : 0;
  const bodyHeight = bodyLines * bodyPx * 1.32;

  let visualHeight = 0;
  if (hasVisual && format.id !== "landscape") {
    const count = scene.visual.items.length;
    if (scene.visual.type === "metrics") {
      const rows = format.id === "square" && count >= 3 ? 1 : Math.ceil(count / 2);
      visualHeight = rows * (format.id === "square" ? 76 : 92) + Math.max(0, rows - 1) * 10 + 16;
    } else if (scene.visual.type === "bars") {
      visualHeight = count * (format.id === "square" ? 36 : 44) + 28 + 16;
    } else if (scene.visual.type === "terminal") {
      visualHeight = count * (format.id === "square" ? 28 : 36) + 60 + 16;
    }
  }
  const gaps = (kickerHeight ? 12 : 0) + (bodyHeight ? 12 : 0) + (visualHeight ? 16 : 0);
  const estimatedHeight = Math.round(kickerHeight + hlHeight + bodyHeight + visualHeight + gaps);
  const fits = estimatedHeight <= availableMainHeight;
  return {
    fits,
    estimatedHeight,
    availableMainHeight,
    usableWidth,
    usableHeight: sz.usableHeight,
    suggestedDensity: fits ? d : Math.min(2, d + 1),
  };
}

export function evaluatePlan(plan, brief, format = findFormat(brief.format) || FORMATS.portrait, options = {}) {
  const preset = options.preset || resolvePreset(brief.preset || format.presetId);
  const fmt = format;
  const density = Math.max(0, Math.min(2, Number(options.density) || 0));
  const issues = [];
  const longform = plan.mode === "longform";
  const maxVoiceChars = longform ? fmt.longVoiceMaxChars : fmt.voiceMaxChars;
  const maxVoiceWords = longform ? fmt.longVoiceMaxWords : fmt.voiceMaxWords;
  const metrics = {
    estimatedDuration: round2(estimatePlanDuration(plan, { language: brief.language })),
    targetDuration: brief.duration,
    allowedDuration: round2(allowedDuration(brief.duration)),
    sceneCount: plan.scenes.length,
    wordCount: 0,
    longform,
    preset: preset ? preset.id : null,
    presetQuarter: preset ? preset.quarter : null,
  };
  for (const scene of plan.scenes) {
    metrics.wordCount += wordCount(scene.voice);
    const push = (code, field, value, limit, message) =>
      issues.push({
        code,
        severity: "error",
        sceneId: scene.id,
        field,
        message,
        data: { value, limit },
      });
    if (!scene.headline || !String(scene.headline).trim()) {
      push("HEADLINE_MISSING", "headline", "", fmt.headlineMax, `La escena ${scene.id} no tiene titular.`);
    } else if (scene.headline.length > fmt.headlineMax) {
      push(
        "HEADLINE_TOO_LONG",
        "headline",
        scene.headline.length,
        fmt.headlineMax,
        `El titular de ${scene.id} tiene ${scene.headline.length} caracteres (máximo ${fmt.headlineMax}).`,
      );
    }
    if (scene.body && scene.body.length > fmt.bodyMax) {
      push(
        "BODY_TOO_LONG",
        "body",
        scene.body.length,
        fmt.bodyMax,
        `El cuerpo de ${scene.id} tiene ${scene.body.length} caracteres (máximo ${fmt.bodyMax}).`,
      );
    }
    if (scene.kicker && scene.kicker.length > fmt.kickerMax) {
      push(
        "KICKER_TOO_LONG",
        "kicker",
        scene.kicker.length,
        fmt.kickerMax,
        `La etiqueta de ${scene.id} tiene ${scene.kicker.length} caracteres (máximo ${fmt.kickerMax}).`,
      );
    }
    if (!scene.voice || !String(scene.voice).trim()) {
      push("VOICE_MISSING", "voice", "", maxVoiceChars, `La escena ${scene.id} no tiene locución.`);
    } else if (scene.voice.length > maxVoiceChars || wordCount(scene.voice) > maxVoiceWords) {
      const limitKind = longform ? "el máximo de locución por escena" : "el subtítulo de una sola pieza";
      issues.push({
        code: "VOICE_TOO_LONG",
        severity: "error",
        sceneId: scene.id,
        field: "voice",
        message: `La locución de ${scene.id} (${wordCount(scene.voice)} palabras, ${scene.voice.length} caracteres) supera ${limitKind}: máximo ${maxVoiceWords} palabras / ${maxVoiceChars} caracteres.`,
        data: { value: scene.voice.length, limit: maxVoiceChars, limitChars: maxVoiceChars, limitWords: maxVoiceWords, longform },
      });
    }
    // The theme engine computes the exact size of its text inside the margins, so this estimate does not apply.
    if (preset && !usesThemes(plan)) {
      const fit = checkSafeZoneFit(scene, fmt, preset, density);
      if (!fit.fits) {
        issues.push({
          code: "SAFE_ZONE_OVERFLOW",
          severity: "warning",
          section: "layout",
          sceneId: scene.id,
          field: "safeZone",
          message: `El contenido de ${scene.id} (~${fit.estimatedHeight}px) excede el alto útil de la safe zone de ${preset.label} (${fit.availableMainHeight}px).`,
          data: fit,
        });
      }
    }
  }
  if (metrics.estimatedDuration > metrics.allowedDuration + 0.005) {
    issues.push({
      code: "DURATION_OVER_TARGET",
      severity: "error",
      sceneId: null,
      field: "duration",
      message: `La duración estimada (${metrics.estimatedDuration.toFixed(1)} s) supera el límite de ${metrics.allowedDuration.toFixed(1)} s para un objetivo de ${brief.duration} s.`,
      data: { estimated: metrics.estimatedDuration, allowed: metrics.allowedDuration, target: brief.duration },
    });
  }
  if (preset && preset.durationRange) {
    const dr = preset.durationRange;
    const checkDur = Math.max(Number(brief.duration) || 0, metrics.estimatedDuration);
    if (checkDur > dr.hardMax) {
      issues.push({
        code: "PRESET_DURATION_OVER_HARD_MAX",
        severity: "error",
        sceneId: null,
        field: "duration",
        message: `La duración (${checkDur.toFixed(1)} s) supera el límite máximo permitido por ${preset.label} (${dr.hardMax} s).`,
        data: { duration: checkDur, hardMax: dr.hardMax, preset: preset.id },
      });
    } else if (dr.standardMax && checkDur > dr.standardMax) {
      const requiresOptIn = !brief.extendedDuration && dr.allowExtended;
      issues.push({
        code: "PRESET_DURATION_OVER_STANDARD",
        severity: requiresOptIn ? "warning" : "info",
        sceneId: null,
        field: "duration",
        message: requiresOptIn
          ? `${preset.label}: ${checkDur.toFixed(1)} s supera el límite estándar (${dr.standardMax} s). ${dr.extendedNote || "Activa modo extendido si tu cuenta lo permite."}`
          : `${preset.label}: usando modo extendido (${checkDur.toFixed(1)} s > ${dr.standardMax} s estándar).`,
        data: { duration: checkDur, standardMax: dr.standardMax, preset: preset.id, extended: Boolean(brief.extendedDuration) },
      });
    } else if (dr.recommendedMax && checkDur > dr.recommendedMax) {
      issues.push({
        code: "PRESET_DURATION_OVER_RECOMMENDED",
        severity: "warning",
        sceneId: null,
        field: "duration",
        message: `${preset.label}: ${checkDur.toFixed(1)} s supera el máximo recomendado (${dr.recommendedMax} s).`,
        data: { duration: checkDur, recommendedMax: dr.recommendedMax, preset: preset.id },
      });
    }
  }
  const hasErrors = issues.some((issue) => issue.severity === "error");
  return { passed: !hasErrors, issues, metrics };
}

function compressLongestVoice(plan, language, changeSink) {
  const candidates = plan.scenes
    .filter((scene) => wordCount(scene.voice) > 5)
    .sort((a, b) => wordCount(b.voice) - wordCount(a.voice));
  if (!candidates.length) return false;
  const scene = candidates[0];
  const before = scene.voice;
  const currentWords = wordCount(before);
  const targetWords = Math.max(5, Math.floor(currentWords * 0.72));
  scene.voice = truncateWords(before, targetWords);
  if (scene.voice === before) return false;
  if (scene.connector && !scene.voice.startsWith(scene.connector)) scene.connector = undefined;
  changeSink.push({
    code: "VOICE_SHORTENED",
    action: "shorten_voice",
    target: scene.id,
    detail: `Se acortó la locución de ${scene.id} de ${currentWords} a ${wordCount(scene.voice)} palabras para acercarla a la duración objetivo.`,
  });
  return true;
}

/**
 * Apply deterministic fixes for the issues found in a plan pass.
 * `options.durationLimit` overrides the estimated-duration ceiling (used after actual TTS timing).
 */
export function revisePlan(planInput, brief, issues, format = findFormat(brief.format) || FORMATS.portrait, options = {}) {
  const fmt = format;
  const plan = structuredClone(planInput);
  const changes = [];
  const language = brief.language || plan.language || "es";

  // 1. Per-field text limits.
  for (const issue of issues) {
    const scene = plan.scenes.find((item) => item.id === issue.sceneId);
    if (!scene) continue;
    if (issue.code === "HEADLINE_TOO_LONG") {
      const before = scene.headline;
      scene.headline = shortenText(before, fmt.headlineMax);
      if (scene.headline !== before) {
        changes.push({
          code: "HEADLINE_TRIMMED",
          action: "shorten_headline",
          target: scene.id,
          detail: `Titular de ${scene.id} recortado de ${before.length} a ${scene.headline.length} caracteres.`,
        });
      }
    } else if (issue.code === "BODY_TOO_LONG") {
      const before = scene.body;
      scene.body = shortenText(before, fmt.bodyMax);
      if (scene.body !== before) {
        changes.push({
          code: "BODY_TRIMMED",
          action: "shorten_body",
          target: scene.id,
          detail: `Texto de apoyo de ${scene.id} recortado de ${before.length} a ${scene.body.length} caracteres.`,
        });
      }
    } else if (issue.code === "KICKER_TOO_LONG") {
      const before = scene.kicker;
      scene.kicker = shortenText(before, fmt.kickerMax);
      if (scene.kicker !== before) {
        changes.push({
          code: "KICKER_TRIMMED",
          action: "shorten_kicker",
          target: scene.id,
          detail: `Etiqueta de ${scene.id} recortada de ${before.length} a ${scene.kicker.length} caracteres.`,
        });
      }
    } else if (issue.code === "VOICE_TOO_LONG") {
      const before = scene.voice;
      const limitWords = issue.data?.limitWords ?? fmt.voiceMaxWords;
      const limitChars = issue.data?.limitChars ?? fmt.voiceMaxChars;
      const next = truncateWords(before, limitWords);
      scene.voice = trimToCharLimit(next, limitChars);
      if (scene.voice !== before) {
        changes.push({
          code: "VOICE_TRIMMED",
          action: "shorten_voice",
          target: scene.id,
          detail: `Locución de ${scene.id} recortada de ${wordCount(before)} a ${wordCount(scene.voice)} palabras para respetar el límite de la escena.`,
        });
      }
    } else if (issue.code === "HEADLINE_MISSING" || issue.code === "VOICE_MISSING") {
      // Nothing sensible to invent here; the LLM validator and composer guarantee these fields.
    }
  }

  // 2. Duration compression (only when the plan exceeds the ceiling).
  const limit =
    Number.isFinite(options.durationLimit) ? options.durationLimit : maxPlanDuration(brief, fmt);
  const estimate = () => estimatePlanDuration(plan, { language, speechScale: options.speechScale });
  const hasDurationIssue = issues.some((issue) => issue.code === "DURATION_OVER_TARGET");
  const wantsCompression = options.forceDuration || hasDurationIssue || estimate() > limit;

  if (wantsCompression) {
    // 2a. Remove spoken connectors ("Primero,", "Segundo,"...).
    if (estimate() > limit) {
      for (const scene of plan.scenes) {
        if (estimate() <= limit) break;
        if (scene.role !== "point" || !scene.connector) continue;
        const connector = scene.connector;
        const prefix = new RegExp(`^${connector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`, "i");
        if (prefix.test(scene.voice)) {
          const before = scene.voice;
          scene.voice = scene.voice.replace(prefix, "").trim();
          scene.connector = undefined;
          changes.push({
            code: "CONNECTOR_REMOVED",
            action: "remove_connector",
            target: scene.id,
            detail: `Se quitó el conector «${connector}» de ${scene.id} para acortar la locución (${wordCount(before)} → ${wordCount(scene.voice)} palabras).`,
          });
        }
      }
    }

    // 2b. Drop point scenes from the end (keeping at least one point + hook + CTA).
    while (estimate() > limit) {
      const pointScenes = plan.scenes.filter((scene) => scene.role === "point");
      if (pointScenes.length <= 1) break;
      const dropped = pointScenes[pointScenes.length - 1];
      const totalPoints = pointScenes.length;
      plan.scenes = plan.scenes.filter((scene) => scene !== dropped);
      reindexPlan(plan, language);
      changes.push({
        code: "POINT_DROPPED",
        action: "drop_point",
        target: dropped.id,
        detail: `Se omitió el punto «${shortenText(dropped.headline, 46)}» (${totalPoints} de ${totalPoints}) para respetar la duración objetivo; quedan ${totalPoints - 1} puntos.`,
      });
    }

    // 2c. Last resort: compress the longest remaining voice line.
    // Every step removes words, so this ends when the plan fits or nothing is left to shorten.
    while (estimate() > limit) {
      if (!compressLongestVoice(plan, language, changes)) break;
    }
  }

  return { plan, changes, changed: changes.length > 0 };
}

// ---------------------------------------------------------------------------
// Actual timing evaluation (after TTS)
// ---------------------------------------------------------------------------

export function evaluateTiming(timeline, brief, format = findFormat(brief.format) || FORMATS.portrait) {
  const issues = [];
  const allowed = maxTimelineDuration(brief, format);
  const metrics = {
    totalDuration: round2(timeline.totalDuration),
    targetDuration: brief.duration,
    allowedDuration: round2(allowed),
    sceneDurations: timeline.scenes.map((scene) => ({
      id: scene.id,
      audioDuration: round2(scene.audioDuration),
      duration: round2(scene.duration),
    })),
    voiceWordCount: brief._voiceWords ?? undefined,
  };
  if (timeline.totalDuration > allowed + 0.005) {
    issues.push({
      code: "DURATION_OVER_TARGET",
      severity: "error",
      sceneId: null,
      field: "duration",
      message: `La voz real lleva el video a ${timeline.totalDuration.toFixed(1)} s; el límite para ${brief.duration} s es ${allowed.toFixed(1)} s. Se recortará el guion y se regenerará la voz.`,
      data: { estimated: round2(timeline.totalDuration), allowed: round2(allowed), target: brief.duration },
    });
  }
  return { passed: issues.length === 0, issues, metrics };
}

// ---------------------------------------------------------------------------
// HyperFrames check normalization and visual auto-repair planning
// ---------------------------------------------------------------------------

export const CHECK_SECTIONS = ["lint", "runtime", "layout", "motion", "contrast", "craft", "audio", "intra_video_diversity", "theme_coherence"];

// Names HyperFrames uses in its margin warnings; it checks every vertical video against all three.
const SAFE_AREA_LABELS = { tiktok: "TikTok", "instagram-reels": "Instagram Reels", "youtube-shorts": "YouTube Shorts" };

export function normalizeCheckReport(report, preset = null) {
  const otherPlatform = (finding) =>
    Boolean(preset) &&
    finding.code === "outside_safe_zone" &&
    !String(finding.message || "").includes(SAFE_AREA_LABELS[preset.id] || "\0");
  const findings = [];
  const sections = {};
  const counts = { errors: 0, warnings: 0, infos: 0 };
  for (const section of CHECK_SECTIONS) {
    const data = report?.[section];
    if (!data) continue;
    sections[section] = {
      ok: data.ok !== false,
      errorCount: Number(data.errorCount || 0),
      warningCount: Number(data.warningCount || 0),
      infoCount: Number(data.infoCount || 0),
    };
    for (const finding of data.findings || []) {
      if (otherPlatform(finding)) continue;
      const severity = finding.severity || "warning";
      if (severity === "error") counts.errors += 1;
      else if (severity === "info") counts.infos += 1;
      else counts.warnings += 1;
      findings.push({
        section,
        severity,
        code: finding.code || "unknown",
        message: finding.message || "",
        selector: finding.selector || "",
        time: typeof finding.time === "number" ? finding.time : null,
        fixHint: finding.fixHint || "",
      });
    }
  }
  // Prefer errors first, then warnings, capped for readable iteration logs.
  findings.sort((a, b) => (a.severity === "error" ? 0 : 1) - (b.severity === "error" ? 0 : 1));
  const accepted = Boolean(report?.ok) && counts.errors === 0;
  return {
    ok: Boolean(report?.ok),
    accepted,
    errors: counts.errors,
    warnings: counts.warnings,
    infos: counts.infos,
    counts,
    sections,
    findings: findings.slice(0, 30),
    totalFindings: findings.length,
  };
}

export function extractSceneId(selector) {
  const match = String(selector || "").match(/#(?:host-|scene-)?(s\d+)\b/);
  return match ? match[1] : null;
}

function readingTimeNeeded(finding, scene) {
  const message = String(finding.message || "").slice(0, 2000);
  const match = message.match(/on screen\s+([\d.]+)\s*s[\s\S]*?under (?:its|the)\s+([\d.]+)\s*s/i);
  if (match) {
    const onScreen = Number(match[1]);
    const floor = Number(match[2]);
    if (Number.isFinite(onScreen) && Number.isFinite(floor) && onScreen > 0.05) {
      // For chunked captions a scene-level extension is split proportionally across chunks,
      // so the extra seconds needed scale with sceneDuration / chunkDisplayTime.
      const sceneDuration = Number(scene?.duration) || onScreen;
      const factor = Math.max(1, sceneDuration / onScreen);
      const needed = (floor - onScreen + 0.12) * factor + 0.05;
      return Math.max(0.2, Math.min(6, needed));
    }
  }
  return 0.6;
}

/**
 * Add silent breathing room at the end of scenes flagged as `line_unread`, shifting later scenes
 * and retiming the whole timeline. Voice/audio clips stay untouched (their start times are
 * recomputed from the timeline by the composition builder). When the boosts do not fit in
 * `maxTotal`, all of them shrink in the same proportion.
 */
export function retimeWithReadingBoosts(timelineInput, boosts, maxTotal = Infinity) {
  const timeline = structuredClone(timelineInput);
  const applied = [];
  const requested = timeline.scenes.reduce((sum, scene) => sum + round2(boosts[scene.id] || 0), 0);
  const available = Math.max(0, round2(maxTotal - timeline.totalDuration));
  const scale = round2(requested) > available ? available / requested : 1;
  for (const scene of timeline.scenes) {
    const wanted = round2(boosts[scene.id] || 0);
    // Round down when shrinking so the total never goes over the limit by a few hundredths.
    const extra = scale < 1 ? Math.floor(wanted * scale * 100) / 100 : wanted;
    if (!extra) continue;
    scene.duration = round2(scene.duration + extra);
    applied.push({ sceneId: scene.id, extraSeconds: round2(extra) });
  }
  let cursor = 0;
  for (const scene of timeline.scenes) {
    scene.start = round2(cursor);
    scene.end = round2(scene.start + scene.duration);
    cursor = scene.end;
  }
  timeline.totalDuration = round2(cursor);
  return { timeline, applied };
}

/**
 * Decide which automatic fixes to apply after a visual check pass.
 * Never changes `voice` (audio is already synthesized): it only adjusts reading time, visual copy,
 * layout density and palette. Returns the updated state, plan, timeline and the changes log.
 */
export function planVisualRepairs(
  visualEval,
  state,
  { plan, timeline, brief, format = findFormat(brief.format) || FORMATS.portrait },
) {
  const nextState = { density: 0, forceHighContrast: false, trimPass: 0, ...state };
  const workingPlan = structuredClone(plan);
  let workingTimeline = timeline ? structuredClone(timeline) : null;
  const changes = [];
  // The theme engine fits its text exactly and cuts on the beat: stretching a scene or trimming a headline
  // would break the sync, so only contrast errors are repaired. Its themes are already computed with
  // enough contrast: a warning is a word caught half faded in, not a reason to repaint the brand.
  const findings = (visualEval.findings || []).filter(
    (finding) => !usesThemes(brief) || (finding.section === "contrast" && finding.severity === "error"),
  );
  // Text outside a platform margin is a placement problem: shortening it would not move it.
  const contrastIssues = findings.filter((finding) => finding.section === "contrast");
  const fitIssues = findings.filter(
    (finding) =>
      (finding.section === "layout" && finding.code !== "outside_safe_zone") ||
      finding.section === "motion" ||
      finding.code === "SAFE_ZONE_OVERFLOW",
  );
  const unreadIssues = findings.filter(
    (finding) => finding.section === "craft" && finding.code === "line_unread" && finding.severity !== "info",
  );

  if (contrastIssues.length && !nextState.forceHighContrast) {
    nextState.forceHighContrast = true;
    changes.push({
      code: "CONTRAST_BOOST",
      action: "high_contrast_palette",
      detail: `Se activó la paleta de alto contraste para corregir ${contrastIssues.length} hallazgo(s) de contraste WCAG.`,
    });
  }

  if (unreadIssues.length && workingTimeline) {
    const boosts = {};
    for (const finding of unreadIssues) {
      const sceneId = extractSceneId(finding.selector);
      if (!sceneId) continue;
      const scene = workingTimeline.scenes.find((item) => item.id === sceneId);
      if (!scene) continue;
      const needed = readingTimeNeeded(finding, scene);
      boosts[sceneId] = Math.max(boosts[sceneId] || 0, needed);
    }
    if (Object.keys(boosts).length) {
      const { timeline: retimed, applied } = retimeWithReadingBoosts(
        workingTimeline,
        boosts,
        maxTimelineDuration(brief, format),
      );
      workingTimeline = retimed;
      const totalExtra = applied.reduce((sum, item) => sum + item.extraSeconds, 0);
      const detailParts = applied.map((item) => `${item.sceneId} +${item.extraSeconds.toFixed(2)} s`);
      if (applied.length) changes.push({
        code: "READING_TIME_ADDED",
        action: "extend_scene_reading_time",
        detail: `Se amplió la permanencia de ${applied.length} escena(s) (${detailParts.join(", ")}) para que el texto se pueda leer con calma; duración total +${totalExtra.toFixed(2)} s.`,
      });
    }
  }

  if (fitIssues.length) {
    const affected = new Set(
      fitIssues.map((finding) => extractSceneId(finding.selector)).filter(Boolean),
    );
    const targets = affected.size
      ? workingPlan.scenes.filter((scene) => affected.has(scene.id))
      : workingPlan.scenes;
    if (nextState.density < 2) {
      nextState.density += 1;
      const factor = nextState.density === 1 ? 0.86 : 0.8;
      let trimmed = 0;
      for (const scene of targets) {
        const nextHeadline = shortenText(scene.headline, Math.max(18, Math.floor(scene.headline.length * factor)));
        const nextBody = scene.body
          ? shortenText(scene.body, Math.max(24, Math.floor(scene.body.length * factor)))
          : scene.body;
        if (nextHeadline !== scene.headline || nextBody !== scene.body) trimmed += 1;
        scene.headline = nextHeadline;
        scene.body = nextBody;
      }
      changes.push({
        code: "LAYOUT_DENSIFY",
        action: "reduce_density",
        detail: `Se redujo la densidad tipográfica (nivel ${nextState.density}/2)${trimmed ? ` y se acortó el texto visual de ${trimmed} escena(s)` : ""} para resolver ${fitIssues.length} hallazgo(s) de composición.`,
      });
    } else if (nextState.trimPass < 2) {
      nextState.trimPass += 1;
      let trimmed = 0;
      for (const scene of targets) {
        const nextHeadline = shortenText(scene.headline, Math.max(14, Math.floor(scene.headline.length * 0.8)));
        const nextBody = scene.body ? shortenText(scene.body, Math.max(20, Math.floor(scene.body.length * 0.8))) : scene.body;
        if (nextHeadline !== scene.headline || nextBody !== scene.body) trimmed += 1;
        scene.headline = nextHeadline;
        scene.body = nextBody;
      }
      if (trimmed > 0) {
        changes.push({
          code: "COPY_SHORTENED",
          action: "shorten_visual_copy",
          detail: `Se acortó adicionalmente el texto visual de ${trimmed} escena(s) tras mantener los hallazgos de composición.`,
        });
      }
    }
  }

  return { state: nextState, plan: workingPlan, timeline: workingTimeline, changes };
}
