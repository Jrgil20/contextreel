import { sanitizeScene } from "./scenes/index.js";
import { findFormat, FORMATS } from "./brief.js";
import { MOTION_IDS, THEME_IDS, VIDEO_TYPE_IDS } from "./options.js";
import { requestLlmPlan } from "./llm.js";
import { readVideoType } from "./visual/video-types.js";
import {
  estimatePlanDuration,
  estimateSpeechSeconds,
  isSpeakable,
  lowerFirst,
  maxPlanDuration,
  minSceneSeconds,
  reindexPlan,
  shortenText,
  trimToCharLimit,
  trimTrailingPunctuation,
  truncateWords,
  usesThemes,
  wordCount,
} from "./quality.js";

// Structural caps on ingest; the plan review still applies the tighter limits of each format.
const SCENE_COLORS = ["base", "accent", "pop", "invert", "noche", "acento", "claro"];
const MAX_SCENE_VOICE_CHARS = 4000;
const MAX_KICKER_CHARS = 160;
const MAX_HEADLINE_CHARS = 240;
const MAX_BODY_CHARS = 400;

const COPY = {
  es: {
    tones: {
      cercano: {
        hookKicker: "Para ti",
        ctaKicker: "Siguiente paso",
        connectors: ["Primero,", "Segundo,", "Tercero,", "Además,", "Y también,"],
      },
      energico: {
        hookKicker: "No te lo pierdas",
        ctaKicker: "Hazlo ahora",
        connectors: ["Uno:", "Dos:", "Tres:", "Cuatro:", "Cinco:"],
      },
      didactico: {
        hookKicker: "En 20 segundos",
        ctaKicker: "Paso a paso",
        connectors: ["Primero,", "Segundo,", "Tercero,", "Cuarto,", "Quinto,"],
      },
      profesional: {
        hookKicker: "Puntos clave",
        ctaKicker: "Siguiente paso",
        connectors: ["En primer lugar,", "En segundo lugar,", "En tercer lugar,", "Además,", "Por último,"],
      },
    },
    pointLabel: "Punto",
    defaultCta: "Guarda este video y compártelo.",
    fallbackPoints: (brief, fmt) => {
      const points = [];
      const idea = shortenText(brief.bigIdea && brief.bigIdea !== brief.title ? brief.bigIdea : `Una mirada clara a ${brief.title}.`, fmt.bodyMax);
      points.push({ title: "La idea clave", detail: idea });
      points.push({
        title: "Para quién es",
        detail: shortenText(`Pensado para ${lowerFirst(brief.audience)}.`, fmt.bodyMax),
      });
      points.push({
        title: "Qué resuelve",
        detail: shortenText(
          brief.goal ? `Ayuda a ${lowerFirst(brief.goal)}.` : "Convierte una idea suelta en un mensaje claro.",
          fmt.bodyMax,
        ),
      });
      return points;
    },
    syntheticDetail: (index, brief, fmt) => {
      const templates = [
        brief.goal ? `Clave para ${lowerFirst(brief.goal)}.` : "La base de todo el mensaje.",
        `Pensado para ${lowerFirst(brief.audience)}.`,
        "Así el contexto se vuelve una historia clara.",
        "Menos fricción y más foco en el mensaje.",
        "El detalle que hace que todo encaje.",
      ];
      return shortenText(templates[index % templates.length], fmt.bodyMax);
    },
    toSentence: (text) => {
      const clean = String(text || "").replace(/\s+/g, " ").trim();
      if (!clean) return "";
      return /[.!?…]$/.test(clean) ? clean : `${trimTrailingPunctuation(clean)}.`;
    },
    capitalizeFirst: (text) => (text ? text[0].toLocaleUpperCase("es") + text.slice(1) : text),
  },
  en: {
    tones: {
      cercano: {
        hookKicker: "For you",
        ctaKicker: "Next step",
        connectors: ["First,", "Second,", "Third,", "Also,", "And finally,"],
      },
      energico: {
        hookKicker: "Don't miss this",
        ctaKicker: "Do it now",
        connectors: ["One:", "Two:", "Three:", "Four:", "Five:"],
      },
      didactico: {
        hookKicker: "In 20 seconds",
        ctaKicker: "Step by step",
        connectors: ["First,", "Second,", "Third,", "Fourth,", "Fifth,"],
      },
      profesional: {
        hookKicker: "Key points",
        ctaKicker: "Next step",
        connectors: ["First,", "Second,", "Third,", "Also,", "Finally,"],
      },
    },
    pointLabel: "Point",
    defaultCta: "Save this video and share it.",
    fallbackPoints: (brief, fmt) => {
      const points = [];
      const idea = shortenText(brief.bigIdea && brief.bigIdea !== brief.title ? brief.bigIdea : `A clear look at ${brief.title}.`, fmt.bodyMax);
      points.push({ title: "The key idea", detail: idea });
      points.push({
        title: "Who it is for",
        detail: shortenText(`Made for ${lowerFirst(brief.audience)}.`, fmt.bodyMax),
      });
      points.push({
        title: "What it solves",
        detail: shortenText(
          brief.goal ? `Helps you ${lowerFirst(brief.goal)}.` : "Turns a loose idea into a clear message.",
          fmt.bodyMax,
        ),
      });
      return points;
    },
    syntheticDetail: (index, brief, fmt) => {
      const templates = [
        brief.goal ? `Key to ${lowerFirst(brief.goal)}.` : "The foundation of the whole message.",
        `Made for ${lowerFirst(brief.audience)}.`,
        "This is how context becomes a clear story.",
        "Less friction and more focus on the message.",
        "The detail that makes everything click.",
      ];
      return shortenText(templates[index % templates.length], fmt.bodyMax);
    },
    toSentence: (text) => {
      const clean = String(text || "").replace(/\s+/g, " ").trim();
      if (!clean) return "";
      return /[.!?…]$/.test(clean) ? clean : `${trimTrailingPunctuation(clean)}.`;
    },
    capitalizeFirst: (text) => (text ? text[0].toLocaleUpperCase("en") + text.slice(1) : text),
  },
};

