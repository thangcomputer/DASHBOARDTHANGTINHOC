export const DEW_HAPTICS_ENABLED_KEY = 'dew_haptics_enabled';
export const DEW_HAPTICS_CHANGED_EVENT = 'dew:haptics-enabled-changed';

export const DEW_HAPTIC_PATTERNS = {
  tap: [10],
  correct: [14, 38, 22],
  combo: [14, 30, 16, 30, 28],
  wrong: [32],
  complete: [18, 40, 22, 40, 35],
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

/**
 * Kích hoạt rung phản hồi kiểu Duolingo (tự ưu tiên Native Capacitor Haptics -> Web Vibration API).
 * Luôn bọc try/catch an toàn tuyệt đối cho mọi trình duyệt.
 */
export function triggerDewHaptic(type = 'tap') {
  try {
    if (!isHapticsEnabled()) return false;
    if (typeof window === 'undefined') return false;

    const pattern = DEW_HAPTIC_PATTERNS[type] || DEW_HAPTIC_PATTERNS.tap;

    // 1. Ưu tiên Capacitor Native Haptics nếu app được bọc Capacitor
    const capHaptics = window?.Capacitor?.Plugins?.Haptics;
    if (capHaptics) {
      if (type === 'tap' && typeof capHaptics.impact === 'function') {
        void Promise.resolve(capHaptics.impact({ style: 'LIGHT' })).catch(() => {});
        return true;
      }
      if ((type === 'correct' || type === 'combo' || type === 'complete') && typeof capHaptics.notification === 'function') {
        void Promise.resolve(capHaptics.notification({ type: 'SUCCESS' })).catch(() => {});
        return true;
      }
      if (type === 'wrong' && typeof capHaptics.notification === 'function') {
        void Promise.resolve(capHaptics.notification({ type: 'WARNING' })).catch(() => {});
        return true;
      }
    }

    // 2. Fallback chuẩn Web Vibration API (Android / PWA / Mobile browsers)
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      return Boolean(navigator.vibrate(pattern));
    }

    return false;
  } catch {
    return false;
  }
}
