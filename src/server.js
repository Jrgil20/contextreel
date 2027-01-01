import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRuntime, detectCapabilities, safePublicCapabilities } from "./config.js";
import { CTA_OPTIONS, DEMO_BRIEF, DURATION_OPTIONS, FORMATS, LANGUAGES, MOOD_OPTIONS, MOTION_OPTIONS, normalizeBrief, STYLES, THEME_OPTIONS, TONES, TYPE_OPTIONS } from "./pipeline/brief.js";
import { listPresetsWithFreshness, summarizePresetsFreshness } from "./pipeline/social-presets.js";
import { createVideo } from "./pipeline/index.js";
import { createJobBudget } from "./pipeline/job.js";
import {
  listStoredProjects,
  newProjectId,
  projectPaths,
  readStoredProject,
  SAFE_ID,
  failAbandoned,
  isAbandoned,
  writeJsonFile,
} from "./pipeline/store.js";

const WEB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "web");
const MAX_BODY_BYTES = 1_000_000;
const MAX_QUEUED_JOBS = 16;
const MAX_IN_MEMORY_JOBS = 64;
const MAX_SSE_LISTENERS_PER_JOB = 16;

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

function summaryOf(project, job) {
  const base = job
    ? {
        id: job.id,
        status: job.status,
        createdAt: job.createdAt,
        brief: job.brief,
        timeline: job.project?.timeline || null,
        summary: job.project?.summary || null,
        error: job.error || null,
        outputs: job.project?.outputs || {},
      }
    : project;
  return {
    id: base.id,
    status: base.status,
    createdAt: base.createdAt instanceof Date ? base.createdAt.toISOString() : base.createdAt,
    title: base.brief?.title || "(sin título)",
    duration: base.timeline?.totalDuration ?? null,
    iterations: base.iterations?.length ?? job?.iterations?.length ?? 0,
    changes: base.summary?.changes ?? null,
    error: base.error || null,
    posterUrl: base.outputs?.posterUrl || null,
    stage: job?.stage || null,
    progress: job?.progress ?? null,
    message: job?.message || null,
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendText(res, status, text, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": contentType,
    "Cache-Control": "no-store",
  });
  res.end(text);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("El cuerpo de la petición es demasiado grande."), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("JSON inválido en el cuerpo de la petición."), { statusCode: 400 }));
      }
    });
    req.on("error", (error) => reject(error));
  });
}

