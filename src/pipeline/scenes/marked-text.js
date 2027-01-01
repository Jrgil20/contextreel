import { defineScene } from "./define.js";

/** MarkedTextScene: a page of text where a marker highlights the key phrase as it is read. */
export default defineScene({
  id: "marked-text",
  composition: "page",
  kind: "essay",
  seconds: 3,
  tail: 0.5,
  voiced: true,
  moods: { technical: 0.4, editorial: 1, hype: 0.4, minimal: 0.7 },
  plan(ctx, out) {
    const { main, unit: U, type } = ctx;
    out.poster = { words: [] };
    const titleH = ctx.said ? 0 : 70 * U;
    if (titleH) out.title = type.text(ctx.shown.join(" "), { x: main.x, y: main.y, w: main.w * 0.8, h: titleH }, "body", { max: 28 * U, maxLines: 2 });
    const y = main.y + (titleH ? titleH + main.h * 0.08 : main.h * 0.1);
    out.said = ctx.speak({ x: main.x, y, w: main.w, h: main.y + main.h - y }, { role: "display", max: 82 * U, maxLines: 9, align: "left", valign: "top", mark: true });
  },
  draw(scene, box, kit) {
    const tone = scene.tone;
    if (scene.title) kit.text(box, scene.title, tone.hot);
    const layer = kit.ignore(kit.el(box, "full"));
    for (const word of scene.said.words) {
      if (!word.marked) continue;
      const stripe = kit.el(layer, "plate", { left: word.x - 4 * kit.U, top: word.y + word.base - word.cap * 1.14, width: word.w + 4 * kit.U + (word.reach || 8 * kit.U), height: word.cap * 1.42, background: tone.hot, transformOrigin: "0 50%" });
      kit.tl.set(stripe, { scaleX: 0 }, 0);
      kit.from(stripe, { scaleX: 0 }, { scaleX: 1, duration: 0.24, ease: "none" }, word.at);
    }
    kit.speech(box, scene, scene.said.words, { mode: "light", role: "display" });
  },
});
