import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Gift,
  ArrowLeft, ArrowRight, BookOpen, Bot, Brain, Check, CheckCircle2, ChevronDown, ChevronRight, Crown, Flame, Lightbulb, Loader2, Lock, Maximize2, Minimize2, Play, PlayCircle, Plus, RotateCcw, Route, Shuffle, Sparkles, Star, Store, Target, Trophy, X, Zap,
} from 'lucide-react';
import { useActiveCourse } from '../../../context/ActiveCourseContext';
import { resolveCourseTopics } from '../../../../../shared/dailyPractice/courseProgress.mjs';
import { getCompletedRegisteredSubjects } from '../../../../../shared/dailyPractice/completedSubjects.mjs';
import dailyPracticeApi, { DAILY_PRACTICE_STATS_EVENT, emitDailyPracticeStats } from '../../../services/dailyPracticeApi';
import { gameSounds } from '../../../utils/sound';
import { launchDropletRocket } from '../../../utils/dropletRocket';
import { useFocusMode } from '../../../utils/focusMode';
import { setPracticeSessionActive } from '../../../utils/practiceSessionMode';
import { readReloadAbandonNotice, writeReloadAbandonNotice } from '../../../utils/dailyPracticeReloadNotice';
import { LEARNING_GOAL_CHANGED_EVENT, lessonResumeUrl } from '../../../utils/learningGoal';
import {
  DIFFICULTIES, QUESTION_TYPES, QUESTION_STAKE_XP, SESSION_STAKE_XP, TEST_OUT_XP, difficultyMeta, inPlayWalletXp, playQuestionHeaderChips, practiceFinishXpDisplay, randomComfort, randomPraise, resultMessage, vnTodayKey,
} from '../../../utils/dailyPractice';
import DailyPracticeHero from './DailyPracticeHero';
import DailyPracticeGoalPanel from './DailyPracticeGoalPanel';
import DewMicroGoalCard from './DewMicroGoalCard';
import DewStreakReminderCard from './DewStreakReminderCard';
import GiaSuTinHoc24hMascotAvatar from './GiaSuTinHoc24hMascotAvatar';
import { DuoDailyQuestsCard } from '../../duo/DuoDailyQuestsCard';
import LessonPracticeCatalogPage from '../lessonPractice/LessonPracticeCatalogPage';
import Mascot from './Mascot';
import PracticeTopBar from './PracticeTopBar';
import StandardModal from '../../ui/StandardModal';
import { summarizeDailyQuests } from '../../../../../shared/dailyPractice/dailyQuestSummary.mjs';
import AnswerFeedback from './AnswerFeedback';
import { SoundToggleButton } from './GameButton';
import { pathTopicPrimaryCtaLabel } from '../../../../../shared/dailyPractice/lastPathTopic.mjs';
import { reviewItemFollowUpLine } from '../../../../../shared/dailyPractice/reviewDisplay.mjs';
import PathView, { PathResultCard, continuePracticeTarget, focusCurrentPathLesson, pickActivePathTopic, resolveUpgradeCourse } from './PathView';
import PathVideoModal from './PathVideoModal';
import PracticeFinishOverlay from './PracticeFinishOverlay';
import PracticeReadyModal from './PracticeReadyModal';
import ExitPracticeWarningModal from './ExitPracticeWarningModal';
import ShareAchievementModal, { ShareTriggerButton } from '../ShareAchievementModal';
import { withCompletionBonus } from '../../../../../shared/dailyPractice/finishXpBonus.mjs';
import { buildPracticeShareData } from '../../../../../shared/dailyPractice/shareAchievement.mjs';
import ComboCelebrationOverlay from './ComboCelebrationOverlay';
import { shouldShowComboCelebration } from './quizFeedbackOrchestration';
import BuyXpModal from './BuyXpModal';
import DigitalCertificateModal from '../DigitalCertificateModal';
import PlacementTestModal, { readPlacementResult } from './PlacementTestModal';
import WelcomeBackModal, { takeWelcomeBackTurn } from './WelcomeBackModal';
import { isFreePortalAccount } from './FreeMeetPlanModal';
import useAIQuota, { dispatchOpenAiPackagesModal } from '../../../hooks/useAIQuota';
import CourseEnrollmentModal from '../courses/CourseEnrollmentModal';
import { dewClass, isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';
import { triggerDewHaptic } from '../../../utils/dewHaptics';
import {
  cancelMascotSpeech,
  pickContextualMascotLine,
  resetRecentMascotLines,
} from '../../../utils/dewMascotVoice';
import { useData } from '../../../context/DataContext';
import { useLanguage } from '../../../context/LanguageContext';
import { dewSound } from '../../../utils/dewSound';
import {
  buildDewCelebrationQueue,
  evaluateComboStep,
  resolvePracticeMascotMood,
} from '../../../utils/dewCelebrationQueue';
import { useToast } from '../../../utils/useToast';
import ComboBadge from './ComboBadge';
import { DewSplashParticles, DewXpDeltaBadge } from './DewFeedbackFx';
import { FillQuestion, MatchQuestion, McqQuestion, OrderQuestion, RibbonSimulatorQuestion, SortQuestion, TrueFalseQuestion } from './Questions';
import './dailyPracticeDew.css';
import './playQuestionChrome.css';
import { PLAY_QUESTION_CHROME } from '../../../../../shared/dailyPractice/playQuestionChrome.mjs';

const MODE_STORAGE_KEY = 'cms_daily_practice_mode';
const MODES = [
  { id: 'path', label: 'Theo lộ trình', icon: Route },
  { id: 'free', label: 'Luyện tự do', icon: Shuffle },
];
const CONFETTI_COLORS = ['#EF4444', '#F59E0B', '#C62828', '#0EA5E9', '#A855F7', '#F97316'];

function shuffleList(list) {
  if (!Array.isArray(list)) return [];
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function Confetti({ count = 22, spread = 160 }) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const distance = spread * (0.55 + Math.random() * 0.6);
    return {
      dx: `${Math.round(Math.cos(angle) * distance)}px`,
      dy: `${Math.round(Math.sin(angle) * distance - 40)}px`,
      rot: `${Math.round(Math.random() * 720 - 360)}deg`,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: `${Math.round(Math.random() * 120)}ms`,
    };
  }), [count, spread]);
  return pieces.map((piece, index) => (
    <span
      key={index}
      className="cms-goal-confetti"
      style={{ background: piece.color, '--dx': piece.dx, '--dy': piece.dy, '--rot': piece.rot, animationDelay: piece.delay }}
      aria-hidden="true"
    />
  ));
}

function readStudentCertificateMeta() {
  try {
    const raw = localStorage.getItem('student_user') || localStorage.getItem('cms_student_user');
    const u = JSON.parse(raw || '{}');
    return {
      studentId: String(u.id || u._id || '').trim(),
      studentName: String(u.fullName || u.name || u.username || '').trim() || 'Học viên GiaSuTinHoc24h',
      studentCode: String(u.studentCode || u.code || '').trim(),
    };
  } catch {
    return { studentId: '', studentName: 'Học viên GiaSuTinHoc24h', studentCode: '' };
  }
}

