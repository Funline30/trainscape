import * as THREE from './vendor/three.module.js';

/* ---------- state ---------- */
const S = {
  mode: 'explore',            // 'explore' (walk + build) | 'drive'
  tool: 'tree',               // tree | rock | house | erase | none
  speed: 0, targetSpeed: 0,   // m/s on the rails
  s: 0,                       // arc length along the loop
  yaw: 2.6, pitch: -0.25,
  walkPos: new THREE.Vector3(8, 1.7, 14),
  objects: [],                // {type, x, z, rot, scale}
  MAX_SPEED: 9,
};
const keys = new Set();

/* ---------- renderer / scene ---------- */
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd8ef);
scene.fog = new THREE.Fog(0x9fd8ef, 90, 220);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 500);

scene.add(new THREE.HemisphereLight(0xdff3ff, 0x5a7d4a, 0.9));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.1);
sun.position.set(40, 60, 20);
scene.add(sun);

/* ---------- ground ---------- */
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(140, 48),
  new THREE.MeshLambertMaterial({ color: 0x58a14e })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
for (let i = 0; i < 14; i++) {
  const patch = new THREE.Mesh(
    new THREE.CircleGeometry(3 + Math.random() * 7, 12),
    new THREE.MeshLambertMaterial({ color: i % 2 ? 0x6cb35b : 0x4c9143 })
  );
  patch.rotation.x = -Math.PI / 2;
  patch.position.set((Math.random() - 0.5) * 200, 0.01, (Math.random() - 0.5) * 200);
  scene.add(patch);
}

/* ---------- track ---------- */
const ctrlPts = [
  [0, 0.15, 0], [20, 0.15, -10], [40, 0.15, 0], [46, 0.15, 20],
  [30, 0.15, 36], [10, 0.15, 30], [-10, 0.15, 36], [-26, 0.15, 20],
  [-20, 0.15, 4], [-5, 0.15, -6],
].map(p => new THREE.Vector3(...p));
const curve = new THREE.CatmullRomCurve3(ctrlPts, true);
const L = curve.getLength();

// ballast bed
const bed = new THREE.Mesh(
  new THREE.TubeGeometry(curve, 240, 0.55, 8, true),
  new THREE.MeshLambertMaterial({ color: 0x8d8578 })
);
bed.scale.y = 0.5; bed.position.y = -0.02;
scene.add(bed);

// rails
const N = 360;
const leftPts = [], rightPts = [];
const up = new THREE.Vector3(0, 1, 0);
for (let i = 0; i < N; i++) {
  const u = i / N;
  const p = curve.getPointAt(u), tan = curve.getTangentAt(u);
  const side = new THREE.Vector3().crossVectors(tan, up).normalize();
  leftPts.push(p.clone().add(side.multiplyScalar(0.72)));
  rightPts.push(p.clone().add(side.multiplyScalar(-0.72)));
}
const railMat = new THREE.MeshLambertMaterial({ color: 0x6b6f76 });
scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts, true), 360, 0.07, 6, true), railMat));
scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts, true), 360, 0.07, 6, true), railMat));

// sleepers
const slCount = Math.floor(L / 1.0);
const sleepers = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1.9, 0.1, 0.32),
  new THREE.MeshLambertMaterial({ color: 0x6e4f35 }),
  slCount
);
const m4 = new THREE.Matrix4();
for (let i = 0; i < slCount; i++) {
  const u = i / slCount;
  const p = curve.getPointAt(u), tan = curve.getTangentAt(u);
  m4.lookAt(p, p.clone().add(tan), up);
  m4.setPosition(p.x, 0.07, p.z);
  sleepers.setMatrixAt(i, m4);
}
scene.add(sleepers);

