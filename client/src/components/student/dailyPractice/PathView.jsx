import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../../utils/useToast';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import {
  Award, BookOpen, Check, ChevronDown, ChevronUp, Crown, Dumbbell, FastForward, FileText, Flame, Gamepad2, Loader2, Lock, Paperclip, Play, PlayCircle, Route, Sparkles, Star, Trophy, X,
} from 'lucide-react';
import {
  pickActivePathTopic as pickActivePathTopicShared,
} from '../../../../../shared/dailyPractice/lastPathTopic.mjs';
import {
  findUnitAndTopic,
  formatTopicBannerTitle,
  getTopicLockReason,
  isEntireCourseCompleted,
  isTopicCompletedItem,
  resolveDisplayUnitForTopic,
  resolveLessonCardPalette,
  resolveTopicThemesForList,
  resolveUpgradeCourse,
} from '../../../../../shared/dailyPractice/pathTopicsAccordion.mjs';
import {
  resolveUnitBannerMascot,
} from '../../../../../shared/dailyPractice/stageBannerTheme.mjs';
import GiaSuTinHoc24hMascotAvatar from './GiaSuTinHoc24hMascotAvatar';
import { pathNodeMapLabel, pathNodeStartBubbleLabel } from '../../../../../shared/dailyPractice/pathNodeNudge.mjs';
import { resolvePathNodeDisplay } from '../../../../../shared/dailyPractice/pathNodeDisplay.mjs';
import { resolveNodeExerciseProgress } from '../../../../../shared/dailyPractice/nodeExerciseProgress.mjs';
import {
  PATH_HUB_PROGRESS_RING,
  pathHubLevelStates,
} from '../../../../../shared/dailyPractice/pathHubProgressRing.mjs';
import { PATH_HUB_DUO } from '../../../../../shared/dailyPractice/pathHubDuoVisual.mjs';
import VietnamJourneyStage from './VietnamJourneyStage';
import DewdropHorizontalJourney from './DewdropHorizontalJourney';
import StageNodePopover from './StageNodePopover';
import {
  persistLastPathTopicId,
  readStudentUserId,
  resolveSavedPathTopicId,
  syncLastPathTopicFromServer,
} from '../../../utils/lastPathTopic';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import PathLessonModal from './PathLessonModal';
import VideoLessonWorkspace, { readVideoLessonProgress } from './VideoLessonWorkspace';
import WelcomeBackModal from './WelcomeBackModal';
import PathVideoModal from './PathVideoModal';
import PathUnitRoadmapModal from './PathUnitRoadmapModal';
import { gameSounds } from '../../../utils/sound';
import { QUESTION_STAKE_XP, SESSION_STAKE_XP, TEST_OUT_XP, topicColor, topicIcon, unitColor } from '../../../utils/dailyPractice';
import Mascot from './Mascot';
import { DropletMark, PathITBackdrop } from './PathDecor';
import CourseEnrollmentModal from '../courses/CourseEnrollmentModal';
import { useActiveCourse } from '../../../context/ActiveCourseContext';
import { collectNodeVideos, collectUnitVideos, UnitStageHeader } from './PathUnitStageHeader';
import { UnitStageChest } from './UnitStageChest';
import LevelUnlockEffect, { useNewlyUnlockedUnit } from './LevelUnlockEffect';
import { useLanguage } from '../../../context/LanguageContext';

export { collectUnitVideos, UnitStageHeader };

const STEP_ICONS = { learn: BookOpen, practice: Dumbbell, challenge: Flame };
const STEP_LABELS = { learn: 'Dễ', practice: 'Vừa', challenge: 'Khó' };

