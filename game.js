/* Baran City — мини-GTA в браузере (Three.js) */
(() => {
'use strict';

// ---------- Константы мира ----------
const CELL = 50;            // шаг сетки улиц
const NB   = 8;             // кварталов по стороне
const ROAD = 14;            // ширина дороги
const HALF = NB * CELL / 2;
const WORLD = HALF + ROAD / 2;                       // край мира
const S = []; for (let i = 0; i <= NB; i++) S.push(i * CELL - HALF); // осевые линии улиц

const TEST = location.search.indexOf('shot') >= 0;   // режим автоскриншота

// ---------- Рендер / сцена ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc8e8);
scene.fog = new THREE.Fog(0x9fc8e8, 140, 460);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 900);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x6b6b5a, 0.9));
const sun = new THREE.DirectionalLight(0xfff1d6, 1.15);
sun.position.set(140, 200, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -260; sun.shadow.camera.right = 260;
sun.shadow.camera.top = 260;   sun.shadow.camera.bottom = -260;
sun.shadow.camera.far = 700;
scene.add(sun);

// ---------- Город ----------
const parks = new Set();
while (parks.size < 9) parks.add(((Math.random() * NB) | 0) + '_' + ((Math.random() * NB) | 0));

function makeGroundTexture() {
  const px = 1024, c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d'), k = px / (2 * WORLD);
  const W = v => (v + WORLD) * k;
  g.fillStyle = '#3a3b40'; g.fillRect(0, 0, px, px);            // асфальт
  for (let i = 0; i < NB; i++) for (let j = 0; j < NB; j++) {
    const x0 = S[i] + ROAD / 2, z0 = S[j] + ROAD / 2, w = CELL - ROAD;
    if (parks.has(i + '_' + j)) {
      g.fillStyle = '#4e8a4e'; g.fillRect(W(x0), W(z0), w * k, w * k);
      g.fillStyle = '#5c9c58'; g.fillRect(W(x0 + 4), W(z0 + 4), (w - 8) * k, (w - 8) * k);
    } else {
      g.fillStyle = '#8e9096'; g.fillRect(W(x0), W(z0), w * k, w * k);      // тротуар
      g.fillStyle = '#7c7e85'; g.fillRect(W(x0 + 3), W(z0 + 3), (w - 6) * k, (w - 6) * k);
    }
  }
  g.strokeStyle = '#d8c84a'; g.lineWidth = Math.max(1, 0.5 * k);
  g.setLineDash([4 * k, 4 * k]);
  for (let i = 0; i <= NB; i++) {
    g.beginPath(); g.moveTo(W(S[i]), 0); g.lineTo(W(S[i]), px); g.stroke();
    g.beginPath(); g.moveTo(0, W(S[i])); g.lineTo(px, W(S[i])); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(2 * WORLD, 2 * WORLD),
  new THREE.MeshLambertMaterial({ map: makeGroundTexture() })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function makeWindowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = Math.random() < 0.25 ? '#ffe9a8' : '#2a3140';
    g.fillRect(x * 16 + 4, y * 16 + 4, 8, 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const windowTex = makeWindowTexture();

const solids = [];   // AABB зданий для коллизий
const palette = [0xb9b0a2, 0x9aa7b8, 0xc9b8a0, 0x8f8f97, 0xb87f6d, 0x7f9a8a, 0xa89ab8, 0xd0c8b0];

(function buildCity() {
  for (let i = 0; i < NB; i++) for (let j = 0; j < NB; j++) {
    if (parks.has(i + '_' + j)) continue;
    const x0 = S[i] + ROAD / 2, z0 = S[j] + ROAD / 2;
    const lotW = (CELL - ROAD - 8 - 2) / 2;                 // 2×2 участка в квартале
    for (let li = 0; li < 2; li++) for (let lj = 0; lj < 2; lj++) {
      if (Math.random() < 0.18) continue;
      const cx = x0 + 4 + li * (lotW + 2) + lotW / 2;
      const cz = z0 + 4 + lj * (lotW + 2) + lotW / 2;
      const w = 8 + Math.random() * (lotW - 8);
      const d = 8 + Math.random() * (lotW - 8);
      const h = 8 + Math.random() * 26;
      const color = new THREE.Color(palette[(Math.random() * palette.length) | 0]);
      color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
      const tex = windowTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 5)));
      const side = new THREE.MeshLambertMaterial({ color, map: tex });
      const roof = new THREE.MeshLambertMaterial({ color: color.clone().multiplyScalar(0.55) });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        [side, side, roof, roof, side, side]
      );
      mesh.position.set(cx, h / 2, cz);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      solids.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
    }
  }
})();

