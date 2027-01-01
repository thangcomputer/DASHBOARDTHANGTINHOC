import { brandScale } from '../../theme/tokens';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react-native';
import {
  dailyPracticeApi,
  type DpKnowledgeAssessmentQuestion,
  type DpKnowledgeAssessmentSubject,
  type DpPlacementAdvice,
  type DpPlacementSkillRow,
} from '../../services/dailyPracticeApi';
import { ShareAchievementModal, ShareTriggerButton } from '../ShareAchievementModal';
import { buildPlacementShareData } from '../../../../shared/dailyPractice/shareAchievement.mjs';
import { computeKnowledgeAssessmentResult } from '../../../../shared/dailyPractice/completedSubjects.mjs';

const STORAGE_PREFIX = 'dewskill_knowledge_assessment_v2';

export type PlacementTopicInput = {
  id?: string;
  name?: string;
  topic?: { id?: string; name?: string };
};

export type WrongReviewItem = {
  id: string;
  skill: string;
  question: string;
  yourAnswer: string;
  correctAnswer: string;
  tip: string;
};

export type PlacementResult = {
  mode?: string;
  score: number;
  total: number;
  percent?: number;
  bySkill: DpPlacementSkillRow[];
  recommendedSkill: string;
  strongestSkill?: string;
  recommendedLevel: string;
  subjectIds?: string[];
  subjectNames?: string[];
  subjectLabel?: string;
  matchedTopicId: string;
  matchedTopicName: string;
  wrongTopics?: string[];
  wrongReview?: WrongReviewItem[];
  completedAt: string;
  savedAnswers?: Record<string, number>;
  ai?: DpPlacementAdvice;
  __retaking?: boolean;
};

function storageKey(studentId?: string) {
  return `${STORAGE_PREFIX}:${studentId || 'guest'}`;
}

export async function readPlacementResult(studentId?: string): Promise<PlacementResult | null> {
  const key = storageKey(studentId);
  try {
    if (Platform.OS === 'web' && typeof globalThis.localStorage !== 'undefined') {
      const raw = globalThis.localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as PlacementResult;
    }
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as PlacementResult) : null;
  } catch {
    return null;
  }
}

export async function savePlacementResult(studentId: string | undefined, result: PlacementResult) {
  const key = storageKey(studentId);
  const serialized = JSON.stringify(result);
  try {
    if (Platform.OS === 'web' && typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.setItem(key, serialized);
    }
    await AsyncStorage.setItem(key, serialized);
  } catch {
    // ignore persistence errors
  }
}

export function computePlacementRecommendation(
  answers: Record<string, number>,
  topics: PlacementTopicInput[] = [],
  questions: DpKnowledgeAssessmentQuestion[] = [],
): PlacementResult {
  return computeKnowledgeAssessmentResult(questions, answers, topics) as PlacementResult;
}

type PlacementTestModalProps = {
  visible: boolean;
  onClose: () => void;
  studentId?: string;
  completedSubjects?: DpKnowledgeAssessmentSubject[];
  topics?: PlacementTopicInput[];
  onApplied?: (result: PlacementResult) => void;
  surveyLevel?: string;
  intro?: boolean;
};

