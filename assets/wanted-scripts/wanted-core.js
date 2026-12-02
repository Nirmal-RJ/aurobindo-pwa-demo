export const ROUND_DURATION_SECONDS = 180;
export const WRONG_DROP_PENALTY_SECONDS = 5;
export const BIN_TARGET_COUNT = 4;
export const VISIBLE_BIN_COUNT = 3;
export const CRATES_PER_ROUND = 5;
export const PRO_DAILY_STAR_CAP = 10;

export const LEVELS = {
  basic: {
    id: 'basic',
    label: 'BASIC',
    cratesPerRound: 5,
    durationSeconds: 180,
    penaltySeconds: 5,
    instantFailOnMistake: false,
    beltSpeedPct: 11.2,
    starsToUnlockNext: 3
  },
  advanced: {
    id: 'advanced',
    label: 'ADVANCED',
    cratesPerRound: 6,
    durationSeconds: 180,
    penaltySeconds: 10,
    instantFailOnMistake: false,
    beltSpeedPct: 12.8,
    starsToUnlockNext: 3
  },
  pro: {
    id: 'pro',
    label: 'PRO',
    cratesPerRound: 6,
    durationSeconds: 180,
    penaltySeconds: 0,
    instantFailOnMistake: true,
    beltSpeedPct: 14.2,
    dailyStarCap: PRO_DAILY_STAR_CAP
  }
};

export function getLevelConfig(levelId) {
  return LEVELS[levelId] || LEVELS.basic;
}

export function getTodayDateKey(dateObj) {
  const d = dateObj instanceof Date ? dateObj : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createProgressState(saved = null, todayKey = getTodayDateKey()) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const basicStars = Math.max(0, Math.min(3, Number(s.basicStars) || 0));
  const advancedStars = Math.max(0, Math.min(3, Number(s.advancedStars) || 0));
  const advancedUnlocked = Boolean(s.advancedUnlocked || basicStars >= 3);
  const proUnlocked = Boolean(s.proUnlocked || advancedStars >= 3);
  const sameDay = s.proStarDate === todayKey;
  const proDailyStars = sameDay ? Math.max(0, Math.min(PRO_DAILY_STAR_CAP, Number(s.proDailyStars) || 0)) : 0;

  return {
    basicStars,
    advancedStars,
    advancedUnlocked,
    proUnlocked,
    proDailyStars,
    proStarDate: todayKey
  };
}

export function recordLevelWin(progress, levelId, todayKey = getTodayDateKey()) {
  if (progress.proStarDate !== todayKey) {
    progress.proDailyStars = 0;
    progress.proStarDate = todayKey;
  }

  if (levelId === 'basic') {
    const wasUnlocked = progress.advancedUnlocked;
    progress.basicStars = Math.min(3, progress.basicStars + 1);
    if (progress.basicStars >= 3) {
      progress.advancedUnlocked = true;
    }
    if (!wasUnlocked && progress.advancedUnlocked) {
      return { outcomeScreen: 'basic-unlocked', stars: progress.basicStars, unlockedNext: true };
    }
    return { outcomeScreen: 'basic-star', stars: progress.basicStars, unlockedNext: false };
  }

  if (levelId === 'advanced') {
    const wasUnlocked = progress.proUnlocked;
    progress.advancedStars = Math.min(3, progress.advancedStars + 1);
    if (progress.advancedStars >= 3) {
      progress.proUnlocked = true;
    }
    if (!wasUnlocked && progress.proUnlocked) {
      return { outcomeScreen: 'advanced-unlocked', stars: progress.advancedStars, unlockedNext: true };
    }
    return { outcomeScreen: 'advanced-star', stars: progress.advancedStars, unlockedNext: false };
  }

  // Pro: 0-mistake perfect round awards 1 daily star up to 10/10 (resets daily)
  const hadCap = progress.proDailyStars >= PRO_DAILY_STAR_CAP;
  if (!hadCap) {
    progress.proDailyStars = Math.min(PRO_DAILY_STAR_CAP, progress.proDailyStars + 1);
  }
  const atCap = progress.proDailyStars >= PRO_DAILY_STAR_CAP;
  return {
    outcomeScreen: atCap ? 'pro-daily-cap' : 'pro-perfect',
    proDailyStars: progress.proDailyStars,
    starAwarded: !hadCap
  };
}

const ASSET_BASE = '../wanted-assets/glassware';

