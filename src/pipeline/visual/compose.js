import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { childEnv } from "../../config.js";
import { escapeHtml } from "../composition.js";
import { shortenText } from "../quality.js";
import { SCENES } from "../scenes/index.js";
import { runCommand } from "../proc.js";
import { direct } from "./director.js";
import { prepareMedia } from "./media.js";
import { seeded } from "./music.js";
import { decodeVoice, readFloatWav, SAMPLE_RATE, voiceEnvelope } from "./voice-sync.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BROWSER = fs.readFileSync(path.join(HERE, "browser.js"), "utf8");
const TARGET_LUFS = -14;

export const fontsOf = (theme) => {
  const t = theme.typography;
  return [...new Set([t.displayFont, t.emphasisFont, t.bodyFont, t.monoFont])];
};

/** Style sheet of a theme. Families are named after the bundled files. */
export function themeCss(theme) {
  const t = theme.typography;
  const family = (font) => `font-family:"cr-${font}"`;
  return `${fontsOf(theme).map((font) => `@font-face{${family(font)};src:url(assets/fonts/${font}.woff2) format("woff2");font-display:block}`).join("\n")}
*{box-sizing:border-box;margin:0;padding:0}
#root{position:relative;width:100%;height:100%;overflow:hidden;background:${theme.palette.bg};${family(t.bodyFont)};font-weight:400;font-kerning:none;font-synthesis:none}
.f-display{${family(t.displayFont)};letter-spacing:${t.letterSpacing}em}
.f-hot{${family(t.emphasisFont)};letter-spacing:${t.letterSpacing}em}
.f-body{${family(t.bodyFont)}}
.f-mono{${family(t.monoFont)}}
#cam,.full,.scene{position:absolute;left:0;top:0;width:100%;height:100%}
.scene,.page{overflow:hidden}
.scene{overflow:clip;overflow-clip-margin:80px}
#flash{position:absolute;inset:0;background:${theme.palette.textPrimary};opacity:0;z-index:100}
.word,.ghost,.textline{position:absolute;display:block;line-height:1;white-space:pre;font-kerning:none}
.word{transform-origin:50% 55%}
.ink{position:relative;display:block;white-space:pre}
.pieces{position:absolute;left:0;top:0;white-space:nowrap}
.char{position:relative;display:inline-block}
.plate,.panel{position:absolute;display:block}
.center{text-align:center}
.tag{position:absolute;white-space:pre}
.ghost{color:transparent}
.deep,.world,.card,.bubble{transform-style:preserve-3d}
.bubble{position:absolute;display:flex;flex-direction:column;justify-content:center;line-height:1.15;white-space:pre}
.line{display:flex;align-items:center;white-space:pre;line-height:1.15}
.world{position:absolute;width:0;height:0}
.card{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.12;padding:0 5px}
.name{display:block;max-width:100%;overflow-wrap:anywhere}
.termhead{position:absolute;display:flex}
.dot{border-radius:50%;flex:none}
.row{position:absolute;display:flex;align-items:center;white-space:pre}
.key{display:block;white-space:pre;position:relative}
.iconbox{position:absolute;display:flex;align-items:center;justify-content:center;line-height:1}
.pill{display:inline-block;border-radius:${theme.shape.radius ? 999 : 0}px;white-space:pre}
.frame{transform-origin:50% 46%;overflow:hidden}
.band{position:absolute;overflow:hidden}
.bandfill{position:absolute;left:0;top:0;height:100%}
.bandlabel{position:absolute;top:0;display:flex;align-items:center;line-height:1.12}
.cursor{display:block;flex:none}
.button{position:absolute;display:flex;align-items:center;justify-content:center;gap:.4em}
.pointer{position:absolute}
.caption{position:absolute}
.capword{position:absolute;display:flex;align-items:center}
`;
}

/** Drawing code of the archetypes a video uses, each one as written in its own file. */
export function sceneCode(types) {
  return [...new Set(types)].map((type) => `window.__scenes[${JSON.stringify(type)}] = ({ ${SCENES[type].draw.toString()} }).draw;`).join("\n");
}

