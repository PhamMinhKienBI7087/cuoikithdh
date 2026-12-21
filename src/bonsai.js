import * as THREE from 'three';
import { tube, V3, clamp, smooth, lathe, glazeTex, mossTex, rng } from './util.js';
import { mats, LEAF_ROUND as LEAF, LEAF_YOUNG } from './plantkit.js';
import { makeStage } from './stage.js';

const UP = new V3(0, 1, 0);
const NODE = 0.042, MAXB = 90, MAXD = 5;

class Br {
  constructor(o, d, depth, parent, born) {
    this.o = o.clone(); this.d = d.clone().normalize(); this.depth = depth; this.parent = parent;
    this.len = 0; this.from = 0; this.to = 0; this.nodes = []; this.alive = true; this.cut = false; this.activated = true;
    this.children = []; this.mesh = null; this.born = born; this.seedAz = Math.random() * 6.28;
    this.bend = 0.55 * (1 - Math.abs(this.d.y));
  }
  point(s, out = new V3()) { return out.copy(this.o).addScaledVector(this.d, s).addScaledVector(UP, this.bend * s * s); }
  tangent(s, out = new V3()) { return out.copy(this.d).addScaledVector(UP, 2 * this.bend * s).normalize(); }
  addNodesTo(L) {
    let last = this.nodes.length ? this.nodes[this.nodes.length - 1].s : 0.02;
    while (last + NODE <= L) { last += NODE; this.nodes.push({ s: last, az: this.seedAz + this.nodes.length * 2.4, bud: 'dormant', child: null }); }
  }
  sumLen() { return this.len + this.children.reduce((a, c) => a + c.sumLen(), 0); }
}