/* ---------- train ---------- */
function makeCar(len, color, isLoco) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.95, len), new THREE.MeshLambertMaterial({ color }));
  body.position.y = 1.0;
  g.add(body);
  if (isLoco) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.5, 1.1), new THREE.MeshLambertMaterial({ color: 0x8c2f23 }));
    cab.position.set(0, 1.45, -len / 2 + 0.65);
    g.add(cab);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.65, 10), new THREE.MeshLambertMaterial({ color: 0x333333 }));
    stack.position.set(0, 1.8, len / 2 - 0.85);
    g.add(stack);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, len * 0.5, 12), new THREE.MeshLambertMaterial({ color: 0x222222 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.2, len / 4);
    g.add(nose);
    const cow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.25), new THREE.MeshLambertMaterial({ color: 0xb23b2e }));
    cow.position.set(0, 0.55, len / 2 + 0.1);
    g.add(cow);
    g.userData.stack = stack;
  }
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.1, 14);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1c1c1c });
  for (const zz of [-len / 2 + 0.55, len / 2 - 0.55]) for (const xx of [-0.6, 0.6]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(xx, 0.5, zz);
    g.add(w);
  }
  scene.add(g);
  return g;
}
const cars = [makeCar(3.6, 0x1f1f1f, true), makeCar(3.0, 0x9c3a2b, false), makeCar(3.0, 0x2b5d8c, false), makeCar(3.0, 0x3f7d3f, false)];
const CAR_SPACING = 4.2;
function placeCars() {
  for (let i = 0; i < cars.length; i++) {
    const s = (S.s - i * CAR_SPACING + L) % L;
    const u = s / L;
    const p = curve.getPointAt(u), tan = curve.getTangentAt(u);
    cars[i].position.copy(p);
    m4.lookAt(p, p.clone().sub(tan), up);
    cars[i].quaternion.setFromRotationMatrix(m4);
  }
}
placeCars();

/* ---------- smoke ---------- */
const puffs = [];
const puffGeo = new THREE.SphereGeometry(0.22, 8, 8);
let puffTimer = 0;
function updateSmoke(dt) {
  puffTimer -= dt;
  const stack = cars[0].userData.stack;
  if (stack && S.speed > 0.4 && puffTimer <= 0) {
    puffTimer = 0.32;
    const m = new THREE.Mesh(puffGeo, new THREE.MeshLambertMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.85 }));
    stack.getWorldPosition(m.position);
    m.userData = { life: 0, vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4) };
    scene.add(m);
    puffs.push(m);
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const m = puffs[i];
    m.userData.life += dt;
    m.position.addScaledVector(m.userData.vel, dt);
    m.userData.vel.multiplyScalar(1 - dt * 0.6);
    const k = m.userData.life / 1.6;
    m.material.opacity = Math.max(0, 0.85 * (1 - k));
    m.scale.setScalar(1 + k * 1.8);
    if (k >= 1) { scene.remove(m); m.material.dispose(); puffs.splice(i, 1); }
  }
}

/* ---------- scenery factories ---------- */
const palette = [0xd9b382, 0xbcd2e8, 0xe8d5b7, 0xc9dfc4, 0xdda8a0];
function makeTree() {
  const g = new THREE.Group();
  const h = 1.6 + Math.random() * 2.2;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, h * 0.45, 8), new THREE.MeshLambertMaterial({ color: 0x795548 }));
  trunk.position.y = h * 0.22;
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.9 + Math.random() * 0.5, h, 9), new THREE.MeshLambertMaterial({ color: [0x2e7d32, 0x388e3c, 0x2f6d33][Math.floor(Math.random() * 3)] }));
  crown.position.y = h * 0.45 + h * 0.5;
  g.add(trunk, crown);
  return g;
}
function makeRock() {
  const g = new THREE.Group();
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.6, 0), new THREE.MeshLambertMaterial({ color: 0x9a9a9a }));
  r.position.y = 0.3; r.rotation.set(Math.random(), Math.random(), Math.random());
  g.add(r);
  return g;
}
function makeHouse() {
  const g = new THREE.Group();
  const w = 2.6 + Math.random() * 1.6, d = 2.2 + Math.random() * 1.2, h = 1.6 + Math.random() * 0.8;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: palette[Math.floor(Math.random() * palette.length)] }));
  body.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.2, 4), new THREE.MeshLambertMaterial({ color: 0x8c4a3c }));
  roof.position.y = h + 0.6; roof.rotation.y = Math.PI / 4;
  g.add(body, roof);
  return g;
}
const FACTORY = { tree: makeTree, rock: makeRock, house: makeHouse };