export const RUNTIME_CODE = BROWSER;

/** Frames of the recordings, loaded with the page and never shown by themselves. */
const mediaHtml = (board, media) =>
  board.scenes.filter((scene) => scene.film).map((scene) => `      <div id="film-${scene.id}" data-layout-ignore style="display:none">${media[scene.id].files.map((file) => `<img src="${file}" alt="">`).join("")}</div>\n`).join("");

/** Whole project as text files; audio and fonts are written by writeThemed. */
export function buildThemedFiles({ brief, timeline, theme, subtitleStyle, videoType = null, format, preset = null, projectId = "contextreel-video", voices = {}, media = {}, hasMix = true }) {
  const board = direct({ timeline, theme, subtitleStyle, videoType, format, preset, brief, voices, media });
  const seed = 1 + Math.floor(seeded(`${brief.title}|${brief.bigIdea}`)() * 2147483000);
  const data = { ...board, seed };
  delete data.sounds;
  const css = themeCss(theme);
  const code = sceneCode(board.scenes.map((scene) => scene.type));
  // "<" is escaped so no text of the brief can close the script element.
  const json = JSON.stringify(data).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
  const { width, height } = format;
  const total = Number(timeline.totalDuration.toFixed(2));
  const html = `<!doctype html>
<html lang="${brief.language === "en" ? "en" : "es"}" data-resolution="${format.id}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${width}, height=${height}" />
    <title>${escapeHtml(shortenText(brief.title, 80))}</title>
    <script src="assets/gsap.min.js"></script>
    <style>html,body{width:${width}px;height:${height}px;overflow:hidden;background:${theme.palette.bg}}\n${css}</style>
  </head>
  <body>
    <div id="root" data-composition-id="contextreel" data-start="0" data-duration="${total}" data-width="${width}" data-height="${height}" data-fps="30">
      <div id="cam"></div>
${mediaHtml(board, media)}      <div id="flash" data-layout-ignore></div>
${hasMix ? `      <audio id="mix" class="clip" src="assets/audio/mezcla.wav" data-start="0" data-duration="${total}" data-track-index="1" data-volume="1"></audio>\n` : ""}    </div>
    <script>window.__timelines = window.__timelines || {}; window.__storyboard = ${json}; window.__scenes = {};</script>
    <script>
${code}
${BROWSER}    </script>
  </body>
</html>
`;
  return {
    board,
    css,
    code,
    files: {
      "index.html": html,
      "meta.json": JSON.stringify({ id: projectId, name: shortenText(brief.title, 60), theme: theme.id, videoType, motionProfile: theme.motion.profile || "theme", format: format.id, ...(preset ? { preset: preset.id } : {}) }, null, 2),
    },
  };
}

/** Read every voice clip once; repairs that only change the picture reuse the result. */
export async function loadVoices(runtime, timeline, limits) {
  const voices = {};
  for (const scene of timeline.scenes) {
    if (!scene.hasAudio || !scene.audioFile) continue;
    const decoded = await decodeVoice(runtime, scene.audioFile, limits);
    try {
      const samples = readFloatWav(fs.readFileSync(decoded));
      voices[scene.id] = { samples, envelope: voiceEnvelope(samples) };
    } finally {
      fs.rmSync(decoded, { force: true });
    }
  }
  return voices;
}

/** Synthesis is pure CPU work: a separate thread keeps the local studio responsive and cancellable. */
function writeSoundtrack(output, options, { signal, timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL("./music-worker.js", import.meta.url), { workerData: { output, options } });
    const finish = (error) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
      if (error) reject(error);
      else resolve();
    };
    const onAbort = () => finish(signal.reason instanceof Error ? signal.reason : new Error("Trabajo cancelado."));
    const timer = setTimeout(() => finish(new Error("La banda sonora tardó demasiado.")), timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.once("message", () => finish());
    worker.once("error", finish);
    worker.once("exit", (code) => finish(new Error(`La banda sonora se detuvo (código ${code}).`)));
  });
}

