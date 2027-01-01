import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter, Platform, Vibration } from 'react-native';
import { createHapticGate } from '../../../shared/feedback/hapticGate.mjs';
import { comboHapticEvents, comboVibratePattern } from '../../../shared/dailyPractice/comboCelebration.mjs';

export const DEW_HAPTICS_ENABLED_KEY = 'dew_haptics_enabled';
export const DEW_HAPTICS_CHANGED_EVENT = 'mobile:dew-haptics-changed';

export type DewHapticType =
  | 'selection'
  | 'tap'
  | 'medium'
  | 'correct'
  | 'combo'
  | 'combo3'
  | 'combo5'
  | 'combo10'
  | 'wrong'
  | 'complete'
  | 'celebration';

export const DEW_HAPTIC_PATTERNS: Record<DewHapticType, number[]> = {
  selection: [6],
  tap: [10],
  medium: [16],
  correct: [14, 38, 22],
  combo: [14, 30, 16, 30, 28],
  combo3: comboVibratePattern(3),
  combo5: comboVibratePattern(5),
  combo10: comboVibratePattern(10),
  wrong: [32],
  complete: [18, 40, 22, 40, 35],
  celebration: [18, 40, 22, 40, 35],
};

const COMBO_TIER_OF: Partial<Record<DewHapticType, number>> = { combo3: 3, combo5: 5, combo10: 10 };

type ExpoHapticsModule = {
  selectionAsync?: () => Promise<void>;
  impactAsync?: (style: unknown) => Promise<void>;
  notificationAsync?: (type: unknown) => Promise<void>;
  ImpactFeedbackStyle?: {
    Light?: unknown;
    Medium?: unknown;
    Heavy?: unknown;
    Soft?: unknown;
    Rigid?: unknown;
  };
  NotificationFeedbackType?: {
    Success?: unknown;
    Warning?: unknown;
    Error?: unknown;
  };
};

let expoHapticsCache: ExpoHapticsModule | null | undefined;
function getExpoHaptics(): ExpoHapticsModule | null {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  if (expoHapticsCache !== undefined) return expoHapticsCache;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-haptics') as ExpoHapticsModule;
    expoHapticsCache = mod || null;
  } catch {
    expoHapticsCache = null;
  }
  return expoHapticsCache;
}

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

function triggerNativeExpoHaptics(haptics: ExpoHapticsModule, type: DewHapticType): boolean {
  const impact = haptics.impactAsync;
  const notify = haptics.notificationAsync;
  const ImpactStyle = haptics.ImpactFeedbackStyle || {};
  const NotifyType = haptics.NotificationFeedbackType || {};

  const comboTier = COMBO_TIER_OF[type];
  if (comboTier && typeof impact === 'function') {
    const styles = { light: ImpactStyle.Light ?? 'light', medium: ImpactStyle.Medium ?? 'medium', heavy: ImpactStyle.Heavy ?? 'heavy' };
    comboHapticEvents(comboTier).forEach(({ at, power }) => setTimeout(() => {
      void impact(styles[power as keyof typeof styles]).catch(() => {});
    }, at));
    return true;
  }
  if (type === 'selection' && typeof haptics.selectionAsync === 'function') {
    void haptics.selectionAsync().catch(() => {});
    return true;
  }
  if (type === 'tap' && typeof impact === 'function') {
    void impact(ImpactStyle.Light ?? 'light').catch(() => {});
    return true;
  }
  if (type === 'medium' && typeof impact === 'function') {
    void impact(ImpactStyle.Medium ?? 'medium').catch(() => {});
    return true;
  }
  if (type === 'correct' && typeof notify === 'function') {
    void notify(NotifyType.Success ?? 'success').catch(() => {});
    return true;
  }
  if (type === 'wrong' && typeof notify === 'function') {
    void notify(NotifyType.Error ?? 'error').catch(() => {});
    return true;
  }
  if (type === 'combo' && typeof impact === 'function') {
    void impact(ImpactStyle.Medium ?? 'medium').catch(() => {});
    setTimeout(() => {
      void impact(ImpactStyle.Heavy ?? 'heavy').catch(() => {});
    }, 70);
    return true;
  }
  if ((type === 'complete' || type === 'celebration') && typeof impact === 'function' && typeof notify === 'function') {
    void impact(ImpactStyle.Light ?? 'light').catch(() => {});
    setTimeout(() => {
      void impact(ImpactStyle.Medium ?? 'medium').catch(() => {});
    }, 85);
    setTimeout(() => {
      void notify(NotifyType.Success ?? 'success').catch(() => {});
    }, 180);
    return true;
  }
  return false;
}

function fireHaptic(type: DewHapticType): boolean {
  try {
    const pattern = DEW_HAPTIC_PATTERNS[type] || DEW_HAPTIC_PATTERNS.tap;

    if (Platform.OS === 'web') {
      const capHaptics = (typeof window !== 'undefined'
        ? (window as unknown as { Capacitor?: { Plugins?: { Haptics?: { impact?: (o: { style: string }) => unknown; notification?: (o: { type: string }) => unknown } } } }).Capacitor?.Plugins?.Haptics
        : null);
      if (capHaptics) {
        if ((type === 'tap' || type === 'selection' || type === 'medium') && typeof capHaptics.impact === 'function') {
          void Promise.resolve(capHaptics.impact({ style: type === 'medium' ? 'MEDIUM' : 'LIGHT' })).catch(() => {});
          return true;
        }
        if (COMBO_TIER_OF[type] && typeof capHaptics.impact === 'function') {
          comboHapticEvents(COMBO_TIER_OF[type]).forEach(({ at, power }) => setTimeout(() => {
            void Promise.resolve(capHaptics.impact?.({ style: power.toUpperCase() })).catch(() => {});
          }, at));
          return true;
        }
        if ((type === 'correct' || type === 'combo' || type === 'complete' || type === 'celebration') && typeof capHaptics.notification === 'function') {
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

    const expoHaptics = getExpoHaptics();
    if (expoHaptics && triggerNativeExpoHaptics(expoHaptics, type)) {
      return true;
    }

    // Fallback when native expo-haptics module is unavailable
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

const requestHaptic = createHapticGate(fireHaptic);

/**
 * Cửa rung duy nhất của app: nhiều nơi cùng gọi cho một thao tác thì chỉ rung một lần.
 * Theo công tắc Rung phản hồi, không phụ thuộc nút tắt âm.
 */
export function triggerDewHaptic(type: DewHapticType = 'tap') {
  if (isHapticsEnabled()) requestHaptic(type);
}
