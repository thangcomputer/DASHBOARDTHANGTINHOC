import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Celebration } from './Celebration';
import { PracticeReviewModal } from './PracticeReviewModal';
import { StreakCelebrationModal } from './StreakCelebrationModal';
import { StageUnlockBadgeModal } from './StageUnlockBadgeModal';
import { ShareAchievementModal, type ShareAchievementData } from '../ShareAchievementModal';
import { resolvePracticeFinishState } from '../../../../shared/dailyPractice/finishResultState.mjs';
import {
  buildDewCelebrationQueue,
  canShowStreakCelebrationToday,
  getVnTodayKey,
  type CelebrationQueueItem,
} from '../../utils/dewCelebrationQueue';
import type { GameSound } from './useGameSounds';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import type { DpSummary, DpTopicPath } from '../../services/dailyPracticeApi';

export function PracticeFinishOverlay({
  summary,
  isGiaSuTinHoc24h = false,
  pathTopics = [],
  play,
  visible,
  onDismiss,
  onContinue,
  onReplay,
  onRelatedVideo,
  inlineOverlay = false,
}: {
  summary: DpSummary;
  isGiaSuTinHoc24h?: boolean;
  pathTopics?: DpTopicPath[];
  play: (s: GameSound) => void;
  visible: boolean;
  onDismiss: () => void;
  onContinue: () => void;
  onReplay?: () => void;
  onRelatedVideo?: () => void;
  /** Hiện như lớp phủ thường khi màn cha đã nằm trong Modal (tránh Modal lồng nhau trên iOS). */
  inlineOverlay?: boolean;
}) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const [shareData, setShareData] = useState<ShareAchievementData | null>(null);
  const [celebrationQueue, setCelebrationQueue] = useState<CelebrationQueueItem[]>([{ type: 'completion' }]);
  const [queueIdx, setQueueIdx] = useState(0);
  const insets = useSafeAreaInsets();
  const reviewItems = (summary.reviewAll?.length ? summary.reviewAll : summary.review) || [];

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setQueueIdx(0);

    if (!isGiaSuTinHoc24h) {
      setCelebrationQueue([{ type: 'completion' }]);
      return () => { alive = false; };
    }

    const finishState = resolvePracticeFinishState(summary);
    triggerDewHaptic(finishState.passed ? 'complete' : 'wrong');

    const todayKey = getVnTodayKey();
    void canShowStreakCelebrationToday(todayKey)
      .then((canShowStreak) => {
        if (!alive) return;
        const nextQueue = buildDewCelebrationQueue(summary, {
          pathTopics,
          todayKey,
          canShowStreak,
        });
        setCelebrationQueue(nextQueue.length ? nextQueue : [{ type: 'completion' }]);
      })
      .catch(() => {
        if (!alive) return;
        const nextQueue = buildDewCelebrationQueue(summary, {
          pathTopics,
          todayKey,
          canShowStreak: false,
        });
        setCelebrationQueue(nextQueue.length ? nextQueue : [{ type: 'completion' }]);
      });

    return () => { alive = false; };
  }, [visible, isGiaSuTinHoc24h, summary, pathTopics]);

  const currentStep = celebrationQueue[queueIdx] || { type: 'completion' as const };

  const handleAdvanceQueue = () => {
    if (queueIdx + 1 < celebrationQueue.length) {
      setQueueIdx((prev) => prev + 1);
      return;
    }
    onContinue();
  };

  const body = (
    <View style={[styles.backdrop, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        {isGiaSuTinHoc24h && currentStep.type === 'stage_unlock' ? (
          <StageUnlockBadgeModal
            currentStageTitle={currentStep.currentStageTitle}
            nextStageTitle={currentStep.nextStageTitle}
            badgeTitle={currentStep.badgeTitle}
            xpReward={currentStep.xpReward}
            topicCompleted={currentStep.topicCompleted}
            showInlineStreak={currentStep.showInlineStreak}
            streakDays={currentStep.streakDays}
            todayKey={currentStep.todayKey}
            summary={summary}
            play={play}
            onEnterNextStage={handleAdvanceQueue}
            onShare={(data) => setShareData(data)}
            onClose={onDismiss}
          />
        ) : isGiaSuTinHoc24h && currentStep.type === 'streak' ? (
          <StreakCelebrationModal
            streakDays={currentStep.streakDays}
            week={currentStep.week}
            todayKey={currentStep.todayKey}
            play={play}
            onContinue={handleAdvanceQueue}
            onClose={onDismiss}
          />
        ) : (
          <Celebration
            summary={summary}
            isGiaSuTinHoc24h={isGiaSuTinHoc24h}
            play={play}
            onDone={handleAdvanceQueue}
            onClose={onDismiss}
            onReviewResults={() => setReviewOpen(true)}
            onReplay={onReplay}
            onShare={(data) => setShareData(data)}
          />
        )}
      </ScrollView>
      <PracticeReviewModal
        review={reviewItems}
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        inlineOverlay
      />
      <ShareAchievementModal
        visible={Boolean(shareData)}
        onClose={() => setShareData(null)}
        data={shareData}
        inlineOverlay
      />
    </View>
  );

  if (inlineOverlay) {
    return visible ? <View style={[StyleSheet.absoluteFill, styles.inlineLayer]}>{body}</View> : null;
  }

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (reviewOpen) {
            setReviewOpen(false);
            return;
          }
          if (shareData) {
            setShareData(null);
            return;
          }
          onDismiss();
        }}
      >
        {body}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  inlineLayer: { zIndex: 95 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.68)',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
});
