/**
 * Arcade Hub: Magic Tiles, Candy Crush & AeroCrash
 */

// Global State
const state = {
  coins: 1000,
  bestScore: 0,
  lastDailyBonus: 0,
  history: []
};

// Load saved state
function loadState() {
  const saved = localStorage.getItem('arcade_hub_state');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      Object.assign(state, parsed);
    } catch(e) {}
  }
}

function saveState() {
  localStorage.setItem('arcade_hub_state', JSON.stringify(state));
}

// UI Elements
const headerCoins = document.getElementById('header-coins');
const withdrawCoinsBalance = document.getElementById('withdraw-coins-balance');
const withdrawNairaValue = document.getElementById('withdraw-naira-value');
const toastEl = document.getElementById('toast');

function showToast(msg, icon = 'fa-info-circle') {
  toastEl.innerHTML = `<i class="fa-solid ${icon}"></i> ${msg}`;
  toastEl.classList.add('show');
  setTimeout(() => {
    toastEl.classList.remove('show');
  }, 3000);
}

function updateWalletUI() {
  headerCoins.textContent = state.coins.toLocaleString();
  withdrawCoinsBalance.textContent = state.coins.toLocaleString();
  const nairaVal = state.coins * 10;
  withdrawNairaValue.textContent = `₦${nairaVal.toLocaleString()}`;
  document.getElementById('btn-naira-payout').textContent = `₦${Math.min(state.coins * 10, 5000).toLocaleString()}`;
}

// DAILY BONUS
document.getElementById('btn-daily-bonus').addEventListener('click', () => {
  const now = Date.now();
  if (now - state.lastDailyBonus < 24 * 60 * 60 * 1000) {
    const hoursLeft = Math.ceil((24 * 60 * 60 * 1000 - (now - state.lastDailyBonus)) / (1000 * 60 * 60));
    showToast(`Daily bonus already claimed! Next bonus in ~${hoursLeft} hours.`, 'fa-clock');
    return;
  }
  state.lastDailyBonus = now;
  state.coins += 250;
  saveState();
  updateWalletUI();
  showToast('Claimed +250 Free Coins Daily Bonus!', 'fa-gift');
});

// THEME TOGGLE
const themeToggle = document.getElementById('theme-toggle');
themeToggle.addEventListener('click', () => {
  document.documentElement.classList.toggle('dark');
  document.documentElement.classList.toggle('light');
  const isDark = document.documentElement.classList.contains('dark');
  themeToggle.innerHTML = isDark ? '<i class="fa-solid fa-moon"></i>' : '<i class="fa-solid fa-sun"></i>';
});

// TABS NAVIGATION
const tabBtns = document.querySelectorAll('.tab-btn');
const viewSections = document.querySelectorAll('.view-section');

tabBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const targetId = btn.getAttribute('data-tab');
    tabBtns.forEach(b => b.classList.remove('active'));
    viewSections.forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(targetId).classList.add('active');

    if (targetId === 'tiles-view' && tilesGame.running === false && tilesGame.gameOver === false) {
      resizeTilesCanvas();
    }
  });
});

// ==========================================
// AUDIO SYNTHESIZER (Web Audio API)
// ==========================================
let audioCtx = null;
function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function playPianoNote(freq) {
  try {
    const ctx = getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  } catch(e) {}
}

function playCandySound(type = 'pop') {
  try {
    const ctx = getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    if (type === 'match') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.2);
    } else if (type === 'special') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(900, ctx.currentTime + 0.3);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(261.63, ctx.currentTime + 0.15);
    }

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch(e) {}
}


// ==========================================
// GAME 1: CANDY CRUSH SAGA
// ==========================================
const CANDY_TYPES = ['🍓', '🍋', '🍇', '🍊', '🍏', '🫐'];
const candyGridEl = document.getElementById('candy-grid');
const candyScoreEl = document.getElementById('candy-score');
const candyMovesEl = document.getElementById('candy-moves');
const candyTargetEl = document.getElementById('candy-target');
const candyLevelEl = document.getElementById('candy-level');
const candyOverlay = document.getElementById('candy-overlay');

let candyGame = {
  running: false,
  score: 0,
  moves: 25,
  target: 1500,
  level: 1,
  board: [], // 8x8 array of {type, special, element}
  selectedTile: null,
  isAnimating: false
};

