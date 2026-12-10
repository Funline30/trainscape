import * as THREE from './vendor/three.module.js';

/* ---------- state ---------- */
const S = {
  mode: 'explore',
  tool: 'tree',
  speed: 0, targetSpeed: 0,
  s: 0, dist: 0,
  yaw: 2.6, pitch: -0.25,
  walkPos: new THREE.Vector3(8, 1.7, 14),
  objects: [],
  MAX_SPEED: 9,
  view: 'chase', chaseYaw: 0, chaseH: 3.5,
  cabYaw: 0, cabPitch: 0, sideAnchor: null,
};
const keys = new Set();

/* ---------- renderer / scene ---------- */
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd8ef);
scene.fog = new THREE.Fog(0x9fd8ef, 90, 220);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 500);

scene.add(new THREE.HemisphereLight(0xdff3ff, 0x5a7d4a, 1.15));
const sun = new THREE.DirectionalLight(0xfff2d8, 1.45);
sun.position.set(40, 60, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 220;
sun.shadow.bias = -0.0005;
scene.add(sun);

/* ---------- ground ---------- */
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(140, 48),
  new THREE.MeshLambertMaterial({ color: 0x58a14e })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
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
const up = new THREE.Vector3(0, 1, 0);

const bed = new THREE.Mesh(
  new THREE.TubeGeometry(curve, 240, 0.55, 8, true),
  new THREE.MeshLambertMaterial({ color: 0x8d8578 })
);
bed.scale.y = 0.5; bed.position.y = -0.02;
bed.receiveShadow = true;
scene.add(bed);

const N = 360;
const leftPts = [], rightPts = [];
for (let i = 0; i < N; i++) {
  const u = i / N;
  const p = curve.getPointAt(u), tan = curve.getTangentAt(u);
  const side = new THREE.Vector3().crossVectors(tan, up).normalize();
  leftPts.push(p.clone().add(side.clone().multiplyScalar(0.72)));
  rightPts.push(p.clone().add(side.clone().multiplyScalar(-0.72)));
}
const railMat = new THREE.MeshStandardMaterial({ color: 0x8a9099, roughness: 0.3, metalness: 0.9 });
scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts, true), 360, 0.07, 6, true), railMat));
scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts, true), 360, 0.07, 6, true), railMat));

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

/* ballast stones along the bed */
const stoneCount = 900;
const stones = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.09, 0.06, 0.13),
  new THREE.MeshLambertMaterial({ color: 0x8d8578 }),
  stoneCount
);
for (let i = 0; i < stoneCount; i++) {
  const u = Math.random();
  const p = curve.getPointAt(u), tan2 = curve.getTangentAt(u);
  const side2 = new THREE.Vector3().crossVectors(tan2, up).normalize();
  const off = (Math.random() - 0.5) * 2.2;
  m4.identity();
  m4.makeRotationY(Math.random() * Math.PI);
  m4.setPosition(p.x + side2.x * off, 0.04, p.z + side2.z * off);
  stones.setMatrixAt(i, m4);
}
stones.receiveShadow = true;
scene.add(stones);

/* ---------- train (real-ish steam roster) ---------- */
const MAT = {
  black: new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.35, metalness: 0.55 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.5, metalness: 0.45 }),
  red: new THREE.MeshStandardMaterial({ color: 0x8c2f23, roughness: 0.3, metalness: 0.15 }),
  redCar: new THREE.MeshStandardMaterial({ color: 0x9c3a2b, roughness: 0.42, metalness: 0.12 }),
  greenCar: new THREE.MeshStandardMaterial({ color: 0x3f6b3f, roughness: 0.42, metalness: 0.12 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xc9a13b, roughness: 0.28, metalness: 0.65 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9aa2a9, roughness: 0.24, metalness: 0.85 }),
  coal: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9, metalness: 0.05 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.85 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x223038, roughness: 0.1, metalness: 0.4 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }),
};

function wheel(r, w) {
  const geo = new THREE.CylinderGeometry(r, r, w, 16);
  geo.rotateZ(Math.PI / 2);            // axle along local X
  const m = new THREE.Mesh(geo, MAT.dark);
  m.userData.r = r;
  return m;
}
function axleSet(parent, wheels, xs, zs, r, w) {
  for (const z of zs) for (const x of xs) {
    const wh = wheel(r, w);
    wh.position.set(x, r, z);
    parent.add(wh);
    wheels.push(wh);
  }
}
function truck(len, wheels) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, len), MAT.steel);
  frame.position.y = 0.62;
  g.add(frame);
  axleSet(g, wheels, [-0.55, 0.55], [-len / 2 + 0.35, len / 2 - 0.35], 0.26, 0.09);
  return g;
}

