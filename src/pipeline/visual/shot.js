/**
 * Continuous shot: the author draws the whole video in one file (`plano.js`) and ContextReel gives
 * the voice, the beat, the moment of every word, the sound, the render and the controls.
 *
 * `plano.js` is code, so it can only come from the command line, never from a brief, a script or the
 * local server. It runs inside the page of the composition, without network.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml } from "../composition.js";
import { shortenText } from "../quality.js";
import { fontsOf, writeSound } from "./compose.js";
import { FX_TYPES, seeded } from "./music.js";
import { alignWords, plain } from "./voice-sync.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = fs.readFileSync(path.join(HERE, "shot-kit.js"), "utf8");
const VOICE_LEAD = 0.1;
const ENTRY = "plano.js";
const FILES = /\.(m?js|json|png|jpe?g|webp|svg|woff2?|glb|bin)$/i;
const MAX_FILES = 200;
const MAX_BYTES = 60 * 1024 * 1024;
const MAX_SOUNDS = 120;
const SCORES = ["beat", "pulse", "piano"];
// Only the files of the composition: no remote scripts, images or requests.
const POLICY = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:";

const clean = (value) => JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");

/** Regular files of the folder, without following links: it may come from someone else. */
export function shotFiles(dir) {
  if (!fs.existsSync(path.join(dir, ENTRY))) throw new Error(`Falta ${ENTRY} en ${dir}. Guía: docs/PLANO-CONTINUO.md.`);
  const files = [];
  let bytes = 0;
  const visit = (folder, relative) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const name = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) visit(path.join(folder, entry.name), name);
      else if (entry.isFile() && FILES.test(entry.name)) {
        files.push(name);
        bytes += fs.statSync(path.join(folder, entry.name)).size;
      }
      if (files.length > MAX_FILES || bytes > MAX_BYTES) throw new Error(`La carpeta del plano supera ${MAX_FILES} archivos o 60 MB. Deja solo lo que usa.`);
    }
  };
  visit(dir, "");
  if (!files.includes(ENTRY)) throw new Error(`${ENTRY} debe ser un archivo, no un enlace.`);
  return files;
}

/** The scenes of a shot keep only what is said: they are one drawing, not several archetypes. */
export function undress(plan) {
  return {
    ...plan,
    scenes: plan.scenes.map(({ visual: _visual, ...scene }, i, all) => ({ ...scene, role: i === all.length - 1 ? "cta" : i ? "point" : "intro" })),
  };
}

/** Words with their moment, in seconds of the video. */
export function shotScenes(timeline, voices = {}) {
  return timeline.scenes.map((scene) => {
    const speech = scene.audioDuration || scene.end - scene.start - VOICE_LEAD - 0.12;
    const words = alignWords(scene.voice, speech, voices[scene.id]?.envelope).map((word) => ({
      t: word.t, key: plain(word.t), start: Number((scene.start + VOICE_LEAD + word.start).toFixed(3)), end: Number((scene.start + VOICE_LEAD + word.end).toFixed(3)),
    }));
    return { id: scene.id, start: scene.start, end: scene.end, headline: scene.headline.replaceAll("*", ""), words };
  });
}

/** Moment of a word of a scene; the start of the scene when no word is given. */
function momentOf(scenes, { scene: id, word, nth = 1 }, where) {
  const scene = scenes.find((item) => item.id === id);
  if (!scene) throw new Error(`${where}: no existe la escena «${id}».`);
  if (word === undefined) return scene.start;
  const found = scene.words.filter((item) => item.key === plain(String(word)))[nth - 1];
  if (!found) throw new Error(`${where}: la voz de ${id} no dice «${word}»${nth > 1 ? ` ${nth} veces` : ""}.`);
  return found.start;
}

/**
 * Optional `sound` of the script: { score, drop, hits: [{ scene, word, type, gain, length, after }], mute: [{ scene, word }] }.
 * Data, not code: unknown names stop the video instead of being ignored.
 */
