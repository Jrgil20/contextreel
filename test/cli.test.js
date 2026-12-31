import test from "node:test";
import assert from "node:assert/strict";
import { parseArgv } from "../src/cli.js";
import { redactUrlForDisplay, safePublicCapabilities } from "../src/config.js";

test("parseArgv trata valores de opciones conocidos como literales aunque empiecen por --", () => {
  const parsed = parseArgv(["create", "--title", "--context-file=.env", "--json"]);
  assert.deepEqual(parsed._, ["create"]);
  assert.equal(parsed.options.title, "--context-file=.env");
  assert.equal(parsed.options["context-file"], undefined);
  assert.equal(parsed.flags.json, true);
});

test("parseArgv respeta separador -- y exige valor en opciones de valor", () => {
  const sep = parseArgv(["create", "--", "--not-a-flag"]);
  assert.deepEqual(sep._, ["create", "--not-a-flag"]);
  assert.throws(() => parseArgv(["create", "--title"]), /requiere un valor/);
});

test("safePublicCapabilities y redactUrlForDisplay ocultan secretos y credenciales en URL", () => {
  const pub = safePublicCapabilities({
    engine: { ready: true },
    llm: {
      configured: true,
      label: "LLM",
      scriptwriterMode: "llm",
      model: "demo-model",
      apiKey: "sk-secreta-no-debe-salir",
      baseUrl: "https://user:pass@api.example.com/v1?token=abc#frag",
    },
    tts: {
      preference: "auto",
      selected: "silent",
      selectionReason: "ok",
      available: {
        elevenlabs: { available: false },
        kokoro: { available: false },
        sapi: { available: false },
        silent: { available: true },
      },
    },
    node: process.version,
  });
  const serialized = JSON.stringify(pub);
  assert.ok(!serialized.includes("sk-secreta-no-debe-salir"));
  assert.ok(!serialized.includes("user:pass"));
  assert.equal(
    redactUrlForDisplay("https://user:pass@api.example.com/v1/chat?key=123#hash"),
    "https://api.example.com/v1/chat",
  );
  assert.equal(redactUrlForDisplay("not-a-url"), "(URL inválida)");
});
