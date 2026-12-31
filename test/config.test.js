import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  childEnv,
  createRuntime,
  detectCapabilities,
  getTtsSettings,
  loadEnvFile,
  resolveLlmConfig,
  resolveTools,
} from "../src/config.js";

const fakeTools = {
  ffmpegPath: "C:/fake/ffmpeg.exe",
  ffprobePath: "C:/fake/ffprobe.exe",
  pythonPath: "C:/fake/python.exe",
  powershellPath: "C:/fake/powershell.exe",
  hyperframesDir: "C:/fake/hyperframes",
  hyperframesCli: "C:/fake/hyperframes/bin/hyperframes.mjs",
  hyperframesVersion: "0.10.46",
  gsapPath: "C:/fake/gsap.min.js",
};

function tempDir(prefix = "contextreel-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("loadEnvFile lee KEY=VALUE, ignora comentarios y no pisa variables existentes", () => {
  const dir = tempDir();
  const file = path.join(dir, ".env");
  fs.writeFileSync(
    file,
    ['# comentario', 'A=1', 'B="dos palabras"', "C='tres'", "EXISTENTE=nuevo", "LINEA_SIN_IGUAL", "=vacio"].join("\n"),
    "utf8",
  );
  const env = { EXISTENTE: "original" };
  loadEnvFile(file, env);
  assert.equal(env.A, "1");
  assert.equal(env.B, "dos palabras");
  assert.equal(env.C, "tres");
  assert.equal(env.EXISTENTE, "original");
  assert.equal(env.LINEA_SIN_IGUAL, undefined);
  assert.equal(loadEnvFile(path.join(dir, "no-existe.env"), env), env);
});

test("resolveLlmConfig detecta proveedores y respeta el modo offline", () => {
  assert.equal(resolveLlmConfig({}).configured, false);
  const explicit = resolveLlmConfig({
    CONTEXTREEL_LLM_BASE_URL: "https://api.deepseek.com/v1/",
    CONTEXTREEL_LLM_API_KEY: "sk-test",
    CONTEXTREEL_LLM_MODEL: "deepseek-chat",
  });
  assert.equal(explicit.configured, true);
  assert.equal(explicit.baseUrl, "https://api.deepseek.com/v1");
  assert.equal(explicit.label, "LLM (deepseek-chat)");

  const deepseek = resolveLlmConfig({ DEEPSEEK_API_KEY: "sk-deepseek" });
  assert.equal(deepseek.configured, true);
  assert.equal(deepseek.model, "deepseek-chat");
  assert.equal(deepseek.baseUrl, "https://api.deepseek.com/v1");

  const local = resolveLlmConfig({
    CONTEXTREEL_LLM_BASE_URL: "http://localhost:11434/v1",
    CONTEXTREEL_LLM_MODEL: "qwen-local",
  });
  assert.equal(local.configured, true, "un endpoint local no exige API key");
  assert.equal(local.label, "LLM (qwen-local)");

  const offline = resolveLlmConfig({
    CONTEXTREEL_SCRIPTWRITER: "offline",
    DEEPSEEK_API_KEY: "sk-test",
  });
  assert.equal(offline.configured, false);
  assert.equal(offline.label, "Compositor local");
});

test("resolveTools respeta variables de entorno y valores por defecto", () => {
  const dir = tempDir();
  const isWin = process.platform === "win32";
  const ffmpegName = isWin ? "ffmpeg.exe" : "ffmpeg";
  const ffprobeName = isWin ? "ffprobe.exe" : "ffprobe";
  const fakeFfmpeg = path.join(dir, ffmpegName);
  const fakeProbe = path.join(dir, ffprobeName);
  fs.writeFileSync(fakeFfmpeg, "");
  fs.writeFileSync(fakeProbe, "");
  const tools = resolveTools({
    HYPERFRAMES_FFMPEG_PATH: fakeFfmpeg,
    HYPERFRAMES_FFPROBE_PATH: dir,
    PATH: "",
  });
  assert.equal(tools.ffmpegPath, fakeFfmpeg);
  assert.equal(tools.ffprobePath, path.join(dir, ffprobeName));
  assert.ok(tools.hyperframesCli, "HyperFrames debe resolverse desde node_modules");
  assert.ok(tools.gsapPath && fs.existsSync(tools.gsapPath), "GSAP local debe existir");
  const missing = resolveTools({ PATH: "", HYPERFRAMES_FFMPEG_PATH: path.join(dir, `no-existe-${ffmpegName}`) });
  assert.equal(missing.ffmpegPath, null);
  const isolated = resolveTools({ PATH: "" }, { commonFfmpegDirs: [] });
  assert.equal(isolated.ffmpegPath, null);
  assert.equal(isolated.ffprobePath, null);
});

