import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import GiaSuTinHoc24hMascotAvatar from '../student/dailyPractice/GiaSuTinHoc24hMascotAvatar';
import { getGiaSuTinHoc24hMascotById } from '../../constants/giaSuTinHoc24hMascots';
import { useGiaSuTinHoc24hMascotState } from '../../utils/dewMascotAccessory';
import {
  cancelMascotSpeech,
  isDewVoiceEnabled,
  speakMascot,
} from '../../utils/dewMascotVoice';
import {
  hasAnyBlockingStartupOverlay,
  subscribeLoginOverlays,
} from '../../utils/loginOverlayGate';

const COACH_SPOKEN_STORAGE_KEY = 'dew_coach_spoken_v1';
const AUTO_SPOKEN_KEYS = new Set();
const BUBBLE_FADE_MS = 4700;
const BUBBLE_HIDE_MS = 5000;
const OVERLAY_SETTLE_DELAY_MS = 650;

export function resetCoachSpokenSession() {
  AUTO_SPOKEN_KEYS.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(COACH_SPOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

function isFirstLoginSessionUser() {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem('student_user');
    if (!raw) return false;
    const u = JSON.parse(raw);
    return u?.isFirstLoginSession === true || u?.isFirstLogin === true;
  } catch {
    return false;
  }
}

function getCurrentCoachUserScope() {
  if (typeof window === 'undefined') return 'guest';
  try {
    const raw = window.localStorage.getItem('student_user');
    if (!raw) return 'guest';
    const u = JSON.parse(raw);
    return String(u?.id || u?._id || u?.phone || 'guest');
  } catch {
    return 'guest';
  }
}

function readPersistedSpokenKeys() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COACH_SPOKEN_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function resolveCoachPersistKey(speakKey) {
  const base = String(speakKey || 'coach').trim() || 'coach';
  return `${getCurrentCoachUserScope()}:${base}`;
}

function hasCoachSpokenOnce(persistKey) {
  if (!persistKey) return false;
  if (AUTO_SPOKEN_KEYS.has(persistKey)) return true;
  const persisted = readPersistedSpokenKeys();
  persisted.forEach((k) => AUTO_SPOKEN_KEYS.add(k));
  return AUTO_SPOKEN_KEYS.has(persistKey);
}

function markCoachSpokenOnce(persistKey) {
  if (!persistKey) return;
  AUTO_SPOKEN_KEYS.add(persistKey);
  if (typeof window === 'undefined') return;
  try {
    const next = Array.from(new Set([...readPersistedSpokenKeys(), persistKey])).slice(-120);
    window.localStorage.setItem(COACH_SPOKEN_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Hook điều khiển hiệu ứng gõ chữ từng ký tự, phát âm giọng Hạt Nước
 * và đồng bộ trạng thái đứng nhún + miệng mấp máy.
 * Chỉ tự động nói 1 lần duy nhất khi vào trang; load lại trang hoặc quay lại sẽ không tự nói nữa
 * (học viên vẫn bấm nút loa / Hạt Nước để nghe lại bất cứ lúc nào).
 */
export function useDewMascotCoach({
  message = '',
  lang = 'vi',
  autoSpeak = false,
  speakKey = '',
  charIntervalMs = 24,
} = {}) {
  const cleanMsg = String(message || '').trim();
  const persistKey = resolveCoachPersistKey(speakKey);
  const suppressFirstLogin = autoSpeak && isFirstLoginSessionUser();
  const [overlaysCleared, setOverlaysCleared] = useState(() => (
    !autoSpeak || suppressFirstLogin || !hasAnyBlockingStartupOverlay()
  ));
  const [manualOpen, setManualOpen] = useState(false);
  const canAutoPresent = manualOpen || (!suppressFirstLogin && (!autoSpeak || overlaysCleared));

  const [visibleLen, setVisibleLen] = useState(() => (
    cleanMsg && canAutoPresent && hasCoachSpokenOnce(persistKey) ? cleanMsg.length : 0
  ));
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isBubbleVisible, setIsBubbleVisible] = useState(() => Boolean(cleanMsg && canAutoPresent));
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [bubbleCycle, setBubbleCycle] = useState(0);
  const [typewriterRun, setTypewriterRun] = useState(0);
  const speakingOwnedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (speakingOwnedRef.current) {
        speakingOwnedRef.current = false;
        cancelMascotSpeech();
      }
    };
  }, []);

  // Chờ tất cả splash, popup, modal & tác vụ kiểm tra đầu phiên đóng hoàn toàn rồi mới cho chào
  useEffect(() => {
    if (!autoSpeak || suppressFirstLogin) {
      setOverlaysCleared(!suppressFirstLogin);
      return undefined;
    }
    let settleTimer = null;
    const evaluate = () => {
      if (hasAnyBlockingStartupOverlay()) {
        if (settleTimer) {
          window.clearTimeout(settleTimer);
          settleTimer = null;
        }
        setOverlaysCleared(false);
        if (speakingOwnedRef.current) {
          speakingOwnedRef.current = false;
          cancelMascotSpeech();
          if (mountedRef.current) setIsSpeaking(false);
        }
        return;
      }
      if (settleTimer) return;
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        if (mountedRef.current && !hasAnyBlockingStartupOverlay()) {
          setOverlaysCleared(true);
        }
      }, OVERLAY_SETTLE_DELAY_MS);
    };
    evaluate();
    const unsubscribe = subscribeLoginOverlays(evaluate);
    return () => {
      unsubscribe();
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [autoSpeak, suppressFirstLogin, persistKey]);

  // Mở lại bong bóng mỗi khi được phép hiển thị hoặc vừa đổi chặng / đổi câu thoại
  useEffect(() => {
    if (!cleanMsg || !canAutoPresent) {
      setIsBubbleVisible(false);
      setIsFadingOut(false);
      return;
    }
    setIsBubbleVisible(true);
    setIsFadingOut(false);
    setBubbleCycle((c) => c + 1);
  }, [cleanMsg, persistKey, canAutoPresent]);

  // Bộ đếm tự ẩn tối đa 5 giây khi bong bóng đang hiện
  useEffect(() => {
    if (!isBubbleVisible || !cleanMsg || !canAutoPresent) return undefined;
    setIsFadingOut(false);
    const fadeTimer = window.setTimeout(() => {
      if (mountedRef.current) setIsFadingOut(true);
    }, BUBBLE_FADE_MS);
    const hideTimer = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setIsBubbleVisible(false);
      setIsFadingOut(false);
    }, BUBBLE_HIDE_MS);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [isBubbleVisible, cleanMsg, bubbleCycle, canAutoPresent]);

  // Typewriter effect: chạy lần đầu sau khi mọi popup đã ẩn hoặc khi người dùng bấm Hạt Nước gọi lại
  useEffect(() => {
    if (!cleanMsg || !canAutoPresent) {
      setVisibleLen(0);
      return undefined;
    }
    if (typewriterRun === 0 && hasCoachSpokenOnce(persistKey)) {
      setVisibleLen(cleanMsg.length);
      return undefined;
    }
    setVisibleLen(1);
    let idx = 1;
    const timer = window.setInterval(() => {
      idx += 1;
      if (idx >= cleanMsg.length) {
        setVisibleLen(cleanMsg.length);
        window.clearInterval(timer);
      } else {
        setVisibleLen(idx);
      }
    }, charIntervalMs);
    return () => window.clearInterval(timer);
  }, [cleanMsg, charIntervalMs, persistKey, typewriterRun, canAutoPresent]);

  const speakNow = useCallback((force = true, { replayTypewriter = false } = {}) => {
    if (!cleanMsg) return;
    setManualOpen(true);
    setIsBubbleVisible(true);
    setIsFadingOut(false);
    setBubbleCycle((c) => c + 1);
    if (replayTypewriter) {
      setTypewriterRun((r) => r + 1);
    } else {
      setVisibleLen(cleanMsg.length);
    }
    speakingOwnedRef.current = true;
    setIsSpeaking(true);
    const started = speakMascot(cleanMsg, {
      lang,
      force,
      onEnd: () => {
        speakingOwnedRef.current = false;
        if (mountedRef.current) setIsSpeaking(false);
      },
    });
    if (!started) {
      speakingOwnedRef.current = false;
      setIsSpeaking(false);
    }
  }, [cleanMsg, lang]);

  // Chạm vào Hạt Nước: gọi lại bong bóng, gõ chữ + đọc lại và đếm lại thời gian tự ẩn
  const summonCoach = useCallback(() => {
    speakNow(true, { replayTypewriter: true });
  }, [speakNow]);

  // Tự động đọc đúng 1 lần duy nhất sau khi popup đầu phiên ẩn hết (chỉ tài khoản cũ; tài khoản mới không tự đọc lần đầu)
  useEffect(() => {
    if (!autoSpeak || !cleanMsg || suppressFirstLogin || !overlaysCleared) return undefined;
    if (hasCoachSpokenOnce(persistKey)) return undefined;

    const timer = window.setTimeout(() => {
      if (!mountedRef.current || hasAnyBlockingStartupOverlay()) return;
      if (hasCoachSpokenOnce(persistKey)) return;
      markCoachSpokenOnce(persistKey);
      if (!isDewVoiceEnabled()) return;
      speakingOwnedRef.current = true;
      setIsSpeaking(true);
      const started = speakMascot(cleanMsg, {
        lang,
        force: false,
        onEnd: () => {
          speakingOwnedRef.current = false;
          if (mountedRef.current) setIsSpeaking(false);
        },
      });
      if (!started) {
        speakingOwnedRef.current = false;
        setIsSpeaking(false);
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [autoSpeak, cleanMsg, lang, persistKey, suppressFirstLogin, overlaysCleared]);

  const isTyping = cleanMsg.length > 0 && visibleLen < cleanMsg.length;
  const typedText = cleanMsg.slice(0, visibleLen);
  const isTalking = isTyping || isSpeaking;

  const revealOrReplay = useCallback(() => {
    if (isTyping) {
      setVisibleLen(cleanMsg.length);
      setIsFadingOut(false);
      setBubbleCycle((c) => c + 1);
      return;
    }
    speakNow(true);
  }, [cleanMsg.length, isTyping, speakNow]);

  return {
    fullText: cleanMsg,
    typedText,
    isTyping,
    isSpeaking,
    isTalking,
    isBubbleVisible,
    isFadingOut,
    speakNow,
    summonCoach,
    revealOrReplay,
  };
}

/**
 * Hạt Nước đứng nhún nhẹ + miệng mấp máy khi đang gõ chữ hoặc đang đọc thoại.
 */
export function DewMascotCoachAvatar({
  size = 80,
  mascotId,
  isTalking = false,
  framed = false,
  blendOnLight = false,
  className = '',
  onClick,
}) {
  const { equippedMascotId } = useGiaSuTinHoc24hMascotState();
  const resolved = getGiaSuTinHoc24hMascotById(mascotId !== undefined ? mascotId : equippedMascotId);
  const mouth = resolved?.mouth || { cx: 49.8, cy: 63.9, w: 10.2, h: 6.2, skin: '#B0E038' };

  return (
    <span
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(e);
        }
      } : undefined}
      aria-label={onClick ? 'Nghe Hạt Nước nói lại' : undefined}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        isTalking ? 'dew-coach-talk' : 'dew-coach-idle'
      } ${onClick ? 'cursor-pointer' : ''} ${className}`.trim()}
    >
      <span className="relative inline-flex shrink-0 items-center justify-center">
        <GiaSuTinHoc24hMascotAvatar
          size={size}
          mascotId={mascotId}
          framed={framed}
          blendOnLight={blendOnLight}
        />
        {isTalking ? (
          <span
            aria-hidden="true"
            style={{
              left: `${mouth.cx}%`,
              top: `${mouth.cy}%`,
              width: `${mouth.w}%`,
              height: `${mouth.h}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-none absolute flex items-center justify-center"
          >
            <span
              style={{
                background: `radial-gradient(ellipse at center, ${mouth.skin} 56%, transparent 100%)`,
              }}
              className="pointer-events-none absolute -inset-[28%] rounded-full"
            />
            <span
              style={{
                borderRadius: '32% 32% 58% 58% / 28% 28% 72% 72%',
              }}
              className="dew-coach-mouth relative flex h-full w-full items-end justify-center overflow-hidden bg-[#5C1010] shadow-[inset_0_1px_2px_rgba(30,4,4,0.65)]"
            >
              <span className="h-[52%] w-[68%] translate-y-[12%] rounded-t-full bg-[#FB7185]" />
            </span>
          </span>
        ) : null}
      </span>
    </span>
  );
}

