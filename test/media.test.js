import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readClip } from "../src/pipeline/scenes/define.js";
import { SCENES } from "../src/pipeline/scenes/index.js";
import { prepareMedia } from "../src/pipeline/visual/media.js";
import { allows, VIDEO_TYPES } from "../src/pipeline/visual/video-types.js";
import { normalizeBrief, formatToSpec } from "../src/pipeline/brief.js";
import { normalizeScriptPlan } from "../src/pipeline/scriptwriter.js";

const timeline = { scenes: [{ id: "s1", start: 0, end: 2, visual: { type: "demo", clip: "app.mp4" } }] };
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), "cr-media-"));

test("grabaciones: solo se acepta un nombre de archivo, nunca una ruta", () => {
  assert.deepEqual(readClip({ clip: "mi demo_2.mp4" }, "demo"), { clip: "mi demo_2.mp4" });
  for (const clip of ["../secreto.mp4", "/etc/x.mp4", "a/b.mp4", "C:\\a.mp4", "https://x.com/a.mp4", ".oculto.mp4", "guion.json", "a.svg", "", undefined]) assert.throws(() => readClip({ clip }, "demo"), /necesita "clip"/, String(clip));
});

test("grabaciones: sin carpeta o sin archivo, el error dice qué falta", async () => {
  const run = (mediaDir) => prepareMedia({ tools: {}, env: {} }, folder(), { timeline, mediaDir, format: { width: 1080, height: 1920 } });
  await assert.rejects(run(undefined), /--media-dir/);
  await assert.rejects(run(folder()), /No existe la grabación «app\.mp4»/);
  assert.deepEqual(await prepareMedia({}, folder(), { timeline: { scenes: [{ id: "s1", visual: { type: "statement" } }] }, format: {} }), {});
});

test("grabaciones: un enlace hacia fuera de la carpeta no se sigue", { skip: process.platform === "win32" }, async () => {
  const dir = folder();
  const secret = path.join(folder(), "privado.mp4");
  fs.writeFileSync(secret, "x");
  fs.symlinkSync(secret, path.join(dir, "app.mp4"));
  await assert.rejects(prepareMedia({ tools: {}, env: {} }, folder(), { timeline, mediaDir: dir, format: { width: 1080, height: 1920 } }), /los enlaces a otras rutas no se siguen/);
});

test("grabaciones: el modo automático nunca las propone", () => {
  for (const id of ["demo", "footage"]) {
    assert.equal(SCENES[id].derive({ headline: "Demo de la app", voice: "Mira la demo." }, {}), null);
    for (const type of Object.values(VIDEO_TYPES)) assert.ok(!type.free.includes(id) && !type.openings.includes(id));
  }
});

test("ejemplos de repositorios: cada guion es válido para su tipo y no repite escena seguida", () => {
  const root = new URL("../examples/repos/", import.meta.url);
  const looks = new Set();
  for (const name of fs.readdirSync(root)) {
    const read = (file) => JSON.parse(fs.readFileSync(new URL(`${name}/${file}.json`, root), "utf8"));
    const brief = normalizeBrief(read("brief"));
    const plan = normalizeScriptPlan(read("guion"), brief, formatToSpec(brief.format, brief.preset));
    plan.scenes.forEach((scene, i, all) => {
      assert.ok(allows(brief.videoType, scene.visual), `${name}: ${scene.visual.type}`);
      assert.notEqual(scene.visual.type, all[i - 1]?.visual.type, `${name}, escena ${i + 1}`);
    });
    looks.add(brief.theme);
  }
  assert.equal(looks.size, 6);
});