function stripTrailingPunctuation(text) {
  return trimTrailingPunctuation(String(text || "").replace(/\s+/g, " "));
}

/** Split "Título | explicación", "Título: explicación" or "Título — explicación". */
export function parseKeyPointLine(raw) {
  let line = String(raw || "").replace(/\r/g, "").replace(/^\s*[-*•·–—>]+\s*/, "").replace(/^\s*\d+[.)]\s+/, "").trim();
  line = line.replace(/\s+/g, " ");
  if (!line) return null;
  let title = line;
  let detail = "";
  const pipe = line.indexOf("|");
  if (pipe > 0) {
    title = line.slice(0, pipe).trim();
    detail = line.slice(pipe + 1).trim();
  } else {
    const colon = line.indexOf(": ");
    if (colon > 0 && colon <= 46) {
      title = line.slice(0, colon).trim();
      detail = line.slice(colon + 2).trim();
    } else {
      const dashMatch = line.match(/^(.{4,44}?)\s+[—–-]\s+(.+)$/u);
      if (dashMatch) {
        title = dashMatch[1].trim();
        detail = dashMatch[2].trim();
      }
    }
  }
  title = stripTrailingPunctuation(title);
  detail = stripTrailingPunctuation(detail);
  if (!title) return null;
  return { title, detail };
}

function splitContextLines(context) {
  const out = [];
  const lines = String(context || "").split(/\n+/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const bullet = /^[-*•·–—>]+\s+/.test(line) || /^\d+[.)]\s+/.test(line);
    if (bullet || line.length <= 170) {
      out.push(line);
    } else {
      const sentences = line.split(/(?<=[.!?…])\s+/);
      for (const sentence of sentences) if (sentence.trim().length >= 12) out.push(sentence.trim());
    }
  }
  return out;
}