function buildUnitStages(unit, unitLocked = false, practiceStats = null) {
  const nodes = unit?.pathNodes || [];
  const unitTotalQuestions = Number(unit?.counts?.total) || 0;
  return nodes.map((node, index) => {
    const isMilestone = node.icon === 'crown' || (nodes.length >= 2 && index === nodes.length - 1);
    const isLesson = !isMilestone && (node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard');
    const isLocked = Boolean(unitLocked || node.state === 'locked');
    const localLesson = isLesson ? readVideoLessonProgress(unit?.id, node?.key) : null;
    const displayMeta = resolvePathNodeDisplay(unit, node, index, nodes.length, {
      lockedUnit: unitLocked,
      localLessonPct: typeof localLesson?.pct === 'number' ? localLesson.pct : null,
    });
    const levels = Array.isArray(node.levels) ? node.levels : [];
    const doneLevels = levels.filter((lv) => lv?.state === 'completed').length;
    const passedExSet = new Set(Array.isArray(unit?.passedExercises) ? unit.passedExercises : []);
    const skippedExSet = new Set(Array.isArray(unit?.skippedExercises) ? unit.skippedExercises : []);
    const exProg = resolveNodeExerciseProgress(node, {
      passedExercises: passedExSet,
      skippedExercises: skippedExSet,
    });
    const exercisesTotalCount = exProg.totalCount;
    const exercisesDoneCount = exProg.passedCount;
    const exercisesSkippedCount = exProg.skippedCount;
    const isSkippedIncomplete = !isLocked && exProg.hasSkippedIncomplete;
    const easyDone = !isLocked && (displayMeta.effectiveDone || levels[0]?.state === 'completed');
    const mediumDone = !isLocked && (displayMeta.effectiveDone || (easyDone && levels[1]?.state === 'completed'));
    const hardDone = !isLocked && (displayMeta.effectiveDone || (mediumDone && levels[2]?.state === 'completed'));
    const passedTier = hardDone ? 'hard' : mediumDone ? 'medium' : easyDone ? 'easy' : 'none';
    const tiers = [
      {
        key: 'easy',
        label: 'Dễ',
        stepKey: levels[0]?.key || 'learn',
        passPercent: Number(levels[0]?.passPercent) || 60,
        passed: easyDone,
        unlocked: !isLocked,
      },
      {
        key: 'medium',
        label: 'Vừa',
        stepKey: levels[1]?.key || 'practice',
        passPercent: Number(levels[1]?.passPercent) || 60,
        passed: mediumDone,
        unlocked: !isLocked && (easyDone || levels[1]?.state === 'active' || levels[1]?.state === 'completed'),
      },
      {
        key: 'hard',
        label: 'Khó',
        stepKey: levels[2]?.key || 'challenge',
        passPercent: Number(levels[2]?.passPercent) || 60,
        passed: hardDone,
        unlocked: !isLocked && (mediumDone || levels[2]?.state === 'active' || levels[2]?.state === 'completed'),
      },
    ];

    const progress = displayMeta.progress;

    const status = isLocked
      ? 'locked'
      : isSkippedIncomplete
        ? 'incomplete'
        : (progress >= 100 || displayMeta.effectiveDone)
          ? 'completed'
          : progress > 0
            ? 'in_progress'
            : 'ready';

    const title = displayMeta.displayLabel;

    const nextUnlockedLevel = levels.find((lv) => lv?.state !== 'completed' && lv?.state !== 'locked') || levels[0];
    const nextLevelKey = nextUnlockedLevel?.key || (isMilestone ? 'challenge' : 'learn');

    const firstLesson = levels[0] || null;
    const hasVideo = levels.some((lv) => Boolean(lv?.videos?.[0]?.url || lv?.url))
      || ['easy', 'medium', 'hard'].some((d) => Boolean(node?.levelConfigs?.[d]?.video?.url));
    const hasTheory = levels.some((lv) => Boolean(lv?.content || lv?.fileUrl || lv?.videos?.[0]?.fileUrl))
      || ['easy', 'medium', 'hard'].some((d) => Boolean(node?.levelConfigs?.[d]?.content?.body || node?.levelConfigs?.[d]?.files?.length));
    const hasStudyContent = Boolean(node.hasStudyContent || hasVideo || hasTheory);
    const checks = levels.flatMap((lv) => lv?.videos?.[0]?.checks || lv?.checks || []);
    const doneChecks = checks.filter((c) => c?.completed).length;

    const totalCount = isLesson ? (levels.length || exercisesTotalCount) : (unitTotalQuestions > 0 ? unitTotalQuestions : (levels.length || 3));
    const doneCount = isLesson
      ? (levels.length ? doneLevels : exercisesDoneCount)
      : (unitTotalQuestions > 0 ? Math.round((progress / 100) * unitTotalQuestions) : doneLevels);
    const accuracy = Number.isFinite(Number(practiceStats?.accuracy))
      ? Math.round(Number(practiceStats.accuracy))
      : (progress >= 100 ? 100 : 0);

    return {
      id: index + 1,
      nodeKey: node.key,
      title,
      icon: node.icon,
      type: isMilestone ? 'milestone' : isLesson ? 'lesson' : 'practice',
      progress,
      status,
      nextLevelKey,
      hasStudyContent,
      hasExercises: exercisesTotalCount > 0,
      exercisesDoneCount,
      exercisesTotalCount,
      exercisesSkippedCount,
      hasSkippedIncomplete: isSkippedIncomplete,
      heading: isLesson ? `Vòng ${index + 1}: ${firstLesson?.title || unit?.title || title}` : `Vòng ${index + 1}: ${title}`,
      subtitle: isLesson
        ? ([hasVideo ? 'Video bài giảng' : null, hasTheory ? 'Lý thuyết & File' : null, exercisesTotalCount > 0 ? `${exercisesTotalCount} đề bài tập` : null].filter(Boolean).join(' · ') || 'Bài giảng trọng tâm của chủ đề')
        : '',
      checklist: isLesson
        ? [
          ...(hasVideo || !exercisesTotalCount ? [{ label: 'Video bài giảng ngắn', done: progress >= 100 || Boolean(firstLesson?.state === 'completed' || firstLesson?.videos?.[0]?.watched) }] : []),
          ...(hasTheory || !exercisesTotalCount ? [{ label: 'Tóm tắt thao tác thực hành', done: progress >= 100 || Boolean(hasTheory && (firstLesson?.state === 'completed' || doneLevels > 0)) }] : []),
          ...(exercisesTotalCount > 0 ? [{ label: `Đề bài tập tự nhập (${exercisesDoneCount}/${exercisesTotalCount} bài)`, done: exercisesDoneCount >= exercisesTotalCount }] : []),
          ...(checks.length > 0 || !exercisesTotalCount ? [{
            label: checks.length > 0 ? `Câu hỏi kiểm tra nhanh (${doneChecks}/${checks.length} câu)` : 'Câu hỏi kiểm tra nhanh',
            done: progress >= 100 || (checks.length > 0 && doneChecks >= checks.length),
          }] : []),
        ]
        : [],
      doneCount,
      totalCount,
      countUnit: unitTotalQuestions > 0 ? 'câu' : 'nấc',
      accuracy,
      passedTier,
      tiers,
    };
  });
}


/** Nút học trên snake - không xen video (video nằm panel bên cạnh). */
function buildUnitPathItems(unit) {
  return (unit.pathNodes || []).map((node) => ({
    kind: 'hub',
    key: `hub-${node.key}`,
    node,
    state: node.state,
  }));
}

const NODE_ICONS = { book: BookOpen, dumbbell: Dumbbell, flame: Flame, crown: Crown };

function ProgressRing({ size, progress = 0, progressColor, segments, dimmed = false }) {
  const stroke = PATH_HUB_PROGRESS_RING.stroke;
  const half = size / 2;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  if (Array.isArray(segments) && segments.length > 0) {
    const angles = PATH_HUB_PROGRESS_RING.segmentAngles;
    const arcLen = circumference * (PATH_HUB_PROGRESS_RING.segmentSweepDeg / 360);
    return (
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className={`dp-path-progress-ring pointer-events-none absolute inset-0 h-full w-full ${dimmed ? 'opacity-55' : ''}`}
        aria-hidden="true"
      >
        {angles.map((startDeg, idx) => {
          const done = Boolean(segments[idx]);
          return (
            <circle
              key={idx}
              cx={half}
              cy={half}
              r={radius}
              fill="none"
              stroke={done ? progressColor : PATH_HUB_PROGRESS_RING.track}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${arcLen} ${circumference}`}
              className="transition-[stroke] duration-500"
              transform={`rotate(${startDeg} ${half} ${half})`}
            />
          );
        })}
      </svg>
    );
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const visibleArc = clamped > 0 && clamped < 1 ? Math.max(clamped, 0.06) : clamped;
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={`dp-path-progress-ring pointer-events-none absolute inset-0 h-full w-full ${dimmed ? 'opacity-55' : ''}`}
      aria-hidden="true"
    >
      <circle
        cx={half}
        cy={half}
        r={radius}
        fill="none"
        stroke={PATH_HUB_PROGRESS_RING.track}
        strokeWidth={stroke}
      />
      <circle
        cx={half}
        cy={half}
        r={radius}
        fill="none"
        stroke={progressColor}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - visibleArc)}
        className="transition-[stroke-dashoffset] duration-700"
        transform={`rotate(-90 ${half} ${half})`}
      />
    </svg>
  );
}

/** Một nút trên lộ trình - nút tròn 3D vàng kim + đường vòng 3 nấc + bubble Bắt đầu / Tiếp tục. */
function PracticeHubNode({ node, color: _color, isNext, isNewlyUnlocked = false, selected, onClick, nodeIndex = 0, completedSections = [] }) {
  const locked = node.state === 'locked';
  const size = PATH_HUB_DUO.buttonSize.web;
  const levelStates = pathHubLevelStates(node, completedSections);
  const doneLevels = levelStates.filter(Boolean).length;
  const ringColor = doneLevels >= 3 ? PATH_HUB_PROGRESS_RING.progressDone : PATH_HUB_PROGRESS_RING.progressActive;
  const HubIcon = NODE_ICONS[node.icon] || Dumbbell;
  const face = locked
    ? 'linear-gradient(180deg, #E8EDF2 0%, #D8DEE6 100%)'
    : 'linear-gradient(180deg, #FFDE59 0%, #FBBF24 50%, #F59E0B 100%)';
  const base = locked ? '#C4C9D1' : '#D97706';
  const showRing = PATH_HUB_DUO.showProgressRing && !locked && (isNext || doneLevels > 0);
  const ring = size + PATH_HUB_PROGRESS_RING.pad;
  const startBubble = pathNodeStartBubbleLabel(node, completedSections);
  const isContinueBubble = startBubble === 'TIẾP TỤC';
  const badgeCorner = nodeIndex % 2 === 0 ? 'top-right' : 'top-left';
  return (
    <div
      className={`dp-path-hub-root dp-path-hub-root--column relative ${isNewlyUnlocked ? 'dp-node-unlock-pop' : ''}`}
      data-path-hub=""
      data-node-state={node.state}
    >
      {isNext && !selected ? (
        <button
          type="button"
          disabled={locked}
          onClick={onClick}
          className="dp-path-start-bubble cursor-pointer border-0"
          style={{ color: isContinueBubble ? '#D97706' : '#059669' }}
        >
          {startBubble}
        </button>
      ) : null}
      <div className="dp-path-hub-ring relative" style={{ width: ring, height: ring }}>
        {showRing ? (
          <ProgressRing size={ring} segments={levelStates} progressColor={ringColor} />
        ) : null}
        <button
          type="button"
          disabled={locked}
          onClick={onClick}
          aria-label={node.kind === 'study' || node.icon === 'book' ? `${node.label}. Bài 1, Bài 2…` : `${node.label}. 3 cấp Dễ, Vừa, Khó`}
          aria-expanded={selected}
          className={`dp-node absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full disabled:cursor-not-allowed ${isNext ? 'dp-node-active-glow' : ''
            }`}
          style={{
            width: size,
            height: size,
            background: face,
            '--dp-node-base': base,
            color: locked ? '#9CA3AF' : '#FFFFFF',
          }}
        >
          <HubIcon size={28} strokeWidth={PATH_HUB_DUO.iconStroke} aria-hidden="true" className="drop-shadow-sm text-white" />
          {/* Ngôi sao vàng nhỏ đính góc trên phải nút */}
          {!locked && (
            <span
              className="pointer-events-none absolute -right-0.5 -top-1 z-10 select-none drop-shadow-sm"
              aria-hidden="true"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#F59E0B" stroke="#D97706" strokeWidth="1.5">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </span>
          )}
          {/* Nút khóa hiển thị biểu tượng ổ khóa xám */}
          {locked && (
            <span
              className={`absolute -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-300 text-slate-600 ring-2 ring-white ${badgeCorner === 'top-left' ? '-left-0.5' : '-right-0.5'
                }`}
              aria-hidden="true"
            >
              <Lock size={11} strokeWidth={2} />
            </span>
          )}
        </button>
      </div>
      <span
        className={`dp-path-node-label dp-path-node-label--below ${locked ? 'dp-path-node-label--locked' : ''
          } ${isNext && !selected ? 'dp-path-node-label--current' : ''}`}
        style={{
          color: locked ? PATH_HUB_DUO.labelLockedColor : '#334155',
        }}
      >
        {pathNodeMapLabel(node)}
      </span>
    </div>
  );
}

/** Popover cố định theo nút - vừa viewport, không cuộn, không bị che. */
function PathHubPopoverPortal({ anchorRef, anchorKey = '', children }) {
  const popRef = useRef(null);
  const [box, setBox] = useState({
    position: 'fixed',
    left: 8,
    top: 8,
    width: 280,
    zIndex: 9200,
    preferAbove: false,
  });

  useLayoutEffect(() => {
    const place = () => {
      const el = anchorRef.current;
      const pop = popRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const pad = 8;
      const gap = 8;
      const width = Math.min(window.innerWidth - pad * 2, 300);
      let left = r.left + r.width / 2 - width / 2;
      left = Math.max(pad, Math.min(left, window.innerWidth - width - pad));

      // Chiều cao thật - không maxHeight / overflow để tránh thanh cuộn và cắt nấc.
      const h = pop?.offsetHeight || 240;
      const spaceBelow = window.innerHeight - r.bottom - gap - pad;
      const spaceAbove = r.top - gap - pad;
      const preferAbove = spaceBelow < h && spaceAbove >= spaceBelow;

      let top = preferAbove ? r.top - gap - h : r.bottom + gap;
      top = Math.max(pad, Math.min(top, window.innerHeight - h - pad));

      setBox({
        position: 'fixed',
        left,
        top,
        width,
        zIndex: 9200,
        preferAbove,
      });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
    };
  }, [anchorRef, anchorKey]);

  if (typeof document === 'undefined') return null;
  const { preferAbove, ...style } = box;
  return createPortal(
    <div
      ref={popRef}
      data-path-popover
      className="overflow-visible"
      style={style}
      role="dialog"
    >
      <div className={preferAbove ? '[&_[data-pop-arrow]]:!top-auto [&_[data-pop-arrow]]:!-bottom-1.5' : ''}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Popover nút Học bài - Bài 1, Bài 2… (nội dung / file / video / luyện tập). */
function StudyHubPopover({ node, unit, color, onClose, onOpenLesson, onStartPractice }) {
  const lessons = node.levels || [];
  const single = lessons.length === 1 ? lessons[0] : null;

  return (
    <div className="dp-pop relative w-full rounded-2xl p-3.5 text-left text-white shadow-2xl sm:p-4" style={{ background: `linear-gradient(160deg, ${color.from}, ${color.to})` }}>
      <span data-pop-arrow className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45" style={{ background: color.from }} />
      <button type="button" onClick={onClose} aria-label="Đóng" className="absolute right-2 top-2 rounded-full p-1 text-white/80 hover:bg-white/15 !shadow-none"><X size={15} /></button>

      <div className="flex items-center gap-2 pr-6">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/20">
          <BookOpen size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-black leading-tight sm:text-[17px]">{node.label}</p>
          <p className="text-[10px] font-semibold text-white/85">Bài học chủ đề</p>
        </div>
      </div>

      {!lessons.length ? (
        <p className="mt-2.5 rounded-xl border border-white/20 bg-black/10 px-2.5 py-2 text-[11px] font-semibold text-white/90">
          Chủ đề này chưa gắn bài học. Bạn có thể sang nút Luyện tập.
        </p>
      ) : single ? (
        <div className="mt-2.5 space-y-2">
          {single.content ? (
            <p className="line-clamp-3 rounded-xl bg-black/20 p-2.5 text-xs font-medium leading-relaxed text-white/95">
              {single.content}
            </p>
          ) : null}

          <div className="space-y-1">
            {Boolean(single.fileUrl || single.videos?.[0]?.fileUrl) && (
              <div className="flex items-center gap-1.5 rounded-lg bg-white/20 px-2.5 py-1.5 text-xs font-bold text-white">
                <Paperclip size={13} className="shrink-0 text-amber-300" />
                <span className="truncate">{single.fileName || single.videos?.[0]?.fileName || 'Tài liệu đính kèm'}</span>
              </div>
            )}
            {Boolean(single.videos?.[0]?.url) && (
              <div className="flex items-center gap-1.5 px-1 text-[11px] font-bold text-white/90">
                <PlayCircle size={13} className="shrink-0 text-emerald-200" />
                <span>Video bài giảng{single.videos?.[0]?.checks?.length ? ` (${single.videos[0].checks.length} câu hỏi video)` : ''}</span>
              </div>
            )}
            {unit?.counts?.total > 0 && (
              <div className="flex items-center gap-1.5 px-1 text-[11px] font-bold text-white/85">
                <Gamepad2 size={13} className="shrink-0 text-emerald-200" />
                <span>{unit.counts.easy} câu Dễ · {unit.counts.medium} Vừa · {unit.counts.hard} Khó</span>
              </div>
            )}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => onOpenLesson(single)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-xs font-black uppercase text-slate-900 shadow-md hover:bg-slate-50 !shadow-none"
            >
              <BookOpen size={14} /> {single.state === 'completed' ? 'Xem lại bài học' : 'Vào học ngay'}
            </button>
            {unit?.counts?.total > 0 && onStartPractice && (
              <button
                type="button"
                onClick={() => onStartPractice()}
                className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-black/20 py-1.5 text-[11px] font-black uppercase text-white hover:bg-black/30 !shadow-none"
              >
                <Gamepad2 size={13} /> Luyện tập ({unit.counts.total} câu)
              </button>
            )}
          </div>
        </div>
      ) : (
        <ul className="mt-2.5 space-y-1.5">
          {lessons.map((lesson, index) => {
            const locked = lesson.state === 'locked';
            const done = lesson.state === 'completed';
            const hasVideo = Boolean(lesson.videos?.[0]?.url);
            const hasFile = Boolean(lesson.fileUrl || lesson.videos?.[0]?.fileUrl);
            const hasContent = Boolean(lesson.content || lesson.videos?.[0]?.content);
            const displayTitle = lesson.title && lesson.title !== node.label ? lesson.title : (lesson.label || `Bài ${index + 1}`);
            return (
              <li key={lesson.key} className={`rounded-xl border px-2.5 py-2 ${locked ? 'border-white/10 bg-black/10 opacity-60' : 'border-white/25 bg-white/10'}`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-black">
                    {done ? <Check size={14} /> : locked ? <Lock size={12} /> : index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black sm:text-[13px]">{displayTitle}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-white/80">
                      {done ? <span className="font-bold text-emerald-200">Đã học</span> : null}
                      {hasContent ? <span>Lý thuyết</span> : null}
                      {hasFile ? <span className="flex items-center gap-0.5 text-amber-200"><Paperclip size={10} /> File</span> : null}
                      {hasVideo ? <span className="flex items-center gap-0.5 text-emerald-200"><PlayCircle size={10} /> Video</span> : null}
                    </div>
                  </div>
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(lesson)}
                      className="shrink-0 rounded-lg bg-white px-2 py-1 text-[10px] font-black uppercase text-slate-800 !shadow-none sm:text-[11px]"
                    >
                      {done ? 'Xem lại' : 'Học'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Popover 3 nấc Dễ / Vừa / Khó trong nút Luyện / Thử thách / Hoàn thành. */
function LevelHubPopover({ node, color, starting, onClose, onStartStep }) {
  return (
    <div className="dp-pop relative w-full rounded-2xl p-3 text-left text-white shadow-xl sm:p-3.5" style={{ background: `linear-gradient(160deg, ${color.from}, ${color.to})` }}>
      <span data-pop-arrow className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45" style={{ background: color.from }} />
      <button type="button" onClick={onClose} aria-label="Đóng" className="absolute right-1.5 top-1.5 rounded-full p-1 text-white/80 hover:bg-white/15 !shadow-none"><X size={14} /></button>
      <p className="pr-6 text-base font-black leading-tight sm:text-[17px]">{node.label}</p>
      <p className="mt-0.5 text-[10px] font-semibold leading-snug text-white/85 sm:text-[11px]">
        3 nấc Dễ, Vừa, Khó. Xong nấc trước mới mở nấc sau
      </p>
      <ul className="mt-2 space-y-1.5">
        {(node.levels || []).map((step, index) => {
          const locked = step.state === 'locked';
          const done = step.state === 'completed';
          const Icon = STEP_ICONS[step.key] || Dumbbell;
          return (
            <li key={step.key} className={`rounded-xl border px-2.5 py-2 ${locked ? 'border-white/10 bg-black/10 opacity-60' : 'border-white/25 bg-white/10'}`}>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15">
                  {done ? <Check size={14} /> : locked ? <Lock size={12} /> : <Icon size={14} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black leading-tight sm:text-[13px]">Nấc {index + 1} · {STEP_LABELS[step.key] || step.label}</p>
                  <p className="text-[10px] font-bold leading-tight text-white/75">
                    {done
                      ? `Đã xong · Ôn lại (0 XP) · cần đúng ${step.passPercent}%`
                      : `Cần đúng ${step.passPercent}% · ${QUESTION_STAKE_XP} XP/câu`}
                  </p>
                </div>
                {!locked && (
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => onStartStep(step.key, { review: done })}
                    className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[10px] font-black uppercase text-slate-800 !shadow-none disabled:cursor-not-allowed disabled:opacity-50 sm:text-[11px]"
                  >
                    {starting ? '…' : done ? 'Ôn lại' : 'Làm'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Bảng bắt đầu kiểm tra vượt chặng. */
function StepPopover({ unit, step, testOut, canTestOut, color, starting, onClose, onStart, onUpgrade }) {
  const order = unit.steps.findIndex((item) => item.key === step.key) + 1;
  return (
    <div className="dp-pop relative w-full max-w-xs rounded-2xl p-4 text-left text-white shadow-lg" style={{ background: `linear-gradient(160deg, ${color.from}, ${color.to})` }}>
      <span data-pop-arrow className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45" style={{ background: color.from }} />
      <button type="button" onClick={onClose} aria-label="Đóng" className="absolute right-2 top-2 rounded-full p-1 text-white/80 hover:bg-white/15 !shadow-none"><X size={16} /></button>
      <p className="text-lg font-black">{testOut ? 'Kiểm tra vượt chủ đề' : step.label}</p>
      <p className="text-xs font-semibold text-white/85">
        {testOut ? `Chủ đề ${unit.index} · Đạt ${step.passPercent}% để vượt chủ đề` : `Bước ${order}/${unit.steps.length} · Cần đúng ${step.passPercent}%`}
      </p>
      <p className="mt-1 text-xs text-white/80">
        {testOut
          ? (!canTestOut
            ? 'Đặc quyền chỉ dành cho học viên đã đăng ký khóa học. Học viên miễn phí chưa thể thi vượt chủ đề.'
            : `Đạt thì được ${TEST_OUT_XP} XP và vượt chủ đề. Không đạt hoặc thoát thì mất ${TEST_OUT_XP} XP.`)
          : step.state === 'completed'
            ? 'Ôn lại miễn phí: làm sai không trừ XP, thoát giữa chừng không mất XP.'
            : `${QUESTION_STAKE_XP} XP/câu · Đạt % yêu cầu nhận +${QUESTION_STAKE_XP} XP/câu đúng (ôn lại không mất XP).`}
      </p>
      {testOut && !canTestOut ? (
        <button
          type="button"
          onClick={onUpgrade}
          className="dp-3d-btn mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-xs font-black uppercase tracking-wide text-amber-950 shadow-md hover:bg-amber-300"
        >
          <Crown size={15} /> Nâng cấp gói để vượt
        </button>
      ) : (
        <button
          type="button"
          disabled={starting}
          onClick={onStart}
          className="dp-3d-btn dp-3d-btn--light mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-black uppercase tracking-wide"
          style={{ color: color.to }}
        >
          {starting ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
          {step.state === 'completed' && !testOut
            ? 'Ôn lại · Miễn phí XP'
            : `${'Bắt đầu'} · ${testOut ? TEST_OUT_XP : `${QUESTION_STAKE_XP}/câu`}`}
        </button>
      )}
    </div>
  );
}

const FINALE_CONFETTI = ['#F59E0B', '#EF4444', '#10B981', '#0EA5E9', '#A855F7', '#F97316', '#FACC15'];

function PathConfettiBurst({ count = 36, spread = 220 }) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 4) * 0.14;
    const distance = spread * (0.48 + ((i * 7) % 11) / 17);
    return {
      dx: `${Math.round(Math.cos(angle) * distance)}px`,
      dy: `${Math.round(Math.sin(angle) * distance - 44)}px`,
      rot: `${(i * 73) % 720 - 360}deg`,
      color: FINALE_CONFETTI[i % FINALE_CONFETTI.length],
      delay: `${(i * 38) % 300}ms`,
    };
  }), [count, spread]);
  return pieces.map((piece, index) => (
    <span
      key={index}
      className="cms-goal-confetti"
      style={{ background: piece.color, '--dx': piece.dx, '--dy': piece.dy, '--rot': piece.rot, animationDelay: piece.delay }}
      aria-hidden="true"
    />
  ));
}

/** Popup hiệu ứng vinh danh & chúc mừng hoàn thành khóa học (Cúp vàng + Linh vật + Pháo giấy). */
function CourseTrophyCeremonyModal({ topicName, completedUnits, totalUnits, isCompleted, onClose }) {
  const [burstKey, setBurstKey] = useState(0);
  useEffect(() => {
    gameSounds.win();
  }, [burstKey]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[9500] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Chúc mừng hoàn thành khóa học"
      onClick={onClose}
    >
      <div
        className="dp-pop relative w-full max-w-lg overflow-hidden rounded-[20px] border border-amber-200 bg-white p-6 text-center shadow-xl sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div key={burstKey}>
          <PathConfettiBurst count={36} spread={210} />
        </div>
        <div className="pointer-events-none absolute -top-20 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-amber-200/25 blur-xl" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 transition hover:bg-slate-100 hover:text-slate-800 !shadow-none"
        >
          <X size={18} strokeWidth={2} />
        </button>

        <div className="relative inline-flex items-center gap-1.5 rounded-full bg-[#D97706] px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm">
          <Award size={14} className="fill-[#FEF08A] text-[#FEF08A]" aria-hidden="true" />
          <span>CHỨNG NHẬN CHINH PHỤC LỘ TRÌNH</span>
        </div>

        <div className="relative mt-6 flex items-end justify-center gap-4 sm:gap-7">
          <div className="shrink-0">
            <Mascot mood="graduate" size={88} />
          </div>
          <div className="relative flex flex-col items-center">
            <div className="relative -mb-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#EA580C] shadow-sm">
              <Crown size={18} className="fill-[#FEF08A] text-white" aria-hidden="true" />
            </div>
            <div className="relative flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#FEF3C7] bg-[#F59E0B] text-white shadow-[0_12px_28px_rgba(217,119,6,0.36)]">
              <Trophy size={54} strokeWidth={2} className="drop-shadow-sm text-white" aria-hidden="true" />
            </div>
            <div className="relative -mt-3 z-10 inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-white px-3.5 py-1 shadow-xs">
              {[1, 2, 3].map((n) => (
                <Star key={n} size={15} className="fill-[#FBBF24] text-[#F59E0B]" />
              ))}
            </div>
          </div>
          <div className="shrink-0">
            <Mascot mood="celebrate" size={88} />
          </div>
        </div>

        <h3 className="mt-6 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {`Cúp Vàng Danh Dự - ${topicName}`}
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm font-normal leading-relaxed text-[#475569]">
          {isCompleted
            ? 'Chứng nhận bạn đã hoàn thành xuất sắc tất cả chủ đề thử thách của lộ trình. Hãy tự hào về hành trình kiên trì mỗi ngày của bạn!'
            : `Bạn đang trên chặng đường rước Cúp (${completedUnits}/${totalUnits} chủ đề đã xong). Cố gắng hoàn thành nốt các chủ đề còn lại nhé!`}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-amber-200 bg-white/90 p-3 shadow-sm">
            <p className="text-lg font-bold text-slate-900 tabular-nums">{completedUnits}/{totalUnits}</p>
            <p className="text-[11px] font-medium text-slate-500">Chủ đề đạt</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-white/90 p-3 shadow-sm">
            <p className="text-lg font-bold text-emerald-600">Cúp Vàng</p>
            <p className="text-[11px] font-medium text-slate-500">Danh hiệu</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-white/90 p-3 shadow-sm">
            <p className="text-lg font-bold text-amber-600">{isCompleted ? '100%' : `${Math.round((completedUnits / (totalUnits || 1)) * 100)}%`}</p>
            <p className="text-[11px] font-medium text-slate-500">Khóa học</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setBurstKey((k) => k + 1)}
            className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-amber-300 bg-amber-50 py-3 text-xs font-black uppercase tracking-wide text-amber-900 transition hover:bg-amber-100 !shadow-none"
          >
            <Sparkles size={16} className="text-amber-600" /> Bắn pháo hoa
          </button>
          <button
            type="button"
            onClick={onClose}
            className="dp-3d-btn flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-xs font-black uppercase tracking-wide text-white shadow-md hover:from-amber-600 hover:to-orange-600"
          >
            <Trophy size={16} /> Tuyệt vời!
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Hình cúp đồ họa. Chưa xong thì xám mờ, hoàn thành thì vàng. */
function CupArtwork({ dim = false }) {
  const rawId = useId();
  const gid = `cup${rawId.replace(/:/g, '')}`;
  const tone = dim
    ? {
      hi: '#F8FAFC', mid: '#CBD5E1', deep: '#64748B', ink: '#0F172A',
      handle: '#334155', handleEdge: '#1E293B', handleLite: '#94A3B8', handleLiteEdge: '#64748B',
      stem: '#475569', baseTop: '#334155',
    }
    : {
      hi: '#FFFBEB', mid: '#FDE68A', deep: '#F59E0B', ink: '#B45309',
      handle: '#D97706', handleEdge: '#92400E', handleLite: '#FBBF24', handleLiteEdge: '#F59E0B',
      stem: '#D97706', baseTop: '#B45309',
    };
  return (
    <svg
      width={dim ? 168 : 214}
      height={dim ? 192 : 244}
      viewBox="0 0 220 250"
      className={dim ? 'opacity-30' : 'dp-cup-zoom'}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${gid}-body`} x1="28%" y1="0%" x2="78%" y2="100%">
          <stop offset="0%" stopColor={tone.hi} />
          <stop offset="30%" stopColor={tone.mid} />
          <stop offset="64%" stopColor={tone.deep} />
          <stop offset="100%" stopColor={tone.ink} />
        </linearGradient>
        <linearGradient id={`${gid}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone.hi} />
          <stop offset="100%" stopColor={tone.ink} />
        </linearGradient>
        <linearGradient id={`${gid}-base`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone.mid} />
          <stop offset="100%" stopColor={tone.ink} />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="232" rx="64" ry="9" fill={tone.ink} opacity="0.18" />
      <path d="M58 78c-28 2-34 48-6 62 6-16 4-40 14-52-2-4-4-8-8-10z" fill={tone.handle} />
      <path d="M162 78c28 2 34 48 6 62-6-16-4-40-14-52 2-4 4-8 8-10z" fill={tone.handleEdge} />
      <path d="M66 64c-22 6-24 46 2 58 2-14 6-36 16-46-4-6-10-10-18-12z" fill={tone.handleLite} />
      <path d="M154 64c22 6 24 46-2 58-2-14-6-36-16-46 4-6 10-10 18-12z" fill={tone.handleLiteEdge} />
      <path d="M74 58c-2 0-8 78 16 108h40c24-30 18-108 16-108-8 10-20 16-36 16s-28-6-36-16z" fill={`url(#${gid}-body)`} />
      <ellipse cx="110" cy="58" rx="48" ry="16" fill={`url(#${gid}-rim)`} />
      <ellipse cx="110" cy="56" rx="34" ry="8" fill={tone.ink} opacity="0.42" />
      <ellipse cx="90" cy="98" rx="14" ry="28" fill="#FFFFFF" opacity="0.62" />
      <path d="M110 86l6.2 12.6 13.8 2-10 9.8 2.4 13.6L110 117.4 97.6 124l2.4-13.6-10-9.8 13.8-2z" fill={tone.hi} />
      <path d="M110 92l3.4 7 7.6 1.1-5.5 5.4 1.3 7.5L110 109.2 103.2 113l1.3-7.5-5.5-5.4 7.6-1.1z" fill={tone.ink} />
      <path d="M96 166h28l10 24H86z" fill={tone.stem} />
      <ellipse cx="110" cy="196" rx="46" ry="12" fill={tone.ink} />
      <ellipse cx="110" cy="190" rx="40" ry="9" fill={`url(#${gid}-base)`} />
      <ellipse cx="110" cy="214" rx="58" ry="13" fill={tone.ink} />
      <ellipse cx="110" cy="208" rx="50" ry="10" fill={tone.baseTop} />
      <ellipse cx="92" cy="204" rx="16" ry="4" fill="#FFFFFF" opacity="0.45" />
    </svg>
  );
}

const CUP_SPARKS = ['#FACC15', '#F97316', '#EF4444', '#10B981', '#38BDF8', '#A855F7', '#F472B6', '#FDE68A'];

/** Cúp đồ họa mờ dưới rương chặng cuối. Hoàn thành thì phóng to và bắn pháo. */
function CourseFinaleCup({ courseDone, onCelebrate }) {
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (!courseDone) return undefined;
    const timer = setInterval(() => setBurst((n) => n + 1), 2600);
    return () => clearInterval(timer);
  }, [courseDone]);
  return (
    <button
      type="button"
      onClick={onCelebrate}
      className="relative mx-auto -mt-1 mb-1 flex h-[250px] w-full max-w-[380px] items-end justify-center overflow-visible border-0 bg-transparent p-0"
      aria-label="Cúp Vàng Vinh Danh cuối khóa"
    >
      {courseDone ? (
        <span key={burst} className="pointer-events-none absolute inset-0">
          <PathConfettiBurst count={26} spread={150} />
          {CUP_SPARKS.map((color, index) => {
            const angle = (index / CUP_SPARKS.length) * Math.PI * 2;
            return (
              <span
                key={color}
                className="dp-firework"
                style={{
                  color,
                  background: color,
                  left: '50%',
                  top: '42%',
                  '--dx': `${Math.round(Math.cos(angle) * 118)}px`,
                  '--dy': `${Math.round(Math.sin(angle) * 78 - 18)}px`,
                  animationDelay: `${index * 45}ms`,
                }}
              />
            );
          })}
        </span>
      ) : null}
      <CupArtwork dim={!courseDone} />
    </button>
  );
}
/** Bài đang mở của chặng: bài học thì vào bài, câu hỏi thì vào đúng nấc. */
export function continuePracticeTarget(topic) {
  const next = topic?.next;
  if (!next?.unitId) return null;
  const unit = (topic.units || []).find((item) => item.id === next.unitId);
  if (!unit || unit.state === 'locked') return null;
  const node = (unit.pathNodes || []).find((item) => item.key === next.nodeKey);
  const level = (node?.levels || []).find((item) => item.key === next.step)
    || (node?.levels || []).find((item) => item.state === 'active');
  if (level?.state === 'locked') return null;
  return {
    topicId: topic.topic?.id || '',
    unit,
    level,
    kind: level?.kind || next.kind || 'quiz',
    nodeKey: node?.key || next.nodeKey || 'study',
    step: level?.key || next.step || 'learn',
  };
}

/**
 * Video tiếp theo chuẩn theo tiến độ học viên:
 * "Luyện tập tới đâu xem video tới đó"
 * 1. Xác định chặng (Unit) đang học dở (next.unitId hoặc state === 'active' hoặc chặng mở cuối cùng).
 * 2. Trong chặng đó:
 *    - Nếu có node đang luyện (next.nodeKey): ưu tiên video của node đó.
 *    - Tìm video chưa xem trong chặng.
 *    - Nếu đã xem hết video chặng này: phát video chính của chặng đang luyện để ôn bài (không nhảy về chặng 1).
 * 3. Nếu chặng hiện tại không có video: lùi về các chặng trước đã mở có video gần nhất (tuyệt đối không nhảy tới chặng bị khóa).
 */
export function continueStageTarget(topic) {
  const units = topic?.units || [];
  if (!units.length) return null;
  const nextId = topic?.next?.unitId || '';
  const nextNodeKey = topic?.next?.nodeKey || '';

  let targetUnitIndex = -1;
  if (nextId) {
    targetUnitIndex = units.findIndex((u) => u.id === nextId);
  }
  if (targetUnitIndex < 0) {
    targetUnitIndex = units.findIndex((u) => u.state === 'active');
  }
  if (targetUnitIndex < 0) {
    for (let i = units.length - 1; i >= 0; i--) {
      if (units[i].state !== 'locked') {
        targetUnitIndex = i;
        break;
      }
    }
  }
  if (targetUnitIndex < 0) targetUnitIndex = 0;

  const resolveUnitVideo = (unit, preferNodeKey = '') => {
    if (!unit || unit.state === 'locked') return null;

    if (Array.isArray(unit.pathNodes)) {
      const activeNode = (preferNodeKey && unit.pathNodes.find((n) => n.key === preferNodeKey))
        || unit.pathNodes.find((n) => n.state === 'active');
      if (activeNode) {
        const nodeVideos = collectNodeVideos(unit, activeNode);
        const pendingInNode = nodeVideos.find((v) => v.state !== 'completed' && v.state !== 'locked');
        if (pendingInNode) return { unit, videoId: pendingInNode.id };
        const unlockedInNode = nodeVideos.find((v) => v.state !== 'locked');
        if (unlockedInNode) return { unit, videoId: unlockedInNode.id };
      }
    }

    const videos = collectUnitVideos(unit);
    const pending = videos.find((v) => v.state !== 'completed' && v.state !== 'locked');
    if (pending) return { unit, videoId: pending.id };
    if (unit.lesson) return { unit, videoId: '' };
    const firstUnlocked = videos.find((v) => v.state !== 'locked');
    if (firstUnlocked) return { unit, videoId: firstUnlocked.id };
    return null;
  };

  const activeUnit = units[targetUnitIndex];
  const directMatch = resolveUnitVideo(activeUnit, nextNodeKey);
  if (directMatch) {
    return { topicId: topic?.topic?.id || '', unit: directMatch.unit, videoId: directMatch.videoId };
  }

  for (let i = targetUnitIndex - 1; i >= 0; i--) {
    const prevMatch = resolveUnitVideo(units[i]);
    if (prevMatch) {
      return { topicId: topic?.topic?.id || '', unit: prevMatch.unit, videoId: prevMatch.videoId };
    }
  }

  for (let i = targetUnitIndex + 1; i < units.length; i++) {
    if (units[i].state === 'locked') break;
    const nextMatch = resolveUnitVideo(units[i]);
    if (nextMatch) {
      return { topicId: topic?.topic?.id || '', unit: nextMatch.unit, videoId: nextMatch.videoId };
    }
  }

  return null;
}

/** Cuộn đúng nút bài đang học ra giữa màn hình. */
export function focusCurrentPathLesson() {
  window.dispatchEvent(new CustomEvent('dp-focus-current-lesson'));
}

/** Chủ đề lộ trình ưu tiên (URL → đã lưu server/máy → đang học dở → còn bước → đầu danh sách). */
export function pickActivePathTopic(path, initialTopicId = '', savedTopicId = '') {
  const saved = savedTopicId || resolveSavedPathTopicId(readStudentUserId(), path?.activeTopicId);
  return pickActivePathTopicShared(path, initialTopicId, saved);
}

/** Chọn khóa học GiaSuTinHoc24h phù hợp để bật modal thanh toán/kích hoạt. */
export { resolveUpgradeCourse };

/** Lộ trình luyện tập: chủ đề → chặng → Học / Luyện / Thử thách / Kiểm tra chặng (mở khóa tuần tự). */
export default function PathView({
  path, practiceStats, loading, error, starting, initialTopicId = '', activeTopicId = '',
  onTopicChange, onStartStep, onPathChanged, layout: _layout = 'default', showSubjectBar = true,
  continueVideo = false, onContinueVideoOpened, requestedLesson = null, onRequestedLessonOpened,
  lockedTopicIds = null, previewTopicId = '', previewTopicSeq = 0,
}) {
  const { t, tr } = useLanguage();
  const { activeCourse, allVisibleClasses, loading: coursesLoading, refreshCourses } = useActiveCourse();
  const topics = useMemo(() => path?.topics || [], [path]);
  const [topicId, setTopicId] = useState('');
  const onTopicChangeRef = useRef(onTopicChange);
  const lastNotifiedTopicRef = useRef('');
  const lastSyncedPropTopicRef = useRef(activeTopicId);
  onTopicChangeRef.current = onTopicChange;

  useEffect(() => {
    if (!topicId) return;
    lastNotifiedTopicRef.current = topicId;
    onTopicChangeRef.current?.(topicId);
    persistLastPathTopicId(topicId);
  }, [topicId]);

  useEffect(() => {
    syncLastPathTopicFromServer(path?.activeTopicId);
  }, [path?.activeTopicId]);
  const [popover, setPopover] = useState(null);
  const [videoOpen, setVideoOpen] = useState(null);
  const [roadmapOpen, setRoadmapOpen] = useState(null);
  const [lessonOpen, setLessonOpen] = useState(null);
  const [milestoneOpen, setMilestoneOpen] = useState(null);
  const [welcomeLesson, setWelcomeLesson] = useState(null);
  const toast = useToast();
  const navigate = useNavigate();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeTopicId, setUpgradeTopicId] = useState('');
  const [lockedUpgradeCourse, setLockedUpgradeCourse] = useState(null);
  const openUpgradeModal = useCallback((targetTopicId = '') => {
    const cleanTopicId = String(targetTopicId || '').trim();
    const candidate = resolveUpgradeCourse(allVisibleClasses, activeCourse, cleanTopicId || topicId);
    setPopover(null);
    setUpgradeTopicId(cleanTopicId);
    setLockedUpgradeCourse(candidate || null);
    setUpgradeOpen(true);
    if (!allVisibleClasses.length) {
      refreshCourses?.();
    }
  }, [allVisibleClasses, activeCourse, topicId, refreshCourses]);
  const [trophyModalOpen, setTrophyModalOpen] = useState(false);
  const [expandedLockedIds, setExpandedLockedIds] = useState({});
  const [expandedTopicIds, setExpandedTopicIds] = useState({});
  const hubAnchorRef = useRef(null);
  const isDewdrop = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student');
  const toggleLockedPreview = useCallback((unitId) => {
    setExpandedLockedIds((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  }, []);
  const toggleTopicExpanded = useCallback((topicItem, topicLocked) => {
    gameSounds.tap();
    const id = topicItem?.topic?.id;
    if (!id) return;
    setExpandedTopicIds((prev) => {
      const willExpand = !prev[id];
      if (!topicLocked && willExpand) {
        setTopicId(id);
      }
      return { ...prev, [id]: willExpand };
    });
  }, []);
  useEffect(() => {
    if (!topicId) return;
    setExpandedTopicIds((prev) => (prev[topicId] ? prev : { ...prev, [topicId]: true }));
  }, [topicId]);
  useEffect(() => {
    if (!previewTopicId || !previewTopicSeq) return;
    setExpandedTopicIds((prev) => ({ ...prev, [previewTopicId]: true }));
  }, [previewTopicId, previewTopicSeq]);
  const testOutAnchorRef = useRef(null);
  const continueOpenedRef = useRef(false);
  const onContinueOpenedRef = useRef(onContinueVideoOpened);
  const onRequestedLessonOpenedRef = useRef(onRequestedLessonOpened);
  onContinueOpenedRef.current = onContinueVideoOpened;
  onRequestedLessonOpenedRef.current = onRequestedLessonOpened;
  const closePopover = useCallback(() => setPopover(null), []);
  const closeVideo = useCallback(() => {
    setVideoOpen(null);
    onPathChanged?.();
  }, [onPathChanged]);
  const closeLesson = useCallback(() => {
    setLessonOpen(null);
    onPathChanged?.();
  }, [onPathChanged]);

  const [startedUnitIds, setStartedUnitIds] = useState(() => {
    try {
      const raw = localStorage.getItem('cms_started_path_units');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const markUnitStarted = useCallback((unitId) => {
    if (!unitId) return;
    setStartedUnitIds((prev) => {
      if (prev.includes(unitId)) return prev;
      const next = [...prev, unitId];
      try {
        localStorage.setItem('cms_started_path_units', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (topicId && topics.some((item) => item.topic.id === topicId)) return;
    if (!topics.length) return;
    const picked = pickActivePathTopicShared(
      { topics },
      initialTopicId,
      resolveSavedPathTopicId(readStudentUserId(), path?.activeTopicId),
    );
    if (picked?.topic?.id) setTopicId(picked.topic.id);
  }, [topicId, topics, initialTopicId, path?.activeTopicId]);

  useEffect(() => {
    if (!activeTopicId) {
      lastSyncedPropTopicRef.current = '';
      return;
    }
    if (!topics.some((item) => item.topic.id === activeTopicId)) return;
    if (activeTopicId === lastSyncedPropTopicRef.current) return;
    lastSyncedPropTopicRef.current = activeTopicId;
    if (activeTopicId === lastNotifiedTopicRef.current) return;
    setTopicId((prev) => (prev === activeTopicId ? prev : activeTopicId));
    setPopover(null);
  }, [activeTopicId, topics]);

  useEffect(() => {
    if (error) setPopover(null);
  }, [error]);

  useEffect(() => {
    if (!requestedLesson?.unit) return;
    const desiredTopicId = requestedLesson.topicId
      || topics.find((item) => item.units?.some((u) => u.id === requestedLesson.unit.id))?.topic?.id;
    if (desiredTopicId && topicId !== desiredTopicId) {
      setTopicId(desiredTopicId);
      return;
    }
    const targetNodeKey = requestedLesson.nodeKey || '';
    const targetUnit = (topics.find((item) => item.topic.id === (desiredTopicId || topicId))?.units || [])
      .find((u) => u.id === requestedLesson.unit.id) || requestedLesson.unit;
    const targetNode = targetNodeKey ? (targetUnit?.pathNodes || []).find((n) => n.key === targetNodeKey) : null;
    if (requestedLesson.openMilestone || (targetNode && (targetNode.kind === 'study' || targetNode.icon === 'book'))) {
      markUnitStarted(requestedLesson.unit.id);
      setPopover(null);
      setMilestoneOpen({
        unitId: requestedLesson.unit.id,
        nodeKey: targetNodeKey || 'study',
        initialDifficulty: requestedLesson.initialDifficulty ?? null,
        initialSection: requestedLesson.initialSection ?? null,
      });
      onRequestedLessonOpenedRef.current?.();
      return;
    }
    if (!requestedLesson?.level) return;
    setLessonOpen({
      unit: requestedLesson.unit,
      lesson: requestedLesson.level,
      color: unitColor(requestedLesson.unit.index),
    });
    onRequestedLessonOpenedRef.current?.();
  }, [requestedLesson, markUnitStarted, topics, topicId]);

  useEffect(() => {
    if (!continueVideo) {
      continueOpenedRef.current = false;
      return;
    }
    if (continueOpenedRef.current || !topics.length) return;
    const currentTopic = topics.find((item) => item.topic.id === topicId);
    const currentTarget = currentTopic ? continueStageTarget(currentTopic) : null;
    const preferred = currentTarget
      ? currentTopic
      : (topics.find((item) => item.next && continueStageTarget(item))
        || topics.find((item) => continueStageTarget(item))
        || topics[0]);
    const target = currentTarget || (preferred ? continueStageTarget(preferred) : null);
    if (!preferred || !target) {
      onContinueOpenedRef.current?.();
      return;
    }
    if (topicId !== preferred.topic.id) {
      setTopicId(preferred.topic.id);
      return;
    }
    continueOpenedRef.current = true;
    const firstStudyKey = target.unit?.pathNodes?.[0]?.key || 'study';
    setPopover(null);
    setMilestoneOpen({ unitId: target.unit.id, nodeKey: firstStudyKey });
    onContinueOpenedRef.current?.();
  }, [continueVideo, topics, topicId]);

  useEffect(() => {
    if (!popover || videoOpen || lessonOpen) return undefined;
    const onPointerDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-path-popover]') || target.closest('[data-path-hub]')) return;
      setPopover(null);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setPopover(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [popover, videoOpen, lessonOpen]);

  const current = topics.find((item) => item.topic.id === topicId) || null;
  const resolvedUpgradeCourse = useMemo(
    () => resolveUpgradeCourse(allVisibleClasses, activeCourse, upgradeTopicId || current?.topic?.id || topicId),
    [allVisibleClasses, activeCourse, upgradeTopicId, current?.topic?.id, topicId],
  );
  useEffect(() => {
    if (!upgradeOpen) return;
    if (!lockedUpgradeCourse && resolvedUpgradeCourse) {
      setLockedUpgradeCourse(resolvedUpgradeCourse);
      return;
    }
    if (!coursesLoading && !lockedUpgradeCourse && !resolvedUpgradeCourse) {
      // Không có khóa nào để đề xuất: đưa sang danh mục thay vì để nút bấm im lặng.
      setUpgradeOpen(false);
      toast.info('Chưa có khóa học nào mở bán cho bài này. Bạn xem danh mục khóa học hoặc liên hệ hỗ trợ nhé.');
      navigate('/student/courses');
    }
  }, [upgradeOpen, coursesLoading, lockedUpgradeCourse, resolvedUpgradeCourse, toast, navigate]);
  const newlyUnlockedUnitId = useNewlyUnlockedUnit(current?.units || []);
  const newlyUnlockedUnit = useMemo(
    () => (newlyUnlockedUnitId ? current?.units?.find((u) => u.id === newlyUnlockedUnitId) || null : null),
    [current, newlyUnlockedUnitId],
  );
  const topicsRef = useRef(topics);
  const currentRef = useRef(current);
  topicsRef.current = topics;
  currentRef.current = current;

  useEffect(() => {
    const onFocus = () => {
      const list = topicsRef.current || [];
      const topic = (currentRef.current?.next ? currentRef.current : list.find((item) => item.next)) || currentRef.current;
      const next = topic?.next;
      if (!topic || !next) return;
      if (next.unitId) markUnitStarted(next.unitId);
      if (topic.topic.id !== currentRef.current?.topic?.id) setTopicId(topic.topic.id);
      const targetKey = next.nodeKey || 'study';
      const targetUnit = (topic.units || []).find((u) => u.id === next.unitId);
      const targetNode = (targetUnit?.pathNodes || []).find((n) => n.key === targetKey);
      if (targetNode && (targetNode.kind === 'study' || targetNode.icon === 'book')) {
        setPopover(null);
        setMilestoneOpen({ unitId: next.unitId, nodeKey: targetKey });
      } else {
        setPopover({ unitId: next.unitId, nodeKey: targetKey, testOut: false });
      }
      window.setTimeout(() => {
        document.querySelector('[data-path-current]')?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'center',
        });
      }, 160);
    };
    window.addEventListener('dp-focus-current-lesson', onFocus);
    return () => window.removeEventListener('dp-focus-current-lesson', onFocus);
  }, [markUnitStarted]);
  const openHub = useMemo(() => {
    if (!popover || popover.testOut) return null;
    const match = findUnitAndTopic(topics, popover.unitId, lockedTopicIds);
    if (!match) return null;
    const { unit, topicItem } = match;
    const node = (unit.pathNodes || []).find((item) => item.key === popover.nodeKey);
    if (!node) return null;
    const stages = buildUnitStages(unit, unit.state === 'locked', practiceStats);
    const activeStage = stages.find((s) => s.nodeKey === node.key) || stages[0] || null;
    return { unit, node, stages, activeStage, tone: unitColor(unit.index), topicId: topicItem?.topic?.id || '' };
  }, [popover, topics, lockedTopicIds, practiceStats]);
  const openTestOut = useMemo(() => {
    if (!popover?.testOut) return null;
    const match = findUnitAndTopic(topics, popover.unitId, lockedTopicIds);
    if (!match) return null;
    const { unit, topicItem } = match;
    const step = unit.pathNodes?.flatMap((n) => n.levels || []).find((level) => level.key === 'challenge')
      || unit.steps.find((s) => s.key === 'challenge');
    if (!step) return null;
    return { unit, step, topicId: topicItem?.topic?.id || '' };
  }, [popover, topics, lockedTopicIds]);
  const topicThemes = useMemo(() => resolveTopicThemesForList(topics, lockedTopicIds), [topics, lockedTopicIds]);
  const errorBanner = error ? <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">{error}</p> : null;

  if (loading && !path) {
    return <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> {t('Đang tải lộ trình…', 'Loading learning path…')}</p>;
  }
  if (error && !topics.length) return errorBanner;
  if (!topics.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <Mascot mood="thinking" size={80} className="mx-auto" />
        <p className="mt-3 font-bold text-slate-700">{t('Trung tâm đang soạn lộ trình luyện tập.', 'The center is preparing the practice path.')}</p>
        <p className="text-sm text-slate-500">{t('Bạn có thể dùng chế độ Luyện tự do trong lúc chờ nhé!', 'You can use Free Practice while you wait!')}</p>
      </div>
    );
  }

  const toggle = (unit, stepKey, testOut = false) => {
    gameSounds.tap();
    if (unit?.id) markUnitStarted(unit.id);
    setPopover((prev) => (prev && prev.unitId === unit.id && prev.stepKey === stepKey && prev.testOut === testOut
      ? null
      : { unitId: unit.id, stepKey, testOut }));
  };
  const isStudyFirstNode = (unit, nodeKey) => {
    const nodes = unit?.pathNodes || [];
    const idx = nodes.findIndex((n) => n.key === nodeKey);
    const node = idx >= 0 ? nodes[idx] : null;
    return Boolean(node && (idx === 0 || node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard'));
  };
  const toggleHub = (unit, nodeKey, ownerTopicId = '') => {
    gameSounds.tap();
    if (unit?.id) markUnitStarted(unit.id);
    if (unit?.state === 'locked' && unit?.requiresSubscription) {
      openUpgradeModal(ownerTopicId || '');
      return;
    }
    const node = (unit?.pathNodes || []).find((n) => n.key === nodeKey);
    if (unit?.state !== 'locked' && node && node.state !== 'locked' && isStudyFirstNode(unit, nodeKey)) {
      setPopover(null);
      setMilestoneOpen({ unitId: unit.id, nodeKey });
      return;
    }
    setPopover((prev) => (prev && prev.unitId === unit.id && prev.nodeKey === nodeKey && !prev.testOut
      ? null
      : { unitId: unit.id, nodeKey, testOut: false }));
  };
  const openUnitStageAction = (unit, isNextUnit, ownerTopic = null) => {
    gameSounds.tap();
    markUnitStarted(unit.id);
    if (unit?.state === 'locked' && unit?.requiresSubscription) {
      openUpgradeModal(ownerTopic?.topic?.id || '');
      return;
    }
    const topicRef = ownerTopic || current;
    let nodeKey = 'study';
    if (unit.state === 'completed') {
      nodeKey = unit.pathNodes?.[0]?.key || 'study';
    } else if (isNextUnit && topicRef?.next?.unitId === unit.id && topicRef.next.nodeKey) {
      nodeKey = topicRef.next.nodeKey;
    } else {
      const active = unit.pathNodes?.find((n) => n.state === 'active');
      nodeKey = active?.key || unit.pathNodes?.[0]?.key || 'study';
    }
    const node = (unit.pathNodes || []).find((n) => n.key === nodeKey);
    if (node && (node.kind === 'study' || node.icon === 'book')) {
      setPopover(null);
      setMilestoneOpen({ unitId: unit.id, nodeKey });
      return;
    }
    setPopover({ unitId: unit.id, nodeKey, testOut: false });
  };

  const allCourseDone = isEntireCourseCompleted(topics, lockedTopicIds);
  const showTopicAccordion = topics.length >= 1;
  const renderTopicUnits = (topicItem, topicLockReason) => (
    <div className="dp-dew-path-lane relative space-y-5 overflow-visible">
      {topicItem.units.map((rawUnit) => {
        const unit = resolveDisplayUnitForTopic(rawUnit, topicLockReason);
        const tone = unitColor(unit.index);
        const locked = unit.state === 'locked';
        const testOutOpen = popover?.unitId === unit.id && popover.testOut;
        const isNextUnit = !topicLockReason && topicItem.next?.unitId === unit.id;
        const pathItems = buildUnitPathItems(unit);
        const unitVideos = collectUnitVideos(unit);
        const hasVideo = Boolean(unit.lesson) || unitVideos.length > 0;
        const nextIdx = pathItems.findIndex((item) => (
          !topicLockReason
          && topicItem.next?.unitId === unit.id
          && (topicItem.next.nodeKey ? topicItem.next.nodeKey === item.node?.key : item.node?.key === 'study')
        ));
        const isLockedExpanded = Boolean(expandedLockedIds[unit.id]);
        const showJourney = !isDewdrop || !locked || isLockedExpanded;
        const unitSteps = Array.isArray(unit.steps) ? unit.steps : [];
        const unitDone = unit.state === 'completed';
        const unitStarted = !locked && (unitSteps.some((s) => s.state === 'completed') || startedUnitIds.includes(unit.id));
        const lessonPalette = resolveLessonCardPalette(unit, {
          locked,
          done: unitDone,
          activeAndStarted: unitStarted,
        });
        return (
          <article key={unit.id} className="dp-path-unit-stage relative z-[2] w-full">
            <div
              className={showJourney
                ? 'overflow-visible rounded-2xl border bg-white shadow-[0_6px_20px_-14px_rgba(15,23,42,0.16)]'
                : 'space-y-0'}
              style={showJourney ? { borderColor: lessonPalette.borderColor } : undefined}
            >
              <div className="relative z-20">
                <UnitStageHeader
                  unit={unit}
                  color={tone}
                  highlight={isNextUnit}
                  hasVideo={hasVideo}
                  attachedBottom={showJourney}
                  isStarted={startedUnitIds.includes(unit.id)}
                  isLockedExpanded={isLockedExpanded}
                  onTogglePreview={isDewdrop && locked ? () => {
                    gameSounds.tap();
                    toggleLockedPreview(unit.id);
                  } : undefined}
                  onStartUnit={() => openUnitStageAction(unit, isNextUnit, topicItem)}
                  onStageAction={() => openUnitStageAction(unit, isNextUnit, topicItem)}
                  quietCta={isDewdrop}
                  showRoadmap={!isDewdrop}
                  onTestOut={() => toggle(unit, 'challenge', true)}
                  onUpgrade={() => {
                    gameSounds.tap();
                    openUpgradeModal(topicItem.topic?.id);
                  }}
                  onRoadmap={() => {
                    gameSounds.tap();
                    if (isDewdrop) return;
                    if (unit.requiresSubscription) {
                      openUpgradeModal(topicItem.topic?.id);
                      return;
                    }
                    setPopover(null);
                    setRoadmapOpen({ unit });
                  }}
                  testOutButtonRef={testOutOpen ? testOutAnchorRef : undefined}
                />
              </div>

              {showJourney ? (
                <>
                  <div
                    data-lesson-divider="true"
                    aria-hidden="true"
                    className="flex items-center gap-2.5 bg-gradient-to-b from-white to-[#F3FAFF] px-4 py-0"
                  >
                    <span
                      className="h-px flex-1"
                      style={{ background: `linear-gradient(90deg, transparent 0%, ${lessonPalette.borderColor} 100%)` }}
                    />
                    <span className="flex items-center gap-1.5 py-0.5">
                      <span
                        className="h-1 w-1 rounded-full opacity-75"
                        style={{ backgroundColor: lessonPalette.progressDot }}
                      />
                      <span
                        className="h-1.5 w-1.5 rotate-45 rounded-[1px]"
                        style={{ backgroundColor: lessonPalette.progressDot }}
                      />
                      <span
                        className="h-1 w-1 rounded-full opacity-75"
                        style={{ backgroundColor: lessonPalette.progressDot }}
                      />
                    </span>
                    <span
                      className="h-px flex-1"
                      style={{ background: `linear-gradient(90deg, ${lessonPalette.borderColor} 0%, transparent 100%)` }}
                    />
                  </div>
                  <div className="dp-path-unit-stage__journey relative z-30 w-full">
                    <DewdropHorizontalJourney
                      unit={unit}
                      topicName={topicItem.topic?.name || ''}
                      pathItems={pathItems}
                      nextIdx={nextIdx}
                      attachedTop
                      hubSelectedKey={popover && !popover.testOut && popover.unitId === unit.id ? popover.nodeKey : ''}
                      locked={locked}
                      hubAnchorRef={hubAnchorRef}
                      onSelectNode={(nodeKey) => toggleHub(unit, nodeKey, topicItem.topic?.id)}
                      onOpenLessonPill={(pill) => {
                        gameSounds.tap();
                        if (locked) {
                          if (unit.requiresSubscription) openUpgradeModal(topicItem.topic?.id);
                          return;
                        }
                        const firstNodeKey = unit.pathNodes?.[0]?.key || 'study';
                        if (pill?.nodeKey === firstNodeKey && isStudyFirstNode(unit, firstNodeKey)) {
                          setPopover(null);
                          setMilestoneOpen({ unitId: unit.id, nodeKey: firstNodeKey });
                          return;
                        }
                        if (pill?.lesson && pill.lesson.state !== 'locked') {
                          setPopover(null);
                          setMilestoneOpen({ unitId: unit.id, nodeKey: pill?.nodeKey || firstNodeKey });
                          return;
                        }
                        if (pill?.action === 'roadmap') {
                          setPopover(null);
                          if (isDewdrop) return;
                          setRoadmapOpen({ unit });
                          return;
                        }
                        toggleHub(unit, pill?.nodeKey || firstNodeKey, topicItem.topic?.id);
                      }}
                    />
                  </div>
                </>
              ) : null}
            </div>

            {showJourney && unit.state === 'completed' ? (
              <div className="dp-path-unit-footer relative z-[2] mt-3 flex w-full justify-center px-1">
                <UnitStageChest
                  unit={unit}
                  variant="chip"
                  onClaimed={() => onPathChanged?.()}
                />
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {errorBanner}
      {showSubjectBar ? (
        <div className="dp-dew-subject-strip">
          {topics.map((item) => {
            const Icon = topicIcon(item.topic.icon);
            const tone = topicColor(item.topic.color);
            const active = item.topic.id === topicId;
            return (
              <button
                key={item.topic.id}
                type="button"
                onClick={() => { gameSounds.tap(); setTopicId(item.topic.id); setPopover(null); }}
                className={`dp-dew-subject-chip flex shrink-0 items-center gap-2.5 px-3.5 py-3 text-left !shadow-none sm:min-w-[168px] ${active ? 'dp-dew-subject-chip--active' : ''}`}
                style={{ borderColor: active ? tone.to : '#E2E8F0', background: active ? tone.soft : '#FFFFFF' }}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: `linear-gradient(180deg, ${tone.from}, ${tone.to})` }}>
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-black text-slate-900">{tr(item.topic.name)}</span>
                  <span className="block text-[11px] font-bold text-emerald-600">
                    {item.totalUnits > 0 ? t('Đã sẵn sàng', 'Ready') : t('Đang soạn', 'Preparing')}
                    <span className="ml-1 font-semibold text-slate-400">· {item.completedUnits}/{item.totalUnits}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {newlyUnlockedUnit ? (
        <LevelUnlockEffect unlockedUnit={newlyUnlockedUnit} active />
      ) : null}

      {showTopicAccordion ? (
        <div className="space-y-4">
          {topics.map((topicItem, topicIdx) => {
            const topicLockReason = getTopicLockReason(topicItem, lockedTopicIds);
            const topicLocked = Boolean(topicLockReason);
            const topicDone = isTopicCompletedItem(topicItem, topicLocked);
            const previousTopicName = tr(topicItem.topic?.previousTopicName || '') || t('chủ đề trước', 'the previous topic');
            const isExpanded = Boolean(expandedTopicIds[topicItem.topic.id]);
            const isActiveTopic = !topicLocked && topicItem.topic.id === topicId;
            const prevExpanded = topicIdx > 0 && Boolean(expandedTopicIds[topics[topicIdx - 1].topic.id]);
            const pct = topicItem.totalUnits > 0
              ? Math.round(((topicItem.completedUnits || 0) / topicItem.totalUnits) * 100)
              : 0;
            const hasStartedUnit = !topicLocked && (topicItem.units || []).some(
              (u) => startedUnitIds.includes(u.id) || (u.steps || []).some((s) => s.state === 'completed'),
            );
            const showInProgress = !topicLocked && !topicDone && (isActiveTopic || hasStartedUnit);
            const topicTheme = topicThemes[topicIdx];
            const heroPalette = topicTheme.hero;
            const shell = topicTheme.shell;
            const topicMascot = resolveUnitBannerMascot(topicItem.units?.[0]);
            const sparkleColor = heroPalette.isLightBg ? '#D97706' : '#FACC15';
            const heroPillStyle = topicDone
              ? { backgroundColor: 'rgba(34, 197, 94, 0.2)', borderColor: 'rgba(74, 222, 128, 0.45)', color: '#86EFAC' }
              : showInProgress
                ? { backgroundColor: 'rgba(255, 255, 255, 0.16)', borderColor: heroPalette.progressDot, color: '#FFFFFF' }
                : { backgroundColor: heroPalette.pillBg, borderColor: heroPalette.pillBorder, color: heroPalette.pillText };
            const badgeText = topicLockReason === 'subscription'
              ? t('Cần đăng ký', 'Enrollment required')
              : topicLockReason === 'sequential'
                ? t('Chưa mở', 'Not unlocked')
                : topicLockReason === 'admin'
                  ? t('Đã khóa', 'Locked')
                  : topicDone
                    ? t('Hoàn thành', 'Completed')
                    : showInProgress
                      ? t('Đang học', 'In progress')
                      : t('Đã sẵn sàng', 'Ready');
            const topicDesc = tr(topicItem.topic.description)
              || (topicLockReason === 'sequential'
                ? t(`Hoàn thành ${previousTopicName} để mở khóa chủ đề này`, `Complete ${previousTopicName} to unlock this topic`)
                : topicLockReason === 'admin'
                  ? t('Chủ đề này đang được quản trị viên khóa', 'This topic is currently locked by an administrator')
                  : topicLocked
                    ? t('Bấm để xem danh sách bài trong chủ đề này', 'Tap to preview lessons in this topic')
                    : '');

            return (
              <section key={topicItem.topic.id} className="space-y-3">
                {prevExpanded ? (
                  <div className="flex items-center gap-2.5 pt-1">
                    <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
                        topicLockReason === 'sequential'
                          ? 'border-slate-200 bg-slate-100 text-slate-600'
                          : topicLocked
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-sky-200 bg-sky-50 text-sky-700'
                      }`}
                    >
                      {topicLocked
                        ? <Lock size={12} aria-hidden="true" />
                        : <ChevronDown size={12} aria-hidden="true" />}
                      {topicLockReason === 'sequential'
                        ? t('Chủ đề tiếp theo · Chưa mở', 'Next Topic · Not unlocked')
                        : topicLocked
                          ? t('Chủ đề tiếp theo · Đã khóa', 'Next Topic · Locked')
                          : t('Chủ đề tiếp theo', 'Next Topic')}
                    </span>
                    <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                  </div>
                ) : null}

                <div
                  className={isExpanded
                    ? 'dp-topic-shell space-y-3 rounded-[24px] border-[1.5px] p-2.5 sm:p-3.5 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.18)] transition-colors'
                    : 'dp-topic-shell rounded-[22px] border p-1.5 transition-colors'}
                  style={{
                    background: `linear-gradient(180deg, ${shell.bg} 0%, ${shell.bgEnd} 100%)`,
                    borderColor: shell.borderColor,
                    borderStyle: shell.dashed ? 'dashed' : 'solid',
                  }}
                >
                <button
                  type="button"
                  onClick={() => toggleTopicExpanded(topicItem, topicLocked)}
                  aria-expanded={isExpanded}
                  className="relative w-full overflow-hidden rounded-[20px] border px-3.5 py-3 sm:px-4 sm:py-3.5 text-left shadow-[0_12px_28px_-14px_rgba(8,22,43,0.48)] transition hover:brightness-[1.03] cursor-pointer"
                  style={{
                    background: `linear-gradient(128deg, ${heroPalette.from} 0%, ${heroPalette.mid} 54%, ${heroPalette.to} 100%)`,
                    borderColor: heroPalette.borderColor,
                    color: heroPalette.textColor,
                  }}
                >
                  <span
                    className="pointer-events-none absolute -right-12 -top-16 h-48 w-64 rounded-[999px] rotate-[-14deg]"
                    style={{ background: heroPalette.waveBg }}
                    aria-hidden="true"
                  />
                  <span
                    className="pointer-events-none absolute right-10 -bottom-20 h-44 w-56 rounded-[999px] rotate-[10deg]"
                    style={{ background: heroPalette.waveSecondaryBg }}
                    aria-hidden="true"
                  />

                  <span className="relative z-10 block space-y-2.5 sm:space-y-3">
                    <span className="flex items-start gap-3">
                      <span className="relative mt-0.5 shrink-0">
                        {!topicLocked ? (
                          <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 flex items-end gap-1" aria-hidden="true">
                            <span className="block h-2 w-[2px] rounded-full -rotate-[18deg]" style={{ backgroundColor: sparkleColor }} />
                            <span className="block h-2.5 w-[2px] rounded-full rotate-[14deg]" style={{ backgroundColor: sparkleColor }} />
                          </span>
                        ) : null}
                        <span
                          className="relative flex h-12 w-12 sm:h-[52px] sm:w-[52px] items-center justify-center rounded-[15px] border backdrop-blur-xs"
                          style={{
                            backgroundColor: heroPalette.glassBg,
                            borderColor: heroPalette.glassBorder,
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16)',
                          }}
                        >
                          <GiaSuTinHoc24hMascotAvatar
                            size={38}
                            mascotId={topicMascot.mascotId}
                            customUrl={topicMascot.customUrl}
                            framed
                            className={topicLocked ? 'opacity-65 grayscale-[20%]' : ''}
                          />
                          {topicLocked ? (
                            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-white/30 bg-slate-900/80 text-white shadow-xs">
                              <Lock size={10} strokeWidth={2.4} aria-hidden="true" />
                            </span>
                          ) : null}
                        </span>
                      </span>

                      <span
                        className="mt-1 block h-9 sm:h-10 w-px shrink-0"
                        style={{ backgroundColor: heroPalette.dividerColor }}
                        aria-hidden="true"
                      />

                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span
                            className="min-w-0 flex-1 text-[17px] sm:text-[19px] font-extrabold leading-snug tracking-tight"
                            style={{ color: heroPalette.textColor }}
                          >
                            {tr(formatTopicBannerTitle(topicItem, topicIdx))}
                          </span>
                          <span
                            className="mt-0.5 inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 sm:px-2.5 text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-wider whitespace-nowrap"
                            style={heroPillStyle}
                          >
                            {topicLocked ? <Lock size={10} aria-hidden="true" /> : null}
                            {topicDone ? <Check size={10} strokeWidth={2.6} aria-hidden="true" /> : null}
                            {badgeText}
                          </span>
                        </span>
                        {topicDesc ? (
                          <span
                            className="mt-1 line-clamp-2 block text-[12px] sm:text-[12.5px] font-medium leading-relaxed"
                            style={{ color: heroPalette.subTextColor }}
                          >
                            {topicDesc}
                          </span>
                        ) : null}
                      </span>
                    </span>

                    <span className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
                        <span
                          className="relative block h-[7px] flex-1 min-w-[44px] rounded-full"
                          style={{ backgroundColor: heroPalette.trackBg }}
                        >
                          {pct > 0 ? (
                            <span
                              className="block h-full rounded-full transition-all duration-500"
                              style={{ width: `${pct}%`, backgroundColor: heroPalette.progressFill }}
                            />
                          ) : null}
                          <span
                            className="pointer-events-none absolute top-1/2 block h-2.5 w-2.5 rounded-full transition-all duration-500"
                            style={{
                              left: `${Math.max(0, Math.min(pct, 97))}%`,
                              transform: pct > 4 ? 'translate(-50%, -50%)' : 'translate(0, -50%)',
                              backgroundColor: heroPalette.progressDot,
                              boxShadow: `0 0 8px ${heroPalette.progressDot}`,
                            }}
                            aria-hidden="true"
                          />
                        </span>
                        <span
                          className="whitespace-nowrap text-[11px] sm:text-[12px] font-extrabold tabular-nums"
                          style={{ color: heroPalette.countTextColor }}
                        >
                          {`${topicItem.completedUnits || 0}/${topicItem.totalUnits || 0} ${t('bài', 'lessons')} · ${pct}%`}
                        </span>
                      </span>

                      <span
                        className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border px-3 py-1.5 text-[11.5px] sm:text-xs font-extrabold whitespace-nowrap"
                        style={{
                          backgroundColor: heroPalette.guideBtnBg,
                          borderColor: heroPalette.guideBtnBorder,
                          color: heroPalette.guideIconColor,
                        }}
                      >
                        {isExpanded
                          ? t('Thu gọn', 'Show less')
                          : (topicLocked ? t('Xem trước', 'Preview') : t('Xem bài', 'View lessons'))}
                        {isExpanded
                          ? <ChevronUp size={13} strokeWidth={2.4} aria-hidden="true" />
                          : <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />}
                      </span>
                    </span>
                  </span>
                </button>

                {isExpanded ? (
                  <div className="space-y-3 pt-0.5">
                    {topicLockReason === 'sequential' ? (
                      <div className="flex items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-900">
                        <Lock size={14} className="shrink-0 text-sky-700" aria-hidden="true" />
                        <span>
                          {t(
                            `Hoàn thành ${previousTopicName} để mở khóa chủ đề này`,
                            `Complete ${previousTopicName} to unlock this topic`,
                          )}
                        </span>
                      </div>
                    ) : topicLockReason === 'admin' ? (
                      <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                        <Lock size={14} className="shrink-0 text-rose-700" aria-hidden="true" />
                        <span>{t('Chủ đề này đang được quản trị viên khóa', 'This topic is currently locked by an administrator')}</span>
                      </div>
                    ) : topicLockReason === 'subscription' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                        <div className="flex min-w-0 items-center gap-2">
                          <Lock size={14} className="shrink-0 text-amber-700" aria-hidden="true" />
                          <span>{t('Đăng ký khóa học để mở toàn bộ chủ đề này', 'Enroll in this course to unlock this topic')}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            gameSounds.tap();
                            openUpgradeModal(topicItem.topic?.id);
                          }}
                          className="shrink-0 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-amber-600 cursor-pointer"
                        >
                          {t('Mở khóa khóa học', 'Unlock Course')}
                        </button>
                      </div>
                    ) : null}
                    {renderTopicUnits(topicItem, topicLockReason)}
                  </div>
                ) : null}
                </div>
              </section>
            );
          })}
        </div>
      ) : current ? (
        renderTopicUnits(current, getTopicLockReason(current, lockedTopicIds))
      ) : null}

      {allCourseDone ? (
        <div className="relative z-[2] mt-2 flex w-full flex-col items-center pb-2">
          <CourseFinaleCup
            courseDone
            onCelebrate={() => setTrophyModalOpen(true)}
          />
        </div>
      ) : null}
      {trophyModalOpen && current && (
        <CourseTrophyCeremonyModal
          topicName={current.topic.name}
          completedUnits={current.completedUnits}
          totalUnits={current.totalUnits}
          isCompleted={current.totalUnits > 0 && current.completedUnits >= current.totalUnits}
          onClose={() => setTrophyModalOpen(false)}
        />
      )}
      {openTestOut && (
        <PathHubPopoverPortal
          anchorRef={testOutAnchorRef}
          anchorKey={`testout:${openTestOut.unit.id}`}
        >
          <StepPopover
            unit={openTestOut.unit}
            step={openTestOut.step}
            testOut
            canTestOut={Boolean(current?.canTestOut ?? path?.canTestOut)}
            color={{ from: '#64748B', to: '#334155' }}
            starting={starting}
            onClose={closePopover}
            onUpgrade={() => openUpgradeModal(openTestOut.topicId)}
            onStart={() => {
              setPopover(null);
              onStartStep(openTestOut.unit.id, 'study', 'challenge', true);
            }}
          />
        </PathHubPopoverPortal>
      )}
      {openHub && openHub.activeStage && (
        <StageNodePopover
          open
          stage={openHub.activeStage}
          stages={openHub.stages}
          anchorRef={hubAnchorRef}
          anchorKey={`${openHub.unit.id}:${openHub.node.key}`}
          starting={starting}
          canTestOut={Boolean(current?.canTestOut ?? path?.canTestOut)}
          onClose={closePopover}
          onSelectStage={(targetStage) => {
            if (!targetStage?.nodeKey) return;
            gameSounds.tap();
            setPopover({ unitId: openHub.unit.id, nodeKey: targetStage.nodeKey, testOut: false });
          }}
          onOpenLesson={(stage, opts) => {
            setPopover(null);
            setMilestoneOpen({
              unitId: openHub.unit.id,
              nodeKey: stage.nodeKey,
              initialSection: opts?.restart ? 'video' : null,
            });
          }}
          onStartPractice={(stage, opts) => {
            setPopover(null);
            onStartStep(
              openHub.unit.id,
              stage.nodeKey,
              opts?.stepKey || stage.nextLevelKey || 'learn',
              false,
              { review: typeof opts?.review === 'boolean' ? opts.review : stage.status === 'completed' },
            );
          }}
          onStartMilestone={(stage) => {
            setPopover(null);
            onStartStep(
              openHub.unit.id,
              stage.nodeKey,
              stage.nextLevelKey || 'challenge',
              false,
              { review: stage.status === 'completed' },
            );
          }}
          onUpgrade={() => openUpgradeModal(openHub.topicId)}
        />
      )}
      {videoOpen && (
        <PathVideoModal
          unit={videoOpen.unit}
          initialVideoId={videoOpen.videoId}
          singleVideoOnly={Boolean(videoOpen.singleVideoOnly)}
          color={unitColor(videoOpen.unit.index)}
          onClose={closeVideo}
          onWatched={async (videoId) => {
            await dailyPracticeApi.student.videoWatched(videoOpen.unit.id, videoId);
            onPathChanged?.();
          }}
        />
      )}
      {roadmapOpen && !isDewdrop ? (
        <PathUnitRoadmapModal
          unit={roadmapOpen.unit}
          color={unitColor(roadmapOpen.unit.index)}
          onClose={() => setRoadmapOpen(null)}
          onPickNode={(nodeKey) => {
            const pickedUnit = roadmapOpen.unit;
            const pickedNode = (pickedUnit?.pathNodes || []).find((n) => n.key === nodeKey);
            setRoadmapOpen(null);
            if (pickedNode && (pickedNode.kind === 'study' || pickedNode.icon === 'book')) {
              setMilestoneOpen({ unitId: pickedUnit.id, nodeKey });
            } else {
              setPopover({ unitId: pickedUnit.id, nodeKey, testOut: false });
            }
          }}
          onOpenVideo={() => {
            const unit = roadmapOpen.unit;
            const vids = collectUnitVideos(unit);
            const preferred = vids.find((v) => v.state !== 'completed' && v.state !== 'locked')?.id || vids[0]?.id || '';
            setRoadmapOpen(null);
            setVideoOpen({ unit, videoId: preferred });
          }}
        />
      ) : null}
      {welcomeLesson && (
        <WelcomeBackModal
          unitIndex={welcomeLesson.unit?.index}
          unitTitle={welcomeLesson.unit?.title}
          lessonLabel={welcomeLesson.lesson?.title || welcomeLesson.lesson?.label || ''}
          onEnter={() => {
            setLessonOpen(welcomeLesson);
            setWelcomeLesson(null);
          }}
        />
      )}
      {milestoneOpen && (() => {
        const match = findUnitAndTopic(topics, milestoneOpen.unitId, lockedTopicIds);
        const mUnit = match?.unit || null;
        const mTopic = match?.topicItem || current;
        const mNodes = mUnit?.pathNodes || [];
        const mIdx = mNodes.findIndex((n) => n.key === milestoneOpen.nodeKey);
        const mNode = mIdx >= 0 ? mNodes[mIdx] : null;
        if (!mUnit || !mNode) return null;
        const prevStageNode = mIdx > 0 ? mNodes[mIdx - 1] : null;
        const nextNodeInOrder = mIdx >= 0 && mIdx + 1 < mNodes.length ? mNodes[mIdx + 1] : null;
        const nextStageNode = nextNodeInOrder
          || (mIdx >= 0 ? mNodes.find((n, idx) => idx > mIdx && n.state !== 'locked') || null : null);
        const openStageNode = (target) => {
          if (!target || target.key === mNode.key) {
            setMilestoneOpen(null);
            return;
          }
          const isWorkspaceNode = target.kind === 'study'
            || target.icon === 'book'
            || target.icon === 'clipboard';
          if (isWorkspaceNode) {
            setMilestoneOpen({
              unitId: mUnit.id,
              nodeKey: target.key,
              initialDifficulty: null,
            });
          } else {
            setMilestoneOpen(null);
            onStartStep(mUnit.id, target.key, 'learn', false);
          }
        };
        return (
          <VideoLessonWorkspace
            topicName={mTopic?.topic?.name || ''}
            unit={mUnit}
            node={mNode}
            prevNode={prevStageNode}
            nextNode={nextStageNode}
            initialDifficulty={milestoneOpen.initialDifficulty ?? null}
            onClose={() => setMilestoneOpen(null)}
            onProgressChanged={onPathChanged}
            onGoPrevStage={prevStageNode ? async () => {
              await onPathChanged?.();
              openStageNode(prevStageNode);
            } : undefined}
            onStartNextStage={nextStageNode ? async () => {
              await onPathChanged?.();
              openStageNode(nextStageNode);
            } : undefined}
          />
        );
      })()}
      {lessonOpen && (
        <PathLessonModal
          lesson={lessonOpen.lesson}
          unit={lessonOpen.unit}
          unitId={lessonOpen.unit.id}
          color={lessonOpen.color}
          onClose={closeLesson}
          onComplete={async (videoId) => {
            await dailyPracticeApi.student.videoWatched(lessonOpen.unit.id, videoId);
            onPathChanged?.();
          }}
          onStartPractice={() => {
            const targetNode = lessonOpen.unit.pathNodes?.find((n) => n.kind !== 'study' && n.icon !== 'book');
            const nodeKey = targetNode?.key || 'practice';
            closeLesson();
            onStartStep(lessonOpen.unit.id, nodeKey, 'learn', false);
          }}
        />
      )}
      <CourseEnrollmentModal
        open={upgradeOpen && Boolean(lockedUpgradeCourse)}
        course={lockedUpgradeCourse}
        onClose={() => {
          setUpgradeOpen(false);
          setUpgradeTopicId('');
          setLockedUpgradeCourse(null);
        }}
        onActivated={async () => {
          await refreshCourses?.();
          await onPathChanged?.();
        }}
      />
    </div>
  );
}

/** Kết quả bước lộ trình trên màn tổng kết. */
export function PathResultCard({ result }) {
  const passed = result.passed;
  const isGrandSuccess = Boolean(passed && (result.topicCompleted || result.unitCompleted || result.testOut));
  let title;
  let text;
  if (!passed) {
    title = `Chưa qua ${result.testOut ? 'bài kiểm tra vượt chủ đề' : `bước ${result.stepLabel}`}`;
    text = result.testOut
      ? `Bạn đạt ${result.scorePercent}% (cần ${result.passPercent}%). Mất ${TEST_OUT_XP} XP. Ôn lại rồi thử lại nhé!`
      : `Bạn đạt ${result.scorePercent}%, cần từ ${result.passPercent}%. Sai −${QUESTION_STAKE_XP}/câu và không nhận XP câu đúng. Thử lại nhé!`;
  } else if (result.topicCompleted && (result.unitCompleted || result.testOut)) {
    title = 'Hoàn thành toàn bộ lộ trình!';
    text = 'Bạn đã chinh phục mọi chủ đề trong lộ trình này và giành Cúp Vàng Vinh Danh. Tuyệt vời!';
  } else if (result.testOut) {
    title = 'Vượt chủ đề thành công!';
    text = `Đã hoàn thành đến chủ đề “${result.unitTitle}”. Bạn được +${TEST_OUT_XP} XP.`;
  } else if (result.unitCompleted && (result.step === 'challenge' || result.step === 'checkpoint')) {
    title = `Hoàn thành chủ đề “${result.unitTitle}”!`;
    text = result.unlockedUnit ? `Đã mở khóa Chủ đề ${result.unlockedUnit.index}: ${result.unlockedUnit.title}` : 'Tiếp tục giữ phong độ nhé!';
  } else {
    title = `Qua bước ${result.stepLabel} (${result.scorePercent}%)`;
    text = result.next ? `Bước tiếp theo: ${result.next.stepLabel} · ${result.next.unitTitle}` : 'Tiếp tục giữ phong độ nhé!';
  }

  if (isGrandSuccess) {
    return (
      <section className="dp-slide-up relative flex items-center gap-4 overflow-hidden rounded-[24px] border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50/70 to-amber-50 p-4 shadow-sm sm:p-5">
        <PathConfettiBurst count={24} spread={160} />
        <div className="dp-bounce relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 text-white shadow-[0_6px_16px_rgba(217,119,6,0.3)] ring-2 ring-amber-200">
          <Trophy size={28} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-900">
            <Award size={12} /> {result.topicCompleted ? 'Cúp Vàng Khóa Học' : 'Cúp Vượt Chủ Đề'}
          </span>
          <p className="mt-1 text-base font-black text-slate-900">{title}</p>
          <p className="text-xs font-semibold text-slate-600">{text}</p>
        </div>
        <Mascot mood="graduate" size={64} className="hidden shrink-0 sm:block" />
      </section>
    );
  }

  return (
    <section className={`dp-slide-up flex items-center gap-3 rounded-[24px] p-4 ring-1 ${passed ? 'bg-emerald-50 ring-emerald-200' : 'bg-amber-50 ring-amber-200'}`}>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${passed ? 'bg-emerald-600' : 'bg-amber-500'}`}>
        {passed ? <Route size={24} aria-hidden="true" /> : <Lock size={22} aria-hidden="true" />}
      </span>
      <div className="min-w-0">
        <p className={`text-sm font-black ${passed ? 'text-emerald-800' : 'text-amber-800'}`}>{title}</p>
        <p className="text-xs font-semibold text-slate-600">{text}</p>
      </div>
    </section>
  );
}
