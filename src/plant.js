import * as THREE from 'three';
import { tube, V3, smooth, clamp, label } from './util.js';
import { mats, addLeaf, apexCluster, bud, cutCap, rootSystem, terracottaPot } from './plantkit.js';
import { makeStage, shadowAll } from './stage.js';

const H = 0.95, TCUT = 0.78;
const NODES = [0.17, 0.32, 0.46, 0.59, 0.71, 0.84];
const XS = [-0.78, 0, 0.78];
const KIND = ['intact', 'cut', 'agar'];
export const PLANT_NAMES = ['Cây 1: Để nguyên ngọn', 'Cây 2: Cắt ngọn', 'Cây 3: Cắt ngọn, đặt khối thạch'];
const AUX = '#ff8a1f', CYT = '#2f86ff';

function stemCurve(seed) {
  const s = seed * 0.7;
  return new THREE.CatmullRomCurve3([0, 0.2, 0.45, 0.7, 1].map((f, i) => new V3(Math.sin(i * 1.7 + s) * 0.012 * f, f * H, Math.cos(i * 2.1 + s) * 0.01 * f)));
}
function subCurve(c, t1) {
  const pts = []; for (let i = 0; i <= 8; i++) pts.push(c.getPointAt(t1 * i / 8));
  return new THREE.CatmullRomCurve3(pts);
}
const rStem = t => 0.018 - 0.01 * t;

function lateralShoot(seed) {
  const M = mats(); const g = new THREE.Group();
  const c = new THREE.CatmullRomCurve3([new V3(0, 0, 0), new V3(0.07, 0.05, 0.004), new V3(0.14, 0.15, -0.006), new V3(0.18, 0.29, 0)]);
  g.add(new THREE.Mesh(tube(c, 0.0115, 0.006, 14, 8, new THREE.Color('#6f9f3f'), new THREE.Color('#98cc5a')), M.stem));
  [0.3, 0.58, 0.84].forEach((t, i) => addLeaf(g, c.getPointAt(t), (i % 2 ? 1 : -1) * 1.5 + seed, 0.19 - i * 0.03, 0.3, i === 2, 0.24));
  const ap = apexCluster(0.045); ap.position.copy(c.getPointAt(1)); ap.rotation.z = -0.4; g.add(ap);
  shadowAll(g);
  return g;
}

