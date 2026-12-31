import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRuntime } from "../src/config.js";
import { FORMATS, normalizeBrief } from "../src/pipeline/brief.js";
import { readCappedBody, readErrorDetail, readLimit, redactSecrets } from "../src/pipeline/http.js";
import { createVideo } from "../src/pipeline/index.js";
import { BudgetError, createJobBudget } from "../src/pipeline/job.js";
import { startServer } from "../src/server.js";
import { extractJsonObject, requestLlmPlan } from "../src/pipeline/llm.js";
import { writePlan } from "../src/pipeline/scriptwriter.js";
import { projectPaths, readStoredProject } from "../src/pipeline/store.js";
import { synthesizePlan, synthesizeWithElevenLabs } from "../src/pipeline/tts.js";

const brief = normalizeBrief({ title: "Tema", duration: 20, keyPoints: ["Uno", "Dos"] });
const plan = { scenes: [{ id: "s1", voice: "Hola" }] };
const signal = new AbortController().signal;
const secretText = "llm-secret eleven-secret sk_1234abcd sk-5678abcd";
const leaks = /llm-secret|eleven-secret|sk_1234|sk-5678/;

function fixture(t, env = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-ola-b-"));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  return {
    dataDir, rootDir: dataDir,
    tools: { hyperframesCli: "no-cli", ffmpegPath: "no-ffmpeg", ffprobePath: "no-ffprobe" },
    env: { ELEVENLABS_API_KEY: "eleven-secret", ...env },
    llm: { configured: true, apiKey: "llm-secret", model: "fake", label: "fake", baseUrl: "https://example.invalid" },
  };
}
const mp3 = (size = 900) => { const b = Buffer.alloc(size); b.write("ID3"); return b; };
const audio = (body = mp3(), type = "audio/mpeg") => new Response(body, { headers: { "Content-Type": type } });
const caps = (selected, ...available) => ({
  tts: { selected, available: Object.fromEntries(["elevenlabs", "kokoro", "sapi"].map((n) => [n, { available: available.includes(n) }])) },
});
const eleven = (runtime, fetchImpl, options = {}) =>
  synthesizeWithElevenLabs(runtime, options.plan || plan, brief, runtime.dataDir, { fetchImpl, retryDelayMs: 0, ...options });
function endless(status = 200, headers = {}) {
  const state = { cancelled: false };
  state.response = new Response(new ReadableStream({
    pull: (c) => c.enqueue(new Uint8Array(1024).fill(97)),
    cancel: () => { state.cancelled = true; },
  }), { status, headers });
  return state;
}

test("límites: rechazan valores inválidos o por encima del máximo", () => {
  assert.equal(readLimit({ env: {} }, "X", 5, 10), 5);
  for (const bad of ["0", "-1", "1.5", "11", "abc", "1e1"]) assert.throws(() => readLimit({ env: { X: bad } }, "X", 5, 10), /entre 1 y 10/);
});

test("HTTP: una respuesta sin fin se corta y se cancela", async () => {
  const stream = endless();
  await assert.rejects(readCappedBody(stream.response, 4096, signal), /supera el límite/);
  assert.ok(stream.cancelled);
  await assert.rejects(readCappedBody(new Response("x", { headers: { "content-length": "9999" } }), 100, signal), /supera el límite/);
});

test("HTTP: los errores no filtran claves", async (t) => {
  const runtime = fixture(t);
  assert.doesNotMatch(await readErrorDetail(runtime, new Response(secretText), signal), leaks);
  assert.equal(redactSecrets({}, "disk-full, task_list y sk-5678abcd"), "disk-full, task_list y [oculto]");
});

test("LLM: límites, redirecciones y claves", async (t) => {
  const runtime = fixture(t);
  const calls = [];
  const bad = async (_url, init) => { calls.push(init); return Response.json({ choices: [{ message: { content: "no-json-secreto" } }] }); };
  await assert.rejects(requestLlmPlan(runtime, brief, FORMATS.portrait, { fetchImpl: bad }));
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.redirect === "error" && JSON.parse(c.body).max_tokens === 2048));
  assert.equal(calls[0].signal, calls[1].signal);
  assert.doesNotMatch(calls[1].body, /no-json-secreto/);
  const huge = endless();
  await assert.rejects(requestLlmPlan(runtime, brief, FORMATS.portrait, { fetchImpl: async () => huge.response }), /supera el límite/);
  await assert.rejects(
    requestLlmPlan(runtime, brief, FORMATS.portrait, { fetchImpl: async () => new Response(secretText, { status: 401 }) }),
    (e) => e.status === 401 && !leaks.test(e.message),
  );
});

