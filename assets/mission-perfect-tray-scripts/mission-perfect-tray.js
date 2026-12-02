import {
  GLASSWARE_ITEMS,
  STORAGE_KEY,
  checkDrop,
  completeLevel,
  createInitialProgress,
  generateLevelQueue,
  getLevelConfig
} from './mission-perfect-tray-core.js?v=4';
import { createAudioManager } from './mission-perfect-tray-audio.js?v=2';

const $ = (sel) => document.querySelector(sel);
const audio = createAudioManager();
const ASSET_VER = 'v=25';
const assetUrl = (src) => (src ? `${src}${src.includes('?') ? '&' : '?'}${ASSET_VER}` : src);

const STORY_DEMO_IMAGES = [
  '../mission-perfect-tray-assets/page-2/page-2-1-bg.webp',
  '../mission-perfect-tray-assets/page-2/page-2-2-bg.webp',
  '../mission-perfect-tray-assets/page-2/page-2-3-bg.webp',
  '../mission-perfect-tray-assets/page-2/page-2-4-bg.webp',
  '../mission-perfect-tray-assets/page-2/page-2-5-bg.webp',
  '../mission-perfect-tray-assets/page-2/page-2-6-bg.gif?v=27',
  '../mission-perfect-tray-assets/page-2/page-2-7-bg.gif?v=27',
  '../mission-perfect-tray-assets/page-2/page-2-8-bg.webp?v=28'
];

// Constant conveyor duration from top of belt to bottom edge (ms)
const BELT_DURATION_MS = 10000;

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgress();
    return { ...createInitialProgress(), ...JSON.parse(raw) };
  } catch {
    return createInitialProgress();
  }
}

function saveProgress(p) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Ignore quota issues
  }
}

let progress = loadProgress();
let currentScreen = 1;
let storyStep = 1;
let activeLevel = 1;
let levelQueue = [];
let pieceIndex = 0;

let beltRaf = null;
let beltProgress = 0; // 0 (far top) -> 1 (missed off bottom)
let beltVisualOffset = 0;
let lastFrameTime = 0;
let isDragging = false;
let cancelActiveDrag = null;
let roundPaused = false;
let pieceLockedOut = false;
let correctTimer = null;
let vanishTimer = null;

// Perspective Conveyor Belt Renderer (540x960 internal buffer)
const beltCanvas = $('#p4-belt-canvas');
const beltCtx = beltCanvas ? beltCanvas.getContext('2d') : null;
const BELT_Y0 = 192; // 20% of 960
const BELT_Y1 = 960;
const BELT_CX = 270;
const BELT_HW0 = 13;  // Half-width at horizon
const BELT_HW1 = 232; // Half-width at bottom (leaves clean gap beside tubes)
const BELT_PERSPECTIVE_EXP = 1.75;
const BELT_START_U = 0.28;  // Spawn position along belt (top visible zone)
const BELT_CUTOFF_U = 0.87; // Yellow no-return line near bottom (~82.6% height)
const BELT_END_U = 1.0;     // Off-bottom edge
const BELT_TRAVEL_SPAN = BELT_CUTOFF_U - BELT_START_U;

// Single shared perspective projection so belt treads, chevrons, and silver
// platform move at the exact same pixel velocity with zero slip.
function projectBelt(u) {
  const clamped = Math.max(0, Math.min(1, u));
  const t = Math.pow(clamped, BELT_PERSPECTIVE_EXP);
  const y = BELT_Y0 + t * (BELT_Y1 - BELT_Y0);
  const hw = BELT_HW0 + t * (BELT_HW1 - BELT_HW0);
  return {
    t,
    y,
    topPct: (y / BELT_Y1) * 100,
    hw,
    platformScale: (hw / BELT_HW1) * 1.78,
  };
}

let beltSurfaceGrad = null;
let leftRailGrad = null;
let rightRailGrad = null;

