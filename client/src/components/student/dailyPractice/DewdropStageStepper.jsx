import { useEffect, useId, useState } from 'react';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  Lock,
  Trophy,
  User,
} from 'lucide-react';
import {
  DEWDROP_BUBBLES,
  DEWDROP_MINI_BUBBLES,
  TEARDROP_PATH,
  buildPeriodicWavePath,
  clampLiquidPercent,
  computeBubbleBounds,
  computeVisualDropPct,
  computeWaveY,
} from '../../../../../shared/dailyPractice/dewdropLiquid.mjs';
import { useLanguage } from '../../../context/LanguageContext';
import { useReducedMotion } from './animationConstants';

const DEW_DROP_PCT_KEY = 'dew_drop_pct_v1';

function readSavedDropPct(progressKey) {
  if (!progressKey || typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(DEW_DROP_PCT_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const val = map?.[progressKey];
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

function writeSavedDropPct(progressKey, pct) {
  if (!progressKey || typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(DEW_DROP_PCT_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[progressKey] = pct;
    sessionStorage.setItem(DEW_DROP_PCT_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage quota */
  }
}

function useWaterRiseProgress(progressKey, targetPct) {
  const reducedMotion = useReducedMotion();
  const [displayPct, setDisplayPct] = useState(() => {
    if (reducedMotion || !progressKey) return targetPct;
    const saved = readSavedDropPct(progressKey);
    if (typeof saved === 'number' && saved < targetPct) {
      return saved;
    }
    return targetPct;
  });

  useEffect(() => {
    if (reducedMotion) {
      setDisplayPct(targetPct);
      writeSavedDropPct(progressKey, targetPct);
      return undefined;
    }

    let raf1 = 0;
    let raf2 = 0;
    const saved = readSavedDropPct(progressKey);
    if (typeof saved === 'number' && saved < targetPct) {
      setDisplayPct(saved);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setDisplayPct(targetPct);
        });
      });
    } else {
      setDisplayPct(targetPct);
    }
    writeSavedDropPct(progressKey, targetPct);

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [progressKey, targetPct, reducedMotion]);

  return displayPct;
}

export const DEFAULT_DEWDROP_STAGES = [
  { id: 1, label: 'Hoàn thành', progress: 100, status: 'completed', icon: 'user' },
  { id: 2, label: 'Đang học', progress: 70, status: 'active', icon: 'graduation' },
  { id: 3, label: 'Chưa mở', progress: 0, status: 'locked', icon: 'lock' },
  { id: 4, label: 'Vượt chặng', progress: 0, status: 'milestone', icon: 'trophy' },
];

const STAGE_THEMES = {
  completed: {
    baseStart: '#F0FDF4',
    baseEnd: '#BBF7D0',
    liquidStart: '#65E01B',
    liquidMid: '#22C55E',
    liquidEnd: '#16A34A',
    waveCrest: 'rgba(240, 253, 244, 0.94)',
    ringStroke: '#22C55E',
    ringTrack: '#DCFCE7',
    ringGlow: 'none',
    ringHoverGlow: 'none',
    dropShadow: 'drop-shadow(0 6px 12px rgba(22, 163, 74, 0.24))',
    badgeClass: 'bg-gradient-to-b from-[#4ADE80] to-[#16A34A] shadow-[0_4px_10px_-2px_rgba(22,163,74,0.42)]',
    activePillClass: 'bg-gradient-to-b from-[#4ADE80] via-[#22C55E] to-[#16A34A] shadow-[0_8px_18px_-4px_rgba(22,163,74,0.48),inset_0_1.5px_0_rgba(255,255,255,0.48)]',
    pillTextClass: 'text-[#15803D]',
    pillAfterGlow: 'after:bg-emerald-400/50',
    pillActiveRing: 'ring-2 ring-emerald-400/80',
  },
  active: {
    baseStart: '#EFF6FF',
    baseEnd: '#BFDBFE',
    liquidStart: '#38BDF8',
    liquidMid: '#2563EB',
    liquidEnd: '#1D4ED8',
    waveCrest: 'rgba(224, 242, 254, 0.95)',
    ringStroke: '#2563EB',
    ringTrack: '#DBEAFE',
    ringGlow: 'none',
    ringHoverGlow: 'none',
    dropShadow: 'drop-shadow(0 8px 14px rgba(37, 99, 235, 0.22))',
    badgeClass: 'bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] shadow-[0_4px_10px_-2px_rgba(37,99,235,0.45)]',
    activePillClass: 'bg-gradient-to-b from-[#3B82F6] via-[#2563EB] to-[#1D4ED8] shadow-[0_8px_18px_-4px_rgba(37,99,235,0.52),inset_0_1.5px_0_rgba(255,255,255,0.48)]',
    pillTextClass: 'text-[#0284C7]',
    pillAfterGlow: 'after:bg-sky-400/50',
    pillActiveRing: 'ring-2 ring-sky-400/80',
  },
  locked: {
    baseStart: '#E2E8F0',
    baseEnd: '#94A3B8',
    liquidStart: '#CBD5E1',
    liquidMid: '#94A3B8',
    liquidEnd: '#64748B',
    waveCrest: 'rgba(241, 245, 249, 0.8)',
    ringStroke: '#CBD5E1',
    ringTrack: '#E2E8F0',
    ringGlow: 'none',
    ringHoverGlow: 'none',
    dropShadow: 'drop-shadow(0 4px 10px rgba(100, 116, 139, 0.16))',
    badgeClass: 'bg-gradient-to-b from-[#94A3B8] to-[#64748B] shadow-xs',
    activePillClass: 'bg-gradient-to-b from-[#94A3B8] to-[#64748B] shadow-md',
    pillTextClass: 'text-[#475569]',
    pillAfterGlow: 'after:bg-slate-300/35',
    pillActiveRing: 'ring-2 ring-slate-300',
  },
  incomplete: {
    baseStart: '#FEE2E2',
    baseEnd: '#FCA5A5',
    liquidStart: '#F87171',
    liquidMid: '#EF4444',
    liquidEnd: '#DC2626',
    waveCrest: 'rgba(254, 226, 226, 0.95)',
    ringStroke: '#EF4444',
    ringTrack: '#FECACA',
    ringGlow: 'none',
    ringHoverGlow: 'none',
    dropShadow: 'drop-shadow(0 6px 12px rgba(220, 38, 38, 0.28))',
    badgeClass: 'bg-gradient-to-b from-[#F87171] to-[#DC2626] shadow-[0_4px_10px_-2px_rgba(220,38,38,0.45)]',
    activePillClass: 'bg-gradient-to-b from-[#F87171] via-[#EF4444] to-[#DC2626] shadow-[0_8px_18px_-4px_rgba(220,38,38,0.5),inset_0_1.5px_0_rgba(255,255,255,0.45)]',
    pillTextClass: 'text-[#DC2626]',
    pillAfterGlow: 'after:bg-red-400/50',
    pillActiveRing: 'ring-2 ring-red-400/80',
  },
  milestone: {
    baseStart: '#FFF7ED',
    baseEnd: '#FBBF24',
    liquidStart: '#FBBF24',
    liquidMid: '#F59E0B',
    liquidEnd: '#D97706',
    waveCrest: 'rgba(255, 247, 237, 0.94)',
    ringStroke: '#F59E0B',
    ringTrack: '#FEF3C7',
    ringGlow: 'none',
    ringHoverGlow: 'none',
    dropShadow: 'drop-shadow(0 6px 12px rgba(217, 119, 6, 0.2))',
    badgeClass: 'bg-gradient-to-b from-[#FBBF24] to-[#D97706] shadow-[0_4px_10px_-2px_rgba(245,158,11,0.45)]',
    activePillClass: 'bg-gradient-to-b from-[#FBBF24] via-[#F59E0B] to-[#D97706] shadow-[0_8px_18px_-4px_rgba(245,158,11,0.5),inset_0_1.5px_0_rgba(255,255,255,0.48)]',
    pillTextClass: 'text-[#D97706]',
    pillAfterGlow: 'after:bg-amber-400/50',
    pillActiveRing: 'ring-2 ring-amber-400/80',
  },
};

function clampPercent(value) {
  return clampLiquidPercent(value);
}

function MilestoneLaurelSVG() {
  return (
    <svg
      viewBox="0 0 144 96"
      className="pointer-events-none absolute -bottom-1.5 left-1/2 z-0 h-[92px] w-[142px] -translate-x-1/2 opacity-90"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="dew-laurel-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <g fill="url(#dew-laurel-gold)">
        <ellipse cx="18" cy="48" rx="7" ry="2.8" transform="rotate(-38 18 48)" />
        <ellipse cx="22" cy="59" rx="7" ry="2.8" transform="rotate(-26 22 59)" />
        <ellipse cx="29" cy="69" rx="7" ry="2.8" transform="rotate(-14 29 69)" />
        <ellipse cx="38" cy="77" rx="7" ry="2.8" transform="rotate(-2 38 77)" />
        <ellipse cx="126" cy="48" rx="7" ry="2.8" transform="rotate(38 126 48)" />
        <ellipse cx="122" cy="59" rx="7" ry="2.8" transform="rotate(26 122 59)" />
        <ellipse cx="115" cy="69" rx="7" ry="2.8" transform="rotate(14 115 69)" />
        <ellipse cx="106" cy="77" rx="7" ry="2.8" transform="rotate(2 106 77)" />
      </g>
    </svg>
  );
}

function CenterDropIcon({ icon, status, compact = false }) {
  if (status === 'completed') {
    const cls = compact
      ? 'h-3.5 w-3.5 text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.3)]'
      : 'h-4 w-4 text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.3)]';
    return <Check className={cls} strokeWidth={2.6} aria-hidden="true" />;
  }
  if (status === 'incomplete') {
    const cls = compact
      ? 'h-3.5 w-3.5 text-white drop-shadow-[0_1px_2px_rgba(127,29,29,0.45)]'
      : 'h-4 w-4 text-white drop-shadow-[0_1px_2px_rgba(127,29,29,0.45)]';
    return <AlertCircle className={cls} strokeWidth={2.5} aria-hidden="true" />;
  }
  if (status === 'locked') {
    const cls = compact ? 'h-3.5 w-3.5 text-slate-600/85' : 'h-4 w-4 text-slate-600/85';
    return <Lock className={cls} strokeWidth={2.2} aria-hidden="true" />;
  }
  const resolvedIcon = icon || (status === 'milestone' ? 'trophy' : 'graduation');
  const cls = compact
    ? 'h-3.5 w-3.5 text-white drop-shadow-[0_1px_3px_rgba(15,23,42,0.35)]'
    : 'h-4 w-4 text-white drop-shadow-[0_1px_3px_rgba(15,23,42,0.35)]';
  if (resolvedIcon === 'user') return <User className={cls} strokeWidth={2.1} aria-hidden="true" />;
  if (resolvedIcon === 'trophy') return <Trophy className={cls} strokeWidth={2.1} aria-hidden="true" />;
  if (resolvedIcon === 'clipboard') return <ClipboardCheck className={cls} strokeWidth={2.1} aria-hidden="true" />;
  return <GraduationCap className={cls} strokeWidth={2.1} aria-hidden="true" />;
}

function ActivePillIcon({ status, compact = false }) {
  const iconSize = compact ? 11 : 13;
  if (status === 'completed') {
    return <Check size={iconSize} strokeWidth={2.6} className="shrink-0" aria-hidden="true" />;
  }
  if (status === 'incomplete') {
    return <AlertCircle size={iconSize} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />;
  }
  if (status === 'milestone') {
    return <Trophy size={iconSize} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />;
  }
  if (status === 'locked') {
    return <Lock size={compact ? 11 : 12} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />;
  }
  return <BookOpen size={iconSize} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />;
}

/** Nút Giọt Nước Pha Lê 3D có vòng tiến độ SVG, chất lỏng dâng theo % và pill phát sáng. */
export function DewdropNode({
  stage,
  isSelected = false,
  isPillHighlighted = false,
  compact = false,
  isFirst = false,
  isLast = false,
  anchorRef,
}) {
  const uid = useId().replace(/:/g, '');
  const { t, tr } = useLanguage();
  const reducedMotion = useReducedMotion();
  const status = stage?.status || 'locked';
  const theme = STAGE_THEMES[status] || STAGE_THEMES.locked;
  const pct = clampPercent(stage?.progress);
  const isLocked = status === 'locked';
  const isMilestone = status === 'milestone';
  const animatedPct = useWaterRiseProgress(stage?.progressKey || stage?.nodeKey, pct);

  const clipId = `teardropShape-${uid}`;
  const baseGradId = `dew-crystal-base-${uid}`;
  const liquidGradId = `dew-crystal-liquid-${uid}`;
  const glossGradId = `dew-crystal-gloss-${uid}`;
  const sheenGradId = `dew-crystal-sheen-${uid}`;

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const isIncomplete = status === 'incomplete';
  const ringFillPct = (isMilestone || isIncomplete) && animatedPct === 0 ? 100 : animatedPct;
  const ringOffset = ringCircumference * (1 - ringFillPct / 100);

  // Mực chất lỏng dâng mượt từ % cũ lên % mới trong 800ms kèm sóng nhấp nhô nhẹ
  const targetVisualPct = computeVisualDropPct(pct, { isLocked, isMilestone });
  const animatedVisualPct = computeVisualDropPct(animatedPct, { isLocked, isMilestone });
  const waveY = computeWaveY(targetVisualPct);
  const animatedWaveY = computeWaveY(animatedVisualPct);
  const riseDeltaY = Number((animatedWaveY - waveY).toFixed(2));
  const frontAmp = targetVisualPct >= 100 ? 2.6 : 4.2;
  const backAmp = targetVisualPct >= 100 ? 2.2 : 3.6;
  const backWavePath = buildPeriodicWavePath(waveY - 1.5, backAmp, true);
  const backCrestPath = buildPeriodicWavePath(waveY - 1.5, backAmp, false);
  const frontWavePath = buildPeriodicWavePath(waveY, frontAmp, true);
  const frontCrestPath = buildPeriodicWavePath(waveY, frontAmp, false);
  const bubbleBounds = computeBubbleBounds(waveY);

  const handleActivate = () => {
    stage?.onClick?.(stage);
  };

  const tooltipSubText = status === 'completed'
    ? t('Đã hoàn thành · 100%', 'Completed · 100%')
    : status === 'active'
      ? (pct > 0
        ? t(`Đang học · ${pct}% · Bấm để tiếp tục`, `In progress · ${pct}% · Click to continue`)
        : t('Sẵn sàng · Bấm để bắt đầu', 'Ready · Click to start'))
      : status === 'incomplete'
        ? t('Chưa hoàn thành · Làm tiếp', 'Incomplete · Keep going')
        : status === 'milestone'
          ? t('Mốc vượt chặng · Thưởng XP', 'Milestone · Earn XP')
          : t('Hoàn thành bước trước', 'Complete the previous step');

  const tooltipPosClass = isFirst && !isLast
    ? 'left-0 text-left'
    : isLast && !isFirst
      ? 'right-0 text-right'
      : 'left-1/2 -translate-x-1/2 text-center';
  const isLongLabel = String(stage?.label || '').trim().length > 10;
  const compactPill = compact || isLongLabel;

  return (
    <div
      data-path-hub=""
      data-node-state={stage?.nodeState || status}
      data-path-current={stage?.isCurrent ? '1' : undefined}
      className="relative z-10 flex w-full min-w-0 flex-col items-center"
    >
      <button
        type="button"
        onClick={handleActivate}
        aria-label={`${stage?.id} · ${stage?.label} · ${pct}%`}
        aria-expanded={isSelected}
        className={`group relative flex w-full min-w-0 flex-col items-center outline-none focus:outline-none focus-visible:outline-none ${isLocked
          ? 'cursor-not-allowed'
          : 'cursor-pointer transition-all duration-300 hover:-translate-y-0.5'
          }`}
      >
        {/* Hover Tooltip nổi phía trên Giọt Nước */}
        <div
          role="tooltip"
          className={`pointer-events-none invisible absolute bottom-full z-40 mb-2 w-max max-w-none whitespace-nowrap translate-y-1 rounded-xl border border-emerald-200/80 bg-white/95 px-2.5 py-1 opacity-0 shadow-[0_10px_24px_-8px_rgba(15,23,42,0.22)] backdrop-blur-md transition-all duration-200 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-y-0 group-focus-visible:opacity-100 ${tooltipPosClass}`}
        >
          <p className="text-[11px] font-black text-slate-900 leading-tight">
            {stage?.id}. {tr(stage?.label || '')}
          </p>
          <p className={`mt-0.5 text-[10px] font-bold leading-tight ${status === 'completed' ? 'text-emerald-600' : status === 'active' ? 'text-sky-600' : status === 'milestone' ? 'text-amber-600' : 'text-slate-500'}`}>
            {tooltipSubText}
          </p>
        </div>

        {/* 1. Vòng tròn tiến độ SVG bao ngoài */}
        <div className={`relative flex items-center justify-center ${compact ? 'h-[88px] w-[88px] lg:h-[96px] lg:w-[96px]' : 'h-24 w-24 md:h-[100px] md:w-[100px]'}`}>
          {status === 'active' && !isLocked && !reducedMotion ? (
            <span
              aria-hidden="true"
              className="dew-active-halo pointer-events-none absolute inset-1 rounded-full bg-sky-400/20"
            />
          ) : null}
          {isMilestone ? <MilestoneLaurelSVG /> : null}

          <svg
            viewBox="0 0 128 128"
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90 transition-all duration-300"
            style={{ filter: theme.ringGlow }}
            aria-hidden="true"
          >
            <circle
              cx="64"
              cy="64"
              r={ringRadius}
              fill="rgba(255, 255, 255, 0.9)"
              stroke={theme.ringTrack || 'rgba(226, 232, 240, 0.9)'}
              strokeWidth="4.5"
              className="dew-ring-bg"
            />
            {ringFillPct > 0 ? (
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke={theme.ringStroke}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-[800ms] ease-out"
              />
            ) : null}
          </svg>

          {/* 2. Giọt Nước Pha Lê 3D ở tâm */}
          <svg
            viewBox="0 0 128 128"
            className={`pointer-events-none relative z-[1] transition-all duration-300 group-hover:brightness-105 ${compact ? 'h-[72px] w-[72px] lg:h-[80px] lg:w-[80px]' : 'h-20 w-20 md:h-[84px] md:w-[84px]'}`}
            style={{ filter: theme.dropShadow }}
            aria-hidden="true"
          >
            <defs>
              <clipPath id={clipId}>
                <path d={TEARDROP_PATH} />
              </clipPath>
              <linearGradient id={baseGradId} x1="20%" y1="5%" x2="85%" y2="95%">
                <stop offset="0%" stopColor={theme.baseStart} stopOpacity={isMilestone ? 0.96 : 0.86} />
                <stop offset="100%" stopColor={theme.baseEnd} stopOpacity={isMilestone ? 0.98 : 0.78} />
              </linearGradient>
              <linearGradient id={liquidGradId} x1="20%" y1="0%" x2="80%" y2="100%">
                <stop offset="0%" stopColor={theme.liquidStart} />
                <stop offset="48%" stopColor={theme.liquidMid} />
                <stop offset="100%" stopColor={theme.liquidEnd} />
              </linearGradient>
              <linearGradient id={glossGradId} x1="15%" y1="0%" x2="70%" y2="85%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.78" />
                <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>

            <g clipPath={`url(#${clipId})`}>
              {/* Nền kính pha lê mờ */}
              <rect x="20" y="10" width="88" height="106" fill={`url(#${baseGradId})`} />

              {/* Mặt cắt kim cương tinh tế & vệt lóe sáng chỉ xuất hiện khi rê chuột vào bước chưa mở */}
              {isLocked ? (
                <>
                  <path
                    d="M 64 14 L 46 62 L 64 112 M 64 14 L 82 62 L 64 112 M 26 75 L 46 62 L 82 62 L 102 75"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.26)"
                    strokeWidth="1.2"
                    className="transition-opacity duration-300 group-hover:opacity-90"
                  />
                  <polygon
                    points="10,-8 36,-8 8,124 -18,124"
                    fill={`url(#${sheenGradId})`}
                    className="dew-diamond-sheen"
                  />
                </>
              ) : null}

              {/* Lớp chất lỏng dâng & sóng nước chuyển động liên tục */}
              {!isLocked && targetVisualPct > 0 ? (
                <g
                  className="dew-water-rise"
                  style={{ transform: `translateY(${riseDeltaY}px)` }}
                >
                  <g className="dew-water-bob">
                    {/* Sóng nền phía sau trôi sang trái */}
                    <g opacity="0.52">
                      <path d={backWavePath} fill={theme.liquidStart} />
                      <path d={backCrestPath} fill="none" stroke="rgba(255, 255, 255, 0.34)" strokeWidth="1.2" />
                      {!reducedMotion ? (
                        <animateTransform
                          attributeName="transform"
                          type="translate"
                          from="0 0"
                          to="-64 0"
                          dur="3.8s"
                          repeatCount="indefinite"
                        />
                      ) : null}
                    </g>

                    {/* Sóng chính phía trước trôi sang phải + vệt sáng mặt nước */}
                    <g opacity="0.96">
                      <path d={frontWavePath} fill={`url(#${liquidGradId})`} />
                      <path d={frontCrestPath} fill="none" stroke={theme.waveCrest} strokeWidth="2.3" strokeLinecap="round" />
                      {!reducedMotion ? (
                        <animateTransform
                          attributeName="transform"
                          type="translate"
                          from="0 0"
                          to="64 0"
                          dur="2.5s"
                          repeatCount="indefinite"
                        />
                      ) : null}
                    </g>

                    {/* 3 bọt khí li ti nổi nhẹ từ đáy lên mặt nước */}
                    {!reducedMotion && bubbleBounds.visible ? DEWDROP_BUBBLES.map((b) => (
                      <circle key={b.id} cx={b.cx} cy={bubbleBounds.startY} r={b.r} fill="#FFFFFF" opacity="0">
                        <animate
                          attributeName="cy"
                          values={`${bubbleBounds.startY};${bubbleBounds.endY}`}
                          dur={`${b.durSec}s`}
                          begin={`${b.delaySec}s`}
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="cx"
                          values={`${b.cx};${b.cx + b.sway};${b.cx}`}
                          dur={`${b.durSec}s`}
                          begin={`${b.delaySec}s`}
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="opacity"
                          values="0;0.7;0"
                          dur={`${b.durSec}s`}
                          begin={`${b.delaySec}s`}
                          repeatCount="indefinite"
                        />
                      </circle>
                    )) : null}
                  </g>
                </g>
              ) : null}

              {/* Ánh sáng pha lê phản chiếu góc trên trái */}
              <ellipse cx="47" cy="46" rx="17" ry="26" transform="rotate(-18 47 46)" fill={`url(#${glossGradId})`} />
              <path
                d="M 40 94 Q 64 106 88 94"
                fill="none"
                stroke="rgba(255, 255, 255, 0.35)"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>

            <path
              d={TEARDROP_PATH}
              fill="none"
              stroke="rgba(255, 255, 255, 0.88)"
              strokeWidth="2"
            />

            {/* Tia sao lóe sáng 4 cánh kiểu kim cương khi rê chuột vào bước chưa mở */}
            {isLocked ? (
              <path
                d="M 46 31 L 48.2 37.8 L 55 40 L 48.2 42.2 L 46 49 L 43.8 42.2 L 37 40 L 43.8 37.8 Z"
                fill="#FFFFFF"
                className="dew-diamond-spark"
              />
            ) : null}
          </svg>

          {/* Icon trắng & Số thứ tự đậm ở tâm giọt nước */}
          <div className={`pointer-events-none absolute inset-0 z-[2] flex flex-col items-center justify-center pt-2.5 ${isLocked ? 'text-slate-600/90' : 'text-white'}`}>
            <CenterDropIcon icon={stage?.icon} status={status} compact={compact} />
            <span className={`mt-0.5 font-extrabold leading-none tracking-tight tabular-nums ${isLocked ? '' : 'drop-shadow-[0_1px_3px_rgba(15,23,42,0.35)]'} ${compact ? 'text-[17px] lg:text-[19px]' : 'text-xl md:text-[22px]'}`}>
              {stage?.id}
            </span>
          </div>

          {/* 3. Badge % nổi góc trên phải */}
          <span
            className={`pointer-events-none absolute -top-0.5 -right-2 z-20 rounded-full border border-white/95 font-extrabold leading-none text-white tabular-nums ${compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'} ${theme.badgeClass}`}
          >
            {pct}%
          </span>
        </div>

        {/* 4. Pill 3D nổi bật cho bước đang chọn / đang học hoặc nhãn đầy đủ không cắt chữ */}
        <div
          ref={isSelected ? anchorRef : undefined}
          className="mt-3 flex min-h-[34px] max-w-full items-center justify-center px-0.5"
        >
          {isPillHighlighted ? (
            <span
              className={`relative inline-flex max-w-full items-center justify-center overflow-hidden rounded-2xl border border-white/45 font-extrabold text-white whitespace-normal text-center transition ${compactPill ? 'px-2.5 py-1 text-[10.5px] lg:text-[11px] leading-tight' : 'px-3 py-1 text-[11.5px] lg:text-[12px] leading-tight'} ${theme.activePillClass}`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[2px] left-3 right-3 h-[42%] rounded-full bg-gradient-to-b from-white/40 to-transparent"
              />
              <span className="relative z-10 inline-flex min-w-0 max-w-full items-center justify-center gap-1">
                <ActivePillIcon status={status} compact={compactPill} />
                <span className="break-words" title={stage?.label}>{stage?.label}</span>
              </span>
            </span>
          ) : (
            <span
              title={`${stage?.id} · ${stage?.label}`}
              className={`text-center font-extrabold tracking-tight text-slate-900 leading-tight ${compact ? 'text-[12px] lg:text-[13px]' : 'text-[13px] lg:text-[14px]'}`}
            >
              {compact ? stage?.label : `${stage?.id} · ${stage?.label}`}
            </span>
          )}
        </div>
      </button>
    </div>
  );
}

function DewdropMiniLiquidSvg({ stage }) {
  const uid = useId().replace(/:/g, '');
  const reducedMotion = useReducedMotion();
  const status = stage?.status || 'locked';
  const theme = STAGE_THEMES[status] || STAGE_THEMES.locked;
  const pct = clampPercent(stage?.progress);
  const isLocked = status === 'locked';
  const isMilestone = status === 'milestone';
  const isIncomplete = status === 'incomplete';
  const animatedPct = useWaterRiseProgress(stage?.progressKey || stage?.nodeKey, pct);

  const clipId = `dewMiniClip-${uid}`;
  const baseGradId = `dewMiniBase-${uid}`;
  const liqGradId = `dewMiniLiq-${uid}`;
  const glossGradId = `dewMiniGloss-${uid}`;

  const ringRadius = 56;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringFill = (isMilestone || isIncomplete) && animatedPct === 0 ? 100 : animatedPct;
  const ringOffset = ringCirc * (1 - ringFill / 100);
  const visualPct = computeVisualDropPct(pct, { isLocked, isMilestone, mini: true });
  const animVisPct = computeVisualDropPct(animatedPct, { isLocked, isMilestone, mini: true });
  const waveY = computeWaveY(visualPct, true);
  const animWaveY = computeWaveY(animVisPct, true);
  const riseDeltaY = Number((animWaveY - waveY).toFixed(2));
  const frontAmp = visualPct >= 100 ? 2.5 : 4.0;
  const backAmp = visualPct >= 100 ? 2.1 : 3.4;
  const backWavePath = buildPeriodicWavePath(waveY - 1.5, backAmp, true);
  const backCrestPath = buildPeriodicWavePath(waveY - 1.5, backAmp, false);
  const frontWavePath = buildPeriodicWavePath(waveY, frontAmp, true);
  const frontCrestPath = buildPeriodicWavePath(waveY, frontAmp, false);
  const bubbleBounds = computeBubbleBounds(waveY);

  return (
    <div className="relative z-10 flex h-[54px] w-[54px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 128 128" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="64" cy="64" r={ringRadius} fill="rgba(255,255,255,0.78)" stroke={isIncomplete ? (theme.ringTrack || '#FECACA') : 'rgba(226,232,240,0.9)'} strokeWidth="6" />
        {ringFill > 0 && (
          <circle
            cx="64"
            cy="64"
            r={ringRadius}
            fill="none"
            stroke={theme.ringStroke}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={ringCirc}
            strokeDashoffset={ringOffset}
            className="transition-[stroke-dashoffset] duration-[800ms] ease-out"
          />
        )}
      </svg>
      <svg viewBox="0 0 128 128" className="relative h-11 w-11" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <path d={TEARDROP_PATH} />
          </clipPath>
          <linearGradient id={baseGradId} x1="20%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor={theme.baseStart} stopOpacity="0.95" />
            <stop offset="100%" stopColor={theme.baseEnd} stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id={liqGradId} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor={theme.liquidStart} />
            <stop offset="48%" stopColor={theme.liquidMid} />
            <stop offset="100%" stopColor={theme.liquidEnd} />
          </linearGradient>
          <linearGradient id={glossGradId} x1="15%" y1="0%" x2="70%" y2="85%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect x="20" y="10" width="88" height="106" fill={`url(#${baseGradId})`} />
          {isLocked ? (
            <path
              d="M 64 14 L 46 62 L 64 112 M 64 14 L 82 62 L 64 112 M 26 75 L 46 62 L 82 62 L 102 75"
              fill="none"
              stroke="rgba(255, 255, 255, 0.28)"
              strokeWidth="1.2"
            />
          ) : null}
          {!isLocked && visualPct > 0 && (
            <g className="dew-water-rise" style={{ transform: `translateY(${riseDeltaY}px)` }}>
              <g className="dew-water-bob">
                <g opacity="0.52">
                  <path d={backWavePath} fill={theme.liquidStart} />
                  <path d={backCrestPath} fill="none" stroke="rgba(255, 255, 255, 0.34)" strokeWidth="1.2" />
                  {!reducedMotion ? (
                    <animateTransform
                      attributeName="transform"
                      type="translate"
                      from="0 0"
                      to="-64 0"
                      dur="3.8s"
                      repeatCount="indefinite"
                    />
                  ) : null}
                </g>
                <g opacity="0.96">
                  <path d={frontWavePath} fill={`url(#${liqGradId})`} />
                  <path d={frontCrestPath} fill="none" stroke={theme.waveCrest} strokeWidth="2.3" strokeLinecap="round" />
                  {!reducedMotion ? (
                    <animateTransform
                      attributeName="transform"
                      type="translate"
                      from="0 0"
                      to="64 0"
                      dur="2.5s"
                      repeatCount="indefinite"
                    />
                  ) : null}
                </g>
                {!reducedMotion && bubbleBounds.visible ? DEWDROP_MINI_BUBBLES.map((b) => (
                  <circle key={b.id} cx={b.cx} cy={bubbleBounds.startY} r={b.r} fill="#FFFFFF" opacity="0">
                    <animate
                      attributeName="cy"
                      values={`${bubbleBounds.startY};${bubbleBounds.endY}`}
                      dur={`${b.durSec}s`}
                      begin={`${b.delaySec}s`}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="cx"
                      values={`${b.cx};${b.cx + b.sway};${b.cx}`}
                      dur={`${b.durSec}s`}
                      begin={`${b.delaySec}s`}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0;0.72;0"
                      dur={`${b.durSec}s`}
                      begin={`${b.delaySec}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                )) : null}
              </g>
            </g>
          )}
          <ellipse cx="47" cy="46" rx="17" ry="26" transform="rotate(-18 47 46)" fill={`url(#${glossGradId})`} />
          <path d="M 40 94 Q 64 106 88 94" fill="none" stroke="rgba(255, 255, 255, 0.36)" strokeWidth="3" strokeLinecap="round" />
        </g>
        <path d={TEARDROP_PATH} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2.8" />
      </svg>
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center pt-1 text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.4)]">
        {isLocked ? (
          <Lock size={13} className="text-slate-500" strokeWidth={2} />
        ) : status === 'completed' ? (
          <Check size={14} strokeWidth={2} />
        ) : isIncomplete ? (
          <AlertCircle size={14} strokeWidth={2.5} />
        ) : isMilestone ? (
          <Trophy size={13} strokeWidth={2} />
        ) : (
          <span className="text-xs font-black tabular-nums">{stage?.id}</span>
        )}
      </span>
    </div>
  );
}

/**
 * Stepper 1–6 nút Giọt Nước Pha Lê 3D phát sáng cho trang Luyện tập DewSkill.
 * Desktop (>= 768px): hàng ngang có vòng tiến độ & đường nối chấm-gạch.
 * Mobile (< 768px): timeline dọc gọn dùng giọt mini.
 */
export default function DewdropStageStepper({
  stages = DEFAULT_DEWDROP_STAGES,
  staggered: _staggered = false,
  activeStageKey = '',
  anchorRef,
  className = '',
}) {
  const [isDesktop, setIsDesktop] = useState(() => (
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  ));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!Array.isArray(stages) || stages.length === 0) return null;

  const isStageSelected = (stage) => Boolean(
    activeStageKey
    && (
      (stage.nodeKey && stage.nodeKey === activeStageKey)
      || String(stage.id) === String(activeStageKey)
    ),
  );
  const hasSelected = stages.some(isStageSelected);

  if (isDesktop) {
    return (
      <div className={`w-full py-2 ${className}`}>
        <div className="flex w-full items-start justify-between gap-1 pt-7">
          {stages.map((stage, index) => {
            const isSelected = isStageSelected(stage);
            const status = stage?.status || 'locked';
            const isPillHighlighted = isSelected || (!hasSelected && Boolean(stage?.isCurrent));
            const isFlowing = status === 'completed' || status === 'active';
            const leftColor = status === 'completed'
              ? 'bg-[#22C55E]'
              : status === 'incomplete'
                ? 'bg-[#EF4444]'
                : status === 'active'
                  ? 'bg-[#0EA5E9]'
                  : 'bg-[#CBD5E1]';
            const rightColor = status === 'completed'
              ? 'bg-[#22C55E]'
              : status === 'incomplete'
                ? 'bg-[#FCA5A5]'
                : status === 'active'
                  ? 'bg-[#7DD3FC]'
                  : 'bg-[#CBD5E1]';

            return (
              <div key={stage.nodeKey || stage.id || index} className="contents">
                <div className="flex min-w-0 flex-1 justify-center">
                  <DewdropNode
                    stage={stage}
                    isSelected={isSelected}
                    isPillHighlighted={isPillHighlighted}
                    compact={stages.length >= 5}
                    isFirst={index === 0}
                    isLast={index === stages.length - 1}
                    anchorRef={anchorRef}
                  />
                </div>
                {index < stages.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className="mt-[42px] lg:mt-[46px] flex w-6 lg:w-10 shrink-0 items-center justify-center gap-1"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${leftColor}`} />
                    <span className="relative h-[3px] w-4 lg:w-6 overflow-hidden rounded-full bg-slate-200/90">
                      <span
                        className={`absolute inset-y-0 left-0 rounded-full transition-all duration-500 ${status === 'completed'
                          ? 'w-full bg-gradient-to-r from-emerald-500 to-emerald-400'
                          : status === 'active'
                            ? 'w-3/4 bg-gradient-to-r from-sky-500 to-sky-300'
                            : status === 'incomplete'
                              ? 'w-1/2 bg-red-400'
                              : 'w-0'
                          }`}
                      />
                      {isFlowing ? (
                        <span className="dew-connector-flow pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/85 to-transparent" />
                      ) : null}
                    </span>
                    <span className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${rightColor}`} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`dew-card p-4 sm:p-5 space-y-3 ${className}`}>
      {stages.map((stage, index) => {
        const pct = clampPercent(stage.progress);
        const status = stage?.status || 'locked';
        const isLocked = status === 'locked';
        const isDone = status === 'completed';
        const isIncomplete = status === 'incomplete';
        const isMilestone = status === 'milestone';
        const isCurrent = Boolean(stage?.isCurrent) && !isLocked;
        const isSelected = isStageSelected(stage);
        const tiers = Array.isArray(stage.tiers) && stage.tiers.length > 0
          ? stage.tiers
          : [
            { key: 'easy', done: isDone || pct >= 33 },
            { key: 'medium', done: isDone || pct >= 66 },
            { key: 'hard', done: isDone || pct >= 100 },
          ];
        const dotColor = (t, i) => {
          if (!t.done) {
            return 'bg-[#CBD5E1]';
          }
          if (t.key === 'easy' || i === 0) return 'bg-[#22C55E]';
          if (t.key === 'medium' || i === 1) return 'bg-[#F59E0B]';
          return 'bg-[#EF4444]';
        };

        return (
          <div key={stage.nodeKey || stage.id || index} className="relative flex items-stretch gap-3">
            <div className="relative flex w-[54px] shrink-0 flex-col items-center">
              <DewdropMiniLiquidSvg stage={stage} />
              {index < stages.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`my-1 w-0 flex-1 border-l-2 ${isIncomplete
                    ? 'border-dashed border-[#EF4444]'
                    : isDone || pct >= 100
                      ? 'border-solid border-[#22C55E]'
                      : 'border-dashed border-[#CBD5E1]'
                    }`}
                />
              )}
            </div>

            <button
              type="button"
              ref={isSelected ? anchorRef : undefined}
              data-path-hub=""
              data-node-state={stage?.nodeState || status}
              data-path-current={isCurrent ? '1' : undefined}
              onClick={() => stage?.onClick?.(stage)}
              className={`min-w-0 flex-1 text-left transition ${isLocked
                ? 'flex h-[52px] items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-[#FFFFFF] px-3.5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] cursor-pointer'
                : isIncomplete
                  ? 'flex items-center justify-between gap-2 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-3 shadow-[0_4px_14px_-6px_rgba(239,68,68,0.22)] hover:border-[#F87171] hover:bg-[#FEE2E2]/70 cursor-pointer'
                  : isCurrent
                    ? 'flex items-center justify-between gap-2.5 rounded-2xl border-[1.5px] border-[var(--dew-blue-400)] bg-[var(--dew-surface-sky)] px-3.5 py-3 shadow-[0_8px_22px_-8px_rgba(14,165,233,0.22)] cursor-pointer'
                    : isDone
                      ? 'flex items-center justify-between gap-2 rounded-2xl border border-[var(--dew-border)] bg-[var(--dew-primary-soft)] px-3.5 py-3 cursor-pointer'
                      : isMilestone
                        ? 'flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-[var(--dew-amber-soft)] px-3.5 py-3 cursor-pointer'
                        : 'flex items-center justify-between gap-2 rounded-2xl border border-sky-200/80 bg-[#FFFFFF] px-3.5 py-3 cursor-pointer'
                } ${isSelected ? (isIncomplete ? 'ring-2 ring-red-400/70' : 'ring-2 ring-[#38BDF8]/70') : ''}`}
            >
              {isLocked ? (
                <>
                  <span className="truncate text-[13.5px] font-bold text-[var(--dew-text-2)]">{stage?.label}</span>
                  <ChevronDown size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                </>
              ) : isIncomplete ? (
                <>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-extrabold text-[#991B1B]">{stage?.label}</span>
                    <span className="mt-0.5 block truncate text-[11px] font-semibold text-[#DC2626]/90">
                      {stage?.exercisesTotalCount > 0
                        ? `Đã làm ${stage.exercisesDoneCount || 0}/${stage.exercisesTotalCount} câu · Bấm để làm tiếp`
                        : 'Chưa hoàn thành · Bấm để làm tiếp'}
                    </span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#DC2626] tabular-nums">
                    <AlertCircle size={11} strokeWidth={2.4} aria-hidden="true" />
                    <span>{pct}%</span>
                  </span>
                </>
              ) : isCurrent ? (
                <>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="truncate text-sm font-black text-[var(--dew-text-1)]">
                      {stage?.label}{pct > 0 ? ` (${pct}%)` : ''}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {tiers.map((t, tIdx) => (
                        <span
                          key={t.key || tIdx}
                          className={`h-2.5 w-2.5 rounded-full ${dotColor(t, tIdx)}`}
                        />
                      ))}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      {pct > 0 ? (
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(8, pct)}%`, background: 'var(--dew-primary-grad)' }}
                        />
                      ) : null}
                    </div>
                  </div>
                  <span className="dew-btn-primary inline-flex shrink-0 items-center gap-1 px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap">
                    <span>{pct > 0 ? 'Tiếp tục' : 'Học ngay'}</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </span>
                </>
              ) : isDone ? (
                <>
                  <span className="truncate text-sm font-extrabold text-[var(--dew-text-1)]">{stage?.label}</span>
                  <span className="dew-badge-emerald shrink-0 px-2.5 py-0.5 text-[11px] font-bold">
                    <Check size={11} strokeWidth={2} aria-hidden="true" />
                    <span>100%</span>
                  </span>
                </>
              ) : isMilestone ? (
                <>
                  <span className="truncate text-sm font-extrabold text-[var(--dew-text-1)]">{stage?.label}</span>
                  <span className="dew-btn-amber inline-flex shrink-0 items-center gap-1.5 px-3 py-1 text-[11px] font-extrabold whitespace-nowrap">
                    <span>Vượt chặng</span>
                    <CtaArrowBadge size="xs" tone="amber" />
                  </span>
                </>
              ) : (
                <>
                  <span className="truncate text-sm font-extrabold text-[var(--dew-text-1)]">{stage?.label}</span>
                  <span className="dew-badge-blue inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 text-[11px] font-extrabold">
                    {pct > 0 ? `${pct}%` : (
                      <>
                        <span>Mở</span>
                        <CtaArrowBadge size="xs" tone="sky" />
                      </>
                    )}
                  </span>
                </>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}
