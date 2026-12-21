import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createPlantMode, drawSchematic, PLANT_NAMES } from './plant.js';
import { createBonsaiMode } from './bonsai.js';
import { createCultureMode, createRegenMode, RESULT, STAGES, outcome } from './culture.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const view = $('#view'), canvas = $('#c');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pmrem = new THREE.PMREMGenerator(renderer);
const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 50);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.56; controls.minDistance = 0.25; controls.maxDistance = 6;
controls.screenSpacePanning = true;

const makers = { plant: createPlantMode, bonsai: createBonsaiMode, culture: createCultureMode, regen: createRegenMode };
const modes = {}; let cur = null, curName = '';
let camAnim = null;
function fit(v) {
  const a = camera.aspect, need = curName === 'culture' && cur.st.compare ? 1.7 : 1.15;
  if (a >= need) return v;
  const f = Math.pow(need / a, 0.85), pos = v.target.clone().add(v.pos.clone().sub(v.target).multiplyScalar(f));
  return { pos, target: v.target };
}
function goView(v, instant) {
  if (!v) return; v = fit(v);
  if (instant) { camera.position.copy(v.pos); controls.target.copy(v.target); camAnim = null; return; }
  camAnim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: v.pos.clone(), t1: v.target.clone(), k: 0 };
}

