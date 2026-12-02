import {
  GLASSWARE_CATALOG,
  PRO_DAILY_STAR_CAP,
  ROUND_DURATION_SECONDS,
  areAllBinsComplete,
  checkBinDrop,
  createProgressState,
  createRoundBins,
  formatTimer,
  getLevelConfig,
  getTodayDateKey,
  makeBinFromPair,
  pickNextBeltItem,
  recordLevelWin
} from './wanted-core.js?v=8';
import { createAudioManager } from './wanted-audio.js?v=2';

const $ = (sel) => document.querySelector(sel);
const audio = createAudioManager();
const ASSET_VER = 'v=7';
const assetUrl = (src) => (src ? `${src}${src.includes('?') ? '&' : '?'}${ASSET_VER}` : src);
const PROGRESS_STORAGE_KEY = 'wanted-classic-progress-v1';
const DEMO_SEEN_STORAGE_KEY = 'wanted-demo-seen-v1';

const DEMO_SLIDES = [
  '../wanted-assets/page-2/demo-2-2.gif',
  '../wanted-assets/page-2/demo-2-1.gif'
];

const UI_ASSETS = [
  '../wanted-assets/page-1/page-1-bg.webp',
  ...DEMO_SLIDES,
  '../wanted-assets/next-button.webp',
  '../wanted-assets/home-button.webp',
  '../wanted-assets/play-again-button.webp',
  '../wanted-assets/retry-button.webp',
  '../wanted-assets/star.webp',
  '../wanted-assets/Sad.gif',
  '../wanted-assets/Happy.gif',
  '../wanted-assets/page-3/page-3-bg.webp',
  '../wanted-assets/page-3/basic-panel.webp',
  '../wanted-assets/page-3/advanced-panel.webp',
  '../wanted-assets/page-3/pro-panel.webp',
  '../wanted-assets/page-3/lock.webp',
  '../wanted-assets/page-3/lock-unlocked.webp',
  '../wanted-assets/page-3/completed-badge.webp',
  '../wanted-assets/page-3/play-button.webp',
  '../wanted-assets/page-3/demo-button.webp',
  '../wanted-assets/main-game-page/main-game-screen-bg.webp',
  '../wanted-assets/main-game-page/sun-rays.webp',
  '../wanted-assets/main-game-page/window-frame.webp',
  '../wanted-assets/main-game-page/timer-panel.webp',
  '../wanted-assets/main-game-page/conveyer-belt.webp',
  '../wanted-assets/main-game-page/conveyer-belt-frame.webp',
  '../wanted-assets/main-game-page/sorting-bin.webp',
  '../wanted-assets/page-5/no-lid-pop-up-basic.webp',
  '../wanted-assets/page-5/wrong-match-pop-up-basic.webp',
  '../wanted-assets/page-6/page-6-bg.webp',
  '../wanted-assets/page-7/page-7-bg.webp',
  '../wanted-assets/page-8/page-8-bg.webp',
  '../wanted-assets/page-8/play-advanced-button.webp',
  '../wanted-assets/page-9/no-lid-advanced.webp',
  '../wanted-assets/page-9/wrong-match-advanced.webp',
  '../wanted-assets/page-10/page-10-bg.webp',
  '../wanted-assets/page-11/page-11-bg.webp',
  '../wanted-assets/page-12/page-12-bg.webp',
  '../wanted-assets/page-12/play-pro-button.webp',
  '../wanted-assets/page-13/no-lid-level-failed.webp',
  '../wanted-assets/page-13/wrong-match-level-failed.webp',
  '../wanted-assets/page-14/page-14-bg.webp',
  '../wanted-assets/page-15/page-15-bg.webp',
  '../wanted-assets/page-16/page-16-bg.webp',
  '../wanted-assets/page-16/keep-practising-button.webp'
];

const BIN_ICONS = {
  beaker: `<svg class="wanted-bin-icon" viewBox="0 0 36 44" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h26l-2 31a4 4 0 0 1-4 3H11a4 4 0 0 1-4-3L5 7Z"/><path d="M3 7h4"/><line x1="18" y1="16" x2="24" y2="16"/><line x1="18" y1="23" x2="23" y2="23"/><line x1="18" y1="30" x2="24" y2="30"/></svg>`,
  'test-tube': `<svg class="wanted-bin-icon" viewBox="0 0 32 44" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6h12"/><path d="M12 6v27a4 4 0 0 0 8 0V6"/><line x1="13" y1="18" x2="19" y2="18"/></svg>`,
  flask: `<svg class="wanted-bin-icon" viewBox="0 0 36 44" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5h8"/><path d="M15 5v14l-8 13a6 6 0 0 0 5 9h12a6 6 0 0 0 5-9l-8-13V5"/><line x1="15" y1="13" x2="21" y2="13"/></svg>`
};

// Keep decoded images in memory so mobile browsers never evict them
const preloadedCache = [];

const ALL_SCREEN_IDS = [
  'screen-1',
  'screen-demo',
  'screen-hub',
  'screen-2',
  'screen-timeout',
  'screen-star',
  'screen-unlocked',
  'screen-pro-win',
  'screen-pro-cap'
];

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    return createProgressState(raw ? JSON.parse(raw) : null, getTodayDateKey());
  } catch (_) {
    return createProgressState(null, getTodayDateKey());
  }
}

function saveProgress(prog) {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(prog));
  } catch (_) {}
}

