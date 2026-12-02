import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flame, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { getDoubleXpRemainingSeconds } from '../../../../../shared/dailyPractice/xpShopCatalog.mjs';
import { dewClass, isDewSkillAccount } from '../../../utils/dewskillTheme';
import { getRemainingQuestionsMessage } from '../../../utils/dewCelebrationQueue';
import {
  DEW_VOICE_CHANGED_EVENT,
  DEW_VOICE_GENDER_CHANGED_EVENT,
  DEW_VOICE_REGION_CHANGED_EVENT,
  getDewVoiceGender,
  getDewVoiceRegion,
  isDewVoiceEnabled,
  toggleDewVoiceEnabled,
  toggleDewVoiceGender,
  toggleDewVoiceRegion,
} from '../../../utils/dewMascotVoice';
import { AnimatedXpCounter } from './XPRewardAnimation';

function formatDoubleXpCountdown(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Thanh tiến độ kính nổi trên cùng (dùng chung cho mọi màn câu hỏi trong PracticeSession).
 */
export default function PracticeTopBar({
  contextLabel = 'Chặng 1 · Luyện tập',
  currentIndex = 1,
  total = 1,
  remainingQuestions = null,
  progress = 0,
  confirmedXp = 0,
  userXP = 0,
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
  const isDewSkill = isDewSkillAccount();
  const remainingMsg = isDewSkill ? getRemainingQuestionsMessage(remainingQuestions) : '';
  const prevXpRef = useRef(userXP);
  const [xpPopActive, setXpPopActive] = useState(false);
  const [doubleXpSec, setDoubleXpSec] = useState(() => getDoubleXpRemainingSeconds(doubleXpUntil));
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(() => isDewVoiceEnabled());
  const [voiceGender, setVoiceGender] = useState(() => getDewVoiceGender());
  const [voiceRegion, setVoiceRegion] = useState(() => getDewVoiceRegion());

  useEffect(() => {
    const syncVoice = () => {
      setIsVoiceEnabled(isDewVoiceEnabled());
      setVoiceGender(getDewVoiceGender());
      setVoiceRegion(getDewVoiceRegion());
    };
    window.addEventListener(DEW_VOICE_CHANGED_EVENT, syncVoice);
    window.addEventListener(DEW_VOICE_GENDER_CHANGED_EVENT, syncVoice);
    window.addEventListener(DEW_VOICE_REGION_CHANGED_EVENT, syncVoice);
    window.addEventListener('storage', syncVoice);
    return () => {
      window.removeEventListener(DEW_VOICE_CHANGED_EVENT, syncVoice);
      window.removeEventListener(DEW_VOICE_GENDER_CHANGED_EVENT, syncVoice);
      window.removeEventListener(DEW_VOICE_REGION_CHANGED_EVENT, syncVoice);
      window.removeEventListener('storage', syncVoice);
    };
  }, []);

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
    const nextVal = Number(userXP) || 0;
    prevXpRef.current = nextVal;
    if (nextVal > prev) {
      setXpPopActive(true);
      const timer = window.setTimeout(() => setXpPopActive(false), 320);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [userXP]);

  return (
    <>
      {isDewSkill ? (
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
                className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/75"
                role="progressbar"
                aria-valuenow={Math.round(safePct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Tiến độ ${safeIndex} trên ${safeTotal} câu`}
              >
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
                  style={{ width: `${Math.max(safePct, 6)}%` }}
                />
              </div>
              <span className="shrink-0 text-xs font-bold tabular-nums text-slate-800">
                {safeIndex}/{safeTotal}
              </span>
            </div>

            {/* Phải: Combo x3 (nếu có) + Pill XP + Nút loa nhỏ */}
            <div className="flex shrink-0 items-center gap-1.5">
              {combo >= 2 ? (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-2xs">
                  <Flame size={11} className="fill-white text-white" aria-hidden="true" />
                  <span>x{combo}</span>
                </span>
              ) : null}

              <div
                className={`relative inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-b from-amber-400 to-amber-500 px-2.5 py-1 text-xs font-bold text-slate-900 shadow-2xs tabular-nums ${
                  xpPopActive ? 'dew-animate-pop' : ''
                }`}
              >
                <Zap size={12} className="shrink-0 fill-slate-900/85 text-slate-900" aria-hidden="true" />
                <span>
                  <AnimatedXpCounter value={userXP} /> XP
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
              </div>

              <button
                type="button"
                onClick={() => setIsVoiceEnabled(toggleDewVoiceEnabled())}
                aria-pressed={isVoiceEnabled}
                aria-label={isVoiceEnabled ? 'Tắt giọng đọc trợ lý Hạt Nước' : 'Bật giọng đọc trợ lý Hạt Nước'}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                  isVoiceEnabled
                    ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                    : 'border border-slate-200 bg-white text-slate-400 hover:bg-slate-50'
                }`}
              >
                {isVoiceEnabled ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
              </button>
              {isVoiceEnabled ? (
                <>
                  <button
                    type="button"
                    onClick={() => setVoiceRegion(toggleDewVoiceRegion())}
                    title={voiceRegion === 'bac' ? 'Đang dùng giọng Miền Bắc · Bấm đổi sang Miền Nam' : 'Đang dùng giọng Miền Nam · Bấm đổi sang Miền Bắc'}
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50/90 px-2 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-95 cursor-pointer"
                  >
                    {voiceRegion === 'bac' ? 'M.Bắc' : 'M.Nam'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceGender(toggleDewVoiceGender())}
                    title={`Đang dùng giọng ${voiceGender === 'male' ? 'Nam' : 'Nữ'} ${voiceRegion === 'bac' ? 'miền Bắc' : 'miền Nam'} · Bấm đổi sang ${voiceGender === 'male' ? 'Nữ' : 'Nam'}`}
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50/90 px-2 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-95 cursor-pointer"
                  >
                    {voiceGender === 'male' ? 'Nam' : 'Nữ'}
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </header>
      ) : null}

      <header
        className={`relative z-10 mx-auto mb-5 w-full max-w-4xl flex-wrap items-center justify-between gap-3 sm:flex-nowrap ${
          isDewSkill ? 'hidden lg:flex' : 'flex'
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
      <div className="min-w-[200px] flex-1 rounded-2xl border border-white bg-white/88 px-4 py-2.5 shadow-sm backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-extrabold text-slate-700 sm:text-[13px]">
            {contextLabel}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {confirmedXp > 0 ? (
              <span className="dp-pop inline-flex items-center gap-0.5 rounded-full border border-amber-300 bg-gradient-to-r from-[#FEF3C7] via-[#FDE68A] to-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800 shadow-[0_0_12px_rgba(251,191,36,0.45)]">
                +{confirmedXp} XP
              </span>
            ) : null}
            <span className="text-xs font-bold tabular-nums text-slate-500">
              {safeIndex}/{safeTotal}
            </span>
          </div>
        </div>

        <div
          className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100"
          role="progressbar"
          aria-valuenow={Math.round(safePct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Tiến độ ${safeIndex} trên ${safeTotal} câu`}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#059669] via-[#10B981] to-[#34D399] shadow-[0_0_10px_rgba(16,185,129,0.45)] transition-all duration-500 ease-out"
            style={{ width: `${Math.max(safePct, 6)}%` }}
          />
        </div>
        {remainingMsg ? (
          <p className="mt-1.5 text-[11px] font-bold text-emerald-700" data-remaining-encouragement="true">
            {remainingMsg}
          </p>
        ) : null}
      </div>

      {/* Phải: Nút âm thanh DewSkill + Pill Nhân đôi XP + Pill vàng cam giọt nước hiển thị XP */}
      <div className="relative flex shrink-0 items-center gap-2">
        {isDewSkill && doubleXpSec > 0 ? (
          <span
            title="Đang kích hoạt Nhân đôi XP"
            className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-gradient-to-r from-amber-100 to-orange-100 px-2.5 py-1 text-[11px] font-black text-amber-800 shadow-xs tabular-nums"
          >
            <Zap size={12} className="fill-amber-500 text-amber-600" aria-hidden="true" />
            <span>×2 · {formatDoubleXpCountdown(doubleXpSec)}</span>
          </span>
        ) : null}
        {isDewSkill ? (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsVoiceEnabled(toggleDewVoiceEnabled())}
              aria-pressed={isVoiceEnabled}
              aria-label={isVoiceEnabled ? 'Tắt giọng đọc trợ lý Hạt Nước' : 'Bật giọng đọc trợ lý Hạt Nước'}
              title={isVoiceEnabled ? 'Giọng đọc đang bật · Bấm để tắt' : 'Giọng đọc đang tắt · Bấm để bật'}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
                isVoiceEnabled
                  ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                  : 'border border-slate-200 bg-white text-slate-400 hover:bg-slate-50 hover:text-slate-600'
              }`}
            >
              {isVoiceEnabled ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
            </button>
            {isVoiceEnabled ? (
              <>
                <button
                  type="button"
                  onClick={() => setVoiceRegion(toggleDewVoiceRegion())}
                  title={voiceRegion === 'bac' ? 'Giọng Miền Bắc · Bấm đổi sang giọng Miền Nam' : 'Giọng Miền Nam · Bấm đổi sang giọng Miền Bắc'}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-emerald-200/90 bg-white/90 px-2.5 text-xs font-bold text-emerald-800 shadow-2xs transition hover:bg-emerald-50 cursor-pointer"
                >
                  {voiceRegion === 'bac' ? 'M.Bắc' : 'M.Nam'}
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceGender(toggleDewVoiceGender())}
                  title={`Giọng ${voiceGender === 'male' ? 'Nam' : 'Nữ'} ${voiceRegion === 'bac' ? 'miền Bắc' : 'miền Nam'} · Bấm đổi sang giọng ${voiceGender === 'male' ? 'Nữ' : 'Nam'}`}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-emerald-200/90 bg-white/90 px-2.5 text-xs font-bold text-emerald-800 shadow-2xs transition hover:bg-emerald-50 cursor-pointer"
                >
                  {voiceGender === 'male' ? 'Nam' : 'Nữ'}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        {combo >= 2 && !(isDewSkill && combo >= 3) ? (
          <span
            className={`dp-combo absolute -top-3 z-[2] flex h-5 min-w-5 items-center justify-center whitespace-nowrap rounded-full bg-orange-500 px-2 text-[10px] font-black leading-none text-white shadow-sm ring-2 ring-white ${
              isDewSkill && hintChargedXp > 0 ? 'right-8' : 'right-3'
            }`}
          >
            Combo x{combo}
          </span>
        ) : null}

        <div
          className={`relative inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#D97706] px-4 py-2 text-xs font-bold text-amber-950 shadow-md tabular-nums sm:text-sm ${
            xpPopActive ? 'dew-animate-pop' : ''
          }`}
          style={{ boxShadow: '0 8px 18px -6px rgba(217,119,6,0.45), inset 0 2px 2px rgba(255,255,255,0.65)' }}
          title={stakeXp > 0
            ? `Ví ${userXP} XP · ${stakeXp} XP cược`
            : (perQuestionXp > 0 ? `Ví ${userXP} XP · ${perQuestionXp} XP/câu` : `Ví ${userXP} XP · Ôn tập`)}
        >
          <Zap size={15} className="shrink-0 fill-amber-950/80 text-amber-950" aria-hidden="true" />
          <span className="font-extrabold">
            <AnimatedXpCounter value={userXP} /> XP
          </span>
          {stakeXp > 0 ? (
            <span className="rounded-full bg-amber-950/15 px-2 py-0.5 text-[10px] font-extrabold leading-none text-amber-950">
              −{stakeXp} cược
            </span>
          ) : perQuestionXp > 0 && !xpDisabled ? (
            <span className="text-[11px] font-bold opacity-90">
              · {perQuestionXp} XP/câu
            </span>
          ) : xpDisabled ? (
            <span className="text-[11px] font-bold opacity-85">
              · Ôn tập
            </span>
          ) : null}

          {hintChargedXp > 0 ? (
            isDewSkill ? (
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
        </div>
      </div>
    </header>
    </>
  );
}
