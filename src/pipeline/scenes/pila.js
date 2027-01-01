import { clean, defineScene, readItems } from "./define.js";

/** Bubbles that pile up and fly away. Only on request: `card-deck` is its general version. */
export default defineScene({
  id: "pila",
  composition: "list",
  kind: "extra",
  seconds: 2.5,
  moods: { technical: 0, editorial: 0, hype: 0, minimal: 0 },
  sanitize: (raw) => ({ items: readItems(raw.items, { min: 2, max: 5, chars: 34, name: "pila" }), label: clean(raw.label, 24) }),
  plan(ctx, out) {
    const { S, E, unit: U, visual, type } = ctx;
    const [head, body] = ctx.split(0.27);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.35);
    const n = visual.items.length;
    const rowH = Math.min(body.h / n, 118 * U);
    const size = Math.min(...visual.items.map((item) => type.line(item.text, body.w - rowH * 0.7, rowH * 0.36, "body")));
    const from = S + Math.min(0.35, (E - S) * 0.15);
    const step = Math.min(0.8, ((E - S) * 0.72 - 0.35) / n);
    out.rows = visual.items.map((item, i) => {
      const at = from + i * step;
      ctx.sound(at + 0.08, "burbuja", 0.5 + i * 0.08);
      return { t: item.text, tag: item.tag || (visual.label ? `${visual.label} ${i + 1}` : ""), y: body.y + i * rowH, h: rowH * 0.93, size, at };
    });
    out.body = body;
    ctx.sound(E - 0.3, "caida", 0.5);
  },
  draw(scene, box, kit) {
    const { W, H, U, T, tl, rnd, el, from } = kit;
    const words = kit.words(box, scene, scene.poster.words);
    const stage = el(box, "full deep");
    stage.setAttribute("data-layout-allow-overflow", "");
    from(stage, { rotationY: -11, rotationX: 6 }, { rotationY: 9, rotationX: -3, duration: scene.end - scene.start, ease: "none" }, scene.start);
    scene.rows.forEach((row, i) => {
      const loud = i % 2 === 1;
      const card = el(stage, "bubble f-body", {
        left: scene.body.x, top: row.y, width: scene.body.w, height: row.h, padding: `0 ${row.h * 0.32}px`,
        background: loud ? scene.tone.hot : scene.tone.soft, color: loud ? scene.tone.hotInk : scene.tone.fg, fontSize: row.size, borderRadius: Math.min(row.h * 0.28, T.shape.radius * U),
      });
      card.setAttribute("data-layout-allow-overflow", "");
      if (row.tag) el(card, "f-mono", { fontSize: Math.max(19 * U, row.h * 0.17), marginBottom: row.h * 0.05 }, row.tag);
      el(card, "line f-body", {}, row.t);
      tl.set(card, { opacity: 0 }, 0);
      from(card, { opacity: 0, z: 700 * U, y: 180 * U, rotationX: -50, rotationZ: rnd(-14, 14) }, { opacity: 1, z: 0, y: 0, rotationX: 0, rotationZ: rnd(-2, 2) * kit.tilt, duration: 0.38, ease: "expo.out" }, row.at);
      tl.to(card, { x: (loud ? 1 : -1) * W * 1.2, rotationZ: loud ? 34 : -34, duration: 0.26, ease: "power3.in" }, scene.end - 0.3 + i * 0.012);
    });
    tl.to(words.holder, { y: -H * 0.5, duration: 0.2, ease: "power3.in" }, scene.end - 0.22);
  },
});