export function readSound(raw, scenes, total) {
  const sound = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const score = sound.score ?? "beat";
  if (!SCORES.includes(score)) throw new Error(`sound.score debe ser ${SCORES.join(", ")}.`);
  const list = (value, name) => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > MAX_SOUNDS) throw new Error(`sound.${name} debe ser una lista de hasta ${MAX_SOUNDS} elementos.`);
    return value;
  };
  const hits = list(sound.hits, "hits").map((hit, i) => {
    const where = `sound.hits[${i}]`;
    if (!FX_TYPES.includes(hit?.type)) throw new Error(`${where}: «${hit?.type}» no es un sonido. Usa uno de: ${FX_TYPES.join(", ")}.`);
    const number = (key, fallback, low, high) => {
      const value = hit[key] ?? fallback;
      if (!Number.isFinite(value) || value < low || value > high) throw new Error(`${where}.${key} debe estar entre ${low} y ${high}.`);
      return value;
    };
    const length = number("length", 1, 0.3, 4);
    // A riser announces its moment, so it ends there.
    const t = momentOf(scenes, hit, where) + number("after", 0, -4, 20) - (hit.type === "subida" ? length : 0);
    return { t: Math.max(0, Math.min(total, t)), type: hit.type, gain: number("gain", 1, 0, 2), length };
  });
  // Every change of scene is heard unless the author composed it.
  const auto = scenes.slice(1).flatMap(({ start }) => [{ t: start - 0.22, type: "paso", gain: 0.5 }, { t: start, type: "golpe", gain: 0.7 }]);
  const sounds = [...(hits.length ? hits : auto), ...(hits.length ? [] : [{ t: 0.03, type: "impacto", gain: 0.8 }])].sort((a, b) => a.t - b.t);
  const mutes = list(sound.mute, "mute").map((item, i) => {
    const from = momentOf(scenes, item || {}, `sound.mute[${i}]`);
    return [from, scenes.find((scene) => scene.id === item.scene).end];
  });
  const drop = sound.drop === undefined ? scenes[Math.min(1, scenes.length - 1)].start : momentOf(scenes, sound.drop, "sound.drop");
  return { score, sounds, mutes, drop: Math.round(drop * 2) / 2 };
}

export async function writeShot(runtime, compositionDir, { brief, timeline, theme, format, projectId, voices, shotDir, sound }, limits = {}) {
  const scenes = shotScenes(timeline, voices);
  const total = Number(timeline.totalDuration.toFixed(2));
  const audio = readSound(sound, scenes, total);
  const assets = path.join(compositionDir, "assets");
  const out = path.join(assets, "plano");
  fs.rmSync(out, { recursive: true, force: true });
  for (const name of shotFiles(shotDir)) {
    fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
    fs.copyFileSync(path.join(shotDir, name), path.join(out, name));
  }
  const fonts = fontsOf(theme);
  fs.mkdirSync(path.join(assets, "fonts"), { recursive: true });
  for (const font of fonts) fs.copyFileSync(path.join(HERE, "fonts", `${font}.woff2`), path.join(assets, "fonts", `${font}.woff2`));
  if (!runtime.tools.gsapPath) throw new Error("No se encontró gsap.min.js; reinstala con `pnpm install`.");
  fs.copyFileSync(runtime.tools.gsapPath, path.join(assets, "gsap.min.js"));
  const { hasMix } = await writeSound(runtime, compositionDir, { timeline, brief, voices, voiceLead: VOICE_LEAD, ...audio }, limits);

  const scale = brief.resolution === "1080p" ? 1.5 : 1;
  const data = {
    W: Math.round(format.width * 1.5), H: Math.round(format.height * 1.5), total, beat: 0.5, scenes,
    seed: 1 + Math.floor(seeded(`${brief.title}|${brief.bigIdea}`)() * 2147483000),
    palette: theme.palette, brand: brief.brand?.name || "", handle: brief.brand?.handle || "",
    fonts: Object.fromEntries(["display", "emphasis", "body", "mono"].map((role) => [role, `cr-${theme.typography[`${role}Font`]}`])),
  };
  // data-hold: HyperFrames cannot see what moves inside a canvas; motion-check.js measures it in the MP4.
  const html = `<!doctype html>
<html lang="${brief.language === "en" ? "en" : "es"}" data-resolution="${format.id}">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />
    <meta name="viewport" content="width=${format.width}, height=${format.height}" />
    <title>${escapeHtml(shortenText(brief.title, 80))}</title>
    <script src="assets/gsap.min.js"></script>
    <style>
${fonts.map((font) => `@font-face{font-family:"cr-${font}";src:url(assets/fonts/${font}.woff2) format("woff2");font-display:block}`).join("\n")}
html,body{margin:0;width:${format.width}px;height:${format.height}px;overflow:hidden;background:${theme.palette.bg}}
#root{position:relative;width:100%;height:100%;overflow:hidden}
#plano{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="contextreel" data-start="0" data-duration="${total}" data-width="${format.width}" data-height="${format.height}" data-fps="30">
      <canvas id="plano" width="${data.W}" height="${data.H}" data-layout-ignore data-hold></canvas>
${hasMix ? `      <audio id="mix" class="clip" src="assets/audio/mezcla.wav" data-start="0" data-duration="${total}" data-track-index="1" data-volume="1"></audio>\n` : ""}    </div>
    <script>window.__timelines = window.__timelines || {}; window.__storyboard = ${clean(data)};</script>
    <script type="module">
import create from "./assets/plano/${ENTRY}";
${KIT}
window.__ready = start(create);
await window.__ready;
    </script>
  </body>
</html>
`;
  fs.writeFileSync(path.join(compositionDir, "index.html"), html, "utf8");
  fs.writeFileSync(path.join(compositionDir, "meta.json"), JSON.stringify({ id: projectId, name: shortenText(brief.title, 60), format: format.id, shot: true, scale }, null, 2), "utf8");
  return { hasMix };
}
