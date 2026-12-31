import React, { useCallback, useEffect, useRef, useState } from 'react';
import { fixedColor } from '../theme/darkAdapt';
import {
  ActivityIndicator, Alert, BackHandler, DeviceEventEmitter, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import {
  AlertCircle, Award, CheckCircle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, GraduationCap, HelpCircle,
  LayoutGrid, Lock, Monitor, Play, RefreshCw, Sparkles, Trophy, User,
} from 'lucide-react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../app/AuthContext';
import { useGameSounds } from '../components/dailyPractice/useGameSounds';
import { DewButton } from '../components/giasutinhoc24h/DewButton';
import { DewCard } from '../components/giasutinhoc24h/DewCard';
import { DewGradientFill } from '../components/giasutinhoc24h/DewGradientFill';
import { DewScreenBackdrop } from '../components/giasutinhoc24h/DewScreenBackdrop';
import { isFreePortalLocked } from '../utils/freePortalHelper';
import { useIsGiaSuTinHoc24hAccount } from '../utils/giaSuTinHoc24hTheme';
import { AppHeader, AppScreen, Card, ChromeScrollView, EmptyState } from '../components/ui';
import {
  getStudentQuizForExam, submitStudentQuiz,
  type StudentQuiz, type StudentQuizDetail, type StudentQuizResult,
} from '../services/studentQuizApi';
import { quizService } from '../services/mockService';
import { getStudentCertExamScores, type CertExamScore } from '../services/studentApi';
import { ShareAchievementModal, ShareTriggerButton, type ShareAchievementData } from '../components/ShareAchievementModal';
import { buildExamShareData } from '../../../shared/dailyPractice/shareAchievement.mjs';
import { brandScale, colors, radius, spacing, typography, theme, createThemedStyles } from '../theme/tokens';
import type { AppStackParamList } from '../navigation/types';

type Navigation = NativeStackNavigationProp<AppStackParamList>;
type RoomTab = 'quiz' | 'cert' | 'scores' | 'mos-ic3';

function countdownText(milliseconds: number) {
  if (milliseconds <= 0) return 'Đã hết hạn';
  const totalSeconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days) return `${days} ngày ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  if (hours) return `${hours} giờ ${String(minutes).padStart(2, '0')} phút`;
  if (minutes) return `${minutes} phút ${seconds} giây`;
  return `${seconds} giây`;
}

function formatExamClock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Chưa xác định'
    : date.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

function shuffleList<T>(list: T[]): T[] {
  if (!Array.isArray(list)) return [];
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function StudentExamScreen() {
  const { user } = useAuth();
  const playSound = useGameSounds();
  const isDewStudent = useIsGiaSuTinHoc24hAccount();
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<AppStackParamList, 'StudentExam'>>();
  const { width } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<RoomTab | null>(null);
  const [quizzes, setQuizzes] = useState<StudentQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [quizDetail, setQuizDetail] = useState<StudentQuizDetail | null>(null);
  const [result, setResult] = useState<StudentQuizResult | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitConfirmationVisible, setSubmitConfirmationVisible] = useState(false);
  const submitLock = useRef(false);
  const handledQuizId = useRef('');
  const screenScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [notificationQuizId, setNotificationQuizId] = useState<string | null>(null);
  const [showDetailedReview, setShowDetailedReview] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [scoreTab, setScoreTab] = useState<'quiz' | 'cert'>('quiz');
  const [certScores, setCertScores] = useState<{ loading: boolean; error: string; data: CertExamScore[] }>({ loading: false, error: '', data: [] });
  const isPreview = Boolean(user?.previewMode)
    || (__DEV__ && Boolean(process.env.EXPO_PUBLIC_MOBILE_UI_QA_STATE));

  const loadQuizzes = useCallback(async () => {
    if (!user || user.role !== 'student') {
      setError('Chỉ học viên đã đăng nhập mới xem được bài trắc nghiệm.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setQuizzes(await quizService.studentList(user));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không tải được danh sách trắc nghiệm.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => {
    if (!quizDetail) void loadQuizzes();
  }, [loadQuizzes, quizDetail]));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activeTab !== 'scores' || scoreTab !== 'cert' || !user || user.role !== 'student' || isPreview) return undefined;
    let cancelled = false;
    setCertScores((current) => ({ ...current, loading: true, error: '' }));
    getStudentCertExamScores(user)
      .then((data) => { if (!cancelled) setCertScores({ loading: false, error: '', data }); })
      .catch((loadError) => {
        if (!cancelled) setCertScores({ loading: false, error: loadError instanceof Error ? loadError.message : 'Vui lòng thử lại.', data: [] });
      });
    return () => { cancelled = true; };
  }, [activeTab, isPreview, scoreTab, user]);

  const closeQuiz = useCallback(() => {
    setQuizDetail(null);
    setResult(null);
    setShowDetailedReview(false);
    setAnswers({});
    setCurrentQuestion(0);
    setSubmitting(false);
    submitLock.current = false;
    void loadQuizzes();
  }, [loadQuizzes]);

  const submitAnswers = useCallback(async (forfeit = false, exitReason = '') => {
    if (!quizDetail || !user || submitLock.current || result) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      const payload = new Array(quizDetail.questions.length).fill(null);
      quizDetail.questions.forEach((q, displayIdx) => {
        const origIdx = (q as { originalIndex?: number }).originalIndex ?? displayIdx;
        payload[origIdx] = forfeit ? null : answers[displayIdx] ?? null;
      });
      const graded = await submitStudentQuiz(user, quizDetail.id, payload, { forfeit, exitReason });
      setResult(graded);
      // Chỉ báo đạt/chưa đạt sau khi máy chủ đã chấm.
      if (!forfeit) playSound(graded.status === 'passed' || graded.score >= 70 ? 'win' : 'sad');
    } catch (submitError) {
      Alert.alert('Không thể nộp bài', submitError instanceof Error ? submitError.message : 'Vui lòng thử lại.');
      submitLock.current = false;
    } finally {
      setSubmitting(false);
    }
  }, [answers, playSound, quizDetail, result, user]);

  useEffect(() => {
    if (!quizDetail || result || submitting) return undefined;
    const timer = setInterval(() => {
      setTimeLeft((remaining) => {
        if (remaining <= 1) {
          clearInterval(timer);
          void submitAnswers();
          return 0;
        }
        return remaining - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [quizDetail, result, submitAnswers, submitting]);

  const openQuiz = async (quiz: StudentQuiz) => {
    if (!user) return;
    if (isPreview) {
      Alert.alert('Chế độ xem trước', 'Không thể bắt đầu hoặc xem lại bài thi trong chế độ xem trước.');
      return;
    }
    try {
      const detail = await getStudentQuizForExam(user, quiz.id);
      const questionsWithIndex = (detail.questions || []).map((q, idx) => ({ ...q, originalIndex: idx }));
      const shuffledQuestions = detail.mySubmission ? questionsWithIndex : shuffleList(questionsWithIndex);
      setQuizDetail({ ...detail, questions: shuffledQuestions });
      setAnswers({});
      setCurrentQuestion(0);
      if (detail.mySubmission) {
        setResult({
          ...detail.mySubmission,
          detailedReview: detail.detailedReview.length
            ? detail.detailedReview
            : detail.mySubmission.detailedReview,
        });
      } else {
        setResult(null);
        setTimeLeft(detail.timeLimitMinutes * 60);
        submitLock.current = false;
      }
    } catch (openError) {
      Alert.alert('Không thể mở bài thi', openError instanceof Error ? openError.message : 'Vui lòng tải lại danh sách.');
    }
  };

  useEffect(() => {
    const quizId = route.params?.quizId;
    if (!quizId) {
      handledQuizId.current = '';
      return;
    }
    if (loading || handledQuizId.current === quizId) return;
    handledQuizId.current = quizId;
    const quiz = quizzes.find((item) => item.id === quizId);
    if (quiz) {
      setActiveTab('quiz');
      setNotificationQuizId(quiz.id);
      setTimeout(() => screenScrollRef.current?.scrollTo({ y: 0, animated: true }), 120);
    } else {
      Alert.alert('Không tìm thấy bài trắc nghiệm', 'Bài thi trong thông báo không còn khả dụng.');
    }
    navigation.setParams({ quizId: undefined });
  }, [loading, navigation, quizzes, route.params?.quizId]);

  const requestExit = useCallback(() => {
    if (!quizDetail) return;
    if (result) {
      closeQuiz();
      return;
    }
    Alert.alert(
      'Thoát sẽ bị tính rớt',
      'Bạn đang làm bài. Nếu thoát, hệ thống sẽ ghi nhận 0 điểm và thông báo cho giảng viên.',
      [
        { text: 'Ở lại làm tiếp', style: 'cancel' },
        { text: 'Thoát và nhận 0 điểm', style: 'destructive', onPress: () => void submitAnswers(true, 'Thoát phòng thi giữa giờ') },
      ],
    );
  }, [closeQuiz, quizDetail, result, submitAnswers]);

  useEffect(() => {
    if (!quizDetail) return undefined;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      requestExit();
      return true;
    });
    return () => listener.remove();
  }, [quizDetail, requestExit]);

  useEffect(() => {
    if (!quizDetail || result) return undefined;
    return navigation.addListener('beforeRemove', (event) => {
      event.preventDefault();
      requestExit();
    });
  }, [navigation, quizDetail, requestExit, result]);

  useEffect(() => {
    const active = Boolean(quizDetail && !result);
    DeviceEventEmitter.emit('mobile:exam-room-active', active);
    return () => DeviceEventEmitter.emit('mobile:exam-room-active', false);
  }, [quizDetail, result]);

  const askSubmit = () => {
    if (submitting || result) return;
    setSubmitConfirmationVisible(true);
  };

  const tabs: Array<{
    key: RoomTab;
    title: string;
    subtitle: string;
    Icon: typeof Trophy;
    colors: readonly string[];
  }> = [
    { key: 'quiz', title: 'Trắc nghiệm buổi học', subtitle: 'Bài do giảng viên giao theo buổi học', Icon: Trophy, colors: ['#1E293B', '#0F172A'] },
    { key: 'cert', title: 'Thi chứng nhận môn học', subtitle: 'Thi có camera · theo tiến độ khóa học', Icon: Monitor, colors: ['#60A5FA', '#3B82F6', '#2563EB'] },
    { key: 'scores', title: 'Xem điểm của tôi', subtitle: 'Nhật ký điểm trắc nghiệm & chứng nhận', Icon: Award, colors: ['#FB923C', '#F97316', '#EA580C'] },
    { key: 'mos-ic3', title: 'MOS / IC3', subtitle: 'Ôn tập và luyện thi chứng nhận', Icon: GraduationCap, colors: ['#A78BFA', '#8B5CF6', '#7C3AED'] },
  ];

  const dewTabs: Array<{
    key: RoomTab;
    title: string;
    subtitle: string;
    Icon: typeof Trophy;
    colors: readonly string[];
  }> = [
      {
        key: 'quiz',
        title: 'Bài kiểm tra chủ đề',
        subtitle: 'Ôn tập tổng hợp theo từng chủ đề',
        Icon: Trophy,
        colors: ['#1E293B', '#0F172A'],
      },
      {
        key: 'mos-ic3',
        title: 'Luyện thi MOS / IC3',
        subtitle: 'Bộ đề chuẩn quốc tế chấm điểm ngay',
        Icon: GraduationCap,
        colors: ['#A78BFA', '#8B5CF6', '#7C3AED'],
      },
      {
        key: 'scores',
        title: 'Bảng điểm & Chứng nhận',
        subtitle: 'Xem lịch sử điểm và thành tích',
        Icon: Award,
        colors: ['#FB923C', '#F97316', '#EA580C'],
      },
    ];

  if (quizDetail) {
    const question = quizDetail.questions[currentQuestion];
    const isPassed = !result?.forfeit && (result?.status === 'passed' || (result?.score ?? 0) >= 70);
    return (
      <AppScreen scroll={false} contentStyle={styles.examScreen}>
        <AppHeader
          title={result ? 'Kết quả bài trắc nghiệm' : 'Phòng thi trắc nghiệm'}
          subtitle={result ? undefined : quizDetail.title}
          onBack={requestExit}
        />
        {result ? (
          <ScrollView style={styles.examScroll} contentContainerStyle={styles.resultContent} showsVerticalScrollIndicator={false}>
            <Card style={styles.resultCard}>
              <View style={styles.resultHero}>
                <View style={styles.resultInfo}>
                  <Text style={styles.resultTitle}>{quizDetail.title}</Text>
                  <Text style={styles.resultTeacher}>Giảng viên · {quizDetail.teacherName}</Text>
                </View>
                <View style={styles.resultScoreBlock}>
                  <Text style={[styles.resultScore, isPassed ? styles.passText : styles.failText]}>{result.score}%</Text>
                  <View style={[styles.resultStatusBadge, isPassed ? styles.resultPassed : styles.resultFailed]}>
                    <Text style={[styles.resultStatus, isPassed ? styles.passText : styles.failText]}>
                      {result.forfeit ? 'Rớt · thoát giữa giờ' : isPassed ? 'Đạt yêu cầu' : 'Chưa đạt'}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.resultMetrics}>
                <View style={styles.resultMetric}>
                  <Text style={styles.metricLabel}>Số câu đúng</Text>
                  <Text style={styles.metricValue}>{result.correctCount}/{result.totalQuestions}</Text>
                </View>
                <View style={styles.resultMetric}>
                  <Text style={styles.metricLabel}>Số câu sai</Text>
                  <Text style={styles.metricValue}>{Math.max(0, result.totalQuestions - result.correctCount)}</Text>
                </View>
                <View style={styles.resultMetric}>
                  <Text style={styles.metricLabel}>Thời gian</Text>
                  <Text style={styles.metricValue}>{quizDetail.timeLimitMinutes} phút</Text>
                </View>
                <View style={styles.resultMetric}>
                  <Text style={styles.metricLabel}>Ngày nộp</Text>
                  <Text numberOfLines={1} style={styles.metricValue}>{formatDate(result.submittedAt)}</Text>
                </View>
              </View>
              {result.exitReason ? <Text style={styles.resultExitReason}>{result.exitReason}</Text> : null}
              <View style={{ flexDirection: 'column-reverse', gap: 8, width: '100%' }}>
                {!result.forfeit ? (
                  <ShareTriggerButton
                    onPress={() => setShareOpen(true)}
                    label="Chia sẻ kết quả"
                  />
                ) : null}
                <DewButton
                  variant="primary"
                  label="Quay lại danh sách"
                  onPress={closeQuiz}
                />
              </View>
            </Card>
            <ShareAchievementModal
              visible={shareOpen}
              onClose={() => setShareOpen(false)}
              data={buildExamShareData({
                title: quizDetail.title,
                kindLabel: 'TRẮC NGHIỆM BUỔI HỌC',
                score: result.score ?? 0,
                scoreMax: 100,
                correctCount: result.correctCount ?? 0,
                totalQuestions: result.totalQuestions ?? 0,
                passed: isPassed,
                timeLimitMinutes: quizDetail.timeLimitMinutes,
              }) as ShareAchievementData}
            />
            {!result.forfeit && result.detailedReview.length ? (
              <View style={styles.reviewList}>
                <Pressable
                  onPress={() => setShowDetailedReview((prev) => !prev)}
                  style={styles.reviewToggleBtn}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showDetailedReview }}
                >
                  <View style={styles.reviewToggleLeft}>
                    <HelpCircle size={18} color={theme.brand} />
                    <View style={styles.reviewToggleTitleWrap}>
                      <Text style={styles.sectionTitle}>Xem lại đáp án</Text>
                      <Text style={styles.reviewToggleSub}>
                        {showDetailedReview
                          ? `Đang hiện ${result.detailedReview.length} câu hỏi`
                          : `Nhấn để xem chi tiết đáp án (${result.detailedReview.length} câu)`}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.reviewToggleBadge}>
                    <Text style={styles.reviewToggleBadgeText}>{showDetailedReview ? 'Thu gọn' : 'Xem lại'}</Text>
                    {showDetailedReview ? <ChevronUp size={16} color={theme.brandDark} /> : <ChevronDown size={16} color={theme.brandDark} />}
                  </View>
                </Pressable>

                {showDetailedReview ? (
                  result.detailedReview.map((item, index) => (
                    <Card key={item.id} style={styles.reviewCard}>
                      <View style={styles.reviewHeader}>
                        <Text style={styles.reviewQuestionNumber}>Câu {index + 1}</Text>
                        <View style={[styles.reviewStatusBadge, item.isCorrect ? styles.reviewCorrectBadge : styles.reviewIncorrectBadge]}>
                          <Text style={[styles.reviewStatusText, item.isCorrect ? styles.reviewCorrect : styles.reviewIncorrect]}>
                            {item.isCorrect ? 'Đúng' : 'Chưa đúng'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.reviewQuestionText}>{item.questionText}</Text>
                      <View style={[styles.reviewAnswerBox, !item.isCorrect && styles.reviewAnswerWrong]}>
                        <Text style={styles.reviewAnswerLabel}>Câu trả lời của bạn</Text>
                        <Text style={styles.reviewAnswer}>{item.userAnswer == null ? 'Chưa trả lời' : item.options[item.userAnswer] || '-'}</Text>
                      </View>
                      <View style={styles.reviewAnswerBox}>
                        <Text style={styles.reviewAnswerLabel}>Đáp án đúng</Text>
                        <Text style={styles.reviewCorrect}>{item.options[item.correctAnswer] || '-'}</Text>
                      </View>
                      {item.explanation ? <Text style={styles.examMuted}>{item.explanation}</Text> : null}
                    </Card>
                  ))
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        ) : (
          <ScrollView style={styles.examScroll} contentContainerStyle={styles.roomContent} showsVerticalScrollIndicator={false}>
            <View style={styles.roomHeader}>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={styles.roomTitle}>{quizDetail.courseName}</Text>
                <Text numberOfLines={1} style={styles.roomSubtitle}>GV: {quizDetail.teacherName}</Text>
              </View>
              <View style={[styles.timerBadge, timeLeft <= 60 && styles.timerUrgent]}>
                <Clock size={17} color={timeLeft <= 60 ? '#F87171' : '#67E8F9'} />
                <Text style={[styles.timerText, timeLeft <= 60 && styles.failText]}>{formatExamClock(timeLeft)}</Text>
              </View>
            </View>
            <View style={styles.examProgress}>
              <View style={styles.examProgressTop}>
                <Text style={styles.examProgressLabel}>Tiến độ làm bài</Text>
                <Text style={styles.examProgressCount}>{Object.keys(answers).length}/{quizDetail.questions.length} câu</Text>
              </View>
              <View style={styles.examProgressTrack}>
                <View
                  style={[
                    styles.examProgressFill,
                    { width: `${quizDetail.questions.length ? (Object.keys(answers).length / quizDetail.questions.length) * 100 : 0}%` },
                  ]}
                />
              </View>
            </View>
            <View style={styles.answerLayout}>
              <View style={styles.questionPanel}>
                {question ? (
                  <>
                    <View style={styles.questionHeading}>
                      <Text style={styles.questionLabel}>Câu {currentQuestion + 1} / {quizDetail.questions.length}</Text>
                      <Text style={styles.examMuted}>{Object.keys(answers).length} câu đã làm</Text>
                    </View>
                    <Text style={styles.questionText}>{question.questionText}</Text>
                    <View style={styles.optionsList}>
                      {question.options.map((option, index) => {
                        const selected = answers[currentQuestion] === index;
                        return (
                          <Pressable
                            key={`${question.id}-${index}`}
                            onPress={() => {
                              playSound('pick');
                              setAnswers((previous) => ({ ...previous, [currentQuestion]: index }));
                            }}
                            style={[styles.option, selected && styles.optionSelected]}
                            accessibilityRole="radio"
                            accessibilityState={{ selected }}
                          >
                            <Text style={[styles.optionLetter, selected && styles.optionLetterSelected]}>{String.fromCharCode(65 + index)}</Text>
                            <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{option}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={styles.questionNavigation}>
                      <Pressable
                        disabled={currentQuestion === 0}
                        onPress={() => setCurrentQuestion((index) => Math.max(0, index - 1))}
                        style={[styles.secondaryButton, currentQuestion === 0 && styles.disabledButton]}
                        accessibilityRole="button"
                      >
                        <ChevronLeft size={18} color={colors.surface} /><Text style={styles.secondaryButtonText}>Câu trước</Text>
                      </Pressable>
                      {currentQuestion < quizDetail.questions.length - 1 ? (
                        <Pressable onPress={() => setCurrentQuestion((index) => index + 1)} style={styles.nextButton} accessibilityRole="button">
                          <Text style={styles.nextButtonText}>Câu tiếp</Text><ChevronRight size={18} color={fixedColor('#082F49')} />
                        </Pressable>
                      ) : (
                        <Pressable onPress={askSubmit} disabled={submitting} style={styles.primaryButton} accessibilityRole="button">
                          <Text style={styles.primaryButtonText}>{submitting ? 'Đang nộp...' : 'Nộp bài'}</Text>
                        </Pressable>
                      )}
                    </View>
                  </>
                ) : <Text style={styles.examMuted}>Bài thi chưa có câu hỏi.</Text>}
              </View>
              <Card style={styles.questionGridPanel}>
                <View style={styles.gridHeading}><LayoutGrid size={18} color="#38BDF8" /><Text style={styles.gridHeadingText}>Danh sách câu hỏi</Text></View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.questionGrid}>
                    {quizDetail.questions.map((item, index) => {
                      const selected = currentQuestion === index;
                      const answered = answers[index] !== undefined;
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => setCurrentQuestion(index)}
                          style={[
                            styles.questionNumber,
                            answered ? styles.questionNumberAnswered : styles.questionNumberUnanswered,
                            selected && styles.questionNumberCurrent,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Câu hỏi ${index + 1}${answered ? ', đã trả lời' : ', chưa trả lời'}`}
                        >
                          <Text style={[styles.questionNumberText, answered && styles.questionNumberTextActive]}>{index + 1}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
                <Text style={styles.gridLegend}>Đã làm: {Object.keys(answers).length} · Chưa làm: {quizDetail.questions.length - Object.keys(answers).length}</Text>
                <Pressable onPress={askSubmit} disabled={submitting} style={styles.submitButton} accessibilityRole="button">
                  <Text style={styles.primaryButtonText}>{submitting ? 'Đang nộp...' : 'Nộp bài thi'}</Text>
                </Pressable>
              </Card>
            </View>
          </ScrollView>
        )}
        <Modal
          visible={submitConfirmationVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSubmitConfirmationVisible(false)}
        >
          <View style={styles.submitModalOverlay}>
            <View style={styles.submitModalCard}>
              <Text style={styles.submitModalTitle}>Xác nhận nộp bài?</Text>
              <Text style={styles.submitModalMessage}>
                Bạn đã hoàn thành {Object.keys(answers).length}/{quizDetail.questions.length} câu. Bạn có chắc chắn muốn nộp bài ngay?
              </Text>
              <View style={styles.submitModalActions}>
                <DewButton
                  variant="white"
                  size="md"
                  label="Làm tiếp"
                  style={{ flex: 1 }}
                  onPress={() => setSubmitConfirmationVisible(false)}
                />
                <DewButton
                  variant="primary"
                  size="md"
                  loading={submitting}
                  label={submitting ? 'Đang nộp...' : 'Nộp bài ngay'}
                  style={{ flex: 1 }}
                  onPress={() => {
                    setSubmitConfirmationVisible(false);
                    void submitAnswers();
                  }}
                />
              </View>
            </View>
          </View>
        </Modal>
      </AppScreen>
    );
  }

  const columns = width >= 540 ? 2 : 1;
  const submittedQuizzes = quizzes.filter((quiz) => quiz.mySubmission);

  if (user?.role === 'student' && isFreePortalLocked(user)) {
    return (
      <AppScreen
        scrollViewRef={screenScrollRef}
        safeAreaStyle={{ backgroundColor: '#F8FAFC' }}
        contentStyle={{ backgroundColor: 'transparent' }}
      >
        <DewScreenBackdrop />
        <AppHeader title="Phòng luyện đề & thi" subtitle="Phòng thi chứng nhận và trắc nghiệm" showBackButton={false} centered />
        <View style={styles.examLockedWrap}>
          <View style={styles.examLockedCard}>
            <View style={styles.examLockedIconCircle}>
              <Lock size={34} color="#D97706" strokeWidth={2} />
            </View>
            <Text style={styles.examLockedTitle}>Phòng thi đang khóa</Text>
            <Text style={styles.examLockedDesc}>
              Tính năng làm bài thi và luyện đề chứng nhận chỉ dành cho học viên chính thức hoặc đã đăng ký gói khóa học.
            </Text>
            <DewButton
              variant="primary"
              size="md"
              fullWidth
              icon={<Sparkles size={16} color="#FFFFFF" />}
              label="Đăng ký gói để mở khóa"
              onPress={() => DeviceEventEmitter.emit('mobile:open-free-lock-modal')}
            />
          </View>
        </View>
      </AppScreen>
    );
  }

  const activeTabMeta = (isDewStudent ? dewTabs : tabs).find((tab) => tab.key === activeTab);

  return (
    <AppScreen
      scrollViewRef={screenScrollRef}
      safeAreaStyle={{ backgroundColor: '#F8FAFC' }}
      contentStyle={{ backgroundColor: 'transparent' }}
    >
      <DewScreenBackdrop />
      <AppHeader
        title={activeTab ? activeTabMeta?.title || (isDewStudent ? 'Phòng thi & Luyện đề' : 'Phòng thi') : (isDewStudent ? 'Phòng thi & Luyện đề' : 'Phòng thi')}
        subtitle={activeTab ? activeTabMeta?.subtitle : 'Các bài thi và kết quả học tập'}
        showBackButton={activeTab !== null}
        onBack={activeTab ? () => setActiveTab(null) : undefined}
        centered={activeTab === null}
      />
      {activeTab === null ? (
        isDewStudent ? (
          <View style={styles.dewExamListWrap}>
            {dewTabs.map(({ key, title, subtitle, Icon, colors: badgeColors }) => (
              <Pressable
                key={key}
                onPress={() => (key === 'mos-ic3' ? navigation.navigate('CertPrepCatalog') : setActiveTab(key))}
                accessibilityRole="button"
                accessibilityLabel={title}
                style={({ pressed }) => [pressed && { transform: [{ scale: 0.99 }], opacity: 0.94 }]}
              >
                <DewCard style={styles.dewExamCard} contentStyle={styles.dewExamCardContent}>
                  <View style={styles.dewExamIconWrap}>
                    <DewGradientFill colors={badgeColors} direction="diagonal" borderRadius={16} />
                    <View pointerEvents="none" style={styles.dewExamIconFg}>
                      <Icon size={25} color="#FFFFFF" strokeWidth={2.2} />
                    </View>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.dewExamCardTitle}>{title}</Text>
                    <Text style={styles.dewExamCardSub}>{subtitle}</Text>
                  </View>
                  <ChevronRight size={20} color="#64748B" />
                </DewCard>
              </Pressable>
            ))}
            <Text style={styles.dewExamDesktopFootnote}>
              Thi thực hành chứng nhận hỗ trợ đầy đủ trên máy tính
            </Text>
          </View>
        ) : (
          <View style={styles.dewExamListWrap}>
            {tabs.map(({ key, title, subtitle, Icon, colors: badgeColors }) => {
              const isCertification = key === 'cert';
              return (
                <View key={key} style={styles.tabCardWrap}>
                  <Pressable
                    onPress={() => isCertification ? null : key === 'mos-ic3'
                      ? navigation.navigate('CertPrepCatalog')
                      : setActiveTab(key)}
                    disabled={isCertification}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: isCertification }}
                    accessibilityLabel={isCertification ? `${title}, chỉ sử dụng trên máy tính` : title}
                    style={({ pressed }) => [
                      isCertification && styles.tabCardDisabled,
                      pressed && !isCertification && { transform: [{ scale: 0.99 }], opacity: 0.94 },
                    ]}
                  >
                    <DewCard style={styles.dewExamCard} contentStyle={styles.dewExamCardContent}>
                      <View style={styles.dewExamIconWrap}>
                        <DewGradientFill colors={badgeColors} direction="diagonal" borderRadius={16} />
                        <View pointerEvents="none" style={styles.dewExamIconFg}>
                          <Icon size={25} color="#FFFFFF" strokeWidth={2.2} />
                        </View>
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.dewExamCardTitle}>{title}</Text>
                        <Text style={styles.dewExamCardSub}>{isCertification ? 'Chỉ làm bài trên máy tính' : subtitle}</Text>
                        {isCertification ? (
                          <View style={styles.computerOnlyInline}>
                            <Lock size={12} color="#64748B" />
                            <Text style={styles.computerOnlyText}>Chỉ dành cho máy tính</Text>
                          </View>
                        ) : null}
                      </View>
                      <ChevronRight size={20} color="#64748B" />
                    </DewCard>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )
      ) : null}

      {activeTab !== null ? (activeTab === 'quiz' ? (
        <>
          {loading ? (
            <View style={styles.centerState}><ActivityIndicator color={theme.brand} size="large" /><Text style={styles.stateText}>Đang tải danh sách bài trắc nghiệm...</Text></View>
          ) : error ? (
            <Card style={styles.stateCard}>
              <AlertCircle size={30} color={colors.red} /><Text style={styles.stateTitle}>Không tải được danh sách</Text><Text style={styles.examMuted}>{error}</Text>
              <DewButton variant="primary" size="sm" label="Thử lại" onPress={() => void loadQuizzes()} />
            </Card>
          ) : quizzes.length === 0 ? (
            <EmptyState title="Hiện chưa có bài trắc nghiệm mới nào" message="Khi giảng viên giao bài thi buổi học, danh sách sẽ hiển thị tại đây." />
          ) : (
            <View style={[styles.quizGrid, width >= 680 && styles.quizGridWide]}>
              {[...quizzes].sort((left, right) => Number(right.id === notificationQuizId) - Number(left.id === notificationQuizId)).map((quiz) => {
                const submission = quiz.mySubmission;
                const hasSubmitted = Boolean(submission);
                const isPassed = !submission?.forfeit && (submission?.passed || (submission?.score ?? 0) >= 70);
                const startAt = quiz.startTime ? new Date(quiz.startTime).getTime() : 0;
                const notYetOpen = !hasSubmitted && Number.isFinite(startAt) && startAt > now;
                const deadlineAt = quiz.deadline ? new Date(quiz.deadline).getTime() : 0;
                const hasValidDeadline = Number.isFinite(deadlineAt) && deadlineAt > 0;
                const expired = !hasSubmitted && !notYetOpen && Number.isFinite(deadlineAt) && deadlineAt > 0 && deadlineAt <= now;
                const countdown = notYetOpen
                  ? `Mở sau: ${countdownText(startAt - now)}`
                  : hasValidDeadline
                    ? expired ? 'Đã hết hạn' : `Hết hạn sau: ${countdownText(deadlineAt - now)}`
                    : '';
                return (
                  <Card
                    key={quiz.id}
                    style={{
                      ...styles.quizCard,
                      ...(notificationQuizId === quiz.id ? styles.notificationQuizCard : {}),
                      ...(width >= 680 ? styles.quizCardWide : {}),
                    }}
                  >
                    {notificationQuizId === quiz.id ? <Text style={styles.notificationQuizLabel}>Bài trắc nghiệm trong thông báo</Text> : null}
                    <View style={styles.quizCardTop}>
                      <Text style={styles.coursePill}>{quiz.courseName || 'Bài thi buổi học'}</Text>
                      {hasSubmitted ? <Text style={[styles.statusPill, isPassed ? styles.statusPassed : styles.statusFailed]}>{submission?.forfeit ? 'Rớt · thoát' : isPassed ? 'Đạt' : 'Chưa đạt'}</Text> : null}
                    </View>
                    <Text style={styles.quizTitle}>{quiz.title}</Text>
                    <View style={styles.quizMeta}><Clock size={14} color={colors.muted} /><Text style={styles.metaText}>{quiz.timeLimitMinutes} phút</Text></View>
                    <View style={styles.quizMeta}><HelpCircle size={14} color={colors.muted} /><Text style={styles.metaText}>{quiz.questionsCount} câu hỏi</Text></View>
                    <View style={styles.quizMeta}><User size={14} color={colors.muted} /><Text numberOfLines={1} style={styles.metaText}>GV: {quiz.teacherName}</Text></View>
                    {countdown ? <View style={styles.quizMeta}><AlertCircle size={14} color={expired || notYetOpen ? '#D97706' : colors.blue} /><Text style={[styles.metaText, (expired || notYetOpen) && styles.warningText]}>{countdown}</Text></View> : null}
                    {hasSubmitted ? (
                      <View style={[styles.scoreStrip, submission?.forfeit && styles.forfeitStrip]}>
                        <Text style={styles.metaText}>{submission?.forfeit ? 'Rớt do thoát giữa giờ' : 'Kết quả đã nộp:'}</Text>
                        <Text style={styles.scoreText}>{submission?.score ?? 0}%{!submission?.forfeit ? ` (${submission?.correctCount ?? 0}/${submission?.totalQuestions ?? 0} câu)` : ''}</Text>
                      </View>
                    ) : null}
                    {hasSubmitted ? (
                      <Pressable
                        onPress={() => void openQuiz(quiz)}
                        disabled={isPreview}
                        style={[styles.quizAction, styles.reviewAction]}
                        accessibilityRole="button"
                      >
                        <CheckCircle size={16} color="#FFFFFF" />
                        <Text style={styles.quizActionText}>{`Xem lại bài thi (${submission?.score ?? 0}%)`}</Text>
                      </Pressable>
                    ) : expired || notYetOpen ? (
                      <Pressable
                        disabled
                        style={[styles.quizAction, styles.lockedAction]}
                        accessibilityRole="button"
                      >
                        <Clock size={16} color="#475569" />
                        <Text style={[styles.quizActionText, styles.lockedActionText]}>
                          {notYetOpen ? 'Chưa đến giờ' : 'Đã hết hạn'}
                        </Text>
                      </Pressable>
                    ) : (
                      <DewButton
                        variant="primary"
                        size="sm"
                        fullWidth
                        disabled={isPreview}
                        icon={<Play size={16} color="#FFFFFF" />}
                        label="Bắt đầu thi trắc nghiệm"
                        onPress={() => void openQuiz(quiz)}
                      />
                    )}
                  </Card>
                );
              })}
            </View>
          )}
        </>
      ) : activeTab === 'scores' ? (
        <View style={styles.scoreSection}>
          <Card style={styles.scoreHeader}><Trophy size={18} color={colors.surface} /><Text style={styles.scoreHeaderText}>Nhật ký điểm số</Text></Card>
          <View style={styles.scoreTabs} accessibilityRole="tablist">
            {(['quiz', 'cert'] as const).map((tab) => (
              <Pressable key={tab} onPress={() => setScoreTab(tab)} style={styles.flex} accessibilityRole="tab" accessibilityState={{ selected: scoreTab === tab }}>
                <Text style={scoreTab === tab ? styles.scoreTabActive : styles.scoreTabDisabled}>{tab === 'quiz' ? 'Trắc nghiệm GV' : 'Thi chứng nhận'}</Text>
              </Pressable>
            ))}
          </View>
          {scoreTab === 'cert' ? (
            certScores.loading ? <View style={styles.centerState}><ActivityIndicator color={theme.brand} /></View>
              : certScores.error ? <EmptyState title="Không tải được điểm thi chứng nhận" message={certScores.error} />
                : certScores.data.length ? certScores.data.map((score) => {
                  const quizPercent = score.quizScore != null && score.quizTotal ? Math.round((score.quizScore / score.quizTotal) * 100) : null;
                  return (
                    <View key={score.id} style={styles.scoreRow}>
                      <View style={styles.flex}>
                        <Text style={styles.quizTitle}>{score.label}</Text>
                        <Text style={styles.metaText}>
                          {`Trắc nghiệm: ${score.quizScore != null && score.quizTotal ? `${score.quizScore}/${score.quizTotal} (${quizPercent}%)` : '--'}`}
                          {` · Thực hành: ${score.essayScore != null ? `${score.essayScore}/10` : score.practiceSubmitted ? 'Chờ chấm' : '--'}`}
                          {score.attemptCount > 0 ? ` · Lần ${score.attemptCount + 1}` : ''}
                        </Text>
                      </View>
                      <Text style={[styles.scoreText, score.status === 'dat' ? styles.passText : score.status === 'khong_dat' ? styles.failText : styles.metaText]}>
                        {score.status === 'dat' ? 'Đạt' : score.status === 'khong_dat' ? 'Chưa đạt' : score.status === 'dang_thi' ? 'Đang thi' : 'Chưa thi'}
                      </Text>
                    </View>
                  );
                }) : <EmptyState title="Chưa có điểm thi chứng nhận" message="Kết quả thi chứng nhận trên máy tính sẽ hiển thị tại đây." />
          ) : loading ? <View style={styles.centerState}><ActivityIndicator color={theme.brand} /></View> : submittedQuizzes.length ? submittedQuizzes.map((quiz) => (
            <Pressable key={quiz.id} onPress={() => void openQuiz(quiz)} style={styles.scoreRow} accessibilityRole="button">
              <View style={styles.flex}><Text style={styles.quizTitle}>{quiz.title}</Text><Text style={styles.metaText}>{quiz.courseName} · {quiz.mySubmission?.submittedAt ? formatDate(quiz.mySubmission.submittedAt) : 'Đã nộp'}</Text></View>
              <Text style={[styles.scoreText, quiz.mySubmission?.passed ? styles.passText : styles.failText]}>{quiz.mySubmission?.forfeit ? 'Rớt' : `${quiz.mySubmission?.score ?? 0}%`}</Text>
            </Pressable>
          )) : <EmptyState title="Chưa có kết quả trắc nghiệm" message="Kết quả bài làm sẽ hiển thị tại đây sau khi nộp bài." />}
        </View>
      ) : activeTab === 'cert' ? (
        <Card style={styles.disabledInfo}><Monitor size={24} color={colors.muted} /><Text style={styles.sectionTitle}>Thi chứng nhận chỉ trên máy tính</Text><Text style={styles.examMuted}>Để bảo đảm camera và giám sát bài thi, hãy mở Phòng thi trên máy tính.</Text></Card>
      ) : (
        <Card style={styles.disabledInfo}><GraduationCap size={24} color={colors.purple} /><Text style={styles.sectionTitle}>MOS / IC3</Text><Text style={styles.examMuted}>Mở mục ôn tập chứng nhận để xem đề luyện tập.</Text><DewButton variant="primary" size="sm" label="Mở ôn tập MOS / IC3" onPress={() => navigation.navigate('CertPrepCatalog')} /></Card>
      )) : null}
    </AppScreen>
  );
}

