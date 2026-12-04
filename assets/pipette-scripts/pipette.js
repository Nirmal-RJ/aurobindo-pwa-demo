(function () {
  'use strict';

  var Core = window.PipetteCore;
  if (!Core) {
    console.error('PipetteCore missing');
    return;
  }

  // Asset manifest for preloading
  var DEMO_SLIDES = [
    '../pipette-assets/page-2/page-2-1.webp',
    '../pipette-assets/page-2/page-2-2.gif',
    '../pipette-assets/page-2/page-2-3.webp',
    '../pipette-assets/page-2/page-2-4.webp'
  ];

  var STATIC_ASSETS = [
    '../pipette-assets/page-1/page-1-bg.webp',
    '../pipette-assets/next-button.webp',
    '../pipette-assets/play-again-button.webp',
    '../pipette-assets/page-3/updated-hand.webp',
    '../pipette-assets/page-3/pipette.webp',
    '../pipette-assets/page-3/water-ripple.webp',
    '../pipette-assets/page-3/question-number-panel.webp',
    '../pipette-assets/page-4/page-4-pop-up.webp',
    '../pipette-assets/page-5/question-panel-pop-up.webp',
    '../pipette-assets/page-5/right-button.webp',
    '../pipette-assets/page-5/wrong-button.webp',
    '../pipette-assets/page-6/page-6-pop-up.webp',
    '../pipette-assets/page-7/page-7-pop-up.webp',
    '../pipette-assets/page-8/page-8-pop-up.webp',
    '../pipette-assets/page-9/page-9-pop-up.webp',
    '../pipette-assets/page-10/page-10-pop-up.webp'
  ];

  // Smooth crossfading BGM + SFX audio controller
  var BGM_MENU_VOL = 0.42;
  var BGM_GAME_VOL = 0.26;
  var BGM_DUCK_VOL = 0.09;

  function createLoopAudio(src) {
    var a = new Audio(src);
    a.loop = true;
    a.preload = 'auto';
    a.volume = 0;
    return a;
  }

  function createSfxAudio(src, vol) {
    var a = new Audio(src);
    a.preload = 'auto';
    a.volume = vol !== undefined ? vol : 0.85;
    return a;
  }

  var SFX_SOURCES = {
    correct: { src: '../pipette-assets/audio/correctanswer.mp3', vol: 0.90 },
    wrong: { src: '../pipette-assets/audio/wronganswer.mp3', vol: 0.90 },
    jackpot: { src: '../pipette-assets/audio/jackpot.mp3?v=2', vol: 0.90 },
    handSink: { src: '../pipette-assets/audio/handsink.mp3', vol: 0.92 },
    bangleLost: { src: '../pipette-assets/audio/bangle-lost.mp3?v=2', vol: 0.94 },
    bangleEarn: { src: '../pipette-assets/audio/bangle-earn.mp3', vol: 0.94 }
  };

  var PipetteAudio = {
    muted: false,
    unlocked: false,
    activeBgmName: null, // 'menu' | 'game'
    ducked: false,
    sfxDucked: false,
    sfxDuckTimerId: null,
    fadeRafId: null,
    audioCtx: null,
    sfxBuffers: {},
    sfxLoading: false,
    bgm: {
      menu: createLoopAudio('../pipette-assets/audio/menubgm.mp3'),
      game: createLoopAudio('../pipette-assets/audio/gamebgm.mp3')
    },
    tracks: {
      splash: null,
      correct: createSfxAudio(SFX_SOURCES.correct.src, SFX_SOURCES.correct.vol),
      wrong: createSfxAudio(SFX_SOURCES.wrong.src, SFX_SOURCES.wrong.vol),
      jackpot: createSfxAudio(SFX_SOURCES.jackpot.src, SFX_SOURCES.jackpot.vol),
      handSink: createSfxAudio(SFX_SOURCES.handSink.src, SFX_SOURCES.handSink.vol),
      bangleLost: createSfxAudio(SFX_SOURCES.bangleLost.src, SFX_SOURCES.bangleLost.vol),
      bangleEarn: createSfxAudio(SFX_SOURCES.bangleEarn.src, SFX_SOURCES.bangleEarn.vol),
      hit: null,
      shield: null,
      win: null,
      gameover: null
    },
    _ensureWebAudio: function () {
      var self = this;
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!self.audioCtx) {
        try {
          self.audioCtx = new Ctx();
        } catch (_) {
          return;
        }
      }
      if (self.audioCtx.state === 'suspended') {
        self.audioCtx.resume().catch(function () {});
      }
      if (!self.sfxLoading) {
        self.sfxLoading = true;
        Object.keys(SFX_SOURCES).forEach(function (key) {
          fetch(SFX_SOURCES[key].src)
            .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
            .then(function (buf) {
              if (!buf || !self.audioCtx) return null;
              return self.audioCtx.decodeAudioData(buf.slice(0));
            })
            .then(function (decoded) {
              if (decoded) {
                self.sfxBuffers[key] = decoded;
              }
            })
            .catch(function () {});
        });
      }
    },
    _targetVolumeFor: function (name) {
      if (this.muted || name !== this.activeBgmName) return 0;
      if (this.ducked || this.sfxDucked) return BGM_DUCK_VOL;
      return name === 'game' ? BGM_GAME_VOL : BGM_MENU_VOL;
    },
    _runFade: function (durationMs) {
      var self = this;
      if (self.fadeRafId) {
        cancelAnimationFrame(self.fadeRafId);
        self.fadeRafId = null;
      }
      var dur = Math.max(120, durationMs || 1100);
      var startTs = performance.now();
      var startVols = {
        menu: self.bgm.menu.volume,
        game: self.bgm.game.volume
      };
      var endVols = {
        menu: self._targetVolumeFor('menu'),
        game: self._targetVolumeFor('game')
      };

      // Ensure incoming track is playing (at volume 0) before ramping up
      ['menu', 'game'].forEach(function (key) {
        if (endVols[key] > 0 && self.bgm[key].paused) {
          self.bgm[key].play().catch(function () {});
        }
      });

      function step(now) {
        var t = Math.min(1, (now - startTs) / dur);
        // Smooth ease-in-out curve for seamless crossfade
        var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        ['menu', 'game'].forEach(function (key) {
          var v = startVols[key] + (endVols[key] - startVols[key]) * ease;
          self.bgm[key].volume = Math.max(0, Math.min(1, v));
        });
        if (t < 1) {
          self.fadeRafId = requestAnimationFrame(step);
        } else {
          self.fadeRafId = null;
          // Pause any track that finished fading out to 0
          ['menu', 'game'].forEach(function (key) {
            if (endVols[key] === 0 && !self.bgm[key].paused) {
              self.bgm[key].pause();
            }
          });
        }
      }
      self.fadeRafId = requestAnimationFrame(step);
    },
    switchBgm: function (name, fadeMs) {
      if (name !== 'menu' && name !== 'game') return;
      var changed = this.activeBgmName !== name;
      this.activeBgmName = name;
      if (!this.unlocked) return;
      if (changed || this.bgm[name].paused || this.bgm[name].volume !== this._targetVolumeFor(name)) {
        this._runFade(fadeMs !== undefined ? fadeMs : 1200);
      }
    },
    setDucked: function (isDucked, fadeMs) {
      var next = Boolean(isDucked);
      if (this.ducked === next) return;
      this.ducked = next;
      if (this.unlocked && this.activeBgmName) {
        this._runFade(fadeMs !== undefined ? fadeMs : 450);
      }
    },
    unlock: function () {
      var self = this;
      self._ensureWebAudio();
      if (self.unlocked) return;
      self.unlocked = true;

      // Silently prime HTML5 <audio> fallbacks inside user gesture so iOS/Android never block them
      Object.keys(self.tracks).forEach(function (key) {
        var a = self.tracks[key];
        if (!a) return;
        var prevVol = a.volume;
        a.volume = 0;
        var p = a.play();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            a.pause();
            a.currentTime = 0;
            a.volume = prevVol;
          }).catch(function () {
            a.volume = prevVol;
          });
        } else {
          a.pause();
          a.currentTime = 0;
          a.volume = prevVol;
        }
      });

      if (self.activeBgmName && !self.muted) {
        self._runFade(900);
      }
    },
    _duckForSfx: function (durationMs) {
      var self = this;
      if (self.sfxDuckTimerId) {
        clearTimeout(self.sfxDuckTimerId);
        self.sfxDuckTimerId = null;
      }
      if (!self.sfxDucked) {
        self.sfxDucked = true;
        if (self.unlocked && self.activeBgmName && !self.muted) {
          self._runFade(150);
        }
      }
      self.sfxDuckTimerId = setTimeout(function () {
        self.sfxDuckTimerId = null;
        self.sfxDucked = false;
        if (self.unlocked && self.activeBgmName && !self.muted) {
          self._runFade(520);
        }
      }, Math.max(650, durationMs || 1200));
    },
    play: function (name) {
      if (this.muted) return;
      var spec = SFX_SOURCES[name];
      // Primary: Web Audio API buffer playback (100% reliable inside rAF/setTimeout on iOS & Android)
      if (this.audioCtx && this.sfxBuffers[name]) {
        try {
          if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(function () {});
          }
          var buf = this.sfxBuffers[name];
          this._duckForSfx(Math.round((buf.duration || 1.1) * 1000) + 150);
          var src = this.audioCtx.createBufferSource();
          src.buffer = buf;
          var gain = this.audioCtx.createGain();
          gain.gain.value = spec ? spec.vol : 0.92;
          src.connect(gain);
          gain.connect(this.audioCtx.destination);
          src.start(0);
          return;
        } catch (_) {}
      }
      // Fallback: HTML5 Audio element
      var audio = this.tracks[name];
      if (!audio) return;
      try {
        this._duckForSfx(1200);
        audio.currentTime = 0;
        audio.play().catch(function () {});
      } catch (_) {}
    },
    setMuted: function (flag) {
      this.muted = Boolean(flag);
      if (this.unlocked && this.activeBgmName) {
        this._runFade(350);
      } else if (this.muted) {
        this.bgm.menu.pause();
        this.bgm.game.pause();
      }
    }
  };
  window.PipetteAudio = PipetteAudio;

  // DOM References
  var dom = {
    stage: document.getElementById('game-stage'),
    btnClose: document.getElementById('btn-global-close'),
    btnAudio: document.getElementById('btn-audio-toggle'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    screenLoader: document.getElementById('screen-loader'),
    loaderFill: document.getElementById('loader-bar-fill'),
    loaderPct: document.getElementById('loader-pct'),
    screenTitle: document.getElementById('screen-title'),
    btnTitleNext: document.getElementById('btn-title-next'),
    screenDemo: document.getElementById('screen-demo'),
    demoImg: document.getElementById('demo-slide-img'),
    demoDots: document.querySelectorAll('#demo-dots .demo-dot'),
    btnDemoNext: document.getElementById('btn-demo-next'),
    screenGame: document.getElementById('screen-game'),
    canvas: document.getElementById('river-canvas'),
    hudQuestionCount: document.getElementById('hud-question-count'),
    swipeHint: document.getElementById('swipe-hint'),
    modalBackdrop: document.getElementById('modal-backdrop'),
    popupPage4: document.getElementById('popup-page-4'),
    popupPage5: document.getElementById('popup-page-5'),
    popupPage6: document.getElementById('popup-page-6'),
    popupPage7: document.getElementById('popup-page-7'),
    popupPage8: document.getElementById('popup-page-8'),
    popupPage9: document.getElementById('popup-page-9'),
    popupPage10: document.getElementById('popup-page-10'),
    questionHeading: document.getElementById('question-heading'),
    questionBodyText: document.getElementById('question-body-text'),
    btnAnswerRight: document.getElementById('btn-answer-right'),
    btnAnswerWrong: document.getElementById('btn-answer-wrong'),
    btnGameoverReplay: document.getElementById('btn-gameover-replay'),
    btnWinReplay: document.getElementById('btn-win-replay')
  };

  var ctx = dom.canvas.getContext('2d');
  var imageCache = {};
  var trimCache = {};
  var handWristSlots = null; // measured exact forearm center & width for all 5 kada rows
  var demoIndex = 0;
  var activeScreen = 'loader';
  var gameState = null;
  var rafId = null;
  var lastFrameTs = 0;
  var feedbackTimerId = null;
  var fireworkTimerId = null;
  var swipeHintTimerId = null;
  var activeDismissiblePopup = false;
  var popupOpenedAt = 0;

  // Runtime river simulation state
  var sim = {
    width: 360,
    height: 640,
    dpr: 1,
    riverTime: 0,
    currentRiverSpeed: 0.21,
    playerX: 0.5,          // normalized 0..1
    playerVx: 0,           // horizontal velocity (stage-widths/sec) for physical water inertia
    targetPlayerX: 0.5,    // normalized 0..1
    playerTilt: 0,
    invulnMs: 0,
    spawnCooldownMs: 900,
    lastLaneIndex: -1,
    lastObstacleId: null,
    boatCooldown: 0,
    obstacleBag: [],
    obstaclesSinceSwimmer: 3, // trump-card pacing: croc/shark appear every ~5-6 obstacles
    nextSwimmerGap: 5,
    obstacles: [],
    shatterFx: [],
    gainFx: [],
    heroKadaAnim: null, // { type: 'gain'|'break', kadaIndex, t, duration, onComplete }
    pipetteDropAnim: null, // { t, duration, startX, startY, waterY, bubbles, onComplete }
    fireworkAnim: null, // { t, duration, bursts, onComplete }
    camera: { zoom: 1, focusX: 0.5, focusY: 0.5 },
    hiddenKadaIndex: -1, // hides newly won kada on wrist until its fly-in animation lands
    pendingGainKadaIndex: -1,
    waterBands: [],
    waterRipples: [],
    dragging: false,
    dragPointerId: null,
    dragStartX: 0,
    dragStartPlayerX: 0.5,
    keys: { left: false, right: false }
  };

  function initWaterSurface() {
    // Soft, feathered river depth swells scrolling 1:1 with obstacle speed (zero hard oval edges)
    sim.waterBands = [];
    for (var i = 0; i < 24; i++) {
      sim.waterBands.push({
        y: (i / 24) + Math.random() * 0.03,
        x: 0.06 + (((i * 43 + 17) % 100) / 100) * 0.88,
        rxFrac: 0.24 + (((i * 31) % 100) / 100) * 0.24,
        ryPx: 14 + (i % 5) * 4.5,
        phase: i * 1.13,
        isDark: i % 2 === 0
      });
    }
    // Delicate, gently breathing sunlit surface ripple curves that give subtle living water motion
    sim.waterRipples = [];
    for (var j = 0; j < 18; j++) {
      sim.waterRipples.push({
        y: (j / 18) + Math.random() * 0.04,
        x: 0.08 + (((j * 53 + 11) % 100) / 100) * 0.84,
        halfW: 0.05 + (((j * 23) % 100) / 100) * 0.08,
        arch: 2.2 + (j % 3) * 1.1,
        alpha: 0.08 + (j % 4) * 0.025,
        phase: j * 1.47
      });
    }
  }

  function collectAllAssetPaths() {
    var list = STATIC_ASSETS.concat(DEMO_SLIDES);
    Core.KADA_DEFS.forEach(function (k) {
      list.push(k.intact, k.broken);
    });
    Core.OBSTACLE_DEFS.forEach(function (o) {
      list.push(o.src);
    });
    return list;
  }

  // Measure exact non-transparent bounding box so obstacle art scales consistently
  function measureTrimBounds(img) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) return { sx: 0, sy: 0, sw: 1, sh: 1 };
    try {
      var probe = document.createElement('canvas');
      probe.width = w;
      probe.height = h;
      var pctx = probe.getContext('2d');
      pctx.drawImage(img, 0, 0);
      var data = pctx.getImageData(0, 0, w, h).data;
      var minX = w, minY = h, maxX = -1, maxY = -1;
      for (var y = 0; y < h; y += 2) {
        var rowOffset = y * w * 4;
        for (var x = 0; x < w; x += 2) {
          if (data[rowOffset + x * 4 + 3] > 18) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) {
        return { sx: 0, sy: 0, sw: w, sh: h };
      }
      var pad = 2;
      var sx = Math.max(0, minX - pad);
      var sy = Math.max(0, minY - pad);
      var sw = Math.min(w - sx, (maxX - minX) + pad * 2 + 1);
      var sh = Math.min(h - sy, (maxY - minY) + pad * 2 + 1);
      return { sx: sx, sy: sy, sw: sw, sh: sh };
    } catch (_) {
      return { sx: 0, sy: 0, sw: w, sh: h };
    }
  }

  // Measure exact forearm left/right pixel bounds at each of the 5 wrist slots on hand-with-pipette.webp
  function measureHandWristSlots(img) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var yFracs = [0.53, 0.60, 0.67, 0.74, 0.81];
    var fallback = yFracs.map(function (yf, idx) {
      return { yFrac: yf, cxFrac: 0.46, wFrac: 0.24 + idx * 0.022 };
    });
    if (!w || !h) return fallback;
    try {
      var probe = document.createElement('canvas');
      probe.width = w;
      probe.height = h;
      var pctx = probe.getContext('2d');
      pctx.drawImage(img, 0, 0);
      var data = pctx.getImageData(0, 0, w, h).data;
      return yFracs.map(function (yf, idx) {
        var row = Math.min(h - 1, Math.max(0, Math.round(yf * h)));
        var rowOffset = row * w * 4;
        var minX = w, maxX = -1;
        for (var x = 0; x < w; x++) {
          if (data[rowOffset + x * 4 + 3] > 40) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
        if (maxX <= minX) return fallback[idx];
        return {
          yFrac: yf,
          cxFrac: ((minX + maxX) * 0.5) / w,
          wFrac: (maxX - minX) / w
        };
      });
    } catch (_) {
      return fallback;
    }
  }

  function preloadAssets(onDone) {
    var paths = collectAllAssetPaths();
    var trimSrcSet = {};
    Core.OBSTACLE_DEFS.forEach(function (o) { trimSrcSet[o.src] = true; });
    Core.KADA_DEFS.forEach(function (k) {
      trimSrcSet[k.intact] = true;
      trimSrcSet[k.broken] = true;
    });
    var handSrc = '../pipette-assets/page-3/updated-hand.webp';
    var pipetteSrc = '../pipette-assets/page-3/pipette.webp';
    var rippleSrc = '../pipette-assets/page-3/water-ripple.webp';
    trimSrcSet[pipetteSrc] = true;
    trimSrcSet[rippleSrc] = true;
    var total = paths.length;
    var loaded = 0;

    function tick() {
      loaded += 1;
      var pct = Math.min(100, Math.round((loaded / total) * 100));
      dom.loaderFill.style.width = pct + '%';
      dom.loaderPct.textContent = pct + '%';
      if (loaded >= total) {
        setTimeout(onDone, 180);
      }
    }

    paths.forEach(function (src) {
      var img = new Image();
      img.onload = function () {
        imageCache[src] = img;
        if (trimSrcSet[src]) {
          trimCache[src] = measureTrimBounds(img);
        }
        if (src === handSrc) {
          handWristSlots = measureHandWristSlots(img);
        }
        tick();
      };
      img.onerror = function () {
        tick();
      };
      img.src = src + '?v=46';
    });
  }

  function showScreen(name) {
    activeScreen = name;
    dom.screenLoader.classList.toggle('is-active', name === 'loader');
    dom.screenTitle.classList.toggle('is-active', name === 'title');
    dom.screenDemo.classList.toggle('is-active', name === 'demo');
    dom.screenGame.classList.toggle('is-active', name === 'game');
    if (name === 'title' || name === 'demo') {
      PipetteAudio.setDucked(false, 400);
      PipetteAudio.switchBgm('menu', 1200);
    } else if (name === 'game') {
      resizeCanvas();
      PipetteAudio.setDucked(false, 400);
      PipetteAudio.switchBgm('game', 1200);
    }
  }

  function renderDemoSlide() {
    dom.demoImg.src = DEMO_SLIDES[demoIndex];
    dom.demoImg.alt = 'How to Play Slide ' + (demoIndex + 1);
    dom.demoDots.forEach(function (dot, idx) {
      dot.classList.toggle('is-active', idx === demoIndex);
    });
  }

  function resizeCanvas() {
    var rect = dom.stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    sim.dpr = Math.min(window.devicePixelRatio || 1, 2);
    sim.width = rect.width;
    sim.height = rect.height;
    dom.canvas.width = Math.round(rect.width * sim.dpr);
    dom.canvas.height = Math.round(rect.height * sim.dpr);
    ctx.setTransform(sim.dpr, 0, 0, sim.dpr, 0, 0);
  }

  function updateHud() {
    if (!gameState) return;
    dom.hudQuestionCount.textContent = gameState.questionsAnswered + '/' + gameState.totalQuestions;
  }

  function hideAllPopups() {
    activeDismissiblePopup = false;
    dom.modalBackdrop.hidden = true;
    dom.popupPage4.hidden = true;
    dom.popupPage5.hidden = true;
    dom.popupPage6.hidden = true;
    dom.popupPage7.hidden = true;
    dom.popupPage8.hidden = true;
    dom.popupPage9.hidden = true;
    dom.popupPage10.hidden = true;
  }

  function clearFeedbackTimer() {
    if (feedbackTimerId) {
      clearTimeout(feedbackTimerId);
      feedbackTimerId = null;
    }
    if (fireworkTimerId) {
      clearTimeout(fireworkTimerId);
      fireworkTimerId = null;
    }
    sim.fireworkAnim = null;
  }

  function showFeedbackPopup(popupId, autoDismissMs) {
    hideAllPopups();
    clearFeedbackTimer();
    dom.modalBackdrop.hidden = false;
    var map = {
      'page-4': dom.popupPage4,
      'page-6': dom.popupPage6,
      'page-7': dom.popupPage7,
      'page-8': dom.popupPage8,
      'page-9': dom.popupPage9,
      'page-10': dom.popupPage10
    };
    var target = map[popupId];
    if (target) {
      target.hidden = false;
    }
    activeDismissiblePopup = (popupId === 'page-4' || popupId === 'page-6' || popupId === 'page-7' || popupId === 'page-8');
    popupOpenedAt = performance.now();
    if (autoDismissMs > 0) {
      feedbackTimerId = setTimeout(function () {
        dismissFeedbackPopup();
      }, autoDismissMs);
    }
  }

  function createFireworkBurst(cxFrac, cyFrac, delay, scale, palette) {
    var particles = [];
    var outerCount = Math.round(44 * scale);
    var innerCount = Math.round(20 * scale);
    for (var i = 0; i < outerCount; i++) {
      var ang = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.14;
      var speed = (155 + Math.random() * 125) * scale;
      particles.push({
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        size: (2.8 + Math.random() * 2.6) * Math.min(1.2, scale),
        color: palette[i % palette.length],
        glitter: i % 2 === 0
      });
    }
    for (var j = 0; j < innerCount; j++) {
      var ang2 = (Math.PI * 2 * j) / innerCount + Math.random() * 0.25;
      var speed2 = (65 + Math.random() * 65) * scale;
      particles.push({
        vx: Math.cos(ang2) * speed2,
        vy: Math.sin(ang2) * speed2,
        size: 2.4 + Math.random() * 2.0,
        color: '#fff8d6',
        glitter: true
      });
    }
    return {
      cxFrac: cxFrac,
      cyFrac: cyFrac,
      delay: delay,
      scale: scale,
      life: 1.05,
      coreColor: palette[0],
      particles: particles
    };
  }

  function startCustomFireworks(onComplete) {
    var confetti = [];
    var confColors = ['#ffd859', '#ff4d6d', '#4cc9f0', '#ffe999', '#ff9f1c', '#ffffff'];
    for (var c = 0; c < 36; c++) {
      confetti.push({
        x: 0.08 + Math.random() * 0.84,
        y: 0.08 + Math.random() * 0.42,
        vx: (Math.random() - 0.5) * 55,
        vy: 35 + Math.random() * 65,
        size: 3.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        color: confColors[c % confColors.length],
        delay: 0.12 + Math.random() * 0.45
      });
    }
    sim.fireworkAnim = {
      t: 0,
      duration: 1.65,
      bursts: [
        createFireworkBurst(0.50, 0.30, 0.00, 1.15, ['#ffe875', '#ffb703', '#fff6cc', '#ff595e']),
        createFireworkBurst(0.24, 0.42, 0.18, 0.92, ['#72efdd', '#ffd166', '#ffffff', '#4cc9f0']),
        createFireworkBurst(0.77, 0.39, 0.30, 0.95, ['#ff4d6d', '#ffd859', '#fff4cc', '#ff9f1c']),
        createFireworkBurst(0.35, 0.24, 0.46, 0.88, ['#ffe066', '#ff8fab', '#ffffff', '#ffbe0b']),
        createFireworkBurst(0.54, 0.35, 0.56, 1.28, ['#fff2a6', '#ffd000', '#ff6b35', '#ffffff'])
      ],
      confetti: confetti,
      onComplete: onComplete || null
    };
  }

  function showQuestionPopup(question, qIndex) {
    hideAllPopups();
    clearFeedbackTimer();
    PipetteAudio.setDucked(true, 300);

    // Play jackpot.mp3 slightly BEFORE the firework/confetti burst erupts
    PipetteAudio.play('jackpot');
    fireworkTimerId = setTimeout(function () {
      fireworkTimerId = null;
      startCustomFireworks(function () {
        dom.questionHeading.textContent = 'Question ' + (qIndex + 1) + '/' + gameState.totalQuestions;
        dom.questionBodyText.textContent = question.text;
        dom.modalBackdrop.hidden = false;
        dom.popupPage5.hidden = false;
      });
    }, 240);
  }

  function dismissFeedbackPopup() {
    clearFeedbackTimer();
    hideAllPopups();
    if (!gameState || gameState.status !== 'feedback') return;

    // If a newly won kada is waiting to fly onto the hand, play its prominent fly-in animation now!
    if (sim.pendingGainKadaIndex >= 0) {
      var gainIdx = sim.pendingGainKadaIndex;
      sim.pendingGainKadaIndex = -1;
      startHeroKadaGain(gainIdx, function () {
        completePostFeedbackTransition();
      });
      return;
    }

    completePostFeedbackTransition();
  }

  function completePostFeedbackTransition() {
    if (!gameState || gameState.status !== 'feedback') return;
    var res = Core.finishFeedback(gameState);
    if (res.nextStatus === 'won') {
      var progress = Core.loadProgress();
      progress.firstRunCompleted = true;
      progress.stars += 1;
      Core.saveProgress(progress);
      PipetteAudio.play('win');
      showFeedbackPopup('page-10', 0);
      return;
    }
    hideAllPopups();
    PipetteAudio.setDucked(false, 500);
    // Brief invulnerability + clear obstacles overlapping the hand zone on resume
    sim.invulnMs = 1500;
    sim.obstacles = sim.obstacles.filter(function (ob) {
      return ob.y < 0.56;
    });
    lastFrameTs = performance.now();
  }

  function startHeroKadaGain(kadaIndex, onComplete) {
    if (kadaIndex < 0 || kadaIndex >= Core.KADA_DEFS.length) {
      sim.hiddenKadaIndex = -1;
      if (onComplete) onComplete();
      return;
    }
    sim.hiddenKadaIndex = kadaIndex;
    PipetteAudio.play('bangleEarn');
    sim.heroKadaAnim = {
      type: 'gain',
      kadaIndex: kadaIndex,
      t: 0,
      duration: 1.2,
      onComplete: function () {
        sim.hiddenKadaIndex = -1;
        sim.gainFx.push({ kadaIndex: kadaIndex, t: 0, duration: 0.5 });
        if (onComplete) onComplete();
      }
    };
  }

  function startHeroKadaBreak(kadaIndex, onComplete) {
    if (kadaIndex < 0 || kadaIndex >= Core.KADA_DEFS.length) {
      if (onComplete) onComplete();
      return;
    }
    var sparks = [];
    for (var i = 0; i < 14; i++) {
      var ang = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.35;
      var spd = 75 + Math.random() * 115;
      sparks.push({
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        size: 2.5 + Math.random() * 3.5
      });
    }
    PipetteAudio.play('bangleLost');
    sim.heroKadaAnim = {
      type: 'break',
      kadaIndex: kadaIndex,
      t: 0,
      duration: 1.25,
      sparks: sparks,
      onComplete: onComplete || null
    };
  }

  function startPipetteDropAnim(onComplete) {
    var hand = getHandMetrics();
    var bubbles = [];
    for (var i = 0; i < 14; i++) {
      bubbles.push({
        dx: (Math.random() - 0.5) * hand.w * 0.72,
        vy: 34 + Math.random() * 52,
        r: 2.2 + Math.random() * 3.6,
        delay: 0.34 + Math.random() * 0.32
      });
    }
    var splashDrops = [];
    for (var j = 0; j < 12; j++) {
      var side = (j % 2 === 0 ? -1 : 1);
      splashDrops.push({
        vx: side * (24 + Math.random() * 68),
        vy: -(75 + Math.random() * 85),
        r: 2.2 + Math.random() * 2.8
      });
    }
    PipetteAudio.play('handSink');
    sim.pipetteDropAnim = {
      t: 0,
      duration: 1.45,
      startX: hand.cx,
      startY: hand.bottomY - hand.h * 0.74,
      waterY: hand.bottomY - hand.h * 0.045,
      handW: hand.w,
      bubbles: bubbles,
      splashDrops: splashDrops,
      onComplete: onComplete || null
    };
  }

  function startNewRun() {
    var progress = Core.loadProgress();
    var isFirstTime = !progress.firstRunCompleted;
    gameState = Core.createGameState({ isFirstTime: isFirstTime });

    sim.playerX = 0.5;
    sim.playerVx = 0;
    sim.targetPlayerX = 0.5;
    sim.playerTilt = 0;
    sim.currentRiverSpeed = gameState.profile.baseSpeed;
    sim.invulnMs = 900;
    sim.spawnCooldownMs = 850;
    sim.obstacles = [];
    sim.lastObstacleId = null;
    sim.boatCooldown = 0;
    sim.obstacleBag = [];
    sim.obstaclesSinceSwimmer = 2;
    sim.nextSwimmerGap = 4 + Math.floor(Math.random() * 3); // 4..6 normal obstacles before first trump card
    sim.shatterFx = [];
    sim.gainFx = [];
    sim.heroKadaAnim = null;
    sim.pipetteDropAnim = null;
    sim.camera = { zoom: 1, focusX: 0.5, focusY: 0.5 };
    sim.hiddenKadaIndex = -1;
    sim.pendingGainKadaIndex = -1;
    sim.dragging = false;
    sim.dragPointerId = null;

    hideAllPopups();
    clearFeedbackTimer();
    updateHud();
    showScreen('game');

    // Show brief swipe hint at start of run
    dom.swipeHint.classList.add('is-visible');
    if (swipeHintTimerId) clearTimeout(swipeHintTimerId);
    swipeHintTimerId = setTimeout(function () {
      dom.swipeHint.classList.remove('is-visible');
    }, 2800);

    lastFrameTs = performance.now();
    if (!rafId) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function hasActiveSwimmer(minClearY) {
    var threshold = minClearY !== undefined ? minClearY : 0.72;
    return sim.obstacles.some(function (ob) {
      return ob.def.swimsDiagonally && ob.y < threshold;
    });
  }

  function pickObstacleSpawnX(widthNorm) {
    // 3 natural river lanes (left / center / right) with slight organic jitter
    var margin = Math.max(0.14, widthNorm * 0.52);
    var lanes = [
      Math.max(margin, 0.22),
      0.50,
      Math.min(1 - margin, 0.78)
    ];

    // Check obstacles currently in the upper river band so we never block all escape paths
    var upperObs = sim.obstacles.filter(function (ob) {
      return ob.y < 0.48;
    });

    // Build candidate lane order avoiding the previous lane when possible
    var laneIndices = [0, 1, 2].filter(function (i) { return i !== sim.lastLaneIndex; });
    if (Math.random() < 0.5 && laneIndices.length === 2) {
      laneIndices.reverse();
    }
    if (sim.lastLaneIndex >= 0) laneIndices.push(sim.lastLaneIndex);

    for (var i = 0; i < laneIndices.length; i++) {
      var idx = laneIndices[i];
      var jitter = (Math.random() - 0.5) * 0.08;
      var candidate = Math.max(margin, Math.min(1 - margin, lanes[idx] + jitter));

      // Ensure generous horizontal clearance from any upper obstacle
      var conflicts = upperObs.some(function (ob) {
        var minClear = (ob.wNorm + widthNorm) * 0.52 + 0.14;
        return Math.abs(ob.x - candidate) < minClear && Math.abs(ob.y - (-0.08)) < 0.34;
      });
      if (!conflicts) {
        sim.lastLaneIndex = idx;
        return candidate;
      }
    }

    return null; // Defer spawn briefly rather than creating an unfair wall
  }

  function spawnObstacle() {
    // Enforce minimum vertical breathing room from the topmost active obstacle
    var minTopY = (gameState && gameState.profile && gameState.profile.tier === 1) ? 0.24 : 0.19;
    var hasVeryRecentTop = sim.obstacles.some(function (ob) {
      return ob.y < minTopY;
    });
    if (hasVeryRecentTop) {
      sim.spawnCooldownMs = 260;
      return;
    }

    // Trump-card pacing for Crocodile & Shark: appear every ~4-6 obstacles, never overlapping
    var nonSwimmers = Core.OBSTACLE_DEFS.filter(function (o) { return !o.swimsDiagonally; });
    var swimmers = Core.OBSTACLE_DEFS.filter(function (o) { return o.swimsDiagonally; });
    var swimmerActive = hasActiveSwimmer(0.76);
    var upperCount = sim.obstacles.filter(function (ob) { return ob.y < 0.55; }).length;
    var canSpawnTrumpCard = !swimmerActive && upperCount < 2 && sim.obstaclesSinceSwimmer >= sim.nextSwimmerGap;

    var def;
    if (canSpawnTrumpCard) {
      def = swimmers[Math.floor(Math.random() * swimmers.length)];
      sim.obstaclesSinceSwimmer = 0;
      sim.nextSwimmerGap = 4 + Math.floor(Math.random() * 3); // 4..6 obstacles until next trump card
    } else {
      // Shuffle-bag + cooldown picker so boat and other obstacles never repeat consecutively
      if (!sim.obstacleBag || sim.obstacleBag.length === 0) {
        sim.obstacleBag = nonSwimmers.slice();
        for (var bi = sim.obstacleBag.length - 1; bi > 0; bi--) {
          var bj = Math.floor(Math.random() * (bi + 1));
          var btmp = sim.obstacleBag[bi];
          sim.obstacleBag[bi] = sim.obstacleBag[bj];
          sim.obstacleBag[bj] = btmp;
        }
      }
      var pickIdx = -1;
      for (var pi = 0; pi < sim.obstacleBag.length; pi++) {
        var candDef = sim.obstacleBag[pi];
        if (candDef.id === sim.lastObstacleId) continue;
        if (candDef.id === 'broken-boat' && sim.boatCooldown > 0) continue;
        pickIdx = pi;
        break;
      }
      if (pickIdx === -1) pickIdx = 0;
      def = sim.obstacleBag.splice(pickIdx, 1)[0];
      sim.lastObstacleId = def.id;
      if (def.id === 'broken-boat') {
        sim.boatCooldown = 3; // at least 3 other obstacles before another broken boat
      } else if (sim.boatCooldown > 0) {
        sim.boatCooldown -= 1;
      }
      sim.obstaclesSinceSwimmer += 1;
    }

    var img = imageCache[def.src];
    var bounds = trimCache[def.src];
    var aspect = bounds
      ? (bounds.sh / bounds.sw)
      : (img && img.naturalWidth ? (img.naturalHeight / img.naturalWidth) : 0.72);

    var sizeScale = 1;
    var wNorm = def.widthNorm;
    var hNorm = (wNorm * sim.width * aspect) / sim.height;
    var xNorm;
    var yNorm = -hNorm * 0.65;
    var vx = 0;
    var vyScale = 1;
    var facing = -1;
    var emergeTimer = 0;
    var emergeDuration = 0;
    var submergeAtY = 99; // >1 means never submerges early
    var submergeTimer = 0;
    var submergeDuration = 0.65;

    if (def.swimsDiagonally) {
      var tierFactor = gameState && gameState.profile && gameState.profile.tier === 1 ? 0.84 : 1.02;
      var dir = Math.random() < 0.5 ? -1 : 1;
      facing = dir;

      if (def.id === 'crocodile') {
        // Distinct little croc (quick & nimble), medium croc, and big croc (heavy & steady)
        var roll = Math.random();
        if (roll < 0.38) {
          // Little croc: smaller & noticeably quicker
          sizeScale = 0.66 + Math.random() * 0.16;
          vx = dir * (def.swimSpeedX || 0.16) * tierFactor * (1.22 + Math.random() * 0.22);
          vyScale = 1.18 + Math.random() * 0.16;
        } else if (roll < 0.72) {
          // Medium croc
          sizeScale = 0.90 + Math.random() * 0.15;
          vx = dir * (def.swimSpeedX || 0.16) * tierFactor * (0.98 + Math.random() * 0.18);
          vyScale = 1.10 + Math.random() * 0.12;
        } else {
          // Big croc: larger & steadier
          sizeScale = 1.14 + Math.random() * 0.16;
          vx = dir * (def.swimSpeedX || 0.16) * tierFactor * (0.78 + Math.random() * 0.15);
          vyScale = 1.04 + Math.random() * 0.08;
        }
      } else {
        // Shark natural size & speed variation
        sizeScale = 0.84 + Math.random() * 0.26;
        var sizeSpeedFactor = 1.10 - (sizeScale - 0.84) * 0.40;
        vx = dir * (def.swimSpeedX || 0.21) * tierFactor * sizeSpeedFactor * (0.90 + Math.random() * 0.22);
        vyScale = 1.14 + Math.random() * 0.16;
      }

      wNorm = def.widthNorm * sizeScale;
      hNorm = (wNorm * sim.width * aspect) / sim.height;

      // Crocodile sometimes emerges suddenly in the upper river (fair reaction distance)
      var suddenEmerge = def.id === 'crocodile' && Math.random() < 0.42;
      if (suddenEmerge) {
        xNorm = dir === -1
          ? (0.62 + Math.random() * 0.24)
          : (0.14 + Math.random() * 0.24);
        yNorm = 0.12 + Math.random() * 0.15;
        emergeDuration = 0.55;
        emergeTimer = 0.001;
      } else {
        // Spawn just off the chosen upper side bank so diagonal downstream path crosses naturally
        xNorm = dir === -1
          ? (1.0 + wNorm * 0.32)
          : (-wNorm * 0.32);
        yNorm = -hNorm * 0.35 + Math.random() * 0.14;
      }

      // Crocodile sometimes submerges back underwater mid/lower river
      if (def.id === 'crocodile' && Math.random() < 0.38) {
        submergeAtY = 0.48 + Math.random() * 0.24;
      }
    } else {
      xNorm = pickObstacleSpawnX(wNorm);
      if (xNorm === null) {
        sim.spawnCooldownMs = 300;
        return;
      }
    }

    // Subtle organic horizontal floating/sway per obstacle type so nothing feels static
    var isHeavyRock = (def.id === 'stone' || def.id === 'stone-v2' || def.id === 'stone-v3' || def.id === 'stone-v4' || def.id === 'mountain-tip');
    var isBuoy = (def.id === 'buoy');

    if (isBuoy && !hasActiveSwimmer(0.76)) {
      var buoyRoll = Math.random();
      if (buoyRoll < 0.52) {
        // Staggered Zig-Zag Buoy Slalom (2 buoys on first run, 3 buoys on returning runs) with lively sway
        var slalomCount = (gameState && gameState.profile && gameState.profile.tier === 1) ? 2 : 3;
        var startSide = Math.random() < 0.5 ? -1 : 1; // -1 = Left first, +1 = Right first
        var slalomStepY = (gameState && gameState.profile && gameState.profile.tier === 1) ? 0.31 : 0.27;
        var slalomBuoys = [];
        for (var sb = 0; sb < slalomCount; sb++) {
          var sideSign = (sb % 2 === 0) ? startSide : -startSide;
          var sx = sideSign < 0
            ? (0.21 + Math.random() * 0.07)
            : (0.72 + Math.random() * 0.07);
          slalomBuoys.push({
            def: def,
            x: sx,
            y: yNorm - sb * slalomStepY,
            vx: 0,
            vyScale: 1,
            facing: -1,
            wNorm: wNorm,
            hNorm: hNorm,
            bobPhase: sb * 1.4 + Math.random() * 0.8,
            driftAmp: 0.048 + Math.random() * 0.022,
            driftFreq: 2.25 + Math.random() * 0.45,
            swayTiltAmp: 0.13,
            emergeTimer: 0,
            emergeDuration: 0,
            submergeAtY: 99,
            submergeTimer: 0,
            submergeDuration: 0.65,
            alpha: 1,
            cleared: false
          });
        }
        if (Core.isArrivalWindowSafe(slalomBuoys[0], sim.obstacles, sim.currentRiverSpeed)) {
          for (var si = 0; si < slalomBuoys.length; si++) {
            sim.obstacles.push(slalomBuoys[si]);
          }
          // Give the slalom clean breathing room before the next obstacle spawns
          sim.spawnCooldownMs = 950 + (slalomCount - 1) * 520;
          return;
        }
      } else if (buoyRoll < 0.74 && sim.obstacles.length + 2 <= gameState.profile.maxActiveObstacles + 1) {
        // Navigable Twin-Side Buoy Gate (left + right channel markers)
        var leftX = 0.16 + Math.random() * 0.05;
        var rightX = 0.79 + Math.random() * 0.05;
        var gatePhase = Math.random() * Math.PI * 2;
        var leftBuoy = {
          def: def,
          x: leftX,
          y: yNorm,
          vx: 0,
          vyScale: 1,
          facing: -1,
          wNorm: wNorm,
          hNorm: hNorm,
          bobPhase: gatePhase,
          driftAmp: 0.020,
          driftFreq: 2.0,
          swayTiltAmp: 0.10,
          emergeTimer: 0,
          emergeDuration: 0,
          submergeAtY: 99,
          submergeTimer: 0,
          submergeDuration: 0.65,
          alpha: 1,
          cleared: false
        };
        var rightBuoy = {
          def: def,
          x: rightX,
          y: yNorm + (Math.random() - 0.5) * 0.04,
          vx: 0,
          vyScale: 1,
          facing: -1,
          wNorm: wNorm,
          hNorm: hNorm,
          bobPhase: gatePhase + Math.PI,
          driftAmp: 0.020,
          driftFreq: 2.0,
          swayTiltAmp: 0.10,
          emergeTimer: 0,
          emergeDuration: 0,
          submergeAtY: 99,
          submergeTimer: 0,
          submergeDuration: 0.65,
          alpha: 1,
          cleared: true // gate counts as 1 obstacle cleared, not 2
        };
        if (
          Core.isArrivalWindowSafe(leftBuoy, sim.obstacles, sim.currentRiverSpeed) &&
          Core.isArrivalWindowSafe(rightBuoy, sim.obstacles.concat([leftBuoy]), sim.currentRiverSpeed)
        ) {
          sim.obstacles.push(leftBuoy, rightBuoy);
          return;
        }
      }
    }

    var driftAmp = def.swimsDiagonally
      ? 0.004
      : (isBuoy
        ? (0.105 + Math.random() * 0.045)
        : (isHeavyRock ? (0.012 + Math.random() * 0.010) : (0.028 + Math.random() * 0.024)));
    var driftFreq = def.swimsDiagonally
      ? 3.8
      : (isBuoy
        ? (2.25 + Math.random() * 0.65)
        : (isHeavyRock ? (1.15 + Math.random() * 0.45) : (1.55 + Math.random() * 0.75)));
    var swayTiltAmp = def.swimsDiagonally
      ? 0.045
      : (isBuoy ? 0.15 : (isHeavyRock ? 0.028 : 0.085));

    var candidateOb = {
      def: def,
      x: xNorm,
      y: yNorm,
      vx: vx,
      vyScale: vyScale,
      facing: facing,
      wNorm: wNorm,
      hNorm: hNorm,
      bobPhase: Math.random() * Math.PI * 2,
      driftAmp: driftAmp,
      driftFreq: driftFreq,
      swayTiltAmp: swayTiltAmp,
      emergeTimer: emergeTimer,
      emergeDuration: emergeDuration,
      submergeAtY: submergeAtY,
      submergeTimer: submergeTimer,
      submergeDuration: submergeDuration,
      alpha: emergeDuration > 0 ? 0.05 : 1,
      cleared: false
    };

    // Strict navigability guard: verify this obstacle will NOT trap the player with existing obstacles
    if (!Core.isArrivalWindowSafe(candidateOb, sim.obstacles, sim.currentRiverSpeed)) {
      if (def.swimsDiagonally) {
        // Keep trump-card ready for the next clear window instead of burning its counter
        sim.obstaclesSinceSwimmer = sim.nextSwimmerGap;
      }
      sim.spawnCooldownMs = 340;
      return;
    }

    sim.obstacles.push(candidateOb);
  }

  function getHandMetrics() {
    // Compact, nimble hand (~20.5% of stage width across pipette tips)
    var handW = sim.width * 0.205;
    var handImg = imageCache['../pipette-assets/page-3/updated-hand.webp'];
    var aspect = handImg && handImg.naturalWidth ? (handImg.naturalHeight / handImg.naturalWidth) : 1.5;
    var handH = handW * aspect;
    var centerX = sim.playerX * sim.width;
    var bottomY = sim.height * 0.94;
    var topY = bottomY - handH;
    return {
      cx: centerX,
      x: centerX - handW / 2,
      y: topY,
      w: handW,
      h: handH,
      bottomY: bottomY,
      // Fair hitbox focused on hand + pipette bulb + upper forearm
      hitbox: {
        x: centerX - handW * 0.28,
        y: topY + handH * 0.16,
        w: handW * 0.56,
        h: handH * 0.54
      }
    };
  }

  function updateSimulation(dtSec) {
    sim.riverTime += dtSec;

    // Compute current river speed so water surface & floating obstacles move at the exact same speed
    if (gameState) {
      var prof = gameState.profile;
      var prog = Math.min(
        1,
        (gameState.obstaclesClearedTotal * 0.018) + (gameState.questionsAnswered * 0.08)
      );
      var maxSpd = prof.tier === 1 ? 0.34 : 0.42;
      sim.currentRiverSpeed = Math.min(
        maxSpd,
        prof.baseSpeed + (maxSpd - prof.baseSpeed) * prog
      );
    }

    // Advance water bands & subtle surface ripples 1:1 with obstacle speed
    var scrollSpeed = (gameState && gameState.status === 'playing')
      ? sim.currentRiverSpeed
      : (sim.currentRiverSpeed * 0.18);
    for (var b = 0; b < sim.waterBands.length; b++) {
      var band = sim.waterBands[b];
      band.y += scrollSpeed * dtSec;
      if (band.y > 1.12) {
        band.y -= 1.24;
      }
    }
    for (var wr = 0; wr < sim.waterRipples.length; wr++) {
      var rp = sim.waterRipples[wr];
      rp.y += scrollSpeed * dtSec;
      if (rp.y > 1.06) {
        rp.y -= 1.12;
        rp.x = 0.08 + Math.random() * 0.84;
      }
    }

    if (sim.fireworkAnim) {
      sim.fireworkAnim.t += dtSec;
      if (sim.fireworkAnim.t >= sim.fireworkAnim.duration) {
        var fwDone = sim.fireworkAnim.onComplete;
        sim.fireworkAnim = null;
        if (fwDone) fwDone();
      }
    }

    // Update FX timers
    for (var i = sim.shatterFx.length - 1; i >= 0; i--) {
      sim.shatterFx[i].t += dtSec;
      if (sim.shatterFx[i].t >= sim.shatterFx[i].duration) {
        sim.shatterFx.splice(i, 1);
      }
    }
    for (var g = sim.gainFx.length - 1; g >= 0; g--) {
      sim.gainFx[g].t += dtSec;
      if (sim.gainFx[g].t >= sim.gainFx[g].duration) {
        sim.gainFx.splice(g, 1);
      }
    }
    if (sim.heroKadaAnim) {
      sim.heroKadaAnim.t += dtSec;
      if (sim.heroKadaAnim.t >= sim.heroKadaAnim.duration) {
        var doneCb = sim.heroKadaAnim.onComplete;
        sim.heroKadaAnim = null;
        if (doneCb) doneCb();
      }
    }
    if (sim.pipetteDropAnim) {
      sim.pipetteDropAnim.t += dtSec;
      if (sim.pipetteDropAnim.t >= sim.pipetteDropAnim.duration) {
        var dropDoneCb = sim.pipetteDropAnim.onComplete;
        // Keep pipette hidden/submerged behind Game Over popup
        sim.pipetteDropAnim.finished = true;
        sim.pipetteDropAnim.onComplete = null;
        if (dropDoneCb) dropDoneCb();
      }
    }

    // Smooth cinematic camera zoom on dramatic moments (kada gain/break & pipette submerge)
    var targetZoom = 1;
    var targetFx = 0.5;
    var targetFy = 0.5;
    if (sim.pipetteDropAnim && !sim.pipetteDropAnim.finished) {
      targetZoom = 1.65;
      targetFx = sim.playerX;
      targetFy = 0.84;
    } else if (sim.heroKadaAnim) {
      targetZoom = 1.32;
      targetFx = sim.playerX * 0.55 + 0.5 * 0.45;
      targetFy = 0.68;
    }
    var camRate = Math.min(1, dtSec * 5.5);
    sim.camera.zoom += (targetZoom - sim.camera.zoom) * camRate;
    sim.camera.focusX += (targetFx - sim.camera.focusX) * camRate;
    sim.camera.focusY += (targetFy - sim.camera.focusY) * camRate;

    if (!gameState || gameState.status !== 'playing') {
      return;
    }

    // Keyboard steering support
    var keyDir = (sim.keys.right ? 1 : 0) - (sim.keys.left ? 1 : 0);
    if (keyDir !== 0) {
      sim.targetPlayerX = Math.max(0.11, Math.min(0.89, sim.targetPlayerX + keyDir * 1.05 * dtSec));
    }

    // Nimble physical water-drag steering: quick to dodge while keeping natural inertia
    var diff = sim.targetPlayerX - sim.playerX;
    var springAccel = diff * 36.0;
    var maxAccel = 7.8;
    var clampedAccel = Math.max(-maxAccel, Math.min(maxAccel, springAccel));
    sim.playerVx += clampedAccel * dtSec;
    // Crisp water drag damping
    sim.playerVx *= Math.exp(-7.2 * dtSec);
    // Responsive top horizontal speed for quick navigation
    var maxVx = 1.35;
    sim.playerVx = Math.max(-maxVx, Math.min(maxVx, sim.playerVx));
    sim.playerX += sim.playerVx * dtSec;
    if (sim.playerX < 0.11) {
      sim.playerX = 0.11;
      if (sim.playerVx < 0) sim.playerVx = 0;
    } else if (sim.playerX > 0.89) {
      sim.playerX = 0.89;
      if (sim.playerVx > 0) sim.playerVx = 0;
    }
    // Natural banking tilt proportional to velocity
    var targetTilt = Math.max(-0.18, Math.min(0.18, sim.playerVx * 0.14));
    sim.playerTilt += (targetTilt - sim.playerTilt) * Math.min(1, dtSec * 10);

    if (sim.invulnMs > 0) {
      sim.invulnMs = Math.max(0, sim.invulnMs - dtSec * 1000);
    }

    // Spawn cadence scales smoothly with difficulty progress
    var profile = gameState.profile;
    var progressFactor = Math.min(
      1,
      (gameState.obstaclesClearedTotal * 0.018) + (gameState.questionsAnswered * 0.08)
    );
    var currentSpeed = sim.currentRiverSpeed;
    var currentInterval = Math.max(
      profile.minSpawnIntervalMs,
      profile.spawnIntervalMs - (profile.spawnIntervalMs - profile.minSpawnIntervalMs) * progressFactor
    );

    sim.spawnCooldownMs -= dtSec * 1000;
    if (sim.spawnCooldownMs <= 0 && sim.obstacles.length < profile.maxActiveObstacles) {
      spawnObstacle();
      sim.spawnCooldownMs = currentInterval * (0.85 + Math.random() * 0.3);
    }

    var hand = getHandMetrics();

    for (var k = sim.obstacles.length - 1; k >= 0; k--) {
      var ob = sim.obstacles[k];
      ob.y += currentSpeed * (ob.vyScale || 1) * dtSec;
      if (ob.vx) {
        ob.x += ob.vx * dtSec;
      }
      ob.bobPhase += dtSec * (ob.driftFreq || (ob.def.swimsDiagonally ? 3.8 : 2.2));

      // Update crocodile emerge / submerge opacity
      if (ob.emergeDuration > 0 && ob.emergeTimer < ob.emergeDuration) {
        ob.emergeTimer = Math.min(ob.emergeDuration, ob.emergeTimer + dtSec);
        ob.alpha = Math.min(1, ob.emergeTimer / ob.emergeDuration);
      } else if (ob.y >= ob.submergeAtY) {
        ob.submergeTimer += dtSec;
        ob.alpha = Math.max(0, 1 - ob.submergeTimer / ob.submergeDuration);
      } else {
        ob.alpha = 1;
      }

      var drawX = (ob.x + Math.sin(ob.bobPhase) * ob.driftAmp) * sim.width;
      var drawY = ob.y * sim.height;
      var obW = ob.wNorm * sim.width;
      var obH = ob.hNorm * sim.height;

      // Check collision (only when surfaced / visible above water)
      if (sim.invulnMs <= 0 && ob.alpha > 0.4) {
        var hitW = obW * ob.def.hitboxScaleX;
        var hitH = obH * ob.def.hitboxScaleY;
        var obBox = {
          x: drawX - hitW / 2,
          y: drawY - hitH / 2,
          w: hitW,
          h: hitH
        };
        if (Core.checkBoxOverlap(hand.hitbox, obBox)) {
          // Remove colliding obstacle
          sim.obstacles.splice(k, 1);
          var hitRes = Core.applyObstacleHit(gameState);
          if (hitRes.outcome === 'shield-saved') {
            PipetteAudio.play('shield');
            showFeedbackPopup('page-4', 2400);
          } else if (hitRes.outcome === 'game-over') {
            PipetteAudio.play('gameover');
            startHeroKadaBreak(hitRes.lostKadaIndex, function () {
              startPipetteDropAnim(function () {
                showFeedbackPopup('page-9', 0);
              });
            });
          } else if (hitRes.outcome === 'obstacle-hit') {
            PipetteAudio.play('hit');
            startHeroKadaBreak(hitRes.lostKadaIndex, function () {
              showFeedbackPopup('page-8', 1900);
            });
          }
          return;
        }
      }

      // Check if obstacle safely passed below the hand, swam off the far edge, or submerged completely
      var exitedSide = ob.def.swimsDiagonally && (
        (ob.vx < 0 && ob.x < -ob.wNorm * 0.6) ||
        (ob.vx > 0 && ob.x > 1 + ob.wNorm * 0.6)
      );
      var fullySubmerged = ob.submergeTimer >= ob.submergeDuration;
      if (!ob.cleared && (drawY - obH * 0.35 > hand.bottomY - hand.h * 0.25 || exitedSide || fullySubmerged)) {
        ob.cleared = true;
        var clearRes = Core.recordObstacleCleared(gameState);
        if (clearRes.triggerQuestion) {
          showQuestionPopup(clearRes.question, clearRes.questionIndex);
          return;
        }
      }

      // Cull off-screen or submerged obstacles
      if (ob.y > 1.25 || exitedSide || fullySubmerged) {
        sim.obstacles.splice(k, 1);
      }
    }
  }

  function drawRiverBackground() {
    var w = sim.width;
    var h = sim.height;
    var t = sim.riverTime;

    // 1) Clean deep-teal river depth gradient
    var baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0, '#033846');
    baseGrad.addColorStop(0.5, '#065063');
    baseGrad.addColorStop(1, '#032c38');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // 2) Subtle sunlit center channel & soft darker river banks
    var channelGrad = ctx.createLinearGradient(0, 0, w, 0);
    channelGrad.addColorStop(0, 'rgba(2, 22, 32, 0.30)');
    channelGrad.addColorStop(0.20, 'rgba(2, 22, 32, 0)');
    channelGrad.addColorStop(0.50, 'rgba(54, 172, 194, 0.12)');
    channelGrad.addColorStop(0.80, 'rgba(2, 22, 32, 0)');
    channelGrad.addColorStop(1, 'rgba(2, 22, 32, 0.30)');
    ctx.fillStyle = channelGrad;
    ctx.fillRect(0, 0, w, h);

    // 3) Truly feathered elliptical water swells (scaled radial gradient fades smoothly to 0 on ALL sides)
    ctx.save();
    for (var i = 0; i < sim.waterBands.length; i++) {
      var b = sim.waterBands[i];
      var cy = b.y * h;
      var cx = b.x * w + Math.sin(t * 0.85 + (b.phase || 0)) * 14;
      var breath = 1 + Math.sin(t * 1.35 + (b.phase || 0)) * 0.08;
      var rx = w * b.rxFrac * breath;
      var ry = b.ryPx * (1 + Math.cos(t * 1.15 + (b.phase || 0)) * 0.10);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);

      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      if (b.isDark) {
        g.addColorStop(0, 'rgba(2, 24, 34, 0.28)');
        g.addColorStop(0.55, 'rgba(2, 24, 34, 0.10)');
        g.addColorStop(1, 'rgba(2, 24, 34, 0)');
      } else {
        g.addColorStop(0, 'rgba(78, 194, 212, 0.17)');
        g.addColorStop(0.55, 'rgba(46, 152, 174, 0.06)');
        g.addColorStop(1, 'rgba(46, 152, 174, 0)');
      }

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4) Ultra-subtle undulating sunlit surface ripples for living water motion
    ctx.lineCap = 'round';
    for (var j = 0; j < sim.waterRipples.length; j++) {
      var r = sim.waterRipples[j];
      var rx2 = r.x * w + Math.sin(t * 1.05 + r.phase) * 9;
      var ry2 = r.y * h;
      var hw = r.halfW * w;
      var arch = r.arch * Math.sin(t * 1.9 + r.phase);
      var fade = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.65 + r.phase));
      var a = r.alpha * fade;

      var rg = ctx.createLinearGradient(rx2 - hw, ry2, rx2 + hw, ry2);
      rg.addColorStop(0, 'rgba(155, 240, 250, 0)');
      rg.addColorStop(0.5, 'rgba(155, 240, 250, ' + a.toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(155, 240, 250, 0)');

      ctx.strokeStyle = rg;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rx2 - hw, ry2);
      ctx.quadraticCurveTo(rx2, ry2 + arch, rx2 + hw, ry2);
      ctx.stroke();
    }
    ctx.restore();
  }

  var LOG_OBSTACLE_IDS = {
    'wooden-log': true,
    'log-v2': true,
    'log-v3': true,
    'log-v4': true
  };

  function drawCustomLogWaterWake(cx, cy, w, h, rc, swayRot, bobPhase) {
    var rRad = (rc.angleDeg * Math.PI) / 180 + swayRot;
    var baseY = cy + h * rc.offsetY;
    var logLen = w * 0.54;
    var logThick = Math.max(12, h * 0.24);
    var breath = Math.sin(bobPhase * 1.4);

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(rRad);

    // 1) Soft dark underwater log shadow
    var sh = ctx.createRadialGradient(0, 3, logLen * 0.1, 0, 3, logLen * 1.05);
    sh.addColorStop(0, 'rgba(2, 22, 32, 0.48)');
    sh.addColorStop(0.65, 'rgba(2, 22, 32, 0.18)');
    sh.addColorStop(1, 'rgba(2, 22, 32, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(0, 3, logLen * 1.06, logThick * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) Outer translucent aqua-white expanding water ring hugging the elongated log silhouette
    ctx.strokeStyle = 'rgba(155, 238, 248, ' + (0.28 + breath * 0.08).toFixed(3) + ')';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 1, logLen * (1.06 + breath * 0.04), logThick * (1.08 + breath * 0.08), 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3) Inner crisp foam collar right along the submerged lower rim of the log
    ctx.strokeStyle = 'rgba(218, 250, 255, 0.62)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, logLen * 0.94, logThick * 0.72, 0, 0.12, Math.PI - 0.12);
    ctx.stroke();

    // 4) Soft foam highlights along the upper edge
    ctx.strokeStyle = 'rgba(185, 244, 252, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -1, logLen * 0.88, logThick * 0.64, 0, Math.PI + 0.25, Math.PI * 2 - 0.25);
    ctx.stroke();

    ctx.restore();
  }

  function drawObstacles() {
    var rippleSrc = '../pipette-assets/page-3/water-ripple.webp';
    var rippleImg = imageCache[rippleSrc];
    var rTrim = trimCache[rippleSrc];
    var rAspect = rTrim ? (rTrim.sh / rTrim.sw) : 0.36;

    // 2-pass Z-order: draw swimmers (croc & shark) BELOW all floating/surface obstacles
    for (var pass = 0; pass < 2; pass++) {
      var drawSwimmersPass = (pass === 0);
      for (var i = 0; i < sim.obstacles.length; i++) {
        var ob = sim.obstacles[i];
        if (Boolean(ob.def.swimsDiagonally) !== drawSwimmersPass) continue;

        var img = imageCache[ob.def.src];
        var cx = (ob.x + Math.sin(ob.bobPhase) * ob.driftAmp) * sim.width;
        var cy = ob.y * sim.height;
        var w = ob.wNorm * sim.width;
        var h = ob.hNorm * sim.height;
        var swayRot = Math.cos(ob.bobPhase) * (ob.swayTiltAmp || 0.055);

        // Custom-developed elongated wake for all 4 logs; water-ripple.webp for round/mounded obstacles
        if (ob.def.ripple) {
          if (LOG_OBSTACLE_IDS[ob.def.id]) {
            drawCustomLogWaterWake(cx, cy, w, h, ob.def.ripple, swayRot, ob.bobPhase);
          } else if (rippleImg) {
            var rc = ob.def.ripple;
            var pulse = 1 + Math.sin(ob.bobPhase * 1.15) * 0.035;
            var rw = w * rc.scaleX * pulse;
            var rh = rw * rAspect * rc.scaleY;
            var baseY = cy + h * rc.offsetY;
            var rRad = (rc.angleDeg * Math.PI) / 180 + swayRot;

            ctx.save();
            ctx.translate(cx, baseY);
            ctx.rotate(rRad);

            var shGrad = ctx.createRadialGradient(0, 0, rw * 0.08, 0, 0, rw * 0.48);
            shGrad.addColorStop(0, 'rgba(2, 24, 34, 0.42)');
            shGrad.addColorStop(0.65, 'rgba(2, 24, 34, 0.16)');
            shGrad.addColorStop(1, 'rgba(2, 24, 34, 0)');
            ctx.fillStyle = shGrad;
            ctx.beginPath();
            ctx.ellipse(0, 0, rw * 0.48, rh * 0.56, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = rc.alpha;
            if (rTrim) {
              ctx.drawImage(rippleImg, rTrim.sx, rTrim.sy, rTrim.sw, rTrim.sh, -rw / 2, -rh / 2, rw, rh);
            } else {
              ctx.drawImage(rippleImg, -rw / 2, -rh / 2, rw, rh);
            }
            ctx.restore();
          }
        }

        if (img) {
          var b = trimCache[ob.def.src];
          var obAlpha = ob.alpha !== undefined ? ob.alpha : 1;
          // Brief water-ripple ring when a crocodile suddenly emerges or submerges
          if (rippleImg && ob.def.id === 'crocodile' && obAlpha > 0.05 && obAlpha < 0.96) {
            var crw = w * (0.85 + (1 - obAlpha) * 0.35);
            var crh = crw * rAspect;
            ctx.save();
            ctx.globalAlpha = Math.sin(obAlpha * Math.PI) * 0.78;
            if (rTrim) {
              ctx.drawImage(rippleImg, rTrim.sx, rTrim.sy, rTrim.sw, rTrim.sh, cx - crw / 2, cy - crh / 2, crw, crh);
            } else {
              ctx.drawImage(rippleImg, cx - crw / 2, cy - crh / 2, crw, crh);
            }
            ctx.restore();
          }
          ctx.save();
          ctx.globalAlpha = obAlpha;
          ctx.translate(cx, cy);
          var scaleSurface = obAlpha < 1 ? (0.82 + 0.18 * obAlpha) : 1;
          if (ob.def.swimsDiagonally) {
            var flipX = (ob.facing !== (ob.def.defaultFacing || -1)) ? -1 : 1;
            ctx.scale(flipX * scaleSurface, scaleSurface);
            ctx.rotate(Math.sin(ob.bobPhase) * 0.045);
          } else {
            ctx.rotate(swayRot);
          }
          if (b) {
            ctx.drawImage(img, b.sx, b.sy, b.sw, b.sh, -w / 2, -h / 2, w, h);
          } else {
            ctx.drawImage(img, -w / 2, -h / 2, w, h);
          }
          ctx.restore();
        }
      }
    }
  }

  function getKadaSlotScreenPos(hand, kadaIndex) {
    var slots = handWristSlots || [
      { yFrac: 0.53, cxFrac: 0.46, wFrac: 0.24 },
      { yFrac: 0.60, cxFrac: 0.46, wFrac: 0.26 },
      { yFrac: 0.67, cxFrac: 0.46, wFrac: 0.28 },
      { yFrac: 0.74, cxFrac: 0.46, wFrac: 0.30 },
      { yFrac: 0.81, cxFrac: 0.46, wFrac: 0.32 }
    ];
    var slot = slots[Math.max(0, Math.min(slots.length - 1, kadaIndex))];
    return {
      x: hand.cx + (slot.cxFrac - 0.5) * hand.w,
      y: hand.bottomY - hand.h * (1 - slot.yFrac),
      w: slot.wFrac * hand.w * 1.18
    };
  }

  function drawHandAndKadas() {
    var hand = getHandMetrics();
    var handImg = imageCache['../pipette-assets/page-3/updated-hand.webp'];
    var pipetteSrc = '../pipette-assets/page-3/pipette.webp';
    var pipetteImg = imageCache[pipetteSrc];
    var rippleSrc = '../pipette-assets/page-3/water-ripple.webp';
    var rippleImg = imageCache[rippleSrc];
    var rTrim = trimCache[rippleSrc];
    var rAspect = rTrim ? (rTrim.sh / rTrim.sw) : 0.36;

    // Gentle natural river buoyancy bob (+ hand sinks down slightly when pipette drops on Game Over)
    var bobY = Math.sin(sim.riverTime * 2.6) * 3.8;
    if (sim.pipetteDropAnim) {
      var dp = Math.min(1, sim.pipetteDropAnim.t / sim.pipetteDropAnim.duration);
      bobY += dp * dp * hand.h * 0.34;
    }
    var baseSlot = (handWristSlots && handWristSlots[handWristSlots.length - 1]) || { cxFrac: 0.46, wFrac: 0.32 };
    var rippleCx = hand.cx + (baseSlot.cxFrac - 0.5) * hand.w;
    var waterLineY = hand.bottomY - hand.h * 0.045;
    var rw = hand.w * 0.96;
    var rh = rw * rAspect;

    // LAYER 1: Back half of water-ripple.webp BEHIND the forearm (so arm emerges FROM inside the ripple!)
    if (rippleImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rippleCx - rw, waterLineY - rh, rw * 2, rh);
      ctx.clip();
      ctx.globalAlpha = 0.84;
      if (rTrim) {
        ctx.drawImage(rippleImg, rTrim.sx, rTrim.sy, rTrim.sw, rTrim.sh, rippleCx - rw / 2, waterLineY - rh / 2, rw, rh);
      } else {
        ctx.drawImage(rippleImg, rippleCx - rw / 2, waterLineY - rh / 2, rw, rh);
      }
      ctx.restore();
    }

    // Invulnerability blink
    var blinkAlpha = 1;
    if (sim.invulnMs > 0 && gameState && gameState.status === 'playing') {
      blinkAlpha = (Math.floor(sim.invulnMs / 95) % 2 === 0) ? 0.52 : 1;
    }

    // LAYER 2: Forearm + Pipette + Kadas, clipped cleanly at the water surface curve
    ctx.save();
    ctx.globalAlpha = blinkAlpha;
    // Clip off anything below the elliptical waterline so the arm looks truly submerged
    ctx.beginPath();
    ctx.rect(0, 0, sim.width, waterLineY + rh * 0.14);
    ctx.clip();

    ctx.translate(hand.cx, hand.bottomY + bobY);
    ctx.rotate(sim.playerTilt);

    // 2a. Draw updated bare hand
    if (handImg) {
      ctx.drawImage(handImg, -hand.w / 2, -hand.h, hand.w, hand.h);
    }

    // 2b. Draw separate glass pipette cradled cleanly in the cupped palm (hidden once it drops into water)
    if (pipetteImg && !sim.pipetteDropAnim) {
      var pTrim = trimCache[pipetteSrc];
      var pAspect = pTrim ? (pTrim.sh / pTrim.sw) : (pipetteImg.naturalHeight / Math.max(1, pipetteImg.naturalWidth));
      var pW = hand.w * 0.96;
      var pH = pW * pAspect;
      var pCx = 0;
      var pCy = -hand.h * 0.74;
      if (pTrim) {
        ctx.drawImage(pipetteImg, pTrim.sx, pTrim.sy, pTrim.sw, pTrim.sh, pCx - pW / 2, pCy - pH / 2, pW, pH);
      } else {
        ctx.drawImage(pipetteImg, pCx - pW / 2, pCy - pH / 2, pW, pH);
      }
    }

    // 2c. Stack earned Royal Kadas wrapped precisely around the measured forearm pixels
    var kadaCount = gameState ? gameState.kadas : 1;
    var slots = handWristSlots || [
      { yFrac: 0.53, cxFrac: 0.46, wFrac: 0.24 },
      { yFrac: 0.60, cxFrac: 0.46, wFrac: 0.26 },
      { yFrac: 0.67, cxFrac: 0.46, wFrac: 0.28 },
      { yFrac: 0.74, cxFrac: 0.46, wFrac: 0.30 },
      { yFrac: 0.81, cxFrac: 0.46, wFrac: 0.32 }
    ];

    for (var idx = 0; idx < Core.MAX_KADAS; idx++) {
      var kDef = Core.KADA_DEFS[idx];
      var slot = slots[idx];
      var kCx = (slot.cxFrac - 0.5) * hand.w;
      var ky = -hand.h * (1 - slot.yFrac);
      var kWidth = slot.wFrac * hand.w * 1.18;
      var kTrim = trimCache[kDef.intact];
      var kAspect = kTrim ? (kTrim.sh / kTrim.sw) : 0.36;
      var kHeight = kWidth * kAspect;

      if (idx < kadaCount && idx !== sim.hiddenKadaIndex) {
        var kImg = imageCache[kDef.intact];
        if (kImg) {
          var scalePop = 1;
          for (var g = 0; g < sim.gainFx.length; g++) {
            if (sim.gainFx[g].kadaIndex === idx) {
              var gp = sim.gainFx[g].t / sim.gainFx[g].duration;
              scalePop = 1 + Math.sin(gp * Math.PI) * 0.34;
            }
          }
          var dw = kWidth * scalePop;
          var dh = kHeight * scalePop;
          var glowPulse = 0.65 + Math.sin(sim.riverTime * 4.5 + idx * 0.9) * 0.35;

          ctx.save();
          ctx.shadowColor = kDef.color;
          ctx.shadowBlur = 10 + glowPulse * 10;
          if (kTrim) {
            ctx.drawImage(kImg, kTrim.sx, kTrim.sy, kTrim.sw, kTrim.sh, kCx - dw / 2, ky - dh / 2, dw, dh);
          } else {
            ctx.drawImage(kImg, kCx - dw / 2, ky - dh / 2, dw, dh);
          }
          ctx.globalAlpha = 0.28 * glowPulse;
          ctx.shadowBlur = 18;
          if (kTrim) {
            ctx.drawImage(kImg, kTrim.sx, kTrim.sy, kTrim.sw, kTrim.sh, kCx - dw / 2, ky - dh / 2, dw, dh);
          } else {
            ctx.drawImage(kImg, kCx - dw / 2, ky - dh / 2, dw, dh);
          }
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 224, 130, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.ellipse(kCx, ky, kWidth * 0.44, Math.max(3, kHeight * 0.32), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2d. Soft teal water-submersion blend over the bottom of the forearm where it enters the river
    var subTopY = -hand.h * 0.17;
    var subH = hand.h * 0.19;
    var subGrad = ctx.createLinearGradient(0, subTopY, 0, subTopY + subH);
    subGrad.addColorStop(0, 'rgba(6, 68, 84, 0)');
    subGrad.addColorStop(0.55, 'rgba(5, 58, 72, 0.58)');
    subGrad.addColorStop(1, 'rgba(4, 46, 58, 0.94)');
    ctx.fillStyle = subGrad;
    ctx.fillRect(-hand.w * 0.45, subTopY, hand.w * 0.9, subH);

    // 2e. Glowing golden protective shield bubble (internal Level 1 active protection)
    if (gameState && gameState.hasShield) {
      var shieldR = hand.w * 0.62;
      var shieldCy = -hand.h * 0.52;
      var shimmer = 0.72 + Math.sin(sim.riverTime * 4) * 0.14;

      var sg = ctx.createRadialGradient(0, shieldCy, shieldR * 0.4, 0, shieldCy, shieldR);
      sg.addColorStop(0, 'rgba(255, 232, 130, 0.04)');
      sg.addColorStop(0.75, 'rgba(255, 218, 102, 0.18)');
      sg.addColorStop(1, 'rgba(255, 238, 160, ' + shimmer.toFixed(2) + ')');

      ctx.save();
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, shieldCy, shieldR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 232, 148, ' + Math.min(1, shimmer + 0.15).toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, shieldCy, shieldR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // LAYER 3: Front half of water-ripple.webp + gentle foam collar IN FRONT OF the submerged arm
    if (rippleImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rippleCx - rw, waterLineY, rw * 2, rh);
      ctx.clip();
      ctx.globalAlpha = 0.92;
      if (rTrim) {
        ctx.drawImage(rippleImg, rTrim.sx, rTrim.sy, rTrim.sw, rTrim.sh, rippleCx - rw / 2, waterLineY - rh / 2, rw, rh);
      } else {
        ctx.drawImage(rippleImg, rippleCx - rw / 2, waterLineY - rh / 2, rw, rh);
      }
      ctx.restore();
    }
  }

  function drawHeroKadaAnimation() {
    var anim = sim.heroKadaAnim;
    if (!anim) return;

    var hand = getHandMetrics();
    var kDef = Core.KADA_DEFS[anim.kadaIndex];
    if (!kDef) return;

    var slotPos = getKadaSlotScreenPos(hand, anim.kadaIndex);
    var p = Math.max(0, Math.min(1, anim.t / anim.duration));

    if (anim.type === 'gain') {
      var img = imageCache[kDef.intact];
      var trim = trimCache[kDef.intact];
      if (!img) return;
      var aspect = trim ? (trim.sh / trim.sw) : 0.36;

      var startX = sim.width * 0.5;
      var startY = sim.height * 0.38;
      var bigW = sim.width * 0.52;

      var x, y, w, alpha = 1, glowBlur = 28;
      if (p < 0.36) {
        // Phase 1: Appear BIG & radiant in center screen
        var ep = p / 0.36;
        var easeOut = 1 - Math.pow(1 - ep, 3);
        x = startX;
        y = startY - (1 - easeOut) * 26;
        w = bigW * (0.45 + 0.55 * easeOut) * (1 + Math.sin(ep * Math.PI) * 0.08);
        alpha = Math.min(1, ep * 2.2);
        glowBlur = 32;
      } else {
        // Phase 2: Fly smoothly down & shrink onto exact wrist slot
        var fp = (p - 0.36) / 0.64;
        var easeInOut = fp < 0.5 ? 2 * fp * fp : 1 - Math.pow(-2 * fp + 2, 2) / 2;
        x = startX + (slotPos.x - startX) * easeInOut;
        // Slight graceful arc
        y = startY + (slotPos.y - startY) * easeInOut - Math.sin(fp * Math.PI) * 32;
        w = bigW + (slotPos.w - bigW) * easeInOut;
        glowBlur = 30 * (1 - fp * 0.5);
      }
      var h = w * aspect;

      ctx.save();
      ctx.globalAlpha = alpha;
      // Radiant halo behind the flying kada
      var halo = ctx.createRadialGradient(x, y, w * 0.1, x, y, w * 0.72);
      halo.addColorStop(0, kDef.color);
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, w * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.shadowColor = kDef.color;
      ctx.shadowBlur = glowBlur;
      if (trim) {
        ctx.drawImage(img, trim.sx, trim.sy, trim.sw, trim.sh, x - w / 2, y - h / 2, w, h);
      } else {
        ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
      }
      ctx.restore();
      return;
    }

    if (anim.type === 'break') {
      var intactImg = imageCache[kDef.intact];
      var intactTrim = trimCache[kDef.intact];
      var brokenImg = imageCache[kDef.broken];
      var brokenTrim = trimCache[kDef.broken];

      var midX = sim.width * 0.5;
      var midY = sim.height * 0.44;
      var bigW2 = sim.width * 0.54;

      if (p < 0.34) {
        // Phase 1: Lift off wrist & grow BIG in center screen with shake
        if (!intactImg) return;
        var lp = p / 0.34;
        var ease = 1 - Math.pow(1 - lp, 3);
        var shake = lp > 0.55 ? Math.sin(lp * 55) * 7 : 0;
        var bx = slotPos.x + (midX - slotPos.x) * ease + shake;
        var by = slotPos.y + (midY - slotPos.y) * ease;
        var bw = slotPos.w + (bigW2 - slotPos.w) * ease;
        var bh = bw * (intactTrim ? (intactTrim.sh / intactTrim.sw) : 0.36);

        ctx.save();
        ctx.shadowColor = '#ff3b3b';
        ctx.shadowBlur = 14 + lp * 24;
        if (intactTrim) {
          ctx.drawImage(intactImg, intactTrim.sx, intactTrim.sy, intactTrim.sw, intactTrim.sh, bx - bw / 2, by - bh / 2, bw, bh);
        } else {
          ctx.drawImage(intactImg, bx - bw / 2, by - bh / 2, bw, bh);
        }
        ctx.restore();
      } else {
        // Phase 2 & 3: Switch to -broken.webp, crack flash + sparks, expand slightly & fade away
        if (!brokenImg) return;
        var bp = (p - 0.34) / 0.66;
        var fade = bp < 0.35 ? 1 : Math.max(0, 1 - (bp - 0.35) / 0.65);
        var bScale = 1.0 + bp * 0.24;
        var bw2 = bigW2 * bScale;
        var bh2 = bw2 * (brokenTrim ? (brokenTrim.sh / brokenTrim.sw) : 0.38);
        var by2 = midY + bp * 42;

        // Bright crack flash right at the break moment
        if (bp < 0.22) {
          var flashAlpha = (1 - bp / 0.22) * 0.85;
          var flashGrad = ctx.createRadialGradient(midX, midY, 4, midX, midY, bigW2 * 0.65);
          flashGrad.addColorStop(0, 'rgba(255, 250, 220, ' + flashAlpha.toFixed(3) + ')');
          flashGrad.addColorStop(0.5, 'rgba(255, 120, 80, ' + (flashAlpha * 0.5).toFixed(3) + ')');
          flashGrad.addColorStop(1, 'rgba(255, 60, 40, 0)');
          ctx.save();
          ctx.fillStyle = flashGrad;
          ctx.beginPath();
          ctx.arc(midX, midY, bigW2 * 0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Flying break sparks
        if (anim.sparks) {
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.fillStyle = kDef.color;
          for (var si = 0; si < anim.sparks.length; si++) {
            var spk = anim.sparks[si];
            var sx = midX + spk.vx * bp;
            var sy = midY + spk.vy * bp + 95 * bp * bp;
            ctx.beginPath();
            ctx.arc(sx, sy, spk.size * (1 - bp * 0.5), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.shadowColor = kDef.color;
        ctx.shadowBlur = 18 * fade;
        if (brokenTrim) {
          ctx.drawImage(brokenImg, brokenTrim.sx, brokenTrim.sy, brokenTrim.sw, brokenTrim.sh, midX - bw2 / 2, by2 - bh2 / 2, bw2, bh2);
        } else {
          ctx.drawImage(brokenImg, midX - bw2 / 2, by2 - bh2 / 2, bw2, bh2);
        }
        ctx.restore();
      }
    }
  }

  function drawPipetteDropAnimation() {
    var drop = sim.pipetteDropAnim;
    if (!drop || drop.finished) return;

    var pipetteSrc = '../pipette-assets/page-3/pipette.webp';
    var pipetteImg = imageCache[pipetteSrc];
    var pTrim = trimCache[pipetteSrc];
    var rippleSrc = '../pipette-assets/page-3/water-ripple.webp';
    var rippleImg = imageCache[rippleSrc];
    var rTrim = trimCache[rippleSrc];

    var p = Math.max(0, Math.min(1, drop.t / drop.duration));
    var splashStart = 0.34; // moment pipette plunges into the water surface
    var entryX = drop.startX + 12;

    if (pipetteImg) {
      var pAspect = pTrim ? (pTrim.sh / pTrim.sw) : (pipetteImg.naturalHeight / Math.max(1, pipetteImg.naturalWidth));
      var pW = drop.handW * 0.96;
      var pH = pW * pAspect;

      var x, y, rot;
      if (p < splashStart) {
        // Phase 1: Slips out of hand & plunges nose-first under gravity toward the water surface
        var fp = p / splashStart;
        var grav = fp * fp;
        x = drop.startX + fp * 12;
        y = drop.startY + (drop.waterY - drop.startY) * grav;
        rot = fp * 0.72;
      } else {
        // Phase 2: Slides steadily deeper BELOW the water surface
        var sp = (p - splashStart) / (1 - splashStart);
        var sinkDepth = (drop.handW * 0.92) * (1 - Math.pow(1 - sp, 1.8));
        x = entryX + sp * 10;
        y = drop.waterY + sinkDepth;
        rot = 0.72 + sp * 0.18;
      }

      // PASS A: Portion STILL ABOVE the water surface (full crisp glass clarity)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, sim.width, drop.waterY);
      ctx.clip();
      ctx.translate(x, y);
      ctx.rotate(rot);
      if (pTrim) {
        ctx.drawImage(pipetteImg, pTrim.sx, pTrim.sy, pTrim.sw, pTrim.sh, -pW / 2, -pH / 2, pW, pH);
      } else {
        ctx.drawImage(pipetteImg, -pW / 2, -pH / 2, pW, pH);
      }
      ctx.restore();

      // PASS B: Portion BELOW the water surface (softly faded underwater silhouette, zero rectangular veil)
      if (p >= splashStart) {
        var spSub = (p - splashStart) / (1 - splashStart);
        var subAlpha = Math.max(0, (1 - spSub) * 0.42);
        if (subAlpha > 0.01) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, drop.waterY, sim.width, sim.height - drop.waterY);
          ctx.clip();
          ctx.globalAlpha = subAlpha;
          ctx.translate(x, y);
          ctx.rotate(rot);
          if (pTrim) {
            ctx.drawImage(pipetteImg, pTrim.sx, pTrim.sy, pTrim.sw, pTrim.sh, -pW / 2, -pH / 2, pW, pH);
          } else {
            ctx.drawImage(pipetteImg, -pW / 2, -pH / 2, pW, pH);
          }
          ctx.restore();
        }
      }
    }

    // Water splash droplets, expanding water-ripple.webp & rising bubbles at the plunge point
    if (p >= splashStart) {
      var sp2 = (p - splashStart) / (1 - splashStart);

      // Expanding surface ripple right where pipette broke the water
      if (rippleImg) {
        var rAspect = rTrim ? (rTrim.sh / rTrim.sw) : 0.36;
        var rw = drop.handW * (0.65 + sp2 * 1.05);
        var rh = rw * rAspect;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - sp2) * 0.95);
        if (rTrim) {
          ctx.drawImage(rippleImg, rTrim.sx, rTrim.sy, rTrim.sw, rTrim.sh, entryX - rw / 2, drop.waterY - rh / 2, rw, rh);
        } else {
          ctx.drawImage(rippleImg, entryX - rw / 2, drop.waterY - rh / 2, rw, rh);
        }
        ctx.restore();
      }

      // Arcing splash water droplets shooting up from impact
      if (drop.splashDrops && sp2 < 0.55) {
        var dp2 = sp2 / 0.55;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - dp2);
        ctx.fillStyle = 'rgba(215, 250, 255, 0.92)';
        for (var d = 0; d < drop.splashDrops.length; d++) {
          var sd = drop.splashDrops[d];
          var dx = entryX + sd.vx * dp2 * 0.65;
          var dy = drop.waterY + sd.vy * dp2 * 0.55 + 140 * dp2 * dp2;
          ctx.beginPath();
          ctx.arc(dx, dy, sd.r * (1 - dp2 * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Rising underwater air bubbles trailing up to the surface
      ctx.save();
      for (var i = 0; i < drop.bubbles.length; i++) {
        var b = drop.bubbles[i];
        if (p < b.delay) continue;
        var bp = (p - b.delay) / (1 - b.delay);
        var bx = entryX + b.dx + Math.sin(bp * 10 + i) * 3.5;
        var by = drop.waterY + 12 - bp * b.vy;
        ctx.globalAlpha = Math.sin(bp * Math.PI) * 0.85;
        ctx.strokeStyle = 'rgba(215, 250, 255, 0.95)';
        ctx.fillStyle = 'rgba(145, 232, 248, 0.34)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawCustomFireworks() {
    var fw = sim.fireworkAnim;
    if (!fw) return;

    var totalP = Math.max(0, Math.min(1, fw.t / fw.duration));
    var envAlpha = totalP < 0.12
      ? (totalP / 0.12)
      : (totalP > 0.82 ? Math.max(0, 1 - (totalP - 0.82) / 0.18) : 1);

    // 1) Subtle celebratory golden-dark stage backdrop so fireworks look rich & grand
    ctx.save();
    ctx.fillStyle = 'rgba(2, 16, 28, ' + (0.38 * envAlpha).toFixed(3) + ')';
    ctx.fillRect(0, 0, sim.width, sim.height);

    var skyGlow = ctx.createRadialGradient(
      sim.width * 0.5, sim.height * 0.34, 10,
      sim.width * 0.5, sim.height * 0.34, sim.width * 0.85
    );
    skyGlow.addColorStop(0, 'rgba(255, 214, 92, ' + (0.28 * envAlpha).toFixed(3) + ')');
    skyGlow.addColorStop(0.5, 'rgba(255, 130, 50, ' + (0.10 * envAlpha).toFixed(3) + ')');
    skyGlow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = skyGlow;
    ctx.fillRect(0, 0, sim.width, sim.height);

    // 2) Additive luminous firework bursts (double-ring chrysanthemum + shockwave + sparkling trails)
    ctx.globalCompositeOperation = 'lighter';
    for (var b = 0; b < fw.bursts.length; b++) {
      var burst = fw.bursts[b];
      var localT = fw.t - burst.delay;

      // Rising golden comet streak just before detonation
      if (localT < 0 && localT > -0.22) {
        var rp = 1 + localT / 0.22; // 0 -> 1
        var rx = burst.cxFrac * sim.width;
        var startY = sim.height * 0.78;
        var endY = burst.cyFrac * sim.height;
        var ry = startY + (endY - startY) * (1 - Math.pow(1 - rp, 2));
        var tailY = ry + 34 * (1 - rp * 0.4);
        var rg = ctx.createLinearGradient(rx, ry, rx, tailY);
        rg.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
        rg.addColorStop(1, 'rgba(255, 180, 50, 0)');
        ctx.strokeStyle = rg;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, tailY);
        ctx.stroke();
        continue;
      }

      if (localT < 0 || localT > burst.life) continue;

      var p = localT / burst.life;
      var cx = burst.cxFrac * sim.width;
      var cy = burst.cyFrac * sim.height;

      // Grand bright flash core + expanding golden shockwave ring
      if (p < 0.34) {
        var fp = p / 0.34;
        var fAlpha = (1 - fp) * 0.95;
        var flashR = (36 + fp * 145) * burst.scale;
        var fg = ctx.createRadialGradient(cx, cy, 2, cx, cy, flashR);
        fg.addColorStop(0, 'rgba(255, 255, 240, ' + fAlpha.toFixed(3) + ')');
        fg.addColorStop(0.35, 'rgba(255, 214, 90, ' + (fAlpha * 0.62).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(255, 140, 30, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(cx, cy, flashR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp expanding shockwave ring
        ctx.strokeStyle = 'rgba(255, 238, 165, ' + ((1 - fp) * 0.65).toFixed(3) + ')';
        ctx.lineWidth = 2.6 * (1 - fp * 0.6);
        ctx.beginPath();
        ctx.arc(cx, cy, (18 + fp * 115) * burst.scale, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Long luminous willow/chrysanthemum particle streaks with gravity & glitter
      var drag = 1 - Math.exp(-2.8 * localT);
      var prevDrag = 1 - Math.exp(-2.8 * Math.max(0, localT - 0.085));
      var alpha = p < 0.58 ? 1 : Math.max(0, 1 - (p - 0.58) / 0.42);
      var prevT = Math.max(0, localT - 0.085);

      ctx.lineCap = 'round';
      for (var i = 0; i < burst.particles.length; i++) {
        var pt = burst.particles[i];
        var px = cx + pt.vx * drag * 0.68;
        var py = cy + pt.vy * drag * 0.68 + 115 * localT * localT;
        var tx = cx + pt.vx * prevDrag * 0.68;
        var ty = cy + pt.vy * prevDrag * 0.68 + 115 * prevT * prevT;
        var twinkle = pt.glitter ? (0.55 + Math.abs(Math.sin(localT * 44 + i * 1.7)) * 0.45) : 1;

        ctx.globalAlpha = alpha * twinkle;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = pt.size * (1 - p * 0.45);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();

        // Bright white-gold glowing spark head
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, pt.size * 0.62 * (1 - p * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3) Celebratory shimmering royal confetti / gold star flakes drifting down
    ctx.globalCompositeOperation = 'source-over';
    if (fw.confetti) {
      for (var c = 0; c < fw.confetti.length; c++) {
        var cf = fw.confetti[c];
        var ct = fw.t - cf.delay;
        if (ct < 0) continue;
        var cp = Math.min(1, ct / 1.15);
        var cfx = cf.x * sim.width + cf.vx * ct + Math.sin(ct * 6 + c) * 8;
        var cfy = cf.y * sim.height + cf.vy * ct + 40 * ct * ct;
        var cAlpha = (cp < 0.15 ? cp / 0.15 : (1 - cp)) * envAlpha;
        if (cAlpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = cAlpha;
        ctx.translate(cfx, cfy);
        ctx.rotate(cf.rot + cf.vRot * ct);
        ctx.scale(Math.cos(ct * 9 + c), 1);
        ctx.fillStyle = cf.color;
        ctx.fillRect(-cf.size * 0.6, -cf.size * 0.35, cf.size * 1.2, cf.size * 0.7);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function renderFrame() {
    var z = sim.camera ? sim.camera.zoom : 1;
    ctx.save();
    if (z > 1.002) {
      var fx = sim.camera.focusX * sim.width;
      var fy = sim.camera.focusY * sim.height;
      var tx = sim.width * 0.5 - fx * z;
      var ty = sim.height * 0.5 - fy * z;
      // Clamp to stage bounds so no empty edges ever appear
      tx = Math.min(0, Math.max(sim.width * (1 - z), tx));
      ty = Math.min(0, Math.max(sim.height * (1 - z), ty));
      ctx.translate(tx, ty);
      ctx.scale(z, z);
    }
    drawRiverBackground();
    drawObstacles();
    drawHandAndKadas();
    drawPipetteDropAnimation();
    drawHeroKadaAnimation();
    drawCustomFireworks();
    ctx.restore();
  }

  function loop(ts) {
    var dtSec = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (activeScreen === 'game') {
      updateSimulation(dtSec);
      renderFrame();
    }

    rafId = requestAnimationFrame(loop);
  }

  function handleAnswer(choice) {
    if (!gameState || gameState.status !== 'question') return;
    var res = Core.applyQuestionAnswer(gameState, choice);
    updateHud();

    if (res.outcome === 'correct') {
      // Keep new kada hidden on wrist until Page 6 closes, then fly it prominently onto the wrist!
      sim.hiddenKadaIndex = res.gainedKadaIndex;
      sim.pendingGainKadaIndex = res.gainedKadaIndex;
      PipetteAudio.play('correct');
      showFeedbackPopup('page-6', 1500);
    } else if (res.outcome === 'wrong') {
      // Hide question popup immediately so player clearly sees the kada grow big, shatter, and fade!
      hideAllPopups();
      PipetteAudio.play('wrong');
      startHeroKadaBreak(res.lostKadaIndex, function () {
        showFeedbackPopup('page-7', 1700);
      });
    } else if (res.outcome === 'game-over') {
      hideAllPopups();
      PipetteAudio.play('wrong');
      PipetteAudio.play('gameover');
      startHeroKadaBreak(res.lostKadaIndex, function () {
        startPipetteDropAnim(function () {
          showFeedbackPopup('page-9', 0);
        });
      });
    }
  }

  function navigateHome() {
    var params = new URLSearchParams(window.location.search);
    var from = params.get('from');
    if (from === 'rc-games') {
      window.location.href = '../../index.html#rc-games';
    } else {
      window.location.href = '../../index.html#games';
    }
  }

  function toggleFullscreen() {
    var doc = document;
    var el = document.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(function () {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      dom.btnFullscreen.setAttribute('aria-pressed', 'true');
    } else {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(function () {});
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      dom.btnFullscreen.setAttribute('aria-pressed', 'false');
    }
  }

  // Pointer & touch steering on the river canvas
  function bindSteeringControls() {
    dom.canvas.addEventListener('pointerdown', function (e) {
      if (!gameState || gameState.status !== 'playing') return;
      sim.dragging = true;
      sim.dragPointerId = e.pointerId;
      sim.dragStartX = e.clientX;
      sim.dragStartPlayerX = sim.targetPlayerX;
      dom.swipeHint.classList.remove('is-visible');
      try { dom.canvas.setPointerCapture(e.pointerId); } catch (_) {}

      // Also allow direct tap-to-steer toward tapped side if user taps without dragging
      var rect = dom.canvas.getBoundingClientRect();
      var tapNorm = (e.clientX - rect.left) / rect.width;
      sim.targetPlayerX = Math.max(0.11, Math.min(0.89, tapNorm));
      sim.dragStartPlayerX = sim.targetPlayerX;
    });

    dom.canvas.addEventListener('pointermove', function (e) {
      if (!sim.dragging || e.pointerId !== sim.dragPointerId) return;
      if (!gameState || gameState.status !== 'playing') return;
      var rect = dom.canvas.getBoundingClientRect();
      var dxNorm = (e.clientX - sim.dragStartX) / rect.width;
      sim.targetPlayerX = Math.max(0.11, Math.min(0.89, sim.dragStartPlayerX + dxNorm * 1.15));
    });

    function endDrag(e) {
      if (e.pointerId === sim.dragPointerId) {
        sim.dragging = false;
        sim.dragPointerId = null;
      }
    }

    dom.canvas.addEventListener('pointerup', endDrag);
    dom.canvas.addEventListener('pointercancel', endDrag);

    window.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') sim.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') sim.keys.right = true;
    });
    window.addEventListener('keyup', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') sim.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') sim.keys.right = false;
    });
  }

  function bindUiEvents() {
    dom.btnClose.addEventListener('click', navigateHome);

    dom.btnAudio.addEventListener('click', function () {
      var next = !PipetteAudio.muted;
      PipetteAudio.setMuted(next);
      dom.btnAudio.classList.toggle('is-muted', next);
      dom.btnAudio.setAttribute('aria-pressed', String(next));
    });

    dom.btnFullscreen.addEventListener('click', toggleFullscreen);

    // Page 1 -> Page 2
    dom.btnTitleNext.addEventListener('click', function () {
      demoIndex = 0;
      renderDemoSlide();
      showScreen('demo');
    });

    // Page 2 Demo navigation (Next through slides -> start game)
    dom.btnDemoNext.addEventListener('click', function () {
      if (demoIndex < DEMO_SLIDES.length - 1) {
        demoIndex += 1;
        renderDemoSlide();
      } else {
        startNewRun();
      }
    });

    // Page 5 Question buttons (stopPropagation so click never bubbles to modalBackdrop!)
    dom.btnAnswerRight.addEventListener('click', function (e) {
      e.stopPropagation();
      handleAnswer('right');
    });
    dom.btnAnswerWrong.addEventListener('click', function (e) {
      e.stopPropagation();
      handleAnswer('wrong');
    });

    // Tap anywhere to dismiss feedback popups (Pages 4, 6, 7, 8) once visible
    dom.modalBackdrop.addEventListener('click', function (e) {
      if (!activeDismissiblePopup) return;
      if (performance.now() - popupOpenedAt < 180) return;
      if (gameState && gameState.status === 'feedback') {
        e.stopPropagation();
        dismissFeedbackPopup();
      }
    });

    // Page 9 & 10 Play Again buttons
    dom.btnGameoverReplay.addEventListener('click', function (e) {
      e.stopPropagation();
      startNewRun();
    });
    dom.btnWinReplay.addEventListener('click', function (e) {
      e.stopPropagation();
      startNewRun();
    });

    // Unlock BGM cleanly on first user interaction (mobile/desktop autoplay policy)
    function unlockAudioOnce() {
      PipetteAudio.unlock();
      window.removeEventListener('pointerdown', unlockAudioOnce);
      window.removeEventListener('touchstart', unlockAudioOnce);
      window.removeEventListener('keydown', unlockAudioOnce);
    }
    window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
    window.addEventListener('touchstart', unlockAudioOnce, { passive: true });
    window.addEventListener('keydown', unlockAudioOnce, { passive: true });

    // Smoothly fade out/in when switching browser tabs
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        PipetteAudio.bgm.menu.pause();
        PipetteAudio.bgm.game.pause();
      } else if (PipetteAudio.unlocked && !PipetteAudio.muted && PipetteAudio.activeBgmName) {
        PipetteAudio._runFade(600);
      }
    });

    // Prevent accidental double-tap / pinch zoom on mobile
    document.addEventListener('dblclick', function (e) {
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('gesturestart', function (e) {
      e.preventDefault();
    }, { passive: false });

    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvas, 120);
    });
  }

  function init() {
    initWaterSurface();
    bindUiEvents();
    bindSteeringControls();
    preloadAssets(function () {
      showScreen('title');
    });
  }

  init();
})();
