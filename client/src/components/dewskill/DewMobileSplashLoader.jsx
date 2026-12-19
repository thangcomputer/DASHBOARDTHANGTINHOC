import { useEffect, useRef, useState } from 'react';
import { isDewSkillAccount } from '../../utils/dewskillTheme';
import { getLearnerCallName } from '../../utils/dewMascotVoice';
import { setLoginOverlay } from '../../utils/loginOverlayGate';

export const DEW_SPLASH_SEEN_KEY = 'dew_mobile_splash_seen';
const HOLD_MS = 1200;
const REDUCED_HOLD_MS = 400;
const EXIT_MS = 300;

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
      className="dew-splash-bounce relative z-10 h-32 w-32 drop-shadow-[0_12px_22px_rgba(5,150,105,0.22)]"
      role="img"
      aria-label="Hạt Nước GiaSuTinHoc24h"
    >
      <defs>
        <radialGradient id="dewSplashBodyGrad" cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#D9F99D" />
          <stop offset="30%" stopColor="#A3E635" />
          <stop offset="68%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#059669" />
        </radialGradient>
        <linearGradient id="dewSplashGlossGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="dewSplashCapTopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="dewSplashCapBaseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="45%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="dewSplashArmGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#84CC16" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id="dewSplashFootGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#15803D" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
        <linearGradient id="dewSplashTasselGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {/* Bóng tiếp xúc nhẹ */}
      <ellipse cx="80" cy="148" rx="34" ry="7" fill="#059669" opacity="0.16" />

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
        stroke="#047857"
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
  const isDewSkill = isDewSkillAccount(user);
  const [visible, setVisible] = useState(() => (
    Boolean(isDewSkill && isMobileViewportNow() && !hasSeenSplashThisSession(user))
  ));
  const [isExiting, setIsExiting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const finishCbRef = useRef(onFinish || onComplete);
  finishCbRef.current = onFinish || onComplete;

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

  const callName = getLearnerCallName(user, 'vi');
  const greetingText = `Chào ${callName}, đang mở trang học...`;

  return (
    <div
      data-theme="dewskill"
      role="status"
      aria-live="polite"
      aria-label="Đang mở ứng dụng GiaSuTinHoc24h"
      className={`fixed inset-0 z-[90] lg:hidden flex flex-col items-center justify-between py-12 px-6 bg-gradient-to-b from-[#F7FEE7] via-[#F0FDF4] to-[#F8FFFA] select-none transition-all duration-300 ease-out ${
        isExiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Phần trên cân đối */}
      <div className="h-8" aria-hidden="true" />

      {/* Phần giữa: Vòng sóng nước + SVG Hạt Nước nháy mắt thật + lời chào + thanh tiến độ mảnh */}
      <div className="flex flex-col items-center">
        <div className="relative flex h-40 w-40 items-center justify-center">
          <span
            aria-hidden="true"
            className="dew-ripple-out pointer-events-none absolute h-36 w-36 rounded-full border-2 border-[#4ADE80]/45"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: '0.65s' }}
            className="dew-ripple-out pointer-events-none absolute h-36 w-36 rounded-full border-2 border-[#65E01B]/35"
          />
          <DewMascotSplashSvg />
        </div>

        <p className="mt-5 text-center text-base font-bold text-slate-800">
          {greetingText}
        </p>

        <div className="mt-3 h-1.5 w-40 overflow-hidden rounded-full bg-[#DCFCE7]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#65E01B] via-[#22C55E] to-[#16A34A] transition-all duration-1000 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Phần đáy: Logo DewSkill + dòng Thắng Tin Học bên dưới */}
      <div className="flex flex-col items-center text-center">
        <img
          src="/brand/logo.webp"
          alt="GiaSuTinHoc24h"
          className="h-10 w-auto max-w-[180px] object-contain"
        />
        <p className="mt-1 text-xs font-medium text-slate-500">
          Thắng Tin Học
        </p>
      </div>
    </div>
  );
}