function initCandyBoard() {
  candyGame.board = [];
  candyGridEl.innerHTML = '';
  for (let r = 0; r < 8; r++) {
    candyGame.board[r] = [];
    for (let c = 0; c < 8; c++) {
      let type;
      // Ensure no initial matches of 3 on startup
      do {
        type = CANDY_TYPES[Math.floor(Math.random() * CANDY_TYPES.length)];
      } while (
        (c >= 2 && candyGame.board[r][c-1]?.type === type && candyGame.board[r][c-2]?.type === type) ||
        (r >= 2 && candyGame.board[r-1][c]?.type === type && candyGame.board[r-2][c]?.type === type)
      );

      candyGame.board[r][c] = { type, special: null };
    }
  }
  renderCandyDOM();
}

function renderCandyDOM() {
  candyGridEl.innerHTML = '';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const tileData = candyGame.board[r][c];
      const tileDiv = document.createElement('div');
      tileDiv.className = 'candy-tile';
      if (tileData.special === 'h') tileDiv.classList.add('striped-h');
      if (tileData.special === 'v') tileDiv.classList.add('striped-v');
      tileDiv.textContent = tileData.type;
      tileDiv.dataset.row = r;
      tileDiv.dataset.col = c;

      tileDiv.addEventListener('click', () => handleTileClick(r, c));
      candyGridEl.appendChild(tileDiv);
    }
  }
}

function handleTileClick(r, c) {
  if (!candyGame.running || candyGame.isAnimating) return;

  playCandySound('pop');
  const clickedTile = document.querySelector(`[data-row='${r}'][data-col='${c}']`);

  if (!candyGame.selectedTile) {
    candyGame.selectedTile = { r, c };
    clickedTile.classList.add('selected');
    return;
  }

  const prev = candyGame.selectedTile;
  const prevTile = document.querySelector(`[data-row='${prev.r}'][data-col='${prev.c}']`);

  if (prev.r === r && prev.c === c) {
    // Deselect
    clickedTile.classList.remove('selected');
    candyGame.selectedTile = null;
    return;
  }

  // Check if adjacent
  const isAdjacent = (Math.abs(prev.r - r) + Math.abs(prev.c - c)) === 1;
  if (!isAdjacent) {
    if (prevTile) prevTile.classList.remove('selected');
    candyGame.selectedTile = { r, c };
    clickedTile.classList.add('selected');
    return;
  }

  // Swap
  if (prevTile) prevTile.classList.remove('selected');
  candyGame.selectedTile = null;

  swapCandies(prev.r, prev.c, r, c, () => {
    // Check matches
    const matches = findCandyMatches();
    if (matches.length > 0) {
      candyGame.moves--;
      updateCandyUI();
      processMatches(matches);
    } else {
      // Swap back if no match
      swapCandies(r, c, prev.r, prev.c, () => {});
    }
  });
}

function swapCandies(r1, c1, r2, c2, callback) {
  const temp = candyGame.board[r1][c1];
  candyGame.board[r1][c1] = candyGame.board[r2][c2];
  candyGame.board[r2][c2] = temp;
  renderCandyDOM();
  setTimeout(callback, 200);
}

function findCandyMatches() {
  let matchedSet = new Set();

  // Horizontal checks
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 6; c++) {
      let t = candyGame.board[r][c].type;
      if (t && candyGame.board[r][c+1].type === t && candyGame.board[r][c+2].type === t) {
        matchedSet.add(`${r},${c}`);
        matchedSet.add(`${r},${c+1}`);
        matchedSet.add(`${r},${c+2}`);
        // Check for 4 or 5
        if (c+3 < 8 && candyGame.board[r][c+3].type === t) matchedSet.add(`${r},${c+3}`);
        if (c+4 < 8 && candyGame.board[r][c+4].type === t) matchedSet.add(`${r},${c+4}`);
      }
    }
  }

  // Vertical checks
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 8; c++) {
      let t = candyGame.board[r][c].type;
      if (t && candyGame.board[r+1][c].type === t && candyGame.board[r+2][c].type === t) {
        matchedSet.add(`${r},${c}`);
        matchedSet.add(`${r+1},${c}`);
        matchedSet.add(`${r+2},${c}`);
        if (r+3 < 8 && candyGame.board[r+3][c].type === t) matchedSet.add(`${r+3},${c}`);
        if (r+4 < 8 && candyGame.board[r+4][c].type === t) matchedSet.add(`${r+4},${c}`);
      }
    }
  }

  return Array.from(matchedSet).map(str => {
    const [r, c] = str.split(',').map(Number);
    return { r, c };
  });
}