function makeLoco() {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];

  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 2.7, 16), MAT.black);
  boiler.geometry.rotateX(Math.PI / 2);
  boiler.position.set(0, 1.15, 0.45);
  tilt.add(boiler);
  const smokebox = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.55, 16), MAT.dark);
  smokebox.geometry.rotateX(Math.PI / 2);
  smokebox.position.set(0, 1.15, 1.85);
  tilt.add(smokebox);
  const door = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), MAT.dark);
  door.position.set(0, 1.15, 2.13);
  tilt.add(door);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.55, 10), MAT.dark);
  stack.position.set(0, 1.95, 1.6);
  tilt.add(stack);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10), MAT.dark);
  cap.position.set(0, 2.25, 1.6);
  tilt.add(cap);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), MAT.yellow);
  dome.position.set(0, 1.6, 0.7);
  tilt.add(dome);
  const sand = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), MAT.black);
  sand.position.set(0, 1.56, 0.05);
  tilt.add(sand);
  /* detail pass: boiler bands, handrails, bell */
  for (const bz of [-0.15, 0.65, 1.35]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.05, 16), MAT.steel);
    band.geometry.rotateX(Math.PI / 2);
    band.position.set(0, 1.15, bz);
    tilt.add(band);
  }
  for (const sx of [-0.47, 0.47]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.3, 6), MAT.steel);
    rail.geometry.rotateX(Math.PI / 2);
    rail.position.set(sx, 1.62, 0.4);
    tilt.add(rail);
  }
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), MAT.yellow);
  bell.scale.y = 0.85; bell.position.set(0, 1.72, -0.35);
  tilt.add(bell);

  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 10), MAT.yellow);
  lamp.geometry.rotateX(Math.PI / 2);
  lamp.position.set(0, 1.85, 2.2);
  tilt.add(lamp);
  const head = new THREE.SpotLight(0xfff3d0, 1.4, 22, 0.45, 0.5, 1.1);
  head.position.set(0, 1.85, 2.25);
  const headTarget = new THREE.Object3D();
  headTarget.position.set(0, 0.2, 14);
  g.add(headTarget);
  head.target = headTarget;
  tilt.add(head);
  /* cab interior: control stand + throttle lever, visible from the cab view */
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.34), MAT.black);
  stand.position.set(0.42, 1.6, -0.5);
  tilt.add(stand);
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6), MAT.steel);
  lever.position.set(0.42, 2.0, -0.5);
  tilt.add(lever);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.5, 1.5), MAT.red);
  cab.position.set(0, 1.5, -1.05);
  tilt.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.7), MAT.black);
  roof.position.set(0, 2.3, -1.05);
  tilt.add(roof);
  for (const sx of [-0.79, 0.79]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.5), MAT.glass);
    win.position.set(sx, 1.8, -1.15);
    tilt.add(win);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 2.9), MAT.black);
  deck.position.set(0, 0.78, 0.2);
  tilt.add(deck);

  const pilot = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.5), MAT.red);
  pilot.rotation.x = 0.5; pilot.position.set(0, 0.4, 2.3);
  tilt.add(pilot);
  for (let ci = 0; ci < 7; ci++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.06), MAT.steel);
    slat.rotation.x = 0.5;
    slat.position.set(-0.42 + ci * 0.14, 0.5, 2.28);
    tilt.add(slat);
  }

  // drivers + coupling rods
  const driverZ = [-0.45, 0.3, 1.05];
  const R = 0.42;
  for (const sx of [-0.72, 0.72]) {
    for (const z of driverZ) {
      const wh = wheel(R, 0.12);
      wh.position.set(sx, R, z);
      tilt.add(wh); wheels.push(wh);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8), MAT.red);
      pin.geometry.rotateZ(Math.PI / 2);
      pin.position.set(sx + (sx < 0 ? -0.09 : 0.09), R, z);
      tilt.add(pin);
    }
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, driverZ[2] - driverZ[0] + 0.5), MAT.steel);
    rod.position.set(sx + (sx < 0 ? -0.09 : 0.09), R, (driverZ[0] + driverZ[2]) / 2);
    rod.userData.sx = sx + (sx < 0 ? -0.09 : 0.09);
    tilt.add(rod); rods.push(rod);
  }
  // lead truck
  const lt = new THREE.Group();
  axleSet(lt, wheels, [-0.6, 0.6], [0], 0.2, 0.08);
  lt.position.set(0, 0, 1.95);
  tilt.add(lt);

  g.userData = { tilt, wheels, rods, R, wheelPhase: 0 };
  g.userData.stack = stack;
  scene.add(g);
  return g;
}

