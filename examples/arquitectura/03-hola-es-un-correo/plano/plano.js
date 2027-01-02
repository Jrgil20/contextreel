/* Ep. 3: papel recortado en stop motion. Los textos de los sobres son los que se probaron con Email.create(). */
import util from "./util.js";
export default async (kit) => {
  const { W, H, clamp, mix, ramp, land, leave, hit, bounce, random, title } = kit;
  const { S, dice } = await util(kit);
  await kit.font("Tit", "t.woff2", "400"); await kit.font("Maq", "m.woff2", "400");
  const KR = "#dcb98b", CR = "#fbf3df", RO = "#c9301c", AZ = "#20418f", TI = "#2b1c12", RS = "#f0a79b", VE = "#2c6e52", MO = "#e9a92b";
  const T = {
    hola: dice("s1 hola"), val: dice("s1 valido"), str: dice("s1 string"), cosa: dice("s2 cualquier"), pepe: dice("s2 pepe"), nada: dice("s2 nada"), uno: dice("s2 uno"), vac: dice("s2 vacio"),
    adu: dice("s3 aduana"), una: dice("s3 una 2"), nac: dice("s3 nacer"), pasa: dice("s4 pasa"), lim: dice("s4 limpio"), sel: dice("s4 sellado"), nad: dice("s4 nadie"), vo: dice("s4 value"),
    igu: dice("s5 iguales"), mis: dice("s5 mismo"), pep: dice("s5 pepes"), no: dice("s5 no"), ent: dice("s5 entidad"), bus: dice("s6 busca"), st: dice("s6 string"), que: dice("s6 que"),
  };
  // grano de papel, fijo
  const gr = Object.assign(document.createElement("canvas"), { width: 540, height: 960 }), gc = gr.getContext("2d"), im = gc.createImageData(540, 960);
  for (let i = 0; i < 540 * 960; i++) { const v = (Math.sin(i * 12.9898 + (i % 540) * 78.233) * 43758.5453) % 1, n = Math.abs(v); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = n > 0.5 ? 255 : 0; im.data[i * 4 + 3] = 13 + (n > 0.97 ? 30 : 0); }
  gc.putImageData(im, 0, 0);
  let bo = 0; // «hervor»: cada recorte tiembla unos píxeles por pose
  const papel = (x, pts, c, sem = 0, sombra = 1) => {
    x.save(); if (sombra) { x.shadowColor = "rgba(50,25,5,.38)"; x.shadowBlur = 16 * sombra; x.shadowOffsetX = 7 * sombra; x.shadowOffsetY = 12 * sombra; }
    x.fillStyle = c; x.beginPath(); let k = 0;
    pts.forEach(([a, b], i) => { const [u, v] = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(u - a, v - b) / 60)); for (let j = 0; j < n; j++) { const q = ++k + sem * 31 + bo * 7, px = mix(a, u, j / n) + (random(q) - 0.5) * 6, py = mix(b, v, j / n) + (random(q + 99) - 0.5) * 6; k === 1 ? x.moveTo(px, py) : x.lineTo(px, py); } });
    x.closePath(); x.fill(); x.restore();
  };
  const caja = (x, a, b, w, h, c, s, so) => papel(x, [[a, b], [a + w, b], [a + w, b + h], [a, b + h]], c, s, so);
  const disco = (x, a, b, r, c, s, so, n = 22) => papel(x, [...Array(n)].map((_, i) => [a + Math.cos(i / n * 6.283) * r, b + Math.sin(i / n * 6.283) * r]), c, s, so);
  const letra = (x, s, a, b, px, c, f = "Maq", al = "center", max) => { x.font = `400 ${px}px "${f}"`; x.textAlign = al; x.textBaseline = "middle"; x.fillStyle = c; x.fillText(s, a, b, max); };
  const en = (x, a, b, g, z, f) => { x.save(); x.translate(a, b); x.rotate(g + (random(bo + Math.round(a)) - 0.5) * 0.012); x.scale(z, z); f(); x.restore(); };
  const sobre = (x, dir, sem, o = {}) => {
    const w = 560, h = 330; caja(x, -w / 2, -h / 2, w, h, o.c || CR, sem);
    x.strokeStyle = "rgba(90,60,30,.3)"; x.lineWidth = 4; x.beginPath(); x.moveTo(-w / 2 + 8, -h / 2 + 8); x.lineTo(0, -10); x.lineTo(w / 2 - 8, -h / 2 + 8); x.stroke();
    for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? RO : AZ; x.fillRect(-w / 2 + 12 + i * 38.5, h / 2 - 22, 26, 12); }
    caja(x, w / 2 - 108, -h / 2 + 20, 82, 92, MO, sem + 3, 0.3); disco(x, w / 2 - 67, -h / 2 + 66, 24, RO, sem + 4, 0);
    caja(x, -230, -8, 460, 92, "#fffdf4", sem + 5, 0.3);
    letra(x, dir || "", 0, 42, o.px || 62, TI, "Maq", "center", 430); if (dir === "") { x.strokeStyle = TI; x.setLineDash([14, 14]); x.lineWidth = 4; x.strokeRect(-200, 14, 400, 50); x.setLineDash([]); }
  };
  const sello = (x, s, c, p) => { x.save(); x.rotate(-0.2); x.scale(mix(1.8, 1, p), mix(1.8, 1, p)); x.globalAlpha = p * 0.92; x.strokeStyle = x.fillStyle = c; x.lineWidth = 12; x.strokeRect(-235, -62, 470, 124); x.lineWidth = 3; x.strokeRect(-219, -46, 438, 92); letra(x, s, 0, 6, 72, c, "Tit", "center", 410); x.restore(); };
  const lacre = (x, p) => { x.save(); x.scale(mix(2, 1, p), mix(2, 1, p)); disco(x, 0, 0, 84, RO, 8, 1, 15); disco(x, 0, 0, 60, "#a92313", 9, 0.2); x.strokeStyle = CR; x.lineWidth = 14; x.lineCap = "round"; x.beginPath(); x.moveTo(-26, 2); x.lineTo(-6, 24); x.lineTo(30, -22); x.stroke(); x.restore(); };
  // el buzón: «tu código», que se traga todo
  const buzon = (x, t, abre, feliz) => {
    caja(x, -60, 150, 120, 420, "#6b4327", 20); papel(x, [[-330, 190], [-330, -120], [-250, -235], [0, -275], [250, -235], [330, -120], [330, 190]], AZ, 21);
    caja(x, -250, -70, 500, 60 + abre * 130, TI, 22, 0.2); if (abre > 0.3) papel(x, [[-120, -10 + abre * 120], [120, -10 + abre * 120], [90, 20 + abre * 60], [-90, 20 + abre * 60]], RS, 23, 0);
    for (const d of [-1, 1]) { disco(x, d * 105, -160, 48, CR, 24 + d, 0.4); disco(x, d * 105 + Math.sin(t * 3) * 10, -148 + (feliz ? -14 : 0), 21, TI, 26 + d, 0); }
    caja(x, 300, -210, 34, 220, RO, 28); caja(x, 310, -210, 120, 72, RO, 29);
  };
  const persona = (x, c, sem, t) => { papel(x, [[-170, 330], [-150, 90], [-70, 30], [70, 30], [150, 90], [170, 330]], c, sem); disco(x, 0, -80, 118, "#e9b489", sem + 1); papel(x, [[-122, -90], [-115, -190], [0, -225], [115, -190], [122, -90], [70, -140], [-60, -150]], TI, sem + 2, 0.4); for (const d of [-1, 1]) disco(x, d * 42, -72, 12, TI, sem + 3, 0); x.strokeStyle = TI; x.lineWidth = 9; x.lineCap = "round"; x.beginPath(); x.arc(0, -42, 42, 0.4, 2.74); x.stroke(); caja(x, -115, 130, 230, 90, CR, sem + 5, 0.4); letra(x, "Pepe", 0, 178, 66, TI); };
  const golpes = [[T.str, 1], [T.pepe, 0.5], [T.nada, 0.4], [T.uno, 0.5], [T.vac, 0.5], [T.sel, 1], [T.mis, 0.7], [T.ent, 0.8], [T.que, 0.6]];
  const CINTA = [["hola", RO], ["pepe@", RO], ["123", RO], ["", RO], ["ana@correo.com", VE]], PER = 0.82, C0 = S.s3 + 0.35;
  const fondo = (t) => (t < S.s2 ? KR : t < S.s3 ? RS : t < S.s4 ? "#8fb7a6" : t < S.s5 ? MO : t < T.pep - 0.5 ? KR : t < S.s6 ? "#9fb6dc" : CR);

  return (x, tr) => {
    const t = Math.floor(tr * 15 + 1e-4) / 15; bo = Math.floor(tr * 7.5) % 4; // 15 poses por segundo
    const q = golpes.reduce((a, [b, f]) => a + hit(t, b, 0.3) * f, 0);
    x.fillStyle = fondo(t); x.fillRect(0, 0, W, H);
    // tiras de papel al fondo, que avanzan
    for (let i = -1; i < 8; i++) { const y = ((i * 300 + t * 46) % 2400 + 2400) % 2400 - 250; papel(x, [[-30, y], [W + 30, y - 90], [W + 30, y + 50], [-30, y + 140]], "rgba(255,255,255,.13)", i + 40, 0); }
    x.save(); x.translate(Math.sin(t * 90) * q * 12, q * 16);
    const M = W / 2;
    if (t < S.s2) {
      const tr2 = clamp((t - T.val + 0.1) / 0.45), abre = t < T.val ? ramp(t, T.hola - 0.5, T.hola) : 1 - ramp(t, T.val + 0.3, T.val + 0.45);
      en(x, M, 1360, 0, 1, () => buzon(x, t, abre, t > T.val + 0.4));
      if (t < T.val + 0.38) { x.save(); if (tr2 > 0) { x.beginPath(); x.rect(0, 0, W, 1360 + 80); x.clip(); } en(x, M + (1 - ramp(t, 0, T.hola)) * 40, mix(930, 1400, tr2 * tr2) + Math.sin(t * 5) * 10, -0.05 + Math.sin(t * 2.6) * 0.05, mix(1.05, 0.62, tr2), () => sobre(x, "hola", 1, { px: 92 })); x.restore(); }
      if (t > T.str - 0.05) en(x, M, 930, 0, 1.25, () => sello(x, "string ✓", VE, land(t, T.str, 0.2)));
    } else if (t < S.s3) {
      const L = [["hola", S.s2 - 1], ["pepe@", T.pepe], ["123", T.uno], ["", T.vac - 0.1]];
      const come = L.reduce((a, [, b]) => Math.max(a, t > b && t < b + 0.75 ? Math.sin(Math.PI * (t - b) / 0.75) : 0), 0);
      const extra = t < T.pepe - 0.1;
      en(x, M, 1290, Math.sin(t * 9) * 0.02 * (1 + come), 1 + 0.05 * come, () => buzon(x, t, Math.max(come, extra ? 0.5 + 0.5 * Math.sin(t * 14) : 0), true));
      x.save(); x.beginPath(); x.rect(0, 0, W, 1370); x.clip();
      if (extra) for (let i = 0; i < 9; i++) { const u = (t - S.s2 - i * 0.17) / 0.6; if (u > 0 && u < 1) en(x, mix(i % 2 ? -200 : W + 200, M, u), mix(640, 1330, u * u) - Math.sin(u * 3.14) * 160, (i % 2 ? 1 : -1) * (1 - u) * 0.9, mix(0.8, 0.5, u), () => sobre(x, ["???", "-", "a b", "@@", "null"][i % 5], i, { c: [CR, RS, "#cfe0f5"][i % 3] })); }
      L.slice(1).forEach(([s, a], i) => { const f = [T.nada + 0.25, T.vac - 0.2, S.s3 + 1][i]; if (t < a - 0.25 || t > f + 0.45) return; const e = land(t, a - 0.25, 0.25), u = clamp((t - f) / 0.4); en(x, M + (1 - e) * (i % 2 ? 900 : -900), mix(830, 1330, u * u), (i % 2 ? 0.06 : -0.06) + Math.sin(t * 4) * 0.03, mix(1.05, 0.5, u), () => sobre(x, s, 10 + i, { px: 92, c: [CR, "#cfe0f5", RS][i] })); });
      x.restore();
    } else if (t < S.s4) {
      // la cinta pasa por debajo del sello
      const yb = 1220; caja(x, -40, yb + 175, W + 80, 90, TI, 50); for (let i = 0; i < 9; i++) { const a = ((i * 150 - (t - S.s3) * 420) % 1350 + 1350) % 1350 - 100; caja(x, a, yb + 190, 70, 60, "#5b4130", 51 + i, 0.2); }
      const k = (t - C0) / PER; let baja = 0;
      CINTA.forEach(([s, c], i) => { const u = k - i; if (u < -1.2 || u > 1.6) return; const px = u < 0 ? mix(M, W + 420, clamp(-u * 1.5)) : u < 0.55 ? M : mix(M, -420, clamp((u - 0.55) / 0.45) ** 1.5); if (i === 4 && u > 0) { en(x, M, yb, 0, 1, () => { sobre(x, s, 34, { px: 62 }); if (t > T.nac - 0.05) sello(x, "PASA", VE, land(t, T.nac, 0.15)); }); if (t > T.nac - 0.15) baja = Math.max(baja, 1 - Math.abs(t - T.nac - 0.02) / 0.16); return; }
        if (u > 0 && u < 0.5) baja = Math.max(baja, 1 - Math.abs(u - 0.2) / 0.2); en(x, px, yb, (i % 2 ? 0.02 : -0.02), 1, () => { sobre(x, s, 30 + i, { px: 92, c: [CR, "#cfe0f5", RS, CR][i] }); if (u > 0.2) sello(x, "NO PASA", RO, land(u, 0.2, 0.12)); }); });
      // brazo del sello
      const ys = mix(880, yb - 120, clamp(baja)); caja(x, M - 45, 700, 90, ys - 700, "#8a5a33", 60); caja(x, -30, 655, W + 60, 70, "#6b4327", 63); disco(x, M, ys - 20, 86, RO, 61); caja(x, M - 190, ys + 30, 380, 76, TI, 62);
    } else if (t < S.s5) {
      const llega = land(t, S.s4, 0.35), lim = t > T.lim, ya = t > T.nad - 0.15;
      en(x, mix(W + 500, M, llega), 1060, -0.03 + Math.sin(t * 2.4) * 0.03, 1.45, () => {
        sobre(x, lim ? "pepe@correo.com" : "  PEPE@Correo.com ", 70, { px: 50, c: lim ? "#fffdf4" : "#e9dcc0" });
        if (!lim) for (let i = 0; i < 7; i++) disco(x, -220 + random(i) * 440, -110 + random(i + 9) * 230, 10 + random(i + 3) * 16, "rgba(80,55,30,.35)", i, 0);
        if (t > T.sel - 0.05) { x.save(); x.translate(0, -62); lacre(x, land(t, T.sel, 0.2)); x.restore(); }
      });
      if (t > T.pasa && t < T.lim + 0.35) { const u = clamp((t - T.lim + 0.3) / 0.6); en(x, mix(-200, W + 200, u), 1090, 0.5, 1, () => { caja(x, -60, -380, 120, 300, VE, 80); papel(x, [[-130, -90], [130, -90], [170, 120], [-170, 120]], MO, 81); }); }
      // el lápiz intenta cambiarlo y se parte
      if (ya) for (const ini of [T.nad, T.vo - 0.05]) { if (t < ini - 0.15) continue; const a = ini + 0.25, u = t - a, en1 = land(t, ini - 0.15, 0.35); const P = (sg) => { papel(x, sg ? [[0, -34], [260, -34], [260, 34], [0, 34]] : [[-250, 0], [-170, -34], [0, -34], [0, 34], [-170, 34]], sg ? RS : MO, 90 + sg); if (!sg) papel(x, [[-250, 0], [-215, -15], [-215, 15]], TI, 92, 0); };
        const bx = mix(W + 300, 820, en1), by = 1290; en(x, bx - (u > 0 ? 200 * u : 0), by + (u > 0 ? -300 * u + 1700 * u * u : 0), 0.55 - Math.max(0, u) * 5, 1.1, () => P(0)); en(x, bx + (u > 0 ? 260 * u : 0), by + (u > 0 ? -420 * u + 1700 * u * u : 0), 0.55 + Math.max(0, u) * 6, 1.1, () => P(1)); }
    } else if (t < T.pep - 0.5) {
      const j = clamp((t - T.igu) / (T.mis - T.igu)) ** 2, e = land(t, S.s5, 0.3);
      for (const d of [-1, 1]) en(x, M + d * mix(700, 0, e) * 1 + d * (1 - j) * 30, 1080 + d * (1 - j) * 250 * e, d * 0.06 * (1 - j), 1.25, () => { sobre(x, "pepe@correo.com", 70, { px: 50 }); x.translate(0, -62); lacre(x, 1); });
      if (t > T.mis - 0.05) en(x, M, 1390, 0, 1, () => sello(x, "UNO SOLO", VE, land(t, T.mis, 0.2)));
    } else if (t < S.s6) {
      for (const d of [-1, 1]) { const e = land(t, T.pep - 0.5 + (d > 0 ? 0.2 : 0), 0.35), sep = ramp(t, T.no, T.no + 0.4); en(x, M + d * (235 + sep * 20), mix(2300, 1080, e) - Math.abs(Math.sin(t * 5 + d)) * 22, d * 0.03 + Math.sin(t * 3 + d) * 0.03, 1.2, () => persona(x, d < 0 ? VE : RO, 100 + d, t));
        if (t > T.no) en(x, M + d * 255, 1540, d * -0.06, bounce(t, T.no + (d > 0 ? 0.18 : 0), 0.3), () => { caja(x, -170, -62, 340, 124, CR, 110 + d); letra(x, d < 0 ? "id: 1" : "id: 2", 0, 6, 82, AZ); }); }
    } else {
      // tu código, a máquina; la tinta roja encierra cada string
      caja(x, 90, 640, W - 180, 860, "#fffdf4", 120); const L = ["nombre: string", "email: string", "precio: string", "fecha: string", "país: string"];
      L.forEach((s, i) => { const y = 770 + i * 150; letra(x, s, 150, y, 84, TI, "Maq", "left"); x.font = '400 84px "Maq"'; const a = 150 + x.measureText(s.split("string")[0]).width, w = x.measureText("string").width, p = clamp((t - T.st - i * 0.16) / 0.25); if (p > 0) { x.strokeStyle = RO; x.lineWidth = 11; x.lineCap = "round"; x.beginPath(); x.ellipse(a + w / 2, y - 4, w / 2 + 26, 58, -0.04 + (random(bo + i) - 0.5) * 0.03, -2, -2 + 6.6 * p); x.stroke(); } });
      const lx = M + Math.sin(t * 2.6) * 300, ly = 1040 + Math.cos(t * 2.1) * 330; if (t < T.que) en(x, lx, ly, 0.5, 1, () => { caja(x, 120, -30, 300, 60, "#6b4327", 130); x.strokeStyle = TI; x.lineWidth = 30; x.beginPath(); x.arc(0, 0, 130, 0, 7); x.stroke(); x.fillStyle = "rgba(160,200,240,.25)"; x.fill(); });
      else for (let i = 0; i < 5; i++) { const p = bounce(t, T.que + i * 0.07, 0.3); en(x, 880, 765 + i * 150, 0.1 * (i % 2 ? 1 : -1) + Math.sin(t * 7 + i) * 0.06, clamp(p, 0, 1.3), () => { disco(x, 0, 0, 60, RO, 140 + i); letra(x, "?", 0, 6, 90, CR, "Tit"); }); }
      caja(x, M - 150, 1535, 300, 82, TI, 150); letra(x, "@jrgil20", M, 1578, 50, CR);
    }
    x.restore();
    const tit = (ls, y = 275, size = 200) => title(x, tr, ls.map(([text, at, color]) => ({ text, at: at > 0 ? at - 0.05 : 0, color })), { y, size, font: "Tit", weight: 400, gap: 1, halo: fondo(t) });
    if (t < S.s2) tit([["Para tu código,", 0, TI], ["«hola» es", 0, RO], ["un correo", 0, RO]], 255, 165);
    else if (t < S.s3) tit([["Un string", S.s2, TI], ["acepta todo", T.cosa, RO]]);
    else if (t < S.s4) t < T.una - 0.05 ? tit([["Ponle una", dice("s3 ponle"), TI], ["aduana", T.adu, RO]], 255, 180) : tit([["Una sola vez:", T.una, TI], ["al nacer", T.nac, RO]], 255, 180);
    else if (t < S.s5) t < T.vo - 0.05 ? tit([[t < T.lim ? "Si pasa:" : t < T.nad ? "limpio, sellado" : "ya no cambia", t < T.lim ? S.s4 : t < T.nad ? T.lim : T.nad, TI]], 330) : tit([["Value", T.vo, RO], ["object", T.vo + 0.2, RO]], 255, 210);
    else if (t < T.pep - 0.5) tit([["Iguales:", T.igu, TI], ["el mismo", T.mis, RO]]);
    else if (t < S.s6) t < T.ent - 0.05 ? tit([["Dos Pepes", T.pep, TI], ["son dos", T.no, RO]], 255) : tit([["Eso es una", dice("s5 eso"), TI], ["entidad", T.ent, RO]], 255, 210);
    else t < T.que - 0.05 ? tit([["Busca un", T.bus, TI], ["string", T.st, RO]], 255, 190) : tit([["¿Qué debería", T.que, TI], ["ser?", T.que + 0.25, RO]], 255, 190);
    x.globalAlpha = 1; x.drawImage(gr, 0, 0, W, H);
  };
};