function processMatches(matches) {
  candyGame.isAnimating = true;
  playCandySound('match');

  matches.forEach(m => {
    const tileEl = document.querySelector(`[data-row='${m.r}'][data-col='${m.c}']`);
    if (tileEl) tileEl.classList.add('matched');
  });

  const earnedPoints = matches.length * 50;
  candyGame.score += earnedPoints;
  updateCandyUI();

  setTimeout(() => {
    // Clear matched tiles and drop down
    matches.forEach(m => {
      candyGame.board[m.r][m.c].type = null;
      candyGame.board[m.r][m.c].special = null;
    });

    cascadeCandyBoard(() => {
      // Check for cascade matches
      const nextMatches = findCandyMatches();
      if (nextMatches.length > 0) {
        processMatches(nextMatches);
      } else {
        candyGame.isAnimating = false;
        checkCandyGameEnd();
      }
    });
  }, 300);
}

function cascadeCandyBoard(callback) {
  for (let c = 0; c < 8; c++) {
    let emptyRow = 7;
    for (let r = 7; r >= 0; r--) {
      if (candyGame.board[r][c].type !== null) {
        if (r !== emptyRow) {
          candyGame.board[emptyRow][c] = candyGame.board[r][c];
          candyGame.board[r][c] = { type: null, special: null };
        }
        emptyRow--;
      }
    }
    // Fill remaining top slots with new candies
    for (let r = emptyRow; r >= 0; r--) {
      const type = CANDY_TYPES[Math.floor(Math.random() * CANDY_TYPES.length)];
      candyGame.board[r][c] = { type, special: null };
    }
  }
  renderCandyDOM();
  setTimeout(callback, 250);
}

function updateCandyUI() {
  candyScoreEl.textContent = candyGame.score.toLocaleString();
  candyMovesEl.textContent = candyGame.moves;
  candyTargetEl.textContent = candyGame.target.toLocaleString();
  candyLevelEl.textContent = candyGame.level;
}

function checkCandyGameEnd() {
  if (candyGame.score >= candyGame.target) {
    candyGame.running = false;
    const rewardCoins = 150 * candyGame.level;
    state.coins += rewardCoins;
    saveState();
    updateWalletUI();

    document.getElementById('candy-overlay-title').textContent = 'SWEET VICTORY!';
    document.getElementById('candy-overlay-desc').innerHTML = `Level ${candyGame.level} completed!<br>Won +${rewardCoins} Coins! 🎉`;
    document.getElementById('btn-start-candy').innerHTML = `<i class="fa-solid fa-forward"></i> NEXT LEVEL`;
    candyOverlay.classList.remove('hidden');
    showToast(`Victory! Won +${rewardCoins} Coins!`, 'fa-candy-cane');
  } else if (candyGame.moves <= 0) {
    candyGame.running = false;
    document.getElementById('candy-overlay-title').textContent = 'OUT OF MOVES';
    document.getElementById('candy-overlay-desc').textContent = `Score: ${candyGame.score}. Target was ${candyGame.target}. Try again!`;
    document.getElementById('btn-start-candy').innerHTML = `<i class="fa-solid fa-rotate-right"></i> TRY AGAIN`;
    candyOverlay.classList.remove('hidden');
  }
}

document.getElementById('btn-start-candy').addEventListener('click', () => {
  if (candyGame.score >= candyGame.target) {
    candyGame.level++;
    candyGame.target += 1000;
  } else {
    candyGame.score = 0;
    candyGame.level = 1;
    candyGame.target = 1500;
  }
  candyGame.moves = 25;
  candyGame.running = true;
  candyOverlay.classList.add('hidden');
  initCandyBoard();
  updateCandyUI();
});

document.getElementById('btn-candy-shuffle').addEventListener('click', () => {
  if (!candyGame.running) return;
  if (state.coins < 25) {
    showToast('Need 25 coins to shuffle board.', 'fa-triangle-exclamation');
    return;
  }
  state.coins -= 25;
  saveState();
  updateWalletUI();
  initCandyBoard();
  showToast('Board shuffled!', 'fa-shuffle');
});

document.getElementById('btn-candy-restart').addEventListener('click', () => {
  candyGame.score = 0;
  candyGame.moves = 25;
  candyGame.running = true;
  initCandyBoard();
  updateCandyUI();
  candyOverlay.classList.add('hidden');
});


