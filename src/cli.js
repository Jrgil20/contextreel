#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRuntime, detectCapabilities, redactUrlForDisplay, resolveRenderer, ROOT_DIR, safePublicCapabilities } from "./config.js";
import { CTA_OPTIONS, MOOD_OPTIONS, MOTION_OPTIONS, TYPE_OPTIONS, THEME_OPTIONS, DEMO_BRIEF, DEMO_BRIEF_DENSE, normalizeBrief, normalizeHexColor, FORMATS } from "./pipeline/brief.js";
import { PRESET_IDS, summarizePresetsFreshness } from "./pipeline/social-presets.js";
import { createVideo } from "./pipeline/index.js";
import { projectPaths, readStoredProject, listStoredProjects, SAFE_ID } from "./pipeline/store.js";
import { readSpend, spendFile, summarizeSpend } from "./pipeline/spend.js";
import { formatMotion, measureMotion } from "./pipeline/motion-check.js";
import { voiceFromFolder } from "./pipeline/tts.js";
import { formatReview, reviewScript } from "./pipeline/script-review.js";
import { RENDERER_LABELS } from "./pipeline/renderer.js";
import { runHyperframesDoctor, stripAnsi } from "./pipeline/hyperframes.js";

const FLAGS = new Set([
  "help",
  "version",
  "json",
  "demo",
  "dense",
  "open",
  "no-color",
  "extended-duration",
  "debug-safe-zones",
  "no-music",
  "listen",
]);

const VALUE_OPTIONS = new Set([
  "port",
  "host",
  "data-dir",
  "script",
  "preset",
  "title",
  "big-idea",
  "audience",
  "goal",
  "cta",
  "tone",
  "format",
  "style",
  "theme",
  "type",
  "motion",
  "mood",
  "cta-style",
  "voice",
  "language",
  "resolution",
  "adjustment",
  "duration",
  "points",
  "context-file",
  "context",
  "brand-name",
  "handle",
  "brand-bg",
  "brand-accent",
  "tts",
  "tts-speed",
  "voice-dir",
  "shot-dir",
  "media-dir",
  "renderer",
  "project-id",
]);

export function parseArgv(argv) {
  const out = { _: [], flags: {}, options: {} };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--") {
      for (let j = i + 1; j < argv.length; j += 1) out._.push(argv[j]);
      break;
    }
    if (token === "-h") {
      out.flags.help = true;
      continue;
    }
    if (token === "-v") {
      out.flags.version = true;
      continue;
    }
    if (!token.startsWith("--")) {
      out._.push(token);
      continue;
    }
    const eq = token.indexOf("=");
    const key = eq > 2 ? token.slice(2, eq) : token.slice(2);
    if (FLAGS.has(key)) {
      if (eq > 2) throw new Error(`La opción --${key} no acepta un valor.`);
      out.flags[key] = true;
      continue;
    }
    if (VALUE_OPTIONS.has(key)) {
      if (eq > 2) {
        out.options[key] = token.slice(eq + 1);
        continue;
      }
      const next = argv[i + 1];
      if (next === undefined) {
        throw new Error(`La opción --${key} requiere un valor.`);
      }
      out.options[key] = next;
      i += 1;
      continue;
    }
    throw new Error(`Opción desconocida: --${key}. Usa --help para ver las disponibles.`);
  }
  return out;
}

function readBriefJson(file) {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw new Error(`No existe el archivo: ${abs}`);
  try {
    return JSON.parse(fs.readFileSync(abs, "utf8"));
  } catch (error) {
    throw new Error(`El archivo ${abs} no es JSON válido: ${error.message}`);
  }
}

