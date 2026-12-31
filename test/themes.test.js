import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { THEME_IDS } from "../src/pipeline/options.js";
import { formatToSpec, normalizeBrief } from "../src/pipeline/brief.js";
import { buildTimeline } from "../src/pipeline/audio.js";
import { resolvePreset, scaleSafeZone, SOCIAL_PRESETS } from "../src/pipeline/social-presets.js";
import { estimatePlanDuration, evaluatePlan, normalizeCheckReport, planVisualRepairs, sceneSeconds } from "../src/pipeline/quality.js";
import { buildOfflinePlan, normalizeScriptPlan, writePlan } from "../src/pipeline/scriptwriter.js";
import { CTA_STYLES, findScene, HOOKS, sanitizeScene, SCENES } from "../src/pipeline/scenes/index.js";
import { contrastOf, figureOf, fragments, repoOf } from "../src/pipeline/scenes/define.js";
import { defineTheme, resolveTheme, SUBTITLES, THEMES } from "../src/pipeline/themes/index.js";
import { assignScenes, chooseLook, lookRecord, readMood } from "../src/pipeline/visual/art-director.js";
import { historyFile, readHistory, recordRender } from "../src/pipeline/visual/render-history.js";
import { checkDiversity, checkThemeCoherence, hardcodedTokens, toneProblems, withThemeControls } from "../src/pipeline/visual/theme-coherence.js";
import { ACCENTED, ACCENT_GAP, fitBlock, fitPoster, FONT_METRICS, textEms } from "../src/pipeline/visual/layout.js";
import { alignWords, syncToVoice } from "../src/pipeline/visual/voice-sync.js";
import { direct, parseEmphasis } from "../src/pipeline/visual/director.js";
import { encodeWav, renderSoundtrack } from "../src/pipeline/visual/music.js";
import { buildThemedFiles, RUNTIME_CODE } from "../src/pipeline/visual/compose.js";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../examples/reel-contextreel/${name}`, import.meta.url), "utf8"));

function storyboard(overrides = {}, script = read("guion.json"), history = []) {
  const brief = normalizeBrief({ ...read("brief.json"), ...overrides });
  const format = formatToSpec(brief.format, brief.preset);
  const draft = normalizeScriptPlan(script, brief, format);
  const look = chooseLook({ brief, plan: draft, history });
  const { plan } = assignScenes(draft, look, brief);
  const timeline = buildTimeline(plan, null, brief, format);
  const preset = resolvePreset(brief.preset);
  const theme = resolveTheme(look.theme, { brief });
  const parts = { brief, timeline, theme, format, preset, subtitleStyle: look.subtitleStyle };
  return { ...parts, plan, look, parts, board: direct(parts) };
}

const LIST = ["Guion", "Voz propia", "Subtítulos"];
/** One script that goes through every archetype. */
const EVERY = [
  { type: "kinetic-stack" }, { type: "split-compare", left: { label: "Antes", text: "Editar a mano" }, right: { label: "Ahora", text: "Escribir un brief" } },
  { type: "metric-impact", value: "12", label: "minutos" }, { type: "notification", app: "ContextReel", text: "Guion y voz revisados." }, { type: "bento-grid", items: LIST },
  { type: "code-diff", title: "brief.json", lines: ["{", "- viejo", "+ nuevo", "}"] }, { type: "timeline-flow", items: LIST }, { type: "terminal", lines: ["$ pnpm demo", "listo"] },
  { type: "waveform" }, { type: "statement" }, { type: "card-deck", items: LIST }, { type: "vacio" }, { type: "rafaga", items: LIST }, { type: "tunel" }, { type: "pila", items: LIST },
  { type: "muro", value: "34", items: Array.from({ length: 12 }, (_, i) => `pieza ${i}`) }, { type: "metrics", items: [{ value: "79,81 %", label: "algoritmo" }, { value: "20,10 %", label: "caché" }] },
  { type: "node-flow", items: LIST }, { type: "bars", items: [{ label: "uno", value: 3 }, { label: "dos", value: 5 }] }, { type: "split-panel", value: "3", label: "claves" }, { type: "line-list", items: LIST },
  { type: "split-panel", lines: ["const uno = 1;", "suma(uno);"] }, { type: "phrase-flow" }, { type: "whisper-line" }, { type: "breath" }, { type: "verses" }, { type: "cover" }, { type: "chapter", number: "2" }, { type: "pull-quote" }, { type: "marked-text" },
  { type: "colophon" }, { type: "recap", items: LIST }, { type: "soft-close" }, { type: "demo", clip: "app.mp4" }, { type: "footage", clip: "calle.png" }, { type: "cta", query: "Jrgil20/contextreel" },
];
const everyScript = { scenes: EVERY.map((visual, i) => ({ headline: `Una idea *número ${i + 1}*`, voice: "La voz cuenta algo distinto del titular.", visual })) };

test("temas: el cartel llena la caja sin salirse ni solapar palabras", () => {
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

test("temas: las palabras se reparten entre las pausas reales de la voz", () => {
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

test("temas: el titular sigue a la voz y rellena las palabras que no se dicen", () => {
  const spoken = alignWords("Nadie editó este video", 2);
  const { times, coverage } = syncToVoice(["Nadie", "EDITÓ", "nunca", "video"], spoken, { from: 0, until: 2 });
  assert.equal(coverage, 0.75);
  assert.ok(times[0] <= times[1] && times[1] < times[2] && times[2] < times[3]);
  assert.equal(syncToVoice(["Otro", "texto"], spoken, { from: 0, until: 2 }).coverage, 0);
});

test("temas: cada corte cae en el pulso y el video cabe en el brief", () => {
  const { timeline, plan, brief, format } = storyboard();
  for (const scene of timeline.scenes) assert.equal((scene.start * 2) % 1, 0);
  assert.equal(evaluatePlan(plan, brief, format).passed, true);
  assert.equal(sceneSeconds({ role: "section" }, 0.2, { theme: "auto" }), 1.5);
  assert.equal(sceneSeconds({ role: "section" }, 0.2, { theme: "classic" }), 2.7);
});

test("temas: textos dentro de los márgenes de cada red y golpes dentro del video", () => {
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

test("temas: los seis cumplen WCAG AA, también con colores de marca y en alto contraste", () => {
  assert.equal(Object.keys(THEMES).length, 6);
  for (const id of Object.keys(THEMES)) {
    for (const [background, accent] of [[null, null], ["#ffffff", "#ffe100"], ["#101040", "#d7ff3e"], ["#f4f1ff", "#5b2be0"], ["#000000", "#111111"], [null, "#808080"], ["#808080", null]]) {
      const brief = normalizeBrief({ theme: id, brand: { useCustomColors: true, background, accent } });
      assert.deepEqual(toneProblems(resolveTheme(id, { brief })), [], `${id} ${background} ${accent}`);
    }
    assert.deepEqual(toneProblems(resolveTheme(id, { highContrast: true })), [], `${id} alto contraste`);
  }
});

test("temas: son realmente distintos y ThemeConfig es estricto", () => {
  const themes = Object.values(THEMES);
  for (const pick of [(t) => t.palette.bg, (t) => t.palette.accent, (t) => t.typography.displayFont, (t) => t.motion.entrance]) assert.equal(new Set(themes.map(pick)).size, 6);
  assert.deepEqual(new Set(themes.map((t) => t.motion.transitionStyle)), new Set(["hard-cut", "slide", "morph", "fade-scale", "wipe"]));
  assert.deepEqual(new Set(themes.map((t) => t.subtitleStyle.default)), new Set(SUBTITLES));
  const copy = structuredClone(THEMES["linear-dark"]);
  assert.throws(() => defineTheme({ ...copy, sombra: 1 }), /sombra: no existe/);
  assert.throws(() => defineTheme({ ...copy, motion: undefined }), /motion: falta/);
  assert.throws(() => defineTheme({ ...copy, palette: { ...copy.palette, textPrimary: "#333333" } }), /textPrimary sobre bg/);
  assert.throws(() => { THEMES["linear-dark"].palette.bg = "#fff"; }, TypeError);
});

test("temas: arquetipos validados, con los nombres antiguos y sin afectar al motor clásico", async () => {
  assert.equal(sanitizeScene({ type: "constructor" }), null);
  assert.equal(sanitizeScene({ type: "metrics" }), null);
  assert.throws(() => sanitizeScene({ type: "pila", items: ["una"] }), /al menos 2/);
  assert.equal(sanitizeScene({ type: "muro", value: "34", items: Array(90).fill("x") }).items.length, 40);
  assert.deepEqual(["golpe", "onda", "buscar"].map((type) => sanitizeScene({ type }).type), ["kinetic-stack", "waveform", "cta"]);
  assert.equal(sanitizeScene({ type: "buscar" }).variant, "search-bar");
  assert.ok(Object.keys(SCENES).length >= 12 && HOOKS.length === 4 && CTA_STYLES.length === 4);
  assert.deepEqual(parseEmphasis("Salió de un *archivo de texto*").hot, [3, 4, 5]);
  assert.deepEqual(parseEmphasis("Hola").hot, []);
  const plain = normalizeScriptPlan(read("guion.json"), normalizeBrief({ ...read("brief.json"), theme: "classic", style: "nocturno", duration: 60 }));
  assert.equal(plain.scenes[0].headline, "Yo también hice mi generador de videos");
  assert.equal(plain.scenes[0].visual, undefined);
});

test("temas: los briefs antiguos pasan a automático y los largos conservan el motor clásico", () => {
  assert.equal(normalizeBrief({ style: "nocturno" }).theme, "auto");
  assert.equal(normalizeBrief({ style: "impacto", duration: 400 }).duration, 180);
  const long = normalizeBrief({ duration: 360 });
  assert.deepEqual([long.theme, long.duration], ["classic", 360]);
  assert.equal(normalizeBrief({ theme: "auto", duration: 360 }).theme, "classic");
  assert.equal(normalizeBrief({ theme: "constructor", mood: "x", ctaStyle: "x" }).theme, "auto");
});

test("temas: todos los arquetipos caben en todos los temas y formatos, con sus tokens", () => {
  for (const theme of Object.keys(THEMES)) {
    for (const [format, preset] of [["portrait", "tiktok"], ["landscape", null], ["square", null]]) {
      const { parts, board } = storyboard({ theme, format, preset, duration: 180 }, everyScript);
      const { css, code } = buildThemedFiles(parts);
      const types = new Set(board.scenes.map((scene) => scene.type));
      assert.deepEqual(new Set(Object.keys(SCENES)), types);
      assert.deepEqual(checkThemeCoherence({ theme: parts.theme, board, css, code: `${code}\n${RUNTIME_CODE}` }).findings, []);
      const visit = (value, where) => {
        if (typeof value === "number") assert.ok(Number.isFinite(value), where);
        else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) visit(item, `${where}.${key}`);
      };
      for (const scene of board.scenes) {
        const where = `${theme}/${format}/${scene.type}`;
        visit(scene, where);
        for (const word of scene.poster.words) assert.ok(word.x >= 0 && word.x + word.w <= board.W && word.y >= 0 && word.y + word.size <= board.H && word.at >= scene.start && word.at < scene.end, `${where}: ${word.t}`);
        for (const item of [...(scene.tiles || []), ...(scene.nodes || []), ...(scene.cards || [])]) assert.ok(item.at >= scene.start && item.at < scene.end, where);
        for (const box of [scene.card, scene.code, scene.term, scene.box, scene.deck, scene.search]) if (box) assert.ok(box.x >= 0 && box.x + box.w <= board.W + 0.1 && box.y + box.h <= board.H, where);
        if (scene.click) assert.ok(scene.click > scene.start && scene.click < scene.end, where);
      }
    }
  }
});

test("coherencia: detecta colores y fuentes escritos a mano o de otro tema", () => {
  assert.deepEqual(hardcodedTokens('el.style.color = "#fff"; c.fillStyle = "rgba(0,0,0,.5)"; x = "white";').length, 3);
  assert.deepEqual(hardcodedTokens("alpha(tone.fg, 0.2); node.id = `#scene-${id}`; // #fff"), []);
  const { parts, board } = storyboard();
  const { css, code } = buildThemedFiles(parts);
  const run = (over) => checkThemeCoherence({ theme: parts.theme, board, css, code, ...over }).findings.map((item) => item.code);
  assert.deepEqual(run({}), []);
  assert.deepEqual(run({ css: `${css}.x{color:#123456;font-family:"Arial"}` }), ["foreign_color", "foreign_font"]);
  assert.deepEqual(run({ code: 'c.fillStyle = "#abcdef";' }), ["hardcoded_token"]);
  assert.deepEqual(run({ board: { ...board, scenes: [{ ...board.scenes[0], tone: { ...board.scenes[0].tone, hot: "#123456" } }] } }), ["foreign_color"]);
  const tones = { ...parts.theme.tones, base: { ...parts.theme.tones.base, fg: parts.theme.palette.bg } };
  assert.ok(run({ theme: { ...parts.theme, tones } }).includes("theme_contrast"));
});

