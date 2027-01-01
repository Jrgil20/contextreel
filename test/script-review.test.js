import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { formatReview, reviewScript } from "../src/pipeline/script-review.js";
import { findScene } from "../src/pipeline/scenes/index.js";
import { VIDEO_TYPES } from "../src/pipeline/visual/video-types.js";

const load = (file) => JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const example = (name) => [load(`examples/${name}/brief.json`), load(`examples/${name}/guion.json`)];
const codes = (review) => review.notes.map((note) => note.code);

test("un guion cuidado pasa sin avisos", () => {
  for (const name of ["repos/arrow-maze", "repos/perspectiva-horaria", "repos/animated-readme-kit"]) {
    const review = reviewScript(...example(name));
    assert.deepEqual(review.notes, [], name);
    assert.match(formatReview(review), /Eso no dice que el guion sea bueno/);
  }
});

test("señala por qué un guion correcto puede resultar plano", () => {
  const review = reviewScript(...example("como-funciona-contextreel"));
  assert.equal(review.ok, true);
  for (const code of ["OPENING_SPLIT", "PANELS_IN_A_ROW", "CARDS_TOO_FAST", "TOO_MUCH_TEXT", "FIGURE_WITHOUT_SOURCE"]) assert.ok(codes(review).includes(code), code);
});

test("el ejemplo completo de la guía pasa sin avisos", () => {
  const guide = fs.readFileSync(new URL("../docs/HACER-UN-VIDEO.md", import.meta.url), "utf8");
  const [brief, script] = [...guide.slice(guide.indexOf("## Ejemplo completo")).matchAll(/```json\n([\s\S]*?)```/g)].map((match) => JSON.parse(match[1]));
  assert.deepEqual(reviewScript(brief, script).notes, []);
  const words = script.scenes.map((scene) => scene.voice.split(/\s+/).length);
  assert.ok(Math.max(...words) <= 12);
  assert.ok(words.reduce((sum, count) => sum + count, 0) <= brief.duration * 2);
});

test("señala voces de apuntes, listas leídas y direcciones repetidas", () => {
  const brief = { title: "Tu brief se vuelve video", videoType: "explainer-breakdown", theme: "linear-dark", duration: 30, preset: "x-vertical" };
  const scenes = [
    { headline: "Tu *brief* ya es video", voice: "Dejas de editar: tu brief se vuelve video.", visual: { type: "split-panel", items: ["Tú escribes", "El video sale"] } },
    { headline: "Lo que escribes", voice: "Tema, audiencia, objetivo y claves.", visual: { type: "line-list", items: ["Tema", "Audiencia", "Objetivo", "Puntos clave"] } },
    { headline: "Se corrige", voice: "Texto rápido: alarga. Voz larga: recorta y regraba.", visual: { type: "statement" } },
    { headline: "Prueba en *github.com/Jrgil20/contextreel*", voice: "Prueba ContextReel hoy.", visual: { type: "cta", variant: "minimal-handle" } },
  ];
  const found = codes(reviewScript(brief, { scenes }));
  for (const code of ["VOICE_LIKE_NOTES", "LIST_READ_ALOUD", "ADDRESS_TWICE"]) assert.ok(found.includes(code), code);
  scenes[0].voice = "Escribes un brief, y a las 10:45 ya es video.";
  scenes[1].voice = "Le cuentas el tema, la audiencia y lo que quieres lograr.";
  scenes[2].voice = "Esto es así: si un texto pasa muy rápido, alarga la escena.";
  scenes[3].headline = "Pruébalo con *tu idea*";
  assert.deepEqual(codes(reviewScript(brief, { scenes })).filter((code) => /VOICE|LIST|ADDRESS/.test(code)), []);
});

test("avisa de lo que el sistema cambiaría en silencio", () => {
  const [brief, script] = example("repos/arrow-maze");
  const scenes = structuredClone(script.scenes);
  scenes[0].headline = "Un titular larguísimo ".repeat(12);
  scenes[1].visual = { type: "no-existe" };
  scenes[2].visual = { type: "metrics", items: [] };
  const review = reviewScript({ ...brief, videotype: "product-launch", theme: "neon" }, { ...script, scenes });
  assert.equal(review.ok, false);
  for (const code of ["UNKNOWN_FIELD", "UNKNOWN_VALUE", "HEADLINE_CUT", "UNKNOWN_SCENE", "SCENE_DATA_MISSING"]) assert.ok(codes(review).includes(code), code);
  assert.match(formatReview(review), /^CORRIGE/);
});

test("detecta la misma composición dos veces seguidas", () => {
  const review = reviewScript(...example("dev-ai-toolkit"));
  const note = review.notes.find((item) => item.code === "SCENE_REPLACED");
  assert.equal(note.scene, "s4");
});

test("«todo» no es un texto pendiente, y las horas no son cifras sin origen", () => {
  const [brief, script] = example("repos/arrow-maze");
  const scenes = structuredClone(script.scenes);
  scenes[1].voice = "Todo empieza a las 10:45 de la noche.";
  assert.deepEqual(codes(reviewScript(brief, { ...script, scenes })).filter((code) => /PLACEHOLDER|FIGURE/.test(code)), []);
  scenes[1].headline = "Más de *850* personas";
  assert.ok(codes(reviewScript(brief, { ...script, scenes })).includes("FIGURE_WITHOUT_SOURCE"));
  assert.ok(!codes(reviewScript({ ...brief, context: "850 personas, según el registro." }, { ...script, scenes })).includes("FIGURE_WITHOUT_SOURCE"));
});

test("un guion inservible da una indicación, no un fallo", () => {
  const [brief] = example("repos/arrow-maze");
  const review = reviewScript(brief, { scenes: [] });
  assert.deepEqual(codes(review), ["SCRIPT_REJECTED"]);
  assert.throws(() => reviewScript([], {}), /objeto JSON/);
});

test("la guía solo ofrece escenas que existen y que su tipo de video permite", () => {
  const rows = fs.readFileSync(new URL("../docs/HACER-UN-VIDEO.md", import.meta.url), "utf8").split("\n").filter((line) => /^\| `[a-z]+-[a-z]+` \|/.test(line));
  assert.equal(rows.length, Object.keys(VIDEO_TYPES).length);
  for (const row of rows) {
    const [, type, openings, bodies] = row.split("|").map((cell) => cell.trim().replaceAll("`", ""));
    for (const id of openings.split(", ")) assert.ok(findScene(id) && VIDEO_TYPES[type].openings.includes(id), `${type}: ${id}`);
    for (const id of bodies.split(", ")) assert.ok(findScene(id) && VIDEO_TYPES[type].bodies.includes(id), `${type}: ${id}`);
  }
});
