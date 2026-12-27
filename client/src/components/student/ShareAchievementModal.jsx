import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import html2canvas from 'html2canvas';
import toast from 'react-hot-toast';
import {
  Award, Check, Clock, Copy, Download, Flame, Share, Share2, Star, Target, Trophy, X, Zap,
} from 'lucide-react';
import { buildPlatformShareUrls } from '../../../../shared/dailyPractice/shareAchievement.mjs';
import { translateText } from '../../../../shared/i18n/translate.mjs';
import { useLanguage } from '../../context/LanguageContext';
import { getDewSkillThemeAttr } from '../../utils/dewskillTheme';
import Mascot from './dailyPractice/Mascot';

const STAT_ICONS = {
  award: Award,
  trophy: Trophy,
  flame: Flame,
  zap: Zap,
  clock: Clock,
  check: Check,
  target: Target,
  star: Star,
};

const STAT_FLAT_TONES = {
  award: 'bg-violet-50 text-violet-600',
  trophy: 'bg-violet-50 text-violet-600',
  flame: 'bg-orange-50 text-orange-600',
  zap: 'bg-amber-50 text-amber-600',
  star: 'bg-amber-50 text-amber-600',
  clock: 'bg-sky-50 text-sky-600',
  target: 'bg-red-50 text-red-600',
  check: 'bg-emerald-50 text-emerald-600',
};

function StatCardIcon({ name }) {
  const Icon = STAT_ICONS[name] || Award;
  const toneClass = STAT_FLAT_TONES[name] || STAT_FLAT_TONES.award;
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneClass}`}
      aria-hidden="true"
    >
      <Icon size={17} strokeWidth={2.3} />
    </span>
  );
}

function FacebookIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12c0-5.523-4.477-10-10-10z" />
    </svg>
  );
}

function ZaloIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="3.5" width="19" height="16" rx="5.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M7.5 18.5 5 21l.6-3.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <text x="12" y="13.8" textAnchor="middle" fill="currentColor" fontSize="7" fontWeight="800" fontFamily="sans-serif">
        Zalo
      </text>
    </svg>
  );
}

function TelegramIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.4 4.2 2.9 11.4c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 11-6.9c.5-.3 1-.1.6.2l-8.9 8-.3 4.8c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.3-1.7z" />
    </svg>
  );
}

/**
 * Nút bấm chia sẻ gọn nhẹ, đồng bộ thương hiệu đỏ phẳng.
 */
export function ShareTriggerButton({
  onClick,
  label = 'Chia sẻ',
  size = 'md',
  variant = 'sky',
  className = '',
  ariaLabel = 'Chia sẻ thành tích lên nền tảng khác',
}) {
  const toneClass = variant === 'white'
    ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
    : variant === 'dark'
      ? 'border border-white/25 bg-white/15 text-white hover:bg-white/25'
      : 'border border-red-200 bg-red-50 text-red-600 hover:bg-red-100';

  const padClass = size === 'sm'
    ? 'px-3 py-1.5 text-[11px] rounded-lg gap-1.5'
    : 'px-3.5 py-2 text-xs rounded-xl gap-1.5';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center font-bold transition active:scale-[0.985] cursor-pointer ${toneClass} ${padClass} ${className}`}
    >
      <Share size={size === 'sm' ? 13 : 15} strokeWidth={2.6} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

/**
 * Modal Chia sẻ thành tích phẳng, gọn gàng, đồng bộ thương hiệu đỏ #DC2626.
 */
