import { clean, defineScene, fragments, readItems } from "./define.js";

/** LineListScene: full-width lines already on screen; the voice lights them one at a time. */
export default defineScene({
  id: "line-list",
  composition: "list",
  kind: "explain",
  seconds: 3,
  tail: 0.3,
  moods: { technical: 0.8, editorial: 0.6, hype: 0.4, minimal: 0.8 },
  sanitize: (raw) => ({ items: readItems(raw.items, { min: 2, max: 6, chars: 44, name: "line-list" }) }),
  derive(scene, { outline }) {
    // As an opening it announces what comes next, in the author's own words.
    if (scene.role === "hook") return outline.length >= 2 ? { items: outline.slice(0, 5).map((item) => ({ text: clean(item.headline.replaceAll("*", ""), 40) })) } : null;
    const parts = fragments(scene.body, { min: 2, max: 5, chars: 40 }) || fragments(scene.voice, { min: 2, max: 5, chars: 40 });
    return parts && { items: parts.map((text) => ({ text })) };
  },
  reads: (visual) => visual.items.map((item) => item.text).join(" "),
  plan(ctx, out) {
    const { main, unit: U, type, visual, S, E } = ctx;
    const n = visual.items.length;
    const [head, body] = ctx.split(0.24);
    out.poster = ctx.headline(head, { poster: false, align: "left", valign: "top", maxSize: 70 * U, maxLines: 3 });
    ctx.hits(out.poster.words, 0.25);
    const list = ctx.portrait || ctx.W <= ctx.H * 1.2 ? { ...body, y: Math.min(body.y, main.y + out.poster.height + 70 * U) } : body;
    const rowH = Math.min((main.y + main.h - list.y) / n, 132 * U);
    const number = 74 * U;
    const place = (max) => visual.items.map((item, i) => type.text(item.text, { x: list.x + number, y: list.y + rowH * i + rowH * 0.1, w: list.w - number, h: rowH * 0.8 }, "display", { max, maxLines: 2, valign: "middle" }));
    const size = Math.min(...place(52 * U).map((line) => line.size));
    const times = ctx.itemTimes(visual.items.map((item) => item.text));
    out.list = { x: list.x, w: list.w, rowH, number };
    out.rows = place(size).map((text, i) => ({ text, y: list.y + rowH * i, n: String(i + 1).padStart(2, "0"), at: times[i], until: i < n - 1 ? times[i + 1] : E }));
    times.forEach((t) => ctx.sound(Math.max(S, t), "toque", 0.6));
  },
  draw(scene, box, kit) {
    const { el, tl, U } = kit;
    const { tone, list } = scene;
    kit.words(box, scene, scene.poster.words);
    const layer = el(box, "full");
    scene.rows.forEach((row, i) => {
      kit.ignore(el(layer, "plate", { left: list.x, top: row.y, width: list.w, height: 2 * U, background: tone.soft }));
      const line = kit.ignore(el(layer, "plate", { left: list.x, top: row.y, width: list.w, height: 4 * U, background: tone.hot, transformOrigin: "0 50%" }));
      tl.set(line, { scaleX: 0 }, 0);
      kit.from(line, { scaleX: 0 }, { scaleX: 1, duration: Math.max(0.25, Math.min(0.9, row.until - row.at)), ease: "none" }, row.at);
      if (i < scene.rows.length - 1) tl.set(line, { opacity: 0 }, row.until);
      const number = el(layer, "row f-mono", { left: list.x, top: row.y, height: list.rowH, fontSize: 24 * U, color: tone.muted }, row.n);
      const text = kit.text(layer, row.text, tone.muted);
      tl.set([number, ...text.children], { color: tone.hot }, row.at);
      if (i < scene.rows.length - 1) tl.set([number, ...text.children], { color: tone.fg }, row.until);
    });
    if (scene.index) kit.appear(layer, scene.start + 0.1, { distance: 40 });
  },
});
