import { brandScale } from '../../theme/tokens';
import React, { useEffect, useId, useMemo, useState } from 'react';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import { useSafeIsFocused } from '../../hooks/useSafeIsFocused';
import { ROAD_WIDTH, roadNodeLeft, roadSegments, roadWaveTop } from '../../../../shared/dailyPractice/windingRoad.mjs';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  MapPin,
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Gift,
  GraduationCap,
  Lock,
  Trophy,
  User,
} from 'lucide-react-native';
import {
  TEARDROP_PATH,
  buildPeriodicWavePath,
  clampLiquidPercent,
  computeVisualDropPct,
  computeWaveY,
  sampleWaterFrame,
} from '../../../../shared/dailyPractice/dewdropLiquid.mjs';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewCard } from '../giasutinhoc24h/DewCard';
import { dewBadges, dewColors, dewGradients } from '../../theme/giaSuTinHoc24hTokens';
import { useReducedMotion } from '../../i18n/reactNativeMotion';

export type DewdropStageStatus = 'completed' | 'incomplete' | 'active' | 'locked' | 'milestone';

export type DewdropStageInput = {
  id: number;
  nodeKey?: string;
  progressKey?: string;
  nodeState?: string;
  isCurrent?: boolean;
  isPractice?: boolean;
  tiers?: Array<{ key: string; done: boolean }>;
  label: string;
  subtitle?: string;
  progress: number;
  status: DewdropStageStatus;
  icon?: string;
  exercisesDoneCount?: number;
  exercisesTotalCount?: number;
  exercisesSkippedCount?: number;
  onClick?: () => void;
};

type StageTheme = {
  baseStart: string;
  baseEnd: string;
  liquidStart: string;
  liquidMid: string;
  liquidEnd: string;
  waveCrest: string;
  ringStroke: string;
  ringTrack?: string;
  badgeColors: readonly string[];
  pillTextColor: string;
  activeRingColor: string;
  shadowColor: string;
};

const STAGE_THEMES: Record<DewdropStageStatus, StageTheme> = {
  completed: {
    baseStart: '#F0FDF4',
    baseEnd: '#BBF7D0',
    liquidStart: '#4ADE80',
    liquidMid: '#22C55E',
    liquidEnd: '#16A34A',
    waveCrest: 'rgba(240, 253, 244, 0.94)',
    ringStroke: '#22C55E',
    badgeColors: ['#4ADE80', '#22C55E', '#16A34A'],
    pillTextColor: '#15803D',
    activeRingColor: '#4ADE80',
    shadowColor: '#16A34A',
  },
  active: {
    baseStart: '#EFF6FF',
    baseEnd: '#BFDBFE',
    liquidStart: '#38BDF8',
    liquidMid: '#2563EB',
    liquidEnd: '#1D4ED8',
    waveCrest: 'rgba(224, 242, 254, 0.95)',
    ringStroke: '#2563EB',
    badgeColors: ['#3B82F6', '#2563EB', '#1D4ED8'],
    pillTextColor: '#0284C7',
    activeRingColor: '#38BDF8',
    shadowColor: '#2563EB',
  },
  locked: {
    baseStart: '#E2E8F0',
    baseEnd: '#94A3B8',
    liquidStart: '#CBD5E1',
    liquidMid: '#94A3B8',
    liquidEnd: '#64748B',
    waveCrest: 'rgba(241, 245, 249, 0.8)',
    ringStroke: '#CBD5E1',
    badgeColors: ['#94A3B8', '#64748B'],
    pillTextColor: '#475569',
    activeRingColor: '#CBD5E1',
    shadowColor: '#64748B',
  },
  incomplete: {
    baseStart: '#FEE2E2',
    baseEnd: '#FCA5A5',
    liquidStart: '#F87171',
    liquidMid: '#EF4444',
    liquidEnd: brandScale[600],
    waveCrest: 'rgba(254, 226, 226, 0.95)',
    ringStroke: '#EF4444',
    ringTrack: '#FECACA',
    badgeColors: ['#F87171', '#EF4444', brandScale[600]],
    pillTextColor: brandScale[600],
    activeRingColor: '#F87171',
    shadowColor: brandScale[600],
  },
  milestone: {
    baseStart: '#FFF7ED',
    baseEnd: '#FBBF24',
    liquidStart: '#FBBF24',
    liquidMid: '#F59E0B',
    liquidEnd: '#D97706',
    waveCrest: 'rgba(255, 247, 237, 0.94)',
    ringStroke: '#F59E0B',
    badgeColors: ['#FBBF24', '#F59E0B', '#D97706'],
    pillTextColor: '#D97706',
    activeRingColor: '#FBBF24',
    shadowColor: '#D97706',
  },
};

// ── Clock sóng nước dùng chung toàn module (~15fps, tự dừng khi background / tab blur / ReduceMotion) ──
const WATER_CLOCK_INTERVAL_MS = 66;
const waterClockSubscribers = new Set<(sec: number) => void>();
let waterClockStartMs = 0;
let waterClockRaf = 0;
let waterClockLastEmitMs = 0;
let appIsForeground = AppState.currentState !== 'background';
let appStateSub: { remove: () => void } | null = null;

