(function (root) {
  'use strict';

  const STORAGE_KEY = 'seven-steps-muted';
  const BGM_SOURCES = {
    menu: '../7-steps-assets/audio/menu-bgm.mp3',
    game: '../7-steps-assets/audio/game-bgm.mp3'
  };
  const BGM_VOLUME = {
    menu: 0.34,
    game: 0.36
  };
  const CROSSFADE_SECONDS = 0.85;

  let ctx = null;
  let muted = false;
  let unlocked = false;
  let desiredTrack = null; // 'menu' | 'game' | null
  let ducked = false;
  let isHidden = false;

  const tracks = {
    menu: { el: null, source: null, gain: null, fadeRaf: 0 },
    game: { el: null, source: null, gain: null, fadeRaf: 0 }
  };

  try {
    muted = root.localStorage && root.localStorage.getItem(STORAGE_KEY) === '1';
  } catch (_) {
    muted = false;
  }

  function ensureContext() {
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function ensureTrack(name) {
    const t = tracks[name];
    if (!t || !BGM_SOURCES[name]) return null;
    if (!t.el && typeof Audio === 'function') {
      const el = new Audio(BGM_SOURCES[name]);
      el.loop = true;
      el.preload = 'auto';
      el.playsInline = true;
      el.volume = 1;
      t.el = el;
    }
    // Wire through Web Audio GainNode so smooth crossfades work on iPhone Safari too!
    if (t.el && !t.gain && ctx) {
      try {
        t.source = ctx.createMediaElementSource(t.el);
        t.gain = ctx.createGain();
        t.gain.gain.value = 0.0001;
        t.source.connect(t.gain);
        t.gain.connect(ctx.destination);
      } catch (_) {
        t.gain = null;
        t.el.volume = 0;
      }
    }
    return t;
  }

  function rampTrackVolume(name, targetVol, durationSec, pauseWhenZero) {
    const t = tracks[name];
    if (!t || !t.el) return;

    if (t.fadeRaf) {
      cancelAnimationFrame(t.fadeRaf);
      t.fadeRaf = 0;
    }

    const dur = Math.max(0.05, durationSec || CROSSFADE_SECONDS);

    // Preferred path: hardware-accurate Web Audio GainNode ramp (works on iPhone, Android & Windows)
    if (t.gain && ctx) {
      const now = ctx.currentTime;
      const g = t.gain.gain;
      const currentVal = Math.max(0.0001, g.value);
      g.cancelScheduledValues(now);
      g.setValueAtTime(currentVal, now);
      if (targetVol <= 0.0005) {
        g.linearRampToValueAtTime(0.0001, now + dur);
        if (pauseWhenZero) {
          const elRef = t.el;
          window.setTimeout(() => {
            if (desiredTrack !== name || muted || isHidden) {
              try { elRef.pause(); } catch (_) {}
            }
          }, Math.round(dur * 1000) + 60);
        }
      } else {
        g.linearRampToValueAtTime(targetVol, now + dur);
      }
      return;
    }

    // Fallback path: rAF volume ramp for environments without MediaElementAudioSourceNode
    const startVol = t.el.volume;
    const startMs = performance.now();
    const durMs = dur * 1000;
    const step = (nowMs) => {
      const p = Math.min(1, (nowMs - startMs) / durMs);
      const eased = p * (2 - p);
      try {
        t.el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * eased));
      } catch (_) {}
      if (p < 1) {
        t.fadeRaf = requestAnimationFrame(step);
      } else {
        t.fadeRaf = 0;
        if (pauseWhenZero && targetVol <= 0.001) {
          try { t.el.pause(); } catch (_) {}
        }
      }
    };
    t.fadeRaf = requestAnimationFrame(step);
  }

  function applyBgmState(fadeDurationSec) {
    const dur = fadeDurationSec !== undefined ? fadeDurationSec : CROSSFADE_SECONDS;
    const names = ['menu', 'game'];

    if (muted || isHidden || !desiredTrack) {
      names.forEach((n) => {
        if (tracks[n].el && !tracks[n].el.paused) {
          rampTrackVolume(n, 0, Math.min(0.35, dur), true);
        }
      });
      return;
    }

    const active = ensureTrack(desiredTrack);
    if (!active || !active.el) return;

    const otherName = desiredTrack === 'menu' ? 'game' : 'menu';
    const other = tracks[otherName];
    if (other && other.el && !other.el.paused) {
      rampTrackVolume(otherName, 0, dur, true);
    }

    const baseVol = BGM_VOLUME[desiredTrack] || 0.34;
    const targetVol = ducked ? baseVol * 0.32 : baseVol;

    if (active.el.paused) {
      if (active.gain && ctx) {
        active.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      } else {
        try { active.el.volume = 0; } catch (_) {}
      }
      const playPromise = active.el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(() => {
          rampTrackVolume(desiredTrack, targetVol, dur, false);
        }).catch(() => {
          // Re-arm gesture unlock if browser autoplay policy blocked playback
          armFirstGesture();
        });
      } else {
        rampTrackVolume(desiredTrack, targetVol, dur, false);
      }
    } else {
      rampTrackVolume(desiredTrack, targetVol, dur, false);
    }
  }

  function setBgm(trackName) {
    if (trackName !== 'menu' && trackName !== 'game' && trackName !== null) return;
    if (desiredTrack === trackName) {
      // Ensure playing if already unlocked
      if (unlocked && !muted && !isHidden && trackName) {
        const t = tracks[trackName];
        if (!t.el || t.el.paused) applyBgmState(CROSSFADE_SECONDS);
      }
      return;
    }
    desiredTrack = trackName;
    if (unlocked) {
      ensureContext();
      applyBgmState(CROSSFADE_SECONDS);
    }
  }

  function setBgmDucked(isDucked) {
    ducked = Boolean(isDucked);
    if (unlocked && desiredTrack) {
      applyBgmState(0.32);
    }
  }

  function unlock() {
    const c = ensureContext();
    unlocked = true;
    if (c) {
      try {
        const osc = c.createOscillator();
        const gain = c.createGain();
        gain.gain.value = 0.0001;
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start();
        osc.stop(c.currentTime + 0.01);
      } catch (_) {}
    }
    if (desiredTrack && !muted && !isHidden) {
      applyBgmState(0.7);
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    try {
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
      }
    } catch (_) {}
    if (!muted && unlocked) {
      ensureContext();
    }
    applyBgmState(0.3);
    return muted;
  }

  function isMuted() {
    return muted;
  }

  // Auto-unlock on first user gesture anywhere so Menu BGM starts seamlessly
  let gestureArmed = false;
  function onFirstGesture() {
    gestureArmed = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', onFirstGesture, true);
      document.removeEventListener('touchstart', onFirstGesture, true);
      document.removeEventListener('keydown', onFirstGesture, true);
    }
    unlock();
  }

  function armFirstGesture() {
    if (gestureArmed || typeof document === 'undefined') return;
    gestureArmed = true;
    document.addEventListener('pointerdown', onFirstGesture, true);
    document.addEventListener('touchstart', onFirstGesture, true);
    document.addEventListener('keydown', onFirstGesture, true);
  }

  if (typeof document !== 'undefined') {
    armFirstGesture();

    document.addEventListener('visibilitychange', () => {
      isHidden = document.hidden;
      applyBgmState(0.25);
    });
  }

  function playTone(freq, duration, type, volume, startOffset, endFreq) {
    if (muted) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + (startOffset || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoiseBurst(duration, filterFreq, volume, startOffset) {
    if (muted) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + (startOffset || 0);
    const sampleCount = Math.max(1, Math.floor(c.sampleRate * duration));
    const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.45));
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 900, now);
    filter.Q.value = 1.4;
    const gain = c.createGain();
    gain.gain.setValueAtTime(volume || 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
  }

  function playTap() {
    playTone(520, 0.065, 'triangle', 0.1, 0, 680);
  }

  function playPickup() {
    playTone(340, 0.08, 'sine', 0.1, 0, 520);
  }

  function playPlaceCorrect(stepCount) {
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99];
    const base = scale[Math.min(scale.length - 1, Math.max(0, (stepCount || 1) - 1))];
    playTone(150, 0.11, 'sine', 0.16, 0, 88);
    playNoiseBurst(0.14, 1400, 0.08, 0.02);
    playTone(base, 0.22, 'triangle', 0.16, 0.03);
    playTone(base * 1.5, 0.26, 'sine', 0.11, 0.09);
  }

  function playStoneCrack() {
    playNoiseBurst(0.16, 480, 0.14, 0);
    playTone(135, 0.24, 'sawtooth', 0.1, 0.02, 85);
    playNoiseBurst(0.12, 950, 0.12, 0.18);
  }

  function playBubbles() {
    const offsets = [0, 0.16, 0.34, 0.52, 0.72];
    const freqs = [320, 410, 360, 480, 540];
    offsets.forEach((off, i) => {
      playTone(freqs[i], 0.09, 'sine', 0.085, off, freqs[i] * 1.65);
    });
  }

  function playWrong() {
    playNoiseBurst(0.32, 720, 0.22, 0);
    playNoiseBurst(0.24, 1500, 0.12, 0.06);
    playTone(210, 0.28, 'sawtooth', 0.12, 0.04, 105);
    playTone(155, 0.38, 'sawtooth', 0.11, 0.2, 76);
  }

  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, 0.28, 'triangle', 0.15, idx * 0.1);
      playTone(n * 0.5, 0.32, 'sine', 0.09, idx * 0.1);
    });
    playTone(1046.5, 0.55, 'triangle', 0.16, 0.45);
    playTone(1318.5, 0.55, 'sine', 0.11, 0.48);
  }

  function playTick() {
    playTone(880, 0.045, 'square', 0.04, 0, 740);
  }

  root.SevenStepsAudio = {
    unlock,
    setMuted,
    isMuted,
    setBgm,
    setBgmDucked,
    playTap,
    playPickup,
    playPlaceCorrect,
    playStoneCrack,
    playBubbles,
    playWrong,
    playWin,
    playTick
  };
})(typeof window !== 'undefined' ? window : globalThis);
