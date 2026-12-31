import { useEffect, useState } from 'react';
import { isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';
import { useReducedMotion } from './animationConstants';

const ANSWER_PARTICLES = [
  { id: 0, dx: '-28px', dy: '-30px', size: 7, bg: 'from-[#34D399] to-[#059669]', delay: '0ms' },
  { id: 1, dx: '26px', dy: '-34px', size: 8, bg: 'from-[#FDE047] to-[#F59E0B]', delay: '35ms' },
  { id: 2, dx: '-40px', dy: '-8px', size: 6, bg: 'from-[#38BDF8] to-[#0EA5E9]', delay: '60ms' },
  { id: 3, dx: '38px', dy: '-10px', size: 7, bg: 'from-[#6EE7B7] to-[#10B981]', delay: '45ms' },
  { id: 4, dx: '-18px', dy: '24px', size: 6, bg: 'from-[#FCD34D] to-[#D97706]', delay: '80ms' },
  { id: 5, dx: '24px', dy: '22px', size: 8, bg: 'from-[#34D399] to-[#10B981]', delay: '25ms' },
];

const CROWN_PARTICLES = [
  { id: 0, dx: '-64px', dy: '-26px', size: 8, bg: 'from-[#34D399] to-[#059669]', delay: '0ms' },
  { id: 1, dx: '64px', dy: '-28px', size: 8, bg: 'from-[#FDE047] to-[#F59E0B]', delay: '45ms' },
  { id: 2, dx: '-44px', dy: '-52px', size: 7, bg: 'from-[#38BDF8] to-[#0284C7]', delay: '90ms' },
  { id: 3, dx: '46px', dy: '-50px', size: 7, bg: 'from-[#6EE7B7] to-[#10B981]', delay: '70ms' },
  { id: 4, dx: '-86px', dy: '8px', size: 6, bg: 'from-[#FCD34D] to-[#D97706]', delay: '110ms' },
  { id: 5, dx: '86px', dy: '10px', size: 6, bg: 'from-[#38BDF8] to-[#0EA5E9]', delay: '55ms' },
];

/**
 * Vòng sóng xanh ngọc tỏa nhẹ quanh thẻ đáp án khi trả lời đúng (550ms).
 */
export function DewRippleRing({ active = false, className = '' }) {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active || reducedMotion) {
      setVisible(false);
      return undefined;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 580);
    return () => window.clearTimeout(timer);
  }, [active, reducedMotion]);

  if (!visible || reducedMotion || !isGiaSuTinHoc24hAccount()) return null;

  return (
    <span
      aria-hidden="true"
      className={`dew-ripple-ring pointer-events-none absolute inset-0 z-[1] rounded-[inherit] border-2 border-emerald-400/80 ${className}`}
    />
  );
}

/**
 * 6 hạt giọt nước xanh ngọc & ánh vàng thuần CSS bắn tỏa trong 600ms rồi tự biến mất.
 */
export function DewSplashParticles({ active = false, variant = 'answer', className = '' }) {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active || reducedMotion) {
      setVisible(false);
      return undefined;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 620);
    return () => window.clearTimeout(timer);
  }, [active, reducedMotion]);

  if (!visible || reducedMotion || !isGiaSuTinHoc24hAccount()) return null;

  const list = variant === 'crown' ? CROWN_PARTICLES : ANSWER_PARTICLES;

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute z-20 h-0 w-0 overflow-visible ${className}`}
    >
      {list.map((p) => (
        <span
          key={p.id}
          style={{
            width: p.size,
            height: p.size,
            '--dew-dx': p.dx,
            '--dew-dy': p.dy,
            animationDelay: p.delay,
          }}
          className={`dew-splash-dot absolute left-0 top-0 rounded-full bg-gradient-to-br ${p.bg} shadow-[0_2px_6px_rgba(16,185,129,0.45),inset_0_1px_1px_rgba(255,255,255,0.85)]`}
        />
      ))}
    </span>
  );
}

/**
 * Badge XP bay nổi cạnh đáp án (`+5 XP` bay lên hoặc `-5 XP` trượt xuống).
 */
export function DewXpDeltaBadge({ delta = 0, kind = 'gain', className = '' }) {
  const reducedMotion = useReducedMotion();
  const amount = Math.max(0, Math.round(Number(delta) || 0));
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (amount <= 0) {
      setVisible(false);
      return undefined;
    }
    setVisible(true);
    const duration = kind === 'loss' ? 740 : 880;
    const timer = window.setTimeout(() => setVisible(false), duration);
    return () => window.clearTimeout(timer);
  }, [amount, kind]);

  if (!visible || amount <= 0 || !isGiaSuTinHoc24hAccount()) return null;

  if (kind === 'loss') {
    return (
      <span
        aria-hidden="true"
        className={`${reducedMotion ? '' : 'dew-drop-xp '}pointer-events-none inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-black text-rose-600 shadow-sm ${className}`}
      >
        −{amount} XP
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${reducedMotion ? '' : 'dew-float-xp '}pointer-events-none inline-flex items-center rounded-full border border-amber-300 bg-gradient-to-r from-[#FEF3C7] via-[#FDE68A] to-[#FCD34D] px-2.5 py-0.5 text-xs font-black text-amber-950 shadow-md ${className}`}
    >
      +{amount} XP
    </span>
  );
}
