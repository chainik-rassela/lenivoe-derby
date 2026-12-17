// --- Безопасное хранилище (работает даже при запуске с локального диска file://) ---
const safeStorage = {
  get(key, fallback) {
    try {
      const val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch (e) {}
  }
};

const overlay = document.getElementById('overlay');
const pauseMenu = document.getElementById('pause-menu');
const titleEl = document.getElementById('title');
const resultBanner = document.getElementById('result-banner');
const hudCarName = document.getElementById('hud-car-name');
const hpBar = document.getElementById('hp-bar');
const hpNum = document.getElementById('hp-num');
const aliveEl = document.getElementById('alive');
const killsEl = document.getElementById('kills');
const bankHud = document.getElementById('bank-hud');
const menuBank = document.getElementById('menu-bank');
const menuWins = document.getElementById('menu-wins');
const prizePreview = document.getElementById('prize-preview');
const btn = document.getElementById('btn');
const pauseBtnHud = document.getElementById('pause-btn-hud');
const btnResume = document.getElementById('btn-resume');
const btnResetCar = document.getElementById('btn-reset-car');
const btnRestart = document.getElementById('btn-restart');
const btnMainMenu = document.getElementById('btn-main-menu');
const btnRulesToggle = document.getElementById('btn-rules-toggle');
const rulesBox = document.getElementById('rules-box');
const radarCanvas = document.getElementById('radar');
const rctx = radarCanvas.getContext('2d');

const ARENA = { rx: 175, ry: 115 };
const CAR_W = 4.6, CAR_H = 2.4;

const CAR_CLASSES = {
  drift: {
    name: 'КОРЧ #86',
    num: '86',
    hp: 175,
    power: 0.029,
    steer: 0.052,
    driftSteer: 0.072,
    mass: 0.85,
    dmgMult: 0.90,
    stats: { hp: 55, spd: 95, hnd: 95, pwr: 55 }
  },
  muscle: {
    name: 'БРАЙАН #77',
    num: '77',
    hp: 220,
    power: 0.025,
    steer: 0.044,
    driftSteer: 0.062,
    mass: 1.0,
    dmgMult: 1.0,
    stats: { hp: 72, spd: 75, hnd: 75, pwr: 70 }
  },
  tank: {
    name: 'ТАНК #01',
    num: '01',
    hp: 300,
    power: 0.021,
    steer: 0.036,
    driftSteer: 0.052,
    mass: 1.35,
    dmgMult: 1.25,
    stats: { hp: 100, spd: 55, hnd: 52, pwr: 95 }
  }
};

const DIFF_CONFIG = {
  easy:   { gasMult: 0.82, dodgeChance: 0.45, hpMult: 0.85, prizeMult: 0.7 },
  normal: { gasMult: 1.00, dodgeChance: 0.85, hpMult: 1.00, prizeMult: 1.0 },
  hard:   { gasMult: 1.15, dodgeChance: 1.00, hpMult: 1.18, prizeMult: 1.5 }
};

let selectedClass = 'muscle';
let selectedColor = '#2980b9';
let selectedDiff = 'normal';
let selectedCount = 8;

let playerBank = parseInt(safeStorage.get('wd1990_bank', '0'), 10) || 0;
let playerWins = parseInt(safeStorage.get('wd1990_wins', '0'), 10) || 0;

const keys = {};
let cars = [];
let particles = [];
let skidMeshes = [];
let running = false;
let paused = false;
let kills = 0;
let shake = 0;
let hitStop = 0;
let camMode = 0;
let menuOrbitAngle = 0;
let menuAnimId = null;

// --- Логика интерфейса стартового гаража (инициализируем ДО 3D, чтобы кнопки работали всегда) ---
function calcPrize() {
  const base = 500 + selectedCount * 35;
  return Math.round((base * DIFF_CONFIG[selectedDiff].prizeMult) / 10) * 10;
}

function updateMenuUI() {
  const cls = CAR_CLASSES[selectedClass];
  document.getElementById('stat-hp').style.width = cls.stats.hp + '%';
  document.getElementById('val-hp').textContent = cls.hp;
  document.getElementById('stat-spd').style.width = cls.stats.spd + '%';
  document.getElementById('val-spd').textContent = cls.stats.spd + '%';
  document.getElementById('stat-hnd').style.width = cls.stats.hnd + '%';
  document.getElementById('val-hnd').textContent = cls.stats.hnd + '%';
  document.getElementById('stat-pwr').style.width = cls.stats.pwr + '%';
  document.getElementById('val-pwr').textContent = cls.stats.pwr + '%';

  prizePreview.textContent = '$' + calcPrize();
  menuBank.textContent = '$' + playerBank;
  menuWins.textContent = playerWins;
  bankHud.textContent = '$' + playerBank;
}

document.querySelectorAll('#class-selector .class-card').forEach(card => {
  card.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#class-selector .class-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    selectedClass = card.dataset.class;
    updateMenuUI();
  });
});

document.querySelectorAll('#color-selector .swatch').forEach(sw => {
  sw.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#color-selector .swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    selectedColor = sw.dataset.color;
  });
});

document.querySelectorAll('#diff-selector .opt-btn').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#diff-selector .opt-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    selectedDiff = b.dataset.diff;
    updateMenuUI();
  });
});

document.querySelectorAll('#count-selector .opt-btn').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#count-selector .opt-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    selectedCount = parseInt(b.dataset.count, 10);
    updateMenuUI();
  });
});

if (btnRulesToggle && rulesBox) {
  btnRulesToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    rulesBox.classList.toggle('hidden');
  });
}

