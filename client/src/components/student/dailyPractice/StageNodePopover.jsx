import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Crown,
  Lock,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { dewClass, getDewSkillThemeAttr } from '../../../utils/dewskillTheme';
import { dewSound } from '../../../utils/dewSound';

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function FlameDropletIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" className="h-7 w-7 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="dew-tier-flame-outer" x1="50%" y1="5%" x2="50%" y2="95%">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="52%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="dew-tier-flame-core" x1="50%" y1="10%" x2="50%" y2="95%">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path
        d="M16.4 3.2C16.8 6.4 19.6 8.3 21.8 11.1C24.2 14.1 25.2 17.8 23.8 21.4C22.4 25.1 19 27.6 15.6 27.6C11.4 27.6 8 24.4 8 19.8C8 15.8 10.6 12.9 12.1 10.2C13.4 7.9 13.7 5.5 16.4 3.2Z"
        fill="url(#dew-tier-flame-outer)"
      />
      <path
        d="M16 12.6C17.8 15.3 19.8 17.2 19.8 20.1C19.8 22.8 17.9 24.8 15.8 24.8C13.7 24.8 12.2 22.9 12.2 20.4C12.2 17.6 14.3 15.5 16 12.6Z"
        fill="url(#dew-tier-flame-core)"
      />
      <ellipse cx="14.5" cy="18.6" rx="1.1" ry="1.8" transform="rotate(-14 14.5 18.6)" fill="#FFFFFF" fillOpacity="0.65" />
    </svg>
  );
}

function resolvePopoverBorder(stage) {
  if (!stage) return { borderClass: 'border-[#7DD3FC]', arrowHex: '#7DD3FC' };
  if (stage.status === 'locked') {
    return { borderClass: 'border-slate-200', arrowHex: '#E2E8F0' };
  }
  if (stage.status === 'incomplete' || stage.hasSkippedIncomplete) {
    return { borderClass: 'border-[#FCA5A5]', arrowHex: '#FCA5A5' };
  }
  if (stage.type === 'milestone') {
    return { borderClass: 'border-amber-400', arrowHex: '#FBBF24' };
  }
  if ((Number(stage.progress) || 0) >= 100 || stage.status === 'completed') {
    return { borderClass: 'border-[#6EE7B7]', arrowHex: '#6EE7B7' };
  }
  return { borderClass: 'border-[#7DD3FC]', arrowHex: '#7DD3FC' };
}

/**
 * Thẻ xem nhanh / hành động khi bấm vào từng giọt nước trên lộ trình.
 * Desktop: Floating Popover neo ngay dưới giọt nước có mũi tên chỉ tâm.
 * Mobile: Bottom Sheet trượt từ đáy lên có thanh kéo.
 */
