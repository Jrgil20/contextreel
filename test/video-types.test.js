import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { MOTION_IDS, THEME_IDS, VIDEO_TYPE_IDS } from "../src/pipeline/options.js";
import { formatToSpec, normalizeBrief } from "../src/pipeline/brief.js";
import { buildTimeline } from "../src/pipeline/audio.js";
import { checkDidNotRun } from "../src/pipeline/hyperframes.js";
import { resolvePreset } from "../src/pipeline/social-presets.js";
import { normalizeLlmPlan, normalizeScriptPlan, writePlan } from "../src/pipeline/scriptwriter.js";
import { SCENES } from "../src/pipeline/scenes/index.js";
import { resolveTheme } from "../src/pipeline/themes/index.js";
import { assignScenes, chooseLook, lookRecord } from "../src/pipeline/visual/art-director.js";
import { checkCaptions } from "../src/pipeline/visual/caption-check.js";
import { buildThemedFiles } from "../src/pipeline/visual/compose.js";
import { direct } from "../src/pipeline/visual/director.js";
import { checkDiversity, checkStructure } from "../src/pipeline/visual/theme-coherence.js";
import { withMotion } from "../src/pipeline/visual/motion-profiles.js";
import { renderSoundtrack } from "../src/pipeline/visual/music.js";
import { allows, VIDEO_TYPES } from "../src/pipeline/visual/video-types.js";

const EXAMPLES = { lanzamiento: "product-launch", personal: "storytelling-personal", explicativo: "explainer-breakdown", ensayo: "editorial-essay" };
const read = (name) => JSON.parse(fs.readFileSync(new URL(`../examples/tipos/${name}.json`, import.meta.url), "utf8"));

async function video(raw, { history = [], script = null, art = null } = {}) {
  const brief = normalizeBrief(raw);
  const format = formatToSpec(brief.format, brief.preset);
  const draft = script ? normalizeScriptPlan(script, brief, format) : await writePlan(brief, { llm: {} }, { useLlm: false });
  if (art) draft.art = art;
  const look = chooseLook({ brief, plan: draft, history });
  const { plan } = assignScenes(draft, look, brief);
  const timeline = buildTimeline(plan, null, brief, format);
  const theme = withMotion(resolveTheme(look.theme, { brief }), look.motionProfile);
  const parts = { brief, timeline, theme, videoType: look.videoType, format, preset: resolvePreset(brief.preset), subtitleStyle: look.subtitleStyle };
  return { brief, look, plan, parts, board: direct(parts), types: plan.scenes.map((scene) => scene.visual.type) };
}
const compositions = (types) => types.map((type) => SCENES[type].composition);
const assertVaried = (types, where) => compositions(types).forEach((item, i, all) => assert.ok(!i || item !== all[i - 1], `${where}: ${types[i - 1]} y ${types[i]} dividen igual la pantalla`));

test("tipos: el clasificador local reconoce la intención de los cuatro ejemplos", async () => {
  const seen = [];
  for (const [name, type] of Object.entries(EXAMPLES)) {
    const { look, plan, types } = await video(read(name));
    assert.equal(look.videoType, type, name);
    assert.ok(plan.scenes.every((scene) => allows(type, scene.visual)), `${name}: ${types}`);
    if (name === "explicativo") assert.ok(types.includes("split-compare"), "una comparación se ve en dos mitades");
    seen.push(types.map((id, i) => (id === "cta" ? plan.scenes[i].visual.variant : id)));
  }
  for (const [i, a] of seen.entries()) for (const b of seen.slice(i + 1)) assert.deepEqual(a.filter((id) => b.includes(id)), [], "dos tipos distintos no comparten escenas");
});

test("tipos: forzar cada tipo, tema y formato no saca nada de la pantalla ni pisa los subtítulos", async () => {
  for (const videoType of VIDEO_TYPE_IDS) {
    for (const theme of THEME_IDS.filter((id) => id !== "classic")) {
      for (const [format, preset] of [["portrait", "instagram-reels"], ["landscape", null], ["square", null]]) {
        for (const name of Object.keys(EXAMPLES)) {
          const { look, plan, board, types } = await video({ ...read(name), videoType, theme, format, preset });
          const where = `${videoType}/${theme}/${format}/${name}`;
          assert.deepEqual([look.videoType, look.theme], [videoType, theme]);
          assert.ok(plan.scenes.every((scene) => allows(videoType, scene.visual)), `${where}: ${types}`);
          assertVaried(types, where);
          assert.deepEqual(checkCaptions(board), [], where);
          for (const scene of board.scenes) {
            for (const word of [...(scene.poster?.words || []), ...(scene.said?.words || [])]) {
              assert.ok(word.x >= 0 && word.x + word.w <= board.W + 0.1 && word.y >= 0 && word.y + word.size <= board.H, `${where}/${scene.type}: ${word.t}`);
            }
          }
        }
      }
    }
  }
});

