import { brandScale } from '../../theme/tokens';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  DeviceEventEmitter,
  Image,
  Linking,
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
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, {
  Circle as SvgCircle,
  Defs,
  Ellipse,
  LinearGradient,
  Path as SvgPath,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Download,
  ExternalLink,
  FilePenLine,
  Gamepad2,
  HelpCircle,
  Image as ImageIcon,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
  UserRound,
} from 'lucide-react-native';
import {
  DAILY_PRACTICE_STATS_EVENT,
  dailyPracticeApi,
  emitDailyPracticeStats,
  type DpDifficulty,
  type DpLevelFile,
  type DpLevelSectionConfig,
  type DpPathNode,
  type DpPathStep,
  type DpPathUnit,
  type DpPathVideo,
  type DpSectionKey,
  type DpSectionLockMode,
  type DpUnitVideos,
} from '../../services/dailyPracticeApi';
import { resolveMobileProtectedUrl } from '../../services/apiClient';
import { embeddedVideoUrl, isDirectVideoUrl, playableVideoUrl } from '../../utils/videoSource';
import { saveLastStudySession } from '../../utils/resumeLearning';
import { noteStudyMediaProgress } from '../../services/studyActivity';
import { VideoPlayerFrame, type VideoPlayerApi, type VideoPlayerProgress } from '../../screens/VideoPlayerFrame';
import type { VideoCheckpointPin } from './MobileLmsPlayerChrome';
import { DropletExercisesPanel } from './DropletExercisesPanel';
import { QuizCorrectBurstOverlay } from './QuizCorrectBurstOverlay';
import { GiaSuTinHoc24hMascotAvatar } from './GiaSuTinHoc24hMascotAvatar';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewCard } from '../giasutinhoc24h/DewCard';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import { DewWaterOrb } from '../giasutinhoc24h/DewWaterOrb';
import type { GameSound } from './useGameSounds';
import {
  findTriggeredVideoCheck,
  sortVideoChecksAsc,
  videoCheckKey,
} from '../../../../shared/dailyPractice/videoCheckpointPlayback.mjs';

const VIDEO_CHECK_ANSWER_XP = 5;
const FALLBACK_DEMO_DURATION = 23;
/** Thời gian đọc tối thiểu để tính xong bài chỉ có chữ/tệp. */
const READING_LESSON_MIN_MS = 5000;
const DEFAULT_SECTION_ORDER: DpSectionKey[] = ['content', 'file', 'video', 'practice'];
const DIFFICULTY_LABELS: Array<{ key: DpDifficulty; label: string }> = [
  { key: 'easy', label: 'Dễ' },
  { key: 'medium', label: 'Vừa' },
  { key: 'hard', label: 'Khó' },
];
const FALLBACK_DEFAULT_STEPS = [
  'Mở menu Start bằng cách bấm biểu tượng Windows ở góc dưới màn hình.',
  'Nhấp đúp chuột trái vào biểu tượng để mở ứng dụng hoặc thư mục.',
];

type WorkspaceCheckpoint = {
  id: string;
  atSec: number;
  kind: string;
  prompt: string;
  choices: string[];
  correctIndex?: number;
  reviewChoiceIndex?: number;
  hint?: string;
  passed?: boolean;
  isLocalFallback?: boolean;
  timingPending?: boolean;
};

function buildProgressStorageKey(userId: string, unitId: string, nodeKey: string) {
  return `dew_video_lesson_progress:${userId || 'guest'}:${unitId}:${nodeKey || 'study'}`;
}

function formatClock(sec: number) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function isExternalMediaLink(rawUrl: string) {
  const trimmed = String(rawUrl || '').trim();
  return /^https?:\/\//i.test(trimmed) && !/\/uploads\//i.test(trimmed);
}

function buildMediaDownloadUrl(rawUrl: string, displayName?: string) {
  if (isExternalMediaLink(rawUrl)) return String(rawUrl || '').trim();
  const base = resolveMobileProtectedUrl(rawUrl);
  if (!base) return '';
  const params: string[] = [];
  if (base.includes('/uploads/')) params.push('download=1');
  const cleanName = String(displayName || '').trim();
  if (cleanName) params.push(`downloadAs=${encodeURIComponent(cleanName)}`);
  if (!params.length) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${params.join('&')}`;
}

function normalizeSectionLocks(raw?: Partial<Record<DpSectionKey, DpSectionLockMode>> | null): Record<DpSectionKey, DpSectionLockMode> {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = {} as Record<DpSectionKey, DpSectionLockMode>;
  for (const key of DEFAULT_SECTION_ORDER) {
    const val = String(src[key] || '').trim();
    out[key] = (val === 'auto' || val === 'unlocked' || val === 'locked') ? val : 'auto';
  }
  return out;
}

function normalizeConfig(node: DpPathNode | null, diff: DpDifficulty): DpLevelSectionConfig {
  const cfg = node?.levelConfigs?.[diff];
  if (cfg) {
    const order = (Array.isArray(cfg.sectionOrder) ? cfg.sectionOrder : DEFAULT_SECTION_ORDER)
      .filter((k): k is DpSectionKey => DEFAULT_SECTION_ORDER.includes(k));
    for (const k of DEFAULT_SECTION_ORDER) {
      if (!order.includes(k)) order.push(k);
    }
    return {
      sectionOrder: order,
      hiddenSections: Array.isArray(cfg.hiddenSections) ? cfg.hiddenSections : [],
      sequentialSections: cfg.sequentialSections !== false,
      sectionLocks: normalizeSectionLocks(cfg.sectionLocks),
      content: cfg.content || { title: '', description: '', body: '' },
      files: Array.isArray(cfg.files) ? cfg.files : [],
      video: cfg.video || { title: '', url: '', antiSeek: true, checks: [] },
      practice: cfg.practice || { title: '', description: '', video: { title: '', url: '', antiSeek: true, checks: [] } },
    };
  }
  const legacy = (diff === 'easy' ? node?.levels?.[0] : null) as (DpPathStep & { fileUrl?: string; fileName?: string }) | null;
  const legacyVid = (legacy?.videos?.[0] ?? null) as (DpPathVideo & { fileUrl?: string; fileName?: string }) | null;
  const legacyFileUrl = legacy?.fileUrl || legacyVid?.fileUrl || '';
  const legacyFileName = legacy?.fileName || legacyVid?.fileName || 'Tài liệu đính kèm';
  return {
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    hiddenSections: [],
    sequentialSections: true,
    sectionLocks: normalizeSectionLocks(null),
    content: { title: legacy?.title || '', description: '', body: legacy?.content || legacyVid?.content || '' },
    files: legacyFileUrl
      ? [{ id: 'legacy-file', title: legacyFileName, url: legacyFileUrl, name: legacyFileName }]
      : [],
    video: {
      id: legacyVid?.id || '',
      title: legacyVid?.title || '',
      url: legacyVid?.url || '',
      antiSeek: legacyVid?.antiSeek !== false,
      checks: legacyVid?.checks || [],
    },
    practice: { title: '', description: '' },
  };
}

function parseQuickSteps(rawBody?: string): string[] {
  const text = String(rawBody || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();

  if (!text) return FALLBACK_DEFAULT_STEPS;

  const lines = text
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim())
    .filter(Boolean);

  return lines.length > 0 ? lines : FALLBACK_DEFAULT_STEPS;
}

function buildFallbackCheckpoints(durationSec: number, timingPending = false): WorkspaceCheckpoint[] {
  const dur = timingPending ? 0 : Math.max(FALLBACK_DEMO_DURATION, Math.round(Number(durationSec) || FALLBACK_DEMO_DURATION));
  const at1 = timingPending ? 0 : (dur <= 30 ? 6 : Math.max(6, Math.round(dur * 0.25)));
  const at2 = timingPending ? 0 : (dur <= 30 ? 15 : Math.max(at1 + 5, Math.round(dur * 0.65)));
  const at3 = timingPending ? 0 : (dur <= 30 ? 21 : Math.max(at2 + 5, Math.round(dur * 0.9)));

  return [
    {
      id: 'local-check-1',
      atSec: at1,
      kind: 'choice',
      prompt: 'Để mở menu Start nhanh trên Windows, em nhấn hoặc bấm vào đâu?',
      choices: [
        'Biểu tượng Windows ở góc dưới thanh Taskbar',
        'Nhấp chuột phải vào màn hình Desktop',
        'Nhấn nút nguồn trên màn hình',
        'Kéo thả vào thùng rác Recycle Bin',
      ],
      correctIndex: 0,
      hint: 'Biểu tượng 4 ô vuông xanh ở thanh Taskbar dưới cùng chính là nút Start.',
      isLocalFallback: true,
      timingPending,
    },
    {
      id: 'local-check-2',
      atSec: at2,
      kind: 'choice',
      prompt: 'Thao tác nào dùng để mở một ứng dụng hoặc thư mục trên Desktop?',
      choices: [
        'Nhấp đơn chuột phải vào biểu tượng',
        'Nhấp đúp chuột trái (2 lần liên tiếp) vào biểu tượng',
        'Di chuột ngang qua biểu tượng',
        'Nhấn giữ phím Space trên bàn phím',
      ],
      correctIndex: 1,
      hint: 'Trên Desktop Windows, em cần nhấp đúp chuột trái (double-click) để mở nhanh.',
      isLocalFallback: true,
      timingPending,
    },
    {
      id: 'local-check-3',
      atSec: at3,
      kind: 'choice',
      prompt: 'Sau khi hoàn tất xem bài giảng và thử thao tác mẫu, bước tiếp theo tốt nhất là gì?',
      choices: [
        'Tắt máy tính ngay lập tức',
        'Xóa toàn bộ thư mục trên màn hình',
        'Chuyển sang Vòng 2: Luyện tập để thực hành ghi nhớ',
        'Không làm gì thêm',
      ],
      correctIndex: 2,
      hint: 'Hoàn thành Vòng 1 sẽ mở khóa Vòng 2: Luyện tập giúp em củng cố kiến thức.',
      isLocalFallback: true,
      timingPending,
    },
  ];
}

export function CrystalPadlockSvg() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const shackleId = `dewLockShackle_${uid}`;
  const bodyId = `dewLockBody_${uid}`;
  const glossId = `dewLockGloss_${uid}`;
  const holeId = `dewLockHole_${uid}`;
  return (
    <Svg width={72} height={80} viewBox="0 0 96 108" fill="none" pointerEvents="none">
      <Defs>
        <LinearGradient id={shackleId} x1="28" y1="10" x2="68" y2="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#F8FAFC" />
          <Stop offset="50%" stopColor="#CBD5E1" />
          <Stop offset="100%" stopColor="#E2E8F0" />
        </LinearGradient>
        <LinearGradient id={bodyId} x1="18" y1="38" x2="78" y2="96" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.96} />
          <Stop offset="45%" stopColor="#F1F5F9" stopOpacity={0.88} />
          <Stop offset="100%" stopColor="#E2E8F0" stopOpacity={0.92} />
        </LinearGradient>
        <RadialGradient id={glossId} cx="35%" cy="28%" r="55%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.95} />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={holeId} x1="48" y1="54" x2="48" y2="79" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor={brandScale[600]} />
          <Stop offset="100%" stopColor={brandScale[700]} />
        </LinearGradient>
      </Defs>
      <SvgPath
        d="M31 44V30C31 19.5066 38.6112 11 48 11C57.3888 11 65 19.5066 65 30V44"
        stroke={`url(#${shackleId})`}
        strokeWidth={9.5}
        strokeLinecap="round"
      />
      <SvgPath
        d="M33 42V30C33 20.8 39.7 13.5 48 13.5C56.3 13.5 63 20.8 63 30V42"
        stroke="#FFFFFF"
        strokeOpacity={0.72}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <SvgCircle cx="48" cy="65" r="28" fill={`url(#${bodyId})`} stroke="#FFFFFF" strokeWidth={3} />
      <SvgCircle cx="48" cy="65" r="27" fill={`url(#${glossId})`} />
      <SvgCircle cx="48" cy="61" r="6" fill={`url(#${holeId})`} />
      <SvgPath d="M44.6 64.5H51.4L53 76.5C53 77.6 52.1 78.5 51 78.5H45C43.9 78.5 43 77.6 43 76.5L44.6 64.5Z" fill={`url(#${holeId})`} />
      <Ellipse cx="36" cy="51" rx="7" ry="4" transform="rotate(-28 36 51)" fill="#FFFFFF" fillOpacity={0.78} />
    </Svg>
  );
}

