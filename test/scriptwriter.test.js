import test from "node:test";
import assert from "node:assert/strict";
import { DEMO_BRIEF, DEMO_BRIEF_DENSE, FORMATS, normalizeBrief } from "../src/pipeline/brief.js";
import {
  buildOfflinePlan,
  extractPointsFromContext,
  normalizeLlmPlan,
  normalizeScriptPlan,
  parseKeyPointLine,
  sanitizeVisual,
  writePlan,
} from "../src/pipeline/scriptwriter.js";
import { evaluatePlan, revisePlan, wordCount } from "../src/pipeline/quality.js";
import { buildCompositionFiles, splitCaptionChunks } from "../src/pipeline/composition.js";

const fmtPortrait = FORMATS.portrait;
const fmtLandscape = FORMATS.landscape;

function llmFetch(content) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) };
  };
  return { fetchImpl, calls };
}

test("parseKeyPointLine separa titular y explicación en varios formatos", () => {
  assert.deepEqual(parseKeyPointLine("- Título | explicación breve"), { title: "Título", detail: "explicación breve" });
  assert.deepEqual(parseKeyPointLine("1. Audio primero: la voz manda"), { title: "Audio primero", detail: "la voz manda" });
  assert.deepEqual(parseKeyPointLine("Revisión automática — cada pasada corrige"), { title: "Revisión automática", detail: "cada pasada corrige" });
  assert.deepEqual(parseKeyPointLine("Sin separador"), { title: "Sin separador", detail: "" });
  assert.equal(parseKeyPointLine("   "), null);
});

test("extractPointsFromContext usa viñetas y frases cuando faltan puntos clave", () => {
  const points = extractPointsFromContext("- Contexto antes que prompts: escribe una vez\n- Voz primero | la duración real manda\n\nOtra frase suficientemente larga para ser un punto.");
  assert.ok(points.length >= 3);
  assert.equal(points[0].title, "Contexto antes que prompts");
  assert.equal(points[1].title, "Voz primero");
  assert.ok(points.every((point) => point.title.length <= 58));

  const brief = normalizeBrief({
    title: "Solo contexto",
    context: "- Revisa el contexto antes de escribir\n- Genera la voz y mide su duración\nLa revisión automática corrige los errores.",
    keyPoints: [],
  });
  const plan = buildOfflinePlan(brief, fmtPortrait);
  const pointScenes = plan.scenes.filter((scene) => scene.role === "point");
  assert.ok(pointScenes.length >= 3);
  assert.ok(pointScenes.some((scene) => scene.fromContext === true));
});

test("compositor local: plan corto pasa controles y termina en CTA", () => {
  const brief = normalizeBrief(DEMO_BRIEF);
  const plan = buildOfflinePlan(brief, fmtPortrait);
  assert.equal(plan.mode, "short");
  assert.equal(plan.meta.writer, "offline");
  assert.equal(plan.scenes[0].role, "hook");
  assert.equal(plan.scenes[plan.scenes.length - 1].role, "cta");
  assert.equal(plan.scenes.filter((scene) => scene.role === "point").length, 4);
  const evaluation = evaluatePlan(plan, brief, fmtPortrait);
  assert.equal(evaluation.passed, true, JSON.stringify(evaluation.issues));
  assert.ok(plan.scenes.every((scene) => wordCount(scene.voice) <= fmtPortrait.voiceMaxWords));
  assert.ok(plan.scenes.every((scene) => scene.voice.length <= fmtPortrait.voiceMaxChars));
  assert.match(plan.scenes[0].voice, /20 segundos/);
  assert.equal(plan.scenes[plan.scenes.length - 1].body, "@jrgil20");
});

test("compositor local en inglés y formatos alternativos", () => {
  const brief = normalizeBrief({ ...DEMO_BRIEF, language: "en", format: "landscape", duration: 25 });
  const plan = buildOfflinePlan(brief, fmtLandscape);
  assert.equal(plan.language, "en");
  assert.equal(plan.scenes[0].role, "hook");
  assert.match(plan.scenes[0].kicker + plan.scenes[0].voice, /For you|Got 25 seconds|seconds/);
  assert.ok(evaluatePlan(plan, brief, fmtLandscape).passed);
  assert.equal(normalizeLlmPlan, normalizeLlmPlan);
});

