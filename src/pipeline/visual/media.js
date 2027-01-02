import fs from "node:fs";
import path from "node:path";
import { childEnv } from "../../config.js";
import { runCommand } from "../proc.js";

export const MEDIA_FPS = 30;
const MAX_FRAMES = 450;
const PICTURE = /\.(png|jpe?g|webp)$/i;

/**
 * Turn the recordings of a script into still frames. The picture of each moment is then a function of
 * the time, like everything else, and the browser never has to seek inside a video. A clip always
 * plays whole, faster or slower as needed, so its ending is seen before the scene leaves.
 */
export async function prepareMedia(runtime, compositionDir, { timeline, mediaDir, format }, limits = {}) {
  const out = path.join(compositionDir, "assets", "media");
  fs.rmSync(out, { recursive: true, force: true });
  const media = {};
  for (const scene of timeline.scenes) {
    const clip = scene.visual?.clip;
    if (!clip) continue;
    if (!mediaDir) throw new Error(`La escena ${scene.id} usa la grabación «${clip}»: indica su carpeta con --media-dir.`);
    const link = path.join(mediaDir, path.basename(clip));
    if (!fs.existsSync(link)) throw new Error(`No existe la grabación «${clip}» en ${mediaDir}.`);
    // A folder received from someone else may hold links to private files.
    const file = fs.realpathSync(link);
    if (path.dirname(file) !== fs.realpathSync(mediaDir) || !fs.statSync(file).isFile()) throw new Error(`La grabación «${clip}» no es un archivo de la carpeta indicada: los enlaces a otras rutas no se siguen.`);
    const run = (tool, args) => runCommand(tool, ["-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe", ...args], { env: childEnv(runtime), timeoutMs: 120000, ...limits });
    const probe = await run(runtime.tools.ffprobePath, ["-select_streams", "v:0", "-show_entries", "stream=width,height,avg_frame_rate:format=duration", "-of", "json", file]);
    let info = null;
    try {
      info = JSON.parse(probe.stdout);
    } catch {
      // reported below
    }
    const { width, height } = info?.streams?.[0] || {};
    if (!width || !height) throw new Error(`No se pudo leer la grabación «${clip}».`);
    const [top, under] = String(info.streams[0].avg_frame_rate || "").split("/").map(Number);
    // Never more frames than the recording has: a repeated one only takes space.
    const rate = top && under ? top / under : 0;
    const seconds = PICTURE.test(clip) ? 0 : Number(info.format?.duration) || 0;
    const frames = seconds ? Math.max(2, Math.min(MAX_FRAMES, Math.ceil((scene.end - scene.start) * MEDIA_FPS), Math.ceil(seconds * (rate || MEDIA_FPS)))) : 1;
    const dir = path.join(out, scene.id);
    fs.mkdirSync(dir, { recursive: true });
    const limit = Math.max(format.width, format.height) * 1.5;
    const filters = [...(seconds ? [`fps=${(frames / seconds).toFixed(5)}`] : []), `scale='min(iw,${limit})':'min(ih,${limit})':force_original_aspect_ratio=decrease`];
    const res = await run(runtime.tools.ffmpegPath, ["-y", "-i", file, "-an", "-vf", filters.join(","), "-frames:v", String(frames), "-q:v", "3", path.join(dir, "%03d.jpg")]);
    const files = fs.readdirSync(dir).sort();
    if (res.code !== 0 || !files.length) throw new Error(`No se pudo preparar la grabación «${clip}»: ${String(res.stderr).trim().slice(-200)}`);
    media[scene.id] = { ratio: width / height, files: files.map((name) => `assets/media/${scene.id}/${name}`) };
  }
  return media;
}
