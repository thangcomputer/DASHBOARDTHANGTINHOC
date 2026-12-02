/**
 * Hệ thống 3 âm thanh thông báo Giọt Nước tổng hợp bằng Web Audio API cho riêng tài khoản DewSkill.
 * Không cần tải file âm thanh ngoài, tự mở khóa AudioContext an toàn nếu đang suspended.
 */

export const DEW_NOTIF_SOUND_ID_KEY = 'dew_notif_sound_id';
export const DEW_NOTIF_SOUND_ENABLED_KEY = 'dew_notif_sound_enabled';
export const DEW_NOTIF_SOUND_CHANGED_EVENT = 'dew:notif-sound-changed';
export const DEFAULT_DEW_NOTIF_SOUND_ID = 'dew_double';

export const DEW_NOTIFICATION_SOUNDS = Object.freeze([
  {
    id: 'dew_pure',
    name: 'Giọt Sương Mai',
    description: 'Thanh, gọn, nhẹ nhàng',
    isDefault: false,
  },
  {
    id: 'dew_double',
    name: 'Giọt Nước Kép',
    description: 'Vui tai kiểu "tinh-tong"',
    isDefault: true,
  },
  {
    id: 'dew_crystal',
    name: 'Bong Bóng Pha Lê',
    description: 'Trong trẻo, nổi bật',
    isDefault: false,
  },
]);

const VALID_SOUND_IDS = new Set(DEW_NOTIFICATION_SOUNDS.map((item) => item.id));

let sharedAudioCtx = null;
let lastAutoPlayAt = 0;

function normalizeSoundId(raw) {
  const id = String(raw || '').trim();
  return VALID_SOUND_IDS.has(id) ? id : DEFAULT_DEW_NOTIF_SOUND_ID;
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function getSelectedNotifSoundId() {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_DEW_NOTIF_SOUND_ID;
    const saved = localStorage.getItem(DEW_NOTIF_SOUND_ID_KEY);
    return normalizeSoundId(saved);
  } catch {
    return DEFAULT_DEW_NOTIF_SOUND_ID;
  }
}

export function setSelectedNotifSoundId(id) {
  const normalized = normalizeSoundId(id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEW_NOTIF_SOUND_ID_KEY, normalized);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dew:notif-sound-changed', { detail: { soundId: normalized } }));
    }
  } catch {
    /* ignore storage error */
  }
  return normalized;
}

export function isNotifSoundEnabled() {
  try {
    if (typeof localStorage === 'undefined') return true;
    const saved = localStorage.getItem(DEW_NOTIF_SOUND_ENABLED_KEY);
    if (saved === null) return true;
    return saved !== 'false' && saved !== '0';
  } catch {
    return true;
  }
}

export function setNotifSoundEnabled(enabled) {
  const next = Boolean(enabled);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEW_NOTIF_SOUND_ENABLED_KEY, next ? 'true' : 'false');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dew:notif-sound-changed', { detail: { enabled: next } }));
    }
  } catch {
    /* ignore storage error */
  }
  return next;
}

function schedulePitchDrop(ctx, startAt, startFreq, endFreq, sweepSec, peakGain, fadeEndSec) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, startAt);
  osc.frequency.exponentialRampToValueAtTime(endFreq, startAt + sweepSec);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + fadeEndSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + fadeEndSec + 0.015);
}

function scheduleCrystalHarmonic(ctx, startAt, freq, peakGain, fadeSec) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + fadeSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + fadeSec + 0.015);
}

function renderSound(ctx, soundId) {
  const base = ctx.currentTime + 0.004;

  if (soundId === 'dew_pure') {
    // 1 tiếng giọt nước tinh khiết: 480Hz -> 1150Hz trong 0.09s, gain 0.18, tắt êm ở 0.13s
    schedulePitchDrop(ctx, base, 480, 1150, 0.09, 0.18, 0.13);
    return;
  }

  if (soundId === 'dew_crystal') {
    // Giọt nước chính (t=0s): 580Hz -> 1380Hz trong 0.09s (gain 0.16)
    // Hòa âm pha lê (t=0.06s): 1760Hz (A6), gain 0.09 tắt dần êm ái trong 0.22s
    schedulePitchDrop(ctx, base, 580, 1380, 0.09, 0.16, 0.125);
    scheduleCrystalHarmonic(ctx, base + 0.06, 1760, 0.09, 0.22);
    return;
  }

  // Mặc định: dew_double ("Giọt Nước Kép" - vui tai kiểu "tinh-tong")
  // Nhịp 1 (t=0s): 520Hz -> 1080Hz trong 0.08s (gain 0.16)
  // Nhịp 2 (t=0.095s): 680Hz -> 1420Hz trong 0.10s (gain 0.18)
  schedulePitchDrop(ctx, base, 520, 1080, 0.08, 0.16, 0.115);
  schedulePitchDrop(ctx, base + 0.095, 680, 1420, 0.10, 0.18, 0.14);
}

/**
 * Phát âm thanh giọt nước DewSkill.
 * - Khi không truyền overrideId: kiểm tra isNotifSoundEnabled() và chống dội 450ms.
 * - Khi truyền overrideId (bấm nghe thử): phát ngay âm thanh được chọn.
 */
export function playDewNotificationSound(overrideId) {
  try {
    const isPreview = Boolean(overrideId);
    if (!isPreview) {
      if (!isNotifSoundEnabled()) return false;
      const now = Date.now();
      if (now - lastAutoPlayAt < 450) return false;
      lastAutoPlayAt = now;
    }

    const soundId = isPreview ? normalizeSoundId(overrideId) : getSelectedNotifSoundId();
    const ctx = getAudioContext();
    if (!ctx) return false;

    const trigger = () => {
      try {
        renderSound(ctx, soundId);
      } catch {
        /* ignore Web Audio schedule errors */
      }
    };

    if (ctx.state === 'suspended') {
      const resumePromise = ctx.resume();
      if (resumePromise && typeof resumePromise.then === 'function') {
        resumePromise.then(trigger).catch(() => {});
      } else {
        trigger();
      }
    } else {
      trigger();
    }
    return true;
  } catch {
    return false;
  }
}
