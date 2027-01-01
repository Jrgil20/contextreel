import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";

/**
 * Per-stream capture cap. `hyperframes check --json` reports of multi-minute videos stay far below
 * this, while a runaway child cannot exhaust the heap.
 */
export const DEFAULT_MAX_BYTES = 32 * 1024 * 1024;

const KILL_GRACE_MS = 2000; // SIGTERM -> SIGKILL
const DRAIN_MS = 500; // after SIGKILL, before giving up on the pipes
const EXIT_DRAIN_MS = 5000; // child exited, but a grandchild still holds the pipes
const PARENT_SIGNAL_GRACE_MS = 1000;
const IS_WINDOWS = process.platform === "win32";
const PARENT_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"];

/** Signal a child and its descendants: its process group on POSIX, `taskkill /T` on Windows. */
function signalTree(child, signal, { sync = false } = {}) {
  if (!child.pid || child.pid <= 1) return;
  if (!IS_WINDOWS) {
    try {
      process.kill(-child.pid, signal);
    } catch {
      // the group is already gone
    }
    return;
  }
  // Once the child has exited its PID may be reused, and taskkill can no longer walk its tree.
  if (child.exitCode !== null || child.signalCode !== null) return;
  const taskkill = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "taskkill.exe");
  const args = ["/T", "/F", "/PID", String(child.pid)];
  const options = { windowsHide: true, stdio: "ignore" };
  if (sync) {
    spawnSync(taskkill, args, { ...options, timeout: 5000 });
    return;
  }
  const killer = spawn(taskkill, args, options);
  killer.on("error", () => child.kill());
}

/*
 * POSIX children run in their own process group, so the terminal no longer signals them. While any
 * child is alive, the parent's exit and termination signals are relayed to those groups.
 */
const liveChildren = new Set();
let hooked = false;

function killLiveChildren() {
  for (const child of liveChildren) signalTree(child, "SIGKILL", { sync: true });
}

function onParentSignal(signal) {
  if (process.listenerCount(signal) > 1) {
    // The application decides what happens to the parent. Terminal signals used to reach the
    // children directly, so keep delivering those; a SIGTERM aimed at the parent is left to the app.
    if (signal !== "SIGTERM") for (const child of liveChildren) signalTree(child, signal);
    return;
  }
  for (const child of liveChildren) signalTree(child, signal);
  // Block briefly so children can clean up, without letting the pipeline carry on meanwhile.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, PARENT_SIGNAL_GRACE_MS);
  killLiveChildren();
  liveChildren.clear();
  removeParentHooks();
  process.kill(process.pid, signal); // no listener left: the default action applies
}

function track(child) {
  liveChildren.add(child);
  if (hooked) return;
  hooked = true;
  process.on("exit", killLiveChildren);
  // Prepended so that `once` listeners of the application are still counted when this one runs.
  if (!IS_WINDOWS) for (const signal of PARENT_SIGNALS) process.prependListener(signal, onParentSignal);
}

function removeParentHooks() {
  hooked = false;
  process.off("exit", killLiveChildren);
  for (const signal of PARENT_SIGNALS) process.off(signal, onParentSignal);
}

function untrack(child) {
  if (liveChildren.delete(child) && !liveChildren.size) removeParentHooks();
}

/** Bounded UTF-8 capture of one stream; lines are only split when a callback wants them. */
function createCapture(maxBytes, onLine) {
  const decoder = new StringDecoder("utf8");
  let text = "";
  let pending = [];
  let bytes = 0;
  let truncated = false;
  const emit = (line) => {
    if (!line.trim()) return;
    // A listener error, sync or async, must not crash the parent or lose the child's result.
    (async () => onLine(line.trim()))().catch(() => {});
  };
  const append = (chunk) => {
    text += chunk;
    if (!onLine) return;
    pending.push(chunk);
    if (!chunk.includes("\n")) return;
    const parts = pending.join("").split(/\r?\n/);
    pending = [parts.pop()];
    for (const line of parts) emit(line);
  };
  return {
    /** Returns false when this chunk goes over the cap. */
    push(data) {
      if (truncated) return true;
      const room = maxBytes - bytes;
      truncated = data.length > room;
      const kept = truncated ? data.subarray(0, room) : data;
      bytes += kept.length;
      append(decoder.write(kept));
      return !truncated;
    },
    end() {
      // A truncated stream may stop inside a character: drop it instead of decoding U+FFFD.
      if (!truncated) append(decoder.end());
      if (onLine) emit(pending.join(""));
      pending = [];
      return text;
    },
  };
}

/**
 * Run a process without a shell, capturing stdout/stderr. Never throws on non-zero exit.
 * On timeout, abort (`signal`) or more than `maxBytes` in one stream, the whole process tree is
 * terminated and the result says why through `timedOut`, `aborted` or `outputExceeded`.
 */
