import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Loader2,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import ShareAchievementModal, { ShareTriggerButton } from '../ShareAchievementModal';
import { buildPlacementShareData } from '../../../../../shared/dailyPractice/shareAchievement.mjs';
import { computeKnowledgeAssessmentResult } from '../../../../../shared/dailyPractice/completedSubjects.mjs';
import { getDewSkillThemeAttr } from '../../../utils/dewskillTheme';

const STORAGE_PREFIX = 'dewskill_knowledge_assessment_v2';

export function readPlacementResult(studentId) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}:${studentId || 'guest'}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function savePlacementResult(studentId, result) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}:${studentId || 'guest'}`, JSON.stringify(result));
  } catch {
    /* ignore */
  }
}

export function computePlacementRecommendation(answers, topics = [], questions = []) {
  return computeKnowledgeAssessmentResult(questions, answers, topics);
}

/**
 * Modal Đánh giá kiến thức qua những môn đã học:
 * 1. Chỉ mở khi học viên đã đăng ký và hoàn thành ít nhất 1 môn học.
 * 2. Chọn 1 hoặc nhiều môn đã hoàn thành -> Bắt đầu kiểm tra câu hỏi thực tế của môn đó.
 * 3. Nộp bài -> AI đánh giá năng lực chi tiết (điểm mạnh, lỗ hổng kiến thức, gợi ý ôn tập).
 */
export default function PlacementTestModal({
  open,
  onClose,
  studentId,
  completedSubjects = [],
  topics: _topics = [],
  onApplied,
}) {
  const safeCompleted = useMemo(
    () => (Array.isArray(completedSubjects) ? completedSubjects.filter((s) => s?.id && s?.name) : []),
    [completedSubjects],
  );
  const existing = useMemo(() => readPlacementResult(studentId), [studentId, open]);

  const [stage, setStage] = useState('select'); // 'select' | 'quiz' | 'result'
  const [selectedIds, setSelectedIds] = useState([]);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [questions, setQuestions] = useState([]);
  const [testedSubjects, setTestedSubjects] = useState([]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStage('select');
    setQuizError('');
    setAiError('');
    setAnswers({});
    setQuestions([]);
    setStep(0);
    setResult(null);
    if (safeCompleted.length > 0) {
      setSelectedIds([safeCompleted[0].id]);
    } else {
      setSelectedIds([]);
    }
  }, [open, safeCompleted]);

  if (!open || safeCompleted.length === 0) return null;

  const toggleSubject = (id) => {
    setQuizError('');
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const selectAllSubjects = () => {
    setQuizError('');
    const allIds = safeCompleted.map((s) => s.id);
    setSelectedIds((prev) => (prev.length === allIds.length ? [allIds[0]] : allIds));
  };

  const startAssessment = async () => {
    if (!selectedIds.length || loadingQuiz) return;
    setLoadingQuiz(true);
    setQuizError('');
    try {
      const payload = await dailyPracticeApi.student.knowledgeAssessmentQuestions({
        topicIds: selectedIds,
        count: 10,
      });
      const loadedQuestions = Array.isArray(payload?.questions) ? payload.questions : [];
      if (!loadedQuestions.length) {
        setQuizError('Môn học đã chọn hiện chưa có câu hỏi đánh giá. Vui lòng thử môn khác.');
        return;
      }
      const chosen = Array.isArray(payload?.selectedSubjects) && payload.selectedSubjects.length
        ? payload.selectedSubjects
        : safeCompleted.filter((s) => selectedIds.includes(s.id));
      setQuestions(loadedQuestions);
      setTestedSubjects(chosen);
      setAnswers({});
      setStep(0);
      setResult(null);
      setAiError('');
      setStage('quiz');
    } catch (err) {
      setQuizError(err?.message || 'Không tải được bộ câu hỏi đánh giá cho môn đã chọn.');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const current = questions[step] || null;
  const answeredCount = Object.keys(answers).length;

  const choose = (optIndex) => {
    if (!current) return;
    const next = { ...answers, [current.id]: optIndex };
    setAnswers(next);
    if (step < questions.length - 1) {
      setTimeout(() => setStep((s) => Math.min(questions.length - 1, s + 1)), 180);
    }
  };

  const requestAiEvaluation = async (computed) => {
    setAiLoading(true);
    setAiError('');
    try {
      const advice = await dailyPracticeApi.student.placementAdvice({
        mode: 'knowledge_assessment',
        selectedSubjects: computed.subjectNames || [],
        score: computed.score,
        total: computed.total,
        bySkill: (computed.bySkill || []).map(({ skill, correct, total }) => ({ skill, correct, total })),
        wrongTopics: computed.wrongTopics || [],
        topics: safeCompleted.map((s) => s.name),
      });
      if (!advice?.summary) throw new Error('empty');
      const next = { ...computed, ai: advice };
      savePlacementResult(studentId, next);
      setResult(next);
      onApplied?.(next);
    } catch (err) {
      setAiError(err?.message && err.message !== 'empty'
        ? err.message
        : 'AI đang bận, chưa phân tích chi tiết được lúc này. Kết quả điểm vẫn đã được lưu.');
    } finally {
      setAiLoading(false);
    }
  };

  const finish = () => {
    const computed = {
      ...computeKnowledgeAssessmentResult(questions, answers, testedSubjects),
      savedAnswers: answers,
      wrongReview: questions
        .filter((q) => answers[q.id] !== q.answer)
        .map((q) => ({
          id: q.id,
          skill: q.skill,
          question: q.question,
          yourAnswer: q.options?.[answers[q.id]] || '',
          correctAnswer: q.options?.[q.answer] || '',
          tip: q.tip || '',
        })),
    };
    savePlacementResult(studentId, computed);
    setResult(computed);
    setStage('result');
    onApplied?.(computed);
    requestAiEvaluation(computed);
  };

  const activeResult = result || existing;
  const ai = stage === 'result' ? activeResult?.ai : null;
  const allSelected = safeCompleted.length > 1 && selectedIds.length === safeCompleted.length;

  return createPortal(
    <div
      data-theme={getDewSkillThemeAttr()}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/65 p-2 sm:p-5 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Đánh giá kiến thức đã học"
        className="dew-modal relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
      >
        {aiLoading && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-white/88 p-6 text-center backdrop-blur-xs select-none"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0FDF4] text-[#16A34A] ring-1 ring-[#BBF7D0] shadow-sm">
              <Loader2 size={28} className="animate-spin" />
            </span>
            <p className="mt-4 text-base font-black text-slate-900">AI đang đánh giá năng lực...</p>
            <p className="mt-1 max-w-xs text-xs font-medium text-slate-500">
              Hệ thống đang phân tích bài làm theo từng phần kiến thức bạn đã học.
            </p>
          </div>
        )}

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 border-b border-slate-100 bg-gradient-to-r from-[#F0FDF4] via-white to-[#F0F9FF] px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-sm">
              <GraduationCap size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-sm font-black leading-snug text-slate-900 sm:truncate sm:text-base">
                Đánh giá kiến thức qua những môn đã học
              </h2>
              <p className="text-[11px] font-medium text-slate-500 sm:text-xs">
                Chọn môn đã hoàn thành để kiểm tra và nhận AI đánh giá năng lực
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={aiLoading || loadingQuiz}
            onClick={onClose}
            aria-label="Đóng"
            className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer !shadow-none"
          >
            Đóng
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {stage === 'select' ? (
            <div className="space-y-4 py-1">
              <div className="text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4ADE80] to-[#16A34A] text-white shadow-md">
                  <Target size={24} aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-base font-black leading-snug text-slate-900 sm:text-lg">
                  Chọn môn đã hoàn thành để kiểm tra kiến thức
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs font-medium leading-relaxed text-slate-500 sm:text-sm">
                  Hệ thống sẽ chọn bộ câu hỏi trọng tâm từ chính môn bạn đã học, chấm điểm tức thì và để AI phân tích năng lực chi tiết.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Môn đã hoàn thành ({safeCompleted.length})
                  </p>
                  {safeCompleted.length > 1 ? (
                    <button
                      type="button"
                      onClick={selectAllSubjects}
                      className="text-xs font-bold text-[#16A34A] hover:text-[#15803D] cursor-pointer !shadow-none"
                    >
                      {allSelected ? 'Chỉ chọn 1 môn' : `Chọn tất cả (${safeCompleted.length} môn)`}
                    </button>
                  ) : null}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {safeCompleted.map((subj) => {
                    const checked = selectedIds.includes(subj.id);
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => toggleSubject(subj.id)}
                        className={`flex items-center justify-between gap-2.5 rounded-2xl border-2 px-3.5 py-3 text-left transition cursor-pointer !shadow-none ${
                          checked
                            ? 'border-[#22C55E] bg-[#F0FDF4] text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-[#86EFAC] hover:bg-[#F7FEE7]/60'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                              checked ? 'bg-[#16A34A] text-white' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <BookOpen size={15} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-black text-slate-900 sm:text-[13px]">{subj.name}</p>
                            <p className="text-[11px] font-semibold text-[#15803D]">
                              Hoàn thành {subj.completedUnits}/{subj.totalUnits} chặng
                            </p>
                          </div>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            checked
                              ? 'border-[#16A34A] bg-[#16A34A] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked ? <Check size={12} strokeWidth={3} /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mx-auto grid max-w-md grid-cols-3 gap-1.5 text-[11px] font-bold text-slate-700 sm:gap-2 sm:text-xs">
                <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-[#F0FDF4] px-1.5 py-2 text-[#15803D] sm:flex-row sm:gap-1.5 sm:px-2 sm:py-2.5">
                  <Clock size={14} className="shrink-0" aria-hidden="true" /> ~3 phút
                </div>
                <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-[#F0F9FF] px-1.5 py-2 text-[#0284C7] sm:flex-row sm:gap-1.5 sm:px-2 sm:py-2.5">
                  <FileText size={14} className="shrink-0" aria-hidden="true" /> 10 câu thực tế
                </div>
                <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-violet-50 px-1.5 py-2 text-violet-700 sm:flex-row sm:gap-1.5 sm:px-2 sm:py-2.5">
                  <Sparkles size={14} className="shrink-0" aria-hidden="true" /> AI đánh giá
                </div>
              </div>

              {quizError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700">
                  {quizError}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer !shadow-none"
                >
                  Để sau
                </button>
                {existing ? (
                  <button
                    type="button"
                    onClick={() => {
                      setResult(existing);
                      setStage('result');
                    }}
                    className="rounded-full border border-sky-200 bg-[#F0F9FF] px-4 py-2.5 text-xs font-bold text-[#0284C7] hover:bg-sky-100 cursor-pointer !shadow-none"
                  >
                    Xem kết quả gần nhất
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={!selectedIds.length || loadingQuiz}
                  onClick={startAssessment}
                  className="dew-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  {loadingQuiz ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  <span>{loadingQuiz ? 'Đang tạo bài kiểm tra...' : 'Bắt đầu kiểm tra'}</span>
                </button>
              </div>
            </div>
          ) : stage === 'result' && activeResult ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#BBF7D0] bg-gradient-to-br from-[#F0FDF4] to-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-[#15803D]">
                      Kết quả đánh giá kiến thức đã học
                    </p>
                    <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
                      {activeResult.score}/{activeResult.total} câu đúng
                      <span className="ml-2 text-base font-bold text-[#16A34A]">
                        ({activeResult.percent ?? Math.round((activeResult.score / Math.max(1, activeResult.total)) * 100)}%)
                      </span>
                    </p>
                  </div>
                  <span className="rounded-full bg-[#16A34A] px-3 py-1 text-xs font-black text-white">
                    {ai?.levelLabel || activeResult.recommendedLevel}
                  </span>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-1 text-sm text-slate-700">
                  <BookOpen size={15} className="shrink-0 text-[#16A34A]" aria-hidden="true" />
                  <span>Môn đã kiểm tra:</span>
                  <strong className="text-[#15803D]">
                    {activeResult.subjectLabel || activeResult.matchedTopicName}
                  </strong>
                </p>
              </div>

              {aiLoading ? (
                <div className="flex items-center gap-2.5 rounded-2xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-sm font-semibold text-violet-800">
                  <Loader2 size={16} className="animate-spin shrink-0" />
                  AI đang phân tích năng lực kiến thức của bạn...
                </div>
              ) : ai ? (
                <div className="space-y-3 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-[#F0FDF4] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-violet-700">
                      <Sparkles size={14} /> AI Đánh giá năng lực
                    </p>
                    {ai.levelLabel ? (
                      <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-black text-white">
                        {ai.levelLabel}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm font-medium leading-relaxed text-slate-700">{ai.summary}</p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {ai.strengths?.length ? (
                      <div className="rounded-xl border border-[#BBF7D0] bg-white/90 p-3">
                        <p className="text-[11px] font-black uppercase tracking-wider text-[#15803D]">Điểm mạnh</p>
                        <ul className="mt-1.5 space-y-1 text-xs font-medium text-slate-700">
                          {ai.strengths.map((s) => (
                            <li key={s} className="flex items-start gap-1.5">
                              <Check size={13} className="mt-0.5 shrink-0 text-[#16A34A]" aria-hidden="true" />
                              <span>{s}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {ai.focus?.length ? (
                      <div className="rounded-xl border border-amber-100 bg-white/90 p-3">
                        <p className="text-[11px] font-black uppercase tracking-wider text-amber-700">Cần củng cố</p>
                        <ul className="mt-1.5 space-y-1 text-xs font-medium text-slate-700">
                          {ai.focus.map((s) => (
                            <li key={s} className="flex items-start gap-1.5">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                              <span>{s}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                  {ai.plan?.length ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Đề xuất ôn tập &amp; nâng cao
                      </p>
                      {ai.plan.map((p, i) => (
                        <div key={`${p.title}-${i}`} className="flex gap-2.5 rounded-xl bg-white/90 px-3 py-2 ring-1 ring-slate-100">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-[11px] font-black text-white">
                            {i + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-800">{p.title}</p>
                            {p.detail ? <p className="text-xs text-slate-600">{p.detail}</p> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600">
                  <span>{aiError || 'Nhận AI đánh giá năng lực chi tiết cho bài kiểm tra này.'}</span>
                  <button
                    type="button"
                    onClick={() => requestAiEvaluation(activeResult)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 cursor-pointer"
                  >
                    <Sparkles size={13} /> {aiError ? 'Thử lại' : 'AI đánh giá năng lực'}
                  </button>
                </div>
              )}

              {(activeResult.bySkill || []).length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Mức độ nắm vững theo từng phần
                  </h3>
                  {activeResult.bySkill.map((row) => (
                    <div key={row.skill} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800">
                        <span className="truncate">{row.skill}</span>
                        <span className="shrink-0 tabular-nums text-[#15803D]">
                          {row.correct}/{row.total} ({row.percent}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#4ADE80] to-[#16A34A] transition-all"
                          style={{ width: `${Math.max(8, row.percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {Array.isArray(activeResult.wrongReview) && activeResult.wrongReview.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-amber-700">
                    Câu cần xem lại ({activeResult.wrongReview.length})
                  </h3>
                  <div className="space-y-2">
                    {activeResult.wrongReview.slice(0, 5).map((item) => (
                      <div key={item.id} className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3 text-xs">
                        <p className="font-bold text-slate-900">{item.question}</p>
                        <p className="mt-1 font-semibold text-[#15803D]">Đáp án đúng: {item.correctAnswer}</p>
                        {item.tip ? <p className="mt-0.5 text-slate-600">{item.tip}</p> : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => setStage('select')}
                    className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer !shadow-none"
                  >
                    <RotateCcw size={14} /> Chọn môn khác / Làm lại
                  </button>
                  <ShareTriggerButton
                    onClick={() => setShareOpen(true)}
                    label="SHARE"
                    className="!rounded-full !py-2.5"
                  />
                </div>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => {
                    onApplied?.(activeResult);
                    onClose();
                  }}
                  className="dew-btn-primary inline-flex w-full sm:w-auto items-center justify-center gap-1.5 whitespace-nowrap px-5 py-2.5 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 size={15} /> {aiLoading ? 'Đang phân tích...' : 'Hoàn tất đánh giá'}
                </button>
              </div>
              <ShareAchievementModal
                open={shareOpen}
                onClose={() => setShareOpen(false)}
                data={buildPlacementShareData(activeResult)}
              />
            </div>
          ) : current ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-500">
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-[#F0FDF4] px-2.5 py-1 text-[#15803D]">
                  <Sparkles size={13} className="shrink-0" />
                  <span className="truncate">{current.skill}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  Câu {step + 1} / {questions.length}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#22C55E] transition-all"
                  style={{ width: `${Math.round(((step + 1) / Math.max(1, questions.length)) * 100)}%` }}
                />
              </div>

              <h3 className="text-base font-black leading-snug text-slate-900">
                {current.question}
              </h3>

              <div className="space-y-2.5">
                {(current.options || []).map((opt, idx) => {
                  const picked = answers[current.id] === idx;
                  return (
                    <button
                      key={`${current.id}-${idx}`}
                      type="button"
                      onClick={() => choose(idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition cursor-pointer !shadow-none ${
                        picked
                          ? 'border-[#22C55E] bg-[#F0FDF4] text-[#14532D]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-[#86EFAC] hover:bg-slate-50'
                      }`}
                    >
                      <span>{String.fromCharCode(65 + idx)}. {opt}</span>
                      {picked && <CheckCircle2 size={18} className="shrink-0 text-[#16A34A]" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={step === 0}
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  className="rounded-full border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 disabled:opacity-40 cursor-pointer !shadow-none"
                >
                  Câu trước
                </button>
                <div className="flex items-center gap-2">
                  {step < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setStep((s) => Math.min(questions.length - 1, s + 1))}
                      className="rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Câu tiếp
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={answeredCount < questions.length}
                      onClick={finish}
                      className="dew-btn-primary px-4 py-2 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                    >
                      Nộp bài &amp; AI đánh giá ({answeredCount}/{questions.length})
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
