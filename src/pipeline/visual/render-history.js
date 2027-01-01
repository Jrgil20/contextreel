import fs from "node:fs";
import path from "node:path";
import { writeJsonFile } from "../store.js";

const KEEP = 50;
/** Videos the art director looks back at. */
export const LOOKBACK = 3;

/** Inside the data folder, the only one that the isolated mode can write. */
export function historyFile(runtime) {
  return path.join(runtime.dataDir, ".contextreel", "render-history.json");
}

const isEntry = (item) => Boolean(item) && typeof item === "object" && typeof item.theme === "string" && Array.isArray(item.sceneTypes);

/** Oldest first. A missing or damaged file is an empty history: it must never stop a video. */
export function readHistory(runtime) {
  try {
    const data = JSON.parse(fs.readFileSync(historyFile(runtime), "utf8"));
    return Array.isArray(data) ? data.filter(isEntry).slice(-KEEP) : [];
  } catch {
    return [];
  }
}

export function recordRender(runtime, { videoType, motionProfile, theme, hookType, ctaType, subtitleStyle, sceneTypes }, now = new Date()) {
  const entry = { timestamp: now.toISOString(), ...(videoType ? { videoType, motionProfile } : {}), theme, hookType, ctaType, subtitleStyle, sceneTypes };
  writeJsonFile(historyFile(runtime), [...readHistory(runtime), entry].slice(-KEEP));
  return entry;
}
