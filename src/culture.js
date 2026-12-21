import * as THREE from 'three';
import { tube, V3, clamp, smooth, lathe, callusGeo, rng, label, leafTexture } from './util.js';
import { mats, LEAF_ROUND, LEAF_YOUNG, apexCluster, terracottaPot } from './plantkit.js';
import { makeStage, shadowAll } from './stage.js';

export const RESULT = {
  none: 'Mẫu gần như không phát triển, hoá nâu',
  root: 'Mẫu tạo nhiều rễ',
  callusRoot: 'Mô sẹo, bắt đầu ra rễ',
  callus: 'Mẫu tạo khối mô sẹo',
  callusShoot: 'Mô sẹo, bắt đầu ra chồi',
  shoot: 'Mẫu tạo nhiều chồi',
};
export function outcome(a, c) {
  if (a + c < 2) return 'none';
  const r = a / Math.max(c, 0.5);
  if (r >= 2.5) return 'root';
  if (r >= 1.5) return 'callusRoot';
  if (r > 0.67) return 'callus';
  if (r > 0.4) return 'callusShoot';
  return 'shoot';
}

let JM; const CG = {};
function jarMats() {
  if (JM) return JM;
  JM = {
    glass: new THREE.MeshPhysicalMaterial({ color: '#f4fbff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.07, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.7 }),
    rim: new THREE.MeshPhysicalMaterial({ color: '#dfeef2', roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false }),
    lid: new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.35 }),
    medium: new THREE.MeshPhysicalMaterial({ color: '#ead79a', roughness: 0.12, transparent: true, opacity: 0.52, clearcoat: 0.8, depthWrite: false }),
    mediumTop: new THREE.MeshPhysicalMaterial({ color: '#efe0aa', roughness: 0.08, transparent: true, opacity: 0.7, clearcoat: 1, depthWrite: false }),
    callus: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color('#fff7d8') }),
    gran: new THREE.MeshPhysicalMaterial({ color: '#ece3b8', roughness: 0.35, clearcoat: 0.6 }),
    root: new THREE.MeshStandardMaterial({ color: '#f7f3e8', roughness: 0.45 }),
    hair: new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }),
    shootStem: new THREE.MeshStandardMaterial({ color: '#7cc04d', roughness: 0.45 }),
    explant: new THREE.MeshStandardMaterial({ map: leafTexture('#3f9a3c', '#2f7d2e', '#a9d98b', 12), roughness: 0.55, side: THREE.DoubleSide }),
  };
  return JM;
}

function rootWithHairs(curve, r0, r1, seed) {
  const segs = 40, rad = 7;
  const geo = tube(curve, r0, r1, segs, rad, new THREE.Color('#fbf8ef'), new THREE.Color('#efe6cf'), false);
  const rr = rng(seed); const hp = []; const P = new V3(), T = new V3(), a = new V3(), b = new V3();
  for (let i = 0; i < 260; i++) {
    const t = 0.25 + 0.65 * (i / 260);
    curve.getPointAt(t, P); curve.getTangentAt(t, T);
    a.set(rr() - 0.5, rr() - 0.5, rr() - 0.5); a.addScaledVector(T, -a.dot(T)).normalize();
    const L = 0.006 + rr() * 0.008;
    b.copy(P).addScaledVector(a, r0 * 0.6); hp.push(b.x, b.y, b.z);
    b.copy(P).addScaledVector(a, L).addScaledVector(T, L * 0.3); hp.push(b.x, b.y, b.z);
  }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
  return { geo, hg, idxCount: segs * rad * 6, segs, rad, hairs: hp.length / 6 };
}