// выталкивание круга радиуса r из зданий; возвращает [x, z, былоСтолкновение]
function collide(x, z, r) {
  let hit = false;
  for (const b of solids) {
    if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) {
      const dx1 = x - (b.x0 - r), dx2 = (b.x1 + r) - x;
      const dz1 = z - (b.z0 - r), dz2 = (b.z1 + r) - z;
      const m = Math.min(dx1, dx2, dz1, dz2);
      if (m === dx1) x = b.x0 - r; else if (m === dx2) x = b.x1 + r;
      else if (m === dz1) z = b.z0 - r; else z = b.z1 + r;
      hit = true;
    }
  }
  return [x, z, hit];
}

const angDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};

// ---------- Машины ----------
const carColors = [0xc0392b, 0x2980b9, 0xf1c40f, 0x27ae60, 0xecf0f1, 0x8e44ad, 0x2c3e50, 0xe67e22];
const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 10);
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });

function makeCarMesh(colorHex, police) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 4.6),
    new THREE.MeshLambertMaterial({ color: colorHex }));
  body.position.y = 0.6; body.castShadow = true; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.62, 2.3),
    new THREE.MeshLambertMaterial({ color: 0x20242c }));
  cab.position.set(0, 1.2, -0.3); cab.castShadow = true; g.add(cab);
  for (const [wx, wz] of [[1.08, 1.55], [-1.08, 1.55], [1.08, -1.5], [-1.08, -1.5]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2; w.position.set(wx, 0.42, wz); g.add(w);
  }
  if (police) {
    const lr = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.5),
      new THREE.MeshLambertMaterial({ color: 0xff2222, emissive: 0xff0000 }));
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.5),
      new THREE.MeshLambertMaterial({ color: 0x2244ff, emissive: 0x0000ff }));
    lr.position.set(0.45, 1.62, -0.3); lb.position.set(-0.45, 1.62, -0.3);
    g.add(lr); g.add(lb);
    g.userData.lights = [lr, lb];
  }
  scene.add(g);
  return g;
}

const cars = [];
function spawnAICar() {
  const axis = Math.random() < 0.5 ? 'x' : 'z';
  const line = 1 + ((Math.random() * (NB - 1)) | 0);
  const dir = Math.random() < 0.5 ? 1 : -1;
  const along = (Math.random() * 2 - 1) * (HALF - 20);
  const c = {
    mesh: makeCarMesh(carColors[(Math.random() * carColors.length) | 0], false),
    ai: true, police: false, axis, line, dir, lastK: -1,
    x: axis === 'x' ? along : S[line] + (dir > 0 ? -3 : 3),
    z: axis === 'x' ? S[line] + (dir > 0 ? 3 : -3) : along,
    a: 0, v: 8,
  };
  cars.push(c);
}
function spawnParkedCar() {
  const axis = Math.random() < 0.5 ? 'x' : 'z';
  const line = (Math.random() * (NB + 1)) | 0;
  const side = Math.random() < 0.5 ? 5.3 : -5.3;
  const along = (Math.random() * 2 - 1) * (HALF - 15);
  const c = {
    mesh: makeCarMesh(carColors[(Math.random() * carColors.length) | 0], false),
    ai: false, police: false, v: 0, lastK: -1,
    x: axis === 'x' ? along : S[line] + side,
    z: axis === 'x' ? S[line] + side : along,
    a: axis === 'x' ? Math.PI / 2 : 0,
  };
  cars.push(c);
}
for (let i = 0; i < 14; i++) spawnAICar();
for (let i = 0; i < 12; i++) spawnParkedCar();

