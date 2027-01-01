import { defineScene, phrasesOf } from "./define.js";

/** VersesScene: phrases that stay on screen like the lines of a poem; the past ones fade back. */
export default defineScene({
  id: "verses",
  composition: "stanza",
  kind: "story",
  seconds: 3,
  tail: 0.9,
  voiced: true,
  hidesHeadline: true,
  moods: { technical: 0.1, editorial: 1, hype: 0.2, minimal: 0.8 },
  derive(scene) {
    const count = phrasesOf(scene.voice).length;
    return count >= 2 && count <= 5 ? {} : null;
  },
  plan(ctx, out) {
    const { main, unit: U } = ctx;
    const passages = ctx.passages(9);
    const rowH = Math.min(main.h / passages.length, 190 * U);
    const top = main.y + (main.h - rowH * passages.length) * 0.4;
    const place = (max) => passages.map((list, i) => ctx.speak({ x: main.x, y: top + rowH * i, w: main.w * 0.94, h: rowH * 0.84 }, { role: "display", list, max, maxLines: 2, align: "left", valign: "top" }));
    // Every line has the size of the longest one.
    const size = Math.min(...place(74 * U).map((line) => line.words[0].size));
    out.poster = { words: [] };
    out.lines = place(size).map((line, i) => ({ words: line.words, from: passages[i][0].start, until: i < passages.length - 1 ? passages[i + 1][0].start : null }));
  },
  draw(scene, box, kit) {
    const tone = scene.tone;
    for (const line of scene.lines) {
      const nodes = kit.speech(box, scene, line.words, { mode: "reveal", role: "display" });
      if (line.until !== null) kit.tl.to(nodes, { color: tone.muted, duration: 0.4, ease: "none" }, line.until);
    }
  },
});
