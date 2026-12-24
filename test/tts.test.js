import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { classifyElevenLabsError, synthesizePlan } from "../src/pipeline/tts.js";
import { createRuntime } from "../src/config.js";

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-tts-test-"));
}

const samplePlan = {
  scenes: [{ id: "s1", role: "hook", voice: "Hola, probando fallback automático de voz." }],
};

const sampleBrief = { language: "es", voice: "auto" };

function mockCaps({ selected = "elevenlabs", kokoro = true } = {}) {
  return {
    tts: {
      selected,
      available: {
        elevenlabs: { available: true },
        kokoro: { available: kokoro },
        sapi: { available: false },
        silent: { available: true },
      },
    },
  };
}

test("classifyElevenLabsError clasifica 402, quota_exceeded, 401 y 429 correctamente", () => {
  const quota402 = classifyElevenLabsError(402, '{"detail":{"status":"paid_plan_required"}}');
  assert.equal(quota402.kind, "quota");
  assert.equal(quota402.retryable, false);
  assert.equal(quota402.quotaExhausted, true);

  const quotaBody = classifyElevenLabsError(400, '{"detail":{"status":"quota_exceeded","message":"Quota exceeded"}}');
  assert.equal(quotaBody.kind, "quota");
  assert.equal(quotaBody.quotaExhausted, true);

  const auth401 = classifyElevenLabsError(401, "Invalid API key");
  assert.equal(auth401.kind, "auth");
  assert.equal(auth401.retryable, false);

  const rate429 = classifyElevenLabsError(429, "Too many requests");
  assert.equal(rate429.kind, "rate_limit");
  assert.equal(rate429.retryable, true);
});

test("synthesizePlan hace fallback automático de ElevenLabs a Kokoro ante 402 / quota_exceeded sin reintentos", async () => {
  const dir = tempDir();
  const runtime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { ELEVENLABS_API_KEY: "sk-test-mock", CONTEXTREEL_TTS: "auto" },
  });
  let fetchCalls = 0;
  const mockFetch = async () => {
    fetchCalls += 1;
    return new Response('{"detail":{"status":"quota_exceeded","message":"No credits left"}}', {
      status: 402,
      headers: { "Content-Type": "application/json" },
    });
  };
  let kokoroCalled = false;
  const events = [];
  const result = await synthesizePlan(runtime, samplePlan, sampleBrief, dir, {
    caps: mockCaps(),
    fetchImpl: mockFetch,
    retryDelayMs: 0,
    skipLoudnessAndProbe: true,
    onEvent: (ev) => events.push(ev),
    providers: {
      kokoro: async () => {
        kokoroCalled = true;
        return {
          provider: "kokoro",
          providerLabel: "Kokoro (local)",
          voice: "ef_dora",
          voiceLabel: "Kokoro · Dora",
          hasAudio: true,
          perScene: [{ id: "s1", file: path.join(dir, "s1.wav"), relPath: "assets/audio/s1.wav", text: "Hola", hasAudio: true, durationSeconds: 2.1, provider: "kokoro" }],
        };
      },
    },
  });

  assert.equal(fetchCalls, 1, "402 quota_exceeded no debe reintentarse");
  assert.equal(kokoroCalled, true, "debe caer automáticamente a kokoro");
  assert.equal(result.provider, "kokoro");
  assert.ok(result.fallback);
  assert.equal(result.fallback.from, "elevenlabs");
  assert.equal(result.fallback.to, "kokoro");
  assert.equal(result.fallback.kind, "quota");
  assert.equal(result.fallback.httpStatus, 402);
  assert.equal(result.fallback.quotaExhausted, true);
  assert.ok(result.warnings.length >= 1);
  assert.match(result.warnings[0], /fallback automático a kokoro/i);
  assert.ok(events.some((ev) => ev.type === "warning"));
});

test("synthesizePlan reintenta una vez ante 429 y hace fallback si persiste", async () => {
  const dir = tempDir();
  const runtime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { ELEVENLABS_API_KEY: "sk-test-mock", CONTEXTREEL_TTS: "auto" },
  });
  let fetchCalls = 0;
  const mockFetch = async () => {
    fetchCalls += 1;
    return new Response("rate limit exceeded", { status: 429 });
  };
  const result = await synthesizePlan(runtime, samplePlan, sampleBrief, dir, {
    caps: mockCaps({ kokoro: false }),
    fetchImpl: mockFetch,
    retryDelayMs: 0,
    skipLoudnessAndProbe: true,
  });
  assert.equal(fetchCalls, 2, "429 debe reintentar una vez");
  assert.equal(result.provider, "silent");
  assert.equal(result.fallback.from, "elevenlabs");
  assert.equal(result.fallback.kind, "rate_limit");
  assert.equal(result.fallback.httpStatus, 429);
});

test("synthesizePlan falla con diagnóstico claro en modo estricto (CONTEXTREEL_TTS=elevenlabs) ante 401", async () => {
  const dir = tempDir();
  const runtime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { ELEVENLABS_API_KEY: "sk-invalid", CONTEXTREEL_TTS: "elevenlabs" },
  });
  const mockFetch = async () => new Response('{"detail":"Invalid API key"}', { status: 401 });
  await assert.rejects(
    () =>
      synthesizePlan(runtime, samplePlan, sampleBrief, dir, {
        caps: mockCaps(),
        fetchImpl: mockFetch,
        retryDelayMs: 0,
        skipLoudnessAndProbe: true,
      }),
    (err) => {
      assert.match(err.message, /forzado \(elevenlabs\)/i);
      assert.equal(err.httpStatus, 401);
      assert.equal(err.errorKind, "auth");
      return true;
    },
  );
});