test("un brief denso con objetivo corto se comprime de forma determinista", () => {
  const brief = normalizeBrief({ ...DEMO_BRIEF_DENSE, duration: 10 });
  const plan = buildOfflinePlan(brief, fmtPortrait);
  const before = evaluatePlan(plan, brief, fmtPortrait);
  assert.equal(before.passed, false);
  assert.ok(before.issues.some((issue) => issue.code === "DURATION_OVER_TARGET"));
  const revision = revisePlan(plan, brief, before.issues, fmtPortrait);
  assert.equal(revision.changed, true);
  assert.ok(revision.changes.some((change) => ["CONNECTOR_REMOVED", "POINT_DROPPED", "VOICE_SHORTENED"].includes(change.code)));
  const after = evaluatePlan(revision.plan, brief, fmtPortrait);
  assert.equal(after.passed, true, JSON.stringify(after.issues));
  assert.ok(revision.plan.scenes.length < plan.scenes.length);
});

test("normalizeScriptPlan acepta guiones largos, sanea visuales y valida estructura", () => {
  const brief = normalizeBrief({ format: "landscape", duration: 360, tone: "didactico" });
  const longVoice = Array.from({ length: 24 }, (_, i) => `palabra${i + 1}`).join(" ") + ".";
  const raw = {
    title: "Guion largo",
    scenes: [
      { kicker: "Inicio", headline: "Portada", body: "Resumen", voice: longVoice },
      {
        kicker: "Datos",
        headline: "Resultados",
        body: "Hallazgos",
        voice: "El algoritmo explica la mayor parte de la varianza observada en el experimento.",
        visual: {
          type: "metrics",
          items: [
            { value: "79,81 %", label: "varianza explicada por el algoritmo de reemplazo" },
            { value: "20,10 %", label: "varianza explicada por el tamaño de la caché" },
            { value: "valor excesivamente largo que se recorta", label: "x".repeat(80) },
          ],
        },
      },
      {
        kicker: "Cierre",
        headline: "Cierre",
        body: "Fin",
        voice: "En resumen, LRU con dieciséis megas es la mejor recomendación práctica.",
        visual: {
          type: "bars",
          items: [
            { label: "4 MB FIFO", value: 89.47, display: "89,47 ms" },
            { label: "16 MB LRU", value: 49.02, display: "49,02 ms" },
            { label: "16 MB Óptimo", value: 30.06, display: "30,06 ms" },
          ],
        },
      },
    ],
  };
  const plan = normalizeScriptPlan(raw, brief, fmtLandscape);
  assert.equal(plan.mode, "longform");
  assert.equal(plan.scenes.length, 3);
  assert.equal(plan.scenes[0].role, "hook");
  assert.equal(plan.scenes[1].role, "section");
  assert.equal(plan.scenes[2].role, "cta");
  assert.equal(plan.scenes[1].kicker, "Datos");
  assert.equal(plan.scenes[1].visual.type, "metrics");
  assert.equal(plan.scenes[1].visual.items.length, 3);
  assert.ok(plan.scenes[1].visual.items[2].value.length <= 12);
  assert.ok(plan.scenes[1].visual.items[2].label.length <= 46);
  assert.equal(plan.scenes[2].visual.type, "bars");
  assert.equal(plan.scenes[2].visual.items[0].pct, 100);
  assert.ok(plan.scenes[2].visual.items[1].pct > 50 && plan.scenes[2].visual.items[1].pct < 60);
  assert.equal(evaluatePlan(plan, brief, fmtLandscape).passed, true);

  assert.throws(() => normalizeScriptPlan({ scenes: [{ headline: "Solo una" }] }, brief, fmtLandscape), /al menos 2 escenas/);
  assert.throws(() => normalizeScriptPlan({ scenes: [{ voice: "sin titular" }, { headline: "Fin", voice: "fin" }] }, brief, fmtLandscape), /titular/);
  assert.throws(() => normalizeScriptPlan({ scenes: [{ headline: "Inicio" }, { headline: "Fin", voice: "fin" }] }, brief, fmtLandscape), /locución/);
  assert.equal(normalizeScriptPlan(raw, normalizeBrief({ format: "landscape", duration: 20 }), fmtLandscape).mode, "longform", "una voz larga fuerza longform");
});