updateMenuUI();

// --- Инициализация 3D сцены Three.js ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1f2b19);
scene.fog = new THREE.Fog(0x1f2b19, 170, 420);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 600);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const hemiLight = new THREE.HemisphereLight(0xffeeb1, 0x3f2f21, 0.75);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff2d6, 0.95);
dirLight.position.set(100, 160, 80);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 420;
const dCam = 200;
dirLight.shadow.camera.left = -dCam;
dirLight.shadow.camera.right = dCam;
dirLight.shadow.camera.top = dCam;
dirLight.shadow.camera.bottom = -dCam;
scene.add(dirLight);

function createDirtTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#4a3828';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 3.5;
    g.fillStyle = Math.random() > 0.5 ? 'rgba(30,20,12,0.28)' : 'rgba(110,85,60,0.22)';
    g.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 16);
  return tex;
}

function buildArena3D() {
  const grassGeo = new THREE.PlaneGeometry(1000, 1000);
  const grassMat = new THREE.MeshLambertMaterial({ color: 0x24331d });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.15;
  scene.add(grass);

  const dirtMat = new THREE.MeshLambertMaterial({ map: createDirtTexture() });
  const arenaGeo = new THREE.CylinderGeometry(1, 1, 0.3, 84);
  const arenaMesh = new THREE.Mesh(arenaGeo, dirtMat);
  arenaMesh.scale.set(ARENA.rx, 1, ARENA.ry);
  arenaMesh.position.y = -0.15;
  arenaMesh.receiveShadow = true;
  scene.add(arenaMesh);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0x7a624b, side: THREE.DoubleSide });
  const innerRing1 = new THREE.Mesh(new THREE.RingGeometry(28, 29.5, 64), lineMat);
  innerRing1.rotation.x = -Math.PI / 2;
  innerRing1.position.y = 0.02;
  scene.add(innerRing1);

  const innerRing2 = new THREE.Mesh(new THREE.RingGeometry(72, 73.5, 72), lineMat);
  innerRing2.rotation.x = -Math.PI / 2;
  innerRing2.position.y = 0.02;
  scene.add(innerRing2);

  const segments = 120;
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x2c2724 });
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x141414 });
  const railMat = new THREE.MeshLambertMaterial({ color: 0xc0392b });

  for (let i = 0; i < segments; i++) {
    const a1 = (i / segments) * Math.PI * 2;
    const a2 = ((i + 1) / segments) * Math.PI * 2;
    const x1 = Math.cos(a1) * (ARENA.rx + 1.5);
    const z1 = Math.sin(a1) * (ARENA.ry + 1.5);
    const x2 = Math.cos(a2) * (ARENA.rx + 1.5);
    const z2 = Math.sin(a2) * (ARENA.ry + 1.5);

    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const len = Math.hypot(x2 - x1, z2 - z1) + 0.4;
    const ang = Math.atan2(z2 - z1, x2 - x1);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 2.8, 1.8), i % 2 === 0 ? wallMat : railMat);
    wall.position.set(mx, 1.4, mz);
    wall.rotation.y = -ang;
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    if (i % 3 === 0) {
      const tx = Math.cos(a1) * (ARENA.rx - 0.5);
      const tz = Math.sin(a1) * (ARENA.ry - 0.5);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.5, 12), tireMat);
      tire.position.set(tx, 0.75, tz);
      tire.castShadow = true;
      scene.add(tire);
    }
  }
}

buildArena3D();

function createCarMesh(colorHex, num, isPlayer, classType) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshLambertMaterial({ color: colorHex });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1c1c1c });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x2c3e50 });
  const bumperMat = new THREE.MeshLambertMaterial({ color: 0x95a5a6 });

  const widthScale = classType === 'tank' ? 1.12 : (classType === 'drift' ? 0.94 : 1.0);
  const lengthScale = classType === 'tank' ? 1.06 : (classType === 'drift' ? 0.96 : 1.0);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.5 * lengthScale, 0.55, 2.3 * widthScale), darkMat);
  chassis.position.y = 0.45;
  chassis.castShadow = true;
  group.add(chassis);

  const body = new THREE.Mesh(new THREE.BoxGeometry(4.4 * lengthScale, 0.65, 2.25 * widthScale), bodyMat);
  body.position.y = 0.9;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 1.9 * widthScale), bodyMat);
  cabin.position.set(-0.2, 1.48, 0);
  cabin.castShadow = true;
  group.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.45, 1.94 * widthScale), glassMat);
  glass.position.set(-0.2, 1.45, 0);
  group.add(glass);

  if (classType === 'drift') {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 2.15), darkMat);
    spoiler.position.set(-2.05, 1.38, 0);
    group.add(spoiler);
  }

  const numCanvas = document.createElement('canvas');
  numCanvas.width = 128; numCanvas.height = 128;
  const ng = numCanvas.getContext('2d');
  ng.fillStyle = colorHex;
  ng.fillRect(0, 0, 128, 128);
  ng.fillStyle = '#ffffff';
  ng.font = 'bold 76px Courier New';
  ng.textAlign = 'center';
  ng.textBaseline = 'middle';
  ng.fillText(num, 64, 68);
  const roofTex = new THREE.CanvasTexture(numCanvas);
  const roofPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6),
    new THREE.MeshBasicMaterial({ map: roofTex })
  );
  roofPlate.rotation.x = -Math.PI / 2;
  roofPlate.rotation.z = -Math.PI / 2;
  roofPlate.position.set(-0.2, 1.79, 0);
  group.add(roofPlate);

  const bumperThick = classType === 'tank' ? 0.55 : 0.35;
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(bumperThick, 0.5, 2.48 * widthScale), bumperMat);
  frontBumper.position.set(2.3 * lengthScale, 0.72, 0);
  frontBumper.castShadow = true;
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(bumperThick, 0.5, 2.48 * widthScale), bumperMat);
  rearBumper.position.set(-2.3 * lengthScale, 0.72, 0);
  rearBumper.castShadow = true;
  group.add(rearBumper);

  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.4), lightMat);
  hl1.position.set(2.22 * lengthScale, 0.95, -0.75 * widthScale);
  const hl2 = hl1.clone();
  hl2.position.z = 0.75 * widthScale;
  group.add(hl1, hl2);

  let hpSprite = null;
  if (!isPlayer) {
    const hpCanvas = document.createElement('canvas');
    hpCanvas.width = 128; hpCanvas.height = 24;
    const hpTex = new THREE.CanvasTexture(hpCanvas);
    const spMat = new THREE.SpriteMaterial({ map: hpTex });
    hpSprite = new THREE.Sprite(spMat);
    hpSprite.scale.set(3.6, 0.65, 1);
    hpSprite.position.set(0, 2.8, 0);
    hpSprite.userData = { canvas: hpCanvas, tex: hpTex };
    group.add(hpSprite);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 14);
  wheelGeo.rotateX(Math.PI / 2);
  const wheelPositions = [
    [1.45 * lengthScale, 0.45, -1.15 * widthScale],
    [1.45 * lengthScale, 0.45, 1.15 * widthScale],
    [-1.45 * lengthScale, 0.45, -1.15 * widthScale],
    [-1.45 * lengthScale, 0.45, 1.15 * widthScale]
  ];
  const wheels = wheelPositions.map(pos => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(...pos);
    w.castShadow = true;
    group.add(w);
    return w;
  });

  scene.add(group);
  return { group, bodyMat, wheels, hpSprite };
}