function extractPointsFromContext(context, limit = 6) {
  const points = [];
  const seen = new Set();
  for (const line of splitContextLines(context)) {
    const parsed = parseKeyPointLine(line);
    if (!parsed) continue;
    let title = parsed.title;
    let detail = parsed.detail;
    if (!detail && (title.length > 54 || wordCount(title) > 10)) {
      detail = title;
      title = shortenText(title, 46);
    }
    title = shortenText(title, 58);
    const key = title.toLocaleLowerCase("es");
    if (!title || key.length < 4 || seen.has(key)) continue;
    seen.add(key);
    points.push({ title, detail });
    if (points.length >= limit) break;
  }
  return points;
}

function buildPointList(brief, cpy, fmt) {
  const explicit = (brief.keyPoints || [])
    .map((line) => parseKeyPointLine(line))
    .filter(Boolean);
  const points = explicit.map((point) => ({ ...point, fromContext: false }));
  if (points.length < 3 && brief.context) {
    for (const candidate of extractPointsFromContext(brief.context)) {
      if (points.length >= 3) break;
      const duplicate = points.some(
        (point) => point.title.toLocaleLowerCase("es") === candidate.title.toLocaleLowerCase("es"),
      );
      if (!duplicate) points.push({ ...candidate, fromContext: true });
    }
  }
  if (!points.length) {
    return cpy.fallbackPoints(brief, fmt).map((point) => ({ ...point, fromContext: false }));
  }
  return points.slice(0, 5);
}

function fitVoice(buildCandidates, fmt) {
  const fits = (text) =>
    text.length <= fmt.voiceMaxChars && wordCount(text) <= fmt.voiceMaxWords;
  for (const candidate of buildCandidates) {
    const clean = candidate.replace(/\s+/g, " ").trim();
    if (fits(clean)) return clean;
  }
  const fallback = buildCandidates[buildCandidates.length - 1].replace(/\s+/g, " ").trim();
  return trimToCharLimit(truncateWords(fallback, fmt.voiceMaxWords), fmt.voiceMaxChars);
}

function hookVoiceFor(brief, cpy, fmt, titleCandidates) {
  const d = brief.duration;
  const sentence = cpy.toSentence;
  const lower = lowerFirst;
  const cap = cpy.capitalizeFirst;
  const candidates = [];
  for (const title of titleCandidates) {
    const base = stripTrailingPunctuation(title);
    if (brief.language === "en") {
      if (brief.tone === "energico") candidates.push(sentence(`Listen up: ${lower(base)}`));
      else if (brief.tone === "didactico") candidates.push(sentence(`In ${d} seconds: ${lower(base)}`));
      else if (brief.tone === "profesional") candidates.push(`${sentence(base)} Key ideas in ${d} seconds.`);
      else candidates.push(`${sentence(`Got ${d} seconds? ${cap(base)}`)}`);
    } else {
      if (brief.tone === "energico") candidates.push(sentence(`¡Atención! ${cap(base)}`));
      else if (brief.tone === "didactico") candidates.push(sentence(`En ${d} segundos: ${lower(base)}`));
      else if (brief.tone === "profesional") candidates.push(`${sentence(base)} Claves en ${d} segundos.`);
      else candidates.push(sentence(`¿Tienes ${d} segundos? ${cap(base)}`));
    }
  }
  return fitVoice(candidates, fmt);
}

function pointVoiceFor(title, index, toneCopy, cpy, fmt) {
  const connector = toneCopy.connectors[index] || toneCopy.connectors[toneCopy.connectors.length - 1];
  const buckets = [62, 52, 44, 36, 28, 20];
  const candidates = [];
  for (const max of buckets) {
    const base = stripTrailingPunctuation(shortenText(title, max));
    candidates.push(cpy.toSentence(`${connector} ${lowerFirst(base)}`));
  }
  // If the connector makes the line too long, allow speaking just the point.
  for (const max of [52, 40, 30]) {
    candidates.push(cpy.toSentence(lowerFirst(stripTrailingPunctuation(shortenText(title, max)))));
  }
  const voice = fitVoice(candidates, fmt);
  return { voice, connector };
}