test("detectCapabilities prioriza ElevenLabs y respeta el motor forzado", async () => {
  const dir = tempDir();
  const baseEnv = { CONTEXTREEL_TTS: "auto", PATH: "" };
  const runtime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { ...baseEnv, ELEVENLABS_API_KEY: "sk-eleven" },
    tools: fakeTools,
  });
  let caps = await detectCapabilities(runtime, { refresh: true, probeTts: false });
  assert.equal(caps.engine.ready, true);
  assert.equal(caps.tts.selected, "elevenlabs");
  assert.match(caps.tts.selectionReason, /ElevenLabs/);
  assert.equal(caps.tts.available.elevenlabs.available, true);
  assert.equal(caps.tts.available.elevenlabs.voiceId, "21m00Tcm4TlvDq8ikWAM");

  const silentRuntime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { ...baseEnv, ELEVENLABS_API_KEY: "sk-eleven", CONTEXTREEL_TTS: "silent" },
    tools: fakeTools,
  });
  caps = await detectCapabilities(silentRuntime, { refresh: true, probeTts: false });
  assert.equal(caps.tts.selected, "silent");
  assert.match(caps.tts.selectionReason, /forzado/);

  const unavailable = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { ...baseEnv, CONTEXTREEL_TTS: "kokoro" },
    tools: fakeTools,
  });
  caps = await detectCapabilities(unavailable, { refresh: true, probeTts: false });
  assert.notEqual(caps.tts.selected, "kokoro", "Kokoro no está disponible si la sonda está desactivada");
  assert.match(caps.tts.selectionReason, /CONTEXTREEL_TTS=kokoro no está disponible/);
});

test("detectCapabilities informa motor incompleto y respaldo silencioso", async () => {
  const dir = tempDir();
  const runtime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { CONTEXTREEL_TTS: "auto", PATH: "" },
    tools: {
      ffmpegPath: null,
      ffprobePath: null,
      pythonPath: null,
      powershellPath: null,
      hyperframesDir: null,
      hyperframesCli: null,
      hyperframesVersion: null,
      gsapPath: null,
    },
  });
  const caps = await detectCapabilities(runtime, { refresh: true, probeTts: false });
  assert.equal(caps.engine.ready, false);
  assert.equal(caps.tts.selected, "silent");
  assert.equal(caps.llm.configured, false);
});

test("childEnv inyecta las rutas de FFmpeg, oculta API keys y getTtsSettings lee configuración", () => {
  const dir = tempDir();
  const runtime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: {
      PATH: "",
      ELEVENLABS_API_KEY: "sk-eleven-secret",
      CONTEXTREEL_LLM_API_KEY: "sk-llm-secret",
      GITHUB_TOKEN: "gh-secret",
      AWS_SECRET_ACCESS_KEY: "aws-secret",
      PGPASSWORD: "oculta-1",
      MYSQL_PWD: "oculta-2",
      SMTP_PASS: "oculta-3",
      npm_config__authToken: "oculta-4",
      DATABASE_URL: "postgres://usuario:oculta-5@servidor/base",
      REDIS_URL: "redis://:oculta-6@servidor",
      SSH_AUTH_SOCK: "/tmp/oculta-7",
      PWD: "/trabajo",
      HTTPS_PROXY: "http://usuario:clave@proxy:8080",
      PUBLIC_URL: "https://ejemplo.com/a:b@c",
      ELEVENLABS_VOICE_ID: "voz-custom",
      ELEVENLABS_MODEL_ID: "modelo-custom",
    },
    tools: fakeTools,
  });
  const env = childEnv(runtime);
  assert.doesNotMatch(JSON.stringify(env), /oculta-/);
  assert.equal(env.PWD, "/trabajo");
  assert.equal(env.HTTPS_PROXY, "http://usuario:clave@proxy:8080");
  assert.equal(env.PUBLIC_URL, "https://ejemplo.com/a:b@c");
  assert.equal(env.HYPERFRAMES_FFMPEG_PATH, "C:/fake/ffmpeg.exe");
  assert.equal(env.HYPERFRAMES_FFPROBE_PATH, "C:/fake/ffprobe.exe");
  assert.equal(env.ELEVENLABS_API_KEY, undefined);
  assert.equal(env.CONTEXTREEL_LLM_API_KEY, undefined);
  assert.doesNotMatch(JSON.stringify(env), /gh-secret|aws-secret/);
  assert.equal(env.HYPERFRAMES_NO_TELEMETRY, "1");
  assert.equal(env.HYPERFRAMES_NO_AUTO_INSTALL, "1");
  const settings = getTtsSettings(runtime);
  assert.equal(settings.elevenlabsVoiceId, "voz-custom");
  assert.equal(settings.elevenlabsModelId, "modelo-custom");
});

test("detectCapabilities falla cerrado (silent) si TTS local forzado no está disponible aunque exista ELEVENLABS_API_KEY", async () => {
  const dir = tempDir();
  const runtime = createRuntime({
    dataDir: dir,
    useDotEnv: false,
    env: { PATH: "", CONTEXTREEL_TTS: "kokoro", ELEVENLABS_API_KEY: "sk-eleven-secret" },
    tools: fakeTools,
  });
  const caps = await detectCapabilities(runtime, { refresh: true, probeTts: false });
  assert.equal(caps.tts.selected, "silent");
  assert.equal(caps.tts.forcedUnavailable, true);
  assert.match(caps.tts.selectionReason, /CONTEXTREEL_TTS=kokoro no está disponible/);
});