function makeTender() {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.7), MAT.black);
  body.position.y = 1.05;
  tilt.add(body);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 1.76), MAT.red);
  rim.position.y = 1.55;
  tilt.add(rim);
  for (let i = 0; i < 7; i++) {
    const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), MAT.coal);
    lump.position.set((Math.random() - 0.5) * 1.0, 1.68, (Math.random() - 0.5) * 1.2);
    tilt.add(lump);
  }
  tilt.add(truck(1.3, wheels));
  g.userData = { tilt, wheels, rods, len: 1.9 }
  scene.add(g);
  return g;
}

function makeBoxcar() {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 2.7), MAT.redCar);
  body.position.y = 1.3;
  tilt.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 2.8), MAT.black);
  roof.position.y = 2.02;
  tilt.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.9), MAT.wood);
  door.position.set(0.8, 1.3, 0);
  tilt.add(door);
  for (const sx of [-0.8, 0.8]) {
    for (let i = 0; i < 5; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 2.5), MAT.wood);
      plank.position.set(sx, 0.85 + i * 0.24, 0);
      tilt.add(plank);
    }
  }
  tilt.add(truck(1.6, wheels));
  g.userData = { tilt, wheels, rods, len: 2.9 }
  scene.add(g);
  return g;
}

function makeFlatcar() {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 2.7), MAT.wood);
  bed.position.y = 0.85;
  tilt.add(bed);
  for (const z of [-1.1, 1.1]) {
    const stake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), MAT.steel);
    stake.position.set(0.72, 1.1, z);
    tilt.add(stake);
    const s2 = stake.clone(); s2.position.x = -0.72;
    tilt.add(s2);
  }
  const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8), MAT.wood);
  crate1.position.set(-0.3, 1.35, -0.6);
  const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.55, 0.6), MAT.wood);
  crate2.position.set(0.45, 1.28, 0.5);
  tilt.add(crate1, crate2);
  tilt.add(truck(1.6, wheels));
  g.userData = { tilt, wheels, rods, len: 2.9 }
  scene.add(g);
  return g;
}

function makeCaboose() {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.2, 2.1), MAT.red);
  body.position.y = 1.25;
  tilt.add(body);
  const cupola = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.8), MAT.red);
  cupola.position.set(0, 2.1, 0);
  tilt.add(cupola);
  const cRoof = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.9), MAT.black);
  cRoof.position.set(0, 2.42, 0);
  tilt.add(cRoof);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 2.2), MAT.black);
  roof.position.y = 1.89;
  tilt.add(roof);
  for (const sx of [-0.56, 0.56]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.4), MAT.glass);
    win.position.set(sx, 2.1, 0);
    tilt.add(win);
  }
  const plat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.4), MAT.wood);
  plat.position.set(0, 0.75, 1.25);
  tilt.add(plat);
  const p2 = plat.clone(); p2.position.z = -1.25;
  tilt.add(p2);
  tilt.add(truck(1.4, wheels));
  g.userData = { tilt, wheels, rods, len: 2.3 }
  scene.add(g);
  return g;
}