// ---------- Пешеходы ----------
const peds = [];
const pedShirt = [0xd35400, 0x2e86c1, 0x117a65, 0x884ea0, 0xb03a2e, 0xf4d03f, 0x5d6d7e, 0xf5b7b1];

function makePedMesh(shirtHex) {
  const g = new THREE.Group();
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.32),
    new THREE.MeshLambertMaterial({ color: 0x2b2f3a }));
  legs.position.y = 0.48; legs.castShadow = true; g.add(legs);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.85, 0.4),
    new THREE.MeshLambertMaterial({ color: shirtHex }));
  torso.position.y = 1.37; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10),
    new THREE.MeshLambertMaterial({ color: 0xe8b98c }));
  head.position.y = 2.05; head.castShadow = true; g.add(head);
  scene.add(g);
  return g;
}

function randomSidewalkPos() {
  for (let tries = 0; tries < 40; tries++) {
    const x = (Math.random() * 2 - 1) * (HALF - 5);
    const z = (Math.random() * 2 - 1) * (HALF - 5);
    const [, , hit] = collide(x, z, 0.8);
    if (!hit) return [x, z];
  }
  return [0, 0];
}

for (let i = 0; i < 36; i++) {
  const [x, z] = randomSidewalkPos();
  peds.push({
    mesh: makePedMesh(pedShirt[(Math.random() * pedShirt.length) | 0]),
    x, z, a: Math.random() * Math.PI * 2,
    timer: 1 + Math.random() * 4, dead: false, deadTimer: 0,
  });
}

// ---------- Игрок ----------
const player = {
  x: 0, z: 6, a: 0, hp: 100, money: 0,
  mesh: makePedMesh(0x2e8b57),
  mode: 'foot', car: null, dead: false, deadTimer: 0,
};

let wanted = 0;
const cops = [];
function addWanted(n) { wanted = Math.min(5, wanted + n); }

function spawnCop() {
  const line = (Math.random() * (NB + 1)) | 0;
  const edge = Math.random() < 0.5 ? -(HALF - 5) : (HALF - 5);
  const onX = Math.random() < 0.5;
  const c = {
    mesh: makeCarMesh(0xf4f6f7, true),
    police: true, ai: false, v: 0, cool: 0,
    x: onX ? edge : S[line], z: onX ? S[line] : edge,
    a: 0,
  };
  cops.push(c);
}
function removeCop(c) {
  scene.remove(c.mesh);
  cops.splice(cops.indexOf(c), 1);
}

// ---------- Деньги ----------
function makeMoneyMesh() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#2ecc40'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
  g.fillStyle = '#0a3d12'; g.font = 'bold 42px Arial';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 32, 34);
  const t = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
  s.scale.set(1.4, 1.4, 1);
  scene.add(s);
  return s;
}
const pickups = [];
for (let i = 0; i < 25; i++) {
  const [x, z] = randomSidewalkPos();
  const s = makeMoneyMesh();
  s.position.set(x, 1.1, z);
  pickups.push({ mesh: s, x, z, taken: false, timer: 0 });
}

// ---------- Ввод ----------
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyE') tryEnterExit();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('contextmenu', e => e.preventDefault());

const fwd = () => keys.KeyW || keys.ArrowUp;
const back = () => keys.KeyS || keys.ArrowDown;
const left = () => keys.KeyA || keys.ArrowLeft;
const right = () => keys.KeyD || keys.ArrowRight;

let camYaw = Math.PI, camPitch = 0.25;
let locked = false;

const overlay = document.getElementById('overlay');
const wastedEl = document.getElementById('wasted');
const crosshair = document.getElementById('crosshair');

overlay.addEventListener('click', () => {
  initAudio();
  renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock();
  overlay.style.display = 'none';
});
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked && !player.dead && !TEST) overlay.style.display = 'flex';
});
addEventListener('mousemove', e => {
  if (!locked) return;
  camYaw -= e.movementX * 0.0026;
  camPitch = Math.max(-0.45, Math.min(0.9, camPitch + e.movementY * 0.0022));
});