test("variedad: exige 4 arquetipos y ninguna repetición seguida, y bloquea como los demás controles", () => {
  const scenes = (...types) => types.map((type, i) => ({ id: `s${i + 1}`, type, start: i * 5 }));
  assert.equal(checkDiversity({ scenes: scenes("a", "b", "c", "d"), totalDuration: 20 }).ok, true);
  assert.equal(checkDiversity({ scenes: scenes("a", "b", "a", "b"), totalDuration: 20 }).findings[0].code, "few_archetypes");
  assert.equal(checkDiversity({ scenes: scenes("a", "b", "a", "b"), totalDuration: 14 }).ok, true);
  assert.equal(checkDiversity({ scenes: scenes("a", "a", "b", "c", "d"), totalDuration: 20 }).findings[0].code, "consecutive_archetype");
  const short = checkDiversity({ scenes: scenes("a", "b", "c"), totalDuration: 20 });
  assert.deepEqual([short.ok, short.warningCount], [true, 1]);
  const { parts, board } = storyboard();
  const { css, code } = buildThemedFiles(parts);
  const good = normalizeCheckReport(withThemeControls({ ok: true }, { theme: parts.theme, board, css, code }));
  assert.ok(good.accepted && good.sections.intra_video_diversity.ok && good.sections.theme_coherence.ok);
  const repeated = { ...board, scenes: board.scenes.map((scene) => ({ ...scene, type: "statement" })) };
  assert.equal(normalizeCheckReport(withThemeControls({ ok: true }, { theme: parts.theme, board: repeated, css, code })).accepted, false);
});

