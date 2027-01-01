import { clean, defineScene } from "./define.js";

/** TerminalScene: commands typed key by key in a window drawn by the theme. */
export default defineScene({
  id: "terminal",
  composition: "window",
  kind: "body",
  seconds: 2.5,
  moods: { technical: 1, editorial: 0, hype: 0.5, minimal: 0.1 },
  sanitize(raw) {
    const items = (Array.isArray(raw.lines) ? raw.lines : [])
      .slice(0, 6)
      .map((line) => ({ text: clean(line, 40) }))
      .filter((item) => item.text)
      .map((item) => ({ ...item, command: /^[$>] /.test(item.text) }));
    if (!items.length) return null;
    return { title: clean(raw.title ?? "terminal", 28), items };
  },
  // Only when the author wrote a command: inventing one would show something that does not exist.
  derive(scene) {
    const command = /`([^`\n]{3,38})`/.exec(`${scene.body} ${scene.headline}`)?.[1];
    return command ? { title: "terminal", items: [{ text: `$ ${command.replace(/^[$>] /, "")}`, command: true }] } : null;
  },
  plan(ctx, out) {
    const { type, unit: U, visual, S, E } = ctx;
    const [head, body] = ctx.split(0.25);
    out.poster = ctx.headline(head);
    ctx.hits(out.poster.words, 0.3);
    const n = visual.items.length;
    const barH = ctx.theme.shape.frame === "ascii" ? 0 : 54 * U;
    const longest = Math.max(...visual.items.map((item) => type.ems(item.text, "mono"))) + 0.8;
    const pad = body.w * 0.05;
    const size = Math.min((body.w - pad * 2) / longest, (body.h * 0.8) / (n * 1.75), 46 * U);
    const lineH = size * 1.7;
    out.term = { x: body.x, y: body.y, w: body.w, h: Math.min(body.h, lineH * n + pad * 1.6 + barH), head: barH, pad, size, lineH, title: visual.title, top: barH + pad * 0.8 };
    const until = S + Math.max(0.9, (E - S) * 0.78);
    const effort = visual.items.map((item) => (item.command ? item.text.length : 5));
    const total = effort.reduce((a, b) => a + b, 0);
    let at = S + 0.35;
    out.lines = visual.items.map((item, i) => {
      const slot = ((until - S - 0.35) * effort[i]) / total;
      const step = item.command ? Math.min(0.075, (slot * 0.9) / item.text.length) : 0;
      const line = { t: item.text, command: item.command, at, step };
      if (item.command) for (let c = 2; c < item.text.length; c += 2) ctx.sound(at + c * step, "tecla", 0.5);
      else ctx.sound(at, "campana", 0.35);
      at += slot;
      return line;
    });
  },
  draw(scene, box, kit) {
    const { el, from, tl, U, M, T } = kit;
    const tone = scene.tone;
    const term = scene.term;
    kit.words(box, scene, scene.poster.words);
    const lens = el(box, "full");
    // Themes with a flat ground keep a dark window over light colours.
    const dark = M.depth && tone.name !== "base";
    const ink = dark ? tone.bg : tone.hot;
    const card = kit.panel(lens, scene, term, { head: term.head || 44 * U, title: term.title, fill: dark ? tone.fg : tone.surface, titleColor: dark ? tone.bg : tone.muted });
    card.setAttribute("data-layout-allow-overflow", "");
    if (M.depth) {
      lens.style.perspective = `${1000 * U}px`;
      from(card, { rotationX: 48, rotationY: -30, rotationZ: 8, z: -460 * U, y: 330 * U }, { rotationX: 8, rotationY: -11, rotationZ: 2.4, z: 0, y: 0, duration: 0.55, ease: "expo.out" }, scene.start);
      tl.to(card, { rotationX: -3, rotationY: 8, rotationZ: T.typography.defaultTilt * 0.7, duration: Math.max(0.2, scene.end - scene.start - 0.57), ease: "none" }, scene.start + 0.56);
    } else kit.appear(card, scene.start + 0.08, { distance: 80 });
    scene.lines.forEach((line, i) => {
      const row = el(card, "row f-mono", { left: term.pad, top: term.top + i * term.lineH, fontSize: term.size, height: term.lineH, color: line.command ? (dark ? tone.bg : tone.fg) : ink });
      if (!line.command) {
        el(row, "key", {}, line.t);
        kit.appear(row, line.at, { distance: 20 });
        return;
      }
      [...line.t].forEach((char, c) => {
        const node = el(row, "key", {}, char);
        if (c < 2) node.style.color = ink;
        tl.set(node, { opacity: 0 }, 0);
        tl.set(node, { opacity: 1 }, line.at + c * line.step);
      });
    });
  },
});
