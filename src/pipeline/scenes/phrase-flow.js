import { defineScene } from "./define.js";

/** PhraseFlowScene: the spoken words fill the screen, one phrase at a time. Nothing else on it. */
export default defineScene({
  id: "phrase-flow",
  composition: "full-bleed",
  kind: "story",
  seconds: 2.5,
  tail: 0.6,
  voiced: true,
  hidesHeadline: true,
  moods: { technical: 0.1, editorial: 1, hype: 0.4, minimal: 0.9 },
  plan(ctx, out) {
    const { main, W, H } = ctx;
    const passages = ctx.passages(6);
    out.poster = { words: [] };
    out.passages = passages.map((passage, i) => ({
      words: ctx.speak(main, { role: "display", list: passage, max: Math.min(W, H) * (ctx.theme.typography.uppercase ? 0.3 : 0.19), maxLines: 5, valign: "middle" }).words,
      from: i ? passage[0].start - 0.1 : ctx.S,
      until: i < passages.length - 1 ? passages[i + 1][0].start - 0.1 : ctx.E,
    }));
  },
  draw(scene, box, kit) {
    const { tl } = kit;
    scene.passages.forEach((passage, i) => {
      const layer = kit.el(box, "full");
      kit.words(layer, { ...scene, index: i ? 1 : scene.index, end: passage.until }, passage.words, { plain: true });
      if (i < scene.passages.length - 1) {
        const fade = kit.M.curve === "steps" ? 0 : Math.min(0.28, (passage.until - passage.from) * 0.25);
        if (fade) tl.to(layer, { opacity: 0, duration: fade, ease: "power1.in" }, passage.until - fade);
        else tl.set(layer, { opacity: 0 }, passage.until);
      }
    });
  },
});
