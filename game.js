const pauseMenu = document.getElementById('pause-menu');
const hudCarName = document.getElementById('hud-car-name');
const hpBar = document.getElementById('hp-bar');
const hpNum = document.getElementById('hp-num');
const aliveEl = document.getElementById('alive');
const killsEl = document.getElementById('kills');
const pauseBtnHud = document.getElementById('pause-btn-hud');
const soundBtnHud = document.getElementById('sound-btn-hud');
const countdownEl = document.getElementById('countdown');
const btnResume = document.getElementById('btn-resume');
const btnResetCar = document.getElementById('btn-reset-car');
const btnRestart = document.getElementById('btn-restart');
const btnMainMenu = document.getElementById('btn-main-menu');
const radarCanvas = document.getElementById('radar');
const rctx = radarCanvas.getContext('2d');

const hudRoundBox = document.getElementById('hud-round-box');
const roundInfoEl = document.getElementById('round-info');
const hudTimerBox = document.getElementById('hud-timer-box');
const roundTimerEl = document.getElementById('round-timer');

const ARENA = { rx: 175, ry: 115 };
const CAR_W = 4.6, CAR_H = 2.4;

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
let menuAnimId = null;
let previewCarGroup = null;
let countdownTimer = 0;
let lastBeepSec = 0;

let currentRound = 1;
let roundTimeFrames = 0;
let roundTransition = false;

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

const hemiLight = new THREE.HemisphereLight(0xffeeb1, 0x3f2f21, 0.78);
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

const SEASON_THEMES = {
  summer: {
    sky: 0x1f2b19, fog: 0x1f2b19, grass: 0x24331d,
    dirtBase: '#4a3828', speck1: 'rgba(30,20,12,0.28)', speck2: 'rgba(110,85,60,0.22)',
    ring: 0x7a624b, wallA: 0x2c2724, wallB: 0xc0392b,
    hemiTop: 0xffeeb1, hemiBot: 0x3f2f21, sunColor: 0xfff2d6, sunInt: 0.95,
    gripMult: 1.0, skidColor: 0x1a120b, weather: 'none', treeFoliage: 0x2d5a27, snowCap: false
  },
  autumn: {
    sky: 0x2b2116, fog: 0x2b2116, grass: 0x4d3518,
    dirtBase: '#3a2a1d', speck1: 'rgba(20,14,8,0.32)', speck2: 'rgba(145,85,25,0.25)',
    ring: 0x8c5a2b, wallA: 0x2b221a, wallB: 0xb85d19,
    hemiTop: 0xffd599, hemiBot: 0x3b2818, sunColor: 0xffcf87, sunInt: 0.85,
    gripMult: 0.96, skidColor: 0x170f08, weather: 'leaves', treeFoliage: 0xd35400, snowCap: false
  },
  winter: {
    sky: 0x1b2631, fog: 0x1b2631, grass: 0xd5dfe5,
    dirtBase: '#b8c6d1', speck1: 'rgba(130,150,168,0.30)', speck2: 'rgba(255,255,255,0.45)',
    ring: 0x7f96a8, wallA: 0x2c3e50, wallB: 0x2980b9,
    hemiTop: 0xd6eaf8, hemiBot: 0x5d6d7e, sunColor: 0xebf5fb, sunInt: 0.9,
    gripMult: 1.13, skidColor: 0x6c7a89, weather: 'snow', treeFoliage: 0x1e4d3b, snowCap: true
  },
  spring: {
    sky: 0x1c2e22, fog: 0x1c2e22, grass: 0x2e5932,
    dirtBase: '#423326', speck1: 'rgba(25,18,12,0.30)', speck2: 'rgba(95,125,70,0.22)',
    ring: 0x6e7f58, wallA: 0x262b24, wallB: 0x27ae60,
    hemiTop: 0xe8f8f5, hemiBot: 0x364732, sunColor: 0xfff9db, sunInt: 0.98,
    gripMult: 0.98, skidColor: 0x1b140e, weather: 'none', treeFoliage: 0x52be80, snowCap: false
  }
};

let currentSeason = SEASON_THEMES.summer;
let arenaRefs = null;
let weatherSystem = null;
let treeMeshes = [];

function createSeasonTexture(theme) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = theme.dirtBase;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 3.5;
    g.fillStyle = Math.random() > 0.5 ? theme.speck1 : theme.speck2;
    g.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 16);
  return tex;
}

function buildArena3D() {
  const grassGeo = new THREE.PlaneGeometry(1000, 1000);
  const grassMat = new THREE.MeshLambertMaterial({ color: currentSeason.grass });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.15;
  scene.add(grass);

  const dirtMat = new THREE.MeshLambertMaterial({ map: createSeasonTexture(currentSeason) });
  const arenaGeo = new THREE.CylinderGeometry(1, 1, 0.3, 84);
  const arenaMesh = new THREE.Mesh(arenaGeo, dirtMat);
  arenaMesh.scale.set(ARENA.rx, 1, ARENA.ry);
  arenaMesh.position.y = -0.15;
  arenaMesh.receiveShadow = true;
  scene.add(arenaMesh);

  const lineMat = new THREE.MeshBasicMaterial({ color: currentSeason.ring, side: THREE.DoubleSide });
  const innerRing1 = new THREE.Mesh(new THREE.RingGeometry(28, 29.5, 64), lineMat);
  innerRing1.rotation.x = -Math.PI / 2;
  innerRing1.position.y = 0.02;
  scene.add(innerRing1);

  const innerRing2 = new THREE.Mesh(new THREE.RingGeometry(72, 73.5, 72), lineMat);
  innerRing2.rotation.x = -Math.PI / 2;
  innerRing2.position.y = 0.02;
  scene.add(innerRing2);

  const segments = 120;
  const wallMat = new THREE.MeshLambertMaterial({ color: currentSeason.wallA });
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x141414 });
  const railMat = new THREE.MeshLambertMaterial({ color: currentSeason.wallB });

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

  // 3D-деревья и ёлки вокруг стадиона
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a321f });
  const foliageMat = new THREE.MeshLambertMaterial({ color: currentSeason.treeFoliage });
  const snowCapMat = new THREE.MeshLambertMaterial({ color: 0xf0f4f8 });

  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + 0.05;
    const distMult = 1.12 + (i % 3) * 0.08;
    const tx = Math.cos(a) * ARENA.rx * distMult;
    const tz = Math.sin(a) * ARENA.ry * distMult;
    const scale = 0.85 + (i % 4) * 0.22;

    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 3.2, 7), trunkMat);
    trunk.position.y = 1.6;
    tree.add(trunk);

    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 8), foliageMat);
    cone1.position.y = 4.6;
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.2, 8), foliageMat);
    cone2.position.y = 7.2;
    tree.add(cone1, cone2);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.2, 8), snowCapMat);
    cap.position.y = 8.3;
    cap.visible = false;
    tree.add(cap);

    tree.position.set(tx, -0.15, tz);
    tree.scale.set(scale, scale, scale);
    scene.add(tree);
    treeMeshes.push(cap);
  }

  // Частицы погоды (снег или осенние листья)
  const pCount = 950;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 420;
    pPos[i * 3 + 1] = Math.random() * 65;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 320;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.75, transparent: true, opacity: 0.88 });
  weatherSystem = new THREE.Points(pGeo, pMat);
  weatherSystem.visible = false;
  scene.add(weatherSystem);

  arenaRefs = { grassMat, dirtMat, lineMat, wallMat, railMat, foliageMat };
}

