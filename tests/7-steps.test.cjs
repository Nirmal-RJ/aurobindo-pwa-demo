const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../assets/7-steps-scripts/7-steps-core.js');

function createSeededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('7-steps Level 1 catalog has exact 14 terms (7 SST + 7 distractors) and 28 total stones (14 per bank)', () => {
  assert.equal(Core.STONE_CATALOG.length, 14);
  assert.equal(Core.VALID_SST_PARAMS.length, 7);
  assert.equal(Core.DISTRACTOR_PARAMS.length, 7);

  const deck = Core.createStoneDeck(createSeededRng(42), 1);
  assert.equal(deck.left.length, 14);
  assert.equal(deck.right.length, 14);

  const all = [...deck.left, ...deck.right];
  assert.equal(all.length, 28);

  const counts = {};
  for (const s of all) {
    counts[s.termId] = (counts[s.termId] || 0) + 1;
  }
  for (const entry of Core.STONE_CATALOG) {
    assert.equal(counts[entry.id], entry.count, `Expected ${entry.count} copies of ${entry.label}`);
  }
});

test('alternating inward slot sequence: 0(rahim) -> 6(ram) -> 1(rahim) -> 5(ram) -> 2(rahim) -> 4(ram) -> 3(both)', () => {
  const state = Core.createGameState({ rng: createSeededRng(101) });
  const allStones = [...state.stones.left, ...state.stones.right];
  const expectedOrder = [
    { slotIndex: 0, actor: 'rahim' },
    { slotIndex: 6, actor: 'ram' },
    { slotIndex: 1, actor: 'rahim' },
    { slotIndex: 5, actor: 'ram' },
    { slotIndex: 2, actor: 'rahim' },
    { slotIndex: 4, actor: 'ram' },
    { slotIndex: 3, actor: 'both' }
  ];

  // Trying to drop onto a locked slot (e.g., slot 6 on turn 0) must be ignored
  const firstValid = allStones.find((s) => s.isSST);
  const lockedAttempt = Core.placeStone(state, firstValid.uid, 6);
  assert.equal(lockedAttempt.ok, false);
  assert.equal(lockedAttempt.reason, 'slot-locked');

  Core.VALID_SST_PARAMS.forEach((param, turnIdx) => {
    const activeTurn = Core.getActiveTurn(state);
    assert.equal(activeTurn.slotIndex, expectedOrder[turnIdx].slotIndex);
    assert.equal(activeTurn.actor, expectedOrder[turnIdx].actor);

    const firstCopy = allStones.find((s) => s.termId === param.id && s.state === 'available');
    assert.ok(firstCopy, `Should find available copy for ${param.label}`);

    const res = Core.placeStone(state, firstCopy.uid, activeTurn.slotIndex);
    assert.equal(res.ok, true);
    assert.equal(res.slotIndex, expectedOrder[turnIdx].slotIndex);
    assert.equal(res.actor, expectedOrder[turnIdx].actor);
    assert.equal(res.outcome, turnIdx === 6 ? 'won' : 'placed');

    // Remaining duplicate copies stay available (not disabled) — dragging them again counts as wrong!
    const remainingCopies = allStones.filter((s) => s.termId === param.id && s.uid !== firstCopy.uid);
    assert.ok(remainingCopies.length >= 1);
    for (const dup of remainingCopies) {
      assert.equal(dup.state, 'available');
    }
  });

  assert.equal(state.status, 'won');
  assert.equal(state.rahimSlot, 3);
  assert.equal(state.ramSlot, 3);
  assert.equal(state.placedTermIds.length, 7);
  assert.equal(state.bridgeSlots.every((slot) => slot !== null), true);
});

test('placing a duplicate copy of an already-placed SST parameter counts as wrong answer and ends the run', () => {
  const state = Core.createGameState({ rng: createSeededRng(55) });
  const allStones = [...state.stones.left, ...state.stones.right];
  const rsdCopies = allStones.filter((s) => s.termId === 'pct-rsd');
  assert.ok(rsdCopies.length >= 2);

  // Turn 0: First %RSD succeeds
  const first = Core.placeStone(state, rsdCopies[0].uid, 0);
  assert.equal(first.ok, true);
  assert.equal(first.outcome, 'placed');
  assert.equal(rsdCopies[1].state, 'available');

  // Turn 1: Dragging second %RSD copy onto Slot 6 -> wrong-lost!
  const second = Core.placeStone(state, rsdCopies[1].uid, 6);
  assert.equal(second.ok, false);
  assert.equal(second.outcome, 'wrong-lost');
  assert.equal(second.isDuplicate, true);
  assert.equal(state.status, 'lost');
  assert.equal(state.loseReason, 'wrong-stone');
});

