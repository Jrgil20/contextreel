import { estimatePlanDuration } from "../quality.js";
import { clean, contrastOf, isRepo, repoOf } from "../scenes/define.js";
import { SCENES } from "../scenes/index.js";
import { MOTION_IDS } from "../options.js";
import { findTheme, MOODS, THEMES } from "../themes/index.js";
import { LOOKBACK } from "./render-history.js";
import { seeded } from "./music.js";
import { allows, motionFor, readVideoType, VIDEO_TYPES } from "./video-types.js";

/** Words that reveal what a script is about. Matched without accents. */
const CLUES = {
  technical: /\b(api|codigo|code|software|program\w*|desarroll\w*|developer\w*|arquitectura|architecture|backend|frontend|servidor\w*|server\w*|base de datos|database|deploy\w*|despleg\w*|docker|kubernetes|git|github|repositorio|repo|terminal|cli|script\w*|framework|typescript|javascript|python|algoritm\w*|algorithm\w*|pipeline|compilador|bug\w*|debug\w*|modelo\w*|ia|ai|llm|agente\w*|datos|data|red|cache|latencia|seguridad|open source|codigo abierto)\b/g,
  editorial: /\b(historia\w*|story|opinion\w*|aprend\w*|learned|creo|pienso|siento|vida|life|recuerd\w*|empez\w*|empece|reflexion\w*|ensayo|libro\w*|book\w*|cultura|arte|escrib\w*|carta|leccion\w*|lesson\w*|por que|why|yo|me|mi|mis|persona\w*|universidad|uni|error\w*|fracas\w*)\b/g,
  hype: /\b(gratis|free|nuevo|nueva|new|lanza\w*|launch\w*|ya|ahora|now|increible\w*|brutal\w*|reto|challenge|oferta|descuento|viral|rapido|fast|hoy|today|ultima\w*|nadie|nunca|jamas|gana\w*|sorteo|atencion|explota\w*)\b/g,
  minimal: /\b(producto\w*|product\w*|disen\w*|design\w*|simple\w*|sencill\w*|marca|brand|presenta\w*|introducing|elegante|calma|menos|less|esencial|experiencia|minimal\w*|premium|servicio|clientes?)\b/g,
};
const TONE_MOOD = { energico: { hype: 2 }, didactico: { technical: 1 }, profesional: { minimal: 1, technical: 0.5 }, cercano: { editorial: 0.6 } };
/** A style chosen before themes existed still tips the balance. */
const STYLE_HINT = { impacto: "brutalist-signal", nocturno: "linear-dark", papel: "swiss-editorial", menta: "terminal-noir", coral: "brutalist-signal" };
const PENALTY = [Infinity, 0.25, 0.12];

const simple = (text) => String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Share of each mood in the content, adding up to 1. An explicit `mood` in the brief dominates. */
export function readMood(brief, plan) {
  const text = simple([brief.title, brief.bigIdea, brief.goal, brief.audience, ...(brief.keyPoints || []), String(brief.context || "").slice(0, 2000), ...plan.scenes.map((scene) => `${scene.headline} ${scene.voice}`)].join(" \n "));
  const scores = Object.fromEntries(MOODS.map((mood) => [mood, 0.4 + Math.sqrt((text.match(CLUES[mood]) || []).length) + (TONE_MOOD[brief.tone]?.[mood] || 0)]));
  // Code shown on screen says more than any word.
  if (plan.scenes.some((scene) => ["terminal", "code-diff"].includes(scene.visual?.type))) scores.technical += 1;
  if (MOODS.includes(brief.mood)) scores[brief.mood] += 12;
  // Squared so that the leading mood decides instead of an average of all four.
  const total = MOODS.reduce((sum, mood) => sum + scores[mood] ** 2, 0);
  return Object.fromEntries(MOODS.map((mood) => [mood, scores[mood] ** 2 / total]));
}

