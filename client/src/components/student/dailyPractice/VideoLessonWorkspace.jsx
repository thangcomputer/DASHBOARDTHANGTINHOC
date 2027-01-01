import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Download,
  ExternalLink,
  FilePenLine,
  Gamepad2,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { buildMediaDownloadUrl, resolveMediaUrl } from '../../../services/api';
import dailyPracticeApi, {
  DAILY_PRACTICE_STATS_EVENT,
  emitDailyPracticeStats,
} from '../../../services/dailyPracticeApi';
import { extractYouTubeId } from '../../../utils/youtubeDuration';
import { preferMaxYouTubeQuality } from '../../lms/LmsBrandedPlayerChrome';
import { setStudyMediaPlaying } from '../../../utils/learningGoal';
import { resolveCurrentStudentId, saveLastStudySession } from '../../../utils/resumeLearning';
import { getGiaSuTinHoc24hThemeAttr } from '../../../utils/giaSuTinHoc24hTheme';
import { gameSounds } from '../../../utils/sound';
import { VIDEO_CHECK_ANSWER_XP } from '../../../utils/dailyPractice';
import {
  findTriggeredVideoCheck,
  sortVideoChecksAsc,
  videoCheckKey,
} from '../../../../../shared/dailyPractice/videoCheckpointPlayback.mjs';
import DropletExercisesPanel from './DropletExercisesPanel';
import { readScreenshot } from './VideoAnswerFx';
import { useReducedMotion } from './animationConstants';
import { useLanguage } from '../../../context/LanguageContext';

export const VIDEO_LESSON_PROGRESS_EVENT = 'dew:video-lesson-progress';

const CONFETTI_OFFSETS = [
  { cx: '-46px', cy: '-42px', cr: '-35deg', color: '#C62828' },
  { cx: '48px', cy: '-44px', cr: '42deg', color: '#F59E0B' },
  { cx: '-58px', cy: '-14px', cr: '-75deg', color: '#38BDF8' },
  { cx: '60px', cy: '-16px', cr: '68deg', color: '#F87171' },
  { cx: '-34px', cy: '22px', cr: '30deg', color: '#FBBF24' },
  { cx: '36px', cy: '24px', cr: '-28deg', color: '#0EA5E9' },
  { cx: '-18px', cy: '-54px', cr: '15deg', color: '#EF4444' },
  { cx: '20px', cy: '-56px', cr: '-20deg', color: '#FECACA' },
];

function buildVideoLessonProgressKey(unitId, nodeKey) {
  const sid = resolveCurrentStudentId() || 'guest';
  return `dew_video_lesson_progress:${sid}:${String(unitId || '')}:${String(nodeKey || 'study')}`;
}

