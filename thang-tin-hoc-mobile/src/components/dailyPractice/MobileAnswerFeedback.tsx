import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BookOpen, Check, ChevronRight, Flame, Sparkles, Star, Volume2, X, Zap } from 'lucide-react-native';
import type { DpAnswerResult, DpQuestion } from '../../services/dailyPracticeApi';
import { Mascot } from './Mascot';
import { DewSkillMascotAvatar } from './DewSkillMascotAvatar';
import { XPRewardBurst } from './XPRewardBurst';
import { DewButton } from '../dewskill/DewButton';
import { DewGradientFill } from '../dewskill/DewGradientFill';
import { DewWaterOrb } from '../dewskill/DewWaterOrb';
import type { GameSound } from './useGameSounds';
import {
  cancelMascotSpeech,
  getMascotFeedbackLine,
  speakMascot,
  type DewVoiceLang,
} from '../../utils/dewMascotVoice';
import { PLAY_QUESTION_CHROME } from '../../../../shared/dailyPractice/playQuestionChrome.mjs';

const FEEDBACK_STATUS = PLAY_QUESTION_CHROME.feedbackStatus;

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const DEW_GREEN = '#16A34A';
const DEW_GREEN_DARK = '#15803D';

const CONFETTI_SPECS = [
  { dx: -82, dy: -62, rot: '220deg', color: '#22C55E', w: 8, h: 5 },
  { dx: -56, dy: -82, rot: '-185deg', color: '#38BDF8', w: 7, h: 7 },
  { dx: -26, dy: -92, rot: '165deg', color: '#F59E0B', w: 9, h: 5 },
  { dx: 12, dy: -94, rot: '-210deg', color: '#FB7185', w: 7, h: 5 },
  { dx: 42, dy: -80, rot: '240deg', color: '#A855F7', w: 8, h: 6 },
  { dx: 78, dy: -56, rot: '-195deg', color: '#4ADE80', w: 7, h: 5 },
  { dx: -68, dy: -28, rot: '190deg', color: '#FBBF24', w: 6, h: 6 },
  { dx: -38, dy: -48, rot: '-240deg', color: '#F472B6', w: 8, h: 4 },
  { dx: 34, dy: -52, rot: '175deg', color: '#60A5FA', w: 8, h: 5 },
  { dx: 68, dy: -26, rot: '-205deg', color: '#F97316', w: 6, h: 6 },
  { dx: -14, dy: -62, rot: '150deg', color: '#22C55E', w: 6, h: 6 },
  { dx: 16, dy: -66, rot: '-160deg', color: '#FACC15', w: 7, h: 4 },
  { dx: -92, dy: -36, rot: '260deg', color: '#34D399', w: 6, h: 6 },
  { dx: 92, dy: -36, rot: '-250deg', color: '#FDE047', w: 7, h: 4 },
  { dx: -4, dy: -102, rot: '200deg', color: '#60A5FA', w: 7, h: 5 },
  { dx: 54, dy: -40, rot: '-170deg', color: '#FB7185', w: 6, h: 6 },
];

