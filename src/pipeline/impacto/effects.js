import { shortenText, wordCount } from "../quality.js";

/** Scene effects that only the `impacto` style can draw. */
export const EFFECTS = ["golpe", "pila", "vacio", "muro", "rafaga", "onda", "tunel", "buscar"];
const LISTS = { pila: [2, 5, 34], muro: [6, 40, 30], rafaga: [2, 5, 14] };

const text = (value, max) => shortenText(String(value ?? "").replace(/\s+/g, " ").trim(), max);

/** Validate the `visual` of an `impacto` scene. Returns null when it is not one of its effects. */
export function sanitizeEffect(raw) {
  if (!raw || typeof raw !== "object" || !EFFECTS.includes(raw.type)) return null;
  const effect = { type: raw.type };
  if (LISTS[raw.type]) {
    const [min, max, chars] = LISTS[raw.type];
    const items = (Array.isArray(raw.items) ? raw.items : [])
      .slice(0, max)
      .map((item) => {
        const source = item && typeof item === "object" ? item : { text: item };
        const tag = text(source.tag, 30);
        return { text: text(source.text, chars), ...(tag ? { tag } : {}) };
      })
      .filter((item) => item.text);
    if (items.length < min) throw new Error(`El efecto «${raw.type}» necesita al menos ${min} elementos en "items".`);
    effect.items = items;
  }
  if (raw.type === "muro") {
    effect.value = text(raw.value, 5);
    effect.label = text(raw.label, 16);
  }
  if (raw.type === "pila") effect.label = text(raw.label, 24);
  if (raw.type === "buscar") {
    effect.query = text(raw.query, 40);
    effect.button = text(raw.button, 22);
  }
  if (raw.exit === "derrumbe" && raw.type === "golpe") effect.exit = "derrumbe";
  return effect;
}

/** Effect for scenes without one, so any brief gets variety and never repeats two in a row. */
export function defaultEffect(scene, index, total) {
  if (index === 0) return { type: "golpe", exit: "derrumbe" };
  if (index === total - 1) return { type: "buscar", query: "", button: "" };
  const type = ["vacio", "onda", "golpe", "tunel", "onda", "golpe"][(index - 1) % 6];
  // Long captions would cover the frames of the tunnel.
  return { type: type === "tunel" && wordCount(scene.voice) > 8 ? "golpe" : type };
}
