export const STORAGE_KEY = 'mission-perfect-tray-progress-v1';

export const LEVELS = [
  { level: 1, pieces: 8 },
  { level: 2, pieces: 12 },
  { level: 3, pieces: 14 },
  { level: 4, pieces: 16 },
  { level: 5, pieces: 18 }
];

export const CONDITIONS = {
  labelled: {
    id: 'labelled',
    label: 'Good To Use',
    failText: 'Labelled glassware belong in Good To Use.'
  },
  unlabelled: {
    id: 'unlabelled',
    label: 'Unlabelled',
    failText: 'Unlabelled glassware belong in unlabelled.'
  },
  broken: {
    id: 'broken',
    label: 'Broken',
    failText: 'Chipped glassware belong in broken.'
  },
  contaminated: {
    id: 'contaminated',
    label: 'Contaminated',
    failText: 'Contaminated glassware belong in contaminated.'
  }
};

const ASSET_BASE = '../mission-perfect-tray-assets/glassware-assets';

export const GLASSWARE_ITEMS = [
  // Beaker
  { id: 'b-lab-1', condition: 'labelled', src: `${ASSET_BASE}/beaker/b-labelled-1.webp` },
  { id: 'b-lab-2', condition: 'labelled', src: `${ASSET_BASE}/beaker/b-labelled-2.webp` },
  { id: 'b-unl-1', condition: 'unlabelled', src: `${ASSET_BASE}/beaker/b-unlabelled-1.webp` },
  { id: 'b-unl-2', condition: 'unlabelled', src: `${ASSET_BASE}/beaker/b-unlabelled-2.webp` },
  { id: 'b-unl-3', condition: 'unlabelled', src: `${ASSET_BASE}/beaker/b-unlabelled-3.webp` },
  { id: 'b-unl-4', condition: 'unlabelled', src: `${ASSET_BASE}/beaker/b-unlabelled-4.webp` },
  { id: 'b-con-1', condition: 'contaminated', acceptedConditions: ['contaminated', 'unlabelled'], src: `${ASSET_BASE}/beaker/b-contaminated-1.webp` },
  { id: 'b-con-2', condition: 'contaminated', src: `${ASSET_BASE}/beaker/b-contaminated-2.webp` },
  { id: 'b-con-3', condition: 'contaminated', src: `${ASSET_BASE}/beaker/b-contaminated-3.webp` },

  // Test Tube
  { id: 't-lab-1', condition: 'labelled', src: `${ASSET_BASE}/test-tube/t-labeled-1.webp` },
  { id: 't-lab-2', condition: 'labelled', src: `${ASSET_BASE}/test-tube/t-labeled-2.webp` },
  { id: 't-unl-1', condition: 'unlabelled', src: `${ASSET_BASE}/test-tube/t-unlabeled-1.webp` },
  { id: 't-unl-2', condition: 'unlabelled', src: `${ASSET_BASE}/test-tube/t-unlabeled-2.webp` },
  { id: 't-unl-3', condition: 'unlabelled', src: `${ASSET_BASE}/test-tube/t-unlabeled-3.webp` },
  { id: 't-unl-4', condition: 'unlabelled', src: `${ASSET_BASE}/test-tube/t-unlabeled-4.webp` },
  { id: 't-brk-1', condition: 'broken', src: `${ASSET_BASE}/test-tube/t-broken-1.webp` },
  { id: 't-brk-2', condition: 'broken', src: `${ASSET_BASE}/test-tube/t-broken-2.webp` },
  { id: 't-brk-3', condition: 'broken', acceptedConditions: ['broken', 'unlabelled'], src: `${ASSET_BASE}/test-tube/t-broken-3.webp` },
  { id: 't-con-1', condition: 'contaminated', acceptedConditions: ['contaminated', 'unlabelled'], src: `${ASSET_BASE}/test-tube/t-cont-1.webp` },
  { id: 't-con-2', condition: 'contaminated', src: `${ASSET_BASE}/test-tube/t-cont-2.webp` },
  { id: 't-con-3', condition: 'contaminated', acceptedConditions: ['contaminated', 'unlabelled'], src: `${ASSET_BASE}/test-tube/t-cont-3.webp` },

  // Vial
  { id: 'v-lab-1', condition: 'labelled', src: `${ASSET_BASE}/vial/v-labeled-1.webp` },
  { id: 'v-lab-2', condition: 'labelled', src: `${ASSET_BASE}/vial/v-labeled-2-b.webp` },
  { id: 'v-unl-1', condition: 'unlabelled', src: `${ASSET_BASE}/vial/v-unlabeled-1.webp` },
  { id: 'v-unl-2', condition: 'unlabelled', src: `${ASSET_BASE}/vial/v-unlabeled-2.webp` },
  { id: 'v-unl-3', condition: 'unlabelled', src: `${ASSET_BASE}/vial/v-unlabeled-3-b.webp` },
  { id: 'v-unl-4', condition: 'unlabelled', src: `${ASSET_BASE}/vial/v-unlabeled-4-b.webp` },
  { id: 'v-brk-1', condition: 'broken', acceptedConditions: ['broken', 'unlabelled'], src: `${ASSET_BASE}/vial/v-broken-1.webp` },
  { id: 'v-brk-2', condition: 'broken', src: `${ASSET_BASE}/vial/v-broken-2.webp` },
  { id: 'v-brk-3', condition: 'broken', acceptedConditions: ['broken', 'unlabelled'], src: `${ASSET_BASE}/vial/v-broken-3.webp` },

  // Volumetric Flask
  { id: 'vf-lab-1', condition: 'labelled', src: `${ASSET_BASE}/volumetric-flask/vf-labeled-1.webp` },
  { id: 'vf-lab-2', condition: 'labelled', src: `${ASSET_BASE}/volumetric-flask/vf-labeled-2.webp` },
  { id: 'vf-lab-3', condition: 'labelled', src: `${ASSET_BASE}/volumetric-flask/vf-labeled-3-b.webp` },
  { id: 'vf-unl-1', condition: 'unlabelled', src: `${ASSET_BASE}/volumetric-flask/vf-unlabeled-1.webp` },
  { id: 'vf-unl-2', condition: 'unlabelled', src: `${ASSET_BASE}/volumetric-flask/vf-unlabeled-2.webp` },
  { id: 'vf-unl-3', condition: 'unlabelled', src: `${ASSET_BASE}/volumetric-flask/vf-unlabeled-3.webp` },
  { id: 'vf-unl-4', condition: 'unlabelled', src: `${ASSET_BASE}/volumetric-flask/vf-unlabeled-4.webp` },
  { id: 'vf-unl-5', condition: 'unlabelled', src: `${ASSET_BASE}/volumetric-flask/vf-unlabeled-5-b.webp` },
  { id: 'vf-unl-6', condition: 'unlabelled', src: `${ASSET_BASE}/volumetric-flask/vf-unlabeled-6-b.webp` },
  { id: 'vf-brk-1', condition: 'broken', src: `${ASSET_BASE}/volumetric-flask/vf-broken-1.webp` },
  { id: 'vf-brk-2', condition: 'broken', acceptedConditions: ['broken', 'unlabelled'], src: `${ASSET_BASE}/volumetric-flask/vf-broken-2.webp` },
  { id: 'vf-brk-3', condition: 'broken', acceptedConditions: ['broken', 'unlabelled'], src: `${ASSET_BASE}/volumetric-flask/vf-broken-3.webp` },
  { id: 'vf-con-1', condition: 'contaminated', acceptedConditions: ['contaminated', 'unlabelled'], src: `${ASSET_BASE}/volumetric-flask/vf-cont-1.webp` },
  { id: 'vf-con-2', condition: 'contaminated', src: `${ASSET_BASE}/volumetric-flask/vf-cont-2.webp` },
  { id: 'vf-con-3', condition: 'contaminated', acceptedConditions: ['contaminated', 'unlabelled'], src: `${ASSET_BASE}/volumetric-flask/vf-cont-3.webp` },
  { id: 'vf-con-4', condition: 'contaminated', src: `${ASSET_BASE}/volumetric-flask/vf-cont-4.webp` }
];

