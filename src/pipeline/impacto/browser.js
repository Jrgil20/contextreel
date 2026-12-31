/* Runs inside the composition. Reads the storyboard built by director.js and creates one paused
   GSAP timeline. Everything is a function of time: no clocks, no unseeded randomness, no network. */
(function () {
  const B = window.__storyboard;
  const { W, H, unit: U } = B;
  const root = document.getElementById("root");
  const cam = document.getElementById("cam");
  const flashEl = document.getElementById("flash");
  const tl = gsap.timeline({ paused: true });
  let seed = B.seed;
  const rnd = (a = 0, b = 1) => {
    seed = (seed * 16807) % 2147483647;
    return a + (seed / 2147483647) * (b - a);
  };
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const painters = [];

  function el(parent, cls, style, text) {
    const node = document.createElement("div");
    node.className = cls;
    for (const [key, value] of Object.entries(style || {})) node.style[key] = typeof value === "number" && key !== "opacity" && key !== "zIndex" ? `${value}px` : value;
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  function canvas(parent, from, to, draw) {
    const node = document.createElement("canvas");
    node.width = W * 1.5;
    node.height = H * 1.5;
    node.className = "full";
    node.setAttribute("data-layout-ignore", "");
    parent.appendChild(node);
    const ctx = node.getContext("2d");
    painters.push((t) => {
      ctx.setTransform(1.5, 0, 0, 1.5, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (t >= from && t <= to) draw(ctx, t);
    });
  }
  const from = (node, a, b, at) => tl.fromTo(node, a, { immediateRender: false, ...b }, at);
  const shake = (at, power) => {
    for (let i = 0; i < 6; i += 1) tl.to(cam, { x: rnd(-power, power) * (1 - i / 6) * U, y: rnd(-power, power) * (1 - i / 6) * U, duration: 0.04, ease: "none" }, at + i * 0.04);
    tl.to(cam, { x: 0, y: 0, duration: 0.03 }, at + 0.24);
  };
  const flash = (at, power) => from(flashEl, { opacity: power }, { opacity: 0, duration: 0.26, ease: "power2.out" }, at);

  // ---------------------------------------------------------------- words
  const ENTRANCES = [
    (n, at) => from(n, { opacity: 0, scale: 2.3 }, { opacity: 1, scale: 1, duration: 0.24, ease: "expo.out" }, at),
    (n, at) => from(n, { opacity: 0, y: 190 * U, rotation: 7 }, { opacity: 1, y: 0, rotation: 0, duration: 0.3, ease: "back.out(1.7)" }, at),
    (n, at) => from(n, { opacity: 0, x: -260 * U, skewX: 24 }, { opacity: 1, x: 0, skewX: 0, duration: 0.28, ease: "expo.out" }, at),
    (n, at) => from(n, { opacity: 0, y: -170 * U, rotation: -9 }, { opacity: 1, y: 0, rotation: 0, duration: 0.3, ease: "expo.out" }, at),
  ];
  function drawWords(parent, scene, words, { still = false } = {}) {
    const holder = el(parent, "full");
    // Words cross each other for a few frames while they land; director.js guarantees the final gap.
    holder.setAttribute("data-layout-allow-overlap", "");
    const nodes = words.map((word, i) => {
      const box = el(holder, "word", { left: word.x, top: word.y, fontSize: word.size, width: word.w + 2, height: word.size, color: scene.theme.fg });
      if (word.hot) {
        if (scene.themeName === "noche") box.style.color = scene.theme.hot;
        else {
          const pad = word.size * 0.045;
          const top = word.size * (0.9236 - 0.8594) - pad - word.accent;
          const plate = el(box, "plate", { left: word.joined ? -1 : -pad, top, width: word.w + (word.joined ? 1 : pad) + (word.reach || pad), height: word.cap + word.accent + pad * 2.4, background: scene.theme.hot });
          plate.setAttribute("data-layout-ignore", "");
          box.style.color = scene.theme.hotInk;
        }
      }
      const ink = el(box, "ink", {}, word.t);
      if (scene.exit === "derrumbe") {
        // Loose letters replace the word only when it falls apart.
        const pieces = el(box, "pieces");
        pieces.setAttribute("data-layout-ignore", "");
        for (const char of word.t) el(pieces, "char", {}, char);
        tl.set(pieces, { opacity: 0 }, 0);
        tl.set(pieces, { opacity: 1 }, scene.end - 0.54);
        tl.set(ink, { opacity: 0 }, scene.end - 0.54);
      }
      if (scene.index === 0 && i === 0) {
        // Frame 0 is the thumbnail on social players: it must already show text.
        from(box, { scale: 1.1, rotation: -3 }, { scale: 1, rotation: 0, duration: 0.3, ease: "expo.out", immediateRender: true }, 0);
      } else if (!still) {
        tl.set(box, { opacity: 0 }, 0);
        (word.hot ? ENTRANCES[0] : ENTRANCES[(i + scene.index) % ENTRANCES.length])(box, word.at);
        if (word.hot) shake(word.at + 0.06, 9);
      }
      return box;
    });
    if (!still && words.length) {
      const settled = Math.max(...words.map((word) => word.at)) + 0.3;
      if (scene.end - settled > 0.3) from(holder, { scale: 1 }, { scale: 1.035, duration: scene.end - settled, ease: "none" }, settled);
    }
    return { holder, nodes };
  }

  // ---------------------------------------------------------------- effects
  const FX = {
    golpe(scene, box) {
      const { nodes } = drawWords(box, scene, scene.poster.words);
      if (scene.exit !== "derrumbe") return;
      const chars = nodes.flatMap((node) => [...node.querySelectorAll(".char")]);
      const plates = nodes.flatMap((node) => [...node.querySelectorAll(".plate")]);
      chars.forEach((node) => tl.to(node, { x: rnd(-190, 190) * U, y: rnd(700, 1250) * U, rotation: rnd(-160, 160), duration: 0.5, ease: "power2.in" }, scene.end - 0.52 + rnd(0, 0.1)));
      plates.forEach((node) => tl.to(node, { y: 1300 * U, rotation: 20, duration: 0.46, ease: "power2.in" }, scene.end - 0.46));
    },

    pila(scene, box) {
      const words = drawWords(box, scene, scene.poster.words);
      const stage = el(box, "full deep");
      stage.setAttribute("data-layout-allow-overflow", "");
      from(stage, { rotationY: -11, rotationX: 6 }, { rotationY: 9, rotationX: -3, duration: scene.end - scene.start, ease: "none" }, scene.start);
      scene.rows.forEach((row, i) => {
        const loud = i % 2 === 1;
        const card = el(stage, "bubble", {
          left: scene.body.x, top: row.y, width: scene.body.w, height: row.h, padding: `0 ${row.h * 0.32}px`,
          background: loud ? scene.theme.hot : scene.theme.soft, color: loud ? scene.theme.hotInk : scene.theme.fg, fontSize: row.size, borderRadius: `${row.h * 0.28}px`,
        });
        card.setAttribute("data-layout-allow-overflow", "");
        if (row.tag) el(card, "mono", { fontSize: Math.max(19 * U, row.h * 0.17), marginBottom: row.h * 0.05 }, row.tag);
        el(card, "line", {}, row.t);
        tl.set(card, { opacity: 0 }, 0);
        from(card, { opacity: 0, z: 700 * U, y: 180 * U, rotationX: -50, rotationZ: rnd(-14, 14) }, { opacity: 1, z: 0, y: 0, rotationX: 0, rotationZ: rnd(-2, 2), duration: 0.38, ease: "expo.out" }, row.at);
        tl.to(card, { x: (loud ? 1 : -1) * W * 1.2, rotationZ: loud ? 34 : -34, duration: 0.26, ease: "power3.in" }, scene.end - 0.3 + i * 0.012);
      });
      tl.to(words.holder, { y: -H * 0.5, duration: 0.2, ease: "power3.in" }, scene.end - 0.22);
    },

    vacio(scene, box) {
      const { x: X, y: Y, r } = scene.hole;
      const total = scene.end - scene.start;
      const spread = Math.hypot(W, H) * 0.55;
      const dust = Array.from({ length: 820 }, () => ({ a: rnd(0, 6.283), r: rnd(r * 1.2, spread), d: rnd(0, 0.5), w: rnd(1, 3.4) * U, h: rnd(), y: rnd(0.24, 0.36) }));
      const colors = [scene.theme.hot, scene.theme.fg, B.pop];
      canvas(box, scene.start, scene.end, (c, t) => {
        const p = clamp((t - scene.start) / (total - 0.1));
        const out = clamp((t - (scene.end - 0.38)) / 0.34);
        const size = r * (0.25 + 0.75 * clamp(p * 3)) * (1 - out) ** 2;
        const glow = c.createRadialGradient(X, Y, size * 0.5, X, Y, size * 3.4 + 1);
        glow.addColorStop(0, scene.theme.hot);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        c.globalAlpha = 0.5;
        c.fillStyle = glow;
        c.fillRect(0, 0, W, H);
        const ring = (front) => {
          c.globalCompositeOperation = "lighter";
          for (const q of dust) {
            const u = clamp((p * 1.25 - q.d * 0.6) / (1 - q.d * 0.6));
            if (u <= 0) continue;
            const rad = size * 1.04 + Math.max(0, q.r - size * 0.6) * (1 - u) ** 1.7 * (out > 0 ? (1 - out) ** 2 : 1);
            const a = q.a + u * 8 + t * ((280 * U) / (rad + 60 * U));
            if (Math.sin(a) > 0 !== front) continue;
            const b = a - 0.05 - (18 * U) / (rad + 40 * U);
            const at = (angle) => [X + Math.cos(angle) * rad * 1.22, Y + Math.sin(angle) * rad * q.y - Math.cos(angle) * rad * 0.16];
            c.globalAlpha = 0.78;
            c.strokeStyle = colors[q.h > 0.88 ? 2 : q.h > 0.5 ? 0 : 1];
            c.lineWidth = q.w;
            c.beginPath();
            c.moveTo(...at(a));
            c.lineTo(...at(b));
            c.stroke();
          }
          c.globalCompositeOperation = "source-over";
          c.globalAlpha = 1;
        };
        ring(false);
        c.fillStyle = "#000";
        c.beginPath();
        c.arc(X, Y, size * 0.87, 0, 6.283);
        c.fill();
        c.shadowColor = scene.theme.hot;
        c.shadowBlur = 40 * U;
        c.strokeStyle = "#fff1dc";
        c.lineWidth = Math.max(1, size * 0.045);
        c.beginPath();
        c.arc(X, Y, size * 0.9, 0, 6.283);
        c.stroke();
        c.shadowBlur = 0;
        ring(true);
        if (out > 0.7) {
          c.fillStyle = "#fff";
          c.beginPath();
          c.arc(X, Y, 10 * U, 0, 6.283);
          c.fill();
        }
      });
      const { nodes } = drawWords(box, scene, scene.poster.words);
      nodes.forEach((node, i) => {
        const word = scene.poster.words[i];
        tl.to(node, { x: X - word.x - word.w / 2, y: Y - word.y - word.size / 2, scale: 0, rotation: rnd(-90, 90), duration: 0.32, ease: "power4.in" }, scene.end - 0.4);
      });
    },

    muro(scene, box) {
      const w = scene.wall;
      const rays = Array.from({ length: 200 }, () => ({ a: rnd(0, 6.283), d: rnd(), s: rnd(0.5, 1.6), h: rnd() }));
      const reach = Math.hypot(W, H);
      canvas(box, scene.start, scene.end, (c, t) => {
        c.lineCap = "round";
        for (const q of rays) {
          const z = (q.d + (t - scene.start) * 0.75 * q.s) % 1;
          const r = z * z * reach + 20 * U;
          const l = (16 + z * 150) * U * (t < scene.settle ? 1 : 0.4);
          c.globalAlpha = z * 0.7;
          c.strokeStyle = q.h > 0.8 ? B.pop : scene.theme.hot;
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
        const tone = i % 7 === 0 ? [scene.theme.hot, scene.theme.hotInk] : i % 7 === 3 ? [B.pop, "#0b0a09"] : [scene.theme.soft, scene.theme.fg];
        const card = el(world, "card", { left: -cw / 2, top: -ch / 2, width: cw, height: ch, fontSize: scene.cardSize, background: tone[0], color: tone[1], borderRadius: `${ch * 0.18}px` });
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
      if (scene.value) big.push(el(box, "word center", { left: 0, width: W, top: scene.value.y, fontSize: scene.value.size, height: scene.value.size, color: scene.theme.pop === scene.theme.hot ? scene.theme.fg : scene.theme.pop }, scene.value.t));
      if (scene.label) big.push(el(box, "word center", { left: 0, width: W, top: scene.label.y, fontSize: scene.label.size, height: scene.label.size, color: scene.theme.fg }, scene.label.t));
      big.forEach((node, i) => {
        tl.set(node, { opacity: 0 }, 0);
        from(node, { opacity: 0, scale: 3 }, { opacity: 1, scale: 1, duration: 0.28, ease: "expo.out" }, scene.start + 0.05 + i * Math.min(0.5, spin * 0.35));
        tl.to(node, { opacity: 0, scale: 1.7, duration: 0.2, ease: "power2.in" }, scene.settle - 0.06);
      });
      const b = scene.bannerBox;
      const banner = el(box, "full");
      const plate = el(banner, "plate", { left: b.x, top: b.y, width: b.w, height: b.h, background: scene.theme.hot });
      plate.setAttribute("data-layout-ignore", "");
      scene.poster.words.forEach((word) => el(banner, "word", { left: word.x, top: word.y, fontSize: word.size, width: word.w + 2, height: word.size, color: scene.theme.hotInk }, word.t));
      tl.set(banner, { opacity: 0 }, 0);
      from(banner, { opacity: 0, scale: 2.4, rotation: -7 }, { opacity: 1, scale: 1, rotation: -2.5, duration: 0.26, ease: "expo.out" }, scene.banner);
      shake(scene.banner + 0.05, 18);
      tl.to(banner, { scale: 7, opacity: 0, duration: 0.24, ease: "power3.in" }, scene.end - 0.24);
    },

    terminal(scene, box) {
      drawWords(box, scene, scene.poster.words);
      const T = scene.term;
      const lens = el(box, "full");
      lens.style.perspective = `${1000 * U}px`;
      const card = el(lens, "term", { left: T.x, top: T.y, width: T.w, height: T.h, borderRadius: `${26 * U}px` });
      card.setAttribute("data-layout-allow-overflow", "");
      const head = el(card, "termhead", { left: T.pad, top: T.pad * 0.8, height: 16 * U });
      for (let i = 0; i < 3; i += 1) el(head, "dot", { width: 15 * U, height: 15 * U, marginRight: 9 * U });
      from(card, { rotationX: 48, rotationY: -30, rotationZ: 8, z: -460 * U, y: 330 * U }, { rotationX: 8, rotationY: -11, rotationZ: 2.4, z: 0, y: 0, duration: 0.55, ease: "expo.out" }, scene.start);
      tl.to(card, { rotationX: -3, rotationY: 8, rotationZ: -1.4, duration: Math.max(0.2, scene.end - scene.start - 0.57), ease: "none" }, scene.start + 0.56);
      scene.lines.forEach((line, i) => {
        const row = el(card, "row mono", { left: T.pad, top: T.pad + 40 * U + i * T.lineH, fontSize: T.size, height: T.lineH, color: line.command ? "#f6f0e6" : B.pop });
        if (line.command) {
          [...line.t].forEach((char, c) => {
            const node = el(row, "key", {}, char);
            if (c < 2) node.style.color = B.accentOnDark;
            tl.set(node, { opacity: 0 }, 0);
            tl.set(node, { opacity: 1 }, line.at + c * line.step);
          });
        } else {
          el(row, "key", {}, line.t);
          tl.set(row, { opacity: 0 }, 0);
          from(row, { opacity: 0, x: -40 * U }, { opacity: 1, x: 0, duration: 0.2, ease: "power3.out" }, line.at);
        }
      });
    },

    rafaga(scene, box) {
      scene.beats.forEach((beat, i) => {
        const page = el(box, "full page", { background: beat.theme.bg, boxShadow: `0 0 0 ${60 * U}px ${beat.theme.bg}` });
        if (i) {
          tl.set(page, { opacity: 0 }, 0);
          tl.set(page, { opacity: 1 }, beat.at);
        }
        if (i < scene.beats.length - 1) tl.set(page, { opacity: 0 }, beat.end);
        const wall = el(page, "full");
        wall.setAttribute("data-layout-ignore", "");
        const rowH = 190 * U;
        for (let r = 0; r * rowH < H + rowH; r += 1) {
          const row = el(wall, "ghost", { top: -14 * U + r * rowH, left: -W * 0.3, fontSize: rowH * 0.88, webkitTextStroke: `${2 * U}px ${beat.theme.soft}` }, `${beat.t} `.repeat(Math.max(3, Math.ceil(26 / beat.t.length))));
          from(row, { x: r % 2 ? -W * 0.3 : 0 }, { x: r % 2 ? 0 : -W * 0.3, duration: beat.end - beat.at, ease: "none" }, beat.at);
        }
        const word = el(page, "word", { left: (W - beat.w) / 2, top: beat.y - beat.size * 0.5, width: beat.w + 2, height: beat.size, fontSize: beat.size, color: beat.theme.fg }, beat.t);
        const tilt = i % 2 ? -3 : 3;
        from(word, { scale: 2.7, rotation: i % 2 ? 13 : -13 }, { scale: 1, rotation: tilt, duration: 0.22, ease: "expo.out" }, beat.at);
        tl.to(word, { scale: 1.05, duration: Math.max(0.05, beat.end - beat.at - 0.23), ease: "none" }, beat.at + 0.23);
        if (beat.tag) {
          const tag = el(page, "center tag", { left: 0, width: W, top: beat.tagY });
          el(tag, "pill mono", { background: beat.theme.hot, color: beat.theme.hotInk, fontSize: beat.tagSize, padding: `${10 * U}px ${22 * U}px` }, beat.tag);
          from(tag, { y: 130 * U, opacity: 0 }, { y: 0, opacity: 1, duration: 0.2, ease: "back.out(1.8)" }, beat.at + 0.08);
        }
        if (i) shake(beat.at + 0.01, 18);
      });
    },

    onda(scene, box) {
      drawWords(box, scene, scene.poster.words);
      const w = scene.wave;
      const n = w.levels.length;
      const step = w.w / n;
      const mid = w.y + w.h / 2;
      canvas(box, scene.start, scene.end, (c, t) => {
        const head = clamp((t - w.from) / (w.to - w.from)) * n;
        const grow = clamp((t - scene.start) / 0.35);
        for (let i = 0; i < n; i += 1) {
          const near = Math.exp(-(((i + 0.5 - head) / 1.8) ** 2));
          const h = Math.max(step * 0.6, w.levels[i] * w.h * 0.46 * grow ** 0.5 * (0.62 + 0.38 * near) * (i < head ? 1 : 0.5));
          c.fillStyle = i < head ? (near > 0.35 ? scene.theme.pop : scene.theme.hot) : scene.theme.soft;
          const bw = step * 0.62;
          const x = w.x + i * step + (step - bw) / 2;
          c.beginPath();
          c.roundRect(x, mid - h, bw, h * 2, bw / 2);
          c.fill();
        }
        if (head > 0 && head < n) {
          c.fillStyle = scene.theme.fg;
          c.fillRect(w.x + head * step - 1.5 * U, mid - w.h * 0.5, 3 * U, w.h);
        }
      });
    },

    tunel(scene, box) {
      const count = 9;
      const ratio = scene.portal.ratio;
      const total = scene.end - scene.start;
      const stage = el(box, "full");
      stage.setAttribute("data-layout-ignore", "");
      const frames = Array.from({ length: count }, (_, i) => {
        const theme = scene.colors[i % scene.colors.length];
        const frame = el(stage, "full frame", { background: theme.bg, transformOrigin: `${scene.portal.x}px ${scene.portal.y}px`, borderRadius: `${46 * U}px`, zIndex: i });
        for (const word of scene.poster.words) el(frame, "word", { left: word.x, top: word.y, fontSize: word.size, width: word.w + 2, height: word.size, color: word.hot && theme.bg === scene.theme.bg ? scene.theme.hot : theme.fg }, word.t);
        return frame;
      });
      // The first frame is the readable one; the camera then falls through the others.
      const hold = Math.min(0.9, total * 0.35);
      painters.push((t) => {
        if (t < scene.start - 0.05 || t > scene.end + 0.05) return;
        const u = clamp((t - scene.start - hold) / (total - hold));
        const depth = (t - scene.start) * 0.04 + u ** 2.2 * (count - 4);
        frames.forEach((frame, i) => {
          const s = ratio ** (i - depth);
          const visible = s < 40 && s > 0.004;
          frame.style.opacity = visible ? "1" : "0";
          frame.style.transform = `scale(${s})`;
        });
      });
    },

    metrics(scene, box) {
      drawWords(box, scene, scene.poster.words);
      scene.bands.forEach((band, i) => {
        const row = el(box, "band", { left: scene.bandX, top: band.y, width: W - scene.bandX, height: band.h });
        const fill = el(row, "bandfill", { background: band.theme.bg, width: W });
        fill.setAttribute("data-layout-ignore", "");
        const pad = 22 * U;
        const value = el(row, "word", { left: scene.body.x - scene.bandX + pad, top: (band.h - band.size) / 2, height: band.size, width: band.valueW + 4, fontSize: band.size, color: band.theme.fg }, band.value);
        el(row, "bandlabel", { left: scene.body.x - scene.bandX + pad * 2 + band.valueW, width: scene.body.w - band.valueW - pad * 3, height: band.h, fontSize: band.labelSize, color: band.theme.fg }, band.label);
        tl.set(row, { opacity: 0 }, 0);
        tl.set(row, { opacity: 1 }, band.at);
        from(row, { x: (i % 2 ? 1 : -1) * W }, { x: 0, duration: 0.3, ease: "expo.out" }, band.at);
        const match = /^(\D*)(\d{1,6})(\D*)$/.exec(band.value);
        if (match && Number(match[2]) > 3) {
          const target = Number(match[2]);
          painters.push((t) => {
            const p = clamp((t - band.at) / 0.6);
            value.textContent = `${match[1]}${Math.round(target * (1 - (1 - p) ** 3))}${match[3]}`;
          });
        }
        from(value, { scale: 1.5 }, { scale: 1, duration: 0.4, ease: "expo.out" }, band.at + 0.06);
      });
    },

    bars(scene, box) {
      drawWords(box, scene, scene.poster.words);
      const { body } = scene;
      scene.bands.forEach((band) => {
        const row = el(box, "full");
        const labelH = band.h * 0.34;
        el(row, "line", { position: "absolute", left: body.x, top: band.y, height: labelH, fontSize: Math.min(labelH * 0.72, 30 * U), color: scene.theme.fg }, band.label);
        const value = el(row, "line right", { position: "absolute", right: W - body.x - body.w, top: band.y, height: labelH, fontSize: Math.min(labelH * 0.8, 34 * U), color: scene.theme.fg }, band.value);
        el(row, "plate", { left: body.x, top: band.y + labelH, width: body.w, height: band.h * 0.5, background: scene.theme.soft });
        const bar = el(row, "plate", { left: body.x, top: band.y + labelH, width: (body.w * band.pct) / 100, height: band.h * 0.5, background: band.theme.bg, transformOrigin: "0 50%" });
        tl.set(row, { opacity: 0 }, 0);
        tl.set(row, { opacity: 1 }, band.at);
        from(bar, { scaleX: 0 }, { scaleX: 1, duration: 0.55, ease: "expo.out" }, band.at);
        from(value, { x: 60 * U }, { x: 0, duration: 0.4, ease: "expo.out" }, band.at);
      });
    },

    buscar(scene, box) {
      const s = scene.search;
      const ink = scene.theme.hot;
      const cx = s.x + s.bw / 2;
      const cy = s.by + s.bh / 2;
      const pieces = Array.from({ length: 130 }, () => ({ a: rnd(0, 6.283), v: rnd(200, 1050) * U, s: rnd(6, 18) * U, h: Math.floor(rnd(0, 3)), q: rnd(-9, 9) }));
      canvas(box, s.click, scene.end, (c, t) => {
        const u = t - s.click;
        const k = 1 - Math.exp(-u * 2.6);
        const colors = [scene.theme.fg, B.pop, "#f6f0e6"];
        for (const q of pieces) {
          c.save();
          c.translate(cx + Math.cos(q.a) * q.v * k * 0.62, cy + Math.sin(q.a) * q.v * k * 0.62 + 360 * U * u * u);
          c.rotate(q.q * u + q.a);
          c.fillStyle = colors[q.h];
          c.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2);
          c.restore();
        }
      });
      drawWords(box, scene, scene.poster.words);
      if (s.query) {
        const bar = el(box, "bar mono", { left: s.x, top: s.y, width: s.w, height: s.h, borderRadius: `${s.h * 0.26}px`, padding: `0 ${s.h * 0.38}px`, fontSize: s.size, background: ink, color: scene.theme.hotInk });
        bar.setAttribute("data-layout-allow-overflow", "");
        [...s.query].forEach((char, i) => {
          const node = el(bar, "key", {}, char);
          tl.set(node, { display: "none" }, 0);
          tl.set(node, { display: "block" }, s.from + i * s.step);
        });
        el(bar, "cursor", { width: s.size * 0.5, height: s.size * 1.15, background: B.pop, marginLeft: s.size * 0.1 });
        from(bar, { y: H }, { y: 0, duration: 0.36, ease: "expo.out" }, s.from - 0.34);
        tl.set(bar, { y: H }, 0);
      }
      const button = el(box, "button", { left: s.x, top: s.by, width: s.bw, height: s.bh, borderRadius: `${s.bh * 0.28}px`, fontSize: s.bsize, background: "#f6f0e6", color: "#0b0a09" });
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.style.width = icon.style.height = `${s.bsize * 1.15}px`;
      const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
      shape.setAttribute("d", s.star ? "M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z" : "M5 3h14v18l-7-5-7 5z");
      shape.setAttribute("stroke", "#0b0a09");
      shape.setAttribute("stroke-width", "2");
      shape.setAttribute("fill", "#f6f0e6");
      icon.appendChild(shape);
      button.appendChild(icon);
      el(button, "line", {}, s.button);
      tl.set(button, { scale: 0 }, 0);
      const appear = Math.max(scene.start + 0.3, s.click - 0.75);
      from(button, { scale: 0 }, { scale: 1, duration: 0.32, ease: "back.out(2)" }, appear);
      const pointer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      pointer.setAttribute("viewBox", "0 0 24 24");
      pointer.setAttribute("class", "pointer");
      pointer.setAttribute("data-layout-ignore", "");
      Object.assign(pointer.style, { left: `${s.x + s.bw * 0.82}px`, top: `${s.by + s.bh * 0.6}px`, width: `${64 * U}px`, height: `${64 * U}px` });
      const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
      arrow.setAttribute("d", "M4 2l15 11-7 1-3.6 7z");
      arrow.setAttribute("fill", "#0b0a09");
      arrow.setAttribute("stroke", "#f6f0e6");
      arrow.setAttribute("stroke-width", "1.5");
      pointer.appendChild(arrow);
      box.appendChild(pointer);
      tl.set(pointer, { opacity: 0 }, 0);
      from(pointer, { opacity: 1, x: W * 0.5, y: H * 0.35 }, { x: 0, y: 0, duration: 0.5, ease: "power3.inOut" }, s.click - 0.52);
      tl.to(button, { scale: 0.88, duration: 0.05 }, s.click - 0.04);
      tl.to(button, { scale: 1, duration: 0.3, ease: "back.out(3)" }, s.click + 0.02);
      tl.set(button, { backgroundColor: B.pop }, s.click);
      tl.set(shape, { attr: { fill: B.accent } }, s.click);
      shake(s.click, 9);
    },
  };

  // ---------------------------------------------------------------- captions
  function captions(scene, box) {
    if (!scene.captions) return;
    const { box: area, chunks } = scene.captions;
    const layer = el(box, "full");
    chunks.forEach((chunk, i) => {
      const until = Math.min(scene.end, chunk.end + 0.45, i < chunks.length - 1 ? chunks[i + 1].start - 0.05 : Infinity);
      const start = Math.max(scene.start, chunk.start - 0.05);
      const h = area.h;
      const pad = h * 0.22;
      const pill = el(layer, "caption", { left: area.x, top: area.y, width: chunk.width + pad * 2, height: h, borderRadius: `${h * 0.24}px`, background: scene.theme.plate });
      if (scene.type === "tunel") pill.style.boxShadow = `0 0 0 ${4 * U}px ${scene.theme.plateInk}`; // the frames behind change colour
      const base = scene.theme.plateInk;
      tl.set(pill, { opacity: 0 }, 0);
      tl.set(pill, { opacity: 1 }, start);
      if (until < scene.end) tl.set(pill, { opacity: 0 }, until);
      from(pill, { scale: 0.8, y: 14 * U }, { scale: 1, y: 0, duration: 0.16, ease: "back.out(2)" }, start);
      chunk.words.forEach((word, k) => {
        const node = el(pill, "capword", { left: pad + word.x, top: 0, width: word.w + 2, height: h, fontSize: chunk.size, color: base });
        const next = k < chunk.words.length - 1 ? chunk.words[k + 1].start : until;
        const mark = el(node, "plate", { left: -chunk.size * 0.09, top: h * 0.15, width: word.w + chunk.size * 0.18, height: h * 0.7, background: B.pop, borderRadius: `${h * 0.13}px` });
        mark.setAttribute("data-layout-ignore", "");
        const ink = el(node, "ink", {}, word.t);
        tl.set(mark, { opacity: 0 }, 0);
        tl.set(mark, { opacity: 1 }, word.start - 0.03);
        tl.set(ink, { color: "#0b0a09" }, word.start - 0.03);
        if (next < until) {
          tl.set(mark, { opacity: 0 }, next - 0.03);
          tl.set(ink, { color: base }, next - 0.03);
        }
      });
    });
  }

  // ---------------------------------------------------------------- scenes and cuts
  B.scenes.forEach((scene, index) => {
    scene.index = index;
    // Margins are applied by director.js with each network's own numbers.
    const box = el(cam, "scene", { background: scene.theme.bg, boxShadow: `0 0 0 ${60 * U}px ${scene.theme.bg}`, zIndex: index });
    box.id = `scene-${scene.id}`;
    box.setAttribute("data-layout-allow-safe-zone", "");
    box.style.perspective = `${900 * U}px`;
    if (index) {
      tl.set(box, { opacity: 0 }, 0);
      tl.set(box, { opacity: 1 }, scene.start);
    }
    if (!scene.last) tl.set(box, { opacity: 0 }, scene.end);
    const inner = el(box, "full");
    inner.style.perspective = `${900 * U}px`;
    FX[scene.type](scene, inner);
    captions(scene, box);
    if (index) {
      if (scene.enter === "flash") flash(scene.start, 0.8);
      if (scene.enter === "zoom") from(inner, { scale: 1.3 }, { scale: 1, duration: 0.34, ease: "expo.out" }, scene.start);
      if (scene.enter === "barras") {
        const wipe = el(cam, "full", { zIndex: 90 });
        wipe.setAttribute("data-layout-ignore", "");
        const slats = 6;
        for (let i = 0; i < slats; i += 1) {
          const color = [scene.theme.bg, B.pop, B.accent][i % 3];
          const slat = el(wipe, "plate", { left: -W * 0.1, top: (H / slats) * i - 1, width: W * 1.2, height: H / slats + 2, background: color });
          tl.set(slat, { x: -W * 1.3 }, 0);
          from(slat, { x: -W * 1.3 }, { x: 0, duration: 0.17, ease: "power3.in" }, scene.start - 0.2 + (i % 3) * 0.012);
          tl.to(slat, { x: W * 1.3, duration: 0.2, ease: "power3.out" }, scene.start + 0.02 + (i % 3) * 0.02);
        }
      }
      shake(scene.start, 16);
    } else shake(0.02, 16);
  });

  const clock = {
    value: 0,
    get t() { return this.value; },
    set t(t) {
      this.value = t;
      for (const paint of painters) paint(t);
    },
  };
  tl.fromTo(clock, { t: 0 }, { t: B.total, duration: B.total, ease: "none" }, 0);
  root.dataset.ready = "1";
  window.__timelines = window.__timelines || {};
  window.__timelines.contextreel = tl;
  tl.seek(0);
})();