// ==========================================
// GAME 2: MAGIC PIANO TILES
// ==========================================
const tilesCanvas = document.getElementById('tilesCanvas');
const tilesCtx = tilesCanvas.getContext('2d');
const tilesScoreEl = document.getElementById('tiles-score');
const tilesBestEl = document.getElementById('tiles-best');
const tilesComboEl = document.getElementById('tiles-combo');
const tilesOverlay = document.getElementById('tiles-overlay');
const songSelect = document.getElementById('song-select');

let tilesGame = {
  running: false,
  gameOver: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  speed: 4,
  tiles: [],
  spawnTimer: 0,
  currentSong: 'beethoven',
  noteIndex: 0
};

const SONGS = {
  beethoven: [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25],
  twinkle: [261.63, 261.63, 392.00, 392.00, 440.00, 440.00, 392.00, 349.23, 349.23, 329.63, 329.63, 293.66, 293.66, 261.63],
  cyber: [220.00, 246.94, 261.63, 293.66, 329.63, 370.00, 392.00, 440.00]
};

function resizeTilesCanvas() {
  const container = document.getElementById('tiles-stage-container');
  if (!container) return;
  tilesCanvas.width = container.clientWidth;
  tilesCanvas.height = container.clientHeight;
}
window.addEventListener('resize', resizeTilesCanvas);

function startTilesGame() {
  tilesGame.running = true;
  tilesGame.gameOver = false;
  tilesGame.score = 0;
  tilesGame.combo = 0;
  tilesGame.maxCombo = 0;
  tilesGame.speed = 4.5;
  tilesGame.tiles = [];
  tilesGame.spawnTimer = 0;
  tilesGame.noteIndex = 0;
  tilesGame.currentSong = songSelect.value;

  tilesScoreEl.textContent = '0';
  tilesComboEl.textContent = '0x';
  tilesOverlay.classList.add('hidden');
}

document.getElementById('btn-start-tiles').addEventListener('click', startTilesGame);

// Touch / Click on Piano Tiles
tilesCanvas.addEventListener('pointerdown', (e) => {
  if (!tilesGame.running || tilesGame.gameOver) return;

  const rect = tilesCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const colWidth = tilesCanvas.width / 4;
  const clickedCol = Math.floor(x / colWidth);

  let hit = false;
  for (let i = tilesGame.tiles.length - 1; i >= 0; i--) {
    let t = tilesGame.tiles[i];
    if (t.col === clickedCol && y >= t.y && y <= t.y + t.height && !t.hit) {
      t.hit = true;
      hit = true;
      tilesGame.score += 10 + tilesGame.combo * 2;
      tilesGame.combo++;
      if (tilesGame.combo > tilesGame.maxCombo) tilesGame.maxCombo = tilesGame.combo;
      
      tilesScoreEl.textContent = tilesGame.score;
      tilesComboEl.textContent = tilesGame.combo + 'x';
      
      // Play note
      const songNotes = SONGS[tilesGame.currentSong] || SONGS.beethoven;
      const freq = songNotes[tilesGame.noteIndex % songNotes.length];
      tilesGame.noteIndex++;
      playPianoNote(freq);
      break;
    }
  }

  if (!hit) {
    // Miss penalty
    tilesGame.combo = 0;
    tilesComboEl.textContent = '0x';
  }
});

function updateTiles() {
  if (!tilesGame.running || tilesGame.gameOver) return;

  tilesGame.spawnTimer++;
  if (tilesGame.spawnTimer > Math.max(25, 60 - tilesGame.speed * 4)) {
    tilesGame.spawnTimer = 0;
    const col = Math.floor(Math.random() * 4);
    tilesGame.tiles.push({
      col: col,
      y: -120,
      height: 110,
      hit: false
    });
    // Gradually increase speed
    if (tilesGame.speed < 11) tilesGame.speed += 0.05;
  }

  for (let i = tilesGame.tiles.length - 1; i >= 0; i--) {
    let t = tilesGame.tiles[i];
    t.y += tilesGame.speed;

    // Check if tile passed bottom without being hit
    if (!t.hit && t.y > tilesCanvas.height) {
      tilesGame.gameOver = true;
      tilesGame.running = false;
      endTilesGame();
      break;
    }

    // Remove off-screen hit tiles
    if (t.y > tilesCanvas.height + 50) {
      tilesGame.tiles.splice(i, 1);
    }
  }
}

