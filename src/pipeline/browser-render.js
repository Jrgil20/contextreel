/**
 * Backup renderer: draws the same compositions as HyperFrames with a local Chrome and FFmpeg, and
 * no other dependency. Every frame depends only on its time, so the page is never played: each
 * GSAP timeline is moved to the instant of the frame and the page is photographed.
 *
 * Chrome is driven through a private pipe (no debugging port) and can only read the files of the
 * composition: every other request is refused.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { childEnv } from "../config.js";
import { outputDimensions, probeMedia } from "./audio.js";
import { startProcess } from "./proc.js";

const ORIGIN = "http://contextreel.local";
const FONTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "visual", "fonts");
// The classic engine names these families and expects the renderer to provide them.
const FALLBACK_FONTS = { Inter: "interClassic.woff2", "JetBrains Mono": "monoText.woff2" };
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".woff2": "font/woff2", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
};
const MAX_WORKERS = 4;
const START_TIMEOUT_MS = 30000;
const CHROME_FLAGS = [
  "--headless", "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check", "--mute-audio", "--hide-scrollbars",
  "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-dev-shm-usage",
  "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
  "--force-color-profile=srgb", "--font-render-hinting=none",
  // Second barrier behind the request filter: names do not resolve and the proxy does not exist.
  "--host-resolver-rules=MAP * ~NOTFOUND", "--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=<-loopback>",
];

/** Absolute path of a requested file, or null when it is not a regular file inside the composition. */
export function resolveRequest(compositionDir, rawUrl) {
  let url;
  let relative;
  try {
    url = new URL(rawUrl);
    relative = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
  } catch {
    return null;
  }
  if (url.origin !== ORIGIN || relative.includes("\0")) return null;
  const font = /^__fonts\/([A-Za-z]+\.woff2)$/.exec(relative);
  if (font) return Object.values(FALLBACK_FONTS).includes(font[1]) ? path.join(FONTS_DIR, font[1]) : null;
  try {
    const root = fs.realpathSync(compositionDir);
    const file = fs.realpathSync(path.join(root, relative));
    return file.startsWith(root + path.sep) && fs.statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

/** Chrome DevTools Protocol over file descriptors 3 and 4: JSON messages separated by a null byte. */
function connect(proc) {
  const input = proc.child.stdio[3];
  const output = proc.child.stdio[4];
  const pending = new Map();
  const listeners = new Set();
  let nextId = 0;
  let parts = [];
  let closed = null;
  const close = (error) => {
    if (closed) return;
    closed = error;
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  };
  const receive = (text) => {
    const message = JSON.parse(text);
    if (!message.id) {
      for (const listener of listeners) listener(message);
      return;
    }
    const waiting = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) waiting?.reject(new Error(`Chrome: ${message.error.message}`));
    else waiting?.resolve(message.result);
  };
  output.on("data", (chunk) => {
    let from = 0;
    for (let end = chunk.indexOf(0); end !== -1; end = chunk.indexOf(0, from)) {
      parts.push(chunk.subarray(from, end));
      from = end + 1;
      const text = Buffer.concat(parts).toString("utf8");
      parts = [];
      receive(text);
    }
    if (from < chunk.length) parts.push(chunk.subarray(from));
  });
  const onClose = () => close(new Error("Chrome se cerró antes de terminar."));
  for (const stream of [input, output]) {
    stream.on("error", onClose);
    stream.on("close", onClose);
  }
  proc.done.then(onClose);
  return {
    close,
    onEvent: (listener) => listeners.add(listener),
    send(method, params = {}, sessionId = undefined) {
      if (closed) return Promise.reject(closed);
      const id = (nextId += 1);
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        input.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
      });
    },
  };
}

