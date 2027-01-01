import { adjustForContrast, computePalette, contrastRatio, hexToRgb, mixHex } from "../quality.js";
import blueprint from "./blueprint-tech.js";
import brutalist from "./brutalist-signal.js";
import kinetic from "./kinetic-minimal.js";
import linear from "./linear-dark.js";
import swiss from "./swiss-editorial.js";
import terminal from "./terminal-noir.js";

export { MOODS } from "../options.js";
export { defineTheme, SUBTITLES, TONES, TRANSITIONS } from "./schema.js";

export const THEMES = Object.freeze(Object.fromEntries([brutalist, linear, swiss, terminal, kinetic, blueprint].map((theme) => [theme.id, theme])));

export function findTheme(id) {
  return typeof id === "string" && Object.hasOwn(THEMES, id) ? THEMES[id] : null;
}

function distance(a, b) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b);
}

/** Panels move towards the text colour, unless that would leave the text without contrast. */
function panelOver(bg, fg, amount) {
  const near = mixHex(bg, fg, amount);
  return contrastRatio(near, fg) >= 4.6 ? near : mixHex(bg, contrastRatio("#000000", fg) > contrastRatio("#ffffff", fg) ? "#000000" : "#ffffff", 0.12);
}

/** Palette with the colours of the brand, corrected until every pair is readable. */
function brandPalette(theme, brief, highContrast) {
  const { palette } = theme;
  const brand = brief?.brand || {};
  if (!highContrast && !brand.background && !brand.accent) return { palette, adjustments: [] };
  const bg = brand.background || palette.bg;
  const surface = brand.background ? panelOver(bg, contrastRatio("#ffffff", bg) > contrastRatio("#000000", bg) ? "#ffffff" : "#000000", 0.07) : palette.surface;
  const safe = computePalette(brief, {
    highContrast,
    rawPalette: { styleId: theme.id, label: theme.label, raw: { ground: bg, groundAlt: surface, surface, text: palette.textPrimary, muted: palette.textSecondary, accent: brand.accent || palette.accent } },
  });
  const plane = highContrast ? safe.ground : surface;
  const accent = adjustForContrast(safe.accent, [safe.ground, plane], 4.5);
  const ink = [safe.ground, "#000000", "#ffffff"].reduce((a, b) => (contrastRatio(b, accent) > contrastRatio(a, accent) ? b : a));
  const readable = (color) => adjustForContrast(color, [safe.ground, plane], 4.5);
  // The second colour has to be told apart from the brand's own colours.
  const alt = [palette.accentAlt, "#d7ff3e", "#7df9ff", "#ffd23e"].find((color) => distance(color, accent) > 150 && contrastRatio(color, safe.ground) >= 3) || safe.text;
  return {
    adjustments: safe.adjustments,
    palette: {
      bg: safe.ground, surface: plane, textPrimary: safe.text, textSecondary: readable(safe.muted), accent, accentContrast: ink,
      accentAlt: alt, positive: readable(palette.positive), negative: readable(palette.negative),
    },
  };
}

/** Mix a colour with the text colour until it can be read on every background. */
function towards(color, fg, backgrounds) {
  for (let t = 0; t < 1; t += 0.05) {
    const mixed = mixHex(color, fg, t);
    if (backgrounds.every((bg) => contrastRatio(mixed, bg) >= 4.5)) return mixed;
  }
  return fg;
}

/** Colour combinations derived from the palette. Text always sits on a contrasting colour. */
function buildTones(theme, palette) {
  const ink = (bg) => [palette.bg, palette.textPrimary, palette.accentContrast, "#000000", "#ffffff"].find((color) => contrastRatio(color, bg) >= 7) || (contrastRatio("#000000", bg) >= contrastRatio("#ffffff", bg) ? "#000000" : "#ffffff");
  const flat = (name, bg, fg, hot, hotInk) => {
    const surface = panelOver(bg, fg, 0.1);
    const on = (color) => towards(color, fg, [bg, surface]);
    const pop = contrastRatio(palette.accentAlt, bg) >= 3 && palette.accentAlt !== bg ? palette.accentAlt : hot;
    return { name, bg, surface, fg, muted: on(mixHex(fg, bg, 0.25)), hot, hotInk, pop, popInk: ink(pop), soft: mixHex(bg, fg, 0.14), line: theme.shape.borderWidth >= 3 ? fg : mixHex(bg, fg, 0.35), positive: on(palette.positive), negative: on(palette.negative) };
  };
  const base = {
    ...flat("base", palette.bg, palette.textPrimary, palette.accent, palette.accentContrast),
    surface: palette.surface, muted: palette.textSecondary, line: theme.shape.borderWidth ? theme.shape.borderColor : mixHex(palette.bg, palette.textPrimary, 0.2), positive: palette.positive, negative: palette.negative,
  };
  const onAccent = ink(palette.accent);
  const onAlt = ink(palette.accentAlt);
  const inverted = adjustForContrast(palette.accent, [palette.textPrimary, mixHex(palette.textPrimary, palette.bg, 0.1)], 4.5);
  const tones = {
    base,
    accent: flat("accent", palette.accent, onAccent, onAccent, palette.accent),
    pop: flat("pop", palette.accentAlt, onAlt, onAlt, palette.accentAlt),
    invert: flat("invert", palette.textPrimary, palette.bg, theme.typography.emphasis === "signal" ? palette.bg : inverted, theme.typography.emphasis === "signal" ? palette.textPrimary : ink(inverted)),
  };
  for (const tone of Object.values(tones)) {
    // Caption plate: the opposite end of the palette, so it stands out on this background.
    const [light, dark] = [palette.textPrimary, palette.bg];
    tone.plate = contrastRatio(light, tone.bg) >= contrastRatio(dark, tone.bg) ? light : dark;
    tone.plateInk = tone.plate === light ? dark : light;
    tone.mark = contrastRatio(palette.accentAlt, tone.plate) >= 3 ? palette.accentAlt : palette.accent;
    tone.markInk = ink(tone.mark);
  }
  return tones;
}

/** The theme a video really uses: brand colours applied and every colour combination computed. */
export function resolveTheme(id, { brief = null, highContrast = false } = {}) {
  const theme = findTheme(id);
  if (!theme) throw new Error(`Tema desconocido: ${id}. Disponibles: ${Object.keys(THEMES).join(", ")}.`);
  const { palette, adjustments } = brandPalette(theme, brief, highContrast);
  return { ...theme, palette, tones: { ...theme.tones, ...buildTones(theme, palette) }, adjustments };
}
