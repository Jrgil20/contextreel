/* Runs inside the composition. Reads the storyboard built by director.js and creates one paused
   GSAP timeline. Everything is a function of time: no clocks, no unseeded randomness, no network.
   No colour or font is written here: they come from the active theme (checked by theme-coherence.js). */
(function () {
  const B = window.__storyboard;
  const DRAW = window.__scenes;
  const { W, H, unit: U, theme: T } = B;
  const M = T.motion;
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
  const alpha = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
  const painters = [];

  /** Same curve as the CSS cubic-bezier with these four numbers. */
  function bezier(x1, y1, x2, y2) {
    const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    return (p) => {
      if (p <= 0) return 0;
      if (p >= 1) return 1;
      let low = 0;
      let high = 1;
      for (let i = 0; i < 24; i += 1) {
        const mid = (low + high) / 2;
        if (at(x1, x2, mid) < p) low = mid;
        else high = mid;
      }
      return at(y1, y2, (low + high) / 2);
    };
  }

  // A motion profile replaces the spring with its own curve.
  // Damped spring (mass 1) with the stiffness and damping of the theme, as a GSAP ease.
  const spring = (() => {
    if (M.curve === "steps") return { ease: (p) => Math.min(1, Math.ceil(p * 5) / 5), duration: M.duration };
    if (M.curve) return { ease: bezier(...M.curve), duration: M.duration };
    const { stiffness, damping } = M.springConfig;
    const w = Math.sqrt(stiffness);
    const z = damping / (2 * w);
    const duration = clamp(6 / (Math.min(1, z) * w), 0.22, 0.95);
    const ease = (p) => {
      if (p <= 0) return 0;
      if (p >= 1) return 1;
      const t = p * duration;
      if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
      const d = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
    };
    return { ease, duration };
  })();

  function el(parent, cls, style, text) {
    const node = document.createElement("div");
    node.className = cls;
    for (const [key, value] of Object.entries(style || {})) node.style[key] = typeof value === "number" && !["opacity", "zIndex", "lineHeight"].includes(key) ? `${value}px` : value;
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  const ignore = (node) => {
    node.setAttribute("data-layout-ignore", "");
    return node;
  };
  function canvas(parent, start, end, draw) {
    const node = ignore(document.createElement("canvas"));
    node.width = W * 1.5;
    node.height = H * 1.5;
    node.className = "full";
    parent.appendChild(node);
    const ctx = node.getContext("2d");
    painters.push((t) => {
      ctx.setTransform(1.5, 0, 0, 1.5, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (t >= start && t <= end) draw(ctx, t);
    });
    return node;
  }
  /** A recording drawn frame by frame inside `area`, filling it from the top. */
  function film(parent, scene, area) {
    const node = ignore(document.createElement("canvas"));
    node.width = Math.round(area.w * 1.5);
    node.height = Math.round(area.h * 1.5);
    node.className = "plate";
    for (const [key, value] of Object.entries({ left: area.x, top: area.y, width: area.w, height: area.h })) node.style[key] = `${value}px`;
    parent.appendChild(node);
    if (!scene.film) return node;
    const ctx = node.getContext("2d");
    const frames = document.getElementById("film-" + scene.id).getElementsByTagName("img");
    let shown = null;
    painters.push((t) => {
      // Before and after the scene the nearest frame stays, so a transition never shows a hole.
      const index = Math.min(frames.length - 1, Math.max(0, Math.floor(((t - scene.start) / (scene.end - scene.start)) * frames.length)));
      const image = frames[index];
      if (shown === index || !image.naturalWidth) return;
      shown = index;
      const zoom = Math.max(node.width / image.naturalWidth, node.height / image.naturalHeight);
      ctx.drawImage(image, (node.width - image.naturalWidth * zoom) / 2, 0, image.naturalWidth * zoom, image.naturalHeight * zoom);
    });
    return node;
  }
  function svg(parent, viewBox, style, shapes) {
    const make = (name, attrs) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", name);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      return node;
    };
    const node = make("svg", { viewBox });
    for (const [key, value] of Object.entries(style)) node.style[key] = typeof value === "number" ? `${value}px` : value;
    const parts = shapes.map(([name, attrs]) => node.appendChild(make(name, attrs)));
    parent.appendChild(node);
    return { node, parts };
  }
  /** Make an animation written by a scene obey the profile: no bounces, and no scaling when it is rigid. */
  const TURNS = ["scale", "rotation", "rotationX", "rotationY", "rotationZ", "skewX", "skewY", "z"];
  function obey(vars) {
    if (!M.profile) return vars;
    const out = { ...vars };
    if (typeof out.ease === "string" && /back|elastic|bounce/.test(out.ease)) out.ease = spring.ease;
    if (!M.rigid) return out;
    // Something that grew from nothing now simply appears.
    if (out.scale === 0 && out.opacity === undefined) out.opacity = 0;
    if (out.scale === 1 && out.opacity === undefined) out.opacity = 1;
    for (const key of TURNS) delete out[key];
    return out;
  }
  const safe = {
    to: (node, vars, at) => tl.to(node, obey(vars), at),
    set: (node, vars, at) => tl.set(node, obey(vars), at),
    fromTo: (node, a, b, at) => tl.fromTo(node, obey(a), obey(b), at),
  };
  const from = (node, a, b, at) => safe.fromTo(node, a, { immediateRender: false, ...b }, at);
  const shake = (at, power) => {
    const p = power * M.energy;
    if (p < 2) return;
    for (let i = 0; i < 6; i += 1) tl.to(cam, { x: rnd(-p, p) * (1 - i / 6) * U, y: rnd(-p, p) * (1 - i / 6) * U, duration: 0.04, ease: "none" }, at + i * 0.04);
    tl.to(cam, { x: 0, y: 0, duration: 0.03 }, at + 0.24);
  };
  const flash = (at, power) => from(flashEl, { opacity: power }, { opacity: 0, duration: 0.26, ease: "power2.out" }, at);

  /** Bring a block on screen the way the theme moves. Blocks of the first frame are already there. */
  function appear(node, at, { order = 0, distance = 60 } = {}) {
    if (at <= 0.06) return;
    tl.set(node, { opacity: 0 }, 0);
    const go = (a, b) => from(node, { opacity: 0, ...a }, { opacity: 1, duration: spring.duration, ease: spring.ease, ...b }, at);
    if (M.entrance === "slam") go({ y: distance * 3 * U, scale: 1.12, rotation: order % 2 ? 6 : -6 }, { y: 0, scale: 1, rotation: 0 });
    else if (M.entrance === "snap") go(order % 2 ? { x: distance * U } : { y: distance * U }, { x: 0, y: 0 });
    else if (M.entrance === "mask" && M.profile) from(node, { opacity: 1, clipPath: order % 2 ? "inset(-5% 105% -5% -5%)" : "inset(105% -5% -5% -5%)" }, { opacity: 1, clipPath: "inset(-5% -5% -5% -5%)", duration: spring.duration, ease: spring.ease }, at);
    else if (M.entrance === "rise") go({ y: distance * U }, { y: 0 });
    else if (M.entrance === "mask") from(node, { opacity: 1, clipPath: "inset(0% 0% 100% 0%)" }, { opacity: 1, clipPath: "inset(0% 0% 0% 0%)", duration: 0.5, ease: "power3.inOut" }, at);
    else if (M.entrance === "draw") from(node, { opacity: 1, clipPath: "inset(-12% 112% -12% -12%)" }, { opacity: 1, clipPath: "inset(-12% -12% -12% -12%)", duration: 0.45, ease: "power2.inOut" }, at);
    else if (M.entrance === "fade-scale") go({ scale: 0.82 }, { scale: 1 });
    else tl.set(node, { opacity: 1 }, at);
  }

  // ---------------------------------------------------------------- words
  const SLAMS = [
    (n, at) => from(n, { opacity: 0, scale: 2.3 }, { opacity: 1, scale: 1, duration: 0.24, ease: "expo.out" }, at),
    (n, at) => from(n, { opacity: 0, y: 190 * U, rotation: 7 }, { opacity: 1, y: 0, rotation: 0, duration: 0.3, ease: "back.out(1.7)" }, at),
    (n, at) => from(n, { opacity: 0, x: -260 * U, skewX: 24 }, { opacity: 1, x: 0, skewX: 0, duration: 0.28, ease: "expo.out" }, at),
    (n, at) => from(n, { opacity: 0, y: -170 * U, rotation: -9 }, { opacity: 1, y: 0, rotation: 0, duration: 0.3, ease: "expo.out" }, at),
  ];
  function wordIn(node, ink, word, i, scene) {
    const at = word.at;
    if (M.entrance === "slam") (word.hot ? SLAMS[0] : SLAMS[(i + scene.index) % SLAMS.length])(node, at);
    else if (M.entrance === "snap") from(node, { opacity: 0, y: word.size * (i % 2 ? -0.3 : 0.3) }, { opacity: 1, y: 0, duration: spring.duration, ease: spring.ease }, at);
    else if (M.entrance === "type") return void tl.set(node, { opacity: 1 }, at + 0.03);
    else if (M.entrance === "mask" || M.entrance === "draw") {
      tl.set(node, { opacity: 1 }, at);
      const up = M.entrance === "mask";
      from(ink, { clipPath: up ? "inset(-20% -12% 125% -12%)" : "inset(-20% 112% -30% -6%)", y: up ? word.size * 0.5 : 0 }, { clipPath: up ? "inset(-20% -12% -30% -12%)" : "inset(-20% -6% -30% -6%)", y: 0, duration: M.profile ? spring.duration : up ? 0.42 : 0.3, ease: M.profile ? spring.ease : up ? "power3.out" : "power2.out" }, at);
    } else if (M.entrance === "fade-scale") from(node, { opacity: 0, scale: 0.7, y: word.size * 0.25 }, { opacity: 1, scale: 1, y: 0, duration: spring.duration, ease: spring.ease }, at);
    else from(node, { opacity: 0, y: word.size * 0.55 }, { opacity: 1, y: 0, duration: spring.duration, ease: spring.ease }, at);
  }

  /** Words placed by layout.js. Each one enters when the voice says it. */
  function words(parent, scene, list, { still = false, plain = false, color = scene.tone.fg } = {}) {
    const tone = scene.tone;
    const holder = el(parent, "full");
    // Words cross each other for a few frames while they land; director.js guarantees the final gap.
    holder.setAttribute("data-layout-allow-overlap", "");
    const nodes = list.map((word, i) => {
      const box = el(holder, `word ${word.hot ? "f-hot" : "f-display"}`, { left: word.x, top: word.y, fontSize: word.size, width: word.w + 2, height: word.size, color });
      const kind = plain ? "color" : T.typography.emphasis === "signal" ? (tone.name === "base" ? "color" : "plate") : T.typography.emphasis;
      if (word.hot) {
        const pad = word.size * (kind === "box" ? 0.09 : 0.045);
        const area = { left: word.joined ? -1 : -pad, top: word.base - word.cap - pad - word.accent, width: word.w + (word.joined ? 1 : pad) + (word.reach || pad), height: word.cap + word.accent + pad * 2.4 + (T.typography.uppercase ? 0 : word.size * 0.16) };
        if (kind === "plate") {
          ignore(el(box, "plate", { ...area, background: tone.hot }));
          box.style.color = tone.hotInk;
        } else {
          box.style.color = tone.hot;
          if (kind === "box") {
            const line = `${2 * U}px solid ${tone.hot}`;
            ignore(el(box, "plate", { ...area, borderTop: line, borderBottom: line, borderLeft: word.joined ? "none" : line, borderRight: word.reach ? "none" : line }));
          }
        }
      }
      const ink = el(box, "ink", {}, word.t);
      if (scene.exit === "derrumbe") {
        // Loose letters replace the word only when it falls apart.
        const pieces = ignore(el(box, "pieces"));
        for (const char of word.t) el(pieces, "char", {}, char);
        tl.set(pieces, { opacity: 0 }, 0);
        tl.set(pieces, { opacity: 1 }, scene.end - 0.54);
        tl.set(ink, { opacity: 0 }, scene.end - 0.54);
      }
      if (scene.index === 0 && i === 0) {
        // Frame 0 is the thumbnail on social players: it must already show text.
        from(box, { scale: 1 + 0.1 * M.energy, rotation: -3 * M.energy }, { scale: 1, rotation: 0, duration: 0.3, ease: "expo.out", immediateRender: true }, 0);
      } else if (!still) {
        tl.set(box, { opacity: 0 }, 0);
        wordIn(box, ink, word, i, scene);
        if (word.hot) shake(word.at + 0.06, 9);
      }
      return box;
    });
    if (list.length && !still) {
      const settled = Math.max(...list.map((word) => word.at)) + 0.3;
      if (M.entrance === "type") {
        // Block cursor that waits after the last word typed.
        list.forEach((word, i) => {
          if (word.x + word.w + word.size * 0.62 > B.grid.x + B.grid.w + 24 * U) return;
          const cursor = ignore(el(holder, "plate", { left: word.x + word.w + word.size * 0.12, top: word.y + word.base - word.cap, width: word.size * 0.5, height: word.cap * 1.08, background: tone.hot }));
          tl.set(cursor, { opacity: 0 }, 0);
          const until = i < list.length - 1 ? list[i + 1].at + 0.03 : scene.end;
          tl.set(cursor, { opacity: 1 }, word.at + 0.03);
          if (i < list.length - 1) tl.set(cursor, { opacity: 0 }, until);
          else for (let t = word.at + 0.5, on = false; t < until; t += 0.4, on = !on) tl.set(cursor, { opacity: on ? 1 : 0 }, t);
        });
      } else if (scene.end - settled > 0.3 && T.typography.layout === "poster") from(holder, { scale: 1 }, { scale: 1.035, duration: scene.end - settled, ease: "none" }, settled);
    }
    return { holder, nodes };
  }

  /**
   * The spoken words as part of the page. `light`: the text is there and each word lights up when it
   * is heard. `reveal`: each word appears at that moment.
   */
  function speech(parent, scene, list, { mode = "light", role = "body", color = scene.tone.fg } = {}) {
    const holder = el(parent, "full");
    holder.setAttribute("data-layout-allow-overlap", "");
    const reveal = mode === "reveal";
    return list.map((word, i) => {
      const node = el(holder, `word f-${role}`, { left: word.x, top: word.y, fontSize: word.size, width: word.w + 2, height: word.size, color: reveal ? color : scene.tone.muted }, word.t);
      if (!reveal) tl.set(node, { color: word.marked ? scene.tone.hotInk : color }, word.at + 0.03);
      else if (scene.index || i) {
        tl.set(node, { opacity: 0 }, 0);
        if (["type", "snap", "slam"].includes(M.entrance)) tl.set(node, { opacity: 1 }, word.at + 0.03);
        else from(node, { opacity: 0, y: word.size * 0.25 }, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, word.at);
      }
      return node;
    });
  }

  /** Lines measured by layout.js. */
  function text(parent, spec, color, { dx = 0, dy = 0, cls = "" } = {}) {
    const node = el(parent, "full textblock");
    for (const line of spec.lines) el(node, `textline f-${spec.role} ${cls}`, { left: line.x + dx, top: line.y + dy, fontSize: spec.size, height: spec.size, color }, line.t);
    return node;
  }

  /** Surface with the borders, corners and frame of the theme. Children use its own coordinates. */
  function panel(parent, scene, box, { fill = scene.tone.surface, line = scene.tone.line, title = "", radius = T.shape.radius, head = 0, titleColor = scene.tone.muted, plain = false } = {}) {
    const node = el(parent, "panel", { left: box.x, top: box.y, width: box.w, height: box.h, background: fill, borderRadius: radius * U, boxShadow: T.shape.shadow });
    if (T.shape.borderWidth) ignore(el(node, "full", { border: `${T.shape.borderWidth * U}px solid ${line}`, borderRadius: radius * U }));
    if (plain) return node;
    const frame = T.shape.frame;
    if (frame === "callout") {
      // Measuring marks that stick out of each corner.
      const m = 13 * U;
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        ignore(el(node, "plate", { left: x * box.w - m, top: y * box.h - U, width: m * 2, height: 2 * U, background: scene.tone.hot }));
        ignore(el(node, "plate", { left: x * box.w - U, top: y * box.h - m, width: 2 * U, height: m * 2, background: scene.tone.hot }));
      }
    }
    if (!head) return node;
    const size = Math.min(20 * U, head * 0.44);
    if (frame === "ascii") {
      el(node, "f-mono tag", { left: 22 * U, top: -size * 0.62, fontSize: size, height: size * 1.2, lineHeight: 1.2, padding: `0 ${8 * U}px`, background: scene.tone.bg, color: scene.tone.hot }, `[ ${title || "sh"} ]`);
      return node;
    }
    if (frame === "window") {
      const row = ignore(el(node, "termhead", { left: 24 * U, top: head / 2 - 7 * U }));
      for (let i = 0; i < 3; i += 1) el(row, "dot", { width: 14 * U, height: 14 * U, marginRight: 9 * U, background: scene.tone.line });
    }
    if (title) el(node, "f-mono tag", { left: frame === "window" ? 110 * U : 24 * U, top: (head - size * 1.2) / 2, fontSize: size, height: size * 1.2, lineHeight: 1.2, color: titleColor }, title);
    if (T.shape.borderWidth) ignore(el(node, "plate", { left: 0, top: head, width: box.w, height: T.shape.borderWidth * U, background: line }));
    return node;
  }

  // ---------------------------------------------------------------- backdrops
  const BACKDROPS = {
    none() {},
    glow(scene, box) {
      const tone = scene.tone;
      canvas(box, scene.start, scene.end + 0.6, (c, t) => {
        [[0.2, 0.12, tone.hot, 0.26], [0.92, 0.78, tone.pop, 0.13]].forEach(([x, y, color, power], i) => {
          const cx = W * (x + 0.05 * Math.sin(t * 0.5 + i * 2));
          const cy = H * (y + 0.03 * Math.cos(t * 0.4 + i));
          const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.62);
          g.addColorStop(0, alpha(color, power));
          g.addColorStop(1, alpha(color, 0));
          c.fillStyle = g;
          c.fillRect(0, 0, W, H);
        });
      });
    },
    columns(scene, box) {
      const g = B.grid;
      canvas(box, scene.start, scene.end + 0.6, (c, t) => {
        c.fillStyle = alpha(scene.tone.fg, 0.16);
        const grow = clamp((t - scene.start) / 0.5);
        for (let i = 0; i <= 4; i += 1) c.fillRect(g.x + (g.w * i) / 4 - U / 2, 0, U, H * (scene.index ? grow : 1));
        c.fillStyle = scene.tone.fg;
        c.fillRect(g.x, g.top - 14 * U, g.w * (scene.index ? grow : 1), 3 * U);
      });
    },
    scanlines(scene, box) {
      canvas(box, scene.start, scene.end + 0.6, (c, t) => {
        c.fillStyle = alpha(scene.tone.hot, 0.045);
        for (let y = 0; y < H; y += 6 * U) c.fillRect(0, y, W, 2 * U);
        const beam = ((t * 0.22) % 1.2) * H;
        const g = c.createLinearGradient(0, beam - 130 * U, 0, beam);
        g.addColorStop(0, alpha(scene.tone.hot, 0));
        g.addColorStop(1, alpha(scene.tone.hot, 0.07));
        c.fillStyle = g;
        c.fillRect(0, beam - 130 * U, W, 130 * U);
      });
    },
    blueprint(scene, box) {
      canvas(box, scene.start, scene.end + 0.6, (c) => {
        const step = 24 * U;
        for (const [size, power] of [[step, 0.07], [step * 5, 0.17]]) {
          c.fillStyle = alpha(scene.tone.fg, power);
          for (let x = (W / 2) % size; x < W; x += size) c.fillRect(x, 0, U, H);
          for (let y = (H / 2) % size; y < H; y += size) c.fillRect(0, y, W, U);
        }
      });
    },
  };
  function runningHead(scene, box) {
    const g = B.grid;
    // It stays in the same place in every scene, so two of them coincide during a cross-fade.
    const label = (cls, style, text) => el(box, cls, style, text).setAttribute("data-layout-allow-overlap", "");
    // Over a solid half of the screen the label takes the ink of that half.
    const ink = (x) => (scene.plane && scene.plane.y <= g.top - 44 * U && x >= scene.plane.x && x < scene.plane.x + scene.plane.w ? scene.tone.hotInk : scene.tone.muted);
    if (B.head === "folio") {
      // Page number in the corner, as in a magazine. The front page has its own masthead.
      if (scene.type === "cover") return;
      const line = { top: g.top - 14 * U, fontSize: 20 * U, height: 24 * U, lineHeight: 1.2, color: scene.tone.muted };
      label("tag f-body", { ...line, left: g.x }, B.brand);
      return label("tag f-body", { ...line, right: W - g.x - g.w }, `${scene.index + 1} — ${B.scenes.length}`);
    }
    if (B.head === "none" || !["columns", "scanlines", "blueprint"].includes(T.decor.backdrop)) return;
    const page = `${String(scene.index + 1).padStart(2, "0")}/${String(B.scenes.length).padStart(2, "0")}`;
    const labels = { columns: [B.brand, page], scanlines: [`~/${B.brand.toLowerCase().replace(/\s+/g, "-")}`, `[${page}]`], blueprint: [`${B.brand} · ${page}`, `X ${Math.round(g.x)}  Y ${Math.round(g.top)}`] }[T.decor.backdrop];
    const size = 19 * U;
    const style = { top: g.top - 44 * U, fontSize: size, height: size * 1.2, lineHeight: 1.2, color: scene.tone.muted };
    const cls = `tag ${T.decor.backdrop === "columns" ? "f-body" : "f-mono"}`;
    label(cls, { ...style, color: ink(g.x), left: g.x }, labels[0]);
    label(cls, { ...style, color: ink(g.x + g.w - 1), right: W - g.x - g.w }, labels[1]);
  }

  // ---------------------------------------------------------------- subtitles
  function captions(scene, box) {
    if (!scene.captions) return;
    const { box: area, chunks, style } = scene.captions;
    const tone = scene.tone;
    const layer = el(box, "full");
    chunks.forEach((chunk, i) => {
      const until = Math.min(scene.end, chunk.end + 0.45, i < chunks.length - 1 ? chunks[i + 1].start - 0.05 : Infinity);
      const start = Math.max(scene.start, chunk.start - 0.05);
      const h = area.h;
      const pill = style === "pill";
      const bar = style === "documentary-bar";
      const pad = pill ? h * 0.22 : 0;
      const centered = !pill && !bar && T.typography.align === "center";
      const left = centered ? area.x + (area.w - chunk.width) / 2 : area.x;
      const group = el(layer, "caption", { left, top: area.y, width: chunk.width + pad * 2, height: h });
      if (pill) {
        Object.assign(group.style, { background: tone.plate, borderRadius: `${T.shape.radius ? h * 0.5 : h * 0.12}px` });
        if (scene.type === "tunel") group.style.boxShadow = `0 0 0 ${4 * U}px ${tone.plateInk}`; // the frames behind change colour
      }
      if (bar) {
        ignore(el(group, "plate", { left: -area.x - 60 * U, top: 0, width: W + 120 * U, height: h, background: tone.plate }));
        ignore(el(group, "plate", { left: -area.x - 60 * U, top: 0, width: W + 120 * U, height: 4 * U, background: tone.mark }));
      }
      tl.set(group, { opacity: 0 }, 0);
      tl.set(group, { opacity: 1 }, start);
      if (until < scene.end) tl.set(group, { opacity: 0 }, until);
      if (pill) from(group, { scale: 0.8, y: 14 * U }, { scale: 1, y: 0, duration: 0.16, ease: "back.out(2)" }, start);
      chunk.words.forEach((word, k) => {
        const rest = pill || bar ? tone.plateInk : style === "karaoke" ? tone.muted : tone.fg;
        const node = el(group, "capword f-body", { left: pad + word.x, top: 0, width: word.w + 2, height: h, fontSize: chunk.size, color: rest });
        if (style === "clean-shadow") node.style.textShadow = `0 ${2 * U}px ${14 * U}px ${tone.bg}, 0 0 ${4 * U}px ${tone.bg}`;
        const next = k < chunk.words.length - 1 ? chunk.words[k + 1].start : until;
        const at = word.start - 0.03;
        if (pill) {
          const mark = ignore(el(node, "plate", { left: -chunk.size * 0.09, top: h * 0.15, width: word.w + chunk.size * 0.18, height: h * 0.7, background: tone.mark, borderRadius: `${T.shape.radius ? h * 0.3 : h * 0.06}px` }));
          tl.set(mark, { opacity: 0 }, 0);
          tl.set(mark, { opacity: 1 }, at);
          if (next < until) tl.set(mark, { opacity: 0 }, next - 0.03);
        }
        const ink = el(node, "ink", {}, word.t);
        if (pill || style === "karaoke") {
          tl.set(ink, { color: pill ? tone.markInk : tone.hot }, at);
          if (next < until) tl.set(ink, { color: pill ? rest : tone.fg }, next - 0.03);
        }
      });
    });
  }

  // ---------------------------------------------------------------- scenes and cuts
  // 1 in the theme with the strongest tilt, 0 in those that keep everything straight.
  const tilt = Math.abs(T.typography.defaultTilt) / 2;
  const kit = { tilt, B, W, H, U, T, M, tl: safe, rnd, clamp, alpha, spring, el, ignore, canvas, film, svg, from, shake, flash, appear, words, speech, text, panel, paint: (fn) => painters.push(fn) };
  const HANDOVER = { "hard-cut": 0, cut: 0, scroll: 0.3, reveal: 0.8 }[M.transitionStyle] ?? 0.5;
  const boxes = [];
  const fronts = [];
  B.scenes.forEach((scene, index) => {
    scene.index = index;
    // Margins are applied by director.js with each network's own numbers.
    const box = el(cam, "scene", { background: scene.tone.bg, boxShadow: `0 0 0 ${60 * U}px ${scene.tone.bg}`, zIndex: index });
    boxes.push(box);
    box.id = `scene-${scene.id}`;
    box.setAttribute("data-layout-allow-safe-zone", "");
    if (HANDOVER) box.setAttribute("data-layout-allow-occlusion", "");
    const dissolve = M.transitionStyle === "reveal" && index % 3 === 0;
    if (index) {
      tl.set(box, { opacity: 0 }, 0);
      if (!dissolve) tl.set(box, { opacity: 1 }, scene.start);
    }
    // The outgoing scene stays underneath while the next one covers it.
    if (!scene.last) tl.set(box, { opacity: 0 }, scene.end + (HANDOVER ? HANDOVER + 0.02 : 0));
    BACKDROPS[T.decor.backdrop](scene, box);
    const behind = box.children.length;
    const inner = el(box, "full");
    if (M.depth) box.style.perspective = inner.style.perspective = `${900 * U}px`;
    runningHead(scene, box);
    DRAW[scene.type](scene, inner, kit);
    captions(scene, box);
    fronts.push([...box.children].slice(behind));
    if (!index) return void shake(0.02, 16);
    const at = scene.start;
    const previous = boxes[index - 1];
    if (M.transitionStyle === "cut") return void shake(at, 12);
    if (M.transitionStyle === "scroll") {
      // The page moves up in whole steps, like the output of a terminal.
      from(box, { y: H }, { y: 0, duration: HANDOVER, ease: spring.ease }, at);
      return void tl.to(previous, { y: -H, duration: HANDOVER, ease: spring.ease }, at);
    }
    if (M.transitionStyle === "reveal") {
      // The old text leaves before the new one can be read: two texts are never mixed.
      tl.to(fronts[index - 1], { opacity: 0, duration: 0.2, ease: "power1.out" }, at);
      if (dissolve) {
        from(box, { opacity: 0 }, { opacity: 1, duration: 0.42, ease: "power1.inOut" }, at + 0.2);
      } else from(box, { clipPath: index % 3 === 1 ? "inset(100% 0% 0% 0%)" : "inset(0% 0% 0% 100%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: HANDOVER, ease: spring.ease }, at);
      return;
    }
    if (M.transitionStyle === "slide") {
      from(box, { x: W }, { x: 0, duration: HANDOVER, ease: "power3.inOut" }, at);
      tl.to(previous, { x: -W, duration: HANDOVER, ease: "power3.inOut" }, at);
    } else if (M.transitionStyle === "wipe") from(box, { clipPath: "inset(0% 0% 100% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: HANDOVER, ease: "power4.inOut" }, at);
    else if (M.transitionStyle === "morph") from(box, { clipPath: `circle(0px at ${W / 2}px ${H * 0.5}px)` }, { clipPath: `circle(${Math.hypot(W, H) * 0.6}px at ${W / 2}px ${H * 0.5}px)`, duration: HANDOVER, ease: "power2.inOut" }, at);
    else if (M.transitionStyle === "fade-scale") {
      from(box, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power2.out" }, at);
      from(inner, { scale: 0.95 }, { scale: 1, duration: HANDOVER, ease: "power3.out" }, at);
    } else if (M.energy > 0.5) {
      // Loud themes dress the hard cut.
      if (scene.enter === "flash") flash(at, 0.8);
      if (scene.enter === "zoom") from(inner, { scale: 1.3 }, { scale: 1, duration: 0.34, ease: "expo.out" }, at);
      if (scene.enter === "barras") {
        const wipe = ignore(el(cam, "full", { zIndex: 90 }));
        const slats = 6;
        for (let i = 0; i < slats; i += 1) {
          const color = [scene.tone.bg, T.palette.accentAlt, T.palette.accent][i % 3];
          const slat = el(wipe, "plate", { left: -W * 0.1, top: (H / slats) * i - 1, width: W * 1.2, height: H / slats + 2, background: color });
          tl.set(slat, { x: -W * 1.3 }, 0);
          from(slat, { x: -W * 1.3 }, { x: 0, duration: 0.17, ease: "power3.in" }, at - 0.2 + (i % 3) * 0.012);
          tl.to(slat, { x: W * 1.3, duration: 0.2, ease: "power3.out" }, at + 0.02 + (i % 3) * 0.02);
        }
      }
    }
    shake(at, 16);
  });

  if (B.guides) {
    // Debug overlay (--debug-safe-zones): what the network covers with its own buttons.
    const g = B.guides;
    ignore(el(root, "full", { zIndex: 120, borderStyle: "solid", borderColor: alpha(T.palette.accentAlt, 0.35), borderTopWidth: g.top, borderRightWidth: g.right, borderBottomWidth: g.bottom, borderLeftWidth: g.left }));
  }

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
