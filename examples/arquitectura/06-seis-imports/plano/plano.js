/* Ep. 6: aeropuerto y rayos X. Cada maleta es un archivo real; lo que lleva dentro, sus imports. */
import util from "./util.js";
export default async (kit) => {
  const { W, H, clamp, mix, ramp, land, leave, hit, bounce, random, title } = kit;
  const { S, dice } = await util(kit);
  const D = await (await fetch(kit.asset("datos.json"))).json(), MAL = D.filter((d) => d[3]), LIM = D.filter((d) => d[2].length && !d[2].includes("i"));
  await kit.font("Tit", "t.woff2", "700"); await kit.font("Mon", "m.woff2", "700");
  const NE = "#17191d", AM = "#ffcf00", BL = "#f4f7f6", RO = "#ff1f3d", GR = "#2b2f36", RX = "#e9f2f0";
  const T = {
    reg: dice("s1 reglas"), ia: dice("s1 ia"), seis: dice("s1 seis"), col: dice("s1 colaron"), r2: dice("s2 regla"), cla: dice("s2 clara"), apl: dice("s2 aplicacion"), nun: dice("s2 nunca"), inf: dice("s2 infraestructura"),
    pru: dice("s3 pruebas"), rev: dice("s3 revision"), nad: dice("s3 nadie"), esc: dice("s4 escaner"), lin: dice("s4 linter"), lee: dice("s4 lee"), t39: dice("s5 treinta"), ahi: dice("s5 ahi"), s6: dice("s5 seis"),
    igu: dice("s6 igual"), ia2: dice("s6 ia"), tu: dice("s6 tu"), una: dice("s6 una"), eje: dice("s6 ejecuta"), des: dice("s6 deseo"), pon: dice("s7 ponla"), ci: dice("s7 ci"), fre: dice("s7 frene"), cam: dice("s7 cambio"),
  };
  const mono = (x, s, a, b, px, c, al = "center", max) => { x.font = `700 ${px}px "Mon"`; x.textAlign = al; x.textBaseline = "middle"; x.fillStyle = c; x.fillText(s, a, b, max); };
  const CUE = ["#e2572b", "#2f6fde", "#7b4bc9", "#118c7e", "#c93a72", "#8a6a3a"];
  const caja = (x, w, h, r) => { x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, r); };
  // lo que lleva dentro: d = dominio (llave), a = aplicación (destornillador), x = biblioteca (botella), i = infraestructura (base de datos, prohibida)
  const objeto = (x, k, t, alerta) => {
    x.lineJoin = x.lineCap = "round";
    if (k === "d") { x.strokeStyle = "#e88a1a"; x.lineWidth = 26; x.beginPath(); x.arc(-46, 0, 32, 0, 7); x.moveTo(-14, 0); x.lineTo(84, 0); x.moveTo(50, 0); x.lineTo(50, 30); x.moveTo(80, 0); x.lineTo(80, 36); x.stroke(); }
    else if (k === "a") { x.fillStyle = "#2f8fd8"; x.beginPath(); x.roundRect(-90, -24, 90, 48, 20); x.fill(); x.fillRect(0, -9, 84, 18); x.fillRect(76, -17, 18, 34); }
    else if (k === "x") { x.fillStyle = "#3fae5a"; x.beginPath(); x.roundRect(-38, -46, 76, 110, 16); x.fill(); x.fillRect(-15, -84, 30, 44); }
    else { const q = alerta ? 1 + 0.07 * Math.sin(t * 18) : 1; x.save(); x.scale(q, q); x.fillStyle = RO; x.beginPath(); x.ellipse(0, 52, 76, 25, 0, 0, Math.PI); x.lineTo(-76, -52); x.ellipse(0, -52, 76, 25, 0, Math.PI, 0); x.closePath(); x.fill(); x.strokeStyle = BL; x.lineWidth = 9; for (const y of [-52, -16, 20]) { x.beginPath(); x.ellipse(0, y, 76, 25, 0, 0, y === -52 ? 7 : Math.PI); x.stroke(); } x.restore(); }
  };
  const maleta = (x, d, t, rayos, o = {}) => { // centrada; 620 x 430
    const c = CUE[d[0].length % 6]; x.save();
    const asa = () => { x.beginPath(); x.roundRect(-95, -290, 190, 110, 30); x.stroke(); };
    if (!rayos) {
      x.lineWidth = 24; x.strokeStyle = "#0c0d10"; asa(); x.fillStyle = "rgba(0,0,0,.35)"; x.beginPath(); x.ellipse(0, 250, 330, 24, 0, 0, 7); x.fill(); x.fillStyle = c; caja(x, 620, 430, 46); x.fill(); x.fillStyle = "rgba(0,0,0,.16)"; for (let i = -2; i < 3; i++) { x.beginPath(); x.roundRect(i * 112 - 12, -190, 24, 380, 12); x.fill(); } x.fillStyle = "rgba(255,255,255,.2)"; x.beginPath(); x.roundRect(-290, -200, 580, 22, 11); x.fill();
      x.fillStyle = "#0c0d10"; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 220, 226, 26, 0, 7); x.fill(); }
      x.rotate(-0.05); x.fillStyle = BL; x.beginPath(); x.roundRect(-235, -52, 470, 104, 12); x.fill(); mono(x, d[0].replace(/\.tsx?$/, ""), 0, 4, 44, NE, "center", 440);
    } else {
      x.fillStyle = RX; caja(x, 640, 450, 50); x.fill(); x.globalCompositeOperation = "multiply"; x.lineWidth = 24; x.strokeStyle = "#93b7c9"; asa(); x.fillStyle = "#cfe3e6"; caja(x, 620, 430, 46); x.fill(); x.lineWidth = 16; x.strokeStyle = "#7ea9c4"; caja(x, 604, 414, 42); x.stroke(); x.fillStyle = "#7ea9c4"; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 220, 226, 26, 0, 7); x.fill(); x.fillRect(s * 240 - 20, -40, 40, 70); }
      const L = o.solo || d[2], ord = [...L].sort((a) => (a === "i" ? 1 : -1)), n = ord.length;
      ord.forEach((k, i) => { x.save(); const m = Math.min(n, 6), col = i % 3, fi = Math.floor(i / 3); if (k === "i") { x.globalCompositeOperation = "source-over"; x.translate(o.ix ?? 120, o.iy ?? 20); x.scale(1.35, 1.35); } else { x.translate(-185 + col * 150 + random(i) * 30, -95 + (fi % 3) * 95 + random(i + 7) * 20); x.rotate(random(i + d[0].length) * 2.4 - 1.2); x.globalAlpha = 0.85; x.scale(0.95, 0.95); } objeto(x, k, t, true); x.restore(); });
    }
    x.restore();
  };
  const marca = (x, t, a, z = 1) => { const p = land(t, a, 0.25); if (t < a) return; x.save(); x.scale(mix(1.8, 1, p) * z, mix(1.8, 1, p) * z); x.globalAlpha = p; x.strokeStyle = RO; x.lineWidth = 16; for (const [a1, b1] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.beginPath(); x.moveTo(a1 * 150, b1 * 100); x.lineTo(a1 * 150, b1 * 150); x.lineTo(a1 * 100, b1 * 150); x.stroke(); } x.restore(); };
  const cinta = (x, y, t, v = 260, ray = 0) => { x.fillStyle = ray ? "#b9d2d6" : "#0c0d10"; x.fillRect(-60, y, W + 120, 84); x.fillStyle = ray ? "#93b7c9" : "#3d434d"; for (let i = 0; i < 12; i++) { const a = ((i * 110 + t * v) % 1320 + 1320) % 1320 - 110; x.beginPath(); x.moveTo(a, y + 14); x.lineTo(a + 50, y + 14); x.lineTo(a + 30, y + 70); x.lineTo(a - 20, y + 70); x.fill(); } };
  const hall = (x, t) => { x.fillStyle = GR; x.fillRect(0, 0, W, H); x.fillStyle = "#353a43"; for (let i = 0; i < 6; i++) x.fillRect(i * 210 - ((t * 20) % 210), 0, 12, H); x.fillStyle = "#1d2025"; x.fillRect(0, 1480, W, H); x.fillStyle = AM; for (let i = 0; i < 15; i++) { x.beginPath(); const a = i * 90 - ((t * 30) % 90); x.moveTo(a, 1740); x.lineTo(a + 45, 1740); x.lineTo(a + 5, 1780); x.lineTo(a - 40, 1780); x.fill(); } };
  const pantalla = (x, t) => { x.fillStyle = RX; x.fillRect(0, 0, W, H); x.fillStyle = "rgba(60,120,140,.07)"; for (let y = 0; y < H; y += 12) x.fillRect(0, y, W, 4); };
  const letrero = (x, t, z) => { x.fillStyle = "#0c0d10"; x.fillRect(-300, -520, 14, 360); x.fillRect(286, -520, 14, 360); x.fillStyle = AM; x.beginPath(); x.roundRect(-460, -180, 920, 360, 26); x.fill(); x.fillStyle = NE; x.beginPath(); x.roundRect(-438, -158, 876, 316, 16); x.stroke(); };
  const regla = (x, t, a1, a2, a3) => { // application no importa infrastructure
    letrero(x, t); x.strokeStyle = NE; x.lineWidth = 8; x.beginPath(); x.roundRect(-438, -158, 876, 316, 16); x.stroke();
    const p = (y, s, c, a) => { const q = land(t, a, 0.2); if (t < a) return; x.save(); x.translate(0, y); x.scale(mix(0.7, 1, q), mix(0.7, 1, q)); mono(x, s, 0, 0, 74, c); x.restore(); };
    p(-96, "application", NE, a1); p(2, "no importa", "#b3001b", a2); p(98, "infrastructure", NE, a3);
  };
  const por = (n) => LIM[n % LIM.length];
  const VE6 = T.ahi, FIN6 = T.ia2 - 0.3;
  const GOL = [T.seis, T.col, T.nun, T.esc, T.s6, T.des, T.fre, T.cam];
  return (x, t) => {
    const q = GOL.reduce((a, b) => a + hit(t, b, 0.3), 0), M = W / 2; let claro = false; x.save();
    const sh = () => x.translate(Math.sin(t * 92) * q * 13, Math.cos(t * 81) * q * 13);
    if (t < S.s2) {
      // el rayo barre una maleta real: por fuera, normal; por dentro, lo prohibido
      const cy = 1130, z = 1.5, d = MAL[5], bx = t < T.seis ? M - 120 + 330 * Math.sin(t * 2.1 + 0.8) : mix(600, W + 80, land(t, T.seis, 0.4));
      const esc = (ray) => { ray ? pantalla(x, t) : hall(x, t); sh(); cinta(x, cy + 345, t, 0, ray); x.save(); x.translate(M, cy + Math.sin(t * 3) * 6); x.scale(z, z); maleta(x, d, t, ray, { ix: 60, iy: 10 }); x.restore(); };
      x.save(); esc(0); x.restore(); x.save(); x.beginPath(); x.rect(0, 0, t < T.seis ? bx : W * 1.2 * land(t, T.seis, 0.3) + bx * 0, H); x.clip(); x.save(); esc(1); x.restore(); x.restore();
      if (t < T.seis + 0.3) { const l = t < T.seis ? bx : W * 1.2 * land(t, T.seis, 0.3); x.fillStyle = "rgba(0,210,190,.25)"; x.fillRect(l - 60, 680, 60, H); x.fillStyle = "#00e0c4"; x.fillRect(l - 7, 680, 14, H); }
      if (t > T.seis) { x.save(); x.translate(M + 90, cy + 15); marca(x, t, T.seis, 1.15); x.restore(); for (let i = 0; i < 6; i++) { const a = T.seis + 0.12 + i * 0.1; if (t < a) continue; x.save(); x.translate(150 + i * 156, 1600); const p = bounce(t, a, 0.3) * 0.72; x.scale(p, p); objeto(x, "i", t + i, true); x.restore(); } }
      claro = t > T.seis;
    } else if (t < S.s3) {
      hall(x, t); sh(); cinta(x, 1480, t, -420); for (let i = -1; i < 3; i++) { const a = ((i * 560 - (t - S.s2) * 420) % 1680 + 1680) % 1680 - 330, k = Math.floor((i * 560 - (t - S.s2) * 420) / 1680); x.save(); x.translate(a, 1318 + Math.sin(t * 9 + i) * 4); x.scale(0.72, 0.72); maleta(x, MAL[((i + 1) * 2 + 60 + k) % 6], t, 0); x.restore(); }
      x.save(); x.translate(M, 905); x.rotate(Math.sin(t * 2.2) * 0.025); regla(x, t, S.s2, T.nun, T.inf); x.restore();
    } else if (t < S.s4) {
      hall(x, t); sh(); cinta(x, 1480, t, -520); const vi = t > T.nad - 0.1;
      const arco = (a, s, on, atras) => { x.save(); x.translate(a, 0); if (atras) { x.fillStyle = "#4b525e"; x.fillRect(-190, 800, 56, 690); } else { x.fillStyle = "#69727f"; x.fillRect(134, 800, 56, 690); x.fillStyle = "#7d8795"; x.beginPath(); x.roundRect(-205, 750, 410, 130, 18); x.fill(); mono(x, s, -30, 817, 50, BL, "center", 280); x.fillStyle = on ? "#27e07d" : "#3a404a"; x.beginPath(); x.arc(150, 815, 30, 0, 7); x.fill(); if (on) { x.globalAlpha = 0.3; x.beginPath(); x.arc(150, 815, 58 + Math.sin(t * 12) * 8, 0, 7); x.fill(); } } x.restore(); };
      const A = [290, 790], on = [t > T.pru, t > T.rev]; A.forEach((a, i) => arco(a, ["PRUEBAS", "REVISIÓN"][i], on[i], 1));
      for (let i = 0; i < 4; i++) { const a = ((i * 420 - (t - S.s3) * -520) % 1680 + 1680) % 1680 - 300; x.save(); x.translate(a, 1338 + Math.sin(t * 9 + i) * 4); x.scale(0.62, 0.62); maleta(x, MAL[i], t, 0); x.restore(); }
      A.forEach((a, i) => arco(a, ["PRUEBAS", "REVISIÓN"][i], on[i], 0));
      if (vi) for (let i = 0; i < 2; i++) { const p = bounce(t, T.nad + i * 0.12, 0.3); x.save(); x.translate(A[i], 1030); x.scale(p, p); x.fillStyle = BL; x.beginPath(); x.ellipse(0, 0, 100, 60, 0, 0, 7); x.fill(); const par = ramp(t, T.nad + 0.25, T.nad + 0.5); x.fillStyle = NE; x.beginPath(); x.arc(Math.sin(t * 5) * 30, 0, 30, 0, 7); x.fill(); x.fillStyle = "#7d8795"; x.beginPath(); x.ellipse(0, 0, 104, 64, 0, Math.PI, 0); x.lineTo(104, -64 + 128 * par); x.lineTo(-104, -64 + 128 * par); if (par > 0.05) { x.save(); x.beginPath(); x.rect(-110, -66, 220, 132 * par); x.clip(); x.beginPath(); x.ellipse(0, 0, 104, 64, 0, 0, 7); x.fill(); x.restore(); } x.strokeStyle = NE; x.lineWidth = 9; x.beginPath(); x.ellipse(0, 0, 102, 62, 0, 0, 7); x.stroke(); x.restore(); }
    } else if (t < S.s5) {
      // las maletas entran opacas al escáner y salen transparentes
      const mx = mix(W + 260, 560, land(t, S.s4, T.esc - S.s4)), fila = (ray) => { for (let i = 0; i < 4; i++) { const u = (i * 620 + (t - S.s4) * 380), a = (u % 2480 + 2480) % 2480 - 500, k = Math.floor(u / 2480); x.save(); x.translate(a, 1290); x.scale(0.86, 0.86); maleta(x, i % 2 ? MAL[(i + k + 6) % 6] : por(i * 5 + k + 3), t, ray, { ix: 90, iy: 0 }); x.restore(); } };
      hall(x, t); sh(); cinta(x, 1490, t, 380); fila(0); x.save(); x.beginPath(); x.rect(mx - 20, 690, W * 2, 1300); x.clip(); x.fillStyle = RX; x.fillRect(mx - 20, 690, W * 2, 1300); x.fillStyle = "rgba(60,120,140,.08)"; for (let y = 690; y < H; y += 12) x.fillRect(mx - 20, y, W * 2, 4); cinta(x, 1490, t, 380, 1); fila(1); x.restore();
      x.fillStyle = "#0c0d10"; x.fillRect(mx - 60, 690, 44, 1100); x.fillStyle = "#00e0c4"; x.fillRect(mx - 24, 690, 14, 1100); x.globalAlpha = 0.25 + 0.2 * Math.sin(t * 25); x.fillRect(mx - 10, 690, 60, 1100); x.globalAlpha = 1;
      x.fillStyle = AM; x.beginPath(); x.roundRect(mx - 220, 690, 370, 92, 14); x.fill(); mono(x, "LINTER", mx - 35, 738, 58, NE);
      if (t > T.lin) { const p = land(t, T.lin, 0.2); x.fillStyle = NE; x.beginPath(); x.roundRect(M - 440, 1640 + (1 - p) * 80, 880, 110, 16); x.fill(); mono(x, "no-restricted-imports", M, 1697 + (1 - p) * 80, 58, AM); }
    } else if (t < FIN6) {
      pantalla(x, t); sh(); claro = true; const y0 = 760, ce = 200, fi = 118, sc = mix(y0 - 80, y0 + 8 * fi + 40, clamp((t - S.s5) / (T.ahi - S.s5 - 0.05)));
      D.forEach((d, i) => { const a = 110 + (i % 5) * 215, b = y0 + Math.floor(i / 5) * fi, vis = b < sc, mal = d[3] && t > VE6, p = mal ? bounce(t, VE6 + MAL.indexOf(d) * 0.05, 0.3) : 1; x.save(); x.translate(a, b); x.scale(0.2, 0.2); if (!vis) x.globalAlpha = 0.18; if (!mal) { maleta(x, [d[0], d[1], d[2].filter((k) => k !== "i"), 0], t, 1); } x.restore(); });
      if (sc < y0 + 8 * fi) { x.fillStyle = "rgba(0,210,190,.28)"; x.fillRect(0, sc - 60, W, 60); x.fillStyle = "#00c4ab"; x.fillRect(0, sc - 6, W, 12); }
      if (t > VE6) { x.fillStyle = "rgba(233,242,240,.45)"; x.fillRect(0, 690, W, H); MAL.forEach((d, j) => { const i = D.indexOf(d), p = land(t, VE6 + j * 0.05, 0.35), a = mix(110 + (i % 5) * 215, M + (j % 2 ? 250 : -250), p), b = mix(y0 + Math.floor(i / 5) * fi, 870 + Math.floor(j / 2) * 290, p), z = mix(0.2, 0.68, p); x.save(); x.translate(a, b); x.scale(z, z); maleta(x, d, t, 1, { solo: ["i"], ix: 0, iy: -40 }); x.fillStyle = NE; x.beginPath(); x.roundRect(-290, 105, 580, 84, 12); x.fill(); mono(x, d[0], 0, 149, 46, BL, "center", 550); x.restore(); }); }
    } else if (t < S.s7) {
      if (t < T.una - 0.1) { pantalla(x, t); sh(); claro = true; cinta(x, 1500, t, 0, 1); [["IA", T.ia2, -1, 0], ["TÚ", T.tu, 1, 3]].forEach(([s, a, d, k]) => { const e = land(t, FIN6 + (d > 0 ? 0.1 : 0), 0.3); x.save(); x.translate(M + d * mix(900, 262, e), 1260 - Math.abs(Math.sin(t * 5 + d)) * 14); x.scale(0.8, 0.8); maleta(x, MAL[k], t, 1, { solo: ["i", "d", "a"], ix: 90, iy: 60 }); x.restore(); if (t > a - 0.05) { const p = bounce(t, a, 0.3); x.save(); x.translate(M + d * 262, 930); x.rotate(d * 0.05 + Math.sin(t * 4 + d) * 0.04); x.scale(p, p); x.fillStyle = AM; x.beginPath(); x.roundRect(-125, -82, 250, 164, 20); x.fill(); x.fillStyle = NE; x.font = '700 130px "Tit"'; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(s, 0, 8); x.restore(); } }); }
      else { hall(x, t); sh(); cinta(x, 1480, t, -420); for (let i = -1; i < 3; i++) { const a = ((i * 560 - t * 520) % 1680 + 1680) % 1680 - 330; x.save(); x.translate(a, 1338 + Math.sin(t * 9 + i) * 4); x.scale(0.62, 0.62); maleta(x, MAL[(i + 1) * 2 % 6], t, 0); x.restore(); }
        const u = Math.max(0, t - T.eje), c = Math.max(0, t - T.des); x.save(); x.translate(M - 430, 700); x.rotate(Math.min(1.1, u * u * 6) * (u > 0 ? 1 : 0) * 0.42 + Math.sin(t * 7) * 0.03 * (u > 0 ? 1 : 0.4)); x.translate(430, 170 + c * c * 1900); x.rotate(c * 0.8); regla(x, t, 0, 0, 0); x.restore(); }
    } else {
      hall(x, t); sh(); const fr = t > T.fre - 0.05; cinta(x, 1480, t, fr ? 0 : 420); const par = 400, v = t - S.s7, a1 = mix(-420, par, clamp(v / (T.fre - S.s7 + 0.12)) ** 1.1);
      x.save(); x.translate(a1 + (fr ? -50 * hit(t, T.fre + 0.05, 0.4) : 0), 1290); x.scale(0.86, 0.86); maleta(x, MAL[4], t, 0); if (fr) { x.save(); x.beginPath(); x.rect(-340, -330, 680 * land(t, T.fre, 0.4), 620); x.clip(); maleta(x, MAL[4], t, 1, { ix: 90, iy: 0 }); x.restore(); } x.restore(); if (fr) { x.save(); x.translate(par + 78, 1290); marca(x, t, T.fre + 0.25, 0.95); x.restore(); }
      x.save(); x.translate(825, 1425); x.rotate(mix(-1.35, 0, fr ? bounce(t, T.fre - 0.05, 0.35) : 0) * -1 - 0); for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? BL : RO; x.fillRect(-90 * (i + 1), -26, 90, 52); } x.restore();
      x.fillStyle = "#69727f"; x.fillRect(790, 900, 70, 590); x.fillStyle = "#7d8795"; x.beginPath(); x.roundRect(700, 760, 300, 180, 22); x.fill(); x.fillStyle = BL; x.font = '700 130px "Tit"'; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("CI", 800, 858); x.fillStyle = fr ? RO : "#27e07d"; x.beginPath(); x.arc(940, 850, 34, 0, 7); x.fill(); x.globalAlpha = 0.3; x.beginPath(); x.arc(940, 850, 60 + Math.sin(t * 16) * 12, 0, 7); x.fill(); x.globalAlpha = 1;
      if (t > T.cam - 0.05) { x.save(); x.translate(M, 1660); x.rotate(-0.02); const p = land(t, T.cam, 0.2); x.scale(mix(1.5, 1, p), mix(1.5, 1, p)); x.fillStyle = RO; x.beginPath(); x.roundRect(-400, -60, 800, 120, 16); x.fill(); mono(x, "CAMBIO DETENIDO", 0, 4, 76, BL); x.restore(); }
      x.fillStyle = NE; x.beginPath(); x.roundRect(60, 745, 300, 76, 12); x.fill(); mono(x, "@jrgil20", 210, 785, 46, AM);
    }
    x.restore();
    // cabecera: señal de aeropuerto
    const fo = claro ? RX : NE, c1 = claro ? NE : BL, c2 = claro ? RO : AM; x.fillStyle = fo; x.fillRect(0, 0, W, 680); x.fillStyle = claro ? NE : AM; x.fillRect(0, 672, W, 12);
    const tit = (ls, o = {}) => title(x, t, ls.map(([text, at, color]) => ({ text, at: at > 0 ? at - 0.05 : 0, color })), { y: 262, size: 200, font: "Tit", weight: 700, gap: 1, halo: fo, ...o });
    if (t < S.s2) t < T.seis - 0.05 ? tit([["LE ESCRIBIMOS", 0, c1], ["LAS REGLAS", 0, c1], ["A LA IA", 0, c2]], { size: 150, gap: 0.92, y: 250 }) : tit([["6 IMPORTS", T.seis, c2], ["SE COLARON", T.col, c1]]);
    else if (t < S.s3) tit([["LA REGLA", T.r2, c1], ["ERA CLARA", T.cla, c2]]);
    else if (t < S.s4) t < T.rev - 0.3 ? tit([["PASÓ LAS", dice("s3 paso"), c1], ["PRUEBAS", T.pru, c2]]) : t < T.nad - 0.05 ? tit([["PASÓ LA", dice("s3 paso 2"), c1], ["REVISIÓN", T.rev, c2]]) : tit([["NADIE", T.nad, c1], ["LOS VIO", T.nad + 0.25, c2]]);
    else if (t < S.s5) t < T.lee - 0.05 ? tit([["PUSIMOS", dice("s4 pusimos"), c1], ["UN ESCÁNER", T.esc, c2]]) : tit([["LEE CADA", T.lee, c1], ["IMPORT", dice("s4 import"), c2]]);
    else if (t < S.s6) t < T.ahi - 0.02 ? tit([[String(Math.max(1, Math.round(39 * clamp((t - S.s5) / (T.ahi - S.s5 - 0.4))))), -1, c1], ["ARCHIVOS", dice("s5 archivos"), c1]], { size: 230, gap: 0.9, y: 240 }) : tit([["AHÍ ESTÁN", -1, c1], ["LOS 6", T.s6, c2]]);
    else if (t < S.s7) t < T.una - 0.05 ? tit([["DA IGUAL", T.igu, c1], ["QUIÉN FUE", T.ia2, c2]]) : tit([["SI NADIE", dice("s6 nadie"), c1], ["LA EJECUTA…", T.eje, c1], ["ES UN DESEO", T.des, c2]], { size: 150, gap: 0.92, y: 250 });
    else tit([["PONLA EN", T.pon, c1], ["TU CI", T.ci, c2]], { size: 210 });
  };
};
