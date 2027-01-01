/**
 * Quick review of a brief and its script, without voice, browser or video. It exists for whoever
 * writes them, often a language model: every note names the scene, what happens and what to change.
 *   fix      the video would not be made, or would silently differ from what was written
 *   improve  it would work, but these patterns usually make a dull or unreadable video
 *
 * It only reports what can be measured. Whether the story is good is asked, not scored.
 */
import { CTA_STYLES, MOODS, MOTION_IDS, THEME_IDS, VIDEO_TYPE_IDS } from "./options.js";
import { formatToSpec, normalizeBrief, TONES } from "./brief.js";
import { estimateSpeechSeconds, evaluatePlan, sceneSeconds, usesThemes } from "./quality.js";
import { findScene } from "./scenes/index.js";
import { normalizeScriptPlan } from "./scriptwriter.js";
import { PRESET_IDS } from "./social-presets.js";
import { wordCount } from "./text.js";
import { assignScenes, chooseLook } from "./visual/art-director.js";
import { undress } from "./visual/shot.js";
import { VIDEO_TYPES } from "./visual/video-types.js";

const BRIEF_FIELDS = new Set(["title", "topic", "bigIdea", "idea", "audience", "goal", "tone", "language", "keyPoints", "points", "context", "contextText", "cta", "format", "preset", "extendedDuration", "showSafeZones", "duration", "style", "videoType", "motionProfile", "theme", "mood", "ctaStyle", "voice", "resolution", "adjustment", "brand", "music", "pronunciation"]);
const BRIEF_VALUES = { preset: PRESET_IDS, tone: TONES, videoType: ["auto", ...VIDEO_TYPE_IDS], theme: ["auto", "classic", ...THEME_IDS], motionProfile: ["auto", ...MOTION_IDS], mood: ["auto", ...MOODS], ctaStyle: ["auto", ...CTA_STYLES], resolution: ["720p", "1080p"] };
// Case matters: «todo» is a common Spanish word.
const PLACEHOLDER = /\[[^\]"{}]{3,}\]|[Ll]orem ipsum|\bTODO:|\bXXX\b/;
const EMPTY_OPENINGS = /^(?:¿?sab[ií]as que|en este video|hoy te (?:traigo|presento|ense[ñn]o)|te presento|hola\b|bienvenid|descubre\b|imagina un mundo|did you know|in this video|welcome|introducing\b)/i;
// Panels with several short texts side by side. Different on paper, the same rhythm on screen.
const PANELS = new Set(["line-list", "card-deck", "bento-grid", "metrics", "bars", "timeline-flow", "node-flow", "split-panel", "recap"]);
const SECONDS_PER_CARD = 1.5;
const WORDS_PER_SECOND = 5;
const SAME_PANELS = 3;
// Real recordings every other scene worked up to three times; the series that felt repeated did it four or more.
const SAME_ALTERNATION = 4;
// In the scripts that worked, one voice at most used a colon. Spoken Spanish joins with words.
const NOTE_MARKS = /[:;](?!\d)/g;
const VOICES_LIKE_NOTES = 3;
const ADDRESS = /(?:https?:\/\/|www\.)\S+|[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\/\S+|\b[\w-]+\.(?:com|org|net|io|app|dev|es|ve)\b/i;

const plain = (value) => String(value ?? "").replaceAll("*", "").replace(/\s+/g, " ").trim();
const root = (word) => word.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 5);
const roots = (text) => new Set((plain(text).match(/[\p{L}\p{N}]{4,}/gu) || []).map(root));
const figures = (text) => (plain(text).replace(/\d{1,2}:\d{2}/g, " ").match(/(?<![\p{L}\d])\d+(?:[.,]\d+)*/gu) || []).map((figure) => figure.replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", "."));

/** Every text of a visual, as written or as it will be drawn. */
function textsOf(visual) {
  if (!visual || typeof visual !== "object") return [];
  return Object.entries(visual).flatMap(([key, value]) => {
    if (["type", "variant", "kind", "clip", "exit", "auto", "adapted", "command", "language", "pct", "time"].includes(key)) return [];
    if (Array.isArray(value)) return value.flatMap((item) => (item && typeof item === "object" ? textsOf(item) : [plain(item)]));
    return value && typeof value === "object" ? textsOf(value) : typeof value === "boolean" ? [] : [plain(value)];
  }).filter(Boolean);
}

/** Only what describes the subject: a duration of 30 does not prove a figure of 30. */
const factTexts = (raw) => ["title", "topic", "bigIdea", "idea", "audience", "goal", "keyPoints", "points", "context", "contextText", "cta"].flatMap((key) => (raw[key] === undefined ? [] : textsOf({ value: raw[key] })));

function reviewBrief(raw, brief, note) {
  for (const key of Object.keys(raw)) {
    if (!BRIEF_FIELDS.has(key)) note("fix", "UNKNOWN_FIELD", null, `El brief tiene el campo «${key}», que ContextReel no conoce y no usará.`, "Corrige el nombre o quítalo.");
  }
  for (const [key, allowed] of Object.entries(BRIEF_VALUES)) {
    if (raw[key] !== undefined && !allowed.includes(raw[key])) note("fix", "UNKNOWN_VALUE", null, `«${raw[key]}» no vale para "${key}" y se cambiaría sin avisar.`, `Usa uno de: ${allowed.join(", ")}.`);
  }
  if (!raw.title) note("fix", "TITLE_MISSING", null, "El brief no tiene título.", 'Añade "title" con el gancho del video.');
  if (factTexts(raw).some((text) => PLACEHOLDER.test(text))) note("fix", "PLACEHOLDER", null, "El brief conserva texto de relleno.", "Cámbialo por datos reales.");
  if (Number(raw.duration) !== brief.duration && raw.duration !== undefined) note("fix", "DURATION_CHANGED", null, `La duración pedida (${raw.duration}) quedaría en ${brief.duration} s.`, "Usa un número de segundos dentro del límite.");
}

/** Compares what was written with what will be drawn: the pipeline shortens and replaces quietly. */
function reviewChanges(rawScene, scene, final, type, note) {
  const wanted = plain(rawScene.visual?.type);
  if (wanted && !findScene(wanted)) {
    note("fix", "UNKNOWN_SCENE", scene.id, `El tipo de escena «${wanted}» no existe; se dibujaría «${final.visual.type}».`, `Usa uno de: ${VIDEO_TYPES[type].bodies.join(", ")}.`);
  } else if (wanted && !scene.visual) {
    note("fix", "SCENE_DATA_MISSING", scene.id, `A «${wanted}» le faltan datos o no son válidos; se rellenaría con el titular y la voz.`, "Revisa los campos de ese tipo en docs/HACER-UN-VIDEO.md.");
  } else if (wanted && findScene(wanted).id !== final.visual.type) {
    note("fix", "SCENE_REPLACED", scene.id, `Pediste «${wanted}», pero se dibujaría «${final.visual.type}»: no pertenece a ${type} o repite la composición anterior.`, `Cámbialo por otro: ${VIDEO_TYPES[type].bodies.filter((id) => id !== findScene(wanted).id).join(", ")}.`);
  }
  if (plain(rawScene.headline ?? rawScene.titular) !== plain(scene.headline)) note("fix", "HEADLINE_CUT", scene.id, `El titular se cortaría en «${plain(scene.headline)}».`, "Escríbelo más corto.");
  const body = plain(rawScene.body ?? rawScene.cuerpo);
  if (body && body !== plain(scene.body)) note("fix", "BODY_CUT", scene.id, `El texto de apoyo se cortaría en «${plain(scene.body)}».`, "Escríbelo más corto.");
  if (wanted && scene.visual && findScene(wanted)?.id === final.visual.type) {
    const kept = new Set(textsOf(scene.visual));
    for (const text of textsOf(rawScene.visual)) {
      const cut = !kept.has(text) && [...kept].find((value) => value.length >= 3 && text.startsWith(value.replace(/[….]+$/u, "")));
      if (cut) note("fix", "TEXT_CUT", scene.id, `«${text}» se cortaría en «${cut}».`, "Escríbelo más corto, con la idea completa.");
    }
  }
}

function reviewScene(scene, brief, known, note) {
  const { visual } = scene;
  const shown = textsOf(visual);
  if (PLACEHOLDER.test([scene.headline, scene.voice, ...shown].join(" "))) note("fix", "PLACEHOLDER", scene.id, "Queda texto de relleno.", "Cámbialo por datos reales.");
  const seconds = sceneSeconds(scene, estimateSpeechSeconds(scene.voice, brief.language), brief);
  if (visual?.type === "card-deck" && seconds / visual.items.length < SECONDS_PER_CARD) {
    const fits = Math.floor(seconds / SECONDS_PER_CARD);
    note("improve", "CARDS_TOO_FAST", scene.id, `${visual.items.length} tarjetas en unos ${seconds.toFixed(1)} s: cada una se ve menos de ${SECONDS_PER_CARD} s.`, fits >= 2 ? `Deja ${fits} tarjetas.` : "Usa otro tipo de escena o reparte la idea en dos.");
  } else if (PANELS.has(visual?.type)) {
    const words = wordCount([scene.headline, ...shown].join(" "));
    if (words / seconds > WORDS_PER_SECOND) note("improve", "TOO_MUCH_TEXT", scene.id, `Hay ${words} palabras en pantalla durante unos ${seconds.toFixed(1)} s.`, `Déjalas en ${Math.floor(seconds * WORDS_PER_SECOND)} o menos.`);
  }
  if (!["terminal", "code-diff", "cta"].includes(visual?.type)) {
    // One-digit numbers are usually steps or counts, not claims.
    const loose = [...new Set([scene.headline, scene.voice, ...shown].flatMap(figures))].filter((figure) => figure.replace(/\D/g, "").length > 1 && !known.has(figure));
    if (loose.length) note("improve", "FIGURE_WITHOUT_SOURCE", scene.id, `${loose.length > 1 ? "Las cifras" : "La cifra"} ${loose.join(", ")} no ${loose.length > 1 ? "están" : "está"} en el brief.`, 'Lo que sea real, añádelo con su origen en "context". Lo demás, quítalo.');
  }
}

/** How it sounds: only patterns that the eye forgives and the ear does not. */
function reviewVoices(plan, note) {
  const marks = plan.scenes.map((scene) => (scene.voice.match(NOTE_MARKS) || []).length);
  const noted = plan.scenes.filter((_, i) => marks[i]);
  if (noted.length >= VOICES_LIKE_NOTES || marks.some((count) => count > 1)) {
    const worst = noted.find((scene) => marks[plan.scenes.indexOf(scene)] > 1) || noted[0];
    const who = noted.length > 1 ? `Las voces de ${noted.map((scene) => scene.id).join(", ")} usan` : "La voz usa";
    note("improve", "VOICE_LIKE_NOTES", worst.id, `${who} «:» o «;» como en unos apuntes: «${plain(worst.voice).replace(/\.$/, "")}».`, "Di quién hace qué, con la frase completa que usarías al contárselo a alguien.");
  }
  for (const scene of plan.scenes) {
    if (!Array.isArray(scene.visual?.items)) continue;
    const listed = roots(textsOf(scene.visual).join(" "));
    const spoken = [...roots(scene.voice)];
    if (spoken.length >= 3 && spoken.every((word) => listed.has(word))) note("improve", "LIST_READ_ALOUD", scene.id, "La voz solo lee la lista que ya está en pantalla.", "Que la voz cuente para qué sirve o qué pasa con eso.");
  }
  const last = plan.scenes.at(-1);
  if (last.visual?.type === "cta" && ADDRESS.test(plain(last.headline))) note("improve", "ADDRESS_TWICE", last.id, "El titular del cierre lleva la dirección, que ya se muestra debajo.", 'Pon la dirección en "query" y deja en el titular lo que quieres que haga.');
}

function reviewWhole(plan, note) {
  const [first] = plan.scenes;
  if (EMPTY_OPENINGS.test(plain(first.voice)) || EMPTY_OPENINGS.test(plain(first.headline))) note("improve", "EMPTY_OPENING", first.id, "El inicio sirve para cualquier video.", "Empieza con una situación, una pregunta o un dato propio de este tema.");
  const heard = roots(first.voice);
  if (![...roots(first.headline)].some((word) => heard.has(word))) note("improve", "OPENING_SPLIT", first.id, `Al empezar se lee «${plain(first.headline)}» y se oye «${plain(first.voice)}»: son dos ideas a la vez.`, "Haz que el titular y la voz digan lo mismo en los primeros segundos.");
  let run = [];
  const close = () => {
    if (run.length >= SAME_PANELS) note("improve", "PANELS_IN_A_ROW", run[0].id, `De ${run[0].id} a ${run.at(-1).id} hay ${run.length} paneles de texto seguidos (${run.map((scene) => scene.visual.type).join(", ")}).`, "Cambia al menos uno del medio por una escena que muestre la acción o una sola frase grande.");
    run = [];
  };
  for (const scene of plan.scenes) {
    if (PANELS.has(scene.visual?.type)) run.push(scene);
    else close();
  }
  close();
  for (const [i, scene] of plan.scenes.entries()) {
    const type = scene.visual?.type;
    if (!type || plan.scenes[i - 2]?.visual?.type === type) continue;
    let times = 1;
    while (plan.scenes[i + times * 2]?.visual?.type === type) times += 1;
    if (times >= SAME_ALTERNATION) note("improve", "FIXED_ALTERNATION", scene.id, `«${type}» vuelve cada dos escenas, ${times} veces: todo el video tiene el mismo compás.`, "Une dos en una escena más larga donde la acción avance, o quita la pantalla de texto que las separa.");
  }
  reviewVoices(plan, note);
}

export const REVIEW_QUESTIONS = [
  "Lee solo las voces, seguidas. ¿Se entiende la historia sin ver la pantalla?",
  "¿La primera frase serviría para otro producto? Si es así, cámbiala por algo que solo pase en este.",
  "¿Quien mira ve qué entra, qué pasa y qué sale, o solo una lista de características?",
  "¿Alguna frase, al acortarla, dice más que tus datos? «No inventa imágenes con IA» no es lo mismo que «sin IA».",
];

/** `shot`: the picture comes from plano.js, so only what is said and how it starts is reviewed. */
export function reviewScript(rawBrief, rawScript, { shot = false } = {}) {
  const notes = [];
  const note = (level, code, scene, message, hint) => notes.push({ level, code, scene, message, hint });
  const source = rawBrief?.brief && typeof rawBrief.brief === "object" ? rawBrief.brief : rawBrief;
  if (!source || typeof source !== "object" || Array.isArray(source)) throw new Error("El brief debe ser un objeto JSON.");
  const brief = normalizeBrief(source);
  reviewBrief(source, brief, note);
  const format = formatToSpec(brief.format, brief.preset);
  let plan = null;
  try {
    plan = normalizeScriptPlan(rawScript, brief, format);
  } catch (error) {
    note("fix", "SCRIPT_REJECTED", null, error.message, "Sin esto no se puede crear el video.");
  }
  if (plan) {
    const evaluation = evaluatePlan(plan, brief, format);
    for (const issue of evaluation.issues) {
      if (issue.severity === "error") note("fix", issue.code, issue.sceneId, issue.message, "Acórtalo.");
      else if (issue.severity === "warning") note("improve", issue.code, issue.sceneId, issue.message, "");
    }
    if (shot) reviewWhole(undress(plan), note);
    else if (usesThemes(brief)) {
      const look = chooseLook({ brief, plan, history: [] });
      const { plan: dressed } = assignScenes(plan, look, brief);
      const rawScenes = (Array.isArray(rawScript) ? rawScript : rawScript.scenes).filter((scene) => scene && typeof scene === "object");
      const known = new Set(factTexts(source).flatMap(figures));
      plan.scenes.forEach((scene, i) => {
        reviewChanges(rawScenes[i], scene, dressed.scenes[i], look.videoType, note);
        reviewScene({ ...scene, visual: scene.visual || dressed.scenes[i].visual }, brief, known, note);
      });
      reviewWhole(dressed, note);
    }
  }
  notes.sort((a, b) => (a.level === b.level ? 0 : a.level === "fix" ? -1 : 1));
  return { ok: !notes.some((item) => item.level === "fix"), notes, voices: plan ? plan.scenes.map((scene) => scene.voice) : [], questions: plan ? REVIEW_QUESTIONS : [] };
}

/** Plain text, short enough to be read again and again by a small model. */
export function formatReview({ ok, notes, voices, questions }) {
  const list = (level) => notes.filter((item) => item.level === level).map((item, i) => `${i + 1}. ${item.scene ? `[${item.scene}] ` : ""}${item.message}${item.hint ? ` → ${item.hint}` : ""}`);
  const fix = list("fix");
  const improve = list("improve");
  return [
    fix.length ? `CORRIGE (obligatorio)\n${fix.join("\n")}` : "",
    improve.length ? `MEJORA (recomendado)\n${improve.join("\n")}` : "",
    voices.length ? `ASÍ SUENA\n${voices.map((voice) => `- ${voice}`).join("\n")}` : "",
    ok && questions.length ? `ANTES DE CREAR EL VIDEO, CONTESTA POR ESCRITO\n${questions.map((question) => `- ${question}`).join("\n")}` : "",
    ok ? (improve.length ? "Se puede crear, pero conviene mejorarlo antes." : "No encontré problemas medibles. Eso no dice que el guion sea bueno: si una respuesta no te convence, reescríbelo.") : "Todavía no lo crees.",
  ].filter(Boolean).join("\n\n");
}