if (beltCtx) {
  beltSurfaceGrad = beltCtx.createLinearGradient(0, BELT_Y0, 0, BELT_Y1);
  beltSurfaceGrad.addColorStop(0, '#071430');
  beltSurfaceGrad.addColorStop(0.35, '#0c1c3e');
  beltSurfaceGrad.addColorStop(1, '#12264e');

  leftRailGrad = beltCtx.createLinearGradient(0, 0, 270, 0);
  leftRailGrad.addColorStop(0, '#5a6d87');
  leftRailGrad.addColorStop(0.5, '#eef5ff');
  leftRailGrad.addColorStop(1, '#7a91ad');

  rightRailGrad = beltCtx.createLinearGradient(270, 0, 540, 0);
  rightRailGrad.addColorStop(0, '#7a91ad');
  rightRailGrad.addColorStop(0.5, '#eef5ff');
  rightRailGrad.addColorStop(1, '#5a6d87');
}

function drawChevronPair(ctx, y, scale) {
  const halfSpan = 26 * scale;
  const depth = 13 * scale;
  const gap = 12 * scale;
  const lw = Math.max(1.5, 4.8 * scale);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#18f0ff';
  ctx.shadowColor = '#00d4ff';
  ctx.shadowBlur = 12 * scale;

  for (let k = 0; k < 2; k++) {
    const cy = y - k * gap;
    ctx.beginPath();
    ctx.moveTo(BELT_CX - halfSpan, cy - depth);
    ctx.lineTo(BELT_CX, cy);
    ctx.lineTo(BELT_CX + halfSpan, cy - depth);
    ctx.stroke();
  }
  ctx.restore();
}

function drawConveyorBelt(offset) {
  if (!beltCtx) return;
  const ctx = beltCtx;
  ctx.clearRect(0, 0, 540, 960);

  // 1. Main Belt Trapezoid
  ctx.beginPath();
  ctx.moveTo(BELT_CX - BELT_HW0, BELT_Y0);
  ctx.lineTo(BELT_CX + BELT_HW0, BELT_Y0);
  ctx.lineTo(BELT_CX + BELT_HW1, BELT_Y1);
  ctx.lineTo(BELT_CX - BELT_HW1, BELT_Y1);
  ctx.closePath();
  ctx.fillStyle = beltSurfaceGrad;
  ctx.fill();

  // 2. Clip to belt interior for perspective herringbone tread & cyan chevrons
  ctx.save();
  ctx.clip();

  const treadCount = 16;
  ctx.strokeStyle = 'rgba(4, 10, 26, 0.55)';
  for (let i = 0; i < treadCount; i++) {
    const tRaw = (i / treadCount + offset) % 1;
    const { t, y, hw } = projectBelt(tRaw);
    const dip = 16 * (0.15 + t * 0.85);
    ctx.lineWidth = Math.max(1, 5.5 * (0.15 + t * 0.85));
    ctx.beginPath();
    ctx.moveTo(BELT_CX - hw, y - dip);
    ctx.lineTo(BELT_CX, y);
    ctx.lineTo(BELT_CX + hw, y - dip);
    ctx.stroke();
  }

  // 4 glowing cyan double-chevrons scrolling on the exact same perspective curve
  const chevCount = 4;
  for (let i = 0; i < chevCount; i++) {
    const tRaw = (i / chevCount + offset) % 1;
    const { t, y } = projectBelt(tRaw);
    const scale = 0.22 + t * 0.95;
    drawChevronPair(ctx, y, scale);
  }

  // Yellow cutoff warning line near bottom of screen (point of no return)
  const cutoff = projectBelt(BELT_CUTOFF_U);
  const nearCutoff = beltProgress >= BELT_CUTOFF_U - 0.14;
  const pulse = nearCutoff ? 0.55 + 0.45 * Math.sin(performance.now() / 90) : 0;

  ctx.save();
  // Soft danger zone glow band across the line
  const warnGrad = ctx.createLinearGradient(0, cutoff.y - 16, 0, cutoff.y + 18);
  warnGrad.addColorStop(0, 'rgba(255, 224, 41, 0)');
  warnGrad.addColorStop(0.5, `rgba(255, 224, 41, ${(0.22 + pulse * 0.22).toFixed(2)})`);
  warnGrad.addColorStop(1, 'rgba(255, 224, 41, 0)');
  ctx.fillStyle = warnGrad;
  ctx.fillRect(BELT_CX - cutoff.hw, cutoff.y - 16, cutoff.hw * 2, 34);

  // Crisp glowing yellow cutoff line
  ctx.beginPath();
  ctx.moveTo(BELT_CX - cutoff.hw, cutoff.y);
  ctx.lineTo(BELT_CX + cutoff.hw, cutoff.y);
  ctx.strokeStyle = pieceLockedOut ? '#ff9d2e' : '#ffe029';
  ctx.lineWidth = nearCutoff ? 7 : 6;
  ctx.shadowColor = pieceLockedOut ? '#ff5500' : '#ffbf00';
  ctx.shadowBlur = nearCutoff ? 18 : 12;
  ctx.stroke();

  // Bright core highlight
  ctx.beginPath();
  ctx.moveTo(BELT_CX - cutoff.hw, cutoff.y);
  ctx.lineTo(BELT_CX + cutoff.hw, cutoff.y);
  ctx.strokeStyle = 'rgba(255, 252, 210, 0.85)';
  ctx.lineWidth = 2;
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // 3. 3D Brushed-Chrome Side Rails (Left & Right)
  const railW0 = 2.5;
  const railW1 = 19;

  // Left rail
  ctx.beginPath();
  ctx.moveTo(BELT_CX - BELT_HW0 - railW0, BELT_Y0);
  ctx.lineTo(BELT_CX - BELT_HW0, BELT_Y0);
  ctx.lineTo(BELT_CX - BELT_HW1, BELT_Y1);
  ctx.lineTo(BELT_CX - BELT_HW1 - railW1, BELT_Y1);
  ctx.closePath();
  ctx.fillStyle = leftRailGrad;
  ctx.fill();

  // Right rail
  ctx.beginPath();
  ctx.moveTo(BELT_CX + BELT_HW0, BELT_Y0);
  ctx.lineTo(BELT_CX + BELT_HW0 + railW0, BELT_Y0);
  ctx.lineTo(BELT_CX + BELT_HW1 + railW1, BELT_Y1);
  ctx.lineTo(BELT_CX + BELT_HW1, BELT_Y1);
  ctx.closePath();
  ctx.fillStyle = rightRailGrad;
  ctx.fill();
}