export default function StageNodePopover({
  open,
  stage,
  stages = [],
  anchorRef,
  anchorKey = '',
  starting = false,
  canTestOut: _canTestOut = true,
  onClose,
  onSelectStage,
  onOpenLesson,
  onStartPractice,
  onStartMilestone,
  onUpgrade: _onUpgrade,
}) {
  const popRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  ));
  const [box, setBox] = useState({
    left: 12,
    top: 12,
    width: 472,
    arrowLeft: 236,
    preferAbove: false,
  });

  const isPracticeCard = Boolean(stage && stage.status !== 'locked' && stage.type !== 'milestone' && stage.type !== 'lesson');

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setIsMobile(window.innerWidth < 768);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useLayoutEffect(() => {
    if (!open || !stage || isMobile) return undefined;
    const place = () => {
      const el = anchorRef?.current;
      const pop = popRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pad = 12;
      const gap = 10;
      const targetWidth = isPracticeCard ? 472 : 368;
      const width = Math.min(targetWidth, window.innerWidth - pad * 2);
      const anchorCenter = rect.left + rect.width / 2;
      let left = anchorCenter - width / 2;
      left = clamp(left, pad, window.innerWidth - width - pad);

      const h = pop?.offsetHeight || 280;
      const spaceBelow = window.innerHeight - rect.bottom - gap - pad;
      const spaceAbove = rect.top - gap - pad;
      const preferAbove = spaceBelow < h && spaceAbove >= spaceBelow;

      let top = preferAbove ? rect.top - gap - h : rect.bottom + gap;
      top = clamp(top, pad, window.innerHeight - h - pad);

      const arrowLeft = clamp(anchorCenter - left, 28, width - 28);
      setBox({ left, top, width, arrowLeft, preferAbove });
    };

    place();
    const raf = window.requestAnimationFrame(place);
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
    };
  }, [open, stage, isMobile, isPracticeCard, anchorRef, anchorKey]);

  useEffect(() => {
    if (!open || !stage) return undefined;
    dewSound.popup();
    const onPointerDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-path-popover]') || target.closest('[data-path-hub]')) return;
      onCloseRef.current?.();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, stage]);

  const stageIndex = useMemo(
    () => stages.findIndex((s) => String(s.id) === String(stage?.id) || (stage?.nodeKey && s.nodeKey === stage.nodeKey)),
    [stages, stage?.id, stage?.nodeKey],
  );

  const prevStage = stageIndex > 0 ? stages[stageIndex - 1] : null;
  const nextStage = stageIndex >= 0 && stageIndex < stages.length - 1 ? stages[stageIndex + 1] : null;

  const resolvedTiers = useMemo(() => {
    if (Array.isArray(stage?.tiers) && stage.tiers.length === 3) {
      return stage.tiers;
    }
    const rawTier = stage?.passedTier;
    const easyPassed = ['easy', 'medium', 'hard'].includes(rawTier);
    const mediumPassed = ['medium', 'hard'].includes(rawTier);
    const hardPassed = rawTier === 'hard';
    return [
      { key: 'easy', label: 'Dễ', stepKey: 'learn', passPercent: 60, passed: easyPassed, unlocked: true },
      { key: 'medium', label: 'Vừa', stepKey: 'practice', passPercent: 60, passed: mediumPassed, unlocked: easyPassed },
      { key: 'hard', label: 'Khó', stepKey: 'challenge', passPercent: 60, passed: hardPassed, unlocked: mediumPassed },
    ];
  }, [stage?.tiers, stage?.passedTier]);

  const [dragY, setDragY] = useState(0);
  const [draggingSheet, setDraggingSheet] = useState(false);
  const touchStartYRef = useRef(0);

  useEffect(() => {
    setDragY(0);
    setDraggingSheet(false);
  }, [stage?.id, stage?.nodeKey, open]);

  if (!open || !stage || typeof document === 'undefined') return null;

  const pct = clamp(Math.round(Number(stage.progress) || 0), 0, 100);
  const isLocked = stage.status === 'locked';
  const isMilestone = stage.type === 'milestone';
  const isLesson = stage.type === 'lesson';
  const { borderClass, arrowHex } = resolvePopoverBorder(stage);

  const prereqStages = stageIndex > 0 ? stages.slice(0, stageIndex) : stages.slice(0, Math.max(0, stages.length - 1));
  const prereqTotal = prereqStages.length || 4;
  const completedBeforeCount = prereqStages.filter(
    (s) => s.status === 'completed' || clamp(Math.round(Number(s.progress) || 0), 0, 100) >= 100,
  ).length;
  const firstPendingPrereq = prereqStages.find(
    (s) => s.status !== 'completed' && clamp(Math.round(Number(s.progress) || 0), 0, 100) < 100,
  ) || prevStage;

  let bodyContent = null;

  if (isMilestone) {
    // 4. Giọt 5 - Vượt chặng
    bodyContent = (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isLocked ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-[11px] font-extrabold text-slate-600">
                <Lock size={12} aria-hidden="true" />
                Chưa mở khóa
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
                Vòng {stage.id}
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-800">
                <Crown size={12} className="text-amber-500" aria-hidden="true" />
                Bài kiểm tra vượt chặng
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-gradient-to-r from-amber-50 to-yellow-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
                <Award size={12} className="text-amber-500" aria-hidden="true" />
                Cúp &amp; Huy hiệu
              </span>
            </>
          )}
        </div>

        <div>
          <h4 className="text-base font-black leading-snug text-slate-900">
            Vòng {stage.id}: {stage.title}
          </h4>
          <p className="mt-1 text-xs font-medium leading-relaxed text-slate-600">
            {isLocked
              ? 'Hoàn thành đủ tất cả các phần trước trong chặng để mở khóa bài Vượt chặng.'
              : 'Hoàn thành bài tổng hợp để nhận huy hiệu và mở khóa Chặng tiếp theo.'}
          </p>
        </div>

        {!isLocked ? (
          <button
            type="button"
            disabled={starting}
            onClick={() => onStartMilestone?.(stage)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#10B981] to-[#059669] px-5 py-3 text-xs font-extrabold text-white shadow-[0_12px_24px_-8px_rgba(245,158,11,0.48),inset_0_2px_2px_rgba(255,255,255,0.45)] transition hover:-translate-y-0.5 cursor-pointer disabled:opacity-60"
          >
            {stage.status === 'completed' || pct >= 100 ? (
              <>
                <RotateCcw size={14} aria-hidden="true" />
                <span>Ôn lại vượt chặng</span>
              </>
            ) : (
              <>
                <span>{pct > 0 ? 'Tiếp tục vượt chặng' : 'Bắt đầu vượt chặng'}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </>
            )}
          </button>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Hoàn thành {prereqTotal} vòng trước</span>
                <span className="tabular-nums font-black">{completedBeforeCount}/{prereqTotal}</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className="h-full rounded-full bg-slate-400 transition-all duration-500"
                  style={{ width: `${prereqTotal > 0 ? Math.round((completedBeforeCount / prereqTotal) * 100) : 0}%` }}
                />
              </div>
            </div>

            {firstPendingPrereq ? (
              <button
                type="button"
                onClick={() => onSelectStage?.(firstPendingPrereq)}
                className="dew-btn-white w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                <span>Quay lại Vòng {firstPendingPrereq.id}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        )}
      </div>
    );
  } else if (isLocked) {
    // 3. Giọt bị khóa
    const targetPrev = prevStage || { id: Math.max(1, Number(stage.id || 2) - 1), title: 'Vòng trước' };
    bodyContent = (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-[11px] font-extrabold text-slate-600">
            <Lock size={12} aria-hidden="true" />
            Chưa mở khóa
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
            Vòng {stage.id}
          </span>
        </div>

        <div>
          <h4 className="text-base font-black leading-snug text-slate-900">
            Vòng {stage.id}: {stage.title}
          </h4>
          <p className="mt-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3 text-xs font-semibold leading-relaxed text-slate-600">
            Hoàn thành ít nhất <strong>80%</strong> ở{' '}
            <span className="text-slate-900">Vòng {targetPrev.id} ({targetPrev.title})</span> để mở khóa vòng này.
          </p>
        </div>

        <button
          type="button"
          onClick={() => prevStage && onSelectStage?.(prevStage)}
          className="dew-btn-white w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-extrabold text-slate-800 cursor-pointer"
        >
          <span>Quay lại Vòng {targetPrev.id}</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    );
  } else if (isLesson) {
    // 1. Giọt 1 - Học bài / Bài tập tự nhập
    const isSkippedIncomplete = stage.status === 'incomplete' || Boolean(stage.hasSkippedIncomplete);
    const statusBadge = isSkippedIncomplete
      ? { text: `Chưa hoàn thành (${pct}%)`, cls: 'border-red-300 bg-red-50 text-red-700' }
      : pct >= 100
        ? { text: 'Đã hoàn thành 100%', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
        : pct > 0
          ? { text: `Đang học ${pct}%`, cls: 'border-blue-200 bg-blue-50 text-blue-700' }
          : { text: 'Chưa học', cls: 'border-slate-200 bg-slate-100 text-slate-600' };

    const checklist = Array.isArray(stage.checklist) && stage.checklist.length > 0
      ? stage.checklist
      : [
          { label: 'Video bài giảng ngắn', done: pct >= 100 },
          { label: 'Tóm tắt thao tác thực hành', done: pct >= 100 },
          { label: 'Câu hỏi kiểm tra nhanh', done: pct >= 100 },
        ];

    bodyContent = (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-extrabold ${statusBadge.cls}`}>
            {statusBadge.text}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
            <Award size={12} className="text-amber-500" aria-hidden="true" />
            +20 XP
          </span>
        </div>

        <div>
          <h4 className="text-base font-black leading-snug text-slate-900">
            {stage.heading || `Vòng ${stage.id}: ${stage.lessonTitle || stage.title}`}
          </h4>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {stage.subtitle || 'Video ngắn 4 phút · Lý thuyết cô đọng'}
          </p>
        </div>

        <ul className="space-y-2">
          {checklist.slice(0, 4).map((item, idx) => (
            <li key={item.label || idx} className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
              {item.done ? (
                <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xs">
                  <Check size={11} strokeWidth={3} aria-hidden="true" />
                </span>
              ) : (
                <span className="h-4.5 w-4.5 shrink-0 rounded-full border-2 border-slate-300 bg-white" aria-hidden="true" />
              )}
              <span className={item.done ? 'text-slate-800' : 'text-slate-500'}>{item.label}</span>
            </li>
          ))}
        </ul>

        {pct === 0 ? (
          <button
            type="button"
            onClick={() => onOpenLesson?.(stage, { restart: false })}
            className={`${isSkippedIncomplete ? 'dew-btn-danger' : 'dew-btn-primary'} w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-extrabold cursor-pointer`}
          >
            <Play size={13} fill="currentColor" aria-hidden="true" />
            <span>{isSkippedIncomplete ? 'Làm lại bài chưa hoàn thành' : 'Bắt đầu học bài'}</span>
          </button>
        ) : pct < 100 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLesson?.(stage, { restart: false })}
              className={`${isSkippedIncomplete ? 'dew-btn-danger' : 'dew-btn-primary'} flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-extrabold cursor-pointer`}
            >
              <Play size={12} fill="currentColor" aria-hidden="true" />
              <span>{isSkippedIncomplete ? `Làm tiếp (${pct}%)` : `Học tiếp (${pct}%)`}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLesson?.(stage, { restart: true })}
              className="dew-btn-white inline-flex items-center justify-center gap-1 px-3.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Xem từ đầu
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLesson?.(stage, { restart: false })}
              className="dew-btn-white inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Xem lại bài giảng</span>
            </button>
            {nextStage ? (
              <button
                type="button"
                onClick={() => onSelectStage?.(nextStage)}
                className="dew-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-w-0"
              >
                <span className="truncate">Sang Vòng {nextStage.id}: {nextStage.title}</span>
                <ArrowRight size={13} className="shrink-0" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        )}
      </div>
    );
  } else {
    // 2. Giọt 2, 3, 4 - Luyện tập / Thử thách (3 nấc chinh phục)
    const totalTiers = resolvedTiers.length || 3;
    const completedTiersCount = resolvedTiers.filter((t) => t.passed).length;
    const tierPct = totalTiers > 0 ? Math.round((completedTiersCount / totalTiers) * 100) : pct;

    bodyContent = (
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-[18px] sm:text-[19px] font-extrabold leading-snug tracking-tight text-slate-900">
              {stage.title} · {totalTiers} nấc chinh phục
            </h4>
            <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
              Hoàn thành nấc trước để mở khóa nấc tiếp theo
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-extrabold tabular-nums whitespace-nowrap ${
                completedTiersCount >= totalTiers
                  ? 'bg-[#ECFDF5] text-[#047857]'
                  : 'bg-[#E0F2FE] text-[#0369A1]'
              }`}
            >
              {completedTiersCount}/{totalTiers} nấc ({tierPct}%)
            </span>
            <button
              type="button"
              onClick={() => onCloseRef.current?.()}
              aria-label="Đóng"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X size={17} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </div>

        {(stage.hasStudyContent || stage.hasExercises) ? (
          <button
            type="button"
            onClick={() => onOpenLesson?.(stage, { restart: false })}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/75 px-3 py-2 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100/80 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <BookOpen size={14} className="shrink-0 text-sky-600" aria-hidden="true" />
              <span>
                {stage.hasExercises
                  ? `Video, Nội dung & Đề bài tập (${stage.exercisesDoneCount || 0}/${stage.exercisesTotalCount || 0})`
                  : 'Xem Video, Nội dung & File'}
              </span>
            </span>
            <ArrowRight size={13} className="shrink-0 text-sky-600" aria-hidden="true" />
          </button>
        ) : null}

        <div className="space-y-2.5">
          {resolvedTiers.map((tier, idx) => {
            const tierNum = idx + 1;
            const passPct = Number(tier.passPercent) || 60;
            const handleLaunchTier = (reviewMode) => onStartPractice?.(stage, {
              stepKey: tier.stepKey || stage.nextLevelKey || 'learn',
              tier: tier.key || 'easy',
              review: reviewMode,
            });

            if (tier.passed) {
              return (
                <div
                  key={tier.key || tierNum}
                  className="flex items-center justify-between gap-3 rounded-[16px] border border-[#D1FAE5]/90 bg-[#E6F8EF] px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-white shadow-xs">
                      <Check size={15} strokeWidth={3} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-extrabold leading-tight text-slate-900">
                        Nấc {tierNum} · {tier.label}
                      </p>
                      <p className="mt-0.5 text-[12px] font-medium text-slate-600">
                        Đã hoàn thành · Cần đúng {passPct}%
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => handleLaunchTier(true)}
                    className="shrink-0 rounded-full border border-slate-200/90 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 shadow-[0_2px_6px_rgba(15,23,42,0.06),inset_0_-1px_0_rgba(148,163,184,0.2)] transition hover:bg-slate-50 active:translate-y-px cursor-pointer disabled:opacity-60"
                  >
                    Ôn lại
                  </button>
                </div>
              );
            }

            if (tier.unlocked) {
              return (
                <div
                  key={tier.key || tierNum}
                  className="flex items-center justify-between gap-3 rounded-[16px] border-[1.5px] border-[#38BDF8] bg-gradient-to-r from-[#F0FDFF] via-[#F2FBFF] to-[#EAFDF8] px-3.5 py-3 shadow-[0_0_0_3px_rgba(56,189,248,0.14),0_8px_20px_-10px_rgba(14,165,233,0.22)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <FlameDropletIcon />
                    <div className="min-w-0">
                      <p className="text-[14px] font-extrabold leading-tight text-slate-900">
                        Nấc {tierNum} · {tier.label}
                      </p>
                      <p className="mt-0.5 text-[12px] font-semibold text-slate-700">
                        Cần đúng {passPct}% · +5 XP/câu
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => handleLaunchTier(false)}
                    className="relative inline-flex shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border border-white/40 bg-gradient-to-r from-[#0EA5E9] via-[#06B6D4] to-[#10B981] px-4 py-2 text-xs font-extrabold text-white shadow-[0_8px_18px_-4px_rgba(6,182,212,0.48),inset_0_1.5px_0_rgba(255,255,255,0.48)] transition hover:brightness-105 active:translate-y-px cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-[2px] left-3 right-3 h-[40%] rounded-full bg-gradient-to-b from-white/35 to-transparent"
                    />
                    <span className="relative z-10 inline-flex items-center gap-1">
                      <span>Làm ngay</span>
                      <ArrowRight size={14} strokeWidth={2.5} aria-hidden="true" />
                    </span>
                  </button>
                </div>
              );
            }

            return (
              <div
                key={tier.key || tierNum}
                className="flex items-center justify-between gap-3 rounded-[16px] border border-slate-200/80 bg-slate-50/90 px-3.5 py-3 opacity-80"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                    <Lock size={13} strokeWidth={2.3} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold leading-tight text-slate-600">
                      Nấc {tierNum} · {tier.label}
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium text-slate-400">
                      Hoàn thành nấc trước · Cần đúng {passPct}%
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-400">
                  <Lock size={11} aria-hidden="true" />
                  <span>Khóa</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (isMobile) {
    return createPortal(
      <div data-theme={getDewSkillThemeAttr()} className="md:hidden">
        <div
          className="dew-backdrop-in fixed inset-0 z-[9290] bg-slate-950/40 backdrop-blur-[2px]"
          onClick={() => onCloseRef.current?.()}
          aria-hidden="true"
        />
        <div
          ref={popRef}
          data-path-popover
          role="dialog"
          aria-modal="true"
          aria-label={stage.title}
          onTouchStart={(event) => {
            if (popRef.current && popRef.current.scrollTop > 0) return;
            const y = event.touches?.[0]?.clientY;
            if (typeof y === 'number') {
              touchStartYRef.current = y;
              setDraggingSheet(true);
            }
          }}
          onTouchMove={(event) => {
            if (!draggingSheet) return;
            const y = event.touches?.[0]?.clientY;
            if (typeof y !== 'number') return;
            const delta = y - touchStartYRef.current;
            if (delta > 0) {
              setDragY(Math.min(delta, 320));
            }
          }}
          onTouchEnd={() => {
            if (!draggingSheet) return;
            setDraggingSheet(false);
            if (dragY >= 72) {
              setDragY(0);
              onCloseRef.current?.();
            } else {
              setDragY(0);
            }
          }}
          style={{
            transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
            transition: draggingSheet ? 'none' : 'transform 200ms ease-out',
          }}
          className={`dew-popover dew-sheet-up fixed inset-x-0 bottom-0 z-[9300] max-h-[86dvh] overflow-y-auto rounded-t-[28px] border-t-2 ${borderClass} bg-white/95 backdrop-blur-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-20px_50px_-12px_rgba(15,23,42,0.28)]`}
        >
          <div className="mx-auto mb-3.5 h-1.5 w-11 rounded-full bg-slate-300/90" aria-hidden="true" />
          {bodyContent}
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={popRef}
      data-theme={getDewSkillThemeAttr()}
      data-path-popover
      role="dialog"
      aria-label={stage.title}
      style={{
        position: 'fixed',
        left: box.left,
        top: box.top,
        width: box.width,
        zIndex: 9300,
      }}
      className="hidden md:block overflow-visible"
    >
      <div
        className={`dew-popover dew-modal-in dp-pop relative rounded-[24px] border-[1.5px] ${borderClass} bg-white/96 p-5 shadow-[0_22px_50px_-14px_rgba(14,165,233,0.22),0_4px_14px_-4px_rgba(15,23,42,0.06)] backdrop-blur-2xl`}
      >
        <span
          aria-hidden="true"
          style={{
            left: box.arrowLeft,
            borderColor: arrowHex,
          }}
          className={`pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rotate-45 bg-white/96 ${
            box.preferAbove ? '-bottom-[8px] border-b-[1.5px] border-r-[1.5px]' : '-top-[8px] border-l-[1.5px] border-t-[1.5px]'
          }`}
        />
        {bodyContent}
      </div>
    </div>,
    document.body,
  );
}