async function launch(runtime, signal, extraFlags = []) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-chrome-"));
  const proc = startProcess(runtime.tools.chromePath, [...CHROME_FLAGS, ...extraFlags, `--user-data-dir=${profile}`, "about:blank"], {
    env: childEnv(runtime),
    stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"],
    signal,
  });
  const browser = connect(proc);
  const stop = async () => {
    browser.close(new Error("Chrome se cerró."));
    await proc.stop();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  const timer = setTimeout(() => browser.close(new Error("Chrome no respondió al arrancar.")), START_TIMEOUT_MS);
  try {
    await browser.send("Browser.getVersion");
    return { ...browser, stop };
  } catch (error) {
    await stop();
    error.stderr = proc.stderr();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function openBrowser(runtime, signal) {
  try {
    return await launch(runtime, signal);
  } catch (error) {
    signal.throwIfAborted();
    // Containers and some Linux systems do not allow Chrome's own sandbox.
    if (/sandbox/i.test(error.stderr || "")) return launch(runtime, signal, ["--no-sandbox"]);
    const detail = String(error.stderr || "").trim().split("\n").slice(-3).join(" ").slice(-400);
    throw new Error(`No se pudo abrir Chrome (${runtime.tools.chromePath}): ${error.message}${detail ? ` ${detail}` : ""}`);
  }
}

/* Runs inside the page: mounts the scenes and leaves window.__contextreel ready to seek. */
async function preparePage(fallbackFonts) {
  const declared = new Set([...document.fonts].map((font) => font.family.replaceAll('"', "")));
  for (const [family, file] of Object.entries(fallbackFonts)) {
    if (!declared.has(family)) document.fonts.add(new FontFace(family, `url(/__fonts/${file})`, { weight: "100 900" }));
  }
  const scenes = [];
  for (const host of document.querySelectorAll("[data-composition-src]")) {
    const response = await fetch(host.dataset.compositionSrc);
    if (!response.ok) throw new Error(`Falta ${host.dataset.compositionSrc}`);
    const holder = document.createElement("div");
    holder.innerHTML = await response.text();
    host.append(holder.querySelector("template").content.cloneNode(true));
    for (const old of host.querySelectorAll("script")) {
      const script = document.createElement("script");
      script.textContent = old.textContent;
      old.replaceWith(script);
    }
    const start = Number(host.dataset.start);
    scenes.push({ host, id: host.dataset.compositionId, start, end: start + Number(host.dataset.duration) });
  }
  // A continuous shot may load images or a 3D library before its timeline exists.
  await window.__ready;
  const root = document.querySelector("#root[data-composition-id]");
  const timeline = (id) => {
    const found = window.__timelines?.[id];
    if (!found) throw new Error(`La composición «${id}» no registró su línea de tiempo.`);
    return found;
  };
  const main = timeline(root.dataset.compositionId);
  for (const scene of scenes) scene.timeline = timeline(scene.id);
  await Promise.all([...document.fonts].map((font) => font.load()));
  await Promise.all([...document.images].map((image) => image.decode()));
  window.__contextreel = {
    seek(instant) {
      // A timeline that already is at 0 ignores seek(0), and the initial state would never be drawn.
      const time = Math.max(instant, 0.001);
      main.seek(time, false);
      for (const { host, start, end, timeline: own } of scenes) {
        const visible = time >= start - 1e-6 && time < end - 1e-6;
        host.style.visibility = visible ? "visible" : "hidden";
        host.style.display = visible ? "" : "none";
        if (visible) own.seek(Math.max(time - start, 0.001), false);
      }
    },
  };
  window.__contextreel.seek(0);
  return {
    duration: Number(root.dataset.duration),
    width: Number(root.dataset.width),
    height: Number(root.dataset.height),
    scenes: scenes.length ? scenes.map(({ id, start, end }) => ({ id, start, end })) : (window.__storyboard?.scenes || []).map(({ id, start, end }) => ({ id, start, end })),
    audio: [...document.querySelectorAll("audio[data-start]")].map((clip) => ({
      src: new URL(clip.getAttribute("src"), location.href).href,
      start: Number(clip.dataset.start),
      duration: Number(clip.dataset.duration),
      volume: Number(clip.dataset.volume ?? 1),
    })),
  };
}

async function openPage(browser, compositionDir, { width, height, scale }) {
  // One window per page: Chrome does not paint the tabs behind the active one.
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", newWindow: true });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  const problems = [];
  let loaded;
  const load = new Promise((resolve) => { loaded = resolve; });
  const serve = async ({ requestId, request }) => {
    // A full Chrome asks for the tab icon on its own; it is not part of the composition.
    if (request.url === `${ORIGIN}/favicon.ico`) return send("Fetch.fulfillRequest", { requestId, responseCode: 204 });
    const file = resolveRequest(compositionDir, request.url);
    if (!file) {
      problems.push(`petición rechazada: ${request.url.slice(0, 160)}`);
      return send("Fetch.failRequest", { requestId, errorReason: "AccessDenied" });
    }
    return send("Fetch.fulfillRequest", {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: "Content-Type", value: MIME[path.extname(file).toLowerCase()] || "application/octet-stream" }],
      body: (await fs.promises.readFile(file)).toString("base64"),
    });
  };
  browser.onEvent((event) => {
    if (event.sessionId !== sessionId) return;
    if (event.method === "Fetch.requestPaused") serve(event.params).catch((error) => problems.push(error.message));
    else if (event.method === "Page.loadEventFired") loaded();
    else if (event.method === "Runtime.exceptionThrown") {
      const { exception, text } = event.params.exceptionDetails;
      problems.push(String(exception?.description || text).split("\n")[0]);
    }
  });
  const run = async (fn, ...args) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true,
    });
    if (exceptionDetails) throw new Error(`La composición falló en el navegador: ${String(exceptionDetails.exception?.description || exceptionDetails.text).split("\n")[0]}`);
    return result.value;
  };
  await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Fetch.enable", { patterns: [{ urlPattern: "*" }] })]);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
  const { errorText } = await send("Page.navigate", { url: `${ORIGIN}/index.html` });
  if (errorText) throw new Error(`No se pudo abrir la composición: ${errorText}`);
  await load;
  const info = await run(preparePage, FALLBACK_FONTS);
  return {
    info,
    problems,
    run,
    seek: (time) => run((t) => window.__contextreel.seek(t), time),
    async capture() {
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true });
      return Buffer.from(data, "base64");
    },
  };
}