const affinity = (moods, weights) => MOODS.reduce((sum, mood) => sum + (moods[mood] || 0) * weights[mood], 0);
const best = (options) => options.reduce((a, b) => (b.score > a.score ? b : a));

function chooseTheme(brief, weights, recent, typeId, suggested) {
  if (findTheme(brief.theme)) return brief.theme;
  const options = Object.values(THEMES)
    .map((theme) => ({
      id: theme.id,
      score: affinity(theme.moods, weights) * 0.6 + VIDEO_TYPES[typeId].themes[theme.id] * 0.5 + (suggested === theme.id ? 0.3 : 0) + (STYLE_HINT[brief.style] === theme.id ? 0.08 : 0) - recent.reduce((sum, entry, i) => sum + (entry.theme === theme.id ? PENALTY[i] : 0), 0),
    }))
    .filter((option) => option.score > -Infinity);
  return best(options).id;
}

function factsOf(plan, brief) {
  const body = plan.scenes.slice(1, -1);
  return { points: body.length, outline: body.map(({ id, headline }) => ({ id, headline })), brand: brief.brand?.name || "ContextReel", es: brief.language !== "en" };
}

const derive = (type, scene, facts) => {
  const data = SCENES[type].derive(scene, facts);
  return data && { type, ...data, auto: true };
};
const chosen = (scene) => (scene?.visual && !scene.visual.auto ? scene.visual : null);

function closing(brief, scene) {
  const own = chosen(scene);
  const query = own?.query || "";
  return isRepo(query) ? query : repoOf(brief.cta, brief.brand?.handle, brief.goal, brief.bigIdea, ...(brief.keyPoints || []), brief.context);
}

/**
 * Decide the look of a video from its content and from the last renders. Whatever the author fixed
 * in the brief or in the script is respected; the rest never repeats the previous video.
 */
