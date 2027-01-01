/**
 * Prueba de integración real: ejecuta el pipeline completo (guion → voz silenciosa →
 * composición HyperFrames → check → render MP4 → verificación ffprobe) en un proyecto temporal.
 * Se ejecuta con `pnpm test:integration` y no forma parte de `pnpm test`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRuntime } from "../src/config.js";
import { createVideo } from "../src/pipeline/index.js";
import { readHistory } from "../src/pipeline/visual/render-history.js";

test("integración: render real de un video corto silencioso", { timeout: 240000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-integration-"));
  const runtime = createRuntime({
    dataDir,
    useDotEnv: true,
    env: { CONTEXTREEL_TTS: "silent" },
  });
  const brief = {
    title: "Prueba de integración",
    bigIdea: "Un video corto para validar el pipeline completo.",
    audience: "equipo de pruebas",
    goal: "verificar el render de extremo a extremo",
    tone: "profesional",
    language: "es",
    format: "landscape",
    duration: 20,
    theme: "classic",
    style: "menta",
    resolution: "720p",
    cta: "Fin de la prueba.",
    brand: { name: "ContextReel Test" },
    keyPoints: ["Guion claro | Tres escenas breves.", "Voz y tiempo | El pipeline mide la duración real."],
  };
  const events = [];
  const project = await createVideo(runtime, brief, {
    projectId: "integration-test",
    onEvent: (event) => events.push(event),
  });
  assert.equal(project.status, "completed");
  assert.equal(project.summary.checkPassed, true);
  assert.equal(project.video.ok, true);
  assert.equal(project.video.width, 1280);
  assert.equal(project.video.height, 720);
  assert.equal(project.video.videoCodec, "h264");
  assert.ok(project.video.sizeBytes > 10000);
  assert.ok(fs.existsSync(path.join(dataDir, "projects", "integration-test", "output", "video.mp4")));
  assert.ok(project.iterations.some((entry) => entry.passed));
  assert.ok(events.some((event) => event.type === "done"));
  assert.ok(events.some((event) => event.type === "iteration"));
  assert.equal(project.voice.provider, "silent");
  assert.equal(project.scenes.length, brief.keyPoints.length + 2);
});

test("integración: tema automático, historial y los nueve controles", { timeout: 240000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-integration-"));
  const runtime = createRuntime({ dataDir, useDotEnv: true, env: { CONTEXTREEL_TTS: "silent" } });
  const brief = { title: "Arquitectura de una API", duration: 16, keyPoints: ["Entrada | Se valida cada petición.", "Cola | Un trabajo a la vez.", "Salida | Un MP4 verificado."] };
  const project = await createVideo(runtime, brief, { projectId: "integration-themes" });
  assert.equal(project.status, "completed");
  const [record] = readHistory(runtime);
  assert.equal(record.theme, project.look.theme);
  assert.deepEqual(record.sceneTypes, project.scenes.map((scene) => scene.visual.type));
  const { sections } = project.iterations.filter((entry) => entry.stage === "composicion").at(-1).metrics;
  assert.ok(sections.intra_video_diversity.ok && sections.theme_coherence.ok);
});

test("integración: sin HyperFrames, el respaldo crea los dos tipos de composición", { timeout: 240000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-integration-"));
  const runtime = createRuntime({ dataDir, useDotEnv: true, env: { CONTEXTREEL_TTS: "silent", CONTEXTREEL_RENDERER: "auto" } });
  runtime.tools = { ...runtime.tools, hyperframesCli: null };
  const warnings = [];
  for (const theme of ["classic", "brutalist-signal"]) {
    const brief = { title: "Render de respaldo", duration: 12, theme, format: "square", keyPoints: ["Navegador | Dibuja cada fotograma.", "FFmpeg | Une imagen y sonido."] };
    const project = await createVideo(runtime, brief, { projectId: `respaldo-${theme}`, onEvent: (event) => event.type === "warning" && warnings.push(event.message) });
    assert.deepEqual([project.render.renderer, project.render.checker], ["browser", "browser"]);
    assert.deepEqual(project.fallbacks.map((item) => item.part), ["control de calidad", "render"]);
    assert.equal(project.video.ok, true);
  }
  assert.ok(warnings.some((message) => /HyperFrames no está instalado/.test(message)));
});

test("integración: el plano continuo se dibuja igual con los dos motores", { timeout: 400000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-integration-"));
  const shotDir = path.join(dataDir, "plano");
  fs.mkdirSync(shotDir);
  fs.writeFileSync(path.join(shotDir, "plano.js"), "export default async (kit) => { await new Promise((done) => setTimeout(done, 300)); return (x, t) => { x.fillStyle = kit.palette.bg; x.fillRect(0, 0, kit.W, kit.H); x.fillStyle = kit.palette.accent; x.fillRect((t / kit.total) * kit.W * 0.8, kit.H * 0.3, kit.W * 0.2, kit.H * 0.4); }; };");
  const brief = { title: "Plano de prueba", duration: 8, theme: "linear-dark", preset: "instagram-reels" };
  const script = { scenes: [{ headline: "Uno", voice: "Una caja cruza." }, { headline: "Dos", voice: "Y llega al final." }] };
  const positions = [];
  for (const renderer of ["hyperframes", "browser"]) {
    const runtime = createRuntime({ dataDir, useDotEnv: true, env: { CONTEXTREEL_TTS: "silent", CONTEXTREEL_RENDERER: renderer } });
    const project = await createVideo(runtime, brief, { projectId: `plano-${renderer}`, script, shotDir });
    assert.deepEqual([project.shot, project.render.renderer, project.video.ok, project.motion.pauses.length], [true, renderer, true, 0]);
    assert.equal(project.look, undefined);
    positions.push(project.motion.movement);
  }
  assert.ok(Math.abs(positions[0] - positions[1]) < 0.5, positions.join(" y "));
  assert.deepEqual(readHistory(createRuntime({ dataDir, env: {} })), []);
});
