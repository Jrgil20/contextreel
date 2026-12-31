#!/usr/bin/env node
/**
 * Show the same content in every theme, to check at a glance that they do not look alike.
 *
 *   pnpm run preview-themes                    one sheet: 6 themes, opening + body + closing
 *   pnpm run preview-themes --all              every archetype in every theme (one sheet per theme)
 *   pnpm run preview-themes --clips            also a 3 second MP4 per theme
 *   pnpm run preview-themes --types            the 4 kinds of video, each one with its own script, theme and movement
 *   pnpm run preview-themes --theme linear-dark --format landscape --out folder
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { childEnv, createRuntime } from "../src/config.js";
import { formatToSpec, FORMATS, normalizeBrief } from "../src/pipeline/brief.js";
import { renderComposition, runHyperframes } from "../src/pipeline/hyperframes.js";
import { runCommand } from "../src/pipeline/proc.js";
import { sanitizeScene } from "../src/pipeline/scenes/index.js";
import { sanitizeVisual, writePlan } from "../src/pipeline/scriptwriter.js";
import { resolveTheme, THEMES } from "../src/pipeline/themes/index.js";
import { buildTimeline } from "../src/pipeline/audio.js";
import { assignScenes, chooseLook, lookRecord } from "../src/pipeline/visual/art-director.js";
import { writeThemed } from "../src/pipeline/visual/compose.js";
import { withMotion } from "../src/pipeline/visual/motion-profiles.js";

const { values } = parseArgs({
  options: { all: { type: "boolean" }, clips: { type: "boolean" }, types: { type: "boolean" }, theme: { type: "string" }, format: { type: "string", default: "portrait" }, out: { type: "string", default: "output/preview-themes" } },
});
const ids = values.theme ? [values.theme] : Object.keys(THEMES);
for (const id of ids) if (!Object.hasOwn(THEMES, id)) throw new Error(`Tema desconocido: ${id}. Usa uno de: ${Object.keys(THEMES).join(", ")}.`);
if (!Object.hasOwn(FORMATS, values.format)) throw new Error(`Formato desconocido: ${values.format}. Usa uno de: ${Object.keys(FORMATS).join(", ")}.`);

const repo = "Jrgil20/contextreel";
const cta = (variant, headline, extra = {}) => ({ headline, visual: { type: "cta", variant, query: repo, ...extra } });
const ALL = [
  { headline: "Tu idea, hecha *video*", visual: { type: "kinetic-stack" } },
  { headline: "Antes y ahora", visual: { type: "split-compare", left: { label: "Antes", text: "Editar cada clip a mano" }, right: { label: "Ahora", text: "Escribir un brief" } } },
  { headline: "minutos para *publicar*", visual: { type: "metric-impact", value: "12" } },
  { headline: "Tu video *está listo*", visual: { type: "notification", app: "ContextReel", time: "ahora", text: "Guion, voz y subtítulos revisados." } },
  { headline: "Todo sale de *un brief*", visual: { type: "bento-grid", items: ["Guion", "Voz", "Subtítulos", "Música original"] } },
  { headline: "Un cambio *pequeño*", visual: { type: "code-diff", title: "brief.json", lines: ["{", "- \"theme\": \"auto\"", "+ \"theme\": \"linear-dark\"", "}"] } },
  { headline: "Así *funciona*", visual: { type: "timeline-flow", items: ["Escribes la idea", "Se graba la voz", "Se montan escenas", "Se revisa solo"] } },
  { headline: "Un solo *comando*", visual: { type: "terminal", title: "bash", lines: ["$ pnpm run create brief.json", "guion listo", "voz lista", "video.mp4"] } },
  { headline: "Sigue *tu voz*", visual: { type: "waveform" } },
  { headline: "Menos edición, *más ideas*", visual: { type: "statement" } },
  { headline: "Tres cosas *menos*", visual: { type: "card-deck", items: ["Cortar clips", "Cuadrar subtítulos", "Buscar música"] } },
  cta("search-bar", "Haz *el tuyo*"),
  cta("repo-card", "Es *código abierto*", { text: "Un brief se convierte en guion, voz, escenas y MP4.", language: "JavaScript" }),
  cta("command-copy", "Pruébalo *hoy*"),
  cta("minimal-handle", "Haz *el tuyo*"),
];
const EXTRA = [
  { headline: "Yo preferí *programarlo*", visual: { type: "vacio" } },
  { headline: "Ritmo, música, efectos", visual: { type: "rafaga", items: ["Ritmo", "Música", "Efectos"] } },
  { headline: "Un video *dentro*", visual: { type: "tunel" } },
  { headline: "Lo normal", visual: { type: "pila", items: ["Grabarme", "Cortar clips", "Buscar música"] } },
  { headline: "Dos cifras *claras*", visual: { type: "metrics", items: [{ value: "79,81 %", label: "algoritmo" }, { value: "20,10 %", label: "caché" }] } },
  { headline: "Comparación de *tiempos*", visual: { type: "bars", items: [{ label: "4 MB FIFO", value: 89, display: "89 ms" }, { label: "16 MB LRU", value: 49, display: "49 ms" }] } },
];
const pickType = (type) => ALL.find((scene) => scene.visual.type === type);
const SHORT = [pickType("kinetic-stack"), pickType("bento-grid"), ALL.find((scene) => scene.visual.variant === "repo-card")];

const runtime = createRuntime({});
const out = path.resolve(values.out);
const work = path.join(out, ".trabajo");
const format = formatToSpec(values.format);
const ffmpeg = async (args) => {
  const res = await runCommand(runtime.tools.ffmpegPath, ["-y", "-hide_banner", "-loglevel", "error", ...args], { env: childEnv(runtime), timeoutMs: 120000 });
  if (res.code !== 0) throw new Error(`FFmpeg: ${res.stderr.slice(-300)}`);
};

/** Timeline without voice: a preview only needs the picture. */
function timelineOf(scenes, seconds) {
  return {
    totalDuration: scenes.length * seconds,
    scenes: scenes.map((scene, i) => ({
      id: `s${i + 1}`, index: i, headline: scene.headline, body: "", voice: scene.headline.replaceAll("*", ""), start: i * seconds, end: (i + 1) * seconds, duration: seconds, audioDuration: 0,
      visual: sanitizeScene(scene.visual) || sanitizeVisual(scene.visual),
    })),
  };
}