function CorrectConfettiBurst({ xpAmount, burstKey }: { xpAmount: number; burstKey: string }) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 950,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [burstKey, progress]);

  const opacity = progress.interpolate({
    inputRange: [0, 0.12, 0.72, 1],
    outputRange: [0, 1, 0.9, 0],
  });
  const xpTranslateY = progress.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [12, -16, -42],
  });
  const xpScale = progress.interpolate({
    inputRange: [0, 0.22, 0.8, 1],
    outputRange: [0.65, 1.08, 1, 0.9],
  });

  return (
    <View pointerEvents="none" style={styles.burstAnchor}>
      {CONFETTI_SPECS.map((piece, idx) => (
        <Animated.View
          key={idx}
          style={{
            position: 'absolute',
            width: piece.w,
            height: piece.h,
            borderRadius: 2,
            backgroundColor: piece.color,
            opacity,
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, piece.dx],
                }),
              },
              {
                translateY: progress.interpolate({
                  inputRange: [0, 0.65, 1],
                  outputRange: [0, piece.dy, piece.dy + 26],
                }),
              },
              {
                rotate: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', piece.rot],
                }),
              },
              {
                scale: progress.interpolate({
                  inputRange: [0, 0.25, 1],
                  outputRange: [0.5, 1.12, 0.78],
                }),
              },
            ],
          }}
        />
      ))}
      {xpAmount > 0 ? (
        <Animated.View
          style={[
            styles.floatingXpPill,
            {
              opacity,
              transform: [{ translateY: xpTranslateY }, { scale: xpScale }],
            },
          ]}
        >
          <Text style={styles.floatingXpText}>{`+${xpAmount} XP`}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

export function buildMobileConciseSummary(question: DpQuestion | null | undefined, result: DpAnswerResult): string {
  const answerText = String(result?.correctAnswer?.text || '').trim();
  const promptText = String(question?.prompt || '').trim();
  const explanationText = String(result?.explanation || '').trim();

  if (result?.correct) {
    if (promptText && answerText) {
      const cleanedPrompt = promptText
        .replace(/\s*(nghĩa là gì|là gì|dùng để làm gì|có tác dụng gì|viết tắt của từ gì)\s*\??$/i, '')
        .replace(/\?+$/, '')
        .trim();
      if (cleanedPrompt && cleanedPrompt.length <= 42 && cleanedPrompt.toLowerCase() !== promptText.toLowerCase()) {
        const cleanAns = answerText.replace(/\.+$/, '');
        return `${cleanedPrompt} = ${cleanAns}.`;
      }
      if (answerText.length <= 80) {
        const cleanAns = answerText.replace(/\.+$/, '');
        return `${cleanAns}.`;
      }
    }
    if (explanationText) return explanationText;
    return 'Bạn đã nắm vững kiến thức câu hỏi này.';
  }

  if (answerText) {
    return `Đáp án đúng: ${answerText}`;
  }
  if (explanationText) {
    return explanationText;
  }
  return 'Hãy xem phần giải thích để nhớ kỹ kiến thức nhé!';
}

function normalizeExplanationBody(explanation: string | undefined, answerText: string) {
  const raw = String(explanation || '').trim();
  const ans = String(answerText || '').trim();
  if (!raw) return '';

  let body = raw;
  if (ans) {
    const exactPrefix = new RegExp(`^đáp án đúng\\s*[:：]\\s*${ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\.?`, 'i');
    body = body.replace(exactPrefix, '').trim();
  }
  if (/^đáp án đúng/i.test(body)) {
    const inner = body.replace(/^đáp án đúng\s*[:：]\s*/i, '').replace(/\.+\s*$/, '').trim();
    if (ans && inner.toLowerCase() === ans.toLowerCase()) return '';
    body = inner;
  }
  return body;
}

export function MobileAnswerFeedback({
  question,
  result,
  confirmedXp = 0,
  feedbackTitle = '',
  busy = false,
  play,
  onNext,
  xpDisabled = false,
  rewardKey = '',
  explainOpen: explainOpenProp,
  onExplainOpenChange,
  isDewSkill = false,
  combo = 0,
  spokenLine = '',
  isSpeaking = false,
  user = null,
  language = 'vi',
}: {
  question?: DpQuestion | null;
  result: DpAnswerResult;
  confirmedXp?: number;
  feedbackTitle?: string;
  busy?: boolean;
  play: (sound: GameSound) => void;
  onNext: () => void;
  xpDisabled?: boolean;
  rewardKey?: string;
  explainOpen?: boolean;
  onExplainOpenChange?: (open: boolean) => void;
  isDewSkill?: boolean;
  combo?: number;
  spokenLine?: string;
  isSpeaking?: boolean;
  user?: { fullName?: string; displayName?: string; name?: string; id?: string } | null;
  language?: DewVoiceLang;
}) {
  const isCorrect = Boolean(result.correct);
  const [explainLocal, setExplainLocal] = useState(false);
  const explainControlled = typeof onExplainOpenChange === 'function';
  const explainOpen = explainControlled ? Boolean(explainOpenProp) : explainLocal;
  const setExplainOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const value = typeof next === 'function' ? next(explainOpen) : next;
    if (explainControlled) onExplainOpenChange(value);
    else setExplainLocal(value);
  };

  const slideAnim = useRef(new Animated.Value(0)).current;
  const checkPop = useRef(new Animated.Value(0.5)).current;
  const xpPop = useRef(new Animated.Value(0.65)).current;
  const mascotBounce = useRef(new Animated.Value(0)).current;

  const feedbackType = !isCorrect ? 'wrong' : (combo >= 3 ? 'combo' : 'correct');
  const fallbackLine = useMemo(() => {
    if (!isDewSkill || spokenLine) return '';
    return getMascotFeedbackLine(feedbackType, user, language, 0);
  }, [isDewSkill, spokenLine, feedbackType, user, language]);

  const feedbackLine = spokenLine || fallbackLine;

  useEffect(() => {
    setExplainOpen(false);
    slideAnim.setValue(0);
    checkPop.setValue(0.45);
    xpPop.setValue(0.55);
    mascotBounce.setValue(0);

    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 1,
        friction: 7,
        tension: 110,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(checkPop, {
        toValue: 1,
        friction: 5,
        tension: 170,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(xpPop, {
        toValue: 1,
        friction: 5.5,
        tension: 150,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      isCorrect
        ? Animated.sequence([
          Animated.spring(mascotBounce, {
            toValue: 1,
            friction: 4,
            tension: 190,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.spring(mascotBounce, {
            toValue: 0,
            friction: 6,
            tension: 120,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ])
        : Animated.sequence([
          Animated.timing(mascotBounce, { toValue: -1, duration: 60, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(mascotBounce, { toValue: 1, duration: 65, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(mascotBounce, { toValue: -0.6, duration: 60, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(mascotBounce, { toValue: 0, duration: 55, useNativeDriver: USE_NATIVE_DRIVER }),
        ]),
    ]).start();
  }, [result, isCorrect, slideAnim, checkPop, xpPop, mascotBounce]);

  const practiceOnly = Boolean((result as { practiceOnly?: boolean }).practiceOnly);
  const bannerLabel = isCorrect ? 'Chính xác!' : 'Chưa chính xác';
  const conciseLine = buildMobileConciseSummary(question, result);
  const answerText = String(result.correctAnswer?.text || '').trim();
  const detailExplanation = normalizeExplanationBody(result.explanation, answerText);
  const explainTitle = String(question?.prompt || '').replace(/\?+$/, '').trim();
  const mascotMood = isCorrect ? 'happy' : 'thinking';

  if (isDewSkill) {
    const isEn = String(language || 'vi').toLowerCase().startsWith('en');
    const isComboState = isCorrect && combo >= 3;
    const correctIndex = (result.correctAnswer as { correctIndex?: number } | undefined)?.correctIndex;
    const correctKey = typeof correctIndex === 'number' && Number.isInteger(correctIndex) && correctIndex >= 0
      ? String.fromCharCode(65 + correctIndex)
      : '';

    return (
      <View style={styles.dewFeedbackOuter}>
        {isCorrect ? (
          <CorrectConfettiBurst
            xpAmount={practiceOnly ? 0 : (confirmedXp > 0 ? confirmedXp : 5)}
            burstKey={`${rewardKey || question?.id || 'ok'}`}
          />
        ) : null}

        <Animated.View
          style={[
            styles.dewFeedbackCard,
            isComboState
              ? styles.dewFeedbackCardCombo
              : isCorrect
                ? styles.dewFeedbackCardOk
                : styles.dewFeedbackCardBad,
            {
              opacity: slideAnim,
              transform: [
                {
                  translateY: slideAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [90, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <DewGradientFill
            colors={
              isComboState
                ? ['#F7FEE7', '#ECFCCB', '#DCFCE7']
                : isCorrect
                  ? ['#F7FEE7', '#DCFCE7']
                  : ['#FEF2F2', '#FEE2E2']
            }
            direction="vertical"
            borderRadius={26}
          />

          {/* Hàng tiêu đề 3 trạng thái: Đúng / Combo x3 / Chưa đúng */}
          <View style={styles.dewSheetHeaderRow}>
            {isComboState ? (
              <>
                <Animated.View style={[styles.dewComboBadge, { transform: [{ scale: checkPop }] }]}>
                  <Flame size={13} color="#FFFFFF" fill="#FDE68A" />
                  <Text style={styles.dewComboBadgeText}>{`COMBO x${combo}`}</Text>
                </Animated.View>
                {confirmedXp > 0 && !practiceOnly ? (
                  <Animated.View style={[styles.dewComboXpBadge, { transform: [{ scale: xpPop }] }]}>
                    <Zap size={12} color="#451A03" fill="#451A03" />
                    <Text style={styles.dewComboXpText}>{`+${confirmedXp} XP`}</Text>
                  </Animated.View>
                ) : null}
              </>
            ) : isCorrect ? (
              <>
                <View style={styles.dewStatusLeft}>
                  <Animated.View style={[styles.dewCheckCircle, { transform: [{ scale: checkPop }] }]}>
                    <Check size={14} color="#FFFFFF" strokeWidth={3} />
                  </Animated.View>
                  <Text style={styles.dewStatusTitle}>{isEn ? 'Correct!' : 'Chính xác!'}</Text>
                </View>
                {confirmedXp > 0 && !practiceOnly ? (
                  <Animated.View style={[styles.dewOkXpBadge, { transform: [{ scale: xpPop }] }]}>
                    <Text style={styles.dewOkXpText}>{`+${confirmedXp} XP`}</Text>
                  </Animated.View>
                ) : null}
              </>
            ) : (
              <View style={styles.dewStatusLeft}>
                <Animated.View style={[styles.dewWrongCircle, { transform: [{ scale: checkPop }] }]}>
                  <X size={14} color="#FFFFFF" strokeWidth={3} />
                </Animated.View>
                <View>
                  <Text style={styles.dewStatusTitle}>{isEn ? 'Not quite right' : 'Chưa chính xác'}</Text>
                  {correctKey ? (
                    <Text style={styles.dewWrongSub}>
                      {isEn ? `Correct answer: ${correctKey}` : `Đáp án đúng: ${correctKey}`}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}
          </View>

          {/* Hàng giữa: Hạt Nước + Bong bóng thoại kính mờ + nút loa nghe lại */}
          <View style={styles.dewBubbleRow}>
            <Animated.View
              style={{
                transform: isCorrect
                  ? [
                    { translateY: mascotBounce.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) },
                    { scale: mascotBounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.09] }) },
                  ]
                  : [{ translateX: mascotBounce.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }],
              }}
            >
              <DewSkillMascotAvatar size={56} userId={user?.id} />
            </Animated.View>

            <View style={styles.dewBubbleWrap}>
              <View pointerEvents="none" style={styles.dewBubblePointer} />
              <Text style={styles.dewBubbleText}>{feedbackLine}</Text>
              <Pressable
                onPress={() => speakMascot(feedbackLine, { lang: language, force: true })}
                style={[
                  styles.dewBubbleSpeakerBtn,
                  { backgroundColor: isCorrect ? '#16A34A' : '#EF4444' },
                ]}
                accessibilityRole="button"
                accessibilityLabel={isEn ? 'Replay mascot voice' : 'Nghe lại giọng đọc'}
              >
                <Volume2 size={14} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {/* Hàng dưới: 2 nút Giải thích & Tiếp tục (xanh khi đúng, đỏ san hô khi sai) */}
          <View style={styles.dewActionsRow}>
            <Pressable
              onPress={() => {
                play('tap');
                setExplainOpen(true);
              }}
              style={styles.dewExplainBtn}
              accessibilityRole="button"
            >
              <BookOpen size={15} color="#1E293B" />
              <Text style={styles.dewExplainBtnText}>{isEn ? 'Explain' : 'Giải thích'}</Text>
            </Pressable>

            <View style={{ flex: 1 }}>
              {isCorrect ? (
                <DewButton
                  variant="primary"
                  size="md"
                  fullWidth
                  loading={busy}
                  disabled={busy}
                  label={isEn ? 'Continue' : 'Tiếp tục'}
                  rightIcon={<CtaArrowBadge size="md" />}
                  onPress={() => {
                    play('tap');
                    cancelMascotSpeech();
                    onNext();
                  }}
                />
              ) : (
                <Pressable
                  disabled={busy}
                  onPress={() => {
                    play('tap');
                    cancelMascotSpeech();
                    onNext();
                  }}
                  style={[
                    styles.dewDangerContinueBtn,
                    busy && { opacity: 0.55 },
                  ]}
                  accessibilityRole="button"
                >
                  <DewGradientFill colors={['#F87171', '#EF4444', '#DC2626']} direction="vertical" borderRadius={999} />
                  {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                  <Text style={styles.dewDangerContinueText}>
                    {isEn ? 'Continue' : 'Tiếp tục'}
                  </Text>
                  {!busy ? <CtaArrowBadge size="md" style={{ zIndex: 2 }} /> : null}
                </Pressable>
              )}
            </View>
          </View>
        </Animated.View>

        {/* Bottom Sheet "Giải thích nhanh" */}
        <Modal
          visible={explainOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setExplainOpen(false)}
        >
          <View style={styles.sheetRoot}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setExplainOpen(false)}
              accessibilityLabel="Đóng giải thích nhanh"
            />
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleRow}>
                  <View style={styles.sheetIconCircle}>
                    <BookOpen size={16} color="#16A34A" />
                  </View>
                  <Text style={styles.sheetTitle}>
                    {isEn ? 'Quick explanation' : 'Giải thích nhanh'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setExplainOpen(false)}
                  style={styles.sheetCloseBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng"
                >
                  <X size={16} color="#64748B" />
                </Pressable>
              </View>

              {answerText ? (
                <View style={styles.sheetAnswerBox}>
                  <Text style={styles.sheetBoxLabel}>
                    {isEn ? 'CORRECT ANSWER' : 'ĐÁP ÁN ĐÚNG'}
                  </Text>
                  <Text style={styles.sheetAnswerText}>
                    {correctKey ? `${correctKey} · ${answerText}` : answerText}
                  </Text>
                </View>
              ) : null}

              <View style={styles.sheetTipBox}>
                <Text style={styles.sheetTipLabel}>
                  {isEn ? 'MEMORY TIP & EXPLANATION' : 'MẸO NHỚ & GIẢI THÍCH'}
                </Text>
                <Text style={styles.sheetTipText}>
                  {detailExplanation || (isEn
                    ? 'Review the highlighted correct answer above to remember it for next time.'
                    : 'Ghi nhớ đáp án đúng ở trên để áp dụng nhanh cho các câu tương tự nhé!')}
                </Text>
              </View>

              <DewButton
                variant="primary"
                size="md"
                fullWidth
                loading={busy}
                disabled={busy}
                label={isEn ? 'Got it, continue' : 'Đã hiểu, tiếp tục'}
                rightIcon={<CtaArrowBadge size="md" />}
                onPress={() => {
                  play('tap');
                  setExplainOpen(false);
                  cancelMascotSpeech();
                  onNext();
                }}
              />
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  return (
    <View style={styles.outerWrap}>
      {isCorrect ? (
        <CorrectConfettiBurst
          xpAmount={practiceOnly ? 0 : (confirmedXp > 0 ? confirmedXp : 5)}
          burstKey={`${rewardKey || question?.id || 'ok'}`}
        />
      ) : null}
      <Animated.View
        style={[
          styles.card,
          isCorrect ? styles.cardOk : styles.cardBad,
          {
            opacity: slideAnim,
            transform: [
              {
                translateY: slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [14, 0],
                }),
              },
            ],
          },
        ]}
      >
        <DewGradientFill
          colors={isCorrect ? ['#DCFCE7', '#F0FDF4'] : ['#FFF1F2', '#FFF5F5']}
          direction="horizontal"
          borderRadius={20}
        />
        <DewWaterOrb size={24} opacity={0.75} style={styles.orbTopRight} />
        <DewWaterOrb size={16} opacity={0.65} style={styles.orbBottomLeft} />
        <View style={styles.bannerRow}>
          <View style={styles.mascotCol}>
            {isCorrect ? (
              <>
                <View pointerEvents="none" style={styles.starTopLeft}>
                  <Star size={12} color="#F59E0B" fill="#FBBF24" />
                </View>
                <View pointerEvents="none" style={styles.starTopRight}>
                  <Sparkles size={11} color="#F59E0B" />
                </View>
              </>
            ) : null}
            <Mascot mood={mascotMood} size={64} />
          </View>
          <View style={styles.bodyCol}>
            <View style={styles.titleRow}>
              <Animated.View
                style={[
                  styles.statusCircle,
                  {
                    backgroundColor: isCorrect ? '#22C55E' : '#F43F5E',
                    borderColor: isCorrect ? '#16A34A' : '#E11D48',
                    transform: [{ scale: checkPop }],
                  },
                ]}
              >
                {isCorrect ? (
                  <Check
                    size={14}
                    color="#FFFFFF"
                    strokeWidth={FEEDBACK_STATUS.strokeWidth}
                  />
                ) : (
                  <X
                    size={14}
                    color="#FFFFFF"
                    strokeWidth={FEEDBACK_STATUS.strokeWidth}
                  />
                )}
              </Animated.View>
              <Text
                style={[styles.titleText, { color: isCorrect ? DEW_GREEN_DARK : '#B91C1C' }]}
                maxFontSizeMultiplier={1.3}
              >
                {bannerLabel}
              </Text>
            </View>
            <Text style={styles.conciseText} maxFontSizeMultiplier={1.35}>
              {conciseLine}
            </Text>
            <Animated.View style={[styles.xpRow, { transform: [{ scale: xpPop }] }]}>
              {practiceOnly ? (
                <View style={{ backgroundColor: '#F0F9FF', borderColor: '#BAE6FD', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Text style={{ color: '#075985', fontSize: 12, fontWeight: '800' }}>Ôn lại · không đổi XP</Text>
                </View>
              ) : isCorrect ? (
                confirmedXp > 0 ? (
                  <XPRewardBurst xpAmount={confirmedXp} burstKey={rewardKey} />
                ) : (
                  <View style={styles.xpPillGold}>
                    <Zap size={13} color="#F59E0B" fill="#FBBF24" />
                    <Text style={styles.xpPillGoldText} maxFontSizeMultiplier={1.25}>
                      {feedbackTitle || 'Ôn tập · 0 XP'}
                    </Text>
                  </View>
                )
              ) : !xpDisabled && result.wrongPenaltyXp && result.wrongPenaltyXp > 0 ? (
                <View style={styles.xpPillMuted}>
                  <Zap size={12} color="#EF4444" fill="#FCA5A5" />
                  <Text style={styles.xpPillMutedText} maxFontSizeMultiplier={1.25}>{`-${result.wrongPenaltyXp} XP`}</Text>
                </View>
              ) : null}
            </Animated.View>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => {
              play('tap');
              setExplainOpen((prev) => !prev);
            }}
            style={({ pressed }) => [styles.explainBtn, !isCorrect && styles.explainBtnBad, pressed && styles.btnPressed]}
            accessibilityRole="button"
            accessibilityState={{ expanded: explainOpen }}
          >
            <BookOpen size={15} color={isCorrect ? DEW_GREEN_DARK : '#B91C1C'} />
            <Text style={[styles.explainBtnText, !isCorrect && styles.explainBtnTextBad]} maxFontSizeMultiplier={1.25}>
              {explainOpen ? 'Ẩn giải thích' : 'Giải thích'}
            </Text>
          </Pressable>
          <View style={styles.continueBtnWrap}>
            <DewButton
              variant="primary"
              size="md"
              fullWidth
              disabled={busy}
              label="Tiếp tục"
              icon={busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : undefined}
              rightIcon={<ChevronRight size={17} color="#FFFFFF" strokeWidth={2.4} />}
              onPress={() => {
                play('tap');
                onNext();
              }}
            />
          </View>
        </View>

        {explainOpen ? (
          <View style={[styles.explainPanel, isCorrect ? styles.explainPanelOk : styles.explainPanelBad]}>
            {explainTitle ? (
              <Text style={{ color: '#0F172A', fontSize: 14, fontWeight: '900' }} maxFontSizeMultiplier={1.3}>
                {explainTitle.endsWith('?') || explainTitle.endsWith('？') ? explainTitle : `${explainTitle}?`}
              </Text>
            ) : null}
            {answerText ? (
              <Text style={styles.explainCorrectAns} maxFontSizeMultiplier={1.3}>{`✓ Đáp án đúng: ${answerText}`}</Text>
            ) : null}
            {detailExplanation ? (
              <Text style={styles.explainBody} maxFontSizeMultiplier={1.35}>{detailExplanation}</Text>
            ) : (
              <Text style={styles.explainMissing} maxFontSizeMultiplier={1.3}>
                Giáo viên chưa bổ sung giải thích chi tiết. Bạn có thể xem đáp án đúng phía trên.
              </Text>
            )}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'relative',
    width: '100%',
  },
  burstAnchor: {
    position: 'absolute',
    top: -6,
    left: '50%',
    zIndex: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingXpPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  floatingXpText: {
    color: '#B45309',
    fontSize: 12.5,
    fontWeight: '900',
  },
  card: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderRadius: 20,
    borderWidth: 2,
    gap: 10,
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  cardOk: {
    backgroundColor: '#F0FDF4',
    borderColor: '#4ADE80',
    shadowColor: '#22C55E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 4,
  },
  cardBad: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FDA4AF',
    shadowColor: '#F43F5E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 4,
  },
  orbTopRight: {
    position: 'absolute',
    top: -6,
    right: 26,
    zIndex: 1,
  },
  orbBottomLeft: {
    position: 'absolute',
    bottom: 8,
    left: 10,
    zIndex: 1,
  },
  starTopLeft: {
    position: 'absolute',
    top: 2,
    left: 2,
    zIndex: 2,
  },
  starTopRight: {
    position: 'absolute',
    top: 0,
    right: 2,
    zIndex: 2,
  },
  continueBtnWrap: {
    flex: 1.2,
  },
  cardBadCompact: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 6,
    borderRadius: 14,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    width: '100%',
  },
  mascotCol: {
    width: 68,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  wrongBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  mascotColCompact: {
    width: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrongBodyCol: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    gap: 4,
    paddingRight: 2,
  },
  titleRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    rowGap: 4,
  },
  bodyCol: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  statusCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statusCircleSmall: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleText: {
    fontSize: 18,
    fontWeight: '900',
    flexShrink: 1,
    flex: 1,
    minWidth: 0,
  },
  titleTextCompact: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 0,
  },
  conciseText: {
    color: '#1E293B',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  conciseTextCompact: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  xpRow: {
    marginTop: 2,
  },
  xpPillGold: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FEF9C3',
    borderWidth: 1,
    borderColor: '#FDE047',
  },
  xpPillGoldText: {
    color: '#92400E',
    fontSize: 12.5,
    fontWeight: '900',
  },
  xpPillMuted: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  xpPillMutedInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  xpPillMutedText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '800',
  },
  encourageText: {
    color: '#9F1239',
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
    width: '100%',
  },
  explainBtn: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 9999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.28)',
  },
  explainBtnText: {
    color: '#334155',
    fontSize: 13.5,
    fontWeight: '800',
  },
  explainBtnBad: {
    borderColor: '#FECACA',
  },
  explainBtnTextBad: {
    color: '#B91C1C',
  },
  explainBtnCompact: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  explainBtnCompactText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '800',
  },
  retryBannerBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9999,
    backgroundColor: DEW_GREEN,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    alignSelf: 'center',
  },
  retryBannerBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
  },
  continueBtn: {
    flex: 1.15,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 14,
    borderRadius: 9999,
    backgroundColor: DEW_GREEN,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  btnPressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.92,
  },
  explainPanel: {
    marginTop: 2,
    padding: 11,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    gap: 6,
    width: '100%',
  },
  explainPanelOk: {
    borderColor: '#BBF7D0',
  },
  explainPanelBad: {
    borderColor: '#FECACA',
  },
  explainCorrectAns: {
    color: DEW_GREEN_DARK,
    fontSize: 13,
    fontWeight: '800',
  },
  explainBody: {
    color: '#334155',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  explainMissing: {
    color: '#64748B',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    fontStyle: 'italic',
  },
  dewFeedbackOuter: {
    position: 'relative',
    marginTop: 12,
  },
  dewFeedbackCard: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 14,
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  dewFeedbackCardOk: {
    borderColor: 'rgba(110, 231, 183, 0.85)',
  },
  dewFeedbackCardCombo: {
    borderColor: 'rgba(245, 158, 11, 0.85)',
  },
  dewFeedbackCardBad: {
    borderColor: 'rgba(252, 165, 165, 0.85)',
  },
  dewSheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
    zIndex: 2,
  },
  dewStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dewCheckCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewWrongCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewStatusTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  dewWrongSub: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 1,
  },
  dewOkXpBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  dewOkXpText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
  },
  dewComboBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  dewComboBadgeText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  dewComboXpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FCD34D',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dewComboXpText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#451A03',
  },
  dewDangerContinueBtn: {
    position: 'relative',
    overflow: 'hidden',
    height: 44,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  dewDangerContinueText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    zIndex: 1,
  },
  dewBubbleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 2,
  },
  dewBubbleWrap: {
    position: 'relative',
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 42,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  dewBubblePointer: {
    position: 'absolute',
    left: -6,
    top: '50%',
    marginTop: -6,
    width: 12,
    height: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    transform: [{ rotate: '45deg' }],
  },
  dewBubbleText: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 19,
    color: '#1E293B',
  },
  dewBubbleSpeakerBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewActionsRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 2,
  },
  dewExplainBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  dewExplainBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
  },
  sheetCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: '#FFFFFF',
    padding: 20,
    paddingBottom: 28,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F0FDF4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetAnswerBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  sheetBoxLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: '#15803D',
  },
  sheetAnswerText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#14532D',
  },
  sheetTipBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  sheetTipLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: '#64748B',
  },
  sheetTipText: {
    fontSize: 13.5,
    fontWeight: '500',
    lineHeight: 20,
    color: '#334155',
  },
});