export function requireBrowserRenderer(runtime) {
  const { chromePath, ffmpegPath, ffprobePath, gsapPath } = runtime.tools;
  const missing = [!chromePath && "Chrome, Edge o Chromium (CONTEXTREEL_CHROME_PATH)", !(ffmpegPath && ffprobePath) && "FFmpeg y FFprobe", !gsapPath && "GSAP (pnpm install)"].filter(Boolean);
  if (missing.length) throw new Error(`El render de respaldo necesita ${missing.join(", ")}.`);
}

/** One deadline and one cancel signal for the browser and FFmpeg together. */
async function withBrowser(runtime, { signal: outer, timeoutMs }, work) {
  requireBrowserRenderer(runtime);
  outer?.throwIfAborted();
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = AbortSignal.any([deadline, ...(outer ? [outer] : [])]);
  let browser;
  try {
    browser = await openBrowser(runtime, signal);
    return await work(browser, signal);
  } catch (error) {
    outer?.throwIfAborted();
    if (deadline.aborted) throw new Error("Se agotó el tiempo del render de respaldo.");
    throw error;
  } finally {
    await browser?.stop();
  }
}

/**
 * FFmpeg arguments: JPEG frames from stdin plus every audio clip placed at its time. A mono voice is
 * copied to both sides, because the automatic conversion would lower it by 3 dB.
 */
export function encodeArgs({ fps, duration, audio, outputFile }) {
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "pipe:0"];
  for (const clip of audio) args.push("-i", clip.file);
  // Chrome's JPEG frames are full-range BT.601; video players expect limited-range BT.709.
  const filters = ["[0:v]scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p[v]"];
  if (audio.length) {
    audio.forEach((clip, i) => filters.push(`[${i + 1}:a]${clip.mono ? "pan=stereo|c0=c0|c1=c0," : ""}aformat=sample_rates=48000:channel_layouts=stereo,atrim=duration=${clip.duration},volume=${clip.volume},adelay=${Math.round(clip.start * 1000)}:all=1[a${i}]`));
    filters.push(`${audio.map((_, i) => `[a${i}]`).join("")}amix=inputs=${audio.length}:duration=longest:normalize=0,apad,atrim=duration=${duration}[a]`);
  }
  args.push("-filter_complex", filters.join(";"), "-map", "[v]");
  if (audio.length) args.push("-map", "[a]", "-c:a", "aac", "-b:a", "192k");
  return [...args, "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", outputFile];
}