function stopBelt() {
  if (beltRaf !== null) {
    cancelAnimationFrame(beltRaf);
    beltRaf = null;
  }
}

function clearCorrectTimer() {
  if (correctTimer !== null) {
    clearTimeout(correctTimer);
    correctTimer = null;
  }
}

function clearVanishTimer() {
  if (vanishTimer !== null) {
    clearTimeout(vanishTimer);
    vanishTimer = null;
  }
}

function clearFx() {
  const layer = $('#mpt-fx-layer');
  if (layer) layer.innerHTML = '';
}

function spawnConfetti(count = 36, withStars = false) {
  const layer = $('#mpt-fx-layer');
  if (!layer) return;
  clearFx();
  const colors = ['#00d9ff', '#ffd644', '#4dff88', '#ff6b6b', '#ffffff'];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    const isStar = withStars && i % 4 === 0;
    el.className = isStar ? 'mpt-confetti star' : 'mpt-confetti';
    if (isStar) el.textContent = '⭐';
    else el.style.background = colors[i % colors.length];
    el.style.left = `${5 + Math.random() * 90}%`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
    el.style.setProperty('--rot', `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540)}deg`);
    el.style.setProperty('--dur', `${1.6 + Math.random() * 1.2}s`);
    el.style.animationDelay = `${Math.random() * 0.3}s`;
    layer.appendChild(el);
  }
}

function exitToGallery() {
  stopBelt();
  clearCorrectTimer();
  clearVanishTimer();
  const from = new URLSearchParams(location.search).get('from');
  const hash = from === 'games' ? '#games' : '#rc-games';
  location.href = `../../index.html${hash}`;
}

function showScreen(num) {
  currentScreen = num;
  clearFx();
  if (num !== 4) clearVanishTimer();
  $('#popup-correct').hidden = true;
  $('#modal-wrong').hidden = true;
  $('#modal-missed').hidden = true;

  for (const id of [1, 2, 3, 4, 8, 9]) {
    const el = $(`#screen-${id}`);
    if (el) el.classList.toggle('active', id === num);
  }
  if (num === 3) renderHome();
  audio.setTrack(num === 4 ? 'game' : 'menu');
}