export function createBonsaiMode(env) {
  const scene = makeStage(env, { radius: 3 });
  const M = mats();
  // pot
  const potG = new THREE.Group(); scene.add(potG);
  const glaze = new THREE.MeshStandardMaterial({ map: glazeTex(), roughness: 0.22, metalness: 0.05 });
  const out = lathe([[0, 0.02], [0.26, 0.02], [0.272, 0.03], [0.3, 0.12], [0.312, 0.128], [0.31, 0.136], [0.29, 0.134]], 64);
  const inn = lathe([[0.29, 0.134], [0.27, 0.06], [0, 0.06]], 64);
  const po = new THREE.Mesh(out, glaze); po.castShadow = po.receiveShadow = true;
  const pi = new THREE.Mesh(inn, new THREE.MeshStandardMaterial({ color: '#3a2a20', side: THREE.BackSide, roughness: 1 }));
  potG.add(po, pi);
  for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.05), glaze); const a = k * Math.PI / 2 + Math.PI / 4; f.position.set(Math.cos(a) * 0.2, 0.012, Math.sin(a) * 0.2); f.castShadow = true; potG.add(f); }
  const soilY = 0.12;
  const moss = new THREE.Mesh(new THREE.CircleGeometry(0.29, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: mossTex(), roughness: 1 }));
  moss.position.y = soilY; moss.receiveShadow = true; potG.add(moss);
  const r = rng(4);
  const peb = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.012, 1), new THREE.MeshStandardMaterial({ color: '#9b958c', roughness: 0.8 }), 40);
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3();
  for (let k = 0; k < 40; k++) { const a = r() * 6.28, d = 0.12 + r() * 0.16; sc.set(1 + r(), 0.6 + r() * 0.4, 1 + r() * 0.5); q.setFromEuler(new THREE.Euler(r(), r(), r())); mm.compose(new V3(Math.cos(a) * d, soilY + 0.003, Math.sin(a) * d), q, sc); peb.setMatrixAt(k, mm); }
  peb.castShadow = true; potG.add(peb);
  potG.scale.set(1.45, 1, 1);
  // nebari roots
  const nebari = new THREE.Group(); scene.add(nebari);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.3, c = new THREE.CatmullRomCurve3([new V3(0, soilY + 0.03, 0), new V3(Math.cos(a) * 0.05, soilY + 0.008, Math.sin(a) * 0.05), new V3(Math.cos(a) * 0.11, soilY - 0.004, Math.sin(a) * 0.11)]);
    const m = new THREE.Mesh(tube(c, 0.012, 0.003, 10, 7, new THREE.Color('#5e4330'), new THREE.Color('#6d523b')), M.stem); m.castShadow = true; nebari.add(m);
  }

  const treeG = new THREE.Group(); scene.add(treeG);
  const debris = new THREE.Group(); scene.add(debris);
  const leaves = new THREE.InstancedMesh(LEAF, M.leaf, 5600); leaves.castShadow = true; leaves.frustumCulled = false; scene.add(leaves);
  const tips = new THREE.InstancedMesh(LEAF_YOUNG, M.young, 400); tips.frustumCulled = false; tips.castShadow = true; scene.add(tips);
  const buds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), M.bud, 900); buds.frustumCulled = false; scene.add(buds);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.08, 16), M.cut, 200); caps.frustumCulled = false; scene.add(caps);
  const glow = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: '#7dff6a', transparent: true, opacity: 0.35, depthWrite: false }), 200); glow.frustumCulled = false; scene.add(glow);

  const st = { branches: [], cuts: 0, season: 0, anim: 1, animDur: 1.6, msg: '' };
  const bark0 = new THREE.Color('#5a3f2b'), bark1 = new THREE.Color('#7a5a3c'), green = new THREE.Color('#86b94e');

  function reset() {
    st.branches.forEach(b => { if (b.mesh) { treeG.remove(b.mesh); b.mesh.geometry.dispose(); } });
    debris.clear();
    st.branches = []; st.cuts = 0; st.season = 0;
    const trunk = new Br(new V3(0, soilY, 0), new V3(0.06, 1, 0.02), 0, null, 0);
    trunk.len = trunk.from = trunk.to = 0.5; trunk.addNodesTo(0.5);
    st.branches.push(trunk); st.anim = 1;
    rebuild(1);
  }

  function radiusOf(b) { const L = b.sumLen(); return Math.min(0.055, 0.006 + 0.0105 * Math.sqrt(L) + 0.004 * st.season * (b.depth === 0 ? 1 : 0.3)); }

  function rebuild(k) {
    // lengths at animation fraction k
    st.branches.forEach(b => { b.len = b.from + (b.to - b.from) * k; });
    let li = 0, ti = 0, bi = 0, ci = 0, gi = 0;
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), qa = new THREE.Quaternion(), P = new V3(), T = new V3(), S = new V3();
    for (const b of st.branches) {
      if (b.len < 0.004) { if (b.mesh) b.mesh.visible = false; continue; }
      const n = Math.max(3, Math.ceil(b.len / 0.05));
      const pts = []; for (let i = 0; i <= n; i++) pts.push(b.point(b.len * i / n));
      const curve = new THREE.CatmullRomCurve3(pts);
      const r0 = radiusOf(b), r1 = Math.max(0.0032, r0 * 0.42);
      const age = clamp(b.sumLen() / 1.2);
      const c0 = bark0.clone().lerp(green, 0.6 * (1 - age)), c1 = bark1.clone().lerp(green, 0.85 - 0.5 * age);
      const geo = tube(curve, r0, r1, Math.max(6, n * 3), 9, c0, c1);
      if (!b.mesh) { b.mesh = new THREE.Mesh(geo, M.stem); b.mesh.castShadow = true; b.mesh.receiveShadow = true; b.mesh.userData.br = b; treeG.add(b.mesh); }
      else { b.mesh.geometry.dispose(); b.mesh.geometry = geo; }
      b.mesh.visible = true;
      const tipS = b.len;
      for (const nd of b.nodes) {
        if (nd.s > tipS) continue;
        b.point(nd.s, P); b.tangent(nd.s, T);
        const grow = clamp((tipS - nd.s) / NODE);
        const keepLeaf = (b.alive ? (tipS - nd.s) < 0.85 : true) && !(b.depth === 0 && nd.s < (st.season >= 2 ? 0.26 : 0.12));
        const az = nd.az;
        if (keepLeaf && li < 5590) {
          for (let j = 0; j < 4; j++) {
            const a2 = az + j * Math.PI * 0.5 + 0.35 * Math.sin(nd.s * 50 + j);
            const sz = (0.125 - 0.008 * Math.min(4, b.depth)) * grow * (0.8 + 0.2 * Math.abs(Math.sin(nd.s * 77 + j * 3)));
            qq.setFromEuler(new THREE.Euler(0.25 * Math.sin(nd.s * 13 + j), a2, 0.15 + 0.45 * (1 - grow) + 0.25 * Math.sin(nd.s * 31 + j)));
            m.compose(P.clone().add(new V3(Math.cos(a2) * 0.004, 0, -Math.sin(a2) * 0.004)), qq, S.set(sz, sz, sz)); leaves.setMatrixAt(li++, m);
          }
        }
        if (nd.bud === 'dormant' && bi < 900) {
          const bs = 0.0065; const bp = P.clone().add(new V3(Math.cos(az) * r1 * 1.6, 0.006, -Math.sin(az) * r1 * 1.6));
          m.compose(bp, qa.identity(), S.set(bs, bs * 1.5, bs)); buds.setMatrixAt(bi++, m);
        }
      }
      if (b.alive && ti < 398) {
        b.point(tipS, P); b.tangent(tipS, T); qq.setFromUnitVectors(UP, T);
        for (let j = 0; j < 2; j++) {
          const e = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.seedAz + j * 3.1, 1.15));
          m.compose(P, qq.clone().multiply(e), S.set(0.045, 0.045, 0.045)); tips.setMatrixAt(ti++, m);
        }
      }
      if (b.cut && ci < 200) {
        b.point(tipS, P); b.tangent(tipS, T); qq.setFromUnitVectors(UP, T);
        m.compose(P, qq, S.set(r1 * 1.05, 0.06, r1 * 1.05)); caps.setMatrixAt(ci++, m);
      }
      if (b.born === st.season && b.depth > 0 && st.season > 0 && gi < 200 && k < 1) {
        b.point(0, P); const gs = 0.03 * (1 - k); m.compose(P, qa.identity(), S.set(gs, gs, gs)); glow.setMatrixAt(gi++, m);
      }
    }
    leaves.count = li; tips.count = ti; buds.count = bi; caps.count = ci; glow.count = gi;
    [leaves, tips, buds, caps, glow].forEach(x => { x.instanceMatrix.needsUpdate = true; });
  }

  function removeBranch(b) {
    b.children.forEach(removeBranch);
    const i = st.branches.indexOf(b); if (i >= 0) st.branches.splice(i, 1);
    if (b.mesh) { treeG.remove(b.mesh); b.mesh.userData.v = new V3((Math.random() - 0.5) * 0.3, 0.1, (Math.random() - 0.5) * 0.3); b.mesh.userData.life = 1.4; b.mesh.material = b.mesh.material.clone(); b.mesh.material.transparent = true; debris.add(b.mesh); }
  }

  function cutAt(b, hitPoint) {
    let best = 0, bd = 1e9; const P = new V3();
    for (let i = 0; i <= 60; i++) { const s = b.len * i / 60; b.point(s, P); const d = P.distanceToSquared(hitPoint); if (d < bd) { bd = d; best = s; } }
    const s = Math.max(0.035, best);
    if (s > b.len - 0.012) { st.msg = 'Chạm thấp hơn một chút, dưới đầu ngọn, để cắt.'; return false; }
    // remove children above the cut and nodes above
    b.children.filter(c => c.attachS > s).forEach(c => { removeBranch(c); });
    b.children = b.children.filter(c => c.attachS <= s);
    // cut-off piece falls
    const pp = []; for (let i = 0; i <= 6; i++) pp.push(b.point(s + (b.len - s) * i / 6));
    const rr = radiusOf(b) * 0.5;
    const piece = new THREE.Mesh(tube(new THREE.CatmullRomCurve3(pp), rr, Math.max(0.003, rr * 0.6), 10, 8, green, green), M.stem.clone());
    piece.material.transparent = true; piece.userData.v = new V3((Math.random() - 0.5) * 0.3, 0.15, (Math.random() - 0.5) * 0.3); piece.userData.life = 1.4;
    debris.add(piece);
    b.nodes = b.nodes.filter(n => n.s < s);
    b.len = b.from = b.to = s; b.alive = false; b.cut = true; b.activated = false;
    st.cuts++; st.msg = 'Đã cắt. Bấm “Tua nhanh 1 mùa” để xem các chồi bên ngay dưới vết cắt mọc thành cành.';
    rebuild(1);
    return true;
  }

  function season() {
    if (st.anim < 1) return;
    st.season++;
    // released buds: top two dormant buds under each new cut
    for (const b of [...st.branches]) {
      b.from = b.to = b.len;
      if (!b.activated) {
        b.activated = true;
        const cand = b.nodes.filter(n => n.bud === 'dormant').sort((x, y) => y.s - x.s).slice(0, 2);
        for (const nd of cand) {
          if (st.branches.length >= MAXB || b.depth >= MAXD) break;
          nd.bud = 'used';
          const T = b.tangent(nd.s); const L = new V3(Math.cos(nd.az), 0, -Math.sin(nd.az));
          L.addScaledVector(T, -L.dot(T)).normalize();
          const d = T.clone().multiplyScalar(0.62).addScaledVector(L, 0.78).add(new V3(0, 0.22, 0)).normalize();
          const c = new Br(b.point(nd.s), d, b.depth + 1, b, st.season); c.attachS = nd.s;
          nd.child = c; b.children.push(c); st.branches.push(c);
        }
      }
    }
    for (const b of st.branches) {
      if (!b.alive) continue;
      const rate = (b.depth === 0 ? 0.2 : 0.19) * Math.pow(0.9, b.depth);
      b.to = b.len + rate; b.addNodesTo(b.to);
    }
    st.anim = 0;
    const alive = st.branches.filter(b => b.alive).length;
    st.msg = alive > 1 ? `Có ${alive} ngọn đang mọc. Các chồi nằm dưới ngọn còn sống vẫn ngủ.` : 'Ngọn chính vẫn mọc dài, các chồi bên vẫn ngủ. Thử chạm vào thân để cắt ngọn.';
  }

  reset();
  return {
    scene, st, treeG,
    view() { return { pos: new V3(0.95, 0.9, 1.75), target: new V3(0, 0.5, 0) }; },
    reset() { reset(); st.msg = ''; },
    season,
    tryCut(ray) {
      const hits = ray.intersectObjects(treeG.children, false);
      if (!hits.length) return false;
      return cutAt(hits[0].object.userData.br, hits[0].point);
    },
    cutTest(i, s) { const b = st.branches[i]; return b ? cutAt(b, b.point(s)) : false; },
    stats() { return { alive: st.branches.filter(b => b.alive).length, cuts: st.cuts, branches: st.branches.length, season: st.season }; },
    update(dt) {
      if (st.anim < 1) { st.anim = Math.min(1, st.anim + dt / st.animDur); rebuild(smooth(0, 1, st.anim)); if (st.anim >= 1) st.branches.forEach(b => { b.from = b.to; }); }
      for (const d of [...debris.children]) {
        d.userData.life -= dt; d.userData.v.y -= 1.2 * dt; d.position.addScaledVector(d.userData.v, dt);
        d.material.opacity = clamp(d.userData.life / 0.8);
        if (d.userData.life <= 0) { debris.remove(d); d.geometry.dispose(); }
      }
    },
  };
}
