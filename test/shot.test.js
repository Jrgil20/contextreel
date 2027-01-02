import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRuntime } from "../src/config.js";
import { formatToSpec, normalizeBrief } from "../src/pipeline/brief.js";
import { createVideo } from "../src/pipeline/index.js";
import { formatMotion, motionIssues, summarizeMotion } from "../src/pipeline/motion-check.js";
import { reviewScript } from "../src/pipeline/script-review.js";
import { normalizeScriptPlan } from "../src/pipeline/scriptwriter.js";
import { resolveTheme } from "../src/pipeline/themes/index.js";
import { renderSoundtrack } from "../src/pipeline/visual/music.js";
import { readSound, shotFiles, shotScenes, undress, writeShot } from "../src/pipeline/visual/shot.js";

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), "cr-shot-"));
const example = new URL("../examples/plano-continuo/", import.meta.url);
const load = (name) => JSON.parse(fs.readFileSync(new URL(name, example), "utf8"));
const timeline = {
  totalDuration: 6,
  scenes: [
    { id: "s1", start: 0, end: 3, audioDuration: 2, headline: "Tu *fila*", voice: "Tu fila es la lenta." },
    { id: "s2", start: 3, end: 6, audioDuration: 2, headline: "Tres", voice: "Hay tres y tres más." },
  ],
};

test("ritmo: señala la pausa larga con su escena, y no las cortas", () => {
  const shares = [...Array(10).fill(0.1), ...Array(25).fill(0), ...Array(5).fill(0.2), ...Array(12).fill(0.001)];
  const motion = summarizeMotion(shares, { scenes: [{ id: "s1", start: 0, end: 1.5 }, { id: "s2", start: 1.5, end: 6 }] });
  assert.deepEqual(motion.pauses, [{ from: 1, seconds: 2.5, scene: "s2" }]);
  assert.equal(motion.longestStill, 2.5);
  const [issue] = motionIssues(motion);
  assert.equal(issue.severity, "warning");
  assert.match(formatMotion(motion), /se detiene 2,5 s desde el segundo 1,0 \(s2\)/);
  // A frozen ending has no movement after it.
  assert.equal(summarizeMotion([...Array(10).fill(0.3), ...Array(30).fill(0)]).pauses[0].seconds, 3);
  assert.deepEqual(summarizeMotion(Array(40).fill(0.3)).pauses, []);
});

test("revisar: una grabación cada dos escenas, cuatro veces, es un compás fijo", () => {
  const scene = (type, i) => ({ headline: `Paso ${"uno dos tres cuatro cinco seis siete ocho nueve".split(" ")[i]}`, voice: `Este es el paso ${i}.`, visual: type === "footage" ? { type, clip: "a.mp4" } : { type } });
  const script = (times) => ({ scenes: [...Array.from({ length: times }, (_, i) => [scene("statement", i * 2), scene("footage", i * 2 + 1)]).flat(), { headline: "Fin", voice: "Fin del paso.", visual: { type: "recap", items: ["a", "b"] } }] });
  const brief = { title: "Pasos", videoType: "explainer-breakdown", theme: "linear-dark", duration: 60 };
  const has = (times) => reviewScript(brief, script(times)).notes.some((note) => note.code === "FIXED_ALTERNATION");
  assert.equal(has(4), true);
  assert.equal(has(3), false);
  assert.deepEqual(reviewScript(load("brief.json"), load("guion.json"), { shot: true }).notes, []);
});

test("plano: cada palabra lleva su momento dentro del video", () => {
  const [first, second] = shotScenes(timeline);
  assert.equal(first.headline, "Tu fila");
  assert.deepEqual(first.words.map((word) => word.key), ["tu", "fila", "es", "la", "lenta"]);
  assert.ok(second.words[0].start >= 3.1 && second.words.at(-1).end <= 5.11);
});

