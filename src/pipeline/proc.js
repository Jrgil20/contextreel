import { spawn } from "node:child_process";

/** Run a process without a shell, capturing stdout/stderr. Never throws on non-zero exit. */
export function runCommand(command, args = [], options = {}) {
  const {
    cwd = process.cwd(),
    env = process.env,
    timeoutMs = 0,
    onStdoutLine,
    onStderrLine,
  } = options;
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({ code: -1, stdout: "", stderr: String(error.message || error), error, timedOut: false });
      return;
    }
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let stdoutBuffer = "";
    let stderrBuffer = "";
    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        try {
          child.kill();
        } catch {
          // ignore
        }
      }, timeoutMs);
      if (typeof timer.unref === "function") timer.unref();
    }
    const flushLines = (chunk, which) => {
      if (which === "stdout") {
        stdoutBuffer += chunk;
        const parts = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = parts.pop() || "";
        if (onStdoutLine) for (const line of parts) if (line.trim()) onStdoutLine(line.trim());
      } else {
        stderrBuffer += chunk;
        const parts = stderrBuffer.split(/\r?\n/);
        stderrBuffer = parts.pop() || "";
        if (onStderrLine) for (const line of parts) if (line.trim()) onStderrLine(line.trim());
      }
    };
    child.stdout?.on("data", (data) => {
      const chunk = data.toString("utf8");
      stdout += chunk;
      flushLines(chunk, "stdout");
    });
    child.stderr?.on("data", (data) => {
      const chunk = data.toString("utf8");
      stderr += chunk;
      flushLines(chunk, "stderr");
    });
    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: stderr || String(error.message || error), error, timedOut });
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      if (stdoutBuffer.trim() && onStdoutLine) onStdoutLine(stdoutBuffer.trim());
      if (stderrBuffer.trim() && onStderrLine) onStderrLine(stderrBuffer.trim());
      resolve({ code: code ?? -1, stdout, stderr, timedOut });
    });
  });
}

/** Extract the last JSON object/array printed somewhere in text (handles log lines before JSON). */
export function extractLastJson(text) {
  const source = String(text || "");
  const candidates = [];
  // Try every line that starts with { or [ as a whole JSON document first.
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{") && !line.startsWith("[")) continue;
    try {
      candidates.push(JSON.parse(line));
    } catch {
      // ignore non-JSON line
    }
  }
  if (candidates.length) return candidates[candidates.length - 1];
  // Fallback: scan balanced braces from the first '{' (or '[' if earlier).
  const starts = [source.indexOf("{"), source.indexOf("[")].filter((i) => i >= 0);
  if (!starts.length) return null;
  const start = Math.min(...starts);
  const open = source[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(source.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}
