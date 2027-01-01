import { createHapticGate } from '../../../shared/feedback/hapticGate.mjs';
import { comboHapticEvents, comboVibratePattern } from '../../../shared/dailyPractice/comboCelebration.mjs';

export const DEW_HAPTICS_ENABLED_KEY = 'dew_haptics_enabled';
export const DEW_HAPTICS_CHANGED_EVENT = 'dew:haptics-enabled-changed';

export const DEW_HAPTIC_PATTERNS = {
  tap: [10],
  correct: [14, 38, 22],
  combo: [14, 30, 16, 30, 28],
  wrong: [32],
  complete: [18, 40, 22, 40, 35],
  combo3: comboVibratePattern(3),
  combo5: comboVibratePattern(5),
  combo10: comboVibratePattern(10),
};

export function isHapticsEnabled() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    return window.localStorage.getItem(DEW_HAPTICS_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled) {
  const next = Boolean(enabled);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DEW_HAPTICS_ENABLED_KEY, next ? 'true' : 'false');
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEW_HAPTICS_CHANGED_EVENT, { detail: { enabled: next } }));
    }
  } catch {
    // ignore event errors
  }
  return next;
}

export function toggleHapticsEnabled() {
  const next = setHapticsEnabled(!isHapticsEnabled());
  if (next) triggerDewHaptic('tap');
  return next;
}

const vibrates = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

const COMBO_TIER_OF = { combo3: 3, combo5: 5, combo10: 10 };

/** Rung thật: ưu tiên Haptics của Capacitor, sau đó tới lệnh rung của trình duyệt. */
function fireHaptic(type) {
  try {
    const capHaptics = window.Capacitor?.Plugins?.Haptics;
    if (COMBO_TIER_OF[type] && typeof capHaptics?.impact === 'function') {
      comboHapticEvents(COMBO_TIER_OF[type]).forEach(({ at, power }) => window.setTimeout(() => {
        void Promise.resolve(capHaptics.impact({ style: power.toUpperCase() })).catch(() => {});
      }, at));
    } else if (type === 'tap' && typeof capHaptics?.impact === 'function') {
      void Promise.resolve(capHaptics.impact({ style: 'LIGHT' })).catch(() => {});
    } else if (type !== 'tap' && typeof capHaptics?.notification === 'function') {
      const style = type === 'wrong' ? 'WARNING' : 'SUCCESS';
      void Promise.resolve(capHaptics.notification({ type: style })).catch(() => {});
    } else if (vibrates()) {
      navigator.vibrate(DEW_HAPTIC_PATTERNS[type]);
    }
  } catch {
    // thiết bị không hỗ trợ rung
  }
}

const requestHaptic = createHapticGate(fireHaptic);

/**
 * Cửa rung duy nhất của web: nhiều nơi cùng gọi cho một thao tác thì chỉ rung một lần.
 * Trả về false khi đang tắt rung hoặc thiết bị không hỗ trợ (ví dụ Safari trên iPhone).
 */
export function triggerDewHaptic(type = 'tap') {
  if (typeof window === 'undefined' || !isHapticsEnabled()) return false;
  if (!window.Capacitor?.Plugins?.Haptics && !vibrates()) return false;
  requestHaptic(DEW_HAPTIC_PATTERNS[type] ? type : 'tap');
  return true;
}