class Plant {
  constructor(kind, x, seed) {
    this.kind = kind; this.x = x;
    const M = mats();
    this.group = new THREE.Group(); this.group.position.x = x;
    this.pot = terracottaPot(1); this.group.add(this.pot);
    const soilY = this.pot.userData.soilY;
    const p = this.plant = new THREE.Group(); p.position.y = soilY; this.group.add(p);
    this.roots = rootSystem(seed * 5 + 2, 8, 0.2, 0.14); p.add(this.roots);
    const full = stemCurve(seed);
    const tTop = kind === 'intact' ? 1 : TCUT;
    this.curve = kind === 'intact' ? full : subCurve(full, TCUT);
    this.tTop = tTop;
    const cs = new THREE.Color('#5b6b30'), ce = new THREE.Color('#86bf4f');
    const stemMesh = new THREE.Mesh(tube(this.curve, t => rStem(t * tTop), 0, 28, 10, cs, ce.clone().lerp(cs, 1 - tTop)), M.stem);
    p.add(stemMesh); this.stemMesh = stemMesh; this.full = full; this.cs = cs; this.ce = ce; this.extS = 0;
    // cotyledon scars & lowest bare part look: nodes
    this.buds = [];
    NODES.forEach((tn, i) => {
      if (tn > tTop - 0.02) return;
      const P = full.getPointAt(tn), az = i * 2.4 + seed;
      const size = 0.25 - i * 0.015;
      addLeaf(p, P, az, size, 0.25 + i * 0.05, false, 0.28);
      const dir = new V3(Math.cos(az), 0, -Math.sin(az));
      const bg = new THREE.Group(); bg.position.copy(P).addScaledVector(dir, rStem(tn) * 0.9); bg.position.y += 0.012; bg.rotation.y = az; p.add(bg);
      const b = bud(0.011); b.rotation.z = -0.55; bg.add(b);
      const sh = lateralShoot(i); sh.scale.setScalar(0.001); sh.visible = false; bg.add(sh);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.0, depthWrite: false }));
      halo.position.set(0.006, 0.016, 0); bg.add(halo);
      this.buds.push({ g: bg, bud: b, shoot: sh, halo, t: tn, i, pos: bg.position });
    });
    const topP = this.curve.getPointAt(1);
    this.topP = topP.clone();
    if (kind === 'intact') {
      this.ext = true;
      this.extLeaves = [
        { piv: addLeaf(p, topP.clone(), 3.4, 0.2, 0.35, false, 0.26), h: 0.08, size: 1 },
        { piv: addLeaf(p, topP.clone(), 5.8, 0.15, 0.55, true, 0.22), h: 0.17, size: 1 },
      ];
      this.extLeaves.forEach(l => { l.piv.scale.setScalar(0.001); l.piv.visible = false; });
      this.apex = apexCluster(0.06); this.apex.position.copy(topP); p.add(this.apex);
    } else {
      const cap = cutCap(rStem(TCUT)); cap.position.copy(topP); p.add(cap);
      if (kind === 'agar') {
        const ag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.06), M.agar); ag.position.copy(topP); ag.position.y += 0.018; p.add(ag);
        const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0035, 6, 5), new THREE.MeshBasicMaterial({ color: AUX }), 18);
        const m = new THREE.Matrix4();
        for (let k = 0; k < 18; k++) { m.makeTranslation(topP.x + (Math.random() - 0.5) * 0.045, topP.y + 0.006 + Math.random() * 0.024, topP.z + (Math.random() - 0.5) * 0.045); dots.setMatrixAt(k, m); }
        ag.renderOrder = 2; p.add(dots); this.agarDots = dots;
      }
    }
    shadowAll(p); this.roots.traverse(o => { o.castShadow = false; });
    // particles
    const sg = new THREE.SphereGeometry(0.011, 10, 8);
    this.auxP = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: AUX, toneMapped: false }), 34);
    this.cytP = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: CYT, toneMapped: false }), 34);
    this.auxP.frustumCulled = this.cytP.frustumCulled = false;
    p.add(this.auxP, this.cytP);
    this.hasAux = kind !== 'cut';
    this.target = this.buds.map(b => {
      if (kind !== 'cut') return 0.03;
      const rank = this.buds.length - 1 - b.i; return rank === 0 ? 1 : rank === 1 ? 0.85 : rank === 2 ? 0.35 : 0.08;
    });
    this.g = 0;
  }
  auxLevel() { return this.kind === 'cut' ? 0.08 : 0.88; }
  cytLevel() { return 0.62; }
  update(t, time, o) {
    const gr = smooth(0.12, 1, t);
    this.buds.forEach((b, k) => {
      const g = this.target[k] * gr;
      b.shoot.visible = g > 0.02; b.shoot.scale.setScalar(Math.max(0.001, g));
      b.bud.scale.setScalar(1 + g * 0.6); b.bud.visible = g < 0.3;
      const top3 = k >= this.buds.length - 3;
      const on = o.aux && this.hasAux && top3;
      b.halo.material.opacity = on ? 0.18 + 0.12 * Math.sin(time * 4 + k) : 0;
      b.halo.visible = on;
    });
    if (this.ext) {
      const s = smooth(0, 1, t), EXT = 0.22;
      if (Math.abs(s - this.extS) > 0.004 || (s === 0 && this.extS !== 0)) {
        this.extS = s;
        const pts = []; for (let i = 0; i <= 6; i++) pts.push(this.full.getPointAt(i / 6));
        if (s > 0.01) { const tp = pts[6]; pts.push(new V3(tp.x + 0.003 * s, tp.y + EXT * s * 0.5, tp.z + 0.002 * s), new V3(tp.x - 0.001 * s, tp.y + EXT * s, tp.z)); }
        const cv = new THREE.CatmullRomCurve3(pts); this.curve = cv;
        const Ht = H + EXT * s, k = Ht / H;
        this.stemMesh.geometry.dispose();
        this.stemMesh.geometry = tube(cv, t => Math.max(0.0058, 0.018 - 0.01 * t * k), 0, 32, 10, this.cs, this.ce.clone().lerp(new THREE.Color('#9fd463'), s * 0.5));
        this.tTop = k;
      }
      const top = this.curve.getPointAt(1);
      this.apex.position.copy(top);
      this.extLeaves.forEach(l => {
        const y = this.topP.y + l.h;
        const gs = clamp((top.y - y) / 0.05);
        l.piv.visible = gs > 0.02; l.piv.scale.setScalar(Math.max(0.001, gs));
        l.piv.position.set(this.topP.x, Math.min(y, top.y), this.topP.z);
      });
    }
    // pot transparency
    const see = o.see;
    const M = mats();
    this.roots.visible = see;
    // particles
    const m = new THREE.Matrix4(); const P = new V3();
    const showA = o.aux && this.hasAux; this.auxP.visible = showA;
    if (showA) {
      const top = this.kind === 'agar' ? this.topP.y + 0.03 : this.apex.position.y;
      for (let i = 0; i < 34; i++) {
        const ph = (time * 0.22 + i / 34) % 1;
        let y;
        if (ph < 0.12 && this.kind === 'agar') { y = top - ph / 0.12 * 0.028; P.copy(this.topP); P.y = y; }
        else { const u = this.kind === 'agar' ? (ph - 0.12) / 0.88 : ph; this.curve.getPointAt(1 - u, P); }
        const a = i * 2.39; P.x += Math.cos(a) * 0.004; P.z += Math.sin(a) * 0.004;
        m.makeTranslation(P.x, P.y, P.z); this.auxP.setMatrixAt(i, m);
      }
      this.auxP.instanceMatrix.needsUpdate = true;
    }
    const showC = o.cyt; this.cytP.visible = showC;
    if (showC) {
      const cv = this.roots.userData.curves; const nb = this.buds.length;
      for (let i = 0; i < 34; i++) {
        const ph = (time * 0.2 + i / 34) % 1;
        if (ph < 0.4) { cv[i % cv.length].getPointAt(1 - ph / 0.4, P); }
        else {
          const b = this.buds[nb - 1 - (i % Math.min(3, nb))];
          const u = (ph - 0.4) / 0.6;
          if (u < 0.85) this.curve.getPointAt(u / 0.85 * (b.t / this.tTop), P);
          else { this.curve.getPointAt(b.t / this.tTop, P); P.lerp(b.pos, (u - 0.85) / 0.15); }
        }
        const a = i * 2.1; P.x += Math.cos(a) * 0.004; P.z += Math.sin(a) * 0.004;
        m.makeTranslation(P.x, P.y, P.z); this.cytP.setMatrixAt(i, m);
      }
      this.cytP.instanceMatrix.needsUpdate = true;
    }
  }
}