function updateHpSprite(c) {
  if (!c.mesh.hpSprite) return;
  if (c.dead) {
    c.mesh.hpSprite.visible = false;
    return;
  }
  const { canvas, tex } = c.mesh.hpSprite.userData;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 128, 24);
  g.fillStyle = '#111';
  g.fillRect(4, 4, 120, 16);
  const ratio = Math.max(0, c.hp / c.maxHp);
  g.fillStyle = ratio > 0.5 ? '#2ecc71' : (ratio > 0.3 ? '#e67e22' : '#e74c3c');
  g.fillRect(6, 6, 116 * ratio, 12);
  tex.needsUpdate = true;
}

function showMainMenu(mode, bannerHtml) {
  running = false;
  paused = false;
  pauseMenu.style.display = 'none';

  for (const k in keys) keys[k] = false;

  if (mode === 'win') {
    titleEl.textContent = 'ПОБЕДА В ДЕРБИ!';
    titleEl.style.color = '#2ecc71';
    resultBanner.innerHTML = bannerHtml;
    resultBanner.classList.remove('hidden');
    btn.textContent = 'СЫГРАТЬ ЕЩЁ';
  } else if (mode === 'lose') {
    titleEl.textContent = 'КУЗОВ В ХЛАМ!';
    titleEl.style.color = '#e74c3c';
    resultBanner.innerHTML = bannerHtml;
    resultBanner.classList.remove('hidden');
    btn.textContent = 'ВЫЕХАТЬ СНОВА';
  } else {
    titleEl.textContent = 'WISCONSIN DERBY 1990';
    titleEl.style.color = '#f39c12';
    resultBanner.classList.add('hidden');
    btn.textContent = 'ВЫЕХАТЬ НА АРЕНУ';
  }

  updateMenuUI();
  overlay.style.display = 'flex';
  if (!menuAnimId) {
    menuAnimId = requestAnimationFrame(menuBackgroundLoop);
  }
}

function setPaused(state) {
  if (!running) return;
  paused = state;
  for (const k in keys) keys[k] = false;
  pauseMenu.style.display = paused ? 'flex' : 'none';
  if (!paused) {
    requestAnimationFrame(loop);
  }
}

function resetPlayerCar() {
  if (!running || cars.length === 0) return;
  const p = cars[0];
  if (p.dead) return;

  let bestX = 0, bestY = 0;
  const candidates = [
    [0, 0], [-45, 0], [45, 0], [0, -35], [0, 35], [-60, -30], [60, 30], [-30, 45], [30, -45]
  ];
  for (const [cx, cy] of candidates) {
    const crowded = cars.some(other => other !== p && Math.hypot(other.x - cx, other.y - cy) < 12);
    if (!crowded) {
      bestX = cx;
      bestY = cy;
      break;
    }
  }

  p.x = bestX;
  p.y = bestY;
  p.vx = 0;
  p.vy = 0;
  p.vang = 0;
  p.roll = 0;
  p.pitch = 0;
  p.cd = 45;
  syncCarMesh(p, 0, 0);
  addSparks3D(p.x, p.y, 16);

  if (paused) setPaused(false);
}

window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && running) {
    e.preventDefault();
    setPaused(!paused);
    return;
  }
  if (!running || paused) return;

  keys[e.code] = true;
  if (e.code === 'KeyC') camMode = (camMode + 1) % 2;
  if (e.code === 'KeyR') resetPlayerCar();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

