import test from "node:test";
import assert from "node:assert/strict";
import { normalizeBrief, FORMATS } from "../src/pipeline/brief.js";
import {
  STYLE_PRESETS,
  adjustForContrast,
  allowedDuration,
  computePalette,
  contrastRatio,
  estimatePlanDuration,
  evaluatePlan,
  evaluateTiming,
  normalizeCheckReport,
  planVisualRepairs,
  retimeWithReadingBoosts,
  revisePlan,
  shortenText,
  trimToCharLimit,
  truncateWords,
  wordCount,
} from "../src/pipeline/quality.js";

function makePlan(overrides = {}) {
  const scenes = overrides.scenes || [
    { id: "s1", role: "hook", kicker: "Para ti", headline: "Un título breve", body: "Una idea central.", voice: "¿Tienes veinte segundos? Esto es una prueba breve." },
    { id: "s2", role: "point", kicker: "Punto 01", headline: "Primer punto", body: "Detalle del primer punto.", voice: "Primero, el primer punto.", connector: "Primero," },
    { id: "s3", role: "point", kicker: "Punto 02", headline: "Segundo punto", body: "Detalle del segundo punto.", voice: "Segundo, el segundo punto.", connector: "Segundo," },
    { id: "s4", role: "cta", kicker: "Cierre", headline: "Cierra ahora", body: "@marca", voice: "Cierra ahora con nosotros." },
  ];
  return {
    version: 1,
    mode: overrides.mode || "short",
    title: overrides.title || "Prueba",
    language: overrides.language || "es",
    scenes: scenes.map((scene, index) => ({
      id: scene.id || `s${index + 1}`,
      role: scene.role || "point",
      kicker: scene.kicker || "Etiqueta",
      headline: scene.headline || "Titular",
      body: scene.body || "",
      voice: scene.voice || "Locución de prueba.",
      ...scene,
    })),
  };
}

test("utilidades de texto recortan en límites de palabra sin dejar basura", () => {
  assert.equal(shortenText("Hola mundo pequeño", 11), "Hola mundo");
  assert.equal(shortenText("Sin cambios", 50), "Sin cambios");
  assert.equal(shortenText("Una, dos, tres", 9), "Una, dos");
  assert.equal(trimToCharLimit("Una frase que se corta en el límite de caracteres", 24), "Una frase que se corta.");
  assert.equal(truncateWords("uno dos tres cuatro cinco seis", 4), "uno dos tres cuatro.");
  assert.equal(wordCount("  uno   dos\n tres "), 3);
  assert.equal(truncateWords("texto corto", 5), "texto corto");
});

test("contraste WCAG: extremos conocidos y ajuste automático", () => {
  assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 0.001);
  assert.equal(contrastRatio("#123456", "#123456"), 1);
  const adjusted = adjustForContrast("#777777", ["#ffffff"], 4.5);
  assert.ok(contrastRatio(adjusted, "#ffffff") >= 4.5);
  const kept = adjustForContrast("#111111", ["#ffffff"], 4.5);
  assert.equal(kept, "#111111");
});

test("todos los estilos predefinidos cumplen contraste sin ajustes", () => {
  for (const style of Object.keys(STYLE_PRESETS)) {
    const brief = normalizeBrief({ style, language: "es" });
    const palette = computePalette(brief);
    assert.equal(palette.adjustments.length, 0, `${style} no debería requerir ajustes`);
    assert.ok(contrastRatio(palette.text, palette.ground) >= 7, `${style} texto/fondo`);
    assert.ok(contrastRatio(palette.muted, palette.ground) >= 4.5, `${style} secundario/fondo`);
    assert.ok(contrastRatio(palette.muted, palette.groundAlt) >= 4.5, `${style} secundario/fondo alt`);
    assert.ok(contrastRatio(palette.accent, palette.ground) >= 3, `${style} acento/fondo`);
    assert.ok(contrastRatio(palette.accent, palette.surface) >= 3, `${style} acento/superficie`);
    assert.ok(contrastRatio(palette.accentInk, palette.accent) >= 4.5, `${style} tinta/acento`);
    assert.ok(contrastRatio(palette.captionText, palette.surface) >= 7, `${style} subtítulo/superficie`);
  }
});

test("colores de marca con bajo contraste se corrigen y se registran", () => {
  const brief = normalizeBrief({
    style: "nocturno",
    brand: { useCustomColors: true, background: "#ffffff", accent: "#ffff00" },
  });
  const palette = computePalette(brief);
  assert.equal(palette.styleId, "marca");
  assert.ok(palette.adjustments.length > 0, "debe registrar ajustes de accesibilidad");
  assert.ok(contrastRatio(palette.text, palette.ground) >= 7);
  assert.ok(contrastRatio(palette.muted, palette.ground) >= 4.5);
  assert.ok(contrastRatio(palette.accent, palette.ground) >= 3);
  assert.ok(contrastRatio(palette.accent, palette.surface) >= 3);
  assert.ok(contrastRatio(palette.accentInk, palette.accent) >= 4.5);
  assert.ok(contrastRatio(palette.captionText, palette.surface) >= 7);
});

