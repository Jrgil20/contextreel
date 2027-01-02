import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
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