let shootCool = 0;
addEventListener('mousedown', e => {
  if (e.button === 0 && locked && player.mode === 'foot' && !player.dead) shoot();
});
if (TEST) overlay.style.display = 'none';

// ---------- Звук ----------
let actx = null;
function initAudio() {
  if (!actx) try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
}
function beep(freq, dur, type, vol) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(actx.destination);
  o.start(); o.stop(actx.currentTime + dur);
}

// ---------- Действия ----------
function tryEnterExit() {
  if (player.dead) return;
  if (player.mode === 'drive') {
    const car = player.car;
    const lx = Math.cos(car.a), lz = -Math.sin(car.a);
    let px = car.x + lx * 2.4, pz = car.z + lz * 2.4;
    [px, pz] = collide(px, pz, 0.5);
    player.x = px; player.z = pz;
    player.mode = 'foot'; player.car = null;
    player.mesh.visible = true;
    car.v = 0;
    beep(300, 0.08, 'square', 0.15);
    return;
  }
  let best = null, bestD = 4.5;
  for (const c of cars.concat(cops)) {
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (d < bestD) { bestD = d; best = c; }
  }
  if (!best) return;
  if (best.police) {                       // угон полицейской машины
    removeCopFromList(best);
    addWanted(2);
  } else if (best.ai && Math.abs(best.v) > 0.5) {
    addWanted(1);                          // угон на ходу — преступление
  }
  best.ai = false;
  player.mode = 'drive'; player.car = best;
  player.mesh.visible = false;
  beep(440, 0.1, 'square', 0.15);
}
function removeCopFromList(c) {
  const i = cops.indexOf(c);
  if (i >= 0) { cops.splice(i, 1); cars.push(c); c.police = false; }
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
function shoot() {
  if (shootCool > 0) return;
  shootCool = 0.28;
  beep(160, 0.09, 'sawtooth', 0.35);
  camera.getWorldDirection(_v1);
  let hitPed = null, hitT = 70;
  for (const p of peds) {
    if (p.dead) continue;
    _v2.set(p.x, 1.2, p.z).sub(camera.position);
    const t = _v2.dot(_v1);
    if (t < 1 || t > hitT) continue;
    const dist = Math.sqrt(Math.max(0, _v2.lengthSq() - t * t));
    if (dist < 1.0) { hitPed = p; hitT = t; }
  }
  if (hitPed) killPed(hitPed, true);
}

function killPed(p, byPlayer) {
  p.dead = true;
  p.deadTimer = 25;
  p.mesh.rotation.x = -Math.PI / 2;
  p.mesh.position.y = 0.35;
  if (byPlayer) { addWanted(1); beep(90, 0.2, 'sawtooth', 0.25); }
}

function damagePlayer(n) {
  if (player.dead) return;
  player.hp -= n;
  beep(110, 0.15, 'sawtooth', 0.3);
  if (player.hp <= 0) {
    player.hp = 0; player.dead = true; player.deadTimer = 3;
    wastedEl.style.display = 'flex';
    if (player.mode === 'drive') {
      player.car.v = 0; player.car = null; player.mode = 'foot';
    }
    player.mesh.visible = true;
    player.mesh.rotation.x = -Math.PI / 2;
    player.mesh.position.y = 0.35;
  }
}

function respawn() {
  player.dead = false;
  player.hp = 100;
  player.money = Math.max(0, player.money - 300);
  wanted = 0;
  while (cops.length) removeCop(cops[0]);
  player.x = 0; player.z = 6;
  player.mesh.rotation.x = 0;
  wastedEl.style.display = 'none';
}

// ---------- Обновление ----------
function updateFoot(dt) {
  const sp = (keys.ShiftLeft || keys.ShiftRight) ? 10 : 6;
  let mx = 0, mz = 0;
  if (fwd()) { mx += Math.sin(camYaw); mz += Math.cos(camYaw); }
  if (back()) { mx -= Math.sin(camYaw); mz -= Math.cos(camYaw); }
  if (left()) { mx += Math.cos(camYaw); mz -= Math.sin(camYaw); }
  if (right()) { mx -= Math.cos(camYaw); mz += Math.sin(camYaw); }
  const len = Math.hypot(mx, mz);
  if (len > 0.01) {
    mx /= len; mz /= len;
    player.x += mx * sp * dt;
    player.z += mz * sp * dt;
    player.a = Math.atan2(mx, mz);
  }
  [player.x, player.z] = collide(player.x, player.z, 0.5);
  player.x = Math.max(-WORLD + 1, Math.min(WORLD - 1, player.x));
  player.z = Math.max(-WORLD + 1, Math.min(WORLD - 1, player.z));
  player.mesh.position.set(player.x, 0, player.z);
  player.mesh.rotation.y = player.a;
}

function updatePlayerCar(car, dt) {
  let acc = 0;
  if (fwd()) acc = 14;
  else if (back()) acc = car.v > 0.5 ? -18 : -8;
  car.v += acc * dt;
  car.v -= car.v * 0.6 * dt;                       // сопротивление
  if (keys.Space) car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), 30 * dt);
  car.v = Math.max(-10, Math.min(26, car.v));
  let steer = 0;
  if (left()) steer = 1;
  if (right()) steer = -1;
  car.a += steer * 1.9 * dt * Math.max(-1, Math.min(1, car.v / 9));
  car.x += Math.sin(car.a) * car.v * dt;
  car.z += Math.cos(car.a) * car.v * dt;
  let hit;
  [car.x, car.z, hit] = collide(car.x, car.z, 1.7);
  if (hit) car.v *= -0.3;
  if (Math.abs(car.x) > WORLD - 2 || Math.abs(car.z) > WORLD - 2) {
    car.x = Math.max(-WORLD + 2, Math.min(WORLD - 2, car.x));
    car.z = Math.max(-WORLD + 2, Math.min(WORLD - 2, car.z));
    car.v *= -0.3;
  }
  // столкновения с другими машинами — просто расталкиваем
  for (const o of cars.concat(cops)) {
    if (o === car) continue;
    const dx = o.x - car.x, dz = o.z - car.z;
    const d = Math.hypot(dx, dz);
    if (d < 3.4 && d > 0.01) {
      const push = (3.4 - d) / 2;
      o.x += dx / d * push; o.z += dz / d * push;
      car.x -= dx / d * push; car.z -= dz / d * push;
      car.v *= 0.75;
    }
  }
}