function serveFile(req, res, file, { contentType, downloadName = null, allowRange = false } = {}) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    sendJson(res, 404, { error: "Archivo no encontrado." });
    return;
  }
  const stat = fs.statSync(file);
  const mime = contentType || MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
  const headers = {
    ...SECURITY_HEADERS,
    "Content-Type": mime,
    "Accept-Ranges": allowRange ? "bytes" : "none",
    "Cache-Control": allowRange ? "private, max-age=60" : "no-store",
  };
  if (downloadName) {
    const ascii = downloadName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
    headers["Content-Disposition"] = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`;
  }
  if (allowRange && req.headers.range) {
    const match = String(req.headers.range).match(/^bytes=(\d*)-(\d*)$/);
    if (match) {
      let start = match[1] === "" ? null : Number(match[1]);
      let end = match[2] === "" ? null : Number(match[2]);
      if (start === null && end !== null) {
        start = Math.max(0, stat.size - end);
        end = stat.size - 1;
      } else {
        if (start === null) start = 0;
        if (end === null) end = stat.size - 1;
      }
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < stat.size) {
        res.writeHead(206, {
          ...headers,
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Content-Length": end - start + 1,
        });
        if (req.method === "HEAD") res.end();
        else fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      res.writeHead(416, { ...SECURITY_HEADERS, "Content-Range": `bytes */${stat.size}` });
      res.end();
      return;
    }
  }
  res.writeHead(200, { ...headers, "Content-Length": stat.size });
  if (req.method === "HEAD") res.end();
  else fs.createReadStream(file).pipe(res);
}

function openBrowser(url) {
  try {
    if (process.platform === "win32") {
      spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    // opening the browser is a convenience only
  }
}

export async function startServer(options = {}) {
  const runtime = options.runtime || createRuntime({ dataDir: options.dataDir });
  const host = options.host || runtime.env.CONTEXTREEL_HOST || "127.0.0.1";
  const requestedPort =
    options.port !== undefined
      ? Number(options.port)
      : Number(runtime.env.CONTEXTREEL_PORT || 4317);
  const quiet = Boolean(options.quiet);
  const createVideoImpl = options.createVideoImpl || createVideo;

  const capabilities = await detectCapabilities(runtime, { refresh: true });

  // Jobs live in memory while the server runs; finished results live on disk.
  const jobs = new Map();
  const queue = [];
  let activeId = null;
  const shutdown = new AbortController();

  // A project left in progress by a process that no longer exists was interrupted. One that the
  // command line is creating right now is left alone.
  for (const stored of listStoredProjects(runtime)) {
    if (isAbandoned(stored)) failAbandoned(runtime, stored);
  }

  function publicJob(job) {
    return {
      id: job.id,
      status: job.status,
      stage: job.stage,
      progress: job.progress,
      message: job.message,
      createdAt: job.createdAt,
      brief: job.brief,
      events: job.events,
      iterations: job.iterations,
      project: job.project,
      error: job.error,
    };
  }

  function broadcast(job, event) {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const listener of job.listeners) {
      try {
        listener.write(payload);
      } catch {
        // closed sockets are cleaned up on their close event
      }
    }
  }

  function handleJobEvent(job, event) {
    if (job.events.length < 800) job.events.push(event);
    if (event.type === "progress") {
      job.stage = event.stage;
      job.progress = event.progress;
      job.message = event.message;
    } else if (event.type === "iteration") {
      if (job.iterations.length < 100) job.iterations.push(event.iteration);
      job.stage = event.iteration.stage;
    } else if (event.type === "done") {
      job.status = "completed";
      job.stage = "listo";
      job.progress = 100;
      job.message = "Video listo para previsualizar y descargar.";
      job.project = event.project;
    } else if (event.type === "error") {
      job.status = "failed";
      job.stage = "error";
      job.error = event.message;
      job.message = event.message;
    }
    broadcast(job, event);
  }

  async function runJob(job) {
    let budget = null;
    try {
      // Queue wait does not consume the execution budget. The worker stays occupied
      // until cancellation has actually stopped the pipeline and its subprocesses.
      budget = createJobBudget(runtime, shutdown.signal);
      const project = await createVideoImpl(runtime, job.brief, {
        budget,
        signal: budget.signal,
        projectId: job.id,
        script: job.script || undefined,
        scriptSource: job.script ? "api" : undefined,
        onEvent: (event) => handleJobEvent(job, event),
      });
      if (job.status !== "completed") budget.check();
      job.project = project;
      if (job.status !== "completed") {
        job.status = "completed";
        job.stage = "listo";
        job.progress = 100;
      }
      broadcast(job, { type: "state", job: publicJob(job) });
    } catch (error) {
      // createVideo normally emits an `error` event before throwing; cover failures before that point.
      if (job.status !== "failed") {
        job.status = "failed";
        job.stage = "error";
        job.error = String(error?.message || error);
        job.message = job.error;
        const errorEvent = { type: "error", message: job.error, at: new Date().toISOString(), projectId: job.id };
        job.events.push(errorEvent);
        broadcast(job, errorEvent);
        const stored = readStoredProject(runtime, job.id);
        if (stored?.status === "queued") {
          try {
            writeJsonFile(projectPaths(runtime, job.id).projectFile, {
              ...stored, status: "failed", error: job.error, completedAt: errorEvent.at,
            });
          } catch {
            // ignore persistence errors while reporting a failure
          }
        }
      }
      broadcast(job, { type: "state", job: publicJob(job) });
    } finally {
      budget?.dispose();
    }
  }

  function pump() {
    if (activeId || !queue.length) return;
    const id = queue.shift();
    const job = jobs.get(id);
    if (!job) {
      pump();
      return;
    }
    activeId = id;
    job.status = "running";
    job.stage = "contexto";
    job.progress = 2;
    job.message = "Iniciando generación…";
    broadcast(job, { type: "state", job: publicJob(job) });
    runJob(job).finally(() => {
      job.script = null;
      if (jobs.size > MAX_IN_MEMORY_JOBS) {
        for (const [jobId, candidate] of jobs.entries()) {
          if (jobs.size <= MAX_IN_MEMORY_JOBS) break;
          if (
            jobId !== activeId &&
            (candidate.status === "completed" || candidate.status === "failed") &&
            candidate.listeners.size === 0
          ) {
            jobs.delete(jobId);
          }
        }
      }
      activeId = null;
      pump();
    });
  }

  function createJob(briefInput, scriptInput = null) {
    const brief = normalizeBrief(briefInput);
    const id = newProjectId();
    const createdAt = new Date().toISOString();
    const paths = projectPaths(runtime, id);
    fs.mkdirSync(paths.dir, { recursive: true });
    // Persist an initial record so history survives a reload; createVideo replaces it at the end.
    writeJsonFile(paths.projectFile, {
      id,
      status: "queued",
      pid: process.pid,
      createdAt,
      brief,
      iterations: [],
      outputs: {},
    });
    const job = {
      id,
      status: "queued",
      stage: "cola",
      progress: 1,
      message: "En cola para generar…",
      createdAt,
      brief,
      script: scriptInput,
      events: [],
      iterations: [],
      listeners: new Set(),
      project: null,
      error: null,
    };
    jobs.set(id, job);
    queue.push(id);
    pump();
    return job;
  }

  function findJob(id) {
    return jobs.get(id) || null;
  }

  function listProjects() {
    const stored = listStoredProjects(runtime);
    const byId = new Map();
    for (const project of stored) {
      const job = findJob(project.id);
      if (!job && isAbandoned(project)) failAbandoned(runtime, project);
      byId.set(project.id, summaryOf(job ? job.project || project : project, job));
    }
    // Include in-memory jobs even if their initial record was replaced mid-run.
    for (const job of jobs.values()) {
      if (!byId.has(job.id)) byId.set(job.id, summaryOf(job.project || { id: job.id, status: job.status, createdAt: job.createdAt, brief: job.brief, outputs: {} }, job));
    }
    return [...byId.values()].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  function getAllowedHosts() {
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : requestedPort;
    const allowed = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);
    if (host && host !== "0.0.0.0" && host !== "::") {
      const formattedHost = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
      allowed.add(`${formattedHost.toLowerCase()}:${port}`);
    }
    return allowed;
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (typeof req.url !== "string" || !req.url.startsWith("/")) {
        sendJson(res, 400, { error: "URL de petición inválida." });
        return;
      }
      const allowedHosts = getAllowedHosts();
      const requestHost = String(req.headers.host || "").trim().toLowerCase();
      if (!requestHost || !allowedHosts.has(requestHost)) {
        sendJson(res, 403, { error: "Encabezado Host no permitido." });
        return;
      }
      const url = new URL(req.url, `http://${requestHost}`);
      const pathname = decodeURIComponent(url.pathname);
      const method = req.method || "GET";

      if (method === "GET" && pathname === "/api/status") {
        sendJson(res, 200, {
          app: "ContextReel",
          version: runtime.version,
          capabilities: safePublicCapabilities(capabilities),
          demoBrief: DEMO_BRIEF,
          options: {
            formats: Object.values(FORMATS).map((f) => ({ id: f.id, label: f.label, width: f.width, height: f.height })),
            presets: listPresetsWithFreshness(),
            presetFreshness: summarizePresetsFreshness(),
            tones: TONES,
            styles: STYLES,
            themes: THEME_OPTIONS,
            videoTypes: TYPE_OPTIONS,
            motionProfiles: MOTION_OPTIONS,
            moods: MOOD_OPTIONS,
            ctaStyles: CTA_OPTIONS,
            durations: DURATION_OPTIONS,
            languages: LANGUAGES,
            resolutions: ["720p", "1080p"],
          },
        });
        return;
      }

      if (method === "GET" && pathname === "/api/projects") {
        sendJson(res, 200, { projects: listProjects() });
        return;
      }

      if (method === "POST" && pathname === "/api/projects") {
        const contentType = String(req.headers["content-type"] || "");
        if (!/^application\/json\b/i.test(contentType)) {
          sendJson(res, 415, { error: "Se requiere Content-Type: application/json." });
          return;
        }
        const fetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
        if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
          sendJson(res, 403, { error: "Petición cross-site rechazada." });
          return;
        }
        const originHeader = req.headers.origin;
        if (originHeader !== undefined) {
          let originHost = "";
          try {
            originHost = new URL(String(originHeader)).host.toLowerCase();
          } catch {
            originHost = "";
          }
          if (!originHost || !allowedHosts.has(originHost)) {
            sendJson(res, 403, { error: "Origen no permitido." });
            return;
          }
        }
        const rejectIfFull = () => {
          if (queue.length < MAX_QUEUED_JOBS) return false;
          sendJson(res, 429, { error: "Cola de generación llena. Espera a que terminen los trabajos en curso." });
          return true;
        };
        if (rejectIfFull()) return;
        const body = await readJsonBody(req);
        const briefInput = body && typeof body.brief === "object" && body.brief !== null ? body.brief : body;
        if (!briefInput || typeof briefInput !== "object" || Array.isArray(briefInput)) {
          sendJson(res, 400, { error: "Envía un objeto `brief` con el contexto del video." });
          return;
        }
        const scriptInput =
          body && body.script && typeof body.script === "object" ? body.script : null;
        // Other requests may have filled the queue while this body was being read.
        if (rejectIfFull()) return;
        const job = createJob(briefInput, scriptInput);
        sendJson(res, 202, { projectId: job.id, project: publicJob(job) });
        return;
      }

      const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)(?:\/(events|download\/video|download\/script))?$/);
      if (projectMatch) {
        const id = projectMatch[1];
        const suffix = projectMatch[2] || "";
        if (!SAFE_ID.test(id)) {
          sendJson(res, 400, { error: "Identificador inválido." });
          return;
        }
        if (suffix === "events" && method === "GET") {
          const job = findJob(id);
          if (job && job.listeners.size >= MAX_SSE_LISTENERS_PER_JOB) {
            sendJson(res, 429, { error: "Demasiadas conexiones SSE activas para este proyecto." });
            return;
          }
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          });
          res.write(": conectado\n\n");
          if (job) {
            res.write(`data: ${JSON.stringify({ type: "state", job: publicJob(job) })}\n\n`);
            job.listeners.add(res);
            const heartbeat = setInterval(() => {
              try {
                res.write(": ping\n\n");
              } catch {
                // ignore
              }
            }, 15000);
            if (typeof heartbeat.unref === "function") heartbeat.unref();
            req.on("close", () => {
              clearInterval(heartbeat);
              job.listeners.delete(res);
            });
          } else {
            const stored = readStoredProject(runtime, id);
            if (!stored) {
              res.write(`data: ${JSON.stringify({ type: "error", message: "Proyecto no encontrado." })}\n\n`);
            } else {
              res.write(`data: ${JSON.stringify({ type: "state", job: { id: stored.id, status: stored.status, project: stored.status === "completed" ? stored : null, error: stored.error || null, events: [], iterations: stored.iterations || [] } })}\n\n`);
            }
            res.end();
          }
          return;
        }
        if (suffix === "download/video" && method === "GET") {
          const paths = projectPaths(runtime, id);
          serveFile(req, res, paths.videoFile, { contentType: "video/mp4", downloadName: `contextreel-${id}.mp4`, allowRange: true });
          return;
        }
        if (suffix === "download/script" && method === "GET") {
          const paths = projectPaths(runtime, id);
          serveFile(req, res, paths.scriptFile, { contentType: "application/json; charset=utf-8", downloadName: `contextreel-${id}-guion.json` });
          return;
        }
        if (!suffix && method === "GET") {
          const job = findJob(id);
          const stored = readStoredProject(runtime, id);
          if (job) {
            const projectOut =
              job.project || (stored && (stored.status === "failed" || stored.status === "completed") ? stored : null);
            sendJson(res, 200, { projectId: id, job: publicJob(job), project: projectOut });
            return;
          }
          if (!stored) {
            sendJson(res, 404, { error: "Proyecto no encontrado." });
            return;
          }
          sendJson(res, 200, { projectId: id, job: null, project: stored });
          return;
        }
      }

      const mediaMatch = pathname.match(/^\/media\/([^/]+)\/(video\.mp4|poster\.jpg)$/);
      if (mediaMatch && (method === "GET" || method === "HEAD")) {
        const id = mediaMatch[1];
        if (!SAFE_ID.test(id)) {
          sendJson(res, 400, { error: "Identificador inválido." });
          return;
        }
        const paths = projectPaths(runtime, id);
        if (mediaMatch[2] === "video.mp4") {
          serveFile(req, res, paths.videoFile, { contentType: "video/mp4", allowRange: true });
        } else {
          serveFile(req, res, paths.posterFile, { contentType: "image/jpeg" });
        }
        return;
      }

      if (method === "GET" || method === "HEAD") {
        const staticMap = {
          "/": "index.html",
          "/index.html": "index.html",
          "/app.js": "app.js",
          "/styles.css": "styles.css",
          "/favicon.svg": "favicon.svg",
        };
        const relative = staticMap[pathname];
        if (relative) {
          serveFile(req, res, path.join(WEB_DIR, relative));
          return;
        }
      }

      sendJson(res, 404, { error: "Ruta no encontrada." });
    } catch (error) {
      const status = error.statusCode || 500;
      if (!res.headersSent) {
        sendJson(res, status, { error: String(error.message || error) });
      } else {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : requestedPort;
  const displayHost = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
  const url = `http://${displayHost}:${actualPort}`;

  if (!quiet) {
    console.log(`ContextReel ${runtime.version} · estudio local en ${url}`);
    console.log(`  Datos: ${runtime.dataDir}`);
    console.log(`  Guion: ${capabilities.llm.label}`);
    console.log(`  Voz:   ${capabilities.tts.selected} (${capabilities.tts.selectionReason})`);
    if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
      console.log("  AVISO: el estudio no pide contraseña y otros equipos de tu red podrían acceder a él.");
    }
    console.log("  Pulsa Ctrl+C para detener el servidor.");
  }
  if (options.open) openBrowser(url);

  return {
    server,
    url,
    port: actualPort,
    host,
    runtime,
    async close() {
      // Stop the running job and its subprocesses; queued ones are marked on the next start.
      queue.length = 0;
      shutdown.abort();
      for (const job of jobs.values()) {
        for (const listener of job.listeners) {
          try {
            listener.end();
          } catch {
            // ignore
          }
        }
        job.listeners.clear();
      }
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
