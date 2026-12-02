import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter, Platform, Vibration } from 'react-native';

export const DEW_HAPTICS_ENABLED_KEY = 'dew_haptics_enabled';
export const DEW_HAPTICS_CHANGED_EVENT = 'mobile:dew-haptics-changed';

export type DewHapticType = 'tap' | 'correct' | 'combo' | 'wrong' | 'complete';

export const DEW_HAPTIC_PATTERNS: Record<DewHapticType, number[]> = {
  tap: [10],
  correct: [14, 38, 22],
  combo: [14, 30, 16, 30, 28],
  wrong: [32],
  complete: [18, 40, 22, 40, 35],
};

let hapticsEnabledCache = true;
let hydrated = false;

function hydrateHapticsPreference() {
  if (hydrated) return;
  hydrated = true;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      hapticsEnabledCache = window.localStorage.getItem(DEW_HAPTICS_ENABLED_KEY) !== 'false';
    } catch {
      // ignore
    }
    return;
  }
  void AsyncStorage.getItem(DEW_HAPTICS_ENABLED_KEY)
    .then((val) => {
      if (val !== null && val !== undefined) {
        hapticsEnabledCache = val !== 'false';
        DeviceEventEmitter.emit(DEW_HAPTICS_CHANGED_EVENT);
      }
    })
    .catch(() => {});
}

hydrateHapticsPreference();

export function isHapticsEnabled(): boolean {
  hydrateHapticsPreference();
  return hapticsEnabledCache;
}

export function setHapticsEnabled(enabled: boolean): boolean {
  hapticsEnabledCache = Boolean(enabled);
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DEW_HAPTICS_ENABLED_KEY, hapticsEnabledCache ? 'true' : 'false');
    } catch {
      // ignore
    }
  } else {
    void AsyncStorage.setItem(DEW_HAPTICS_ENABLED_KEY, hapticsEnabledCache ? 'true' : 'false').catch(() => {});
  }
  DeviceEventEmitter.emit(DEW_HAPTICS_CHANGED_EVENT);
  return hapticsEnabledCache;
}

export function toggleHapticsEnabled(): boolean {
  const next = setHapticsEnabled(!isHapticsEnabled());
  if (next) triggerDewHaptic('tap');
  return next;
}

export function triggerDewHaptic(type: DewHapticType = 'tap'): boolean {
  try {
    if (!isHapticsEnabled()) return false;
    const pattern = DEW_HAPTIC_PATTERNS[type] || DEW_HAPTIC_PATTERNS.tap;

    if (Platform.OS === 'web') {
      const capHaptics = (typeof window !== 'undefined'
        ? (window as unknown as { Capacitor?: { Plugins?: { Haptics?: { impact?: (o: { style: string }) => unknown; notification?: (o: { type: string }) => unknown } } } }).Capacitor?.Plugins?.Haptics
        : null);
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
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        return Boolean(navigator.vibrate(pattern));
      }
      return false;
    }

    // Native Android / iOS: React Native Vibration API (Android expects leading 0 delay for patterns)
    if (pattern.length === 1) {
      Vibration.vibrate(pattern[0]);
    } else if (Platform.OS === 'android') {
      Vibration.vibrate([0, ...pattern]);
    } else {
      Vibration.vibrate(pattern[0]);
    }
    return true;
  } catch {
    return false;
  }
}
