import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRuntime } from "../src/config.js";
import { startServer } from "../src/server.js";

function tempDir(prefix = "contextreel-server-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

const brokenTools = {
  ffmpegPath: null,
  ffprobePath: null,
  pythonPath: null,
  powershellPath: null,
  hyperframesDir: null,
  hyperframesCli: null,
  hyperframesVersion: null,
  gsapPath: null,
};

test("servidor: estado, estáticos, seguridad básica y flujo SSE de error", async (t) => {
  const dataDir = tempDir();
  const secrets = {
    ELEVENLABS_API_KEY: "sk-eleven-secreta-123",
    CONTEXTREEL_LLM_BASE_URL: "https://api.deepseek.com/v1",
    CONTEXTREEL_LLM_API_KEY: "sk-llm-secreta-456",
    CONTEXTREEL_LLM_MODEL: "deepseek-chat",
  };
  const runtime = createRuntime({
    dataDir,
    useDotEnv: false,
    env: { ...secrets, CONTEXTREEL_TTS: "silent", PATH: "" },
    tools: brokenTools,
  });
  const studio = await startServer({ runtime, port: 0, host: "127.0.0.1", quiet: true });
  t.after(async () => {
    await studio.close();
  });

  // 1. /api/status no filtra secretos y anuncia las capacidades.
  const statusRes = await fetch(`${studio.url}/api/status`);
  assert.equal(statusRes.status, 200);
  const statusText = await statusRes.text();
  assert.ok(!statusText.includes(secrets.ELEVENLABS_API_KEY), "no debe filtrar la API key de ElevenLabs");
  assert.ok(!statusText.includes(secrets.CONTEXTREEL_LLM_API_KEY), "no debe filtrar la API key del LLM");
  const status = JSON.parse(statusText);
  assert.equal(status.app, "ContextReel");
  assert.equal(status.capabilities.engine.ready, false);
  assert.equal(status.capabilities.tts.selected, "silent");
  assert.equal(status.options.formats.length, 3);
  assert.equal(status.demoBrief.title, "Videos con contexto, sin ir prompt a prompt");
  assert.equal(status.capabilities.llm.configured, true);

  // 2. Estáticos y ruta inexistente.
  const home = await fetch(`${studio.url}/`);
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.ok(html.includes("ContextReel") && html.includes("/app.js"));
  const js = await fetch(`${studio.url}/app.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get("content-type"), /javascript/);
  const css = await fetch(`${studio.url}/styles.css`);
  assert.equal(css.status, 200);
  const missing = await fetch(`${studio.url}/no-existe`);
  assert.equal(missing.status, 404);
  const traversal = await fetch(`${studio.url}/..%2f..%2fpackage.json`);
  assert.equal(traversal.status, 404);

  // 3. Validación de cuerpos y rutas.
  const badJson = await fetch(`${studio.url}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{no es json",
  });
  assert.equal(badJson.status, 400);
  const badBrief = await fetch(`${studio.url}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brief: [] }),
  });
  assert.equal(badBrief.status, 400);
  const badId = await fetch(`${studio.url}/api/projects/id%20invalido!`);
  assert.equal(badId.status, 400);
  const badMedia = await fetch(`${studio.url}/media/id%20invalido!/video.mp4`);
  assert.equal(badMedia.status, 400);
  const notFoundProject = await fetch(`${studio.url}/api/projects/no-existe-123`);
  assert.equal(notFoundProject.status, 404);

  // 4. Un proyecto sin motor falla rápido y el error llega por SSE.
  const createRes = await fetch(`${studio.url}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brief: { title: "Prueba de servidor", keyPoints: ["Uno", "Dos"], duration: 12, format: "portrait" },
    }),
  });
  assert.equal(createRes.status, 202);
  const created = await createRes.json();
  assert.match(created.projectId, /^\d{8}-\d{6}-[0-9a-f]{6}$/);
  assert.ok(created.project);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  t.after(() => clearTimeout(timeout));
  const sseRes = await fetch(`${studio.url}/api/projects/${created.projectId}/events`, {
    signal: controller.signal,
  });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get("content-type"), /text\/event-stream/);
  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let sseText = "";
  try {
    while (!sseText.includes('"type":"error"') || !sseText.includes('"status":"failed"')) {
      const { value, done } = await reader.read();
      if (done) break;
      sseText += decoder.decode(value, { stream: true });
      if (sseText.length > 200000) break;
    }
  } finally {
    controller.abort();
    clearTimeout(timeout);
  }
  assert.ok(sseText.includes('"type":"state"'), "debe enviar una instantánea inicial");
  assert.ok(sseText.includes('"type":"error"'), "debe emitir el evento de error");
  assert.match(sseText, /ffmpeg|ffprobe|hyperframes/i, "el error explica qué falta en el motor");

  // 5. El proyecto fallido queda persistido y visible en la biblioteca.
  const projectRes = await fetch(`${studio.url}/api/projects/${created.projectId}`);
  assert.equal(projectRes.status, 200);
  const projectData = await projectRes.json();
  assert.equal(projectData.project.status, "failed");
  assert.ok(projectData.project.error.length > 10);
  const listRes = await fetch(`${studio.url}/api/projects`);
  const list = await listRes.json();
  const summary = list.projects.find((item) => item.id === created.projectId);
  assert.ok(summary);
  assert.equal(summary.status, "failed");
  const download = await fetch(`${studio.url}/api/projects/${created.projectId}/download/video`);
  assert.equal(download.status, 404);
  const media = await fetch(`${studio.url}/media/${created.projectId}/video.mp4`);
  assert.equal(media.status, 404);
});