function updateAICar(c, dt) {
  c.a = c.axis === 'x' ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2)
                       : (c.dir > 0 ? 0 : Math.PI);
  if (c.axis === 'x') {
    c.x += c.dir * c.v * dt;
    const targetZ = S[c.line] + (c.dir > 0 ? 3 : -3);
    c.z += (targetZ - c.z) * Math.min(1, 4 * dt);
  } else {
    c.z += c.dir * c.v * dt;
    const targetX = S[c.line] + (c.dir > 0 ? -3 : 3);
    c.x += (targetX - c.x) * Math.min(1, 4 * dt);
  }
  const coord = c.axis === 'x' ? c.x : c.z;
  for (let k = 0; k <= NB; k++) {
    if (Math.abs(coord - S[k]) < 0.7 && c.lastK !== k) {
      c.lastK = k;
      const atEdge = (k === 0 && c.dir < 0) || (k === NB && c.dir > 0);
      if (atEdge || Math.random() < 0.4) {
        const j = c.line;                 // индекс улицы, на которой стояли
        c.axis = c.axis === 'x' ? 'z' : 'x';
        c.line = k;
        c.dir = j === 0 ? 1 : j === NB ? -1 : (Math.random() < 0.5 ? 1 : -1);
        c.lastK = j;
      }
      break;
    }
  }
}