function updateMuteIcon() {
  const muted = audio.isMuted();
  const svg = $('#mpt-mute-icon');
  if (!svg) return;
  if (muted) {
    svg.innerHTML =
      '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
      '<line x1="23" y1="9" x2="17" y2="15"></line>' +
      '<line x1="17" y1="9" x2="23" y2="15"></line>';
  } else {
    svg.innerHTML =
      '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
      '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>' +
      '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>';
  }
}

$('#mpt-mute-btn').addEventListener('click', () => {
  audio.unlock();
  audio.toggleMute();
  updateMuteIcon();
});

// Unlock audio on first pointer interaction
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// Exit buttons
$('#p1-exit-btn').addEventListener('click', exitToGallery);
$('#p2-exit-btn').addEventListener('click', exitToGallery);
$('#p3-exit-btn').addEventListener('click', exitToGallery);
$('#p4-exit-btn').addEventListener('click', () => {
  stopBelt();
  clearCorrectTimer();
  showScreen(3);
});

// Page 1: Real Asset Preloader (Story/Demo, all Glassware, and Page UI assets)
const PRELOAD_UI_IMAGES = [
  '../mission-perfect-tray-assets/next-button.webp',
  '../mission-perfect-tray-assets/try-again-button.webp',
  '../mission-perfect-tray-assets/page-3/page-3-bg.webp',
  '../mission-perfect-tray-assets/page-3/demo-button.webp',
  '../mission-perfect-tray-assets/page-3/play-button.webp',
  '../mission-perfect-tray-assets/page-3/level-1.webp',
  '../mission-perfect-tray-assets/page-3/level-2.webp',
  '../mission-perfect-tray-assets/page-3/level-3.webp',
  '../mission-perfect-tray-assets/page-3/level-4.webp',
  '../mission-perfect-tray-assets/page-3/level-5.webp',
  '../mission-perfect-tray-assets/page-3/star.webp',
  '../mission-perfect-tray-assets/page-4/page-4-bg.webp',
  '../mission-perfect-tray-assets/page-4/glass-platform.webp',
  '../mission-perfect-tray-assets/page-4/broken-tray.webp?v=25',
  '../mission-perfect-tray-assets/page-4/unlabelled-tray.webp?v=28',
  '../mission-perfect-tray-assets/page-4/contaminated-tray.webp?v=25',
  '../mission-perfect-tray-assets/page-4/good-to-use-tray.webp?v=28',
  '../mission-perfect-tray-assets/page-5/correct-pop-up.webp',
  '../mission-perfect-tray-assets/page-6/mission-failed-panel.webp',
  '../mission-perfect-tray-assets/page-7/glassware-missed-pop-up.webp',
  '../mission-perfect-tray-assets/page-8/page--bg.webp',
  '../mission-perfect-tray-assets/page-8/continue-button.webp',
  '../mission-perfect-tray-assets/page-9/page-9-bg.webp',
  '../mission-perfect-tray-assets/page-9/star.webp',
  '../mission-perfect-tray-assets/page-9/star-earned-panel.webp',
  '../mission-perfect-tray-assets/page-9/play-again-button.webp',
  '../mission-perfect-tray-assets/page-9/home-button.webp'
];

// Keep references in memory so mobile browsers do not evict decoded images
const preloadedCache = [];

function preloadOneImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timeout = setTimeout(done, 8000);
    img.onload = () => {
      clearTimeout(timeout);
      if (typeof img.decode === 'function') {
        img.decode().then(done, done);
      } else {
        done();
      }
    };
    img.onerror = () => {
      clearTimeout(timeout);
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
      ...STORY_DEMO_IMAGES,
      ...GLASSWARE_ITEMS.map((g) => assetUrl(g.src)),
      ...PRELOAD_UI_IMAGES
    ])
  );

  let loadedCount = 0;
  const total = urls.length;
  const updateProgress = () => {
    const pct = Math.min(100, Math.round((loadedCount / total) * 100));
    fill.style.width = `${pct}%`;
    label.textContent = `Loading assets... ${pct}%`;
  };
  updateProgress();

  // Load with concurrency limit (8 at a time) for fast, smooth mobile loading
  const CONCURRENCY = 8;
  let cursor = 0;
  async function worker() {
    while (cursor < total) {
      const idx = cursor++;
      await preloadOneImage(urls[idx]);
      loadedCount++;
      updateProgress();
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(CONCURRENCY, total); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  setTimeout(() => {
    wrap.hidden = true;
    nextBtn.hidden = false;
  }, 150);
}

$('#p1-next-btn').addEventListener('click', () => {
  if (!progress.demoSeen) {
    openStoryDemo();
  } else {
    showScreen(3);
  }
});

// Page 2: Storytelling (2.1-2.5) + Demo (2.6-2.8)
function openStoryDemo() {
  storyStep = 1;
  renderStoryStep();
  showScreen(2);
}

function renderStoryStep() {
  $('#p2-bg').src = STORY_DEMO_IMAGES[storyStep - 1];
  $('#p2-step').textContent = `${storyStep} / ${STORY_DEMO_IMAGES.length}`;
}

$('#p2-next-btn').addEventListener('click', () => {
  if (storyStep < STORY_DEMO_IMAGES.length) {
    storyStep++;
    renderStoryStep();
  } else {
    progress.demoSeen = true;
    saveProgress(progress);
    showScreen(3);
  }
});

// Page 3: Home
function renderHome() {
  const unlocked = progress.unlockedLevel || 1;
  for (let i = 1; i <= 5; i++) {
    const el = $(`#p3-lvl-${i}`);
    el.classList.remove('locked', 'current', 'completed');
    if (i < unlocked) el.classList.add('completed');
    else if (i === unlocked) el.classList.add('current');
    else el.classList.add('locked');
  }
  $('#p3-star').classList.toggle('earned', (progress.stars || 0) > 0);
}

$('#p3-demo-btn').addEventListener('click', openStoryDemo);
$('#p3-play-btn').addEventListener('click', () => startLevel(progress.unlockedLevel || 1));

// Page 4: Conveyor Gameplay
function startLevel(levelNumber) {
  stopBelt();
  clearCorrectTimer();
  clearVanishTimer();
  activeLevel = levelNumber;
  levelQueue = generateLevelQueue(activeLevel);
  pieceIndex = 0;
  roundPaused = false;
  pieceLockedOut = false;
  isDragging = false;

  const cfg = getLevelConfig(activeLevel);
  $('#p4-level-text').textContent = `Level ${cfg.level}`;
  $('#p4-count-text').textContent = `0/${cfg.pieces}`;
  drawConveyorBelt(beltVisualOffset);

  document.querySelectorAll('.mpt-tube-slot').forEach((s) => {
    s.innerHTML = '';
  });

  showScreen(4);
  spawnNextPiece();
}

function updateCounter() {
  const cfg = getLevelConfig(activeLevel);
  $('#p4-count-text').textContent = `${pieceIndex}/${cfg.pieces}`;
}

function spawnNextPiece() {
  if (pieceIndex >= levelQueue.length) {
    finishLevel();
    return;
  }

  clearVanishTimer();
  pieceLockedOut = false;

  const item = levelQueue[pieceIndex];
  const platform = $('#p4-platform');
  const glass = $('#p4-glass');

  platform.classList.remove('locked-out', 'vanishing');
  glass.src = assetUrl(item.src);
  glass.style.opacity = '1';
  beltProgress = BELT_START_U;
  updatePlatformTransform(beltProgress);
  platform.hidden = false;

  lastFrameTime = performance.now();
  stopBelt();
  beltRaf = requestAnimationFrame(tickBelt);
}

function triggerCutoffVanish() {
  if (pieceLockedOut) return;
  pieceLockedOut = true;
  if (cancelActiveDrag) cancelActiveDrag();

  const platform = $('#p4-platform');
  platform.classList.add('locked-out', 'vanishing');

  clearVanishTimer();
  vanishTimer = setTimeout(() => {
    vanishTimer = null;
    if (currentScreen === 4 && !roundPaused) {
      handleMissed();
    }
  }, 520);
}

function updatePlatformTransform(u) {
  // Exact same perspective projection as the conveyor belt treads & chevrons
  const { topPct, platformScale } = projectBelt(u);
  const platform = $('#p4-platform');
  platform.style.top = `${topPct.toFixed(3)}%`;
  platform.style.setProperty('--belt-scale', platformScale.toFixed(3));
}

function tickBelt(now) {
  if (currentScreen !== 4 || roundPaused) return;
  const dt = Math.min(80, now - lastFrameTime);
  lastFrameTime = now;

  // Advance belt texture and platform by the exact same delta so the tray
  // stays physically locked to the belt treads with zero slip (+2% speed per level)
  const levelSpeedMultiplier = 1 + (Math.max(1, activeLevel) - 1) * 0.02;
  const du = (dt / BELT_DURATION_MS) * BELT_TRAVEL_SPAN * levelSpeedMultiplier;
  beltVisualOffset = (beltVisualOffset + du) % 1;
  drawConveyorBelt(beltVisualOffset);

  beltProgress += du;
  updatePlatformTransform(beltProgress);
  if (beltProgress >= BELT_CUTOFF_U && !pieceLockedOut) {
    triggerCutoffVanish();
  }
  beltRaf = requestAnimationFrame(tickBelt);
}

function handleMissed() {
  stopBelt();
  clearVanishTimer();
  roundPaused = true;
  pieceLockedOut = true;
  const platform = $('#p4-platform');
  platform.hidden = true;
  platform.classList.remove('locked-out', 'vanishing');
  audio.playSfx('glassBreak');
  $('#modal-missed').hidden = false;
}

function handleWrongTube(failText, item) {
  stopBelt();
  roundPaused = true;
  $('#p4-platform').hidden = true;
  audio.playSfx('wrong');
  $('#p6-fail-reason').textContent = failText;
  const failGlass = $('#p6-fail-glass');
  if (failGlass && item && item.src) {
    failGlass.src = assetUrl(item.src);
    failGlass.alt = item.name || 'Glassware close-up';
  }
  $('#modal-wrong').hidden = false;
}

function spawnTubeConfetti(tubeEl) {
  const stage = $('#mpt-stage');
  const layer = $('#mpt-fx-layer');
  if (!stage || !layer || !tubeEl) return;
  const sRect = stage.getBoundingClientRect();
  const tRect = tubeEl.getBoundingClientRect();
  const cx = ((tRect.left + tRect.width / 2 - sRect.left) / sRect.width) * 100;
  const cy = ((tRect.top + tRect.height * 0.25 - sRect.top) / sRect.height) * 100;
  const colors = ['#ffe24a', '#29f0ff', '#5dff8f', '#ff6b9e', '#ffffff'];

  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div');
    const isSpark = i % 4 === 0;
    p.className = isSpark ? 'mpt-tube-burst-particle spark' : 'mpt-tube-burst-particle';
    if (isSpark) p.textContent = '✨';
    else p.style.background = colors[i % colors.length];

    // Shoot higher upward in a celebratory fountain arc
    const angle = (-135 + (i / 19) * 90 + (Math.random() - 0.5) * 16) * (Math.PI / 180);
    const dist = 85 + Math.random() * 95;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    p.style.left = `${cx}%`;
    p.style.top = `${cy}%`;
    p.style.setProperty('--px', `${dx.toFixed(1)}px`);
    p.style.setProperty('--py', `${dy.toFixed(1)}px`);
    p.style.setProperty('--px2', `${(dx * 1.4).toFixed(1)}px`);
    p.style.setProperty('--py2', `${(dy + 52).toFixed(1)}px`);
    p.style.setProperty('--prot', `${(Math.random() > 0.5 ? 1 : -1) * (160 + Math.random() * 240)}deg`);
    layer.appendChild(p);
    setTimeout(() => p.remove(), 920);
  }
}

