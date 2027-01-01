import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatFriendlySubjectName } from '../../../shared/lms/formatFriendlySubjectName.mjs';
import {
  ActivityIndicator,
  Alert,
  DeviceEventEmitter,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Clock,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Gamepad2,
  Globe,
  Hourglass,
  Image as ImageIcon,
  Keyboard,
  Lightbulb,
  Link2,
  Lock,
  Mail,
  Monitor,
  NotebookPen,
  Pause,
  Play,
  PlayCircle,
  Presentation,
  RotateCcw,
  Sheet,
  ShieldCheck,
  Trash2,
  WifiOff,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import RenderHtml, { type MixedStyleDeclaration } from '@native-html/render';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MainTabsParamList } from '../navigation/types';
import {
  DAILY_PRACTICE_STATS_EVENT,
  DP_TOPIC_COLORS,
  dailyPracticeApi,
  emitDailyPracticeStats,
} from '../services/dailyPracticeApi';
import { Mascot } from '../components/dailyPractice/Mascot';
import { QuizCorrectBurstOverlay } from '../components/dailyPractice/QuizCorrectBurstOverlay';
import { CrystalPadlockSvg } from '../components/dailyPractice/VideoLessonWorkspace';
import { BrandPlayOrb } from '../components/BrandPlayOrb';
import { useGameSounds } from '../components/dailyPractice/useGameSounds';
import { PracticeFinishOverlay } from '../components/dailyPractice/PracticeFinishOverlay';
import { buildCenterLessonSummary, enteredExplanation, resumeDelayMs } from '../../../shared/dailyPractice/centerLessonFinish.mjs';
import type { DpSummary } from '../services/dailyPracticeApi';
import { embeddedVideoUrl, isDirectVideoUrl, playableVideoUrl } from '../utils/videoSource';
import { openExerciseAttachment } from '../utils/exerciseAttachment';
import { saveLastStudySession } from '../utils/resumeLearning';
import * as VideoPlayerMod from './VideoPlayerFrame';
import type { VideoPlayerApi, VideoPlayerFrameProps, VideoPlayerProgress } from './VideoPlayerFrame';
import { AppHeader, AppScreen, Card, EmptyState, ErrorState, LoadingSkeleton } from '../components/ui';
import { useAuth } from '../app/AuthContext';
import { useMockResource } from '../hooks/useMockResource';
import { getMobileApiBaseUrl, resolveMobileProtectedUrl, resolveMobilePublicUrl } from '../services/apiClient';
import {
  confirmCoursePracticeItem,
  getCourseSubjectUnits,
  getCourseVideoCatalog,
  markCourseUnitSection,
  openCourseVideoUnit,
  type LessonPracticeCourse,
  type LessonPracticeItem,
  type LessonPracticeSubject,
  type LessonPracticeUnit,
} from '../services/courseVideoApi';
import { learningService } from '../services/mockService';
import {
  cleanupTempDecryptedVideos,
  deleteOfflineVideo,
  downloadEncryptedOfflineVideo,
  formatOfflineBytes,
  getOfflineVideoRecord,
  listOfflineVideos,
  OFFLINE_VIDEOS_UPDATED_EVENT,
  prepareOfflinePlaybackUri,
  releaseOfflinePlaybackUri,
  type OfflineVideoRecord,
} from '../services/offlineVideos';
import { brandScale, colors, spacing, typography, createThemedStyles } from '../theme/tokens';

const VideoPlayerFrame = (VideoPlayerMod as unknown as {
  VideoPlayerFrame: React.ComponentType<VideoPlayerFrameProps>;
}).VideoPlayerFrame;

const QUESTION_TYPES = new Set(['hotspot', 'mcq', 'multi', 'match', 'drag', 'sort', 'written']);

const TOPIC_ICONS: Record<string, LucideIcon> = {
  book: BookOpen,
  monitor: Monitor,
  'file-text': FileText,
  sheet: Sheet,
  presentation: Presentation,
  globe: Globe,
  keyboard: Keyboard,
  shield: ShieldCheck,
  cpu: Cpu,
  mail: Mail,
  image: ImageIcon,
  code: Code2,
};

function topicIconFor(key?: string): LucideIcon {
  return (key && TOPIC_ICONS[key]) || BookOpen;
}

function topicColorFor(key?: string, subjectName?: string) {
  const name = String(subjectName || '').toLowerCase();
  if (/\bword\b|soạn thảo/.test(name)) {
    return { from: '#38BDF8', to: '#0284C7', soft: '#F0F9FF', text: '#0369A1' };
  }
  if (/\bexcel\b|bảng tính/.test(name)) {
    return { from: '#EF4444', to: brandScale[600], soft: '#FEF2F2', text: brandScale[700] };
  }
  if (/powerpoint|\bppt\b|trình chiếu/.test(name)) {
    return { from: '#FB923C', to: '#EA580C', soft: '#FFF7ED', text: '#C2410C' };
  }
  const dict = DP_TOPIC_COLORS as Record<string, { from: string; to: string; soft: string; text: string }>;
  return (key && dict[key]) || { from: '#64748B', to: '#334155', soft: '#F1F5F9', text: '#334155' };
}