function stageFooterLabel(target: DpPathNode | null | undefined, dir: 'prev' | 'next'): string {
  if (!target) return dir === 'prev' ? 'Bài trước' : 'Về lộ trình';
  const raw = String(target.label || '').trim();
  if (/kiểm tra|thi|test/i.test(raw)) {
    return dir === 'prev' ? 'Kiểm tra trước' : 'Tiếp tục kiểm tra';
  }
  if (
    target.kind === 'quiz'
    || (Boolean(target.hasExercises) && !target.hasStudyContent)
    || ['clipboard', 'gamepad', 'target', 'trophy'].includes(String(target.icon || ''))
    || /luyện tập|thực hành|bài tập|ôn tập/i.test(raw)
  ) {
    return dir === 'prev' ? 'Luyện tập trước' : 'Tiếp tục luyện tập';
  }
  return dir === 'prev' ? 'Bài trước' : 'Tiếp tục bài học';
}

export type VideoLessonWorkspaceProps = {
  visible: boolean;
  topicName?: string;
  topicId?: string;
  userId?: string;
  unit: DpPathUnit | null;
  node: DpPathNode | null;
  prevNode?: DpPathNode | null;
  nextNode?: DpPathNode | null;
  initialDifficulty?: DpDifficulty | null;
  initialAtSec?: number;
  xpTotal?: number | null;
  play?: (s: GameSound) => void;
  onClose: () => void;
  onProgressChanged?: () => void | Promise<void>;
  onGoPrevStage?: () => void | Promise<void>;
  onStartNextStage?: () => void | Promise<void>;
  onBuyXp?: () => void;
};

/**
 * Màn hình học bài Giọt Nước 3D (đồng bộ 100% Web VideoLessonWorkspace.jsx):
 * Header tiến độ + XP, Video hướng dẫn gắn mốc câu hỏi, Tóm tắt nội dung bài học + Tải file bài tập,
 * Câu hỏi kiểm tra nhanh (+5 XP/câu) và DropletExercisesPanel cho bài tập tự nhập.
 */
