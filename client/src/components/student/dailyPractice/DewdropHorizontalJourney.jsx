import { useEffect, useMemo, useState } from 'react';
import { resolvePathNodeDisplay } from '../../../../../shared/dailyPractice/pathNodeDisplay.mjs';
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
  attachedTop = false,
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
      return pathItems.map((item, index) => {
        const node = item.node || {};
        const isStudyNode = index === 0 || node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard';
        const localLesson = isStudyNode ? readVideoLessonProgress(unit?.id, node?.key) : null;
        const resolved = resolvePathNodeDisplay(unit, node, index, count, {
          lockedUnit: locked,
          localLessonPct: localLesson && typeof localLesson.pct === 'number' ? localLesson.pct : null,
        });
        const {
          isMilestone: isGoalTrophy,
          isStudyOrExercise,
          isLocked,
          isDone,
          isSkippedIncomplete,
          progress,
          effectiveDone,
          displayLabel,
          levels,
          exProg,
        } = resolved;
        const isCurrent = !isLocked && !effectiveDone && (index === nextIdx || (nextIdx < 0 && node.state === 'active'));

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
    <div data-theme="giasutinhoc24h" className="w-full">
      <div
        className={attachedTop
          ? 'dew-stepper-surface relative overflow-visible rounded-t-none rounded-b-[15px] border-0 bg-gradient-to-br from-[#EFF9FF]/90 via-[#F7FDFF] to-[#ECFDF6]/90 px-3.5 py-4 shadow-none md:px-6 md:py-5'
          : 'dew-stepper-surface relative overflow-visible md:rounded-[26px] md:border md:border-white/95 md:bg-gradient-to-br md:from-[#EFF9FF] md:via-[#F7FDFF] md:to-[#ECFDF6] md:px-6 md:py-6 md:shadow-[inset_0_2px_0_rgba(255,255,255,0.95),0_14px_34px_-18px_rgba(14,165,233,0.2)]'}
      >
        {/* Hạt sương pha lê 3D trong suốt trang trí nền */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden ${attachedTop ? 'rounded-b-[15px]' : 'md:rounded-[26px]'}`}
        >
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
