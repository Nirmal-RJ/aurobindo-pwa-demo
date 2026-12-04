(function () {
  'use strict';

  var Core = window.TrainTrackCore;
  if (!Core) {
    console.error('TrainTrackCore missing');
    return;
  }

  var dom = {
    stage: document.getElementById('game-stage'),
    canvas: document.getElementById('track-canvas'),
    btnClose: document.getElementById('btn-close'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    hudJunctions: document.getElementById('hud-junctions'),
    hudBiome: document.getElementById('hud-biome'),
    hudSpeed: document.getElementById('hud-speed'),
    hudMode: document.getElementById('hud-mode'),
    btnModeToggle: document.getElementById('btn-mode-toggle'),
    modeOverlay: document.getElementById('mode-overlay'),
    btnPickSwipe: document.getElementById('btn-pick-swipe'),
    btnPickTouch: document.getElementById('btn-pick-touch'),
    touchFlashLeft: document.getElementById('touch-flash-left'),
    touchFlashRight: document.getElementById('touch-flash-right'),
    swipeToast: document.getElementById('swipe-toast'),
    throttleDock: document.getElementById('throttle-dock'),
    leverBody: document.getElementById('lever-body'),
    leverKnob: document.getElementById('lever-knob'),
    leverShaft: document.getElementById('lever-shaft'),
    throttleReadout: document.getElementById('throttle-readout'),
    throttleFill: document.getElementById('throttle-fill')
  };

  var ctx = dom.canvas.getContext('2d');
  var BASE_SPEED = Core.DEFAULT_SPEED; // 240 = 1.0x
  var MIN_MULT = 0.75;
  var MAX_MULT = 3.0;
  var currentMult = 1.0;

  // Virtual portrait coordinate width (matches 9:16 stage nicely)
  var WORLD_VIEW_W = 420;
  var TRAIN_SCREEN_Y_FRAC = 0.74;

  var BIOME_PALETTES = {
    meadow: {
      label: 'MEADOW',
      edge: [34, 74, 49],
      mid: [48, 102, 66],
      patchLight: 'rgba(82, 152, 92, 0.24)',
      patchDark: 'rgba(20, 52, 33, 0.20)'
    },
    desert: {
      label: 'DESERT',
      edge: [152, 104, 62],
      mid: [188, 136, 84],
      patchLight: 'rgba(222, 174, 114, 0.28)',
      patchDark: 'rgba(118, 72, 38, 0.22)'
    },
    highlands: {
      label: 'HIGHLANDS',
      edge: [36, 58, 62],
      mid: [54, 82, 84],
      patchLight: 'rgba(88, 124, 120, 0.22)',
      patchDark: 'rgba(22, 38, 42, 0.24)'
    },
    industrial: {
      label: 'RAIL YARD',
      edge: [58, 64, 68],
      mid: [78, 84, 88],
      patchLight: 'rgba(116, 122, 126, 0.22)',
      patchDark: 'rgba(34, 38, 42, 0.24)'
    }
  };

  var world = Core.createWorldState({ speed: BASE_SPEED });
  var view = {
    width: 360,
    height: 640,
    dpr: 1,
    scale: 1,
    camX: 0,
    time: 0,
    steam: [],
    steamCooldown: 0,
    swipeStartX: 0,
    swipeStartY: 0,
    swipeActive: false,
    swipeConsumed: false,
    swipePointerId: null,
    controlMode: 'swipe',
    started: false,
    toastTimer: null,
    hintHidden: false,
    lastBiomeLabel: 'MEADOW'
  };

  var lastTs = performance.now();

  function resizeCanvas() {
    var rect = dom.stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.width = rect.width;
    view.height = rect.height;
    view.scale = rect.width / WORLD_VIEW_W;
    dom.canvas.width = Math.round(rect.width * view.dpr);
    dom.canvas.height = Math.round(rect.height * view.dpr);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  }

  function worldToScreen(wx, wy) {
    var camY = world.trainY;
    var sx = view.width * 0.5 + (wx - view.camX) * view.scale;
    var sy = view.height * TRAIN_SCREEN_Y_FRAC - (wy - camY) * view.scale;
    return { x: sx, y: sy };
  }

  function lerpRgb(a, b, t) {
    var c = Math.max(0, Math.min(1, t));
    return 'rgb(' +
      Math.round(a[0] + (b[0] - a[0]) * c) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * c) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * c) + ')';
  }

  function setSpeedMultiplier(mult) {
    var snapped = Math.round(Math.max(MIN_MULT, Math.min(MAX_MULT, Number(mult) || 1)) * 20) / 20;
    currentMult = snapped;
    world.speed = BASE_SPEED * snapped;
    var label = snapped.toFixed(2) + 'x';
    if (dom.hudSpeed) dom.hudSpeed.textContent = label;
    if (dom.throttleReadout) dom.throttleReadout.textContent = label;
    if (dom.leverBody) dom.leverBody.setAttribute('aria-valuenow', String(snapped));

    var frac = (snapped - MIN_MULT) / (MAX_MULT - MIN_MULT);
    var slotPad = 14;
    var slotH = dom.leverBody ? dom.leverBody.clientHeight : 152;
    var travel = Math.max(40, slotH - slotPad * 2);
    var knobBottomPx = slotPad + frac * travel;
    if (dom.leverKnob) dom.leverKnob.style.bottom = knobBottomPx.toFixed(1) + 'px';
    if (dom.leverShaft) dom.leverShaft.style.height = Math.max(8, knobBottomPx - 8).toFixed(1) + 'px';
    if (dom.throttleFill) dom.throttleFill.style.height = Math.max(4, knobBottomPx - 12).toFixed(1) + 'px';
  }

  function showModeToast(text, durationMs) {
    if (!dom.swipeToast) return;
    dom.swipeToast.textContent = text;
    dom.swipeToast.classList.add('is-visible');
    if (view.toastTimer) clearTimeout(view.toastTimer);
    view.toastTimer = setTimeout(function () {
      dom.swipeToast.classList.remove('is-visible');
    }, durationMs || 2600);
  }

  function setControlMode(mode, startNow) {
    view.controlMode = (mode === 'touch') ? 'touch' : 'swipe';
    if (dom.hudMode) {
      dom.hudMode.textContent = view.controlMode === 'touch' ? 'TOUCH' : 'SWIPE';
    }
    if (startNow) {
      view.started = true;
      if (dom.modeOverlay) dom.modeOverlay.classList.add('is-hidden');
    }
    showModeToast(
      view.controlMode === 'touch'
        ? 'Touch: Tap Left / Right half \u00B7 Tap again for Straight'
        : 'Swipe \u2190 Left \u00B7 \u2191 Straight \u00B7 Right \u2192',
      2800
    );
  }

  function flashTouchSide(dir) {
    var el = dir < 0 ? dom.touchFlashLeft : dom.touchFlashRight;
    if (!el) return;
    el.classList.remove('is-flashing');
    void el.offsetWidth;
    el.classList.add('is-flashing');
    setTimeout(function () {
      el.classList.remove('is-flashing');
    }, 140);
  }

  function applyDirection(dir) {
    if (!view.started) return { changed: false, dir: 0 };
    var res = Core.setSwitchDirection(world, dir);
    if (!view.hintHidden) {
      view.hintHidden = true;
      if (view.toastTimer) clearTimeout(view.toastTimer);
      view.toastTimer = setTimeout(function () {
        if (dom.swipeToast) dom.swipeToast.classList.remove('is-visible');
      }, 900);
    }
    return res;
  }

  function hash2(a, b) {
    var n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function smoothstep01(x) {
    var c = Math.max(0, Math.min(1, x));
    return c * c * (3 - 2 * c);
  }

  function blendRgbArr(a, b, t) {
    var c = Math.max(0, Math.min(1, t));
    return [
      Math.round(a[0] + (b[0] - a[0]) * c),
      Math.round(a[1] + (b[1] - a[1]) * c),
      Math.round(a[2] + (b[2] - a[2]) * c)
    ];
  }

  function rgbToCss(rgb) {
    return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }

  // Continuously blends biome colors in world-space across a wide 560-unit transition band
  function sampleBiomeBlendAtWorldY(wy) {
    var segs = world.segments;
    if (!segs || !segs.length) {
      return { primary: 'meadow', secondary: 'meadow', t: 0, midRgb: BIOME_PALETTES.meadow.mid };
    }

    var idx = -1;
    for (var i = 0; i < segs.length; i++) {
      if (wy >= segs[i].startY && wy <= segs[i].endY) {
        idx = i;
        break;
      }
    }
    if (idx === -1) {
      idx = wy < segs[0].startY ? 0 : segs.length - 1;
    }

    var seg = segs[idx];
    var curKey = seg.biome || 'meadow';
    var curPal = BIOME_PALETTES[curKey] || BIOME_PALETTES.meadow;
    var TRANSITION_HALF = 280;

    // Check transition with previous segment across seg.startY
    if (idx > 0 && segs[idx - 1].biome !== curKey) {
      var distStart = wy - seg.startY;
      if (distStart >= -TRANSITION_HALF && distStart <= TRANSITION_HALF) {
        var prevKey = segs[idx - 1].biome || 'meadow';
        var prevPal = BIOME_PALETTES[prevKey] || BIOME_PALETTES.meadow;
        var tPrev = smoothstep01((distStart + TRANSITION_HALF) / (TRANSITION_HALF * 2));
        return {
          primary: prevKey,
          secondary: curKey,
          t: tPrev,
          midRgb: blendRgbArr(prevPal.mid, curPal.mid, tPrev)
        };
      }
    }

    // Check transition with next segment across seg.endY
    if (idx < segs.length - 1 && segs[idx + 1].biome !== curKey) {
      var distEnd = wy - seg.endY;
      if (distEnd >= -TRANSITION_HALF && distEnd <= TRANSITION_HALF) {
        var nextKey = segs[idx + 1].biome || 'meadow';
        var nextPal = BIOME_PALETTES[nextKey] || BIOME_PALETTES.meadow;
        var tNext = smoothstep01((distEnd + TRANSITION_HALF) / (TRANSITION_HALF * 2));
        return {
          primary: curKey,
          secondary: nextKey,
          t: tNext,
          midRgb: blendRgbArr(curPal.mid, nextPal.mid, tNext)
        };
      }
    }

    return { primary: curKey, secondary: curKey, t: 0, midRgb: curPal.mid };
  }

  function isClearOfTracksAndLandmarks(wx, wy, clearance) {
    var segs = world.segments;
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (wy < seg.startY - clearance || wy > seg.endY + clearance) continue;

      // Keep props out of river bridges, level-crossing roads, and tunnel mountains
      if (seg.landmark && seg.landmark.type === 'river-bridge') {
        var rStart = seg.startY + seg.length * seg.landmark.yStartFrac - 24;
        var rEnd = seg.startY + seg.length * seg.landmark.yEndFrac + 24;
        if (wy >= rStart && wy <= rEnd) return false;
      }
      if (seg.landmark && seg.landmark.type === 'level-crossing') {
        var roadY = seg.startY + seg.length * seg.landmark.yFrac;
        if (Math.abs(wy - roadY) < 44) return false;
      }
      if (seg.landmark && seg.landmark.type === 'tunnel') {
        var tStart = seg.startY + seg.length * seg.landmark.yStartFrac - 26;
        var tEnd = seg.startY + seg.length * seg.landmark.yEndFrac + 26;
        if (wy >= tStart && wy <= tEnd) {
          var tMid = Core.sampleBranchAt(seg, seg.landmark.branchDir, Math.max(seg.startY, Math.min(seg.endY, wy)));
          if (Math.abs(wx - tMid.x) < 92) return false;
        }
      }

      var clampedY = Math.max(seg.startY, Math.min(seg.endY, wy));
      for (var d = -1; d <= 1; d++) {
        var pt = Core.sampleBranchAt(seg, d, clampedY);
        if (Math.abs(wx - pt.x) < clearance) return false;
      }
    }
    return true;
  }

  // Draw smoothly blended biome terrain + biome-specific procedural scenery props
  function drawBiomeTerrain() {
    var w = view.width;
    var h = view.height;

    var bottomWY = world.trainY - (h * (1 - TRAIN_SCREEN_Y_FRAC)) / view.scale;
    var topWY = world.trainY + (h * TRAIN_SCREEN_Y_FRAC) / view.scale;
    var curSeg = Core.findSegmentAt(world, world.trainY);
    var curBiomeKey = (curSeg && curSeg.biome) || 'meadow';
    var pCur = BIOME_PALETTES[curBiomeKey] || BIOME_PALETTES.meadow;

    if (dom.hudBiome && view.lastBiomeLabel !== pCur.label) {
      view.lastBiomeLabel = pCur.label;
      dom.hudBiome.textContent = pCur.label;
    }

    // World-space multi-stop vertical gradient so biome transitions physically scroll down smoothly
    var vGrad = ctx.createLinearGradient(0, h, 0, 0);
    var GRAD_STOPS = 14;
    for (var s = 0; s <= GRAD_STOPS; s++) {
      var frac = s / GRAD_STOPS;
      var sampleWY = bottomWY + (topWY - bottomWY) * frac;
      var blend = sampleBiomeBlendAtWorldY(sampleWY);
      vGrad.addColorStop(frac, rgbToCss(blend.midRgb));
    }
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle side edge vignette for portrait depth
    var hVig = ctx.createLinearGradient(0, 0, w, 0);
    hVig.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
    hVig.addColorStop(0.18, 'rgba(0, 0, 0, 0)');
    hVig.addColorStop(0.82, 'rgba(0, 0, 0, 0)');
    hVig.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
    ctx.fillStyle = hVig;
    ctx.fillRect(0, 0, w, h);

    // World-space procedural biome ground patches & scenery props
    var cellSize = 108;
    var minWX = view.camX - (w * 0.65) / view.scale;
    var maxWX = view.camX + (w * 0.65) / view.scale;
    var minWY = bottomWY - 80;
    var maxWY = topWY + 80;

    var gx0 = Math.floor(minWX / cellSize);
    var gx1 = Math.ceil(maxWX / cellSize);
    var gy0 = Math.floor(minWY / cellSize);
    var gy1 = Math.ceil(maxWY / cellSize);

    ctx.save();
    for (var gy = gy0; gy <= gy1; gy++) {
      for (var gx = gx0; gx <= gx1; gx++) {
        var r1 = hash2(gx, gy);
        var r2 = hash2(gx + 19, gy - 7);
        var r3 = hash2(gx - 11, gy + 29);
        var rMix = hash2(gx + 41, gy - 23);
        var wx = (gx + 0.14 + r1 * 0.72) * cellSize;
        var wy = (gy + 0.14 + r2 * 0.72) * cellSize;
        var bBlend = sampleBiomeBlendAtWorldY(wy);
        // Organic prop intermingling across biome borders
        var bKey = (bBlend.t > 0 && rMix < bBlend.t) ? bBlend.secondary : bBlend.primary;
        var pal = BIOME_PALETTES[bKey] || BIOME_PALETTES.meadow;
        var sp = worldToScreen(wx, wy);

        // Ground texture patch
        var rad = (18 + r1 * 24) * view.scale;
        ctx.fillStyle = r2 > 0.5 ? pal.patchLight : pal.patchDark;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rad * 1.15, rad * 0.85, r3 * Math.PI, 0, Math.PI * 2);
        ctx.fill();

        if (!isClearOfTracksAndLandmarks(wx, wy, 58)) continue;

        if (bKey === 'meadow' && r1 > 0.56) {
          // Leafy forest tree or wildflower patch
          if (r3 > 0.22) {
            var tr = (11 + r2 * 10) * view.scale;
            ctx.fillStyle = 'rgba(8, 24, 15, 0.34)';
            ctx.beginPath();
            ctx.arc(sp.x + 4 * view.scale, sp.y + 5 * view.scale, tr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = r2 > 0.72 ? '#23663a' : '#1b4f2d';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, tr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(138, 214, 142, 0.30)';
            ctx.beginPath();
            ctx.arc(sp.x - tr * 0.25, sp.y - tr * 0.25, tr * 0.55, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Wildflower cluster
            ctx.fillStyle = r2 > 0.5 ? '#ffe77a' : '#fff5f8';
            for (var fl = 0; fl < 4; fl++) {
              ctx.beginPath();
              ctx.arc(sp.x + (fl - 1.5) * 4 * view.scale, sp.y + ((fl % 2) - 0.5) * 5 * view.scale, 2.2 * view.scale, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (bKey === 'desert' && r1 > 0.58) {
          if (r3 > 0.45) {
            // Terracotta canyon boulder
            var br = (10 + r2 * 10) * view.scale;
            ctx.fillStyle = 'rgba(68, 36, 16, 0.32)';
            ctx.beginPath();
            ctx.ellipse(sp.x + 3 * view.scale, sp.y + 4 * view.scale, br * 1.1, br * 0.85, r2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = r2 > 0.6 ? '#b85b35' : '#9c4a2b';
            ctx.beginPath();
            ctx.ellipse(sp.x, sp.y, br, br * 0.78, r2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Top-down green desert cactus
            var cr = (6 + r2 * 4) * view.scale;
            ctx.fillStyle = 'rgba(42, 24, 10, 0.32)';
            ctx.beginPath();
            ctx.arc(sp.x + 2 * view.scale, sp.y + 3 * view.scale, cr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#367c44';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, cr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#5bb36a';
            ctx.beginPath();
            ctx.arc(sp.x - cr * 0.2, sp.y - cr * 0.2, cr * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (bKey === 'highlands' && r1 > 0.54) {
          // Pointed alpine pine or granite boulder
          if (r3 > 0.30) {
            var pr = (10 + r2 * 9) * view.scale;
            ctx.fillStyle = 'rgba(8, 16, 20, 0.36)';
            ctx.beginPath();
            ctx.arc(sp.x + 3 * view.scale, sp.y + 4 * view.scale, pr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#193d38';
            drawStarPine(ctx, sp.x, sp.y, pr, 7);
            ctx.fillStyle = '#2a5f54';
            drawStarPine(ctx, sp.x - pr * 0.1, sp.y - pr * 0.1, pr * 0.65, 7);
          } else {
            var gr = (9 + r2 * 8) * view.scale;
            ctx.fillStyle = '#627378';
            ctx.beginPath();
            ctx.ellipse(sp.x, sp.y, gr, gr * 0.75, r2 * 2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (bKey === 'industrial' && r1 > 0.66) {
          // Silver storage silo or industrial shed roof
          if (r3 > 0.48) {
            var sr = (13 + r2 * 7) * view.scale;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.beginPath();
            ctx.arc(sp.x + 3 * view.scale, sp.y + 4 * view.scale, sr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#aeb8be';
            ctx.strokeStyle = '#485258';
            ctx.lineWidth = 1.6 * view.scale;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sr, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#d5dfe4';
            ctx.beginPath();
            ctx.arc(sp.x - sr * 0.22, sp.y - sr * 0.22, sr * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            var rw = (28 + r2 * 16) * view.scale;
            var rh = (18 + r3 * 12) * view.scale;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
            ctx.fillRect(sp.x - rw / 2 + 3 * view.scale, sp.y - rh / 2 + 4 * view.scale, rw, rh);
            ctx.fillStyle = '#536068';
            ctx.strokeStyle = '#d8a63e';
            ctx.lineWidth = 1.4 * view.scale;
            ctx.fillRect(sp.x - rw / 2, sp.y - rh / 2, rw, rh);
            ctx.strokeRect(sp.x - rw / 2, sp.y - rh / 2, rw, rh);
          }
        }
      }
    }
    ctx.restore();
  }

  function drawStarPine(c, x, y, radius, spikes) {
    c.beginPath();
    for (var i = 0; i < spikes * 2; i++) {
      var r = (i % 2 === 0) ? radius : radius * 0.56;
      var a = (i * Math.PI) / spikes;
      var px = x + Math.cos(a) * r;
      var py = y + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
  }

  // Draw landmarks that sit UNDER the rails (River water, Level-crossing asphalt road, Station platform deck)
  function drawLandmarksBelowTracks() {
    var segs = world.segments;
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      var lm = seg.landmark;
      if (!lm || lm.type === 'none') continue;

      if (lm.type === 'river-bridge') {
        var rStartY = seg.startY + seg.length * lm.yStartFrac;
        var rEndY = seg.startY + seg.length * lm.yEndFrac;
        var pBot = worldToScreen(0, rStartY);
        var pTop = worldToScreen(0, rEndY);
        var riverH = Math.abs(pBot.y - pTop.y);
        if (pTop.y > view.height + 60 || pBot.y < -60) continue;

        ctx.save();
        // Sandy/rocky river banks
        ctx.fillStyle = 'rgba(138, 124, 96, 0.65)';
        ctx.fillRect(0, pTop.y - 9 * view.scale, view.width, riverH + 18 * view.scale);

        // Flowing turquoise river water
        var wg = ctx.createLinearGradient(0, pTop.y, 0, pBot.y);
        wg.addColorStop(0, '#0a5e74');
        wg.addColorStop(0.5, '#148aa2');
        wg.addColorStop(1, '#0a5e74');
        ctx.fillStyle = wg;
        ctx.fillRect(0, pTop.y, view.width, riverH);

        // Animated horizontal water ripples flowing across the canyon
        ctx.strokeStyle = 'rgba(175, 245, 255, 0.34)';
        ctx.lineWidth = 2 * view.scale;
        ctx.lineCap = 'round';
        var flowShift = (view.time * 48) % 90;
        for (var ry = 0; ry < 4; ry++) {
          var lineY = pTop.y + riverH * (0.2 + ry * 0.2);
          for (var rx = -90 + flowShift + ry * 24; rx < view.width + 40; rx += 90) {
            ctx.beginPath();
            ctx.moveTo(rx, lineY);
            ctx.quadraticCurveTo(rx + 18, lineY - 3, rx + 36, lineY);
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (lm.type === 'level-crossing') {
        var roadY = seg.startY + seg.length * lm.yFrac;
        var rp = worldToScreen(0, roadY);
        if (rp.y < -60 || rp.y > view.height + 60) continue;
        var roadH = 44 * view.scale;

        ctx.save();
        // Asphalt roadbed
        ctx.fillStyle = '#33383d';
        ctx.fillRect(0, rp.y - roadH / 2, view.width, roadH);
        // Road shoulder edges
        ctx.fillStyle = '#d6dce0';
        ctx.fillRect(0, rp.y - roadH / 2 + 2 * view.scale, view.width, 2 * view.scale);
        ctx.fillRect(0, rp.y + roadH / 2 - 4 * view.scale, view.width, 2 * view.scale);
        // Dashed yellow road centerline
        ctx.strokeStyle = '#f5c542';
        ctx.lineWidth = 2.4 * view.scale;
        ctx.setLineDash([14 * view.scale, 12 * view.scale]);
        ctx.beginPath();
        ctx.moveTo(0, rp.y);
        ctx.lineTo(view.width, rp.y);
        ctx.stroke();
        ctx.restore();
      } else if (lm.type === 'station') {
        var stStartY = seg.startY + seg.length * lm.yStartFrac;
        var stEndY = seg.startY + seg.length * lm.yEndFrac;
        var sampleMid = Core.sampleBranchAt(seg, lm.branchDir, (stStartY + stEndY) * 0.5);
        var spBot = worldToScreen(sampleMid.x, stStartY);
        var spTop = worldToScreen(sampleMid.x, stEndY);
        var platH = Math.abs(spBot.y - spTop.y);
        var platW = 34 * view.scale;
        var platX = spTop.x + lm.side * (42 * view.scale) - platW / 2;

        ctx.save();
        // Stone station platform deck
        ctx.fillStyle = '#9aa3a8';
        ctx.strokeStyle = '#474f54';
        ctx.lineWidth = 2 * view.scale;
        roundRectPath(ctx, platX, spTop.y, platW, platH, 5 * view.scale);
        ctx.fill();
        ctx.stroke();

        // Yellow safety edge line facing the track
        ctx.fillStyle = '#f5c542';
        var edgeX = lm.side > 0 ? (platX + 3 * view.scale) : (platX + platW - 6 * view.scale);
        ctx.fillRect(edgeX, spTop.y + 4 * view.scale, 3 * view.scale, platH - 8 * view.scale);
        ctx.restore();
      }
    }
  }

  var TUNNEL_PALETTES = {
    meadow: {
      base: '#2b4736',
      midLeft: '#3a5744',
      midPeak: '#56785f',
      midRight: '#253b2e',
      crest: '#729474',
      stone: '#7b8488',
      stoneDark: '#4f585c',
      foliage: '#1d4d31',
      foliageHi: '#347a4c'
    },
    desert: {
      base: '#7a3d24',
      midLeft: '#9e502f',
      midPeak: '#c46c41',
      midRight: '#6b321d',
      crest: '#d98a5b',
      stone: '#b08b68',
      stoneDark: '#785a3e',
      foliage: '#3d7042',
      foliageHi: '#5a945c'
    },
    highlands: {
      base: '#2d3b42',
      midLeft: '#3f5159',
      midPeak: '#647982',
      midRight: '#243036',
      crest: '#c8d6dc', // snow-dusted alpine ridge
      stone: '#6e7c82',
      stoneDark: '#445054',
      foliage: '#183b36',
      foliageHi: '#295d52'
    },
    industrial: {
      base: '#3b4247',
      midLeft: '#4e565c',
      midPeak: '#6d777e',
      midRight: '#30363a',
      crest: '#8d98a0',
      stone: '#8c9499',
      stoneDark: '#555d63',
      foliage: '#3e4e44',
      foliageHi: '#576b5d'
    }
  };

  function drawOrganicMountainShape(ctx, cx, topY, botY, halfW, seed, scale) {
    var h = botY - topY;
    var pts = [
      { x: cx - halfW * 0.62, y: topY + h * 0.02 },
      { x: cx + halfW * 0.62, y: topY + h * 0.02 },
      { x: cx + halfW * (0.94 + hash2(seed, 1) * 0.14), y: topY + h * 0.22 },
      { x: cx + halfW * (1.02 + hash2(seed, 2) * 0.14), y: topY + h * 0.50 },
      { x: cx + halfW * (0.92 + hash2(seed, 3) * 0.14), y: topY + h * 0.78 },
      { x: cx + halfW * 0.62, y: botY - h * 0.02 },
      { x: cx - halfW * 0.62, y: botY - h * 0.02 },
      { x: cx - halfW * (0.92 + hash2(seed, 4) * 0.14), y: topY + h * 0.78 },
      { x: cx - halfW * (1.02 + hash2(seed, 5) * 0.14), y: topY + h * 0.50 },
      { x: cx - halfW * (0.94 + hash2(seed, 6) * 0.14), y: topY + h * 0.22 }
    ];

    ctx.beginPath();
    var last = pts[pts.length - 1];
    var first = pts[0];
    ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
    for (var i = 0; i < pts.length; i++) {
      var cur = pts[i];
      var nxt = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) * 0.5, (cur.y + nxt.y) * 0.5);
    }
    ctx.closePath();
  }

  function drawTunnelPortal(ctx, cx, py, mouthHalfW, isNorth, scale, pal) {
    var dir = isNorth ? -1 : 1; // points outward from tunnel mouth
    var wallH = 12 * scale;
    var wingOut = 15 * scale;

    // 1) Deep dark cavern mouth recessed under portal
    var darkGrad = ctx.createLinearGradient(cx, py - dir * 6 * scale, cx, py + dir * 20 * scale);
    darkGrad.addColorStop(0, 'rgba(6, 9, 12, 0.96)');
    darkGrad.addColorStop(0.55, 'rgba(8, 12, 16, 0.62)');
    darkGrad.addColorStop(1, 'rgba(8, 12, 16, 0)');
    ctx.fillStyle = darkGrad;
    ctx.beginPath();
    ctx.ellipse(cx, py + dir * 5 * scale, mouthHalfW * 0.96, 15 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) Flared stone wing walls holding back the mountain slope
    ctx.fillStyle = pal.stoneDark;
    ctx.beginPath();
    ctx.moveTo(cx - mouthHalfW - 4 * scale, py);
    ctx.lineTo(cx - mouthHalfW - wingOut, py + dir * 14 * scale);
    ctx.lineTo(cx - mouthHalfW - wingOut + 7 * scale, py + dir * 16 * scale);
    ctx.lineTo(cx - mouthHalfW + 3 * scale, py + dir * 3 * scale);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + mouthHalfW + 4 * scale, py);
    ctx.lineTo(cx + mouthHalfW + wingOut, py + dir * 14 * scale);
    ctx.lineTo(cx + mouthHalfW + wingOut - 7 * scale, py + dir * 16 * scale);
    ctx.lineTo(cx + mouthHalfW - 3 * scale, py + dir * 3 * scale);
    ctx.closePath();
    ctx.fill();

    // 3) Stone portal parapet & masonry arch beam
    var beamY = isNorth ? (py - 2 * scale) : (py - wallH + 2 * scale);
    ctx.fillStyle = pal.stone;
    ctx.strokeStyle = '#242b30';
    ctx.lineWidth = 1.4 * scale;
    roundRectPath(ctx, cx - mouthHalfW - 6 * scale, beamY, (mouthHalfW + 6 * scale) * 2, wallH, 3 * scale);
    ctx.fill();
    ctx.stroke();

    // Stone masonry block joints + central keystone
    ctx.strokeStyle = 'rgba(20, 26, 30, 0.45)';
    ctx.lineWidth = 1 * scale;
    for (var b = -2; b <= 2; b++) {
      var bx = cx + b * (mouthHalfW * 0.42);
      ctx.beginPath();
      ctx.moveTo(bx, beamY + 1 * scale);
      ctx.lineTo(bx, beamY + wallH - 1 * scale);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.fillRect(cx - 5 * scale, beamY + 1 * scale, 10 * scale, wallH - 2 * scale);

    // 4) Warm amber tunnel portal signal lanterns
    var lanternY = beamY + wallH * 0.5;
    for (var side = -1; side <= 1; side += 2) {
      var lx = cx + side * (mouthHalfW + 2 * scale);
      ctx.fillStyle = 'rgba(255, 200, 90, 0.32)';
      ctx.beginPath();
      ctx.arc(lx, lanternY, 6.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd670';
      ctx.beginPath();
      ctx.arc(lx, lanternY, 2.3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw landmarks that sit ABOVE the train (Tunnel mountain roofs, Station roof canopies, Blinking crossing gates)
  function drawLandmarksAboveTrain() {
    var segs = world.segments;
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      var lm = seg.landmark;
      if (!lm || lm.type === 'none') continue;

      if (lm.type === 'tunnel') {
        var tStartY = seg.startY + seg.length * lm.yStartFrac;
        var tEndY = seg.startY + seg.length * lm.yEndFrac;
        var botSample = Core.sampleBranchAt(seg, lm.branchDir, tStartY);
        var topSample = Core.sampleBranchAt(seg, lm.branchDir, tEndY);
        var spBot = worldToScreen(botSample.x, tStartY);
        var spTop = worldToScreen(topSample.x, tEndY);
        if (spTop.y > view.height + 110 || spBot.y < -110) continue;

        var cx = (spBot.x + spTop.x) * 0.5;
        var tunH = Math.abs(spBot.y - spTop.y);
        var halfW = 54 * view.scale;
        var mouthHalfW = 24 * view.scale;
        var pal = TUNNEL_PALETTES[seg.biome] || TUNNEL_PALETTES.meadow;

        ctx.save();

        // 0) If train is passing through this tunnel branch, project golden headlight beam out the north portal!
        var activeDir = seg.locked ? seg.lockedDir : seg.selectedDir;
        if (activeDir === lm.branchDir && world.trainY >= tStartY - 35 && world.trainY <= tEndY + 25) {
          var beamGrad = ctx.createLinearGradient(cx, spTop.y, cx, spTop.y - 88 * view.scale);
          beamGrad.addColorStop(0, 'rgba(255, 232, 145, 0.42)');
          beamGrad.addColorStop(0.6, 'rgba(255, 224, 128, 0.14)');
          beamGrad.addColorStop(1, 'rgba(255, 224, 128, 0)');
          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(cx - 12 * view.scale, spTop.y - 2 * view.scale);
          ctx.lineTo(cx + 12 * view.scale, spTop.y - 2 * view.scale);
          ctx.lineTo(cx + 34 * view.scale, spTop.y - 88 * view.scale);
          ctx.lineTo(cx - 34 * view.scale, spTop.y - 88 * view.scale);
          ctx.closePath();
          ctx.fill();
        }

        // 1) Stone masonry entry (south) & exit (north) portals
        drawTunnelPortal(ctx, spTop.x, spTop.y, mouthHalfW, true, view.scale, pal);
        drawTunnelPortal(ctx, spBot.x, spBot.y, mouthHalfW, false, view.scale, pal);

        // 2) Soft cast shadow of the mountain ridge onto surrounding terrain
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        drawOrganicMountainShape(ctx, cx + 6 * view.scale, spTop.y + 4 * view.scale, spBot.y + 4 * view.scale, halfW * 1.06, seg.index * 7 + 1, view.scale);
        ctx.fill();

        // 3) Lower mountain base slope
        ctx.fillStyle = pal.base;
        drawOrganicMountainShape(ctx, cx, spTop.y + 4 * view.scale, spBot.y - 4 * view.scale, halfW, seg.index * 7 + 1, view.scale);
        ctx.fill();

        // 4) Mid rocky contour layer with directional sunlit shading
        var midGrad = ctx.createLinearGradient(cx - halfW * 0.85, spTop.y, cx + halfW * 0.85, spTop.y);
        midGrad.addColorStop(0, pal.midLeft);
        midGrad.addColorStop(0.42, pal.midPeak);
        midGrad.addColorStop(1, pal.midRight);
        ctx.fillStyle = midGrad;
        drawOrganicMountainShape(ctx, cx - 2 * view.scale, spTop.y + 11 * view.scale, spBot.y - 11 * view.scale, halfW * 0.78, seg.index * 7 + 2, view.scale);
        ctx.fill();

        // 5) Elevated ridge crest highlight (snow-dusted in highlands, sandstone cap in desert)
        ctx.fillStyle = pal.crest;
        ctx.globalAlpha = seg.biome === 'highlands' ? 0.55 : 0.36;
        drawOrganicMountainShape(ctx, cx - 4 * view.scale, spTop.y + 20 * view.scale, spBot.y - 20 * view.scale, halfW * 0.40, seg.index * 7 + 3, view.scale);
        ctx.fill();
        ctx.globalAlpha = 1;

        // 6) Rugged ridge spine & rock striation lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 2.2 * view.scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 5 * view.scale, spTop.y + 22 * view.scale);
        ctx.quadraticCurveTo(cx + 5 * view.scale, (spTop.y + spBot.y) * 0.5, cx - 3 * view.scale, spBot.y - 22 * view.scale);
        ctx.stroke();

        // 7) Biome-appropriate foliage tufts along the mountain flanks
        var treeOffsets = [
          { dx: -0.60, fy: 0.28, r: 9.5 },
          { dx: 0.58, fy: 0.38, r: 8.5 },
          { dx: -0.52, fy: 0.72, r: 10.0 },
          { dx: 0.55, fy: 0.68, r: 9.0 }
        ];
        for (var t = 0; t < treeOffsets.length; t++) {
          var to = treeOffsets[t];
          var tx = cx + to.dx * halfW;
          var ty = spTop.y + tunH * to.fy;
          var tr = to.r * view.scale;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.beginPath();
          ctx.arc(tx + 2 * view.scale, ty + 2.5 * view.scale, tr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pal.foliage;
          if (seg.biome === 'highlands' || seg.biome === 'meadow') {
            drawStarPine(ctx, tx, ty, tr, 7);
            ctx.fillStyle = pal.foliageHi;
            drawStarPine(ctx, tx - tr * 0.14, ty - tr * 0.14, tr * 0.62, 7);
          } else {
            ctx.beginPath();
            ctx.arc(tx, ty, tr * 0.75, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = pal.foliageHi;
            ctx.beginPath();
            ctx.arc(tx - tr * 0.15, ty - tr * 0.15, tr * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      } else if (lm.type === 'station') {
        var stStartY = seg.startY + seg.length * lm.yStartFrac;
        var stEndY = seg.startY + seg.length * lm.yEndFrac;
        var sampleMid = Core.sampleBranchAt(seg, lm.branchDir, (stStartY + stEndY) * 0.5);
        var spBot2 = worldToScreen(sampleMid.x, stStartY);
        var spTop2 = worldToScreen(sampleMid.x, stEndY);
        var platH2 = Math.abs(spBot2.y - spTop2.y);
        var roofW = 24 * view.scale;
        var roofX = spTop2.x + lm.side * (46 * view.scale) - roofW / 2;

        ctx.save();
        // Terracotta station roof canopy
        ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
        roundRectPath(ctx, roofX + 3 * view.scale, spTop2.y + 12 * view.scale, roofW, platH2 - 20 * view.scale, 4 * view.scale);
        ctx.fill();

        ctx.fillStyle = '#a83b2c';
        ctx.strokeStyle = '#f2d399';
        ctx.lineWidth = 1.4 * view.scale;
        roundRectPath(ctx, roofX, spTop2.y + 10 * view.scale, roofW, platH2 - 20 * view.scale, 4 * view.scale);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (lm.type === 'level-crossing') {
        var roadY = seg.startY + seg.length * lm.yFrac;
        var spCross = worldToScreen(seg.baseX, roadY);
        if (spCross.y < -60 || spCross.y > view.height + 60) continue;

        var blinkOn = Math.floor(view.time * 4.5) % 2 === 0;
        var gateOffset = 34 * view.scale;
        ctx.save();
        for (var side = -1; side <= 1; side += 2) {
          var gx = spCross.x + side * gateOffset;
          var gy = spCross.y + side * 24 * view.scale;

          // Red/white striped barrier arm
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4 * view.scale;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + side * 26 * view.scale, gy);
          ctx.stroke();
          ctx.strokeStyle = '#e03131';
          ctx.setLineDash([6 * view.scale, 6 * view.scale]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Blinking warning lamp
          var lit = (side === -1) ? blinkOn : !blinkOn;
          ctx.fillStyle = lit ? '#ff3b30' : '#4a1515';
          ctx.beginPath();
          ctx.arc(gx, gy, 4.5 * view.scale, 0, Math.PI * 2);
          ctx.fill();
          if (lit) {
            ctx.fillStyle = 'rgba(255, 59, 48, 0.35)';
            ctx.beginPath();
            ctx.arc(gx, gy, 11 * view.scale, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  }

  function drawBranchTrack(seg, dir, isGlowing, isDimmed) {
    var startY = dir === 0 ? seg.startY : seg.splitY;
    var endY = seg.endY;
    var steps = (dir === 0 && (seg.straightDx || 0) === 0) ? 18 : 34;
    var pts = [];

    for (var i = 0; i <= steps; i++) {
      var wy = startY + ((endY - startY) * i) / steps;
      var sample = Core.sampleBranchAt(seg, dir, wy);
      var sp = worldToScreen(sample.x, wy);
      var len = Math.hypot(sample.dxDy, 1);
      pts.push({
        x: sp.x,
        y: sp.y,
        nx: 1 / len,
        ny: sample.dxDy / len,
        wy: wy
      });
    }

    var gaugeHalf = 13 * view.scale;
    var ballastW = 42 * view.scale;
    var sleeperHalf = 20 * view.scale;
    var hasRiver = seg.landmark && seg.landmark.type === 'river-bridge';
    var rStartY = hasRiver ? (seg.startY + seg.length * seg.landmark.yStartFrac) : -999999;
    var rEndY = hasRiver ? (seg.startY + seg.length * seg.landmark.yEndFrac) : -999999;

    ctx.save();
    if (isDimmed) {
      ctx.globalAlpha = 0.62;
    }

    // 1) Gravel ballast bed (skip gravel over river; draw steel bridge girders there instead!)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isGlowing ? 'rgba(66, 86, 74, 0.92)' : 'rgba(62, 58, 52, 0.86)';
    ctx.lineWidth = ballastW;
    ctx.beginPath();
    for (var b = 0; b < pts.length; b++) {
      if (b === 0) ctx.moveTo(pts[b].x, pts[b].y);
      else ctx.lineTo(pts[b].x, pts[b].y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(104, 96, 84, 0.45)';
    ctx.lineWidth = ballastW * 0.68;
    ctx.stroke();

    // Steel bridge side-girders where track crosses a river
    if (hasRiver) {
      ctx.save();
      ctx.strokeStyle = '#c26938';
      ctx.lineWidth = 4.5 * view.scale;
      for (var gs = -1; gs <= 1; gs += 2) {
        var started = false;
        ctx.beginPath();
        for (var bp = 0; bp < pts.length; bp++) {
          if (pts[bp].wy >= rStartY - 12 && pts[bp].wy <= rEndY + 12) {
            var bx = pts[bp].x + pts[bp].nx * (ballastW * 0.54) * gs;
            var by = pts[bp].y + pts[bp].ny * (ballastW * 0.54) * gs;
            if (!started) { ctx.moveTo(bx, by); started = true; }
            else ctx.lineTo(bx, by);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2) Glowing active branch aura
    if (isGlowing) {
      var pulse = 0.72 + Math.sin(view.time * 6.5) * 0.28;
      ctx.save();
      ctx.strokeStyle = 'rgba(84, 245, 168, ' + (0.28 * pulse).toFixed(3) + ')';
      ctx.lineWidth = ballastW * 1.18;
      ctx.beginPath();
      for (var g1 = 0; g1 < pts.length; g1++) {
        if (g1 === 0) ctx.moveTo(pts[g1].x, pts[g1].y);
        else ctx.lineTo(pts[g1].x, pts[g1].y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(130, 255, 198, ' + (0.48 * pulse).toFixed(3) + ')';
      ctx.lineWidth = gaugeHalf * 2.15;
      ctx.stroke();
      ctx.restore();
    }

    // 3) Wooden sleepers spaced evenly along world Y
    var sleeperSpacing = 22;
    var firstSleeperY = Math.ceil(startY / sleeperSpacing) * sleeperSpacing;
    ctx.strokeStyle = isGlowing ? '#755336' : '#5e4028';
    ctx.lineWidth = 5.2 * view.scale;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    for (var sy = firstSleeperY; sy <= endY; sy += sleeperSpacing) {
      var sm = Core.sampleBranchAt(seg, dir, sy);
      var sp2 = worldToScreen(sm.x, sy);
      var slen = Math.hypot(sm.dxDy, 1);
      var nx = 1 / slen;
      var ny = sm.dxDy / slen;
      ctx.moveTo(sp2.x - nx * sleeperHalf, sp2.y - ny * sleeperHalf);
      ctx.lineTo(sp2.x + nx * sleeperHalf, sp2.y + ny * sleeperHalf);
    }
    ctx.stroke();

    // 4) Twin steel rails
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      for (var r = 0; r < pts.length; r++) {
        var rx = pts[r].x + pts[r].nx * gaugeHalf * side;
        var ry = pts[r].y + pts[r].ny * gaugeHalf * side;
        if (r === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.strokeStyle = '#252a2e';
      ctx.lineWidth = 4.6 * view.scale;
      ctx.stroke();

      ctx.strokeStyle = isGlowing ? '#a8ffd6' : '#cfd8df';
      ctx.lineWidth = 2.4 * view.scale;
      ctx.stroke();
    }

    // 5) Animated flowing chevron arrows along the glowing active branch
    if (isGlowing) {
      var flowPhase = (view.time * 1.9) % 1;
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 255, 238, 0.92)';
      ctx.lineWidth = 2.8 * view.scale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var c = 0; c < 4; c++) {
        var frac = ((c / 4) + flowPhase) % 1;
        var wyC = seg.splitY + (seg.endY - seg.splitY) * frac;
        var smC = Core.sampleBranchAt(seg, dir, wyC);
        var spC = worldToScreen(smC.x, wyC);
        var angC = Math.atan2(smC.dxDy, 1);
        var fadeC = Math.sin(frac * Math.PI);
        var sz = 7.5 * view.scale;

        ctx.save();
        ctx.globalAlpha = fadeC * 0.92;
        ctx.translate(spC.x, spC.y);
        ctx.rotate(angC);
        ctx.beginPath();
        ctx.moveTo(-sz, sz * 0.6);
        ctx.lineTo(0, -sz * 0.55);
        ctx.lineTo(sz, sz * 0.6);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBranchStub(endX, startY) {
    var stubLen = 190;
    var sp0 = worldToScreen(endX, startY);
    var sp1 = worldToScreen(endX, startY + stubLen);
    var gaugeHalf = 13 * view.scale;

    ctx.save();
    var grad = ctx.createLinearGradient(sp0.x, sp0.y, sp1.x, sp1.y);
    grad.addColorStop(0, 'rgba(62, 58, 52, 0.55)');
    grad.addColorStop(1, 'rgba(62, 58, 52, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 40 * view.scale;
    ctx.beginPath();
    ctx.moveTo(sp0.x, sp0.y);
    ctx.lineTo(sp1.x, sp1.y);
    ctx.stroke();

    var railGrad = ctx.createLinearGradient(sp0.x, sp0.y, sp1.x, sp1.y);
    railGrad.addColorStop(0, 'rgba(205, 215, 222, 0.55)');
    railGrad.addColorStop(1, 'rgba(205, 215, 222, 0)');
    ctx.strokeStyle = railGrad;
    ctx.lineWidth = 2.4 * view.scale;
    for (var s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(sp0.x + gaugeHalf * s, sp0.y);
      ctx.lineTo(sp1.x + gaugeHalf * s, sp1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSwitchBeacon(seg, isActiveJunction) {
    var sp = worldToScreen(seg.baseX, seg.splitY);
    var dir = seg.locked ? seg.lockedDir : seg.selectedDir;
    var r = 13 * view.scale;

    ctx.save();
    ctx.translate(sp.x, sp.y);

    if (isActiveJunction) {
      var pulse = 0.7 + Math.sin(view.time * 7) * 0.3;
      var halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.5);
      halo.addColorStop(0, 'rgba(92, 250, 176, ' + (0.55 * pulse).toFixed(3) + ')');
      halo.addColorStop(1, 'rgba(92, 250, 176, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = isActiveJunction ? '#0f3d28' : '#262c30';
    ctx.strokeStyle = isActiveJunction ? '#7bf7bd' : '#8f9ba3';
    ctx.lineWidth = 2.2 * view.scale;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(dir * 0.62);
    ctx.strokeStyle = isActiveJunction ? '#d6ffeb' : '#cfd8df';
    ctx.lineWidth = 2.6 * view.scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, r * 0.45);
    ctx.lineTo(0, -r * 0.45);
    ctx.moveTo(-r * 0.36, -r * 0.12);
    ctx.lineTo(0, -r * 0.48);
    ctx.lineTo(r * 0.36, -r * 0.12);
    ctx.stroke();

    ctx.restore();
  }

  function drawAllTracks() {
    var activeJ = Core.getActiveJunction(world);
    var segs = world.segments;

    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      var activeDir = seg.locked ? seg.lockedDir : seg.selectedDir;
      var isUpcoming = Boolean(activeJ && activeJ.index === seg.index);

      for (var d = -1; d <= 1; d++) {
        if (d === activeDir) continue;
        if (seg.index < 0) continue;
        drawBranchTrack(seg, d, false, true);
        drawBranchStub(seg.baseX + Core.getBranchOffset(seg, d), seg.endY);
      }

      drawBranchTrack(seg, activeDir, isUpcoming, false);

      if (seg.index >= 0) {
        drawSwitchBeacon(seg, isUpcoming);
      }
    }
  }

  function drawTrain() {
    var cars = [
      { offset: 186, len: 54, w: 28, type: 'coach', color: '#275d8a', accent: '#68b2e8' },
      { offset: 124, len: 54, w: 28, type: 'coach', color: '#275d8a', accent: '#68b2e8' },
      { offset: 62,  len: 54, w: 28, type: 'coach', color: '#275d8a', accent: '#68b2e8' },
      { offset: 0,   len: 60, w: 30, type: 'engine', color: '#b8252a', accent: '#f5c542' }
    ];

    ctx.save();
    ctx.strokeStyle = '#1b1f22';
    ctx.lineWidth = 4.5 * view.scale;
    for (var c = 0; c < cars.length - 1; c++) {
      var p1 = Core.sampleTrainPathAt(world, world.trainY - cars[c].offset);
      var p2 = Core.sampleTrainPathAt(world, world.trainY - cars[c + 1].offset);
      var s1 = worldToScreen(p1.x, p1.y);
      var s2 = worldToScreen(p2.x, p2.y);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    }
    ctx.restore();

    for (var i = 0; i < cars.length; i++) {
      var car = cars[i];
      var pose = Core.sampleTrainPathAt(world, world.trainY - car.offset);
      var sp = worldToScreen(pose.x, pose.y);
      var cw = car.w * view.scale;
      var cl = car.len * view.scale;

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(pose.angle);

      if (car.type === 'engine') {
        var beam = ctx.createLinearGradient(0, -cl * 0.5, 0, -cl * 3.1);
        beam.addColorStop(0, 'rgba(255, 244, 184, 0.42)');
        beam.addColorStop(1, 'rgba(255, 244, 184, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(-cw * 0.34, -cl * 0.48);
        ctx.lineTo(-cw * 1.45, -cl * 3.1);
        ctx.lineTo(cw * 1.45, -cl * 3.1);
        ctx.lineTo(cw * 0.34, -cl * 0.48);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      roundRectPath(ctx, -cw / 2 + 3 * view.scale, -cl / 2 + 4 * view.scale, cw, cl, 6 * view.scale);
      ctx.fill();

      ctx.fillStyle = car.color;
      ctx.strokeStyle = '#1b1d20';
      ctx.lineWidth = 1.6 * view.scale;
      roundRectPath(ctx, -cw / 2, -cl / 2, cw, cl, 6 * view.scale);
      ctx.fill();
      ctx.stroke();

      if (car.type === 'engine') {
        ctx.fillStyle = car.accent;
        roundRectPath(ctx, -cw * 0.42, -cl * 0.48, cw * 0.84, cl * 0.14, 3 * view.scale);
        ctx.fill();

        ctx.fillStyle = '#8a181c';
        roundRectPath(ctx, -cw * 0.34, -cl * 0.32, cw * 0.68, cl * 0.48, 4 * view.scale);
        ctx.fill();

        ctx.fillStyle = '#332524';
        roundRectPath(ctx, -cw * 0.42, cl * 0.14, cw * 0.84, cl * 0.30, 3 * view.scale);
        ctx.fill();

        ctx.fillStyle = '#202226';
        ctx.strokeStyle = '#f5c542';
        ctx.lineWidth = 1.6 * view.scale;
        ctx.beginPath();
        ctx.arc(0, -cl * 0.18, cw * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff9d1';
        ctx.beginPath();
        ctx.arc(-cw * 0.24, -cl * 0.45, 2.6 * view.scale, 0, Math.PI * 2);
        ctx.arc(cw * 0.24, -cl * 0.45, 2.6 * view.scale, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1d4669';
        roundRectPath(ctx, -cw * 0.38, -cl * 0.40, cw * 0.76, cl * 0.80, 4 * view.scale);
        ctx.fill();

        ctx.fillStyle = car.accent;
        ctx.fillRect(-cw * 0.26, -cl * 0.28, cw * 0.52, cl * 0.12);
        ctx.fillRect(-cw * 0.26, -cl * 0.06, cw * 0.52, cl * 0.12);
        ctx.fillRect(-cw * 0.26,  cl * 0.16, cw * 0.52, cl * 0.12);
      }

      ctx.restore();
    }
  }

  function roundRectPath(c, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function updateAndDrawSteam(dtSec) {
    view.steamCooldown -= dtSec;
    if (view.steamCooldown <= 0) {
      view.steamCooldown = Math.max(0.045, 0.095 / Math.max(0.75, currentMult));
      var head = Core.sampleTrainPathAt(world, world.trainY + 8);
      view.steam.push({
        wx: head.x + (Math.random() - 0.5) * 4,
        wy: head.y,
        vx: (Math.random() - 0.5) * 16,
        vy: -25 - Math.random() * 20,
        t: 0,
        life: 0.72,
        r: 4 + Math.random() * 3
      });
    }

    ctx.save();
    for (var i = view.steam.length - 1; i >= 0; i--) {
      var p = view.steam[i];
      p.t += dtSec;
      if (p.t >= p.life) {
        view.steam.splice(i, 1);
        continue;
      }
      p.wx += p.vx * dtSec;
      p.wy += p.vy * dtSec;
      var frac = p.t / p.life;
      var sp = worldToScreen(p.wx, p.wy);
      ctx.globalAlpha = (1 - frac) * 0.42;
      ctx.fillStyle = '#f2f7f5';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, (p.r + frac * 11) * view.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function loop(ts) {
    var dtSec = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    view.time += dtSec;

    if (view.started) {
      var stepRes = Core.stepWorld(world, dtSec);
      if (stepRes.newlyLocked) {
        dom.hudJunctions.textContent = String(world.junctionsPassed);
      }
    }

    var headPose = Core.sampleTrainPathAt(world, world.trainY);
    view.camX += (headPose.x - view.camX) * Math.min(1, dtSec * 5.2);

    drawBiomeTerrain();
    drawLandmarksBelowTracks();
    drawAllTracks();
    drawTrain();
    if (view.started) {
      updateAndDrawSteam(dtSec);
    }
    drawLandmarksAboveTrain();

    requestAnimationFrame(loop);
  }

  function bindControls() {
    if (dom.btnPickSwipe) {
      dom.btnPickSwipe.addEventListener('click', function () {
        setControlMode('swipe', true);
      });
    }
    if (dom.btnPickTouch) {
      dom.btnPickTouch.addEventListener('click', function () {
        setControlMode('touch', true);
      });
    }
    if (dom.btnModeToggle) {
      dom.btnModeToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        var nextMode = view.controlMode === 'swipe' ? 'touch' : 'swipe';
        setControlMode(nextMode, !view.started);
      });
    }

    dom.canvas.addEventListener('pointerdown', function (e) {
      if (!view.started) return;

      if (view.controlMode === 'touch') {
        var rect = dom.stage.getBoundingClientRect();
        var tappedDir = (e.clientX < rect.left + rect.width * 0.5) ? -1 : 1;
        var active = Core.getActiveJunction(world);
        var nextDir = (active && active.selectedDir === tappedDir) ? 0 : tappedDir;
        applyDirection(nextDir);
        flashTouchSide(tappedDir);
        return;
      }

      view.swipeActive = true;
      view.swipeConsumed = false;
      view.swipePointerId = e.pointerId;
      view.swipeStartX = e.clientX;
      view.swipeStartY = e.clientY;
      try { dom.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    dom.canvas.addEventListener('pointermove', function (e) {
      if (!view.started || view.controlMode !== 'swipe') return;
      if (!view.swipeActive || view.swipeConsumed || e.pointerId !== view.swipePointerId) return;
      var dx = e.clientX - view.swipeStartX;
      var dy = e.clientY - view.swipeStartY;
      var dist = Math.hypot(dx, dy);
      if (dist < 22) return;

      if (Math.abs(dx) >= Math.abs(dy)) {
        applyDirection(dx < 0 ? -1 : 1);
      } else if (dy < -18) {
        applyDirection(0);
      }
      view.swipeConsumed = true;
    });

    function endSwipe(e) {
      if (e.pointerId === view.swipePointerId) {
        view.swipeActive = false;
        view.swipePointerId = null;
      }
    }
    dom.canvas.addEventListener('pointerup', endSwipe);
    dom.canvas.addEventListener('pointercancel', endSwipe);

    // Vertical joystick throttle lever (push UP = faster up to 3x, pull DOWN = slower down to 0.75x)
    if (dom.leverBody) {
      var leverPointerId = null;
      function updateLeverFromClientY(clientY) {
        var rect = dom.leverBody.getBoundingClientRect();
        var pad = 14;
        var travel = Math.max(40, rect.height - pad * 2);
        var fromBottom = (rect.bottom - pad) - clientY;
        var frac = Math.max(0, Math.min(1, fromBottom / travel));
        setSpeedMultiplier(MIN_MULT + frac * (MAX_MULT - MIN_MULT));
      }

      dom.leverBody.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
        leverPointerId = e.pointerId;
        dom.leverBody.classList.add('is-dragging');
        try { dom.leverBody.setPointerCapture(e.pointerId); } catch (_) {}
        updateLeverFromClientY(e.clientY);
      });

      dom.leverBody.addEventListener('pointermove', function (e) {
        if (e.pointerId !== leverPointerId) return;
        e.stopPropagation();
        updateLeverFromClientY(e.clientY);
      });

      function endLeverDrag(e) {
        if (e.pointerId !== leverPointerId) return;
        leverPointerId = null;
        dom.leverBody.classList.remove('is-dragging');
      }
      dom.leverBody.addEventListener('pointerup', endLeverDrag);
      dom.leverBody.addEventListener('pointercancel', endLeverDrag);
    }
    if (dom.throttleDock) {
      dom.throttleDock.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      dom.throttleDock.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true });
    }

    window.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') applyDirection(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') applyDirection(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') applyDirection(0);
    });

    dom.btnClose.addEventListener('click', function () {
      window.location.href = '../../index.html#rc-games';
    });

    dom.btnFullscreen.addEventListener('click', function () {
      var doc = document;
      var el = document.documentElement;
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el.requestFullscreen) el.requestFullscreen().catch(function () {});
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (doc.exitFullscreen) doc.exitFullscreen().catch(function () {});
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      }
    });

    document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });

    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvas, 120);
    });
  }

  function init() {
    resizeCanvas();
    bindControls();
    setSpeedMultiplier(1);
    lastTs = performance.now();
    requestAnimationFrame(loop);
  }

  init();
})();