export function chooseLook({ brief, plan, history = [] }) {
  const recent = history.slice(-LOOKBACK).reverse();
  const [previous] = recent;
  const weights = readMood(brief, plan);
  const mood = MOODS.reduce((a, b) => (weights[b] > weights[a] ? b : a));
  // A fixed type wins, then what the writer of the script understood, then the local classifier.
  const art = plan.art || {};
  const reading = readVideoType(brief, plan.scenes);
  const drawn = plan.scenes.some((scene) => scene.visual && !scene.visual.auto);
  const videoType = reading.forced || drawn || !VIDEO_TYPES[art.videoType] ? reading.id : art.videoType;
  const kind = VIDEO_TYPES[videoType];
  const themeId = chooseTheme(brief, weights, recent, videoType, art.theme);
  const motionProfile = motionFor(brief, videoType, themeId, MOTION_IDS.includes(art.motionProfile) ? art.motionProfile : null);
  const theme = THEMES[themeId];
  const notes = [];
  const facts = factsOf(plan, brief);
  const random = seeded(`${brief.title}|${brief.bigIdea}|${history.length}`);

  const first = plan.scenes[0];
  // A comparison right after the hook needs the split screen for itself.
  const compares = kind.bodies.includes("split-compare") && plan.scenes[1] && !chosen(plan.scenes[1]) && contrastOf(plan.scenes[1].headline, plan.scenes[1].body);
  let hookType = chosen(first)?.type;
  if (hookType && reading.forced && !allows(videoType, chosen(first))) hookType = null;
  if (!hookType) {
    const options = kind.openings.filter((id) => id !== previous?.hookType)
      .map((id) => ({ id, visual: derive(id, first, facts) }))
      .filter((option) => option.visual)
      // Split screen only appears when the author wrote a contrast, so it deserves priority.
      .map((option) => ({ ...option, score: affinity(SCENES[option.id].moods, weights) + (option.id === "split-compare" ? (contrastOf(first.headline, first.voice) ? 0.5 : 0.15) : option.visual.label === "" ? 0.3 : 0) - (videoType === "product-launch" && option.visual.label ? 0.3 : 0) - (compares && SCENES[option.id].composition === "split" ? 1 : 0) - (recent.some((entry) => entry.hookType === option.id) ? 0.25 : 0) + random() * 0.15 }));
    // A script without points has nothing to announce: a plain sentence opens it.
    hookType = options.length ? best(options).id : kind.free.find((id) => id !== previous?.hookType && derive(id, first, facts)) || "statement";
  } else if (hookType === previous?.hookType) notes.push(`El guion fija la misma apertura que el video anterior (${hookType}).`);

  const lastScene = plan.scenes.at(-1);
  const own = chosen(lastScene);
  const repo = closing(brief, lastScene);
  const endings = kind.closings;
  let ctaStyle = brief.ctaStyle && brief.ctaStyle !== "auto" ? brief.ctaStyle : own?.variant || null;
  if (ctaStyle && !endings.includes(ctaStyle) && (reading.forced || !own)) {
    notes.push(`El cierre «${ctaStyle}» no pertenece al tipo de video ${videoType}; se usa otro.`);
    ctaStyle = null;
  }
  if (["repo-card", "command-copy"].includes(ctaStyle) && !repo && !own?.command) {
    notes.push(`El cierre «${ctaStyle}» necesita una dirección de GitHub en el brief o en el guion; se usa otro.`);
    ctaStyle = null;
  }
  if (own && own.type !== "cta" && !(reading.forced && !allows(videoType, own))) ctaStyle = null;
  else if (!ctaStyle) {
    const options = endings.filter((id) => id !== previous?.ctaType && (id !== "recap" || facts.points >= 2) && (repo || !["repo-card", "command-copy"].includes(id)))
      .map((id) => ({ id, score: ({ "search-bar": 0.5 + 0.2 * weights.hype, "repo-card": 0.5, "command-copy": 0.6 + 0.5 * weights.technical, "minimal-handle": 0.4 + 0.5 * (weights.minimal + weights.editorial) }[id] ?? 1.1) - (recent.some((entry) => entry.ctaType === id) ? 0.3 : 0) + random() * 0.1 }));
    // Two scenes have nothing to recap: a plain goodbye always works, even twice.
    ctaStyle = options.length ? best(options).id : "minimal-handle";
  } else if (ctaStyle === previous?.ctaType) notes.push(`El brief o el guion fijan el mismo cierre que el video anterior (${ctaStyle}).`);

  const { allowed, default: preferred } = theme.subtitleStyle;
  const subtitleStyle = preferred !== previous?.subtitleStyle ? preferred : allowed.find((id) => id !== preferred) || preferred;
  return { videoType, typeForced: reading.forced, motionProfile, theme: themeId, automatic: !findTheme(brief.theme), mood, weights, hookType, ctaType: ctaStyle || own?.type || endings[0], ctaStyle, repo, subtitleStyle, recentScenes: previous?.sceneTypes || [], seed: history.length, notes };
}

/** Same data in another archetype, so a repeated panel changes its look without losing content. */
function convert(visual, avoid, typeId = null) {
  const items = visual.items || [];
  const list = items.map((item) => (item.value !== undefined ? { text: item.display || item.value, tag: item.label } : item.text ? { text: item.text, tag: item.tag } : null)).filter(Boolean);
  const lines = visual.type === "terminal" ? items.map((item) => item.text) : visual.type === "code-diff" ? items.map((item) => `${{ add: "+ ", del: "- ", ctx: "" }[item.kind]}${item.text}`) : null;
  const options = lines ? [["code-diff", { title: visual.title, lines }], ["terminal", { title: visual.title, lines }], ["split-panel", { lines }], ["line-list", { items: lines }]] : [["card-deck", { items: list }], ["timeline-flow", { items: list }], ["bento-grid", { items: list }], ["node-flow", { items: list }], ["line-list", { items: list }], ["pila", { items: list }], ["split-panel", { items: list }]];
  for (const [type, raw] of options) {
    if (clashes(type, avoid) || (typeId && !VIDEO_TYPES[typeId].bodies.includes(type)) || (raw.items && raw.items.length > { "bento-grid": 4, "split-panel": 4, "line-list": 6 }[type] || raw.items?.length > 6)) continue;
    try {
      const data = SCENES[type].sanitize(raw);
      if (data) return { type, ...data, auto: true, ...(!visual.auto || visual.adapted ? { adapted: true } : {}) };
    } catch {
      // it does not fit here either
    }
  }
  return null;
}