test("paleta de alto contraste es negra/blanca y legible", () => {
  const brief = normalizeBrief({ style: "papel" });
  const hc = computePalette(brief, { highContrast: true });
  assert.equal(hc.styleId, "alto-contraste");
  assert.ok(contrastRatio(hc.text, hc.ground) >= 14);
  assert.ok(contrastRatio(hc.captionText, hc.surface) >= 14);
  assert.ok(contrastRatio(hc.accentInk, hc.accent) >= 4.5);
  assert.equal(hc.adjustments.length, 0);
});

test("evaluatePlan detecta excesos de texto y duración", () => {
  const brief = normalizeBrief({ title: "Prueba", duration: 10 });
  const fmt = FORMATS.portrait;
  const plan = makePlan({
    scenes: [
      {
        ...makePlan().scenes[0],
        voice: "Esta es una locución de gancho con catorce palabras exactas para superar el límite.",
      },
      {
        ...makePlan().scenes[1],
        voice: "Primero, el primer punto tiene bastante detalle práctico.",
        headline: "Titular extremadamente largo que no cabe en la pantalla",
        body: "x".repeat(120),
        kicker: "Etiqueta demasiado larga para el formato",
      },
      { ...makePlan().scenes[2], voice: "Segundo, el segundo punto también tiene bastante detalle práctico." },
      { ...makePlan().scenes[3] },
    ],
  });
  const evaluation = evaluatePlan(plan, brief, fmt);
  const codes = evaluation.issues.map((issue) => issue.code);
  assert.ok(codes.includes("HEADLINE_TOO_LONG"));
  assert.ok(codes.includes("BODY_TOO_LONG"));
  assert.ok(codes.includes("KICKER_TOO_LONG"));
  assert.ok(codes.includes("DURATION_OVER_TARGET"));
  assert.equal(evaluation.passed, false);
});

test("revisePlan acorta textos y comprime duración eliminando conectores y puntos", () => {
  const brief = normalizeBrief({ title: "Prueba", duration: 10 });
  const fmt = FORMATS.portrait;
  const longPoint = (n) => ({
    id: `s${n + 1}`,
    role: "point",
    kicker: "Punto",
    headline: `Punto número ${n} con un titular bastante largo para el formato`,
    body: "b".repeat(120),
    voice: `Conector${n}, este es el punto número ${n} con una explicación deliberadamente extensa para forzar la compresión.`,
    connector: `Conector${n},`,
  });
  const plan = makePlan({
    scenes: [
      { id: "s1", role: "hook", kicker: "K", headline: "Gancho inicial", body: "Idea", voice: "Una pregunta inicial breve para abrir el video." },
      longPoint(1),
      longPoint(2),
      longPoint(3),
      longPoint(4),
      { id: "s6", role: "cta", kicker: "Cierre", headline: "Cierre final", body: "@marca", voice: "Cierra ahora con nosotros." },
    ],
  });
  const before = evaluatePlan(plan, brief, fmt);
  assert.equal(before.passed, false);
  const revision = revisePlan(plan, brief, before.issues, fmt);
  assert.equal(revision.changed, true);
  const codes = revision.changes.map((change) => change.code);
  assert.ok(codes.includes("HEADLINE_TRIMMED"));
  assert.ok(codes.includes("BODY_TRIMMED"));
  assert.ok(codes.includes("CONNECTOR_REMOVED"));
  assert.ok(codes.includes("POINT_DROPPED"));
  assert.ok(revision.plan.scenes.length < plan.scenes.length);
  const after = evaluatePlan(revision.plan, brief, fmt);
  assert.equal(after.passed, true, JSON.stringify(after.issues));
  assert.ok(estimatePlanDuration(revision.plan) <= allowedDuration(brief.duration) + 0.01);
  // Los identificadores quedan reindexados y los puntos conservan su secuencia.
  assert.deepEqual(revision.plan.scenes.map((scene) => scene.id), revision.plan.scenes.map((_, index) => `s${index + 1}`));
});

