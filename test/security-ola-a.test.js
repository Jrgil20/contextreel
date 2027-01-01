import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRuntime } from "../src/config.js";
import { startServer } from "../src/server.js";
import { parseArgv } from "../src/cli.js";
import { findFormat, FORMATS, formatToSpec, normalizeBrief } from "../src/pipeline/brief.js";
import { splitCaptionChunks } from "../src/pipeline/composition.js";
import { resolvePreset } from "../src/pipeline/social-presets.js";
import { normalizeLlmPlan, normalizeScriptPlan } from "../src/pipeline/scriptwriter.js";
import {
  estimatePlanDuration, evaluatePlan, evaluateTiming, maxPlanDuration, MIN_SCENE_DURATION, planVisualRepairs,
  revisePlan, styleForBrief, trimToCharLimit, trimTrailingPunctuation, truncateWords,
} from "../src/pipeline/quality.js";

const words = (n) => Array.from({ length: n }, (_, i) => `pal${i}`).join(" ");
const script = (count, perScene) => ({
  longform: true,
  scenes: Array.from({ length: count }, (_, i) => ({ headline: `E${i + 1}`, voice: words(perScene) })),
});
const fast = (fn, ms = 500) => {
  const start = performance.now();
  const value = fn();
  assert.ok(performance.now() - start < ms, `tardó ${Math.round(performance.now() - start)} ms`);
  return value;
};
const settle = (input, brief) => {
  const format = formatToSpec(brief.format, brief.preset);
  let plan = normalizeScriptPlan(input, brief, FORMATS[brief.format]);
  let result = evaluatePlan(plan, brief, format);
  for (let i = 0; i < 3 && !result.passed; i += 1) {
    plan = revisePlan(plan, brief, result.issues, format).plan;
    result = evaluatePlan(plan, brief, format);
  }
  return { plan, result };
};