window.applySeasonTheme = function(seasonKey) {
  const theme = SEASON_THEMES[seasonKey] || SEASON_THEMES.summer;
  currentSeason = theme;
  scene.background.setHex(theme.sky);
  scene.fog.color.setHex(theme.fog);
  hemiLight.color.setHex(theme.hemiTop);
  hemiLight.groundColor.setHex(theme.hemiBot);
  dirLight.color.setHex(theme.sunColor);
  dirLight.intensity = theme.sunInt;

  if (arenaRefs) {
    arenaRefs.grassMat.color.setHex(theme.grass);
    arenaRefs.lineMat.color.setHex(theme.ring);
    arenaRefs.wallMat.color.setHex(theme.wallA);
    arenaRefs.railMat.color.setHex(theme.wallB);
    arenaRefs.foliageMat.color.setHex(theme.treeFoliage);
    if (arenaRefs.dirtMat.map) arenaRefs.dirtMat.map.dispose();
    arenaRefs.dirtMat.map = createSeasonTexture(theme);
    arenaRefs.dirtMat.needsUpdate = true;
  }

  treeMeshes.forEach(cap => { cap.visible = !!theme.snowCap; });

  if (weatherSystem) {
    if (theme.weather === 'snow') {
      weatherSystem.visible = true;
      weatherSystem.material.color.setHex(0xffffff);
      weatherSystem.material.size = 0.7;
    } else if (theme.weather === 'leaves') {
      weatherSystem.visible = true;
      weatherSystem.material.color.setHex(0xe67e22);
      weatherSystem.material.size = 0.95;
    } else {
      weatherSystem.visible = false;
    }
  }
};

buildArena3D();


// --- Уникальные 3D-модельки для каждого класса ---
function createCarMesh(colorHex, num, isPlayer, classType) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshLambertMaterial({ color: colorHex });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x2c3e50 });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x8d99ae });
  const rustMat = new THREE.MeshLambertMaterial({ color: 0x4a3b32 });

  const isDrift = classType === 'drift';
  const isTank = classType === 'tank';

  const wScale = isTank ? 1.16 : (isDrift ? 0.94 : 1.0);
  const lScale = isTank ? 1.08 : (isDrift ? 0.98 : 1.0);

  const chassisH = isTank ? 0.75 : (isDrift ? 0.42 : 0.55);
  const chassisY = isTank ? 0.55 : (isDrift ? 0.35 : 0.45);
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.55 * lScale, chassisH, 2.32 * wScale), darkMat);
  chassis.position.y = chassisY;
  chassis.castShadow = true;
  group.add(chassis);

  const bodyH = isTank ? 0.85 : (isDrift ? 0.52 : 0.65);
  const bodyY = chassisY + chassisH * 0.5 + bodyH * 0.5 - 0.05;
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.45 * lScale, bodyH, 2.26 * wScale), bodyMat);
  body.position.y = bodyY;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  let roofTopY = bodyY + bodyH * 0.5;

  if (isDrift) {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.48, 1.82), bodyMat);
    cabin.position.set(-0.35, roofTopY + 0.22, 0);
    cabin.castShadow = true;
    group.add(cabin);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.36, 1.86), glassMat);
    glass.position.set(-0.35, roofTopY + 0.20, 0);
    group.add(glass);

    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.10), darkMat);
    strutL.position.set(-1.95, roofTopY + 0.22, -0.72);
    const strutR = strutL.clone();
    strutR.position.z = 0.72;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.10, 2.35), darkMat);
    wing.position.set(-2.02, roofTopY + 0.46, 0);
    wing.rotation.z = 0.12;
    wing.castShadow = true;
    group.add(strutL, strutR, wing);

    const pipe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.55, 8), steelMat);
    pipe1.rotation.z = Math.PI / 2;
    pipe1.position.set(-2.3, 0.36, -0.55);
    const pipe2 = pipe1.clone();
    pipe2.position.z = 0.55;
    group.add(pipe1, pipe2);

    roofTopY += 0.47;
  } else if (isTank) {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.75, 2.25), bodyMat);
    cabin.position.set(-0.25, roofTopY + 0.35, 0);
    cabin.castShadow = true;
    group.add(cabin);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.46, 2.30), glassMat);
    glass.position.set(-0.25, roofTopY + 0.34, 0);
    group.add(glass);

    const armorPlate = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.20, 2.34), rustMat);
    armorPlate.position.set(-0.25, roofTopY + 0.44, 0);
    group.add(armorPlate);

    const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 0.24), steelMat);
    sideRailL.position.set(0, 0.72, -1.36);
    const sideRailR = sideRailL.clone();
    sideRailR.position.z = 1.36;
    group.add(sideRailL, sideRailR);

    const plow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 2.85), steelMat);
    plow.position.set(2.58, 0.78, 0);
    plow.rotation.z = -0.18;
    plow.castShadow = true;
    group.add(plow);

    const rearArmor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.70, 2.75), steelMat);
    rearArmor.position.set(-2.55, 0.78, 0);
    rearArmor.castShadow = true;
    group.add(rearArmor);

    roofTopY += 0.74;
  } else {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.58, 1.92), bodyMat);
    cabin.position.set(-0.2, roofTopY + 0.27, 0);
    cabin.castShadow = true;
    group.add(cabin);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.11, 0.42, 1.96), glassMat);
    glass.position.set(-0.2, roofTopY + 0.25, 0);
    group.add(glass);

    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 0.65), steelMat);
    blower.position.set(1.25, roofTopY + 0.10, 0);
    group.add(blower);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 2.48), steelMat);
    frontBumper.position.set(2.32, 0.74, 0);
    frontBumper.castShadow = true;
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 2.48), steelMat);
    rearBumper.position.set(-2.32, 0.74, 0);
    rearBumper.castShadow = true;
    group.add(frontBumper, rearBumper);

    roofTopY += 0.57;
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
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: roofTex })
  );
  roofPlate.rotation.x = -Math.PI / 2;
  roofPlate.rotation.z = -Math.PI / 2;
  roofPlate.position.set(isDrift ? -0.35 : -0.22, roofTopY + 0.02, 0);
  group.add(roofPlate);

  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.42), lightMat);
  hl1.position.set(2.24 * lScale, bodyY + 0.08, -0.75 * wScale);
  const hl2 = hl1.clone();
  hl2.position.z = 0.75 * wScale;
  group.add(hl1, hl2);

  let hpSprite = null;
  if (!isPlayer) {
    const hpCanvas = document.createElement('canvas');
    hpCanvas.width = 128; hpCanvas.height = 24;
    const hpTex = new THREE.CanvasTexture(hpCanvas);
    const spMat = new THREE.SpriteMaterial({ map: hpTex });
    hpSprite = new THREE.Sprite(spMat);
    hpSprite.scale.set(3.6, 0.65, 1);
    hpSprite.position.set(0, roofTopY + 1.05, 0);
    hpSprite.userData = { canvas: hpCanvas, tex: hpTex };
    group.add(hpSprite);
  }

  const wheelR = isTank ? 0.58 : (isDrift ? 0.42 : 0.46);
  const wheelW = isTank ? 0.48 : 0.36;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14);
  wheelGeo.rotateX(Math.PI / 2);
  const wheelPositions = [
    [1.48 * lScale, wheelR, -1.16 * wScale],
    [1.48 * lScale, wheelR, 1.16 * wScale],
    [-1.48 * lScale, wheelR, -1.16 * wScale],
    [-1.48 * lScale, wheelR, 1.16 * wScale]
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

window.updateMenuPreviewCar = function() {
  if (running) return;
  if (previewCarGroup) {
    scene.remove(previewCarGroup);
    previewCarGroup = null;
  }
  const st = window.GameSettings;
  const clsSpec = CAR_CLASSES[st.selectedClass];
  const built = createCarMesh(st.selectedColor, clsSpec.num, true, st.selectedClass);
  previewCarGroup = built.group;
  previewCarGroup.position.set(0, 0, 0);
};

window.updateMenuPreviewCar();

function updateHpSprite(c) {
  if (!c.mesh.hpSprite) return;
  const { canvas, tex } = c.mesh.hpSprite.userData;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 128, 24);
  if (c.dead) { tex.needsUpdate = true; return; }
  g.fillStyle = 'rgba(0,0,0,0.75)';
  g.fillRect(0, 0, 128, 24);
  const pct = Math.max(0, c.hp / c.maxHp);
  g.fillStyle = pct > 0.45 ? '#e67e22' : '#e74c3c';
  g.fillRect(4, 4, 120 * pct, 16);
  tex.needsUpdate = true;
}

