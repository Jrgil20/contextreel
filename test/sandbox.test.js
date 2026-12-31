import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../scripts/sandbox.sh");
const usable = process.platform === "linux" &&
  spawnSync("bwrap", ["--unshare-all", "--ro-bind", "/", "/", "true"]).status === 0;
const options = { skip: !usable && "requiere Linux con bubblewrap" };

// Replaces src/cli.js: tries to do what the sandbox must prevent and prints the outcome.
const PROBE = `
import fs from "node:fs"; import http from "node:http"; import path from "node:path";
const [, , mode, input, secret, port, root] = process.argv;
const attempt = (fn) => { try { return fn() ?? true; } catch { return false; } };
const reach = await new Promise((resolve) => {
  http.get({ host: "127.0.0.1", port, timeout: 2000 }, () => resolve(true)).on("error", () => resolve(false));
});
console.log(JSON.stringify({
  mode, reach, env: Object.keys(process.env),
  input: attempt(() => fs.readFileSync(input, "utf8")),
  secret: attempt(() => fs.readFileSync(path.dirname(input) + "/" + secret, "utf8")),
  dotenv: attempt(() => fs.readFileSync(root + "/.env", "utf8")),
  writeRepo: attempt(() => fs.writeFileSync(root + "/x", "x")),
  writeInput: attempt(() => fs.writeFileSync(input, "x")),
  writeData: attempt(() => fs.writeFileSync(process.env.CONTEXTREEL_DATA_DIR + "/ok", "x")),
}));
process.exit(0);`;

async function probe(t, flags, env = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.homedir(), ".contextreel-sandbox-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const [root, home, data] = ["repo", "home", "data"].map((name) => path.join(base, name));
  for (const dir of [`${root}/scripts`, `${root}/src`, `${home}/.cache/hyperframes/chrome`, data]) fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(SCRIPT, `${root}/scripts/sandbox.sh`);
  fs.writeFileSync(`${root}/package.json`, '{"type":"module"}');
  fs.writeFileSync(`${root}/src/cli.js`, PROBE);
  fs.writeFileSync(`${root}/.env`, "CLAVE=1");
  fs.writeFileSync(`${home}/brief con espacio.json`, "brief");
  fs.writeFileSync(`${home}/privado.txt`, "privado");
  const server = http.createServer((_req, res) => res.end("ok"));
  await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  t.after(() => server.close());
  const child = spawn("bash", [`${root}/scripts/sandbox.sh`, ...flags, "create", `${home}/brief con espacio.json`, "privado.txt", String(server.address().port), root], {
    env: { PATH: process.env.PATH, HOME: home, CONTEXTREEL_DATA_DIR: data, ELEVENLABS_API_KEY: "clave", GITHUB_TOKEN: "clave", ...env },
  });
  let out = "";
  let err = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { err += chunk; });
  const code = await new Promise((resolve) => { child.on("close", resolve); });
  assert.equal(code, 0, err);
  return { ...JSON.parse(out), dataFile: fs.existsSync(`${data}/ok`) };
}

test("modo aislado: sin red, sin claves y sin acceso al resto del equipo", options, async (t) => {
  const seen = await probe(t, []);
  assert.equal(seen.reach, false);
  assert.equal(seen.input, "brief");
  for (const key of ["secret", "writeRepo", "writeInput"]) assert.equal(seen[key], false, key);
  assert.equal(seen.dotenv, "", ".env debe verse vacío, no fallar al leerse");
  assert.ok(seen.writeData && seen.dataFile);
  assert.ok(!seen.env.some((name) => /KEY|TOKEN/.test(name)), seen.env.join());
});

test("modo aislado con --red: abre la red y .env, no los archivos personales", options, async (t) => {
  const seen = await probe(t, ["--red"]);
  assert.equal(seen.reach, true);
  assert.equal(seen.dotenv, "CLAVE=1");
  for (const key of ["secret", "writeRepo", "writeInput"]) assert.equal(seen[key], false, key);
});

test("modo aislado: rechaza combinaciones que no puede cumplir", options, () => {
  for (const args of [[], ["serve"], ["demo", "--data-dir", "/tmp"]]) {
    assert.equal(spawnSync("bash", [SCRIPT, ...args]).status, 1);
  }
});

test("modo aislado: rechaza carpetas de datos que expondrían el equipo", options, (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.homedir(), ".contextreel-sandbox-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const [root, home] = [`${base}/repo`, `${base}/home`];
  for (const dir of [`${root}/scripts`, `${root}/src`, `${home}/.cache/hyperframes/chrome`, `${home}/projects`, `${base}/ajena`, `${base}/vacia`]) fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(SCRIPT, `${root}/scripts/sandbox.sh`);
  fs.writeFileSync(`${root}/src/cli.js`, "");
  fs.writeFileSync(`${base}/ajena/foto.jpg`, "x");
  fs.symlinkSync(home, `${base}/enlace`);
  const run = (dir) => spawnSync("bash", [`${root}/scripts/sandbox.sh`, "demo"], {
    encoding: "utf8", env: { PATH: process.env.PATH, HOME: home, CONTEXTREEL_DATA_DIR: dir },
  });
  for (const dir of ["/", home, `${home}/.cache/hyperframes/x`, base, root, `${root}/src`, `${base}/enlace`, `${base}/ajena`, "/etc/x", "/tmp"]) {
    const res = run(dir);
    assert.equal(res.status, 1, dir);
    // The generic "not empty" rule must not be what stops these.
    assert.match(res.stderr, dir.endsWith("/ajena") ? /ya tiene otros archivos/ : /no puede (contener|estar dentro)/, dir);
  }
  for (const dir of [`${root}/data`, `${base}/vacia`, `${base}/nueva`]) assert.equal(run(dir).status, 0, dir);
});
