import React, { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { pathNodeMapLabel } from '../../../../shared/dailyPractice/pathNodeNudge.mjs';
import { resolveNodeExerciseProgress } from '../../../../shared/dailyPractice/nodeExerciseProgress.mjs';
import type { DpPathNode, DpPathUnit } from '../../services/dailyPracticeApi';
import { DewGradientFill } from '../dewskill/DewGradientFill';
import { DewWaterOrb } from '../dewskill/DewWaterOrb';
import { DewdropStageStepper, type DewdropStageInput, type DewdropStageStatus } from './DewdropStageStepper';

type PathItemInput = {
  key: string;
  node: DpPathNode;
  state: string;
};

/**
 * Bản đồ lộ trình chặng Dewdrop 3D cho tài khoản DewSkill Mobile.
 * Khớp logic & màu sắc của client/src/components/student/dailyPractice/DewdropHorizontalJourney.jsx.
 */
export function DewdropHorizontalJourney({
  unit,
  pathItems = [],
  nextIdx = -1,
  hubSelectedKey = '',
  locked = false,
  onSelectNode,
}: {
  unit: DpPathUnit;
  pathItems: PathItemInput[];
  nextIdx?: number;
  hubSelectedKey?: string;
  locked?: boolean;
  onSelectNode?: (nodeKey: string) => void;
}) {
  const { width } = useWindowDimensions();
  const isWideCanvas = width >= 720;
  const count = pathItems.length;

  const crystalStages = useMemo<DewdropStageInput[]>(() => {
    const passedSet = new Set(Array.isArray(unit?.passedExercises) ? unit.passedExercises : []);
    const skippedSet = new Set(Array.isArray(unit?.skippedExercises) ? unit.skippedExercises : []);
    return pathItems.map((item, index) => {
      const node = item.node;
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

      const effectiveDone = !isLocked && !isSkippedIncomplete && (
        progress >= 100
        || (isDone && (!isStudyOrExercise || hasRealServerStudyCompletion || levels.length > 0 || exercises.length > 0))
      );
      if (isStudyOrExercise && !isGoalTrophy && !isLocked && !effectiveDone && displayLabel === 'Hoàn thành') {
        displayLabel = 'Học bài';
      }

      const status: DewdropStageStatus = isLocked
        ? 'locked'
        : isSkippedIncomplete
          ? 'incomplete'
          : effectiveDone
            ? 'completed'
            : isGoalTrophy
              ? 'milestone'
              : 'active';

      const easyDone = !isLocked && (isDone || levels[0]?.state === 'completed');
      const mediumDone = !isLocked && (isDone || (easyDone && levels[1]?.state === 'completed'));
      const hardDone = !isLocked && (isDone || (mediumDone && levels[2]?.state === 'completed'));
      const tiers = [
        { key: 'easy', done: easyDone },
        { key: 'medium', done: mediumDone },
        { key: 'hard', done: hardDone },
      ];

      const subtitle = isLocked
        ? 'Hoàn thành vòng trước để mở'
        : isSkippedIncomplete
          ? `Đã làm ${exProg.passedCount}/${exProg.totalCount} câu · Bấm để làm tiếp`
          : effectiveDone
            ? 'Đã hoàn thành · Chạm để xem lại'
            : isGoalTrophy
              ? 'Hoàn tất vòng cuối để vượt chặng'
              : isCurrent
                ? (progress > 0 ? `Đang học · ${progress}%` : 'Chạm để bắt đầu ngay')
                : (progress > 0 ? `Đã đạt ${progress}%` : 'Đã mở khóa');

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
        subtitle,
        progress,
        status,
        icon,
        exercisesDoneCount: exProg.passedCount,
        exercisesTotalCount: exProg.totalCount,
        exercisesSkippedCount: exProg.skippedCount,
        onClick: () => onSelectNode?.(node.key),
      };
    });
  }, [count, locked, nextIdx, onSelectNode, pathItems, unit]);

  if (!count) return null;

  if (!isWideCanvas) {
    return (
      <View style={styles.compactWrap}>
        <DewdropStageStepper stages={crystalStages} activeStageKey={hubSelectedKey} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <DewGradientFill colors={['#EFF9FF', '#F7FDFF', '#ECFDF6']} direction="horizontal" borderRadius={26} opacity={0.96} />
      <DewWaterOrb size={44} opacity={0.85} style={styles.orbTopRight} />
      <DewWaterOrb size={28} opacity={0.8} style={styles.orbMidLeft} />
      <DewWaterOrb size={18} opacity={0.72} style={styles.orbBottomLeft} />
      <DewWaterOrb size={38} opacity={0.85} style={styles.orbBottomRight} />
      <DewdropStageStepper stages={crystalStages} activeStageKey={hubSelectedKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  compactWrap: {
    width: '100%',
  },
  container: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 18,
    shadowColor: '#0EA5E9',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  orbTopRight: {
    top: -10,
    right: '33%',
  },
  orbMidLeft: {
    top: '46%',
    left: -8,
  },
  orbBottomLeft: {
    bottom: 16,
    left: 24,
  },
  orbBottomRight: {
    bottom: 14,
    right: 18,
  },
});
