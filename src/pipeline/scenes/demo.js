import { defineScene, readClip } from "./define.js";

/** DemoScene: a real recording of the product inside a frame, with the headline on top. */
export default defineScene({
  id: "demo",
  composition: "device",
  kind: "body",
  // The headline already says it and the recording needs the whole height: no subtitle box.
  voiced: true,
  seconds: 2.4,
  moods: { technical: 0.8, editorial: 0.4, hype: 0.9, minimal: 0.8 },
  sanitize: (raw) => readClip(raw, "demo"),
  // A recording cannot be invented: only the author can ask for it.
  derive: () => null,
  plan(ctx, out) {
    const { unit: U, W, H } = ctx;
    const wide = W > H * 1.2;
    const ratio = ctx.media?.ratio || 1;
    const [head, body] = ctx.split(0.2);
    out.poster = ctx.headline(head, { maxLines: 2, valign: wide ? "middle" : "top" });
    ctx.hits(out.poster.words, 0.3);
    const y = wide ? body.y : Math.min(body.y, out.poster.words.reduce((low, word) => Math.max(low, word.y + word.size), 0) + 34 * U);
    const room = { ...body, y, h: body.y + body.h - y };
    // Full width is what makes an interface readable on a phone, so a tall recording loses its
    // lower part first and only then becomes narrower.
    // It may run under the buttons of a vertical network, which only cover its edge: what matters
    // has to be in the upper two thirds of the recording.
    const h = Math.min(wide ? room.h : Math.max(room.h, H * 0.91 - y), room.w / ratio);
    const w = Math.min(room.w, (h * ratio) / 0.62);
    out.box = { x: room.x + (room.w - w) / 2, y: wide ? room.y + (room.h - h) / 2 : room.y, w, h };
    out.film = ctx.media?.files.length || 0;
    out.at = ctx.S + (ctx.index ? 0.08 : 0);
  },
  draw(scene, box, kit) {
    kit.words(box, scene, scene.poster.words);
    const frame = kit.ignore(kit.panel(box, scene, scene.box, {}));
    frame.style.overflow = "hidden";
    kit.film(frame, scene, { x: 0, y: 0, w: scene.box.w, h: scene.box.h });
    if (scene.index) kit.appear(frame, scene.at, { distance: 90 });
  },
});