function renderTiles() {
  if (!tilesCtx) return;
  const w = tilesCanvas.width;
  const h = tilesCanvas.height;

  tilesCtx.clearRect(0, 0, w, h);

  // Draw 4 vertical lanes
  const colWidth = w / 4;
  for (let i = 0; i < 4; i++) {
    tilesCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.15)';
    tilesCtx.fillRect(i * colWidth, 0, colWidth, h);

    tilesCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    tilesCtx.lineWidth = 1;
    tilesCtx.strokeRect(i * colWidth, 0, colWidth, h);
  }

  // Draw tiles
  tilesGame.tiles.forEach(t => {
    if (t.hit) return;
    const x = t.col * colWidth + 4;
    const tileW = colWidth - 8;
    
    // Gradient piano tile
    const grad = tilesCtx.createLinearGradient(x, t.y, x, t.y + t.height);
    grad.addColorStop(0, '#2a2640');
    grad.addColorStop(1, '#0f0d1a');

    tilesCtx.fillStyle = grad;
    tilesCtx.shadowColor = 'rgba(0, 243, 255, 0.4)';
    tilesCtx.shadowBlur = 10;
    tilesCtx.fillRect(x, t.y, tileW, t.height);
    tilesCtx.shadowBlur = 0;

    tilesCtx.strokeStyle = 'var(--primary)';
    tilesCtx.lineWidth = 2;
    tilesCtx.strokeRect(x, t.y, tileW, t.height);
  });
}

function endTilesGame() {
  if (tilesGame.score > state.bestScore) {
    state.bestScore = tilesGame.score;
    tilesBestEl.textContent = state.bestScore;
  }

  const earnedCoins = Math.floor(tilesGame.score / 15);
  if (earnedCoins > 0) {
    state.coins += earnedCoins;
    saveState();
    updateWalletUI();
    showToast(`Game Over! Earned +${earnedCoins} Coins!`, 'fa-coins');
  }

  document.getElementById('tiles-overlay-title').textContent = 'GAME OVER';
  document.getElementById('tiles-overlay-desc').innerHTML = `Score: ${tilesGame.score}<br>Max Combo: ${tilesGame.maxCombo}x<br>Won +${earnedCoins} Coins!`;
  document.getElementById('btn-start-tiles').innerHTML = `<i class="fa-solid fa-rotate-right"></i> PLAY AGAIN`;
  tilesOverlay.classList.remove('hidden');
}


// ==========================================
// GAME 3: AEROCRASH MULTIPLIER
// ==========================================
const crashCanvas = document.getElementById('crashCanvas');
const crashCtx = crashCanvas.getContext('2d');
const multiplierValueEl = document.getElementById('multiplier-value');
const crashStatusText = document.getElementById('crash-status-text');
const betAmountInput = document.getElementById('bet-amount');
const autoCashoutInput = document.getElementById('auto-cashout');
const btnLaunch = document.getElementById('btn-launch');
const btnCashout = document.getElementById('btn-cashout');
const cashoutPreview = document.getElementById('cashout-preview');

let crashState = {
  status: 'WAITING', // WAITING, COUNTDOWN, FLYING, CRASHED
  multiplier: 1.00,
  crashPoint: 1.00,
  currentBet: 50,
  hasCashedOut: false,
  countdownSec: 3,
  flightPath: []
};

function resizeCrashCanvas() {
  const container = crashCanvas.parentElement;
  if (!container) return;
  crashCanvas.width = container.clientWidth;
  crashCanvas.height = container.clientHeight;
}
window.addEventListener('resize', resizeCrashCanvas);

// Quick Chips
document.querySelectorAll('.chip-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const val = btn.getAttribute('data-val');
    if (val === 'max') {
      betAmountInput.value = state.coins;
    } else {
      betAmountInput.value = parseInt(val);
    }
  });
});

function startWaitingCountdown() {
  crashState.status = 'COUNTDOWN';
  crashState.countdownSec = 3;
  btnLaunch.disabled = true;
  document.getElementById('launch-btn-text').textContent = 'NEXT ROUND IN 3s';
  crashStatusText.className = 'status-waiting';
  crashStatusText.textContent = 'NEXT ROUND STARTING...';

  const timer = setInterval(() => {
    crashState.countdownSec--;
    if (crashState.countdownSec > 0) {
      document.getElementById('launch-btn-text').textContent = `NEXT ROUND IN ${crashState.countdownSec}s`;
    } else {
      clearInterval(timer);
      enableLaunchReady();
    }
  }, 1000);
}