export function readVideoLessonProgress(unitId, nodeKey) {
  if (!unitId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(buildVideoLessonProgressKey(unitId, nodeKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      answeredCount: Math.max(0, Number(parsed.answeredCount) || 0),
      totalQuestions: Math.max(0, Number(parsed.totalQuestions) || 0),
      passedIds: Array.isArray(parsed.passedIds) ? parsed.passedIds.map(String) : [],
      pct: Math.max(0, Math.min(100, Math.round(Number(parsed.pct) || 0))),
    };
  } catch {
    return null;
  }
}

function writeVideoLessonProgress(unitId, nodeKey, payload) {
  if (!unitId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(buildVideoLessonProgressKey(unitId, nodeKey), JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent(VIDEO_LESSON_PROGRESS_EVENT, {
      detail: { unitId: String(unitId), nodeKey: String(nodeKey || 'study'), ...payload },
    }));
  } catch { /* ignore */ }
}

const DEFAULT_SECTION_ORDER = ['content', 'file', 'video', 'practice'];
const DIFFICULTY_LABELS = [
  { key: 'easy', label: 'Dễ' },
  { key: 'medium', label: 'Vừa' },
  { key: 'hard', label: 'Khó' },
];

const FALLBACK_DEMO_DURATION = 23;
/** Thời gian đọc tối thiểu để tính xong bài chỉ có chữ/tệp. */
const READING_LESSON_MIN_MS = 5000;

const FALLBACK_DEFAULT_STEPS = [
  'Mở menu Start bằng cách bấm biểu tượng Windows ở góc dưới màn hình.',
  'Nhấp đúp chuột trái vào biểu tượng để mở ứng dụng hoặc thư mục.',
];

function isDirectVideo(url) {
  return /\.(mp4|webm|ogg|m3u8)(\?|#|$)/i.test(String(url || '')) || /^\/uploads\//.test(String(url || ''));
}

function formatClock(sec) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function normalizeSectionLocks(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const key of DEFAULT_SECTION_ORDER) {
    const val = String(src[key] || '').trim();
    out[key] = ['auto', 'unlocked', 'locked'].includes(val) ? val : 'auto';
  }
  return out;
}

function normalizeConfig(node, diff) {
  const cfg = node?.levelConfigs?.[diff];
  if (cfg) {
    const order = (Array.isArray(cfg.sectionOrder) ? cfg.sectionOrder : DEFAULT_SECTION_ORDER)
      .filter((k) => DEFAULT_SECTION_ORDER.includes(k));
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
  const legacy = diff === 'easy' ? node?.levels?.[0] : null;
  const legacyVid = legacy?.videos?.[0];
  return {
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    hiddenSections: [],
    sequentialSections: true,
    sectionLocks: normalizeSectionLocks(),
    content: { title: legacy?.title || '', description: '', body: legacy?.content || legacyVid?.content || '' },
    files: (legacy?.fileUrl || legacyVid?.fileUrl)
      ? [{
        id: 'legacy-file',
        title: legacy?.fileName || legacyVid?.fileName || 'Tài liệu đính kèm',
        url: legacy?.fileUrl || legacyVid?.fileUrl,
        name: legacy?.fileName || legacyVid?.fileName || 'Tài liệu đính kèm',
      }]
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

function parseQuickSteps(rawBody) {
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

function buildFallbackCheckpoints(durationSec, timingPending = false) {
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

function DemoDesktopPreview({ isPlaying, currentTime }) {
  const showStartMenu = currentTime >= 5;
  return (
    <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#0284C7] via-[#0EA5E9] to-[#1D4ED8] select-none">
      {/* Sóng nền Windows 11 Bloom */}
      <div
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{
          background:
            'radial-gradient(circle at 52% 46%, rgba(56,189,248,0.88) 0%, rgba(37,99,235,0.68) 38%, rgba(30,58,138,0.92) 82%)',
        }}
      />
      <svg viewBox="0 0 800 450" className="pointer-events-none absolute inset-0 h-full w-full opacity-65" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="winPetalA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id="winPetalB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
        </defs>
        <path d="M290 220C290 120 420 55 515 110C585 150 560 275 465 305C375 335 290 295 290 220Z" fill="url(#winPetalA)" />
        <path d="M350 265C325 170 430 95 540 140C620 175 615 295 520 335C435 370 370 335 350 265Z" fill="url(#winPetalB)" opacity="0.82" />
      </svg>

      {/* Biểu tượng Desktop góc trái */}
      <div className="relative z-[1] flex flex-col gap-3 p-4 text-[10px] font-semibold text-white/95 drop-shadow">
        <div className="flex w-14 flex-col items-center gap-1 rounded-lg p-1 bg-white/10 backdrop-blur-xs">
          <div className="h-6 w-6 rounded-md bg-sky-200/90 border border-white/70" />
          <span className="truncate">Recycle Bin</span>
        </div>
        <div className="flex w-14 flex-col items-center gap-1 rounded-lg p-1">
          <div className="h-6 w-6 rounded-md bg-amber-300/95 border border-white/70" />
          <span className="truncate">Bài tập</span>
        </div>
        <div className="flex w-14 flex-col items-center gap-1 rounded-lg p-1">
          <div className="h-6 w-6 rounded-md bg-emerald-300/95 border border-white/70" />
          <span className="truncate">Edge</span>
        </div>
      </div>

      {/* Cửa sổ Start Menu minh họa */}
      <div
        className={`absolute bottom-14 left-1/4 z-[2] w-[54%] max-w-[310px] rounded-2xl border border-white/80 bg-white/90 p-3.5 shadow-2xl backdrop-blur-xl transition-all duration-500 ${showStartMenu ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-4 opacity-85 scale-95'
          }`}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-extrabold text-slate-800">Start · Đã ghim</span>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
            {isPlaying ? 'Đang hướng dẫn' : 'Tạm dừng'}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {['Edge', 'Word', 'Excel', 'Files', 'Paint', 'Calc', 'Notes', 'Help'].map((app, i) => (
            <div key={app} className="flex flex-col items-center gap-1 rounded-xl bg-slate-100/80 p-1.5">
              <div
                className={`h-5 w-5 rounded-md ${i % 3 === 0 ? 'bg-sky-500' : i % 3 === 1 ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
              />
              <span className="text-[8.5px] font-bold text-slate-600">{app}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Thanh Taskbar mờ */}
      <div className="absolute inset-x-0 bottom-0 z-[1] flex h-9 items-center justify-center gap-2 border-t border-white/25 bg-slate-900/35 backdrop-blur-md">
        <span className="grid h-5 w-5 grid-cols-2 gap-0.5 rounded bg-sky-400/90 p-0.5 shadow">
          <span className="bg-white/95 rounded-[1px]" />
          <span className="bg-white/95 rounded-[1px]" />
          <span className="bg-white/95 rounded-[1px]" />
          <span className="bg-white/95 rounded-[1px]" />
        </span>
        <span className="h-5 w-24 rounded-full bg-white/20 px-2 text-[9px] leading-5 text-white/80">
          Tìm kiếm...
        </span>
      </div>
    </div>
  );
}

export function CrystalPadlockSvg() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const shackleId = `dewLockShackle_${uid}`;
  const bodyId = `dewLockBody_${uid}`;
  const glossId = `dewLockGloss_${uid}`;
  const holeId = `dewLockHole_${uid}`;
  return (
    <svg width={72} height={80} viewBox="0 0 96 108" fill="none" className="mx-auto pointer-events-none" aria-hidden="true">
      <defs>
        <linearGradient id={shackleId} x1="28" y1="10" x2="68" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="50%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id={bodyId} x1="18" y1="38" x2="78" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.96} />
          <stop offset="45%" stopColor="#F1F5F9" stopOpacity={0.88} />
          <stop offset="100%" stopColor="#E2E8F0" stopOpacity={0.92} />
        </linearGradient>
        <radialGradient id={glossId} cx="35%" cy="28%" r="55%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.95} />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={holeId} x1="48" y1="54" x2="48" y2="79" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C62828" />
          <stop offset="100%" stopColor="#A61E1E" />
        </linearGradient>
      </defs>
      <path
        d="M31 44V30C31 19.5066 38.6112 11 48 11C57.3888 11 65 19.5066 65 30V44"
        stroke={`url(#${shackleId})`}
        strokeWidth={9.5}
        strokeLinecap="round"
      />
      <path
        d="M33 42V30C33 20.8 39.7 13.5 48 13.5C56.3 13.5 63 20.8 63 30V42"
        stroke="#FFFFFF"
        strokeOpacity={0.72}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <circle cx="48" cy="65" r="28" fill={`url(#${bodyId})`} stroke="#FFFFFF" strokeWidth={3} />
      <circle cx="48" cy="65" r="27" fill={`url(#${glossId})`} />
      <circle cx="48" cy="61" r="6" fill={`url(#${holeId})`} />
      <path d="M44.6 64.5H51.4L53 76.5C53 77.6 52.1 78.5 51 78.5H45C43.9 78.5 43 77.6 43 76.5L44.6 64.5Z" fill={`url(#${holeId})`} />
      <ellipse cx="36" cy="51" rx="7" ry="4" transform="rotate(-28 36 51)" fill="#FFFFFF" fillOpacity={0.78} />
    </svg>
  );
}

function stageFooterLabel(target, dir) {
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

/**
 * Màn hình học bài Giọt Nước 3D (`VideoLessonWorkspace`) khi học viên bấm vào Giọt nước 1 (`Học bài`).
 */
export default function VideoLessonWorkspace({
  topicName = '',
  unit,
  node,
  prevNode = null,
  nextNode = null,
  initialDifficulty = null,
  onClose,
  onProgressChanged,
  onGoPrevStage,
  onStartNextStage,
}) {
  const { t, tr } = useLanguage();
  const completedListInitial = unit?.completedSections || [];
  const [completedSections, setCompletedSections] = useState(completedListInitial);
  const [passedExercises, setPassedExercises] = useState(() => unit?.passedExercises || []);
  const [skippedExercises, setSkippedExercises] = useState(() => unit?.skippedExercises || []);
  const completedSet = useMemo(() => new Set(completedSections), [completedSections]);

  useEffect(() => {
    setCompletedSections(unit?.completedSections || []);
  }, [unit?.completedSections]);

  useEffect(() => {
    setPassedExercises(unit?.passedExercises || []);
  }, [unit?.passedExercises]);

  useEffect(() => {
    setSkippedExercises(unit?.skippedExercises || []);
  }, [unit?.skippedExercises]);

  const isDiffConfigured = useCallback((diff) => {
    const c = normalizeConfig(node, diff);
    return Boolean(c.video?.url || c.content?.body || c.files?.length);
  }, [node]);

  const availableDiffs = useMemo(() => {
    const list = DIFFICULTY_LABELS.filter((item) => isDiffConfigured(item.key));
    return list.length > 0 ? list : [DIFFICULTY_LABELS[0]];
  }, [isDiffConfigured]);

  const [activeDiff, setActiveDiff] = useState(() => {
    if (initialDifficulty && DIFFICULTY_LABELS.some((d) => d.key === initialDifficulty)) {
      return initialDifficulty;
    }
    return availableDiffs[0]?.key || 'easy';
  });

  const cfg = useMemo(() => normalizeConfig(node, activeDiff), [node, activeDiff]);
  const exercisesList = useMemo(() => (Array.isArray(node?.exercises) ? node.exercises : []), [node?.exercises]);
  const hasOwnVideo = Boolean(String(cfg.video?.url || '').trim());
  const hasOwnContentOrFiles = Boolean(String(cfg.content?.body || '').trim() || (cfg.files && cfg.files.length > 0));
  const isExerciseOnlyNode = exercisesList.length > 0 && !hasOwnVideo && !hasOwnContentOrFiles;
  const showSummaryCard = hasOwnContentOrFiles || (exercisesList.length === 0 && node?.icon !== 'clipboard');

  const [userXP, setUserXP] = useState(0);
  const [unitVideosData, setUnitVideosData] = useState(null);
  const [passedIds, setPassedIds] = useState(
    () => new Set(readVideoLessonProgress(unit?.id, node?.key)?.passedIds || []),
  );
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState(0);
  const autoPickedInitialTabRef = useRef(false);
  const [pickedChoicesById, setPickedChoicesById] = useState({});
  const [answerTextsById, setAnswerTextsById] = useState({});
  const [gradingId, setGradingId] = useState('');
  const [feedbackById, setFeedbackById] = useState({}); // { [questionId]: { type: 'success' | 'error', text: string } }
  const [retryWaitSec, setRetryWaitSec] = useState(0);
  const [wrongCheckId, setWrongCheckId] = useState('');

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(() => {
    try {
      const raw = localStorage.getItem('dew_video_volume');
      if (raw !== null && raw !== '') {
        const saved = Number(raw);
        if (Number.isFinite(saved) && saved >= 0 && saved <= 100) return Math.round(saved);
      }
    } catch { /* ignore */ }
    return 80;
  });
  const prevVolumeRef = useRef(volume > 0 ? volume : 80);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [readingDone, setReadingDone] = useState(false);
  // Bài kiểu cũ (nhiều "Bài 1, Bài 2..." chưa chuyển sang 3 mức): máy chủ chỉ mở vòng sau khi mọi bài đều được đánh dấu.
  const legacyLessons = useMemo(() => (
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
    if (!isReadingOnlyLesson) return undefined;
    setSummaryExpanded(true);
    const timer = setTimeout(() => setReadingDone(true), READING_LESSON_MIN_MS);
    return () => clearTimeout(timer);
  }, [isReadingOnlyLesson, unit?.id, node?.key]);
  const [isPlayerHovered, setIsPlayerHovered] = useState(false);
  const [controlsTapped, setControlsTapped] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const hasStartedRef = useRef(false);
  const [ytCurtainVisible, setYtCurtainVisible] = useState(true);
  const hideControlsTimerRef = useRef(null);
  const ytCurtainTimerRef = useRef(null);
  const [currentTime, setCurrentTime] = useState(0);
  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTime;
  const [duration, setDuration] = useState(0);
  const [maxReachedTime, setMaxReachedTime] = useState(0);
  const [showAntiSeekNotice, setShowAntiSeekNotice] = useState(false);
  const reducedMotion = useReducedMotion();
  const [checkpointPulseId, setCheckpointPulseId] = useState('');
  const [xpBurst, setXpBurst] = useState(null);
  const [xpPillPop, setXpPillPop] = useState(false);
  const [mascotCelebrate, setMascotCelebrate] = useState(false);
  const [wrongShake, setWrongShake] = useState(null);
  const [actionFlash, setActionFlash] = useState(null);
  const [screenPreviewsById, setScreenPreviewsById] = useState({});

  const videoSectionRef = useRef(null);
  const quizSectionRef = useRef(null);
  const lastScrolledCheckpointRef = useRef('');
  const celebrationTimerRef = useRef(null);
  const xpPillTimerRef = useRef(null);
  const pulseTimerRef = useRef(null);
  const shakeTimerRef = useRef(null);
  const actionFlashTimerRef = useRef(null);
  const lastActionFlashRef = useRef({ kind: 'play', at: 0 });
  const prevPlayingFlashRef = useRef(isPlaying);
  const playerFrameRef = useRef(null);
  const videoRef = useRef(null);
  const ytMountRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const handleTimeAdvanceRef = useRef(null);
  const syncedSectionsRef = useRef(new Set());
  const videoMarkedRef = useRef(false);
  const pendingPauseRafRef = useRef({ r1: 0, r2: 0 });
  const antiSeekNoticeTimerRef = useRef(null);
  const lastPosSavedAtRef = useRef(0);
  const resumeTargetRef = useRef(0);
  const appliedResumeKeyRef = useRef('');

  const dewPosKey = unit?.id && node?.key ? `dew_video_pos_${unit.id}_${node.key}_${activeDiff}` : '';
  const readDewSavedPos = useCallback((key) => {
    if (!key) return 0;
    try {
      const val = Number(localStorage.getItem(key) || 0);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }, []);

  const cancelPendingYtPause = useCallback(() => {
    const { r1, r2 } = pendingPauseRafRef.current;
    if (r1) window.cancelAnimationFrame(r1);
    if (r2) window.cancelAnimationFrame(r2);
    pendingPauseRafRef.current = { r1: 0, r2: 0 };
  }, []);

  const wakeControlsTemporarily = useCallback(() => {
    setControlsTapped(true);
    if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsTapped(false);
    }, 3200);
  }, []);

  const revealYtCurtainNow = useCallback(() => {
    if (ytCurtainTimerRef.current) {
      window.clearTimeout(ytCurtainTimerRef.current);
      ytCurtainTimerRef.current = null;
    }
    setYtCurtainVisible(true);
  }, []);

  const hideYtCurtainSmoothly = useCallback(() => {
    if (ytCurtainTimerRef.current) return;
    ytCurtainTimerRef.current = window.setTimeout(() => {
      ytCurtainTimerRef.current = null;
      setYtCurtainVisible(false);
    }, 600);
  }, []);

  useEffect(() => () => {
    cancelPendingYtPause();
    if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    if (ytCurtainTimerRef.current) window.clearTimeout(ytCurtainTimerRef.current);
    if (antiSeekNoticeTimerRef.current) window.clearTimeout(antiSeekNoticeTimerRef.current);
    if (actionFlashTimerRef.current) window.clearTimeout(actionFlashTimerRef.current);
  }, [cancelPendingYtPause]);

  const triggerActionFlash = useCallback((kind) => {
    const now = Date.now();
    if (now - lastActionFlashRef.current.at < 300 && lastActionFlashRef.current.kind === kind) return;
    lastActionFlashRef.current = { kind, at: now };
    if (actionFlashTimerRef.current) window.clearTimeout(actionFlashTimerRef.current);
    setActionFlash((prev) => ({ kind, seq: (prev?.seq ?? 0) + 1 }));
    actionFlashTimerRef.current = window.setTimeout(() => {
      actionFlashTimerRef.current = null;
      setActionFlash(null);
    }, 720);
  }, []);

  const triggerAntiSeekNotice = useCallback(() => {
    setShowAntiSeekNotice(true);
    if (antiSeekNoticeTimerRef.current) window.clearTimeout(antiSeekNoticeTimerRef.current);
    antiSeekNoticeTimerRef.current = window.setTimeout(() => {
      antiSeekNoticeTimerRef.current = null;
      setShowAntiSeekNotice(false);
    }, 1800);
  }, []);

  // Tải XP hiện tại & lắng nghe cập nhật XP (ưu tiên studyXpTotal để khớp ví học tập)
  useEffect(() => {
    let alive = true;
    dailyPracticeApi.student.overview()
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
    const onStats = (event) => {
      const nextXp = event?.detail?.studyXpTotal ?? event?.detail?.stats?.studyXpTotal ?? event?.detail?.xpTotal;
      if (typeof nextXp === 'number') {
        setUserXP(nextXp);
      }
    };
    window.addEventListener(DAILY_PRACTICE_STATS_EVENT, onStats);
    return () => {
      alive = false;
      window.removeEventListener(DAILY_PRACTICE_STATS_EVENT, onStats);
    };
  }, []);

  // Khóa cuộn trang nền và phím ESC để quay lại lộ trình
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose?.();
      }
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement && document.fullscreenElement === playerFrameRef.current));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [onClose]);

  // Tải danh sách video & câu hỏi mốc thực tế từ server (bỏ qua nếu hạt chỉ có bài tập)
  useEffect(() => {
    if (!unit?.id || isExerciseOnlyNode) return undefined;
    let alive = true;
    dailyPracticeApi.student.unitVideos(unit.id)
      .then((res) => {
        if (!alive) return;
        setUnitVideosData(res);
      })
      .catch(() => { });
    return () => { alive = false; };
  }, [unit?.id, isExerciseOnlyNode]);

  // Chọn bản ghi video khớp với node/difficulty hiện tại (tuyệt đối không mượn video của hạt khác khi hạt này là bài tập/nội dung riêng không có video)
  const matchedServerVideo = useMemo(() => {
    if (!hasOwnVideo && (exercisesList.length > 0 || node?.icon === 'clipboard' || hasOwnContentOrFiles)) {
      return null;
    }
    const list = [
      ...(unitVideosData?.videos || []),
      ...(unitVideosData?.lesson?.videos || []),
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
  const resolvedDirectUrl = useMemo(() => {
    if (!rawVideoUrl || extractYouTubeId(rawVideoUrl)) return '';
    return isDirectVideo(rawVideoUrl) ? resolveMediaUrl(rawVideoUrl) : '';
  }, [rawVideoUrl]);
  const ytId = useMemo(() => {
    if (!rawVideoUrl || isDirectVideo(rawVideoUrl)) return '';
    return extractYouTubeId(rawVideoUrl);
  }, [rawVideoUrl]);

  // Danh sách câu hỏi mốc (ưu tiên server -> config -> 3 câu mẫu mặc định)
  const checkpoints = useMemo(() => {
    const serverChecks = Array.isArray(matchedServerVideo?.checks) ? matchedServerVideo.checks : [];
    const configChecks = Array.isArray(cfg.video?.checks) ? cfg.video.checks : [];
    const sourceChecks = serverChecks.length > 0 ? serverChecks : configChecks;
    if (sourceChecks.length > 0) {
      return sortVideoChecksAsc(sourceChecks).map((c, idx) => ({
        ...c,
        id: videoCheckKey(c) || `check-${idx + 1}`,
        atSec: Math.max(1, Number(c?.atSec) || (idx + 1) * 6),
        kind: c?.kind || 'choice',
        choices: Array.isArray(c?.choices) ? c.choices : [],
        prompt: c?.prompt || `Câu hỏi kiểm tra nhanh số ${idx + 1}`,
        isLocalFallback: !serverChecks.length || !videoCheckKey(c),
        timingPending: false,
      }));
    }
    const timingPending = Boolean(rawVideoUrl) && duration <= 0;
    return buildFallbackCheckpoints(duration || FALLBACK_DEMO_DURATION, timingPending);
  }, [matchedServerVideo?.checks, cfg.video?.checks, duration, rawVideoUrl]);

  // Đồng bộ câu đã qua từ server (passedCheckIds / check.passed)
  useEffect(() => {
    const next = new Set();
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
        const merged = new Set(prev);
        next.forEach((id) => merged.add(id));
        return merged;
      });
    }
  }, [unitVideosData?.passedCheckIds, matchedServerVideo?.id, matchedServerVideo?.state, checkpoints]);

  useEffect(() => {
    if (retryWaitSec <= 0) return undefined;
    const t = window.setTimeout(() => setRetryWaitSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [retryWaitSec]);

  // Reset đáp án tạm khi đổi mức độ hoặc đổi bài/chặng
  useEffect(() => {
    setPickedChoicesById({});
    setAnswerTextsById({});
    setFeedbackById({});
    setRetryWaitSec(0);
    setWrongCheckId('');
  }, [activeDiff, unit?.id, node?.key]);

  // Đổi mức độ / bài học sẽ khôi phục mốc đã xem dở (nếu có)
  useEffect(() => {
    setIsPlaying(false);
    appliedResumeKeyRef.current = '';
    const savedPos = readDewSavedPos(dewPosKey);
    setCurrentTime(savedPos);
    setMaxReachedTime(savedPos);
    resumeTargetRef.current = savedPos;
    setDuration(rawVideoUrl ? 0 : FALLBACK_DEMO_DURATION);
  }, [activeDiff, unit?.id, node?.key, dewPosKey, readDewSavedPos, rawVideoUrl]);

  // Khôi phục tiến độ đã lưu theo chặng & tự chọn tab câu kế tiếp chưa làm
  useEffect(() => {
    autoPickedInitialTabRef.current = false;
    const saved = readVideoLessonProgress(unit?.id, node?.key);
    setPassedIds(new Set(saved?.passedIds || []));
  }, [unit?.id, node?.key]);

  useEffect(() => {
    if (autoPickedInitialTabRef.current || !checkpoints.length) return;
    const firstPending = checkpoints.findIndex((c) => !passedIds.has(c.id));
    setSelectedQuestionIdx(firstPending >= 0 ? firstPending : 0);
    autoPickedInitialTabRef.current = true;
  }, [checkpoints, passedIds]);

  // Lưu trạng thái học gần nhất cho ResumeLearning
  useEffect(() => {
    if (!unit?.id || !node?.key) return undefined;
    const persist = () => {
      saveLastStudySession({
        kind: 'daily_practice',
        unitId: String(unit.id),
        unitTitle: unit.title || '',
        lessonId: String(matchedServerVideo?.id || node.key),
        lessonTitle: node.label || unit.title || 'Bài 1: Học bài',
        sectionLabel: `Chủ đề ${unit.index || 1} · Học bài`,
        atSec: Math.floor(currentTimeRef.current),
        href: '/student/daily-practice',
      });
    };
    persist();
    const t = window.setInterval(persist, 6000);
    return () => {
      persist();
      window.clearInterval(t);
    };
  }, [unit?.id, unit?.index, unit?.title, node?.key, node?.label, matchedServerVideo?.id]);

  useEffect(() => {
    const key = `dp-workspace:${unit?.id}:${activeDiff}`;
    setStudyMediaPlaying(key, isPlaying);
    return () => setStudyMediaPlaying(key, false);
  }, [isPlaying, unit?.id, activeDiff]);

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
  const antiSeekActive = cfg.video?.antiSeek !== false && !allQuestionsDone;
  const confirmedFloorSec = useMemo(
    () => checkpoints.reduce(
      (acc, chk) => (passedIds.has(chk.id) && Number(chk.atSec) > 0 ? Math.max(acc, Number(chk.atSec)) : acc),
      0,
    ),
    [checkpoints, passedIds],
  );
  resumeTargetRef.current = allQuestionsDone
    ? 0
    : Math.max(readDewSavedPos(dewPosKey), confirmedFloorSec, maxReachedTime);

  useEffect(() => {
    if (!unit?.id || !node?.key || allQuestionsDone || confirmedFloorSec <= 0) return;
    const key = `${unit.id}:${node.key}:${activeDiff}`;
    if (appliedResumeKeyRef.current === key) return;
    appliedResumeKeyRef.current = key;
    setMaxReachedTime((prev) => Math.max(prev, confirmedFloorSec));
    setCurrentTime((prev) => Math.max(prev, confirmedFloorSec));
    if (dewPosKey) {
      try {
        const curSaved = readDewSavedPos(dewPosKey);
        if (confirmedFloorSec > curSaved) localStorage.setItem(dewPosKey, String(confirmedFloorSec));
      } catch { /* ignore */ }
    }
    if (videoRef.current && videoRef.current.currentTime < confirmedFloorSec - 1) {
      try { videoRef.current.currentTime = confirmedFloorSec; } catch { /* ignore */ }
    }
    if (ytPlayerRef.current?.seekTo && (Number(ytPlayerRef.current.getCurrentTime?.()) || 0) < confirmedFloorSec - 1) {
      try { ytPlayerRef.current.seekTo(confirmedFloorSec, true); } catch { /* ignore */ }
    }
  }, [unit?.id, node?.key, activeDiff, allQuestionsDone, confirmedFloorSec, dewPosKey, readDewSavedPos]);
  const lessonPct = hasRealMediaOrNoCustomOnly
    ? (totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0)
    : (exercisesList.length > 0 ? Math.round((exercisesDoneCount / exercisesList.length) * 100) : 0);

  // Lưu tiến độ cục bộ & phát sự kiện cập nhật % cho Giọt nước ngoài lộ trình
  useEffect(() => {
    if (!unit?.id || !node?.key) return;
    if (hasRealMediaOrNoCustomOnly) {
      if (!totalQuestions) return;
      if (answeredCount === 0 && !readVideoLessonProgress(unit.id, node.key)) return;
      writeVideoLessonProgress(unit.id, node.key, {
        answeredCount,
        totalQuestions,
        passedIds: Array.from(passedIds),
        pct: lessonPct,
      });
    } else if (exercisesList.length > 0) {
      if (exercisesDoneCount === 0 && !readVideoLessonProgress(unit.id, node.key)) return;
      writeVideoLessonProgress(unit.id, node.key, {
        answeredCount: exercisesDoneCount,
        totalQuestions: exercisesList.length,
        passedIds: Array.from(passedExercises || []),
        pct: lessonPct,
      });
    }
  }, [unit?.id, node?.key, hasRealMediaOrNoCustomOnly, answeredCount, totalQuestions, passedIds, exercisesList.length, exercisesDoneCount, passedExercises, lessonPct]);

  // Khi hoàn thành đủ tất cả câu hỏi -> đồng bộ server + cập nhật % Giọt nước
  useEffect(() => {
    if (!allQuestionsDone || !unit?.id || !node?.key) return undefined;
    if (!hasRealMediaOrNoCustomOnly && !hasOwnContentOrFiles) {
      onProgressChanged?.();
      return undefined;
    }
    let cancelled = false;

    const syncCompletion = async () => {
      if (matchedServerVideo?.id && !videoMarkedRef.current) {
        videoMarkedRef.current = true;
        try {
          await dailyPracticeApi.student.videoWatched(unit.id, matchedServerVideo.id);
        } catch {
          videoMarkedRef.current = false;
        }
      }
      for (const lesson of legacyLessons) {
        if (lesson.state === 'completed' || lesson.id === matchedServerVideo?.id || syncedSectionsRef.current.has(lesson.id)) continue;
        syncedSectionsRef.current.add(lesson.id);
        try {
          await dailyPracticeApi.student.videoWatched(unit.id, lesson.id);
        } catch {
          syncedSectionsRef.current.delete(lesson.id);
        }
      }
      const diffsToSync = Array.from(new Set([activeDiff, ...availableDiffs.map((d) => d.key)]));
      const sections = ['content', 'file', 'video', 'practice'];
      for (const diffKey of diffsToSync) {
        for (const secKey of sections) {
          if (completedSet.has(`${node.key}:${diffKey}:${secKey}`)) continue;
          const key = `${node.key}:${diffKey}:${secKey}`;
          if (syncedSectionsRef.current.has(key)) continue;
          syncedSectionsRef.current.add(key);
          try {
            const res = await dailyPracticeApi.student.completeSection(unit.id, {
              nodeKey: node.key,
              difficulty: diffKey,
              sectionKey: secKey,
              completed: true,
            });
            if (!cancelled && Array.isArray(res?.completedSections)) {
              setCompletedSections(res.completedSections);
            }
          } catch {
            syncedSectionsRef.current.delete(key);
          }
        }
      }
      if (!cancelled) {
        onProgressChanged?.();
      }
    };

    syncCompletion();
    return () => { cancelled = true; };
  }, [allQuestionsDone, unit?.id, node?.key, activeDiff, availableDiffs, matchedServerVideo?.id, completedSet, onProgressChanged, hasRealMediaOrNoCustomOnly, hasOwnContentOrFiles, legacyLessons]);

  const passedIdsRef = useRef(passedIds);
  passedIdsRef.current = passedIds;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const autoResumeTimerRef = useRef(null);
  const nextQuestionTimerRef = useRef(null);

  const clearAutoResumeTimers = useCallback(() => {
    if (autoResumeTimerRef.current !== null) {
      window.clearTimeout(autoResumeTimerRef.current);
      autoResumeTimerRef.current = null;
    }
    if (nextQuestionTimerRef.current !== null) {
      window.clearTimeout(nextQuestionTimerRef.current);
      nextQuestionTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearAutoResumeTimers, [clearAutoResumeTimers]);

  useEffect(() => () => {
    if (celebrationTimerRef.current) window.clearTimeout(celebrationTimerRef.current);
    if (xpPillTimerRef.current) window.clearTimeout(xpPillTimerRef.current);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
  }, []);

  const triggerCorrectCelebration = useCallback(() => {
    const burstId = Date.now();
    setXpBurst({ id: burstId, xp: VIDEO_CHECK_ANSWER_XP });
    setXpPillPop(true);
    setMascotCelebrate(true);
    if (celebrationTimerRef.current) window.clearTimeout(celebrationTimerRef.current);
    if (xpPillTimerRef.current) window.clearTimeout(xpPillTimerRef.current);
    celebrationTimerRef.current = window.setTimeout(() => {
      celebrationTimerRef.current = null;
      setXpBurst(null);
      setMascotCelebrate(false);
    }, 1050);
    xpPillTimerRef.current = window.setTimeout(() => {
      xpPillTimerRef.current = null;
      setXpPillPop(false);
    }, 550);
  }, []);

  const triggerWrongChoiceShake = useCallback((questionId, choiceIdx) => {
    if (typeof choiceIdx !== 'number') return;
    setWrongShake({ questionId, choiceIdx, seq: Date.now() });
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      shakeTimerRef.current = null;
      setWrongShake(null);
    }, 520);
  }, []);

  const pauseVideo = useCallback(() => {
    clearAutoResumeTimers();
    cancelPendingYtPause();
    setIsPlaying(false);
    if (!hasStartedRef.current) revealYtCurtainNow();
    if (videoRef.current) {
      try { videoRef.current.pause(); } catch { /* ignore */ }
    }
    if (ytPlayerRef.current?.pauseVideo) {
      pendingPauseRafRef.current.r1 = window.requestAnimationFrame(() => {
        pendingPauseRafRef.current.r2 = window.requestAnimationFrame(() => {
          pendingPauseRafRef.current = { r1: 0, r2: 0 };
          try { ytPlayerRef.current?.pauseVideo?.(); } catch { /* ignore */ }
        });
      });
    }
  }, [clearAutoResumeTimers, cancelPendingYtPause, revealYtCurtainNow]);

  const resumePlaybackWithoutRestart = useCallback(() => {
    const d = durationRef.current;
    const t = currentTimeRef.current;
    if (d > 0 && t >= d - 0.4) return;
    cancelPendingYtPause();
    hasStartedRef.current = true;
    setHasStarted(true);
    setIsPlaying(true);
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(100, volumeRef.current)) / 100;
      videoRef.current.muted = isMutedRef.current || volumeRef.current === 0;
      videoRef.current.play?.().catch?.(() => { });
      return;
    }
    if (ytPlayerRef.current?.playVideo) {
      try {
        ytPlayerRef.current.setVolume?.(Math.max(0, Math.min(100, volumeRef.current)));
        if (isMutedRef.current || volumeRef.current === 0) ytPlayerRef.current.mute?.();
        else ytPlayerRef.current.unMute?.();
        ytPlayerRef.current.playVideo();
      } catch { /* ignore */ }
    }
  }, [cancelPendingYtPause]);

  const playVideo = useCallback(() => {
    cancelPendingYtPause();
    const atEnd = duration > 0 && currentTime >= duration - 0.25;
    if (atEnd) {
      setCurrentTime(0);
      if (videoRef.current) {
        try { videoRef.current.currentTime = 0; } catch { /* ignore */ }
      }
      if (ytPlayerRef.current?.seekTo) {
        try { ytPlayerRef.current.seekTo(0, true); } catch { /* ignore */ }
      }
    }
    hasStartedRef.current = true;
    setHasStarted(true);
    setIsPlaying(true);
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(100, volumeRef.current)) / 100;
      videoRef.current.muted = isMutedRef.current || volumeRef.current === 0;
      videoRef.current.play?.().catch?.(() => { });
      return;
    }
    if (ytPlayerRef.current?.playVideo) {
      try {
        ytPlayerRef.current.setVolume?.(Math.max(0, Math.min(100, volumeRef.current)));
        if (isMutedRef.current || volumeRef.current === 0) ytPlayerRef.current.mute?.();
        else ytPlayerRef.current.unMute?.();
        ytPlayerRef.current.playVideo();
      } catch { /* ignore */ }
    }
  }, [cancelPendingYtPause, currentTime, duration]);

  const seekVideoTo = useCallback((sec) => {
    const safeMax = duration > 0 ? duration : FALLBACK_DEMO_DURATION;
    const requested = Math.max(0, Number(sec) || 0);
    const firstPending = checkpoints.find((chk) => !passedIds.has(chk.id));
    const maxCheckpointCap = antiSeekActive && firstPending ? Number(firstPending.atSec) || 0 : safeMax;
    const allowedForwardCap = antiSeekActive ? Math.max(maxReachedTime, currentTime) : safeMax;
    const allowedCap = Math.min(maxCheckpointCap, allowedForwardCap, safeMax);

    if (antiSeekActive && requested > allowedCap + 0.5) {
      triggerAntiSeekNotice();
      return;
    }

    const clamped = Math.max(0, Math.min(requested, allowedCap));

    setCurrentTime(clamped);
    if (videoRef.current) {
      try { videoRef.current.currentTime = clamped; } catch { /* ignore */ }
    }
    if (ytPlayerRef.current?.seekTo) {
      try { ytPlayerRef.current.seekTo(clamped, true); } catch { /* ignore */ }
    }
  }, [duration, antiSeekActive, checkpoints, passedIds, maxReachedTime, currentTime, triggerAntiSeekNotice]);

  const isCheckpointUnlocked = useCallback((chk, idx = -1) => {
    if (!chk) return false;
    if (passedIds.has(chk.id)) return true;
    if (chk.timingPending) return false;
    const index = idx >= 0 ? idx : checkpoints.findIndex((c) => c.id === chk.id);
    if (index > 0 && checkpoints.slice(0, index).some((prev) => !passedIds.has(prev.id))) {
      return false;
    }
    return Math.max(maxReachedTime, currentTime) >= chk.atSec - 0.15;
  }, [checkpoints, passedIds, maxReachedTime, currentTime]);

  // Kiểm tra chạm mốc câu hỏi khi thời gian video tăng lên
  const handleTimeAdvance = useCallback((nextTime) => {
    const t = Math.max(0, Number(nextTime) || 0);
    setCurrentTime(t);
    setMaxReachedTime((prev) => {
      const nextMax = Math.max(prev, t);
      const now = Date.now();
      if (dewPosKey && !allQuestionsDone && now - lastPosSavedAtRef.current >= 900) {
        lastPosSavedAtRef.current = now;
        try { localStorage.setItem(dewPosKey, String(nextMax)); } catch { /* ignore */ }
      }
      return nextMax;
    });

    const pendingChecks = checkpoints.filter((chk) => !chk.timingPending && !passedIdsRef.current.has(chk.id));
    const triggered = findTriggeredVideoCheck(pendingChecks, t);
    if (triggered) {
      pauseVideo();
      const idx = checkpoints.findIndex((c) => c.id === triggered.id);
      if (idx >= 0) setSelectedQuestionIdx(idx);
      setCheckpointPulseId(triggered.id);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => {
        pulseTimerRef.current = null;
        setCheckpointPulseId('');
      }, 2400);
      if (lastScrolledCheckpointRef.current !== triggered.id) {
        lastScrolledCheckpointRef.current = triggered.id;
        quizSectionRef.current?.scrollIntoView?.({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'center',
        });
      }
      const triggerAt = Number(triggered.atSec) || 0;
      if (t > triggerAt + 0.8) {
        if (videoRef.current) videoRef.current.currentTime = triggerAt;
        if (ytPlayerRef.current?.seekTo) ytPlayerRef.current.seekTo(triggerAt, true);
        setCurrentTime(triggerAt);
      }
    } else if (lastScrolledCheckpointRef.current) {
      lastScrolledCheckpointRef.current = '';
    }
  }, [checkpoints, pauseVideo, dewPosKey, allQuestionsDone, reducedMotion]);

  handleTimeAdvanceRef.current = handleTimeAdvance;

  // Khởi tạo YouTube Player nếu URL là YouTube (đồng bộ chuẩn origin + poll giây ổn định)
  useEffect(() => {
    if (!ytId) return undefined;
    let cancelled = false;
    let pollTimer = null;
    hasStartedRef.current = false;
    setHasStarted(false);
    revealYtCurtainNow();

    const stopPoll = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const mountYt = () => {
      if (cancelled || !window.YT?.Player || !ytMountRef.current) return;
      const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
      const iframe = document.createElement('iframe');
      iframe.referrerPolicy = 'origin';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.title = cfg.video?.title || matchedServerVideo?.title || 'Video bài giảng';
      iframe.className = 'absolute left-0 w-full border-0 pointer-events-none';
      // Mở rộng chiều cao iframe +360px và dịch lên -180px: video 16:9 vẫn nằm chính giữa 100% không bị cắt,
      // trong khi thanh tiêu đề, avatar kênh, Chia sẻ, Video khác và logo YouTube bị đẩy hoàn toàn ra ngoài vùng overflow-hidden.
      iframe.style.top = '-180px';
      iframe.style.height = 'calc(100% + 360px)';
      const qs = new URLSearchParams({
        controls: '0',
        disablekb: '1',
        modestbranding: '1',
        rel: '0',
        playsinline: '1',
        iv_load_policy: '3',
        cc_load_policy: '0',
        enablejsapi: '1',
        ...(origin ? { origin } : {}),
      });
      iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(ytId)}?${qs.toString()}`;
      ytMountRef.current.replaceChildren(iframe);

      const player = new window.YT.Player(iframe, {
        videoId: ytId,
        playerVars: {
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          iv_load_policy: 3,
          cc_load_policy: 0,
          enablejsapi: 1,
          ...(origin ? { origin } : {}),
        },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            const target = e.target || player;
            ytPlayerRef.current = target;
            try {
              const frameEl = target?.getIframe?.() || iframe;
              if (frameEl?.style) {
                frameEl.style.position = 'absolute';
                frameEl.style.left = '0';
                frameEl.style.top = '-180px';
                frameEl.style.width = '100%';
                frameEl.style.height = 'calc(100% + 360px)';
                frameEl.style.border = '0';
                frameEl.style.pointerEvents = 'none';
              }
            } catch { /* ignore */ }
            const d = Number(target?.getDuration?.()) || 0;
            if (d > 0) setDuration(d);
            const initResume = Math.max(0, Number(resumeTargetRef.current) || 0);
            if (initResume > 0.5) {
              setCurrentTime(initResume);
              setMaxReachedTime((prev) => Math.max(prev, initResume));
              try { target?.seekTo?.(initResume, true); } catch { /* ignore */ }
            }
            preferMaxYouTubeQuality(target);
            const initVol = volumeRef.current;
            const initMuted = isMutedRef.current;
            try {
              target?.setVolume?.(initVol);
              if (initMuted || initVol === 0) target?.mute?.();
              else target?.unMute?.();
            } catch { /* ignore */ }

            stopPoll();
            pollTimer = window.setInterval(() => {
              if (cancelled || !ytPlayerRef.current) return;
              try {
                const state = ytPlayerRef.current.getPlayerState?.();
                const playing = state === 1;
                const dNow = Number(ytPlayerRef.current.getDuration?.()) || 0;
                const tNow = Number(ytPlayerRef.current.getCurrentTime?.()) || 0;
                if (dNow > 0) setDuration(dNow);
                if (playing) {
                  hasStartedRef.current = true;
                  setHasStarted(true);
                  setIsPlaying(true);
                  hideYtCurtainSmoothly();
                  handleTimeAdvanceRef.current?.(tNow);
                } else if (state === 2) {
                  setIsPlaying(false);
                  if (!hasStartedRef.current) revealYtCurtainNow();
                } else if (state === 0) {
                  setIsPlaying(false);
                  revealYtCurtainNow();
                  if (dNow > 0) handleTimeAdvanceRef.current?.(dNow);
                }
              } catch { /* ignore */ }
            }, 250);
          },
          onStateChange: (e) => {
            if (cancelled || !window.YT?.PlayerState) return;
            if (e.data === window.YT.PlayerState.PLAYING) {
              hasStartedRef.current = true;
              setHasStarted(true);
              setIsPlaying(true);
              hideYtCurtainSmoothly();
              preferMaxYouTubeQuality(e.target);
              const d = Number(e.target?.getDuration?.()) || 0;
              if (d > 0) setDuration(d);
              const t = Number(e.target?.getCurrentTime?.()) || 0;
              handleTimeAdvanceRef.current?.(t);
            } else if (e.data === window.YT.PlayerState.PAUSED) {
              setIsPlaying(false);
              if (!hasStartedRef.current) revealYtCurtainNow();
            } else if (e.data === window.YT.PlayerState.ENDED) {
              setIsPlaying(false);
              revealYtCurtainNow();
              const d = Number(e.target?.getDuration?.()) || duration;
              handleTimeAdvanceRef.current?.(d);
            }
          },
        },
      });
      ytPlayerRef.current = player;
    };

    if (window.YT?.Player) {
      mountYt();
    } else {
      const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        mountYt();
      };
    }

    return () => {
      cancelled = true;
      stopPoll();
      try { ytPlayerRef.current?.destroy?.(); } catch { /* ignore */ }
      ytPlayerRef.current = null;
      if (ytMountRef.current) ytMountRef.current.replaceChildren();
    };
  }, [ytId, unit?.id, activeDiff]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tick timer cho chế độ xem thử minh họa (khi chưa có file video trực tiếp hoặc YouTube)
  useEffect(() => {
    if (!isPlaying || resolvedDirectUrl || ytId) return undefined;
    const timer = window.setInterval(() => {
      const next = Math.min(duration, Number((currentTimeRef.current + 0.25).toFixed(2)));
      currentTimeRef.current = next;
      setCurrentTime(next);
      handleTimeAdvanceRef.current?.(next);
      if (next >= duration) {
        setIsPlaying(false);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isPlaying, resolvedDirectUrl, ytId, duration]);

  const togglePlayPause = () => {
    const isEndedNow = durationRef.current > 0 && currentTimeRef.current >= durationRef.current - 0.35;
    if (isPlaying) {
      if (!isEndedNow && hasStartedRef.current) triggerActionFlash('pause');
      pauseVideo();
    } else {
      if (!isEndedNow) triggerActionFlash('play');
      playVideo();
    }
  };

  useEffect(() => {
    const prev = prevPlayingFlashRef.current;
    if (prev === isPlaying) return;
    prevPlayingFlashRef.current = isPlaying;
    const endedNow = durationRef.current > 0 && currentTimeRef.current >= durationRef.current - 0.35;
    if (endedNow) return;
    if (prev && !isPlaying && hasStartedRef.current) {
      triggerActionFlash('pause');
    } else if (!prev && isPlaying) {
      triggerActionFlash('play');
    }
  }, [isPlaying, triggerActionFlash]);

  const applyVolumeToPlayers = useCallback((vol, muted) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(vol) || 0)));
    if (videoRef.current) {
      videoRef.current.volume = clamped / 100;
      videoRef.current.muted = muted || clamped === 0;
    }
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume?.(clamped);
        if (muted || clamped === 0) ytPlayerRef.current.mute?.();
        else ytPlayerRef.current.unMute?.();
      } catch { /* ignore */ }
    }
  }, []);

  const handleVolumeChange = (nextVal) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(nextVal) || 0)));
    if (clamped > 0) prevVolumeRef.current = clamped;
    setVolume(clamped);
    setIsMuted(clamped === 0);
    try { localStorage.setItem('dew_video_volume', String(clamped)); } catch { /* ignore */ }
    applyVolumeToPlayers(clamped, clamped === 0);
  };

  const toggleMute = () => {
    if (isMuted || volume === 0) {
      const restored = prevVolumeRef.current > 0 ? prevVolumeRef.current : 80;
      setVolume(restored);
      setIsMuted(false);
      try { localStorage.setItem('dew_video_volume', String(restored)); } catch { /* ignore */ }
      applyVolumeToPlayers(restored, false);
    } else {
      prevVolumeRef.current = volume;
      setIsMuted(true);
      applyVolumeToPlayers(volume, true);
    }
  };

  const toggleFullscreen = async () => {
    const el = playerFrameRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen?.();
    } catch { /* ignore */ }
  };

  const handleCorrectAnswerResume = useCallback((questionId) => {
    setRetryWaitSec(0);
    setWrongCheckId('');
    const nextPassed = new Set(passedIdsRef.current);
    nextPassed.add(questionId);
    passedIdsRef.current = nextPassed;
    setPassedIds(nextPassed);
    setCheckpointPulseId('');
    lastScrolledCheckpointRef.current = '';
    triggerCorrectCelebration();

    const hasRemainingFootage = durationRef.current <= 0 || currentTimeRef.current < durationRef.current - 0.4;
    setFeedbackById((prev) => ({
      ...prev,
      [questionId]: {
        type: 'success',
        text: hasRemainingFootage
          ? `Chính xác! Bạn vừa nhận +${VIDEO_CHECK_ANSWER_XP} XP · Đang tiếp tục phát video...`
          : `Chính xác! Bạn vừa nhận +${VIDEO_CHECK_ANSWER_XP} XP.`,
      },
    }));

    clearAutoResumeTimers();
    if (hasRemainingFootage) {
      autoResumeTimerRef.current = window.setTimeout(() => {
        autoResumeTimerRef.current = null;
        resumePlaybackWithoutRestart();
        videoSectionRef.current?.scrollIntoView?.({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'nearest',
        });
      }, 650);
    }

    const nextPendingIdx = checkpoints.findIndex((c) => !nextPassed.has(c.id));
    if (nextPendingIdx >= 0) {
      nextQuestionTimerRef.current = window.setTimeout(() => {
        nextQuestionTimerRef.current = null;
        setSelectedQuestionIdx(nextPendingIdx);
      }, 950);
    }
  }, [checkpoints, clearAutoResumeTimers, reducedMotion, resumePlaybackWithoutRestart, triggerCorrectCelebration]);

  const handleSubmitQuestion = async (choiceOverride = null, targetIdx = null, imageDataUrlOverride = '') => {
    const activeQuestion = targetIdx !== null
      ? (checkpoints[targetIdx] || checkpoints[0])
      : (checkpoints[selectedQuestionIdx] || checkpoints[0]);
    if (!activeQuestion || gradingId || passedIds.has(activeQuestion.id)) return;
    if (wrongCheckId === activeQuestion.id && retryWaitSec > 0) return;
    if (targetIdx !== null && targetIdx !== selectedQuestionIdx) {
      setSelectedQuestionIdx(targetIdx);
    }
    const isScreen = activeQuestion.kind === 'screen';
    const isText = activeQuestion.kind === 'text';
    const isChoice = !isScreen && !isText && (activeQuestion.kind === 'choice' || (activeQuestion.choices && activeQuestion.choices.length > 0));
    const currentPicked = pickedChoicesById[activeQuestion.id] ?? null;
    const currentAnswerText = answerTextsById[activeQuestion.id] || '';
    const chosenIndex = choiceOverride !== null ? choiceOverride : currentPicked;
    if (isScreen && !imageDataUrlOverride) return;
    if (isChoice && chosenIndex == null) return;
    if (isText && !currentAnswerText.trim()) return;

    if (isChoice && choiceOverride !== null) {
      setPickedChoicesById((prev) => ({ ...prev, [activeQuestion.id]: choiceOverride }));
    }

    setGradingId(activeQuestion.id);
    setFeedbackById((prev) => {
      if (!prev[activeQuestion.id]) return prev;
      const next = { ...prev };
      delete next[activeQuestion.id];
      return next;
    });

    try {
      if (!activeQuestion.isLocalFallback && matchedServerVideo?.id) {
        const res = await dailyPracticeApi.student.answerVideoCheck(
          unit.id,
          matchedServerVideo.id,
          activeQuestion.id,
          {
            choiceIndex: chosenIndex,
            text: currentAnswerText,
            ...(imageDataUrlOverride ? { imageDataUrl: imageDataUrlOverride } : {}),
          },
        );
        const nextDisplayXp = typeof res?.studyXpTotal === 'number' ? res.studyXpTotal : res?.profileXp;
        if (typeof nextDisplayXp === 'number') {
          setUserXP(nextDisplayXp);
        }
        if (typeof res?.profileXp === 'number' || typeof res?.studyXpTotal === 'number') {
          emitDailyPracticeStats({
            ...(typeof res?.profileXp === 'number' ? { xpTotal: res.profileXp } : {}),
            ...(typeof res?.studyXpTotal === 'number' ? { studyXpTotal: res.studyXpTotal } : {}),
            ...(typeof res?.purchasedXp === 'number' ? { purchasedXp: res.purchasedXp } : {}),
            ...(typeof res?.dailyXp === 'number' ? { dailyXp: res.dailyXp } : {}),
          });
        }
        if (res?.correct) {
          gameSounds.win();
          handleCorrectAnswerResume(activeQuestion.id);
        } else if (res?.needsReview) {
          gameSounds.win();
          setFeedbackById((prev) => ({
            ...prev,
            [activeQuestion.id]: { type: 'success', text: res?.hint || 'Đã gửi ảnh cho giáo viên xem xét!' },
          }));
          handleCorrectAnswerResume(activeQuestion.id);
        } else {
          gameSounds.wrong();
          triggerWrongChoiceShake(activeQuestion.id, chosenIndex);
          setPickedChoicesById((prev) => ({ ...prev, [activeQuestion.id]: null }));
          setWrongCheckId(activeQuestion.id);
          setRetryWaitSec(5);
          setFeedbackById((prev) => ({
            ...prev,
            [activeQuestion.id]: {
              type: 'error',
              text: res?.hint || (isScreen
                ? 'AI chưa chấp nhận ảnh này. Em chọn ảnh khác rõ hơn nhé!'
                : 'Đáp án chưa chính xác, em thử chọn lại nhé!'),
            },
          }));
        }
        return;
      }

      // Chấm điểm cục bộ cho bộ câu hỏi minh họa khi video chưa cấu hình check trên server
      const isCorrect = isScreen
        ? Boolean(imageDataUrlOverride)
        : isChoice
          ? chosenIndex === (Number(activeQuestion.correctIndex) || 0)
          : currentAnswerText.trim().length > 0;
      if (isCorrect) {
        gameSounds.win();
        setUserXP((prev) => prev + VIDEO_CHECK_ANSWER_XP);
        handleCorrectAnswerResume(activeQuestion.id);
      } else {
        gameSounds.wrong();
        triggerWrongChoiceShake(activeQuestion.id, chosenIndex);
        setPickedChoicesById((prev) => ({ ...prev, [activeQuestion.id]: null }));
        setWrongCheckId(activeQuestion.id);
        setRetryWaitSec(5);
        setFeedbackById((prev) => ({
          ...prev,
          [activeQuestion.id]: { type: 'error', text: activeQuestion.hint || 'Chưa đúng rồi, em xem lại nội dung và chọn đáp án khác nhé!' },
        }));
      }
    } catch (err) {
      if (err?.status === 402) {
        window.dispatchEvent(new CustomEvent(err?.suggestedAction === 'upgrade_plan' || err?.isFreeTier ? 'cms:open-upgrade-plan' : 'cms:open-buy-xp'));
      }
      setFeedbackById((prev) => ({
        ...prev,
        [activeQuestion.id]: { type: 'error', text: err?.message || 'Chưa chấm được câu trả lời, thử lại nhé.' },
      }));
    } finally {
      setGradingId('');
    }
  };

  const handleUploadScreenFile = async (file, questionIdx) => {
    const activeQuestion = checkpoints[questionIdx] || checkpoints[0];
    if (!file || !activeQuestion || gradingId || passedIds.has(activeQuestion.id)) return;
    if (wrongCheckId === activeQuestion.id && retryWaitSec > 0) return;
    try {
      const dataUrl = await readScreenshot(file, () => {});
      setScreenPreviewsById((prev) => ({ ...prev, [activeQuestion.id]: dataUrl }));
      await handleSubmitQuestion(null, questionIdx, dataUrl);
    } catch (err) {
      setFeedbackById((prev) => ({
        ...prev,
        [activeQuestion.id]: { type: 'error', text: err?.message || 'Không đọc được ảnh, em thử chọn ảnh khác nhé!' },
      }));
    }
  };

  const handleDownloadPracticeFile = async () => {
    gameSounds.tap();
    const primaryFile = cfg.files?.[0];
    if (primaryFile?.url) {
      const rawUrl = String(primaryFile.url).trim();
      const isExternal = /^https?:\/\//i.test(rawUrl) && !/\/uploads\//i.test(rawUrl);
      if (isExternal) {
        window.open(rawUrl, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = buildMediaDownloadUrl(rawUrl, primaryFile.name || primaryFile.title || 'bai-tap');
        a.download = primaryFile.name || primaryFile.title || 'bai-tap';
        a.target = '_blank';
        a.rel = 'noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } else {
      // Tạo nhanh file hướng dẫn thực hành .txt nếu chặng chưa đính kèm file mẫu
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
          const res = await dailyPracticeApi.student.completeSection(unit.id, {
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

  const quickSteps = useMemo(() => parseQuickSteps(cfg.content?.body), [cfg.content?.body]);
  const headerTotal = hasRealMediaOrNoCustomOnly ? totalQuestions : Math.max(exercisesList.length, 1);
  const headerDone = hasRealMediaOrNoCustomOnly
    ? answeredCount
    : (exercisesList.length > 0 ? exercisesDoneCount : (completedSet.has(`${node?.key}:${activeDiff}:content`) ? 1 : 0));
  const headerProgressPct = headerTotal > 0 ? Math.round((headerDone / headerTotal) * 100) : 0;
  const timelinePct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;
  const currentCheck = checkpoints[selectedQuestionIdx] || checkpoints[0] || null;
  const isCurrentPassed = currentCheck ? passedIds.has(currentCheck.id) : false;
  const isCurrentUnlocked = currentCheck ? isCheckpointUnlocked(currentCheck, selectedQuestionIdx) : false;
  const currentFeedback = currentCheck ? (feedbackById[currentCheck.id] || null) : null;
  const currentPicked = currentCheck ? (pickedChoicesById[currentCheck.id] ?? null) : null;
  const currentText = currentCheck ? (answerTextsById[currentCheck.id] || '') : '';
  const currentGrading = currentCheck ? gradingId === currentCheck.id : false;
  const gradingBusy = Boolean(gradingId);
  const isUnlockPending = Boolean(currentCheck?.timingPending);
  const unlockTargetSec = isUnlockPending ? 0 : (currentCheck?.atSec || 0);
  const watchedForUnlock = Math.max(maxReachedTime, currentTime);
  const unlockProgressPct = unlockTargetSec > 0
    ? Math.max(0, Math.min(100, Math.round((Math.min(watchedForUnlock, unlockTargetSec) / unlockTargetSec) * 100)))
    : 0;

  return createPortal(
    <div
      data-theme={getGiaSuTinHoc24hThemeAttr()}
      className="fixed inset-0 z-[9200] flex flex-col overflow-hidden !rounded-none lms-canvas dew-student-theme bg-[#F8FAFC]"
      role="dialog"
      aria-modal="true"
      aria-label="Không gian học bài GiaSuTinHoc24h"
    >
      {/* Giọt nước trang trí nền */}
      <div className="pointer-events-none fixed inset-0 hidden overflow-hidden sm:block" aria-hidden="true">
        <div className="dew-water-orb -left-6 top-20 h-16 w-16 opacity-65" />
        <div className="dew-water-orb right-6 top-16 h-12 w-12 opacity-60" />
        <div className="dew-water-orb bottom-12 left-10 h-10 w-10 opacity-50" />
      </div>

      <div className="relative z-10 flex-1 min-h-0 overflow-x-hidden overflow-y-auto px-3 pt-3 pb-6 sm:px-6 sm:pt-5 sm:pb-8">
        {/* 1. Thanh Header kính nổi trên cùng */}
        <header className="mx-auto flex w-full max-w-5xl flex-col gap-2.5 rounded-2xl border border-white/90 bg-white/90 px-3.5 py-2.5 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.06),inset_0_1px_0_#fff] backdrop-blur-xl sm:px-5 sm:py-3 md:flex-row md:items-center md:justify-between md:gap-4">
          {/* Trái */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                pauseVideo();
                onClose?.();
              }}
              aria-label={t('Quay về lộ trình 5 giọt nước', 'Back to 5-droplet path')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm transition hover:scale-105 hover:border-slate-300 hover:text-slate-900 sm:h-10 sm:w-10 cursor-pointer"
            >
              <ArrowLeft size={17} strokeWidth={2.2} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10.5px] font-bold uppercase tracking-wider text-slate-500 sm:text-[11px]">
                {tr(topicName || 'HỌC MÁY TÍNH CƠ BẢN')}
              </p>
              <h2 className="truncate text-[15px] font-bold tracking-tight text-slate-900 sm:text-lg">
                {node?.label && !/^học bài$/i.test(node.label)
                  ? `${tr(node.label)}: ${t(`Chủ đề ${unit?.index || 1}`, `Unit ${unit?.index || 1}`)}`
                  : t(`Bài ${unit?.index || 1}: Chủ đề ${unit?.index || 1}`, `Lesson ${unit?.index || 1}: Unit ${unit?.index || 1}`)}
              </h2>
            </div>
          </div>

          {/* Phải */}
          <div className="flex w-full items-center justify-between gap-2 border-t border-slate-100/90 pt-2 md:w-auto md:shrink-0 md:justify-end md:gap-3 md:border-t-0 md:pt-0">
            <div className="flex min-w-0 flex-1 items-center gap-2 md:flex-none">
              <div className="h-2 min-w-[64px] max-w-[140px] flex-1 overflow-hidden rounded-full bg-slate-200/80 p-0.5 shadow-inner md:w-28 md:flex-none">
                <div
                  className="h-full rounded-full bg-red-600 transition-all duration-300"
                  style={{ width: `${Math.max(headerProgressPct, headerDone > 0 ? 14 : 6)}%` }}
                />
              </div>
              <span className="shrink-0 whitespace-nowrap text-xs font-bold tabular-nums text-slate-600 sm:text-[13px]">
                {hasRealMediaOrNoCustomOnly
                  ? t(`${headerDone}/${headerTotal} câu hỏi`, `${headerDone}/${headerTotal} questions`)
                  : exercisesList.length > 0
                    ? t(`${headerDone}/${headerTotal} bài tập`, `${headerDone}/${headerTotal} exercises`)
                    : t('Bài đọc & Tài liệu', 'Reading & Materials')}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {!isExerciseOnlyNode ? (
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold tabular-nums text-slate-800 sm:px-3 sm:text-xs">
                  +{VIDEO_CHECK_ANSWER_XP} XP
                </span>
              ) : null}

              <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-b from-amber-400 to-amber-500 px-3 py-1 text-[11px] font-bold text-slate-900 shadow-sm tabular-nums sm:px-3.5 sm:py-1.5 sm:text-xs ${xpPillPop ? 'dew-animate-pop' : ''}`}>
                <Sparkles size={12} strokeWidth={2.3} aria-hidden="true" />
                <span>{userXP} XP</span>
              </span>
            </div>
          </div>
        </header>

        {/* 2. Bố cục 1 cột dọc: Video -> Câu hỏi kiểm tra nhanh (2 cột) -> Tóm tắt nội dung bài học */}
        <main className="mx-auto mt-4 flex w-full max-w-5xl flex-col gap-4 sm:mt-5 sm:gap-5">
          {/* Card Video bài giảng */}
          {hasRealMediaOrNoCustomOnly ? (
            <section ref={videoSectionRef} className="dew-card dew-app-card relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900">
                  <Clapperboard size={18} strokeWidth={2} className="text-slate-700" />
                  <h3 className="text-base font-bold tracking-tight">
                    {cfg.video?.title || matchedServerVideo?.title || 'Video 1'}
                  </h3>
                </div>

                {availableDiffs.length > 1 && (
                  <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 p-1 border border-slate-200">
                    {availableDiffs.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveDiff(tab.key)}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${activeDiff === tab.key
                            ? 'bg-red-600 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                          }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Khung phát Video bo góc */}
              <div
                ref={playerFrameRef}
                onMouseEnter={() => setIsPlayerHovered(true)}
                onMouseMove={() => setIsPlayerHovered(true)}
                onMouseLeave={() => {
                  if (hideControlsTimerRef.current) {
                    window.clearTimeout(hideControlsTimerRef.current);
                    hideControlsTimerRef.current = null;
                  }
                  setIsPlayerHovered(false);
                  setControlsTapped(false);
                }}
                onTouchStart={() => wakeControlsTemporarily()}
                className="relative aspect-video overflow-hidden rounded-xl bg-slate-900 shadow-sm"
              >
                {resolvedDirectUrl ? (
                  <video
                    ref={videoRef}
                    src={resolvedDirectUrl}
                    playsInline
                    preload="metadata"
                    muted={isMuted}
                    className="h-full w-full object-cover"
                    onLoadedMetadata={(e) => {
                      const d = Number(e.currentTarget.duration) || 0;
                      if (d > 0) setDuration(d);
                      const initResume = Math.max(0, Number(resumeTargetRef.current) || 0);
                      if (initResume > 0.5 && (!d || initResume < d - 0.5)) {
                        try { e.currentTarget.currentTime = initResume; } catch { /* ignore */ }
                        setCurrentTime(initResume);
                        setMaxReachedTime((prev) => Math.max(prev, initResume));
                      }
                      e.currentTarget.volume = volume / 100;
                      e.currentTarget.muted = isMuted || volume === 0;
                    }}
                    onPlay={() => {
                      hasStartedRef.current = true;
                      setHasStarted(true);
                      setIsPlaying(true);
                    }}
                    onPause={() => setIsPlaying(false)}
                    onEnded={(e) => {
                      setIsPlaying(false);
                      handleTimeAdvance(e.currentTarget.duration || duration);
                    }}
                    onTimeUpdate={(e) => handleTimeAdvance(e.currentTarget.currentTime)}
                  />
                ) : ytId ? (
                  <>
                    <style>{`
                      .dew-yt-clean-host { overflow: hidden !important; background: #080D19 !important; }
                      .dew-yt-clean-host iframe {
                        position: absolute !important;
                        left: 0 !important;
                        top: -180px !important;
                        width: 100% !important;
                        height: calc(100% + 360px) !important;
                        transform: none !important;
                        border: 0 !important;
                        pointer-events: none !important;
                      }
                    `}</style>
                    <div ref={ytMountRef} className="dew-yt-clean-host pointer-events-none absolute inset-0 overflow-hidden bg-black" />
                    {/* Lớp phủ poster che hoàn toàn tiêu đề, logo YouTube & Video khác khi chưa phát / tạm dừng / kết thúc */}
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 z-[1] overflow-hidden bg-slate-950 transition-opacity ${
                        ytCurtainVisible ? 'opacity-100 duration-0' : 'opacity-0 duration-300'
                      }`}
                    >
                      <img
                        src={`https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/maxresdefault.jpg`}
                        alt=""
                        onLoad={(e) => {
                          if (e.currentTarget.naturalWidth <= 120 && e.currentTarget.src.includes('maxresdefault.jpg')) {
                            e.currentTarget.src = `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg`;
                          }
                        }}
                        onError={(e) => {
                          if (e.currentTarget.src.includes('maxresdefault.jpg')) {
                            e.currentTarget.src = `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg`;
                          }
                        }}
                        className="h-full w-full object-contain opacity-90"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-slate-950/45" />
                    </div>
                  </>
                ) : (
                  <DemoDesktopPreview isPlaying={isPlaying} currentTime={currentTime} />
                )}

                {/* Click vào khung video để Play/Pause nhanh */}
                {(() => {
                  const blockingCheckpoint = !isPlaying
                    ? checkpoints.find((chk) => !passedIds.has(chk.id) && currentTime >= (Number(chk.atSec) || 0) - 0.5)
                    : null;
                  const handleOverlayClick = () => {
                    if (blockingCheckpoint) {
                      setCheckpointPulseId(blockingCheckpoint.id);
                      quizSectionRef.current?.scrollIntoView?.({
                        behavior: reducedMotion ? 'auto' : 'smooth',
                        block: 'center',
                      });
                      return;
                    }
                    togglePlayPause();
                  };
                  const isEnded = duration > 0 && currentTime >= duration - 0.35;
                  const showInitialOrEndedOrb = !isPlaying && (!hasStarted || isEnded) && !blockingCheckpoint;
                  return (
                    <>
                      <button
                        type="button"
                        aria-label={isPlaying ? 'Tạm dừng video' : (blockingCheckpoint ? 'Đi tới câu hỏi kiểm tra bên dưới' : 'Phát video')}
                        onClick={handleOverlayClick}
                        className="absolute inset-0 z-[2] cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:outline-slate-400"
                      />

                      {blockingCheckpoint ? (
                        <div className="pointer-events-none absolute inset-x-3 top-3 z-[4] flex justify-center">
                          <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/90 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-lg backdrop-blur-md">
                            <Pause size={12} className="text-white" aria-hidden="true" />
                            <span>Trả lời câu hỏi bên dưới để tiếp tục</span>
                          </span>
                        </div>
                      ) : null}

                      {/* Nút Play / Xem lại bóng 3D chỉ hiện trước khi bắt đầu hoặc khi kết thúc để tránh che nội dung khi tạm dừng ghi bài */}
                      {showInitialOrEndedOrb ? (
                        <div className="pointer-events-none absolute inset-0 z-[4] flex flex-col items-center justify-center">
                          <div className="relative flex items-center justify-center">
                            <span className="lms-play-ripple" aria-hidden="true" />
                            <span className="lms-play-ripple lms-play-ripple--delay" aria-hidden="true" />
                            <div className="lms-play-orb flex h-14 w-14 items-center justify-center text-white sm:h-[76px] sm:w-[76px]">
                              {isEnded ? (
                                <RotateCcw size={28} color="#FFFFFF" strokeWidth={2.4} className="relative z-10 sm:h-8 sm:w-8" />
                              ) : (
                                <Play size={28} fill="#FFFFFF" color="#FFFFFF" className="relative z-10 ml-1 sm:h-[34px] sm:w-[34px]" />
                              )}
                            </div>
                          </div>
                          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/70 px-4 py-1.5 text-xs sm:text-sm font-bold tracking-wide text-white shadow-lg backdrop-blur-md">
                            <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]" aria-hidden="true" />
                            <span>
                              {isEnded
                                ? 'Xem lại bài học'
                                : currentTime > 0.5
                                  ? 'Tiếp tục xem tiếp'
                                  : 'Nhấn để bắt đầu học'}
                            </span>
                          </span>
                        </div>
                      ) : null}

                      {/* Hiệu ứng nháy tròn GiaSuTinHoc24h xanh lá khi Phát / Tạm dừng giữa video (tự mờ sau ~700ms để không che nội dung ghi bài) */}
                      {actionFlash && !showInitialOrEndedOrb ? (
                        <div
                          key={actionFlash.seq}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center"
                        >
                          <div className="lms-play-flash relative flex items-center justify-center">
                            <span className="lms-play-ripple" aria-hidden="true" />
                            <span className="lms-play-ripple lms-play-ripple--delay" aria-hidden="true" />
                            <div className="lms-play-orb flex h-14 w-14 items-center justify-center text-white sm:h-[76px] sm:w-[76px]">
                              {actionFlash.kind === 'pause' ? (
                                <Pause size={26} fill="#FFFFFF" color="#FFFFFF" className="relative z-10 sm:h-8 sm:w-8" />
                              ) : (
                                <Play size={28} fill="#FFFFFF" color="#FFFFFF" className="relative z-10 ml-1 sm:h-[34px] sm:w-[34px]" />
                              )}
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </>
                  );
                })()}

                {/* Thông báo HUD giữa màn hình khi tua vượt đoạn đã xem */}
                {antiSeekActive && showAntiSeekNotice ? (
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-[6] flex items-center justify-center px-4 select-none">
                    <div className="inline-flex items-center gap-2 rounded-2xl bg-black/85 backdrop-blur-md px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-black text-white shadow-2xl border border-white/25">
                      <span className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-red-600 text-white shadow-md">
                        <ShieldAlert size={13} className="sm:scale-110" />
                      </span>
                      <span>Chống tua video</span>
                    </div>
                  </div>
                ) : null}

                {/* Thanh điều khiển custom kiểu Mobile GiaSuTinHoc24h (chỉ hiện khi rê chuột / chạm, ẩn khi rời chuột) */}
                <div
                  className={`absolute inset-x-0 bottom-0 z-[5] bg-gradient-to-t from-[rgba(8,15,28,0.95)] via-[rgba(8,15,28,0.65)] to-transparent px-3 pt-6 pb-2.5 transition-opacity duration-200 ${
                    !isPlaying || isPlayerHovered || controlsTapped
                      ? 'opacity-100 pointer-events-auto'
                      : 'opacity-0 pointer-events-none'
                  }`}
                >
                  {/* Timeline xanh ngọc + các điểm mốc câu hỏi */}
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label="Thanh thời lượng video"
                    aria-valuemin={0}
                    aria-valuemax={Math.round(duration)}
                    aria-valuenow={Math.round(currentTime)}
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                      seekVideoTo(ratio * duration);
                    }}
                    className="relative mb-2 flex h-5 cursor-pointer items-center"
                  >
                    <div className="relative h-[5px] w-full overflow-visible rounded-full bg-white/25 backdrop-blur-sm">
                      {antiSeekActive && duration > 0 ? (
                        <div
                          className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white/35"
                          style={{
                            width: `${Math.min(100, (Math.max(maxReachedTime, currentTime) / Math.max(1, duration)) * 100)}%`,
                          }}
                        />
                      ) : null}
                      <div
                        className="relative h-full rounded-full transition-[width] duration-150"
                        style={{
                          width: `${timelinePct}%`,
                          background: 'linear-gradient(90deg, #F87171 0%, #EF4444 65%, #A61E1E 100%)',
                        }}
                      >
                        <span className="absolute -right-[7px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border-2 border-white bg-white shadow-[0_2px_8px_rgba(0,0,0,0.35)]" />
                      </div>
                    </div>

                    {/* Các điểm mốc câu hỏi trên timeline */}
                    {checkpoints.map((chk, idx) => {
                      if (chk.timingPending || !(chk.atSec > 0)) return null;
                      const posPct = duration > 0 ? Math.max(6, Math.min(95, (chk.atSec / duration) * 100)) : (idx + 1) * 28;
                      const done = passedIds.has(chk.id);
                      const isUnlocked = isCheckpointUnlocked(chk, idx);
                      const firstPendingIdx = checkpoints.findIndex((c) => !passedIds.has(c.id));
                      const isNextTarget = isUnlocked && idx === firstPendingIdx;

                      return (
                        <button
                          key={chk.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedQuestionIdx(idx);
                            if (isUnlocked) seekVideoTo(chk.atSec);
                            else if (antiSeekActive) triggerAntiSeekNotice();
                          }}
                          title={`Câu ${idx + 1} (${formatClock(chk.atSec)})`}
                          style={{ left: `${posPct}%` }}
                          className={`absolute top-1/2 z-[3] flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[10px] font-black tabular-nums transition cursor-pointer ${done
                              ? 'border-white bg-[#16A34A] text-white'
                              : isNextTarget
                                ? 'border-white bg-[#EF4444] text-white'
                                : isUnlocked
                                  ? 'border-white bg-red-600 text-white'
                                  : 'border-white/65 bg-slate-600/90 text-white/95'
                            }`}
                        >
                          {done ? (
                            <Check size={11} strokeWidth={2.5} />
                          ) : isNextTarget ? (
                            <span>{idx + 1}</span>
                          ) : (
                            <Lock size={10} strokeWidth={2.2} />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Hàng nút điều khiển phong cách Mobile GiaSuTinHoc24h */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePlayPause();
                        }}
                        aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                        className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-red-600 hover:bg-red-700 text-white shadow-sm transition active:scale-[0.97] cursor-pointer"
                      >
                        {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
                      </button>

                      <div className="flex items-center gap-1 text-[11.5px] font-extrabold tabular-nums tracking-tight drop-shadow">
                        <span className="text-white">{formatClock(currentTime)}</span>
                        <span className="text-slate-400">/ {formatClock(duration)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFullscreen();
                        }}
                        aria-label={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 cursor-pointer"
                      >
                        {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                      </button>

                      <div
                        className="group relative flex items-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Popover thanh chỉnh âm lượng nổi phía trên khi rê chuột vào nút loa */}
                        <div className="pointer-events-none absolute right-0 bottom-8 z-20 pb-2 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                          <div className="flex items-center gap-2 rounded-full border border-white/20 bg-slate-900/95 px-3 py-1.5 shadow-lg backdrop-blur-sm">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={isMuted ? 0 : volume}
                              onChange={(e) => handleVolumeChange(e.target.value)}
                              aria-label="Điều chỉnh âm lượng"
                              title={`Âm lượng: ${isMuted ? 0 : volume}%`}
                              className="h-1.5 w-20 cursor-pointer accent-red-600"
                            />
                            <span className="w-7 text-right text-[10px] font-extrabold tabular-nums text-slate-200">
                              {isMuted ? 0 : volume}%
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleMute();
                          }}
                          aria-label={isMuted || volume === 0 ? 'Bật âm thanh' : 'Tắt âm thanh'}
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 cursor-pointer"
                        >
                          {isMuted || volume === 0 ? (
                            <VolumeX size={15} />
                          ) : volume < 50 ? (
                            <Volume1 size={15} />
                          ) : (
                            <Volume2 size={15} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {/* Khối 2: Câu hỏi kiểm tra nhanh (hàng tab câu ở trên + lưới đáp án 2 cột bên dưới) */}
          {hasRealMediaOrNoCustomOnly ? (
            <section
              ref={quizSectionRef}
              className={`dew-card dew-app-card relative overflow-visible rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition-shadow duration-300 sm:p-5 ${checkpointPulseId && currentCheck?.id === checkpointPulseId && !isCurrentPassed ? 'dew-checkpoint-active-glow' : ''}`}
            >
              {xpBurst ? (
                <div key={xpBurst.id} aria-hidden="true" className="pointer-events-none absolute left-1/2 top-4 z-30">
                  <span className="dew-xp-fly-badge inline-flex items-center gap-1 rounded-full bg-red-600 px-3.5 py-1 text-xs font-black text-white shadow-md">
                    <Sparkles size={12} /> +{xpBurst.xp} XP
                  </span>
                  {CONFETTI_OFFSETS.map((piece, pIdx) => (
                    <span
                      key={pIdx}
                      className="dew-confetti-piece absolute left-0 top-0 h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: piece.color,
                        '--dew-cx': piece.cx,
                        '--dew-cy': piece.cy,
                        '--dew-cr': piece.cr,
                      }}
                    />
                  ))}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900">
                  <Gamepad2 size={18} strokeWidth={2} className="text-slate-700" />
                  <h3 className="text-[15.5px] font-black tracking-tight">{t('Câu hỏi kiểm tra nhanh', 'Quick check questions')}</h3>
                </div>
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-black tabular-nums text-slate-900">
                  {t(`${answeredCount}/${totalQuestions} câu`, `${answeredCount}/${totalQuestions} questions`)}
                </span>
              </div>

              {/* Hàng pill chọn Câu 1..N đồng bộ Mobile */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
                {checkpoints.map((chk, idx) => {
                  const done = passedIds.has(chk.id);
                  const selected = idx === selectedQuestionIdx;
                  const unlocked = isCheckpointUnlocked(chk, idx);

                  return (
                    <button
                      key={chk.id}
                      type="button"
                      onClick={() => setSelectedQuestionIdx(idx)}
                      className={`inline-flex items-center gap-1 rounded-[10px] border px-2.5 py-1.5 text-[11.5px] font-extrabold tabular-nums transition cursor-pointer ${selected
                        ? 'border-red-600 bg-red-600 text-white'
                        : done
                          ? 'border-green-200 bg-green-50 text-green-700 hover:border-green-300'
                          : unlocked
                            ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            : 'border-slate-200 bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                    >
                      {done ? (
                        <Check size={11} strokeWidth={2.4} />
                      ) : !unlocked ? (
                        <Lock size={11} strokeWidth={2.2} />
                      ) : null}
                      <span>{t(`Câu ${idx + 1}`, `Question ${idx + 1}`)}</span>
                    </button>
                  );
                })}
              </div>

              {/* Nội dung câu hỏi đang chọn */}
              {currentCheck && !isCurrentUnlocked ? (
                <div className="mt-4 space-y-2.5 rounded-[14px] border border-slate-200 bg-slate-50 p-5 text-center">
                  <CrystalPadlockSvg />
                  <div className="space-y-1">
                    <h4 className="text-[15px] font-extrabold text-slate-900">
                      {isUnlockPending
                        ? t(`Phát video để xác định mốc mở Câu ${selectedQuestionIdx + 1}`, `Play the video to locate the checkpoint for Question ${selectedQuestionIdx + 1}`)
                        : t(`Xem video đến mốc ${formatClock(unlockTargetSec)} để mở Câu ${selectedQuestionIdx + 1}`, `Watch the video until ${formatClock(unlockTargetSec)} to unlock Question ${selectedQuestionIdx + 1}`)}
                    </h4>
                    <p className="text-xs font-medium tabular-nums text-slate-500">
                      {isUnlockPending
                        ? t('Mốc câu hỏi sẽ hiển thị ngay khi video tải xong thời lượng.', 'Question checkpoints will appear after the video duration loads.')
                        : t(`Đã xem ${formatClock(Math.min(watchedForUnlock, unlockTargetSec))} / ${formatClock(unlockTargetSec)} - xem tới đâu câu trắc nghiệm mở tới đó.`, `Watched ${formatClock(Math.min(watchedForUnlock, unlockTargetSec))} / ${formatClock(unlockTargetSec)} — checkpoints unlock as you watch.`)}
                    </p>
                  </div>
                  <div className="mx-auto h-2 w-full max-w-sm overflow-hidden rounded-full border border-slate-200 bg-white p-0.5">
                    <div
                      className="h-full rounded-full bg-red-600 transition-all duration-200"
                      style={{ width: `${Math.max(unlockProgressPct, 4)}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => (isPlaying ? pauseVideo() : playVideo())}
                    className="inline-flex w-full max-w-sm items-center justify-center gap-2 rounded-full bg-red-600 hover:bg-red-700 px-5 py-2.5 text-sm font-extrabold text-white transition cursor-pointer"
                  >
                    {isPlaying
                      ? <Pause size={15} fill="currentColor" />
                      : <Play size={15} fill="currentColor" className="ml-0.5" />}
                    <span>{isPlaying ? t('Đang phát video', 'Playing video') : (currentTime > 0.5 ? t('Tạm dừng', 'Pause') : t('Bắt đầu xem video', 'Start watching video'))}</span>
                  </button>
                </div>
              ) : currentCheck ? (
                <div className="mt-4 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 text-[15px] font-bold leading-relaxed text-slate-900">
                      {currentCheck.prompt}
                    </p>
                    {isCurrentPassed ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <CheckCircle2 size={11} strokeWidth={2.2} /> {t('Đã trả lời đúng', 'Answered correctly')}
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-800">
                        <Sparkles size={10} strokeWidth={2} /> Mốc {formatClock(currentCheck.atSec)} · +{VIDEO_CHECK_ANSWER_XP} XP
                      </span>
                    )}
                  </div>

                  {currentCheck.kind === 'text' ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        disabled={isCurrentPassed || gradingBusy || (wrongCheckId === currentCheck.id && retryWaitSec > 0)}
                        value={currentText}
                        onChange={(e) => setAnswerTextsById((prev) => ({ ...prev, [currentCheck.id]: e.target.value }))}
                        placeholder={t('Nhập câu trả lời của em...', 'Type your answer...')}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-red-600 focus:ring-2 focus:ring-red-600/15"
                      />
                      {!isCurrentPassed ? (
                        <button
                          type="button"
                          disabled={gradingBusy || !currentText.trim() || (wrongCheckId === currentCheck.id && retryWaitSec > 0)}
                          onClick={() => handleSubmitQuestion(null, selectedQuestionIdx)}
                          className="dew-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          {currentGrading ? <Loader2 size={14} strokeWidth={2} className="animate-spin" /> : <CheckCircle2 size={14} strokeWidth={2} />}
                          <span>
                            {currentGrading
                              ? 'Đang chấm điểm...'
                              : (wrongCheckId === currentCheck.id && retryWaitSec > 0)
                                ? `Thử lại (${retryWaitSec}s)`
                                : 'Kiểm tra đáp án'}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  ) : currentCheck.kind === 'screen' ? (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-red-300 bg-red-50/70 p-4 text-center">
                      {screenPreviewsById[currentCheck.id] ? (
                        <img
                          src={screenPreviewsById[currentCheck.id]}
                          alt="Ảnh đã tải lên"
                          className="max-h-48 w-full rounded-xl border border-slate-200 bg-white object-contain"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-red-200 bg-red-100 text-red-600">
                          <ImageIcon size={24} strokeWidth={2} />
                        </div>
                      )}
                      {!isCurrentPassed ? (
                        <>
                          <p className="text-xs font-semibold text-slate-600">
                            {currentGrading
                              ? 'AI đang chấm ảnh của em...'
                              : screenPreviewsById[currentCheck.id]
                                ? 'Chưa đạt? Chọn lại ảnh rõ hơn nhé.'
                                : 'Chọn ảnh kết quả hoặc chụp màn hình để AI chấm điểm'}
                          </p>
                          <label
                            className={`dew-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold ${gradingBusy || (wrongCheckId === currentCheck.id && retryWaitSec > 0) ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                          >
                            {currentGrading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} strokeWidth={2.2} />}
                            <span>
                              {currentGrading
                                ? 'AI đang chấm...'
                                : (wrongCheckId === currentCheck.id && retryWaitSec > 0)
                                  ? `Đợi ${retryWaitSec}s...`
                                  : screenPreviewsById[currentCheck.id]
                                    ? 'Chọn ảnh khác'
                                    : 'Tải ảnh lên'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={gradingBusy || (wrongCheckId === currentCheck.id && retryWaitSec > 0)}
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file) void handleUploadScreenFile(file, selectedQuestionIdx);
                              }}
                            />
                          </label>
                        </>
                      ) : null}
                    </div>
                  ) : (
                    <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${wrongCheckId === currentCheck.id && retryWaitSec > 0 ? 'opacity-55' : ''}`}>
                      {(currentCheck.choices || []).map((choice, cIdx) => {
                        const expectedIdx = currentCheck.reviewChoiceIndex ?? currentCheck.correctIndex;
                        const isCorrectOption = isCurrentPassed && expectedIdx != null && cIdx === Number(expectedIdx);
                        const isPicked = currentPicked === cIdx || isCorrectOption;
                        const isShakingWrong = wrongShake?.questionId === currentCheck.id && wrongShake?.choiceIdx === cIdx;
                        const isWaitingRetry = wrongCheckId === currentCheck.id && retryWaitSec > 0;

                        return (
                          <button
                            key={cIdx}
                            type="button"
                            disabled={isCurrentPassed || gradingBusy || isWaitingRetry}
                            onClick={() => handleSubmitQuestion(cIdx, selectedQuestionIdx)}
                            className={`flex w-full items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-sm font-semibold transition sm:px-4 ${isShakingWrong
                              ? 'dew-animate-shake border-rose-400 bg-rose-50 text-rose-900'
                              : isPicked
                                ? 'border-2 border-red-600 bg-red-50 text-red-900 font-bold opacity-100'
                                : isCurrentPassed
                                  ? 'border-slate-200/80 bg-slate-50/70 text-slate-500 opacity-60'
                                  : 'cursor-pointer border-slate-200 bg-white text-slate-800 hover:border-red-300 hover:bg-red-50/40'} disabled:cursor-default`}
                          >
                            <span className={`shrink-0 font-bold ${isPicked ? 'text-red-700' : 'text-slate-700'}`}>
                              {String.fromCharCode(65 + cIdx)}.
                            </span>
                            <span className="min-w-0 flex-1 leading-snug">{choice}</span>
                            {isCorrectOption || (isCurrentPassed && currentPicked === cIdx) ? (
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green-600 text-white">
                                <Check size={12} strokeWidth={2.4} />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {currentFeedback ? (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${currentFeedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-100/80 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-700'}`}
                    >
                      {currentFeedback.type === 'error' && wrongCheckId === currentCheck.id && retryWaitSec > 0
                        ? `${currentFeedback.text} (Đợi ${retryWaitSec}s để chọn lại)`
                        : currentFeedback.text}
                    </div>
                  ) : !isCurrentPassed && currentCheck.hint ? (
                    <p className="max-w-xl rounded-xl bg-amber-50/90 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
                      Gợi ý: {currentCheck.hint}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-4 flex items-center justify-center gap-2 border-t border-slate-100/90 pt-3">
                <img
                  src={allQuestionsDone ? '/mascot/om-trai-tim-vui.webp' : '/mascot/nang-dong.webp'}
                  alt="GiaSuTinHoc24h Mascot"
                  className={`h-6 w-6 shrink-0 object-contain transition-transform ${mascotCelebrate ? 'dew-mascot-happy scale-110' : ''}`}
                />
                <p className="text-[11.5px] font-bold text-slate-600">
                  {allQuestionsDone
                    ? 'Tuyệt vời! Bạn đã đạt 100% Vòng 1 · Giọt nước 1 đã xanh hoàn chỉnh.'
                    : `Hoàn thành đủ ${totalQuestions} câu để đạt 100% Vòng 1`}
                </p>
              </div>
            </section>
          ) : null}

          {/* Card Tóm tắt nội dung bài học (đặt ở dưới câu hỏi) */}
          {showSummaryCard ? (
            <section className="dew-card dew-app-card relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSummaryExpanded((prev) => !prev)}
                  aria-expanded={summaryExpanded}
                  className="flex items-center gap-2 text-left text-slate-900 cursor-pointer group"
                >
                  <FilePenLine size={18} strokeWidth={2} className="text-slate-700" />
                  <h3 className="text-base font-bold tracking-tight group-hover:text-slate-950 transition-colors">
                    {t('Tóm tắt nội dung bài học', 'Lesson content summary')}
                  </h3>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSummaryExpanded((prev) => !prev)}
                    aria-expanded={summaryExpanded}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
                  >
                    <span>{summaryExpanded ? t('Thu gọn', 'Collapse') : t('Xem nội dung', 'View content')}</span>
                    {summaryExpanded ? <ChevronUp size={14} strokeWidth={2.2} /> : <ChevronDown size={14} strokeWidth={2.2} />}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadPracticeFile}
                    className="dew-btn-white inline-flex items-center gap-1.5 text-xs px-4 py-1.5 cursor-pointer"
                  >
                    <Download size={13} strokeWidth={2} />
                    <span>{t('Tải file bài tập', 'Download exercise file')}</span>
                  </button>
                </div>
              </div>

              {summaryExpanded ? (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h4 className="text-sm font-bold text-slate-900">
                    {cfg.content?.title || 'Nội dung 1'}
                  </h4>
                  {cfg.content?.description ? (
                    <p className="mt-1 text-xs font-semibold text-slate-600">{cfg.content.description}</p>
                  ) : null}
                  <ol className="mt-2.5 space-y-2 text-[13.5px] leading-relaxed text-slate-700">
                    {quickSteps.map((step, index) => (
                      <li key={index} className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-[11px] font-bold tabular-nums text-slate-800">
                          {index + 1}
                        </span>
                        <span className="font-medium">{step}</span>
                      </li>
                    ))}
                  </ol>
                  {extraReadingLessons.map((lesson) => (
                    <div key={lesson.id} className="mt-4 border-t border-slate-200 pt-3">
                      <h4 className="text-sm font-bold text-slate-900">{lesson.title}</h4>
                      <ol className="mt-2.5 space-y-2 text-[13.5px] leading-relaxed text-slate-700">
                        {parseQuickSteps(lesson.content).map((step, index) => (
                          <li key={index} className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-[11px] font-bold tabular-nums text-slate-800">
                              {index + 1}
                            </span>
                            <span className="font-medium">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}

                  {cfg.files?.length > 1 ? (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                      {cfg.files.slice(1).map((f, idx) => {
                        const rawUrl = String(f.url || '').trim();
                        const isExternal = /^https?:\/\//i.test(rawUrl) && !/\/uploads\//i.test(rawUrl);
                        return (
                          <a
                            key={f.id || idx}
                            href={isExternal ? rawUrl : buildMediaDownloadUrl(rawUrl, f.name)}
                            {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : { download: f.name })}
                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-50"
                          >
                            {isExternal ? <ExternalLink size={11} strokeWidth={2} /> : <Download size={11} strokeWidth={2} />}
                            <span>{f.title || f.name}</span>
                          </a>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}

          {exercisesList.length > 0 ? (
            <DropletExercisesPanel
              unitId={unit?.id}
              nodeKey={node?.key}
              exercises={exercisesList}
              passedExercises={passedExercises}
              skippedExercises={skippedExercises}
              onExercisePassed={(res) => {
                if (Array.isArray(res?.passedExercises)) {
                  setPassedExercises(res.passedExercises);
                }
                if (Array.isArray(res?.skippedExercises)) {
                  setSkippedExercises(res.skippedExercises);
                }
                onProgressChanged?.();
              }}
              onAdvanceStage={onStartNextStage ? () => {
                pauseVideo();
                return onStartNextStage();
              } : undefined}
              onCloseWorkspace={() => {
                pauseVideo();
                onClose?.();
              }}
              advanceStageLabel="Qua chủ đề"
            />
          ) : null}

          {!hasRealMediaOrNoCustomOnly && allExercisesDone && exercisesList.length === 0 ? (
            <div className="dew-card dew-app-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-5 py-4 shadow-sm">
              <div className="flex items-center gap-2.5 text-sm font-bold text-emerald-900">
                <img src="/mascot/om-trai-tim-vui.webp" alt="GiaSuTinHoc24h Mascot" className="h-9 w-9 shrink-0 object-contain" />
                <span>Tuyệt vời! Bạn đã hoàn thành toàn bộ bài tập trong hạt nước này.</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onClose?.()}
                  className="dew-btn-white px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Quay lại lộ trình
                </button>
                {onStartNextStage ? (
                  <button
                    type="button"
                    onClick={() => onStartNextStage()}
                    className="dew-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Tiếp tục vòng tiếp theo
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </main>
      </div>

      {/* Thanh điều hướng cố định ở đáy màn hình */}
      {(() => {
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
        const canGoNext = !nextNode || (!nextAdminLocked && (nextAdminUnlocked || allQuestionsDone));
        return (
          <footer
            data-lesson-fixed-footer
            className="relative z-20 shrink-0 border-t border-slate-200 bg-white/95 px-3 py-3 shadow-[0_-10px_28px_-14px_rgba(15,23,42,0.16)] backdrop-blur-xl sm:px-6"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 sm:gap-3">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => {
                  if (!canGoPrev) return;
                  pauseVideo();
                  onGoPrevStage();
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 shadow-sm transition hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45 sm:px-4 sm:py-2.5 sm:text-sm cursor-pointer"
              >
                <ArrowLeft size={15} className="sm:h-4 sm:w-4" /> {stageFooterLabel(prevNode, 'prev')}
              </button>
              <button
                type="button"
                disabled={!canGoNext}
                title={!canGoNext ? (isReadingOnlyLesson ? 'Đọc nội dung bài học để mở tiếp' : 'Hoàn thành video và câu hỏi để mở tiếp') : undefined}
                onClick={() => {
                  if (!canGoNext) return;
                  pauseVideo();
                  if (nextNode && onStartNextStage) onStartNextStage();
                  else onClose?.();
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-red-600 hover:bg-red-700 disabled:hover:bg-red-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-45 sm:px-5 sm:py-2.5 sm:text-sm cursor-pointer"
              >
                <span>{stageFooterLabel(nextNode, 'next')}</span>
                {canGoNext
                  ? <ArrowRight size={15} className="sm:h-4 sm:w-4 dew-arrow-nudge" />
                  : <Lock size={14} className="sm:h-4 sm:w-4" />}
              </button>
            </div>
          </footer>
        );
      })()}
    </div>,
    document.body,
  );
}
