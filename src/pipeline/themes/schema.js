import { contrastRatio, hexToRgb } from "../quality.js";
import { FONT_METRICS } from "../visual/layout.js";

export const TRANSITIONS = ["hard-cut", "slide", "morph", "fade-scale", "wipe"];
export const SUBTITLES = ["pill", "clean-shadow", "karaoke", "documentary-bar"];
export const MOODS = ["technical", "editorial", "hype", "minimal"];
export const TONES = ["base", "accent", "pop", "invert"];

const hex = (value) => /^#[0-9a-f]{6}$/i.test(value) || "un color #rrggbb";
const text = (value) => (typeof value === "string" && value.length > 0) || "un texto";
const flag = (value) => typeof value === "boolean" || "true o false";
const number = (min, max) => (value) => (Number.isFinite(value) && value >= min && value <= max) || `un número entre ${min} y ${max}`;
const oneOf = (...options) => (value) => options.includes(value) || `uno de: ${options.join(", ")}`;
const listOf = (options) => (value) => (Array.isArray(value) && value.length > 0 && value.every((item) => options.includes(item))) || `una lista con: ${options.join(", ")}`;
const font = (value) => Object.hasOwn(FONT_METRICS, value) || `una fuente incluida: ${Object.keys(FONT_METRICS).join(", ")}`;
const css = (value) => typeof value === "string" || "un valor CSS";

/**
 * @typedef {object} ThemeConfig  Every visual decision of a video. Scenes only read from here.
 * @property {string} id
 * @property {string} label
 * @property {Record<"technical"|"editorial"|"hype"|"minimal", number>} moods  Fit with each mood, 0 to 1.
 * @property {{bg:string,surface:string,textPrimary:string,textSecondary:string,accent:string,accentContrast:string,accentAlt:string,positive:string,negative:string}} palette
 * @property {{displayFont:string,bodyFont:string,monoFont:string,emphasisFont:string,defaultTilt:number,letterSpacing:number,uppercase:boolean,layout:"poster"|"block",align:"left"|"center",maxScale:number,emphasis:string}} typography
 * @property {{radius:number,borderWidth:number,borderColor:string,shadow:string,frame:string}} shape
 * @property {{springConfig:{stiffness:number,damping:number},transitionStyle:string,entrance:string,energy:number,depth:boolean,celebrate:boolean}} motion
 * @property {{backdrop:string,wave:string}} decor
 * @property {{default:string,allowed:string[]}} subtitleStyle
 * @property {{hook:string,cta:string,body:string[]}} tones  Which colour combination each scene uses.
 */
const SPEC = {
  id: (value) => /^[a-z][a-z-]+$/.test(value) || "un identificador en minúsculas",
  label: text,
  moods: Object.fromEntries(MOODS.map((mood) => [mood, number(0, 1)])),
  palette: { bg: hex, surface: hex, textPrimary: hex, textSecondary: hex, accent: hex, accentContrast: hex, accentAlt: hex, positive: hex, negative: hex },
  typography: {
    displayFont: font, bodyFont: font, monoFont: font, emphasisFont: font, defaultTilt: number(-8, 8), letterSpacing: number(-0.08, 0.2),
    uppercase: flag, layout: oneOf("poster", "block"), align: oneOf("left", "center"), maxScale: number(0.06, 0.6), emphasis: oneOf("signal", "plate", "color", "italic", "box"),
  },
  shape: { radius: number(0, 60), borderWidth: number(0, 8), borderColor: css, shadow: css, frame: oneOf("window", "plain", "ascii", "callout") },
  motion: {
    springConfig: { stiffness: number(20, 1200), damping: number(4, 120) }, transitionStyle: oneOf(...TRANSITIONS),
    entrance: oneOf("slam", "rise", "mask", "type", "fade-scale", "draw"), energy: number(0, 1), depth: flag, celebrate: flag,
  },
  decor: { backdrop: oneOf("none", "glow", "columns", "scanlines", "blueprint"), wave: oneOf("bars", "line", "blocks", "dots") },
  subtitleStyle: { default: oneOf(...SUBTITLES), allowed: listOf(SUBTITLES) },
  tones: { hook: oneOf(...TONES), cta: oneOf(...TONES), body: listOf(TONES) },
};

function validate(value, spec, where, problems) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return void problems.push(`${where}: falta el bloque`);
  for (const key of Object.keys(value)) if (!Object.hasOwn(spec, key)) problems.push(`${where}.${key}: no existe en ThemeConfig`);
  for (const [key, rule] of Object.entries(spec)) {
    if (typeof rule === "object") validate(value[key], rule, `${where}.${key}`, problems);
    else {
      const result = rule(value[key]);
      if (result !== true) problems.push(`${where}.${key}: debe ser ${result}`);
    }
  }
}

/** WCAG AA pairs that every palette has to meet: [text, background, minimum]. */
export function contrastProblems(palette) {
  const pairs = [
    ["textPrimary", "bg", 7], ["textPrimary", "surface", 7], ["textSecondary", "bg", 4.5], ["textSecondary", "surface", 4.5],
    ["accent", "bg", 4.5], ["accent", "surface", 4.5], ["accentContrast", "accent", 4.5], ["accentAlt", "bg", 3], ["positive", "surface", 4.5], ["negative", "surface", 4.5],
  ];
  return pairs
    .map(([fg, bg, min]) => ({ fg, bg, min, ratio: contrastRatio(palette[fg], palette[bg]) }))
    .filter((pair) => pair.ratio < pair.min)
    .map((pair) => `${pair.fg} sobre ${pair.bg}: ${pair.ratio.toFixed(2)} (mínimo ${pair.min})`);
}

const freeze = (value) => {
  if (value && typeof value === "object") Object.values(value).forEach(freeze);
  return Object.freeze(value);
};

/** Strict constructor: a missing, unknown or unreadable token stops the program at start-up. */
export function defineTheme(config) {
  const problems = [];
  validate(config, SPEC, config?.id || "tema", problems);
  if (!problems.length) {
    if (!config.subtitleStyle.allowed.includes(config.subtitleStyle.default)) problems.push("subtitleStyle.default no está en allowed");
    if (Object.values(config.palette).every(hexToRgb)) problems.push(...contrastProblems(config.palette));
  }
  if (problems.length) throw new Error(`Tema «${config?.id}» no válido:\n- ${problems.join("\n- ")}`);
  return freeze(config);
}
