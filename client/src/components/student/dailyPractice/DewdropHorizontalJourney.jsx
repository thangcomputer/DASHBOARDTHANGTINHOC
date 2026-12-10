import { useEffect, useMemo, useState } from 'react';
import { pathNodeMapLabel } from '../../../../../shared/dailyPractice/pathNodeNudge.mjs';
import { resolveNodeExerciseProgress } from '../../../../../shared/dailyPractice/nodeExerciseProgress.mjs';
import DewdropStageStepper from './DewdropStageStepper';
import { readVideoLessonProgress, VIDEO_LESSON_PROGRESS_EVENT } from './VideoLessonWorkspace';

/** Bản đồ lộ trình chặng hàng ngang thanh tiến trình động. */
export default function DewdropHorizontalJourney({
  unit,
  pathItems = [],
  nextIdx = -1,
  hubSelectedKey = '',
  locked = false,
  hubAnchorRef,
  onSelectNode,
}) {
  const [lessonProgressTick, setLessonProgressTick] = useState(0);
  useEffect(() => {
    const onLessonProgress = () => setLessonProgressTick((t) => t + 1);
    window.addEventListener(VIDEO_LESSON_PROGRESS_EVENT, onLessonProgress);
    return () => window.removeEventListener(VIDEO_LESSON_PROGRESS_EVENT, onLessonProgress);
  }, []);

  const count = pathItems.length;

  const crystalStages = useMemo(
    () => {
      void lessonProgressTick;
      const passedExercisesSet = new Set(Array.isArray(unit?.passedExercises) ? unit.passedExercises : []);
      const skippedExercisesSet = new Set(Array.isArray(unit?.skippedExercises) ? unit.skippedExercises : []);
      return pathItems.map((item, index) => {
        const node = item.node || {};
        const isStudyOrExercise = index === 0 || node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard';
        const isLocked = locked || node.state === 'locked';
        const isDone = !isLocked && node.state === 'completed';
        const isCurrent = !isLocked && !isDone && (index === nextIdx || (nextIdx < 0 && node.state === 'active'));
        const isGoalTrophy = node.icon === 'crown' || (count >= 2 && index === count - 1);
        const rawLabel = pathNodeMapLabel(node);
        let displayLabel = isGoalTrophy && (!rawLabel || rawLabel === 'Hoàn thành')
          ? 'Vượt chặng'
          : (rawLabel || (index === 0 ? 'Học bài' : index === 1 ? 'Luyện tập' : index === 2 ? 'Thử thách' : 'Vượt chặng'));

        const levels = Array.isArray(node.levels) ? node.levels : [];
        const doneLevels = levels.filter((lv) => lv?.state === 'completed').length;
        const exercises = Array.isArray(node.exercises) ? node.exercises : [];
        const exProg = resolveNodeExerciseProgress(node, {
          passedExercises: passedExercisesSet,
          skippedExercises: skippedExercisesSet,
        });
        const exercisesDone = exProg.passedCount;
        const isSkippedIncomplete = !isLocked && exProg.hasSkippedIncomplete;
        const localLesson = isStudyOrExercise ? readVideoLessonProgress(unit?.id, node?.key) : null;
        const hasRealServerStudyCompletion = Boolean(
          unit?.testedOut
          || unit?.state === 'completed'
          || (unit?.completedSections?.length || 0) > 0
          || (unit?.watchedVideoIds?.length || 0) > 0
          || exercisesDone > 0
          || doneLevels > 0,
        );

        let progress = 0;
        if (!isLocked) {
          if (isSkippedIncomplete) {
            if (node.icon === 'clipboard' && !node.hasStudyContent) {
              progress = exProg.percent;
            } else if (levels.length > 0) {
              const totalUnits = levels.length + exProg.totalCount;
              const doneUnits = doneLevels + exProg.passedCount;
              progress = Math.min(99, Math.round((doneUnits / totalUnits) * 100));
            } else {
              progress = exProg.percent;
            }
          } else if (exercises.length > 0 && node.icon === 'clipboard' && !node.hasStudyContent) {
            progress = exProg.percent;
          } else if (localLesson && typeof localLesson.pct === 'number') {
            progress = isDone && hasRealServerStudyCompletion ? Math.max(localLesson.pct, 100) : localLesson.pct;
          } else if (isDone) {
            progress = isStudyOrExercise && !hasRealServerStudyCompletion && levels.length === 0 && exercises.length === 0 ? 0 : 100;
          } else if (typeof node.progress === 'number' && Number.isFinite(node.progress)) {
            progress = Math.max(0, Math.min(100, Math.round(node.progress)));
          } else if (levels.length > 0 || exercises.length > 0) {
            const totalUnits = levels.length + exercises.length;
            const doneUnits = doneLevels + exercisesDone;
            progress = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;
          }
        }

        const effectiveDone = !isLocked && !isSkippedIncomplete && (progress >= 100 || (isDone && (!isStudyOrExercise || hasRealServerStudyCompletion || levels.length > 0 || exercises.length > 0)));
        if (isStudyOrExercise && !isGoalTrophy && !isLocked && !effectiveDone && displayLabel === 'Hoàn thành') {
          displayLabel = 'Học bài';
        }

        const easyDone = !isLocked && (isDone || levels[0]?.state === 'completed');
        const mediumDone = !isLocked && (isDone || (easyDone && levels[1]?.state === 'completed'));
        const hardDone = !isLocked && (isDone || (mediumDone && levels[2]?.state === 'completed'));
        const tiers = [
          { key: 'easy', label: 'Dễ', done: easyDone },
          { key: 'medium', label: 'Vừa', done: mediumDone },
          { key: 'hard', label: 'Khó', done: hardDone },
        ];

        const status = isLocked
          ? 'locked'
          : isSkippedIncomplete
            ? 'incomplete'
            : effectiveDone
              ? 'completed'
              : isGoalTrophy
                ? 'milestone'
                : 'active';

        const icon = isLocked
          ? 'lock'
          : isGoalTrophy
            ? 'trophy'
            : node.icon === 'clipboard'
              ? 'clipboard'
              : index === 0
                ? 'user'
                : 'graduation';

        return {
          id: index + 1,
          nodeKey: node.key,
          progressKey: `${unit?.id || 'u'}:${node.key || index}`,
          nodeState: isSkippedIncomplete ? 'incomplete' : node.state,
          isCurrent,
          isPractice: !isStudyOrExercise && !isGoalTrophy,
          tiers,
          label: displayLabel,
          progress,
          status,
          icon,
          exercisesDoneCount: exProg.passedCount,
          exercisesTotalCount: exProg.totalCount,
          exercisesSkippedCount: exProg.skippedCount,
          onClick: () => onSelectNode?.(node.key),
        };
      });
    },
    [pathItems, count, locked, nextIdx, onSelectNode, unit, lessonProgressTick],
  );

  if (!count) return null;

  return (
    <div data-theme="dewskill" className="w-full">
      <div className="dew-stepper-surface relative overflow-visible md:rounded-[26px] md:border md:border-white/95 md:bg-gradient-to-br md:from-[#EFF9FF] md:via-[#F7FDFF] md:to-[#ECFDF6] md:px-6 md:py-6 md:shadow-[inset_0_2px_0_rgba(255,255,255,0.95),0_14px_34px_-18px_rgba(14,165,233,0.2)]">
        {/* Hạt sương pha lê 3D trong suốt trang trí nền */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden md:rounded-[26px]">
          <span aria-hidden="true" className="dew-water-orb hidden md:block -top-3 right-[33%] h-12 w-12 opacity-90" />
          <span aria-hidden="true" className="dew-water-orb hidden md:block top-[48%] -left-2.5 h-8 w-8 opacity-85" />
          <span aria-hidden="true" className="dew-water-orb hidden md:block bottom-5 left-[6%] h-5 w-5 opacity-75" />
          <span aria-hidden="true" className="dew-water-orb hidden md:block bottom-4 right-[4.5%] h-10 w-10 opacity-90" />
          <span aria-hidden="true" className="dew-water-orb hidden md:block bottom-11 right-[2.5%] h-4 w-4 opacity-80" />
        </div>
        {/* Stepper Giọt Nước Pha Lê 3D */}
        <DewdropStageStepper
          stages={crystalStages}
          activeStageKey={hubSelectedKey}
          anchorRef={hubAnchorRef}
          className="md:!bg-transparent md:!border-0 md:!shadow-none md:!p-0"
        />
      </div>
    </div>
  );
}