test("LLM: extracción lineal y acotada", () => {
  assert.deepEqual(extractJsonObject('x ```json\n{"a":1}\n``` y'), { a: 1 });
  assert.throws(() => extractJsonObject("a".repeat(100 * 1024 + 1)), /100 KiB/);
  const start = performance.now();
  assert.throws(() => extractJsonObject("```".repeat(30000)));
  assert.ok(performance.now() - start < 300);
});

test("LLM: cancelar el trabajo no cae al compositor, un timeout propio sí", async (t) => {
  const runtime = fixture(t);
  const controller = new AbortController();
  controller.abort(new Error("cancelado"));
  await assert.rejects(writePlan(brief, runtime, { signal: controller.signal, fetchImpl: async () => { throw new Error("no"); } }), /cancelado/);
  const offline = await writePlan(brief, runtime, { signal, fetchImpl: async () => { throw new DOMException("t", "TimeoutError"); } });
  assert.equal(offline.meta.writer, "offline");
});

test("ElevenLabs: no repite el pago tras timeout o caída, y sí una vez tras 500", async (t) => {
  for (const [failure, expected] of [
    [() => { throw new DOMException("t", "TimeoutError"); }, 1],
    [() => { throw new TypeError("fetch failed"); }, 1],
    [() => new Response("x", { status: 504 }), 1],
    [() => new Response("quota_exceeded", { status: 401 }), 1],
    [() => new Response("x", { status: 500 }), 2],
  ]) {
    let calls = 0;
    await assert.rejects(eleven(fixture(t), async (_u, init) => { calls += 1; assert.equal(init.redirect, "error"); return failure(); }));
    assert.equal(calls, expected);
  }
});

test("ElevenLabs: el presupuesto de caracteres incluye los reintentos", async (t) => {
  let calls = 0;
  const run = (max, response) => eleven(fixture(t, { CONTEXTREEL_ELEVENLABS_MAX_CHARS: max }), async () => { calls += 1; return response(); });
  await assert.rejects(run("3", audio), BudgetError);
  assert.equal(calls, 0);
  await assert.rejects(run("7", () => new Response("x", { status: 500 })), BudgetError);
  assert.equal(calls, 1);
});

test("ElevenLabs: rechaza audio enorme, de otro tipo o sin cabecera MP3", async (t) => {
  const small = { CONTEXTREEL_AUDIO_CLIP_MAX_BYTES: "2000" };
  const stream = endless(200, { "Content-Type": "audio/mpeg" });
  await assert.rejects(eleven(fixture(t, small), async () => stream.response), /supera el límite/);
  assert.ok(stream.cancelled);
  await assert.rejects(eleven(fixture(t), async () => audio(mp3(), "text/html")), /tipo de contenido/);
  await assert.rejects(eleven(fixture(t), async () => audio(Buffer.alloc(900))), /cabecera MP3/);
  const two = { scenes: [{ id: "s1", voice: "Hola" }, { id: "s2", voice: "Hola" }] };
  await assert.rejects(eleven(fixture(t, { CONTEXTREEL_AUDIO_MAX_BYTES: "1800" }), async () => audio(mp3(1000)), { plan: two }), BudgetError);
});

test("voz: el fallback conserva los MP3 pagados y no repite motores fallidos", async (t) => {
  const runtime = fixture(t);
  const budget = createJobBudget(runtime);
  const tried = [];
  const providers = {
    elevenlabs: (_r, _p, _b, dir) => { tried.push("elevenlabs"); fs.writeFileSync(path.join(dir, "s1.mp3"), mp3()); throw new Error(secretText); },
    kokoro: () => { tried.push("kokoro"); return { provider: "kokoro", perScene: [] }; },
  };
  const options = { budget, providers, caps: caps("elevenlabs", "elevenlabs", "kokoro") };
  const first = await synthesizePlan(runtime, plan, brief, runtime.dataDir, options);
  assert.equal(first.fallback.to, "kokoro");
  assert.doesNotMatch(JSON.stringify(first), leaks);
  assert.ok(fs.existsSync(path.join(runtime.dataDir, "assets/audio/s1.mp3")));
  await synthesizePlan(runtime, plan, brief, runtime.dataDir, options);
  assert.deepEqual(tried, ["elevenlabs", "kokoro", "kokoro"]);
});

test("voz: un fallo local nunca sube a un motor de pago y el presupuesto detiene todo", async (t) => {
  const runtime = fixture(t);
  const tried = [];
  const base = { caps: caps("kokoro", "elevenlabs", "kokoro") };
  const result = await synthesizePlan(runtime, plan, brief, runtime.dataDir, {
    ...base, providers: { elevenlabs: () => tried.push("pago"), kokoro: () => { throw new Error("x"); } },
  });
  assert.equal(result.provider, "silent");
  await assert.rejects(synthesizePlan(runtime, plan, brief, runtime.dataDir, {
    ...base, providers: { kokoro: () => { throw new BudgetError("tope"); } },
  }), /tope/);
  assert.deepEqual(tried, []);
});

