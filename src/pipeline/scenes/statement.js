import { defineScene } from "./define.js";

/** MinimalStatementScene: one sentence and a lot of air. */
export default defineScene({
  id: "statement",
  composition: "centered",
  kind: "body",
  moods: { technical: 0.3, editorial: 1, hype: 0.3, minimal: 1 },
  plan(ctx, out) {
    const { main, unit: U } = ctx;
    const center = ctx.theme.typography.align === "center";
    const inset = ctx.portrait ? 0.92 : 0.74;
    const box = { x: center ? main.x + (main.w * (1 - inset)) / 2 : main.x, y: main.y + main.h * 0.12, w: main.w * inset, h: main.h * 0.7 };
    out.poster = ctx.headline(box, { poster: false, maxSize: Math.min(ctx.W, ctx.H) * (ctx.theme.typography.uppercase ? 0.2 : 0.135), maxLines: 6 });
    out.rule = { x: center ? main.x + main.w / 2 - 34 * U : main.x, y: out.poster.top - 46 * U, w: 68 * U };
    ctx.hits(out.poster.words, 0.25);
  },
  draw(scene, box, kit) {
    const rule = kit.ignore(kit.el(box, "plate", { left: scene.rule.x, top: scene.rule.y, width: scene.rule.w, height: 6 * kit.U, background: scene.tone.hot, transformOrigin: kit.T.typography.align === "center" ? "50% 50%" : "0 50%" }));
    kit.from(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.inOut" }, scene.start + 0.05);
    kit.words(box, scene, scene.poster.words);
  },
});
