import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseArgv } from "../src/cli.js";
import { heardWords, listenVoices } from "../src/pipeline/visual/listen.js";
import { spokenWords } from "../src/pipeline/visual/voice-sync.js";

const starts = (found) => found.words.map((word) => word.start);

test("escuchar: cada palabra toma su momento y, tras una pausa, el del sonido", () => {
  const envelope = Float32Array.from({ length: 200 }, (_, i) => (i < 60 || (i >= 100 && i < 190) ? 0.8 : 0));
  const found = heardWords("Uno, dos tres.", [["Uno,", 0.05, 0.5], ["dos", 0.85, 1.3], ["tres.", 1.4, 1.9]], { duration: 2, envelope });
  assert.deepEqual(starts(found), [0, 1, 1.4]);
  assert.deepEqual(found.doubts, []);
});

test("escuchar: avisa de la palabra que suena distinta, no de una cifra", () => {
  const wrong = heardWords("La base se tumba", [["La", 0, 0.2], ["base", 0.2, 0.5], ["se", 0.5, 0.7], ["tomba", 0.7, 1]], { duration: 1 });
  assert.deepEqual(wrong.doubts, [{ written: "tumba", heard: "tomba" }]);
  assert.deepEqual(starts(wrong), [0, 0.2, 0.5, 0.7]);
  const figure = heardWords("Son treinta y nueve pruebas que pasan", [["Son", 0, 0.3], ["39", 0.3, 1.2], ["pruebas", 1.2, 1.6], ["que", 1.6, 1.8], ["pasan", 1.8, 2]], { duration: 2 });
  assert.deepEqual(figure.doubts, []);
  const said = (text, word) => heardWords(text, text.split(" ").map((item, i) => [i === 1 ? word : item, i, i + 1]), { duration: 3 }).doubts.length;
  assert.deepEqual([said("usa GPT4 ahora", "GPT5"), said("hay dos errores", "3"), said("hay dos errores", "2"), said("son mil euros", "1.000"), said("hay twenty-one errors", "21"), said("hay quince errores", "1,5"), said("hay 15 errores", "1,5")], [1, 1, 0, 0, 0, 1, 1]);
  assert.deepEqual(heardWords("son seis. Seis golpes", [["son", 0, 1], ["6.", 1, 2], ["6", 2, 3], ["golpes", 3, 4]], { duration: 4 }).doubts, []);
  const other = heardWords("hoy hay dos malas noticias", [["hoy", 0, 0.3], ["hay", 0.3, 0.6], ["3", 0.6, 0.9], ["buenas", 0.9, 1.3], ["noticias", 1.3, 2]], { duration: 2 });
  assert.deepEqual(other.doubts, [{ written: "dos malas", heard: "3 buenas" }]);
  assert.deepEqual(starts(figure), [0, 0.3, 0.6, 0.9, 1.2, 1.6, 1.8]);
});

test("escuchar: un audio que no corresponde al guion no da tiempos", () => {
  assert.equal(heardWords("Uno dos tres cuatro", [["Otra", 0, 1], ["cosa", 1, 2]], { duration: 2 }), null);
  assert.equal(heardWords("Uno dos", [], { duration: 2 }), null);
});

test("escuchar: sin Python avisa, limpia y deja la estimación de siempre", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "cr-listen-"));
  const voices = { s1: { samples: new Float32Array(48000), envelope: null } };
  const warnings = [];
  const timeline = { scenes: [{ id: "s1", voice: "Uno dos", audioFile: path.join(folder, "s1.wav"), audioDuration: 1 }] };
  const budget = { check() {}, limit: () => ({}) };
  assert.equal(await listenVoices({ tools: {}, env: {} }, timeline, voices, { onWarning: (text) => warnings.push(text), budget }), 0);
  assert.match(warnings[0], /se estiman con las pausas/);
  assert.deepEqual(fs.readdirSync(folder), []);
  assert.equal(voices.s1.words, undefined);
  assert.equal(spokenWords("Uno dos", 1, voices.s1).length, 2);
  fs.rmSync(folder, { recursive: true });
});

test("escuchar: --listen es una opción de la línea de comandos", () => {
  assert.equal(parseArgv(["create", "brief.json", "--listen"]).flags.listen, true);
  assert.equal(parseArgv(["create", "brief.json"]).flags.listen, undefined);
  assert.throws(() => parseArgv(["create", "--listen=1"]), /no acepta un valor/);
});

test("escuchar: silencio inicial, palabras repetidas, omitidas y añadidas", () => {
  const late = Float32Array.from({ length: 120 }, (_, i) => (i < 21 ? 0 : 0.8));
  assert.deepEqual(starts(heardWords("Le di algo", [["Le", 0, 0.18], ["di", 0.18, 0.5], ["algo", 0.5, 1]], { duration: 1.2, envelope: late })), [0.21, 0.26, 0.5]);
  const messy = heardWords("a b c", [["a", 0, 0.4], ["b", 0.5, 0.6], ["c", 0.1, 0.2]], { duration: 1 });
  assert.ok(messy.words.every((word, i) => word.end > word.start && word.start >= (messy.words[i - 1]?.end ?? 0)), JSON.stringify(messy.words));
  const twice = heardWords("Ese lo tumba. El que no", [["es", 0, 0.2], ["el", 0.2, 0.3], ["otumba,", 0.3, 0.8], ["el", 0.92, 1], ["que", 1, 1.2], ["no", 1.2, 1.5]], { duration: 1.6 });
  assert.deepEqual(starts(twice).slice(3), [0.92, 1, 1.2]);
  const skipped = heardWords("uno dos tres", [["uno", 0, 0.25], ["tres", 0.25, 1]], { duration: 1 });
  assert.ok(skipped.words.every((word) => word.end - word.start >= 0.05), JSON.stringify(skipped.words));
  assert.deepEqual(skipped.doubts, [{ written: "dos", heard: "" }]);
  const added = heardWords("soy bueno", [["soy", 0, 0.3], ["no", 0.3, 0.5], ["bueno", 0.5, 1]], { duration: 1 });
  assert.deepEqual(added.doubts, [{ written: "", heard: "no" }]);
});
