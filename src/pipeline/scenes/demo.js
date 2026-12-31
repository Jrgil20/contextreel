import { defineScene, readClip } from "./define.js";

/** DemoScene: a real recording of the product inside a frame, with the headline on top. */
export default defineScene({
  id: "demo",
  composition: "device",
  kind: "body",
  seconds: 2.4,
  moods: { technical: 0.8, editorial: 0.4, hype: 0.9, minimal: 0.8 },
  sanitize: (raw) => readClip(raw, "demo"),
  // A recording cannot be invented: only the author can ask for it.
  derive: () => null,
  plan(ctx, out) {
    const { unit: U, W, H } = ctx;
    const wide = W > H * 1.2;
    const ratio = ctx.media?.ratio || 1;
    const [head, body] = ctx.split(ratio < 0.8 ? 0.16 : 0.24);
    out.poster = ctx.headline(head, { maxLines: 2, valign: wide ? "middle" : "top" });
    ctx.hits(out.poster.words, 0.3);
    const y = wide ? body.y : Math.min(body.y, out.poster.words.reduce((low, word) => Math.max(low, word.y + word.size), 0) + 34 * U);
    const room = { ...body, y, h: body.y + body.h - y };
    // Tall recordings lose a strip at the bottom rather than becoming a thin column.
    const w = Math.min(room.w, room.h * Math.max(ratio, 0.62));
    const h = Math.min(room.h, w / ratio);
    out.box = { x: room.x + (room.w - w) / 2, y: wide ? room.y + (room.h - h) / 2 : room.y, w, h };
    out.film = ctx.media?.files.length || 0;
    out.at = ctx.S + (ctx.index ? 0.08 : 0);
  },
  draw(scene, box, kit) {
    kit.words(box, scene, scene.poster.words);
    const frame = kit.panel(box, scene, scene.box, {});
    frame.style.overflow = "hidden";
    kit.film(frame, scene, { x: 0, y: 0, w: scene.box.w, h: scene.box.h });
    if (scene.index) kit.appear(frame, scene.at, { distance: 90 });
  },
});
