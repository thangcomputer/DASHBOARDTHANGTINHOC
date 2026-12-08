import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Play, CheckCircle, Lock, ChevronRight, Clock, Award, BookOpen,
  ArrowLeft, Shield, Users, BarChart2, RefreshCw, GraduationCap,
  PlayCircle, ChevronDown, ChevronUp, Star, AlertCircle, CheckCircle2,
  FileBox, Video, Download, FileText, Plus, Pencil, ExternalLink, Link2
} from 'lucide-react';
import SoftwareLinksTable from './SoftwareLinksTable';
import { useData } from '../context/DataContext';
import {
  filterTrainingItemsBySubject,
  resolveTeacherSubjectIds,
} from '../utils/trainingSubjectFilter';
import api, { downloadMediaFile, resolveMediaUrl, csrfFetch } from '../services/api';
import { htmlToPlainText, sanitizeRichHtml } from '../utils/htmlContent';
import {
  formatLessonDisplayTitle,
  getPlayerCompletionBadgeText,
  isLessonFullyWatched,
  LMS_PLAYER_PROGRESS_BADGE_CLASS,
  normalizeLmsPlayerTab,
} from '../utils/lmsLessonUi';
import LmsPlayerPanels, { LmsTabBar } from './lms/LmsPlayerTabs';
import LmsBrandedPlayerChrome, { preferMaxYouTubeQuality } from './lms/LmsBrandedPlayerChrome';
import {
  applyLmsVolumeToPlayer,
  readLmsMuted,
  readLmsVolume,
  writeLmsMuted,
  writeLmsVolume,
} from '../utils/lmsPlayerPrefs';
import LessonSidebarMeta from './lms/LessonSidebarMeta';
import {
  isLessonAntiSeekEnabled,
  requiredWatchSeconds,
  resolveEffectiveDuration,
  evaluateCompletionRequirement,
  isCompletionRequirementCode,
  LESSON_COMPLETION_REQUIREMENT_MESSAGE,
  PREV_LESSON_REQUIRED_CODE,
} from '../utils/antiSeekPolicy';
import { parseLmsHashQuery } from '../utils/lmsDeepLink';
import { setLmsPlayerOpen } from '../utils/lmsPlayerOverlay';
import {
  readYouTubeDuration,
  resolveYouTubeDisplayDuration,
  syncYouTubePlaybackState,
} from '../utils/youtubeDuration';
import { useToast } from '../utils/useToast';
import { lmsBtn } from '../utils/lmsButtonClass';

const MOCK_COURSES = [
  {
    _id: '1', title: 'Đào tạo Giảng viên Mới', progress: 0,
    videos: [{ title: 'Giới thiệu về Thắng Tin Học', url: 'https://youtube.com/embed/dQw4w9WgXcQ', duration: 635 }, { title: 'Tổng quan công việc', url: 'https://youtube.com/embed/dQw4w9WgXcQ', duration: 920 }],
    files: [{ title: 'Quy trình giảng dạy.PDF', type: 'PDF', size: '2 MB' }, { title: 'Sổ tay Giảng viên.DOCX', type: 'DOCX', size: '1 MB' }],
    notices: ['Chào mừng các bạn đến với TT', 'Hãy xem hết các video trước khi nhận lớp']
  },
  {
    _id: '2', title: 'Kỹ năng Đứng lớp Chuyên sâu', progress: 45,
    videos: [{ title: 'Xử lý tình huống học viên yếu', url: 'https://youtube.com/embed/dQw4w9WgXcQ', duration: 2412 }],
    files: [{ title: 'Quy trình xử lý.DOCX', type: 'DOCX', size: '500 KB' }],
    notices: ['Nhớ nộp bài thu hoạch trước 15/4 ngay sau khi xem video']
  },
  {
    _id: '3', title: 'Khóa học Excel Nâng cao', progress: 100,
    videos: [{ title: 'Hàm logic phức tạp', url: 'https://youtube.com/embed/dQw4w9WgXcQ', duration: 2100 }],
    files: [{ title: 'Bài tập thực hành.XLSX', type: 'EXCEL', size: '3.5 MB' }],
    notices: []
  },
  {
    _id: '4', title: 'Bảo mật và An toàn thông tin', progress: 80,
    videos: [{ title: 'Bảo quản dữ liệu học viên', url: 'https://youtube.com/embed/dQw4w9WgXcQ', duration: 1210 }],
    files: [],
    notices: ['Bắt buộc hoàn thành trong tháng 4']
  }
];

const CircularProgress = ({ progress, size = 112 }) => {
  const isSmall = size < 100;
  const radius = isSmall ? 25 : 35;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;
  let strokeColor = 'text-slate-100';
  let pathColor = 'text-emerald-500';
  if (progress === 0) pathColor = 'text-slate-200';
  else if (progress === 100) pathColor = 'text-emerald-500';

  const viewBoxSize = isSmall ? 64 : 112;
  const center = viewBoxSize / 2;
  const strokeW = isSmall ? 4 : 6;

  return (
    <div className="relative flex items-center justify-center pt-1">
      <svg width={size} height={size} viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`} className="transform -rotate-90">
        <circle cx={center} cy={center} r={radius} stroke="currentColor" strokeWidth={strokeW} fill="transparent" className={strokeColor} />
        <circle cx={center} cy={center} r={radius} stroke="currentColor" strokeWidth={strokeW} fill="transparent"
          strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} strokeLinecap="round"
          className={`${pathColor} transition-all duration-1000 ease-out`} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center flex-col">
        {progress === 100 ? (
          <CheckCircle2 size={isSmall ? 20 : 32} className="text-emerald-500" />
        ) : (
          <span className={`${isSmall ? 'text-xs pb-1 inline-block' : 'text-xl pb-1'} font-black text-slate-800 tracking-tighter`}>{progress}%</span>
        )}
      </div>
    </div>
  );
};

// ─── Helper: Gọi API training-lms ────────────────────────────────────────────
const lmsApiFetch = async (endpoint, options = {}) => {
  // Thử token giảng viên trước, fallback sang admin
  const token =
    localStorage.getItem('teacher_access_token') ||
    localStorage.getItem('admin_access_token') ||
    (() => {
      try { return JSON.parse(localStorage.getItem('teacher_user') || '{}').token; } catch { return null; }
    })() ||
    (() => {
      try { return JSON.parse(localStorage.getItem('admin_user') || '{}').token; } catch { return null; }
    })();

  const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';
  const res = await csrfFetch(`${API_BASE}/training-lms${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  return res.json();
};

// ─── Helper: Extract YouTube ID ──────────────────────────────────────────────
const extractYouTubeId = (url = '') => {
  if (!url) return '';
  const match = url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]+)/);
  return match ? match[1] : url.trim();
};

const clampYtTime = (t, duration) => {
  const n = Math.max(0, Math.floor(Number(t) || 0));
  const d = Math.max(0, Math.floor(Number(duration) || 0));
  if (d <= 1) return 0;
  return Math.min(n, d - 1);
};

const resolveLessonVideoUrl = (lesson) =>
  lesson?.videoUrl || lesson?.url || lesson?.youtubeUrl || lesson?.link || '';