function animateDropInsideTube(tubeEl, imgSrc, releaseX) {
  const slot = tubeEl.querySelector('.mpt-tube-slot');
  if (!slot) return;
  slot.innerHTML = '';

  const tRect = tubeEl.getBoundingClientRect();
  const centerX = tRect.left + tRect.width / 2;
  const rawDx = typeof releaseX === 'number' ? releaseX - centerX : 0;
  const clampedDx = Math.max(-24, Math.min(24, rawDx));

  const img = document.createElement('img');
  img.className = 'mpt-dropped-glass';
  img.src = imgSrc;
  img.alt = '';
  img.style.setProperty('--drop-ox', `${clampedDx.toFixed(1)}px`);
  img.style.setProperty('--drop-rot', `${(clampedDx * 0.25).toFixed(1)}deg`);
  slot.appendChild(img);

  // Trigger container squash/bounce & confetti right as glassware drops behind the rim
  setTimeout(() => {
    tubeEl.classList.remove('accepting');
    void tubeEl.offsetWidth;
    tubeEl.classList.add('accepting');
  }, 150);
  setTimeout(() => spawnTubeConfetti(tubeEl), 190);
  setTimeout(() => {
    img.remove();
    tubeEl.classList.remove('accepting');
  }, 660);
}

function showBriefCorrectPopup(tubeEl, onDone) {
  clearCorrectTimer();
  const pop = $('#popup-correct');
  const stage = $('#mpt-stage');
  if (tubeEl && stage) {
    const sRect = stage.getBoundingClientRect();
    const tRect = tubeEl.getBoundingClientRect();
    const targetX = sRect.left + sRect.width * 0.5;
    const targetY = sRect.top + sRect.height * 0.38;
    const originX = tRect.left + tRect.width * 0.5;
    const originY = tRect.top + tRect.height * 0.32;
    pop.style.setProperty('--eject-x', `${(originX - targetX).toFixed(1)}px`);
    pop.style.setProperty('--eject-y', `${(originY - targetY).toFixed(1)}px`);
  }

  // Wait 300ms so glassware visibly drops inside the rim and container gulps first
  correctTimer = setTimeout(() => {
    pop.hidden = false;
    pop.style.animation = 'none';
    void pop.offsetWidth;
    pop.style.animation = '';

    correctTimer = setTimeout(() => {
      pop.hidden = true;
      correctTimer = null;
      if (onDone) onDone();
    }, 1150);
  }, 300);
}