function applyBriefOverrides(brief, options) {
  const next = { ...brief };
  const map = {
    title: "title",
    "big-idea": "bigIdea",
    audience: "audience",
    goal: "goal",
    cta: "cta",
    tone: "tone",
    format: "format",
    preset: "preset",
    style: "style",
    theme: "theme",
    type: "videoType",
    motion: "motionProfile",
    mood: "mood",
    "cta-style": "ctaStyle",
    voice: "voice",
    language: "language",
    resolution: "resolution",
    adjustment: "adjustment",
  };
  for (const [flag, field] of Object.entries(map)) {
    if (options[flag] !== undefined && options[flag] !== true) next[field] = options[flag];
  }
  if (options["extended-duration"]) next.extendedDuration = true;
  if (options["debug-safe-zones"]) next.showSafeZones = true;
  if (options["no-music"]) next.music = false;
  if (options.duration !== undefined) {
    const value = Number(options.duration);
    if (!Number.isFinite(value)) throw new Error("--duration debe ser un número en segundos.");
    next.duration = value;
  }
  for (const flag of ["brand-bg", "brand-accent"]) {
    if (options[flag] !== undefined && !normalizeHexColor(options[flag])) {
      throw new Error(`--${flag} debe ser un color de 6 cifras hexadecimales, por ejemplo #112233.`);
    }
  }
  if (options.points !== undefined) {
    const raw = String(options.points);
    next.keyPoints = raw.includes("\n") ? raw.split(/\r?\n/) : raw.split(";;");
  }
  if (options["context-file"]) {
    next.context = fs.readFileSync(path.resolve(options["context-file"]), "utf8");
  } else if (options.context) {
    next.context = options.context;
  }
  if (
    options["brand-name"] !== undefined ||
    options.handle !== undefined ||
    options["brand-bg"] !== undefined ||
    options["brand-accent"] !== undefined
  ) {
    next.brand = {
      ...(brief.brand || {}),
      ...(options["brand-name"] !== undefined ? { name: options["brand-name"] } : {}),
      ...(options.handle !== undefined ? { handle: options.handle } : {}),
      ...(options["brand-bg"] !== undefined ? { background: options["brand-bg"] } : {}),
      ...(options["brand-accent"] !== undefined ? { accent: options["brand-accent"] } : {}),
      ...(options["brand-bg"] || options["brand-accent"] ? { useCustomColors: true } : {}),
    };
  }
  return next;
}

function setTtsOverride(runtime, value) {
  if (!value) return;
  const clean = String(value).toLowerCase();
  if (!["auto", "elevenlabs", "kokoro", "sapi", "silent"].includes(clean)) {
    throw new Error("--tts debe ser auto, elevenlabs, kokoro, sapi o silent.");
  }
  runtime.ttsPreference = clean;
  runtime.env.CONTEXTREEL_TTS = clean;
  runtime._capabilities = null;
}

