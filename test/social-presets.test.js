import test from "node:test";
import assert from "node:assert/strict";
import {
  SOCIAL_PRESETS,
  PRESET_IDS,
  CURRENT_SPEC_QUARTER,
  getQuarterForDate,
  checkPresetFreshness,
  summarizePresetsFreshness,
  scaleSafeZone,
  resolvePreset,
} from "../src/pipeline/social-presets.js";
import { normalizeBrief, formatToSpec, FORMATS } from "../src/pipeline/brief.js";
import { buildCompositionFiles } from "../src/pipeline/composition.js";
import { computePalette, checkSafeZoneFit, evaluatePlan, planVisualRepairs } from "../src/pipeline/quality.js";

test("todos los presets incluyen metadatos trimestrales 2026-Q4 y plataformas requeridas", () => {
  const expected = [
    "x-feed-landscape",
    "x-feed-square",
    "x-vertical",
    "instagram-reels",
    "tiktok",
    "youtube-shorts",
  ];
  for (const id of expected) {
    assert.ok(PRESET_IDS.includes(id), `falta el preset ${id}`);
    const preset = SOCIAL_PRESETS[id];
    assert.equal(preset.quarter, CURRENT_SPEC_QUARTER);
    assert.ok(preset.specId && preset.specId.includes(CURRENT_SPEC_QUARTER));
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(preset.lastVerified));
    assert.ok(preset.notes && preset.notes.length > 20);
    assert.ok(preset.safeZone.top > 0 && preset.safeZone.bottom > 0);
    assert.ok(preset.safeZone.left > 0 && preset.safeZone.right > 0);
    assert.ok(preset.durationRange.min > 0 && preset.durationRange.hardMax >= preset.durationRange.recommendedMax);
  }
  // X presets must be marked priority and have 140s standard limit
  for (const xId of ["x-feed-landscape", "x-feed-square", "x-vertical"]) {
    assert.equal(SOCIAL_PRESETS[xId].priority, true);
    assert.equal(SOCIAL_PRESETS[xId].autoplayMuted, true);
    assert.equal(SOCIAL_PRESETS[xId].durationRange.standardMax, 140);
  }
  // Instagram Reels must include 4:5 profile crop metadata
  assert.ok(SOCIAL_PRESETS["instagram-reels"].profileCrop4x5);
  // TikTok must have stricter right/bottom safe zones than YouTube Shorts
  assert.ok(SOCIAL_PRESETS.tiktok.safeZone.right > SOCIAL_PRESETS["youtube-shorts"].safeZone.right);
  assert.ok(SOCIAL_PRESETS.tiktok.safeZone.bottom > SOCIAL_PRESETS["youtube-shorts"].safeZone.bottom);
  // YouTube Shorts hard max is 180s
  assert.equal(SOCIAL_PRESETS["youtube-shorts"].durationRange.hardMax, 180);
  assert.equal(SOCIAL_PRESETS["youtube-shorts"].durationRange.recommendedMax, 60);
});

test("detección de vigencia y preset vencido por trimestre", () => {
  assert.equal(getQuarterForDate(new Date("2026-12-24T00:00:00Z")), "2026-Q4");
  assert.equal(getQuarterForDate(new Date("2027-01-15T00:00:00Z")), "2027-Q1");

  const preset = SOCIAL_PRESETS["x-feed-landscape"];
  const fresh = checkPresetFreshness(preset, new Date("2026-12-24T00:00:00Z"));
  assert.equal(fresh.isCurrent, true);
  assert.equal(fresh.stale, false);
  assert.equal(fresh.quartersBehind, 0);
  assert.equal(fresh.status, "current");

  const stale = checkPresetFreshness(preset, new Date("2027-02-01T00:00:00Z"));
  assert.equal(stale.isCurrent, false);
  assert.equal(stale.stale, true);
  assert.equal(stale.quartersBehind, 1);
  assert.equal(stale.status, "needs_review");
  assert.match(stale.label, /Pendiente de revisión trimestral/);

  const summary = summarizePresetsFreshness(undefined, new Date("2027-04-10T00:00:00Z"));
  assert.equal(summary.allCurrent, false);
  assert.equal(summary.staleCount, summary.total);
  assert.equal(summary.currentQuarter, "2027-Q2");
});

