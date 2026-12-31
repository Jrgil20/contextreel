import { clean, defineScene, figureOf } from "./define.js";

/** MetricImpactHook: one giant figure that counts up, with the headline as its context. */
export default defineScene({
  id: "metric-impact",
  composition: "figure",
  kind: "hook",
  seconds: 2.5,
  moods: { technical: 0.8, editorial: 0.5, hype: 0.9, minimal: 0.9 },
  sanitize(raw) {
    const value = clean(raw.value, 9);
    if (!/\d/.test(value)) throw new Error('El efecto «metric-impact» necesita un número en "value".');
    return { value, label: clean(raw.label, 30) };
  },
  derive(scene, { points, es }) {
    const value = figureOf(scene.headline, scene.body);
    if (value) return { value, label: "" };
    // A hook can announce how many points follow: that figure is true by construction.
    if (scene.role === "hook" && points >= 2) return { value: String(points), label: es ? "claves" : "key ideas" };
    return null;
  },
  plan(ctx, out) {
    const { main, unit: U, S, E, type } = ctx;
    const wide = ctx.W > ctx.H * 1.2;
    const top = wide ? { ...main, w: main.w * 0.48 } : { ...main, h: main.h * 0.5 };
    const rest = wide ? { ...main, x: main.x + main.w * 0.53, w: main.w * 0.47 } : { ...main, y: main.y + main.h * 0.58, h: main.h * 0.42 };
    const { value, label } = ctx.visual;
    const labelH = label ? 60 * U : 0;
    const size = type.line(value, top.w, (top.h - labelH) / 0.92);
    const face = type.metrics("display");
    const cap = face.cap * size;
    const blockY = top.y + (wide ? (top.h - cap - labelH) / 2 : top.h - cap - labelH);
    const center = ctx.theme.typography.align === "center" && !wide;
    const width = type.ems(value) * size;
    out.value = { t: type.cased(value, "display"), x: center ? main.x + (main.w - width) / 2 : top.x, y: blockY - (face.baseline - face.cap) * size, size, w: width, at: S, base: blockY + cap };
    if (label) out.label = type.text(label, { ...top, y: blockY + cap + 22 * U, h: labelH }, "mono", { max: 34 * U, maxLines: 1, align: center ? "center" : "left" });
    out.rule = { x: center ? main.x + main.w * 0.4 : rest.x, y: rest.y - 26 * U, w: center ? main.w * 0.2 : rest.w * 0.24 };
    out.poster = ctx.headline(rest, { valign: wide ? "middle" : "top", maxSize: Math.min(ctx.W, ctx.H) * (ctx.theme.typography.layout === "poster" ? 0.2 : 0.11) });
    if (wide) out.rule.y = out.poster.top - 30 * U;
    out.count = Math.min(0.9, (E - S) * 0.35);
    ctx.hits(out.poster.words, 0.35);
    for (let i = 0; i < 6; i += 1) ctx.sound(S + (out.count * i) / 6, "tecla", 0.5);
    ctx.sound(S + out.count, "campana", 0.6);
  },
  draw(scene, box, kit) {
    const { el, from, clamp, U } = kit;
    const v = scene.value;
    const node = el(box, "word f-display", { left: v.x, top: v.y, width: v.w + 4, height: v.size, fontSize: v.size, color: scene.tone.hot }, v.t);
    from(node, { scale: 0.86 }, { scale: 1, duration: scene.count + 0.2, ease: kit.spring.ease }, scene.start);
    const match = /^(\D*)(\d{1,6})(\D.*)?$/.exec(v.t);
    if (match && Number(match[2]) > 3) {
      const target = Number(match[2]);
      const first = scene.index === 0;
      kit.paint((t) => {
        const p = clamp((t - scene.start) / scene.count);
        // The first frame is the thumbnail: it shows the real figure before counting.
        const shown = first && t < 0.05 ? target : Math.round(target * (1 - (1 - p) ** 3));
        node.textContent = `${match[1]}${shown}${match[3] || ""}`;
      });
    }
    if (scene.label) kit.appear(kit.text(box, scene.label, scene.tone.muted), scene.start + 0.2);
    const rule = kit.ignore(el(box, "plate", { left: scene.rule.x, top: scene.rule.y, width: scene.rule.w, height: 5 * U, background: scene.tone.fg, transformOrigin: "0 50%" }));
    from(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.inOut" }, scene.start + 0.15);
    kit.words(box, { ...scene, index: scene.index + 1 }, scene.poster.words);
  },
});