function printHelp() {
  const text = `ContextReel ${createRuntime({ useDotEnv: true }).version} — creador de videos ligero, audio-first y con contexto

USO
  contextreel <comando> [opciones]

COMANDOS
  serve                       Abre el estudio local (UI web + API + SSE)
      --port <n>              Puerto (por defecto 4317 o CONTEXTREEL_PORT)
      --host <host>           Interfaz (por defecto 127.0.0.1)
      --open                  Abre el navegador al arrancar
      --data-dir <dir>        Carpeta de proyectos (por defecto ./data)
  create [brief.json]         Crea un video desde un brief JSON en un solo comando
      --demo                  Usa el brief de demostración incluido
      --dense                 Usa el brief de demostración con 5 puntos y 15 s
      --script <guion.json>   Usa un guion estructurado (video largo, explicativo o académico)
      --preset <id>           Preset social (${PRESET_IDS.join(" | ")})
      --extended-duration     Permite superar el límite estándar del preset (con aviso)
      --debug-safe-zones      Quema overlay de zonas seguras en el MP4 (solo debug)
      --title/--big-idea/--audience/--goal/--cta/--tone/--format/--style/--voice/
      --language/--resolution/--duration/--points/--context-file/--brand-name/--handle
      --tts <motor>           auto | elevenlabs | kokoro | sapi | silent
      --renderer <motor>      auto | hyperframes | browser (respaldo con Chrome y FFmpeg)
      --tts-speed <0.7-1.25>  Velocidad de la voz local Kokoro (1.0 por defecto)
      --media-dir <carpeta>   Grabaciones e imágenes de las escenas «demo» y «footage»
      --shot-dir <carpeta>    Plano continuo: tu plano.js dibuja todo el video (docs/PLANO-CONTINUO.md)
      --voice-dir <carpeta>   Usa tu propia voz: s1.wav, s2.wav… (un audio por escena; requiere --script)
      --listen                Mide cada palabra con Whisper y avisa si se oye otra (docs/HERRAMIENTAS.md)
      --type <tipo>           ${TYPE_OPTIONS.join(" | ")}
      --motion <perfil>       ${MOTION_OPTIONS.join(" | ")}
      --theme <id>            ${THEME_OPTIONS.join(" | ")}
      --mood <tono>           ${MOOD_OPTIONS.join(" | ")}
      --cta-style <cierre>    ${CTA_OPTIONS.join(" | ")}
      --no-music              Quita la música y los efectos de sonido
      --project-id <id>       Identificador explícito del proyecto
      --data-dir <dir>        Carpeta de proyectos
      --json                  Imprime solo el proyecto final como JSON (el progreso va a stderr)
  demo [--dense]              Atajo de create --demo
  revisar <brief.json> --script <guion.json> [--json]
                              Revisa el guion en un segundo, sin crear voz ni video
  ritmo <video.mp4> [--json]  Mide cuánto se mueve un MP4 y dónde se queda quieto
  doctor [--json]             Comprueba motor, FFmpeg, Chrome, voz, guion y presets
  projects                    Lista los videos creados en la carpeta de datos
  gastos [--json]             Peticiones, caracteres, tokens y costo por video y proveedor
  help                        Muestra esta ayuda

EJEMPLOS
  pnpm demo
  pnpm run create examples/brief-demo-es.json --preset x-feed-landscape
  pnpm run create --dense --tts kokoro
  pnpm start
`;
  console.log(text);
}

function printDoctor(runtime, result, rawBaseUrl = "") {
  const { tools, capabilities, presets } = result;
  const line = (label, value) => console.log(`${label.padEnd(22)} ${value}`);
  console.log(`ContextReel ${runtime.version}`);
  line("Node.js", process.version);
  line("HyperFrames", tools.hyperframesCli ? `${tools.hyperframesVersion} · ${tools.hyperframesCli}` : "NO ENCONTRADO (pnpm install)");
  line("Render", capabilities.engine.ready ? `${RENDERER_LABELS[capabilities.engine.renderer]} (${capabilities.engine.rendererPreference})` : "NO DISPONIBLE");
  line("  Respaldo", capabilities.engine.renderers.browser ? `navegador local · ${tools.chromePath}` : "no disponible (falta Chrome o GSAP; define CONTEXTREEL_CHROME_PATH)");
  line("GSAP local", tools.gsapPath || "NO ENCONTRADO");
  line("FFmpeg", tools.ffmpegPath || "NO ENCONTRADO — instala FFmpeg o define HYPERFRAMES_FFMPEG_PATH");
  line("FFprobe", tools.ffprobePath || "NO ENCONTRADO — define HYPERFRAMES_FFPROBE_PATH");
  line("Python", tools.pythonPath || "no encontrado");
  const safeBaseUrl = redactUrlForDisplay(rawBaseUrl);
  line("Guion", capabilities.llm.configured ? `${capabilities.llm.label}${safeBaseUrl ? ` · ${safeBaseUrl}` : ""}` : "Compositor local de contexto (sin API keys)");
  line("Voz seleccionada", `${capabilities.tts.selected} · ${capabilities.tts.selectionReason}`);
  line("  ElevenLabs", capabilities.tts.available.elevenlabs.available ? "disponible (API key detectada)" : "no configurada (opcional)");
  line("  Kokoro local", capabilities.tts.available.kokoro.available ? "disponible vía hyperframes tts" : "no disponible (pip install kokoro-onnx soundfile)");
  line("  Windows SAPI", capabilities.tts.available.sapi.available ? "disponible como respaldo" : "no disponible");
  if (presets) {
    const statusText = presets.allCurrent
      ? `${presets.currentCount}/${presets.total} vigentes (trimestre ${presets.currentQuarter})`
      : `${presets.currentCount}/${presets.total} vigentes · ${presets.staleCount} pendiente(s) de revisión trimestral (${presets.staleIds.join(", ")})`;
    line("Presets sociales", statusText);
  }
  line("Datos", runtime.dataDir);
  if (result.hyperframesDoctor) {
    console.log("\n--- hyperframes doctor ---");
    console.log(stripAnsi(result.hyperframesDoctor.stdout || result.hyperframesDoctor.stderr).trim());
  }
}