export default function ShareAchievementModal({ open, onClose, data }) {
  const { language } = useLanguage();
  const cardRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setCopied(false);
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const translatedShareTitle = language === 'en' ? translateText(data?.shareTitle, 'en') : data?.shareTitle;
  const translatedShareText = language === 'en' ? translateText(data?.shareText, 'en') : data?.shareText;
  const translatedHeadline = language === 'en' ? translateText(data?.headline, 'en') : data?.headline;

  const urls = buildPlatformShareUrls({
    title: translatedShareTitle,
    text: translatedShareText,
    url: data?.shareUrl,
  });

  const copyShareLink = useCallback(async (customToast = 'Đã sao chép liên kết chia sẻ') => {
    const payload = data?.shareUrl || translatedShareText || translatedHeadline || '';
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      toast.success(customToast);
      window.setTimeout(() => setCopied(false), 2400);
      return true;
    } catch {
      toast.error('Không thể sao chép tự động trên trình duyệt này');
      return false;
    }
  }, [data?.shareUrl, translatedHeadline, translatedShareText]);

  const captureCardBlob = useCallback(async () => {
    if (!cardRef.current) return null;
    try {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready.catch(() => undefined);
      }
      const canvas = await html2canvas(cardRef.current, {
        scale: 2,
        backgroundColor: null,
        useCORS: true,
        logging: false,
        onclone(clonedDoc, clonedEl) {
          if (!clonedEl) return;
          const fixStyle = clonedDoc.createElement('style');
          fixStyle.textContent = 'img { display: inline-block !important; }';
          clonedDoc.head?.appendChild(fixStyle);
          clonedEl.style.overflow = 'hidden';
          const textEls = clonedEl.querySelectorAll('p, span, div');
          textEls.forEach((node) => {
            const cs = clonedDoc.defaultView?.getComputedStyle(node);
            if (cs && node !== clonedEl && cs.overflow === 'hidden') {
              node.style.overflow = 'visible';
            }
          });
        },
      });
      return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    } catch {
      return null;
    }
  }, []);

  const downloadBlob = useCallback((blob) => {
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'thanh-tich-giasutinhoc24h.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  }, []);

  const handlePrimaryShare = async () => {
    if (!data || busy) return;
    setBusy(true);
    try {
      const blob = await captureCardBlob();
      const file = blob ? new File([blob], 'thanh-tich-giasutinhoc24h.png', { type: 'image/png' }) : null;

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        if (file && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: translatedShareTitle,
              text: translatedShareText,
            });
            toast.success('Đã gửi thẻ thành tích!');
            return;
          } catch (err) {
            if (err?.name === 'AbortError') return;
          }
        }
        try {
          await navigator.share({
            title: translatedShareTitle,
            text: translatedShareText,
            url: data.shareUrl,
          });
          toast.success('Đã mở chia sẻ!');
          return;
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }

      const downloaded = downloadBlob(blob);
      if (downloaded) {
        toast.success('Đã tải ảnh thẻ thành tích PNG!');
      } else {
        await copyShareLink('Đã sao chép liên kết chia sẻ');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadImage = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await captureCardBlob();
      if (downloadBlob(blob)) {
        toast.success('Đã tải ảnh thẻ thành tích!');
      } else {
        await copyShareLink();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenExternal = async (platform) => {
    const caption = translatedShareText || translatedHeadline || data?.shareUrl || '';
    try {
      await navigator.clipboard.writeText(caption);
      toast.success(
        platform === 'zalo'
          ? 'Đã chép nội dung - dán lên Zalo để chia sẻ nhé!'
          : 'Đã chép nội dung & mở trang chia sẻ!',
      );
    } catch {
      /* ignore */
    }
    const href = platform === 'facebook'
      ? urls.facebook
      : platform === 'telegram'
        ? urls.telegram
        : urls.zaloWeb;
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  if (!open || !data || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-theme={getDewSkillThemeAttr()}
      role="dialog"
      aria-modal="true"
      aria-label="Chia sẻ thành tích lên nền tảng khác"
      className="fixed inset-0 z-[100050] flex items-center justify-center overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-[390px] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0 text-left">
            <h2 className="text-base font-extrabold leading-tight text-slate-900">
              Chia sẻ thành tích
            </h2>
            <p className="truncate text-xs font-medium text-slate-500">
              Lan tỏa cảm hứng học tập
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ chia sẻ"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 cursor-pointer"
          >
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>

        {/* Thẻ thành tích đồng bộ thương hiệu đỏ phẳng có thể xuất ảnh PNG */}
        <div
          ref={cardRef}
          className="relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-center"
        >
          <div className="bg-red-600 px-4 pb-6 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold tracking-tight text-white">
                GiaSuTinHoc24h
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                {data.eyebrow}
              </span>
            </div>
            <div className="mt-2.5 flex justify-center">
              <Mascot mood="completed" size={76} className="drop-shadow-sm" />
            </div>
          </div>

          <div className="px-3.5 pb-3.5">
            <div className="relative z-10 -mt-4 inline-flex items-center justify-center rounded-full border border-red-200 bg-red-50 px-4 py-1 text-base font-black tracking-tight text-red-700">
              {data.heroLabel}
            </div>

            <h3 className="mt-2 px-1 text-[15px] font-extrabold leading-snug text-slate-900">
              {translatedHeadline || data.headline}
            </h3>

            <div className="mt-3 grid grid-cols-2 gap-2 text-left">
              {(data.stats || []).slice(0, 4).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2"
                >
                  <StatCardIcon name={item.icon} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[13px] font-extrabold leading-tight text-slate-900">
                      {item.value}
                    </p>
                    <p className="mt-0.5 break-words text-[10.5px] font-medium leading-tight text-slate-500">
                      {item.label}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-2.5 text-[10.5px] font-medium text-slate-400">
              {data.footerNote}
            </p>
          </div>
        </div>

        {/* Cụm nút chia sẻ gọn gàng */}
        <div className="mt-3 space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handlePrimaryShare}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-bold text-white transition hover:bg-red-700 active:scale-[0.985] cursor-pointer disabled:opacity-60"
          >
            <Share2 size={16} strokeWidth={2.3} aria-hidden="true" />
            <span>{busy ? 'Đang tạo ảnh...' : 'Chia sẻ ngay'}</span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenExternal('facebook')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <FacebookIcon />
              <span>Facebook</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenExternal('zalo')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <ZaloIcon />
              <span>Zalo</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenExternal('telegram')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <TelegramIcon />
              <span>Telegram</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDownloadImage}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              <Download size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Tải ảnh</span>
            </button>
            <button
              type="button"
              onClick={() => copyShareLink('Đã sao chép liên kết chia sẻ')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              {copied ? (
                <Check size={13} strokeWidth={2.4} className="text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy size={13} strokeWidth={2.2} aria-hidden="true" />
              )}
              <span className={copied ? 'text-emerald-700' : ''}>{copied ? 'Đã chép' : 'Sao chép'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
