import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { probeMedia, extractPoster } from "../src/pipeline/audio.js";
import { runCommand } from "../src/pipeline/proc.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const posix = { skip: process.platform === "win32" && "requiere grupos de procesos POSIX" };
const node = (code, options) => runCommand(process.execPath, ["-e", code], options);
const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-ola-c-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const alive = (pid) => {
  try { process.kill(pid, 0); } catch { return false; }
  // A zombie waiting for init to reap it is already dead.
  try { return !/^State:\s+Z/m.test(fs.readFileSync(`/proc/${pid}/status`, "utf8")); } catch { return process.platform !== "linux"; }
};
const gone = async (pid) => {
  for (let i = 0; i < 60 && alive(pid); i += 1) await new Promise((r) => { setTimeout(r, 50); });
  return !alive(pid);
};

test("runCommand: captura salida, código y errores de arranque", async () => {
  const ok = await node("console.log('ñ');console.error('e');process.exit(3)");
  assert.deepEqual([ok.code, ok.stdout, ok.stderr], [3, "ñ\n", "e\n"]);
  assert.equal((await runCommand("no-existe-xyz")).code, -1);
});

test("runCommand: corta la salida excesiva", async () => {
  const res = await node("setInterval(()=>process.stdout.write('a'.repeat(65536)),1)", { maxBytes: 100000 });
  assert.ok(res.outputExceeded && res.code !== 0);
  assert.equal(res.stdout.length, 100000);
});

test("runCommand: escala a SIGKILL si el hijo ignora SIGTERM", posix, async () => {
  const res = await node("process.on('SIGTERM',()=>{});setInterval(()=>{},1000)", { timeoutMs: 300, killGraceMs: 200 });
  assert.ok(res.timedOut && res.code !== 0);
});

test("runCommand: un hijo que sale con 0 al recibir SIGTERM no cuenta como éxito", posix, async () => {
  const res = await node("process.on('SIGTERM',()=>process.exit(0));setInterval(()=>{},1000)", { timeoutMs: 400 });
  assert.ok(res.timedOut);
  assert.equal(res.code, -1);
});

test("runCommand: se puede cancelar antes y durante la ejecución", async () => {
  assert.ok((await node("", { signal: AbortSignal.abort() })).aborted);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 200);
  const res = await node("setInterval(()=>{},1000)", { signal: controller.signal });
  assert.ok(res.aborted && !res.timedOut);
});

const grandchild = (stdio) =>
  `const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:${JSON.stringify(stdio)}});console.log(c.pid);c.unref();`;

test("runCommand: el timeout termina también a los nietos", posix, async () => {
  const res = await node(`${grandchild("ignore")}setInterval(()=>{},1000)`, { timeoutMs: 500 });
  assert.ok(await gone(Number(res.stdout)));
});

test("runCommand: no deja un nieto sin tuberías cuando el hijo sale bien", posix, async () => {
  const res = await node(`${grandchild("ignore")}process.exit(0)`);
  assert.equal(res.code, 0);
  assert.ok(await gone(Number(res.stdout)));
});

test("runCommand: el plazo sigue vigente si un nieto retiene las tuberías", posix, async () => {
  const start = Date.now();
  const res = await node(`${grandchild("inherit")}process.exit(0)`, { timeoutMs: 600 });
  assert.ok(res.timedOut && res.code === -1);
  assert.ok(Date.now() - start < 3000);
});

test("runCommand: un error del receptor de líneas no rompe el proceso", async () => {
  const seen = [];
  const res = await node("console.log('uno');console.log('dos');process.stdout.write('tres')", {
    onStdoutLine: (line) => { seen.push(line); throw new Error("receptor"); },
  });
  assert.equal(res.code, 0);
  assert.deepEqual(seen, ["uno", "dos", "tres"]);
  assert.equal((await node("console.log(1)", { onStdoutLine: async () => { throw new Error("async"); } })).code, 0);
});

test("runCommand: la señal al padre llega a los hijos", posix, async (t) => {
  const file = path.join(temp(t), "pid");
  const code = `const {runCommand}=await import(${JSON.stringify(pathToFileURL(path.join(ROOT, "src/pipeline/proc.js")).href)});
    await runCommand(process.execPath,['-e',${JSON.stringify(`require('fs').writeFileSync(${JSON.stringify(file)},String(process.pid));setInterval(()=>{},1000)`)}]);`;
  const parent = spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: "ignore" });
  const exit = new Promise((resolve) => { parent.on("exit", (_c, signal) => resolve(signal)); });
  for (let i = 0; i < 100 && !(fs.existsSync(file) && fs.readFileSync(file, "utf8")); i += 1) await new Promise((r) => { setTimeout(r, 50); });
  parent.kill("SIGINT");
  assert.equal(await exit, "SIGINT");
  assert.ok(await gone(Number(fs.readFileSync(file, "utf8"))));
});