// ─── YOUTUBE PLAYER COMPONENT ────────────────────────────────────────────────
// Logic mới: Cho phép tua nhưng đếm giây XEM THỰC TẾ
// Mở khóa khi đã xem đủ 2/3 tổng thời lượng video
const YouTubePlayerSecure = ({
  videoId, lessonId, courseId, duration: lessonDuration,
  initialWatchedSeconds = 0,
  onVideoEnded, onSaveProgress, onEligibilityReached, onWatchProgress = null, isLocked,
  antiSeekEnabled = true,
  lessonCompleted = false,
  playerApiRef = null,
}) => {
  const playerRef = useRef(null);
  const containerRef = useRef(null);
  const intervalRef = useRef(null);        // Đếm giây thực tế (1s tick)
  const autoSaveTimerRef = useRef(null);   // Auto-save mỗi 30s
  const [isReady, setIsReady] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isTabActive, setIsTabActive] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [maxSeekableUi, setMaxSeekableUi] = useState(0);
  const [volume, setVolume] = useState(() => readLmsVolume(50));
  const [muted, setMuted] = useState(() => readLmsMuted(false));
  const [playerError, setPlayerError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [ytPlaybackQuality, setYtPlaybackQuality] = useState('default');
  const [ytCurtainVisible, setYtCurtainVisible] = useState(true);
  const maxPosRef = useRef(0);
  const seekGuardRef = useRef(false);
  const eligibilitySentRef = useRef(false);
  const uiTickRef = useRef(null);
  const seekUnlockedRef = useRef(false);
  const lessonCompletedRef = useRef(lessonCompleted);
  const antiSeekEnabledRef = useRef(antiSeekEnabled);
  const watchPctSentRef = useRef(-1);
  const bestInitialRef = useRef(0);
  const handleStateChangeRef = useRef(null);
  const isReadyRef = useRef(false);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const uiTimeRef = useRef(0);
  const ytCurtainTimerRef = useRef(null);
  const pendingPauseRafRef = useRef({ r1: 0, r2: 0 });
  volumeRef.current = volume;
  mutedRef.current = muted;

  const cancelPendingYtPause = useCallback(() => {
    const { r1, r2 } = pendingPauseRafRef.current;
    if (r1) window.cancelAnimationFrame(r1);
    if (r2) window.cancelAnimationFrame(r2);
    pendingPauseRafRef.current = { r1: 0, r2: 0 };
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

  const pauseYoutubeBehindCurtain = useCallback(() => {
    cancelPendingYtPause();
    revealYtCurtainNow();
    setIsPlaying(false);
    pendingPauseRafRef.current.r1 = window.requestAnimationFrame(() => {
      pendingPauseRafRef.current.r2 = window.requestAnimationFrame(() => {
        pendingPauseRafRef.current = { r1: 0, r2: 0 };
        try { playerRef.current?.pauseVideo?.(); } catch { void 0; }
      });
    });
  }, [cancelPendingYtPause, revealYtCurtainNow]);

  useEffect(() => () => {
    cancelPendingYtPause();
    if (ytCurtainTimerRef.current) {
      window.clearTimeout(ytCurtainTimerRef.current);
      ytCurtainTimerRef.current = null;
    }
  }, [cancelPendingYtPause]);

  // ── Bộ đếm thực tế ──────────────────────────────────────────────────────────
  const initialLocal = parseInt(sessionStorage.getItem(`lms_watched_${lessonId}`) || "0", 10);
  const bestInitial = Math.max(initialWatchedSeconds, initialLocal);
  bestInitialRef.current = bestInitial;
  lessonCompletedRef.current = lessonCompleted;
  antiSeekEnabledRef.current = antiSeekEnabled;
  const actualWatchedRef = useRef(bestInitial); // Số giây xem thực tế
  const [displayWatched, setDisplayWatched] = useState(bestInitial);
  const [totalDuration, setTotalDuration] = useState(lessonDuration || 0);

  const effectiveDuration = resolveEffectiveDuration(lessonDuration, totalDuration);
  const seekUnlocked = !antiSeekEnabled
    || lessonCompleted
    || (effectiveDuration > 0 && displayWatched >= requiredWatchSeconds(effectiveDuration) && displayWatched > 0);
  seekUnlockedRef.current = seekUnlocked;

  // Reset overlay chỉ khi đổi bài - tránh bật lại nút Play khi cập nhật tiến độ
  useEffect(() => {
    const localSecs = parseInt(sessionStorage.getItem(`lms_watched_${lessonId}`) || '0', 10);
    const bestSecs = Math.max(Number(initialWatchedSeconds) || 0, localSecs);
    actualWatchedRef.current = bestSecs;
    setDisplayWatched(bestSecs);
    setTotalDuration(lessonDuration || 0);
    setHasEnded(false);
    setOverlayVisible(true);
    setIsPlaying(false);
    cancelPendingYtPause();
    revealYtCurtainNow();
    setCurrentTime(0);
    setPlayerError('');
    setIsReady(false);
    isReadyRef.current = false;
    eligibilitySentRef.current = !!lessonCompleted;
    watchPctSentRef.current = -1;
    const savedPos = Number(sessionStorage.getItem(`lms_pos_${lessonId}`) || 0);
    if (!antiSeekEnabled || lessonCompleted) {
      maxPosRef.current = Math.max(0, savedPos, bestSecs, Number(lessonDuration) || 0);
    } else {
      maxPosRef.current = Math.max(0, savedPos);
    }
    setMaxSeekableUi(maxPosRef.current);
    seekGuardRef.current = false;
  }, [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps -- lesson switch only

  useEffect(() => {
    if (!lessonCompleted && antiSeekEnabled) return;
    const full = Number(totalDuration) || Number(effectiveDuration) || 0;
    if (full > maxPosRef.current) {
      maxPosRef.current = full;
      setMaxSeekableUi(full);
    }
  }, [lessonCompleted, antiSeekEnabled, totalDuration, effectiveDuration]);

  useEffect(() => {
    const localSecs = parseInt(sessionStorage.getItem(`lms_watched_${lessonId}`) || '0', 10);
    const bestSecs = Math.max(Number(initialWatchedSeconds) || 0, localSecs);
    if (bestSecs > actualWatchedRef.current) {
      actualWatchedRef.current = bestSecs;
      setDisplayWatched(bestSecs);
    }
  }, [initialWatchedSeconds, lessonId]);

  useEffect(() => {
    if (lessonDuration > 0 && (!totalDuration || totalDuration === 0)) {
      setTotalDuration(lessonDuration);
    }
  }, [lessonDuration, totalDuration]);

  const requiredSeconds = effectiveDuration > 0 ? requiredWatchSeconds(effectiveDuration) : 0;

  // ── Complete khi đủ threshold 2/3 (COMPLETION ≠ SEEK) - chờ player ready ──
  useEffect(() => {
    if (!isReady || !effectiveDuration || !onEligibilityReached) return;
    if (eligibilitySentRef.current) return;
    const completion = evaluateCompletionRequirement({
      watchedSeconds: displayWatched,
      effectiveDuration,
    });
    if (completion.completionEligible && displayWatched > 0) {
      eligibilitySentRef.current = true;
      onEligibilityReached(displayWatched, totalDuration || effectiveDuration);
    }
  }, [isReady, displayWatched, effectiveDuration, totalDuration, onEligibilityReached]);

  // ── Giám sát tab ẩn (không dùng window.blur - iframe YouTube fire blur khi rê/click) ──
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsTabActive(false);
        pauseYoutubeBehindCurtain();
      } else {
        setIsTabActive(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pauseYoutubeBehindCurtain]);

  // ── Khởi tạo YouTube Iframe API - chỉ remount khi đổi bài/video ──
  useEffect(() => {
    if (!videoId || isLocked) return;
    let cancelled = false;
    setPlayerError('');
    setIsReady(false);
    isReadyRef.current = false;

    const resolveResumeAt = (durationSec) => {
      if (lessonCompletedRef.current) return 0;
      const antiOn = antiSeekEnabledRef.current;
      const raw = antiOn ? (maxPosRef.current || 0) : (bestInitialRef.current || 0);
      return clampYtTime(raw, durationSec);
    };

    const initPlayer = () => {
      if (cancelled) return;
      const elId = `yt-player-${lessonId}`;
      if (!document.getElementById(elId)) return;

      if (playerRef.current) {
        try { playerRef.current.destroy(); } catch { /* ignore */ }
        playerRef.current = null;
      }

      const ytId = extractYouTubeId(videoId);
      if (!ytId) {
        setPlayerError('Link video không hợp lệ');
        return;
      }

      const approxDur = Math.max(Number(lessonDuration) || 0, Number(totalDuration) || 0);
      const startAt = resolveResumeAt(approxDur);

      playerRef.current = new window.YT.Player(elId, {
        videoId: ytId,
        playerVars: {
          controls: 0,
          disablekb: 1,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          fs: 0,
          start: startAt,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            setIsReady(true);
            isReadyRef.current = true;
            setPlayerError('');
            const dur = readYouTubeDuration(event.target);
            if (dur > 0) {
              setTotalDuration((prev) => Math.max(prev, dur));
              onWatchProgress?.(lessonId, actualWatchedRef.current, dur);
            }
            preferMaxYouTubeQuality(event.target);
            applyLmsVolumeToPlayer(event.target, volumeRef.current, mutedRef.current);
            const resumeAt = resolveResumeAt(dur || approxDur);
            if (resumeAt > 0) {
              try {
                event.target.seekTo(resumeAt, true);
                setCurrentTime(resumeAt);
              } catch { /* ignore */ }
            }
          },
          onStateChange: (event) => {
            handleStateChangeRef.current?.(event);
          },
          onPlaybackQualityChange: (event) => {
            if (cancelled) return;
            if (event?.data) setYtPlaybackQuality(String(event.data));
          },
          onError: () => {
            setPlayerError('Không phát được video. Kiểm tra link YouTube hoặc quyền nhúng.');
            setIsReady(false);
            isReadyRef.current = false;
          },
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try { if (typeof prev === 'function') prev(); } catch { /* ignore */ }
        initPlayer();
      };
      if (!document.getElementById('yt-api-script')) {
        const tag = document.createElement('script');
        tag.id = 'yt-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
    }

    return () => {
      cancelled = true;
      clearInterval(intervalRef.current);
      clearInterval(autoSaveTimerRef.current);
      clearInterval(uiTickRef.current);
      try { playerRef.current?.destroy?.(); } catch { /* ignore */ }
      playerRef.current = null;
      isReadyRef.current = false;
    };
    // eslint-disable-line react-hooks/exhaustive-deps -- remount only on video/lesson/lock
  }, [videoId, lessonId, isLocked]);

  // ── Đếm giây thực tế khi PLAYING + snap seek vượt maxPos ───────────────────
  const startCounting = useCallback(() => {
    if (intervalRef.current) return;
    intervalRef.current = setInterval(() => {
      try {
        const player = playerRef.current;
        const { duration: syncDur, currentTime: syncTime, rawTime: t } = syncYouTubePlaybackState(
          player,
          Math.max(Number(lessonDuration) || 0, totalDuration),
        );
        if (syncDur > 0) setTotalDuration((prev) => Math.max(prev, syncDur));
        setCurrentTime(syncTime);
        uiTimeRef.current = Number(syncTime) || 0;
        const unlocked = seekUnlockedRef.current;
        if (antiSeekEnabled && !unlocked && !seekGuardRef.current) {
          if (t > maxPosRef.current + 1.25) {
            seekGuardRef.current = true;
            playerRef.current?.seekTo?.(maxPosRef.current, true);
            setTimeout(() => { seekGuardRef.current = false; }, 450);
            return;
          }
          if (t >= maxPosRef.current - 0.35) {
            maxPosRef.current = Math.max(maxPosRef.current, t);
            setMaxSeekableUi(maxPosRef.current);
            sessionStorage.setItem(`lms_pos_${lessonId}`, String(maxPosRef.current));
          }
        } else if (t > maxPosRef.current) {
          maxPosRef.current = t;
          setMaxSeekableUi(t);
          if (antiSeekEnabled) {
            sessionStorage.setItem(`lms_pos_${lessonId}`, String(t));
          }
        }
      } catch { /* ignore */ }

      if (seekGuardRef.current) return;
      actualWatchedRef.current += 1;
      setDisplayWatched(actualWatchedRef.current);
      sessionStorage.setItem(`lms_watched_${lessonId}`, actualWatchedRef.current);
      try {
        const player = playerRef.current;
        const dur = resolveYouTubeDisplayDuration(
          Math.max(Number(lessonDuration) || 0, totalDuration),
          player,
        );
        const req = requiredWatchSeconds(resolveEffectiveDuration(lessonDuration, dur)) || 1;
        const base = dur > 0 ? dur : Math.max(1, Math.round(req * 1.5));
        const pct = Math.min(100, Math.round((actualWatchedRef.current / base) * 100));
        if (pct !== watchPctSentRef.current) {
          watchPctSentRef.current = pct;
          onWatchProgress?.(lessonId, actualWatchedRef.current, dur);
        }
      } catch { /* ignore */ }
    }, 1000);
  }, [lessonId, antiSeekEnabled, onWatchProgress, totalDuration, lessonDuration]);

  const stopCounting = useCallback(() => {
    clearInterval(intervalRef.current);
    intervalRef.current = null;
  }, []);

  // ── Auto-save mỗi 30 giây ────────────────────────────────────────────────────
  useEffect(() => {
    if (!isReady || !lessonId || !courseId) return;
    autoSaveTimerRef.current = setInterval(() => {
      if (actualWatchedRef.current > 0 && onSaveProgress) {
        onSaveProgress(lessonId, actualWatchedRef.current);
      }
    }, 30000);
    return () => clearInterval(autoSaveTimerRef.current);
  }, [isReady, lessonId, courseId, onSaveProgress]);

  useEffect(() => {
    if (!playerApiRef) return undefined;
    playerApiRef.current = {
      getCurrentTime: () => {
        try {
          const live = syncYouTubePlaybackState(playerRef.current, totalDuration).currentTime;
          return Math.max(Number(live) || 0, Number(uiTimeRef.current) || 0);
        } catch {
          return Number(uiTimeRef.current) || 0;
        }
      },
      getDuration: () => {
        try {
          return syncYouTubePlaybackState(playerRef.current, totalDuration).duration;
        } catch {
          return Number(totalDuration) || 0;
        }
      },
    };
    return () => {
      playerApiRef.current = null;
    };
  }, [playerApiRef, isReady, lessonId, totalDuration]);

  const handleStateChange = useCallback((event) => {
    const state = event.data;
    if (state === window.YT.PlayerState.PLAYING) {
      hideYtCurtainSmoothly();
      setOverlayVisible(false);
      setIsPlaying(true);
      setHasEnded(false);
      setPlayerError('');
      // Không gọi preferMaxYouTubeQuality ở đây - pause/seek mỗi PLAYING gây giật
      startCounting();
      if (!totalDuration || totalDuration === 0) {
        const dur = readYouTubeDuration(event.target);
        if (dur > 0) setTotalDuration((prev) => Math.max(prev, dur));
      }
    }
    if (state === window.YT.PlayerState.PAUSED) {
      stopCounting();
      revealYtCurtainNow();
      setIsPlaying(false);
    }
    if (state === window.YT.PlayerState.ENDED) {
      stopCounting();
      revealYtCurtainNow();
      setIsPlaying(false);
      setHasEnded(true);
      setOverlayVisible(true);
      const { duration: finalDur, currentTime: finalTime } = syncYouTubePlaybackState(
        event.target,
        Math.max(Number(lessonDuration) || 0, totalDuration),
      );
      if (finalDur > 0) setTotalDuration(finalDur);
      setCurrentTime(finalTime);
      const reqSecs = requiredWatchSeconds(resolveEffectiveDuration(lessonDuration, finalDur));
      const isEligibleEnd = lessonCompletedRef.current
        || (finalDur > 0 && ((reqSecs > 0 && actualWatchedRef.current >= reqSecs) || finalDur - actualWatchedRef.current <= 5));
      if (finalDur > 0 && isEligibleEnd && actualWatchedRef.current < finalDur) {
        actualWatchedRef.current = finalDur;
        setDisplayWatched(finalDur);
        sessionStorage.setItem(`lms_watched_${lessonId}`, String(finalDur));
        onWatchProgress?.(lessonId, finalDur, finalDur);
      }
      onSaveProgress?.(lessonId, actualWatchedRef.current);
      if (onVideoEnded) {
        onVideoEnded(actualWatchedRef.current, finalDur);
      }
    }
  }, [onVideoEnded, onWatchProgress, onSaveProgress, lessonId, startCounting, stopCounting, totalDuration, lessonDuration, hideYtCurtainSmoothly, revealYtCurtainNow]);
  handleStateChangeRef.current = handleStateChange;

  const handlePlayClick = useCallback(() => {
    if (!isReadyRef.current || !playerRef.current?.playVideo) {
      setPlayerError((prev) => prev || 'Đang tải video, thử lại sau 1–2 giây…');
      return;
    }
    try {
      cancelPendingYtPause();
      playerRef.current.playVideo();
      setOverlayVisible(false);
      setPlayerError('');
    } catch {
      setPlayerError('Không phát được video. Thử tải lại trang.');
    }
  }, [cancelPendingYtPause]);

  useEffect(() => {
    clearInterval(uiTickRef.current);
    if (!isPlaying) return undefined;
    uiTickRef.current = setInterval(() => {
      try {
        const player = playerRef.current;
        const { duration: syncDur, currentTime: syncTime, rawTime: t } = syncYouTubePlaybackState(
          player,
          Math.max(Number(lessonDuration) || 0, totalDuration),
        );
        if (syncDur > 0) setTotalDuration((prev) => Math.max(prev, syncDur));
        setCurrentTime(syncTime);
        uiTimeRef.current = Number(syncTime) || 0;
        const unlocked = seekUnlockedRef.current;
        if (antiSeekEnabled && !unlocked) {
          if (seekGuardRef.current) return;
          if (t > maxPosRef.current + 1.25) {
            seekGuardRef.current = true;
            playerRef.current?.seekTo?.(maxPosRef.current, true);
            uiTimeRef.current = maxPosRef.current;
            setCurrentTime(maxPosRef.current);
            setTimeout(() => { seekGuardRef.current = false; }, 450);
            return;
          }
          if (t > maxPosRef.current) {
            maxPosRef.current = t;
            setMaxSeekableUi(t);
            sessionStorage.setItem(`lms_pos_${lessonId}`, String(t));
          }
        } else if (t > maxPosRef.current) {
          maxPosRef.current = t;
          setMaxSeekableUi(t);
        }
      } catch { /* ignore */ }
    }, 250);
    return () => clearInterval(uiTickRef.current);
  }, [isPlaying, antiSeekEnabled, lessonId, lessonDuration, totalDuration]);

  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch { /* ignore */ }
  }, []);

  if (isLocked) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-900 to-slate-800 flex flex-col items-center justify-center gap-4 rounded-2xl">
        <div className="w-20 h-20 bg-slate-700/60 rounded-2xl flex items-center justify-center border border-slate-600/40">
          <Lock size={36} className="text-slate-400" />
        </div>
        <p className="text-slate-400 font-bold text-sm">Hoàn thành bài trước để mở khóa</p>
      </div>
    );
  }

  const yId = extractYouTubeId(videoId);

  return (
    <div className="flex flex-col w-full h-full min-h-0">
      <div
        ref={containerRef}
        className={`relative w-full h-full min-h-0 overflow-hidden bg-black shadow-lg group ${isFullscreen ? 'rounded-none' : 'lg:rounded-2xl'}`}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="lms-yt-crop absolute inset-0 overflow-hidden" style={{ pointerEvents: 'none' }}>
          <div
            id={`yt-player-${lessonId}`}
            className="w-full h-full"
          />
        </div>

        {/* Lớp phủ poster che hoàn toàn giao diện thừa của YouTube khi chưa phát, tạm dừng hoặc kết thúc */}
        {yId ? (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-[2] overflow-hidden bg-slate-950 transition-opacity ${
              ytCurtainVisible || !isPlaying || overlayVisible || hasEnded ? 'opacity-100 duration-0' : 'opacity-0 duration-200'
            }`}
          >
            <img
              src={`https://i.ytimg.com/vi/${encodeURIComponent(yId)}/maxresdefault.jpg`}
              alt=""
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth <= 120 && e.currentTarget.src.includes('maxresdefault.jpg')) {
                  e.currentTarget.src = `https://i.ytimg.com/vi/${encodeURIComponent(yId)}/hqdefault.jpg`;
                }
              }}
              onError={(e) => {
                if (e.currentTarget.src.includes('maxresdefault.jpg')) {
                  e.currentTarget.src = `https://i.ytimg.com/vi/${encodeURIComponent(yId)}/hqdefault.jpg`;
                }
              }}
              className="h-full w-full object-contain opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-slate-950/45" />
          </div>
        ) : null}

        <LmsBrandedPlayerChrome
          overlayVisible={overlayVisible}
          hasEnded={hasEnded}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={totalDuration}
          maxSeekable={maxSeekableUi}
          antiSeekEnabled={antiSeekEnabled}
          seekUnlocked={seekUnlocked}
          volume={volume}
          muted={muted}
          onPlay={handlePlayClick}
          onPause={pauseYoutubeBehindCurtain}
          onSeek={(t) => {
            try {
              const unlocked = seekUnlockedRef.current;
              const cap = (antiSeekEnabled && !unlocked)
                ? Math.max(maxPosRef.current, currentTime)
                : Number.POSITIVE_INFINITY;
              const capped = (antiSeekEnabled && !unlocked) ? Math.min(t, cap) : t;
              seekGuardRef.current = true;
              playerRef.current?.seekTo?.(capped, true);
              setCurrentTime(capped);
              setTimeout(() => { seekGuardRef.current = false; }, 500);
            } catch { /* ignore */ }
          }}
          onVolumeChange={(v) => {
            setVolume(v);
            setMuted(v === 0);
            writeLmsVolume(v);
            writeLmsMuted(v === 0);
            try {
              playerRef.current?.setVolume?.(v);
              if (v > 0) playerRef.current?.unMute?.();
              else playerRef.current?.mute?.();
            } catch { /* ignore */ }
          }}
          onToggleMute={() => {
            try {
              if (muted) {
                playerRef.current?.unMute?.();
                const nextVol = volume || 50;
                playerRef.current?.setVolume?.(nextVol);
                setMuted(false);
                writeLmsMuted(false);
                if (volume === 0) {
                  setVolume(50);
                  writeLmsVolume(50);
                }
              } else {
                playerRef.current?.mute?.();
                setMuted(true);
                writeLmsMuted(true);
              }
            } catch { /* ignore */ }
          }}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          getPlayer={() => playerRef.current}
          actualPlaybackQuality={ytPlaybackQuality}
        />

        {!isTabActive && !overlayVisible && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/80 text-center px-4 rounded-none lg:rounded-2xl">
            <div className="w-16 h-16 bg-amber-500/20 rounded-full flex items-center justify-center border border-amber-500/40 mb-4">
              <AlertCircle size={32} className="text-amber-400" />
            </div>
            <h3 className="text-white text-lg font-bold mb-2">Đã tạm dừng tính thời gian</h3>
            <p className="text-slate-300 text-xs max-w-xs font-medium">Vui lòng giữ tương tác và không rời khỏi trình duyệt để hệ thống tiếp tục ghi nhận tiến độ.</p>
          </div>
        )}

        {!isReady && (
          <div className="absolute inset-0 z-20 bg-slate-900 flex items-center justify-center rounded-none lg:rounded-2xl">
            <div className="flex flex-col items-center gap-4">
              <div className="w-12 h-12 border-[3px] border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
              <p className="text-slate-400 font-semibold text-xs animate-pulse tracking-widest ">Đang tải video...</p>
            </div>
          </div>
        )}
        {playerError ? (
          <div className="absolute bottom-16 left-3 right-3 z-40 rounded-lg bg-amber-500/15 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 font-semibold text-center">
            {playerError}
          </div>
        ) : null}

        {hasEnded && !overlayVisible && (
          <div className="absolute top-3 right-3 z-20 bg-emerald-500 text-white px-3 py-1.5 rounded-xl font-bold text-[11px] flex items-center gap-1.5 shadow-lg">
            <CheckCircle size={12} /> Đã xem xong
          </div>
        )}
        {!overlayVisible && !hasEnded && (
          <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap gap-1.5 justify-between pointer-events-none">
            <span className={`text-[10px] px-2.5 py-1 rounded-full border backdrop-blur-md font-bold ${antiSeekEnabled
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              }`}>
              {antiSeekEnabled ? 'Chống tua đang bật' : 'Tua tự do'}
            </span>
            {requiredSeconds > 0 || effectiveDuration > 0 ? (
              <span className={`text-[10px] px-2.5 py-1 rounded-full border backdrop-blur-md font-bold ${lessonCompleted || displayWatched >= requiredSeconds || seekUnlocked
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : LMS_PLAYER_PROGRESS_BADGE_CLASS
                }`}>
                {getPlayerCompletionBadgeText({
                  lessonCompleted,
                  displayWatched,
                  effectiveDuration,
                  requiredWatchSecondsFn: requiredWatchSeconds,
                })}
              </span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};

// ─── LESSON SIDEBAR ITEM ─────────────────────────────────────────────────────
const LessonItem = ({ lesson, index, isCurrent, onClick }) => {
  const mins = lesson.duration ? Math.floor(lesson.duration / 60) : 0;
  const secs = lesson.duration ? String(lesson.duration % 60).padStart(2, '0') : '00';
  const fullyWatched = isLessonFullyWatched(lesson);

  return (
    <div
      onClick={() => lesson.isUnlocked && onClick(lesson)}
      title={!lesson.isUnlocked ? 'Hoàn thành bài trước để mở bài này' : undefined}
      className={`flex items-start gap-3 px-5 py-4 border-b border-slate-100 transition-all relative
        ${!lesson.isUnlocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        ${isCurrent ? 'bg-emerald-50 border-l-4 border-l-emerald-500' : fullyWatched ? 'bg-slate-50 border-l-4 border-l-transparent' : 'bg-white hover:bg-slate-50 border-l-4 border-l-transparent'}
      `}
    >
      {/* Status Icon - tick chỉ khi xem đủ 100% */}
      <div className="mt-0.5 flex-shrink-0">
        {isCurrent ? (
          <div className="w-[18px] h-[18px] rounded-full border-2 border-emerald-600 flex items-center justify-center">
            <div className="w-2 h-2 bg-emerald-600 rounded-full animate-ping" />
          </div>
        ) : fullyWatched ? (
          <CheckCircle size={18} className="text-emerald-600" />
        ) : !lesson.isUnlocked ? (
          <Lock size={16} className="text-slate-400" />
        ) : (
          <PlayCircle size={18} className="text-slate-300" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <h4 className={`text-sm leading-snug line-clamp-2 ${isCurrent ? 'text-emerald-700 font-black' : fullyWatched ? 'text-slate-500 font-semibold' : 'text-slate-700 font-bold'}`}>
          {formatLessonDisplayTitle(lesson.title, index)}
        </h4>
        {lesson.duration ? (
          <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-1 font-semibold">
            <Clock size={9} /> {mins}:{secs}
          </span>
        ) : null}
      </div>

      {fullyWatched && !isCurrent && (
        <div className="flex-shrink-0 w-5 h-5 bg-emerald-500/20 rounded-full flex items-center justify-center">
          <CheckCircle size={10} className="text-emerald-400" />
        </div>
      )}
    </div>
  );
};

// ─── ADMIN PROGRESS PANEL ────────────────────────────────────────────────────
const AdminProgressPanel = ({ courseId }) => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await lmsApiFetch(`/admin/progress/${courseId}`);
      if (res.success) setData(res.data);
    } catch { void 0 }
    setLoading(false);
  };

  useEffect(() => { if (courseId) load(); }, [courseId]);

  return (
    <div className="bg-white rounded-[32px] border border-gray-100 overflow-hidden">
      <div className="px-8 py-6 bg-gradient-to-r from-emerald-800 to-slate-900 flex items-center justify-between">
        <div className="flex items-center gap-3 text-white">
          <Users size={20} />
          <h3 className="font-black text-base  tracking-wide">Tiến độ Giảng viên</h3>
        </div>
        <button onClick={load} className="text-slate-400 hover:text-white transition-colors">
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-400">Đang tải...</div>
      ) : data.length === 0 ? (
        <div className="p-10 text-center text-slate-300 text-sm">Chưa có dữ liệu</div>
      ) : (
        <div className="divide-y divide-gray-50">
          {data.map(t => (
            <div key={t.teacherId} className="px-6 py-4 flex items-center gap-4 hover:bg-gray-50 transition-colors">
              <div className="w-10 h-10 bg-emerald-100 rounded-2xl flex items-center justify-center font-black text-emerald-700 text-sm flex-shrink-0">
                {(t.teacherName || 'GV')[0]}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-slate-800 text-sm truncate">{t.teacherName}</p>
                <p className="text-[10px] text-slate-400">{t.teacherPhone}</p>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <div className="text-right">
                  <p className="text-xs font-black text-slate-700">
                    {t.completedLessons}/{t.totalLessons} bài
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${t.isCertified ? 'bg-emerald-500' : 'bg-emerald-500'}`}
                        style={{ width: `${t.progressPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-black text-slate-500">{t.progressPct}%</span>
                  </div>
                </div>
                {t.isCertified ? (
                  <div className="w-8 h-8 bg-emerald-100 rounded-xl flex items-center justify-center">
                    <Award size={16} className="text-emerald-600" />
                  </div>
                ) : (
                  <div className="w-8 h-8 bg-gray-100 rounded-xl flex items-center justify-center">
                    <Lock size={14} className="text-gray-400" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────
const TeacherTrainingLMS = ({ isAdmin = false }) => {
  const { trainingData, setTrainingData, examSubjectsCatalog } = useData() || { trainingData: { videos: [], guides: [], files: [] } };
  const [teacherProfile, setTeacherProfile] = useState(null);

  useEffect(() => {
    if (isAdmin || !setTrainingData) return undefined;
    let alive = true;
    api.settings.getTrainingData()
      .then((res) => { if (alive && res?.success && res.data) setTrainingData(res.data); })
      .catch(() => { });
    return () => { alive = false; };
  }, [isAdmin, setTrainingData]);

  useEffect(() => {
    if (isAdmin) return;
    let cancelled = false;
    api.auth.me()
      .then((res) => {
        if (cancelled || !res?.success || !res.data) return;
        setTeacherProfile(res.data);
        try {
          const stored = JSON.parse(localStorage.getItem('teacher_user') || '{}');
          localStorage.setItem('teacher_user', JSON.stringify({
            ...stored,
            ...res.data,
            subjectIds: res.data.subjectIds || stored.subjectIds || [],
            specialty: res.data.specialty || stored.specialty || '',
          }));
        } catch { /* ignore */ }
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [isAdmin]);

  const teacherSubjectIds = useMemo(() => {
    if (isAdmin) return null;
    let user = teacherProfile;
    if (!user) {
      try { user = JSON.parse(localStorage.getItem('teacher_user') || '{}'); } catch { user = {}; }
    }
    return resolveTeacherSubjectIds(user, examSubjectsCatalog);
  }, [isAdmin, teacherProfile, examSubjectsCatalog]);

  const visibleTraining = useMemo(() => {
    if (isAdmin) return trainingData || { videos: [], guides: [], files: [] };
    const ids = teacherSubjectIds || [];
    const catalog = examSubjectsCatalog;
    return {
      ...(trainingData || {}),
      videos: filterTrainingItemsBySubject(trainingData?.videos, ids, catalog),
      guides: filterTrainingItemsBySubject(trainingData?.guides, ids, catalog),
      files: filterTrainingItemsBySubject(trainingData?.files, ids, catalog),
    };
  }, [trainingData, teacherSubjectIds, examSubjectsCatalog, isAdmin]);

  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [currentLesson, setCurrentLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [courseProgressMap, setCourseProgressMap] = useState({});
  const [expandedChapters, setExpandedChapters] = useState({});
  const [courseTab, setCourseTab] = useState('overview');
  const [highlightQaId, setHighlightQaId] = useState(null);
  const deepLinkRef = useRef(null);
  const playerApiRef = useRef(null);
  const [mainTab, setMainTab] = useState('courses'); // courses | guides | files
  const [expandedGuideKey, setExpandedGuideKey] = useState(null);
  const toast = useToast();
  const teacherSession = (() => { try { return JSON.parse(localStorage.getItem('teacher_user') || '{}'); } catch { return {}; } })();

  useEffect(() => {
    const { params } = parseLmsHashQuery();
    if (params.courseId || params.lessonId || params.tab || params.qaId) {
      deepLinkRef.current = params;
      if (params.tab) setCourseTab(normalizeLmsPlayerTab(params.tab));
      if (params.qaId) setHighlightQaId(params.qaId);
      setMainTab('courses');
    }
  }, []);

  // Lấy tiến độ các khóa học của GV để hiển thị bên ngoài (Bổ sung mới)
  useEffect(() => {
    if (isAdmin) return;
    let isMounted = true;
    lmsApiFetch('/progress/me').then(res => {
      if (res.success && isMounted) setCourseProgressMap(res.data || {});
    }).catch(() => { });
    return () => { isMounted = false; };
  }, [isAdmin, mainTab, selectedCourse]);

  // Sync with trainingData from Admin (via DataContext), fallback API overview
  useEffect(() => {
    let cancelled = false;
    const applyCourses = (list) => {
      if (!cancelled) {
        setCourses(list || []);
        setLoading(false);
      }
    };

    if (visibleTraining?.videos?.length) {
      applyCourses(visibleTraining.videos);
      return () => { cancelled = true; };
    }

    setLoading(true);
    lmsApiFetch('/teacher/overview')
      .then((res) => {
        if (res?.success && res.data?.courses?.length) {
          const list = isAdmin
            ? res.data.courses
            : filterTrainingItemsBySubject(res.data.courses, teacherSubjectIds || [], examSubjectsCatalog);
          applyCourses(list);
        } else if (visibleTraining?.videos) {
          applyCourses(visibleTraining.videos);
        } else {
          applyCourses([]);
        }
      })
      .catch(() => applyCourses(visibleTraining?.videos || []))
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [visibleTraining, teacherSubjectIds, isAdmin]);

  // Deep-link từ chuông thông báo
  useEffect(() => {
    const dl = deepLinkRef.current;
    if (!dl?.courseId || !courses.length || selectedCourse) return;
    const hit = courses.find((c) => String(c._id || c.id) === String(dl.courseId));
    if (hit) {
      setSelectedCourse(hit);
      fetchLessons(hit._id || hit.id);
    }
  }, [courses, selectedCourse]);

  useEffect(() => {
    const dl = deepLinkRef.current;
    if (!dl || !lessons.length) return;
    if (dl.lessonId) {
      const hit = lessons.find((l) => String(l._id) === String(dl.lessonId) && l.isUnlocked);
      if (hit) setCurrentLesson(hit);
    }
    if (dl.tab) setCourseTab(normalizeLmsPlayerTab(dl.tab));
    if (dl.qaId) setHighlightQaId(dl.qaId);
    deepLinkRef.current = null;
  }, [lessons]);

  // ── Persist session khi reload (Issue #3) ──
  // Lưu courseId đang mở vào sessionStorage
  useEffect(() => {
    const cid = selectedCourse?._id || selectedCourse?.id;
    if (cid) {
      sessionStorage.setItem('lms_courseId', String(cid));
      sessionStorage.setItem('lms_courseTitle', selectedCourse.title || '');
    } else {
      sessionStorage.removeItem('lms_courseId');
    }
  }, [selectedCourse]);

  useEffect(() => {
    if (currentLesson?._id) {
      sessionStorage.setItem('lms_lessonId', currentLesson._id);
    }
  }, [currentLesson]);

  const fetchLessons = async (courseId) => {
    setLoading(true);
    try {
      const res = await lmsApiFetch(`/courses/${courseId}/lessons`);
      if (res.success) {
        setLessons(res.data);
        // Khôi phục lesson đang xem nếu có savedLessonId
        const savedLessonId = sessionStorage.getItem('lms_lessonId');
        const firstActive = (savedLessonId && res.data.find(l => String(l._id) === savedLessonId && l.isUnlocked))
          || res.data.find(l => l.isUnlocked && !l.isCompleted)
          || res.data[0];
        setCurrentLesson(firstActive);
        // Expand all chapters by default
        const chapters = {};
        res.data.forEach(l => { chapters[l.chapterTitle || 'Chương 1'] = true; });
        setExpandedChapters(chapters);
      }
    } catch { void 0 }
    setLoading(false);
  };

  // Restore session khi courses đã load
  useEffect(() => {
    const savedCourseId = sessionStorage.getItem('lms_courseId');
    if (!savedCourseId || selectedCourse) return; // Đã có course rồi
    if (courses.length === 0) return;
    const course = courses.find(c => String(c._id || c.id) === String(savedCourseId));
    if (course) {
      setSelectedCourse(course);
      fetchLessons(course._id || course.id);
    }
  }, [courses, selectedCourse]);

  const completeLessonOnServer = useCallback(async (actualWatched, totalDur) => {
    if (!currentLesson || !selectedCourse) return { success: false };
    const token = localStorage.getItem('teacher_access_token') ||
      (localStorage.getItem('teacher_user') ? JSON.parse(localStorage.getItem('teacher_user')).token : '') ||
      localStorage.getItem('admin_access_token');
    const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';
    const videoDuration = Math.floor(Number(totalDur) || Number(playerApiRef.current?.getDuration?.()) || 0);
    const payload = {
      lessonId: currentLesson._id || currentLesson.id,
      courseId: selectedCourse._id || selectedCourse.id,
      watchedSeconds: actualWatched,
      videoDuration,
    };
    try {
      await csrfFetch(`${API_BASE}/training-lms/save-watch-progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
    } catch { /* ignore flush */ }

    const httpRes = await csrfFetch(`${API_BASE}/training-lms/complete-lesson`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    return httpRes.json().catch(() => ({ success: false }));
  }, [currentLesson, selectedCourse]);

  // Complete khi đủ threshold - chỉ unlock bài sau khi SERVER completed
  const handleEligibilityReached = useCallback(async (actualWatched, totalDur) => {
    if (!currentLesson || !selectedCourse) return;
    try {
      const res = await completeLessonOnServer(actualWatched, totalDur);
      if (res?.success === false && isCompletionRequirementCode(res?.code)) {
        toast.error(res.message || LESSON_COMPLETION_REQUIREMENT_MESSAGE);
        return;
      }
      if (res?.success === false && res?.code === PREV_LESSON_REQUIRED_CODE) {
        toast.error(res.message || 'Hoàn thành bài trước để mở bài này.');
        return;
      }
      if (res?.success === false) return;
      const lessonsRes = await lmsApiFetch(`/courses/${selectedCourse._id || selectedCourse.id}/lessons`);
      if (lessonsRes.success) {
        setLessons(lessonsRes.data);
      }
    } catch { /* ignore */ }
  }, [currentLesson, selectedCourse, toast, completeLessonOnServer]);

  // Video kết thúc
  const handleVideoEnded = useCallback(async (actualWatched, totalDur) => {
    if (!currentLesson || !selectedCourse || completing) return;

    const effDur = resolveEffectiveDuration(currentLesson?.duration || currentLesson?.adminDurationSeconds, totalDur);
    const completion = evaluateCompletionRequirement({
      watchedSeconds: actualWatched,
      effectiveDuration: effDur,
    });
    if (!completion.completionEligible) {
      toast.error(LESSON_COMPLETION_REQUIREMENT_MESSAGE);
      return;
    }

    setCompleting(true);
    try {
      const body = await completeLessonOnServer(actualWatched, totalDur);
      if (body?.success === false && isCompletionRequirementCode(body?.code)) {
        toast.error(body.message || LESSON_COMPLETION_REQUIREMENT_MESSAGE);
        setCompleting(false);
        return;
      }
      if (body?.success === false && body?.code === PREV_LESSON_REQUIRED_CODE) {
        toast.error(body.message || 'Hoàn thành bài trước để mở bài này.');
        setCompleting(false);
        return;
      }
      if (body?.success === false) {
        setCompleting(false);
        return;
      }
      const lessonsRes = await lmsApiFetch(`/courses/${selectedCourse._id || selectedCourse.id}/lessons`);
      if (lessonsRes.success) {
        const updatedLessons = lessonsRes.data;
        setLessons(updatedLessons);
        const currentIdx = updatedLessons.findIndex(l => String(l._id) === String(currentLesson._id));
        const next = updatedLessons[currentIdx + 1];
        if (next?.isUnlocked) {
          setTimeout(() => setCurrentLesson(next), 800);
        }
      }
    } catch { void 0 }
    setCompleting(false);
  }, [currentLesson, selectedCourse, completing, toast, completeLessonOnServer]);

  // Handle lưu progress tạm thời + cập nhật % sidebar
  const patchLessonWatchLocal = useCallback((lessonId, watchedSeconds, videoDuration = 0) => {
    const apply = (lesson) => {
      if (String(lesson._id) !== String(lessonId) && String(lesson.id) !== String(lessonId)) return lesson;
      const eff = resolveEffectiveDuration(lesson.duration || lesson.adminDurationSeconds, videoDuration);
      const ytReq = requiredWatchSeconds(eff);
      const prevReq = Number(lesson.requiredSeconds ?? lesson.requiredWatchSeconds) || 0;
      const req = ytReq > 0
        ? ytReq
        : (prevReq > 1 ? prevReq : 0);
      const watched = Math.max(Number(lesson.watchedSeconds) || 0, Number(watchedSeconds) || 0);
      return {
        ...lesson,
        watchedSeconds: watched,
        requiredSeconds: req,
        requiredWatchSeconds: req,
        effectiveDurationSeconds: eff || lesson.effectiveDurationSeconds || 0,
        durationUnknown: !(eff > 0),
        completionEligible: req > 0 ? watched >= req : false,
      };
    };
    setLessons((prev) => prev.map(apply));
    setCurrentLesson((prev) => (prev ? apply(prev) : prev));
  }, []);

  const handleWatchProgress = useCallback((lessonId, watchedSeconds, videoDuration) => {
    patchLessonWatchLocal(lessonId, watchedSeconds, videoDuration);
  }, [patchLessonWatchLocal]);

  const handleSaveProgress = useCallback((lessonId, watchedSeconds) => {
    if (!selectedCourse) return;
    const token = localStorage.getItem('teacher_access_token') ||
      (localStorage.getItem('teacher_user') ? JSON.parse(localStorage.getItem('teacher_user')).token : '') ||
      localStorage.getItem('admin_access_token');

    const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';
    const videoDuration = Math.floor(Number(playerApiRef.current?.getDuration?.()) || 0);
    patchLessonWatchLocal(lessonId, watchedSeconds, videoDuration);
    csrfFetch(`${API_BASE}/training-lms/save-watch-progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        lessonId: lessonId,
        courseId: selectedCourse._id || selectedCourse.id,
        watchedSeconds: watchedSeconds,
        videoDuration,
      }),
    }).catch(() => undefined);
  }, [selectedCourse, patchLessonWatchLocal]);

  const overallProgress = lessons.length > 0
    ? Math.round((lessons.filter(l => l.isCompleted).length / lessons.length) * 100)
    : 0;

  // Player full-screen (z-100) - nhấc chat nổi lên trên lớp học
  const isLmsFullscreenPlayer = Boolean(selectedCourse);
  useEffect(() => {
    if (!isLmsFullscreenPlayer) {
      setLmsPlayerOpen(false);
      return undefined;
    }
    setLmsPlayerOpen(true);
    return () => setLmsPlayerOpen(false);
  }, [isLmsFullscreenPlayer]);

  // Group lessons theo chapter
  const groupedLessons = lessons.reduce((acc, l) => {
    const ch = l.chapterTitle || 'Chương 1';
    if (!acc[ch]) acc[ch] = [];
    acc[ch].push(l);
    return acc;
  }, {});

  // ── COURSE LIST VIEW ────────────────────────────────────────────────────────
  if (!selectedCourse) {
    return (
      <div className="w-full animate-in fade-in duration-500 min-h-full" data-lms-ui>
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl md:text-2xl lg:text-3xl font-bold text-slate-800 tracking-tight leading-tight">
              Trung tâm đào tạo nội bộ
            </h1>
            <p className="text-slate-500 font-medium mt-2 text-xs sm:text-sm lg:text-[15px]">
              Hoàn thành chương trình để được chứng nhận đủ điều kiện nhận lớp
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {isAdmin && (
              <button
                onClick={() => setShowAdminPanel(!showAdminPanel)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${showAdminPanel ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
              >
                <BarChart2 size={16} /> Xem tiến độ
              </button>
            )}
          </div>
        </div>

        {/* Admin Progress Panel */}
        {isAdmin && showAdminPanel && courses.length > 0 && (
          <div className="mb-10">
            <AdminProgressPanel courseId={courses[0]?._id || courses[0]?.id} />
          </div>
        )}

        {/* TOP TABS FOR TEACHER */}
        <div className="grid grid-cols-4 gap-2 border-b border-slate-200 pb-3 mb-6 mt-1 sm:gap-3">
          {[
            { key: 'courses', icon: Video, label: 'Khóa học', count: courses.length, tone: 'from-emerald-500 via-teal-500 to-emerald-700' },
            { key: 'guides', icon: FileText, label: 'Quy trình', count: visibleTraining?.guides?.length || 0, tone: 'from-sky-400 via-blue-500 to-indigo-700' },
            { key: 'files', icon: Download, label: 'Tài liệu', count: visibleTraining?.files?.length || 0, tone: 'from-amber-400 via-orange-500 to-emerald-600' },
            { key: 'software', icon: Link2, label: 'Phần mềm', count: visibleTraining?.softwareLinks?.length || 0, tone: 'from-emerald-400 via-teal-500 to-cyan-700' },
          ].map(t => (
            <button key={t.key} onClick={() => setMainTab(t.key)}
              className={`group relative flex min-h-[4.75rem] w-full min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border px-1 py-2 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100 sm:min-h-[5.5rem] sm:flex-row sm:justify-start sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-left ${mainTab === t.key
                  ? 'border-emerald-500 bg-emerald-50 text-slate-800 shadow-md shadow-emerald-100'
                  : 'border-slate-200 bg-white text-slate-600 shadow-sm hover:border-emerald-200'
                }`}>
              <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br ${t.tone} text-white shadow-lg ring-2 ring-white transition-transform duration-300 group-hover:scale-105 group-hover:rotate-2 sm:h-12 sm:w-12 sm:rounded-2xl`}>
                <span className="absolute -right-3 -top-3 h-8 w-8 rounded-full bg-white/45 blur-md" aria-hidden="true" />
                <t.icon size={16} strokeWidth={2.3} className="relative drop-shadow-md sm:h-6 sm:w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-black leading-tight sm:text-sm">{t.label}</span>
                <span className={`mt-1 hidden text-[11px] font-semibold sm:block ${mainTab === t.key ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {t.count} mục đang có
                </span>
              </span>
              <span className={`absolute right-1 top-1 min-w-[18px] rounded-full px-1 py-0.5 text-center text-[9px] font-black leading-none sm:right-3 sm:top-3 sm:min-w-[24px] sm:px-1.5 sm:py-1 sm:text-[10px] ${mainTab === t.key ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {mainTab === 'courses' && (
          loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="bg-gray-100 animate-pulse rounded-[32px] h-64" />
              ))}
            </div>
          ) : courses.length === 0 ? (
            <div className="text-center py-12 text-slate-500 bg-white rounded-3xl border border-dashed border-slate-200">
              <BookOpen size={48} className="mx-auto mb-4 text-slate-200" />
              <p className="font-bold">Chưa có khóa học nào</p>
              <p className="text-xs mt-1">Hệ thống chưa có khóa học nào được xuất bản.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {courses.map((course, idx) => {
                const gradients = [
                  "from-emerald-600 to-teal-800",
                  "from-teal-500 to-emerald-600",
                  "from-violet-600 to-fuchsia-600",
                  "from-emerald-500 to-emerald-700"
                ];
                const bgClass = gradients[idx % gradients.length];
                const progress = courseProgressMap[course.id || course._id] || course.overallProgress || course.progress || 0;
                const lessonCount = (course.lessons || course.videos || [1]).length;
                return (
                  <div onClick={() => {
                    setSelectedCourse(course);
                    setCourseTab('overview');
                    fetchLessons(course.id || course._id);
                  }} key={course.id || course._id} className="bg-white rounded-2xl border border-slate-100 shadow-md transition-all duration-200 cursor-pointer group flex flex-col overflow-hidden hover:shadow-xl lg:hover:-translate-y-1 lg:hover:shadow-xl">

                    <div className={`relative aspect-video bg-gradient-to-r ${bgClass} overflow-hidden`}>
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.18),transparent_35%)] pointer-events-none" />
                      <div className="absolute top-4 right-4">
                        {course.category && String(course.category).trim() && String(course.category).toUpperCase() !== 'MẶC ĐỊNH' ? (
                          <span className="bg-white/20 backdrop-blur-md text-white text-[10px] px-2.5 py-1 rounded-full font-medium uppercase tracking-wider">
                            {course.category}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-start gap-3 mb-2">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-slate-800 text-lg group-hover:text-emerald-600 transition-colors line-clamp-2 leading-snug">
                            {course.title}
                          </h3>
                        </div>
                        <div className="shrink-0 text-right min-w-[3rem]">
                          <p className="text-sm font-bold text-slate-700">{progress}%</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mb-3">
                        <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200/80">
                          <div className="h-full rounded-full bg-emerald-600 border border-white/60 transition-all" style={{ width: `${progress}%` }} />
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 font-medium line-clamp-2 mb-4 flex-1">
                        {course.description || course.desc || 'Hoàn thành khóa học nội bộ này để nâng cao kỹ năng sư phạm và chuyên môn giảng dạy.'}
                      </p>

                      <div className="flex items-center justify-between border-t border-slate-100 pt-3 mt-3">
                        <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                          <Video size={14} className="text-slate-400" />
                          <span>{lessonCount}  Bài học</span>
                        </div>

                        <div className="flex items-center gap-1 text-sm font-semibold text-emerald-600 group-hover:translate-x-1 transition-transform">
                          <span>Vào học</span>
                          <ChevronRight size={14} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* GUIDES TAB */}
        {mainTab === 'guides' && (
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
            <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-3">
              <FileText className="text-emerald-600" /> Quy trình & Hướng dẫn
            </h2>
            <div className="grid grid-cols-1 gap-4 w-full max-w-full">
              {visibleTraining?.guides?.map((guide, idx) => {
                const gKey = guide.id ?? guide._id ?? `g-${idx}`;
                const descHtml = guide.desc || '';
                const plain = htmlToPlainText(descHtml);
                const hasHtml = /<[a-z][\s\S]*>/i.test(descHtml);
                const expanded = expandedGuideKey === gKey;
                const showToggle = plain.length > 120 || hasHtml;
                const emptyBody = !descHtml.trim() && !plain;
                return (
                  <div
                    key={gKey}
                    className="p-5 sm:p-6 rounded-2xl border border-slate-100 hover:border-emerald-200 hover:bg-emerald-50/50 transition-all flex gap-4 sm:gap-5 items-start w-full"
                  >
                    <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-2xl shrink-0">{guide.icon || '📄'}</div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-slate-800">{guide.title}</h3>
                      {emptyBody ? (
                        <p className="text-xs text-slate-400 mt-1">Chưa có nội dung chi tiết.</p>
                      ) : expanded && hasHtml ? (
                        <div
                          className="text-sm text-slate-600 mt-2 leading-relaxed break-words [&_p]:mb-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_b]:font-semibold [&_strong]:font-semibold [&_a]:text-emerald-600 [&_a]:underline"
                          dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(descHtml) }}
                        />
                      ) : (
                        <p className={`text-xs text-slate-500 mt-1 ${showToggle && !expanded ? 'line-clamp-2' : ''} whitespace-pre-wrap`}>
                          {plain}
                        </p>
                      )}
                      {showToggle ? (
                        <button
                          type="button"
                          onClick={() => setExpandedGuideKey(expanded ? null : gKey)}
                          className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 mt-1"
                        >
                          {expanded ? 'Thu gọn' : 'Xem thêm'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              {(!visibleTraining?.guides || visibleTraining.guides.length === 0) && (
                <p className="text-slate-400 text-sm">Chưa có quy trình nào.</p>
              )}
            </div>
          </div>
        )}

        {/* FILES TAB */}
        {mainTab === 'files' && (
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
            <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-3">
              <Download className="text-emerald-600" /> Tài liệu Đào tạo
            </h2>
            {!visibleTraining?.files || visibleTraining.files.length === 0 ? (
              <p className="text-slate-400 text-sm">Chưa có tài liệu nào.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-black uppercase tracking-wide text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 w-12 text-center">STT</th>
                      <th className="px-4 py-3">Tài liệu</th>
                      <th className="px-4 py-3">Định dạng</th>
                      <th className="px-4 py-3 text-right">Tải xuống</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleTraining.files.map((file, idx) => {
                      const rawUrl = file.fileUrl || file.url || file.link || '';
                      const displayName = file.fileOriginalName || file.title || 'tai-lieu';
                      const isLink = String(file.fileType || file.type || '').toUpperCase() === 'LINK'
                        || /^https?:\/\//i.test(String(rawUrl));
                      return (
                        <tr key={file.id || file._id || idx} className="hover:bg-emerald-50/40 transition-colors">
                          <td className="px-4 py-3 text-center font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-4 py-3 font-bold text-slate-800">{file.title}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-black text-white ${isLink ? 'bg-sky-500' : 'bg-emerald-600'}`}>
                              {isLink ? 'Link ngoài' : `${file.fileType || 'FILE'}${file.fileSize ? ` · ${file.fileSize}` : ''}`}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {rawUrl ? (
                              isLink ? (
                                <a
                                  href={resolveMediaUrl(rawUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 no-underline"
                                >
                                  <ExternalLink size={14} /> Mở link
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    try {
                                      await downloadMediaFile(rawUrl, displayName);
                                    } catch (err) {
                                      toast.error(err?.message || 'Không tải được tài liệu');
                                    }
                                  }}
                                  className={lmsBtn('primary', { size: 'sm', className: 'text-xs' })}
                                >
                                  Tải xuống
                                </button>
                              )
                            ) : (
                              <span className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 border border-slate-100 bg-slate-50">Chưa có file</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {mainTab === 'software' && (
          <SoftwareLinksTable items={Array.isArray(trainingData?.softwareLinks) ? trainingData.softwareLinks : []} />
        )}

      </div>
    );
  }

  // ── PLAYER VIEW ─────────────────────────────────────────────────────────────
  const playerView = (
    <div className="fixed inset-0 z-[100] flex flex-col w-full h-[100dvh] max-h-[100dvh] bg-[#0d1117] text-white overflow-hidden" data-theme="dewskill" data-lms-ui>

      {/* ─── TOPBAR ───────────────────────────────────────────────────────────── */}
      <div className="relative flex-shrink-0 z-50" style={{ background: 'linear-gradient(180deg,#090e18 0%,#0d1117 100%)' }}>
        {/* Progress rail */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/5">
          <div
            className={`h-full transition-all duration-700 ${overallProgress === 100 ? 'bg-emerald-400' : 'bg-emerald-500'}`}
            style={{ width: `${overallProgress}%` }}
          />
        </div>

        <div className="h-13 px-3 sm:px-5 flex items-center justify-between gap-2" style={{ height: '52px' }}>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => { setSelectedCourse(null); setLessons([]); setCurrentLesson(null); }}
              className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center transition-all text-slate-400 hover:text-white flex-shrink-0"
              aria-label="Quay lại"
            >
              <ArrowLeft size={16} />
            </button>
            <div className="w-px h-5 bg-white/10 flex-shrink-0 hidden sm:block" />
            <h2 className="font-bold text-[13px] text-slate-100 truncate leading-snug min-w-0">{selectedCourse.title}</h2>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {completing && (
              <div className="flex items-center gap-1.5 text-emerald-400 text-[10px] font-bold animate-pulse  tracking-widest">
                <RefreshCw size={11} className="animate-spin" /> Đang lưu...
              </div>
            )}
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 tabular-nums">
              {overallProgress}%
              {overallProgress === 100 && <Award size={12} className="text-emerald-400" />}
            </span>
          </div>
        </div>
      </div>


      {/* ─── BODY: Udemy-style - cột trái scroll; video+tabs sticky; sidebar độc lập ─── */}
      <div className="flex flex-col lg:flex-row flex-1 min-h-0 overflow-hidden" style={{ background: '#0b1018' }}>

        <div
          data-lms-scroll
          className="flex-1 basis-0 min-w-0 min-h-0 w-full overflow-y-scroll overscroll-y-contain custom-scrollbar-dark"
        >

          <div className="bg-[#0b1018]">
            <div className="px-0 sm:px-4 pt-0 sm:pt-3 pb-0 sm:pb-2 flex justify-center w-full bg-black/40">
              <div className="relative w-full aspect-video max-h-[68dvh] lg:max-h-[min(66dvh,640px)] max-w-[min(100%,calc(68dvh*16/9))] lg:max-w-[min(100%,calc(min(66dvh,640px)*16/9))] rounded-none sm:rounded-2xl overflow-hidden bg-black shadow-2xl shadow-black/80">
                <YouTubePlayerSecure
                  key={currentLesson?._id}
                  videoId={resolveLessonVideoUrl(currentLesson)}
                  lessonId={currentLesson?._id}
                  courseId={selectedCourse?._id || selectedCourse?.id}
                  duration={
                    currentLesson?.adminDurationSeconds
                    || resolveEffectiveDuration(currentLesson?.duration, 0)
                  }
                  initialWatchedSeconds={currentLesson?.watchedSeconds || 0}
                  onVideoEnded={handleVideoEnded}
                  onSaveProgress={handleSaveProgress}
                  onWatchProgress={handleWatchProgress}
                  onEligibilityReached={handleEligibilityReached}
                  isLocked={!currentLesson?.isUnlocked}
                  antiSeekEnabled={isLessonAntiSeekEnabled(currentLesson)}
                  lessonCompleted={!!currentLesson?.isCompleted}
                  playerApiRef={playerApiRef}
                />
              </div>
            </div>
            <LmsTabBar
              courseTab={courseTab}
              setCourseTab={setCourseTab}
              courseId={selectedCourse?._id || selectedCourse?.id || ''}
              lessonId={currentLesson?._id || ''}
              audience="teacher"
              userId={teacherSession?.id || teacherSession?._id || 'teacher'}
            />
          </div>

          <div className="px-4 sm:px-6 py-4 sm:py-5 pb-16 w-full" style={{ background: '#0d1117' }}>
            <LmsPlayerPanels
              courseTab={courseTab}
              userId={teacherSession?.id || teacherSession?._id || 'teacher'}
              userName={teacherSession?.name || 'Giảng viên'}
              selectedCourse={selectedCourse}
              currentLesson={currentLesson}
              lessons={lessons}
              groupedLessons={groupedLessons}
              overallProgress={overallProgress}
              expandedChapters={expandedChapters}
              setExpandedChapters={setExpandedChapters}
              onSelectLesson={(lesson) => {
                setCurrentLesson(lesson);
                setCourseTab('overview');
              }}
              getCurrentTime={() => {
                try {
                  return Number(playerApiRef.current?.getCurrentTime?.()) || 0;
                } catch {
                  return 0;
                }
              }}
              antiSeekEnabled={isLessonAntiSeekEnabled(currentLesson)}
              audience="teacher"
              canAnswerQa
              highlightQaId={highlightQaId}
            />
          </div>
        </div>

        {/* ══ RIGHT SIDEBAR ══ */}
        <div
          className="hidden lg:flex flex-col lg:w-80 flex-shrink-0 border-l min-h-0 self-stretch overflow-hidden"
          style={{ borderColor: 'rgba(255,255,255,0.06)', background: '#0b1018' }}
        >

          {/* Sidebar Header */}
          <div className="px-5 py-4 flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-black  tracking-widest text-slate-300">Nội dung khóa học</h3>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${overallProgress === 100
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20'
                  }`}
              >
                {lessons.filter(l => l.isCompleted).length}/{lessons.length}  Bài
              </span>
            </div>
            {/* Mini progress bar */}
            <div className="h-1 bg-white/5 rounded-full mt-3 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${overallProgress === 100 ? 'bg-emerald-500' : 'bg-emerald-500'
                  }`}
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>

          {/* Lesson List */}
          <div
            className="flex-1 overflow-y-auto"
            style={{ scrollbarWidth: 'thin', scrollbarColor: '#1e293b transparent' }}
          >
            {Object.entries(groupedLessons).map(([chapter, chapterLessons]) => {
              const isExpanded = expandedChapters[chapter] !== false;
              const chapterCompleted = chapterLessons.filter(l => l.isCompleted).length;
              return (
                <div key={chapter}>
                  {/* Chapter Header */}
                  <button
                    onClick={() => setExpandedChapters(prev => ({ ...prev, [chapter]: !prev[chapter] }))}
                    className="w-full px-5 py-3 flex items-center justify-between text-left transition-colors hover:bg-white/5"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: 'rgba(255,255,255,0.02)' }}
                  >
                    <div>
                      <p className="text-[11px] font-bold text-slate-300">{chapter}</p>
                      <p className="text-[9px] text-slate-600 mt-0.5 font-semibold">{chapterCompleted}/{chapterLessons.length} hoàn thành</p>
                    </div>
                    {isExpanded
                      ? <ChevronUp size={13} className="text-slate-600" />
                      : <ChevronDown size={13} className="text-slate-600" />
                    }
                  </button>

                  {isExpanded && chapterLessons.map((lesson, idx) => {
                    const isCurrent = currentLesson?._id === lesson._id;
                    const fullyWatched = isLessonFullyWatched(lesson);
                    return (
                      <div
                        key={lesson._id}
                        onClick={() => lesson.isUnlocked && setCurrentLesson(lesson)}
                        title={
                          !lesson.isUnlocked
                            ? 'Hoàn thành bài trước (≥67%) để mở bài này'
                            : (lesson.allowEarlyAccess && !lesson.prerequisiteCompleted && !lesson.isCompleted)
                              ? 'Có thể học sớm'
                              : undefined
                        }
                        className={`flex items-start gap-3 px-4 py-3 transition-all relative ${!lesson.isUnlocked ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                          } ${isCurrent
                            ? 'bg-emerald-500/10 border-l-4 border-emerald-500'
                            : 'border-l-4 border-transparent hover:bg-white/[0.04]'
                          }`}
                      >
                        <div className="mt-0.5 flex-shrink-0">
                          {isCurrent ? (
                            <div className="w-[18px] h-[18px] rounded-full border-2 border-emerald-500 flex items-center justify-center">
                              <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                            </div>
                          ) : fullyWatched ? (
                            <div className="w-[18px] h-[18px] rounded-full bg-emerald-500/20 flex items-center justify-center">
                              <CheckCircle size={12} className="text-emerald-400" />
                            </div>
                          ) : !lesson.isUnlocked ? (
                            <Lock size={14} className="text-slate-600" />
                          ) : (
                            <PlayCircle size={16} className="text-slate-600" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className={`text-[12px] leading-snug line-clamp-2 normal-case ${isCurrent ? 'text-emerald-400 font-bold' : fullyWatched ? 'text-slate-500 font-semibold' : 'text-slate-300 font-semibold'
                            }`}>
                            {formatLessonDisplayTitle(lesson.title, idx)}
                          </h4>
                          <LessonSidebarMeta lesson={lesson} isCurrent={isCurrent} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Completion Card */}
            {overallProgress === 100 && (
              <div className="m-4 p-5 rounded-2xl border border-emerald-500/20 bg-emerald-500/8 text-center">
                <Award size={26} className="text-emerald-400 mx-auto mb-2" />
                <p className="font-black text-emerald-400 text-sm">Hoàn thành 100%</p>
                <p className="text-emerald-600/70 text-[11px] mt-1 font-medium">Chúc mừng bạn đã hoàn tất lộ trình</p>
              </div>
            )}
            <div className="h-6" />
          </div>
        </div>

      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
        .custom-scrollbar-dark::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar-dark::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar-dark::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 4px; }
        .custom-scrollbar-dark::-webkit-scrollbar-thumb:hover { background: #334155; }
      `}} />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(playerView, document.body) : playerView;
};

export default TeacherTrainingLMS;
