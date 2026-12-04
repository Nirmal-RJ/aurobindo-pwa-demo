'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Core = require('../assets/start-up-express-scripts/start-up-express-core.js');
const ROOT = path.resolve(__dirname, '..');

test('defines all 9 official HPLC start-up procedures', () => {
  assert.equal(Core.PROCEDURES.length, 9);
  const labels = Core.PROCEDURES.map(p => p.label);
  assert.deepEqual(labels, [
    'Seal Wash',
    'Needle Wash',
    'Column Conditioning',
    'Dry Prime',
    'Wet Prime',
    'Purge Injector',
    'Equilibration',
    'Inject Samples',
    'Column Wash'
  ]);
});

test('collecting new procedures builds train to 9/9 and duplicate removes last 3 compartments', () => {
  const world = Core.createWorldState({ speedId: 'medium' });

  // Collect 5 distinct procedures
  for (let i = 0; i < 5; i++) {
    const ev = Core.applyProcedurePick(world, Core.PROCEDURES[i]);
    assert.equal(ev.type, 'new');
    assert.equal(ev.newCount, i + 1);
    assert.equal(ev.completed, false);
  }
  assert.equal(world.collected.length, 5);

  // Collect duplicate ('seal-wash') -> removes last 3 compartments (5 -> 2)
  const dup = Core.applyProcedurePick(world, Core.PROCEDURES[0]);
  assert.equal(dup.type, 'duplicate');
  assert.equal(dup.prevCount, 5);
  assert.equal(dup.newCount, 2);
  assert.equal(dup.removedIds.length, 3);
  assert.deepEqual(world.collected, ['seal-wash', 'needle-wash']);

  // Duplicate when < 3 collected clamps cleanly to 0
  const dup2 = Core.applyProcedurePick(world, Core.PROCEDURES[1]);
  assert.equal(dup2.type, 'duplicate');
  assert.equal(dup2.newCount, 0);
  assert.equal(world.collected.length, 0);

  // Collect all 9 -> completed!
  for (let i = 0; i < 9; i++) {
    const ev = Core.applyProcedurePick(world, Core.PROCEDURES[i]);
    assert.equal(ev.type, 'new');
    assert.equal(ev.completed, i === 8);
  }
  assert.equal(world.completed, true);
});

test('staying in the middle (0) skips both Left and Right compartments and flags 15 consecutive skips', () => {
  const world = Core.createWorldState({ speedId: 'fast' });
  const skipEvents = [];
  for (let step = 0; step < 1200; step++) {
    const res = Core.stepWorld(world, 0.05);
    if (res.pickEvent && res.pickEvent.type === 'skip') {
      skipEvents.push(res.pickEvent);
      if (skipEvents.length === 15) break;
    }
  }
  assert.equal(skipEvents.length, 15, 'should record 15 consecutive straight skips');
  assert.equal(skipEvents[13].skipWarning, false);
  assert.equal(skipEvents[14].consecutiveSkips, 15);
  assert.equal(skipEvents[14].skipWarning, true, '15th consecutive straight skip should set skipWarning');
  assert.equal(world.collected.length, 0);

  // Any procedure pickup resets consecutiveSkips to 0
  Core.applyProcedurePick(world, Core.PROCEDURES[0]);
  assert.equal(world.consecutiveSkips, 0);
});

test('pickJunctionPair always yields two distinct procedures and honors forceIncludeNew', () => {
  const collected = Core.PROCEDURES.slice(0, 8).map(p => p.id);
  for (let i = 0; i < 25; i++) {
    const pair = Core.pickJunctionPair(collected, { forceIncludeNew: true });
    assert.notEqual(pair.leftProc.id, pair.rightProc.id);
    const hasMissing = pair.leftProc.id === 'column-wash' || pair.rightProc.id === 'column-wash';
    assert.equal(hasMissing, true, 'forceIncludeNew must guarantee the missing procedure appears');
  }
});

test('daily star cap (10/day) and Page 6-1..6-5 routing work accurately', () => {
  // 6-1: Slow practice awards 0 stars
  const slow = Core.evaluateCompletion('slow', 3);
  assert.equal(slow.page, '6-1');
  assert.equal(slow.starsAdded, 0);
  assert.equal(slow.newTotal, 3);

  // 6-2: Medium awards 1 star
  const med = Core.evaluateCompletion('medium', 0);
  assert.equal(med.page, '6-2');
  assert.equal(med.starsAdded, 1);
  assert.equal(med.newTotal, 1);

  // 6-3: Fast awards 2 stars
  const fast = Core.evaluateCompletion('fast', 1);
  assert.equal(fast.page, '6-3');
  assert.equal(fast.starsAdded, 2);
  assert.equal(fast.newTotal, 3);

  // 6-4: Fast at 9/10 adds only 1 star to reach 10/10 daily limit
  const capHit = Core.evaluateCompletion('fast', 9);
  assert.equal(capHit.page, '6-4');
  assert.equal(capHit.starsAdded, 1);
  assert.equal(capHit.newTotal, 10);
  assert.equal(capHit.limitReached, true);

  // 6-5: Already at 10/10
  const maxed = Core.evaluateCompletion('fast', 10);
  assert.equal(maxed.page, '6-5');
  assert.equal(maxed.starsAdded, 0);
  assert.equal(maxed.newTotal, 10);
  assert.equal(maxed.alreadyMaxed, true);
});

test('Start-Up Express is first in RC Games gallery, has no timer, and all referenced assets exist', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const rcStart = indexHtml.indexOf('id="rc-game-gallery"');
  assert.ok(rcStart > -1);
  const snippet = indexHtml.slice(rcStart, rcStart + 420);
  assert.match(snippet, /poster-start-up-express/);
  assert.match(snippet, /assets\/start-up-express-scripts\/start-up-express\.html/);

  const gameHtml = fs.readFileSync(path.join(ROOT, 'assets/start-up-express-scripts/start-up-express.html'), 'utf8');
  assert.equal(gameHtml.includes('timer-panel.webp'), false, 'timer must NOT be included');

  const requiredAssets = [
    'game-preview-500x500.webp',
    'next-button.webp',
    'page-1/page-1-bg.webp',
    'page-2/demo-panel.webp',
    'page-2/page-2-1-bg.webp',
    'page-2/page-2-2-bg.webp',
    'page-2/page-2-3.gif',
    'page-2/page-2-4-bg.webp',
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
    'page-6/page-6-5-after-completion-of-10-stars.webp',
    'page-6/star.webp',
    'page-6/play-next-button.webp',
    'page-6/play-again-button.webp',
    'page-6/home-button.webp',
    'audio/GameBGM.mp3',
    'audio/MenuBGM.mp3',
    'audio/Trainstartbutton.mp3',
    'audio/trainCorrect.mp3',
    'audio/wronganswer.mp3',
    'audio/Starachivement.mp3'
  ];

  for (const proc of Core.PROCEDURES) {
    requiredAssets.push(proc.sprite);
  }

  for (const rel of requiredAssets) {
    const full = path.join(ROOT, 'assets/start-up-express-assets', rel);
    assert.ok(fs.existsSync(full), 'Missing asset: ' + rel);
  }
});