test("tipos: el tipo fijado en el brief es un contrato y el automático respeta las escenas del autor", async () => {
  const script = { scenes: [
    { headline: "Así funciona", voice: "Así funciona." },
    { headline: "Tres piezas", voice: "Guion, voz y render.", visual: { type: "bento-grid", items: ["Guion", "Voz", "Render"] } },
    { headline: "Fin", voice: "Hasta luego." },
  ] };
  const forced = await video({ title: "Así funciona", videoType: "storytelling-personal", duration: 20 }, { script });
  assert.ok(!forced.types.includes("bento-grid"));
  assert.ok(forced.plan.scenes.every((scene) => allows("storytelling-personal", scene.visual)));
  const free = await video({ title: "Así funciona", duration: 20 }, { script });
  assert.equal(free.types[1], "bento-grid");
  assert.ok(allows(free.look.videoType, { type: "bento-grid" }));
});

test("tipos: brief, propuesta del LLM y clasificador mandan en ese orden", async () => {
  const art = { videoType: "editorial-essay", theme: "swiss-editorial", motionProfile: "smooth-editorial" };
  assert.equal((await video(read("lanzamiento"), { art })).look.videoType, "editorial-essay");
  const forced = (await video({ ...read("lanzamiento"), videoType: "explainer-breakdown", motionProfile: "snappy" }, { art })).look;
  assert.deepEqual([forced.videoType, forced.motionProfile], ["explainer-breakdown", "snappy"]);
  const brief = normalizeBrief(read("lanzamiento"));
  const scenes = [1, 2, 3].map((n) => ({ kicker: "a", headline: `Idea ${n}`, body: "", voice: `Esto es la idea ${n}.` }));
  assert.deepEqual(normalizeLlmPlan({ art, scenes }, brief).art, art);
  const bad = normalizeLlmPlan({ art: { videoType: "vlog", theme: "<b>", motionProfile: 7 }, scenes }, brief).art;
  assert.ok(Object.values(bad).every((value) => value === undefined));
  assert.equal(normalizeBrief({ videoType: "vlog", motionProfile: "x" }).videoType, "auto");
  assert.equal(normalizeBrief({}).motionProfile, "auto");
});

test("movimiento: cada perfil cambia curvas y cortes sin tocar los colores del tema", () => {
  const theme = resolveTheme("linear-dark");
  const seen = new Set();
  for (const id of MOTION_IDS.filter((item) => !["auto", "theme"].includes(item))) {
    const moved = withMotion(theme, id);
    assert.deepEqual(moved.tones, theme.tones);
    assert.deepEqual(moved.palette, theme.palette);
    seen.add(JSON.stringify(moved.motion));
  }
  assert.equal(seen.size, 3);
  assert.deepEqual(withMotion(theme, "theme").motion, theme.motion);
});

test("subtítulos: el control detecta una caja encima de una tarjeta", () => {
  const scene = { id: "s2", start: 0, captions: { box: { x: 40, y: 800, h: 90 }, chunks: [{ width: 400 }] } };
  const card = { name: "casilla", x: 30, y: 700, w: 500, h: 150 };
  assert.deepEqual(checkCaptions({ H: 1280, scenes: [{ ...scene, occupied: [card] }] }).map((item) => item.code), ["caption_overlap"]);
  assert.deepEqual(checkCaptions({ H: 1280, scenes: [{ ...scene, occupied: [{ ...card, h: 90 }] }] }), []);
  assert.deepEqual(checkCaptions({ H: 850, scenes: [scene] }).map((item) => item.code), ["caption_outside"]);
});

