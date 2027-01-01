import { defineScene } from "./define.js";

/** PullQuoteScene: the spoken sentence taken out of the page as a quotation, on a colour field. */
export default defineScene({
  id: "pull-quote",
  composition: "quote",
  kind: "essay",
  seconds: 3,
  tail: 0.6,
  tone: "accent",
  voiced: true,
  hidesHeadline: true,
  moods: { technical: 0.2, editorial: 1, hype: 0.6, minimal: 0.6 },
  plan(ctx, out) {
    const { main, unit: U } = ctx;
    const mark = 120 * U;
    out.mark = { x: main.x, y: main.y + main.h * 0.04, w: mark, h: mark * 0.78 };
    const top = out.mark.y + out.mark.h + 44 * U;
    out.poster = { words: [] };
    out.said = ctx.speak({ x: main.x, y: top, w: main.w, h: main.y + main.h - top - 60 * U }, { role: "display", max: 104 * U, maxLines: 7, align: "left", valign: "top" });
    out.tail = { x: main.x, y: Math.min(main.y + main.h - 8 * U, out.said.top + out.said.height + 44 * U), w: 120 * U };
  },
  draw(scene, box, kit) {
    const { mark, tail, tone } = scene;
    const shape = "M0 78V46C0 20 14 4 40 0l4 14C30 18 23 26 22 38h20v40zM56 78V46C56 20 70 4 96 0l4 14C86 18 79 26 78 38h20v40z";
    const { node } = kit.svg(box, "0 0 100 78", { position: "absolute", left: mark.x, top: mark.y, width: mark.w, height: mark.h }, [["path", { d: shape, fill: tone.hot }]]);
    kit.appear(kit.ignore(node), scene.start + 0.08, { distance: 30 });
    kit.speech(box, scene, scene.said.words, { mode: "light", role: "display" });
    const line = kit.ignore(kit.el(box, "plate", { left: tail.x, top: tail.y, width: tail.w, height: 6 * kit.U, background: tone.hot, transformOrigin: "0 50%" }));
    kit.tl.set(line, { scaleX: 0 }, 0);
    kit.from(line, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.inOut" }, scene.said.words.at(-1).at);
  },
});