export const JUICE_PAIRS = [
  // Juice Set 1
  { id: 'pineapple-lime-ginger', wanted: 'Pineapple Lime Ginger', decoy: 'Pineapple Lemon Ginger' },
  { id: 'mixed-berry-mint', wanted: 'Mixed Berry Mint', decoy: 'Mixed Cherry Mint' },
  { id: 'peach-pear-cinnamon', wanted: 'Peach Pear Cinnamon', decoy: 'Peach Pear Cardamom' },
  { id: 'blueberry-lemon-blast', wanted: 'Blueberry Lemon Blast', decoy: 'Blueberry Lime Blast' },
  { id: 'strawberry-mint-splash', wanted: 'Strawberry Mint Splash', decoy: 'Strawberry Mint Smash' },

  // Juice Set 2
  { id: 'pineapple-mint-zinger', wanted: 'Pineapple Mint Zinger', decoy: 'Pineapple Mint Ginger' },
  { id: 'mixed-berry-mojito', wanted: 'Mixed Berry Mojito', decoy: 'Mixed Cherry Mojito' },
  { id: 'peach-pear-delight', wanted: 'Peach Pear Delight', decoy: 'Peach Pear Delite' },
  { id: 'strawberry-lemon-splash', wanted: 'Strawberry Lemon Splash', decoy: 'Strawberry Lime Splash' },
  { id: 'blueberry-passion-twist', wanted: 'Blueberry Passion Twist', decoy: 'Blueberry Passion Twirl' },

  // Working Standard Set
  { id: 'donepezil-hcl-usp', wanted: 'Donepezil Hydrochloride USP', decoy: 'Duloxetine Hydrochloride USP' },
  { id: 'lamivudine-usp', wanted: 'Lamivudine USP', decoy: 'Lamotrigine USP' },
  { id: 'duloxetine-hcl-pheur', wanted: 'Duloxetine Hydrochloride Ph.Eur.', decoy: 'Donepezil Hydrochloride Ph.Eur.' },
  { id: 'levetiracetam-pheur', wanted: 'Levetiracetam Ph.Eur.', decoy: 'Losartan Potassium Ph.Eur.' },
  { id: 'escitalopram-oxalate-pheur', wanted: 'Escitalopram Oxalate Ph.Eur.', decoy: 'Escitalopram Oxalate USP' }
];

export const TOTAL_ROUND_TARGET = CRATES_PER_ROUND * BIN_TARGET_COUNT;

export const GLASSWARE_CATALOG = [
  // Capped & Clean (Valid candidates when label matches a Wanted crate)
  { id: 'beaker-cap', type: 'beaker', typeLabel: 'Beaker', condition: 'good', src: `${ASSET_BASE}/beaker-with-cap.webp` },
  { id: 'flask-cap', type: 'flask', typeLabel: 'Vol. Flask', condition: 'good', src: `${ASSET_BASE}/volumetric-flask-with-cap.webp` },

  // Uncapped decoy (missing stopper — must NOT be packed!)
  { id: 'flask-nocap', type: 'flask', typeLabel: 'Vol. Flask', condition: 'uncapped', src: `${ASSET_BASE}/volumetric-flask-without-cap.webp` }
];

export function makeBinFromPair(pair, slotIndex) {
  return {
    id: `bin-${slotIndex}`,
    pairId: pair.id,
    juiceName: pair.wanted,
    decoyName: pair.decoy,
    target: BIN_TARGET_COUNT,
    count: 0,
    transitioning: false,
    retired: false
  };
}

export const DEFAULT_BINS = JUICE_PAIRS.slice(0, VISIBLE_BIN_COUNT).map((pair, idx) =>
  makeBinFromPair(pair, idx)
);

