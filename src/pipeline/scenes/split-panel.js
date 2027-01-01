import { clean, defineScene, figureOf, fragments, readItems } from "./define.js";

/** SplitPanelScene: half of the screen shows, the other half explains. The halves swap sides. */
export default defineScene({
  id: "split-panel",
  composition: "split",
  kind: "explain",
  seconds: 3,
  tail: 0.4,
  voiced: true,
  moods: { technical: 0.9, editorial: 0.5, hype: 0.6, minimal: 0.8 },
  sanitize(raw) {
    if (Array.isArray(raw.lines)) {
      const lines = raw.lines.slice(0, 7).map((line) => String(line ?? "").replace(/\t/g, "  ").replace(/\s+$/u, "").slice(0, 36)).filter((line) => line.trim());
      if (lines.length) return { lines };
    }
    if (Array.isArray(raw.items)) return { items: readItems(raw.items, { min: 2, max: 4, chars: 26, name: "split-panel" }) };
    const value = clean(raw.value, 9);
    if (!value) throw new Error('El efecto «split-panel» necesita "value", "lines" o "items".');
    return { value, label: clean(raw.label, 26) };
  },
  derive(scene, { points, es }) {
    const code = /`([^`\n]{3,34})`/.exec(`${scene.body} ${scene.headline}`)?.[1];
    if (code) return { lines: [code] };
    const value = figureOf(scene.headline, scene.body);
    if (value) return { value, label: "" };
    const parts = scene.role === "hook" ? null : fragments(scene.body, { min: 2, max: 4, chars: 26 });
    if (parts) return { items: parts.map((text) => ({ text })) };
    if (scene.role === "hook" && points >= 2) return { value: String(points), label: es ? "claves" : "key ideas" };
    return scene.pointIndex ? { value: String(scene.pointIndex), label: "" } : null;
  },
  plan(ctx, out) {
    const { main, unit: U, W, H, type, visual, index, S } = ctx;
    const wide = W > H * 1.2;
    const flip = index % 2 === 1;
    const middle = wide ? main.x + main.w / 2 : main.y + main.h / 2;
    const gap = 40 * U;
    const halves = wide ? [{ ...main, w: main.w / 2 - gap }, { ...main, x: middle + gap, w: main.w / 2 - gap }] : [{ ...main, h: main.h / 2 - gap }, { ...main, y: middle + gap, h: main.h / 2 - gap }];
    const show = halves[flip ? 1 : 0];
    const tell = halves[flip ? 0 : 1];
    out.plane = wide ? { x: flip ? middle : 0, y: 0, w: flip ? W - middle : middle, h: H } : { x: 0, y: flip ? middle : 0, w: W, h: flip ? H - middle : middle };
    out.push = wide ? { x: flip ? W : -W } : { y: flip ? H : -H };
    out.at = S + (index ? 0.05 : 0);
    if (visual.lines) {
      const longest = Math.max(...visual.lines.map((line) => type.ems(line, "mono")));
      const size = Math.min(46 * U, show.w / longest, show.h / (visual.lines.length * 1.7));
      out.snippet = visual.lines.map((t, i) => ({ t, x: show.x, y: show.y + (show.h - visual.lines.length * size * 1.7) / 2 + i * size * 1.7, size }));
      out.codeAt = ctx.spread(visual.lines.length, S + 0.4, S + (ctx.E - S) * 0.7);
      out.codeAt.forEach((t) => ctx.sound(t, "tecla", 0.7));
    } else if (visual.items) {
      const rowH = show.h / visual.items.length;
      const place = (max) => visual.items.map((item, i) => type.text(item.text, { x: show.x, y: show.y + rowH * i, w: show.w, h: rowH * 0.86 }, "display", { max, maxLines: 1, valign: "middle" }));
      out.list = place(Math.min(...place(64 * U).map((line) => line.size)));
      out.listAt = ctx.itemTimes(visual.items.map((item) => item.text));
    } else {
      const labelH = visual.label ? 60 * U : 0;
      out.figure = type.text(visual.value, { ...show, h: show.h - labelH }, "display", { max: 380 * U, maxLines: 1, align: "center", valign: "middle" });
      if (labelH) out.label = type.text(visual.label, { ...show, y: show.y + show.h - labelH, h: labelH }, "mono", { max: 32 * U, maxLines: 1, align: "center" });
    }
    out.poster = ctx.headline({ ...tell, h: tell.h * (ctx.said ? 1 : 0.5) }, { poster: false, align: "left", valign: ctx.said ? "middle" : "top", maxLines: 4, maxSize: 78 * U });
    ctx.hits(out.poster.words, 0.25);
    const y = tell.y + out.poster.height + 40 * U;
    if (!ctx.said) out.said = ctx.speak({ ...tell, y, h: tell.y + tell.h - y }, { role: "body", max: 38 * U, maxLines: 6, align: "left", valign: "top" });
  },
  draw(scene, box, kit) {
    const { el, tl, from, spring } = kit;
    const { tone, plane } = scene;
    const half = el(box, "full");
    kit.ignore(el(half, "plate", { left: plane.x, top: plane.y, width: plane.w, height: plane.h, background: tone.hot }));
    if (scene.index) {
      tl.set(half, { opacity: 0 }, 0);
      tl.set(half, { opacity: 1 }, scene.at);
      from(half, scene.push, { x: 0, y: 0, duration: spring.duration, ease: spring.ease }, scene.at);
    }
    if (scene.figure) kit.text(half, scene.figure, tone.hotInk);
    if (scene.label) kit.text(half, scene.label, tone.hotInk);
    (scene.snippet || []).forEach((line, i) => {
      const row = el(half, "row f-mono", { left: line.x, top: line.y, height: line.size * 1.7, fontSize: line.size, color: tone.hotInk }, line.t);
      tl.set(row, { opacity: 0 }, 0);
      tl.set(row, { opacity: 1 }, scene.codeAt[i]);
    });
    (scene.list || []).forEach((line, i) => kit.appear(kit.text(half, line, tone.hotInk), scene.listAt[i], { distance: 30, order: i }));
    kit.words(box, scene, scene.poster.words);
    if (scene.said) kit.speech(box, scene, scene.said.words, { mode: "light", role: "body" });
  },
});