function makeCar(x, z, ang, color, num, isPlayer, classType) {
  const clsSpec = CAR_CLASSES[classType] || CAR_CLASSES.muscle;
  const diff = DIFF_CONFIG[window.GameSettings.selectedDiff] || DIFF_CONFIG.normal;
  const baseHp = isPlayer ? clsSpec.hp : Math.round(clsSpec.hp * 0.85 * diff.hpMult);
  const mesh = createCarMesh(color, num, isPlayer, classType);

  const car = {
    x, z, vx: 0, vz: 0, ang, vang: 0,
    color, num, isPlayer, classType,
    spec: clsSpec,
    hp: baseHp,
    maxHp: baseHp,
    dead: false, cd: 0, invuln: 0, aiT: 0, aiRev: 0, target: null,
    role: Math.random() > 0.45 ? 'hunter' : 'survivor',
    driftBias: (Math.random() - 0.5) * 0.005,
    mesh
  };
  updateHpSprite(car);
  return car;
}

function clearArenaEntities() {
  cars.forEach(c => scene.remove(c.mesh.group));
  cars = [];
  particles.forEach(p => scene.remove(p.mesh));
  particles = [];
  skidMeshes.forEach(s => scene.remove(s.mesh));
  skidMeshes = [];
}

function spawnParticle(x, y, z, colorHex, size, vx, vy, vz, life) {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mat);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  particles.push({ mesh, vx, vy, vz, life, maxLife: life, grav: colorHex === 0xf1c40f ? 0.015 : -0.004 });
}

function addSparks(x, z, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.25 + Math.random() * 0.65;
    spawnParticle(x, 0.9, z, 0xf1c40f, 0.22, Math.cos(a) * s, 0.2 + Math.random() * 0.35, Math.sin(a) * s, 16);
  }
}

function addSmoke(x, z, dark) {
  spawnParticle(
    x + (Math.random() - 0.5) * 0.8,
    1.1,
    z + (Math.random() - 0.5) * 0.8,
    dark ? 0x222222 : 0xaaaaaa,
    0.55 + Math.random() * 0.4,
    (Math.random() - 0.5) * 0.06,
    0.08 + Math.random() * 0.08,
    (Math.random() - 0.5) * 0.06,
    26
  );
}

