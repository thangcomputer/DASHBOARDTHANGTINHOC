import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Volume1, Maximize2, Minimize2, ShieldAlert } from 'lucide-react';

const YT_QUALITY_ORDER = [
  'default', 'highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny',
];

const YT_QUALITY_LABEL = {
  default: 'Auto',
  highres: '4K',
  hd2160: '4K',
  hd1440: '2K',
  hd1080: '1080p',
  hd720: '720p',
  large: '480p',
  medium: '360p',
  small: '240p',
  tiny: '144p',
};

export function youtubeQualityLabel(level) {
  const key = String(level || 'default');
  return YT_QUALITY_LABEL[key] || key;
}

export function listYouTubeQualityOptions(player) {
  let levels = [];
  try {
    levels = Array.isArray(player?.getAvailableQualityLevels?.())
      ? player.getAvailableQualityLevels()
      : [];
  } catch {
    levels = [];
  }
  const fromYt = [...new Set(
    levels.map(String).filter((q) => q && q !== 'auto' && q !== 'default'),
  )];
  const ordered = YT_QUALITY_ORDER.filter((q) => q !== 'default' && fromYt.includes(q));
  const extras = fromYt.filter((q) => !YT_QUALITY_ORDER.includes(q));
  return fromYt.length ? [...ordered, ...extras] : [];
}

/** Mức cao nhất trong danh sách YouTube báo (theo thứ tự 4K → … → 144p). */
export function highestYouTubeQuality(levels) {
  const list = Array.isArray(levels) ? levels.map(String) : [];
  return YT_QUALITY_ORDER.find((q) => q !== 'default' && list.includes(q)) || list[0] || null;
}

export function readCurrentYouTubeQuality(player) {
  try {
    const q = player?.getPlaybackQuality?.();
    if (q && q !== 'unknown') return String(q);
  } catch { /* ignore */ }
  return 'default';
}

/**
 * Best-effort gợi ý mức cao nhất (không pause/seek).
 * YouTube có thể bỏ qua - chỉ thử, không hứa hiệu lực.
 */
export function preferMaxYouTubeQuality(player) {
  if (!player) return false;
  try {
    const levels = listYouTubeQualityOptions(player);
    const best = highestYouTubeQuality(levels);
    const target = best || 'highres';
    try { player.setPlaybackQualityRange?.(target, target); } catch { /* ignore */ }
    try { player.setPlaybackQuality?.(target); } catch { /* ignore */ }
    return Boolean(best);
  } catch {
    return false;
  }
}

export function applyYouTubeQuality() {
  return false;
}

export function readStoredYouTubeQuality() {
  return 'default';
}

export function writeStoredYouTubeQuality() {
  /* no-op */
}

