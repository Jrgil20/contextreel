/* Ep. 5: robots de juguete en 3D. Las 16 combinaciones son las 16 clases del ejemplo probado. */
import * as THREE from "./three.module.min.js";
import util from "./util.js";
export default async (kit) => {
  const { W, H, clamp, mix, ramp, land, leave, hit, bounce, random, title } = kit;
  const { S, dice } = await util(kit);
  await kit.font("Tit", "t.woff2", "400"); await kit.font("Mon", "m.woff2", "700");
  const T = {
    pod: dice("s1 poderes"), dic: dice("s1 dieciseis"), cla: dice("s1 clases"), vue: dice("s2 vuela"), dis: dice("s2 dispara"), amb: dice("s2 vuela 2"), otra: dice("s2 otra"), rue: dice("s2 ruedas"), otra2: dice("s2 otra 2"),
    cada: dice("s3 cada"), pn: dice("s3 poder"), nue: dice("s3 nuevo"), pue: dice("s3 puede"), dup: dice("s3 duplicar"), fam: dice("s3 familia"),
    pie: dice("s4 piezas"), solo: dice("s4 solo"), cua: dice("s4 cuatro"), sal: dice("s4 salen"), d16: dice("s4 dieciseis"), her: dice("s5 herencia"), mala: dice("s5 mala"), cor: dice("s5 cortas"), cam: dice("s5 cambian"),
    sum: dice("s6 sumarle"), pod6: dice("s6 poder"), otro: dice("s6 otro"), padre: dice("s6 padre"), pon: dice("s6 ponle"), pz: dice("s6 pieza"),
  };
  const TI = "#2a1a4a", CR = "#fff7e6", COL = ["#ffb400", "#ff4f64", "#3a7bff", "#22b573"], FON = { s1: "#ffcf5c", s2: "#8fd6ff", s3: "#ffa9b8", s4: "#a9e8c4", s5: "#d5c2ff", s6: "#ffcf5c" };
  const gl = new THREE.WebGLRenderer({ canvas: Object.assign(document.createElement("canvas"), { width: W, height: H }), antialias: true, preserveDrawingBuffer: true }); gl.setSize(W, H, false); gl.setPixelRatio(1);
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, W / H, 0.1, 200);
  sc.add(new THREE.HemisphereLight("#ffffff", "#b58fd0", 1.9)); const sol = new THREE.DirectionalLight("#fff1d8", 2.6); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 5; sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.03; sc.add(sol, sol.target);
  const MAT = {}; const mat = (c) => (MAT[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0 }));
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.22, color: "#4a2050" })); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; sc.add(suelo);
  const GEO = {};
  const redondo = (w, h, d, r = 0.14) => { const k = [w, h, d, r].join(); if (GEO[k]) return GEO[k]; const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, 1.5 * Math.PI); s.absarc(a, -b, r, 1.5 * Math.PI, 2 * Math.PI); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, d - 0.12), bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(d - 0.12) / 2); return (GEO[k] = g); };
  const mk = (g, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
  const cil = (r, h, c, x, y, z, eje) => { const k = `c${r},${h}`; const m = mk((GEO[k] ||= new THREE.CylinderGeometry(r, r, h, 24)), c, x, y, z); if (eje === "x") m.rotation.z = Math.PI / 2; if (eje === "z") m.rotation.x = Math.PI / 2; return m; };
  const bol = (r, c, x, y, z) => mk((GEO["b" + r] ||= new THREE.SphereGeometry(r, 20, 14)), c, x, y, z);
  // piezas: 0 alas, 1 cañón, 2 ruedas, 3 escudo
  const pieza = (i) => {
    const g = new THREE.Group();
    if (i === 0) for (const d of [-1, 1]) { const a = new THREE.Group(); for (let k = 0; k < 3; k++) { const p = mk(redondo(0.95 - k * 0.2, 0.2, 0.14, 0.09), COL[0], d * (0.45 - k * 0.1), 0.18 - k * 0.2, 0); p.rotation.z = d * (0.35 - k * 0.15); a.add(p); } a.position.set(d * 0.55, 0.35, -0.38); g.add(a); }
    if (i === 1) { g.add(cil(0.24, 0.34, COL[1], 0.74, 0.1, 0.05, "x"), cil(0.17, 0.8, COL[1], 0.86, 0.1, 0.45, "z"), cil(0.22, 0.14, TI, 0.86, 0.1, 0.86, "z")); }
    if (i === 2) for (const d of [-1, 1]) for (const e of [-1, 1]) { const r = new THREE.Group(); r.add(cil(0.27, 0.2, COL[2], 0, 0, 0, "x"), cil(0.11, 0.23, CR, 0, 0, 0, "x")); for (let k = 0; k < 3; k++) { const q = mk(redondo(0.04, 0.4, 0.06, 0.015), CR, d * 0.1, 0, 0); q.rotation.x = k * 1.05; r.add(q); } r.position.set(d * 0.5, -0.62, e * 0.32); g.add(r); }
    if (i === 3) { const e = mk(redondo(0.72, 0.95, 0.14, 0.3), COL[3], -0.72, 0.02, 0.5); e.rotation.y = -0.25; const s = mk(redondo(0.2, 0.5, 0.06, 0.05), CR, -0.75, 0.02, 0.6); s.rotation.y = -0.25; const q = mk(redondo(0.46, 0.18, 0.06, 0.05), CR, -0.75, 0.06, 0.6); q.rotation.y = -0.25; g.add(e, s, q); }
    return g;
  };
  const robot = (mask = 0, c = "#f4efe6") => {
    const g = new THREE.Group(), cu = new THREE.Group(); g.add(cu); cu.position.y = 0.95;
    cu.add(mk(redondo(1.0, 0.95, 0.75, 0.2), c), mk(redondo(0.5, 0.3, 0.06, 0.08), "#d6cbe8", 0, -0.02, 0.38)); const ca = new THREE.Group(); ca.position.y = 0.82; ca.add(mk(redondo(0.86, 0.62, 0.66, 0.2), c), mk(redondo(0.64, 0.34, 0.06, 0.13), TI, 0, 0, 0.33), cil(0.035, 0.26, TI, 0, 0.43, 0), bol(0.09, "#ff4f64", 0, 0.6, 0)); for (const d of [-1, 1]) ca.add(bol(0.07, "#7df3ff", d * 0.16, 0.01, 0.37)); cu.add(ca);
    const pa = new THREE.Group(); for (const d of [-1, 1]) pa.add(mk(redondo(0.24, 0.42, 0.3, 0.08), TI, d * 0.26, -0.68, 0)); cu.add(pa);
    const P = [0, 1, 2, 3].map(pieza); P.forEach((p) => cu.add(p)); g.userData = { cu, ca, pa, P };
    g.pon = (m) => { P.forEach((p, i) => { p.visible = !!((m >> i) & 1); p.scale.setScalar(1); p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); }); pa.visible = !((m >> 2) & 1); }; g.pon(mask); return g;
  };
  const anima = (r, t, k = 0) => { const { cu, ca, P } = r.userData; P[0].children.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * Math.sin(t * 15 + k) * 0.35; }); P[2].children.forEach((a) => { a.rotation.x = t * 8; }); ca.rotation.y = Math.sin(t * 2.2 + k) * 0.3; ca.rotation.z = Math.sin(t * 3 + k) * 0.05; cu.scale.y = 1 + Math.sin(t * 9 + k) * 0.018; };
  const todos = [...Array(16)].map((_, m) => robot(m)); todos.forEach((r) => sc.add(r));
  const uno = robot(0); sc.add(uno);
  const padre = robot(0, "#c9b8ea"); padre.scale.setScalar(1.1); sc.add(padre);
  const sueltas = [0, 1, 2, 3].map((i) => { const p = pieza(i); sc.add(p); return p; });
  const bala = bol(0.17, TI, 0, 0, 0); sc.add(bala);
  // familia corta real: ArrowSegment con Head y Segment
  const bloque = (c, punta) => { const g = new THREE.Group(); g.add(mk(redondo(1.5, 0.8, 0.8, 0.18), c, 0, 0, 0)); for (const d of [-1, 1]) g.add(bol(0.1, TI, d * 0.2, 0.08, 0.42)); if (punta) { const k = mk(new THREE.ConeGeometry(0.62, 0.7, 4), c, 1.05, 0, 0); k.rotation.z = -Math.PI / 2; k.rotation.x = Math.PI / 4; g.add(k); } sc.add(g); return g; };
  const fa = [bloque("#8a5cf0"), bloque("#ff4f64", true), bloque("#3a7bff")];
  const lazos = [0, 1].map(() => { const m = cil(0.07, 1, TI, 0, 0, 0); sc.add(m); return m; });
  const une = (m, a, b) => { const v = new THREE.Vector3().subVectors(b, a); m.position.copy(a).addScaledVector(v, 0.5); m.scale.set(1, Math.max(0.01, v.length()), 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); };
  const NOM = (m) => "Robot" + ["Vuela", "Dispara", "Rueda", "Escuda"].filter((_, i) => (m >> i) & 1).join("");
  const reja = (m) => [((m & 1) + ((m >> 2) & 1) * 2 - 1.5) * 2.15, 0, (((m >> 1) & 1) + ((m >> 3) & 1) * 2 - 1.5) * 2.6];
  const GOL = [T.cla, T.dis, T.otra, T.otra2, T.nue, T.pue, T.dup, T.solo, T.padre, T.pz];
  let rot = []; // rótulos 2D sobre objetos 3D
  const pone = (t) => {
    rot = []; for (const o of [...todos, uno, padre, ...sueltas, bala, ...fa, ...lazos]) o.visible = false; todos.forEach((r, m) => { r.pon(m); r.scale.setScalar(1); r.rotation.set(0, 0, 0); r.position.set(0, 0, 0); }); uno.pon(0); uno.rotation.set(0, 0, 0); uno.position.set(0, 0, 0); uno.scale.setScalar(1);
    let ojo = [0, 3, 10], mira = [0, 1.9, 0];
    if (t < S.s2) {
      const u = land(t, T.dic - 0.1, 0.7);
      todos.forEach((r, m) => { const c = m === 15; const [a, , b] = reja(m), p = c ? 1 : bounce(t, T.dic + 0.02 * ((m * 7) % 15) + 0.03, 0.35); if (t < T.dic && !c) return; r.visible = true; r.position.set(mix(0, a, u), c ? Math.abs(Math.sin(t * 6)) * 0.35 * (1 - u) : 0, mix(0, b, u)); r.scale.setScalar(clamp(p, 0.01, 1.3)); r.rotation.y = c ? mix(Math.sin(t * 2.5) * 0.5, 0, u) : 0; anima(r, t, m); });
      ojo = [mix(1.2, 0, u), mix(2.6, 14, u), mix(8.8, 21, u)]; mira = [0, mix(2.1, 2.6, u), 0]; const s = (t - T.dic) * 0.12 * u; ojo[0] += s * 6;
    } else if (t < S.s3) {
      const L = [[1, S.s2 - 0.1], [2, dice("s2 otro") - 0.1], [3, dice("s2 el") - 0.1], [7, dice("s2 con") - 0.1]]; let x = 0; L.forEach(([m, a], i) => { if (i) x = mix(x, i * 4.2, land(t, a, 0.45)); });
      L.forEach(([m, a], i) => { if (t < a - 0.05) return; const r = todos[m]; r.visible = true; const p = bounce(t, a, 0.35), vu = m & 1 ? 0.55 + Math.sin(t * 5 + i) * 0.28 : 0; r.position.set(i * 4.2, vu, 0); r.scale.setScalar(clamp(p, 0.01, 1.3)); r.rotation.y = Math.sin(t * 2 + i) * 0.35 - 0.1; r.rotation.z = m & 1 ? Math.sin(t * 4) * 0.08 : 0; anima(r, t, i); });
      const ti = t > T.rue ? [T.otra2, 3, 7] : t > T.amb ? [dice("s2 dispara 2"), 2, 3] : [T.dis, 1, 2], v = t - ti[0]; if (v > 0 && v < 0.5) { const r = todos[ti[2]]; r.updateMatrixWorld(true); const q = new THREE.Vector3(0.86, 1.05, 1); q.applyMatrix4(r.matrixWorld); bala.visible = true; bala.position.set(q.x + v * 1.5, q.y + v * 1.2, q.z + v * 15); r.userData.cu.position.z = -0.25 * hit(v, 0, 0.25); } else todos.forEach((r) => { r.userData.cu.position.z = 0; });
      ojo = [x + 1.3, 2.7, 9.8]; mira = [x, 2.0, 0];
      const k = L.filter(([, a]) => t > a).length - 1; rot.push([NOM(L[k][0]), 1610, L[k][1] + 0.1]);
    } else if (t < S.s4) {
      // cada poder copia a toda la familia: 1, 2, 4, 8, 16
      const E = [T.cada, T.nue, T.pue, T.dup];
      todos.forEach((r, m) => { let n = -1; for (let b = 0; b < 4; b++) if ((m >> b) & 1) n = b; const a = n < 0 ? S.s3 - 1 : E[n]; if (t < a) return; const u = land(t, a, 0.45), de = reja(n < 0 ? m : m & ~(1 << n)), [px, , pz] = reja(m); r.visible = true; r.position.set(mix(de[0], px, u), Math.sin(Math.PI * clamp(u)) * 1.6 * (n >= 0) + Math.abs(Math.sin(t * 6 + m)) * 0.16, mix(de[2], pz, u)); r.rotation.y = (1 - u) * 3; anima(r, t, m); });
      const z = [0, 1, 2, 3].reduce((s, i) => s + land(t, E[i], 0.5), 0) / 4; const g = 0.25 * Math.sin((t - S.s3) * 0.7); ojo = [Math.sin(g) * 20 - 1.6 * (1 - z), mix(8, 15.5, z), mix(12, 24, z)]; mira = [-3.1 * (1 - z), mix(2, 2.6, z), -3 * (1 - z)];
    } else if (t < S.s5) {
      const jun = clamp((t - S.s4) / (T.pie - S.s4 + 0.1)) ** 3;
      if (jun < 1) todos.forEach((r, m) => { const [a, , b] = reja(m); r.visible = true; r.position.set(a * (1 - jun), jun * 1.0, b * (1 - jun)); r.rotation.y = jun * 6; r.scale.setScalar(mix(1, 0.25, jun)); anima(r, t, m); });
      else {
        uno.visible = true; uno.scale.setScalar(1.25 * clamp(bounce(t, T.pie + 0.1, 0.35), 0.01, 1.3)); uno.rotation.y = Math.sin(t * 2) * 0.4; anima(uno, t);
        const C0 = T.sal - 0.05, k = Math.floor((t - C0) / 0.085), m = t < C0 ? 0 : Math.min(15, k); uno.pon(m); if (m === 15) uno.userData.P[2].children.forEach((a) => { a.rotation.x = t * 8; }); uno.position.y = m === 15 ? Math.abs(Math.sin((t - T.d16) * 7)) * 0.35 : 0;
        sueltas.forEach((p, i) => { if ((m >> i) & 1) return; const a = t > T.cua - 0.1 ? bounce(t, T.cua + i * 0.09, 0.3) : 0.72 * land(t, T.pie + 0.15, 0.3), g = i * 1.571 + t * 1.3 + 0.5; p.visible = true; p.scale.setScalar(Math.max(0.01, a) * 1.05); p.position.set(Math.cos(g) * 1.75, 1.45 + Math.sin(g) * 1.25, 0.9); p.rotation.set(0.2, Math.sin(t * 2 + i), 0); });
      }
      ojo = [0, mix(15.5, 2.9, jun), mix(24, 14, jun)]; mira = [0, mix(2.6, 2.5, jun), 0];
    } else if (t < S.s6) {
      const e = land(t, S.s5, 0.4), hi = T.cor - 0.9, sub = Math.sin(t * 2.4) * 0.07; fa[0].visible = true; fa[0].position.set(0, 3.2 + sub + (1 - e) * 5, 0); fa[0].rotation.y = Math.sin(t * 1.8) * 0.35; fa[0].scale.setScalar(1.15);
      for (const i of [1, 2]) { const u = bounce(t, hi + (i - 1) * 0.25, 0.4); if (t < hi + (i - 1) * 0.25) continue; fa[i].visible = lazos[i - 1].visible = true; fa[i].position.set((i === 1 ? -1.15 : 1.2) * u, mix(3.2, 1.1, u) + Math.sin(t * 3 + i) * 0.08, 0.2); fa[i].rotation.y = Math.sin(t * 2 + i) * 0.3; fa[i].scale.setScalar(0.82); une(lazos[i - 1], new THREE.Vector3(0, 2.9 + sub, -0.1), new THREE.Vector3(fa[i].position.x, fa[i].position.y + 0.25, -0.1)); }
      ojo = [Math.sin(t * 0.8) * 1.4, 3.3, 13.2]; mira = [0, 3.45, 0]; rot.push(["ArrowSegment", 0, T.her, fa[0], 0.95]); if (t > hi + 0.3) rot.push(["Head", 0, hi + 0.3, fa[1], -0.85]); if (t > hi + 0.55) rot.push(["Segment", 0, hi + 0.55, fa[2], -0.85]);
    } else {
      uno.visible = true; anima(uno, t); const cae = T.otro - 0.1, fu = t - (T.pon - 0.15), aplasta = t > T.padre - 0.1 && fu < 0 ? 0.3 : 0, pz = clamp((t - T.pon) / (T.pz - T.pon)), v = Math.max(0, t - T.pz);
      uno.scale.set(1.25 * (1 + aplasta * 0.4), 1.25 * (1 - aplasta + 0.05 * Math.sin(t * 30) * (aplasta ? 1 : 0)), 1.25); uno.rotation.y = Math.sin(t * 2) * 0.35;
      if (t > cae && fu < 0.7) { padre.visible = true; anima(padre, t); const a = clamp((t - cae) / (T.padre - cae)); padre.position.set(Math.max(0, fu) * 9, mix(7, 1.95, a * a) + (fu > 0 ? fu * 7 - fu * fu * 8 : Math.sin(t * 20) * 0.03), 0); padre.rotation.z = -Math.max(0, fu) * 4; }
      if (t > T.pon - 0.1 && t < T.pz) { const p = sueltas[0]; p.visible = true; p.scale.setScalar(1.25); p.position.set(mix(-4, 0, pz ** 1.5), mix(4, 1.19, pz ** 1.5), mix(2, 0, pz)); p.rotation.y = (1 - pz) * 4; } else if (t < T.pon) for (const i of [0]) { const p = sueltas[i], b = bounce(t, T.sum, 0.35); if (t > T.sum && t < T.otro) { p.visible = true; p.scale.setScalar(Math.max(0.01, b)); p.position.set(-1.75, 2.9 + Math.sin(t * 4) * 0.15, 0.4); p.rotation.y = Math.sin(t * 3) * 0.6; } }
      if (v > 0) { uno.pon(1); uno.position.y = 0.6 * (1 - Math.exp(-3 * v)) + Math.sin(v * 6) * 0.18; uno.rotation.z = Math.sin(v * 5) * 0.12; }
      ojo = [0.8, 3.3, 13]; mira = [0, 3.15, 0];
    }
    const q = GOL.reduce((a, b) => a + hit(t, b, 0.25), 0); ojo[0] += Math.sin(t * 90) * q * 0.12; ojo[1] += Math.cos(t * 80) * q * 0.12;
    cam.position.set(...ojo); cam.lookAt(...mira); sol.position.set(mira[0] + 6, 14, 9); sol.target.position.set(mira[0], 0, 0); const r = t < S.s2 || (t > S.s3 && t < S.s5) ? 9 : 6; Object.assign(sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 40 }); sol.shadow.camera.updateProjectionMatrix();
  };
  const placa = (x, s, y, t, a, px = 54, cx = W / 2) => { const p = land(t, a, 0.2); if (t < a) return; x.save(); x.translate(cx, y); x.scale(mix(0.6, 1, p), mix(0.6, 1, p)); x.font = `700 ${px}px "Mon"`; const w = x.measureText(s).width; const k = Math.min(1, 900 / w); x.scale(k, k); x.fillStyle = TI; x.beginPath(); x.roundRect(-w / 2 - 32, -px * 0.9, w + 64, px * 1.8, 26); x.fill(); x.fillStyle = CR; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(s, 0, 3); x.restore(); };
  return (x, t) => {
    pone(t); const id = ["s6", "s5", "s4", "s3", "s2", "s1"].find((s) => t >= S[s] - 1e-6) || "s1", f = FON[id];
    x.fillStyle = f; x.fillRect(0, 0, W, H); x.save(); x.translate(W / 2, H * 0.56); x.rotate(t * 0.12); x.fillStyle = "rgba(255,255,255,.2)"; for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 1500, i * 0.6283, i * 0.6283 + 0.314); x.fill(); } x.restore();
    gl.setClearColor(0, 0); gl.render(sc, cam); x.drawImage(gl.domElement, 0, 0, W, H);
    rot.forEach(([s, y, a, o, dy]) => { if (!o) return placa(x, s, y, t, a); const v = o.position.clone(); v.y += dy; v.project(cam); placa(x, s, (0.5 - v.y / 2) * H, t, a, 46, (v.x / 2 + 0.5) * W); });
    const tit = (ls, o = {}) => title(x, t, ls.map(([text, at, color]) => ({ text, at: at > 0 ? at - 0.05 : 0, color })), { y: 250, size: 215, font: "Tit", weight: 400, gap: 0.95, halo: CR, ...o });
    const R = "#e0243f", B = "#2456d6";
    if (id === "s1") t < T.dic - 0.05 ? tit([["4 PODERES", 0, TI], ["1 ROBOT", 0, R]]) : tit([["¡16", T.dic, R], ["CLASES!", T.cla, TI]], { size: 240 });
    else if (id === "s2") t < T.dis - 0.1 ? tit([["UNO VUELA", T.vue - 0.2, TI]]) : t < T.amb - 0.1 ? tit([["OTRO", dice("s2 otro"), TI], ["DISPARA", T.dis, R]]) : t < T.otra - 0.05 ? tit([["¿Y LOS DOS?", T.amb, TI]]) : t < T.rue - 0.1 ? tit([["OTRA", T.otra, TI], ["CLASE", T.otra + 0.2, R]]) : tit([["¿CON RUEDAS?", T.rue, TI], ["OTRA MÁS", T.otra2, R]]);
    else if (id === "s3") { const n = [T.cada, T.nue, T.pue, T.dup].filter((a) => t > a).length; tit([[String(2 ** n), -1, R]], { size: 340, y: 240 }); if (t > T.fam) tit([["CLASES", T.fam, TI]], { size: 130, y: 530 }); else if (n) tit([["×2", [0, T.cada, T.nue, T.pue, T.dup][n] + 0.05, TI]], { size: 130, y: 530 }); }
    else if (id === "s4") { if (t < T.solo - 0.05) tit([["MEJOR,", S.s4 + 0.1, TI], ["PIEZAS", T.pie, B]]); else if (t < T.sal - 0.05) tit([["1 ROBOT", T.solo, TI], ["4 PIEZAS", T.cua, B]]); else { const n = Math.min(16, 1 + Math.floor((t - T.sal + 0.05) / 0.085)); tit([["LAS MISMAS", T.sal, TI], [String(n), -1, B]], { size: 190 }); } }
    else if (id === "s5") t < T.cor - 0.95 ? tit([["HEREDAR", T.her, TI], ["NO ES MALO", T.mala - 0.3, B]]) : tit([["FAMILIA", T.cor - 0.9, TI], [t > T.cam - 0.5 ? "ESTABLE" : "CORTA", t > T.cam - 0.5 ? T.cam - 0.45 : T.cor, B]]);
    else { t < T.otro - 0.1 ? tit([["¿UN PODER", T.sum, TI], ["MÁS?", T.pod6, R]]) : t < T.pon - 0.05 ? tit([["NO OTRO", T.otro, TI], ["PADRE", T.padre, R]]) : tit([["PONLE", T.pon, TI], ["UNA PIEZA", T.pz, B]]); placa(x, "@jrgil20", 1640, t, T.pz, 46); }
  };
};
