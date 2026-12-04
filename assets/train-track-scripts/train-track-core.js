(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TrainTrackCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // World-space constants (train travels in +Y direction; screen maps +Y upward)
  var SEG_LEN = 900;           // nominal vertical world distance per segment (generous straight breathing room)
  var SPLIT_START_FRAC = 0.46; // default straight lead-in before 3-way split
  var SPLIT_END_FRAC = 0.86;   // default S-curve end
  var BRANCH_DX = 215;         // nominal horizontal offset of Left (-1) and Right (+1) branches
  var DEFAULT_SPEED = 240;     // world units per second (1.0x)
  var MIN_SPEED = 120;         // allows down to 0.5x
  var MAX_SPEED = 780;         // allows up to 3.25x

  var BIOMES = ['meadow', 'desert', 'highlands', 'industrial'];
  var LANDMARKS = ['river-bridge', 'level-crossing', 'station', 'tunnel', 'none'];

  // Deterministic pseudo-random in [0, 1) from integer seed
  function seededRand(seed) {
    var n = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  // Smooth C1 cubic Hermite S-curve: f(0)=0, f(1)=1, f'(0)=0, f'(1)=0
  function hermiteS(t) {
    var c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  // Derivative df/dt of hermiteS: 6*t*(1 - t)
  function hermiteSDeriv(t) {
    var c = Math.max(0, Math.min(1, t));
    return 6 * c * (1 - c);
  }

  function biomeForIndex(index) {
    if (index <= 0) return BIOMES[0];
    // Shift biome every 4 junctions for a clear cross-country journey
    var band = Math.floor(index / 4) % BIOMES.length;
    return BIOMES[band];
  }

  function landmarkForIndex(index, prevLandmark) {
    if (index < 0) return { type: 'none' };
    if (index === 0) return { type: 'level-crossing', yFrac: 0.22 };

    var r = seededRand(index * 19 + 7);
    var pool = LANDMARKS.filter(function (l) { return l !== prevLandmark; });
    var chosen = pool[Math.floor(r * pool.length)];

    if (chosen === 'river-bridge') {
      return {
        type: 'river-bridge',
        yStartFrac: 0.56,
        yEndFrac: 0.74
      };
    }
    if (chosen === 'level-crossing') {
      return {
        type: 'level-crossing',
        yFrac: 0.18 + seededRand(index * 31) * 0.14
      };
    }
    if (chosen === 'station') {
      // Place station alongside one of the 3 branches (-1, 0, or +1)
      var branchRoll = Math.floor(seededRand(index * 41) * 3) - 1;
      var side = seededRand(index * 47) < 0.5 ? -1 : 1;
      return {
        type: 'station',
        branchDir: branchRoll,
        side: side,
        yStartFrac: 0.82,
        yEndFrac: 0.98
      };
    }
    if (chosen === 'tunnel') {
      // Scenic mountain tunnel on one of the 3 branches (placed on straight post-merge stretch)
      var tBranch = Math.floor(seededRand(index * 53) * 3) - 1;
      return {
        type: 'tunnel',
        branchDir: tBranch,
        yStartFrac: 0.83,
        yEndFrac: 0.99
      };
    }
    return { type: 'none' };
  }

  function createSegment(index, startY, baseX, opts) {
    var options = opts || {};
    var isDeterministic = options.fixedGeometry === true || index < 0;

    var length = isDeterministic
      ? SEG_LEN
      : Math.round(820 + seededRand(index * 13 + 3) * 260); // 820..1080 with generous straight cruising

    var landmark = landmarkForIndex(index, options.prevLandmark || null);

    var splitFrac = isDeterministic
      ? SPLIT_START_FRAC
      : (0.42 + seededRand(index * 17 + 5) * 0.10); // 0.42..0.52 straight lead-in before branching

    var mergeFrac = isDeterministic
      ? SPLIT_END_FRAC
      : (landmark.type === 'tunnel'
        ? 0.82
        : (0.84 + seededRand(index * 23 + 9) * 0.06)); // 0.84..0.90

    // Asymmetric branch widths so junctions feel hand-laid and varied
    var leftDx = isDeterministic
      ? BRANCH_DX
      : Math.round(178 + seededRand(index * 29 + 1) * 66); // 178..244
    var rightDx = isDeterministic
      ? BRANCH_DX
      : Math.round(178 + seededRand(index * 37 + 2) * 66); // 178..244

    // Subtle scenic S-bend on the straight branch (0 on deterministic/approach segments)
    var straightDx = isDeterministic
      ? 0
      : Math.round((seededRand(index * 43 + 11) - 0.5) * 76); // -38..+38

    var splitY = startY + length * splitFrac;
    var mergeY = startY + length * mergeFrac;
    var endY = startY + length;

    return {
      index: index,
      startY: startY,
      splitY: splitY,
      mergeY: mergeY,
      endY: endY,
      length: length,
      baseX: baseX,
      leftDx: leftDx,
      rightDx: rightDx,
      straightDx: straightDx,
      biome: biomeForIndex(index),
      landmark: landmark,
      selectedDir: 0, // -1 = left, 0 = straight (default), +1 = right
      locked: false,  // becomes true once locomotive passes splitY
      lockedDir: 0
    };
  }

  function getBranchOffset(seg, dir) {
    if (dir < 0) return -(seg.leftDx || BRANCH_DX);
    if (dir > 0) return (seg.rightDx || BRANCH_DX);
    return seg.straightDx || 0;
  }

  // Evaluate (x, dxDy) along a specific branch (-1, 0, +1) of a segment at worldY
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
    var speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, Number(opts.speed) || DEFAULT_SPEED));
    var fixedGeom = Boolean(opts.fixedGeometry);

    var segMinus1 = createSegment(-1, -SEG_LEN, 0, { fixedGeometry: true });
    segMinus1.locked = true;
    segMinus1.lockedDir = 0;

    var seg0 = createSegment(0, 0, 0, { fixedGeometry: fixedGeom, prevLandmark: null });
    var seg1BaseX = seg0.baseX + getBranchOffset(seg0, 0);
    var seg1 = createSegment(1, seg0.endY, seg1BaseX, {
      fixedGeometry: fixedGeom,
      prevLandmark: seg0.landmark.type
    });

    return {
      trainY: -120,
      speed: speed,
      junctionsPassed: 0,
      fixedGeometry: fixedGeom,
      segments: [segMinus1, seg0, seg1],
      lastChosenDir: 0
    };
  }

  function findSegmentAt(state, worldY) {
    var segs = state.segments;
    for (var i = 0; i < segs.length; i++) {
      if (worldY >= segs[i].startY && worldY < segs[i].endY) {
        return segs[i];
      }
    }
    return segs[segs.length - 1];
  }

  // Returns the next unlocked junction ahead of the train (the one user swipes control)
  function getActiveJunction(state) {
    var segs = state.segments;
    for (var i = 0; i < segs.length; i++) {
      if (!segs[i].locked && state.trainY < segs[i].splitY) {
        return segs[i];
      }
    }
    return null;
  }

  // Set user's queued direction (-1 = left, 0 = straight, +1 = right) on the upcoming junction
  function setSwitchDirection(state, dir) {
    var normalized = dir < 0 ? -1 : (dir > 0 ? 1 : 0);
    var junction = getActiveJunction(state);
    if (!junction) return { changed: false, dir: normalized, junctionIndex: -1 };
    var changed = junction.selectedDir !== normalized;
    junction.selectedDir = normalized;

    realignPreviewSegments(state, junction);
    return { changed: changed, dir: normalized, junctionIndex: junction.index };
  }

  function realignPreviewSegments(state, fromSeg) {
    var segs = state.segments;
    var startIdx = segs.indexOf(fromSeg);
    if (startIdx < 0) return;
    var activeDir = fromSeg.locked ? fromSeg.lockedDir : fromSeg.selectedDir;
    var runningX = fromSeg.baseX + getBranchOffset(fromSeg, activeDir);
    for (var i = startIdx + 1; i < segs.length; i++) {
      segs[i].baseX = runningX;
      var dir = segs[i].locked ? segs[i].lockedDir : segs[i].selectedDir;
      runningX += getBranchOffset(segs[i], dir);
    }
  }

  // Advance train continuously along the infinite procedural track
  function stepWorld(state, dtSec) {
    var dt = Math.max(0, Math.min(0.05, Number(dtSec) || 0));
    state.trainY += state.speed * dt;

    var newlyLocked = null;
    var segs = state.segments;

    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (!seg.locked && state.trainY >= seg.splitY) {
        seg.locked = true;
        seg.lockedDir = seg.selectedDir;
        state.junctionsPassed += 1;
        state.lastChosenDir = seg.lockedDir;
        newlyLocked = seg;
        realignPreviewSegments(state, seg);
      }
    }

    // Ensure at least 2.4 nominal segments always exist ahead of the locomotive
    var lastSeg = segs[segs.length - 1];
    while (lastSeg.endY < state.trainY + SEG_LEN * 2.4) {
      var lastDir = lastSeg.locked ? lastSeg.lockedDir : lastSeg.selectedDir;
      var nextBaseX = lastSeg.baseX + getBranchOffset(lastSeg, lastDir);
      var nextSeg = createSegment(lastSeg.index + 1, lastSeg.endY, nextBaseX, {
        fixedGeometry: state.fixedGeometry,
        prevLandmark: lastSeg.landmark ? lastSeg.landmark.type : null
      });
      segs.push(nextSeg);
      lastSeg = nextSeg;
    }

    // Prune old segments far behind the train tail to keep memory O(1)
    while (segs.length > 5 && segs[0].endY < state.trainY - SEG_LEN * 1.6) {
      segs.shift();
    }

    return {
      newlyLocked: newlyLocked,
      trainY: state.trainY
    };
  }

  // Sample exact (x, y, angleRad) of the train's active path at any worldY
  function sampleTrainPathAt(state, worldY) {
    var seg = findSegmentAt(state, worldY);
    if (!seg) return { x: 0, y: worldY, angle: 0 };
    var dir = seg.locked ? seg.lockedDir : seg.selectedDir;
    var pt = sampleBranchAt(seg, dir, worldY);
    var angle = Math.atan2(pt.dxDy, 1);
    return {
      x: pt.x,
      y: worldY,
      angle: angle
    };
  }

  return {
    SEG_LEN: SEG_LEN,
    SPLIT_START_FRAC: SPLIT_START_FRAC,
    SPLIT_END_FRAC: SPLIT_END_FRAC,
    BRANCH_DX: BRANCH_DX,
    DEFAULT_SPEED: DEFAULT_SPEED,
    MIN_SPEED: MIN_SPEED,
    MAX_SPEED: MAX_SPEED,
    BIOMES: BIOMES,
    LANDMARKS: LANDMARKS,
    hermiteS: hermiteS,
    getBranchOffset: getBranchOffset,
    sampleBranchAt: sampleBranchAt,
    createSegment: createSegment,
    createWorldState: createWorldState,
    findSegmentAt: findSegmentAt,
    getActiveJunction: getActiveJunction,
    setSwitchDirection: setSwitchDirection,
    stepWorld: stepWorld,
    sampleTrainPathAt: sampleTrainPathAt
  };
});