/* buildable group */
const built = new THREE.Group();
scene.add(built);

function spawnObject(o) {
  const g = FACTORY[o.type]();
  g.position.set(o.x, 0, o.z);
  g.rotation.y = o.rot || 0;
  const sc = o.scale || 1;
  g.scale.set(sc, sc, sc);
  g.userData.idx = S.objects.length;
  built.add(g);
  S.objects.push(o);
}
function rebuild() {
  while (built.children.length) built.remove(built.children[0]);
  const objs = S.objects; S.objects = [];
  objs.forEach(spawnObject);
}
/* starter scenery */
[[6, 8], [-4, 12], [14, 4], [-14, -8], [24, -16], [-24, 10], [2, -18], [18, 14]].forEach(p => spawnObject({ type: 'tree', x: p[0], z: p[1], rot: 0, scale: 1 }));
spawnObject({ type: 'house', x: 10, z: 22, rot: 0.4, scale: 1 });
spawnObject({ type: 'house', x: -18, z: -2, rot: 1.2, scale: 1 });
spawnObject({ type: 'rock', x: 30, z: 10, rot: 0, scale: 1 });

/* ---------- input ---------- */
function toggleMode() {
  S.mode = S.mode === 'drive' ? 'explore' : 'drive';
  if (S.mode === 'drive') { S.speed = 0; S.targetSpeed = 2; }
  else { S.targetSpeed = 0; }
  renderButtons();
}
function setTool(t) { S.tool = t; renderButtons(); }
function throttle(d) { S.targetSpeed = Math.max(0, Math.min(S.MAX_SPEED, S.targetSpeed + d)); }

