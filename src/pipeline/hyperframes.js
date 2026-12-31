import fs from "node:fs";
import path from "node:path";
import { childEnv } from "../config.js";
import { extractLastJson, runCommand } from "./proc.js";

export function stripAnsi(text) {
  return String(text || "").replace(/\u001b\[[0-9;]*m/g, "");
}

function tailLines(text, count = 10, maxChars = 1400) {
  const lines = stripAnsi(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.slice(-count).join("\n").slice(-maxChars);
}

export function requireHyperframes(runtime) {
  if (!runtime.tools.hyperframesCli || !fs.existsSync(runtime.tools.hyperframesCli)) {
    throw new Error(
      "No se encontró el CLI de HyperFrames. Ejecuta `pnpm install` en la raíz del proyecto (dependencia hyperframes@0.10.46).",
    );
  }
}

export async function runHyperframes(runtime, args, { cwd = runtime.rootDir, timeoutMs = 180000, signal } = {}) {
  signal?.throwIfAborted();
  requireHyperframes(runtime);
  const startedAt = Date.now();
  const res = await runCommand(process.execPath, [runtime.tools.hyperframesCli, ...args], {
    cwd,
    env: childEnv(runtime),
    timeoutMs,
    signal,
  });
  signal?.throwIfAborted();
  if (res.aborted || res.outputExceeded) throw new Error("HyperFrames se canceló o superó el límite de salida.");
  return { ...res, elapsedMs: Date.now() - startedAt };
}

export async function runHyperframesDoctor(runtime) {
  const res = await runHyperframes(runtime, ["doctor"], { timeoutMs: 60000 });
  return {
    code: res.code,
    stdout: stripAnsi(res.stdout),
    stderr: stripAnsi(res.stderr),
    elapsedMs: res.elapsedMs,
  };
}

/**
 * Run `hyperframes check --json` and return the parsed report. A non-zero exit code with a valid
 * JSON report is returned normally so the caller can inspect and auto-repair findings.
 */
/** A report that says "no" without a single finding: the check itself did not run. */
export const checkDidNotRun = (report) => report?.ok === false && !Object.values(report).some((section) => section?.findings?.length);

export async function runCheck(runtime, compositionDir, options = {}) {
  let check = await checkOnce(runtime, compositionDir, options);
  if (!checkDidNotRun(check.report)) return check;
  // The browser sometimes fails to start. A second attempt has to pass on its own.
  check = await checkOnce(runtime, compositionDir, options);
  if (!checkDidNotRun(check.report)) return check;
  const { error, message } = check.report;
  const why = [error?.message || error, message].find((text) => typeof text === "string" && text) || tailLines(check.stderr, 6) || "sin detalles";
  throw new Error(`HyperFrames no pudo ejecutar el control de calidad (código ${check.exitCode}): ${String(why).slice(0, 400)}`);
}

async function checkOnce(runtime, compositionDir, { timeoutMs = 240000, samples = 9, signal } = {}) {
  const args = ["check", "--json", "--no-cache", "--samples", String(samples)];
  const res = await runHyperframes(runtime, args, { cwd: compositionDir, timeoutMs, signal });
  if (res.timedOut) throw new Error("Se agotó el tiempo de HyperFrames check.");
  const report = extractLastJson(res.stdout) || extractLastJson(res.stderr);
  if (!report) {
    const detail = tailLines(`${res.stderr}\n${res.stdout}`, 14);
    throw new Error(
      `HyperFrames check no produjo un reporte JSON (código ${res.code}). ${detail}`,
    );
  }
  return {
    report,
    exitCode: res.code,
    elapsedMs: res.elapsedMs,
    stdout: res.stdout,
    stderr: stripAnsi(res.stderr),
    timedOut: res.timedOut,
  };
}

export async function renderComposition(
  runtime,
  compositionDir,
  outputFile,
  { format, resolution = "720p", fps = 30, quality = "looks", timeoutMs = 900000, signal } = {},
) {
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  const args = [
    "render",
    "-o",
    outputFile,
    "--fps",
    String(fps),
    "--quality",
    quality,
    "--format",
    "mp4",
  ];
  if (resolution === "1080p") {
    args.push("--resolution", format?.hdResolution || "portrait");
  }
  const res = await runHyperframes(runtime, args, { cwd: compositionDir, timeoutMs, signal });
  if (res.timedOut || res.code !== 0 || !fs.existsSync(outputFile)) {
    const detail = tailLines(`${res.stderr}\n${res.stdout}`, 14);
    throw new Error(
      `HyperFrames render falló (código ${res.code}${res.timedOut ? ", tiempo agotado" : ""}). ${detail || "sin detalle"}`,
    );
  }
  return {
    code: res.code,
    outputFile,
    elapsedMs: res.elapsedMs,
    stdout: res.stdout,
    stderr: stripAnsi(res.stderr),
  };
}

/** Ask HyperFrames to download/verify its Chrome headless shell if a check fails before the browser exists. */
export async function ensureHyperframesBrowser(runtime) {
  const res = await runHyperframes(runtime, ["browser", "ensure"], { timeoutMs: 600000 });
  return {
    ok: res.code === 0,
    stdout: stripAnsi(res.stdout),
    stderr: stripAnsi(res.stderr),
    elapsedMs: res.elapsedMs,
  };
}
