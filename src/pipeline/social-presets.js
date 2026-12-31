/**
 * Social media presets with real UI safe zones, duration limits and quarterly verification metadata.
 * Pure, zero-dependency module so it can be unit tested and shared across pipeline, CLI and web studio.
 */

export const CURRENT_SPEC_QUARTER = "2026-Q4";

/** Return the calendar quarter tag ("YYYY-QN") for a given date. */
export function getQuarterForDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return CURRENT_SPEC_QUARTER;
  const year = d.getUTCFullYear();
  const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
  return `${year}-Q${quarter}`;
}

/** Parse a "YYYY-QN" quarter tag into sortable components. */
export function parseQuarter(tag) {
  const match = String(tag || "").trim().match(/^(\d{4})-Q([1-4])$/i);
  if (!match) return null;
  const year = Number(match[1]);
  const quarter = Number(match[2]);
  return { year, quarter, index: year * 4 + (quarter - 1) };
}

/**
 * Compare a preset's quarterly tag against a reference date (defaults to system clock).
 * Flags presets whose quarter is older than the current quarter as pending quarterly review.
 */
export function checkPresetFreshness(preset, referenceDate = new Date()) {
  const currentQuarter = getQuarterForDate(referenceDate);
  const currentParsed = parseQuarter(currentQuarter);
  const presetQuarter = preset?.quarter || "";
  const presetParsed = parseQuarter(presetQuarter);

  if (!presetParsed || !currentParsed) {
    return {
      quarter: presetQuarter || "desconocido",
      currentQuarter,
      isCurrent: false,
      stale: true,
      quartersBehind: null,
      status: "needs_review",
      label: `Sin vigencia trimestral válida (${presetQuarter || "vacío"} vs ${currentQuarter})`,
    };
  }

  const diff = currentParsed.index - presetParsed.index;
  const stale = diff > 0;
  return {
    quarter: presetQuarter,
    currentQuarter,
    isCurrent: !stale,
    stale,
    quartersBehind: Math.max(0, diff),
    status: stale ? "needs_review" : "current",
    label: stale
      ? `Pendiente de revisión trimestral (${presetQuarter} vs ${currentQuarter})`
      : `Vigente (${presetQuarter})`,
  };
}

/**
 * Convert proportional safeZone ratios ({ top, right, bottom, left }) to integer pixel margins
 * for any target dimensions (e.g. 720p base or 1080p output).
 */
export function scaleSafeZone(preset, dims = null) {
  const width = Number(dims?.width) || preset.width;
  const height = Number(dims?.height) || preset.height;
  const sz = preset.safeZone || { top: 0.08, right: 0.08, bottom: 0.12, left: 0.08 };
  const top = Math.round(height * sz.top);
  const right = Math.round(width * sz.right);
  const bottom = Math.round(height * sz.bottom);
  const left = Math.round(width * sz.left);
  return {
    top,
    right,
    bottom,
    left,
    width,
    height,
    usableWidth: Math.max(120, width - left - right),
    usableHeight: Math.max(120, height - top - bottom),
  };
}

/** Helper to attach precomputed 720p and 1080p safe zone pixel metrics to a preset definition. */
function definePreset(raw) {
  const hdScale = raw.baseFormat === "landscape" ? 1.5 : 1.5;
  const baseDims = { width: raw.width, height: raw.height };
  const hdDims = {
    width: Math.round(raw.width * hdScale),
    height: Math.round(raw.height * hdScale),
  };
  return {
    ...raw,
    safeZonePx: {
      "720p": scaleSafeZone(raw, baseDims),
      "1080p": scaleSafeZone(raw, hdDims),
    },
  };
}

