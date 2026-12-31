import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, Animated } from 'react-native';

/**
 * Một nơi quyết định có giảm chuyển động hay không: cài đặt của thiết bị hoặc công tắc trong app.
 * reactNativeTranslated.ts gắn motionAwareAnimated vào Animated của cả app, nên từng màn hình không phải tự xử lý.
 */
const REDUCE_MOTION_KEY = 'mobile_reduce_motion';

let deviceReduces = false;
let chosen = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export const deviceReducesMotion = () => deviceReduces;
export const prefersReducedMotion = () => deviceReduces || chosen;

export function setReduceMotionChosen(next: boolean) {
  chosen = next;
  notify();
  void AsyncStorage.setItem(REDUCE_MOTION_KEY, String(next)).catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, prefersReducedMotion, prefersReducedMotion);
}

const setDeviceReduces = (value: boolean) => {
  deviceReduces = Boolean(value);
  notify();
};

void AsyncStorage.getItem(REDUCE_MOTION_KEY)
  .then((saved) => {
    if (saved === null) return;
    chosen = saved === 'true';
    notify();
  })
  .catch(() => {});
void AccessibilityInfo.isReduceMotionEnabled().then(setDeviceReduces).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', setDeviceReduces);

/** Nhảy thẳng tới trạng thái cuối nhưng vẫn báo xong đúng lúc cũ, để các bước tự đóng không chạy sớm. */
const snap = (
  value: Animated.Value | Animated.ValueXY,
  config: Animated.TimingAnimationConfig,
  holdMs: number,
) => Animated.sequence([Animated.timing(value, { ...config, duration: 0 }), Animated.delay(holdMs)]);

export const motionAwareAnimated = {
  timing(value: Animated.Value | Animated.ValueXY, config: Animated.TimingAnimationConfig) {
    return prefersReducedMotion()
      ? snap(value, config, config.duration ?? 500)
      : Animated.timing(value, config);
  },
  spring(value: Animated.Value | Animated.ValueXY, config: Animated.SpringAnimationConfig) {
    if (!prefersReducedMotion()) return Animated.spring(value, config);
    const { toValue, delay, useNativeDriver } = config;
    return snap(value, { toValue, delay, useNativeDriver }, 0);
  },
  /** Hiệu ứng lặp vô hạn (nhấp nháy, trôi, sóng) đứng yên khi giảm chuyển động. */
  loop(animation: Animated.CompositeAnimation, config?: Parameters<typeof Animated.loop>[1]): Animated.CompositeAnimation {
    const running = Animated.loop(animation, config);
    if (config?.iterations !== undefined && config.iterations >= 0) return running;
    return {
      ...running,
      start: (callback) => {
        if (!prefersReducedMotion()) running.start(callback);
      },
    };
  },
};
