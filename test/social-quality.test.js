import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { DEMO_BRIEF, FORMATS, normalizeBrief } from "../src/pipeline/brief.js";
import { buildCompositionFiles, splitCaptionChunks } from "../src/pipeline/composition.js";
import { buildTimeline } from "../src/pipeline/audio.js";
import { respellForVoice } from "../src/pipeline/pronunciation.js";
import { computePalette, isDanglingWord, normalizeCheckReport, planVisualRepairs, shortenText } from "../src/pipeline/quality.js";
import { buildOfflinePlan, normalizeScriptPlan, sanitizeVisual } from "../src/pipeline/scriptwriter.js";
import { SOCIAL_PRESETS } from "../src/pipeline/social-presets.js";
import { failAbandoned, isAbandoned, projectPaths, readStoredProject } from "../src/pipeline/store.js";

test("compositor local: la voz explica el punto y vuelve al titular solo si no cabe en el tiempo", () => {
  const long = buildOfflinePlan(normalizeBrief({ ...DEMO_BRIEF, duration: 45 }));
  const points = long.scenes.filter((scene) => scene.role === "point");
  assert.equal(points[0].voice, "Tema, audiencia, puntos clave y marca alimentan guion, voz y escenas.");
  assert.ok(points.every((scene) => !scene.voice.toLowerCase().includes(scene.headline.toLowerCase())));
  const short = buildOfflinePlan(normalizeBrief({ ...DEMO_BRIEF, duration: 12 })).scenes.filter((scene) => scene.role === "point");
  assert.equal(short.length, 4, "acortar la voz no quita puntos");
  assert.ok(short.some((scene) => scene.connector));
  assert.match(long.scenes[0].voice, /\? Videos con/);
  assert.match(buildOfflinePlan(normalizeBrief({ ...DEMO_BRIEF, format: "square" })).scenes[0].voice, /sin ir prompt a prompt\.$/);
});

test("subtítulos: no terminan en palabras de enlace", () => {
  for (const text of [
    "¿Tienes 20 segundos? Videos con contexto, sin ir prompt a prompt.",
    "Clonas el repositorio, ejecutas el instalador, y listo en Claude Code.",
  ]) {
    const chunks = splitCaptionChunks(text, { ...FORMATS.portrait, captionChunkWords: 6, captionChunkChars: 38 });
    assert.equal(chunks.join(" "), text);
    for (const chunk of chunks.slice(0, -1)) assert.ok(!isDanglingWord(chunk.split(" ").pop()), chunk);
  }
  assert.equal(shortenText("Pides, y se activa sola", 14), "Pides");
  assert.equal(shortenText("Todas mis skills en un solo repo", 24), "Todas mis skills");
});

test("márgenes: un aviso de zona segura no recorta el texto y solo cuenta la red elegida", () => {
  const brief = normalizeBrief({ ...DEMO_BRIEF, preset: "tiktok" });
  const plan = buildOfflinePlan(brief);
  const finding = (labels) => ({ code: "outside_safe_zone", severity: "warning", selector: "#host-s1", message: `<h1> is outside the safe area: ${labels}.` });
  const report = { ok: true, layout: { ok: true, findings: [finding("Instagram Reels (top edge)"), finding("TikTok (left edge)")] } };
  const evaluated = normalizeCheckReport(report, SOCIAL_PRESETS.tiktok);
  assert.equal(evaluated.findings.length, 1);
  assert.equal(normalizeCheckReport(report).findings.length, 2);
  const repair = planVisualRepairs(evaluated, {}, { plan, brief });
  assert.deepEqual(repair.plan.scenes, plan.scenes);
  assert.equal(repair.changes.length, 0);
});

test("márgenes: TikTok, Reels y Shorts respetan las zonas que comprueba HyperFrames", () => {
  // Clear box of each network on a 720x1280 frame: left, top, right, bottom.
  const boxes = { tiktok: [80, 160, 520, 840], "instagram-reels": [43, 179, 677, 832], "youtube-shorts": [32, 192, 592, 832] };
  for (const [id, [left, top, right, bottom]] of Object.entries(boxes)) {
    const px = SOCIAL_PRESETS[id].safeZonePx["720p"];
    assert.ok(px.left >= left && px.top >= top && 720 - px.right <= right && 1280 - px.bottom <= bottom, id);
  }
});

test("panel de terminal: se sanea, escapa HTML y anima cada línea", () => {
  const visual = sanitizeVisual({ type: "terminal", title: "bash", lines: ["$ ./install.sh", "<b>listo</b>", "", "x".repeat(90), 1, 2, 3, 4] });
  assert.equal(visual.items.length, 5);
  assert.ok(visual.items.every((item) => item.text.length <= 40));
  assert.deepEqual(visual.items.map((item) => item.command), [true, false, false, false, false]);
  assert.equal(sanitizeVisual({ type: "terminal", lines: [] }), null);
  assert.equal(sanitizeVisual({ type: "terminal", lines: "rm" }), null);
  const brief = normalizeBrief({ title: "Tema", preset: "tiktok", duration: 20 });
  const plan = normalizeScriptPlan({ scenes: [{ headline: "Uno", voice: "Una voz de prueba.", visual: { type: "terminal", lines: ["$ ls", "<b>x</b>"] } }, { headline: "Dos", voice: "Otra voz de prueba." }] }, brief);
  const files = buildCompositionFiles({ brief, plan, timeline: buildTimeline(plan, null, brief, FORMATS.portrait), palette: computePalette(brief), format: FORMATS.portrait });
  assert.match(files["compositions/s1.html"], /terminal-line is-command" id="s1-line-1">\$ ls</);
  assert.match(files["compositions/s1.html"], /&lt;b&gt;x/);
});

test("pronunciación: solo cambia palabras completas en español y admite las del brief", () => {
  assert.equal(respellForVoice("Claude Code activa skills, no escribas scripting.", { language: "es" }), "clod coud activa eskils, no escribas scripting.");
  assert.equal(respellForVoice("Claude Code", { language: "en" }), "Claude Code");
  const brief = normalizeBrief({ title: "T", pronunciation: { Vaka: "Baca", "C++": "ce más más", vacío: "", constructor: "k" } });
  assert.deepEqual(brief.pronunciation, { Vaka: "Baca", "C++": "ce más más", constructor: "k" });
  assert.equal(respellForVoice("VAKA usa C++ y vakas.", brief), "Baca usa ce más más y vakas.");
  assert.equal(normalizeBrief({ title: "T", pronunciation: ["x"] }).pronunciation, undefined);
});

test("estudio: distingue un video en curso de otro proceso de uno abandonado", async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "contextreel-pid-"));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
  await once(child, "spawn");
  const project = { id: "proyecto-1", status: "running", pid: child.pid };
  assert.equal(isAbandoned(project), false);
  child.kill();
  await once(child, "exit");
  assert.equal(isAbandoned(project), true);
  assert.equal(isAbandoned({ ...project, pid: process.pid }), true);
  assert.equal(isAbandoned({ ...project, pid: undefined }), true);
  assert.equal(isAbandoned({ ...project, status: "completed" }), false);
  fs.mkdirSync(projectPaths({ dataDir }, "proyecto-1").dir, { recursive: true });
  failAbandoned({ dataDir }, project);
  assert.equal(readStoredProject({ dataDir }, "proyecto-1").status, "failed");
});
