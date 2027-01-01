import React, { useEffect, useMemo } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

function detectMacPlatform() {
  if (typeof navigator === 'undefined') return false;
  const platform = String(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * Cụm Tìm kiếm + AI dùng chung trên Header Web App (áp dụng cho cả Trung tâm & GiaSuTinHoc24h):
 * - Mobile (< 1024px): hai nút rời cùng cao 40 với nút chuông
 * - Desktop (>= 1024px): Mẫu 3 - Thanh Tìm kiếm AI ([🔍 Tìm bài học, khóa học hoặc hỏi AI... | Hỏi AI | Ctrl K])
 */
export default function DewHeaderSearchAI({
  onOpenSearch,
  onOpenAI,
  enableShortcut = false,
  showShortcut = true,
  compact = false,
  className = '',
}) {
  const { tr } = useLanguage();
  const isMac = useMemo(() => detectMacPlatform(), []);
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl K';

  useEffect(() => {
    if (!enableShortcut) return undefined;
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || String(e.key || '').toLowerCase() !== 'k') return;
      const target = e.target;
      const tag = String(target?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      e.preventDefault();
      onOpenSearch?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableShortcut, onOpenSearch]);

  const handleOpenSearch = () => {
    onOpenSearch?.();
  };

  const handleOpenAI = (e) => {
    e?.stopPropagation?.();
    if (onOpenAI) {
      onOpenAI();
      return;
    }
    onOpenSearch?.();
  };

  return (
    <div className={`inline-flex min-w-0 max-w-full items-center shrink ${className}`.trim()}>
      {/* ── MOBILE (< 1024px) - TÌM KIẾM + AI ── */}
      <div className="lg:hidden inline-flex items-center gap-2">
        <button
          type="button"
          onClick={handleOpenSearch}
          aria-label={tr('Tìm kiếm')}
          title={`${tr('Tìm kiếm')} (${shortcutLabel})`}
          className="w-10 h-10 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 cursor-pointer"
        >
          <Search size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleOpenAI}
          aria-label={tr('Mở Trợ lý AI GiaSuTinHoc24h')}
          title={tr('Mở Trợ lý AI')}
          className="h-10 px-3 rounded-full bg-[#FEECEC] hover:bg-[#FDDCDC] dark:bg-[#4A2226] active:scale-95 text-[#C62828] dark:text-[#FCA5A5] text-sm font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 cursor-pointer"
        >
          <Sparkles size={16} strokeWidth={2.2} aria-hidden="true" />
          AI
        </button>
      </div>

      {/* ── DESKTOP (>= 1024px) - MẪU 3: THANH TÌM KIẾM AI ── */}
      <div className={`hidden lg:flex items-center justify-between min-w-0 ${compact ? 'w-[min(220px,24vw)] xl:w-[min(270px,26vw)] 2xl:w-[min(340px,28vw)]' : 'w-[min(240px,26vw)] xl:w-[min(340px,30vw)] 2xl:w-[min(420px,32vw)]'} h-10 pl-3.5 pr-1.5 rounded-full bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 shadow-xs transition`}>
        <button
          type="button"
          onClick={handleOpenSearch}
          aria-label={tr('Tìm bài học, khóa học hoặc hỏi AI')}
          title={`${tr('Tìm bài học, khóa học hoặc hỏi AI')} (${shortcutLabel})`}
          className="flex items-center gap-2.5 flex-1 min-w-0 h-full text-left cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
        >
          <Search size={17} strokeWidth={2.2} className="text-slate-400 shrink-0" aria-hidden="true" />
          <span className="text-sm text-slate-400 dark:text-slate-400 truncate">
            {tr('Tìm bài học hoặc hỏi AI...')}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0 ml-2">
          <button
            type="button"
            onClick={handleOpenAI}
            aria-label="Hỏi AI"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEECEC] hover:bg-[#FDDCDC] dark:bg-[#4A2226] active:scale-95 text-[#C62828] dark:text-[#FCA5A5] text-xs font-bold whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
          >
            <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
            Hỏi AI
          </button>
          {showShortcut ? (
            <kbd className={`${compact ? 'hidden 2xl:inline-flex' : 'hidden xl:inline-flex'} items-center px-1.5 py-0.5 text-[11px] font-medium text-slate-400 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded-md select-none`}>
              {shortcutLabel}
            </kbd>
          ) : null}
        </div>
      </div>
    </div>
  );
}