function enableLaunchReady() {
  crashState.status = 'WAITING';
  btnLaunch.disabled = false;
  document.getElementById('launch-btn-text').textContent = 'LAUNCH ROCKET';
  crashStatusText.textContent = 'READY FOR TAKEOFF';
  betAmountInput.value = Math.min(parseInt(betAmountInput.value) || 50, state.coins);
}

btnLaunch.addEventListener('click', () => {
  const bet = parseInt(betAmountInput.value);
  if (isNaN(bet) || bet < 10) {
    showToast('Minimum bet is 10 coins.', 'fa-triangle-exclamation');
    return;
  }
  if (bet > state.coins) {
    showToast('Insufficient coins for this wager.', 'fa-triangle-exclamation');
    return;
  }

  // Deduct bet
  state.coins -= bet;
  saveState();
  updateWalletUI();

  crashState.currentBet = bet;
  crashState.status = 'FLYING';
  crashState.multiplier = 1.00;
  crashState.hasCashedOut = false;
  crashState.flightPath = [];

  // Determine random crash point (house edge weighted)
  const rand = Math.random();
  if (rand < 0.08) {
    crashState.crashPoint = 1.00; // instant crash
  } else {
    crashState.crashPoint = parseFloat((1.01 + (0.95 / (1 - Math.random() * 0.95) - 0.95)).toFixed(2));
    if (crashState.crashPoint > 50) crashState.crashPoint = 50.0;
  }

  btnLaunch.classList.add('hidden');
  btnCashout.classList.remove('hidden');
  crashStatusText.className = 'status-flying';
  crashStatusText.textContent = 'ROCKET IN FLIGHT';
});

btnCashout.addEventListener('click', () => {
  if (crashState.status !== 'FLYING' || crashState.hasCashedOut) return;

  crashState.hasCashedOut = true;
  const winnings = Math.floor(crashState.currentBet * crashState.multiplier);
  state.coins += winnings;
  saveState();
  updateWalletUI();

  showToast(`Cashed out at ${crashState.multiplier.toFixed(2)}x! Won +${winnings} Coins!`, 'fa-rocket');
  btnCashout.classList.add('hidden');
  btnLaunch.classList.remove('hidden');
  btnLaunch.disabled = true;
  document.getElementById('launch-btn-text').textContent = 'ROUND WON!';
});

function updateCrash() {
  if (crashState.status === 'FLYING') {
    // Increment multiplier exponentially
    crashState.multiplier += 0.02 + (crashState.multiplier * 0.03);

    const autoCashout = parseFloat(autoCashoutInput.value);
    if (!crashState.hasCashedOut && autoCashout && crashState.multiplier >= autoCashout) {
      btnCashout.click();
    }

    // Update cashout preview button text
    cashoutPreview.textContent = `+${Math.floor(crashState.currentBet * crashState.multiplier)}`;

    // Check crash
    if (crashState.multiplier >= crashState.crashPoint) {
      crashState.status = 'CRASHED';
      crashState.multiplier = crashState.crashPoint;
      crashStatusText.className = 'status-crashed';
      crashStatusText.textContent = 'CRASHED!';

      if (!crashState.hasCashedOut) {
        showToast(`Rocket crashed at ${crashState.crashPoint.toFixed(2)}x! Bet lost.`, 'fa-triangle-exclamation');
      }

      btnCashout.classList.add('hidden');
      btnLaunch.classList.remove('hidden');
      
      setTimeout(() => {
        startWaitingCountdown();
      }, 3000);
    }
  }
}

