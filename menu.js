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
    name: 'ДРИФТ-КОРЧ #86',
    num: '86',
    hp: 175,
    power: 0.029,
    steer: 0.052,
    driftSteer: 0.072,
    mass: 0.85,
    dmgMult: 0.90
  },
  muscle: {
    name: 'МАСЛКАР #77',
    num: '77',
    hp: 220,
    power: 0.025,
    steer: 0.044,
    driftSteer: 0.062,
    mass: 1.0,
    dmgMult: 1.0
  },
  tank: {
    name: 'БРОНЕТАНК #01',
    num: '01',
    hp: 300,
    power: 0.021,
    steer: 0.036,
    driftSteer: 0.052,
    mass: 1.35,
    dmgMult: 1.25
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
  selectedMode: 'single',
  selectedSeason: 'summer',
  selectedDiff: 'normal',
  selectedCount: 8,
  playerBank: parseInt(safeStorage.get('wd1990_bank', '0'), 10) || 0,
  playerWins: parseInt(safeStorage.get('wd1990_wins', '0'), 10) || 0
};

const overlay = document.getElementById('overlay');
const titleEl = document.getElementById('title');
const resultBanner = document.getElementById('result-banner');
const bankVal = document.getElementById('bank-val');
const menuBank = document.getElementById('menu-bank');
const menuWins = document.getElementById('menu-wins');
const prizePreviewVal = document.getElementById('prize-preview-val');
const btn = document.getElementById('btn');

function calcPrize() {
  const base = 500 + window.GameSettings.selectedCount * 35;
  const diffMult = DIFF_CONFIG[window.GameSettings.selectedDiff].prizeMult;
  const modeMult = window.GameSettings.selectedMode === 'tournament' ? 2.5 : 1.0;
  return Math.round((base * diffMult * modeMult) / 10) * 10;
}

function updateMenuUI() {
  if (prizePreviewVal) prizePreviewVal.textContent = '$' + calcPrize();
  if (menuBank) menuBank.textContent = '$' + window.GameSettings.playerBank;
  if (menuWins) menuWins.textContent = window.GameSettings.playerWins;
  if (bankVal) bankVal.textContent = '$' + window.GameSettings.playerBank;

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
document.querySelectorAll('#class-list .class-card').forEach(card => {
  card.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#class-list .class-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    window.GameSettings.selectedClass = card.dataset.class;
    updateMenuUI();
  });
});

document.querySelectorAll('#color-list .color-swatch').forEach(sw => {
  sw.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#color-list .color-swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    window.GameSettings.selectedColor = sw.dataset.color;
    updateMenuUI();
  });
});

document.querySelectorAll('#mode-list .pill').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#mode-list .pill').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    window.GameSettings.selectedMode = b.dataset.mode;
    updateMenuUI();
  });
});

document.querySelectorAll('#season-list .pill').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#season-list .pill').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    window.GameSettings.selectedSeason = b.dataset.season;
    if (typeof window.applySeasonTheme === 'function') {
      window.applySeasonTheme(window.GameSettings.selectedSeason);
    }
  });
});

document.querySelectorAll('#diff-list .pill').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#diff-list .pill').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    window.GameSettings.selectedDiff = b.dataset.diff;
    updateMenuUI();
  });
});

document.querySelectorAll('#count-list .pill').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('#count-list .pill').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    window.GameSettings.selectedCount = parseInt(b.dataset.count, 10);
    updateMenuUI();
  });
});

updateMenuUI();
