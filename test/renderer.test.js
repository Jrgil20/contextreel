import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRuntime, detectCapabilities, resolveRenderer, resolveTools } from "../src/config.js";
import { encodeArgs, renderWithBrowser, resolveRequest } from "../src/pipeline/browser-render.js";
import { listFallbacks } from "../src/pipeline/index.js";
import { checkVideo, renderVideo, requireRenderer } from "../src/pipeline/renderer.js";

const BOTH = { hyperframesCli: "hf", chromePath: "chrome", gsapPath: "gsap", ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" };

function scenario({ preference = "auto", tools = {}, fails = false } = {}) {
  const calls = [];
  const warnings = [];
  const engines = {
    hyperframes: async () => { calls.push("hyperframes"); if (fails) throw new Error("HyperFrames render falló"); return {}; },
    browser: async () => { calls.push("browser"); return {}; },
  };
  const runtime = { rendererPreference: preference, tools: { ...BOTH, ...tools } };
  const hooks = { engines, onWarning: (message) => warnings.push(message) };
  return { calls, warnings, render: (options = {}) => renderVideo(runtime, "dir", "out.mp4", options, hooks), check: (options = {}) => checkVideo(runtime, "dir", options, hooks) };
}

test("render: HyperFrames es el motor por defecto y el respaldo no se toca si todo va bien", async () => {
  const s = scenario();
  assert.equal((await s.render()).renderer, "hyperframes");
  assert.deepEqual([s.calls, s.warnings], [["hyperframes"], []]);
});

test("render: si HyperFrames falla o no está, entra el respaldo con un aviso", async () => {
  const failed = scenario({ fails: true });
  assert.equal((await failed.render()).renderer, "browser");
  assert.deepEqual(failed.calls, ["hyperframes", "browser"]);
  assert.match(failed.warnings[0], /falló.*respaldo/);
  const missing = scenario({ tools: { hyperframesCli: null } });
  assert.equal((await missing.check()).renderer, "browser");
  assert.deepEqual(missing.calls, ["browser"]);
  assert.match(missing.warnings[0], /no está instalado.*no mide contraste/);
});

test("render: el proyecto anota cada parte que usó un respaldo", () => {
  const list = (preference, extra = {}) => listFallbacks({
    runtime: { rendererPreference: preference, llm: { label: "LLM (m)" } }, plan: { meta: {} }, check: { renderer: "hyperframes" }, render: { renderer: "browser", fallbackReason: "falló" }, ...extra,
  }).map((item) => item.part);
  assert.deepEqual(list("auto"), ["render"]);
  assert.deepEqual(list("browser"), [], "elegirlo no es un respaldo");
  assert.deepEqual(list("auto", { plan: { meta: { fallbackFromLlmError: "HTTP 503" } }, voice: { from: "elevenlabs", toLabel: "Kokoro", reason: "cuota" }, check: { renderer: "browser" } }), ["guion", "voz", "control de calidad", "render"]);
});

test("render: un motor forzado no se cambia por otro", async () => {
  const only = scenario({ preference: "hyperframes", fails: true });
  await assert.rejects(only.render(), /falló/);
  assert.deepEqual(only.calls, ["hyperframes"]);
  const browser = scenario({ preference: "browser" });
  await browser.render();
  assert.deepEqual(browser.calls, ["browser"]);
  // The full quality control is kept while HyperFrames is installed.
  await browser.check();
  assert.deepEqual(browser.calls, ["browser", "hyperframes"]);
});

test("render: sin Chrome no hay respaldo y un trabajo cancelado no lo usa", async () => {
  const s = scenario({ fails: true, tools: { chromePath: null } });
  await assert.rejects(s.render(), /falló/);
  const cancelled = scenario({ fails: true });
  await assert.rejects(cancelled.render({ signal: AbortSignal.abort(new Error("cancelado")) }), /cancelado/);
  assert.deepEqual(cancelled.calls, ["hyperframes"]);
});

test("render: si nada puede dibujar el video, se avisa antes de gastar en voz", () => {
  const need = (rendererPreference, tools) => () => requireRenderer({ rendererPreference, tools: { ...BOTH, ...tools } });
  assert.doesNotThrow(need("auto", { chromePath: null, hyperframesCli: process.execPath }));
  assert.doesNotThrow(need("auto", { hyperframesCli: null }));
  assert.throws(need("auto", { hyperframesCli: null, chromePath: null }), /HyperFrames/);
  assert.throws(need("hyperframes", { hyperframesCli: null }), /HyperFrames/);
  assert.throws(need("browser", { chromePath: null }), /CONTEXTREEL_CHROME_PATH/);
});

test("render: la configuración acepta tres motores y el diagnóstico dice cuál se usará", async () => {
  assert.equal(resolveRenderer(undefined), "auto");
  assert.equal(resolveRenderer(" Browser "), "browser");
  assert.throws(() => resolveRenderer("remotion"), /auto, hyperframes o browser/);
  const engineFor = async (env, tools) => (await detectCapabilities(createRuntime({ dataDir: os.tmpdir(), useDotEnv: false, env, tools: { ...BOTH, ...tools } }), { probeTts: false })).engine;
  assert.equal((await engineFor({ CONTEXTREEL_RENDERER: "" }, {})).renderer, "hyperframes");
  const backup = await engineFor({ CONTEXTREEL_RENDERER: "auto" }, { hyperframesCli: null });
  assert.deepEqual([backup.renderer, backup.ready], ["browser", true]);
  assert.equal((await engineFor({ CONTEXTREEL_RENDERER: "hyperframes" }, { hyperframesCli: null })).ready, false);
  assert.equal(resolveTools({ PATH: "", CONTEXTREEL_CHROME_PATH: "/no/existe/chrome" }).chromePath, null);
});

test("render: el navegador solo puede leer archivos de la composición", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-render-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, "composition");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "index.html"), "x");
  fs.writeFileSync(path.join(base, "secreto.txt"), "x");
  const ask = (url) => resolveRequest(dir, url);
  assert.equal(ask("http://contextreel.local/index.html"), fs.realpathSync(path.join(dir, "index.html")));
  assert.ok(fs.existsSync(ask("http://contextreel.local/__fonts/interClassic.woff2")));
  for (const url of ["http://contextreel.local/..%2Fsecreto.txt", "http://contextreel.local/%2e%2e%2fsecreto.txt", "http://contextreel.local/__fonts/metrics.json", "https://example.com/index.html", "file:///etc/passwd", "http://127.0.0.1/index.html", "http://contextreel.local/%00", "http://contextreel.local/%zz"]) assert.equal(ask(url), null, url);
  if (process.platform !== "win32") {
    fs.symlinkSync(path.join(base, "secreto.txt"), path.join(dir, "enlace.txt"));
    assert.equal(ask("http://contextreel.local/enlace.txt"), null);
  }
});

