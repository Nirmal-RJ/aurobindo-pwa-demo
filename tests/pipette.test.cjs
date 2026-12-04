'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Core = require('../assets/pipette-scripts/pipette-core.js');
const ROOT = path.resolve(__dirname, '..');

test('internal Level 1 (first-time run) starts with 1 kada + shield and gentler obstacle config', () => {
  const state = Core.createGameState({ isFirstTime: true, rng: () => 0 });
  assert.equal(state.kadas, 1);
  assert.equal(state.hasShield, true);
  assert.equal(state.profile.tier, 1);
  assert.ok(state.profile.baseSpeed < Core.INTERNAL_PROFILES.standard.baseSpeed);
  assert.ok(state.profile.spawnIntervalMs > Core.INTERNAL_PROFILES.standard.spawnIntervalMs);
  assert.equal(state.nextQuestionAtObstacles, 10);
});

test('internal Level 2 (returning run) starts with 1 kada and NO shield', () => {
  const state = Core.createGameState({ isFirstTime: false, rng: () => 0.99 });
  assert.equal(state.kadas, 1);
  assert.equal(state.hasShield, false);
  assert.equal(state.profile.tier, 2);
  assert.equal(state.nextQuestionAtObstacles, 10);
});

test('first-time shield absorbs 1 obstacle hit with page-4, next hit at 1 kada triggers page-9 game over', () => {
  const state = Core.createGameState({ isFirstTime: true, rng: () => 0 });
  const firstHit = Core.applyObstacleHit(state);
  assert.equal(firstHit.outcome, 'shield-saved');
  assert.equal(firstHit.popup, 'page-4');
  assert.equal(state.kadas, 1);
  assert.equal(state.hasShield, false);

  Core.finishFeedback(state);
  assert.equal(state.status, 'playing');

  const secondHit = Core.applyObstacleHit(state);
  assert.equal(secondHit.outcome, 'game-over');
  assert.equal(secondHit.popup, 'page-9');
  assert.equal(state.kadas, 0);
  assert.equal(state.status, 'game-over');
});

test('returning run without shield triggers game over immediately on hit at 1 kada', () => {
  const state = Core.createGameState({ isFirstTime: false, rng: () => 0 });
  const hit = Core.applyObstacleHit(state);
  assert.equal(hit.outcome, 'game-over');
  assert.equal(hit.popup, 'page-9');
  assert.equal(state.kadas, 0);
});

test('questions trigger every 10 obstacles and answering all 5 right wins a star', () => {
  const state = Core.createGameState({ isFirstTime: false, rng: () => 0 });
  for (let q = 0; q < 5; q++) {
    let triggered = null;
    for (let step = 0; step < 10; step++) {
      const res = Core.recordObstacleCleared(state, () => 0);
      if (res.triggerQuestion) {
        triggered = res;
        break;
      }
    }
    assert.ok(triggered && triggered.triggerQuestion, `question ${q + 1} should trigger`);
    const ans = Core.applyQuestionAnswer(state, triggered.question.answer);
    assert.equal(ans.outcome, 'correct');
    assert.equal(ans.popup, 'page-6');
    const after = Core.finishFeedback(state);
    if (q < 4) {
      assert.equal(after.nextStatus, 'playing');
    } else {
      assert.equal(after.nextStatus, 'won');
      assert.equal(after.popup, 'page-10');
      assert.equal(state.kadas, 5);
    }
  }
});

test('wrong answer deducts 1 kada (page-7) when >1 kada, or game-over (page-9) at 1 kada', () => {
  const state = Core.createGameState({ isFirstTime: false, rng: () => 0 });
  state.kadas = 2;
  state.status = 'question';
  const wrongChoice = state.questions[0].answer === 'right' ? 'wrong' : 'right';
  const r1 = Core.applyQuestionAnswer(state, wrongChoice);
  assert.equal(r1.outcome, 'wrong');
  assert.equal(r1.popup, 'page-7');
  assert.equal(state.kadas, 1);

  Core.finishFeedback(state);
  state.status = 'question';
  const wrongChoice2 = state.questions[1].answer === 'right' ? 'wrong' : 'right';
  const r2 = Core.applyQuestionAnswer(state, wrongChoice2);
  assert.equal(r2.outcome, 'game-over');
  assert.equal(r2.popup, 'page-9');
  assert.equal(state.kadas, 0);
});

test('all referenced Pipette assets exist and Pipette is listed in RC Games gallery', () => {
  const scriptsDir = path.join(ROOT, 'assets', 'pipette-scripts');
  for (const k of Core.KADA_DEFS) {
    assert.ok(fs.existsSync(path.resolve(scriptsDir, k.intact)), `missing ${k.intact}`);
    assert.ok(fs.existsSync(path.resolve(scriptsDir, k.broken)), `missing ${k.broken}`);
  }
  for (const o of Core.OBSTACLE_DEFS) {
    assert.ok(fs.existsSync(path.resolve(scriptsDir, o.src)), `missing ${o.src}`);
  }

  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const rcStart = indexHtml.indexOf('id="rc-game-gallery"');
  assert.ok(rcStart > -1, 'rc-game-gallery section missing');
  const rcSnippet = indexHtml.slice(rcStart, rcStart + 2200);
  assert.match(rcSnippet, /poster-pipette/);
  assert.match(rcSnippet, /assets\/pipette-scripts\/pipette\.html\?v=1&amp;from=rc-games/);
});

test('isArrivalWindowSafe blocks croc/shark traps and guarantees a navigable corridor', () => {
  const sharkDef = Core.OBSTACLE_DEFS.find(o => o.id === 'shark-fin');
  const boatDef = Core.OBSTACLE_DEFS.find(o => o.id === 'broken-boat');

  // Shark arriving at hand row at the same time as a broken boat must be rejected
  const existingBoat = { def: boatDef, x: 0.25, y: 0.1, vx: 0, vyScale: 1, wNorm: 0.40, cleared: false };
  const collidingShark = { def: sharkDef, x: 0.9, y: 0.05, vx: -0.2, vyScale: 1.15, wNorm: 0.48, cleared: false };
  assert.equal(Core.isArrivalWindowSafe(collidingShark, [existingBoat], 0.28), false);

  // Shark arriving well after an already-low boat is safe
  const lowBoat = { def: boatDef, x: 0.25, y: 0.68, vx: 0, vyScale: 1, wNorm: 0.40, cleared: false };
  const laterShark = { def: sharkDef, x: 0.95, y: -0.1, vx: -0.2, vyScale: 1.15, wNorm: 0.48, cleared: false };
  assert.equal(Core.isArrivalWindowSafe(laterShark, [lowBoat], 0.28), true);

  // Two normal obstacles blocking both sides at same arrival time must be rejected if corridor < 0.34
  const leftBoat = { def: boatDef, x: 0.24, y: 0.0, vx: 0, vyScale: 1, wNorm: 0.40, cleared: false };
  const midBoat = { def: boatDef, x: 0.66, y: 0.0, vx: 0, vyScale: 1, wNorm: 0.40, cleared: false };
  assert.equal(Core.isArrivalWindowSafe(midBoat, [leftBoat], 0.28), false);
});
