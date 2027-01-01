/**
 * CertPrepScreens.tsx
 * Màn hình ôn thi MOS/IC3 - tương đương CertPrepCatalogPage, CertPrepLevelPage,
 * CertPrepStudentPlayer, CertPrepResult của web app.
 */
import { fixedColor } from '../theme/darkAdapt';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View,
  type ImageStyle,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Award, BookOpen, CheckCircle, ChevronDown, ChevronLeft, ChevronRight, Clock, Download, Eye, FileText, Flag, GraduationCap,
  LayoutGrid, ListChecks, RefreshCw, Upload, X,
} from 'lucide-react-native';
import {
  AppHeader, AppScreen, Card, EmptyState, ErrorState, LoadingSkeleton, PrimaryButton,
} from '../components/ui';
import { brandScale, colors, radius, spacing, typography, theme, createThemedStyles } from '../theme/tokens';
import type { AppStackParamList } from '../navigation/types';
import { getMobileImageSource, resolveMobileProtectedUrl } from '../services/apiClient';
import certPrepApi, {
  type CertPrepAttempt, type CertPrepCourse, type CertPrepEssayFile, type CertPrepLevel, type CertPrepSession, type CertPrepTest,
  type CertPrepQuestion,
} from '../services/certPrepApi';
import { useAuth } from '../app/AuthContext';
import { useGameSounds } from '../components/dailyPractice/useGameSounds';
import { ShareAchievementModal, ShareTriggerButton, type ShareAchievementData } from '../components/ShareAchievementModal';
import { buildExamShareData } from '../../../shared/dailyPractice/shareAchievement.mjs';

type Navigation = NativeStackNavigationProp<AppStackParamList>;

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatSeconds(s: number) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function isAccessExpired(expiresAt?: string) {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() < Date.now();
}

function isCertPrepQuestionAnswered(question: CertPrepQuestion | undefined, value: unknown): boolean {
  if (!question) return false;
  if (question.type === 'single_choice') {
    return typeof value === 'number' && Number.isFinite(value);
  }
  if (question.type === 'multiple_choice') {
    return Array.isArray(value) && value.length > 0;
  }
  if (question.type === 'matching') {
    const items = question.matchingItems || [];
    if (!items.length || !Array.isArray(value)) return false;
    const byItem = new Map(value.map((p: any) => [String(p?.itemId || ''), String(p?.targetId || '')]));
    return items.every((item) => Boolean(byItem.get(String(item.id))));
  }
  if (question.type === 'true_false_grid') {
    const statements = question.statements || [];
    if (!statements.length || !Array.isArray(value)) return false;
    const byId = new Map(value.map((r: any) => [String(r?.id || ''), r?.value]));
    return statements.every((s) => typeof byId.get(String(s.id)) === 'boolean');
  }
  return false;
}

// ── CertPrep Catalog ──────────────────────────────────────────────────────────

