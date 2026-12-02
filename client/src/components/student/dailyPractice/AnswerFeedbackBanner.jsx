import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import {
  ArrowRight,
  BookOpen,
  Check,
  Flame,
  Loader2,
  Sparkles,
  Star,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import MascotEmotion from './MascotEmotion';
import DewSkillMascotAvatar from './DewSkillMascotAvatar';
import { gameSounds } from '../../../utils/sound';
import { dewClass, isDewSkillAccount } from '../../../utils/dewskillTheme';
import {
  cancelMascotSpeech,
  getMascotFeedbackLine,
  speakMascot,
} from '../../../utils/dewMascotVoice';
import { useLanguage } from '../../../context/LanguageContext';
import { useData } from '../../../context/DataContext';
import { DewXpDeltaBadge } from './DewFeedbackFx';
import { resolveFeedbackMascotEmotion } from './quizFeedbackOrchestration';
import { useQuizFeedbackBannerFade } from './useQuizFeedbackBannerFade';

export function buildConciseAnswerSummary(question, result) {
  const answerText = String(result?.correctAnswer?.text || '').trim();
  const promptText = String(question?.prompt || '').trim();
  const explanationText = String(result?.explanation || '').trim();

  if (result?.correct) {
    if (explanationText) return explanationText;
    if (promptText && answerText) {
      const cleanedPrompt = promptText
        .replace(/\s*(nghĩa là gì|là gì|dùng để làm gì|có tác dụng gì|viết tắt của từ gì)\s*\??$/i, '')
        .replace(/\?+$/, '')
        .trim();
      if (cleanedPrompt && cleanedPrompt.length <= 42 && cleanedPrompt.toLowerCase() !== promptText.toLowerCase()) {
        const cleanAns = answerText.replace(/\.+$/, '');
        return `${cleanedPrompt} = ${cleanAns}.`;
      }
      if (answerText.length <= 80) {
        return `${answerText.replace(/\.+$/, '')}.`;
      }
    }
    return 'Bạn đã nắm vững kiến thức câu hỏi này.';
  }

  if (answerText) return `Đáp án đúng: ${answerText}`;
  if (explanationText) return explanationText;
  return 'Hãy xem phần giải thích để nhớ kỹ kiến thức nhé!';
}

export function normalizeExplanationBody(explanation, answerText) {
  const raw = String(explanation || '').trim();
  const ans = String(answerText || '').trim();
  if (!raw) return '';

  const stripPrefix = (text) => text.replace(/^đáp án đúng\s*[:：]\s*/i, '').replace(/\.+\s*$/, '').trim();

  let body = raw;
  if (ans) {
    const exactPrefix = new RegExp(`^đáp án đúng\\s*[:：]\\s*${ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\.?`, 'i');
    body = body.replace(exactPrefix, '').trim();
  }
  if (!body && /^đáp án đúng/i.test(raw)) {
    const inner = stripPrefix(raw);
    if (!ans || inner.toLowerCase() === ans.toLowerCase()) return '';
    return inner;
  }
  if (/^đáp án đúng/i.test(body)) {
    const inner = stripPrefix(body);
    if (ans && inner.toLowerCase() === ans.toLowerCase()) return '';
    body = inner;
  }
  return body;
}

/**
 * Banner phản hồi Chính xác / Chưa đúng theo phong cách Giọt Nước 3D (Hình 2).
 */
export default function AnswerFeedbackBanner({
  question = null,
  result,
  feedbackTitle = '',
  confirmedXp = 0,
  combo = 0,
  spokenLine = '',
  isSpeaking = false,
  isLastQuestion: _isLastQuestion = false,
  busy = false,
  onNext,
  xpDisabled = false,
  explainOpen: explainOpenProp,
  onExplainOpenChange,
}) {
  const [explainLocal, setExplainLocal] = useState(false);
  const { language } = useLanguage();
  const { currentUser, students } = useData() || {};
  const learnerProfile = useMemo(() => {
    const uid = String(currentUser?.id || currentUser?._id || '').trim();
    const matchedStudent = uid && Array.isArray(students)
      ? students.find((s) => String(s?.id || s?._id || '') === uid)
      : null;
    return matchedStudent
      ? { ...currentUser, ...matchedStudent, profile: matchedStudent, user: currentUser }
      : currentUser;
  }, [currentUser, students]);
  const isDewSkill = isDewSkillAccount(learnerProfile);
  const explainControlled = typeof onExplainOpenChange === 'function';
  const explainOpen = explainControlled ? Boolean(explainOpenProp) : explainLocal;
  const setExplainOpen = (next) => {
    const value = typeof next === 'function' ? next(explainOpen) : next;
    if (explainControlled) onExplainOpenChange(value);
    else setExplainLocal(value);
  };

  useQuizFeedbackBannerFade(result, question?.id, explainOpen);

  const isCorrect = Boolean(result?.correct);
  const feedbackType = !isCorrect ? 'wrong' : (combo >= 3 ? 'combo' : 'correct');

  const fallbackLine = useMemo(() => {
    if (!result || !isDewSkill || spokenLine) return '';
    return getMascotFeedbackLine(feedbackType, learnerProfile, language, 0);
  }, [result, isDewSkill, spokenLine, feedbackType, learnerProfile, language]);

  const feedbackLine = spokenLine || fallbackLine;

  if (!result) return null;

  const practiceOnly = Boolean(result.practiceOnly);
  const mascotEmotion = resolveFeedbackMascotEmotion({ isCorrect, wrongTryCount: isCorrect ? 0 : 1 });
  const conciseLine = buildConciseAnswerSummary(question, result);
  const answerText = String(result.correctAnswer?.text || '').trim();
  const detailExplanation = normalizeExplanationBody(result.explanation, answerText);
  const explainTitle = String(question?.prompt || '').replace(/\?+$/, '').trim();

  if (isDewSkill) {
    const isEn = String(language || 'vi').toLowerCase().startsWith('en');
    const correctIndex = result?.correctAnswer?.correctIndex;
    const correctKey = Number.isInteger(correctIndex) && correctIndex >= 0
      ? String.fromCharCode(65 + correctIndex)
      : (answerText || '');
    const shortExplanation = detailExplanation || (isCorrect ? conciseLine : (answerText && !Number.isInteger(correctIndex) ? '' : answerText));

    const mobileExplainSheet = explainOpen && typeof document !== 'undefined'
      ? createPortal(
        <div data-theme="dewskill" className="lg:hidden">
          <div
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs"
            onClick={() => setExplainOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isEn ? 'Quick explanation' : 'Giải thích nhanh'}
            className="dp-slide-up fixed inset-x-0 bottom-0 z-50 rounded-t-[28px] border-t border-white bg-white/95 p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <BookOpen size={16} aria-hidden="true" />
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  {isEn ? 'Quick explanation' : 'Giải thích nhanh'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExplainOpen(false)}
                aria-label={isEn ? 'Close' : 'Đóng'}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              {answerText ? (
                <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/85 px-3.5 py-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                    {isEn ? 'Correct answer' : 'Đáp án đúng'}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-950">
                    {Number.isInteger(correctIndex) && correctIndex >= 0 ? `${correctKey} · ${answerText}` : answerText}
                  </p>
                </div>
              ) : null}

              <div className="rounded-2xl border border-slate-200/75 bg-slate-50/80 px-3.5 py-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  {isEn ? 'Memory tip & explanation' : 'Mẹo nhớ & Giải thích'}
                </p>
                <p className="mt-1 text-sm font-medium leading-relaxed text-slate-700">
                  {detailExplanation || (isEn
                    ? 'Review the highlighted correct answer above to remember it for next time.'
                    : 'Ghi nhớ đáp án đúng ở trên để áp dụng nhanh cho các câu tương tự nhé!')}
                </p>
              </div>

              <button
                type="button"
                disabled={busy || isSpeaking}
                onClick={() => {
                  if (isSpeaking) return;
                  gameSounds.tap();
                  setExplainOpen(false);
                  cancelMascotSpeech();
                  onNext?.();
                }}
                className="dew-btn-droplet-primary mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                <span>{isEn ? 'Got it, continue' : 'Đã hiểu, tiếp tục'}</span>
                {!busy ? <CtaArrowBadge size="md" /> : null}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
      : null;

    const isComboState = isCorrect && combo >= 3;
    const mobileFeedbackSheet = typeof document !== 'undefined'
      ? createPortal(
        <div data-theme="dewskill" className="lg:hidden">
          <div
            data-answer-feedback={isCorrect ? 'correct' : 'incorrect'}
            className={`dew-feedback-sheet fixed inset-x-0 bottom-0 z-40 rounded-t-[28px] border-t px-4 pt-3.5 pb-[calc(14px+env(safe-area-inset-bottom))] backdrop-blur-xl ${isComboState
              ? 'border-amber-300/90 bg-gradient-to-b from-[#F7FEE7]/98 via-[#ECFCCB]/95 to-[#DCFCE7]/95 shadow-[0_-14px_38px_rgba(245,158,11,0.24)]'
              : isCorrect
                ? 'border-emerald-300/85 bg-gradient-to-b from-[#F7FEE7]/98 to-[#DCFCE7]/95 shadow-[0_-12px_36px_rgba(21,128,61,0.16)]'
                : 'border-red-300/90 bg-gradient-to-b from-[#FEF2F2]/98 to-[#FEE2E2]/95 shadow-[0_-12px_36px_rgba(185,28,28,0.14)]'
              }`}
          >
            {/* Hạt sao lấp lánh khi đạt Combo x3+ */}
            {isComboState ? (
              <div className="pointer-events-none absolute inset-x-4 -top-5 flex justify-between" aria-hidden="true">
                <Sparkles size={16} className="dp-star-burst text-amber-400" />
                <Star size={14} className="dp-star-burst fill-amber-400 text-amber-500" />
                <Sparkles size={15} className="dp-star-burst text-amber-500" />
              </div>
            ) : null}

            {/* Thanh tiêu đề trạng thái 3 chế độ (Đúng / Combo x3 / Chưa đúng) */}
            <div className="mb-2.5 flex items-center justify-between gap-2">
              {isComboState ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1 text-xs font-black tracking-wide text-white shadow-xs">
                    <Flame size={14} className="fill-amber-200 text-white" aria-hidden="true" />
                    <span>COMBO x{combo}</span>
                  </span>
                  {confirmedXp > 0 && !practiceOnly ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-gradient-to-b from-amber-300 to-amber-400 px-2.5 py-0.5 text-xs font-black text-amber-950 shadow-2xs">
                      <Zap size={12} className="fill-amber-950 text-amber-950" aria-hidden="true" />
                      <span>+{confirmedXp} XP</span>
                    </span>
                  ) : null}
                </>
              ) : isCorrect ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xs">
                      <Check size={15} strokeWidth={3} aria-hidden="true" />
                    </span>
                    <span className="text-base font-extrabold tracking-tight text-slate-900">
                      {isEn ? 'Correct!' : 'Chính xác!'}
                    </span>
                  </div>
                  {confirmedXp > 0 && !practiceOnly ? (
                    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-100/90 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                      +{confirmedXp} XP
                    </span>
                  ) : null}
                </>
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-500 text-white shadow-xs">
                    <X size={15} strokeWidth={3} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <p className="text-sm font-extrabold text-slate-900">
                      {isEn ? 'Not quite right' : 'Chưa chính xác'}
                    </p>
                    {correctKey ? (
                      <p className="text-xs font-bold text-slate-700">
                        {isEn ? `Correct answer: ${correctKey}` : `Đáp án đúng: ${correctKey}`}
                      </p>
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            {/* Hàng giữa: Hạt Nước + Bong bóng thoại kính mờ + nút loa nghe lại */}
            <div className="flex items-center gap-2.5">
              <DewSkillMascotAvatar
                size="md"
                className="!h-14 !w-14 shrink-0"
              />

              <div className="relative flex-1 rounded-2xl border border-white bg-white/94 px-3.5 py-2.5 pr-11 text-[13px] font-medium leading-snug text-slate-800 shadow-xs backdrop-blur-md">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-white bg-white/94"
                />
                <span className="relative z-[1] block font-semibold text-slate-800">
                  {feedbackLine}
                </span>
                <button
                  type="button"
                  onClick={() => speakMascot(feedbackLine, { lang: language, force: true })}
                  aria-label={isEn ? 'Replay mascot voice' : 'Nghe lại giọng đọc'}
                  className={`absolute right-2 top-2 z-[2] flex h-7 w-7 items-center justify-center rounded-full text-white transition active:scale-95 cursor-pointer ${isCorrect
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-500 hover:bg-red-600'
                    }`}
                >
                  <Volume2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Hàng dưới: 2 nút hành động chia ngang */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  gameSounds.tap();
                  setExplainOpen(true);
                }}
                aria-expanded={explainOpen}
                className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/90 bg-white/95 text-sm font-semibold text-slate-800 shadow-2xs transition active:scale-[0.98] cursor-pointer"
              >
                <BookOpen size={15} aria-hidden="true" />
                <span>{isEn ? 'Explain' : 'Giải thích'}</span>
              </button>

              <button
                type="button"
                disabled={busy || isSpeaking}
                onClick={() => {
                  if (isSpeaking) return;
                  gameSounds.tap();
                  cancelMascotSpeech();
                  onNext?.();
                }}
                className={`${isCorrect ? 'dew-btn-droplet-primary' : 'dew-btn-droplet-danger'
                  } inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold text-white transition active:scale-[0.98] cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed`}
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                <span>{isEn ? 'Continue' : 'Tiếp tục'}</span>
                {!busy ? <CtaArrowBadge size="md" /> : null}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
      : null;

    return (
      <>
        {/* Khoảng đệm dưới để đáp án cuối không bị che bởi Bottom Sheet cố định trên Mobile */}
        <div className="h-[220px] lg:hidden" aria-hidden="true" />
        {mobileFeedbackSheet}
        {mobileExplainSheet}

        {/* DESKTOP (>= 1024px): Khối phản hồi 2 cột ngang chuẩn mẫu */}
        <div className="relative mt-5 hidden lg:block">
          <div
            data-answer-feedback={isCorrect ? 'correct' : 'incorrect'}
            className={`dew-sheet-up relative overflow-hidden rounded-2xl border p-4 transition-all sm:p-5 ${isCorrect
              ? 'border-emerald-400/70 bg-gradient-to-r from-[#DCFCE7]/90 via-[#BBF7D0]/80 to-[#86EFAC]/70'
              : 'border-red-300/90 bg-gradient-to-r from-[#FCA5A5]/80 via-[#FECACA]/85 to-[#FCA5A5]/75'
              }`}
          >
            <div className="relative z-[1] flex items-center justify-between gap-4">
              {/* Bên trái: Hạt Nước hòa nền + Bong bóng thoại + Giải thích ngắn */}
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <DewSkillMascotAvatar
                  size="md"
                  className="!h-16 !w-16 shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <div className="relative inline-flex items-center gap-3 rounded-2xl border border-white bg-white/95 px-4 py-2.5 shadow-xs backdrop-blur-md">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-white bg-white/95"
                    />
                    <span className="relative z-[1] text-sm font-bold leading-snug text-slate-900">
                      {feedbackLine}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakMascot(feedbackLine, { lang: language, force: true })}
                      aria-label={isEn ? 'Replay mascot voice' : 'Nghe lại giọng đọc'}
                      title={isEn ? 'Replay voice' : 'Nghe lại'}
                      className={`relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition cursor-pointer ${isCorrect
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-red-500 hover:bg-red-600'
                        }`}
                    >
                      <Volume2 size={15} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2 text-xs leading-relaxed text-slate-900/90 sm:text-[13px]">
                    {isCorrect ? (
                      <span>{shortExplanation}</span>
                    ) : (
                      <>
                        <span>{isEn ? 'Correct answer is ' : 'Đáp án đúng là '}</span>
                        {correctKey ? (
                          <strong className="font-bold text-slate-950">{correctKey}</strong>
                        ) : null}
                        {shortExplanation ? (
                          <span>{correctKey ? ` · ${shortExplanation}` : shortExplanation}</span>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Bên phải: 2 nút xếp dọc gọn */}
              <div className="flex min-w-[132px] shrink-0 flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    gameSounds.tap();
                    setExplainOpen((prev) => !prev);
                  }}
                  aria-expanded={explainOpen}
                  className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/80 bg-white px-4 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 cursor-pointer sm:text-sm"
                >
                  <BookOpen size={14} aria-hidden="true" />
                  <span>
                    {explainOpen
                      ? (isEn ? 'Hide' : 'Ẩn giải thích')
                      : (isEn ? 'Explain' : 'Giải thích')}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy || isSpeaking}
                  onClick={() => {
                    if (isSpeaking) return;
                    gameSounds.tap();
                    cancelMascotSpeech();
                    onNext?.();
                  }}
                  className="dew-btn-droplet-primary inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed sm:text-sm"
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                  <span>{isEn ? 'Continue' : 'Tiếp tục'}</span>
                  {!busy ? <CtaArrowBadge size="md" /> : null}
                </button>
              </div>
            </div>

            {explainOpen ? (
              <div className="dp-slide-up relative z-[1] mt-4 rounded-2xl border border-white bg-white/90 p-4 text-left shadow-sm backdrop-blur-md">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                  <BookOpen size={12} aria-hidden="true" />
                  {isEn ? 'Detailed explanation' : 'Giải thích chi tiết'}
                </span>
                {explainTitle ? (
                  <h4 className="mt-2 text-sm font-black text-slate-900 sm:text-base">
                    {explainTitle.endsWith('?') || explainTitle.endsWith('？') ? explainTitle : `${explainTitle}?`}
                  </h4>
                ) : null}
                {answerText ? (
                  <p className="mt-1.5 text-sm font-extrabold text-emerald-700">
                    ✓ {isEn ? 'Correct answer:' : 'Đáp án đúng:'} {answerText}
                  </p>
                ) : null}
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-slate-600 sm:text-sm">
                  {detailExplanation || (isEn
                    ? 'No extra explanation yet. Please review the correct answer above.'
                    : 'Giáo viên chưa bổ sung giải thích chi tiết cho câu này. Bạn có thể xem đáp án đúng phía trên.')}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="relative mt-5">
      <span aria-hidden="true" className="dew-water-orb -top-2.5 right-[34%] z-20 hidden h-6 w-6 opacity-90 sm:block" />
      <span aria-hidden="true" className="dew-water-orb -bottom-2 right-[30%] z-20 hidden h-5 w-5 opacity-85 sm:block" />
      <span aria-hidden="true" className="dew-water-orb bottom-2.5 left-3 z-20 h-3.5 w-3.5 opacity-75" />
      <div
        data-answer-feedback={isCorrect ? 'correct' : 'incorrect'}
        className={`dew-sheet-up relative overflow-hidden rounded-[24px] border-2 p-5 transition-all ${isCorrect
          ? 'border-emerald-400 bg-gradient-to-r from-[#D1FAE5]/90 to-[#ECFDF5]/95 shadow-[0_14px_30px_-8px_rgba(16,185,129,0.28)]'
          : 'border-rose-300 bg-rose-50/95 shadow-[0_14px_28px_-10px_rgba(244,63,94,0.2)]'
          }`}
      >
        <div className="relative z-[1] flex flex-col items-center justify-between gap-4 sm:flex-row">
          {/* Trái: Mascot 3D ăn mừng + tiêu đề + giải thích ngắn + pill XP */}
          <div className="flex w-full min-w-0 flex-1 flex-col items-center gap-3.5 text-center sm:flex-row sm:items-center sm:text-left">
            <div className="relative flex h-20 w-24 shrink-0 items-center justify-center sm:h-24 sm:w-24">
              {isCorrect ? (
                <>
                  <Star size={13} className="dp-star-burst pointer-events-none absolute left-0 top-1 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <Star size={11} className="dp-star-burst pointer-events-none absolute right-1 top-0 fill-amber-300 text-amber-400" aria-hidden="true" />
                  <Sparkles size={12} className="dp-star-burst pointer-events-none absolute bottom-1 left-1 text-amber-400" aria-hidden="true" />
                </>
              ) : null}
              <MascotEmotion
                emotion={mascotEmotion}
                size={84}
                className={`relative z-[1] ${isCorrect ? 'dew-mascot-happy' : ''}`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${isCorrect ? 'bg-emerald-500 text-white shadow-xs' : 'bg-rose-500 text-white shadow-xs'
                    }`}
                  aria-hidden="true"
                >
                  {isCorrect ? <Check size={14} strokeWidth={2} /> : <X size={14} strokeWidth={2} />}
                </span>
                <h3 className={`text-lg font-extrabold tracking-tight sm:text-xl ${isCorrect ? 'text-emerald-800' : 'text-rose-700'}`}>
                  {isCorrect ? 'Chính xác!' : 'Chưa chính xác'}
                </h3>
                {!isCorrect && !practiceOnly && !xpDisabled && result.wrongPenaltyXp > 0 ? (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-rose-200 bg-white/90 px-2.5 py-0.5 text-xs font-extrabold text-rose-600">
                    <Zap size={11} className="fill-rose-400 text-rose-500" aria-hidden="true" />
                    −{result.wrongPenaltyXp} XP
                  </span>
                ) : null}
              </div>
              {!isCorrect && !practiceOnly && !xpDisabled && result.wrongPenaltyXp > 0 ? (
                <DewXpDeltaBadge delta={result.wrongPenaltyXp} kind="loss" className="absolute right-6 top-3 z-20" />
              ) : null}

              <p className="mt-1 text-sm font-semibold leading-snug text-slate-700">
                {conciseLine}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                {practiceOnly ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-extrabold text-sky-800">
                    Ôn lại · không đổi XP
                  </span>
                ) : isCorrect ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-gradient-to-r from-[#FEF3C7] via-[#FDE68A] to-[#FEF3C7] px-3 py-1 text-xs font-extrabold text-amber-900 shadow-2xs">
                    <Zap size={12} className="fill-amber-500 text-amber-600" aria-hidden="true" />
                    <span>{confirmedXp > 0 ? `+${confirmedXp} XP` : (feedbackTitle || 'Ôn tập · 0 XP')}</span>
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Phải: 2 nút xếp dọc gọn */}
          <div className="flex w-full shrink-0 flex-row gap-2 sm:w-36 sm:flex-col">
            <button
              type="button"
              onClick={() => {
                gameSounds.tap();
                setExplainOpen((prev) => !prev);
              }}
              aria-expanded={explainOpen}
              className={dewClass(
                'dew-btn-white inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer sm:w-36 sm:text-sm',
                'inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer sm:w-36 sm:text-sm',
              )}
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>{explainOpen ? 'Ẩn giải thích' : (isCorrect ? 'Giải thích' : 'Xem gợi ý')}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                gameSounds.tap();
                onNext?.();
              }}
              className={dewClass(
                'dew-btn-primary inline-flex w-full items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-60 sm:w-36 sm:text-sm',
                'inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2.5 text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60 sm:w-36 sm:text-sm',
              )}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : null}
              <span>Tiếp tục</span>
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Khung giải thích chi tiết mở rộng */}
        {explainOpen ? (
          <div className="dp-slide-up relative z-[1] mt-4 rounded-2xl border border-white bg-white/88 p-4 text-left shadow-sm backdrop-blur-md">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
              <BookOpen size={12} aria-hidden="true" />
              Giải thích chi tiết
            </span>
            {explainTitle ? (
              <h4 className="mt-2 text-sm font-black text-slate-900 sm:text-base">
                {explainTitle.endsWith('?') || explainTitle.endsWith('？') ? explainTitle : `${explainTitle}?`}
              </h4>
            ) : null}
            {answerText ? (
              <p className="mt-1.5 text-sm font-extrabold text-emerald-700">
                ✓ Đáp án đúng: {answerText}
              </p>
            ) : null}
            <p className="mt-1.5 text-xs font-medium leading-relaxed text-slate-600 sm:text-sm">
              {detailExplanation || 'Giáo viên chưa bổ sung giải thích chi tiết cho câu này. Bạn có thể xem đáp án đúng phía trên.'}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
