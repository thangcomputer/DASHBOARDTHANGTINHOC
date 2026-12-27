import { pathNodeMapLabel } from './pathNodeNudge.mjs';
import { resolveNodeExerciseProgress } from './nodeExerciseProgress.mjs';

/**
 * Chuẩn hóa nhãn, trạng thái hiệu lực và % tiến độ cho từng mốc (hạt nước) trên cả Banner, Stepper & Modal Lộ trình.
 */
export function resolvePathNodeDisplay(
  unit,
  node = {},
  index = 0,
  totalNodes = 0,
  { lockedUnit = false, localLessonPct = null } = {},
) {
  const isMilestone = node.icon === 'crown' || (totalNodes >= 2 && index === totalNodes - 1);
  const isStudyOrExercise = index === 0 || node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard';
  const isLocked = Boolean(lockedUnit || node.state === 'locked');
  const isRawDone = !isLocked && node.state === 'completed';

  const rawLabel = pathNodeMapLabel(node);
  let displayLabel = isMilestone && (!rawLabel || rawLabel === 'Hoàn thành' || rawLabel === 'Vượt chặng')
    ? 'Hoàn thành'
    : (rawLabel || (index === 0 ? 'Học bài' : index === 1 ? 'Luyện tập' : index === 2 ? 'Thử thách' : 'Hoàn thành'));

  const levels = Array.isArray(node.levels) ? node.levels : [];
  const doneLevels = levels.filter((lv) => lv?.state === 'completed').length;
  const exercises = Array.isArray(node.exercises) ? node.exercises : [];
  const passedSet = new Set(Array.isArray(unit?.passedExercises) ? unit.passedExercises : []);
  const skippedSet = new Set(Array.isArray(unit?.skippedExercises) ? unit.skippedExercises : []);

  const exProg = resolveNodeExerciseProgress(node, {
    passedExercises: passedSet,
    skippedExercises: skippedSet,
  });
  const exercisesDone = exProg.passedCount;
  const isSkippedIncomplete = !isLocked && exProg.hasSkippedIncomplete;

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
    } else if (typeof localLessonPct === 'number' && Number.isFinite(localLessonPct)) {
      progress = isRawDone && hasRealServerStudyCompletion ? Math.max(localLessonPct, 100) : localLessonPct;
    } else if (isRawDone) {
      progress = isStudyOrExercise && !hasRealServerStudyCompletion && levels.length === 0 && exercises.length === 0
        ? 0
        : 100;
    } else if (typeof node.progress === 'number' && Number.isFinite(node.progress)) {
      progress = Math.max(0, Math.min(100, Math.round(node.progress)));
    } else if (levels.length > 0 || exercises.length > 0) {
      const totalUnits = levels.length + exercises.length;
      const doneUnits = doneLevels + exercisesDone;
      progress = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;
    }
  }

  const effectiveDone = !isLocked && !isSkippedIncomplete && (
    progress >= 100
    || (isRawDone && (!isStudyOrExercise || hasRealServerStudyCompletion || levels.length > 0 || exercises.length > 0))
  );

  if (isStudyOrExercise && !isMilestone && !isLocked && !effectiveDone && displayLabel === 'Hoàn thành') {
    displayLabel = 'Học bài';
  }

  const effectiveState = isLocked
    ? 'locked'
    : isSkippedIncomplete
      ? 'incomplete'
      : effectiveDone
        ? 'completed'
        : 'active';

  return {
    isMilestone,
    isStudyOrExercise,
    isLocked,
    isDone: isRawDone,
    isSkippedIncomplete,
    hasRealServerStudyCompletion,
    progress,
    effectiveDone,
    effectiveState,
    displayLabel,
    levels,
    doneLevels,
    exercises,
    exProg,
  };
}
