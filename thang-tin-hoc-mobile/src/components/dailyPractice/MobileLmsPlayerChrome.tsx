import { brandScale } from '../../theme/tokens';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
import {
  Maximize2, Minimize2, Pause, Play, ShieldAlert, Volume1, Volume2, VolumeX,
} from 'lucide-react-native';
import { BrandPlayOrb } from '../BrandPlayOrb';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';

type TrackPressEvent = {
  nativeEvent?: {
    locationX?: number;
    offsetX?: number;
    pageX?: number;
    clientX?: number;
    touches?: Array<{ pageX?: number; clientX?: number }>;
  };
  clientX?: number;
};

function resolveTrackPosition(
  e: TrackPressEvent,
  trackRef: React.RefObject<React.ComponentRef<typeof Pressable> | null>,
  fallbackWidth: number,
): { x: number; width: number } | null {
  const node = trackRef.current as unknown as { getBoundingClientRect?: () => DOMRect } | null;
  const rect = Platform.OS === 'web' ? node?.getBoundingClientRect?.() : undefined;
  const width = rect && Number.isFinite(rect.width) && rect.width > 0 ? rect.width : fallbackWidth;
  if (!Number.isFinite(width) || width <= 0) return null;
  const ev = e?.nativeEvent;
  if (typeof ev?.locationX === 'number' && Number.isFinite(ev.locationX)) {
    return { x: ev.locationX, width };
  }
  if (typeof ev?.offsetX === 'number' && Number.isFinite(ev.offsetX)) {
    return { x: ev.offsetX, width };
  }
  const clientX = ev?.touches?.[0]?.clientX ?? ev?.clientX ?? ev?.touches?.[0]?.pageX ?? ev?.pageX ?? e?.clientX;
  if (typeof clientX === 'number' && Number.isFinite(clientX) && rect) {
    return { x: clientX - rect.left, width };
  }
  return null;
}