export function CertPrepCatalogScreen() {
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const [catalog, setCatalog] = useState<CertPrepCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<CertPrepCourse | null>(null);

  const loadCatalog = useCallback(async () => {
    if (!user || user.previewMode) {
      // Demo mode: dữ liệu giả
      setCatalog([
        {
          id: 'mos-word', name: 'MOS Word 2019', description: 'Ôn thi chứng nhận Word',
          levels: [
            { id: 'mos-word-basic', title: 'Cơ bản', courseId: 'mos-word' },
            { id: 'mos-word-advanced', title: 'Nâng cao', courseId: 'mos-word' },
          ],
        },
        {
          id: 'mos-excel', name: 'MOS Excel 2019', description: 'Ôn thi chứng nhận Excel',
          levels: [
            { id: 'mos-excel-basic', title: 'Cơ bản', courseId: 'mos-excel' },
          ],
        },
        {
          id: 'ic3-key', name: 'IC3 - Key Applications', description: 'Ôn thi IC3',
          levels: [
            { id: 'ic3-key-l1', title: 'Level 1', courseId: 'ic3-key' },
          ],
        },
      ]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await certPrepApi.getCatalog();
      setCatalog(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải danh sách khóa ôn thi.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { void loadCatalog(); }, [loadCatalog]);

  if (loading) {
    return (
      <AppScreen>
        <AppHeader title="Ôn thi MOS / IC3" />
        <LoadingSkeleton rows={4} />
      </AppScreen>
    );
  }

  if (error) {
    return (
      <AppScreen>
        <AppHeader title="Ôn thi MOS / IC3" />
        <ErrorState message={error} onRetry={loadCatalog} />
      </AppScreen>
    );
  }

  if (selectedCourse) {
    return (
      <AppScreen>
        <AppHeader
          title={selectedCourse.name}
          subtitle="Chọn level để xem đề thi"
          onBack={() => setSelectedCourse(null)}
        />
        {isAccessExpired(selectedCourse.expiresAt) ? (
          <View style={styles.expiredBanner}>
            <Text style={styles.expiredText}>Quyền truy cập đã hết hạn.</Text>
          </View>
        ) : null}
        <View style={styles.levelList}>
          {selectedCourse.levels.map((level) => (
            <Pressable
              key={level.id}
              style={({ pressed }) => [styles.levelCard, pressed && styles.pressed]}
              onPress={() => navigation.navigate('CertPrepLevel', { levelId: level.id, courseName: selectedCourse.name })}
              accessibilityRole="button"
            >
              <View style={styles.levelIcon}>
                <GraduationCap size={20} color={theme.brand} />
              </View>
              <View style={styles.levelInfo}>
                <Text style={styles.levelTitle}>{level.title}</Text>
                {level.subtitle ? <Text style={styles.levelSub}>{level.subtitle}</Text> : null}
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      <AppHeader title="Ôn thi MOS / IC3" subtitle="Luyện tập và kiểm tra kiến thức theo từng cấp độ" />
      {catalog.length === 0 ? (
        <EmptyState title="Chưa có khóa ôn thi" message="Bạn chưa được cấp quyền truy cập khóa ôn thi nào." />
      ) : (
        <View style={styles.courseGrid}>
          {catalog.map((course) => (
            <Pressable
              key={course.id}
              style={({ pressed }) => [styles.courseCard, pressed && styles.pressed]}
              onPress={() => setSelectedCourse(course)}
              accessibilityRole="button"
            >
              <View style={styles.courseCardHeader}>
                <BookOpen size={22} color="#FFFFFF" />
              </View>
              <View style={styles.courseCardBody}>
                <Text style={styles.courseCardName}>{course.name}</Text>
                {course.description ? <Text style={styles.courseCardDesc}>{course.description}</Text> : null}
                <Text style={styles.courseCardLevels}>{course.levels.length} level</Text>
              </View>
              {isAccessExpired(course.expiresAt) ? (
                <View style={styles.expiredTag}><Text style={styles.expiredTagText}>Hết hạn</Text></View>
              ) : null}
            </Pressable>
          ))}
        </View>
      )}
    </AppScreen>
  );
}

// ── CertPrep Level ────────────────────────────────────────────────────────────

type LevelRouteProps = NativeStackScreenProps<AppStackParamList, 'CertPrepLevel'>['route'];

export function CertPrepLevelScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<LevelRouteProps>();
  const { levelId, courseName } = route.params;
  const { user } = useAuth();
  const [tests, setTests] = useState<CertPrepTest[]>([]);
  const [levelTitle, setLevelTitle] = useState('');
  const [expiresAt, setExpiresAt] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [immediateFeedback, setImmediateFeedback] = useState(true);

  const load = useCallback(async () => {
    if (!user || user.previewMode) {
      setLevelTitle('Level Demo');
      setTests([
        { id: 't1', title: 'Đề thi số 1', questionCount: 20, timeLimitMinutes: 30, status: 'not_started' },
        { id: 't2', title: 'Đề thi số 2', questionCount: 25, timeLimitMinutes: 35, status: 'completed', lastScore: 88 },
        { id: 't3', title: 'Đề thi số 3 (Tổng hợp)', questionCount: 30, timeLimitMinutes: 45, status: 'in_progress', lastSessionId: 'demo-session-1' },
      ]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await certPrepApi.getLevelTests(levelId);
      setLevelTitle(data.level?.title || '');
      setExpiresAt(data.expiresAt);
      setTests(data.tests || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải đề thi.');
    } finally {
      setLoading(false);
    }
  }, [levelId, user]);

  useEffect(() => { void load(); }, [load]);

  const handleStart = useCallback(async (test: CertPrepTest) => {
    if (starting) return;
    if (isAccessExpired(expiresAt)) {
      Alert.alert('Hết hạn', 'Quyền truy cập level này đã hết hạn.');
      return;
    }
    setStarting(true);
    try {
      if (user?.previewMode) {
        navigation.navigate('CertPrepPlayer', { sessionId: 'demo-session', testTitle: test.title });
        return;
      }
      const session = await certPrepApi.startSession(test.id, {
        feedbackMode: immediateFeedback ? 'immediate' : 'after_submit',
      });
      const sid = session?.id || (session as unknown as { _id?: string })?._id;
      if (!sid) throw new Error('Không nhận được phiên từ máy chủ.');
      navigation.navigate('CertPrepPlayer', { sessionId: String(sid), testTitle: test.title });
    } catch (e) {
      Alert.alert('Lỗi', e instanceof Error ? e.message : 'Không thể bắt đầu bài thi.');
    } finally {
      setStarting(false);
    }
  }, [starting, expiresAt, immediateFeedback, navigation, user]);

  const handleResume = useCallback((test: CertPrepTest) => {
    if (test.lastSessionId) {
      navigation.navigate('CertPrepPlayer', { sessionId: test.lastSessionId, testTitle: test.title });
    }
  }, [navigation]);

  if (loading) {
    return (
      <AppScreen>
        <AppHeader title="Đề thi" onBack={() => navigation.goBack()} />
        <LoadingSkeleton rows={3} />
      </AppScreen>
    );
  }

  if (error) {
    return (
      <AppScreen>
        <AppHeader title="Đề thi" onBack={() => navigation.goBack()} />
        <ErrorState message={error} onRetry={load} />
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      <AppHeader
        title={levelTitle || 'Danh sách đề thi'}
        subtitle={courseName}
        onBack={() => navigation.goBack()}
      />
      {isAccessExpired(expiresAt) ? (
        <View style={styles.expiredBanner}>
          <Text style={styles.expiredText}>Quyền truy cập đã hết hạn. Vui lòng liên hệ trung tâm.</Text>
        </View>
      ) : null}
      <Card style={styles.feedbackToggleCard}>
        <View style={styles.feedbackToggleRow}>
          <View style={styles.feedbackToggleCopy}>
            <Text style={styles.feedbackToggleTitle}>Hiện đáp án đúng / sai khi làm bài</Text>
            <Text style={styles.feedbackToggleDesc}>
              {immediateFeedback ? 'Xem đúng/sai ngay sau mỗi câu.' : 'Chỉ xem đáp án sau khi nộp bài.'}
            </Text>
          </View>
          <Switch
            value={immediateFeedback}
            onValueChange={setImmediateFeedback}
            trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
            thumbColor={immediateFeedback ? '#C62828' : '#FFFFFF'}
            {...(Platform.OS === 'web' ? ({ activeThumbColor: brandScale[600] } as Record<string, string>) : {})}
          />
        </View>
      </Card>
      <View style={styles.testList}>
        {tests.map((test) => (
          <Card key={test.id} style={styles.testCard}>
            <View style={styles.testCardHeader}>
              <View style={styles.testCardTitleRow}>
                <ListChecks size={18} color={theme.brand} />
                <Text style={styles.testCardTitle}>{test.title}</Text>
              </View>
              {test.status === 'completed' && test.lastScore !== undefined ? (
                <View style={styles.scoreBadge}>
                  <Text style={styles.scoreText}>{test.lastScore}%</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.testCardMeta}>
              <Text style={styles.testCardMetaText}>
                {test.questionCount} câu • {test.timeLimitMinutes ?? '-'} phút
              </Text>
            </View>
            <View style={styles.testCardActions}>
              {test.status === 'in_progress' && test.lastSessionId ? (
                <PrimaryButton
                  title="Tiếp tục làm"
                  onPress={() => handleResume(test)}
                  variant="secondary"
                />
              ) : null}
              <PrimaryButton
                title={test.status === 'completed' ? 'Làm lại' : 'Bắt đầu'}
                onPress={() => handleStart(test)}
                loading={starting}
              />
            </View>
          </Card>
        ))}
        {tests.length === 0 ? (
          <EmptyState title="Chưa có đề thi" message="Level này chưa có đề thi nào." />
        ) : null}
      </View>
    </AppScreen>
  );
}

// ── CertPrep Player ───────────────────────────────────────────────────────────

type PlayerRouteProps = NativeStackScreenProps<AppStackParamList, 'CertPrepPlayer'>['route'];

export function CertPrepPlayerScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<PlayerRouteProps>();
  const { sessionId, testTitle } = route.params;
  const { user } = useAuth();

  const [questions, setQuestions] = useState<CertPrepQuestion[]>([]);
  const playSound = useGameSounds();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [feedbackMode, setFeedbackMode] = useState<'immediate' | 'after_submit'>('immediate');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [promptFile, setPromptFile] = useState<CertPrepEssayFile | null>(null);
  const [essayAnswerFile, setEssayAnswerFile] = useState<CertPrepEssayFile | null>(null);
  const [uploadingEssay, setUploadingEssay] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState('');
  const [submitDialogVisible, setSubmitDialogVisible] = useState(false);
  const [exitDialogVisible, setExitDialogVisible] = useState(false);
  const [navVisible, setNavVisible] = useState(false);
  const [error, setError] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const saveQueueRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAnswersRef = useRef<Record<string, unknown>>({});
  const saveInFlightRef = useRef<Promise<void> | null>(null);

  const loadSession = useCallback(async () => {
    setRevealedIds({});
    if (user?.previewMode || sessionId === 'demo-session') {
      // Demo questions
      setQuestions([
        { id: 'q1', type: 'single_choice', text: 'Phím tắt Save trong Word là gì?', options: ['Ctrl+S', 'Ctrl+P', 'Ctrl+Z', 'Ctrl+X'], correctAnswer: 0 },
        { id: 'q2', type: 'single_choice', text: 'Để in đậm văn bản, dùng tổ hợp phím nào?', options: ['Ctrl+B', 'Ctrl+I', 'Ctrl+U', 'Ctrl+D'], correctAnswer: 0 },
        { id: 'q3', type: 'multiple_choice', text: 'Các định dạng file Word bao gồm?', options: ['.docx', '.xlsx', '.doc', '.pdf'], correctIndices: [0, 2] },
        { id: 'q4', type: 'single_choice', text: 'Tab nào chứa công cụ định dạng chữ?', options: ['Home', 'Insert', 'View', 'Review'], correctAnswer: 0 },
        { id: 'q5', type: 'single_choice', text: 'Để tạo bảng trong Word, vào tab nào?', options: ['Insert', 'Home', 'Layout', 'Design'], correctAnswer: 0 },
      ]);
      setAnswers({});
      setFeedbackMode('immediate');
      setPromptFile(null);
      setEssayAnswerFile(null);
      setRemainingSeconds(30 * 60);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const session = await certPrepApi.getSession(sessionId);
      setQuestions(session.questions || []);
      setAnswers(session.answers || {});
      setFeedbackMode(session.feedbackMode === 'after_submit' ? 'after_submit' : 'immediate');
      setEssayAnswerFile(session.essayAnswerFile || null);
      setRemainingSeconds(session.remainingSeconds || 0);
      const tid = session.testId || session.configSnapshot?.testId;
      if (tid) {
        certPrepApi.getPrompt(tid).then(setPromptFile).catch(() => setPromptFile(null));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải phiên làm bài.');
    } finally {
      setLoading(false);
    }
  }, [sessionId, user]);

  useEffect(() => { void loadSession(); }, [loadSession]);

  const flushPendingAnswers = useCallback(async () => {
    if (saveQueueRef.current) {
      clearTimeout(saveQueueRef.current);
      saveQueueRef.current = null;
    }
    if (saveInFlightRef.current) await saveInFlightRef.current;
    const pending = pendingAnswersRef.current;
    if (Object.keys(pending).length === 0 || user?.previewMode || sessionId === 'demo-session') return;

    pendingAnswersRef.current = {};
    setSaveStatus('saving');
    setSaveError('');
    const request = certPrepApi.saveAnswers(sessionId, pending).then((savedSession) => {
      if (Array.isArray(savedSession?.questions) && savedSession.questions.length > 0) {
        setQuestions(savedSession.questions);
      }
    });
    saveInFlightRef.current = request;
    try {
      await request;
      setSaveStatus(Object.keys(pendingAnswersRef.current).length ? 'saving' : 'saved');
    } catch (e) {
      pendingAnswersRef.current = { ...pending, ...pendingAnswersRef.current };
      setSaveStatus('error');
      setSaveError(e instanceof Error ? e.message : 'Không thể lưu câu trả lời.');
      throw e;
    } finally {
      if (saveInFlightRef.current === request) saveInFlightRef.current = null;
    }
  }, [sessionId, user]);

  // Countdown timer
  useEffect(() => {
    if (loading || remainingSeconds <= 0) return;
    timerRef.current = setInterval(() => {
      setRemainingSeconds((s) => {
        if (s <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          void handleSubmit(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [loading]);

  const selectAnswer = useCallback((qId: string, value: unknown) => {
    // Chỉ báo đã chọn; âm giống nhau cho mọi đáp án để không lộ đúng/sai.
    playSound('pick');
    setAnswers((prev) => ({ ...prev, [qId]: value }));
    pendingAnswersRef.current[qId] = value;
    setSaveStatus('saving');
    setSaveError('');
    if (saveQueueRef.current) clearTimeout(saveQueueRef.current);
    saveQueueRef.current = setTimeout(async () => {
      if (!user?.previewMode && sessionId !== 'demo-session') {
        try {
          await flushPendingAnswers();
        } catch (e) {
          console.error('Không thể tự động lưu câu trả lời ôn thi.', e);
        }
      }
    }, 600);
  }, [flushPendingAnswers, playSound, sessionId, user]);

  const handleSubmit = useCallback(async (auto = false) => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitDialogVisible(false);
    try {
      if (!user?.previewMode && sessionId !== 'demo-session') {
        await flushPendingAnswers();
        await certPrepApi.submitSession(sessionId);
      }
      if (!auto) playSound('drop');
      navigation.replace('CertPrepResult', { sessionId, testTitle });
    } catch (e) {
      Alert.alert('Lỗi', e instanceof Error ? e.message : 'Không thể nộp bài.');
      setSubmitting(false);
    }
  }, [submitting, sessionId, testTitle, navigation, user, flushPendingAnswers, playSound]);

  const q = questions[currentIndex];
  const answeredCount = questions.filter((item) => isCertPrepQuestionAnswered(item, answers[item.id])).length;
  const currentAnswered = isCertPrepQuestionAnswered(q, q ? answers[q.id] : undefined);
  const currentRevealed = Boolean(q && feedbackMode === 'immediate' && revealedIds[q.id]);

  const handleRevealCurrent = useCallback(async () => {
    if (!q || !currentAnswered) return;
    try {
      await flushPendingAnswers();
    } catch {
      // Vẫn mở xem nếu đang có dữ liệu local
    }
    setRevealedIds((prev) => ({ ...prev, [q.id]: true }));
  }, [q, currentAnswered, flushPendingAnswers]);

  const handleUploadAnswerFile = useCallback(async () => {
    if (uploadingEssay || user?.previewMode || sessionId === 'demo-session') return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      setUploadingEssay(true);
      const updated = await certPrepApi.uploadAnswerFile(sessionId, {
        uri: asset.uri,
        name: asset.name || 'bai-lam',
        mimeType: asset.mimeType,
        webFile: (asset as { file?: File }).file,
      });
      setEssayAnswerFile(updated.essayAnswerFile || {
        url: '',
        originalName: asset.name || 'Đã nộp file bài làm',
      });
      Alert.alert('Đã nộp bài thực hành', `File "${asset.name || 'bài làm'}" đã được tải lên thành công.`);
    } catch (e) {
      Alert.alert('Không thể nộp file', e instanceof Error ? e.message : 'Vui lòng thử lại.');
    } finally {
      setUploadingEssay(false);
    }
  }, [sessionId, uploadingEssay, user?.previewMode]);

  if (loading) {
    return (
      <View style={styles.examShell}>
        <View style={styles.examLoading}>
          <Text style={styles.examLoadingText}>Đang tải phòng thi ôn MOS/IC3...</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.examShell}>
        <View style={styles.examLoading}>
          <Text style={styles.examErrorText}>{error}</Text>
          <Pressable style={styles.examBackBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.examBackBtnText}>Quay lại</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.examShell}>
      {/* Header */}
      <View style={styles.examHeader}>
        <Pressable onPress={() => setExitDialogVisible(true)} style={styles.examHeaderBtn} accessibilityRole="button" accessibilityLabel="Thoát bài thi">
          <X size={20} color="#CBD5E1" />
        </Pressable>
        <View style={styles.examHeaderCenter}>
          <Text style={styles.examTitle} numberOfLines={1}>{testTitle}</Text>
          <Text style={styles.examProgress}>{currentIndex + 1}/{questions.length} câu • {answeredCount} đã trả lời</Text>
          {saveStatus !== 'idle' ? (
            <Text style={[styles.examSaveStatus, saveStatus === 'error' && styles.examSaveStatusError]}>
              {saveStatus === 'saving' ? 'Đang lưu câu trả lời...' : saveStatus === 'saved' ? 'Đã lưu câu trả lời' : `Lỗi lưu: ${saveError}`}
            </Text>
          ) : null}
        </View>
        <View style={styles.examTimer}>
          <Clock size={14} color={remainingSeconds < 120 ? '#4ADE80' : '#94A3B8'} />
          <Text style={[styles.examTimerText, remainingSeconds < 120 && { color: '#4ADE80' }]}>
            {formatSeconds(remainingSeconds)}
          </Text>
        </View>
      </View>

      {/* Question & Essay Practice Bar */}
      <ScrollView style={styles.examBody} contentContainerStyle={styles.examBodyContent}>
        {(promptFile || essayAnswerFile) ? (
          <View style={styles.essayBanner}>
            <View style={styles.essayBannerHeader}>
              <FileText size={16} color="#4ADE80" />
              <Text style={styles.essayBannerTitle}>Phần thực hành nộp file</Text>
            </View>
            {promptFile?.url ? (
              <Text style={styles.essayBannerMeta} numberOfLines={1}>
                {`Đề: ${promptFile.originalName || 'Tài liệu thực hành'}`}
              </Text>
            ) : null}
            {essayAnswerFile ? (
              <Text style={styles.essayUploadedMeta} numberOfLines={1}>
                {`Đã nộp: ${essayAnswerFile.originalName || 'File bài làm'}`}
              </Text>
            ) : null}
            <View style={styles.essayBannerActions}>
              {promptFile?.url ? (
                <Pressable
                  style={styles.essayActionBtn}
                  onPress={() => { void Linking.openURL(resolveMobileProtectedUrl(promptFile.url)); }}
                  accessibilityRole="button"
                >
                  <Download size={14} color="#E2E8F0" />
                  <Text style={styles.essayActionBtnText}>Tải đề</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={[styles.essayActionBtn, styles.essayUploadBtn]}
                disabled={uploadingEssay}
                onPress={() => { void handleUploadAnswerFile(); }}
                accessibilityRole="button"
              >
                <Upload size={14} color={fixedColor('#14532D')} />
                <Text style={styles.essayUploadBtnText}>
                  {uploadingEssay ? 'Đang tải lên...' : essayAnswerFile ? 'Đổi file bài làm' : 'Nộp file bài làm'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {q ? (
          <QuestionCard
            question={q}
            index={currentIndex}
            total={questions.length}
            value={answers[q.id]}
            locked={currentRevealed}
            showFeedback={currentRevealed}
            onSelect={(v) => selectAnswer(q.id, v)}
          />
        ) : <Text style={styles.examNoQuestion}>Không có câu hỏi.</Text>}
      </ScrollView>

      {/* Footer */}
      <View style={styles.examFooter}>
        <Pressable
          style={[styles.examNavBtn, currentIndex === 0 && styles.examNavBtnDisabled]}
          onPress={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          disabled={currentIndex === 0}
          accessibilityRole="button"
        >
          <ChevronLeft size={20} color={currentIndex === 0 ? '#475569' : '#E2E8F0'} />
          <Text style={[styles.examNavBtnText, currentIndex === 0 && { color: '#475569' }]}>Câu trước</Text>
        </Pressable>

        <Pressable style={styles.examNavGrid} onPress={() => setNavVisible(true)} accessibilityRole="button">
          <LayoutGrid size={18} color="#94A3B8" />
        </Pressable>

        {feedbackMode === 'immediate' && q && currentAnswered && !currentRevealed ? (
          <Pressable style={styles.examRevealBtn} onPress={() => { void handleRevealCurrent(); }} accessibilityRole="button">
            <Eye size={16} color={fixedColor('#14532D')} />
            <Text style={styles.examRevealBtnText}>Hiển thị đáp án</Text>
          </Pressable>
        ) : currentIndex < questions.length - 1 ? (
          <Pressable style={styles.examNavBtn} onPress={() => setCurrentIndex((i) => i + 1)} accessibilityRole="button">
            <Text style={styles.examNavBtnText}>Câu tiếp</Text>
            <ChevronRight size={20} color="#E2E8F0" />
          </Pressable>
        ) : (
          <Pressable style={styles.examSubmitBtn} onPress={() => setSubmitDialogVisible(true)} accessibilityRole="button">
            <Flag size={16} color="#FFFFFF" />
            <Text style={styles.examSubmitBtnText}>Nộp bài</Text>
          </Pressable>
        )}
      </View>

      {/* Question Navigator */}
      <Modal visible={navVisible} transparent animationType="slide" onRequestClose={() => setNavVisible(false)}>
        <Pressable style={styles.navOverlay} onPress={() => setNavVisible(false)}>
          <View style={styles.navSheet}>
            <Text style={styles.navSheetTitle}>Câu hỏi</Text>
            <View style={styles.navGrid}>
              {questions.map((qItem, idx) => {
                const isDone = isCertPrepQuestionAnswered(qItem, answers[qItem.id]);
                return (
                  <Pressable
                    key={qItem.id}
                    style={[
                      styles.navItem,
                      isDone && styles.navItemAnswered,
                      idx === currentIndex && styles.navItemCurrent,
                    ]}
                    onPress={() => { setCurrentIndex(idx); setNavVisible(false); }}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.navItemText, isDone && styles.navItemTextAnswered]}>{idx + 1}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.navLegend}>
              <View style={[styles.navLegendDot, styles.navItemAnswered]} /><Text style={styles.navLegendLabel}>Đã trả lời</Text>
              <View style={[styles.navLegendDot, styles.navItemCurrent]} /><Text style={styles.navLegendLabel}>Đang xem</Text>
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Submit Dialog */}
      <Modal visible={submitDialogVisible} transparent animationType="fade" onRequestClose={() => setSubmitDialogVisible(false)}>
        <View style={styles.dialogOverlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>Nộp bài?</Text>
            <Text style={styles.dialogBody}>
              Bạn đã trả lời <Text style={{ color: theme.brand, fontWeight: '800' }}>{answeredCount}/{questions.length}</Text> câu.
              {answeredCount < questions.length ? '\n\nCâu chưa trả lời sẽ bị tính sai.' : ''}
            </Text>
            <View style={styles.dialogActions}>
              <Pressable style={styles.dialogCancel} onPress={() => setSubmitDialogVisible(false)}>
                <Text style={styles.dialogCancelText}>Làm tiếp</Text>
              </Pressable>
              <Pressable style={styles.dialogConfirm} onPress={() => handleSubmit(false)}>
                {submitting ? <Text style={styles.dialogConfirmText}>Đang nộp...</Text> : <Text style={styles.dialogConfirmText}>Nộp bài</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Exit Dialog */}
      <Modal visible={exitDialogVisible} transparent animationType="fade" onRequestClose={() => setExitDialogVisible(false)}>
        <View style={styles.dialogOverlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>Thoát bài thi?</Text>
            <Text style={styles.dialogBody}>Bài thi sẽ được lưu lại. Bạn có thể tiếp tục sau.</Text>
            <View style={styles.dialogActions}>
              <Pressable style={styles.dialogCancel} onPress={() => setExitDialogVisible(false)}>
                <Text style={styles.dialogCancelText}>Tiếp tục làm</Text>
              </Pressable>
              <Pressable style={styles.dialogConfirm} onPress={async () => {
                try {
                  if (!user?.previewMode && sessionId !== 'demo-session') {
                    await flushPendingAnswers();
                    await certPrepApi.pauseSession(sessionId);
                  }
                  setExitDialogVisible(false);
                  navigation.goBack();
                } catch (e) {
                  Alert.alert('Lỗi', e instanceof Error ? e.message : 'Không thể lưu tiến độ bài thi.');
                }
              }}>
                <Text style={styles.dialogConfirmText}>Thoát</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ── Question Card ─────────────────────────────────────────────────────────────

function QuestionCard({
  question, index, total, value, locked = false, showFeedback = false, onSelect,
}: {
  question: CertPrepQuestion;
  index: number;
  total: number;
  value: unknown;
  locked?: boolean;
  showFeedback?: boolean;
  onSelect: (v: unknown) => void;
}) {
  const [matchingPickerItemId, setMatchingPickerItemId] = useState<string | null>(null);

  const matchingPairsValue = Array.isArray(value)
    ? (value as Array<{ itemId?: string; targetId?: string }>)
    : [];
  const matchingItems = question.matchingItems || [];
  const matchingTargets = question.matchingTargets || [];
  const correctPairByItem = new Map(
    (question.matchingPairs || []).map((p) => [String(p.itemId), String(p.targetId)]),
  );

  const statementAnswers = Array.isArray(value)
    ? (value as Array<{ id?: string; value?: boolean }>)
    : [];
  const statementValById = new Map(statementAnswers.map((r) => [String(r?.id || ''), r?.value]));

  return (
    <View style={styles.questionCard}>
      <Text style={styles.questionNum}>Câu {index + 1}/{total}</Text>
      <Text style={styles.questionText}>{question.text}</Text>
      {question.imageUrl ? (
        <Image
          source={getMobileImageSource(question.imageUrl)}
          style={styles.questionImage as ImageStyle}
          resizeMode="contain"
        />
      ) : null}

      {question.type === 'single_choice' && question.options ? (
        <View style={styles.optionList}>
          {question.options.map((opt, i) => {
            const selected = value === i;
            const isCorrectOpt = showFeedback && question.correctAnswer === i;
            const isWrongChosen = showFeedback && selected && question.correctAnswer !== undefined && question.correctAnswer !== i;
            return (
              <Pressable
                key={i}
                disabled={locked}
                style={[
                  styles.optionItem,
                  selected && styles.optionItemSelected,
                  isCorrectOpt && styles.optionItemCorrect,
                  isWrongChosen && styles.optionItemWrong,
                ]}
                onPress={() => onSelect(i)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <View style={[styles.optionRadio, selected && styles.optionRadioSelected]}>
                  {selected ? <View style={styles.optionRadioDot} /> : null}
                </View>
                <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{opt}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {question.type === 'multiple_choice' && question.options ? (
        <View style={styles.optionList}>
          {question.options.map((opt, i) => {
            const selected = Array.isArray(value) && (value as number[]).includes(i);
            const expectedSet = new Set(question.correctIndices || []);
            const isCorrectOpt = showFeedback && expectedSet.has(i);
            const isWrongChosen = showFeedback && selected && expectedSet.size > 0 && !expectedSet.has(i);
            return (
              <Pressable
                key={i}
                disabled={locked}
                style={[
                  styles.optionItem,
                  selected && styles.optionItemSelected,
                  isCorrectOpt && styles.optionItemCorrect,
                  isWrongChosen && styles.optionItemWrong,
                ]}
                onPress={() => {
                  const cur = Array.isArray(value) ? (value as number[]) : [];
                  onSelect(selected ? cur.filter((x) => x !== i) : [...cur, i]);
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
              >
                <View style={[styles.optionCheckbox, selected && styles.optionCheckboxSelected]}>
                  {selected ? <CheckCircle size={14} color="#FFFFFF" /> : null}
                </View>
                <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{opt}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {question.type === 'matching' ? (
        <View style={styles.optionList}>
          {matchingItems.map((item, i) => {
            const hit = matchingPairsValue.find((p) => String(p.itemId) === String(item.id));
            const chosenTargetId = hit?.targetId ? String(hit.targetId) : '';
            const chosenTarget = matchingTargets.find((t) => String(t.id) === chosenTargetId);
            const correctTargetId = correctPairByItem.get(String(item.id));
            const correctTarget = matchingTargets.find((t) => String(t.id) === correctTargetId);
            const isOk = showFeedback && Boolean(chosenTargetId) && chosenTargetId === correctTargetId;
            const isBad = showFeedback && Boolean(chosenTargetId) && Boolean(correctTargetId) && chosenTargetId !== correctTargetId;

            return (
              <View
                key={item.id}
                style={[
                  styles.matchingCard,
                  isOk && styles.optionItemCorrect,
                  isBad && styles.optionItemWrong,
                ]}
              >
                <Text style={styles.matchingItemText}>
                  {`${String.fromCharCode(65 + i)}. ${item.text || ''}`}
                </Text>
                {item.imageUrl ? (
                  <Image
                    source={getMobileImageSource(item.imageUrl)}
                    style={styles.matchingItemImage as ImageStyle}
                    resizeMode="contain"
                  />
                ) : null}
                <Pressable
                  disabled={locked}
                  onPress={() => setMatchingPickerItemId(String(item.id))}
                  style={styles.matchingSelectBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.matchingSelectText} numberOfLines={2}>
                    {chosenTarget ? chosenTarget.text : 'Chọn đáp án ghép'}
                  </Text>
                  <ChevronDown size={16} color="#94A3B8" />
                </Pressable>
                {showFeedback && correctTarget ? (
                  <Text style={styles.feedbackAnswerHint}>{`Đáp án đúng: ${correctTarget.text || correctTargetId}`}</Text>
                ) : null}
              </View>
            );
          })}

          <Modal
            visible={Boolean(matchingPickerItemId)}
            transparent
            animationType="fade"
            onRequestClose={() => setMatchingPickerItemId(null)}
          >
            <Pressable style={styles.navOverlay} onPress={() => setMatchingPickerItemId(null)}>
              <View style={styles.navSheet}>
                <Text style={styles.navSheetTitle}>Chọn đáp án ghép tương ứng</Text>
                <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
                  {matchingTargets.map((target, ti) => (
                    <Pressable
                      key={target.id}
                      style={styles.matchingTargetOption}
                      onPress={() => {
                        if (!matchingPickerItemId) return;
                        const rest = matchingPairsValue.filter((p) => String(p.itemId) !== matchingPickerItemId);
                        onSelect([...rest, { itemId: matchingPickerItemId, targetId: String(target.id) }]);
                        setMatchingPickerItemId(null);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.optionText}>{`${ti + 1}. ${target.text || ''}`}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </Modal>
        </View>
      ) : null}

      {question.type === 'true_false_grid' ? (
        <View style={styles.optionList}>
          {(question.statements || []).map((stmt, idx) => {
            const chosen = statementValById.has(String(stmt.id)) ? statementValById.get(String(stmt.id)) : null;
            const correct = typeof stmt.correct === 'boolean' ? stmt.correct : null;
            const isOk = showFeedback && typeof chosen === 'boolean' && chosen === correct;
            const isBad = showFeedback && typeof chosen === 'boolean' && correct !== null && chosen !== correct;

            const setStmtVal = (nextBool: boolean) => {
              const rest = statementAnswers.filter((r) => String(r?.id) !== String(stmt.id));
              onSelect([...rest, { id: String(stmt.id), value: nextBool }]);
            };

            return (
              <View
                key={stmt.id}
                style={[
                  styles.tfRow,
                  isOk && styles.optionItemCorrect,
                  isBad && styles.optionItemWrong,
                ]}
              >
                <View style={styles.tfTextCol}>
                  <Text style={styles.optionText}>{`${idx + 1}. ${stmt.text || ''}`}</Text>
                  {showFeedback && correct !== null ? (
                    <Text style={styles.feedbackAnswerHint}>{`Đáp án: ${correct ? 'Yes' : 'No'}`}</Text>
                  ) : null}
                </View>
                <View style={styles.tfButtonsCol}>
                  <Pressable
                    disabled={locked}
                    onPress={() => setStmtVal(true)}
                    style={[styles.tfPill, chosen === true && styles.tfPillYesActive]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.tfPillText, chosen === true && styles.tfPillTextActive]}>Yes</Text>
                  </Pressable>
                  <Pressable
                    disabled={locked}
                    onPress={() => setStmtVal(false)}
                    style={[styles.tfPill, chosen === false && styles.tfPillNoActive]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.tfPillText, chosen === false && styles.tfPillTextActive]}>No</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {showFeedback && question.explanation ? (
        <View style={styles.explanationBox}>
          <Text style={styles.explanationTitle}>Giải thích</Text>
          <Text style={styles.explanationText}>{question.explanation}</Text>
        </View>
      ) : null}
    </View>
  );
}

// ── CertPrep Result ───────────────────────────────────────────────────────────

type ResultRouteProps = NativeStackScreenProps<AppStackParamList, 'CertPrepResult'>['route'];

export function CertPrepResultScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<ResultRouteProps>();
  const { sessionId, testTitle } = route.params;
  const { user } = useAuth();
  const [result, setResult] = useState<{ score: number; total: number; correctCount: number; passed?: boolean } | null>(null);
  const [attempts, setAttempts] = useState<CertPrepAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    async function load() {
      if (user?.previewMode || sessionId === 'demo-session') {
        setResult({ score: 80, total: 5, correctCount: 4 });
        setLoading(false);
        return;
      }
      try {
        const r = await certPrepApi.getResult(sessionId);
        setResult(r);
        if (r.testId) {
          certPrepApi.getAttempts(r.testId).then(setAttempts).catch(() => setAttempts([]));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Không thể tải kết quả.');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [sessionId, user]);

  if (loading) {
    return (
      <AppScreen>
        <AppHeader title="Kết quả" onBack={() => navigation.navigate('CertPrepCatalog')} />
        <LoadingSkeleton rows={3} />
      </AppScreen>
    );
  }

  if (error || !result) {
    return (
      <AppScreen>
        <AppHeader title="Kết quả" onBack={() => navigation.navigate('CertPrepCatalog')} />
        <ErrorState message={error} onRetry={() => navigation.replace('CertPrepResult', { sessionId, testTitle })} />
      </AppScreen>
    );
  }

  const passed = result.passed ?? result.score >= 70;

  return (
    <AppScreen>
      <AppHeader title="Kết quả bài thi" onBack={() => navigation.navigate('CertPrepCatalog')} />
      <View style={styles.resultContainer}>
        <View style={[styles.resultCircle, passed ? styles.resultCirclePassed : styles.resultCircleFailed]}>
          {passed ? <Award size={36} color="#FFFFFF" /> : <RefreshCw size={36} color="#FFFFFF" />}
        </View>
        <Text style={[styles.resultStatus, passed ? { color: colors.greenText } : { color: colors.red }]}>
          {passed ? 'Đạt yêu cầu' : 'Chưa đạt'}
        </Text>
        <Text style={styles.resultTitle}>{testTitle}</Text>
        <View style={styles.resultStats}>
          <View style={styles.resultStat}>
            <Text style={styles.resultStatValue}>{result.score}%</Text>
            <Text style={styles.resultStatLabel}>Điểm số</Text>
          </View>
          <View style={styles.resultStat}>
            <Text style={styles.resultStatValue}>{result.correctCount}</Text>
            <Text style={styles.resultStatLabel}>Câu đúng</Text>
          </View>
          <View style={styles.resultStat}>
            <Text style={styles.resultStatValue}>{result.total - result.correctCount}</Text>
            <Text style={styles.resultStatLabel}>Câu sai</Text>
          </View>
        </View>
        {attempts.length ? (
          <View style={styles.attemptList}>
            <Text style={styles.attemptHeading}>Lịch sử làm bài</Text>
            {attempts.map((row) => (
              <Pressable
                key={row.sessionId}
                onPress={() => { if (row.sessionId !== sessionId) navigation.replace('CertPrepResult', { sessionId: row.sessionId, testTitle }); }}
                style={[styles.attemptRow, row.sessionId === sessionId && styles.attemptRowActive]}
                accessibilityRole="button"
                accessibilityLabel={`Xem lần ${row.attempt}`}
              >
                <Text style={styles.attemptCell}>{`Lần ${row.attempt}`}</Text>
                <Text style={[styles.attemptCell, styles.attemptDate]}>{row.submittedAt ? new Date(row.submittedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '--'}</Text>
                <Text style={styles.attemptCell}>{`${row.score}%`}</Text>
                <Text style={[styles.attemptCell, { color: row.passed ? colors.green : colors.red }]}>{row.passed ? 'Đạt' : 'Chưa đạt'}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={{ gap: 8, width: '100%' }}>
          <PrimaryButton title="Về danh sách đề thi" onPress={() => navigation.navigate('CertPrepCatalog')} />
          <ShareTriggerButton
            onPress={() => setShareOpen(true)}
            label="Chia sẻ kết quả"
          />
        </View>
      </View>
      <ShareAchievementModal
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        data={buildExamShareData({
          title: testTitle || 'Đề luyện thi MOS/IC3',
          kindLabel: 'LUYỆN THI MOS / IC3',
          score: result.score ?? 0,
          scoreMax: 100,
          correctCount: result.correctCount ?? 0,
          totalQuestions: result.total ?? 0,
          passed,
        }) as ShareAchievementData}
      />
    </AppScreen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = createThemedStyles((colors) => StyleSheet.create({
  // Course catalog
  courseGrid: { gap: spacing.md, padding: spacing.lg },
  courseCard: { backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  courseCardHeader: { backgroundColor: colors.brand, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', height: 80 },
  courseCardBody: { padding: spacing.lg, gap: spacing.xs },
  courseCardName: { color: colors.ink, fontSize: typography.small, fontWeight: '800' },
  courseCardDesc: { color: colors.muted, fontSize: typography.caption },
  courseCardLevels: { color: colors.brand, fontSize: typography.caption, fontWeight: '700', marginTop: spacing.xs },
  expiredTag: { position: 'absolute', top: spacing.sm, right: spacing.sm, backgroundColor: colors.redSoft, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  expiredTagText: { color: colors.red, fontSize: typography.micro, fontWeight: '700' },
  expiredBanner: { backgroundColor: colors.goldSoft, margin: spacing.lg, padding: spacing.md, borderRadius: radius.sm },
  expiredText: { color: '#805900', fontSize: typography.caption, fontWeight: '700' },
  pressed: { opacity: 0.75 },

  // Level list
  levelList: { gap: spacing.sm, padding: spacing.lg },
  levelCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line },
  levelIcon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  levelInfo: { flex: 1 },
  levelTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '700' },
  levelSub: { color: colors.muted, fontSize: typography.caption, marginTop: 2 },

  // Test list
  testList: { gap: spacing.md, padding: spacing.lg },
  testCard: { gap: spacing.sm },
  testCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  testCardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  testCardTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '700', flex: 1 },
  testCardMeta: {},
  testCardMetaText: { color: colors.muted, fontSize: typography.caption },
  testCardActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  scoreBadge: { backgroundColor: colors.greenSoft, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  scoreText: { color: colors.greenText, fontSize: typography.caption, fontWeight: '800' },
  feedbackToggleCard: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  feedbackToggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  feedbackToggleCopy: { flex: 1, gap: 2 },
  feedbackToggleTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '700' },
  feedbackToggleDesc: { color: colors.muted, fontSize: typography.caption },

  // Exam shell
  examShell: { flex: 1, backgroundColor: '#0B1018' },
  examLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  examLoadingText: { color: '#94A3B8', fontSize: typography.body, fontWeight: '700' },
  examErrorText: { color: '#F87171', fontSize: typography.body, textAlign: 'center', marginBottom: spacing.lg },
  examBackBtn: { backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.sm },
  examBackBtnText: { color: '#E2E8F0', fontSize: typography.small, fontWeight: '700' },
  examHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)', gap: spacing.sm },
  examHeaderBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  examHeaderCenter: { flex: 1, alignItems: 'center' },
  examTitle: { color: '#E2E8F0', fontSize: typography.small, fontWeight: '800' },
  examProgress: { color: '#64748B', fontSize: typography.micro, marginTop: 2 },
  examSaveStatus: { color: '#94A3B8', fontSize: typography.micro, marginTop: 2 },
  examSaveStatusError: { color: '#F87171' },
  examTimer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  examTimerText: { color: '#94A3B8', fontSize: typography.caption, fontWeight: '700', fontVariant: ['tabular-nums'] },
  examBody: { flex: 1 },
  examBodyContent: { padding: spacing.lg },
  examNoQuestion: { color: '#64748B', textAlign: 'center', padding: spacing.xl },
  examFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  examNavBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  examNavBtnDisabled: { opacity: 0.4 },
  examNavBtnText: { color: '#E2E8F0', fontSize: typography.small, fontWeight: '700' },
  examNavGrid: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: radius.sm },
  examSubmitBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.brand, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.sm },
  examSubmitBtnText: { color: '#FFFFFF', fontSize: typography.small, fontWeight: '800' },
  examRevealBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: '#4ADE80', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.sm },
  examRevealBtnText: { color: fixedColor('#14532D'), fontSize: typography.small, fontWeight: '800' },
  essayBanner: { marginBottom: spacing.md, borderRadius: radius.md, padding: spacing.md, backgroundColor: 'rgba(34, 197, 94, 0.1)', borderWidth: 1, borderColor: 'rgba(74, 222, 128, 0.35)', gap: spacing.xs },
  essayBannerHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  essayBannerTitle: { color: '#F0FDF4', fontSize: typography.small, fontWeight: '800' },
  essayBannerMeta: { color: '#CBD5E1', fontSize: typography.caption },
  essayUploadedMeta: { color: '#86EFAC', fontSize: typography.caption, fontWeight: '700' },
  essayBannerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  essayActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  essayActionBtnText: { color: '#E2E8F0', fontSize: typography.caption, fontWeight: '700' },
  essayUploadBtn: { backgroundColor: '#4ADE80', borderColor: '#4ADE80' },
  essayUploadBtnText: { color: fixedColor('#14532D'), fontSize: typography.caption, fontWeight: '800' },

  // Question card
  questionCard: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: radius.md, padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  questionNum: { color: '#64748B', fontSize: typography.caption, fontWeight: '700' },
  questionText: { color: '#E2E8F0', fontSize: typography.body, lineHeight: 24 },
  questionImage: { width: '100%', height: 180, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.04)' },
  optionList: { gap: spacing.sm, marginTop: spacing.xs },
  optionItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.03)' },
  optionItemSelected: { borderColor: '#38BDF8', backgroundColor: 'rgba(14, 165, 233, 0.2)' },
  optionItemCorrect: { borderColor: '#4ADE80', backgroundColor: 'rgba(34, 197, 94, 0.16)' },
  optionItemWrong: { borderColor: '#F87171', backgroundColor: 'rgba(239, 68, 68, 0.16)' },
  matchingCard: { borderRadius: radius.sm, padding: spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.03)', gap: spacing.xs },
  matchingItemText: { color: '#E2E8F0', fontSize: typography.small, fontWeight: '700' },
  matchingItemImage: { width: '100%', height: 110, borderRadius: radius.sm },
  matchingSelectBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: 'rgba(15, 23, 42, 0.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  matchingSelectText: { flex: 1, color: '#CBD5E1', fontSize: typography.small, fontWeight: '600' },
  matchingTargetOption: { padding: spacing.md, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  tfRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, padding: spacing.md, borderRadius: radius.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.03)' },
  tfTextCol: { flex: 1, gap: 4 },
  tfButtonsCol: { flexDirection: 'row', gap: 6 },
  tfPill: { minWidth: 46, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center' },
  tfPillYesActive: { backgroundColor: '#0EA5E9', borderColor: '#38BDF8' },
  tfPillNoActive: { backgroundColor: '#0EA5E9', borderColor: '#38BDF8' },
  tfPillText: { color: '#CBD5E1', fontSize: typography.caption, fontWeight: '800' },
  tfPillTextActive: { color: fixedColor('#062019') },
  feedbackAnswerHint: { color: '#86EFAC', fontSize: typography.caption, fontWeight: '700', marginTop: 2 },
  explanationBox: { marginTop: spacing.xs, padding: spacing.md, borderRadius: radius.sm, backgroundColor: 'rgba(34, 197, 94, 0.1)', borderWidth: 1, borderColor: 'rgba(74, 222, 128, 0.25)', gap: 4 },
  explanationTitle: { color: '#86EFAC', fontSize: typography.caption, fontWeight: '800' },
  explanationText: { color: '#E2E8F0', fontSize: typography.small, lineHeight: 20 },
  optionRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#475569', alignItems: 'center', justifyContent: 'center' },
  optionRadioSelected: { borderColor: '#38BDF8' },
  optionRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#38BDF8' },
  optionCheckbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, borderColor: '#475569', alignItems: 'center', justifyContent: 'center' },
  optionCheckboxSelected: { borderColor: '#0EA5E9', backgroundColor: '#0EA5E9' },
  optionText: { color: '#CBD5E1', fontSize: typography.small, flex: 1 },
  optionTextSelected: { color: '#FFFFFF', fontWeight: '700' },

  // Navigator
  navOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  navSheet: { backgroundColor: '#1E293B', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl },
  navSheetTitle: { color: '#E2E8F0', fontSize: typography.small, fontWeight: '800', marginBottom: spacing.lg },
  navGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  navItem: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  navItemAnswered: { backgroundColor: colors.greenSoft, borderColor: colors.green },
  navItemCurrent: { backgroundColor: colors.brand, borderColor: colors.brandDark },
  navItemText: { color: '#94A3B8', fontSize: typography.caption, fontWeight: '700' },
  navItemTextAnswered: { color: colors.green },
  navLegend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg },
  navLegendDot: { width: 14, height: 14, borderRadius: 3 },
  navLegendLabel: { color: '#94A3B8', fontSize: typography.caption, marginRight: spacing.md },

  // Dialogs
  dialogOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  dialog: { backgroundColor: '#1E293B', borderRadius: radius.lg, padding: spacing.xl, width: '100%', maxWidth: 340, gap: spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  dialogTitle: { color: '#FFFFFF', fontSize: typography.heading, fontWeight: '800' },
  dialogBody: { color: '#94A3B8', fontSize: typography.small, lineHeight: 20 },
  dialogActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dialogCancel: { flex: 1, padding: spacing.md, borderRadius: radius.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', alignItems: 'center' },
  dialogCancelText: { color: '#94A3B8', fontSize: typography.small, fontWeight: '700' },
  dialogConfirm: { flex: 1, padding: spacing.md, borderRadius: radius.sm, backgroundColor: colors.brand, alignItems: 'center' },
  dialogConfirmText: { color: '#FFFFFF', fontSize: typography.small, fontWeight: '800' },

  // Result
  resultContainer: { alignItems: 'center', padding: spacing.xl, gap: spacing.lg },
  attemptList: { alignSelf: 'stretch', gap: spacing.xs, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: spacing.md },
  attemptHeading: { color: colors.ink, fontSize: typography.caption, fontWeight: '900', marginBottom: spacing.xs },
  attemptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radius.sm },
  attemptRowActive: { backgroundColor: colors.brandSoft },
  attemptCell: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  attemptDate: { flex: 1, color: colors.muted, fontWeight: '500' },
  resultCircle: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  resultCirclePassed: { backgroundColor: colors.green },
  resultCircleFailed: { backgroundColor: colors.red },
  resultStatus: { fontSize: typography.small, fontWeight: '800' },
  resultTitle: { color: colors.ink, fontSize: typography.heading, fontWeight: '800', textAlign: 'center' },
  resultStats: { flexDirection: 'row', gap: spacing.xxl, marginVertical: spacing.md },
  resultStat: { alignItems: 'center', gap: 4 },
  resultStatValue: { color: colors.ink, fontSize: typography.title, fontWeight: '900', fontVariant: ['tabular-nums'] },
  resultStatLabel: { color: colors.muted, fontSize: typography.caption },
}));