function renderCrash() {
  if (!crashCtx) return;
  const w = crashCanvas.width;
  const h = crashCanvas.height;

  crashCtx.clearRect(0, 0, w, h);

  // Draw grid lines
  crashCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  crashCtx.lineWidth = 1;
  for (let i = 0; i < w; i += 40) {
    crashCtx.beginPath();
    crashCtx.moveTo(i, 0);
    crashCtx.lineTo(i, h);
    crashCtx.stroke();
  }
  for (let j = 0; j < h; j += 40) {
    crashCtx.beginPath();
    crashCtx.moveTo(0, j);
    crashCtx.lineTo(w, j);
    crashCtx.stroke();
  }

  multiplierValueEl.textContent = crashState.multiplier.toFixed(2) + 'x';

  if (crashState.status === 'FLYING' || crashState.status === 'CRASHED') {
    // Calculate rocket position on canvas
    const progressX = Math.min(w - 60, 50 + (crashState.multiplier * 15));
    const progressY = Math.max(50, h - 50 - (crashState.multiplier * 25));

    crashState.flightPath.push({ x: progressX, y: progressY });
    if (crashState.flightPath.length > 100) crashState.flightPath.shift();

    // Draw flight curve
    if (crashState.flightPath.length > 1) {
      crashCtx.beginPath();
      crashCtx.moveTo(40, h - 30);
      crashState.flightPath.forEach(pt => {
        crashCtx.lineTo(pt.x, pt.y);
      });
      crashCtx.strokeStyle = crashState.status === 'CRASHED' ? '#ef4444' : '#00f3ff';
      crashCtx.lineWidth = 3;
      crashCtx.stroke();
      
      crashCtx.lineTo(progressX, h - 30);
      crashCtx.lineTo(40, h - 30);
      crashCtx.fillStyle = crashState.status === 'CRASHED' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0, 243, 255, 0.1)';
      crashCtx.fill();
    }

    // Draw Rocket icon / crash icon
    crashCtx.font = '26px sans-serif';
    if (crashState.status !== 'CRASHED') {
      crashCtx.fillText('🚀', progressX - 14, progressY + 10);
    } else {
      crashCtx.fillText('💥', progressX - 14, progressY + 10);
    }
  }
}


// ==========================================
// WITHDRAWAL / NAIRA SWAP
// ==========================================
const withdrawForm = document.getElementById('withdraw-form');
const historyList = document.getElementById('history-list');

function renderHistory() {
  if (state.history.length === 0) {
    historyList.innerHTML = `<div class="empty-history">No payout requests yet. Win at Candy Crush, AeroCrash or Magic Tiles and withdraw!</div>`;
    return;
  }
  
  historyList.innerHTML = state.history.map(item => `
    <div class="history-item">
      <div>
        <strong>₦${item.naira.toLocaleString()}</strong> (${item.coins} coins)<br>
        <small>${item.bank} - ${item.accNo}</small>
      </div>
      <div>
        <span class="status-success"><i class="fa-solid fa-circle-check"></i> Paid</span>
      </div>
    </div>
  `).join('');
}

withdrawForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const coinsToRedeem = parseInt(document.getElementById('withdraw-coins').value);
  const bankName = document.getElementById('bank-name').value;
  const accNo = document.getElementById('account-number').value;
  const accName = document.getElementById('account-name').value;

  if (isNaN(coinsToRedeem) || coinsToRedeem < 100) {
    showToast('Minimum redemption is 100 coins (₦1,000).', 'fa-triangle-exclamation');
    return;
  }
  if (coinsToRedeem > state.coins) {
    showToast('You do not have enough coins for this withdrawal.', 'fa-triangle-exclamation');
    return;
  }

  state.coins -= coinsToRedeem;
  const nairaAmount = coinsToRedeem * 10;
  
  state.history.unshift({
    coins: coinsToRedeem,
    naira: nairaAmount,
    bank: bankName,
    accNo: accNo,
    time: new Date().toLocaleTimeString()
  });

  saveState();
  updateWalletUI();
  renderHistory();

  showToast(`Successfully sent ₦${nairaAmount.toLocaleString()} to ${bankName} (${accNo})!`, 'fa-circle-check');
  withdrawForm.reset();
});


// ==========================================
// MAIN APP INITIALIZATION
// ==========================================
function init() {
  loadState();
  updateWalletUI();
  renderHistory();
  
  tilesBestEl.textContent = state.bestScore;
  resizeTilesCanvas();
  resizeCrashCanvas();

  // Initialize Candy Crush board preview
  initCandyBoard();

  // Start initial crash waiting countdown
  startWaitingCountdown();

  // Unified requestAnimationFrame loop for games
  function mainLoop() {
    // Magic Tiles
    updateTiles();
    renderTiles();

    // AeroCrash
    updateCrash();
    renderCrash();

    requestAnimationFrame(mainLoop);
  }
  requestAnimationFrame(mainLoop);
}

window.addEventListener('load', init);