function CourseMenuPopover({
  enrolledCourses,
  activeCourseId,
  scopedPathTopics,
  subjectBarActiveId,
  onSelectCourse,
  onSelectTopic,
  onAddCourse,
}) {
  return (
    <div className="absolute left-0 top-full mt-1.5 z-50 w-full max-w-full sm:w-72 rounded-2xl border border-[var(--dew-border)] bg-white/95 p-2 shadow-2xl backdrop-blur-xl">
      {enrolledCourses.length > 0 && (
        <div className="space-y-1">
          <p className="px-2 pt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Lớp đang học</p>
          {enrolledCourses.map((course) => {
            const isSelected = course.id === activeCourseId;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => onSelectCourse(course)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold transition cursor-pointer ${isSelected ? 'border border-red-600 bg-red-600 text-white' : 'text-[var(--dew-text-2)] hover:bg-[var(--dew-surface-soft)]'
                  }`}
              >
                <span className="truncate">{course.shortTitle}</span>
                <span className={`shrink-0 text-[11px] font-extrabold ${isSelected ? 'text-white/90' : 'text-slate-400'}`}>
                  {course.progress > 0 ? `${course.progress}%` : 'Mới'}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {scopedPathTopics.length > 1 && (
        <div className="mt-1.5 space-y-1 border-t border-slate-100 pt-1.5">
          <p className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Chủ đề</p>
          {scopedPathTopics.map((item) => {
            const active = item.topic.id === subjectBarActiveId;
            const locked = Boolean(item.locked);
            return (
              <button
                key={item.topic.id}
                type="button"
                onClick={() => onSelectTopic(item)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-bold cursor-pointer ${active ? 'bg-emerald-50 text-emerald-800' : locked ? 'text-amber-700 hover:bg-amber-50' : 'text-[var(--dew-text-2)] hover:bg-[var(--dew-surface-soft)]'
                  }`}
              >
                <span className="truncate">{item.topic.name}</span>
                {locked ? (
                  <Lock size={12} className="shrink-0 text-amber-600" aria-hidden="true" />
                ) : (
                  active
                    ? <Check size={14} className="shrink-0 text-emerald-600" strokeWidth={3} aria-label="Đã chọn chủ đề" />
                    : <span className="shrink-0 text-[11px] font-semibold text-slate-400">{item.completedUnits}/{item.totalUnits}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <button
        type="button"
        onClick={onAddCourse}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--dew-primary-400)] bg-[var(--dew-primary-soft)] px-3 py-2 text-xs font-extrabold text-[var(--dew-primary-700)] cursor-pointer"
      >
        <Plus size={13} aria-hidden="true" />
        <span>Đăng ký thêm khóa</span>
      </button>
    </div>
  );
}

function HomeScreen({
  overview, loading: _loading, error: _error, onStart: _onStart, onStartSpacedReview, starting, initialTopicId = '',
  mode, onModeChange: _onModeChange, path, pathLoading, pathError, onStartStep, onContinueNext, onPathChanged, onBuyXpPaid,
  continueVideo = false, onContinueVideoOpened, requestedLesson = null, onRequestedLessonOpened,
}) {
  const navigate = useNavigate();
  const { t, tr } = useLanguage();
  const [topicId, setTopicId] = useState('');
  const [activePathTopicId, setActivePathTopicId] = useState(initialTopicId);
  const [buyXpOpen, setBuyXpOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [mobileCourseMenuOpen, setMobileCourseMenuOpen] = useState(false);
  const [coursePickerCourseSelected, setCoursePickerCourseSelected] = useState(false);
  const [coursePickerTopicSelected, setCoursePickerTopicSelected] = useState(false);
  const mobileCourseMenuRef = useRef(null);
  useEffect(() => {
    if (!mobileCourseMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (!mobileCourseMenuRef.current?.contains(e.target)) {
        setMobileCourseMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [mobileCourseMenuOpen]);
  const certStudent = useMemo(() => readStudentCertificateMeta(), []);
  const [placementOpen, setPlacementOpen] = useState(false);
  const [placementResult, setPlacementResult] = useState(() => readPlacementResult(certStudent.studentId));
  const [centerSummary, setCenterSummary] = useState({
    activeSubjectName: '',
    totalSubjects: 0,
    completedUnits: 0,
    totalUnits: 0,
  });
  const [centerSearchParams] = useSearchParams();
  const centerLessonOpen = Boolean(centerSearchParams.get('lesson') || centerSearchParams.get('unitId'));
  const topics = useMemo(() => (Array.isArray(overview?.topics) ? overview.topics : []), [overview]);
  const stats = overview?.stats || {};
  const aiQuota = useAIQuota({ autoFetch: true });
  const showLowAiBanner = Boolean(aiQuota.applies && !aiQuota.isUnlimited && aiQuota.aiQuotaPercent <= 20);
  const xpPacks = stats.xpPacks || [];
  const openHomeXpOrUpgrade = () => {
    aiQuota.openPackagesModal();
  };
  const selected = topics.find((topic) => topic.id === topicId);
  const pathTopic = useMemo(() => {
    if (activePathTopicId) {
      const found = (path?.topics || []).find((item) => item.topic.id === activePathTopicId);
      if (found) return found;
    }
    return pickActivePathTopic(path, initialTopicId);
  }, [path, activePathTopicId, initialTopicId]);

  useEffect(() => {
    const serverId = String(path?.activeTopicId || '').trim();
    if (!serverId) return;
    const selectedTopicId = pickActivePathTopic(path, initialTopicId, serverId)?.topic?.id;
    setActivePathTopicId(selectedTopicId || serverId);
  }, [path, initialTopicId]);

  useEffect(() => {
    if (topicId || !topics.length) return;
    const linked = initialTopicId && topics.find((topic) => topic.id === initialTopicId);
    setTopicId(linked ? linked.id : topics[0].id);
  }, [topicId, topics, initialTopicId]);

  const pathContinue = pathTopic?.next
    ? {
      unitId: pathTopic.next.unitId,
      nodeKey: pathTopic.next.nodeKey || 'study',
      step: pathTopic.next.step,
    }
    : null;

  const freePortal = isFreePortalAccount();
  const effectiveMode = freePortal ? 'path' : 'free';
  const { enrolledCourses, allVisibleClasses, activeCourse, activeCourseId, setActiveCourseId, openAddCourse } = useActiveCourse();

  const completedSubjects = useMemo(() => {
    if (!freePortal) return [];
    const classesSource = Array.isArray(allVisibleClasses) && allVisibleClasses.length > 0
      ? allVisibleClasses
      : enrolledCourses;
    return getCompletedRegisteredSubjects(path?.topics || [], classesSource);
  }, [freePortal, path?.topics, allVisibleClasses, enrolledCourses]);

  const {
    scopedPathTopics,
    needsCourseTopicMapping,
  } = useMemo(() => {
    const allTopics = Array.isArray(path?.topics) ? path.topics : [];
    if (!freePortal || !activeCourse) {
      return { scopedPathTopics: allTopics, needsCourseTopicMapping: false };
    }
    const resolved = resolveCourseTopics(activeCourse, allTopics);
    return {
      scopedPathTopics: Array.isArray(resolved?.topics) ? resolved.topics : [],
      needsCourseTopicMapping: Boolean(resolved?.needsTopicMapping),
    };
  }, [freePortal, activeCourse, path?.topics]);
  const [toolSheet, setToolSheet] = useState('');
  const [newLearnerBannerDismissed, setNewLearnerBannerDismissed] = useState(false);
  const [previewTopicState, setPreviewTopicState] = useState({ id: '', seq: 0 });

  const scopedPath = useMemo(
    () => (path ? { ...path, topics: scopedPathTopics } : path),
    [path, scopedPathTopics],
  );

  const scopedPathTopic = useMemo(() => {
    if (activePathTopicId) {
      const found = scopedPathTopics.find((item) => item.topic.id === activePathTopicId);
      if (found) return found;
    }
    return pickActivePathTopic(scopedPath, initialTopicId);
  }, [scopedPath, scopedPathTopics, activePathTopicId, initialTopicId]);

  const activeTopicForHome = freePortal ? scopedPathTopic : pathTopic;

  const lastCourseSyncRef = useRef('');
  useEffect(() => {
    if (!freePortal || !activeCourseId) return;
    if (lastCourseSyncRef.current === activeCourseId) return;
    lastCourseSyncRef.current = activeCourseId;
    if (scopedPathTopics.length > 0) {
      const existsInScope = scopedPathTopics.some((t) => t.topic.id === activePathTopicId);
      if (!existsInScope) {
        setActivePathTopicId(scopedPathTopics[0].topic.id);
        setTopicId(scopedPathTopics[0].topic.id);
      }
    }
  }, [freePortal, activeCourseId, scopedPathTopics, activePathTopicId]);

  const effectivePathContinue = activeTopicForHome?.next
    ? {
      unitId: activeTopicForHome.next.unitId,
      nodeKey: activeTopicForHome.next.nodeKey || 'study',
      step: activeTopicForHome.next.step,
    }
    : pathContinue;
  const effectiveTopicPathDone = Boolean(
    activeTopicForHome?.totalUnits && (activeTopicForHome.completedUnits || 0) >= activeTopicForHome.totalUnits,
  );

  const heroAction = () => {
    gameSounds.tap();
    if (effectiveMode === 'path') {
      if (effectivePathContinue) focusCurrentPathLesson();
      else document.getElementById('dp-path-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    document.getElementById('center-free-practice-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const heroLabel = effectiveMode === 'path'
    ? (effectiveTopicPathDone
      ? 'Ôn lại lộ trình'
      : (activeTopicForHome ? pathTopicPrimaryCtaLabel(activeTopicForHome) : 'Xem chi tiết lộ trình'))
    : 'Vào học ngay';
  const heroDisabled = effectiveMode === 'path' ? starting : false;
  const isTrialActiveCourse = Boolean(freePortal && activeCourse && activeCourse.status === 'trial');
  const trialPreviewCap = isTrialActiveCourse
    ? Math.max(0, Number(activeCourse?.rawClass?.freePreviewTopics ?? 1))
    : scopedPathTopics.length;
  const displayScopedPathTopics = useMemo(() => {
    if (!isTrialActiveCourse || !scopedPathTopics.length) {
      return scopedPathTopics;
    }
    return scopedPathTopics.map((item, idx) => (idx >= trialPreviewCap ? { ...item, locked: true } : item));
  }, [isTrialActiveCourse, trialPreviewCap, scopedPathTopics]);
  const lockedTrialTopicIds = useMemo(() => {
    if (!isTrialActiveCourse || !scopedPathTopics.length) return new Set();
    return new Set(
      scopedPathTopics
        .filter((_, idx) => idx >= trialPreviewCap)
        .map((item) => String(item.topic?.id || ''))
        .filter(Boolean),
    );
  }, [isTrialActiveCourse, trialPreviewCap, scopedPathTopics]);
  const scopedPathWithLocks = useMemo(
    () => (path ? { ...path, topics: displayScopedPathTopics } : path),
    [path, displayScopedPathTopics],
  );
  const subjectBarActiveId = effectiveMode === 'path'
    ? (activeTopicForHome?.topic?.id || activePathTopicId || topicId)
    : (topicId || activePathTopicId);

  const pickSubject = (id) => {
    const targetId = String(id);
    const targetItem = displayScopedPathTopics.find((item) => String(item.topic?.id || '') === targetId);
    const targetLocked = freePortal && (
      lockedTrialTopicIds.has(targetId)
      || Boolean(targetItem?.locked)
    );
    if (targetLocked) {
      setPreviewTopicState((prev) => ({ id: targetId, seq: prev.seq + 1 }));
      return;
    }
    setActivePathTopicId(id);
    setTopicId(id);
  };

  const studyXp = Math.max(0, Number(stats?.studyXpTotal ?? stats?.xpTotal ?? 0) || 0);
  const questSummary = summarizeDailyQuests({
    answers: Number(stats?.todayAnswers ?? stats?.todayQuestions) || 0,
    videos: Number(stats?.todayVideos) || 0,
    xp: Number(stats?.todayXp) || 0,
    claimedIds: stats?.claimedDailyQuestIds,
  });
  const prevHomeXpRef = useRef(studyXp);
  const [homeXpPop, setHomeXpPop] = useState(false);
  useEffect(() => {
    const prev = Number(prevHomeXpRef.current) || 0;
    prevHomeXpRef.current = studyXp;
    if (studyXp > prev) {
      setHomeXpPop(true);
      const timer = window.setTimeout(() => setHomeXpPop(false), 320);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [studyXp]);

  // Học viên Trung tâm mở một bài → hiển thị toàn chiều rộng (video + câu hỏi), ẩn banner & cột phải.
  if (!freePortal && centerLessonOpen) {
    return (
      <div className="dp-shell mx-auto w-full max-w-5xl" data-lms-ui>
        <LessonPracticeCatalogPage embedded onSummaryChange={setCenterSummary} />
      </div>
    );
  }

  const hasActiveCourse = Boolean(activeCourse?.shortTitle || activeTopicForHome?.topic?.name);
  const activeCourseLabel = activeCourse?.shortTitle || activeTopicForHome?.topic?.name || 'Chọn khóa học';

  const handleSelectCourse = (course) => {
    if (!course) return;
    gameSounds.tap();
    setActiveCourseId(course.id);
    setCoursePickerCourseSelected(true);
    const stillNeedsTopic = coursePickerTopicSelected;
    if (stillNeedsTopic) setMobileCourseMenuOpen(false);
  };

  const courseMenuPopover = (
    <CourseMenuPopover
      enrolledCourses={enrolledCourses}
      activeCourseId={activeCourseId}
      scopedPathTopics={displayScopedPathTopics}
      subjectBarActiveId={subjectBarActiveId}
      onSelectCourse={handleSelectCourse}
      onSelectTopic={(item) => {
        gameSounds.tap();
        pickSubject(item.topic.id);
        void dailyPracticeApi.student.setActivePathTopic(item.topic.id);
        setCoursePickerTopicSelected(true);
        if (coursePickerCourseSelected) setMobileCourseMenuOpen(false);
      }}
      onAddCourse={() => {
        setMobileCourseMenuOpen(false);
        openAddCourse();
      }}
    />
  );

  return (
    <div className={`dp-shell mx-auto w-full min-w-0 max-w-6xl lg:max-w-none space-y-4 md:space-y-5 lg:space-y-6 ${freePortal ? 'pb-24 md:pb-6 lg:pb-0' : ''}`} data-lms-ui>
      {freePortal && (
        <div
          ref={mobileCourseMenuRef}
          className="relative z-20 flex w-full min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-[0_4px_14px_-10px_rgba(15,23,42,0.12)]"
        >
          <div className="relative w-full min-w-0 sm:w-auto sm:max-w-xs flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                gameSounds.tap();
                setMobileCourseMenuOpen((v) => {
                  if (!v) {
                    setCoursePickerCourseSelected(false);
                    setCoursePickerTopicSelected(false);
                  }
                  return !v;
                });
              }}
              aria-expanded={mobileCourseMenuOpen}
              aria-label={hasActiveCourse ? `Chọn khóa học: ${activeCourseLabel}` : 'Chọn khóa học'}
              className="dew-btn-white flex w-full sm:w-auto min-w-0 max-w-full overflow-hidden items-center justify-between gap-2 px-3 py-1.5 text-xs font-extrabold !text-[var(--dew-text-1)] cursor-pointer"
            >
              <span className="min-w-0 truncate">
                {hasActiveCourse ? (
                  <>
                    <span className="text-[var(--dew-primary-600)]">Chọn khóa: </span>
                    {activeCourseLabel}
                  </>
                ) : activeCourseLabel}
              </span>
              <ChevronDown size={14} className={`shrink-0 text-[var(--dew-primary-600)] transition-transform ${mobileCourseMenuOpen ? 'rotate-180' : ''}`} />
            </button>
            {effectiveTopicPathDone && (
              <button
                type="button"
                onClick={() => {
                  gameSounds.tap();
                  setCertOpen(true);
                }}
                className="dew-btn-white hidden sm:inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold cursor-pointer"
              >
                <Trophy size={12} aria-hidden="true" />
                <span>{t('Chứng chỉ', 'Certificate')}</span>
              </button>
            )}
            {mobileCourseMenuOpen && courseMenuPopover}
          </div>

          <div className="flex w-full sm:w-auto shrink-0 flex-wrap items-center justify-between sm:justify-end gap-1.5">
            <span className="dew-badge-amber px-2.5 py-1 text-[11px] sm:text-xs font-extrabold">
              <Flame size={12} className="text-[var(--dew-amber-500)] fill-[var(--dew-amber-500)]" aria-hidden="true" />
              <span>{stats?.streak || 0} ngày</span>
            </span>
            <button
              type="button"
              onClick={() => navigate('/student/xp-shop')}
              aria-label="Mở Cửa hàng XP"
              title="Mở Cửa hàng XP"
              className={`cms-touch cursor-pointer inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 text-slate-900 px-2.5 py-1 text-[11px] sm:text-xs font-extrabold ${homeXpPop ? 'dew-animate-pop' : ''}`}>
              <Star size={12} className="text-amber-500 fill-amber-400" aria-hidden="true" />
              <span>{studyXp.toLocaleString('vi-VN')} XP</span>
            </button>
            <button
              type="button"
              onClick={() => { gameSounds.tap(); setToolSheet('quests'); }}
              className="cms-touch dew-badge-blue px-2.5 py-1 text-[11px] sm:text-xs font-extrabold hover:brightness-95 cursor-pointer"
              aria-label={`Nhiệm vụ hôm nay ${questSummary.done}/${questSummary.total}${questSummary.claimable ? ', có thưởng chờ nhận' : ''}`}
            >
              <Gift size={12} className="text-[var(--dew-blue-600)]" aria-hidden="true" />
              <span className="tabular-nums">{questSummary.done}/{questSummary.total}</span>
              {questSummary.claimable > 0 ? <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden="true" /> : null}
            </button>
            <button
              type="button"
              onClick={() => { gameSounds.tap(); setToolSheet('pace'); }}
              className="cms-touch inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50 cursor-pointer"
              aria-label="Nhịp học mỗi ngày và giờ nhắc"
              title="Nhịp học mỗi ngày và giờ nhắc"
            >
              <Target size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {!freePortal ? (
        <DailyPracticeHero
          stats={stats}
          mode={effectiveMode}
          onPrimaryAction={heroAction}
          primaryDisabled={heroDisabled}
          primaryLabel={heroLabel}
          pathTopic={effectiveMode === 'path' ? activeTopicForHome : null}
          pathContinue={Boolean(effectivePathContinue)}
          courseProgress={effectiveMode === 'free' ? {
            completed: centerSummary.completedUnits,
            total: centerSummary.totalUnits,
            subjectName: centerSummary.activeSubjectName,
          } : undefined}
          freeTopicName={effectiveMode === 'free' ? centerSummary.activeSubjectName : (selected?.name || topics[0]?.name || '')}
          isGiaSuTinHoc24hBrand={freePortal}
          onBuyXp={freePortal ? openHomeXpOrUpgrade : undefined}
          onOpenCertificate={freePortal && effectiveTopicPathDone ? () => setCertOpen(true) : undefined}
        />
      ) : null}

      {freePortal && showLowAiBanner && (
        <section className="flex flex-col gap-3 rounded-[24px] border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50 px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black text-amber-950">
              {aiQuota.aiQuotaPercent <= 0 ? 'Đã hết dung lượng Hỗ trợ AI hôm nay' : 'Dung lượng Hỗ trợ AI sắp hết'}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-amber-800">
              {aiQuota.aiQuotaPercent <= 0
                ? 'Dung lượng Hỗ trợ AI hôm nay đã còn 0% (XP Học tập tích lũy vẫn giữ nguyên). Nâng cấp gói Hỗ trợ AI Không Giới Hạn để tiếp tục hỏi AI không giới hạn!'
                : `Dung lượng Hỗ trợ AI hôm nay chỉ còn ${aiQuota.aiQuotaPercent}% (XP Học tập tích lũy vẫn giữ nguyên). Nâng cấp gói Hỗ trợ AI Không Giới Hạn ngay!`}
            </p>
          </div>
          <button type="button" onClick={openHomeXpOrUpgrade} className="cms-btn cms-btn-primary shrink-0 !py-2.5">
            <Sparkles size={16} className="text-amber-200" /> Nâng cấp gói AI
          </button>
        </section>
      )}

      <div className={freePortal
        ? 'cms-overview-grid flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-5'
        : 'cms-overview-grid grid gap-4 md:gap-5 lg:grid-cols-12 lg:items-start lg:gap-5'}
      >
        <div className={freePortal ? 'min-w-0' : 'min-w-0 lg:col-span-8'}>
          <section className={freePortal
            ? 'flex flex-col gap-4'
            : 'dp-dew-main-panel flex flex-col gap-3 sm:gap-4'}
          >
            {freePortal && effectivePathContinue && !needsCourseTopicMapping ? (
              <button
                type="button"
                disabled={starting}
                onClick={(event) => { gameSounds.tap(); launchDropletRocket(event.currentTarget, () => onContinueNext?.(activeTopicForHome)); }}
                className="dew-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-3.5 text-base font-black cursor-pointer disabled:opacity-60"
              >
                {starting
                  ? <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                  : <Play size={16} fill="currentColor" aria-hidden="true" />}
                <span>Học tiếp</span>
              </button>
            ) : null}

            {effectiveMode === 'path' && (
              <div id="dp-path-panel" className="scroll-mt-4">
                {freePortal && activeCourse && needsCourseTopicMapping && path && !pathLoading && !pathError ? (
                  <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/80 p-6 text-center">
                    <BookOpen size={30} className="mx-auto text-amber-700" aria-hidden="true" />
                    <p className="mt-3 font-bold text-slate-800">
                      {t('Khóa học này chưa có lộ trình luyện tập.', 'This course does not have a practice path yet.')}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {t(
                        'Chủ đề của khóa học chưa được cấu hình hoặc chưa có nội dung khả dụng. Vui lòng chọn khóa học khác hoặc liên hệ trung tâm.',
                        'Topics for this course have not been configured or do not have available content yet. Choose another course or contact the learning center.',
                      )}
                    </p>
                  </div>
                ) : (
                  <PathView
                    path={freePortal ? scopedPathWithLocks : scopedPath}
                    lockedTopicIds={freePortal ? lockedTrialTopicIds : null}
                    previewTopicId={freePortal ? previewTopicState.id : ''}
                    previewTopicSeq={freePortal ? previewTopicState.seq : 0}
                    practiceStats={stats}
                    loading={pathLoading}
                    error={pathError}
                    starting={starting}
                    initialTopicId={initialTopicId}
                    activeTopicId={subjectBarActiveId}
                    onTopicChange={setActivePathTopicId}
                    onStartStep={onStartStep}
                    onPathChanged={onPathChanged}
                    layout="wide"
                    showSubjectBar={false}
                    continueVideo={continueVideo}
                    onContinueVideoOpened={onContinueVideoOpened}
                    requestedLesson={requestedLesson}
                    onRequestedLessonOpened={onRequestedLessonOpened}
                  />
                )}
              </div>
            )}

            {effectiveMode === 'free' && (
              <div id="center-free-practice-panel" className="scroll-mt-4">
                <LessonPracticeCatalogPage embedded onSummaryChange={setCenterSummary} />
              </div>
            )}
          </section>
        </div>

        <aside className={freePortal ? 'min-w-0 space-y-4' : 'min-w-0 space-y-4 lg:col-span-4'}>
          {!freePortal && (
            <>
              <DailyPracticeGoalPanel practiceStats={stats} canSetGoal />
              <DuoDailyQuestsCard
                todayAnswers={Number(stats?.todayAnswers ?? stats?.todayQuestions) || 0}
                todayVideos={Number(stats?.todayVideos) || 0}
                todayXp={Number(stats?.todayXp) || 0}
                claimedQuestIds={stats?.claimedDailyQuestIds}
                onOpenPractice={heroAction}
                dewdropStyle={false}
              />
            </>
          )}
          {(() => {
            const spaced = overview?.spacedRepetition || stats?.spacedRepetition || { dueCount: 0, totalQueued: 0, rewardXp: 15, nextDueDay: '' };
            const dueCount = Number(spaced.dueCount) || 0;
            const totalQueued = Number(spaced.totalQueued) || 0;
            const rewardXp = Number(spaced.rewardXp) || 15;
            if (freePortal) {
              return (
                <section className="dew-card flex items-center justify-between gap-2.5 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
                      <Brain size={16} className="shrink-0 text-[#16A34A]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-black text-slate-900">Ôn lại câu sai</h3>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {dueCount > 0
                          ? `${dueCount} câu đến hạn hôm nay · +${rewardXp} XP`
                          : totalQueued > 0
                            ? `${totalQueued} câu chờ nhắc lại${spaced.nextDueDay ? ` từ ${spaced.nextDueDay}` : ''}`
                            : 'Chưa có câu nào cần ôn'}
                      </p>
                    </div>
                  </div>
                  {totalQueued > 0 ? (
                    <button
                      type="button"
                      disabled={starting}
                      onClick={() => { gameSounds.tap(); onStartSpacedReview?.(); }}
                      className="dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      {dueCount > 0 ? `Ôn ${Math.min(10, totalQueued)} câu` : 'Ôn sớm'}
                    </button>
                  ) : null}
                </section>
              );
            }
            return (
              <section className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
                      <Brain size={16} className="shrink-0 text-[#16A34A]" aria-hidden="true" />
                      <span>Ôn tập ngắt quãng</span>
                    </h3>
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                      Chu kỳ 1–3–7 ngày · +{rewardXp} XP
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 text-[11px] font-black ${dueCount > 0
                      ? 'inline-flex items-center rounded-full border border-red-600 bg-red-600 text-white px-2.5 py-0.5 text-[11px] font-black'
                      : totalQueued > 0
                        ? 'rounded-full bg-amber-100 text-amber-800'
                        : 'rounded-full bg-slate-100 text-slate-500'
                      }`}
                  >
                    {dueCount > 0
                      ? `${dueCount} câu đến hạn`
                      : totalQueued > 0
                        ? `${totalQueued} câu chờ lịch`
                        : 'Sạch lỗi'}
                  </span>
                </div>
                                  <p className="mt-2.5 text-xs font-medium leading-relaxed text-slate-600">
                    {totalQueued > 0
                      ? dueCount > 0
                        ? `Bạn có ${dueCount} câu từng làm sai đã tới lịch nhắc lại hôm nay (tổng ${totalQueued} câu đang theo dõi).`
                        : `Chưa có câu đến hạn hôm nay (${totalQueued} câu sẽ nhắc lại${spaced.nextDueDay ? ` từ ${spaced.nextDueDay}` : ''}). Bạn vẫn có thể ôn sớm ngay!`
                      : 'Các câu bạn làm sai trong quá trình luyện tập sẽ tự động vào đây để nhắc ôn sau 1, 3 và 7 ngày.'}
                  </p>
                <button
                  type="button"
                  disabled={starting || totalQueued === 0}
                  onClick={() => {
                    gameSounds.tap();
                    onStartSpacedReview?.();
                  }}
                  className="cms-btn cms-btn-primary mt-3 w-full !py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {starting ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={15} />}
                  {dueCount > 0
                    ? `Ôn tập ngay (${Math.min(10, totalQueued)} câu)`
                    : totalQueued > 0
                      ? 'Ôn sớm hàng đợi'
                      : 'Chưa có câu cần ôn'}
                </button>
              </section>
            );
          })()}
          {freePortal && completedSubjects.length > 0 && (
            <section className="dew-card dew-card-accent-blue p-4 md:p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
                    <Target size={15} className="shrink-0 text-[var(--dew-blue-600)]" aria-hidden="true" />
                    <span>Đánh giá kiến thức</span>
                  </h3>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    {placementResult
                      ? `Đạt ${placementResult.score}/${placementResult.total} · ${placementResult.ai?.levelLabel || placementResult.recommendedLevel || placementResult.subjectLabel || placementResult.matchedTopicName}`
                      : `Đánh giá kiến thức qua những môn đã học (${completedSubjects.length} môn đã hoàn thành)`}
                  </p>
                </div>
                {placementResult ? (
                  <span className="dew-badge-blue shrink-0 px-2.5 py-0.5 text-[10px] font-black">Đã đánh giá</span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 text-slate-800 shrink-0 px-2.5 py-0.5 text-[10px] font-black">
                    {completedSubjects.length} môn xong
                  </span>
                )}
              </div>
              {placementResult ? (
                <div className="mt-2.5 rounded-2xl border border-sky-200/75 bg-[var(--dew-surface-sky)] px-3 py-2 text-xs font-semibold text-slate-600">
                  Môn vừa đánh giá:{' '}
                  <strong className="font-bold text-[var(--dew-blue-600)]">
                    {placementResult.subjectLabel || placementResult.matchedTopicName}
                  </strong>
                </div>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {completedSubjects.slice(0, 3).map((subj) => (
                    <span
                      key={subj.id}
                      className="inline-flex items-center gap-1 rounded-full border border-sky-200/80 bg-[var(--dew-surface-sky)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--dew-blue-600)]"
                    >
                      <CheckCircle2 size={11} aria-hidden="true" />
                      <span className="max-w-[150px] truncate">{subj.name}</span>
                    </span>
                  ))}
                  {completedSubjects.length > 3 ? (
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                      +{completedSubjects.length - 3}
                    </span>
                  ) : null}
                </div>
              )}
              <button
                type="button"
                onClick={() => { gameSounds.tap(); setPlacementOpen(true); }}
                className="dew-btn-primary mt-3 inline-flex w-full items-center justify-center gap-1.5 py-2.5 text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <Target size={15} aria-hidden="true" />
                <span>{placementResult ? 'Đánh giá lại / Chọn môn' : 'Đánh giá kiến thức đã học'}</span>
              </button>
            </section>
          )}
        </aside>
      </div>

      {freePortal && (
        <section
          aria-label="Đổi khóa học đã đăng ký"
          className="dew-card flex flex-col gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-3.5 py-3 shadow-[0_6px_18px_-14px_rgba(15,23,42,0.14)] sm:px-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <BookOpen size={14} aria-hidden="true" />
              </span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                {t('Khóa học của tôi', 'My courses')}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">
                {enrolledCourses.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {effectiveTopicPathDone && (
                <button
                  type="button"
                  onClick={() => {
                    gameSounds.tap();
                    setCertOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-xs font-bold text-amber-800 transition hover:bg-amber-100 cursor-pointer"
                >
                  <Trophy size={13} aria-hidden="true" />
                  <span>{t('Chứng chỉ', 'Certificate')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  gameSounds.tap();
                  openAddCourse();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                <Plus size={13} aria-hidden="true" />
                <span>{t('Đăng ký thêm lớp', 'Add a class')}</span>
              </button>
            </div>
          </div>

          {enrolledCourses.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={t('Danh sách khóa học của tôi', 'My courses')}>
              {enrolledCourses.map((course) => {
                const isSelected = course.id === activeCourseId;
                const badgeText = course.status === 'trial'
                  ? t('Học thử', 'Trial')
                  : course.topicIds?.length
                    ? `${course.progress}%`
                    : t('Chưa có lộ trình', 'No learning path');
                return (
                  <button
                    key={course.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleSelectCourse(course)}
                    className={`inline-flex max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs font-bold transition cursor-pointer ${isSelected
                        ? 'border-red-600 bg-red-600 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                  >
                    {isSelected ? (
                      <Check size={13} strokeWidth={3} className="shrink-0 text-white" aria-hidden="true" />
                    ) : null}
                    <span className="max-w-[240px] truncate sm:max-w-[280px]">{tr(course.shortTitle)}</span>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold tabular-nums ${isSelected
                          ? 'bg-white/20 text-white'
                          : course.status === 'trial'
                            ? 'border border-amber-200/80 bg-amber-50 text-amber-700'
                            : 'border border-slate-200/80 bg-white text-slate-500'
                        }`}
                    >
                      {badgeText}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-500">
              <span>{t('Bạn chưa đăng ký lớp học nào. Chọn lớp để bắt đầu lộ trình học.', 'You have not enrolled in any classes yet. Choose a class to start learning.')}</span>
              <button
                type="button"
                onClick={() => {
                  gameSounds.tap();
                  openAddCourse();
                }}
                className="font-bold text-red-700 hover:underline cursor-pointer"
              >
                {t('Chọn lớp ngay', 'Choose a class')}
              </button>
            </div>
          )}
        </section>
      )}

      {freePortal && !newLearnerBannerDismissed && !stats?.playedToday && (Number(stats?.streak) || 0) === 0 && studyXp <= 50 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <GiaSuTinHoc24hMascotAvatar size={40} framed />
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-black text-slate-900">
                Chào bạn mới! Chọn nhịp học 5–10 phút bên cạnh và làm bài đầu tiên nhé
              </p>
              <p className="mt-0.5 text-[11.5px] font-semibold text-slate-600">
                Hoàn thành bài đầu tiên để mở khóa chuỗi Streak & rương nhiệm vụ hôm nay!
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setNewLearnerBannerDismissed(true)}
              aria-label="Đóng lời chào bạn mới"
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {freePortal ? (
        <StandardModal
          open={toolSheet !== ''}
          onClose={() => setToolSheet('')}
          title={toolSheet === 'pace' ? 'Nhịp học và giờ nhắc' : 'Nhiệm vụ hôm nay'}
        >
          {toolSheet === 'pace' ? (
            <DewMicroGoalCard
              todayXp={Number(stats?.todayXp) || 0}
              microGoalMinutes={stats?.microGoalMinutes ?? null}
              dewdropStyle
              footer={<DewStreakReminderCard stats={stats} compact />}
            />
          ) : (
            <DuoDailyQuestsCard
              todayAnswers={Number(stats?.todayAnswers ?? stats?.todayQuestions) || 0}
              todayVideos={Number(stats?.todayVideos) || 0}
              todayXp={Number(stats?.todayXp) || 0}
              claimedQuestIds={stats?.claimedDailyQuestIds}
              onOpenPractice={() => setToolSheet('')}
              dewdropStyle
            />
          )}
        </StandardModal>
      ) : null}

      {buyXpOpen && (
        <BuyXpModal
          packs={xpPacks}
          onClose={() => setBuyXpOpen(false)}
          onPaid={(status) => {
            onBuyXpPaid?.(status);
          }}
        />
      )}
      {certOpen && (
        <DigitalCertificateModal
          open={certOpen}
          onClose={() => setCertOpen(false)}
          studentName={certStudent.studentName}
          studentCode={certStudent.studentCode}
          studentId={certStudent.studentId}
          courseId={mode === 'path' ? (pathTopic?.topic?.id || topicId || 'dewskill') : (topicId || pathTopic?.topic?.id || 'dewskill')}
          courseTitle={mode === 'path'
            ? (pathTopic?.topic?.name || selected?.name || topics[0]?.name || 'Lộ trình Tin học GiaSuTinHoc24h')
            : (selected?.name || pathTopic?.topic?.name || 'Luyện tập Tin học GiaSuTinHoc24h')}
          instructorName="GiaSuTinHoc24h"
          certificateScope="subject"
          completionRate={pathTopic?.totalUnits
            ? Math.min(100, Math.round(((pathTopic.completedUnits || 0) / pathTopic.totalUnits) * 100))
            : 0}
        />
      )}
      {freePortal && placementOpen && completedSubjects.length > 0 && (
        <PlacementTestModal
          open={placementOpen}
          onClose={() => setPlacementOpen(false)}
          studentId={certStudent.studentId}
          completedSubjects={completedSubjects}
          topics={(path?.topics || []).map((t) => t.topic).filter(Boolean).length
            ? (path?.topics || []).map((t) => t.topic).filter(Boolean)
            : topics}
          onApplied={(res) => {
            setPlacementResult(res);
          }}
        />
      )}
    </div>
  );
}

// ── Màn chơi ─────────────────────────────────────────────────────────────────
function ReloadAbandonNoticeModal({ lostXp, onClose }) {
  useEffect(() => { gameSounds.sad(); }, []);

  return createPortal(
    <div className="fixed inset-0 z-[9800] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]" role="presentation">
      <div
        className="cms-goal-in w-full max-w-sm overflow-hidden rounded-[28px] bg-white text-center shadow-2xl"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dp-reload-notice-title"
      >
        <div className="bg-gradient-to-br from-amber-50 via-white to-orange-50 px-6 pb-5 pt-6">
          <Mascot mood="thinking" size={92} className="mx-auto" />
          <h2 id="dp-reload-notice-title" className="mt-2 text-xl font-black text-slate-900">
            Lượt luyện tập trước đã hủy
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {lostXp > 0
              ? `Bạn vừa tải lại hoặc rời trang khi đang luyện. Lượt đó đã bị hủy (có thể mất tối đa −${lostXp} XP). Lần sau bấm Thoát hoặc F5 để xác nhận trước khi rời.`
              : 'Bạn vừa tải lại hoặc rời trang khi đang luyện. Lượt trước đã bị hủy - hãy bắt đầu lượt mới khi sẵn sàng.'}
          </p>
        </div>
        <div className="p-5">
          <button type="button" onClick={onClose} className="cms-btn cms-btn-primary w-full !py-3">
            Đã hiểu
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function PlayScreen({ session, stats, onQuit, onFinished }) {
  const [quitOpen, setQuitOpen] = useState(false);
  const [quitMode, setQuitMode] = useState('quit');
  const [quitting, setQuitting] = useState(false);
  const allowUnloadRef = useRef(false);
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [result, setResult] = useState(null);
  const [reveal, setReveal] = useState(null);
  const [hintText, setHintText] = useState('');
  const [busy, setBusy] = useState(false);
  const [profileXp, setProfileXp] = useState(() => session.profileXp ?? stats?.xpTotal ?? 0);
  const [sessionXp, setSessionXp] = useState(0);
  const [studyXpTotal, setStudyXpTotal] = useState(() => Math.max(0, Number(stats?.studyXpTotal ?? stats?.xpTotal ?? 0) || 0));
  useEffect(() => {
    if (typeof stats?.studyXpTotal === 'number') {
      setStudyXpTotal(Math.max(0, stats.studyXpTotal));
    }
  }, [stats?.studyXpTotal]);
  useEffect(() => {
    const onStatsChanged = (event) => {
      if (typeof event?.detail?.xpTotal === 'number') {
        setProfileXp(event.detail.xpTotal);
      }
      if (typeof event?.detail?.studyXpTotal === 'number') {
        setStudyXpTotal(Math.max(0, event.detail.studyXpTotal));
      }
      const spendXp = Number(event?.detail?.spendXp || 0);
      if (spendXp > 0) {
        setHintChargedXp(0);
        window.requestAnimationFrame(() => setHintChargedXp(spendXp));
      }
    };
    window.addEventListener(DAILY_PRACTICE_STATS_EVENT, onStatsChanged);
    return () => window.removeEventListener(DAILY_PRACTICE_STATS_EVENT, onStatsChanged);
  }, []);
  const { currentUser, students } = useData() || {};
  const { language } = useLanguage();
  const learnerProfile = useMemo(() => {
    const uid = String(currentUser?.id || currentUser?._id || '').trim();
    const matchedStudent = uid && Array.isArray(students)
      ? students.find((s) => String(s?.id || s?._id || '') === uid)
      : null;
    if (!matchedStudent) return currentUser;
    return {
      ...currentUser,
      ...matchedStudent,
      profile: matchedStudent,
      user: currentUser,
    };
  }, [currentUser, students]);
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount(learnerProfile);
  const prevWasWrongRef = useRef(false);
  const wrongStreakRef = useRef(0);
  const [spokenLine, setSpokenLine] = useState('');

  useEffect(() => {
    resetRecentMascotLines();
    return () => {
      cancelMascotSpeech();
    };
  }, []);
  const [correctCombo, setCorrectCombo] = useState(0);
  const comboRef = useRef(0);
  const [comboBonusXp, setComboBonusXp] = useState(0);
  const [lastComboBonus, setLastComboBonus] = useState(0);
  const [comboCelebration, setComboCelebration] = useState(null);
  const [explainOpen, setExplainOpen] = useState(false);
  const [hintChargedXp, setHintChargedXp] = useState(0);
  const [feedbackTitle, setFeedbackTitle] = useState('');
  const [error, setError] = useState('');
  const [buyXpOpen, setBuyXpOpen] = useState(false);
  const [videoDoneIds, setVideoDoneIds] = useState(() => {
    const init = {};
    for (const q of session?.questions || []) {
      if (q?.type === 'video' && q.watched) init[q.id] = true;
    }
    return init;
  });
  const question = session.questions[index];
  const total = session.questions.length;
  const meta = QUESTION_TYPES[question.type] || QUESTION_TYPES.mcq;
  const level = difficultyMeta(question.difficulty);
  const isVideoQuestion = question.type === 'video';
  const videoCompleted = isVideoQuestion && Boolean(videoDoneIds[question.id]);
  const isPathSession = session.mode === 'path' || Boolean(session.path);
  const xpDisabled = Boolean(session.xpDisabled || (!isPathSession && session.mode === 'free') || session.review || session.path?.review);
  const stakeXp = xpDisabled ? 0 : (session.stakeXp ?? 0);
  const perQuestionStake = session.perQuestionStakeXp || QUESTION_STAKE_XP;
  const isTestOutStake = Boolean(session.path?.testOut) && stakeXp > 0;
  const isPerQuestion = !xpDisabled && !session.recovery && !isTestOutStake && isPathSession;
  const mandatory = !xpDisabled && Boolean(session.mandatory ?? (stakeXp > 0 || isPerQuestion));
  const walletXp = inPlayWalletXp(profileXp, isTestOutStake ? stakeXp : 0);
  const hintShareXp = !xpDisabled
    ? (isPerQuestion ? Math.floor(perQuestionStake / 2) : (stakeXp > 0 && total > 0 ? Math.floor(stakeXp / (2 * total)) : 0))
    : 0;
  const headerChips = useMemo(
    () => playQuestionHeaderChips({ path: session.path, typeLabel: meta.label, levelMeta: level }),
    [session.path, meta.label, level],
  );

  useEffect(() => {
    setExplainOpen(false);
    setHintChargedXp(0);
  }, [question.id]);

  const submit = useCallback(async (answer) => {
    if (!answer || busy || result) return;
    setBusy(true);
    setError('');
    setChosen(answer.index ?? answer.value ?? null);
    try {
      const data = await dailyPracticeApi.student.answer(session.id, question.id, answer);
      setResult(data);
      // Máy chủ chỉ chốt XP lượt khi hoàn thành, nên ô XP cộng dồn thưởng từng câu đúng.
      if (isPerQuestion) setSessionXp((prev) => prev + Math.max(0, Number(data.rewardXp) || 0));
      else if (typeof data.sessionXp === 'number') setSessionXp(Math.max(0, data.sessionXp));
      if (typeof data.studyXpTotal === 'number') {
        setStudyXpTotal(Math.max(0, data.studyXpTotal));
      }
      if (typeof data.profileXp === 'number') {
        setProfileXp(data.profileXp);
        emitDailyPracticeStats({
          xpTotal: data.profileXp,
          ...(typeof data.studyXpTotal === 'number' ? { studyXpTotal: data.studyXpTotal } : {}),
          ...(typeof data.purchasedXp === 'number' ? { purchasedXp: data.purchasedXp } : {}),
          ...(typeof data.dailyXp === 'number' ? { dailyXp: data.dailyXp } : {}),
        });
      }
      const prevWasWrong = prevWasWrongRef.current;
      if (data.correct) {
        const comboStep = evaluateComboStep({
          prevCombo: comboRef.current,
          isCorrect: true,
          isGiaSuTinHoc24h,
          xpDisabled,
        });
        comboRef.current = comboStep.nextCombo;
        wrongStreakRef.current = 0;
        prevWasWrongRef.current = false;
        setCorrectCombo(comboStep.nextCombo);
        if (isGiaSuTinHoc24h) {
          if (comboStep.bonusXp > 0) {
            setComboBonusXp((prev) => prev + comboStep.bonusXp);
            setLastComboBonus(comboStep.bonusXp);
          } else {
            setLastComboBonus(0);
          }
          if (shouldShowComboCelebration(comboStep.nextCombo)) {
            setComboCelebration(comboStep.nextCombo);
          }
          dewSound.correct();
        } else {
          if (shouldShowComboCelebration(comboStep.nextCombo)) {
            setComboCelebration(comboStep.nextCombo);
          }
          gameSounds.correct();
        }
        // Mốc ×3/×5/×10 rung theo nhịp đếm của màn chúc mừng; gọi ở đây để gộp với nhịp rung của tiếng "đúng".
        triggerDewHaptic(shouldShowComboCelebration(comboStep.nextCombo)
          ? `combo${comboStep.nextCombo}`
          : (comboStep.nextCombo >= 3 ? 'combo' : 'correct'));
        const line = pickContextualMascotLine({
          isCorrect: true,
          comboCount: comboStep.nextCombo,
          prevWasWrong,
          wrongStreak: 0,
          questionIndex: index,
          totalQuestions: total,
          user: learnerProfile,
          lang: language,
        });
        setSpokenLine(line);
        setFeedbackTitle(randomPraise());
      } else {
        comboRef.current = 0;
        const nextWrongStreak = wrongStreakRef.current + 1;
        wrongStreakRef.current = nextWrongStreak;
        prevWasWrongRef.current = true;
        setCorrectCombo(0);
        setLastComboBonus(0);
        setFeedbackTitle(randomComfort());
        if (isGiaSuTinHoc24h) {
          dewSound.wrong();
        } else {
          gameSounds.wrong();
        }
        triggerDewHaptic('wrong');
        const line = pickContextualMascotLine({
          isCorrect: false,
          comboCount: 0,
          prevWasWrong,
          wrongStreak: nextWrongStreak,
          questionIndex: index,
          totalQuestions: total,
          user: learnerProfile,
          lang: language,
        });
        setSpokenLine(line);
      }
    } catch (err) {
      setError(err.message || 'Không gửi được câu trả lời');
    } finally {
      setBusy(false);
    }
  }, [busy, index, isGiaSuTinHoc24h, isPerQuestion, language, learnerProfile, question.id, result, session.id, total, xpDisabled]);

  const askHint = async () => {
    if (reveal || result || busy) return;
    setBusy(true);
    try {
      const data = await dailyPracticeApi.student.hint(session.id, question.id);
      gameSounds.hint();
      const charged = Math.max(0, Number(data.charged) || 0);
      if (typeof data.profileXp === 'number') {
        setProfileXp(data.profileXp);
        emitDailyPracticeStats({
          xpTotal: data.profileXp,
          ...(typeof data.studyXpTotal === 'number' ? { studyXpTotal: data.studyXpTotal } : {}),
          ...(typeof data.purchasedXp === 'number' ? { purchasedXp: data.purchasedXp } : {}),
          ...(typeof data.dailyXp === 'number' ? { dailyXp: data.dailyXp } : {}),
        });
      }
      if (charged > 0) setHintChargedXp(charged);
      setReveal(data.reveal || {});
      setHintText(data.hint || '');
    } catch (err) {
      setError(err.message || 'Không lấy được gợi ý');
    } finally {
      setBusy(false);
    }
  };

  const next = async () => {
    cancelMascotSpeech();
    setSpokenLine('');
    if (index + 1 < total) {
      setIndex(index + 1);
      setPending(null);
      setChosen(null);
      setResult(null);
      setReveal(null);
      setHintText('');
      setLastComboBonus(0);
      return;
    }
    setBusy(true);
    allowUnloadRef.current = true;
    try {
      onFinished(withCompletionBonus(await dailyPracticeApi.student.finish(session.id), result?.studyXpTotal));
    } catch (err) {
      allowUnloadRef.current = false;
      setError(err.message || 'Không lưu được kết quả');
      setBusy(false);
    }
  };

  const confirmQuit = async () => {
    if (quitting) return;
    setQuitting(true);
    try {
      const data = await dailyPracticeApi.student.abandon(session.id);
      allowUnloadRef.current = true;
      if (quitMode === 'reload') {
        writeReloadAbandonNotice(quitLossXp);
        setQuitOpen(false);
        window.location.reload();
        return;
      }
      onQuit(data);
    } catch {
      allowUnloadRef.current = true;
      if (quitMode === 'reload') {
        writeReloadAbandonNotice(quitLossXp);
        setQuitOpen(false);
        window.location.reload();
        return;
      }
      onQuit(null);
    } finally {
      setQuitting(false);
      setQuitOpen(false);
    }
  };

  const props = { question, reveal, result, onChange: setPending };
  const stepDone = isVideoQuestion ? videoCompleted : Boolean(result);
  const progress = Math.round(((index + (stepDone ? 1 : 0)) / total) * 100);
  const immediate = question.type === 'mcq' || question.type === 'truefalse';
  const contextLabel = headerChips[0]?.text || level.label;
  const answeredCount = index + (stepDone ? 1 : 0);
  const remainingQuestions = Math.max(0, total - answeredCount);
  const quitLossXp = isPerQuestion ? Math.max(0, total - answeredCount) * perQuestionStake : stakeXp;
  const lossOnQuit = Math.max(stakeXp, quitLossXp);
  const confirmedQuestionXp = result?.correct
    ? (typeof result.rewardXp === 'number' && result.rewardXp > 0
      ? result.rewardXp
      : (typeof result.xpDelta === 'number' && result.xpDelta > 0
        ? result.xpDelta
        : (typeof result.xp === 'number' && result.xp > 0
          ? result.xp
          : (isPerQuestion ? (question.type === 'ribbon_sim' ? (Number(question.xpReward) || 10) : perQuestionStake) : 0))))
    : 0;
  const wrongPenaltyXp = result && !result.correct && !result.practiceOnly && !xpDisabled
    ? Math.max(0, Number(result.wrongPenaltyXp) || 0)
    : 0;

  const leaveGuardRef = useRef({ sessionId: session.id, lossOnQuit: 0 });
  leaveGuardRef.current = { sessionId: session.id, lossOnQuit };

  const { setFocusMode } = useFocusMode();
  useEffect(() => () => setFocusMode(false), [setFocusMode]);
  useEffect(() => {
    setPracticeSessionActive(true);
    return () => setPracticeSessionActive(false);
  }, []);

  useEffect(() => {
    const handleReloadShortcut = (event) => {
      if (allowUnloadRef.current) return;
      const key = String(event.key || '');
      const isReloadKey = key === 'F5' || ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'r');
      if (!isReloadKey) return;
      event.preventDefault();
      event.stopPropagation();
      setQuitMode('reload');
      setQuitOpen(true);
    };

    const handlePageHide = () => {
      if (allowUnloadRef.current) return;
      allowUnloadRef.current = true;
      const { sessionId, lossOnQuit: loss } = leaveGuardRef.current;
      if (sessionId) {
        dailyPracticeApi.student.abandonBeacon(sessionId);
      }
      writeReloadAbandonNotice(loss);
    };

    const handleNavigate = (event) => {
      if (allowUnloadRef.current) return;
      if (event?.navigationType !== 'reload') return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      setQuitMode('reload');
      setQuitOpen(true);
    };

    window.addEventListener('keydown', handleReloadShortcut, true);
    window.addEventListener('pagehide', handlePageHide);
    const nav = window.navigation;
    if (nav?.addEventListener) nav.addEventListener('navigate', handleNavigate);
    return () => {
      window.removeEventListener('keydown', handleReloadShortcut, true);
      window.removeEventListener('pagehide', handlePageHide);
      if (nav?.removeEventListener) nav.removeEventListener('navigate', handleNavigate);
    };
  }, []);

  const keyActionsRef = useRef({});
  keyActionsRef.current = {
    blocked: quitOpen || buyXpOpen || Boolean(comboCelebration),
    busy,
    question,
    isVideoQuestion,
    videoCompleted,
    result,
    reveal,
    pending,
    immediate,
    submit,
    askHint,
    next,
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target instanceof Element) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
      }
      const s = keyActionsRef.current;
      if (s.blocked || s.busy || !s.question) return;
      const key = String(event.key || '');
      const lower = key.toLowerCase();

      if (s.isVideoQuestion) {
        if (s.videoCompleted && (key === 'Enter' || key === 'ArrowRight')) {
          event.preventDefault();
          gameSounds.tap();
          s.next();
        }
        return;
      }

      if (s.result) {
        if (key === 'Enter' || key === 'ArrowRight') {
          event.preventDefault();
          cancelMascotSpeech();
          gameSounds.tap();
          s.next();
        }
        return;
      }

      if (lower === 'h' && !s.reveal) {
        event.preventDefault();
        s.askHint();
        return;
      }

      if (s.question.type === 'mcq') {
        const map = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
        if (Object.prototype.hasOwnProperty.call(map, lower)) {
          const idx = map[lower];
          const eliminated = new Set(s.reveal?.eliminate || []);
          if (Array.isArray(s.question.options) && idx < s.question.options.length && !eliminated.has(idx)) {
            event.preventDefault();
            gameSounds.tap();
            s.submit({ index: idx });
          }
        }
        return;
      }

      if (s.question.type === 'truefalse') {
        if (lower === '1' || lower === 'a' || lower === 'd') {
          event.preventDefault();
          gameSounds.tap();
          s.submit({ value: true });
        } else if (lower === '2' || lower === 'b' || lower === 's') {
          event.preventDefault();
          gameSounds.tap();
          s.submit({ value: false });
        }
        return;
      }

      if (!s.immediate && s.pending && key === 'Enter') {
        event.preventDefault();
        s.submit(s.pending);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      className={`dew-student-theme dew-quiz-canvas relative flex min-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-[24px] lg:rounded-[32px] ${isGiaSuTinHoc24h ? 'bg-[#F8FAFC]' : 'bg-[#F8FAFC]'} px-3 py-3 transition-shadow duration-300 sm:px-6 lg:py-8 ${isGiaSuTinHoc24h && result
        ? (result.correct
          ? (correctCombo >= 3
            ? 'shadow-[inset_0_0_30px_rgba(245,158,11,0.42)] lg:shadow-[inset_0_0_28px_rgba(34,197,94,0.32)]'
            : 'shadow-[inset_0_0_26px_rgba(34,197,94,0.36)] lg:shadow-[inset_0_0_28px_rgba(34,197,94,0.32)]')
          : 'shadow-[inset_0_0_26px_rgba(239,68,68,0.28)] lg:shadow-[inset_0_0_28px_rgba(239,68,68,0.24)]')
        : ''
        }`}
    >
      {/* Các hạt giọt nước pha lê 3D trang trí ở nền & các góc */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="dew-water-orb -top-4 right-[28%] h-14 w-14 opacity-85" />
        <div className="dew-water-orb right-6 top-16 h-12 w-12 opacity-80" />
        <div className="dew-water-orb -left-4 top-28 h-16 w-16 opacity-80" />
        <div className="dew-water-orb left-12 top-16 h-4 w-4 opacity-70" />
        <div className="dew-water-orb bottom-24 right-4 h-16 w-16 opacity-80" />
        <div className="dew-water-orb bottom-10 left-8 h-14 w-14 opacity-75" />
        <div className="dew-water-orb bottom-4 left-[28%] h-5 w-5 opacity-75" />
        <div className="dew-water-orb bottom-28 left-20 h-4 w-4 opacity-65" />
      </div>

      <PracticeTopBar
        contextLabel={contextLabel}
        currentIndex={index + 1}
        total={total}
        remainingQuestions={remainingQuestions}
        progress={progress}
        confirmedXp={confirmedQuestionXp + (isGiaSuTinHoc24h && result?.correct ? lastComboBonus : 0)}
        userXP={walletXp}
        sessionXp={xpDisabled ? 0 : sessionXp + (isGiaSuTinHoc24h ? comboBonusXp : 0)}
        studyXp={studyXpTotal}
        perQuestionXp={isPerQuestion ? (question.type === 'ribbon_sim' ? (Number(question.xpReward) || 10) : perQuestionStake) : 0}
        stakeXp={isTestOutStake ? stakeXp : 0}
        doubleXpUntil={stats?.doubleXpUntil}
        xpDisabled={xpDisabled}
        combo={correctCombo}
        hintChargedXp={hintChargedXp}
        onQuit={() => { setQuitMode('quit'); setQuitOpen(true); }}
      />

      {isGiaSuTinHoc24h && correctCombo >= 3 ? (
        <ComboBadge
          key={correctCombo}
          correctCombo={correctCombo}
          bonusXp={result?.correct ? lastComboBonus : 0}
        />
      ) : null}

      {/* Thẻ câu hỏi chính kèm hạt sương 3D bám nhẹ viền thẻ */}
      <div className="relative z-10 mx-auto w-full max-w-4xl">
        {isGiaSuTinHoc24h ? (
          <>
            <span aria-hidden="true" className="dew-water-orb -left-3.5 top-[34%] z-20 hidden h-9 w-9 opacity-85 sm:block" />
            <span aria-hidden="true" className="dew-water-orb -right-4 top-[38%] z-20 hidden h-11 w-11 opacity-90 sm:block" />
            <span aria-hidden="true" className="dew-water-orb -right-2.5 bottom-14 z-20 hidden h-7 w-7 opacity-80 sm:block" />
          </>
        ) : null}
        <section
          className={dewClass(
            `dew-app-card relative z-10 w-full overflow-hidden rounded-3xl bg-white p-6 transition-shadow duration-300 md:p-8 ${result
              ? (result.correct
                ? 'border border-emerald-200 border-t-4 border-t-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.16),inset_0_0_16px_rgba(16,185,129,0.06)]'
                : 'border border-red-200/80 border-t-4 border-t-red-500 shadow-[0_0_24px_rgba(239,68,68,0.18),inset_0_0_16px_rgba(239,68,68,0.06)]')
              : ''
            }`,
            'relative z-10 w-full overflow-hidden rounded-[28px] border border-slate-200 bg-white p-6 shadow-md md:p-8',
          )}
        >
          {!(isGiaSuTinHoc24h && result) ? (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#F87171] via-red-600 to-red-800" />
          ) : null}
          {result?.correct && <Confetti />}

          <div className="flex items-start justify-between gap-4 border-b border-slate-100/90 pb-5 sm:pb-6">
            <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-slate-200 bg-slate-50 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.10),inset_0_2px_4px_#fff] sm:h-16 sm:w-16">
                <Mascot
                  mood={resolvePracticeMascotMood({
                    isGiaSuTinHoc24h,
                    isVideoQuestion,
                    videoCompleted,
                    result,
                    correctCombo,
                    difficulty: level.id,
                    step: session.path?.step || '',
                    testOut: Boolean(session.path?.testOut),
                    busy,
                    reveal: Boolean(reveal),
                    quitOpen,
                  })}
                  size={48}
                  className="shrink-0"
                />
              </div>
              <div className="min-w-0 flex-1">
                {isGiaSuTinHoc24h && question.type === 'ribbon_sim' ? (
                  <span className="mb-1 inline-flex items-center rounded-full bg-gradient-to-r from-[#38BDF8] to-[#2563EB] px-3 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
                    Thực hành tương tác
                  </span>
                ) : (
                  <p className="text-xs font-bold text-slate-500 sm:text-[13px]">
                    {PLAY_QUESTION_CHROME.label} · {meta.label}
                  </p>
                )}
                <h2 className="mt-0.5 text-lg font-extrabold leading-snug text-slate-900 sm:text-xl md:text-[22px]">
                  {question.prompt}
                </h2>
              </div>
            </div>

            {!isGiaSuTinHoc24h && !result && !isVideoQuestion ? (
              <button
                type="button"
                onClick={askHint}
                disabled={Boolean(reveal) || busy}
                aria-label={reveal ? 'Đã dùng gợi ý' : (xpDisabled ? 'Gợi ý' : `Gợi ý, trừ ngay ${hintShareXp} XP`)}
                title={xpDisabled ? 'Gợi ý (không ảnh hưởng XP)' : `Gợi ý, trừ ngay −${hintShareXp} XP`}
                className={dewClass(
                  'dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50',
                  'inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer disabled:opacity-50',
                )}
              >
                <Lightbulb size={14} className={reveal ? 'text-slate-400' : 'text-amber-500'} aria-hidden="true" />
                <span>{reveal ? 'Đã gợi ý' : 'Gợi ý'}</span>
                {!xpDisabled && !reveal && hintShareXp > 0 ? (
                  <span className="rounded-full bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                    −{hintShareXp}
                  </span>
                ) : null}
              </button>
            ) : null}
          </div>

          {isVideoQuestion ? (
            <div className="mt-4 space-y-3.5">
              <div className="w-full">
                <PathVideoModal
                  key={`${session.id}:${question.id}`}
                  unit={{ id: session.path?.unitId || session.unitId, topicId: session.topic?.id }}
                  videos={question.video ? [{ ...question.video, source: 'step' }] : []}
                  initialVideoId={question.video?.id || ''}
                  singleVideoOnly
                  embedded
                  hideStudyTools
                  frameless
                  review={xpDisabled}
                  onWatched={async (videoId, metaInfo) => {
                    const targetUnitId = session.path?.unitId || session.unitId;
                    if (targetUnitId && videoId && !metaInfo?.initialSync) {
                      await dailyPracticeApi.student.videoWatched(targetUnitId, videoId);
                    }
                    setVideoDoneIds((prev) => ({ ...prev, [question.id]: true }));
                    if (metaInfo?.completedJustNow) {
                      setHintChargedXp(0);
                      gameSounds.correct();
                      setError('');
                    }
                  }}
                />
              </div>
              {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 sm:px-4 ${videoCompleted
                ? 'border-red-200 bg-red-50/75'
                : 'border-slate-200 bg-slate-50/80'
                }`}>
                <div className="min-w-0 flex-1">
                  {videoCompleted ? (
                    <p className="dp-play-video-status-text font-semibold text-red-800">
                      {question.watched
                        ? 'Video này bạn đã hoàn thành trước đó - đáp án đã được ghi nhớ ở trên, bạn có thể bấm tiếp tục ngay.'
                        : 'Đã xem video và trả lời đúng hết câu hỏi tương tác - bạn có thể chuyển sang câu tiếp theo.'}
                    </p>
                  ) : (
                    <p className="dp-play-video-status-text font-medium text-slate-600">
                      Xem video và trả lời đúng tất cả mốc trắc nghiệm trong video để mở khóa câu tiếp theo.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!videoCompleted || busy}
                  onClick={() => {
                    if (!videoCompleted || busy) return;
                    gameSounds.tap();
                    next();
                  }}
                  className={`dp-play-video-next-btn flex w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2 font-black transition ${videoCompleted && !busy
                    ? 'dew-btn-primary text-white cursor-pointer'
                    : 'rounded-full border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed !shadow-none'
                    }`}
                >
                  {videoCompleted ? <ChevronRight size={17} /> : <Lock size={15} />}
                  {videoCompleted
                    ? (index + 1 >= total ? 'Hoàn thành' : 'Tiếp tục')
                    : 'Hoàn thành video để tiếp tục'}
                </button>
              </div>
            </div>
          ) : (
            <>

              {question.imageUrl && (
                <img src={question.imageUrl} alt="" className="mt-5 max-h-60 w-full rounded-2xl bg-slate-50 object-contain p-2 ring-1 ring-slate-200/70" />
              )}

              <div className="relative mt-6" key={question.id}>
                {!immediate && result?.correct ? (
                  <DewSplashParticles active className="right-8 top-4" />
                ) : null}
                {!immediate && result?.correct && confirmedQuestionXp > 0 ? (
                  <DewXpDeltaBadge delta={confirmedQuestionXp} kind="gain" className="absolute right-4 -top-3 z-20" />
                ) : null}
                {!immediate && result && !result.correct && wrongPenaltyXp > 0 ? (
                  <DewXpDeltaBadge delta={wrongPenaltyXp} kind="loss" className="absolute right-4 -top-2 z-20" />
                ) : null}
                {question.type === 'mcq' && (
                  <McqQuestion
                    {...props}
                    chosen={chosen}
                    xpDelta={confirmedQuestionXp}
                    wrongPenaltyXp={wrongPenaltyXp}
                    onSubmit={submit}
                  />
                )}
                {question.type === 'truefalse' && (
                  <TrueFalseQuestion
                    {...props}
                    chosen={chosen}
                    xpDelta={confirmedQuestionXp}
                    wrongPenaltyXp={wrongPenaltyXp}
                    onSubmit={submit}
                  />
                )}
                {question.type === 'order' && <OrderQuestion {...props} />}
                {question.type === 'match' && <MatchQuestion {...props} />}
                {question.type === 'fill' && <FillQuestion {...props} />}
                {question.type === 'sort' && <SortQuestion {...props} />}
                {question.type === 'ribbon_sim' && <RibbonSimulatorQuestion {...props} />}
              </div>
              {error && <p className="mt-4 text-sm font-semibold text-red-600">{error}</p>}

              {result && (
                <AnswerFeedback
                  question={question}
                  result={result}
                  feedbackTitle={feedbackTitle}
                  confirmedXp={confirmedQuestionXp}
                  combo={correctCombo}
                  spokenLine={spokenLine}
                  rewardKey={`${session.id}:${question.id}`}
                  isLastQuestion={index + 1 >= total}
                  busy={busy}
                  onNext={next}
                  xpDisabled={xpDisabled}
                  explainOpen={explainOpen}
                  onExplainOpenChange={setExplainOpen}
                />
              )}

              {!result ? (
                isGiaSuTinHoc24h ? (
                  <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-3.5">
                    {!immediate && question.type === 'ribbon_sim' ? (
                      <p className="text-xs font-semibold text-slate-500 sm:text-sm">
                        Chạm trực tiếp vào nút lệnh trên thanh công cụ như đang dùng{' '}
                        {question.app === 'excel' ? 'Excel' : question.app === 'powerpoint' ? 'PowerPoint' : 'Word'} thật
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={askHint}
                        disabled={Boolean(reveal) || busy}
                        aria-label={reveal ? 'Đã dùng gợi ý' : (xpDisabled ? 'Gợi ý' : `Gợi ý, trừ ngay ${hintShareXp} XP`)}
                        title={xpDisabled ? 'Gợi ý (không ảnh hưởng XP)' : `Gợi ý, trừ ngay −${hintShareXp} XP`}
                        className="dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
                      >
                        <Lightbulb size={14} className={reveal ? 'text-slate-400' : 'text-amber-500'} aria-hidden="true" />
                        <span>{reveal ? 'Đã gợi ý' : 'Gợi ý'}</span>
                        {!xpDisabled && !reveal && hintShareXp > 0 ? (
                          <span className="rounded-full bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                            −{hintShareXp}
                          </span>
                        ) : null}
                      </button>

                      {!immediate ? (
                        <button
                          type="button"
                          onClick={() => submit(pending)}
                          disabled={!pending || busy}
                          className="dew-btn-primary inline-flex items-center justify-center gap-2 px-7 py-2.5 text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {busy ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} strokeWidth={2} aria-hidden="true" />}
                          <span>Kiểm tra</span>
                        </button>
                      ) : (
                        <p className="text-right text-xs font-medium italic text-slate-500">
                          Chọn 1 đáp án bên trên
                        </p>
                      )}
                    </div>
                  </div>
                ) : !immediate ? (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-2">
                    {question.type === 'ribbon_sim' ? (
                      <p className="text-xs font-semibold text-slate-500 sm:text-sm">
                        Chạm trực tiếp vào nút lệnh trên thanh công cụ như đang dùng{' '}
                        {question.app === 'excel' ? 'Excel' : question.app === 'powerpoint' ? 'PowerPoint' : 'Word'} thật
                      </p>
                    ) : <span />}
                    <button
                      type="button"
                      onClick={() => submit(pending)}
                      disabled={!pending || busy}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-red-600 hover:bg-red-700 text-white px-7 py-3 text-sm font-extrabold shadow-md cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busy ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} strokeWidth={2} aria-hidden="true" />}
                      <span>Kiểm tra</span>
                    </button>
                  </div>
                ) : (
                  <p className="mt-5 text-center text-xs font-medium italic text-slate-500">
                    Chọn một đáp án phía trên để trả lời
                  </p>
                )
              ) : null}
            </>
          )}
        </section>

        {!isVideoQuestion && hintText ? (
          <div className="mt-3.5 space-y-1.5" role="note" aria-live="polite">
            <p
              className={
                isGiaSuTinHoc24h
                  ? 'flex items-start gap-2.5 rounded-2xl border border-amber-200/85 bg-white/95 px-4 py-3 text-sm font-medium leading-relaxed text-slate-700 shadow-sm backdrop-blur-md'
                  : 'dp-play-hint-reveal !mt-0'
              }
            >
              <Lightbulb
                size={PLAY_QUESTION_CHROME.icon.hintSize}
                strokeWidth={PLAY_QUESTION_CHROME.icon.strokeWidth}
                className={`mt-0.5 shrink-0 ${isGiaSuTinHoc24h ? 'text-amber-500' : 'text-slate-500'}`}
                aria-hidden="true"
              />
              <span>{hintText}</span>
            </p>
            {!isGiaSuTinHoc24h && hintChargedXp > 0 ? (
              <p className="dp-play-hint-charge">Đã trừ <strong>−{hintChargedXp} XP</strong> từ ví của bạn.</p>
            ) : null}
          </div>
        ) : null}

        {!isVideoQuestion ? (
          <p
            className={`mt-4 hidden items-center justify-center gap-2 text-xs font-medium text-slate-500 ${isGiaSuTinHoc24h ? 'lg:flex' : 'sm:flex'
              }`}
          >
            <span>Phím tắt:</span>
            {result ? (
              <span>
                <kbd className="rounded-md border border-white bg-white/85 px-1.5 py-0.5 text-[11px] font-bold text-slate-600 shadow-2xs">Enter</kbd>
                {' hoặc '}
                <kbd className="rounded-md border border-white bg-white/85 px-1.5 py-0.5 text-[11px] font-bold text-slate-600 shadow-2xs">→</kbd>
                {' sang câu tiếp'}
              </span>
            ) : (
              <span>
                {question.type === 'mcq' || question.type === 'truefalse' ? '1–4 / A–D chọn đáp án · ' : ''}
                {!reveal ? 'H gợi ý' : ''}
                {!reveal && !immediate ? ' · ' : ''}
                {!immediate ? 'Enter kiểm tra' : ''}
              </span>
            )}
          </p>
        ) : null}
      </div>

      {quitOpen && (
        <ExitPracticeWarningModal
          answered={index + (result ? 1 : 0)}
          total={total}
          stakeXp={stakeXp}
          quitLossXp={quitLossXp}
          mandatory={mandatory}
          quitting={quitting}
          mode={quitMode}
          onStay={() => setQuitOpen(false)}
          onQuit={confirmQuit}
        />
      )}

      {buyXpOpen && (
        <BuyXpModal
          packs={stats?.xpPacks || session.xpPacks || []}
          onClose={() => setBuyXpOpen(false)}
          onPaid={(status) => {
            if (typeof status?.profileXp === 'number') setProfileXp(status.profileXp);
          }}
        />
      )}

      {comboCelebration ? (
        <ComboCelebrationOverlay
          combo={comboCelebration}
          bonusXp={isGiaSuTinHoc24h ? lastComboBonus : 0}
          onDone={() => setComboCelebration(null)}
        />
      ) : null}
    </div>
  );
}

// ── Màn kết quả ──────────────────────────────────────────────────────────────
function RelatedLessonCard({ lesson }) {
  const navigate = useNavigate();
  const _isFree = (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student')) || isFreePortalAccount();
  return (
    <section className="dp-slide-up flex flex-col gap-3 rounded-[24px] p-4 sm:flex-row sm:items-center bg-white border border-slate-200 shadow-xs">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-slate-700 bg-slate-100">
        <PlayCircle size={26} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold text-slate-500">
          {lesson.completed ? 'Ôn lại video liên quan' : 'Học tiếp video liên quan'} · {lesson.subjectName}
        </p>
        <p className="truncate text-sm font-black text-slate-900">{lesson.unitTitle}</p>
        {lesson.itemTitle && <p className="truncate text-xs text-slate-500">{lesson.itemTitle}</p>}
      </div>
      <button
        type="button"
        onClick={() => navigate(lessonResumeUrl(lesson))}
        className="dew-btn-primary shrink-0 px-4 py-2.5 text-sm font-bold cursor-pointer"
      >
        <PlayCircle size={17} aria-hidden="true" /> Xem video liên quan
      </button>
    </section>
  );
}

function FireworkBurst() {
  const sparks = useMemo(() => {
    const colors = ['#F97316', '#FBBF24', '#EF4444', '#C62828', '#38BDF8', '#F472B6'];
    const bursts = [
      { ox: '50%', oy: '34%' },
      { ox: '28%', oy: '42%' },
      { ox: '74%', oy: '40%' },
    ];
    return bursts.flatMap((burst, burstIndex) => Array.from({ length: 14 }, (_, i) => {
      const angle = (i / 14) * Math.PI * 2;
      const distance = 70 + (i % 4) * 18;
      return {
        dx: `${Math.round(Math.cos(angle) * distance)}px`,
        dy: `${Math.round(Math.sin(angle) * distance)}px`,
        color: colors[(i + burstIndex) % colors.length],
        delay: `${burstIndex * 140}ms`,
        ox: burst.ox,
        oy: burst.oy,
      };
    }));
  }, []);
  return sparks.map((spark, index) => (
    <span
      key={index}
      className="dp-firework"
      style={{
        background: spark.color,
        color: spark.color,
        '--dx': spark.dx,
        '--dy': spark.dy,
        '--ox': spark.ox,
        '--oy': spark.oy,
        animationDelay: spark.delay,
      }}
      aria-hidden="true"
    />
  ));
}

function clientStakeMeta(pick) {
  if (pick?.mode !== 'path') return null;
  if (pick.review) return { stakeXp: 0, recovery: false, testOut: false, review: true };
  if (pick.testOut) return { stakeXp: TEST_OUT_XP, recovery: false, testOut: true };
  // Luôn yêu cầu đủ SESSION_STAKE_XP (50 XP), không có recovery 0đ
  return { stakeXp: SESSION_STAKE_XP, recovery: false, testOut: false };
}

function ResultScreen({ summary, liveXpTotal, onReplay, onHome, onNextStep, onOpenBuyXp, starting }) {
  const [rematchOpen, setRematchOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const pathResult = summary.path;
  const message = resultMessage(summary.stars);
  const good = summary.stars >= 2;
  const xpDisplay = practiceFinishXpDisplay(summary);
  const rematchStakeXp = summary.xpDisabled ? 0 : (
    summary.path?.testOut ? TEST_OUT_XP
      : (summary.recovery ? 0 : ((summary.total || 10) * QUESTION_STAKE_XP))
  );
  const currentXpTotal = typeof liveXpTotal === 'number' ? liveXpTotal : summary.stats?.xpTotal;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <section className={`relative overflow-hidden rounded-[28px] p-6 text-center ring-1 ${good ? 'bg-gradient-to-b from-amber-50 via-white to-white ring-amber-100' : 'bg-gradient-to-b from-sky-50 via-white to-white ring-sky-100'}`}>
        {good && <Confetti count={36} spread={220} />}
        <Mascot mood={good ? 'graduate' : 'sad'} size={120} className="mx-auto" />
        <div className="mt-2 flex justify-center gap-2">
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              size={44}
              className={n <= summary.stars ? 'dp-star-in' : ''}
              style={{ animationDelay: `${n * 180}ms` }}
              fill={n <= summary.stars ? '#FBBF24' : '#E2E8F0'}
              color={n <= summary.stars ? '#F59E0B' : '#CBD5E1'}
            />
          ))}
        </div>
        <h2 className="mt-3 text-2xl font-black text-slate-900">{message.title}</h2>
        <p className="mt-1 text-sm text-slate-500">{message.text}</p>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
            <p className="text-2xl font-black text-emerald-600 tabular-nums">{summary.correctCount}/{summary.total}</p>
            <p className="text-[11px] font-semibold text-slate-500">câu đúng</p>
          </div>
          <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
            <p className={`text-2xl font-black tabular-nums ${!xpDisplay.positive ? 'text-red-600' : 'text-amber-600'}`}>
              {xpDisplay.prefix}{xpDisplay.amount}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">{xpDisplay.caption}</p>
          </div>
          <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
            <p className="flex items-center justify-center gap-1 text-2xl font-black text-orange-600 tabular-nums">
              <Flame size={22} className={summary.streakIncreased ? 'dp-pop fill-orange-400' : 'fill-orange-300'} /> {summary.stats.streak}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">{summary.streakIncreased ? 'chuỗi ngày tăng!' : 'ngày liên tiếp'}</p>
          </div>
        </div>
      </section>

      {pathResult && <PathResultCard result={pathResult} />}
      {summary.relatedLesson && <RelatedLessonCard lesson={summary.relatedLesson} />}

      {summary.review.length > 0 && (
        <section className="rounded-[24px] bg-white ring-1 ring-slate-200">
          <button
            type="button"
            onClick={() => setReviewOpen((open) => !open)}
            aria-expanded={reviewOpen}
            className="flex w-full items-center gap-2 px-4 py-3.5 text-left"
          >
            <Sparkles size={16} className="text-amber-500" aria-hidden="true" />
            <span className="min-w-0 flex-1 text-sm font-black text-slate-800">
              Xem lại câu chưa đúng
              <span className="ml-1.5 text-xs font-bold text-slate-400">{summary.review.length}</span>
            </span>
            <ChevronDown size={18} className={`text-slate-400 transition-transform ${reviewOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {reviewOpen && (
            <ul className="space-y-2.5 px-4 pb-4">
              {summary.review.map((item) => {
                const answerText = String(item.correctAnswer?.text || '').trim();
                const followUp = reviewItemFollowUpLine(item);
                return (
                  <li key={item.id} className="rounded-xl bg-slate-50 p-3">
                    <p className="text-sm font-bold text-slate-800">{item.prompt}</p>
                    {answerText ? (
                      <p className="mt-1 text-sm font-semibold leading-snug text-emerald-700">✓ {answerText}</p>
                    ) : followUp ? (
                      <p className="mt-1 text-sm font-medium leading-snug text-slate-600">{followUp}</p>
                    ) : null}
                    {answerText && followUp ? (
                      <p className="mt-1 text-xs leading-snug text-slate-500">{followUp}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_1fr]">
        <button type="button" onClick={onHome} className="cms-btn cms-btn-outline !py-3">
          <ArrowLeft size={17} /> {pathResult ? 'Về lộ trình' : 'Chủ đề khác'}
        </button>
        <ShareTriggerButton
          onClick={() => setShareOpen(true)}
          label="Chia sẻ thành tích"
          className="col-span-2 sm:col-span-1 order-first sm:order-none"
        />
        {pathResult?.passed && pathResult.next ? (
          <button type="button" disabled={starting} onClick={() => onNextStep(pathResult.next)} className="cms-btn cms-btn-primary !py-3">
            {starting ? <Loader2 size={17} className="animate-spin" /> : <Play size={17} />} Tiếp: {pathResult.next.stepLabel}
          </button>
        ) : (
          <button
            type="button"
            disabled={starting}
            onClick={() => {
              if (pathResult && !pathResult.passed) {
                setRematchOpen(true);
              } else {
                onReplay();
              }
            }}
            className="cms-btn cms-btn-primary !py-3"
          >
            {starting ? <Loader2 size={17} className="animate-spin" /> : <RotateCcw size={17} />}
            {pathResult && !pathResult.passed ? 'Làm lại' : 'Chơi lại'}
          </button>
        )}
      </div>
      <ShareAchievementModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        data={buildPracticeShareData(summary)}
      />
      {rematchOpen && (
        <PracticeReadyModal
          stakeXp={rematchStakeXp}
          xpTotal={currentXpTotal}
          isFreeTier={Boolean(summary.stats?.isFreeTier || summary.stats?.suggestedAction === 'upgrade_plan')}
          starting={starting}
          onStay={() => setRematchOpen(false)}
          onOpenMeet={() => {
            setRematchOpen(false);
            onOpenBuyXp?.();
          }}
          onGo={onReplay}
        />
      )}
    </div>
  );
}

/** Luyện tập hằng ngày kiểu trò chơi: chọn chủ đề + độ khó → 10 câu → kết quả. */
export default function DailyPracticePage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { activeCourse, allVisibleClasses, loading: coursesLoading, refreshCourses } = useActiveCourse();
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedTopicId = searchParams.get('topicId') || '';
  const watchStage = searchParams.get('watch') === 'stage';
  const practiceStage = searchParams.get('practice') === 'stage';
  const practiceNext = searchParams.get('practice') === 'next';
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [summary, setSummary] = useState(null);
  const [celebrating, setCelebrating] = useState(false);
  const [celebrationQueue, setCelebrationQueue] = useState([]);
  const [lastPick, setLastPick] = useState(null);
  const [starting, setStarting] = useState(false);
  const isGiaSuTinHoc24hStudent = isFreePortalAccount();
  const [mode, setMode] = useState(() => (isGiaSuTinHoc24hStudent ? 'path' : 'free'));
  const [path, setPath] = useState(null);
  const [pathLoading, setPathLoading] = useState(true);
  const [pathError, setPathError] = useState('');
  const [buyXpOpen, setBuyXpOpen] = useState(false);
  const [meetOfferOpen, setMeetOfferOpen] = useState(false);
  const [upgradeTopicId, setUpgradeTopicId] = useState('');
  const [lockedUpgradeCourse, setLockedUpgradeCourse] = useState(null);
  const [requestedLesson, setRequestedLesson] = useState(null);
  const [welcomeTarget, setWelcomeTarget] = useState(null);
  const [stakeConfirm, setStakeConfirm] = useState(null);
  const [reloadNotice, setReloadNotice] = useState(null);
  const [reloadNoticeOpen, setReloadNoticeOpen] = useState(false);

  const resolvedUpgradeCourse = useMemo(
    () => resolveUpgradeCourse(
      allVisibleClasses,
      activeCourse,
      upgradeTopicId || linkedTopicId || path?.activeTopicId || path?.topics?.[0]?.topic?.id || '',
    ),
    [allVisibleClasses, activeCourse, upgradeTopicId, linkedTopicId, path?.activeTopicId, path?.topics],
  );

  useEffect(() => {
    if (!meetOfferOpen) return;
    if (!lockedUpgradeCourse && resolvedUpgradeCourse) {
      setLockedUpgradeCourse(resolvedUpgradeCourse);
      return;
    }
    if (!coursesLoading && !lockedUpgradeCourse && !resolvedUpgradeCourse) {
      // Không có khóa nào để đề xuất: đưa sang danh mục thay vì để nút bấm im lặng.
      setMeetOfferOpen(false);
      toast.info('Chưa có khóa học nào mở bán cho bài này. Bạn xem danh mục khóa học hoặc liên hệ hỗ trợ nhé.');
      navigate('/student/courses');
    }
  }, [meetOfferOpen, coursesLoading, lockedUpgradeCourse, resolvedUpgradeCourse, toast, navigate]);

  useEffect(() => {
    const notice = readReloadAbandonNotice();
    if (!notice) return;
    setReloadNotice(notice);
    setReloadNoticeOpen(true);
  }, []);
  const practiceLockRef = useRef(false);

  const resolveTopicForUnit = useCallback((pathObj, targetUnitId) => {
    const uid = String(targetUnitId || '');
    if (!uid) return null;
    return (pathObj?.topics || []).find((t) => (t?.units || []).some((u) => String(u.id) === uid)) || null;
  }, []);

  const isTestOutUnlocked = useCallback((pathObj, targetUnitId) => {
    const topic = resolveTopicForUnit(pathObj, targetUnitId);
    if (topic && typeof topic.canTestOut === 'boolean') return topic.canTestOut;
    return pathObj?.canTestOut === true;
  }, [resolveTopicForUnit]);

  useEffect(() => {
    if (Number(overview?.stats?.dailyAllowanceXp) === 300) {
      window.dispatchEvent(new CustomEvent('free-portal-unlocked'));
    }
  }, [overview]);

  const loadOverview = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    dailyPracticeApi.student.overview()
      .then((data) => { setOverview(data); setError(''); })
      .catch((err) => { if (!silent) setError(err.message || 'Không tải được luyện tập hằng ngày'); })
      .finally(() => { if (!silent) setLoading(false); });
  }, []);

  const applyStats = useCallback((statsPatch) => {
    if (!statsPatch) return;
    setOverview((prev) => {
      if (!prev) return prev;
      const stats = { ...prev.stats, ...statsPatch };
      if (typeof stats.xpTotal === 'number') {
        stats.xpEmpty = stats.xpTotal < SESSION_STAKE_XP;
        if (stats.xpTotal >= SESSION_STAKE_XP) stats.xpRefillsTomorrow = false;
      }
      return { ...prev, stats };
    });
  }, []);

  const loadPath = useCallback((silent = false) => {
    if (!isFreePortalAccount()) {
      setPath(null);
      setPathError('');
      setPathLoading(false);
      return;
    }
    if (!silent) setPathLoading(true);
    dailyPracticeApi.student.path()
      .then((data) => {
        const normalized = data && typeof data === 'object'
          ? {
            ...data,
            topics: Array.isArray(data.topics) ? data.topics : [],
          }
          : { topics: [], activeTopicId: '', canTestOut: false };
        setPath(normalized);
        setPathError('');
      })
      .catch((err) => { if (!silent) setPathError(err.message || 'Không tải được lộ trình luyện tập'); })
      .finally(() => { if (!silent) setPathLoading(false); });
  }, []);

  const refreshPathAndOverview = useCallback(() => {
    loadPath();
    loadOverview(true);
  }, [loadPath, loadOverview]);

  useEffect(() => { loadOverview(); loadPath(); }, [loadOverview, loadPath]);

  useEffect(() => {
    const onStatsChanged = (event) => {
      if (event?.detail) applyStats(event.detail);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        loadOverview(true);
        loadPath(true);
      }
    };
    const onFocus = () => {
      loadOverview(true);
      loadPath(true);
    };
    const onSubOrUnlock = () => {
      loadOverview(true);
      loadPath(true);
    };
    window.addEventListener(DAILY_PRACTICE_STATS_EVENT, onStatsChanged);
    window.addEventListener('free-portal-unlocked', onSubOrUnlock);
    window.addEventListener('free-portal-locked', onSubOrUnlock);
    window.addEventListener('cms:subscription-updated', onSubOrUnlock);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener(DAILY_PRACTICE_STATS_EVENT, onStatsChanged);
      window.removeEventListener('free-portal-unlocked', onSubOrUnlock);
      window.removeEventListener('free-portal-locked', onSubOrUnlock);
      window.removeEventListener('cms:subscription-updated', onSubOrUnlock);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [applyStats, loadOverview, loadPath]);

  const changeMode = () => {
    const lockedMode = isFreePortalAccount() ? 'path' : 'free';
    setMode(lockedMode);
    try { localStorage.setItem(MODE_STORAGE_KEY, lockedMode); } catch { /* ignore */ }
  };

  const begin = async (pick) => {
    setStarting(true);
    setError('');
    setPathError('');
    try {
      const data = pick.mode === 'path'
        ? await dailyPracticeApi.student.startPath(pick.unitId, pick.step, pick.testOut, pick.nodeKey || '')
        : pick.mode === 'spaced'
          ? await dailyPracticeApi.student.startSpacedReview()
          : await dailyPracticeApi.student.start(pick.topicId, pick.difficulty);
      setLastPick(pick);
      setSummary(null);
      setCelebrationQueue([]);
      setCelebrating(false);
      setSession({
        ...data,
        questions: data.preserveOrder ? (data.questions || []) : shuffleList(data.questions),
      });
      if (typeof data.profileXp === 'number') applyStats({ xpTotal: data.profileXp });
      loadOverview(true);
    } catch (err) {
      const message = err.message || 'Không bắt đầu được lượt chơi';
      if (pick.mode === 'path') {
        setPathError(message);
        setSummary(null);
        loadPath();
      } else {
        setError(message);
      }
    } finally {
      setStarting(false);
    }
  };
  function isPathPickCompleted(path, pick) {
    if (!pick || pick.mode !== 'path' || pick.testOut) return false;
    for (const t of path?.topics || []) {
      const unit = (t?.units || []).find((u) => String(u.id) === String(pick.unitId));
      if (!unit) continue;
      const node = pick.nodeKey
        ? (unit.pathNodes || []).find((n) => String(n.key) === String(pick.nodeKey))
        : null;
      if (node) {
        if (pick.step) {
          const lvl = (node.levels || []).find((l) => String(l.key) === String(pick.step));
          if (lvl) return lvl.state === 'completed';
        }
        if (node.state === 'completed') return true;
      }
      const step = pick.step
        ? (unit.steps || []).find((s) => String(s.key) === String(pick.step))
        : null;
      if (step?.state === 'completed') return true;
    }
    return false;
  }

  const queueBegin = (pick, options = {}) => {
    const resolvedPick = pick?.mode === 'path' && !pick.testOut
      ? { ...pick, review: Boolean(pick.review || isPathPickCompleted(path, pick)) }
      : pick;
    const meta = clientStakeMeta(resolvedPick, overview?.stats);
    if (!meta) {
      begin(resolvedPick);
      return;
    }
    const effectiveStakeXp = typeof options.stakeXpOverride === 'number'
      ? options.stakeXpOverride
      : meta.stakeXp;
    const xpTotal = overview?.stats?.xpTotal;
    setStakeConfirm({
      pick: resolvedPick,
      ...meta,
      stakeXp: effectiveStakeXp,
      variant: options.variant || 'start',
      xpTotal,
    });
  };
  const start = (topicId, difficulty) => begin({ mode: 'free', topicId, difficulty });
  const startSpacedReview = () => begin({ mode: 'spaced' });
  const startStep = (unitId, nodeKey, step, testOut = false, opts = {}) => queueBegin({
    mode: 'path', unitId, nodeKey, step, testOut, review: opts.review === true,
  });

  const clearPracticeParam = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (!next.has('practice')) return prev;
      next.delete('practice');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  useEffect(() => {
    if (!isFreePortalAccount()) return;
    if ((watchStage || practiceStage || practiceNext) && mode !== 'path') setMode('path');
  }, [watchStage, practiceStage, practiceNext, mode]);

  useEffect(() => {
    if (!isFreePortalAccount()) return undefined;
    if (!practiceStage || session || summary || pathLoading || !path) return undefined;
    if (practiceLockRef.current) return undefined;
    const preferredTopic = pickActivePathTopic(path, linkedTopicId);
    const topic = (preferredTopic && continuePracticeTarget(preferredTopic))
      ? preferredTopic
      : (path.topics || []).find((item) => continuePracticeTarget(item));
    const target = topic ? continuePracticeTarget(topic) : null;
    practiceLockRef.current = true;
    if (!target) {
      clearPracticeParam();
      practiceLockRef.current = false;
      return undefined;
    }
    clearPracticeParam();
    if (takeWelcomeBackTurn()) {
      setWelcomeTarget(target);
      return undefined;
    }
    if (target.kind === 'lesson' && target.level) {
      setRequestedLesson(target);
      practiceLockRef.current = false;
      return undefined;
    }
    Promise.resolve(queueBegin({ mode: 'path', unitId: target.unit.id, nodeKey: target.nodeKey, step: target.step, testOut: false })).finally(() => {
      practiceLockRef.current = false;
    });
    return undefined;
  }, [practiceStage, session, summary, pathLoading, path, linkedTopicId, clearPracticeParam]);

  /** Nút "Học tiếp": bắt đầu lượt không trừ XP nên vào thẳng câu hỏi, không qua hộp chuẩn bị. */
  const startNextDirect = (topic) => {
    const target = topic ? continuePracticeTarget(topic) : null;
    if (!target) return;
    if (target.kind === 'lesson' && target.level) {
      setRequestedLesson(target);
      return;
    }
    const pick = { mode: 'path', unitId: target.unit.id, nodeKey: target.nodeKey, step: target.step, testOut: false };
    begin({ ...pick, review: isPathPickCompleted(path, pick) });
  };

  useEffect(() => {
    if (!practiceNext || !isFreePortalAccount()) return;
    if (session) {
      // Đang làm dở một lượt: giữ nguyên câu hiện tại.
      clearPracticeParam();
      return;
    }
    if (pathLoading || !path || practiceLockRef.current) return;
    clearPracticeParam();
    setCelebrating(false);
    setSummary(null);
    const wanted = pickActivePathTopic(path, linkedTopicId);
    const topic = (wanted && continuePracticeTarget(wanted))
      ? wanted
      : (path.topics || []).find((item) => continuePracticeTarget(item));
    startNextDirect(topic);
  }, [practiceNext, session, pathLoading, path, linkedTopicId, clearPracticeParam]);

  const enterWelcome = () => {
    const target = welcomeTarget;
    if (!target) return;
    setWelcomeTarget(null);
    if (target.kind === 'lesson' && target.level) {
      setRequestedLesson(target);
      practiceLockRef.current = false;
      return;
    }
    practiceLockRef.current = true;
    Promise.resolve(queueBegin({ mode: 'path', unitId: target.unit.id, nodeKey: target.nodeKey, step: target.step, testOut: false })).finally(() => {
      practiceLockRef.current = false;
    });
  };
  const goHome = () => {
    setCelebrationQueue([]);
    setCelebrating(false);
    setSummary(null);
    setPathError('');
    loadOverview();
    loadPath();
  };

  const finished = (data) => {
    setSession(null);
    setSummary(data);
    setCelebrating(true);
    applyStats(data.stats);
    loadOverview(true);
    loadPath(true);
    window.dispatchEvent(new CustomEvent(LEARNING_GOAL_CHANGED_EVENT));
    if (isGiaSuTinHoc24hAccount()) {
      const queue = buildDewCelebrationQueue(data, { path, todayKey: vnTodayKey() });
      setCelebrationQueue(queue);
      if (queue.length === 1 && queue[0].type === 'completion' && (data?.path?.passed || (data?.correctCount || 0) > 0)) {
        toast.success('Đã lưu tiến độ', 2500);
      }
    } else {
      setCelebrationQueue([]);
    }
  };

  const resumeMilestoneAfterPractice = (preferNext, activeSession = null) => {
    const pathPick = lastPick?.mode === 'path' ? lastPick : null;
    const unitId = summary?.path?.unitId || activeSession?.path?.unitId || pathPick?.unitId || '';
    const nodeKey = summary?.path?.pathNodeKey || activeSession?.path?.pathNodeKey || pathPick?.nodeKey || 'study';
    const step = summary?.path?.step || activeSession?.path?.step || pathPick?.step || 'learn';
    const isTestOut = Boolean(summary?.path?.testOut ?? activeSession?.path?.testOut ?? pathPick?.testOut);
    const topicsList = path?.topics || [];

    if (!isTestOut && unitId) {
      const matchedTopic = topicsList.find((t) => (t.units || []).some((u) => u.id === unitId));
      const matchedUnit = matchedTopic?.units?.find((u) => u.id === unitId);
      const matchedNode = matchedUnit?.pathNodes?.find((n) => n.key === nodeKey);
      const currDiff = step === 'challenge' ? 'hard' : step === 'practice' ? 'medium' : 'easy';
      const resumeTopicId = matchedTopic?.topic?.id;

      if (matchedNode && (matchedNode.kind === 'study' || matchedNode.icon === 'book')) {
        setCelebrating(false);
        setSummary(null);
        setPathError('');
        loadOverview(true);
        loadPath(true);

        if (preferNext && (summary?.path?.passed || summary?.xpDisabled)) {
          const doneSet = new Set(matchedUnit?.completedSections || []);
          doneSet.add(`${matchedNode.key}:${currDiff}:practice`);
          const levelCfg = matchedNode.levelConfigs?.[currDiff];
          const hiddenCurr = new Set(levelCfg?.hiddenSections || []);
          const secOrder = (Array.isArray(levelCfg?.sectionOrder) && levelCfg.sectionOrder.length
            ? levelCfg.sectionOrder
            : ['content', 'file', 'video', 'practice'])
            .filter((k) => !hiddenCurr.has(k) && levelCfg?.sectionLocks?.[k] !== 'locked');
          const pIdx = secOrder.indexOf('practice');
          const nextInCurrDiff = pIdx >= 0
            ? secOrder.slice(pIdx + 1).find((k) => !doneSet.has(`${matchedNode.key}:${currDiff}:${k}`))
            : null;

          if (nextInCurrDiff) {
            setRequestedLesson({
              unit: matchedUnit,
              nodeKey,
              topicId: resumeTopicId,
              openMilestone: true,
              initialDifficulty: currDiff,
              initialSection: nextInCurrDiff,
            });
            return;
          }

          const isNodeDiffDone = (diff) => {
            const c = matchedNode.levelConfigs?.[diff];
            if (!c) return diff !== 'easy';
            const hidden = new Set(c.hiddenSections || []);
            const secs = (Array.isArray(c.sectionOrder) && c.sectionOrder.length
              ? c.sectionOrder
              : ['content', 'file', 'video', 'practice'])
              .filter((k) => !hidden.has(k) && c.sectionLocks?.[k] !== 'locked');
            return !secs.length || secs.every((k) => doneSet.has(`${matchedNode.key}:${diff}:${k}`));
          };

          const allNodeDone = isNodeDiffDone('easy') && isNodeDiffDone('medium') && isNodeDiffDone('hard');
          const nextStep = summary?.path?.next;
          if (allNodeDone && nextStep && (nextStep.unitId !== unitId || nextStep.nodeKey !== nodeKey)) {
            const nextTopic = topicsList.find((t) => (t.units || []).some((u) => u.id === nextStep.unitId));
            const nextUnit = nextTopic?.units?.find((u) => u.id === nextStep.unitId);
            const nextNode = nextUnit?.pathNodes?.find((n) => n.key === nextStep.nodeKey);
            if (nextUnit && nextNode && (nextNode.kind === 'study' || nextNode.icon === 'book')) {
              setRequestedLesson({
                unit: nextUnit,
                nodeKey: nextStep.nodeKey,
                topicId: nextTopic?.topic?.id || resumeTopicId,
                openMilestone: true,
              });
              return;
            }
            startStep(nextStep.unitId, nextStep.nodeKey || 'study', nextStep.step);
            return;
          }

          setRequestedLesson({
            unit: matchedUnit,
            nodeKey,
            topicId: resumeTopicId,
            openMilestone: true,
          });
          return;
        }

        setRequestedLesson({
          unit: matchedUnit,
          nodeKey,
          topicId: resumeTopicId,
          openMilestone: true,
          initialDifficulty: currDiff,
        });
        return;
      }
    }

    if (preferNext && summary?.path?.passed && summary.path.next) {
      setCelebrating(false);
      setSummary(null);
      startStep(summary.path.next.unitId, summary.path.next.nodeKey || 'study', summary.path.next.step);
      return;
    }

    setCelebrating(false);
    goHome();
  };

  const closeFinishPopup = () => {
    setCelebrationQueue([]);
    resumeMilestoneAfterPractice(false);
  };

  useEffect(() => {
    if (session || celebrating) return;
    const doneFirstNode = (path?.topics || []).some((t) => {
      const firstUnit = t?.units?.[0];
      const firstNode = firstUnit?.pathNodes?.[0];
      if (firstNode) return firstNode.state === 'completed';
      return firstUnit?.state === 'completed';
    });
    if (doneFirstNode) {
      window.dispatchEvent(new CustomEvent('cms:part-completed'));
    }
  }, [path, session, celebrating]);

  const handleAdvanceCelebrationQueue = () => {
    if (celebrationQueue.length > 1) {
      setCelebrationQueue((prev) => prev.slice(1));
      return;
    }
    setCelebrationQueue([]);
    resumeMilestoneAfterPractice(false);
  };

  const handleEnterNextStage = () => {
    const unlockedId = summary?.path?.unlockedUnit?.id;
    setCelebrationQueue([]);
    if (unlockedId && Array.isArray(path?.topics)) {
      const targetTopic = (Array.isArray(path?.topics) ? path.topics : [])
        .find((t) => (Array.isArray(t?.units) ? t.units : []).some((u) => u.id === unlockedId));
      const targetUnit = targetTopic?.units?.find((u) => u.id === unlockedId);
      const firstNode = targetUnit?.pathNodes?.find((n) => n?.state !== 'completed') || targetUnit?.pathNodes?.[0];
      if (targetUnit && firstNode && (firstNode.kind === 'study' || firstNode.icon === 'book')) {
        setCelebrating(false);
        setSummary(null);
        setPathError('');
        loadOverview(true);
        loadPath(true);
        setRequestedLesson({
          unit: targetUnit,
          nodeKey: firstNode.key,
          topicId: targetTopic?.topic?.id,
          openMilestone: true,
        });
        return;
      }
    }
    resumeMilestoneAfterPractice(true);
  };

  const handleFinishContinue = () => {
    setCelebrationQueue([]);
    resumeMilestoneAfterPractice(false);
  };

  const handleFinishReplay = () => {
    setCelebrationQueue([]);
    const pathResult = summary?.path;
    const fallbackPick = pathResult
      ? {
        mode: 'path',
        unitId: pathResult.unitId,
        nodeKey: pathResult.pathNodeKey || 'study',
        step: pathResult.step || 'learn',
        testOut: Boolean(pathResult.testOut),
      }
      : null;
    const basePick = lastPick || fallbackPick;
    if (!basePick) return;

    const isReviewReplay = Boolean(pathResult?.passed || summary?.xpDisabled);
    const replayPick = isReviewReplay ? { ...basePick, review: true } : basePick;

    if (replayPick.mode === 'path' && !isReviewReplay && !isPathPickCompleted(path, replayPick)) {
      const neededXp = replayPick.testOut
        ? TEST_OUT_XP
        : (summary?.recovery ? 0 : ((summary?.total || 10) * QUESTION_STAKE_XP));
      setCelebrating(false);
      setSummary(null);
      queueBegin(replayPick, { variant: 'rematch', stakeXpOverride: neededXp });
      return;
    }

    setCelebrating(false);
    setSummary(null);
    queueBegin(replayPick, { variant: 'rematch' });
  };

  const handleFinishRelatedVideo = () => {
    if (summary?.relatedLesson) {
      navigate(lessonResumeUrl(summary.relatedLesson));
    }
  };

  return (
    <div className={`dp-dew-page cms-sd-page min-h-full !pb-0 ${isFreePortalAccount() ? 'bg-transparent' : 'bg-slate-50/80'}`}>
      {session ? (
        <PlayScreen
          session={session}
          stats={overview?.stats}
          onQuit={(info) => {
            const prevSession = session;
            setSession(null);
            if (info?.stats) applyStats(info.stats);
            else if (typeof info?.profileXp === 'number') applyStats({ xpTotal: info.profileXp });
            resumeMilestoneAfterPractice(false, prevSession);
          }}
          onFinished={finished}
        />
      ) : (
        <HomeScreen
          key={linkedTopicId}
          overview={overview}
          loading={loading}
          error={error}
          onStart={start}
          onStartSpacedReview={startSpacedReview}
          starting={starting}
          initialTopicId={linkedTopicId}
          mode={mode}
          onModeChange={changeMode}
          path={path}
          pathLoading={pathLoading}
          pathError={pathError}
          onStartStep={startStep}
          onContinueNext={startNextDirect}
          onPathChanged={refreshPathAndOverview}
          onBuyXpPaid={() => { loadOverview(); loadPath(); }}
          onOpenUpgrade={(targetTopicId) => {
            const cleanTopicId = String(targetTopicId || '').trim();
            const candidate = resolveUpgradeCourse(
              allVisibleClasses,
              activeCourse,
              cleanTopicId || linkedTopicId || path?.activeTopicId || path?.topics?.[0]?.topic?.id || '',
            );
            setUpgradeTopicId(cleanTopicId);
            setLockedUpgradeCourse(candidate || null);
            setMeetOfferOpen(true);
            if (!allVisibleClasses.length) refreshCourses?.();
          }}
          continueVideo={watchStage && mode === 'path'}
          requestedLesson={requestedLesson}
          onRequestedLessonOpened={() => setRequestedLesson(null)}
          onContinueVideoOpened={() => {
            const next = new URLSearchParams(searchParams);
            next.delete('watch');
            setSearchParams(next, { replace: true });
          }}
        />
      )}
      {summary && celebrating ? (
        <PracticeFinishOverlay
          summary={summary}
          activeCelebration={isGiaSuTinHoc24hAccount() ? (celebrationQueue[0] || null) : null}
          onAdvanceQueue={handleAdvanceCelebrationQueue}
          onEnterNextStage={handleEnterNextStage}
          onDismiss={closeFinishPopup}
          onContinue={handleFinishContinue}
          onReplay={lastPick || (summary.path && !summary.path.passed) ? handleFinishReplay : undefined}
          onRelatedVideo={handleFinishRelatedVideo}
        />
      ) : null}
      {welcomeTarget && !session && !celebrating && (
        <WelcomeBackModal
          unitIndex={welcomeTarget.unit?.index}
          unitTitle={welcomeTarget.unit?.title}
          lessonLabel={welcomeTarget.level?.title || welcomeTarget.level?.label || ''}
          onEnter={enterWelcome}
        />
      )}
      {stakeConfirm && !session && !celebrating && (
        <PracticeReadyModal
          variant={stakeConfirm.variant || 'start'}
          stakeXp={stakeConfirm.stakeXp}
          xpTotal={overview?.stats?.xpTotal ?? stakeConfirm.xpTotal}
          recovery={stakeConfirm.recovery}
          review={Boolean(stakeConfirm.pick?.review)}
          isFreeTier={Boolean(overview?.stats?.isFreeTier || overview?.stats?.suggestedAction === 'upgrade_plan')}
          testOut={stakeConfirm.testOut}
          testOutLocked={stakeConfirm.testOut && !isTestOutUnlocked(path, stakeConfirm.pick?.unitId)}
          starting={starting}
          onStay={() => setStakeConfirm(null)}
          onOpenMeet={() => {
            const lockedTestOut = stakeConfirm.testOut && !isTestOutUnlocked(path, stakeConfirm.pick?.unitId);
            const unitTopicId = lockedTestOut
              ? (resolveTopicForUnit(path, stakeConfirm.pick?.unitId)?.topic?.id || '')
              : '';
            if (lockedTestOut) {
              const candidate = resolveUpgradeCourse(
                allVisibleClasses,
                activeCourse,
                unitTopicId || linkedTopicId || path?.activeTopicId || path?.topics?.[0]?.topic?.id || '',
              );
              setUpgradeTopicId(unitTopicId);
              setLockedUpgradeCourse(candidate || null);
            }
            setStakeConfirm(null);
            if (lockedTestOut) {
              setMeetOfferOpen(true);
              if (!allVisibleClasses.length) refreshCourses?.();
            } else {
              dispatchOpenAiPackagesModal();
            }
          }}
          onGo={() => {
            const pick = stakeConfirm.pick;
            setStakeConfirm(null);
            begin(pick);
          }}
        />
      )}
      {buyXpOpen && (
        <BuyXpModal
          packs={overview?.stats?.xpPacks || []}
          onClose={() => setBuyXpOpen(false)}
          onPaid={() => {
            loadOverview();
            loadPath();
          }}
        />
      )}
      <CourseEnrollmentModal
        open={meetOfferOpen && !session && Boolean(lockedUpgradeCourse)}
        course={lockedUpgradeCourse}
        onClose={() => {
          setMeetOfferOpen(false);
          setUpgradeTopicId('');
          setLockedUpgradeCourse(null);
        }}
        onActivated={async () => {
          await refreshCourses?.();
          loadOverview();
          loadPath();
        }}
      />
      {reloadNoticeOpen && reloadNotice ? (
        <ReloadAbandonNoticeModal
          lostXp={reloadNotice.lostXp}
          onClose={() => {
            setReloadNoticeOpen(false);
            setReloadNotice(null);
          }}
        />
      ) : null}
    </div>
  );
}