test("scaleSafeZone escala márgenes correctamente a 720p y 1080p", () => {
  const preset = SOCIAL_PRESETS["tiktok"];
  const sz720 = scaleSafeZone(preset, { width: 720, height: 1280 });
  const sz1080 = scaleSafeZone(preset, { width: 1080, height: 1920 });
  assert.equal(sz720.usableWidth, 720 - sz720.left - sz720.right);
  assert.equal(sz720.usableHeight, 1280 - sz720.top - sz720.bottom);
  assert.ok(Math.abs(sz1080.bottom - sz720.bottom * 1.5) <= 2);
  assert.ok(Math.abs(sz1080.right - sz720.right * 1.5) <= 2);
});

test("normalizeBrief alinea formato con el preset y mantiene retrocompatibilidad genérica", () => {
  const generic = normalizeBrief({ format: "landscape" });
  assert.equal(generic.format, "landscape");
  assert.equal(generic.preset, null);
  assert.equal(generic.showSafeZones, false);

  const xLand = normalizeBrief({ preset: "x-feed-landscape", format: "portrait" });
  assert.equal(xLand.preset, "x-feed-landscape");
  assert.equal(xLand.format, "landscape");

  const ig = normalizeBrief({ preset: "instagram-reels", extendedDuration: true, showSafeZones: true });
  assert.equal(ig.preset, "instagram-reels");
  assert.equal(ig.format, "portrait");
  assert.equal(ig.extendedDuration, true);
  assert.equal(ig.showSafeZones, true);

  assert.equal(resolvePreset("desconocido"), null);
  assert.equal(formatToSpec("square").id, "square");
  assert.equal(formatToSpec("portrait", "tiktok").presetId, "tiktok");
});

test("composition.js aplica safe zones del preset y solo añade overlay en modo debug", () => {
  const brief = normalizeBrief({
    title: "Prueba Safe Zones",
    keyPoints: ["Uno | detalle"],
    preset: "instagram-reels",
    showSafeZones: false,
  });
  const preset = resolvePreset(brief.preset);
  const format = formatToSpec(brief.format, brief.preset);
  const palette = computePalette(brief);
  const timeline = {
    totalDuration: 6,
    hasAudio: false,
    scenes: [
      {
        id: "s1",
        number: 1,
        role: "hook",
        kicker: "Inicio",
        headline: "Titular seguro",
        body: "Cabe dentro del recorte 4:5.",
        voice: "Un video claro y directo.",
        start: 0,
        duration: 6,
        end: 6,
        hasAudio: false,
      },
    ],
  };

  const cleanFiles = buildCompositionFiles({ brief, plan: { scenes: timeline.scenes }, timeline, palette, format, preset });
  const sz = preset.safeZonePx["720p"];
  assert.ok(cleanFiles["index.html"].includes(`data-preset="instagram-reels"`));
  assert.ok(cleanFiles["index.html"].includes(`data-preset-quarter="${CURRENT_SPEC_QUARTER}"`));
  assert.ok(cleanFiles["index.html"].includes(`padding: ${sz.top}px ${sz.right}px ${sz.bottom}px ${sz.left}px;`));
  assert.ok(!cleanFiles["index.html"].includes('<div class="safe-zone-overlay"'), "sin debug no debe incluir overlay");
  assert.equal(JSON.parse(cleanFiles["meta.json"]).preset, "instagram-reels");

  const debugFiles = buildCompositionFiles({
    brief: { ...brief, showSafeZones: true },
    plan: { scenes: timeline.scenes },
    timeline,
    palette,
    format,
    preset,
  });
  assert.ok(debugFiles["index.html"].includes('<div class="safe-zone-overlay"'), "con showSafeZones debe incluir overlay debug");
  assert.ok(debugFiles["index.html"].includes('class="safe-zone-crop"'), "IG Reels debug debe mostrar recorte 4:5");
});

