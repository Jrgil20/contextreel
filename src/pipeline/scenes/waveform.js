import { defineScene } from "./define.js";

const BARS = 56;

/** WaveformFocusScene: the real voice of the scene, drawn in the style of the theme. */
export default defineScene({
  id: "waveform",
  composition: "wave",
  aliases: ["onda"],
  kind: "body",
  moods: { technical: 0.4, editorial: 0.6, hype: 0.7, minimal: 0.5 },
  tone: "base",
  plan(ctx, out) {
    const [head, body] = ctx.split(0.6);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.4);
    const env = ctx.voice?.envelope;
    out.wave = {
      ...body,
      from: ctx.speechStart,
      to: ctx.speechStart + ctx.speech,
      // Without voice, a drawn pulse.
      levels: Array.from({ length: BARS }, (_, i) => {
        if (!env) return 0.25 + 0.6 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.41));
        const a = Math.floor((i * env.length) / BARS);
        const b = Math.max(a + 1, Math.floor(((i + 1) * env.length) / BARS));
        return Math.max(0.05, Math.max(...env.subarray(a, b)) ** 0.65);
      }),
    };
  },
  draw(scene, box, kit) {
    const { clamp, U, T } = kit;
    const tone = scene.tone;
    const w = scene.wave;
    const n = w.levels.length;
    const step = w.w / n;
    const mid = w.y + w.h / 2;
    const look = T.decor.wave;
    kit.words(box, scene, scene.poster.words);
    kit.canvas(box, scene.start, scene.end + 0.6, (c, t) => {
      const head = clamp((t - w.from) / (w.to - w.from)) * n;
      const grow = clamp((t - scene.start) / 0.35) ** 0.5;
      const near = (i) => Math.exp(-(((i + 0.5 - head) / 1.8) ** 2));
      const height = (i) => w.levels[i] * w.h * 0.46 * grow * (0.62 + 0.38 * near(i)) * (i < head ? 1 : 0.5);
      const paint = (i) => (i < head ? (near(i) > 0.35 ? tone.pop : tone.hot) : tone.soft);
      if (look === "line") {
        // Two mirrored curves, filled up to the word being said.
        const curve = (sign, until) => {
          for (let i = 0; i <= until; i += 1) {
            const y = mid - sign * (i < n ? height(i) : 0);
            const x = w.x + (i + 0.5) * step;
            if (i === 0) c.moveTo(w.x, mid);
            c.quadraticCurveTo(x - step / 2, y, x, mid - sign * ((i < n - 1 ? height(i) + height(i + 1) : 0) / 2));
          }
        };
        for (const [color, limit, width] of [[tone.line, n - 1, 1.5], [tone.hot, Math.min(n - 1, Math.floor(head)), 4]]) {
          c.strokeStyle = color;
          c.lineWidth = width * U;
          c.lineJoin = "round";
          for (const sign of [1, -1]) {
            c.beginPath();
            curve(sign, limit);
            c.stroke();
          }
        }
      } else {
        for (let i = 0; i < n; i += 1) {
          const h = Math.max(step * 0.4, height(i));
          const x = w.x + i * step;
          c.fillStyle = paint(i);
          if (look === "blocks") {
            const cell = step * 0.98;
            for (let k = 0; k * cell < h; k += 1) for (const y of [mid - (k + 1) * cell, mid + k * cell]) c.fillRect(x + step * 0.12, y + step * 0.12, step * 0.76, step * 0.76);
          } else if (look === "dots") {
            for (const y of [mid - h, mid + h]) {
              c.beginPath();
              c.arc(x + step / 2, y, step * 0.36, 0, 6.283);
              c.fill();
            }
            c.fillRect(x + step / 2 - 0.75 * U, mid - h, 1.5 * U, h * 2);
          } else {
            c.beginPath();
            c.roundRect(x + step * 0.19, mid - h, step * 0.62, h * 2, step * 0.31);
            c.fill();
          }
        }
      }
      if (head > 0 && head < n) {
        c.fillStyle = tone.fg;
        c.fillRect(w.x + head * step - 1.5 * U, mid - w.h * 0.5, 3 * U, w.h);
      }
    });
  },
});