test('placing any distractor stone immediately ends the game and records the drowning actor', () => {
  const state = Core.createGameState({ rng: createSeededRng(7) });
  const allStones = [...state.stones.left, ...state.stones.right];

  // Turn 0: Rahim places valid stone on Slot 0
  const validStone = allStones.find((s) => s.isSST);
  const turn0 = Core.placeStone(state, validStone.uid, 0);
  assert.equal(turn0.ok, true);
  assert.equal(turn0.actor, 'rahim');

  // Turn 1: Ram gets a distractor on Slot 6 -> Ram drowns & game ends!
  const distractor = allStones.find((s) => !s.isSST);
  const res = Core.placeStone(state, distractor.uid, 6);
  assert.equal(res.ok, false);
  assert.equal(res.outcome, 'wrong-lost');
  assert.equal(res.actor, 'ram');
  assert.equal(res.slotIndex, 6);
  assert.equal(state.status, 'lost');
  assert.equal(state.loseReason, 'wrong-stone');
  assert.equal(state.wrongStone.actor, 'ram');
  assert.equal(state.wrongStone.termId, distractor.termId);

  // Subsequent placements are ignored once lost
  const anotherValid = allStones.find((s) => s.isSST && s.state === 'available');
  const afterRes = Core.placeStone(state, anotherValid.uid);
  assert.equal(afterRes.outcome, 'ignored');
});

test('timer countdown ends the game with timeout when reaching zero', () => {
  const state = Core.createGameState({ timerSeconds: 10, rng: createSeededRng(9) });
  assert.equal(Core.formatTime(state.remainingSeconds), '00:10');

  const mid = Core.tickTimer(state, 4.2);
  assert.equal(mid.timedOut, false);
  assert.equal(state.status, 'playing');

  const end = Core.tickTimer(state, 6.0);
  assert.equal(end.timedOut, true);
  assert.equal(state.status, 'lost');
  assert.equal(state.loseReason, 'timeout');
  assert.equal(Core.formatTime(state.remainingSeconds), '00:00');
});

test('campaign progression: both levels use 60s timer, Level 2 requires beating Level 1 average to keep streak, 3 Level 2 wins award 1 star', () => {
  const c = Core.createCampaignState(0);
  assert.equal(c.level, 1);
  assert.equal(c.streak, 0);
  assert.equal(Core.getLevelTimerSeconds(c), 60);
  assert.equal(Core.getLevelTargetSeconds(c), 60);

  // Win 1 in 30s -> streak 1/3, stay on Level 1 hub
  const w1 = Core.recordCampaignWin(c, 30);
  assert.equal(w1.nextScreen, 'level-hub');
  assert.equal(c.streak, 1);

  // Loss resets streak to 0/3 and clears Level 1 times
  Core.recordCampaignLoss(c);
  assert.equal(c.streak, 0);
  assert.deepEqual(c.level1Times, []);

  // 3 consecutive Level 1 wins: 24s, 30s, 36s -> avg = 30s -> Level Cleared!
  assert.equal(Core.recordCampaignWin(c, 24).nextScreen, 'level-hub');
  assert.equal(Core.recordCampaignWin(c, 30).nextScreen, 'level-hub');
  const w3 = Core.recordCampaignWin(c, 36);
  assert.equal(w3.nextScreen, 'level-cleared');
  assert.equal(w3.level2TimerSeconds, 30);
  assert.equal(c.level2TimerSeconds, 30);

  // Advance to Level 2 -> countdown timer stays 60s, target to beat is 30s!
  Core.advanceToLevel2(c);
  assert.equal(c.level, 2);
  assert.equal(c.streak, 0);
  assert.equal(Core.getLevelTimerSeconds(c), 60);
  assert.equal(Core.getLevelTargetSeconds(c), 30);

  // Finishing Level 2 in 25s (<= 30s) counts toward streak
  assert.equal(Core.recordCampaignWin(c, 25).nextScreen, 'level-hub');
  assert.equal(c.streak, 1);

  // Finishing Level 2 in 42s (> 30s average) fails the streak and resets to 0/3!
  const missed = Core.recordCampaignWin(c, 42);
  assert.equal(missed.nextScreen, 'target-missed');
  assert.equal(c.streak, 0);
  assert.equal(c.level, 2);

  // 3 consecutive Level 2 wins beating 30s -> Mission Complete + 1 Star earned today!
  assert.equal(Core.recordCampaignWin(c, 22, '2026-11-26').nextScreen, 'level-hub');
  assert.equal(Core.recordCampaignWin(c, 21, '2026-11-26').nextScreen, 'level-hub');
  const finalWin = Core.recordCampaignWin(c, 19, '2026-11-26');
  assert.equal(finalWin.nextScreen, 'mission-complete');
  assert.equal(finalWin.starAwarded, true);
  assert.equal(finalWin.starsEarned, 1);
  assert.equal(c.starsEarned, 1);

  // Completing again on the SAME day does NOT award another star (max 1 star/day)
  Core.resetCampaign(c);
  Core.recordCampaignWin(c, 20, '2026-11-26');
  Core.recordCampaignWin(c, 20, '2026-11-26');
  Core.recordCampaignWin(c, 20, '2026-11-26');
  Core.advanceToLevel2(c);
  Core.recordCampaignWin(c, 18, '2026-11-26');
  Core.recordCampaignWin(c, 18, '2026-11-26');
  const sameDayRepeat = Core.recordCampaignWin(c, 18, '2026-11-26');
  assert.equal(sameDayRepeat.nextScreen, 'mission-complete');
  assert.equal(sameDayRepeat.starAwarded, false);
  assert.equal(sameDayRepeat.starsEarned, 1);

  // Completing on the NEXT day awards a new star!
  Core.resetCampaign(c);
  Core.recordCampaignWin(c, 20, '2026-11-27');
  Core.recordCampaignWin(c, 20, '2026-11-27');
  Core.recordCampaignWin(c, 20, '2026-11-27');
  Core.advanceToLevel2(c);
  Core.recordCampaignWin(c, 18, '2026-11-27');
  Core.recordCampaignWin(c, 18, '2026-11-27');
  const nextDayWin = Core.recordCampaignWin(c, 18, '2026-11-27');
  assert.equal(nextDayWin.starAwarded, true);
  assert.equal(nextDayWin.starsEarned, 2);
});

