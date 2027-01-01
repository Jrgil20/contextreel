import { clean, defineScene, fragments, readItems } from "./define.js";

/** TimelineFlowScene: connected steps that are drawn one after another. */
export default defineScene({
  id: "timeline-flow",
  composition: "list",
  kind: "body",
  seconds: 3,
  moods: { technical: 0.9, editorial: 0.5, hype: 0.4, minimal: 0.5 },
  sanitize: (raw) => ({ items: readItems(raw.items, { min: 2, max: 5, chars: 34, name: "timeline-flow" }) }),
  derive(scene, { outline }) {
    const parts = fragments(scene.body, { min: 3, max: 5, chars: 28 });
    if (parts) return { items: parts.map((text) => ({ text })) };
    // Where this point sits in the whole video.
    const current = outline.findIndex((item) => item.id === scene.id);
    if (outline.length < 3 || current < 0) return null;
    return { current, items: outline.slice(0, 5).map((item) => ({ text: clean(item.headline.replaceAll("*", ""), 34) })) };
  },
  reads: (visual) => (visual.current === undefined ? visual.items.map((item) => item.text).join(" ") : ""),
  plan(ctx, out) {
    const { type, unit: U, visual, S, E } = ctx;
    const [head, body] = ctx.split(visual.current === undefined ? 0.26 : 0.3);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.3);
    const n = visual.items.length;
    const r = 25 * U;
    const wide = !ctx.portrait && body.w > body.h * 1.6;
    const times = visual.current === undefined ? ctx.itemTimes(visual.items.map((item) => item.text)) : ctx.spread(n, S + 0.35, S + Math.min(E - S - 0.8, 1.7));
    const pitch = wide ? body.w / n : Math.min(body.h / n, 150 * U);
    out.r = r;
    out.wide = wide;
    out.pitch = pitch;
    out.nodes = visual.items.map((item, i) => {
      const x = wide ? body.x + pitch * i + r : body.x + r;
      const y = wide ? body.y + r + 10 * U : body.y + pitch * (i + 0.5);
      const box = wide ? { x: body.x + pitch * i, y: y + r + 24 * U, w: pitch - 24 * U, h: Math.max(60 * U, body.y + body.h - y - r - 24 * U) } : { x: body.x + r * 2 + 30 * U, y: y - pitch * 0.44, w: body.w - r * 2 - 30 * U, h: pitch * 0.88 };
      const tagH = item.tag ? 28 * U : 0;
      ctx.sound(times[i], "burbuja", 0.5 + i * 0.1);
      return {
        x, y, at: times[i], n: String(i + 1), current: visual.current === i, done: visual.current !== undefined && i < visual.current,
        text: type.text(item.text, { ...box, h: box.h - tagH }, "body", { max: 42 * U, maxLines: wide ? 4 : 2, valign: wide ? "top" : "middle" }),
        tag: item.tag ? type.text(item.tag, { ...box, y: box.y + box.h - tagH, h: tagH }, "mono", { max: 21 * U, maxLines: 1 }) : null,
      };
    });
  },
  draw(scene, box, kit) {
    const { el, from, tl, U, T } = kit;
    const tone = scene.tone;
    const r = scene.r;
    kit.words(box, scene, scene.poster.words);
    const outline = scene.nodes.some((node) => node.current);
    scene.nodes.forEach((node, i) => {
      const next = scene.nodes[i + 1];
      if (next) {
        const area = scene.wide ? { left: node.x + r, top: node.y - 1.5 * U, width: next.x - node.x - r * 2, height: 3 * U, transformOrigin: "0 50%" } : { left: node.x - 1.5 * U, top: node.y + r, width: 3 * U, height: next.y - node.y - r * 2, transformOrigin: "50% 0" };
        kit.ignore(el(box, "plate", { ...area, background: tone.soft }));
        const line = kit.ignore(el(box, "plate", { ...area, background: tone.hot }));
        tl.set(line, scene.wide ? { scaleX: 0 } : { scaleY: 0 }, 0);
        if (!outline || node.done) from(line, scene.wide ? { scaleX: 0 } : { scaleY: 0 }, { scaleX: 1, scaleY: 1, duration: Math.max(0.12, next.at - node.at), ease: "none" }, node.at);
      }
      const group = el(box, "full");
      const active = !outline || node.current;
      const dot = el(group, "iconbox f-mono", { left: node.x - r, top: node.y - r, width: r * 2, height: r * 2, borderRadius: T.shape.radius ? r : 0, border: `${2.5 * U}px solid ${active || node.done ? tone.hot : tone.line}`, background: active ? tone.hot : tone.bg, color: active ? tone.hotInk : tone.fg, fontSize: r * 0.92 }, node.n);
      kit.text(group, node.text, active ? tone.fg : tone.muted);
      if (node.tag) kit.text(group, node.tag, tone.muted);
      kit.appear(group, node.at, { distance: 30, order: i });
      if (node.current) from(dot, { scale: 1.7 }, { scale: 1, duration: 0.6, ease: kit.spring.ease }, scene.nodes.at(-1).at + 0.1);
    });
  },
});
