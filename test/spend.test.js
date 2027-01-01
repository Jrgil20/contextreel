import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { formatToSpec, normalizeBrief } from "../src/pipeline/brief.js";
import { requestLlmPlan } from "../src/pipeline/llm.js";
import { readSpend, recordSpend, spendFile, summarizeSpend } from "../src/pipeline/spend.js";

const sandbox = (env = {}) => ({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "cr-gastos-")), env: { ELEVENLABS_API_KEY: "sk_secreta", ...env } });

test("gastos: suma por video y proveedor, y lo desconocido no se escribe como cero", () => {
  const runtime = sandbox({ CONTEXTREEL_PRICE_VOICE_1K_CHARS: "0.2" });
  recordSpend(runtime, { project: "uno", kind: "voz", provider: "ElevenLabs", model: "m", chars: 500 });
  recordSpend(runtime, { project: "uno", kind: "voz", provider: "ElevenLabs", model: "m", chars: 0, ok: false });
  recordSpend(runtime, { project: "uno", kind: "guion", provider: "LLM", model: "g", inputTokens: 1000, outputTokens: 200 });
  recordSpend(runtime, { project: "dos", kind: "voz", provider: "Kokoro", local: true, chars: 300 });
  const [voice, script, local] = summarizeSpend(readSpend(runtime));
  assert.deepEqual([voice.requests, voice.failed, voice.chars, voice.usd, voice.unpriced], [2, 1, 500, 0.1, 0]);
  assert.deepEqual([script.inputTokens, script.outputTokens, script.unpriced], [1000, 200, 1]);
  assert.equal(readSpend(runtime)[2].usd, null);
  assert.equal(local.usd, 0);
});

test("gastos: calcula los tokens con los precios del usuario", () => {
  const runtime = sandbox({ CONTEXTREEL_PRICE_LLM_1M_INPUT: "2", CONTEXTREEL_PRICE_LLM_1M_OUTPUT: "10" });
  assert.equal(recordSpend(runtime, { project: "a", kind: "guion", provider: "LLM", inputTokens: 1000, outputTokens: 500 }).usd, 0.007);
});

test("gastos: no guarda claves ni textos y una línea dañada no impide leer el resto", () => {
  const runtime = sandbox();
  recordSpend(runtime, { project: "a", kind: "voz", provider: "ElevenLabs", chars: 10, text: "hola", apiKey: "sk_secreta" });
  fs.appendFileSync(spendFile(runtime), "{roto\n");
  recordSpend(runtime, { project: "b", kind: "voz", provider: "ElevenLabs", chars: 10 });
  assert.doesNotMatch(fs.readFileSync(spendFile(runtime), "utf8"), /secreta|hola/);
  assert.equal(readSpend(runtime).length, 2);
});

test("gastos: una respuesta 200 que no es JSON queda anotada una vez", async () => {
  const spent = [];
  const runtime = { env: {}, llm: { baseUrl: "http://127.0.0.1:1", model: "m", label: "LLM" }, onSpend: (entry) => spent.push(entry) };
  const brief = normalizeBrief({ title: "Prueba" });
  await assert.rejects(requestLlmPlan(runtime, brief, formatToSpec(brief.format, brief.preset), { fetchImpl: async () => new Response("<html>") }), /JSON válida/);
  assert.equal(spent.length, 1);
});

test("gastos: si no se puede escribir, el video sigue", () => {
  assert.equal(recordSpend({ dataDir: "/dev/null/x", env: {} }, { kind: "voz", provider: "Kokoro", local: true, chars: 5 }).usd, 0);
});
