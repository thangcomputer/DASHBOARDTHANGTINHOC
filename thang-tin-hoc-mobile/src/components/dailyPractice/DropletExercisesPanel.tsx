import { brandScale } from '../../theme/tokens';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FastForward,
  FileText,
  Lightbulb,
  RotateCcw,
  Send,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react-native';
import { resolveMobileProtectedUrl } from '../../services/apiClient';
import { dailyPracticeApi, type DpNodeExercise } from '../../services/dailyPracticeApi';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewCard } from '../giasutinhoc24h/DewCard';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import { Mascot } from './Mascot';
import type { GameSound } from './useGameSounds';

const MODE_META = {
  auto: { label: 'Tự khớp nhanh', bg: '#F0F9FF', border: '#BAE6FD', color: '#0369A1', Icon: Zap },
  ai: { label: 'AI chấm bài', bg: '#F5F3FF', border: '#DDD6FE', color: '#6D28D9', Icon: Bot },
  hybrid: { label: 'Tự khớp + AI chấm', bg: '#F0FDF4', border: '#BBF7D0', color: '#15803D', Icon: Sparkles },
} as const;

/**
 * Khối làm Đề bài tập tự nhập đáp án (Tự khớp / AI chấm) trong từng Hạt nước GiaSuTinHoc24h.
 * Đồng bộ 100% Web client/src/components/student/dailyPractice/DropletExercisesPanel.jsx:
 * - Nút "Gợi ý" -> sau khi bấm chuyển thành "Bỏ qua làm sau" để sang bài tiếp theo.
 * - Thanh "Qua chặng" luôn khả dụng; nếu còn câu chưa làm xong sẽ bật popup cảnh báo
 *   số câu chưa làm, nút "Làm lại" và nút "Bỏ qua, đến phần mới".
 */