test("plano: el sonido se coloca en palabras, y lo desconocido detiene el video", () => {
  const scenes = shotScenes(timeline);
  const at = scenes[1].words.filter((word) => word.key === "tres")[1].start;
  const sound = readSound({ score: "piano", hits: [{ scene: "s2", word: "tres", nth: 2, type: "golpe" }, { scene: "s2", type: "subida", length: 1 }], mute: [{ scene: "s1", word: "lenta" }] }, scenes, 6);
  assert.deepEqual(sound.sounds.map(({ t, type }) => [t, type]), [[2, "subida"], [at, "golpe"]]);
  assert.equal(sound.mutes[0][1], 3);
  assert.ok(readSound(undefined, scenes, 6).sounds.length);
  for (const [raw, error] of [
    [{ score: "jazz" }, /score/], [{ hits: [{ scene: "s2", type: "bomba" }] }, /no es un sonido/], [{ hits: [{ scene: "s9", type: "golpe" }] }, /no existe la escena/],
    [{ hits: [{ scene: "s1", word: "perro", type: "golpe" }] }, /no dice «perro»/], [{ hits: [{ scene: "s1", type: "golpe", gain: 90 }] }, /gain/], [{ hits: "golpe" }, /lista/],
  ]) assert.throws(() => readSound(raw, scenes, 6), error);
});

test("plano: un silencio pedido deja la música en cero", () => {
  const render = (mutes) => renderSoundtrack({ total: 4, drop: 0, sounds: [], seed: "a", score: "pulse", mutes });
  const level = (mix) => mix[0].subarray(2.2 * 44100, 2.8 * 44100).reduce((sum, value) => Math.max(sum, Math.abs(value)), 0);
  const channels = (out) => (Array.isArray(out) ? out : [out.left || out[0]]);
  assert.ok(level(channels(render([]))) > 0.001);
  assert.ok(level(channels(render([[2, 3]]))) < 1e-4);
});

test("plano: la carpeta necesita plano.js y no se siguen enlaces", { skip: process.platform === "win32" }, () => {
  const dir = folder();
  assert.throws(() => shotFiles(dir), /Falta plano\.js/);
  const secret = path.join(folder(), "privado.json");
  fs.writeFileSync(secret, "{}");
  fs.writeFileSync(path.join(dir, "plano.js"), "export default () => () => {};");
  fs.writeFileSync(path.join(dir, ".env"), "CLAVE=1");
  fs.writeFileSync(path.join(dir, "notas.txt"), "x");
  fs.symlinkSync(secret, path.join(dir, "datos.json"));
  assert.deepEqual(shotFiles(dir), ["plano.js"]);
});

test("plano: se revisa antes de borrar un proyecto o gastar voz", async () => {
  const dataDir = folder();
  const runtime = createRuntime({ dataDir, useDotEnv: false, env: { CONTEXTREEL_TTS: "silent" } });
  const kept = path.join(dataDir, "projects", "previo", "nota.txt");
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(kept, "x");
  await assert.rejects(createVideo(runtime, load("brief.json"), { script: load("guion.json"), shotDir: folder(), projectId: "previo" }), /Falta plano\.js/);
  assert.ok(fs.existsSync(kept));
});

test("plano: la página del ejemplo no sale a la red ni deja texto sin escapar", async () => {
  const runtime = createRuntime({ dataDir: folder(), useDotEnv: false, env: {} });
  const brief = { ...normalizeBrief(load("brief.json")), title: "</script><b>x", music: false };
  const plan = undress(normalizeScriptPlan(load("guion.json"), brief, formatToSpec(brief.format, brief.preset)));
  assert.equal(plan.scenes.at(-1).role, "cta");
  assert.ok(plan.scenes.every((scene) => !scene.visual));
  const dir = folder();
  const scenes = plan.scenes.map((scene, i) => ({ ...scene, start: i * 3, end: i * 3 + 3, audioDuration: 2.5 }));
  await writeShot(runtime, dir, { brief, timeline: { scenes, totalDuration: 15 }, theme: resolveTheme("swiss-editorial", { brief }), format: formatToSpec(brief.format, brief.preset), projectId: "x", voices: {}, shotDir: new URL("plano", example).pathname, sound: load("guion.json").sound });
  const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(html, /https?:\/\/|<b>x/);
  assert.ok(fs.existsSync(path.join(dir, "assets", "plano", "plano.js")));
});
