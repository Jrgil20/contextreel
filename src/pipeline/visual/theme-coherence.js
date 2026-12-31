import { contrastRatio, hexToRgb } from "../color.js";
import { SCENES } from "../scenes/index.js";
import { checkCaptions } from "./caption-check.js";
import { allows, VIDEO_TYPES } from "./video-types.js";

const LITERAL = /#[0-9a-f]{3,8}\b(?![\w-])|\b(?:rgba?|hsla?|oklch|color)\(\s*[\d.]/gi;
const NAMED = /["'`:]\s*(?:white|black|red|green|blue|yellow|orange|purple|pink|gr[ae]y|cyan|magenta|lime|navy|teal|gold|silver)\s*["'`;}]/gi;
const FONT = /(?:font-?family|\.font)\s*[:=]\s*["'`]?\s*([^;"'`}]+)/gi;

const flat = (value, out = []) => {
  if (typeof value === "string") out.push(value.toLowerCase());
  else if (value && typeof value === "object") Object.values(value).forEach((item) => flat(item, out));
  return out;
};

/** Colours and fonts written by hand in drawing code. Comments and selectors are not colours. */
export function hardcodedTokens(code) {
  const source = String(code).replace(/\/\*[\s\S]*?\*\/|(?:^|\s)\/\/\s.*$/gm, "");
  return [...new Set([...source.matchAll(LITERAL), ...source.matchAll(NAMED), ...source.matchAll(FONT)].map((match) => match[0].trim()))];
}

/** Readable pairs of every colour combination of a resolved theme. */
export function toneProblems(theme) {
  const pairs = [["fg", "bg"], ["fg", "surface"], ["muted", "bg"], ["muted", "surface"], ["hot", "bg"], ["hotInk", "hot"], ["popInk", "pop"], ["plateInk", "plate"], ["markInk", "mark"], ["positive", "surface"], ["negative", "surface"]];
  const problems = [];
  for (const name of ["base", "accent", "pop", "invert"]) {
    const tone = theme.tones[name];
    for (const [fg, bg] of pairs) {
      const ratio = contrastRatio(tone[fg], tone[bg]);
      if (ratio < 4.5 - 1e-6) problems.push(`${name}: ${fg} sobre ${bg} tiene ${ratio.toFixed(2)}:1`);
    }
  }
  return problems;
}

const COLOR_KEYS = new Set(["bg", "surface", "fg", "muted", "hot", "hotInk", "pop", "popInk", "soft", "line", "positive", "negative", "plate", "plateInk", "mark", "markInk", "color", "background", "fill", "stroke"]);

/**
 * `theme_coherence`: nothing on screen may use a colour or a font from outside the active theme,
 * and every text colour of that theme has to stay readable on its background.
 */
export function checkThemeCoherence({ theme, board, css, code }) {
  const findings = [];
  const push = (code_, message, fixHint) => findings.push({ severity: "error", code: code_, message, fixHint });
  for (const token of hardcodedTokens(code)) push("hardcoded_token", `Una escena usa «${token}» en lugar de un token de ThemeConfig.`, "Usa scene.tone, kit.T o las clases f-display, f-body y f-mono.");
  const allowed = new Set(flat(theme));
  const fonts = new Set(Object.entries(theme.typography).filter(([key]) => key.endsWith("Font")).map(([, font]) => `cr-${font}`));
  for (const [literal] of css.matchAll(/#[0-9a-f]{6}\b/gi)) if (!allowed.has(literal.toLowerCase())) push("foreign_color", `La hoja de estilos usa ${literal}, que no es del tema ${theme.id}.`, "Toma el color de theme.palette.");
  for (const [, family] of css.matchAll(/font-family:\s*"?([^;"}]+)/gi)) if (!fonts.has(family)) push("foreign_font", `La hoja de estilos usa la fuente ${family}, que no es del tema ${theme.id}.`, "Toma la fuente de theme.typography.");
  const visit = (value, where) => {
    if (!value || typeof value !== "object") return;
    for (const [key, item] of Object.entries(value)) {
      if (COLOR_KEYS.has(key) && typeof item === "string" && (hexToRgb(item) || /^(rgb|hsl)/i.test(item))) {
        if (!allowed.has(item.toLowerCase())) push("foreign_color", `La escena ${where} usa ${item}, que no es del tema ${theme.id}.`, "Toma el color de ctx.tone o ctx.tones.");
      } else visit(item, where);
    }
  };
  for (const scene of board.scenes) visit(scene, scene.id);
  for (const problem of toneProblems(theme)) push("theme_contrast", `Contraste WCAG AA insuficiente en ${theme.id}, ${problem}.`, "Corrige la paleta del tema.");
  return report(findings);
}

/** `intra_video_diversity`: enough different archetypes and never the same one twice in a row. */
export function checkDiversity({ scenes, totalDuration }) {
  const findings = [];
  const types = scenes.map((scene) => scene.type);
  const distinct = new Set(types).size;
  types.forEach((type, i) => {
    const shape = (id) => SCENES[id]?.composition;
    if (i && type !== types[i - 1] && shape(type) && shape(type) === shape(types[i - 1])) findings.push({ severity: "error", code: "consecutive_composition", message: `Las escenas ${scenes[i - 1].id} y ${scenes[i].id} reparten la pantalla igual (${shape(type)}).`, selector: `#scene-${scenes[i].id}`, time: scenes[i].start });
    if (i && type === types[i - 1]) findings.push({ severity: "error", code: "consecutive_archetype", message: `Las escenas ${scenes[i - 1].id} y ${scenes[i].id} usan el mismo arquetipo (${type}).`, selector: `#scene-${scenes[i].id}`, time: scenes[i].start });
  });
  if (totalDuration > 15 && distinct < 4) {
    // With fewer than four scenes there is nothing to vary: the script has to grow, so it only warns.
    const short = types.length < 4;
    findings.push({ severity: short ? "warning" : "error", code: "few_archetypes", message: `El video dura ${totalDuration.toFixed(1)} s y usa ${distinct} arquetipo(s); el mínimo es 4.${short ? " El guion solo tiene " + types.length + " escenas." : ""}`, fixHint: short ? "Añade puntos al brief o escenas al guion." : "" });
  }
  return { ...report(findings), distinct, types };
}

/** Every scene belongs to the type of the video, unless the author drew it by hand. */
export function checkStructure({ scenes, videoType }) {
  if (!VIDEO_TYPES[videoType]) return [];
  return scenes
    .filter((scene) => !scene.byHand && !allows(videoType, { type: scene.type, variant: scene.variant }))
    .map((scene) => ({ severity: "error", code: "foreign_scene", message: `La escena ${scene.id} (${scene.type}) no pertenece al tipo de video ${videoType}.`, selector: `#scene-${scene.id}`, time: scene.start }));
}

function report(findings) {
  const count = (severity) => findings.filter((item) => item.severity === severity).length;
  return { ok: count("error") === 0, errorCount: count("error"), warningCount: count("warning"), infoCount: 0, findings };
}

/** Add the controls of the themes to the report of HyperFrames, with the same shape as its own seven. */
export function withThemeControls(checkReport, { theme, board, css, code }) {
  const variety = checkDiversity({ scenes: board.scenes, totalDuration: board.total });
  const diversity = { ...variety, ...report([...variety.findings, ...checkStructure(board)]) };
  const captions = report(checkCaptions(board));
  const coherence = checkThemeCoherence({ theme, board, css, code });
  return { ...checkReport, ok: Boolean(checkReport?.ok) && diversity.ok && coherence.ok && captions.ok, subtitle_integrity: captions, intra_video_diversity: diversity, theme_coherence: coherence };
}
