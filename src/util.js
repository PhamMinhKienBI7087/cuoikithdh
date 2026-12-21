import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const V3 = THREE.Vector3;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

// ---------- deterministic random ----------
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- value noise ----------
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const wt = (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    r += wt * hash3(xi + dx, yi + dy, zi + dz);
  }
  return r * 2 - 1;
}
export function fbm(x, y, z, oct = 4) {
  let a = 0.5, f = 1, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}

// ---------- canvas textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function speckle(g, w, h, n, cols, rmax, seed = 7) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.globalAlpha = 0.25 + r() * 0.5; g.beginPath(); g.arc(r() * w, r() * h, 0.4 + r() * rmax, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}

export function leafTexture(base = '#3c8f3a', edge = '#2b6f2b', vein = '#b6dd8f', seed = 3) {
  return canvasTex(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, edge); gr.addColorStop(0.5, base); gr.addColorStop(1, edge);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const gr2 = g.createLinearGradient(0, 0, 0, h);
    gr2.addColorStop(0, 'rgba(20,60,10,0.25)'); gr2.addColorStop(0.6, 'rgba(255,255,200,0.0)'); gr2.addColorStop(1, 'rgba(200,255,150,0.15)');
    g.fillStyle = gr2; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 900, ['#2a6a26', '#4fa548', '#6dbb55'], 1.6, seed);
    g.strokeStyle = vein; g.lineCap = 'round';
    g.lineWidth = 7; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    g.lineWidth = 2.6; g.globalAlpha = 0.6;
    for (let i = 1; i < 9; i++) {
      const y = i * h / 9.2;
      for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + sd * w * 0.25, y + h * 0.05, w / 2 + sd * w * 0.48, y + h * 0.13); g.stroke(); }
    }
    g.lineWidth = 1; g.globalAlpha = 0.25;
    const r = rng(seed + 1);
    for (let i = 0; i < 140; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 24, y + (r() - 0.5) * 24); g.stroke(); }
    g.globalAlpha = 1;
  });
}
export const terracottaTex = () => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#b8643b'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 2500, ['#a3542f', '#c97a4f', '#8f4626', '#d58c62'], 1.8, 11);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(80,30,10,0.06)'; g.fillRect(0, h * (0.1 + i * 0.15), w, 3); }
});
export const soilTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#3d2a1c'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 6000, ['#2a1c12', '#5a3e29', '#6e4d33', '#1d130c', '#7a5a3c'], 3.2, 5);
  speckle(g, w, h, 160, ['#9c8a74', '#b5a48f', '#857565'], 4.5, 9);
}, 1);
export const woodTex = () => canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#d9c4a3'; g.fillRect(0, 0, w, h);
  const r = rng(21);
  for (let i = 0; i < 120; i++) {
    const y = r() * h; g.strokeStyle = r() < 0.5 ? 'rgba(140,100,60,0.18)' : 'rgba(255,245,225,0.25)'; g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 4 + (r() - 0.5) * 2); g.stroke();
  }
}, 2);
export const mossTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#4f7a2c'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 7000, ['#3d6622', '#6a9a3a', '#86b24a', '#2f5319', '#9cc25a'], 3, 13);
}, 1);
export const glazeTex = () => canvasTex(512, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2d5a6b'); gr.addColorStop(0.55, '#1f4250'); gr.addColorStop(1, '#3d2f26');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 1600, ['#5d8f9c', '#173540', '#77a7b0'], 1.4, 17);
});
export const bgTex = (top = '#eaf1f6', bottom = '#fbfaf6') => canvasTex(16, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

// ---------- label sprite ----------
export function label(text, { size = 40, color = '#14231a', bg = 'rgba(255,255,255,0.9)', h = 0.09, bold = true } = {}) {
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  const font = `${bold ? 700 : 500} ${size}px "Be Vietnam Pro", system-ui, sans-serif`;
  g.font = font; const lines = text.split('\n');
  const tw = Math.max(...lines.map(l => g.measureText(l).width));
  c.width = Math.ceil(tw + size * 0.9); c.height = Math.ceil(size * 1.35 * lines.length + size * 0.4);
  g.font = font;
  if (bg) { g.fillStyle = bg; const r = size * 0.4; g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.fill(); }
  g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center';
  lines.forEach((l, i) => g.fillText(l, c.width / 2, size * 0.2 + size * 1.35 * (i + 0.5) + 2));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.renderOrder = 10; const hh = h * lines.length; s.scale.set(hh * c.width / c.height, hh, 1);
  return s;
}

// ---------- geometry ----------
// tapered tube along curve; radius may be a function of t
export function tube(curve, r0, r1, seg = 20, rad = 10, c0 = new THREE.Color('#5f8f3a'), c1 = c0, cap = true) {
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [], nor = [], col = [], uv = [], idx = [];
  const n = new V3(), P = new V3(), c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; curve.getPointAt(t, P);
    const N = frames.normals[i], B = frames.binormals[i];
    const r = typeof r0 === 'function' ? r0(t) : r0 + (r1 - r0) * t;
    c.copy(c0).lerp(c1, t);
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2, cx = -Math.cos(a), cy = Math.sin(a);
      n.set(cx * N.x + cy * B.x, cx * N.y + cy * B.y, cx * N.z + cy * B.z).normalize();
      pos.push(P.x + r * n.x, P.y + r * n.y, P.z + r * n.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); uv.push(j / rad, t);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b = (i + 1) * (rad + 1) + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  if (cap) {
    const T = frames.tangents[seg]; curve.getPointAt(1, P);
    const ci = pos.length / 3; pos.push(P.x, P.y, P.z); nor.push(T.x, T.y, T.z); col.push(c.r, c.g, c.b); uv.push(0.5, 1);
    for (let j = 0; j < rad; j++) idx.push(seg * (rad + 1) + j, seg * (rad + 1) + j + 1, ci);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// leaf: length along +X, face normal +Y, base at origin
export function leafGeo(L = 0.2, W = 0.1, droop = 0.25, cup = 0.25, nx = 8, ny = 16, serr = 0) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) {
    const v = j / ny;
    let w = W * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.85) * (1 - 0.1 * v);
    if (serr) w *= 1 + serr * Math.abs(Math.sin(v * 40));
    for (let i = 0; i <= nx; i++) {
      const s = i / nx * 2 - 1;
      const x = s * w * 0.5, y = v * L;
      const z = -droop * v * v * L + cup * s * s * w * 0.5 - 0.02 * L * Math.sin(v * Math.PI);
      pos.push(x, y, z); uv.push((s + 1) / 2, v);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.rotateX(-Math.PI / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals();
  return g;
}

export function lathe(profile, seg = 48) {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

// lumpy callus geometry: cobbled nodules, flattened base
export function callusGeo(radius = 0.1, seed = 1, detail = 5) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const r = rng(seed * 977 + 3);
  const NB = 170, bp = [], bs = [], bh = [], bc = [];
  const pal = ['#efe2b0', '#e8d98c', '#f3ead0', '#dcd884', '#d2dc92', '#e9d49a', '#f0e6bc'].map(c => new THREE.Color(c));
  for (let i = 0; i < NB; i++) {
    const u = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - u * u);
    bp.push(new V3(q * Math.cos(a), u, q * Math.sin(a)));
    const sz = 0.1 + r() * 0.17; bs.push(sz); bh.push(0.1 + r() * 0.16 + sz * 0.35); bc.push(pal[(r() * pal.length) | 0]);
  }
  const p = g.attributes.position, col = [], v = new V3(), c = new THREE.Color();
  const crev = new THREE.Color('#a8915a'), o = seed * 13.7;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let best = 0, bi = 0, second = 0;
    for (let k = 0; k < NB; k++) {
      const d = v.distanceTo(bp[k]) / bs[k];
      if (d < 1) { const h = bh[k] * Math.sqrt(1 - d * d); if (h > best) { second = best; best = h; bi = k; } else if (h > second) second = h; }
    }
    const big = fbm(v.x * 1.4 + o, v.y * 1.4, v.z * 1.4 + o, 3);
    const fine = noise3(v.x * 26 + o, v.y * 26, v.z * 26);
    const d = 0.82 + 0.22 * big + best + 0.012 * fine;
    const y = v.y; const fy = y < -0.3 ? -0.3 + (y + 0.3) * 0.2 : y;
    p.setXYZ(i, v.x * d * radius, fy * d * radius * 0.72, v.z * d * radius);
    const k = best > 0 ? clamp(best / bh[bi]) : 0;
    c.copy(crev).lerp(bc[bi], smooth(0.0, 0.55, k));
    if (best - second < 0.015) c.lerp(crev, 0.35);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