test("tipos: el historial guarda las tres capas y cambia la apertura y el cierre siguientes", async () => {
  const history = [];
  for (let i = 0; i < 6; i += 1) {
    const { look, plan, types } = await video(read("lanzamiento"), { history });
    const record = lookRecord(look, plan);
    assert.equal(record.videoType, "product-launch");
    assert.ok(MOTION_IDS.includes(record.motionProfile));
    assertVaried(types, `video ${i}`);
    const last = history.at(-1);
    if (last) for (const key of ["theme", "hookType", "ctaType"]) assert.notEqual(record[key], last[key], key);
    history.push(record);
  }
});

test("tipos: cada banda sonora es distinta y reproducible", () => {
  const scores = [...new Set(Object.values(VIDEO_TYPES).map((kind) => kind.score))];
  assert.deepEqual(scores.sort(), ["beat", "piano", "pulse"]);
  const sounds = scores.map((score) => {
    const make = () => renderSoundtrack({ total: 4, drop: 1.5, seed: "x", sounds: [], score })[0];
    const track = make();
    assert.deepEqual(track, make());
    assert.ok(track.some((value) => Math.abs(value) > 0.01) && track.every((value) => Math.abs(value) <= 1), score);
    return Buffer.from(track.buffer).toString("base64").slice(0, 200000);
  });
  assert.equal(new Set(sounds).size, 3);
});

test("tipos: la composición de cada tipo no usa la red ni textos sin escapar", async () => {
  for (const name of Object.keys(EXAMPLES)) {
    const { parts } = await video({ ...read(name), title: "</script><img src=x> prueba" });
    const html = buildThemedFiles(parts).files["index.html"];
    assert.ok(!html.includes("<img src=x>"), name);
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html.replaceAll("https://github.com/", "")), name);
  }
});

test("tipos: ningún guion, por raro que sea, produce escenas ajenas ni seguidas iguales", async () => {
  const items = [{ label: "uno", value: 3 }, { label: "dos", value: 5 }];
  const drawings = [null, null, { type: "golpe" }, { type: "kinetic-stack" }, { type: "bars", items }, { type: "metrics", items: [{ value: "79 %", label: "a" }, { value: "20 %", label: "b" }] }, { type: "bento-grid", items: ["Uno", "Dos"] }, { type: "pull-quote" }, { type: "breath" }, { type: "split-compare", left: "Antes", right: "Ahora" }, { type: "terminal", lines: ["$ ls"] }, { type: "cta", variant: "repo-card", query: "a/b" }];
  let seed = 7;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const endings = ["minimal-handle", "recap", "colophon", "soft-close", "search-bar"];
  const check = async (videoType, visuals, history = []) => {
    const script = { scenes: visuals.map((visual, i) => ({ headline: `Titular número ${i + 1}`, voice: "Era un día normal, sin nada especial.", ...(visual ? { visual } : {}) })) };
    const { board, types, look } = await video({ title: "Un día normal", videoType, duration: 150 }, { script, history });
    const findings = [...checkStructure({ scenes: board.scenes, videoType: look.videoType }), ...checkDiversity(board).findings.filter((item) => item.severity === "error")];
    assert.deepEqual(findings, [], `${videoType}: ${types}`);
  };
  // Both found by the independent review.
  await check("editorial-essay", [{ type: "golpe" }, { type: "kinetic-stack" }, drawings[5], null, drawings[4], drawings[4], { type: "kinetic-stack" }, { type: "pull-quote" }]);
  await check("explainer-breakdown", [null, null], [{ theme: "swiss-editorial", hookType: "cover", ctaType: "minimal-handle", subtitleStyle: "pill", sceneTypes: [] }]);
  for (const videoType of [...VIDEO_TYPE_IDS, "auto"]) for (let round = 0; round < 250; round += 1) await check(videoType, Array.from({ length: 2 + next(9) }, () => drawings[next(drawings.length)]), next(2) ? [{ theme: "swiss-editorial", hookType: next(2) ? "cover" : "line-list", ctaType: endings[next(5)], subtitleStyle: "pill", sceneTypes: [] }] : []);
});

test("control: un «no» sin hallazgos significa que el control no llegó a ejecutarse", () => {
  assert.equal(checkDidNotRun({ ok: false, error: "browser" }), true);
  assert.equal(checkDidNotRun({ ok: false, layout: { ok: false, findings: [{ code: "x" }] } }), false);
  assert.equal(checkDidNotRun({ ok: true, layout: { findings: [] } }), false);
});
