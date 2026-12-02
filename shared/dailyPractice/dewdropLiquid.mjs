export const TEARDROP_PATH =
  'M 64 14 C 64 14 102 50 102 75 C 102 96.5 85 112 64 112 C 43 112 26 96.5 26 75 C 26 50 64 14 64 14 Z';

export const WAVE_PERIOD = 64;

export const DEWDROP_BUBBLES = Object.freeze([
  { id: 'b1', cx: 48, r: 2.3, durSec: 2.4, delaySec: 0, sway: 1.5 },
  { id: 'b2', cx: 65, r: 1.7, durSec: 3.1, delaySec: 0.85, sway: -1.3 },
  { id: 'b3', cx: 79, r: 2.1, durSec: 2.75, delaySec: 1.55, sway: 1.4 },
]);

export const DEWDROP_MINI_BUBBLES = Object.freeze([
  { id: 'mb1', cx: 52, r: 2.5, durSec: 2.5, delaySec: 0, sway: 1.4 },
  { id: 'mb2', cx: 74, r: 2.0, durSec: 3.0, delaySec: 1.1, sway: -1.3 },
]);

export function clampLiquidPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function computeVisualDropPct(pct, { isLocked = false, isMilestone = false, mini = false } = {}) {
  if (isLocked) return 0;
  const clean = clampLiquidPercent(pct);
  if (clean >= 100) return 100;
  if (clean > 0) {
    return mini ? Math.max(18, Math.min(92, clean)) : Math.max(12, Math.min(94, clean));
  }
  return isMilestone ? (mini ? 26 : 24) : (mini ? 18 : 16);
}

export function computeWaveY(visualPct, mini = false) {
  const clean = clampLiquidPercent(visualPct);
  if (clean >= 100) return 21;
  const span = mini ? 86 : 88;
  return Number((110 - (clean / 100) * span).toFixed(1));
}

export function buildPeriodicWavePath(y, amp = 4.2, closeBottom = true) {
  const startX = -WAVE_PERIOD;
  const half = WAVE_PERIOD / 2;
  const cycles = 4;
  let d = `M ${startX} ${y.toFixed(1)}`;
  for (let i = 0; i < cycles; i += 1) {
    const x0 = startX + i * WAVE_PERIOD;
    const xMid = x0 + half;
    const xEnd = x0 + WAVE_PERIOD;
    d += ` Q ${(x0 + half / 2).toFixed(1)} ${(y - amp).toFixed(1)}, ${xMid} ${y.toFixed(1)}`;
    d += ` Q ${(xMid + half / 2).toFixed(1)} ${(y + amp).toFixed(1)}, ${xEnd} ${y.toFixed(1)}`;
  }
  if (closeBottom) {
    d += ` L ${startX + cycles * WAVE_PERIOD} 126 L ${startX} 126 Z`;
  }
  return d;
}

export function computeBubbleBounds(waveY) {
  const startY = 107;
  const endY = Math.max(25, Number((Number(waveY) + 3).toFixed(1)));
  return {
    startY,
    endY,
    visible: startY - endY >= 9,
  };
}

export function sampleWaterFrame(elapsedSec, { seed = 0, waveY = 81, visualPct = 33, mini = false } = {}) {
  const t = Math.max(0, Number(elapsedSec) || 0) + (Number(seed) || 0) * 0.41;
  const backProgress = (t % 3.8) / 3.8;
  const frontProgress = (t % 2.5) / 2.5;
  const backX = Number((-backProgress * WAVE_PERIOD).toFixed(2));
  const frontX = Number((frontProgress * WAVE_PERIOD).toFixed(2));
  const bobAmp = clampLiquidPercent(visualPct) >= 100 ? 1.0 : 1.9;
  const bobY = Number((Math.sin((t / 2.4) * Math.PI * 2) * bobAmp).toFixed(2));

  const bounds = computeBubbleBounds(waveY);
  const specs = mini ? DEWDROP_MINI_BUBBLES : DEWDROP_BUBBLES;
  const bubbles = bounds.visible
    ? specs.map((spec) => {
        const localT = (t + spec.delaySec) % spec.durSec;
        const p = localT / spec.durSec;
        const cy = Number((bounds.startY - (bounds.startY - bounds.endY) * p).toFixed(2));
        const cx = Number((spec.cx + Math.sin(p * Math.PI * 2) * spec.sway).toFixed(2));
        const opacity = Number((Math.sin(p * Math.PI) * 0.72).toFixed(3));
        return { id: spec.id, cx, cy, r: spec.r, opacity };
      })
    : [];

  return { backX, frontX, bobY, bubbles };
}