/**
 * Narrate the explanation instead of repeating the headline. Only whole sentences or clauses are
 * used, so the voice never stops mid-idea; returns null when none fits.
 */
function detailVoiceFor(detail, cpy, fmt, minWords = 5) {
  // A command at the end is shown on screen, never spelled out.
  const clean = stripTrailingPunctuation(detail.replace(/[:,]?\s*`[^`]+`[.\s]*$/, "").replaceAll("`", ""));
  const candidates = [clean, clean.split(/(?<=[.!?…])\s/)[0], clean.split(/[;:]\s/)[0], clean.split(/[,;:]\s/)[0]];
  for (const candidate of candidates) {
    const voice = cpy.capitalizeFirst(cpy.toSentence(stripTrailingPunctuation(candidate)));
    if (wordCount(voice) >= minWords && wordCount(voice) <= fmt.voiceMaxWords && voice.length <= fmt.voiceMaxChars) return voice;
  }
  return null;
}

export function buildOfflinePlan(brief, format = findFormat(brief.format) || FORMATS.portrait, { variant } = {}) {
  const fmt = format;
  const lang = brief.language === "en" ? "en" : "es";
  const cpy = COPY[lang];
  const toneCopy = cpy.tones[brief.tone] || cpy.tones.cercano;
  const videoType = usesThemes(brief) ? readVideoType(brief).id : null;
  // A story and an essay sound like a person: no "in 20 seconds", no "first, second" and no filler.
  const plainVoice = ["storytelling-personal", "editorial-essay"].includes(videoType);
  const pointList = buildPointList(brief, cpy, fmt);
  const titleCandidates = [
    brief.title, // whole title first: the voice limits below already reject it when it is too long
    shortenText(brief.title, fmt.titleVoiceMax),
    shortenText(brief.title, 38),
    shortenText(brief.title, 28),
    shortenText(brief.title, 20),
  ];
  const hookHeadline = shortenText(brief.title, fmt.headlineMax);
  const hookKickerBase = brief.tone === "didactico" && lang === "es"
    ? `En ${brief.duration} segundos`
    : brief.tone === "didactico" && lang === "en"
      ? `In ${brief.duration} seconds`
      : toneCopy.hookKicker;
  const hookBody =
    brief.bigIdea && brief.bigIdea.trim().toLowerCase() !== brief.title.trim().toLowerCase()
      ? shortenText(brief.bigIdea, fmt.bodyMax)
      : "";

  const scenes = [
    {
      id: "s1",
      role: "hook",
      kicker: shortenText(hookKickerBase, fmt.kickerMax),
      headline: hookHeadline,
      body: hookBody,
      voice: plainVoice || videoType === "product-launch" ? fitVoice(titleCandidates.map((title) => cpy.toSentence(title)), fmt) : hookVoiceFor(brief, cpy, fmt, titleCandidates),
      layout: "hero",
    },
  ];

  const titleVoices = new Map();
  pointList.forEach((point, index) => {
    const spoken = pointVoiceFor(point.title, index, toneCopy, cpy, fmt);
    const { voice: titleVoice, connector } = plainVoice ? { voice: fitVoice([cpy.toSentence(point.title)], fmt), connector: "" } : spoken;
    const hasDetail = Boolean(point.detail);
    const detailVoice = hasDetail ? detailVoiceFor(point.detail, cpy, fmt, plainVoice ? 1 : 5) : null;
    if (detailVoice) titleVoices.set(index + 1, { voice: titleVoice, connector });
    const body = hasDetail
      ? shortenText(point.detail, fmt.bodyMax)
      : plainVoice ? "" : cpy.syntheticDetail(index, brief, fmt);
    scenes.push({
      id: `s${scenes.length + 1}`,
      role: "point",
      pointIndex: index + 1,
      kicker: `${cpy.pointLabel} ${String(index + 1).padStart(2, "0")}`,
      headline: shortenText(point.title, fmt.headlineMax),
      body,
      voice: detailVoice || titleVoice,
      layout: "point",
      ...(detailVoice ? {} : { connector }),
      syntheticDetail: !hasDetail,
      fromContext: Boolean(point.fromContext),
    });
  });

  // The closing scene shows the address in full: neither the voice nor the headline should spell it.
  const ctaText = (usesThemes(brief) ? String(brief.cta || "").replace(/(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s,;]*[^\s,;.!?]/gi, "GitHub") : brief.cta) || cpy.defaultCta;
  const ctaCandidates = [70, 56, 44, 32].map((max) =>
    cpy.toSentence(stripTrailingPunctuation(shortenText(ctaText, max))),
  );
  scenes.push({
    id: `s${scenes.length + 1}`,
    role: "cta",
    kicker: shortenText(toneCopy.ctaKicker, fmt.kickerMax),
    headline: shortenText(ctaText, fmt.headlineMax),
    body: brief.brand.handle ? shortenText(brief.brand.handle, fmt.bodyMax) : "",
    voice: fitVoice(ctaCandidates, fmt),
    layout: "cta",
  });

  const plan = {
    version: 1,
    mode: "short",
    title: shortenText(brief.title, 90),
    language: lang,
    tone: brief.tone,
    style: brief.style,
    ...(brief.theme ? { theme: brief.theme } : {}),
    ...(videoType ? { art: { videoType } } : {}),
    scenes,
    meta: {
      writer: "offline",
      writerLabel: "Compositor local de contexto",
      variant: variant || "default",
      tone: brief.tone,
    },
  };
  reindexPlan(plan, lang);
  // Explanations take longer than headlines: go back to the short line, longest first, before the
  // review has to drop whole points to meet the requested duration.
  const limit = maxPlanDuration(brief, fmt);
  while (titleVoices.size && estimatePlanDuration(plan, { language: lang }) > limit) {
    const longest = scenes
      .filter((scene) => titleVoices.has(scene.pointIndex))
      .sort((a, b) => wordCount(b.voice) - wordCount(a.voice))[0];
    Object.assign(longest, titleVoices.get(longest.pointIndex));
    titleVoices.delete(longest.pointIndex);
  }
  return plan;
}

/** Sanitize optional data panels used by long-form explainer scenes (landscape infographics). */
export function sanitizeVisual(rawVisual) {
  if (!rawVisual || typeof rawVisual !== "object") return null;
  const type = String(rawVisual.type || "").toLowerCase();
  if (type === "terminal") {
    const lines = Array.isArray(rawVisual.lines) ? rawVisual.lines : [];
    const items = lines
      .slice(0, 6)
      .map((line) => ({ text: shortenText(String(line ?? ""), 40) }))
      .filter((item) => item.text)
      .map((item) => ({ ...item, command: /^[$>] /.test(item.text) }));
    return items.length ? { type, title: shortenText(String(rawVisual.title ?? "terminal"), 28), items } : null;
  }
  if (type === "metrics") {
    const rawItems = Array.isArray(rawVisual.items) ? rawVisual.items : [];
    const items = rawItems
      .slice(0, 3)
      .map((item) => ({
        value: shortenText(String(item?.value ?? item?.valor ?? ""), 12),
        label: shortenText(String(item?.label ?? item?.etiqueta ?? ""), 46),
      }))
      .filter((item) => item.value && item.label);
    return items.length >= 2 ? { type: "metrics", items } : null;
  }
  if (type === "bars") {
    const rawItems = Array.isArray(rawVisual.items) ? rawVisual.items : [];
    const items = rawItems
      .slice(0, 5)
      .map((item) => {
        const numeric = Number(item?.value ?? item?.valor);
        const value = Number.isFinite(numeric) && numeric > 0 ? numeric : 1;
        const label = shortenText(String(item?.label ?? item?.etiqueta ?? ""), 22);
        const fallbackDisplay = Number.isFinite(numeric) ? String(numeric).replace(".", ",") : "";
        const display = shortenText(String(item?.display ?? item?.texto ?? fallbackDisplay), 14);
        return { label, value, display };
      })
      .filter((item) => item.label && item.display);
    if (items.length < 2) return null;
    const explicitMax = Number(rawVisual.max);
    const max = Number.isFinite(explicitMax) && explicitMax > 0 ? explicitMax : Math.max(...items.map((item) => item.value));
    return {
      type: "bars",
      items: items.map((item) => ({
        ...item,
        pct: Math.round((Math.max(3, Math.min(100, (item.value / max) * 100)) + Number.EPSILON) * 10) / 10,
      })),
    };
  }
  return null;
}

function requireVoice(voice, sceneName) {
  if (!isSpeakable(voice)) throw new Error(`${sceneName} no tiene locución (voice).`);
  if (voice.length > MAX_SCENE_VOICE_CHARS) {
    throw new Error(`La locución de ${sceneName} supera el máximo de ${MAX_SCENE_VOICE_CHARS} caracteres.`);
  }
}

/** Reject scripts that shortening could never fit, before any voice is synthesized. */
function assertScriptFitsDuration(scenes, brief, format, language) {
  const allowed = maxPlanDuration(brief, format);
  const minimum = scenes.length * minSceneSeconds(brief);
  if (minimum > allowed) {
    throw new Error(
      `El guion tiene ${scenes.length} escenas y necesita al menos ${minimum.toFixed(1)} s, pero el brief permite ${allowed.toFixed(1)} s. Quita escenas o aumenta la duración.`,
    );
  }
  const speech = scenes.reduce((sum, scene) => sum + estimateSpeechSeconds(scene.voice, language), 0);
  if (speech > allowed * 2) {
    throw new Error(
      `La locución del guion dura unos ${speech.toFixed(1)} s, más del doble de los ${allowed.toFixed(1)} s que permite el brief. Acorta el guion o aumenta la duración.`,
    );
  }
}

/**
 * Normalize an explicitly authored script (long-form explainers, academic videos, etc.).
 * The rest of the pipeline still applies its plan checks, auto-revisions, voice-first timing,
 * visual QA, repair loop and rendering.
 */
export function normalizeScriptPlan(scriptInput, brief, format = findFormat(brief.format) || FORMATS.portrait, options = {}) {
  const raw = Array.isArray(scriptInput) ? { scenes: scriptInput } : scriptInput;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.scenes)) {
    throw new Error('El guion debe ser un objeto con "scenes" (o un arreglo de escenas).');
  }
  const rawScenes = raw.scenes.filter((scene) => scene && typeof scene === "object");
  if (rawScenes.length < 2) throw new Error("El guion necesita al menos 2 escenas.");
  if (rawScenes.length > 200) throw new Error("El guion supera el máximo de 200 escenas.");
  const lang = brief.language === "en" ? "en" : "es";
  const scenes = rawScenes.map((scene, index) => {
    const themed = usesThemes(brief);
    // `*word*` highlights a word in the themes; the classic styles show plain text.
    const rawHeadline = String(scene.headline ?? scene.titular ?? "");
    const headline = shortenText(themed ? rawHeadline : rawHeadline.replaceAll("*", ""), MAX_HEADLINE_CHARS);
    const voice = String(scene.voice ?? scene.locucion ?? scene.narration ?? "").replace(/\s+/g, " ").trim();
    if (!headline.replaceAll("*", "").trim()) throw new Error(`La escena ${index + 1} del guion no tiene titular (headline).`);
    requireVoice(voice, `La escena ${index + 1} del guion`);
    const visual = (themed && sanitizeScene(scene.visual)) || sanitizeVisual(scene.visual);
    return {
      id: `s${index + 1}`,
      role: "section",
      ...(themed && SCENE_COLORS.includes(scene.color) ? { color: scene.color } : {}),
      kicker: shortenText(String(scene.kicker ?? scene.etiqueta ?? ""), MAX_KICKER_CHARS),
      headline,
      body: shortenText(String(scene.body ?? scene.cuerpo ?? ""), MAX_BODY_CHARS),
      voice,
      layout: "section",
      ...(visual ? { visual } : {}),
    };
  });
  assertScriptFitsDuration(scenes, brief, format, lang);
  scenes[0].role = "hook";
  scenes[0].layout = scenes[0].visual ? "data" : "hero";
  const lastScene = scenes[scenes.length - 1];
  lastScene.role = "cta";
  lastScene.layout = lastScene.visual ? "data" : "cta";
  for (let i = 1; i < scenes.length - 1; i += 1) {
    scenes[i].role = "section";
    scenes[i].layout = scenes[i].visual ? "data" : "section";
  }
  const longform =
    raw.longform === true ||
    brief.duration > 75 ||
    scenes.some(
      (scene) =>
        scene.voice.length > format.voiceMaxChars || wordCount(scene.voice) > format.voiceMaxWords,
    );
  scenes.forEach((scene, idx) => {
    if (scene.kicker) return;
    if (scene.role === "hook") scene.kicker = lang === "es" ? "Contexto" : "Context";
    else if (scene.role === "cta") scene.kicker = lang === "es" ? "Cierre" : "Closing";
    else scene.kicker = lang === "es" ? `Escena ${String(idx + 1).padStart(2, "0")}` : `Scene ${String(idx + 1).padStart(2, "0")}`;
  });
  const plan = {
    version: 1,
    mode: longform ? "longform" : "short",
    title: shortenText(String(raw.title || brief.title), 90),
    language: lang,
    tone: brief.tone,
    style: brief.style,
    ...(brief.theme ? { theme: brief.theme } : {}),
    scenes,
    meta: {
      writer: "script",
      writerLabel:
        raw.label || (lang === "es" ? "Guion estructurado" : "Structured script"),
      source: options.source || "script",
      tone: brief.tone,
    },
  };
  return plan;
}

