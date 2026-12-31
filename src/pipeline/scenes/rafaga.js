import { defineScene, fragments, readItems } from "./define.js";

const words = (text) => String(text).split(/\s+/).filter(Boolean);

/** One full colour screen per word. */
export default defineScene({
  id: "rafaga",
  composition: "full-bleed",
  kind: "extra",
  moods: { technical: 0, editorial: 0, hype: 0.95, minimal: 0 },
  sanitize: (raw) => ({ items: readItems(raw.items, { min: 2, max: 5, chars: 14, name: "rafaga" }) }),
  derive(scene) {
    const parts = fragments(scene.voice, { min: 3, max: 5, chars: 14 });
    return parts && { items: parts.map((text) => ({ text })) };
  },
  hidesHeadline: true,
  captionPlate: true,
  reads: (visual) => visual.items.map((item) => item.text).join(" "),
  plan(ctx, out) {
    const { S, E, main, unit: U, visual, type } = ctx;
    const n = visual.items.length;
    const synced = ctx.sync(words(visual.items.map((item) => item.text).join(" ")), { from: S, until: E });
    let token = 0;
    const starts = visual.items.map((item, i) => {
      const at = synced.coverage ? synced.times[token] - 0.08 : S + ((E - S) * i) / n;
      token += words(item.text).length;
      return i === 0 ? S : at;
    });
    for (let i = 1; i < n; i += 1) starts[i] = Math.min(E - 0.3 * (n - i), Math.max(starts[i], starts[i - 1] + 0.3));
    const cycle = ["accent", "invert", "pop"];
    out.beats = visual.items.map((item, i) => {
      const box = { y: main.y + main.h * 0.16, w: main.w, h: main.h * 0.5 };
      const label = type.cased(item.text, "display");
      const size = Math.min(type.line(label, box.w * 0.96, 380 * U), box.h * 0.9);
      if (i) ctx.sound(starts[i], "golpe", 0.8);
      if (i) ctx.sound(starts[i] - 0.15, "paso", 0.35);
      return {
        t: label, tag: item.tag || "", size, w: type.ems(label) * size, y: box.y + box.h / 2, tagY: box.y + box.h / 2 + size * 0.62 + 30 * U,
        tagSize: Math.min(30 * U, (main.w * 0.8) / Math.max(1, type.ems(item.tag || "a", "mono"))), at: starts[i], end: i === n - 1 ? E : starts[i + 1], tone: ctx.tones[cycle[i % 3]],
      };
    });
    out.poster = { words: [] };
  },
  draw(scene, box, kit) {
    const { W, H, U, tl, el, from } = kit;
    scene.beats.forEach((beat, i) => {
      const page = el(box, "full page", { background: beat.tone.bg, boxShadow: `0 0 0 ${60 * U}px ${beat.tone.bg}` });
      if (i) {
        tl.set(page, { opacity: 0 }, 0);
        tl.set(page, { opacity: 1 }, beat.at);
      }
      if (i < scene.beats.length - 1) tl.set(page, { opacity: 0 }, beat.end);
      const wall = el(page, "full");
      wall.setAttribute("data-layout-ignore", "");
      const rowH = 190 * U;
      for (let r = 0; r * rowH < H + rowH; r += 1) {
        const row = el(wall, "ghost f-display", { top: -14 * U + r * rowH, left: -W * 0.3, fontSize: rowH * 0.88, webkitTextStroke: `${2 * U}px ${beat.tone.soft}` }, `${beat.t} `.repeat(Math.max(3, Math.ceil(26 / beat.t.length))));
        from(row, { x: r % 2 ? -W * 0.3 : 0 }, { x: r % 2 ? 0 : -W * 0.3, duration: beat.end - beat.at, ease: "none" }, beat.at);
      }
      const word = el(page, "word f-display", { left: (W - beat.w) / 2, top: beat.y - beat.size * 0.5, width: beat.w + 2, height: beat.size, fontSize: beat.size, color: beat.tone.fg }, beat.t);
      const tilt = (i % 2 ? -3 : 3) * kit.tilt;
      from(word, { scale: 2.7, rotation: (i % 2 ? 13 : -13) * kit.tilt }, { scale: 1, rotation: tilt, duration: 0.22, ease: "expo.out" }, beat.at);
      tl.to(word, { scale: 1.05, duration: Math.max(0.05, beat.end - beat.at - 0.23), ease: "none" }, beat.at + 0.23);
      if (beat.tag) {
        const tag = el(page, "center tag", { left: 0, width: W, top: beat.tagY });
        el(tag, "pill f-mono", { background: beat.tone.hot, color: beat.tone.hotInk, fontSize: beat.tagSize, padding: `${10 * U}px ${22 * U}px` }, beat.tag);
        from(tag, { y: 130 * U, opacity: 0 }, { y: 0, opacity: 1, duration: 0.2, ease: "back.out(1.8)" }, beat.at + 0.08);
      }
      if (i) kit.shake(beat.at + 0.01, 18);
    });
  },
});
