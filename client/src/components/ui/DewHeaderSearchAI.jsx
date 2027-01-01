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
 * - Mobile (< 1024px): thanh tìm kiếm gọn có nút Hỏi AI, cao 40 như nút chuông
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
    <div className={`flex min-w-0 max-w-full flex-1 items-center justify-end lg:flex-none ${className}`.trim()}>
      {/* ── MOBILE (< 1024px) - cùng kiểu thanh tìm kiếm như desktop, chiếm phần chỗ còn trống ── */}
      <div className="lg:hidden flex h-10 w-full min-w-0 max-w-[300px] items-center rounded-full border border-slate-200/90 bg-white pl-2.5 pr-1 shadow-xs dark:border-slate-700/80 dark:bg-slate-800/95">
        <button
          type="button"
          onClick={handleOpenSearch}
          aria-label={tr('Tìm bài học, khóa học hoặc hỏi AI')}
          title={`${tr('Tìm kiếm')} (${shortcutLabel})`}
          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
        >
          <Search size={16} strokeWidth={2.2} className="shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate text-[13px] text-slate-400 max-[379px]:sr-only">{tr('Tìm bài học hoặc hỏi AI...')}</span>
        </button>

        <button
          type="button"
          onClick={handleOpenAI}
          aria-label={tr('Mở Trợ lý AI GiaSuTinHoc24h')}
          title={tr('Mở Trợ lý AI')}
          className="ml-1 inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#FEECEC] px-1.5 text-xs font-bold text-[#C62828] transition hover:bg-[#FDDCDC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 active:scale-95 dark:bg-[#4A2226] dark:text-[#FCA5A5]"
        >
          <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
          Hỏi AI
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