btn.addEventListener('click', startGame);
pauseBtnHud.addEventListener('click', () => setPaused(!paused));
btnResume.addEventListener('click', () => setPaused(false));
btnResetCar.addEventListener('click', resetPlayerCar);
btnRestart.addEventListener('click', () => {
  paused = false;
  pauseMenu.style.display = 'none';
  startGame();
});
btnMainMenu.addEventListener('click', () => showMainMenu('default'));

function makeCar(x, y, ang, color, num, isPlayer, style, classType) {
  const cType = classType || 'muscle';
  const clsSpec = CAR_CLASSES[cType];
  const diffSpec = DIFF_CONFIG[selectedDiff];

  const mesh = createCarMesh(color, num, isPlayer, cType);
  const maxHp = isPlayer ? clsSpec.hp : Math.round(180 * diffSpec.hpMult);

  const car = {
    x, y, vx: 0, vy: 0, ang, vang: 0,
    roll: 0, pitch: 0,
    color, num, isPlayer,
    style: style || 'balanced',
    hp: maxHp,
    maxHp: maxHp,
    basePower: isPlayer ? clsSpec.power : (0.021 * diffSpec.gasMult),
    steerRate: isPlayer ? clsSpec.steer : 0.044,
    driftSteerRate: isPlayer ? clsSpec.driftSteer : 0.062,
    mass: isPlayer ? clsSpec.mass : 1.0,
    dmgMult: isPlayer ? clsSpec.dmgMult : 1.0,
    dead: false, cd: 0,
    aiT: 0, aiRev: 0, aiTurn: 0.8,
    target: null,
    driftBias: (Math.random() - 0.5) * 0.005,
    mesh
  };
  updateHpSprite(car);
  return car;
}

const sparkGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
const smokeGeo = new THREE.SphereGeometry(0.45, 6, 6);

function spawnParticle(x, y, z, vx, vy, vz, colorHex, life, isSmoke) {
  if (particles.length > 320) return;
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: isSmoke ? 0.55 : 1 });
  const m = new THREE.Mesh(isSmoke ? smokeGeo : sparkGeo, mat);
  m.position.set(x, y, z);
  scene.add(m);
  particles.push({ mesh: m, vx, vy, vz, life, maxLife: life, isSmoke });
}

function addSparks3D(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.2 + Math.random() * 0.55;
    spawnParticle(x, 0.9, y, Math.cos(a) * s, 0.15 + Math.random() * 0.35, Math.sin(a) * s, 0xf1c40f, 18, false);
  }
}

function addSmoke3D(x, y, dark) {
  spawnParticle(
    x + (Math.random() - 0.5) * 0.8,
    1.1,
    y + (Math.random() - 0.5) * 0.8,
    (Math.random() - 0.5) * 0.08,
    0.08 + Math.random() * 0.08,
    (Math.random() - 0.5) * 0.08,
    dark ? 0x222222 : 0x998877,
    28,
    true
  );
}

const skidMat = new THREE.MeshBasicMaterial({ color: 0x1c140d, transparent: true, opacity: 0.45 });
const skidGeo = new THREE.PlaneGeometry(0.45, 0.85);
skidGeo.rotateX(-Math.PI / 2);

