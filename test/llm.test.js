import test from "node:test";
import assert from "node:assert/strict";
import { buildLlmMessages, extractJsonObject, requestLlmPlan } from "../src/pipeline/llm.js";
import { FORMATS, normalizeBrief } from "../src/pipeline/brief.js";

const runtime = {
  llm: { configured: true, baseUrl: "https://llm.example/v1", apiKey: "secret-key", model: "mock-model" },
};

const brief = normalizeBrief({
  title: "Tema de prueba",
  duration: 20,
  keyPoints: ["Punto uno | detalle", "Punto dos | detalle"],
  context: "Contexto adicional de prueba.",
});

test("extractJsonObject tolera bloques markdown, texto extra y llaves en cadenas", () => {
  const fenced = 'Aquí tienes el guion:\n```json\n{"title":"T","scenes":[{"headline":"A {x}","voice":"v"}]}\n```\nListo.';
  assert.deepEqual(extractJsonObject(fenced), { title: "T", scenes: [{ headline: "A {x}", voice: "v" }] });
  assert.deepEqual(extractJsonObject('{"title":"Solo"} texto final'), { title: "Solo" });
  assert.throws(() => extractJsonObject("sin json"), /no contiene JSON/);
  assert.throws(() => extractJsonObject('{"incompleto": '), /incompleto/);
});

test("buildLlmMessages incluye idioma, formato y límites del brief", () => {
  const messages = buildLlmMessages(brief, FORMATS.portrait);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, "system");
  const payload = JSON.parse(messages[1].content);
  assert.equal(payload.idioma, "español");
  assert.equal(payload.tema, "Tema de prueba");
  assert.equal(payload.puntos_clave.length, 2);
  assert.match(payload.reglas.voice, /máximo 74 caracteres/);
  assert.match(payload.reglas.escenas, /4 escenas/);
  assert.equal(payload.formato.id, "portrait");
});

test("requestLlmPlan reintenta una vez si la respuesta no es JSON válido", async () => {
  const calls = [];
  const valid = {
    title: "Plan",
    scenes: [
      { role: "hook", headline: "Hola", voice: "Una voz inicial." },
      { role: "point", headline: "Punto", voice: "Una voz de punto." },
      { role: "cta", headline: "Fin", voice: "Una voz final." },
    ],
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const content = calls.length === 1 ? "Lo siento, no puedo dar JSON." : JSON.stringify(valid);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) };
  };
  const result = await requestLlmPlan(runtime, brief, FORMATS.portrait, { fetchImpl });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://llm.example/v1/chat/completions");
  assert.equal(calls[0].headers.Authorization, "Bearer secret-key");
  assert.equal(calls[0].body.model, "mock-model");
  assert.equal(calls[1].body.messages.length, 4, "incluye respuesta previa y solicitud de corrección");
  assert.equal(result._model, "mock-model");
  assert.equal(result.scenes.length, 3);
});

test("requestLlmPlan no reintenta errores HTTP de autenticación", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return { ok: false, status: 401, text: async () => "invalid api key" };
  };
  await assert.rejects(() => requestLlmPlan(runtime, brief, FORMATS.portrait, { fetchImpl }), /HTTP 401/);
  assert.equal(calls, 1);
});

test("requestLlmPlan falla si el LLM devuelve contenido vacío", async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "" } }] }) });
  await assert.rejects(() => requestLlmPlan(runtime, brief, FORMATS.portrait, { fetchImpl }), /respuesta vacía/);
});