function stopWaterClockLoop() {
  if (waterClockRaf) {
    cancelAnimationFrame(waterClockRaf);
    waterClockRaf = 0;
  }
}

function tickWaterClock(nowMs: number) {
  if (!appIsForeground || waterClockSubscribers.size === 0) {
    waterClockRaf = 0;
    return;
  }
  if (!waterClockStartMs) waterClockStartMs = nowMs;
  if (nowMs - waterClockLastEmitMs >= WATER_CLOCK_INTERVAL_MS) {
    waterClockLastEmitMs = nowMs;
    const elapsedSec = (nowMs - waterClockStartMs) / 1000;
    waterClockSubscribers.forEach((cb) => cb(elapsedSec));
  }
  waterClockRaf = requestAnimationFrame(tickWaterClock);
}

function ensureAppStateListener() {
  if (appStateSub) return;
  appStateSub = AppState.addEventListener('change', (nextState) => {
    appIsForeground = nextState === 'active';
    if (!appIsForeground) {
      stopWaterClockLoop();
    } else if (waterClockSubscribers.size > 0 && !waterClockRaf) {
      waterClockLastEmitMs = 0;
      waterClockRaf = requestAnimationFrame(tickWaterClock);
    }
  });
}

function useSharedWaterClock(enabled: boolean): number {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    ensureAppStateListener();
    const handler = (sec: number) => setElapsedSec(sec);
    waterClockSubscribers.add(handler);
    if (appIsForeground && !waterClockRaf) {
      waterClockLastEmitMs = 0;
      waterClockRaf = requestAnimationFrame(tickWaterClock);
    }
    return () => {
      waterClockSubscribers.delete(handler);
      if (waterClockSubscribers.size === 0) {
        stopWaterClockLoop();
      }
    };
  }, [enabled]);

  return enabled ? elapsedSec : 0;
}

// ── Lưu tiến độ gần nhất để dâng mực nước & vòng tiến độ mượt trong 800ms ──
const savedWaterPctMap = new Map<string, number>();