export function VideoLessonWorkspace({
  visible,
  topicName = '',
  topicId = '',
  userId = '',
  unit,
  node,
  prevNode = null,
  nextNode = null,
  initialDifficulty = null,
  initialAtSec = 0,
  xpTotal = null,
  play,
  onClose,
  onProgressChanged,
  onGoPrevStage,
  onStartNextStage,
  onBuyXp,
}: VideoLessonWorkspaceProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= 920;

  const [completedSections, setCompletedSections] = useState<string[]>(() => unit?.completedSections || []);
  const [passedExercises, setPassedExercises] = useState<string[]>(() => unit?.passedExercises || []);
  const [skippedExercises, setSkippedExercises] = useState<string[]>(() => unit?.skippedExercises || []);
  const completedSet = useMemo(() => new Set(completedSections), [completedSections]);
  const onProgressChangedRef = useRef(onProgressChanged);
  onProgressChangedRef.current = onProgressChanged;

  useEffect(() => {
    const next = unit?.completedSections || [];
    setCompletedSections((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
  }, [unit?.completedSections]);

  useEffect(() => {
    const next = unit?.passedExercises || [];
    setPassedExercises((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
  }, [unit?.passedExercises]);

  useEffect(() => {
    const next = unit?.skippedExercises || [];
    setSkippedExercises((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
  }, [unit?.skippedExercises]);

  const isDiffConfigured = useCallback((diff: DpDifficulty) => {
    const c = normalizeConfig(node, diff);
    return Boolean(c.video?.url || c.content?.body || c.files?.length);
  }, [node]);

  const availableDiffs = useMemo(() => {
    const list = DIFFICULTY_LABELS.filter((item) => isDiffConfigured(item.key));
    return list.length > 0 ? list : [DIFFICULTY_LABELS[0]];
  }, [isDiffConfigured]);
  const availableDiffsRef = useRef(availableDiffs);
  availableDiffsRef.current = availableDiffs;

  const [activeDiff, setActiveDiff] = useState<DpDifficulty>(() => {
    if (initialDifficulty && DIFFICULTY_LABELS.some((d) => d.key === initialDifficulty)) {
      return initialDifficulty;
    }
    return availableDiffs[0]?.key || 'easy';
  });

  useEffect(() => {
    if (!visible) return;
    if (initialDifficulty && DIFFICULTY_LABELS.some((d) => d.key === initialDifficulty)) {
      setActiveDiff(initialDifficulty);
    } else {
      setActiveDiff(availableDiffsRef.current[0]?.key || 'easy');
    }
  }, [visible, initialDifficulty, unit?.id, node?.key]);

  const cfg = useMemo(() => normalizeConfig(node, activeDiff), [node, activeDiff]);
  const exercisesList = useMemo(() => (Array.isArray(node?.exercises) ? node.exercises : []), [node?.exercises]);
  const hasOwnVideo = Boolean(String(cfg.video?.url || '').trim());
  const hasOwnContentOrFiles = Boolean(String(cfg.content?.body || '').trim() || (cfg.files && cfg.files.length > 0));
  const isExerciseOnlyNode = exercisesList.length > 0 && !hasOwnVideo && !hasOwnContentOrFiles;
  const showSummaryCard = hasOwnContentOrFiles || (exercisesList.length === 0 && node?.icon !== 'clipboard');

  const [userXP, setUserXP] = useState<number>(typeof xpTotal === 'number' ? xpTotal : 0);
  const [unitVideosData, setUnitVideosData] = useState<DpUnitVideos | null>(null);
  const [passedIds, setPassedIds] = useState<Set<string>>(() => new Set());
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState(0);
  const autoPickedInitialTabRef = useRef(false);
  const [maxReachedTime, setMaxReachedTime] = useState(0);
  const maxReachedTimeRef = useRef(0);
  maxReachedTimeRef.current = maxReachedTime;
  const [pickedChoice, setPickedChoice] = useState<number | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [grading, setGrading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [retryWaitSec, setRetryWaitSec] = useState(0);
  const [wrongCheckId, setWrongCheckId] = useState('');
  const [uploadedImageById, setUploadedImageById] = useState<Record<string, string>>({});
  const [correctBurst, setCorrectBurst] = useState<{ key: number; subtitle: string } | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isVideoFullscreen, setIsVideoFullscreen] = useState(false);
  const lastFullscreenExitAtRef = useRef(0);
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [readingDone, setReadingDone] = useState(false);
  // Bài kiểu cũ (nhiều "Bài 1, Bài 2..." chưa chuyển sang 3 mức): máy chủ chỉ mở vòng sau khi mọi bài đều được đánh dấu.
  const legacyLessons = useMemo<DpPathVideo[]>(() => (
    node?.kind === 'study' && node.hasStudyContent === false
      ? (node.levels || []).flatMap((level) => level.videos || []).filter((lesson) => Boolean(lesson?.id))
      : []
  ), [node]);
  const extraReadingLessons = legacyLessons.slice(1).filter((lesson) => String(lesson.content || '').trim());
  const isReadingOnlyLesson = hasOwnContentOrFiles && !hasOwnVideo && exercisesList.length === 0;

  // Bài chỉ có chữ/tệp (không video, không bài tập): mở sẵn nội dung và tính hoàn thành sau vài giây đọc,
  // nếu không học viên sẽ kẹt vĩnh viễn ở bài này vì không có câu hỏi nào để hoàn thành.
  useEffect(() => {
    setReadingDone(false);
    if (!visible || !isReadingOnlyLesson) return undefined;
    setSummaryExpanded(true);
    const timer = setTimeout(() => setReadingDone(true), READING_LESSON_MIN_MS);
    return () => clearTimeout(timer);
  }, [visible, isReadingOnlyLesson, unit?.id, node?.key]);
  const [currentTime, setCurrentTime] = useState(0);
  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTime;
  const [duration, setDuration] = useState(0);
  const realDurationRef = useRef(0);
  const playerApiRef = useRef<VideoPlayerApi | null>(null);
  const syncedSectionsRef = useRef<Set<string>>(new Set());
  const videoMarkedRef = useRef(false);

  useEffect(() => {
    if (typeof xpTotal === 'number') setUserXP(xpTotal);
  }, [xpTotal]);

  // Tải XP hiện tại & lắng nghe cập nhật XP (ưu tiên studyXpTotal để khớp ví học tập)
  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    void dailyPracticeApi.overview()
      .then((res) => {
        if (!alive) return;
        const nextXp = typeof res?.stats?.studyXpTotal === 'number'
          ? res.stats.studyXpTotal
          : res?.stats?.xpTotal;
        if (typeof nextXp === 'number') {
          setUserXP(nextXp);
        }
      })
      .catch(() => { });
    const sub = DeviceEventEmitter.addListener(
      DAILY_PRACTICE_STATS_EVENT,
      (detail?: { xpTotal?: number; studyXpTotal?: number; stats?: { xpTotal?: number; studyXpTotal?: number } }) => {
        const nextXp = detail?.studyXpTotal ?? detail?.stats?.studyXpTotal ?? detail?.xpTotal ?? detail?.stats?.xpTotal;
        if (typeof nextXp === 'number') setUserXP(nextXp);
      },
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, [visible]);

  // Tải danh sách video & câu hỏi mốc thực tế từ server
  useEffect(() => {
    if (!visible || !unit?.id || isExerciseOnlyNode) return undefined;
    let alive = true;
    void dailyPracticeApi.unitVideos(unit.id)
      .then((res) => {
        if (alive) setUnitVideosData(res);
      })
      .catch(() => { });
    return () => { alive = false; };
  }, [visible, unit?.id, isExerciseOnlyNode]);

  // Khôi phục tiến độ cục bộ theo chặng (reset sạch passedIds & unitVideosData trước khi nạp mới)
  useEffect(() => {
    setPassedIds(new Set());
    setUnitVideosData(null);
    setIsVideoFullscreen(false);
    if (!visible || !unit?.id || !node?.key) return undefined;
    autoPickedInitialTabRef.current = false;
    syncedSectionsRef.current = new Set();
    videoMarkedRef.current = false;
    let alive = true;
    void AsyncStorage.getItem(buildProgressStorageKey(userId, unit.id, node.key))
      .then((raw) => {
        if (!alive || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.passedIds)) {
          setPassedIds(new Set(parsed.passedIds.map(String)));
        }
      })
      .catch(() => { });
    return () => { alive = false; };
  }, [visible, userId, unit?.id, node?.key]);

  // Chọn bản ghi video khớp với node/difficulty hiện tại
  const matchedServerVideo = useMemo(() => {
    if (!hasOwnVideo && (exercisesList.length > 0 || node?.icon === 'clipboard' || hasOwnContentOrFiles)) {
      return null;
    }
    const list: Array<DpPathVideo & { nodeKey?: string }> = [
      ...(unitVideosData?.videos || []),
      ...((unitVideosData?.lesson as { videos?: DpPathVideo[] } | undefined)?.videos || []),
    ];
    if (!list.length) return null;
    const expectedId = cfg.video?.id || `${node?.key || 'study'}:level:${activeDiff}`;
    return (
      list.find((v) => v.id === expectedId)
      || list.find((v) => cfg.video?.url && v.url === cfg.video.url)
      || list.find((v) => node?.key && v.nodeKey === node.key)
      || (node?.key === 'study' ? list[0] : null)
    );
  }, [unitVideosData, cfg.video?.id, cfg.video?.url, node?.key, node?.icon, activeDiff, exercisesList.length, hasOwnVideo, hasOwnContentOrFiles]);

  const rawVideoUrl = matchedServerVideo?.url || cfg.video?.url || '';

  // Danh sách câu hỏi mốc (ưu tiên server -> config -> 3 câu mẫu mặc định)
  const checkpoints = useMemo<WorkspaceCheckpoint[]>(() => {
    const serverChecks = Array.isArray(matchedServerVideo?.checks) ? matchedServerVideo.checks : [];
    const configChecks = Array.isArray(cfg.video?.checks) ? cfg.video.checks : [];
    const sourceChecks = serverChecks.length > 0 ? serverChecks : configChecks;
    if (sourceChecks.length > 0) {
      return (sortVideoChecksAsc(sourceChecks) as Array<Record<string, unknown>>).map((c, idx) => ({
        id: videoCheckKey(c) || `check-${idx + 1}`,
        atSec: Math.max(1, Number(c?.atSec) || (idx + 1) * 6),
        kind: String(c?.kind || 'choice'),
        choices: Array.isArray(c?.choices)
          ? (c.choices as string[])
          : Array.isArray(c?.options)
            ? (c.options as string[])
            : [],
        prompt: String(c?.prompt || `Câu hỏi kiểm tra nhanh số ${idx + 1}`),
        correctIndex: typeof c?.correctIndex === 'number' ? c.correctIndex : undefined,
        reviewChoiceIndex: typeof c?.reviewChoiceIndex === 'number' ? c.reviewChoiceIndex : undefined,
        hint: typeof c?.hint === 'string' ? c.hint : undefined,
        passed: Boolean(c?.passed),
        isLocalFallback: !serverChecks.length || !videoCheckKey(c),
        timingPending: false,
      }));
    }
    const timingPending = Boolean(rawVideoUrl) && duration <= 0;
    return buildFallbackCheckpoints(duration || FALLBACK_DEMO_DURATION, timingPending);
  }, [matchedServerVideo?.checks, cfg.video?.checks, duration, rawVideoUrl]);

  // Đồng bộ câu đã qua từ server (passedCheckIds / check.passed)
  useEffect(() => {
    const next = new Set<string>();
    const serverPassed = new Set(unitVideosData?.passedCheckIds || []);
    const vidId = matchedServerVideo?.id || '';
    const isServerCompleted = matchedServerVideo?.state === 'completed';

    checkpoints.forEach((chk) => {
      if (chk.isLocalFallback) return;
      const cid = chk.id;
      if (isServerCompleted || chk.passed || serverPassed.has(cid) || (vidId && serverPassed.has(`${vidId}:${cid}`))) {
        next.add(cid);
      }
    });

    if (next.size > 0) {
      setPassedIds((prev) => {
        let changed = false;
        const merged = new Set(prev);
        next.forEach((id) => {
          if (!merged.has(id)) {
            merged.add(id);
            changed = true;
          }
        });
        return changed ? merged : prev;
      });
    }
  }, [unitVideosData?.passedCheckIds, matchedServerVideo?.id, matchedServerVideo?.state, checkpoints]);

  useEffect(() => {
    if (retryWaitSec <= 0) return undefined;
    const t = setTimeout(() => setRetryWaitSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [retryWaitSec]);

  useEffect(() => {
    setPickedChoice(null);
    setAnswerText('');
    setFeedback(null);
  }, [selectedQuestionIdx, activeDiff]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    currentTimeRef.current = 0;
    setMaxReachedTime(0);
    maxReachedTimeRef.current = 0;
    setRetryWaitSec(0);
    setWrongCheckId('');
    setUploadedImageById({});
    realDurationRef.current = 0;
    setDuration(rawVideoUrl ? 0 : FALLBACK_DEMO_DURATION);
  }, [activeDiff, unit?.id, node?.key, rawVideoUrl]);

  useEffect(() => {
    if (autoPickedInitialTabRef.current || !checkpoints.length) return;
    const firstPending = checkpoints.findIndex((c) => !passedIds.has(c.id));
    setSelectedQuestionIdx(firstPending >= 0 ? firstPending : 0);
    autoPickedInitialTabRef.current = true;
  }, [checkpoints, passedIds]);

  // Lưu trạng thái học gần nhất cho ResumeLearning (theo nhịp 10s để tránh ghi storage liên tục)
  const resumeTimeBucket = Math.floor(currentTime / 10);
  useEffect(() => {
    if (!visible || !unit?.id || !node?.key) return;
    void saveLastStudySession({
      kind: 'daily_practice',
      studentId: userId || '',
      topicId,
      unitId: String(unit.id),
      unitTitle: unit.title || '',
      nodeKey: node.key,
      lessonId: String(matchedServerVideo?.id || node.key),
      lessonTitle: node.label || unit.title || 'Bài 1: Học bài',
      sectionLabel: `Chủ đề ${unit.index || 1} · Học bài`,
      atSec: Math.floor(currentTimeRef.current),
    });
  }, [visible, userId, topicId, unit?.id, unit?.index, unit?.title, node?.key, node?.label, matchedServerVideo?.id, resumeTimeBucket]);

  const answeredCount = useMemo(
    () => checkpoints.filter((chk) => passedIds.has(chk.id)).length,
    [checkpoints, passedIds],
  );
  const totalQuestions = checkpoints.length;
  const exercisesDoneCount = useMemo(() => {
    const pSet = new Set(Array.isArray(passedExercises) ? passedExercises : []);
    return exercisesList.filter((ex) => ex.passed || (node?.key && pSet.has(`${node.key}:${ex.id}`))).length;
  }, [exercisesList, passedExercises, node?.key]);
  const hasRealMediaOrNoCustomOnly = Boolean(rawVideoUrl) || (!cfg.content?.body && !cfg.files?.length && !exercisesList.length);
  const allExercisesDone = exercisesList.length > 0 && exercisesDoneCount >= exercisesList.length;
  const allQuestionsDone = hasRealMediaOrNoCustomOnly
    ? (totalQuestions > 0 && answeredCount >= totalQuestions)
    : (isReadingOnlyLesson ? readingDone : allExercisesDone);
  const lessonPct = hasRealMediaOrNoCustomOnly
    ? (totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0)
    : (exercisesList.length > 0 ? Math.round((exercisesDoneCount / exercisesList.length) * 100) : 0);

  // Khôi phục ngay mốc đã xem xa nhất từ bộ nhớ VideoPlayerFrame (student_lms_pos_*) để đồng bộ Web
  useEffect(() => {
    if (!visible || !unit?.id || !node?.key || !rawVideoUrl || allQuestionsDone) return undefined;
    const key = `student_lms_pos_dp-${userId || 'anon'}-${unit.id}-${matchedServerVideo?.id || node.key}`;
    let alive = true;
    const applySaved = (raw: string | null | undefined) => {
      if (!alive || !raw) return;
      const saved = Number(raw);
      if (!Number.isFinite(saved) || saved <= 0) return;
      if (saved > maxReachedTimeRef.current) {
        maxReachedTimeRef.current = saved;
        setMaxReachedTime(saved);
      }
      if (currentTimeRef.current <= 0.1) {
        currentTimeRef.current = saved;
        setCurrentTime(saved);
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const ss = Number(window.sessionStorage.getItem(key) || 0);
        const ls = Number(window.localStorage.getItem(key) || 0);
        applySaved(String(Math.max(Number.isFinite(ss) ? ss : 0, Number.isFinite(ls) ? ls : 0)));
      } catch { /* ignore */ }
    } else {
      void AsyncStorage.getItem(key).then(applySaved).catch(() => { });
    }
    return () => { alive = false; };
  }, [visible, userId, unit?.id, node?.key, matchedServerVideo?.id, rawVideoUrl, allQuestionsDone]);

  // Lưu tiến độ cục bộ
  useEffect(() => {
    if (!visible || !unit?.id || !node?.key) return;
    if (hasRealMediaOrNoCustomOnly && answeredCount > 0) {
      void AsyncStorage.setItem(
        buildProgressStorageKey(userId, unit.id, node.key),
        JSON.stringify({ answeredCount, totalQuestions, passedIds: Array.from(passedIds), pct: lessonPct }),
      ).catch(() => { });
    }
  }, [visible, userId, unit?.id, node?.key, hasRealMediaOrNoCustomOnly, answeredCount, totalQuestions, passedIds, lessonPct]);

  // Khi hoàn thành đủ tất cả câu hỏi -> đồng bộ server + cập nhật % Giọt nước 1
  useEffect(() => {
    if (!visible || !allQuestionsDone || !unit?.id || !node?.key) return undefined;
    if (!hasRealMediaOrNoCustomOnly && !hasOwnContentOrFiles) {
      return undefined;
    }
    let cancelled = false;

    const syncCompletion = async () => {
      let didSyncAny = false;
      if (matchedServerVideo?.id && matchedServerVideo?.state !== 'completed' && !videoMarkedRef.current) {
        videoMarkedRef.current = true;
        try {
          await dailyPracticeApi.videoWatched(unit.id, matchedServerVideo.id);
          didSyncAny = true;
        } catch {
          videoMarkedRef.current = false;
        }
      }
      for (const lesson of legacyLessons) {
        if (lesson.state === 'completed' || lesson.id === matchedServerVideo?.id || syncedSectionsRef.current.has(lesson.id)) continue;
        syncedSectionsRef.current.add(lesson.id);
        try {
          await dailyPracticeApi.videoWatched(unit.id, lesson.id);
          didSyncAny = true;
        } catch {
          syncedSectionsRef.current.delete(lesson.id);
        }
      }
      const diffsToSync = Array.from(new Set<DpDifficulty>([activeDiff, ...availableDiffsRef.current.map((d) => d.key)]));
      const sections: DpSectionKey[] = ['content', 'file', 'video', 'practice'];
      for (const diffKey of diffsToSync) {
        for (const secKey of sections) {
          const fullKey = `${node.key}:${diffKey}:${secKey}`;
          if (completedSet.has(fullKey) || syncedSectionsRef.current.has(fullKey)) continue;
          syncedSectionsRef.current.add(fullKey);
          try {
            const res = await dailyPracticeApi.completeSection(unit.id, {
              nodeKey: node.key,
              difficulty: diffKey,
              sectionKey: secKey,
              completed: true,
            });
            didSyncAny = true;
            if (!cancelled && Array.isArray(res?.completedSections)) {
              const nextSecs = res.completedSections;
              setCompletedSections((prev) => (prev.length === nextSecs.length && prev.every((v, i) => v === nextSecs[i]) ? prev : nextSecs));
            }
          } catch {
            syncedSectionsRef.current.delete(fullKey);
          }
        }
      }
      if (!cancelled && didSyncAny) {
        onProgressChangedRef.current?.();
      }
    };

    void syncCompletion();
    return () => { cancelled = true; };
  }, [visible, allQuestionsDone, unit?.id, node?.key, activeDiff, matchedServerVideo?.id, matchedServerVideo?.state, completedSet, hasRealMediaOrNoCustomOnly, hasOwnContentOrFiles, legacyLessons]);

  const passedIdsRef = useRef(passedIds);
  passedIdsRef.current = passedIds;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const autoResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextQuestionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const correctBurstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAutoResumeTimers = useCallback(() => {
    if (autoResumeTimerRef.current !== null) {
      clearTimeout(autoResumeTimerRef.current);
      autoResumeTimerRef.current = null;
    }
    if (nextQuestionTimerRef.current !== null) {
      clearTimeout(nextQuestionTimerRef.current);
      nextQuestionTimerRef.current = null;
    }
    if (correctBurstTimerRef.current !== null) {
      clearTimeout(correctBurstTimerRef.current);
      correctBurstTimerRef.current = null;
    }
    setCorrectBurst(null);
  }, []);

  useEffect(() => {
    if (!visible) clearAutoResumeTimers();
    return clearAutoResumeTimers;
  }, [visible, clearAutoResumeTimers]);

  const isCheckpointUnlocked = useCallback((chk: WorkspaceCheckpoint | null | undefined, idx = -1) => {
    if (!chk) return false;
    if (passedIds.has(chk.id)) return true;
    if (chk.timingPending) return false;
    const index = idx >= 0 ? idx : checkpoints.findIndex((c) => c.id === chk.id);
    if (index > 0 && checkpoints.slice(0, index).some((prev) => !passedIds.has(prev.id))) {
      return false;
    }
    return Math.max(maxReachedTime, currentTime) >= chk.atSec - 0.15;
  }, [checkpoints, passedIds, maxReachedTime, currentTime]);

  // Xử lý tiến trình phát video & chạm mốc câu hỏi
  const handleTimeAdvance = useCallback((nextTime: number, nextDuration?: number, playingNow?: boolean) => {
    const t = Math.max(0, Number(nextTime) || 0);
    const prevT = currentTimeRef.current;
    currentTimeRef.current = t;
    const crossedCheckpoint = checkpoints.some((chk) => !chk.timingPending && prevT < chk.atSec && t >= chk.atSec);
    if (Math.floor(prevT) !== Math.floor(t) || crossedCheckpoint || t === 0) {
      setCurrentTime(t);
    }
    if (t > maxReachedTimeRef.current) {
      const prevMax = maxReachedTimeRef.current;
      maxReachedTimeRef.current = t;
      const crossedMaxCheck = checkpoints.some((chk) => !chk.timingPending && prevMax < chk.atSec - 0.15 && t >= chk.atSec - 0.15);
      if (Math.floor(prevMax) !== Math.floor(t) || crossedMaxCheck) {
        setMaxReachedTime(t);
      }
    }
    if (typeof nextDuration === 'number' && nextDuration > 0) {
      realDurationRef.current = nextDuration;
      durationRef.current = nextDuration;
      setDuration((prev) => (Math.abs(prev - nextDuration) >= 0.5 ? nextDuration : prev));
    }
    if (typeof playingNow === 'boolean') {
      setIsPlaying((prev) => (prev === playingNow ? prev : playingNow));
      noteStudyMediaProgress(playingNow);
    }

    const readyPendingChecks = checkpoints.filter((chk) => !chk.timingPending && !passedIdsRef.current.has(chk.id));
    const triggered = findTriggeredVideoCheck(readyPendingChecks, t) as WorkspaceCheckpoint | null;
    if (triggered) {
      clearAutoResumeTimers();
      setIsPlaying(false);
      playerApiRef.current?.pause?.();
      const idx = checkpoints.findIndex((c) => c.id === triggered.id);
      if (idx >= 0) setSelectedQuestionIdx(idx);
      const triggerAt = Number(triggered.atSec) || 0;
      if (t > triggerAt + 0.8) {
        playerApiRef.current?.seekTo?.(triggerAt);
        currentTimeRef.current = triggerAt;
        setCurrentTime(triggerAt);
      }
    }
  }, [checkpoints, clearAutoResumeTimers]);

  // Chế độ demo timer khi video chưa có URL thực
  useEffect(() => {
    if (!visible || !isPlaying || rawVideoUrl) return undefined;
    const demoDur = duration > 0 ? duration : FALLBACK_DEMO_DURATION;
    const timer = setInterval(() => {
      setCurrentTime((prev) => {
        const next = Math.min(demoDur, Number((prev + 0.25).toFixed(2)));
        setTimeout(() => handleTimeAdvance(next, demoDur, next < demoDur), 0);
        if (next >= demoDur) setIsPlaying(false);
        return next;
      });
    }, 250);
    return () => clearInterval(timer);
  }, [visible, isPlaying, rawVideoUrl, duration, handleTimeAdvance]);

  const handlePlayVideo = useCallback(() => {
    if (rawVideoUrl) {
      playerApiRef.current?.play?.();
    }
    setIsPlaying(true);
  }, [rawVideoUrl]);

  const handleTogglePlayVideo = useCallback(() => {
    if (isPlaying) {
      if (rawVideoUrl) {
        playerApiRef.current?.pause?.();
      }
      setIsPlaying(false);
    } else {
      handlePlayVideo();
    }
  }, [isPlaying, rawVideoUrl, handlePlayVideo]);

  const handleRestartVideo = useCallback(() => {
    setCurrentTime(0);
    if (rawVideoUrl) {
      playerApiRef.current?.seekTo?.(0);
      playerApiRef.current?.play?.();
    }
    setIsPlaying(true);
  }, [rawVideoUrl]);

  const activeQuestion = checkpoints[selectedQuestionIdx] || checkpoints[0];
  const isActivePassed = activeQuestion ? passedIds.has(activeQuestion.id) : false;
  const isActiveTimeUnlocked = activeQuestion ? isCheckpointUnlocked(activeQuestion, selectedQuestionIdx) : false;

  const handleCorrectAnswerResume = useCallback((questionId: string) => {
    setRetryWaitSec(0);
    setWrongCheckId('');
    const nextPassed = new Set(passedIdsRef.current);
    nextPassed.add(questionId);
    passedIdsRef.current = nextPassed;
    setPassedIds(nextPassed);

    const hasRemainingFootage = durationRef.current <= 0 || currentTimeRef.current < durationRef.current - 0.4;
    setFeedback({
      type: 'success',
      text: hasRemainingFootage
        ? `Chính xác! Bạn vừa nhận +${VIDEO_CHECK_ANSWER_XP} XP · Đang tiếp tục phát video...`
        : `Chính xác! Bạn vừa nhận +${VIDEO_CHECK_ANSWER_XP} XP.`,
    });

    clearAutoResumeTimers();
    setCorrectBurst({
      key: Date.now(),
      subtitle: hasRemainingFootage
        ? `+${VIDEO_CHECK_ANSWER_XP} XP · Đang tiếp tục video...`
        : `+${VIDEO_CHECK_ANSWER_XP} XP · Hoàn thành câu hỏi!`,
    });
    correctBurstTimerRef.current = setTimeout(() => {
      correctBurstTimerRef.current = null;
      setCorrectBurst(null);
    }, 1350);
    if (hasRemainingFootage) {
      autoResumeTimerRef.current = setTimeout(() => {
        autoResumeTimerRef.current = null;
        handlePlayVideo();
      }, 1050);
    }

    const nextPendingIdx = checkpoints.findIndex((c) => !nextPassed.has(c.id));
    if (nextPendingIdx >= 0) {
      nextQuestionTimerRef.current = setTimeout(() => {
        nextQuestionTimerRef.current = null;
        setSelectedQuestionIdx(nextPendingIdx);
      }, 950);
    }
  }, [checkpoints, clearAutoResumeTimers, handlePlayVideo]);

  const handleSubmitQuestion = async (choiceOverride: number | null = null, imageDataUrlOverride = '') => {
    if (!activeQuestion || grading || isActivePassed || !unit) return;
    if (wrongCheckId === activeQuestion.id && retryWaitSec > 0) return;
    const isScreen = activeQuestion.kind === 'screen';
    const isText = activeQuestion.kind === 'text';
    const isChoice = !isScreen && !isText && (activeQuestion.kind === 'choice' || (activeQuestion.choices && activeQuestion.choices.length > 0));
    const chosenIndex = choiceOverride !== null ? choiceOverride : pickedChoice;
    if (isScreen && !imageDataUrlOverride) return;
    if (isChoice && chosenIndex == null) return;
    if (isText && !answerText.trim()) return;

    if (isChoice && choiceOverride !== null) {
      setPickedChoice(choiceOverride);
    }

    setGrading(true);
    setFeedback(null);

    try {
      if (!activeQuestion.isLocalFallback && matchedServerVideo?.id) {
        const res = await dailyPracticeApi.answerVideoCheck(
          unit.id,
          matchedServerVideo.id,
          selectedQuestionIdx,
          chosenIndex ?? 0,
          {
            checkId: activeQuestion.id,
            text: answerText,
            ...(imageDataUrlOverride ? { imageDataUrl: imageDataUrlOverride } : {}),
          },
        );
        const resData = res as {
          correct?: boolean;
          needsReview?: boolean;
          hint?: string;
          profileXp?: number;
          studyXpTotal?: number;
          purchasedXp?: number;
          dailyXp?: number;
        };
        const nextDisplayXp = typeof resData?.studyXpTotal === 'number' ? resData.studyXpTotal : resData?.profileXp;
        if (typeof nextDisplayXp === 'number') {
          setUserXP(nextDisplayXp);
          emitDailyPracticeStats({
            ...(typeof resData?.profileXp === 'number' ? { xpTotal: resData.profileXp } : {}),
            ...(typeof resData?.studyXpTotal === 'number' ? { studyXpTotal: resData.studyXpTotal } : {}),
            ...(typeof resData?.purchasedXp === 'number' ? { purchasedXp: resData.purchasedXp } : {}),
            ...(typeof resData?.dailyXp === 'number' ? { dailyXp: resData.dailyXp } : {}),
          });
        }
        if (res?.correct) {
          play?.('win');
          handleCorrectAnswerResume(activeQuestion.id);
        } else if (resData?.needsReview) {
          play?.('win');
          setFeedback({ type: 'success', text: res?.hint || 'Đã gửi ảnh cho giáo viên xem xét!' });
          handleCorrectAnswerResume(activeQuestion.id);
        } else {
          play?.('wrong');
          setPickedChoice(null);
          setWrongCheckId(activeQuestion.id);
          setRetryWaitSec(5);
          setFeedback({
            type: 'error',
            text: res?.hint || (isScreen
              ? 'AI chưa chấp nhận ảnh này. Em chọn hoặc chụp ảnh khác rõ hơn nhé!'
              : 'Đáp án chưa chính xác, em thử chọn lại nhé!'),
          });
        }
        return;
      }

      const isCorrect = isScreen
        ? Boolean(imageDataUrlOverride)
        : isChoice
          ? chosenIndex === (Number(activeQuestion.correctIndex) || 0)
          : answerText.trim().length > 0;
      if (isCorrect) {
        play?.('win');
        setUserXP((prev) => prev + VIDEO_CHECK_ANSWER_XP);
        handleCorrectAnswerResume(activeQuestion.id);
      } else {
        play?.('wrong');
        setPickedChoice(null);
        setWrongCheckId(activeQuestion.id);
        setRetryWaitSec(5);
        setFeedback({ type: 'error', text: activeQuestion.hint || 'Chưa đúng rồi, em xem lại nội dung và chọn đáp án khác nhé!' });
      }
    } catch (err: unknown) {
      const apiErr = err as { status?: number; message?: string };
      if (apiErr?.status === 402) {
        onBuyXp?.();
      }
      setFeedback({ type: 'error', text: apiErr?.message || 'Chưa chấm được câu trả lời, thử lại nhé.' });
    } finally {
      setGrading(false);
    }
  };

  const handlePickScreenImage = async (source: 'library' | 'camera') => {
    if (!activeQuestion || grading || isActivePassed) return;
    if (wrongCheckId === activeQuestion.id && retryWaitSec > 0) return;
    setFeedback(null);
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera' && Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setFeedback({ type: 'error', text: 'Cần cấp quyền Camera để chụp ảnh bài làm.' });
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
        });
      } else {
        if (Platform.OS !== 'web') {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            setFeedback({ type: 'error', text: 'Cần cấp quyền thư viện ảnh để tải ảnh lên.' });
            return;
          }
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
        });
      }
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const rawMime = asset.mimeType || 'image/jpeg';
      const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      const dataUrl = asset.base64
        ? `data:${mime};base64,${asset.base64}`
        : (asset.uri?.startsWith('data:') ? asset.uri : '');
      if (!dataUrl) {
        setFeedback({ type: 'error', text: 'Không đọc được dữ liệu ảnh, em thử chọn lại ảnh khác nhé.' });
        return;
      }
      setUploadedImageById((prev) => ({ ...prev, [activeQuestion.id]: asset.uri || dataUrl }));
      await handleSubmitQuestion(null, dataUrl);
    } catch {
      setFeedback({ type: 'error', text: 'Không mở được ảnh, em thử lại nhé.' });
    }
  };

  const triggerDownloadUrl = (file: DpLevelFile) => {
    const raw = String(file.url || '').trim();
    if (isExternalMediaLink(raw)) {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(raw, '_blank', 'noopener,noreferrer');
        return;
      }
      void Linking.openURL(raw);
      return;
    }
    const dlUrl = buildMediaDownloadUrl(raw, file.name || file.title || 'bai-tap');
    if (!dlUrl) return;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = dlUrl;
      a.setAttribute('download', file.name || file.title || 'bai-tap');
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    void Linking.openURL(dlUrl);
  };

  const handleDownloadPracticeFile = async () => {
    play?.('tap');
    const primaryFile = cfg.files?.[0];
    if (primaryFile?.url) {
      triggerDownloadUrl(primaryFile);
    } else if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
      const contentText = [
        `GIASUTINHOC24H - BAI TAP THUC HANH CHANG ${unit?.index || 1}`,
        `Chu de: ${topicName || 'Hoc may tinh co ban'}`,
        `Bai hoc: ${cfg.content?.title || node?.label || 'Bai 1'}`,
        '',
        'CAC BUOC THUC HANH NHANH:',
        ...parseQuickSteps(cfg.content?.body).map((s, idx) => `${idx + 1}. ${s}`),
      ].join('\n');
      const blob = new Blob([contentText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GiaSuTinHoc24h-Bai-tap-Chang-${unit?.index || 1}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    if (unit?.id && node?.key) {
      const fullKey = `${node.key}:${activeDiff}:file`;
      if (!completedSet.has(fullKey)) {
        try {
          const res = await dailyPracticeApi.completeSection(unit.id, {
            nodeKey: node.key,
            difficulty: activeDiff,
            sectionKey: 'file',
            completed: true,
          });
          if (Array.isArray(res?.completedSections)) {
            setCompletedSections(res.completedSections);
          }
          onProgressChanged?.();
        } catch { /* ignore */ }
      }
    }
  };

  const checkpointPins = useMemo<VideoCheckpointPin[]>(() => {
    const firstPendingIdx = checkpoints.findIndex((c) => !passedIds.has(c.id));
    return checkpoints
      .map((chk, idx) => ({ chk, idx }))
      .filter(({ chk }) => !chk.timingPending && chk.atSec > 0)
      .map(({ chk, idx }) => {
        const done = passedIds.has(chk.id);
        const unlocked = isCheckpointUnlocked(chk, idx);
        return {
          id: chk.id,
          atSec: chk.atSec,
          label: String(idx + 1),
          unlocked,
          completed: done,
          active: unlocked && (idx === selectedQuestionIdx || idx === firstPendingIdx),
        };
      });
  }, [checkpoints, passedIds, isCheckpointUnlocked, selectedQuestionIdx]);

  const firstPendingCheckpoint = useMemo(
    () => checkpoints.find((chk) => !passedIds.has(chk.id) && !chk.timingPending && chk.atSec > 0) || null,
    [checkpoints, passedIds],
  );
  const antiSeekActive = cfg.video?.antiSeek !== false && !allQuestionsDone;
  const maxCheckpointSec = antiSeekActive && firstPendingCheckpoint ? Number(firstPendingCheckpoint.atSec) || 0 : null;
  const pausedCheckpoint = (
    firstPendingCheckpoint
    && Number(firstPendingCheckpoint.atSec) > 0
    && Math.max(currentTime, 0) >= Number(firstPendingCheckpoint.atSec) - 0.15
  ) ? firstPendingCheckpoint : null;
  const confirmedFloorSec = useMemo(
    () => checkpoints.reduce(
      (acc, chk) => (passedIds.has(chk.id) && !chk.timingPending && Number(chk.atSec) > 0 ? Math.max(acc, Number(chk.atSec)) : acc),
      0,
    ),
    [checkpoints, passedIds],
  );

  const resumedAtSec = Math.max(0, Math.floor(Number(initialAtSec) || 0));
  const targetInitialSec = useMemo(() => {
    const base = allQuestionsDone ? resumedAtSec : Math.max(confirmedFloorSec, resumedAtSec);
    return typeof maxCheckpointSec === 'number' && maxCheckpointSec > 0
      ? Math.min(base, maxCheckpointSec)
      : base;
  }, [allQuestionsDone, confirmedFloorSec, maxCheckpointSec, resumedAtSec]);

  useEffect(() => {
    if (confirmedFloorSec > maxReachedTimeRef.current) {
      maxReachedTimeRef.current = confirmedFloorSec;
      setMaxReachedTime(confirmedFloorSec);
    }
  }, [confirmedFloorSec]);

  useEffect(() => {
    if (!visible || resumedAtSec <= 0) return;
    const capped = typeof maxCheckpointSec === 'number' && maxCheckpointSec > 0
      ? Math.min(resumedAtSec, maxCheckpointSec)
      : resumedAtSec;
    if (capped > maxReachedTimeRef.current) {
      maxReachedTimeRef.current = capped;
      setMaxReachedTime(capped);
    }
    if (currentTimeRef.current <= 0.1 && capped > 0) {
      currentTimeRef.current = capped;
      setCurrentTime(capped);
    }
  }, [visible, resumedAtSec, maxCheckpointSec]);

  const quickSteps = useMemo(() => parseQuickSteps(cfg.content?.body), [cfg.content?.body]);
  const headerTotal = hasRealMediaOrNoCustomOnly ? totalQuestions : Math.max(exercisesList.length, 1);
  const headerDone = hasRealMediaOrNoCustomOnly
    ? answeredCount
    : (exercisesList.length > 0 ? exercisesDoneCount : (completedSet.has(`${node?.key}:${activeDiff}:content`) ? 1 : 0));
  const headerProgressPct = headerTotal > 0 ? Math.round((headerDone / headerTotal) * 100) : 0;
  const isUnlockPending = Boolean(activeQuestion?.timingPending);
  const unlockTargetSec = isUnlockPending ? 0 : (activeQuestion?.atSec || 0);
  const watchedForUnlock = Math.max(maxReachedTime, currentTime);
  const unlockProgressPct = unlockTargetSec > 0
    ? Math.max(0, Math.min(100, Math.round((Math.min(watchedForUnlock, unlockTargetSec) / unlockTargetSec) * 100)))
    : 0;

  if (!visible || !unit || !node) return null;

  const lessonHeading = node.label && !/^học bài$/i.test(node.label)
    ? `${node.label}: Chủ đề ${unit.index || 1}`
    : `Bài ${unit.index || 1}: Chủ đề ${unit.index || 1}`;

  const videoCardNode = hasRealMediaOrNoCustomOnly ? (
    <DewCard accent="none" contentStyle={styles.cardPad}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.cardTitleGroup}>
          <Clapperboard size={18} color="#334155" strokeWidth={2} />
          <Text numberOfLines={2} style={styles.cardTitle}>
            {cfg.video?.title || matchedServerVideo?.title || 'Video bài giảng'}
          </Text>
        </View>
        {availableDiffs.length > 1 ? (
          <View style={styles.diffPillRow}>
            {availableDiffs.map((tab) => {
              const active = activeDiff === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveDiff(tab.key)}
                  style={[styles.diffPillBtn, active && styles.diffPillBtnActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.diffPillText, active && styles.diffPillTextActive]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      <View style={styles.playerFrame}>
        {rawVideoUrl ? (
          <VideoPlayerFrame
            videoUrl={(() => {
              const p = playableVideoUrl(rawVideoUrl);
              return p && isDirectVideoUrl(p) ? resolveMobileProtectedUrl(p) : p;
            })()}
            embeddedUrl={embeddedVideoUrl(rawVideoUrl)}
            title={cfg.video?.title || matchedServerVideo?.title || 'Video bài giảng'}
            lessonId={`dp-${userId || 'anon'}-${unit.id}-${matchedServerVideo?.id || node.key}`}
            antiSeekEnabled={antiSeekActive}
            done={allQuestionsDone}
            brandedChrome
            playerApiRef={playerApiRef}
            initialAtSec={targetInitialSec}
            checkpoints={checkpointPins}
            maxCheckpointSec={maxCheckpointSec}
            pausedCheckpointSec={pausedCheckpoint && !isVideoFullscreen ? pausedCheckpoint.atSec : null}
            onFullscreenChange={(next) => {
              if (!next) lastFullscreenExitAtRef.current = Date.now();
              setIsVideoFullscreen(next);
            }}
            checkpointGateModal={({ isFullscreen }) => {
              const burstNode = correctBurst ? (
                <QuizCorrectBurstOverlay
                  visible
                  burstKey={correctBurst.key}
                  title="Chính xác!"
                  subtitle={correctBurst.subtitle}
                  compact={!isFullscreen}
                />
              ) : null;
              if (isFullscreen && pausedCheckpoint) {
                return (
                  <>
                    <View style={styles.fullscreenQuizOverlay}>
                      <ScrollView
                        contentContainerStyle={styles.fullscreenQuizScroll}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                      >
                        <View style={styles.fullscreenQuizInner}>
                          {quizCardNode}
                        </View>
                      </ScrollView>
                    </View>
                    {burstNode}
                  </>
                );
              }
              return burstNode;
            }}
            onSelectCheckpoint={(cp) => {
              const idx = checkpoints.findIndex((c) => c.id === cp.id);
              if (idx >= 0) {
                setSelectedQuestionIdx(idx);
                if (cp.unlocked) playerApiRef.current?.seekTo?.(cp.atSec);
              }
            }}
            onProgress={(prog: VideoPlayerProgress) => {
              handleTimeAdvance(prog.currentTime, prog.duration, prog.playing);
            }}
            onWatched={async () => {
              if (matchedServerVideo?.id && !videoMarkedRef.current) {
                videoMarkedRef.current = true;
                try {
                  await dailyPracticeApi.videoWatched(unit.id, matchedServerVideo.id);
                  onProgressChanged?.();
                } catch {
                  videoMarkedRef.current = false;
                  return false;
                }
              }
              return true;
            }}
          />
        ) : (
          <Pressable
            onPress={() => setIsPlaying((p) => !p)}
            style={styles.demoStage}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Tạm dừng video minh họa' : 'Phát video minh họa'}
          >
            <DewGradientFill colors={['#1E293B', '#0F172A', '#020617']} direction="diagonal" borderRadius={14} />
            <View style={styles.demoCenter}>
              <View style={styles.demoPlayCircle}>
                <DewGradientFill colors={[brandScale[600], brandScale[700]]} direction="vertical" borderRadius={28} />
                <View style={{ position: 'relative', zIndex: 2 }}>
                  <Play size={22} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
                </View>
              </View>
              <Text style={styles.demoTitle}>
                {isPlaying ? 'Đang phát bài giảng minh họa...' : 'Chạm để xem bài giảng minh họa'}
              </Text>
              <Text style={styles.demoClock}>{`${formatClock(currentTime)} / ${formatClock(duration)}`}</Text>
            </View>
          </Pressable>
        )}
      </View>
    </DewCard>
  ) : null;

  const summaryCardNode = showSummaryCard ? (
    <DewCard accent="none" contentStyle={styles.cardPad}>
      <View style={styles.cardHeaderRow}>
        <Pressable
          onPress={() => setSummaryExpanded((prev) => !prev)}
          style={styles.cardTitleGroup}
          accessibilityRole="button"
          accessibilityState={{ expanded: summaryExpanded }}
        >
          <FilePenLine size={18} color="#334155" strokeWidth={2} />
          <Text style={styles.cardTitle}>Tóm tắt nội dung bài học</Text>
        </Pressable>
        <View style={styles.summaryActionsRow}>
          <Pressable
            onPress={() => setSummaryExpanded((prev) => !prev)}
            style={styles.summaryToggleBtn}
            accessibilityRole="button"
            accessibilityState={{ expanded: summaryExpanded }}
          >
            <Text style={styles.summaryToggleText}>{summaryExpanded ? 'Thu gọn' : 'Xem nội dung'}</Text>
            {summaryExpanded ? (
              <ChevronUp size={14} color="#0F172A" strokeWidth={2} />
            ) : (
              <ChevronDown size={14} color="#0F172A" strokeWidth={2} />
            )}
          </Pressable>
          {Platform.OS === 'web' || cfg.files?.[0]?.url ? (
            <DewButton
              variant="white"
              size="xs"
              label="Tải file bài tập"
              icon={<Download size={14} color="#0F172A" strokeWidth={2} />}
              onPress={() => { void handleDownloadPracticeFile(); }}
            />
          ) : null}
        </View>
      </View>

      {summaryExpanded ? (
        <View style={styles.summaryInnerBox}>
          <Text style={styles.summaryHeading}>{cfg.content?.title || 'Nội dung 1'}</Text>
          {cfg.content?.description ? (
            <Text style={styles.summaryDesc}>{cfg.content.description}</Text>
          ) : null}
          <View style={styles.stepsList}>
            {quickSteps.map((step, index) => (
              <View key={index} style={styles.stepRow}>
                <View style={styles.stepIndexCircle}>
                  <Text style={styles.stepIndexText}>{index + 1}</Text>
                </View>
                <Text style={styles.stepBodyText}>{step}</Text>
              </View>
            ))}
          </View>
          {extraReadingLessons.map((lesson) => (
            <View key={lesson.id} style={styles.stepsList}>
              <Text style={styles.summaryHeading}>{lesson.title}</Text>
              {parseQuickSteps(lesson.content).map((step, index) => (
                <View key={index} style={styles.stepRow}>
                  <View style={styles.stepIndexCircle}>
                    <Text style={styles.stepIndexText}>{index + 1}</Text>
                  </View>
                  <Text style={styles.stepBodyText}>{step}</Text>
                </View>
              ))}
            </View>
          ))}

          {cfg.files && cfg.files.length > 1 ? (
            <View style={styles.extraFilesRow}>
              {cfg.files.slice(1).map((f, idx) => {
                const isExternal = isExternalMediaLink(f.url);
                return (
                  <Pressable
                    key={f.id || idx}
                    onPress={() => triggerDownloadUrl(f)}
                    style={styles.extraFileChip}
                    accessibilityRole="button"
                  >
                    {isExternal ? (
                      <ExternalLink size={12} color="#334155" strokeWidth={2} />
                    ) : (
                      <Download size={12} color="#334155" strokeWidth={2} />
                    )}
                    <Text numberOfLines={1} style={styles.extraFileChipText}>{f.title || f.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </DewCard>
  ) : null;

  const quizCardNode = hasRealMediaOrNoCustomOnly ? (
    <DewCard accent="none" contentStyle={styles.cardPad}>
      <View style={styles.quizCardHeaderRow}>
        <Gamepad2 size={18} color="#334155" />
        <Text style={styles.quizCardTitle}>Câu hỏi kiểm tra nhanh</Text>
      </View>

      {/* Hàng tab các mốc câu hỏi đồng bộ giao diện tài khoản trung tâm */}
      <View style={styles.qTabRow}>
        {checkpoints.map((chk, idx) => {
          const done = passedIds.has(chk.id);
          const selected = idx === selectedQuestionIdx;
          const unlocked = isCheckpointUnlocked(chk, idx);
          return (
            <Pressable
              key={chk.id}
              onPress={() => setSelectedQuestionIdx(idx)}
              accessibilityRole="button"
              style={[
                styles.qTabPill,
                selected
                  ? styles.qTabPillSelected
                  : done
                    ? styles.qTabPillDone
                    : unlocked
                      ? styles.qTabPillUnlocked
                      : styles.qTabPillLocked,
              ]}
            >
              {done ? (
                <Check size={12} color={selected ? '#FFFFFF' : '#15803D'} strokeWidth={2} />
              ) : !unlocked ? (
                <Lock size={12} color={selected ? '#FFFFFF' : '#94A3B8'} strokeWidth={2} />
              ) : null}
              <Text
                style={[
                  styles.qTabText,
                  selected
                    ? { color: '#FFFFFF' }
                    : done
                      ? { color: '#15803D' }
                      : unlocked
                        ? { color: '#334155' }
                        : { color: '#64748B' },
                ]}
              >
                {`Câu ${idx + 1}`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Nội dung câu hỏi */}
      {activeQuestion && !isActiveTimeUnlocked ? (
        <View style={styles.lockedQuizBox}>
          <CrystalPadlockSvg />
          <Text style={styles.lockedQuizTitle}>
            {isUnlockPending
              ? `Phát video để xác định mốc mở Câu ${selectedQuestionIdx + 1}`
              : `Xem video đến mốc ${formatClock(unlockTargetSec)} để mở Câu ${selectedQuestionIdx + 1}`}
          </Text>
          <Text style={styles.lockedQuizSub}>
            {isUnlockPending
              ? 'Mốc câu hỏi sẽ hiển thị ngay khi video tải xong thời lượng.'
              : `Đã xem ${formatClock(Math.min(watchedForUnlock, unlockTargetSec))} / ${formatClock(unlockTargetSec)} - xem tới đâu câu trắc nghiệm mở tới đó.`}
          </Text>
          <View style={styles.lockedQuizTrack}>
            <View style={[styles.lockedQuizFill, { width: `${Math.max(unlockProgressPct, 4)}%` }]} />
          </View>
          <DewButton
            variant="primary"
            size="md"
            fullWidth
            icon={isPlaying
              ? <Pause size={14} color="#FFFFFF" fill="#FFFFFF" />
              : <Play size={14} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 1 }} />}
            label={isPlaying ? 'Đang phát video' : (currentTime > 0.5 ? 'Tạm dừng' : 'Bắt đầu xem video')}
            onPress={handleTogglePlayVideo}
          />
        </View>
      ) : activeQuestion ? (
        <View style={styles.unlockedQuizBox}>
          <View style={styles.quizMetaRow}>
            <View style={styles.quizTimeBadge}>
              <Text style={styles.quizTimeBadgeText}>{`Mốc ${formatClock(activeQuestion.atSec)}`}</Text>
            </View>
            {isActivePassed ? (
              <View style={styles.quizPassedBadge}>
                <CheckCircle2 size={12} color="#FFFFFF" strokeWidth={2} />
                <Text style={styles.quizPassedBadgeText}>Đã trả lời đúng</Text>
              </View>
            ) : (
              <View style={styles.quizXpBadge}>
                <Sparkles size={12} color="#B45309" strokeWidth={2} />
                <Text style={styles.quizXpBadgeText}>{`+${VIDEO_CHECK_ANSWER_XP} XP`}</Text>
              </View>
            )}
          </View>

          <Text style={styles.quizPrompt}>{activeQuestion.prompt}</Text>

          {activeQuestion.kind === 'text' ? (
            <TextInput
              editable={!isActivePassed && !grading && !(wrongCheckId === activeQuestion.id && retryWaitSec > 0)}
              value={answerText}
              onChangeText={setAnswerText}
              placeholder="Nhập câu trả lời của em..."
              placeholderTextColor="#94A3B8"
              style={styles.textInput}
            />
          ) : activeQuestion.kind === 'screen' ? (() => {
            const previewUri = uploadedImageById[activeQuestion.id] || '';
            const isWaitingRetry = wrongCheckId === activeQuestion.id && retryWaitSec > 0;
            return (
              <View style={styles.screenUploadBox}>
                {previewUri ? (
                  <Image
                    source={{ uri: previewUri }}
                    style={styles.screenPreviewImg}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={styles.screenUploadIconCircle}>
                    <ImageIcon size={24} color={brandScale[600]} strokeWidth={2} />
                  </View>
                )}
                {!isActivePassed ? (
                  <>
                    <Text style={styles.screenUploadHint}>
                      {grading
                        ? 'AI đang chấm ảnh của em...'
                        : previewUri
                          ? 'Chưa đạt? Chọn hoặc chụp lại ảnh rõ hơn nhé.'
                          : 'Chọn ảnh kết quả hoặc chụp màn hình để AI chấm điểm'}
                    </Text>
                    <View style={styles.screenUploadActions}>
                      <Pressable
                        disabled={grading || isWaitingRetry}
                        onPress={() => { void handlePickScreenImage('library'); }}
                        style={[
                          styles.screenUploadPrimaryBtn,
                          (grading || isWaitingRetry) && { opacity: 0.6 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Tải ảnh lên"
                      >
                        {grading ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Upload size={16} color="#FFFFFF" strokeWidth={2} />
                        )}
                        <Text style={styles.screenUploadPrimaryText}>
                          {grading
                            ? 'AI đang chấm...'
                            : isWaitingRetry
                              ? `Đợi ${retryWaitSec}s...`
                              : (previewUri ? 'Chọn ảnh khác' : 'Tải ảnh lên')}
                        </Text>
                      </Pressable>
                      {Platform.OS !== 'web' ? (
                        <Pressable
                          disabled={grading || isWaitingRetry}
                          onPress={() => { void handlePickScreenImage('camera'); }}
                          style={[
                            styles.screenUploadSecondaryBtn,
                            (grading || isWaitingRetry) && { opacity: 0.6 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel="Chụp ảnh"
                        >
                          <Camera size={16} color={brandScale[600]} strokeWidth={2} />
                          <Text style={styles.screenUploadSecondaryText}>Chụp ảnh</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </>
                ) : null}
              </View>
            );
          })() : (
            <View style={[styles.choicesList, wrongCheckId === activeQuestion.id && retryWaitSec > 0 && { opacity: 0.55 }]}>
              {(activeQuestion.choices || []).map((choice, cIdx) => {
                const expectedIdx = activeQuestion.reviewChoiceIndex ?? activeQuestion.correctIndex;
                const isCorrectOption = isActivePassed && expectedIdx != null && cIdx === Number(expectedIdx);
                const isPicked = pickedChoice === cIdx || isCorrectOption;
                const isWaitingRetry = wrongCheckId === activeQuestion.id && retryWaitSec > 0;
                return (
                  <Pressable
                    key={cIdx}
                    disabled={isActivePassed || grading || isWaitingRetry}
                    onPress={() => { void handleSubmitQuestion(cIdx); }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.choiceBtn,
                      isPicked && styles.choiceBtnPicked,
                      pressed && !isActivePassed && !grading && !isWaitingRetry && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                    ]}
                  >
                    <View style={[styles.choiceLetter, isPicked && styles.choiceLetterPicked]}>
                      <Text style={[styles.choiceLetterText, isPicked && { color: '#FFFFFF' }]}>
                        {String.fromCharCode(65 + cIdx)}
                      </Text>
                    </View>
                    <Text style={[styles.choiceLabel, isPicked && styles.choiceLabelPicked]}>{choice}</Text>
                    {(isCorrectOption || (isActivePassed && pickedChoice === cIdx)) ? (
                      <View style={styles.choiceCheckCircle}>
                        <Check size={14} color="#FFFFFF" strokeWidth={2} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}

          {feedback ? (
            <View style={[styles.feedbackBox, feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError]}>
              <Text style={[styles.feedbackText, { color: feedback.type === 'success' ? '#166534' : '#BE123C' }]}>
                {feedback.type === 'error' && wrongCheckId === activeQuestion.id && retryWaitSec > 0
                  ? `${feedback.text} (Đợi ${retryWaitSec}s để chọn lại)`
                  : feedback.text}
              </Text>
            </View>
          ) : null}

          {!isActivePassed ? (
            activeQuestion.kind === 'text' ? (
              <DewButton
                variant="primary"
                size="md"
                fullWidth
                disabled={grading || !answerText.trim() || (wrongCheckId === activeQuestion.id && retryWaitSec > 0)}
                icon={grading ? <ActivityIndicator size="small" color="#FFFFFF" /> : <CheckCircle2 size={16} color="#FFFFFF" />}
                label={grading
                  ? 'Đang chấm điểm...'
                  : (wrongCheckId === activeQuestion.id && retryWaitSec > 0)
                    ? `Thử lại (${retryWaitSec}s)`
                    : 'Kiểm tra đáp án'}
                onPress={() => { void handleSubmitQuestion(); }}
              />
            ) : activeQuestion.kind === 'screen' ? (
              <Text style={styles.quizTapHint}>
                {grading
                  ? 'AI đang kiểm tra ảnh của em...'
                  : (wrongCheckId === activeQuestion.id && retryWaitSec > 0)
                    ? `Chưa chính xác · Vui lòng đợi ${retryWaitSec}s để gửi lại ảnh`
                    : `Tải ảnh lên để AI tự động chấm điểm và nhận +${VIDEO_CHECK_ANSWER_XP} XP`}
              </Text>
            ) : (
              <Text style={styles.quizTapHint}>
                {grading
                  ? 'Đang chấm đáp án...'
                  : (wrongCheckId === activeQuestion.id && retryWaitSec > 0)
                    ? `Chưa chính xác · Vui lòng đợi ${retryWaitSec}s để thử lại`
                    : `Chạm chọn trực tiếp 1 đáp án ở trên để nhận +${VIDEO_CHECK_ANSWER_XP} XP`}
              </Text>
            )
          ) : allQuestionsDone ? (
            <View style={styles.doneActionRow}>
              <DewButton
                variant="white"
                size="sm"
                icon={<RotateCcw size={14} color="#0F172A" />}
                label="Xem lại video"
                onPress={handleRestartVideo}
              />
              {onStartNextStage ? (
                <View style={{ flex: 1 }}>
                  <DewButton
                    variant="primary"
                    size="sm"
                    fullWidth
                    label="Sang Vòng 2: Luyện tập"
                    onPress={() => {
                      clearAutoResumeTimers();
                      setIsPlaying(false);
                      playerApiRef.current?.pause?.();
                      onStartNextStage();
                    }}
                  />
                </View>
              ) : null}
            </View>
          ) : (
            <DewButton
              variant="primary"
              size="md"
              fullWidth
              icon={<Play size={14} color="#FFFFFF" fill="#FFFFFF" />}
              label="Tiếp tục xem video"
              onPress={() => {
                const nextIdx = checkpoints.findIndex((c) => !passedIds.has(c.id));
                if (nextIdx >= 0) setSelectedQuestionIdx(nextIdx);
                handlePlayVideo();
              }}
            />
          )}
        </View>
      ) : null}

      {/* Chân card phải */}
      <View style={styles.quizFooter}>
        <GiaSuTinHoc24hMascotAvatar size={32} />
        <Text style={styles.quizFooterText}>
          {allQuestionsDone
            ? 'Tuyệt vời! Bạn đã đạt 100% Vòng 1 · Giọt nước 1 đã xanh hoàn chỉnh.'
            : `Hoàn thành đủ ${totalQuestions} câu để đạt 100% Vòng 1`}
        </Text>
      </View>
    </DewCard>
  ) : null;

  const handleModalRequestClose = useCallback(() => {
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
    onClose();
  }, [isVideoFullscreen, onClose]);

  const prevFooterLabel = stageFooterLabel(prevNode, 'prev');
  const nextFooterLabel = stageFooterLabel(nextNode, 'next');
  const prevNodeLocked = Boolean(prevNode && (prevNode.lockMode === 'locked' || prevNode.state === 'locked'));
  const canGoPrev = Boolean(prevNode && onGoPrevStage && !prevNodeLocked);
  const nextAdminUnlocked = Boolean(
    nextNode
    && (nextNode.lockMode === 'unlocked' || nextNode.state === 'completed'),
  );
  const nextAdminLocked = Boolean(
    nextNode
    && (nextNode.lockMode === 'locked' || (nextNode.state === 'locked' && nextNode.lockMode !== 'unlocked')),
  );
  const isNextLocked = Boolean(
    nextNode
    && (
      nextAdminLocked
      || (!nextAdminUnlocked && !allQuestionsDone)
    ),
  );
  const canGoNext = !isNextLocked;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleModalRequestClose}>
      <View style={styles.root}>
        <DewGradientFill colors={['#FFFFFF', '#F8FAFC', '#FFFFFF']} direction="diagonal" />
        <DewWaterOrb size={56} opacity={0.55} style={styles.orbLeft} />
        <DewWaterOrb size={44} opacity={0.5} style={styles.orbRight} />

        {/* 1. Thanh Header kính nổi */}
        <View style={[styles.headerOuter, { paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 8 : 6) }]}>
          <View style={styles.headerPill}>
            <View style={styles.headerLeft}>
              <Pressable
                onPress={() => {
                  clearAutoResumeTimers();
                  setIsPlaying(false);
                  playerApiRef.current?.pause?.();
                  onClose();
                }}
                style={styles.backBtn}
                accessibilityRole="button"
                accessibilityLabel="Quay về lộ trình 5 giọt nước"
              >
                <ArrowLeft size={18} color="#475569" strokeWidth={2} />
              </Pressable>
              <View style={styles.headerCopy}>
                <Text numberOfLines={1} style={styles.headerTopic}>
                  {topicName || 'HỌC MÁY TÍNH CƠ BẢN'}
                </Text>
                <Text numberOfLines={1} style={styles.headerTitle}>
                  {lessonHeading}
                </Text>
              </View>
            </View>

            <View style={styles.headerRight}>
              <View style={styles.headerProgressGroup}>
                {isWide ? (
                  <View style={styles.headerTrack}>
                    <View
                      style={[
                        styles.headerFill,
                        { width: `${Math.max(headerProgressPct, headerDone > 0 ? 14 : 6)}%` },
                      ]}
                    />
                  </View>
                ) : null}
                <Text numberOfLines={1} style={styles.headerProgressText}>
                  {hasRealMediaOrNoCustomOnly
                    ? (isWide ? `${headerDone}/${headerTotal} câu hỏi` : `${headerDone}/${headerTotal}`)
                    : exercisesList.length > 0
                      ? (isWide ? `${headerDone}/${headerTotal} bài tập` : `${headerDone}/${headerTotal}`)
                      : 'Bài đọc'}
                </Text>
              </View>

              {isWide && !isExerciseOnlyNode ? (
                <View style={styles.xpPerCheckPill}>
                  <Text style={styles.xpPerCheckText}>{`+${VIDEO_CHECK_ANSWER_XP} XP`}</Text>
                </View>
              ) : null}

              <View style={styles.totalXpPill}>
                <Text numberOfLines={1} style={styles.totalXpText}>{`+${userXP} XP`}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* 2. Nội dung cuộn */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.mainGrid, isWide && styles.mainGridWide]}>
            <View style={[styles.leftCol, isWide && hasRealMediaOrNoCustomOnly && styles.leftColWide]}>
              {videoCardNode}
              {!isWide && hasRealMediaOrNoCustomOnly ? quizCardNode : null}
              {summaryCardNode}

              {exercisesList.length > 0 ? (
                <DropletExercisesPanel
                  unitId={unit.id}
                  nodeKey={node.key}
                  exercises={exercisesList}
                  passedExercises={passedExercises}
                  skippedExercises={skippedExercises}
                  onExercisePassed={(res: unknown) => {
                    const payload = res as { passedExercises?: string[]; skippedExercises?: string[] } | undefined;
                    if (Array.isArray(payload?.passedExercises)) {
                      setPassedExercises(payload.passedExercises);
                    }
                    if (Array.isArray(payload?.skippedExercises)) {
                      setSkippedExercises(payload.skippedExercises);
                    }
                    onProgressChanged?.();
                  }}
                  onAdvanceStage={onStartNextStage ? () => {
                    clearAutoResumeTimers();
                    setIsPlaying(false);
                    playerApiRef.current?.pause?.();
                    return onStartNextStage();
                  } : undefined}
                  onCloseWorkspace={() => {
                    clearAutoResumeTimers();
                    setIsPlaying(false);
                    playerApiRef.current?.pause?.();
                    onClose();
                  }}
                  advanceStageLabel="Qua chủ đề"
                  play={play}
                />
              ) : null}
            </View>

            {isWide && hasRealMediaOrNoCustomOnly ? (
              <View style={[styles.rightCol, styles.rightColWide]}>
                {quizCardNode}
              </View>
            ) : null}
          </View>
        </ScrollView>

        {/* 3. Footer cố định khi cuộn (đồng bộ tài khoản trung tâm) */}
        <View style={[styles.lessonFooterBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={[styles.lessonFooterInner, isWide && styles.lessonFooterInnerWide]}>
            <Pressable
              disabled={!canGoPrev}
              onPress={() => {
                if (!canGoPrev) return;
                clearAutoResumeTimers();
                setIsPlaying(false);
                playerApiRef.current?.pause?.();
                void onGoPrevStage?.();
              }}
              style={[styles.footerPrevBtn, !canGoPrev && styles.footerBtnDisabled]}
              accessibilityRole="button"
              accessibilityLabel={prevFooterLabel}
            >
              <ArrowLeft size={16} color={canGoPrev ? '#334155' : '#94A3B8'} />
              <Text
                numberOfLines={1}
                style={[styles.footerPrevText, !canGoPrev && styles.footerPrevTextDisabled]}
              >
                {prevFooterLabel}
              </Text>
            </Pressable>
            <Pressable
              disabled={!canGoNext}
              onPress={() => {
                if (!canGoNext) return;
                clearAutoResumeTimers();
                setIsPlaying(false);
                playerApiRef.current?.pause?.();
                if (nextNode && onStartNextStage) {
                  void onStartNextStage();
                } else {
                  onClose();
                }
              }}
              style={[styles.footerNextBtn, !canGoNext && styles.footerBtnDisabled]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canGoNext }}
              accessibilityLabel={canGoNext ? nextFooterLabel : `${nextFooterLabel} (Chưa hoàn thành bài học)`}
            >
              <Text numberOfLines={1} style={styles.footerNextText}>{nextFooterLabel}</Text>
              {canGoNext ? (
                <ArrowRight size={16} color="#FFFFFF" />
              ) : (
                <Lock size={14} color="#FFFFFF" strokeWidth={2} />
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#F8FAFC',
  },
  orbLeft: {
    position: 'absolute',
    top: 84,
    left: -18,
  },
  orbRight: {
    position: 'absolute',
    top: 64,
    right: 14,
  },
  headerOuter: {
    paddingHorizontal: 10,
    paddingTop: Platform.OS === 'android' ? 6 : 4,
    paddingBottom: 4,
    zIndex: 10,
  },
  headerPill: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  headerCopy: {
    minWidth: 0,
    flex: 1,
  },
  headerTopic: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F172A',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerRight: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  headerProgressGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTrack: {
    width: 78,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  headerFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  headerProgressText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  xpPerCheckPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  xpPerCheckText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
  },
  totalXpPill: {
    borderRadius: 999,
    backgroundColor: brandScale[600],
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  totalXpText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 22,
  },
  scrollContentWide: {
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  mainGrid: {
    gap: 10,
  },
  mainGridWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  leftCol: {
    gap: 10,
  },
  leftColWide: {
    flex: 7,
  },
  rightCol: {
    gap: 10,
  },
  rightColWide: {
    flex: 5,
  },
  cardPad: {
    padding: 11,
    gap: 8,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    flexShrink: 1,
  },
  diffPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 3,
  },
  diffPillBtn: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  diffPillBtnActive: {
    backgroundColor: brandScale[600],
  },
  diffPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  diffPillTextActive: {
    color: '#FFFFFF',
  },
  playerFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    minHeight: 210,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  demoStage: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  demoCenter: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  demoPlayCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: brandScale[600],
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  demoClock: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.9)',
  },
  summaryActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  summaryToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  summaryToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  summaryInnerBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
    gap: 8,
  },
  summaryHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  summaryDesc: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 18,
  },
  stepsList: {
    gap: 8,
    marginTop: 2,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepIndexCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  stepIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  stepBodyText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    color: '#334155',
    lineHeight: 20,
  },
  extraFilesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  extraFileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  extraFileChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    maxWidth: 180,
  },
  quizCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  quizCardTitle: {
    color: '#0F172A',
    fontSize: 15.5,
    fontWeight: '900',
  },
  qTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 12,
  },
  qTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  qTabPillSelected: {
    borderColor: brandScale[600],
    backgroundColor: brandScale[600],
  },
  qTabPillDone: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  qTabPillUnlocked: {
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  qTabPillLocked: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  qTabText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  lockedQuizBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  lockedQuizTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  lockedQuizSub: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  lockedQuizTrack: {
    width: '100%',
    height: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    padding: 1,
  },
  lockedQuizFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  unlockedQuizBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 8,
  },
  quizMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  quizTimeBadge: {
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  quizTimeBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#334155',
  },
  quizPassedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#16A34A',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  quizPassedBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  quizXpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  quizXpBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
  },
  quizPrompt: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 19,
  },
  textInput: {
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  choicesList: {
    gap: 6,
  },
  choiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  choiceBtnPicked: {
    borderColor: brandScale[600],
    backgroundColor: '#FEF2F2',
  },
  choiceLetter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  choiceLetterPicked: {
    backgroundColor: brandScale[600],
  },
  choiceLetterText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  choiceLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 18,
  },
  choiceLabelPicked: {
    color: brandScale[800],
    fontWeight: '700',
  },
  choiceCheckCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  feedbackBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  feedbackSuccess: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  feedbackError: {
    borderColor: '#FECDD3',
    backgroundColor: '#FFF1F2',
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '700',
  },
  quizTapHint: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  screenUploadBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  screenUploadIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenUploadHint: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 18,
  },
  screenPreviewImg: {
    width: '100%',
    height: 170,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  screenUploadActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
  },
  screenUploadPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: brandScale[600],
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 132,
  },
  screenUploadPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  screenUploadSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  screenUploadSecondaryText: {
    color: brandScale[600],
    fontSize: 13,
    fontWeight: '800',
  },
  doneActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  quizFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
  },
  quizFooterText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  exerciseDoneBanner: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
    gap: 12,
  },
  exerciseDoneLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  exerciseDoneText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  exerciseDoneActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fullscreenQuizOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  fullscreenQuizScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  fullscreenQuizInner: {
    width: '100%',
    maxWidth: 520,
  },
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
  footerPrevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    flexShrink: 1,
  },
  footerBtnDisabled: {
    opacity: 0.45,
  },
  footerPrevText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '800',
  },
  footerPrevTextDisabled: {
    color: '#64748B',
  },
  footerNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: brandScale[600],
    flexShrink: 0,
  },
  footerNextText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});

export default VideoLessonWorkspace;