test("director: el tema sale del contenido y se puede fijar", () => {
  const plan = { scenes: [{ headline: "", voice: "" }] };
  const pick = (brief) => chooseLook({ brief: normalizeBrief({ ...brief, theme: brief.theme || "auto" }), plan: { scenes: [1, 2, 3].map((i) => ({ id: `s${i}`, role: i === 1 ? "hook" : "point", headline: brief.title, body: "", voice: brief.title })) } }).theme;
  assert.ok(["linear-dark", "blueprint-tech", "terminal-noir"].includes(pick({ title: "Arquitectura de una API con TypeScript y Docker" })));
  assert.ok(["swiss-editorial", "kinetic-minimal"].includes(pick({ title: "La historia de por qué empecé a escribir: lo que aprendí" })));
  assert.equal(pick({ title: "Tema", mood: "hype" }), "brutalist-signal");
  assert.equal(pick({ title: "Tema", mood: "minimal" }), "kinetic-minimal");
  assert.equal(pick({ title: "Tema", theme: "terminal-noir", mood: "hype" }), "terminal-noir");
  assert.ok(Math.abs(Object.values(readMood(normalizeBrief({}), plan)).reduce((a, b) => a + b, 0) - 1) < 1e-9);
});

test("director: veinte videos seguidos no repiten tema, apertura ni cierre", async () => {
  const input = { ...read("brief.json"), theme: "auto", duration: 30, keyPoints: ["Guion | Sale del contexto.", "Voz | Se mide y manda en los cortes.", "Revisión | Se corrige solo.", "Entrega | Un MP4 listo."] };
  for (const extra of [{}, { mood: "technical" }, { mood: "minimal" }, { cta: "Mira github.com/Jrgil20/contextreel" }]) {
    const brief = normalizeBrief({ ...input, ...extra });
    const draft = await writePlan(brief, { llm: {} }, { useLlm: false });
    const history = [];
    for (let i = 0; i < 20; i += 1) {
      const look = chooseLook({ brief, plan: draft, history });
      const { plan } = assignScenes(draft, look, brief);
      const record = lookRecord(look, plan);
      const last = history.at(-1);
      if (last) for (const key of ["theme", "hookType", "ctaType"]) assert.notEqual(record[key], last[key], `${key} repetido en el video ${i + 1}`);
      assert.equal(checkDiversity({ scenes: plan.scenes.map((scene) => ({ id: scene.id, type: scene.visual.type, start: 0 })), totalDuration: estimatePlanDuration(plan) }).errorCount, 0);
      if (last) assert.notDeepEqual(record.sceneTypes, last.sceneTypes, `mismo cuerpo en el video ${i + 1}`);
      history.push(record);
    }
    assert.ok(new Set(history.map((item) => item.theme)).size >= 3);
    assert.ok(new Set(history.map((item) => item.hookType)).size >= 3);
  }
});

