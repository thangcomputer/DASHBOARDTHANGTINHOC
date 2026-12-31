/** Một nơi quyết định có giảm chuyển động hay không: cài đặt của thiết bị hoặc công tắc trong ứng dụng. */
export const REDUCE_MOTION_STORAGE_KEY = 'thvp_reduce_motion';
export const REDUCE_MOTION_CHANGED_EVENT = 'thvp-reduce-motion-changed';

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
let memoryReduce = false;

export function deviceReducesMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCE_QUERY).matches;
}

export function isReduceMotionChosen() {
  try {
    if (typeof localStorage === 'undefined') return memoryReduce;
    const saved = localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    return saved === null ? memoryReduce : saved === 'true';
  } catch {
    return memoryReduce;
  }
}

export const prefersReducedMotion = () => deviceReducesMotion() || isReduceMotionChosen();

/** CSS đọc thuộc tính này; postcss.config.js tự nhân bản mọi luật prefers-reduced-motion cho nó. */
export function applyReduceMotionAttribute() {
  if (typeof document === 'undefined') return;
  if (isReduceMotionChosen()) document.documentElement.setAttribute('data-reduce-motion', 'true');
  else document.documentElement.removeAttribute('data-reduce-motion');
}

export function setReduceMotionChosen(value) {
  const next = Boolean(value);
  memoryReduce = next;
  try {
    localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(next));
  } catch {
    /* ignore storage error */
  }
  applyReduceMotionAttribute();
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(REDUCE_MOTION_CHANGED_EVENT));
  return next;
}

export function subscribeReducedMotion(listener) {
  if (typeof window === 'undefined') return () => {};
  const mediaQuery = window.matchMedia?.(REDUCE_QUERY);
  mediaQuery?.addEventListener?.('change', listener);
  window.addEventListener(REDUCE_MOTION_CHANGED_EVENT, listener);
  return () => {
    mediaQuery?.removeEventListener?.('change', listener);
    window.removeEventListener(REDUCE_MOTION_CHANGED_EVENT, listener);
  };
}
