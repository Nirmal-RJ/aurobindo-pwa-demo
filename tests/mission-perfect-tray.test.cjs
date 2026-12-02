const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let core;
test('load mission-perfect-tray-core and verify all glassware assets exist', async () => {
  core = await import('../assets/mission-perfect-tray-scripts/mission-perfect-tray-core.js');
  assert.deepEqual(
    core.LEVELS.map((l) => l.pieces),
    [8, 12, 14, 16, 18]
  );
  assert.ok(core.GLASSWARE_ITEMS.length >= 46);

  for (const item of core.GLASSWARE_ITEMS) {
    const resolved = path.resolve(__dirname, '../assets/mission-perfect-tray-scripts', item.src);
    assert.equal(fs.existsSync(resolved), true, `Missing asset: ${resolved}`);
  }
});

test('generateLevelQueue produces exact level counts and balanced conditions', () => {
  for (const lvl of core.LEVELS) {
    const q = core.generateLevelQueue(lvl.level, () => 0.37);
    assert.equal(q.length, lvl.pieces);
    const conds = new Set(q.map((x) => x.condition));
    assert.equal(conds.size, 4);
  }
});

test('checkDrop and 5-level star progression', () => {
  const broken = core.GLASSWARE_ITEMS.find((x) => x.id === 'vf-brk-1');
  assert.equal(core.checkDrop(broken, 'broken').correct, true);
  assert.equal(core.checkDrop(broken, 'unlabelled').correct, false);
  const wrong = core.checkDrop(broken, 'labelled');
  assert.equal(wrong.correct, false);
  assert.equal(wrong.failText, 'Chipped glassware belong in broken.');

  // Dual-condition unlabelled items accept either primary condition or unlabelled
  const brokenUnlabelled = core.GLASSWARE_ITEMS.find((x) => x.id === 'vf-brk-2');
  assert.equal(core.checkDrop(brokenUnlabelled, 'broken').correct, true);
  assert.equal(core.checkDrop(brokenUnlabelled, 'unlabelled').correct, true);
  assert.equal(core.checkDrop(brokenUnlabelled, 'labelled').correct, false);
  assert.equal(core.checkDrop(brokenUnlabelled, 'labelled').failText, 'Chipped glassware belong in broken.');

  const contUnlabelled = core.GLASSWARE_ITEMS.find((x) => x.id === 'b-con-1');
  assert.equal(core.checkDrop(contUnlabelled, 'contaminated').correct, true);
  assert.equal(core.checkDrop(contUnlabelled, 'unlabelled').correct, true);
  assert.equal(core.checkDrop(contUnlabelled, 'labelled').correct, false);
  assert.equal(core.checkDrop(contUnlabelled, 'labelled').failText, 'Contaminated glassware belong in contaminated.');

  let p = core.createInitialProgress();
  for (let l = 1; l <= 4; l++) {
    const res = core.completeLevel(p, l);
    assert.equal(res.completedAll, false);
    assert.equal(res.nextLevel, l + 1);
    p = res.progress;
  }
  const finalRes = core.completeLevel(p, 5);
  assert.equal(finalRes.completedAll, true);
  assert.equal(finalRes.progress.stars, 1);
  assert.equal(finalRes.progress.unlockedLevel, 1);
});
