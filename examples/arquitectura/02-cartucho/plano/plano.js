/* Ep. 2: una consola de píxeles. La ranura es el puerto; los cartuchos, los adaptadores.
   Se dibuja a 180x320 y se amplía 6 veces, sin suavizar. */
import util from "./util.js";
export default async (kit) => {
  const { W, H, clamp, mix, ramp, land, leave, hit, random } = kit;
  const { S, dice } = await util(kit);
  const D = await (await fetch(kit.asset("datos.json"))).json();
  await kit.font("Pix", "t.woff2", "400");
  const w = 180, h = 320, lo = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = lo.getContext("2d");
  const N = "#1c1235", V = "#3a2a6b", CR = "#fff1d6", RO = "#ff3d6e", CI = "#2fd6c0", AM = "#ffc83a", GR = "#b9a9d9", OS = "#120a26";
  const R = Math.round, r = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(R(x), R(y), R(a), R(b)); };
  const txt = (s, x, y, c, k = 1, al = "center", sombra) => { g.font = `${8 * k}px Pix`; g.textBaseline = "top"; const a = [...s].length * 8 * k, x0 = R(al === "center" ? x - a / 2 : al === "right" ? x - a : x); const AC = { "É": "E", "Ó": "O", "Ú": "U", "Í": "I", "Á": "A", "Ñ": "N" }, llano = [...s].map((l) => AC[l] || l).join(""); const pon = (d, col) => { g.fillStyle = col; g.fillText(llano, x0 + d, R(y) + d); [...s].forEach((l, i) => { if (!AC[l]) return; const q = x0 + i * 8 * k + d, v = R(y) + d; if (l === "Ñ") { g.fillRect(q + k, v - 2 * k, 3 * k, k); g.fillRect(q + 3 * k, v - 3 * k, 3 * k, k); } else { g.fillRect(q + 3 * k, v - 2 * k, 2 * k, k); g.fillRect(q + 4 * k, v - 3 * k, 2 * k, k); } }); }; if (sombra) pon(k, sombra); pon(0, c); };
  const T = {
    sale: dice("s1 cambie"), entra: dice("s1 cartucho"), nota: dice("s1 ni"),
    sql: dice("s2 sqlite"), g1: dice("s2 guardo"), mem: dice("s2 memoria"), g2: dice("s2 guardo 2"), mismo: dice("s2 mismo"),
    ran: dice("s3 ranura"), pue: dice("s3 puerto"), forma: dice("s3 forma"), exige: dice("s3 exige"),
    car: dice("s4 cartucho"), ada: dice("s4 adaptador"), den: dice("s4 dentro"), cada: dice("s4 cada"),
    bot: dice("s5 botones"), pu2: dice("s5 puerto"), ent: dice("s5 entrada"), tu: dice("s5 tu"), pru: dice("s5 prueba"),
    no: dice("s6 no"), dat: dice("s6 datos"), dis: dice("s6 disena"), r2: dice("s6 ranura"),
  };
  const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const fl = D.ini.map((ids, i) => { const d = DIR[D.dir[i]], c = ids.map((s) => s.split(",").map(Number)).sort((a, b) => (a[0] - b[0]) * d[0] + (a[1] - b[1]) * d[1]); return { d, c }; });
  const PASO = 0.38, JUE = D.jugadas.length * PASO + 0.3;
  // la partida real, en miniatura
  const juego = (x, y, t, e = 8) => {
    const q = ((t % JUE) + JUE) % JUE;
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) r("#4d6b5f", x + a * e + e / 2 - 1, y + b * e + e / 2 - 1, 1, 1);
    fl.forEach((f, i) => {
      let off = 0, c = CR;
      D.jugadas.forEach(([j, res], k) => { if (j !== i) return; const u = (q - k * PASO) / PASO; if (u <= 0) return; if (res === "blocked") { if (u < 1) { c = RO; off = u < 0.5 ? 0.4 : 0; } } else { c = AM; off = u * u * 9; } });
      if (off > 8) return;
      const ox = R(f.d[0] * off * e), oy = R(f.d[1] * off * e), n = f.c.length;
      f.c.forEach(([a, b], k) => { const px = x + a * e + ox, py = y + b * e + oy; if (px < x - 2 || py < y - 2 || px > x + 6 * e || py > y + 6 * e) return; if (k === n - 1) { r(c, px + 1, py + 1, e - 2, e - 2); } else f.d[0] ? r(c, px, py + e / 2 - 1, e, 2) : r(c, px + e / 2 - 1, py, 2, e); });
    });
  };
  const CARTS = { SQLITE: [RO, "SQLITE"], MEMORIA: [CI, "MEMORIA"], };
  // cartucho: la pestaña de abajo tiene la forma exacta de la ranura
  const cart = (x, y, c, rot, k = 1, abierto = 0, t = 0) => {
    const a = 66 * k, b = 46 * k; x = R(x - a / 2); y = R(y);
    r(OS, x - k, y - k, a + 2 * k, b + 2 * k); r(c, x, y, a, b);
    for (let i = 0; i < 5; i++) r(OS, x + (8 + i * 11) * k, y + 3 * k, 6 * k, 2 * k);
    r(OS, x + 11 * k, y + b, 44 * k, 9 * k); r(AM, x + 13 * k, y + b, 40 * k, 7 * k); for (let i = 0; i < 6; i++) r(OS, x + (18 + i * 6) * k, y + b + 1 * k, 1 * k, 6 * k);
    if (!abierto) { r(CR, x + 3 * k, y + 10 * k, 60 * k, 26 * k); txt(rot, x + a / 2, y + 19 * k, N, k); }
  };
  const consola = (y, t, o = {}) => {
    const x = 18, a = 144;
    r(OS, x - 2, y - 2, a + 4, 142); r(GR, x, y, a, 138); r("#8d7bb5", x, y + 130, a, 8); r("#d9cdf0", x, y, a, 3);
    r(OS, 66, y - 2, 48, 9); r(o.brilla ? AM : V, 68, y - 2, 44, 7); // ranura
    r(OS, x + 12, y + 14, 120, 66); r("#16352f", x + 15, y + 17, 114, 60);
    if (!o.apagada) { juego(x + 21, y + 23, t); txt("RECORD", x + 104, y + 27, CI, 1); txt(String(o.rec ?? 950), x + 104, y + 39, o.sube ? AM : CR, 1); if (o.cara) { r(AM, x + 94, y + 55, 4, 4); r(AM, x + 109, y + 55, 4, 4); r(AM, x + 97, y + 66, 13, 3); } }
    const p = o.pulsa || 0, cx = x + 32, cy = y + 106;
    r(OS, cx - 15, cy - 6, 30, 12); r(OS, cx - 6, cy - 15, 12, 30); r(V, cx - 13, cy - 4, 26, 8); r(V, cx - 4, cy - 13, 8, 26);
    for (const [bx, k] of [[x + 92, 0], [x + 118, 1]]) { const d = p && k ? 3 : 0; r(OS, bx - 10, cy - 7 + 3, 20, 20); r(k ? RO : CI, bx - 8, cy - 7 + d, 16, 16); r(CR, bx - 5, cy - 4 + d, 4, 3); }
  };
  const Y0 = 132, METIDO = Y0 - 50; // el cartucho metido: la pestaña llena la ranura
  const mete = (t, a) => { const u = clamp((t - a + 0.28) / 0.28); return mix(-60, METIDO, u * u); };
  const fondo = (c1, c2, t) => { r(c1, -10, -40, w + 20, h + 60); const q = R(t * 24) % 20; for (let y = -60; y < h + 20; y += 20) for (let x = -20; x < w + 20; x += 20) if (((x + y) / 20) & 1) r(c2, x + q, y + q, 10, 10); };
  const TIT = (ls) => ls.forEach(([s, y, c, k = 2, a = -1], i) => { if (G_t < a) return; const p = G_t < a + 0.07 ? 4 : 0; txt(s, 90, y - p, c, k, "center", OS); });
  let G_t = 0;
  const chispa = (x, y, t, a, c = AM) => { const u = t - a; if (u < 0 || u > 0.5) return; for (let i = 0; i < 18; i++) { const an = random(i) * 6.28, d = (20 + 50 * random(i + 40)) * (1 - Math.exp(-6 * u)); r(i % 3 ? c : CR, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.6, 3, 3); } };
  const mano = (x, y, c, ro) => { r(OS, x - 7, y - 2, 14, 40); r(c, x - 5, y, 10, 40); r(OS, x - 19, y + 22, 40, 40); r(c, x - 17, y + 24, 36, 40); if (ro) { r(OS, x - 10, y + 32, 5, 5); r(OS, x + 6, y + 32, 5, 5); r(RO, x - 9, y + 44, 20, 3); } else for (let i = 0; i < 3; i++) r(OS, x - 6 + i * 9, y + 24, 2, 12); };

  const pinta = (t) => {
    G_t = t; g.setTransform(1, 0, 0, 1, 0, 0);
    const golpes = [T.entra, T.sql, T.mem, T.forma + 0.5, T.tu, T.pru, T.dis];
    const s = golpes.reduce((a, b) => a + hit(t, b, 0.25), 0); g.translate(R(Math.sin(t * 90) * s * 4), R(s * 4) + 27);
    if (t < S.s2) {
      fondo(V, "#44327c", t);
      const nuevo = t > T.entra - 0.3;
      // SQLite salta fuera; memoria cae dentro
      const u = clamp((t - T.sale) / 0.9), y = t < T.sale ? METIDO - 2 * (R(t * 14) % 2) : METIDO - 40 * Math.sin(Math.min(1, u * 1.3) * 2.2) + 190 * u * u, x = 90 - 130 * u * u;
      if (t >= T.sale) { TIT([["LE CAMBIÉ", 22, CR], ["LA BASE", 42, AM], ["DE DATOS", 62, AM]].slice(0, nuevo ? 0 : 3)); }
      if (!nuevo) { cart(x, y, RO, "SQLITE"); }
      else cart(90, mete(t, T.entra), CI, "MEMORIA");
      consola(Y0, t, { cara: t > T.nota });
      if (!nuevo && t >= T.sale) cart(x, y, RO, "SQLITE");
      if (t < T.sale) TIT([["LE CAMBIÉ", 22, CR], ["LA BASE", 42, AM], ["DE DATOS", 62, AM]]);
      if (nuevo && t < T.nota - 0.05) TIT([["COMO UN", 26, CR, 2, T.entra - 0.3], ["CARTUCHO", 46, CI, 2, T.entra]]);
      if (t >= T.nota - 0.05) TIT([["NI SE", 26, CR, 2, T.nota], ["ENTERÓ", 50, AM, 2, dice("s1 entero")]]);
      chispa(90, Y0, t, T.entra);
    } else if (t < S.s3) {
      const b = t > T.mem - 0.3; fondo(b ? "#1d5f5b" : "#7a1f44", b ? "#22706a" : "#8a2650", t);
      const rec = (a) => R(950 * ramp(t, a, a + 0.5));
      cart(90, b ? mete(t, T.mem) : mete(t, T.sql), b ? CI : RO, b ? "MEMORIA" : "SQLITE");
      consola(Y0, t, { rec: b ? (t < T.g2 ? 0 : rec(T.g2)) : t < T.g1 ? 0 : rec(T.g1), sube: true });
      if (t < T.mem - 0.3) TIT([["CON SQLITE", 22, CR, 2, S.s2], ["950", 44, AM, 4, T.g1 + 0.3]]);
      else { TIT([["EN MEMORIA", 22, CR, 2, T.mem - 0.25], ["950", 44, AM, 4, T.g2 + 0.3]]); }
      if (t > T.mismo) { const k = R((t - T.mismo) * 30) % 6 < 3; r(OS, 14, 222, 152, 30); r(k ? AM : CR, 16, 224, 148, 26); txt("MISMO RÉCORD", 90, 234, N); }
      chispa(90, Y0, t, T.sql, RO); chispa(90, Y0, t, T.mem, CI);
    } else if (t < S.s4) {
      // de cerca: la ranura manda
      fondo(N, "#241845", t);
      const zy = 196; r(OS, -10, zy - 4, w + 20, 200); r(GR, -10, zy, w + 20, 200); r("#d9cdf0", -10, zy, w + 20, 6);
      const enc = t > T.ran ? (R(t * 8) % 2 ? AM : "#ffe08a") : V; r(OS, 42, zy - 4, 96, 24); r(enc, 46, zy - 4, 88, 20); r(OS, 50, zy, 80, 14);
      r(OS, 20, zy + 48, 140, 80); r("#16352f", 26, zy + 54, 128, 70); juego(30, zy + 58, t, 10);
      if (t > T.forma - 0.2) {
        const a = T.forma + 0.5, u = t - a; // uno que no cabe: rebota
        const y = t < a ? mix(-50, zy - 48, clamp((t - T.forma + 0.2) / 0.7) ** 2) : zy - 48 - 120 * u + 150 * u * u, x = 90 + Math.max(0, u) * 210;
        g.save(); r(OS, x - 32, y - 2, 64, 48); r(AM, x - 30, y, 60, 30); r(AM, x - 10, y + 28, 20, 20); r(OS, x - 24, y + 8, 48, 14); txt("OTRA", x, y + 11, AM); g.restore();
        if (t > a) txt("NO CABE", 90, zy - 28, RO, 2, "center", OS);
      } else { const y = mix(60, 96, ramp(t, S.s3, T.forma - 0.2)); if (t > T.forma - 0.5) cart(90, 92 - 300 * leave(t, T.forma - 0.5, 0.3), CI, "MEMORIA", 1); else cart(90, y + 4 * Math.sin(t * 5), CI, "MEMORIA", 1); for (let i = 0; i < 5; i++) { const q = (t * 30 + i * 8) % 40; r(AM, 48, 156 + q * 0.8, 2, 4); r(AM, 130, 156 + q * 0.8, 2, 4); } }
      if (t < T.pue - 0.05) TIT([["LA RANURA", 30, AM, 2, T.ran]]); else TIT([["PUERTO", 20, AM, 3, T.pue], [t > dice("s3 aplicacion") ? "LO PIDE LA APP" : "", 50, CR, 1]]);
      chispa(90, zy, t, T.forma + 0.5, RO);
    } else if (t < S.s5) {
      fondo("#5b2fa8", "#6637b8", t);
      const abre = t > T.den;
      TIT(t < T.ada - 0.05 ? [["CARTUCHO", 24, CR, 2, T.car]] : [["ADAPTADOR", 24, AM, 2, T.ada], [abre ? "POR DENTRO, CADA UNO" : "", 46, CR, 1]]);
      const sep = land(t, S.s4, 0.3), pinton = (x, y, c, n, lin) => {
        cart(x, y, c, n, 1, abre ? 1 : 0);
        if (abre) { r(OS, x - 30, y + 9, 60, 32); const q = Math.floor((t - T.den) * 7); g.save(); g.beginPath(); g.rect(x - 29, y + 10, 58, 30); g.clip(); for (let i = 0; i < 4; i++) txt(lin[(q + i) % lin.length], x - 28, y + 11 + i * 9 - ((t * 7) % 1) * 9 + 4, c === RO ? "#ffb3c6" : "#a8fff2", 1, "left"); g.restore(); }
      };
      const bob = R(Math.sin(t * 6) * 3);
      g.save(); pinton(mix(-60, 50, sep), 84 + bob, RO, "SQLITE", ["INSERT", "OR", "REPLACE", "INTO", "level", "VALUES", "?,?,?"]); g.restore();
      pinton(mix(240, 130, sep), 84 - bob, CI, "MEMORIA", ["Map", ".set(", "id,", "pts)", ".get(", "id)"]);
      // los dos apuntan a la misma ranura
      consola(184, t, { brilla: true }); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { const u = (t * 1.6 + i / 4) % 1; r(AM, 90 + d * mix(40, 8, u), mix(146, 180, u), 4, 4); }
      const c = t > T.cada ? (R((t - T.cada) * 5) % 2 ? 1 : -1) : 0; if (c) { r(AM, 90 + c * 40 - 36, 80 + c * -bob, 3, 50); r(AM, 90 + c * 40 + 33, 80 + c * -bob, 3, 50); }
    } else if (t < S.s6) {
      fondo("#b3502b", "#c05a33", t);
      const pr = t > T.pru - 0.35, yc = 104, ta = (a, n) => [...Array(n)].some((_, i) => t > a + i * 0.24 && t < a + i * 0.24 + 0.12);
      const p = pr ? ta(T.pru, 6) : ta(T.bot, 3) || ta(T.tu, 3);
      cart(90, yc - 50, CI, "MEMORIA"); consola(yc, t, { pulsa: p });
      const my = (a) => mix(330, yc + 116, land(t, a - 0.35, 0.3)) + (p ? 0 : 7);
      if (!pr) mano(136, t < T.tu - 0.4 ? mix(330, yc + 116, land(t, S.s5, 0.3)) + (p ? 0 : 7) : my(T.tu - 5), "#ffb98a", false); else mano(136, my(T.pru), CI, true);
      if (p) { r(AM, 112, yc + 84, 4, 4); r(AM, 160, yc + 84, 4, 4); r(AM, 110, yc + 122, 4, 4); }
      const eti = (s, c) => { r(OS, 8, 246, 96, 24); r(c, 10, 248, 92, 20); txt(s, 56, 254, N); };
      if (t > T.tu && !pr) eti("JUEGAS TÚ", "#ffb98a"); if (t > T.pru) eti("UNA PRUEBA", CI);
      r("#b3502b", 0, 0, w, 32 * 0); 
      if (t < T.pu2 - 0.05) TIT([["¿Y LOS", 264, CR, 2, S.s5], ["BOTONES?", 284, AM, 2, T.bot]].map((l) => [l[0], l[1] - 232 + 0, l[2], 2, l[4]]).map((l, i) => [l[0], 12 + i * 20 - 4, l[2], 2, l[4]]));
      else TIT([["PUERTO", 8, AM, 2, T.pu2], ["DE ENTRADA", 28, CR, 2, T.ent]]);
    } else {
      fondo(t < T.dis ? N : AM, t < T.dis ? "#241845" : "#ffd35c", t);
      const C = [[RO, "SQLITE"], [CI, "MEMORIA"], ["#8be04e", "ARCHIVO"], ["#ff8b3d", "LA NUBE"], ["#6ea8ff", "POSTGRES"]];
      const P = 0.34, k = Math.floor((t - S.s6) / P), u = ((t - S.s6) % P) / P;
      if (t < T.dis) { const c = C[k % 5]; const y = METIDO - 14 * (1 - clamp((u - 0.35) / 0.12)); cart(u < 0.35 ? 90 - (k % 2 ? 1 : -1) * 130 * (1 - u / 0.35) ** 2 : 90 + (u > 0.85 ? (u - 0.85) * 900 * (k % 2 ? 1 : -1) : 0), y, c[0], c[1]); }
      consola(Y0, t, { brilla: t > T.dis });
      if (t < T.dis) TIT([["NO DISEÑES", 22, CR, 2, T.no], ["PARA LA BASE", 44, RO, 1, dice("s6 base")]].slice(0, 2));
      else { const q = R((t - T.dis) * 30) % 14; for (const d of [0, 7]) { const o = q + d; r(N, 64 - o, Y0 - 6 - o, 52 + 2 * o, 2); r(N, 64 - o, Y0 - 6 - o, 2, 8 + o); r(N, 114 + o, Y0 - 6 - o, 2, 8 + o); } txt("DISEÑA", 90, 24, N, 3); if (t > T.r2) txt("LA RANURA", 90, 56, RO, 2, "center", N); r(N, 76, Y0 + 83, 74, 12); txt("@JRGIL20", 113, Y0 + 85, AM); }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  return (x, t) => { pinta(t); x.imageSmoothingEnabled = false; x.drawImage(lo, 0, 0, W, H); };
};
