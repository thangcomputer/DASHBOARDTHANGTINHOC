/**
 * Hiệu ứng "đúng liên tiếp" ×3 / ×5 / ×10 dùng chung cho web và app:
 * biểu tượng tích năng lượng theo từng nhịp đếm, bung ra ở mốc hit, rung khớp đúng các nhịp đó.
 */
export const COMBO_CELEBRATION_TIERS = [3, 5, 10];
export const COMBO_FADE_MS = 260;

const DROP = 'M100 8C124 52 176 92 176 138A76 76 0 0 1 24 138C24 92 76 52 100 8Z';
const DROP_CORE = 'M100 62C116 92 148 116 148 146A48 48 0 0 1 52 146C52 116 84 92 100 62Z';
const FLAME = 'M104 6C112 44 150 62 166 100C190 158 152 214 100 214C46 214 12 160 34 106C40 90 52 80 58 64C66 78 72 84 80 88C78 56 86 28 104 6Z';
const FLAME_CORE = 'M100 84C118 112 148 126 148 160A48 46 0 0 1 52 160C52 130 82 112 100 84Z';

const DROP_SHINE = { cx: 70, cy: 82, rx: 6, ry: 15, tilt: 30 };
const FLAME_SHINE = { cx: 100, cy: 52, rx: 5, ry: 16, tilt: 12 };

const TIERS = {
  3: {
    tier: 3, firstTick: 140, step: 95, displayMs: 1900, particles: 14,
    shape: DROP, core: DROP_CORE, shine: DROP_SHINE, main: '#0EA5E9', coreColor: '#0284C7', edge: '#075985', ray: '#7DD3FC',
    sparks: ['#7DD3FC', '#38BDF8', '#FFFFFF'],
    title: '3 câu đúng liên tiếp!', message: 'Giữ nhịp nhé, bạn đang vào guồng',
  },
  5: {
    tier: 5, firstTick: 140, step: 75, displayMs: 2100, particles: 20,
    shape: FLAME, core: FLAME_CORE, shine: FLAME_SHINE, main: '#F97316', coreColor: '#EA580C', edge: '#9A3412', ray: '#FDBA74',
    sparks: ['#FDBA74', '#FACC15', '#FFFFFF'],
    title: '5 câu đúng liên tiếp!', message: 'Phong độ đang rất cao',
  },
  10: {
    tier: 10, firstTick: 140, step: 55, displayMs: 2500, particles: 28,
    shape: FLAME, core: FLAME_CORE, shine: FLAME_SHINE, main: '#DC2626', coreColor: '#B91C1C', edge: '#7F1D1D', ray: '#FCD34D',
    sparks: ['#FCD34D', '#F87171', '#FFFFFF', '#FACC15'],
    title: '10 câu đúng liên tiếp!', message: 'Quá xuất sắc, không sai câu nào',
  },
};

/** @param {number} combo */
export function comboTier(combo) {
  if (combo === 10) return TIERS[10];
  return combo === 5 ? TIERS[5] : TIERS[3];
}

/** Các mốc thời gian (ms): từng nhịp đếm, lúc bung và lúc bắt đầu mờ đi. @param {number} combo */
export function comboTimeline(combo) {
  const { tier, firstTick, step, displayMs } = comboTier(combo);
  const ticks = Array.from({ length: tier }, (_, i) => firstTick + i * step);
  return { ticks, hit: ticks[tier - 1] + 130, end: displayMs - COMBO_FADE_MS, displayMs };
}

/** Độ lớn của biểu tượng theo thời gian: lớn dần theo nhịp đếm, thu lại lấy đà rồi bật ra. @param {number} combo */
export function comboScaleStops(combo) {
  const { ticks, hit, end } = comboTimeline(combo);
  const at = [0, ticks[0] - 60];
  const value = [0.001, 0.001];
  ticks.forEach((tick, i) => {
    const size = 0.34 + (0.26 * (i + 1)) / ticks.length;
    at.push(tick, tick + 25);
    value.push(size + 0.08, size);
  });
  at.push(hit - 60, hit, hit + 110, hit + 210, hit + 300, end);
  value.push(0.48, 1.26, 0.93, 1.04, 1, 1);
  return { at, value };
}

/** Hạt bắn ra quanh biểu tượng, vị trí cố định để hai nền tảng giống nhau. @param {number} combo */
export function comboParticles(combo) {
  const { particles, sparks } = comboTier(combo);
  return Array.from({ length: particles }, (_, i) => {
    const angle = (i / particles) * Math.PI * 2 + (i % 2) * 0.14;
    const distance = 128 + (i % 4) * 22;
    return {
      x: Math.round(Math.cos(angle) * distance),
      y: Math.round(Math.sin(angle) * distance),
      size: 8 + (i % 3) * 4,
      color: sparks[i % sparks.length],
    };
  });
}

/** 12 tia sáng xoay phía sau, trong khung 400×400. */
export const COMBO_RAYS = Array.from({ length: 12 }, (_, i) => {
  const point = (angle, radius) => `${(200 + Math.cos(angle) * radius).toFixed(1)} ${(200 + Math.sin(angle) * radius).toFixed(1)}`;
  const middle = (i / 12) * Math.PI * 2;
  return `M200 200L${point(middle - 0.12, 200)}L${point(middle + 0.12, 200)}Z`;
}).join('');

/** Nhịp rung: gõ nhẹ theo từng số đếm, dập mạnh lúc bung, mốc càng cao dư chấn càng dài. @param {number} combo */
export function comboHapticEvents(combo) {
  const { tier } = comboTier(combo);
  const { ticks, hit } = comboTimeline(combo);
  const events = ticks.map((at) => ({ at, ms: 12, power: 'light' }));
  events.push({ at: hit, ms: 55, power: 'heavy' });
  if (tier >= 5) events.push({ at: hit + 120, ms: 30, power: 'medium' });
  if (tier >= 10) events.push({ at: hit + 230, ms: 60, power: 'heavy' });
  return events;
}

/** Đổi nhịp rung sang mảng [rung, nghỉ, rung, …] của navigator.vibrate. @param {number} combo */
export function comboVibratePattern(combo) {
  let cursor = 0;
  const pattern = [0];
  for (const { at, ms } of comboHapticEvents(combo)) {
    pattern.push(at - cursor, ms);
    cursor = at + ms;
  }
  return pattern;
}