test("trabajo: el plazo común se distingue de la cancelación", async (t) => {
  const budget = createJobBudget(fixture(t, { CONTEXTREEL_JOB_TIMEOUT_MS: "20" }));
  budget.check();
  await new Promise((resolve) => { setTimeout(resolve, 60); });
  assert.throws(() => budget.check(), /tiempo máximo del trabajo/);
  const controller = new AbortController();
  const cancelled = createJobBudget(fixture(t), controller.signal);
  controller.abort();
  assert.throws(() => cancelled.check(), /se canceló/);
  // The first cause wins even if the deadline also expires during cleanup.
  const outer = new AbortController();
  const both = createJobBudget(fixture(t, { CONTEXTREEL_JOB_TIMEOUT_MS: "20" }), outer.signal);
  outer.abort();
  await new Promise((resolve) => { setTimeout(resolve, 60); });
  assert.match(both.failure().message, /se canceló/);
});

const video = (t, env, options) => {
  const { dataDir } = fixture(t);
  // These tests stop before running FFmpeg, so they must not depend on it being installed.
  const runtime = createRuntime({ dataDir, useDotEnv: false, env: { PATH: process.env.PATH, ...env } });
  runtime.tools = { ...runtime.tools, ffmpegPath: "no-ffmpeg", ffprobePath: "no-ffprobe" };
  return { runtime, run: () => createVideo(runtime, brief, { projectId: "prueba-b", ...options }) };
};

test("pipeline: un motor forzado no disponible da un error claro antes de escribir el guion", async (t) => {
  const { runtime, run } = video(t, { CONTEXTREEL_TTS: "elevenlabs" });
  await assert.rejects(run(), /motor de voz forzado \(elevenlabs\) no está disponible/);
  assert.equal(readStoredProject(runtime, "prueba-b").status, "failed");
});

test("pipeline: un guion no aprobado se detiene antes de la voz", async (t) => {
  const { runtime, run } = video(t, { CONTEXTREEL_TTS: "silent" }, {
    maxPlanPasses: 1, script: { scenes: [{ headline: "T".repeat(80), voice: "Uno" }, { headline: "B", voice: "Dos" }] },
  });
  await assert.rejects(run(), /calidad de guion no aprobado/);
  assert.ok(!fs.existsSync(path.join(projectPaths(runtime, "prueba-b").compositionDir, "assets", "audio")));
});

test("pipeline: la segunda pasada de voz se adapta al ritmo real o no se paga", async (t) => {
  const clips = (secondsPerWord) => {
    const totals = [];
    const tts = (_r, p) => {
      totals.push(p.scenes.length);
      return { provider: "kokoro", hasAudio: true, perScene: p.scenes.map((s) => ({ hasAudio: true, durationSeconds: s.voice.split(" ").length * secondsPerWord })) };
    };
    return { totals, tts };
  };
  const script = { scenes: Array.from({ length: 8 }, (_, i) => ({ headline: `E${i}`, voice: "Mira cómo funcionan estas máquinas usando agua." })) };
  const { runtime } = video(t, { CONTEXTREEL_TTS: "auto" });
  for (const [pace, passes] of [[0.56, 1], [0.45, 2]]) {
    const { totals, tts } = clips(pace);
    await assert.rejects(createVideo(runtime, brief, {
      projectId: `ritmo-${passes}`, script, maxVisualPasses: 0,
      synthesizePlanImpl: (_r, p) => tts(_r, p),
    }), passes === 1 ? /voz y duración real no aprobado/ : /check no se ejecutó/);
    assert.equal(totals.length, passes);
  }
});

test("HTTP: un error mayor que el tope conserva su clasificación y su reintento", async (t) => {
  const big = `<html>${"x".repeat(5000)}</html>`;
  let calls = 0;
  const failing = (status) => eleven(fixture(t), async () => { calls += 1; return new Response(big, { status }); });
  await assert.rejects(failing(402), (e) => e.httpStatus === 402 && e.quotaExhausted);
  assert.equal(calls, 1);
  await assert.rejects(failing(502), (e) => e.httpStatus === 502);
  assert.equal(calls, 3);
  await assert.rejects(requestLlmPlan(fixture(t), brief, FORMATS.portrait, { fetchImpl: async () => new Response(big, { status: 401 }) }), (e) => e.status === 401);
});

test("HTTP: no se filtra una clave con espacios ni cortada por el tope", async (t) => {
  const key = "clavesinprefijo0123456789abcdef";
  const runtime = fixture(t, { ELEVENLABS_API_KEY: ` ${key} ` });
  assert.doesNotMatch(redactSecrets(runtime, `Invalid key: ${key}`), /clavesinprefijo/);
  // Every position around the cap and around the dropped tail.
  for (let offset = 3780; offset <= 4096; offset += 1) {
    const body = `${" ".repeat(offset)}${key}${"x".repeat(500)}`;
    assert.doesNotMatch(await readErrorDetail(runtime, new Response(body), signal), /cla/, `posición ${offset}`);
  }
});

