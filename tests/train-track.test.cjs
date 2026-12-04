'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Core = require('../assets/train-track-scripts/train-track-core.js');
const ROOT = path.resolve(__dirname, '..');

test('default direction is straight (0) when user does not swipe', () => {
  const world = Core.createWorldState({ speed: 300, fixedGeometry: true });
  const active = Core.getActiveJunction(world);
  assert.ok(active, 'should have an active upcoming junction');
  assert.equal(active.selectedDir, 0);

  // Advance train past the first junction split without swiping
  for (let i = 0; i < 60; i++) {
    Core.stepWorld(world, 0.05);
  }
  assert.ok(world.junctionsPassed >= 1);
  const pose = Core.sampleTrainPathAt(world, world.trainY);
  assert.equal(pose.x, 0, 'train should stay centered at x=0 when no swipe occurred in fixed geometry');
});

test('swiping left (-1) or right (+1) curves smoothly onto chosen branch and generates next track aligned to it', () => {
  const world = Core.createWorldState({ speed: 300 });
  const sw = Core.setSwitchDirection(world, -1);
  assert.equal(sw.changed, true);
  assert.equal(sw.dir, -1);

  // Advance train through segment 0 into segment 1
  for (let i = 0; i < 60; i++) {
    Core.stepWorld(world, 0.05);
  }
  assert.equal(world.junctionsPassed >= 1, true);
  const seg0 = world.segments.find(s => s.index === 0);
  const seg1 = world.segments.find(s => s.index === 1);
  assert.equal(seg0.locked, true);
  assert.equal(seg0.lockedDir, -1);
  assert.equal(seg1.baseX, seg0.baseX + Core.getBranchOffset(seg0, -1));

  // Next active junction should default to straight (0) at the new baseX
  const nextActive = Core.getActiveJunction(world);
  assert.ok(nextActive);
  assert.equal(nextActive.selectedDir, 0);
});

test('infinite procedural generation creates segments ahead and prunes old segments behind', () => {
  const world = Core.createWorldState({ speed: 400 });
  // Simulate 37.5 seconds of continuous travel with alternating turns
  for (let step = 0; step < 750; step++) {
    if (step % 45 === 0) {
      Core.setSwitchDirection(world, (step % 90 === 0) ? 1 : -1);
    }
    Core.stepWorld(world, 0.05);
  }
  assert.ok(world.junctionsPassed >= 12, 'should pass many junctions continuously');
  assert.ok(world.segments.length <= 7, 'old segments behind train should be pruned to keep memory O(1)');
});

test('Hermite S-curve is C1 smooth (zero slope at split and merge)', () => {
  const seg = Core.createSegment(0, 0, 0);
  const dx = Core.getBranchOffset(seg, 1);
  const start = Core.sampleBranchAt(seg, 1, seg.splitY);
  const mid = Core.sampleBranchAt(seg, 1, (seg.splitY + seg.mergeY) / 2);
  const end = Core.sampleBranchAt(seg, 1, seg.mergeY);
  assert.equal(start.x, 0);
  assert.equal(start.dxDy, 0);
  assert.ok(Math.abs(mid.x - dx / 2) < 1e-6);
  assert.ok(mid.dxDy > 0);
  assert.equal(end.x, dx);
  assert.equal(end.dxDy, 0);
});

test('procedural segments vary geometry, shift across 4 biomes, and place non-repeating landmarks', () => {
  const segs = [];
  let y = 0;
  let prevLandmark = 'none';
  for (let i = 0; i < 16; i++) {
    const seg = Core.createSegment(i, 0, y, { prevLandmark });
    segs.push(seg);
    y = seg.endY;
    prevLandmark = seg.landmark;
  }

  // 1) Varied procedural geometry
  const uniqueLengths = new Set(segs.map(s => s.length));
  const uniqueLeftDx = new Set(segs.map(s => s.leftDx));
  const uniqueRightDx = new Set(segs.map(s => s.rightDx));
  assert.ok(uniqueLengths.size >= 4, 'segment lengths should vary procedurally');
  assert.ok(uniqueLeftDx.size >= 4, 'left branch offsets should vary procedurally');
  assert.ok(uniqueRightDx.size >= 4, 'right branch offsets should vary procedurally');

  // 2) All 4 biomes appear across 16 junctions (every 4 junctions)
  const biomesSeen = new Set(segs.map(s => s.biome));
  assert.equal(biomesSeen.size, Core.BIOMES.length, 'all 4 biomes should appear across 16 segments');
  assert.equal(segs[0].biome, 'meadow');
  assert.equal(segs[4].biome, 'desert');
  assert.equal(segs[8].biome, 'highlands');
  assert.equal(segs[12].biome, 'industrial');

  // 3) Landmarks appear and never repeat the exact same landmark back-to-back
  const landmarksSeen = new Set(segs.map(s => s.landmark).filter(l => l !== 'none'));
  assert.ok(landmarksSeen.size >= 2, 'multiple distinct landmarks should appear');
  for (let i = 1; i < segs.length; i++) {
    if (segs[i].landmark !== 'none') {
      assert.notEqual(segs[i].landmark, segs[i - 1].landmark, 'same landmark should not repeat back-to-back');
    }
  }
});

test('Train Track prototype is listed in RC Games gallery', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const rcStart = indexHtml.indexOf('id="rc-game-gallery"');
  assert.ok(rcStart > -1);
  const snippet = indexHtml.slice(rcStart, rcStart + 1800);
  assert.match(snippet, /poster-train-track/);
  assert.match(snippet, /assets\/train-track-scripts\/train-track\.html/);
});