test("servidor: proyecto completado en disco se sirve con soporte de Range y SSE", async (t) => {
  const dataDir = tempDir();
  const runtime = createRuntime({
    dataDir,
    useDotEnv: false,
    env: { CONTEXTREEL_TTS: "silent", PATH: "" },
    tools: brokenTools,
  });
  // Simula un proyecto ya renderizado en disco.
  const projectId = "20261216-120000-abcdef";
  const dir = path.join(dataDir, "projects", projectId);
  fs.mkdirSync(path.join(dir, "output"), { recursive: true });
  const videoBytes = Buffer.from("0123456789abcdefghijklmnopqrstuvwxyz");
  fs.writeFileSync(path.join(dir, "output", "video.mp4"), videoBytes);
  fs.writeFileSync(path.join(dir, "output", "poster.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  fs.writeFileSync(path.join(dir, "script.json"), JSON.stringify({ title: "Guion", scenes: [] }));
  fs.writeFileSync(
    path.join(dir, "project.json"),
    JSON.stringify({
      id: projectId,
      status: "completed",
      createdAt: "2026-12-16T12:00:00.000Z",
      brief: { title: "Proyecto persistido", duration: 12 },
      timeline: { totalDuration: 10, sceneCount: 2 },
      summary: { iterations: 3, changes: 1 },
      iterations: [{ n: 1, stage: "guion", passed: true }],
      outputs: { posterUrl: `/media/${projectId}/poster.jpg`, videoUrl: `/media/${projectId}/video.mp4` },
      scenes: [],
    }),
  );
  const studio = await startServer({ runtime, port: 0, host: "127.0.0.1", quiet: true });
  t.after(async () => {
    await studio.close();
  });

  const list = await (await fetch(`${studio.url}/api/projects`)).json();
  assert.equal(list.projects.length, 1);
  assert.equal(list.projects[0].status, "completed");
  assert.equal(list.projects[0].title, "Proyecto persistido");

  const full = await fetch(`${studio.url}/media/${projectId}/video.mp4`);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get("accept-ranges"), "bytes");
  assert.equal(Buffer.from(await full.arrayBuffer()).toString(), videoBytes.toString());

  const partial = await fetch(`${studio.url}/media/${projectId}/video.mp4`, { headers: { Range: "bytes=10-19" } });
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get("content-range"), `bytes 10-19/${videoBytes.length}`);
  assert.equal(Buffer.from(await partial.arrayBuffer()).toString(), "abcdefghij");

  const download = await fetch(`${studio.url}/api/projects/${projectId}/download/script`);
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-disposition"), /attachment/);
  const scriptJson = await download.json();
  assert.equal(scriptJson.title, "Guion");

  const sse = await (await fetch(`${studio.url}/api/projects/${projectId}/events`)).text();
  assert.ok(sse.includes('"type":"state"'));
  assert.ok(sse.includes('"status":"completed"'));
  assert.ok(sse.includes("Proyecto persistido"));
});

test("servidor: valida Host, Content-Type/Origin CSRF y envía cabeceras de seguridad", async (t) => {
  const dataDir = tempDir();
  const runtime = createRuntime({
    dataDir,
    useDotEnv: false,
    env: { CONTEXTREEL_TTS: "silent", PATH: "" },
    tools: brokenTools,
  });
  const studio = await startServer({ runtime, port: 0, host: "127.0.0.1", quiet: true });
  t.after(async () => {
    await studio.close();
  });

  // Cabeceras defensivas en respuestas JSON y estáticas.
  const statusRes = await fetch(`${studio.url}/api/status`);
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.headers.get("x-content-type-options"), "nosniff");
  assert.equal(statusRes.headers.get("x-frame-options"), "DENY");
  assert.equal(statusRes.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.match(statusRes.headers.get("content-security-policy") || "", /frame-ancestors 'none'/);

  // Rechazo anti-DNS-rebinding ante Host externo.
  const badHostStatus = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: studio.port,
        path: "/api/status",
        method: "GET",
        headers: { Host: `evil.example:${studio.port}` },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      },
    );
    req.on("error", reject);
    req.end();
  });
  assert.equal(badHostStatus, 403);

  // Rechazo CSRF ante Content-Type distinto de application/json.
  const badContentType = await fetch(`${studio.url}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ brief: { title: "x" } }),
  });
  assert.equal(badContentType.status, 415);

  // Rechazo CSRF ante Origin externo y Sec-Fetch-Site cross-site.
  const badOrigin = await fetch(`${studio.url}/api/projects`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://evil.example",
    },
    body: JSON.stringify({ brief: { title: "x" } }),
  });
  assert.equal(badOrigin.status, 403);

  const badFetchSite = await fetch(`${studio.url}/api/projects`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "cross-site",
    },
    body: JSON.stringify({ brief: { title: "x" } }),
  });
  assert.equal(badFetchSite.status, 403);
});
