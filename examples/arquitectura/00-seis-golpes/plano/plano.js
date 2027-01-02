/* Apertura de la serie: una prueba de demolición. La torre es el código; cada bola numerada es un episodio.
   El derrumbe es una simulación de cuerpos rígidos calculada antes (torre.json). */
import * as THREE from "./three.module.min.js";
import util from "./util.js";
export default async (kit) => {
  const { W, H, clamp, mix, ramp, land, leave, hit, bounce, random, title } = kit;
  const { S, dice } = await util(kit);
  await kit.font("Tit", "t.woff2", "400"); await kit.font("Mon", "m.woff2", "700");
  const D = await (await fetch(kit.asset("torre.json"))).json();
  const CAP = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => kit.image(`c${n}.jpg`)));
  const T = {
    seis: dice("s1 seis"), gol: dice("s1 golpes"), cod: dice("s1 codigo"), ver: dice("s1 ver"), tum: dice("s1 tumba"),
    bor: dice("s2 borro"), bas: dice("s2 base"), dat: dice("s2 datos"), sig: dice("s2 sigue"), met: dice("s3 meto"), otr: dice("s3 otra"), ni: dice("s3 ni"), ent: dice("s3 entera"),
    dig: dice("s4 digo"), hol: dice("s4 hola"), cor: dice("s4 correo"), reb: dice("s4 rebota"), cam: dice("s5 cambio"), pal: dice("s5 palabra"), cho: dice("s5 chocar"), gra: dice("s5 gratis"),
    cua: dice("s6 cuatro"), pod: dice("s6 poderes"), die: dice("s6 dieciseis"), cla: dice("s6 clases"), imp: dice("s7 imports"), van: dice("s7 van"), nad: dice("s7 nadie"), ve: dice("s7 ve"),
    ese: dice("s8 ese"), tu8: dice("s8 tumba"), el: dice("s8 el"), rui: dice("s8 ruido"), min: dice("s9 miniserie"), arq: dice("s9 arquitectura"), emp: dice("s9 empieza"), uno: dice("s9 uno"),
  };
  const TI = "#17142b", CR = "#fff4dd", AM = "#ffc21a", RO = "#ff2e3f", AZ = "#2d5bff", HD = 1.6;
  const gl = new THREE.WebGLRenderer({ canvas: Object.assign(document.createElement("canvas"), { width: W, height: H }), antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(1); gl.setSize(W, H, false); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, W / H, 0.1, 400);
  const hemi = new THREE.HemisphereLight("#ffffff", "#8a6a80", 1.7), sol = new THREE.DirectionalLight("#fff0d0", 3); sc.add(hemi, sol, sol.target);
  sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.04; Object.assign(sol.shadow.camera, { left: -17, right: 17, top: 20, bottom: -14, near: 1, far: 90 });
  const luz = new THREE.PointLight("#ff3344", 0, 30, 1.2); sc.add(luz);
  const lienzo = (a, b, f) => { const c = Object.assign(document.createElement("canvas"), { width: a, height: b }), g = c.getContext("2d"); f(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const MAT = {}, mat = (c) => (MAT[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 }));
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(300, 64), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 })); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; sc.add(suelo);
  const caja = (w, h, d, r = 0.07) => { const s = new THREE.Shape(), a = w / 2 - 0.05, b = h / 2 - 0.05, q = r; s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.quadraticCurveTo(a, -b, a, -b + q); s.lineTo(a, b - q); s.quadraticCurveTo(a, b, a - q, b); s.lineTo(-a + q, b); s.quadraticCurveTo(-a, b, -a, b - q); s.lineTo(-a, -b + q); s.quadraticCurveTo(-a, -b, -a + q, -b); const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -(d - 0.1) / 2); return g; };
  const rotulo = (s, w, h, fondo, tinta, font = "Mon") => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ roughness: 0.6, map: lienzo(Math.round(w * 200), Math.round(h * 200), (g) => { g.fillStyle = fondo; g.fillRect(0, 0, 9999, 9999); g.fillStyle = tinta; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `${font === "Mon" ? 700 : 400} 100px "${font}"`; const px = Math.min(h * 150, (w * 184 * 100) / g.measureText(s).width); g.font = `${font === "Mon" ? 700 : 400} ${px}px "${font}"`; g.fillText(s, w * 100, h * 104); }) }));
  const COL = ["#f6ead2", "#ffc21a", "#f6ead2", "#30407f", "#f6ead2", "#ff9a3d"], ROSA = ["#ff6fa8", "#a06bff", "#35c9b5", "#ff6fa8"];
  const NOM = ["Arrow", "Board", "GameSession", "Score", "PathChecker", "Head", "Segment", "Cell"]; let nn = 0;
  // cuerpos de la torre, en el orden de la simulación
  const M = D.B.map((b, n) => {
    const g = new THREE.Group();
    if (b.k === "d") {
      const t = lienzo(2048, 256, (x) => { x.fillStyle = AZ; x.fillRect(0, 0, 2048, 256); x.fillStyle = CR; x.font = '400 118px "Tit"'; x.textAlign = "center"; x.textBaseline = "middle"; for (let i = 0; i < 2; i++) x.fillText("BASE DE DATOS", 512 + i * 1024, 136); x.fillRect(0, 16, 2048, 12); x.fillRect(0, 228, 2048, 12); });
      const t2 = lienzo(2048, 256, (x) => { x.fillStyle = "#12b886"; x.fillRect(0, 0, 2048, 256); x.fillStyle = CR; x.font = '400 130px "Tit"'; x.textAlign = "center"; x.textBaseline = "middle"; for (let i = 0; i < 4; i++) x.fillText("OTRA", 256 + i * 512, 136); x.fillRect(0, 16, 2048, 12); x.fillRect(0, 228, 2048, 12); });
      const c = new THREE.CylinderGeometry(1.75, 1.75, HD - 0.02, 64), tapa = mat("#9db4ff"), m = new THREE.Mesh(c, [new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), tapa, tapa]); m.castShadow = m.receiveShadow = true; g.add(m); g.userData = { m, a: m.material, b: [new THREE.MeshStandardMaterial({ map: t2, roughness: 0.5 }), mat("#9ff0d2"), mat("#9ff0d2")] };
    } else {
      const c = b.k === "r" ? RO : b.k === "x" ? ROSA[b.n % 4] : COL[(b.l * 7 + b.i * 2) % 6], m = new THREE.Mesh(caja(b.s[0], b.s[1], b.s[2]), b.k === "r" ? new THREE.MeshStandardMaterial({ color: RO, roughness: 0.4, emissive: RO, emissiveIntensity: 0.35 }) : mat(c)); m.castShadow = m.receiveShadow = true; g.add(m);
      const os = c === "#30407f" || b.k !== "t"; const fin = b.s[2] / 2 + 0.006;
      if (b.k === "r") { for (const d of [1, -1]) { const r = rotulo("import", 1.5, 0.55, RO, CR); r.position.set(0.9, 0, d * fin); if (d < 0) r.rotation.y = Math.PI; g.add(r); const e = rotulo("import", 0.84, 0.5, RO, CR); e.position.x = d * (b.s[0] / 2 + 0.006); e.rotation.y = d * Math.PI / 2; g.add(e); } }
      else if (b.k === "t" && b.i !== 1) { const d = b.ry ? (b.i === 2 ? 1 : -1) : b.i === 2 ? 1 : -1, r = rotulo(b.l === 6 && b.i === 2 ? "return" : NOM[nn++ % 8], 2, 0.5, c, os ? CR : TI); r.position.z = d * fin; if (d < 0) r.rotation.y = Math.PI; g.add(r); if (b.l === 6 && b.i === 2) { const q = rotulo("throw", 2, 0.5, RO, CR); q.position.z = -d * fin; q.rotation.y = Math.PI; q.rotation.z = Math.PI; g.add(q); g.userData.pal = m; g.userData.rojo = new THREE.MeshStandardMaterial({ color: RO, roughness: 0.5 }); g.userData.antes = m.material; } }
      else if (b.k === "x") { for (const d of [1, -1]) { const r = rotulo("class", 1.3, 0.5, c, CR); r.position.z = d * fin; if (d < 0) r.rotation.y = Math.PI; g.add(r); } }
    }
    sc.add(g); return g;
  });
  const PAL = D.B.findIndex((b) => b.l === 6 && b.i === 2 && b.k === "t");
  // bola de demolición con el número de cada golpe
  const bola = new THREE.Group(), esf = new THREE.Mesh(new THREE.SphereGeometry(1.25, 48, 32), new THREE.MeshStandardMaterial({ color: "#221f38", roughness: 0.28, metalness: 0.35 })); esf.castShadow = true; bola.add(esf);
  const tx = [1, 2, 3, 4, 5, 6].map((n) => lienzo(512, 512, (x) => { x.fillStyle = AM; x.beginPath(); x.arc(256, 256, 250, 0, 7); x.fill(); x.fillStyle = TI; x.font = '400 400px "Tit"'; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(n, 256, 276); }));
  const num = new THREE.Mesh(new THREE.CircleGeometry(0.92, 48), new THREE.MeshBasicMaterial({ map: tx[0], transparent: true, toneMapped: false })); bola.add(num);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 10), mat("#221f38")); sc.add(bola, cable);
  // carta «hola»
  const carta = new THREE.Group(); { const m = new THREE.Mesh(caja(3.3, 2.1, 0.3), mat(CR)); m.castShadow = true; carta.add(m); for (const d of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.9), new THREE.MeshStandardMaterial({ roughness: 0.7, map: lienzo(930, 570, (x) => { x.fillStyle = CR; x.fillRect(0, 0, 930, 570); for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? RO : AZ; x.fillRect(i * 40, 0, 26, 26); x.fillRect(i * 40, 544, 26, 26); } x.strokeStyle = "#d9c9a5"; x.lineWidth = 8; x.beginPath(); x.moveTo(0, 30); x.lineTo(465, 250); x.lineTo(930, 30); x.stroke(); x.fillStyle = TI; x.font = '400 230px "Tit"'; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("hola", 465, 340); }) })); p.position.z = d * 0.16; if (d < 0) p.rotation.y = Math.PI; carta.add(p); } } sc.add(carta);
  // los seis episodios
  const ficha = CAP.map((im) => { const g = new THREE.Group(), m = new THREE.Mesh(caja(4.5, 6, 0.9, 0.12), mat(CR)); m.castShadow = m.receiveShadow = true; const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; const p = new THREE.Mesh(new THREE.PlaneGeometry(4.24, 5.66), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); p.position.z = 0.46; g.add(m, p); sc.add(g); return g; });
  // ciudad al fondo
  const ciudad = new THREE.MeshBasicMaterial({ color: "#ffffff" }); for (let i = 0; i < 46; i++) { const h = 7 + random(i) * 24, m = new THREE.Mesh(new THREE.BoxGeometry(5 + random(i + 60) * 7, h, 5), ciudad), a = i / 46 * 6.283; m.position.set(Math.sin(a) * 95, h / 2, Math.cos(a) * 95); m.rotation.y = a; sc.add(m); }
  const polvo = [...Array(46)].map((_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: "#fff1da", roughness: 1, flatShading: true })); sc.add(m); return m; });
  const PO = [[T.dat, 2, 0.8, 0, 22], [T.sig, 3, 0.2, 0, 40], [T.otr, 2.5, 0.2, 0, 36], [T.cla + 0.15, 1.5, 12, 0, 20], [T.tu8 + 0.75, 5, 0.3, 2, 46], [T.min + 0.6, 4, 0.2, 2, 40]];
  // cielo de cada golpe: [arriba, horizonte, suelo, ciudad, luz]
  const C = {
    s1: ["#ff5a3c", "#ffb27a", "#f2884f", "#e8603f", 3], s2: ["#ffb400", "#ffe08a", "#f0b93f", "#f29a1f", 3], s3: ["#15b8e8", "#a8ecff", "#6fd0e6", "#4fbfe0", 3.1], s4: ["#2f6bff", "#9cc4ff", "#6c9cf5", "#4c80ee", 3.1],
    s5: ["#10b27c", "#a6f0c6", "#5fcf9c", "#33bd88", 3], s6: ["#e8368f", "#ffb0c4", "#f0749f", "#d94d90", 2.8], s7: ["#090a1e", "#232a5c", "#1b2048", "#10132f", 0.9], s8: ["#a80f26", "#ff5a3c", "#8c1a2c", "#6e0d20", 2.2], s9: ["#ff5a3c", "#ffc98a", "#f2884f", "#e8603f", 3],
  };
  const IDS = Object.keys(C), K = (h) => new THREE.Color(h), cielo = (t) => { const i = IDS.findLastIndex((s) => t >= S[s] - 1e-6), a = C[IDS[Math.max(0, i - 1)]], b = C[IDS[Math.max(0, i)]], u = i < 1 ? 1 : clamp((t - S[IDS[i]] + 0.02) / (i === 6 ? 0.5 : 0.16)); return [0, 1, 2, 3].map((k) => "#" + K(a[k]).lerp(K(b[k]), u).getHexString()).concat(mix(a[4], b[4], u)); };
  const pend = (px, py, pz, n, alto = 24, ax = 0, az = 0) => { bola.visible = cable.visible = true; bola.position.set(px, py, pz); num.material.map = tx[n - 1]; const a = new THREE.Vector3(px, py, pz), b = new THREE.Vector3(ax, alto + py, az), v = b.clone().sub(a); cable.position.copy(a).addScaledVector(v, 0.5); cable.scale.set(1, v.length(), 1); cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); };
  const V = (a, b, u) => a.map((v, i) => mix(v, b[i], u));
  const CAE = 0.34, CH = [...Array(7)].map((_, i) => T.cho + i * 0.13);
  let eje = [0, 1, 1];
  const pone = (t) => {
    const id = IDS[Math.max(0, IDS.findLastIndex((s) => t >= S[s] - 1e-6))]; bola.visible = cable.visible = carta.visible = false; ficha.forEach((f) => { f.visible = false; });
    let ojo = [9, 5, 26], mira = [0, 6.5, 0], tem = 0, baja = 0, gir = 0, drum = [0, 0, 0, 0], dr = 0, roll = 0;
    M.forEach((m, i) => { m.visible = D.B[i].k === "t" || D.B[i].k === "d"; });
    if (id === "s1") {
      // la bola da vueltas alrededor: seis números, ninguna toca
      const u = t / S.s2, g = -0.12 + t * 4.6 - 1.4 * ramp(t, T.tum - 0.4, S.s2), r = mix(7.6, 5.2, u); const n = 1 + Math.floor(t / (S.s2 / 6.01)); pend(Math.sin(g) * r, 5.3 + Math.sin(t * 3) * 0.5, Math.cos(g) * r, Math.min(6, t < 0.05 ? 1 : n), 26);
      const k = ramp(t, 0, S.s2); ojo = [mix(4, -7, k), mix(3, 5, k), mix(25, 22, k)]; mira = [0, mix(9.3, 9.2, k), 0]; tem = 0.1 * Math.sin(t * 11);
    } else if (id === "s2") {
      const a = T.dat, u = clamp((t - S.s2) / (a - S.s2)), x = t < a ? mix(-13, -2.95, u ** 3.2) : -2.95 - 1.6 * (1 - Math.exp(-3 * (t - a))); pend(x, 1.35, 0.6, 1, 22);
      const v = t - a; if (v > 0) { drum = [v * 15, Math.max(0, v * 7 - v * v * 13), v * 9, 0]; dr = v * 9; roll = -v * 4; const c = clamp((v - 0.05) / CAE); baja = HD * c * c; }
      const s = land(t, T.sig, 0.6); ojo = V([-5, 2.1, 16], [7, 3.4, 23], s); mira = V([-0.6, 4.3, 0], [0, 7, 0], s); tem = 0.55 * hit(t, a + CAE, 1.5) * Math.sin((t - a) * 17); if (v < 0) ojo[2] -= 2.2 * u;
    } else if (id === "s3") {
      const a = T.otr, i0 = T.met - 0.35, u = clamp((t - i0) / (a - i0)), x = mix(15, 0, u ** 1.6); drum = [x, 0, 0, 1]; dr = x * 0.57 + 0.5; baja = HD * (1 - bounce(t, a - 0.06, 0.34)); if (t < i0) drum[0] = 15 + (i0 - t) * 4;
      pend(t < a ? Math.max(x + 3.05, 3.05) : 3.05 + 2.4 * land(t, a, 0.9), 1.35, 0.4, 2, 22); const s = land(t, T.ni, 0.6); ojo = V([7, 2.4, 17], [-4, 2.2, 21], s); mira = V([1.3, 4.3, 0], [0, 7.4, 0], s); tem = 0.45 * hit(t, a, 1.4) * Math.sin((t - a) * 18); drum[3] = 1;
    } else if (id === "s4") {
      // «hola» choca tres veces y a la cuarta vuelve a la cámara
      const G = [S.s4 + 0.35, T.hol, T.cor, T.reb], k = G.findLastIndex((g) => t >= g), fin = t >= G[3]; drum[3] = 1; let z;
      if (k < 0) z = mix(14, 3.4, clamp((t - S.s4) / 0.35) ** 1.5); else if (!fin) { const d = G[k + 1] - G[k], q = (t - G[k]) / d; z = 3.4 + Math.min(4.6, d * 8) * 4 * q * (1 - q) * 0.9; } else z = 3.4;
      const gz = Math.max(3.4, z); pend(mix(0.8, 2.6, fin ? land(t, G[3], 0.6) : 0), 7.6, gz + 1.6 + (fin ? (t - G[3]) * 1.5 : 0), 3, 20);
      carta.visible = true; const v = fin ? t - G[3] : 0; carta.position.set(-0.2 - v * 1.5, 7.4 + v * 3 - v * v * 4, gz - 1.5 + v * 26); carta.rotation.set(-v * 5, 0.35 + v * 3, Math.sin(t * 9) * 0.12 + v * 5); bola.position.z += 0; if (!fin) { bola.position.x += 1.5; cable.position.x += 1.5; }
      const e = G.reduce((s, g) => s + hit(t, g, 0.5), 0); tem = 0.16 * e * Math.sin(t * 30); ojo = [-9 + (t - S.s4) * 1.2, 8.4, 20.5]; mira = [0.3, 8.3, 0];
    } else if (id === "s5") {
      const b = D.B[PAL].p, s = land(t, T.cho - 0.25, 0.5), a = T.pal; drum[3] = 1; gir = clamp((t - a) / 0.32); gir = 1 - (1 - gir) ** 3;
      ojo = V([-3.6, b[1] + 1.6, 12.2 - (t - S.s5) * 1.2], [-8, 5, 23], s); mira = V([0, b[1] + 1.4, 1], [0, 7.6, 0], s);
      let x = mix(-10, -2.9, clamp((t - S.s5) / (a - S.s5)) ** 3); if (t > a) x = -2.9 - 2.6 * Math.sin(clamp((t - a) / (T.cho - a)) * Math.PI); if (t > T.cho) { const k = (t - T.cho) / 0.13; x = k < 7 ? -2.75 - 1.3 * Math.abs(Math.sin(k * Math.PI)) : -2.9 - 1.5 * land(t, CH[6] + 0.13, 0.5); } pend(x, b[1] - 0.1, 1.5, 4, 18);
      tem = CH.reduce((q, c) => q + hit(t, c, 0.22), 0) * 0.13 * Math.sin(t * 50) + 0.3 * hit(t, a, 0.5) * Math.sin(t * 24);
    } else if (id === "s6") {
      drum[3] = 1; gir = 1; M.forEach((m, i) => { const b = D.B[i]; if (b.k === "x") { const a = b.n < 4 ? T.cua + b.n * 0.09 : T.die + (b.n - 4) * 0.05; m.visible = t > a - 0.22; m.userData.y = 15 * (1 - clamp((t - a + 0.22) / 0.22)) ** 1 + 0; } });
      const s = land(t, T.die - 0.1, 0.8); ojo = V([6, 13.5, 17], [-5, 3, 30], s); mira = V([0, 12.2, 0], [0, 11.3, 0], s); const am = ramp(t, T.die, T.cla + 0.2) * (1 - ramp(t, S.s7 - 0.25, S.s7)); tem = am * 0.9 * Math.sin((t - T.die) * 5.2);
      const g = clamp((t - S.s6) / 0.9); pend(mix(-9, 11, g), 11.5 + 5 * (2 * g - 1) ** 2, 4.5, 5, 20);
    } else if (id === "s7") {
      drum[3] = 1; gir = 1; M.forEach((m, i) => { const b = D.B[i]; m.visible = true; if (b.k === "r") { const k = D.B.slice(0, i).filter((q) => q.k === "r").length, a = mix(T.imp - 0.15, T.van, k / 5); m.userData.e = 9 * (1 - ramp(t, a - 0.45, a + 0.25)); m.visible = t > a - 0.45; } });
      const u = (t - S.s7) / (S.s8 - S.s7); ojo = [mix(8, 12.5, u), mix(6, 7.5, u), mix(22, 18.5, u)]; mira = [0.3, mix(8.6, 8.9, u), 0]; pend(-3.5 + Math.sin(t * 1.4) * 0.12, 6.9, -0.5, 6, 24, -3.5, -0.5);
    } else {
      gir = 1; drum[3] = 1; const v = t - T.tu8 + 0.18, q = Math.max(0, v < 0.35 ? v * 0.55 : 0.19 + (v - 0.35) * 1.15) * 60, f = Math.min(238, q), i = Math.floor(f), p = f - i, A = D.fr[i], B = D.fr[i + 1], qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
      const su = id === "s9" ? ramp(t, S.s9 + 0.1, T.min + 0.55) : 0;
      M.forEach((m, n) => { const o = n * 7; m.visible = su < 1; m.position.set(mix(A[o], B[o], p), mix(A[o + 1], B[o + 1], p), mix(A[o + 2], B[o + 2], p)); qa.set(A[o + 3], A[o + 4], A[o + 5], A[o + 6]); qb.set(B[o + 3], B[o + 4], B[o + 5], B[o + 6]); m.quaternion.copy(qa.slerp(qb, p)); m.scale.setScalar(1); if (n === PAL) { m.rotateX(Math.PI); m.userData.pal.material = m.userData.rojo; }
        if (su) { const k = n % 6, [fx, fy] = [(k % 2 ? 1 : -1) * 2.35, 15.6 - Math.floor(k / 2) * 6.2], g = clamp(su * 1.5 - random(n) * 0.5); m.position.lerp(new THREE.Vector3(fx, fy, 0), g); m.position.y += Math.sin(g * Math.PI) * 3; m.rotateX(g * 6); m.scale.setScalar(Math.max(0.01, 1 - g * 0.85)); if (g >= 1) m.visible = false; } });
      M[0].userData.m.material = M[0].userData.b;
      ojo = [mix(11, 7, land(t, T.tu8, 1.4)), mix(6.5, 3.4, land(t, T.tu8, 1)), mix(21, 27, land(t, T.tu8, 1.2))]; mira = [1, mix(8.9, 6.9, ramp(t, T.tu8, T.tu8 + 1)), 0];
      if (id === "s9") {
        const s = ramp(t, S.s9, S.s9 + 0.6), e = land(t, T.emp, 0.5); ojo = V(ojo, [Math.sin((t - S.s9) * 1.1 - 1) * 4, 11, 46], s); mira = V(mira, [0, 14, 0], s);
        ficha.forEach((g, k) => { const a = T.min + k * 0.1, b = bounce(t, a, 0.35); if (t < a) return; g.visible = true; g.scale.setScalar(Math.max(0.01, b)); g.position.set((k % 2 ? 1 : -1) * 2.35, 15.6 - Math.floor(k / 2) * 6.2, 0); g.rotation.set(0, (1 - b) * 3 + Math.sin(t * 2 + k) * 0.05, 0);
          if (!k) { g.position.lerp(new THREE.Vector3(0, 10.3, 15), e); g.rotation.y += e * Math.sin(t * 3) * 0.08; g.scale.multiplyScalar(1 + 0.06 * hit(t, T.uno, 0.3)); } else { g.position.z -= e * 4; g.position.x *= 1 + e * 0.25; } });
      }
    }
    if (id !== "s8" && id !== "s9") M.forEach((m, i) => {
      const b = D.B[i]; m.scale.setScalar(1); m.rotation.set(0, b.ry, 0); const y = b.p[1] - baja, h = Math.max(0, y) / 10, k = tem * h ** 1.6;
      if (b.k === "d") { m.position.set(drum[0], HD / 2 + drum[1], drum[2]); m.rotation.set(0, dr - 0.75, roll, "ZXY"); m.userData.m.material = drum[3] ? m.userData.b : m.userData.a; if (id === "s4") m.rotation.y = 0.2; return; }
      m.position.set(b.p[0] + k, y + (b.k === "x" ? m.userData.y && id === "s6" ? m.userData.y : 0 : 0), b.p[2] + k * 0.3); m.rotation.z = b.ry ? 0 : -k * 0.07;
      if (b.k === "r" && id === "s7") { m.position[b.ry ? "z" : "x"] += m.userData.e; }
      if (i === PAL) { m.rotation.x = gir * Math.PI; m.userData.pal.material = gir > 0.5 ? m.userData.rojo : m.userData.antes; const sal = id === "s5" ? Math.sin(gir * Math.PI) * 0.9 : 0; m.position.z += sal; }
    });
    polvo.forEach((m, i) => { m.visible = false; }); for (const [a, r, y, z, n] of PO) { const v = t - a; if (v < 0 || v > 0.9) continue; for (let i = 0; i < n; i++) { const g = random(i + 5) * 6.283, d = r * 0.5 + (2.5 + random(i + 30) * r * 1.6) * (1 - Math.exp(-4 * v)); const m = polvo[i]; m.visible = true; m.position.set(Math.cos(g) * d, y + random(i + 80) * 2.2 * (1 - Math.exp(-3 * v)), z + Math.sin(g) * d); m.scale.setScalar((0.5 + random(i) * 1.3) * (1 - v / 0.9)); m.rotation.set(i, v * 3, 0); } }
    const q = [T.dat, T.sig, T.otr, T.hol, T.cor, T.reb, T.pal, T.cla + 0.15, T.tu8 + 0.8, T.uno].reduce((a, b) => a + hit(t, b, 0.28), 0) + 0.25 * hit(t, 0, 0.3); ojo[0] += Math.sin(t * 95) * q * 0.22; ojo[1] += Math.cos(t * 83) * q * 0.22;
    cam.position.set(...ojo); cam.lookAt(...mira); num.position.copy(new THREE.Vector3(...ojo).sub(bola.position).normalize().multiplyScalar(1.3)); num.quaternion.copy(cam.quaternion);
    const c = cielo(t); suelo.material.color.set(c[2]); ciudad.color.set(c[3]); sol.intensity = c[4]; hemi.intensity = id === "s7" ? 0.75 : 1.7; luz.intensity = id === "s7" ? 16 * ramp(t, T.imp, T.nad) : 0; luz.position.set(5, 7, 6); sol.position.set(-11, 24, 17); sol.target.position.set(0, 5, 0);
    return { id, c };
  };
  const placa = (x, s, y, t, a, px = 50, f = TI, k = CR) => { if (t < a) return; const p = land(t, a, 0.2); x.save(); x.translate(W / 2, y); x.scale(mix(0.6, 1, p), mix(0.6, 1, p)); x.font = `700 ${px}px "Mon"`; const w = x.measureText(s).width; x.fillStyle = f; x.beginPath(); x.roundRect(-w / 2 - 30, -px * 0.85, w + 60, px * 1.7, 12); x.fill(); x.fillStyle = k; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(s, 0, 3); x.restore(); };
  return (x, t) => {
    const { id, c } = pone(t); cam.updateMatrixWorld(); const hz = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); hz.y = 0; hz.normalize().multiplyScalar(300).add(cam.position); hz.y = 0; hz.project(cam); const y0 = (0.5 - hz.y / 2) * H;
    const g = x.createLinearGradient(0, 0, 0, Math.max(200, y0)); g.addColorStop(0, c[0]); g.addColorStop(1, c[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (id === "s7") { x.fillStyle = CR; for (let i = 0; i < 70; i++) { x.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * 1.5 + i)); x.fillRect(random(i) * W, random(i + 200) * 1200, 5, 5); } x.globalAlpha = 1; }
    gl.setClearColor(0, 0); gl.render(sc, cam); x.drawImage(gl.domElement, 0, 0, W, H);
    const tit = (ls, o = {}) => title(x, t, ls.map(([text, at, color]) => ({ text, at: at > 0 ? at - 0.05 : 0, color })), { y: 262, size: 230, font: "Tit", weight: 400, gap: 0.93, halo: TI, ...o });
    const GP = { s2: [1, T.bor], s3: [2, T.met], s4: [3, T.hol], s5: [4, T.cam], s6: [5, T.cua], s7: [6, T.imp] }[id];
    if (GP && t < GP[1] - 0.16) { tit([["GOLPE", S[id] + 0.06, CR]], { size: 170, y: 250 }); tit([[String(GP[0]), S[id] + 0.1, AM]], { size: 330, y: 400 }); } else
    if (id === "s1") t < T.ver - 0.1 ? tit([["6 GOLPES", 0, AM], ["A MI CÓDIGO", 0, CR]]) : tit([["¿CUÁL", T.ver, CR], ["LO TUMBA?", T.tum - 0.15, AM]]);
    else if (id === "s2") t < T.sig - 0.3 ? tit([["LE BORRO", T.bor - 0.1, CR], ["LA BASE", T.bas, AM]]) : tit([["¡SIGUE", T.sig - 0.25, CR], ["EN PIE!", T.sig + 0.1, AM]]);
    else if (id === "s3") t < T.ni - 0.05 ? tit([["LE METO", T.met - 0.15, CR], ["OTRA", T.otr, AM]]) : tit([["¡NI SE", T.ni, CR], ["ENTERA!", T.ent, AM]]);
    else if (id === "s4") t < T.reb - 0.08 ? tit([["¿«HOLA»", T.hol, AM], ["ES UN CORREO?", T.cor - 0.2, CR]]) : tit([["¡REBOTA!", T.reb, AM]]);
    else if (id === "s5") { if (t < T.cho - 0.1) tit([["CAMBIO", T.cam, CR], ["UNA PALABRA", T.pal - 0.1, AM]]); else { tit([["CHOCAR", T.cho, CR], ["¡ES GRATIS!", T.gra - 0.2, AM]]); const n = CH.filter((a) => t >= a).length; if (n) placa(x, `choques ${n} · movimientos 5`, 1450, t, T.cho, 48); } }
    else if (id === "s6") t < T.die - 0.05 ? tit([["4 PODERES", T.cua, CR]]) : tit([["¡16", T.die, AM], ["CLASES!", T.cla, CR]]);
    else if (id === "s7") { t < T.nad - 0.3 ? tit([["6 IMPORTS", T.imp, CR], ["COLADOS", T.van - 0.15, RO]]) : tit([["NADIE", T.nad, CR], ["LOS VE", T.ve - 0.1, RO]]); placa(x, "✓ pruebas: todo bien", 1450, t, T.van - 0.2, 46, "#0e3b2b", "#6df2b0"); }
    else if (id === "s8") t < T.el - 0.05 ? tit([["¡ESE", T.ese, CR], ["LO TUMBA!", T.tu8, AM]]) : tit([["EL QUE NO", T.el, CR], ["HIZO RUIDO", T.rui - 0.15, AM]]);
    else { if (t < T.emp - 0.05) tit([["MINISERIE", T.min, AM], [t > T.arq ? "DE ARQUITECTURA" : "", T.arq, CR]], { y: 240, size: 190 }); else { tit([["EMPIEZA", T.emp, CR], ["POR EL 1", T.uno - 0.25, AM]], { y: 250, size: 210 }); placa(x, "@jrgil20", 1600, t, T.uno, 48); } }
  };
};
