/**
 * Bộ máy âm dùng chung cho mọi hiệu ứng trên web: một AudioContext, một mức âm lượng.
 * Không gồm chuông cuộc gọi và cảnh báo phòng thi (luôn phát ở mức riêng để không bị bỏ lỡ).
 */
import { DEFAULT_EFFECT_VOLUME, normalizeEffectVolume } from '../../../shared/feedback/effectVolume.mjs';

export const EFFECT_VOLUME_STORAGE_KEY = 'thvp_effect_volume';
export const EFFECT_VOLUME_CHANGED_EVENT = 'thvp-effect-volume-changed';

let audioCtx = null;
let effectOutput = null;
let memoryVolume = DEFAULT_EFFECT_VOLUME;

export function getEffectVolume() {
  try {
    if (typeof localStorage === 'undefined') return memoryVolume;
    const saved = localStorage.getItem(EFFECT_VOLUME_STORAGE_KEY);
    return saved === null ? memoryVolume : normalizeEffectVolume(saved);
  } catch {
    return memoryVolume;
  }
}

/** Hệ số 0..1 để nhân vào âm lượng của từng tiếng. */
export const getEffectGain = () => getEffectVolume() / 100;

export function setEffectVolume(level) {
  const next = normalizeEffectVolume(level);
  memoryVolume = next;
  try {
    localStorage.setItem(EFFECT_VOLUME_STORAGE_KEY, String(next));
  } catch {
    /* ignore storage error */
  }
  if (effectOutput) effectOutput.gain.value = next / 100;
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(EFFECT_VOLUME_CHANGED_EVENT, { detail: { volume: next } }));
  }
  return next;
}

const hasUserGesture = () => (
  typeof navigator === 'undefined' || !navigator.userActivation || navigator.userActivation.hasBeenActive
);

/** Lấy AudioContext chung; trả null khi trình duyệt không hỗ trợ hoặc người dùng chưa chạm vào trang. */
export function getAudioContext({ requireGesture = true } = {}) {
  try {
    if (typeof window === 'undefined') return null;
    if (requireGesture && !hasUserGesture()) return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      audioCtx = new AudioCtor();
      effectOutput = null;
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/** Như getAudioContext, đồng thời đánh thức context đang bị trình duyệt tạm ngưng. */
export function resumeAudioContext() {
  const ctx = getAudioContext();
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

/** Đầu ra của mọi hiệu ứng: nối vào đây thay cho ctx.destination để theo đúng âm lượng đã chọn. */
export function getEffectOutput(ctx) {
  if (ctx !== audioCtx) return ctx.destination;
  if (!effectOutput) {
    effectOutput = ctx.createGain();
    effectOutput.connect(ctx.destination);
  }
  effectOutput.gain.value = getEffectGain();
  return effectOutput;
}
