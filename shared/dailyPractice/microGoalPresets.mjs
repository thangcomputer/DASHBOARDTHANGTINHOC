/**
 * Mức mục tiêu học mỗi ngày chuẩn Duolingo (5 / 10 / 15 / 20 phút/ngày)
 * dùng chung cho Web & Mobile.
 */

export const MICRO_GOAL_STORAGE_KEY = 'dewskill_daily_micro_goal_minutes';
export const MICRO_GOAL_CHANGED_EVENT = 'dewskill:micro-goal-changed';

export const MICRO_GOAL_PRESETS = [
  {
    id: 'casual',
    minutes: 5,
    label: 'Thong thả',
    badge: '5 phút/ngày',
    xpTarget: 20,
    hint: 'Nhẹ nhàng tạo thói quen mỗi ngày',
    recommended: false,
  },
  {
    id: 'regular',
    minutes: 10,
    label: 'Đều đặn',
    badge: '10 phút/ngày',
    xpTarget: 35,
    hint: 'Phổ biến nhất · Giữ chuỗi siêu dễ',
    recommended: true,
  },
  {
    id: 'serious',
    minutes: 15,
    label: 'Nghiêm túc',
    badge: '15 phút/ngày',
    xpTarget: 50,
    hint: 'Tăng tốc kỹ năng văn phòng nhanh',
    recommended: false,
  },
  {
    id: 'intense',
    minutes: 20,
    label: 'Siêu tốc',
    badge: '20 phút/ngày',
    xpTarget: 75,
    hint: 'Bứt phá Top giải đấu mỗi tuần',
    recommended: false,
  },
];

/**
 * Chuẩn hóa số phút mục tiêu về một trong 4 mốc: 5 | 10 | 15 | 20.
 */
export function normalizeMicroGoalMinutes(raw = 10) {
  const num = Number(raw);
  const found = MICRO_GOAL_PRESETS.find((p) => p.minutes === num);
  return found ? found.minutes : 10;
}

/**
 * Trả về cấu hình đầy đủ của mức mục tiêu theo số phút.
 */
export function getMicroGoalPreset(minutes = 10) {
  const normalized = normalizeMicroGoalMinutes(minutes);
  return MICRO_GOAL_PRESETS.find((p) => p.minutes === normalized) || MICRO_GOAL_PRESETS[1];
}
