import React from 'react';

const SIZE_MAP = {
  xs: { box: 'h-4 w-4', icon: 8.5 },
  sm: { box: 'h-[18px] w-[18px]', icon: 9.5 },
  md: { box: 'h-[22px] w-[22px]', icon: 11.5 },
  lg: { box: 'h-6 w-6', icon: 12.5 },
};

const TONE_MAP = {
  solid: 'bg-black/22 text-white shadow-[inset_0_1px_1.5px_rgba(0,0,0,0.2)]',
  emerald: 'bg-emerald-600 text-white shadow-2xs',
  'emerald-soft': 'bg-emerald-600/15 text-emerald-700',
  amber: 'bg-amber-950/22 text-white shadow-[inset_0_1px_1.5px_rgba(0,0,0,0.18)]',
  'amber-soft': 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
  red: 'bg-red-600/14 text-red-700',
  sky: 'bg-sky-600/16 text-sky-700',
  slate: 'bg-slate-900/10 text-slate-700',
  'slate-dark': 'bg-white/15 text-slate-200',
};

/**
 * Biểu tượng mũi tên tròn chuyên nghiệp (vòng tròn đậm + tam giác mũi tên bo góc sắc nét)
 * dùng thống nhất thay thế các ký tự mũi tên text (→ / ←) trên nút CTA Web & Mobile.
 */
export default function CtaArrowBadge({
  size = 'md',
  tone = 'solid',
  direction = 'right',
  className = '',
}) {
  const dim = SIZE_MAP[size] || SIZE_MAP.md;
  const toneCls = TONE_MAP[tone] || TONE_MAP.solid;
  const isLeft = direction === 'left';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${dim.box} ${toneCls} ${className}`.trim()}
    >
      <svg
        width={dim.icon}
        height={dim.icon}
        viewBox="0 0 24 24"
        fill="none"
        className={isLeft ? '-translate-x-[0.5px] rotate-180' : 'translate-x-[0.75px]'}
      >
        <path
          d="M8.5 6.35C8.5 5.45 9.48 4.9 10.25 5.38L18.1 10.28C18.82 10.73 18.82 11.77 18.1 12.22L10.25 17.12C9.48 17.6 8.5 17.05 8.5 16.15V6.35Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