async function master(runtime, input, output, limits) {
  const run = (args) => runCommand(runtime.tools.ffmpegPath, ["-hide_banner", "-nostats", "-protocol_whitelist", "file,pipe", ...args], { env: childEnv(runtime), ...limits });
  const measured = await run(["-i", input, "-af", "loudnorm=print_format=json", "-f", "null", "-"]);
  const loudness = Number(/"input_i"\s*:\s*"(-?[\d.]+)"/.exec(measured.stderr)?.[1]);
  const gain = Number.isFinite(loudness) ? Math.max(-20, Math.min(20, TARGET_LUFS - loudness)) : 0;
  // Oversampled limiter: keeps true peaks under -1.5 dBTP after AAC encoding.
  const res = await run(["-y", "-i", input, "-af", `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=0.8:level=disabled:attack=2:release=60,aresample=${SAMPLE_RATE}`, "-c:a", "pcm_s16le", output]);
  if (res.code !== 0) throw new Error(`No se pudo masterizar el audio: ${String(res.stderr).trim().slice(-200)}`);
}

export async function writeThemed(runtime, compositionDir, params, limits = {}) {
  const { timeline, brief, voices } = params;
  const music = brief.music !== false;
  const hasMix = music || Object.keys(voices).length > 0;
  const media = await prepareMedia(runtime, compositionDir, params, limits);
  const { files, board, css, code } = buildThemedFiles({ ...params, media, hasMix });
  const audioDir = path.join(compositionDir, "assets", "audio");
  const fontsDir = path.join(compositionDir, "assets", "fonts");
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(fontsDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(compositionDir, name), content, "utf8");
  for (const font of fontsOf(params.theme)) fs.copyFileSync(path.join(HERE, "fonts", `${font}.woff2`), path.join(fontsDir, `${font}.woff2`));
  if (!runtime.tools.gsapPath) throw new Error("No se encontró gsap.min.js dentro de HyperFrames; reinstala con `pnpm install`.");
  fs.copyFileSync(runtime.tools.gsapPath, path.join(compositionDir, "assets", "gsap.min.js"));

  await writeSound(runtime, compositionDir, { timeline, brief, voices, voiceLead: board.voiceLead, drop: board.drop, sounds: board.sounds, score: board.score }, limits);
  return { files, board, css, code, hasMix };
}

/** Voice, music and effects in one file. Shared by the themes and the continuous shot. */
export async function writeSound(runtime, compositionDir, { timeline, brief, voices, voiceLead, drop, sounds, score, mutes = [] }, limits = {}) {
  const audioDir = path.join(compositionDir, "assets", "audio");
  fs.mkdirSync(audioDir, { recursive: true });
  const music = brief.music !== false;
  const hasMix = music || Object.keys(voices).length > 0;
  if (hasMix) {
    let voice = null;
    if (Object.keys(voices).length) {
      voice = new Float32Array(Math.round(timeline.totalDuration * SAMPLE_RATE));
      for (const scene of timeline.scenes) {
        const clip = voices[scene.id]?.samples;
        if (!clip) continue;
        const offset = Math.round((scene.start + voiceLead) * SAMPLE_RATE);
        for (let i = 0; i < clip.length && offset + i < voice.length; i += 1) voice[offset + i] += clip[i];
      }
    }
    const raw = path.join(audioDir, "mezcla.raw.wav");
    try {
      await writeSoundtrack(raw, {
        total: timeline.totalDuration, drop, sounds: music ? sounds : [], seed: `${brief.title}|${brief.bigIdea}`, voice, music, score, mutes,
      }, limits);
      await master(runtime, raw, path.join(audioDir, "mezcla.wav"), limits);
    } finally {
      fs.rmSync(raw, { force: true });
    }
  }
  return { hasMix };
}