function addSkid(x, z, ang) {
  if (skidMeshes.length > 360) {
    const old = skidMeshes.shift();
    scene.remove(old.mesh);
  }
  const mat = new THREE.MeshBasicMaterial({ color: currentSeason.skidColor, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -ang;
  mesh.position.set(x, 0.03, z);
  scene.add(mesh);
  skidMeshes.push({ mesh, life: 220 });
}

function findIncomingThreat(c) {
  let bestThreat = null;
  let minTime = 42;
  for (const other of cars) {
    if (other === c || other.dead) continue;
    const rx = c.x - other.x, rz = c.z - other.z;
    const dist = Math.hypot(rx, rz);
    if (dist > 48 || dist < 1) continue;
    const oSpd = Math.hypot(other.vx, other.vz);
    if (oSpd < 0.32) continue;

    const dirX = other.vx / oSpd, dirZ = other.vz / oSpd;
    const approach = (rx * dirX + rz * dirZ) / dist;
    if (approach > 0.72) {
      const tti = dist / oSpd;
      if (tti < minTime) {
        minTime = tti;
        bestThreat = other;
      }
    }
  }
  return bestThreat;
}

function getSafePoint() {
  for (let attempt = 0; attempt < 30; attempt++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 0.65;
    const tx = Math.cos(a) * ARENA.rx * r;
    const tz = Math.sin(a) * ARENA.ry * r;
    let clear = true;
    for (const c of cars) {
      if (Math.hypot(c.x - tx, c.z - tz) < 22) { clear = false; break; }
    }
    if (clear) return { x: tx, z: tz };
  }
  return { x: 0, z: 0 };
}

function resetPlayerCar() {
  const p = cars[0];
  if (!p || p.dead) return;
  const pt = getSafePoint();
  p.x = pt.x; p.z = pt.z;
  p.vx = 0; p.vz = 0; p.vang = 0;
  p.ang = Math.atan2(-p.z, -p.x);
  p.invuln = 90;
  addSparks(p.x, p.z, 14);
}

function togglePause() {
  if (!running) return;
  paused = !paused;
  pauseMenu.style.display = paused ? 'flex' : 'none';
  if (paused && window.SoundFX) SoundFX.update(0, false, false, false);
}

function returnToMainMenu() {
  running = false;
  paused = false;
  roundTransition = false;
  countdownTimer = 0;
  if (countdownEl) countdownEl.classList.add('hidden');
  if (hudRoundBox) hudRoundBox.classList.add('hidden');
  if (hudTimerBox) hudTimerBox.classList.add('hidden');
  if (window.SoundFX) SoundFX.update(0, false, false, false);
  pauseMenu.style.display = 'none';
  clearArenaEntities();
  resultBanner.classList.add('hidden');
  titleEl.textContent = 'WISCONSIN DERBY 1990';
  titleEl.style.color = '#f39c12';
  btn.textContent = 'ВЫЕХАТЬ НА АРЕНУ';
  overlay.style.display = 'flex';
  if (typeof window.updateMenuPreviewCar === 'function') window.updateMenuPreviewCar();
  if (!menuAnimId) menuIdleLoop();
}

function startFinalRound(survivors) {
  currentRound = 2;
  roundTransition = false;
  if (roundInfoEl) roundInfoEl.textContent = '2 / 2 (ФИНАЛ)';
  if (hudTimerBox) hudTimerBox.classList.add('hidden');

  particles.forEach(p => scene.remove(p.mesh));
  particles = [];
  skidMeshes.forEach(s => scene.remove(s.mesh));
  skidMeshes = [];

  cars.forEach(c => {
    if (c.dead) scene.remove(c.mesh.group);
  });
  cars = survivors;

  const total = cars.length;
  cars.forEach((c, idx) => {
    const angle = (idx / total) * Math.PI * 2 + Math.PI;
    c.x = Math.cos(angle) * (ARENA.rx * 0.68);
    c.z = Math.sin(angle) * (ARENA.ry * 0.68);
    c.vx = 0;
    c.vz = 0;
    c.vang = 0;
    c.ang = Math.atan2(-c.z, -c.x);
    c.cd = 0;
    c.invuln = 0;
    c.aiT = 0;
    c.aiRev = 0;
    c.target = null;
    c.mesh.group.position.set(c.x, 0, c.z);
    c.mesh.group.rotation.set(0, -c.ang, 0);
    updateHpSprite(c);
  });

  countdownTimer = 180;
  lastBeepSec = 4;
  if (countdownEl) {
    countdownEl.classList.remove('hidden', 'go');
    countdownEl.textContent = 'ФИНАЛ!';
  }
}

function updateCar(c) {
  if (c.cd > 0) c.cd--;
  if (c.invuln > 0) c.invuln--;

  if (!c.dead && c.hp < c.maxHp * 0.55 && Math.random() < 0.25) {
    addSmoke(c.x + Math.cos(c.ang) * 1.4, c.z + Math.sin(c.ang) * 1.4, c.hp < c.maxHp * 0.25);
  } else if (c.dead && Math.random() < 0.18) {
    addSmoke(c.x, c.z, true);
  }

  c.ang += c.vang;
  c.vang *= 0.80;

  if (c.dead) {
    c.vx *= 0.90; c.vz *= 0.90;
    c.x += c.vx; c.z += c.vz;
    c.mesh.group.position.set(c.x, 0, c.z);
    c.mesh.group.rotation.y = -c.ang;
    return;
  }

  let gas = 0, turn = 0, drift = false;
  const diff = DIFF_CONFIG[window.GameSettings.selectedDiff] || DIFF_CONFIG.normal;

  if (c.isPlayer) {
    if (keys['KeyW'] || keys['ArrowUp']) gas += 1;
    if (keys['KeyS'] || keys['ArrowDown']) gas -= 0.72;
    if (keys['KeyA'] || keys['ArrowLeft']) turn -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) turn += 1;
    if (keys['Space']) drift = true;
  } else {
    c.aiT--;
    const aliveList = cars.filter(x => !x.dead);
    const isEndgame = aliveList.length <= 3 || aliveList.every(x => (x.hp / x.maxHp) < 0.45);
    const hpRatio = c.hp / c.maxHp;
    const isLowHp = !isEndgame && hpRatio < 0.42;

    if (c.aiRev > 0) {
      c.aiRev--;
      gas = -0.65 * diff.gasMult;
      turn = c.aiTurn || 0.75;
    } else {
      const threat = Math.random() < diff.dodgeChance ? findIncomingThreat(c) : null;
      const distEdge = Math.hypot(c.x / ARENA.rx, c.z / ARENA.ry);

      if (distEdge > 0.84) {
        const want = Math.atan2(-c.z, -c.x);
        let d = want - c.ang;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        turn = Math.max(-1, Math.min(1, d * 2.2));
        gas = 0.65 * diff.gasMult;
      } else if (threat && (isLowHp || c.role === 'survivor' || Math.random() < 0.7)) {
        const toThreat = Math.atan2(threat.z - c.z, threat.x - c.x);
        const dodgeAng = toThreat + (Math.PI / 2) * (c.aiTurn >= 0 ? 1 : -1);
        let d = dodgeAng - c.ang;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        turn = Math.max(-1, Math.min(1, d * 2.5));
        gas = 0.85 * diff.gasMult;
        if (Math.abs(d) > 0.85 && Math.hypot(c.vx, c.vz) > 0.45) drift = true;
      } else if (isLowHp) {
        let nearest = null, minD = Infinity;
        for (const o of cars) {
          if (o === c || o.dead) continue;
          const dist = Math.hypot(o.x - c.x, o.z - c.z);
          if (dist < minD) { minD = dist; nearest = o; }
        }
        if (nearest && minD < 48) {
          const away = Math.atan2(c.z - nearest.z, c.x - nearest.x);
          let d = away - c.ang;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          turn = Math.max(-1, Math.min(1, d * 2.1));
          gas = 0.78 * diff.gasMult;
        } else {
          const orbitAng = Math.atan2(c.z, c.x) + Math.PI * 0.55;
          const tx = Math.cos(orbitAng) * ARENA.rx * 0.55;
          const tz = Math.sin(orbitAng) * ARENA.ry * 0.55;
          const want = Math.atan2(tz - c.z, tx - c.x);
          let d = want - c.ang;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          turn = Math.max(-1, Math.min(1, d * 1.8));
          gas = 0.65 * diff.gasMult;
        }
      } else {
        if (!c.target || c.target.dead || c.aiT <= 0) {
          const list = cars.filter(x => !x.dead && x !== c);
          list.sort((a, b) => isEndgame ? (a.hp - b.hp) : ((a.hp * 0.9 + Math.hypot(a.x - c.x, a.z - c.z)) - (b.hp * 0.9 + Math.hypot(b.x - c.x, b.z - c.z))));
          const pickIdx = isEndgame ? 0 : Math.min(list.length - 1, Math.floor(Math.random() * Math.min(3, list.length)));
          c.target = list[pickIdx];
          c.aiT = 95 + Math.random() * 85;
          c.aiTurn = Math.random() > 0.5 ? 1 : -1;
        }
        if (c.target) {
          const sideOffX = -Math.sin(c.target.ang) * 1.4;
          const sideOffZ = Math.cos(c.target.ang) * 1.4;
          const tx = c.target.x + c.target.vx * 11 + sideOffX;
          const tz = c.target.z + c.target.vz * 11 + sideOffZ;
          const want = Math.atan2(tz - c.z, tx - c.x);
          let d = want - c.ang;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          turn = Math.max(-1, Math.min(1, d * 2.1));
          gas = (Math.abs(d) > 1.6 ? 0.42 : 0.78) * diff.gasMult;
          if (Math.abs(d) > 1.0 && Math.hypot(c.vx, c.vz) > 0.55) drift = true;
        }
      }
    }
  }

  if (countdownTimer > 0) {
    gas = 0;
    turn = 0;
  }

  const fx = Math.cos(c.ang), fz = Math.sin(c.ang);
  const rx = -fz, rz = fx;

  const power = c.spec.power * (0.62 + 0.38 * (c.hp / c.maxHp));
  c.vx += fx * gas * power;
  c.vz += fz * gas * power;

  const fSpd = c.vx * fx + c.vz * fz;
  const lSpd = c.vx * rx + c.vz * rz;

  const grip = Math.min(0.955, (drift ? 0.915 : 0.72) * currentSeason.gripMult);
  const drag = drift ? 0.964 : 0.974;

  c.vx = (fx * fSpd + rx * lSpd * grip) * drag;
  c.vz = (fz * fSpd + rz * lSpd * grip) * drag;

  const spd = Math.hypot(c.vx, c.vz);
  if (spd > 0.025) {
    const dir = fSpd >= -0.02 ? 1 : -1;
    const steerRate = drift ? c.spec.driftSteer : c.spec.steer;
    const pull = (c.hp < c.maxHp * 0.35 && gas > 0) ? c.driftBias : 0;
    c.ang += (turn * steerRate * Math.min(1, spd / 0.25) * dir) + pull;
  }

  c.x += c.vx;
  c.z += c.vz;

  if ((Math.abs(lSpd) > 0.22 || (drift && spd > 0.32)) && Math.random() < 0.65) {
    addSkid(c.x - fx * 1.4 - rx * 0.9, c.z - fz * 1.4 - rz * 0.9, c.ang);
    addSkid(c.x - fx * 1.4 + rx * 0.9, c.z - fz * 1.4 + rz * 0.9, c.ang);
  }

  const nx = c.x / (ARENA.rx - 2.6);
  const nz = c.z / (ARENA.ry - 2.6);
  if (Math.hypot(nx, nz) > 1) {
    const a = Math.atan2(nz, nx);
    c.x = Math.cos(a) * (ARENA.rx - 2.6);
    c.z = Math.sin(a) * (ARENA.ry - 2.6);
    const impact = Math.hypot(c.vx, c.vz);
    c.vx *= -0.32;
    c.vz *= -0.32;
    c.vang += (Math.random() - 0.5) * 0.04;
    if (!c.isPlayer) {
      c.aiRev = 32;
      c.aiTurn = Math.random() > 0.5 ? 0.85 : -0.85;
    }
    if (impact > 0.28) {
      addSparks(c.x, c.z, 6);
      if (c.isPlayer && window.SoundFX) SoundFX.playCrash(impact * 0.6);
    }
  }

  c.mesh.group.visible = c.invuln > 0 ? (Math.floor(c.invuln / 5) % 2 === 0) : true;
  c.mesh.group.position.set(c.x, 0, c.z);
  c.mesh.group.rotation.y = -c.ang;
  c.mesh.group.rotation.x = THREE.MathUtils.lerp(c.mesh.group.rotation.x, -turn * Math.min(0.11, spd * 0.14), 0.18);
  c.mesh.group.rotation.z = THREE.MathUtils.lerp(c.mesh.group.rotation.z, -gas * 0.04, 0.18);

  c.mesh.wheels[0].rotation.y = -turn * 0.42;
  c.mesh.wheels[1].rotation.y = -turn * 0.42;
  c.mesh.wheels.forEach(w => { w.rotation.z -= fSpd * 0.45; });
}

function getAxes(c) {
  const cos = Math.cos(c.ang), sin = Math.sin(c.ang);
  return [{ x: cos, z: sin }, { x: -sin, z: cos }];
}

function project(c, axis) {
  const cos = Math.cos(c.ang), sin = Math.sin(c.ang);
  const hw = CAR_W * 0.5, hh = CAR_H * 0.5;
  const r = Math.abs(axis.x * cos + axis.z * sin) * hw + Math.abs(axis.x * -sin + axis.z * cos) * hh;
  const center = c.x * axis.x + c.z * axis.z;
  return { min: center - r, max: center + r };
}

function checkHits() {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (Math.hypot(b.x - a.x, b.z - a.z) > 6.5) continue;

      const axes = [...getAxes(a), ...getAxes(b)];
      let minOverlap = Infinity;
      let mtv = null;

      for (const ax of axes) {
        const p1 = project(a, ax);
        const p2 = project(b, ax);
        const ov = Math.min(p1.max, p2.max) - Math.max(p1.min, p2.min);
        if (ov <= 0) { minOverlap = 0; break; }
        if (ov < minOverlap) { minOverlap = ov; mtv = ax; }
      }

      if (minOverlap > 0 && mtv) {
        const dx = b.x - a.x, dz = b.z - a.z;
        const sign = (dx * mtv.x + dz * mtv.z) >= 0 ? 1 : -1;
        const nx = mtv.x * sign, nz = mtv.z * sign;

        a.x -= nx * minOverlap * 0.5;
        a.z -= nz * minOverlap * 0.5;
        b.x += nx * minOverlap * 0.5;
        b.z += nz * minOverlap * 0.5;

        const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
        const rv = -(rvx * nx + rvz * nz);

        if (rv > 0) {
          const totalMass = a.spec.mass + b.spec.mass;
          const ratioA = b.spec.mass / totalMass;
          const ratioB = a.spec.mass / totalMass;
          const impulse = rv * 1.48;

          a.vx -= nx * impulse * ratioA; a.vz -= nz * impulse * ratioA;
          b.vx += nx * impulse * ratioB; b.vz += nz * impulse * ratioB;

          const cx = (a.x + b.x) * 0.5, cz = (a.z + b.z) * 0.5;
          a.vang -= ((cx - a.x) * nz - (cz - a.z) * nx) * impulse * ratioA * 0.032;
          b.vang -= ((cx - b.x) * -nz - (cz - b.z) * -nx) * impulse * ratioB * 0.032;

          if (rv > 0.16) {
            addSparks(cx, cz, Math.min(22, Math.floor(rv * 28)));
            if (a.isPlayer || b.isPlayer) {
              shake = Math.min(1.5, rv * 1.6);
              if (rv > 0.55) hitStop = 2;
              if (window.SoundFX) SoundFX.playCrash(rv);
            }

            const af = Math.cos(a.ang) * nx + Math.sin(a.ang) * nz;
            const bf = -(Math.cos(b.ang) * nx + Math.sin(b.ang) * nz);
            const dmg = rv * 46;

            if (!a.dead && a.cd === 0 && a.invuln === 0) {
              const multA = Math.abs(af) > 0.65 ? 0.5 : 1.4;
              a.hp = Math.max(0, a.hp - Math.round(dmg * multA * b.spec.dmgMult));
              a.cd = 12;
              updateHpSprite(a);
            }
            if (!b.dead && b.cd === 0 && b.invuln === 0) {
              const multB = Math.abs(bf) > 0.65 ? 0.5 : 1.4;
              b.hp = Math.max(0, b.hp - Math.round(dmg * multB * a.spec.dmgMult));
              b.cd = 12;
              updateHpSprite(b);
            }

            if (!a.dead && a.hp <= 0) {
              a.dead = true;
              a.mesh.bodyMat.color.setHex(0x2b2623);
              updateHpSprite(a);
              addSparks(a.x, a.z, 26);
              if (b.isPlayer) kills++;
            }
            if (!b.dead && b.hp <= 0) {
              b.dead = true;
              b.mesh.bodyMat.color.setHex(0x2b2623);
              updateHpSprite(b);
              addSparks(b.x, b.z, 26);
              if (a.isPlayer) kills++;
            }
          }
        }
      }
    }
  }
}

