const AUDIO_BASE = '../wanted-assets/audio';
const BGM_VOLUME = 0.42;
const CROSSFADE_MS = 650;

export function createAudioManager() {
  let ctx = null;
  let muted = false;
  let unlocked = false;
  let desiredTrack = 'menu';
  let activeTrackName = null;
  let fadeRaf = null;

  const bgmTracks = {
    menu: createLoopAudio(`${AUDIO_BASE}/Menu%20BGM.mp3`),
    game: createLoopAudio(`${AUDIO_BASE}/Game%20BGM.mp3`)
  };

  const sfxFiles = {
    win: createSfxAudio(`${AUDIO_BASE}/Game%20Win.mp3`, 0.72),
    lose: createSfxAudio(`${AUDIO_BASE}/Game%20Lose.mp3`, 0.72)
  };

  function createLoopAudio(src) {
    const a = new Audio(src);
    a.loop = true;
    a.preload = 'auto';
    a.volume = 0;
    return a;
  }

  function createSfxAudio(src, vol) {
    const a = new Audio(src);
    a.preload = 'auto';
    a.volume = vol;
    return a;
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function stopFade() {
    if (fadeRaf !== null) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = null;
    }
  }

  function crossfadeTo(nextName) {
    stopFade();
    const targetVol = muted ? 0 : BGM_VOLUME;
    const incoming = nextName ? bgmTracks[nextName] : null;
    const outgoingName = activeTrackName && activeTrackName !== nextName ? activeTrackName : null;
    const outgoing = outgoingName ? bgmTracks[outgoingName] : null;

    if (incoming && !muted) {
      if (incoming.paused) {
        incoming.volume = 0;
        incoming.play().catch(() => {});
      }
    }

    const startIn = incoming ? incoming.volume : 0;
    const startOut = outgoing ? outgoing.volume : 0;
    const startTime = performance.now();
    activeTrackName = nextName;

    const step = (now) => {
      const p = Math.min(1, (now - startTime) / CROSSFADE_MS);
      if (incoming) {
        incoming.volume = Math.max(0, Math.min(1, startIn + (targetVol - startIn) * p));
      }
      if (outgoing) {
        outgoing.volume = Math.max(0, Math.min(1, startOut * (1 - p)));
      }
      if (p < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = null;
        if (outgoing) {
          outgoing.pause();
          outgoing.currentTime = 0;
        }
        if (muted && incoming) {
          incoming.pause();
        }
      }
    };
    fadeRaf = requestAnimationFrame(step);
  }

  function setTrack(name) {
    desiredTrack = name;
    if (!unlocked) return;
    if (activeTrackName === name && bgmTracks[name] && !bgmTracks[name].paused && !muted) return;
    crossfadeTo(name);
  }

  function unlock() {
    ensureContext();
    if (!unlocked) {
      unlocked = true;
      if (!muted && desiredTrack) {
        crossfadeTo(desiredTrack);
      }
    }
  }

  function playTone(freq, duration, type = 'triangle', gainPeak = 0.15, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playFileSfx(key) {
    if (muted) return;
    const base = sfxFiles[key];
    if (!base) return;
    try {
      const inst = base.cloneNode();
      inst.volume = base.volume;
      inst.play().catch(() => {});
    } catch (_) {
      base.currentTime = 0;
      base.play().catch(() => {});
    }
  }

  function playSfx(name) {
    if (muted) return;
    if (name === 'win') {
      playFileSfx('win');
    } else if (name === 'wrong' || name === 'timeout') {
      playFileSfx('lose');
    } else if (name === 'click') {
      playTone(540, 0.07, 'triangle', 0.12, 0);
      playTone(720, 0.06, 'sine', 0.09, 0.03);
    } else if (name === 'correct') {
      playTone(170, 0.11, 'sine', 0.18, 0);
      playTone(660, 0.14, 'triangle', 0.14, 0.03);
      playTone(990, 0.22, 'sine', 0.13, 0.09);
    } else if (name === 'binFull') {
      playTone(523.25, 0.14, 'triangle', 0.15, 0);
      playTone(659.25, 0.14, 'triangle', 0.15, 0.08);
      playTone(783.99, 0.18, 'triangle', 0.17, 0.16);
      playTone(1046.5, 0.28, 'sine', 0.17, 0.24);
    }
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      stopFade();
      Object.values(bgmTracks).forEach((t) => {
        t.volume = 0;
        t.pause();
      });
    } else if (unlocked && desiredTrack) {
      crossfadeTo(desiredTrack);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return { unlock, setTrack, playSfx, toggleMute, isMuted };
}
