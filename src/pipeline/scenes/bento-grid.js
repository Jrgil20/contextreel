import { clean, defineScene, fragments, readItems } from "./define.js";

/** BentoGridScene: uneven tiles that light up when the voice reaches each one. */
export default defineScene({
  id: "bento-grid",
  composition: "grid",
  kind: "body",
  seconds: 3,
  moods: { technical: 0.8, editorial: 0.3, hype: 0.7, minimal: 0.7 },
  sanitize: (raw) => ({ items: readItems(raw.items, { min: 2, max: 4, chars: 44, name: "bento-grid" }) }),
  derive(scene) {
    const parts = fragments(scene.body, { min: 3, max: 4, chars: 34 }) || fragments(scene.voice, { min: 3, max: 4, chars: 34 });
    if (parts) return { items: parts.map((text) => ({ text })) };
    // One idea in three tiles: its number, what it says and why.
    if (!scene.body || !scene.pointIndex) return null;
    return { lead: true, items: [{ text: clean(scene.headline, 44) }, { text: String(scene.pointIndex).padStart(2, "0"), figure: true }, { text: clean(scene.body, 80) }] };
  },
  reads: (visual) => visual.items.map((item) => item.text).join(" "),
  plan(ctx, out) {
    const { type, unit: U, visual } = ctx;
    const n = visual.items.length;
    const [head, body] = visual.lead ? [null, ctx.main] : ctx.split(0.24);
    out.poster = head ? ctx.headline(head) : { words: [] };
    ctx.hits(out.poster.words, 0.3);
    const gap = 16 * U;
    const wide = body.w > body.h * 1.15;
    // [x, y, w, h] as shares of the grid; one tile is always larger than the rest.
    const cells = wide
      ? { 2: [[0, 0, 0.6, 1], [0.6, 0, 0.4, 1]], 3: [[0, 0, 0.58, 1], [0.58, 0, 0.42, 0.42], [0.58, 0.42, 0.42, 0.58]], 4: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.46], [0.5, 0.46, 0.25, 0.54], [0.75, 0.46, 0.25, 0.54]] }[n]
      : { 2: [[0, 0, 1, 0.58], [0, 0.58, 1, 0.42]], 3: visual.lead ? [[0, 0, 1, 0.5], [0, 0.5, 0.36, 0.5], [0.36, 0.5, 0.64, 0.5]] : [[0, 0, 1, 0.46], [0, 0.46, 0.44, 0.54], [0.44, 0.46, 0.56, 0.54]], 4: [[0, 0, 1, 0.36], [0, 0.36, 0.42, 0.32], [0.42, 0.36, 0.58, 0.32], [0, 0.68, 1, 0.32]] }[n];
    const h = Math.min(body.h, (wide ? 460 : 720) * U);
    const y0 = body.y + (head ? 0 : (body.h - h) / 2);
    const times = ctx.itemTimes(visual.items.map((item) => item.text));
    if (visual.lead) times.sort((a, b) => a - b);
    out.tiles = visual.items.map((item, i) => {
      const [cx, cy, cw, ch] = cells[i];
      const box = { x: body.x + cx * body.w + (cx ? gap / 2 : 0), y: y0 + cy * h + (cy ? gap / 2 : 0), w: cw * body.w - (cx ? gap / 2 : 0) - (cx + cw < 0.99 ? gap / 2 : 0), h: ch * h - (cy ? gap / 2 : 0) - (cy + ch < 0.99 ? gap / 2 : 0) };
      const pad = 28 * U;
      const tagH = item.tag ? 34 * U : 0;
      const inner = { x: pad, y: pad + tagH, w: box.w - pad * 2, h: box.h - pad * 2 - tagH };
      const role = item.figure || i === 0 ? "display" : "body";
      ctx.sound(times[i], "burbuja", 0.5 + i * 0.1);
      return {
        ...box,
        at: times[i],
        until: i < n - 1 ? times[i + 1] : ctx.E,
        figure: Boolean(item.figure),
        text: type.text(item.text, inner, role, { max: item.figure ? 150 * U : (role === "display" ? (visual.lead ? 104 : 66) : 40) * U * (ctx.theme.typography.layout === "poster" && role === "display" ? 1.5 : 1), maxLines: 5, valign: item.figure ? "middle" : "bottom" }),
        tag: item.tag ? type.text(item.tag, { x: pad, y: pad * 0.8, w: inner.w, h: 26 * U }, "mono", { max: 21 * U, maxLines: 1 }) : null,
      };
    });
  },
  draw(scene, box, kit) {
    const { tl } = kit;
    const tone = scene.tone;
    kit.words(box, scene, scene.poster.words);
    scene.tiles.forEach((tile, i) => {
      const node = kit.panel(box, scene, tile, { plain: true });
      const lit = kit.ignore(kit.el(node, "full", { background: tone.hot, borderRadius: kit.T.shape.radius * kit.U }));
      const text = kit.text(node, tile.text, tile.figure ? tone.hot : tone.fg);
      const lines = [...text.children];
      const tag = tile.tag ? [...kit.text(node, tile.tag, tone.muted).children] : [];
      kit.appear(node, scene.start + 0.07 + i * 0.07, { order: i, distance: 40 });
      // The tile being spoken is filled with the accent; it goes quiet when the next one starts.
      tl.set(lit, { opacity: 0 }, 0);
      tl.set(lit, { opacity: 1 }, tile.at);
      tl.set([...lines, ...tag], { color: tone.hotInk }, tile.at);
      if (i < scene.tiles.length - 1) {
        tl.set(lit, { opacity: 0 }, tile.until);
        tl.set(lines, { color: tile.figure ? tone.hot : tone.fg }, tile.until);
        if (tag.length) tl.set(tag, { color: tone.muted }, tile.until);
      }
      kit.from(node, { scale: 1.035 }, { scale: 1, duration: 0.4, ease: "power2.out" }, Math.max(tile.at, scene.start + 0.07 + i * 0.07 + kit.spring.duration));
    });
  },
});
