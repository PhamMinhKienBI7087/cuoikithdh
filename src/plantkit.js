import * as THREE from 'three';
import { tube, leafGeo, leafTexture, terracottaTex, soilTex, lathe, rng, V3 } from './util.js';

let _mats;
export function mats() {
  if (_mats) return _mats;
  const leafMap = leafTexture();
  const youngMap = leafTexture('#6cbf4a', '#4f9f37', '#d4f0a8', 8);
  _mats = {
    leaf: new THREE.MeshStandardMaterial({ map: leafMap, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 }),
    young: new THREE.MeshStandardMaterial({ map: youngMap, side: THREE.DoubleSide, roughness: 0.5 }),
    stem: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    bud: new THREE.MeshStandardMaterial({ color: '#9ccc5a', roughness: 0.45 }),
    budTip: new THREE.MeshStandardMaterial({ color: '#5f9a35', roughness: 0.5 }),
    cut: new THREE.MeshStandardMaterial({ color: '#dfeab8', roughness: 0.4 }),
    cutRing: new THREE.MeshStandardMaterial({ color: '#7a9a45', roughness: 0.6 }),
    root: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    pot: new THREE.MeshStandardMaterial({ map: terracottaTex(), roughness: 0.85, transparent: true, opacity: 1 }),
    potIn: new THREE.MeshStandardMaterial({ color: '#7a3d20', roughness: 0.95, side: THREE.BackSide, transparent: true, opacity: 1 }),
    soil: new THREE.MeshStandardMaterial({ map: soilTex(), roughness: 1 }),
    agar: new THREE.MeshPhysicalMaterial({ color: '#f3c86a', roughness: 0.25, transmission: 0, transparent: true, opacity: 0.78, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  };
  return _mats;
}

export const LEAF = leafGeo(1, 0.52, 0.28, 0.3);
export const LEAF_YOUNG = leafGeo(1, 0.45, 0.05, 0.6);
export const LEAF_ROUND = leafGeo(1, 0.75, 0.2, 0.25);

// leaf on petiole. Parent local frame: az around Y, elevation in radians.
export function addLeaf(parent, pos, az, size, elev = 0.5, young = false, petiole = 0.25) {
  const M = mats();
  const piv = new THREE.Group(); piv.position.copy(pos); piv.rotation.y = az; parent.add(piv);
  const pl = size * petiole;
  if (pl > 0.002) {
    const c = new THREE.QuadraticBezierCurve3(new V3(0, 0, 0), new V3(pl * 0.5, pl * 0.55, 0), new V3(pl, pl * 0.55, 0));
    const pm = new THREE.Mesh(tube(c, size * 0.02, size * 0.012, 6, 5, new THREE.Color('#79a845'), new THREE.Color('#8fbf55')), M.stem);
    piv.add(pm);
  }
  const lm = new THREE.Mesh(young ? LEAF_YOUNG : LEAF, young ? M.young : M.leaf);
  lm.scale.setScalar(size); lm.position.set(pl, pl * 0.55, 0); lm.rotation.z = elev;
  piv.add(lm);
  piv.userData.leaf = lm;
  return piv;
}

// folded young leaves at a shoot apex
export function apexCluster(size = 0.05) {
  const g = new THREE.Group(); const M = mats();
  const tip = new THREE.Mesh(new THREE.ConeGeometry(size * 0.12, size * 0.45, 10), M.budTip); tip.position.y = size * 0.2; g.add(tip);
  for (let i = 0; i < 3; i++) addLeaf(g, new V3(0, size * 0.05 * i, 0), i * 2.4, size * (0.9 - i * 0.2), 1.15 - i * 0.12, true, 0.05);
  return g;
}

export function bud(size = 0.012) {
  const M = mats(); const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), M.bud); b.scale.set(1, 1.6, 1); b.position.y = size * 0.9; g.add(b);
  const t = new THREE.Mesh(new THREE.ConeGeometry(size * 0.55, size * 1.1, 10), M.budTip); t.position.y = size * 2.2; g.add(t);
  return g;
}

export function cutCap(r) {
  const M = mats(); const g = new THREE.Group();
  const d = new THREE.Mesh(new THREE.CircleGeometry(r * 1.02, 20).rotateX(-Math.PI / 2), M.cut); d.position.y = 0.0005; g.add(d);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, r * 0.08, 6, 20).rotateX(Math.PI / 2), M.cutRing); ring.position.y = 0.001; g.add(ring);
  return g;
}

export function rootSystem(seed = 1, n = 8, depth = 0.22, spread = 0.13) {
  const g = new THREE.Group(); const r = rng(seed); const M = mats(); const curves = [];
  const c0 = new THREE.Color('#e8dcc0'), c1 = new THREE.Color('#c9b48a');
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + r() * 0.5, sp = spread * (0.5 + r() * 0.5), d = depth * (0.6 + r() * 0.4);
    const pts = [new V3(0, -0.005, 0)];
    for (let k = 1; k <= 4; k++) { const f = k / 4; pts.push(new V3(Math.cos(a) * sp * Math.sqrt(f) + (r() - 0.5) * 0.02, -d * f, Math.sin(a) * sp * Math.sqrt(f) + (r() - 0.5) * 0.02)); }
    const cv = new THREE.CatmullRomCurve3(pts); curves.push(cv);
    g.add(new THREE.Mesh(tube(cv, 0.0065, 0.0015, 16, 6, c0, c1), M.root));
    // laterals
    for (let k = 0; k < 3; k++) {
      const t = 0.3 + k * 0.2, P = cv.getPointAt(t), aa = a + (r() - 0.5) * 2;
      const q = [P, P.clone().add(new V3(Math.cos(aa) * 0.03, -0.015, Math.sin(aa) * 0.03)), P.clone().add(new V3(Math.cos(aa) * 0.055, -0.04, Math.sin(aa) * 0.055))];
      g.add(new THREE.Mesh(tube(new THREE.CatmullRomCurve3(q), 0.0028, 0.0008, 6, 4, c0, c1), M.root));
    }
  }
  g.userData.curves = curves;
  return g;
}

export function terracottaPot(scale = 1) {
  const M = mats(); const g = new THREE.Group();
  const out = lathe([[0.0, 0], [0.15, 0], [0.156, 0.008], [0.19, 0.25], [0.2, 0.255], [0.206, 0.262], [0.207, 0.3], [0.2, 0.304], [0.192, 0.302]]);
  const inn = lathe([[0.192, 0.302], [0.186, 0.28], [0.148, 0.03], [0.0, 0.03]]);
  const o = new THREE.Mesh(out, M.pot); const i = new THREE.Mesh(inn, M.potIn);
  o.castShadow = true; o.receiveShadow = true; g.add(o, i);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.184, 48).rotateX(-Math.PI / 2), M.soil); soil.position.y = 0.272; soil.receiveShadow = true; g.add(soil);
  g.scale.setScalar(scale);
  g.userData.soilY = 0.272 * scale;
  return g;
}
