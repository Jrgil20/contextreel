import { dataBands, defineScene } from "./define.js";

/** Two or three figures with their labels. */
export default defineScene({
  id: "metrics",
  composition: "bands",
  kind: "extra",
  seconds: 3,
  moods: { technical: 0, editorial: 0, hype: 0, minimal: 0 },
  plan(ctx, out) {
    const [head, body] = ctx.split(0.3);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.3);
    out.bands = dataBands(ctx, body, (item) => item.value);
    // Full-width bands, except next to a headline.
    out.bandX = body.x > ctx.main.x ? body.x - 20 * ctx.unit : 0;
    out.body = body;
  },
  draw(scene, box, kit) {
    const { W, U, tl, clamp, el, from } = kit;
    kit.words(box, scene, scene.poster.words);
    scene.bands.forEach((band, i) => {
      const row = el(box, "band", { left: scene.bandX, top: band.y, width: W - scene.bandX, height: band.h });
      const fill = el(row, "bandfill", { background: band.tone.bg, width: W });
      fill.setAttribute("data-layout-ignore", "");
      const pad = 22 * U;
      const value = el(row, "word f-display", { left: scene.body.x - scene.bandX + pad, top: (band.h - band.size) / 2, height: band.size, width: band.valueW + 4, fontSize: band.size, color: band.tone.fg }, band.value);
      el(row, "bandlabel f-body", { left: scene.body.x - scene.bandX + pad * 2 + band.valueW, width: scene.body.w - band.valueW - pad * 3, height: band.h, fontSize: band.labelSize, color: band.tone.fg }, band.label);
      tl.set(row, { opacity: 0 }, 0);
      tl.set(row, { opacity: 1 }, band.at);
      from(row, { x: (i % 2 ? 1 : -1) * W }, { x: 0, duration: 0.3, ease: "expo.out" }, band.at);
      const match = /^(\D*)(\d{1,6})(\D*)$/.exec(band.value);
      if (match && Number(match[2]) > 3) {
        const target = Number(match[2]);
        kit.paint((t) => {
          const p = clamp((t - band.at) / 0.6);
          value.textContent = `${match[1]}${Math.round(target * (1 - (1 - p) ** 3))}${match[3]}`;
        });
      }
      from(value, { scale: 1.5 }, { scale: 1, duration: 0.4, ease: "expo.out" }, band.at + 0.06);
    });
  },
});
