import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { isDewSkillAccount } from '../../utils/dewskillTheme';
import { getLearnerCallName } from '../../utils/dewMascotVoice';
import { setLoginOverlay } from '../../utils/loginOverlayGate';
import { useLanguage } from '../../context/LanguageContext';

export const DEW_SPLASH_SEEN_KEY = 'dew_mobile_splash_seen';
const HOLD_MS = 1200;
const REDUCED_HOLD_MS = 400;
const EXIT_MS = 300;

const SPLASH_TIPS = [
  { vi: 'Mẹo nhanh: Nhấn Ctrl + S thường xuyên để lưu bài Word & Excel.', en: 'Quick tip: Press Ctrl + S regularly to save your Word and Excel work.' },
  { vi: 'Mẹo nhanh: Luyện đều 5 phút mỗi ngày để giữ chuỗi và nhân thưởng XP.', en: 'Quick tip: Practice for 5 minutes every day to maintain your streak and earn bonus XP.' },
  { vi: 'Mẹo nhanh: Dùng Ctrl + Z để hoàn tác ngay thao tác vừa làm.', en: 'Quick tip: Press Ctrl + Z to undo your last action.' },
  { vi: 'Mẹo nhanh: Chọn Ctrl + Shift + V để dán văn bản không dính định dạng cũ.', en: 'Quick tip: Press Ctrl + Shift + V to paste as plain text.' },
];

function isMobileViewportNow() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 1024;
}

function getUserSplashId(user) {
  return String(user?.id || user?._id || user?.phone || user?.email || 'dewskill').trim();
}

function hasSeenSplashThisSession(user) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(DEW_SPLASH_SEEN_KEY) === getUserSplashId(user);
  } catch {
    return false;
  }
}

function markSplashSeenThisSession(user) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(DEW_SPLASH_SEEN_KEY, getUserSplashId(user));
  } catch {
    // ignore storage errors
  }
}

