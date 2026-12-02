(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.SevenStepsCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const TOTAL_BRIDGE_SLOTS = 7;
  const DEFAULT_TIMER_SECONDS = 60;
  const LEVEL_1_TIMER_SECONDS = 60;
  const LEVEL_2_TIMER_SECONDS = 60;
  const STREAK_TARGET = 3;
  const MIN_LEVEL_2_TARGET_SECONDS = 5;

  /**
   * Alternating inward turn order:
   * Slot 1 (Rahim) -> Slot 7 (Ram) -> Slot 2 (Rahim) -> Slot 6 (Ram)
   * -> Slot 3 (Rahim) -> Slot 5 (Ram) -> Slot 4 (Both reunite!)
   */
  const TURN_SEQUENCE = Object.freeze([
    { turn: 0, slotIndex: 0, actor: 'rahim', label: 'Hero' },
    { turn: 1, slotIndex: 6, actor: 'ram', label: 'Hero' },
    { turn: 2, slotIndex: 1, actor: 'rahim', label: 'Hero' },
    { turn: 3, slotIndex: 5, actor: 'ram', label: 'Hero' },
    { turn: 4, slotIndex: 2, actor: 'rahim', label: 'Hero' },
    { turn: 5, slotIndex: 4, actor: 'ram', label: 'Hero' },
    { turn: 6, slotIndex: 3, actor: 'both', label: 'Heroes' }
  ]);

  /**
   * Level 1 catalog: 7 distractors + 7 valid SST (TPSSRRR) parameters = 14 unique terms.
   * Each bank (left and right) receives 1 shuffled copy of all 14 stones (28 total).
   */
  const STONE_CATALOG = Object.freeze([
    // 7 Distractors
    { id: 'relative-solvent-density', label: 'Relative Solvent Density', count: 2, isSST: false },
    { id: 'dissolution-rate', label: 'Dissolution Rate', count: 2, isSST: false },
    { id: 'particle-count', label: 'Particle Count', count: 2, isSST: false },
    { id: 'tapping-factor', label: 'Tapping Factor', count: 2, isSST: false },
    { id: 'retention-pressure', label: 'Retention Pressure', count: 2, isSST: false },
    { id: 'baseline-agreement', label: 'Baseline Agreement', count: 2, isSST: false },
    { id: 'signal-to-flow-ratio', label: 'Signal to Flow Ratio', count: 2, isSST: false },

    // 7 Valid SST Parameters (TPSSRRR)
    { id: 'retention-time', label: 'Retention Time', count: 2, isSST: true, mnemonic: 'R' },
    { id: 'standard-agreement', label: 'Standard Agreement', count: 2, isSST: true, mnemonic: 'S' },
    { id: 'signal-to-noise-ratio', label: 'Signal to Noise Ratio', count: 2, isSST: true, mnemonic: 'S' },
    { id: 'pct-rsd', label: '%RSD', count: 2, isSST: true, mnemonic: 'R' },
    { id: 'resolution', label: 'Resolution', count: 2, isSST: true, mnemonic: 'R' },
    { id: 'plate-count', label: 'Plate Count', count: 2, isSST: true, mnemonic: 'P' },
    { id: 'tailing-factor', label: 'Tailing Factor', count: 2, isSST: true, mnemonic: 'T' }
  ]);

  /**
   * Level 2 catalog: 7 distractor objectives + 7 valid SST objectives = 14 unique terms.
   * Each bank (left and right) receives 1 shuffled copy of all 14 stones (28 total).
   * Each valid objective maps 1-to-1 to its corresponding SST parameter shown faded on the bridge.
   */
  const LEVEL_2_STONE_CATALOG = Object.freeze([
    // 7 Distractor Objectives
    { id: 'peak-balance', label: 'Peak Balance', count: 2, isSST: false },
    { id: 'preparation', label: 'Preparation', count: 2, isSST: false },
    { id: 'sufficiency', label: 'Sufficiency', count: 2, isSST: false },
    { id: 'peak-chemistry', label: 'Peak Chemistry', count: 2, isSST: false },
    { id: 'peak-formation', label: 'Peak Formation', count: 2, isSST: false },
    { id: 'peak-contamination', label: 'Peak Contamination', count: 2, isSST: false },
    { id: 'deficiency', label: 'Deficiency', count: 2, isSST: false },

    // 7 Valid Objectives paired with the 7 SST (TPSSRRR) Parameters
    { id: 'peak-confirmation', label: 'Peak Confirmation', count: 2, isSST: true, matchesParamId: 'retention-time' },
    { id: 'consistency', label: 'Consistency', count: 2, isSST: true, matchesParamId: 'standard-agreement' },
    { id: 'sensitivity', label: 'Sensitivity', count: 2, isSST: true, matchesParamId: 'signal-to-noise-ratio' },
    { id: 'precision', label: 'Precision', count: 2, isSST: true, matchesParamId: 'pct-rsd' },
    { id: 'separation', label: 'Separation', count: 2, isSST: true, matchesParamId: 'resolution' },
    { id: 'efficiency', label: 'Efficiency', count: 2, isSST: true, matchesParamId: 'plate-count' },
    { id: 'peak-symmetry', label: 'Peak Symmetry', count: 2, isSST: true, matchesParamId: 'tailing-factor' }
  ]);

  const LEVEL_2_VALID_OBJECTIVES = Object.freeze(
    LEVEL_2_STONE_CATALOG.filter((item) => item.isSST)
  );

  const OBJECTIVE_BY_PARAM_ID = Object.freeze(
    LEVEL_2_VALID_OBJECTIVES.reduce((acc, item) => {
      acc[item.matchesParamId] = item;
      return acc;
    }, {})
  );

  // Fixed Level 2 bridge order (left-to-right) matching the Level 2 Correct Match reference artwork:
  // 1) %RSD -> Precision, 2) Resolution -> Separation, 3) Plate Count -> Efficiency,
  // 4) Tailing Factor -> Peak Symmetry, 5) Retention Time -> Peak Confirmation,
  // 6) Standard Agreement -> Consistency, 7) Signal to Noise Ratio -> Sensitivity
  const LEVEL_2_SLOT_PARAM_ORDER = Object.freeze([
    'pct-rsd',
    'resolution',
    'plate-count',
    'tailing-factor',
    'retention-time',
    'standard-agreement',
    'signal-to-noise-ratio'
  ]);

  const VALID_SST_PARAMS = Object.freeze(
    STONE_CATALOG.filter((item) => item.isSST)
  );

  const DISTRACTOR_PARAMS = Object.freeze(
    STONE_CATALOG.filter((item) => !item.isSST)
  );

  const CATALOG_BY_ID = Object.freeze(
    STONE_CATALOG.reduce((acc, item) => {
      acc[item.id] = item;
      return acc;
    }, {})
  );

  function shuffleInPlace(arr, rng) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Builds the full 40-stone deck (20 left, 20 right), distributing copies
   * evenly across both banks so neither side is clustered with duplicates.
   * Level 1 uses SST parameter stones; Level 2 uses Objective stones.
   */
  function createStoneDeck(rng, level) {
    const catalog = level === 2 ? LEVEL_2_STONE_CATALOG : STONE_CATALOG;
    const leftPool = [];
    const rightPool = [];
    const rand = typeof rng === 'function' ? rng : Math.random;
    let oddToggle = rand() < 0.5 ? 0 : 1;
    let instanceCounter = 0;

    catalog.forEach((entry) => {
      const leftCount = entry.count % 2 === 0
        ? entry.count / 2
        : Math.floor(entry.count / 2) + (oddToggle === 0 ? 1 : 0);
      if (entry.count % 2 === 1) {
        oddToggle = 1 - oddToggle;
      }
      const rightCount = entry.count - leftCount;

      for (let i = 0; i < leftCount; i += 1) {
        instanceCounter += 1;
        leftPool.push({
          uid: `stone-${instanceCounter}`,
          termId: entry.id,
          label: entry.label,
          isSST: entry.isSST,
          mnemonic: entry.mnemonic || null,
          matchesParamId: entry.matchesParamId || null,
          bank: 'left',
          state: 'available' // 'available' | 'placed' | 'wrong'
        });
      }
      for (let i = 0; i < rightCount; i += 1) {
        instanceCounter += 1;
        rightPool.push({
          uid: `stone-${instanceCounter}`,
          termId: entry.id,
          label: entry.label,
          isSST: entry.isSST,
          mnemonic: entry.mnemonic || null,
          matchesParamId: entry.matchesParamId || null,
          bank: 'right',
          state: 'available'
        });
      }
    });

    shuffleInPlace(leftPool, rand);
    shuffleInPlace(rightPool, rand);

    // Light anti-clumping pass so adjacent stones in a bank rarely share the same termId
    [leftPool, rightPool].forEach((pool) => {
      for (let i = 1; i < pool.length; i += 1) {
        if (pool[i].termId === pool[i - 1].termId) {
          for (let j = i + 1; j < pool.length; j += 1) {
            if (pool[j].termId !== pool[i - 1].termId) {
              const tmp = pool[i];
              pool[i] = pool[j];
              pool[j] = tmp;
              break;
            }
          }
        }
      }
    });

    return { left: leftPool, right: rightPool };
  }

  function createGameState(options) {
    const opts = options || {};
    const level = opts.level === 2 ? 2 : 1;
    const timerSeconds = Number.isFinite(opts.timerSeconds) && opts.timerSeconds > 0
      ? opts.timerSeconds
      : DEFAULT_TIMER_SECONDS;
    const deck = createStoneDeck(opts.rng, level);

    // On Level 2, each of the 7 bridge slots displays a faded SST parameter
    // in the fixed Correct Match order (left to right), and ONLY its matching
    // Objective stone from the banks (e.g. 'Precision' for '%RSD') is accepted!
    let slotTargets = Array.from({ length: TOTAL_BRIDGE_SLOTS }, () => null);
    if (level === 2) {
      slotTargets = LEVEL_2_SLOT_PARAM_ORDER.map((paramId) => {
        const p = CATALOG_BY_ID[paramId];
        const obj = OBJECTIVE_BY_PARAM_ID[paramId];
        return {
          paramId: p.id,
          label: p.label,
          termId: obj.id,
          expectedLabel: obj.label,
          mnemonic: p.mnemonic
        };
      });
    }

    return {
      level: level,
      status: 'playing', // 'playing' | 'won' | 'lost'
      loseReason: null, // 'wrong-stone' | 'timeout' | null
      wrongStone: null,
      turnIndex: 0,
      rahimSlot: -1, // -1 = on left bank, 0..3 = on bridge slot
      ramSlot: -1,   // -1 = on right bank, 6..3 = on bridge slot
      timerSeconds: timerSeconds,
      remainingSeconds: timerSeconds,
      elapsedSeconds: 0,
      slotTargets: slotTargets,
      bridgeSlots: Array.from({ length: TOTAL_BRIDGE_SLOTS }, () => null),
      placedTermIds: [],
      stones: {
        left: deck.left,
        right: deck.right
      }
    };
  }

  function getActiveTurn(state) {
    if (!state || state.status !== 'playing') return null;
    if (state.turnIndex < 0 || state.turnIndex >= TURN_SEQUENCE.length) return null;
    return TURN_SEQUENCE[state.turnIndex];
  }

  function findStoneByUid(state, uid) {
    for (let i = 0; i < state.stones.left.length; i += 1) {
      if (state.stones.left[i].uid === uid) return state.stones.left[i];
    }
    for (let i = 0; i < state.stones.right.length; i += 1) {
      if (state.stones.right[i].uid === uid) return state.stones.right[i];
    }
    return null;
  }

  /**
   * Evaluates placing a stone (by uid) into the ONLY currently active bridge slot.
   * Stones can be picked from either bank.
   * If preferredSlotIndex is provided and does not match the active slot, placement is ignored.
   */
  function placeStone(state, uid, preferredSlotIndex) {
    if (!state || state.status !== 'playing') {
      return { ok: false, outcome: 'ignored', reason: 'not-playing' };
    }

    const activeTurn = getActiveTurn(state);
    if (!activeTurn) {
      return { ok: false, outcome: 'ignored', reason: 'no-active-turn' };
    }

    if (preferredSlotIndex !== undefined && preferredSlotIndex !== null && preferredSlotIndex !== activeTurn.slotIndex) {
      return { ok: false, outcome: 'ignored', reason: 'slot-locked' };
    }

    const slotIndex = activeTurn.slotIndex;
    const stone = findStoneByUid(state, uid);
    if (!stone) {
      return { ok: false, outcome: 'ignored', reason: 'stone-not-found' };
    }

    if (stone.state !== 'available') {
      return { ok: false, outcome: 'ignored', reason: 'stone-unavailable' };
    }

    // Wrong answer:
    // - distractor stone
    // - duplicate of an already-placed SST parameter
    // - on Level 2, a stone that does NOT match this slot's specific ghost SST parameter!
    const isDuplicateSST = stone.isSST && state.placedTermIds.indexOf(stone.termId) !== -1;
    const expectedTarget = state.slotTargets ? state.slotTargets[slotIndex] : null;
    const isWrongSlotMatch = Boolean(expectedTarget && stone.termId !== expectedTarget.termId);

    if (!stone.isSST || isDuplicateSST || isWrongSlotMatch) {
      stone.state = 'wrong';
      state.status = 'lost';
      state.loseReason = 'wrong-stone';
      state.wrongStone = {
        uid: stone.uid,
        termId: stone.termId,
        label: stone.label,
        slotIndex: slotIndex,
        actor: activeTurn.actor,
        isDuplicate: isDuplicateSST,
        expectedTermId: expectedTarget ? expectedTarget.termId : null
      };
      return {
        ok: false,
        outcome: 'wrong-lost',
        stone: stone,
        slotIndex: slotIndex,
        actor: activeTurn.actor,
        isDuplicate: isDuplicateSST,
        isWrongSlotMatch: isWrongSlotMatch
      };
    }

    // Valid unique SST parameter placed on the active bridge slot!
    stone.state = 'placed';
    state.placedTermIds.push(stone.termId);
    state.bridgeSlots[slotIndex] = {
      uid: stone.uid,
      termId: stone.termId,
      label: stone.label,
      mnemonic: stone.mnemonic
    };

    // Update hero positions
    if (activeTurn.actor === 'rahim') {
      state.rahimSlot = slotIndex;
    } else if (activeTurn.actor === 'ram') {
      state.ramSlot = slotIndex;
    } else if (activeTurn.actor === 'both') {
      state.rahimSlot = slotIndex;
      state.ramSlot = slotIndex;
    }

    state.turnIndex += 1;
    const placedCount = state.placedTermIds.length;
    const isWin = placedCount >= TOTAL_BRIDGE_SLOTS;
    if (isWin) {
      state.status = 'won';
    }

    return {
      ok: true,
      outcome: isWin ? 'won' : 'placed',
      stone: stone,
      slotIndex: slotIndex,
      actor: activeTurn.actor,
      placedCount: placedCount,
      nextTurn: getActiveTurn(state)
    };
  }

  function tickTimer(state, dtSeconds) {
    if (!state || state.status !== 'playing') {
      return { status: state ? state.status : 'idle', timedOut: false };
    }
    const dt = Math.max(0, Number(dtSeconds) || 0);
    state.elapsedSeconds += dt;
    state.remainingSeconds = Math.max(0, state.remainingSeconds - dt);
    if (state.remainingSeconds <= 0) {
      state.status = 'lost';
      state.loseReason = 'timeout';
      return { status: 'lost', timedOut: true };
    }
    return { status: 'playing', timedOut: false };
  }

  function formatTime(seconds) {
    const clamped = Math.max(0, Math.ceil(Number(seconds) || 0));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function createCampaignState(initialStars, lastStarDate) {
    return {
      level: 1,
      streak: 0,
      level1Times: [],
      level2TimerSeconds: null,
      starsEarned: Math.max(0, Number(initialStars) || 0),
      lastStarDate: lastStarDate || null
    };
  }

  function getTodayDateKey(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getLevelTimerSeconds(campaign) {
    return (!campaign || campaign.level === 1) ? LEVEL_1_TIMER_SECONDS : LEVEL_2_TIMER_SECONDS;
  }

  function getLevelTargetSeconds(campaign) {
    if (!campaign || campaign.level === 1) {
      return LEVEL_1_TIMER_SECONDS;
    }
    return Number.isFinite(campaign.level2TimerSeconds) && campaign.level2TimerSeconds >= MIN_LEVEL_2_TARGET_SECONDS
      ? campaign.level2TimerSeconds
      : 30;
  }

  function computeAverageSeconds(times) {
    if (!Array.isArray(times) || times.length === 0) return 30;
    const sum = times.reduce((acc, v) => acc + Math.max(1, Number(v) || 0), 0);
    return Math.max(MIN_LEVEL_2_TARGET_SECONDS, Math.round(sum / times.length));
  }

  function recordCampaignWin(campaign, elapsedSeconds, todayKey) {
    const runSeconds = Math.max(1, Math.round(Number(elapsedSeconds) || 0));

    if (campaign.level === 1) {
      campaign.streak = Math.min(STREAK_TARGET, campaign.streak + 1);
      campaign.level1Times.push(runSeconds);
      if (campaign.streak >= STREAK_TARGET) {
        campaign.level2TimerSeconds = computeAverageSeconds(campaign.level1Times);
        return {
          nextScreen: 'level-cleared',
          level: 1,
          streak: campaign.streak,
          runSeconds: runSeconds,
          level2TimerSeconds: campaign.level2TimerSeconds
        };
      }
      return {
        nextScreen: 'level-hub',
        level: 1,
        streak: campaign.streak,
        runSeconds: runSeconds
      };
    }

    // Level 2: timer is 60s, but player must beat (<=) their Level 1 average to keep the streak!
    const targetSeconds = getLevelTargetSeconds(campaign);
    if (runSeconds > targetSeconds) {
      campaign.streak = 0;
      return {
        nextScreen: 'target-missed',
        level: 2,
        streak: 0,
        runSeconds: runSeconds,
        targetSeconds: targetSeconds
      };
    }

    campaign.streak = Math.min(STREAK_TARGET, campaign.streak + 1);
    if (campaign.streak >= STREAK_TARGET) {
      const dateKey = todayKey || getTodayDateKey();
      const starAwarded = campaign.lastStarDate !== dateKey;
      if (starAwarded) {
        campaign.starsEarned += 1;
        campaign.lastStarDate = dateKey;
      }
      return {
        nextScreen: 'mission-complete',
        level: 2,
        streak: campaign.streak,
        runSeconds: runSeconds,
        starsEarned: campaign.starsEarned,
        starAwarded: starAwarded
      };
    }
    return {
      nextScreen: 'level-hub',
      level: 2,
      streak: campaign.streak,
      runSeconds: runSeconds
    };
  }

  function advanceToLevel2(campaign) {
    campaign.level = 2;
    campaign.streak = 0;
    return campaign;
  }

  function recordCampaignLoss(campaign) {
    campaign.streak = 0;
    if (campaign.level === 1) {
      campaign.level1Times = [];
    }
    return {
      level: campaign.level,
      streak: 0
    };
  }

  function resetCampaign(campaign) {
    campaign.level = 1;
    campaign.streak = 0;
    campaign.level1Times = [];
    campaign.level2TimerSeconds = null;
    return campaign;
  }

  return {
    TOTAL_BRIDGE_SLOTS,
    DEFAULT_TIMER_SECONDS,
    LEVEL_1_TIMER_SECONDS,
    LEVEL_2_TIMER_SECONDS,
    STREAK_TARGET,
    MIN_LEVEL_2_TARGET_SECONDS,
    TURN_SEQUENCE,
    STONE_CATALOG,
    LEVEL_2_STONE_CATALOG,
    LEVEL_2_VALID_OBJECTIVES,
    OBJECTIVE_BY_PARAM_ID,
    VALID_SST_PARAMS,
    DISTRACTOR_PARAMS,
    CATALOG_BY_ID,
    createStoneDeck,
    createGameState,
    getActiveTurn,
    findStoneByUid,
    placeStone,
    tickTimer,
    formatTime,
    createCampaignState,
    getTodayDateKey,
    getLevelTimerSeconds,
    getLevelTargetSeconds,
    computeAverageSeconds,
    recordCampaignWin,
    advanceToLevel2,
    recordCampaignLoss,
    resetCampaign
  };
});
