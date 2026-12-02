import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Gift, Loader2, Lock, Share2, Sparkles, X, Zap } from 'lucide-react';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import { gameSounds } from '../../../utils/sound';
import { buildChestShareData } from '../../../../../shared/dailyPractice/shareAchievement.mjs';
import { getDewSkillThemeAttr, isDewSkillAccount } from '../../../utils/dewskillTheme';
import { playDewNotificationSound } from '../../../utils/dewNotificationSounds';
import { DewAnimatedMascot } from '../../dewskill/DewFinishMascotSvg';
import ShareAchievementModal, { ShareTriggerButton } from '../ShareAchievementModal';

export const UNIT_CHEST_REWARD_XP = 50;

function GoldenLightningSvg({ size = 28 }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `dewBolt-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gradId} x1="6" y1="2" x2="26" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M18.6 2.8L6.4 17.4C5.8 18.1 6.3 19.2 7.2 19.2H14.6L12.6 28.6C12.4 29.5 13.5 30.1 14.2 29.4L25.8 14.8C26.4 14.1 25.9 13 25 13H17.6L20.1 3.7C20.3 2.8 19.2 2.1 18.6 2.8Z"
        fill={`url(#${gradId})`}
        stroke="#B45309"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClosedTreasureChest3DSvg({ size = 54 }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const lidId = `dewClosedLid-${uid}`;
  const bodyId = `dewClosedBody-${uid}`;
  const goldId = `dewClosedGold-${uid}`;
  const shadowId = `dewClosedShadow-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 72 68" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-[0_4px_8px_rgba(180,83,9,0.28)]">
      <defs>
        <radialGradient id={shadowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#92400E" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#92400E" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={lidId} x1="12" y1="10" x2="58" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="38%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={bodyId} x1="12" y1="34" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="52%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={goldId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="48%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>
      {/* Bóng mềm dưới đáy rương */}
      <ellipse cx="36" cy="61" rx="25" ry="4.5" fill={`url(#${shadowId})`} />
      {/* Thân rương 3D */}
      <rect x="10" y="33" width="52" height="26" rx="6" fill={`url(#${bodyId})`} stroke="#92400E" strokeWidth="1.6" />
      <path d="M12 43H60" stroke="#92400E" strokeWidth="1.2" opacity="0.35" />
      <path d="M12 51H60" stroke="#92400E" strokeWidth="1.2" opacity="0.35" />
      {/* Nắp rương vòm cong 3D */}
      <path
        d="M9 33C9 20 17 12 36 12C55 12 63 20 63 33C63 35.2 61.2 37 59 37H13C10.8 37 9 35.2 9 33Z"
        fill={`url(#${lidId})`}
        stroke="#92400E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Ánh bóng trên nắp rương */}
      <path d="M18 20C23 16 32 15 44 16" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.58" />
      {/* Hai đai vàng dọc ôm trọn rương */}
      <path d="M18 15.5H24.5V58.5H18V15.5Z" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="1.1" />
      <path d="M47.5 15.5H54V58.5H47.5V15.5Z" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="1.1" />
      {/* Đai vàng ngang giữa nắp và thân */}
      <rect x="9" y="31.5" width="54" height="5.5" rx="2.2" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="1.1" />
      {/* Đinh tán nhỏ */}
      <circle cx="21.2" cy="24" r="1.3" fill="#B45309" />
      <circle cx="50.8" cy="24" r="1.3" fill="#B45309" />
      <circle cx="21.2" cy="52" r="1.3" fill="#B45309" />
      <circle cx="50.8" cy="52" r="1.3" fill="#B45309" />
      {/* Ổ khóa trung tâm */}
      <rect x="30.5" y="29" width="11" height="14" rx="3.5" fill={`url(#${goldId})`} stroke="#92400E" strokeWidth="1.4" />
      <circle cx="36" cy="34.8" r="2" fill="#78350F" />
      <path d="M35.2 35.8L34.7 39.6H37.3L36.8 35.8H35.2Z" fill="#78350F" />
      {/* Tia lấp lánh góc phải trên */}
      <path d="M62 8L63.3 11.2L66.5 12.5L63.3 13.8L62 17L60.7 13.8L57.5 12.5L60.7 11.2L62 8Z" fill="#FACC15" />
    </svg>
  );
}

function OpenTreasureChestSvg({ size = 90 }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const glowId = `dewChestGlow-${uid}`;
  const lidId = `dewChestLid-${uid}`;
  const bodyId = `dewChestBody-${uid}`;
  const goldId = `dewChestGold-${uid}`;
  const coinId = `dewChestCoin-${uid}`;
  return (
    <svg width={size} height={Math.round(size * 0.9)} viewBox="0 0 104 94" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-[0_6px_12px_rgba(180,83,9,0.26)]">
      <defs>
        <radialGradient id={glowId} cx="50%" cy="42%" r="52%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#FBBF24" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={lidId} x1="14" y1="16" x2="72" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="48%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={bodyId} x1="18" y1="50" x2="82" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="52%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={goldId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id={coinId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      {/* Hào quang vàng */}
      <circle cx="54" cy="40" r="38" fill={`url(#${glowId})`} />
      {/* Bóng mềm đáy rương */}
      <ellipse cx="52" cy="86" rx="34" ry="5" fill="#92400E" opacity="0.2" />
      {/* Nắp rương đang mở ngược ra sau */}
      <path
        d="M14 48L10 28C10 20 18 14 34 14L68 18C74 19 78 24 76 31L70 50H14Z"
        fill={`url(#${lidId})`}
        stroke="#92400E"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M18 46L16 30C16 24 22 20 34 20L64 23C68 24 70 27 69 32L65 46H18Z" fill="#78350F" opacity="0.72" />
      <path d="M24 15L27 48" stroke="#FACC15" strokeWidth="4.5" />
      <path d="M56 17L54 48" stroke="#FACC15" strokeWidth="4.5" />
      {/* Núi đồng xu vàng lấp lánh bên trong rương */}
      <circle cx="32" cy="49" r="8" fill={`url(#${coinId})`} stroke="#B45309" strokeWidth="1.3" />
      <circle cx="44" cy="44" r="9" fill={`url(#${coinId})`} stroke="#B45309" strokeWidth="1.3" />
      <circle cx="58" cy="46" r="8.5" fill={`url(#${coinId})`} stroke="#B45309" strokeWidth="1.3" />
      <circle cx="69" cy="50" r="7.5" fill={`url(#${coinId})`} stroke="#B45309" strokeWidth="1.3" />
      <circle cx="50" cy="51" r="9.5" fill={`url(#${coinId})`} stroke="#B45309" strokeWidth="1.3" />
      <circle cx="38" cy="53" r="8" fill={`url(#${coinId})`} stroke="#B45309" strokeWidth="1.3" />
      {/* Đồng xu XP bật lên cao trên không trung */}
      <g>
        <circle cx="72" cy="24" r="11" fill={`url(#${coinId})`} stroke="#B45309" strokeWidth="1.5" />
        <circle cx="72" cy="24" r="8" fill="none" stroke="#FEF9C3" strokeWidth="1.2" />
        <text x="72" y="27.5" textAnchor="middle" fill="#92400E" fontSize="8.5" fontWeight="900" fontFamily="system-ui, sans-serif">
          XP
        </text>
      </g>
      {/* Ngôi sao vàng lấp lánh xung quanh */}
      <path d="M88 12L89.6 16.4L94 18L89.6 19.6L88 24L86.4 19.6L82 18L86.4 16.4L88 12Z" fill="#FACC15" />
      <path d="M54 6L55 8.8L57.8 9.8L55 10.8L54 13.6L53 10.8L50.2 9.8L53 8.8L54 6Z" fill="#FDE047" />
      <circle cx="88" cy="34" r="2.2" fill="#FBBF24" />
      <circle cx="38" cy="10" r="1.8" fill="#FEF08A" />
      {/* Thân rương 3D mặt trước */}
      <rect x="20" y="51" width="62" height="32" rx="7" fill={`url(#${bodyId})`} stroke="#92400E" strokeWidth="1.7" />
      <path d="M22 63H80" stroke="#92400E" strokeWidth="1.2" opacity="0.35" />
      <path d="M22 73H80" stroke="#92400E" strokeWidth="1.2" opacity="0.35" />
      {/* Đai vàng trên thân rương */}
      <rect x="20" y="51" width="62" height="6" rx="2.5" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="1.2" />
      <rect x="30" y="51" width="6.5" height="32" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="1.1" />
      <rect x="65.5" y="51" width="6.5" height="32" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="1.1" />
      {/* Ổ khóa giữa */}
      <rect x="45.5" y="50" width="11" height="14" rx="3.5" fill={`url(#${goldId})`} stroke="#92400E" strokeWidth="1.4" />
      <circle cx="51" cy="56" r="2" fill="#78350F" />
      <path d="M50.2 57L49.7 60.8H52.3L51.8 57H50.2Z" fill="#78350F" />
    </svg>
  );
}

export function unitStepProgress(unit) {
  const steps = Array.isArray(unit?.steps) ? unit.steps : [];
  const totalSteps = steps.length;
  const doneSteps = steps.filter((step) => step.state === 'completed').length;
  return { doneSteps, totalSteps };
}

const CONFETTI_COLORS = ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6', '#F97316', '#FACC15'];

function ChestRewardConfetti({ count = 28, spread = 200 }) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.15;
    const distance = spread * (0.45 + ((i * 7) % 10) / 16);
    return {
      dx: `${Math.round(Math.cos(angle) * distance)}px`,
      dy: `${Math.round(Math.sin(angle) * distance - 35)}px`,
      rot: `${(i * 67) % 720 - 360}deg`,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: `${(i * 30) % 240}ms`,
    };
  }), [count, spread]);

  return pieces.map((piece, index) => (
    <span
      key={index}
      className="cms-goal-confetti"
      style={{
        background: piece.color,
        '--dx': piece.dx,
        '--dy': piece.dy,
        '--rot': piece.rot,
        animationDelay: piece.delay,
      }}
      aria-hidden="true"
    />
  ));
}