/* more eras: trolley, vintage diesel, modern freight diesel, bullet train */
function makeTram(motor) {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 3.2), new THREE.MeshLambertMaterial({ color: 0x2f6d4f }));
  body.position.y = 1.4;
  tilt.add(body);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.35, 3.24), MAT.white);
  belt.position.y = 1.0;
  tilt.add(belt);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 3.3), MAT.black);
  roof.position.y = 2.2;
  tilt.add(roof);
  for (const sx of [-0.82, 0.82]) for (const z of [-1.1, -0.4, 0.4, 1.1]) {
    const win = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12), MAT.glass);
    win.geometry.rotateZ(Math.PI / 2);
    win.position.set(sx, 1.6, z);
    tilt.add(win);
  }
  if (motor) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6), MAT.steel);
    pole.position.set(0, 3.1, -1.2);
    pole.rotation.x = 0.5;
    tilt.add(pole);
  }
  axleSet(tilt, wheels, [-0.6, 0.6], motor ? [-1.1, 1.1] : [-0.7, 0.7], 0.24, 0.09);
  g.userData = { tilt, wheels, rods, len: 3.4 };
  scene.add(g);
  return g;
}
function makeDiesel(vintage) {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, vintage ? 3.6 : 4.6), new THREE.MeshLambertMaterial({ color: vintage ? 0xd8a013 : 0x27476e }));
  body.position.y = 1.5;
  tilt.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.22, vintage ? 3.64 : 4.64), MAT.red);
  stripe.position.y = 1.1;
  tilt.add(stripe);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, vintage ? 0.7 : 1.1), MAT.dark);
  nose.position.set(0, 1.15, vintage ? 2.0 : 2.7);
  tilt.add(nose);
  const cabW = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.7, 1.2), MAT.dark);
  cabW.position.set(0, 2.05, vintage ? -0.6 : -1.4);
  tilt.add(cabW);
  for (const sx of [-0.82, 0.82]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.7), MAT.glass);
    win.position.set(sx, 2.15, vintage ? -0.6 : -1.4);
    tilt.add(win);
  }
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.35, 8), MAT.dark);
  stack.position.set(0, 2.45, vintage ? -0.2 : -1.0);
  tilt.add(stack);
  for (let i = 0; i < (vintage ? 3 : 4); i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.35), MAT.dark);
    vent.position.set(0.81, 1.6, 0.4 + i * 0.55);
    tilt.add(vent);
    const v2 = vent.clone(); v2.position.x = -0.81;
    tilt.add(v2);
  }
  axleSet(tilt, wheels, [-0.6, 0.6], [1.4, -0.4], 0.3, 0.1);
  axleSet(tilt, wheels, [-0.6, 0.6], [vintage ? -1.4 : -1.8], 0.3, 0.1);
  g.userData = { tilt, wheels, rods, len: vintage ? 4.2 : 5.4 };
  scene.add(g);
  return g;
}
function makeBullet() {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 4.6, 16), MAT.white);
  body.geometry.rotateX(Math.PI / 2);
  body.position.y = 1.25;
  tilt.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), MAT.white);
  nose.scale.set(1, 1, 2.2);
  nose.position.set(0, 1.25, 2.3);
  tilt.add(nose);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), MAT.white);
  tail.scale.set(1, 1, 1.1);
  tail.position.set(0, 1.25, -2.3);
  tilt.add(tail);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.53, 0.18, 4.2), new THREE.MeshLambertMaterial({ color: 0x1c4f9c }));
  stripe.position.set(0, 1.0, 0);
  tilt.add(stripe);
  for (const sx of [-0.74, 0.74]) for (const z of [-1.4, -0.5, 0.5, 1.4]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.5), MAT.glass);
    win.position.set(sx, 1.55, z);
    tilt.add(win);
  }
  axleSet(tilt, wheels, [-0.58, 0.58], [1.3, -1.3], 0.24, 0.09);
  g.userData = { tilt, wheels, rods, len: 5.4, sleek: true };
  scene.add(g);
  return g;
}
function makePassenger(i) {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 4.4, 16), MAT.white);
  body.geometry.rotateX(Math.PI / 2);
  body.position.y = 1.25;
  tilt.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.47, 0.16, 4.0), new THREE.MeshLambertMaterial({ color: 0x1c4f9c }));
  stripe.position.set(0, 1.0, 0);
  tilt.add(stripe);
  for (const sx of [-0.71, 0.71]) for (const z of [-1.5, -0.6, 0.3, 1.2]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.55), MAT.glass);
    win.position.set(sx, 1.55, z);
    tilt.add(win);
  }
  axleSet(tilt, wheels, [-0.58, 0.58], [1.2, -1.2], 0.24, 0.09);
  g.userData = { tilt, wheels, rods, len: 4.8, sleek: true };
  scene.add(g);
  return g;
}
function makeHopper() {
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  g.add(tilt);
  const wheels = [], rods = [];
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 2.9), new THREE.MeshLambertMaterial({ color: 0x4a4f55 }));
  body.position.y = 1.15;
  tilt.add(body);
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 1.0), MAT.dark);
  chute.position.y = 0.55;
  tilt.add(chute);
  const load = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 2.6), new THREE.MeshLambertMaterial({ color: 0x8a6d4a }));
  load.position.y = 1.8;
  tilt.add(load);
  tilt.add(truck(1.6, wheels));
  g.userData = { tilt, wheels, rods, len: 3.1 };
  scene.add(g);
  return g;
}
function tag(g, len) { g.userData.len = len; return g; }

