import { CTA_STYLES, MOODS, MOTION_IDS, THEME_IDS, VIDEO_TYPE_IDS } from "./options.js";
import { applyPresetToFormat, resolvePreset, SOCIAL_PRESETS } from "./social-presets.js";

export const MAX_KEY_POINTS = 5;
const MAX_SCANNED_KEY_POINTS = 500;
/** Fast cuts and a synthesized soundtrack only make sense in short videos. */
const MAX_THEME_SECONDS = 180;

export const FORMATS = {
  portrait: {
    id: "portrait",
    label: "Vertical 9:16",
    width: 720,
    height: 1280,
    hdResolution: "portrait",
    headlineMax: 50,
    bodyMax: 96,
    kickerMax: 22,
    brandMax: 28,
    voiceMaxChars: 80,
    voiceMaxWords: 14,
    longVoiceMaxChars: 320,
    longVoiceMaxWords: 52,
    captionChunkWords: 8,
    captionChunkChars: 46,
    titleVoiceMax: 46,
  },
  landscape: {
    id: "landscape",
    label: "Horizontal 16:9",
    width: 1280,
    height: 720,
    hdResolution: "1080p",
    headlineMax: 64,
    bodyMax: 140,
    kickerMax: 34,
    brandMax: 34,
    voiceMaxChars: 110,
    voiceMaxWords: 18,
    longVoiceMaxChars: 340,
    longVoiceMaxWords: 56,
    captionChunkWords: 9,
    captionChunkChars: 60,
    titleVoiceMax: 58,
  },
  square: {
    id: "square",
    label: "Cuadrado 1:1",
    width: 720,
    height: 720,
    hdResolution: "1080p-square",
    headlineMax: 44,
    bodyMax: 88,
    kickerMax: 22,
    brandMax: 28,
    voiceMaxChars: 76,
    voiceMaxWords: 13,
    longVoiceMaxChars: 300,
    longVoiceMaxWords: 48,
    captionChunkWords: 7,
    captionChunkChars: 42,
    titleVoiceMax: 42,
  },
};

/** Own-property lookup: names such as "constructor" are not formats. */
export function findFormat(formatId) {
  return typeof formatId === "string" && Object.hasOwn(FORMATS, formatId) ? FORMATS[formatId] : null;
}

export const TONES = ["cercano", "energico", "didactico", "profesional"];
export const STYLES = ["auto", "nocturno", "papel", "menta", "coral", "impacto"];
/** `auto` lets the art director choose; `classic` keeps the engine and the `style` used before themes. */
export const THEME_OPTIONS = ["auto", ...THEME_IDS, "classic"];
export const TYPE_OPTIONS = ["auto", ...VIDEO_TYPE_IDS];
export const MOTION_OPTIONS = ["auto", ...MOTION_IDS];
export const MOOD_OPTIONS = ["auto", ...MOODS];
export const CTA_OPTIONS = ["auto", ...CTA_STYLES];
export const LANGUAGES = ["es", "en"];
export const RESOLUTIONS = ["720p", "1080p"];

export const DURATION_OPTIONS = [12, 15, 20, 25, 30, 45, 60, 90, 120, 140, 180];

export const DEMO_BRIEF = {
  title: "Videos con contexto, sin ir prompt a prompt",
  bigIdea: "Un brief completo se convierte en guion, voz, escenas y MP4 final.",
  audience: "creadores y equipos pequeños",
  goal: "producir videos cortos sin encadenar prompts",
  tone: "cercano",
  language: "es",
  keyPoints: [
    "Un brief, todo el contexto | Tema, audiencia, puntos clave y marca alimentan guion, voz y escenas.",
    "Audio primero, escenas sincronizadas | La duración real de la voz manda: nada de textos desfasados.",
    "Se revisa y se corrige solo | Cada pasada detecta excesos de duración o problemas de layout y los ajusta.",
    "MP4 listo para publicar | HyperFrames y FFmpeg renderizan en local, sin subir tu contenido a la nube.",
  ],
  context:
    "ContextReel es un creador de videos ligero: funciona en local, usa HyperFrames como motor de composición y FFmpeg para renderizar.",
  cta: "Crea tu primer video con ContextReel.",
  brand: {
    name: "ContextReel",
    handle: "@jrgil20",
  },
  format: "portrait",
  preset: null,
  extendedDuration: false,
  showSafeZones: false,
  duration: 20,
  style: "nocturno",
  voice: "auto",
  resolution: "720p",
  adjustment: "",
};

export const DEMO_BRIEF_DENSE = {
  ...DEMO_BRIEF,
  title: "Cinco claves para publicar video sin fricción",
  bigIdea: "Un flujo ligero convierte tus ideas en piezas listas para redes.",
  audience: "emprendedores que publican solos",
  goal: "publicar videos cortos cada semana sin equipo de producción",
  tone: "energico",
  style: "coral",
  duration: 15,
  keyPoints: [
    "Contexto antes que prompts | Escribe una vez tema, audiencia, intención y puntos clave.",
    "Voz primero | Genera la locución y deja que su duración real marque cada escena.",
    "Escenas que respiran | Textos breves, un titular claro y un cuerpo que no compite con la voz.",
    "Revisión automática | Si el video se pasa de duración o algo no cabe, el sistema lo corrige solo.",
    "Publica y mide | Descarga el MP4 vertical y compártelo sin exportar desde tres herramientas distintas.",
  ],
  cta: "Prueba ContextReel con tu próxima idea.",
  brand: { name: "ContextReel", handle: "@jrgil20" },
};

function cleanText(value, max = 2000) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