function drawRadar() {
  rctx.clearRect(0, 0, 220, 150);
  rctx.save();
  rctx.translate(110, 75);

  rctx.beginPath();
  rctx.ellipse(0, 0, 98, 64, 0, 0, Math.PI * 2);
  rctx.fillStyle = '#3f2f21';
  rctx.fill();
  rctx.lineWidth = 2;
  rctx.strokeStyle = '#7a5c43';
  rctx.stroke();

  const sx = 98 / ARENA.rx;
  const sy = 64 / ARENA.ry;

  for (const c of cars) {
    const rx = c.x * sx;
    const ry = c.z * sy;
    rctx.fillStyle = c.dead ? '#555' : (c.isPlayer ? '#3498db' : (c.hp < c.maxHp * 0.42 ? '#f39c12' : '#e74c3c'));
    rctx.beginPath();
    rctx.arc(rx, ry, c.isPlayer ? 4.2 : 3.2, 0, Math.PI * 2);
    rctx.fill();

    if (c.isPlayer && !c.dead) {
      rctx.strokeStyle = '#fff';
      rctx.lineWidth = 1.5;
      rctx.beginPath();
      rctx.moveTo(rx, ry);
      rctx.lineTo(rx + Math.cos(c.ang) * 10, ry + Math.sin(c.ang) * 10);
      rctx.stroke();
    }
  }
  rctx.restore();
}