const TRAINS = [
  { name: 'Steam 1880s', maxSpeed: 9, mphK: 2.2, sound: 'steam', horn: 'whistle',
    build: () => [tag(makeLoco(), 5.2), makeTender(), makeBoxcar(), makeFlatcar(), makeCaboose()] },
  { name: 'Trolley 1910s', maxSpeed: 6, mphK: 2.2, sound: 'electric', horn: 'bell',
    build: () => [makeTram(true), makeTram(false)] },
  { name: 'Diesel 1950s', maxSpeed: 11, mphK: 3.0, sound: 'diesel', horn: 'horn',
    build: () => [makeDiesel(true), makeBoxcar(), makeFlatcar(), makeCaboose()] },
  { name: 'Freight diesel', maxSpeed: 13, mphK: 3.0, sound: 'diesel', horn: 'horn',
    build: () => [makeDiesel(false), makeHopper(), makeHopper(), makeBoxcar()] },
  { name: 'Bullet train', maxSpeed: 20, mphK: 7.5, sound: 'electric', horn: 'horn',
    build: () => [makeBullet(), makePassenger(0), makePassenger(1), makePassenger(2)] },
];

const train = { parts: [], offs: [], idx: 0 };
function loadTrain(idx) {
  for (const p of train.parts) scene.remove(p);
  train.idx = idx;
  const t = TRAINS[idx];
  train.parts = t.build();
  for (const part of train.parts) {
    part.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
  train.offs = [];
  let acc = 0;
  for (let i = 0; i < train.parts.length; i++) {
    if (i > 0) acc += train.parts[i - 1].userData.len / 2 + 0.45 + train.parts[i].userData.len / 2;
    train.offs.push(acc);
  }
  S.MAX_SPEED = t.maxSpeed;
  if (S.targetSpeed > t.maxSpeed) S.targetSpeed = t.maxSpeed;
  S.speed = Math.min(S.speed, t.maxSpeed);
}
loadTrain(0);

function placeCars() {
  for (let i = 0; i < train.parts.length; i++) {
    const s = (S.s - train.offs[i] + L) % L;
    const u = s / L;
    const p = curve.getPointAt(u), tan = curve.getTangentAt(u);
    train.parts[i].position.copy(p);
    m4.lookAt(p, p.clone().sub(tan), up);
    train.parts[i].quaternion.setFromRotationMatrix(m4);
  }
}
placeCars();

/* ---------- smoke ---------- */
const puffs = [];
const puffGeo = new THREE.SphereGeometry(0.22, 8, 8);
let puffTimer = 0;
function updateSmoke(dt) {
  puffTimer -= dt;
  const stack = train.parts[0].userData.stack;
  if (stack && S.speed > 0.4 && puffTimer <= 0) {
    puffTimer = Math.max(0.16, 0.5 - S.speed * 0.035);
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

/* ---------- sound (synth: chuff + whistle) ---------- */
let AC = null, masterGain = null, noiseBuf = null;
function ensureAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  AC = new Ctx();
  masterGain = AC.createGain();
  masterGain.gain.value = 0.6;
  masterGain.connect(AC.destination);
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function chuff(vol) {
  if (!AC) return;
  const src = AC.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 320 + Math.random() * 180;
  f.Q.value = 0.8;
  const g = AC.createGain();
  g.gain.setValueAtTime(vol, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.16);
  src.connect(f); f.connect(g); g.connect(masterGain);
  src.start(AC.currentTime, Math.random() * 0.5, 0.2);
}
function whistle() {
  if (!AC) return;
  const t0 = AC.currentTime;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.06);
  g.gain.setValueAtTime(0.3, t0 + 0.7);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1);
  const lp = AC.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 2200;
  g.connect(lp); lp.connect(masterGain);
  for (const freq of [554, 659, 831]) {
    const o = AC.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const lfo = AC.createOscillator();
    lfo.frequency.value = 5.5;
    const lg = AC.createGain();
    lg.gain.value = 4;
    lfo.connect(lg); lg.connect(o.frequency);
    o.connect(g);
    o.start(t0); o.stop(t0 + 1.2);
    lfo.start(t0); lfo.stop(t0 + 1.2);
  }
}
function horn() {
  if (!AC) return;
  const t0 = AC.currentTime;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.05);
  g.gain.setValueAtTime(0.25, t0 + 0.6);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.9);
  const lp = AC.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 900;
  g.connect(lp); lp.connect(masterGain);
  for (const freq of [233, 311]) {
    const o = AC.createOscillator();
    o.type = 'square';
    o.frequency.value = freq;
    o.connect(g);
    o.start(t0); o.stop(t0 + 1.0);
  }
}
function bell() {
  if (!AC) return;
  const t0 = AC.currentTime;
  for (let i = 0; i < 2; i++) {
    const o = AC.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 880;
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t0 + i * 0.25);
    g.gain.exponentialRampToValueAtTime(0.3, t0 + i * 0.25 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.25 + 0.35);
    o.connect(g); g.connect(masterGain);
    o.start(t0 + i * 0.25); o.stop(t0 + i * 0.25 + 0.4);
  }
}
/* persistent diesel rumble + electric hum */
const snd = { dieselGain: null, humOsc: null, humGain: null };
function ensureEngine() {
  if (!AC || snd.dieselGain) return;
  const dg = AC.createGain(); dg.gain.value = 0;
  dg.connect(masterGain);
  const nf = AC.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 110;
  const nsrc = AC.createBufferSource(); nsrc.buffer = noiseBuf; nsrc.loop = true;
  nsrc.connect(nf); nf.connect(dg); nsrc.start();
  const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 46;
  const og = AC.createGain(); og.gain.value = 0.5;
  o.connect(og); og.connect(dg); o.start();
  snd.dieselGain = dg;
  const h = AC.createOscillator(); h.type = 'sine'; h.frequency.value = 220;
  const hg = AC.createGain(); hg.gain.value = 0;
  h.connect(hg); hg.connect(masterGain); h.start();
  snd.humOsc = h; snd.humGain = hg;
}
addEventListener('pointerdown', ensureAudio, { once: false });
addEventListener('keydown', ensureAudio, { once: false });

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

