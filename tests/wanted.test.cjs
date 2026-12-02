const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let core;
test('load wanted-core and verify all glassware and UI assets exist', async () => {
  core = await import('../assets/wanted-scripts/wanted-core.js');
  assert.equal(core.GLASSWARE_CATALOG.length, 3);

  for (const item of core.GLASSWARE_CATALOG) {
    const resolved = path.resolve(__dirname, '../assets/wanted-scripts', item.src);
    assert.equal(fs.existsSync(resolved), true, `Missing glassware asset: ${resolved}`);
  }

  const uiFiles = [
    '../wanted-assets/page-1/page-1-bg.webp',
    '../wanted-assets/page-2/demo-2-1.gif',
    '../wanted-assets/page-2/demo-2-2.gif',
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
  for (const rel of uiFiles) {
    const resolved = path.resolve(__dirname, '../assets/wanted-scripts', rel);
    assert.equal(fs.existsSync(resolved), true, `Missing UI asset: ${resolved}`);
  }
});

test('checkBinDrop validates matching Juice Name 1 and rejects Juice Name 2 decoys & defective items', () => {
  assert.equal(core.ROUND_DURATION_SECONDS, 180);
  assert.equal(core.BIN_TARGET_COUNT, 4);
  assert.equal(core.CRATES_PER_ROUND, 5);
  assert.equal(core.JUICE_PAIRS.length, 15);

  const bins = core.createInitialBins();
  assert.equal(bins.length, 3);
  const firstBin = bins[0];
  assert.equal(firstBin.target, 4);

  assert.equal(
    core.checkBinDrop({ type: 'beaker', condition: 'good', juiceName: firstBin.juiceName, isDecoyName: false }, firstBin).correct,
    true
  );
  assert.equal(
    core.checkBinDrop({ type: 'beaker', condition: 'good', juiceName: firstBin.decoyName, isDecoyName: true }, firstBin).correct,
    false
  );
  assert.equal(
    core.checkBinDrop({ type: 'flask', condition: 'good', juiceName: bins[1].juiceName, isDecoyName: false }, firstBin).correct,
    false
  );
  assert.equal(
    core.checkBinDrop({ type: 'flask', condition: 'uncapped', juiceName: firstBin.juiceName }, firstBin).correct,
    false
  );
  assert.equal(
    core.checkBinDrop({ type: 'beaker', condition: 'unlabelled', juiceName: '' }, firstBin).correct,
    false
  );
});

test('formatTimer, 5-crate queue (5x4=20), and areAllBinsComplete work cleanly', () => {
  assert.equal(core.formatTimer(180), '03:00');
  assert.equal(core.formatTimer(5), '00:05');
  assert.equal(core.formatTimer(0), '00:00');
  assert.equal(core.TOTAL_ROUND_TARGET, 20);

  const { bins, pendingPairs } = core.createRoundBins();
  assert.equal(bins.length, 3);
  assert.equal(pendingPairs.length, 2);
  assert.equal(core.areAllBinsComplete(bins, pendingPairs), false);

  // Even if first 3 visible bins are full, round is NOT complete while 2 crates remain in queue
  bins.forEach((b) => {
    b.count = b.target;
  });
  assert.equal(core.areAllBinsComplete(bins, pendingPairs), false);

  // Once queue is empty and all visible bins are full/retired, round completes!
  pendingPairs.length = 0;
  assert.equal(core.areAllBinsComplete(bins, pendingPairs), true);

  // Advanced & Pro deal 6 crates (3 visible + 3 pending)
  const adv = core.createRoundBins(Math.random, core.LEVELS.advanced.cratesPerRound);
  assert.equal(adv.bins.length, 3);
  assert.equal(adv.pendingPairs.length, 3);
});

test('cumulative Basic/Advanced unlocks persist while Pro daily stars cap at 10 and reset next day', () => {
  const prog = core.createProgressState(null, '2026-12-01');
  assert.equal(prog.advancedUnlocked, false);
  assert.equal(prog.proUnlocked, false);

  assert.equal(core.recordLevelWin(prog, 'basic', '2026-12-01').outcomeScreen, 'basic-star');
  assert.equal(core.recordLevelWin(prog, 'basic', '2026-12-01').outcomeScreen, 'basic-star');
  const unlockAdv = core.recordLevelWin(prog, 'basic', '2026-12-01');
  assert.equal(unlockAdv.outcomeScreen, 'basic-unlocked');
  assert.equal(prog.advancedUnlocked, true);

  assert.equal(core.recordLevelWin(prog, 'advanced', '2026-12-01').outcomeScreen, 'advanced-star');
  assert.equal(core.recordLevelWin(prog, 'advanced', '2026-12-01').outcomeScreen, 'advanced-star');
  const unlockPro = core.recordLevelWin(prog, 'advanced', '2026-12-01');
  assert.equal(unlockPro.outcomeScreen, 'advanced-unlocked');
  assert.equal(prog.proUnlocked, true);

  for (let i = 1; i <= 9; i++) {
    const r = core.recordLevelWin(prog, 'pro', '2026-12-01');
    assert.equal(r.outcomeScreen, 'pro-perfect');
    assert.equal(r.proDailyStars, i);
  }
  const capRes = core.recordLevelWin(prog, 'pro', '2026-12-01');
  assert.equal(capRes.outcomeScreen, 'pro-daily-cap');
  assert.equal(capRes.proDailyStars, 10);

  // Next day: unlocks persist permanently, Pro daily stars reset to 0
  const nextDay = core.createProgressState(prog, '2026-12-02');
  assert.equal(nextDay.advancedUnlocked, true);
  assert.equal(nextDay.proUnlocked, true);
  assert.equal(nextDay.proDailyStars, 0);
});