function formatClock(secs: number) {
  const s = Math.max(0, Math.floor(Number(secs) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function unitMetaLabel(unit: LessonPracticeUnit) {
  const parts: string[] = [];
  const v = unit.videos?.filter((row) => String(row?.url || '').trim()).length || 0;
  const q = Number(unit.questionCount ?? unit.items?.length) || 0;
  const c = unit.contents?.length || 0;
  const ex = unit.exercises?.length || 0;
  if (v) parts.push(`${v} video`);
  if (q) parts.push(`${q} câu hỏi`);
  if (c) parts.push(`${c} nội dung`);
  if (ex) parts.push(`${ex} bài tập`);
  return parts.length ? parts.join(' · ') : 'Đang cập nhật';
}

function unitFooterLabel(target: LessonPracticeUnit | null, dir: 'prev' | 'next'): string {
  if (!target) return dir === 'prev' ? 'Bài trước' : 'Về danh sách bài';
  const title = String(target.title || '').trim();
  const hasVideo = (target.videos?.filter((row) => String(row?.url || '').trim()).length || 0) > 0;
  const hasPracticeOrQuiz = (Number(target.questionCount ?? target.items?.length) || 0) > 0
    || (target.exercises?.length || 0) > 0;
  if (/kiểm tra|thi|test/i.test(title)) {
    return dir === 'prev' ? 'Kiểm tra trước' : 'Tiếp tục kiểm tra';
  }
  if (/luyện tập|thực hành|bài tập|ôn tập/i.test(title) || (!hasVideo && hasPracticeOrQuiz)) {
    return dir === 'prev' ? 'Luyện tập trước' : 'Tiếp tục luyện tập';
  }
  return dir === 'prev' ? 'Bài trước' : 'Tiếp tục bài học';
}

function isExternalExerciseLink(rawUrl: string) {
  const trimmed = String(rawUrl || '').trim();
  return /^https?:\/\//i.test(trimmed) && !/\/uploads\//i.test(trimmed);
}

function buildExerciseDownloadUrl(rawUrl: string, fileName: string) {
  const base = resolveMobileProtectedUrl(rawUrl);
  if (!base) return '';
  try {
    const parsed = new URL(base);
    if (parsed.pathname.includes('/uploads/')) {
      parsed.searchParams.set('download', '1');
      if (fileName) parsed.searchParams.set('downloadAs', fileName);
    }
    return parsed.toString();
  } catch {
    return base;
  }
}

const MOBILE_EXERCISE_COLUMNS = [
  { field: 'sampleFiles' as const, label: 'File mẫu', hint: 'Xem mẫu để đối chiếu', empty: 'Chưa có file mẫu', tone: 'sample' as const },
  { field: 'workFiles' as const, label: 'File làm', hint: 'Tải về để làm bài', empty: 'Chưa có file làm', tone: 'work' as const },
];

function resolveQuestionVideoKey(
  item: LessonPracticeItem,
  videos: Array<{ id: string; title: string; url: string; antiSeek?: boolean }> = [],
) {
  const raw = String(item.videoId || '').trim();
  if (!videos.length || raw === 'none') return 'none';
  if (raw && videos.some((v) => String(v.id) === raw)) return raw;
  return String(videos[0].id);
}

type TimedPracticeItem = LessonPracticeItem & {
  atSec: number;
  immediate: boolean;
  timingPending?: boolean;
};

type WrongState = {
  itemId: string;
  wrongChoiceId?: string;
  feedback: string;
} | null;

const lessonHtmlBaseStyle: MixedStyleDeclaration = { color: '#334155', fontSize: typography.body, lineHeight: 23 };
const lessonHtmlTags: Record<string, MixedStyleDeclaration> = {
  body: { margin: 0, color: '#334155', fontSize: typography.body, lineHeight: 23 },
  p: { marginTop: 0, marginBottom: 10 },
  h2: { marginTop: 8, marginBottom: 8, color: '#0F172A', fontSize: typography.subheading, fontWeight: '800' },
  h3: { marginTop: 8, marginBottom: 6, color: '#1E293B', fontSize: typography.heading, fontWeight: '800' },
  li: { marginBottom: 6 },
  a: { color: '#0F172A', textDecorationLine: 'underline' },
};

function previewCatalog(): Promise<{ subjects: LessonPracticeSubject[]; courses: LessonPracticeCourse[] }> {
  return learningService.courses().then((courses) => {
    const subjects: LessonPracticeSubject[] = courses.map((course, idx) => ({
      id: `${course._id}-subject-${idx}`,
      name: course.title,
      icon: 'book',
      color: 'green',
      opened: true,
      videoCount: course.units.length,
      contentCount: course.units.length,
      questionCount: 0,
      totalUnitCount: course.units.length,
      completedUnitCount: 0,
    }));
    return { subjects, courses: [] };
  });
}

function UnitStatusPill({ status }: { status?: LessonPracticeUnit['status'] }) {
  if (status === 'completed') {
    return (
      <View style={[styles.statusPill, styles.statusPillDone]}>
        <CheckCircle2 size={12} color="#15803D" />
        <Text style={[styles.statusPillText, { color: '#15803D' }]}>Hoàn thành</Text>
      </View>
    );
  }
  if (status === 'in_progress') {
    return (
      <View style={[styles.statusPill, styles.statusPillProgress]}>
        <Hourglass size={12} color="#B45309" />
        <Text style={[styles.statusPillText, { color: '#B45309' }]}>Đang học</Text>
      </View>
    );
  }
  return (
    <View style={[styles.statusPill, styles.statusPillIdle]}>
      <Hourglass size={12} color="#475569" />
      <Text style={[styles.statusPillText, { color: '#475569' }]}>Chưa hoàn thành</Text>
    </View>
  );
}

/** Shared interactive quiz question body used inline and in fullscreen checkpoint popup. */
const InlineQuizQuestionBody = React.memo(function InlineQuizQuestionBody({
  question,
  busy,
  wrongState,
  onSubmitAnswer,
  compact = false,
  retryWaitSec = 0,
  wrongAttemptSeq = 0,
  retryDraftChoiceId = '',
  onPickRetryDraftChoice,
  completionBonusXp = 0,
  submittingChoiceId = '',
  onPick,
}: {
  question: TimedPracticeItem;
  busy: boolean;
  wrongState: WrongState;
  onSubmitAnswer: (itemId: string, body: Record<string, unknown>, clickedChoiceId?: string) => void;
  compact?: boolean;
  retryWaitSec?: number;
  wrongAttemptSeq?: number;
  retryDraftChoiceId?: string;
  onPickRetryDraftChoice?: (choiceId: string) => void;
  completionBonusXp?: number;
  submittingChoiceId?: string;
  onPick?: () => void;
}) {
  const [choiceIds, setChoiceIds] = useState<string[]>([]);
  const [written, setWritten] = useState('');
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [dragOrder, setDragOrder] = useState<string[]>([]);
  const [sortPlacements, setSortPlacements] = useState<Record<string, string>>({});
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const [imageSize, setImageSize] = useState({ width: 1, height: 1 });
  const [naturalImageSize, setNaturalImageSize] = useState<{ width: number; height: number } | null>(null);
  const [dirtySinceWrong, setDirtySinceWrong] = useState(false);

  useEffect(() => {
    setChoiceIds(Array.isArray(question.answer?.choiceIds) ? (question.answer?.choiceIds as string[]) : []);
    setWritten(typeof question.answer?.text === 'string' ? question.answer.text : '');
    const rows = Array.isArray(question.answer?.matches)
      ? (question.answer.matches as Array<{ leftId: string; rightId: string }>)
      : [];
    setMatches(Object.fromEntries(rows.map((r) => [r.leftId, r.rightId])));
    setDragOrder((question.options || []).map((o) => o.id));
    const savedPlacements = question.answer?.placements;
    setSortPlacements(
      savedPlacements && typeof savedPlacements === 'object' && !Array.isArray(savedPlacements)
        ? (savedPlacements as Record<string, string>)
        : {},
    );
    setPoint(
      question.answer?.x != null && question.answer?.y != null
        ? { x: Number(question.answer.x), y: Number(question.answer.y) }
        : null,
    );
    setDirtySinceWrong(false);
  }, [question.id, question.confirmed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (wrongAttemptSeq > 0) setDirtySinceWrong(false);
  }, [wrongAttemptSeq]);

  useEffect(() => {
    setNaturalImageSize(null);
    if (question.type !== 'hotspot' || !question.imageUrl) return undefined;
    let alive = true;
    const uri = resolveMobilePublicUrl(question.imageUrl);
    if (!uri) return undefined;
    Image.getSize(
      uri,
      (width, height) => {
        if (alive && width > 0 && height > 0) {
          setNaturalImageSize({ width, height });
        }
      },
      () => {
        if (alive) setNaturalImageSize(null);
      },
    );
    return () => { alive = false; };
  }, [question.id, question.type, question.imageUrl]);

  const containRect = useMemo(() => {
    const bw = Math.max(1, imageSize.width);
    const bh = Math.max(1, imageSize.height);
    if (!naturalImageSize || naturalImageSize.width <= 0 || naturalImageSize.height <= 0) {
      return { offsetX: 0, offsetY: 0, renderedW: bw, renderedH: bh };
    }
    const scale = Math.min(bw / naturalImageSize.width, bh / naturalImageSize.height);
    const renderedW = naturalImageSize.width * scale;
    const renderedH = naturalImageSize.height * scale;
    return {
      offsetX: (bw - renderedW) / 2,
      offsetY: (bh - renderedH) / 2,
      renderedW,
      renderedH,
    };
  }, [imageSize.width, imageSize.height, naturalImageSize]);

  const confirmed = question.confirmed === true;
  const options = question.options || [];
  const hasWrongFeedback = wrongState?.itemId === question.id && !confirmed;
  const isWaiting = hasWrongFeedback && retryWaitSec > 0;
  const nonMcqActionDisabled = busy || isWaiting || (hasWrongFeedback && !dirtySinceWrong);
  const canRetryMcq = hasWrongFeedback && !isWaiting && Boolean(retryDraftChoiceId) && String(retryDraftChoiceId) !== String(wrongState?.wrongChoiceId || '');
  const nonMcqBtnLabel = hasWrongFeedback
    ? (isWaiting ? `Thử lại (${retryWaitSec}s)` : 'Thử lại')
    : 'Kiểm tra đáp án';

  return (
    <View style={styles.quizInnerWrap}>
      <Text style={compact ? styles.questionPromptCompact : styles.questionPrompt}>
        {question.prompt || 'Câu hỏi kiểm tra nhanh'}
      </Text>

      {question.imageUrl && question.type !== 'hotspot' ? (
        <Image
          source={{ uri: resolveMobilePublicUrl(question.imageUrl) }}
          style={styles.questionMediaImage}
          resizeMode="contain"
        />
      ) : null}

      {question.type === 'mcq' ? (
        <View style={[styles.optionList, isWaiting && styles.actionDisabled]}>
          {options.map((opt, idx) => {
            const isCorrectOpt = confirmed && String(question.correctOptionId) === String(opt.id);
            const isWrongOpt = hasWrongFeedback && String(wrongState?.wrongChoiceId) === String(opt.id) && String(retryDraftChoiceId) !== String(opt.id);
            const isDraftPicked = hasWrongFeedback && !isWaiting && String(retryDraftChoiceId) === String(opt.id);
            const isPicked = isDraftPicked || (busy && String(submittingChoiceId) === String(opt.id));
            const optDisabled = confirmed || busy || isWaiting || (hasWrongFeedback && String(wrongState?.wrongChoiceId) === String(opt.id));
            return (
              <Pressable
                key={opt.id}
                disabled={optDisabled}
                onPress={() => {
                  if (hasWrongFeedback) {
                    if (!isWaiting && String(wrongState?.wrongChoiceId) !== String(opt.id)) {
                      onPick?.();
                      onPickRetryDraftChoice?.(opt.id);
                    }
                    return;
                  }
                  onSubmitAnswer(question.id, { choiceId: opt.id }, opt.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isCorrectOpt || isPicked || (isWrongOpt && !retryDraftChoiceId), disabled: optDisabled }}
                style={[
                  styles.optionRow,
                  isPicked && styles.optionRowSelected,
                  isCorrectOpt && styles.optionRowCorrect,
                  isWrongOpt && styles.optionRowWrong,
                ]}
              >
                <Text style={[styles.optionLetter, isPicked && styles.optionTextSelected, isCorrectOpt && { color: '#15803D' }]}>
                  {`${String.fromCharCode(65 + idx)}.`}
                </Text>
                <Text style={[styles.optionText, isPicked && styles.optionTextSelected, isCorrectOpt && styles.optionTextCorrect]}>
                  {opt.text}
                </Text>
                {isCorrectOpt ? (
                  <View style={styles.optionCheckCircle}>
                    <Check size={14} color="#FFFFFF" strokeWidth={3} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {question.type === 'multi' ? (
        <View style={[styles.optionList, isWaiting && styles.actionDisabled]}>
          {options.map((opt, idx) => {
            const pickedSet = new Set(confirmed ? (question.correctOptionIds || []) : choiceIds);
            const chosen = pickedSet.has(opt.id);
            return (
              <Pressable
                key={opt.id}
                disabled={confirmed || busy || isWaiting}
                onPress={() => {
                  onPick?.();
                  setDirtySinceWrong(true);
                  setChoiceIds((cur) => (cur.includes(opt.id) ? cur.filter((x) => x !== opt.id) : [...cur, opt.id]));
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: chosen }}
                style={[styles.optionRow, chosen && (confirmed ? styles.optionRowCorrect : styles.optionRowSelected)]}
              >
                <Text style={[styles.optionLetter, chosen && (confirmed ? styles.optionTextCorrect : styles.optionTextSelected)]}>
                  {`${String.fromCharCode(65 + idx)}.`}
                </Text>
                <Text style={[styles.optionText, chosen && (confirmed ? styles.optionTextCorrect : styles.optionTextSelected)]}>{opt.text}</Text>
                {chosen ? (
                  <View style={[styles.optionCheckCircle, !confirmed && { backgroundColor: '#0284C7' }]}>
                    <Check size={14} color="#FFFFFF" strokeWidth={3} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          {!confirmed ? (
            <Pressable
              disabled={nonMcqActionDisabled || !choiceIds.length}
              onPress={() => onSubmitAnswer(question.id, { choiceIds })}
              style={[styles.checkBtn, (nonMcqActionDisabled || !choiceIds.length) && styles.actionDisabled]}
            >
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.checkBtnText}>{nonMcqBtnLabel}</Text>}
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {question.type === 'written' ? (
        <View style={[styles.optionList, isWaiting && styles.actionDisabled]}>
          <TextInput
            value={confirmed ? String(question.answer?.text || '') : written}
            onChangeText={(v) => {
              setDirtySinceWrong(true);
              setWritten(v);
            }}
            multiline
            editable={!confirmed && !busy && !isWaiting}
            placeholder="Nhập câu trả lời của bạn..."
            style={styles.writtenInput}
          />
          {!confirmed ? (
            <Pressable
              disabled={nonMcqActionDisabled || !written.trim()}
              onPress={() => onSubmitAnswer(question.id, { text: written })}
              style={[styles.checkBtn, (nonMcqActionDisabled || !written.trim()) && styles.actionDisabled]}
            >
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.checkBtnText}>{nonMcqBtnLabel}</Text>}
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {question.type === 'match' ? (
        <View style={[styles.optionList, isWaiting && styles.actionDisabled]}>
          {confirmed && question.pairs?.length ? (
            question.pairs.map((pair, pIdx) => (
              <View key={pair.id || pIdx} style={styles.matchConfirmedRow}>
                <Text style={styles.matchLeftLabel}>{pair.left}</Text>
                <Text style={styles.matchArrowText}>{`→ ${pair.right}`}</Text>
              </View>
            ))
          ) : (
            <>
              {(question.lefts || []).map((left) => (
                <View key={left.id} style={styles.matchBlock}>
                  <Text style={styles.matchLeftLabel}>{left.text}</Text>
                  {(question.rights || []).map((right) => {
                    const chosen = matches[left.id] === right.id;
                    return (
                      <Pressable
                        key={right.id}
                        disabled={confirmed || busy || isWaiting}
                        accessibilityState={{ selected: chosen }}
                        onPress={() => {
                          onPick?.();
                          setDirtySinceWrong(true);
                          setMatches((cur) => ({ ...cur, [left.id]: right.id }));
                        }}
                        style={[styles.optionRow, chosen && styles.optionRowSelected]}
                      >
                        <Text style={[styles.optionText, chosen && styles.optionTextSelected]}>{right.text}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
              {!confirmed ? (
                <Pressable
                  disabled={nonMcqActionDisabled || !question.lefts?.length || question.lefts.some((l) => !matches[l.id])}
                  onPress={() => onSubmitAnswer(question.id, {
                    matches: (question.lefts || []).map((l) => ({ leftId: l.id, rightId: matches[l.id] || '' })),
                  })}
                  style={[
                    styles.checkBtn,
                    (nonMcqActionDisabled || !question.lefts?.length || question.lefts.some((l) => !matches[l.id])) && styles.actionDisabled,
                  ]}
                >
                  {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.checkBtnText}>{nonMcqBtnLabel}</Text>}
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : null}

      {question.type === 'drag' ? (
        <View style={[styles.optionList, isWaiting && styles.actionDisabled]}>
          {(confirmed ? options.map((o) => o.id) : dragOrder).map((optId, idx) => {
            const opt = options.find((o) => o.id === optId);
            if (!opt) return null;
            return (
              <View key={opt.id} style={styles.dragRow}>
                <View style={styles.dragNumCircle}>
                  <Text style={styles.dragNumCircleText}>{idx + 1}</Text>
                </View>
                <Text style={styles.dragText}>{opt.text}</Text>
                {!confirmed ? (
                  <View style={styles.dragControls}>
                    <Pressable
                      disabled={idx === 0 || busy || isWaiting}
                      hitSlop={4}
                      style={styles.dragMoveBtn}
                      onPress={() => {
                        setDirtySinceWrong(true);
                        setDragOrder((cur) => {
                          const next = [...cur];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          return next;
                        });
                      }}
                    >
                      <ChevronUp size={18} color={idx === 0 ? '#CBD5E1' : '#0F172A'} />
                    </Pressable>
                    <Pressable
                      disabled={idx === dragOrder.length - 1 || busy || isWaiting}
                      hitSlop={4}
                      style={styles.dragMoveBtn}
                      onPress={() => {
                        setDirtySinceWrong(true);
                        setDragOrder((cur) => {
                          const next = [...cur];
                          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                          return next;
                        });
                      }}
                    >
                      <ChevronDown size={18} color={idx === dragOrder.length - 1 ? '#CBD5E1' : '#0F172A'} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
          {!confirmed ? (
            <Pressable
              disabled={nonMcqActionDisabled}
              onPress={() => onSubmitAnswer(question.id, { order: dragOrder })}
              style={[styles.checkBtn, nonMcqActionDisabled && styles.actionDisabled]}
            >
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.checkBtnText}>{nonMcqBtnLabel}</Text>}
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {question.type === 'sort' ? (
        <View style={[styles.optionList, isWaiting && styles.actionDisabled]}>
          {confirmed && Array.isArray(question.correctGroups) ? (
            question.correctGroups.map((g, gIdx) => (
              <View key={`${g.name}-${gIdx}`} style={styles.sortGroupBox}>
                <Text style={styles.sortGroupTitle}>{g.name}</Text>
                <View style={styles.sortChipRow}>
                  {(g.items || []).map((entry, eIdx) => (
                    <View key={`${entry}-${eIdx}`} style={[styles.sortGroupPill, styles.sortGroupPillActive]}>
                      <Text style={[styles.sortGroupPillText, styles.sortGroupPillTextActive]}>{entry}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))
          ) : (
            <>
              {(question.items || []).map((cardLabel, cIdx) => {
                const pickedGroup = sortPlacements[cardLabel] || '';
                return (
                  <View key={`${cardLabel}-${cIdx}`} style={styles.sortCardRow}>
                    <Text style={styles.sortCardLabel}>{cardLabel}</Text>
                    <View style={styles.sortChipRow}>
                      {(question.groups || []).map((groupName) => {
                        const selected = pickedGroup === groupName;
                        return (
                          <Pressable
                            key={groupName}
                            disabled={confirmed || busy || isWaiting}
                            onPress={() => {
                              setDirtySinceWrong(true);
                              setSortPlacements((prev) => ({ ...prev, [cardLabel]: groupName }));
                            }}
                            style={[styles.sortGroupPill, selected && styles.sortGroupPillActive]}
                          >
                            <Text style={[styles.sortGroupPillText, selected && styles.sortGroupPillTextActive]}>
                              {groupName}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
              {!confirmed ? (
                <Pressable
                  disabled={
                    nonMcqActionDisabled
                    || !(question.items || []).length
                    || (question.items || []).some((cardLabel) => !sortPlacements[cardLabel])
                  }
                  onPress={() => onSubmitAnswer(question.id, { placements: sortPlacements })}
                  style={[
                    styles.checkBtn,
                    (
                      nonMcqActionDisabled
                      || !(question.items || []).length
                      || (question.items || []).some((cardLabel) => !sortPlacements[cardLabel])
                    ) && styles.actionDisabled,
                  ]}
                >
                  {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.checkBtnText}>{nonMcqBtnLabel}</Text>}
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : null}

      {question.type === 'hotspot' ? (
        <View style={[styles.optionList, isWaiting && styles.actionDisabled]}>
          {question.imageUrl ? (
            <Pressable
              onLayout={(e) => setImageSize({
                width: Math.max(1, e.nativeEvent.layout.width),
                height: Math.max(1, e.nativeEvent.layout.height),
              })}
              onPress={(e) => {
                if (confirmed || busy || isWaiting) return;
                const { locationX, locationY } = e.nativeEvent;
                const { offsetX, offsetY, renderedW, renderedH } = containRect;
                setDirtySinceWrong(true);
                setPoint({
                  x: Math.min(100, Math.max(0, ((locationX - offsetX) / Math.max(1, renderedW)) * 100)),
                  y: Math.min(100, Math.max(0, ((locationY - offsetY) / Math.max(1, renderedH)) * 100)),
                });
              }}
              style={styles.questionImageWrap}
            >
              <Image source={{ uri: resolveMobilePublicUrl(question.imageUrl) }} style={styles.questionImage} resizeMode="contain" />
              {confirmed && question.region ? (
                <View
                  style={[
                    styles.hotspotRegionBox,
                    {
                      left: containRect.offsetX + (question.region.x / 100) * containRect.renderedW,
                      top: containRect.offsetY + (question.region.y / 100) * containRect.renderedH,
                      width: (question.region.w / 100) * containRect.renderedW,
                      height: (question.region.h / 100) * containRect.renderedH,
                    },
                  ]}
                />
              ) : null}
              {(confirmed && question.region
                ? { x: question.region.x + question.region.w / 2, y: question.region.y + question.region.h / 2 }
                : point) ? (
                <View
                  style={[
                    styles.hotspotDot,
                    {
                      left: containRect.offsetX + (((confirmed && question.region
                        ? question.region.x + question.region.w / 2
                        : point!.x)) / 100) * containRect.renderedW,
                      top: containRect.offsetY + (((confirmed && question.region
                        ? question.region.y + question.region.h / 2
                        : point!.y)) / 100) * containRect.renderedH,
                    },
                  ]}
                />
              ) : null}
            </Pressable>
          ) : null}
          {!confirmed ? (
            <Pressable
              disabled={nonMcqActionDisabled || !point}
              onPress={() => { if (point) onSubmitAnswer(question.id, point); }}
              style={[styles.checkBtn, (nonMcqActionDisabled || !point) && styles.actionDisabled]}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.checkBtnText}>
                  {hasWrongFeedback ? nonMcqBtnLabel : 'Kiểm tra vị trí đã chọn'}
                </Text>
              )}
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {confirmed ? (
        <View style={styles.mascotFeedbackGood}>
          <Mascot mood="happy" size={40} />
          <Text style={styles.mascotFeedbackGoodText}>
            {question.explanation || (compact ? 'Chính xác! Đang tiếp tục phát video...' : 'Chính xác! Bạn đã trả lời đúng câu hỏi ở mốc này.')}
            {completionBonusXp > 0 ? `\nThưởng hoàn thành +${completionBonusXp} XP` : ''}
          </Text>
        </View>
      ) : null}

      {hasWrongFeedback ? (
        <View style={styles.mascotFeedbackBad}>
          <Mascot mood="thinking" size={38} />
          <View style={styles.flex}>
            <Text style={styles.mascotFeedbackBadText}>
              {isWaiting ? `${wrongState?.feedback} (Đợi ${retryWaitSec}s để chọn lại)` : wrongState?.feedback}
            </Text>
            {question.hint ? <Text style={styles.hintInlineText}>{`Gợi ý: ${question.hint}`}</Text> : null}
          </View>
        </View>
      ) : null}

      {hasWrongFeedback && question.type === 'mcq' ? (
        <Pressable
          disabled={!canRetryMcq || busy}
          onPress={() => {
            if (canRetryMcq) {
              onSubmitAnswer(question.id, { choiceId: retryDraftChoiceId }, retryDraftChoiceId);
            }
          }}
          style={[styles.continueCtaBtn, (!canRetryMcq || busy) && styles.actionDisabled]}
        >
          <RotateCcw size={16} color="#FFFFFF" />
          <Text style={styles.continueCtaText}>
            {busy ? 'Đang kiểm tra...' : isWaiting ? `Thử lại (${retryWaitSec}s)` : 'Thử lại'}
          </Text>
        </Pressable>
      ) : null}

      {!confirmed && !hasWrongFeedback && question.hint ? (
        <View style={styles.hintWrap}>
          <Lightbulb size={14} color="#B45309" />
          <Text style={styles.hintInlineText}>{`Gợi ý: ${question.hint}`}</Text>
        </View>
      ) : null}
    </View>
  );
});

type CenterFreePracticePanelProps = {
  showBanner?: boolean;
  resumeSubjectId?: string;
  resumeUnitId?: string;
  resumeSectionId?: string;
  onConsumeResume?: () => void;
  onSummaryChange?: (summary: { activeSubjectName: string; completedUnits: number; totalUnits: number }) => void;
  onLessonOpenChange?: (open: boolean) => void;
};

export function CourseVideosScreen() {
  const route = useRoute<RouteProp<MainTabsParamList, 'CourseVideos'>>();
  const tabNavigation = useNavigation();
  return (
    <AppScreen safeAreaStyle={{ backgroundColor: '#F8FAFC' }} contentStyle={styles.screenContent}>
      <AppHeader title="Luyện tập tự do" icon={BookOpen} />
      <CenterFreePracticePanel
        showBanner
        resumeSubjectId={route.params?.resumeSubjectId}
        resumeUnitId={route.params?.resumeUnitId}
        resumeSectionId={route.params?.resumeSectionId}
        onConsumeResume={() => tabNavigation.setParams({
          resumeKey: undefined,
          resumeSubjectId: undefined,
          resumeUnitId: undefined,
          resumeSectionId: undefined,
        } as never)}
      />
    </AppScreen>
  );
}

export function CenterFreePracticePanel({
  showBanner = true,
  resumeSubjectId,
  resumeUnitId,
  resumeSectionId,
  onConsumeResume,
  onSummaryChange,
  onLessonOpenChange,
}: CenterFreePracticePanelProps) {
  const { user } = useAuth();
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const lastFullscreenExitAtRef = useRef(0);
  const isWideLesson = screenWidth >= 920;
  const isPreview = Boolean(user?.previewMode);
  const loader = useCallback(
    () => (isPreview ? previewCatalog() : getCourseVideoCatalog()),
    [isPreview],
  );
  const resource = useMockResource(loader);
  const playSound = useGameSounds();

  const [activeSubjectId, setActiveSubjectId] = useState('');
  const [units, setUnits] = useState<LessonPracticeUnit[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [unitsError, setUnitsError] = useState('');
  const [activeUnit, setActiveUnit] = useState<LessonPracticeUnit | null>(null);
  const [unitLoading, setUnitLoading] = useState(false);

  const [selectedVideoId, setSelectedVideoId] = useState('');
  const [selectedContentId, setSelectedContentId] = useState('');
  const [contentExpanded, setContentExpanded] = useState(false);
  const [videoStarted, setVideoStarted] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [videoDuration, setVideoDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const currentTimeRef = useRef(0);
  const [maxWatchedSec, setMaxWatchedSec] = useState(0);
  const maxWatchedSecRef = useRef(0);
  const [gatedQuestionId, setGatedQuestionId] = useState('');
  const [justAnsweredId, setJustAnsweredId] = useState('');
  const [activeQuestionId, setActiveQuestionId] = useState('');
  const [submittingId, setSubmittingId] = useState('');
  const [wrongState, setWrongState] = useState<WrongState>(null);
  const [retryWaitSec, setRetryWaitSec] = useState(0);
  const [retryDraftChoiceId, setRetryDraftChoiceId] = useState('');
  const [wrongAttemptSeq, setWrongAttemptSeq] = useState(0);
  const [isVideoFullscreen, setIsVideoFullscreen] = useState(false);

  const [walletXp, setWalletXp] = useState<number | null>(null);
  const [studyXp, setStudyXp] = useState<number | null>(null);
  const displayXp = studyXp ?? walletXp;
  const [lastXpDelta, setLastXpDelta] = useState(0);
  const [completionBonusXp, setCompletionBonusXp] = useState(0);
  const [submittingChoiceId, setSubmittingChoiceId] = useState('');
  const [resumePendingId, setResumePendingId] = useState('');
  const [lessonFinished, setLessonFinished] = useState(false);
  const [lessonSummary, setLessonSummary] = useState<DpSummary | null>(null);
  const lessonRunRef = useRef({ startedAt: Date.now(), xp: 0, wrongIds: new Set<string>(), durationSeconds: 0 });
  const playPick = useCallback(() => playSound('pick'), [playSound]);
  const [outOfXpModalOpen, setOutOfXpModalOpen] = useState(false);

  const subjectStripRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const subjectLayoutsRef = useRef<Record<string, { x: number; width: number }>>({});
  const [stripViewportW, setStripViewportW] = useState(0);
  const [stripContentW, setStripContentW] = useState(0);
  const [stripScrollX, setStripScrollX] = useState(0);
  const [stripHovered, setStripHovered] = useState(false);

  const centerSubjectChip = useCallback((subjId: string, animated = true) => {
    if (!subjId || stripViewportW <= 0) return;
    const layout = subjectLayoutsRef.current[subjId];
    if (!layout) return;
    const maxScroll = Math.max(0, stripContentW - stripViewportW);
    if (maxScroll <= 0) return;
    const targetX = Math.max(0, Math.min(maxScroll, layout.x + layout.width / 2 - stripViewportW / 2));
    subjectStripRef.current?.scrollTo({ x: targetX, animated });
  }, [stripViewportW, stripContentW]);

  const nudgeSubjectStrip = useCallback((dir: -1 | 1) => {
    if (stripViewportW <= 0) return;
    const maxScroll = Math.max(0, stripContentW - stripViewportW);
    if (maxScroll <= 0) return;
    const step = Math.max(170, Math.round(stripViewportW * 0.72));
    const targetX = Math.max(0, Math.min(maxScroll, stripScrollX + dir * step));
    subjectStripRef.current?.scrollTo({ x: targetX, animated: true });
  }, [stripViewportW, stripContentW, stripScrollX]);

  useEffect(() => {
    if (!activeSubjectId) return undefined;
    const t = setTimeout(() => centerSubjectChip(activeSubjectId, true), 40);
    return () => clearTimeout(t);
  }, [activeSubjectId, centerSubjectChip]);

  const playerApiRef = useRef<VideoPlayerApi | null>(null);
  const autoMarkedNotesRef = useRef(new Set<string>());
  const autoMarkedVideosRef = useRef(new Set<string>());
  const appliedResumeFloorKeyRef = useRef('');
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [correctBurst, setCorrectBurst] = useState<{ key: number; subtitle: string } | null>(null);
  const correctBurstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [offlineVideos, setOfflineVideos] = useState<OfflineVideoRecord[]>([]);
  const [offlineRecord, setOfflineRecord] = useState<OfflineVideoRecord | null>(null);
  const [offlineDownloadPct, setOfflineDownloadPct] = useState<number | null>(null);
  const [offlineUri, setOfflineUri] = useState('');
  const [usingOfflineUri, setUsingOfflineUri] = useState(false);
  const [offlinePlayer, setOfflinePlayer] = useState<{ record: OfflineVideoRecord; uri: string } | null>(null);

  const subjects = useMemo(() => resource.data?.subjects || [], [resource.data?.subjects]);

  // Keep XP balance synced with DailyPractice stats + event emitter.
  useEffect(() => {
    let alive = true;
    dailyPracticeApi.overview()
      .then((res) => {
        if (!alive) return;
        if (typeof res?.stats?.xpTotal === 'number') {
          setWalletXp(res.stats.xpTotal);
        }
        if (typeof res?.stats?.studyXpTotal === 'number') {
          setStudyXp(res.stats.studyXpTotal);
        } else if (typeof res?.stats?.xpTotal === 'number') {
          setStudyXp(res.stats.xpTotal);
        }
      })
      .catch(() => { });
    const sub = DeviceEventEmitter.addListener(
      DAILY_PRACTICE_STATS_EVENT,
      (detail?: { xpTotal?: number; studyXpTotal?: number; stats?: { xpTotal?: number; studyXpTotal?: number } }) => {
        if (typeof detail?.xpTotal === 'number') {
          setWalletXp(detail.xpTotal);
        } else if (typeof detail?.stats?.xpTotal === 'number') {
          setWalletXp(detail.stats.xpTotal);
        }
        if (typeof detail?.studyXpTotal === 'number') {
          setStudyXp(detail.studyXpTotal);
        } else if (typeof detail?.stats?.studyXpTotal === 'number') {
          setStudyXp(detail.stats.studyXpTotal);
        }
      },
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => () => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    if (correctBurstTimerRef.current) clearTimeout(correctBurstTimerRef.current);
  }, []);

  useEffect(() => {
    if (retryWaitSec <= 0) return undefined;
    const t = setTimeout(() => setRetryWaitSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [retryWaitSec]);

  const refreshOfflineList = useCallback(() => {
    if (Platform.OS === 'web') return;
    void listOfflineVideos().then(setOfflineVideos).catch(() => setOfflineVideos([]));
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    void cleanupTempDecryptedVideos().then(refreshOfflineList);
    const sub = DeviceEventEmitter.addListener(OFFLINE_VIDEOS_UPDATED_EVENT, refreshOfflineList);
    return () => { sub.remove(); };
  }, [refreshOfflineList]);

  useEffect(() => {
    if (resumeSubjectId && subjects.some((s) => s.id === resumeSubjectId)) {
      setActiveSubjectId(resumeSubjectId);
      if (!resumeUnitId) {
        onConsumeResume?.();
      }
      return;
    }
    if (!activeSubjectId && subjects.length > 0) {
      setActiveSubjectId(subjects[0].id);
    } else if (activeSubjectId && subjects.length > 0 && !subjects.some((s) => s.id === activeSubjectId)) {
      setActiveSubjectId(subjects[0].id);
    }
  }, [subjects, activeSubjectId, resumeSubjectId, resumeUnitId, onConsumeResume]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === activeSubjectId) || null,
    [subjects, activeSubjectId],
  );

  useEffect(() => {
    onLessonOpenChange?.(Boolean(activeUnit));
  }, [activeUnit, onLessonOpenChange]);

  useEffect(() => () => {
    onLessonOpenChange?.(false);
  }, [onLessonOpenChange]);

  useEffect(() => {
    if (!onSummaryChange) return;
    onSummaryChange({
      activeSubjectName: activeSubject?.name || '',
      completedUnits: units.filter((u) => u.status === 'completed').length,
      totalUnits: units.length,
    });
  }, [onSummaryChange, activeSubject?.name, units]);

  const loadUnitsList = useCallback(async (subjectId: string) => {
    if (!subjectId || isPreview) return [];
    const list = await getCourseSubjectUnits(subjectId, '');
    setUnits(list);
    return list;
  }, [isPreview]);

  useEffect(() => {
    if (!activeSubjectId || isPreview) return;
    let alive = true;
    setUnitsLoading(true);
    setUnitsError('');
    setActiveUnit(null);
    getCourseSubjectUnits(activeSubjectId, '')
      .then((list) => {
        if (!alive) return;
        setUnits(list);
      })
      .catch((err) => {
        if (alive) setUnitsError(err instanceof Error ? err.message : 'Không tải được danh sách bài học.');
      })
      .finally(() => {
        if (alive) setUnitsLoading(false);
      });
    return () => { alive = false; };
  }, [activeSubjectId, isPreview]);

  const lastFocusReloadAtRef = useRef(0);
  useFocusEffect(useCallback(() => {
    const now = Date.now();
    if (lastFocusReloadAtRef.current === 0) {
      lastFocusReloadAtRef.current = now;
      return;
    }
    if (now - lastFocusReloadAtRef.current < 15000) return;
    lastFocusReloadAtRef.current = now;
    resource.silentReload();
  }, [resource.silentReload]));

  const openUnitDetail = useCallback(async (unit: LessonPracticeUnit, targetSectionId?: string) => {
    setContentExpanded(false);
    appliedResumeFloorKeyRef.current = '';
    if (isPreview) {
      setActiveUnit(unit);
      return;
    }
    setUnitLoading(true);
    setVideoStarted(false);
    currentTimeRef.current = 0;
    maxWatchedSecRef.current = 0;
    setMaxWatchedSec(0);
    setCurrentTime(0);
    setCorrectBurst(null);
    if (correctBurstTimerRef.current) {
      clearTimeout(correctBurstTimerRef.current);
      correctBurstTimerRef.current = null;
    }
    setGatedQuestionId('');
    setJustAnsweredId('');
    setWrongState(null);
    setRetryWaitSec(0);
    setRetryDraftChoiceId('');
    setLastXpDelta(0);
    setCompletionBonusXp(0);
    setResumePendingId('');
    setLessonFinished(false);
    setLessonSummary(null);
    lessonRunRef.current = { startedAt: Date.now(), xp: 0, wrongIds: new Set<string>(), durationSeconds: 0 };
    setActiveQuestionId('');
    try {
      const detail = await openCourseVideoUnit(unit.id);
      const merged: LessonPracticeUnit = { ...unit, ...detail };
      setActiveUnit(merged);
      setUnits((prev) => prev.map((u) => (u.id === unit.id ? merged : u)));
      const videos = merged.videos || [];
      const contents = merged.contents || [];
      const rawSec = String(targetSectionId || '').trim();
      const matchedVidId = rawSec.startsWith('video:') ? rawSec.slice(6) : rawSec;
      const matchedNoteId = rawSec.startsWith('note:') ? rawSec.slice(5) : rawSec;
      const pickedVid = videos.find((v) => v.id === matchedVidId)?.id || videos[0]?.id || '';
      const pickedNote = contents.find((c) => c.id === matchedNoteId)?.id || contents[0]?.id || '';
      setSelectedVideoId(pickedVid);
      setSelectedContentId(pickedNote);
      if (rawSec.startsWith('note:') || (matchedNoteId && contents.some((c) => c.id === matchedNoteId))) {
        setContentExpanded(true);
      }
      setVideoDuration(Number(merged.videoDurationSeconds) || 0);
      void saveLastStudySession({
        kind: 'lesson_practice',
        studentId: String(user?.id || ''),
        subjectId: activeSubjectId,
        subjectName: activeSubject?.name || '',
        unitId: merged.id,
        unitTitle: merged.title || '',
        sectionId: pickedVid ? `video:${pickedVid}` : (pickedNote ? `note:${pickedNote}` : 'lesson'),
        sectionLabel: merged.title || 'Bài học',
        atSec: 0,
      });
    } catch (err) {
      Alert.alert('Không tải được bài học', err instanceof Error ? err.message : 'Vui lòng thử lại.');
    } finally {
      setUnitLoading(false);
    }
  }, [isPreview, user?.id, activeSubjectId, activeSubject?.name]);

  useEffect(() => {
    if (!resumeUnitId || unitsLoading) return;
    if (resumeSubjectId && activeSubjectId !== resumeSubjectId) return;
    const match = units.find((u) => u.id === resumeUnitId);
    if (match) {
      void openUnitDetail(match, resumeSectionId);
    }
    onConsumeResume?.();
  }, [resumeUnitId, resumeSectionId, resumeSubjectId, activeSubjectId, unitsLoading, units, openUnitDetail, onConsumeResume]);

  const closeLessonToList = useCallback(() => {
    setActiveUnit(null);
    setContentExpanded(false);
    setVideoStarted(false);
    setIsVideoFullscreen(false);
    setOutOfXpModalOpen(false);
    if (activeSubjectId) {
      void loadUnitsList(activeSubjectId).catch(() => { });
    }
  }, [activeSubjectId, loadUnitsList]);

  const unitVideos = useMemo(() => activeUnit?.videos || [], [activeUnit]);
  const unitContents = useMemo(() => activeUnit?.contents || [], [activeUnit]);
  const unitExercises = useMemo(() => activeUnit?.exercises || [], [activeUnit]);
  const unitItems = useMemo(
    () => (activeUnit?.items || []).filter((item) => QUESTION_TYPES.has(item.type)),
    [activeUnit],
  );
  const selectedVideo = unitVideos.find((v) => v.id === selectedVideoId) || unitVideos[0] || null;
  const selectedContent = unitContents.find((c) => c.id === selectedContentId) || unitContents[0] || null;

  const anyVideoHasUrl = useMemo(
    () => unitVideos.some((v) => Boolean(String(v?.url || '').trim())),
    [unitVideos],
  );
  const selectedVideoHasUrl = Boolean(String(selectedVideo?.url || '').trim());

  const rawVideoUrl = selectedVideo?.url || '';
  const playableUrl = playableVideoUrl(rawVideoUrl);
  const embeddedUrl = embeddedVideoUrl(playableUrl);
  const directVideo = isDirectVideoUrl(playableUrl);
  const resolvedVideoUrl = playableUrl
    ? (directVideo ? resolveMobileProtectedUrl(playableUrl) : resolveMobilePublicUrl(playableUrl))
    : '';
  const videoDone = Boolean(selectedVideo?.id && activeUnit?.videoDoneIds?.includes(selectedVideo.id));
  const isReviewUnit = activeUnit?.status === 'completed';

  // Reset checkpoint tracking when switching between multiple videos in the same unit.
  useEffect(() => {
    appliedResumeFloorKeyRef.current = '';
    currentTimeRef.current = 0;
    maxWatchedSecRef.current = 0;
    setMaxWatchedSec(0);
    setCurrentTime(0);
    setCorrectBurst(null);
    if (correctBurstTimerRef.current) {
      clearTimeout(correctBurstTimerRef.current);
      correctBurstTimerRef.current = null;
    }
    setVideoDuration(Number(activeUnit?.videoDurationSeconds) || 0);
    setGatedQuestionId('');
    setJustAnsweredId('');
    setWrongState(null);
    setRetryWaitSec(0);
    setRetryDraftChoiceId('');
    setVideoStarted(false);
  }, [selectedVideo?.id, activeUnit?.videoDurationSeconds]);

  const offlineLessonKey = `${user?.id || 'anon'}_${activeUnit?.id || 'u'}_${selectedVideo?.id || 'v'}`;
  useEffect(() => {
    let alive = true;
    setUsingOfflineUri(false);
    setOfflineUri('');
    if (Platform.OS === 'web' || !activeUnit?.id || !selectedVideo?.id) {
      setOfflineRecord(null);
      return undefined;
    }
    void getOfflineVideoRecord(offlineLessonKey).then((rec) => {
      if (alive) setOfflineRecord(rec);
    });
    return () => { alive = false; };
  }, [offlineLessonKey, activeUnit?.id, selectedVideo?.id]);

  useEffect(() => () => {
    if (offlineUri) void releaseOfflinePlaybackUri(offlineUri);
  }, [offlineUri]);

  const handleMarkSection = useCallback(async (kind: 'video' | 'note', itemId: string) => {
    if (!activeUnit || !itemId) return false;
    try {
      await markCourseUnitSection(activeUnit.id, kind, itemId);
      const detail = await openCourseVideoUnit(activeUnit.id);
      setActiveUnit((cur) => (cur?.id === activeUnit.id ? { ...cur, ...detail } : cur));
      if (detail?.status === 'completed' && activeSubjectId) {
        void loadUnitsList(activeSubjectId).catch(() => { });
      }
      return true;
    } catch {
      return false;
    }
  }, [activeUnit, activeSubjectId, loadUnitsList]);

  // Auto-mark opened summary note as read.
  useEffect(() => {
    if (!activeUnit?.id || !selectedContent?.id) return;
    if (activeUnit.noteDoneIds?.includes(selectedContent.id)) return;
    const key = `${activeUnit.id}:${selectedContent.id}`;
    if (autoMarkedNotesRef.current.has(key)) return;
    autoMarkedNotesRef.current.add(key);
    void handleMarkSection('note', selectedContent.id).then((ok) => {
      if (!ok) autoMarkedNotesRef.current.delete(key);
    });
  }, [activeUnit?.id, activeUnit?.noteDoneIds, selectedContent?.id, handleMarkSection]);

  const rawQuestions = useMemo(() => {
    if (!anyVideoHasUrl || unitVideos.length <= 1 || !selectedVideo?.id) return unitItems;
    const firstId = unitVideos[0]?.id;
    return unitItems.filter((item) => {
      const key = resolveQuestionVideoKey(item, unitVideos);
      if (key === 'none') return selectedVideo.id === firstId;
      return key === selectedVideo.id;
    });
  }, [unitItems, anyVideoHasUrl, unitVideos, selectedVideo?.id]);

  const questionsWithCheckpoints = useMemo<TimedPracticeItem[]>(() => {
    const sorted = [...rawQuestions].sort((a, b) => {
      const isNoneA = !selectedVideoHasUrl || resolveQuestionVideoKey(a, unitVideos) === 'none';
      const isNoneB = !selectedVideoHasUrl || resolveQuestionVideoKey(b, unitVideos) === 'none';
      if (isNoneA !== isNoneB) return isNoneA ? 1 : -1;
      const ca = Number(a.checkpointSec) || 0;
      const cb = Number(b.checkpointSec) || 0;
      if (ca > 0 && cb > 0 && ca !== cb) return ca - cb;
      if (ca > 0 && cb <= 0) return -1;
      if (cb > 0 && ca <= 0) return 1;
      return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
    });
    const timed = sorted.filter(
      (q) => selectedVideoHasUrl && resolveQuestionVideoKey(q, unitVideos) !== 'none',
    );
    const totalTimed = timed.length;
    const dur = Number(videoDuration) || 0;
    let timedIdx = 0;
    return sorted.map((q) => {
      const qVideoKey = resolveQuestionVideoKey(q, unitVideos);
      const immediate = !selectedVideoHasUrl || qVideoKey === 'none';
      const timingPending = !immediate && !(Number(q.checkpointSec) > 0) && dur <= 0;
      let atSec = 0;
      if (!immediate) {
        if (Number(q.checkpointSec) > 0) {
          atSec = Number(q.checkpointSec);
        } else if (dur > 0) {
          const usable = Math.min(dur, Math.max(12, dur - 2));
          atSec = Math.max(3, Math.floor(((timedIdx + 1) / (totalTimed + 1)) * usable));
        } else {
          atSec = 0;
        }
        timedIdx += 1;
      }
      return { ...q, atSec, immediate, timingPending };
    });
  }, [rawQuestions, selectedVideoHasUrl, unitVideos, videoDuration]);

  const firstUnanswered = useMemo(
    () => questionsWithCheckpoints.find((q) => !q.confirmed && !q.immediate && q.atSec > 0) || null,
    [questionsWithCheckpoints],
  );
  const firstUnconfirmedAny = useMemo(
    () => questionsWithCheckpoints.find((q) => !q.confirmed) || null,
    [questionsWithCheckpoints],
  );
  const confirmedFloorSec = useMemo(
    () => questionsWithCheckpoints.reduce(
      (acc, q) => (q.confirmed && !q.immediate && q.atSec > 0 ? Math.max(acc, q.atSec) : acc),
      0,
    ),
    [questionsWithCheckpoints],
  );

  useEffect(() => {
    if (!videoStarted || !activeUnit?.id || !selectedVideo?.id || videoDone || confirmedFloorSec <= 0) return;
    const key = `${activeUnit.id}:${selectedVideo.id}`;
    if (appliedResumeFloorKeyRef.current === key) return;
    appliedResumeFloorKeyRef.current = key;
    maxWatchedSecRef.current = Math.max(maxWatchedSecRef.current, confirmedFloorSec);
    setMaxWatchedSec((prev) => Math.max(prev, confirmedFloorSec));
    const liveCur = Number(playerApiRef.current?.getCurrentTime?.()) || 0;
    if (liveCur < confirmedFloorSec - 1) {
      playerApiRef.current?.seekTo?.(confirmedFloorSec, { allowAdvance: true });
      currentTimeRef.current = confirmedFloorSec;
      setCurrentTime(confirmedFloorSec);
    }
  }, [videoStarted, activeUnit?.id, selectedVideo?.id, videoDone, confirmedFloorSec]);

  const isQuestionUnlocked = useCallback((q: TimedPracticeItem | null, idx = -1) => {
    if (!q) return false;
    if (q.confirmed === true) return true;
    const index = idx >= 0 ? idx : questionsWithCheckpoints.findIndex((row) => row.id === q.id);
    if (index > 0 && questionsWithCheckpoints.slice(0, index).some((prev) => prev.confirmed !== true)) {
      return false;
    }
    if (q.immediate) return true;
    if (q.timingPending && !videoDone && !isReviewUnit) return false;
    return maxWatchedSec >= q.atSec - 0.15 || gatedQuestionId === q.id;
  }, [questionsWithCheckpoints, maxWatchedSec, gatedQuestionId, videoDone, isReviewUnit]);

  useEffect(() => {
    if (!questionsWithCheckpoints.length) {
      setActiveQuestionId('');
      return;
    }
    setActiveQuestionId((cur) => {
      const curIdx = cur ? questionsWithCheckpoints.findIndex((q) => q.id === cur) : -1;
      if (curIdx >= 0 && isQuestionUnlocked(questionsWithCheckpoints[curIdx], curIdx)) return cur;
      return firstUnconfirmedAny?.id || questionsWithCheckpoints[0].id;
    });
  }, [questionsWithCheckpoints, firstUnconfirmedAny?.id, isQuestionUnlocked]);

  // Auto-mark video completed once all checkpoint questions for the active video have been confirmed.
  useEffect(() => {
    if (!activeUnit?.id || !selectedVideoHasUrl || !selectedVideo?.id || !questionsWithCheckpoints.length) return;
    if (videoDone || activeUnit.status === 'completed') return;
    if (!questionsWithCheckpoints.every((q) => q.confirmed === true)) return;
    const key = `${activeUnit.id}:${selectedVideo.id}`;
    if (autoMarkedVideosRef.current.has(key)) return;
    autoMarkedVideosRef.current.add(key);
    void handleMarkSection('video', selectedVideo.id).then((ok) => {
      if (!ok) autoMarkedVideosRef.current.delete(key);
    });
  }, [activeUnit?.id, activeUnit?.status, selectedVideoHasUrl, selectedVideo?.id, questionsWithCheckpoints, videoDone, handleMarkSection]);

  const questionsRefLive = useRef<TimedPracticeItem[]>([]);
  questionsRefLive.current = questionsWithCheckpoints;
  const firstUnansweredRef = useRef<TimedPracticeItem | null>(null);
  firstUnansweredRef.current = firstUnanswered;

  useEffect(() => {
    setIsVideoPlaying(false);
  }, [activeUnit?.id, selectedVideoId]);

  const handleTogglePlayVideo = useCallback(() => {
    if (!videoStarted) {
      setVideoStarted(true);
      setIsVideoPlaying(true);
      return;
    }
    if (isVideoPlaying) {
      playerApiRef.current?.pause?.();
      setIsVideoPlaying(false);
    } else {
      playerApiRef.current?.play?.();
      setIsVideoPlaying(true);
    }
  }, [videoStarted, isVideoPlaying]);

  const handleVideoProgress = useCallback((p: VideoPlayerProgress) => {
    const nextDur = Number(p.duration) || 0;
    const curT = Number(p.currentTime) || 0;
    const gate = firstUnansweredRef.current;
    const maxCap = gate ? gate.atSec : Number.POSITIVE_INFINITY;
    const clampedCur = Math.min(curT, maxCap);
    if (typeof p.playing === 'boolean') {
      setIsVideoPlaying((prev) => (prev === p.playing ? prev : Boolean(p.playing)));
    }
    if (nextDur > 0) setVideoDuration((prev) => (prev === nextDur ? prev : nextDur));
    if (curT >= 0) {
      const prevCur = currentTimeRef.current;
      currentTimeRef.current = clampedCur;
      const crossedGateNotice = Boolean(gate && prevCur < gate.atSec - 1 && clampedCur >= gate.atSec - 1);
      const crossedStartedThreshold = prevCur <= 0.5 && clampedCur > 0.5;
      if (Math.floor(clampedCur) !== Math.floor(prevCur) || crossedGateNotice || crossedStartedThreshold) {
        setCurrentTime(clampedCur);
      }
    }
    if (clampedCur > maxWatchedSecRef.current) {
      const prevMax = maxWatchedSecRef.current;
      maxWatchedSecRef.current = clampedCur;
      const crossedUnlock = questionsRefLive.current.some((q) => (
        prevMax < q.atSec - 0.15 && clampedCur >= q.atSec - 0.15
      ));
      if (Math.floor(clampedCur) > Math.floor(prevMax) || crossedUnlock) {
        setMaxWatchedSec(clampedCur);
      }
    }

    // Pause immediately at unanswered checkpoint gate so student must answer before watching past it.
    if (gate && gate.atSec > 0 && curT >= gate.atSec - 0.15) {
      playerApiRef.current?.pause?.();
      setIsVideoPlaying(false);
      if (curT > gate.atSec + 0.6) {
        playerApiRef.current?.seekTo?.(gate.atSec, { allowAdvance: true });
      }
      setGatedQuestionId((cur) => (cur === gate.id ? cur : gate.id));
      setActiveQuestionId(gate.id);
    } else if (!gate || curT < gate.atSec - 0.75) {
      setGatedQuestionId((cur) => (cur ? '' : cur));
    }
  }, []);

  const resumeVideoAfterAnswer = useCallback((itemId: string) => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = null;
    setResumePendingId('');
    setGatedQuestionId('');
    setJustAnsweredId('');
    const curIdx = questionsRefLive.current.findIndex((q) => q.id === itemId);
    const nextQ = curIdx >= 0 ? questionsRefLive.current[curIdx + 1] : null;
    if (nextQ) setActiveQuestionId(nextQ.id);
    setVideoStarted(true);
    playerApiRef.current?.play?.();
  }, []);

  const submitAnswer = useCallback(async (itemId: string, body: Record<string, unknown>, clickedChoiceId = '') => {
    if (!activeUnit || !itemId || submittingId) return;
    if (wrongState?.itemId === itemId && retryWaitSec > 0) return;
    const targetQ = questionsRefLive.current.find((row) => row.id === itemId);
    if (!isReviewUnit && !targetQ?.confirmed && typeof walletXp === 'number' && walletXp <= 0) {
      setOutOfXpModalOpen(true);
      return;
    }
    setSubmittingId(itemId);
    setSubmittingChoiceId(clickedChoiceId);
    try {
      const res = await confirmCoursePracticeItem(itemId, body);
      const data = res?.data || {};
      if (
        typeof data.xpTotal === 'number'
        || typeof data.studyXpTotal === 'number'
        || typeof data.streak === 'number'
        || data.playedToday
      ) {
        if (typeof data.xpTotal === 'number') setWalletXp(data.xpTotal);
        if (typeof data.studyXpTotal === 'number') setStudyXp(data.studyXpTotal);
        emitDailyPracticeStats({
          ...(typeof data.xpTotal === 'number' ? { xpTotal: data.xpTotal } : {}),
          ...(typeof data.studyXpTotal === 'number' ? { studyXpTotal: data.studyXpTotal } : {}),
          ...(typeof data.xpDelta === 'number' && data.xpDelta < 0 ? { spendXp: Math.abs(data.xpDelta) } : {}),
          ...(typeof data.streak === 'number' ? { streak: data.streak } : {}),
          ...(typeof data.bestStreak === 'number' ? { bestStreak: data.bestStreak } : {}),
          ...(data.playedToday ? { playedToday: true } : {}),
        });
      }
      if (typeof data.xpDelta === 'number' && data.xpDelta !== 0) {
        setLastXpDelta(data.xpDelta);
      }
      if (data.xpExhausted) {
        setOutOfXpModalOpen(true);
        if (!data.retry) return;
      }
      if (data.retry) {
        playSound('wrong');
        lessonRunRef.current.wrongIds.add(itemId);
        setWrongState({
          itemId,
          wrongChoiceId: clickedChoiceId,
          feedback: data.item?.feedback || 'Chưa chính xác. Bạn thử chọn đáp án khác nhé!',
        });
        setRetryDraftChoiceId('');
        setWrongAttemptSeq((n) => n + 1);
        setRetryWaitSec(5);
        return;
      }
      setWrongState(null);
      setRetryDraftChoiceId('');
      setRetryWaitSec(0);
      playSound('correct');
      lessonRunRef.current.xp += Math.max(0, Number(data.questionXpDelta) || 0);
      const willResumeVideo = selectedVideoHasUrl && !data.xpExhausted;
      const tailText = willResumeVideo ? 'Đang tiếp tục video...' : 'Hoàn thành câu hỏi!';
      const burstSubtitle = (!isReviewUnit && typeof data.xpDelta === 'number' && data.xpDelta > 0)
        ? `+${data.xpDelta} XP · ${tailText}`
        : tailText;
      setCorrectBurst({ key: Date.now(), subtitle: burstSubtitle });
      if (correctBurstTimerRef.current) clearTimeout(correctBurstTimerRef.current);
      correctBurstTimerRef.current = setTimeout(() => {
        correctBurstTimerRef.current = null;
        setCorrectBurst(null);
      }, 1350);
      if (data.item) {
        setActiveUnit((cur) => {
          if (!cur || cur.id !== activeUnit.id) return cur;
          return {
            ...cur,
            status: data.unitStatus || cur.status,
            items: (cur.items || []).map((row) => (row.id === itemId ? { ...row, ...data.item } : row)),
          };
        });
      }
      if (data.unitStatus === 'completed' && activeSubjectId) {
        void loadUnitsList(activeSubjectId).catch(() => { });
      }
      // Xong câu cuối, máy chủ cộng thêm thưởng sau điểm câu hỏi, nên đọc lại tổng XP để báo đủ.
      const isLastAnswer = unitItems.every((row) => row.id === itemId || row.confirmed === true);
      if (isLastAnswer) {
        lessonRunRef.current.durationSeconds = (Date.now() - lessonRunRef.current.startedAt) / 1000;
        setLessonFinished(true);
      }
      if (isLastAnswer && !isReviewUnit && typeof data.studyXpTotal === 'number') {
        const answeredStudyXp = data.studyXpTotal;
        void dailyPracticeApi.overview({ force: true })
          .then((next) => {
            const total = next?.stats?.studyXpTotal;
            if (typeof total !== 'number') return;
            setCompletionBonusXp(Math.max(0, total - answeredStudyXp));
            emitDailyPracticeStats({ studyXpTotal: total });
          })
          .catch(() => { });
      }
      if (selectedVideoHasUrl && !data.xpExhausted) {
        const explanation = String(data.item?.explanation || '');
        setGatedQuestionId('');
        // Có lời giải thích thì giữ câu vừa đúng trên màn hình đủ lâu để đọc rồi mới phát tiếp.
        setJustAnsweredId(enteredExplanation(explanation) ? itemId : '');
        setResumePendingId(itemId);
        if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = setTimeout(
          () => resumeVideoAfterAnswer(itemId),
          resumeDelayMs(explanation, 1050),
        );
      } else {
        setGatedQuestionId('');
        setJustAnsweredId('');
      }
    } catch (err) {
      setWrongState({
        itemId,
        wrongChoiceId: clickedChoiceId,
        feedback: err instanceof Error ? err.message : 'Chưa kiểm tra được đáp án, vui lòng thử lại.',
      });
    } finally {
      setSubmittingId('');
      setSubmittingChoiceId('');
    }
  }, [resumeVideoAfterAnswer, activeUnit, unitItems, submittingId, wrongState, retryWaitSec, isReviewUnit, walletXp, activeSubjectId, loadUnitsList, gatedQuestionId, selectedVideoHasUrl]);

  const handleDownloadOffline = async () => {
    if (!directVideo || !resolvedVideoUrl || offlineDownloadPct !== null || !activeUnit || !selectedVideo) return;
    setOfflineDownloadPct(1);
    try {
      const rec = await downloadEncryptedOfflineVideo({
        lessonKey: offlineLessonKey,
        url: resolvedVideoUrl,
        title: selectedVideo.title || activeUnit.title,
        courseTitle: activeSubject?.name || 'Luyện tập tự do',
        subjectName: activeSubject?.name || '',
        antiSeekEnabled: selectedVideo.antiSeek === true,
        onProgress: setOfflineDownloadPct,
      });
      setOfflineRecord(rec);
      Alert.alert('Đã tải offline', 'Video đã được mã hóa trong ứng dụng.');
    } catch (err) {
      Alert.alert('Không thể tải offline', err instanceof Error ? err.message : 'Lỗi tải video.');
    } finally {
      setOfflineDownloadPct(null);
    }
  };

  const handlePlayOfflineToggle = async () => {
    if (usingOfflineUri && offlineUri) {
      setUsingOfflineUri(false);
      void releaseOfflinePlaybackUri(offlineUri);
      setOfflineUri('');
      return;
    }
    try {
      const decrypted = await prepareOfflinePlaybackUri(offlineLessonKey);
      if (!decrypted) return;
      setOfflineUri(decrypted);
      setUsingOfflineUri(true);
      setVideoStarted(true);
    } catch (err) {
      Alert.alert('Không mở được bản offline', err instanceof Error ? err.message : 'Lỗi giải mã.');
    }
  };

  const activeQuestionIndex = Math.max(0, questionsWithCheckpoints.findIndex((q) => q.id === activeQuestionId));
  const activeQuestion = questionsWithCheckpoints[activeQuestionIndex] || null;
  const activeUnlocked = isQuestionUnlocked(activeQuestion, activeQuestionIndex);

  const checkpointPins = useMemo(() => questionsWithCheckpoints
    .filter((q) => !q.immediate && !q.timingPending && q.atSec > 0)
    .map((q, idx) => {
      const unlocked = isQuestionUnlocked(q);
      return {
        id: q.id,
        atSec: q.atSec,
        label: String(idx + 1),
        unlocked,
        completed: q.confirmed === true,
        active: unlocked && (activeQuestion?.id === q.id || gatedQuestionId === q.id),
      };
    }), [questionsWithCheckpoints, isQuestionUnlocked, activeQuestion?.id, gatedQuestionId]);

  const handleSelectCheckpoint = useCallback((cp: { id: string; atSec: number; unlocked?: boolean }) => {
    setActiveQuestionId(cp.id);
    setWrongState(null);
    setRetryWaitSec(0);
    setRetryDraftChoiceId('');
    if (cp.unlocked && (!firstUnanswered || cp.atSec <= firstUnanswered.atSec)) {
      setVideoStarted(true);
      playerApiRef.current?.seekTo?.(cp.atSec, { allowAdvance: !firstUnanswered });
    }
  }, [firstUnanswered]);

  const popupQuestionId = justAnsweredId || gatedQuestionId;
  const popupQuestion = popupQuestionId
    ? questionsWithCheckpoints.find((q) => q.id === popupQuestionId) || null
    : null;

  const activeUnitIndex = activeUnit ? Math.max(0, units.findIndex((u) => u.id === activeUnit.id)) : 0;
  const prevUnit = activeUnitIndex > 0 ? units[activeUnitIndex - 1] : null;
  const nextUnit = activeUnitIndex < units.length - 1 ? units[activeUnitIndex + 1] : null;

  const totalUnitQuestions = unitItems.length;
  const totalUnitConfirmed = unitItems.filter((q) => q.confirmed === true).length;
  const confirmedCount = questionsWithCheckpoints.filter((q) => q.confirmed === true).length;
  const totalCount = questionsWithCheckpoints.length;
  const progressPct = totalUnitQuestions ? Math.round((totalUnitConfirmed / totalUnitQuestions) * 100) : 0;

  const nextUnlockedUnconfirmed = questionsWithCheckpoints.find(
    (q, i) => q.id !== activeQuestion?.id && !q.confirmed && isQuestionUnlocked(q, i),
  );
  const allConfirmedCurrent = totalCount > 0 && confirmedCount === totalCount;
  const nextVideoWithWork = unitVideos.length > 1 && anyVideoHasUrl
    ? unitVideos.find((v) => v.id !== selectedVideo?.id && (
      unitItems.some((item) => resolveQuestionVideoKey(item, unitVideos) === v.id && !item.confirmed)
    )) || null
    : null;

  const handleContinueAction = () => {
    if (activeQuestion && resumePendingId === activeQuestion.id) {
      resumeVideoAfterAnswer(activeQuestion.id);
      return;
    }
    if (nextUnlockedUnconfirmed) {
      setActiveQuestionId(nextUnlockedUnconfirmed.id);
      setWrongState(null);
      setRetryWaitSec(0);
      setRetryDraftChoiceId('');
      return;
    }
    if (selectedVideoHasUrl && !allConfirmedCurrent && (!activeUnlocked || activeQuestion?.confirmed)) {
      setVideoStarted(true);
      setIsVideoPlaying(true);
      playerApiRef.current?.play?.();
      return;
    }
    if (allConfirmedCurrent && nextVideoWithWork) {
      setSelectedVideoId(nextVideoWithWork.id);
      return;
    }
    if (lessonFinished) {
      const run = lessonRunRef.current;
      setLessonSummary(buildCenterLessonSummary({
        id: activeUnit?.id,
        items: unitItems,
        wrongItemIds: [...run.wrongIds],
        xp: run.xp,
        bonusXp: completionBonusXp,
        durationSeconds: run.durationSeconds,
        review: isReviewUnit && run.xp + completionBonusXp <= 0,
      }) as unknown as DpSummary);
      return;
    }
    goToNextUnit();
  };

  const goToNextUnit = () => {
    if (nextUnit) {
      if (!nextUnit.locked) void openUnitDetail(nextUnit);
    } else {
      closeLessonToList();
    }
  };

  let continueLabel = nextUnit ? 'Tiếp tục bài học' : 'Về danh sách bài';
  let continueBlocked = Boolean(nextUnit?.locked);
  if (activeQuestion && resumePendingId === activeQuestion.id) {
    continueLabel = 'Xem tiếp video';
    continueBlocked = false;
  } else if (nextUnlockedUnconfirmed) {
    continueLabel = 'Câu hỏi tiếp theo';
    continueBlocked = false;
  } else if (selectedVideoHasUrl && !allConfirmedCurrent && (!activeUnlocked || activeQuestion?.confirmed)) {
    continueLabel = 'Xem tiếp video';
    continueBlocked = false;
  } else if (allConfirmedCurrent && nextVideoWithWork) {
    continueLabel = `Chuyển sang ${nextVideoWithWork.title || 'video tiếp theo'}`;
    continueBlocked = false;
  } else if (lessonFinished) {
    continueLabel = 'Xem tổng kết';
    continueBlocked = false;
  }

  const contentWidth = Math.max(260, screenWidth - spacing.xl * 2 - spacing.md * 2);
  const completedUnitsCount = units.filter((u) => u.status === 'completed').length;

  const renderOutOfXpBody = () => (
    <View style={styles.outOfXpCard}>
      <Mascot mood="sad" size={64} />
      <Text style={styles.outOfXpTitle}>Đã dùng hết XP hôm nay</Text>
      <Text style={styles.outOfXpDesc}>
        Hôm nay bạn đã sử dụng hết XP, bạn có thể ôn bài cũ hoặc đợi ngày mai.
      </Text>
      <View style={styles.outOfXpActions}>
        <Pressable
          onPress={() => {
            setOutOfXpModalOpen(false);
            if (Platform.OS === 'web' && typeof document !== 'undefined' && document.fullscreenElement) {
              void document.exitFullscreen?.().catch(() => { });
            }
            closeLessonToList();
          }}
          style={styles.outOfXpPrimaryBtn}
        >
          <RotateCcw size={16} color="#FFFFFF" />
          <Text style={styles.outOfXpPrimaryText}>Ôn bài cũ</Text>
        </Pressable>
        <Pressable
          onPress={() => setOutOfXpModalOpen(false)}
          style={styles.outOfXpSecondaryBtn}
        >
          <Text style={styles.outOfXpSecondaryText}>Đóng</Text>
        </Pressable>
      </View>
    </View>
  );

  const renderFullscreenQuizPopup = ({ isFullscreen }: { isFullscreen: boolean }) => {
    const burstNode = correctBurst ? (
      <QuizCorrectBurstOverlay
        visible
        burstKey={correctBurst.key}
        title="Chính xác!"
        subtitle={correctBurst.subtitle}
        compact={!isFullscreen}
      />
    ) : null;
    if (!isFullscreen) return burstNode;
    if (outOfXpModalOpen) {
      return (
        <>
          <View style={styles.fullscreenOverlay}>
            {renderOutOfXpBody()}
          </View>
          {burstNode}
        </>
      );
    }
    if (!popupQuestion) return burstNode;
    return (
      <>
        <View style={styles.fullscreenOverlay}>
          <View style={styles.fullscreenQuizModalCard}>
            <View style={styles.fullscreenQuizModalHeader}>
              <View style={styles.inline}>
                <Gamepad2 size={18} color="#334155" />
                <Text style={styles.fullscreenQuizModalTitle}>
                  {`Câu ${Math.max(0, questionsWithCheckpoints.findIndex((q) => q.id === popupQuestion.id)) + 1}/${questionsWithCheckpoints.length} · Kiểm tra nhanh`}
                </Text>
              </View>
              <View style={styles.inline}>
                {typeof displayXp === 'number' ? (
                  <View style={[styles.xpMiniBadge, (typeof walletXp === 'number' && walletXp <= 0) ? styles.xpMiniBadgeRose : styles.xpMiniBadgeAmber]}>
                    <Zap size={11} color={(typeof walletXp === 'number' && walletXp <= 0) ? '#A61E1E' : '#92400E'} />
                    <Text style={[styles.xpMiniBadgeText, { color: (typeof walletXp === 'number' && walletXp <= 0) ? '#A61E1E' : '#92400E' }]}>
                      {`${displayXp} XP`}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              <InlineQuizQuestionBody
                compact
                question={popupQuestion}
                submittingChoiceId={submittingChoiceId}
                onPick={playPick}
                busy={submittingId === popupQuestion.id}
                wrongState={wrongState}
                retryWaitSec={retryWaitSec}
                wrongAttemptSeq={wrongAttemptSeq}
                retryDraftChoiceId={retryDraftChoiceId}
                onPickRetryDraftChoice={setRetryDraftChoiceId}
                onSubmitAnswer={(itemId, body, clickedChoiceId) => {
                  void submitAnswer(itemId, body, clickedChoiceId);
                }}
              />
              {resumePendingId === popupQuestion.id ? (
                <Pressable onPress={() => resumeVideoAfterAnswer(popupQuestion.id)} style={styles.continueCtaBtn} accessibilityRole="button">
                  <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                  <Text style={styles.continueCtaText}>Tiếp tục xem video</Text>
                </Pressable>
              ) : null}
            </ScrollView>
          </View>
        </View>
        {burstNode}
      </>
    );
  };

  const handleLessonRequestClose = useCallback(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const fsEl = document.fullscreenElement
        || (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      if (fsEl) {
        void document.exitFullscreen?.().catch(() => { });
        return;
      }
      if (Date.now() - lastFullscreenExitAtRef.current < 450) {
        return;
      }
    }
    if (isVideoFullscreen) return;
    closeLessonToList();
  }, [isVideoFullscreen, closeLessonToList]);

  const lessonHtmlSource = useMemo(
    () => ({ html: selectedContent?.content || '', baseUrl: getMobileApiBaseUrl() }),
    [selectedContent?.content],
  );

  const prevFooterLabel = unitFooterLabel(prevUnit, 'prev');
  const nextFooterLabel = unitFooterLabel(nextUnit, 'next');
  const canGoPrevUnit = Boolean(prevUnit && !prevUnit.locked);
  const canGoNextUnit = !nextUnit || !nextUnit.locked;

  return (
    <View style={styles.embeddedWrap}>
      <>
          {showBanner ? (
            <Card style={styles.bannerCard}>
              <Text style={styles.bannerTitle}>Học và luyện tập theo môn</Text>
              <Text style={styles.bannerSub}>
                Chọn môn học bên dưới để xem video, làm trắc nghiệm theo mốc và tích lũy XP (+5 XP đúng · −5 XP sai).
              </Text>
            </Card>
          ) : null}

          {!resource.loading && Platform.OS !== 'web' && offlineVideos.length > 0 ? (
            <Card style={styles.offlineCatalogCard}>
              <View style={styles.offlineCatalogHead}>
                <View style={styles.offlineCatalogTitleRow}>
                  <ShieldCheck size={18} color="#334155" />
                  <Text style={styles.cardTitle}>Kho video offline ({offlineVideos.length})</Text>
                </View>
                <View style={styles.offlineSandboxPill}>
                  <WifiOff size={12} color={brandScale[700]} />
                  <Text style={styles.offlineSandboxPillText}>Phát ngoại tuyến</Text>
                </View>
              </View>
              {offlineVideos.slice(0, 4).map((rec) => (
                <View key={rec.lessonKey} style={styles.offlineRow}>
                  <Pressable
                    onPress={() => {
                      void prepareOfflinePlaybackUri(rec.lessonKey).then((uri) => {
                        if (uri) setOfflinePlayer({ record: rec, uri });
                      });
                    }}
                    style={styles.offlineRowBody}
                  >
                    <Play size={14} color="#0F172A" />
                    <View style={styles.flex}>
                      <Text style={styles.offlineRowTitle} numberOfLines={1}>{rec.title}</Text>
                      <Text style={styles.offlineRowSub} numberOfLines={1}>{rec.courseTitle} • {formatOfflineBytes(rec.sizeBytes)}</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      void deleteOfflineVideo(rec.lessonKey).then(refreshOfflineList);
                    }}
                    hitSlop={8} style={styles.offlineTrashButton}
                  >
                    <Trash2 size={14} color={brandScale[600]} />
                  </Pressable>
                </View>
              ))}
            </Card>
          ) : null}

          {resource.loading ? <LoadingSkeleton /> : null}
          {resource.error ? <ErrorState onRetry={resource.reload} /> : null}

          {!resource.loading && !resource.error && !subjects.length ? (
            <EmptyState title="Chưa có môn học thuộc khóa đăng ký" message="Các môn luyện tập tự do sẽ tự động hiển thị theo đúng môn trong khóa học bạn đã đăng ký." />
          ) : null}

          {!resource.loading && !resource.error && subjects.length > 0 ? (
            <>
              {(() => {
                const canScrollLeft = stripScrollX > 8;
                const canScrollRight = stripContentW > stripViewportW + 8 && stripScrollX < stripContentW - stripViewportW - 8;
                return (
                  <View
                    style={styles.subjectCarouselWrap}
                    {...(Platform.OS === 'web'
                      ? {
                        onMouseEnter: () => setStripHovered(true),
                        onMouseLeave: () => setStripHovered(false),
                      }
                      : {})}
                  >
                    <ScrollView
                      ref={subjectStripRef}
                      horizontal
                      style={{ flexGrow: 0, flexShrink: 0 }}
                      showsHorizontalScrollIndicator={false}
                      scrollEventThrottle={16}
                      onLayout={(e) => setStripViewportW(e.nativeEvent.layout.width)}
                      onContentSizeChange={(w) => setStripContentW(w)}
                      onScroll={(e) => setStripScrollX(e.nativeEvent.contentOffset.x)}
                      contentContainerStyle={[
                        styles.subjectStrip,
                        canScrollLeft && { paddingLeft: 36 },
                        canScrollRight && { paddingRight: 36 },
                      ]}
                    >
                      {subjects.map((subj) => {
                        const Icon = topicIconFor(subj.icon);
                        const tone = topicColorFor(subj.color, subj.name);
                        const active = subj.id === activeSubjectId;
                        const totalU = Number(subj.totalUnitCount) || 0;
                        const completedU = Number(subj.completedUnitCount) || 0;
                        const hasAny = totalU > 0 || (Number(subj.videoCount) || 0) + (Number(subj.questionCount) || 0) + (Number(subj.contentCount) || 0) > 0;
                        const metaText = completedU > 0 && totalU > 0
                          ? `${completedU}/${totalU} bài`
                          : hasAny
                            ? 'Chưa học'
                            : 'Đang cập nhật';
                        return (
                          <Pressable
                            key={subj.id}
                            onLayout={(e) => {
                              subjectLayoutsRef.current[subj.id] = {
                                x: e.nativeEvent.layout.x,
                                width: e.nativeEvent.layout.width,
                              };
                            }}
                            onPress={() => {
                              setActiveSubjectId(subj.id);
                              centerSubjectChip(subj.id, true);
                            }}
                            style={[
                              styles.subjectChip,
                              {
                                borderColor: active ? '#C62828' : '#E2E8F0',
                                backgroundColor: active ? '#FEF2F2' : '#FFFFFF',
                              },
                            ]}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: active }}
                          >
                            <View style={[styles.subjectChipIcon, { backgroundColor: tone.to }]}>
                              <Icon size={17} color="#FFFFFF" />
                            </View>
                            <View style={styles.subjectChipBody}>
                              <Text numberOfLines={1} style={[styles.subjectChipName, active && { color: brandScale[800] }]}>{formatFriendlySubjectName(subj.name)}</Text>
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.subjectChipMeta,
                                  active
                                    ? { color: brandScale[700] }
                                    : completedU > 0
                                      ? { color: '#334155' }
                                      : hasAny
                                        ? { color: '#475569' }
                                        : null,
                                ]}
                              >
                                {metaText}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    {canScrollLeft ? (
                      <Pressable
                        onPress={() => nudgeSubjectStrip(-1)}
                        style={[
                          styles.subjectArrowBtn,
                          styles.subjectArrowLeft,
                          stripHovered && styles.subjectArrowBtnHover,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Xem các môn bên trái"
                      >
                        <ChevronLeft size={16} color={stripHovered ? '#C62828' : '#334155'} strokeWidth={2} />
                      </Pressable>
                    ) : null}

                    {canScrollRight ? (
                      <Pressable
                        onPress={() => nudgeSubjectStrip(1)}
                        style={[
                          styles.subjectArrowBtn,
                          styles.subjectArrowRight,
                          stripHovered && styles.subjectArrowBtnHover,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Xem các môn bên phải"
                      >
                        <ChevronRight size={16} color={stripHovered ? '#C62828' : '#334155'} strokeWidth={2} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })()}

              {unitLoading ? <LoadingSkeleton rows={3} /> : null}

              {activeSubject ? (
                <Card style={styles.unitListCard}>
                  <View style={styles.unitListHeader}>
                    <Text style={styles.unitListSubjectTitle}>{formatFriendlySubjectName(activeSubject.name)}</Text>
                    {units.length > 0 ? (
                      <View style={styles.unitCountBadge}>
                        <Text style={styles.unitCountBadgeText}>
                          {`${completedUnitsCount}/${units.length} bài hoàn thành`}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {unitsLoading && !units.length ? (
                    <LoadingSkeleton rows={3} />
                  ) : unitsError ? (
                    <Text style={styles.errorText}>{unitsError}</Text>
                  ) : !units.length ? (
                    <EmptyState title={`Môn ${activeSubject.name}`} message="Chưa có bài học nào trong môn này." />
                  ) : (
                    <View style={styles.unitRowsWrap}>
                      {units.map((u, idx) => {
                        const done = u.status === 'completed';
                        const inProgress = u.status === 'in_progress';
                        const locked = Boolean(u.locked);
                        return (
                          <Pressable
                            key={u.id}
                            disabled={locked}
                            onPress={() => { if (!locked) void openUnitDetail(u); }}
                            style={[styles.unitRow, idx > 0 && styles.unitRowBorder, locked && styles.unitRowLocked]}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: locked }}
                          >
                            <View style={styles.unitRowMain}>
                              <Text style={styles.unitRowTitle} numberOfLines={2}>
                                {/^bài\s+\d+\s*[:.\-]/i.test(String(u.title || '').trim()) ? u.title : `Bài ${idx + 1}: ${u.title}`}
                              </Text>
                              <View style={styles.unitRowMetaRow}>
                                <View style={styles.unitMetaBadge}>
                                  <Text style={styles.unitMetaBadgeText}>{unitMetaLabel(u)}</Text>
                                </View>
                                {!locked ? <UnitStatusPill status={u.status} /> : null}
                              </View>
                            </View>
                            <View
                              style={locked ? styles.unitActionBtnLocked : (done ? styles.unitActionBtnOutline : styles.unitActionBtnPrimary)}
                            >
                              {locked ? (
                                <>
                                  <Lock size={14} color="#64748B" />
                                  <Text style={styles.unitActionBtnLockedText}>Đã khóa</Text>
                                </>
                              ) : done ? (
                                <>
                                  <RotateCcw size={14} color="#334155" />
                                  <Text style={styles.unitActionBtnOutlineText}>Xem lại</Text>
                                </>
                              ) : (
                                <>
                                  <PlayCircle size={14} color="#FFFFFF" />
                                  <Text style={styles.unitActionBtnPrimaryText}>{inProgress ? 'Học tiếp' : 'Học ngay'}</Text>
                                </>
                              )}
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </Card>
              ) : null}
            </>
          ) : null}
      </>

      {/* Full-screen Lesson Modal (matches Free Student VideoLessonWorkspace: hides app header & tab bar) */}
      <Modal
        visible={Boolean(activeUnit)}
        animationType="slide"
        onRequestClose={handleLessonRequestClose}
      >
        <View style={styles.lessonModalRoot}>
          {/* 1. Floating White Pill Header (same layout & tokens as Free Student) */}
          <View
            style={[
              styles.lessonHeaderOuter,
              { paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 8 : 6) },
            ]}
          >
            <View style={styles.lessonHeaderPill}>
              <View style={styles.lessonHeaderLeft}>
                <Pressable
                  onPress={closeLessonToList}
                  style={styles.lessonBackBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Quay lại danh sách bài"
                >
                  <ArrowLeft size={18} color="#475569" strokeWidth={2} />
                </Pressable>
                <View style={styles.lessonHeaderCopy}>
                  <Text numberOfLines={1} style={styles.lessonSubjectEyebrow}>
                    {formatFriendlySubjectName(activeSubject?.name || '')}
                  </Text>
                  <Text numberOfLines={1} style={styles.lessonUnitTitle}>
                    {activeUnit
                      ? (/^bài\s+\d+\s*[:.\-]/i.test(String(activeUnit.title || '').trim())
                        ? activeUnit.title
                        : `Bài ${activeUnitIndex + 1}: ${activeUnit.title}`)
                      : ''}
                  </Text>
                </View>
              </View>
              <View style={styles.xpHeaderRow}>
                {totalUnitQuestions > 0 ? (
                  <Text numberOfLines={1} style={styles.lessonHeaderProgressText}>
                    {`${totalUnitConfirmed}/${totalUnitQuestions}`}
                  </Text>
                ) : null}
                {lastXpDelta !== 0 && !isReviewUnit ? (
                  <View style={[styles.xpDeltaPill, lastXpDelta > 0 ? styles.xpDeltaPos : styles.xpDeltaNeg]}>
                    <Text style={[styles.xpDeltaText, lastXpDelta > 0 ? { color: '#15803D' } : { color: '#9F1239' }]}>
                      {lastXpDelta > 0 ? `+${lastXpDelta}` : `${lastXpDelta} ví`}
                    </Text>
                  </View>
                ) : null}
                <View
                  style={[
                    styles.xpWalletPill,
                    isReviewUnit ? styles.xpWalletReview : (typeof walletXp === 'number' && walletXp <= 0) ? styles.xpWalletEmpty : styles.xpWalletActive,
                  ]}
                >
                  <Text numberOfLines={1} style={styles.xpWalletText}>
                    {isReviewUnit ? 'Ôn lại · 0 XP' : `+${displayXp ?? '-'} XP`}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* 2. Scrollable Lesson Body */}
          {activeUnit ? (
            <ScrollView
              style={styles.lessonModalScroll}
              contentContainerStyle={[
                styles.lessonModalScrollContent,
                isWideLesson && styles.lessonModalScrollContentWide,
              ]}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.lessonWrap}>

          {/* Multi-video switcher */}
          {unitVideos.length > 1 && anyVideoHasUrl ? (
            <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subPillRow}>
              {unitVideos.map((v, vIdx) => {
                const isSel = v.id === selectedVideo?.id;
                const firstId = unitVideos[0]?.id;
                const vQuestions = unitItems.filter((item) => {
                  const key = resolveQuestionVideoKey(item, unitVideos);
                  return key === 'none' ? v.id === firstId : key === v.id;
                });
                const vDone = vQuestions.filter((q) => q.confirmed).length;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => setSelectedVideoId(v.id)}
                    style={[styles.subPill, isSel && styles.subPillActive]}
                  >
                    <Text style={[styles.subPillText, isSel && styles.subPillTextActive]}>
                      {v.title || `Video ${vIdx + 1}`}
                    </Text>
                    {vQuestions.length > 0 ? (
                      <View style={[styles.videoCountChip, isSel && styles.videoCountChipActive]}>
                        <Text style={[styles.videoCountChipText, isSel && { color: '#FFFFFF' }]}>
                          {`${vDone}/${vQuestions.length}`}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Video Section (only when selected video has a valid link) */}
          {selectedVideo && selectedVideoHasUrl ? (
            <Card style={styles.videoCard}>
              <View style={styles.videoFrame}>
                {videoStarted && (usingOfflineUri ? Boolean(offlineUri) : (embeddedUrl || directVideo)) ? (
                  <VideoPlayerFrame
                    videoUrl={usingOfflineUri && offlineUri ? offlineUri : resolvedVideoUrl}
                    embeddedUrl={usingOfflineUri ? '' : embeddedUrl}
                    title={selectedVideo.title || activeUnit.title}
                    lessonId={`${user?.id || 'anon'}-${activeUnit.id}-${selectedVideo.id}`}
                    antiSeekEnabled={selectedVideo.antiSeek === true || Boolean(firstUnanswered)}
                    done={videoDone}
                    playerApiRef={playerApiRef}
                    checkpoints={checkpointPins}
                    onSelectCheckpoint={handleSelectCheckpoint}
                    initialAtSec={!videoDone && confirmedFloorSec > 0 ? confirmedFloorSec : 0}
                    maxCheckpointSec={firstUnanswered ? firstUnanswered.atSec : null}
                    checkpointGateModal={renderFullscreenQuizPopup}
                    pausedCheckpointSec={
                      gatedQuestionId
                        && !isVideoFullscreen
                        && firstUnanswered
                        && firstUnanswered.id === gatedQuestionId
                        && firstUnanswered.atSec > 0
                        && currentTime >= firstUnanswered.atSec - 1
                        ? firstUnanswered.atSec
                        : null
                    }
                    onFullscreenChange={(next) => {
                      if (!next) lastFullscreenExitAtRef.current = Date.now();
                      setIsVideoFullscreen(next);
                    }}
                    onProgress={handleVideoProgress}
                    onWatched={() => handleMarkSection('video', selectedVideo.id)}
                  />
                ) : (
                  <View style={styles.videoStartOverlay}>
                    <Text numberOfLines={2} style={styles.videoOverlayTitle}>{selectedVideo.title || activeUnit.title}</Text>
                    <BrandPlayOrb
                      size={66}
                      iconSize={26}
                      disabled={!playableUrl}
                      onPress={() => { if (playableUrl) setVideoStarted(true); }}
                      label={
                        !playableUrl
                          ? 'Link video chưa hợp lệ'
                          : videoDone
                            ? 'Xem lại bài học'
                            : confirmedFloorSec > 0 || questionsWithCheckpoints.some((q) => q.confirmed) || currentTime > 0.5
                              ? 'Tiếp tục xem tiếp'
                              : 'Nhấn để bắt đầu học'
                      }
                    />
                  </View>
                )}
              </View>

              {Platform.OS !== 'web' && directVideo ? (
                <View style={styles.offlineLessonCard}>
                  <Text style={styles.offlineLessonText} numberOfLines={1}>
                    {offlineDownloadPct !== null
                      ? `Đang tải offline: ${offlineDownloadPct}%`
                      : offlineRecord
                        ? `Đã lưu offline (${formatOfflineBytes(offlineRecord.sizeBytes)})`
                        : 'Hỗ trợ tải xem ngoại tuyến'}
                  </Text>
                  {offlineRecord ? (
                    <Pressable
                      onPress={() => { void handlePlayOfflineToggle(); }}
                      style={[styles.offlineActionBtn, usingOfflineUri && styles.offlineActionBtnActive]}
                    >
                      <Text style={[styles.offlineActionBtnText, usingOfflineUri && { color: '#FFFFFF' }]}>
                        {usingOfflineUri ? 'Đang phát Offline' : 'Phát Offline'}
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable onPress={() => { void handleDownloadOffline(); }} style={styles.offlineActionBtn}>
                      <Download size={14} color={brandScale[600]} />
                      <Text style={styles.offlineActionBtnText}>Tải Offline</Text>
                    </Pressable>
                  )}
                </View>
              ) : null}
            </Card>
          ) : unitVideos.length > 0 && anyVideoHasUrl ? (
            <View style={styles.noVideoBanner}>
              <Text style={styles.noVideoBannerText}>
                Video này chưa gắn link - toàn bộ câu hỏi trắc nghiệm bên dưới đã được mở để bạn làm ngay.
              </Text>
            </View>
          ) : null}

          {/* Quick Quiz Card */}
          <Card style={styles.quizCard}>
            <View style={styles.quizCardHeader}>
              <View style={styles.inline}>
                <Gamepad2 size={18} color="#334155" />
                <Text style={styles.quizCardTitle}>Câu hỏi kiểm tra nhanh</Text>
              </View>
            </View>

            {questionsWithCheckpoints.length > 1 ? (
              <View style={styles.questionSelectorWrap}>
                {questionsWithCheckpoints.map((q, idx) => {
                  const unlocked = isQuestionUnlocked(q, idx);
                  const selected = activeQuestion?.id === q.id;
                  return (
                    <Pressable
                      key={q.id}
                      onPress={() => {
                        setActiveQuestionId(q.id);
                        setWrongState(null);
                        setRetryWaitSec(0);
                        setRetryDraftChoiceId('');
                      }}
                      accessibilityRole="button"
                      style={[
                        styles.questionPill,
                        selected
                          ? styles.questionPillActive
                          : q.confirmed
                            ? styles.questionPillDone
                            : unlocked
                              ? styles.questionPillOpen
                              : styles.questionPillLocked,
                      ]}
                    >
                      {q.confirmed ? (
                        <CheckCircle2 size={12} color={selected ? '#FFFFFF' : '#15803D'} />
                      ) : !unlocked ? (
                        <Lock size={12} color={selected ? '#FFFFFF' : '#94A3B8'} />
                      ) : null}
                      <Text
                        style={[
                          styles.questionPillText,
                          selected && { color: '#FFFFFF' },
                          !selected && q.confirmed && { color: '#15803D' },
                          !selected && !unlocked && { color: '#64748B' },
                        ]}
                      >
                        {`Câu ${idx + 1}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {!activeQuestion ? (
              <View style={styles.emptyQuizBox}>
                <Text style={styles.emptyQuizText}>Bài này chưa có câu hỏi kiểm tra nhanh.</Text>
              </View>
            ) : !activeUnlocked ? (() => {
              const watchedForGate = Math.max(maxWatchedSec, currentTime);
              const gateTargetSec = Math.max(0, Number(activeQuestion.atSec) || 0);
              const lockedProgressPct = gateTargetSec > 0
                ? Math.min(100, Math.max(4, Math.round((watchedForGate / gateTargetSec) * 100)))
                : 0;
              return (
                <View style={styles.lockedQuizBox}>
                  <CrystalPadlockSvg />
                  <Text style={styles.lockedQuizTitle}>
                    {`Xem video đến mốc ${formatClock(activeQuestion.atSec)} để mở Câu ${activeQuestionIndex + 1}`}
                  </Text>
                  <Text style={styles.lockedQuizSub}>
                    {`Đã xem ${formatClock(watchedForGate)} / ${formatClock(activeQuestion.atSec)} - xem tới đâu câu trắc nghiệm mở tới đó.`}
                  </Text>
                  <View style={styles.lockedQuizTrack}>
                    <View style={[styles.lockedQuizFill, { width: `${lockedProgressPct}%` }]} />
                  </View>
                  <Pressable
                    onPress={handleTogglePlayVideo}
                    style={styles.continueCtaBtn}
                    accessibilityRole="button"
                    accessibilityLabel={isVideoPlaying ? 'Tạm dừng video' : 'Phát video'}
                  >
                    {isVideoPlaying ? (
                      <Pause size={16} color="#FFFFFF" fill="#FFFFFF" />
                    ) : (
                      <Play size={16} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 1 }} />
                    )}
                    <Text style={styles.continueCtaText}>
                      {isVideoPlaying ? 'Đang phát video' : (videoStarted || watchedForGate > 0.5 ? 'Tạm dừng' : 'Bắt đầu xem video')}
                    </Text>
                  </Pressable>
                </View>
              );
            })() : (
              <View style={styles.quizBodyWrap}>
                <InlineQuizQuestionBody
                  question={activeQuestion}
                  submittingChoiceId={submittingChoiceId}
                  onPick={playPick}
                  completionBonusXp={completionBonusXp}
                  busy={submittingId === activeQuestion.id}
                  wrongState={wrongState}
                  retryWaitSec={retryWaitSec}
                  wrongAttemptSeq={wrongAttemptSeq}
                  retryDraftChoiceId={retryDraftChoiceId}
                  onPickRetryDraftChoice={setRetryDraftChoiceId}
                  onSubmitAnswer={(itemId, body, clickedChoiceId) => {
                    void submitAnswer(itemId, body, clickedChoiceId);
                  }}
                />
                {!(wrongState?.itemId === activeQuestion.id && !activeQuestion.confirmed) ? (
                  <Pressable
                    disabled={continueBlocked}
                    onPress={handleContinueAction}
                    style={[styles.continueCtaBtn, continueBlocked && styles.actionDisabled]}
                    accessibilityState={{ disabled: continueBlocked }}
                  >
                    <Text style={styles.continueCtaText}>{continueLabel}</Text>
                    {continueBlocked ? <Lock size={16} color="#FFFFFF" /> : <ArrowRight size={16} color="#FFFFFF" />}
                  </Pressable>
                ) : null}
              </View>
            )}
          </Card>

          {/* Summary Note Card */}
          {selectedContent ? (
            <Card style={styles.noteSectionCard}>
              <View style={styles.noteHeaderRow}>
                <Pressable
                  onPress={() => setContentExpanded((prev) => !prev)}
                  style={styles.noteHeaderTitleBtn}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: contentExpanded }}
                >
                  <NotebookPen size={18} color="#334155" />
                  <Text style={styles.quizCardTitle}>
                    {selectedVideoHasUrl ? 'Tóm tắt nội dung bài học' : 'Nội dung bài học'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setContentExpanded((prev) => !prev)}
                  style={styles.noteToggleBtn}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: contentExpanded }}
                >
                  <Text style={styles.noteToggleText}>{contentExpanded ? 'Thu gọn' : 'Xem nội dung'}</Text>
                  {contentExpanded ? (
                    <ChevronUp size={14} color="#334155" strokeWidth={2} />
                  ) : (
                    <ChevronDown size={14} color="#334155" strokeWidth={2} />
                  )}
                </Pressable>
              </View>
              {contentExpanded ? (
                <>
                  {unitContents.length > 1 ? (
                    <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subPillRow}>
                      {unitContents.map((c, idx) => {
                        const selected = c.id === selectedContent.id;
                        return (
                          <Pressable
                            key={c.id}
                            onPress={() => setSelectedContentId(c.id)}
                            style={[styles.subPill, selected && styles.subPillActive]}
                          >
                            <Text style={[styles.subPillText, selected && styles.subPillTextActive]}>
                              {c.title || `Nội dung ${idx + 1}`}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  ) : null}
                  <View style={styles.noteCard}>
                    {selectedContent.title ? <Text style={styles.noteTitle}>{selectedContent.title}</Text> : null}
                    <RenderHtml
                      contentWidth={contentWidth}
                      source={lessonHtmlSource}
                      baseStyle={lessonHtmlBaseStyle}
                      tagsStyles={lessonHtmlTags}
                    />
                  </View>
                </>
              ) : null}
            </Card>
          ) : null}

          {/* Exercise Download Card */}
          {unitExercises.length > 0 ? (
            <Card style={styles.noteSectionCard}>
              <View style={styles.inline}>
                <ClipboardList size={18} color="#334155" />
                <Text style={styles.quizCardTitle}>Bài tập thực hành ({unitExercises.length})</Text>
              </View>
              {unitExercises.map((exercise, exIdx) => (
                <View key={exercise.id || exIdx} style={styles.exerciseBlock}>
                  <Text style={styles.noteTitle}>{exercise.title || `Bài tập ${exIdx + 1}`}</Text>
                  {exercise.description ? (
                    <Text style={styles.exerciseDesc}>{exercise.description}</Text>
                  ) : null}
                  <View style={contentWidth >= 520 ? styles.exerciseSplitRow : styles.exerciseSplitCol}>
                    {MOBILE_EXERCISE_COLUMNS.map((col) => {
                      const files = exercise[col.field] || [];
                      const isSample = col.tone === 'sample';
                      return (
                        <View
                          key={col.field}
                          style={[
                            styles.exerciseColBox,
                            contentWidth >= 520 ? { flex: 1 } : null,
                            isSample ? styles.exerciseColSample : styles.exerciseColWork,
                          ]}
                        >
                          <View style={[styles.exerciseBadge, isSample ? styles.exerciseBadgeSample : styles.exerciseBadgeWork]}>
                            <Text style={[styles.exerciseBadgeText, isSample ? styles.exerciseBadgeTextSample : styles.exerciseBadgeTextWork]}>
                              {col.label} ({files.length})
                            </Text>
                          </View>
                          <Text style={styles.exerciseColHint}>{col.hint}</Text>
                          {files.length === 0 ? (
                            <Text style={styles.exerciseEmptyText}>{col.empty}</Text>
                          ) : (
                            files.map((file, fIdx) => {
                              const fileName = file.name || `${col.label} ${fIdx + 1}`;
                              const isExternal = isExternalExerciseLink(file.url);
                              const actionColor = isSample ? '#0369A1' : brandScale[600];
                              return (
                                <View key={file.id || fIdx} style={styles.exerciseFileRow}>
                                  <View style={styles.exerciseFileInfo}>
                                    {isExternal ? (
                                      <Link2 size={14} color="#0284C7" />
                                    ) : (
                                      <FileText size={14} color="#475569" />
                                    )}
                                    <Text numberOfLines={1} style={styles.exerciseFileName}>{fileName}</Text>
                                  </View>
                                  <Pressable
                                    onPress={() => {
                                      const targetUrl = isExternal
                                        ? String(file.url || '').trim()
                                        : buildExerciseDownloadUrl(file.url, fileName);
                                      if (!targetUrl) {
                                        Alert.alert(isExternal ? 'Không có đường dẫn link' : 'Không có đường dẫn tệp');
                                        return;
                                      }
                                      void openExerciseAttachment(targetUrl, { isExternal, fileName }).catch(() => {
                                        Alert.alert(isExternal ? 'Không mở được link' : 'Không mở được tệp', 'Vui lòng thử lại sau.');
                                      });
                                    }}
                                    style={[styles.exerciseDlBtn, isSample ? styles.exerciseDlBtnSample : styles.exerciseDlBtnWork]}
                                  >
                                    {isExternal ? (
                                      <ExternalLink size={14} color={actionColor} />
                                    ) : (
                                      <Download size={14} color={actionColor} />
                                    )}
                                    <Text style={[styles.exerciseDlText, isSample ? styles.exerciseDlTextSample : styles.exerciseDlTextWork]}>
                                      {isExternal ? 'Mở link' : 'Tải xuống'}
                                    </Text>
                                  </Pressable>
                                </View>
                              );
                            })
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </Card>
          ) : null}

              </View>
            </ScrollView>
          ) : null}

          {/* 3. Fixed Bottom Navigation Footer (stays visible while scrolling) */}
          <View
            style={[
              styles.lessonFooterBar,
              { paddingBottom: Math.max(insets.bottom, 10) },
            ]}
          >
            <View style={[styles.lessonFooterInner, isWideLesson && styles.lessonFooterInnerWide]}>
              <Pressable
                disabled={!canGoPrevUnit}
                onPress={() => { if (canGoPrevUnit && prevUnit) void openUnitDetail(prevUnit); }}
                style={[styles.footerPrevBtn, !canGoPrevUnit && styles.actionDisabled]}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canGoPrevUnit }}
                accessibilityLabel={prevFooterLabel}
              >
                <ArrowLeft size={16} color={canGoPrevUnit ? '#334155' : '#94A3B8'} />
                <Text
                  numberOfLines={1}
                  style={[styles.footerPrevText, !canGoPrevUnit && styles.footerPrevTextDisabled]}
                >
                  {prevFooterLabel}
                </Text>
              </Pressable>
              <Pressable
                disabled={!canGoNextUnit}
                onPress={() => {
                  if (!canGoNextUnit) return;
                  if (nextUnit) void openUnitDetail(nextUnit);
                  else closeLessonToList();
                }}
                style={[styles.footerNextBtn, !canGoNextUnit && styles.actionDisabled]}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canGoNextUnit }}
                accessibilityLabel={canGoNextUnit ? nextFooterLabel : `${nextFooterLabel} (Đang khóa)`}
              >
                <Text numberOfLines={1} style={styles.footerNextText}>{nextFooterLabel}</Text>
                {canGoNextUnit ? (
                  <ArrowRight size={16} color="#FFFFFF" />
                ) : (
                  <Lock size={14} color="#FFFFFF" strokeWidth={2} />
                )}
              </Pressable>
            </View>
          </View>

          {/* Out-of-XP overlay inside lesson modal (avoids nested Modal glitches on iOS) */}
          {lessonSummary ? (
            <PracticeFinishOverlay
              visible
              inlineOverlay
              summary={lessonSummary}
              play={playSound}
              onDismiss={() => setLessonSummary(null)}
              onContinue={() => {
                setLessonSummary(null);
                goToNextUnit();
              }}
            />
          ) : null}
          {outOfXpModalOpen && !isVideoFullscreen ? (
            <View style={[styles.modalBackdrop, StyleSheet.absoluteFill, { zIndex: 90 }]}>
              {renderOutOfXpBody()}
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Offline Video Player Modal */}
      <Modal
        visible={Boolean(offlinePlayer)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          const uri = offlinePlayer?.uri;
          setOfflinePlayer(null);
          if (uri) void releaseOfflinePlaybackUri(uri);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.offlineModalCard}>
            <View style={styles.offlineModalHeader}>
              <Text style={styles.offlineModalTitle} numberOfLines={1}>{offlinePlayer?.record.title || 'Video offline'}</Text>
              <Pressable onPress={() => {
                const uri = offlinePlayer?.uri;
                setOfflinePlayer(null);
                if (uri) void releaseOfflinePlaybackUri(uri);
              }}>
                <X size={20} color="#0F172A" />
              </Pressable>
            </View>
            {offlinePlayer ? (
              <View style={styles.videoFrame}>
                <VideoPlayerFrame
                  videoUrl={offlinePlayer.uri}
                  embeddedUrl=""
                  title={offlinePlayer.record.title}
                  lessonId={`offline-${offlinePlayer.record.lessonKey}`}
                  antiSeekEnabled={offlinePlayer.record.antiSeekEnabled}
                  done
                  onProgress={() => { }}
                  onWatched={async () => true}
                />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = createThemedStyles(() => StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  embeddedWrap: { gap: spacing.md },
  screenContent: { gap: spacing.md, backgroundColor: '#F8FAFC', paddingBottom: spacing.xl },
  bannerCard: { gap: 4, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', padding: spacing.md, borderRadius: 18 },
  bannerTitle: { color: '#0F172A', fontSize: 15, fontWeight: '900' },
  bannerSub: { color: '#475569', fontSize: 12, fontWeight: '600', lineHeight: 17 },

  subjectCarouselWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  subjectStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  subjectArrowBtn: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  subjectArrowBtnHover: {
    borderColor: brandScale[600],
    backgroundColor: '#FEF2F2',
  },
  subjectArrowLeft: { left: 4 },
  subjectArrowRight: { right: 4 },
  subjectChip: {
    minWidth: 156,
    maxWidth: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
  },
  subjectChipIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  subjectChipBody: { flex: 1, minWidth: 0 },
  subjectChipName: { color: '#0F172A', fontSize: 13, fontWeight: '900' },
  subjectChipMeta: { color: '#64748B', fontSize: 11, fontWeight: '700', marginTop: 1 },

  unitListCard: { borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', padding: 0, overflow: 'hidden' },
  unitListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
  },
  unitListSubjectTitle: { color: '#0F172A', fontSize: 17, fontWeight: '900' },
  unitCountBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F1F5F9' },
  unitCountBadgeText: { color: '#334155', fontSize: 11.5, fontWeight: '900' },
  unitRowsWrap: { width: '100%' },
  unitRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: spacing.md, paddingVertical: 14 },
  unitRowLocked: { opacity: 0.58, backgroundColor: '#F8FAFC' },
  unitRowBorder: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  unitRowMain: { flex: 1, minWidth: 0, gap: 6 },
  unitRowTitle: { color: '#0F172A', fontSize: 14.5, fontWeight: '900' },
  unitRowMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  unitMetaBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: '#F1F5F9' },
  unitMetaBadgeText: { color: '#475569', fontSize: 11, fontWeight: '700' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  statusPillDone: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  statusPillProgress: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  statusPillIdle: { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  unitActionBtnPrimary: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: brandScale[600] },
  unitActionBtnPrimaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  unitActionBtnOutline: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  unitActionBtnOutlineText: { color: '#334155', fontSize: 12, fontWeight: '800' },
  unitActionBtnLocked: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F1F5F9' },
  unitActionBtnLockedText: { color: '#64748B', fontSize: 12, fontWeight: '800' },

  lessonModalRoot: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  lessonHeaderOuter: {
    paddingHorizontal: 10,
    paddingBottom: 6,
    zIndex: 10,
  },
  lessonHeaderPill: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  lessonHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  lessonHeaderCopy: {
    minWidth: 0,
    flex: 1,
  },
  lessonHeaderProgressText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    fontVariant: ['tabular-nums'],
  },
  lessonModalScroll: {
    flex: 1,
  },
  lessonModalScrollContent: {
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 18,
  },
  lessonModalScrollContentWide: {
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  lessonWrap: { gap: spacing.md },
  lessonHeaderCard: { gap: 10, padding: spacing.md, borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  lessonHeaderTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lessonBackBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  lessonSubjectEyebrow: { color: '#475569', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  lessonUnitTitle: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
  xpHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  xpDeltaPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  xpDeltaPos: { backgroundColor: '#DCFCE7' },
  xpDeltaNeg: { backgroundColor: '#FFE4E6' },
  xpDeltaText: { fontSize: 11, fontWeight: '900' },
  xpWalletPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  xpWalletActive: { backgroundColor: brandScale[600] },
  xpWalletReview: { backgroundColor: '#475569' },
  xpWalletEmpty: { backgroundColor: '#E11D48' },
  xpWalletText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  lessonProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lessonProgressTrack: { flex: 1, height: 8, borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  lessonProgressFill: { height: '100%', borderRadius: 999, backgroundColor: brandScale[600] },
  lessonProgressLabel: { color: '#475569', fontSize: 12, fontWeight: '800' },

  subPillRow: { flexDirection: 'row', gap: 8 },
  subPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  subPillActive: { borderColor: brandScale[600], backgroundColor: '#FEF2F2' },
  subPillText: { color: '#334155', fontSize: 12, fontWeight: '800' },
  subPillTextActive: { color: brandScale[700] },
  videoCountChip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#F1F5F9' },
  videoCountChipActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  videoCountChipText: { color: '#334155', fontSize: 10.5, fontWeight: '900' },

  videoCard: { gap: 12, padding: spacing.md, borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  videoFrame: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: 16, backgroundColor: '#0B1623' },
  videoStartOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, gap: 10, backgroundColor: '#0A1420' },
  videoOverlayTitle: { color: 'rgba(255,255,255,0.92)', fontSize: 13.5, fontWeight: '800', textAlign: 'center' },

  checkpointBarWrap: { gap: 6 },
  checkpointBarTitle: { color: '#334155', fontSize: 12, fontWeight: '800' },
  checkpointPinRow: { flexDirection: 'row', gap: 8 },
  checkpointPin: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  checkpointPinActive: { borderColor: brandScale[600], backgroundColor: brandScale[600] },
  checkpointPinDone: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  checkpointPinOpen: { borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  checkpointPinLocked: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  checkpointPinText: { color: '#334155', fontSize: 11.5, fontWeight: '800' },

  noVideoBanner: { padding: spacing.md, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  noVideoBannerText: { color: '#334155', fontSize: 13, fontWeight: '700', lineHeight: 19 },

  quizCard: { gap: 12, padding: spacing.md, borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  quizCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  quizCardTitle: { color: '#0F172A', fontSize: 15.5, fontWeight: '900' },
  milestoneChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  milestoneChipText: { color: '#334155', fontSize: 11, fontWeight: '900' },
  questionSelectorWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 12,
  },
  questionPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  questionPillActive: { borderColor: brandScale[600], backgroundColor: brandScale[600] },
  questionPillDone: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  questionPillOpen: { borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  questionPillLocked: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  questionPillText: { color: '#334155', fontSize: 11.5, fontWeight: '800' },

  emptyQuizBox: { padding: spacing.lg, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CBD5E1', backgroundColor: '#F8FAFC', alignItems: 'center' },
  emptyQuizText: { color: '#64748B', fontSize: 13, fontWeight: '600' },
  lockedQuizBox: { gap: 10, alignItems: 'center', padding: 20, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  lockedIconCircle: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  lockedQuizTitle: { color: '#0F172A', fontSize: 15, fontWeight: '800', textAlign: 'center' },
  lockedQuizSub: { color: '#64748B', fontSize: 12.5, fontWeight: '500', textAlign: 'center', lineHeight: 18 },
  lockedQuizTrack: { width: '100%', height: 8, borderRadius: 999, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', overflow: 'hidden', padding: 1 },
  lockedQuizFill: { height: '100%', borderRadius: 999, backgroundColor: brandScale[600] },
  quizBodyWrap: { gap: 14 },
  quizInnerWrap: { gap: 12 },
  questionPrompt: { color: '#0F172A', fontSize: 15, fontWeight: '800', lineHeight: 22 },
  questionPromptCompact: { color: '#0F172A', fontSize: 14.5, fontWeight: '800', lineHeight: 21 },
  questionMediaImage: { width: '100%', height: 180, borderRadius: 12, backgroundColor: '#F8FAFC' },
  questionImageWrap: { position: 'relative', width: '100%', height: 200, borderRadius: 12, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  questionImage: { width: '100%', height: '100%' },
  hotspotRegionBox: { position: 'absolute', borderWidth: 2, borderColor: '#E2E8F0', backgroundColor: 'rgba(34, 197, 94,0.2)' },
  hotspotDot: { position: 'absolute', width: 14, height: 14, marginLeft: -7, marginTop: -7, borderRadius: 7, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: brandScale[600] },

  optionList: { gap: 8 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 14, borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  optionRowSelected: { borderColor: '#0EA5E9', backgroundColor: '#F0F9FF' },
  optionRowWrong: { borderColor: '#FB7185', backgroundColor: '#FFF1F2' },
  optionRowCorrect: { borderColor: '#22C55E', backgroundColor: '#F0FDF4' },
  optionLetter: { color: '#334155', fontSize: 13.5, fontWeight: '900' },
  optionText: { flex: 1, color: '#1E293B', fontSize: 13.5, fontWeight: '700', lineHeight: 19 },
  optionTextSelected: { color: '#0C4A6E' },
  optionTextCorrect: { color: '#166534' },
  optionCheckCircle: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#22C55E', alignItems: 'center', justifyContent: 'center' },

  writtenInput: { minHeight: 84, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', color: '#0F172A', textAlignVertical: 'top' },
  matchConfirmedRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  matchBlock: { gap: 6 },
  matchLeftLabel: { color: '#0F172A', fontSize: 13, fontWeight: '800' },
  matchArrowText: { color: '#334155', fontSize: 13, fontWeight: '800' },
  dragRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  dragNumCircle: { width: 22, height: 22, borderRadius: 11, backgroundColor: brandScale[600], alignItems: 'center', justifyContent: 'center' },
  dragNumCircleText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' },
  dragText: { flex: 1, color: '#1E293B', fontSize: 13, fontWeight: '700' },
  dragControls: { flexDirection: 'row', gap: 8 },
  dragMoveBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sortCardRow: { gap: 8, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  sortCardLabel: { color: '#0F172A', fontSize: 13.5, fontWeight: '800' },
  sortGroupBox: { gap: 8, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  sortGroupTitle: { color: '#334155', fontSize: 13, fontWeight: '900' },
  sortChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sortGroupPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  sortGroupPillActive: { borderColor: brandScale[600], backgroundColor: brandScale[600] },
  sortGroupPillText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  sortGroupPillTextActive: { color: '#FFFFFF' },
  checkBtn: { alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 12, backgroundColor: brandScale[600] },
  checkBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },

  mascotFeedbackGood: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 14, borderWidth: 1, borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  mascotFeedbackGoodText: { flex: 1, color: '#166534', fontSize: 12.5, fontWeight: '800', lineHeight: 18 },
  mascotFeedbackBad: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 14, borderWidth: 1, borderColor: '#FECDD3', backgroundColor: '#FFF1F2' },
  mascotFeedbackBadText: { color: '#9F1239', fontSize: 12.5, fontWeight: '800', lineHeight: 18 },
  hintWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  hintInlineText: { flex: 1, color: '#92400E', fontSize: 11.5, fontWeight: '700', marginTop: 2 },

  continueCtaBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 999, backgroundColor: brandScale[600] },
  continueCtaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },

  noteSectionCard: { gap: 10, padding: spacing.md, borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  noteHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  noteHeaderTitleBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  noteToggleBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  noteToggleText: { color: '#0F172A', fontSize: 12, fontWeight: '800' },
  noteCard: { gap: spacing.sm, padding: spacing.sm, borderRadius: 14, backgroundColor: '#FFFFFF' },
  noteTitle: { color: '#0F172A', fontSize: 15, fontWeight: '900' },

  exerciseBlock: { gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  exerciseDesc: { color: '#475569', fontSize: 12.5, lineHeight: 18 },
  exerciseSplitRow: { flexDirection: 'row', gap: 10 },
  exerciseSplitCol: { flexDirection: 'column', gap: 10 },
  exerciseColBox: { gap: 6, padding: 10, borderRadius: 12, borderWidth: 1 },
  exerciseColSample: { borderColor: '#BAE6FD', backgroundColor: '#F0F9FF' },
  exerciseColWork: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  exerciseBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  exerciseBadgeSample: { backgroundColor: '#E0F2FE' },
  exerciseBadgeWork: { backgroundColor: '#F1F5F9' },
  exerciseBadgeText: { fontSize: 11.5, fontWeight: '700' },
  exerciseBadgeTextSample: { color: '#0369A1' },
  exerciseBadgeTextWork: { color: '#334155' },
  exerciseColHint: { color: '#475569', fontSize: 11, fontWeight: '600' },
  exerciseEmptyText: { color: '#64748B', fontSize: 11.5, fontStyle: 'italic', paddingVertical: 4 },
  exerciseFileRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  exerciseFileInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  exerciseFileName: { flex: 1, color: '#1E293B', fontSize: 12, fontWeight: '700' },
  exerciseDlBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, borderWidth: 1, backgroundColor: '#FFFFFF' },
  exerciseDlBtnSample: { borderColor: '#7DD3FC' },
  exerciseDlBtnWork: { borderColor: '#CBD5E1' },
  exerciseDlText: { fontSize: 11.5, fontWeight: '700' },
  exerciseDlTextSample: { color: '#0369A1' },
  exerciseDlTextWork: { color: '#334155' },

  lessonFooterBar: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingTop: 10,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
    elevation: 6,
  },
  lessonFooterInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    width: '100%',
  },
  lessonFooterInnerWide: {
    maxWidth: 1200,
    alignSelf: 'center',
  },
  lessonFooterNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  footerPrevBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', flexShrink: 1 },
  footerPrevText: { color: '#334155', fontSize: 13, fontWeight: '800' },
  footerPrevTextDisabled: { color: '#64748B' },
  footerNextBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: brandScale[600], flexShrink: 0 },
  footerNextText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  fullscreenOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 80,
    ...(Platform.OS === 'android' ? { elevation: 80 } : null),
    backgroundColor: 'rgba(15,23,42,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  fullscreenQuizModalCard: { width: '100%', maxWidth: 520, borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', padding: spacing.md, gap: 12 },
  fullscreenQuizModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', paddingBottom: 10 },
  fullscreenQuizModalTitle: { color: '#0F172A', fontSize: 13.5, fontWeight: '900' },
  xpMiniBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  xpMiniBadgeAmber: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  xpMiniBadgeRose: { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' },
  xpMiniBadgeText: { fontSize: 11, fontWeight: '900' },

  outOfXpCard: { width: '100%', maxWidth: 400, alignItems: 'center', gap: 12, padding: spacing.lg, borderRadius: 24, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFFFF' },
  outOfXpTitle: { color: '#0F172A', fontSize: 17, fontWeight: '900', textAlign: 'center' },
  outOfXpDesc: { color: '#475569', fontSize: 13.5, fontWeight: '600', textAlign: 'center', lineHeight: 20 },
  outOfXpActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  outOfXpPrimaryBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 12, backgroundColor: brandScale[600] },
  outOfXpPrimaryText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
  outOfXpSecondaryBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  outOfXpSecondaryText: { color: '#334155', fontSize: 13.5, fontWeight: '800' },

  actionDisabled: { opacity: 0.45 },
  errorText: { color: colors.red, fontSize: typography.small },
  cardTitle: { color: colors.ink, fontSize: typography.body, fontWeight: '800' },
  offlineCatalogCard: { gap: spacing.xs, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  offlineCatalogHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  offlineCatalogTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  offlineSandboxPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  offlineSandboxPillText: { color: '#334155', fontSize: 10, fontWeight: '700' },
  offlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  offlineRowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  offlineRowTitle: { color: '#0F172A', fontSize: typography.small, fontWeight: '700' },
  offlineRowSub: { color: '#64748B', fontSize: typography.micro, fontWeight: '600' },
  offlineTrashButton: { width: 40, height: 40, borderRadius: 999, backgroundColor: '#FEE2E2', alignItems: 'center', justifyContent: 'center' },
  offlineLessonCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  offlineLessonText: { flex: 1, color: '#334155', fontSize: 12, fontWeight: '700' },
  offlineActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  offlineActionBtnActive: { backgroundColor: brandScale[600], borderColor: brandScale[600] },
  offlineActionBtnText: { color: '#334155', fontSize: 11.5, fontWeight: '700' },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(15,23,42,0.6)', padding: spacing.md },
  offlineModalCard: { width: '100%', maxWidth: 640, borderRadius: 18, backgroundColor: '#FFFFFF', padding: spacing.md, gap: spacing.sm },
  offlineModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  offlineModalTitle: { flex: 1, color: '#0F172A', fontSize: 15, fontWeight: '900' },
}));