function startGame() {
  if (menuAnimId) {
    cancelAnimationFrame(menuAnimId);
    menuAnimId = null;
  }
  if (previewCarGroup) {
    scene.remove(previewCarGroup);
    previewCarGroup = null;
  }

  kills = 0;
  shake = 0;
  hitStop = 0;
  paused = false;
  roundTransition = false;
  pauseMenu.style.display = 'none';
  clearArenaEntities();

  const st = window.GameSettings;
  const isTourney = st.selectedMode === 'tournament';
  currentRound = 1;
  roundTimeFrames = isTourney ? 75 * 60 : 0;

  if (hudRoundBox) {
    hudRoundBox.classList.toggle('hidden', !isTourney);
    if (roundInfoEl) roundInfoEl.textContent = '1 / 2';
  }
  if (hudTimerBox) {
    hudTimerBox.classList.toggle('hidden', !isTourney);
    if (roundTimerEl) roundTimerEl.textContent = '75с';
  }

  const clsSpec = CAR_CLASSES[st.selectedClass];
  hudCarName.textContent = 'ПРОЧНОСТЬ (' + clsSpec.name + ')';

  cars.push(makeCar(-110, 0, 0, st.selectedColor, clsSpec.num, true, st.selectedClass));

  const botPalette = ['#c0392b', '#d4ac0d', '#27ae60', '#8e44ad', '#d35400', '#16a085', '#e84393', '#6c5ce7', '#00b894', '#fdcb6e', '#e17055'];
  const botNums = ['13', '42', '88', '09', '54', '21', '66', '99', '17', '33', '71'];

  for (let i = 0; i < st.selectedCount; i++) {
    const angle = ((i + 1) / (st.selectedCount + 1)) * Math.PI * 2;
    const bx = Math.cos(angle) * (ARENA.rx * 0.68);
    const bz = Math.sin(angle) * (ARENA.ry * 0.68);
    const faceAng = Math.atan2(-bz, -bx);
    let bColor = botPalette[i % botPalette.length];
    if (bColor.toLowerCase() === st.selectedColor.toLowerCase()) bColor = '#95a5a6';
    cars.push(makeCar(bx, bz, faceAng, bColor, botNums[i % botNums.length], false, st.selectedClass));
  }

  countdownTimer = 180;
  lastBeepSec = 4;
  if (window.SoundFX) SoundFX.init();

  running = true;
  overlay.style.display = 'none';
  requestAnimationFrame(loop);
}

