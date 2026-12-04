(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PipetteCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_KADAS = 5;
  var TOTAL_QUESTIONS = 5;
  var STORAGE_KEY_PROGRESS = 'apl_pipette_progress_v1';

  // Royal Kadas ordered from top (nearest wrist) to bottom (nearest water)
  var KADA_DEFS = [
    {
      id: 'gold',
      name: 'Gold Kada',
      intact: '../pipette-assets/page-3/1-gold-kada.webp',
      broken: '../pipette-assets/page-3/1-gold-kada-broken.webp',
      color: '#ffd24c'
    },
    {
      id: 'silver',
      name: 'Silver Kada',
      intact: '../pipette-assets/page-3/2-silver-kada.webp',
      broken: '../pipette-assets/page-3/2-silver-kada-broken.webp',
      color: '#d8eeff'
    },
    {
      id: 'bronze',
      name: 'Bronze Kada',
      intact: '../pipette-assets/page-3/3-bronze-kada.webp',
      broken: '../pipette-assets/page-3/3-bronze-kada-broken.webp',
      color: '#f09a4e'
    },
    {
      id: 'blue',
      name: 'Sapphire Kada',
      intact: '../pipette-assets/page-3/4-blue-kada.webp',
      broken: '../pipette-assets/page-3/4-blue-kada-broken.webp',
      color: '#3ea4ff'
    },
    {
      id: 'red',
      name: 'Ruby Kada',
      intact: '../pipette-assets/page-3/5-red-kada.webp',
      broken: '../pipette-assets/page-3/5-red-kada-broken.webp',
      color: '#ff3b5c'
    }
  ];

  // All 10 river obstacle assets (widthNorm = true visible art width after trimming transparent margins)
  var OBSTACLE_DEFS = [
    {
      id: 'buoy',
      label: 'Buoy',
      src: '../pipette-assets/page-3/obstacle-1-buoy.webp',
      widthNorm: 0.22,
      hitboxScaleX: 0.68,
      hitboxScaleY: 0.68,
      ripple: { scaleX: 1.38, scaleY: 1.05, offsetY: 0.34, angleDeg: 0, alpha: 0.90 }
    },
    {
      id: 'wooden-log',
      label: 'Wooden Log',
      src: '../pipette-assets/page-3/obstacle-2-wooden-log.webp',
      widthNorm: 0.37,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.52,
      ripple: { scaleX: 1.24, scaleY: 0.85, offsetY: 0.16, angleDeg: 28, alpha: 0.86 }
    },
    {
      id: 'log-v2',
      label: 'Mossy Log',
      src: '../pipette-assets/page-3/obstacle-8-log-v2.webp',
      widthNorm: 0.38,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.50,
      ripple: { scaleX: 1.22, scaleY: 0.88, offsetY: 0.26, angleDeg: -6, alpha: 0.86 }
    },
    {
      id: 'log-v3',
      label: 'Splintered Log',
      src: '../pipette-assets/page-3/obstacle-9-log-v3.webp',
      widthNorm: 0.36,
      hitboxScaleX: 0.68,
      hitboxScaleY: 0.48,
      ripple: { scaleX: 1.22, scaleY: 0.84, offsetY: 0.16, angleDeg: 28, alpha: 0.86 }
    },
    {
      id: 'log-v4',
      label: 'Driftwood Branch',
      src: '../pipette-assets/page-3/obstacle-10-log-v4.webp',
      widthNorm: 0.39,
      hitboxScaleX: 0.66,
      hitboxScaleY: 0.44,
      ripple: { scaleX: 1.18, scaleY: 0.82, offsetY: 0.14, angleDeg: 22, alpha: 0.84 }
    },
    {
      id: 'stone',
      label: 'Stone',
      src: '../pipette-assets/page-3/obstacle-3-stone.webp',
      widthNorm: 0.25,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.68,
      ripple: { scaleX: 1.36, scaleY: 1.05, offsetY: 0.30, angleDeg: 0, alpha: 0.90 }
    },
    {
      id: 'stone-v2',
      label: 'Sandstone Boulder',
      src: '../pipette-assets/page-3/obstacle-11-stone-v2.webp',
      widthNorm: 0.26,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.68,
      ripple: { scaleX: 1.36, scaleY: 1.05, offsetY: 0.32, angleDeg: 0, alpha: 0.90 }
    },
    {
      id: 'stone-v3',
      label: 'Slate Boulder',
      src: '../pipette-assets/page-3/obstacle-12-stone-v3.webp',
      widthNorm: 0.26,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.66,
      ripple: { scaleX: 1.36, scaleY: 1.05, offsetY: 0.32, angleDeg: 0, alpha: 0.90 }
    },
    {
      id: 'stone-v4',
      label: 'Red River Rock',
      src: '../pipette-assets/page-3/obstacle-13-stone-v4.webp',
      widthNorm: 0.28,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.66,
      ripple: { scaleX: 1.38, scaleY: 1.05, offsetY: 0.32, angleDeg: 0, alpha: 0.90 }
    },
    {
      id: 'mountain-tip',
      label: 'Mountain Tip',
      src: '../pipette-assets/page-3/obstacle-4-mountain-tip.webp',
      widthNorm: 0.27,
      hitboxScaleX: 0.68,
      hitboxScaleY: 0.68,
      ripple: { scaleX: 1.42, scaleY: 1.08, offsetY: 0.34, angleDeg: 0, alpha: 0.90 }
    },
    {
      id: 'broken-boat',
      label: 'Broken Boat',
      src: '../pipette-assets/page-3/obstacle-5-broken-boat.webp',
      widthNorm: 0.40,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.56,
      ripple: { scaleX: 1.26, scaleY: 0.92, offsetY: 0.26, angleDeg: -14, alpha: 0.85 }
    },
    {
      id: 'crocodile',
      label: 'Crocodile',
      src: '../pipette-assets/page-3/obstacle-6-crocodile.webp',
      widthNorm: 0.35,
      hitboxScaleX: 0.72,
      hitboxScaleY: 0.52,
      swimsDiagonally: true,
      defaultFacing: -1, // sprite faces down-left naturally
      swimSpeedX: 0.16
    },
    {
      id: 'shark-fin',
      label: 'Shark Fin',
      src: '../pipette-assets/page-3/obstacle-7-shark-fin.webp',
      widthNorm: 0.48,
      hitboxScaleX: 0.82,
      hitboxScaleY: 0.50,
      swimsDiagonally: true,
      defaultFacing: -1, // shark faces left naturally
      swimSpeedX: 0.21
    }
  ];

  // Internal difficulty profiles (never shown as "Level 1 / Level 2" in UI)
  var INTERNAL_PROFILES = {
    protected: {
      tier: 1,
      startingKadas: 1,
      hasShield: true,
      baseSpeed: 0.21,         // stage-heights per second
      speedRampPerQ: 0.012,    // gentle ramp per question answered
      spawnIntervalMs: 1520,
      minSpawnIntervalMs: 1180,
      maxActiveObstacles: 3,
      minHorizontalGapNorm: 0.38,
      obstaclesPerQuestionMin: 10,
      obstaclesPerQuestionMax: 10
    },
    standard: {
      tier: 2,
      startingKadas: 1,
      hasShield: false,
      baseSpeed: 0.28,
      speedRampPerQ: 0.018,
      spawnIntervalMs: 1180,
      minSpawnIntervalMs: 880,
      maxActiveObstacles: 4,
      minHorizontalGapNorm: 0.32,
      obstaclesPerQuestionMin: 10,
      obstaclesPerQuestionMax: 10
    }
  };

  // Official 24-question Right/Wrong QC Pipette question bank
  var QUESTION_BANK = [
    {
      id: 'q1',
      text: 'Secretly hiding your pipette and reusing it saves a lot of time and doesn’t contaminate.',
      answer: 'wrong'
    },
    {
      id: 'q2',
      text: 'Only a super scientist knows the true value of the pipette, and never compromises on it.',
      answer: 'right'
    },
    {
      id: 'q3',
      text: 'Reading the meniscus from slightly above is fine, since the mark is clearly visible.',
      answer: 'wrong'
    },
    {
      id: 'q4',
      text: 'Always blow out the last drop so the full 10 mL is delivered.',
      answer: 'wrong'
    },
    {
      id: 'q5',
      text: 'If the beaker already contains exactly 10 mL, that’s enough for a 10 mL pipette to draw the full volume in one go.',
      answer: 'wrong'
    },
    {
      id: 'q6',
      text: 'A rubber bulb is better than a silicone bulb.',
      answer: 'wrong'
    },
    {
      id: 'q7',
      text: 'Only intelligent scientists hide their pipette to reuse it for the next experiment or the next day.',
      answer: 'wrong'
    },
    {
      id: 'q8',
      text: 'A freshly washed pipette is clean enough. Rinsing it with the sample just wastes solution.',
      answer: 'wrong'
    },
    {
      id: 'q9',
      text: 'After filling, dab the tip with tissue so no extra drop goes into the flask.',
      answer: 'wrong'
    },
    {
      id: 'q10',
      text: 'A 10 mL graduated pipette is just as accurate as a 10 mL volumetric pipette for the standard dilution.',
      answer: 'wrong'
    },
    {
      id: 'q11',
      text: 'For a clear aqueous solution, read the lower meniscus at the bottom of the concave curve.',
      answer: 'right'
    },
    {
      id: 'q12',
      text: 'For a dark solution such as potassium permanganate, read the upper meniscus.',
      answer: 'right'
    },
    {
      id: 'q13',
      text: 'A warm or cold solution can be pipetted straight away without letting it reach ambient temperature.',
      answer: 'wrong'
    },
    {
      id: 'q14',
      text: 'A small air bubble won’t affect the volume if the meniscus is on the mark.',
      answer: 'wrong'
    },
    {
      id: 'q15',
      text: 'Dipping the tip into the liquid already in the flask helps deliver the full volume.',
      answer: 'wrong'
    },
    {
      id: 'q16',
      text: 'A small chip at the tip is fine if the mark is intact and the liquid still flows.',
      answer: 'wrong'
    },
    {
      id: 'q17',
      text: 'If a pipette just touched another solution, dipping it into the stock bottle can contaminate the whole bottle.',
      answer: 'right'
    },
    {
      id: 'q18',
      text: 'A wornout bulb cannot be used even if an extra squeeze still draws the liquid.',
      answer: 'right'
    },
    {
      id: 'q19',
      text: 'If the pipette looks clean and dry, you can skip the rinse step required by the STP.',
      answer: 'wrong'
    },
    {
      id: 'q20',
      text: 'You cannot reuse the same pipette without cleaning between batches even if both contain the same liquid.',
      answer: 'right'
    },
    {
      id: 'q21',
      text: 'A quick rinse with the next batch liquid is enough to skip the required cleaning between batches.',
      answer: 'wrong'
    },
    {
      id: 'q22',
      text: 'A pipette that looks empty and dry can still carry residue into the next batch.',
      answer: 'right'
    },
    {
      id: 'q23',
      text: 'A few drops of wash water left inside the pipette can dilute the next liquid drawn.',
      answer: 'right'
    },
    {
      id: 'q24',
      text: 'A pipette left at a shared workstation is ready to use if the last analyst says it was only used for water.',
      answer: 'wrong'
    },
    {
      id: 'q25',
      text: 'A reused pipette can damage your reputation as a super scientist.',
      answer: 'right'
    },
    {
      id: 'q26',
      text: 'Fresh pipette, fresh result. Every test deserves a clean start.',
      answer: 'right'
    },
    {
      id: 'q27',
      text: 'Hiding a pipette → Cultivation of contamination.',
      answer: 'right'
    },
    {
      id: 'q28',
      text: 'Your result is only as clean as your pipette.',
      answer: 'right'
    }
  ];
  var DUMMY_QUESTIONS = QUESTION_BANK;

  function shuffleArray(list, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function nextWaveTarget(profile, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var min = profile.obstaclesPerQuestionMin;
    var max = profile.obstaclesPerQuestionMax;
    return min + Math.floor(rand() * (max - min + 1));
  }

  function loadProgress(storage) {
    var store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return { firstRunCompleted: false, stars: 0 };
    try {
      var raw = store.getItem(STORAGE_KEY_PROGRESS);
      if (!raw) return { firstRunCompleted: false, stars: 0 };
      var parsed = JSON.parse(raw);
      return {
        firstRunCompleted: Boolean(parsed && parsed.firstRunCompleted),
        stars: Math.max(0, Number(parsed && parsed.stars) || 0)
      };
    } catch (_) {
      return { firstRunCompleted: false, stars: 0 };
    }
  }

  function saveProgress(progress, storage) {
    var store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    try {
      store.setItem(STORAGE_KEY_PROGRESS, JSON.stringify({
        firstRunCompleted: Boolean(progress.firstRunCompleted),
        stars: Math.max(0, Number(progress.stars) || 0)
      }));
    } catch (_) {
      // Ignore private-mode storage errors
    }
  }

  function getProfileForRun(isFirstTimePlayer) {
    return isFirstTimePlayer ? INTERNAL_PROFILES.protected : INTERNAL_PROFILES.standard;
  }

  function createGameState(options) {
    var opts = options || {};
    var isFirstTime = opts.isFirstTime !== undefined ? Boolean(opts.isFirstTime) : true;
    var profile = getProfileForRun(isFirstTime);
    var rng = opts.rng || Math.random;
    var bank = Array.isArray(opts.questions) && opts.questions.length >= TOTAL_QUESTIONS
      ? opts.questions
      : DUMMY_QUESTIONS;
    var deck = shuffleArray(bank, rng).slice(0, TOTAL_QUESTIONS);

    return {
      isFirstTime: isFirstTime,
      profile: profile,
      kadas: profile.startingKadas,
      maxKadas: MAX_KADAS,
      hasShield: profile.hasShield,
      shieldUsed: false,
      questionsAnswered: 0,
      totalQuestions: TOTAL_QUESTIONS,
      correctAnswers: 0,
      questions: deck,
      obstaclesClearedTotal: 0,
      obstaclesClearedThisWave: 0,
      nextQuestionAtObstacles: nextWaveTarget(profile, rng),
      status: 'playing', // 'playing' | 'question' | 'feedback' | 'won' | 'game-over'
      pendingWinAfterFeedback: false
    };
  }

  function recordObstacleCleared(state, rng) {
    if (!state || state.status !== 'playing') {
      return { triggerQuestion: false };
    }
    state.obstaclesClearedTotal += 1;
    state.obstaclesClearedThisWave += 1;

    if (
      state.questionsAnswered < state.totalQuestions &&
      state.obstaclesClearedThisWave >= state.nextQuestionAtObstacles
    ) {
      state.obstaclesClearedThisWave = 0;
      state.nextQuestionAtObstacles = nextWaveTarget(state.profile, rng);
      state.status = 'question';
      return {
        triggerQuestion: true,
        questionIndex: state.questionsAnswered,
        question: state.questions[state.questionsAnswered]
      };
    }

    return { triggerQuestion: false };
  }

  function applyObstacleHit(state) {
    if (!state || state.status !== 'playing') {
      return { outcome: 'ignored' };
    }

    // Internal Level 1 protection: absorb first hit without losing a kada
    if (state.hasShield) {
      state.hasShield = false;
      state.shieldUsed = true;
      state.status = 'feedback';
      return {
        outcome: 'shield-saved',
        popup: 'page-4',
        kadas: state.kadas,
        lostKadaIndex: -1
      };
    }

    var lostIndex = Math.max(0, state.kadas - 1);
    state.kadas = Math.max(0, state.kadas - 1);

    if (state.kadas <= 0) {
      state.status = 'game-over';
      return {
        outcome: 'game-over',
        popup: 'page-9',
        kadas: 0,
        lostKadaIndex: lostIndex
      };
    }

    state.status = 'feedback';
    return {
      outcome: 'obstacle-hit',
      popup: 'page-8',
      kadas: state.kadas,
      lostKadaIndex: lostIndex
    };
  }

  function applyQuestionAnswer(state, choice) {
    if (!state || state.status !== 'question') {
      return { outcome: 'ignored' };
    }
    var normalizedChoice = String(choice || '').toLowerCase() === 'right' ? 'right' : 'wrong';
    var q = state.questions[state.questionsAnswered];
    var isCorrect = Boolean(q && q.answer === normalizedChoice);

    state.questionsAnswered += 1;

    if (isCorrect) {
      state.correctAnswers += 1;
      var prevKadas = state.kadas;
      state.kadas = Math.min(state.maxKadas, state.kadas + 1);
      var gainedIndex = state.kadas > prevKadas ? state.kadas - 1 : state.kadas - 1;
      var reachedGoal = state.questionsAnswered >= state.totalQuestions;
      state.pendingWinAfterFeedback = reachedGoal;
      state.status = 'feedback';
      return {
        outcome: 'correct',
        popup: 'page-6',
        kadas: state.kadas,
        gainedKadaIndex: gainedIndex,
        willWinNext: reachedGoal
      };
    }

    // Wrong answer: lose 1 Royal Kada
    var lostIndex = Math.max(0, state.kadas - 1);
    state.kadas = Math.max(0, state.kadas - 1);

    if (state.kadas <= 0) {
      state.status = 'game-over';
      state.pendingWinAfterFeedback = false;
      return {
        outcome: 'game-over',
        popup: 'page-9',
        kadas: 0,
        lostKadaIndex: lostIndex,
        willWinNext: false
      };
    }

    var survivedAll = state.questionsAnswered >= state.totalQuestions;
    state.pendingWinAfterFeedback = survivedAll;
    state.status = 'feedback';
    return {
      outcome: 'wrong',
      popup: 'page-7',
      kadas: state.kadas,
      lostKadaIndex: lostIndex,
      willWinNext: survivedAll
    };
  }

  function finishFeedback(state) {
    if (!state || state.status !== 'feedback') {
      return { nextStatus: state ? state.status : 'idle' };
    }
    if (state.pendingWinAfterFeedback) {
      state.pendingWinAfterFeedback = false;
      state.status = 'won';
      return { nextStatus: 'won', popup: 'page-10' };
    }
    state.status = 'playing';
    return { nextStatus: 'playing' };
  }

  function checkBoxOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  // Predict when an obstacle reaches the hand row (y ~ 0.78) and verify a guaranteed safe corridor exists.
  // Prevents croc/shark + obstacle sandwiches or unblockable multi-obstacle walls.
  function isArrivalWindowSafe(candidate, existingObstacles, riverSpeed, opts) {
    var speed = Math.max(0.05, Number(riverSpeed) || 0.25);
    var cfg = opts || {};
    var handY = cfg.handY !== undefined ? cfg.handY : 0.78;
    var minCorridor = cfg.minCorridor !== undefined ? cfg.minCorridor : 0.28;
    var swimmerBufferSec = cfg.swimmerBufferSec !== undefined ? cfg.swimmerBufferSec : 1.15;
    var normalBufferSec = cfg.normalBufferSec !== undefined ? cfg.normalBufferSec : 0.95;

    function predict(ob) {
      var vy = speed * (ob.vyScale || 1);
      var tArrive = (handY - ob.y) / vy;
      var xAtHand = ob.x + (ob.vx || 0) * Math.max(0, tArrive);
      var hitScale = (ob.def && ob.def.hitboxScaleX) ? ob.def.hitboxScaleX : 0.7;
      var halfW = (ob.wNorm * hitScale) * 0.5 + 0.03;
      return {
        tArrive: tArrive,
        left: Math.max(0, xAtHand - halfW),
        right: Math.min(1, xAtHand + halfW),
        isSwimmer: Boolean(ob.def && ob.def.swimsDiagonally)
      };
    }

    var candPred = predict(candidate);
    var blocked = [[candPred.left, candPred.right]];

    for (var i = 0; i < existingObstacles.length; i++) {
      var ex = existingObstacles[i];
      if (ex.cleared || ex.y > handY + 0.08) continue;
      var exPred = predict(ex);
      var dt = Math.abs(exPred.tArrive - candPred.tArrive);

      // Swimmers (croc / shark) get an exclusive arrival window AND must never overlap other obstacles in transit
      if (candPred.isSwimmer || exPred.isSwimmer) {
        if (dt < swimmerBufferSec) {
          return false;
        }
        // Check trajectory overlap across upcoming 3.6 seconds so croc/shark never visually collide with other obstacles
        for (var t = 0; t <= 3.6; t += 0.25) {
          var cy1 = candidate.y + speed * (candidate.vyScale || 1) * t;
          var cy2 = ex.y + speed * (ex.vyScale || 1) * t;
          if (cy1 > 1.08 && cy2 > 1.08) break;
          if (cy1 < -0.15 || cy2 < -0.15) continue;
          var cx1 = candidate.x + (candidate.vx || 0) * t;
          var cx2 = ex.x + (ex.vx || 0) * t;
          var minDx = (candidate.wNorm + ex.wNorm) * 0.48 + 0.04;
          var minDy = ((candidate.hNorm || 0.14) + (ex.hNorm || 0.14)) * 0.48 + 0.04;
          if (Math.abs(cx1 - cx2) < minDx && Math.abs(cy1 - cy2) < minDy) {
            return false;
          }
        }
      } else if (dt < normalBufferSec) {
        blocked.push([exPred.left, exPred.right]);
      }
    }

    // Merge blocked horizontal intervals within navigable river bounds [0.06, 0.94]
    blocked.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    for (var m = 0; m < blocked.length; m++) {
      var seg = blocked[m];
      if (!merged.length || seg[0] > merged[merged.length - 1][1]) {
        merged.push([seg[0], seg[1]]);
      } else {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], seg[1]);
      }
    }

    // Find widest unobstructed corridor in [0.06, 0.94]
    var cursor = 0.06;
    var maxGap = 0;
    for (var k = 0; k < merged.length; k++) {
      if (merged[k][0] > cursor) {
        maxGap = Math.max(maxGap, merged[k][0] - cursor);
      }
      cursor = Math.max(cursor, merged[k][1]);
    }
    if (0.94 > cursor) {
      maxGap = Math.max(maxGap, 0.94 - cursor);
    }

    return maxGap >= minCorridor;
  }

  // Predict when an obstacle reaches the hand row (y ~ 0.78) and verify a guaranteed safe corridor exists.
  // Prevents croc/shark + obstacle sandwiches or unblockable multi-obstacle walls.
  function isArrivalWindowSafe(candidate, existingObstacles, riverSpeed, opts) {
    var speed = Math.max(0.05, Number(riverSpeed) || 0.25);
    var cfg = opts || {};
    var handY = cfg.handY !== undefined ? cfg.handY : 0.78;
    var minCorridor = cfg.minCorridor !== undefined ? cfg.minCorridor : 0.28;
    var swimmerBufferSec = cfg.swimmerBufferSec !== undefined ? cfg.swimmerBufferSec : 1.15;
    var normalBufferSec = cfg.normalBufferSec !== undefined ? cfg.normalBufferSec : 0.95;

    function predict(ob) {
      var vy = speed * (ob.vyScale || 1);
      var tArrive = (handY - ob.y) / vy;
      var xAtHand = ob.x + (ob.vx || 0) * Math.max(0, tArrive);
      var hitScale = (ob.def && ob.def.hitboxScaleX) ? ob.def.hitboxScaleX : 0.7;
      var halfW = (ob.wNorm * hitScale) * 0.5 + 0.03;
      return {
        tArrive: tArrive,
        left: Math.max(0, xAtHand - halfW),
        right: Math.min(1, xAtHand + halfW),
        isSwimmer: Boolean(ob.def && ob.def.swimsDiagonally)
      };
    }

    var candPred = predict(candidate);
    var blocked = [[candPred.left, candPred.right]];

    for (var i = 0; i < existingObstacles.length; i++) {
      var ex = existingObstacles[i];
      if (ex.cleared || ex.y > handY + 0.08) continue;
      var exPred = predict(ex);
      var dt = Math.abs(exPred.tArrive - candPred.tArrive);

      // Swimmers (croc / shark) get an exclusive arrival window AND must never overlap other obstacles in transit
      if (candPred.isSwimmer || exPred.isSwimmer) {
        if (dt < swimmerBufferSec) {
          return false;
        }
        // Check trajectory overlap across upcoming 3.6 seconds so croc/shark never visually collide with other obstacles
        for (var t = 0; t <= 3.6; t += 0.25) {
          var cy1 = candidate.y + speed * (candidate.vyScale || 1) * t;
          var cy2 = ex.y + speed * (ex.vyScale || 1) * t;
          if (cy1 > 1.08 && cy2 > 1.08) break;
          if (cy1 < -0.15 || cy2 < -0.15) continue;
          var cx1 = candidate.x + (candidate.vx || 0) * t;
          var cx2 = ex.x + (ex.vx || 0) * t;
          var minDx = (candidate.wNorm + ex.wNorm) * 0.48 + 0.04;
          var minDy = ((candidate.hNorm || 0.14) + (ex.hNorm || 0.14)) * 0.48 + 0.04;
          if (Math.abs(cx1 - cx2) < minDx && Math.abs(cy1 - cy2) < minDy) {
            return false;
          }
        }
      } else if (dt < normalBufferSec) {
        blocked.push([exPred.left, exPred.right]);
      }
    }

    // Merge blocked horizontal intervals within navigable river bounds [0.06, 0.94]
    blocked.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    for (var m = 0; m < blocked.length; m++) {
      var seg = blocked[m];
      if (!merged.length || seg[0] > merged[merged.length - 1][1]) {
        merged.push([seg[0], seg[1]]);
      } else {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], seg[1]);
      }
    }

    // Find widest unobstructed corridor in [0.06, 0.94]
    var cursor = 0.06;
    var maxGap = 0;
    for (var k = 0; k < merged.length; k++) {
      if (merged[k][0] > cursor) {
        maxGap = Math.max(maxGap, merged[k][0] - cursor);
      }
      cursor = Math.max(cursor, merged[k][1]);
    }
    if (0.94 > cursor) {
      maxGap = Math.max(maxGap, 0.94 - cursor);
    }

    return maxGap >= minCorridor;
  }

  return {
    MAX_KADAS: MAX_KADAS,
    TOTAL_QUESTIONS: TOTAL_QUESTIONS,
    STORAGE_KEY_PROGRESS: STORAGE_KEY_PROGRESS,
    KADA_DEFS: KADA_DEFS,
    OBSTACLE_DEFS: OBSTACLE_DEFS,
    INTERNAL_PROFILES: INTERNAL_PROFILES,
    QUESTION_BANK: QUESTION_BANK,
    DUMMY_QUESTIONS: DUMMY_QUESTIONS,
    loadProgress: loadProgress,
    saveProgress: saveProgress,
    getProfileForRun: getProfileForRun,
    createGameState: createGameState,
    recordObstacleCleared: recordObstacleCleared,
    applyObstacleHit: applyObstacleHit,
    applyQuestionAnswer: applyQuestionAnswer,
    finishFeedback: finishFeedback,
    checkBoxOverlap: checkBoxOverlap,
    isArrivalWindowSafe: isArrivalWindowSafe
  };
});