test("render: cada audio se coloca en su segundo sin bajar el volumen de los demás", () => {
  const args = encodeArgs({ fps: 30, duration: 12, outputFile: "v.mp4", audio: [{ file: "a.wav", start: 0, duration: 3, volume: 1, mono: true }, { file: "b.wav", start: 4.25, duration: 5, volume: 0.5 }] });
  const filter = args[args.indexOf("-filter_complex") + 1];
  assert.match(filter, /\[2:a\].*volume=0\.5,adelay=4250:all=1\[a1\]/);
  assert.match(filter, /\[1:a\]pan=stereo\|c0=c0\|c1=c0,/);
  assert.match(filter, /amix=inputs=2:duration=longest:normalize=0,apad,atrim=duration=12/);
  assert.equal(encodeArgs({ fps: 30, duration: 12, outputFile: "v.mp4", audio: [] }).includes("aac"), false);
});

test("render: un navegador que no arranca da un error claro y no deja archivos", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-render-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const runtime = { env: { PATH: process.env.PATH }, tools: { ...BOTH, chromePath: process.execPath } };
  const output = path.join(dir, "v.mp4");
  await assert.rejects(renderWithBrowser(runtime, dir, output, { format: { id: "portrait", width: 720, height: 1280 } }), /No se pudo abrir Chrome/);
  assert.equal(fs.existsSync(output), false);
  await assert.rejects(renderWithBrowser({ env: {}, tools: {} }, dir, output, { format: { id: "portrait", width: 720 } }), /necesita Chrome.*FFmpeg.*GSAP/);
});
