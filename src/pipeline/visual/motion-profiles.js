import { MOTION_IDS } from "../options.js";

/**
 * Physics of a video, independent from its colours. `curve` is a cubic-bezier or "steps";
 * `rigid` removes every scale and rotation, so things only move along the X and Y axes.
 */
export const MOTION_PROFILES = Object.freeze({
  snappy: { curve: [0.1, 1, 0.2, 1], duration: 0.13, transitionStyle: "cut", entrance: "snap", energy: 0.35, rigid: false },
  "smooth-editorial": { curve: [0.22, 1, 0.36, 1], duration: 0.9, transitionStyle: "reveal", entrance: "mask", energy: 0, rigid: false, depth: false, celebrate: false },
  "terminal-rigid": { curve: "steps", duration: 0.24, transitionStyle: "scroll", entrance: "type", energy: 0, rigid: true, depth: false, celebrate: false },
});

/** The same theme with another way of moving. */
export function withMotion(theme, id) {
  if (!MOTION_IDS.includes(id)) throw new Error(`Perfil de movimiento desconocido: ${id}. Disponibles: ${MOTION_IDS.join(", ")}.`);
  return id === "theme" ? theme : { ...theme, motion: { ...theme.motion, ...MOTION_PROFILES[id], profile: id } };
}