test("modo longform permite locuciones largas y las recorta a su propio límite", () => {
  const brief = normalizeBrief({ title: "Charla", duration: 60, format: "landscape" });
  const fmt = FORMATS.landscape;
  const longVoice = Array.from({ length: 62 }, (_, i) => `palabra${i + 1}`).join(" ") + ".";
  const plan = makePlan({
    mode: "longform",
    scenes: [
      { ...makePlan().scenes[0], voice: longVoice },
      { ...makePlan().scenes[1], voice: "Una locución normal." },
      { ...makePlan().scenes[3], voice: "Cierre." },
    ],
  });
  const evaluation = evaluatePlan(plan, brief, fmt);
  const voiceIssue = evaluation.issues.find((issue) => issue.code === "VOICE_TOO_LONG");
  assert.ok(voiceIssue, "62 palabras superan el máximo longform");
  assert.equal(voiceIssue.data.limitWords, fmt.longVoiceMaxWords);
  const revision = revisePlan(plan, brief, evaluation.issues, fmt);
  const trimmed = revision.plan.scenes[0].voice;
  assert.ok(wordCount(trimmed) <= fmt.longVoiceMaxWords);
  assert.ok(trimmed.length <= fmt.longVoiceMaxChars);
  assert.ok(trimmed.endsWith("."));

  const shortPlan = { ...plan, mode: "short" };
  const shortEval = evaluatePlan(shortPlan, brief, fmt);
  const shortIssue = shortEval.issues.find((issue) => issue.code === "VOICE_TOO_LONG");
  assert.equal(shortIssue.data.limitWords, fmt.voiceMaxWords);
  const shortRev = revisePlan(shortPlan, brief, shortEval.issues, fmt);
  assert.ok(wordCount(shortRev.plan.scenes[0].voice) <= fmt.voiceMaxWords);
});

test("evaluateTiming marca sobredesviación real y acepta dentro del margen", () => {
  const brief = normalizeBrief({ theme: "classic", duration: 20 });
  const fmt = FORMATS.portrait;
  const ok = evaluateTiming({ totalDuration: 23, scenes: [] }, brief, fmt);
  assert.equal(ok.passed, true);
  const over = evaluateTiming(
    { totalDuration: 30, scenes: [{ id: "s1", audioDuration: 4, duration: 4.4 }] },
    brief,
    fmt,
  );
  assert.equal(over.passed, false);
  assert.equal(over.issues[0].code, "DURATION_OVER_TARGET");
  assert.equal(over.metrics.totalDuration, 30);
});

test("normalizeCheckReport resume hallazgos y errores de HyperFrames", () => {
  const report = {
    ok: false,
    lint: { ok: true, errorCount: 0, warningCount: 0, infoCount: 0, findings: [] },
    layout: {
      ok: false,
      errorCount: 1,
      warningCount: 0,
      infoCount: 0,
      findings: [{ code: "content_overflow", severity: "error", selector: "#host-s2 .body", message: "Se sale", time: 3.2 }],
    },
    craft: {
      ok: true,
      errorCount: 0,
      warningCount: 1,
      infoCount: 0,
      findings: [{ code: "line_unread", severity: "warning", selector: "#host-s1 .body", message: "Corto" }],
    },
  };
  const normalized = normalizeCheckReport(report);
  assert.equal(normalized.errors, 1);
  assert.equal(normalized.warnings, 1);
  assert.equal(normalized.accepted, false);
  assert.equal(normalized.findings[0].section, "layout");
  assert.equal(normalized.counts.errors, 1);
});

test("planVisualRepairs amplía tiempo de lectura y retima la línea de tiempo", () => {
  const brief = normalizeBrief({ theme: "classic", duration: 20 });
  const fmt = FORMATS.portrait;
  const plan = makePlan({
    scenes: [
      { ...makePlan().scenes[0], voice: "Una locución de prueba." },
      { ...makePlan().scenes[1], voice: "Otra locución de prueba." },
      { ...makePlan().scenes[3], voice: "Cierre." },
    ],
  });
  const timeline = {
    totalDuration: 10,
    scenes: plan.scenes.map((scene, index) => ({
      ...scene,
      index,
      start: index * 3,
      duration: 3,
      end: (index + 1) * 3,
      audioDuration: 2.5,
    })),
  };
  const findings = [
    {
      section: "craft",
      severity: "warning",
      code: "line_unread",
      selector: "#host-s1 > p",
      message: '"Texto de prueba" (11 words) is on screen 2.70 s (±0.01 s), under its 2.85 s floor',
    },
  ];
  const repair = planVisualRepairs(
    { findings, totalFindings: 1 },
    { density: 0, forceHighContrast: false, trimPass: 0 },
    { plan, timeline, brief, format: fmt },
  );
  assert.equal(repair.changes.length, 1);
  assert.equal(repair.changes[0].code, "READING_TIME_ADDED");
  assert.ok(repair.timeline.scenes[0].duration > 3);
  assert.equal(repair.timeline.scenes[1].start, repair.timeline.scenes[0].end);
  assert.equal(repair.timeline.totalDuration, repair.timeline.scenes[2].end);
  assert.equal(repair.timeline.scenes[1].duration, 3, "las demás escenas conservan su duración");
  assert.equal(repair.plan.scenes[0].voice, plan.scenes[0].voice, "la voz no se toca");
});

