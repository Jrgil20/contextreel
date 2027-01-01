import { defineScene, readClip } from "./define.js";

/** FootageScene: the recording fills the screen and the headline sits on its darkened edge. */
export default defineScene({
  id: "footage",
  composition: "footage",
  kind: "body",
  seconds: 2.4,
  // A subtitle box would cover what the recording shows: the headline carries the message.
  voiced: true,
  moods: { technical: 0.5, editorial: 0.9, hype: 0.9, minimal: 0.6 },
  sanitize: (raw) => readClip(raw, "footage"),
  derive: () => null,
  plan(ctx, out) {
    const { main, unit: U, H, W } = ctx;
    out.poster = ctx.headline({ ...main, h: main.h * 0.34 }, { poster: false, maxLines: 3, valign: "top", maxSize: 92 * U });
    ctx.hits(out.poster.words, 0.3);
    const bottom = out.poster.words.reduce((low, word) => Math.max(low, word.y + word.size), 0);
    out.shade = { h: Math.min(H, bottom + 150 * U), solid: Math.min(0.9, (bottom + 10 * U) / Math.min(H, bottom + 150 * U)) };
    out.film = ctx.media?.files.length || 0;
    out.full = { x: 0, y: 0, w: W, h: H };
  },
  draw(scene, box, kit) {
    kit.film(box, scene, scene.full);
    const { bg } = scene.tone;
    kit.ignore(kit.el(box, "plate", { left: 0, top: 0, width: kit.W, height: scene.shade.h, background: `linear-gradient(${kit.alpha(bg, 0.94)}, ${kit.alpha(bg, 0.86)} ${Math.round(scene.shade.solid * 100)}%, ${kit.alpha(bg, 0)})` }));
    kit.words(box, scene, scene.poster.words);
  },
});