test("composition.js renderiza paneles metrics y bars en portrait (9:16) y square (1:1)", () => {
  const sampleScenes = [
    {
      id: "s1",
      number: 1,
      role: "section",
      kicker: "Datos",
      headline: "Métricas clave",
      body: "Resumen visual.",
      voice: "Veamos las métricas.",
      start: 0,
      duration: 5,
      end: 5,
      hasAudio: false,
      visual: {
        type: "metrics",
        items: [
          { value: "79%", label: "Varianza" },
          { value: "49 ms", label: "Latencia" },
        ],
      },
    },
    {
      id: "s2",
      number: 2,
      role: "section",
      kicker: "Comparativa",
      headline: "Tiempos",
      body: "Barras compactas.",
      voice: "Comparamos dos opciones.",
      start: 5,
      duration: 5,
      end: 10,
      hasAudio: false,
      visual: {
        type: "bars",
        items: [
          { label: "FIFO", value: 89, display: "89 ms", pct: 100 },
          { label: "LRU", value: 49, display: "49 ms", pct: 55 },
        ],
      },
    },
  ];

  for (const formatId of ["portrait", "square"]) {
    const brief = normalizeBrief({ title: "Paneles", format: formatId });
    const format = FORMATS[formatId];
    const palette = computePalette(brief);
    const files = buildCompositionFiles({
      brief,
      plan: { scenes: sampleScenes },
      timeline: { totalDuration: 10, hasAudio: false, scenes: sampleScenes },
      palette,
      format,
    });
    assert.ok(files["compositions/s1.html"].includes("visual-metrics"), `${formatId} debe incluir metrics`);
    assert.ok(files["compositions/s1.html"].includes(`visual-${formatId}`), `${formatId} debe usar layout específico`);
    assert.ok(files["compositions/s1.html"].includes("metrics-count-2"));
    assert.ok(files["compositions/s2.html"].includes("visual-bars"), `${formatId} debe incluir bars`);
    assert.ok(files["compositions/s2.html"].includes("bars-card"));
  }
});

test("quality.js valida duraciones de preset y compacta SAFE_ZONE_OVERFLOW", () => {
  const shortPlan = {
    mode: "short",
    scenes: [
      { id: "s1", role: "hook", kicker: "Inicio", headline: "Hola", body: "Breve.", voice: "Hola mundo." },
    ],
  };

  // YouTube Shorts > 180s fails hard max
  const ytBriefOver = normalizeBrief({ theme: "classic", preset: "youtube-shorts", duration: 200 });
  const ytEval = evaluatePlan(shortPlan, ytBriefOver, formatToSpec(ytBriefOver.format, ytBriefOver.preset));
  assert.equal(ytEval.passed, false);
  assert.ok(ytEval.issues.some((i) => i.code === "PRESET_DURATION_OVER_HARD_MAX"));

  // X > 140s emits warning without extendedDuration, info with extendedDuration
  const xBriefWarn = normalizeBrief({ preset: "x-feed-landscape", duration: 160, extendedDuration: false });
  const xEvalWarn = evaluatePlan(shortPlan, xBriefWarn, formatToSpec(xBriefWarn.format, xBriefWarn.preset));
  assert.ok(xEvalWarn.issues.some((i) => i.code === "PRESET_DURATION_OVER_STANDARD" && i.severity === "warning"));

  const xBriefExt = normalizeBrief({ preset: "x-feed-landscape", duration: 160, extendedDuration: true });
  const xEvalExt = evaluatePlan(shortPlan, xBriefExt, formatToSpec(xBriefExt.format, xBriefExt.preset));
  assert.ok(xEvalExt.issues.some((i) => i.code === "PRESET_DURATION_OVER_STANDARD" && i.severity === "info"));

  // Safe zone overflow check and auto-repair
  const ttPreset = SOCIAL_PRESETS.tiktok;
  const ttFormat = formatToSpec("portrait", "tiktok");
  const crowdedScene = {
    id: "s1",
    role: "section",
    kicker: "Comparativa",
    headline: "Este es un titular muy largo que ocupa varias líneas en TikTok para probar overflow real",
    body: "Un cuerpo extenso con bastante texto de apoyo adicional diseñado específicamente para llenar por completo el alto útil dentro de la zona segura vertical más estricta.",
    voice: "Texto.",
    visual: {
      type: "bars",
      items: [
        { label: "A", value: 100, display: "100", pct: 100 },
        { label: "B", value: 80, display: "80", pct: 80 },
        { label: "C", value: 60, display: "60", pct: 60 },
        { label: "D", value: 40, display: "40", pct: 40 },
        { label: "E", value: 20, display: "20", pct: 20 },
      ],
    },
  };
  const fit = checkSafeZoneFit(crowdedScene, ttFormat, ttPreset, 0);
  assert.equal(fit.fits, false);
  const repair = planVisualRepairs(
    { findings: [{ section: "layout", code: "SAFE_ZONE_OVERFLOW", severity: "warning", selector: "#scene-s1" }] },
    { density: 0, forceHighContrast: false, trimPass: 0 },
    { plan: { scenes: [crowdedScene] }, timeline: null, brief: normalizeBrief({ theme: "classic", preset: "tiktok" }), format: ttFormat },
  );
  assert.equal(repair.state.density, 1);
  assert.ok(repair.changes.some((c) => c.code === "LAYOUT_DENSIFY"));
});
