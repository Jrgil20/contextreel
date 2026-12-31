import { defineScene } from "./define.js";

/** SoftCloseScene: a goodbye that slowly goes dark. No button and nothing to press. */
export default defineScene({
  id: "soft-close",
  composition: "farewell",
  kind: "ending",
  seconds: 4,
  tail: 1.2,
  voiced: true,
  moods: { technical: 0.1, editorial: 1, hype: 0.1, minimal: 1 },
  plan(ctx, out) {
    const { main, unit: U, W, H } = ctx;
    const box = { ...main, y: main.y + main.h * 0.1, h: main.h * 0.52 };
    out.poster = ctx.headline(box, { poster: false, align: "center", valign: "middle", maxLines: 4, maxSize: Math.min(W, H) * 0.15 });
    const below = main.y + main.h * 0.68;
    if (!ctx.said) out.said = ctx.speak({ x: main.x + main.w * 0.1, y: below, w: main.w * 0.8, h: main.h * 0.16 }, { role: "body", max: 32 * U, maxLines: 3, align: "center", valign: "top" });
    if (ctx.handle) out.sign = ctx.type.text(ctx.handle, { x: main.x, y: main.y + main.h - 44 * U, w: main.w, h: 44 * U }, "body", { max: 32 * U, maxLines: 1, align: "center" });
    out.signAt = Math.min(ctx.E - 1.6, ctx.S + 1.5);
  },
  draw(scene, box, kit) {
    const page = kit.el(box, "full");
    kit.words(page, scene, scene.poster.words);
    if (scene.said) kit.speech(page, scene, scene.said.words, { mode: "reveal", role: "body", color: scene.tone.muted });
    if (scene.sign) {
      const sign = kit.text(page, scene.sign, scene.tone.muted);
      kit.tl.set(sign, { opacity: 0 }, 0);
      kit.from(sign, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "none" }, scene.signAt);
    }
    kit.tl.to(page, { opacity: 0, duration: 0.6, ease: "power1.in" }, scene.end - 0.62);
  },
});
