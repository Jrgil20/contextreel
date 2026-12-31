import { VIDEO_TYPE_IDS } from "../options.js";
import { contrastOf } from "../scenes/define.js";

/**
 * Structure of a video, independent from its colours and its movement. Each type has its own
 * scenes: `openings`, `bodies` and `closings` are the only ones it may use.
 *   free      bodies that work with any sentence, in order of preference
 *   themes    fit with each theme, 0 to 1
 *   motion    default profile, and the exceptions of some themes
 *   head      small text on top: the one of the theme, a magazine folio or nothing
 *   score     kind of soundtrack
 *   effects   loudness of the sound effects
 */
export const VIDEO_TYPES = Object.freeze({
  "product-launch": {
    label: "Lanzamiento",
    openings: ["kinetic-stack", "metric-impact", "notification"],
    bodies: ["terminal", "node-flow", "metric-impact", "kinetic-stack", "waveform", "statement", "pila", "vacio", "muro", "rafaga", "tunel", "metrics", "bars", "demo", "footage"],
    free: ["kinetic-stack", "waveform", "statement"],
    closings: ["search-bar", "repo-card", "command-copy", "minimal-handle"],
    themes: { "terminal-noir": 1, "linear-dark": 0.95, "brutalist-signal": 0.6, "blueprint-tech": 0.8, "kinetic-minimal": 0.5, "swiss-editorial": 0.1 },
    motion: { default: "snappy", "terminal-noir": "terminal-rigid" },
    tones: null, head: "theme", score: "beat", effects: 1,
  },
  "storytelling-personal": {
    label: "Historia personal",
    openings: ["phrase-flow", "breath", "whisper-line"],
    bodies: ["phrase-flow", "whisper-line", "breath", "verses", "footage"],
    free: ["phrase-flow", "whisper-line", "breath"],
    closings: ["soft-close", "minimal-handle"],
    themes: { "kinetic-minimal": 0.9, "swiss-editorial": 0.85, "linear-dark": 0.75, "terminal-noir": 0.15, "brutalist-signal": 0.1, "blueprint-tech": 0.1 },
    motion: { default: "smooth-editorial" },
    tones: { hook: "base", cta: "base", body: ["base"] }, head: "none", score: "piano", effects: 0,
  },
  "explainer-breakdown": {
    label: "Explicativo",
    openings: ["split-panel", "split-compare", "line-list"],
    bodies: ["split-panel", "split-compare", "line-list", "card-deck", "timeline-flow", "bento-grid", "code-diff", "statement", "metrics", "bars", "demo", "footage"],
    free: ["split-panel", "bento-grid", "timeline-flow", "statement"],
    closings: ["recap", "minimal-handle"],
    themes: { "blueprint-tech": 0.95, "kinetic-minimal": 0.85, "linear-dark": 0.85, "swiss-editorial": 0.5, "terminal-noir": 0.5, "brutalist-signal": 0.45 },
    motion: { default: "smooth-editorial", "terminal-noir": "terminal-rigid", "blueprint-tech": "terminal-rigid", "brutalist-signal": "snappy" },
    tones: null, head: "theme", score: "pulse", effects: 0.7,
  },
  "editorial-essay": {
    label: "Ensayo",
    openings: ["cover", "pull-quote", "marked-text"],
    bodies: ["chapter", "pull-quote", "marked-text", "footage"],
    free: ["marked-text", "chapter", "pull-quote"],
    closings: ["colophon", "minimal-handle"],
    themes: { "swiss-editorial": 1, "brutalist-signal": 0.3, "kinetic-minimal": 0.6, "linear-dark": 0.4, "terminal-noir": 0.2, "blueprint-tech": 0.2 },
    motion: { default: "smooth-editorial", "brutalist-signal": "snappy", "terminal-noir": "terminal-rigid" },
    tones: { hook: "base", cta: "base", body: ["base"] }, head: "folio", score: "piano", effects: 0.25,
  },
});

/** Scene archetypes a type may use. `cta` depends on its variant. */
export function allows(typeId, visual) {
  const { openings, bodies, closings } = VIDEO_TYPES[typeId];
  if (visual.type === "cta") return closings.includes(visual.variant || "search-bar");
  return openings.includes(visual.type) || bodies.includes(visual.type) || closings.includes(visual.type);
}