/** Two scenes in a row need another archetype and another way of dividing the screen. */
const clashes = (type, avoid) => avoid.some((other) => other && (other === type || SCENES[other].composition === SCENES[type].composition));
const listed = (visual) => (visual.items || []).map((item) => item.text).join("|");
const hasData = (visual) => Boolean(visual?.items || visual?.value || visual?.left);

/**
 * Give every scene its archetype. It can run again after the script is shortened: only the choices
 * of the author survive, the automatic ones are made again.
 */
export function assignScenes(input, look, brief) {
  const plan = structuredClone(input);
  const { scenes } = plan;
  const kind = VIDEO_TYPES[look.videoType];
  const facts = factsOf(plan, brief);
  const random = seeded(`${brief.title}|escenas|${look.seed}`);
  const changes = [];
  // A type fixed in the brief is a contract: what does not belong to it is drawn in another way.
  const foreign = new Map();
  for (const scene of scenes) {
    if (scene.visual?.auto) delete scene.visual;
    else if (scene.visual && look.typeForced && !allows(look.videoType, scene.visual)) {
      foreign.set(scene.id, scene.visual);
      delete scene.visual;
    }
  }
  const lastIndex = scenes.length - 1;

  const first = scenes[0];
  if (!first.visual) first.visual = derive(look.hookType, first, facts) || derive("statement", first, facts);
  const last = scenes[lastIndex];
  if (!last.visual && SCENES[look.ctaStyle]) last.visual = derive(look.ctaStyle, last, facts) || { type: "cta", variant: "minimal-handle", query: brief.brand?.handle || brief.brand?.name || "", button: "", command: "", language: "", text: "", auto: true };
  else if (!last.visual || last.visual.type === "cta") {
    const own = last.visual || {};
    last.visual = {
      type: "cta", button: "", command: "", language: "", ...own, variant: look.ctaStyle || own.variant || "search-bar",
      query: own.query || look.repo || brief.brand?.handle || brief.brand?.name || "",
      text: own.text || (look.ctaStyle === "repo-card" && brief.bigIdea !== brief.title ? clean(brief.bigIdea, 100) : ""),
      ...(last.visual ? {} : { auto: true }),
    };
  }

  const used = new Map();
  const count = (type) => used.set(type, (used.get(type) || 0) + 1);
  const pick = (scene, avoid) => {
    const options = Object.values(SCENES)
      .filter((item) => kind.bodies.includes(item.id) && !clashes(item.id, avoid))
      .map((item) => ({ item, fit: affinity(item.moods, look.weights) }))
      .filter(({ item, fit }) => fit > 0.2 || kind.free.includes(item.id))
      .map(({ item, fit }) => ({ visual: derive(item.id, scene, facts), score: fit * 0.6 + (kind.free.includes(item.id) ? 0 : 0.35) - (used.get(item.id) || 0) * 0.8 - (look.recentScenes.includes(item.id) ? 0.6 : 0) + (item.id === "split-compare" ? 0.5 : 0) + random() * 0.2 }))
      // The table of contents is shown once, not again in the middle of the video.
      .map((option) => ({ ...option, score: option.score - (option.visual?.items && listed(option.visual) === listed(first.visual) ? 1 : 0) }))
      .filter((option) => option.visual);
    return options.length ? best(options).visual : null;
  };
  const fallback = (scene, avoid) => kind.free.filter((type) => !clashes(type, avoid)).map((type) => derive(type, scene, facts)).find(Boolean)
    // Nothing is left that avoids everything: the scene before is the one that cannot be repeated.
    || kind.bodies.filter((type) => !clashes(type, avoid.slice(0, 1))).map((type) => derive(type, scene, facts)).find(Boolean) || { type: kind.free[0], auto: true };
  const replace = (scene, avoid, why) => {
    const before = scene.visual;
    scene.visual = (hasData(before) && (convert(before, avoid, look.videoType) || (look.typeForced || (before.auto && !before.adapted) ? null : convert(before, avoid)))) || pick(scene, avoid) || fallback(scene, avoid);
    changes.push({ code: "ARCHETYPE_VARIED", action: "vary_archetype", target: scene.id, detail: `La escena ${scene.id} pasó de «${before.type}» a «${scene.visual.type}» ${why}.` });
  };

  count(first.visual.type);
  for (let i = 1; i < lastIndex; i += 1) {
    const scene = scenes[i];
    const before = scenes[i - 1].visual.type;
    const after = i + 1 <= lastIndex ? scenes[i + 1].visual?.type : null;
    if (foreign.has(scene.id)) {
      scene.visual = foreign.get(scene.id);
      replace(scene, [before, after], `porque no pertenece al tipo de video ${look.videoType}`);
    } else if (!scene.visual) scene.visual = pick(scene, [before, after]) || fallback(scene, [before, after]);
    else if (clashes(scene.visual.type, [before])) replace(scene, [before, after], "para no repetir la misma composición seguida");
    count(scene.visual.type);
  }
  if (lastIndex > 0 && clashes(last.visual.type, [scenes[lastIndex - 1].visual.type])) replace(last, [scenes[lastIndex - 1].visual.type, last.visual.type], "para no repetir la misma composición seguida");

  const distinct = () => new Set(scenes.map((scene) => scene.visual.type));
  // Keep a change only when it really adds an archetype of this type; some types have few of them.
  const enrich = (i) => {
    const before = scenes[i].visual;
    const size = distinct().size;
    const logged = changes.length;
    replace(scenes[i], [scenes[i - 1].visual.type, ...distinct()], "para que el video use al menos 4 arquetipos");
    const type = scenes[i].visual.type;
    if (distinct().size > size && (allows(look.videoType, scenes[i].visual) || (!look.typeForced && scenes[i].visual.adapted)) && !clashes(type, [scenes[i - 1].visual.type, scenes[i + 1].visual.type])) return;
    scenes[i].visual = before;
    changes.length = logged;
  };
  // Four archetypes at least when the video is long enough to look monotonous.
  if (scenes.length >= 4 && estimatePlanDuration(plan, { language: brief.language }) > 13) {
    for (let i = lastIndex - 1; i > 0 && distinct().size < 4; i -= 1) {
      const type = scenes[i].visual.type;
      if (scenes.filter((scene) => scene.visual.type === type).length > 1) enrich(i);
    }
    // Two alternating panels: free the first repeated one that is left.
    for (let i = 1; i < lastIndex && distinct().size < 4; i += 1) {
      const rest = scenes.filter((_, k) => k !== i).map((scene) => scene.visual.type);
      if (rest.includes(scenes[i].visual.type)) enrich(i);
    }
  }
  return { plan, changes };
}

/** What the history keeps about a finished video. */
export function lookRecord(look, plan) {
  return { videoType: look.videoType, motionProfile: look.motionProfile, theme: look.theme, hookType: plan.scenes[0].visual.type, ctaType: look.ctaStyle || plan.scenes.at(-1).visual.type, subtitleStyle: look.subtitleStyle, sceneTypes: plan.scenes.map((scene) => scene.visual.type) };
}

