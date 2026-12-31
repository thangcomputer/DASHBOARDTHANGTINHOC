import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FastForward,
  FileText,
  HelpCircle,
  Lightbulb,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { buildMediaDownloadUrl, resolveMediaUrl } from '../../../services/api';
import dailyPracticeApi, { emitDailyPracticeStats } from '../../../services/dailyPracticeApi';
import { dewClass, getGiaSuTinHoc24hThemeAttr } from '../../../utils/giaSuTinHoc24hTheme';
import { gameSounds } from '../../../utils/sound';
import Mascot from './Mascot';

const MODE_BADGE = {
  auto: { label: 'Tự khớp nhanh', icon: Zap, cls: 'border-sky-200 bg-sky-50 text-sky-700' },
  ai: { label: 'AI chấm bài', icon: Bot, cls: 'border-violet-200 bg-violet-50 text-violet-700' },
  hybrid: { label: 'Tự khớp + AI chấm', icon: Sparkles, cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
};

/**
 * Khối làm Đề bài tập tự nhập đáp án (Tự khớp / AI chấm) trong mỗi Hạt nước GiaSuTinHoc24h.
 * Hỗ trợ:
 * - Gợi ý từng bài -> sau khi xem gợi ý, nút chuyển thành "Bỏ qua làm sau" để chuyển sang bài tiếp theo.
 * - Cho phép bấm "Qua chặng" kể cả khi còn bài chưa làm xong, kèm popup thông báo số câu chưa làm,
 *   nút "Làm lại" và nút "Bỏ qua, đến phần mới".
 */
export default function DropletExercisesPanel({
  unitId,
  nodeKey,
  exercises = [],
  passedExercises = [],
  skippedExercises = [],
  onExercisePassed,
  onAdvanceStage,
  onCloseWorkspace,
  advanceStageLabel = 'Qua chủ đề',
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [answersById, setAnswersById] = useState({});
  const [resultsById, setResultsById] = useState({});
  const [submittingId, setSubmittingId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [hintRevealedById, setHintRevealedById] = useState({});
  const [hintTextById, setHintTextById] = useState({});
  const [loadingHintId, setLoadingHintId] = useState('');
  const [skippedLaterById, setSkippedLaterById] = useState({});
  const [stageConfirmOpen, setStageConfirmOpen] = useState(false);
  const [skippingStage, setSkippingStage] = useState(false);

  const list = Array.isArray(exercises) ? exercises : [];
  const passedSet = new Set(Array.isArray(passedExercises) ? passedExercises : []);
  const serverSkippedSet = new Set(Array.isArray(skippedExercises) ? skippedExercises : []);

  useEffect(() => {
    setActiveIdx((prev) => (prev >= list.length ? 0 : prev));
  }, [list.length]);

  useEffect(() => {
    setStageConfirmOpen(false);
    setErrorMsg('');
    const pSet = new Set(Array.isArray(passedExercises) ? passedExercises : []);
    const firstPendingIdx = list.findIndex((item) => !(item?.passed || (nodeKey && item?.id && pSet.has(`${nodeKey}:${item.id}`))));
    setActiveIdx(firstPendingIdx >= 0 ? firstPendingIdx : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, nodeKey]);

  if (!list.length) return null;

  const isItemPassed = (item) => Boolean(
    item?.passed || (nodeKey && item?.id && passedSet.has(`${nodeKey}:${item.id}`)),
  );
  const isItemSkipped = (item) => {
    if (isItemPassed(item)) return false;
    const id = String(item?.id || '');
    return Boolean(
      item?.skipped
      || skippedLaterById[id]
      || (nodeKey && id && serverSkippedSet.has(`${nodeKey}:${id}`)),
    );
  };

  const doneCount = list.filter(isItemPassed).length;
  const unfinishedEntries = list
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => !isItemPassed(item));
  const unfinishedCount = unfinishedEntries.length;
  const unfinishedLabels = unfinishedEntries.map(({ idx }) => `Bài ${idx + 1}`).join(', ');

  const current = list[activeIdx] || list[0];
  const exId = String(current?.id || '');
  const isPassed = isItemPassed(current);
  const modeMeta = MODE_BADGE[current?.gradingMode] || MODE_BADGE.hybrid;
  const ModeIcon = modeMeta.icon;
  const currentAnswer = answersById[exId] ?? '';
  const currentResult = resultsById[exId] || null;
  const submitting = submittingId === exId;
  const hintRevealed = Boolean(hintRevealedById[exId]);
  const loadingHint = loadingHintId === exId;
  const revealedHintText = hintTextById[exId] || current?.hint || '';

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!unitId || !nodeKey || !exId || submitting) return;
    if (!String(currentAnswer || '').trim()) {
      setErrorMsg('Hãy nhập đáp án của bạn trước khi kiểm tra nhé.');
      return;
    }
    setSubmittingId(exId);
    setErrorMsg('');
    try {
      const res = await dailyPracticeApi.student.submitExercise(unitId, nodeKey, exId, currentAnswer);
      setResultsById((prev) => ({ ...prev, [exId]: res }));
      if (typeof res?.profileXp === 'number') {
        emitDailyPracticeStats({ xpTotal: res.profileXp });
      }
      if (res?.correct) {
        gameSounds.win();
        setSkippedLaterById((prev) => {
          if (!prev[exId]) return prev;
          const next = { ...prev };
          delete next[exId];
          return next;
        });
        onExercisePassed?.(res);
      } else {
        gameSounds.wrong();
        if (res?.hint) {
          setHintTextById((prev) => ({ ...prev, [exId]: res.hint }));
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Chưa chấm được đáp án, vui lòng thử lại.');
    } finally {
      setSubmittingId('');
    }
  };

  const handleRevealHint = async () => {
    if (!exId || loadingHint) return;
    gameSounds.hint();
    setErrorMsg('');
    const existingHint = String(hintTextById[exId] || current?.hint || '').trim();
    if (existingHint) {
      setHintTextById((prev) => ({ ...prev, [exId]: existingHint }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
      return;
    }
    if (!unitId || !nodeKey) {
      setHintTextById((prev) => ({
        ...prev,
        [exId]: 'Hãy đọc kỹ yêu cầu đề bài và nhập ngắn gọn đúng tổ hợp phím, công thức hoặc từ khóa chính.',
      }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
      return;
    }
    setLoadingHintId(exId);
    try {
      const res = await dailyPracticeApi.student.getExerciseHint(unitId, nodeKey, exId);
      const text = String(res?.hint || '').trim()
        || 'Hãy đọc kỹ yêu cầu đề bài và nhập ngắn gọn đúng tổ hợp phím, công thức hoặc từ khóa chính.';
      setHintTextById((prev) => ({ ...prev, [exId]: text }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
    } catch {
      setHintTextById((prev) => ({
        ...prev,
        [exId]: 'Hãy đọc kỹ yêu cầu đề bài và nhập ngắn gọn đúng tổ hợp phím, công thức hoặc từ khóa chính.',
      }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
    } finally {
      setLoadingHintId('');
    }
  };

  const handleSkipForLater = () => {
    gameSounds.tap();
    setErrorMsg('');
    const nextSkippedMap = { ...skippedLaterById, [exId]: true };
    setSkippedLaterById(nextSkippedMap);

    // Tìm bài tiếp theo chưa hoàn thành phía sau bài hiện tại
    const nextAfter = list.findIndex((item, idx) => idx > activeIdx && !isItemPassed(item));
    if (nextAfter >= 0) {
      setActiveIdx(nextAfter);
      return;
    }
    // Nếu đang ở bài cuối, kiểm tra xem còn bài nào phía trước chưa làm & chưa bấm bỏ qua
    const nextUnvisitedBefore = list.findIndex((item, idx) => (
      idx < activeIdx && !isItemPassed(item) && !nextSkippedMap[String(item?.id || '')]
    ));
    if (nextUnvisitedBefore >= 0) {
      setActiveIdx(nextUnvisitedBefore);
      return;
    }
    // Nếu còn bất kỳ bài nào khác phía sau thì chuyển tiếp, còn đã đi hết các bài thì mở popup qua chặng
    if (activeIdx + 1 < list.length) {
      setActiveIdx(activeIdx + 1);
      return;
    }
    if (unfinishedCount > 0 && onAdvanceStage) {
      setStageConfirmOpen(true);
    }
  };

  const handleClickAdvanceStage = () => {
    gameSounds.tap();
    if (unfinishedCount === 0) {
      onAdvanceStage?.();
      return;
    }
    setStageConfirmOpen(true);
  };

  const handleConfirmSkipToNextStage = async () => {
    if (skippingStage) return;
    setSkippingStage(true);
    setErrorMsg('');
    try {
      if (unitId && nodeKey) {
        const res = await dailyPracticeApi.student.skipNodeExercises(unitId, nodeKey);
        onExercisePassed?.(res);
      }
      setStageConfirmOpen(false);
      await onAdvanceStage?.();
    } catch (err) {
      setStageConfirmOpen(false);
      setErrorMsg(err?.message || 'Chưa thể chuyển chủ đề lúc này, vui lòng thử lại.');
    } finally {
      setSkippingStage(false);
    }
  };

  const handleRedoUnfinished = () => {
    gameSounds.tap();
    setStageConfirmOpen(false);
    const firstPending = unfinishedEntries[0];
    if (firstPending) {
      setActiveIdx(firstPending.idx);
    }
  };

  return (
    <>
      <section className="dew-app-card relative overflow-hidden rounded-[28px] border border-white bg-white/92 p-5 shadow-[0_18px_40px_-12px_rgba(124,58,237,0.16),inset_0_2px_0_#fff] backdrop-blur-2xl">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#8B5CF6] via-[#10B981] to-[#06B6D4]" />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-900">
            <ClipboardCheck size={18} strokeWidth={2.2} className="text-violet-600" />
            <h3 className="text-base font-extrabold tracking-tight">Đề bài tập tự nhập đáp án</h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-700">
            {doneCount}/{list.length} bài đạt
          </span>
        </div>

        {/* Tabs chuyển giữa nhiều đề bài tập */}
        {list.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {list.map((ex, idx) => {
              const done = isItemPassed(ex);
              const skipped = isItemSkipped(ex);
              const selected = idx === activeIdx;
              return (
                <button
                  key={ex.id || idx}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setErrorMsg('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    done
                      ? selected
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : skipped
                        ? selected
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : selected
                          ? 'bg-gradient-to-b from-[#8B5CF6] to-[#6D28D9] text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {done ? <CheckCircle2 size={12} /> : skipped ? <FastForward size={11} /> : null}
                  <span>Bài {idx + 1}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Nội dung đề bài hiện tại */}
        <div className="mt-4 rounded-2xl border border-violet-100/90 bg-gradient-to-b from-violet-50/45 to-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-black text-slate-900">{current.title || `Bài tập ${activeIdx + 1}`}</h4>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${modeMeta.cls}`}>
                <ModeIcon size={11} /> {modeMeta.label}
              </span>
              {isPassed ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                  <CheckCircle2 size={11} /> Đã đạt
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                  +{current.xpReward || 10} XP
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 whitespace-pre-line rounded-xl border border-slate-100 bg-white/95 p-3.5 text-[13.5px] font-medium leading-relaxed text-slate-800">
            {current.prompt}
          </div>

          {current.attachmentUrl ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/75 px-3 py-2 text-xs">
              <span className="flex min-w-0 items-center gap-2 font-bold text-amber-950">
                <FileText size={15} className="shrink-0 text-amber-600" />
                <span className="truncate">{current.attachmentName || 'File đề bài tập'}</span>
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={resolveMediaUrl(current.attachmentUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-amber-900 hover:bg-amber-50"
                >
                  <ExternalLink size={12} /> Xem
                </a>
                <a
                  href={buildMediaDownloadUrl(current.attachmentUrl, current.attachmentName || 'bai-tap')}
                  download={current.attachmentName || 'bai-tap'}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 font-bold text-white hover:bg-amber-700"
                >
                  <Download size={12} /> Tải về
                </a>
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-extrabold text-slate-700" htmlFor={`ex-input-${exId}`}>
                Nhập đáp án hoặc công thức của bạn:
              </label>
              <textarea
                id={`ex-input-${exId}`}
                rows={2}
                disabled={submitting}
                value={currentAnswer}
                onChange={(e) => {
                  setAnswersById((prev) => ({ ...prev, [exId]: e.target.value }));
                  setErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder="Ví dụ: =SUMIF(A2:A20, &quot;Laptop&quot;, D2:D20) hoặc câu trả lời ngắn..."
                className="dew-input w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>

            {errorMsg ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {errorMsg}
              </p>
            ) : null}

            {currentResult ? (
              <div
                className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
                  currentResult.correct
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : currentResult.status === 'NEEDS_REVIEW'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                <div className="flex items-start gap-2">
                  {currentResult.correct ? (
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                  ) : currentResult.status === 'NEEDS_REVIEW' ? (
                    <HelpCircle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                  ) : (
                    <XCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-black">
                      {currentResult.correct
                        ? `Chính xác!${currentResult.gainedXp > 0 ? ` (+${currentResult.gainedXp} XP)` : ''}`
                        : currentResult.status === 'NEEDS_REVIEW'
                          ? 'Cần diễn đạt rõ hơn'
                          : 'Chưa chính xác'}
                      {' · '}
                      <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-black uppercase">
                        {currentResult.matchedBy === 'ai' ? `AI chấm (${currentResult.score}%)` : 'Tự khớp chuẩn'}
                      </span>
                    </p>
                    <p className="leading-relaxed">{currentResult.feedback}</p>
                    {currentResult.explanation || current.explanation ? (
                      currentResult.correct || isPassed ? (
                        <p className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[11.5px] text-emerald-900">
                          <b>Giải thích:</b> {currentResult.explanation || current.explanation}
                        </p>
                      ) : null
                    ) : null}
                  </div>
                </div>
              </div>
            ) : isPassed && current.explanation ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                <b>Đã hoàn thành bài này · Giải thích:</b> {current.explanation}
              </div>
            ) : null}

            {/* Hàng hành động đáy: Gợi ý -> chuyển thành "Bỏ qua làm sau" bên trái | Kiểm tra đáp án bên phải */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                {!isPassed ? (
                  !hintRevealed ? (
                    <button
                      type="button"
                      onClick={handleRevealHint}
                      disabled={loadingHint || submitting}
                      className="dew-btn-white inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100/80 cursor-pointer disabled:opacity-55"
                    >
                      {loadingHint ? (
                        <Loader2 size={14} className="animate-spin text-amber-600" aria-hidden="true" />
                      ) : (
                        <Lightbulb size={14} className="text-amber-500" aria-hidden="true" />
                      )}
                      <span>{loadingHint ? 'Đang lấy gợi ý...' : 'Gợi ý'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSkipForLater}
                      disabled={submitting}
                      className="dew-btn-white inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 cursor-pointer disabled:opacity-55"
                    >
                      <FastForward size={13} className="text-amber-600" aria-hidden="true" />
                      <span>Bỏ qua làm sau</span>
                    </button>
                  )
                ) : activeIdx + 1 < list.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      gameSounds.tap();
                      setActiveIdx(activeIdx + 1);
                      setErrorMsg('');
                    }}
                    className="dew-btn-white inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 cursor-pointer"
                  >
                    <span>Sang Bài {activeIdx + 2}</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                ) : null}

                <span className="hidden text-[11px] font-semibold text-slate-400 sm:inline">
                  Nhấn <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Enter</kbd> để chấm nhanh
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || !String(currentAnswer || '').trim()}
                className={dewClass(
                  'dew-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-black cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                  'inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-emerald-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                )}
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{submitting ? 'Đang chấm...' : isPassed ? 'Kiểm tra lại' : 'Kiểm tra đáp án'}</span>
              </button>
            </div>

            {/* Nội dung gợi ý hiển thị ngay bên dưới hàng nút */}
            {hintRevealed && revealedHintText ? (
              <div
                role="note"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-2xl border border-amber-200/90 bg-amber-50/85 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-amber-950"
              >
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
                <span>{revealedHintText}</span>
              </div>
            ) : null}
          </form>
        </div>

        {/* Thanh Qua chặng (luôn hiển thị để học viên có thể qua phần tiếp theo kể cả khi còn câu chưa làm xong) */}
        {(onAdvanceStage || onCloseWorkspace) ? (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
              unfinishedCount === 0
                ? 'border-emerald-200 bg-emerald-50/85'
                : 'border-slate-200/80 bg-slate-50/85'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs font-bold sm:text-[13px]">
              <img
                src={unfinishedCount === 0 ? '/mascot/om-trai-tim-vui.webp' : '/mascot/cam-xuc-suy-nghi.webp'}
                alt="GiaSuTinHoc24h Mascot"
                className="h-8 w-8 shrink-0 object-contain"
              />
              <span className={unfinishedCount === 0 ? 'text-emerald-900' : 'text-slate-700'}>
                {unfinishedCount === 0
                  ? 'Tuyệt vời! Bạn đã hoàn thành toàn bộ bài tập trong hạt nước này.'
                  : `Đã đạt ${doneCount}/${list.length} bài · Còn ${unfinishedCount} câu chưa làm xong (bạn vẫn có thể qua chủ đề).`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onCloseWorkspace ? (
                <button
                  type="button"
                  onClick={onCloseWorkspace}
                  className="dew-btn-white px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Quay lại lộ trình
                </button>
              ) : null}
              {onAdvanceStage ? (
                <button
                  type="button"
                  onClick={handleClickAdvanceStage}
                  className={dewClass(
                    'dew-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold cursor-pointer',
                    'inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 cursor-pointer',
                  )}
                >
                  <span>{advanceStageLabel}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* Popup cảnh báo còn câu chưa hoàn thành khi bấm Qua chặng */}
      {stageConfirmOpen && typeof document !== 'undefined'
        ? createPortal(
          <div
            data-theme={getGiaSuTinHoc24hThemeAttr()}
            className="dew-backdrop-in fixed inset-0 z-[9650] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md"
            role="presentation"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget && !skippingStage) {
                setStageConfirmOpen(false);
              }
            }}
          >
            <div
              className="dew-modal-in w-full max-w-[390px] rounded-[28px] border border-amber-200/85 bg-white/95 p-6 text-center shadow-2xl backdrop-blur-xl"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="dp-ex-skip-stage-title"
            >
              <div className="mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-full bg-amber-50/90 shadow-[0_0_24px_rgba(245,158,11,0.18)]">
                <Mascot mood="thinking" size={82} />
              </div>

              <h3 id="dp-ex-skip-stage-title" className="text-lg font-extrabold tracking-tight text-slate-900">
                Bạn còn {unfinishedCount} câu chưa làm được
              </h3>
              <p className="mx-auto mt-1.5 max-w-[300px] text-sm leading-relaxed text-slate-600 [text-wrap:balance]">
                Còn {unfinishedCount}/{list.length} bài chưa hoàn thành ({unfinishedLabels}). Bạn muốn quay lại làm tiếp để nhận đủ XP hay bỏ qua để đến phần mới?
              </p>

              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  onClick={handleRedoUnfinished}
                  disabled={skippingStage}
                  className={dewClass(
                    'dew-btn-droplet-primary inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold text-white transition active:scale-[0.99] disabled:opacity-60',
                    'inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-emerald-600 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60',
                  )}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>Làm lại</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmSkipToNextStage}
                  disabled={skippingStage}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 text-sm font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
                >
                  {skippingStage ? (
                    <>
                      <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                      <span>Đang chuyển phần mới...</span>
                    </>
                  ) : (
                    <>
                      <span>Bỏ qua, đến phần mới</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
        : null}
    </>
  );
}