export function runCommand(command, args = [], options = {}) {
  const {
    cwd = process.cwd(),
    env = process.env,
    timeoutMs = 0,
    onStdoutLine,
    onStderrLine,
    signal,
    maxBytes = DEFAULT_MAX_BYTES,
    killGraceMs = KILL_GRACE_MS,
  } = options;
  const flags = { timedOut: false, aborted: false, outputExceeded: false };
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ code: -1, stdout: "", stderr: "", ...flags, aborted: true });
      return;
    }
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        windowsHide: true,
        detached: !IS_WINDOWS,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({ code: -1, stdout: "", stderr: String(error.message || error), error, ...flags });
      return;
    }
    if (child.pid) track(child);

    const limit = maxBytes > 0 ? maxBytes : DEFAULT_MAX_BYTES;
    const stdoutCapture = createCapture(limit, onStdoutLine);
    const stderrCapture = createCapture(limit, onStderrLine);
    let exitCode = null;
    let done = false;
    let terminating = false;
    let timeoutTimer = null;
    let killTimer = null;
    let drainTimer = null;

    const finish = (error) => {
      if (done) return;
      done = true;
      clearTimeout(timeoutTimer);
      clearTimeout(killTimer);
      clearTimeout(drainTimer);
      signal?.removeEventListener("abort", onAbort);
      child.stdout?.destroy();
      child.stderr?.destroy();
      untrack(child);
      const stdout = stdoutCapture.end();
      let stderr = stderrCapture.end();
      let code = exitCode ?? -1;
      // A child that traps SIGTERM and exits 0 did not finish its work.
      if (code === 0 && (flags.timedOut || flags.aborted || flags.outputExceeded)) code = -1;
      if (error) stderr ||= String(error.message || error);
      resolve({ code, stdout, stderr, ...(error && { error }), ...flags });
    };

    const terminate = (reason) => {
      if (done) return;
      flags[reason] = true;
      if (terminating) return;
      terminating = true;
      signalTree(child, "SIGTERM");
      killTimer = setTimeout(() => {
        signalTree(child, "SIGKILL");
        if (IS_WINDOWS) child.kill("SIGKILL");
        killTimer = setTimeout(() => {
          child.unref();
          finish();
        }, DRAIN_MS);
      }, killGraceMs);
    };
    const onAbort = () => terminate("aborted");
    signal?.addEventListener("abort", onAbort, { once: true });

    if (timeoutMs > 0) {
      timeoutTimer = setTimeout(() => terminate("timedOut"), timeoutMs);
      timeoutTimer.unref?.();
    }
    for (const [stream, capture] of [[child.stdout, stdoutCapture], [child.stderr, stderrCapture]]) {
      stream?.on("data", (data) => {
        if (!capture.push(data)) terminate("outputExceeded");
      });
    }
    child.on("error", (error) => {
      // With a PID this is a failed kill: the escalation timers still apply.
      if (!child.pid) finish(error);
    });
    child.on("exit", (code) => {
      exitCode = code;
      // The timeout stays armed: descendants may still hold the pipes.
      if (terminating) return;
      drainTimer = setTimeout(() => {
        signalTree(child, "SIGKILL");
        finish();
      }, EXIT_DRAIN_MS);
    });
    child.on("close", (code) => {
      exitCode = code;
      // Sweep group members left behind without holding the pipes.
      signalTree(child, "SIGKILL");
      finish();
    });
  });
}

/**
 * Long-lived child whose pipes the caller uses directly. It gets the same process-group cleanup as
 * `runCommand`; aborting `signal` kills the whole tree. `done` resolves with the exit code.
 */
export function startProcess(command, args, { env, stdio, signal } = {}) {
  const child = spawn(command, args, { env, stdio, windowsHide: true, detached: !IS_WINDOWS });
  if (child.pid) track(child);
  let stderr = "";
  child.stderr?.on("data", (data) => {
    stderr = (stderr + data).slice(-8192);
  });
  const kill = () => {
    signalTree(child, "SIGKILL");
    if (IS_WINDOWS) child.kill("SIGKILL");
  };
  const done = new Promise((resolve) => {
    const finish = (code) => {
      signal?.removeEventListener("abort", kill);
      untrack(child);
      resolve(code);
    };
    child.on("error", (error) => {
      stderr ||= String(error.message || error);
      if (!child.pid) finish(-1);
    });
    child.on("exit", (code) => {
      signalTree(child, "SIGKILL"); // helpers left behind in the group
      finish(code ?? -1);
    });
  });
  if (signal?.aborted) kill();
  else signal?.addEventListener("abort", kill, { once: true });
  return {
    child,
    done,
    stderr: () => stderr,
    stop() {
      if (child.exitCode === null && child.signalCode === null) kill();
      return done;
    },
  };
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