export function DropletExercisesPanel({
  unitId,
  nodeKey,
  exercises = [],
  passedExercises = [],
  skippedExercises = [],
  onExercisePassed,
  onAdvanceStage,
  onCloseWorkspace,
  advanceStageLabel = 'Qua chủ đề',
  play,
}: {
  unitId: string;
  nodeKey: string;
  exercises?: DpNodeExercise[];
  passedExercises?: string[];
  skippedExercises?: string[];
  onExercisePassed?: (res: unknown) => void;
  onAdvanceStage?: () => void | Promise<void>;
  onCloseWorkspace?: () => void;
  advanceStageLabel?: string;
  play?: (s: GameSound) => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [answersById, setAnswersById] = useState<Record<string, string>>({});
  const [resultsById, setResultsById] = useState<Record<string, {
    correct: boolean;
    xpDelta?: number;
    feedback?: string;
    hint?: string;
    explanation?: string;
  }>>({});
  const [submittingId, setSubmittingId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [hintRevealedById, setHintRevealedById] = useState<Record<string, boolean>>({});
  const [hintTextById, setHintTextById] = useState<Record<string, string>>({});
  const [loadingHintId, setLoadingHintId] = useState('');
  const [skippedLaterById, setSkippedLaterById] = useState<Record<string, boolean>>({});
  const [stageConfirmOpen, setStageConfirmOpen] = useState(false);
  const [skippingStage, setSkippingStage] = useState(false);

  const list = Array.isArray(exercises) ? exercises : [];
  const passedSet = new Set(Array.isArray(passedExercises) ? passedExercises : []);
  const serverSkippedSet = new Set(Array.isArray(skippedExercises) ? skippedExercises : []);

  useEffect(() => {
    setActiveIdx((prev) => (prev >= list.length ? 0 : prev));
  }, [list.length]);

  useEffect(() => {
    setStageConfirmOpen(false);
    setErrorMsg('');
    const pSet = new Set(Array.isArray(passedExercises) ? passedExercises : []);
    const firstPendingIdx = list.findIndex((item) => !(item?.passed || (nodeKey && item?.id && pSet.has(`${nodeKey}:${item.id}`))));
    setActiveIdx(firstPendingIdx >= 0 ? firstPendingIdx : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, nodeKey]);

  if (!list.length) return null;

  const isItemPassed = (item: DpNodeExercise) => Boolean(
    item?.passed || (nodeKey && item?.id && passedSet.has(`${nodeKey}:${item.id}`)),
  );
  const isItemSkipped = (item: DpNodeExercise) => {
    if (isItemPassed(item)) return false;
    const id = String(item?.id || '');
    return Boolean(
      item?.skipped
      || skippedLaterById[id]
      || (nodeKey && id && serverSkippedSet.has(`${nodeKey}:${id}`)),
    );
  };

  const doneCount = list.filter(isItemPassed).length;
  const unfinishedEntries = list
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => !isItemPassed(item));
  const unfinishedCount = unfinishedEntries.length;
  const unfinishedLabels = unfinishedEntries.map(({ idx }) => `Bài ${idx + 1}`).join(', ');

  const current = list[activeIdx] || list[0];
  const exId = String(current?.id || '');
  const isPassed = isItemPassed(current);
  const modeMeta = MODE_META[current?.gradingMode || 'hybrid'] || MODE_META.hybrid;
  const ModeIcon = modeMeta.Icon;
  const currentAnswer = answersById[exId] ?? '';
  const currentResult = resultsById[exId] || null;
  const submitting = submittingId === exId;
  const hintRevealed = Boolean(hintRevealedById[exId]);
  const loadingHint = loadingHintId === exId;
  const revealedHintText = hintTextById[exId] || current?.hint || '';
  const attachmentHref = resolveMobileProtectedUrl(current?.fileUrl || current?.attachmentUrl || '');

  const handleSubmit = async () => {
    if (!unitId || !nodeKey || !exId || submitting) return;
    if (!String(currentAnswer || '').trim()) {
      setErrorMsg('Hãy nhập đáp án của bạn trước khi kiểm tra nhé.');
      return;
    }
    setSubmittingId(exId);
    setErrorMsg('');
    try {
      const res = await dailyPracticeApi.submitExercise(unitId, nodeKey, exId, currentAnswer);
      setResultsById((prev) => ({ ...prev, [exId]: res }));
      if (res?.correct) {
        play?.('win');
        setSkippedLaterById((prev) => {
          if (!prev[exId]) return prev;
          const next = { ...prev };
          delete next[exId];
          return next;
        });
        onExercisePassed?.(res);
      } else {
        play?.('wrong');
        if (res?.hint) {
          setHintTextById((prev) => ({ ...prev, [exId]: String(res.hint) }));
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error && err.message ? err.message : 'Chưa chấm được đáp án, vui lòng thử lại.');
    } finally {
      setSubmittingId('');
    }
  };

  const handleRevealHint = async () => {
    if (!exId || loadingHint) return;
    play?.('hint');
    setErrorMsg('');
    const existingHint = String(hintTextById[exId] || current?.hint || '').trim();
    if (existingHint) {
      setHintTextById((prev) => ({ ...prev, [exId]: existingHint }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
      return;
    }
    if (!unitId || !nodeKey) {
      setHintTextById((prev) => ({
        ...prev,
        [exId]: 'Hãy đọc kỹ yêu cầu đề bài và nhập ngắn gọn đúng tổ hợp phím, công thức hoặc từ khóa chính.',
      }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
      return;
    }
    setLoadingHintId(exId);
    try {
      const res = await dailyPracticeApi.getExerciseHint(unitId, nodeKey, exId);
      const text = String(res?.hint || '').trim()
        || 'Hãy đọc kỹ yêu cầu đề bài và nhập ngắn gọn đúng tổ hợp phím, công thức hoặc từ khóa chính.';
      setHintTextById((prev) => ({ ...prev, [exId]: text }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
    } catch {
      setHintTextById((prev) => ({
        ...prev,
        [exId]: 'Hãy đọc kỹ yêu cầu đề bài và nhập ngắn gọn đúng tổ hợp phím, công thức hoặc từ khóa chính.',
      }));
      setHintRevealedById((prev) => ({ ...prev, [exId]: true }));
    } finally {
      setLoadingHintId('');
    }
  };

  const handleSkipForLater = () => {
    play?.('tap');
    setErrorMsg('');
    const nextSkippedMap = { ...skippedLaterById, [exId]: true };
    setSkippedLaterById(nextSkippedMap);

    const nextAfter = list.findIndex((item, idx) => idx > activeIdx && !isItemPassed(item));
    if (nextAfter >= 0) {
      setActiveIdx(nextAfter);
      return;
    }
    const nextUnvisitedBefore = list.findIndex((item, idx) => (
      idx < activeIdx && !isItemPassed(item) && !nextSkippedMap[String(item?.id || '')]
    ));
    if (nextUnvisitedBefore >= 0) {
      setActiveIdx(nextUnvisitedBefore);
      return;
    }
    if (activeIdx + 1 < list.length) {
      setActiveIdx(activeIdx + 1);
      return;
    }
    if (unfinishedCount > 0 && onAdvanceStage) {
      setStageConfirmOpen(true);
    }
  };

  const handleClickAdvanceStage = () => {
    play?.('tap');
    if (unfinishedCount === 0) {
      void onAdvanceStage?.();
      return;
    }
    setStageConfirmOpen(true);
  };

  const handleConfirmSkipToNextStage = async () => {
    if (skippingStage) return;
    setSkippingStage(true);
    setErrorMsg('');
    try {
      if (unitId && nodeKey) {
        const res = await dailyPracticeApi.skipNodeExercises(unitId, nodeKey);
        onExercisePassed?.(res);
      }
      setStageConfirmOpen(false);
      await onAdvanceStage?.();
    } catch (err) {
      setStageConfirmOpen(false);
      setErrorMsg(err instanceof Error && err.message ? err.message : 'Chưa thể chuyển chủ đề lúc này, vui lòng thử lại.');
    } finally {
      setSkippingStage(false);
    }
  };

  const handleRedoUnfinished = () => {
    play?.('tap');
    setStageConfirmOpen(false);
    const firstPending = unfinishedEntries[0];
    if (firstPending) {
      setActiveIdx(firstPending.idx);
    }
  };

  return (
    <>
      <DewCard style={styles.card}>
        <View pointerEvents="none" style={styles.topGradientBar}>
          <DewGradientFill colors={['#8B5CF6', '#22C55E', '#06B6D4']} direction="horizontal" />
        </View>

        <View style={styles.headerRow}>
          <View style={styles.headerTitleWrap}>
            <ClipboardCheck size={18} color="#7C3AED" />
            <Text style={styles.headerTitle}>Đề bài tập tự nhập đáp án</Text>
          </View>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{`${doneCount}/${list.length} bài đạt`}</Text>
          </View>
        </View>

        {list.length > 1 ? (
          <View style={styles.tabWrap}>
            {list.map((ex, idx) => {
              const done = isItemPassed(ex);
              const skipped = isItemSkipped(ex);
              const selected = idx === activeIdx;
              return (
                <Pressable
                  key={ex.id || idx}
                  onPress={() => {
                    setActiveIdx(idx);
                    setErrorMsg('');
                    play?.('tap');
                  }}
                  style={[
                    styles.tabPill,
                    done
                      ? (selected ? styles.tabDoneActive : styles.tabDoneIdle)
                      : skipped
                        ? (selected ? styles.tabSkippedActive : styles.tabSkippedIdle)
                        : (selected ? styles.tabPendingActive : styles.tabPendingIdle),
                  ]}
                  accessibilityRole="button"
                >
                  {done ? (
                    <CheckCircle2 size={12} color={selected ? '#FFFFFF' : '#15803D'} />
                  ) : skipped ? (
                    <FastForward size={12} color={selected ? '#FFFFFF' : '#B45309'} />
                  ) : null}
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color: selected
                          ? '#FFFFFF'
                          : done
                            ? '#15803D'
                            : skipped
                              ? '#B45309'
                              : '#475569',
                      },
                    ]}
                  >
                    {`Bài ${idx + 1}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.promptBox}>
          <View style={styles.promptHeadRow}>
            <Text style={styles.promptTitle}>{current.title || `Bài tập ${activeIdx + 1}`}</Text>
            <View style={styles.promptBadgesRow}>
              <View style={[styles.modeBadge, { backgroundColor: modeMeta.bg, borderColor: modeMeta.border }]}>
                <ModeIcon size={11} color={modeMeta.color} />
                <Text style={[styles.modeBadgeText, { color: modeMeta.color }]}>{modeMeta.label}</Text>
              </View>
              {isPassed ? (
                <View style={styles.passedBadge}>
                  <CheckCircle2 size={12} color="#FFFFFF" />
                  <Text style={styles.passedBadgeText}>Đã đạt</Text>
                </View>
              ) : (
                <View style={styles.xpBadge}>
                  <Text style={styles.xpBadgeText}>{`+${current.xpReward || 10} XP`}</Text>
                </View>
              )}
            </View>
          </View>

          {current.prompt ? (
            <Text style={styles.promptBody}>{current.prompt}</Text>
          ) : current.description ? (
            <Text style={styles.promptBody}>{current.description}</Text>
          ) : null}

          {attachmentHref ? (
            <Pressable
              onPress={() => void Linking.openURL(attachmentHref)}
              style={styles.fileBtn}
              accessibilityRole="button"
            >
              <FileText size={14} color="#0369A1" />
              <Text numberOfLines={1} style={styles.fileBtnText}>
                {current.fileName || current.attachmentName || 'Xem / tải file đề bài'}
              </Text>
              <ExternalLink size={12} color="#0369A1" />
            </Pressable>
          ) : null}

          <TextInput
            value={currentAnswer}
            onChangeText={(txt) => {
              setAnswersById((prev) => ({ ...prev, [exId]: txt }));
              if (errorMsg) setErrorMsg('');
            }}
            placeholder={current.sampleFormat ? `Ví dụ: ${current.sampleFormat}` : 'Nhập đáp án hoặc lời giải của bạn...'}
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={styles.answerInput}
            accessibilityLabel="Nhập đáp án bài tập"
          />

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          {currentResult ? (
            <View style={[styles.resultBox, currentResult.correct ? styles.resultOk : styles.resultBad]}>
              <View style={styles.resultHeadRow}>
                {currentResult.correct ? (
                  <CheckCircle2 size={16} color="#16A34A" />
                ) : (
                  <XCircle size={16} color={brandScale[600]} />
                )}
                <Text style={[styles.resultTitle, { color: currentResult.correct ? '#15803D' : brandScale[700] }]}>
                  {currentResult.correct
                    ? `Chính xác!${currentResult.xpDelta ? ` (+${currentResult.xpDelta} XP)` : ''}`
                    : 'Chưa chính xác - hãy kiểm tra lại nhé'}
                </Text>
              </View>
              {currentResult.feedback || currentResult.explanation ? (
                <Text style={styles.resultCopy}>{currentResult.feedback || currentResult.explanation}</Text>
              ) : null}
            </View>
          ) : null}

          {/* Hàng hành động: Gợi ý -> chuyển thành "Bỏ qua làm sau" | Kiểm tra đáp án */}
          <View style={styles.actionRow}>
            {!isPassed ? (
              !hintRevealed ? (
                <Pressable
                  onPress={() => { void handleRevealHint(); }}
                  disabled={loadingHint || submitting}
                  style={[styles.hintBtn, (loadingHint || submitting) && styles.disabledBtn]}
                  accessibilityRole="button"
                >
                  {loadingHint ? (
                    <ActivityIndicator size="small" color="#D97706" />
                  ) : (
                    <Lightbulb size={14} color="#D97706" />
                  )}
                  <Text style={styles.hintBtnText}>{loadingHint ? 'Đang lấy...' : 'Gợi ý'}</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleSkipForLater}
                  disabled={submitting}
                  style={[styles.skipLaterBtn, submitting && styles.disabledBtn]}
                  accessibilityRole="button"
                >
                  <FastForward size={14} color="#B45309" />
                  <Text style={styles.skipLaterBtnText}>Bỏ qua làm sau</Text>
                </Pressable>
              )
            ) : activeIdx + 1 < list.length ? (
              <Pressable
                onPress={() => {
                  play?.('tap');
                  setActiveIdx(activeIdx + 1);
                  setErrorMsg('');
                }}
                style={styles.nextExBtn}
                accessibilityRole="button"
              >
                <Text style={styles.nextExBtnText}>{`Sang Bài ${activeIdx + 2}`}</Text>
                <ArrowRight size={14} color="#15803D" />
              </Pressable>
            ) : null}

            <View style={styles.submitBtnWrap}>
              <DewButton
                variant="primary"
                size="sm"
                fullWidth
                loading={submitting}
                disabled={submitting || !String(currentAnswer || '').trim()}
                icon={<Send size={14} color="#FFFFFF" />}
                label={submitting ? 'Đang chấm...' : isPassed ? 'Kiểm tra lại' : 'Kiểm tra đáp án'}
                onPress={() => { void handleSubmit(); }}
              />
            </View>
          </View>

          {/* Hộp nội dung gợi ý nằm ngay bên dưới hàng nút */}
          {hintRevealed && revealedHintText ? (
            <View style={styles.hintBox}>
              <Lightbulb size={14} color="#D97706" style={{ marginTop: 2 }} />
              <Text style={styles.hintText}>{revealedHintText}</Text>
            </View>
          ) : null}
        </View>

        {/* Thanh Qua chặng (luôn mở kể cả khi còn câu chưa làm xong) */}
        {(onAdvanceStage || onCloseWorkspace) ? (
          <View style={[styles.stageBar, unfinishedCount === 0 ? styles.stageBarDone : styles.stageBarPending]}>
            <Text style={[styles.stageBarText, unfinishedCount === 0 ? styles.stageBarTextDone : styles.stageBarTextPending]}>
              {unfinishedCount === 0
                ? 'Tuyệt vời! Bạn đã hoàn thành toàn bộ bài tập trong hạt nước này.'
                : `Đã đạt ${doneCount}/${list.length} bài · Còn ${unfinishedCount} câu chưa làm xong (vẫn có thể qua chủ đề).`}
            </Text>
            <View style={styles.stageBarActions}>
              {onCloseWorkspace ? (
                <DewButton
                  variant="white"
                  size="xs"
                  label="Quay lại lộ trình"
                  onPress={onCloseWorkspace}
                />
              ) : null}
              {onAdvanceStage ? (
                <View style={{ flex: 1 }}>
                  <DewButton
                    variant="primary"
                    size="xs"
                    fullWidth
                    label={advanceStageLabel}
                    rightIcon={<ArrowRight size={14} color="#FFFFFF" />}
                    onPress={handleClickAdvanceStage}
                  />
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
      </DewCard>

      {/* Popup thông báo số câu chưa làm được khi bấm Qua chặng */}
      <Modal
        visible={stageConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!skippingStage) setStageConfirmOpen(false);
        }}
      >
        <Pressable
          style={[
            styles.modalBackdrop,
            Platform.OS === 'web' ? ({ backdropFilter: 'blur(10px)' } as Record<string, unknown>) : null,
          ]}
          onPress={() => {
            if (!skippingStage) setStageConfirmOpen(false);
          }}
        >
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.modalCard}>
            <View style={styles.modalMascotCircle}>
              <Mascot mood="thinking" size={76} />
            </View>
            <Text style={styles.modalTitle}>
              {`Bạn còn ${unfinishedCount} câu chưa làm được`}
            </Text>
            <Text style={styles.modalBody}>
              {`Còn ${unfinishedCount}/${list.length} bài chưa hoàn thành (${unfinishedLabels}). Bạn muốn quay lại làm tiếp để nhận đủ XP hay bỏ qua để đến phần mới?`}
            </Text>
            <View style={styles.modalActions}>
              <DewButton
                variant="primary"
                size="md"
                fullWidth
                disabled={skippingStage}
                icon={<RotateCcw size={14} color="#FFFFFF" />}
                label="Làm lại"
                onPress={handleRedoUnfinished}
              />
              <Pressable
                onPress={() => { void handleConfirmSkipToNextStage(); }}
                disabled={skippingStage}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.modalSkipBtn,
                  (pressed || skippingStage) && { opacity: 0.72 },
                ]}
              >
                {skippingStage ? (
                  <>
                    <ActivityIndicator size="small" color="#92400E" />
                    <Text style={styles.modalSkipBtnText}>Đang chuyển phần mới...</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.modalSkipBtnText}>Bỏ qua, đến phần mới</Text>
                    <ArrowRight size={14} color="#92400E" />
                  </>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 4,
  },
  topGradientBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    zIndex: 2,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  countBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    backgroundColor: '#F5F3FF',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6D28D9',
  },
  tabWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tabDoneActive: {
    backgroundColor: '#22C55E',
    borderColor: '#16A34A',
  },
  tabDoneIdle: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  tabSkippedActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#D97706',
  },
  tabSkippedIdle: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  tabPendingActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#6D28D9',
  },
  tabPendingIdle: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '800',
  },
  promptBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EDE9FE',
    backgroundColor: '#FAF5FF',
    padding: 13,
    gap: 10,
  },
  promptHeadRow: {
    gap: 6,
  },
  promptTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  promptBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  modeBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  passedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#22C55E',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  passedBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  xpBadge: {
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  xpBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
  },
  promptBody: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 19,
  },
  fileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fileBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0369A1',
    flexShrink: 1,
  },
  answerInput: {
    minHeight: 78,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: brandScale[600],
  },
  resultBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    gap: 4,
  },
  resultOk: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  resultBad: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  resultHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resultTitle: {
    fontSize: 12.5,
    fontWeight: '900',
  },
  resultCopy: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnWrap: {
    flex: 1,
    minWidth: 0,
  },
  hintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  hintBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#92400E',
  },
  skipLaterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  skipLaterBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },
  nextExBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  nextExBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803D',
  },
  disabledBtn: {
    opacity: 0.55,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  hintText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 18,
  },
  stageBar: {
    marginTop: 4,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  stageBarDone: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  stageBarPending: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  stageBarText: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  stageBarTextDone: {
    color: '#166534',
  },
  stageBarTextPending: {
    color: '#334155',
  },
  stageBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.54)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderWidth: 1,
    borderColor: 'rgba(253, 230, 138, 0.9)',
    padding: 22,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.22,
    shadowRadius: 30,
    elevation: 14,
  },
  modalMascotCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  modalBody: {
    marginTop: 6,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
  },
  modalActions: {
    marginTop: 18,
    width: '100%',
    gap: 10,
  },
  modalSkipBtn: {
    minHeight: 44,
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalSkipBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#92400E',
  },
});