function addSkid3D(x, y, ang) {
  if (skidMeshes.length > 520) {
    const old = skidMeshes.shift();
    scene.remove(old);
  }
  const m = new THREE.Mesh(skidGeo, skidMat);
  m.position.set(x, 0.03, y);
  m.rotation.y = -ang + Math.PI / 2;
  scene.add(m);
  skidMeshes.push(m);
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function computeAI(c) {
  const aliveEnemies = cars.filter(x => !x.dead && x !== c);
  if (aliveEnemies.length === 0) return { gas: 0, turn: 0, drift: false };

  const diffSpec = DIFF_CONFIG[selectedDiff];
  const hpRatio = c.hp / c.maxHp;
  const isLowHp = hpRatio < 0.48;
  const isCriticalHp = hpRatio < 0.28;
  const spd = Math.hypot(c.vx, c.vy);

  let threat = null;
  let minThreatTime = 999;
  const detectRadius = isLowHp ? 55 : 32;
  const lookAheadFrames = isLowHp ? 60 : 36;

  if (Math.random() < diffSpec.dodgeChance) {
    for (const e of aliveEnemies) {
      const dx = c.x - e.x, dy = c.y - e.y;
      const dist = Math.hypot(dx, dy);
      if (dist > detectRadius) continue;

      const eSpd = Math.hypot(e.vx, e.vy);
      if (eSpd < 0.16) continue;

      const nx = dx / dist, ny = dy / dist;
      const closing = (e.vx - c.vx) * nx + (e.vy - c.vy) * ny;
      if (closing <= 0.10) continue;

      const eAim = Math.cos(e.ang) * nx + Math.sin(e.ang) * ny;
      const mySideExposure = Math.abs(-Math.sin(c.ang) * nx + Math.cos(c.ang) * ny);
      const isHeadOn = (Math.cos(c.ang) * -nx + Math.sin(c.ang) * -ny) > 0.65 && eAim > 0.70;

      const shouldDodge = isLowHp
        ? (eAim > 0.62 && dist < 48)
        : ((eAim > 0.80 && mySideExposure > 0.60) || (isHeadOn && (c.style === 'survivor' || e.hp > c.hp + 25)));

      const tti = dist / closing;
      if (shouldDodge && tti < lookAheadFrames && tti < minThreatTime) {
        minThreatTime = tti;
        threat = e;
      }
    }
  }

  if (threat) {
    const eAng = Math.atan2(threat.vy, threat.vx);
    const side1 = normAngle(eAng + Math.PI / 2);
    const side2 = normAngle(eAng - Math.PI / 2);
    const test1X = c.x + Math.cos(side1) * 20, test1Y = c.y + Math.sin(side1) * 20;
    const wall1 = Math.hypot(test1X / ARENA.rx, test1Y / ARENA.ry);
    const evadeAng = wall1 > 0.82 ? side2 : (Math.abs(normAngle(side1 - c.ang)) < Math.abs(normAngle(side2 - c.ang)) ? side1 : side2);

    const d = normAngle(evadeAng - c.ang);
    return {
      gas: isLowHp ? 0.96 : 0.86,
      turn: Math.max(-1, Math.min(1, d * 2.5)),
      drift: Math.abs(d) > 1.05 && spd > 0.36
    };
  }

  c.aiT--;
  if (!c.target || c.target.dead || c.aiT <= 0) {
    let bestScore = -Infinity;
    for (const e of aliveEnemies) {
      const dist = Math.hypot(e.x - c.x, e.y - c.y);
      const eHpRatio = e.hp / e.maxHp;
      let score = (1 - eHpRatio) * 120 - dist * 0.85 + (Math.random() - 0.5) * 55;
      const toE = Math.atan2(e.y - c.y, e.x - c.x);
      const sideFactor = Math.abs(Math.sin(toE - e.ang));
      score += sideFactor * 45;

      if (isLowHp && eHpRatio > 0.35) {
        score -= 140;
      }
      if (score > bestScore) {
        bestScore = score;
        c.target = e;
      }
    }
    c.aiT = isLowHp ? 65 : (95 + Math.random() * 90);
  }

  const targetIsWeak = c.target && (c.target.hp / c.target.maxHp) < 0.25;
  const playSafe =
    (isCriticalHp && !targetIsWeak) ||
    (isLowHp && aliveEnemies.length >= 2 && !targetIsWeak) ||
    (c.style === 'survivor' && hpRatio < 0.68 && aliveEnemies.length >= 2);

  let aimX = 0, aimY = 0;
  let desiredGas = 0.84;

  if (playSafe) {
    let repulseX = 0, repulseY = 0;
    let minD = Infinity;
    for (const e of aliveEnemies) {
      const dx = c.x - e.x, dy = c.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d < minD) minD = d;
      if (d < 85 && d > 0.1) {
        const weight = 1 / (d * d);
        repulseX += (dx / d) * weight * 1500;
        repulseY += (dy / d) * weight * 1500;
      }
    }
    const toCenterX = -c.x * 0.012;
    const toCenterY = -c.y * 0.012;
    const safeAng = Math.atan2(repulseY + toCenterY, repulseX + toCenterX);

    aimX = c.x + Math.cos(safeAng) * 28;
    aimY = c.y + Math.sin(safeAng) * 28;
    desiredGas = minD < 55 ? 0.92 : 0.65;
  } else if (c.target) {
    const t = c.target;
    const dist = Math.hypot(t.x - c.x, t.y - c.y);
    const lead = Math.min(16, dist / 1.2);
    const futX = t.x + t.vx * lead;
    const futY = t.y + t.vy * lead;

    const toFut = Math.atan2(futY - c.y, futX - c.x);
    const headOnRisk = Math.cos(toFut - t.ang) < -0.75 && dist < 42;

    if (headOnRisk && (isLowHp || hpRatio <= t.hp / t.maxHp)) {
      const flankSide = normAngle(toFut - c.ang) >= 0 ? 1 : -1;
      const offsetAng = toFut + flankSide * 0.72;
      aimX = c.x + Math.cos(offsetAng) * 24;
      aimY = c.y + Math.sin(offsetAng) * 24;
    } else {
      const perpX = -Math.sin(t.ang), perpY = Math.cos(t.ang);
      const sideSign = ((c.x - t.x) * perpX + (c.y - t.y) * perpY) >= 0 ? 1 : -1;
      const flankOffset = dist > 20 ? 3.4 : 0;
      aimX = futX + perpX * sideSign * flankOffset;
      aimY = futY + perpY * sideSign * flankOffset;
    }
    desiredGas = isLowHp ? 0.78 : 0.86;
  }

  const wallRatio = Math.hypot(c.x / ARENA.rx, c.y / ARENA.ry);
  if (wallRatio > 0.76) {
    const toCenter = Math.atan2(-c.y, -c.x);
    const wantRaw = Math.atan2(aimY - c.y, aimX - c.x);
    const blend = Math.min(1, (wallRatio - 0.76) * 5.5);
    const finalAng = Math.atan2(
      Math.sin(wantRaw) * (1 - blend) + Math.sin(toCenter) * blend,
      Math.cos(wantRaw) * (1 - blend) + Math.cos(toCenter) * blend
    );
    aimX = c.x + Math.cos(finalAng) * 24;
    aimY = c.y + Math.sin(finalAng) * 24;
    desiredGas = Math.min(desiredGas, 0.72);
  }

  const want = Math.atan2(aimY - c.y, aimX - c.x);
  const d = normAngle(want - c.ang);
  const turn = Math.max(-1, Math.min(1, d * 1.9));
  const gas = Math.abs(d) > 1.7 ? 0.38 : desiredGas;
  const drift = Math.abs(d) > 1.15 && spd > 0.42;

  return { gas, turn, drift };
}

