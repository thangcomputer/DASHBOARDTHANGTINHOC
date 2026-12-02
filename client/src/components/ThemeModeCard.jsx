import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../utils/theme';

/**
 * Bộ chuyển đổi giao diện Sáng / Tối dùng chung cho Sidebar (pill) và Hồ sơ (card).
 */
export default function ThemeModeCard({
  variant = 'pill',
  className = '',
}) {
  const { isDark, setTheme } = useTheme();

  if (variant === 'card') {
    const options = [
      { key: 'light', label: 'Sáng', sub: 'Mặc định', Icon: Sun },
      { key: 'dark', label: 'Tối', sub: 'Dịu mắt ban đêm', Icon: Moon },
    ];

    return (
      <div
        className={`rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3.5 shadow-sm ${className}`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            {isDark ? (
              <Moon className="h-4 w-4 text-emerald-400" />
            ) : (
              <Sun className="h-4 w-4 text-emerald-600" />
            )}
            <span>Giao diện</span>
          </div>
          <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/70 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            {isDark ? 'Tối' : 'Sáng'}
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
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-emerald-500 bg-emerald-50/90 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-950/55 dark:text-emerald-100 shadow-sm ring-1 ring-emerald-500/30 dark:ring-emerald-400/30'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold">{label}</div>
                  <div
                    className={`truncate text-[10px] font-semibold ${
                      active
                        ? 'text-emerald-700/80 dark:text-emerald-200/85'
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

  const containerClass = isDark
    ? 'border-white/20 bg-slate-900/60 text-white'
    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]';

  return (
    <div
      role="group"
      aria-label="Chọn giao diện Sáng hoặc Tối"
      className={`inline-flex items-center gap-0.5 rounded-full border p-0.5 backdrop-blur-sm ${containerClass} ${className}`}
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={!isDark}
        aria-label="Giao diện Sáng"
        title="Giao diện Sáng"
        className={`flex items-center justify-center rounded-full px-2.5 py-1 transition-all cursor-pointer ${
          !isDark
            ? 'bg-[#059669] text-white shadow-xs'
            : 'text-amber-300 hover:bg-white/10'
        }`}
      >
        <Sun size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
        aria-label="Giao diện Tối"
        title="Giao diện Tối"
        className={`flex items-center justify-center rounded-full px-2.5 py-1 transition-all cursor-pointer ${
          isDark
            ? 'bg-[#059669] text-white shadow-xs'
            : 'text-[#475569] hover:bg-slate-200/60'
        }`}
      >
        <Moon size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