test("planVisualRepairs entiende el mensaje de última línea (closing line)", () => {
  const brief = normalizeBrief({ theme: "classic", duration: 20 });
  const fmt = FORMATS.portrait;
  const plan = makePlan();
  const timeline = {
    totalDuration: 12,
    scenes: [{ id: "s1", duration: 12, start: 0, end: 12 }],
  };
  const findings = [
    {
      section: "craft",
      severity: "warning",
      code: "line_unread",
      selector: "#s29-cap-5",
      message: 'The film\'s last line "su descarga." (2 words) is on screen 0.97 s (±0.02 s), under the 2.00 s a closing line needs: hold it about 0.5 s + 0.3 s a word and at least 2 s before the film ends.',
    },
  ];
  const repair = planVisualRepairs(
    { findings, totalFindings: 1 },
    { density: 0, forceHighContrast: false, trimPass: 0 },
    { plan: { ...plan, scenes: [{ ...plan.scenes[0], id: "s29" }] }, timeline: { totalDuration: 12, scenes: [{ id: "s29", duration: 12, start: 0, end: 12 }] }, brief, format: fmt },
  );
  assert.equal(repair.changes.length, 1);
  assert.equal(repair.changes[0].code, "READING_TIME_ADDED");
  assert.equal(repair.timeline.scenes[0].duration, 18, "necesita 6 s extra (tope) para una línea de cierre de 2 palabras");
  assert.ok(repair.changes[0].detail.includes("s29 +6.00 s"));
});

test("retimeWithReadingBoosts recalcula inicios y fin sin perder precisión", () => {
  const timeline = {
    totalDuration: 8,
    scenes: [
      { id: "s1", duration: 4, start: 0, end: 4 },
      { id: "s2", duration: 4, start: 4, end: 8 },
    ],
  };
  const { timeline: retimed, applied } = retimeWithReadingBoosts(timeline, { s1: 0.5 });
  assert.deepEqual(applied, [{ sceneId: "s1", extraSeconds: 0.5 }]);
  assert.equal(retimed.scenes[0].duration, 4.5);
  assert.equal(retimed.scenes[1].start, 4.5);
  assert.equal(retimed.scenes[1].end, 8.5);
  assert.equal(retimed.totalDuration, 8.5);
});

test("planVisualRepairs activa alto contraste y reduce densidad solo ante hallazgos reparables", () => {
  const brief = normalizeBrief({ theme: "classic", duration: 20 });
  const fmt = FORMATS.portrait;
  const plan = makePlan();
  const timeline = { totalDuration: 12, scenes: plan.scenes.map((scene, index) => ({ ...scene, index, start: index * 3, duration: 3, end: (index + 1) * 3 })) };
  const contrastRepair = planVisualRepairs(
    { findings: [{ section: "contrast", severity: "error", code: "contrast_low", selector: "#host-s2" }] },
    { density: 0, forceHighContrast: false, trimPass: 0 },
    { plan, timeline, brief, format: fmt },
  );
  assert.equal(contrastRepair.state.forceHighContrast, true);
  assert.equal(contrastRepair.changes[0].code, "CONTRAST_BOOST");
  assert.equal(contrastRepair.plan.scenes[1].headline, plan.scenes[1].headline, "contraste no altera el texto");

  const layoutRepair = planVisualRepairs(
    { findings: [{ section: "layout", severity: "warning", code: "content_overflow", selector: "#host-s2 .body" }] },
    { density: 0, forceHighContrast: false, trimPass: 0 },
    { plan, timeline, brief, format: fmt },
  );
  assert.equal(layoutRepair.state.density, 1);
  assert.equal(layoutRepair.changes[0].code, "LAYOUT_DENSIFY");
  assert.ok(layoutRepair.plan.scenes[1].body.length < plan.scenes[1].body.length);
  assert.equal(layoutRepair.plan.scenes[0].body, plan.scenes[0].body, "solo ajusta la escena señalada");

  const softRepair = planVisualRepairs(
    { findings: [{ section: "craft", severity: "warning", code: "text_below_floor", selector: "#host-s1" }] },
    { density: 0, forceHighContrast: false, trimPass: 0 },
    { plan, timeline, brief, format: fmt },
  );
  assert.equal(softRepair.changes.length, 0, "los avisos craft no reparables no fuerzan cambios");
});
