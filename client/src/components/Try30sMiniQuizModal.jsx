import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, X, XCircle, Zap } from 'lucide-react';
import {
  TRY_DEMO_PENDING_XP_KEY,
  TRY_DEMO_QUESTIONS,
  evaluateTryDemoAnswer,
  summarizeTryDemoSession,
} from '../../../shared/dailyPractice/tryDemoQuestions.mjs';
import Mascot from './student/dailyPractice/Mascot';
import { gameSounds } from '../utils/sound';
import { triggerDewHaptic } from '../utils/dewHaptics';

export default function Try30sMiniQuizModal({
  open = false,
  onClose,
  onCompleteToRegister,
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(-1);
  const [feedback, setFeedback] = useState(null);
  const [results, setResults] = useState([]);
  const [finishedSummary, setFinishedSummary] = useState(null);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    setSelectedOption(-1);
    setFeedback(null);
    setResults([]);
    setFinishedSummary(null);
  }, [open]);

  if (!open) return null;

  const currentQ = TRY_DEMO_QUESTIONS[stepIndex] || TRY_DEMO_QUESTIONS[0];
  const progressPct = finishedSummary
    ? 100
    : Math.round(((stepIndex + (feedback ? 1 : 0)) / TRY_DEMO_QUESTIONS.length) * 100);
  const runningXp = results.reduce((sum, r) => sum + (Number(r?.xpEarned) || 0), 0);

  const handleChooseOption = (idx) => {
    if (feedback || !currentQ) return;
    setSelectedOption(idx);
    const evaluation = evaluateTryDemoAnswer(currentQ.id, idx);
    setFeedback(evaluation);
    setResults((prev) => [...prev, { questionId: currentQ.id, ...evaluation }]);
    if (evaluation.correct) {
      gameSounds.correct();
      triggerDewHaptic('correct');
    } else {
      gameSounds.wrong();
      triggerDewHaptic('wrong');
    }
  };

  const handleNext = () => {
    gameSounds.tap();
    if (stepIndex + 1 < TRY_DEMO_QUESTIONS.length) {
      setStepIndex((prev) => prev + 1);
      setSelectedOption(-1);
      setFeedback(null);
      return;
    }
    const summary = summarizeTryDemoSession(results);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TRY_DEMO_PENDING_XP_KEY, String(summary.earnedXp));
      }
    } catch { /* ignore storage errors */ }
    setFinishedSummary(summary);
    gameSounds.win();
    triggerDewHaptic('complete');
  };

  const mascotMood = finishedSummary
    ? 'celebrate'
    : feedback
      ? (feedback.correct ? 'correct' : 'incorrect')
      : 'idle';

  return (
    <div
      className="fixed inset-0 z-[9500] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="try-30s-title"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-[28px] border border-emerald-200/80 bg-white text-slate-900 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50 via-white to-sky-50 px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Sparkles size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 id="try-30s-title" className="truncate text-sm font-black text-slate-900">
                Học thử nhanh 30 giây
              </h3>
              <p className="text-[11px] font-semibold text-emerald-700">
                Không cần đăng nhập · Tích XP mang theo vào tài khoản
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-800 tabular-nums">
              <Zap size={12} className="fill-amber-500 text-amber-600" aria-hidden="true" />
              +{runningXp} XP
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng học thử 30 giây"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full bg-slate-100">
          <div
            className="h-full rounded-r-full bg-red-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {finishedSummary ? (
          <div className="space-y-4 p-6 text-center">
            <div className="flex justify-center">
              <Mascot mood="celebrate" size={96} />
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700">
              <Sparkles size={13} aria-hidden="true" />
              <span>{finishedSummary.badgeLabel}</span>
            </div>
            <div>
              <h4 className="text-xl font-black text-slate-900">
                Bạn vừa nhận +{finishedSummary.earnedXp} XP khởi động!
              </h4>
              <p className="mt-1.5 text-xs sm:text-sm font-medium leading-relaxed text-slate-600">
                {finishedSummary.encouragement}
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  gameSounds.tap();
                  onCompleteToRegister?.(finishedSummary);
                }}
                className="dew-btn-primary inline-flex w-full items-center justify-center gap-2 py-3 text-sm font-extrabold text-white cursor-pointer"
              >
                <span>{`Lưu +${finishedSummary.earnedXp} XP & tạo tài khoản miễn phí`}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex w-full items-center justify-center rounded-full py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                Để sau
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="shrink-0">
                <Mascot mood={mascotMood} size={64} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                  <span>{currentQ.category}</span>
                  <span className="tabular-nums text-emerald-700">
                    Câu {stepIndex + 1}/{TRY_DEMO_QUESTIONS.length}
                  </span>
                </div>
                <p className="mt-1 text-sm sm:text-[15px] font-extrabold leading-snug text-slate-900">
                  {currentQ.prompt}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {currentQ.options.map((opt, idx) => {
                const isPicked = selectedOption === idx;
                const isCorrectOpt = Boolean(feedback && idx === feedback.correctIndex);
                const isWrongPicked = Boolean(feedback && isPicked && !feedback.correct);
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => handleChooseOption(idx)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left text-sm font-bold transition cursor-pointer disabled:cursor-default ${
                      isCorrectOpt
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500/60 dark:bg-emerald-500/20 dark:text-emerald-100'
                        : isWrongPicked
                          ? 'border-rose-400 bg-rose-50 text-rose-900'
                          : feedback
                            ? 'border-slate-100 bg-slate-50/70 text-slate-400'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-400 hover:bg-emerald-50/40'
                    }`}
                  >
                    <span className="min-w-0 flex-1">{opt}</span>
                    {isCorrectOpt ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600" /> : null}
                    {isWrongPicked ? <XCircle size={18} className="shrink-0 text-rose-500" /> : null}
                  </button>
                );
              })}
            </div>

            {feedback ? (
              <div className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                feedback.correct
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
              >
                <div className="flex items-center justify-between gap-2 font-black">
                  <span>{feedback.correct ? 'Chính xác! Làm tốt lắm!' : 'Suýt nữa thì đúng rồi!'}</span>
                  {feedback.xpEarned > 0 ? (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-black text-white">
                      +{feedback.xpEarned} XP
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 font-medium">{feedback.explanation}</p>
                <button
                  type="button"
                  onClick={handleNext}
                  className="dew-btn-primary mt-3 inline-flex w-full items-center justify-center gap-1.5 py-2.5 text-sm font-extrabold text-white cursor-pointer"
                >
                  <span>{stepIndex + 1 < TRY_DEMO_QUESTIONS.length ? 'Câu tiếp theo' : 'Xem tổng kết XP'}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
