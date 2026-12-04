(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StartUpExpressCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PROCEDURES = [
    { id: 'seal-wash', label: 'Seal Wash', lines: ['Seal', 'Wash'], sprite: 'page-4/compartment-1-seal-wash.webp' },
    { id: 'needle-wash', label: 'Needle Wash', lines: ['Needle', 'Wash'], sprite: 'page-4/compartment-2-needle-wash.webp' },
    { id: 'column-conditioning', label: 'Column Conditioning', lines: ['Column', 'Conditioning'], sprite: 'page-4/compartment-3-column-conditioning.webp' },
    { id: 'dry-prime', label: 'Dry Prime', lines: ['Dry', 'Prime'], sprite: 'page-4/compartment-4-dry-prime.webp' },
    { id: 'wet-prime', label: 'Wet Prime', lines: ['Wet', 'Prime'], sprite: 'page-4/compartment-5-wet-prime.webp' },
    { id: 'purge-injector', label: 'Purge Injector', lines: ['Purge', 'Injector'], sprite: 'page-4/compartment-6-purge-injector.webp' },
    { id: 'equilibration', label: 'Equilibration', lines: ['Equilibration'], sprite: 'page-4/compartment-7-equilibration.webp' },
    { id: 'inject-samples', label: 'Inject Samples', lines: ['Inject', 'Samples'], sprite: 'page-4/compartment-8-inject-samples.webp' },
    { id: 'column-wash', label: 'Column Wash', lines: ['Column', 'Wash'], sprite: 'page-4/compartment-9-column-wash.webp' }
  ];

  var TOTAL_PROCEDURES = PROCEDURES.length; // 9
  var DAILY_STAR_CAP = 10;
  var DUPLICATE_PENALTY = 3;
  var CONSECUTIVE_SKIP_THRESHOLD = 15;

  var SPEED_MODES = {
    slow: {
      id: 'slow',
      label: 'SLOW',
      completeTitle: 'SLOW PRACTICE',
      speed: 135,
      stars: 0,
      nextMode: 'medium'
    },
    medium: {
      id: 'medium',
      label: 'MEDIUM',
      completeTitle: 'MEDIUM SPEED',
      speed: 205,
      stars: 1,
      nextMode: 'fast'
    },
    fast: {
      id: 'fast',
      label: 'FAST',
      completeTitle: 'FAST SPEED',
      speed: 285,
      stars: 2,
      nextMode: null
    }
  };

  // Track geometry constants — panoramic 3-way branch flare pushing unchosen tracks completely off-screen
  var SEG_LEN = 900;
  var SPLIT_START_FRAC = 0.45;
  var SPLIT_END_FRAC = 0.78;
  var COLLECT_CURVE_T = 0.44; // keeps Left/Right pickups framed inside viewport while branches flare off-screen
  var BRANCH_DX = 360;

  function hermiteS(t) {
    var c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  function hermiteSDeriv(t) {
    var c = Math.max(0, Math.min(1, t));
    return 6 * c * (1 - c);
  }

  function getSpeedMode(speedId) {
    return SPEED_MODES[speedId] || SPEED_MODES.slow;
  }

  function getProcedureById(id) {
    for (var i = 0; i < PROCEDURES.length; i++) {
      if (PROCEDURES[i].id === id) return PROCEDURES[i];
    }
    return null;
  }

  // Evaluate end-of-run star award and target Page 6 screen (6-1 through 6-5)
  function evaluateCompletion(speedId, starsEarnedToday) {
    var mode = getSpeedMode(speedId);
    var before = Math.max(0, Math.min(DAILY_STAR_CAP, Math.floor(Number(starsEarnedToday) || 0)));

    if (mode.id === 'slow') {
      return {
        page: '6-1',
        speedId: mode.id,
        starsAdded: 0,
        newTotal: before,
        limitReached: before >= DAILY_STAR_CAP,
        alreadyMaxed: before >= DAILY_STAR_CAP
      };
    }

    if (before >= DAILY_STAR_CAP) {
      return {
        page: '6-5',
        speedId: mode.id,
        starsAdded: 0,
        newTotal: DAILY_STAR_CAP,
        limitReached: true,
        alreadyMaxed: true
      };
    }

    var remaining = DAILY_STAR_CAP - before;
    var starsAdded = Math.min(mode.stars, remaining);
    var newTotal = before + starsAdded;

    if (newTotal >= DAILY_STAR_CAP) {
      return {
        page: '6-4',
        speedId: mode.id,
        starsAdded: starsAdded,
        newTotal: DAILY_STAR_CAP,
        limitReached: true,
        alreadyMaxed: false
      };
    }

    return {
      page: mode.id === 'fast' ? '6-3' : '6-2',
      speedId: mode.id,
      starsAdded: starsAdded,
      newTotal: newTotal,
      limitReached: false,
      alreadyMaxed: false
    };
  }

  function pickRandom(list, rng) {
    return list[Math.floor(rng() * list.length)];
  }

  // Pick a distinct Left & Right procedure pair for a junction based on currently collected procedures
  function pickJunctionPair(collectedIds, opts) {
    var options = opts || {};
    var rng = typeof options.rng === 'function' ? options.rng : Math.random;
    var forceIncludeNew = Boolean(options.forceIncludeNew);

    var collectedSet = {};
    for (var i = 0; i < collectedIds.length; i++) {
      collectedSet[collectedIds[i]] = true;
    }

    var uncollected = [];
    var collected = [];
    for (var j = 0; j < PROCEDURES.length; j++) {
      if (collectedSet[PROCEDURES[j].id]) {
        collected.push(PROCEDURES[j]);
      } else {
        uncollected.push(PROCEDURES[j]);
      }
    }

    var leftProc = null;
    var rightProc = null;
    var isDoubleDup = false;

    if (uncollected.length === 0) {
      // Edge case (already 9/9)
      leftProc = PROCEDURES[0];
      rightProc = PROCEDURES[1];
      return { leftProc: leftProc, rightProc: rightProc, isDoubleDup: true };
    }

    if (collected.length === 0) {
      // Opening junction: 2 distinct uncollected procedures
      leftProc = pickRandom(uncollected, rng);
      var rest0 = uncollected.filter(function (p) { return p.id !== leftProc.id; });
      rightProc = pickRandom(rest0, rng);
      return { leftProc: leftProc, rightProc: rightProc, isDoubleDup: false };
    }

    var roll = rng();

    if (uncollected.length === 1) {
      // Only 1 missing procedure left: 72% chance to offer it (100% if previous was double-dup)
      if (forceIncludeNew || roll < 0.72 || collected.length < 2) {
        var missing = uncollected[0];
        var dup = pickRandom(collected, rng);
        if (rng() < 0.5) {
          leftProc = missing;
          rightProc = dup;
        } else {
          leftProc = dup;
          rightProc = missing;
        }
      } else {
        leftProc = pickRandom(collected, rng);
        var restDup1 = collected.filter(function (p) { return p.id !== leftProc.id; });
        rightProc = pickRandom(restDup1, rng);
        isDoubleDup = true;
      }
      return { leftProc: leftProc, rightProc: rightProc, isDoubleDup: isDoubleDup };
    }

    // General case: 2+ uncollected and 1+ collected
    if (!forceIncludeNew && collected.length >= 2 && roll < 0.22) {
      // Both branches are already collected -> staying in the middle skips both!
      leftProc = pickRandom(collected, rng);
      var restDup = collected.filter(function (p) { return p.id !== leftProc.id; });
      rightProc = pickRandom(restDup, rng);
      isDoubleDup = true;
    } else if (roll < 0.78) {
      // 1 new + 1 already collected (memory test!)
      var fresh = pickRandom(uncollected, rng);
      var seen = pickRandom(collected, rng);
      if (rng() < 0.5) {
        leftProc = fresh;
        rightProc = seen;
      } else {
        leftProc = seen;
        rightProc = fresh;
      }
    } else {
      // 2 distinct new procedures
      leftProc = pickRandom(uncollected, rng);
      var restFresh = uncollected.filter(function (p) { return p.id !== leftProc.id; });
      rightProc = pickRandom(restFresh, rng);
    }

    return { leftProc: leftProc, rightProc: rightProc, isDoubleDup: isDoubleDup };
  }

  function createSegment(index, startY, baseX, opts) {
    var options = opts || {};
    var rng = typeof options.rng === 'function' ? options.rng : Math.random;
    var isApproach = index < 0 || options.fixedGeometry === true;

    var length = isApproach ? SEG_LEN : Math.round(840 + rng() * 200);
    var splitFrac = isApproach ? SPLIT_START_FRAC : (0.42 + rng() * 0.08);
    var mergeFrac = isApproach ? SPLIT_END_FRAC : (0.75 + rng() * 0.07);

    // Wide asymmetric branch curves + subtle natural S-deviation on center line
    var leftDx = isApproach ? BRANCH_DX : Math.round(335 + rng() * 70);
    var rightDx = isApproach ? BRANCH_DX : Math.round(335 + rng() * 70);
    var straightDx = isApproach ? 0 : Math.round((rng() - 0.5) * 92); // -46..+46 natural drift

    var splitY = startY + length * splitFrac;
    var mergeY = startY + length * mergeFrac;
    var endY = startY + length;
    var collectY = splitY + (mergeY - splitY) * COLLECT_CURVE_T;

    // Subtle scenic tunnel on alternating segments cycling Center -> Left -> Right
    var tunnelDir = (!isApproach && index >= 1 && (index % 2 === 1))
      ? ((index % 3) - 1)
      : null;

    return {
      index: index,
      startY: startY,
      splitY: splitY,
      collectY: collectY,
      mergeY: mergeY,
      endY: endY,
      length: length,
      baseX: baseX,
      leftDx: leftDx,
      rightDx: rightDx,
      straightDx: straightDx,
      tunnelDir: tunnelDir,
      selectedDir: 0,      // -1 = left, 0 = straight (skip), +1 = right
      locked: false,
      lockedDir: 0,
      leftProc: options.leftProc || null,
      rightProc: options.rightProc || null,
      isDoubleDup: Boolean(options.isDoubleDup),
      resolved: false,     // true once train passes collectY
      pickedSide: 0,       // -1, 0, or +1
      leftCollectedVisual: false,
      rightCollectedVisual: false
    };
  }

  function getBranchOffset(seg, dir) {
    if (dir < 0) return -(seg.leftDx || BRANCH_DX);
    if (dir > 0) return (seg.rightDx || BRANCH_DX);
    return seg.straightDx || 0;
  }

  function sampleBranchAt(seg, dir, worldY) {
    var offset = getBranchOffset(seg, dir);
    if (worldY <= seg.splitY || offset === 0) {
      return { x: seg.baseX, dxDy: 0 };
    }
    if (worldY >= seg.mergeY) {
      return { x: seg.baseX + offset, dxDy: 0 };
    }
    var span = seg.mergeY - seg.splitY;
    var t = (worldY - seg.splitY) / span;
    var s = hermiteS(t);
    var dsDt = hermiteSDeriv(t);
    return {
      x: seg.baseX + offset * s,
      dxDy: (offset * dsDt) / span
    };
  }

  function createWorldState(options) {
    var opts = options || {};
    var mode = getSpeedMode(opts.speedId || 'slow');
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;

    var segNeg = createSegment(-1, -SEG_LEN, 0);
    segNeg.locked = true;
    segNeg.lockedDir = 0;
    segNeg.resolved = true;

    var pair0 = pickJunctionPair([], { rng: rng, forceIncludeNew: true });
    var seg0 = createSegment(0, 0, 0, {
      rng: rng,
      leftProc: pair0.leftProc,
      rightProc: pair0.rightProc,
      isDoubleDup: pair0.isDoubleDup
    });

    var state = {
      speedId: mode.id,
      speed: typeof opts.speed === 'number' ? opts.speed : mode.speed,
      rng: rng,
      trainY: -260, // generous straight settling runway before the first 3-way split
      collected: [], // ordered list of collected procedure IDs (max 9)
      junctionsPassed: 0,
      consecutiveSkips: 0,
      completed: false,
      lastWasDoubleDup: pair0.isDoubleDup,
      segments: [segNeg, seg0]
    };

    ensureAheadSegments(state);
    return state;
  }

  function findSegmentAt(world, worldY) {
    var segs = world.segments;
    for (var i = 0; i < segs.length; i++) {
      if (worldY >= segs[i].startY && worldY < segs[i].endY) {
        return segs[i];
      }
    }
    return segs[segs.length - 1] || null;
  }

  function getActiveJunction(world) {
    var segs = world.segments;
    for (var i = 0; i < segs.length; i++) {
      if (!segs[i].locked && world.trainY < segs[i].splitY) {
        return segs[i];
      }
    }
    return null;
  }

  function ensureAheadSegments(world) {
    while (world.segments.length > 0) {
      var last = world.segments[world.segments.length - 1];
      if (last.endY >= world.trainY + SEG_LEN * 2.2) break;
      var dir = last.locked ? last.lockedDir : last.selectedDir;
      var nextBaseX = last.baseX + getBranchOffset(last, dir);
      var nextSeg = createSegment(last.index + 1, last.endY, nextBaseX, { rng: world.rng });
      world.segments.push(nextSeg);
    }

    // Populate procedure pairs for any upcoming segment within 1.5 segments ahead that doesn't have one yet
    for (var i = 0; i < world.segments.length; i++) {
      var seg = world.segments[i];
      if (seg.index >= 0 && !seg.leftProc && seg.startY <= world.trainY + SEG_LEN * 1.45) {
        var pair = pickJunctionPair(world.collected, {
          rng: world.rng,
          forceIncludeNew: world.lastWasDoubleDup
        });
        seg.leftProc = pair.leftProc;
        seg.rightProc = pair.rightProc;
        seg.isDoubleDup = pair.isDoubleDup;
        world.lastWasDoubleDup = pair.isDoubleDup;
      }
    }
  }

  function syncPreviewSegments(world, changedSeg) {
    var segs = world.segments;
    var idx = segs.indexOf(changedSeg);
    if (idx === -1) return;
    for (var i = idx + 1; i < segs.length; i++) {
      var prev = segs[i - 1];
      var prevDir = prev.locked ? prev.lockedDir : prev.selectedDir;
      segs[i].baseX = prev.baseX + getBranchOffset(prev, prevDir);
    }
  }

  function setSwitchDirection(world, dir) {
    var clamped = dir < 0 ? -1 : (dir > 0 ? 1 : 0);
    var active = getActiveJunction(world);
    if (!active) return { changed: false, dir: clamped };
    var prev = active.selectedDir;
    active.selectedDir = clamped;
    syncPreviewSegments(world, active);
    return { changed: prev !== clamped, dir: clamped, segmentIndex: active.index };
  }

  function sampleTrainPathAt(world, worldY) {
    var seg = findSegmentAt(world, worldY);
    if (!seg) return { x: 0, y: worldY, angle: 0 };
    var dir = seg.locked ? seg.lockedDir : seg.selectedDir;
    var sample = sampleBranchAt(seg, dir, worldY);
    return {
      x: sample.x,
      y: worldY,
      angle: Math.atan2(sample.dxDy, 1)
    };
  }

  function applyProcedurePick(world, proc) {
    world.consecutiveSkips = 0;
    var prevCount = world.collected.length;
    var alreadyIdx = world.collected.indexOf(proc.id);

    if (alreadyIdx === -1) {
      world.collected.push(proc.id);
      var newCount = world.collected.length;
      if (newCount >= TOTAL_PROCEDURES) {
        world.completed = true;
      }
      return {
        type: 'new',
        proc: proc,
        prevCount: prevCount,
        newCount: newCount,
        completed: world.completed
      };
    }

    // Duplicate! Remove last 3 compartments (clamped at 0)
    var removeStart = Math.max(0, world.collected.length - DUPLICATE_PENALTY);
    var removedIds = world.collected.splice(removeStart);
    return {
      type: 'duplicate',
      proc: proc,
      prevCount: prevCount,
      newCount: world.collected.length,
      removedIds: removedIds,
      completed: false
    };
  }

  function stepWorld(world, dtSec) {
    var dt = Math.max(0, Math.min(0.1, Number(dtSec) || 0));
    if (world.completed) {
      return { trainY: world.trainY, newlyLocked: null, pickEvent: null };
    }

    var prevY = world.trainY;
    world.trainY += world.speed * dt;

    var newlyLocked = null;
    var pickEvent = null;

    for (var i = 0; i < world.segments.length; i++) {
      var seg = world.segments[i];

      // 1) Lock switch direction as locomotive crosses splitY
      if (!seg.locked && prevY < seg.splitY && world.trainY >= seg.splitY) {
        seg.locked = true;
        seg.lockedDir = seg.selectedDir;
        world.junctionsPassed += 1;
        syncPreviewSegments(world, seg);
        newlyLocked = seg;
      }

      // 2) Resolve compartment collection as locomotive crosses collectY
      if (!seg.resolved && seg.index >= 0 && prevY < seg.collectY && world.trainY >= seg.collectY) {
        seg.resolved = true;
        var chosenDir = seg.locked ? seg.lockedDir : seg.selectedDir;
        seg.pickedSide = chosenDir;

        if (chosenDir < 0 && seg.leftProc) {
          seg.leftCollectedVisual = true;
          pickEvent = applyProcedurePick(world, seg.leftProc);
        } else if (chosenDir > 0 && seg.rightProc) {
          seg.rightCollectedVisual = true;
          pickEvent = applyProcedurePick(world, seg.rightProc);
        } else {
          world.consecutiveSkips = (world.consecutiveSkips || 0) + 1;
          var skipWarning = world.consecutiveSkips >= CONSECUTIVE_SKIP_THRESHOLD &&
            (world.consecutiveSkips % CONSECUTIVE_SKIP_THRESHOLD === 0);
          pickEvent = {
            type: 'skip',
            prevCount: world.collected.length,
            newCount: world.collected.length,
            consecutiveSkips: world.consecutiveSkips,
            skipWarning: skipWarning
          };
        }
      }
    }

    // Prune segments well behind the tail of a 9-car train
    while (world.segments.length > 3 && world.segments[0].endY < world.trainY - SEG_LEN * 1.45) {
      world.segments.shift();
    }

    ensureAheadSegments(world);

    return {
      trainY: world.trainY,
      newlyLocked: newlyLocked,
      pickEvent: pickEvent
    };
  }

  return {
    PROCEDURES: PROCEDURES,
    TOTAL_PROCEDURES: TOTAL_PROCEDURES,
    DAILY_STAR_CAP: DAILY_STAR_CAP,
    DUPLICATE_PENALTY: DUPLICATE_PENALTY,
    CONSECUTIVE_SKIP_THRESHOLD: CONSECUTIVE_SKIP_THRESHOLD,
    SPEED_MODES: SPEED_MODES,
    SEG_LEN: SEG_LEN,
    SPLIT_START_FRAC: SPLIT_START_FRAC,
    SPLIT_END_FRAC: SPLIT_END_FRAC,
    COLLECT_CURVE_T: COLLECT_CURVE_T,
    BRANCH_DX: BRANCH_DX,
    getSpeedMode: getSpeedMode,
    getProcedureById: getProcedureById,
    evaluateCompletion: evaluateCompletion,
    pickJunctionPair: pickJunctionPair,
    createSegment: createSegment,
    getBranchOffset: getBranchOffset,
    sampleBranchAt: sampleBranchAt,
    createWorldState: createWorldState,
    findSegmentAt: findSegmentAt,
    getActiveJunction: getActiveJunction,
    setSwitchDirection: setSwitchDirection,
    sampleTrainPathAt: sampleTrainPathAt,
    applyProcedurePick: applyProcedurePick,
    stepWorld: stepWorld
  };
});