function shootGeo(parent, base, lean, az, scale, seed, M) {
  const g = new THREE.Group(); g.position.copy(base); g.rotation.y = az; parent.add(g);
  const c = new THREE.CatmullRomCurve3([new V3(0, 0, 0), new V3(lean * 0.3, 0.03, 0), new V3(lean * 0.7, 0.065, 0), new V3(lean, 0.1, 0)]);
  g.add(new THREE.Mesh(tube(c, 0.0045, 0.0026, 12, 7, new THREE.Color('#6fae45'), new THREE.Color('#93d061')), mats().stem));
  const leafM = mats().young;
  [0.3, 0.55, 0.78].forEach((t, i) => {
    const p = c.getPointAt(t); const pv = new THREE.Group(); pv.position.copy(p); pv.rotation.y = i * 2.3 + seed; g.add(pv);
    const lf = new THREE.Mesh(LEAF_ROUND, leafM); lf.scale.setScalar(0.062 - i * 0.008); lf.rotation.z = 0.32 + i * 0.18; pv.add(lf);
  });
  const ap = apexCluster(0.028); ap.position.copy(c.getPointAt(1)); g.add(ap);
  shadowAll(g);
  g.scale.setScalar(0.001);
  g.userData.full = scale;
  return g;
}

export class Jar {
  constructor(seed = 1) {
    const J = jarMats();
    this.seed = seed;
    this.group = new THREE.Group();
    const glass = new THREE.Mesh(lathe([[0, 0.002], [0.115, 0.002], [0.128, 0.012], [0.132, 0.03], [0.132, 0.25], [0.128, 0.258], [0.124, 0.25], [0.124, 0.03], [0.12, 0.014], [0, 0.01]], 64), J.glass);
    glass.renderOrder = 5; this.group.add(glass);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.129, 0.004, 8, 64).rotateX(Math.PI / 2), J.rim); rim.position.y = 0.254; rim.renderOrder = 5; this.group.add(rim);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.035, 64), J.lid); lid.position.y = 0.272; lid.castShadow = true; this.group.add(lid);
    this.lid = lid;
    this.SY = 0.1;
    const med = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.12, this.SY - 0.012, 64, 1, true), J.medium); med.position.y = 0.012 + (this.SY - 0.012) / 2; med.renderOrder = 3; this.group.add(med);
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.122, 64).rotateX(-Math.PI / 2), J.mediumTop); top.position.y = this.SY; top.renderOrder = 4; this.group.add(top);
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.13, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.25 })); shadowDisc.position.y = 0.001; shadowDisc.receiveShadow = true; this.group.add(shadowDisc);
    this.content = new THREE.Group(); this.group.add(this.content);
    this.tag = null; this.type = null; this.start = 'explant';
    this.build('explant', 'callus');
  }
  clearContent() {
    this.content.traverse(o => { if (o.geometry && !Object.values(CG).includes(o.geometry)) o.geometry.dispose(); });
    this.content.clear();
  }
  build(start, type) {
    this.clearContent(); this.start = start; this.type = type;
    const J = jarMats(), r = rng(this.seed * 31 + start.length * 7 + type.length);
    const SY = this.SY;
    // explant (leaf piece)
    const ex = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.004, 0.06, 4, 1, 4), J.explant.clone());
    ex.position.set(0, SY + 0.002, 0); ex.rotation.y = 0.4; ex.castShadow = true;
    this.explant = ex; this.content.add(ex);
    ex.visible = start === 'explant';
    // callus size per outcome
    const cs = { none: 0.25, root: 0.55, callusRoot: 0.85, callus: 1.1, callusShoot: 0.85, shoot: 0.6 }[type];
    this.callusFull = cs;
    const cR = 0.056;
    const key = this.seed * 10 + start.length;
    if (!CG[key]) CG[key] = callusGeo(cR, this.seed + start.length, 6);
    this.callus = new THREE.Mesh(CG[key], J.callus.clone());
    this.callus.position.set(0, SY + 0.008, 0); this.callus.castShadow = true; this.callus.receiveShadow = true;
    this.content.add(this.callus);
    // roots
    this.roots = [];
    const nRoot = { root: 9, callusRoot: 3 }[type] || 0;
    const rootBaseR = start === 'shoot' ? 0.012 : cR * 0.75 * cs;
    for (let i = 0; i < nRoot; i++) {
      const a = i / nRoot * 6.283 + r() * 0.5;
      const y0 = SY + 0.006;
      const reach = 0.05 + r() * 0.04;
      const pts = [new V3(Math.cos(a) * rootBaseR, y0, Math.sin(a) * rootBaseR)];
      for (let k = 1; k <= 4; k++) { const f = k / 4; const rad = rootBaseR + reach * f; pts.push(new V3(Math.cos(a + (r() - 0.5) * 0.3 * f) * rad, y0 - (0.012 + 0.06 * f * f) - r() * 0.01 * f, Math.sin(a + (r() - 0.5) * 0.3 * f) * rad)); }
      const cv = new THREE.CatmullRomCurve3(pts);
      const R = rootWithHairs(cv, 0.0032, 0.0011, this.seed * 100 + i);
      const mesh = new THREE.Mesh(R.geo, J.root); mesh.castShadow = true;
      const hair = new THREE.LineSegments(R.hg, J.hair);
      this.content.add(mesh, hair);
      this.roots.push({ mesh, hair, R, delay: r() * 0.15 });
    }
    // shoots
    this.shoots = [];
    const nSh = start === 'shoot' ? ({ shoot: 4, callusShoot: 2 }[type] || 0) : ({ shoot: 6, callusShoot: 2 }[type] || 0);
    for (let i = 0; i < nSh; i++) {
      const a = i / Math.max(1, nSh) * 6.283 + r();
      const rr = start === 'shoot' ? 0.012 : cR * 0.45 * cs;
      const base = new V3(Math.cos(a) * rr * r(), SY + cR * 0.55 * cs + 0.004, Math.sin(a) * rr * r());
      const sh = shootGeo(this.content, base, 0.01 + r() * 0.02, a, 0.75 + r() * 0.35, i, J);
      this.shoots.push({ g: sh, delay: r() * 0.2 });
    }
    // pre-existing shoot cluster for stage 3
    this.mainShoots = [];
    if (start === 'shoot') {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1; const sh = shootGeo(this.content, new V3(Math.cos(a) * 0.006, SY + 0.004, Math.sin(a) * 0.006), 0.012, a, 1.25, 10 + i, J);
        sh.scale.setScalar(0.95); this.mainShoots.push(sh);
      }
    }
    this.update(0);
  }
  update(t) {
    const st = this.start, type = this.type;
    // callus growth
    let cg;
    if (st === 'explant') cg = smooth(0.08, 0.55, t) * this.callusFull;
    else if (st === 'callus') cg = 1.1 + (type === 'callus' ? 0.3 : 0.05) * smooth(0, 1, t);
    else cg = 0.22 + (type === 'callus' ? 0.5 : 0.05) * smooth(0, 1, t);
    this.callus.visible = cg > 0.02;
    this.callus.scale.setScalar(Math.max(0.001, cg));
    if (st === 'explant') {
      const e = this.explant; const k = smooth(0.05, 0.45, t);
      e.visible = k < 0.98;
      e.scale.set(1 - 0.5 * k, 1, 1 - 0.5 * k);
      const col = e.material.color; col.set('#ffffff');
      if (type === 'none') col.lerp(new THREE.Color('#8a6a3a'), smooth(0.1, 0.9, t)); else col.lerp(new THREE.Color('#e8e4a8'), k);
      if (type === 'none') { e.visible = true; e.scale.setScalar(1); }
    }
    if (type === 'none') { this.callus.material.color.set('#ffffff').lerp(new THREE.Color('#9a7a4a'), smooth(0.2, 1, t)); }
    // roots
    for (const rt of this.roots) {
      const k = smooth(0.4 + rt.delay, 1, t);
      const segs = Math.round(rt.R.segs * k);
      rt.mesh.geometry.setDrawRange(0, segs * rt.R.rad * 6); rt.mesh.visible = segs > 0;
      const hk = clamp((k - 0.35) / 0.65);
      rt.hair.geometry.setDrawRange(0, Math.round(rt.R.hairs * hk) * 2); rt.hair.visible = hk > 0;
    }
    for (const sh of this.shoots) {
      const k = smooth(0.42 + sh.delay, 1, t); const s = Math.max(0.001, k * sh.g.userData.full); sh.g.scale.setScalar(s); sh.g.visible = k > 0.01;
    }
  }
  setTag(text, color = '#14231a') {
    if (this.tag) { this.group.remove(this.tag); this.tag.material.map.dispose(); this.tag = null; }
    if (!text) return;
    this.tag = label(text, { size: 34, h: text.includes('\n') ? 0.036 : 0.042, color }); this.tag.position.set(0, 0.34, 0); this.group.add(this.tag);
  }
}