/** Words that reveal the intention of a text. Matched without accents. */
const CLUES = {
  "product-launch": /\b(lanz\w+|launch\w*|nuev[oa]s?|new|present\w+|introducing|version|release|open source|codigo abierto|github|repositorio|repo|instal\w+|install|npx|npm|cli|comando|command|terminal|api|app|aplicacion|herramienta|tool|producto|product|demo|descarg\w+|download|gratis|free|startup|arquitectura|architecture|backend|disponible|available)\b/g,
  "storytelling-personal": /\b(yo|mi|mis|my|gracias|thank\w*|agradec\w+|ano nuevo|new year|fin de ano|(?:se acaba|cerr\w+|termina) el (?:ano|20\d\d)|recuerd\w+|remember|historia|story|aprendi|learned|empece|empezo|vida|life|famili\w+|amig\w+|friends?|siento|sentimental|reflexion\w*|miedo|sueno\w*|carta|universidad|feliz|extran\w+|llore|infancia|personal)\b/g,
  "explainer-breakdown": /\b(como|how|pasos?|steps?|guia|guide|tutorial|aprende|learn|explica\w*|explain\w*|diferencias?|difference\w*|vs|versus|antes|before|ahora|despues|after|comparativa|compar\w+|que es|what is|errores|mistakes|trucos?|tips|claves|ejemplo\w*|example\w*|configur\w+|funciona\w*|works?|primero|segundo|cuando usar|when to)\b/g,
  "editorial-essay": /\b(opinion\w*|creo|i think|pienso|hot take|ensayo|essay|analisis|analysis|critica\w*|problema|problem|nadie habla|nobody talks|mito|myth|mentira|lie|sobrevalorad\w+|overrated|deberia\w*|should|futuro|future|industria|industry|cultura|culture|argument\w*|tesis|debate|polemica|sociedad|society|dejemos|obsesion\w*)\b/g,
};
const TONE = { didactico: { "explainer-breakdown": 1.5 }, energico: { "product-launch": 0.8 }, profesional: { "product-launch": 0.3, "editorial-essay": 0.3 }, cercano: { "storytelling-personal": 0.3 } };
const MOOD = { hype: { "product-launch": 1.5 }, technical: { "product-launch": 0.7, "explainer-breakdown": 0.7 }, editorial: { "storytelling-personal": 0.8, "editorial-essay": 0.9 }, minimal: { "storytelling-personal": 0.6, "explainer-breakdown": 0.6 } };
const simple = (text) => String(text || "").replaceAll("*", "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Local classifier of intention: works without a language model. The scenes an author drew by hand
 * weigh the most, because the type has to fit them and not the other way round.
 */
export function readVideoType(brief, scenes = []) {
  if (VIDEO_TYPE_IDS.includes(brief.videoType)) return { id: brief.videoType, forced: true, scores: {} };
  const parts = [brief.title, brief.title, brief.bigIdea, brief.goal, brief.cta, ...(brief.keyPoints || []), String(brief.context || "").slice(0, 2000), ...scenes.map((scene) => `${scene.headline} ${scene.voice}`)];
  const text = simple(parts.join(" \n "));
  const drawn = scenes.map((scene) => scene.visual).filter((visual) => visual && !visual.auto && visual.type !== "cta");
  const contrasts = [brief.title, brief.bigIdea, ...(brief.keyPoints || [])].filter((line) => contrastOf(line)).length;
  const scores = {};
  for (const id of VIDEO_TYPE_IDS) {
    const found = new Map();
    for (const [word] of text.matchAll(CLUES[id])) found.set(word, (found.get(word) || 0) + 1);
    scores[id] = [...found.values()].reduce((sum, times) => sum + Math.sqrt(times), 0) + (TONE[brief.tone]?.[id] || 0) + (MOOD[brief.mood]?.[id] || 0);
    if (VIDEO_TYPES[id].closings.includes(brief.ctaStyle)) scores[id] += 2;
    scores[id] += drawn.filter((visual) => allows(id, visual)).length * 3;
  }
  scores["explainer-breakdown"] += 0.4 + contrasts * 2; // also the safest choice for a text without clues
  if (/`[^`\n]{3,}`/.test(parts.join("\n"))) scores["product-launch"] += 1.5;
  const id = VIDEO_TYPE_IDS.reduce((a, b) => (scores[b] > scores[a] ? b : a));
  return { id, forced: false, scores };
}

export function motionFor(brief, typeId, themeId, suggested = null) {
  if (brief.motionProfile && brief.motionProfile !== "auto") return brief.motionProfile;
  const { motion } = VIDEO_TYPES[typeId];
  return suggested || motion[themeId] || motion.default;
}
