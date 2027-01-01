import { clean, contrastOf, defineScene } from "./define.js";

/** SplitCompareHook: two halves of the screen, one idea against the other. */
export default defineScene({
  id: "split-compare",
  composition: "split",
  kind: "hook",
  seconds: 3,
  moods: { technical: 0.7, editorial: 0.7, hype: 0.8, minimal: 0.5 },
  sanitize(raw) {
    const side = (value) => ({ label: clean(value?.label, 18), text: clean(value?.text ?? value, 48) });
    const visual = { left: side(raw.left), right: side(raw.right) };
    if (!visual.left.text || !visual.right.text) throw new Error('El efecto «split-compare» necesita "left" y "right" con texto.');
    return visual;
  },
  derive: (scene) => contrastOf(scene.headline, scene.body, scene.voice),
  hidesHeadline: true,
  captionPlate: true,
  reads: (visual) => `${visual.left.text} ${visual.right.text}`,
  plan(ctx, out) {
    const { W, H, main, unit: U, S, E } = ctx;
    const wide = W > H * 1.2;
    const middle = wide ? main.x + main.w / 2 : main.y + main.h / 2;
    const gap = 34 * U;
    const boxes = wide
      ? [{ ...main, w: main.w / 2 - gap }, { ...main, x: middle + gap, w: main.w / 2 - gap }]
      : [{ ...main, h: main.h / 2 - gap }, { ...main, y: middle + gap, h: main.h / 2 - gap }];
    const sides = [ctx.visual.left, ctx.visual.right];
    const [, second] = ctx.itemTimes(sides.map((side) => side.text), { from: S, until: E - 1 });
    out.poster = { words: [] };
    out.middle = middle;
    out.wide = wide;
    out.sides = sides.map((side, i) => {
      const box = boxes[i];
      const labelH = side.label ? 46 * U : 0;
      return {
        at: i ? second : S,
        label: side.label ? ctx.type.text(side.label, { ...box, h: labelH }, "mono", { max: 27 * U, maxLines: 1 }) : null,
        text: ctx.type.text(side.text, { ...box, y: box.y + labelH, h: box.h - labelH }, "display", { max: Math.min(W, H) * 0.17, maxLines: 5, valign: "middle" }),
      };
    });
    ctx.sound(second, "golpe", 0.8);
  },
  draw(scene, box, kit) {
    const { el, from, tl, W, H, U, spring } = kit;
    const tone = scene.tone;
    const looks = [
      { bg: tone.bg, fg: tone.muted, label: tone.muted },
      { bg: tone.hot, fg: tone.hotInk, label: tone.hotInk },
    ];
    scene.sides.forEach((side, i) => {
      const half = el(box, "full");
      const area = scene.wide ? { left: i ? scene.middle : 0, top: 0, width: i ? W - scene.middle : scene.middle, height: H } : { left: 0, top: i ? scene.middle : 0, width: W, height: i ? H - scene.middle : scene.middle };
      if (i) kit.ignore(el(half, "plate", { ...area, background: looks[i].bg }));
      // Only the background travels: text crossing the screen would pass over the subtitles.
      const words = el(box, "full");
      if (side.label) kit.text(words, side.label, looks[i].label);
      kit.text(words, side.text, looks[i].fg);
      if (!i) return;
      tl.set([half, words], { opacity: 0 }, 0);
      tl.set(half, { opacity: 1 }, side.at);
      tl.set(words, { opacity: 1 }, side.at + 0.12);
      from(half, scene.wide ? { x: W - scene.middle } : { y: H - scene.middle }, { x: 0, y: 0, duration: Math.max(0.35, spring.duration * 0.8), ease: "power4.out" }, side.at);
      from(words, { x: 40 * U }, { x: 0, duration: 0.3, ease: "power3.out" }, side.at + 0.12);
      kit.shake(side.at + 0.1, 14);
    });
    const line = kit.ignore(el(box, "plate", scene.wide ? { left: scene.middle - 2 * U, top: 0, width: 4 * U, height: H, background: tone.fg } : { left: 0, top: scene.middle - 2 * U, width: W, height: 4 * U, background: tone.fg }));
    from(line, scene.wide ? { scaleY: 0 } : { scaleX: 0 }, { scaleX: 1, scaleY: 1, duration: 0.4, ease: "power3.inOut" }, scene.start);
  },
});