const styles = createThemedStyles((colors) => StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  examScreen: { flex: 1, paddingBottom: spacing.sm },
  examScroll: { flex: 1 },
  tabGrid: { gap: spacing.md, marginBottom: spacing.lg },
  tabGridWide: { flexDirection: 'row', flexWrap: 'wrap' },
  tabCardWrap: { position: 'relative' },
  tabCardWrapWide: { width: '48.5%' },
  tabCard: {
    minHeight: 88,
    padding: spacing.md,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  tabCardActive: { borderColor: brandScale[600], backgroundColor: '#FEF2F2' },
  tabCardDisabled: { opacity: 0.68 },
  tabIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '800' },
  tabSubtitle: { color: colors.muted, fontSize: typography.caption, marginTop: 3, lineHeight: 17 },
  certificationVeil: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(255,255,255,0.72)', borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  computerOnlyInline: {
    alignSelf: 'flex-start',
    marginTop: 6,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  computerOnly: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  computerOnlyText: { color: '#475569', fontSize: typography.micro, fontWeight: '800' },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm, marginBottom: spacing.md },
  sectionTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '900', flexShrink: 1 },
  examMuted: { color: colors.muted, fontSize: typography.caption, lineHeight: 18, marginTop: 3 },
  refreshButton: { width: 38, height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas },
  centerState: { alignItems: 'center', justifyContent: 'center', padding: spacing.xxxl, gap: spacing.sm },
  stateText: { color: colors.muted, fontSize: typography.caption, fontWeight: '700', textAlign: 'center' },
  stateCard: { alignItems: 'center', gap: spacing.sm },
  stateTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '900' },
  quizGrid: { gap: spacing.md },
  quizGridWide: { flexDirection: 'row', flexWrap: 'wrap' },
  quizCard: { gap: spacing.sm },
  notificationQuizCard: { borderColor: brandScale[600], borderWidth: 2, backgroundColor: '#FEF2F2' },
  notificationQuizLabel: { color: colors.brand, fontSize: typography.micro, fontWeight: '900' },
  quizCardWide: { width: '48%' },
  quizCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  coursePill: { color: '#4338CA', backgroundColor: '#EEF2FF', borderColor: '#E0E7FF', borderWidth: 1, borderRadius: 7, paddingVertical: 3, paddingHorizontal: 7, fontSize: typography.micro, fontWeight: '900', flexShrink: 1, overflow: 'hidden' },
  statusPill: { borderWidth: 1, borderRadius: 7, paddingVertical: 3, paddingHorizontal: 7, fontSize: typography.micro, fontWeight: '900', overflow: 'hidden' },
  statusPassed: { color: '#15803D', backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  statusFailed: { color: brandScale[700], backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  quizTitle: { color: '#0F172A', fontSize: typography.small, fontWeight: '900', lineHeight: 21 },
  quizMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { color: colors.muted, fontSize: typography.micro, fontWeight: '700', flexShrink: 1 },
  warningText: { color: '#B45309' },
  scoreStrip: { marginTop: spacing.xs, padding: spacing.sm, borderRadius: radius.sm, borderColor: '#BBF7D0', borderWidth: 1, backgroundColor: '#F0FDF4', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  forfeitStrip: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  scoreText: { color: '#15803D', fontSize: typography.small, fontWeight: '900' },
  quizAction: { marginTop: spacing.xs, minHeight: 42, borderRadius: radius.sm, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, paddingHorizontal: spacing.sm },
  startAction: { backgroundColor: colors.brand },
  reviewAction: { backgroundColor: '#059669' },
  lockedAction: { backgroundColor: '#CBD5E1' },
  quizActionText: { color: colors.surface, fontSize: typography.micro, fontWeight: '900' },
  lockedActionText: { color: '#475569' },
  scoreSection: { gap: spacing.sm },
  scoreHeader: { backgroundColor: colors.brand, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  scoreHeaderText: { color: colors.surface, fontSize: typography.small, fontWeight: '900' },
  scoreTabs: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: radius.sm, padding: 5, gap: 5 },
  scoreTabActive: { flex: 1, textAlign: 'center', color: colors.brand, backgroundColor: colors.surface, padding: spacing.sm, borderRadius: radius.sm, fontSize: typography.micro, fontWeight: '900', overflow: 'hidden' },
  scoreTabDisabled: { flex: 1, textAlign: 'center', color: colors.muted, padding: spacing.sm, fontSize: typography.micro, fontWeight: '900', overflow: 'hidden' },
  scoreRow: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  disabledInfo: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  examMutedCenter: { textAlign: 'center' },
  roomContent: { paddingBottom: spacing.lg, gap: spacing.sm },
  roomHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, backgroundColor: '#0F172A', borderRadius: radius.md },
  roomTitle: { color: '#F8FAFC', fontSize: typography.small, fontWeight: '900' },
  roomSubtitle: { color: '#94A3B8', fontSize: typography.micro, marginTop: 2 },
  timerBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: radius.sm, backgroundColor: '#0E2938', paddingVertical: 6, paddingHorizontal: spacing.sm },
  timerUrgent: { backgroundColor: '#3F1D24' },
  timerText: { color: '#67E8F9', fontSize: typography.small, fontWeight: '900', fontVariant: ['tabular-nums'] },
  examProgress: { gap: 5, paddingHorizontal: 2 },
  examProgressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  examProgressLabel: { color: colors.muted, fontSize: typography.micro, fontWeight: '700' },
  examProgressCount: { color: colors.ink, fontSize: typography.micro, fontWeight: '900' },
  examProgressTrack: { height: 5, overflow: 'hidden', borderRadius: radius.pill, backgroundColor: '#E2E8F0' },
  examProgressFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.green },
  failText: { color: '#F87171' },
  passText: { color: '#4ADE80' },
  answerLayout: { gap: spacing.sm },
  questionPanel: { padding: spacing.sm, borderRadius: radius.md, backgroundColor: '#111827', borderColor: '#263244', borderWidth: 1 },
  questionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  questionLabel: { color: '#7DD3FC', fontSize: typography.micro, fontWeight: '900' },
  questionText: { color: '#F8FAFC', fontSize: typography.body, fontWeight: '800', lineHeight: 23, marginBottom: spacing.md },
  optionsList: { gap: spacing.xs },
  option: { minHeight: 44, borderRadius: radius.sm, backgroundColor: '#1E293B', borderWidth: 1, borderColor: '#334155', paddingVertical: 6, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  optionSelected: { backgroundColor: '#0C4A6E', borderColor: '#38BDF8' },
  optionLetter: { width: 28, height: 28, textAlign: 'center', textAlignVertical: 'center', color: '#94A3B8', backgroundColor: '#0F172A', borderRadius: 14, overflow: 'hidden', fontWeight: '900', paddingTop: 5 },
  optionLetterSelected: { color: fixedColor('#082F49'), backgroundColor: '#7DD3FC' },
  optionText: { flex: 1, color: '#CBD5E1', fontSize: typography.caption, lineHeight: 18 },
  optionTextSelected: { color: '#F0F9FF', fontWeight: '800' },
  questionNavigation: { marginTop: spacing.md, flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  secondaryButton: { backgroundColor: '#334155', borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 4 },
  secondaryButtonText: { color: colors.surface, fontSize: typography.micro, fontWeight: '900' },
  nextButton: { backgroundColor: '#38BDF8', borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 4 },
  nextButtonText: { color: fixedColor('#082F49'), fontSize: typography.micro, fontWeight: '900' },
  disabledButton: { opacity: 0.45 },
  questionGridPanel: { padding: spacing.sm, backgroundColor: '#0E1420', borderColor: '#263244', gap: spacing.sm },
  gridHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  gridHeadingText: { color: '#CBD5E1', fontSize: typography.caption, fontWeight: '900' },
  questionGrid: { flexDirection: 'row', gap: spacing.xs },
  questionNumber: { minWidth: 38, height: 36, paddingHorizontal: spacing.sm, borderRadius: radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  questionNumberUnanswered: { backgroundColor: '#374151', borderColor: '#6B7280' },
  questionNumberAnswered: { backgroundColor: '#166534', borderColor: '#4ADE80' },
  questionNumberCurrent: { borderWidth: 2, borderColor: '#38BDF8' },
  questionNumberText: { color: '#94A3B8', fontSize: typography.micro, fontWeight: '800' },
  questionNumberTextActive: { color: colors.surface },
  gridLegend: { color: '#94A3B8', fontSize: typography.micro, fontWeight: '700' },
  submitButton: { minHeight: 40, backgroundColor: colors.brand, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  submitModalOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(15, 23, 42, 0.62)' },
  submitModalCard: { width: '100%', maxWidth: 380, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  submitModalTitle: { color: colors.ink, fontSize: typography.heading, fontWeight: '900' },
  submitModalMessage: { color: colors.muted, fontSize: typography.body, lineHeight: 23, marginTop: spacing.sm },
  submitModalActions: { flexDirection: 'row', gap: 10, marginTop: spacing.lg },
  submitModalCancel: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.sm, backgroundColor: colors.canvas },
  submitModalCancelText: { color: colors.ink, fontSize: typography.micro, fontWeight: '800' },
  submitModalConfirm: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.sm, backgroundColor: colors.brand },
  primaryButton: { minHeight: 42, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.brand, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: colors.surface, fontSize: typography.micro, fontWeight: '900' },
  resultContent: { paddingBottom: spacing.xxl, gap: spacing.sm },
  resultCard: { gap: spacing.md, padding: spacing.md, backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' },
  resultHero: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  resultInfo: { flex: 1, gap: 4 },
  resultScoreBlock: { alignItems: 'flex-end', gap: 4 },
  resultTeacher: { color: '#64748B', fontSize: typography.micro, lineHeight: 16 },
  resultPassed: { backgroundColor: '#DCFCE7' },
  resultFailed: { backgroundColor: '#FEE2E2' },
  resultTitle: { color: '#0F172A', fontSize: typography.body, fontWeight: '900' },
  resultScore: { fontSize: 26, lineHeight: 30, fontWeight: '900' },
  resultStatusBadge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  resultStatus: { fontSize: 9, lineHeight: 13, fontWeight: '900', letterSpacing: 0.4 },
  resultMetrics: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  resultMetric: { width: '48%', minHeight: 48, backgroundColor: '#F1F5F9', borderRadius: radius.sm, padding: spacing.sm, justifyContent: 'center' },
  metricLabel: { color: '#64748B', fontSize: typography.micro, fontWeight: '700' },
  metricValue: { color: '#0F172A', fontSize: typography.caption, fontWeight: '900', marginTop: 2 },
  resultExitReason: { color: brandScale[700], fontSize: typography.caption, fontWeight: '700' },
  resultBackButton: { minHeight: 40, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, backgroundColor: colors.brand, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  reviewList: { gap: spacing.sm },
  reviewToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reviewToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  reviewToggleTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reviewToggleSub: {
    fontSize: typography.micro,
    color: colors.muted,
  },
  reviewToggleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  reviewToggleBadgeText: {
    fontSize: typography.micro,
    fontWeight: '600',
    color: colors.brandDark,
  },
  reviewCard: { backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', padding: spacing.md, gap: spacing.sm },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reviewQuestionNumber: { color: '#0F172A', fontSize: typography.caption, fontWeight: '900' },
  reviewQuestionText: { color: '#0F172A', fontSize: typography.body, fontWeight: '700', lineHeight: 22 },
  reviewStatusBadge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  reviewCorrectBadge: { backgroundColor: '#DCFCE7' },
  reviewIncorrectBadge: { backgroundColor: '#FEE2E2' },
  reviewStatusText: { fontSize: typography.micro, fontWeight: '800' },
  reviewIncorrect: { color: '#B91C1C' },
  reviewAnswerBox: { padding: spacing.sm, borderRadius: radius.sm, backgroundColor: '#F0FDF4', gap: 3 },
  reviewAnswerWrong: { backgroundColor: '#FFF1F2' },
  reviewAnswerLabel: { color: '#64748B', fontSize: typography.micro, fontWeight: '700' },
  reviewAnswer: { color: '#0F172A', fontSize: typography.caption, fontWeight: '700' },
  reviewCorrect: { color: '#15803D', fontSize: typography.caption, fontWeight: '800' },
  examLockedWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, minHeight: 420 },
  examLockedCard: { width: '100%', maxWidth: 400, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 4 },
  examLockedIconCircle: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  examLockedTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 6, textAlign: 'center' },
  examLockedDesc: { fontSize: 12.5, lineHeight: 19, color: '#64748B', textAlign: 'center', marginBottom: 16 },
  examLockedCtaBtn: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11, borderRadius: 12, backgroundColor: brandScale[600], borderWidth: 1, borderColor: 'rgba(255,255,255,0.34)' },
  examLockedCtaText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  dewExamListWrap: {
    gap: 12,
  },
  dewExamCard: {
    borderRadius: 22,
  },
  dewExamCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  dewExamIconWrap: {
    position: 'relative',
    width: 50,
    height: 50,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 3,
  },
  dewExamIconFg: {
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewExamCardTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  dewExamCardSub: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
    lineHeight: 18,
  },
  dewExamDesktopFootnote: {
    marginTop: 4,
    textAlign: 'center',
    fontSize: 11.5,
    fontStyle: 'italic',
    fontWeight: '600',
    color: '#64748B',
  },
}));
