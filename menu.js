// --- Безопасное хранилище (работает и на GitHub Pages, и с диска file://) ---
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

// --- Характеристики классов машин ---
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

// --- Настройки сложности ботов ---
const DIFF_CONFIG = {
  easy:   { gasMult: 0.82, dodgeChance: 0.45, hpMult: 0.85, prizeMult: 0.7 },
  normal: { gasMult: 1.00, dodgeChance: 0.85, hpMult: 1.00, prizeMult: 1.0 },
  hard:   { gasMult: 1.15, dodgeChance: 1.00, hpMult: 1.18, prizeMult: 1.5 }
};

// --- Глобальное состояние настроек игрока ---
window.GameSettings = {
  selectedClass: 'muscle',
  selectedColor: '#2980b9',
  selectedDiff: 'normal',
  selectedCount: 8,
  playerBank: parseInt(safeStorage.get('wd1990_bank', '0'), 10) || 0,
  playerWins: parseInt(safeStorage.get('wd1990_wins', '0'), 10) || 0
};

const overlay = document.getElementById('overlay');
const titleEl = document.getElementById('title');
const resultBanner = document.getElementById('result-banner');
const bankHud = document.getElementById('bank-hud');
const menuBank = document.getElementById('menu-bank');
const menuWins = document.getElementById('menu-wins');
const prizePreview = document.getElementById('prize-preview');
const btn = document.getElementById('btn');
const btnRulesToggle = document.getElementById('btn-rules-toggle');
const rulesBox = document.getElementById('rules-box');

function calcPrize() {
  const base = 500 + window.GameSettings.selectedCount * 35;
  return Math.round((base * DIFF_CONFIG[window.GameSettings.selectedDiff].prizeMult) / 10) * 10;
}

function updateMenuUI() {
  const cls = CAR_CLASSES[window.GameSettings.selectedClass];
  document.getElementById('stat-hp').style.width = cls.stats.hp + '%';
  document.getElementById('val-hp').textContent = cls.hp;
  document.getElementById('stat-spd').style.width = cls.stats.spd + '%';
  document.getElementById('val-spd').textContent = cls.stats.spd + '%';
  document.getElementById('stat-hnd').style.width = cls.stats.hnd + '%';
  document.getElementById('val-hnd').textContent = cls.stats.hnd + '%';
  document.getElementById('stat-pwr').style.width = cls.stats.pwr + '%';
  document.getElementById('val-pwr').textContent = cls.stats.pwr + '%';

  prizePreview.textContent = '$' + calcPrize();
  menuBank.textContent = '$' + window.GameSettings.playerBank;
  menuWins.textContent = window.GameSettings.playerWins;
  bankHud.textContent = '$' + window.GameSettings.playerBank;

  // Если в game.js подключено 3D-превью машины в меню — обновляем модельку сразу
  if (typeof window.updateMenuPreviewCar === 'function') {
    window.updateMenuPreviewCar();
  }
}

function saveCareerProgress(prizeWon) {
  window.GameSettings.playerBank += prizeWon;
  window.GameSettings.playerWins += 1;
  safeStorage.set('wd1990_bank', window.GameSettings.playerBank);
  safeStorage.set('wd1990_wins', window.GameSettings.playerWins);
  updateMenuUI();
}

// --- Обработчики кнопок гаража ---
document.querySelectorAll('#class-selector .class-card').forEach(card => {
  card.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#class-selector .class-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    window.GameSettings.selectedClass = card.dataset.class;
    updateMenuUI();
  });
});

document.querySelectorAll('#color-selector .swatch').forEach(sw => {
  sw.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#color-selector .swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    window.GameSettings.selectedColor = sw.dataset.color;
    updateMenuUI();
  });
});

document.querySelectorAll('#diff-selector .opt-btn').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#diff-selector .opt-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    window.GameSettings.selectedDiff = b.dataset.diff;
    updateMenuUI();
  });
});

document.querySelectorAll('#count-selector .opt-btn').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#count-selector .opt-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    window.GameSettings.selectedCount = parseInt(b.dataset.count, 10);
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