function updateCar(c) {
  if (c.cd > 0) c.cd--;

  if (!c.dead && c.hp < c.maxHp * 0.5 && Math.random() < 0.35) {
    const hx = c.x + Math.cos(c.ang) * 1.4;
    const hy = c.y + Math.sin(c.ang) * 1.4;
    addSmoke3D(hx, hy, c.hp < c.maxHp * 0.25);
  } else if (c.dead && Math.random() < 0.25) {
    addSmoke3D(c.x, c.y, true);
  }

  c.ang += c.vang;
  c.vang *= 0.80;

  if (c.dead) {
    c.vx *= 0.90; c.vy *= 0.90;
    c.x += c.vx; c.y += c.vy;
    syncCarMesh(c, 0, 0);
    return;
  }

  let gas = 0, turn = 0, drift = false;
  if (c.isPlayer) {
    if (keys['KeyW'] || keys['ArrowUp']) gas += 1;
    if (keys['KeyS'] || keys['ArrowDown']) gas -= 0.75;
    if (keys['KeyA'] || keys['ArrowLeft']) turn -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) turn += 1;
    if (keys['Space']) drift = true;
  } else {
    if (c.aiRev > 0) {
      c.aiRev--;
      gas = -0.78;
      turn = c.aiTurn;
    } else {
      const cmd = computeAI(c);
      gas = cmd.gas;
      turn = cmd.turn;
      drift = cmd.drift;
    }
  }

  const fx = Math.cos(c.ang), fy = Math.sin(c.ang);
  const rx = -fy, ry = fx;

  const power = c.basePower * (0.6 + 0.4 * (c.hp / c.maxHp));
  c.vx += fx * gas * power;
  c.vy += fy * gas * power;

  const fSpd = c.vx * fx + c.vy * fy;
  const lSpd = c.vx * rx + c.vy * ry;

  const grip = drift ? 0.92 : 0.72;
  const drag = drift ? 0.966 : 0.976;

  c.vx = (fx * fSpd + rx * lSpd * grip) * drag;
  c.vy = (fy * fSpd + ry * lSpd * grip) * drag;

  const spd = Math.hypot(c.vx, c.vy);
  if (spd > 0.025) {
    const dir = fSpd >= -0.015 ? 1 : -1;
    const steerRate = drift ? c.driftSteerRate : c.steerRate;
    const pull = (c.hp < c.maxHp * 0.4 && gas > 0) ? c.driftBias : 0;
    c.ang += (turn * steerRate * Math.min(1, spd / 0.16) * dir) + pull;
  }

  c.x += c.vx;
  c.y += c.vy;

  if (Math.abs(lSpd) > 0.15 || (drift && spd > 0.2)) {
    const bx = c.x - fx * 1.5, by = c.y - fy * 1.5;
    addSkid3D(bx - rx * 0.95, by - ry * 0.95, c.ang);
    addSkid3D(bx + rx * 0.95, by + ry * 0.95, c.ang);
    if (Math.random() < 0.45) {
      spawnParticle(bx, 0.25, by, (Math.random() - 0.5) * 0.09, 0.06, (Math.random() - 0.5) * 0.09, 0x6e533b, 18, true);
    }
  }

  const nx = c.x / (ARENA.rx - 2.4);
  const ny = c.y / (ARENA.ry - 2.4);
  if (Math.hypot(nx, ny) > 1) {
    const a = Math.atan2(ny, nx);
    c.x = Math.cos(a) * (ARENA.rx - 2.4);
    c.y = Math.sin(a) * (ARENA.ry - 2.4);
    const impact = Math.hypot(c.vx, c.vy);
    c.vx *= -0.35;
    c.vy *= -0.35;
    c.vang += (Math.random() - 0.5) * 0.05;
    if (!c.isPlayer) {
      c.aiRev = 32;
      const toCenter = Math.atan2(-c.y, -c.x);
      c.aiTurn = normAngle(toCenter - c.ang) > 0 ? -0.9 : 0.9;
    }
    if (impact > 0.18) addSparks3D(c.x, c.y, 6);
  }

  syncCarMesh(c, gas, turn);
}

function syncCarMesh(c, gas, turn) {
  c.mesh.group.position.set(c.x, 0, c.y);
  c.mesh.group.rotation.y = -c.ang;

  const targetRoll = -turn * Math.min(0.12, Math.hypot(c.vx, c.vy) * 0.16);
  const targetPitch = -gas * 0.04;
  c.roll += (targetRoll - c.roll) * 0.16;
  c.pitch += (targetPitch - c.pitch) * 0.16;
  c.mesh.group.rotation.x = c.roll;
  c.mesh.group.rotation.z = c.pitch;

  c.mesh.wheels[0].rotation.y = -turn * 0.42;
  c.mesh.wheels[1].rotation.y = -turn * 0.42;

  if (c.dead) {
    c.mesh.bodyMat.color.setHex(0x2b2623);
  }
}

function getAxes(c) {
  const cos = Math.cos(c.ang), sin = Math.sin(c.ang);
  return [{ x: cos, y: sin }, { x: -sin, y: cos }];
}

function project(c, axis) {
  const cos = Math.cos(c.ang), sin = Math.sin(c.ang);
  const hw = CAR_W * 0.5, hh = CAR_H * 0.5;
  const r = Math.abs(axis.x * cos + axis.y * sin) * hw +
            Math.abs(axis.x * -sin + axis.y * cos) * hh;
  const center = c.x * axis.x + c.y * axis.y;
  return { min: center - r, max: center + r };
}