export const SOCIAL_PRESETS = {
  "x-feed-landscape": definePreset({
    id: "x-feed-landscape",
    label: "X (Twitter) · Feed 16:9",
    shortLabel: "X 16:9",
    platform: "x",
    priority: true,
    baseFormat: "landscape",
    aspectRatio: "16:9",
    width: 1280,
    height: 720,
    hdResolution: "1080p",
    quarter: CURRENT_SPEC_QUARTER,
    specId: "x-feed-landscape@2026-Q4",
    lastVerified: "2026-12-24",
    autoplayMuted: true,
    hookWindowSeconds: [0, 2],
    notes:
      "Prioritario para X. Reserva la barra inferior del reproductor (progreso, volumen/mute y pantalla completa abajo a la derecha). Optimizado para autoplay en silencio desde el segundo 0–2. Límite estándar gratuito: 140 s.",
    safeZone: {
      top: 0.08,
      right: 0.07,
      bottom: 0.16,
      left: 0.07,
    },
    durationRange: {
      min: 8,
      recommendedMax: 120,
      standardMax: 140,
      hardMax: 420,
      allowExtended: true,
      extendedNote: "Cuentas gratuitas en X permiten hasta 140 s; duraciones mayores requieren modo extendido (X Premium).",
    },
    limits: {
      headlineMax: 60,
      bodyMax: 132,
      kickerMax: 32,
      captionChunkWords: 9,
      captionChunkChars: 58,
    },
    overlayZones: [
      { id: "x-top", label: "Header X", top: 0, left: 0, width: 1, height: 0.07, kind: "chrome" },
      { id: "x-controls", label: "Barra progreso · Mute / FS", top: 0.85, left: 0, width: 1, height: 0.15, kind: "controls" },
      { id: "x-mute-fs", label: "Mute · Pantalla completa", top: 0.84, left: 0.78, width: 0.22, height: 0.16, kind: "buttons" },
    ],
  }),

  "x-feed-square": definePreset({
    id: "x-feed-square",
    label: "X (Twitter) · Feed 1:1",
    shortLabel: "X 1:1",
    platform: "x",
    priority: true,
    baseFormat: "square",
    aspectRatio: "1:1",
    width: 720,
    height: 720,
    hdResolution: "1080p-square",
    quarter: CURRENT_SPEC_QUARTER,
    specId: "x-feed-square@2026-Q4",
    lastVerified: "2026-12-24",
    autoplayMuted: true,
    hookWindowSeconds: [0, 2],
    notes:
      "Prioritario para feed cuadrado en X. Evita la barra inferior del reproductor y los botones de mute/pantalla completa abajo a la derecha. Subtítulos y gancho visual claros desde el segundo 0–2.",
    safeZone: {
      top: 0.08,
      right: 0.09,
      bottom: 0.17,
      left: 0.09,
    },
    durationRange: {
      min: 8,
      recommendedMax: 120,
      standardMax: 140,
      hardMax: 420,
      allowExtended: true,
      extendedNote: "Cuentas gratuitas en X permiten hasta 140 s; duraciones mayores requieren modo extendido (X Premium).",
    },
    limits: {
      headlineMax: 42,
      bodyMax: 84,
      kickerMax: 22,
      captionChunkWords: 7,
      captionChunkChars: 40,
    },
    overlayZones: [
      { id: "x-top", label: "Header X", top: 0, left: 0, width: 1, height: 0.07, kind: "chrome" },
      { id: "x-controls", label: "Barra progreso · Mute / FS", top: 0.84, left: 0, width: 1, height: 0.16, kind: "controls" },
      { id: "x-mute-fs", label: "Mute · FS", top: 0.83, left: 0.72, width: 0.28, height: 0.17, kind: "buttons" },
    ],
  }),

  "x-vertical": definePreset({
    id: "x-vertical",
    label: "X (Twitter) · Vertical 9:16",
    shortLabel: "X 9:16",
    platform: "x",
    priority: true,
    baseFormat: "portrait",
    aspectRatio: "9:16",
    width: 720,
    height: 1280,
    hdResolution: "portrait",
    quarter: CURRENT_SPEC_QUARTER,
    specId: "x-vertical@2026-Q4",
    lastVerified: "2026-12-24",
    autoplayMuted: true,
    hookWindowSeconds: [0, 2],
    notes:
      "Prioritario para reproductor vertical inmersivo de X. Protege la barra inferior (progreso, volumen, usuario) y el margen derecho de acciones. Gancho visible desde el segundo 0–2.",
    safeZone: {
      top: 0.11,
      right: 0.16,
      bottom: 0.24,
      left: 0.08,
    },
    durationRange: {
      min: 8,
      recommendedMax: 120,
      standardMax: 140,
      hardMax: 420,
      allowExtended: true,
      extendedNote: "Cuentas gratuitas en X permiten hasta 140 s; duraciones mayores requieren modo extendido (X Premium).",
    },
    limits: {
      headlineMax: 48,
      bodyMax: 92,
      kickerMax: 22,
      captionChunkWords: 7,
      captionChunkChars: 42,
    },
    overlayZones: [
      { id: "x-top", label: "Volver / Menú X", top: 0, left: 0, width: 1, height: 0.1, kind: "chrome" },
      { id: "x-right", label: "Acciones X", top: 0.48, left: 0.85, width: 0.15, height: 0.3, kind: "buttons" },
      { id: "x-bottom", label: "Usuario · Progreso · Mute", top: 0.77, left: 0, width: 1, height: 0.23, kind: "controls" },
    ],
  }),

  "instagram-reels": definePreset({
    id: "instagram-reels",
    label: "Instagram Reels · 9:16",
    shortLabel: "IG Reels",
    platform: "instagram",
    priority: false,
    baseFormat: "portrait",
    aspectRatio: "9:16",
    width: 720,
    height: 1280,
    hdResolution: "portrait",
    quarter: CURRENT_SPEC_QUARTER,
    specId: "instagram-reels@2026-Q4",
    lastVerified: "2026-12-24",
    autoplayMuted: true,
    hookWindowSeconds: [0, 2],
    notes:
      "Safe zones para Reels: barra superior, columna derecha de acciones y bloque inferior de usuario/descripción/audio. Incluye guía de recorte central 4:5 en la cuadrícula del perfil.",
    safeZone: {
      top: 0.145,
      right: 0.17,
      bottom: 0.355,
      left: 0.08,
    },
    profileCrop4x5: {
      topRatio: 0.1484,
      bottomRatio: 0.1484,
      label: "Recorte perfil 4:5",
    },
    durationRange: {
      min: 8,
      recommendedMax: 90,
      standardMax: 90,
      hardMax: 180,
      allowExtended: true,
      extendedNote: "Reels recomienda 15–90 s para mejor alcance; duraciones hasta 180 s requieren modo extendido.",
    },
    limits: {
      headlineMax: 46,
      bodyMax: 90,
      kickerMax: 22,
      captionChunkWords: 7,
      captionChunkChars: 42,
    },
    overlayZones: [
      { id: "ig-top", label: "Reels · Cámara", top: 0, left: 0, width: 1, height: 0.11, kind: "chrome" },
      { id: "ig-right", label: "Likes · Com. · Comp.", top: 0.44, left: 0.84, width: 0.16, height: 0.31, kind: "buttons" },
      { id: "ig-bottom", label: "Usuario · Desc. · Audio", top: 0.74, left: 0, width: 1, height: 0.26, kind: "controls" },
    ],
  }),

  tiktok: definePreset({
    id: "tiktok",
    label: "TikTok · 9:16",
    shortLabel: "TikTok",
    platform: "tiktok",
    priority: false,
    baseFormat: "portrait",
    aspectRatio: "9:16",
    width: 720,
    height: 1280,
    hdResolution: "portrait",
    quarter: CURRENT_SPEC_QUARTER,
    specId: "tiktok@2026-Q4",
    lastVerified: "2026-12-24",
    autoplayMuted: true,
    hookWindowSeconds: [0, 2],
    notes:
      "Safe zones más estrictas: margen derecho amplio (avatar, like, comentarios, guardar, compartir y sonido), franja superior (Siguiendo / Para ti) y bloque inferior alto (usuario, caption y pista de audio).",
    safeZone: {
      top: 0.155,
      right: 0.278,
      bottom: 0.36,
      left: 0.115,
    },
    durationRange: {
      min: 8,
      recommendedMax: 60,
      standardMax: 180,
      hardMax: 420,
      allowExtended: true,
      extendedNote: "TikTok favorece 15–60 s para retención; el límite extendido permite videos explicativos más largos.",
    },
    limits: {
      headlineMax: 44,
      bodyMax: 84,
      kickerMax: 20,
      captionChunkWords: 6,
      captionChunkChars: 38,
    },
    overlayZones: [
      { id: "tt-top", label: "Siguiendo · Para ti", top: 0, left: 0, width: 1, height: 0.11, kind: "chrome" },
      { id: "tt-right", label: "Avatar · Interacciones", top: 0.38, left: 0.82, width: 0.18, height: 0.34, kind: "buttons" },
      { id: "tt-bottom", label: "Usuario · Caption · Audio", top: 0.71, left: 0, width: 1, height: 0.29, kind: "controls" },
    ],
  }),

  "youtube-shorts": definePreset({
    id: "youtube-shorts",
    label: "YouTube Shorts · 9:16",
    shortLabel: "YT Shorts",
    platform: "youtube",
    priority: false,
    baseFormat: "portrait",
    aspectRatio: "9:16",
    width: 720,
    height: 1280,
    hdResolution: "portrait",
    quarter: CURRENT_SPEC_QUARTER,
    specId: "youtube-shorts@2026-Q4",
    lastVerified: "2026-12-24",
    autoplayMuted: false,
    hookWindowSeconds: [0, 3],
    notes:
      "Header superior más despejado, columna derecha inferior de acciones y bloque inferior con canal, título y botón Suscribirse. Recomendado ≤ 60 s; soporte extendido hasta 180 s.",
    safeZone: {
      top: 0.155,
      right: 0.18,
      bottom: 0.355,
      left: 0.08,
    },
    durationRange: {
      min: 8,
      recommendedMax: 60,
      standardMax: 180,
      hardMax: 180,
      allowExtended: false,
      extendedNote: "YouTube Shorts admite hasta 180 s (recomendado ≤ 60 s).",
    },
    limits: {
      headlineMax: 46,
      bodyMax: 90,
      kickerMax: 22,
      captionChunkWords: 7,
      captionChunkChars: 42,
    },
    overlayZones: [
      { id: "yt-top", label: "Header Shorts", top: 0, left: 0, width: 1, height: 0.08, kind: "chrome" },
      { id: "yt-right", label: "Like · Com. · Comp.", top: 0.45, left: 0.84, width: 0.16, height: 0.30, kind: "buttons" },
      { id: "yt-bottom", label: "Canal · Suscribirse · Título", top: 0.75, left: 0, width: 1, height: 0.25, kind: "controls" },
    ],
  }),
};

