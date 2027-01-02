/* Ep. 1: una partida real de Arrow Maze, resuelta por sus reglas sin la base de datos.
   Todo sale de t. datos.json trae los imports y las jugadas reales. */
export default async (kit) => {
  const { W, H, total, clamp, mix, ramp, land, leave, bounce, hit, random, title, blur } = kit;
  const D = await (await fetch(kit.asset("datos.json"))).json();
  const P = await (await fetch(kit.asset("palabras.json"))).json();
  const LIMA = "#D6F23C", TINTA = "#0C0E0A", ROJO = "#FF4326", PAPEL = "#F7F8F0", AZUL = "#2B4BFF";
  const S = Object.fromEntries(Object.keys(P).map((id) => [id, kit.scene(id).start]));
  const norm = (w) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const dice = (id, w, n = 1) => {
    const f = P[id].filter(([p]) => norm(p) === w)[n - 1];
    if (!f) throw new Error(`${id}: ${w}`);
    return S[id] + 0.1 + f[1];
  };
  const T = {
    rasga: dice("s1", "borre"), sigue: dice("s1", "y"), porque: dice("s2", "porque"), ni: dice("s2", "ni"),
    entran: dice("s3", "74"), cuantos: dice("s3", "cuantos"), cero: dice("s3", "0"),
    reves: dice("s4", "reves"), importa: dice("s4", "importa"), cae: dice("s5", "cayo"), compila: dice("s5", "compila"),
    nucleo: dice("s6", "nucleo"), interfaz: dice("s6", "interfaz"), base: dice("s6", "base"), cumple: dice("s6", "cumple"),
    borra: dice("s7", "borra"), corre: dice("s7", "corre"),
  };
  const R = 345, C = 84;

  // ---- la partida
  const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const flechas = D.ini.map((ids, i) => {
    const d = DIR[D.dir[i]];
    const cs = ids.map((s) => s.split(",").map(Number)).sort((a, b) => (a[0] - b[0]) * d[0] + (a[1] - b[1]) * d[1]);
    return { d, a: cs[0], b: cs.at(-1) };
  });
  const PASO = 0.4, JUEGO = D.jugadas.length * PASO + 0.2;
  const flecha = (x, f, off, color, ancho = 24) => {
    const q = ([a, b]) => [(a - 2.5) * C + f.d[0] * off * C, (b - 2.5) * C + f.d[1] * off * C];
    const [ax, ay] = q(f.a), [bx, by] = q(f.b);
    x.strokeStyle = x.fillStyle = color; x.lineWidth = ancho; x.lineCap = "round";
    x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke();
    x.save(); x.translate(bx, by); x.rotate(Math.atan2(f.d[1], f.d[0]));
    x.beginPath(); x.moveTo(40, 0); x.lineTo(-6, -31); x.lineTo(-6, 31); x.closePath(); x.fill(); x.restore();
  };
  const tablero = (x, g, viva, t) => {
    if (viva) for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { x.fillStyle = "#5b6150"; x.beginPath(); x.arc((a - 2.5) * C, (b - 2.5) * C, 6, 0, 7); x.fill(); }
    flechas.forEach((f, i) => {
      let off = 0, color = PAPEL, z = 1;
      D.jugadas.forEach(([j, r], k) => {
        if (j !== i) return;
        const u = (g - k * PASO) / (r === "blocked" ? 0.36 : 0.5);
        if (u <= 0) return;
        if (r === "blocked") { if (u < 1) { off = Math.sin(Math.PI * clamp(u * 1.3)) * 0.45; color = ROJO; } }
        else { off = u < 0.25 ? -0.3 * Math.sin(Math.PI * u * 4) : ((u - 0.25) / 0.75) ** 2 * 9; color = LIMA; }
      });
      if (off > 9.5) return;
      z = bounce(g, -0.45 + i * 0.03, 0.3); if (g >= 0) z = 1;
      const caida = viva ? 0 : t - T.cae - random(i) * 0.2;
      x.save();
      if (caida > 0) { const c = flechas[i], mx = ((c.a[0] + c.b[0]) / 2 - 2.5) * C, my = ((c.a[1] + c.b[1]) / 2 - 2.5) * C; x.translate((random(i + 5) - 0.5) * 900 * caida, Math.min(-420 * caida + 1900 * caida * caida, 470 + random(i + 70) * 150 - my)); x.translate(mx, my); x.rotate((random(i + 9) - 0.5) * 9 * Math.min(caida, 0.65 + random(i) * 0.1)); x.translate(-mx, -my); color = TINTA; off = 0; }
      else if (z !== 1) x.scale(clamp(z, 0, 2), clamp(z, 0, 2));
      flecha(x, f, off, color); x.restore();
    });
  };

  // ---- la base de datos
  const cilindro = (x, px, py, z, giro, cuerpo = PAPEL, rotulo = ["BASE DE", "DATOS"]) => {
    x.save(); x.translate(px, py); x.rotate(giro); x.scale(z, z);
    x.fillStyle = cuerpo; x.strokeStyle = TINTA; x.lineWidth = 12; x.lineJoin = "round";
    x.beginPath(); x.ellipse(0, 115, 150, 46, 0, 0, Math.PI); x.lineTo(-150, -115); x.ellipse(0, -115, 150, 46, 0, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.ellipse(0, -115, 150, 46, 0, 0, 7); x.fillStyle = AZUL; x.fill(); x.stroke();
    x.fillStyle = TINTA; x.textAlign = "center"; x.font = `900 74px "${kit.fonts.display}"`;
    x.fillText(rotulo[0], 0, 22, 260); x.fillText(rotulo[1], 0, 102, 260);
    x.restore();
  };
  const cable = (x, ax, ay, bx, by, color, ancho, comba, hasta = 1) => {
    x.strokeStyle = color; x.lineWidth = ancho; x.lineCap = "round"; x.beginPath();
    for (let i = 0; i <= 30; i++) { const u = (i / 30) * hasta, px = mix(ax, bx, u), py = mix(ay, by, u) + Math.sin(Math.PI * u) * comba; i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.stroke();
  };

  // ---- los 74 imports, desde el archivo real que los hace
  const anillo = [...D.archivos].sort((a, b) => random(a[0].length * 7 + a[2]) - random(b[0].length * 7 + b[2]));
  const lineas = []; anillo.forEach(([n, capa, k], i) => { const a = (i / anillo.length) * Math.PI * 2; for (let j = 0; j < k; j++) lineas.push({ a: a + (k > 1 ? (j / (k - 1) - 0.5) * 0.09 : 0), r: i % 2 ? 680 : 570 }); });
  const turno = lineas.map((_, i) => i).sort((a, b) => random(a + 300) - random(b + 300));
  const orden = []; turno.forEach((l, k) => { orden[l] = k; });
  const cuando = (i) => T.entran - 0.15 + (orden[i] / 74) * 1.35;

  const fondo = (t) => (t < T.rasga + 0.12 ? LIMA : t < S.s3 ? TINTA : t < T.cae - 0.05 ? LIMA : t < S.s6 ? ROJO : t < T.borra + 0.35 ? LIMA : TINTA);
  const oscuro = (t) => fondo(t) === TINTA;
  const golpes = [[T.rasga, 1.3], [T.sigue, 0.5], [T.cero, 0.8], [T.reves, 0.6], [T.cae, 1.6], [T.cumple, 0.9], [T.borra + 0.25, 1.3]];

  const camara = (t) => {
    let z = mix(0.98, 1.06, ramp(t, 0, T.rasga)), cx = 75, cy = 5, g = 0; if (t >= T.rasga) { const u = 1 - land(t, T.rasga + 0.3, 0.5); cx *= u; cy *= u; }
    if (t >= T.rasga) { const u = land(t, T.sigue - 0.15, 0.4); z = mix(mix(1.06, 0.98, land(t, T.rasga, 0.3)), 1.28, u); g = mix(0.05, -0.05, u) + (t - T.rasga) * 0.018; }
    if (t >= S.s2) { const u = land(t, S.s2, 0.5); z = mix(1.28, 0.88, u); g = mix(0, 0.1, u) - (t - S.s2) * 0.05; }
    if (t >= S.s3) { const u = land(t, S.s3, 0.5); z = mix(0.88, 0.76, u) + 0.16 * ramp(t, T.cuantos, T.cero) + 0.1 * land(t, T.cero, 0.25); g = (t - S.s3) * 0.11 - 0.2; }
    if (t >= S.s4) { const u = land(t, S.s4, 0.45); z = mix(1.0, 1.02, u); cx = 70 * u; cy = 60 * u; g = mix(0.25, 0, u) + Math.sin((t - S.s4) * 1.3) * 0.02; }
    if (t >= T.cae) { z = mix(1.02, 0.86, land(t, T.cae, 0.3)); cx = 0; cy = 0; g = -0.08 + (t - T.cae) * 0.06; }
    if (t >= S.s6) { const u = land(t, S.s6, 0.5), v = ramp(t, T.nucleo, T.interfaz); z = mix(0.86, 0.98, u) + v * 0.1; cx = 90 * v; cy = 70 * v; g = -0.02; }
    if (t >= S.s7) { const u = land(t, S.s7, 0.4); z = mix(1.08, 0.98, u); cx = 90 * (1 - u); cy = 70 * (1 - u); }
    if (t >= T.corre) { z = mix(0.98, 1.22, land(t, T.corre, 0.4)) + (t - T.corre) * 0.02; g = (t - T.corre) * 0.03; }
    let s = 0; golpes.forEach(([a, f]) => { s += hit(t, a, 0.35) * f; });
    return { z: z * (1 + s * 0.04), cx, cy, g: g + Math.sin(t * 71) * s * 0.02, sx: Math.sin(t * 97) * s * 24, sy: Math.cos(t * 83) * s * 24 };
  };

  const partida = (t) => {
    const ini = t < S.s6 ? 0 : S.s6 + 0.9;
    if (t >= T.corre - 0.1) return (t - T.corre + 0.1) * 1.62 % (JUEGO + 0.05) ;
    const m = JUEGO + 0.05, d = t - ini; return d < 0 ? d + m : d % m;
  };
  const DB = [315, 425];

  const mundo = (x, t) => {
    const k = camara(t), o = oscuro(t);
    x.fillStyle = fondo(t); x.fillRect(0, 0, W, H);
    x.save(); x.translate(W / 2 + k.sx, H * 0.575 + k.sy); x.rotate(k.g); x.scale(k.z, k.z); x.translate(-k.cx, -k.cy);
    // ondas del golpe
    for (const [a, f] of golpes) { const u = (t - a) / 0.6; if (u > 0 && u < 1) { x.globalAlpha = 1 - u; x.strokeStyle = o ? LIMA : TINTA; x.lineWidth = 26 * (1 - u) * f; x.beginPath(); x.arc(0, 0, R + u * 700, 0, 7); x.stroke(); x.globalAlpha = 1; } }
    // imports
    if (t >= S.s3 && t < T.cae) {
      const sale = 1 - ramp(t, S.s4 - 0.1, S.s4 + 0.3);
      anillo.forEach(([n], i) => {
        const a = (i / anillo.length) * Math.PI * 2, r = (i % 2 ? 680 : 570) + 26, p = land(t, S.s3 + i * 0.012, 0.3) * sale; if (p <= 0) return;
        x.save(); x.rotate(a); x.translate(mix(1100, r, p), 0); if (Math.cos(a + k.g) < 0) { x.rotate(Math.PI); x.textAlign = "right"; } else x.textAlign = "left";
        x.fillStyle = TINTA; x.font = `700 25px "${kit.fonts.mono}"`; x.textBaseline = "middle"; x.globalAlpha *= clamp((Math.sin(a + k.g) + 0.5) / 0.15); x.fillText(n.slice(0, 24), 0, 0); x.restore();
      });
      lineas.forEach((l, i) => {
        const p = land(t, cuando(i), 0.22) * sale; if (t < cuando(i) || p <= 0) return;
        const late = T.cero < t ? hit(t, T.cero + (orden[i] % 9) * 0.03, 0.4) : 0;
        x.save(); x.rotate(l.a); const fin = mix(l.r, R + 20, p), ini = sale < 1 ? l.r : l.r;
        x.strokeStyle = x.fillStyle = t > T.cero ? AZUL : TINTA; x.lineWidth = 7 + late * 6; x.beginPath(); x.moveTo(ini, 0); x.lineTo(fin + 18, 0); x.stroke();
        x.beginPath(); x.moveTo(fin - 4, 0); x.lineTo(fin + 30, -15); x.lineTo(fin + 30, 15); x.fill(); x.restore();
      });
    }
    // núcleo
    const roto = t >= T.cae && t < S.s6 + 0.05;
    const abre = t >= S.s6 ? land(t, S.s6, 0.45) : 1;
    const zn = t >= S.s6 && t < S.s6 + 0.5 ? bounce(t, S.s6, 0.5) : 1;
    x.save(); x.scale(Math.max(0.01, zn), Math.max(0.01, zn));
    if (!roto) {
      x.fillStyle = TINTA; x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill();
      x.strokeStyle = o ? LIMA : TINTA; x.lineWidth = 14; x.stroke();
      if (abre > 0.3) { x.save(); x.beginPath(); if (!(t > T.sigue && t < S.s2 || t > T.corre)) { x.arc(0, 0, R - 6, 0, 7); x.clip(); } tablero(x, partida(t), true, t); x.restore(); }
    } else {
      // el disco se parte en gajos
      for (let i = 0; i < 9; i++) { const c = t - T.cae, a = (i / 9) * 6.283, m = a + 0.35; x.save(); x.translate(Math.cos(m) * 620 * Math.min(c, 0.7), Math.min(Math.sin(m) * 420 * c + 1500 * c * c * (0.6 + random(i)), 380 + random(i + 20) * 200)); x.rotate((random(i + 3) - 0.5) * 4 * Math.min(c, 0.7)); x.fillStyle = TINTA; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a, a + 0.7); x.fill(); x.restore(); }
      tablero(x, -1, false, t);
    }
    x.restore();

    // base de datos, según la escena
    const [dx, dy] = DB, ex = R * 0.6, ey = R * 0.8;
    if (t < S.s2) {
      const u = clamp((t - T.rasga) / 0.75), tira = ramp(t, 0, T.rasga);
      if (t < T.rasga) { cable(x, ex, ey, dx, dy - 130, TINTA, 30, 70 * (1 - tira)); cable(x, ex, ey, dx, dy - 130, ROJO, 12, 70 * (1 - tira)); cilindro(x, dx + tira * 36 + Math.sin(t * 60) * tira * 5, dy + tira * 46, 1, 0.12 + tira * 0.1); }
      else if (u < 1) cilindro(x, dx + 36 + u * 420, dy + 46 + u * 900, 1 + u * 2.6, 0.2 + u * 3);
      if (t >= T.rasga) { const c = t - T.rasga; cable(x, ex, ey, ex + 90 + Math.sin(t * 9) * 40 * Math.exp(-c), ey + 120 * ramp(c, 0, 0.5), ROJO, 14, 30); for (let i = 0; i < 26; i++) { const a = random(i) * 6.28, r = (1 - Math.exp(-4 * c)) * (200 + 500 * random(i + 50)); x.globalAlpha = clamp(1.1 - c * 1.2); x.fillStyle = i % 3 ? LIMA : ROJO; x.fillRect(ex + 60 + Math.cos(a) * r, ey + 50 + Math.sin(a) * r, 18, 18); } x.globalAlpha = 1; }
    } else if (t < S.s3) {
      // rebota contra un núcleo que no tiene dónde conectarla
      const c = t - S.s2, n = 0.62, j = Math.floor(c / n), v = (c % n) / n, d = R + 150 + 330 * Math.abs(Math.cos(Math.PI * v)) , a = -1.05 + j * 1.15 + 0.5 * v;
      cilindro(x, Math.cos(a) * d, Math.sin(a) * d, 0.72, a + 1.57 + Math.sin(c * 5) * 0.2, "#8c9382");
      const h = Math.exp(-Math.abs(v - 0.5) * 16); x.strokeStyle = ROJO; x.lineWidth = 20 * h; x.beginPath(); x.arc(0, 0, R + 24, a - 0.35, a + 0.35); x.stroke();
    } else if (t >= S.s4 && t < T.cae) {
      const p = land(t, S.s4, 0.4); cilindro(x, mix(900, dx + 60, p), dy + 20, 1, 0.1);
      if (t > T.reves - 0.08) { const q = ramp(t, T.reves - 0.08, T.reves + 0.3); cable(x, ex * 0.6, ey * 0.6, dx, dy - 70, ROJO, 34, 0, q); const u = q, px = mix(ex * 0.6, dx, u), py = mix(ey * 0.6, dy - 70, u); x.save(); x.translate(px, py); x.rotate(Math.atan2(dy - 70 - ey * 0.6, dx - ex * 0.6)); x.fillStyle = ROJO; x.beginPath(); x.moveTo(62, 0); x.lineTo(-20, -52); x.lineTo(-20, 52); x.fill(); x.restore(); }
    } else if (t >= T.cae && t < S.s6) {
      const c = t - T.cae; cilindro(x, dx + 60 + 700 * c, dy + 20 - 500 * c + 1900 * c * c, 1, 0.1 + c * 4);
    } else if (t >= S.s6) {
      // la interfaz: un enchufe que pertenece al núcleo
      const q = bounce(t, T.interfaz - 0.12, 0.35), ang = Math.atan2(ey, ex); if (t > T.interfaz - 0.12) {
        x.save(); x.rotate(ang); x.translate(R - 12, 0); x.scale(clamp(q, 0, 1.3), clamp(q, 0, 1.3)); x.fillStyle = TINTA; x.strokeStyle = PAPEL; x.lineWidth = 9; x.beginPath(); x.roundRect(0, -78, 84, 156, 18); x.fill(); x.stroke(); x.fillStyle = PAPEL; x.fillRect(46, -46, 50, 22); x.fillRect(46, 24, 50, 22); x.restore();
      }
      const fuera = t >= T.borra + 0.25, u = clamp((t - T.borra - 0.25) / 0.7), e = clamp((t - T.base + 0.15) / (T.cumple - T.base + 0.17)), cerca = e * e;
      if (t > T.base - 0.15 && u < 1) {
        const r = mix(1150, R + 82, cerca) + (fuera ? u * 1100 : 0) + (t > T.borra - 0.3 && !fuera ? ramp(t, T.borra - 0.3, T.borra + 0.25) * 14 * (1 + Math.sin(t * 70)) : 0);
        x.save(); x.rotate(ang); x.translate(r, 0); x.fillStyle = ROJO; x.strokeStyle = TINTA; x.lineWidth = 9; x.fillRect(-34, -46, 50, 22); x.fillRect(-34, 24, 50, 22); x.beginPath(); x.roundRect(0, -66, 70, 132, 16); x.fill(); x.stroke(); x.restore();
        cilindro(x, Math.cos(ang) * (r + 210), Math.sin(ang) * (r + 210), 1, 0.12 + (fuera ? u * 4 : 0));
      }
    }
    x.restore();
  };

  const caja = (x, y, txt, t, a, fondoC, color, size = 34) => {
    if (t < a) return; const p = land(t, a, 0.2); x.save(); x.font = `700 ${size}px "${kit.fonts.mono}"`; const w = x.measureText(txt).width + 56; x.translate(W / 2, y + (1 - p) * 90); x.globalAlpha = p; x.fillStyle = fondoC; x.beginPath(); x.roundRect(-w / 2, -size * 1.05, w, size * 2.1, 14); x.fill(); x.fillStyle = color; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 0, 2); x.restore();
  };
  const Y = H * 0.135;
  return (x, t) => {
    blur(x, t, 4, (c, u) => mundo(c, Math.max(0, u)));
    for (const a of [T.rasga + 0.12, S.s3, T.cae - 0.05, S.s6]) if (t >= a && t < a + 0.05) { x.fillStyle = PAPEL; x.globalAlpha = 0.6; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
    const f = fondo(t), o = oscuro(t), c1 = o ? PAPEL : TINTA, c2 = o ? LIMA : ROJO;
    const tit = (lines, until, extra = {}) => title(x, t, lines.map(([text, at, color]) => ({ text, at: at - (at > 0 ? 0.05 : 0), color: color || c1 })), { y: Y, size: 205, gap: 1.1, halo: f, until, ...extra });
    if (t < T.sigue - 0.05) tit([["LE BORRÉ LA", 0], ["BASE DE DATOS", 0, t < T.rasga + 0.12 ? TINTA : LIMA]], T.sigue - 0.05, { y: Y + 88, size: 185 });
    else if (t < S.s2) tit([["Y LA PARTIDA", T.sigue], ["SIGUE", dice("s1", "sigue"), LIMA]], S.s2);
    else if (t < S.s3) t < T.porque - 0.05 ? tit([["¿POR QUÉ?", dice("s2", "que"), LIMA]], S.s3) : tit([["SUS REGLAS", T.porque], ["NI SABÍAN", T.ni], ["QUE EXISTÍA", dice("s2", "existia"), LIMA]], S.s3, { size: 175 });
    else if (t < S.s4) {
      if (t < T.cuantos - 0.1) {
        const n = Math.round(74 * clamp((t - T.entran + 0.15) / 1.4));
        if (t < T.entran - 0.1) tit([["MIRA LOS", S.s3], ["IMPORTS", dice("s3", "imports")]], S.s4);
        else tit([[`${n} ENTRAN`, 0], ["A LAS REGLAS", dice("s3", "las")]], S.s4);
      } else tit([["¿Y CUÁNTOS SALEN?", T.cuantos], ["CERO", T.cero, AZUL]], S.s4, { size: 270, gap: 1.35 });
    } else if (t < T.cae - 0.05) tit([["METO UNO", dice("s4", "uno")], ["AL REVÉS", T.reves, ROJO]], T.cae);
    else if (t < S.s6) tit([["SE CAYÓ TODO", T.cae], ["NO COMPILA", T.compila, PAPEL]], S.s6);
    else if (t < S.s7) {
      if (t < T.nucleo - 0.05) tit([["¿LA SALIDA?", dice("s6", "salida")]], S.s7); else if (t < T.base - 0.05) tit([["EL NÚCLEO PIDE", T.nucleo], ["UNA INTERFAZ", T.interfaz, AZUL]], S.s7);
      else tit([["Y LA BASE", T.base], ["LA CUMPLE", T.cumple, AZUL]], S.s7);
    } else if (t < T.borra - 0.05) tit([["HAZ LA", dice("s7", "haz")], ["PRUEBA", dice("s7", "prueba")]], 99);
    else if (t < T.corre - 0.05) tit([["BORRA TU", T.borra], ["BASE DE DATOS", dice("s7", "base"), t < T.borra + 0.35 ? ROJO : LIMA]], 99);
    else tit([["CORRE TUS", T.corre], ["REGLAS", dice("s7", "reglas"), LIMA]], 99, { size: 260 });
    // código y error reales
    if (t >= S.s4 && t < T.cae) { const txt = "import { SqliteProgressRepository }"; caja(x, H * 0.395, txt.slice(0, Math.ceil(ramp(t, T.reves, T.importa + 0.5) * txt.length)) || " ", t, T.reves, TINTA, LIMA, 40); }
    if (t >= T.cae && t < S.s6) { caja(x, H * 0.46, "✘ Could not resolve", t, T.cae + 0.25, TINTA, PAPEL, 48); caja(x, H * 0.525, "infrastructure/persistence/sqlite", t, T.cae + 0.4, TINTA, LIMA, 38); }
    if (t > T.corre + 0.2) caja(x, H * 0.845, "@jrgil20", t, T.corre + 0.2, LIMA, TINTA, 42);
    if (t > T.sigue && t < S.s2) caja(x, H * 0.845, "Arrow Maze · sin infraestructura", t, T.sigue + 0.2, LIMA, TINTA, 36);
  };
};
