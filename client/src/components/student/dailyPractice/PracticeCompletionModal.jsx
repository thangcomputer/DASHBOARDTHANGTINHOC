import { useEffect, useState } from 'react';
import { Award, Eye, Play, RotateCcw, Share2, Timer, X, Zap } from 'lucide-react';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import { resolvePracticeFinishState } from '../../../../../shared/dailyPractice/finishResultState.mjs';
import { buildPracticeShareData } from '../../../../../shared/dailyPractice/shareAchievement.mjs';
import { practiceFinishXpDisplay } from '../../../utils/dailyPractice';
import { GameSoundManager } from '../../../utils/sound';
import { dewClass, isDewSkillAccount } from '../../../utils/dewskillTheme';
import { triggerDewHaptic } from '../../../utils/dewHaptics';
import DewFinishMascotSvg from '../../dewskill/DewFinishMascotSvg';
import ShareAchievementModal from '../ShareAchievementModal';
import { DewSplashParticles } from './DewFeedbackFx';
import Mascot from './Mascot';
import { DEWSKILL_ANIMATION, useAnimatedNumber, useReducedMotion } from './animationConstants';

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function CrystalStar3D({ filled = true, large = false, delay = '0ms', extraDelayClass = '' }) {
  const size = large ? 48 : 38;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={filled ? `dew-star-bounce dp-star-in ${extraDelayClass} drop-shadow-[0_6px_12px_rgba(245,158,11,0.38)]` : 'opacity-85 drop-shadow-[0_4px_10px_rgba(148,163,184,0.24)]'}
      style={{ animationDelay: delay }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={filled ? 'dewStarGold' : 'dewStarIce'} x1="10" y1="4" x2="38" y2="44" gradientUnits="userSpaceOnUse">
          {filled ? (
            <>
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#D97706" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </>
          )}
        </linearGradient>
      </defs>
      <path
        d="M24 4.5L29.6 16.2L42.5 18L33.1 27L35.4 39.8L24 33.7L12.6 39.8L14.9 27L5.5 18L18.4 16.2L24 4.5Z"
        fill={`url(#${filled ? 'dewStarGold' : 'dewStarIce'})`}
        stroke={filled ? '#FDE047' : '#FFFFFF'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <ellipse cx="20" cy="16" rx="4" ry="2" transform="rotate(-25 20 16)" fill="#FFFFFF" fillOpacity={filled ? 0.65 : 0.8} />
    </svg>
  );
}

/**
 * Popup Tổng kết luyện tập:
 * - Tài khoản DewSkill ([data-theme="dewskill"]): Mascot Hạt Nước thuần SVG + CSS Keyframes 60fps
 *   (KHÔNG GIF): mắt buồn rớt 6 giọt nước mắt như mưa khi chưa vượt qua; nhún vui + nháy mắt khi vượt qua.
 * - Tài khoản Trung tâm: giữ nguyên giao diện & <Mascot /> riêng, không bị ảnh hưởng.
 */
export default function PracticeCompletionModal({
  summary,
  eventKey: _eventKey = '',
  suppressSound = false,
  onContinue,
  onReviewResults,
  onReplay,
  onDismiss,
  onClose,
}) {
  const reducedMotion = useReducedMotion();
  const [shareOpen, setShareOpen] = useState(false);

  const finishState = resolvePracticeFinishState(summary || {});
  const {
    totalCount,
    correctCount,
    passThreshold,
    passed,
    isPerfect,
    stars,
    isReview,
    webMascotMood,
    soundKey,
    headline,
  } = finishState;
  const xpDisplay = practiceFinishXpDisplay(summary || {});
  const animatedXp = useAnimatedNumber(xpDisplay.amount, DEWSKILL_ANIMATION.XP_FLOAT_MS, true);
  const durationFormatted = formatDuration(summary?.durationSeconds);
  const earnedXpText = xpDisplay.prefix ? `${xpDisplay.prefix}${animatedXp}` : `${animatedXp}`;
  const closeHandler = onDismiss || onClose;
  const minCorrectNeeded = Math.max(1, Math.min(totalCount, Math.ceil((totalCount * passThreshold) / 100)));

  const isNoXpReview = isReview && !(xpDisplay.amount > 0);
  const statusCaption = !passed
    ? (isNoXpReview
      ? `Cần tối thiểu ${minCorrectNeeded}/${totalCount} câu · Không tính XP`
      : `Cần tối thiểu ${minCorrectNeeded}/${totalCount} câu`)
    : (isNoXpReview
      ? 'Đạt yêu cầu · Không tính XP'
      : (xpDisplay.amount > 0 ? `+${xpDisplay.amount} XP` : (xpDisplay.caption || 'Đạt yêu cầu')));

  const isDewSkill = isDewSkillAccount();

  useEffect(() => {
    if (suppressSound) return;
    if (isDewSkill) {
      triggerDewHaptic(passed ? 'complete' : 'wrong');
    }
    GameSoundManager.play(soundKey);
  }, [suppressSound, isDewSkill, passed, soundKey]);

  // ── Thiết kế riêng cho tài khoản DewSkill ([data-theme="dewskill"], thuần SVG + CSS 60fps) ──
  if (isDewSkill) {
    const dewHeadline = !passed
      ? 'Cố lên nhé, chưa đạt rồi!'
      : isPerfect
        ? 'Xuất sắc tuyệt đối!'
        : 'Xuất sắc! Vượt qua rồi!';

    return (
      <div data-theme="dewskill" className="dew-modal-in relative mx-auto w-full max-w-[390px]">
        <div
          data-achievement-popup="true"
          className="dew-modal dew-student-theme relative w-full overflow-hidden rounded-[28px] border border-white/95 bg-white/96 text-center shadow-2xl backdrop-blur-2xl"
        >
          {closeHandler ? (
            <button
              type="button"
              onClick={() => {
                GameSoundManager.click();
                closeHandler();
              }}
              aria-label="Đóng"
              className="absolute right-3.5 top-3.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white/90 bg-white/90 text-slate-500 shadow-xs transition hover:bg-white hover:text-slate-800 cursor-pointer"
            >
              <X size={15} />
            </button>
          ) : null}

          {/* Vòm gradient (xanh da trời dịu khi chưa vượt qua, xanh mint tươi khi vượt qua) + 3 sao + Mascot SVG 60fps */}
          <div
            className={`relative overflow-hidden bg-gradient-to-b px-6 pb-2 pt-6 ${
              passed
                ? 'from-[#DCFCE7]/90 via-[#ECFCCB]/75 to-white'
                : 'from-[#DBEAFE]/85 via-[#EFF6FF]/85 to-white'
            }`}
          >
            <div
              className="pointer-events-none absolute -bottom-10 left-1/2 h-24 w-[135%] -translate-x-1/2 rounded-[100%] bg-white"
              aria-hidden="true"
            />

            <DewSplashParticles active={passed && !reducedMotion} variant="crown" className="left-1/2 top-10" />

            <div className="relative z-[1] flex items-end justify-center gap-2">
              <div className="translate-y-1.5 -rotate-12">
                <CrystalStar3D filled={stars >= 1} delay={reducedMotion ? '0ms' : '100ms'} extraDelayClass="delay-100" />
              </div>
              <div className="-translate-y-1">
                <CrystalStar3D filled={stars >= 2} large delay={reducedMotion ? '0ms' : '250ms'} extraDelayClass="delay-250" />
              </div>
              <div className="translate-y-1.5 rotate-12">
                <CrystalStar3D filled={stars >= 3} delay={reducedMotion ? '0ms' : '400ms'} extraDelayClass="delay-400" />
              </div>
            </div>

            <div className="relative z-[1] -mt-1 flex justify-center">
              <DewFinishMascotSvg passed={passed} size={124} className="mx-auto" />
            </div>
          </div>

          {/* Tiêu đề & Pill trạng thái */}
          <div className="px-6 pt-1">
            <h2 className="text-[22px] font-extrabold tracking-tight text-slate-900">
              {dewHeadline}
            </h2>
            <div className="mt-2 flex justify-center">
              <span
                className={`inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-extrabold ${
                  passed
                    ? 'border-green-200/90 bg-green-100/85 text-green-700'
                    : 'border-rose-200/90 bg-rose-100/80 text-rose-700'
                }`}
              >
                {statusCaption}
              </span>
            </div>
          </div>

          {/* 3 thẻ thông số */}
          <div className="mt-4 grid grid-cols-3 gap-2.5 px-6">
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs">
              <div className="flex items-center justify-center gap-1 bg-gradient-to-r from-[#22C55E] to-[#16A34A] py-1.5 text-[11px] font-bold text-white">
                <Timer size={12} strokeWidth={2.4} aria-hidden="true" />
                <span>Thời gian</span>
              </div>
              <p className="py-2.5 text-base font-black tabular-nums text-slate-900">
                {durationFormatted}
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs">
              <div className="flex items-center justify-center gap-1 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] py-1.5 text-[11px] font-bold text-white">
                <Award size={12} strokeWidth={2.4} aria-hidden="true" />
                <span>Số câu đúng</span>
              </div>
              <p className="py-2.5 text-sm font-black tabular-nums text-blue-700 sm:text-[15px]">
                {correctCount} / {totalCount} câu
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs">
              <div
                className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-bold text-white ${
                  passed && xpDisplay.amount > 0
                    ? 'bg-gradient-to-r from-[#22C55E] to-[#16A34A]'
                    : 'bg-gradient-to-r from-[#F59E0B] to-[#D97706]'
                }`}
              >
                <Zap size={12} strokeWidth={2.4} aria-hidden="true" />
                <span>Nhận về</span>
              </div>
              <p
                className={`py-2.5 text-base font-black tabular-nums ${
                  passed && xpDisplay.amount > 0 ? 'text-green-700' : 'text-amber-600'
                }`}
              >
                {earnedXpText} XP
              </p>
            </div>
          </div>

          {/* Nút hành động đúng thứ tự ưu tiên theo trạng thái Đạt / Chưa đạt */}
          <div className="mt-5 px-6 pb-6">
            {!passed && onReplay ? (
              <button
                type="button"
                onClick={() => {
                  GameSoundManager.click();
                  onReplay();
                }}
                className="dew-btn-droplet-primary inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold text-white transition active:scale-[0.99]"
              >
                <span>Làm lại ngay</span>
                <CtaArrowBadge size="md" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  GameSoundManager.click();
                  onContinue?.();
                }}
                className="dew-btn-droplet-primary inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold text-white transition active:scale-[0.99]"
              >
                <span>Tiếp tục học</span>
                <CtaArrowBadge size="md" />
              </button>
            )}

            <div className="mt-3.5 flex items-center justify-center gap-8 text-sm font-semibold text-slate-500">
              {onReviewResults ? (
                <button
                  type="button"
                  onClick={() => {
                    GameSoundManager.click();
                    onReviewResults();
                  }}
                  className="cursor-pointer transition hover:text-slate-800"
                >
                  Xem lại kết quả
                </button>
              ) : null}

              {!passed ? (
                <button
                  type="button"
                  onClick={() => {
                    GameSoundManager.click();
                    (closeHandler || onContinue)?.();
                  }}
                  className="cursor-pointer transition hover:text-slate-800"
                >
                  Để sau
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    GameSoundManager.click();
                    setShareOpen(true);
                  }}
                  className="cursor-pointer transition hover:text-slate-800"
                >
                  Chia sẻ
                </button>
              )}
            </div>
          </div>

          <ShareAchievementModal
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            data={buildPracticeShareData(summary)}
          />
        </div>
      </div>
    );
  }

  // ── Giữ nguyên giao diện Tài khoản Trung tâm (KHÔNG ảnh hưởng Trung tâm) ──
  return (
    <div className="dew-modal-in relative mx-auto w-full max-w-md">
      <div
        data-achievement-popup="true"
        className="dew-modal relative w-full overflow-hidden rounded-[32px] border border-white bg-white/95 text-center shadow-2xl backdrop-blur-2xl"
      >
        {closeHandler ? (
          <button
            type="button"
            onClick={() => {
              GameSoundManager.click();
              closeHandler();
            }}
            aria-label="Đóng"
            className="absolute right-3.5 top-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white bg-white/85 text-slate-500 shadow-sm transition hover:bg-white hover:text-slate-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        ) : null}

        <div
          className={`relative overflow-hidden bg-gradient-to-b px-6 pb-2 pt-7 ${
            passed
              ? 'from-[#CCFBF1]/85 via-[#E0F2FE]/80 to-white'
              : 'from-[#FFE4E6]/85 via-[#FFF1F2]/80 to-white'
          }`}
        >
          <div
            className="pointer-events-none absolute -bottom-10 left-1/2 h-24 w-[135%] -translate-x-1/2 rounded-[100%] bg-white"
            aria-hidden="true"
          />

          <DewSplashParticles active={passed && !reducedMotion} variant="crown" className="left-1/2 top-12" />

          <div className="relative z-[1] flex items-end justify-center gap-2">
            <div className="translate-y-1.5 -rotate-12">
              <CrystalStar3D filled={stars >= 1} delay={reducedMotion ? '0ms' : '100ms'} extraDelayClass="delay-100" />
            </div>
            <div className="-translate-y-1">
              <CrystalStar3D filled={stars >= 2} large delay={reducedMotion ? '0ms' : '250ms'} extraDelayClass="delay-250" />
            </div>
            <div className="translate-y-1.5 rotate-12">
              <CrystalStar3D filled={stars >= 3} delay={reducedMotion ? '0ms' : '400ms'} extraDelayClass="delay-400" />
            </div>
          </div>

          <div className="relative z-[1] mt-1 flex justify-center">
            <Mascot mood={webMascotMood} size={108} className="mx-auto drop-shadow-md" />
          </div>
        </div>

        <div className="px-6 pt-1">
          <h2 className={`text-2xl font-extrabold tracking-tight ${passed ? 'text-slate-900' : 'text-rose-700'}`}>
            {headline}
          </h2>
          <div className="mt-2 flex justify-center">
            <span
              className={`inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-extrabold ${
                passed
                  ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200/80 bg-rose-50 text-rose-700'
              }`}
            >
              {statusCaption}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 px-6">
          <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm">
            <div className="flex items-center justify-center gap-1 bg-gradient-to-r from-[#10B981] to-[#059669] py-1.5 text-[11px] font-bold text-white">
              <Timer size={12} strokeWidth={2.4} aria-hidden="true" />
              <span>Thời gian</span>
            </div>
            <p className="py-2.5 text-base font-black tabular-nums text-emerald-700 sm:text-lg">
              {durationFormatted}
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
            <div className="flex items-center justify-center gap-1 bg-gradient-to-r from-[#38BDF8] to-[#3B82F6] py-1.5 text-[11px] font-bold text-white">
              <Award size={12} strokeWidth={2.4} aria-hidden="true" />
              <span>Số câu đúng</span>
            </div>
            <p className="py-2.5 text-sm font-black tabular-nums text-blue-700 sm:text-[15px]">
              {correctCount} / {totalCount} câu
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-sm">
            <div className="flex items-center justify-center gap-1 bg-gradient-to-r from-[#F59E0B] to-[#D97706] py-1.5 text-[11px] font-bold text-white">
              <Zap size={12} strokeWidth={2.4} aria-hidden="true" />
              <span>Nhận về</span>
            </div>
            <p className="py-2.5 text-base font-black tabular-nums text-amber-600 sm:text-lg">
              {earnedXpText} XP
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3 px-6 pb-6">
          {(onReplay || onReviewResults) ? (
            <div className="grid grid-cols-2 gap-3">
              {onReplay ? (
                <button
                  type="button"
                  onClick={() => {
                    GameSoundManager.click();
                    onReplay();
                  }}
                  className={dewClass(
                    'dew-btn-white inline-flex w-full items-center justify-center gap-1.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer sm:text-sm',
                    'inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer sm:text-sm',
                  )}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Làm lại</span>
                </button>
              ) : <span />}
              {onReviewResults ? (
                <button
                  type="button"
                  onClick={() => {
                    GameSoundManager.click();
                    onReviewResults();
                  }}
                  className={dewClass(
                    'dew-btn-white inline-flex w-full items-center justify-center gap-1.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer sm:text-sm',
                    'inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer sm:text-sm',
                  )}
                >
                  <Eye size={14} aria-hidden="true" />
                  <span>Xem lại kết quả</span>
                </button>
              ) : <span />}
            </div>
          ) : null}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                GameSoundManager.click();
                setShareOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer sm:text-sm"
            >
              <Share2 size={14} aria-hidden="true" />
              <span>Chia sẻ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                GameSoundManager.click();
                onContinue?.();
              }}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 text-sm font-extrabold shadow-md cursor-pointer"
            >
              <Play size={15} fill="currentColor" aria-hidden="true" />
              <span>Tiếp tục học</span>
            </button>
          </div>
        </div>

        <ShareAchievementModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          data={buildPracticeShareData(summary)}
        />
      </div>
    </div>
  );
}
