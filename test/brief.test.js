import test from "node:test";
import assert from "node:assert/strict";
import { normalizeBrief, formatToSpec, FORMATS, MAX_KEY_POINTS, DEMO_BRIEF } from "../src/pipeline/brief.js";

test("normalizeBrief aplica valores por defecto razonables", () => {
  const brief = normalizeBrief({});
  assert.equal(brief.language, "es");
  assert.equal(brief.format, "portrait");
  assert.equal(brief.duration, 20);
  assert.equal(brief.resolution, "720p");
  assert.equal(brief.tone, "cercano");
  assert.equal(brief.voice, "auto");
  assert.equal(brief.title, "Tu idea, explicada en video");
  assert.equal(brief.brand.name, "ContextReel");
  assert.equal(brief.brand.background, null);
  assert.equal(brief.brand.accent, null);
});

test("normalizeBrief limita duración, puntos clave y resolución", () => {
  const brief = normalizeBrief({
    title: "  Hola   mundo  ",
    duration: 999,
    resolution: "4k",
    format: "inexistente",
    tone: "raro",
    keyPoints: ["Uno | detalle", "Dos", "Uno | detalle", "Tres", "Cuatro", "Cinco", "Seis"],
  });
  assert.equal(brief.duration, 420);
  assert.equal(brief.resolution, "720p");
  assert.equal(brief.format, "portrait");
  assert.equal(brief.tone, "cercano");
  assert.equal(brief.title, "Hola mundo");
  assert.equal(brief.keyPoints.length, MAX_KEY_POINTS);
  assert.deepEqual(brief.keyPoints, ["Uno | detalle", "Dos", "Tres", "Cuatro", "Cinco"]);
  assert.equal(normalizeBrief({ duration: 2 }).duration, 8);
  assert.equal(normalizeBrief({ duration: "no-es-numero" }).duration, 20);
  assert.equal(normalizeBrief({ resolution: "1080p" }).resolution, "1080p");
  assert.equal(normalizeBrief({ format: "landscape", language: "en" }).language, "en");
});

test("normalizeBrief acepta keyPoints como texto con saltos de línea", () => {
  const brief = normalizeBrief({ keyPoints: "Primero | a\n\nSegundo\n Tercero " });
  assert.deepEqual(brief.keyPoints, ["Primero | a", "Segundo", "Tercero"]);
});

test("normalizeBrief normaliza marca, handle y colores propios", () => {
  const defaultColors = normalizeBrief({
    brand: { name: "Mi Marca", handle: "micuenta", background: "#112233", accent: "#ff0000" },
  });
  assert.equal(defaultColors.brand.handle, "@micuenta");
  assert.equal(defaultColors.brand.name, "Mi Marca");
  assert.equal(defaultColors.brand.background, null, "sin useCustomColors no se aplican colores");
  assert.equal(defaultColors.brand.accent, null);

  const custom = normalizeBrief({
    brand: {
      handle: "@ya-tiene-arroba",
      useCustomColors: true,
      background: "#AbCdEf",
      accent: "no-es-color",
    },
  });
  assert.equal(custom.brand.handle, "@ya-tiene-arroba");
  assert.equal(custom.brand.name, "ya-tiene-arroba");
  assert.equal(custom.brand.background, "#abcdef");
  assert.equal(custom.brand.accent, null, "un color inválido se ignora");

  const onlyHandle = normalizeBrief({ brand: { handle: "solo_handle" } });
  assert.equal(onlyHandle.brand.name, "solo_handle");
});

test("formatToSpec devuelve las dimensiones y límites esperados", () => {
  assert.equal(FORMATS.portrait.width, 720);
  assert.equal(FORMATS.portrait.height, 1280);
  assert.equal(FORMATS.landscape.width, 1280);
  assert.equal(FORMATS.square.height, 720);
  assert.equal(formatToSpec("landscape").id, "landscape");
  assert.equal(formatToSpec("desconocido").id, "portrait");
  assert.ok(FORMATS.portrait.longVoiceMaxWords > FORMATS.portrait.voiceMaxWords);
  assert.ok(FORMATS.landscape.kickerMax >= 29, "la etiqueta académica de ejemplo debe caber");
});

test("DEMO_BRIEF es un brief válido y completo", () => {
  const brief = normalizeBrief(DEMO_BRIEF);
  assert.equal(brief.format, "portrait");
  assert.equal(brief.duration, 20);
  assert.equal(brief.keyPoints.length, 4);
  assert.equal(brief.brand.handle, "@jrgil20");
});
