import { clean, defineScene, isRepo } from "./define.js";

export const CTA_STYLES = ["search-bar", "repo-card", "command-copy", "minimal-handle"];

/** CtaVariants: four ways to close. Which one is used is decided by art-director.js. */
export default defineScene({
  id: "cta",
  aliases: ["buscar"],
  kind: "cta",
  seconds: 4,
  moods: { technical: 1, editorial: 1, hype: 1, minimal: 1 },
  sanitize(raw) {
    const variant = CTA_STYLES.includes(raw.variant) ? raw.variant : raw.type === "buscar" ? "search-bar" : "";
    return {
      variant,
      query: clean(raw.query ?? raw.repo ?? raw.handle, 40), button: clean(raw.button, 22), command: clean(raw.command, 90),
      language: clean(raw.language, 18), text: clean(raw.text, 100), ...(typeof raw.confetti === "boolean" ? { confetti: raw.confetti } : {}),
    };
  },
  plan(ctx, out) {
    const { type, unit: U, visual, S, E, es, portrait } = ctx;
    const query = visual.query || ctx.handle || ctx.brand;
    const repo = isRepo(query);
    const button = visual.button || (repo ? (es ? "Dale estrella" : "Star it") : es ? "Guárdalo" : "Save it");
    const variant = visual.variant || "search-bar";
    out.variant = variant;
    if (variant === "minimal-handle") {
      const box = { x: ctx.main.x, y: ctx.main.y + ctx.main.h * 0.1, w: ctx.main.w, h: ctx.main.h * 0.8 };
      out.poster = ctx.headline({ ...box, h: box.h * 0.5 }, { poster: false, valign: "bottom", align: "center", maxSize: 74 * U });
      out.handle = type.text(query, { ...box, y: box.y + box.h * 0.5 + 56 * U, h: 110 * U }, isRepo(query) ? "mono" : "display", { max: 62 * U, maxLines: 1, align: "center" });
      out.rule = { x: ctx.W / 2, y: box.y + box.h * 0.5 + 26 * U, w: box.w * 0.3 };
      out.click = S + Math.min(1.1, (E - S) * 0.35);
      ctx.hits(out.poster.words, 0.3);
      ctx.sound(out.click, "campana", 0.8);
      return;
    }
    const [head, body] = ctx.split(variant === "search-bar" ? 0.5 : 0.36);
    out.poster = ctx.headline(head, { valign: portrait ? "bottom" : "middle" });
    ctx.hits(out.poster.words, 0.5);
    if (variant === "repo-card") {
      const pad = 40 * U;
      const [owner, name] = repo ? query.split("/") : ["", query];
      const inner = { x: pad, w: body.w - pad * 2 };
      const about = visual.text ? type.text(visual.text, { ...inner, y: 0, h: 140 * U }, "body", { max: 30 * U, maxLines: 3 }) : null;
      const title = type.text(name, { ...inner, y: pad + 74 * U, h: 84 * U }, "display", { max: 72 * U, maxLines: 1 });
      const aboutY = pad + 74 * U + title.height + 24 * U;
      const footY = aboutY + (about ? about.height + 34 * U : 14 * U);
      const footH = 84 * U;
      const h = Math.min(body.h, footY + footH + pad);
      out.card = { x: body.x, y: body.y + (portrait ? 20 * U : (body.h - h) / 2), w: body.w, h, pad };
      out.owner = { t: owner || ctx.brand, size: type.line(owner || ctx.brand, inner.w - 80 * U, 30 * U, "mono"), y: pad, icon: 48 * U };
      out.title = title;
      if (about) out.about = { ...about, lines: about.lines.map((line) => ({ ...line, y: line.y + aboutY })) };
      out.language = visual.language;
      const bw = type.ems(button, "body") * 32 * U + 118 * U;
      out.button = { t: button, x: body.w - pad - bw, y: footY, w: bw, h: footH, size: 32 * U };
      out.lang = { x: pad, y: footY, h: footH, size: visual.language ? type.line(visual.language, inner.w - bw - 50 * U, 26 * U, "body") : 0 };
      out.click = Math.min(E - 0.8, S + Math.max(1.6, (E - S) * 0.5));
      ctx.sound(S + 0.3, "paso", 0.5);
      ctx.sound(out.click, "clic", 1);
      ctx.sound(out.click + 0.03, "campana", 0.7);
      return;
    }
    if (variant === "command-copy") {
      const command = visual.command || (repo ? `git clone https://github.com/${query}` : query);
      const pad = 34 * U;
      const buttonH = 88 * U;
      const room = body.w - pad * 2 - 44 * U;
      // A long command wraps after a space or a slash, like in a real window, instead of shrinking.
      const target = 36 * U;
      const rows = [""];
      for (const part of command.split(/(?<=\s|[^/:]\/)/)) {
        if (rows.at(-1) && type.ems(rows.at(-1) + part, "mono") * target > room) rows.push("");
        rows[rows.length - 1] += part;
      }
      const size = Math.min(40 * U, room / Math.max(...rows.map((row) => type.ems(row, "mono"))));
      const lineH = size * 1.6;
      const h = pad * 2 + rows.length * lineH;
      const y = body.y + (portrait ? 24 * U : (body.h - h - buttonH - 26 * U) / 2);
      const from = S + Math.min(0.9, (E - S) * 0.25);
      const step = Math.min(0.045, Math.max(0.5, E - S - 2.4) / command.length);
      const labels = es ? ["Copiar", "Copiado"] : ["Copy", "Copied"];
      out.box = { x: body.x, y, w: body.w, h, pad, size, lineH };
      let typed = 0;
      out.rows = rows.map((t) => {
        const row = { t, at: from + typed * step };
        typed += t.length;
        return row;
      });
      out.step = step;
      out.click = Math.min(E - 0.8, from + command.length * step + 0.45);
      const bw = Math.max(...labels.map((label) => type.ems(label, "body"))) * 34 * U + 130 * U;
      out.button = { labels, x: body.x, y: y + h + 26 * U, w: bw, h: buttonH, size: 34 * U };
      for (let c = 0; c < command.length; c += 2) ctx.sound(from + c * step, "tecla", 0.5);
      ctx.sound(out.click, "clic", 1);
      ctx.sound(out.click + 0.05, "campana", 0.7);
      return;
    }
    const barH = Math.min(112 * U, body.h * 0.34);
    const barY = body.y + (portrait ? 0 : (body.h - barH * 2.3) / 2);
    const typing = Math.min(0.055, Math.max(0.5, E - S - 2) / Math.max(1, query.length));
    const from = S + Math.min(1.1, (E - S) * 0.32);
    out.confetti = visual.confetti ?? ctx.theme.motion.celebrate;
    out.click = Math.min(E - 0.7, from + typing * query.length + 0.45);
    out.search = {
      x: body.x, y: barY, w: body.w, h: barH, query, step: typing, from, size: type.line(query || "a", body.w - barH * 0.9, barH * 0.4, "mono"),
      button, star: repo, by: barY + barH * 1.28, bh: barH * 0.95, bsize: barH * 0.38, bw: type.ems(button, "body") * barH * 0.38 + barH * 1.35,
    };
    for (let c = 0; c < query.length; c += 2) ctx.sound(from + c * typing, "tecla", 0.5);
    ctx.sound(out.click, "clic", 1);
    ctx.sound(out.click + 0.03, "campana", 0.7);
  },
  draw(scene, box, kit) {
    const { el, from, tl, rnd, W, H, U, T, B, spring } = kit;
    const tone = scene.tone;
    const click = scene.click;
    const STAR = "M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z";
    const SAVE = "M5 3h14v18l-7-5-7 5z";
    const icon = (parent, d, size, color, fill = "none") => kit.svg(parent, "0 0 24 24", { width: size, height: size, flex: "none" }, [["path", { d, fill, stroke: color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }]]).parts[0];
    const press = (node, x, y) => {
      // Pointer that travels to the button and presses it.
      const { node: pointer } = kit.svg(box, "0 0 24 24", { position: "absolute", left: x, top: y, width: 64 * U, height: 64 * U }, [["path", { d: "M4 2l15 11-7 1-3.6 7z", fill: tone.fg, stroke: tone.bg, "stroke-width": 1.5 }]]);
      kit.ignore(pointer);
      tl.set(pointer, { opacity: 0 }, 0);
      from(pointer, { opacity: 1, x: W * 0.5, y: H * 0.35 }, { x: 0, y: 0, duration: 0.5, ease: "power3.inOut" }, click - 0.52);
      tl.to(node, { scale: 0.92, duration: 0.05 }, click - 0.04);
      tl.to(node, { scale: 1, duration: 0.3, ease: "back.out(3)" }, click + 0.02);
      kit.shake(click, 9);
    };
    const corner = (h) => (T.shape.radius ? Math.min(h / 2, T.shape.radius * U) : 0);

    if (scene.variant === "minimal-handle") {
      kit.words(box, scene, scene.poster.words);
      const rule = kit.ignore(el(box, "plate", { left: scene.rule.x - scene.rule.w / 2, top: scene.rule.y, width: scene.rule.w, height: 3 * U, background: tone.hot }));
      from(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "power3.inOut" }, click - 0.35);
      tl.set(rule, { scaleX: 0 }, 0);
      kit.appear(kit.text(box, scene.handle, tone.hot), click, { distance: 30 });
      return;
    }

    if (scene.variant === "repo-card") {
      kit.words(box, scene, scene.poster.words);
      const c = scene.card;
      const card = kit.panel(box, scene, c, {});
      const mark = el(card, "iconbox", { left: c.pad, top: scene.owner.y, width: scene.owner.icon, height: scene.owner.icon, borderRadius: corner(scene.owner.icon), background: tone.hot });
      icon(mark, "M5 4a2 2 0 0 1 2-2h12v16H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 2h12v-4", scene.owner.icon * 0.6, tone.hotInk);
      el(card, "f-mono tag", { left: c.pad + scene.owner.icon + 18 * U, top: scene.owner.y, height: scene.owner.icon, lineHeight: `${scene.owner.icon}px`, fontSize: scene.owner.size, color: tone.muted }, scene.owner.t);
      kit.text(card, scene.title, tone.fg);
      if (scene.about) kit.text(card, scene.about, tone.muted);
      if (scene.language) {
        const lang = el(card, "f-body row", { left: scene.lang.x, top: scene.lang.y, height: scene.lang.h, fontSize: scene.lang.size, color: tone.fg });
        el(lang, "dot", { width: 18 * U, height: 18 * U, marginRight: 12 * U, background: tone.pop });
        el(lang, "key", {}, scene.language);
      }
      const b = scene.button;
      const button = el(card, "button f-body", { left: b.x, top: b.y, width: b.w, height: b.h, borderRadius: corner(b.h), fontSize: b.size, background: tone.fg, color: tone.bg });
      const star = icon(button, scene.owner.t && STAR, b.size * 1.15, tone.bg);
      el(button, "line", {}, b.t);
      kit.appear(card, scene.start + 0.3, { distance: 120 });
      tl.set(button, { backgroundColor: tone.hot, color: tone.hotInk }, click);
      tl.set(star, { attr: { fill: tone.hotInk, stroke: tone.hotInk } }, click);
      press(button, c.x + b.x + b.w * 0.8, c.y + b.y + b.h * 0.62);
      return;
    }

    if (scene.variant === "command-copy") {
      kit.words(box, scene, scene.poster.words);
      const s = scene.box;
      const card = kit.panel(box, scene, s, {});
      kit.appear(card, scene.start + 0.25, { distance: 100 });
      scene.rows.forEach((row, r) => {
        const line = el(card, "row f-mono", { left: s.pad, top: s.pad + r * s.lineH, height: s.lineH, fontSize: s.size, color: tone.fg });
        const sign = el(line, "key", { width: 44 * U, color: tone.hot }, r ? "" : "$");
        sign.style.flex = "none";
        [...row.t].forEach((char, i) => {
          const node = el(line, "key", {}, char);
          tl.set(node, { opacity: 0 }, 0);
          tl.set(node, { opacity: 1 }, row.at + i * scene.step);
        });
      });
      const b = scene.button;
      const button = el(box, "button f-body", { left: b.x, top: b.y, width: b.w, height: b.h, borderRadius: corner(b.h), fontSize: b.size, background: tone.fg, color: tone.bg });
      const faces = b.labels.map((label, i) => {
        const face = el(button, "button f-body", { left: 0, top: 0, width: b.w, height: b.h, color: i ? tone.hotInk : tone.bg });
        icon(face, i ? "M4 13l5 5L20 6" : "M9 9h11v12H9zM5 15H4V3h11v2", b.size * 1.05, i ? tone.hotInk : tone.bg);
        el(face, "line", {}, label);
        return face;
      });
      tl.set(faces[1], { opacity: 0 }, 0);
      tl.set(faces[0], { opacity: 0 }, click);
      tl.set(faces[1], { opacity: 1 }, click);
      tl.set(button, { backgroundColor: tone.hot }, click);
      kit.appear(button, Math.max(scene.start + 0.4, click - 0.9), { distance: 40 });
      press(button, b.x + b.w * 0.8, b.y + b.h * 0.62);
      return;
    }

    const s = scene.search;
    if (scene.confetti) {
      const cx = s.x + s.bw / 2;
      const cy = s.by + s.bh / 2;
      const pieces = Array.from({ length: 130 }, () => ({ a: rnd(0, 6.283), v: rnd(200, 1050) * U, s: rnd(6, 18) * U, h: Math.floor(rnd(0, 3)), q: rnd(-9, 9) }));
      const colors = [tone.fg, tone.pop, tone.plate];
      kit.canvas(box, click, scene.end, (c, t) => {
        const u = t - click;
        const k = 1 - Math.exp(-u * 2.6);
        for (const q of pieces) {
          c.save();
          c.translate(cx + Math.cos(q.a) * q.v * k * 0.62, cy + Math.sin(q.a) * q.v * k * 0.62 + 360 * U * u * u);
          c.rotate(q.q * u + q.a);
          c.fillStyle = colors[q.h];
          c.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2);
          c.restore();
        }
      });
    }
    kit.words(box, scene, scene.poster.words);
    if (s.query) {
      const solid = T.motion.depth;
      const bar = kit.panel(box, scene, { x: s.x, y: s.y, w: s.w, h: s.h }, { plain: true, fill: solid ? tone.hot : tone.surface, radius: solid ? s.h * 0.26 / U : corner(s.h) / U });
      bar.setAttribute("data-layout-allow-overflow", "");
      const line = el(bar, "row f-mono", { left: s.h * 0.38, top: 0, height: s.h, fontSize: s.size, color: solid ? tone.hotInk : tone.fg });
      [...s.query].forEach((char, i) => {
        const node = el(line, "key", {}, char);
        tl.set(node, { display: "none" }, 0);
        tl.set(node, { display: "block" }, s.from + i * s.step);
      });
      kit.ignore(el(line, "cursor", { width: s.size * 0.5, height: s.size * 1.15, background: solid ? B.theme.palette.accentAlt : tone.hot, marginLeft: s.size * 0.1 }));
      if (solid) {
        from(bar, { y: H }, { y: 0, duration: 0.36, ease: "expo.out" }, s.from - 0.34);
        tl.set(bar, { y: H }, 0);
      } else kit.appear(bar, s.from - 0.4, { distance: 80 });
    }
    const button = el(box, "button f-body", { left: s.x, top: s.by, width: s.bw, height: s.bh, borderRadius: T.motion.depth ? s.bh * 0.28 : corner(s.bh), fontSize: s.bsize, background: tone.plate, color: tone.plateInk });
    const shape = icon(button, s.star ? STAR : SAVE, s.bsize * 1.15, tone.plateInk);
    el(button, "line", {}, s.button);
    tl.set(button, { scale: 0 }, 0);
    from(button, { scale: 0 }, { scale: 1, duration: spring.duration, ease: spring.ease }, Math.max(scene.start + 0.3, click - 0.95));
    tl.set(button, { backgroundColor: tone.mark, color: tone.markInk }, click);
    tl.set(shape, { attr: { fill: tone.markInk, stroke: tone.markInk } }, click);
    press(button, s.x + s.bw * 0.82, s.by + s.bh * 0.6);
  },
});
