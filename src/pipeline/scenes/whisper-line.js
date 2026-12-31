import { defineScene } from "./define.js";

/** WhisperLineScene: a small sentence against the edge of an almost empty screen. */
export default defineScene({
  id: "whisper-line",
  composition: "margin",
  kind: "story",
  seconds: 3,
  tail: 0.9,
  voiced: true,
  hidesHeadline: true,
  moods: { technical: 0.1, editorial: 0.9, hype: 0.1, minimal: 1 },
  plan(ctx, out) {
    const { main, unit: U, index } = ctx;
    const low = index % 2 === 0;
    const w = main.w * (ctx.portrait ? 0.74 : 0.44);
    const h = main.h * 0.36;
    const box = { x: main.x + 26 * U, y: low ? main.y + main.h - h : main.y + main.h * 0.06, w, h };
    out.poster = { words: [] };
    out.said = ctx.speak(box, { role: "display", max: 50 * U, maxLines: 6, align: "left", valign: low ? "bottom" : "top" });
    out.rule = { x: main.x, y: out.said.top - 6 * U, h: out.said.height + 20 * U };
  },
  draw(scene, box, kit) {
    const { U, tl } = kit;
    const rule = kit.ignore(kit.el(box, "plate", { left: scene.rule.x, top: scene.rule.y, width: 2 * U, height: scene.rule.h, background: scene.tone.hot, transformOrigin: "50% 0" }));
    tl.set(rule, { scaleY: 0 }, 0);
    kit.from(rule, { scaleY: 0 }, { scaleY: 1, duration: 0.9, ease: "power2.inOut" }, scene.start + 0.05);
    kit.speech(box, scene, scene.said.words, { mode: "reveal", role: "display" });
  },
});
