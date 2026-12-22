import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BookOpen, Crown, Loader2, Play, Sparkles, Trophy, X, Zap } from 'lucide-react';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import { gameSounds } from '../../../utils/sound';
import { dewSound } from '../../../utils/dewSound';
import { QUESTION_STAKE_XP } from '../../../utils/dailyPractice';
import { dewClass, getDewSkillThemeAttr, isDewSkillAccount } from '../../../utils/dewskillTheme';
import useAIQuota, { dispatchOpenAiPackagesModal } from '../../../hooks/useAIQuota';
import { deriveSidebarAiPlan } from '../../../utils/sidebarAiPlan';
import DewSkillMascotAvatar from './DewSkillMascotAvatar';
import Mascot from './Mascot';

/** Modal chuẩn bị vào luyện tập phong cách Giọt Nước 3D (Dewdrop Glossy). */
export default function PracticeReadyModal({
  variant = 'rematch',
  stakeXp = 50,
  xpTotal: _xpTotal,
  starting = false,
  testOut = false,
  testOutLocked = false,
  review = false,
  isFreeTier: _isFreeTier = false,
  questionStakeXp = QUESTION_STAKE_XP,
  countdownSeconds = 3,
  onStay,
  onGo,
  onOpenMeet,
}) {
  const isDewSkill = isDewSkillAccount();
  const isStart = variant === 'start';
  const isReviewMode = Boolean(review || stakeXp === 0);
  const aiQuota = useAIQuota({ autoFetch: true });
  const aiPlanInfo = deriveSidebarAiPlan({
    aiQuotaPercent: aiQuota.aiQuotaPercent,
    aiPlan: aiQuota.aiPlan,
    isPaidUnlimited: aiQuota.isPaidUnlimited,
  });
  const notEnoughXp = false;
  const isBlockedFreeTestOut = testOut && testOutLocked;
  const canAutoStart = !isBlockedFreeTestOut && !notEnoughXp;

  const totalSeconds = Math.max(1, Number(countdownSeconds) || 3);
  const COUNTDOWN_MS = totalSeconds * 1000;
  const [remainingMs, setRemainingMs] = useState(COUNTDOWN_MS);
  const [barPct, setBarPct] = useState(100);

  const timerRef = useRef(null);
  const triggeredRef = useRef(false);
  const onGoRef = useRef(onGo);
  onGoRef.current = onGo;
  const onStayRef = useRef(onStay);
  onStayRef.current = onStay;

  const titleId = isStart ? 'dp-stake-start-title' : 'dp-rematch-title';

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleStartNow = useCallback(() => {
    if (starting || triggeredRef.current) return;
    triggeredRef.current = true;
    clearTimer();
    gameSounds.win();
    onGoRef.current?.();
  }, [starting, clearTimer]);

  const handleCancel = useCallback(() => {
    if (starting) return;
    triggeredRef.current = true;
    clearTimer();
    onStayRef.current?.();
  }, [starting, clearTimer]);

  useEffect(() => {
    if (isDewSkillAccount()) dewSound.popup();
    else gameSounds.pick();
  }, []);

  useEffect(() => {
    if (!canAutoStart || starting) return undefined;
    triggeredRef.current = false;
    setRemainingMs(COUNTDOWN_MS);
    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const left = Math.max(0, COUNTDOWN_MS - elapsed);
      setRemainingMs(left);
      if (left <= 0 && !triggeredRef.current) {
        triggeredRef.current = true;
        clearTimer();
        gameSounds.win();
        onGoRef.current?.();
      }
    }, 50);
    return clearTimer;
  }, [canAutoStart, starting, COUNTDOWN_MS, clearTimer]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !starting) {
        handleCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleCancel, starting]);

  let title = 'Bắt đầu lượt luyện?';
  let body = '';
  if (isBlockedFreeTestOut) {
    title = 'Đặc quyền học viên đã đăng ký khóa';
    body = 'Kiểm tra vượt chặng dành riêng cho học viên đã đăng ký khóa học. Vui lòng đăng ký khóa để mở khóa đặc quyền này!';
  } else if (isReviewMode) {
    title = 'Chuẩn bị ôn lại';
    body = isDewSkill
      ? 'Ôn lại bài đã qua hoàn toàn miễn phí, không trừ XP.'
      : 'Ôn lại bài đã qua hoàn toàn miễn phí, không ảnh hưởng XP Học tập.';
  } else if (notEnoughXp) {
    title = 'Cần nâng cấp gói Hỗ trợ AI';
    body = 'Nâng cấp gói Hỗ trợ AI để tiếp tục luyện tập nâng cao và hỏi Trợ lý AI không giới hạn (XP Học tập tích lũy luôn được giữ nguyên).';
  } else if (isStart) {
    title = testOut ? 'Kiểm tra vượt chặng?' : 'Chuẩn bị vào luyện tập';
    body = testOut
      ? 'Hoàn thành bài kiểm tra vượt chặng để mở khóa chặng tiếp theo và nhận thưởng +40 XP Học tập.'
      : `Hoàn thành đạt yêu cầu để nhận thưởng +${questionStakeXp} XP/câu đúng vào XP Học tập & Chuỗi học.`;
  } else {
    title = 'Làm lại lượt luyện tập?';
    body = `Hoàn thành đạt yêu cầu để nhận thưởng +${questionStakeXp} XP/câu đúng vào XP Học tập & Chuỗi học.`;
  }

  const pct = Math.max(0, Math.min(100, (remainingMs / COUNTDOWN_MS) * 100));
  const secondsLeft = remainingMs <= 0 ? 0 : Math.max(1, Math.ceil(remainingMs / 1000));
  const showStatGrid = !isReviewMode;

  useEffect(() => {
    if (!isDewSkill || !canAutoStart || starting) return undefined;
    const nextPct = secondsLeft <= 0
      ? 0
      : Math.max(0, Math.min(100, ((secondsLeft - 1) / totalSeconds) * 100));
    let innerRaf = 0;
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => {
        setBarPct(nextPct);
      });
    });
    return () => {
      window.cancelAnimationFrame(outerRaf);
      if (innerRaf) window.cancelAnimationFrame(innerRaf);
    };
  }, [isDewSkill, canAutoStart, starting, secondsLeft, totalSeconds]);

  if (typeof document === 'undefined') return null;

  // ── Thiết kế riêng cho tài khoản DewSkill ([data-theme="dewskill"]) ──────────
  if (isDewSkill) {
    const ringRadius = 50;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringProgress = canAutoStart ? Math.max(0, Math.min(1, remainingMs / COUNTDOWN_MS)) : 1;
    const ringDashOffset = ringCircumference * (1 - ringProgress);
    const primaryCtaLabel = isReviewMode
      ? 'Vào ôn ngay'
      : testOut
        ? 'Vào kiểm tra ngay'
        : 'Vào học ngay';
    const eyebrowLabel = isReviewMode
      ? 'ÔN TẬP MIỄN PHÍ'
      : testOut
        ? 'THỬ THÁCH VƯỢT CHẶNG'
        : isStart
          ? 'LUYỆN TẬP HẰNG NGÀY'
          : 'LÀM LẠI LƯỢT LUYỆN';

    return createPortal(
      <div
        data-theme="dewskill"
        className="dew-backdrop-in fixed inset-0 z-[9500] flex items-center justify-center overflow-hidden bg-slate-950/50 p-4 backdrop-blur-md"
        role="presentation"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget && !starting) {
            handleCancel();
          }
        }}
      >
        <div
          className="dew-modal-in relative w-full max-w-[380px] overflow-hidden rounded-[28px] border border-slate-200 bg-white text-center shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          {/* Khu vực Hero phủ tràn mép trên nền gradient dịu */}
          <div
            className={`relative overflow-hidden px-6 pt-6 pb-4 ${
              testOut
                ? 'bg-gradient-to-b from-[#FFFBEB] via-[#FEFCE8] to-white'
                : 'bg-gradient-to-b from-slate-50 via-white to-white'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -top-9 -left-8 h-28 w-28 rounded-full ${
                testOut ? 'bg-amber-400/10' : 'bg-slate-300/20'
              }`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -right-7 -bottom-6 h-24 w-24 rounded-full ${
                testOut ? 'bg-amber-400/10' : 'bg-slate-300/20'
              }`}
            />

            <button
              type="button"
              onClick={handleCancel}
              disabled={starting}
              aria-label="Đóng"
              className="outline-none focus:outline-none absolute top-3.5 right-3.5 z-[3] flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-500 transition hover:bg-white hover:text-slate-800 disabled:opacity-50"
            >
              <X size={16} aria-hidden="true" />
            </button>

            <div
              className={`relative z-[1] mb-3.5 inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider shadow-xs ${
                testOut
                  ? 'border-amber-200 text-amber-700'
                  : 'border-slate-200 text-slate-800'
              }`}
            >
              {isReviewMode ? (
                <BookOpen size={12} aria-hidden="true" />
              ) : testOut ? (
                <Crown size={12} aria-hidden="true" />
              ) : (
                <Sparkles size={12} aria-hidden="true" />
              )}
              <span>{eyebrowLabel}</span>
            </div>

            {/* Cụm vòng tròn đếm ngược 3s quanh Mascot thân thiện */}
            <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-full bg-white shadow-[0_8px_24px_rgba(15,23,42,0.08)]"
              />
              <svg
                className="pointer-events-none absolute inset-0 h-28 w-28 -rotate-90"
                viewBox="0 0 112 112"
                aria-hidden="true"
              >
                <circle
                  cx="56"
                  cy="56"
                  r="43"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="1.5"
                  strokeDasharray="3 5"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="7"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  style={{ transition: 'stroke-dashoffset 60ms linear' }}
                />
              </svg>
              <DewSkillMascotAvatar
                size={82}
                className="relative z-[1]"
                imgClassName="mix-blend-multiply"
              />
              {canAutoStart ? (
                <span className="absolute -bottom-1.5 z-[2] rounded-full border-2 border-white bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white shadow-sm">
                  {remainingMs <= 0 ? '0s' : `${secondsLeft}s`}
                </span>
              ) : null}
            </div>
          </div>

          <div className="px-6 pt-1 pb-6">
            <h3 id={titleId} className="text-[21px] font-extrabold tracking-tight text-slate-900">
              {title}
            </h3>
            <p className="mx-auto mt-1.5 max-w-[270px] text-[13.5px] leading-relaxed text-slate-600 [text-wrap:balance]">
              {body}
            </p>

            {/* 3 Ô thông số XP dạng Bento gọn cho bài học tính XP (ẩn khi ôn lại miễn phí) */}
            {showStatGrid && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 px-2 py-2.5">
                  <span className="mb-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-slate-200/75 text-slate-700">
                    <Zap size={13} className="fill-slate-400" aria-hidden="true" />
                  </span>
                  <p className="text-[13.5px] font-black text-slate-900 tabular-nums">
                    {testOut ? `${stakeXp} XP` : `+${questionStakeXp} XP`}
                  </p>
                  <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600">
                    {testOut ? 'Vượt chặng' : 'Mỗi câu đúng'}
                  </p>
                </div>
                <div className="flex flex-col items-center rounded-2xl border border-amber-200/75 bg-amber-50/85 px-2 py-2.5">
                  <span className="mb-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <Trophy size={13} aria-hidden="true" />
                  </span>
                  <p className="text-[13.5px] font-black text-amber-800 tabular-nums">
                    {`+${stakeXp} XP`}
                  </p>
                  <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600">
                    {testOut ? 'Thưởng đạt' : 'Tối đa thưởng'}
                  </p>
                </div>
                <div
                  title={aiPlanInfo.isSubscribed ? 'Không giới hạn' : 'Dung lượng Hỗ trợ AI hôm nay'}
                  className="flex flex-col items-center rounded-2xl border border-sky-200/75 bg-sky-50/85 px-2 py-2.5"
                >
                  <span className="mb-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-sky-100 text-sky-700">
                    <Sparkles size={13} aria-hidden="true" />
                  </span>
                  <p className="text-[13.5px] font-black text-sky-700 tabular-nums">
                    {aiPlanInfo.isSubscribed ? 'Không giới hạn' : `${aiPlanInfo.quotaPercent}%`}
                  </p>
                  <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600">
                    Hỗ trợ AI
                  </p>
                </div>
              </div>
            )}

            {/* Thanh tiến độ mảnh đếm ngược tự động */}
            {canAutoStart ? (
              <div className="mt-4 px-0.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-slate-600">
                    <span className="h-[7px] w-[7px] rounded-full bg-slate-900 animate-pulse" aria-hidden="true" />
                    <span>
                      {starting || remainingMs <= 0
                        ? 'Đang bắt đầu...'
                        : `Tự động bắt đầu sau ${secondsLeft} giây...`}
                    </span>
                  </span>
                  <span className="font-extrabold tabular-nums text-slate-900">
                    {remainingMs <= 0 ? '0s' : `${secondsLeft}s`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-900 transition-all duration-1000 ease-linear"
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              </div>
            ) : null}

            {/* Nút hành động đúng thứ tự ưu tiên */}
            {canAutoStart ? (
              <>
                <button
                  type="button"
                  onClick={handleStartNow}
                  disabled={starting}
                  className="dew-btn-droplet-primary before:!opacity-20 mt-4 inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border-b-4 border-[#991B1B] text-[15px] font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(153,27,27,0.32)] transition hover:brightness-[1.03] active:translate-y-[2px] active:border-b-2 disabled:opacity-60"
                >
                  {starting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                      <span>Đang vào bài...</span>
                    </>
                  ) : (
                    <>
                      <span>{primaryCtaLabel}</span>
                      <CtaArrowBadge size="md" />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={starting}
                  className="mt-2 inline-flex w-full cursor-pointer items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-slate-500 transition hover:text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  Để sau
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    handleCancel();
                    if (isBlockedFreeTestOut && typeof onOpenMeet === 'function') {
                      onOpenMeet();
                    } else {
                      dispatchOpenAiPackagesModal();
                    }
                  }}
                  className="dew-btn-droplet-primary before:!opacity-20 mt-4 inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-b-4 border-[#991B1B] text-[15px] font-extrabold text-white shadow-[0_10px_24px_-6px_rgba(153,27,27,0.32)] transition hover:brightness-[1.03] active:translate-y-[2px] active:border-b-2"
                >
                  {isBlockedFreeTestOut ? (
                    <>
                      <Crown size={16} className="text-amber-200" aria-hidden="true" />
                      <span>Đăng ký khóa học</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} className="text-amber-200" aria-hidden="true" />
                      <span>Nâng cấp gói AI</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="mt-2 inline-flex w-full cursor-pointer items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-slate-500 transition hover:text-slate-800 hover:bg-slate-100"
                >
                  Để sau
                </button>
              </>
            )}
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  // ── Giữ nguyên 100% giao diện cho Tài khoản Trung tâm ────────────────────────
  return createPortal(
    <div
      data-theme={getDewSkillThemeAttr()}
      className="dew-backdrop-in fixed inset-0 z-[9500] flex items-center justify-center overflow-hidden bg-slate-950/55 p-4 backdrop-blur-md"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !starting) {
          handleCancel();
        }
      }}
    >
      <div className="relative w-full max-w-md">
        {/* Các giọt nước 3D trang trí nhẹ quanh modal */}
        <span
          aria-hidden="true"
          className="dew-water-orb pointer-events-none absolute -left-4 top-16 z-20 hidden h-10 w-10 opacity-85 sm:block"
        />
        <span
          aria-hidden="true"
          className="dew-water-orb pointer-events-none absolute -right-4 top-20 z-20 hidden h-9 w-9 opacity-80 sm:block"
        />
        <span
          aria-hidden="true"
          className="dew-water-orb pointer-events-none absolute -bottom-3 right-8 z-20 hidden h-11 w-11 opacity-80 sm:block"
        />
        <span
          aria-hidden="true"
          className="dew-water-orb pointer-events-none absolute bottom-10 -left-3 z-20 hidden h-7 w-7 opacity-75 sm:block"
        />

        <div
          className="dew-modal dew-modal-in cms-goal-in relative w-full max-w-md overflow-hidden rounded-[32px] border border-white bg-white/95 p-6 text-center shadow-[0_28px_70px_-12px_rgba(15,23,42,0.18),inset_0_2px_0_#fff] backdrop-blur-2xl md:p-7"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          {/* Thanh nhấn 4px xanh ngọc → vàng cam trên cùng */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-800 via-slate-600 to-slate-800"
          />

          {/* Vòng cầu kính tỏa sáng + Mascot đeo băng đô */}
          <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full border border-white bg-gradient-to-b from-slate-50 to-white shadow-[0_12px_30px_rgba(15,23,42,0.08),inset_0_2px_4px_#fff]">
            <Mascot
              mood={isBlockedFreeTestOut || notEnoughXp ? 'thinking' : 'determined'}
              size={98}
              className="relative"
            />
          </div>

          <h3 id={titleId} className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900">
            {title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {body}
          </p>

          {/* 3 Ô thông số XP kính mờ */}
          {showStatGrid && (
            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/90 px-2 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
                <p className="text-sm font-black text-emerald-700 tabular-nums">
                  {testOut ? `${stakeXp} XP` : `+${questionStakeXp} XP`}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-emerald-700/85">
                  {testOut ? 'Phí vượt chặng' : 'XP học tập/câu'}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/90 px-2 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
                <p className="text-sm font-black text-amber-800 tabular-nums">
                  {testOut ? `+${stakeXp} XP` : `Tối đa +${stakeXp} XP`}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-amber-800/85">
                  {testOut ? 'Hoàn ví khi đạt' : 'Thưởng học tập'}
                </p>
              </div>

              <div
                title={aiPlanInfo.isSubscribed ? 'Không giới hạn' : 'Dung lượng Hỗ trợ AI hôm nay'}
                className="rounded-2xl border border-sky-200/80 bg-sky-50/90 px-2 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
              >
                <p className="text-sm font-black text-sky-700 tabular-nums">
                  {aiPlanInfo.isSubscribed ? 'Không giới hạn' : `${aiPlanInfo.quotaPercent}%`}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-sky-700/85">
                  Hỗ trợ AI
                </p>
              </div>
            </div>
          )}

          {/* Thanh đếm ngược tự động */}
          {canAutoStart && (
            <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5 text-left">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                <span className="flex items-center gap-1.5 text-emerald-800">
                  {starting || remainingMs <= 0 ? (
                    <Loader2 size={13} className="animate-spin text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Play size={13} className="fill-emerald-600 text-emerald-600" aria-hidden="true" />
                  )}
                  <span>{starting || remainingMs <= 0 ? 'Đang vào bài luyện…' : 'Tự động vào luyện sau'}</span>
                </span>
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-black tabular-nums text-white shadow-xs">
                  {secondsLeft}s
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#059669] via-[#10B981] to-[#34D399] transition-[width] duration-75 ease-linear"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}

          {/* Cụm nút đáy */}
          <div className="mt-5 space-y-2.5">
            {canAutoStart ? (
              <>
                <button
                  type="button"
                  onClick={handleStartNow}
                  disabled={starting}
                  className={dewClass(
                    'dew-btn-primary inline-flex w-full items-center justify-center gap-2 py-3.5 text-base font-extrabold cursor-pointer disabled:opacity-60',
                    'inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 text-base font-extrabold shadow-md cursor-pointer disabled:opacity-60',
                  )}
                >
                  {starting ? (
                    <>
                      <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                      <span>Đang khởi tạo...</span>
                    </>
                  ) : (
                    <>
                      <span>Bắt đầu ngay</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={starting}
                  className="w-full py-1.5 text-sm font-semibold text-slate-500 transition hover:text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Để sau
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    handleCancel();
                    if (isBlockedFreeTestOut && typeof onOpenMeet === 'function') {
                      onOpenMeet();
                    } else {
                      dispatchOpenAiPackagesModal();
                    }
                  }}
                  className={dewClass(
                    'dew-btn-primary inline-flex w-full items-center justify-center gap-2 py-3.5 text-base font-extrabold cursor-pointer',
                    'inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 text-base font-extrabold shadow-md cursor-pointer',
                  )}
                >
                  {isBlockedFreeTestOut ? (
                    <>
                      <Crown size={17} className="text-amber-300" aria-hidden="true" />
                      <span>Đăng ký khóa học</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={17} className="text-amber-200" aria-hidden="true" />
                      <span>Nâng cấp gói AI</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full py-1.5 text-sm font-semibold text-slate-500 transition hover:text-slate-700 cursor-pointer"
                >
                  Để sau
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