export const PRESET_IDS = Object.keys(SOCIAL_PRESETS);

/** Resolve a preset ID (returns null for empty, "auto", or generic format IDs). */
export function resolvePreset(presetId) {
  if (!presetId || typeof presetId !== "string") return null;
  const key = presetId.trim().toLowerCase();
  if (!key || key === "auto" || key === "none") return null;
  return Object.hasOwn(SOCIAL_PRESETS, key) ? SOCIAL_PRESETS[key] : null;
}

/** Return a list of all presets enriched with live freshness metadata. */
export function listPresetsWithFreshness(referenceDate = new Date()) {
  return Object.values(SOCIAL_PRESETS).map((preset) => ({
    ...preset,
    freshness: checkPresetFreshness(preset, referenceDate),
  }));
}

/** Summary used by `contextreel doctor` and `/api/status`. */
export function summarizePresetsFreshness(presets = Object.values(SOCIAL_PRESETS), referenceDate = new Date()) {
  const currentQuarter = getQuarterForDate(referenceDate);
  const items = presets.map((preset) => ({
    id: preset.id,
    label: preset.label,
    platform: preset.platform,
    quarter: preset.quarter,
    specId: preset.specId,
    lastVerified: preset.lastVerified,
    freshness: checkPresetFreshness(preset, referenceDate),
  }));
  const staleItems = items.filter((item) => item.freshness.stale);
  return {
    currentQuarter,
    total: items.length,
    currentCount: items.length - staleItems.length,
    staleCount: staleItems.length,
    allCurrent: staleItems.length === 0,
    staleIds: staleItems.map((item) => item.id),
    items,
  };
}

/**
 * Apply preset metadata/limits on top of a generic FORMAT spec without mutating the original object.
 */
export function applyPresetToFormat(format, preset) {
  if (!preset) return format;
  return {
    ...format,
    ...(preset.limits || {}),
    presetId: preset.id,
    presetLabel: preset.label,
    presetPlatform: preset.platform,
    presetQuarter: preset.quarter,
    presetSpecId: preset.specId,
    safeZone: preset.safeZone,
    safeZonePx: preset.safeZonePx,
    durationRange: preset.durationRange,
    profileCrop4x5: preset.profileCrop4x5 || null,
    overlayZones: preset.overlayZones || [],
    autoplayMuted: Boolean(preset.autoplayMuted),
    hookWindowSeconds: preset.hookWindowSeconds || [0, 2],
  };
}