function hasSeenDemo() {
  try {
    return localStorage.getItem(DEMO_SEEN_STORAGE_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function markDemoSeen() {
  try {
    localStorage.setItem(DEMO_SEEN_STORAGE_KEY, '1');
  } catch (_) {}
}

let progress = loadProgress();
let selectedLevelId = progress.proUnlocked ? 'pro' : progress.advancedUnlocked ? 'advanced' : 'basic';
let justUnlockedLevelId = null;
let demoSlideIndex = 0;
let activeLevel = getLevelConfig(selectedLevelId);
let currentScreenId = 'screen-1';
let bins = [];
let pendingPairs = [];
let completedTraysCount = 0;
let totalSortedCount = 0;
let timeRemaining = ROUND_DURATION_SECONDS;
let roundRunning = false;
let rafId = null;
let lastFrameTime = 0;
const binTransitionTimers = new Set();

// Horizontal belt physics (% of stage width per second — belt surface & glassware stay 100% locked!)
const SPAWN_GAP_PCT = 43.0;
let beltScrollPx = 0;
let nextPieceUid = 1;
let beltPieces = []; // { uid, item, xPct, el }
let feedbackTimer = null;
let mistakeHideTimer = null;
let penaltyPaused = false;
let penaltyResumeTimer = null;

// Active drag state
let isDragging = false;
let activePointerId = null;
let draggedPiece = null;
let dragGhost = null;
let touchOffsetY = 0;
let lastDragX = 0;
let lastDragY = 0;

function exitToGallery() {
  stopRound();
  const from = new URLSearchParams(location.search).get('from');
  const hash = from === 'games' ? '#games' : '#rc-games';
  location.href = `../../index.html${hash}`;
}

function updateMuteIcon() {
  const muted = audio.isMuted();
  const svg = $('#wanted-mute-icon');
  if (!svg) return;
  svg.innerHTML = muted
    ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>'
    : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>';
}

function showScreen(screenId) {
  currentScreenId = screenId;
  for (const id of ALL_SCREEN_IDS) {
    const el = $(`#${id}`);
    if (el) el.classList.toggle('active', id === screenId);
  }
  audio.setTrack(screenId === 'screen-2' ? 'game' : 'menu');
}

function renderDemoSlide(index) {
  demoSlideIndex = Math.max(0, Math.min(DEMO_SLIDES.length - 1, index));
  const img = $('#demo-slide-img');
  if (img) {
    img.src = assetUrl(DEMO_SLIDES[demoSlideIndex]);
    img.alt = `How to Play Demo Slide ${demoSlideIndex + 1} of ${DEMO_SLIDES.length}`;
  }
  document.querySelectorAll('.wanted-demo-dot').forEach((dot, idx) => {
    dot.classList.toggle('is-active', idx === demoSlideIndex);
  });
}

function openDemoScreen() {
  stopRound();
  renderDemoSlide(0);
  showScreen('screen-demo');
}

function isLevelUnlocked(levelId) {
  if (levelId === 'basic') return true;
  if (levelId === 'advanced') return Boolean(progress.advancedUnlocked);
  if (levelId === 'pro') return Boolean(progress.proUnlocked);
  return false;
}

function renderLevelHub() {
  // Refresh daily reset check in case midnight passed
  progress = createProgressState(progress, getTodayDateKey());
  saveProgress(progress);

  if (!isLevelUnlocked(selectedLevelId)) {
    selectedLevelId = progress.proUnlocked ? 'pro' : progress.advancedUnlocked ? 'advanced' : 'basic';
  }

  const cards = [
    { id: 'basic', el: $('#hub-card-basic'), unlocked: true, completed: progress.basicStars >= 3 },
    { id: 'advanced', el: $('#hub-card-advanced'), unlocked: progress.advancedUnlocked, completed: progress.advancedStars >= 3 },
    { id: 'pro', el: $('#hub-card-pro'), unlocked: progress.proUnlocked, completed: progress.proDailyStars >= PRO_DAILY_STAR_CAP }
  ];

  cards.forEach(({ id, el, unlocked, completed }) => {
    if (!el) return;
    const isJustUnlocked = justUnlockedLevelId === id && unlocked;
    el.classList.toggle('is-locked', !unlocked);
    el.classList.toggle('is-unlocked', unlocked);
    el.classList.toggle('is-selected', selectedLevelId === id);
    el.classList.remove('is-just-unlocked');
    const lockImg = el.querySelector('.wanted-level-lock');
    if (lockImg) {
      lockImg.classList.remove('is-unlocking');
      if (isJustUnlocked) {
        lockImg.src = assetUrl('../wanted-assets/page-3/lock-unlocked.webp');
        lockImg.hidden = false;
        void el.offsetWidth;
        el.classList.add('is-just-unlocked');
        lockImg.classList.add('is-unlocking');
        setTimeout(() => {
          lockImg.hidden = true;
          lockImg.classList.remove('is-unlocking');
          lockImg.src = assetUrl('../wanted-assets/page-3/lock.webp');
          el.classList.remove('is-just-unlocked');
        }, 1150);
      } else {
        lockImg.src = assetUrl('../wanted-assets/page-3/lock.webp');
        lockImg.hidden = unlocked;
      }
    }
    const doneImg = el.querySelector('.wanted-level-completed');
    if (doneImg) doneImg.hidden = !completed;
  });
  justUnlockedLevelId = null;
}

function openLevelHub(preferredLevel) {
  stopRound();
  if (preferredLevel && isLevelUnlocked(preferredLevel)) {
    selectedLevelId = preferredLevel;
  }
  renderLevelHub();
  showScreen('screen-hub');
}

function hideMistakeOverlay() {
  if (mistakeHideTimer) {
    clearTimeout(mistakeHideTimer);
    mistakeHideTimer = null;
  }
  const ov = $('#wanted-mistake-overlay');
  if (ov) ov.hidden = true;
}

function showMistakePopup(dropResult) {
  const ov = $('#wanted-mistake-overlay');
  const img = $('#wanted-mistake-img');
  const copy = $('#wanted-mistake-copy');
  const proActions = $('#wanted-pro-fail-actions');
  const sadGif = $('#pro-fail-sad-gif');
  if (!ov || !img || !copy) return;

  if (mistakeHideTimer) {
    clearTimeout(mistakeHideTimer);
    mistakeHideTimer = null;
  }

  const isNoLid = dropResult.errorKind === 'no-lid';
  const lvl = activeLevel.id;

  if (lvl === 'pro') {
    img.src = assetUrl(
      isNoLid
        ? '../wanted-assets/page-13/no-lid-level-failed.webp'
        : '../wanted-assets/page-13/wrong-match-level-failed.webp'
    );
    copy.innerHTML = '';
    copy.hidden = true;
    if (sadGif) sadGif.hidden = false;
    if (proActions) proActions.hidden = false;
    ov.hidden = false;
    return;
  }

  if (sadGif) sadGif.hidden = true;

  if (lvl === 'advanced') {
    img.src = assetUrl(
      isNoLid
        ? '../wanted-assets/page-9/no-lid-advanced.webp'
        : '../wanted-assets/page-9/wrong-match-advanced.webp'
    );
  } else {
    img.src = assetUrl(
      isNoLid
        ? '../wanted-assets/page-5/no-lid-pop-up-basic.webp'
        : '../wanted-assets/page-5/wrong-match-pop-up-basic.webp'
    );
  }

  if (isNoLid) {
    copy.innerHTML = `<span class="mistake-red">No lid!</span><br>Uncapped glassware cannot be packed.`;
  } else if (dropResult.itemName && dropResult.expectedName) {
    const mid = dropResult.isDecoy ? 'is a decoy, not' : 'does not match';
    copy.innerHTML = `<span class="mistake-red">"${dropResult.itemName}"</span><br>${mid}<br>"${dropResult.expectedName}"`;
  } else {
    copy.textContent = dropResult.reason || 'Wrong crate!';
  }
  copy.hidden = false;
  if (proActions) proActions.hidden = true;
  ov.hidden = false;

  mistakeHideTimer = setTimeout(() => {
    ov.hidden = true;
    mistakeHideTimer = null;
  }, 1500);
}

function showFeedback(text, kind = 'error') {
  const banner = $('#wanted-feedback');
  if (!banner) return;
  if (feedbackTimer) {
    clearTimeout(feedbackTimer);
    feedbackTimer = null;
  }
  banner.textContent = kind === 'error' ? `⚠️ ${text}` : text;
  banner.className = `wanted-feedback-banner ${kind}`;
  void banner.offsetWidth;
  banner.classList.add('show');
  feedbackTimer = setTimeout(() => {
    banner.classList.remove('show');
    feedbackTimer = null;
  }, 1900);
}

function animateTimerPenalty(binEl, seconds) {
  const stage = $('#wanted-stage');
  const layer = $('#wanted-fx-layer');
  const timerWrap = $('#wanted-timer-wrap');
  if (!stage || !layer || !timerWrap) {
    timeRemaining = Math.max(0, timeRemaining - seconds);
    updateTimerDisplay();
    if (timeRemaining <= 0 && roundRunning) finishRound(false);
    return;
  }

  const sRect = stage.getBoundingClientRect();
  const bRect = binEl ? binEl.getBoundingClientRect() : sRect;
  const tRect = timerWrap.getBoundingClientRect();

  const startX = bRect.left + bRect.width / 2;
  const startY = bRect.top + bRect.height * 0.45;
  const endX = tRect.left + tRect.width / 2;
  const endY = tRect.top + tRect.height / 2;

  const badge = document.createElement('div');
  badge.className = 'wanted-penalty-fly';
  badge.textContent = `-${seconds}s`;
  badge.style.left = `${(((startX - sRect.left) / sRect.width) * 100).toFixed(2)}%`;
  badge.style.top = `${(((startY - sRect.top) / sRect.height) * 100).toFixed(2)}%`;
  badge.style.setProperty('--fly-dx', `${(endX - startX).toFixed(1)}px`);
  badge.style.setProperty('--fly-dy', `${(endY - startY).toFixed(1)}px`);
  layer.appendChild(badge);
  setTimeout(() => badge.remove(), 760);

  // Pause conveyor belt, timer, and new drags while error alert & -5s penalty play
  penaltyPaused = true;
  if (penaltyResumeTimer) {
    clearTimeout(penaltyResumeTimer);
    penaltyResumeTimer = null;
  }

  // Deduct timer and flash red right as the big -5s lands in the timer panel
  setTimeout(() => {
    if (!roundRunning) return;
    timeRemaining = Math.max(0, timeRemaining - seconds);
    updateTimerDisplay();
    timerWrap.classList.remove('penalty-hit');
    void timerWrap.offsetWidth;
    timerWrap.classList.add('penalty-hit');
    setTimeout(() => timerWrap.classList.remove('penalty-hit'), 680);
    if (timeRemaining <= 0) {
      finishRound(false);
    }
  }, 560);

  // Resume conveyor belt & timer once penalty animation finishes
  penaltyResumeTimer = setTimeout(() => {
    penaltyResumeTimer = null;
    penaltyPaused = false;
    lastFrameTime = performance.now();
  }, 1500);
}

function fitTextInsideBox(textEl, containerEl, maxU, minU) {
  if (!textEl || !containerEl) return;
  const cs = getComputedStyle(containerEl);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const availW = containerEl.clientWidth - padX;
  const availH = containerEl.clientHeight - padY;
  if (availW <= 8 || availH <= 8) return;

  let lo = minU;
  let hi = maxU;
  let best = minU;
  for (let iter = 0; iter < 10; iter++) {
    const mid = (lo + hi) / 2;
    textEl.style.fontSize = `calc(var(--u) * ${mid.toFixed(3)})`;
    const fits = textEl.scrollWidth <= availW + 1 && textEl.scrollHeight <= availH + 1;
    if (fits) {
      best = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  textEl.style.fontSize = `calc(var(--u) * ${best.toFixed(3)})`;
}

function renderBins() {
  bins.forEach((bin, idx) => {
    const el = $(`#bin-${idx}`);
    if (!el) return;
    const plate = el.querySelector('.wanted-bin-plate');
    const counter = el.querySelector('.wanted-bin-counter');
    if (plate) {
      plate.innerHTML = `<div class="wanted-bin-meta"><span class="wanted-bin-juice">${bin.juiceName}</span></div>`;
      const juiceEl = plate.querySelector('.wanted-bin-juice');
      fitTextInsideBox(juiceEl, plate, 3.85, 1.15);
    }
    const isComplete = bin.count >= bin.target;
    el.classList.toggle('complete', isComplete && !bin.retired);
    el.classList.toggle('retired', Boolean(bin.retired));
    if (counter) {
      counter.textContent = isComplete ? `✓ ${bin.count}/${bin.target}` : `${bin.count}/${bin.target}`;
    }
  });
}

function updateTimerDisplay() {
  const wrap = $('#wanted-timer-wrap');
  const txt = $('#wanted-timer-text');
  const light = $('#wanted-indoor-light');
  if (txt) txt.textContent = formatTimer(timeRemaining);
  if (wrap) wrap.classList.toggle('urgent', timeRemaining <= 10);

  if (light) {
    if (timeRemaining <= 0) {
      light.classList.remove('lamp-dying');
      light.classList.add('lamp-off');
      light.style.setProperty('--lamp-power', '0');
    } else if (timeRemaining <= 10) {
      const power = Math.max(0.12, timeRemaining / 10);
      light.classList.remove('lamp-off');
      light.classList.add('lamp-dying');
      light.style.setProperty('--lamp-power', power.toFixed(3));
    } else {
      light.classList.remove('lamp-dying', 'lamp-off');
      light.style.setProperty('--lamp-power', '1');
    }
  }
}

function spawnBinConfetti(binEl, isBig = false) {
  const stage = $('#wanted-stage');
  const layer = $('#wanted-fx-layer');
  if (!stage || !layer || !binEl) return;
  const sRect = stage.getBoundingClientRect();
  const bRect = binEl.getBoundingClientRect();
  const cx = ((bRect.left + bRect.width / 2 - sRect.left) / sRect.width) * 100;
  const cy = ((bRect.top + bRect.height * 0.22 - sRect.top) / sRect.height) * 100;

  const colors = ['#ffe24a', '#ff9d2e', '#6dff92', '#ffffff', '#ffd166'];
  const count = isBig ? 22 : 12;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    const isStar = i % 3 === 0;
    p.className = isStar ? 'wanted-particle star' : 'wanted-particle';
    if (isStar) p.textContent = '⭐';
    else p.style.background = colors[i % colors.length];

    const angle = (-145 + (i / Math.max(1, count - 1)) * 110 + (Math.random() - 0.5) * 14) * (Math.PI / 180);
    const dist = (isBig ? 85 : 58) + Math.random() * 64;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    p.style.left = `${cx}%`;
    p.style.top = `${cy}%`;
    p.style.setProperty('--px', `${dx.toFixed(1)}px`);
    p.style.setProperty('--py', `${dy.toFixed(1)}px`);
    p.style.setProperty('--px2', `${(dx * 1.35).toFixed(1)}px`);
    p.style.setProperty('--py2', `${(dy + 42).toFixed(1)}px`);
    p.style.setProperty('--prot', `${(Math.random() > 0.5 ? 1 : -1) * (140 + Math.random() * 200)}deg`);
    layer.appendChild(p);
    setTimeout(() => p.remove(), 860);
  }

  const badge = document.createElement('div');
  badge.className = 'wanted-float-badge';
  badge.textContent = isBig ? 'CRATE FULL!' : '+1';
  badge.style.left = `${cx}%`;
  badge.style.top = `${cy}%`;
  layer.appendChild(badge);
  setTimeout(() => badge.remove(), 820);
}

function animateDropIntoBin(binEl, imgSrc) {
  const slot = binEl.querySelector('.wanted-bin-slot');
  if (slot) {
    const img = document.createElement('img');
    img.className = 'wanted-dropped-glass';
    img.src = imgSrc;
    img.alt = '';
    slot.appendChild(img);
    setTimeout(() => img.remove(), 480);
  }
  binEl.classList.remove('accepting', 'rejecting');
  void binEl.offsetWidth;
  binEl.classList.add('accepting');
  setTimeout(() => binEl.classList.remove('accepting'), 500);
}

function clearBeltPieces() {
  const container = $('#wanted-belt-items');
  if (container) container.innerHTML = '';
  beltPieces = [];
}

function spawnBeltPiece(initialXPct = -14) {
  const container = $('#wanted-belt-items');
  if (!container) return;
  const item = pickNextBeltItem(bins);
  const uid = nextPieceUid++;

  const el = document.createElement('div');
  el.className = `wanted-glass-piece type-${item.type}`;
  el.dataset.uid = String(uid);
  el.style.left = `${initialXPct.toFixed(3)}%`;

  const img = document.createElement('img');
  img.src = assetUrl(item.src);
  img.alt = item.juiceName || item.typeLabel;
  img.draggable = false;

  el.appendChild(img);
  let tagEl = null;
  let textEl = null;
  if (item.juiceName) {
    tagEl = document.createElement('span');
    tagEl.className = 'wanted-juice-tag';
    textEl = document.createElement('span');
    textEl.className = 'wanted-juice-text';
    textEl.textContent = item.juiceName;
    tagEl.appendChild(textEl);
    el.appendChild(tagEl);
  }
  container.appendChild(el);
  if (tagEl && textEl) {
    const maxU = item.type === 'flask' ? 3.85 : 4.25;
    const refit = () => fitTextInsideBox(textEl, tagEl, maxU, 1.15);
    refit();
    requestAnimationFrame(refit);
    if (!img.complete) img.addEventListener('load', refit, { once: true });
  }

  const piece = { uid, item, xPct: initialXPct, el };
  beltPieces.push(piece);
  el.addEventListener('pointerdown', (e) => startPieceDrag(e, piece));
}

function removeBeltPiece(piece) {
  if (!piece) return;
  piece.el.remove();
  beltPieces = beltPieces.filter((p) => p.uid !== piece.uid);
}

function cancelActiveDrag() {
  activePointerId = null;
  isDragging = false;
  clearBinHovers();
  if (dragGhost) {
    dragGhost.remove();
    dragGhost = null;
  }
  if (draggedPiece && draggedPiece.el) {
    draggedPiece.el.classList.remove('dragging-source');
  }
  draggedPiece = null;
}

function clearBinTransitionTimers() {
  binTransitionTimers.forEach((t) => clearTimeout(t));
  binTransitionTimers.clear();
}

function scheduleBinTimer(fn, ms) {
  const id = setTimeout(() => {
    binTransitionTimers.delete(id);
    fn();
  }, ms);
  binTransitionTimers.add(id);
  return id;
}

function stopRound() {
  roundRunning = false;
  penaltyPaused = false;
  clearBinTransitionTimers();
  hideMistakeOverlay();
  if (penaltyResumeTimer) {
    clearTimeout(penaltyResumeTimer);
    penaltyResumeTimer = null;
  }
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  cancelActiveDrag();
}

function finishRound(won) {
  stopRound();
  const lvl = activeLevel.id;

  if (!won) {
    audio.setTrack('menu');
    audio.playSfx('timeout');
    const bg = $('#timeout-bg-img');
    const traysEl = $('#timeout-trays-text');
    if (bg) {
      bg.src = assetUrl(
        lvl === 'pro'
          ? '../wanted-assets/page-14/page-14-bg.webp'
          : lvl === 'advanced'
            ? '../wanted-assets/page-10/page-10-bg.webp'
            : '../wanted-assets/page-6/page-6-bg.webp'
      );
    }
    if (traysEl) {
      traysEl.textContent = `${completedTraysCount} of ${activeLevel.cratesPerRound} trays cleared`;
    }
    showScreen('screen-timeout');
    return;
  }

  audio.setTrack('menu');
  audio.playSfx('win');
  const winRes = recordLevelWin(progress, lvl, getTodayDateKey());
  saveProgress(progress);

  if (winRes.outcomeScreen === 'basic-star' || winRes.outcomeScreen === 'advanced-star') {
    const bg = $('#star-bg-img');
    if (bg) {
      bg.src = assetUrl(
        lvl === 'advanced'
          ? '../wanted-assets/page-11/page-11-bg.webp'
          : '../wanted-assets/page-7/page-7-bg.webp'
      );
    }
    for (let i = 0; i < 3; i++) {
      const slot = $(`#star-slot-${i}`);
      if (slot) {
        slot.hidden = i >= winRes.stars;
        slot.classList.toggle('is-pop', i === winRes.stars - 1);
      }
    }
    showScreen('screen-star');
    return;
  }

  if (winRes.outcomeScreen === 'basic-unlocked' || winRes.outcomeScreen === 'advanced-unlocked') {
    const bg = $('#unlocked-bg-img');
    const nextImg = $('#unlocked-next-img');
    const isAdv = winRes.outcomeScreen === 'basic-unlocked';
    if (bg) {
      bg.src = assetUrl(isAdv ? '../wanted-assets/page-8/page-8-bg.webp' : '../wanted-assets/page-12/page-12-bg.webp');
    }
    if (nextImg) {
      nextImg.src = assetUrl(isAdv ? '../wanted-assets/page-8/play-advanced-button.webp' : '../wanted-assets/page-12/play-pro-button.webp');
      nextImg.alt = isAdv ? 'Play Advanced' : 'Play Pro';
    }
    selectedLevelId = isAdv ? 'advanced' : 'pro';
    justUnlockedLevelId = selectedLevelId;
    showScreen('screen-unlocked');
    return;
  }

  if (winRes.outcomeScreen === 'pro-daily-cap') {
    showScreen('screen-pro-cap');
    return;
  }

  // Page 15: Pro Perfect Round (1..9 / 10)
  const pill = $('#pro-win-count-pill');
  if (pill) pill.textContent = `${winRes.proDailyStars}/${PRO_DAILY_STAR_CAP}`;
  showScreen('screen-pro-win');
}

function startRound(levelId = selectedLevelId) {
  stopRound();
  selectedLevelId = isLevelUnlocked(levelId) ? levelId : 'basic';
  activeLevel = getLevelConfig(selectedLevelId);
  const setup = createRoundBins(Math.random, activeLevel.cratesPerRound);
  bins = setup.bins;
  pendingPairs = setup.pendingPairs;
  completedTraysCount = 0;
  totalSortedCount = 0;
  timeRemaining = activeLevel.durationSeconds;
  beltScrollPx = 0;
  roundRunning = true;

  document.querySelectorAll('.wanted-bin').forEach((el) => {
    el.classList.remove('leaving', 'entering', 'retired', 'complete', 'accepting', 'rejecting', 'hover');
  });

  $('#wanted-fx-layer').innerHTML = '';
  clearBeltPieces();
  showScreen('screen-2');
  renderBins();
  updateTimerDisplay();

  // Seed 2 initial items spaced cleanly across the belt so the larger glassware never overlap
  spawnBeltPiece(18);
  spawnBeltPiece(62);

  lastFrameTime = performance.now();
  rafId = requestAnimationFrame(tickRound);
}

function tickRound(now) {
  if (!roundRunning || currentScreenId !== 'screen-2') return;
  if (penaltyPaused) {
    lastFrameTime = now;
    rafId = requestAnimationFrame(tickRound);
    return;
  }
  const dtMs = Math.min(80, now - lastFrameTime);
  const dtSec = dtMs / 1000;
  lastFrameTime = now;

  // Countdown timer
  timeRemaining = Math.max(0, timeRemaining - dtSec);
  updateTimerDisplay();
  if (timeRemaining <= 0) {
    finishRound(false);
    return;
  }

  // Advance belt slats & glassware by the EXACT same horizontal distance (zero slip!)
  const stage = $('#wanted-stage');
  const beltSurface = $('#wanted-belt-surface');
  const dxPct = activeLevel.beltSpeedPct * dtSec;
  if (stage && beltSurface) {
    const stageWidth = stage.getBoundingClientRect().width || 540;
    beltScrollPx += (dxPct / 100) * stageWidth;
    beltSurface.style.backgroundPosition = `${beltScrollPx.toFixed(2)}px 0px`;
  }

  // Move pieces rightwards and clean up pieces that exit the right edge
  for (let i = beltPieces.length - 1; i >= 0; i--) {
    const p = beltPieces[i];
    p.xPct += dxPct;
    p.el.style.left = `${p.xPct.toFixed(3)}%`;
    if (p.xPct > 118) {
      if (draggedPiece && draggedPiece.uid === p.uid) {
        cancelActiveDrag();
      }
      removeBeltPiece(p);
    }
  }

  // Spawn next glassware once the leftmost piece has moved past SPAWN_GAP_PCT
  const leftmostX = beltPieces.reduce((min, p) => Math.min(min, p.xPct), Infinity);
  if (leftmostX >= SPAWN_GAP_PCT - 14) {
    spawnBeltPiece(-14);
  }

  rafId = requestAnimationFrame(tickRound);
}

// Drag & Drop (iPhone / iOS Safari + Android + Desktop safe)
function clearBinHovers() {
  document.querySelectorAll('.wanted-bin').forEach((b) => b.classList.remove('hover'));
}

function findHoveredBin(x, y) {
  const binEls = Array.from(document.querySelectorAll('.wanted-bin'));
  for (const el of binEls) {
    if (el.classList.contains('leaving') || el.classList.contains('retired')) continue;
    const r = el.getBoundingClientRect();
    if (x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 26 && y <= r.bottom + 14) {
      return el;
    }
  }
  return null;
}

function updateDragGhostScale(clientY) {
  if (!dragGhost) return;
  const stage = $('#wanted-stage');
  const sRect = stage ? stage.getBoundingClientRect() : null;
  if (!sRect || !sRect.height) return;
  const yPct = (clientY - sRect.top) / sRect.height;
  // Smoothly shrink from 1.0 at the conveyor belt (~0.78) down to 0.54 at the top trays (~0.24)
  const t = Math.max(0, Math.min(1, (0.78 - yPct) / (0.78 - 0.24)));
  const scale = 1.0 - t * 0.46;
  dragGhost.style.setProperty('--drag-scale', scale.toFixed(3));
}

function startPieceDrag(e, piece) {
  if (!roundRunning || penaltyPaused || currentScreenId !== 'screen-2') return;
  if (activePointerId !== null) return;
  e.preventDefault();
  audio.unlock();

  activePointerId = e.pointerId;
  isDragging = true;
  draggedPiece = piece;
  touchOffsetY = e.pointerType === 'touch' ? -18 : 0;
  lastDragX = e.clientX;
  lastDragY = e.clientY + touchOffsetY;

  const rect = piece.el.getBoundingClientRect();
  dragGhost = piece.el.cloneNode(true);
  dragGhost.classList.remove('dragging-source');
  dragGhost.classList.add('wanted-drag-ghost');
  dragGhost.style.width = `${Math.max(rect.width, 64)}px`;
  dragGhost.style.left = `${lastDragX}px`;
  dragGhost.style.top = `${lastDragY}px`;
  updateDragGhostScale(lastDragY);
  document.body.appendChild(dragGhost);

  piece.el.classList.add('dragging-source');
}

function movePieceDrag(e) {
  if (activePointerId !== e.pointerId || !dragGhost) return;
  e.preventDefault();
  lastDragX = e.clientX;
  lastDragY = e.clientY + touchOffsetY;
  dragGhost.style.left = `${lastDragX}px`;
  dragGhost.style.top = `${lastDragY}px`;
  updateDragGhostScale(lastDragY);

  clearBinHovers();
  const hovered = findHoveredBin(lastDragX, lastDragY);
  if (hovered) hovered.classList.add('hover');
}

function finishPieceDrag(e) {
  if (activePointerId !== e.pointerId) return;
  const isCancel = e.type === 'pointercancel';
  const dropX = typeof e.clientX === 'number' && !Number.isNaN(e.clientX) ? e.clientX : lastDragX;
  const dropY = typeof e.clientY === 'number' && !Number.isNaN(e.clientY) ? e.clientY + touchOffsetY : lastDragY;

  const hoveredBinEl = isCancel ? null : findHoveredBin(dropX, dropY);
  const piece = draggedPiece;

  cancelActiveDrag();
  if (!hoveredBinEl || !piece || !roundRunning) return;

  const binIndex = Number(hoveredBinEl.dataset.binIndex);
  const bin = bins[binIndex];
  const result = checkBinDrop(piece.item, bin);

  if (result.correct) {
    bin.count += 1;
    totalSortedCount += 1;
    const justCompletedBin = bin.count >= bin.target;
    if (justCompletedBin) {
      bin.transitioning = true;
      completedTraysCount += 1;
    }
    removeBeltPiece(piece);
    renderBins();
    animateDropIntoBin(hoveredBinEl, assetUrl(piece.item.src));
    spawnBinConfetti(hoveredBinEl, justCompletedBin);
    audio.playSfx(justCompletedBin ? 'binFull' : 'correct');

    if (justCompletedBin) {
      const roundDone = areAllBinsComplete(bins, pendingPairs);
      // Celebrate briefly, then animate completed crate away and bring in next crate (or hide if none left)
      scheduleBinTimer(() => {
        if (!roundRunning) return;
        hoveredBinEl.classList.remove('accepting', 'entering');
        hoveredBinEl.classList.add('leaving');

        scheduleBinTimer(() => {
          if (!roundRunning) return;
          if (pendingPairs.length > 0) {
            const nextPair = pendingPairs.shift();
            bins[binIndex] = makeBinFromPair(nextPair, binIndex);
            hoveredBinEl.classList.remove('leaving', 'complete', 'retired');
            renderBins();
            void hoveredBinEl.offsetWidth;
            hoveredBinEl.classList.add('entering');
            scheduleBinTimer(() => hoveredBinEl.classList.remove('entering'), 460);
          } else {
            bin.retired = true;
            hoveredBinEl.classList.remove('leaving');
            renderBins();
            if (roundDone) {
              finishRound(true);
            }
          }
        }, 380);
      }, 420);
    }
  } else {
    audio.playSfx('wrong');
    hoveredBinEl.classList.remove('accepting', 'rejecting');
    void hoveredBinEl.offsetWidth;
    hoveredBinEl.classList.add('rejecting');
    setTimeout(() => hoveredBinEl.classList.remove('rejecting'), 420);

    if (activeLevel.instantFailOnMistake) {
      // Pro Level: 1 mistake immediately ends the run with Page 13 popup!
      stopRound();
      audio.setTrack('menu');
      showMistakePopup(result);
    } else {
      // Basic (-5s, Page 5) or Advanced (-10s, Page 9) wooden popup + timer penalty
      showMistakePopup(result);
      animateTimerPenalty(hoveredBinEl, activeLevel.penaltySeconds);
    }
  }
}

window.addEventListener('pointermove', movePieceDrag, { passive: false });
window.addEventListener('pointerup', finishPieceDrag);
window.addEventListener('pointercancel', finishPieceDrag);
window.addEventListener(
  'touchmove',
  (e) => {
    if (isDragging || (e.touches && e.touches.length > 1)) e.preventDefault();
  },
  { passive: false }
);

// Prevent accidental double-tap zoom & pinch-zoom on iOS Safari / Android browsers
let lastTouchEndTime = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = Date.now();
    if (now - lastTouchEndTime <= 350 && !e.target.closest('button, a')) {
      e.preventDefault();
    }
    lastTouchEndTime = now;
  },
  { passive: false }
);
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
  document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
});