function formatClock(secs: number) {
  const s = Math.max(0, Math.floor(Number(secs) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${m}:${String(r).padStart(2, '0')}`;
}

function isIosSoftwareVolumeLocked(): boolean {
  if (Platform.OS === 'ios') return true;
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    const ua = String(navigator.userAgent || '');
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    if (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints) > 1) return true;
  }
  return false;
}

export type VideoCheckpointPin = {
  id: string;
  atSec: number;
  label?: string;
  unlocked?: boolean;
  completed?: boolean;
  active?: boolean;
};

export function MobileLmsPlayerChrome({
  isPlaying,
  currentTime,
  duration,
  onPlay,
  onPause,
  onSeek,
  maxSeekable = 0,
  lockSeek = false,
  onBlockedSeek,
  showAntiSeekNotice = false,
  volume = 50,
  muted = false,
  onVolumeChange,
  onToggleMute,
  isFullscreen = false,
  onToggleFullscreen,
  overlayVariant = 'default',
  startOverlayVisible = false,
  pausedCheckpointSec = null,
  rightSlot = null,
  checkpoints = [],
  onSelectCheckpoint = null,
}: {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onPlay: () => void;
  onPause: () => void;
  onSeek?: (seconds: number) => void;
  maxSeekable?: number;
  lockSeek?: boolean;
  onBlockedSeek?: () => void;
  showAntiSeekNotice?: boolean;
  volume?: number;
  muted?: boolean;
  onVolumeChange?: (value: number) => void;
  onToggleMute?: () => void;
  liveQuality?: string | null;
  qualityOptions?: string[];
  onSelectQuality?: (level: string) => void;
  onOpenQualityMenu?: () => void;
  showQuality?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  /** Giống web LmsBrandedPlayerChrome overlayVariant="window". */
  overlayVariant?: 'default' | 'window';
  /** Màn chờ trước lần phát đầu (popup lộ trình - giống web overlayVisible). */
  startOverlayVisible?: boolean;
  /** Khi đang mở câu hỏi tương tác tại mốc giây X bên dưới video. */
  pausedCheckpointSec?: number | null;
  rightSlot?: React.ReactNode;
  checkpoints?: VideoCheckpointPin[];
  onSelectCheckpoint?: ((cp: VideoCheckpointPin) => void) | null;
}) {
  const windowLook = overlayVariant === 'window';
  const { width: windowWidth } = useWindowDimensions();
  const iosVolumeLocked = isIosSoftwareVolumeLocked();
  const canAdjustVolume = Boolean(onVolumeChange) && !iosVolumeLocked;
  const showInlineVolSlider = canAdjustVolume && windowWidth >= 520;
  const [barWidth, setBarWidth] = useState(0);
  const [volBarWidth, setVolBarWidth] = useState(0);
  const [volPopoverOpen, setVolPopoverOpen] = useState(false);
  const [seekingDrag, setSeekingDrag] = useState(false);
  const [volDragging, setVolDragging] = useState(false);
  const [chromeHovered, setChromeHovered] = useState(false);
  const [chromeTapped, setChromeTapped] = useState(false);
  const [muteHudText, setMuteHudText] = useState('');
  const [actionFlash, setActionFlash] = useState<{ kind: 'play' | 'pause'; seq: number } | null>(null);
  const overlayRootRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const progressTrackRef = useRef<React.ComponentRef<typeof Pressable> | null>(null);
  const volTrackRef = useRef<React.ComponentRef<typeof Pressable> | null>(null);
  const volWrapRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const hideChromeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const muteHudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashOpacity = useRef(new Animated.Value(0)).current;
  const flashScale = useRef(new Animated.Value(0.86)).current;
  const lastFlashRef = useRef<{ kind: 'play' | 'pause'; at: number }>({ kind: 'play', at: 0 });
  const prevPlayingRef = useRef(isPlaying);
  const blockedDragNotifiedRef = useRef(false);
  const blockedDragAtRef = useRef(0);

  const wakeChromeTemporarily = useCallback(() => {
    setChromeTapped(true);
    if (hideChromeTimerRef.current) clearTimeout(hideChromeTimerRef.current);
    hideChromeTimerRef.current = setTimeout(() => {
      setChromeTapped(false);
    }, 3200);
  }, []);

  const triggerActionFlash = useCallback((kind: 'play' | 'pause') => {
    const now = Date.now();
    if (now - lastFlashRef.current.at < 300 && lastFlashRef.current.kind === kind) return;
    lastFlashRef.current = { kind, at: now };
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashOpacity.stopAnimation();
    flashScale.stopAnimation();
    flashOpacity.setValue(1);
    flashScale.setValue(0.86);
    setActionFlash((prev) => ({ kind, seq: (prev?.seq ?? 0) + 1 }));

    Animated.parallel([
      Animated.sequence([
        Animated.timing(flashScale, {
          toValue: 1.04,
          duration: 160,
          easing: Easing.out(Easing.back(1.2)),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(flashScale, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(flashScale, {
          toValue: 1.15,
          duration: 340,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.sequence([
        Animated.delay(340),
        Animated.timing(flashOpacity, {
          toValue: 0,
          duration: 340,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]).start();

    flashTimerRef.current = setTimeout(() => {
      flashTimerRef.current = null;
      setActionFlash(null);
    }, 720);
  }, [flashOpacity, flashScale]);

  const showMuteHud = useCallback((label: string) => {
    setMuteHudText(label);
    if (muteHudTimerRef.current) clearTimeout(muteHudTimerRef.current);
    muteHudTimerRef.current = setTimeout(() => {
      muteHudTimerRef.current = null;
      setMuteHudText('');
    }, 2000);
  }, []);

  useEffect(() => () => {
    if (hideChromeTimerRef.current) clearTimeout(hideChromeTimerRef.current);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    if (muteHudTimerRef.current) clearTimeout(muteHudTimerRef.current);
  }, []);

  const safeDur = Math.max(0, Number(duration) || 0);
  const safeCurrent = Math.max(0, Number(currentTime) || 0);
  const displayTime = safeDur > 0 ? Math.min(safeCurrent, safeDur) : safeCurrent;
  const progressPct = safeDur > 0 ? Math.min(100, (displayTime / safeDur) * 100) : 0;
  const seekCap = lockSeek ? Math.max(Number(maxSeekable) || 0, displayTime) : safeDur;
  const maxPct = safeDur > 0 ? Math.min(100, (seekCap / safeDur) * 100) : 0;
  const safeVol = Number.isFinite(Number(volume)) ? Math.max(0, Math.min(100, Number(volume))) : 50;
  const volPct = muted ? 0 : Math.round(safeVol);
  const isEffectivelyMuted = Boolean(muted || (canAdjustVolume && volPct === 0));
  const VolIcon = isEffectivelyMuted ? VolumeX : (!canAdjustVolume ? Volume2 : (volPct < 50 ? Volume1 : Volume2));

  const onBarLayout = useCallback((e: LayoutChangeEvent) => {
    setBarWidth(e.nativeEvent.layout.width);
  }, []);

  const onVolBarLayout = useCallback((e: LayoutChangeEvent) => {
    setVolBarWidth(e.nativeEvent.layout.width);
  }, []);

  const trySeekAtRatio = useCallback((ratio: number, isDrag: boolean) => {
    if (!onSeek || safeDur <= 0) return;
    const clampedRatio = Math.min(1, Math.max(0, ratio));
    const requestedSec = clampedRatio * safeDur;
    if (!Number.isFinite(requestedSec)) return;
    if (lockSeek && requestedSec > seekCap + 0.5) {
      const now = Date.now();
      if (!isDrag || !blockedDragNotifiedRef.current || now - blockedDragAtRef.current >= 900) {
        if (isDrag) {
          blockedDragNotifiedRef.current = true;
          blockedDragAtRef.current = now;
        }
        onBlockedSeek?.();
      }
      if (isDrag && displayTime > seekCap + 0.25) {
        onSeek(seekCap);
      }
      return;
    }
    onSeek(lockSeek ? Math.min(requestedSec, seekCap) : requestedSec);
  }, [lockSeek, onBlockedSeek, onSeek, safeDur, seekCap]);

  const seekFromEvent = useCallback((e: TrackPressEvent, isDrag = false) => {
    if (!onSeek || safeDur <= 0) return;
    const pos = resolveTrackPosition(e, progressTrackRef, barWidth);
    if (!pos) return;
    trySeekAtRatio(pos.x / pos.width, isDrag);
  }, [barWidth, onSeek, safeDur, trySeekAtRatio]);

  const volumeFromEvent = useCallback((e: TrackPressEvent) => {
    if (!onVolumeChange) return;
    const pos = resolveTrackPosition(e, volTrackRef, volBarWidth);
    if (!pos) return;
    const ratio = Math.min(1, Math.max(0, pos.x / pos.width));
    const nextVol = Math.round(ratio * 100);
    if (Number.isFinite(nextVol)) onVolumeChange(nextVol);
  }, [onVolumeChange, volBarWidth]);

  useEffect(() => {
    if (!seekingDrag || Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const readClientX = (ev: MouseEvent | TouchEvent) => (
      'touches' in ev ? (ev.touches[0]?.clientX ?? ev.changedTouches?.[0]?.clientX) : ev.clientX
    );
    const onMove = (ev: MouseEvent | TouchEvent) => {
      const clientX = readClientX(ev);
      if (typeof clientX !== 'number') return;
      const node = progressTrackRef.current as unknown as { getBoundingClientRect?: () => DOMRect } | null;
      const rect = node?.getBoundingClientRect?.();
      if (!rect || rect.width <= 0) return;
      if (safeDur <= 0) return;
      trySeekAtRatio((clientX - rect.left) / rect.width, true);
    };
    const onUp = () => {
      blockedDragNotifiedRef.current = false;
      setSeekingDrag(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
    };
  }, [seekingDrag, safeDur, trySeekAtRatio]);

  useEffect(() => {
    if (!volDragging || Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const readClientX = (ev: MouseEvent | TouchEvent) => (
      'touches' in ev ? (ev.touches[0]?.clientX ?? ev.changedTouches?.[0]?.clientX) : ev.clientX
    );
    const onMove = (ev: MouseEvent | TouchEvent) => {
      const clientX = readClientX(ev);
      if (typeof clientX !== 'number') return;
      const node = volTrackRef.current as unknown as { getBoundingClientRect?: () => DOMRect } | null;
      const rect = node?.getBoundingClientRect?.();
      if (!rect || rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      onVolumeChange?.(Math.round(ratio * 100));
    };
    const onUp = () => setVolDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
    };
  }, [volDragging, onVolumeChange]);

  useEffect(() => {
    if (!(volPopoverOpen || chromeHovered || chromeTapped) || Platform.OS !== 'web' || typeof document === 'undefined') {
      return undefined;
    }
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      const wrapNode = volWrapRef.current as unknown as { contains?: (target: EventTarget | null) => boolean } | null;
      if (volPopoverOpen && !wrapNode?.contains?.(ev.target)) {
        setVolPopoverOpen(false);
      }
      const overlayNode = overlayRootRef.current as unknown as { contains?: (target: EventTarget | null) => boolean } | null;
      if (!overlayNode?.contains?.(ev.target)) {
        setChromeHovered(false);
        setChromeTapped(false);
      }
    };
    document.addEventListener('mousedown', handleOutside, true);
    document.addEventListener('touchstart', handleOutside, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside, true);
      document.removeEventListener('touchstart', handleOutside, true);
    };
  }, [volPopoverOpen, chromeHovered, chromeTapped]);

  const hasCheckpoints = Array.isArray(checkpoints) && checkpoints.length > 0;
  const isEnded = safeDur > 0 && displayTime >= safeDur - 0.5;
  const playOrbLabel = isEnded
    ? 'Xem lại bài học'
    : displayTime > 0.5
      ? 'Tiếp tục xem tiếp'
      : 'Nhấn để bắt đầu học';

  useEffect(() => {
    const prev = prevPlayingRef.current;
    prevPlayingRef.current = isPlaying;
    if (startOverlayVisible || isEnded) {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setActionFlash(null);
      return;
    }
    if (prev && !isPlaying && displayTime > 0.5) {
      triggerActionFlash('pause');
    } else if (!prev && isPlaying) {
      triggerActionFlash('play');
    }
  }, [isPlaying, startOverlayVisible, isEnded, displayTime, triggerActionFlash]);
  const showBottomChrome = !startOverlayVisible && (
    !isPlaying || chromeHovered || chromeTapped || seekingDrag || volDragging || volPopoverOpen
  );
  const webHoverProps = Platform.OS === 'web'
    ? ({
      onMouseEnter: () => setChromeHovered(true),
      onMouseMove: () => setChromeHovered(true),
    } as never)
    : {};

  return (
    <View
      ref={overlayRootRef}
      style={styles.overlayRoot}
      pointerEvents="box-none"
      {...(Platform.OS === 'web'
        ? ({
          ...webHoverProps,
          onMouseLeave: () => {
            if (hideChromeTimerRef.current) {
              clearTimeout(hideChromeTimerRef.current);
              hideChromeTimerRef.current = null;
            }
            setChromeHovered(false);
            setChromeTapped(false);
          },
        } as never)
        : {})}
    >
      {!startOverlayVisible ? (
        <Pressable
          onPressIn={() => wakeChromeTemporarily()}
          onPress={() => {
            wakeChromeTemporarily();
            if (volPopoverOpen) {
              setVolPopoverOpen(false);
              return;
            }
            if (isPlaying) {
              if (!isEnded) triggerActionFlash('pause');
              onPause();
            } else {
              if (!isEnded) triggerActionFlash('play');
              onPlay();
            }
          }}
          {...webHoverProps}
          style={styles.tapLayer}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Tạm dừng video' : 'Phát video'}
        />
      ) : null}
      {startOverlayVisible && windowLook ? (
        <View style={styles.startOverlayWindow}>
          <Pressable
            onPress={onPlay}
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Phát video"
          />
          {onToggleFullscreen ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                onToggleFullscreen();
              }}
              style={styles.startFullscreenBtn}
              accessibilityRole="button"
              accessibilityLabel={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            >
              {isFullscreen ? <Minimize2 size={16} color="#FFFFFF" /> : <Maximize2 size={16} color="#FFFFFF" />}
            </Pressable>
          ) : null}
          <View pointerEvents="none">
            <BrandPlayOrb size={80} iconSize={34} label={playOrbLabel} />
          </View>
        </View>
      ) : null}

      {!isPlaying && !startOverlayVisible ? (
        pausedCheckpointSec !== null && pausedCheckpointSec !== undefined ? (
          <View pointerEvents="none" style={styles.checkpointPausedWrap}>
            <View style={styles.checkpointPausedPill}>
              <Pause size={14} color="#F87171" />
              <Text style={styles.checkpointPausedText}>
                {`Tạm dừng mốc ${pausedCheckpointSec}s · Trả lời câu hỏi bên dưới`}
              </Text>
            </View>
          </View>
        ) : displayTime <= 0.5 || isEnded ? (
          <View pointerEvents="none" style={styles.centerPlayWrap}>
            <BrandPlayOrb
              size={windowLook ? 76 : 68}
              iconSize={windowLook ? 32 : 28}
              label={playOrbLabel}
            />
          </View>
        ) : null
      ) : null}

      {actionFlash && !startOverlayVisible && !isEnded && (isPlaying || displayTime > 0.5) ? (
        <Animated.View
          key={actionFlash.seq}
          pointerEvents="none"
          style={[
            styles.actionFlashWrap,
            {
              opacity: flashOpacity,
              transform: [{ scale: flashScale }],
            },
          ]}
        >
          <BrandPlayOrb
            icon={actionFlash.kind}
            rippleSpeed="burst"
            size={windowLook ? 80 : 74}
            iconSize={windowLook ? 32 : 28}
          />
        </Animated.View>
      ) : null}

      {showAntiSeekNotice ? (
        <View pointerEvents="none" style={styles.antiSeekHudWrap}>
          <View style={styles.antiSeekHudPill}>
            <View style={styles.antiSeekHudIcon}>
              <ShieldAlert size={14} color="#FFFFFF" />
            </View>
            <Text style={styles.antiSeekHudText}>Chống tua video</Text>
          </View>
        </View>
      ) : null}

      {Boolean(muteHudText) && !startOverlayVisible ? (
        <View pointerEvents="none" style={styles.muteHudWrap}>
          <View style={styles.muteHudPill}>
            <VolIcon size={13} color="#FFFFFF" />
            <Text style={styles.muteHudText}>{muteHudText}</Text>
          </View>
        </View>
      ) : null}

      {!startOverlayVisible ? (
        <View
          style={[
            styles.bottomChrome,
            Platform.OS === 'web'
              ? ({
                backgroundColor: 'transparent',
                backgroundImage: 'linear-gradient(to top, rgba(8,15,28,0.95) 0%, rgba(8,15,28,0.65) 60%, transparent 100%)',
                transition: 'opacity 180ms ease',
              } as never)
              : null,
            { opacity: showBottomChrome ? 1 : 0 },
          ]}
          pointerEvents={showBottomChrome ? 'auto' : 'none'}
          {...webHoverProps}
        >
          <Pressable
            ref={progressTrackRef}
            onLayout={onBarLayout}
            onPressIn={(e) => {
              wakeChromeTemporarily();
              if (volPopoverOpen) setVolPopoverOpen(false);
              blockedDragNotifiedRef.current = false;
              setSeekingDrag(true);
              seekFromEvent(e as unknown as TrackPressEvent, false);
            }}
            onPressOut={() => {
              blockedDragNotifiedRef.current = false;
              setSeekingDrag(false);
            }}
            onPress={(e) => {
              seekFromEvent(e as unknown as TrackPressEvent, false);
            }}
            onTouchMove={(e) => {
              seekFromEvent(e as unknown as TrackPressEvent, true);
            }}
            {...(Platform.OS === 'web'
              ? {
                onMouseDown: (e: unknown) => {
                  wakeChromeTemporarily();
                  blockedDragNotifiedRef.current = false;
                  setSeekingDrag(true);
                  seekFromEvent(e as TrackPressEvent, false);
                },
              }
              : {})}
            style={[styles.progressTrack, Platform.OS === 'web' && ({ cursor: 'pointer' } as never)]}
            accessibilityRole="adjustable"
            accessibilityLabel="Tiến độ video"
          >
            <View pointerEvents="none" style={styles.progressBg} />
            {lockSeek && maxPct > 0 && maxPct < 100 ? (
              <View pointerEvents="none" style={[styles.progressWatched, { width: `${maxPct}%` }]} />
            ) : null}
            <View pointerEvents="none" style={[styles.progressFill, { width: `${progressPct}%` }]} />
            {safeDur > 0 && hasCheckpoints ? checkpoints.map((cp, idx) => {
              const leftPct = Math.min(96, Math.max(4, ((Number(cp.atSec) || 0) / safeDur) * 100));
              const unlocked = Boolean(cp.unlocked);
              const completed = Boolean(cp.completed);
              const active = Boolean(cp.active);
              return (
                <Pressable
                  key={cp.id || idx}
                  onPressIn={(e) => {
                    e.stopPropagation?.();
                  }}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    if (unlocked) onSelectCheckpoint?.(cp);
                    else if (lockSeek) onBlockedSeek?.();
                  }}
                  hitSlop={6}
                  style={[
                    styles.checkpointDot,
                    completed
                      ? styles.checkpointDotDone
                      : unlocked
                        ? (active ? styles.checkpointDotActive : styles.checkpointDotOpen)
                        : styles.checkpointDotLocked,
                    { left: `${leftPct}%` },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Mốc ${idx + 1} (${formatClock(cp.atSec)})`}
                >
                  <Text style={styles.checkpointDotText}>
                    {completed ? '✓' : (cp.label || String(idx + 1))}
                  </Text>
                </Pressable>
              );
            }) : null}
            <View pointerEvents="none" style={[styles.progressThumb, { left: `${progressPct}%` }]} />
          </Pressable>

          <View style={styles.controlsRow}>
            <Pressable
              onPress={() => {
                wakeChromeTemporarily();
                if (volPopoverOpen) setVolPopoverOpen(false);
                if (isPlaying) {
                  if (!isEnded) triggerActionFlash('pause');
                  onPause();
                } else {
                  if (!isEnded) triggerActionFlash('play');
                  onPlay();
                }
              }}
              style={styles.playBtn}
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? 'Tạm dừng' : 'Phát'}
            >
              <View style={styles.playBtnIcon} pointerEvents="none">
                {isPlaying ? (
                  <Pause size={16} color="#FFFFFF" fill="#FFFFFF" />
                ) : (
                  <Play size={16} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 2 }} />
                )}
              </View>
            </Pressable>

            <Text style={styles.timeText}>{formatClock(displayTime)}</Text>
            <Text style={styles.timeTextMuted}>/ {formatClock(safeDur)}</Text>

            <View style={styles.flexSpacer} />

            {rightSlot}

            {onToggleFullscreen ? (
              <Pressable
                onPress={() => {
                  wakeChromeTemporarily();
                  if (volPopoverOpen) setVolPopoverOpen(false);
                  onToggleFullscreen();
                }}
                style={styles.roundIconBtn}
                accessibilityRole="button"
                accessibilityLabel={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
              >
                {isFullscreen ? <Minimize2 size={16} color="#FFFFFF" /> : <Maximize2 size={16} color="#FFFFFF" />}
              </Pressable>
            ) : null}

            {onToggleMute ? (
              <View
                ref={volWrapRef}
                style={styles.volWrap}
                {...(Platform.OS === 'web' && showInlineVolSlider && canAdjustVolume
                  ? {
                    onMouseEnter: () => setVolPopoverOpen(true),
                    onMouseLeave: () => setVolPopoverOpen(false),
                  }
                  : {})}
              >
                {!showInlineVolSlider && canAdjustVolume && volPopoverOpen ? (
                  <View style={styles.volPopover}>
                    <Pressable
                      onPress={onToggleMute}
                      style={styles.volMuteQuickBtn}
                      accessibilityRole="button"
                      accessibilityLabel={isEffectivelyMuted ? 'Bật tiếng' : 'Tắt tiếng'}
                    >
                      <VolIcon size={13} color="#FFFFFF" />
                    </Pressable>
                    <Pressable
                      ref={volTrackRef}
                      onLayout={onVolBarLayout}
                      onPressIn={(e) => {
                        setVolDragging(true);
                        volumeFromEvent(e as unknown as TrackPressEvent);
                      }}
                      onPressOut={() => setVolDragging(false)}
                      onPress={(e) => volumeFromEvent(e as unknown as TrackPressEvent)}
                      onTouchMove={(e) => volumeFromEvent(e as unknown as TrackPressEvent)}
                      {...(Platform.OS === 'web'
                        ? {
                          onMouseDown: (e: unknown) => {
                            setVolDragging(true);
                            volumeFromEvent(e as TrackPressEvent);
                          },
                        }
                        : {})}
                      style={[styles.volumeTrack, Platform.OS === 'web' && ({ cursor: 'pointer' } as never)]}
                      accessibilityRole="adjustable"
                      accessibilityLabel="Âm lượng"
                    >
                      <View pointerEvents="none" style={styles.volumeBg} />
                      <View pointerEvents="none" style={[styles.volumeFill, { width: `${volPct}%` }]} />
                      <View pointerEvents="none" style={[styles.volumeThumb, { left: `${volPct}%` }]} />
                    </Pressable>
                    <Text style={styles.volPctText}>{`${volPct}%`}</Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => {
                    wakeChromeTemporarily();
                    if (!showInlineVolSlider && canAdjustVolume) {
                      setVolPopoverOpen((prev) => !prev);
                    } else {
                      const willMute = !isEffectivelyMuted;
                      onToggleMute();
                      if (iosVolumeLocked) {
                        showMuteHud(willMute ? 'Đã tắt tiếng' : 'Đã bật tiếng · Chỉnh âm lượng bằng phím cạnh máy');
                      }
                    }
                  }}
                  onLongPress={onToggleMute}
                  style={[styles.roundIconBtn, isEffectivelyMuted && styles.roundIconBtnMuted]}
                  accessibilityRole="button"
                  accessibilityLabel={!showInlineVolSlider && canAdjustVolume ? 'Điều chỉnh âm lượng' : (isEffectivelyMuted ? 'Bật tiếng' : 'Tắt tiếng')}
                >
                  <VolIcon size={15} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : null}

            {canAdjustVolume && showInlineVolSlider ? (
              <Pressable
                ref={volTrackRef}
                onLayout={onVolBarLayout}
                onPressIn={(e) => {
                  setVolDragging(true);
                  volumeFromEvent(e as unknown as TrackPressEvent);
                }}
                onPressOut={() => setVolDragging(false)}
                onPress={(e) => volumeFromEvent(e as unknown as TrackPressEvent)}
                {...(Platform.OS === 'web'
                  ? {
                    onMouseDown: (e: unknown) => {
                      setVolDragging(true);
                      volumeFromEvent(e as TrackPressEvent);
                    },
                  }
                  : {})}
                style={[styles.volumeTrack, Platform.OS === 'web' && ({ cursor: 'pointer' } as never)]}
                accessibilityRole="adjustable"
                accessibilityLabel="Âm lượng"
              >
                <View pointerEvents="none" style={styles.volumeBg} />
                <View pointerEvents="none" style={[styles.volumeFill, { width: `${volPct}%` }]} />
                <View pointerEvents="none" style={[styles.volumeThumb, { left: `${volPct}%` }]} />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFill,
    zIndex: 50,
    ...(Platform.OS === 'android' ? { elevation: 50 } : null),
  },
  antiSeekHudWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
    ...(Platform.OS === 'android' ? { elevation: 60 } : null),
  },
  antiSeekHudPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.5)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  antiSeekHudIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: brandScale[600],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  antiSeekHudText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  tapLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 12,
  },
  centerPlayWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 14,
  },
  actionFlashWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 15,
  },
  checkpointPausedWrap: {
    position: 'absolute',
    top: 12,
    left: 16,
    right: 16,
    alignItems: 'center',
    justifyContent: 'flex-start',
    zIndex: 14,
  },
  checkpointPausedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(8,15,28,0.9)',
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  checkpointPausedText: {
    color: '#FEF2F2',
    fontSize: 12,
    fontWeight: '800',
  },
  startOverlayWindow: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 18,
    backgroundColor: '#23262E',
  },
  startFullscreenBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    zIndex: 19,
  },
  centerPlay: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brandScale[600],
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.75)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  centerPlayWindow: {
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  bottomChrome: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    paddingHorizontal: 10,
    paddingTop: 14,
    paddingBottom: Platform.OS === 'ios' ? 10 : 8,
    backgroundColor: 'rgba(8,15,28,0.72)',
  },
  progressTrack: {
    position: 'relative',
    height: 22,
    justifyContent: 'center',
    overflow: 'visible',
    marginBottom: 4,
  },
  progressBg: {
    height: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  progressWatched: {
    position: 'absolute',
    left: 0,
    height: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  progressFill: {
    position: 'absolute',
    left: 0,
    height: 5,
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  checkpointDot: {
    position: 'absolute',
    top: 1,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ translateX: -10 }],
    zIndex: 10,
  },
  checkpointDotDone: {
    borderColor: '#FFFFFF',
    backgroundColor: '#16A34A',
  },
  checkpointDotOpen: {
    borderColor: '#FFFFFF',
    backgroundColor: brandScale[600],
  },
  checkpointDotActive: {
    borderColor: '#FFFFFF',
    backgroundColor: '#EF4444',
  },
  checkpointDotLocked: {
    borderColor: 'rgba(255,255,255,0.65)',
    backgroundColor: '#475569',
  },
  checkpointDotText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    lineHeight: 12,
  },
  progressThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: brandScale[600],
    top: 4,
    transform: [{ translateX: -7 }],
    zIndex: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: brandScale[600],
  },
  playBtnIcon: {
    position: 'relative',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  timeTextMuted: {
    color: 'rgba(148,163,184,0.95)',
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  flexSpacer: { flex: 1, minWidth: 4 },
  qualityPill: {
    height: 32,
    minWidth: 52,
    paddingHorizontal: 10,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  qualityPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  roundIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  roundIconBtnMuted: {
    backgroundColor: 'rgba(198, 40, 40, 0.82)',
    borderColor: 'rgba(252, 165, 165, 0.85)',
  },
  muteHudWrap: {
    position: 'absolute',
    bottom: 72,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 55,
    ...(Platform.OS === 'android' ? { elevation: 55 } : null),
  },
  muteHudPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  muteHudText: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '800',
  },
  volWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  volPopover: {
    position: 'absolute',
    bottom: 40,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.95)',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    zIndex: 30,
  },
  volMuteQuickBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(198,40,40,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.45)',
  },
  volPctText: {
    minWidth: 30,
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  volumeTrack: {
    width: 72,
    height: 28,
    justifyContent: 'center',
  },
  volumeBg: {
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  volumeFill: {
    position: 'absolute',
    left: 0,
    height: 4,
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  volumeThumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    top: 8,
    transform: [{ translateX: -6 }],
  },
  qualityBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  qualitySheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingBottom: 28,
    paddingHorizontal: 16,
    maxHeight: '50%',
  },
  qualitySheetTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 12,
  },
  qualityRow: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  qualityRowSelected: {
    backgroundColor: 'rgba(198, 40, 40, 0.18)',
  },
  qualityRowText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '700',
  },
  qualityRowTextSelected: {
    color: '#F87171',
    fontWeight: '900',
  },
});
