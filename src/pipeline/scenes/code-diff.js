import { clean, contrastOf, defineScene } from "./define.js";

/** CodeDiffScene: a diff or a snippet whose focus moves to the line being spoken. */
export default defineScene({
  id: "code-diff",
  composition: "window",
  kind: "body",
  seconds: 3,
  moods: { technical: 1, editorial: 0.1, hype: 0.3, minimal: 0.2 },
  sanitize(raw) {
    const items = (Array.isArray(raw.lines) ? raw.lines : [])
      .slice(0, 8)
      .map((line) => {
        const source = String((line && typeof line === "object" ? line.text : line) ?? "").replace(/\t/g, "  ").replace(/\s+$/u, "").slice(0, 44);
        const sign = /^[+-](?=\s|\S)/.exec(source)?.[0];
        return { kind: sign === "+" ? "add" : sign === "-" ? "del" : "ctx", text: sign ? source.slice(1).replace(/^ /, "") : source };
      })
      .filter((line) => line.text.trim());
    if (items.length < 2) throw new Error('El efecto «code-diff» necesita al menos 2 líneas en "lines".');
    return { title: clean(raw.title, 30), items };
  },
  derive(scene) {
    const pair = contrastOf(scene.headline, scene.body);
    // Prose compares better in two halves: here only what really looks like code.
    if (!pair || ![pair.left.text, pair.right.text].every((side) => /[(){}[\]=;<>_$`]|\w\.\w|--\w/.test(side))) return null;
    return { title: "", items: [{ kind: "del", text: clean(pair.left.text, 34) }, { kind: "add", text: clean(pair.right.text, 34) }] };
  },
  reads: () => "",
  plan(ctx, out) {
    const { type, unit: U, visual, S, E } = ctx;
    const [head, body] = ctx.split(0.27);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.3);
    const n = visual.items.length;
    const barH = ctx.theme.shape.frame === "ascii" || (!visual.title && ctx.theme.shape.frame !== "window") ? 0 : 52 * U;
    const longest = Math.max(...visual.items.map((line) => type.ems(line.text, "mono")));
    const gutter = 2.4;
    const size = Math.min((body.w - 40 * U) / (longest + gutter), ((body.h - barH - 48 * U) / n) * 0.55, 40 * U);
    const lineH = Math.min(size * 2, (body.h - barH - 48 * U) / n);
    const h = barH + 48 * U + lineH * n;
    out.code = { x: body.x, y: body.y, w: body.w, h, head: barH, size, lineH, title: visual.title, gutter: gutter * size, top: barH + 24 * U };
    const times = ctx.spread(n, S + 0.45, S + (E - S) * 0.78);
    out.lines = visual.items.map((line, i) => {
      ctx.sound(times[i], line.kind === "ctx" ? "tecla" : "toque", 0.7);
      return { ...line, at: times[i], until: i < n - 1 ? times[i + 1] : E };
    });
  },
  draw(scene, box, kit) {
    const { el, tl, U, T } = kit;
    const tone = scene.tone;
    const code = scene.code;
    kit.words(box, scene, scene.poster.words);
    const card = kit.panel(box, scene, code, { head: code.head || (T.shape.frame === "ascii" ? 44 * U : 0), title: code.title });
    kit.appear(card, scene.start + 0.08, { distance: 80 });
    const focus = kit.ignore(el(card, "plate", { left: 0, top: code.top, width: code.w, height: code.lineH, background: tone.soft }));
    const mark = kit.ignore(el(card, "plate", { left: 0, top: code.top, width: 6 * U, height: code.lineH, background: tone.hot }));
    tl.set([focus, mark], { opacity: 0 }, 0);
    scene.lines.forEach((line, i) => {
      const color = { add: tone.positive, del: tone.negative, ctx: tone.fg }[line.kind];
      const row = el(card, "row f-mono", { left: 22 * U, top: code.top + i * code.lineH, height: code.lineH, fontSize: code.size, color: tone.muted });
      el(row, "key", { width: code.gutter - 8 * U }, { add: "+", del: "−", ctx: String(i + 1) }[line.kind]);
      const body = el(row, "key", {}, line.text);
      tl.set(row, { color }, line.at);
      if (line.kind === "ctx" && i < scene.lines.length - 1) tl.set(row, { color: tone.muted }, line.until);
      if (line.kind === "del") {
        const strike = kit.ignore(el(body, "plate", { left: 0, top: code.size * 0.56, width: "100%", height: Math.max(2, code.size * 0.07), background: tone.negative, transformOrigin: "0 50%" }));
        kit.from(strike, { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: "power2.inOut" }, line.at + 0.15);
        tl.set(strike, { scaleX: 0 }, 0);
      }
      const y = i * code.lineH;
      if (i === 0) tl.set([focus, mark], { opacity: 1 }, line.at);
      else tl.to([focus, mark], { y, duration: 0.2, ease: "power3.out" }, line.at);
    });
  },
});