async function compose(id, scenes, seconds, name) {
  const dir = path.join(work, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const brief = normalizeBrief({ title: "Vista previa de temas", theme: id, format: format.id, music: false, brand: { name: "ContextReel", handle: "@jrgil20" } });
  await writeThemed(runtime, dir, { brief, timeline: timelineOf(scenes, seconds), theme: resolveTheme(id), format, voices: {}, projectId: name });
  return dir;
}

/** Real briefs of examples/tipos, directed exactly as in a video but without voice. */
async function composeType(name, history) {
  const brief = normalizeBrief({ ...JSON.parse(fs.readFileSync(new URL(`../examples/tipos/${name}.json`, import.meta.url), "utf8")), format: format.id, preset: null, music: false });
  const draft = await writePlan(brief, { llm: {} }, { useLlm: false });
  const look = chooseLook({ brief, plan: draft, history });
  const { plan } = assignScenes(draft, look, brief);
  history.push(lookRecord(look, plan));
  const timeline = buildTimeline(plan, null, brief, format);
  const dir = path.join(work, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await writeThemed(runtime, dir, { brief, timeline, theme: withMotion(resolveTheme(look.theme, { brief }), look.motionProfile), videoType: look.videoType, subtitleStyle: look.subtitleStyle, format, voices: {}, projectId: name });
  return { dir, look, times: timeline.scenes.map((scene, i) => scene.start + (scene.end - scene.start) * (i === timeline.scenes.length - 1 ? 0.72 : 0.84)) };
}

async function sheet(id, scenes, columns) {
  const seconds = 4;
  const dir = await compose(id, scenes, seconds, id);
  return capture(id, dir, scenes.map((_, i) => i * seconds + seconds * 0.86), columns);
}

async function capture(id, dir, times, columns) {
  const frames = path.join(dir, "frames");
  const at = times.map((time) => time.toFixed(2)).join(",");
  const res = await runHyperframes(runtime, ["snapshot", dir, "-o", frames, "--no-end", "--at", at], { cwd: dir, timeoutMs: 240000 });
  const files = fs.existsSync(frames) ? fs.readdirSync(frames).filter((file) => /^frame-.*\.png$/.test(file)).sort((a, b) => a.localeCompare(b, "en", { numeric: true })) : [];
  if (files.length < times.length) throw new Error(`No se pudieron capturar los fotogramas de ${id}: ${(res.stderr || res.stdout).slice(-400)}`);
  files.forEach((file, i) => fs.renameSync(path.join(frames, file), path.join(frames, `f${String(i).padStart(3, "0")}.png`)));
  const file = path.join(out, `${id}.png`);
  const width = format.id === "landscape" ? 640 : 360;
  await ffmpeg(["-i", path.join(frames, "f%03d.png"), "-vf", `scale=${width}:-2,tile=${columns}x${Math.ceil(times.length / columns)}:padding=12:color=gray`, "-frames:v", "1", file]);
  return file;
}

fs.mkdirSync(out, { recursive: true });
try {
  const sheets = [];
  if (values.types) {
    const history = [];
    for (const name of ["lanzamiento", "personal", "explicativo", "ensayo"]) {
      const { dir, look, times } = await composeType(name, history);
      console.log(`${look.videoType.padEnd(22)} ${look.theme} · ${look.motionProfile}  ${await capture(`tipo-${name}`, dir, times, times.length)}`);
    }
  }
  for (const id of values.types ? [] : ids) {
    const scenes = values.all ? [...ALL, ...EXTRA] : SHORT;
    sheets.push(await sheet(id, scenes, values.all ? 7 : SHORT.length));
    console.log(`${THEMES[id].label.padEnd(18)} ${sheets.at(-1)}`);
    if (values.clips) {
      const dir = await compose(id, [SHORT[0], SHORT[1]], 1.5, `${id}-clip`);
      const clip = path.join(out, `${id}.mp4`);
      await renderComposition(runtime, dir, clip, { format });
      console.log(`${"".padEnd(18)} ${clip}`);
    }
  }
  if (!values.all && sheets.length > 1) {
    const all = path.join(out, "todos.png");
    const grid = sheets.map((_, i) => `${i % 2 ? "w0+24" : "0"}_${["0", "h0+24", "h0+h0+48"][Math.floor(i / 2)]}`).join("|");
    await ffmpeg([...sheets.flatMap((file) => ["-i", file]), "-filter_complex", `xstack=inputs=${sheets.length}:layout=${grid}:fill=gray`, "-frames:v", "1", all]);
    console.log(`${"Comparación".padEnd(18)} ${all}`);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