test("cola: las peticiones simultáneas no superan el tope", async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-cola-"));
  const runtime = createRuntime({ dataDir, useDotEnv: false, env: { CONTEXTREEL_TTS: "silent", PATH: "" } });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const studio = await startServer({ runtime, port: 0, host: "127.0.0.1", quiet: true, createVideoImpl: () => gate });
  t.after(async () => {
    release({});
    await studio.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const statuses = await Promise.all(Array.from({ length: 40 }, async () => {
    const res = await fetch(`${studio.url}/api/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: { title: "Tema" } }),
    });
    await res.arrayBuffer();
    return res.status;
  }));
  assert.equal(statuses.filter((s) => s === 202).length, 17);
  assert.equal(statuses.filter((s) => s === 429).length, 23);
});

test("formatos: los nombres heredados no se aceptan", () => {
  for (const name of ["constructor", "toString", "__proto__"]) {
    assert.equal(findFormat(name), null);
    assert.equal(resolvePreset(name), null);
    assert.equal(normalizeBrief({ format: name, preset: name }).format, "portrait");
    assert.equal(formatToSpec(name).id, "portrait");
    assert.equal(styleForBrief({ style: name }), "nocturno");
  }
});

test("puntos clave: una lista enorme se corta pronto", () => {
  const keyPoints = Array.from({ length: 20000 }, (_, i) => `punto ${i}`);
  assert.equal(fast(() => normalizeBrief({ keyPoints })).keyPoints.length, 5);
  assert.deepEqual(normalizeBrief({ keyPoints: ["Uno", "UNO", "Dos"] }).keyPoints, ["Uno", "Dos"]);
});

test("puntuación: el recorte es lineal y nunca deja la locución vacía", () => {
  const hostile = `${",".repeat(200000)}a`;
  assert.equal(fast(() => trimTrailingPunctuation(hostile)).length, hostile.length);
  assert.equal(trimTrailingPunctuation("hola, — "), "hola");
  assert.equal(trimToCharLimit(`${",".repeat(319)}${"a".repeat(100)}`, 320).length, 320);
  assert.equal(trimToCharLimit(`${",".repeat(319)} hola`, 320), "hola.");
  assert.equal(truncateWords(`${"— ".repeat(60)}hola mundo`, 52), "hola.");
});

test("subtítulos: una locución larga se divide sin bloquear y sin perder palabras", () => {
  const text = words(5000);
  const chunks = fast(() => splitCaptionChunks(text, FORMATS.portrait));
  assert.equal(chunks.join(" "), text);
  assert.ok(chunks.every((c) => c.length <= 46 && c.split(" ").length <= 8));
});

test("guiones imposibles o sin voz se rechazan antes de sintetizar", () => {
  const brief = normalizeBrief({ theme: "classic", duration: 20 });
  const reject = (input, b, re) => assert.throws(() => normalizeScriptPlan(input, b, FORMATS.portrait), re);
  reject(script(2, 300), brief, /más del doble/);
  reject(script(30, 3), brief, /necesita al menos/);
  reject(script(67, 6), normalizeBrief({ theme: "classic", preset: "instagram-reels", duration: 180, extendedDuration: true }), /necesita al menos 180\.9 s.*180\.0 s/);
  reject({ scenes: [{ headline: "A", voice: "a".repeat(5000) }, { headline: "B", voice: "b" }] }, brief, /4000 caracteres/);
  reject({ scenes: [{ headline: "A", voice: "— ".repeat(60) }, { headline: "B", voice: "b" }] }, brief, /no tiene locución/);
  const llm = { scenes: [1, 2, 3].map(() => ({ headline: "A", voice: "a".repeat(5000) })) };
  assert.throws(() => normalizeLlmPlan(llm, brief), /4000 caracteres/);
});

test("la compresión respeta el máximo de la red social", () => {
  for (const preset of ["instagram-reels", "youtube-shorts"]) {
    const brief = normalizeBrief({ preset, duration: 160, extendedDuration: true });
    const { plan, result } = settle(script(25, 20), brief);
    assert.ok(result.passed, JSON.stringify(result.issues));
    assert.ok(estimatePlanDuration(plan) <= 180);
  }
});

test("la compresión no se rinde con muchas escenas", () => {
  const brief = normalizeBrief({ theme: "classic", duration: 100 });
  const { result } = settle(script(20, 25), brief);
  assert.ok(result.passed, JSON.stringify(result.issues));
});

test("la estimación usa la duración mínima real de cada escena", () => {
  assert.equal(estimatePlanDuration({ scenes: [{ voice: "Hola" }, { voice: "Fin" }] }), 2 * MIN_SCENE_DURATION);
});

test("las ampliaciones de lectura respetan el límite", () => {
  for (const [brief, count, duration, message = "on screen 1.6s, under its 1.9s floor"] of [
    [normalizeBrief({ theme: "classic", duration: 60 }), 10, 6.53],
    // Thirteen boosts that only exceed the limit once each one is rounded.
    [normalizeBrief({ theme: "classic", preset: "youtube-shorts", duration: 180, extendedDuration: true }), 13, 11.37, "on screen 1.5s, under its 1.7s floor"],
    [normalizeBrief({ theme: "classic", preset: "instagram-reels", duration: 180, extendedDuration: true }), 20, 6.87],
  ]) {
    const format = formatToSpec(brief.format, brief.preset);
    const scenes = Array.from({ length: count }, (_, i) => ({ id: `s${i + 1}`, headline: "T", voice: "v", duration }));
    const timeline = { scenes, totalDuration: Math.round(count * duration * 100) / 100 };
    const findings = scenes.map((s) => ({
      section: "craft", code: "line_unread", severity: "warning", selector: `#scene-${s.id}`,
      message,
    }));
    const repaired = planVisualRepairs({ findings }, {}, { plan: { scenes }, timeline, brief, format });
    assert.ok(repaired.timeline.totalDuration > timeline.totalDuration);
    assert.ok(evaluateTiming(repaired.timeline, brief, format).passed);
    assert.ok(repaired.timeline.totalDuration <= maxPlanDuration(brief, format) + 0.25);
  }
});

test("CLI: rechaza opciones desconocidas y valores en banderas", () => {
  assert.throws(() => parseArgv(["demo", "--nope"]), /Opción desconocida: --nope/);
  assert.throws(() => parseArgv(["demo", "--nope=1"]), /Opción desconocida: --nope/);
  assert.throws(() => parseArgv(["demo", "--json=1"]), /no acepta un valor/);
  assert.equal(parseArgv(["create", "--title=A=B"]).options.title, "A=B");
  assert.equal(parseArgv(["demo", "--json", "--duration", "20"]).options.duration, "20");
});

test("las duraciones aleatorias aceptadas cumplen el límite", () => {
  let seed = 7;
  const rand = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  let accepted = 0;
  for (let i = 0; i < 1500; i += 1) {
    const preset = [null, "instagram-reels", "youtube-shorts", "tiktok", "x-feed-landscape"][rand(5)];
    const brief = normalizeBrief({ preset, duration: 8 + rand(173), language: ["es", "en"][rand(2)], extendedDuration: true });
    const input = { scenes: Array.from({ length: 2 + rand(40) }, () => ({ headline: "T", voice: words(1 + rand(50)) })) };
    let settled;
    try { settled = settle(input, brief); } catch (error) { assert.match(error.message, /el brief permite|permite el brief/); continue; }
    accepted += 1;
    assert.ok(settled.result.passed, JSON.stringify({ brief, issues: settled.result.issues }));
    assert.ok(estimatePlanDuration(settled.plan, { language: brief.language }) <= maxPlanDuration(brief, formatToSpec(brief.format, brief.preset)) + 0.01);
  }
  assert.ok(accepted > 300);
});
