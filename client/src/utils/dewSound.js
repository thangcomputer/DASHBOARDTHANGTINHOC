import { isDewSkillAccount } from './dewskillTheme';

export const DEWSKILL_SOUND_MUTE_KEY = 'dewskill_sound_muted';
export const DEWSKILL_SOUND_MUTE_EVENT = 'dewskill-sound-muted-changed';

let dewAudioCtx = null;

export function isDewSoundMuted() {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(DEWSKILL_SOUND_MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function resumeDewAudio() {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return null;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!dewAudioCtx) {
      dewAudioCtx = new AudioCtor();
    }
    if (dewAudioCtx.state === 'suspended') {
      void dewAudioCtx.resume().catch(() => {});
    }
    return dewAudioCtx;
  } catch {
    return null;
  }
}

export function setDewSoundMuted(val) {
  const nextMuted = Boolean(val);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEWSKILL_SOUND_MUTE_KEY, nextMuted ? 'true' : 'false');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEWSKILL_SOUND_MUTE_EVENT, { detail: { muted: nextMuted } }));
    }
    if (!nextMuted) {
      resumeDewAudio();
    }
  } catch {
    /* ignore storage error */
  }
  return nextMuted;
}

export function toggleDewSoundMuted() {
  return setDewSoundMuted(!isDewSoundMuted());
}

function canPlayDewFeedback() {
  return isDewSkillAccount() && !isDewSoundMuted();
}

function vibrateDew(pattern) {
  if (!canPlayDewFeedback() || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      return;
    }
    navigator.vibrate(pattern);
  } catch {
    /* ignore unsupported vibrate */
  }
}

function getReadyCtx() {
  if (!canPlayDewFeedback()) return null;
  return resumeDewAudio();
}

function scheduleSweep(ctx, { fromHz, toHz, at = 0, durationSec = 0.1, type = 'sine', volume = 0.11 }) {
  if (!ctx) return;
  try {
    const startAt = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, startAt);
    if (toHz && toHz !== fromHz) {
      osc.frequency.exponentialRampToValueAtTime(toHz, startAt + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + Math.min(0.012, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.02);
  } catch {
    /* ignore Web Audio scheduling error */
  }
}

export const dewSound = {
  isMuted: isDewSoundMuted,
  setMuted: setDewSoundMuted,
  toggleMuted: toggleDewSoundMuted,
  tap() {
    const ctx = getReadyCtx();
    scheduleSweep(ctx, { fromHz: 520, toHz: 780, durationSec: 0.075, type: 'sine', volume: 0.1 });
  },
  popup() {
    const ctx = getReadyCtx();
    scheduleSweep(ctx, { fromHz: 380, toHz: 660, durationSec: 0.11, type: 'sine', volume: 0.09 });
  },
  correct() {
    vibrateDew(35);
    const ctx = getReadyCtx();
    scheduleSweep(ctx, { fromHz: 523, toHz: 659, at: 0, durationSec: 0.095, type: 'sine', volume: 0.12 });
    scheduleSweep(ctx, { fromHz: 784, toHz: 1046, at: 0.095, durationSec: 0.16, type: 'sine', volume: 0.13 });
  },
  wrong() {
    vibrateDew([30, 40, 30]);
    const ctx = getReadyCtx();
    scheduleSweep(ctx, { fromHz: 310, toHz: 240, at: 0, durationSec: 0.12, type: 'triangle', volume: 0.09 });
    scheduleSweep(ctx, { fromHz: 240, toHz: 185, at: 0.12, durationSec: 0.17, type: 'triangle', volume: 0.085 });
  },
  complete() {
    vibrateDew(35);
    const ctx = getReadyCtx();
    [523, 659, 784, 1046].forEach((freq, idx) => {
      scheduleSweep(ctx, {
        fromHz: freq,
        toHz: freq,
        at: idx * 0.09,
        durationSec: idx === 3 ? 0.28 : 0.18,
        type: 'sine',
        volume: 0.12,
      });
    });
  },
  victory() {
    vibrateDew([25, 35, 45]);
    const ctx = getReadyCtx();
    [523, 659, 784, 1046, 1319].forEach((freq, idx) => {
      scheduleSweep(ctx, {
        fromHz: freq,
        toHz: freq,
        at: idx * 0.085,
        durationSec: idx === 4 ? 0.34 : 0.18,
        type: 'triangle',
        volume: 0.14,
      });
    });
  },
  sad() {
    vibrateDew([35, 45, 45]);
    const ctx = getReadyCtx();
    scheduleSweep(ctx, { fromHz: 392, toHz: 370, at: 0, durationSec: 0.22, type: 'sine', volume: 0.13 });
    scheduleSweep(ctx, { fromHz: 349, toHz: 330, at: 0.22, durationSec: 0.24, type: 'sine', volume: 0.13 });
    scheduleSweep(ctx, { fromHz: 311, toHz: 247, at: 0.46, durationSec: 0.42, type: 'triangle', volume: 0.12 });
  },
};

export default dewSound;
