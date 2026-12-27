import React from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

/**
 * Compact header pill ("VI | EN") or full settings card ("Tiếng Việt" / "English").
 * Marked with data-no-translate so language names never get rewritten by auto-translation.
 */
export default function LanguageSwitcher({
  variant = 'pill',
  theme = 'light',
  showIcon = true,
  shape = 'pill',
  className = '',
}) {
  const { language, setLanguage } = useLanguage();

  if (variant === 'card') {
    const options = [
      { code: 'vi', flag: '🇻🇳', label: 'Tiếng Việt', sub: language === 'en' ? 'Default' : 'Mặc định' },
      { code: 'en', flag: '🇺🇸', label: 'English', sub: 'International' },
    ];

    return (
      <div
        data-no-translate="true"
        className={`rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3.5 shadow-sm ${className}`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            <Globe className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            <span>{language === 'en' ? 'Language' : 'Ngôn ngữ'}</span>
          </div>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-800 dark:text-slate-200">
            {language === 'en' ? 'English' : 'Tiếng Việt'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {options.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                aria-pressed={active}
                className={`flex items-center gap-2 sm:gap-2.5 rounded-xl border px-2.5 sm:px-3 py-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-red-600 bg-red-50 text-red-700 dark:border-red-400 dark:bg-red-600/20 dark:text-red-200 shadow-xs'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                }`}
              >
                <span className="text-lg leading-none" aria-hidden="true">
                  {opt.flag}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold">{opt.label}</div>
                  <div className={`truncate text-[10px] font-semibold ${active ? 'text-red-600/85 dark:text-red-200/80' : 'text-slate-500 dark:text-slate-400'}`}>
                    {opt.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const isDark = theme === 'dark';
  const isSegmented = shape === 'segmented';
  const containerClass = isSegmented
    ? (isDark
      ? 'h-[32px] rounded-[9px] border-white/15 bg-slate-900/75 text-white'
      : 'h-[32px] rounded-[9px] border-[#E2E8F0] bg-white text-[#475569]')
    : (isDark
      ? 'rounded-full border-white/20 bg-slate-900/60 text-white backdrop-blur-sm'
      : showIcon
        ? 'rounded-full border-slate-200/90 bg-white/95 text-slate-700 shadow-sm backdrop-blur-sm'
        : 'rounded-full border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] backdrop-blur-sm');

  return (
    <div
      data-no-translate="true"
      role="group"
      aria-label={language === 'en' ? 'Language selector' : 'Chọn ngôn ngữ'}
      className={`inline-flex shrink-0 items-center gap-0.5 border p-[2px] ${containerClass} ${className}`}
    >
      {showIcon && (
        <Globe
          className={`ml-1.5 mr-0.5 h-3.5 w-3.5 shrink-0 ${isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          aria-hidden="true"
        />
      )}
      {[
        { code: 'vi', label: 'VI', title: 'Tiếng Việt' },
        { code: 'en', label: 'EN', title: 'English' },
      ].map((opt) => {
        const active = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLanguage(opt.code)}
            aria-pressed={active}
            title={opt.title}
            className={`inline-flex items-center justify-center font-extrabold transition-all cursor-pointer ${
              isSegmented
                ? 'min-w-[28px] h-[26px] px-2 rounded-[7px] text-[11px] tracking-[0.3px]'
                : 'rounded-full px-2.5 py-1 text-[11px] tracking-[0.4px]'
            } ${
              active
                ? 'bg-[#DC2626] text-white'
                : isDark
                  ? 'text-slate-200 hover:bg-white/10'
                  : 'text-[#475569] hover:bg-slate-200/60'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
