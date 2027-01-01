/** Các mức âm lượng hiệu ứng dùng chung cho web và app (phần trăm). */
export const EFFECT_VOLUME_LEVELS = Object.freeze([25, 50, 75, 100]);
export const DEFAULT_EFFECT_VOLUME = 100;

export function normalizeEffectVolume(raw) {
  if (raw === null || raw === undefined || raw === '') return DEFAULT_EFFECT_VOLUME;
  const value = Number(raw);
  if (!Number.isFinite(value)) return DEFAULT_EFFECT_VOLUME;
  return Math.min(100, Math.max(0, Math.round(value)));
}
