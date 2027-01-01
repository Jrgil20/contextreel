/* Runs inside the composition of a continuous shot, as a module. `start` gives the author's function
   the tools below and registers one paused timeline that asks for the picture of each moment. */
function buildKit(B) {
  const canvas = document.getElementById("plano");
  const main = canvas.getContext("2d");
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, p) => a + (b - a) * p;
  /** 0 before a, 1 after b, smooth between them. */
  const ramp = (t, a, b) => {
    const p = clamp((t - a) / (b - a || 1e-6));
    return p * p * (3 - 2 * p);
  };
  /** Arrives fast and settles: for what lands on a word. */
  const land = (t, at, seconds = 0.25) => 1 - (1 - clamp((t - at) / seconds)) ** 4;
  /** Starts slow and leaves fast: for what falls or is launched. */
  const leave = (t, at, seconds = 0.4) => clamp((t - at) / seconds) ** 3;
  /** Lands a little too far and comes back. */
  const bounce = (t, at, seconds = 0.4) => {
    const p = clamp((t - at) / seconds);
    return 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
  };
  /** 1 on the hit and quickly 0: for shakes, flashes and swellings. */
  const hit = (t, at, seconds = 0.3) => (t < at ? 0 : Math.exp((-4 * (t - at)) / seconds));
  /** Always the same number between 0 and 1 for the same n. */
  const random = (n) => {
    const s = Math.sin((n + (B.seed % 9973)) * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const key = (word) => String(word).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
  const scene = (id) => {
    const found = B.scenes.find((item) => item.id === id);
    if (!found) throw new Error(`No existe la escena ${id}.`);
    return found;
  };
  /** Second in which the voice says a word of a scene. */
  const word = (id, text, nth = 1) => {
    const found = scene(id).words.filter((item) => item.key === key(text))[nth - 1];
    if (!found) throw new Error(`La voz de ${id} no dice «${text}».`);
    return found.start;
  };
  /** Value of the last pair [second, value] already reached. */
  const step = (pairs, t) => pairs.reduce((value, [at, next]) => (t >= at ? next : value), pairs[0][1]);

  /** Big text, one line per entry: { text, at, color }. Every line lands on its moment. */
  function title(x, t, lines, { y = B.H * 0.5, width = B.W * 0.88, size = B.W * 0.24, font = B.fonts.display, weight = 900, gap = 0.9, halo = null, until = Infinity } = {}) {
    if (t >= until) return;
    x.save();
    x.textAlign = "center";
    x.textBaseline = "alphabetic";
    x.lineJoin = "round";
    let top = y;
    lines.forEach(({ text, at = 0, color = B.palette.textPrimary }, i) => {
      x.font = `${weight} 100px "${font}"`;
      const px = Math.min(size, (100 * width) / Math.max(1, x.measureText(text).width));
      const line = top + px * 0.76;
      top += px * gap;
      if (t < at) return;
      // The first line of a video is complete in its first frame.
      const p = at <= 0 ? 1 : land(t, at, 0.14);
      x.save();
      x.globalAlpha *= 0.3 + 0.7 * p;
      x.translate(B.W / 2, line - px * 0.35);
      x.rotate((i % 2 ? 1 : -1) * (1 - p) * 0.1);
      x.scale(mix(1.8, 1, p), mix(1.8, 1, p));
      x.font = `${weight} ${px}px "${font}"`;
      if (halo) {
        x.lineWidth = px * 0.14;
        x.strokeStyle = halo;
        x.strokeText(text, 0, px * 0.35);
      }
      x.fillStyle = color;
      x.fillText(text, 0, px * 0.35);
      x.restore();
    });
    x.restore();
  }

  /** Motion blur: paints `count` moments of the same frame and averages them. */
  let scratch = null;
  function blur(x, t, count, paint) {
    scratch ||= Object.assign(document.createElement("canvas"), { width: B.W, height: B.H });
    const s = scratch.getContext("2d");
    for (let i = 0; i < count; i += 1) {
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.globalAlpha = 1;
      s.clearRect(0, 0, B.W, B.H);
      paint(s, Math.min(B.total, t + (i / count) * 0.02));
      x.globalAlpha = 1 / (i + 1);
      x.drawImage(scratch, 0, 0);
    }
    x.globalAlpha = 1;
  }

  const asset = (name) => new URL(`assets/plano/${name}`, document.baseURI).href;
  const image = async (name) => {
    const node = new Image();
    node.src = asset(name);
    await node.decode();
    return node;
  };
  const font = async (family, name, weight = "100 900") => {
    const face = await new FontFace(family, `url(${asset(name)})`, { weight }).load();
    document.fonts.add(face);
    return family;
  };
  return { main, kit: { ...B, canvas, clamp, mix, ramp, land, leave, bounce, hit, random, scene, word, step, title, blur, asset, image, font } };
}

async function start(create) {
  const B = window.__storyboard;
  const { main, kit } = buildKit(B);
  await Promise.all([...document.fonts].map((face) => face.load()));
  const draw = await create(kit);
  if (typeof draw !== "function") throw new Error("plano.js debe exportar por defecto una función que devuelva (x, t) => { … }.");
  const clock = {
    value: 0,
    get t() { return this.value; },
    set t(t) {
      this.value = t;
      main.setTransform(1, 0, 0, 1, 0, 0);
      main.globalAlpha = 1;
      main.globalCompositeOperation = "source-over";
      main.clearRect(0, 0, B.W, B.H);
      main.save();
      draw(main, t);
      main.restore();
    },
  };
  const tl = gsap.timeline({ paused: true });
  tl.fromTo(clock, { t: 0 }, { t: B.total, duration: B.total, ease: "none" }, 0);
  document.getElementById("root").dataset.ready = "1";
  window.__timelines.contextreel = tl;
  tl.seek(0);
}