export function PlacementTestModal({
  visible,
  onClose,
  studentId,
  completedSubjects = [],
  onApplied,
}: PlacementTestModalProps) {
  const safeCompleted = useMemo(
    () => (Array.isArray(completedSubjects) ? completedSubjects.filter((s) => s?.id && s?.name) : []),
    [completedSubjects],
  );

  const [existing, setExisting] = useState<PlacementResult | null>(null);
  const [stage, setStage] = useState<'select' | 'quiz' | 'result'>('select');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [questions, setQuestions] = useState<DpKnowledgeAssessmentQuestion[]>([]);
  const [testedSubjects, setTestedSubjects] = useState<DpKnowledgeAssessmentSubject[]>([]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setStage('select');
    setQuizError('');
    setAiError('');
    setAnswers({});
    setQuestions([]);
    setStep(0);
    setResult(null);
    setSelectedIds(safeCompleted.length > 0 ? [safeCompleted[0].id] : []);
    void readPlacementResult(studentId).then((loaded) => {
      if (alive) setExisting(loaded);
    });
    return () => {
      alive = false;
    };
  }, [studentId, visible, safeCompleted]);

  if (!visible || safeCompleted.length === 0) return null;

  const toggleSubject = (id: string) => {
    setQuizError('');
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const toggleSelectAll = () => {
    setQuizError('');
    const allIds = safeCompleted.map((s) => s.id);
    setSelectedIds((prev) => (prev.length === allIds.length ? [allIds[0]] : allIds));
  };

  const startAssessment = async () => {
    if (!selectedIds.length || loadingQuiz) return;
    setLoadingQuiz(true);
    setQuizError('');
    try {
      const payload = await dailyPracticeApi.knowledgeAssessmentQuestions({
        topicIds: selectedIds,
        count: 10,
      });
      const loadedQuestions = Array.isArray(payload?.questions) ? payload.questions : [];
      if (!loadedQuestions.length) {
        setQuizError('Môn học đã chọn hiện chưa có câu hỏi đánh giá. Vui lòng thử môn khác.');
        return;
      }
      const chosen = Array.isArray(payload?.selectedSubjects) && payload.selectedSubjects.length
        ? payload.selectedSubjects
        : safeCompleted.filter((s) => selectedIds.includes(s.id));
      setQuestions(loadedQuestions);
      setTestedSubjects(chosen);
      setAnswers({});
      setStep(0);
      setResult(null);
      setAiError('');
      setStage('quiz');
    } catch (err) {
      setQuizError(err instanceof Error && err.message ? err.message : 'Không tải được bộ câu hỏi đánh giá cho môn đã chọn.');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const current = questions[step] || null;
  const answeredCount = Object.keys(answers).length;
  const activeResult = result || existing;
  const ai = stage === 'result' ? activeResult?.ai : null;
  const allSelected = safeCompleted.length > 1 && selectedIds.length === safeCompleted.length;

  const choose = (optIndex: number) => {
    if (!current) return;
    const next = { ...answers, [current.id]: optIndex };
    setAnswers(next);
    if (step < questions.length - 1) {
      setTimeout(() => setStep((s) => Math.min(questions.length - 1, s + 1)), 180);
    }
  };

  const requestAiEvaluation = async (computed: PlacementResult) => {
    setAiLoading(true);
    setAiError('');
    try {
      const advice = await dailyPracticeApi.placementAdvice({
        mode: 'knowledge_assessment',
        selectedSubjects: computed.subjectNames || [],
        score: computed.score,
        total: computed.total,
        bySkill: (computed.bySkill || []).map(({ skill, correct, total }) => ({ skill, correct, total })),
        wrongTopics: computed.wrongTopics || [],
        topics: safeCompleted.map((s) => s.name),
      });
      if (!advice?.summary) throw new Error('empty');
      const next: PlacementResult = { ...computed, ai: advice };
      await savePlacementResult(studentId, next);
      setResult(next);
      setExisting(next);
      onApplied?.(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setAiError(
        msg && msg !== 'empty'
          ? msg
          : 'AI đang bận, chưa phân tích chi tiết được lúc này. Kết quả điểm vẫn đã được lưu.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const finish = () => {
    const computedBase = computeKnowledgeAssessmentResult(questions, answers, testedSubjects) as PlacementResult;
    const computed: PlacementResult = {
      ...computedBase,
      savedAnswers: answers,
      wrongReview: questions
        .filter((q) => answers[q.id] !== q.answer)
        .map((q) => ({
          id: q.id,
          skill: q.skill,
          question: q.question,
          yourAnswer: q.options?.[answers[q.id]] || '',
          correctAnswer: q.options?.[q.answer] || '',
          tip: q.tip || '',
        })),
    };
    void savePlacementResult(studentId, computed);
    setResult(computed);
    setExisting(computed);
    setStage('result');
    onApplied?.(computed);
    void requestAiEvaluation(computed);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!aiLoading && !loadingQuiz) onClose(); }}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <GraduationCap size={20} color="#FFFFFF" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Đánh giá kiến thức đã học
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  Kiểm tra môn đã hoàn thành · AI đánh giá năng lực
                </Text>
              </View>
            </View>
            <Pressable
              disabled={aiLoading || loadingQuiz}
              onPress={onClose}
              style={[styles.closeBtn, (aiLoading || loadingQuiz) && styles.disabled]}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <Text style={styles.closeBtnText}>Đóng</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {stage === 'select' ? (
              <View style={styles.selectWrap}>
                <View style={styles.introWrap}>
                  <View style={styles.introIcon}>
                    <Target size={26} color="#FFFFFF" />
                  </View>
                  <Text style={styles.introTitle}>Chọn môn đã hoàn thành để kiểm tra kiến thức</Text>
                  <Text style={styles.introDesc}>
                    Hệ thống sẽ lấy câu hỏi từ chính môn bạn đã học và để AI đánh giá chi tiết mức độ nắm vững kiến thức.
                  </Text>
                </View>

                <View style={styles.subjectListHeader}>
                  <Text style={styles.sectionEyebrow}>{`MÔN ĐÃ HOÀN THÀNH (${safeCompleted.length})`}</Text>
                  {safeCompleted.length > 1 ? (
                    <Pressable onPress={toggleSelectAll} accessibilityRole="button">
                      <Text style={styles.selectAllText}>
                        {allSelected ? 'Chỉ chọn 1 môn' : `Chọn tất cả (${safeCompleted.length})`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.subjectList}>
                  {safeCompleted.map((subj) => {
                    const checked = selectedIds.includes(subj.id);
                    return (
                      <Pressable
                        key={subj.id}
                        onPress={() => toggleSubject(subj.id)}
                        style={[styles.subjectCard, checked && styles.subjectCardSelected]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: checked }}
                      >
                        <View style={[styles.subjectIconWrap, checked && styles.subjectIconWrapSelected]}>
                          <BookOpen size={16} color={checked ? '#FFFFFF' : '#64748B'} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.subjectName} numberOfLines={1}>{subj.name}</Text>
                          <Text style={styles.subjectMeta}>
                            {`Hoàn thành ${subj.completedUnits}/${subj.totalUnits} chủ đề`}
                          </Text>
                        </View>
                        <View style={[styles.checkboxCircle, checked && styles.checkboxCircleSelected]}>
                          {checked ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.introPills}>
                  <View style={[styles.introPill, { backgroundColor: '#F8FAFC' }]}>
                    <Clock size={14} color="#15803D" />
                    <Text style={[styles.introPillText, { color: '#334155' }]}>~3 phút</Text>
                  </View>
                  <View style={[styles.introPill, { backgroundColor: '#F0F9FF' }]}>
                    <FileText size={14} color="#0284C7" />
                    <Text style={[styles.introPillText, { color: '#0369A1' }]}>10 câu thực tế</Text>
                  </View>
                  <View style={[styles.introPill, { backgroundColor: '#F5F3FF' }]}>
                    <Sparkles size={14} color="#6D28D9" />
                    <Text style={[styles.introPillText, { color: '#6D28D9' }]}>AI đánh giá</Text>
                  </View>
                </View>

                {quizError ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{quizError}</Text>
                  </View>
                ) : null}

                <View style={styles.introActions}>
                  <Pressable onPress={onClose} style={styles.secondaryBtn} accessibilityRole="button">
                    <Text style={styles.secondaryBtnText}>Để sau</Text>
                  </Pressable>
                  <Pressable
                    disabled={!selectedIds.length || loadingQuiz}
                    onPress={() => { void startAssessment(); }}
                    style={[styles.primaryBtn, (!selectedIds.length || loadingQuiz) && styles.disabled]}
                    accessibilityRole="button"
                  >
                    {loadingQuiz ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Sparkles size={14} color="#FFFFFF" />}
                    <Text style={styles.primaryBtnText}>
                      {loadingQuiz ? 'Đang tạo bài...' : 'Bắt đầu kiểm tra'}
                    </Text>
                  </Pressable>
                </View>

                {existing ? (
                  <Pressable
                    onPress={() => {
                      setResult(existing);
                      setStage('result');
                    }}
                    style={styles.lastResultLink}
                    accessibilityRole="button"
                  >
                    <Text style={styles.lastResultLinkText}>Xem kết quả đánh giá gần nhất</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : stage === 'result' && activeResult ? (
              <View style={styles.resultWrap}>
                <View style={styles.scoreBox}>
                  <View style={styles.scoreTop}>
                    <View>
                      <Text style={styles.scoreEyebrow}>KẾT QUẢ ĐÁNH GIÁ KIẾN THỨC</Text>
                      <Text style={styles.scoreValue}>
                        {`${activeResult.score}/${activeResult.total} câu đúng (${activeResult.percent ?? Math.round((activeResult.score / Math.max(1, activeResult.total)) * 100)}%)`}
                      </Text>
                    </View>
                    <View style={styles.levelBadge}>
                      <Text style={styles.levelBadgeText}>{ai?.levelLabel || activeResult.recommendedLevel}</Text>
                    </View>
                  </View>
                  <Text style={styles.recommendLine}>
                    {'Môn đã kiểm tra: '}
                    <Text style={styles.recommendTopic}>
                      {activeResult.subjectLabel || activeResult.matchedTopicName}
                    </Text>
                  </Text>
                </View>

                {aiLoading ? (
                  <View style={styles.aiLoadingBox}>
                    <ActivityIndicator size="small" color="#6D28D9" />
                    <Text style={styles.aiLoadingText}>AI đang phân tích năng lực kiến thức của bạn...</Text>
                  </View>
                ) : ai ? (
                  <View style={styles.aiCard}>
                    <View style={styles.aiHeadRow}>
                      <View style={styles.aiTitleRow}>
                        <Sparkles size={14} color="#6D28D9" />
                        <Text style={styles.aiTitle}>AI ĐÁNH GIÁ NĂNG LỰC</Text>
                      </View>
                      {ai.levelLabel ? (
                        <View style={styles.aiLevelPill}>
                          <Text style={styles.aiLevelText}>{ai.levelLabel}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.aiSummary}>{ai.summary}</Text>

                    {ai.strengths?.length ? (
                      <View style={styles.aiSubBoxGreen}>
                        <Text style={styles.aiSubTitleGreen}>ĐIỂM MẠNH</Text>
                        {ai.strengths.map((s) => (
                          <View key={s} style={styles.aiBulletRow}>
                            <Check size={14} color="#16A34A" />
                            <Text style={styles.aiBulletText}>{s}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {ai.focus?.length ? (
                      <View style={styles.aiSubBoxAmber}>
                        <Text style={styles.aiSubTitleAmber}>CẦN CỦNG CỐ</Text>
                        {ai.focus.map((s) => (
                          <View key={s} style={styles.aiBulletRow}>
                            <View style={styles.amberDot} />
                            <Text style={styles.aiBulletText}>{s}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {ai.plan?.length ? (
                      <View style={styles.planWrap}>
                        <Text style={styles.sectionEyebrow}>ĐỀ XUẤT ÔN TẬP & NÂNG CAO</Text>
                        {ai.plan.map((p, idx) => (
                          <View key={`${p.title}-${idx}`} style={styles.planRow}>
                            <View style={styles.planNum}>
                              <Text style={styles.planNumText}>{`${idx + 1}`}</Text>
                            </View>
                            <View style={styles.flex}>
                              <Text style={styles.planTitle}>{p.title}</Text>
                              {p.detail ? <Text style={styles.planDetail}>{p.detail}</Text> : null}
                            </View>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.aiFallbackBox}>
                    <Text style={styles.aiFallbackText}>
                      {aiError || 'Nhận AI đánh giá năng lực chi tiết cho bài kiểm tra này.'}
                    </Text>
                    <Pressable
                      onPress={() => { void requestAiEvaluation(activeResult); }}
                      style={styles.aiRetryBtn}
                      accessibilityRole="button"
                    >
                      <Sparkles size={14} color="#FFFFFF" />
                      <Text style={styles.aiRetryBtnText}>{aiError ? 'Thử lại' : 'AI đánh giá'}</Text>
                    </Pressable>
                  </View>
                )}

                {(activeResult.bySkill || []).length > 0 ? (
                  <View style={styles.skillsWrap}>
                    <Text style={styles.sectionEyebrow}>MỨC ĐỘ NẮM VỮNG THEO TỪNG PHẦN</Text>
                    {activeResult.bySkill.map((row) => (
                      <View key={row.skill} style={styles.skillCard}>
                        <View style={styles.skillRowTop}>
                          <Text style={styles.skillName} numberOfLines={1}>{row.skill}</Text>
                          <Text style={styles.skillPct}>{`${row.correct}/${row.total} (${row.percent}%)`}</Text>
                        </View>
                        <View style={styles.skillBarTrack}>
                          <View style={[styles.skillBarFill, { width: `${Math.max(8, row.percent)}%` }]} />
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}

                {activeResult.wrongReview?.length ? (
                  <View style={styles.skillsWrap}>
                    <Text style={[styles.sectionEyebrow, { color: '#B45309' }]}>
                      {`CÂU CẦN XEM LẠI (${activeResult.wrongReview.length})`}
                    </Text>
                    {activeResult.wrongReview.slice(0, 5).map((item) => (
                      <View key={item.id} style={styles.reviewCard}>
                        <Text style={styles.reviewQuestion}>{item.question}</Text>
                        <Text style={styles.reviewCorrect}>{`Đáp án đúng: ${item.correctAnswer}`}</Text>
                        {item.tip ? <Text style={styles.reviewTip}>{item.tip}</Text> : null}
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={styles.resultActions}>
                  <Pressable
                    disabled={aiLoading}
                    onPress={() => setStage('select')}
                    style={[styles.secondaryBtn, aiLoading && styles.disabled]}
                    accessibilityRole="button"
                  >
                    <RotateCcw size={14} color="#334155" />
                    <Text style={styles.secondaryBtnText}>Chọn môn khác</Text>
                  </Pressable>
                  <ShareTriggerButton
                    onPress={() => setShareOpen(true)}
                    label="Chia sẻ"
                  />
                  <Pressable
                    disabled={aiLoading}
                    onPress={() => {
                      onApplied?.(activeResult);
                      onClose();
                    }}
                    style={[styles.primaryBtn, aiLoading && styles.disabled]}
                    accessibilityRole="button"
                  >
                    <CheckCircle2 size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>{aiLoading ? 'Đang phân tích...' : 'Hoàn tất'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : current ? (
              <View style={styles.quizWrap}>
                <View style={styles.quizMetaRow}>
                  <View style={styles.skillChip}>
                    <Sparkles size={14} color="#15803D" />
                    <Text style={styles.skillChipText} numberOfLines={1}>{current.skill}</Text>
                  </View>
                  <Text style={styles.stepCounter}>{`Câu ${step + 1} / ${questions.length}`}</Text>
                </View>

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.round(((step + 1) / Math.max(1, questions.length)) * 100)}%` }]} />
                </View>

                <Text style={styles.questionText}>{current.question}</Text>

                <View style={styles.optionsList}>
                  {(current.options || []).map((opt, idx) => {
                    const picked = answers[current.id] === idx;
                    return (
                      <Pressable
                        key={`${current.id}-${idx}`}
                        onPress={() => choose(idx)}
                        style={[styles.optionBtn, picked && styles.optionBtnSelected]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: picked }}
                      >
                        <Text style={[styles.optionText, picked && styles.optionTextSelected]}>
                          {`${String.fromCharCode(65 + idx)}. ${opt}`}
                        </Text>
                        {picked ? <CheckCircle2 size={18} color="#16A34A" /> : null}
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.quizFooter}>
                  <Pressable
                    disabled={step === 0}
                    onPress={() => setStep((s) => Math.max(0, s - 1))}
                    style={[styles.secondaryBtn, step === 0 && styles.disabled]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.secondaryBtnText}>Câu trước</Text>
                  </Pressable>
                  {step < questions.length - 1 ? (
                    <Pressable
                      onPress={() => setStep((s) => Math.min(questions.length - 1, s + 1))}
                      style={styles.darkBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.darkBtnText}>Câu tiếp</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      disabled={answeredCount < questions.length}
                      onPress={finish}
                      style={[styles.primaryBtn, answeredCount < questions.length && styles.disabled]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.primaryBtnText}>
                        {`Nộp bài & AI đánh giá (${answeredCount}/${questions.length})`}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {aiLoading ? (
            <View style={styles.loadingOverlay}>
              <View style={styles.loadingIcon}>
                <ActivityIndicator size="large" color="#16A34A" />
              </View>
              <Text style={styles.loadingTitle}>AI đang đánh giá năng lực...</Text>
              <Text style={styles.loadingDesc}>
                Đang phân tích bài làm theo từng phần kiến thức bạn đã học.
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {activeResult ? (
        <ShareAchievementModal
          visible={shareOpen}
          onClose={() => setShareOpen(false)}
          data={buildPlacementShareData(activeResult)}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  disabled: { opacity: 0.45 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  card: {
    position: 'relative',
    width: '100%',
    maxWidth: 620,
    maxHeight: '92%',
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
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
    backgroundColor: '#F8FAFC',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A' },
  headerSubtitle: { fontSize: 11.5, fontWeight: '600', color: '#64748B', marginTop: 1 },
  closeBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  closeBtnText: { fontSize: 12, fontWeight: '800', color: '#475569' },
  scroll: { flexGrow: 0 },
  body: { padding: 16, gap: 14 },
  selectWrap: { gap: 14 },
  introWrap: { alignItems: 'center', gap: 8 },
  introIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  introTitle: { fontSize: 16, fontWeight: '900', color: '#0F172A', textAlign: 'center' },
  introDesc: { fontSize: 13, fontWeight: '500', color: '#64748B', textAlign: 'center', lineHeight: 19 },
  subjectListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionEyebrow: { fontSize: 11, fontWeight: '900', color: '#64748B', letterSpacing: 0.5 },
  selectAllText: { fontSize: 12, fontWeight: '800', color: '#334155' },
  subjectList: { gap: 8 },
  subjectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  subjectCardSelected: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  subjectIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectIconWrapSelected: {
    backgroundColor: '#F1F5F9',
  },
  subjectName: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  subjectMeta: { fontSize: 11.5, fontWeight: '600', color: '#334155', marginTop: 1 },
  checkboxCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxCircleSelected: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F1F5F9',
  },
  introPills: { flexDirection: 'row', gap: 8 },
  introPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  introPillText: { fontSize: 11, fontWeight: '800' },
  errorBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECDD3',
    backgroundColor: '#FFF1F2',
    padding: 10,
  },
  errorText: { fontSize: 12, fontWeight: '700', color: '#BE123C', textAlign: 'center' },
  introActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  lastResultLink: { alignSelf: 'center', paddingVertical: 4 },
  lastResultLinkText: { fontSize: 12, fontWeight: '800', color: '#0369A1', textDecorationLine: 'underline' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryBtnText: { fontSize: 12.5, fontWeight: '800', color: '#334155' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  primaryBtnText: { fontSize: 12.5, fontWeight: '900', color: '#FFFFFF' },
  darkBtn: {
    borderRadius: 999,
    backgroundColor: brandScale[600],
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  darkBtnText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  quizWrap: { gap: 14 },
  quizMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  skillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '72%',
  },
  skillChipText: { fontSize: 11.5, fontWeight: '800', color: '#334155' },
  stepCounter: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  progressTrack: { height: 6, borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: brandScale[600] },
  questionText: { fontSize: 15.5, fontWeight: '900', color: '#0F172A', lineHeight: 22 },
  optionsList: { gap: 9 },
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
  optionBtnSelected: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  optionText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#334155', lineHeight: 19 },
  optionTextSelected: { color: '#14532D', fontWeight: '800' },
  quizFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  resultWrap: { gap: 14 },
  scoreBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
    gap: 8,
  },
  scoreTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  scoreEyebrow: { fontSize: 11, fontWeight: '900', color: '#334155', letterSpacing: 0.5 },
  scoreValue: { fontSize: 20, fontWeight: '900', color: '#0F172A', marginTop: 3 },
  levelBadge: { borderRadius: 999, backgroundColor: brandScale[600], paddingHorizontal: 11, paddingVertical: 5 },
  levelBadgeText: { fontSize: 11.5, fontWeight: '900', color: '#FFFFFF' },
  recommendLine: { fontSize: 13, fontWeight: '600', color: '#334155', lineHeight: 19 },
  recommendTopic: { fontWeight: '900', color: '#334155' },
  aiLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    backgroundColor: '#F5F3FF',
    padding: 12,
  },
  aiLoadingText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#5B21B6' },
  aiCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    backgroundColor: '#FAF5FF',
    padding: 14,
    gap: 10,
  },
  aiHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  aiTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiTitle: { fontSize: 11.5, fontWeight: '900', color: '#6D28D9', letterSpacing: 0.5 },
  aiLevelPill: { borderRadius: 999, backgroundColor: '#7C3AED', paddingHorizontal: 10, paddingVertical: 3 },
  aiLevelText: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  aiSummary: { fontSize: 13, fontWeight: '600', color: '#334155', lineHeight: 19 },
  aiSubBoxGreen: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 10,
    gap: 6,
  },
  aiSubTitleGreen: { fontSize: 10.5, fontWeight: '900', color: '#334155', letterSpacing: 0.4 },
  aiSubBoxAmber: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFFFF',
    padding: 10,
    gap: 6,
  },
  aiSubTitleAmber: { fontSize: 10.5, fontWeight: '900', color: '#B45309', letterSpacing: 0.4 },
  aiBulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  amberDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#F59E0B', marginTop: 6 },
  aiBulletText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#334155', lineHeight: 17 },
  planWrap: { gap: 7 },
  planRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 10,
  },
  planNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planNumText: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  planTitle: { fontSize: 12.5, fontWeight: '800', color: '#0F172A' },
  planDetail: { fontSize: 12, fontWeight: '500', color: '#475569', marginTop: 2, lineHeight: 17 },
  aiFallbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 12,
  },
  aiFallbackText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#475569' },
  aiRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  aiRetryBtnText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  skillsWrap: { gap: 8 },
  skillCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 6,
  },
  skillRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  skillName: { flex: 1, fontSize: 12.5, fontWeight: '800', color: '#0F172A' },
  skillPct: { fontSize: 12, fontWeight: '800', color: '#334155' },
  skillBarTrack: { height: 7, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  skillBarFill: { height: '100%', borderRadius: 999, backgroundColor: '#F1F5F9' },
  reviewCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    padding: 10,
    gap: 3,
  },
  reviewQuestion: { fontSize: 12.5, fontWeight: '800', color: '#0F172A' },
  reviewCorrect: { fontSize: 12, fontWeight: '700', color: '#15803D' },
  reviewTip: { fontSize: 11.5, fontWeight: '500', color: '#475569', lineHeight: 16 },
  resultActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  loadingIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingTitle: { fontSize: 16, fontWeight: '900', color: '#0F172A' },
  loadingDesc: { fontSize: 12.5, fontWeight: '500', color: '#64748B', textAlign: 'center', maxWidth: 280 },
});
