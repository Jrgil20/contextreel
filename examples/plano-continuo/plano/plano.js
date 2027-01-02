/* Three queues seen from above, in one shot without cuts. People advance in every frame; the jam,
   the camera and the words land on the voice. Everything is computed from `t`: no state, no clock. */
export default async (kit) => {
  const { W, H, palette: C, clamp, mix, ramp, land, hit, random, word, scene, title, blur } = kit;
  const LANE = W * 0.3;
  const GAP = H * 0.085;
  const COUNTER = -H * 0.3;
  const MINE = 1;
  const PEOPLE = 42;
  const ME = 9;
  const CROWD = `color-mix(in srgb, ${C.bg} 62%, ${C.textPrimary})`;

  const s = Object.fromEntries(["s1", "s2", "s3", "s4", "s5"].map((id) => [id, scene(id)]));
  const jam = word("s3", "traba");
  const wins = word("s4", "una");
  const lose = word("s5", "dos");

  /* How many people each queue has served at t. Mine is slow at first, then jams. */
  const served = (lane, t) => {
    const even = (from, to, speed) => Math.max(0, Math.min(t, to) - from) * speed;
    if (lane === MINE) return even(0, s.s2.start, 0.35) + even(s.s2.start, jam, 0.7) + even(jam, kit.total, 0.1);
    const fast = lane === 2 ? 2.6 : 1.3;
    return even(0, s.s2.start, 1.7) + even(s.s2.start, jam, 0.7) + even(jam, kit.total, fast);
  };
  /* People walk one place at a time: most of the move happens in the first half of each turn. */
  const walked = (value) => Math.floor(value) + ramp(value % 1, 0, 0.55);

  const person = (x, px, py, size, color, turn) => {
    x.save();
    x.translate(px, py);
    x.rotate(turn);
    x.fillStyle = color;
    x.beginPath();
    x.roundRect(-size * 0.5, -size * 0.17, size, size * 0.34, size * 0.17);
    x.fill();
    // Arms forward: read as people, not as eyes. No black: a dark head over a letter looks like an accent.
    x.fillRect(-size * 0.46, -size * 0.34, size * 0.15, size * 0.36);
    x.fillRect(size * 0.31, -size * 0.34, size * 0.15, size * 0.36);
    x.fillStyle = C.bg;
    x.beginPath();
    x.arc(0, -size * 0.05, size * 0.19, 0, 7);
    x.fill();
    x.restore();
  };

  const camera = (t) => {
    const close = 1 - ramp(t, s.s2.start - 0.35, s.s2.start + 0.5);
    const jammed = ramp(t, jam - 0.35, jam + 0.1) * (1 - ramp(t, s.s4.start - 0.3, s.s4.start + 0.5));
    const final = ramp(t, s.s5.start - 0.3, s.s5.start + 0.6);
    return {
      zoom: 1 + close * 0.9 + jammed * 1.1 + final * 0.12 + hit(t, wins) * 0.06 + hit(t, lose) * 0.08 + t * 0.002,
      x: Math.sin(t * 0.7) * W * 0.012,
      y: mix(-H * 0.03, H * 0.4, close) + jammed * (COUNTER * 0.72 + H * 0.05),
      turn: close * -0.13 + jammed * 0.1 + final * 0.05 * Math.sin((t - s.s5.start) * 1.6),
    };
  };

  const world = (x, t) => {
    const view = camera(t);
    x.fillStyle = C.bg;
    x.fillRect(0, 0, W, H);
    x.save();
    x.translate(W / 2, H * 0.5);
    x.rotate(view.turn);
    x.scale(view.zoom, view.zoom);
    x.translate(-view.x, -view.y);
    for (let lane = 0; lane < 3; lane += 1) {
      const lx = (lane - 1) * LANE;
      const mine = lane === MINE;
      const fade = mine ? 1 : 0.35 + 0.65 * ramp(t, s.s2.start - 0.4, s.s2.start + 0.1);
      const winner = lane === 2 ? land(t, wins, 0.3) : 0;
      x.globalAlpha = fade;
      if (winner) {
        x.fillStyle = C.accent;
        x.globalAlpha = winner * 0.22;
        x.fillRect(lx - LANE * 0.44, COUNTER, LANE * 0.88, H * 1.6 * winner);
        x.globalAlpha = 1;
      }
      const count = walked(served(lane, t));
      for (let i = 0; i < PEOPLE; i += 1) {
        const place = i - count;
        if (place < -2.5) continue;
        const sway = Math.sin(t * 2.2 + random(i * 7 + lane * 31) * 6.3);
        // The served ones leave by the side of the counter.
        const gone = clamp(-place);
        const px = lx + (random(i + lane * 50) - 0.5) * LANE * 0.12 + gone * LANE * 0.34 + sway * W * 0.005;
        const py = COUNTER + GAP * (place + 1) - gone * GAP * 0.9;
        const me = mine && i === ME;
        x.globalAlpha = fade * (1 - clamp(-place - 1));
        const shake = mine && place > -0.5 && place < 0.6 ? hit(t, jam, 1.2) * Math.sin(t * 60) * 0.25 : 0;
        person(x, px, py, W * (me ? 0.13 : 0.115), me ? C.accent : CROWD, sway * 0.12 + shake);
      }
      x.globalAlpha = fade;
      x.fillStyle = mine && t > jam ? C.accent : C.textPrimary;
      x.fillRect(lx - LANE * 0.4, COUNTER - GAP * 0.55, LANE * 0.8, GAP * 0.5);
    }
    // Coins that fall where the queue jams, and keep rolling.
    for (let i = 0; i < 22 && t > jam; i += 1) {
      const age = t - jam - random(i) * 0.25;
      if (age < 0) continue;
      const far = 1 - Math.exp(-2.2 * age);
      const angle = random(i + 90) * 6.28;
      x.globalAlpha = 1 - ramp(t, s.s4.start, s.s4.start + 0.6);
      x.fillStyle = C.accent;
      x.beginPath();
      x.ellipse(Math.cos(angle) * far * LANE * (0.5 + random(i + 40)), COUNTER + GAP * 0.4 + Math.sin(angle) * far * GAP * 2.2 + age * 9, W * 0.016, W * 0.016 * Math.abs(Math.cos(age * 7 + i)) + 2, 0, 0, 7);
      x.fill();
    }
    x.restore();
  };

  const band = (x, y, height) => {
    x.fillStyle = C.bg;
    x.globalAlpha = 0.9;
    x.fillRect(0, y, W, height);
    x.globalAlpha = 1;
  };

  return (x, t) => {
    blur(x, t, 5, world);
    const halo = C.bg;
    title(x, t, [{ text: "TU FILA" }, { text: "SIEMPRE ES" }, { text: "LA LENTA", at: 0, color: C.accent }], { y: H * 0.34, halo, until: word("s1", "no") - 0.05 });
    title(x, t, [{ text: "NO ES", at: word("s1", "no") }, { text: "MALA SUERTE", at: word("s1", "mala"), color: C.accent }], { y: H * 0.4, halo, until: s.s2.start });
    title(x, t, [{ text: "3 CAJAS", at: word("s2", "tres") }, { text: "IGUALES", at: word("s2", "igual"), color: C.accent }], { y: H * 0.42, halo, until: s.s3.start });
    title(x, t, [{ text: "ALGUIEN", at: word("s3", "alguien") }, { text: "SE TRABA", at: jam, color: C.accent }], { y: H * 0.52, halo, until: s.s4.start });
    title(x, t, [{ text: "GANA 1", at: word("s4", "gana") }, { text: "Y NO ES", at: word("s4", "no") }, { text: "LA TUYA", at: word("s4", "tuya"), color: C.accent }], { y: H * 0.4, halo, until: s.s5.start });
    if (t >= s.s5.start) {
      band(x, H * 0.37, H * 0.25 * land(t, s.s5.start, 0.2));
      title(x, t, [{ text: "PIERDES", at: word("s5", "pierdes") }, { text: "2 DE CADA 3", at: lose, color: C.accent }], { y: H * 0.39 });
    }
  };
};
