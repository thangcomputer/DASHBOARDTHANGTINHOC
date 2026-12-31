import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ArrowRight, CheckCircle2, Sparkles, X, XCircle, Zap } from 'lucide-react-native';
import {
  TRY_DEMO_PENDING_XP_KEY,
  TRY_DEMO_QUESTIONS,
  evaluateTryDemoAnswer,
  summarizeTryDemoSession,
} from '../../../shared/dailyPractice/tryDemoQuestions.mjs';
import { DewButton } from './giasutinhoc24h/DewButton';
import { Mascot } from './dailyPractice/Mascot';
import { triggerMobileHaptic, useGameSounds } from './dailyPractice/useGameSounds';

export type Try30sSummary = ReturnType<typeof summarizeTryDemoSession>;

type DemoResultItem = {
  questionId: string;
  correct: boolean;
  xpEarned: number;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  onCompleteToRegister: (summary: Try30sSummary) => void;
};

export function Try30sMiniQuizModal({ visible, onClose, onCompleteToRegister }: Props) {
  const play = useGameSounds();
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(-1);
  const [feedback, setFeedback] = useState<ReturnType<typeof evaluateTryDemoAnswer> | null>(null);
  const [results, setResults] = useState<DemoResultItem[]>([]);
  const [finishedSummary, setFinishedSummary] = useState<Try30sSummary | null>(null);

  useEffect(() => {
    if (!visible) return;
    setStepIndex(0);
    setSelectedOption(-1);
    setFeedback(null);
    setResults([]);
    setFinishedSummary(null);
  }, [visible]);

  const currentQ = TRY_DEMO_QUESTIONS[stepIndex] || TRY_DEMO_QUESTIONS[0];
  const progressPct = finishedSummary
    ? 100
    : Math.round(((stepIndex + (feedback ? 1 : 0)) / TRY_DEMO_QUESTIONS.length) * 100);
  const runningXp = results.reduce((sum, r) => sum + (Number(r.xpEarned) || 0), 0);

  const handleChooseOption = (idx: number) => {
    if (feedback || !currentQ) return;
    setSelectedOption(idx);
    const evaluation = evaluateTryDemoAnswer(currentQ.id, idx);
    setFeedback(evaluation);
    setResults((prev) => [
      ...prev,
      { questionId: currentQ.id, correct: evaluation.correct, xpEarned: evaluation.xpEarned },
    ]);
    if (evaluation.correct) {
      play('correct');
      triggerMobileHaptic('success');
    } else {
      play('wrong');
      triggerMobileHaptic('error');
    }
  };

  const handleNext = () => {
    play('tap');
    if (stepIndex + 1 < TRY_DEMO_QUESTIONS.length) {
      setStepIndex((prev) => prev + 1);
      setSelectedOption(-1);
      setFeedback(null);
      return;
    }
    const summary = summarizeTryDemoSession(results);
    void AsyncStorage.setItem(TRY_DEMO_PENDING_XP_KEY, String(summary.earnedXp)).catch(() => {});
    setFinishedSummary(summary);
    play('win');
    triggerMobileHaptic('celebration');
  };

  const mascotMood = finishedSummary
    ? 'celebrate'
    : feedback
      ? (feedback.correct ? 'happy' : 'thinking')
      : 'idle';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.logoBadge}>
                <Sparkles size={16} color="#FFFFFF" />
              </View>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={styles.headerTitle}>Học thử nhanh 30 giây</Text>
                <Text numberOfLines={1} style={styles.headerSub}>Không cần đăng nhập · Tích XP mang theo</Text>
              </View>
            </View>
            <View style={styles.headerRight}>
              <View style={styles.xpPill}>
                <Zap size={12} color="#D97706" fill="#F59E0B" />
                <Text style={styles.xpPillText}>{`+${runningXp} XP`}</Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Đóng">
                <X size={16} color="#64748B" />
              </Pressable>
            </View>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {finishedSummary ? (
              <View style={styles.finishBox}>
                <Mascot mood="celebrate" size={92} />
                <View style={styles.finishBadge}>
                  <Sparkles size={14} color="#15803D" />
                  <Text style={styles.finishBadgeText}>{finishedSummary.badgeLabel}</Text>
                </View>
                <Text style={styles.finishTitle}>
                  {`Bạn vừa nhận +${finishedSummary.earnedXp} XP khởi động!`}
                </Text>
                <Text style={styles.finishDesc}>{finishedSummary.encouragement}</Text>
                <DewButton
                  variant="primary"
                  size="md"
                  fullWidth
                  label={`Lưu +${finishedSummary.earnedXp} XP & tạo tài khoản`}
                  rightIcon={<ArrowRight size={16} color="#FFFFFF" />}
                  onPress={() => {
                    play('tap');
                    onCompleteToRegister(finishedSummary);
                  }}
                />
                <Pressable onPress={onClose} style={styles.laterBtn} accessibilityRole="button">
                  <Text style={styles.laterText}>Để sau</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.quizBox}>
                <View style={styles.promptRow}>
                  <Mascot mood={mascotMood} size={62} />
                  <View style={styles.flex}>
                    <View style={styles.qMetaRow}>
                      <Text style={styles.qCategory}>{currentQ.category}</Text>
                      <Text style={styles.qCounter}>{`Câu ${stepIndex + 1}/${TRY_DEMO_QUESTIONS.length}`}</Text>
                    </View>
                    <Text style={styles.qPrompt}>{currentQ.prompt}</Text>
                  </View>
                </View>

                <View style={styles.optionsList}>
                  {currentQ.options.map((opt, idx) => {
                    const isPicked = selectedOption === idx;
                    const isCorrectOpt = Boolean(feedback && idx === feedback.correctIndex);
                    const isWrongPicked = Boolean(feedback && isPicked && !feedback.correct);
                    return (
                      <Pressable
                        key={opt}
                        disabled={Boolean(feedback)}
                        onPress={() => handleChooseOption(idx)}
                        style={({ pressed }) => [
                          styles.optionBtn,
                          isCorrectOpt && styles.optionCorrect,
                          isWrongPicked && styles.optionWrong,
                          feedback && !isCorrectOpt && !isWrongPicked && styles.optionDimmed,
                          !feedback && pressed && styles.optionPressed,
                        ]}
                        accessibilityRole="button"
                      >
                        <Text
                          style={[
                            styles.optionText,
                            isCorrectOpt && styles.optionTextCorrect,
                            isWrongPicked && styles.optionTextWrong,
                          ]}
                        >
                          {opt}
                        </Text>
                        {isCorrectOpt ? <CheckCircle2 size={18} color="#16A34A" /> : null}
                        {isWrongPicked ? <XCircle size={18} color="#E11D48" /> : null}
                      </Pressable>
                    );
                  })}
                </View>

                {feedback ? (
                  <View style={[styles.feedbackCard, feedback.correct ? styles.feedbackOk : styles.feedbackRetry]}>
                    <View style={styles.feedbackTop}>
                      <Text style={[styles.feedbackHeading, feedback.correct ? { color: '#065F46' } : { color: '#92400E' }]}>
                        {feedback.correct ? 'Chính xác! Làm tốt lắm!' : 'Suýt nữa thì đúng rồi!'}
                      </Text>
                      {feedback.xpEarned > 0 ? (
                        <View style={styles.feedbackXpPill}>
                          <Text style={styles.feedbackXpText}>{`+${feedback.xpEarned} XP`}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.feedbackBody}>{feedback.explanation}</Text>
                    <DewButton
                      variant="primary"
                      size="sm"
                      fullWidth
                      label={stepIndex + 1 < TRY_DEMO_QUESTIONS.length ? 'Câu tiếp theo' : 'Xem tổng kết XP'}
                      rightIcon={<ArrowRight size={16} color="#FFFFFF" />}
                      onPress={handleNext}
                    />
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#F0FDF4',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
  headerSub: { color: '#15803D', fontSize: 11, fontWeight: '600', marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  xpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  xpPillText: { color: '#92400E', fontSize: 11, fontWeight: '800' },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  progressTrack: { height: 5, backgroundColor: '#F1F5F9' },
  progressFill: { height: '100%', backgroundColor: '#22C55E' },
  body: { padding: 18 },
  quizBox: { gap: 14 },
  promptRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  qMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  qCategory: { color: '#64748B', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  qCounter: { color: '#15803D', fontSize: 11, fontWeight: '800' },
  qPrompt: { color: '#0F172A', fontSize: 15, fontWeight: '800', lineHeight: 21 },
  optionsList: { gap: 8 },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  optionPressed: { backgroundColor: '#F0FDF4', borderColor: '#4ADE80' },
  optionCorrect: { borderColor: '#22C55E', backgroundColor: '#F0FDF4' },
  optionWrong: { borderColor: '#FB7185', backgroundColor: '#FFF1F2' },
  optionDimmed: { opacity: 0.6 },
  optionText: { flex: 1, color: '#1E293B', fontSize: 14, fontWeight: '700' },
  optionTextCorrect: { color: '#14532D' },
  optionTextWrong: { color: '#881337' },
  feedbackCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  feedbackOk: { borderColor: '#A7F3D0', backgroundColor: '#ECFDF5' },
  feedbackRetry: { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
  feedbackTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  feedbackHeading: { fontSize: 13, fontWeight: '800' },
  feedbackXpPill: { backgroundColor: '#16A34A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  feedbackXpText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  feedbackBody: { color: '#334155', fontSize: 12.5, lineHeight: 18, fontWeight: '500', marginBottom: 4 },
  finishBox: { alignItems: 'center', gap: 12, paddingVertical: 6 },
  finishBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  finishBadgeText: { color: '#15803D', fontSize: 12, fontWeight: '800' },
  finishTitle: { color: '#0F172A', fontSize: 19, fontWeight: '900', textAlign: 'center' },
  finishDesc: { color: '#475569', fontSize: 13, lineHeight: 19, textAlign: 'center', marginBottom: 6 },
  laterBtn: { paddingVertical: 8, paddingHorizontal: 16, marginTop: Platform.OS === 'web' ? 2 : 0 },
  laterText: { color: '#64748B', fontSize: 13, fontWeight: '700' },
});