export async function renderWithBrowser(runtime, compositionDir, outputFile, { format, resolution = "720p", fps = 30, timeoutMs = 900000, signal: outer, workers } = {}) {
  const startedAt = Date.now();
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.rmSync(outputFile, { force: true });
  const scale = outputDimensions(format, resolution).width / format.width;
  await withBrowser(runtime, { signal: outer, timeoutMs }, async (browser, signal) => {
    const view = { width: format.width, height: format.height, scale };
    const first = await openPage(browser, compositionDir, view);
    const { duration, audio } = first.info;
    const total = Math.round(duration * fps);
    const count = Math.max(1, Math.min(total, workers || Math.min(MAX_WORKERS, os.availableParallelism())));
    const pages = [first, ...(await Promise.all(Array.from({ length: count - 1 }, () => openPage(browser, compositionDir, view))))];
    const clips = await Promise.all(audio.map(async (clip) => {
      const file = resolveRequest(compositionDir, clip.src);
      if (!file) throw new Error(`Falta el audio ${clip.src.replace(ORIGIN, "")}.`);
      return { ...clip, file, mono: (await probeMedia(runtime, file, { signal })).audioChannels === 1 };
    }));
    const encoder = startProcess(runtime.tools.ffmpegPath, encodeArgs({ fps, duration, audio: clips, outputFile }), { env: childEnv(runtime), stdio: ["pipe", "ignore", "pipe"], signal });
    const { stdin } = encoder.child;
    stdin.on("error", () => {}); // the exit code explains it better
    let ended = false;
    const encoded = encoder.done.then((code) => { ended = true; return code; });
    const write = async (frame) => {
      if (ended) throw new Error("FFmpeg se cerró antes de recibir todos los fotogramas.");
      if (!stdin.write(frame)) await Promise.race([new Promise((resolve) => stdin.once("drain", resolve)), encoded]);
    };
    try {
      // Each page draws one frame of every group, so frames come out in order and memory stays flat.
      for (let from = 0; from < total; from += count) {
        signal.throwIfAborted();
        const frames = await Promise.all(pages.slice(0, total - from).map(async (page, i) => {
          await page.seek((from + i) / fps);
          return page.capture();
        }));
        for (const frame of frames) await write(frame);
      }
      stdin.end();
      const code = await encoded;
      signal.throwIfAborted();
      if (code !== 0) throw new Error(`FFmpeg terminó con código ${code}.`);
      const problems = pages.flatMap((page) => page.problems);
      if (problems.length) throw new Error(`La composición tuvo errores: ${problems[0]}`);
    } catch (error) {
      await encoder.stop();
      fs.rmSync(outputFile, { force: true });
      const detail = encoder.stderr().trim().slice(-400);
      throw detail && !signal.aborted ? new Error(`${error.message} ${detail}`) : error;
    }
  });
  return { code: 0, outputFile, elapsedMs: Date.now() - startedAt, stdout: "", stderr: "" };
}

/* Runs inside the page: every visible text and how many pixels of it are beyond the frame. */
function measureTexts(width, height) {
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let key = -1;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    key += 1;
    const text = node.textContent.trim();
    const parent = node.parentElement;
    if (!text || parent.closest("script,style,template,[data-layout-ignore],[aria-hidden=true]")) continue;
    if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    // The line box is taller than the letters: that empty part may leave the frame.
    const spare = parseFloat(getComputedStyle(parent).fontSize) * 0.25;
    const outside = Math.max(-box.left, -box.top - spare, box.right - width, box.bottom - spare - height);
    if (box.width && box.height) found.push({ key, text: text.slice(0, 60), outside: Math.round(outside), id: parent.closest("[id]")?.id || "" });
  }
  return found;
}

/**
 * Minimal quality control for when `hyperframes check` cannot run: script errors, refused requests
 * and text cut by the frame. It does not measure contrast, reading time or safe zones, and says so.
 */
export async function checkWithBrowser(runtime, compositionDir, { timeoutMs = 240000, signal: outer } = {}) {
  const startedAt = Date.now();
  const section = (findings) => ({ ok: !findings.length, errorCount: findings.length, warningCount: 0, infoCount: 0, findings });
  const report = await withBrowser(runtime, { signal: outer, timeoutMs }, async (browser, signal) => {
    const source = fs.readFileSync(path.join(compositionDir, "index.html"), "utf8");
    const size = (name) => Number(new RegExp(`data-${name}="(\\d+)"`).exec(source)?.[1]);
    const page = await openPage(browser, compositionDir, { width: size("width"), height: size("height"), scale: 1 });
    const { scenes, duration, width, height } = page.info;
    const layout = [];
    for (const scene of scenes.length ? scenes : [{ id: "", start: 0, end: duration }]) {
      signal.throwIfAborted();
      // Carousels and transitions keep text outside on purpose, so only text that never fits counts.
      const best = new Map();
      for (const moment of [0.5, 0.7, 0.9]) {
        const time = scene.start + (scene.end - scene.start) * moment;
        await page.seek(time);
        for (const text of await page.run(measureTexts, width, height)) {
          if (!(best.get(text.key)?.outside <= text.outside)) best.set(text.key, { ...text, time });
        }
      }
      for (const cut of [...best.values()].filter((text) => text.outside > 2)) {
        layout.push({ severity: "error", code: "text_outside_frame", message: `«${cut.text}» queda ${cut.outside} px fuera del cuadro.`, selector: cut.id ? `#${cut.id}` : "", time: cut.time });
      }
    }
    const runtimeFindings = page.problems.map((message) => ({ severity: "error", code: "page_error", message }));
    return { ok: !layout.length && !runtimeFindings.length, checker: "browser", runtime: section(runtimeFindings), layout: section(layout) };
  });
  return { report, exitCode: report.ok ? 0 : 1, elapsedMs: Date.now() - startedAt, stdout: "", stderr: "", timedOut: false };
}