test("director: un guion monótono se varía sin perder sus datos y sin tocar la voz", () => {
  const scenes = Array.from({ length: 7 }, (_, i) => ({ headline: `Idea ${i}`, voice: `La idea número ${i} se cuenta con calma.`, visual: { type: "pila", items: [`Dato ${i}a`, `Dato ${i}b`] } }));
  const { plan, board, brief } = storyboard({}, { scenes });
  assert.equal(checkDiversity({ scenes: board.scenes, totalDuration: board.total }).ok, true);
  plan.scenes.slice(1, -1).forEach((scene, i) => assert.ok(JSON.stringify(scene.visual).includes(`Dato ${i + 1}a`), scene.visual.type));
  assert.deepEqual(plan.scenes.map((scene) => scene.voice), scenes.map((scene) => scene.voice));
  assert.equal(brief.theme, "brutalist-signal");
  const golpes = storyboard({}, { scenes: scenes.map(({ headline, voice }) => ({ headline, voice, visual: { type: "golpe" } })) });
  assert.equal(checkDiversity({ scenes: golpes.board.scenes, totalDuration: golpes.board.total }).ok, true);
});

test("director: los datos salen del texto del autor, nunca inventados", () => {
  assert.deepEqual(contrastOf("Antes editaba a mano, ahora escribo un brief.").right, { label: "Ahora", text: "Escribo un brief" });
  assert.equal(contrastOf("Un video con contexto"), null);
  assert.equal(figureOf("Ahorra 79,8 % del tiempo"), "79,8 %");
  assert.equal(figureOf("Nació en 2026"), null);
  assert.equal(figureOf("Usa H264 y mp4"), null);
  assert.deepEqual(fragments("Guion, voz y subtítulos."), ["Guion", "Voz", "Subtítulos"]);
  assert.equal(repoOf("Visita https://github.com/Jrgil20/contextreel."), "Jrgil20/contextreel");
  assert.equal(repoOf("y/o"), null);
  const closing = buildOfflinePlan(normalizeBrief({ title: "Tema", cta: "Mira el código en github.com/Jrgil20/contextreel." })).scenes.at(-1);
  assert.deepEqual([closing.headline, closing.voice], ["Mira el código en GitHub.", "Mira el código en GitHub."]);
  // Without an address there is no repository card nor command to copy.
  const brief = normalizeBrief({ title: "Tema", theme: "auto", ctaStyle: "repo-card" });
  const plan = { scenes: [1, 2, 3].map((i) => ({ id: `s${i}`, role: "point", headline: "Tema", body: "", voice: "Tema." })) };
  const look = chooseLook({ brief, plan });
  assert.ok(["search-bar", "minimal-handle"].includes(look.ctaStyle) && look.notes.length === 1);
});

