import fs from "node:fs";
import path from "node:path";
import { detectCapabilities } from "../config.js";
import { FORMATS, formatToSpec, normalizeBrief } from "./brief.js";
import { checkPresetFreshness, resolvePreset } from "./social-presets.js";
import { buildOfflinePlan, writePlan } from "./scriptwriter.js";
import {
  computePalette,
  estimatePlanDuration,
  estimateSpeechSeconds,
  evaluatePlan,
  evaluateTiming,
  maxPlanDuration,
  normalizeCheckReport,
  planVisualRepairs,
  revisePlan,
  round2,
  usesThemes,
} from "./quality.js";
import { recordSpend, summarizeSpend } from "./spend.js";
import { synthesizePlan } from "./tts.js";
import { buildTimeline, extractPoster, verifyRenderedVideo, outputDimensions, requireFfmpeg } from "./audio.js";
import { writeComposition } from "./composition.js";
import { assignScenes, chooseLook, lookRecord } from "./visual/art-director.js";
import { listenVoices } from "./visual/listen.js";
import { loadVoices, RUNTIME_CODE, writeThemed } from "./visual/compose.js";
import { historyFile, readHistory, recordRender } from "./visual/render-history.js";
import { shotFiles, undress, writeShot } from "./visual/shot.js";
import { withThemeControls } from "./visual/theme-coherence.js";
import { withMotion } from "./visual/motion-profiles.js";
import { resolveTheme } from "./themes/index.js";
import { measureMotion, motionIssues } from "./motion-check.js";
import { checkVideo, renderVideo, RENDERER_LABELS, requireRenderer } from "./renderer.js";
import { createJobBudget } from "./job.js";
import {
  newProjectId,
  projectPaths,
  writeJsonFile,
} from "./store.js";

function cleanError(error) {
  return String(error?.message || error || "Error desconocido");
}

/** Every part that did not use its first option, so a finished video never hides a lower quality. */
export function listFallbacks({ runtime, plan, voice, check, render }) {
  const expected = (runtime.rendererPreference || "auto") === "browser" ? "browser" : "hyperframes";
  return [
    plan.meta?.fallbackFromLlmError && { part: "guion", from: runtime.llm.label, to: "Compositor local", reason: plan.meta.fallbackFromLlmError },
    voice && { part: "voz", from: voice.from, to: voice.toLabel, reason: voice.reason },
    check.renderer === "browser" && { part: "control de calidad", from: "HyperFrames", to: "control básico", reason: check.fallbackReason },
    render.renderer !== expected && { part: "render", from: RENDERER_LABELS[expected], to: RENDERER_LABELS[render.renderer], reason: render.fallbackReason },
  ].filter(Boolean);
}

function requireAccepted(evaluation, stage) {
  const issue = evaluation?.issues.find((item) => item.severity === "error");
  if (!evaluation || issue) {
    const detail = issue?.code === "DURATION_OVER_TARGET"
      ? `duración de ${issue.data.estimated} s, límite de ${issue.data.allowed} s. Acorta el guion o aumenta la duración objetivo.`
      : issue?.message || "no se ejecutó la revisión.";
    throw new Error(`Control de calidad de ${stage} no aprobado: ${detail}`);
  }
}

function syncTimelineVisuals(timeline, plan) {
  timeline.scenes.forEach((timelineScene, index) => {
    const planScene = plan.scenes[index];
    if (!planScene) return;
    timelineScene.headline = planScene.headline;
    timelineScene.body = planScene.body;
    timelineScene.kicker = planScene.kicker;
  });
}

function sceneSummary(timeline) {
  return timeline.scenes.map((scene) => ({
    id: scene.id,
    number: scene.number,
    role: scene.role,
    kicker: scene.kicker,
    headline: scene.headline.replaceAll("*", ""),
    body: scene.body,
    voice: scene.voice,
    caption: scene.caption,
    start: scene.start,
    end: scene.end,
    duration: scene.duration,
    audioDuration: scene.audioDuration,
    hasAudio: scene.hasAudio,
    ...(scene.visual ? { visual: scene.visual } : {}),
  }));
}