export function createPlantMode(env) {
  const scene = makeStage(env);
  const plants = KIND.map((k, i) => new Plant(k, XS[i], i + 1));
  plants.forEach(p => scene.add(p.group));
  const labels = plants.map((p, i) => { const s = label(PLANT_NAMES[i].replace(': ', '\n'), { size: 40, h: 0.07 }); s.position.set(p.x, 1.55, 0); scene.add(s); return s; });
  const st = { t: 0, playing: false, sel: 'all', aux: false, cyt: false, names: false, see: false };
  const views = {
    all: { pos: new V3(0, 1.35, 3.1), target: new V3(0, 0.72, 0) },
    0: { pos: new V3(XS[0] + 0.55, 1.15, 2.35), target: new V3(XS[0], 0.9, 0) },
    1: { pos: new V3(XS[1] + 0.55, 1.15, 2.35), target: new V3(XS[1], 0.9, 0) },
    2: { pos: new V3(XS[2] + 0.55, 1.15, 2.35), target: new V3(XS[2], 0.9, 0) },
  };
  function setSee(v) {
    const M = mats(); st.see = v;
    M.pot.opacity = v ? 0.22 : 1; M.potIn.opacity = v ? 0.12 : 1; M.pot.depthWrite = M.potIn.depthWrite = !v;
  }
  return {
    scene, st, plants, views,
    view() { return views[st.sel]; },
    play() { if (st.t >= 1) st.t = 0; st.playing = true; },
    reset() { st.t = 0; st.playing = false; },
    setSee,
    update(dt, time) {
      if (st.playing) { st.t = Math.min(1, st.t + dt / 7); if (st.t >= 1) st.playing = false; }
      plants.forEach(p => p.update(st.t, time, st));
    },
  };
}

