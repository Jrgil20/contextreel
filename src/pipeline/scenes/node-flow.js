import { defineScene, fragments, readItems } from "./define.js";

/** NodeFlowScene: an architecture drawn node by node, with a signal that travels through it. */
export default defineScene({
  id: "node-flow",
  composition: "diagram",
  kind: "body",
  seconds: 3,
  moods: { technical: 1, editorial: 0.1, hype: 0.7, minimal: 0.4 },
  sanitize: (raw) => ({ items: readItems(raw.items, { min: 2, max: 5, chars: 28, name: "node-flow" }) }),
  derive(scene) {
    const parts = fragments(scene.body, { min: 2, max: 5, chars: 26 });
    return parts && { items: parts.map((text) => ({ text })) };
  },
  reads: (visual) => visual.items.map((item) => item.text).join(" "),
  plan(ctx, out) {
    const { main, unit: U, type, visual } = ctx;
    const n = visual.items.length;
    const wide = ctx.W > ctx.H * 1.2;
    const headH = main.h * (wide ? 0.2 : 0.17);
    out.poster = ctx.headline({ ...main, h: headH }, { poster: false, valign: "top", maxLines: 2 });
    ctx.hits(out.poster.words, 0.3);
    const top = main.y + headH + 40 * U;
    const room = main.y + main.h - top;
    const w = wide ? Math.min(320 * U, (main.w * 0.9) / n) : main.w * 0.6;
    const pitch = wide ? (main.w - w) / (n - 1) : room / n;
    const h = wide ? Math.min(150 * U, room * 0.4) : Math.min(124 * U, pitch * 0.66);
    const times = ctx.itemTimes(visual.items.map((item) => item.text));
    const nodeW = wide ? Math.min(w, pitch * 0.8) : w;
    out.nodes = visual.items.map((item, i) => {
      const x = wide ? main.x + (main.w - nodeW) * (i / (n - 1)) : i % 2 ? main.x + main.w - nodeW : main.x;
      const y = wide ? top + (i % 2 ? room - h : 0) * 0.6 : top + pitch * i;
      ctx.sound(times[i], "toque", 0.9);
      return { x, y, w: nodeW, h, at: times[i], text: type.text(item.text, { x: 24 * U, y: 12 * U, w: nodeW - 48 * U, h: h - 24 * U }, "body", { max: 38 * U, maxLines: 2, valign: "middle", align: "center" }) };
    });
    // Elbow lines: out of the side of one node and into the top (or the side) of the next.
    out.links = out.nodes.slice(1).map((node, i) => {
      const last = out.nodes[i];
      const right = node.x > last.x;
      const a = [right ? last.x + last.w : last.x, last.y + last.h / 2];
      const b = wide ? [node.x + node.w / 2, node.y > last.y ? node.y : node.y + node.h] : [node.x + node.w / 2, node.y];
      return { d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)}H${b[0].toFixed(1)}V${b[1].toFixed(1)}`, points: [a, [b[0], a[1]], b], length: Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), from: last.at, at: node.at };
    });
  },
  draw(scene, box, kit) {
    const { tl, U, W, H, el } = kit;
    const tone = scene.tone;
    kit.words(box, scene, scene.poster.words);
    for (const link of scene.links) {
      const time = Math.max(0.15, Math.min(0.5, link.at - link.from));
      const { node, parts } = kit.svg(box, `0 0 ${W} ${H}`, { position: "absolute", left: 0, top: 0, width: W, height: H }, [["path", { d: link.d, fill: "none", stroke: tone.hot, "stroke-width": 4 * U, "stroke-dasharray": link.length, "stroke-dashoffset": link.length }]]);
      kit.ignore(node);
      tl.to(parts[0], { attr: { "stroke-dashoffset": 0 }, duration: time, ease: "none" }, link.at - time);
      const dot = kit.ignore(el(box, "plate", { left: -9 * U, top: -9 * U, width: 18 * U, height: 18 * U, background: tone.pop }));
      const [a, b, c] = link.points;
      tl.set(dot, { opacity: 0 }, 0);
      // The signal repeats the trip while the scene lasts.
      for (let t = scene.nodes.at(-1).at + 0.25; t + 0.6 < scene.end; t += 1.2) {
        tl.set(dot, { opacity: 1, x: a[0], y: a[1] }, t);
        tl.to(dot, { x: b[0], duration: 0.3, ease: "none" }, t);
        tl.to(dot, { y: c[1], duration: 0.25, ease: "none" }, t + 0.3);
        tl.set(dot, { opacity: 0 }, t + 0.56);
      }
    }
    scene.nodes.forEach((node, i) => {
      const card = kit.panel(box, scene, node, { plain: true });
      kit.text(card, node.text, tone.fg);
      const edge = kit.ignore(el(card, "plate", { left: 0, top: 0, width: 8 * U, height: "100%", background: tone.hot }));
      edge.style.borderRadius = `${Math.min(8, kit.T.shape.radius) * U}px 0 0 ${Math.min(8, kit.T.shape.radius) * U}px`;
      kit.appear(card, node.at, { distance: 40, order: i });
    });
  },
});