addEventListener('keydown', e => {
  keys.add(e.key.toLowerCase());
  if (e.key === 'e') toggleMode();
  if (e.key === '1') setTool('tree');
  if (e.key === '2') setTool('rock');
  if (e.key === '3') setTool('house');
  if (e.key === '4') setTool('erase');
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

/* drag look + tap build */
let dragging = false, moved = 0, lastX = 0, lastY = 0;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const planeY = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();

renderer.domElement.addEventListener('pointerdown', e => { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; });
renderer.domElement.addEventListener('pointermove', e => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  lastX = e.clientX; lastY = e.clientY;
  S.yaw -= dx * 0.005;
  S.pitch = Math.max(-1.3, Math.min(1.2, S.pitch - dy * 0.004));
});
renderer.domElement.addEventListener('pointerup', e => {
  dragging = false;
  if (moved > 8 || S.mode === 'drive') return;
  if (S.tool === 'none') return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (S.tool === 'erase') {
    const hits = raycaster.intersectObjects(built.children, true);
    if (hits.length) {
      let g = hits[0].object; while (g.parent && g.parent !== built) g = g.parent;
      const idx = g.userData.idx;
      built.remove(g);
      S.objects.splice(idx, 1);
      S.objects.forEach((o, i) => { const c = built.children[i]; if (c) c.userData.idx = i; });
      autosave();
    }
    return;
  }
  if (raycaster.ray.intersectPlane(planeY, hit)) {
    const d = Math.hypot(hit.x, hit.z);
    if (d < 130) { spawnObject({ type: S.tool, x: +hit.x.toFixed(2), z: +hit.z.toFixed(2), rot: +(Math.random() * Math.PI * 2).toFixed(2), scale: 1 }); autosave(); }
  }
});

/* ---------- UI ---------- */
const bar = document.getElementById('bar');
const speedo = document.getElementById('speedo');
const hint = document.getElementById('hint');
const fileInput = document.getElementById('file');
const TOOLS = [['tree', 'Tree'], ['rock', 'Rock'], ['house', 'House'], ['erase', 'Erase'], ['none', 'Look']];
function renderButtons() {
  bar.innerHTML = '';
  const modeBtn = document.createElement('button');
  modeBtn.className = 'btn ' + (S.mode === 'drive' ? '' : 'drive');
  modeBtn.textContent = S.mode === 'drive' ? 'Walk' : 'Drive';
  modeBtn.onclick = toggleMode;
  bar.appendChild(modeBtn);
  if (S.mode === 'drive') {
    const dn = document.createElement('button'); dn.className = 'btn'; dn.textContent = '+ go'; dn.onclick = () => throttle(1);
    const sl = document.createElement('button'); sl.className = 'btn'; sl.textContent = '- slow'; sl.onclick = () => throttle(-1);
    bar.append(dn, sl);
  } else {
    TOOLS.forEach(([id, label]) => {
      const b = document.createElement('button');
      b.className = 'btn' + (S.tool === id ? ' active' : '');
      b.textContent = label;
      b.onclick = () => setTool(id);
      bar.appendChild(b);
    });
    const sv = document.createElement('button'); sv.className = 'btn'; sv.textContent = 'Save'; sv.onclick = downloadScene;
    const ld = document.createElement('button'); ld.className = 'btn'; ld.textContent = 'Load'; ld.onclick = () => fileInput.click();
    bar.append(sv, ld);
  }
}
function downloadScene() {
  const blob = new Blob([JSON.stringify({ app: 'trainscape', v: 1, objects: S.objects }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'trainscape-scene.json';
  a.click();
}
fileInput.onchange = () => {
  const f = fileInput.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result);
      if (Array.isArray(j.objects)) { S.objects = j.objects; rebuild(); autosave(); }
    } catch (err) { /* ignore bad file */ }
  };
  r.readAsText(f);
};

function autosave() {
  try { localStorage.setItem('trainscape-scene', JSON.stringify(S.objects)); } catch (e) { /* private mode */ }
}
try {
  const saved = JSON.parse(localStorage.getItem('trainscape-scene') || 'null');
  if (Array.isArray(saved)) { S.objects = []; rebuild(); saved.forEach(spawnObject); }
} catch (e) { /* keep starter scene */ }
renderButtons();

/* ---------- loop ---------- */
const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);

  // train physics
  S.speed += (S.targetSpeed - S.speed) * Math.min(1, dt * 2.2);
  S.s = (S.s + S.speed * dt) % L;
  placeCars();
  updateSmoke(dt);

  // walking
  if (S.mode === 'explore') {
    const f = new THREE.Vector3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
    const r = new THREE.Vector3(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    const v = new THREE.Vector3();
    if (keys.has('w')) v.add(f);
    if (keys.has('s')) v.sub(f);
    if (keys.has('a')) v.sub(r);
    if (keys.has('d')) v.add(r);
    const run = keys.has('shift') ? 9 : 4.5;
    if (v.lengthSq() > 0) S.walkPos.add(v.normalize().multiplyScalar(run * dt));
    S.walkPos.x = Math.max(-135, Math.min(135, S.walkPos.x));
    S.walkPos.z = Math.max(-135, Math.min(135, S.walkPos.z));
    camera.position.copy(S.walkPos);
    camera.rotation.set(S.pitch, S.yaw, 0, 'YXZ');
    hint.textContent = 'tap the ground to place · drag to look · WASD / buttons below';
  } else {
    // chase camera
    const p = curve.getPointAt(S.s / L), tan = curve.getTangentAt(S.s / L);
    const want = p.clone().sub(tan.clone().multiplyScalar(8)).add(new THREE.Vector3(0, 3.5, 0));
    camera.position.lerp(want, Math.min(1, dt * 3));
    camera.lookAt(p.clone().add(tan.clone().multiplyScalar(6)).add(new THREE.Vector3(0, 1, 0)));
    hint.textContent = 'ride the rails · + go / - slow · Walk to hop off and build';
  }
  speedo.textContent = (S.speed * 2.2).toFixed(0) + ' mph';

  renderer.render(scene, camera);
}
tick();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