function updateCop(c, dt) {
  const tx = player.mode === 'drive' ? player.car.x : player.x;
  const tz = player.mode === 'drive' ? player.car.z : player.z;
  const want = Math.atan2(tx - c.x, tz - c.z);
  const d = angDiff(want, c.a);
  c.a += Math.max(-2.4 * dt, Math.min(2.4 * dt, d));
  c.v += (19 - c.v) * 0.8 * dt;
  c.x += Math.sin(c.a) * c.v * dt;
  c.z += Math.cos(c.a) * c.v * dt;
  let hit;
  [c.x, c.z, hit] = collide(c.x, c.z, 1.7);
  if (hit) c.v *= 0.2;
  c.cool = Math.max(0, c.cool - dt);
  const pd = Math.hypot(tx - c.x, tz - c.z);
  if (pd < 3.4 && c.cool <= 0) {
    c.cool = 1.2;
    if (player.mode === 'drive') {
      damagePlayer(8);
      player.car.v *= 0.6;
      c.v = -4;
    } else {
      damagePlayer(30);
      const kx = player.x - c.x, kz = player.z - c.z, kd = Math.hypot(kx, kz) || 1;
      player.x += kx / kd * 3; player.z += kz / kd * 3;
    }
  }
  const t = performance.now() / 1000;
  if (c.mesh.userData.lights) {
    c.mesh.userData.lights[0].visible = Math.sin(t * 12) > 0;
    c.mesh.userData.lights[1].visible = Math.sin(t * 12) <= 0;
  }
}

function updatePeds(dt) {
  for (const p of peds) {
    if (p.dead) {
      p.deadTimer -= dt;
      if (p.deadTimer <= 0) {
        [p.x, p.z] = randomSidewalkPos();
        p.dead = false;
        p.mesh.rotation.x = 0;
        p.mesh.position.y = 0;
      }
      continue;
    }
    p.timer -= dt;
    if (p.timer <= 0) { p.a = Math.random() * Math.PI * 2; p.timer = 2 + Math.random() * 4; }
    p.x += Math.sin(p.a) * 1.6 * dt;
    p.z += Math.cos(p.a) * 1.6 * dt;
    let hit;
    [p.x, p.z, hit] = collide(p.x, p.z, 0.4);
    if (hit || Math.abs(p.x) > WORLD - 2 || Math.abs(p.z) > WORLD - 2) {
      p.a += Math.PI + (Math.random() - 0.5);
      p.x = Math.max(-WORLD + 2, Math.min(WORLD - 2, p.x));
      p.z = Math.max(-WORLD + 2, Math.min(WORLD - 2, p.z));
    }
    p.mesh.position.set(p.x, p.mesh.position.y, p.z);
    p.mesh.rotation.y = p.a;
    // сбит машиной?
    for (const c of cars.concat(cops)) {
      if (Math.abs(c.v) > 6 && Math.hypot(c.x - p.x, c.z - p.z) < 2.1) {
        killPed(p, player.mode === 'drive' && c === player.car);
        break;
      }
    }
  }
}

function updatePickups(dt) {
  for (const m of pickups) {
    if (m.taken) {
      m.timer -= dt;
      if (m.timer <= 0) {
        [m.x, m.z] = randomSidewalkPos();
        m.mesh.position.set(m.x, 1.1, m.z);
        m.mesh.visible = true;
        m.taken = false;
      }
      continue;
    }
    m.mesh.position.y = 1.1 + Math.sin(performance.now() / 300 + m.x) * 0.15;
    const px = player.mode === 'drive' ? player.car.x : player.x;
    const pz = player.mode === 'drive' ? player.car.z : player.z;
    const r = player.mode === 'drive' ? 3 : 2;
    if (Math.hypot(px - m.x, pz - m.z) < r) {
      m.taken = true; m.timer = 30; m.mesh.visible = false;
      player.money += 100;
      beep(880, 0.12, 'sine', 0.25);
    }
  }
}

// ---------- Камера ----------
function updateCamera(dt) {
  let tx, ty, tz, dist, h;
  if (player.mode === 'drive') {
    const car = player.car;
    camYaw += angDiff(car.a, camYaw) * Math.min(1, 4 * dt);
    tx = car.x; tz = car.z; ty = 1.2; dist = 10; h = 4.2;
  } else {
    tx = player.x; tz = player.z; ty = 1.6; dist = 6; h = 2.2;
  }
  const cp = player.mode === 'drive' ? 0.3 : camPitch;
  const cx = tx - Math.sin(camYaw) * Math.cos(cp) * dist;
  const cz = tz - Math.cos(camYaw) * Math.cos(cp) * dist;
  const cy = ty + h * 0.3 + Math.sin(cp) * dist;
  camera.position.set(cx, Math.max(1, cy), cz);
  camera.lookAt(tx, ty + 1, tz);
}