function useMobileWaterRiseProgress(
  progressKey: string | undefined,
  targetPct: number,
  reducedMotion: boolean,
): number {
  const [displayPct, setDisplayPct] = useState(() => {
    if (reducedMotion || !progressKey) return targetPct;
    const saved = savedWaterPctMap.get(progressKey);
    return typeof saved === 'number' && saved < targetPct ? saved : targetPct;
  });

  useEffect(() => {
    if (reducedMotion || !progressKey) {
      if (progressKey) savedWaterPctMap.set(progressKey, targetPct);
      setDisplayPct(targetPct);
      return undefined;
    }

    const prev = savedWaterPctMap.get(progressKey);
    savedWaterPctMap.set(progressKey, targetPct);
    if (typeof prev !== 'number' || prev >= targetPct) {
      setDisplayPct(targetPct);
      return undefined;
    }

    let raf = 0;
    let startMs = 0;
    const duration = 800;
    const step = (now: number) => {
      if (!startMs) startMs = now;
      const t = Math.min(1, (now - startMs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayPct(prev + (targetPct - prev) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setDisplayPct(targetPct);
      }
    };
    raf = requestAnimationFrame(step);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [progressKey, reducedMotion, targetPct]);

  return displayPct;
}

const DewdropCrystalLiquid = React.memo(function DewdropCrystalLiquid({
  size,
  theme,
  visualPct,
  isLocked,
  mini,
  seed,
  reducedMotion,
  strokeWidth = 2,
}: {
  size: number;
  theme: StageTheme;
  visualPct: number;
  isLocked: boolean;
  mini: boolean;
  seed: number;
  reducedMotion: boolean;
  strokeWidth?: number;
}) {
  const rawUid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `dewDropClip_${rawUid}`;
  const baseGradId = `dewDropBase_${rawUid}`;
  const liquidGradId = `dewDropLiq_${rawUid}`;
  const glossGradId = `dewDropGloss_${rawUid}`;
  const sheenGradId = `dewDropSheen_${rawUid}`;

  const isFocused = useSafeIsFocused();
  const animateLiquid = isFocused && !isLocked && visualPct > 0 && visualPct < 100 && !reducedMotion;
  const elapsedSec = useSharedWaterClock(animateLiquid);
  const waveY = computeWaveY(visualPct, mini);

  const paths = useMemo(() => {
    const full = visualPct >= 100;
    const frontAmp = full ? 2.5 : mini ? 4.0 : 4.2;
    const backAmp = full ? 2.1 : mini ? 3.4 : 3.6;
    return {
      backWavePath: buildPeriodicWavePath(waveY - 1.5, backAmp, true),
      backCrestPath: buildPeriodicWavePath(waveY - 1.5, backAmp, false),
      frontWavePath: buildPeriodicWavePath(waveY, frontAmp, true),
      frontCrestPath: buildPeriodicWavePath(waveY, frontAmp, false),
    };
  }, [mini, visualPct, waveY]);

  const frame = useMemo(
    () => sampleWaterFrame(elapsedSec, { seed, waveY, visualPct, mini }),
    [elapsedSec, mini, seed, visualPct, waveY],
  );

  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" pointerEvents="none">
      <Defs>
        <ClipPath id={clipId}>
          <Path d={TEARDROP_PATH} />
        </ClipPath>
        <LinearGradient id={baseGradId} x1="20%" y1="5%" x2="85%" y2="95%">
          <Stop offset="0%" stopColor={theme.baseStart} stopOpacity={0.94} />
          <Stop offset="100%" stopColor={theme.baseEnd} stopOpacity={0.86} />
        </LinearGradient>
        <LinearGradient id={liquidGradId} x1="20%" y1="0%" x2="80%" y2="100%">
          <Stop offset="0%" stopColor={theme.liquidStart} stopOpacity={1} />
          <Stop offset="48%" stopColor={theme.liquidMid} stopOpacity={1} />
          <Stop offset="100%" stopColor={theme.liquidEnd} stopOpacity={1} />
        </LinearGradient>
        <LinearGradient id={glossGradId} x1="15%" y1="0%" x2="70%" y2="85%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.75} />
          <Stop offset="50%" stopColor="#FFFFFF" stopOpacity={0.18} />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="50%" stopColor="#FFFFFF" stopOpacity={0.55} />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>

      <G clipPath={`url(#${clipId})`}>
        <Rect x="20" y="10" width="88" height="106" fill={`url(#${baseGradId})`} />

        {isLocked ? (
          <>
            <Path
              d="M 64 14 L 46 62 L 64 112 M 64 14 L 82 62 L 64 112 M 26 75 L 46 62 L 82 62 L 102 75"
              fill="none"
              stroke="rgba(255, 255, 255, 0.3)"
              strokeWidth={1.2}
            />
            {!mini ? (
              <Polygon points="44,12 68,12 46,114 22,114" fill={`url(#${sheenGradId})`} />
            ) : null}
          </>
        ) : null}

        {!isLocked && visualPct > 0 ? (
          <G transform={`translate(0, ${frame.bobY})`}>
            <G transform={`translate(${frame.backX}, 0)`} opacity={0.52}>
              <Path d={paths.backWavePath} fill={theme.liquidStart} />
              <Path d={paths.backCrestPath} fill="none" stroke="rgba(255, 255, 255, 0.34)" strokeWidth={1.2} />
            </G>

            <G transform={`translate(${frame.frontX}, 0)`} opacity={0.96}>
              <Path d={paths.frontWavePath} fill={`url(#${liquidGradId})`} />
              <Path
                d={paths.frontCrestPath}
                fill="none"
                stroke={theme.waveCrest}
                strokeWidth={2.3}
                strokeLinecap="round"
              />
            </G>

            {animateLiquid ? frame.bubbles.map((b) => (
              <Circle
                key={b.id}
                cx={b.cx}
                cy={b.cy}
                r={b.r}
                fill="#FFFFFF"
                opacity={b.opacity}
              />
            )) : null}
          </G>
        ) : null}

        <Ellipse
          cx="47"
          cy="46"
          rx="17"
          ry="26"
          transform="rotate(-18 47 46)"
          fill={`url(#${glossGradId})`}
        />
        <Path
          d="M 40 94 Q 64 106 88 94"
          fill="none"
          stroke="rgba(255, 255, 255, 0.42)"
          strokeWidth={3}
          strokeLinecap="round"
        />
      </G>

      <Path
        d={TEARDROP_PATH}
        fill="none"
        stroke="rgba(255, 255, 255, 0.9)"
        strokeWidth={strokeWidth}
      />

      {isLocked && !mini ? (
        <Path
          d="M 46 31 L 48.2 37.8 L 55 40 L 48.2 42.2 L 46 49 L 43.8 42.2 L 37 40 L 43.8 37.8 Z"
          fill="#FFFFFF"
          opacity={0.78}
        />
      ) : null}
    </Svg>
  );
});

function MilestoneLaurelSVG() {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `dewLaurelGold_${rawId}`;
  return (
    <Svg
      viewBox="0 0 144 96"
      pointerEvents="none"
      style={styles.laurelSvg}
    >
      <Defs>
        <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#FDE047" />
          <Stop offset="100%" stopColor="#D97706" />
        </LinearGradient>
      </Defs>
      <G fill={`url(#${gradId})`} opacity={0.92}>
        <Ellipse cx="18" cy="48" rx="7" ry="2.8" transform="rotate(-38 18 48)" />
        <Ellipse cx="22" cy="59" rx="7" ry="2.8" transform="rotate(-26 22 59)" />
        <Ellipse cx="29" cy="69" rx="7" ry="2.8" transform="rotate(-14 29 69)" />
        <Ellipse cx="38" cy="77" rx="7" ry="2.8" transform="rotate(-2 38 77)" />
        <Ellipse cx="126" cy="48" rx="7" ry="2.8" transform="rotate(38 126 48)" />
        <Ellipse cx="122" cy="59" rx="7" ry="2.8" transform="rotate(26 122 59)" />
        <Ellipse cx="115" cy="69" rx="7" ry="2.8" transform="rotate(14 115 69)" />
        <Ellipse cx="106" cy="77" rx="7" ry="2.8" transform="rotate(2 106 77)" />
      </G>
    </Svg>
  );
}

function CenterDropIcon({ icon, status, compact }: { icon?: string; status: DewdropStageStatus; compact: boolean }) {
  const size = compact ? 15 : 17;
  if (status === 'completed') {
    return <Check size={size} color="#FFFFFF" strokeWidth={2} />;
  }
  if (status === 'incomplete') {
    return <AlertCircle size={size} color="#FFFFFF" strokeWidth={2} />;
  }
  if (status === 'locked') {
    return <Lock size={size} color="#475569" strokeWidth={2} />;
  }
  const resolvedIcon = icon || (status === 'milestone' ? 'trophy' : 'graduation');
  if (resolvedIcon === 'user') return <User size={size} color="#FFFFFF" strokeWidth={2} />;
  if (resolvedIcon === 'trophy') return <Trophy size={size} color="#FFFFFF" strokeWidth={2} />;
  if (resolvedIcon === 'clipboard') return <ClipboardCheck size={size} color="#FFFFFF" strokeWidth={2} />;
  return <GraduationCap size={size} color="#FFFFFF" strokeWidth={2} />;
}

function StatusPillIcon({ status }: { status: DewdropStageStatus }) {
  if (status === 'completed') {
    return (
      <View style={styles.pillDoneCircle}>
        <Check size={12} color="#FFFFFF" strokeWidth={2} />
      </View>
    );
  }
  if (status === 'active') return <BookOpen size={14} color={dewColors.blue600} strokeWidth={2} />;
  if (status === 'milestone') return <Gift size={14} color={dewColors.amber600} strokeWidth={2} />;
  return <Clock size={14} color={dewColors.text3} strokeWidth={2} />;
}

/**
 * Nút Giọt Nước Pha Lê 3D có vòng tiến độ SVG, nước chuyển động sóng kép + bọt khí & mực dâng mượt theo %.
 * Đồng bộ client/src/components/student/dailyPractice/DewdropStageStepper.jsx.
 */
export function DewdropNode({
  stage,
  isSelected = false,
  isPillHighlighted = false,
  compact = false,
  reducedMotion = false,
}: {
  stage: DewdropStageInput;
  isSelected?: boolean;
  isPillHighlighted?: boolean;
  compact?: boolean;
  reducedMotion?: boolean;
}) {
  const status: DewdropStageStatus = stage.status || 'locked';
  const theme = STAGE_THEMES[status] || STAGE_THEMES.locked;
  const pct = clampLiquidPercent(stage.progress);
  const isLocked = status === 'locked';
  const isMilestone = status === 'milestone';
  const isIncomplete = status === 'incomplete';

  const animatedPct = useMobileWaterRiseProgress(stage.progressKey || stage.nodeKey, pct, reducedMotion);

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringFillPct = (isMilestone || isIncomplete) && animatedPct === 0 ? 100 : animatedPct;
  const ringOffset = ringCircumference * (1 - ringFillPct / 100);

  const visualPct = computeVisualDropPct(animatedPct, { isLocked, isMilestone });

  const outerSize = compact ? 92 : 104;
  const dropSize = compact ? 76 : 86;

  return (
    <View style={styles.nodeWrapper}>
      <Pressable
        onPress={() => stage.onClick?.()}
        accessibilityRole="button"
        accessibilityLabel={`${stage.id} · ${stage.label} · ${pct}%`}
        accessibilityState={{ expanded: isSelected }}
        style={({ pressed }) => [
          styles.nodePressable,
          pressed && !isLocked && styles.nodePressed,
        ]}
      >
        <View
          style={[
            styles.ringContainer,
            { width: outerSize, height: outerSize },
          ]}
        >
          {isMilestone ? <MilestoneLaurelSVG /> : null}

          {/* Vòng tiến độ SVG bao ngoài */}
          <Svg
            width={outerSize}
            height={outerSize}
            viewBox="0 0 128 128"
            style={[styles.ringSvg, { transform: [{ rotate: '-90deg' }] }]}
            pointerEvents="none"
          >
            <Circle
              cx="64"
              cy="64"
              r={ringRadius}
              fill="rgba(255, 255, 255, 0.88)"
              stroke={isIncomplete ? (theme.ringTrack || '#FECACA') : 'rgba(226, 232, 240, 0.92)'}
              strokeWidth={4.5}
            />
            {ringFillPct > 0 ? (
              <Circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke={theme.ringStroke}
                strokeWidth={4.5}
                strokeLinecap="round"
                strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                strokeDashoffset={ringOffset}
              />
            ) : null}
          </Svg>

          {/* Giọt nước pha lê 3D có sóng kép & bọt khí */}
          <View
            style={[
              styles.dropShadowWrap,
              {
                width: dropSize,
                height: dropSize,
                shadowColor: theme.shadowColor,
              },
            ]}
          >
            <DewdropCrystalLiquid
              size={dropSize}
              theme={theme}
              visualPct={visualPct}
              isLocked={isLocked}
              mini={false}
              seed={stage.id}
              reducedMotion={reducedMotion}
              strokeWidth={2}
            />

            {/* Icon + Số vòng */}
            <View pointerEvents="none" style={styles.dropCenterContent}>
              <CenterDropIcon icon={stage.icon} status={status} compact={compact} />
              <Text
                style={[
                  styles.dropNumber,
                  compact && styles.dropNumberCompact,
                  isLocked && styles.dropNumberLocked,
                ]}
              >
                {stage.id}
              </Text>
            </View>
          </View>

          {/* Badge % nổi góc trên phải */}
          <View style={[styles.pctBadge, compact && styles.pctBadgeCompact]}>
            <DewGradientFill colors={theme.badgeColors} direction="horizontal" borderRadius={999} />
            <Text style={[styles.pctBadgeText, compact && styles.pctBadgeTextCompact]}>
              {`${pct}%`}
            </Text>
          </View>
        </View>

        {/* Pill nhãn bên dưới - đồng bộ Web pill 3D nổi bật hoặc text gọn */}
        {isPillHighlighted || isSelected ? (
          <View
            style={[
              styles.statusPillHighlighted,
              compact && styles.statusPillCompact,
            ]}
          >
            <DewGradientFill colors={theme.badgeColors} direction="vertical" borderRadius={999} />
            {status === 'completed' ? (
              <Check size={14} color="#FFFFFF" strokeWidth={2} />
            ) : status === 'incomplete' ? (
              <AlertCircle size={14} color="#FFFFFF" strokeWidth={2} />
            ) : status === 'milestone' ? (
              <Trophy size={14} color="#FFFFFF" strokeWidth={2} />
            ) : isLocked ? (
              <Lock size={12} color="#FFFFFF" strokeWidth={2} />
            ) : (
              <BookOpen size={14} color="#FFFFFF" strokeWidth={2} />
            )}
            <Text numberOfLines={1} style={styles.statusPillHighlightedText}>
              {stage.label}
            </Text>
          </View>
        ) : (
          <Text numberOfLines={1} style={styles.desktopLabelPlain}>
            {`${stage.id} · ${stage.label}`}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

/**
 * Biểu tượng Giọt Nước Pha Lê 3D thu gọn (54px) cho danh sách Timeline Mobile - có nước dâng & sóng 2 lớp sống động.
 */
function DewdropMiniIcon({ stage, reducedMotion = false }: { stage: DewdropStageInput; reducedMotion?: boolean }) {
  const status: DewdropStageStatus = stage.status || 'locked';
  const theme = STAGE_THEMES[status] || STAGE_THEMES.locked;
  const pct = clampLiquidPercent(stage.progress);
  const isLocked = status === 'locked';
  const isMilestone = status === 'milestone';
  const isIncomplete = status === 'incomplete';

  const animatedPct = useMobileWaterRiseProgress(stage.progressKey || stage.nodeKey, pct, reducedMotion);

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringFillPct = (isMilestone || isIncomplete) && animatedPct === 0 ? 100 : animatedPct;
  const ringOffset = ringCircumference * (1 - ringFillPct / 100);
  const visualPct = computeVisualDropPct(animatedPct, { isLocked, isMilestone, mini: true });

  return (
    <View style={styles.miniIconOuter}>
      <Svg
        width={54}
        height={54}
        viewBox="0 0 128 128"
        style={[styles.miniSvgAbs, { transform: [{ rotate: '-90deg' }] }]}
        pointerEvents="none"
      >
        <Circle
          cx="64"
          cy="64"
          r={ringRadius}
          fill="rgba(255, 255, 255, 0.78)"
          stroke={isIncomplete ? (theme.ringTrack || '#FECACA') : 'rgba(226, 232, 240, 0.9)'}
          strokeWidth={6}
        />
        {ringFillPct > 0 ? (
          <Circle
            cx="64"
            cy="64"
            r={ringRadius}
            fill="none"
            stroke={theme.ringStroke}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={`${ringCircumference} ${ringCircumference}`}
            strokeDashoffset={ringOffset}
          />
        ) : null}
      </Svg>

      <View style={styles.miniLiquidWrap} pointerEvents="none">
        <DewdropCrystalLiquid
          size={44}
          theme={theme}
          visualPct={visualPct}
          isLocked={isLocked}
          mini
          seed={stage.id}
          reducedMotion={reducedMotion}
          strokeWidth={2.8}
        />
      </View>

      <View pointerEvents="none" style={styles.miniCenterOverlay}>
        {isLocked ? (
          <Lock size={14} color="#64748B" strokeWidth={2} />
        ) : status === 'completed' ? (
          <Check size={14} color="#FFFFFF" strokeWidth={2} />
        ) : isIncomplete ? (
          <AlertCircle size={14} color="#FFFFFF" strokeWidth={2} />
        ) : isMilestone ? (
          <Trophy size={14} color="#FFFFFF" strokeWidth={2} />
        ) : (
          <Text style={styles.miniStepNum}>{stage.id}</Text>
        )}
      </View>
    </View>
  );
}

/** Mốc "Bạn đang ở đây" ở vòng đang học. */
function HereMarker({ inline = false }: { inline?: boolean }) {
  return (
    <View style={[styles.hereMarker, !inline && styles.hereMarkerCenter]}>
      <MapPin size={12} color="#FFFFFF" strokeWidth={2.4} />
      <Text numberOfLines={1} style={styles.hereMarkerText}>Bạn đang ở đây</Text>
    </View>
  );
}

/**
 * Stepper giọt nước pha lê 3D:
 * - Desktop (>= 720px): Hàng ngang 3D lớn với vòng tròn tiến độ & sóng nước sống động.
 * - Mobile (< 720px): Crystal Roadmap Timeline dọc từng bước với nước dâng & sóng 2 lớp chân thật.
 */
export function DewdropStageStepper({
  stages = [],
  activeStageKey = '',
}: {
  stages: DewdropStageInput[];
  activeStageKey?: string;
}) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 720;
  const reducedMotion = useReducedMotion();
  if (!Array.isArray(stages) || stages.length === 0) return null;

  const isStageSelected = (stage: DewdropStageInput) => Boolean(
    activeStageKey
    && (stage.nodeKey === activeStageKey || String(stage.id) === String(activeStageKey)),
  );
  const hasSelected = stages.some(isStageSelected);

  if (isDesktop) {
    return (
      <View style={styles.stepperHorizontal}>
        {stages.map((stage, index) => {
          const isSelected = isStageSelected(stage);
          const status: DewdropStageStatus = stage.status || 'locked';
          const isPillHighlighted = isSelected || (!hasSelected && Boolean(stage.isCurrent));
          const leftColor = status === 'completed'
            ? '#22C55E'
            : status === 'incomplete'
              ? '#EF4444'
              : status === 'active'
                ? '#2563EB'
                : '#CBD5E1';
          const rightColor = status === 'completed'
            ? '#22C55E'
            : status === 'incomplete'
              ? '#FCA5A5'
              : '#CBD5E1';
          return (
            <React.Fragment key={stage.nodeKey || stage.id || index}>
              <View style={[styles.stageSlotHorizontal, { marginTop: roadWaveTop(index) }]}>
                {stage.isCurrent && status !== 'locked' ? <HereMarker /> : <View style={styles.hereSpacer} />}
                <DewdropNode
                  stage={stage}
                  isSelected={isSelected}
                  isPillHighlighted={isPillHighlighted}
                  compact={stages.length >= 5}
                  reducedMotion={reducedMotion}
                />
              </View>
              {index < stages.length - 1 ? (
                <View pointerEvents="none" style={[styles.desktopConnector, { transform: [{ rotate: index % 2 ? '-28deg' : '28deg' }] }]}>
                  <View style={[styles.desktopConnDot, { backgroundColor: leftColor }]} />
                  <View style={[styles.desktopConnBar, { backgroundColor: leftColor }]} />
                  <View style={[styles.desktopConnDot, { backgroundColor: rightColor }]} />
                </View>
              ) : null}
            </React.Fragment>
          );
        })}
      </View>
    );
  }

  return (
    <DewCard contentStyle={styles.mobileTimelineList}>
      {stages.map((stage, index) => {
        const road = roadSegments(index, stages.length);
        const status: DewdropStageStatus = stage.status || 'locked';
        const pct = clampLiquidPercent(stage.progress);
        const isLocked = status === 'locked';
        const isDone = status === 'completed';
        const isIncomplete = status === 'incomplete';
        const isMilestone = status === 'milestone';
        const isCurrent = Boolean(stage.isCurrent) && !isLocked;
        const prevStatus = index > 0 ? stages[index - 1]?.status : undefined;
        const prevIncomplete = prevStatus === 'incomplete';
        const prevDone = index > 0 && (
          prevStatus === 'completed' || clampLiquidPercent(stages[index - 1]?.progress) >= 100
        );
        const curDone = isDone || pct >= 100;
        const isSelected = isStageSelected(stage);
        const topColor = prevIncomplete ? '#EF4444' : prevDone ? dewColors.primary500 : '#CBD5E1';
        const bottomColor = isIncomplete ? '#EF4444' : curDone ? dewColors.primary500 : '#CBD5E1';
        const tiers = Array.isArray(stage.tiers) && stage.tiers.length > 0
          ? stage.tiers
          : [
            { key: 'easy', done: isDone || pct >= 33 },
            { key: 'medium', done: isDone || pct >= 66 },
            { key: 'hard', done: isDone || pct >= 100 },
          ];
        const tierDotColors = ['#22C55E', '#F59E0B', '#EF4444'];
        const dotColor = (t: { key: string; done: boolean }, i: number) => {
          if (!t.done) {
            return '#CBD5E1';
          }
          if (t.key === 'easy' || i === 0) return tierDotColors[0];
          if (t.key === 'medium' || i === 1) return tierDotColors[1];
          return tierDotColors[2];
        };

        return (
          <View key={stage.nodeKey || stage.id || index} style={styles.mobileRow}>
            <View style={styles.mobileRailCol}>
              <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${ROAD_WIDTH} 100`} preserveAspectRatio="none" pointerEvents="none">
                {road.top ? <Path d={road.top} fill="none" stroke={topColor} strokeWidth={6} strokeDasharray={prevDone && !prevIncomplete ? undefined : '1 11'} vectorEffect="non-scaling-stroke" strokeLinecap="round" /> : null}
                {road.bottom ? <Path d={road.bottom} fill="none" stroke={bottomColor} strokeWidth={6} strokeDasharray={curDone && !isIncomplete ? undefined : '1 11'} vectorEffect="non-scaling-stroke" strokeLinecap="round" /> : null}
              </Svg>
              <View style={{ marginLeft: roadNodeLeft(index) }}>
                <DewdropMiniIcon stage={stage} reducedMotion={reducedMotion} />
              </View>
            </View>

            <Pressable
              onPress={() => stage.onClick?.()}
              accessibilityRole="button"
              accessibilityLabel={`Vòng ${stage.id}: ${stage.label} · ${pct}%`}
              accessibilityState={{ expanded: isSelected }}
              style={({ pressed }) => [
                styles.mobileCardBase,
                isLocked
                  ? styles.mobileCardLocked
                  : isIncomplete
                    ? styles.mobileCardIncomplete
                    : isCurrent
                      ? styles.mobileCardCurrent
                      : isDone
                        ? styles.mobileCardDone
                        : isMilestone
                          ? styles.mobileCardMilestone
                          : styles.mobileCardActive,
                isSelected && (isIncomplete ? styles.mobileCardSelectedIncomplete : styles.mobileCardSelected),
                pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] },
              ]}
            >
              {isLocked ? (
                <>
                  <Text numberOfLines={1} style={[styles.mobileCardTitle, styles.mobileCardTitleLocked, { flex: 1 }]}>
                    {stage.label}
                  </Text>
                  <ChevronDown size={16} color="#94A3B8" strokeWidth={2} />
                </>
              ) : isIncomplete ? (
                <>
                  <View style={styles.mobileCardBody}>
                    <Text numberOfLines={2} style={styles.mobileCardTitleIncomplete}>
                      {stage.label}
                    </Text>
                    <Text numberOfLines={2} style={styles.mobileCardSubIncomplete}>
                      {(stage.exercisesTotalCount || 0) > 0
                        ? `Đã làm ${stage.exercisesDoneCount || 0}/${stage.exercisesTotalCount} câu · Bấm để làm tiếp`
                        : 'Chưa hoàn thành · Bấm để làm tiếp'}
                    </Text>
                  </View>
                  <View style={styles.mobileIncompleteBadge}>
                    <AlertCircle size={12} color={brandScale[600]} strokeWidth={2} />
                    <Text style={styles.mobileIncompleteBadgeText}>{`${pct}%`}</Text>
                  </View>
                </>
              ) : isCurrent ? (
                <>
                  <View style={styles.mobileCardBody}>
                    <HereMarker inline />
                    <Text numberOfLines={1} style={styles.mobileCardTitle}>
                      {`${stage.label}${pct > 0 ? ` (${pct}%)` : ''}`}
                    </Text>
                    <View style={styles.mobileTierDotsRow}>
                      {tiers.slice(0, 3).map((tier, tierIdx) => (
                        <View
                          key={tier.key || tierIdx}
                          style={[
                            styles.mobileTierDot,
                            { backgroundColor: dotColor(tier, tierIdx) },
                          ]}
                        />
                      ))}
                    </View>
                    <View style={styles.mobileProgressTrack}>
                      {pct > 0 ? (
                        <View style={[styles.mobileProgressFillWrap, { width: `${Math.max(8, pct)}%` }]}>
                          <DewGradientFill colors={dewGradients.primary} direction="horizontal" borderRadius={999} />
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <View style={styles.mobileCardRight}>
                    <View style={styles.mobileCurrentGo}>
                      <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.4} />
                    </View>
                  </View>
                </>
              ) : isDone ? (
                <>
                  <Text numberOfLines={2} style={[styles.mobileCardTitle, styles.mobileCardTitleGrow]}>
                    {stage.label}
                  </Text>
                  <View style={styles.mobileDoneBadge}>
                    <Check size={12} color={dewBadges.emerald.text} strokeWidth={2} />
                    <Text style={styles.mobileDoneBadgeText}>100%</Text>
                  </View>
                </>
              ) : isMilestone ? (
                <>
                  <Text numberOfLines={2} style={[styles.mobileCardTitle, styles.mobileCardTitleGrow]}>
                    {stage.label}
                  </Text>
                  <DewButton
                    variant="amber"
                    size="xs"
                    label="Vượt chủ đề"
                    rightIcon={<CtaArrowBadge size="xs" tone="amber" />}
                    decorative
                  />
                </>
              ) : (
                <>
                  <Text numberOfLines={2} style={[styles.mobileCardTitle, styles.mobileCardTitleGrow]}>
                    {stage.label}
                  </Text>
                  <View style={styles.mobileActiveBadge}>
                    <Text style={styles.mobileActiveBadgeText}>{pct > 0 ? `${pct}%` : 'Mở'}</Text>
                    {pct > 0 ? null : <CtaArrowBadge size="xs" tone="sky" />}
                  </View>
                </>
              )}
            </Pressable>
          </View>
        );
      })}
    </DewCard>
  );
}

const styles = StyleSheet.create({
  stepperRow: {
    width: '100%',
  },
  stepperHorizontal: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  stageSlotHorizontal: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  desktopConnector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 80,
    paddingHorizontal: 2,
    flexShrink: 0,
  },
  desktopConnDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  desktopConnBar: {
    width: 18,
    height: 2.5,
    borderRadius: 2,
  },
  nodeAndHorizontalConnector: {
    position: 'relative',
    width: '100%',
    alignItems: 'center',
  },
  horizontalConnector: {
    position: 'absolute',
    top: 52,
    right: -24,
    width: 48,
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    zIndex: 0,
  },
  horizontalConnectorCompact: {
    top: 41,
    right: -18,
    width: 36,
  },
  mobileTimelineList: {
    width: '100%',
    gap: 0,
  },
  mobileRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  mobileRailCol: {
    width: ROAD_WIDTH,
    minHeight: 72,
    justifyContent: 'center',
    flexShrink: 0,
  },
  hereMarker: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    backgroundColor: '#C62828',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  hereMarkerText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  hereMarkerCenter: {
    alignSelf: 'center',
    marginBottom: 8,
  },
  hereSpacer: {
    height: 28,
  },
  miniIconOuter: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  miniSvgAbs: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 1,
  },
  miniLiquidWrap: {
    position: 'relative',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCenterOverlay: {
    position: 'absolute',
    inset: 0,
    zIndex: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
  },
  miniStepNum: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(15, 23, 42, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  mobileCardBase: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    alignContent: 'center',
    gap: 8,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginVertical: 3,
  },
  mobileCardTitleGrow: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 78,
  },
  mobileCardCurrent: {
    borderWidth: 1.5,
    borderColor: dewColors.blue400,
    backgroundColor: dewColors.surfaceSky,
    shadowColor: dewColors.blue600,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  mobileCardDone: {
    borderColor: dewColors.border,
    backgroundColor: dewColors.primarySoft,
  },
  mobileCardIncomplete: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    shadowColor: '#EF4444',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  mobileCardSelectedIncomplete: {
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  mobileCardTitleIncomplete: {
    fontSize: 13.5,
    fontWeight: '800',
    color: brandScale[800],
  },
  mobileCardSubIncomplete: {
    fontSize: 11,
    fontWeight: '600',
    color: brandScale[600],
  },
  mobileIncompleteBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mobileIncompleteBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: brandScale[600],
  },
  mobileCardMilestone: {
    borderColor: '#FBBF24',
    backgroundColor: dewColors.amberSoft,
  },
  mobileCardActive: {
    borderColor: '#BAE6FD',
    backgroundColor: dewColors.surfaceSolid,
  },
  mobileCardLocked: {
    minHeight: 44,
    borderColor: '#E2E8F0',
    backgroundColor: dewColors.surfaceSolid,
    paddingVertical: 6,
  },
  mobileTierDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  mobileTierDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mobileCardSelected: {
    borderWidth: 2,
    borderColor: '#0EA5E9',
  },
  mobileCardBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  mobileCurrentTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 1,
  },
  mobileCurrentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  mobileCurrentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0284C7',
  },
  mobileCurrentPillText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#0369A1',
    letterSpacing: 0.3,
  },
  mobileCurrentPct: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0369A1',
  },
  mobileCardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  mobileCardTitleLocked: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  mobileCardSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  mobileProgressTrack: {
    marginTop: 4,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  mobileProgressFillWrap: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  mobileProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: dewColors.blue500,
  },
  mobileCurrentGo: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginTop: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#C62828',
  },
  mobileCardRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
  },
  mobileActionCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: dewColors.blue600,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  mobileActionCtaText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  mobileDoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: dewBadges.emerald.bg,
    borderWidth: 1,
    borderColor: dewBadges.emerald.border,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mobileDoneBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: dewBadges.emerald.text,
  },
  mobileMilestoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: dewBadges.amber.bg,
    borderWidth: 1,
    borderColor: dewBadges.amber.border,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mobileMilestoneBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: dewBadges.amber.text,
  },
  mobileLockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mobileLockedBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  mobileActiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: dewBadges.blue.bg,
    borderWidth: 1,
    borderColor: dewBadges.blue.border,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mobileActiveBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: dewBadges.blue.text,
  },
  nodeWrapper: {
    alignItems: 'center',
    maxWidth: '100%',
    zIndex: 2,
  },
  nodePressable: {
    alignItems: 'center',
  },
  nodePressed: {
    transform: [{ scale: 0.96 }],
  },
  ringContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  laurelSvg: {
    position: 'absolute',
    bottom: -4,
    width: 126,
    height: 82,
    zIndex: 0,
  },
  ringSvg: {
    position: 'absolute',
    inset: 0,
    zIndex: 1,
  },
  dropShadowWrap: {
    position: 'relative',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  dropCenterContent: {
    position: 'absolute',
    inset: 0,
    zIndex: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    gap: 1,
  },
  dropNumber: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 21,
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(15, 23, 42, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  dropNumberCompact: {
    fontSize: 18,
    lineHeight: 20,
  },
  dropNumberLocked: {
    color: '#475569',
    textShadowColor: 'transparent',
  },
  pctBadge: {
    position: 'absolute',
    top: 0,
    right: -4,
    zIndex: 4,
    overflow: 'hidden',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    paddingHorizontal: 9,
    paddingVertical: 3,
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  pctBadgeCompact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  pctBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  pctBadgeTextCompact: {
    fontSize: 10,
  },
  statusPill: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 185,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  statusPillCompact: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: 136,
  },
  pillDoneCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
  },
  statusPillHighlighted: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    maxWidth: 165,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    shadowColor: '#0EA5E9',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  statusPillHighlightedText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  desktopLabelPlain: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    maxWidth: 142,
  },
});