// Real Concurrent Asset Preloader on Page 1
function preloadOneImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = setTimeout(done, 8000);
    img.onload = () => {
      clearTimeout(timer);
      if (typeof img.decode === 'function' && !/\.gif(\?|$)/i.test(src)) {
        img.decode().then(done, done);
      } else {
        done();
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      done();
    };
    img.src = src;
    preloadedCache.push(img);
  });
}

async function startLoading() {
  const fill = $('#p1-loading-fill');
  const label = $('#p1-loading-label');
  const wrap = $('#p1-loading');
  const nextBtn = $('#p1-next-btn');

  const urls = Array.from(
    new Set([
      ...UI_ASSETS.map((u) => assetUrl(u)),
      ...GLASSWARE_CATALOG.map((g) => assetUrl(g.src))
    ])
  );

  let loaded = 0;
  const total = urls.length;
  const updateUi = () => {
    const pct = Math.round((loaded / total) * 100);
    if (fill) fill.style.width = `${pct}%`;
    if (label) label.textContent = `Loading... ${pct}%`;
  };
  updateUi();

  await Promise.all(
    urls.map((url) =>
      preloadOneImage(url).then(() => {
        loaded++;
        updateUi();
      })
    )
  );

  if (wrap) wrap.hidden = true;
  if (nextBtn) nextBtn.hidden = false;

  const preview = new URLSearchParams(location.search).get('preview');
  if (preview === 'timeout') {
    completedTraysCount = 4;
    finishRound(false);
  } else if (preview === 'pro-fail') {
    activeLevel = getLevelConfig('pro');
    showScreen('screen-2');
    showMistakePopup({ errorKind: 'no-lid', reason: 'No lid!' });
  } else if (preview === 'star') {
    for (let i = 0; i < 3; i++) {
      const slot = $(`#star-slot-${i}`);
      if (slot) slot.hidden = i > 0;
    }
    showScreen('screen-star');
  } else if (preview === 'unlocked') {
    showScreen('screen-unlocked');
  } else if (preview === 'pro-win') {
    showScreen('screen-pro-win');
  } else if (preview === 'pro-cap') {
    showScreen('screen-pro-cap');
  }
}