// ---------- HUD ----------
const starsEl = document.getElementById('stars');
const hpEl = document.getElementById('hp');
const moneyEl = document.getElementById('money');
const speedEl = document.getElementById('speed');
const hintEl = document.getElementById('hint');
const mmCtx = document.getElementById('minimap').getContext('2d');

function updateHUD() {
  const n = Math.ceil(wanted - 0.01);
  starsEl.textContent = '★'.repeat(Math.max(0, n)) + '☆'.repeat(5 - Math.max(0, n));
  hpEl.style.width = player.hp + '%';
  hpEl.style.background = player.hp > 40 ? '#37c24a' : '#d43a2f';
  moneyEl.textContent = '$' + player.money;
  if (player.mode === 'drive') {
    speedEl.textContent = Math.round(Math.abs(player.car.v) * 4.2) + ' км/ч';
    hintEl.textContent = 'E — выйти • Space — ручник';
  } else {
    speedEl.textContent = '';
    let near = false;
    for (const c of cars.concat(cops))
      if (Math.hypot(c.x - player.x, c.z - player.z) < 4.5) { near = true; break; }
    hintEl.textContent = near ? 'E — сесть в машину' : '';
  }
  crosshair.style.display = (locked && player.mode === 'foot' && !player.dead) ? 'block' : 'none';
}

function drawMinimap() {
  const g = mmCtx, sz = 150, k = sz / (2 * WORLD);
  const M = v => (v + WORLD) * k;
  g.fillStyle = '#15181e'; g.fillRect(0, 0, sz, sz);
  g.strokeStyle = '#4b4e57'; g.lineWidth = ROAD * k;
  for (let i = 0; i <= NB; i++) {
    g.beginPath(); g.moveTo(M(S[i]), 0); g.lineTo(M(S[i]), sz); g.stroke();
    g.beginPath(); g.moveTo(0, M(S[i])); g.lineTo(sz, M(S[i])); g.stroke();
  }
  g.fillStyle = '#7dde6a';
  for (const m of pickups) if (!m.taken) g.fillRect(M(m.x) - 1, M(m.z) - 1, 2, 2);
  g.fillStyle = '#8ab4f8';
  for (const c of cars) g.fillRect(M(c.x) - 1.5, M(c.z) - 1.5, 3, 3);
  g.fillStyle = '#ff4b4b';
  for (const c of cops) g.fillRect(M(c.x) - 2, M(c.z) - 2, 4, 4);
  const px = player.mode === 'drive' ? player.car.x : player.x;
  const pz = player.mode === 'drive' ? player.car.z : player.z;
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(M(px), M(pz), 3, 0, 7); g.fill();
}

// ---------- Главный цикл ----------
const clock = new THREE.Clock();
let crimeTimer = 0;

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());
  shootCool = Math.max(0, shootCool - dt);

  if (player.dead) {
    player.deadTimer -= dt;
    if (player.deadTimer <= 0) respawn();
  } else if (player.mode === 'foot') {
    updateFoot(dt);
  } else {
    updatePlayerCar(player.car, dt);
  }

  for (const c of cars) {
    if (c.ai) updateAICar(c, dt);
    c.mesh.position.set(c.x, 0, c.z);
    c.mesh.rotation.y = c.a;
  }

  // розыск и полиция
  wanted = Math.max(0, wanted - dt / 25);
  const wantCops = Math.floor(wanted + 0.001);
  while (cops.length < wantCops) spawnCop();
  while (cops.length > wantCops && cops.length > 0) removeCop(cops[cops.length - 1]);
  for (const c of cops) {
    updateCop(c, dt);
    c.mesh.position.set(c.x, 0, c.z);
    c.mesh.rotation.y = c.a;
  }

  updatePeds(dt);
  updatePickups(dt);
  updateCamera(dt);
  updateHUD();
  drawMinimap();

  renderer.render(scene, camera);
}
tick();
})();