function endMatch(isVictory, prizeAmount) {
  running = false;
  paused = false;
  roundTransition = false;
  countdownTimer = 0;
  if (countdownEl) countdownEl.classList.add('hidden');
  if (hudRoundBox) hudRoundBox.classList.add('hidden');
  if (hudTimerBox) hudTimerBox.classList.add('hidden');
  if (window.SoundFX) SoundFX.update(0, false, false, false);
  pauseMenu.style.display = 'none';

  resultBanner.classList.remove('hidden');
  if (isVictory) {
    if (window.SoundFX) SoundFX.playWin();
    saveCareerProgress(prizeAmount);
    titleEl.textContent = 'ПОБЕДА В ДЕРБИ!';
    titleEl.style.color = '#2ecc71';
    resultBanner.className = 'result-banner win';
    resultBanner.innerHTML = 'Ты остался последним на ходу (нокаутов: <b>' + kills + '</b>)! Заработано <b>+$' + prizeAmount + '</b>';
  } else {
    titleEl.textContent = 'КУЗОВ В ХЛАМ!';
    titleEl.style.color = '#e74c3c';
    resultBanner.className = 'result-banner lose';
    resultBanner.innerHTML = 'Твоя машина заглохла (нокаутов: <b>' + kills + '</b>). Призовые <b>$' + prizeAmount + '</b> достались сопернику.';
  }

  btn.textContent = 'ВЫЕХАТЬ СНОВА';
  overlay.style.display = 'flex';
  clearArenaEntities();
  if (typeof window.updateMenuPreviewCar === 'function') window.updateMenuPreviewCar();
  if (!menuAnimId) menuIdleLoop();
}

function loop() {
  if (!running) return;
  if (paused) {
    if (window.SoundFX) SoundFX.update(0, false, false, false);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
    return;
  }

  if (hitStop > 0) {
    hitStop--;
    requestAnimationFrame(loop);
    return;
  }

  if (countdownTimer > 0) {
    const sec = Math.ceil(countdownTimer / 60);
    if (sec !== lastBeepSec) {
      lastBeepSec = sec;
      if (countdownEl) {
        countdownEl.classList.remove('hidden', 'go');
        countdownEl.textContent = sec;
      }
      if (window.SoundFX) SoundFX.playBeep(false);
    }
    countdownTimer--;
    if (countdownTimer === 0) {
      if (countdownEl) {
        countdownEl.textContent = 'СТАРТ!';
        countdownEl.classList.add('go');
        setTimeout(() => countdownEl.classList.add('hidden'), 650);
      }
      if (window.SoundFX) SoundFX.playBeep(true);
    }
  }

  const isTourney = window.GameSettings.selectedMode === 'tournament';
  if (isTourney && currentRound === 1 && countdownTimer === 0 && !roundTransition) {
    roundTimeFrames--;
    const secLeft = Math.max(0, Math.ceil(roundTimeFrames / 60));
    if (roundTimerEl) roundTimerEl.textContent = secLeft + 'с';

    if (roundTimeFrames <= 0) {
      const survivors = cars.filter(c => !c.dead);
      if (survivors.length > 1) {
        roundTransition = true;
        if (window.SoundFX) SoundFX.playBeep(true);
        if (countdownEl) {
          countdownEl.classList.remove('hidden', 'go');
          countdownEl.textContent = 'В ФИНАЛ!';
        }
        setTimeout(() => {
          if (running) startFinalRound(survivors);
        }, 1600);
      }
    }
  }

  cars.forEach(updateCar);
  checkHits();
  if (weatherSystem && weatherSystem.visible) {
    const pos = weatherSystem.geometry.attributes.position.array;
    const fallSpd = currentSeason.weather === 'leaves' ? 0.14 : 0.24;
    const sway = currentSeason.weather === 'leaves' ? 0.12 : 0.04;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 1] -= fallSpd;
      pos[i] += Math.sin(pos[i + 1] * 0.06 + i) * sway;
      if (pos[i + 1] < 0) pos[i + 1] = 65;
    }
    weatherSystem.geometry.attributes.position.needsUpdate = true;
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.vy -= p.grav;
    p.mesh.position.x += p.vx;
    p.mesh.position.y += p.vy;
    p.mesh.position.z += p.vz;
    p.life--;
    p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }

  for (let i = skidMeshes.length - 1; i >= 0; i--) {
    const s = skidMeshes[i];
    s.life--;
    s.mesh.material.opacity = (s.life / 220) * 0.45;
    if (s.life <= 0) {
      scene.remove(s.mesh);
      skidMeshes.splice(i, 1);
    }
  }

  const p = cars[0];
  if (window.SoundFX) {
    const pSpd = Math.hypot(p.vx, p.vz);
    const isGas = !!(keys['KeyW'] || keys['ArrowUp'] || keys['KeyS'] || keys['ArrowDown']);
    const isSkid = !!(keys['Space'] && pSpd > 0.25);
    SoundFX.update(pSpd, isGas, isSkid, running && !paused && !p.dead);
  }

  const camDist = camMode === 0 ? 15.5 : 26;
  const camHeight = camMode === 0 ? 6.8 : 13.5;

  const targetCamX = p.x - Math.cos(p.ang) * camDist;
  const targetCamZ = p.z - Math.sin(p.ang) * camDist;
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, 0.14);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, 0.14);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, camHeight, 0.14);

  if (shake > 0.02) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    shake *= 0.82;
  } else {
    shake = 0;
  }

  camera.lookAt(p.x + Math.cos(p.ang) * 7, 1.4, p.z + Math.sin(p.ang) * 7);

  drawRadar();
  if (weatherSystem && weatherSystem.visible) {
    const pos = weatherSystem.geometry.attributes.position.array;
    const fallSpd = currentSeason.weather === 'leaves' ? 0.14 : 0.24;
    const sway = currentSeason.weather === 'leaves' ? 0.12 : 0.04;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 1] -= fallSpd;
      pos[i] += Math.sin(pos[i + 1] * 0.06 + i) * sway;
      if (pos[i + 1] < 0) pos[i + 1] = 65;
    }
    weatherSystem.geometry.attributes.position.needsUpdate = true;
  }

  renderer.render(scene, camera);

  const totalCars = cars.length;
  const left = cars.filter(c => !c.isPlayer && !c.dead).length;
  const hpPct = Math.max(0, (p.hp / p.maxHp) * 100);
  hpBar.style.width = hpPct + '%';
  hpBar.style.background = hpPct > 50 ? '#2ecc71' : (hpPct > 25 ? '#f39c12' : '#e74c3c');
  hpNum.textContent = Math.max(0, p.hp) + '/' + p.maxHp;
  aliveEl.textContent = (left + (p.dead ? 0 : 1)) + ' / ' + totalCars;
  killsEl.textContent = kills;

  const currentPrize = calcPrize();
  if (p.dead) {
    endMatch(false, currentPrize);
    return;
  }
  if (left === 0 && !roundTransition) {
    endMatch(true, currentPrize);
    return;
  }

  requestAnimationFrame(loop);
}

