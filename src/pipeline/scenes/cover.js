import { defineScene } from "./define.js";

/** CoverScene: the front page of a magazine, with its name on top and the headline at the foot. */
export default defineScene({
  id: "cover",
  composition: "cover",
  kind: "essay",
  seconds: 3,
  tail: 0.4,
  voiced: true,
  moods: { technical: 0.2, editorial: 1, hype: 0.5, minimal: 0.6 },
  plan(ctx, out) {
    const { main, unit: U, type } = ctx;
    const mast = 92 * U;
    out.mast = type.text(ctx.brand, { x: main.x, y: main.y, w: main.w * 0.72, h: mast }, "display", { max: 64 * U, maxLines: 1, valign: "middle" });
    out.rules = [main.y + mast + 6 * U, main.y + mast + 14 * U].map((y, i) => ({ x: main.x, y, w: main.w, h: (i ? 1.5 : 5) * U }));
    const foot = ctx.said ? 0 : main.h * 0.2;
    const top = main.y + mast + 50 * U;
    out.poster = ctx.headline({ x: main.x, y: top, w: main.w, h: main.y + main.h - top - foot - (foot ? 30 * U : 0) }, { poster: false, align: "left", valign: "bottom", maxLines: 6, maxSize: 132 * U });
    if (foot) out.said = ctx.speak({ x: main.x, y: main.y + main.h - foot, w: main.w * 0.86, h: foot }, { role: "body", max: 34 * U, maxLines: 4, align: "left", valign: "top" });
  },
  draw(scene, box, kit) {
    const tone = scene.tone;
    kit.text(box, scene.mast, tone.fg);
    for (const rule of scene.rules) kit.ignore(kit.el(box, "plate", { left: rule.x, top: rule.y, width: rule.w, height: rule.h, background: tone.fg }));
    kit.words(box, scene, scene.poster.words);
    if (scene.said) kit.speech(box, scene, scene.said.words, { mode: "light", role: "body" });
  },
});
