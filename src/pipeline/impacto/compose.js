import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { childEnv } from "../../config.js";
import { escapeHtml } from "../composition.js";
import { adjustForContrast, shortenText } from "../quality.js";
import { runCommand } from "../proc.js";
import { direct } from "./director.js";
import { seeded } from "./music.js";
import { decodeVoice, readFloatWav, SAMPLE_RATE, voiceEnvelope } from "./voice-sync.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONTS = ["anton", "inter", "mono"];
const BROWSER = fs.readFileSync(path.join(HERE, "browser.js"), "utf8");
const TARGET_LUFS = -14;

const CSS = `
@font-face{font-family:"Impacto";src:url(assets/fonts/anton.woff2) format("woff2");font-display:block}
@font-face{font-family:"ImpactoTexto";src:url(assets/fonts/inter.woff2) format("woff2");font-weight:800;font-display:block}
@font-face{font-family:"ImpactoMono";src:url(assets/fonts/mono.woff2) format("woff2");font-weight:700;font-display:block}
*{box-sizing:border-box;margin:0;padding:0}
#root{position:relative;width:100%;height:100%;overflow:hidden;font-family:"ImpactoTexto",sans-serif;font-weight:800;font-kerning:none}
#cam,.full,.scene{position:absolute;left:0;top:0;width:100%;height:100%}
.scene,.page{overflow:hidden}
.scene{overflow:clip;overflow-clip-margin:80px}
#flash{position:absolute;inset:0;background:#fff;opacity:0;z-index:100}
.word,.ghost{position:absolute;display:block;font-family:"Impacto",sans-serif;font-weight:400;line-height:1;white-space:pre;font-kerning:none}
.word{transform-origin:50% 55%}
.ink{position:relative;display:block;white-space:pre}
.pieces{position:absolute;left:0;top:0;white-space:nowrap}
.char{position:relative;display:inline-block}
.plate{position:absolute;display:block}
.center{text-align:center}
.tag{position:absolute}
.ghost{color:transparent}
.deep,.world,.card,.bubble{transform-style:preserve-3d}
.bubble{position:absolute;display:flex;flex-direction:column;justify-content:center;line-height:1.15;white-space:pre}
.line{display:flex;align-items:center;white-space:pre;line-height:1.15}
.mono{font-family:"ImpactoMono",monospace;font-weight:700}
.world{position:absolute;width:0;height:0}
.card{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;font-family:"ImpactoMono",monospace;font-weight:700;line-height:1.12;padding:0 5px}
.name{display:block;max-width:100%;overflow-wrap:anywhere}
.term{position:absolute;background:#0b0a09;box-shadow:0 40px 80px rgba(0,0,0,.35)}
.termhead{position:absolute;display:flex}
.dot{border-radius:50%;background:#544c43}
.row{position:absolute;display:flex;align-items:center;white-space:pre}
.key{display:block;white-space:pre}
.pill{display:inline-block;border-radius:999px;white-space:pre}
.frame{transform-origin:50% 46%;overflow:hidden}
.band{position:absolute;overflow:hidden}
.bandfill{position:absolute;left:0;top:0;height:100%}
.bandlabel{position:absolute;top:0;display:flex;align-items:center;line-height:1.12}
.bar{position:absolute;display:flex;align-items:center;white-space:pre;overflow:hidden}
.cursor{display:block;flex:none}
.button{position:absolute;display:flex;align-items:center;justify-content:center;gap:.4em}
.pointer{position:absolute}
.caption{position:absolute}
.capword{position:absolute;display:flex;align-items:center}
`;

export function isImpacto(brief) {
  return brief?.style === "impacto";
}

/** Whole project as text files; audio and fonts are written by writeImpacto. */
export function buildImpactoFiles({ brief, timeline, palette, format, preset = null, projectId = "contextreel-video", voices = {}, hasMix = true }) {
  const board = direct({ timeline, palette, format, preset, brief, voices });
  const seed = 1 + Math.floor(seeded(`${brief.title}|${brief.bigIdea}`)() * 2147483000);
  const data = { ...board, seed, accentOnDark: adjustForContrast(palette.accent, ["#0b0a09"], 4.5) };
  delete data.sounds;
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
    <style>html,body{width:${width}px;height:${height}px;overflow:hidden;background:${palette.ground}}#root{background:${palette.ground}}${CSS}</style>
  </head>
  <body>
    <div id="root" data-composition-id="contextreel" data-start="0" data-duration="${total}" data-width="${width}" data-height="${height}" data-fps="30">
      <div id="cam"></div>
      <div id="flash" data-layout-ignore></div>
${hasMix ? `      <audio id="mix" class="clip" src="assets/audio/mezcla.wav" data-start="0" data-duration="${total}" data-track-index="1" data-volume="1"></audio>\n` : ""}    </div>
    <script>window.__timelines = window.__timelines || {}; window.__storyboard = ${json};</script>
    <script>
${BROWSER}    </script>
  </body>
</html>
`;
  return {
    board,
    files: {
      "index.html": html,
      "meta.json": JSON.stringify({ id: projectId, name: shortenText(brief.title, 60), style: "impacto", format: format.id, ...(preset ? { preset: preset.id } : {}) }, null, 2),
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

export async function writeImpacto(runtime, compositionDir, params, limits = {}) {
  const { timeline, brief, voices } = params;
  const music = brief.music !== false;
  const hasMix = music || Object.keys(voices).length > 0;
  const { files, board } = buildImpactoFiles({ ...params, hasMix });
  const audioDir = path.join(compositionDir, "assets", "audio");
  const fontsDir = path.join(compositionDir, "assets", "fonts");
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(fontsDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(compositionDir, name), content, "utf8");
  for (const font of FONTS) fs.copyFileSync(path.join(HERE, "fonts", `${font}.woff2`), path.join(fontsDir, `${font}.woff2`));
  if (!runtime.tools.gsapPath) throw new Error("No se encontró gsap.min.js dentro de HyperFrames; reinstala con `pnpm install`.");
  fs.copyFileSync(runtime.tools.gsapPath, path.join(compositionDir, "assets", "gsap.min.js"));

  if (hasMix) {
    let voice = null;
    if (Object.keys(voices).length) {
      voice = new Float32Array(Math.round(timeline.totalDuration * SAMPLE_RATE));
      for (const scene of timeline.scenes) {
        const clip = voices[scene.id]?.samples;
        if (!clip) continue;
        const offset = Math.round((scene.start + board.voiceLead) * SAMPLE_RATE);
        for (let i = 0; i < clip.length && offset + i < voice.length; i += 1) voice[offset + i] += clip[i];
      }
    }
    const raw = path.join(audioDir, "mezcla.raw.wav");
    try {
      await writeSoundtrack(raw, {
      total: timeline.totalDuration, drop: board.drop, sounds: music ? board.sounds : [], seed: `${brief.title}|${brief.bigIdea}`, voice, music,
      }, limits);
      await master(runtime, raw, path.join(audioDir, "mezcla.wav"), limits);
    } finally {
      fs.rmSync(raw, { force: true });
    }
  }
  return { files, board, hasMix };
}
