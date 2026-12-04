(function () {
  'use strict';

  var Core = window.StartUpExpressCore;
  if (!Core) {
    console.error('StartUpExpressCore missing');
    return;
  }

  var ASSET_BASE = '../start-up-express-assets/';
  var STORAGE_STARS_KEY = 'sue_daily_stars_v1';
  var STORAGE_DEMO_SEEN_KEY = 'sue_demo_seen_v1';
  var WORLD_VIEW_W = 540;
  var TRAIN_SCREEN_Y_FRAC = 0.74;

  function triggerHaptic(kind) {
    try {
      if (!navigator || typeof navigator.vibrate !== 'function') return;
      if (kind === 'switch') navigator.vibrate(12);
      else if (kind === 'correct') navigator.vibrate([18, 28, 24]);
      else if (kind === 'wrong') navigator.vibrate([46, 32, 68]);
    } catch (_) { }
  }

  function getTrainLayout() {
    return {
      carWidthWorld: 142,
      engineTailOffset: 118,
      carSpacing: 130
    };
  }

  var dom = {
    stage: document.getElementById('game-stage'),
    btnClose: document.getElementById('btn-close'),
    btnFullscreen: document.getElementById('btn-fullscreen'),

    screenSplash: document.getElementById('screen-splash'),
    splashLoader: document.getElementById('splash-loader'),
    splashLoaderPct: document.getElementById('splash-loader-pct'),
    splashLoaderFill: document.getElementById('splash-loader-fill'),
    btnSplashNext: document.getElementById('btn-splash-next'),

    screenDemo: document.getElementById('screen-demo'),
    demoBgImg: document.getElementById('demo-bg-img'),
    demoBadgeText: document.getElementById('demo-badge-text'),
    btnDemoNext: document.getElementById('btn-demo-next'),

    screenSpeed: document.getElementById('screen-speed'),
    speedOptions: document.querySelectorAll('.speed-option'),
    btnSpeedPlay: document.getElementById('btn-speed-play'),
    btnSpeedDemo: document.getElementById('btn-speed-demo'),

    screenPlay: document.getElementById('screen-play'),
    canvas: document.getElementById('track-canvas'),
    touchFlashLeft: document.getElementById('touch-flash-left'),
    touchFlashRight: document.getElementById('touch-flash-right'),
    collectedTray: document.getElementById('collected-tray'),
    hintToast: document.getElementById('hint-toast'),

    startOverlay: document.getElementById('start-overlay'),
    btnStartGo: document.getElementById('btn-start-go'),

    popupCorrect: document.getElementById('popup-correct'),
    popupCorrectCount: document.getElementById('popup-correct-count'),

    popupDupBackdrop: document.getElementById('popup-dup-backdrop'),
    popupDupProc: document.getElementById('popup-dup-proc'),
    popupDupDiff: document.getElementById('popup-dup-diff'),

    popupGameoverBackdrop: document.getElementById('popup-gameover-backdrop'),
    btnGameoverHome: document.getElementById('btn-gameover-home'),
    btnGameoverRetry: document.getElementById('btn-gameover-retry'),

    screenComplete: document.getElementById('screen-complete'),
    completeBgImg: document.getElementById('complete-bg-img'),
    completeStarStage: document.getElementById('complete-star-stage'),
    completeStarsRow: document.getElementById('complete-stars-row'),
    completeStarEmblem: document.getElementById('complete-star-emblem'),
    completeTodayBox: document.getElementById('complete-today-box'),
    completeTodayVal: document.getElementById('complete-today-val'),
    btnCompletePrimary: document.getElementById('btn-complete-primary'),
    completePrimaryImg: document.getElementById('complete-primary-img'),
    btnCompleteHome: document.getElementById('btn-complete-home')
  };

  var ctx = dom.canvas.getContext('2d');

  // ==================== AUDIO ENGINE (WEB AUDIO BGM CROSSFADE + SFX) ====================
  var Sfx = (function () {
    var AUDIO_BASE = ASSET_BASE + 'audio/';
    var BGM_LEVELS = { menu: 0.36, game: 0.32 };
    var SFX_SPECS = {
      correct: { file: 'trainCorrect.mp3', vol: 0.96 },
      wrong: { file: 'wronganswer.mp3', vol: 0.96 },
      star: { file: 'Starachivement.mp3', vol: 0.98 },
      start: { file: 'Trainstartbutton.mp3', vol: 0.96 }
    };
    var BGM_SPECS = {
      menu: 'MenuBGM.mp3',
      game: 'GameBGM.mp3'
    };

    var audioCtx = null;
    var muted = false;
    var unlocked = false;
    var activeBgm = null; // 'menu' | 'game'
    var rawBuffers = {};
    var decodedBuffers = {};
    var bgmNodes = {}; // key -> { source, gain }
    var bgmMasterGain = null;
    var duckTimerId = null;
    var sfxDucking = false;
    var hiddenPaused = false;
    var htmlFadeRaf = null;

    var htmlBgm = {
      menu: makeAudioEl(AUDIO_BASE + BGM_SPECS.menu, true),
      game: makeAudioEl(AUDIO_BASE + BGM_SPECS.game, true)
    };
    var htmlSfx = {
      correct: makeAudioEl(AUDIO_BASE + SFX_SPECS.correct.file, false, SFX_SPECS.correct.vol),
      wrong: makeAudioEl(AUDIO_BASE + SFX_SPECS.wrong.file, false, SFX_SPECS.wrong.vol),
      star: makeAudioEl(AUDIO_BASE + SFX_SPECS.star.file, false, SFX_SPECS.star.vol),
      start: makeAudioEl(AUDIO_BASE + SFX_SPECS.start.file, false, SFX_SPECS.start.vol)
    };

    function makeAudioEl(src, loop, vol) {
      var a = new Audio(src);
      a.loop = Boolean(loop);
      a.preload = 'auto';
      a.volume = loop ? 0 : (vol || 0.95);
      return a;
    }

    function fetchRaw(key, url) {
      if (rawBuffers[key]) return Promise.resolve(rawBuffers[key]);
      return fetch(url)
        .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
        .then(function (ab) {
          if (ab) rawBuffers[key] = ab;
          return ab;
        })
        .catch(function () { return null; });
    }

    function ensureDecoded(key, url) {
      if (decodedBuffers[key] || !audioCtx) return Promise.resolve(decodedBuffers[key] || null);
      return fetchRaw(key, url).then(function (ab) {
        if (!ab || !audioCtx) return null;
        if (decodedBuffers[key]) return decodedBuffers[key];
        return audioCtx.decodeAudioData(ab.slice(0))
          .then(function (buf) {
            decodedBuffers[key] = buf;
            return buf;
          })
          .catch(function () { return null; });
      });
    }

    function preloadAll(onEachDone) {
      var list = [];
      Object.keys(BGM_SPECS).forEach(function (k) {
        list.push(fetchRaw('bgm_' + k, AUDIO_BASE + BGM_SPECS[k]).then(function () {
          if (onEachDone) onEachDone();
        }));
      });
      Object.keys(SFX_SPECS).forEach(function (k) {
        list.push(fetchRaw('sfx_' + k, AUDIO_BASE + SFX_SPECS[k].file).then(function () {
          if (onEachDone) onEachDone();
        }));
      });
      return Promise.all(list);
    }

    function ensureCtx() {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          try { audioCtx = new AC(); } catch (_) { }
        }
      }
      if (audioCtx && !bgmMasterGain) {
        bgmMasterGain = audioCtx.createGain();
        bgmMasterGain.gain.value = muted ? 0 : 1;
        bgmMasterGain.connect(audioCtx.destination);
      }
      if (audioCtx && audioCtx.state === 'suspended' && !hiddenPaused) {
        audioCtx.resume().catch(function () { });
      }
      return audioCtx;
    }

    function buildCurve(fromVal, toVal, steps) {
      var n = steps || 32;
      var arr = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        var t = i / (n - 1);
        // Smooth S-curve / equal-power feel
        var ease = t * t * (3 - 2 * t);
        arr[i] = fromVal + (toVal - fromVal) * ease;
      }
      return arr;
    }

    function ensureWebBgmNode(key) {
      var buf = decodedBuffers['bgm_' + key];
      if (!buf || !audioCtx || !bgmMasterGain) return null;
      if (bgmNodes[key] && bgmNodes[key].source) return bgmNodes[key];

      var src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      var gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0, audioCtx.currentTime);
      src.connect(gain);
      gain.connect(bgmMasterGain);
      src.start(0);
      bgmNodes[key] = { source: src, gain: gain };
      return bgmNodes[key];
    }

    function stopHtmlFade() {
      if (htmlFadeRaf) {
        cancelAnimationFrame(htmlFadeRaf);
        htmlFadeRaf = null;
      }
    }

    function pauseHtmlBgm(key) {
      var a = htmlBgm[key];
      if (a && !a.paused) {
        a.volume = 0;
        a.pause();
      }
    }

    function fadeHtmlFallback(durMs) {
      stopHtmlFade();
      var dur = Math.max(180, durMs || 1100);
      var startTs = performance.now();
      var startVols = { menu: htmlBgm.menu.volume, game: htmlBgm.game.volume };
      var targetVols = {
        menu: (!muted && !hiddenPaused && activeBgm === 'menu' && !decodedBuffers.bgm_menu)
          ? BGM_LEVELS.menu * (sfxDucking ? 0.28 : 1) : 0,
        game: (!muted && !hiddenPaused && activeBgm === 'game' && !decodedBuffers.bgm_game)
          ? BGM_LEVELS.game * (sfxDucking ? 0.28 : 1) : 0
      };

      ['menu', 'game'].forEach(function (k) {
        if (targetVols[k] > 0 && htmlBgm[k].paused) {
          htmlBgm[k].play().catch(function () { });
        }
      });

      function tick(now) {
        var t = Math.min(1, (now - startTs) / dur);
        var ease = t * t * (3 - 2 * t);
        ['menu', 'game'].forEach(function (k) {
          var v = startVols[k] + (targetVols[k] - startVols[k]) * ease;
          htmlBgm[k].volume = Math.max(0, Math.min(1, v));
        });
        if (t < 1) {
          htmlFadeRaf = requestAnimationFrame(tick);
        } else {
          htmlFadeRaf = null;
          ['menu', 'game'].forEach(function (k) {
            if (targetVols[k] === 0 && !htmlBgm[k].paused) htmlBgm[k].pause();
          });
        }
      }
      htmlFadeRaf = requestAnimationFrame(tick);
    }

    function crossfadeBgm(durMs) {
      if (!unlocked) return;
      var fadeSec = Math.max(0.18, (durMs || 1150) / 1000);
      var ac = ensureCtx();

      if (ac) {
        ['menu', 'game'].forEach(function (k) {
          var isTarget = !muted && !hiddenPaused && activeBgm === k;
          var targetGain = isTarget ? BGM_LEVELS[k] : 0;

          if (decodedBuffers['bgm_' + k]) {
            // Stop HTML fallback for this track if running
            pauseHtmlBgm(k);
            var node = ensureWebBgmNode(k);
            if (node) {
              var g = node.gain.gain;
              var now = ac.currentTime;
              var curVal = g.value;
              try {
                g.cancelScheduledValues(now);
                g.setValueAtTime(curVal, now);
                g.setValueCurveAtTime(buildCurve(curVal, targetGain, 28), now, fadeSec);
              } catch (_) {
                g.linearRampToValueAtTime(targetGain, now + fadeSec);
              }
            }
          } else {
            ensureDecoded('bgm_' + k, AUDIO_BASE + BGM_SPECS[k]).then(function (buf) {
              if (!buf || hiddenPaused) return;
              // Seamlessly transition from HTML fallback (if playing) to Web Audio buffer
              crossfadeBgm(500);
            });
          }
        });
      }

      // Run HTML5 fallback fade for any BGM track still decoding
      if (!decodedBuffers.bgm_menu || !decodedBuffers.bgm_game) {
        fadeHtmlFallback(durMs);
      } else {
        stopHtmlFade();
        pauseHtmlBgm('menu');
        pauseHtmlBgm('game');
      }
    }

    function duckBgmFor(durationMs) {
      if (muted || hiddenPaused) return;
      if (duckTimerId) {
        clearTimeout(duckTimerId);
        duckTimerId = null;
      }
      sfxDucking = true;
      if (audioCtx && bgmMasterGain) {
        var now = audioCtx.currentTime;
        var g = bgmMasterGain.gain;
        try {
          g.cancelScheduledValues(now);
          g.setValueAtTime(g.value, now);
          g.linearRampToValueAtTime(0.28, now + 0.14);
        } catch (_) { }
      } else {
        fadeHtmlFallback(140);
      }

      duckTimerId = setTimeout(function () {
        duckTimerId = null;
        sfxDucking = false;
        if (muted || hiddenPaused) return;
        if (audioCtx && bgmMasterGain) {
          var now2 = audioCtx.currentTime;
          var g2 = bgmMasterGain.gain;
          try {
            g2.cancelScheduledValues(now2);
            g2.setValueAtTime(g2.value, now2);
            g2.linearRampToValueAtTime(1.0, now2 + 0.65);
          } catch (_) { }
        } else {
          fadeHtmlFallback(650);
        }
      }, Math.max(600, durationMs || 1100));
    }

    function playMp3Sfx(key) {
      if (muted || hiddenPaused) return;
      var spec = SFX_SPECS[key];
      if (!spec) return;
      var ac = ensureCtx();

      if (ac && decodedBuffers['sfx_' + key]) {
        try {
          var buf = decodedBuffers['sfx_' + key];
          duckBgmFor(Math.round((buf.duration || 1.0) * 1000) + 120);
          var src = ac.createBufferSource();
          src.buffer = buf;
          var gain = ac.createGain();
          gain.gain.value = spec.vol;
          src.connect(gain);
          gain.connect(ac.destination);
          src.start(0);
          return;
        } catch (_) { }
      }

      // HTML5 fallback if Web Audio buffer is still decoding
      var a = htmlSfx[key];
      if (a) {
        try {
          duckBgmFor(1100);
          a.currentTime = 0;
          a.volume = spec.vol;
          a.play().catch(function () { });
        } catch (_) { }
      }
    }

    function tone(freq, type, startOffset, duration, peakGain, endFreq) {
      if (muted || hiddenPaused) return;
      var ac = ensureCtx();
      if (!ac) return;
      var now = ac.currentTime + (startOffset || 0);
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peakGain || 0.14, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    document.addEventListener('visibilitychange', function () {
      hiddenPaused = document.hidden;
      if (hiddenPaused) {
        pauseHtmlBgm('menu');
        pauseHtmlBgm('game');
        if (audioCtx && audioCtx.state === 'running') {
          audioCtx.suspend().catch(function () { });
        }
      } else if (unlocked) {
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(function () { });
        }
        crossfadeBgm(750);
      }
    });

    return {
      preload: preloadAll,
      unlock: function () {
        var ac = ensureCtx();
        if (!unlocked) {
          unlocked = true;
          Object.keys(BGM_SPECS).forEach(function (k) {
            ensureDecoded('bgm_' + k, AUDIO_BASE + BGM_SPECS[k]);
          });
          Object.keys(SFX_SPECS).forEach(function (k) {
            ensureDecoded('sfx_' + k, AUDIO_BASE + SFX_SPECS[k].file);
          });
          // Prime HTML SFX elements silently on first gesture
          Object.keys(htmlSfx).forEach(function (k) {
            var el = htmlSfx[k];
            var pv = el.volume;
            el.volume = 0;
            var pr = el.play();
            if (pr && typeof pr.then === 'function') {
              pr.then(function () { el.pause(); el.currentTime = 0; el.volume = pv; })
                .catch(function () { el.volume = pv; });
            } else {
              el.pause(); el.currentTime = 0; el.volume = pv;
            }
          });
          if (activeBgm) {
            crossfadeBgm(950);
          }
        } else if (ac && ac.state === 'suspended') {
          ac.resume().catch(function () { });
        }
      },
      switchBgm: function (name, fadeMs) {
        if (name !== 'menu' && name !== 'game') return;
        if (activeBgm === name) {
          // Ensure it's playing if unlocked
          if (unlocked && !muted && !hiddenPaused) {
            var node = bgmNodes[name];
            var htmlPlaying = htmlBgm[name] && !htmlBgm[name].paused;
            if (!node && !htmlPlaying) crossfadeBgm(fadeMs || 950);
          }
          return;
        }
        activeBgm = name;
        if (unlocked) {
          crossfadeBgm(fadeMs !== undefined ? fadeMs : 1150);
        }
      },
      isMuted: function () { return muted; },
      toggleMute: function () {
        muted = !muted;
        return muted;
      },
      click: function () {
        tone(520, 'triangle', 0, 0.07, 0.09, 740);
      },
      startHorn: function () {
        playMp3Sfx('start');
      },
      switchTrack: function (dir) {
        // Tactile pneumatic rail-switch clack subtly pitch-shifted by Left / Center / Right
        var base = dir < 0 ? 255 : (dir > 0 ? 315 : 220);
        tone(base, 'triangle', 0, 0.045, 0.055, base * 0.65);
        tone(base * 2.35, 'sine', 0.015, 0.065, 0.045, base * 2.8);
      },
      collectNew: function (streak) {
        playMp3Sfx('correct');
        if (streak && streak > 1) {
          var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
          var freq = scale[Math.min(scale.length - 1, streak - 2)];
          tone(freq, 'sine', 0.06, 0.22, 0.055, freq * 1.12);
        }
      },
      bayPass: function () {
        tone(880, 'sine', 0, 0.06, 0.025, 1180);
      },
      collectWrong: function () {
        playMp3Sfx('wrong');
      },
      starReward: function () {
        playMp3Sfx('star');
      },
      completeChime: function () {
        var notes = [523.25, 659.25, 783.99, 1046.5];
        for (var i = 0; i < notes.length; i++) {
          tone(notes[i], 'triangle', i * 0.11, 0.34, 0.13);
        }
      }
    };
  })();

  function hasSeenDemo() {
    try {
      return localStorage.getItem(STORAGE_DEMO_SEEN_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function markDemoSeen() {
    try {
      localStorage.setItem(STORAGE_DEMO_SEEN_KEY, '1');
    } catch (_) { }
  }

  // ==================== DAILY STARS STORAGE ====================
  function todayKey() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function loadDailyStars() {
    try {
      var raw = localStorage.getItem(STORAGE_STARS_KEY);
      if (!raw) return 0;
      var parsed = JSON.parse(raw);
      if (parsed && parsed.date === todayKey()) {
        return Math.max(0, Math.min(Core.DAILY_STAR_CAP, Number(parsed.stars) || 0));
      }
    } catch (_) { }
    return 0;
  }

  function saveDailyStars(total) {
    try {
      localStorage.setItem(STORAGE_STARS_KEY, JSON.stringify({
        date: todayKey(),
        stars: Math.max(0, Math.min(Core.DAILY_STAR_CAP, total))
      }));
    } catch (_) { }
  }

  // ==================== SPRITE PRELOAD ====================
  var sprites = {
    engine: loadImg(ASSET_BASE + 'page-4/engine.webp'),
    compartment: loadImg(ASSET_BASE + 'page-4/compartment.webp'),
    tunnel: loadImg(ASSET_BASE + 'page-4/tunnel.webp'),
    bgEls: [
      { img: loadImg(ASSET_BASE + 'page-4/bg-element-3.webp'), w: 68 },
      { img: loadImg(ASSET_BASE + 'page-4/bg-element-4.webp'), w: 72 },
      { img: loadImg(ASSET_BASE + 'page-4/bg-element-5.webp'), w: 74 },
      { img: loadImg(ASSET_BASE + 'page-4/bg-element-7.webp'), w: 78 },
      { img: loadImg(ASSET_BASE + 'page-4/bg-element-8.webp'), w: 70 },
      { img: loadImg(ASSET_BASE + 'page-4/bg-element-9.webp'), w: 68 },
      { img: loadImg(ASSET_BASE + 'page-4/bg-element-10.webp'), w: 62 }
    ]
  };
  var cardFontCache = {};
  var steamPuffSprite = null;

  function loadImg(src) {
    var img = new Image();
    img.src = src;
    return img;
  }

  // ==================== APP STATE ====================
  var app = {
    screen: 'splash',
    demoStep: 1, // 1..4
    selectedSpeed: 'slow',
    controlMode: 'touch',
    world: null,
    running: false,
    pausedForPopup: false,
    lastCompletion: null,
    correctBannerTimer: null,
    dupPopupTimer: null,
    toastTimer: null,
    dupDelayTimer: null,
    completeTransitionTimer: null
  };

  var view = {
    width: 360,
    height: 640,
    dpr: 1,
    scale: 1,
    camX: 0,
    time: 0,
    steam: [],
    steamCooldown: 0,
    sparks: [],
    confetti: [],
    bloomRings: [],
    detachedCars: [],
    attachAnim: null,
    callouts: [],
    bloomFlash: 0,
    wrongFlash: 0,
    shakeTime: 0,
    gridGreenFlash: 0,
    gridRedFlash: 0,
    switchPulse: 0,
    switchLockFlash: 0,
    couplePulse: 0,
    bayScanFlash: 0,
    steerGlow: 0,
    curveSparkCd: 0,
    correctStreak: 0,
    firstCueAlpha: 1,
    hasSteeredOnce: false,
    motes: []
  };

  var lastTs = performance.now();

  function showScreen(name) {
    app.screen = name;
    dom.screenSplash.classList.toggle('is-active', name === 'splash');
    dom.screenDemo.classList.toggle('is-active', name === 'demo');
    dom.screenSpeed.classList.toggle('is-active', name === 'speed');
    dom.screenPlay.classList.toggle('is-active', name === 'play');
    dom.screenComplete.classList.toggle('is-active', name === 'complete');

    if (name === 'play') {
      resizeCanvas();
      Sfx.switchBgm(app.running ? 'game' : 'menu', 1200);
    } else if (name === 'complete') {
      Sfx.switchBgm('menu', 1350);
    } else {
      Sfx.switchBgm('menu', 1200);
    }
  }

  var DEMO_ASSETS = {
    1: 'page-2/page-2-1-bg.webp?v=2',
    2: 'page-2/page-2-2-bg.webp?v=2',
    3: 'page-2/page-2-3.gif',
    4: 'page-2/page-2-4-bg.webp?v=2'
  };

  function updateDemoStep(step) {
    app.demoStep = Math.max(1, Math.min(4, step));
    dom.demoBgImg.src = ASSET_BASE + (DEMO_ASSETS[app.demoStep] || DEMO_ASSETS[1]);
    dom.demoBadgeText.textContent = app.demoStep + '/4';
  }

  function selectSpeed(speedId) {
    var mode = Core.getSpeedMode(speedId);
    app.selectedSpeed = mode.id;
    for (var i = 0; i < dom.speedOptions.length; i++) {
      var btn = dom.speedOptions[i];
      var active = btn.getAttribute('data-speed') === mode.id;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    }
  }

  function setControlMode(_mode, showToast) {
    app.controlMode = 'touch';

    if (showToast) {
      dom.hintToast.textContent = 'Tap Left / Right half \u00B7 Tap again for Straight';
      dom.hintToast.classList.add('is-visible');
      if (app.toastTimer) clearTimeout(app.toastTimer);
      app.toastTimer = setTimeout(function () {
        dom.hintToast.classList.remove('is-visible');
      }, 2400);
    }
  }

  function flashTouchSide(dir) {
    var el = dir < 0 ? dom.touchFlashLeft : dom.touchFlashRight;
    if (!el) return;
    el.classList.remove('is-flashing');
    void el.offsetWidth;
    el.classList.add('is-flashing');
    setTimeout(function () {
      el.classList.remove('is-flashing');
    }, 140);
  }

  var traySlots = [];

  function initCollectedTray() {
    if (!dom.collectedTray) return;
    dom.collectedTray.innerHTML = '';
    traySlots = [];
    for (var i = 0; i < Core.TOTAL_PROCEDURES; i++) {
      var slot = document.createElement('div');
      slot.className = 'ref-slot';
      var img = document.createElement('img');
      img.className = 'ref-slot-img';
      img.alt = '';
      slot.appendChild(img);
      dom.collectedTray.appendChild(slot);
      traySlots.push({ slot: slot, img: img, lastId: null });
    }
  }

  function renderCollectedTray(popIndex) {
    if (!traySlots.length) initCollectedTray();
    var collected = app.world ? app.world.collected : [];
    for (var i = 0; i < traySlots.length; i++) {
      var entry = traySlots[i];
      var procId = collected[i] || null;
      var proc = procId ? Core.getProcedureById(procId) : null;
      if (proc && proc.sprite) {
        if (entry.lastId !== procId) {
          entry.img.src = ASSET_BASE + proc.sprite;
          entry.img.alt = proc.label;
          entry.lastId = procId;
        }
        entry.slot.classList.add('is-filled');
        entry.slot.classList.toggle('is-new', i === popIndex);
      } else {
        entry.lastId = null;
        entry.img.removeAttribute('src');
        entry.img.alt = '';
        entry.slot.classList.remove('is-filled', 'is-new');
      }
    }
  }

  function clearPlayTimers() {
    if (app.correctBannerTimer) { clearTimeout(app.correctBannerTimer); app.correctBannerTimer = null; }
    if (app.dupPopupTimer) { clearTimeout(app.dupPopupTimer); app.dupPopupTimer = null; }
    if (app.dupDelayTimer) { clearTimeout(app.dupDelayTimer); app.dupDelayTimer = null; }
    if (app.completeTransitionTimer) { clearTimeout(app.completeTransitionTimer); app.completeTransitionTimer = null; }
    if (dom.screenPlay) {
      dom.screenPlay.classList.remove('is-wrong-shake');
      var shards = dom.screenPlay.querySelectorAll('.ref-break-wrap');
      for (var i = 0; i < shards.length; i++) shards[i].remove();
    }
  }

  function prepareGameplay(speedId, autoStart) {
    clearPlayTimers();
    selectSpeed(speedId || app.selectedSpeed);
    app.world = Core.createWorldState({ speedId: app.selectedSpeed });
    app.running = Boolean(autoStart);
    app.pausedForPopup = false;
    view.camX = 0;
    view.steam = [];
    view.sparks = [];
    view.confetti = [];
    view.bloomRings = [];
    view.detachedCars = [];
    view.attachAnim = null;
    view.callouts = [];
    view.bloomFlash = 0;
    view.wrongFlash = 0;
    view.shakeTime = 0;
    view.gridGreenFlash = 0;
    view.gridRedFlash = 0;
    view.switchPulse = 0;
    view.switchLockFlash = 0;
    view.couplePulse = 0;
    view.bayScanFlash = 0;
    view.steerGlow = 0;
    view.curveSparkCd = 0;
    view.correctStreak = 0;
    view.firstCueAlpha = 1;
    view.hasSteeredOnce = false;
    renderCollectedTray(-1);
    dom.popupCorrect.classList.remove('is-visible');
    dom.popupDupBackdrop.classList.remove('is-visible');
    if (dom.popupGameoverBackdrop) dom.popupGameoverBackdrop.classList.remove('is-visible');
    dom.startOverlay.classList.toggle('is-hidden', Boolean(autoStart));
    showScreen('play');
    if (autoStart) {
      setControlMode(app.controlMode, true);
    }
  }

  function showCorrectBanner(newCount) {
    dom.popupCorrectCount.textContent = newCount + '/' + Core.TOTAL_PROCEDURES;
    dom.popupCorrect.classList.add('is-visible');
    if (app.correctBannerTimer) clearTimeout(app.correctBannerTimer);
    app.correctBannerTimer = setTimeout(function () {
      dom.popupCorrect.classList.remove('is-visible');
    }, 1150);
  }

  function dismissDupPopup() {
    if (!app.pausedForPopup) return;
    app.pausedForPopup = false;
    dom.popupDupBackdrop.classList.remove('is-visible');
    if (app.dupPopupTimer) {
      clearTimeout(app.dupPopupTimer);
      app.dupPopupTimer = null;
    }
  }

  function showDupPopup(evt) {
    app.pausedForPopup = true;
    app.dupShownAt = performance.now();
    dom.popupCorrect.classList.remove('is-visible');
    dom.popupDupProc.classList.toggle('is-long', evt.proc.label.length > 13);
    dom.popupDupProc.innerHTML = evt.proc.label.toUpperCase() + ' WAS<br>ALREADY COLLECTED.';
    dom.popupDupDiff.innerHTML =
      '<span class="dup-prev">' + evt.prevCount + '/9</span>' +
      '<span class="dup-arrow">\u2192</span>' +
      '<span class="dup-new">' + evt.newCount + '/9</span>';
    dom.popupDupBackdrop.classList.add('is-visible');
    if (app.dupPopupTimer) clearTimeout(app.dupPopupTimer);
    app.dupPopupTimer = setTimeout(dismissDupPopup, 3000);
  }

  function showGameOverPopup() {
    app.running = false;
    app.pausedForPopup = true;
    dom.popupCorrect.classList.remove('is-visible');
    dom.popupDupBackdrop.classList.remove('is-visible');
    if (dom.popupGameoverBackdrop) {
      dom.popupGameoverBackdrop.classList.add('is-visible');
    }
  }

  function showCompletionScreen() {
    app.running = false;
    var starsBefore = loadDailyStars();
    var outcome = Core.evaluateCompletion(app.selectedSpeed, starsBefore);
    saveDailyStars(outcome.newTotal);
    app.lastCompletion = outcome;

    dom.screenComplete.classList.remove('is-slow', 'is-fast', 'is-limit', 'is-maxed');
    dom.completeStarStage.hidden = true;
    dom.completeStarsRow.innerHTML = '';
    dom.completeStarsRow.classList.remove('is-two');
    dom.completeTodayBox.hidden = true;

    var renderAnimatedStars = function (count) {
      dom.completeStarsRow.innerHTML = '';
      dom.completeStarsRow.classList.toggle('is-two', count >= 2);
      for (var sIdx = 0; sIdx < count; sIdx++) {
        var starImg = document.createElement('img');
        starImg.className = 'complete-star-icon';
        starImg.src = ASSET_BASE + 'page-6/star.webp';
        starImg.alt = '';
        dom.completeStarsRow.appendChild(starImg);
      }
      dom.completeStarStage.hidden = false;
    };

    if (outcome.page === '6-1') {
      dom.screenComplete.classList.add('is-slow');
      dom.completeBgImg.src = ASSET_BASE + 'page-6/page-6-1-bg-competion-of-slow.webp';
      dom.completePrimaryImg.src = ASSET_BASE + 'page-6/play-next-button.webp';
      dom.btnCompletePrimary.setAttribute('aria-label', 'Play Next');
    } else if (outcome.page === '6-2') {
      dom.completeBgImg.src = ASSET_BASE + 'page-6/page-6-2-bg-competion-of-medium.webp';
      dom.completeStarEmblem.src = ASSET_BASE + 'page-6/page-6-2-star-earned-1.webp';
      renderAnimatedStars(outcome.starsAdded);
      dom.completeTodayVal.innerHTML = '<span class="cyan">' + outcome.newTotal + '</span>/' + Core.DAILY_STAR_CAP;
      dom.completeTodayBox.hidden = false;
      dom.completePrimaryImg.src = ASSET_BASE + 'page-6/play-next-button.webp';
      dom.btnCompletePrimary.setAttribute('aria-label', 'Play Next');
    } else if (outcome.page === '6-3') {
      dom.screenComplete.classList.add('is-fast');
      dom.completeBgImg.src = ASSET_BASE + 'page-6/page-6-3-bg-completion-of-fast.webp';
      dom.completeStarEmblem.src = ASSET_BASE + 'page-6/page-6-3-star-earned-2.webp';
      renderAnimatedStars(outcome.starsAdded);
      dom.completeTodayVal.innerHTML = '<span class="cyan">' + outcome.newTotal + '</span>/' + Core.DAILY_STAR_CAP;
      dom.completeTodayBox.hidden = false;
      dom.completePrimaryImg.src = ASSET_BASE + 'page-6/play-again-button.webp';
      dom.btnCompletePrimary.setAttribute('aria-label', 'Play Again');
    } else if (outcome.page === '6-4') {
      dom.screenComplete.classList.add('is-limit');
      dom.completeBgImg.src = ASSET_BASE + 'page-6/page-6-4-all-10-stars-completed.webp';
      dom.completeStarEmblem.src = outcome.starsAdded >= 2
        ? ASSET_BASE + 'page-6/page-6-3-star-earned-2.webp'
        : ASSET_BASE + 'page-6/page-6-4-star-added-1.webp';
      renderAnimatedStars(outcome.starsAdded);
      dom.completePrimaryImg.src = ASSET_BASE + 'page-6/play-again-button.webp';
      dom.btnCompletePrimary.setAttribute('aria-label', 'Play Again');
    } else {
      // 6-5: Already maxed 10/10 today
      dom.screenComplete.classList.add('is-maxed');
      dom.completeBgImg.src = ASSET_BASE + 'page-6/page-6-5-after-completion-of-10-stars.webp?v=2';
      dom.completePrimaryImg.src = ASSET_BASE + 'page-6/play-again-button.webp';
      dom.btnCompletePrimary.setAttribute('aria-label', 'Play Again');
    }

    showScreen('complete');
    if (outcome.starsAdded > 0) {
      Sfx.starReward();
    } else {
      Sfx.completeChime();
    }
  }

  // ==================== CANVAS RENDERING ====================
  function resizeCanvas() {
    var rect = dom.stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Cap DPR at 1.5 for crisp mobile rendering without GPU fill-rate lag
    view.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    view.width = rect.width;
    view.height = rect.height;
    view.scale = rect.width / WORLD_VIEW_W;
    cardFontCache = {};
    dom.canvas.width = Math.round(rect.width * view.dpr);
    dom.canvas.height = Math.round(rect.height * view.dpr);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  }

  function worldToScreen(wx, wy) {
    var camY = app.world ? app.world.trainY : 0;
    return {
      x: view.width * 0.5 + (wx - view.camX) * view.scale,
      y: view.height * TRAIN_SCREEN_Y_FRAC - (wy - camY) * view.scale
    };
  }

  function spawnBurst(wx, wy, color, count) {
    for (var i = 0; i < (count || 16); i++) {
      var a = (Math.PI * 2 * i) / (count || 16) + Math.random() * 0.3;
      var spd = 70 + Math.random() * 140;
      view.sparks.push({
        wx: wx,
        wy: wy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        t: 0,
        life: 0.45 + Math.random() * 0.25,
        r: 2.5 + Math.random() * 3,
        color: color
      });
    }
  }

  function triggerCorrectCelebration(wx, wy) {
    var palette = ['#4ef2ff', '#ffd54f', '#7bf7bd', '#ff6ec7', '#38bdf8', '#ffffff'];
    var origin = worldToScreen(wx, wy);

    // Trigger full-screen neon bloom pulse & expanding shockwave rings
    view.bloomFlash = 1.0;
    view.bloomRings.push(
      { wx: wx, wy: wy, t: 0, delay: 0, dur: 0.65, maxR: 250, color: '94, 246, 255', width: 5.5 },
      { wx: wx, wy: wy, t: 0, delay: 0.08, dur: 0.74, maxR: 210, color: '255, 213, 79', width: 3.5 }
    );

    // 1) Celebratory fountain bursting from the locomotive pickup point
    for (var i = 0; i < 38; i++) {
      var angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.25;
      var speed = 150 + Math.random() * 270;
      view.confetti.push({
        x: origin.x + (Math.random() - 0.5) * 24,
        y: origin.y + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed * view.scale,
        vy: Math.sin(angle) * speed * view.scale,
        gravity: 340 * view.scale,
        drag: 0.965,
        w: (5.5 + Math.random() * 5.5) * view.scale,
        h: (3 + Math.random() * 3.5) * view.scale,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 14,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 7 + Math.random() * 8,
        t: 0,
        life: 1.05 + Math.random() * 0.45,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }

    // 2) Top-left and top-right screen confetti shower framing the portrait stage
    for (var j = 0; j < 28; j++) {
      var fromLeft = j % 2 === 0;
      var sx = fromLeft
        ? view.width * (0.04 + Math.random() * 0.32)
        : view.width * (0.64 + Math.random() * 0.32);
      var sy = -10 + Math.random() * 28;
      var svx = (fromLeft ? 1 : -1) * (25 + Math.random() * 85);
      var svy = 140 + Math.random() * 190;
      view.confetti.push({
        x: sx,
        y: sy,
        vx: svx,
        vy: svy,
        gravity: 220 * view.scale,
        drag: 0.98,
        w: (6 + Math.random() * 5) * view.scale,
        h: (3.2 + Math.random() * 3) * view.scale,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 12,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 6 + Math.random() * 8,
        t: 0,
        life: 1.25 + Math.random() * 0.45,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  function spawnWrongShatterDebris(cx, cy) {
    var palette = ['#ff3b4d', '#ff7a3d', '#ffd54f', '#ffffff'];
    for (var i = 0; i < 12; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 45 + Math.random() * 145;
      view.confetti.push({
        x: cx + (Math.random() - 0.5) * 18,
        y: cy + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        gravity: 380 * view.scale,
        drag: 0.96,
        w: (4.5 + Math.random() * 4.5) * view.scale,
        h: (3 + Math.random() * 3) * view.scale,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 18,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 8 + Math.random() * 8,
        t: 0,
        life: 0.68 + Math.random() * 0.28,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  function animateRemovedTraySlots(startIdx, removedIds) {
    if (!dom.screenPlay || !removedIds || !removedIds.length) {
      renderCollectedTray(-1);
      return;
    }

    var stageRect = dom.screenPlay.getBoundingClientRect();
    var targets = [];
    for (var i = 0; i < removedIds.length; i++) {
      var slotIdx = startIdx + i;
      var entry = traySlots[slotIdx];
      var proc = Core.getProcedureById(removedIds[i]);
      if (entry && entry.slot && proc && proc.sprite) {
        var r = entry.slot.getBoundingClientRect();
        targets.push({
          slotIdx: slotIdx,
          sprite: ASSET_BASE + proc.sprite,
          left: r.left - stageRect.left,
          top: r.top - stageRect.top,
          width: r.width,
          height: r.height
        });
      }
    }

    // Clear removed slots cleanly back to dashed outlines so next pickups can fill them
    renderCollectedTray(-1);

    // Spawn staggered breaking + falling shard clones from last-to-first removed
    for (var k = targets.length - 1; k >= 0; k--) {
      (function (item, delayMs) {
        setTimeout(function () {
          if (app.screen !== 'play') return;
          spawnWrongShatterDebris(item.left + item.width * 0.5, item.top + item.height * 0.5);

          var wrap = document.createElement('div');
          wrap.className = 'ref-break-wrap';
          wrap.style.left = item.left.toFixed(1) + 'px';
          wrap.style.top = item.top.toFixed(1) + 'px';
          wrap.style.width = item.width.toFixed(1) + 'px';
          wrap.style.height = item.height.toFixed(1) + 'px';

          var leftHalf = document.createElement('div');
          leftHalf.className = 'ref-break-half is-left';
          var imgL = document.createElement('img');
          imgL.src = item.sprite;
          imgL.alt = '';
          leftHalf.appendChild(imgL);

          var rightHalf = document.createElement('div');
          rightHalf.className = 'ref-break-half is-right';
          var imgR = document.createElement('img');
          imgR.src = item.sprite;
          imgR.alt = '';
          rightHalf.appendChild(imgR);

          var crack = document.createElement('div');
          crack.className = 'ref-break-crack';

          wrap.appendChild(leftHalf);
          wrap.appendChild(rightHalf);
          wrap.appendChild(crack);
          dom.screenPlay.appendChild(wrap);

          setTimeout(function () {
            if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
          }, 720);
        }, delayMs);
      })(targets[k], (targets.length - 1 - k) * 90);
    }
  }

  function spawnCallout(wx, wy, title, sub, tone) {
    view.callouts.push({
      wx: wx,
      wy: wy + 28,
      title: title,
      sub: sub || '',
      tone: tone || 'good', // 'good' | 'bad'
      t: 0,
      life: 1.18
    });
  }

  function spawnDetachedCars(removedIds) {
    if (!app.world || !removedIds || !removedIds.length) return;
    var lay = getTrainLayout();
    for (var i = 0; i < removedIds.length; i++) {
      var proc = Core.getProcedureById(removedIds[i]);
      if (!proc) continue;
      // Removed IDs were at trailing slots k = removedIds.length - 1 .. 0 right behind engine
      var kPos = (removedIds.length - 1) - i;
      var carY = app.world.trainY - lay.engineTailOffset - kPos * lay.carSpacing;
      var pose = Core.sampleTrainPathAt(app.world, carY);
      var outSign = (kPos % 2 === 0 ? -1 : 1);
      view.detachedCars.push({
        proc: proc,
        wx: pose.x,
        wy: pose.y,
        angle: pose.angle - Math.PI * 0.5,
        vx: outSign * (44 + kPos * 22),
        vy: -(115 + kPos * 38),
        angVel: outSign * (1.8 + kPos * 0.55),
        t: 0,
        life: 0.92,
        sparkCd: 0
      });
    }
  }

  function triggerWrongEffect(wx, wy, evt) {
    view.wrongFlash = 1.0;
    view.shakeTime = 0.56;
    view.bloomRings.push(
      { wx: wx, wy: wy, t: 0, delay: 0, dur: 0.62, maxR: 285, color: '255, 42, 68', width: 6 },
      { wx: wx, wy: wy, t: 0, delay: 0.08, dur: 0.72, maxR: 240, color: '255, 118, 46', width: 4 }
    );

    spawnDetachedCars(evt.removedIds || []);

    if (dom.screenPlay) {
      dom.screenPlay.classList.remove('is-wrong-shake');
      void dom.screenPlay.offsetWidth;
      dom.screenPlay.classList.add('is-wrong-shake');
      setTimeout(function () {
        if (dom.screenPlay) dom.screenPlay.classList.remove('is-wrong-shake');
      }, 560);
    }

    animateRemovedTraySlots(evt.newCount, evt.removedIds || []);
  }

  function initEnvironmentPools() {
    view.motes = [];
    for (var i = 0; i < 22; i++) {
      view.motes.push({
        xFrac: Math.random(),
        yFrac: Math.random(),
        speed: 0.04 + Math.random() * 0.07,
        phase: Math.random() * Math.PI * 2,
        r: 1.4 + Math.random() * 2.2,
        isGold: i % 5 === 0
      });
    }

    // Pre-render soft steam puff sprite once to avoid per-particle radial gradient allocations
    if (!steamPuffSprite && typeof document !== 'undefined') {
      steamPuffSprite = document.createElement('canvas');
      steamPuffSprite.width = 64;
      steamPuffSprite.height = 64;
      var sc = steamPuffSprite.getContext('2d');
      if (sc) {
        var sg = sc.createRadialGradient(32, 32, 4, 32, 32, 31);
        sg.addColorStop(0, 'rgba(255, 255, 255, 1)');
        sg.addColorStop(0.5, 'rgba(218, 246, 255, 0.72)');
        sg.addColorStop(1, 'rgba(180, 236, 255, 0)');
        sc.fillStyle = sg;
        sc.fillRect(0, 0, 64, 64);
      }
    }
  }

  function mixChannel(a, b, t) {
    return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
  }

  var SPEED_THEMES = {
    slow: {
      midBase: [6, 36, 66],
      midCharged: [12, 62, 108],
      edge: [2, 18, 35],
      lineBase: [26, 98, 152],
      lineCharged: [62, 198, 245],
      accentRgb: '78, 224, 255',
      accentBrightRgb: '142, 248, 255'
    },
    medium: {
      midBase: [22, 16, 62],
      midCharged: [44, 30, 104],
      edge: [10, 7, 34],
      lineBase: [110, 86, 207],
      lineCharged: [167, 139, 250],
      accentRgb: '167, 139, 250',
      accentBrightRgb: '212, 194, 255'
    },
    fast: {
      midBase: [38, 10, 52],
      midCharged: [72, 18, 92],
      edge: [18, 4, 28],
      lineBase: [182, 42, 196],
      lineCharged: [244, 114, 182],
      accentRgb: '232, 102, 232',
      accentBrightRgb: '255, 174, 232'
    }
  };

  function getActiveTheme() {
    var id = app.world ? app.world.speedId : app.selectedSpeed;
    return SPEED_THEMES[id] || SPEED_THEMES.slow;
  }

  function drawLabFloor(dtSec) {
    var w = view.width;
    var h = view.height;
    var s = view.scale;
    var charge = app.world ? Math.min(1, app.world.collected.length / Core.TOTAL_PROCEDURES) : 0;
    var gf = view.gridGreenFlash;
    var rf = view.gridRedFlash;
    var th = getActiveTheme();

    // 1) Speed-themed floor backdrop (Slow Blue / Medium Indigo-Violet / Fast Plum-Magenta + green/red reactive flash)
    var midR = mixChannel(mixChannel(th.midBase[0], th.midCharged[0], charge), 12, gf);
    midR = mixChannel(midR, 68, rf);
    var midG = mixChannel(mixChannel(th.midBase[1], th.midCharged[1], charge), 96, gf);
    midG = mixChannel(midG, 16, rf);
    var midB = mixChannel(mixChannel(th.midBase[2], th.midCharged[2], charge), 74, gf);
    midB = mixChannel(midB, 30, rf);

    var edgeR = mixChannel(th.edge[0], 28, rf);
    var edgeG = mixChannel(mixChannel(th.edge[1], 42, gf), 8, rf);
    var edgeB = mixChannel(th.edge[2], 18, rf);

    var bgGrad = ctx.createLinearGradient(0, 0, w, 0);
    bgGrad.addColorStop(0, 'rgb(' + edgeR + ',' + edgeG + ',' + edgeB + ')');
    bgGrad.addColorStop(0.5, 'rgb(' + midR + ',' + midG + ',' + midB + ')');
    bgGrad.addColorStop(1, 'rgb(' + edgeR + ',' + edgeG + ',' + edgeB + ')');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-24, -24, w + 48, h + 48);

    // Subtle steering zone illumination leaning toward the active branch
    if (Math.abs(view.steerGlow) > 0.03) {
      var sg = view.steerGlow;
      var glowX = sg < 0 ? w * 0.22 : w * 0.78;
      var sGrad = ctx.createRadialGradient(glowX, h * 0.44, 0, glowX, h * 0.44, w * 0.52);
      sGrad.addColorStop(0, 'rgba(' + th.accentRgb + ', ' + (Math.abs(sg) * 0.12).toFixed(3) + ')');
      sGrad.addColorStop(1, 'rgba(' + th.accentRgb + ', 0)');
      ctx.fillStyle = sGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Progressive reactor core ambient glow (scales subtly from 0/9 -> 9/9)
    if (charge > 0.05) {
      var reactAlpha = (0.04 + charge * 0.12).toFixed(3);
      var rGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, h * 0.62);
      rGrad.addColorStop(0, 'rgba(' + (charge > 0.7 ? th.accentBrightRgb : th.accentRgb) + ', ' + reactAlpha + ')');
      rGrad.addColorStop(1, 'rgba(' + th.accentRgb + ', 0)');
      ctx.fillStyle = rGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2) Reactive scrolling lab tile grid + circuit intersection nodes
    var tile = 62;
    var camY = app.world ? app.world.trainY : 0;
    var bottomWY = camY - (h * (1 - TRAIN_SCREEN_Y_FRAC)) / view.scale;
    var topWY = camY + (h * TRAIN_SCREEN_Y_FRAC) / view.scale;
    var minWX = view.camX - (w * 0.6) / view.scale;
    var maxWX = view.camX + (w * 0.6) / view.scale;

    var lineR = mixChannel(mixChannel(th.lineBase[0], th.lineCharged[0], charge), 38, gf);
    lineR = mixChannel(lineR, 255, rf);
    var lineG = mixChannel(mixChannel(th.lineBase[1], th.lineCharged[1], charge), 242, gf);
    lineG = mixChannel(lineG, 62, rf);
    var lineB = mixChannel(mixChannel(th.lineBase[2], th.lineCharged[2], charge), 156, gf);
    lineB = mixChannel(lineB, 78, rf);
    var lineAlpha = 0.20 + charge * 0.18 + Math.max(gf, rf) * 0.34 + view.switchPulse * 0.12;

    ctx.save();
    ctx.strokeStyle = 'rgba(' + lineR + ',' + lineG + ',' + lineB + ',' + Math.min(0.75, lineAlpha).toFixed(3) + ')';
    ctx.lineWidth = 1 + Math.max(gf, rf) * 0.8;

    var startGX = Math.floor(minWX / tile);
    var endGX = Math.ceil(maxWX / tile);
    var startGY = Math.floor(bottomWY / tile);
    var endGY = Math.ceil(topWY / tile);

    // Batch all grid lines into 1 path + 1 stroke for 60fps mobile performance
    ctx.beginPath();
    for (var gx = startGX; gx <= endGX; gx++) {
      var sx = worldToScreen(gx * tile, camY).x;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
    }
    for (var gy = startGY; gy <= endGY; gy++) {
      var sy = worldToScreen(view.camX, gy * tile).y;
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
    }
    ctx.stroke();

    // Batch glowing intersection circuit nodes every 2x2 tiles into 1 fill
    var nodeAlpha = Math.min(0.9, 0.18 + charge * 0.38 + Math.max(gf, rf) * 0.48 + view.switchPulse * 0.35);
    var nodeR = (1.6 + charge * 0.9 + view.switchPulse * 1.3 + Math.max(gf, rf) * 1.1) * s;
    ctx.fillStyle = 'rgba(' + lineR + ',' + lineG + ',' + lineB + ',' + nodeAlpha.toFixed(3) + ')';
    ctx.beginPath();
    for (var ny = startGY; ny <= endGY; ny++) {
      if (Math.abs(ny) % 2 !== 0) continue;
      var nsy = worldToScreen(view.camX, ny * tile).y;
      for (var nx = startGX; nx <= endGX; nx++) {
        if (Math.abs(nx) % 2 !== 0) continue;
        var nsx = worldToScreen(nx * tile, camY).x;
        ctx.moveTo(nsx + nodeR, nsy);
        ctx.arc(nsx, nsy, nodeR, 0, Math.PI * 2);
      }
    }
    ctx.fill();

    // 3) Ambient rising reactor motes
    for (var m = 0; m < view.motes.length; m++) {
      var mt = view.motes[m];
      if (app.running && !app.pausedForPopup) {
        mt.yFrac -= mt.speed * dtSec * (0.7 + charge * 0.7);
        if (mt.yFrac < -0.05) {
          mt.yFrac = 1.05;
          mt.xFrac = Math.random();
        }
      }
      var mx = mt.xFrac * w + Math.sin(view.time * 1.8 + mt.phase) * 8 * s;
      var my = mt.yFrac * h;
      var mAlpha = (0.14 + charge * 0.42) * (0.65 + 0.35 * Math.sin(view.time * 3 + mt.phase));
      ctx.fillStyle = (mt.isGold && charge > 0.4)
        ? 'rgba(255, 218, 96, ' + mAlpha.toFixed(3) + ')'
        : 'rgba(' + lineR + ',' + Math.min(255, lineG + 35) + ',' + Math.min(255, lineB + 25) + ',' + mAlpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(mx, my, mt.r * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawLabProps() {
    if (!app.world) return;
    var s = view.scale;
    var segs = app.world.segments;
    var th = getActiveTheme();
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (seg.index < 0) continue;

      // 1) Painted HPLC Bay floor stencil + safety guide stripes during straight lead-in
      var stencilY = seg.startY + seg.length * 0.16;
      var ssp = worldToScreen(seg.baseX, stencilY);
      if (ssp.y > -80 && ssp.y < view.height + 80) {
        var bayNum = String(seg.index + 1).padStart(2, '0');
        ctx.save();
        ctx.strokeStyle = 'rgba(' + th.accentRgb + ', 0.18)';
        ctx.lineWidth = 1.5 * s;
        ctx.setLineDash([7 * s, 6 * s]);
        ctx.beginPath();
        ctx.moveTo(ssp.x - 44 * s, ssp.y + 40 * s);
        ctx.lineTo(ssp.x - 44 * s, ssp.y - 42 * s);
        ctx.moveTo(ssp.x + 44 * s, ssp.y + 40 * s);
        ctx.lineTo(ssp.x + 44 * s, ssp.y - 42 * s);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(' + th.accentBrightRgb + ', 0.25)';
        ctx.font = '800 ' + Math.round(11 * s) + 'px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('BAY ' + bayNum, ssp.x - 54 * s, ssp.y);
        ctx.textAlign = 'left';
        ctx.fillText('HPLC-' + bayNum, ssp.x + 54 * s, ssp.y);
        ctx.restore();
      }

      // 1b) Scanner Gateway Light-Curtain across entry threshold (pulses when train crosses)
      var gateY = seg.startY + seg.length * 0.20;
      var gsp = worldToScreen(seg.baseX, gateY);
      if (gsp.y > -45 && gsp.y < view.height + 45) {
        var gateFlash = (seg.bayScanned ? Math.max(0.18, view.bayScanFlash * 0.72) : 0.22);
        var halfGate = 148 * s;
        ctx.save();
        var beamGrad = ctx.createLinearGradient(gsp.x - halfGate, 0, gsp.x + halfGate, 0);
        beamGrad.addColorStop(0, 'rgba(' + th.accentRgb + ', 0)');
        beamGrad.addColorStop(0.22, 'rgba(' + th.accentRgb + ', ' + (gateFlash * 0.65).toFixed(3) + ')');
        beamGrad.addColorStop(0.5, 'rgba(' + th.accentBrightRgb + ', ' + gateFlash.toFixed(3) + ')');
        beamGrad.addColorStop(0.78, 'rgba(' + th.accentRgb + ', ' + (gateFlash * 0.65).toFixed(3) + ')');
        beamGrad.addColorStop(1, 'rgba(' + th.accentRgb + ', 0)');
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = (seg.bayScanned ? 2.4 : 1.5) * s;
        ctx.beginPath();
        ctx.moveTo(gsp.x - halfGate, gsp.y);
        ctx.lineTo(gsp.x + halfGate, gsp.y);
        ctx.stroke();

        // Emitter pylons flanking the scanner gate
        ctx.fillStyle = seg.bayScanned
          ? 'rgb(' + th.accentBrightRgb + ')'
          : 'rgba(' + th.accentRgb + ', 0.55)';
        ctx.fillRect(gsp.x - halfGate * 0.62 - 3 * s, gsp.y - 4 * s, 6 * s, 8 * s);
        ctx.fillRect(gsp.x + halfGate * 0.62 - 3 * s, gsp.y - 4 * s, 6 * s, 8 * s);
        ctx.restore();
      }

      // 2) Subtle overhead gantry light bar sweep across the split zone for industrial depth
      var gantrySp = worldToScreen(seg.baseX, seg.splitY - 12);
      if (gantrySp.y > -40 && gantrySp.y < view.height + 40) {
        ctx.save();
        var gGrad = ctx.createLinearGradient(0, gantrySp.y - 18 * s, 0, gantrySp.y + 18 * s);
        gGrad.addColorStop(0, 'rgba(' + th.accentRgb + ', 0)');
        gGrad.addColorStop(0.5, 'rgba(' + th.accentRgb + ', 0.10)');
        gGrad.addColorStop(1, 'rgba(' + th.accentRgb + ', 0)');
        ctx.fillStyle = gGrad;
        ctx.fillRect(0, gantrySp.y - 18 * s, view.width, 36 * s);
        ctx.restore();
      }

      // 3) Randomly scatter well-spaced lab props per segment with varied angle & scale
      var pool = sprites.bgEls;
      if (!seg.props) {
        seg.props = [];
        var pickA = Math.floor(Math.random() * pool.length);
        var pickB = (pickA + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;

        // Place left & right props well clear of tracks (|dx| >= 122) and well separated horizontally (>= 244 apart)
        var showLeft = Math.random() < 0.85;
        var showRight = !showLeft || Math.random() < 0.82;

        if (showLeft) {
          seg.props.push({
            idx: pickA,
            dx: -(124 + Math.random() * 96),
            wy: seg.startY + seg.length * (0.06 + Math.random() * 0.29),
            angle: (Math.random() - 0.5) * 0.84,
            scale: 0.78 + Math.random() * 0.46
          });
        }
        if (showRight) {
          seg.props.push({
            idx: pickB,
            dx: 124 + Math.random() * 96,
            wy: seg.startY + seg.length * (0.06 + Math.random() * 0.29),
            angle: (Math.random() - 0.5) * 0.84,
            scale: 0.78 + Math.random() * 0.46
          });
        }
      }

      for (var p = 0; p < seg.props.length; p++) {
        var pr = seg.props[p];
        var spec = pool[pr.idx];
        if (!spec || !spec.img.complete || !spec.img.naturalWidth) continue;
        var sp = worldToScreen(seg.baseX + pr.dx, pr.wy);
        if (sp.y <= -120 || sp.y >= view.height + 120) continue;
        var pw = spec.w * pr.scale * s;
        var ph = pw * (spec.img.naturalHeight / spec.img.naturalWidth);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(pr.angle);
        ctx.fillStyle = 'rgba(0, 212, 255, 0.10)';
        ctx.beginPath();
        ctx.ellipse(0, 0, pw * 0.56, ph * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(spec.img, -pw / 2, -ph / 2, pw, ph);
        ctx.restore();
      }
    }
  }

  function drawBranchTrack(seg, dir, isGlowing, isDimmed, fadeTail, extendPastEnd) {
    var startY = dir === 0 ? seg.startY : seg.splitY;
    var endY = seg.endY + (extendPastEnd || 0);
    var fadeStartY = (seg.collectY || (seg.splitY + 150)) + 95;
    var fadeEndY = endY - 12;
    var fadeScreenStart = worldToScreen(seg.baseX, fadeStartY).y;
    var fadeScreenEnd = worldToScreen(seg.baseX, fadeEndY).y;
    var drawEndY = fadeTail ? fadeEndY : endY;
    var steps = dir === 0 ? (extendPastEnd ? 26 : 18) : 34;
    var pts = [];

    for (var i = 0; i <= steps; i++) {
      var wy = startY + ((drawEndY - startY) * i) / steps;
      var sample = Core.sampleBranchAt(seg, dir, wy);
      var sp = worldToScreen(sample.x, wy);
      var len = Math.hypot(sample.dxDy, 1);
      pts.push({
        x: sp.x,
        y: sp.y,
        nx: 1 / len,
        ny: sample.dxDy / len,
        wy: wy
      });
    }

    var trackStroke = function (rgb, alpha) {
      if (!fadeTail) return 'rgba(' + rgb + ',' + alpha + ')';
      var grad = ctx.createLinearGradient(0, fadeScreenStart, 0, fadeScreenEnd);
      grad.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
      grad.addColorStop(0.55, 'rgba(' + rgb + ',' + (alpha * 0.32).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + rgb + ',0)');
      return grad;
    };

    var gaugeHalf = 12.5 * view.scale;
    var bedW = 36 * view.scale;
    var sleeperHalf = 18.5 * view.scale;
    var baseAlpha = isDimmed ? 0.56 : 1;

    ctx.save();
    ctx.globalAlpha = baseAlpha;

    // 1) Recessed dark track trench
    ctx.lineCap = fadeTail ? 'butt' : 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = trackStroke('1, 10, 20', 0.78);
    ctx.lineWidth = bedW;
    ctx.beginPath();
    for (var b = 0; b < pts.length; b++) {
      if (b === 0) ctx.moveTo(pts[b].x, pts[b].y);
      else ctx.lineTo(pts[b].x, pts[b].y);
    }
    ctx.stroke();

    // 2) Brushed steel sleepers with gold rivets (batched when solid for 60fps mobile)
    var sleeperSpacing = 17;
    var firstS = Math.ceil(startY / sleeperSpacing) * sleeperSpacing;
    var rivetR = 1.3 * view.scale;
    if (!fadeTail) {
      ctx.strokeStyle = '#40566b';
      ctx.lineWidth = 3.4 * view.scale;
      ctx.beginPath();
      var rivets = [];
      for (var wyS = firstS; wyS <= drawEndY; wyS += sleeperSpacing) {
        var smp = Core.sampleBranchAt(seg, dir, wyS);
        var spS = worldToScreen(smp.x, wyS);
        if (spS.y < -24 || spS.y > view.height + 24) continue;
        var slen = Math.hypot(smp.dxDy, 1);
        var nx = 1 / slen;
        var ny = smp.dxDy / slen;
        ctx.moveTo(spS.x - nx * sleeperHalf, spS.y - ny * sleeperHalf);
        ctx.lineTo(spS.x + nx * sleeperHalf, spS.y + ny * sleeperHalf);
        rivets.push(
          spS.x - nx * (sleeperHalf - 2 * view.scale),
          spS.y - ny * (sleeperHalf - 2 * view.scale),
          spS.x + nx * (sleeperHalf - 2 * view.scale),
          spS.y + ny * (sleeperHalf - 2 * view.scale)
        );
      }
      ctx.stroke();

      if (rivets.length) {
        ctx.fillStyle = '#e5a92e';
        ctx.beginPath();
        for (var rv = 0; rv < rivets.length; rv += 2) {
          ctx.moveTo(rivets[rv] + rivetR, rivets[rv + 1]);
          ctx.arc(rivets[rv], rivets[rv + 1], rivetR, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    } else {
      for (var wyF = firstS; wyF <= drawEndY; wyF += sleeperSpacing) {
        var sFade = 1;
        if (wyF > fadeStartY) {
          var ft = Math.max(0, Math.min(1, (wyF - fadeStartY) / Math.max(1, fadeEndY - fadeStartY)));
          sFade = (1 - ft) * (1 - ft);
          if (sFade <= 0.015) continue;
        }
        var smpF = Core.sampleBranchAt(seg, dir, wyF);
        var spF = worldToScreen(smpF.x, wyF);
        if (spF.y < -24 || spF.y > view.height + 24) continue;
        var slenF = Math.hypot(smpF.dxDy, 1);
        var nxF = 1 / slenF;
        var nyF = smpF.dxDy / slenF;

        ctx.globalAlpha = baseAlpha * sFade;
        ctx.strokeStyle = '#40566b';
        ctx.lineWidth = 3.4 * view.scale;
        ctx.beginPath();
        ctx.moveTo(spF.x - nxF * sleeperHalf, spF.y - nyF * sleeperHalf);
        ctx.lineTo(spF.x + nxF * sleeperHalf, spF.y + nyF * sleeperHalf);
        ctx.stroke();

        ctx.fillStyle = '#e5a92e';
        ctx.beginPath();
        ctx.arc(spF.x - nxF * (sleeperHalf - 2 * view.scale), spF.y - nyF * (sleeperHalf - 2 * view.scale), rivetR, 0, Math.PI * 2);
        ctx.arc(spF.x + nxF * (sleeperHalf - 2 * view.scale), spF.y + nyF * (sleeperHalf - 2 * view.scale), rivetR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = baseAlpha;
    }

    // 3) Glowing cyan outer halo for active selected route
    if (isGlowing) {
      var pulse = 0.48 + 0.22 * Math.sin(view.time * 7);
      ctx.strokeStyle = 'rgba(66, 240, 255, ' + pulse.toFixed(3) + ')';
      ctx.lineWidth = 25 * view.scale;
      ctx.beginPath();
      for (var g = 0; g < pts.length; g++) {
        if (g === 0) ctx.moveTo(pts[g].x, pts[g].y);
        else ctx.lineTo(pts[g].x, pts[g].y);
      }
      ctx.stroke();
    }

    // 4) Dual cyan-lit steel rails
    for (var side = -1; side <= 1; side += 2) {
      ctx.strokeStyle = isGlowing ? '#78f6ff' : trackStroke('123, 164, 189', 1);
      ctx.lineWidth = (isGlowing ? 3.2 : 2.3) * view.scale;
      ctx.beginPath();
      for (var r = 0; r < pts.length; r++) {
        var rx = pts[r].x + pts[r].nx * side * gaugeHalf;
        var ry = pts[r].y + pts[r].ny * side * gaugeHalf;
        if (r === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();

      ctx.strokeStyle = isGlowing ? '#e8ffff' : trackStroke('210, 240, 255', 0.45);
      ctx.lineWidth = 1.2 * view.scale;
      ctx.stroke();
    }

    // 5) Forward glowing cyan chevrons along active branch
    if (isGlowing) {
      var chevStep = 74;
      var animShift = (view.time * 130) % chevStep;
      var chevStart = Math.max(seg.splitY + 18, startY);
      ctx.strokeStyle = '#8ef8ff';
      ctx.lineWidth = 2.6 * view.scale;
      ctx.lineCap = 'round';
      for (var cy = chevStart + animShift; cy < endY - 12; cy += chevStep) {
        var cs = Core.sampleBranchAt(seg, dir, cy);
        var csp = worldToScreen(cs.x, cy);
        if (csp.y < -20 || csp.y > view.height + 20) continue;
        var ang = Math.atan2(cs.dxDy, 1);
        ctx.save();
        ctx.translate(csp.x, csp.y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-6 * view.scale, 3.5 * view.scale);
        ctx.lineTo(0, -3.5 * view.scale);
        ctx.lineTo(6 * view.scale, 3.5 * view.scale);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawSwitchHub(seg, isActive) {
    var sp = worldToScreen(seg.baseX, seg.splitY);
    if (sp.y < -70 || sp.y > view.height + 70) return;

    var dir = seg.locked ? seg.lockedDir : seg.selectedDir;
    var s = view.scale;
    var w = 50 * s;
    var h = 30 * s;

    ctx.save();
    ctx.translate(sp.x, sp.y);

    // Switch proximity decision arc tightening as locomotive nears splitY
    if (isActive && app.world) {
      var dist = seg.splitY - app.world.trainY;
      if (dist > 0 && dist < 380) {
        var prog = 1 - Math.min(1, dist / 380);
        var ringR = (28 + (1 - prog) * 34) * s;
        var urgent = dist < 130;
        ctx.strokeStyle = urgent
          ? 'rgba(255, 213, 79, ' + (0.45 + 0.35 * Math.sin(view.time * 16)).toFixed(3) + ')'
          : 'rgba(78, 242, 255, ' + (0.28 + prog * 0.42).toFixed(3) + ')';
        ctx.lineWidth = (urgent ? 3.0 : 2.2) * s;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * (0.25 + prog * 0.75));
        ctx.stroke();
      }
    } else if (seg.locked && view.switchLockFlash > 0.02 && app.world && Math.abs(app.world.trainY - seg.splitY) < 220) {
      var lf = view.switchLockFlash;
      ctx.strokeStyle = 'rgba(255, 224, 102, ' + (lf * 0.85).toFixed(3) + ')';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.arc(0, 0, (24 + (1 - lf) * 26) * s, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Gold-framed diamond/pentagon switch housing matching Page 4 reference
    ctx.fillStyle = '#07223d';
    ctx.strokeStyle = isActive ? '#ffd559' : '#b88a28';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(-w * 0.28, -h * 0.5);
    ctx.lineTo(w * 0.28, -h * 0.5);
    ctx.lineTo(w * 0.5, 0);
    ctx.lineTo(w * 0.28, h * 0.5);
    ctx.lineTo(-w * 0.28, h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing cyan directional arrow inside switch hub
    var arrowAngle = dir < 0 ? -0.82 : (dir > 0 ? 0.82 : 0);
    ctx.rotate(arrowAngle);
    ctx.fillStyle = isActive ? '#5ef6ff' : '#35a9b8';
    if (isActive) {
      ctx.shadowColor = '#4ef2ff';
      ctx.shadowBlur = 11 * s;
    }
    ctx.beginPath();
    ctx.moveTo(0, -9 * s);
    ctx.lineTo(8.5 * s, 5.5 * s);
    ctx.lineTo(-8.5 * s, 5.5 * s);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawCompartmentCard(cx, cy, angle, proc, widthWorld, highlight, scaleFactor) {
    var s = view.scale * (scaleFactor || 1);
    var w = widthWorld * s;
    var h = (sprites.compartment.complete && sprites.compartment.naturalWidth)
      ? w * (sprites.compartment.naturalHeight / sprites.compartment.naturalWidth)
      : w * 0.50;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Subtle glow under pickup compartment (fast non-blur halo for 60fps mobile)
    if (highlight) {
      ctx.fillStyle = 'rgba(78, 242, 255, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.44, h * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (sprites.compartment.complete && sprites.compartment.naturalWidth) {
      // Exact safe inner navy text region center in compartment.webp (445x224) is (0.480, 0.484)
      var spriteOffsetX = -(0.480 - 0.5) * w;
      var spriteOffsetY = -(0.484 - 0.5) * h;
      ctx.drawImage(sprites.compartment, -w / 2 + spriteOffsetX, -h / 2 + spriteOffsetY, w, h);
    } else {
      ctx.fillStyle = '#072445';
      ctx.strokeStyle = '#f2b72b';
      ctx.lineWidth = 2.5 * s;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);
    }

    // Keep text right-side-up for easy reading
    var normAngle = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (normAngle > Math.PI * 0.5 && normAngle < Math.PI * 1.5) {
      ctx.rotate(Math.PI);
    }

    // Strict inner navy panel bounds inside chamfered gold corners & rivets (0.43w x 0.29h), cached per resize
    if (proc) {
      var lines = proc.lines ? proc.lines : [proc.label];
      var cacheKey = proc.id + ':' + Math.round(widthWorld * (scaleFactor || 1));
      var cached = cardFontCache[cacheKey];

      if (!cached) {
        var maxTextW = w * 0.43;
        var maxTextH = h * 0.29;
        var isTrailing = widthWorld <= 150;
        var baseSingle = isTrailing ? 13.0 : 17.5;
        var baseMulti = isTrailing ? 11.2 : 15.0;
        var fontSize = Math.max(5.5, (lines.length === 1 ? baseSingle : baseMulti) * s);

        var measureLongest = function () {
          var maxW = 0;
          for (var i = 0; i < lines.length; i++) {
            maxW = Math.max(maxW, ctx.measureText(lines[i]).width);
          }
          return maxW;
        };

        ctx.font = '800 ' + fontSize.toFixed(1) + 'px system-ui, -apple-system, Segoe UI, sans-serif';
        var longest = measureLongest();
        var scaleW = longest > maxTextW ? (maxTextW / longest) : 1;
        var totalH = lines.length * fontSize * 1.10;
        var scaleH = totalH > maxTextH ? (maxTextH / totalH) : 1;
        var fitScale = Math.min(scaleW, scaleH);
        if (fitScale < 1) {
          fontSize = Math.max(5.5, fontSize * fitScale);
        }

        for (var step = 0; step < 18; step++) {
          ctx.font = '800 ' + fontSize.toFixed(1) + 'px system-ui, -apple-system, Segoe UI, sans-serif';
          if (measureLongest() <= maxTextW && (lines.length * fontSize * 1.10) <= maxTextH) break;
          if (fontSize <= 5.5) break;
          fontSize = Math.max(5.5, fontSize - 0.5);
        }

        cached = {
          font: '800 ' + fontSize.toFixed(1) + 'px system-ui, -apple-system, Segoe UI, sans-serif',
          lineH: fontSize * 1.10
        };
        cardFontCache[cacheKey] = cached;
      }

      ctx.font = cached.font;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var lineH = cached.lineH;
      var startY = -((lines.length - 1) * lineH) * 0.5;
      for (var j = 0; j < lines.length; j++) {
        ctx.fillText(lines[j], 0, startY + j * lineH);
      }
    }

    ctx.restore();
  }

  function drawAllTracksAndPickups() {
    if (!app.world) return;
    var active = Core.getActiveJunction(app.world);
    var segs = app.world.segments;

    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      var chosenDir = seg.locked ? seg.lockedDir : seg.selectedDir;
      var isUpcoming = !seg.locked && seg.splitY >= app.world.trainY - 20;

      // Non-selected branches first: unchosen center line extends past top of viewport; outer dead-ends fade smoothly
      for (var d = -1; d <= 1; d++) {
        if (d === chosenDir) continue;
        if (d === 0 && seg.index >= 0) {
          drawBranchTrack(seg, 0, false, seg.locked, false, 520);
        } else {
          drawBranchTrack(seg, d, false, seg.locked, true, 0);
        }
      }
      // Selected branch on top with cyan glow
      drawBranchTrack(seg, chosenDir, isUpcoming || (seg.locked && app.world.trainY < seg.endY), false, false, 0);

      // Switch hub at splitY
      if (seg.index >= 0) {
        drawSwitchHub(seg, active && active.index === seg.index);
      }

      // Left & Right compartment pickups — BIG & aligned along the wide ~56° sweeping branches
      if (seg.index >= 0) {
        if (seg.leftProc && !seg.leftCollectedVisual) {
          var ls = Core.sampleBranchAt(seg, -1, seg.collectY);
          var lsp = worldToScreen(ls.x, seg.collectY);
          if (lsp.y > -190 && lsp.y < view.height + 190) {
            var lang = Math.atan2(ls.dxDy, 1) - Math.PI * 0.5;
            drawCompartmentCard(lsp.x, lsp.y, lang, seg.leftProc, 196, chosenDir === -1 && !seg.resolved);
          }
        }
        if (seg.rightProc && !seg.rightCollectedVisual) {
          var rs = Core.sampleBranchAt(seg, 1, seg.collectY);
          var rsp = worldToScreen(rs.x, seg.collectY);
          if (rsp.y > -190 && rsp.y < view.height + 190) {
            var rang = Math.atan2(rs.dxDy, 1) - Math.PI * 0.5;
            drawCompartmentCard(rsp.x, rsp.y, rang, seg.rightProc, 196, chosenDir === 1 && !seg.resolved);
          }
        }
      }
    }
  }

  function drawCouplerLink(p1, p2, s, pulseBoost) {
    var sp1 = worldToScreen(p1.x, p1.y);
    var sp2 = worldToScreen(p2.x, p2.y);
    if ((sp1.y > view.height + 100 && sp2.y > view.height + 100) || (sp1.y < -100 && sp2.y < -100)) return;

    var boost = pulseBoost || 0;
    var mx = (sp1.x + sp2.x) * 0.5;
    var my = (sp1.y + sp2.y) * 0.5;
    var ang = Math.atan2(sp2.y - sp1.y, sp2.x - sp1.x);

    ctx.save();
    // Heavy dark steel coupler bar
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1b2c3d';
    ctx.lineWidth = 11.5 * s;
    ctx.beginPath();
    ctx.moveTo(sp1.x, sp1.y);
    ctx.lineTo(sp2.x, sp2.y);
    ctx.stroke();

    // Brushed gold coupler rails
    ctx.strokeStyle = boost > 0.35 ? '#ffe373' : '#d99e26';
    ctx.lineWidth = 6.4 * s;
    ctx.stroke();

    // Glowing cyan energy core connecting cars (flares during train-wide coupling pulse)
    ctx.strokeStyle = boost > 0.2 ? '#ffffff' : '#6cf6ff';
    ctx.lineWidth = (2.6 + boost * 3.0) * s;
    ctx.stroke();

    // Center articulated knuckle & twin gold locking pins
    ctx.translate(mx, my);
    ctx.rotate(ang);
    ctx.fillStyle = '#07223d';
    ctx.strokeStyle = boost > 0.2 ? '#fff2a6' : '#f5c542';
    ctx.lineWidth = 1.8 * s;
    ctx.fillRect(-5.8 * s, -6.2 * s, 11.6 * s, 12.4 * s);
    ctx.strokeRect(-5.8 * s, -6.2 * s, 11.6 * s, 12.4 * s);
    ctx.fillStyle = boost > 0.2 ? '#fff3a8' : '#5ef6ff';
    ctx.beginPath();
    ctx.arc(0, 0, (2.5 + boost * 2.2) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function updateAndDrawDetachedCars(dtSec) {
    if (!view.detachedCars.length) return;
    var lay = getTrainLayout();
    for (var i = view.detachedCars.length - 1; i >= 0; i--) {
      var dc = view.detachedCars[i];
      dc.t += dtSec;
      if (dc.t >= dc.life) {
        view.detachedCars.splice(i, 1);
        continue;
      }
      dc.wx += dc.vx * dtSec;
      dc.wy += dc.vy * dtSec;
      dc.vx *= Math.pow(0.95, dtSec * 60);
      dc.angle += dc.angVel * dtSec;

      dc.sparkCd -= dtSec;
      if (dc.sparkCd <= 0) {
        dc.sparkCd = 0.06;
        view.sparks.push({
          wx: dc.wx + (Math.random() - 0.5) * 28,
          wy: dc.wy + (Math.random() - 0.5) * 28,
          vx: (Math.random() - 0.5) * 65,
          vy: -40 - Math.random() * 55,
          t: 0,
          life: 0.28,
          r: 2.8,
          color: Math.random() < 0.5 ? '#ff4d5a' : '#ff9838'
        });
      }

      var sp = worldToScreen(dc.wx, dc.wy);
      var fade = 1 - Math.pow(dc.t / dc.life, 1.5);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));
      drawCompartmentCard(sp.x, sp.y, dc.angle, dc.proc, lay.carWidthWorld, false);
      ctx.restore();
    }
  }

  function drawTrain(dtSec) {
    if (!app.world) return;
    var s = view.scale;
    var collected = app.world.collected;
    var charge = Math.min(1, collected.length / Core.TOTAL_PROCEDURES);
    var lay = getTrainLayout();
    var carWidthWorld = lay.carWidthWorld;
    var engineTailOffset = lay.engineTailOffset;
    var carSpacing = lay.carSpacing;

    // Animated duplicate detach physics (cars sliding & spinning off rails behind train)
    updateAndDrawDetachedCars(dtSec);

    // Track active matchbox pickup: compartment stays at pickup point while engine drives over & hooks it behind
    var anim = view.attachAnim;
    var slideK = 1;
    var apVal = 0;
    if (anim) {
      anim.t += dtSec;
      var distP = (app.world.trainY - anim.startTrainY) / engineTailOffset;
      var timeP = anim.t / anim.dur;
      apVal = app.world.completed ? Math.min(1, timeP) : Math.max(0, Math.min(1, distP));
      if (apVal >= 1) {
        var lockPose = Core.sampleTrainPathAt(app.world, app.world.trainY - engineTailOffset);
        spawnBurst(lockPose.x, lockPose.y, '#ffd54f', 12);
        view.attachAnim = null;
        anim = null;
      } else {
        slideK = apVal;
      }
    }

    // Traveling coupling wave index from engine rear -> tail car on new pickup
    var wavePos = view.couplePulse > 0.005
      ? ((1 - view.couplePulse) * (collected.length + 0.6))
      : -99;

    // 1) Draw mechanical couplers & tightly coupled compartments (last taken attaches right behind engine!)
    for (var c = 0; c < collected.length; c++) {
      if (anim && c === 0) continue;
      var cEff = anim ? ((c - 1) + slideK) : c;
      var prevCEff = anim ? ((c - 2) + slideK) : (c - 1);
      var prevY = c === 0 || (anim && c === 1 && slideK < 0.35)
        ? (app.world.trainY - 49)
        : (app.world.trainY - engineTailOffset - prevCEff * carSpacing - 52);
      var curY = app.world.trainY - engineTailOffset - cEff * carSpacing + 52;
      var distW = Math.abs(c - wavePos);
      var cBoost = wavePos >= 0 && distW < 1.15 ? (1 - distW / 1.15) : 0;
      drawCouplerLink(Core.sampleTrainPathAt(app.world, prevY), Core.sampleTrainPathAt(app.world, curY), s, cBoost);
    }

    // Render collected compartments (index 0 right behind engine = most recently collected procedure!)
    for (var k = collected.length - 1; k >= 0; k--) {
      if (anim && k === 0) continue; // rendered in-place underneath engine until it exits the rear coupler
      var kEff = anim ? ((k - 1) + slideK) : k;
      var carY = app.world.trainY - engineTailOffset - kEff * carSpacing;
      var pose = Core.sampleTrainPathAt(app.world, carY);
      var sp = worldToScreen(pose.x, pose.y);
      if (sp.y > view.height + 160 || sp.y < -160) continue;
      var proc = Core.getProcedureById(collected[collected.length - 1 - k]);
      var carWave = wavePos >= 0 && Math.abs((k + 0.35) - wavePos) < 0.75;
      drawCompartmentCard(sp.x, sp.y, pose.angle - Math.PI * 0.5, proc, carWidthWorld, carWave);
    }

    // Draw picked compartment staying in place while engine drives forward over it like a matchbox
    if (anim) {
      var dockWY = app.world.completed
        ? (anim.startTrainY - engineTailOffset * apVal)
        : anim.startTrainY;
      var sizeU = Math.min(1, apVal * 1.35);
      var dockWidthWorld = 196 + (carWidthWorld - 196) * sizeU;
      var dockPose = Core.sampleTrainPathAt(app.world, dockWY);
      var dockScreen = worldToScreen(dockPose.x, dockWY);
      drawCompartmentCard(dockScreen.x, dockScreen.y, dockPose.angle - Math.PI * 0.5, anim.proc, dockWidthWorld, true);
    }

    // 2) Draw top-down official locomotive sprite (engine.webp) + progressive overdrive aura
    var headPose = Core.sampleTrainPathAt(app.world, app.world.trainY);
    var hsp = worldToScreen(headPose.x, headPose.y);

    ctx.save();
    ctx.translate(hsp.x, hsp.y);
    ctx.rotate(headPose.angle);

    // Progressive locomotive overdrive thruster aura (scales 0/9 -> 9/9)
    if (charge > 0.05) {
      var overdrivePulse = 0.85 + 0.15 * Math.sin(view.time * 9);
      var odR = (68 + charge * 46) * s * overdrivePulse;
      var odGrad = ctx.createRadialGradient(0, 14 * s, 0, 0, 14 * s, odR);
      odGrad.addColorStop(0, charge > 0.66
        ? 'rgba(255, 224, 102, ' + (0.22 + charge * 0.24).toFixed(3) + ')'
        : 'rgba(94, 246, 255, ' + (0.16 + charge * 0.22).toFixed(3) + ')');
      odGrad.addColorStop(0.55, 'rgba(56, 189, 248, ' + (charge * 0.16).toFixed(3) + ')');
      odGrad.addColorStop(1, 'rgba(0, 140, 220, 0)');
      ctx.fillStyle = odGrad;
      ctx.beginPath();
      ctx.arc(0, 14 * s, odR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm golden headlight cone ahead of engine (strengthens with collected overdrive)
    var coneLen = (206 + charge * 46) * s;
    var coneGrad = ctx.createLinearGradient(0, -76 * s, 0, -coneLen);
    coneGrad.addColorStop(0, 'rgba(255, 232, 148, ' + (0.34 + charge * 0.16).toFixed(3) + ')');
    coneGrad.addColorStop(1, 'rgba(255, 232, 148, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(-16 * s, -72 * s);
    ctx.lineTo(16 * s, -72 * s);
    ctx.lineTo((52 + charge * 14) * s, -coneLen);
    ctx.lineTo(-(52 + charge * 14) * s, -coneLen);
    ctx.closePath();
    ctx.fill();

    // Locomotive sprite (visual width slightly wider than compartments)
    var engW = 124 * s;
    var engH = (sprites.engine.complete && sprites.engine.naturalWidth)
      ? 93 * s * (sprites.engine.naturalHeight / sprites.engine.naturalWidth)
      : 186 * s;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
    ctx.shadowBlur = 12 * s;
    ctx.shadowOffsetY = 5 * s;

    if (sprites.engine.complete && sprites.engine.naturalWidth) {
      ctx.drawImage(sprites.engine, -engW / 2, -engH / 2, engW, engH);
    } else {
      ctx.fillStyle = '#0c3b6e';
      ctx.strokeStyle = '#f2b72b';
      ctx.lineWidth = 3 * s;
      ctx.fillRect(-engW * 0.4, -engH * 0.45, engW * 0.8, engH * 0.9);
      ctx.strokeRect(-engW * 0.4, -engH * 0.45, engW * 0.8, engH * 0.9);
    }

    ctx.restore();
  }

  function drawTunnelsOverTrain() {
    if (!app.world || !sprites.tunnel.complete || !sprites.tunnel.naturalWidth) return;
    var s = view.scale;
    var segs = app.world.segments;
    var tunW = 136 * s;
    var tunH = tunW * (sprites.tunnel.naturalHeight / sprites.tunnel.naturalWidth);

    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (seg.tunnelDir === null || seg.tunnelDir === undefined) continue;

      var tunY = seg.startY + seg.length * 0.89;
      var pose = Core.sampleBranchAt(seg, seg.tunnelDir, tunY);
      var sp = worldToScreen(pose.x, tunY);
      if (sp.y < -tunH || sp.y > view.height + tunH) continue;

      ctx.save();
      ctx.translate(sp.x, sp.y);

      // Project warm headlight beam out of the north exit when train passes underneath
      var activeDir = seg.locked ? seg.lockedDir : seg.selectedDir;
      var tunHalfWorld = (tunH / s) * 0.44;
      if (activeDir === seg.tunnelDir &&
          app.world.trainY >= tunY - tunHalfWorld - 35 &&
          app.world.trainY <= tunY + tunHalfWorld + 25) {
        var exitY = -tunH * 0.43;
        var beamGrad = ctx.createLinearGradient(0, exitY, 0, exitY - 96 * s);
        beamGrad.addColorStop(0, 'rgba(255, 232, 145, 0.44)');
        beamGrad.addColorStop(0.6, 'rgba(255, 224, 128, 0.14)');
        beamGrad.addColorStop(1, 'rgba(255, 224, 128, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(-13 * s, exitY);
        ctx.lineTo(13 * s, exitY);
        ctx.lineTo(36 * s, exitY - 96 * s);
        ctx.lineTo(-36 * s, exitY - 96 * s);
        ctx.closePath();
        ctx.fill();
      }

      // Darken inside of the south archway entrance so track & train disappear smoothly into shadow
      var archHW = tunW * 0.21;
      var archTopY = tunH * 0.255;
      var archBotY = tunH * 0.468;
      var archGrad = ctx.createLinearGradient(0, archTopY, 0, archBotY);
      archGrad.addColorStop(0, 'rgba(2, 9, 18, 0.94)');
      archGrad.addColorStop(0.52, 'rgba(3, 12, 24, 0.78)');
      archGrad.addColorStop(1, 'rgba(3, 12, 24, 0)');
      ctx.fillStyle = archGrad;
      ctx.beginPath();
      ctx.moveTo(-archHW, archBotY);
      ctx.lineTo(-archHW, archTopY + archHW * 0.85);
      ctx.arc(0, archTopY + archHW * 0.85, archHW, Math.PI, 0);
      ctx.lineTo(archHW, archBotY);
      ctx.closePath();
      ctx.fill();

      ctx.drawImage(sprites.tunnel, -tunW / 2, -tunH / 2, tunW, tunH);
      ctx.restore();
    }
  }

  function updateAndDrawParticles(dtSec) {
    if (!app.world) return;
    var s = view.scale;

    // Locomotive steam puffs (fast pre-rendered sprite draw for smooth mobile 60fps)
    var steamCharge = app.world ? Math.min(1, app.world.collected.length / Core.TOTAL_PROCEDURES) : 0;
    if (app.running && !app.pausedForPopup && view.steam.length < 28) {
      view.steamCooldown -= dtSec;
      if (view.steamCooldown <= 0) {
        view.steamCooldown = 0.06 - steamCharge * 0.015;
        var head = Core.sampleTrainPathAt(app.world, app.world.trainY + 34);
        var backAng = head.angle + Math.PI * 0.5;
        var trailSpd = 68 + Math.random() * 34;
        view.steam.push({
          wx: head.x + (Math.random() - 0.5) * 8,
          wy: head.y,
          vx: Math.cos(backAng) * trailSpd + (Math.random() - 0.5) * 30,
          vy: -Math.abs(Math.sin(backAng) * trailSpd) - 24 - Math.random() * 22,
          t: 0,
          life: 0.82,
          r: 9 + Math.random() * 4.5 + steamCharge * 2.5
        });
      }
    }

    ctx.save();
    for (var i = view.steam.length - 1; i >= 0; i--) {
      var p = view.steam[i];
      p.t += dtSec;
      if (p.t >= p.life) {
        view.steam.splice(i, 1);
        continue;
      }
      p.wx += p.vx * dtSec;
      p.wy += p.vy * dtSec;
      var frac = p.t / p.life;
      var sp = worldToScreen(p.wx, p.wy);
      var puffR = (p.r + frac * 18) * s;
      ctx.globalAlpha = (1 - frac) * (0.78 + steamCharge * 0.14);
      if (steamPuffSprite) {
        ctx.drawImage(steamPuffSprite, sp.x - puffR, sp.y - puffR, puffR * 2, puffR * 2);
      } else {
        ctx.fillStyle = '#e8f6ff';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, puffR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Collection / detach spark bursts
    for (var j = view.sparks.length - 1; j >= 0; j--) {
      var k = view.sparks[j];
      k.t += dtSec;
      if (k.t >= k.life) {
        view.sparks.splice(j, 1);
        continue;
      }
      k.wx += k.vx * dtSec;
      k.wy += k.vy * dtSec;
      var kf = k.t / k.life;
      var ksp = worldToScreen(k.wx, k.wy);
      ctx.globalAlpha = 1 - kf;
      ctx.fillStyle = k.color;
      ctx.beginPath();
      ctx.arc(ksp.x, ksp.y, k.r * (1 - kf * 0.5) * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Additive Neon Bloom Illumination Screen Effect & Shockwave Rings
    if (view.bloomFlash > 0.002 || view.wrongFlash > 0.002 || view.bloomRings.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (view.bloomFlash > 0.002) {
        var bf = view.bloomFlash;
        var w = view.width;
        var h = view.height;
        var edge = Math.round(Math.min(w, h) * 0.20);

        // 1) Locomotive radial neon bloom aura
        var locoPose = Core.sampleTrainPathAt(app.world, app.world.trainY);
        var lsp = worldToScreen(locoPose.x, locoPose.y);
        var auraR = 230 * s * (1.28 - bf * 0.28);
        var auraGrad = ctx.createRadialGradient(lsp.x, lsp.y, 0, lsp.x, lsp.y, auraR);
        auraGrad.addColorStop(0, 'rgba(130, 250, 255, ' + (bf * 0.56).toFixed(3) + ')');
        auraGrad.addColorStop(0.38, 'rgba(78, 224, 255, ' + (bf * 0.28).toFixed(3) + ')');
        auraGrad.addColorStop(0.72, 'rgba(255, 213, 79, ' + (bf * 0.10).toFixed(3) + ')');
        auraGrad.addColorStop(1, 'rgba(0, 180, 255, 0)');
        ctx.fillStyle = auraGrad;
        ctx.fillRect(0, 0, w, h);

        // 2) Full-screen neon edge perimeter illumination (top, bottom, left, right)
        var edgeAlpha = (bf * 0.42).toFixed(3);
        var goldAlpha = (bf * 0.16).toFixed(3);

        var gLeft = ctx.createLinearGradient(0, 0, edge, 0);
        gLeft.addColorStop(0, 'rgba(78, 242, 255, ' + edgeAlpha + ')');
        gLeft.addColorStop(0.45, 'rgba(0, 175, 255, ' + goldAlpha + ')');
        gLeft.addColorStop(1, 'rgba(0, 175, 255, 0)');
        ctx.fillStyle = gLeft;
        ctx.fillRect(0, 0, edge, h);

        var gRight = ctx.createLinearGradient(w, 0, w - edge, 0);
        gRight.addColorStop(0, 'rgba(78, 242, 255, ' + edgeAlpha + ')');
        gRight.addColorStop(0.45, 'rgba(0, 175, 255, ' + goldAlpha + ')');
        gRight.addColorStop(1, 'rgba(0, 175, 255, 0)');
        ctx.fillStyle = gRight;
        ctx.fillRect(w - edge, 0, edge, h);

        var gTop = ctx.createLinearGradient(0, 0, 0, edge);
        gTop.addColorStop(0, 'rgba(120, 248, 255, ' + (bf * 0.34).toFixed(3) + ')');
        gTop.addColorStop(1, 'rgba(0, 175, 255, 0)');
        ctx.fillStyle = gTop;
        ctx.fillRect(0, 0, w, edge);

        var gBot = ctx.createLinearGradient(0, h, 0, h - edge);
        gBot.addColorStop(0, 'rgba(255, 213, 79, ' + (bf * 0.28).toFixed(3) + ')');
        gBot.addColorStop(1, 'rgba(0, 175, 255, 0)');
        ctx.fillStyle = gBot;
        ctx.fillRect(0, h - edge, w, edge);

        // Crisp neon tube border flash
        ctx.strokeStyle = 'rgba(142, 252, 255, ' + (bf * 0.72).toFixed(3) + ')';
        ctx.lineWidth = 3 * s;
        ctx.strokeRect(1.5, 1.5, w - 3, h - 3);

        view.bloomFlash = Math.max(0, view.bloomFlash - dtSec * 1.45);
      }

      if (view.wrongFlash > 0.002) {
        var wf = view.wrongFlash;
        var ww = view.width;
        var wh = view.height;
        var wedge = Math.round(Math.min(ww, wh) * 0.24);

        // 1) Locomotive radial crimson overload bloom
        var wLocoPose = Core.sampleTrainPathAt(app.world, app.world.trainY);
        var wlsp = worldToScreen(wLocoPose.x, wLocoPose.y);
        var wAuraR = 250 * s * (1.30 - wf * 0.30);
        var wAuraGrad = ctx.createRadialGradient(wlsp.x, wlsp.y, 0, wlsp.x, wlsp.y, wAuraR);
        wAuraGrad.addColorStop(0, 'rgba(255, 110, 118, ' + (wf * 0.62).toFixed(3) + ')');
        wAuraGrad.addColorStop(0.38, 'rgba(255, 38, 66, ' + (wf * 0.34).toFixed(3) + ')');
        wAuraGrad.addColorStop(0.75, 'rgba(255, 108, 36, ' + (wf * 0.14).toFixed(3) + ')');
        wAuraGrad.addColorStop(1, 'rgba(255, 20, 40, 0)');
        ctx.fillStyle = wAuraGrad;
        ctx.fillRect(0, 0, ww, wh);

        // 2) Full-screen 4-edge red neon perimeter illumination
        var wEdgeAlpha = (wf * 0.52).toFixed(3);
        var wAmberAlpha = (wf * 0.20).toFixed(3);

        var wgLeft = ctx.createLinearGradient(0, 0, wedge, 0);
        wgLeft.addColorStop(0, 'rgba(255, 42, 68, ' + wEdgeAlpha + ')');
        wgLeft.addColorStop(0.5, 'rgba(255, 86, 36, ' + wAmberAlpha + ')');
        wgLeft.addColorStop(1, 'rgba(255, 20, 40, 0)');
        ctx.fillStyle = wgLeft;
        ctx.fillRect(0, 0, wedge, wh);

        var wgRight = ctx.createLinearGradient(ww, 0, ww - wedge, 0);
        wgRight.addColorStop(0, 'rgba(255, 42, 68, ' + wEdgeAlpha + ')');
        wgRight.addColorStop(0.5, 'rgba(255, 86, 36, ' + wAmberAlpha + ')');
        wgRight.addColorStop(1, 'rgba(255, 20, 40, 0)');
        ctx.fillStyle = wgRight;
        ctx.fillRect(ww - wedge, 0, wedge, wh);

        var wgTop = ctx.createLinearGradient(0, 0, 0, wedge);
        wgTop.addColorStop(0, 'rgba(255, 58, 82, ' + (wf * 0.46).toFixed(3) + ')');
        wgTop.addColorStop(1, 'rgba(255, 20, 40, 0)');
        ctx.fillStyle = wgTop;
        ctx.fillRect(0, 0, ww, wedge);

        var wgBot = ctx.createLinearGradient(0, wh, 0, wh - wedge);
        wgBot.addColorStop(0, 'rgba(255, 72, 48, ' + (wf * 0.36).toFixed(3) + ')');
        wgBot.addColorStop(1, 'rgba(255, 20, 40, 0)');
        ctx.fillStyle = wgBot;
        ctx.fillRect(0, wh - wedge, ww, wedge);

        // Crisp glowing red neon tube perimeter border
        ctx.strokeStyle = 'rgba(255, 110, 122, ' + (wf * 0.85).toFixed(3) + ')';
        ctx.lineWidth = 4 * s;
        ctx.strokeRect(2, 2, ww - 4, wh - 4);

        view.wrongFlash = Math.max(0, view.wrongFlash - dtSec * 1.35);
      }

      // 3) Expanding neon shockwave rings from pickup
      for (var br = view.bloomRings.length - 1; br >= 0; br--) {
        var ring = view.bloomRings[br];
        if (ring.delay > 0) {
          ring.delay -= dtSec;
          continue;
        }
        ring.t += dtSec;
        if (ring.t >= ring.dur) {
          view.bloomRings.splice(br, 1);
          continue;
        }
        var rt = ring.t / ring.dur;
        var rease = 1 - Math.pow(1 - rt, 3);
        var rad = (24 + rease * ring.maxR) * s;
        var rAlpha = Math.pow(1 - rt, 1.35);
        var rsp = worldToScreen(ring.wx, ring.wy);

        ctx.strokeStyle = 'rgba(' + ring.color + ', ' + (rAlpha * 0.34).toFixed(3) + ')';
        ctx.lineWidth = ring.width * 3.4 * s;
        ctx.beginPath();
        ctx.arc(rsp.x, rsp.y, rad, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(' + ring.color + ', ' + (rAlpha * 0.92).toFixed(3) + ')';
        ctx.lineWidth = ring.width * (1 - rt * 0.45) * s;
        ctx.beginPath();
        ctx.arc(rsp.x, rsp.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // Celebratory fluttering confetti ribbons
    for (var ci = view.confetti.length - 1; ci >= 0; ci--) {
      var cf = view.confetti[ci];
      cf.t += dtSec;
      if (cf.t >= cf.life) {
        view.confetti.splice(ci, 1);
        continue;
      }
      var dragMul = Math.pow(cf.drag, dtSec * 60);
      cf.vx *= dragMul;
      cf.vy = cf.vy * dragMul + cf.gravity * dtSec;
      cf.x += cf.vx * dtSec;
      cf.y += cf.vy * dtSec;
      cf.rot += cf.rotSpeed * dtSec;
      cf.tilt += cf.tiltSpeed * dtSec;

      var cFrac = cf.t / cf.life;
      var cAlpha = cFrac > 0.72 ? (1 - (cFrac - 0.72) / 0.28) : 1;
      var tumbleScale = Math.cos(cf.tilt);

      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.scale(1, Math.abs(tumbleScale) * 0.85 + 0.15);
      ctx.globalAlpha = Math.max(0, Math.min(1, cAlpha));
      ctx.fillStyle = cf.color;
      ctx.fillRect(-cf.w * 0.5, -cf.h * 0.5, cf.w, cf.h);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawCallouts(dtSec) {
    if (!view.callouts.length) return;
    var s = view.scale;
    var w = view.width;

    for (var i = view.callouts.length - 1; i >= 0; i--) {
      var co = view.callouts[i];
      co.t += dtSec;
      if (co.t >= co.life) {
        view.callouts.splice(i, 1);
        continue;
      }
      co.wy += 48 * dtSec;
      var frac = co.t / co.life;
      var alpha = frac < 0.15 ? (frac / 0.15) : (frac > 0.65 ? (1 - (frac - 0.65) / 0.35) : 1);
      var popScale = frac < 0.18 ? (0.82 + 0.18 * (frac / 0.18)) : 1;

      var sp = worldToScreen(co.wx, co.wy);
      var padX = 76 * s;
      var cx = Math.max(padX, Math.min(w - padX, sp.x));
      var cy = sp.y;
      var isBad = co.tone === 'bad';

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      ctx.font = '900 ' + Math.round(13.5 * s) + 'px system-ui, -apple-system, sans-serif';
      var textW = ctx.measureText(co.title).width;
      var boxW = Math.max(94 * s, textW + 24 * s);
      var boxH = co.sub ? 36 * s : 24 * s;

      ctx.fillStyle = isBad ? 'rgba(54, 10, 18, 0.90)' : 'rgba(5, 28, 54, 0.90)';
      ctx.strokeStyle = isBad ? '#ff5464' : '#5ef6ff';
      ctx.lineWidth = 1.8 * s;
      ctx.shadowColor = isBad ? 'rgba(255, 58, 78, 0.65)' : 'rgba(78, 242, 255, 0.65)';
      ctx.shadowBlur = 10 * s;

      var r = 8 * s;
      var x0 = -boxW * 0.5;
      var y0 = -boxH * 0.5;
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0);
      ctx.lineTo(x0 + boxW - r, y0);
      ctx.quadraticCurveTo(x0 + boxW, y0, x0 + boxW, y0 + r);
      ctx.lineTo(x0 + boxW, y0 + boxH - r);
      ctx.quadraticCurveTo(x0 + boxW, y0 + boxH, x0 + boxW - r, y0 + boxH);
      ctx.lineTo(x0 + r, y0 + boxH);
      ctx.quadraticCurveTo(x0, y0 + boxH, x0, y0 + boxH - r);
      ctx.lineTo(x0, y0 + r);
      ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isBad ? '#ffb4bc' : '#ffd54f';
      ctx.fillText(co.title, 0, co.sub ? -7 * s : 0);

      if (co.sub) {
        ctx.font = '800 ' + Math.round(10.5 * s) + 'px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = isBad ? '#ffffff' : '#b8f8ff';
        ctx.fillText(co.sub, 0, 8 * s);
      }

      ctx.restore();
    }
  }

  function drawFirstJunctionCues() {
    if (view.firstCueAlpha <= 0.02 || !app.running || app.pausedForPopup) return;
    var w = view.width;
    var h = view.height;
    var s = view.scale;
    var pulse = 0.65 + 0.35 * Math.sin(view.time * 6.5);
    var a = view.firstCueAlpha * pulse;
    var cy = h * 0.60;
    var offset = Math.sin(view.time * 5) * 4 * s;

    ctx.save();
    ctx.strokeStyle = 'rgba(94, 246, 255, ' + (a * 0.85).toFixed(3) + ')';
    ctx.fillStyle = 'rgba(180, 252, 255, ' + (a * 0.78).toFixed(3) + ')';
    ctx.lineWidth = 3 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#4ef2ff';
    ctx.shadowBlur = 10 * s;

    // Left chevron (<)
    var lx = 26 * s - offset;
    ctx.beginPath();
    ctx.moveTo(lx + 8 * s, cy - 12 * s);
    ctx.lineTo(lx - 4 * s, cy);
    ctx.lineTo(lx + 8 * s, cy + 12 * s);
    ctx.stroke();

    // Right chevron (>)
    var rx = w - 26 * s + offset;
    ctx.beginPath();
    ctx.moveTo(rx - 8 * s, cy - 12 * s);
    ctx.lineTo(rx + 4 * s, cy);
    ctx.lineTo(rx - 8 * s, cy + 12 * s);
    ctx.stroke();

    ctx.font = '800 ' + Math.round(9.5 * s) + 'px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LEFT', lx + 4 * s, cy + 23 * s);
    ctx.fillText('RIGHT', rx - 4 * s, cy + 23 * s);
    ctx.restore();
  }

  function showWarningToast(text, durationMs) {
    dom.hintToast.textContent = text;
    dom.hintToast.classList.add('is-visible');
    if (app.toastTimer) clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(function () {
      dom.hintToast.classList.remove('is-visible');
    }, durationMs || 2400);
  }

  function handlePickEvent(evt) {
    if (!evt) return;
    if (evt.type === 'skip') {
      view.correctStreak = 0;
      if (evt.skipWarning) {
        Sfx.collectWrong();
        triggerHaptic('wrong');
        view.gridRedFlash = 1.0;
        view.wrongFlash = 1.0;
        view.shakeTime = 0.56;
        if (dom.screenPlay) {
          dom.screenPlay.classList.remove('is-wrong-shake');
          void dom.screenPlay.offsetWidth;
          dom.screenPlay.classList.add('is-wrong-shake');
          setTimeout(function () {
            if (dom.screenPlay) dom.screenPlay.classList.remove('is-wrong-shake');
          }, 560);
        }
        showGameOverPopup();
      }
      return;
    }

    var head = Core.sampleTrainPathAt(app.world, app.world.trainY);

    if (evt.type === 'new') {
      view.correctStreak += 1;
      Sfx.collectNew(view.correctStreak);
      triggerHaptic('correct');
      view.gridGreenFlash = 1.0;
      view.gridRedFlash = 0;
      view.couplePulse = 1.0;
      view.attachAnim = {
        proc: evt.proc,
        slotIndex: evt.newCount - 1,
        startTrainY: app.world.trainY,
        t: 0,
        dur: 0.65
      };
      renderCollectedTray(evt.newCount - 1);
      spawnBurst(head.x, head.y, '#5ef6ff', 18);
      spawnCallout(head.x, head.y + 42, '+1 ' + evt.proc.label.toUpperCase(), evt.newCount + ' / ' + Core.TOTAL_PROCEDURES, 'good');
      triggerCorrectCelebration(head.x, head.y);
      showCorrectBanner(evt.newCount);

      if (evt.completed) {
        app.completeTransitionTimer = setTimeout(showCompletionScreen, 1100);
      }
    } else if (evt.type === 'duplicate') {
      view.correctStreak = 0;
      Sfx.collectWrong();
      triggerHaptic('wrong');
      view.gridRedFlash = 1.0;
      view.gridGreenFlash = 0;
      app.pausedForPopup = true;
      var lostCount = (evt.removedIds && evt.removedIds.length) ? evt.removedIds.length : 0;
      spawnBurst(head.x, head.y - 40, '#ff4d4d', 24);
      spawnCallout(head.x, head.y + 24, 'DUPLICATE!', lostCount > 0 ? ('-' + lostCount + ' COMPARTMENTS') : 'ALREADY COLLECTED', 'bad');
      triggerWrongEffect(head.x, head.y, evt);
      if (app.dupDelayTimer) clearTimeout(app.dupDelayTimer);
      app.dupDelayTimer = setTimeout(function () {
        app.dupDelayTimer = null;
        if (app.screen === 'play') {
          showDupPopup(evt);
        }
      }, 620);
    }
  }

  function applyDirection(dir) {
    if (!app.world || !app.running || app.pausedForPopup) return;
    var res = Core.setSwitchDirection(app.world, dir);
    if (res.changed) {
      view.hasSteeredOnce = true;
      Sfx.switchTrack(res.dir);
      triggerHaptic('switch');
      view.switchPulse = 1.0;
    }
  }

  function loop(ts) {
    var dtSec = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    view.time += dtSec;

    if (app.screen === 'play' && app.world) {
      if (app.running && !app.pausedForPopup) {
        var stepRes = Core.stepWorld(app.world, dtSec);
        if (stepRes.newlyLocked) {
          view.switchLockFlash = 1.0;
          spawnBurst(stepRes.newlyLocked.baseX, stepRes.newlyLocked.splitY, '#ffd54f', 10);
        }
        // Detect Scanner Gateway Light-Curtain entry per bay
        for (var gs = 0; gs < app.world.segments.length; gs++) {
          var gseg = app.world.segments[gs];
          if (gseg.index >= 0 && !gseg.bayScanned && app.world.trainY >= gseg.startY + gseg.length * 0.20) {
            gseg.bayScanned = true;
            view.bayScanFlash = 1.0;
            Sfx.bayPass();
          }
        }
        if (stepRes.pickEvent) {
          handlePickEvent(stepRes.pickEvent);
        }
      }

      var headPose = Core.sampleTrainPathAt(app.world, app.world.trainY);
      view.camX += (headPose.x - view.camX) * Math.min(1, dtSec * 8.5);

      // Update reactive environment timers, coupling pulse, scanner gate, & steering cues
      view.gridGreenFlash = Math.max(0, view.gridGreenFlash - dtSec * 0.92);
      view.gridRedFlash = Math.max(0, view.gridRedFlash - dtSec * 0.92);
      view.switchPulse = Math.max(0, view.switchPulse - dtSec * 2.2);
      view.switchLockFlash = Math.max(0, view.switchLockFlash - dtSec * 2.4);
      view.couplePulse = Math.max(0, view.couplePulse - dtSec * 1.15);
      view.bayScanFlash = Math.max(0, view.bayScanFlash - dtSec * 1.9);
      if (app.world.junctionsPassed >= 1 || view.hasSteeredOnce) {
        view.firstCueAlpha = Math.max(0, view.firstCueAlpha - dtSec * 1.8);
      }
      var activeJ = Core.getActiveJunction(app.world);
      var targetSteer = activeJ ? activeJ.selectedDir : 0;
      view.steerGlow += (targetSteer - view.steerGlow) * Math.min(1, dtSec * 7.5);

      // Subtle curve rail sparks while rounding branches
      if (app.running && !app.pausedForPopup && Math.abs(headPose.angle) > 0.09) {
        view.curveSparkCd -= dtSec;
        if (view.curveSparkCd <= 0) {
          view.curveSparkCd = 0.055;
          var sideSign = Math.random() < 0.5 ? -1 : 1;
          view.sparks.push({
            wx: headPose.x + sideSign * 13,
            wy: headPose.y - 22,
            vx: sideSign * (28 + Math.random() * 28),
            vy: -36 - Math.random() * 28,
            t: 0,
            life: 0.24,
            r: 2.3,
            color: Math.random() < 0.55 ? '#ffd54f' : '#78f6ff'
          });
        }
      }

      var shakeX = 0;
      var shakeY = 0;
      if (view.shakeTime > 0) {
        view.shakeTime = Math.max(0, view.shakeTime - dtSec);
        var decay = view.shakeTime / 0.56;
        var amp = 9 * view.scale * decay;
        shakeX = (Math.sin(view.time * 82) + Math.cos(view.time * 116)) * 0.5 * amp;
        shakeY = (Math.cos(view.time * 94) - Math.sin(view.time * 66)) * 0.5 * amp;
      }

      ctx.save();
      if (shakeX || shakeY) {
        ctx.translate(shakeX, shakeY);
      }
      drawLabFloor(dtSec);
      drawLabProps();
      drawAllTracksAndPickups();
      drawTrain(dtSec);
      drawTunnelsOverTrain();
      ctx.restore();

      updateAndDrawParticles(dtSec);
      drawCallouts(dtSec);
      drawFirstJunctionCues();
    }

    requestAnimationFrame(loop);
  }

  // ==================== EVENT BINDING ====================
  function bindEvents() {
    // Unlock Web Audio on first user interaction
    document.addEventListener('pointerdown', function () { Sfx.unlock(); }, { once: true });

    // Global chrome
    dom.btnClose.addEventListener('click', function () {
      window.location.href = '../../index.html#rc-games';
    });

    dom.btnFullscreen.addEventListener('click', function () {
      var doc = document;
      var el = document.documentElement;
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el.requestFullscreen) el.requestFullscreen().catch(function () { });
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (doc.exitFullscreen) doc.exitFullscreen().catch(function () { });
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      }
    });

    // Page 1: Splash -> Page 2 Demo (first time only) or straight to Page 3 Speed Select
    dom.btnSplashNext.addEventListener('click', function () {
      Sfx.click();
      if (hasSeenDemo()) {
        showScreen('speed');
      } else {
        updateDemoStep(1);
        showScreen('demo');
      }
    });

    // Page 2: Demo 1/4 -> 2/4 -> 3/4 -> 4/4 -> Page 3 Speed Select
    dom.btnDemoNext.addEventListener('click', function () {
      Sfx.click();
      if (app.demoStep < 4) {
        updateDemoStep(app.demoStep + 1);
      } else {
        markDemoSeen();
        showScreen('speed');
      }
    });

    // Page 3: Speed Selector
    for (var i = 0; i < dom.speedOptions.length; i++) {
      dom.speedOptions[i].addEventListener('click', function () {
        Sfx.click();
        selectSpeed(this.getAttribute('data-speed'));
      });
    }

    dom.btnSpeedPlay.addEventListener('click', function () {
      Sfx.click();
      prepareGameplay(app.selectedSpeed, false);
    });

    dom.btnSpeedDemo.addEventListener('click', function () {
      Sfx.click();
      updateDemoStep(1);
      showScreen('demo');
    });

    // Page 4: Pre-start START button (Touch controls only)
    dom.btnStartGo.addEventListener('click', function () {
      Sfx.unlock();
      Sfx.startHorn();
      dom.startOverlay.classList.add('is-hidden');
      app.running = true;
      Sfx.switchBgm('game', 1200);
      setControlMode('touch', true);
    });

    // Tap to dismiss duplicate popup early (guarded for 600ms against accidental steering taps)
    dom.popupDupBackdrop.addEventListener('click', function () {
      if (performance.now() - (app.dupShownAt || 0) < 600) return;
      dismissDupPopup();
    });

    // Page 5-3: Game Over actions (Home / Try Again)
    if (dom.btnGameoverHome) {
      dom.btnGameoverHome.addEventListener('click', function () {
        Sfx.click();
        if (dom.popupGameoverBackdrop) dom.popupGameoverBackdrop.classList.remove('is-visible');
        showScreen('speed');
      });
    }
    if (dom.btnGameoverRetry) {
      dom.btnGameoverRetry.addEventListener('click', function () {
        Sfx.click();
        prepareGameplay(app.selectedSpeed, true);
      });
    }

    // Canvas steering (50/50 Touch only)
    dom.canvas.addEventListener('pointerdown', function (e) {
      if (!app.running || app.pausedForPopup) return;
      var rect = dom.stage.getBoundingClientRect();
      var tappedDir = (e.clientX < rect.left + rect.width * 0.5) ? -1 : 1;
      var active = Core.getActiveJunction(app.world);
      var nextDir = (active && active.selectedDir === tappedDir) ? 0 : tappedDir;
      applyDirection(nextDir);
      flashTouchSide(tappedDir);
    });

    // Keyboard support for desktop testing
    window.addEventListener('keydown', function (e) {
      if (app.screen !== 'play' || !app.running || app.pausedForPopup) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') applyDirection(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') applyDirection(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') applyDirection(0);
    });

    // Page 6: Completion actions
    dom.btnCompletePrimary.addEventListener('click', function () {
      Sfx.click();
      var outcome = app.lastCompletion;
      if (outcome && outcome.page === '6-1') {
        prepareGameplay('medium', true);
      } else if (outcome && outcome.page === '6-2') {
        prepareGameplay('fast', true);
      } else {
        prepareGameplay(app.selectedSpeed, true);
      }
    });

    dom.btnCompleteHome.addEventListener('click', function () {
      Sfx.click();
      showScreen('speed');
    });

    document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', function () { setTimeout(resizeCanvas, 120); });
  }

  function preloadGameAssets() {
    var imgPaths = [
      'next-button.webp',
      'page-1/page-1-bg.webp',
      'page-2/demo-panel.webp',
      'page-2/page-2-1-bg.webp?v=2',
      'page-2/page-2-2-bg.webp?v=2',
      'page-2/page-2-3.gif',
      'page-2/page-2-4-bg.webp?v=2',
      'page-3/page-3-1-bg.webp',
      'page-3/play-button.webp',
      'page-3/demo-button.webp',
      'page-4/engine.webp',
      'page-4/compartment.webp',
      'page-4/tunnel.webp',
      'page-4/start-button.webp',
      'page-4/bg-element-3.webp',
      'page-4/bg-element-4.webp',
      'page-4/bg-element-5.webp',
      'page-4/bg-element-7.webp',
      'page-4/bg-element-8.webp',
      'page-4/bg-element-9.webp',
      'page-4/bg-element-10.webp',
      'page-5/page-5-1-correct-answer-pop-up.webp',
      'page-5/page-5-2-already-collected-pop-up.webp',
      'page-5/page-5-3-game-over-pop-up.webp',
      'page-5/try-again-button.webp',
      'page-6/page-6-1-bg-competion-of-slow.webp',
      'page-6/page-6-2-bg-competion-of-medium.webp',
      'page-6/page-6-2-star-earned-1.webp',
      'page-6/page-6-3-bg-completion-of-fast.webp',
      'page-6/page-6-3-star-earned-2.webp',
      'page-6/page-6-4-all-10-stars-completed.webp',
      'page-6/page-6-4-star-added-1.webp',
      'page-6/page-6-5-after-completion-of-10-stars.webp?v=2',
      'page-6/star.webp',
      'page-6/play-next-button.webp',
      'page-6/play-again-button.webp',
      'page-6/home-button.webp'
    ];
    for (var pi = 0; pi < Core.PROCEDURES.length; pi++) {
      imgPaths.push(Core.PROCEDURES[pi].sprite);
    }

    var audioCount = 6; // 2 BGM + 4 SFX
    var total = imgPaths.length + audioCount;
    var loaded = 0;
    var finished = false;

    var updateProgress = function () {
      loaded = Math.min(total, loaded + 1);
      var pct = Math.round((loaded / total) * 100);
      if (dom.splashLoaderFill) dom.splashLoaderFill.style.width = pct + '%';
      if (dom.splashLoaderPct) dom.splashLoaderPct.textContent = pct + '%';
    };

    var finishLoading = function () {
      if (finished) return;
      finished = true;
      if (dom.splashLoaderFill) dom.splashLoaderFill.style.width = '100%';
      if (dom.splashLoaderPct) dom.splashLoaderPct.textContent = '100%';
      setTimeout(function () {
        if (dom.splashLoader) dom.splashLoader.hidden = true;
        if (dom.btnSplashNext) dom.btnSplashNext.hidden = false;
      }, 160);
    };

    var imgPromises = imgPaths.map(function (rel) {
      return new Promise(function (resolve) {
        var im = new Image();
        var settled = false;
        var done = function () {
          if (settled) return;
          settled = true;
          updateProgress();
          resolve();
        };
        im.onload = done;
        im.onerror = done;
        im.src = ASSET_BASE + rel;
        if (im.complete) done();
      });
    });

    var audioPromise = Sfx.preload(updateProgress);
    var failsafeTimer = setTimeout(finishLoading, 8000);

    Promise.all([Promise.all(imgPromises), audioPromise]).then(function () {
      clearTimeout(failsafeTimer);
      finishLoading();
    });
  }

  function init() {
    preloadGameAssets();
    initEnvironmentPools();
    initCollectedTray();
    resizeCanvas();
    selectSpeed('slow');
    setControlMode('touch', false);
    bindEvents();
    showScreen('splash');
    lastTs = performance.now();
    requestAnimationFrame(loop);
  }

  init();
})();
