import { defineScene } from "./define.js";

/** ChapterScene: a huge number in the corner, a title and a paragraph that follows the voice. */
export default defineScene({
  id: "chapter",
  composition: "corner",
  kind: "essay",
  seconds: 3,
  tail: 0.4,
  voiced: true,
  moods: { technical: 0.4, editorial: 1, hype: 0.4, minimal: 0.7 },
  sanitize: (raw) => (/^\d{1,2}$/.test(String(raw.number ?? "")) ? { number: String(raw.number) } : {}),
  derive: (scene) => (scene.pointIndex ? { number: String(scene.pointIndex) } : {}),
  plan(ctx, out) {
    const { main, unit: U, type, visual, index } = ctx;
    const wide = !ctx.portrait && ctx.W > ctx.H * 1.2;
    const number = visual.number || String(index);
    const figure = wide ? { ...main, w: main.w * 0.32 } : { ...main, h: main.h * 0.36 };
    out.number = type.text(number, figure, "display", { max: 400 * U, maxLines: 1, valign: "top" });
    const text = wide ? { x: main.x + main.w * 0.38, y: main.y, w: main.w * 0.62, h: main.h } : { x: main.x + main.w * 0.14, y: main.y + main.h * 0.42, w: main.w * 0.86, h: main.h * 0.58 };
    const titleH = text.h * (ctx.said ? 0.9 : 0.46);
    out.poster = ctx.headline({ ...text, y: text.y + 26 * U, h: titleH - 26 * U }, { poster: false, align: "left", valign: "top", maxLines: 5, maxSize: 88 * U });
    out.rule = { x: text.x, y: text.y, w: text.w };
    const y = text.y + 26 * U + out.poster.height + 46 * U;
    if (!ctx.said) out.said = ctx.speak({ ...text, y, h: text.y + text.h - y }, { role: "body", max: 38 * U, maxLines: 7, align: "left", valign: "top" });
  },
  draw(scene, box, kit) {
    const tone = scene.tone;
    const number = kit.text(box, scene.number, tone.hot);
    kit.appear(number, scene.start + 0.08, { distance: 40 });
    const rule = kit.ignore(kit.el(box, "plate", { left: scene.rule.x, top: scene.rule.y, width: scene.rule.w, height: 3 * kit.U, background: tone.fg, transformOrigin: "0 50%" }));
    kit.tl.set(rule, { scaleX: 0 }, 0);
    kit.from(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "power3.inOut" }, scene.start + 0.1);
    kit.words(box, scene, scene.poster.words);
    if (scene.said) kit.speech(box, scene, scene.said.words, { mode: "light", role: "body" });
  },
});
