import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_ELEVENLABS_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";

const require = createRequire(import.meta.url);

/** Parse a simple KEY=VALUE .env file. Does not override variables already present in env. */
export function loadEnvFile(file, env = process.env) {
  if (!file || !fs.existsSync(file)) return env;
  const text = fs.readFileSync(file, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || Object.prototype.hasOwnProperty.call(env, key)) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function cleanPathValue(value) {
  return String(value || "").trim().replace(/^"(.*)"$/, "$1");
}

function isFile(file) {
  try {
    return Boolean(file) && fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function resolveExecutable({ envValues = [], names = [], extraCandidates = [], env, exeNames = [] } = {}) {
  const candidates = [];
  const cleanedEnvValues = envValues.map(cleanPathValue).filter(Boolean);
  if (cleanedEnvValues.length > 0) {
    for (const raw of cleanedEnvValues) {
      try {
        if (fs.statSync(raw).isDirectory()) {
          for (const exe of exeNames) candidates.push(path.join(raw, exe));
        } else {
          candidates.push(raw);
        }
      } catch {
        candidates.push(raw);
      }
    }
  } else {
    for (const dir of String(env.PATH || env.Path || "").split(path.delimiter)) {
      if (!dir) continue;
      for (const name of names) candidates.push(path.join(dir.replace(/^"|"$/g, ""), name));
    }
    for (const candidate of extraCandidates) candidates.push(candidate);
  }
  for (const candidate of candidates) {
    if (isFile(candidate)) return path.resolve(candidate);
  }
  return null;
}

/** Newest Chrome that HyperFrames downloaded, or the one installed in the system. */
function resolveChrome(env) {
  const isWin = process.platform === "win32";
  const cached = [];
  const cacheDir = path.join(os.homedir(), ".cache", "hyperframes", "chrome", "chrome-headless-shell");
  const list = (dir) => {
    try {
      return fs.readdirSync(dir).sort((a, b) => b.localeCompare(a, "en", { numeric: true })).map((name) => path.join(dir, name));
    } catch {
      return [];
    }
  };
  for (const version of list(cacheDir)) for (const build of list(version)) cached.push(path.join(build, isWin ? "chrome-headless-shell.exe" : "chrome-headless-shell"));
  const programs = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean);
  const installed = isWin
    ? ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"].flatMap((exe) => programs.map((dir) => path.join(dir, exe)))
    : ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Chromium.app/Contents/MacOS/Chromium"];
  const forced = resolveExecutable({ envValues: [env.CONTEXTREEL_CHROME_PATH], names: [], exeNames: [], env });
  if (forced || cleanPathValue(env.CONTEXTREEL_CHROME_PATH)) return forced;
  return cached.find(isFile) || resolveExecutable({ envValues: [], names: isWin ? [] : ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"], exeNames: [], extraCandidates: installed, env });
}

export function resolveTools(env = process.env, options = {}) {
  const isWin = process.platform === "win32";
  const ffmpegExe = isWin ? "ffmpeg.exe" : "ffmpeg";
  const ffprobeExe = isWin ? "ffprobe.exe" : "ffprobe";
  const defaultCommonFfmpegDirs = isWin
    ? [
        "C:\\ffmpeg\\bin",
        path.join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin"),
        path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links"),
      ]
    : ["/usr/bin", "/usr/local/bin", "/opt/homebrew/bin"];
  const commonFfmpegDirs = Array.isArray(options.commonFfmpegDirs)
    ? options.commonFfmpegDirs
    : defaultCommonFfmpegDirs;
  const ffmpegPath = resolveExecutable({
    envValues: [env.HYPERFRAMES_FFMPEG_PATH, env.CONTEXTREEL_FFMPEG_PATH],
    names: [ffmpegExe, "ffmpeg"],
    exeNames: [ffmpegExe, "ffmpeg"],
    extraCandidates: commonFfmpegDirs.map((dir) => path.join(dir, ffmpegExe)),
    env,
  });
  const ffprobePath = resolveExecutable({
    envValues: [env.HYPERFRAMES_FFPROBE_PATH, env.CONTEXTREEL_FFPROBE_PATH],
    names: [ffprobeExe, "ffprobe"],
    exeNames: [ffprobeExe, "ffprobe"],
    extraCandidates: commonFfmpegDirs.map((dir) => path.join(dir, ffprobeExe)),
    env,
  });
  const pythonPath = resolveExecutable({
    envValues: [env.CONTEXTREEL_PYTHON],
    names: isWin ? ["python.exe", "python", "python3.exe"] : ["python3", "python"],
    exeNames: isWin ? ["python.exe"] : ["python3"],
    env,
  });
  const powershellPath = isWin
    ? resolveExecutable({
        envValues: [env.CONTEXTREEL_POWERSHELL],
        names: ["powershell.exe", "powershell", "pwsh.exe", "pwsh"],
        exeNames: ["powershell.exe"],
        env,
      })
    : null;

  let hyperframesDir = null;
  let hyperframesCli = null;
  let hyperframesVersion = null;
  let gsapPath = null;
  try {
    const pkgFile = require.resolve("hyperframes/package.json");
    hyperframesDir = path.dirname(pkgFile);
    const pkg = readJson(pkgFile, {});
    hyperframesVersion = pkg.version || null;
    const binEntry = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.hyperframes;
    if (binEntry) hyperframesCli = path.join(hyperframesDir, binEntry);
    const vendorRoot = path.join(hyperframesDir, "dist", "vendor", "npm");
    if (fs.existsSync(vendorRoot)) {
      const gsapDirs = fs
        .readdirSync(vendorRoot)
        .filter((name) => name.startsWith("gsap@"))
        .sort()
        .reverse();
      for (const dir of gsapDirs) {
        const candidate = path.join(vendorRoot, dir, "dist", "gsap.min.js");
        if (isFile(candidate)) {
          gsapPath = candidate;
          break;
        }
      }
    }
  } catch {
    // HyperFrames missing: doctor reports it.
  }
  if (!gsapPath) {
    try {
      gsapPath = require.resolve("gsap/dist/gsap.min.js");
    } catch {
      // doctor reports it.
    }
  }

  return {
    ffmpegPath,
    ffprobePath,
    pythonPath,
    powershellPath,
    hyperframesDir,
    hyperframesCli,
    hyperframesVersion,
    gsapPath,
    chromePath: resolveChrome(env),
  };
}

export function resolveLlmConfig(env = process.env) {
  const scriptwriterMode = String(env.CONTEXTREEL_SCRIPTWRITER || "auto").toLowerCase();
  const baseUrlRaw =
    cleanPathValue(env.CONTEXTREEL_LLM_BASE_URL) ||
    (env.DEEPSEEK_API_KEY ? "https://api.deepseek.com/v1" : "") ||
    (env.OPENAI_API_KEY ? "https://api.openai.com/v1" : "");
  const apiKey =
    cleanPathValue(env.CONTEXTREEL_LLM_API_KEY) ||
    cleanPathValue(env.DEEPSEEK_API_KEY) ||
    cleanPathValue(env.OPENAI_API_KEY) ||
    "";
  let defaultModel = "";
  if (baseUrlRaw.includes("deepseek")) defaultModel = "deepseek-chat";
  else if (baseUrlRaw.includes("openai.com")) defaultModel = "gpt-4o-mini";
  const model = cleanPathValue(env.CONTEXTREEL_LLM_MODEL) || defaultModel;
  const baseUrl = baseUrlRaw.replace(/\/+$/, "");
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(baseUrl);
  const configured =
    scriptwriterMode !== "offline" && Boolean(baseUrl && model && (apiKey || isLocal));
  return {
    configured,
    scriptwriterMode,
    label: configured ? `LLM (${model})` : "Compositor local",
    baseUrl: configured ? baseUrl : null,
    model: configured ? model : null,
    apiKey: configured ? apiKey : "",
  };
}

/** A typo must not pick a different renderer without saying so. */
export function resolveRenderer(value) {
  const clean = cleanPathValue(value).toLowerCase() || "auto";
  if (!["auto", "hyperframes", "browser"].includes(clean)) throw new Error("El motor de render debe ser auto, hyperframes o browser (CONTEXTREEL_RENDERER o --renderer).");
  return clean;
}

export function createRuntime({ dataDir, env = {}, useDotEnv = true, tools } = {}) {
  const mergedEnv = { ...process.env };
  if (useDotEnv) loadEnvFile(path.join(ROOT_DIR, ".env"), mergedEnv);
  for (const [key, value] of Object.entries(env || {})) {
    if (value !== undefined) mergedEnv[key] = String(value);
  }
  const resolvedDataDir = path.resolve(
    dataDir || mergedEnv.CONTEXTREEL_DATA_DIR || path.join(ROOT_DIR, "data"),
  );
  const resolvedTools = tools || resolveTools(mergedEnv);
  const pkg = readJson(path.join(ROOT_DIR, "package.json"), {});
  return {
    rootDir: ROOT_DIR,
    env: mergedEnv,
    dataDir: resolvedDataDir,
    tools: resolvedTools,
    llm: resolveLlmConfig(mergedEnv),
    rendererPreference: resolveRenderer(mergedEnv.CONTEXTREEL_RENDERER),
    ttsPreference: String(mergedEnv.CONTEXTREEL_TTS || "auto").toLowerCase(),
    version: pkg.version || "0.0.0",
    _capabilities: null,
  };
}

const SECRET_ENV_KEYS = [
  "ELEVENLABS_API_KEY",
  "CONTEXTREEL_LLM_API_KEY",
  "OPENAI_API_KEY",
  "DEEPSEEK_API_KEY",
  "OPENROUTER_API_KEY",
];

// Any other credential in the user's shell is none of the subprocesses' business either.
const SECRET_ENV_PATTERN = /(KEY|KEY_ID|TOKEN|SECRET|PASS|PASSWORD|PASSWD|PASSPHRASE|PWD|CREDENTIALS?|AUTH|AUTH_SOCK)$/i;
const URL_WITH_PASSWORD = /[a-z][a-z0-9+.-]*:\/\/[^\s/@]*:[^\s/]+@/i;

function isSecretEnv(name, value) {
  if (/^(OLD)?PWD$/i.test(name)) return false;
  if (SECRET_ENV_KEYS.includes(name) || SECRET_ENV_PATTERN.test(name)) return true;
  // A proxy may need its password to download Chrome or the fonts.
  return !/_PROXY$/i.test(name) && URL_WITH_PASSWORD.test(String(value));
}

// HyperFrames sends usage telemetry and updates itself by default; ContextReel opts out unless
// the user sets these variables.
const QUIET_ENGINE_ENV = {
  HYPERFRAMES_NO_TELEMETRY: "1",
  DO_NOT_TRACK: "1",
  HYPERFRAMES_NO_UPDATE_CHECK: "1",
  HYPERFRAMES_NO_AUTO_INSTALL: "1",
};

export function redactUrlForDisplay(rawUrl) {
  if (!rawUrl) return "";
  try {
    const parsed = new URL(String(rawUrl));
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "(URL inválida)";
  }
}

export function safePublicCapabilities(caps) {
  return {
    engine: caps.engine,
    llm: {
      configured: caps.llm.configured,
      label: caps.llm.label,
      scriptwriterMode: caps.llm.scriptwriterMode,
      model: caps.llm.model,
    },
    tts: {
      preference: caps.tts.preference,
      selected: caps.tts.selected,
      selectionReason: caps.tts.selectionReason,
      ...(caps.tts.forcedUnavailable ? { forcedUnavailable: true } : {}),
      available: {
        elevenlabs: { available: caps.tts.available.elevenlabs.available },
        kokoro: { available: caps.tts.available.kokoro.available },
        sapi: { available: caps.tts.available.sapi.available },
        silent: { available: true },
      },
    },
    node: caps.node,
  };
}

export function childEnv(runtime, extra = {}) {
  const env = { ...QUIET_ENGINE_ENV, ...runtime.env };
  for (const key of Object.keys(env)) {
    if (isSecretEnv(key, env[key])) delete env[key];
  }
  Object.assign(env, extra);
  if (runtime.tools.ffmpegPath) env.HYPERFRAMES_FFMPEG_PATH = runtime.tools.ffmpegPath;
  if (runtime.tools.ffprobePath) env.HYPERFRAMES_FFPROBE_PATH = runtime.tools.ffprobePath;
  return env;
}

function probeKokoro(runtime) {
  const python = runtime.tools.pythonPath;
  if (!python) return false;
  try {
    const res = spawnSync(python, ["-c", "import kokoro_onnx, soundfile"], {
      env: childEnv(runtime),
      timeout: 10000,
      encoding: "utf8",
      windowsHide: true,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

export async function detectCapabilities(runtime, { refresh = false, probeTts = true } = {}) {
  if (runtime._capabilities && !refresh) return runtime._capabilities;
  const env = runtime.env;
  const tools = runtime.tools;
  const renderers = { hyperframes: Boolean(tools.hyperframesCli), browser: Boolean(tools.chromePath && tools.gsapPath) };
  const rendererPreference = runtime.rendererPreference || "auto";
  const renderer = rendererPreference !== "auto" ? rendererPreference : renderers.hyperframes || !renderers.browser ? "hyperframes" : "browser";
  const engine = {
    renderer,
    rendererPreference,
    renderers,
    hyperframes: Boolean(tools.hyperframesCli),
    hyperframesVersion: tools.hyperframesVersion,
    gsap: Boolean(tools.gsapPath),
    ffmpeg: tools.ffmpegPath,
    ffprobe: tools.ffprobePath,
    ready: Boolean(renderers[renderer] && tools.ffmpegPath && tools.ffprobePath),
  };

  const elevenlabsKey = cleanPathValue(env.ELEVENLABS_API_KEY);
  const elevenlabs = {
    available: Boolean(elevenlabsKey),
    voiceId: cleanPathValue(env.ELEVENLABS_VOICE_ID) || DEFAULT_ELEVENLABS_VOICE_ID,
    modelId: cleanPathValue(env.ELEVENLABS_MODEL_ID) || "eleven_multilingual_v2",
  };
  const kokoro = probeTts ? probeKokoro(runtime) : false;
  const sapi = { available: process.platform === "win32" && Boolean(tools.powershellPath) };
  const silent = { available: true };
  const available = { elevenlabs, kokoro: { available: kokoro }, sapi, silent };

  const preference = runtime.ttsPreference || "auto";
  const prefAvailable =
    preference !== "auto" &&
    Boolean(available[preference]) &&
    (preference === "silent" || Boolean(available[preference].available));
  let selected;
  let selectionReason;
  let forcedUnavailable = false;
  if (prefAvailable) {
    selected = preference;
    selectionReason = `Motor de voz forzado por CONTEXTREEL_TTS=${preference}.`;
  } else if (preference !== "auto" && preference !== "elevenlabs") {
    forcedUnavailable = true;
    selected = "silent";
    selectionReason = `CONTEXTREEL_TTS=${preference} no está disponible; se evita caer a proveedores externos de pago y se usará video sin locución (silent).`;
  } else if (elevenlabs.available) {
    selected = "elevenlabs";
    selectionReason = "ElevenLabs detectado (ELEVENLABS_API_KEY); se prioriza en modo audio-first.";
  } else if (kokoro) {
    selected = "kokoro";
    selectionReason = "Kokoro local disponible vía HyperFrames TTS; no requiere API key.";
  } else if (sapi.available) {
    selected = "sapi";
    selectionReason = "Voz del sistema Windows (SAPI) disponible como respaldo local.";
  } else {
    selected = "silent";
    selectionReason = "Sin motores de voz disponibles; se usará video sin locución.";
  }
  if (preference === "elevenlabs" && !prefAvailable) {
    selectionReason = `CONTEXTREEL_TTS=${preference} no está disponible; ${selectionReason}`;
  }

  const caps = {
    engine,
    tts: { preference, selected, selectionReason, ...(forcedUnavailable ? { forcedUnavailable: true } : {}), available },
    llm: runtime.llm,
    node: process.version,
  };
  runtime._capabilities = caps;
  return caps;
}

export function getTtsSettings(runtime) {
  const env = runtime.env;
  return {
    elevenlabsVoiceId:
      cleanPathValue(env.ELEVENLABS_VOICE_ID) || DEFAULT_ELEVENLABS_VOICE_ID,
    elevenlabsModelId:
      cleanPathValue(env.ELEVENLABS_MODEL_ID) || "eleven_multilingual_v2",
  };
}