const SLOTS = [-0.38, 0, 0.38];

export function createCultureMode(env) {
  const scene = makeStage(env, { bg: ['#eef3f4', '#fbfaf6'] });
  const jars = [0, 1, 2].map(i => { const j = new Jar(i + 1); j.group.position.x = SLOTS[i]; scene.add(j.group); return j; });
  const st = { a: 5, c: 5, t: 0, playing: false, compare: false, log: [] };
  const presets = [[9, 1], [5, 5], [1, 9]];
  function layout() {
    jars.forEach((j, i) => { j.group.visible = st.compare || i === 1; j.group.position.x = st.compare ? SLOTS[i] : 0; });
  }
  function prepare() {
    if (st.compare) jars.forEach((j, i) => { j.build('explant', outcome(...presets[i])); j.setTag(`Auxin ${presets[i][0]} – Cytokinin ${presets[i][1]}`); });
    else { jars[1].build('explant', outcome(st.a, st.c)); jars[1].setTag(`Auxin ${st.a} – Cytokinin ${st.c}`); }
    st.t = 0;
  }
  layout(); prepare();
  return {
    scene, st, jars,
    view() { return st.compare ? { pos: new V3(0, 0.36, 1.05), target: new V3(0, 0.13, 0) } : { pos: new V3(0.1, 0.22, 0.4), target: new V3(0, 0.115, 0) }; },
    setCompare(v) { st.compare = v; layout(); prepare(); },
    setLevels(a, c) { st.a = a; st.c = c; if (!st.playing) prepare(); },
    play() {
      prepare(); st.playing = true;
    },
    update(dt) {
      if (st.playing) {
        st.t = Math.min(1, st.t + dt / 6);
        (st.compare ? jars : [jars[1]]).forEach(j => j.update(st.t));
        if (st.t >= 1) {
          st.playing = false;
          if (st.compare) jars.forEach((j, i) => { j.setTag(`Auxin ${presets[i][0]} – Cytokinin ${presets[i][1]}\n${RESULT[j.type]}`); });
          else { const ty = outcome(st.a, st.c); jars[1].setTag(RESULT[ty]); st.log.unshift({ a: st.a, c: st.c, ty }); if (st.log.length > 12) st.log.pop(); }
          this.onDone && this.onDone();
        }
      }
    },
  };
}