function formatClock(secs) {
  const s = Math.max(0, Math.floor(Number(secs) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${m}:${String(r).padStart(2, '0')}`;
}

/**
 * Custom Thắng Tin Học player chrome (brand red).
 * Parent: YT controls:0 + iframe pointer-events:none.
 */
export default function LmsBrandedPlayerChrome({
  visible = true,
  overlayVisible = false,
  hasEnded = false,
  isPlaying = false,
  currentTime = 0,
  duration = 0,
  maxSeekable = 0,
  antiSeekEnabled = true,
  /** true khi đã đủ 2/3 giây xem → cho tua tự do toàn video */
  seekUnlocked = false,
  volume = 100,
  muted = false,
  onPlay,
  onPause,
  onSeek,
  onVolumeChange,
  onToggleMute,
  isFullscreen = false,
  onToggleFullscreen = null,
  /** () => YT.Player | null - để chọn độ phân giải */
  getPlayer = null,
  /** Chất lượng thực tế từ onPlaybackQualityChange */
  actualPlaybackQuality: _actualPlaybackQuality = null,
  /** 'window': màn chờ nền xám đậm + nút phát đỏ lớn, không nhãn thương hiệu (popup video lộ trình). */
  overlayVariant = 'default',
  /** Slot hiển thị ngang hàng trên thanh điều khiển (vd: Đánh dấu đã xem). */
  rightSlot = null,
  /** Mốc câu hỏi gắn trên thanh tiến độ: [{ id, atSec, label, unlocked, completed, active }] */
  checkpoints = [],
  onSelectCheckpoint = null,
}) {
  const windowLook = overlayVariant === 'window';
  const [dragging, setDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState(0);
  const [showVol, setShowVol] = useState(false);
  const [showAntiSeekNotice, setShowAntiSeekNotice] = useState(false);
  const [actionFlash, setActionFlash] = useState(null);
  const barRef = useRef(null);
  const preferredMaxOnceRef = useRef(false);
  const noticeTimerRef = useRef(null);
  const actionFlashTimerRef = useRef(null);
  const lastActionFlashRef = useRef({ kind: 'play', at: 0 });
  const prevPlayingRef = useRef(isPlaying);

  const triggerActionFlash = useCallback((kind) => {
    const now = Date.now();
    if (now - lastActionFlashRef.current.at < 300 && lastActionFlashRef.current.kind === kind) return;
    lastActionFlashRef.current = { kind, at: now };
    if (actionFlashTimerRef.current) clearTimeout(actionFlashTimerRef.current);
    setActionFlash((prev) => ({ kind, seq: (prev?.seq ?? 0) + 1 }));
    actionFlashTimerRef.current = setTimeout(() => {
      actionFlashTimerRef.current = null;
      setActionFlash(null);
    }, 720);
  }, []);

  useEffect(() => () => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    if (actionFlashTimerRef.current) clearTimeout(actionFlashTimerRef.current);
  }, []);

  const rawDur = Math.max(0, Number(duration) || 0);
  const rawTime = Math.max(0, Number(dragging ? dragRatio * rawDur : currentTime) || 0);
  const safeDur = rawDur > 0 ? Math.max(rawDur, Math.ceil(rawTime)) : rawDur;
  const displayTime = safeDur > 0 ? Math.min(rawTime, safeDur) : rawTime;
  const liveTime = safeDur > 0
    ? Math.min(Math.max(0, Number(currentTime) || 0), safeDur)
    : Math.max(0, Number(currentTime) || 0);
  const lockSeek = antiSeekEnabled && !seekUnlocked;
  const seekCap = lockSeek
    ? Math.max(Number(maxSeekable) || 0, liveTime)
    : safeDur;
  const progressPct = safeDur > 0 ? Math.min(100, (displayTime / safeDur) * 100) : 0;
  const maxPct = safeDur > 0 ? Math.min(100, (seekCap / safeDur) * 100) : 0;
  const isAntiSeekNoticeActive = lockSeek && showAntiSeekNotice;

  const triggerAntiSeekNotice = useCallback(() => {
    if (!lockSeek) return;
    setShowAntiSeekNotice(true);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setShowAntiSeekNotice(false);
    }, 1800);
  }, [lockSeek]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const refreshQualityLevels = useCallback(() => {
    const player = typeof getPlayer === 'function' ? getPlayer() : null;
    if (player && !preferredMaxOnceRef.current) {
      if (preferMaxYouTubeQuality(player)) {
        preferredMaxOnceRef.current = true;
      }
    }
  }, [getPlayer]);

  useEffect(() => {
    if (!isPlaying) {
      preferredMaxOnceRef.current = false;
      return undefined;
    }
    refreshQualityLevels();
    return undefined;
  }, [isPlaying, refreshQualityLevels]);

  const ratioFromEvent = useCallback((clientX) => {
    const el = barRef.current;
    if (!el || safeDur <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, 0), rect.width);
    return rect.width > 0 ? x / rect.width : 0;
  }, [safeDur]);

  const clampRatio = useCallback((ratio) => {
    const r = Math.min(1, Math.max(0, ratio));
    if (!lockSeek || safeDur <= 0) return r;
    return Math.min(r, seekCap / safeDur);
  }, [lockSeek, safeDur, seekCap]);

  const commitSeek = useCallback((ratio) => {
    if (!onSeek || safeDur <= 0) return;
    const t = clampRatio(ratio) * safeDur;
    onSeek(t);
  }, [onSeek, safeDur, clampRatio]);

  useEffect(() => {
    if (!dragging) return undefined;
    const onMove = (e) => {
      e.preventDefault?.();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const rawRatio = ratioFromEvent(clientX);
      setDragRatio(clampRatio(rawRatio));
      if (lockSeek && safeDur > 0 && rawRatio * safeDur > seekCap + 0.5) {
        triggerAntiSeekNotice();
      }
    };
    const onUp = (e) => {
      const clientX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
      if (clientX != null) {
        const rawRatio = ratioFromEvent(clientX);
        commitSeek(rawRatio);
        if (lockSeek && safeDur > 0 && rawRatio * safeDur > seekCap + 0.5) {
          triggerAntiSeekNotice();
        }
      }
      setDragging(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [dragging, ratioFromEvent, commitSeek, clampRatio, lockSeek, safeDur, seekCap, triggerAntiSeekNotice]);

  const hasEndedNow = hasEnded || (safeDur > 0 && displayTime >= safeDur - 0.5);

  useEffect(() => {
    const prev = prevPlayingRef.current;
    prevPlayingRef.current = isPlaying;
    if (overlayVisible || hasEndedNow) {
      if (actionFlashTimerRef.current) {
        clearTimeout(actionFlashTimerRef.current);
        actionFlashTimerRef.current = null;
      }
      setActionFlash(null);
      return;
    }
    if (prev && !isPlaying && displayTime > 0.5) {
      triggerActionFlash('pause');
    } else if (!prev && isPlaying) {
      triggerActionFlash('play');
    }
  }, [isPlaying, overlayVisible, hasEndedNow, displayTime, triggerActionFlash]);

  if (!visible) return null;

  const VolIcon = muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const playOverlayLabel = hasEnded
    ? 'Xem lại bài học'
    : displayTime > 0.5
      ? 'Tiếp tục xem tiếp'
      : 'Nhấn để bắt đầu học';

  const renderPlayPill = (interactive) => {
    const PillTag = interactive ? 'button' : 'span';
    return (
      <PillTag
        {...(interactive ? { type: 'button', onClick: () => onPlay?.() } : {})}
        className={`mt-4 inline-flex items-center gap-2 rounded-full border border-green-400/35 bg-slate-950/70 px-4 py-1.5 text-xs sm:text-sm font-bold tracking-wide text-white shadow-lg backdrop-blur-md transition${interactive ? ' hover:border-green-300/60 hover:bg-slate-900/85 cursor-pointer' : ''}`}
      >
        <span className="h-2 w-2 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.95)]" aria-hidden="true" />
        <span>{playOverlayLabel}</span>
      </PillTag>
    );
  };

  return (
    <>
      {overlayVisible && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center px-4"
          style={{
            background: windowLook
              ? 'radial-gradient(circle at 50% 44%, rgba(34,197,94,0.16) 0%, rgba(20,28,38,0.84) 55%, rgba(11,18,28,0.94) 100%)'
              : 'radial-gradient(circle at 50% 44%, rgba(34,197,94,0.16) 0%, rgba(11,22,35,0.78) 58%, rgba(7,14,24,0.9) 100%)',
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {typeof onToggleFullscreen === 'function' ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFullscreen();
              }}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 w-9 h-9 rounded-full flex items-center justify-center bg-black/50 hover:bg-black/70 text-white border border-white/20 transition"
              aria-label={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
              title={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          ) : null}
          <div className="relative flex items-center justify-center">
            <span className="lms-play-ripple" aria-hidden="true" />
            <span className="lms-play-ripple lms-play-ripple--delay" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onPlay?.()}
              className={`lms-play-orb flex items-center justify-center cursor-pointer ${windowLook ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-16 h-16 sm:w-20 sm:h-20'}`}
              aria-label={playOverlayLabel}
            >
              <Play size={windowLook ? 36 : 28} className="relative z-10 text-white ml-1.5 drop-shadow-[0_2px_6px_rgba(21,128,61,0.55)]" fill="white" />
            </button>
          </div>
          {!windowLook || hasEnded || displayTime > 0.5 ? renderPlayPill(true) : null}
        </div>
      )}

      {!overlayVisible && (
        <button
          type="button"
          aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
          className="absolute inset-x-0 top-0 z-[16] bg-transparent border-0 p-0 cursor-pointer"
          style={{ bottom: 72 }}
          onClick={() => {
            if (isPlaying) {
              if (!hasEndedNow) triggerActionFlash('pause');
              onPause?.();
            } else {
              if (!hasEndedNow) triggerActionFlash('play');
              onPlay?.();
            }
          }}
        />
      )}

      {!overlayVisible && !hasEndedNow && actionFlash && (
        <div
          key={actionFlash.seq}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[18] flex items-center justify-center"
        >
          <div className="lms-play-flash relative flex items-center justify-center">
            <span className="lms-play-ripple" aria-hidden="true" />
            <span className="lms-play-ripple lms-play-ripple--delay" aria-hidden="true" />
            <div className={`lms-play-orb flex items-center justify-center text-white ${windowLook ? 'w-20 h-20 sm:w-[88px] sm:h-[88px]' : 'w-[72px] h-[72px] sm:w-20 sm:h-20'}`}>
              {actionFlash.kind === 'pause' ? (
                <Pause size={windowLook ? 34 : 28} className="relative z-10 text-white drop-shadow-[0_2px_6px_rgba(21,128,61,0.55)]" fill="white" />
              ) : (
                <Play size={windowLook ? 36 : 28} className="relative z-10 text-white ml-1 drop-shadow-[0_2px_6px_rgba(21,128,61,0.55)]" fill="white" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Thông báo HUD giữa màn hình khi kéo tua video có bật tính năng chống tua */}
      {!overlayVisible && isAntiSeekNoticeActive && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-[25] flex items-center justify-center px-4 animate-in fade-in zoom-in-95 duration-150 select-none">
          <div className="inline-flex items-center gap-2 rounded-2xl bg-black/85 backdrop-blur-md px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-black text-white shadow-2xl border border-emerald-500/50">
            <span className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
              <ShieldAlert size={13} className="sm:scale-110" />
            </span>
            <span>Chống tua video</span>
          </div>
        </div>
      )}

      {!overlayVisible && (
        <div
          className={`absolute inset-x-0 bottom-0 z-[30] px-2.5 sm:px-4 pt-6 sm:pt-8 pb-2 sm:pb-3 transition-opacity duration-200 ${!isPlaying || dragging || showVol
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto'
            }`}
          style={{ background: 'linear-gradient(to top, rgba(8,15,28,0.95) 0%, rgba(8,15,28,0.65) 60%, transparent 100%)' }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div
            ref={barRef}
            role="slider"
            aria-valuemin={0}
            aria-valuemax={Math.floor(safeDur)}
            aria-valuenow={Math.floor(displayTime)}
            aria-label="Tiến độ video"
            tabIndex={0}
            className="relative h-6 sm:h-8 flex items-center cursor-pointer touch-none select-none mb-1 sm:mb-2"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const rawRatio = ratioFromEvent(e.clientX);
              if (lockSeek && safeDur > 0 && rawRatio * safeDur > seekCap + 0.5) {
                triggerAntiSeekNotice();
                return;
              }
              const ratio = clampRatio(rawRatio);
              setDragRatio(ratio);
              setDragging(true);
              commitSeek(ratio);
            }}
            onTouchStart={(e) => {
              e.stopPropagation();
              const rawRatio = ratioFromEvent(e.touches[0].clientX);
              if (lockSeek && safeDur > 0 && rawRatio * safeDur > seekCap + 0.5) {
                triggerAntiSeekNotice();
                return;
              }
              const ratio = clampRatio(rawRatio);
              setDragRatio(ratio);
              setDragging(true);
              commitSeek(ratio);
            }}
            onKeyDown={(e) => {
              if (!safeDur) return;
              if (e.key === 'ArrowRight') {
                if (lockSeek && displayTime + 5 > seekCap + 0.5) {
                  triggerAntiSeekNotice();
                  if (seekCap > displayTime + 0.25) {
                    commitSeek(seekCap / safeDur);
                  }
                  return;
                }
                commitSeek((displayTime + 5) / safeDur);
              }
              if (e.key === 'ArrowLeft') {
                commitSeek(Math.max(0, displayTime - 5) / safeDur);
              }
            }}
          >
            <div className="absolute inset-x-0 h-2.5 rounded-full bg-white/20">
              {lockSeek && maxPct > 0 && maxPct < 100 && (
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-white/35"
                  style={{ width: `${maxPct}%` }}
                />
              )}
              <div
                className="absolute inset-y-0 left-0 rounded-full"
                style={{
                  width: `${progressPct}%`,
                  background: 'linear-gradient(90deg, #4ade80 0%, #22c55e 65%, #16a34a 100%)',
                }}
              />
              {safeDur > 0 && Array.isArray(checkpoints) && checkpoints.map((cp, idx) => {
                const leftPct = Math.min(96, Math.max(4, ((Number(cp.atSec) || 0) / safeDur) * 100));
                const clickable = Boolean(cp.unlocked && onSelectCheckpoint);
                return (
                  <button
                    key={cp.id || idx}
                    type="button"
                    title={`Mốc ${idx + 1} (${formatClock(cp.atSec)})`}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (clickable) onSelectCheckpoint(cp);
                    }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 px-1 text-[10px] font-black transition ${cp.completed
                      ? 'border-white bg-green-500 text-white shadow'
                      : cp.unlocked
                        ? (cp.active ? 'scale-110 border-white bg-green-400 text-slate-950 shadow-md ring-2 ring-green-300/80' : 'border-white bg-green-600 text-white shadow hover:scale-110')
                        : 'cursor-default border-white/60 bg-slate-600 text-white/80'
                      }`}
                    style={{ left: `${leftPct}%` }}
                  >
                    {cp.completed ? '✓' : (cp.label || idx + 1)}
                  </button>
                );
              })}
              <div
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 z-20 w-4 h-4 rounded-full bg-white shadow border border-green-300"
                style={{ left: `calc(${progressPct}% - 8px)` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isPlaying) {
                  if (!hasEndedNow) triggerActionFlash('pause');
                  onPause?.();
                } else {
                  if (!hasEndedNow) triggerActionFlash('play');
                  onPlay?.();
                }
              }}
              className="shrink-0 w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-white border border-white/40 transition hover:scale-105 active:scale-95"
              style={{
                background: 'linear-gradient(180deg, #4ade80 0%, #22c55e 48%, #16a34a 100%)',
                boxShadow: '0 4px 14px rgba(22,163,74,0.38), inset 0 1.5px 0 rgba(255,255,255,0.4)',
              }}
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            >
              {isPlaying
                ? <Pause size={15} fill="white" className="text-white" />
                : <Play size={15} fill="white" className="text-white ml-0.5" />}
            </button>

            <span className="text-[11px] sm:text-xs font-bold tabular-nums text-white shrink-0">
              {formatClock(displayTime)}
            </span>
            <span className="text-[11px] sm:text-xs font-bold tabular-nums text-slate-400 shrink-0">
              / {formatClock(safeDur)}
            </span>

            <div className="flex-1" />

            {rightSlot}

            {typeof onToggleFullscreen === 'function' ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFullscreen();
                }}
                className="shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white border border-white/20 transition"
                aria-label={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
                title={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
              >
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            ) : null}

            <div
              className="relative flex items-center gap-1.5"
              onMouseEnter={() => setShowVol(true)}
              onMouseLeave={() => setShowVol(false)}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute?.();
                }}
                className="shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white border border-white/20 transition"
                aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}
              >
                <VolIcon size={15} />
              </button>
              <div className={`overflow-hidden transition-all duration-200 ${showVol ? 'w-20 sm:w-24 opacity-100' : 'w-0 opacity-0 sm:w-20 sm:opacity-100'}`}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onVolumeChange?.(v);
                  }}
                  className="w-full h-1.5 accent-emerald-400 cursor-pointer"
                  aria-label="Âm lượng"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
