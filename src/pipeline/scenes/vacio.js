import { defineScene } from "./define.js";

/** A black hole that swallows the headline. */
export default defineScene({
  id: "vacio",
  composition: "centered",
  kind: "extra",
  seconds: 2,
  moods: { technical: 0, editorial: 0, hype: 0.75, minimal: 0 },
  tone: "base",
  plan(ctx, out) {
    const { S, E, W, main } = ctx;
    const half = Math.ceil(ctx.shown.length / 2);
    const radius = Math.min(main.w, main.h) * 0.26;
    const gap = radius * 2.15;
    const zone = (main.h - gap) / 2;
    const parts = [[0, half], [half, ctx.shown.length]].map(([a, b], part) =>
      ctx.layout({ x: main.x, y: part ? main.y + zone + gap : main.y, w: main.w, h: zone }, { from: a, to: b, align: "center", valign: part ? "top" : "bottom", maxLines: 2 }).words.map((word) => ({ ...word, part })),
    );
    out.poster = { words: ctx.timed(parts.flat()) };
    out.hole = { x: W / 2, y: main.y + main.h / 2, r: radius };
    ctx.hits(out.poster.words, 0.4);
    ctx.sound(S + 0.05, "subida", Math.min(1, (E - S) / 2), E - S - 0.12);
    if (!ctx.last) ctx.sound(E, "impacto", 1);
  },
  draw(scene, box, kit) {
    const { B, W, H, U, tl, rnd, clamp, alpha } = kit;
    const { x: X, y: Y, r } = scene.hole;
    const total = scene.end - scene.start;
    const spread = Math.hypot(W, H) * 0.55;
    const dust = Array.from({ length: 820 }, () => ({ a: rnd(0, 6.283), r: rnd(r * 1.2, spread), d: rnd(0, 0.5), w: rnd(1, 3.4) * U, h: rnd(), y: rnd(0.24, 0.36) }));
    const colors = [scene.tone.hot, scene.tone.fg, scene.tone.pop];
    kit.canvas(box, scene.start, scene.end, (c, t) => {
      const p = clamp((t - scene.start) / (total - 0.1));
      const out = clamp((t - (scene.end - 0.38)) / 0.34);
      const size = r * (0.25 + 0.75 * clamp(p * 3)) * (1 - out) ** 2;
      const glow = c.createRadialGradient(X, Y, size * 0.5, X, Y, size * 3.4 + 1);
      glow.addColorStop(0, scene.tone.hot);
      glow.addColorStop(1, alpha(scene.tone.hot, 0));
      c.globalAlpha = 0.5;
      c.fillStyle = glow;
      c.fillRect(0, 0, W, H);
      const ring = (front) => {
        c.globalCompositeOperation = B.dark ? "lighter" : "source-over";
        for (const q of dust) {
          const u = clamp((p * 1.25 - q.d * 0.6) / (1 - q.d * 0.6));
          if (u <= 0) continue;
          const rad = size * 1.04 + Math.max(0, q.r - size * 0.6) * (1 - u) ** 1.7 * (out > 0 ? (1 - out) ** 2 : 1);
          const a = q.a + u * 8 + t * ((280 * U) / (rad + 60 * U));
          if (Math.sin(a) > 0 !== front) continue;
          const b = a - 0.05 - (18 * U) / (rad + 40 * U);
          const at = (angle) => [X + Math.cos(angle) * rad * 1.22, Y + Math.sin(angle) * rad * q.y - Math.cos(angle) * rad * 0.16];
          c.globalAlpha = 0.78;
          c.strokeStyle = colors[q.h > 0.88 ? 2 : q.h > 0.5 ? 0 : 1];
          c.lineWidth = q.w;
          c.beginPath();
          c.moveTo(...at(a));
          c.lineTo(...at(b));
          c.stroke();
        }
        c.globalCompositeOperation = "source-over";
        c.globalAlpha = 1;
      };
      ring(false);
      c.fillStyle = B.dark ? scene.tone.bg : scene.tone.fg;
      c.beginPath();
      c.arc(X, Y, size * 0.87, 0, 6.283);
      c.fill();
      c.shadowColor = scene.tone.hot;
      c.shadowBlur = 40 * U;
      c.strokeStyle = scene.tone.fg;
      c.lineWidth = Math.max(1, size * 0.045);
      c.beginPath();
      c.arc(X, Y, size * 0.9, 0, 6.283);
      c.stroke();
      c.shadowBlur = 0;
      ring(true);
      if (out > 0.7) {
        c.fillStyle = scene.tone.fg;
        c.beginPath();
        c.arc(X, Y, 10 * U, 0, 6.283);
        c.fill();
      }
    });
    const { nodes } = kit.words(box, scene, scene.poster.words);
    nodes.forEach((node, i) => {
      const word = scene.poster.words[i];
      tl.to(node, { x: X - word.x - word.w / 2, y: Y - word.y - word.size / 2, scale: 0, rotation: rnd(-90, 90), duration: 0.32, ease: "power4.in" }, scene.end - 0.4);
    });
  },
});