test("sanitizeVisual descarta visuales inválidos y respeta máximos", () => {
  assert.equal(sanitizeVisual(null), null);
  assert.equal(sanitizeVisual({ type: "metrics", items: [{ value: "1", label: "uno" }] }), null);
  assert.equal(sanitizeVisual({ type: "bars", items: [{ label: "x", value: 1 }] }), null);
  assert.equal(sanitizeVisual({ type: "desconocido" }), null);
  const manyMetrics = sanitizeVisual({
    type: "metrics",
    items: Array.from({ length: 6 }, (_, i) => ({ value: `v${i}`, label: `etiqueta ${i}` })),
  });
  assert.equal(manyMetrics.items.length, 3);
  const bars = sanitizeVisual({
    type: "bars",
    max: 100,
    items: Array.from({ length: 8 }, (_, i) => ({ label: `Barra ${i}`, value: (i + 1) * 10, display: `${(i + 1) * 10} ms` })),
  });
  assert.equal(bars.items.length, 5);
  assert.equal(bars.items[4].pct, 50);
});

test("splitCaptionChunks respeta palabras y caracteres, sin perder texto", () => {
  const short = "Una frase corta de prueba.";
  assert.deepEqual(splitCaptionChunks(short, fmtLandscape), [short]);
  const long = Array.from({ length: 40 }, (_, i) => `palabra${i + 1}`).join(" ") + ".";
  const chunks = splitCaptionChunks(long, fmtLandscape);
  assert.ok(chunks.length >= 4);
  assert.equal(chunks.join(" "), long);
  assert.ok(chunks.every((chunk) => wordCount(chunk) <= fmtLandscape.captionChunkWords + 2));
  assert.ok(chunks.every((chunk) => chunk.length <= fmtLandscape.captionChunkChars + 12));
  const portraitChunks = splitCaptionChunks(long, fmtPortrait);
  assert.ok(portraitChunks.length >= chunks.length, "portrait usa chunks más pequeños");
});

test("splitCaptionChunks equilibra fragmentos y evita una última línea diminuta", () => {
  const closing =
    "En resumen, mejorar el algoritmo de reemplazo y usar LRU con dieciséis megas ofrece la mejor relación práctica entre rendimiento y recursos. El artículo completo, con anexos de mediciones y cálculos, está disponible para su descarga.";
  const chunks = splitCaptionChunks(closing, fmtLandscape);
  assert.ok(chunks.length >= 4);
  assert.equal(chunks.join(" "), closing);
  assert.ok(chunks.every((chunk) => wordCount(chunk) <= fmtLandscape.captionChunkWords));
  assert.ok(chunks.every((chunk) => chunk.length <= fmtLandscape.captionChunkChars));
  const last = chunks[chunks.length - 1];
  assert.ok(wordCount(last) >= 6, `la última línea debe tener palabras suficientes: "${last}"`);
});

test("writePlan usa el guion explícito sin llamar al LLM", async () => {
  const brief = normalizeBrief({ format: "landscape", duration: 60 });
  let called = false;
  const runtime = { llm: { configured: true, label: "LLM (test)", model: "test" }, tools: {} };
  const script = {
    scenes: [
      { headline: "Inicio", voice: "Una voz inicial de prueba." },
      { headline: "Cierre", voice: "Una voz final de prueba." },
    ],
  };
  const plan = await writePlan(brief, runtime, {
    script,
    fetchImpl: async () => {
      called = true;
      throw new Error("no debería llamarse");
    },
  });
  assert.equal(called, false);
  assert.equal(plan.meta.writer, "script");
});