/**
 * Full lightweight pipeline: context -> script -> voice -> audio-first timeline -> HyperFrames
 * composition -> automatic check/repair loop -> MP4 -> ffprobe verification.
 */
export async function createVideo(baseRuntime, briefInput, options = {}) {
  const {
    onEvent = () => {},
    fetchImpl = fetch,
    synthesizePlanImpl = synthesizePlan,
    mediaDir,
    shotDir = null,
    listen = false,
    projectId = newProjectId(),
    script = null,
    scriptSource = "script",
    maxPlanPasses = 3,
    maxVoicePasses = 2,
    maxVisualPasses = 3,
    overwrite = true,
    budget = createJobBudget(baseRuntime, options.signal),
  } = options;
  // Every request of this job is written down with its project, also when the video fails later.
  const spent = [];
  const runtime = { ...baseRuntime, onSpend: (entry) => spent.push(recordSpend(baseRuntime, { ...entry, project: projectId })) };
  const createdAt = new Date().toISOString();
  const startedAt = Date.now();
  const brief = normalizeBrief(briefInput?.brief && typeof briefInput.brief === "object" ? briefInput.brief : briefInput);
  const preset = resolvePreset(brief.preset);
  const format = formatToSpec(brief.format, brief.preset);
  const paths = projectPaths(runtime, projectId);
  if (shotDir) {
    // Before deleting or paying for anything.
    shotFiles(shotDir);
    if (!usesThemes(brief)) throw new Error("El plano continuo usa la paleta y el ritmo de los temas: quita theme «classic» o baja de 180 s.");
  }
  if (fs.existsSync(paths.dir)) {
    if (overwrite) fs.rmSync(paths.dir, { recursive: true, force: true });
    else throw new Error(`El proyecto ${projectId} ya existe.`);
  }
  fs.mkdirSync(paths.dir, { recursive: true });
  fs.mkdirSync(paths.reportsDir, { recursive: true });
  fs.mkdirSync(paths.outputDir, { recursive: true });
  fs.mkdirSync(paths.compositionDir, { recursive: true });
  writeJsonFile(paths.briefFile, brief);
  // If the process dies midway, the next server start finds this record and marks it as failed.
  writeJsonFile(paths.projectFile, { id: projectId, status: "running", pid: process.pid, createdAt, brief, iterations: [], outputs: {} });

  const iterations = [];
  const events = [];
  let stage = "contexto";
  let currentPlan = null;
  let currentTimeline = null;
  let currentPalette = null;

  const emit = (type, payload = {}) => {
    const event = { type, projectId, at: new Date().toISOString(), ...payload };
    events.push(event);
    try {
      fs.appendFileSync(paths.eventsFile, JSON.stringify(event) + "\n", "utf8");
    } catch {
      // Event logging must never break video creation.
    }
    try {
      onEvent(event);
    } catch {
      // UI listener errors are not fatal.
    }
    return event;
  };
  const progress = (nextStage, value, message, extra = {}) => {
    stage = nextStage;
    emit("progress", { stage: nextStage, progress: value, message, ...extra });
  };
  const recordIteration = (entry) => {
    iterations.push(entry);
    writeJsonFile(paths.iterationsFile, iterations);
    emit("iteration", { iteration: entry });
  };

  try {
    budget.check();
    progress("contexto", 4, "Contexto recibido. Preparando guion, voz y composición…", {
      format: format.id,
      durationTarget: brief.duration,
      resolution: brief.resolution,
    });
    requireFfmpeg(runtime);
    requireRenderer(runtime);
    const caps = await detectCapabilities(runtime);
    budget.check();
    const preference = runtime.ttsPreference || "auto";
    if (caps.tts.forcedUnavailable || (preference !== "auto" && caps.tts.selected !== preference)) {
      throw new Error(`El motor de voz forzado (${preference}) no está disponible. Revisa CONTEXTREEL_TTS y sus requisitos.`);
    }
    emit("info", {
      message: `Motor: ${RENDERER_LABELS[caps.engine.renderer]} + FFmpeg. Guion: ${runtime.llm.label}. Voz: ${caps.tts.selectionReason}`,
    });

    // ------------------------------------------------------------------
    // 1. Script draft (LLM if configured, otherwise local context composer)
    // ------------------------------------------------------------------
    progress("guion", 10, `Redactando guion con contexto (${runtime.llm.label})…`);
    let plan = await writePlan(brief, runtime, {
      fetchImpl,
      signal: budget.signal,
      useLlm: options.useLlm !== false,
      script,
      scriptSource,
      onEvent: (ev) => emit(ev.type || "info", { message: ev.message || String(ev) }),
    });
    // The look is chosen before measuring anything: each archetype needs its own reading time.
    const themed = usesThemes(brief);
    const look = themed ? chooseLook({ brief, plan, history: readHistory(runtime) }) : null;
    let artChanges = [];
    const dress = (value) => {
      if (!themed) return value;
      if (shotDir) return undress(value);
      const dressed = assignScenes(value, look, brief);
      artChanges = dressed.changes;
      return dressed.plan;
    };
    plan = dress(plan);
    if (shotDir) emit("info", { message: `Plano continuo: la imagen sale de plano.js. Paleta del tema ${look.theme}.` });
    else if (themed) {
      emit("info", { message: `Dirección de arte: ${look.videoType} (${look.typeForced ? "elegido en el brief" : "según el texto"}), movimiento ${look.motionProfile}, tema ${look.theme} (${look.automatic ? `automático, tono ${look.mood}` : "elegido en el brief"}), apertura ${look.hookType}, cierre ${look.ctaType}, subtítulos ${look.subtitleStyle}.` });
      for (const message of look.notes) emit("warning", { message });
    }
    const draftPlan = structuredClone(plan);
    const initialPalette = themed ? resolveTheme(look.theme, { brief }) : computePalette(brief);
    const paletteChanges = initialPalette.adjustments.map((adjustment) => ({
      code: "PALETTE_ADJUSTED",
      action: "accessible_palette",
      target: "palette",
      detail: adjustment.detail,
    }));

    // ------------------------------------------------------------------
    // 2. Stage A: plan pass + deterministic auto-revision loop
    // ------------------------------------------------------------------
    let evaluation = null;
    for (let attempt = 0; attempt < maxPlanPasses; attempt += 1) {
      budget.check();
      progress(
        "guion",
        13 + attempt * 2,
        attempt === 0
          ? "Revisando longitudes, legibilidad y duración estimada del guion…"
          : `Verificando correcciones de guion (pasada ${attempt + 1}/${maxPlanPasses})…`,
      );
      evaluation = evaluatePlan(plan, brief, format, { preset });
      const canRetry = attempt < maxPlanPasses - 1;
      let nextPlan = plan;
      let repairChanges = [];
      let didRepair = false;
      if (!evaluation.passed && canRetry) {
        const revision = revisePlan(plan, brief, evaluation.issues, format);
        if (revision.changed) {
          nextPlan = revision.plan;
          repairChanges = revision.changes;
          didRepair = true;
        }
      }
      const changes = [...(attempt === 0 ? [...paletteChanges, ...artChanges] : []), ...repairChanges];
      const entry = {
        n: iterations.length + 1,
        stage: "guion",
        stageLabel: "Guion y duración estimada",
        passed: evaluation.passed,
        accepted: evaluation.passed,
        issues: evaluation.issues,
        changes,
        metrics: evaluation.metrics,
        at: new Date().toISOString(),
      };
      recordIteration(entry);
      if (evaluation.passed) break;
      if (!didRepair) break;
      plan = dress(nextPlan);
    }

    requireAccepted(evaluation, "guion");

    // ------------------------------------------------------------------
    // 3. Stage B: audio-first voice synthesis + actual timing pass
    // ------------------------------------------------------------------
    let audioResult = null;
    let timeline = null;
    let timingEval = null;
    let voiceCaps = caps;
    for (let attempt = 0; attempt < maxVoicePasses; attempt += 1) {
      budget.check();
      progress(
        "voz",
        28,
        attempt === 0
          ? `Generando locución (${caps.tts.selected === "silent" ? "sin voz" : caps.tts.selected}) y midiendo su duración real…`
          : `Regenerando locución tras ajustar el guion (pasada ${attempt + 1}/${maxVoicePasses})…`,
      );
      audioResult = await synthesizePlanImpl(runtime, plan, brief, paths.compositionDir, {
        onEvent: (ev) => {
          if (ev.type === "info") emit("info", { message: ev.message });
          else if (ev.type === "warning") emit("warning", { message: ev.message });
        },
        fetchImpl,
        caps: voiceCaps,
        budget,
      });
      if (audioResult.fallback) {
        voiceCaps = { ...caps, tts: { ...caps.tts, selected: audioResult.provider } };
      }
      timeline = buildTimeline(plan, audioResult, brief, format);
      timingEval = evaluateTiming(timeline, brief, format);
      const canRetry = attempt < maxVoicePasses - 1;
      let nextPlan = plan;
      let repairChanges = [];
      let didRepair = false;
      if (!timingEval.passed && canRetry) {
        // Shorten for the measured pace: a second pass that is still too long only wastes quota.
        const spoken = timeline.scenes.reduce((sum, scene) => sum + scene.audioDuration, 0);
        const estimated = plan.scenes.reduce(
          (sum, scene) => sum + estimateSpeechSeconds(scene.voice, brief.language),
          0,
        );
        const speechScale = spoken > 0 && estimated > 0 ? spoken / estimated : 1;
        const currentEstimate = estimatePlanDuration(plan, { language: brief.language, speechScale });
        const durationLimit = Math.min(maxPlanDuration(brief, format) - 0.5, currentEstimate - 0.6);
        const revision = revisePlan(plan, brief, timingEval.issues, format, {
          durationLimit,
          speechScale,
          forceDuration: true,
        });
        // Do not pay for another synthesis that is already known to be too long.
        const shortened = dress(revision.plan);
        const projected = estimatePlanDuration(shortened, { language: brief.language, speechScale });
        if (revision.changed && projected <= maxPlanDuration(brief, format)) {
          nextPlan = shortened;
          repairChanges = revision.changes;
          didRepair = true;
        }
      }
      const entry = {
        n: iterations.length + 1,
        stage: "voz",
        stageLabel: "Voz, duración real y subtítulos",
        passed: timingEval.passed,
        accepted: timingEval.passed,
        issues: timingEval.issues,
        changes: repairChanges,
        metrics: {
          ...timingEval.metrics,
          provider: audioResult.provider,
          providerLabel: audioResult.providerLabel,
          voice: audioResult.voice,
          voiceLabel: audioResult.voiceLabel,
          hasAudio: audioResult.hasAudio,
          audioWarnings: audioResult.warnings || [],
          audioFallback: audioResult.fallback || null,
        },
        at: new Date().toISOString(),
      };
      recordIteration(entry);
      if (timingEval.passed || !didRepair) break;
      plan = nextPlan;
    }

    requireAccepted(timingEval, "voz y duración real");

    // ------------------------------------------------------------------
    // 4. Stage C: composition + HyperFrames check + visual auto-repair loop
    // ------------------------------------------------------------------
    let state = { density: 0, forceHighContrast: false, trimPass: 0 };
    let visualEval = null;
    let latestCheck = null;
    let palette = initialPalette;
    let theme = null;
    const voices = themed ? await loadVoices(runtime, timeline, budget.limit(60000)) : {};
    let hasAudioTrack = timeline.hasAudio;
    const warned = new Set();
    const onWarning = (message) => {
      if (!warned.has(message)) emit("warning", { message });
      warned.add(message);
    };
    if (listen && !Object.keys(voices).length) onWarning("--listen no se aplicó: hace falta voz y un video con tema o plano continuo.");
    else if (listen) {
      emit("info", { message: "Escuchando la voz para medir cada palabra…" });
      const measured = await listenVoices(runtime, timeline, voices, { language: brief.language === "en" ? "en" : "es", onWarning, budget });
      if (measured) emit("info", { message: `Palabras medidas en ${measured} de ${timeline.scenes.length} escenas.` });
    }
    // Only its author can correct a drawing made by hand.
    const visualPasses = shotDir ? 1 : maxVisualPasses;
    for (let attempt = 0; attempt < visualPasses; attempt += 1) {
      budget.check();
      progress(
        "composicion",
        45 + attempt * 5,
        attempt === 0
          ? "Montando escenas sincronizadas con la voz…"
          : `Aplicando correcciones y re-verificando la composición (pasada ${attempt + 1}/${visualPasses})…`,
      );
      if (themed) theme = withMotion(resolveTheme(look.theme, { brief, highContrast: state.forceHighContrast }), look.motionProfile);
      else palette = computePalette(brief, { highContrast: state.forceHighContrast });
      syncTimelineVisuals(timeline, plan);
      const parts = { brief, plan, timeline, palette, format, preset, state, projectId };
      let written = null;
      if (shotDir) {
        hasAudioTrack = (await writeShot(runtime, paths.compositionDir, { brief, timeline, theme, format, projectId, voices, shotDir, sound: script?.sound }, budget.limit(120000))).hasMix;
      } else if (themed) {
        written = await writeThemed(runtime, paths.compositionDir, { brief, timeline, theme, subtitleStyle: look.subtitleStyle, videoType: look.videoType, format, preset, projectId, voices, mediaDir }, budget.limit(120000));
        hasAudioTrack = written.hasMix;
      } else writeComposition(runtime, paths.compositionDir, parts);
      progress(
        "composicion",
        48 + attempt * 5,
        `Ejecutando control de calidad${themed && !shotDir ? " (composición, variedad, coherencia del tema y subtítulos)" : ""} · pasada ${attempt + 1}…`,
      );
      latestCheck = await checkVideo(runtime, paths.compositionDir, budget.limit(240000), { onWarning });
      budget.check();
      if (written) latestCheck.report = withThemeControls(latestCheck.report, { theme, board: written.board, css: written.css, code: `${written.code}\n${RUNTIME_CODE}` });
      writeJsonFile(path.join(paths.reportsDir, `check-${attempt + 1}.json`), latestCheck.report);
      visualEval = normalizeCheckReport(latestCheck.report, preset);
      const canRetry = attempt < visualPasses - 1;
      let repair = { state, plan, timeline, changes: [] };
      if (visualEval.totalFindings > 0 && canRetry) {
        repair = planVisualRepairs(visualEval, state, { plan, timeline, brief, format });
      }
      const entry = {
        n: iterations.length + 1,
        stage: "composicion",
        stageLabel: "Composición y control de calidad",
        passed: visualEval.totalFindings === 0,
        accepted: visualEval.accepted,
        issues: visualEval.findings,
        changes: repair.changes,
        metrics: {
          errors: visualEval.errors,
          warnings: visualEval.warnings,
          infos: visualEval.infos,
          totalFindings: visualEval.totalFindings,
          sections: visualEval.sections,
          checkMs: latestCheck.elapsedMs,
          checker: latestCheck.renderer,
          attempt: attempt + 1,
        },
        at: new Date().toISOString(),
      };
      recordIteration(entry);
      if (entry.passed) break;
      if (!repair.changes.length) break;
      state = repair.state;
      plan = repair.plan;
      timeline = repair.timeline;
    }
    if (!visualEval?.accepted) {
      const failure = visualEval
        ? `${visualEval.errors} error(es) y ${visualEval.warnings} aviso(s) en el control de calidad tras ${visualPasses} pasada(s)${shotDir ? `: ${visualEval.findings[0]?.message || "sin detalle"}` : ""}.`
        : "el check no se ejecutó.";
      throw new Error(`Control de calidad de composición falló: ${failure}`);
    }

    // Persist the final script + timing that generated the rendered composition.
    writeJsonFile(paths.scriptFile, {
      ...plan,
      timing: {
        totalDuration: timeline.totalDuration,
        hasAudio: timeline.hasAudio,
        provider: timeline.provider,
        voice: timeline.voice,
        scenes: timeline.scenes.map((scene) => ({
          id: scene.id,
          start: scene.start,
          duration: scene.duration,
          audioDuration: scene.audioDuration,
        })),
      },
    });

    currentPlan = plan;
    currentTimeline = timeline;
    currentPalette = palette;

    // ------------------------------------------------------------------
    // 5. Render + verification
    // ------------------------------------------------------------------
    progress(
      "render",
      70,
      `Renderizando MP4 ${brief.resolution === "1080p" ? "Full HD 1080p" : "ligero 720p"} (${timeline.totalDuration.toFixed(1)} s, ${timeline.scenes.length} escenas)…`,
    );
    const renderResult = await renderVideo(runtime, paths.compositionDir, paths.videoFile, {
      ...budget.limit(900000),
      format,
      resolution: brief.resolution,
      fps: timeline.fps,
      quality: "looks",
    }, { onWarning });
    emit("info", {
      message: `Render completado en ${(renderResult.elapsedMs / 1000).toFixed(1)} s con ${RENDERER_LABELS[renderResult.renderer]}. Verificando archivo con ffprobe…`,
    });
    progress("verificacion", 90, "Verificando códecs, resolución, duración y audio del MP4…");
    const verification = await verifyRenderedVideo(runtime, paths.videoFile, {
      ...budget.limit(30000),
      format,
      resolution: brief.resolution,
      expectedDuration: timeline.totalDuration,
      hasAudio: hasAudioTrack,
    });
    if (!verification.ok) {
      throw new Error(`El MP4 renderizado no superó la verificación: ${verification.problems.join("; ")}`);
    }
    let motion = null;
    try {
      motion = await measureMotion(runtime, paths.videoFile, { ...budget.limit(120000), scenes: timeline.scenes });
      const issues = motionIssues(motion);
      recordIteration({
        n: iterations.length + 1, stage: "movimiento", stageLabel: "Movimiento del video terminado", passed: issues.length === 0, accepted: true,
        issues, changes: [], metrics: { movement: motion.movement, still: motion.still, longestStill: motion.longestStill }, at: new Date().toISOString(),
      });
      for (const issue of issues) emit("warning", { message: issue.message });
    } catch (error) {
      budget.check();
      emit("warning", { message: cleanError(error) });
    }
    const posterAt = Math.min(1.1, Math.max(0.25, timeline.totalDuration * 0.25));
    const posterOk = await extractPoster(runtime, paths.videoFile, paths.posterFile, posterAt, budget.limit(60000));
    budget.check();
    emit("info", {
      message: `MP4 verificado: ${verification.width}x${verification.height}, ${verification.duration.toFixed(2)} s, ${Math.round(verification.sizeBytes / 1024)} KB${posterOk ? ", portada extraída" : ""}.`,
    });

    const summarizeChanges = (list) => list.flatMap((entry) => entry.changes || []);
    const allChanges = summarizeChanges(iterations);
    const finalIterations = iterations.map((entry) => ({
      ...entry,
      // Only changes that were verified in a later pass kept their `changes`; last-pass entries carry none.
      changes: entry.changes || [],
    }));
    const completedAt = new Date().toISOString();
    const expectedDims = outputDimensions(format, brief.resolution);
    const project = {
      id: projectId,
      status: "completed",
      createdAt,
      completedAt,
      durationMs: Date.now() - startedAt,
      appVersion: runtime.version,
      brief,
      format: {
        id: format.id,
        label: format.label,
        baseWidth: format.width,
        baseHeight: format.height,
        resolution: brief.resolution,
        width: expectedDims.width,
        height: expectedDims.height,
      },
      preset: preset
        ? {
            id: preset.id,
            label: preset.label,
            platform: preset.platform,
            quarter: preset.quarter,
            specId: preset.specId,
            lastVerified: preset.lastVerified,
            freshness: checkPresetFreshness(preset),
            safeZone: preset.safeZonePx[brief.resolution] || preset.safeZonePx["720p"],
            durationRange: preset.durationRange,
            autoplayMuted: preset.autoplayMuted,
            hookWindowSeconds: preset.hookWindowSeconds,
          }
        : null,
      writer: {
        ...(plan.meta || {}),
        llmConfigured: Boolean(runtime.llm.configured),
        label: plan.meta?.writerLabel || runtime.llm.label,
      },
      ...(shotDir ? { shot: true } : {}),
      ...(motion ? { motion } : {}),
      ...(look && !shotDir ? { look: { ...lookRecord(look, plan), automatic: look.automatic, mood: look.mood } } : {}),
      style: themed ? { id: theme.id, label: theme.label, palette: theme.palette } : {
        id: palette.styleId,
        label: palette.label,
        palette: {
          ground: palette.ground,
          groundAlt: palette.groundAlt,
          surface: palette.surface,
          text: palette.text,
          muted: palette.muted,
          accent: palette.accent,
          accentInk: palette.accentInk,
          captionText: palette.captionText,
        },
      },
      voice: {
        provider: audioResult?.provider || timeline.provider,
        providerLabel: audioResult?.providerLabel || "Sin locución",
        voice: audioResult?.voice || timeline.voice,
        voiceLabel: audioResult?.voiceLabel || "Sin locución",
        speed: audioResult?.speed ?? null,
        hasAudio: timeline.hasAudio,
        fallback: audioResult?.fallback || null,
        warnings: audioResult?.warnings || [],
      },
      spend: summarizeSpend(spent),
      timeline: {
        totalDuration: timeline.totalDuration,
        sceneCount: timeline.scenes.length,
        fps: timeline.fps,
        targetDuration: brief.duration,
        allowedDuration: round2(maxPlanDuration(brief, format)),
      },
      scenes: sceneSummary(timeline),
      iterations: finalIterations,
      summary: {
        iterations: finalIterations.length,
        changes: allChanges.length,
        autoCorrected: allChanges.length > 0,
        checkPassed: visualEval.accepted,
        cleanCheck: visualEval.totalFindings === 0,
        checkWarnings: visualEval.warnings,
        checkErrors: visualEval.errors,
        passes: finalIterations.map((entry) => ({
          n: entry.n,
          stage: entry.stage,
          passed: entry.passed,
          accepted: entry.accepted !== false,
          changes: (entry.changes || []).length,
        })),
      },
      fallbacks: listFallbacks({ runtime, plan: draftPlan, voice: audioResult?.fallback, check: latestCheck, render: renderResult }),
      render: { renderer: renderResult.renderer, label: RENDERER_LABELS[renderResult.renderer], checker: latestCheck.renderer, elapsedMs: renderResult.elapsedMs },
      video: verification,
      outputs: {
        video: "output/video.mp4",
        poster: posterOk ? "output/poster.jpg" : null,
        script: "script.json",
        brief: "brief.json",
        iterations: "iterations.json",
        composition: "composition/index.html",
        reports: finalIterations
          .filter((entry) => entry.stage === "composicion")
          .map((_, index) => `reports/check-${index + 1}.json`),
        videoUrl: `/media/${projectId}/video.mp4`,
        posterUrl: posterOk ? `/media/${projectId}/poster.jpg` : null,
        downloadVideoUrl: `/api/projects/${projectId}/download/video`,
        downloadScriptUrl: `/api/projects/${projectId}/download/script`,
      },
      estimatedDraftDuration: round2(estimatePlanDuration(draftPlan, { language: brief.language })),
    };
    budget.check();
    writeJsonFile(paths.projectFile, project);
    if (look && !shotDir) {
      try {
        recordRender(runtime, lookRecord(look, plan));
      } catch (error) {
        emit("warning", { message: `No se pudo guardar el historial de estilos (${historyFile(runtime)}): ${cleanError(error)}` });
      }
    }
    progress("listo", 100, "Video listo para previsualizar y descargar.", {
      iterations: finalIterations.length,
      changes: allChanges.length,
    });
    emit("done", { project });
    return project;
  } catch (cause) {
    const error = budget.failure() || cause;
    const failed = {
      id: projectId,
      status: "failed",
      createdAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      stage,
      error: cleanError(error),
      brief,
      iterations,
      outputs: {},
    };
    try {
      writeJsonFile(paths.projectFile, failed);
    } catch {
      // ignore persistence errors while reporting a failure
    }
    emit("error", { message: cleanError(error), stage });
    throw error;
  } finally {
    budget.dispose();
  }
}

export { buildOfflinePlan };