export function resetDewMobileSplashSession() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(DEW_SPLASH_SEEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * SVG Hạt Nước DewSkill bóng 3D (không nền trắng) với 2 mắt nháy thật (dew-real-blink),
 * vệt sáng bóng cong trắng mờ, má hồng, miệng cười chữ D và mũ tốt nghiệp tua vàng.
 */
function DewMascotSplashSvg() {
  return (
    <svg
      viewBox="0 0 160 160"
      className="dew-splash-bounce relative z-10 h-32 w-32 drop-shadow-[0_12px_22px_rgba(22,163,74,0.22)]"
      role="img"
      aria-label="Hạt Nước GiaSuTinHoc24h"
    >
      <defs>
        <radialGradient id="dewSplashBodyGrad" cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#D9F99D" />
          <stop offset="30%" stopColor="#A3E635" />
          <stop offset="68%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#16A34A" />
        </radialGradient>
        <linearGradient id="dewSplashGlossGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="dewSplashCapTopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4ADE80" />
          <stop offset="55%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
        <linearGradient id="dewSplashCapBaseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#16A34A" />
          <stop offset="45%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
        <linearGradient id="dewSplashArmGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#84CC16" />
          <stop offset="100%" stopColor="#16A34A" />
        </linearGradient>
        <linearGradient id="dewSplashFootGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#15803D" />
          <stop offset="100%" stopColor="#166534" />
        </linearGradient>
        <linearGradient id="dewSplashTasselGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {/* Bóng tiếp xúc nhẹ */}
      <ellipse cx="80" cy="148" rx="34" ry="7" fill="#16A34A" opacity="0.16" />

      {/* Chân nhỏ */}
      <ellipse cx="66" cy="140" rx="10" ry="6" fill="url(#dewSplashFootGrad)" />
      <ellipse cx="94" cy="140" rx="10" ry="6" fill="url(#dewSplashFootGrad)" />

      {/* Hai tay nhỏ dễ thương */}
      <path d="M35 96 C25 102 25 117 34 120 C40 122 44 114 43 104 Z" fill="url(#dewSplashArmGrad)" />
      <path d="M125 96 C135 102 135 117 126 120 C120 122 116 114 117 104 Z" fill="url(#dewSplashArmGrad)" />

      {/* Thân giọt nước 3D chuyển sắc #A3E635 -> #22C55E -> #059669 */}
      <path
        d="M80 34 C96 42 126 78 126 105 C126 129 106 142 80 142 C54 142 34 129 34 105 C34 78 64 42 80 34 Z"
        fill="url(#dewSplashBodyGrad)"
      />

      {/* Ánh phản quang mềm ở đáy giọt nước */}
      <path
        d="M46 118 C54 134 106 134 114 118 C105 130 55 130 46 118 Z"
        fill="#A7F3D0"
        opacity="0.45"
      />

      {/* Vệt sáng bóng cong trắng mờ bên trái */}
      <path
        d="M68 48 C54 62 43 84 44 102 C44.5 107 51 106 52 100 C53 84 62 65 73 53 C76 49 71 45 68 48 Z"
        fill="url(#dewSplashGlossGrad)"
      />
      <ellipse
        cx="48"
        cy="112"
        rx="3.2"
        ry="4.5"
        transform="rotate(-14 48 112)"
        fill="#FFFFFF"
        opacity="0.58"
      />

      {/* Mũ tốt nghiệp xanh ngọc + tua vàng trên đỉnh đầu */}
      <path
        d="M57 37 C57 32 103 32 103 37 L101 51 C91 46 69 46 59 51 Z"
        fill="url(#dewSplashCapBaseGrad)"
      />
      <polygon
        points="80,14 124,30 80,43 36,30"
        fill="url(#dewSplashCapTopGrad)"
        stroke="#15803D"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <polygon points="80,17 112,29 80,38 48,29" fill="#FFFFFF" opacity="0.16" />
      <ellipse cx="80" cy="28" rx="4.5" ry="2.6" fill="#FBBF24" />
      <path
        d="M80 28 Q106 27 110 38 L110 53"
        fill="none"
        stroke="#F59E0B"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="110" cy="54" r="3.2" fill="#FBBF24" />
      <path d="M107 56 L113 56 L115 68 Q110 70 105 68 Z" fill="url(#dewSplashTasselGrad)" />

      {/* Má hồng */}
      <ellipse cx="52" cy="107" rx="8.5" ry="5" fill="#FB7185" opacity="0.42" />
      <ellipse cx="108" cy="107" rx="8.5" ry="5" fill="#FB7185" opacity="0.42" />

      {/* 2 mắt đen tròn có đốm sáng trắng nháy thật 2 nhịp */}
      <g className="dew-real-blink">
        <circle cx="63" cy="94" r="9.5" fill="#0F172A" />
        <circle cx="60" cy="90.5" r="3.4" fill="#FFFFFF" />
        <circle cx="66.2" cy="97.5" r="1.7" fill="#FFFFFF" opacity="0.9" />
      </g>
      <g className="dew-real-blink">
        <circle cx="97" cy="94" r="9.5" fill="#0F172A" />
        <circle cx="94" cy="90.5" r="3.4" fill="#FFFFFF" />
        <circle cx="100.2" cy="97.5" r="1.7" fill="#FFFFFF" opacity="0.9" />
      </g>

      {/* Miệng cười chữ D tươi tắn */}
      <path
        d="M71 102 Q80 105 89 102 C89 112 85 116 80 116 C75 116 71 112 71 102 Z"
        fill="#451A03"
      />
      <path
        d="M74.5 110.5 Q80 107.5 85.5 110.5 C84.5 114.5 75.5 114.5 74.5 110.5 Z"
        fill="#FB7185"
      />
    </svg>
  );
}

/**
 * Màn hình chờ khởi động chuẩn Duolingo cho Mobile App (< 1024px) thuộc tài khoản DewSkill.
 * Chỉ hiển thị 1 lần duy nhất mỗi phiên đăng nhập / mở app (lưu sessionStorage),
 * không ảnh hưởng Tài khoản Trung tâm.
 */
export default function DewMobileSplashLoader({
  user = null,
  triggerKey = 0,
  onFinish,
  onComplete,
}) {
  const { language, t } = useLanguage();
  const isDewSkill = isDewSkillAccount(user);
  const [visible, setVisible] = useState(() => (
    Boolean(isDewSkill && isMobileViewportNow() && !hasSeenSplashThisSession(user))
  ));
  const [isExiting, setIsExiting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const finishCbRef = useRef(onFinish || onComplete);
  finishCbRef.current = onFinish || onComplete;
  const tipText = useMemo(
    () => {
      const tip = SPLASH_TIPS[new Date().getMinutes() % SPLASH_TIPS.length];
      return t(tip.vi, tip.en);
    },
    [t],
  );

  useEffect(() => {
    if (!isDewSkill || !isMobileViewportNow() || hasSeenSplashThisSession(user)) {
      setVisible(false);
      setIsExiting(false);
      return undefined;
    }

    markSplashSeenThisSession(user);
    setVisible(true);
    setIsExiting(false);
    setProgressPct(0);

    const rafId = window.requestAnimationFrame(() => {
      setProgressPct(100);
    });

    const prefersReduced = typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdDuration = prefersReduced ? REDUCED_HOLD_MS : HOLD_MS;
    let unmountTimer = null;

    const exitTimer = window.setTimeout(() => {
      setIsExiting(true);
      unmountTimer = window.setTimeout(() => {
        setVisible(false);
        finishCbRef.current?.();
      }, EXIT_MS);
    }, holdDuration);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(exitTimer);
      if (unmountTimer) window.clearTimeout(unmountTimer);
    };
  }, [isDewSkill, triggerKey, user?.id, user?._id]);

  useEffect(() => {
    setLoginOverlay('dew-mobile-splash', Boolean(isDewSkill && visible));
    return () => setLoginOverlay('dew-mobile-splash', false);
  }, [isDewSkill, visible]);

  if (!isDewSkill || !visible) return null;

  const callName = getLearnerCallName(user, language);

  return (
    <div
      data-theme="dewskill"
      role="status"
      aria-live="polite"
      aria-label="Đang mở ứng dụng GiaSuTinHoc24h"
      className={`fixed inset-0 z-[90] lg:hidden flex flex-col items-center justify-between overflow-hidden pt-14 pb-10 px-6 bg-gradient-to-b from-[#F8FAFC] via-[#F8FAFC] to-white select-none transition-all duration-300 ease-out ${
        isExiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Các vầng sáng trang trí dịu nền */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-16 h-60 w-60 rounded-full bg-slate-300/15 blur-2xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-24 -right-20 h-56 w-56 rounded-full bg-slate-200/20 blur-2xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-slate-200/25 blur-3xl"
      />

      {/* Phần trên: Nhãn thương hiệu gọn gàng */}
      <div className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 shadow-[0_3px_10px_rgba(15,23,42,0.06)]">
        <span className="h-[7px] w-[7px] rounded-full bg-red-600 animate-pulse" aria-hidden="true" />
        <span className="text-[10.5px] font-extrabold tracking-[0.14em] text-slate-900">
          GIASUTINHOC24H
        </span>
      </div>

      {/* Phần giữa: Huy hiệu Mascot 3D + sóng nước + lời chào + thanh tiến độ + mẹo học */}
      <div className="relative z-10 flex w-full flex-col items-center">
        <div className="relative flex h-[184px] w-[184px] items-center justify-center">
          <span
            aria-hidden="true"
            className="dew-ripple-out pointer-events-none absolute h-[152px] w-[152px] rounded-full border-2 border-slate-300/60"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: '0.65s' }}
            className="dew-ripple-out pointer-events-none absolute h-[152px] w-[152px] rounded-full border-2 border-slate-300/45"
          />

          <div className="relative flex h-[148px] w-[148px] items-center justify-center rounded-full border-2 border-slate-200 bg-white shadow-[0_14px_34px_-8px_rgba(15,23,42,0.10)]">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 rounded-full border-[1.5px] border-dashed border-slate-200"
            />
            <DewMascotSplashSvg />
          </div>

          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-4 right-3 h-[18px] w-[18px] animate-pulse"
            viewBox="0 0 24 24"
          >
            <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#FACC15" />
          </svg>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-7 left-2.5 h-[13px] w-[13px] animate-pulse"
            style={{ animationDelay: '0.4s' }}
            viewBox="0 0 24 24"
          >
            <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#4ADE80" />
          </svg>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute bottom-5 right-4 h-3 w-3 animate-pulse"
            style={{ animationDelay: '0.7s' }}
            viewBox="0 0 24 24"
          >
            <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#F59E0B" />
          </svg>
        </div>

        <p className="mt-5 text-center text-[23px] font-black tracking-tight text-slate-900">
          {t(`Chào ${callName}!`, `Hello ${callName}!`)}
        </p>
        <p className="mt-1 text-center text-[13.5px] font-semibold text-slate-500">
          {t('Đang mở không gian học tập của bạn...', 'Opening your learning space...')}
        </p>

        <div className="mt-5 h-2 w-[220px] overflow-hidden rounded-full border border-slate-200 bg-slate-200">
          <div
            className="h-full rounded-full bg-red-600 transition-all duration-1000 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mt-5 flex max-w-[310px] items-center gap-2 rounded-2xl border border-slate-200 bg-white/90 px-3.5 py-2.5 shadow-[0_4px_12px_rgba(15,23,42,0.05)]">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
            <Sparkles size={13} strokeWidth={2.4} aria-hidden="true" />
          </span>
          <p className="text-left text-xs font-semibold leading-snug text-slate-600">
            {tipText}
          </p>
        </div>
      </div>

      {/* Phần đáy: Capsule trắng liền mạch che hoàn toàn viền nền ảnh logo */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="rounded-full border border-slate-200/90 bg-white px-5 py-2 shadow-sm">
          <img
            src="/brand/logo.webp"
            alt="GiaSuTinHoc24h"
            className="h-[34px] w-auto max-w-[148px] object-contain"
          />
        </div>
        <p className="mt-2 text-xs font-semibold tracking-wide text-slate-500">
          {t('Học Tin học thông minh mỗi ngày', 'Learn computer skills the smart way, every day.')}
        </p>
      </div>
    </div>
  );
}