// Wire controls
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
$('#wanted-exit-btn').addEventListener('click', exitToGallery);
$('#wanted-mute-btn').addEventListener('click', () => {
  audio.toggleMute();
  updateMuteIcon();
});

// Page 1 -> Page 2 Demo for first-time players, or directly to Page 3 Level Hub for returning players
$('#p1-next-btn').addEventListener('click', () => {
  audio.playSfx('click');
  if (!hasSeenDemo()) {
    openDemoScreen();
  } else {
    openLevelHub();
  }
});

// Page 2 Demo (2.1 -> 2.2 -> Page 3 Level Hub)
$('#demo-continue-btn').addEventListener('click', () => {
  audio.playSfx('click');
  if (demoSlideIndex < DEMO_SLIDES.length - 1) {
    renderDemoSlide(demoSlideIndex + 1);
  } else {
    markDemoSeen();
    openLevelHub();
  }
});

document.querySelectorAll('.wanted-demo-dot').forEach((dot) => {
  dot.addEventListener('click', () => {
    audio.playSfx('click');
    renderDemoSlide(Number(dot.dataset.slide) || 0);
  });
});

// Page 3 Level Hub card selection & Play / Demo
document.querySelectorAll('.wanted-level-card').forEach((card) => {
  card.addEventListener('click', () => {
    const lvl = card.dataset.level;
    if (!isLevelUnlocked(lvl)) {
      audio.playSfx('wrong');
      card.classList.remove('is-shake');
      void card.offsetWidth;
      card.classList.add('is-shake');
      setTimeout(() => card.classList.remove('is-shake'), 380);
      return;
    }
    audio.playSfx('click');
    selectedLevelId = lvl;
    renderLevelHub();
  });
});

