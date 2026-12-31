import { dataBands, defineScene } from "./define.js";

/** Horizontal bars to compare amounts. */
export default defineScene({
  id: "bars",
  composition: "bands",
  kind: "extra",
  seconds: 3,
  moods: { technical: 0, editorial: 0, hype: 0, minimal: 0 },
  plan(ctx, out) {
    const [head, body] = ctx.split(0.3);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.3);
    out.bands = dataBands(ctx, body, (item) => item.display);
    // Full-width bands, except next to a headline.
    out.bandX = body.x > ctx.main.x ? body.x - 20 * ctx.unit : 0;
    out.body = body;
  },
  draw(scene, box, kit) {
    const { W, U, tl, el, from } = kit;
    kit.words(box, scene, scene.poster.words);
    const { body } = scene;
    scene.bands.forEach((band) => {
      const row = el(box, "full");
      const labelH = band.h * 0.34;
      el(row, "line f-body", { position: "absolute", left: body.x, top: band.y, height: labelH, fontSize: Math.min(labelH * 0.72, 30 * U), color: scene.tone.fg }, band.label);
      const value = el(row, "line right f-body", { position: "absolute", right: W - body.x - body.w, top: band.y, height: labelH, fontSize: Math.min(labelH * 0.8, 34 * U), color: scene.tone.fg }, band.value);
      el(row, "plate", { left: body.x, top: band.y + labelH, width: body.w, height: band.h * 0.5, background: scene.tone.soft });
      const bar = el(row, "plate", { left: body.x, top: band.y + labelH, width: (body.w * band.pct) / 100, height: band.h * 0.5, background: band.tone.bg, transformOrigin: "0 50%" });
      tl.set(row, { opacity: 0 }, 0);
      tl.set(row, { opacity: 1 }, band.at);
      from(bar, { scaleX: 0 }, { scaleX: 1, duration: 0.55, ease: "expo.out" }, band.at);
      from(value, { x: 60 * U }, { x: 0, duration: 0.4, ease: "expo.out" }, band.at);
    });
  },
});
