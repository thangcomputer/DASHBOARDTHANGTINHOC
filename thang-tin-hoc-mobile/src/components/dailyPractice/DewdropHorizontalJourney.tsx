import React, { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { resolvePathNodeDisplay } from '../../../../shared/dailyPractice/pathNodeDisplay.mjs';
import type { DpPathNode, DpPathUnit } from '../../services/dailyPracticeApi';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import { DewWaterOrb } from '../giasutinhoc24h/DewWaterOrb';
import { DewdropStageStepper, type DewdropStageInput, type DewdropStageStatus } from './DewdropStageStepper';

type PathItemInput = {
  key: string;
  node: DpPathNode;
  state: string;
};

/**
 * Bản đồ lộ trình chặng Dewdrop 3D cho tài khoản GiaSuTinHoc24h Mobile.
 * Khớp logic & màu sắc của client/src/components/student/dailyPractice/DewdropHorizontalJourney.jsx.
 */
export function DewdropHorizontalJourney({
  unit,
  pathItems = [],
  nextIdx = -1,
  hubSelectedKey = '',
  locked = false,
  onSelectNode,
  attachedTop = false,
}: {
  unit: DpPathUnit;
  pathItems: PathItemInput[];
  nextIdx?: number;
  hubSelectedKey?: string;
  locked?: boolean;
  onSelectNode?: (nodeKey: string) => void;
  attachedTop?: boolean;
}) {
  const { width } = useWindowDimensions();
  const isWideCanvas = width >= 720;
  const count = pathItems.length;

  const crystalStages = useMemo<DewdropStageInput[]>(() => {
    return pathItems.map((item, index) => {
      const node = item.node;
      const resolved = resolvePathNodeDisplay(unit, node, index, count, { lockedUnit: locked });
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
              ? 'Hoàn tất vòng cuối để vượt chủ đề'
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
      <View style={attachedTop ? styles.compactWrapAttached : styles.compactWrap}>
        {attachedTop ? (
          <DewGradientFill colors={['#F3FAFF', '#F9FDFF', '#EFFCF7']} direction="vertical" borderRadius={0} opacity={0.96} />
        ) : null}
        <DewdropStageStepper stages={crystalStages} activeStageKey={hubSelectedKey} />
      </View>
    );
  }

  return (
    <View style={[styles.container, attachedTop && styles.containerAttached]}>
      <DewGradientFill
        colors={['#EFF9FF', '#F7FDFF', '#ECFDF6']}
        direction="horizontal"
        borderRadius={attachedTop ? 0 : 26}
        opacity={0.96}
      />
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
  compactWrapAttached: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomLeftRadius: 15,
    borderBottomRightRadius: 15,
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
  containerAttached: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 15,
    borderBottomRightRadius: 15,
    borderWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 14,
    shadowOpacity: 0,
    elevation: 0,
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
