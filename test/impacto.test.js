import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { formatToSpec, normalizeBrief } from "../src/pipeline/brief.js";
import { buildTimeline } from "../src/pipeline/audio.js";
import { resolvePreset, scaleSafeZone, SOCIAL_PRESETS } from "../src/pipeline/social-presets.js";
import { computePalette, contrastRatio, evaluatePlan, planVisualRepairs, sceneSeconds } from "../src/pipeline/quality.js";
import { normalizeScriptPlan, writePlan } from "../src/pipeline/scriptwriter.js";
import { sanitizeEffect } from "../src/pipeline/impacto/effects.js";
import { ACCENTED, ACCENT_GAP, fitPoster, textEms } from "../src/pipeline/impacto/layout.js";
import { alignWords, syncToVoice } from "../src/pipeline/impacto/voice-sync.js";
import { buildThemes, direct, parseEmphasis } from "../src/pipeline/impacto/director.js";
import { encodeWav, renderSoundtrack } from "../src/pipeline/impacto/music.js";
import { buildImpactoFiles } from "../src/pipeline/impacto/compose.js";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../examples/reel-contextreel/${name}`, import.meta.url), "utf8"));

function storyboard(overrides = {}, script = read("guion.json")) {
  const brief = normalizeBrief({ ...read("brief.json"), ...overrides });
  const format = formatToSpec(brief.format, brief.preset);
  const plan = normalizeScriptPlan(script, brief, format);
  const timeline = buildTimeline(plan, null, brief, format);
  const palette = computePalette(brief);
  const preset = resolvePreset(brief.preset);
  return { brief, format, plan, timeline, palette, preset, board: direct({ timeline, palette, format, preset, brief }) };
}

test("impacto: el cartel llena la caja sin salirse ni solapar palabras", () => {
  const box = { x: 40, y: 100, w: 630, h: 500 };
  for (const text of ["Hola", "Nadie editó este video", "Una idea extraordinariamente larga", "Mide la voz y mueve cada palabra a su ritmo sin perder nada"]) {
    const { words } = fitPoster(text.split(" "), box);
    assert.equal(words.length, text.split(" ").length);
    for (const word of words) {
      assert.ok(word.x >= box.x - 0.01 && word.x + word.w <= box.x + box.w + 0.01, `${text}: ancho de ${word.t}`);
      const base = word.y + word.size * 0.9236;
      assert.ok(base <= box.y + box.h + 0.01, `${text}: alto de ${word.t}`);
      assert.ok(base - word.cap - (ACCENTED.test(word.t) ? word.size * ACCENT_GAP : 0) >= box.y - 0.5, `${text}: tilde de ${word.t}`);
    }
    for (let i = 1; i < words.length; i += 1) {
      if (words[i].line === words[i - 1].line) assert.ok(words[i].x > words[i - 1].x + words[i - 1].w);
    }
  }
});

test("impacto: las palabras se reparten entre las pausas reales de la voz", () => {
  // 1 s of voice, 0.5 s of silence, 1 s of voice.
  const envelope = new Float32Array(250).fill(0.5);
  envelope.fill(0, 100, 150);
  const words = alignWords("Corta aquí, sigue después", 2.5, envelope);
  assert.deepEqual(words.map((w) => w.t), ["Corta", "aquí,", "sigue", "después"]);
  assert.ok(words[1].end <= 1.01);
  assert.ok(Math.abs(words[2].start - 1.5) < 0.02);
  for (let i = 1; i < words.length; i += 1) assert.ok(words[i].start >= words[i - 1].start);
  assert.deepEqual(alignWords("", 2), []);
});

test("impacto: el titular sigue a la voz y rellena las palabras que no se dicen", () => {
  const spoken = alignWords("Nadie editó este video", 2);
  const { times, coverage } = syncToVoice(["Nadie", "EDITÓ", "nunca", "video"], spoken, { from: 0, until: 2 });
  assert.equal(coverage, 0.75);
  assert.ok(times[0] <= times[1] && times[1] < times[2] && times[2] < times[3]);
  assert.equal(syncToVoice(["Otro", "texto"], spoken, { from: 0, until: 2 }).coverage, 0);
});

test("impacto: cada corte cae en el pulso y el video cabe en el brief", () => {
  const { timeline, plan, brief, format } = storyboard();
  for (const scene of timeline.scenes) assert.equal((scene.start * 2) % 1, 0);
  assert.equal(evaluatePlan(plan, brief, format).passed, true);
  assert.equal(sceneSeconds({ role: "section" }, 0.2, "impacto"), 1.5);
  assert.equal(sceneSeconds({ role: "section" }, 0.2, "nocturno"), 2.7);
});

test("impacto: textos dentro de los márgenes de cada red y golpes dentro del video", () => {
  for (const preset of Object.keys(SOCIAL_PRESETS)) {
    const { board, format } = storyboard({ preset });
    const margin = scaleSafeZone(resolvePreset(preset), format);
    for (const scene of board.scenes) {
      for (const word of scene.poster.words) {
        assert.ok(word.x >= 0 && word.x + word.w <= format.width, `${preset}/${scene.id}: ${word.t}`);
        assert.ok(word.y + word.size * 0.9236 <= format.height - margin.bottom + 1, `${preset}/${scene.id}: ${word.t} baja demasiado`);
        assert.ok(word.at >= scene.start && word.at < scene.end, `${preset}/${scene.id}: ${word.t} a destiempo`);
      }
      for (const chunk of scene.captions?.chunks || []) assert.ok(scene.captions.box.x + chunk.width <= format.width - margin.right + 1);
    }
    for (const sound of board.sounds) assert.ok(sound.t >= 0 && sound.t <= board.total);
  }
});

test("impacto: todos los fondos mantienen contraste, también con colores de marca", () => {
  for (const [background, accent] of [[null, null], ["#ffffff", "#ffe100"], ["#101040", "#d7ff3e"], ["#f4f1ff", "#5b2be0"], ["#000000", "#111111"]]) {
    const brief = normalizeBrief({ style: "impacto", brand: { useCustomColors: true, background, accent } });
    const themes = buildThemes(computePalette(brief));
    for (const name of ["noche", "acento", "pop", "claro"]) {
      const theme = themes[name];
      assert.ok(contrastRatio(theme.fg, theme.bg) >= 4.5, `${name} ${background} ${accent}`);
      assert.ok(contrastRatio(theme.hotInk, theme.hot) >= 4.5, `${name} resaltado ${background} ${accent}`);
      assert.ok(contrastRatio(theme.plateInk, theme.plate) >= 4.5);
    }
  }
});

test("impacto: efectos validados y sin afectar a los otros estilos", async () => {
  assert.equal(sanitizeEffect({ type: "constructor" }), null);
  assert.equal(sanitizeEffect({ type: "metrics" }), null);
  assert.throws(() => sanitizeEffect({ type: "pila", items: ["una"] }), /al menos 2/);
  assert.equal(sanitizeEffect({ type: "muro", value: "34", items: Array(90).fill("x") }).items.length, 40);
  assert.deepEqual(parseEmphasis("Salió de un *archivo de texto*").hot, [3, 4, 5]);
  assert.deepEqual(parseEmphasis("Hola").hot, []);
  const plain = normalizeScriptPlan(read("guion.json"), normalizeBrief({ ...read("brief.json"), style: "nocturno", duration: 60 }));
  assert.equal(plain.scenes[0].headline, "Yo también hice mi generador de videos");
  assert.equal(plain.scenes[0].visual, undefined);
  // Without a script, every scene still gets an effect.
  const brief = normalizeBrief({ title: "Prueba", style: "impacto", duration: 30, keyPoints: ["Uno | Primera idea.", "Dos | Segunda idea."] });
  const plan = await writePlan(brief, { llm: {} }, { useLlm: false });
  const format = formatToSpec(brief.format);
  const board = direct({ timeline: buildTimeline(plan, null, brief, format), palette: computePalette(brief), format, brief });
  assert.equal(board.scenes[0].type, "golpe");
  assert.equal(board.scenes.at(-1).type, "buscar");
});

test("impacto: el texto del guion no puede inyectar código", () => {
  const script = { scenes: [{ headline: "</script><img src=x>", voice: "Prueba uno." }, { headline: "Fin", voice: "Prueba dos.", visual: { type: "buscar", query: "</script><script>alert(1)" } }] };
  const { brief, timeline, palette, format, preset } = storyboard({ title: "</title><script>alert(1)</script>" }, script);
  const html = buildImpactoFiles({ brief, timeline, palette, format, preset }).files["index.html"];
  assert.equal(html.match(/<\/script>/g).length, 3);
  assert.ok(!html.includes("<img src=x>") && !html.includes("<script>alert(1)"));
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html), "la composición no usa la red");
});

test("impacto: la banda sonora es reproducible, no satura y respeta «sin música»", () => {
  const options = { total: 4, drop: 1.5, seed: "prueba", sounds: [{ t: 0.2, type: "golpe", gain: 1 }, { t: 1, type: "subida", gain: 1, length: 0.5 }] };
  const first = renderSoundtrack(options);
  const second = renderSoundtrack(options);
  assert.deepEqual(first[0], second[0]);
  assert.ok(first[0].some((value) => Math.abs(value) > 0.05));
  assert.ok(first.every((side) => side.every((value) => Number.isFinite(value) && Math.abs(value) <= 1)));
  assert.equal(encodeWav(first).length, 44 + 4 * 48000 * 4);
  const mute = renderSoundtrack({ ...options, music: false, sounds: [] });
  assert.ok(mute[0].every((value) => value === 0));
});

test("impacto: las reparaciones no recortan textos ni descuadran el ritmo", () => {
  const { brief, plan, timeline, format } = storyboard();
  const findings = [
    { section: "layout", code: "content_overlap", severity: "warning", selector: "#scene-s2" },
    { section: "craft", code: "line_unread", severity: "warning", selector: "#scene-s2", message: "" },
  ];
  const repair = planVisualRepairs({ findings }, {}, { plan, timeline, brief, format });
  assert.deepEqual(repair.changes, []);
  const fading = planVisualRepairs({ findings: [{ section: "contrast", severity: "warning" }] }, {}, { plan, timeline, brief, format });
  assert.deepEqual(fading.changes, []);
  const contrast = planVisualRepairs({ findings: [{ section: "contrast", severity: "error" }] }, {}, { plan, timeline, brief, format });
  assert.equal(contrast.state.forceHighContrast, true);
});

test("fuentes: las medidas incluidas cubren el español", () => {
  for (const font of ["anton", "inter", "mono"]) assert.ok(textEms("ÁÉÍÓÚÑÜ¿¡áéíóúñü", font) > 5);
});

test("impacto: un titular desmesurado no bloquea el servidor", () => {
  const started = performance.now();
  const { words } = fitPoster(Array(400).fill("a"), { x: 0, y: 0, w: 600, h: 500 });
  assert.equal(words.length, 400);
  assert.ok(performance.now() - started < 1000);
  assert.throws(() => normalizeScriptPlan({ scenes: [{ headline: "*", voice: "Hola." }, { headline: "Fin", voice: "Fin." }] }, normalizeBrief({ style: "impacto" })), /no tiene titular/);
});