async function main() {
  const argv = parseArgv(process.argv.slice(2));
  const command = argv._[0] || "help";
  if (argv.flags.help || command === "help") {
    printHelp();
    return;
  }
  const baseRuntime = createRuntime({ dataDir: argv.options["data-dir"] });
  if (argv.flags.version) {
    console.log(baseRuntime.version);
    return;
  }

  if (command === "serve") {
    const { startServer } = await import("./server.js");
    await startServer({
      runtime: createRuntime({ dataDir: argv.options["data-dir"] }),
      port: argv.options.port ? Number(argv.options.port) : undefined,
      host: argv.options.host,
      open: Boolean(argv.flags.open),
    });
    return;
  }

  if (command === "doctor") {
    const caps = await detectCapabilities(baseRuntime, { refresh: true });
    const presets = summarizePresetsFreshness();
    const hfDoctor = baseRuntime.tools.hyperframesCli
      ? await runHyperframesDoctor(baseRuntime).catch((error) => ({ code: 1, stdout: "", stderr: String(error.message || error), elapsedMs: 0 }))
      : null;
    const result = {
      version: baseRuntime.version,
      node: process.version,
      dataDir: baseRuntime.dataDir,
      tools: baseRuntime.tools,
      capabilities: safePublicCapabilities(caps),
      presets,
      hyperframesDoctor: hfDoctor,
      ok: Boolean(caps.engine.ready),
    };
    if (argv.flags.json) console.log(JSON.stringify(result, null, 2));
    else printDoctor(baseRuntime, result, caps.llm.baseUrl);
    if (!caps.engine.ready) process.exitCode = 1;
    return;
  }

  if (command === "revisar") {
    if (!argv._[1] || !argv.options.script) throw new Error("Indica los dos archivos: contextreel revisar brief.json --script guion.json");
    const review = reviewScript(readBriefJson(argv._[1]), readBriefJson(argv.options.script), { shot: Boolean(argv.options["shot-dir"]) });
    console.log(argv.flags.json ? JSON.stringify(review, null, 2) : formatReview(review));
    if (!review.ok) process.exitCode = 1;
    return;
  }

  if (command === "ritmo") {
    if (!argv._[1]) throw new Error("Indica el video: contextreel ritmo video.mp4");
    const file = path.resolve(argv._[1]);
    if (!fs.existsSync(file)) throw new Error(`No existe el archivo: ${file}`);
    const motion = await measureMotion(baseRuntime, file);
    console.log(argv.flags.json ? JSON.stringify(motion, null, 2) : formatMotion(motion));
    return;
  }

  if (command === "projects") {
    const projects = listStoredProjects(baseRuntime);
    if (argv.flags.json) {
      console.log(JSON.stringify(projects.map((p) => ({
        id: p.id, status: p.status, title: p.brief?.title, createdAt: p.createdAt,
        duration: p.timeline?.totalDuration, video: p.outputs?.videoUrl,
      })), null, 2));
      return;
    }
    if (!projects.length) {
      console.log("Todavía no hay videos. Ejecuta `pnpm demo` o `pnpm start`.");
      return;
    }
    for (const project of projects) {
      const paths = projectPaths(baseRuntime, project.id);
      const title = project.brief?.title || "(sin título)";
      console.log(`${project.id}  ${project.status.padEnd(9)}  ${title}`);
      if (project.status === "completed") {
        console.log(`   video: ${path.join(paths.outputDir, "video.mp4")}`);
        console.log(`   duración: ${project.timeline?.totalDuration}s · iteraciones: ${project.iterations?.length ?? 0} · cambios: ${project.summary?.changes ?? 0}`);
      } else if (project.error) {
        console.log(`   error: ${project.error}`);
      }
    }
    return;
  }

  if (command === "gastos") {
    const rows = summarizeSpend(readSpend(baseRuntime));
    if (argv.flags.json) {
      console.log(JSON.stringify(rows, null, 2));
      return;
    }
    if (!rows.length) {
      console.log("Todavía no hay gastos registrados.");
      return;
    }
    for (const row of rows) {
      const units = row.kind === "voz" ? `${row.chars} caracteres` : `${row.inputTokens} tokens de entrada, ${row.outputTokens} de salida`;
      const cost = row.unpriced > row.failed ? "costo sin calcular (faltan los precios en .env)" : `US$ ${row.usd.toFixed(4)}`;
      console.log(`${row.project}  ${row.kind.padEnd(5)}  ${row.provider}${row.model ? ` (${row.model})` : ""}: ${row.requests} petición(es)${row.failed ? `, ${row.failed} rechazada(s)` : ""} · ${units} · ${cost}`);
    }
    console.log(`Detalle: ${spendFile(baseRuntime)}`);
    return;
  }

  if (command === "create" || command === "demo") {
    const jsonMode = Boolean(argv.flags.json);
    const log = (message) => {
      if (jsonMode) process.stderr.write(`${message}\n`);
      else console.log(message);
    };
    setTtsOverride(baseRuntime, argv.options.tts);
    if (argv.options.renderer !== undefined) {
      baseRuntime.rendererPreference = resolveRenderer(argv.options.renderer);
      baseRuntime._capabilities = null;
    }
    let rawBrief;
    const overrides = { ...argv.options, ...argv.flags };
    if (command === "demo" || argv.flags.demo || argv.flags.dense) {
      rawBrief = argv.flags.dense ? DEMO_BRIEF_DENSE : DEMO_BRIEF;
      rawBrief = applyBriefOverrides(rawBrief, overrides);
    } else if (argv._[1]) {
      rawBrief = applyBriefOverrides(readBriefJson(argv._[1]), overrides);
    } else {
      throw new Error("Indica un brief.json, o usa `--demo` / `--dense`. Ejemplo: pnpm run create examples/brief-demo-es.json");
    }
    // Validate CLI options early for clearer errors.
    for (const [field, allowed] of [["videoType", TYPE_OPTIONS], ["motionProfile", MOTION_OPTIONS], ["theme", THEME_OPTIONS], ["mood", MOOD_OPTIONS], ["ctaStyle", CTA_OPTIONS]]) {
      const value = (rawBrief.brief || rawBrief)[field];
      if (value !== undefined && !allowed.includes(value)) throw new Error(`«${value}» no es un valor de "${field}". Usa uno de: ${allowed.join(", ")}.`);
    }
    normalizeBrief(rawBrief);
    if (argv.options["tts-speed"] !== undefined) {
      const speed = Number(argv.options["tts-speed"]);
      if (!Number.isFinite(speed) || speed < 0.7 || speed > 1.25) {
        throw new Error("--tts-speed debe ser un número entre 0.7 y 1.25.");
      }
      baseRuntime.env.CONTEXTREEL_TTS_SPEED = String(speed);
    }
    const script = argv.options.script
      ? readBriefJson(argv.options.script)
      : undefined;
    const voiceDir = argv.options["voice-dir"];
    if (voiceDir && !script) throw new Error("--voice-dir necesita --script: cada audio corresponde a una escena del guion.");
    const shotDir = argv.options["shot-dir"] ? path.resolve(argv.options["shot-dir"]) : undefined;
    if (shotDir && !script) throw new Error("--shot-dir necesita --script: el plano se dibuja sobre un guion concreto.");
    const project = await createVideo(baseRuntime, rawBrief, {
      shotDir,
      listen: Boolean(argv.flags.listen),
      // Recordings cannot be shortened, so the script has to fit as it is.
      ...(voiceDir ? { synthesizePlanImpl: voiceFromFolder(path.resolve(voiceDir)), maxPlanPasses: 1, maxVoicePasses: 1 } : {}),
      mediaDir: argv.options["media-dir"] ? path.resolve(argv.options["media-dir"]) : undefined,
      projectId: argv.options["project-id"] || undefined,
      script,
      scriptSource: argv.options.script ? path.basename(path.resolve(argv.options.script)) : undefined,
      onEvent: (event) => {
        if (event.type === "progress") {
          log(`[${String(event.progress).padStart(3, " ")}%] ${event.message}`);
        } else if (event.type === "iteration") {
          const it = event.iteration;
          const fixes = (it.changes || []).length;
          log(`   · Pasada ${it.n} [${it.stage}] ${it.passed ? "OK" : "con hallazgos"}${fixes ? ` · ${fixes} corrección(es) automática(s)` : ""}`);
        } else if (event.type === "info") {
          log(`   · ${event.message}`);
        } else if (event.type === "warning") {
          log(`   ! ${event.message}`);
        } else if (event.type === "error") {
          log(`   x ${event.message}`);
        }
      },
    });
    if (jsonMode) {
      console.log(JSON.stringify(project, null, 2));
    } else {
      const paths = projectPaths(baseRuntime, project.id);
      console.log("");
      console.log("Video listo.");
      console.log(`  Proyecto:    ${project.id}`);
      console.log(`  Archivo:     ${paths.videoFile}`);
      console.log(`  Portada:     ${project.outputs.poster ? paths.posterFile : "(no disponible)"}`);
      console.log(`  Guion:       ${paths.scriptFile}`);
      console.log(`  Duración:    ${project.timeline.totalDuration} s (objetivo ${project.brief.duration} s)`);
      console.log(`  Resolución:  ${project.video.width}x${project.video.height} · ${Math.round(project.video.sizeBytes / 1024)} KB`);
      if (project.shot) console.log("  Imagen:      plano continuo (plano.js)");
      if (project.motion) console.log(`  Movimiento:  casi quieta el ${project.motion.still} % del tiempo · pausa más larga ${project.motion.longestStill.toFixed(1)} s`);
      if (project.look) console.log(`  Tipo:        ${project.look.videoType} · movimiento ${project.look.motionProfile}`);
      if (project.look) console.log(`  Estilo:      ${project.look.theme} · ${project.look.sceneTypes.join(", ")}`);
      console.log(`  Voz:         ${project.voice.voiceLabel}`);
      console.log(`  Guion por:   ${project.writer.label}`);
      for (const item of project.fallbacks) console.log(`  Respaldo:    ${item.part}: ${item.from} → ${item.to} (${item.reason})`);
      console.log(`  Pasadas QA:  ${project.iterations.length} · correcciones automáticas: ${project.summary.changes}`);
      for (const entry of project.iterations) {
        for (const change of entry.changes || []) console.log(`    - [${entry.stage}] ${change.detail}`);
      }
    }
    return;
  }

  throw new Error(`Comando desconocido: ${command}. Usa \`contextreel help\`.`);
}

const isDirectRun =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((error) => {
    console.error(`Error: ${error.message || error}`);
    if (process.env.CONTEXTREEL_DEBUG) console.error(error.stack);
    process.exitCode = 1;
  });
}