function singleLine(value, max = 300) {
  return cleanText(value, max).replace(/\s*\n+\s*/g, " ").trim();
}

function normalizeKeyPoints(value) {
  let list = [];
  if (Array.isArray(value)) list = value;
  else if (typeof value === "string") list = value.split(/\r?\n/);
  const cleaned = [];
  const seen = new Set();
  for (const item of list.slice(0, MAX_SCANNED_KEY_POINTS)) {
    const point = singleLine(item, 400);
    if (!point) continue;
    const key = point.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(point);
    if (cleaned.length >= MAX_KEY_POINTS) break;
  }
  return cleaned;
}

export function normalizeHexColor(value) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  const match = raw.match(/^#?([0-9a-fA-F]{6})$/);
  if (!match) return null;
  return `#${match[1].toLowerCase()}`;
}

/** Extra respellings for the local voice: { "Vaka": "Baca" }. */
function normalizePronunciation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = [];
  for (const [term, spoken] of Object.entries(value).slice(0, 40)) {
    const key = singleLine(term, 40);
    const text = singleLine(spoken, 80);
    if (key && text) entries.push([key, text]);
  }
  return entries.length ? Object.fromEntries(entries) : null;
}

export function normalizeBrief(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const language = LANGUAGES.includes(String(source.language || "").toLowerCase().slice(0, 2))
    ? String(source.language).toLowerCase().slice(0, 2)
    : "es";
  const es = language === "es";
  const resolvedPreset = resolvePreset(source.preset);
  const explicitFormat = findFormat(source.format) ? source.format : null;
  const format = resolvedPreset
    ? resolvedPreset.baseFormat
    : explicitFormat || "portrait";
  const extendedDuration = Boolean(source.extendedDuration);
  const showSafeZones = Boolean(source.showSafeZones);
  const tone = TONES.includes(source.tone) ? source.tone : "cercano";
  const style = STYLES.includes(source.style) ? source.style : "auto";
  const rawDuration = Number(source.duration);
  // Long lectures keep the classic engine unless a theme is requested.
  const long = rawDuration > MAX_THEME_SECONDS && style !== "impacto";
  const theme = THEME_OPTIONS.includes(source.theme) && !(source.theme === "auto" && long) ? source.theme : long ? "classic" : "auto";
  const mood = MOODS.includes(source.mood) ? source.mood : "auto";
  const videoType = VIDEO_TYPE_IDS.includes(source.videoType) ? source.videoType : "auto";
  const motionProfile = MOTION_IDS.includes(source.motionProfile) ? source.motionProfile : "auto";
  const ctaStyle = CTA_STYLES.includes(source.ctaStyle) ? source.ctaStyle : "auto";
  const duration = Number.isFinite(rawDuration)
    ? Math.min(theme === "classic" ? 420 : MAX_THEME_SECONDS, Math.max(8, Math.round(rawDuration)))
    : 20;
  const resolution = String(source.resolution || "720p").toLowerCase() === "1080p" ? "1080p" : "720p";
  const title = singleLine(source.title || source.topic, 140) ||
    (es ? "Tu idea, explicada en video" : "Your idea, explained in video");
  const bigIdea = singleLine(source.bigIdea || source.idea, 260) || title;
  const audience = singleLine(source.audience, 120) || (es ? "tu audiencia" : "your audience");
  const goal = singleLine(source.goal, 200);
  const keyPoints = normalizeKeyPoints(source.keyPoints ?? source.points);
  const context = cleanText(source.context || source.contextText || "", 6000);
  const cta = singleLine(source.cta, 180) ||
    (es ? "Guarda este video y compártelo." : "Save this video and share it.");
  const rawBrand = source.brand && typeof source.brand === "object" ? source.brand : {};
  const rawHandle = singleLine(rawBrand.handle, 40);
  const handle = rawHandle
    ? rawHandle.startsWith("@")
      ? rawHandle
      : `@${rawHandle.replace(/\s+/g, "")}`
    : "";
  const brandName =
    singleLine(rawBrand.name, 48) ||
    (handle ? handle.replace(/^@/, "").slice(0, 28) : "ContextReel");
  const customColors = Boolean(
    source.brand?.useCustomColors || rawBrand.useCustomColors,
  );
  const brand = {
    name: brandName,
    handle: handle.slice(0, 30),
    background: customColors ? normalizeHexColor(rawBrand.background) : null,
    accent: customColors ? normalizeHexColor(rawBrand.accent) : null,
  };
  let voice = singleLine(source.voice, 64) || "auto";
  if (!/^[A-Za-z0-9_-]+$/.test(voice)) voice = "auto";
  const adjustment = singleLine(source.adjustment, 400);
  const pronunciation = normalizePronunciation(source.pronunciation);
  const music = source.music !== false;

  return {
    title,
    bigIdea,
    audience,
    goal,
    tone,
    language,
    keyPoints,
    context,
    cta,
    format,
    preset: resolvedPreset ? resolvedPreset.id : null,
    extendedDuration,
    showSafeZones,
    duration,
    style,
    videoType,
    motionProfile,
    theme,
    mood,
    ctaStyle,
    voice,
    resolution,
    adjustment,
    brand,
    ...(music ? {} : { music }),
    ...(pronunciation ? { pronunciation } : {}),
  };
}

export function formatToSpec(formatId, presetId = null) {
  const preset = resolvePreset(presetId);
  const base = preset
    ? FORMATS[preset.baseFormat] || FORMATS.portrait
    : findFormat(formatId) || FORMATS.portrait;
  return preset ? applyPresetToFormat(base, preset) : base;
}

export { SOCIAL_PRESETS };
