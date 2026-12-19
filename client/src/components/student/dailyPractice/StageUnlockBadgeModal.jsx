import { useEffect, useId, useState } from 'react';
import { Flame, Sparkles, X, Zap } from 'lucide-react';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import { buildPracticeShareData } from '../../../../../shared/dailyPractice/shareAchievement.mjs';
import { vnTodayKey } from '../../../utils/dailyPractice';
import { dewSound } from '../../../utils/dewSound';
import { markStreakCelebrationShownToday } from '../../../utils/dewCelebrationQueue';
import ShareAchievementModal from '../ShareAchievementModal';
import DewSkillMascotAvatar from './DewSkillMascotAvatar';

function GoldenShieldTrophySvg({ className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rimGradId = `dew-shield-rim-${uid}`;
  const bodyGradId = `dew-shield-body-${uid}`;
  const cupGradId = `dew-shield-cup-${uid}`;

  return (
    <svg
      width="112"
      height="118"
      viewBox="0 0 112 118"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={rimGradId} x1="20" y1="8" x2="92" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={bodyGradId} x1="24" y1="16" x2="88" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="45%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id={cupGradId} x1="40" y1="32" x2="72" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>

      {/* Ngôi sao lấp lánh quanh huy hiệu */}
      <path d="M16 26L18.5 31.5L24 34L18.5 36.5L16 42L13.5 36.5L8 34L13.5 31.5L16 26Z" fill="#C4B5FD" />
      <path d="M95 22L97.5 27.5L103 30L97.5 32.5L95 38L92.5 32.5L87 30L92.5 27.5L95 22Z" fill="#FDE047" />
      <circle cx="96" cy="76" r="3" fill="#FBBF24" />
      <circle cx="17" cy="72" r="2.5" fill="#34D399" />

      {/* Viền khiên 3D ánh kim */}
      <path
        d="M56 10L92 23V54C92 78.5 76.2 98.5 56 108C35.8 98.5 20 78.5 20 54V23L56 10Z"
        fill={`url(#${rimGradId})`}
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Mặt trong khiên */}
      <path
        d="M56 17L85 27.5V54C85 74.8 72 91.8 56 100.2C40 91.8 27 74.8 27 54V27.5L56 17Z"
        fill={`url(#${bodyGradId})`}
      />
      {/* Cúp vàng nổi giữa khiên */}
      <path
        d="M42 36H70V49C70 57.8 63.7 64.5 56 64.5C48.3 64.5 42 57.8 42 49V36Z"
        fill={`url(#${cupGradId})`}
        stroke="#FEF9C3"
        strokeWidth="1.5"
      />
      <path d="M42 40H35.5C35.5 48 38.5 53 42.5 54" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M70 40H76.5C76.5 48 73.5 53 69.5 54" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="52.5" y="64" width="7" height="10" rx="2" fill="#B45309" />
      <rect x="45" y="73" width="22" height="6.5" rx="3" fill={`url(#${rimGradId})`} stroke="#FFFBEB" strokeWidth="1" />
      {/* Điểm sáng phản chiếu thủy tinh */}
      <ellipse cx="43" cy="29" rx="7" ry="3" transform="rotate(-18 43 29)" fill="#FFFFFF" fillOpacity="0.6" />
    </svg>
  );
}

/**
 * Popup "Mở khóa Chặng & Huy hiệu!" khi vượt Giọt 5 thành công (DewSkill).
 */
export default function StageUnlockBadgeModal({
  currentStageTitle = 'Chặng 1',
  nextStageTitle = 'Chặng 2',
  badgeTitle = 'Chiến binh GiaSuTinHoc24h',
  xpReward = 0,
  topicCompleted = false,
  topicName = '',
  showInlineStreak = false,
  streakDays = 1,
  todayKey = '',
  summary = null,
  onEnterNextStage,
  onClose,
}) {
  const [shareOpen, setShareOpen] = useState(false);
  const resolvedToday = todayKey || vnTodayKey();

  useEffect(() => {
    if (showInlineStreak) {
      markStreakCelebrationShownToday(resolvedToday);
    }
    dewSound.complete();
  }, [showInlineStreak, resolvedToday]);

  useEffect(() => {
    if (shareOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        (onClose || onEnterNextStage)?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shareOpen, onClose, onEnterNextStage]);

  const headerTitle = topicCompleted && !nextStageTitle
    ? 'Hoàn thành Khóa học & Huy hiệu!'
    : `Mở khóa ${nextStageTitle} & Huy hiệu!`;

  const unlockPillText = xpReward > 0
    ? `+${xpReward} XP · Mở khóa ${nextStageTitle}`
    : `Mở khóa ${nextStageTitle}`;

  return (
    <>
      <div
        data-stage-unlock-modal="true"
        className="dew-modal dew-modal-in dew-student-theme relative mx-auto w-full max-w-md overflow-hidden rounded-[32px] border border-white bg-white/95 p-6 text-center shadow-2xl backdrop-blur-2xl"
      >
        {/* Thanh nhấn 4px trên cùng */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-gradient-to-r from-[#10B981] to-[#F59E0B]"
          aria-hidden="true"
        />

        {onClose ? (
          <button
            type="button"
            onClick={() => {
              dewSound.tap();
              onClose();
            }}
            aria-label="Đóng"
            className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white bg-white/85 text-slate-500 shadow-xs transition hover:bg-white hover:text-slate-800 cursor-pointer"
          >
            <X size={15} />
          </button>
        ) : null}

        <h2 className="mt-1 px-4 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
          {headerTitle}
        </h2>

        {/* Huy hiệu Khiên Cúp Vàng 3D + Mascot DewSkill ăn mừng */}
        <div className="my-4 flex items-center justify-center gap-2">
          <div className="drop-shadow-lg animate-[dew-pop_450ms_ease-out]">
            <GoldenShieldTrophySvg />
          </div>
          <div className="relative -ml-2">
            <Sparkles size={15} className="absolute -left-1 top-1 fill-amber-300 text-amber-500" aria-hidden="true" />
            <DewSkillMascotAvatar size={88} blendOnLight />
          </div>
        </div>

        <p className="text-sm font-bold text-slate-700">
          {badgeTitle}
        </p>
        <h3 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
          Vượt {currentStageTitle} thành công!
        </h3>

        <div className="mt-3 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#059669] via-[#10B981] to-[#D97706] px-4 py-1.5 text-xs font-extrabold text-white shadow-md">
            <Zap size={13} className="fill-amber-200 text-amber-100" aria-hidden="true" />
            <span>{unlockPillText}</span>
          </span>
        </div>

        {showInlineStreak ? (
          <div className="mt-2.5 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50/90 px-3.5 py-1 text-xs font-bold text-orange-700">
              <Flame size={13} className="fill-orange-400 text-orange-500" aria-hidden="true" />
              <span>Giữ vững chuỗi {Math.max(1, Number(streakDays) || 1)} ngày liên tiếp hôm nay!</span>
            </span>
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              dewSound.tap();
              onEnterNextStage?.();
            }}
            className="dew-btn-primary inline-flex items-center justify-center gap-2 py-3 text-sm font-extrabold cursor-pointer"
          >
            <span>Vào Chặng mới</span>
            <CtaArrowBadge size="md" />
          </button>
          <button
            type="button"
            onClick={() => {
              dewSound.tap();
              setShareOpen(true);
            }}
            className="dew-btn-white py-3 text-sm font-bold text-slate-700 cursor-pointer"
          >
            Chia sẻ thành tích
          </button>
        </div>
      </div>

      <ShareAchievementModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        data={buildPracticeShareData(summary || {}, { topicName })}
      />
    </>
  );
}
