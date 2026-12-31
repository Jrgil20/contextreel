import { defineScene } from "./define.js";

/** The video inside the video, without end. */
export default defineScene({
  id: "tunel",
  composition: "frames",
  kind: "extra",
  seconds: 2.5,
  moods: { technical: 0, editorial: 0, hype: 0.7, minimal: 0 },
  tone: "base",
  captionPlate: true,
  // Long captions would cover the frames.
  derive: (scene) => (scene.voice.split(/\s+/).length > 8 ? null : {}),
  plan(ctx, out) {
    const { S, E, W, H, main } = ctx;
    // The frame inside the frame repeats the headline, so it only needs to be laid out once.
    // Scaling around `portal` puts each copy in the free half of the previous one.
    const wide = W > H * 1.2;
    const ratio = 0.46;
    out.portal = wide ? { ratio, x: W * 0.92, y: H * 0.5 } : { ratio, x: W / 2, y: H * (ctx.portrait ? 0.86 : 0.97) };
    const free = wide ? { ...main, w: out.portal.x * (1 - ratio) - main.x - W * 0.03 } : { ...main, h: out.portal.y * (1 - ratio) - main.y - H * 0.02 };
    const poster = ctx.headline(free, { poster: true });
    out.poster = { ...poster, words: poster.words.map((word) => ({ ...word, at: S })) };
    out.colors = ["base", "accent", "invert", "pop"].map((name) => ctx.tones[name]);
    ctx.sound(S + 0.05, "subida", 0.4, E - S - 0.2);
  },
  draw(scene, box, kit) {
    const { U, T, clamp, el } = kit;
    const count = 9;
    const ratio = scene.portal.ratio;
    const total = scene.end - scene.start;
    const stage = el(box, "full");
    stage.setAttribute("data-layout-ignore", "");
    const frames = Array.from({ length: count }, (_, i) => {
      const tone = scene.colors[i % scene.colors.length];
      const frame = el(stage, "full frame", { background: tone.bg, transformOrigin: `${scene.portal.x}px ${scene.portal.y}px`, borderRadius: T.shape.radius * U, zIndex: i });
      for (const word of scene.poster.words) el(frame, "word f-display", { left: word.x, top: word.y, fontSize: word.size, width: word.w + 2, height: word.size, color: word.hot && tone.bg === scene.tone.bg ? scene.tone.hot : tone.fg }, word.t);
      return frame;
    });
    // The first frame is the readable one; the camera then falls through the others.
    const hold = Math.min(0.9, total * 0.35);
    kit.paint((t) => {
      if (t < scene.start - 0.05 || t > scene.end + 0.05) return;
      const u = clamp((t - scene.start - hold) / (total - hold));
      const depth = (t - scene.start) * 0.04 + u ** 2.2 * (count - 4);
      frames.forEach((frame, i) => {
        const s = ratio ** (i - depth);
        const visible = s < 40 && s > 0.004;
        frame.style.opacity = visible ? "1" : "0";
        frame.style.transform = `scale(${s})`;
      });
    });
  },
});
