import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../utils/theme';
import { useLanguage } from '../context/LanguageContext';

/**
 * Bộ chuyển đổi giao diện Sáng / Tối dùng chung cho Sidebar (pill) và Hồ sơ (card).
 */
export default function ThemeModeCard({
  variant = 'pill',
  shape = 'pill',
  className = '',
}) {
  const { isDark, setTheme } = useTheme();
  const { tr } = useLanguage();

  if (variant === 'card') {
    const options = [
      { key: 'light', label: tr('Sáng'), sub: tr('Mặc định'), Icon: Sun },
      { key: 'dark', label: tr('Tối'), sub: tr('Dịu mắt ban đêm'), Icon: Moon },
    ];

    return (
      <div
        className={`rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3.5 shadow-sm ${className}`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            {isDark ? (
              <Moon className="h-4 w-4 text-slate-200" />
            ) : (
              <Sun className="h-4 w-4 text-slate-700" />
            )}
            <span>{tr('Giao diện')}</span>
          </div>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
            {isDark ? tr('Tối') : tr('Sáng')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {options.map(({ key, label, sub, Icon }) => {
            const active = key === (isDark ? 'dark' : 'light');
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTheme(key)}
                aria-pressed={active}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${active
                    ? 'border-red-600 bg-red-50 text-red-700 dark:border-red-400 dark:bg-red-600/20 dark:text-red-200 shadow-xs'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                  }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${active
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold">{label}</div>
                  <div
                    className={`truncate text-[10px] font-semibold ${active
                        ? 'text-red-600/85 dark:text-red-200/80'
                        : 'text-slate-500 dark:text-slate-400'
                      }`}
                  >
                    {sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const isSegmented = shape === 'segmented';
  const containerClass = isSegmented
    ? (isDark
      ? 'h-[32px] rounded-[9px] border-white/15 bg-slate-900/75 text-white'
      : 'h-[32px] rounded-[9px] border-[#E2E8F0] bg-white text-[#475569]')
    : (isDark
      ? 'rounded-full border-white/20 bg-slate-900/60 text-white backdrop-blur-sm'
      : 'rounded-full border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] backdrop-blur-sm');

  return (
    <div
      role="group"
      aria-label={tr('Chọn giao diện Sáng hoặc Tối')}
      className={`inline-flex shrink-0 items-center gap-0.5 border p-[2px] ${containerClass} ${className}`}
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={!isDark}
        aria-label={tr('Giao diện Sáng')}
        title={tr('Giao diện Sáng')}
        className={`flex items-center justify-center transition-all cursor-pointer ${
          isSegmented
            ? 'w-[28px] h-[26px] rounded-[7px]'
            : 'rounded-full px-2.5 py-1'
        } ${!isDark
            ? 'bg-[#DC2626] text-white'
            : 'text-amber-300 hover:bg-white/10'
          }`}
      >
        <Sun size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
        aria-label={tr('Giao diện Tối')}
        title={tr('Giao diện Tối')}
        className={`flex items-center justify-center transition-all cursor-pointer ${
          isSegmented
            ? 'w-[28px] h-[26px] rounded-[7px]'
            : 'rounded-full px-2.5 py-1'
        } ${isDark
            ? 'bg-[#DC2626] text-white'
            : 'text-[#475569] hover:bg-slate-200/60'
          }`}
      >
        <Moon size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