/** What the model proposes about the look. Unknown names are dropped, so the local rules decide. */
function readArt(raw) {
  const pick = (value, names) => (names.includes(value) ? value : undefined);
  return { videoType: pick(raw?.videoType, VIDEO_TYPE_IDS), theme: pick(raw?.theme, THEME_IDS), motionProfile: pick(raw?.motionProfile, MOTION_IDS.filter((id) => id !== "theme")) };
}

/** Validate and normalize a structured plan returned by an LLM. Throws on structurally invalid output. */
export function normalizeLlmPlan(raw, brief, format = findFormat(brief.format) || FORMATS.portrait) {
  const fmt = format;
  const lang = brief.language === "en" ? "en" : "es";
  const cpy = COPY[lang];
  const toneCopy = cpy.tones[brief.tone] || cpy.tones.cercano;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.scenes)) {
    throw new Error("El LLM no devolvió un objeto con la lista de escenas.");
  }
  const rawScenes = raw.scenes.filter((scene) => scene && typeof scene === "object");
  if (rawScenes.length < 3) {
    throw new Error("El guion del LLM debe tener al menos 3 escenas (hook, puntos y cierre).");
  }
  if (rawScenes.length > 9) {
    throw new Error("El guion del LLM tiene demasiadas escenas (máximo 9).");
  }
  const scenes = rawScenes.map((scene, index) => {
    const headline = shortenText(String(scene.headline || "").trim(), MAX_HEADLINE_CHARS);
    const voice = String(scene.voice || "").replace(/\s+/g, " ").trim();
    if (!headline) throw new Error(`La escena ${index + 1} del LLM no tiene titular.`);
    requireVoice(voice, `La escena ${index + 1} del LLM`);
    let role = scene.role;
    if (!["hook", "point", "cta"].includes(role)) {
      role = index === 0 ? "hook" : index === rawScenes.length - 1 ? "cta" : "point";
    }
    return {
      id: `s${index + 1}`,
      role,
      kicker: shortenText(String(scene.kicker || "").trim(), MAX_KICKER_CHARS),
      headline,
      body: shortenText(String(scene.body || "").trim(), MAX_BODY_CHARS),
      voice,
      layout: role === "hook" ? "hero" : role === "cta" ? "cta" : "point",
    };
  });
  // Enforce role order: first hook, last cta, middle points.
  if (scenes[0].role !== "hook") {
    scenes[0].role = "hook";
    scenes[0].layout = "hero";
  }
  const last = scenes[scenes.length - 1];
  if (last.role !== "cta") {
    last.role = "cta";
    last.layout = "cta";
  }
  let points = [];
  for (let i = 1; i < scenes.length - 1; i += 1) {
    if (scenes[i].role !== "point") {
      scenes[i].role = "point";
      scenes[i].layout = "point";
    }
    points.push(scenes[i]);
  }
  if (!points.length) throw new Error("El guion del LLM necesita al menos una escena de punto entre hook y CTA.");
  if (points.length > 5) {
    points = points.slice(0, 5);
    const ctaScene = scenes[scenes.length - 1];
    scenes.splice(1, scenes.length, ...points, ctaScene);
  }
  // Fill missing kickers/body for hook and cta, and standard point labels.
  scenes[0].kicker = scenes[0].kicker || shortenText(toneCopy.hookKicker, fmt.kickerMax);
  scenes[0].body = scenes[0].body || shortenText(brief.bigIdea && brief.bigIdea !== brief.title ? brief.bigIdea : "", fmt.bodyMax);
  const ctaScene = scenes[scenes.length - 1];
  ctaScene.kicker = ctaScene.kicker || shortenText(toneCopy.ctaKicker, fmt.kickerMax);
  ctaScene.body = ctaScene.body || shortenText(brief.brand.handle || "", fmt.bodyMax);
  const plan = {
    version: 1,
    mode: "short",
    title: shortenText(String(raw.title || brief.title), 90),
    language: lang,
    tone: brief.tone,
    style: brief.style,
    ...(brief.theme ? { theme: brief.theme } : {}),
    ...(usesThemes(brief) ? { art: readArt(raw.art) } : {}),
    scenes,
    meta: {
      writer: "llm",
      writerLabel: `LLM (${raw._model || "openai-compatible"})`,
      tone: brief.tone,
    },
  };
  reindexPlan(plan, lang);
  return plan;
}