// ---------- complete plant regeneration ----------
export const STAGES = [
  { title: 'Bước 1. Tạo mô sẹo', start: 'explant', want: ['callus'], task: 'Đặt mẩu lá lên môi trường. Chọn lượng auxin và cytokinin để mẩu lá phát triển thành khối mô sẹo.' },
  { title: 'Bước 2. Tạo chồi từ mô sẹo', start: 'callus', want: ['shoot', 'callusShoot'], task: 'Cấy chuyển khối mô sẹo sang bình môi trường mới. Chọn tỉ lệ hormone để mô sẹo mọc ra chồi.' },
  { title: 'Bước 3. Tạo rễ cho chồi', start: 'shoot', want: ['root', 'callusRoot'], task: 'Tách cụm chồi, cấy sang bình môi trường mới. Chọn tỉ lệ hormone để chồi ra rễ, thành cây con hoàn chỉnh.' },
  { title: 'Bước 4. Đưa cây con ra trồng', start: null, want: [], task: 'Cây con đã có cả chồi và rễ. Bấm “Ra ngôi” để trồng cây con vào chậu.' },
];

export function createRegenMode(env) {
  const scene = makeStage(env, { bg: ['#eef4ef', '#fbfaf6'] });
  const jar = new Jar(7); scene.add(jar.group);
  const pot = terracottaPot(0.6); pot.position.x = 0.42; pot.visible = false; scene.add(pot);
  const plantlet = new THREE.Group(); scene.add(plantlet); plantlet.visible = false;
  const st = { stage: 0, a: 5, c: 5, t: 0, playing: false, passed: false, last: null, out: 0 };
  function prepare() {
    const S = STAGES[st.stage];
    if (S.start) { jar.build(S.start, outcome(st.a, st.c)); jar.group.visible = true; jar.setTag(`Auxin ${st.a} – Cytokinin ${st.c}`); }
    st.t = 0;
  }
  function buildPlantlet() {
    plantlet.clear();
    const J = jarMats();
    for (let i = 0; i < 3; i++) { const a = i * 2.1; const sh = shootGeo(plantlet, new V3(Math.cos(a) * 0.006, 0, Math.sin(a) * 0.006), 0.012, a, 1, 10 + i, J); sh.scale.setScalar(1.6); }
    plantlet.position.set(0.42, pot.userData.soilY, 0);
    const lb = label('Cây con hoàn chỉnh', { size: 30, h: 0.04, color: '#1f6f2a' }); lb.position.set(0, 0.36, 0); plantlet.add(lb);
  }
  prepare();
  return {
    scene, st, jar,
    view() { return st.stage === 3 ? { pos: new V3(0.12, 0.42, 1.2), target: new V3(0.1, 0.13, 0) } : { pos: new V3(0.1, 0.22, 0.4), target: new V3(0, 0.115, 0) }; },
    setLevels(a, c) { st.a = a; st.c = c; if (!st.playing && !st.passed) prepare(); },
    play() { if (STAGES[st.stage].start) { prepare(); st.playing = true; st.passed = false; } },
    next() {
      if (!st.passed) return; st.stage = Math.min(3, st.stage + 1); st.passed = false; st.last = null;
      if (st.stage < 3) prepare();
      else { jar.setTag('Cây con hoàn chỉnh trong bình'); }
    },
    plantOut() {
      if (st.stage !== 3) return; buildPlantlet(); pot.visible = true; plantlet.visible = true; st.out = 0.001; jar.group.visible = true; jar.setTag('');
    },
    restart() { st.stage = 0; st.passed = false; st.last = null; pot.visible = false; plantlet.visible = false; st.out = 0; jar.group.visible = true; jar.group.position.x = 0; prepare(); },
    update(dt) {
      if (st.playing) {
        st.t = Math.min(1, st.t + dt / 6); jar.update(st.t);
        if (st.t >= 1) {
          st.playing = false; const ty = outcome(st.a, st.c); st.last = ty;
          st.passed = STAGES[st.stage].want.includes(ty);
          jar.setTag(RESULT[ty], st.passed ? '#1f6f2a' : '#9a2a20');
          this.onDone && this.onDone();
        }
      }
      if (st.out > 0 && st.out < 1) {
        st.out = Math.min(1, st.out + dt / 2.2);
        const k = smooth(0, 1, st.out);
        jar.group.position.x = -0.25 * k;
        plantlet.scale.setScalar(Math.max(0.001, k));
        if (st.out >= 1) { this.onDone && this.onDone(); }
      }
    },
  };
}