function checkHits() {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 6.8) continue;

      const axes = [...getAxes(a), ...getAxes(b)];
      let minOverlap = Infinity;
      let mtv = null;

      for (const ax of axes) {
        const p1 = project(a, ax);
        const p2 = project(b, ax);
        const ov = Math.min(p1.max, p2.max) - Math.max(p1.min, p2.min);
        if (ov <= 0) { minOverlap = 0; break; }
        if (ov < minOverlap) {
          minOverlap = ov;
          mtv = ax;
        }
      }

      if (minOverlap > 0 && mtv) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const sign = (dx * mtv.x + dy * mtv.y) >= 0 ? 1 : -1;
        const nx = mtv.x * sign, ny = mtv.y * sign;

        const totalMass = a.mass + b.mass;
        const ratioA = b.mass / totalMass;
        const ratioB = a.mass / totalMass;

        a.x -= nx * minOverlap * ratioA;
        a.y -= ny * minOverlap * ratioA;
        b.x += nx * minOverlap * ratioB;
        b.y += ny * minOverlap * ratioB;

        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const rv = -(rvx * nx + rvy * ny);

        if (rv > 0) {
          const impulse = rv * 0.72;
          a.vx -= nx * impulse * (2 * ratioA);
          a.vy -= ny * impulse * (2 * ratioA);
          b.vx += nx * impulse * (2 * ratioB);
          b.vy += ny * impulse * (2 * ratioB);

          const cx = (a.x + b.x) * 0.5, cy = (a.y + b.y) * 0.5;
          const torqueA = ((cx - a.x) * ny - (cy - a.y) * nx) * impulse * 0.038;
          const torqueB = ((cx - b.x) * -ny - (cy - b.y) * -nx) * impulse * 0.038;
          a.vang -= torqueA;
          b.vang -= torqueB;

          if (!a.isPlayer) a.aiT = Math.min(a.aiT, 15);
          if (!b.isPlayer) b.aiT = Math.min(b.aiT, 15);

          if (rv > 0.12) {
            addSparks3D(cx, cy, Math.min(24, Math.floor(rv * 32)));
            if (a.isPlayer || b.isPlayer) {
              shake = Math.min(1.1, rv * 1.4);
              if (rv > 0.4) hitStop = 2;
            }

            const af = Math.cos(a.ang) * nx + Math.sin(a.ang) * ny;
            const bf = -(Math.cos(b.ang) * nx + Math.sin(b.ang) * ny);
            const baseDmg = rv * 48;

            if (!a.dead && a.cd === 0) {
              const multA = Math.abs(af) > 0.65 ? 0.5 : 1.4;
              const dA = Math.round(baseDmg * multA * b.dmgMult);
              a.hp = Math.max(0, a.hp - dA);
              a.cd = 12;
              updateHpSprite(a);
            }
            if (!b.dead && b.cd === 0) {
              const multB = Math.abs(bf) > 0.65 ? 0.5 : 1.4;
              const dB = Math.round(baseDmg * multB * a.dmgMult);
              b.hp = Math.max(0, b.hp - dB);
              b.cd = 12;
              updateHpSprite(b);
            }

            if (!a.dead && a.hp <= 0) {
              a.dead = true;
              updateHpSprite(a);
              addSparks3D(a.x, a.y, 28);
              if (b.isPlayer) kills++;
            }
            if (!b.dead && b.hp <= 0) {
              b.dead = true;
              updateHpSprite(b);
              addSparks3D(b.x, b.y, 28);
              if (a.isPlayer) kills++;
            }
          }
        }
      }
    }
  }
}

function drawRadar() {
  const rw = radarCanvas.width, rh = radarCanvas.height;
  rctx.clearRect(0, 0, rw, rh);

  const cx = rw / 2, cy = rh / 2;
  const scaleX = (rw - 24) / (ARENA.rx * 2);
  const scaleY = (rh - 24) / (ARENA.ry * 2);

  rctx.beginPath();
  rctx.ellipse(cx, cy, ARENA.rx * scaleX, ARENA.ry * scaleY, 0, 0, Math.PI * 2);
  rctx.fillStyle = '#3f2f21';
  rctx.fill();
  rctx.strokeStyle = '#7a5c43';
  rctx.lineWidth = 2;
  rctx.stroke();

  cars.forEach(c => {
    const mx = cx + c.x * scaleX;
    const my = cy + c.y * scaleY;
    rctx.beginPath();
    rctx.arc(mx, my, c.isPlayer ? 4.5 : 3.2, 0, Math.PI * 2);
    rctx.fillStyle = c.dead ? '#555' : (c.isPlayer ? '#3498db' : c.color);
    rctx.fill();
    if (c.isPlayer) {
      rctx.strokeStyle = '#fff';
      rctx.lineWidth = 1.2;
      rctx.stroke();
      rctx.beginPath();
      rctx.moveTo(mx, my);
      rctx.lineTo(mx + Math.cos(c.ang) * 10, my + Math.sin(c.ang) * 10);
      rctx.stroke();
    }
  });
}