test('Level 2 deals 28 objective stones (14 per bank), shows faded SST parameters on bridge, and only accepts the exact matching objective', () => {
  assert.equal(Core.LEVEL_2_STONE_CATALOG.length, 14);
  assert.equal(Core.LEVEL_2_VALID_OBJECTIVES.length, 7);

  const state = Core.createGameState({ level: 2, rng: createSeededRng(77) });
  assert.equal(state.level, 2);
  assert.equal(state.stones.left.length, 14);
  assert.equal(state.stones.right.length, 14);
  assert.equal(state.slotTargets.length, 7);

  // Verify exact counts per Level 2 objective term
  const allStones = [...state.stones.left, ...state.stones.right];
  const counts = {};
  for (const s of allStones) counts[s.termId] = (counts[s.termId] || 0) + 1;
  for (const entry of Core.LEVEL_2_STONE_CATALOG) {
    assert.equal(counts[entry.id], entry.count, `Expected ${entry.count} copies of ${entry.label}`);
  }

  // All 7 unique SST parameters must appear in slotTargets in the exact fixed Correct Match order
  assert.deepEqual(
    state.slotTargets.map((t) => t.paramId),
    ['pct-rsd', 'resolution', 'plate-count', 'tailing-factor', 'retention-time', 'standard-agreement', 'signal-to-noise-ratio']
  );
  assert.equal(state.slotTargets[0].label, '%RSD');
  assert.equal(state.slotTargets[0].termId, 'precision');

  // Placing a DIFFERENT valid objective onto Slot 0 must fail as wrong-lost!
  const slot0Target = state.slotTargets[0];
  const wrongValidObjective = allStones.find((s) => s.isSST && s.termId !== slot0Target.termId);
  const wrongState = Core.createGameState({ level: 2, rng: createSeededRng(77) });
  const wrongRes = Core.placeStone(wrongState, wrongValidObjective.uid, 0);
  assert.equal(wrongRes.ok, false);
  assert.equal(wrongRes.outcome, 'wrong-lost');
  assert.equal(wrongRes.isWrongSlotMatch, true);
  assert.equal(wrongState.status, 'lost');

  // Placing the exact matching objective on each alternating turn wins Level 2!
  const order = [0, 6, 1, 5, 2, 4, 3];
  order.forEach((slotIdx, step) => {
    const expected = state.slotTargets[slotIdx];
    const matchStone = allStones.find((s) => s.termId === expected.termId && s.state === 'available');
    assert.ok(matchStone, `Should find objective ${expected.expectedLabel} for ${expected.label}`);
    const res = Core.placeStone(state, matchStone.uid, slotIdx);
    assert.equal(res.ok, true);
    assert.equal(res.outcome, step === 6 ? 'won' : 'placed');
  });
  assert.equal(state.status, 'won');
});