test("ffprobe y ffmpeg: sin claves y solo con archivos locales", posix, async (t) => {
  const dir = temp(t);
  const log = path.join(dir, "log");
  const tool = path.join(dir, "tool");
  fs.writeFileSync(tool, `#!/bin/sh\nenv >> '${log}'\necho "ARGS $*" >> '${log}'\necho '{"format":{},"streams":[]}'\n`, { mode: 0o755 });
  const media = path.join(dir, "a.mp4");
  fs.writeFileSync(media, "x");
  const runtime = { rootDir: dir, tools: { ffmpegPath: tool, ffprobePath: tool }, env: { PATH: process.env.PATH, ELEVENLABS_API_KEY: "clave-x", CONTEXTREEL_LLM_API_KEY: "clave-y" } };
  await probeMedia(runtime, media).catch(() => {});
  await extractPoster(runtime, media, path.join(dir, "p.jpg"));
  const text = fs.readFileSync(log, "utf8");
  assert.doesNotMatch(text, /clave-[xy]/);
  assert.equal(text.match(/ARGS .*-protocol_whitelist file/g).length, 2);
});

const python = ["python3", "python"].find((name) => spawnSync(name, ["--version"]).status === 0);
function kokoro(t, { create, items = [{ id: "s1", text: "hola mundo" }], ...limits }) {
  const dir = temp(t);
  fs.writeFileSync(path.join(dir, "soundfile.py"), "def write(path, samples, rate):\n    open(path, 'w').write('x')\n");
  fs.writeFileSync(path.join(dir, "numpy.py"), "def concatenate(parts):\n    return [x for p in parts for x in p]\n");
  fs.writeFileSync(path.join(dir, "kokoro_onnx.py"), `import time\nclass Kokoro:\n    def __init__(self, model, voices):\n        pass\n    def create(self, text, voice, speed, lang=''):\n${create.split("\n").map((l) => `        ${l}`).join("\n")}\n`);
  const manifest = path.join(dir, "m.json");
  const results = path.join(dir, "r.json");
  fs.writeFileSync(manifest, JSON.stringify({ voice: "v", lang: "es", ...limits, items: items.map((i) => ({ ...i, output: path.join(dir, `${i.id}.wav`) })) }));
  const res = spawnSync(python, [path.join(ROOT, "scripts/kokoro-batch.py"), "m", "v", manifest, results], {
    env: { ...process.env, PYTHONPATH: dir, PYTHONDONTWRITEBYTECODE: "1" }, encoding: "utf8",
  });
  return { code: res.status, stderr: res.stderr, results: JSON.parse(fs.readFileSync(results, "utf8")) };
}
const py = { skip: !python && "requiere Python" };
const overflow = "raise IndexError('index 510 is out of bounds for axis 0 with size 510')";

test("Kokoro: síntesis normal y división por exceso de tokens", py, (t) => {
  const ok = kokoro(t, { create: `if len(text) > 6:\n    ${overflow}\nreturn [0] * 10, 10` });
  assert.equal(ok.code, 0, ok.stderr);
  assert.equal(ok.results.results[0].durationSeconds, 2);
});

test("Kokoro: una sola llamada lenta también agota el plazo", py, (t) => {
  const late = kokoro(t, { create: "time.sleep(0.15)\nreturn [0], 1", deadlineSeconds: 0.05 });
  assert.equal(late.code, 124);
  assert.equal(late.results.error.code, "deadline_exceeded");
  assert.deepEqual(late.results.results, []);
});

test("Kokoro: topes de caracteres, fragmentos y profundidad", py, (t) => {
  const text = "palabra ".repeat(40);
  const items = [{ id: "s1", text }];
  for (const [limits, code] of [[{ maxTotalChars: 10 }, "text_too_long"], [{ maxChunksPerScene: 3 }, "chunk_limit"], [{ maxRetryDepth: 2 }, "depth_limit"]]) {
    const res = kokoro(t, { create: overflow, items, ...limits });
    assert.equal(res.code, 65);
    assert.equal(res.results.error.code, code);
  }
});
