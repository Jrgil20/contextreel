import { defineScene } from "./define.js";

/** BreathScene: the word that matters, alone and still, with the sentence far below it. */
export default defineScene({
  id: "breath",
  composition: "single-word",
  kind: "story",
  seconds: 3,
  tail: 1.1,
  voiced: true,
  moods: { technical: 0.1, editorial: 1, hype: 0.3, minimal: 0.9 },
  plan(ctx, out) {
    const { main, unit: U, W, H } = ctx;
    const word = ctx.keyWord();
    const small = main.h * 0.16;
    out.poster = { words: [] };
    out.key = ctx.speak({ ...main, h: main.h - small - 60 * U }, { role: "display", list: [word], max: Math.min(W, H) * (ctx.theme.typography.uppercase ? 0.4 : 0.3), maxLines: 1, valign: "middle", hot: true }).words;
    const said = ctx.spoken.length > 1 ? ctx.speak({ x: main.x, y: main.y + main.h - small, w: main.w, h: small }, { role: "body", max: 32 * U, maxLines: 3, valign: "bottom" }) : null;
    if (said) out.said = said;
    out.hold = Math.max(0.2, ctx.E - out.key[0].at - 0.3);
  },
  draw(scene, box, kit) {
    const key = kit.el(box, "full");
    kit.words(key, scene, scene.key, { plain: true });
    kit.from(key, { scale: 1 }, { scale: 1.05, duration: scene.hold, ease: "none" }, scene.key[0].at + 0.2);
    if (scene.said) kit.speech(box, scene, scene.said.words, { mode: "reveal", role: "body", color: scene.tone.muted });
  },
});