export function createRoundBins(rng = Math.random, cratesPerRound = CRATES_PER_ROUND) {
  const pool = [...JUICE_PAIRS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const totalCrates = Math.max(VISIBLE_BIN_COUNT, Math.min(pool.length, Number(cratesPerRound) || CRATES_PER_ROUND));
  const roundPairs = pool.slice(0, totalCrates);
  const bins = roundPairs.slice(0, VISIBLE_BIN_COUNT).map((pair, idx) => makeBinFromPair(pair, idx));
  const pendingPairs = roundPairs.slice(VISIBLE_BIN_COUNT);
  return { bins, pendingPairs };
}

export function createInitialBins(rng = Math.random) {
  return createRoundBins(rng).bins;
}

export function formatTimer(totalSeconds) {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function areAllBinsComplete(bins, pendingPairs = []) {
  return (
    Array.isArray(bins) &&
    bins.length > 0 &&
    (!Array.isArray(pendingPairs) || pendingPairs.length === 0) &&
    bins.every((b) => b.retired || b.count >= b.target)
  );
}

/**
 * Picks the next item to spawn on the horizontal conveyor belt with rich variety:
 * - 45%: exact match (Name 1) for one of the currently incomplete trays
 * - 23%: look-alike decoy (Name 2) matching one of the active trays
 * - 18%: unrelated random label from the remaining 15-pair catalog (keeps variety even with 1 tray left)
 * - 14%: uncapped flask decoy (missing stopper)
 */
export function pickNextBeltItem(bins, rng = Math.random) {
  const incompleteBins = bins.filter((b) => !b.retired && !b.transitioning && b.count < b.target);
  const goodPool = GLASSWARE_CATALOG.filter((g) => g.condition === 'good');
  const roll = rng();

  // 45% chance: spawn an exact Wanted item (Name 1) for an incomplete tray
  if (incompleteBins.length > 0 && roll < 0.45) {
    const bin = incompleteBins[Math.floor(rng() * incompleteBins.length)];
    const chosen = goodPool[Math.floor(rng() * goodPool.length)] || GLASSWARE_CATALOG[0];
    return {
      ...chosen,
      juiceName: bin.juiceName,
      isDecoyName: false
    };
  }

  // 23% chance: spawn a look-alike decoy (Name 2) matching one of the active trays
  if (roll < 0.68) {
    const targetPool = incompleteBins.length > 0 ? incompleteBins : bins.filter((b) => !b.retired);
    const bin = targetPool[Math.floor(rng() * targetPool.length)] || DEFAULT_BINS[0];
    const chosen = goodPool[Math.floor(rng() * goodPool.length)] || GLASSWARE_CATALOG[0];
    return {
      ...chosen,
      juiceName: bin.decoyName,
      isDecoyName: true
    };
  }

  // 18% chance: spawn an unrelated random label from the rest of the 15-pair pool for variety
  if (roll < 0.86) {
    const activePairIds = new Set(bins.filter((b) => !b.retired).map((b) => b.pairId));
    const otherPairs = JUICE_PAIRS.filter((p) => !activePairIds.has(p.id));
    const pickPool = otherPairs.length > 0 ? otherPairs : JUICE_PAIRS;
    const pair = pickPool[Math.floor(rng() * pickPool.length)];
    const useDecoy = rng() < 0.5;
    const chosen = goodPool[Math.floor(rng() * goodPool.length)] || GLASSWARE_CATALOG[0];
    return {
      ...chosen,
      juiceName: useDecoy ? pair.decoy : pair.wanted,
      isDecoyName: useDecoy
    };
  }

  // 14% chance: spawn an uncapped flask decoy (missing stopper)
  const activePool = incompleteBins.length > 0 ? incompleteBins : bins.filter((b) => !b.retired);
  const refBin = activePool[Math.floor(rng() * activePool.length)] || DEFAULT_BINS[0];
  const uncappedPool = GLASSWARE_CATALOG.filter((g) => g.condition === 'uncapped');
  const chosen = uncappedPool[Math.floor(rng() * uncappedPool.length)] || GLASSWARE_CATALOG[0];
  return {
    ...chosen,
    juiceName: refBin.juiceName,
    isDecoyName: false
  };
}

export function checkBinDrop(item, bin) {
  if (!item || !bin || bin.retired || bin.transitioning) {
    return { correct: false, errorKind: 'other', reason: 'Drop the glassware into an active crate.' };
  }
  if (bin.count >= bin.target) {
    return { correct: false, errorKind: 'other', reason: 'This crate is already full!' };
  }
  if (item.condition === 'uncapped') {
    return {
      correct: false,
      errorKind: 'no-lid',
      reason: 'Uncapped glassware cannot be packed!',
      itemName: item.juiceName || '',
      expectedName: bin.juiceName
    };
  }
  if (item.condition === 'broken') {
    return { correct: false, errorKind: 'other', reason: 'Broken glassware cannot be packed!' };
  }
  if (item.condition === 'contaminated') {
    return { correct: false, errorKind: 'other', reason: 'Contaminated glassware rejected!' };
  }
  if (item.condition === 'unlabelled' || !item.juiceName) {
    return { correct: false, errorKind: 'wrong-match', reason: 'Unlabelled glassware cannot be packed!' };
  }
  if (item.juiceName !== bin.juiceName) {
    if (item.isDecoyName || item.juiceName === bin.decoyName) {
      return {
        correct: false,
        errorKind: 'wrong-match',
        reason: `"${item.juiceName}" is a decoy, not "${bin.juiceName}"`,
        itemName: item.juiceName,
        expectedName: bin.juiceName,
        isDecoy: true
      };
    }
    return {
      correct: false,
      errorKind: 'wrong-match',
      reason: `"${item.juiceName}" does not match "${bin.juiceName}"`,
      itemName: item.juiceName,
      expectedName: bin.juiceName,
      isDecoy: false
    };
  }
  return { correct: true, errorKind: null, reason: '' };
}
