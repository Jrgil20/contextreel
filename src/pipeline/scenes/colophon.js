import { defineScene } from "./define.js";

/** ColophonScene: the last page of an essay. A sober signature, without buttons. */
export default defineScene({
  id: "colophon",
  composition: "colophon",
  kind: "ending",
  seconds: 3.5,
  tail: 0.8,
  voiced: true,
  moods: { technical: 0.3, editorial: 1, hype: 0.3, minimal: 0.8 },
  plan(ctx, out) {
    const { main, unit: U, type } = ctx;
    const foot = 96 * U;
    const y = main.y + main.h - foot;
    out.poster = ctx.headline({ ...main, h: main.h * 0.5 }, { poster: false, align: "left", valign: "top", maxLines: 5, maxSize: 92 * U });
    if (!ctx.said) out.said = ctx.speak({ x: main.x, y: main.y + main.h * 0.56, w: main.w * 0.86, h: main.h * 0.22 }, { role: "body", max: 34 * U, maxLines: 4, align: "left", valign: "top" });
    out.rule = { x: main.x, y, w: main.w };
    const half = main.w / 2 - 12 * U;
    out.sign = [ctx.brand, ctx.handle].filter(Boolean).map((text, i) => type.text(text, { x: main.x + i * (half + 24 * U), y: y + 24 * U, w: half, h: 60 * U }, "body", { max: 30 * U, maxLines: 2 }));
    out.signAt = Math.min(ctx.E - 1.4, ctx.S + 1.1);
  },
  draw(scene, box, kit) {
    const tone = scene.tone;
    kit.words(box, scene, scene.poster.words);
    if (scene.said) kit.speech(box, scene, scene.said.words, { mode: "light", role: "body" });
    const rule = kit.ignore(kit.el(box, "plate", { left: scene.rule.x, top: scene.rule.y, width: scene.rule.w, height: 3 * kit.U, background: tone.fg, transformOrigin: "0 50%" }));
    kit.tl.set(rule, { scaleX: 0 }, 0);
    kit.from(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: "power3.inOut" }, scene.signAt - 0.3);
    scene.sign.forEach((line, i) => kit.appear(kit.text(box, line, i ? tone.hot : tone.fg), scene.signAt + i * 0.15, { distance: 20 }));
  },
});
