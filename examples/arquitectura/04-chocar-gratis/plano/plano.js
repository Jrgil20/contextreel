/* Ep. 4: la pila de llamadas es un edificio en corte. El resultado sube en ascensor; la excepción, rompiendo techos.
   Pisos, catch y contadores son los de Arrow Maze: 7 choques con throw y seguían 5 movimientos. */
import util from "./util.js";
export default async (kit) => {
  const { W, H, clamp, mix, ramp, land, leave, hit, bounce, random, title, blur } = kit;
  const { S, dice } = await util(kit);
  await kit.font("Tit", "t.woff2", "900"); await kit.font("Mon", "m.woff2", "700");
  const NO = "#0b1533", ED = "#1d2f66", LI = "#31488f", CR = "#fff3dc", NA = "#ff8a2b", FU = "#ff3b2f", TU = "#25c2ad", MO = "#ffc53d", RS = "#e9597a";
  const T = {
    cam: dice("s1 cambie"), pal: dice("s1 palabra"), cho: dice("s1 chocar"), gra: dice("s1 gratis"), res: dice("s2 resultado"), sub: dice("s2 subia"), p2: dice("s2 piso 2"), mov: dice("s2 movimiento"), cob: dice("s2 cobraba"),
    exc: dice("s3 excepcion"), cat: dice("s3 catch"), tra: dice("s3 trago"), sie: dice("s4 siete"), seg: dice("s4 seguia"), cin: dice("s4 cinco"), com: dice("s5 compilador"), fel: dice("s5 feliz"), thr: dice("s5 throw"), fir: dice("s5 firma"),
    ine: dice("s6 inesperado"), si: dice("s6 si"), par: dice("s6 parte"), dev: dice("s6 devuelvelo"),
  };
  const PH = 330, X0 = -400, AN = 800, piso = (n) => -n * PH; // suelo del piso n
  const SALA = ["#7b3b2e", "#1f6f78", "#5b3f8c", "#8a5a1f"], NOM = ["Arrow", "AdvanceArrow", "SlideArrow", "GameSession"];
  const mono = (x, s, a, b, px, c, al = "center") => { x.font = `700 ${px}px "Mon"`; x.textAlign = al; x.textBaseline = "middle"; x.fillStyle = c; x.fillText(s, a, b); };
  const persona = (x, px, py, c, o = {}) => { x.save(); x.translate(px, py); if (o.dor) x.rotate(0.12); x.fillStyle = c; x.beginPath(); x.roundRect(-34, -108, 68, 108, [34, 34, 6, 6]); x.fill(); x.fillStyle = "#f2c49b"; x.beginPath(); x.arc(0, -132, 31, 0, 7); x.fill(); x.fillStyle = NO; x.beginPath(); x.arc(0, -138, 33, 3.0, 6.4); x.fill(); x.lineWidth = 5; x.strokeStyle = NO; x.lineCap = "round"; for (const d of [-1, 1]) { x.beginPath(); o.dor ? (x.moveTo(d * 11 - 6, -126), x.lineTo(d * 11 + 6, -126)) : x.arc(d * 11, -126, 2.5, 0, 7); x.stroke(); } x.strokeStyle = c; x.lineWidth = 17; for (const d of [-1, 1]) { x.beginPath(); x.moveTo(d * 30, -84); x.lineTo(d * 52, o.brazos ? -84 - 62 * o.brazos : -40); x.stroke(); } x.restore(); };
  const bola = (x, a, b, t, z = 1) => { for (let i = 0; i < 9; i++) { const k = (t * 3 + i / 9) % 1; x.globalAlpha = 1 - k; x.fillStyle = i % 2 ? NA : MO; x.beginPath(); x.arc(a + (random(i) - 0.5) * 60 * z, b + k * 150 * z, 30 * (1 - k) * z, 0, 7); x.fill(); } x.globalAlpha = 1; x.fillStyle = FU; x.beginPath(); for (let i = 0; i < 18; i++) { const r = (i % 2 ? 40 : 62 + Math.sin(t * 40 + i) * 8) * z, g = i / 18 * 6.283; x.lineTo(a + Math.cos(g) * r, b + Math.sin(g) * r); } x.fill(); x.fillStyle = MO; x.beginPath(); x.arc(a, b, 27 * z, 0, 7); x.fill(); x.fillStyle = NO; x.font = `900 ${50 * z}px "Tit"`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("!", a, b + 2); };
  // el choque real: la flecha de arriba contra la de la derecha
  const choque = (x, u) => { x.save(); x.translate(-215, -118); x.scale(0.9, 0.9); x.fillStyle = "#1a0f1e"; x.beginPath(); x.roundRect(-150, -112, 330, 224, 18); x.fill(); const f = (ax, ay, bx, by, c) => { x.strokeStyle = x.fillStyle = c; x.lineWidth = 17; x.lineCap = "round"; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); x.save(); x.translate(bx, by); x.rotate(Math.atan2(by - ay, bx - ax)); x.beginPath(); x.moveTo(27, 0); x.lineTo(-5, -23); x.lineTo(-5, 23); x.fill(); x.restore(); };
    const k = u > 0 && u < 1 ? Math.sin(Math.PI * clamp(u * 1.3)) : 0; f(135, -70, 135, 60, CR); f(-105, 20, 40, 20, CR); f(60, 72, -85, 72, CR); f(-115 + k * 42, -52, 30 + k * 42, -52, k > 0.05 ? FU : CR); if (k > 0.55) { x.strokeStyle = MO; x.lineWidth = 7; for (let i = 0; i < 6; i++) { const g = i - 0.5; x.beginPath(); x.moveTo(112 + Math.cos(g) * 24, -52 + Math.sin(g) * 24); x.lineTo(112 + Math.cos(g) * 50, -52 + Math.sin(g) * 50); x.stroke(); } } x.restore(); };
  const AX = 250; // hueco del ascensor

  // un viaje de ascensor: a = inicio, d = duración; devuelve la altura en pisos
  const viaje = (t, a, d) => { const u = clamp((t - a) / d) * 3, k = Math.floor(u); return Math.min(3, k + ramp(u - k, 0.25, 1)); };
  const CH4 = [...Array(7)].map((_, i) => S.s4 + 0.12 + i * 0.27);
  const estado = (t) => { // qué se mueve en cada momento
    const e = { ch: -1, asc: null, bolas: [], mov: 5, rotos: 0, red: 0, traga: -9, dor: false };
    const tiro = (a, s = 0.5) => { const u = (t - a) / s; if (u > 0 && u < 1) e.bolas.push(mix(0.35, 1.5, 1 - (1 - u) ** 2)); if (t > a + s * 0.45) e.rotos = 1; if (t > a + s) e.traga = Math.max(e.traga, a + s); };
    if (t < S.s2) { const a = T.cho - 0.1; e.ch = t < a ? (t + 0.25) / 0.7 : (t - a) / 0.5; if (t < T.pal) { e.asc = 0; } else { e.red = 1; tiro(a + 0.25, 0.45); } }
    else if (t < S.s3) { e.ch = (t - S.s2 - 0.45) / 0.6; e.asc = viaje(t, T.sub - 0.1, T.cob - T.sub); e.mov = t > T.mov ? 4 : 5; e.caja = t > S.s2 + 0.9; }
    else if (t < S.s4) { e.ch = (t - S.s3 - 0.35) / 0.5; e.red = land(t, T.cat - 0.3, 0.3); e.dor = true; if (t > S.s3 + 0.55 && t < T.exc + 0.35) e.bolas.push(0.35); tiro(T.exc + 0.35, T.cat - T.exc + 0.12); }
    else if (t < S.s5) { e.red = 1; e.dor = true; CH4.forEach((a) => { if (t > a - 0.1 && t < a + 0.25) e.ch = (t - a + 0.1) / 0.3; tiro(a, 0.3); }); e.n = CH4.filter((a) => t > a).length; if (t > CH4[6] + 0.5) { const b = CH4[6] + 0.5 + Math.floor((t - CH4[6] - 0.5) / 0.6) * 0.6; e.ch = -1; } }
    else if (t < S.s6) { e.red = 1; e.dor = true; const k = Math.floor((t - S.s5) / 0.6), a = S.s5 + k * 0.6; e.ch = (t - a) / 0.35; tiro(a + 0.1, 0.4); if (k) { e.rotos = 1; } }
    else { if (t < T.si - 0.1) { e.alarma = 1; e.rotos = 0; } else { const q = (t - T.si) % 1.5; e.ch = q / 0.4; e.asc = viaje(q, 0.25, 0.95); e.caja = q > 0.2; e.mov = 5 - Math.floor((t - T.si + 0.3) / 1.5); e.sube = 1; } }
    return e;
  };
  const camara = (t, e) => {
    let c = [0, -PH * 2 + 60, 0.8];
    if (t >= S.s2 && t < S.s3) { const k = (e.asc || 0), u = land(t, S.s2, 0.5), z = mix(0.8, 1.3, u); c = [mix(0, 20, u), mix(-PH * 2 + 60, piso(k) - 165, u), z]; if (t > T.cob) c[2] = mix(1.3, 1.2, ramp(t, T.cob, T.mov)); }
    else if (t >= S.s3 && t < S.s4) { const b = e.bolas[0] ?? (t > T.cat ? 1.5 : 0.35), u = land(t, S.s3, 0.35); c = [0, mix(-700, piso(b) - 60, u), 1.28]; if (t > T.tra) { const v = land(t, T.tra, 0.5); c = [0, mix(c[1], -PH * 2.2, v), mix(1.28, 1.05, v)]; } }
    else if (t >= S.s4 && t < S.s5) { const v = land(t, T.seg, 0.5); c = [0, mix(-PH * 1.9, piso(3) - 150, v), mix(0.9, 1.35, v) + 0.1 * ramp(t, T.cin, S.s5)]; }
    else if (t >= S.s5 && t < S.s6) c = [0, -PH * 1.05, 1.02 + (t - S.s5) * 0.03];
    else if (t >= S.s6) c = [0, -PH * 2 + 60, 0.8 + ramp(t, T.dev, T.dev + 0.5) * 0.04];
    return c;
  };
  const mundo = (x, t) => {
    t = Math.max(0, t); const e = estado(t), [cx, cy, z] = camara(t, e), g = [T.gra, T.mov, T.exc + 0.35, T.tra, T.ine, T.dev, ...CH4.map((a) => a + 0.3)], q = g.reduce((a, b) => a + hit(t, b, 0.25), 0);
    { const c = x.createLinearGradient(0, 500, 0, 1720); (e.alarma ? [NO, "#5c1023", "#b3202a"] : [NO, "#4a2a6e", "#e8734a"]).forEach((k, i) => c.addColorStop(i / 2, k)); x.fillStyle = c; x.fillRect(0, 0, W, H); }
    for (let i = 0; i < 60; i++) { x.fillStyle = CR; x.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 2 + i)); x.fillRect(random(i) * W, random(i + 200) * H * 0.9, 5, 5); } x.globalAlpha = 1;
    x.save(); x.translate(W / 2 + Math.sin(t * 90) * q * 12, H * 0.63 + Math.cos(t * 77) * q * 12); x.scale(z, z); x.translate(-cx, -cy);
    // ciudad y suelo
    x.fillStyle = "#2a2358"; for (let i = 0; i < 9; i++) { const h = 300 + random(i + 5) * 800; x.fillRect(-1000 + i * 230, -h, 190, h + 50); } x.fillStyle = "#060c20"; x.fillRect(-2000, 24, 4000, 2000);
    x.fillStyle = ED; x.fillRect(X0 - 34, piso(4) - 34, AN + 68, 4 * PH + 64); x.fillStyle = LI; x.fillRect(X0 - 60, piso(4) - 60, AN + 120, 36);
    for (let n = 0; n < 4; n++) {
      const y = piso(n); x.fillStyle = SALA[n]; x.fillRect(X0, y - PH + 26, AN, PH - 26);
      x.fillStyle = "rgba(255,220,150,.16)"; x.beginPath(); x.moveTo(-60, y - PH + 26); x.lineTo(40, y - PH + 26); x.lineTo(150, y); x.lineTo(-170, y); x.fill();
      x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(AX - 88, y - PH + 26, 176, PH - 26);
      x.fillStyle = CR; x.beginPath(); x.roundRect(X0 + 22, y - PH + 44, NOM[n].length * 20 + 36, 48, 8); x.fill(); mono(x, NOM[n], X0 + 40, y - PH + 69, 33, NO, "left");
    }
    x.strokeStyle = "#0a1026"; x.lineWidth = 6; x.beginPath(); x.moveTo(AX, piso(4) + 30); x.lineTo(AX, 0); x.stroke();
    choque(x, e.ch);
    const pas = e.asc == null ? -9 : e.asc;
    persona(x, 20, piso(1), TU, { brazos: e.red ? 1 : Math.abs(pas - 1) < 0.4 ? 1 : 0 }); persona(x, -60, piso(2), RS, { dor: e.dor, brazos: Math.abs(pas - 2) < 0.4 ? 1 : 0 }); persona(x, 60, piso(3), MO, { dor: e.dor, brazos: pas > 2.7 ? 1 : 0 });
    if (e.dor) for (const [a, b] of [[10, piso(2) - 190], [130, piso(3) - 190]]) for (let i = 0; i < 3; i++) { const u = (t * 0.8 + i / 3) % 1; x.globalAlpha = 1 - u; x.fillStyle = CR; x.font = `900 ${34 + u * 26}px "Tit"`; x.textAlign = "left"; x.fillText("z", a + u * 50, b - u * 70); x.globalAlpha = 1; }
    // techo roto entre Arrow y AdvanceArrow
    if (e.rotos) { x.fillStyle = "#050817"; x.beginPath(); for (let i = 0; i < 12; i++) x.lineTo(AX - 110 + i * 20, piso(1) - 4 - (i % 2) * 8); for (let i = 11; i >= 0; i--) x.lineTo(AX - 110 + i * 20, piso(1) + 28 + (i % 2) * 12); x.fill(); }
    // contador de movimientos
    { const y = piso(3) - 150, k = hit(t, T.mov, 0.5) + (e.sube ? 0 : 0); x.save(); x.translate(-235, y + 12); x.scale(1 + k * 0.25, 1 + k * 0.25); x.fillStyle = NO; x.beginPath(); x.roundRect(-140, -94, 280, 196, 16); x.fill(); x.fillStyle = k > 0.1 ? FU : MO; x.font = '900 150px "Tit"'; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(e.mov), 0, -12); mono(x, "MOVIMIENTOS", 0, 76, 31, CR); x.restore(); }
    // ascensor con el resultado
    if (e.asc != null) { const y = piso(e.asc); x.fillStyle = "#0a1026"; x.fillRect(AX - 4, piso(4) + 30, 8, y - 245 - piso(4)); x.fillStyle = CR; x.beginPath(); x.roundRect(AX - 84, y - 250, 168, 250, 12); x.fill(); x.fillStyle = TU; x.fillRect(AX - 70, y - 236, 140, 222); if (e.caja) { x.fillStyle = MO; x.beginPath(); x.roundRect(AX - 64, y - 128, 128, 112, 8); x.fill(); x.fillStyle = NO; x.fillRect(AX - 8, y - 128, 16, 34); mono(x, "blocked", AX, y - 62, 27, NO); } }
    // red del catch y excepción
    if (e.red) { const y = piso(1) - 205, s = e.red, trg = hit(t, e.traga, 0.4); x.strokeStyle = CR; x.lineWidth = 7; x.save(); x.translate(AX, y); x.scale(s, s); for (let i = -4; i <= 4; i++) { x.beginPath(); x.moveTo(i * 26, 0); x.quadraticCurveTo(i * 20, -50 - trg * 50, i * 9, -80 - trg * 60); x.stroke(); } x.beginPath(); x.ellipse(0, 0, 108, 20, 0, 0, 7); x.stroke(); x.beginPath(); x.ellipse(0, -44 - trg * 30, 70, 12, 0, 0, 7); x.stroke(); x.restore(); x.lineWidth = 12; x.beginPath(); x.moveTo(AX - 108, y); x.lineTo(70, piso(1) - 145); x.stroke(); x.fillStyle = FU; x.beginPath(); x.roundRect(-205, piso(1) - 142, 168, 62, 10); x.fill(); mono(x, "catch", -121, piso(1) - 110, 42, CR);
      const u = t - e.traga; if (u > 0 && u < 0.6) { x.globalAlpha = 1 - u / 0.6; x.fillStyle = "#c7cbe0"; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; x.beginPath(); x.arc(AX + Math.cos(a) * (30 + u * 190), y - 40 + Math.sin(a) * (20 + u * 110), 32 * (1 - u), 0, 7); x.fill(); } x.globalAlpha = 1; } }
    e.bolas.forEach((b) => { bola(x, AX, piso(b) - 20, t, 1.15); });
    if (e.rotos && !e.sube) for (let i = 0; i < 12; i++) { const u = ((t * 1.1 + random(i)) % 1); x.fillStyle = i % 2 ? LI : ED; x.globalAlpha = e.bolas.length ? 1 : 0; x.fillRect(AX - 90 + random(i + 3) * 180, piso(1) + u * u * 300, 22, 22); } x.globalAlpha = 1;
    if (e.alarma) { for (let n = 0; n < 4; n++) { x.fillStyle = `rgba(255,40,40,${0.25 + 0.25 * Math.sin(t * 16)})`; x.fillRect(X0, piso(n) - PH + 26, AN, PH - 26); } const u = clamp((t - S.s6) / (T.ine - S.s6)); bola(x, mix(-700, -60, u * u), mix(-2100, piso(4) - 20, u * u), t, 1.7); }
    x.restore();
  };
  const chip = (x, y, partes, px, t, a, giro = 0) => { if (t < a) return; const p = land(t, a, 0.2); x.save(); x.translate(W / 2, y); x.rotate(giro); x.scale(mix(0.7, 1, p), mix(0.7, 1, p)); x.font = `700 ${px}px "Mon"`; const w = partes.reduce((s, [q]) => s + x.measureText(q).width, 0); x.fillStyle = "#050a1c"; x.strokeStyle = CR; x.lineWidth = 5; x.beginPath(); x.roundRect(-w / 2 - 34, -px * 0.95, w + 68, px * 1.9, 16); x.fill(); x.stroke(); let a0 = -w / 2; x.textAlign = "left"; x.textBaseline = "middle"; for (const [q, c] of partes) { x.fillStyle = c; x.fillText(q, a0, 2); a0 += x.measureText(q).width; } x.restore(); };
  const AZ = "#8fb0ff";
  return (x, t) => {
    blur(x, t, 3, mundo);
    // franja para leer el titular sobre la ciudad
    const gr = x.createLinearGradient(0, 0, 0, 690); gr.addColorStop(0, "rgba(11,21,51,.96)"); gr.addColorStop(0.86, "rgba(11,21,51,.92)"); gr.addColorStop(1, "rgba(11,21,51,0)"); x.fillStyle = gr; x.fillRect(0, 0, W, 690);
    const tit = (ls, o = {}) => title(x, t, ls.map(([text, at, color]) => ({ text, at: at > 0 ? at - 0.05 : 0, color })), { y: 250, size: 190, font: "Tit", gap: 0.98, halo: NO, ...o });
    if (t < S.s2) { t < T.cho - 0.1 ? tit([["CAMBIÉ", 0, CR], ["UNA PALABRA", 0, MO]], { size: 158, y: 292 }) : tit([["CHOCAR SALIÓ", T.cho, CR], ["¡GRATIS!", T.gra, MO]], { size: 170, y: 275 }); const c = t > T.pal; chip(x, 660, c ? [["throw", FU], [" 'blocked'", CR]] : [["return", TU], [" 'blocked'", CR]], 54, t, c ? T.pal : -1, c ? -0.03 : 0); }
    else if (t < S.s3) t < T.sub - 0.05 ? tit([["ERA UN", S.s2 + 0.5, CR], ["RESULTADO", T.res, TU]]) : t < T.cob - 0.05 ? tit([["PISO", dice("s2 piso"), CR], ["POR PISO", T.p2 - 0.2, TU]]) : tit([["TE COBRABA", T.cob, CR], ["UNO", T.mov, FU]]);
    else if (t < S.s4) t < T.cat - 0.1 ? tit([["LO HICE", S.s3 + 0.1, CR], ["EXCEPCIÓN", T.exc, FU]]) : tit([["UN CATCH", T.cat, CR], ["SE LA TRAGÓ", T.tra - 0.2, MO]]);
    else if (t < S.s5) { const n = Math.max(1, CH4.filter((a) => t > a).length); t < T.seg - 0.05 ? tit([[`${n}`, -1, FU], [n === 1 ? "CHOQUE" : "CHOQUES", -1, CR]], { size: 250 }) : tit([["Y SEGUÍAN", T.seg, CR], ["LOS CINCO", T.cin, MO]]); }
    else if (t < S.s6) { tit([["EL COMPILADOR", T.com, CR], ["FELIZ", T.fel, TU]], { size: 170 }); chip(x, 655, [["✓ ", TU], ["tsc: 0 errores", CR]], 50, t, T.fel); chip(x, 1500, [["advance", MO], ["(): ", CR], ["AdvanceResult", AZ]], 52, t, T.thr - 0.1); if (t > T.fir - 0.05) { chip(x, 1625, [["¿y el throw?", FU]], 50, t, T.fir, -0.03); } }
    else { t < T.si - 0.1 ? tit([["LO INESPERADO", S.s6 + 0.5, CR], ["throw", T.ine, FU]], { size: 220 }) : t < T.par - 0.05 ? tit([["SI CHOCAR ES", T.si, CR]], { size: 220 }) : tit([["PARTE DEL JUEGO", T.par, CR], ["return", T.dev, TU]], { size: 220 }); if (t > T.si) chip(x, 1690, [["@jrgil20", MO]], 44, t, T.dev); }
  };
};
