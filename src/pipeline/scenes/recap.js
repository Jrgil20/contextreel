import { clean, defineScene } from "./define.js";

/** RecapScene: closes an explanation by ticking off what was explained. */
export default defineScene({
  id: "recap",
  composition: "checklist",
  kind: "ending",
  seconds: 4,
  tail: 0.6,
  moods: { technical: 0.9, editorial: 0.6, hype: 0.5, minimal: 0.9 },
  sanitize: (raw) => ({ items: (Array.isArray(raw.items) ? raw.items : []).slice(0, 5).map((item) => ({ text: clean(item?.text ?? item, 40) })).filter((item) => item.text) }),
  derive: (scene, { outline }) => (outline.length >= 2 ? { items: outline.slice(0, 5).map((item) => ({ text: clean(item.headline.replaceAll("*", ""), 40) })) } : null),
  plan(ctx, out) {
    const { main, unit: U, type, visual, S, E } = ctx;
    const wide = !ctx.portrait && ctx.W > ctx.H * 1.2;
    const n = Math.max(1, visual.items.length);
    const list = wide ? { ...main, w: main.w * 0.46 } : { ...main, h: main.h * 0.54 };
    const rowH = Math.min(list.h / n, 104 * U);
    const mark = 44 * U;
    const top = list.y + (wide ? (list.h - rowH * n) / 2 : 0);
    const place = (max) => visual.items.map((item, i) => type.text(item.text, { x: list.x + mark + 26 * U, y: top + rowH * i, w: list.w - mark - 26 * U, h: rowH * 0.9 }, "body", { max, maxLines: 2, valign: "middle" }));
    const size = Math.min(...place(42 * U).map((line) => line.size));
    const times = ctx.spread(n, S + 0.25, S + Math.min(2.2, (E - S) * 0.5));
    out.checks = place(size).map((text, i) => {
      ctx.sound(times[i], "clic", 0.6);
      return { text, x: list.x, y: top + rowH * i + rowH * 0.45 - mark / 2, size: mark, at: times[i] };
    });
    const foot = ctx.handle ? 60 * U : 0;
    const head = wide ? { x: main.x + main.w * 0.54, y: main.y, w: main.w * 0.46, h: main.h - foot } : { ...main, y: main.y + main.h * 0.6, h: main.h * 0.4 - foot };
    out.poster = ctx.headline(head, { poster: false, align: "left", valign: "middle", maxLines: 4, maxSize: 84 * U });
    if (foot) out.sign = type.text(ctx.handle, { ...head, y: head.y + head.h + 10 * U, h: foot - 10 * U }, "mono", { max: 28 * U, maxLines: 1 });
  },
  draw(scene, box, kit) {
    const { tl, U } = kit;
    const tone = scene.tone;
    scene.checks.forEach((check) => {
      const group = kit.el(box, "full");
      const { parts } = kit.svg(group, "0 0 24 24", { position: "absolute", left: check.x, top: check.y, width: check.size, height: check.size }, [
        ["rect", { x: 1.5, y: 1.5, width: 21, height: 21, rx: kit.T.shape.radius ? 6 : 0, fill: "none", stroke: tone.line, "stroke-width": 2 }],
        ["path", { d: "M6 12.5l4 4 8-9", fill: "none", stroke: tone.hot, "stroke-width": 3, "stroke-dasharray": 20, "stroke-dashoffset": 20 }],
      ]);
      const text = kit.text(group, check.text, tone.muted);
      tl.to(parts[1], { attr: { "stroke-dashoffset": 0 }, duration: 0.25, ease: "power2.out" }, check.at);
      tl.set([...text.children], { color: tone.fg }, check.at);
    });
    kit.words(box, scene, scene.poster.words);
    if (scene.sign) kit.text(box, scene.sign, tone.hot);
  },
});