$('#hub-play-btn').addEventListener('click', () => {
  audio.playSfx('click');
  startRound(selectedLevelId);
});

$('#hub-demo-btn').addEventListener('click', () => {
  audio.playSfx('click');
  openDemoScreen();
});

// Page 13 Pro Fail Popup buttons
$('#pro-fail-retry-btn').addEventListener('click', () => {
  audio.playSfx('click');
  startRound('pro');
});
$('#pro-fail-home-btn').addEventListener('click', () => {
  audio.playSfx('click');
  openLevelHub('pro');
});

// Pages 6, 10, 14 Time's Up buttons
$('#timeout-retry-btn').addEventListener('click', () => {
  audio.playSfx('click');
  startRound(activeLevel.id);
});
$('#timeout-home-btn').addEventListener('click', () => {
  audio.playSfx('click');
  openLevelHub(activeLevel.id);
});

// Pages 7, 11 Star Earned buttons
$('#star-play-again-btn').addEventListener('click', () => {
  audio.playSfx('click');
  startRound(activeLevel.id);
});
$('#star-home-btn').addEventListener('click', () => {
  audio.playSfx('click');
  openLevelHub(activeLevel.id);
});

// Pages 8, 12 Level Unlocked buttons
$('#unlocked-next-btn').addEventListener('click', () => {
  audio.playSfx('click');
  startRound(selectedLevelId);
});
$('#unlocked-home-btn').addEventListener('click', () => {
  audio.playSfx('click');
  openLevelHub(selectedLevelId);
});

// Page 15 Pro Perfect Round button
$('#pro-win-play-again-btn').addEventListener('click', () => {
  audio.playSfx('click');
  startRound('pro');
});

// Page 16 Pro Daily Cap buttons
$('#pro-cap-practise-btn').addEventListener('click', () => {
  audio.playSfx('click');
  startRound('pro');
});
$('#pro-cap-home-btn').addEventListener('click', () => {
  audio.playSfx('click');
  openLevelHub('pro');
});

audio.setTrack('menu');
updateMuteIcon();
startLoading();
