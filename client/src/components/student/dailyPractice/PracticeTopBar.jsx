import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flame, X, Zap } from 'lucide-react';
import { getDoubleXpRemainingSeconds } from '../../../../../shared/dailyPractice/xpShopCatalog.mjs';
import { dewClass, isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';
import { getRemainingQuestionsMessage } from '../../../utils/dewCelebrationQueue';
import { AnimatedXpCounter } from './XPRewardAnimation';
import { QuizProgressBar } from './AnimatedProgressBar';

function formatDoubleXpCountdown(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Thanh tiến độ kính nổi trên cùng (dùng chung cho mọi màn câu hỏi trong PracticeSession).
 */
export default function PracticeTopBar({
  contextLabel = 'Chủ đề 1 · Luyện tập',
  currentIndex = 1,
  total = 1,
  remainingQuestions = null,
  progress = 0,
  confirmedXp = 0,
  userXP = 0,
  sessionXp = 0,
  studyXp = null,
  perQuestionXp = 0,
  stakeXp = 0,
  doubleXpUntil = null,
  xpDisabled = false,
  combo = 0,
  hintChargedXp = 0,
  onQuit,
}) {
  const safeTotal = Math.max(1, Number(total) || 1);
  const safeIndex = Math.min(safeTotal, Math.max(1, Number(currentIndex) || 1));
  const safePct = Math.min(100, Math.max(0, Number(progress) || 0));
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount();
  const remainingMsg = isGiaSuTinHoc24h ? getRemainingQuestionsMessage(remainingQuestions) : '';
  const prevXpRef = useRef(sessionXp);
  const [xpPopActive, setXpPopActive] = useState(false);
  const [xpInfoOpen, setXpInfoOpen] = useState(false);
  const xpWrapRef = useRef(null);
  const xpMobileWrapRef = useRef(null);
  const [doubleXpSec, setDoubleXpSec] = useState(() => getDoubleXpRemainingSeconds(doubleXpUntil));

  useEffect(() => {
    setDoubleXpSec(getDoubleXpRemainingSeconds(doubleXpUntil));
    if (!doubleXpUntil) return undefined;
    const timer = window.setInterval(() => {
      setDoubleXpSec(getDoubleXpRemainingSeconds(doubleXpUntil));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [doubleXpUntil]);

  useEffect(() => {
    const prev = Number(prevXpRef.current) || 0;
    const nextVal = Number(sessionXp) || 0;
    prevXpRef.current = nextVal;
    if (nextVal > prev) {
      setXpPopActive(true);
      const timer = window.setTimeout(() => setXpPopActive(false), 320);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [sessionXp]);

  useEffect(() => {
    if (!xpInfoOpen) return undefined;
    const handleOutside = (e) => {
      const inDesktop = xpWrapRef.current?.contains(e.target);
      const inMobile = xpMobileWrapRef.current?.contains(e.target);
      if (!inDesktop && !inMobile) setXpInfoOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [xpInfoOpen]);

  const safeSessionXp = Math.max(0, Number(sessionXp) || 0);
  const safeWalletXp = Math.max(0, Number(userXP) || 0);
  const hasStudyXp = typeof studyXp === 'number' && Number.isFinite(studyXp);

  const renderXpInfoCard = () => (
    <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-left text-slate-800 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-extrabold text-amber-900">Chi tiết 2 hệ XP</span>
        <button
          type="button"
          onClick={() => setXpInfoOpen(false)}
          className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-200 cursor-pointer"
        >
          Đóng
        </button>
      </div>
      <div className="space-y-2 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-bold text-slate-900">XP nhận lượt này</p>
            <p className="text-[11px] text-slate-600">Cộng vào XP học tập khi hoàn thành</p>
          </div>
          <span className="shrink-0 font-extrabold text-emerald-700 tabular-nums">+{safeSessionXp} XP</span>
        </div>
        <div className="h-px bg-amber-200/80" />
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-bold text-slate-900">Ví XP hôm nay</p>
            <p className="text-[11px] text-slate-600">Trừ gợi ý / câu sai / thoát giữa chừng</p>
          </div>
          <span className={`shrink-0 font-extrabold tabular-nums ${safeWalletXp > 0 ? 'text-amber-700' : 'text-red-600'}`}>
            {safeWalletXp} XP
          </span>
        </div>
        {hasStudyXp ? (
          <>
            <div className="h-px bg-amber-200/80" />
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-slate-900">XP học tập tích lũy</p>
                <p className="text-[11px] text-slate-600">Bảng xếp hạng & đổi quà Cửa hàng</p>
              </div>
              <span className="shrink-0 font-extrabold text-sky-700 tabular-nums">
                {Math.max(0, studyXp).toLocaleString('vi-VN')} XP
              </span>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {isGiaSuTinHoc24h ? (
        <header className="relative z-10 mx-auto mb-3 w-full max-w-4xl px-0.5 pt-1 pb-1 lg:hidden">
          <div className="flex items-center gap-2.5 rounded-2xl border border-white/90 bg-white/85 px-3 py-2 shadow-xs backdrop-blur-md">
            {/* Trái: Nút đóng X tròn */}
            <button
              type="button"
              onClick={onQuit}
              aria-label="Thoát lượt luyện tập"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100/90 text-slate-600 transition hover:bg-slate-200/80 active:scale-95 cursor-pointer"
            >
              <X size={16} strokeWidth={2.3} aria-hidden="true" />
            </button>

            {/* Giữa: Thanh tiến độ xanh ngọc + chỉ số 3/10 */}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div
                className={`h-2 flex-1 overflow-hidden rounded-full bg-slate-200/75 transition-shadow ${
                  combo >= 3 ? 'ring-2 ring-amber-400/75 shadow-[0_0_10px_rgba(245,158,11,0.4)]' : ''
                }`}
                role="progressbar"
                aria-valuenow={Math.round(safePct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Tiến độ ${safeIndex} trên ${safeTotal} câu`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${
                    combo >= 3
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                      : 'bg-red-600'
                  }`}
                  style={{ width: `${Math.max(safePct, 6)}%` }}
                />
              </div>
              <span className="shrink-0 text-xs font-bold tabular-nums text-slate-800">
                {safeIndex}/{safeTotal}
              </span>
            </div>

            {/* Phải: Combo x3 (nếu có) + Pill XP */}
            <div className="flex shrink-0 items-center gap-1.5">
              {combo >= 2 ? (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-2xs">
                  <Flame size={11} className="fill-white text-white" aria-hidden="true" />
                  <span>x{combo}</span>
                </span>
              ) : null}

              <div ref={xpMobileWrapRef} className="relative">
                <button
                  type="button"
                  onClick={() => setXpInfoOpen((v) => !v)}
                  aria-expanded={xpInfoOpen}
                  title={`XP lượt này: +${safeSessionXp} · Ví hôm nay: ${safeWalletXp} XP`}
                  className={`relative inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-b from-amber-400 to-amber-500 px-2.5 py-1 text-xs font-bold text-slate-900 shadow-2xs tabular-nums cursor-pointer ${
                    xpPopActive ? 'dew-animate-pop' : ''
                  }`}
                >
                  <Zap size={12} className="shrink-0 fill-slate-900/85 text-slate-900" aria-hidden="true" />
                  <span>
                    {xpDisabled ? 'Ôn tập' : (
                      <>
                        +<AnimatedXpCounter value={safeSessionXp} /> XP
                      </>
                    )}
                  </span>
                  {hintChargedXp > 0 ? (
                    <span
                      aria-live="polite"
                      aria-label={`Đã trừ ${hintChargedXp} XP`}
                      className="pointer-events-none absolute -top-2 -right-1.5 z-20 inline-flex h-[17px] min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold leading-none text-white shadow-xs ring-2 ring-white tabular-nums"
                    >
                      -{hintChargedXp}
                    </span>
                  ) : null}
                </button>
                {xpInfoOpen ? renderXpInfoCard() : null}
              </div>
            </div>
          </div>
        </header>
      ) : null}

      <header
        className={`relative z-10 mx-auto mb-5 w-full max-w-4xl flex-wrap items-center justify-between gap-3 sm:flex-nowrap ${
          isGiaSuTinHoc24h ? 'hidden lg:flex' : 'flex'
        }`}
      >
      {/* Trái: Nút Thoát */}
      <button
        type="button"
        onClick={onQuit}
        aria-label="Thoát lượt luyện tập"
        className={dewClass(
          'dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer',
          'inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer',
        )}
      >
        <ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" />
        <span>Thoát</span>
      </button>

      {/* Giữa: Hộp kính tiến độ + badge +5 XP khi đúng */}
      <div className={`min-w-[160px] sm:min-w-[200px] flex-1 rounded-2xl border bg-white/88 px-4 py-2.5 shadow-sm backdrop-blur-xl transition-all ${
        combo >= 3 ? 'border-amber-300/90 ring-2 ring-amber-300/50 shadow-[0_0_16px_rgba(245,158,11,0.28)]' : 'border-white'
      }`}>
        <QuizProgressBar
          progress={Math.max(safePct, 6)}
          currentStep={safeIndex}
          totalSteps={safeTotal}
          label={contextLabel}
          confirmedXp={confirmedXp}
        />
        {remainingMsg ? (
          <p className="mt-1.5 text-[11px] font-bold text-slate-700" data-remaining-encouragement="true">
            {remainingMsg}
          </p>
        ) : null}
      </div>

      {/* Phải: Pill Nhân đôi XP + Pill XP */}
      <div className="relative flex shrink-0 items-center gap-2">
        {isGiaSuTinHoc24h && doubleXpSec > 0 ? (
          <span
            title="Đang kích hoạt Nhân đôi XP"
            className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-gradient-to-r from-amber-100 to-orange-100 px-2.5 py-1 text-[11px] font-black text-amber-800 shadow-xs tabular-nums"
          >
            <Zap size={12} className="fill-amber-500 text-amber-600" aria-hidden="true" />
            <span>×2 · {formatDoubleXpCountdown(doubleXpSec)}</span>
          </span>
        ) : null}
        {combo >= 2 && !(isGiaSuTinHoc24h && combo >= 3) ? (
          <span
            className={`dp-combo absolute -top-3 z-[2] flex h-5 min-w-5 items-center justify-center whitespace-nowrap rounded-full bg-orange-500 px-2 text-[10px] font-black leading-none text-white shadow-sm ring-2 ring-white ${
              isGiaSuTinHoc24h && hintChargedXp > 0 ? 'right-8' : 'right-3'
            }`}
          >
            Combo x{combo}
          </span>
        ) : null}

        <div ref={xpWrapRef} className="relative">
          <button
            type="button"
            onClick={() => setXpInfoOpen((v) => !v)}
            aria-expanded={xpInfoOpen}
            className={`relative inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#D97706] px-4 py-2 text-xs font-bold text-amber-950 dark:text-amber-950 shadow-md tabular-nums sm:text-sm cursor-pointer ${
              xpPopActive ? 'dew-animate-pop' : ''
            }`}
            style={{ boxShadow: '0 2px 6px rgba(217,119,6,0.22)' }}
            title={`XP lượt này: +${safeSessionXp} · Ví XP hôm nay: ${safeWalletXp} XP${hasStudyXp ? ` · XP học tập: ${Math.max(0, studyXp).toLocaleString('vi-VN')} XP` : ''}`}
          >
            <Zap size={15} className="shrink-0 fill-amber-950/80 text-amber-950 dark:text-amber-950" aria-hidden="true" />
            <span className="font-extrabold">
              {xpDisabled ? 'Ôn tập' : (
                <>
                  +<AnimatedXpCounter value={safeSessionXp} /> XP
                </>
              )}
            </span>
            {stakeXp > 0 ? (
              <span className="rounded-full bg-amber-950/15 px-2 py-0.5 text-[10px] font-extrabold leading-none text-amber-950 dark:text-amber-950">
                −{stakeXp} XP
              </span>
            ) : !xpDisabled ? (
              <span className="text-[11px] font-bold opacity-90">
                · Ví {safeWalletXp}{perQuestionXp > 0 ? ` (${perQuestionXp}/câu)` : ''}
              </span>
            ) : (
              <span className="text-[11px] font-bold opacity-85">
                · 0 XP
              </span>
            )}

            {hintChargedXp > 0 ? (
              isGiaSuTinHoc24h ? (
                <span
                  aria-live="polite"
                  aria-label={`Đã trừ ${hintChargedXp} XP`}
                  className="pointer-events-none absolute -top-2 -right-1.5 z-20 inline-flex h-[18px] min-w-[22px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold leading-none text-white shadow-xs ring-2 ring-white tabular-nums"
                >
                  -{hintChargedXp}
                </span>
              ) : (
                <span className="dp-xp-hint-spend" aria-live="polite">−{hintChargedXp} XP</span>
              )
            ) : null}
          </button>
          {xpInfoOpen ? renderXpInfoCard() : null}
        </div>
      </div>
    </header>
    </>
  );
}