test("Kokoro: el lote recibe el tope del trabajo y no uno propio", async (t) => {
  const runtime = fixture(t, { PATH: process.env.PATH });
  const seen = path.join(runtime.dataDir, "visto.json");
  const fake = path.join(runtime.dataDir, "python");
  // cp keeps the manifest that would reach kokoro-batch.py.
  fs.writeFileSync(fake, `#!/bin/sh\ncp "$4" '${seen}'\nexit 124\n`, { mode: 0o755 });
  fs.mkdirSync(path.join(runtime.dataDir, "scripts"));
  for (const name of ["scripts/kokoro-batch.py", "modelo", "voces"]) fs.writeFileSync(path.join(runtime.dataDir, name), "x");
  const cli = path.join(runtime.dataDir, "cli");
  const gsap = path.join(runtime.dataDir, "gsap");
  for (const f of [cli, gsap]) fs.writeFileSync(f, "x");
  Object.assign(runtime.tools, { pythonPath: fake, hyperframesCli: cli, hyperframesDir: runtime.dataDir, gsapPath: gsap });
  Object.assign(runtime.env, { HYPERFRAMES_KOKORO_MODEL: path.join(runtime.dataDir, "modelo"), HYPERFRAMES_KOKORO_VOICES: path.join(runtime.dataDir, "voces") });
  runtime.ttsPreference = "kokoro";
  const long = { scenes: [{ id: "s1", voice: "hola ".repeat(5000) }] };
  await assert.rejects(synthesizePlan(runtime, long, brief, runtime.dataDir, { caps: caps("kokoro", "kokoro") }), /tiempo de síntesis/);
  assert.equal(JSON.parse(fs.readFileSync(seen, "utf8")).maxTotalChars, 25000);
});

test("voz: synthesizePlan tampoco cambia en silencio un motor forzado", async (t) => {
  const runtime = { ...fixture(t), ttsPreference: "elevenlabs" };
  await assert.rejects(synthesizePlan(runtime, plan, brief, runtime.dataDir, { caps: caps("kokoro", "kokoro") }), /no está disponible/);
});

async function post(studio) {
  const res = await fetch(`${studio.url}/api/projects`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief: { title: "T" } }),
  });
  return (await res.json()).projectId;
}

test("servidor: al cerrar se cancela el trabajo en curso", async (t) => {
  const { dataDir } = fixture(t);
  const runtime = createRuntime({ dataDir, useDotEnv: false, env: { PATH: "" } });
  let seen;
  const studio = await startServer({
    runtime, port: 0, quiet: true,
    createVideoImpl: (_r, _b, options) => {
      seen = options.signal;
      return new Promise((_resolve, reject) => { options.signal.addEventListener("abort", () => reject(options.signal.reason)); });
    },
  });
  await post(studio);
  await studio.close();
  assert.ok(seen.aborted);
});

test("servidor: un límite mal configurado deja el proyecto como fallido en disco", async (t) => {
  const { dataDir } = fixture(t);
  const runtime = createRuntime({ dataDir, useDotEnv: false, env: { PATH: "", CONTEXTREEL_JOB_TIMEOUT_MS: "0" } });
  const studio = await startServer({ runtime, port: 0, quiet: true });
  t.after(() => studio.close());
  const id = await post(studio);
  await new Promise((resolve) => { setTimeout(resolve, 50); });
  const stored = readStoredProject(runtime, id);
  assert.equal(stored.status, "failed");
  assert.match(stored.error, /CONTEXTREEL_JOB_TIMEOUT_MS/);
});

test("pipeline: un video interrumpido queda registrado y el estudio lo marca como fallido", async (t) => {
  let during = null;
  const { runtime, run } = video(t, { CONTEXTREEL_TTS: "elevenlabs" }, {
    onEvent: () => { during ??= fs.readFileSync(projectPaths(runtime, "prueba-b").projectFile, "utf8"); },
  });
  await assert.rejects(run());
  assert.equal(JSON.parse(during).status, "running");
  // Leave the disk as it was mid-job, as if the process had been killed.
  fs.writeFileSync(projectPaths(runtime, "prueba-b").projectFile, during);
  const studio = await startServer({ runtime, port: 0, quiet: true });
  t.after(() => new Promise((resolve) => { studio.server.close(resolve); }));
  const stored = readStoredProject(runtime, "prueba-b");
  assert.equal(stored.status, "failed");
  assert.match(stored.error, /se interrumpió/);
});
