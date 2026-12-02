(function () {
  'use strict';

  const Core = window.SevenStepsCore;
  const Audio = window.SevenStepsAudio;
  if (!Core) return;

  const CHAR_SPRITES = {
    rahim: {
      idle: '../7-steps-assets/characters/rahim-idle.gif?v=5',
      jump: '../7-steps-assets/characters/rahim-jump.gif?v=5',
      drown: '../7-steps-assets/characters/rahim-drown.gif?v=5'
    },
    ram: {
      idle: '../7-steps-assets/characters/ram-idle.gif?v=5',
      jump: '../7-steps-assets/characters/ram-jump.gif?v=5',
      drown: '../7-steps-assets/characters/ram-drown.gif?v=6'
    }
  };

  const DEMO_SLIDES = [
    '../7-steps-assets/page-2/page-2-1.gif?v=4',
    '../7-steps-assets/page-2/page-2-2.webp?v=4',
    '../7-steps-assets/page-2/page-2-3.gif?v=4',
    '../7-steps-assets/page-2/page-2-4.webp?v=4',
    '../7-steps-assets/page-2/page-2-5.webp?v=4',
    '../7-steps-assets/page-2/page-2-6.webp?v=4',
    '../7-steps-assets/page-2/page-2-7.webp?v=4'
  ];

  const PRELOAD_IMAGES = [
    '../7-steps-assets/page-1/page-1-bg.webp',
    '../7-steps-assets/page-1/next-button.webp',
    ...DEMO_SLIDES,
    '../7-steps-assets/page-3/page-3-bg.webp',
    '../7-steps-assets/page-3/level-1-panel.webp',
    '../7-steps-assets/page-3/level-2-panel.webp',
    '../7-steps-assets/page-3/streak-r.webp',
    '../7-steps-assets/page-3/text-panel-level-1.webp',
    '../7-steps-assets/page-3/text-panel-blank.webp',
    '../7-steps-assets/page-3/demo-button.webp',
    '../7-steps-assets/page-3/play-button.webp',
    '../7-steps-assets/main-game-page/main-game-pg-bg.webp?v=2',
    '../7-steps-assets/main-game-page/stone.webp?v=2',
    '../7-steps-assets/main-game-page/timer-panel.webp',
    '../7-steps-assets/main-game-page/top-header-content-penel.webp',
    '../7-steps-assets/page-5/page-5-bg.webp',
    '../7-steps-assets/page-5/level-2-wrong-answer-bg.webp?v=2',
    '../7-steps-assets/page-6/page-6-bg.webp',
    '../7-steps-assets/page-6/level-2-time-up-bg.webp?v=2',
    '../7-steps-assets/page-9/level-2-streak-failed-bg.webp?v=2',
    '../7-steps-assets/try-again-button.webp',
    '../7-steps-assets/page-7/page-7-bg.webp',
    '../7-steps-assets/page-7/level-cleared-panel.webp',
    '../7-steps-assets/page-7/next-level-button.webp',
    '../7-steps-assets/page-8/page-8-bg.webp',
    '../7-steps-assets/page-8/mission-complete-panel.webp',
    '../7-steps-assets/page-8/star.webp',
    '../7-steps-assets/page-8/home-button.webp',
    '../7-steps-assets/page-8/play-gain-button.webp',
    CHAR_SPRITES.rahim.idle,
    CHAR_SPRITES.rahim.jump,
    CHAR_SPRITES.rahim.drown,
    CHAR_SPRITES.ram.idle,
    CHAR_SPRITES.ram.jump,
    CHAR_SPRITES.ram.drown
  ];

  // Extra-large, phone-readable 14-stone layout per bank (28 stones total):
  // 2 + 3 (upper cliff) + 2 + 2 + 2 + 2 (behind hero, 4.3% clear!) + 1 (foreground pier) = 14.
  // Right bank mirrors horizontally (100 - x).
  const LEFT_HEAP_SLOTS = [
    // Row 1 — Top Crown (2 huge stones)
    { x: 9.0,  y: 14.4, w: 13.8, h: 13.2, rot: 0 },
    { x: 22.8, y: 14.4, w: 13.8, h: 13.2, rot: 0 },
    // Row 2 — Upper Backside Cliff (3 huge stones extending above hero)
    { x: 8.4,  y: 25.8, w: 12.8, h: 13.0, rot: 0 },
    { x: 21.0, y: 25.8, w: 12.8, h: 13.0, rot: 0 },
    { x: 33.6, y: 25.8, w: 12.8, h: 13.0, rot: 0 },
    // Row 3 — Mid Cliff (2 huge stones, right edge 29.3%, clear of hero at 33.6%)
    { x: 8.6,  y: 37.2, w: 13.8, h: 13.2, rot: 0 },
    { x: 22.4, y: 37.2, w: 13.8, h: 13.2, rot: 0 },
    // Row 4 — Behind Hero (2 huge stones)
    { x: 8.6,  y: 48.6, w: 13.8, h: 13.2, rot: 0 },
    { x: 22.4, y: 48.6, w: 13.8, h: 13.2, rot: 0 },
    // Row 5 — Behind Hero (2 huge stones)
    { x: 8.6,  y: 60.0, w: 13.8, h: 13.2, rot: 0 },
    { x: 22.4, y: 60.0, w: 13.8, h: 13.2, rot: 0 },
    // Row 6 — Pier Base (2 huge stones, 100% on bricks)
    { x: 8.6,  y: 71.4, w: 13.6, h: 13.2, rot: 0 },
    { x: 22.0, y: 71.4, w: 13.6, h: 13.2, rot: 0 },
    // Row 7 — Foreground Brick Walkway (1 extra-wide stone, 100% on bricks)
    { x: 11.4, y: 83.0, w: 15.2, h: 13.4, rot: 0 }
  ];

  // Starting bank coordinates (percentage of 16:9 stage) — standing cleanly in front of stones on pier
  const HERO_BANK_POS = {
    rahim: { leftPct: 33.6, bottomCqh: 37.2 },
    ram: { leftPct: 66.4, bottomCqh: 37.2 }
  };
  const HERO_BRIDGE_BOTTOM_CQH = 31.2;
  const HERO_FALL_BOTTOM_CQH = 22.8;
  const HERO_SINK_BOTTOM_CQH = 18.2;

  const STARS_STORAGE_KEY = 'seven-steps-stars-earned';
  const LAST_STAR_DATE_KEY = 'seven-steps-last-star-date';

  const els = {
    stage: document.getElementById('game-stage'),
    screenLoader: document.getElementById('screen-loader'),
    loaderBarFill: document.getElementById('loader-bar-fill'),
    loaderPct: document.getElementById('loader-pct'),
    screenTitle: document.getElementById('screen-title'),
    screenDemo: document.getElementById('screen-demo'),
    screenLevelHub: document.getElementById('screen-level-hub'),
    screenGame: document.getElementById('screen-game'),
    screenWrong: document.getElementById('screen-wrong'),
    screenTimeout: document.getElementById('screen-timeout'),
    screenTargetMissed: document.getElementById('screen-target-missed'),
    screenLevelCleared: document.getElementById('screen-level-cleared'),
    screenMissionComplete: document.getElementById('screen-mission-complete'),
    btnGlobalClose: document.getElementById('btn-global-close'),
    btnTitleNext: document.getElementById('btn-title-next'),
    demoSlideImg: document.getElementById('demo-slide-img'),
    demoDots: document.getElementById('demo-dots'),
    btnDemoBack: document.getElementById('btn-demo-back'),
    btnDemoContinue: document.getElementById('btn-demo-continue'),
    hubLevelImg: document.getElementById('hub-level-img'),
    streakSlots: [
      document.getElementById('streak-r-0'),
      document.getElementById('streak-r-1'),
      document.getElementById('streak-r-2')
    ],
    hubTextPanelImg: document.getElementById('hub-text-panel-img'),
    hubTextCopy: document.getElementById('hub-text-copy'),
    btnHubDemo: document.getElementById('btn-hub-demo'),
    btnHubPlay: document.getElementById('btn-hub-play'),
    riverCanvas: document.getElementById('river-canvas'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    btnFullscreenTitle: document.getElementById('btn-fullscreen-title'),
    btnFullscreenDemo: document.getElementById('btn-fullscreen-demo'),
    btnFullscreenHub: document.getElementById('btn-fullscreen-hub'),
    fsToast: document.getElementById('fs-toast'),
    timerPanelWrap: document.getElementById('timer-panel-wrap'),
    timerReadout: document.getElementById('timer-readout'),
    bankLeft: document.getElementById('stone-bank-left'),
    bankRight: document.getElementById('stone-bank-right'),
    heroesLayer: document.getElementById('heroes-layer'),
    heroLeft: document.getElementById('hero-left'),
    heroRight: document.getElementById('hero-right'),
    heroLeftImg: document.getElementById('hero-left-img'),
    heroRightImg: document.getElementById('hero-right-img'),
    waterSplash: document.getElementById('water-splash'),
    waterBubbles: document.getElementById('water-bubbles'),
    screenDimOverlay: document.getElementById('screen-dim-overlay'),
    bridgeZone: document.getElementById('bridge-zone'),
    bridgeSlots: document.getElementById('bridge-slots'),
    selectionHint: document.getElementById('selection-hint'),
    selectionHintLabel: document.getElementById('selection-hint-label'),
    dragLayer: document.getElementById('drag-layer'),
    wrongBgImg: document.getElementById('wrong-bg-img'),
    wrongTimeTaken: document.getElementById('wrong-time-taken'),
    wrongRightAnswers: document.getElementById('wrong-right-answers'),
    btnWrongTryAgain: document.getElementById('btn-wrong-try-again'),
    timeoutBgImg: document.getElementById('timeout-bg-img'),
    timeoutTimeTaken: document.getElementById('timeout-time-taken'),
    timeoutRightAnswers: document.getElementById('timeout-right-answers'),
    btnTimeoutTryAgain: document.getElementById('btn-timeout-try-again'),
    btnTargetMissedTryAgain: document.getElementById('btn-target-missed-try-again'),
    clearedAvgSeconds: document.getElementById('cleared-avg-seconds'),
    btnNextLevel: document.getElementById('btn-next-level'),
    confettiCanvas: document.getElementById('confetti-canvas'),
    missionStarWrap: document.getElementById('mission-star-wrap'),
    btnMissionHome: document.getElementById('btn-mission-home'),
    btnMissionPlayAgain: document.getElementById('btn-mission-play-again')
  };

  function loadSavedStars() {
    try {
      return Math.max(0, Number(window.localStorage.getItem(STARS_STORAGE_KEY)) || 0);
    } catch (_) {
      return 0;
    }
  }

  function loadLastStarDate() {
    try {
      return window.localStorage.getItem(LAST_STAR_DATE_KEY) || null;
    } catch (_) {
      return null;
    }
  }

  function saveStars(count, dateKey) {
    try {
      window.localStorage.setItem(STARS_STORAGE_KEY, String(Math.max(0, count)));
      if (dateKey) window.localStorage.setItem(LAST_STAR_DATE_KEY, dateKey);
    } catch (_) {}
  }

  const campaign = Core.createCampaignState(loadSavedStars(), loadLastStarDate());
  // Default to Level 1; optional ?level=2&avg=30 URL query supported for direct Level 2 testing
  (function applyOptionalTestParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('level') === '2') {
      campaign.level = 2;
      campaign.streak = 0;
      const customAvg = Number(params.get('avg'));
      campaign.level2TimerSeconds = Number.isFinite(customAvg) && customAvg >= 5 ? customAvg : 30;
    }
  })();
  let demoReturnTarget = 'level-hub';
  let demoSlideIndex = 0;
  let demoSwipeStartX = null;
  let gameState = null;
  let paused = false;
  let isAnimating = false;
  let selectedUid = null;
  let dragSession = null;
  let lastFrameTime = 0;
  let rafId = 0;
  let lastUrgentSecond = -1;
  let runCounter = 0;
  const activeTimeouts = new Set();

  function scheduleTimeout(fn, delayMs) {
    const id = window.setTimeout(() => {
      activeTimeouts.delete(id);
      fn();
    }, delayMs);
    activeTimeouts.add(id);
    return id;
  }

  function clearAllTimeouts() {
    activeTimeouts.forEach((id) => clearTimeout(id));
    activeTimeouts.clear();
  }

  // ==================== RIVER ANIMATION ====================
  const riverCtx = els.riverCanvas ? els.riverCanvas.getContext('2d') : null;

  // Soft painterly water-reflection ribbons (feathered tapered bands, no squiggly lines)
  const waterBands = Array.from({ length: 28 }, (_, idx) => ({
    offset: idx / 28,
    lane: (((idx * 43 + 17) % 100) / 100 - 0.5) * 1.4,
    widthScale: 0.24 + ((idx * 31) % 100) / 100 * 0.42,
    thickness: 2.2 + (idx % 4) * 1.3,
    speed: 0.065 + (idx % 3) * 0.014,
    phase: idx * 0.9,
    isDark: idx % 3 === 1
  }));

  const sparkles = Array.from({ length: 26 }, (_, idx) => ({
    x: ((idx * 97 + 13) % 100) / 100,
    y: ((idx * 53 + 7) % 100) / 100,
    phase: idx * 0.85,
    speed: 0.055 + (idx % 5) * 0.015,
    size: 3.5 + (idx % 4) * 1.8
  }));

  function renderRiver(nowSec) {
    if (!riverCtx || !els.riverCanvas) return;
    const w = els.riverCanvas.width;
    const h = els.riverCanvas.height;

    // 1) Smooth painterly river depth gradient
    const baseGrad = riverCtx.createLinearGradient(0, h * 0.42, 0, h);
    baseGrad.addColorStop(0, '#58d2fc');
    baseGrad.addColorStop(0.2, '#1d97e8');
    baseGrad.addColorStop(0.58, '#0b5fc2');
    baseGrad.addColorStop(1, '#053174');
    riverCtx.fillStyle = baseGrad;
    riverCtx.fillRect(0, 0, w, h);

    // 2) Soft sunlit sky reflection down the center of the river
    const sunRefl = riverCtx.createRadialGradient(w * 0.5, h * 0.46, w * 0.01, w * 0.5, h * 0.62, w * 0.34);
    sunRefl.addColorStop(0, 'rgba(175, 246, 255, 0.42)');
    sunRefl.addColorStop(0.45, 'rgba(72, 202, 255, 0.16)');
    sunRefl.addColorStop(1, 'rgba(6, 52, 128, 0)');
    riverCtx.fillStyle = sunRefl;
    riverCtx.fillRect(0, h * 0.42, w, h * 0.58);

    // 3) Soft feathered elliptical current patches drifting gently forward in perspective
    riverCtx.save();
    for (let i = 0; i < waterBands.length; i += 1) {
      const b = waterBands[i];
      const p = (nowSec * b.speed + b.offset) % 1;
      const y = h * 0.445 + Math.pow(p, 1.65) * (h * 0.57);
      const riverHalf = w * (0.095 + p * 0.36);
      const cx = w * 0.5 + b.lane * riverHalf * 0.72 + Math.sin(nowSec * 0.7 + b.phase) * (6 + p * 14);
      const rx = riverHalf * b.widthScale * (0.45 + p * 0.85);
      const ry = b.thickness * (0.35 + p * 1.45);
      const fade = Math.sin(p * Math.PI);

      const g = riverCtx.createRadialGradient(cx, y, 0, cx, y, rx);
      if (b.isDark) {
        g.addColorStop(0, `rgba(4, 34, 96, ${(fade * 0.24).toFixed(3)})`);
        g.addColorStop(0.65, `rgba(4, 34, 96, ${(fade * 0.1).toFixed(3)})`);
        g.addColorStop(1, 'rgba(4, 34, 96, 0)');
      } else {
        g.addColorStop(0, `rgba(175, 244, 255, ${(fade * 0.26).toFixed(3)})`);
        g.addColorStop(0.6, `rgba(110, 218, 255, ${(fade * 0.11).toFixed(3)})`);
        g.addColorStop(1, 'rgba(110, 218, 255, 0)');
      }

      riverCtx.fillStyle = g;
      riverCtx.beginPath();
      riverCtx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
      riverCtx.fill();
    }

    // 4) Soft glowing sun-glint sparkles on the water surface
    for (let i = 0; i < sparkles.length; i += 1) {
      const s = sparkles[i];
      const p = (s.y + nowSec * s.speed) % 1;
      const y = h * 0.455 + Math.pow(p, 1.6) * (h * 0.52);
      const spread = 0.1 + p * 0.34;
      const x = w * (0.5 + (s.x - 0.5) * 2 * spread);
      const twinkle = Math.max(0, Math.sin(nowSec * 3.1 + s.phase));
      if (twinkle < 0.25) continue;

      const r = s.size * (0.45 + p * 0.95) * twinkle;
      const glow = riverCtx.createRadialGradient(x, y, 0, x, y, r * 2.2);
      glow.addColorStop(0, `rgba(245, 255, 255, ${(twinkle * 0.85).toFixed(3)})`);
      glow.addColorStop(0.35, `rgba(155, 238, 255, ${(twinkle * 0.38).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(155, 238, 255, 0)');
      riverCtx.fillStyle = glow;
      riverCtx.beginPath();
      riverCtx.ellipse(x, y, r * 2.4, r * 0.9, 0, 0, Math.PI * 2);
      riverCtx.fill();
    }
    riverCtx.restore();
  }

  // ==================== SCREEN & NAVIGATION ====================
  const ALL_SCREENS = [
    els.screenLoader,
    els.screenTitle,
    els.screenDemo,
    els.screenLevelHub,
    els.screenGame,
    els.screenWrong,
    els.screenTimeout,
    els.screenTargetMissed,
    els.screenLevelCleared,
    els.screenMissionComplete
  ];

  // ==================== CELEBRATION CONFETTI (PAGE 8) ====================
  const confettiCtx = els.confettiCanvas ? els.confettiCanvas.getContext('2d') : null;
  let confettiRafId = 0;
  let confettiParticles = [];
  let lastConfettiMs = 0;

  function stopConfetti() {
    if (confettiRafId) {
      cancelAnimationFrame(confettiRafId);
      confettiRafId = 0;
    }
    confettiParticles = [];
    if (confettiCtx && els.confettiCanvas) {
      confettiCtx.clearRect(0, 0, els.confettiCanvas.width, els.confettiCanvas.height);
    }
  }

  function startConfetti() {
    if (!confettiCtx || !els.confettiCanvas) return;
    stopConfetti();
    const w = els.confettiCanvas.width;
    const h = els.confettiCanvas.height;
    const colors = ['#ffe14d', '#ff9f1c', '#38bdf8', '#22c55e', '#ff595e', '#ffffff'];

    confettiParticles = Array.from({ length: 110 }, (_, idx) => {
      const fromLeft = idx % 2 === 0;
      const burst = idx < 56;
      return {
        x: burst ? (fromLeft ? w * 0.16 : w * 0.84) : Math.random() * w,
        y: burst ? h * 0.62 : -20 - Math.random() * h * 0.6,
        vx: burst ? (fromLeft ? 140 + Math.random() * 280 : -(140 + Math.random() * 280)) : (Math.random() - 0.5) * 90,
        vy: burst ? -(260 + Math.random() * 340) : 70 + Math.random() * 140,
        size: 6 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        color: colors[idx % colors.length],
        wobblePhase: Math.random() * Math.PI * 2
      };
    });

    lastConfettiMs = performance.now();
    const step = (nowMs) => {
      if (!els.screenMissionComplete.classList.contains('is-active')) {
        stopConfetti();
        return;
      }
      confettiRafId = requestAnimationFrame(step);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastConfettiMs) / 1000));
      lastConfettiMs = nowMs;

      confettiCtx.clearRect(0, 0, w, h);
      for (let i = 0; i < confettiParticles.length; i += 1) {
        const p = confettiParticles[i];
        p.vy += 320 * dt; // gentle gravity
        p.vx *= 0.992;
        p.x += (p.vx + Math.sin(nowMs * 0.004 + p.wobblePhase) * 28) * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;

        // Respawn continuously at top for lively celebration
        if (p.y > h + 24) {
          p.y = -18;
          p.x = Math.random() * w;
          p.vy = 75 + Math.random() * 125;
          p.vx = (Math.random() - 0.5) * 80;
        }

        confettiCtx.save();
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rot);
        confettiCtx.fillStyle = p.color;
        confettiCtx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
        confettiCtx.restore();
      }
    };
    confettiRafId = requestAnimationFrame(step);
  }

  function showScreen(target) {
    ALL_SCREENS.forEach((el) => {
      if (el) el.classList.toggle('is-active', el === target);
    });
    if (target === els.screenMissionComplete) {
      startConfetti();
    } else {
      stopConfetti();
    }
    if (Audio && typeof Audio.setBgm === 'function') {
      if (target === els.screenGame) {
        Audio.setBgmDucked(false);
        Audio.setBgm('game');
      } else if (target !== els.screenLoader) {
        Audio.setBgmDucked(false);
        Audio.setBgm('menu');
      }
    }
  }

  function renderDemoSlide(index) {
    demoSlideIndex = Math.max(0, Math.min(DEMO_SLIDES.length - 1, index));
    if (els.demoSlideImg) {
      els.demoSlideImg.src = DEMO_SLIDES[demoSlideIndex];
      els.demoSlideImg.alt = `How to Play Demo Slide ${demoSlideIndex + 1} of ${DEMO_SLIDES.length}`;
    }
    if (els.demoDots) {
      if (els.demoDots.children.length !== DEMO_SLIDES.length) {
        els.demoDots.innerHTML = '';
        DEMO_SLIDES.forEach((_, idx) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'demo-dot';
          dot.setAttribute('aria-label', `Go to slide ${idx + 1}`);
          dot.addEventListener('click', () => {
            if (Audio) Audio.playTap();
            renderDemoSlide(idx);
          });
          els.demoDots.appendChild(dot);
        });
      }
      Array.from(els.demoDots.children).forEach((dot, idx) => {
        dot.classList.toggle('is-active', idx === demoSlideIndex);
        dot.setAttribute('aria-selected', idx === demoSlideIndex ? 'true' : 'false');
      });
    }
  }

  function openDemoScreen(returnTo) {
    demoReturnTarget = returnTo || 'level-hub';
    renderDemoSlide(0);
    showScreen(els.screenDemo);
  }

  function openLevelHub(justEarnedIndex) {
    const isLevel2 = campaign.level === 2;
    if (els.hubLevelImg) {
      els.hubLevelImg.src = isLevel2
        ? '../7-steps-assets/page-3/level-2-panel.webp'
        : '../7-steps-assets/page-3/level-1-panel.webp';
      els.hubLevelImg.alt = isLevel2 ? 'Level 2' : 'Level 1';
    }

    const targetSecs = Core.getLevelTargetSeconds(campaign);
    if (els.hubTextPanelImg) {
      els.hubTextPanelImg.src = isLevel2
        ? '../7-steps-assets/page-3/text-panel-blank.webp'
        : '../7-steps-assets/page-3/text-panel-level-1.webp';
    }
    if (els.hubTextCopy) {
      if (isLevel2) {
        els.hubTextCopy.innerHTML =
          `To earn your Star, finish this game under <span class="hub-time-pill">${targetSecs} seconds</span> thrice consecutively`;
        els.hubTextCopy.hidden = false;
      } else {
        els.hubTextCopy.hidden = true;
      }
    }

    els.streakSlots.forEach((slotEl, idx) => {
      if (!slotEl) return;
      const earned = idx < campaign.streak;
      slotEl.classList.toggle('is-earned', earned);
      slotEl.classList.remove('is-just-earned');
      if (earned && idx === justEarnedIndex) {
        void slotEl.offsetWidth;
        slotEl.classList.add('is-just-earned');
      }
    });

    showScreen(els.screenLevelHub);
  }

  function getReturnOrigin() {
    const params = new URLSearchParams(window.location.search);
    return params.get('from') === 'games' ? 'games' : 'rc-games';
  }

  function navigateBack() {
    if (Audio) Audio.playTap();
    window.location.href = getReturnOrigin() === 'games'
      ? '../../index.html#/games'
      : '../../index.html#/rc-games';
  }

  function syncReturnLabels() {
    const fromGames = getReturnOrigin() === 'games';
    if (els.btnGlobalClose) {
      els.btnGlobalClose.setAttribute('aria-label', fromGames ? 'Close and return to Games' : 'Close and return to RC Games');
      els.btnGlobalClose.title = fromGames ? 'Back to Games' : 'Back to RC Games';
    }
  }

  // ==================== FULLSCREEN & ORIENTATION ====================
  let isPseudoFullscreen = false;
  let toastTimerId = 0;

  function isIOSDevice() {
    return /iP(hone|ad|od)/i.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isStandalonePWA() {
    return Boolean(window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
  }

  function showFsToast(message) {
    if (!els.fsToast) return;
    els.fsToast.textContent = message;
    els.fsToast.hidden = false;
    clearTimeout(toastTimerId);
    toastTimerId = window.setTimeout(() => {
      els.fsToast.hidden = true;
    }, 3600);
  }

  function isFullscreenActive() {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      isPseudoFullscreen ||
      isStandalonePWA()
    );
  }

  const FS_EXPAND_SVG = '<svg class="fs-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';
  const FS_COMPRESS_SVG = '<svg class="fs-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>';

  function syncFullscreenUI() {
    const active = isFullscreenActive();
    [els.btnFullscreen, els.btnFullscreenTitle, els.btnFullscreenDemo, els.btnFullscreenHub].forEach((btn) => {
      if (!btn) return;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.title = active ? 'Exit Fullscreen' : 'Fullscreen';
      btn.innerHTML = active ? FS_COMPRESS_SVG : FS_EXPAND_SVG;
    });
  }

  function enterPseudoFullscreen(showTip) {
    isPseudoFullscreen = true;
    document.documentElement.classList.add('pseudo-fullscreen');
    document.body.classList.add('pseudo-fullscreen');
    window.scrollTo(0, 1);
    syncFullscreenUI();
    if (showTip) {
      if (isIOSDevice() && !isStandalonePWA()) {
        showFsToast('iPhone Safari limits web fullscreen — tap AA -> Hide Toolbar or Add to Home Screen for borderless mode.');
      } else {
        showFsToast('Immersive fullscreen mode active');
      }
    }
  }

  function requestAppFullscreen(fromButton) {
    const docEl = document.documentElement;
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
    if (req && !isFullscreenActive()) {
      try {
        const p = req.call(docEl);
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (screen.orientation && typeof screen.orientation.lock === 'function') {
              screen.orientation.lock('landscape').catch(() => {});
            }
            syncFullscreenUI();
          }).catch(() => {
            enterPseudoFullscreen(Boolean(fromButton));
          });
        } else {
          window.setTimeout(syncFullscreenUI, 100);
        }
      } catch (_) {
        enterPseudoFullscreen(Boolean(fromButton));
      }
    } else if (!isFullscreenActive()) {
      // iPhone Safari does not expose Element.requestFullscreen -> use immersive fallback
      enterPseudoFullscreen(Boolean(fromButton));
    } else if (fromButton && isIOSDevice() && !isStandalonePWA()) {
      showFsToast('iPhone Safari limits web fullscreen — tap AA -> Hide Toolbar or Add to Home Screen.');
    }
  }

  function toggleFullscreen() {
    if (Audio) Audio.playTap();
    if (isFullscreenActive()) {
      isPseudoFullscreen = false;
      document.documentElement.classList.remove('pseudo-fullscreen');
      document.body.classList.remove('pseudo-fullscreen');
      const exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
      if (exit && (document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement)) {
        try { exit.call(document); } catch (_) {}
      }
      syncFullscreenUI();
    } else {
      requestAppFullscreen(true);
    }
  }

  // ==================== PRELOADER ====================
  function preloadAllImages() {
    let loaded = 0;
    const total = PRELOAD_IMAGES.length;

    const updateProgress = () => {
      loaded += 1;
      const pct = Math.round((loaded / total) * 100);
      if (els.loaderBarFill) els.loaderBarFill.style.width = `${pct}%`;
      if (els.loaderPct) els.loaderPct.textContent = `${pct}%`;
    };

    const tasks = PRELOAD_IMAGES.map((src) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (typeof img.decode === 'function' && !/\.gif(\?|$)/i.test(src)) {
          img.decode().catch(() => {}).finally(() => {
            updateProgress();
            resolve();
          });
        } else {
          updateProgress();
          resolve();
        }
      };
      img.onerror = () => {
        updateProgress();
        resolve();
      };
      img.src = src;
    }));

    return Promise.all(tasks);
  }

  // ==================== HERO SPRITE & POSITION HELPERS ====================
  function setHeroSprite(who, mode, forceRestart) {
    const imgEl = who === 'rahim' ? els.heroLeftImg : els.heroRightImg;
    if (!imgEl || !CHAR_SPRITES[who]) return;
    const baseSrc = CHAR_SPRITES[who][mode];
    if (forceRestart || imgEl.dataset.spriteMode !== mode) {
      imgEl.dataset.spriteMode = mode;
      imgEl.src = forceRestart ? `${baseSrc}&r=${runCounter}_${Date.now()}` : baseSrc;
    }
  }

  function getSlotCenterLeftPct(slotIndex) {
    const slotEl = els.bridgeSlots.querySelector(`.bridge-slot[data-slot-index="${slotIndex}"]`);
    if (!slotEl || !els.stage) {
      // Fallback linear interpolation across 31%..69%
      return 31 + ((slotIndex + 0.5) / Core.TOTAL_BRIDGE_SLOTS) * 38;
    }
    const stageRect = els.stage.getBoundingClientRect();
    const slotRect = slotEl.getBoundingClientRect();
    if (!stageRect.width) {
      return 31 + ((slotIndex + 0.5) / Core.TOTAL_BRIDGE_SLOTS) * 38;
    }
    return ((slotRect.left + slotRect.width / 2 - stageRect.left) / stageRect.width) * 100;
  }

  function positionHero(who, leftPct, bottomCqh) {
    const el = who === 'rahim' ? els.heroLeft : els.heroRight;
    if (!el) return;
    el.style.left = `${leftPct.toFixed(2)}%`;
    el.style.bottom = `${bottomCqh}cqh`;
  }

  function resetHeroesToBanks() {
    els.heroesLayer.classList.remove('is-reunited');
    els.waterSplash.classList.remove('is-active');
    if (els.waterBubbles) els.waterBubbles.innerHTML = '';
    if (els.screenDimOverlay) els.screenDimOverlay.classList.remove('is-dimmed');

    [els.heroLeft, els.heroRight].forEach((el) => {
      el.classList.remove('is-jumping', 'is-wobbling', 'is-falling', 'is-drowning', 'is-gone-underwater', 'is-active-turn');
    });

    // Disable transition briefly so reset is instantaneous
    els.heroLeft.style.transition = 'none';
    els.heroRight.style.transition = 'none';
    positionHero('rahim', HERO_BANK_POS.rahim.leftPct, HERO_BANK_POS.rahim.bottomCqh);
    positionHero('ram', HERO_BANK_POS.ram.leftPct, HERO_BANK_POS.ram.bottomCqh);
    setHeroSprite('rahim', 'idle');
    setHeroSprite('ram', 'idle');
    void els.heroLeft.offsetWidth;
    els.heroLeft.style.transition = '';
    els.heroRight.style.transition = '';
  }

  function animateHeroJumpToSlot(who, slotIndex, offsetPct, onLand) {
    const el = who === 'rahim' ? els.heroLeft : els.heroRight;
    const targetLeft = getSlotCenterLeftPct(slotIndex) + (offsetPct || 0);

    setHeroSprite(who, 'jump');
    el.classList.remove('is-jumping');
    void el.offsetWidth;
    el.classList.add('is-jumping');
    positionHero(who, targetLeft, HERO_BRIDGE_BOTTOM_CQH);

    scheduleTimeout(() => {
      el.classList.remove('is-jumping');
      setHeroSprite(who, 'idle');
      if (typeof onLand === 'function') onLand();
    }, 640);
  }

  function triggerSplashRipple(leftPct) {
    els.waterSplash.style.left = `${leftPct.toFixed(2)}%`;
    els.waterSplash.classList.remove('is-active');
    void els.waterSplash.offsetWidth;
    els.waterSplash.classList.add('is-active');
  }

  function spawnWaterBubbles(leftPct) {
    if (!els.waterBubbles) return;
    els.waterBubbles.style.left = `${leftPct.toFixed(2)}%`;
    els.waterBubbles.innerHTML = '';

    const specs = [
      { left: 46, size: 1.5, delay: 0, dur: 1050, drift: -0.7 },
      { left: 54, size: 2.1, delay: 140, dur: 1200, drift: 0.8 },
      { left: 42, size: 1.2, delay: 280, dur: 980, drift: -0.5 },
      { left: 50, size: 2.4, delay: 400, dur: 1250, drift: 0.6 },
      { left: 58, size: 1.4, delay: 560, dur: 1050, drift: 0.9 },
      { left: 45, size: 1.9, delay: 720, dur: 1180, drift: -0.8 },
      { left: 52, size: 1.3, delay: 880, dur: 960, drift: 0.5 }
    ];

    specs.forEach((b) => {
      const dot = document.createElement('span');
      dot.className = 'water-bubble';
      dot.style.left = `${b.left}%`;
      dot.style.width = `${b.size}cqh`;
      dot.style.height = `${b.size}cqh`;
      dot.style.setProperty('--b-delay', `${b.delay}ms`);
      dot.style.setProperty('--b-dur', `${b.dur}ms`);
      dot.style.setProperty('--b-drift', `${b.drift}cqw`);
      els.waterBubbles.appendChild(dot);
    });
  }

  /**
   * Realistic 5-beat drowning sequence:
   * 1) Hero jumps onto the wrong stone (0ms -> 560ms)
   * 2) Stone rocks/tilts unstably beneath his feet & hero wobbles (560ms -> 1320ms)
   * 3) Hero loses footing & falls into the river, playing non-looping drown GIF once (1320ms -> 1680ms)
   * 4) Splash + stone sinks + hero clips/sinks completely below water while bubbles rise & screen dims (1680ms -> 3050ms)
   * 5) Game Over modal fades in over dimmed scene (3150ms)
   */
  function animateHeroDrownAtSlot(actor, slotIndex, wrongStoneEl, onComplete) {
    const targetLeft = getSlotCenterLeftPct(slotIndex);
    const targets = actor === 'both'
      ? [{ who: 'rahim', offset: -2.0 }, { who: 'ram', offset: 2.0 }]
      : [{ who: actor, offset: 0 }];

    // Beat 1: Hero leaps onto the placed wrong stone
    targets.forEach(({ who, offset }) => {
      const el = who === 'rahim' ? els.heroLeft : els.heroRight;
      setHeroSprite(who, 'jump', true);
      el.classList.remove('is-jumping', 'is-wobbling', 'is-falling', 'is-drowning', 'is-gone-underwater');
      void el.offsetWidth;
      el.classList.add('is-jumping');
      positionHero(who, targetLeft + offset, HERO_BRIDGE_BOTTOM_CQH);
    });

    // Beat 2: Hero lands -> stone rocks/tilts unstably in the current & hero wobbles with it
    scheduleTimeout(() => {
      if (Audio) Audio.playStoneCrack();
      triggerSplashRipple(targetLeft);
      if (wrongStoneEl) {
        wrongStoneEl.classList.add('is-shaking');
      }
      targets.forEach(({ who }) => {
        const el = who === 'rahim' ? els.heroLeft : els.heroRight;
        el.classList.remove('is-jumping');
        setHeroSprite(who, 'idle');
        el.classList.add('is-wobbling');
      });
    }, 560);

    // Beat 3: Hero loses balance & falls off the tipping stone into the river (non-looping drown GIF starts at frame 0!)
    scheduleTimeout(() => {
      targets.forEach(({ who, offset }) => {
        const el = who === 'rahim' ? els.heroLeft : els.heroRight;
        el.classList.remove('is-wobbling');
        el.classList.add('is-falling');
        setHeroSprite(who, 'drown', true);
        positionHero(who, targetLeft + offset, HERO_FALL_BOTTOM_CQH);
      });
    }, 1320);

    // Beat 4: Splash impact -> stone sinks, hero sinks completely below the water, bubbles rise & screen dims!
    scheduleTimeout(() => {
      if (Audio) Audio.playWrong();
      triggerSplashRipple(targetLeft);
      if (wrongStoneEl) {
        wrongStoneEl.classList.remove('is-shaking');
        wrongStoneEl.classList.add('is-sinking');
      }
      targets.forEach(({ who, offset }) => {
        const el = who === 'rahim' ? els.heroLeft : els.heroRight;
        el.classList.remove('is-falling');
        el.classList.add('is-drowning');
        positionHero(who, targetLeft + offset, HERO_SINK_BOTTOM_CQH);
      });

      // Bubbles emerge & screen gently dims as they vanish beneath the surface
      scheduleTimeout(() => {
        spawnWaterBubbles(targetLeft);
        if (Audio) Audio.playBubbles();
        if (els.screenDimOverlay) els.screenDimOverlay.classList.add('is-dimmed');
      }, 360);

      // Hide character cleanly once fully submerged below water line
      scheduleTimeout(() => {
        targets.forEach(({ who }) => {
          const el = who === 'rahim' ? els.heroLeft : els.heroRight;
          el.classList.add('is-gone-underwater');
        });
      }, 1280);
    }, 1680);

    // Beat 5: Show Game Over modal after bubbles & dim settle
    scheduleTimeout(() => {
      if (typeof onComplete === 'function') onComplete();
    }, 3150);
  }

  // ==================== RENDERING ====================
  function createStoneElement(stone, tiltDeg) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stone-card';
    btn.dataset.uid = stone.uid;
    btn.dataset.termId = stone.termId;
    btn.style.setProperty('--stone-tilt', `${tiltDeg}deg`);
    btn.setAttribute('aria-label', stone.label);

    const img = document.createElement('img');
    img.className = 'stone-img';
    img.src = '../7-steps-assets/main-game-page/stone.webp?v=2';
    img.alt = '';
    img.draggable = false;

    const span = document.createElement('span');
    span.className = 'stone-label' + (stone.label.length >= 20 ? ' is-xlong' : stone.label.length >= 15 ? ' is-long' : '');
    span.textContent = stone.label;

    btn.appendChild(img);
    btn.appendChild(span);
    return btn;
  }

  function renderBank(container, stones) {
    container.innerHTML = '';
    const isRight = container === els.bankRight;

    stones.forEach((stone, idx) => {
      const slot = LEFT_HEAP_SLOTS[idx % LEFT_HEAP_SLOTS.length];
      const leftPct = isRight ? (100 - slot.x) : slot.x;
      const rotDeg = isRight ? -slot.rot : slot.rot;

      const stoneEl = createStoneElement(stone, rotDeg);
      stoneEl.style.left = `${leftPct.toFixed(2)}%`;
      stoneEl.style.top = `${slot.y.toFixed(2)}%`;
      stoneEl.style.width = `${slot.w.toFixed(2)}%`;
      stoneEl.style.height = `${slot.h.toFixed(2)}%`;
      stoneEl.style.zIndex = String(idx + 1);
      container.appendChild(stoneEl);
    });
  }

  function renderBridgeSlots() {
    els.bridgeSlots.innerHTML = '';
    for (let i = 0; i < Core.TOTAL_BRIDGE_SLOTS; i += 1) {
      const slot = document.createElement('div');
      slot.className = 'bridge-slot';
      slot.dataset.slotIndex = String(i);
      slot.setAttribute('role', 'button');
      slot.setAttribute('tabindex', '0');

      const target = gameState && gameState.slotTargets ? gameState.slotTargets[i] : null;
      if (target) {
        slot.classList.add('has-caption');
        slot.setAttribute('aria-label', `Bridge slot ${i + 1}: ${target.label}`);
        const caption = document.createElement('span');
        caption.className = 'bridge-slot-caption' + (target.label.length >= 16 ? ' is-long' : '');
        caption.textContent = target.label;
        slot.appendChild(caption);
      } else {
        slot.setAttribute('aria-label', `Bridge slot ${i + 1}`);
        const num = document.createElement('span');
        num.className = 'bridge-slot-num';
        num.textContent = String(i + 1);
        slot.appendChild(num);
      }

      els.bridgeSlots.appendChild(slot);
    }
  }

  function syncUI() {
    if (!gameState) return;

    const activeTurn = Core.getActiveTurn(gameState);

    // Timer
    els.timerReadout.textContent = Core.formatTime(gameState.remainingSeconds);
    els.timerPanelWrap.classList.toggle('is-urgent', gameState.status === 'playing' && gameState.remainingSeconds <= 15);

    // Subtle active-turn highlight on the next hero to jump
    const showLeftTurn = Boolean(activeTurn && !isAnimating && (activeTurn.actor === 'rahim' || activeTurn.actor === 'both'));
    const showRightTurn = Boolean(activeTurn && !isAnimating && (activeTurn.actor === 'ram' || activeTurn.actor === 'both'));
    els.heroLeft.classList.toggle('is-active-turn', showLeftTurn);
    els.heroRight.classList.toggle('is-active-turn', showRightTurn);

    // Selection hint (only when a stone is tapped/selected)
    const selectedStone = selectedUid ? Core.findStoneByUid(gameState, selectedUid) : null;
    if (selectedStone && selectedStone.state === 'available' && gameState.status === 'playing' && !isAnimating) {
      els.selectionHintLabel.textContent = selectedStone.label;
      els.selectionHint.hidden = false;
    } else {
      selectedUid = null;
      els.selectionHint.hidden = true;
    }

    // Sync bank stones (player can pick from EITHER bank on every turn)
    const allStoneBtns = els.screenGame.querySelectorAll('.stone-card');
    allStoneBtns.forEach((btn) => {
      const stone = Core.findStoneByUid(gameState, btn.dataset.uid);
      if (!stone) return;
      btn.classList.toggle('is-selected', stone.uid === selectedUid);
      btn.classList.toggle('is-placed', stone.state === 'placed');
      btn.classList.toggle('is-duplicate-locked', stone.state === 'duplicate-locked');
      btn.disabled = stone.state !== 'available' || gameState.status !== 'playing' || isAnimating;
    });

    // Sync bridge slots: ONLY activeTurn.slotIndex is unlocked & available!
    const slotEls = els.bridgeSlots.querySelectorAll('.bridge-slot');
    slotEls.forEach((slotEl) => {
      const idx = Number(slotEl.dataset.slotIndex);
      const occupant = gameState.bridgeSlots[idx];
      const wasFilled = slotEl.classList.contains('is-filled');
      const isCurrentActive = Boolean(activeTurn && !isAnimating && idx === activeTurn.slotIndex);

      if (occupant) {
        slotEl.classList.add('is-filled');
        slotEl.classList.remove('is-active-slot', 'is-locked-slot', 'is-ready-target', 'is-drop-hover');
        if (!wasFilled) {
          const captionEl = slotEl.querySelector('.bridge-slot-caption');
          slotEl.innerHTML = '';
          const placed = document.createElement('div');
          placed.className = 'bridge-stone-placed';
          const img = document.createElement('img');
          img.className = 'stone-img';
          img.src = '../7-steps-assets/main-game-page/stone.webp?v=2';
          img.alt = '';
          const lbl = document.createElement('span');
          lbl.className = 'stone-label' + (occupant.label.length >= 20 ? ' is-xlong' : occupant.label.length >= 15 ? ' is-long' : '');
          lbl.textContent = occupant.label;
          placed.appendChild(img);
          placed.appendChild(lbl);
          slotEl.appendChild(placed);
          if (captionEl) slotEl.appendChild(captionEl);
        }
      } else {
        slotEl.classList.remove('is-filled');
        slotEl.classList.toggle('is-active-slot', isCurrentActive);
        slotEl.classList.toggle('is-locked-slot', !isCurrentActive);
        slotEl.classList.toggle('is-ready-target', isCurrentActive && Boolean(selectedUid || dragSession));
      }
    });

    els.bridgeZone.classList.toggle('is-complete', gameState.status === 'won');
  }

  // ==================== PLACEMENT & OUTCOMES ====================
  function attemptPlace(uid, slotIndex) {
    if (!gameState || gameState.status !== 'playing' || paused || isAnimating) return;

    const result = Core.placeStone(gameState, uid, slotIndex);
    if (result.outcome === 'ignored') return;

    selectedUid = null;
    isAnimating = true;

    if (result.outcome === 'wrong-lost') {
      const sourceBtn = els.screenGame.querySelector(`.stone-card[data-uid="${uid}"]`);
      if (sourceBtn) sourceBtn.classList.add('is-wrong-flash');

      // Place the wrong stone visually in the active slot first, then shake -> fall -> sink!
      let wrongStoneEl = null;
      const targetSlot = els.bridgeSlots.querySelector(`.bridge-slot[data-slot-index="${result.slotIndex}"]`);
      if (targetSlot) {
        targetSlot.classList.add('is-wrong-slot');
        Array.from(targetSlot.children).forEach((child) => {
          if (!child.classList.contains('bridge-slot-caption')) child.remove();
        });
        wrongStoneEl = document.createElement('div');
        wrongStoneEl.className = 'bridge-stone-wrong';
        const img = document.createElement('img');
        img.className = 'stone-img';
        img.src = '../7-steps-assets/main-game-page/stone.webp?v=2';
        img.alt = '';
        const lbl = document.createElement('span');
        lbl.className = 'stone-label' + (result.stone.label.length >= 20 ? ' is-xlong' : result.stone.label.length >= 15 ? ' is-long' : '');
        lbl.textContent = result.stone.label;
        wrongStoneEl.appendChild(img);
        wrongStoneEl.appendChild(lbl);
        targetSlot.appendChild(wrongStoneEl);
      }

      syncUI();
      animateHeroDrownAtSlot(result.actor, result.slotIndex, wrongStoneEl, () => {
        isAnimating = false;
        handleRunOutcome();
      });
      return;
    }

    if (result.outcome === 'placed') {
      if (Audio) Audio.playPlaceCorrect(result.placedCount);
      syncUI();
      animateHeroJumpToSlot(result.actor, result.slotIndex, 0, () => {
        isAnimating = false;
        syncUI();
      });
      return;
    }

    if (result.outcome === 'won') {
      if (Audio) Audio.playPlaceCorrect(Core.TOTAL_BRIDGE_SLOTS);
      syncUI();

      // Both heroes jump onto the center 7th stone (Slot 4) to reunite!
      let landedCount = 0;
      const onHeroLanded = () => {
        landedCount += 1;
        if (landedCount === 2) {
          els.heroesLayer.classList.add('is-reunited');
          if (Audio) Audio.playWin();
          scheduleTimeout(() => {
            isAnimating = false;
            handleRunOutcome();
          }, 1250);
        }
      };

      animateHeroJumpToSlot('rahim', result.slotIndex, -2.2, onHeroLanded);
      animateHeroJumpToSlot('ram', result.slotIndex, 2.2, onHeroLanded);
    }
  }

  function handleRunOutcome() {
    if (!gameState) return;
    const usedSeconds = Math.min(gameState.timerSeconds, Math.max(1, Math.round(gameState.elapsedSeconds)));
    const placedCount = gameState.placedTermIds.length;

    if (gameState.status === 'won') {
      const winRes = Core.recordCampaignWin(campaign, gameState.elapsedSeconds);
      if (winRes.nextScreen === 'level-hub') {
        openLevelHub(winRes.streak - 1);
      } else if (winRes.nextScreen === 'level-cleared') {
        if (els.clearedAvgSeconds) {
          els.clearedAvgSeconds.textContent = `${winRes.level2TimerSeconds}s`;
        }
        showScreen(els.screenLevelCleared);
      } else if (winRes.nextScreen === 'target-missed') {
        showScreen(els.screenTargetMissed);
      } else if (winRes.nextScreen === 'mission-complete') {
        if (winRes.starAwarded) {
          saveStars(campaign.starsEarned, campaign.lastStarDate);
        }
        if (els.missionStarWrap) {
          els.missionStarWrap.hidden = !winRes.starAwarded;
        }
        showScreen(els.screenMissionComplete);
      }
      return;
    }

    // Wrong Answer (Page 5) or Time's Up (Page 6) -> reset streak to 0/3!
    const isLevel2 = gameState.level === 2;
    Core.recordCampaignLoss(campaign);
    if (gameState.loseReason === 'wrong-stone') {
      if (els.wrongBgImg) {
        els.wrongBgImg.src = isLevel2
          ? '../7-steps-assets/page-5/level-2-wrong-answer-bg.webp?v=2'
          : '../7-steps-assets/page-5/page-5-bg.webp';
      }
      if (els.wrongTimeTaken) els.wrongTimeTaken.textContent = Core.formatTime(usedSeconds);
      if (els.wrongRightAnswers) els.wrongRightAnswers.textContent = `${placedCount} / ${Core.TOTAL_BRIDGE_SLOTS}`;
      showScreen(els.screenWrong);
    } else {
      if (els.timeoutBgImg) {
        els.timeoutBgImg.src = isLevel2
          ? '../7-steps-assets/page-6/level-2-time-up-bg.webp?v=2'
          : '../7-steps-assets/page-6/page-6-bg.webp';
      }
      if (els.timeoutTimeTaken) els.timeoutTimeTaken.textContent = Core.formatTime(gameState.timerSeconds);
      if (els.timeoutRightAnswers) els.timeoutRightAnswers.textContent = `${placedCount} / ${Core.TOTAL_BRIDGE_SLOTS}`;
      showScreen(els.screenTimeout);
    }
  }

  // ==================== DRAG & DROP + TAP-TO-SELECT ====================
  function getStagePoint(clientX, clientY) {
    const rect = els.stage.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  function findHoveredActiveSlot(clientX, clientY) {
    const activeSlot = els.bridgeSlots.querySelector('.bridge-slot.is-active-slot');
    if (!activeSlot) return null;

    const r = activeSlot.getBoundingClientRect();
    // Generous hit area around the single active slot for smooth mobile drops
    const padX = r.width * 0.45;
    const padY = r.height * 0.65;
    if (
      clientX >= r.left - padX &&
      clientX <= r.right + padX &&
      clientY >= r.top - padY &&
      clientY <= r.bottom + padY
    ) {
      return activeSlot;
    }
    return null;
  }

  function clearDropHover() {
    els.bridgeSlots.querySelectorAll('.bridge-slot.is-drop-hover').forEach((el) => {
      el.classList.remove('is-drop-hover');
    });
  }

  function createDragGhost(stoneBtn) {
    const rect = stoneBtn.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.innerHTML = stoneBtn.innerHTML;
    els.dragLayer.appendChild(ghost);
    return ghost;
  }

  function onStonePointerDown(e) {
    if (paused || isAnimating || !gameState || gameState.status !== 'playing') return;
    if (e.button !== undefined && e.button !== 0) return;
    const stoneBtn = e.target.closest('.stone-card');
    if (!stoneBtn || stoneBtn.disabled) return;

    const uid = stoneBtn.dataset.uid;
    const stone = Core.findStoneByUid(gameState, uid);
    if (!stone || stone.state !== 'available') return;

    if (Audio) Audio.unlock();
    e.preventDefault();

    dragSession = {
      pointerId: e.pointerId,
      uid: uid,
      sourceBtn: stoneBtn,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      ghost: null,
      hoveredSlot: null
    };
  }

  function onWindowPointerMove(e) {
    if (!dragSession || e.pointerId !== dragSession.pointerId) return;

    const dist = Math.hypot(e.clientX - dragSession.startX, e.clientY - dragSession.startY);
    if (!dragSession.moved && dist >= 8) {
      dragSession.moved = true;
      dragSession.ghost = createDragGhost(dragSession.sourceBtn);
      dragSession.sourceBtn.classList.add('is-dragging-source');
      if (Audio) Audio.playPickup();
      syncUI();
    }

    if (!dragSession.moved || !dragSession.ghost) return;

    const pt = getStagePoint(e.clientX, e.clientY);
    dragSession.ghost.style.left = `${pt.x}px`;
    dragSession.ghost.style.top = `${pt.y}px`;

    clearDropHover();
    const hovered = findHoveredActiveSlot(e.clientX, e.clientY);
    dragSession.hoveredSlot = hovered;
    if (hovered) {
      hovered.classList.add('is-drop-hover');
    }
  }

  function finishDragSession(e, cancelled) {
    if (!dragSession || (e && e.pointerId !== dragSession.pointerId)) return;
    const session = dragSession;
    dragSession = null;

    clearDropHover();
    session.sourceBtn.classList.remove('is-dragging-source');
    if (session.ghost && session.ghost.parentNode) {
      session.ghost.parentNode.removeChild(session.ghost);
    }

    if (cancelled) {
      syncUI();
      return;
    }

    if (session.moved) {
      const targetSlot = session.hoveredSlot || (e ? findHoveredActiveSlot(e.clientX, e.clientY) : null);
      if (targetSlot) {
        attemptPlace(session.uid, Number(targetSlot.dataset.slotIndex));
      } else {
        syncUI();
      }
      return;
    }

    // Tap-to-select / double-tap-to-place into the single active slot
    if (selectedUid === session.uid) {
      attemptPlace(session.uid);
    } else {
      selectedUid = session.uid;
      if (Audio) Audio.playTap();
      syncUI();
    }
  }

  function onBridgeClick(e) {
    if (paused || isAnimating || !gameState || gameState.status !== 'playing') return;
    const slotEl = e.target.closest('.bridge-slot.is-active-slot');
    if (!slotEl || !selectedUid) return;
    attemptPlace(selectedUid, Number(slotEl.dataset.slotIndex));
  }

  // Prevent iOS Safari scroll/rubber-band while dragging
  window.addEventListener('touchmove', (e) => {
    if (dragSession) {
      e.preventDefault();
    }
  }, { passive: false });

  // ==================== GAME LOOP ====================
  function startNewRun() {
    clearAllTimeouts();
    runCounter += 1;
    paused = false;
    isAnimating = false;
    selectedUid = null;
    dragSession = null;
    lastUrgentSecond = -1;
    els.dragLayer.innerHTML = '';

    const timerSeconds = Core.getLevelTimerSeconds(campaign);
    gameState = Core.createGameState({ level: campaign.level, timerSeconds: timerSeconds });
    renderBank(els.bankLeft, gameState.stones.left);
    renderBank(els.bankRight, gameState.stones.right);
    renderBridgeSlots();
    resetHeroesToBanks();
    syncUI();

    showScreen(els.screenGame);
    lastFrameTime = performance.now();
    if (!rafId) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function loop(nowMs) {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (nowMs - lastFrameTime) / 1000));
    lastFrameTime = nowMs;

    if (!els.screenGame.classList.contains('is-active')) return;
    if (document.hidden) return;

    renderRiver(nowMs / 1000);

    if (gameState && gameState.status === 'playing' && !paused && !isAnimating) {
      const prevSec = Math.ceil(gameState.remainingSeconds);
      const res = Core.tickTimer(gameState, dt);
      const nextSec = Math.ceil(gameState.remainingSeconds);

      if (nextSec !== prevSec) {
        els.timerReadout.textContent = Core.formatTime(gameState.remainingSeconds);
        els.timerPanelWrap.classList.toggle('is-urgent', gameState.remainingSeconds <= 15);
        if (nextSec <= 10 && nextSec > 0 && nextSec !== lastUrgentSecond) {
          lastUrgentSecond = nextSec;
          if (Audio) Audio.playTick();
        }
      }

      if (res.timedOut) {
        if (Audio) Audio.playWrong();
        syncUI();
        handleRunOutcome();
      }
    }
  }

  // ==================== EVENT WIRING ====================
  function bindEvents() {
    if (els.btnGlobalClose) {
      els.btnGlobalClose.addEventListener('click', navigateBack);
    }
    els.btnTitleNext.addEventListener('click', () => {
      if (Audio) {
        Audio.unlock();
        Audio.playTap();
      }
      requestAppFullscreen();
      openDemoScreen('level-hub');
    });

    els.btnDemoBack.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      if (demoSlideIndex > 0) {
        renderDemoSlide(demoSlideIndex - 1);
      } else if (demoReturnTarget === 'level-hub-return') {
        openLevelHub(-1);
      } else {
        showScreen(els.screenTitle);
      }
    });

    els.btnDemoContinue.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      if (demoSlideIndex < DEMO_SLIDES.length - 1) {
        renderDemoSlide(demoSlideIndex + 1);
      } else {
        openLevelHub(-1);
      }
    });

    // Touch swipe left/right on demo slides
    if (els.screenDemo) {
      els.screenDemo.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        demoSwipeStartX = e.clientX;
      });
      els.screenDemo.addEventListener('pointerup', (e) => {
        if (demoSwipeStartX === null) return;
        const dx = e.clientX - demoSwipeStartX;
        demoSwipeStartX = null;
        if (Math.abs(dx) < 42) return;
        if (Audio) Audio.playTap();
        if (dx < 0) {
          if (demoSlideIndex < DEMO_SLIDES.length - 1) renderDemoSlide(demoSlideIndex + 1);
          else openLevelHub(-1);
        } else if (demoSlideIndex > 0) {
          renderDemoSlide(demoSlideIndex - 1);
        }
      });
    }

    els.btnHubDemo.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      openDemoScreen('level-hub-return');
    });

    els.btnHubPlay.addEventListener('click', () => {
      if (Audio) {
        Audio.unlock();
        Audio.playTap();
      }
      startNewRun();
    });

    els.btnWrongTryAgain.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      openLevelHub(-1);
    });

    els.btnTimeoutTryAgain.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      openLevelHub(-1);
    });

    els.btnTargetMissedTryAgain.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      openLevelHub(-1);
    });

    els.btnNextLevel.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      Core.advanceToLevel2(campaign);
      openLevelHub(-1);
    });

    els.btnMissionHome.addEventListener('click', navigateBack);

    els.btnMissionPlayAgain.addEventListener('click', () => {
      if (Audio) Audio.playTap();
      Core.resetCampaign(campaign);
      openLevelHub(-1);
    });

    [els.btnFullscreen, els.btnFullscreenTitle, els.btnFullscreenDemo, els.btnFullscreenHub].forEach((btn) => {
      if (btn) btn.addEventListener('click', toggleFullscreen);
    });
    document.addEventListener('fullscreenchange', syncFullscreenUI);
    document.addEventListener('webkitfullscreenchange', syncFullscreenUI);

    els.bankLeft.addEventListener('pointerdown', onStonePointerDown);
    els.bankRight.addEventListener('pointerdown', onStonePointerDown);
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', (e) => finishDragSession(e, false));
    window.addEventListener('pointercancel', (e) => finishDragSession(e, true));

    els.bridgeSlots.addEventListener('click', onBridgeClick);
    els.bridgeSlots.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onBridgeClick(e);
      }
    });

    els.screenGame.addEventListener('click', (e) => {
      if (!selectedUid) return;
      if (e.target.closest('.stone-card') || e.target.closest('.bridge-slot')) return;
      selectedUid = null;
      syncUI();
    });
  }

  // ==================== INIT ====================
  syncFullscreenUI();
  syncReturnLabels();
  bindEvents();
  preloadAllImages().then(() => {
    showScreen(els.screenTitle);
  });
})();
