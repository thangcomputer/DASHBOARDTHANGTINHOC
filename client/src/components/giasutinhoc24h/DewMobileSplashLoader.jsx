import { useEffect, useMemo, useRef, useState } from 'react';
import { isGiaSuTinHoc24hAccount } from '../../utils/giaSuTinHoc24hTheme';
import { prefersReducedMotion } from '../../utils/motionPreference';
import { getLearnerCallName } from '../../utils/dewMascotVoice';
import { setLoginOverlay } from '../../utils/loginOverlayGate';
import { useLanguage } from '../../context/LanguageContext';

export const DEW_SPLASH_SEEN_KEY = 'dew_mobile_splash_seen';
// Cả màn chào dài 3 giây, khớp với thời lượng các keyframe dew-hello-*.
const HOLD_MS = 2800;
const REDUCED_HOLD_MS = 220;
const EXIT_MS = 200;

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
 * SVG Hạt Nước GiaSuTinHoc24h bóng 3D (không nền trắng) với 2 mắt nháy thật (dew-real-blink),
 * vệt sáng bóng cong trắng mờ, má hồng, miệng cười chữ D và mũ tốt nghiệp tua vàng.
 */
function DewMascotSplashSvg() {
  return (
    <svg
      viewBox="0 0 160 160"
      className="dew-hello-mascot h-full w-full drop-shadow-[0_14px_22px_rgba(22,163,74,0.25)]"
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
      <g className="dew-hello-eye-l">
        <circle cx="63" cy="94" r="9.5" fill="#0F172A" />
        <circle cx="60" cy="90.5" r="3.4" fill="#FFFFFF" />
        <circle cx="66.2" cy="97.5" r="1.7" fill="#FFFFFF" opacity="0.9" />
      </g>
      <g className="dew-hello-eye-r">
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
      <path className="dew-hello-wink" d="M87 96 Q97 85 107 96" fill="none" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Màn hình chờ khởi động chuẩn Duolingo cho Mobile App (< 1024px) thuộc tài khoản GiaSuTinHoc24h.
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
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount(user);
  const [visible, setVisible] = useState(() => (
    Boolean(isGiaSuTinHoc24h && isMobileViewportNow() && !hasSeenSplashThisSession(user))
  ));
  const [isExiting, setIsExiting] = useState(false);
  const finishCbRef = useRef(onFinish || onComplete);
  finishCbRef.current = onFinish || onComplete;
  const runRef = useRef(null);
  const leaveRef = useRef(() => {});
  const tipText = useMemo(
    () => {
      const tip = SPLASH_TIPS[new Date().getMinutes() % SPLASH_TIPS.length];
      return t(tip.vi, tip.en);
    },
    [t],
  );

  useEffect(() => {
    const runKey = `${getUserSplashId(user)}|${triggerKey}`;
    const running = runRef.current?.key === runKey && !runRef.current.done;
    if (!isGiaSuTinHoc24h || !isMobileViewportNow() || (!running && hasSeenSplashThisSession(user))) {
      setVisible(false);
      setIsExiting(false);
      return undefined;
    }

    if (!running) runRef.current = { key: runKey, startedAt: Date.now(), done: false };
    const run = runRef.current;
    markSplashSeenThisSession(user);
    setVisible(true);
    setIsExiting(false);

    const holdDuration = prefersReducedMotion() ? REDUCED_HOLD_MS : HOLD_MS;
    let leaving = false;
    let unmountTimer = null;
    let exitTimer = null;
    const leave = () => {
      if (leaving) return;
      leaving = true;
      window.clearTimeout(exitTimer);
      setIsExiting(true);
      unmountTimer = window.setTimeout(() => {
        run.done = true;
        setVisible(false);
        finishCbRef.current?.();
      }, EXIT_MS);
    };
    leaveRef.current = leave;
    exitTimer = window.setTimeout(leave, Math.max(0, holdDuration - (Date.now() - run.startedAt)));

    return () => {
      window.clearTimeout(exitTimer);
      if (unmountTimer) window.clearTimeout(unmountTimer);
    };
  }, [isGiaSuTinHoc24h, triggerKey, user?.id, user?._id]);

  useEffect(() => {
    setLoginOverlay('dew-mobile-splash', Boolean(isGiaSuTinHoc24h && visible));
    return () => setLoginOverlay('dew-mobile-splash', false);
  }, [isGiaSuTinHoc24h, visible]);

  if (!isGiaSuTinHoc24h || !visible) return null;

  const callName = getLearnerCallName(user, language);

  return (
    <div
      data-theme="giasutinhoc24h"
      role="status"
      aria-live="polite"
      aria-label="Đang mở ứng dụng GiaSuTinHoc24h"
      onClick={() => leaveRef.current()}
      className={`fixed inset-0 z-[1000000] lg:hidden flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-white px-7 pb-16 select-none transition-all duration-200 ease-out ${
        isExiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <div className="dew-hello-bubble relative rounded-[18px] border-2 border-slate-200 bg-slate-50 px-5 py-2.5 text-center text-[19px] font-extrabold text-slate-900">
        {t(`Chào ${callName}!`, `Hello ${callName}!`)}
        <span
          aria-hidden="true"
          className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-slate-200 bg-slate-50"
        />
      </div>

      <div className="relative mt-4 h-[min(210px,28vh)] w-[min(210px,28vh)]">
        <DewMascotSplashSvg />
        <svg aria-hidden="true" className="dew-hello-star absolute right-1 top-1/4 h-[26px] w-[26px]" viewBox="0 0 24 24">
          <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#FACC15" />
        </svg>
      </div>

      <div className="mt-3.5 h-4 w-[230px] overflow-hidden rounded-full bg-slate-200">
        <div className="dew-hello-fill relative h-full w-full rounded-full bg-[#c62828]">
          <span aria-hidden="true" className="absolute left-2.5 right-2.5 top-[3px] h-1 rounded-full bg-white/40" />
        </div>
      </div>
      <p className="mt-4 text-center text-[13.5px] font-semibold text-slate-500">
        {t('Đang mở không gian học tập của bạn...', 'Opening your learning space...')}
      </p>
      <p className="mt-6 max-w-[260px] text-center text-xs font-semibold leading-relaxed text-slate-500">
        {tipText}
      </p>

      <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+20px)] flex flex-col items-center gap-2">
        <button type="button" className="px-3 py-1 text-[11.5px] font-semibold text-slate-500">
          {t('Chạm để bỏ qua', 'Tap to skip')}
        </button>
      </div>
    </div>
  );
}