export async function writePlan(brief, runtime, options = {}) {
  const fmt = findFormat(brief.format) || FORMATS.portrait;
  if (options.script && options.ignoreScript !== true) {
    return normalizeScriptPlan(options.script, brief, fmt, {
      source: options.scriptSource || "script",
    });
  }
  const forced = runtime.llm?.scriptwriterMode === "llm" && options.useLlm !== false;
  if (forced && !runtime.llm.configured) {
    throw new Error("El guion con LLM está forzado (CONTEXTREEL_SCRIPTWRITER=llm), pero falta su dirección, modelo o clave.");
  }
  if (runtime.llm?.configured && options.useLlm !== false) {
    try {
      const raw = await requestLlmPlan(runtime, brief, fmt, {
        fetchImpl: options.fetchImpl,
        onEvent: options.onEvent,
        signal: options.signal,
        retryDelayMs: options.retryDelayMs,
      });
      const plan = normalizeLlmPlan(raw, brief, fmt);
      plan.meta.model = runtime.llm.model;
      plan.meta.writerLabel = `LLM (${runtime.llm.model})`;
      return plan;
    } catch (error) {
      options.signal?.throwIfAborted();
      if (forced) throw new Error(`El guion con LLM está forzado (CONTEXTREEL_SCRIPTWRITER=llm) y falló: ${error.message}`);
      if (typeof options.onEvent === "function") {
        options.onEvent({
          type: "warning",
          message: `El LLM no se pudo usar (${error.message}); se continúa con el compositor local de contexto.`,
        });
      }
      const fallback = buildOfflinePlan(brief, fmt);
      fallback.meta.fallbackFromLlmError = String(error.message || error).slice(0, 240);
      return fallback;
    }
  }
  return buildOfflinePlan(brief, fmt);
}

export { COPY as SCRIPT_COPY, extractPointsFromContext };