function useAnimatedCount(target, duration = 850, active = false) {
  const [count, setCount] = useState(1);

  useEffect(() => {
    if (!active || target <= 0) {
      setCount(1);
      return undefined;
    }
    let startTimestamp = null;
    let frameId;

    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic: fast initial rise, smooth settle into target
      const ease = 1 - (1 - progress) ** 3;
      const current = Math.max(1, Math.round(1 + (target - 1) * ease));
      setCount(current);

      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration, active]);

  return count;
}

/** Rương phần thưởng cuối chặng - đồng bộ mobile, bấm để +XP qua API. */
export function UnitStageChest({
  unit,
  rewardXp = unit?.chestRewardXp ?? UNIT_CHEST_REWARD_XP,
  className = '',
  variant = 'bar',
  onClaimed,
}) {
  const { doneSteps, totalSteps } = unitStepProgress(unit);
  const complete = unit?.state === 'completed' || (totalSteps > 0 && doneSteps >= totalSteps);
  const claimed = Boolean(unit?.chestClaimed);
  const claimable = complete && !claimed && Boolean(unit?.id);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [showCelebration, setShowCelebration] = useState(false);
  const [claimedXp, setClaimedXp] = useState(rewardXp);
  const [lastResult, setLastResult] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);

  const liveCounter = useAnimatedCount(claimedXp, 850, showCelebration);

  const handleClaim = async () => {
    if (!claimable || claiming) return;
    setClaimError('');
    setClaiming(true);
    gameSounds.tap();
    try {
      const result = await dailyPracticeApi.student.claimUnitChest(unit.id);
      const earned = Number(result?.xp) || rewardXp || 50;
      setClaimedXp(earned);
      setLastResult(result);
      setShowCelebration(true);
      if (earned > 0) {
        if (isDewSkillAccount()) {
          playDewNotificationSound();
        } else {
          gameSounds.win();
        }
      }
    } catch (err) {
      setClaimError(err?.message || 'Không mở được rương');
    } finally {
      setClaiming(false);
    }
  };

  const handleCloseCelebration = () => {
    setShowCelebration(false);
    onClaimed?.(lastResult);
  };

  const toneDone = complete && !claimed;
  const toneClaimed = claimed;

  const body = (
    <>
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border-b-[3px] ${
          toneClaimed
            ? 'border-b-emerald-700 bg-gradient-to-b from-emerald-400 to-emerald-500 text-white'
            : toneDone
              ? 'border-b-amber-600 bg-gradient-to-b from-amber-400 to-amber-500 text-white'
              : 'border-b-slate-300 bg-slate-200 text-slate-400'
        }`}
      >
        {toneClaimed ? <Check size={20} strokeWidth={2} aria-hidden="true" /> : <Gift size={20} strokeWidth={2} aria-hidden="true" />}
      </span>
      <section className="min-w-0 flex-1 text-left">
        <p className={`text-sm font-extrabold ${toneClaimed ? 'text-emerald-900' : toneDone ? 'text-amber-900' : 'text-slate-600'}`}>
          {toneClaimed
            ? `Đã mở rương · +${rewardXp} XP`
            : toneDone
              ? `Mở rương chặng · +${rewardXp} XP`
              : `Rương phần thưởng chặng (${doneSteps}/${totalSteps})`}
        </p>
        <p className="mt-0.5 text-xs text-slate-400">
          {toneClaimed
            ? 'Phần thưởng đã cộng vào XP Học tập của bạn'
            : toneDone
              ? 'Chúc mừng bạn đã chinh phục toàn bộ chặng!'
              : 'Hoàn thành các bài tập để nhận quà'}
        </p>
        {claimError ? <p className="mt-1 text-xs font-semibold text-red-600">{claimError}</p> : null}
      </section>
      {toneClaimed ? (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100">
          <Sparkles size={14} className="text-emerald-600" aria-hidden="true" />
        </span>
      ) : toneDone ? (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100">
          {claiming ? (
            <Loader2 size={14} className="animate-spin text-amber-600" aria-hidden="true" />
          ) : (
            <Sparkles size={14} className="text-amber-600" aria-hidden="true" />
          )}
        </span>
      ) : (
        <Lock size={16} className="shrink-0 text-slate-300" aria-hidden="true" />
      )}
    </>
  );

  const ariaLabel = toneClaimed
    ? `Đã mở rương chặng, +${rewardXp} XP`
    : toneDone
      ? `Mở rương chặng, nhận ${rewardXp} XP`
      : `Rương phần thưởng chặng ${doneSteps}/${totalSteps}`;

  const boxClass = `duo-unit-chest flex w-full max-w-[380px] items-center gap-3 rounded-[20px] border-[1.5px] px-4 py-3 ${
    toneClaimed
      ? 'border-emerald-200 bg-emerald-50'
      : toneDone
        ? 'duo-unit-chest--done border-amber-200 bg-amber-50'
        : 'border-slate-200 bg-slate-50'
  } ${className}`;

  const chipTone = toneClaimed
    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
    : toneDone
      ? 'border-amber-300 bg-amber-50 text-amber-900'
      : 'border-slate-200 bg-white/95 text-slate-600';

  const chipBody = (
    <>
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-[14px] border-b-[3px] shadow-sm ${
          toneClaimed
            ? 'border-b-emerald-700 bg-gradient-to-b from-emerald-400 to-emerald-500 text-white'
            : toneDone
              ? 'border-b-amber-600 bg-gradient-to-b from-amber-400 to-amber-500 text-white'
              : 'border-b-slate-300 bg-slate-200 text-slate-500'
        }`}
      >
        {toneClaimed ? (
          <Check size={18} strokeWidth={2} aria-hidden="true" />
        ) : toneDone && claiming ? (
          <Loader2 size={18} className="animate-spin text-white" aria-hidden="true" />
        ) : (
          <Gift size={18} strokeWidth={2} aria-hidden="true" />
        )}
      </span>
      <span className={`mt-1 rounded-lg px-1.5 py-0.5 text-[9px] font-black tabular-nums ${chipTone}`}>
        {toneClaimed ? `+${rewardXp}` : `${doneSteps}/${totalSteps}`}
      </span>
      {claimError ? <span className="sr-only">{claimError}</span> : null}
    </>
  );

  const chipClass = `duo-unit-chest-chip flex flex-col items-center gap-0.5 ${
    toneDone && !toneClaimed ? 'duo-unit-chest-chip--ready' : ''
  } ${className}`;

  const isDewSkill = isDewSkillAccount();
  const stageTitle = String(unit?.title || '').trim() || (unit?.index ? `Chặng ${unit.index}` : 'chặng học này');
  const progressRatioText = totalSteps > 0 ? `${doneSteps}/${totalSteps}` : '100%';

  // ── Thiết kế riêng cho tài khoản DewSkill ([data-theme="dewskill"]) — KHÔNG ảnh hưởng Tài khoản Trung tâm ──
  if (isDewSkill) {
    return (
      <>
        {claimable ? (
          <div data-theme="dewskill" className={`w-full max-w-[460px] ${className}`}>
            <button
              type="button"
              disabled={claiming}
              onClick={handleClaim}
              aria-label={ariaLabel}
              className="relative mt-4 flex w-full items-center gap-3 rounded-2xl border-2 border-amber-400/90 bg-gradient-to-r from-amber-50 via-[#FFFBEB] to-amber-100/70 p-3.5 text-left shadow-[0_6px_20px_rgba(245,158,11,0.22)] transition hover:scale-[1.01] active:scale-[0.99] cursor-pointer disabled:opacity-80"
            >
              {/* Nhãn chỉ dẫn nổi phía trên góc trái kèm đuôi mũi tên chỉ vào rương */}
              <span className="absolute -top-3.5 left-3.5 rounded-lg bg-green-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs animate-bounce">
                Chạm để mở rương!
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 left-5 h-2 w-2 rotate-45 bg-green-600"
                />
              </span>

              {/* Bên trái: Rương kho báu 3D nổi bật giống mẫu */}
              <span className="relative flex h-13 w-13 shrink-0 items-center justify-center">
                <ClosedTreasureChest3DSvg size={52} />
                {claiming ? (
                  <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-amber-950/30">
                    <Loader2 size={20} className="animate-spin text-white" aria-hidden="true" />
                  </span>
                ) : null}
              </span>

              {/* Ở giữa: Tiến độ + Thưởng XP */}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-amber-900">
                  {`Hoàn thành ${progressRatioText} · Rương thưởng`}
                </span>
                <span className="mt-0.5 block text-base font-extrabold tabular-nums text-amber-700">
                  {`+${rewardXp} XP`}
                </span>
              </span>

              {/* Bên phải: Pill nút Bấm nhận quà */}
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-b from-amber-500 to-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs">
                <span>{claiming ? 'Đang mở...' : 'Bấm nhận quà'}</span>
                {!claiming ? <CtaArrowBadge size="sm" tone="amber" /> : null}
              </span>
            </button>
            {claimError ? (
              <p className="mt-1.5 text-center text-xs font-semibold text-red-600">{claimError}</p>
            ) : null}
          </div>
        ) : claimed ? (
          <div data-theme="dewskill" className={`mt-2 inline-flex items-center justify-center ${className}`}>
            <span
              aria-label={ariaLabel}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/95 px-3.5 py-1.5 text-xs font-bold text-emerald-700 shadow-xs"
            >
              <Check size={14} strokeWidth={2.6} className="shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{`Đã nhận +${rewardXp} XP (${progressRatioText})`}</span>
            </span>
          </div>
        ) : (
          <div data-theme="dewskill" className={`mt-2 inline-flex items-center justify-center ${className}`}>
            <span
              aria-label={ariaLabel}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-slate-500"
            >
              <Lock size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
              <span>{`Rương thưởng (${progressRatioText}) · +${rewardXp} XP`}</span>
            </span>
          </div>
        )}

        {/* Modal Mở rương thành công (1 khung duy nhất, 100% tiếng Việt, kèm DewAnimatedMascot) */}
        {showCelebration && typeof document !== 'undefined' && createPortal(
          <div
            data-theme="dewskill"
            role="dialog"
            aria-modal="true"
            aria-label={`Mở rương thành công, nhận ${claimedXp} XP`}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm transition-opacity duration-300"
          >
            <button
              type="button"
              className="absolute inset-0 cursor-default"
              onClick={handleCloseCelebration}
              aria-label="Đóng popup"
              tabIndex={-1}
            />

            <ChestRewardConfetti count={32} spread={220} />

            <div className="relative z-10 w-full max-w-[400px] rounded-[28px] border border-amber-200/80 bg-white/95 p-6 text-center shadow-2xl backdrop-blur-xl animate-in zoom-in-95 duration-200">
              {/* Nút đóng × tròn góc trên phải */}
              <button
                type="button"
                onClick={handleCloseCelebration}
                className="absolute right-4 top-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
                aria-label="Đóng"
              >
                <X size={16} strokeWidth={2.2} />
              </button>

              {/* Pill HOÀN THÀNH CHẶNG (không icon sao ✨) */}
              <div className="mt-1 flex justify-center">
                <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold tracking-wide text-amber-800">
                  HOÀN THÀNH CHẶNG
                </span>
              </div>

              {/* Minh họa trung tâm: Rương báu mở đầy xu XP lấp lánh + Mascot Hạt Nước ăn mừng */}
              <div className="mt-3 flex items-end justify-center">
                <OpenTreasureChestSvg size={92} />
                <DewAnimatedMascot mood="passed" size={76} className="-ml-4" />
              </div>

              {/* Tiêu đề & mô tả */}
              <h3 className="mt-3 text-xl font-extrabold text-slate-900">
                Mở rương thành công!
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {`Bạn đã chinh phục trọn vẹn ${stageTitle}!`}
              </p>

              {/* Hộp thưởng XP */}
              <div className="mt-4 inline-flex items-center justify-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 px-6 py-3">
                <GoldenLightningSvg size={28} />
                <span className="text-3xl font-extrabold tabular-nums text-amber-600">
                  {`+${liveCounter} XP`}
                </span>
              </div>

              <p className="mt-2 text-xs font-semibold text-green-700">
                {`${claimedXp} XP đã được cộng vào ví của bạn`}
              </p>

              {/* Hàng nút đáy: Chia sẻ (trái) + Tuyệt vời, tiếp tục (phải, không rớt dòng) */}
              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    gameSounds.tap();
                    setShareOpen(true);
                  }}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99]"
                >
                  <Share2 size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>Chia sẻ</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseCelebration}
                  className="dew-btn-droplet-primary inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-bold text-white transition active:scale-[0.99]"
                >
                  <span>Tuyệt vời, tiếp tục</span>
                  <CtaArrowBadge size="md" />
                </button>
              </div>

              <ShareAchievementModal
                open={shareOpen}
                onClose={() => setShareOpen(false)}
                data={buildChestShareData({ unitTitle: unit?.title || '', rewardXp: claimedXp })}
              />
            </div>
          </div>,
          document.body,
        )}
      </>
    );
  }

  // ── Giữ nguyên giao diện Tài khoản Trung tâm (KHÔNG ảnh hưởng Trung tâm) ──
  return (
    <>
      {variant === 'chip' ? (
        claimable ? (
          <button
            type="button"
            disabled={claiming}
            onClick={handleClaim}
            className={`${chipClass} duo-pressable cursor-pointer`}
            aria-label={ariaLabel}
            title={ariaLabel}
          >
            {chipBody}
          </button>
        ) : (
          <div className={chipClass} aria-label={ariaLabel} title={ariaLabel}>
            {chipBody}
          </div>
        )
      ) : claimable ? (
        <button
          type="button"
          disabled={claiming}
          onClick={handleClaim}
          className={`${boxClass} duo-pressable cursor-pointer transition hover:brightness-[1.02] disabled:opacity-80`}
          aria-label={ariaLabel}
        >
          {body}
        </button>
      ) : (
        <div className={boxClass}>{body}</div>
      )}

      {/* Modal chúc mừng mở rương chặng nhận XP qua portal lên document.body để không bị stacking context chặng khác che */}
      {showCelebration && typeof document !== 'undefined' && createPortal(
        <div
          data-theme={getDewSkillThemeAttr()}
          role="dialog"
          aria-modal="true"
          aria-label={`Chúc mừng nhận ${claimedXp} XP rương chặng`}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-white/90 backdrop-blur-md transition-opacity duration-300"
        >
          {/* Backdrop click to dismiss */}
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            onClick={handleCloseCelebration}
            aria-label="Đóng popup"
            tabIndex={-1}
          />

          {/* Hạt pháo hoa confetti bung ra rực rỡ */}
          <ChestRewardConfetti count={32} spread={220} />

          <div className="relative z-10 w-full max-w-sm rounded-[20px] border border-amber-200 bg-white p-7 text-center shadow-xl transition-transform duration-300 animate-in zoom-in-75">
            {/* Nút X đóng */}
            <button
              type="button"
              onClick={handleCloseCelebration}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
              aria-label="Đóng"
            >
              <X size={18} strokeWidth={2} />
            </button>

            {/* Tag danh hiệu */}
            <div className="mx-auto mt-4 mb-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200 bg-amber-100/80 px-3.5 py-1 text-[11px] font-bold tracking-wide text-amber-900">
              <Sparkles size={12} strokeWidth={2} className="shrink-0 text-amber-600" />
              <span>PHẦN THƯỞNG HOÀN THÀNH CHẶNG</span>
            </div>

            {/* Rương bay ra với hiệu ứng nhún nhảy và quầng sáng vàng */}
            <div className="relative mx-auto mb-4 flex h-24 w-24 items-center justify-center">
              <div className="absolute h-20 w-20 rounded-full bg-amber-200/35 blur-md" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-amber-200 bg-amber-500 text-white shadow-md">
                <Gift size={40} strokeWidth={2} />
                <Sparkles size={18} strokeWidth={2} className="absolute -right-2 -top-2 text-amber-200" />
              </div>
            </div>

            {/* Tiêu đề & nội dung */}
            <h3 className="text-xl font-bold text-slate-900">Mở Rương Thành Công!</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Chúc mừng bạn đã chinh phục toàn bộ chặng học và nhận trọn vẹn phần thưởng!
            </p>

            {/* Khung số XP nhảy số từ 1 đến XP nhận được siêu nhanh & chuyên nghiệp */}
            <div className="mx-auto my-4 flex items-center justify-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-6 py-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-200 text-amber-700">
                <Zap size={20} strokeWidth={2} className="fill-amber-500 text-amber-600" />
              </span>
              <span className="text-3xl font-bold tabular-nums tracking-tight text-amber-600">
                +{liveCounter} XP
              </span>
            </div>

            <p className="text-[11.5px] font-bold tabular-nums text-emerald-600">
              {liveCounter >= claimedXp ? `${claimedXp} XP đã được cộng vào tài khoản của bạn!` : 'Đang đồng bộ phần thưởng...'}
            </p>

            {/* Nút hành động 3D nổi bật + SHARE */}
            <div className="mt-5 grid grid-cols-[auto_1fr] items-stretch gap-2">
              <ShareTriggerButton
                onClick={() => {
                  gameSounds.tap();
                  setShareOpen(true);
                }}
                label="SHARE"
                className="!rounded-2xl !px-4"
              />
              <button
                type="button"
                onClick={handleCloseCelebration}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-b-2 border-emerald-700 bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:brightness-105 active:translate-y-px cursor-pointer"
              >
                <Check size={18} strokeWidth={2} />
                <span>Tuyệt vời · Nhận ngay</span>
              </button>
            </div>
            <ShareAchievementModal
              open={shareOpen}
              onClose={() => setShareOpen(false)}
              data={buildChestShareData({ unitTitle: unit?.title || '', rewardXp: claimedXp })}
            />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
