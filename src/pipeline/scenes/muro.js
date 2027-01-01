import { clean, defineScene, readItems } from "./define.js";

/** Dozens of names in a 3D spiral that settle into a grid. */
export default defineScene({
  id: "muro",
  composition: "grid",
  kind: "extra",
  seconds: 3.5,
  moods: { technical: 0, editorial: 0, hype: 0, minimal: 0 },
  tone: "base",
  sanitize: (raw) => ({ items: readItems(raw.items, { min: 6, max: 40, chars: 30, name: "muro" }), value: clean(raw.value, 5), label: clean(raw.label, 16) }),
  plan(ctx, out) {
    const { S, E, W, H, main, unit: U, visual, type } = ctx;
    out.settle = S + (E - S) * 0.44;
    out.banner = S + (E - S) * 0.6;
    if (visual.value) {
      const size = Math.min(type.line(visual.value, main.w * 0.92, main.h * 0.62), 640 * U);
      out.value = { t: visual.value, size, y: main.y + main.h * 0.1 };
      if (visual.label) out.label = { t: type.cased(visual.label, "display"), size: type.line(visual.label, main.w * 0.8, size * 0.34), y: out.value.y + size * 1.03 };
    }
    const cols = ctx.portrait ? 3 : W > H ? 6 : 4;
    const rows = Math.ceil(visual.items.length / cols);
    const cw = main.w / cols;
    const ch = Math.min(main.h / rows, cw * 0.36);
    out.wall = { cx: W / 2, cy: main.y + main.h / 2, cols, rows, cw, ch, items: visual.items.map((item) => item.text) };
    out.cardSize = Math.min(ch * 0.27, cw * 0.082);
    const box = { x: main.x + main.w * 0.03, y: main.y + main.h * 0.34, w: main.w * 0.94, h: main.h * 0.32 };
    const poster = ctx.layout(box, { poster: true, align: "center", maxLines: 2 });
    out.poster = { ...poster, words: poster.words.map((word) => ({ ...word, at: out.banner })) };
    out.bannerBox = { x: box.x, y: poster.top - 26 * U, w: box.w, h: poster.height + 52 * U };
    ctx.sound(S + 0.02, "impacto", 0.9);
    ctx.sound(out.settle, "paso", 0.7);
    ctx.sound(out.banner + 0.05, "golpe", 0.9);
  },
  draw(scene, box, kit) {
    const { W, H, U, T, tl, rnd, el, from } = kit;
    const w = scene.wall;
    const rays = Array.from({ length: 200 }, () => ({ a: rnd(0, 6.283), d: rnd(), s: rnd(0.5, 1.6), h: rnd() }));
    const reach = Math.hypot(W, H);
    kit.canvas(box, scene.start, scene.end, (c, t) => {
      c.lineCap = "round";
      for (const q of rays) {
        const z = (q.d + (t - scene.start) * 0.75 * q.s) % 1;
        const r = z * z * reach + 20 * U;
        const l = (16 + z * 150) * U * (t < scene.settle ? 1 : 0.4);
        c.globalAlpha = z * 0.7;
        c.strokeStyle = q.h > 0.8 ? scene.tone.pop : scene.tone.hot;
        c.lineWidth = (0.7 + z * 3.4) * U;
        c.beginPath();
        c.moveTo(w.cx + Math.cos(q.a) * r, w.cy + Math.sin(q.a) * r);
        c.lineTo(w.cx + Math.cos(q.a) * (r + l), w.cy + Math.sin(q.a) * (r + l));
        c.stroke();
      }
      c.globalAlpha = 1;
    });
    const lens = el(box, "full");
    lens.style.perspective = `${780 * U}px`;
    // Names orbit behind the big number and only become readable once the wall settles.
    lens.setAttribute("data-layout-ignore", "");
    const world = el(lens, "world", { left: w.cx, top: w.cy });
    const n = w.items.length;
    const radius = Math.min(W, H) * 0.52;
    const cw = w.cw * 0.95;
    const ch = w.ch * 0.88;
    w.items.forEach((name, i) => {
      const tone = i % 7 === 0 ? [scene.tone.hot, scene.tone.hotInk] : i % 7 === 3 ? [scene.tone.pop, scene.tone.popInk] : [scene.tone.soft, scene.tone.fg];
      const card = el(world, "card f-mono", { left: -cw / 2, top: -ch / 2, width: cw, height: ch, fontSize: scene.cardSize, background: tone[0], color: tone[1], borderRadius: Math.min(ch * 0.18, T.shape.radius * U) });
      el(card, "name", {}, name);
      const angle = i * 36;
      const rad = (angle * Math.PI) / 180;
      const span = Math.min((H * 0.95) / n, ch * 0.62);
      from(card, { x: 0, y: 0, z: 0, rotationY: 0, scale: 0.02 }, { x: Math.sin(rad) * radius, y: (i - (n - 1) / 2) * span, z: Math.cos(rad) * radius, rotationY: angle, scale: 1, duration: 0.7, ease: "expo.out" }, scene.start + i * 0.006);
      const row = Math.floor(i / w.cols);
      const inRow = row === w.rows - 1 ? n - row * w.cols : w.cols;
      const col = i % w.cols;
      tl.to(card, { x: (col - (inRow - 1) / 2) * w.cw, y: (row - (w.rows - 1) / 2) * w.ch, z: 0, rotationY: 0, duration: 0.46, ease: "expo.inOut" }, scene.settle + row * 0.01);
      tl.to(card, { x: 0, y: 0, scale: 0, rotationZ: rnd(-90, 90), duration: 0.26, ease: "power3.in" }, scene.end - 0.3 + rnd(0, 0.03));
    });
    const spin = scene.settle - scene.start;
    from(world, { rotationY: -80, rotationX: -9, z: -340 * U }, { rotationY: 230, rotationX: 6, z: -40 * U, duration: spin - 0.02, ease: "power1.out" }, scene.start);
    tl.to(world, { rotationY: 360, rotationX: 0, z: 0, duration: 0.48, ease: "expo.inOut" }, scene.settle);
    const big = [];
    if (scene.value) big.push(el(box, "word f-display center", { left: 0, width: W, top: scene.value.y, fontSize: scene.value.size, height: scene.value.size, color: scene.tone.pop === scene.tone.hot ? scene.tone.fg : scene.tone.pop }, scene.value.t));
    if (scene.label) big.push(el(box, "word f-display center", { left: 0, width: W, top: scene.label.y, fontSize: scene.label.size, height: scene.label.size, color: scene.tone.fg }, scene.label.t));
    big.forEach((node, i) => {
      tl.set(node, { opacity: 0 }, 0);
      from(node, { opacity: 0, scale: 3 }, { opacity: 1, scale: 1, duration: 0.28, ease: "expo.out" }, scene.start + 0.05 + i * Math.min(0.5, spin * 0.35));
      tl.to(node, { opacity: 0, scale: 1.7, duration: 0.2, ease: "power2.in" }, scene.settle - 0.06);
    });
    const b = scene.bannerBox;
    const banner = el(box, "full");
    const plate = el(banner, "plate", { left: b.x, top: b.y, width: b.w, height: b.h, background: scene.tone.hot });
    plate.setAttribute("data-layout-ignore", "");
    scene.poster.words.forEach((word) => el(banner, "word f-display", { left: word.x, top: word.y, fontSize: word.size, width: word.w + 2, height: word.size, color: scene.tone.hotInk }, word.t));
    tl.set(banner, { opacity: 0 }, 0);
    from(banner, { opacity: 0, scale: 2.4, rotation: -7 }, { opacity: 1, scale: 1, rotation: -2.5 * kit.tilt, duration: 0.26, ease: "expo.out" }, scene.banner);
    kit.shake(scene.banner + 0.05, 18);
    tl.to(banner, { scale: 7, opacity: 0, duration: 0.24, ease: "power3.in" }, scene.end - 0.24);
  },
});