function startGame() {
  if (menuAnimId) {
    cancelAnimationFrame(menuAnimId);
    menuAnimId = null;
  }

  kills = 0;
  shake = 0;
  hitStop = 0;
  paused = false;
  pauseMenu.style.display = 'none';
  for (const k in keys) keys[k] = false;

  cars.forEach(c => scene.remove(c.mesh.group));
  particles.forEach(p => scene.remove(p.mesh));
  skidMeshes.forEach(s => scene.remove(s));
  cars = [];
  particles = [];
  skidMeshes = [];

  const clsSpec = CAR_CLASSES[selectedClass];
  hudCarName.textContent = clsSpec.name;

  // Игрок
  const px = -ARENA.rx * 0.78;
  const py = 0;
  cars.push(makeCar(px, py, 0, selectedColor, clsSpec.num, true, 'player', selectedClass));

  // Динамическая расстановка соперников
  const enemyPalette = [
    { color: '#c0392b', num: '13', style: 'hunter' },
    { color: '#d4ac0d', num: '42', style: 'survivor' },
    { color: '#27ae60', num: '88', style: 'balanced' },
    { color: '#8e44ad', num: '09', style: 'survivor' },
    { color: '#d35400', num: '54', style: 'hunter' },
    { color: '#16a085', num: '21', style: 'balanced' },
    { color: '#e84393', num: '66', style: 'survivor' },
    { color: '#f39c12', num: '99', style: 'balanced' },
    { color: '#7f8c8d', num: '34', style: 'hunter' },
    { color: '#2ecc71', num: '17', style: 'balanced' },
    { color: '#e74c3c', num: '05', style: 'hunter' }
  ];

  for (let i = 0; i < selectedCount; i++) {
    const preset = enemyPalette[i % enemyPalette.length];
    const frac = (i + 1) / (selectedCount + 1);
    const angle = -Math.PI * 0.85 + frac * Math.PI * 1.7;
    const rad = (i % 3 === 2 && selectedCount > 8) ? 0.45 : 0.78;
    const ex = Math.cos(angle) * ARENA.rx * rad;
    const ey = Math.sin(angle) * ARENA.ry * rad;
    const eAng = Math.atan2(-ey, -ex);
    cars.push(makeCar(ex, ey, eAng, preset.color, preset.num, false, preset.style, 'muscle'));
  }

  const p = cars[0];
  camPos.set(p.x - Math.cos(p.ang) * 14.5, 6.2, p.y - Math.sin(p.ang) * 14.5);
  camLook.set(p.x + Math.cos(p.ang) * 8, 1.2, p.y + Math.sin(p.ang) * 8);

  running = true;
  overlay.style.display = 'none';
  requestAnimationFrame(loop);
}

const camPos = new THREE.Vector3(-100, 12, 0);
const camLook = new THREE.Vector3(0, 1, 0);

function loop() {
  if (!running || paused) return;

  if (hitStop > 0) {
    hitStop--;
    requestAnimationFrame(loop);
    return;
  }

  cars.forEach(updateCar);
  checkHits();

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.mesh.position.x += p.vx;
    p.mesh.position.y += p.vy;
    p.mesh.position.z += p.vz;
    if (!p.isSmoke) p.vy -= 0.025;
    else p.mesh.scale.addScalar(0.035);
    p.life--;
    p.mesh.material.opacity = (p.life / p.maxLife) * (p.isSmoke ? 0.5 : 1);
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }

  const p = cars[0];
  const distBack = camMode === 0 ? 14.5 : 22;
  const heightUp = camMode === 0 ? 6.2 : 13.5;
  const desiredCam = new THREE.Vector3(
    p.x - Math.cos(p.ang) * distBack,
    heightUp,
    p.y - Math.sin(p.ang) * distBack
  );
  camPos.lerp(desiredCam, 0.14);

  let sx = 0, sy = 0;
  if (shake > 0.02) {
    sx = (Math.random() - 0.5) * shake;
    sy = (Math.random() - 0.5) * shake;
    shake *= 0.82;
  } else {
    shake = 0;
  }

  camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
  const desiredLook = new THREE.Vector3(
    p.x + Math.cos(p.ang) * 8,
    1.2,
    p.y + Math.sin(p.ang) * 8
  );
  camLook.lerp(desiredLook, 0.22);
  camera.lookAt(camLook);

  renderer.render(scene, camera);
  drawRadar();

  const total = cars.length;
  const left = cars.filter(c => !c.isPlayer && !c.dead).length;
  const hpPct = Math.max(0, (p.hp / p.maxHp) * 100);
  hpBar.style.width = hpPct + '%';
  hpBar.style.background = hpPct > 50 ? '#2ecc71' : (hpPct > 25 ? '#f39c12' : '#e74c3c');
  hpNum.textContent = Math.ceil(p.hp) + '/' + p.maxHp;
  aliveEl.textContent = (left + (p.dead ? 0 : 1)) + ' / ' + total;
  killsEl.textContent = kills;

  if (p.dead) {
    const prize = calcPrize();
    showMainMenu('lose', 'Твоя машина заглохла и уезжает в утиль (нокаутов: <b>' + kills + '</b>). Призовые <b>$' + prize + '</b> достались другому.');
    return;
  }
  if (left === 0) {
    const prize = calcPrize();
    playerBank += prize;
    playerWins += 1;
    safeStorage.set('wd1990_bank', playerBank);
    safeStorage.set('wd1990_wins', playerWins);

    showMainMenu('win', 'Ты остался последним на ходу (нокаутов: <b>' + kills + '</b>)! Зачислено <b>+$' + prize + '</b> в банк.');
    return;
  }
  requestAnimationFrame(loop);
}

// Плавный облёт 3D-арены камерой на фоне главного меню
function menuBackgroundLoop() {
  if (running) {
    menuAnimId = null;
    return;
  }
  menuOrbitAngle += 0.0025;
  camera.position.set(
    Math.cos(menuOrbitAngle) * 165,
    78,
    Math.sin(menuOrbitAngle) * 165
  );
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  menuAnimId = requestAnimationFrame(menuBackgroundLoop);
}

menuAnimId = requestAnimationFrame(menuBackgroundLoop);