const built = new THREE.Group();
scene.add(built);

function spawnObject(o) {
  const g = FACTORY[o.type]();
  g.position.set(o.x, 0, o.z);
  g.rotation.y = o.rot || 0;
  const sc = o.scale || 1;
  g.scale.set(sc, sc, sc);
  g.traverse(ob => { if (ob.isMesh) { ob.castShadow = true; ob.receiveShadow = true; } });
  g.userData.idx = S.objects.length;
  built.add(g);
  S.objects.push(o);
}
function rebuild() {
  while (built.children.length) built.remove(built.children[0]);
  const objs = S.objects; S.objects = [];
  objs.forEach(spawnObject);
}
[[6, 8], [-4, 12], [14, 4], [-14, -8], [24, -16], [-24, 10], [2, -18], [18, 14]].forEach(p => spawnObject({ type: 'tree', x: p[0], z: p[1], rot: 0, scale: 1 }));
spawnObject({ type: 'house', x: 10, z: 22, rot: 0.4, scale: 1 });
spawnObject({ type: 'house', x: -18, z: -2, rot: 1.2, scale: 1 });
spawnObject({ type: 'rock', x: 30, z: 10, rot: 0, scale: 1 });

/* ---------- fixed scenery: station + water tower ---------- */
{
  const st = new THREE.Group();
  const plat = new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 2.4), new THREE.MeshLambertMaterial({ color: 0xb9a27e }));
  plat.position.y = 0.25;
  st.add(plat);
  const shed = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 1.8), new THREE.MeshLambertMaterial({ color: 0x9c3a2b }));
  shed.position.set(-2.2, 1.25, 0.4);
  st.add(shed);
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 2.1), MAT.black);
  shedRoof.position.set(-2.2, 2.32, 0.4);
  st.add(shedRoof);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 0.08), new THREE.MeshLambertMaterial({ color: 0xf2e6c8 }));
  sign.position.set(-2.2, 3.1, 0.4);
  st.add(sign);
  st.position.set(10, 0, 33.6);
  st.rotation.y = Math.PI;
  st.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(st);

  const wt = new THREE.Group();
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.8, 12), new THREE.MeshLambertMaterial({ color: 0x7a5a3a }));
  tank.position.y = 3.4;
  wt.add(tank);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.8, 12), MAT.black);
  cone.position.y = 4.7;
  wt.add(cone);
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 6), MAT.wood);
    const a = i * Math.PI / 2 + Math.PI / 4;
    leg.position.set(Math.cos(a) * 0.9, 1.3, Math.sin(a) * 0.9);
    wt.add(leg);
  }
  wt.position.set(-33, 0, 2);
  wt.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(wt);
}