export function shuffle(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getLevelConfig(levelNumber) {
  return LEVELS.find((l) => l.level === levelNumber) || LEVELS[0];
}

export function generateLevelQueue(levelNumber, rng = Math.random) {
  const { pieces } = getLevelConfig(levelNumber);
  const conditionKeys = Object.keys(CONDITIONS);
  const byCondition = Object.fromEntries(
    conditionKeys.map((c) => [c, shuffle(GLASSWARE_ITEMS.filter((g) => g.condition === c), rng)])
  );

  // Build balanced list of conditions across the level
  const conditions = [];
  for (let i = 0; i < pieces; i++) {
    conditions.push(conditionKeys[i % conditionKeys.length]);
  }
  const shuffledConditions = shuffle(conditions, rng);

  const cursors = Object.fromEntries(conditionKeys.map((c) => [c, 0]));
  const queue = [];
  let prevId = null;

  for (const cond of shuffledConditions) {
    const pool = byCondition[cond];
    let idx = cursors[cond] % pool.length;
    if (idx === 0 && cursors[cond] > 0) {
      byCondition[cond] = shuffle(pool, rng);
    }
    let item = byCondition[cond][idx];
    if (item.id === prevId && pool.length > 1) {
      idx = (idx + 1) % pool.length;
      item = byCondition[cond][idx];
    }
    cursors[cond]++;
    prevId = item.id;
    queue.push(item);
  }
  return queue;
}

export function checkDrop(item, targetTubeCondition) {
  const accepted = item
    ? Array.isArray(item.acceptedConditions)
      ? item.acceptedConditions
      : [item.condition]
    : [];
  const correct = Boolean(item && accepted.includes(targetTubeCondition));
  const expected = item ? CONDITIONS[item.condition] : CONDITIONS.broken;
  return {
    correct,
    failText: correct ? '' : expected.failText
  };
}

export function createInitialProgress() {
  return {
    demoSeen: false,
    unlockedLevel: 1,
    stars: 0
  };
}

export function completeLevel(progress, completedLevel) {
  if (completedLevel >= 5) {
    return {
      completedAll: true,
      progress: {
        ...progress,
        unlockedLevel: 1,
        stars: (progress.stars || 0) + 1
      }
    };
  }
  const nextLevel = Math.min(5, Math.max(progress.unlockedLevel || 1, completedLevel + 1));
  return {
    completedAll: false,
    nextLevel,
    progress: {
      ...progress,
      unlockedLevel: nextLevel
    }
  };
}