function toggleSoundMute() {
  if (!window.SoundFX) return;
  const isMuted = SoundFX.toggleMute();
  if (soundBtnHud) soundBtnHud.textContent = isMuted ? 'ЗВУК: ВЫКЛ [M]' : 'ЗВУК: ВКЛ [M]';
}

function clearAllKeys() {
  for (const k in keys) keys[k] = false;
}

document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Escape' && running) togglePause();
  if (e.code === 'KeyR' && running && !paused) resetPlayerCar();
  if (e.code === 'KeyC' && running && !paused) camMode = (camMode + 1) % 2;
  if (e.code === 'KeyM') toggleSoundMute();
  if (!running && e.code === 'Enter') startGame();
});
document.addEventListener('keyup', e => { keys[e.code] = false; });

window.addEventListener('blur', () => {
  clearAllKeys();
  if (running && !paused) togglePause();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearAllKeys();
    if (running && !paused) togglePause();
  }
});

btn.addEventListener('click', startGame);
if (soundBtnHud) soundBtnHud.addEventListener('click', toggleSoundMute);
pauseBtnHud.addEventListener('click', togglePause);
btnResume.addEventListener('click', togglePause);
btnResetCar.addEventListener('click', () => { togglePause(); resetPlayerCar(); });
btnRestart.addEventListener('click', () => { togglePause(); startGame(); });
btnMainMenu.addEventListener('click', returnToMainMenu);

function menuIdleLoop() {
  if (running) {
    menuAnimId = null;
    return;
  }
  if (!previewCarGroup && typeof window.updateMenuPreviewCar === 'function') {
    window.updateMenuPreviewCar();
  }
  if (previewCarGroup) {
    previewCarGroup.rotation.y += 0.005;
  }
  camera.position.set(0, 4.6, 12.5);
  camera.lookAt(3.2, 1.1, 0);
  renderer.render(scene, camera);
  menuAnimId = requestAnimationFrame(menuIdleLoop);
}

menuIdleLoop();
// --- Автоопределение устройства (ПК / Телефон) и мультитач-управление ---
const touchControls = document.getElementById('touch-controls');
const mobileOpacityGroup = document.getElementById('mobile-opacity-group');
const opacitySlider = document.getElementById('touch-opacity-slider');
const opacityValEl = document.getElementById('opacity-val');

function detectTouchDevice() {
  const hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  return (hasTouch && coarsePointer) || mobileUA || window.innerWidth <= 850;
}

function applyTouchOpacity(percent) {
  const val = Math.max(20, Math.min(100, parseInt(percent, 10) || 65));
  if (touchControls) {
    touchControls.style.setProperty('--touch-opacity', (val / 100).toFixed(2));
  }
  if (opacityValEl) opacityValEl.textContent = val + '%';
  if (opacitySlider) opacitySlider.value = val;
  if (typeof safeStorage !== 'undefined') {
    safeStorage.set('wd1990_touch_opacity', val);
  }
}

const savedOpacity = (typeof safeStorage !== 'undefined') ? safeStorage.get('wd1990_touch_opacity', '65') : '65';
applyTouchOpacity(savedOpacity);

if (opacitySlider) {
  opacitySlider.addEventListener('input', (e) => {
    applyTouchOpacity(e.target.value);
  });
}

function updateTouchVisibility() {
  const isTouch = detectTouchDevice();
  if (mobileOpacityGroup) {
    mobileOpacityGroup.style.display = isTouch ? 'flex' : 'none';
  }
  if (!touchControls) return;
  const showButtons = running && !paused && isTouch;
  touchControls.classList.toggle('hidden', !showButtons);
}

function bindTouchButton(btnId, keyCode) {
  const el = document.getElementById(btnId);
  if (!el) return;
  const press = (e) => {
    e.preventDefault();
    keys[keyCode] = true;
    el.classList.add('pressed');
  };
  const release = (e) => {
    e.preventDefault();
    keys[keyCode] = false;
    el.classList.remove('pressed');
  };
  el.addEventListener('touchstart', press, { passive: false });
  el.addEventListener('touchend', release, { passive: false });
  el.addEventListener('touchcancel', release, { passive: false });
  el.addEventListener('mousedown', press);
  el.addEventListener('mouseup', release);
  el.addEventListener('mouseleave', release);
}

bindTouchButton('t-left', 'ArrowLeft');
bindTouchButton('t-right', 'ArrowRight');
bindTouchButton('t-gas', 'ArrowUp');
bindTouchButton('t-brake', 'ArrowDown');
bindTouchButton('t-drift', 'Space');

window.addEventListener('resize', updateTouchVisibility);
updateTouchVisibility();
setInterval(updateTouchVisibility, 200);