test("módulos: cada archivo se puede importar el primero, sin depender del orden", () => {
  const root = new URL("../src/pipeline/", import.meta.url);
  const files = ["", "themes/", "scenes/", "visual/"].flatMap((dir) => fs.readdirSync(new URL(dir, root)).filter((file) => file.endsWith(".js") && !["browser.js", "music-worker.js"].includes(file)).map((file) => new URL(dir + file, root).href));
  const failures = files.filter((file) => spawnSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(file)})`]).status !== 0);
  assert.deepEqual(failures, []);
  assert.deepEqual(Object.keys(THEMES), THEME_IDS);
});

test("historial: se guarda junto a los datos, se limita y tolera un archivo dañado", () => {
  const runtime = { dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-historial-")) };
  try {
    assert.deepEqual(readHistory(runtime), []);
    const record = { theme: "linear-dark", hookType: "notification", ctaType: "repo-card", subtitleStyle: "pill", sceneTypes: ["notification", "statement"] };
    for (let i = 0; i < 55; i += 1) recordRender(runtime, record);
    const saved = readHistory(runtime);
    assert.equal(saved.length, 50);
    assert.deepEqual(Object.keys(saved[0]), ["timestamp", "theme", "hookType", "ctaType", "subtitleStyle", "sceneTypes"]);
    assert.ok(historyFile(runtime).endsWith(path.join(".contextreel", "render-history.json")));
    fs.writeFileSync(historyFile(runtime), "{roto");
    assert.deepEqual(readHistory(runtime), []);
    fs.writeFileSync(historyFile(runtime), '[null, 3, {"theme": 1}, {"theme": "x", "sceneTypes": []}]');
    assert.equal(readHistory(runtime).length, 1);
  } finally {
    fs.rmSync(runtime.dataDir, { recursive: true, force: true });
  }
});

test("temas: si el titular no se dibuja, los subtítulos dicen toda la voz", () => {
  const { board } = storyboard({}, { scenes: [{ headline: "Editar es lento", voice: "Editar es lento.", visual: { type: "split-compare", left: "Antes a mano", right: "Ahora un brief" } }, { headline: "Editar es lento", voice: "Editar es lento." }, { headline: "Fin", voice: "Fin." }] });
  assert.deepEqual(board.scenes[0].captions.chunks.flatMap((chunk) => chunk.words.map((word) => word.t)), ["Editar", "es", "lento."]);
  assert.equal(board.scenes[1].captions, null);
  // Half of the screen changes colour: bare text would disappear on one of them.
  for (const theme of Object.keys(THEMES)) {
    const split = storyboard({ theme, duration: 180 }, everyScript).board.scenes.find((scene) => scene.type === "split-compare");
    assert.ok(["pill", "documentary-bar"].includes(split.captions.style), theme);
  }
});

test("temas: el texto del guion no puede inyectar código", () => {
  const script = { scenes: [{ headline: "</script><img src=x>", voice: "Prueba uno." }, { headline: "Fin", voice: "Prueba dos.", visual: { type: "buscar", query: "</script><script>alert(1)" } }] };
  const { parts } = storyboard({ title: "</title><script>alert(1)</script>" }, script);
  const html = buildThemedFiles(parts).files["index.html"];
  assert.equal(html.match(/<\/script>/g).length, 3);
  assert.ok(!html.includes("<img src=x>") && !html.includes("<script>alert(1)"));
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html), "la composición no usa la red");
});

test("temas: la banda sonora es reproducible, no satura y respeta «sin música»", () => {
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

test("temas: las reparaciones no recortan textos ni descuadran el ritmo", () => {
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
  for (const font of Object.keys(FONT_METRICS)) assert.ok(textEms("ÁÉÍÓÚÑÜ¿¡áéíóúñü", font) > 5);
});

test("temas: un titular desmesurado no bloquea el servidor", () => {
  const started = performance.now();
  const { words } = fitPoster(Array(400).fill("a"), { x: 0, y: 0, w: 600, h: 500 });
  assert.equal(words.length, 400);
  assert.equal(fitBlock(Array(400).fill("a"), { x: 0, y: 0, w: 600, h: 500 }).words.length, 400);
  assert.ok(performance.now() - started < 1000);
  assert.throws(() => normalizeScriptPlan({ scenes: [{ headline: "*", voice: "Hola." }, { headline: "Fin", voice: "Fin." }] }, normalizeBrief({})), /no tiene titular/);
});