test("writePlan usa el LLM configurado y normaliza su respuesta", async () => {
  const brief = normalizeBrief({ ...DEMO_BRIEF, format: "portrait" });
  const runtime = { llm: { configured: true, label: "LLM (mock)", model: "mock-model", baseUrl: "https://example.test/v1", apiKey: "k" }, tools: {} };
  const llmPlan = {
    title: "Plan del LLM",
    scenes: [
      { role: "hook", kicker: "Inicio", headline: "Gancho del video", body: "Idea central", voice: "Un gancho breve que invita a seguir viendo." },
      { role: "point", kicker: "Punto 01", headline: "Primer punto", body: "Detalle", voice: "Primero, el punto más importante del tema." },
      { role: "cta", kicker: "Cierre", headline: "Cierre", body: "@marca", voice: "Guarda este video y compártelo." },
    ],
  };
  const { fetchImpl, calls } = llmFetch(JSON.stringify(llmPlan));
  const plan = await writePlan(brief, runtime, { fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(plan.meta.writer, "llm");
  assert.equal(plan.meta.writerLabel, "LLM (mock-model)");
  assert.equal(plan.scenes.length, 3);
  assert.equal(plan.scenes[1].kicker, "Punto 01");
  assert.equal(evaluatePlan(plan, brief, fmtPortrait).passed, true);
});

test("writePlan cae al compositor local si el LLM falla", async () => {
  const brief = normalizeBrief(DEMO_BRIEF);
  const runtime = { llm: { configured: true, label: "LLM (mock)", model: "mock-model", baseUrl: "https://example.test/v1", apiKey: "k" }, tools: {} };
  const events = [];
  const fetchImpl = async () => ({ ok: false, status: 401, text: async () => "unauthorized" });
  const plan = await writePlan(brief, runtime, { fetchImpl, onEvent: (event) => events.push(event) });
  assert.equal(plan.meta.writer, "offline");
  assert.match(plan.meta.fallbackFromLlmError, /HTTP 401/);
  assert.ok(events.some((event) => event.type === "warning"));
});

test("writePlan: un LLM forzado se detiene en vez de usar el compositor local", async () => {
  const brief = normalizeBrief(DEMO_BRIEF);
  const llm = { configured: true, scriptwriterMode: "llm", label: "LLM (mock)", model: "m", baseUrl: "https://example.test/v1", apiKey: "k" };
  const fetchImpl = async () => new Response("no", { status: 401 });
  await assert.rejects(writePlan(brief, { llm, env: {}, tools: {} }, { fetchImpl }), /forzado.*401/);
  await assert.rejects(writePlan(brief, { llm: { ...llm, configured: false }, env: {}, tools: {} }, { fetchImpl }), /falta su dirección/);
  assert.equal((await writePlan(brief, { llm, env: {}, tools: {} }, { fetchImpl, useLlm: false })).meta.writer, "offline");
});

test("writePlan: un servidor ocupado se reintenta una vez; una clave incorrecta, ninguna", async () => {
  const brief = normalizeBrief(DEMO_BRIEF);
  const runtime = { llm: { configured: true, scriptwriterMode: "auto", label: "LLM (mock)", model: "m", baseUrl: "https://example.test/v1", apiKey: "k" }, env: {}, tools: {} };
  for (const [status, expected] of [[503, 2], [429, 2], [401, 1]]) {
    let calls = 0;
    const plan = await writePlan(brief, runtime, { retryDelayMs: 1, fetchImpl: async () => { calls += 1; return new Response("no", { status }); } });
    assert.deepEqual([calls, plan.meta.writer], [expected, "offline"], String(status));
  }
});

test("normalizeLlmPlan rechaza planes incompletos", () => {
  const brief = normalizeBrief(DEMO_BRIEF);
  assert.throws(() => normalizeLlmPlan({ scenes: [] }, brief, fmtPortrait), /al menos 3 escenas/);
  assert.throws(() => normalizeLlmPlan({ scenes: [{ headline: "A", voice: "b" }] }, brief, fmtPortrait), /al menos 3 escenas/);
  assert.throws(
    () =>
      normalizeLlmPlan(
        { scenes: [{ headline: "A", voice: "b" }, { headline: "B", voice: "c" }, { headline: "", voice: "d" }] },
        brief,
        fmtPortrait,
      ),
    /titular/,
  );
  const plan = normalizeLlmPlan(
    {
      scenes: [
        { headline: "Hook", voice: "Voz del hook." },
        { headline: "Punto", voice: "Voz del punto." },
        { headline: "Cierre", voice: "Voz del cierre." },
      ],
    },
    brief,
    fmtPortrait,
  );
  assert.equal(plan.scenes[0].role, "hook");
  assert.equal(plan.scenes[1].role, "point");
  assert.equal(plan.scenes[2].role, "cta");
  assert.equal(plan.scenes[1].kicker, "Punto 01");
});

test("buildCompositionFiles genera un proyecto HyperFrames autocontenido y seguro", () => {
  const brief = normalizeBrief({ ...DEMO_BRIEF, format: "landscape", title: "Tema <script>alert(1)</script>", duration: 60 });
  const fmt = fmtLandscape;
  const longVoice = "El algoritmo de reemplazo explica la mayor parte de la varianza; la caché explica el resto y la interacción es pequeña.";
  const sceneBase = [
    {
      id: "s1",
      role: "hook",
      kicker: "Inicio",
      headline: "Titular <b>con HTML</b>",
      body: "Cuerpo con & símbolos",
      voice: longVoice,
      visual: {
        type: "metrics",
        items: [
          { value: "79,81 %", label: "varianza explicada por el algoritmo de reemplazo" },
          { value: "20,10 %", label: "varianza explicada por el tamaño de la caché" },
        ],
      },
    },
    {
      id: "s2",
      role: "cta",
      kicker: "Cierre",
      headline: "Cierre final",
      body: "@marca",
      voice: "Cierra con una llamada a la acción breve.",
      visual: {
        type: "bars",
        items: [
          { label: "4 MB FIFO", value: 89.47, display: "89,47 ms", pct: 100 },
          { label: "16 MB LRU", value: 49.02, display: "49,02 ms", pct: 54.8 },
        ],
      },
    },
  ];
  const plan = { version: 1, mode: "longform", title: "Demo", language: "es", scenes: sceneBase, meta: {} };
  const timeline = {
    totalDuration: 14.5,
    fps: 30,
    hasAudio: true,
    scenes: [
      { ...sceneBase[0], index: 0, number: 1, start: 0, duration: 7.25, end: 7.25, audioDuration: 6.8, hasAudio: true, audioRelPath: "assets/audio/s1.wav", caption: longVoice },
      { ...sceneBase[1], index: 1, number: 2, start: 7.25, duration: 7.25, end: 14.5, audioDuration: 6.7, hasAudio: true, audioRelPath: "assets/audio/s2.wav", caption: sceneBase[1].voice },
    ],
  };
  const palette = {
    styleId: "nocturno",
    label: "Nocturno",
    ground: "#0b1020",
    groundAlt: "#141c38",
    surface: "#080d1e",
    text: "#f8fafc",
    muted: "#cbd5e1",
    accent: "#8b6cff",
    accentInk: "#0b1020",
    captionText: "#ffffff",
    dark: true,
    adjustments: [],
  };
  const files = buildCompositionFiles({ brief, plan, timeline, palette, format: fmt, state: { density: 0 }, projectId: "demo" });
  const index = files["index.html"];
  assert.ok(index.startsWith("<!doctype html>"));
  assert.ok(index.includes('data-composition-id="contextreel"'));
  assert.ok(index.includes('data-duration="14.5"'));
  assert.ok(index.includes('data-width="1280"'));
  assert.ok(index.includes('src="assets/gsap.min.js"'));
  assert.ok(!/<script[^>]+src="https?:/.test(index), "sin scripts remotos");
  assert.ok(!/<link[^>]+href="https?:/.test(index), "sin fuentes o estilos remotos");
  assert.ok(!index.includes("cdn.jsdelivr") && !index.includes("fonts.googleapis"));
  assert.equal((index.match(/<audio /g) || []).length, 2);
  assert.ok(index.includes('src="assets/audio/s1.wav" data-start="0" data-duration="6.8"'));
  assert.ok(index.includes('data-composition-src="compositions/s1.html"'));
  assert.ok(files["hyperframes.json"] && files["meta.json"]);
  assert.equal(files["meta.json"].includes('"density": 0'), true);

  const s1 = files["compositions/s1.html"];
  assert.ok(s1.startsWith("<template>"));
  assert.ok(s1.includes('id="scene-s1"'));
  assert.ok(s1.includes("Titular &lt;b&gt;con HTML&lt;/b&gt;"), "el HTML del usuario se escapa");
  assert.ok(!s1.includes("<b>con HTML</b>"));
  assert.ok(s1.includes("main has-visual"));
  assert.ok(s1.includes("metric-card"));
  assert.ok(s1.includes("caption-zone is-chunked"), "una voz larga usa subtítulos por fragmentos");
  assert.ok(s1.includes("cap-chunk"));
  assert.ok(s1.includes("tl.set(\"#s1-cap-1\""));
  assert.ok(s1.includes("visibility"));
  assert.ok(s1.includes("Titular &lt;b&gt;") || s1.includes("&lt;b&gt;"));
  assert.ok(s1.includes('window.__timelines["s1"] = tl'));

  const s2 = files["compositions/s2.html"];
  assert.ok(s2.includes("bar-fill"));
  assert.ok(s2.includes('id="s2-bar-1"'));
  assert.ok(s2.includes("width:100%"));
  assert.ok(s2.includes("scaleX: 0"));
  assert.ok(!s2.includes("is-chunked"), "una voz corta usa un solo subtítulo");
  assert.ok(s2.includes("anim-cap"));

  assert.ok(index.includes('data-density="0"'));
  assert.deepEqual(Object.keys(files).sort(), ["compositions/s1.html", "compositions/s2.html", "hyperframes.json", "index.html", "meta.json"]);
});

test("buildCompositionFiles omite audio si el video es silencioso y respeta densidad", () => {
  const brief = normalizeBrief(DEMO_BRIEF);
  const plan = buildOfflinePlan(brief, fmtPortrait);
  const timeline = {
    totalDuration: 9,
    fps: 30,
    hasAudio: false,
    scenes: plan.scenes.slice(0, 2).map((scene, index) => ({
      ...scene,
      index,
      number: index + 1,
      start: index * 4.5,
      duration: 4.5,
      end: (index + 1) * 4.5,
      audioDuration: 0,
      hasAudio: false,
      audioRelPath: null,
      caption: scene.voice,
    })),
  };
  timeline.totalDuration = timeline.scenes[timeline.scenes.length - 1].end;
  const palette = { styleId: "nocturno", label: "Nocturno", ground: "#0b1020", groundAlt: "#141c38", surface: "#080d1e", text: "#f8fafc", muted: "#cbd5e1", accent: "#8b6cff", accentInk: "#0b1020", captionText: "#ffffff", dark: true };
  const files = buildCompositionFiles({ brief, plan, timeline, palette, format: fmtPortrait, state: { density: 2 }, projectId: "silent" });
  assert.ok(!files["index.html"].includes("<audio"));
  assert.ok(files["index.html"].includes('data-density="2"'));
  assert.ok(files["index.html"].includes("html[data-density=\"2\"] .body { display: none; }"));
  assert.ok(!files["compositions/s1.html"].includes("main has-visual"), "portrait no usa paneles de datos");
});
