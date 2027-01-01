import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { prefersReducedMotion, subscribeReducedMotion } from '../../../utils/motionPreference';

/**
 * Hằng số thời lượng animation chuẩn cho hệ thống Game Hóa GiaSuTinHoc24h.
 * Tuân thủ:
 * - Button: 150–250ms
 * - Answer feedback: 300–600ms
 * - XP float & counter: 600–1000ms
 * - Celebration popup: 1000–2000ms
 */
export const GIASUTINHOC24H_ANIMATION = {
  BUTTON_MS: 180,
  FEEDBACK_MS: 420,
  XP_FLOAT_MS: 850,
  PROGRESS_MS: 480,
  CELEBRATION_MS: 1400,
  UNLOCK_MS: 1100,
  EASE_SPRING: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  EASE_OUT: 'cubic-bezier(0.22, 1, 0.36, 1)',
};

export const STREAK_MILESTONES = [
  {
    days: 3,
    title: 'Mốc 3 ngày liên tiếp!',
    badge: 'Khởi đầu bứt phá',
    message: 'Tuyệt vời! Bạn đã duy trì thói quen học tập 3 ngày liên tiếp.',
  },
  {
    days: 7,
    title: 'Chuỗi 7 ngày rực lửa!',
    badge: 'Chiến binh tuần lễ',
    message: 'Một tuần học tập không ngừng nghỉ! Kiến thức tin học của bạn đang tiến bộ vượt bậc.',
  },
  {
    days: 30,
    title: 'Kỷ lục 30 ngày kiên trì!',
    badge: 'Huyền thoại GiaSuTinHoc24h',
    message: 'Đỉnh cao kỷ luật! 30 ngày liên tiếp chinh phục kỹ năng số cùng giọt nước GiaSuTinHoc24h.',
  },
];

export function getStreakMilestone(streakDays) {
  const days = Number(streakDays) || 0;
  if (days <= 0) return null;
  const exact = STREAK_MILESTONES.find((item) => item.days === days);
  if (exact) return { ...exact, isExactMilestone: true };
  if (days >= 30) return { ...STREAK_MILESTONES[2], isExactMilestone: false };
  if (days >= 7) return { ...STREAK_MILESTONES[1], isExactMilestone: false };
  if (days >= 3) return { ...STREAK_MILESTONES[0], isExactMilestone: false };
  return null;
}

/** Hook giảm chuyển động: theo thiết bị hoặc công tắc trong phần cài đặt. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
}

/**
 * Hook chạy số mượt mà (dùng cho tổng XP, XP thưởng, chuỗi ngày, độ chính xác).
 * startFrom: số bắt đầu khi vừa hiện; bỏ trống thì hiện ngay số cuối.
 */
export function useAnimatedNumber(targetValue, duration = GIASUTINHOC24H_ANIMATION.XP_FLOAT_MS, enabled = true, startFrom = undefined) {
  const target = Number.isFinite(Number(targetValue)) ? Number(targetValue) : 0;
  const reducedMotion = useReducedMotion();
  const initial = startFrom === undefined || !enabled || reducedMotion ? target : Number(startFrom) || 0;
  const [displayValue, setDisplayValue] = useState(initial);
  const previousRef = useRef(initial);

  useEffect(() => {
    if (!enabled || reducedMotion) {
      previousRef.current = target;
      setDisplayValue(target);
      return undefined;
    }

    const from = previousRef.current;
    const to = target;

    if (from === to) {
      setDisplayValue(to);
      return undefined;
    }

    let rafId = 0;
    const startTime = performance.now();
    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / Math.max(120, duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(from + (to - from) * eased);
      previousRef.current = value;
      setDisplayValue(value);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration, enabled, reducedMotion]);

  return displayValue;
}