function finishLevel() {
  stopBelt();
  clearCorrectTimer();
  $('#p4-platform').hidden = true;
  const res = completeLevel(progress, activeLevel);
  progress = res.progress;
  saveProgress(progress);

  if (res.completedAll) {
    audio.playSfx('correct');
    showScreen(9);
    spawnConfetti(48, true);
  } else {
    audio.playSfx('correct');
    $('#p8-level-text').textContent = `Level ${activeLevel}`;
    showScreen(8);
    spawnConfetti(32, false);
  }
}

// Drag and Drop from Moving Platform to 4 Tubes (iPhone / Mobile + Desktop safe)
(function setupGlassDrag() {
  const platform = $('#p4-platform');
  const glass = $('#p4-glass');
  let activePointerId = null;
  let touchOffsetY = 0;
  let lastDragX = 0;
  let lastDragY = 0;
  let ghost = null;

  // Strictly non-overlapping hit zones per column matching the 4 tray positions:
  // Left column: Broken (top) vs Unlabelled (bottom)
  // Right column: Contaminated (top) vs Good To Use / labelled (bottom)
  function findHoveredTube(x, y) {
    const broken = $('#tube-broken');
    const unlabelled = $('#tube-unlabelled');
    const contaminated = $('#tube-contaminated');
    const labelled = $('#tube-labelled');
    if (!broken || !unlabelled || !contaminated || !labelled) return null;

    const rTopL = broken.getBoundingClientRect();
    const rBotL = unlabelled.getBoundingClientRect();
    const rTopR = contaminated.getBoundingClientRect();
    const rBotR = labelled.getBoundingClientRect();

    // Trim transparent drop-shadow margins so split line sits dead-center in the visible gap
    const leftSplitY = ((rTopL.bottom - rTopL.height * 0.1) + (rBotL.top + rBotL.height * 0.04)) / 2;
    const rightSplitY = ((rTopR.bottom - rTopR.height * 0.1) + (rBotR.top + rBotR.height * 0.04)) / 2;

    const padX = 14;
    const padTop = 20;
    const padBottom = 18;

    // Left column: Broken (top-left) vs Unlabelled (bottom-left)
    if (x >= rTopL.left - padX && x <= rTopL.right + padX && y >= rTopL.top - padTop && y < leftSplitY) {
      return broken;
    }
    if (x >= rBotL.left - padX && x <= rBotL.right + padX && y >= leftSplitY && y <= rBotL.bottom + padBottom) {
      return unlabelled;
    }

    // Right column: Contaminated (top-right) vs Good To Use (bottom-right)
    if (x >= rTopR.left - padX && x <= rTopR.right + padX && y >= rTopR.top - padTop && y < rightSplitY) {
      return contaminated;
    }
    if (x >= rBotR.left - padX && x <= rBotR.right + padX && y >= rightSplitY && y <= rBotR.bottom + padBottom) {
      return labelled;
    }

    return null;
  }

  function clearTubeHovers() {
    document.querySelectorAll('.mpt-tube').forEach((t) => t.classList.remove('hover'));
  }

  cancelActiveDrag = () => {
    activePointerId = null;
    isDragging = false;
    clearTubeHovers();
    if (ghost) {
      ghost.remove();
      ghost = null;
    }
    glass.style.opacity = '1';
  };

  function startDrag(e) {
    if (currentScreen !== 4 || roundPaused || pieceLockedOut || pieceIndex >= levelQueue.length) return;
    if (activePointerId !== null) return;
    e.preventDefault();
    activePointerId = e.pointerId;
    isDragging = true;

    // Slight lift above fingertip on touch without throwing off top/bottom tray aim
    touchOffsetY = e.pointerType === 'touch' ? -14 : 0;
    lastDragX = e.clientX;
    lastDragY = e.clientY + touchOffsetY;

    const rect = glass.getBoundingClientRect();
    ghost = glass.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.classList.add('dragging-ghost');
    ghost.style.width = `${Math.max(rect.width, 72)}px`;
    ghost.style.left = `${lastDragX}px`;
    ghost.style.top = `${lastDragY}px`;
    document.body.appendChild(ghost);

    // Keep a translucent ghost riding on the conveyor belt
    glass.style.opacity = '0.35';
  }

  function moveDrag(e) {
    if (activePointerId !== e.pointerId || !ghost) return;
    e.preventDefault();
    lastDragX = e.clientX;
    lastDragY = e.clientY + touchOffsetY;
    ghost.style.left = `${lastDragX}px`;
    ghost.style.top = `${lastDragY}px`;
    clearTubeHovers();
    const hovered = findHoveredTube(lastDragX, lastDragY);
    if (hovered) hovered.classList.add('hover');
  }

  function finishDrag(e) {
    if (activePointerId !== e.pointerId) return;
    const isCancel = e.type === 'pointercancel';
    const dropX = typeof e.clientX === 'number' && !Number.isNaN(e.clientX) ? e.clientX : lastDragX;
    const dropY = typeof e.clientY === 'number' && !Number.isNaN(e.clientY) ? e.clientY + touchOffsetY : lastDragY;

    // Resolve hovered container BEFORE removing ghost
    const hoveredTube = isCancel ? null : findHoveredTube(dropX, dropY);

    activePointerId = null;
    isDragging = false;
    clearTubeHovers();

    if (ghost) {
      ghost.remove();
      ghost = null;
    }

    if (!hoveredTube) {
      if (pieceLockedOut || beltProgress >= BELT_CUTOFF_U) {
        triggerCutoffVanish();
        return;
      }
      glass.style.opacity = '1';
      lastFrameTime = performance.now();
      return;
    }

    const currentItem = levelQueue[pieceIndex];
    const targetCondition = hoveredTube.dataset.condition;
    const result = checkDrop(currentItem, targetCondition);

    if (result.correct) {
      stopBelt();
      $('#p4-platform').hidden = true;
      audio.playSfx('correct');
      animateDropInsideTube(hoveredTube, assetUrl(currentItem.src), dropX);
      pieceIndex++;
      updateCounter();
      showBriefCorrectPopup(hoveredTube, () => {
        if (currentScreen === 4 && !roundPaused) {
          spawnNextPiece();
        }
      });
    } else {
      handleWrongTube(result.failText, currentItem);
    }
  }

  platform.addEventListener('pointerdown', startDrag);
  window.addEventListener('pointermove', moveDrag, { passive: false });
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', finishDrag);

  // Prevent iOS Safari scroll/rubber-band from stealing active touch drag
  window.addEventListener(
    'touchmove',
    (e) => {
      if (isDragging) e.preventDefault();
    },
    { passive: false }
  );
})();

// Modals & Post-level Navigation
$('#p6-try-btn').addEventListener('click', () => startLevel(activeLevel));
$('#p7-try-btn').addEventListener('click', () => startLevel(activeLevel));
$('#p8-continue-btn').addEventListener('click', () => showScreen(3));
$('#p9-play-btn').addEventListener('click', () => startLevel(1));
$('#p9-home-btn').addEventListener('click', () => showScreen(3));

startLoading();
