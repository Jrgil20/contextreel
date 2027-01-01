import bars from "./bars.js";
import bento from "./bento-grid.js";
import deck from "./card-deck.js";
import diff from "./code-diff.js";
import cta from "./cta.js";
import stack from "./kinetic-stack.js";
import metric from "./metric-impact.js";
import metrics from "./metrics.js";
import muro from "./muro.js";
import notification from "./notification.js";
import pila from "./pila.js";
import rafaga from "./rafaga.js";
import split from "./split-compare.js";
import statement from "./statement.js";
import terminal from "./terminal.js";
import timeline from "./timeline-flow.js";
import tunel from "./tunel.js";
import vacio from "./vacio.js";
import waveform from "./waveform.js";
import phraseFlow from "./phrase-flow.js";
import whisper from "./whisper-line.js";
import breath from "./breath.js";
import verses from "./verses.js";
import softClose from "./soft-close.js";
import cover from "./cover.js";
import chapter from "./chapter.js";
import quote from "./pull-quote.js";
import marked from "./marked-text.js";
import colophon from "./colophon.js";
import splitPanel from "./split-panel.js";
import lineList from "./line-list.js";
import recap from "./recap.js";
import demo from "./demo.js";
import footage from "./footage.js";
import nodeFlow from "./node-flow.js";

export { CTA_STYLES } from "../options.js";

const LIST = [stack, split, metric, notification, bento, diff, timeline, terminal, waveform, statement, deck, cta, pila, vacio, muro, rafaga, tunel, metrics, bars,
  nodeFlow, splitPanel, lineList, recap, phraseFlow, whisper, breath, verses, softClose, cover, chapter, quote, marked, colophon, demo, footage];

/** Every scene archetype by id. */
export const SCENES = Object.freeze(Object.fromEntries(LIST.map((scene) => [scene.id, scene])));
const ALIASES = new Map(LIST.flatMap((scene) => scene.aliases.map((alias) => [alias, scene.id])));

/** Archetype for a `visual.type`, also with the names used before themes existed. */
export function findScene(type) {
  const id = ALIASES.get(type) || type;
  return typeof id === "string" && Object.hasOwn(SCENES, id) ? SCENES[id] : null;
}

export const HOOKS = LIST.filter((scene) => scene.kind === "hook").map((scene) => scene.id);

/** Shortest time a scene needs to be read or to unfold, besides its voice. */
export function sceneMinimum(type) {
  return findScene(type)?.seconds || 0;
}

/** Silence a scene keeps after its voice. */
export function sceneTail(type) {
  return findScene(type)?.tail || 0;
}

/** Validate the `visual` of a script. Returns null when it is not an archetype of the themes. */
export function sanitizeScene(raw) {
  if (!raw || typeof raw !== "object" || raw.type === "metrics" || raw.type === "bars") return null;
  const scene = findScene(raw.type);
  const data = scene?.sanitize(raw);
  return data ? { type: scene.id, ...data } : null;
}