const HINTS = {
  plant: 'Kéo để xoay · Chụm hai ngón hoặc lăn chuột để phóng to',
  bonsai: 'Chạm vào thân hoặc cành để cắt · Kéo để xoay',
  culture: 'Kéo để xoay · Phóng to để xem mô sẹo, rễ, chồi',
  regen: 'Kéo để xoay · Phóng to để xem chi tiết',
};
function show(name) {
  if (!modes[name]) { modes[name] = makers[name](env); hook(name); }
  cur = modes[name]; curName = name;
  const grp = GRP[name]; lastOf[grp] = name;
  $$('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === grp));
  $$('.sub').forEach(d => { d.hidden = d.dataset.grp !== grp; });
  $$('.sub button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === name));
  $$('.panel section').forEach(s => { s.hidden = s.dataset.p !== name; });
  $('#hint').textContent = HINTS[name];
  goView(cur.view(), true);
  refresh();
  history.replaceState(null, '', '#' + name);
}
const GRP = { plant: 'cut', bonsai: 'cut', culture: 'tis', regen: 'tis' }, lastOf = { cut: 'plant', tis: 'culture' };
$$('.tabs button').forEach(b => b.addEventListener('click', () => show(lastOf[b.dataset.g])));
$$('.sub button').forEach(b => b.addEventListener('click', () => show(b.dataset.m)));
$('#homeBtn').addEventListener('click', () => goView(cur.view()));

// ---------- PLANT ----------
function hook(name) {
  const m = modes[name];
  if (name === 'plant') {
    $$('#plantSel button').forEach(b => b.addEventListener('click', () => { m.st.sel = b.dataset.v; goView(m.view()); refresh(); }));
    $('#plantPlay').addEventListener('click', () => { m.play(); refresh(); });
    $('#plantReset').addEventListener('click', () => { m.reset(); refresh(); });
    $('#tAux').addEventListener('change', e => { m.st.aux = e.target.checked; refresh(); });
    $('#tCyt').addEventListener('change', e => { m.st.cyt = e.target.checked; if (e.target.checked && !m.st.see) { m.setSee(true); } refresh(); });
    $('#tNames').addEventListener('change', e => { m.st.names = e.target.checked; refresh(); });
    $('#tSee').addEventListener('change', e => { m.setSee(e.target.checked); refresh(); });
  }
  if (name === 'bonsai') {
    $('#bSeason').addEventListener('click', () => { m.season(); refresh(); });
    $('#bReset').addEventListener('click', () => { m.reset(); refresh(); });
  }
  if (name === 'culture') {
    $$('#cSel button').forEach(b => b.addEventListener('click', () => { m.setCompare(b.dataset.v === '3'); goView(m.view()); refresh(); }));
    bindSliders('#cA', '#cC', (a, c) => { m.setLevels(a, c); refresh(); });
    $('#cPlay').addEventListener('click', () => { m.play(); refresh(); });
    m.onDone = refresh;
  }
  if (name === 'regen') {
    bindSliders('#rA', '#rC', (a, c) => { m.setLevels(a, c); refresh(); });
    $('#rPlay').addEventListener('click', () => { m.play(); refresh(); });
    $('#rNext').addEventListener('click', () => { m.next(); goView(m.view()); refresh(); });
    $('#rOut').addEventListener('click', () => { m.plantOut(); goView(m.view()); refresh(); });
    $('#rRestart').addEventListener('click', () => { m.restart(); goView(m.view()); refresh(); });
    m.onDone = refresh;
  }
}
function bindSliders(ia, ic, cb) {
  const A = $(ia), C = $(ic);
  const upd = () => { $(ia + 'v').textContent = A.value; $(ic + 'v').textContent = C.value; };
  A.addEventListener('input', upd); C.addEventListener('input', upd);
  A.addEventListener('change', () => cb(+A.value, +C.value)); C.addEventListener('change', () => cb(+A.value, +C.value));
  upd();
}
const ratioText = (a, c) => (a + c < 2) ? 'Cả hai chất đều rất ít' : (c === 0 ? 'Chỉ có auxin' : `Tỉ lệ auxin/cytokinin = ${(a / c).toFixed(a / c >= 10 ? 0 : 2).replace('.', ',')}`);

function refresh() {
  if (!cur) return;
  const st = cur.st;
  if (curName === 'plant') {
    $$('#plantSel button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(st.sel)));
    $('#tAux').checked = st.aux; $('#tCyt').checked = st.cyt; $('#tNames').checked = st.names; $('#tSee').checked = st.see;
    $('#plantPlay').textContent = st.playing ? 'Đang tua…' : (st.t >= 1 ? '▶ Tua lại' : '▶ Tua nhanh thời gian');
    const an = st.names ? 'Auxin' : 'Chất từ ngọn', cn = st.names ? 'Cytokinin' : 'Chất từ rễ';
    $('#lAux').textContent = st.names ? 'auxin (từ ngọn)' : 'chất từ ngọn'; $('#lCyt').textContent = st.names ? 'cytokinin (từ rễ)' : 'chất từ rễ';
    $('#legend').innerHTML = (st.aux ? `<span><i style="background:#ff8a1f"></i>${an}</span>` : '') + (st.cyt ? `<span><i style="background:#2f86ff"></i>${cn}</span>` : '') + (st.aux ? '<span><i style="background:#ff3b30;opacity:.5"></i>Chồi bị ức chế</span>' : '');
    $('#legend').hidden = !(st.aux || st.cyt);
    const idx = st.sel === 'all' ? [0, 1, 2] : [+st.sel];
    $('#plantRes').innerHTML = idx.map(i => {
      const p = cur.plants[i]; const grown = p.kind === 'cut';
      const res = st.t < 0.5 ? '…' : (grown ? '<b class="ok">Chồi bên mọc thành cành</b>' : '<b class="bad">Chồi bên vẫn ngủ</b>');
      const extra = p.kind === 'intact' && st.t >= 0.5 ? ' (ngọn tiếp tục mọc dài)' : '';
      return `<tr><td>${PLANT_NAMES[i]}</td><td>${res}${extra}</td></tr>`;
    }).join('');
  } else $('#legend').hidden = true;
  if (curName === 'bonsai') {
    const s = cur.stats();
    $('#bStats').innerHTML = `<span><b>${s.season}</b> mùa</span><span><b>${s.cuts}</b> lần cắt</span><span><b>${s.alive}</b> ngọn đang mọc</span><span><b>${s.branches}</b> cành</span>`;
    $('#bMsg').textContent = st.msg || 'Cây non chỉ có một ngọn. Chạm vào thân ở độ cao em muốn để cắt ngọn.';
  }
  if (curName === 'culture') {
    $$('#cSel button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === '3') === st.compare));
    $('#cSingle').hidden = st.compare;
    $('#cRatio').textContent = ratioText(st.a, st.c);
    $('#cPlay').textContent = st.playing ? 'Đang nuôi cấy…' : '▶ Nuôi cấy (tua nhanh)';
    $('#cPlay').disabled = st.playing;
    $('#cLog').innerHTML = st.log.length ? st.log.map((r, i) => `<tr><td>${st.log.length - i}</td><td>${r.a}</td><td>${r.c}</td><td>${RESULT[r.ty]}</td></tr>`).join('') : '<tr><td colspan="4" class="mute">Chưa có lần thử nào.</td></tr>';
    $('#cNote').textContent = st.compare ? 'Ba bình được pha sẵn: auxin trội, ngang nhau, cytokinin trội. Bấm Nuôi cấy để so sánh.' : 'Kéo hai thanh để chọn lượng mỗi chất, rồi bấm Nuôi cấy. Mỗi lần thử được ghi vào nhật kí bên dưới.';
  }
  if (curName === 'regen') {
    $('#rSteps').innerHTML = STAGES.map((S, i) => `<li class="${i < st.stage ? 'done' : i === st.stage ? 'now' : ''}">${S.title}</li>`).join('');
    const S = STAGES[st.stage];
    $('#rTask').textContent = S.task;
    $('#rCtl').hidden = st.stage === 3;
    $('#rRatio').textContent = ratioText(st.a, st.c);
    $('#rPlay').disabled = st.playing; $('#rPlay').textContent = st.playing ? 'Đang nuôi cấy…' : '▶ Nuôi cấy (tua nhanh)';
    $('#rNext').hidden = !(st.passed && st.stage < 3);
    $('#rOut').hidden = st.stage !== 3 || st.out > 0;
    let fb = '';
    if (st.last && st.stage < 3) fb = st.passed ? `<b class="ok">Đạt.</b> ${RESULT[st.last]}. Bấm “Sang bước tiếp”.` : `<b class="bad">Chưa đạt.</b> ${RESULT[st.last]}. Hãy đổi lượng auxin, cytokinin và nuôi cấy lại.`;
    if (st.stage === 3 && st.out >= 1) fb = '<b class="ok">Hoàn thành.</b> Từ một mẩu lá, chỉ bằng cách thay đổi tỉ lệ auxin/cytokinin qua từng giai đoạn, đã tạo được cây con hoàn chỉnh có cả chồi và rễ.';
    $('#rFb').innerHTML = fb;
  }
}

// ---------- pointer: tap to cut ----------
let down = null;
const ray = new THREE.Raycaster();
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', e => {
  if (!down || curName !== 'bonsai') return;
  const d = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
  if (d > 8 || dt > 600) return;
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
  cur.tryCut(ray); refresh();
});

// ---------- loop ----------
function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);
resize();

const clock = new THREE.Clock(); let time = 0, lastRefresh = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta()) * (window.__speed || 1); time += dt;
  if (!cur) return;
  if (camAnim) {
    camAnim.k = Math.min(1, camAnim.k + dt / 0.9); const k = camAnim.k * camAnim.k * (3 - 2 * camAnim.k);
    camera.position.lerpVectors(camAnim.p0, camAnim.p1, k); controls.target.lerpVectors(camAnim.t0, camAnim.t1, k);
    if (camAnim.k >= 1) camAnim = null;
  }
  cur.update(dt, time);
  controls.update();
  renderer.render(cur.scene, camera);
  if (curName === 'plant') {
    drawSchematic($('#sch'), cur, time);
    const st = cur.st; $('#plantBar').style.width = (st.t * 100) + '%'; $('#plantDay').textContent = `Ngày ${Math.round(st.t * 14)} (mô phỏng)`;
    if (time - lastRefresh > 0.3 && (st.playing || st._wasPlaying)) { refresh(); lastRefresh = time; }
    st._wasPlaying = st.playing;
  }
  if (curName === 'culture' || curName === 'regen') {
    const st = cur.st; const bar = curName === 'culture' ? '#cBar' : '#rBar';
    $(bar).style.width = (st.t * 100) + '%';
  }
}

const start = () => { show(({ plant: 1, bonsai: 1, culture: 1, regen: 1 })[location.hash.slice(1)] ? location.hash.slice(1) : 'plant'); frame(); };
Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 1500))]).then(start);
window.__app = { modes, show, get cur() { return cur; }, camera, controls };