// ---------- side schematic ----------
export function drawSchematic(cv, mode, time) {
  const st = mode.st; const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.clientWidth, Hh = cv.clientHeight; if (!W) return;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
  const idx = st.sel === 'all' ? [0, 1, 2] : [+st.sel];
  const cw = W / idx.length;
  const auxName = st.names ? 'Auxin' : 'Chất từ ngọn', cytName = st.names ? 'Cytokinin' : 'Chất từ rễ';
  const gr = smooth(0.12, 1, st.t);
  idx.forEach((pi, col) => {
    const p = mode.plants[pi]; const cx = cw * col + cw / 2; const sc = Math.min(1, cw / 170);
    const ground = Hh * 0.74, top = p.kind === 'intact' ? Hh * 0.18 : Hh * 0.27;
    // title
    g.fillStyle = '#14231a'; g.font = `700 ${13 * sc + 2}px system-ui, sans-serif`; g.textAlign = 'center';
    g.fillText(`Cây ${pi + 1}`, cx, 16);
    // soil & roots
    g.fillStyle = '#e9dccb'; g.fillRect(cw * col + 6, ground, cw - 12, Hh - ground - 4);
    g.strokeStyle = '#b39b74'; g.lineWidth = 2;
    for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(cx, ground); g.quadraticCurveTo(cx + k * 9 * sc, ground + 20, cx + k * 16 * sc, Hh - 10); g.stroke(); }
    // stem
    g.fillStyle = '#7fb24e'; g.strokeStyle = '#4f7d2c'; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(cx - 7 * sc, top, 14 * sc, ground - top, 6 * sc); g.fill(); g.stroke();
    // apex / cut / agar
    if (p.kind === 'intact') {
      g.fillStyle = '#5fae3b';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 9 * sc, top - 6 * sc, 12 * sc, 5 * sc, s * -0.6, 0, 7); g.fill(); }
      g.beginPath(); g.moveTo(cx - 5 * sc, top); g.lineTo(cx, top - 18 * sc); g.lineTo(cx + 5 * sc, top); g.fill();
      g.fillStyle = '#4d5e52'; g.font = `${11 * sc + 1}px system-ui`; g.fillText('Đỉnh ngọn', cx, top - 24 * sc);
    } else {
      g.strokeStyle = '#c0392b'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(cx - 16 * sc, top); g.lineTo(cx + 16 * sc, top); g.stroke(); g.setLineDash([]);
      if (p.kind === 'agar') {
        g.fillStyle = 'rgba(243,200,106,0.9)'; g.strokeStyle = '#b8892e'; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(cx - 18 * sc, top - 22 * sc, 36 * sc, 20 * sc, 3); g.fill(); g.stroke();
        g.fillStyle = AUX; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(cx - 12 * sc + (k % 4) * 8 * sc, top - 16 * sc + Math.floor(k / 4) * 8 * sc, 2.2 * sc, 0, 7); g.fill(); }
        g.fillStyle = '#4d5e52'; g.font = `${11 * sc + 1}px system-ui`; g.fillText('Khối thạch', cx, top - 28 * sc);
      } else { g.fillStyle = '#4d5e52'; g.font = `${11 * sc + 1}px system-ui`; g.fillText('Vết cắt', cx, top - 8 * sc); }
    }
    // buds
    const by = [0.36, 0.5, 0.63].map(f => top + (ground - top) * f);
    const level = p.kind === 'cut' ? [1, 0.85, 0.35] : [0.03, 0.03, 0.03];
    by.forEach((y, k) => {
      const s = k % 2 ? 1 : -1, bx = cx + s * 15 * sc, gg = level[k] * gr;
      g.strokeStyle = '#4f7d2c'; g.lineWidth = 3 * sc;
      if (gg > 0.05) {
        const L = 46 * gg * sc; g.beginPath(); g.moveTo(cx + s * 7 * sc, y); g.quadraticCurveTo(bx + s * L * 0.5, y - L * 0.1, bx + s * L * 0.8, y - L); g.stroke();
        g.fillStyle = '#5fae3b'; g.beginPath(); g.ellipse(bx + s * L * 0.55, y - L * 0.55, 9 * sc * gg + 2, 4 * sc * gg + 1, s * -0.7, 0, 7); g.fill();
      }
      g.fillStyle = '#a3d065'; g.strokeStyle = '#4f7d2c'; g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(bx, y - 3 * sc, 5 * sc, 7.5 * sc, s * -0.5, 0, 7); g.fill(); g.stroke();
      // inhibition / stimulation marks
      if (st.aux && p.hasAux) {
        g.strokeStyle = '#e0352b'; g.lineWidth = 2.2 * sc;
        const x0 = cx + s * 4 * sc, x1 = bx - s * 7 * sc;
        g.beginPath(); g.moveTo(x0, y + 6 * sc); g.lineTo(x1, y + 6 * sc); g.stroke();
        g.beginPath(); g.moveTo(x1, y + 1 * sc); g.lineTo(x1, y + 11 * sc); g.stroke();
        if (k === 0) { g.fillStyle = '#e0352b'; g.font = `700 ${10 * sc + 1}px system-ui`; g.fillText('ức chế', bx + s * 24 * sc, y + 10 * sc); }
      }
      if (st.cyt) {
        g.strokeStyle = CYT; g.fillStyle = CYT; g.lineWidth = 2 * sc;
        const x0 = cx + s * 4 * sc, x1 = bx - s * 2 * sc, yy = y - 9 * sc;
        g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke();
        g.beginPath(); g.moveTo(x1 + s * 4 * sc, yy); g.lineTo(x1 - s * 2 * sc, yy - 3.5 * sc); g.lineTo(x1 - s * 2 * sc, yy + 3.5 * sc); g.fill();
        if (k === 0) { g.font = `700 ${10 * sc + 1}px system-ui`; g.fillText('kích thích', bx + s * 26 * sc, yy - 2); }
      }
    });
    // moving dots
    if (st.aux && p.hasAux) {
      const y0 = p.kind === 'agar' ? top - 12 * sc : top - 6 * sc;
      g.fillStyle = AUX;
      for (let k = 0; k < 9; k++) { const ph = (time * 0.3 + k / 9) % 1; g.beginPath(); g.arc(cx - 2 * sc, y0 + (ground - y0) * ph, 3.2 * sc, 0, 7); g.fill(); }
    }
    if (st.cyt) {
      g.fillStyle = CYT;
      for (let k = 0; k < 9; k++) { const ph = (time * 0.28 + k / 9) % 1; const yb = Hh - 8, yt = by[0]; g.beginPath(); g.arc(cx + 2.5 * sc, yb - (yb - yt) * ph, 3.2 * sc, 0, 7); g.fill(); }
    }
    // verdict
    const inhib = p.hasAux;
    g.fillStyle = inhib ? '#b0322a' : '#2f7d32'; g.font = `700 ${11 * sc + 1}px system-ui`;
    if (st.t > 0.5) g.fillText(inhib ? 'Chồi bên ngủ' : 'Chồi bên mọc', cx, ground + 16);
  });
  if (!st.aux && !st.cyt) {
    g.fillStyle = 'rgba(255,255,255,0.82)'; g.fillRect(0, Hh * 0.42, W, 40);
    g.fillStyle = '#4d5e52'; g.font = '600 13px system-ui'; g.textAlign = 'center';
    g.fillText('Bật “Dòng chất” để xem chất di chuyển trong thân', W / 2, Hh * 0.42 + 25);
  }
  return { auxName, cytName };
}