/**
 * Bong bóng thoại kính mờ kèm chữ gõ từng ký tự, đuôi mũi tên hướng về Hạt Nước và nút loa nghe lại.
 * - tone: 'light' (trên nền sáng Trang Tổng quan) | 'banner' (trên banner xanh lá Chặng đang học)
 * - tail: 'right' (Desktop, nằm bên trái Hạt Nước) | 'top-right' (Mobile, nằm dưới Hạt Nước)
 */
export function DewMascotCoachBubble({
  text = '',
  isTyping = false,
  isSpeaking = false,
  isVisible = true,
  isFadingOut = false,
  floating = false,
  tone = 'light',
  tail = 'right',
  compact = false,
  onSpeak,
  onBubbleClick,
  className = '',
}) {
  if (!text || !isVisible) return null;

  if (floating) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          onBubbleClick?.();
        }}
        className={`absolute z-30 right-[calc(100%+10px)] top-0 bg-white/95 backdrop-blur-md text-slate-800 rounded-2xl border border-white shadow-[0_10px_28px_rgba(15,23,42,0.14)] px-3 py-2 pr-8 w-[205px] sm:w-[235px] text-[11.5px] sm:text-xs font-semibold leading-snug text-left transition-all duration-300 cursor-pointer ${
          isFadingOut
            ? 'opacity-0 -translate-y-1 scale-95 pointer-events-none'
            : 'opacity-100 translate-y-0 scale-100'
        } ${className}`.trim()}
      >
        {/* Đuôi mũi tên trỏ sang phải về phía đầu/miệng Hạt Nước */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-[6px] top-5 h-3 w-3 rotate-45 border-r border-t border-white bg-white/95"
        />

        <p className="min-w-0 text-slate-800">
          <span>{text}</span>
          {isTyping ? (
            <span
              aria-hidden="true"
              className="dew-coach-cursor ml-0.5 inline-block h-[11px] w-[2px] align-middle bg-red-600"
            />
          ) : null}
        </p>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSpeak?.();
          }}
          aria-label="Nghe Hạt Nước nói"
          title="Nghe Hạt Nước nói"
          className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer !shadow-none ${
            isSpeaking ? 'ring-2 ring-emerald-300' : ''
          }`}
        >
          <Volume2 size={12} className={isSpeaking ? 'animate-pulse' : ''} aria-hidden="true" />
        </button>
      </div>
    );
  }

  const isBanner = tone === 'banner';

  const surfaceClass = isBanner
    ? 'bg-white/22 backdrop-blur-md border border-white/40 text-white shadow-[0_6px_16px_-6px_rgba(15,23,42,0.18)]'
    : 'bg-white/90 backdrop-blur-md border border-[#FECACA] text-slate-800 shadow-[0_6px_18px_-6px_rgba(166,30,30,0.16)]';

  const tailSurfaceClass = isBanner
    ? 'bg-white/30 border-white/40'
    : 'bg-white/95 border-[#FECACA]';

  const speakerBtnClass = isBanner
    ? `bg-white/25 text-white border border-white/40 hover:bg-white/35 ${isSpeaking ? 'ring-2 ring-white/70' : ''}`
    : `bg-[#FEF2F2] text-red-600 border border-[#FECACA] hover:bg-[#FEE2E2] ${isSpeaking ? 'ring-2 ring-[#F87171]' : ''}`;

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onBubbleClick?.();
      }}
      className={`relative flex items-center justify-between gap-2 rounded-2xl transition-all duration-300 ${
        compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
      } ${surfaceClass} ${
        isFadingOut ? 'opacity-0 -translate-y-1 scale-95 pointer-events-none' : 'opacity-100 translate-y-0 scale-100'
      } ${className}`.trim()}
    >
      {/* Đuôi mũi tên hướng về phía Hạt Nước */}
      {tail === 'right' ? (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -right-[6px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-r border-t ${tailSurfaceClass}`}
        />
      ) : tail === 'top-right' ? (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-[6px] right-7 h-2.5 w-2.5 rotate-45 border-l border-t ${tailSurfaceClass}`}
        />
      ) : null}

      <p
        className={`min-w-0 flex-1 font-semibold leading-snug ${
          compact ? 'text-[11.5px] sm:text-xs' : 'text-xs sm:text-[12.5px]'
        } ${isBanner ? 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.12)]' : 'text-slate-700'}`}
      >
        <span>{text}</span>
        {isTyping ? (
          <span
            aria-hidden="true"
            className={`dew-coach-cursor ml-0.5 inline-block h-[11px] w-[2px] align-middle ${
              isBanner ? 'bg-white' : 'bg-red-600'
            }`}
          />
        ) : null}
      </p>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSpeak?.();
        }}
        aria-label="Nghe Hạt Nước nói"
        title="Nghe Hạt Nước nói"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition cursor-pointer !shadow-none ${speakerBtnClass}`}
      >
        <Volume2 size={13} className={isSpeaking ? 'animate-pulse' : ''} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Component <DewMascotCoach /> hoàn chỉnh (bong bóng kính mờ nổi lớp trên bên trái + Hạt Nước đứng nhún bên phải).
 */
export default function DewMascotCoach({
  message = '',
  lang = 'vi',
  autoSpeak = false,
  speakKey = '',
  tone = 'light',
  tail = 'right',
  floating = true,
  mascotSize = 80,
  framed = false,
  blendOnLight = false,
  compact = false,
  bubbleClassName = '',
  avatarClassName = '',
  className = '',
}) {
  const coach = useDewMascotCoach({ message, lang, autoSpeak, speakKey });

  return (
    <div className={`relative z-30 inline-flex items-center gap-2.5 ${className}`.trim()}>
      <DewMascotCoachBubble
        text={coach.typedText}
        isTyping={coach.isTyping}
        isSpeaking={coach.isSpeaking}
        isVisible={coach.isBubbleVisible}
        isFadingOut={coach.isFadingOut}
        floating={floating}
        tone={tone}
        tail={tail}
        compact={compact}
        onSpeak={() => coach.speakNow(true)}
        onBubbleClick={coach.revealOrReplay}
        className={bubbleClassName}
      />
      <DewMascotCoachAvatar
        size={mascotSize}
        isTalking={coach.isTalking}
        framed={framed}
        blendOnLight={blendOnLight}
        className={avatarClassName}
        onClick={coach.summonCoach}
      />
    </div>
  );
}