/* ---------- input ---------- */
function toggleMode() {
  S.mode = S.mode === 'drive' ? 'explore' : 'drive';
  if (S.mode === 'drive') { S.speed = 0; S.targetSpeed = 2; }
  else { S.targetSpeed = 0; }
  renderButtons();
}
function setTool(t) { S.tool = t; renderButtons(); }
function throttle(d) { S.targetSpeed = Math.max(0, Math.min(S.MAX_SPEED, S.targetSpeed + d)); }
function cycleView() {
  S.view = S.view === 'chase' ? 'cab' : S.view === 'cab' ? 'side' : 'chase';
  if (S.view === 'chase') { S.chaseYaw = 0; S.chaseH = 3.5; }
  if (S.view === 'cab') { S.cabYaw = 0; S.cabPitch = 0; }
  if (S.view === 'side') S.sideAnchor = null;
  renderButtons();
}

addEventListener('keydown', e => {
  keys.add(e.key.toLowerCase());
  if (e.key === 'e') toggleMode();
  if (e.key.toLowerCase() === 'c' && S.mode === 'drive') cycleView();
  if (e.key === '1') setTool('tree');
  if (e.key === '2') setTool('rock');
  if (e.key === '3') setTool('house');
  if (e.key === '4') setTool('erase');
  if (e.key.toLowerCase() === 'w' && S.mode === 'drive') { ensureAudio(); ensureEngine(); const t = TRAINS[train.idx]; (t.horn === 'whistle' ? whistle : t.horn === 'bell' ? bell : horn)(); }
});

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
  if (S.mode === 'drive') {
    if (S.view === 'chase') {
      S.chaseYaw += dx * 0.006;
      S.chaseH = Math.max(1.2, Math.min(9, S.chaseH + dy * 0.012));
    } else if (S.view === 'cab') {
      S.cabYaw = Math.max(-1.2, Math.min(1.2, S.cabYaw + dx * 0.004));
      S.cabPitch = Math.max(-0.5, Math.min(0.45, S.cabPitch + dy * 0.003));
    }
    return;
  }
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
    const t = TRAINS[train.idx];
    const ws = document.createElement('button'); ws.className = 'btn'; ws.textContent = t.horn === 'whistle' ? 'Whistle' : t.horn === 'bell' ? 'Bell' : 'Horn';
    ws.onclick = () => { ensureAudio(); ensureEngine(); (t.horn === 'whistle' ? whistle : t.horn === 'bell' ? bell : horn)(); };
    const shortNames = ['Steam', 'Trolley', 'Diesel', 'Freight', 'Bullet'];
    TRAINS.forEach((tt, i) => {
      const eb = document.createElement('button');
      eb.className = 'btn' + (i === train.idx ? ' active' : '');
      eb.textContent = shortNames[i] || tt.name;
      eb.title = tt.name;
      eb.onclick = () => { loadTrain(i); renderButtons(); };
      bar.appendChild(eb);
    });
    const vb = document.createElement('button');
    vb.className = 'btn';
    vb.textContent = 'Camera: ' + (S.view === 'chase' ? 'Chase' : S.view === 'cab' ? 'Cab' : 'Trackside');
    vb.onclick = () => { cycleView(); renderButtons(); };
    bar.append(dn, sl, ws, vb);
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
    const cv = document.createElement('button'); cv.className = 'btn'; cv.textContent = 'Camera';
    cv.onclick = () => { S.mode = 'drive'; S.speed = 0; S.targetSpeed = 2; cycleView(); renderButtons(); };
    bar.append(cv);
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
let chuffAcc = 0;
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);

  S.speed += (S.targetSpeed - S.speed) * Math.min(1, dt * 2.2);
  S.s = (S.s + S.speed * dt) % L;
  S.dist += S.speed * dt;
  placeCars();
  updateSmoke(dt);

  // wheels spin, coupling rods pump, bodies sway
  for (let i = 0; i < train.parts.length; i++) {
    const ud = train.parts[i].userData;
    for (const w of ud.wheels) w.rotation.x = S.dist / w.userData.r;
    if (ud.rods && ud.rods.length && ud.R) {
      const phase = S.dist / ud.R;
      for (const rod of ud.rods) {
        if (rod.userData.sx !== undefined) {
          rod.position.x = rod.userData.sx + Math.cos(phase) * 0.13;
          rod.position.y = ud.R + Math.sin(phase) * 0.13;
        } else {
          rod.position.y = ud.R + Math.sin(phase) * 0.16;
        }
      }
    }
    if (ud.tilt) {
      const u1 = (S.s - train.offs[i] + L) % L / L;
      const t1 = curve.getTangentAt(u1);
      const t2 = curve.getTangentAt(((S.s - train.offs[i] + 3) % L + L) % L / L);
      const cross = new THREE.Vector3().crossVectors(t1, t2);
      const targetRoll = Math.max(-0.1, Math.min(0.1, cross.y * S.speed * 0.09));
      ud.roll = (ud.roll || 0) + (targetRoll - (ud.roll || 0)) * Math.min(1, dt * 4);
      ud.tilt.rotation.z = ud.roll;
      ud.tilt.position.y = Math.abs(Math.sin(S.dist * 1.7)) * 0.02 * Math.min(1, S.speed / 3);
    }
  }

  // per-era engine sound
  const era = TRAINS[train.idx];
  if (AC && snd.dieselGain) {
    if (era.sound === 'steam') {
      if (S.speed > 0.3) {
        chuffAcc += dt * (S.speed / (2 * Math.PI * 0.42)) * 4;
        while (chuffAcc >= 1) {
          chuffAcc -= 1;
          chuff(0.1 + (S.speed / S.MAX_SPEED) * 0.28);
        }
      }
      snd.dieselGain.gain.setTargetAtTime(0, AC.currentTime, 0.1);
      snd.humGain.gain.setTargetAtTime(0, AC.currentTime, 0.1);
    } else if (era.sound === 'diesel') {
      const on = S.targetSpeed > 0.1 ? 1 : 0;
      snd.dieselGain.gain.setTargetAtTime(on * (0.12 + (S.speed / S.MAX_SPEED) * 0.2), AC.currentTime, 0.15);
      snd.humGain.gain.setTargetAtTime(0, AC.currentTime, 0.1);
    } else {
      const on = S.speed > 0.2 ? 1 : 0;
      snd.humOsc.frequency.setTargetAtTime(180 + S.speed * 16, AC.currentTime, 0.1);
      snd.humGain.gain.setTargetAtTime(on * 0.05, AC.currentTime, 0.2);
      snd.dieselGain.gain.setTargetAtTime(0, AC.currentTime, 0.1);
    }
  }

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
    const p = curve.getPointAt(S.s / L), tan = curve.getTangentAt(S.s / L);
    const side3 = new THREE.Vector3().crossVectors(tan, up).normalize();
    const bob = Math.sin(S.dist * 2.6) * 0.02 * Math.min(1, S.speed / 3);
    if (S.view === 'cab') {
      const eye = p.clone()
        .addScaledVector(tan, -1.0)
        .addScaledVector(side3, 0.42)
        .add(new THREE.Vector3(0, 1.92 + bob, 0));
      camera.position.copy(eye);
      const look = eye.clone().addScaledVector(tan, 10).applyAxisAngle(up, S.cabYaw);
      look.y += S.cabPitch * 10;
      camera.lookAt(look);
      hint.textContent = 'cab view · drag to look around · C key or View button to switch';
    } else if (S.view === 'side') {
      if (!S.sideAnchor) S.sideAnchor = p.clone().addScaledVector(side3, 7).setY(1.4);
      if (S.sideAnchor.distanceTo(p) > 46) S.sideAnchor.copy(p).addScaledVector(tan, 18).addScaledVector(side3, 7).setY(1.4);
      camera.position.lerp(S.sideAnchor, Math.min(1, dt * 5));
      camera.lookAt(p.clone().add(new THREE.Vector3(0, 1.2, 0)));
      hint.textContent = 'trackside view · watch the train roll past · View button to switch';
    } else {
      const behind = tan.clone().multiplyScalar(-8).applyAxisAngle(up, S.chaseYaw);
      const want = p.clone().add(behind).add(new THREE.Vector3(0, S.chaseH, 0));
      camera.position.lerp(want, Math.min(1, dt * 3));
      camera.lookAt(p.clone().addScaledVector(tan, 6).add(new THREE.Vector3(0, 1, 0)));
      hint.textContent = 'chase view · drag to swing the camera around the train · C key to switch views';
    }
  }
  speedo.textContent = Math.round(S.speed * TRAINS[train.idx].mphK) + ' mph';

  renderer.render(scene, camera);
}
tick();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
