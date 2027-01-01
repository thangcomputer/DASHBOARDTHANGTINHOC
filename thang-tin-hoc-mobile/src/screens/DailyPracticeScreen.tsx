import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fixedColor } from '../theme/darkAdapt';
import { useAppTheme } from '../theme/ThemeContext';
import { CtaArrowBadge } from '../components/ui/CtaArrowBadge';
import {
  ActivityIndicator, Alert, Animated, AppState, BackHandler, DeviceEventEmitter, Easing, Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type ImageStyle, type TextStyle,
  type HostInstance,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft, ArrowRight, Award, BookOpen, Bot, Calendar, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Circle, Code2, Cpu, Crown, Dumbbell, FileText, Flame, Gamepad2, Gift, Globe,
  Headphones, HelpCircle, Image as ImageIcon, Info, Keyboard, Layers, Lightbulb, Lock, LogOut, Mail, Maximize2, Minimize2, Monitor, Play, PlayCircle, Plus, Presentation, RefreshCw, RotateCcw, Route, Sheet, ShieldCheck,
  Shuffle, Sparkles, Star, Store, Target, Trophy, Video as VideoIcon, X, XCircle, Zap,
  type LucideIcon,
} from 'lucide-react-native';
import Svg, { Circle as SvgCircle, Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../navigation/types';
import { AppScreen, ChromeScrollView } from '../components/ui';
import { Mascot, type MascotMood } from '../components/dailyPractice/Mascot';
import { GiaSuTinHoc24hMascotAvatar } from '../components/dailyPractice/GiaSuTinHoc24hMascotAvatar';
import { hydrateGiaSuTinHoc24hMascotCache } from '../utils/dewMascotStore';
import { DropletMark, PathITBackdrop } from '../components/dailyPractice/PathDecor';
import { pathNodeMapLabel, pathNodeStartBubbleLabel } from '../../../shared/dailyPractice/pathNodeNudge.mjs';
import { resolvePathNodeDisplay } from '../../../shared/dailyPractice/pathNodeDisplay.mjs';
import { resolveNodeExerciseProgress } from '../../../shared/dailyPractice/nodeExerciseProgress.mjs';
import {
  PATH_HUB_PROGRESS_RING,
  pathHubLevelStates,
  pathHubNodeProgress,
  pathHubProgressColor,
} from '../../../shared/dailyPractice/pathHubProgressRing.mjs';
import { PATH_HUB_DUO } from '../../../shared/dailyPractice/pathHubDuoVisual.mjs';
import { pathNodeColor } from '../../../shared/dailyPractice/pathNodeColors.mjs';
import { formatFriendlySubjectName } from '../../../shared/lms/formatFriendlySubjectName.mjs';
import { DragProvider } from '../components/dailyPractice/DragKit';
import { PracticeFinishOverlay } from '../components/dailyPractice/PracticeFinishOverlay';
import { MobileComboCelebrationOverlay } from '../components/dailyPractice/MobileComboCelebrationOverlay';
import { PathVideoModal } from '../components/dailyPractice/PathVideoModal';
import { VideoCheckpointQuizCard } from '../components/dailyPractice/VideoCheckpointQuizCard';
import { UnitStageChest } from '../components/dailyPractice/UnitStageChest';
import { MobileAnswerFeedback } from '../components/dailyPractice/MobileAnswerFeedback';
import * as VideoPlayerMod from './VideoPlayerFrame';
import type { VideoPlayerApi, VideoPlayerProgress } from './VideoPlayerFrame';
import { DailyPracticeHero } from '../components/dailyPractice/DailyPracticeHero';
import { WelcomeBackModal, takeWelcomeBackTurn } from '../components/dailyPractice/WelcomeBackModal';
import { DigitalCertificateModal } from '../components/DigitalCertificateModal';
import { ShareAchievementModal, ShareTriggerButton, type ShareAchievementData } from '../components/ShareAchievementModal';
import { withCompletionBonus } from '../../../shared/dailyPractice/finishXpBonus.mjs';
import { buildPracticeShareData } from '../../../shared/dailyPractice/shareAchievement.mjs';
import { CenterFreePracticePanel } from './CourseVideosScreen';
import { useSafeIsFocused } from '../hooks/useSafeIsFocused';
import { subscriptionApi } from '../services/subscriptionApi';
import { reviewItemFollowUpLine } from '../../../shared/dailyPractice/reviewDisplay.mjs';
import {
  findTriggeredVideoCheck,
  resolveVideoCheckResumeTarget,
} from '../../../shared/dailyPractice/videoCheckpointPlayback.mjs';
import { resolveMobileProtectedUrl, resolveMobilePublicUrl, getMobileImageSource } from '../services/apiClient';
import { embeddedVideoUrl, isDirectVideoUrl, playableVideoUrl } from '../utils/videoSource';
import { useAuth } from '../app/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { isFreePortalMenu } from '../utils/freePortalHelper';
import {
  cancelMascotSpeech,
  pickContextualMascotLine,
  resetRecentMascotLines,
} from '../utils/dewMascotVoice';
import { triggerDewHaptic, type DewHapticType } from '../utils/dewHaptics';
import { SOCKET_EVENTS } from '../services/socketService';
import { FillQuestion, MatchQuestion, McqQuestion, OrderQuestion, SortQuestion, TrueFalseQuestion } from '../components/dailyPractice/Questions';
import { RibbonSimulatorQuestion } from '../components/dailyPractice/RibbonSimulatorQuestion';
import { useGameSounds, type GameSound } from '../components/dailyPractice/useGameSounds';
import { getMobileSoundEnabled, setMobileSoundEnabled, subscribeToMobileSoundPreference } from '../services/soundPreferences';
import { useMobileFocusMode } from '../utils/focusMode';
import { setMobilePracticeSessionActive } from '../utils/practiceSessionMode';
import { readReloadAbandonNotice, writeReloadAbandonNotice } from '../utils/dailyPracticeReloadNotice';
import { DuoButton } from '../components/duo/DuoButton';
import { formatStudyMinutes, getLearningGoal, invalidateLearningGoalCache, periodLabel, LEARNING_GOAL_CHANGED_EVENT, OPEN_LEARNING_GOAL_EVENT, STUDY_MINUTE_EVENT, type LearningGoalData, type LearningGoalProgress } from '../services/learningGoalApi';
import { DuoDailyQuestsCard } from '../components/duo/DuoDailyQuestsCard';
import { DewMicroGoalCard } from '../components/dailyPractice/DewMicroGoalCard';
import { syncSmartStreakReminders } from '../services/mobilePushNotifications';
import {
  DAILY_PRACTICE_STATS_EVENT, DP_DIFFICULTIES, DP_PLAN_XP_CAP, DP_PLANS, DP_TOPIC_COLORS, DP_TYPES,
  QUESTION_STAKE_XP, SESSION_STAKE_XP, TEST_OUT_XP,
  dailyPracticeApi, dpIsPro, dpXpCapReached, inPlayWalletXp, openXpShopModal, playQuestionHeaderChips, practiceFinishXpDisplay, randomComfort, randomPraise, resultMessage, unitColor,
  type DpNodeState, type DpAnswer, type DpAnswerResult, type DpDifficulty, type DpLevelSectionConfig, type DpNextStep, type DpPathNode, type DpPathResult, type DpPathStep, type DpPathUnit, type DpPathVideo, type DpPlanType, type DpSectionKey, type DpSpacedRepetitionSummary, type DpStepKey,
  type DpRelatedLesson, type DpReveal, type DpSession, type DpStats, type DpSummary, type DpTopic, type DpTopicPath, type DpXpCheckout, type DpXpPack, type DpXpPurchaseStatus,
} from '../services/dailyPracticeApi';
import { brandScale, colors, radius, spacing, theme, createThemedStyles } from '../theme/tokens';
import {
  persistLastPathTopicId,
  pickActivePathTopic,
  resolveSavedPathTopicId,
  syncLastPathTopicFromServer,
} from '../utils/lastPathTopic';
import { pathTopicPrimaryCtaLabel, unitStageCtaLabel } from '../../../shared/dailyPractice/lastPathTopic.mjs';
import {
  resolveStageBannerPalette,
  resolveUnitBannerMascot,
} from '../../../shared/dailyPractice/stageBannerTheme.mjs';
import { getCompletedRegisteredSubjects } from '../../../shared/dailyPractice/completedSubjects.mjs';
import {
  findUnitAndTopic,
  formatTopicBannerTitle,
  formatUnitBannerTitle,
  getTopicLockReason,
  isEntireCourseCompleted,
  isTopicCompletedItem,
  isTopicLockedItem,
  resolveDisplayUnitForTopic,
  resolveLessonCardPalette,
  resolveTopicThemesForList,
} from '../../../shared/dailyPractice/pathTopicsAccordion.mjs';
import { PLAY_QUESTION_CHROME } from '../../../shared/dailyPractice/playQuestionChrome.mjs';
import { VietnamJourneyStage } from '../components/dailyPractice/VietnamJourneyStage';
import { LevelUnlockBanner } from '../components/dailyPractice/LevelUnlockBanner';
import { useNewlyUnlockedUnit } from '../components/dailyPractice/useNewlyUnlockedUnit';
import MilestoneHubModal from '../components/dailyPractice/MilestoneHubModal';
import VideoLessonWorkspace from '../components/dailyPractice/VideoLessonWorkspace';
import { StandardBottomSheet } from '../components/StandardBottomSheet';
import { PlacementEntryCard, SpacedReviewRow } from '../components/dailyPractice/DailyPracticeSideCards';
import { PlacementTestModal, readPlacementResult, type PlacementResult } from '../components/dailyPractice/PlacementTestModal';
import { DewButton } from '../components/giasutinhoc24h/DewButton';
import { launchDropletRocket } from '../components/DropletRocketHost';
import { DewCard } from '../components/giasutinhoc24h/DewCard';
import { DewCourseEnrollmentModal } from '../components/giasutinhoc24h/DewCourseEnrollmentModal';
import { DewGradientFill } from '../components/giasutinhoc24h/DewGradientFill';
import { DewScreenBackdrop } from '../components/giasutinhoc24h/DewScreenBackdrop';
import { DewWaterOrb } from '../components/giasutinhoc24h/DewWaterOrb';
import { DewdropHorizontalJourney } from '../components/dailyPractice/DewdropHorizontalJourney';
import { ComboBadge } from '../components/dailyPractice/ComboBadge';
import { StageNodePopover, type DewPathStage, type DewPathStageTier } from '../components/dailyPractice/StageNodePopover';
import { COMBO_CELEBRATION_TIERS } from '../../../shared/dailyPractice/comboCelebration.mjs';
import { evaluateComboStep, getRemainingQuestionsMessage } from '../utils/dewCelebrationQueue';
import { useAiQuota } from '../hooks/useAiQuota';
import { isNativeCompanionMode } from '../services/nativeIapService';
import { openAiPackagesModal } from '../services/aiSupportApi';
import { cleanCourseShortTitle, giaSuTinHoc24hClassApi, type GiaSuTinHoc24hClassItem } from '../services/giaSuTinHoc24hClassApi';
import {
  GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT,
  extractCourseTopicIds,
  mergeEnrolledAndTrialCourses,
  readActiveCourseId,
  readTrialCourseIds,
  removeTrialCourseId,
  resolveCourseScopedTopics,
  writeActiveCourseId,
} from '../utils/trialCoursesStorage';
import { dewBadges, dewColors, dewGradients, dewShadows } from '../theme/giaSuTinHoc24hTokens';
import { summarizeDailyQuests } from '../../../shared/dailyPractice/dailyQuestSummary.mjs';

const VideoPlayerFrame = (VideoPlayerMod as unknown as { VideoPlayerFrame: React.ComponentType<Record<string, unknown>> }).VideoPlayerFrame;

const TOPIC_ICONS: Record<string, LucideIcon> = {
  book: BookOpen, monitor: Monitor, 'file-text': FileText, sheet: Sheet, presentation: Presentation, globe: Globe,
  keyboard: Keyboard, shield: ShieldCheck, cpu: Cpu, mail: Mail, image: ImageIcon, code: Code2,
};
const CONFETTI_COLORS = ['#22C55E', '#F59E0B', '#22C55E', '#0EA5E9', '#A855F7', '#F97316'];
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const gradient = (from: string, to: string) => ({ backgroundColor: to, backgroundImage: `linear-gradient(180deg, ${from} 0%, ${to} 100%)` } as never);

function Confetti({ count = 18, spread = 150 }: { count?: number; spread?: number }) {
  const burst = useRef(new Animated.Value(0)).current;
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const distance = spread * (0.55 + ((i * 37) % 60) / 100);
    return { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance - 30, rot: `${(i % 2 ? 1 : -1) * (200 + i * 20)}deg`, color: CONFETTI_COLORS[i % CONFETTI_COLORS.length] };
  }), [count, spread]);
  useEffect(() => {
    Animated.timing(burst, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [burst]);
  return (
    <View pointerEvents="none" style={styles.confettiLayer}>
      {pieces.map((piece, index) => (
        <Animated.View
          key={index}
          style={[styles.confetti, {
            backgroundColor: piece.color,
            opacity: burst.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.9, 0] }),
            transform: [
              { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, piece.dx] }) },
              { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, piece.dy] }) },
              { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', piece.rot] }) },
            ],
          }]}
        />
      ))}
    </View>
  );
}

function useShake(trigger: unknown) {
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!trigger) return;
    shake.setValue(0);
    Animated.sequence([0, 1, -1, 1, -1, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 60, useNativeDriver: USE_NATIVE_DRIVER }))).start();
  }, [shake, trigger]);
  return shake.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] });
}

// ── Màn chọn ─────────────────────────────────────────────────────────────────
const MODES: Array<{ id: PracticeMode; label: string; icon: LucideIcon }> = [
  { id: 'path', label: 'Theo lộ trình', icon: Route },
  { id: 'free', label: 'Luyện tự do', icon: Shuffle },
  { id: 'goal', label: 'Mục tiêu', icon: Target },
];
type PracticeMode = 'path' | 'free' | 'goal';

const MISSION_QUESTIONS = 10;
const MISSION_VIDEOS = 1;
const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function goalPct(value: number, target: number) {
  if (!target) return 0;
  return Math.min(100, Math.round((value / target) * 100));
}

function GoalMissionRow({
  icon: Icon,
  title,
  done,
  detail,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  done: boolean;
  detail: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.missionRowCard,
        done
          ? { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }
          : { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
      ]}
      accessibilityRole="button"
    >
      <View
        style={[
          styles.missionSquareIcon,
          { backgroundColor: done ? '#DCFCE7' : '#FFFFFF', borderWidth: 1, borderColor: done ? '#86EFAC' : '#E2E8F0' },
        ]}
      >
        <Icon size={18} color={done ? '#15803D' : '#334155'} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.missionRowTitle, { color: '#0F172A', fontWeight: '800' }]}>{title}</Text>
        <Text style={[styles.missionRowSub, { color: done ? '#15803D' : '#64748B', fontWeight: '700' }]}>{detail}</Text>
      </View>
      {done ? (
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={14} strokeWidth={3} color="#FFFFFF" />
        </View>
      ) : (
        <Circle size={22} color="#CBD5E1" />
      )}
    </Pressable>
  );
}

function buildUnitStages(unit: DpPathUnit, unitLocked = false, stats?: DpStats | null): DewPathStage[] {
  const nodes = unit?.pathNodes || [];
  const unitTotalQuestions = Number(unit?.counts?.total) || 0;
  const passedExSet = new Set(Array.isArray(unit?.passedExercises) ? unit.passedExercises : []);
  const skippedExSet = new Set(Array.isArray(unit?.skippedExercises) ? unit.skippedExercises : []);
  return nodes.map((node, index) => {
    const isMilestone = node.icon === 'crown' || (nodes.length >= 2 && index === nodes.length - 1);
    const isLesson = !isMilestone && (node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard');
    const isLocked = Boolean(unitLocked || node.state === 'locked');
    const levels = Array.isArray(node.levels) ? node.levels : [];
    const doneLevels = levels.filter((lv) => lv?.state === 'completed').length;
    const exProg = resolveNodeExerciseProgress(node, {
      passedExercises: passedExSet,
      skippedExercises: skippedExSet,
    });
    const exercisesTotalCount = exProg.totalCount;
    const exercisesDoneCount = exProg.passedCount;
    const exercisesSkippedCount = exProg.skippedCount;
    const isSkippedIncomplete = !isLocked && exProg.hasSkippedIncomplete;
    const displayMeta = resolvePathNodeDisplay(unit, node, index, nodes.length, {
      lockedUnit: unitLocked,
    });
    const easyDone = !isLocked && (displayMeta.effectiveDone || levels[0]?.state === 'completed');
    const mediumDone = !isLocked && (displayMeta.effectiveDone || (easyDone && levels[1]?.state === 'completed'));
    const hardDone = !isLocked && (displayMeta.effectiveDone || (mediumDone && levels[2]?.state === 'completed'));
    const passedTier: DewPathStage['passedTier'] = hardDone ? 'hard' : mediumDone ? 'medium' : easyDone ? 'easy' : 'none';
    const tiers: DewPathStageTier[] = [
      { key: 'easy', label: 'Dễ', stepKey: levels[0]?.key || 'learn', passPercent: Number(levels[0]?.passPercent) || 60, passed: easyDone, unlocked: !isLocked },
      { key: 'medium', label: 'Vừa', stepKey: levels[1]?.key || 'practice', passPercent: Number(levels[1]?.passPercent) || 60, passed: mediumDone, unlocked: !isLocked && (easyDone || levels[1]?.state === 'active' || levels[1]?.state === 'completed') },
      { key: 'hard', label: 'Khó', stepKey: levels[2]?.key || 'challenge', passPercent: Number(levels[2]?.passPercent) || 60, passed: hardDone, unlocked: !isLocked && (mediumDone || levels[2]?.state === 'active' || levels[2]?.state === 'completed') },
    ];
    const progress = displayMeta.progress;
    const status: DewPathStage['status'] = isLocked
      ? 'locked'
      : isSkippedIncomplete
        ? 'incomplete'
        : (progress >= 100 || displayMeta.effectiveDone)
          ? 'completed'
          : progress > 0
            ? 'in_progress'
            : 'ready';
    const title = displayMeta.displayLabel;
    const nextUnlockedLevel = levels.find((lv) => lv?.state !== 'completed' && lv?.state !== 'locked') || levels[0];
    const nextLevelKey = nextUnlockedLevel?.key || (isMilestone ? 'challenge' : 'learn');
    const firstLesson = levels[0] as (DpPathStep & { url?: string; checks?: Array<{ completed?: boolean }> }) | null;
    const hasVideo = levels.some((lv) => {
      const lvExtra = lv as DpPathStep & { url?: string };
      return Boolean(lvExtra?.videos?.[0]?.url || lvExtra?.url);
    });
    const hasTheory = levels.some((lv) => Boolean(lv?.content || lv?.fileUrl || lv?.videos?.[0]?.fileUrl));
    const hasStudyContent = Boolean(node.hasStudyContent || hasVideo || hasTheory);
    const checks = levels.flatMap((lv) => {
      const lvExtra = lv as DpPathStep & { checks?: Array<{ completed?: boolean; passed?: boolean }> };
      return (lvExtra?.videos?.[0]?.checks || lvExtra?.checks || []) as unknown as Array<{ completed?: boolean; passed?: boolean }>;
    });
    const doneChecks = checks.filter((c) => Boolean(c?.completed || c?.passed)).length;
    const totalCount = isLesson ? (levels.length || exercisesTotalCount) : (unitTotalQuestions > 0 ? unitTotalQuestions : (levels.length || 3));
    const doneCount = isLesson
      ? (levels.length ? doneLevels : exercisesDoneCount)
      : (unitTotalQuestions > 0 ? Math.round((progress / 100) * unitTotalQuestions) : doneLevels);
    const accuracyVal = Number((stats as (DpStats & { accuracy?: number }) | null)?.accuracy);
    const accuracy = Number.isFinite(accuracyVal) ? Math.round(accuracyVal) : (progress >= 100 ? 100 : 0);
    const firstVideoWatched = Boolean((firstLesson?.videos?.[0] as { watched?: boolean } | undefined)?.watched);
    return {
      id: index + 1,
      nodeKey: node.key,
      title,
      icon: node.icon,
      type: isMilestone ? 'milestone' : isLesson ? 'lesson' : 'practice',
      progress,
      status,
      nextLevelKey,
      hasStudyContent,
      hasExercises: exercisesTotalCount > 0,
      exercisesDoneCount,
      exercisesTotalCount,
      exercisesSkippedCount,
      hasSkippedIncomplete: isSkippedIncomplete,
      heading: isLesson ? `Vòng ${index + 1}: ${firstLesson?.title || unit?.title || title}` : `Vòng ${index + 1}: ${title}`,
      subtitle: isLesson
        ? ([hasVideo ? 'Video bài giảng' : null, hasTheory ? 'Lý thuyết & File' : null, exercisesTotalCount > 0 ? `${exercisesTotalCount} đề bài tập` : null].filter(Boolean).join(' · ') || 'Bài giảng trọng tâm của chủ đề')
        : '',
      checklist: isLesson
        ? [
          ...(hasVideo || !exercisesTotalCount ? [{ label: 'Video bài giảng ngắn', done: progress >= 100 || Boolean(firstLesson?.state === 'completed' || firstVideoWatched) }] : []),
          ...(hasTheory || !exercisesTotalCount ? [{ label: 'Tóm tắt thao tác thực hành', done: progress >= 100 || Boolean(hasTheory && (firstLesson?.state === 'completed' || doneLevels > 0)) }] : []),
          ...(exercisesTotalCount > 0 ? [{ label: `Đề bài tập tự nhập (${exercisesDoneCount}/${exercisesTotalCount} bài)`, done: exercisesDoneCount >= exercisesTotalCount }] : []),
          ...(checks.length > 0 || !exercisesTotalCount ? [{
            label: checks.length > 0 ? `Câu hỏi kiểm tra nhanh (${doneChecks}/${checks.length} câu)` : 'Câu hỏi kiểm tra nhanh',
            done: progress >= 100 || (checks.length > 0 && doneChecks >= checks.length),
          }] : []),
        ]
        : [],
      doneCount,
      totalCount,
      countUnit: unitTotalQuestions > 0 ? 'câu' : 'nấc',
      accuracy,
      passedTier,
      tiers,
    };
  });
}

function DailyPracticeGoalPanel({
  stats,
  canSetGoal = true,
  dewdropStyle = false,
  onWatchVideo,
  onGoPractice,
  onViewProgress,
}: {
  stats: DpStats | null;
  userId?: string;
  canSetGoal?: boolean;
  dewdropStyle?: boolean;
  onWatchVideo?: () => void;
  onGoPractice?: () => void;
  onViewProgress?: () => void;
}) {
  const [goalData, setGoalData] = useState<LearningGoalData | null>(null);

  useEffect(() => {
    getLearningGoal().then(setGoalData).catch(() => { });
    const sub1 = DeviceEventEmitter.addListener(LEARNING_GOAL_CHANGED_EVENT, (next: LearningGoalData) => {
      if (next) setGoalData(next);
      else getLearningGoal().then(setGoalData).catch(() => { });
    });
    const sub2 = DeviceEventEmitter.addListener(STUDY_MINUTE_EVENT, (res: { todayMinutes?: number }) => {
      const todayMinutes = Number(res?.todayMinutes);
      if (!Number.isFinite(todayMinutes)) return;
      setGoalData((prev) => {
        if (!prev) return prev;
        const delta = Math.max(0, todayMinutes - (prev.progress.todayMinutes || 0));
        return {
          ...prev,
          progress: { ...prev.progress, todayMinutes, periodMinutes: (prev.progress.periodMinutes || 0) + delta },
        };
      });
    });
    return () => { sub1.remove(); sub2.remove(); };
  }, []);

  const streak = stats?.streak || 0;
  const playedToday = Boolean(stats?.playedToday);

  const progress: Partial<LearningGoalProgress> = goalData?.progress || {};
  const goal = goalData?.goal || null;
  const todayQuestions = progress.todayQuestions ?? 0;
  const todayVideos = progress.todayVideos ?? 0;
  const learnDone = todayVideos >= MISSION_VIDEOS;
  const practiceDone = todayQuestions >= MISSION_QUESTIONS || playedToday;
  const activityDone = (learnDone ? 1 : 0) + (practiceDone ? 1 : 0);
  const activityTarget = 2;

  const todayIdx = useMemo(() => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short' }).format(new Date());
      const map: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
      if (typeof map[parts] === 'number') return map[parts];
    } catch {
      // fallback
    }
    return (new Date().getDay() + 6) % 7;
  }, []);

  const minutePct = goal ? goalPct(progress.todayMinutes || 0, progress.dailyTargetMinutes || (goal.hoursPerDay * 60)) : 0;

  const goalCardBody = (
    <>
      <View style={styles.goalHeaderRow}>
        <View style={styles.inline}>
          <View style={[styles.goalIconBox, { backgroundColor: theme.brandSoft }]}>
            <Target size={18} color={theme.brand} />
          </View>
          <Text style={styles.goalCardTitle}>Mục tiêu hôm nay</Text>
        </View>
        <CheckCircle2 size={18} color="#22C55E" />
      </View>

      {!goal ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.goalCardSub}>
            {canSetGoal
              ? 'Chưa đặt mục tiêu giờ học. Vẫn theo dõi XP và chuỗi luyện tập bên dưới.'
              : 'Hoàn thành bài học đầu tiên để mở khóa đặt mục tiêu học.'}
          </Text>
          {canSetGoal ? (
            <DewButton
              variant="white"
              size="sm"
              label="Đặt mục tiêu học"
              onPress={() => DeviceEventEmitter.emit(OPEN_LEARNING_GOAL_EVENT)}
            />
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#334155' }}>
            {`Hoàn thành ${activityTarget} hoạt động học tập${goal.hoursPerDay ? ` · mục tiêu ${goal.hoursPerDay} giờ/ngày` : ''}.`}
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.pathTrack, { height: 10 }]}>
              <View style={[styles.pathFill, { width: `${Math.round((activityDone / activityTarget) * 100)}%`, backgroundColor: '#22C55E' }]} />
            </View>
            <Text style={styles.goalValueSmall}>{`${activityDone} / ${activityTarget}`}</Text>
          </View>

          <View style={{ gap: 8 }}>
            <GoalMissionRow
              icon={Gamepad2}
              title="Luyện tập"
              done={practiceDone}
              detail={`${Math.min(todayQuestions, MISSION_QUESTIONS)}/${MISSION_QUESTIONS} câu`}
              onPress={onGoPractice}
            />
            <GoalMissionRow
              icon={PlayCircle}
              title="Xem video"
              done={learnDone}
              detail={`${Math.min(todayVideos, MISSION_VIDEOS)}/${MISSION_VIDEOS} video`}
              onPress={onWatchVideo}
            />
          </View>

          <View style={[styles.goalInfoBox, { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', gap: 6 }]}>
            <View style={styles.goalHeaderRow}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#475569' }}>Giờ học hôm nay</Text>
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F172A' }}>
                {`${formatStudyMinutes(progress.todayMinutes)} / ${goal.hoursPerDay} giờ`}
              </Text>
            </View>
            <View style={styles.goalMinuteTrack}>
              <View
                style={[
                  styles.pathFill,
                  {
                    width: `${minutePct}%`,
                    ...(minutePct > 0 || (progress.todayMinutes || 0) > 0 ? { minWidth: 6 } : {}),
                    backgroundColor: minutePct >= 100 ? '#22C55E' : '#FB923C',
                  },
                ]}
              />
            </View>
            <View style={[styles.goalHeaderRow, { marginTop: 4, gap: 8 }]}>
              <Text style={{ flex: 1, fontSize: 11, fontWeight: '600', color: '#64748B' }}>
                {`${periodLabel(goal.period)}${!goal.expired ? ` · còn ${progress.daysLeft ?? 0} ngày` : ' · đã hết hạn'}`}
              </Text>
              <DewButton
                variant="white"
                size="xs"
                label={goal.expired ? 'Đặt mục tiêu mới' : 'Đổi mục tiêu'}
                onPress={() => DeviceEventEmitter.emit(OPEN_LEARNING_GOAL_EVENT)}
              />
            </View>
          </View>
        </View>
      )}
    </>
  );

  const streakCardBody = (
    <>
      <View style={styles.goalHeaderRow}>
        <View style={styles.inline}>
          <Flame size={18} color="#F97316" fill="#FB923C" />
          <Text style={styles.goalCardTitle}>Chuỗi học tập</Text>
        </View>
        <Calendar size={18} color="#64748B" />
      </View>

      <Text style={{ fontSize: 24, fontWeight: '900', color: '#C2410C' }}>{`${streak} ngày`}</Text>
      <Text style={styles.goalCardSub}>Học đều mỗi ngày để duy trì chuỗi và nhận thưởng lớn hơn!</Text>
      <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '500' }}>
        {playedToday
          ? 'Hôm nay bạn đã hoàn thành ít nhất một lượt luyện tập.'
          : 'Hôm nay chưa có lượt luyện tập. Hoàn thành 10 câu để giữ chuỗi.'}
      </Text>

      <View style={{ flexDirection: 'row', gap: 6 }}>
        {WEEK_DAYS.map((label, idx) => {
          const isToday = idx === todayIdx;
          const active = (isToday && playedToday) || (idx < todayIdx && streak >= (todayIdx - idx + (playedToday ? 1 : 0)));
          return (
            <View key={label} style={{ flex: 1, alignItems: 'center' }}>
              <View
                style={[
                  {
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  active
                    ? { backgroundColor: '#F97316' }
                    : isToday
                      ? { borderWidth: 2, borderStyle: 'dashed', borderColor: '#FB923C', backgroundColor: '#FFF7ED' }
                      : { backgroundColor: '#F1F5F9' },
                ]}
              >
                {active ? (
                  <Flame size={16} color="#FFFFFF" fill="#FDE68A" />
                ) : (
                  <Text style={{ fontSize: 10.5, fontWeight: '900', color: isToday ? '#C2410C' : '#94A3B8' }}>{label}</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F8FAFC', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
        <Gift size={14} color="#475569" />
        <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '700', color: '#0F172A' }}>
          Học liên tục 7 ngày để nhận thưởng đặc biệt!
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 5 }}>
        <Info size={12} color="#94A3B8" style={{ marginTop: 2 }} />
        <Text style={{ flex: 1, fontSize: 10.5, lineHeight: 15, color: '#64748B' }}>
          Lịch tuần hiển thị các ngày đạt chuỗi; hoàn thành ít nhất một lượt luyện tập mỗi ngày để giữ lửa.
        </Text>
      </View>

      {onViewProgress ? (
        <Pressable onPress={onViewProgress} accessibilityRole="button">
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>Xem tiến độ học tập</Text>
        </Pressable>
      ) : null}
    </>
  );

  return (
    <View style={styles.gapMd}>
      {/* Mục tiêu hôm nay - đồng bộ Web DailyPracticeGoalPanel */}
      <DewCard adaptive accent="emerald" style={{ gap: 12 }}>
        {goalCardBody}
      </DewCard>

      {/* Chuỗi học tập */}
      <DewCard adaptive accent="amber" style={{ gap: 12 }}>
        {streakCardBody}
      </DewCard>
    </View>
  );
}

/** Thanh chọn môn học ngang (GiaSuTinHoc24h carousel đồng bộ Web DailyPracticeSubjectBar) hoặc lưới 2 cột (Center). */
function PracticeSubjectStrip({
  pathTopics,
  freeTopics,
  variant = 'path',
  dewdropStyle = false,
  activeId,
  lockedTopicIds,
  onSelect,
  play,
}: {
  pathTopics: DpTopicPath[];
  freeTopics: DpTopic[];
  variant?: 'path' | 'free';
  dewdropStyle?: boolean;
  activeId: string;
  lockedTopicIds?: Set<string>;
  onSelect: (id: string) => void;
  play: (s: GameSound) => void;
}) {
  const usePathList = variant === 'path' && pathTopics.length > 0;
  if (variant === 'path' && !pathTopics.length) return null;
  if (variant === 'free' && !freeTopics.length) return null;

  if (usePathList && dewdropStyle) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.dewSubjectCarouselRow}
      >
        {pathTopics.map((item) => {
          const Icon = TOPIC_ICONS[item.topic.icon] || BookOpen;
          const tone = DP_TOPIC_COLORS[item.topic.color] || DP_TOPIC_COLORS.green;
          const active = item.topic.id === activeId;
          const lockReason = getTopicLockReason(item, lockedTopicIds);
          const locked = Boolean(lockReason);
          const metaLabel = lockReason === 'sequential'
            ? 'Chưa mở'
            : lockReason
              ? 'Đã khóa'
              : item.totalUnits > 0
                ? `Đã sẵn sàng · ${item.completedUnits}/${item.totalUnits}`
                : 'Đang soạn';
          return (
            <Pressable
              key={item.topic.id}
              onPress={() => { play('tap'); onSelect(item.topic.id); }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.dewSubjectChip,
                active ? styles.dewSubjectChipActive : styles.dewSubjectChipIdle,
                pressed && { transform: [{ scale: 0.97 }] },
              ]}
            >
              {active ? (
                <DewGradientFill colors={dewGradients.blue} direction="horizontal" borderRadius={16} />
              ) : null}
              <View
                style={[
                  styles.dewSubjectChipIcon,
                  active
                    ? { backgroundColor: 'rgba(255,255,255,0.22)' }
                    : gradient(tone.from, tone.to),
                ]}
              >
                <Icon size={16} color="#FFFFFF" />
              </View>
              <View style={{ minWidth: 0, maxWidth: 168 }}>
                <Text
                  numberOfLines={1}
                  style={[styles.dewSubjectChipName, active && { color: '#FFFFFF' }]}
                >
                  {formatFriendlySubjectName(item.topic.name)}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 }}>
                  {locked ? <Lock size={10} color={active ? '#FEF3C7' : '#D97706'} /> : null}
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.dewSubjectChipMeta,
                      active
                        ? { color: 'rgba(255,255,255,0.9)' }
                        : { color: locked ? '#D97706' : '#16A34A' },
                    ]}
                  >
                    {metaLabel}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  }

  return (
    <View style={styles.subjectGrid2Col}>
      {usePathList
        ? pathTopics.map((item) => {
          const Icon = TOPIC_ICONS[item.topic.icon] || BookOpen;
          const tone = DP_TOPIC_COLORS[item.topic.color] || DP_TOPIC_COLORS.red;
          const active = item.topic.id === activeId;
          const locked = Boolean((item as { locked?: boolean }).locked)
            || (Array.isArray(item.units) && item.units.length > 0 && item.units.every((u) => u.state === 'locked'));
          const metaPrimary = locked ? 'Đã khóa' : (item.totalUnits > 0 ? 'Đã sẵn sàng' : 'Đang soạn');
          const metaColor = locked ? '#D97706' : '#16A34A';
          return (
            <Pressable
              key={item.topic.id}
              onPress={() => { play('tap'); onSelect(item.topic.id); }}
              style={[
                styles.subjectGridCard,
                {
                  borderColor: active ? tone.to : '#E2E8F0',
                  backgroundColor: active ? tone.soft : '#FFFFFF',
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <View style={[styles.subjectGridIcon, gradient(tone.from, tone.to)]}>
                <Icon size={16} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text numberOfLines={2} style={styles.subjectGridName}>{formatFriendlySubjectName(item.topic.name)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  {locked ? <Lock size={10} color="#D97706" /> : null}
                  <Text numberOfLines={1} style={[styles.subjectGridMeta, { color: metaColor, fontWeight: '700' }]}>
                    {metaPrimary}
                    {item.totalUnits > 0 ? (
                      <Text style={{ color: '#64748B', fontWeight: '600' }}>{` · ${item.completedUnits}/${item.totalUnits}`}</Text>
                    ) : null}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })
        : freeTopics.map((topic) => {
          const Icon = TOPIC_ICONS[topic.icon] || BookOpen;
          const tone = DP_TOPIC_COLORS[topic.color] || DP_TOPIC_COLORS.red;
          const active = topic.id === activeId;
          return (
            <Pressable
              key={topic.id}
              onPress={() => { play('tap'); onSelect(topic.id); }}
              style={[
                styles.subjectGridCard,
                {
                  borderColor: active ? tone.to : '#E2E8F0',
                  backgroundColor: active ? tone.soft : '#FFFFFF',
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <View style={[styles.subjectGridIcon, gradient(tone.from, tone.to)]}>
                <Icon size={16} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text numberOfLines={2} style={styles.subjectGridName}>{formatFriendlySubjectName(topic.name)}</Text>
                <Text numberOfLines={1} style={styles.subjectGridMeta}>Đã sẵn sàng</Text>
              </View>
            </Pressable>
          );
        })}
    </View>
  );
}

type PendingPathResume = {
  key: number;
  topicId?: string;
  unitId?: string;
  nodeKey?: string;
  sectionId?: string;
  videoId?: string;
  atSec?: number;
  watchStage?: boolean;
};

function HomeView({
  topics, stats, loading: _loading, error, starting, onStart, play, initialTopicId = '',
  mode, onModeChange, pathTopics, pathLoading, pathError, pathCanTestOut = true, onStartStep, onQuickStart, onPathChanged, onBuyXp, onOpenUpgrade, onViewProgress: _onViewProgress, onScrollToPath,
  initialWatchStage = false, onContinueVideoOpened, pendingResume = null, onResumeConsumed, pathActiveTopicId = '',
  requestedLesson = null, onRequestedLessonOpened,
  spacedRepetition: _spacedRepetition, onStartSpacedReview: _onStartSpacedReview, placementResult: _placementResult, onOpenPlacement: _onOpenPlacement, recommendedTopic,
  resumeSubjectId = '', resumeUnitId = '', resumeSectionId = '', onConsumeResumeSubject,
  dewVisibleClasses = [], trialCourseIds = [], activeCourseId = '', onChangeCourseId, onOpenCourses, onRefreshCourses,
}: {
  topics: DpTopic[];
  stats: DpStats | null;
  loading: boolean;
  error: string;
  starting: boolean;
  onStart: (topicId: string, difficulty: DpDifficulty) => void;
  play: (s: GameSound) => void;
  initialTopicId?: string;
  mode: PracticeMode;
  onModeChange: (mode: PracticeMode) => void;
  pathTopics: DpTopicPath[];
  pathLoading: boolean;
  pathError: string;
  pathCanTestOut?: boolean;
  onStartStep: (unitId: string, nodeKey: string, step: DpStepKey, testOut: boolean, opts?: { review?: boolean }) => void;
  onQuickStart: (activeTopic?: DpTopicPath | null) => void;
  onPathChanged: () => void;
  /** Điều hướng đến màn mua gói XP. */
  onBuyXp: () => void;
  onOpenUpgrade: () => void;
  onViewProgress: () => void;
  onScrollToPath?: () => void;
  initialWatchStage?: boolean;
  onContinueVideoOpened?: () => void;
  pendingResume?: PendingPathResume | null;
  onResumeConsumed?: () => void;
  pathActiveTopicId?: string;
  requestedLesson?: { unit: DpPathUnit; level?: DpPathStep | null; nodeKey: string } | null;
  onRequestedLessonOpened?: () => void;
  spacedRepetition?: DpSpacedRepetitionSummary | null;
  onStartSpacedReview: () => void;
  placementResult: PlacementResult | null;
  onOpenPlacement: () => void;
  recommendedTopic?: { id: string; seq: number } | null;
  resumeSubjectId?: string;
  resumeUnitId?: string;
  resumeSectionId?: string;
  onConsumeResumeSubject?: () => void;
  dewVisibleClasses?: GiaSuTinHoc24hClassItem[];
  trialCourseIds?: string[];
  activeCourseId?: string;
  onChangeCourseId?: (id: string) => void;
  onOpenCourses?: () => void;
  onRefreshCourses?: () => void;
}) {
  const { user } = useAuth();
  const { width: windowWidth } = useWindowDimensions();
  const isWide = windowWidth >= 1024;
  const isCompactTopBar = windowWidth < 600;
  const freePortal = isFreePortalMenu(user);
  const aiQuota = useAiQuota({ autoFetch: freePortal });
  const [topicId, setTopicId] = useState('');
  const [difficulty, setDifficulty] = useState<DpDifficulty>('easy');
  const [selectedPathTopicId, setSelectedPathTopicId] = useState(initialTopicId);
  const [pickerCourseSelected, setPickerCourseSelected] = useState(false);
  const [pickerTopicSelected, setPickerTopicSelected] = useState(false);
  const [continueVideo, setContinueVideo] = useState(Boolean(initialWatchStage));
  const [focusLessonSeq, setFocusLessonSeq] = useState(0);
  const [certOpen, setCertOpen] = useState(false);
  const [freeSummary, setFreeSummary] = useState<{ activeSubjectName: string; completedUnits: number; totalUnits: number }>({
    activeSubjectName: '',
    completedUnits: 0,
    totalUnits: 0,
  });
  const [centerLessonOpen, setCenterLessonOpen] = useState(false);
  const [mobileCoursePickerOpen, setMobileCoursePickerOpen] = useState(false);
  const [previewLockedTopic, setPreviewLockedTopic] = useState<{ id: string; seq: number }>({ id: '', seq: 0 });
  const [newLearnerBannerDismissed, setNewLearnerBannerDismissed] = useState(false);
  const [toolSheet, setToolSheet] = useState<'' | 'quests' | 'pace'>('');
  const [, setSubjectStageOpen] = useState<boolean>(() => Boolean(
    freePortal && (initialTopicId || initialWatchStage || pendingResume || requestedLesson),
  ));

  useEffect(() => {
    const expected: PracticeMode = freePortal ? 'path' : 'free';
    if (mode !== expected) onModeChange(expected);
  }, [freePortal, mode, onModeChange]);
  useEffect(() => {
    if (!freePortal) {
      setSubjectStageOpen(false);
      return;
    }
    if (initialTopicId || initialWatchStage || pendingResume || requestedLesson) {
      setSubjectStageOpen(true);
    }
    if (pendingResume?.topicId) {
      setSelectedPathTopicId(pendingResume.topicId);
    }
  }, [freePortal, initialTopicId, initialWatchStage, pendingResume, requestedLesson]);
  useEffect(() => {
    if (initialWatchStage) {
      setContinueVideo(true);
    }
  }, [initialWatchStage]);
  useEffect(() => {
    const serverId = String(pathActiveTopicId || '').trim();
    if (serverId) setSelectedPathTopicId(serverId);
  }, [pathActiveTopicId]);
  useEffect(() => {
    if (!recommendedTopic?.id) return;
    setTopicId(recommendedTopic.id);
    setSelectedPathTopicId(recommendedTopic.id);
  }, [recommendedTopic?.id, recommendedTopic?.seq]);
  const selected = topics.find((t) => t.id === topicId);
  useEffect(() => {
    if (topicId || !topics.length) return;
    const linked = initialTopicId ? topics.find((t) => t.id === initialTopicId) : undefined;
    setTopicId(linked ? linked.id : topics[0].id);
  }, [topicId, topics, initialTopicId]);

  const enrolledCourses = useMemo(
    () => mergeEnrolledAndTrialCourses(dewVisibleClasses || [], trialCourseIds),
    [dewVisibleClasses, trialCourseIds],
  );
  const completedSubjects = useMemo(
    () => (freePortal ? getCompletedRegisteredSubjects(pathTopics, dewVisibleClasses) : []),
    [freePortal, pathTopics, dewVisibleClasses],
  );
  const activeCourseObj = useMemo(
    () => enrolledCourses.find((c) => String(c.id || c._id) === String(activeCourseId)) || enrolledCourses[0] || null,
    [enrolledCourses, activeCourseId],
  );
  const courseScope = useMemo(
    () => (freePortal && activeCourseObj
      ? resolveCourseScopedTopics(activeCourseObj, pathTopics)
      : {
        topics: pathTopics,
        unlockedTopics: pathTopics,
        lockedTopicIds: new Set<string>(),
        needsTopicMapping: false,
        previewCap: pathTopics.length,
        isTrial: false,
      }),
    [freePortal, activeCourseObj, pathTopics],
  );
  const filteredPathTopics = courseScope.topics;
  const unlockedPathTopics = courseScope.unlockedTopics;
  const lockedTrialTopicIds = courseScope.lockedTopicIds;

  const continueButtonRef = useRef<HostInstance>(null);
  const lastScopedCourseRef = useRef('');
  useEffect(() => {
    if (!freePortal || !filteredPathTopics.length) return;
    const cid = String(activeCourseObj?._id || activeCourseObj?.id || '');
    const courseSwitched = Boolean(cid && lastScopedCourseRef.current !== cid);
    if (cid) lastScopedCourseRef.current = cid;
    const currentValid = Boolean(
      selectedPathTopicId
      && unlockedPathTopics.some((item) => item.topic.id === selectedPathTopicId),
    );
    if ((courseSwitched || !currentValid) && unlockedPathTopics.length > 0) {
      setSelectedPathTopicId(unlockedPathTopics[0].topic.id);
      setTopicId(unlockedPathTopics[0].topic.id);
    }
  }, [freePortal, activeCourseObj, filteredPathTopics, unlockedPathTopics, selectedPathTopicId]);

  const handleLockedTrialTopicPress = useCallback((topicName: string) => {
    const cap = Math.max(0, Number(courseScope.previewCap) || 0);
    const courseName = activeCourseObj ? cleanCourseShortTitle(activeCourseObj.name) : 'khóa học này';
    if (isNativeCompanionMode()) {
      Alert.alert(
        'Chủ đề thuộc khóa học đầy đủ',
        cap > 0
          ? `Bạn đang học thử ${cap} chủ đề đầu của ${courseName}. Chủ đề "${formatFriendlySubjectName(topicName)}" sẽ mở khi tài khoản được kích hoạt. Nếu bạn đã có quyền học, hãy vào Hồ sơ → Đồng bộ khóa học & quyền học để cập nhật.`
          : `Chủ đề "${formatFriendlySubjectName(topicName)}" thuộc khóa học đã đăng ký. Nếu bạn đã có quyền học, hãy vào Hồ sơ → Đồng bộ khóa học & quyền học để cập nhật.`,
      );
      return;
    }
    Alert.alert(
      'Chủ đề đang khóa (Học thử)',
      cap > 0
        ? `Khóa ${courseName} mở học thử ${cap} chủ đề đầu. Đăng ký khóa học để mở "${formatFriendlySubjectName(topicName)}" và toàn bộ nội dung nhé!`
        : `Đăng ký khóa ${courseName} để mở "${formatFriendlySubjectName(topicName)}" và toàn bộ chủ đề.`,
      [
        { text: 'Để sau', style: 'cancel' },
        { text: 'Xem khóa học', onPress: () => onOpenCourses?.() },
      ],
    );
  }, [activeCourseObj, courseScope.previewCap, onOpenCourses]);

  const activePathTopic = useMemo(() => {
    const pool = unlockedPathTopics;
    if (selectedPathTopicId) {
      const found = pool.find((item) => item.topic.id === selectedPathTopicId);
      if (found) return found;
    }
    return pickActivePathTopic(
      { topics: pool, activeTopicId: pathActiveTopicId },
      initialTopicId,
      pathActiveTopicId,
    );
  }, [unlockedPathTopics, initialTopicId, selectedPathTopicId, pathActiveTopicId]);

  const hasCompletedFirstNode = useMemo(
    () => (unlockedPathTopics || []).some((t) => (
      (t.completedUnits || 0) > 0
      || (t.units || []).some((u) => (
        u.state === 'completed' || (u.pathNodes || []).some((n) => n.state === 'completed')
      ))
    )),
    [unlockedPathTopics],
  );
  const showLowAiBanner = Boolean(freePortal && aiQuota.applies && !aiQuota.isUnlimited && aiQuota.aiQuotaPercent <= 20);
  const { isDark: isDarkTheme } = useAppTheme();

  const pathContinue = activePathTopic?.next
    ? {
      unitId: activePathTopic.next.unitId,
      nodeKey: activePathTopic.next.nodeKey || 'study',
      step: activePathTopic.next.step,
    }
    : null;
  const topicPathDone = Boolean(
    activePathTopic?.totalUnits && (activePathTopic.completedUnits || 0) >= activePathTopic.totalUnits,
  );
  const heroLabel = !freePortal
    ? 'Vào học ngay'
    : topicPathDone
      ? 'Ôn lại lộ trình'
      : (activePathTopic ? pathTopicPrimaryCtaLabel(activePathTopic) : 'Tiếp tục học');
  const heroAction = () => {
    play('tap');
    if (!freePortal) {
      onScrollToPath?.();
      return;
    }
    setSubjectStageOpen(true);
    if (pathContinue) {
      setFocusLessonSeq((n) => n + 1);
    } else {
      onScrollToPath?.();
    }
  };

  const rawUser = user as { id?: string; _id?: string; name?: string; fullName?: string; username?: string; studentCode?: string; code?: string } | null;
  const studentName = String(rawUser?.fullName || rawUser?.name || rawUser?.username || '').trim() || 'bạn';
  const studentCode = String(rawUser?.studentCode || rawUser?.code || '').trim();
  const studentId = String(rawUser?.id || rawUser?._id || '').trim();
  const subjectBarActiveId = freePortal
    ? (activePathTopic?.topic.id || selectedPathTopicId || pathActiveTopicId || topicId)
    : topicId;
  const hasActiveCourse = Boolean(activeCourseObj || activePathTopic?.topic?.name);
  const activeCourseLabel = activeCourseObj
    ? cleanCourseShortTitle(activeCourseObj.name)
    : (activePathTopic?.topic?.name || 'Chọn khóa học');
  const studyXpTotal = Math.max(0, Number(stats?.studyXpTotal ?? stats?.xpTotal ?? 0) || 0);
  const questSummary = summarizeDailyQuests({
    answers: Number(stats?.todayQuestions) || 0,
    videos: Number(stats?.todayVideos) || 0,
    xp: Number(stats?.todayXp) || 0,
    claimedIds: stats?.claimedDailyQuestIds,
  });

  return (
    <View style={styles.gapMd}>
      {freePortal ? (
        <>
          <View style={[styles.dewMobileTopBar, isCompactTopBar && styles.dewMobileTopBarCompact]}>
            <Pressable
              onPress={() => {
                play('tap');
                setPickerCourseSelected(false);
                setPickerTopicSelected(false);
                setMobileCoursePickerOpen(true);
              }}
              accessibilityRole="button"
              hitSlop={{ top: 7, bottom: 4 }}
              accessibilityLabel={hasActiveCourse ? `Chọn khóa học: ${activeCourseLabel}` : 'Chọn khóa học'}
              style={({ pressed }) => [
                styles.dewMobileClassBtn,
                isCompactTopBar && styles.dewMobileClassBtnCompact,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text numberOfLines={1} style={styles.dewMobileClassBtnText}>
                {hasActiveCourse ? (
                  <>
                    <Text style={styles.dewMobileClassBtnPrefix}>Chọn khóa: </Text>
                    {activeCourseLabel}
                  </>
                ) : activeCourseLabel}
              </Text>
              {activeCourseObj?.courseStatus === 'trial' ? (
                <View style={styles.dewMobileClassTrialPill}>
                  <Text style={styles.dewMobileClassTrialPillText}>Học thử</Text>
                </View>
              ) : null}
              <ChevronDown size={14} color={dewColors.primary600} strokeWidth={2} />
            </Pressable>

            <View style={[styles.dewMobileStatsRow, isCompactTopBar && styles.dewMobileStatsRowCompact]}>
              <View style={[styles.dewMobileStatPill, styles.dewMobileStatStreak]}>
                <Flame size={12} color={dewBadges.amber.text} fill={dewColors.amber500} />
                <Text style={styles.dewMobileStatStreakText}>{`${stats?.streak || 0} ngày`}</Text>
              </View>
              <Pressable
                onPress={() => {
                  play('tap');
                  openXpShopModal();
                }}
                accessibilityRole="button"
                hitSlop={{ top: 4, bottom: 10, left: 6, right: 6 }}
                accessibilityLabel="Mở Cửa hàng Đổi XP"
                style={({ pressed }) => [
                  styles.dewMobileStatPill,
                  styles.dewMobileStatXp,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Star size={12} color="#D97706" fill="#FBBF24" />
                <Text style={styles.dewMobileStatXpText}>{`${studyXpTotal.toLocaleString('vi-VN')} XP`}</Text>
              </Pressable>
              <Pressable
                onPress={() => { play('tap'); setToolSheet('quests'); }}
                accessibilityRole="button"
                hitSlop={{ top: 4, bottom: 10, left: 4, right: 4 }}
                accessibilityLabel={`Nhiệm vụ hôm nay ${questSummary.done}/${questSummary.total}${questSummary.claimable ? ', có thưởng chờ nhận' : ''}`}
                style={({ pressed }) => [styles.dewMobileStatPill, styles.dewMobileStatAi, pressed && { opacity: 0.85 }]}
              >
                <Gift size={12} color={dewBadges.blue.text} />
                <Text style={styles.dewMobileStatAiText}>{`${questSummary.done}/${questSummary.total}`}</Text>
                {questSummary.claimable > 0 ? <View style={styles.dewStatDot} /> : null}
              </Pressable>
              <Pressable
                onPress={() => { play('tap'); setToolSheet('pace'); }}
                accessibilityRole="button"
                hitSlop={{ top: 4, bottom: 10, left: 4, right: 6 }}
                accessibilityLabel="Nhịp học mỗi ngày và giờ nhắc"
                style={({ pressed }) => [styles.dewMobileStatPill, styles.dewStatTarget, pressed && { opacity: 0.85 }]}
              >
                <Target size={14} color="#B91C1C" />
              </Pressable>
            </View>
          </View>

          <Modal
            visible={mobileCoursePickerOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setMobileCoursePickerOpen(false)}
          >
            <Pressable style={styles.quitBackdrop} onPress={() => setMobileCoursePickerOpen(false)}>
              <Pressable onPress={(e) => e.stopPropagation()} style={styles.dewMobilePickerSheet}>
                <View style={styles.dewMobilePickerHeader}>
                  <Text style={styles.dewMobilePickerTitle}>Chọn khóa / chủ đề học</Text>
                  <Pressable onPress={() => setMobileCoursePickerOpen(false)} accessibilityRole="button" hitSlop={8} accessibilityLabel="Đóng">
                    <X size={18} color="#64748B" />
                  </Pressable>
                </View>
                <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 6 }}>
                  {enrolledCourses.length > 0 ? (
                    <>
                      <Text style={styles.dewMobilePickerSectionLabel}>KHÓA HỌC CỦA TÔI</Text>
                      {enrolledCourses.map((c) => {
                        const cId = String(c.id || c._id || '');
                        const isSelected = cId && cId === String(activeCourseId || activeCourseObj?.id || activeCourseObj?._id || '');
                        const isTrialCourse = c.courseStatus === 'trial';
                        return (
                          <Pressable
                            key={cId || c.name}
                            onPress={() => {
                              play('tap');
                              onChangeCourseId?.(cId);
                              setPickerCourseSelected(true);
                              if (pickerTopicSelected) setMobileCoursePickerOpen(false);
                            }}
                            style={[styles.dewMobilePickerOption, isSelected && styles.dewMobilePickerOptionActive]}
                          >
                            <Text numberOfLines={1} style={[styles.dewMobilePickerOptionText, isSelected && styles.dewMobilePickerOptionTextActive]}>
                              {cleanCourseShortTitle(c.name)}
                            </Text>
                            {isTrialCourse ? (
                              <View style={styles.dewMobilePickerTrialPill}>
                                <Text style={styles.dewMobilePickerTrialPillText}>Học thử</Text>
                              </View>
                            ) : (
                              <View style={styles.dewMobilePickerOwnedPill}>
                                <Text style={styles.dewMobilePickerOwnedPillText}>Đã sở hữu</Text>
                              </View>
                            )}
                            {isSelected ? <Check size={16} color="#FFFFFF" strokeWidth={3} /> : null}
                          </Pressable>
                        );
                      })}
                    </>
                  ) : null}
                  {filteredPathTopics.length > 1 || (enrolledCourses.length > 0 && filteredPathTopics.length > 0) ? (
                    <>
                      <Text style={styles.dewMobilePickerSectionLabel}>CHỦ ĐỀ TRONG KHÓA</Text>
                      {filteredPathTopics.map((item) => {
                        const lockReason = getTopicLockReason(item, lockedTrialTopicIds);
                        const isLocked = Boolean(lockReason);
                        const isTopicSelected = !isLocked && item.topic.id === subjectBarActiveId;
                        return (
                          <Pressable
                            key={item.topic.id}
                            onPress={() => {
                              play('tap');
                              if (isLocked) {
                                setPreviewLockedTopic((prev) => ({ id: item.topic.id, seq: prev.seq + 1 }));
                                return;
                              }
                              setTopicId(item.topic.id);
                              setSelectedPathTopicId(item.topic.id);
                              setPickerTopicSelected(true);
                              void dailyPracticeApi.setActivePathTopic(item.topic.id);
                              void persistLastPathTopicId(studentId, item.topic.id);
                              if (pickerCourseSelected) {
                                setMobileCoursePickerOpen(false);
                                setSubjectStageOpen(true);
                              }
                            }}
                            style={[
                              styles.dewMobilePickerOption,
                              isTopicSelected && styles.dewMobilePickerTopicActive,
                              isLocked && styles.dewMobilePickerOptionLocked,
                            ]}
                          >
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.dewMobilePickerOptionText,
                                isTopicSelected && styles.dewMobilePickerTopicTextActive,
                                isLocked && { color: '#64748B' },
                              ]}
                            >
                              {formatFriendlySubjectName(item.topic.name)}
                            </Text>
                            {isLocked ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Lock size={14} color={lockReason === 'sequential' ? '#64748B' : '#B45309'} />
                                <View style={[
                                  styles.dewMobilePickerTrialPill,
                                  lockReason === 'sequential' && { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
                                ]}
                                >
                                  <Text style={[
                                    styles.dewMobilePickerTrialPillText,
                                    lockReason === 'sequential' && { color: '#475569' },
                                  ]}
                                  >
                                    {lockReason === 'sequential' ? 'Chưa mở' : 'Khóa'}
                                  </Text>
                                </View>
                              </View>
                            ) : isTopicSelected ? <Check size={16} color="#16A34A" strokeWidth={3} /> : null}
                          </Pressable>
                        );
                      })}
                    </>
                  ) : null}
                </ScrollView>
                {onOpenCourses ? (
                  <Pressable
                    onPress={() => {
                      play('tap');
                      setMobileCoursePickerOpen(false);
                      onOpenCourses();
                    }}
                    accessibilityRole="button"
                    style={[styles.dewAddCourseBtn, { justifyContent: 'center', marginTop: 6 }]}
                  >
                    <Plus size={14} color="#0F172A" strokeWidth={2} />
                    <Text style={styles.dewAddCourseBtnText}>
                      {isNativeCompanionMode() ? 'Khám phá thêm khóa' : 'Đăng ký thêm khóa'}
                    </Text>
                  </Pressable>
                ) : null}
              </Pressable>
            </Pressable>
          </Modal>
        </>
      ) : null}

      {freePortal && isWide && enrolledCourses.length > 1 ? (
        <View style={styles.dewCourseSwitcherRow}>
          <Text style={styles.dewCourseSwitcherLabel}>Chọn khóa:</Text>
          <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
            {enrolledCourses.map((c) => {
              const cId = String(c.id || c._id || '');
              const isSelected = cId && cId === String(activeCourseId);
              return (
                <DewButton
                  key={cId || c.name}
                  variant={isSelected ? 'primary' : 'white'}
                  size="xs"
                  label={`${cleanCourseShortTitle(c.name)}${c.courseStatus === 'trial' ? ' (Học thử)' : ''}`}
                  onPress={() => {
                    play('tap');
                    onChangeCourseId?.(cId);
                  }}
                />
              );
            })}
            {onOpenCourses ? (
              <Pressable
                onPress={() => { play('tap'); onOpenCourses(); }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.dewAddCourseBtn, pressed && { opacity: 0.8 }]}
              >
                <Plus size={14} color="#0F172A" strokeWidth={2} />
                <Text style={styles.dewAddCourseBtnText}>Đăng ký thêm khóa</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {!freePortal && !centerLessonOpen ? (
        <DailyPracticeHero
          stats={stats}
          displayName={studentName}
          mode="free"
          onPrimaryAction={heroAction}
          primaryDisabled={false}
          primaryLabel={heroLabel}
          starting={starting}
          pathTopic={null}
          pathContinue={false}
          freeSummary={freeSummary}
          onBuyXp={undefined}
          onOpenCertificate={undefined}
          play={play}
        />
      ) : null}

      {showLowAiBanner ? (
        <View style={[styles.dewLowAiBanner, isDarkTheme && styles.dewLowAiBannerDark]}>
          <View style={[styles.inline, { flex: 1 }]}>
            <View style={styles.dewLowAiIconWrap}>
              <Zap size={18} color="#FFFFFF" />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.dewLowAiTitle, isDarkTheme && styles.dewLowAiTitleDark]}>
                {aiQuota.aiQuotaPercent > 0 ? 'Hạn mức AI sắp hết' : 'Đã hết lượt AI hôm nay'}
              </Text>
              <Text style={[styles.dewLowAiDesc, isDarkTheme && styles.dewLowAiDescDark]}>
                {isNativeCompanionMode()
                  ? `Hạn mức AI hôm nay còn ${aiQuota.aiQuotaPercent}% (làm mới lúc 00:00 mỗi ngày).`
                  : `Chỉ còn ${aiQuota.aiQuotaPercent}% lượt hỗ trợ AI. Nâng cấp gói AI để luyện tập & chấm bài không gián đoạn.`}
              </Text>
            </View>
          </View>
          {!isNativeCompanionMode() ? (
            <DewButton
              variant="primary"
              size="xs"
              label="Nâng cấp gói AI"
              onPress={() => {
                play('tap');
                openAiPackagesModal(null);
              }}
            />
          ) : null}
        </View>
      ) : null}

      {freePortal && error ? <Text style={styles.error}>{error}</Text> : null}
      {freePortal && pathError ? <Text style={styles.error}>{pathError}</Text> : null}

      {!freePortal ? (
        <View style={styles.practicePanel}>
          <CenterFreePracticePanel
            showBanner={false}
            resumeSubjectId={resumeSubjectId}
            resumeUnitId={resumeUnitId}
            resumeSectionId={resumeSectionId}
            onConsumeResume={onConsumeResumeSubject}
            onSummaryChange={setFreeSummary}
            onLessonOpenChange={setCenterLessonOpen}
          />
        </View>
      ) : (
        <View style={isWide ? styles.dewMainGridWide : styles.gapMd}>
          <View style={isWide ? styles.dewMainLeftCol : styles.gapMd}>
            {pathContinue && !courseScope.needsTopicMapping ? (
              <View ref={continueButtonRef} collapsable={false}>
                <DewButton
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={starting}
                  disabled={starting}
                  icon={<Play size={16} color="#FFFFFF" fill="#FFFFFF" />}
                  label="Học tiếp"
                  accessibilityLabel={`Học tiếp: ${activePathTopic?.next?.unitTitle || activePathTopic?.topic?.name || 'bài đang học'}`}
                  onPress={() => { play('tap'); launchDropletRocket(continueButtonRef.current, () => onQuickStart(activePathTopic)); }}
                />
              </View>
            ) : null}
            {isWide && filteredPathTopics.length > 1 ? (
              <DewCard adaptive contentStyle={{ padding: 12 }}>
                <PracticeSubjectStrip
                  pathTopics={filteredPathTopics}
                  freeTopics={topics}
                  variant="path"
                  dewdropStyle
                  activeId={subjectBarActiveId}
                  lockedTopicIds={lockedTrialTopicIds}
                  onSelect={(id) => {
                    const clickedItem = filteredPathTopics.find((t) => t.topic.id === id);
                    if (getTopicLockReason(clickedItem, lockedTrialTopicIds)) {
                      setPreviewLockedTopic((prev) => ({ id, seq: prev.seq + 1 }));
                      return;
                    }
                    setTopicId(id);
                    setSelectedPathTopicId(id);
                    setSubjectStageOpen(true);
                  }}
                  play={play}
                />
              </DewCard>
            ) : null}

            {pathLoading && !filteredPathTopics.length ? (
              <ActivityIndicator color={theme.brand} style={{ marginVertical: 20 }} />
            ) : courseScope.needsTopicMapping ? (
              <View style={styles.empty}>
                <Lock size={30} color="#B45309" />
                <Text style={styles.emptyTitle}>Khóa học này chưa có lộ trình luyện tập khả dụng.</Text>
                <Text style={[styles.muted, styles.center]}>
                  Chủ đề có thể chưa được gắn vào khóa học hoặc chưa có nội dung đã xuất bản. Vui lòng chọn khóa học khác hoặc liên hệ trung tâm.
                </Text>
              </View>
            ) : filteredPathTopics.length > 0 ? (
              <PathView
                freePortal
                stats={stats}
                dewClasses={dewVisibleClasses}
                onRefreshCourses={onRefreshCourses}
                topics={filteredPathTopics}
                lockedTopicIds={lockedTrialTopicIds}
                previewTopicId={previewLockedTopic.id}
                previewTopicSeq={previewLockedTopic.seq}
                onLockedTopicAction={handleLockedTrialTopicPress}
                activeTopicId={selectedPathTopicId || pathActiveTopicId}
                loading={pathLoading}
                error={pathError}
                canTestOut={pathCanTestOut}
                starting={starting}
                play={play}
                initialTopicId={selectedPathTopicId || initialTopicId}
                onTopicChange={setSelectedPathTopicId}
                onStartStep={onStartStep}
                onPathChanged={onPathChanged}
                onOpenUpgrade={onOpenUpgrade}
                continueVideo={continueVideo}
                onContinueVideoOpened={() => {
                  setContinueVideo(false);
                  onContinueVideoOpened?.();
                }}
                pendingResume={pendingResume}
                onResumeConsumed={onResumeConsumed}
                requestedLesson={requestedLesson}
                onRequestedLessonOpened={onRequestedLessonOpened}
                focusLessonSeq={focusLessonSeq}
                xpTotal={stats?.xpTotal ?? null}
                onBuyXp={onBuyXp}
                bleedEdge={false}
              />
            ) : (
              <View style={styles.empty}>
                <Mascot mood="thinking" size={72} />
                <Text style={styles.emptyTitle}>Trung tâm đang soạn lộ trình luyện tập.</Text>
                <Text style={[styles.muted, styles.center]}>Vui lòng quay lại sau nhé!</Text>
              </View>
            )}
            {!isWide ? (
              <>
                <SpacedReviewRow spaced={_spacedRepetition} starting={starting} onStart={_onStartSpacedReview} />
                {completedSubjects.length > 0 ? (
                  <PlacementEntryCard
                    dewdropStyle
                    compact
                    completedSubjectsCount={completedSubjects.length}
                    completedSubjectNames={completedSubjects.map((s) => s.name)}
                    placementResult={_placementResult}
                    onPress={_onOpenPlacement}
                  />
                ) : null}
              </>
            ) : null}
            {freePortal && !newLearnerBannerDismissed && !stats?.playedToday && (Number(stats?.streak) || 0) === 0 && (Number(stats?.xpTotal) || 0) <= 50 ? (
              <View style={styles.newLearnerBanner}>
                <GiaSuTinHoc24hMascotAvatar size={40} userId={user?.id} framed />
                <View style={styles.flex}>
                  <Text style={styles.newLearnerTitle}>
                    Chào bạn mới! Chọn nhịp học 5–10 phút và làm bài đầu tiên nhé
                  </Text>
                  <Text style={styles.newLearnerDesc}>
                    Hoàn thành 1 bài ngắn để mở khóa chuỗi Streak & rương nhiệm vụ hôm nay!
                  </Text>
                </View>
                <Pressable
                  onPress={() => setNewLearnerBannerDismissed(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng lời chào bạn mới"
                  style={styles.newLearnerCloseBtn}
                >
                  <X size={16} color="#64748B" />
                </Pressable>
              </View>
            ) : null}
          </View>

          {isWide ? (
            <View style={styles.dewMainRightCol}>
              <SpacedReviewRow spaced={_spacedRepetition} starting={starting} onStart={_onStartSpacedReview} />
              {completedSubjects.length > 0 ? (
                <PlacementEntryCard
                  dewdropStyle
                  completedSubjectsCount={completedSubjects.length}
                  completedSubjectNames={completedSubjects.map((s) => s.name)}
                  placementResult={_placementResult}
                  onPress={_onOpenPlacement}
                />
              ) : null}
              <DailyPracticeGoalPanel
                stats={stats}
                dewdropStyle
                canSetGoal={hasCompletedFirstNode}
                onViewProgress={_onViewProgress}
              />
            </View>
          ) : null}
        </View>
      )}

      {freePortal ? (
        <StandardBottomSheet
          visible={toolSheet !== ''}
          onClose={() => setToolSheet('')}
          title={toolSheet === 'pace' ? 'Nhịp học và giờ nhắc' : 'Nhiệm vụ hôm nay'}
        >
          {toolSheet === 'pace' ? (
            <DewMicroGoalCard
              todayXp={Number(stats?.todayXp) || 0}
              playedToday={Boolean(stats?.playedToday)}
              streak={Number(stats?.streak) || 0}
              serverMicroGoalMinutes={stats?.microGoalMinutes ?? null}
              serverReminderEnabled={stats?.streakReminderEnabled ?? null}
            />
          ) : (
            <DuoDailyQuestsCard
              todayAnswers={Number(stats?.todayQuestions) || 0}
              todayVideos={Number(stats?.todayVideos) || 0}
              todayXp={Number(stats?.todayXp) || 0}
              claimedQuestIds={stats?.claimedDailyQuestIds}
              onOpenPractice={() => setToolSheet('')}
              isBrandStudent
              dewdropStyle
            />
          )}
        </StandardBottomSheet>
      ) : null}

      {certOpen ? (
        <DigitalCertificateModal
          visible={certOpen}
          onClose={() => setCertOpen(false)}
          studentName={studentName === 'bạn' ? 'Học viên GiaSuTinHoc24h' : studentName}
          studentCode={studentCode}
          studentId={studentId}
          courseId={activePathTopic?.topic?.id || topicId || 'dewskill'}
          courseTitle={activePathTopic?.topic?.name || selected?.name || topics[0]?.name || 'Lộ trình Tin học GiaSuTinHoc24h'}
          instructorName="GiaSuTinHoc24h"
          completionRate={activePathTopic?.totalUnits
            ? Math.min(100, Math.round(((activePathTopic.completedUnits || 0) / activePathTopic.totalUnits) * 100))
            : 0}
        />
      ) : null}
    </View>
  );
}

// ── Lộ trình ─────────────────────────────────────────────────────────────────
const STEP_LABELS: Partial<Record<DpStepKey, string>> = { learn: 'Dễ', practice: 'Vừa', challenge: 'Khó' };
const STEP_HINTS: Partial<Record<DpStepKey, string>> = {
  learn: 'Câu hỏi mức dễ - làm xong mới mở cấp Vừa',
  practice: 'Câu hỏi mức vừa - làm xong mới mở cấp Khó',
  challenge: 'Câu hỏi mức khó - qua cấp này để mở chủ đề tiếp theo',
};

const VIDEO_DIFF_META: Array<{ key: 'easy' | 'medium' | 'hard'; step: string; label: string }> = [
  { key: 'easy', step: 'learn', label: 'Dễ' },
  { key: 'medium', step: 'practice', label: 'Vừa' },
  { key: 'hard', step: 'challenge', label: 'Khó' },
];
const VIDEO_DEFAULT_ORDER: DpSectionKey[] = ['content', 'file', 'video', 'practice'];

function collectNodeVideos(unit: DpPathUnit, node: DpPathNode): DpPathVideo[] {
  const completedSet = new Set(unit.completedSections || []);
  const watchedSet = new Set(unit.watchedVideoIds || []);
  const nodeUnlocked = unit.state !== 'locked' && node.state !== 'locked';
  const isSectionOpen = (
    cfg: DpLevelSectionConfig | undefined,
    diffKey: 'easy' | 'medium' | 'hard',
    secKey: DpSectionKey,
    order: DpSectionKey[],
  ) => {
    const lock = cfg?.sectionLocks?.[secKey];
    if (lock === 'locked') return false;
    if (lock === 'unlocked') return true;
    if (unit.testedOut || cfg?.sequentialSections === false) return true;
    const idx = order.indexOf(secKey);
    if (idx <= 0) return idx === 0;
    return order.slice(0, idx).every((prev) => completedSet.has(`${node.key}:${diffKey}:${prev}`));
  };
  const isLevelDone = (diff: 'easy' | 'medium' | 'hard') => {
    const cfg = node.levelConfigs?.[diff];
    const hidden = new Set(cfg?.hiddenSections || []);
    const locks = cfg?.sectionLocks || {};
    const order = (Array.isArray(cfg?.sectionOrder) && cfg.sectionOrder.length ? cfg.sectionOrder : VIDEO_DEFAULT_ORDER)
      .filter((k) => !hidden.has(k) && locks[k] !== 'locked');
    return !order.length || order.every((secKey) => completedSet.has(`${node.key}:${diff}:${secKey}`));
  };
  const easyDone = isLevelDone('easy');
  const mediumDone = isLevelDone('medium');

  const items: DpPathVideo[] = [];
  const seenUrls = new Set<string>();
  const hasLevelConfigVideo = VIDEO_DIFF_META.some(
    (d) => Boolean(node.levelConfigs?.[d.key]?.video?.url || node.levelConfigs?.[d.key]?.practice?.video?.url),
  );

  for (const d of VIDEO_DIFF_META) {
    const cfg = node.levelConfigs?.[d.key];
    if (!cfg) continue;
    const hidden = new Set(cfg.hiddenSections || []);
    const locks = cfg.sectionLocks || {};
    const diffUnlocked = Boolean(unit.testedOut) || d.key === 'easy'
      || (d.key === 'medium' && easyDone)
      || (d.key === 'hard' && easyDone && mediumDone);
    const order = (Array.isArray(cfg.sectionOrder) && cfg.sectionOrder.length ? cfg.sectionOrder : VIDEO_DEFAULT_ORDER)
      .filter((k) => !hidden.has(k) && locks[k] !== 'locked');

    const vid = cfg.video;
    if (vid?.url && !hidden.has('video')) {
      const unlocked = nodeUnlocked && diffUnlocked && isSectionOpen(cfg, d.key, 'video', order);
      const id = `${node.key}:level:${d.key}`;
      const watched = unlocked && (completedSet.has(`${node.key}:${d.key}:video`) || watchedSet.has(id) || unit.state === 'completed');
      seenUrls.add(String(vid.url).trim());
      items.push({
        id,
        title: vid.title || `${node.label} (${d.label})`,
        url: unlocked ? vid.url : '',
        antiSeek: vid.antiSeek,
        checks: vid.checks,
        guide: vid.guide,
        stepLabel: d.label,
        state: !unlocked ? 'locked' : watched ? 'completed' : 'active',
      });
    }

    const pracVid = cfg.practice?.video;
    if (pracVid?.url && !hidden.has('practice')) {
      const unlocked = nodeUnlocked && diffUnlocked && isSectionOpen(cfg, d.key, 'practice', order);
      const id = `${node.key}:practice:${d.key}`;
      const watched = unlocked && (completedSet.has(`${node.key}:${d.key}:practice`) || watchedSet.has(id) || unit.state === 'completed');
      seenUrls.add(String(pracVid.url).trim());
      items.push({
        id,
        title: pracVid.title || `Video luyện tập · ${node.label} (${d.label})`,
        url: unlocked ? pracVid.url : '',
        antiSeek: pracVid.antiSeek,
        checks: pracVid.checks,
        guide: pracVid.guide,
        stepLabel: d.label,
        state: !unlocked ? 'locked' : watched ? 'completed' : 'active',
      });
    }
  }

  for (const level of node.levels || []) {
    const mappedDiff = VIDEO_DIFF_META.find((d) => d.step === level.key)?.key;
    if (hasLevelConfigVideo && (node.kind === 'study' || Boolean(mappedDiff && (node.levelConfigs?.[mappedDiff]?.video?.url || node.levelConfigs?.[mappedDiff]?.practice?.video?.url)))) {
      continue;
    }
    for (const video of level.videos || []) {
      if (!video?.id) continue;
      if (video.url && seenUrls.has(String(video.url).trim())) continue;
      const unlocked = nodeUnlocked && (Boolean(unit.testedOut) || level.state !== 'locked');
      items.push({
        ...video,
        state: !unlocked ? 'locked' : video.state,
        stepLabel: video.stepLabel || level.label || '',
      });
    }
  }
  return items;
}

/** Danh sách video của chặng (unit + từng cấp) để hiện & mở video. */
export function collectUnitVideos(unit: DpPathUnit): DpPathVideo[] {
  const items: DpPathVideo[] = [];
  const seen = new Set<string>();
  const push = (video?: DpPathVideo) => {
    if (!video?.id || seen.has(video.id)) return;
    seen.add(video.id);
    items.push(video);
  };
  for (const video of unit.videos || []) push(video);
  for (const node of unit.pathNodes || []) {
    for (const video of collectNodeVideos(unit, node)) {
      push(video);
    }
  }
  return items;
}

/**
 * Video tiếp theo chuẩn theo tiến độ học viên:
 * "Luyện tập tới đâu xem video tới đó"
 * 1. Xác định chặng (Unit) đang học dở (next.unitId hoặc state === 'active' hoặc chặng mở cuối cùng).
 * 2. Trong chặng đó:
 *    - Nếu có node đang luyện (next.nodeKey): ưu tiên video của node đó.
 *    - Tìm video chưa xem trong chặng.
 *    - Nếu đã xem hết video chặng này: phát video chính của chặng đang luyện để ôn bài (không nhảy về chặng 1).
 * 3. Nếu chặng hiện tại không có video: lùi về các chặng trước đã mở có video gần nhất (tuyệt đối không nhảy tới chặng bị khóa).
 */
export function continueStageTarget(topic?: DpTopicPath | null): { topicId: string; unit: DpPathUnit; videoId: string } | null {
  const units = topic?.units || [];
  if (!units.length) return null;
  const nextId = topic?.next?.unitId || '';
  const nextNodeKey = topic?.next?.nodeKey || '';

  let targetUnitIndex = -1;
  if (nextId) {
    targetUnitIndex = units.findIndex((u) => u.id === nextId);
  }
  if (targetUnitIndex < 0) {
    targetUnitIndex = units.findIndex((u) => u.state === 'active');
  }
  if (targetUnitIndex < 0) {
    for (let i = units.length - 1; i >= 0; i--) {
      if (units[i].state !== 'locked') {
        targetUnitIndex = i;
        break;
      }
    }
  }
  if (targetUnitIndex < 0) targetUnitIndex = 0;

  const resolveUnitVideo = (unit: DpPathUnit, preferNodeKey = '') => {
    if (!unit || unit.state === 'locked') return null;

    if (Array.isArray(unit.pathNodes)) {
      const activeNode = (preferNodeKey && unit.pathNodes.find((n) => n.key === preferNodeKey))
        || unit.pathNodes.find((n) => n.state === 'active');
      if (activeNode) {
        const nodeVideos = collectNodeVideos(unit, activeNode);
        const pendingInNode = nodeVideos.find((v) => v.state !== 'completed' && v.state !== 'locked');
        if (pendingInNode) return { unit, videoId: pendingInNode.id };
        const unlockedInNode = nodeVideos.find((v) => v.state !== 'locked');
        if (unlockedInNode) return { unit, videoId: unlockedInNode.id };
      }
    }

    const videos = collectUnitVideos(unit);
    const pending = videos.find((v) => v.state !== 'completed' && v.state !== 'locked');
    if (pending) return { unit, videoId: pending.id };
    if (unit.lesson) return { unit, videoId: '' };
    const firstUnlocked = videos.find((v) => v.state !== 'locked');
    if (firstUnlocked) return { unit, videoId: firstUnlocked.id };
    return null;
  };

  const activeUnit = units[targetUnitIndex];
  const directMatch = resolveUnitVideo(activeUnit, nextNodeKey);
  if (directMatch) {
    return { topicId: topic?.topic?.id || '', unit: directMatch.unit, videoId: directMatch.videoId };
  }

  for (let i = targetUnitIndex - 1; i >= 0; i--) {
    const prevMatch = resolveUnitVideo(units[i]);
    if (prevMatch) {
      return { topicId: topic?.topic?.id || '', unit: prevMatch.unit, videoId: prevMatch.videoId };
    }
  }

  for (let i = targetUnitIndex + 1; i < units.length; i++) {
    if (units[i].state === 'locked') break;
    const nextMatch = resolveUnitVideo(units[i]);
    if (nextMatch) {
      return { topicId: topic?.topic?.id || '', unit: nextMatch.unit, videoId: nextMatch.videoId };
    }
  }

  return null;
}

function buildUnitPathItems(unit: DpPathUnit) {
  return (unit.pathNodes || []).map((node) => ({
    kind: 'hub' as const,
    key: `hub-${node.key}`,
    node,
    state: node.state,
  }));
}
const NODE_ICONS: Record<string, LucideIcon> = { book: BookOpen, dumbbell: Dumbbell, flame: Flame, crown: Crown };
const STEP_ICONS: Record<DpStepKey, LucideIcon> = { learn: BookOpen, practice: Dumbbell, challenge: Flame, checkpoint: Trophy };
const NODE_LANE_WIDTH = 420;
type PopoverState = { unitId: string; nodeKey?: string; stepKey?: DpStepKey; testOut: boolean };

const maxXpFor = (step: DpPathStep) => 10 * (DP_DIFFICULTIES.find((d) => d.id === (step.difficulty || 'medium'))?.xp || 15);

function ProgressRing({
  size,
  progress = 0,
  progressColor,
  segments,
  dimmed = false,
}: {
  size: number;
  progress?: number;
  progressColor: string;
  segments?: boolean[];
  dimmed?: boolean;
}) {
  const stroke = PATH_HUB_PROGRESS_RING.stroke;
  const half = size / 2;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  if (Array.isArray(segments) && segments.length > 0) {
    const angles = PATH_HUB_PROGRESS_RING.segmentAngles;
    const arcLen = circumference * (PATH_HUB_PROGRESS_RING.segmentSweepDeg / 360);
    return (
      <Svg width={size} height={size} style={[styles.ring, dimmed && { opacity: 0.55 }]} pointerEvents="none">
        {angles.map((startDeg, idx) => {
          const done = Boolean(segments[idx]);
          return (
            <SvgCircle
              key={idx}
              cx={half}
              cy={half}
              r={radius}
              fill="none"
              stroke={done ? progressColor : PATH_HUB_PROGRESS_RING.track}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${arcLen} ${circumference}`}
              transform={`rotate(${startDeg} ${half} ${half})`}
            />
          );
        })}
      </Svg>
    );
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const visibleArc = clamped > 0 && clamped < 1 ? Math.max(clamped, 0.06) : clamped;
  return (
    <Svg width={size} height={size} style={[styles.ring, dimmed && { opacity: 0.55 }]} pointerEvents="none">
      <SvgCircle cx={half} cy={half} r={radius} fill="none" stroke={PATH_HUB_PROGRESS_RING.track} strokeWidth={stroke} />
      <SvgCircle
        cx={half}
        cy={half}
        r={radius}
        fill="none"
        stroke={progressColor}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={circumference * (1 - visibleArc)}
        transform={`rotate(-90 ${half} ${half})`}
      />
    </Svg>
  );
}

function StepNode({ step, isNext, unitProgress, color, selected, onPress }: {
  step: DpPathStep;
  isNext: boolean;
  unitProgress: number;
  color: { from: string; to: string };
  selected: boolean;
  onPress: () => void;
}) {
  const locked = step.state === 'locked';
  const big = false;
  const size = big ? 74 : 66;
  const box = size + 24;
  const Icon = locked ? Lock : step.state === 'completed' && !big ? Check : STEP_ICONS[step.key];
  const isFocused = useSafeIsFocused();
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isFocused || !isNext || selected) {
      bob.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(bob, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [bob, isFocused, isNext, selected]);
  return (
    <View style={styles.nodeWrap}>
      {isNext && !selected ? (
        <Animated.Text style={[styles.nodeBubble, { color: color.to, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }] }]}>
          BẮT ĐẦU
        </Animated.Text>
      ) : null
      }
      <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
        {isNext ? (
          <ProgressRing
            size={box}
            progress={unitProgress}
            progressColor={PATH_HUB_PROGRESS_RING.progressActive}
          />
        ) : null}
        <Pressable
          onPress={onPress}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel={`${step.label}${locked ? ' (đang khóa)' : ''}`}
          accessibilityState={{ expanded: selected, disabled: locked }}
          style={({ pressed }) => [
            styles.node,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: locked ? '#E2E8F0' : color.from,
              borderWidth: 2,
              borderColor: locked ? '#CBD5E1' : 'rgba(255,255,255,0.45)',
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          <Icon size={big ? 30 : 26} color={locked ? '#9CA3AF' : '#FFFFFF'} strokeWidth={2.8} />
          {step.state === 'completed' && big ? <View style={styles.nodeCrown}><Crown size={20} color="#F59E0B" fill="#FCD34D" /></View> : null}
        </Pressable>
      </View >
      <Text style={[styles.nodeLabel, locked && { color: '#64748B' }]}>{STEP_LABELS[step.key] || step.label}</Text>
    </View >
  );
}

/** Nút video của chặng (🎬) - bấm mở popup trình phát Thắng Tin Học. */
function VideoNode({ video, color, onPress }: { video: DpPathVideo; color: { from: string; to: string }; onPress: () => void }) {
  const locked = video.state === 'locked';
  return (
    <View style={styles.nodeWrap}>
      <View style={{ width: 90, height: 90, alignItems: 'center', justifyContent: 'center' }}>
        <Pressable
          onPress={onPress}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel={`Video: ${video.title}${locked ? ' (đang khóa)' : ''}`}
          style={({ pressed }) => [
            styles.node,
            {
              width: 68,
              height: 68,
              borderRadius: 34,
              backgroundColor: locked ? '#E2E8F0' : color.from,
              borderWidth: 2,
              borderColor: locked ? '#CBD5E1' : 'rgba(255,255,255,0.45)',
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          {locked ? <Lock size={24} color="#9CA3AF" strokeWidth={2} /> : <VideoIcon size={26} color="#FFFFFF" strokeWidth={2} />}
          {video.state === 'completed' ? (
            <View style={styles.videoWatchedBadge}><Check size={12} color="#FFFFFF" strokeWidth={3.5} /></View>
          ) : null}
        </Pressable>
      </View>
      <Text numberOfLines={1} style={[styles.nodeLabel, styles.videoLabel, locked && { color: '#64748B' }]}>{video.title}</Text>
    </View>
  );
}

/** Một nút trên lộ trình - nút tròn 3D + đường vòng 3 nấc + bubble Bắt đầu / Tiếp tục. */
function PracticeHubNode({ node, color, isNext, selected, onPress, nodeIndex = 0, completedSections = [] }: {
  node: DpPathNode;
  color: { from: string; to: string };
  isNext: boolean;
  selected: boolean;
  onPress: () => void;
  nodeIndex?: number;
  completedSections?: string[];
}) {
  const locked = node.state === 'locked';
  const levelStates = pathHubLevelStates(node, completedSections);
  const doneLevels = levelStates.filter(Boolean).length;
  const size = PATH_HUB_DUO.buttonSize.mobile;
  const showRing = PATH_HUB_DUO.showProgressRing && !locked && (isNext || doneLevels > 0);
  const box = size + PATH_HUB_PROGRESS_RING.pad;
  const ringColor = doneLevels >= 3 ? PATH_HUB_PROGRESS_RING.progressDone : PATH_HUB_PROGRESS_RING.progressActive;
  const HubIcon = NODE_ICONS[node.icon] || Dumbbell;
  const mapLabel = pathNodeMapLabel(node);
  const startBubble = pathNodeStartBubbleLabel(node, completedSections);
  const isContinueBubble = startBubble === 'TIẾP TỤC';
  const badgeCorner = nodeIndex % 2 === 0 ? 'top-right' : 'top-left';
  return (
    <View style={[styles.hubRoot, styles.hubRootColumn, { width: box }]}>
      <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'visible' }}>
        {isNext && !selected ? (
          <View style={styles.pathStartBubbleMap}>
            <Text style={[styles.pathStartBubbleText, { color: isContinueBubble ? '#D97706' : '#16A34A' }]}>
              {startBubble}
            </Text>
            <View style={styles.pathStartBubblePointer} pointerEvents="none" />
          </View>
        ) : null}
        {showRing ? (
          <ProgressRing
            size={box}
            segments={levelStates}
            progressColor={ringColor}
          />
        ) : null}
        <Pressable
          onPress={onPress}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel={node.label}
          accessibilityState={{ expanded: selected, disabled: locked }}
          style={({ pressed }) => [
            styles.node,
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as never) : null,
            locked
              ? { backgroundColor: '#E5E7EB', borderWidth: 2, borderColor: '#CBD5E1' }
              : { backgroundColor: '#FBBF24', borderWidth: 2, borderColor: 'rgba(255,255,255,0.45)' },
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              transform: [{ scale: pressed ? 0.96 : 1 }],
              alignItems: 'center',
              justifyContent: 'center',
            },
          ]}
        >
          <HubIcon size={28} color={locked ? '#9CA3AF' : '#FFFFFF'} strokeWidth={PATH_HUB_DUO.iconStroke} />
          {/* Ngôi sao vàng đính góc trên phải nút */}
          {!locked && (
            <View style={{ position: 'absolute', top: -4, right: -2, zIndex: 10 }} pointerEvents="none">
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Path
                  d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
                  fill="#F59E0B"
                  stroke="#D97706"
                  strokeWidth={1.5}
                />
              </Svg>
            </View>
          )}
          {locked ? (
            <View
              style={[
                styles.pathHubLockBadge,
                badgeCorner === 'top-left' ? styles.nodeCrownLeft : styles.nodeCrownRight,
              ]}
            >
              <Lock size={12} color="#64748B" strokeWidth={2} />
            </View>
          ) : null}
        </Pressable>
      </View >
      <Text
        numberOfLines={2}
        style={[
          styles.pathNodeLabelBelow,
          { color: locked ? PATH_HUB_DUO.labelLockedColor : '#334155' },
          isNext && !selected ? styles.pathNodeLabelCurrentText : null,
        ]}
      >
        {mapLabel}
      </Text>
    </View >
  );
}

function LevelHubPopover({ node, color, starting, onClose, onStartStep }: {
  node: DpPathNode;
  color: { from: string; to: string };
  starting: boolean;
  onClose: () => void;
  onStartStep: (stepKey: DpStepKey, opts?: { review?: boolean }) => void;
}) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 120, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [pop]);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.quitBackdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 360 }}>
          <Animated.View style={[styles.hubModalCard, gradient(color.from, color.to), { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
            <Pressable onPress={onClose} style={styles.popoverClose} accessibilityRole="button" hitSlop={8} accessibilityLabel="Đóng">
              <X size={18} color="rgba(255,255,255,0.85)" />
            </Pressable>
            <Text style={styles.popoverTitle}>{node.label}</Text>
            <Text style={styles.popoverMeta}>Làm lần lượt 3 nấc - xong nấc trước mới mở nấc sau</Text>
            {(node.levels || []).map((step, index) => {
              const locked = step.state === 'locked';
              const done = step.state === 'completed';
              const Icon = STEP_ICONS[step.key];
              return (
                <View key={step.key} style={[styles.hubLevelRow, locked && styles.hubLevelRowLocked]}>
                  <View style={styles.hubLevelIcon}>
                    {done ? <Check size={16} color="#FFFFFF" /> : locked ? <Lock size={14} color="#FFFFFF" /> : <Icon size={16} color="#FFFFFF" />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.hubLevelTitle}>{`Nấc ${index + 1} · ${STEP_LABELS[step.key] || step.label}`}</Text>
                    <Text style={styles.hubLevelXp}>
                      {done
                        ? `Đã xong · Ôn lại (0 XP) · cần đúng ${step.passPercent}%`
                        : `Cần đúng ${step.passPercent}% · ${QUESTION_STAKE_XP} XP/câu`}
                    </Text>
                  </View>
                  {!locked ? (
                    <Pressable
                      onPress={() => onStartStep(step.key, { review: done })}
                      disabled={starting}
                      style={styles.hubLevelBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.hubLevelBtnText}>{starting ? '…' : done ? 'Ôn lại' : 'Làm'}</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Popover cho nút Học (Bài 1, Bài 2, Bài 3). */
function StudyHubPopover({ node, color, onClose, onOpenLesson }: {
  node: DpPathNode;
  color: { from: string; to: string };
  onClose: () => void;
  onOpenLesson: (step: DpPathStep) => void;
}) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 120, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [pop]);
  const levels = node.levels || [];
  const single = levels.length === 1 ? levels[0] : null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.quitBackdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 360 }}>
          <Animated.View style={[styles.hubModalCard, gradient(color.from, color.to), { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
            <Pressable onPress={onClose} style={styles.popoverClose} accessibilityRole="button" hitSlop={8} accessibilityLabel="Đóng">
              <X size={18} color="rgba(255,255,255,0.85)" />
            </Pressable>
            <Text style={styles.popoverTitle}>{node.label}</Text>
            <Text style={styles.popoverMeta}>Bài học lý thuyết, tài liệu & video bài giảng</Text>

            {single ? (
              <View style={{ gap: 8, marginTop: 8 }}>
                {single.content ? (
                  <View style={{ backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 12, padding: 10 }}>
                    <Text numberOfLines={3} style={{ color: '#FFFFFF', fontSize: 13, lineHeight: 18, fontWeight: '500' }}>
                      {single.content}
                    </Text>
                  </View>
                ) : null}

                {Boolean(single.fileUrl || single.videos?.[0]?.fileUrl) && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 }}>
                    <FileText size={14} color="#FDE68A" />
                    <Text numberOfLines={1} style={{ flex: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                      {single.fileName || single.videos?.[0]?.fileName || 'Tài liệu đính kèm'}
                    </Text>
                  </View>
                )}

                {Boolean(single.videos?.[0]?.url) && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
                    <PlayCircle size={14} color="#E2E8F0" />
                    <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '600' }}>
                      Video bài giảng {single.videos?.[0]?.checks?.length ? `(${single.videos[0].checks.length} câu hỏi)` : ''}
                    </Text>
                  </View>
                )}

                <Pressable
                  onPress={() => onOpenLesson(single)}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: 12,
                    paddingVertical: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 6,
                    marginTop: 4,
                  }}
                  accessibilityRole="button"
                >
                  <BookOpen size={16} color="#0F172A" />
                  <Text style={{ color: '#0F172A', fontSize: 14, fontWeight: '800' }}>
                    {single.state === 'completed' ? 'XEM LẠI BÀI HỌC' : 'VÀO HỌC NGAY'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              levels.map((step, index) => {
                const locked = step.state === 'locked';
                const done = step.state === 'completed';
                return (
                  <View key={step.key} style={[styles.hubLevelRow, locked && styles.hubLevelRowLocked]}>
                    <View style={[styles.hubLevelIcon, done && { backgroundColor: '#22C55E' }]}>
                      {done ? <Check size={16} strokeWidth={3} color="#FFFFFF" /> : locked ? <Lock size={14} color="#FFFFFF" /> : <BookOpen size={16} color="#FFFFFF" />}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.hubLevelTitle}>{step.title && step.title !== node.label ? step.title : (step.label || `Bài ${index + 1}`)}</Text>
                      <Text numberOfLines={1} style={styles.hubLevelXp}>
                        {done ? 'Đã học' : [step.content && 'Lý thuyết', (step.fileUrl || step.fileName) && 'File', step.videos?.[0]?.url && 'Video'].filter(Boolean).join(' · ') || 'Sẵn sàng'}
                      </Text>
                    </View>
                    {!locked ? (
                      <Pressable onPress={() => onOpenLesson(step)} style={styles.hubLevelBtn} accessibilityRole="button">
                        <Text style={styles.hubLevelBtnText}>{done ? 'XEM LẠI' : 'HỌC'}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })
            )}
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

async function processScreenshot(asset: ImagePicker.ImagePickerAsset, onProgress?: (pct: number) => void): Promise<string> {
  if (Platform.OS === 'web') {
    return new Promise((resolve, reject) => {
      onProgress?.(20);
      const img = new (window as any).Image();
      img.onload = () => {
        onProgress?.(60);
        const scale = Math.min(1, 960 / Math.max(img.width, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không tạo được canvas'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onProgress?.(90);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Không đọc được hình ảnh'));
      img.src = asset.uri;
    });
  } else {
    onProgress?.(30);
    if (asset.base64) {
      onProgress?.(90);
      const mime = asset.mimeType || 'image/jpeg';
      return `data:${mime};base64,${asset.base64}`;
    }
    throw new Error('Không đọc được dữ liệu ảnh');
  }
}

/** Popup nội dung bài học (nút Học) + câu hỏi kiểm tra nhanh kết nối API. */
function PathLessonModal({ unit, step, color, play, onClose, onCompleted, onOpenVideo }: {
  unit: DpPathUnit;
  step: DpPathStep;
  color: { from: string; to: string };
  play: (s: GameSound) => void;
  onClose: () => void;
  onCompleted: () => void;
  onOpenVideo: (videoId: string) => void;
}) {
  const stepVideo = step.videos?.[0] || null;
  const checkBucketId = stepVideo?.id || `lesson-${step.key}`;
  const [syncedChecks, setSyncedChecks] = useState<any[] | null>(null);
  const [rememberedAnswers, setRememberedAnswers] = useState<Record<string, { reviewAnswer: string; reviewHint: string }>>({});
  const checks = useMemo(
    () => syncedChecks || stepVideo?.checks || [],
    [syncedChecks, stepVideo?.checks],
  );
  useEffect(() => { setSyncedChecks(null); }, [stepVideo?.id]);
  const lessonBodyContent = step.content || stepVideo?.content || '';
  const [passedKeys, setPassedKeys] = useState<Set<string>>(() => new Set());
  const [gate, setGate] = useState<any>(null);
  const gateRef = useRef<any>(null);
  const playerApiRef = useRef<VideoPlayerApi | null>(null);
  const lastTimeRef = useRef(0);
  const durationRef = useRef(0);
  const cheerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const passedRef = useRef<Set<string>>(passedKeys);
  useEffect(() => { passedRef.current = passedKeys; }, [passedKeys]);
  useEffect(() => () => {
    if (cheerTimerRef.current) clearTimeout(cheerTimerRef.current);
  }, []);

  const [picked, setPicked] = useState<number | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [checkHint, setCheckHint] = useState('');
  const [checkError, setCheckError] = useState('');
  const [checkBusy, setCheckBusy] = useState(false);
  const [missed, setMissed] = useState(false);
  const [cheer, setCheer] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [grading, setGrading] = useState(false);
  const [videoFullscreen, setVideoFullscreen] = useState(false);

  const initialWatched = Boolean(
    step.state === 'completed'
    || (stepVideo?.id && (unit.watchedVideoIds || []).includes(stepVideo.id)),
  );
  const [done, setDone] = useState(step.state === 'completed');
  const [watchedEnough, setWatchedEnough] = useState(initialWatched);
  const [finishing, setFinishing] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const rawUrl = stepVideo?.url || '';
  const url = playableVideoUrl(rawUrl) || (rawUrl.startsWith('/uploads/') ? rawUrl : '');
  const embedded = embeddedVideoUrl(rawUrl);
  const playable = Boolean(embedded || isDirectVideoUrl(rawUrl) || rawUrl.startsWith('/uploads/'));

  const syncStepVideoProgress = useCallback(() => {
    if (!unit.id) return () => { };
    let alive = true;
    dailyPracticeApi.unitVideos(unit.id)
      .then((res: any) => {
        if (!alive) return;
        const nextPassed = new Set<string>(Array.isArray(res?.passedCheckIds) ? res.passedCheckIds : []);
        const nextRemembered: Record<string, { reviewAnswer: string; reviewHint: string }> = {};
        if (stepVideo?.id && Array.isArray(res?.videos)) {
          const matched = res.videos.find((v: any) => v.id === stepVideo.id);
          if (matched) {
            const watchedOnServer = matched.state === 'completed';
            if (Array.isArray(matched.checks)) {
              setSyncedChecks(matched.checks);
              for (const c of matched.checks) {
                const cid = String(c._id || c.id || '');
                const fullKey = `${stepVideo.id}:${cid}`;
                if (watchedOnServer || c.passed || nextPassed.has(fullKey) || nextPassed.has(cid)) {
                  nextPassed.add(fullKey);
                  nextPassed.add(cid);
                  if (c.reviewAnswer || c.reviewHint) {
                    nextRemembered[fullKey] = {
                      reviewAnswer: c.reviewAnswer || '',
                      reviewHint: c.reviewHint || '',
                    };
                  }
                }
              }
            }
            setWatchedEnough(watchedOnServer);
            setDone(watchedOnServer);
          }
        }
        setPassedKeys(nextPassed);
        if (Object.keys(nextRemembered).length > 0) {
          setRememberedAnswers((prev) => ({ ...nextRemembered, ...prev }));
        }
      })
      .catch(() => { });
    return () => { alive = false; };
  }, [unit.id, stepVideo?.id]);

  useEffect(() => {
    const cancel = syncStepVideoProgress();
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') syncStepVideoProgress();
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
      const onForeground = () => {
        if (document.visibilityState !== 'hidden') syncStepVideoProgress();
      };
      window.addEventListener('focus', onForeground);
      document.addEventListener('visibilitychange', onForeground);
      return () => {
        cancel();
        appSub.remove();
        window.removeEventListener('focus', onForeground);
        document.removeEventListener('visibilitychange', onForeground);
      };
    }
    return () => {
      cancel();
      appSub.remove();
    };
  }, [syncStepVideoProgress]);

  const openGate = (next: any) => {
    if (!next || gateRef.current) return;
    playerApiRef.current?.pause?.();
    const at = Number(next.atSec) || 0;
    const now = Number(playerApiRef.current?.getCurrentTime?.() ?? lastTimeRef.current) || 0;
    if (now > at + 1.2) playerApiRef.current?.seekTo?.(at);
    gateRef.current = next;
    setGate(next);
    setPicked(null);
    setAnswerText('');
    setCheckHint('');
    setCheckError('');
    setMissed(false);
    setCheer(false);
    setUploadPct(null);
    setGrading(false);
  };

  const onTick = (time: number, totalDuration?: number) => {
    if (Number.isFinite(time) && time >= 0) lastTimeRef.current = time;
    if (typeof totalDuration === 'number' && Number.isFinite(totalDuration) && totalDuration > 0) {
      durationRef.current = totalDuration;
    }
    if (!stepVideo || !checks.length) return;
    if (gateRef.current) {
      playerApiRef.current?.pause?.();
      return;
    }
    const next = findTriggeredVideoCheck(
      checks.filter((check: any) => {
        const id = String(check._id || check.id || '');
        return !passedRef.current.has(`${stepVideo.id}:${id}`) && !passedRef.current.has(id);
      }),
      time,
    );
    if (next) openGate(next);
  };

  const closeGate = () => {
    if (cheerTimerRef.current) {
      clearTimeout(cheerTimerRef.current);
      cheerTimerRef.current = null;
    }
    gateRef.current = null;
    setGate(null);
    setCheer(false);
    setUploadPct(null);
    setGrading(false);
    playerApiRef.current?.play?.();
  };

  const finishPassedGate = (completedCheck: any, updatedPassed: Set<string>) => {
    const completedAtSec = Number(completedCheck?.atSec) || 0;
    gateRef.current = null;
    setGate(null);
    setCheer(false);
    setUploadPct(null);
    setGrading(false);
    const remaining = checks.filter((check: any) => {
      const id = String(check._id || check.id || '');
      return !updatedPassed.has(`${stepVideo?.id}:${id}`) && !updatedPassed.has(id);
    });
    const plan = resolveVideoCheckResumeTarget({
      checkAtSec: completedAtSec,
      currentTime: Number(playerApiRef.current?.getCurrentTime?.() ?? lastTimeRef.current) || 0,
      duration: durationRef.current,
      remainingPendingChecks: remaining,
    });
    if (plan.action === 'open_check' && plan.check) {
      openGate(plan.check);
      return;
    }
    if (typeof plan.seekToSec === 'number') {
      lastTimeRef.current = plan.seekToSec;
      playerApiRef.current?.seekTo?.(plan.seekToSec, { allowAdvance: true });
    }
    playerApiRef.current?.play?.();
  };

  const submitCheck = async (imageDataUrl?: string) => {
    if (!gate || !stepVideo || !unit.id || checkBusy) return;
    setCheckBusy(true);
    setCheckError('');
    try {
      const checkId = String(gate._id || gate.id || '');
      const checkIndex = checks.findIndex((c: any) => String(c._id || c.id || '') === checkId);
      const res = await dailyPracticeApi.answerVideoCheck(
        unit.id,
        stepVideo.id,
        Math.max(0, checkIndex),
        picked ?? 0,
        { text: answerText, checkId, imageDataUrl: imageDataUrl || '' },
      );
      if (res.correct) {
        const nextPassed = new Set(passedRef.current);
        const fullKey = `${stepVideo.id}:${checkId}`;
        nextPassed.add(fullKey);
        nextPassed.add(checkId);
        passedRef.current = nextPassed;
        setPassedKeys(nextPassed);
        if (res.reviewAnswer || res.reviewHint) {
          setRememberedAnswers((prev) => ({
            ...prev,
            [fullKey]: {
              reviewAnswer: res.reviewAnswer || '',
              reviewHint: res.reviewHint || '',
            },
          }));
        }
        setMissed(false);
        play('correct');
        setCheer(true);
        const passedGate = gate;
        if (cheerTimerRef.current) clearTimeout(cheerTimerRef.current);
        cheerTimerRef.current = setTimeout(() => {
          finishPassedGate(passedGate, nextPassed);
          onCompleted();
        }, 1200);
      } else if (res.needsReview) {
        setMissed(false);
        setCheckHint(res.hint || 'Chưa đủ ý để kết luận. Hãy viết rõ hơn, lần này không mất XP.');
      } else {
        setMissed(true);
        setPicked(null);
        setAnswerText('');
        setCheckHint(res.hint || (gate.kind === 'screen' ? 'AI chưa chấp nhận. Hãy tải đáp án mới.' : 'Chưa đúng ý. Thử lại nhé!'));
        play('wrong');
      }
    } catch (err) {
      setMissed(false);
      setCheckError(err instanceof Error ? err.message : 'Chưa gửi được câu trả lời');
    } finally {
      setCheckBusy(false);
    }
  };

  const pickAndSendScreenshot = async () => {
    if (checkBusy || uploadPct !== null) return;
    setMissed(false);
    setCheckError('');
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setCheckError('Cần cấp quyền truy cập ảnh để gửi bài.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.7,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setUploadPct(15);
      setGrading(false);
      const timer = setInterval(() => {
        setUploadPct((prev) => (prev !== null && prev < 85 ? prev + 12 : prev));
      }, 100);
      let dataUrl = '';
      try {
        dataUrl = await processScreenshot(asset);
      } finally {
        clearInterval(timer);
      }
      setUploadPct(100);
      setGrading(true);
      await submitCheck(dataUrl);
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Không tải được ảnh');
    } finally {
      setUploadPct(null);
      setGrading(false);
    }
  };

  const buyHint = async () => {
    if (!gate || !stepVideo || !unit.id || checkBusy) return;
    setCheckBusy(true);
    setCheckError('');
    try {
      const checkId = String(gate._id || gate.id || '');
      const checkIndex = checks.findIndex((c: any) => String(c._id || c.id || '') === checkId);
      const res = await dailyPracticeApi.buyVideoHint(unit.id, stepVideo.id, Math.max(0, checkIndex), checkId);
      setCheckHint(res.hint || gate.paidHint || gate.shortHint || 'Đọc kỹ lý thuyết nhé!');
      play('hint');
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Chưa lấy được gợi ý');
    } finally {
      setCheckBusy(false);
    }
  };

  const skipCheck = async () => {
    if (!gate || !stepVideo || !unit.id || checkBusy) return;
    setCheckBusy(true);
    setCheckError('');
    try {
      const checkId = String(gate._id || gate.id || '');
      const checkIndex = checks.findIndex((c: any) => String(c._id || c.id || '') === checkId);
      const res = await dailyPracticeApi.skipVideoCheck(unit.id, stepVideo.id, Math.max(0, checkIndex), checkId);
      const nextPassed = new Set(passedRef.current);
      const fullKey = `${stepVideo.id}:${checkId}`;
      nextPassed.add(fullKey);
      nextPassed.add(checkId);
      passedRef.current = nextPassed;
      setPassedKeys(nextPassed);
      if (res?.reviewAnswer || res?.reviewHint) {
        setRememberedAnswers((prev) => ({
          ...prev,
          [fullKey]: {
            reviewAnswer: res.reviewAnswer || '',
            reviewHint: res.reviewHint || '',
          },
        }));
      }
      setMissed(false);
      play('tap');
      finishPassedGate(gate, nextPassed);
      onCompleted();
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Chưa bỏ qua được câu hỏi');
    } finally {
      setCheckBusy(false);
    }
  };

  const pendingChecksCount = checks.filter((c: any) => {
    const id = String(c._id || c.id || '');
    return !passedKeys.has(`${stepVideo?.id}:${id}`) && !passedKeys.has(id);
  }).length;

  const canFinish = !finishing && !done && pendingChecksCount === 0 && (!stepVideo?.url || !playable || watchedEnough);

  const finishLesson = async () => {
    if (pendingChecksCount > 0) {
      setErrMsg('Hãy hoàn thành hết câu hỏi kiểm tra trong video trước.');
      return;
    }
    if (stepVideo?.url && playable && !watchedEnough && !done) {
      setErrMsg('Hãy xem đủ 70% thời lượng video trước khi đánh dấu đã học.');
      return;
    }
    setFinishing(true);
    setErrMsg('');
    try {
      if (stepVideo?.id) {
        await dailyPracticeApi.videoWatched(unit.id, stepVideo.id);
      }
      setWatchedEnough(true);
      setDone(true);
      play('tap');
      onCompleted();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Chưa lưu được tiến độ bài học.');
    } finally {
      setFinishing(false);
    }
  };

  const gateChoices: string[] = gate
    ? (Array.isArray(gate.choices) ? gate.choices : Array.isArray(gate.options) ? gate.options : [])
    : [];
  const lessonGateMissedText = gate && missed ? (() => {
    const penaltyNote = (done || watchedEnough) ? '' : ' (−5 XP)';
    if (gate.kind === 'screen') return `AI chưa chấp nhận${penaltyNote}. Hãy tải đáp án mới.`;
    return `Chưa đúng${penaltyNote}. Hãy ${gateChoices.length > 0 ? 'chọn lại' : 'nhập lại'} nhé!`;
  })() : '';
  const lessonGateFootNote = gate
    ? ((done || watchedEnough)
      ? 'Đang ôn lại (không cộng/trừ XP). Trả lời đúng để xem tiếp.'
      : `Đúng lần đầu +5 XP và xem tiếp. Sai mất 5 XP rồi ${gate.kind === 'screen' ? 'tải đáp án mới' : gateChoices.length > 0 ? 'chọn lại' : 'nhập lại'}.`)
    : '';
  const lessonCheckpointNode = gate ? (
    <VideoCheckpointQuizCard
      atSec={gate.atSec || 0}
      prompt={gate.prompt || ''}
      kind={gate.kind}
      choices={gateChoices}
      picked={picked}
      onSelectChoice={setPicked}
      answerText={answerText}
      onChangeText={setAnswerText}
      onSubmitText={() => {
        if (!checkBusy && answerText.trim()) void submitCheck();
      }}
      isReview={done || watchedEnough}
      xpReward={5}
      hintCostXp={Number(gate.hintCostXp || 0)}
      missed={missed}
      missedText={lessonGateMissedText}
      checkHint={checkHint}
      checkError={checkError}
      checkBusy={checkBusy}
      grading={grading}
      uploadPct={uploadPct}
      cheer={cheer}
      cheerTitle={(done || watchedEnough) ? 'Chính xác! Tiếp tục nào' : 'Chính xác! +5 XP'}
      cheerSubtitle="Đang tiếp tục video…"
      onSubmit={() => { void submitCheck(); }}
      onBuyHint={Number(gate.hintCostXp) > 0 ? () => { void buyHint(); } : undefined}
      skipCostXp={(done || watchedEnough) ? 0 : 15}
      onSkip={() => { void skipCheck(); }}
      onPickScreenshot={gate.kind === 'screen' ? () => { void pickAndSendScreenshot(); } : undefined}
      onDismiss={closeGate}
      footNote={lessonGateFootNote}
      compactOverlay={videoFullscreen}
    />
  ) : null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.quitBackdrop}>
        <View style={[styles.quitCard, { maxWidth: 560, maxHeight: '92%', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(22, 163, 74, 0.22)' }]}>
          <View style={[styles.lessonModalHead, gradient(color.from, color.to)]}>
            <BookOpen size={20} color="#FFFFFF" />
            <View style={[styles.flex, { marginLeft: 10 }]}>
              <Text style={styles.lessonModalEyebrow}>{(step.label || 'Bài học').toUpperCase()}</Text>
              <Text numberOfLines={1} style={styles.lessonModalTitle}>{step.title || stepVideo?.title || step.label}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={styles.lessonModalClose} accessibilityRole="button">
              <X size={18} color="#FFFFFF" />
            </Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: spacing.md, gap: 12 }}>
            {lessonBodyContent ? (
              <View style={styles.lessonBodyBox}>
                {lessonBodyContent.split(/\n+/).filter(Boolean).map((line: string, idx: number) => (
                  <Text key={idx} style={styles.lessonBodyText}>{line.replace(/\*\*/g, '')}</Text>
                ))}
              </View>
            ) : (
              <View style={styles.lessonBodyBox}>
                <Text style={styles.lessonBodyText}>
                  {unit.description || `Nội dung trọng tâm của ${unit.title}. Hãy nắm vững lý thuyết trước khi sang các bài luyện tập trắc nghiệm.`}
                </Text>
              </View>
            )}

            {/* File tài liệu đính kèm */}
            {Boolean(step.fileUrl || stepVideo?.fileUrl) ? (
              <View style={styles.lessonFileCard}>
                <View style={styles.lessonFileIconWrap}>
                  <FileText size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.lessonFileSubtitle}>TÀI LIỆU ĐÍNH KÈM</Text>
                  <Text numberOfLines={1} style={styles.lessonFileName}>
                    {step.fileName || stepVideo?.fileName || 'Tài liệu bài học'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    const raw = step.fileUrl || stepVideo?.fileUrl || '';
                    const full = resolveMobileProtectedUrl(raw);
                    if (full) Linking.openURL(full);
                  }}
                  style={styles.lessonFileBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.lessonFileBtnText}>Mở file</Text>
                </Pressable>
              </View>
            ) : null}

            {stepVideo?.url && playable ? (
              <View style={styles.lessonVideoFrameWrap}>
                <VideoPlayerFrame
                  key={stepVideo.id}
                  videoUrl={resolveMobilePublicUrl(url)}
                  embeddedUrl={embedded}
                  title={stepVideo.title || step.title || step.label}
                  lessonId={`dp-lesson-${stepVideo.id}`}
                  antiSeekEnabled={!done && !watchedEnough && (stepVideo as { antiSeek?: boolean })?.antiSeek !== false}
                  done={done || watchedEnough}
                  brandedChrome
                  pausedCheckpointSec={gate && !cheer ? (gate.atSec || 0) : null}
                  onFullscreenChange={setVideoFullscreen}
                  playerApiRef={playerApiRef}
                  onProgress={(progress: VideoPlayerProgress) => onTick(progress.currentTime, progress.duration)}
                  onWatched={async () => {
                    setWatchedEnough(true);
                    if (stepVideo?.id) {
                      try {
                        await dailyPracticeApi.videoWatched(unit.id, stepVideo.id);
                        setDone(true);
                        onCompleted();
                      } catch (err) {
                        setErrMsg(err instanceof Error ? err.message : 'Chưa lưu được tiến độ xem video.');
                        return false;
                      }
                    }
                    return true;
                  }}
                />

                {lessonCheckpointNode && videoFullscreen ? (
                  <View style={styles.videoGateOverlay}>
                    <ScrollView contentContainerStyle={styles.videoGateOverlayScroll} keyboardShouldPersistTaps="handled">
                      {lessonCheckpointNode}
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            ) : null}

            {lessonCheckpointNode && !videoFullscreen ? lessonCheckpointNode : null}

            {(() => {
              const passedList = checks.filter((c: any) => {
                const cid = String(c._id || c.id || '');
                return done || Boolean(c.passed) || passedKeys.has(`${stepVideo?.id}:${cid}`) || passedKeys.has(cid);
              });
              if (!stepVideo?.url || !passedList.length) return null;
              return (
                <View style={{ padding: 12, borderRadius: 16, backgroundColor: '#F8FAFC', borderWidth: 1.5, borderColor: '#E2E8F0', gap: 8 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                      <CheckCircle2 size={14} color="#15803D" />
                      <Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '900', flexShrink: 1 }}>
                        {`Câu hỏi đã qua · Đáp án đã ghi nhớ (${passedList.length}/${checks.length})`}
                      </Text>
                    </View>
                    {pendingChecksCount === 0 ? (
                      <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#16A34A' }}>
                        <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>Đã đạt điều kiện</Text>
                      </View>
                    ) : null}
                  </View>
                  {passedList.map((c: any, idx: number) => {
                    const cid = String(c._id || c.id || idx);
                    const fullKey = `${stepVideo?.id}:${cid}`;
                    const mem = rememberedAnswers[fullKey];
                    const ans = mem?.reviewAnswer || c.reviewAnswer || '';
                    const hint = mem?.reviewHint || c.reviewHint || '';
                    return (
                      <View key={cid} style={{ padding: 10, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F1F5F9', gap: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#FEF3C7' }}>
                            <Text style={{ color: '#92400E', fontSize: 10, fontWeight: '900' }}>
                              {`Giây ${Math.max(0, Math.floor(Number(c.atSec) || 0))}`}
                            </Text>
                          </View>
                          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#DCFCE7' }}>
                            <Text style={{ color: '#15803D', fontSize: 10, fontWeight: '900' }}>Đã qua</Text>
                          </View>
                        </View>
                        <Text style={{ color: '#0F172A', fontSize: 12.5, fontWeight: '800' }}>{c.prompt}</Text>
                        <View style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#F8FAFC' }}>
                          <Text style={{ color: '#14532D', fontSize: 12, fontWeight: '700' }}>
                            <Text style={{ color: '#475569', fontWeight: '900' }}>Đáp án: </Text>
                            {ans || 'Đã hoàn thành'}
                          </Text>
                        </View>
                        {hint ? <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>{`Ghi chú: ${hint}`}</Text> : null}
                      </View>
                    );
                  })}
                </View>
              );
            })()}

            {stepVideo?.url && pendingChecksCount > 0 && !gate ? (
              <View style={styles.lessonPendingBanner}>
                <Lightbulb size={16} color="#B45309" />
                <Text style={styles.lessonPendingNote}>
                  {`Video có ${pendingChecksCount} mốc trắc nghiệm tương tác. Trả lời đúng từng mốc để tiếp tục!`}
                </Text>
              </View>
            ) : null}

            {errMsg ? <Text style={styles.errorInline}>{errMsg}</Text> : null}
          </ScrollView>
          <View style={[styles.lessonModalFoot, { gap: 10, padding: spacing.md }]}>
            <View style={styles.flex}>
              <DuoButton
                variant="secondary"
                size="md"
                fullWidth
                text="Đóng"
                onPress={onClose}
              />
            </View>
            <View style={styles.flex}>
              <DuoButton
                variant={done ? 'secondary' : 'primary'}
                size="md"
                fullWidth
                text={done ? 'Đã học xong' : 'Đánh dấu đã học'}
                icon={finishing ? undefined : <CheckCircle2 size={16} color={done ? '#16A34A' : '#FFFFFF'} />}
                loading={finishing}
                disabled={!canFinish}
                onPress={() => { void finishLesson(); }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Hình cúp đồ họa. Chưa xong thì xám mờ, hoàn thành thì vàng. */
function CupArtwork({ width, height, gold }: { width: number; height: number; gold: boolean }) {
  const cupUid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const cupBodyId = `finaleCupBody_${cupUid}`;
  const cupRimId = `finaleCupRim_${cupUid}`;
  const cupBaseId = `finaleCupBase_${cupUid}`;
  const tone = gold
    ? {
      hi: '#FFFBEB', mid: '#FDE68A', deep: '#F59E0B', ink: '#B45309',
      handle: '#D97706', handleEdge: '#92400E', handleLite: '#FBBF24', handleLiteEdge: '#F59E0B',
      stem: '#D97706', baseTop: '#B45309',
    }
    : {
      hi: '#F8FAFC', mid: '#CBD5E1', deep: '#64748B', ink: '#0F172A',
      handle: '#334155', handleEdge: '#1E293B', handleLite: '#94A3B8', handleLiteEdge: '#64748B',
      stem: '#475569', baseTop: '#334155',
    };
  return (
    <Svg width={width} height={height} viewBox="0 0 220 250">
      <Defs>
        <LinearGradient id={cupBodyId} x1="0.28" y1="0" x2="0.78" y2="1">
          <Stop offset="0" stopColor={tone.hi} />
          <Stop offset="0.3" stopColor={tone.mid} />
          <Stop offset="0.64" stopColor={tone.deep} />
          <Stop offset="1" stopColor={tone.ink} />
        </LinearGradient>
        <LinearGradient id={cupRimId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tone.hi} />
          <Stop offset="1" stopColor={tone.ink} />
        </LinearGradient>
        <LinearGradient id={cupBaseId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tone.mid} />
          <Stop offset="1" stopColor={tone.ink} />
        </LinearGradient>
      </Defs>
      <Ellipse cx="110" cy="232" rx="64" ry="9" fill={tone.ink} opacity={0.18} />
      <Path d="M58 78c-28 2-34 48-6 62 6-16 4-40 14-52-2-4-4-8-8-10z" fill={tone.handle} />
      <Path d="M162 78c28 2 34 48 6 62-6-16-4-40-14-52 2-4 4-8 8-10z" fill={tone.handleEdge} />
      <Path d="M66 64c-22 6-24 46 2 58 2-14 6-36 16-46-4-6-10-10-18-12z" fill={tone.handleLite} />
      <Path d="M154 64c22 6 24 46-2 58-2-14-6-36-16-46 4-6 10-10 18-12z" fill={tone.handleLiteEdge} />
      <Path d="M74 58c-2 0-8 78 16 108h40c24-30 18-108 16-108-8 10-20 16-36 16s-28-6-36-16z" fill={`url(#${cupBodyId})`} />
      <Ellipse cx="110" cy="58" rx="48" ry="16" fill={`url(#${cupRimId})`} />
      <Ellipse cx="110" cy="56" rx="34" ry="8" fill={tone.ink} opacity={0.42} />
      <Ellipse cx="90" cy="98" rx="14" ry="28" fill="#FFFFFF" opacity={0.62} />
      <Path d="M110 86l6.2 12.6 13.8 2-10 9.8 2.4 13.6L110 117.4 97.6 124l2.4-13.6-10-9.8 13.8-2z" fill={tone.hi} />
      <Path d="M110 92l3.4 7 7.6 1.1-5.5 5.4 1.3 7.5L110 109.2 103.2 113l1.3-7.5-5.5-5.4 7.6-1.1z" fill={tone.ink} />
      <Path d="M96 166h28l10 24H86z" fill={tone.stem} />
      <Ellipse cx="110" cy="196" rx="46" ry="12" fill={tone.ink} />
      <Ellipse cx="110" cy="190" rx="40" ry="9" fill={`url(#${cupBaseId})`} />
      <Ellipse cx="110" cy="214" rx="58" ry="13" fill={tone.ink} />
      <Ellipse cx="110" cy="208" rx="50" ry="10" fill={tone.baseTop} />
      <Ellipse cx="92" cy="204" rx="16" ry="4" fill="#FFFFFF" opacity={0.45} />
    </Svg>
  );
}

/** Cúp đồ họa mờ dưới rương chặng cuối. Hoàn thành thì phóng to và bắn pháo. */
function CourseFinaleCup({ courseDone, onPress }: {
  courseDone: boolean;
  onPress: () => void;
}) {
  const isFocused = useSafeIsFocused();
  const scale = useRef(new Animated.Value(courseDone ? 0.28 : 1)).current;
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (!courseDone || !isFocused) {
      scale.setValue(1);
      return undefined;
    }
    scale.setValue(0.28);
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 70, useNativeDriver: USE_NATIVE_DRIVER }).start();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') setBurst((n) => n + 1);
    }, 2600);
    return () => clearInterval(timer);
  }, [courseDone, isFocused, scale]);
  return (
    <Pressable
      onPress={onPress}
      style={styles.finaleGhost}
      accessibilityRole="button"
      accessibilityLabel="Cúp Vàng Vinh Danh cuối khóa"
    >
      <View style={[styles.finaleCupStage, !courseDone && { height: 204 }]}>
        {courseDone ? <Confetti key={burst} count={26} spread={140} /> : null}
        <Animated.View style={{ opacity: courseDone ? 1 : 0.3, transform: [{ scale }] }}>
          <CupArtwork gold={courseDone} width={courseDone ? 214 : 168} height={courseDone ? 244 : 192} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

function CourseTrophyCeremonyModal({ current, play, onClose }: {
  current: DpTopicPath;
  play: (s: GameSound) => void;
  onClose: () => void;
}) {
  const [burstKey, setBurstKey] = useState(0);
  const completedUnits = current.completedUnits || 0;
  const totalUnits = current.totalUnits || 0;
  const isCompleted = totalUnits > 0 && completedUnits >= totalUnits;
  const coursePct = isCompleted ? 100 : (totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0);

  useEffect(() => { play('win'); }, [play]);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.quitBackdrop}>
        <View style={[styles.quitCard, styles.finaleModalCard]}>
          <Confetti key={burstKey} count={34} spread={210} />
          <View style={styles.finaleBadge}>
            <Award size={14} color="#FEF3C7" />
            <Text style={styles.finaleBadgeText}>CHỨNG NHẬN CHINH PHỤC LỘ TRÌNH</Text>
          </View>
          <View style={styles.finaleStageRow}>
            <Mascot mood="graduate" size={82} />
            <View style={styles.finaleCupWrap}>
              <View style={styles.finaleCrownBadge}>
                <Crown size={20} color="#FFFFFF" fill="#FEF08A" />
              </View>
              <View style={styles.finaleCupCircle}>
                <Trophy size={52} color="#FFFFFF" />
              </View>
              <View style={styles.finaleStarsRow}>
                {[0, 1, 2].map((i) => <Star key={i} size={16} color="#F59E0B" fill="#FBBF24" />)}
              </View>
            </View>
            <Mascot mood="celebrate" size={82} />
          </View>
          <Text style={styles.finaleDoneTitle}>
            {isCompleted ? 'CHÚC MỪNG HOÀN THÀNH KHÓA HỌC!' : 'CÚP VÀNG VINH DANH CUỐI KHÓA'}
          </Text>
          <Text style={styles.finaleModalTopic}>{formatFriendlySubjectName(current.topic.name)}</Text>
          <Text style={styles.finaleDoneSub}>
            {isCompleted
              ? `Bạn đã kiên trì vượt qua toàn bộ ${totalUnits}/${totalUnits} chủ đề học và thử thách. Chiếc Cúp Vàng này là minh chứng cho nỗ lực tuyệt vời của bạn!`
              : `Hoàn thành đủ ${totalUnits} chủ đề để thắp sáng Cúp Vàng Vinh Danh (${completedUnits}/${totalUnits} chủ đề)!`}
          </Text>
          <View style={styles.finaleStatsRow}>
            <View style={styles.finaleStatBox}>
              <Text style={styles.finaleStatVal}>{`${coursePct}%`}</Text>
              <Text style={styles.finaleStatLbl}>Khóa học</Text>
            </View>
            <View style={styles.finaleStatBox}>
              <Text style={styles.finaleStatVal}>{`${completedUnits}/${totalUnits}`}</Text>
              <Text style={styles.finaleStatLbl}>Chủ đề đạt</Text>
            </View>
            <View style={styles.finaleStatBox}>
              <Text style={styles.finaleStatVal}>Cúp Vàng</Text>
              <Text style={styles.finaleStatLbl}>Danh hiệu</Text>
            </View>
          </View>
          <View style={{ width: '100%', marginTop: 8, flexDirection: 'row', gap: 10 }}>
            <View style={styles.flex}>
              <DuoButton
                variant="secondary"
                size="md"
                fullWidth
                text="Bắn pháo hoa"
                icon={<Sparkles size={16} color="#D97706" />}
                onPress={() => { play('win'); setBurstKey((k) => k + 1); }}
              />
            </View>
            <View style={styles.flex}>
              <DuoButton
                variant="gold"
                size="md"
                fullWidth
                text="Tuyệt vời!"
                icon={<Trophy size={16} color="#FFFFFF" />}
                onPress={onClose}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const PATH_NODE_ICONS: Record<string, LucideIcon> = { book: BookOpen, dumbbell: Dumbbell, flame: Flame, crown: Crown };
const PATH_LEVEL_LABELS: Record<string, string> = { learn: 'Dễ', practice: 'Vừa', challenge: 'Khó' };

function pathNodeStatusLabel(state: DpNodeState) {
  if (state === 'locked') return { text: 'Đang khóa', bg: '#F1F5F9', color: '#475569' };
  if (state === 'completed') return { text: 'Đã xong', bg: '#DCFCE7', color: '#15803D' };
  return { text: 'Đang mở', bg: '#FEF3C7', color: '#92400E' };
}

/** Tổng quan mốc trong chặng - từ đầu đến cuối, mở / khóa. */
function UnitStageRoadmapModal({
  unit,
  tone: _tone,
  play,
  onClose,
  onPickNode,
  onOpenVideo,
}: {
  unit: DpPathUnit;
  tone: { from: string; to: string };
  play: (s: GameSound) => void;
  onClose: () => void;
  onPickNode: (nodeKey: string) => void;
  onOpenVideo?: () => void;
}) {
  const nodes = useMemo(
    () => [...(unit.pathNodes || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [unit.pathNodes],
  );
  const resolvedNodes = useMemo(
    () =>
      nodes.map((node, index) => ({
        node,
        index,
        display: resolvePathNodeDisplay(unit, node, index, nodes.length, {
          lockedUnit: unit.state === 'locked',
        }),
      })),
    [nodes, unit],
  );
  const openCount = resolvedNodes.filter(({ display }) => display.effectiveState !== 'locked').length;
  const hasVideo = Boolean(unit.lesson) || collectUnitVideos(unit).length > 0;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.roadmapBackdrop} onPress={onClose}>
        <Pressable style={styles.roadmapSheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.roadmapHeader}>
            <View style={styles.roadmapHeaderIcon}>
              <Route size={20} color={brandScale[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.roadmapEyebrow}>{`Chủ đề ${unit.index} · Lộ trình bài học`}</Text>
              <Text style={styles.roadmapTitle}>{unit.title}</Text>
              <Text style={styles.roadmapSub}>{`${openCount}/${nodes.length} mốc đã mở · từ đầu đến cuối chủ đề`}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.roadmapClose} accessibilityRole="button" hitSlop={8} accessibilityLabel="Đóng">
              <X size={20} color="#475569" />
            </Pressable>
          </View>
          <ScrollView style={styles.roadmapScroll} contentContainerStyle={styles.roadmapScrollInner}>
            {resolvedNodes.map(({ node, index, display }) => {
              const locked = display.effectiveState === 'locked';
              const done = display.effectiveDone;
              const active = display.effectiveState === 'active';
              const Icon = PATH_NODE_ICONS[node.icon] || Dumbbell;
              const badge = pathNodeStatusLabel(display.effectiveState as DpNodeState);
              const levels = node.levels || [];
              const doneLv = levels.filter((l) => l.state === 'completed').length;
              const levelLine = levels.length
                ? `${doneLv}/${levels.length} cấp (${levels.map((l) => PATH_LEVEL_LABELS[l.key] || l.label).join(' · ')})`
                : '';
              const row = (
                <>
                  <View style={styles.roadmapNodeCol}>
                    <View
                      style={[
                        styles.roadmapNodeBadge,
                        locked && styles.roadmapNodeLocked,
                        done && styles.roadmapNodeDone,
                        active && styles.roadmapNodeActive,
                      ]}
                    >
                      {locked ? <Lock size={18} color="#94A3B8" /> : done ? <Check size={20} color="#FFFFFF" strokeWidth={3} /> : <Icon size={18} color={active ? '#C62828' : '#15803D'} />}
                    </View>
                    <Text style={styles.roadmapNodeIndex}>{index + 1}</Text>
                  </View>
                  <View style={{ flex: 1, paddingTop: 2 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.roadmapNodeTitle}>{display.displayLabel}</Text>
                      <View style={[styles.roadmapStatusPill, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.roadmapStatusText, { color: badge.color }]}>{badge.text}</Text>
                      </View>
                    </View>
                    {levelLine ? <Text style={styles.roadmapLevelLine}>{levelLine}</Text> : null}
                    {locked ? (
                      <Text style={styles.roadmapHint}>Hoàn thành mốc trước để mở khóa</Text>
                    ) : (
                      <View style={styles.roadmapGoRow}>
                        <Play size={12} color="#0F172A" fill="#0F172A" />
                        <Text style={styles.roadmapGoText}>Vào mốc này</Text>
                      </View>
                    )}
                  </View>
                </>
              );
              return locked ? (
                <View key={node.key} style={styles.roadmapRow}>{row}</View>
              ) : (
                <Pressable
                  key={node.key}
                  style={styles.roadmapRow}
                  onPress={() => { play('tap'); onPickNode(node.key); }}
                  accessibilityRole="button"
                >
                  {row}
                </Pressable>
              );
            })}
          </ScrollView>
          {hasVideo && onOpenVideo ? (
            <Pressable
              onPress={() => { play('tap'); onOpenVideo(); }}
              style={styles.roadmapVideoBtn}
              accessibilityRole="button"
            >
              <VideoIcon size={18} color="#334155" />
              <Text style={styles.roadmapVideoBtnText}>Video & hướng dẫn chủ đề</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Header chặng đồng bộ Web UnitStageHeader & giao diện tùy chỉnh Admin. */
function UnitStageHeader({
  unit,
  tone: _tone,
  locked,
  isNextUnit,
  doneSteps,
  totalSteps,
  progress,
  onOpenRoadmap,
  onStartUnit,
  onStageAction,
  onUpgrade,
  isStarted = false,
  isLockedExpanded = false,
  onTogglePreview,
  freePortal = false,
  attachedBottom = false,
}: {
  unit: DpPathUnit;
  tone: { from: string; to: string };
  locked: boolean;
  isNextUnit: boolean;
  doneSteps: number;
  totalSteps: number;
  progress: number;
  onOpenRoadmap: () => void;
  onStartUnit?: () => void;
  onStageAction?: () => void;
  onUpgrade?: () => void;
  isStarted?: boolean;
  isLockedExpanded?: boolean;
  onTogglePreview?: () => void;
  freePortal?: boolean;
  attachedBottom?: boolean;
}) {
  const { width: unitHeaderWidth } = useWindowDimensions();
  const { user: stageAuthUser } = useAuth();
  const companionMode = isNativeCompanionMode();
  const isWideStageHeader = unitHeaderWidth >= 640;
  const hasRoadmap = (unit.pathNodes || []).length > 0;
  const done = unit.state === 'completed';
  const activeAndStarted = !locked && (doneSteps > 0 || Boolean(isStarted));
  const isColored = done || activeAndStarted;
  const statusLabel = done
    ? 'Hoàn thành'
    : activeAndStarted
      ? 'Đang học'
      : locked && unit.requiresSubscription
        ? (companionMode ? 'Cần hỗ trợ truy cập' : 'Cần đăng ký gói')
        : locked && unit.adminLocked
          ? 'Đã khóa'
          : locked
            ? 'Chưa mở'
            : 'Chưa học';
  const subtitleText = locked && unit.adminLocked
    ? 'Bài học này đang được quản trị viên khóa'
    : locked && unit.requiresPreviousTopic
      ? `Hoàn thành ${unit.previousTopicName || 'chủ đề trước'} để mở khóa bài này`
      : unit.description || (locked
        ? (unit.requiresSubscription
          ? (companionMode
            ? 'Nếu bạn đã có quyền truy cập, hãy đồng bộ hoặc liên hệ hỗ trợ khóa học.'
            : 'Đăng ký gói để mở khóa toàn bộ bài học & thực hành')
          : 'Hoàn thành bài trước để mở khóa bài này')
        : '');

  const rawCtaLabel = unitStageCtaLabel(unit, { isNextUnit });
  const ctaLabel = (!locked && !done && !activeAndStarted && doneSteps === 0 && rawCtaLabel === 'Tiếp tục học')
    ? 'Bắt đầu học'
    : rawCtaLabel;
  const progressPct = totalSteps ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : Math.round(progress * 100);
  const _stageThemeRef = resolveStageBannerPalette(unit.bannerColor, { locked, done });
  void _stageThemeRef;
  const palette = resolveLessonCardPalette(unit, { locked, done, activeAndStarted });
  const mascotSpec = resolveUnitBannerMascot(unit);
  const statusPillBg = palette.pillBg;
  const statusPillBorder = palette.pillBorder;
  const statusPillText = palette.pillText;

  const bannerBody = (
    <View
      style={[
        styles.dewMobileStageHeroCard,
        isWideStageHeader && styles.dewStageDesktopCard,
        attachedBottom
          ? {
            borderWidth: 0,
            borderTopLeftRadius: 15,
            borderTopRightRadius: 15,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            backgroundColor: palette.from,
          }
          : { borderColor: palette.borderColor, borderRadius: 16, backgroundColor: palette.from },
      ]}
    >
      <DewGradientFill
        colors={[palette.from, palette.mid, palette.to]}
        direction="diagonal"
        borderRadius={attachedBottom ? 0 : 16}
      />

      <Pressable
        disabled={locked ? !onTogglePreview : (isColored || !onStartUnit)}
        onPress={locked && onTogglePreview ? onTogglePreview : (!locked && !isColored && onStartUnit ? onStartUnit : undefined)}
        accessibilityState={locked && onTogglePreview ? { expanded: isLockedExpanded } : undefined}
        style={styles.dewMobileHeroTopRow}
      >
        <View style={styles.dewStageMascotSlot}>
          <View
            style={[
              isWideStageHeader ? styles.dewStageMascotMedallion : styles.dewStageMascotMedallionSm,
              { backgroundColor: palette.glassBg, borderColor: palette.glassBorder, borderRadius: 13 },
            ]}
          >
            <GiaSuTinHoc24hMascotAvatar
              size={isWideStageHeader ? 36 : 32}
              mascotId={mascotSpec.mascotId}
              customUrl={mascotSpec.customUrl}
              userId={stageAuthUser?.id}
              framed
              style={locked ? { opacity: 0.65 } : undefined}
            />
            {locked ? (
              <View style={[styles.dewStageLockBadge, { backgroundColor: '#B45309', borderColor: '#FFFFFF' }]}>
                <Lock size={10} color="#FFFFFF" strokeWidth={2} />
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.dewMobileHeroTextCol}>
          <View style={[styles.dewStageHeaderTopMeta, { alignItems: 'flex-start' }]}>
            <Text
              numberOfLines={2}
              style={[
                isWideStageHeader ? styles.dewStageDesktopTitle : styles.dewMobileStageHeroTitle,
                { color: palette.textColor, flex: 1, fontSize: isWideStageHeader ? 16 : 15 },
              ]}
            >
              {formatUnitBannerTitle(unit)}
            </Text>
            <View
              style={[
                styles.dewUnitStatusBadge,
                { backgroundColor: statusPillBg, borderColor: statusPillBorder, flexShrink: 0, marginTop: 2 },
              ]}
            >
              <Text style={[styles.dewUnitStatusText, { color: statusPillText }]}>
                {statusLabel}
              </Text>
            </View>
          </View>
          {subtitleText ? (
            <Text
              numberOfLines={2}
              style={[
                isWideStageHeader ? styles.dewStageDesktopDesc : styles.dewMobileStageHeroDesc,
                { color: palette.subTextColor },
              ]}
            >
              {subtitleText}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {locked && unit.requiresSubscription && onUpgrade ? (
        <View style={{ alignItems: 'center' }}>
          <DewButton
            variant="gold"
            size="lg"
            label={companionMode ? 'Liên hệ hỗ trợ khóa học' : `Mở khóa Bài ${unit.index}`}
            icon={companionMode
              ? <Headphones size={16} color="#FFFFFF" />
              : <Crown size={16} color="#FFFFFF" />}
            onPress={onUpgrade}
            style={{ alignSelf: 'center', minHeight: 44 }}
          />
        </View>
      ) : null}

      <View style={styles.dewUnitHeaderFooter}>
        <View style={styles.dewUnitProgressGroup}>
          <View style={[styles.unitHeaderProgressTrack, { backgroundColor: palette.trackBg }]}>
            {progressPct > 0 ? (
              <View
                style={[
                  styles.unitHeaderProgressFill,
                  { backgroundColor: palette.progressFill, width: `${progressPct}%` },
                ]}
              />
            ) : null}
            <View
              pointerEvents="none"
              style={[
                styles.dewStageProgressDot,
                {
                  left: `${Math.max(0, Math.min(progressPct, 95))}%`,
                  backgroundColor: palette.progressDot,
                },
              ]}
            />
          </View>
          <Text style={[styles.unitHeaderProgressCount, { color: palette.countTextColor }]}>
            {`${doneSteps}/${totalSteps} bài · ${progressPct}%`}
          </Text>
        </View>

        <View style={styles.dewStageActionGroup}>
          {locked && onTogglePreview ? (
            <Pressable
              onPress={onTogglePreview}
              style={[
                styles.dewStagePreviewBtn,
                { backgroundColor: palette.guideBtnBg, borderColor: palette.guideBtnBorder },
              ]}
              accessibilityRole="button"
              accessibilityState={{ expanded: isLockedExpanded }}
              accessibilityLabel={isLockedExpanded ? 'Thu gọn xem trước chủ đề' : 'Xem trước nội dung chủ đề'}
            >
              <Text style={[styles.dewStagePreviewBtnText, { color: palette.guideIconColor }]}>
                {isLockedExpanded ? 'Thu gọn' : 'Xem trước'}
              </Text>
              {isLockedExpanded ? (
                <ChevronUp size={14} color={palette.guideIconColor} strokeWidth={2} />
              ) : (
                <ChevronDown size={14} color={palette.guideIconColor} strokeWidth={2} />
              )}
            </Pressable>
          ) : ctaLabel && onStageAction ? (
            <DewButton
              variant={freePortal ? 'white' : 'primary'}
              size="xs"
              label={ctaLabel}
              icon={<Play size={12} color={freePortal ? '#334155' : '#FFFFFF'} fill={freePortal ? '#334155' : '#FFFFFF'} />}
              onPress={onStageAction}
            />
          ) : null}
          {hasRoadmap && !freePortal ? (
            <Pressable
              onPress={onOpenRoadmap}
              style={[
                styles.dewUnitGuideBtn,
                { backgroundColor: palette.guideBtnBg, borderColor: palette.guideBtnBorder },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Lộ trình mốc trong chủ đề"
            >
              <BookOpen size={16} color={palette.guideIconColor} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );

  return (
    <View style={freePortal ? styles.dewUnitHeaderOuter : styles.unitHeaderOuter}>
      {/* Banner chặng đồng bộ Web */}
      {bannerBody}
    </View>
  );
}

/** Bảng bắt đầu bật ngay dưới nút (giống Duolingo / Web StepPopover). */
function StepPopover({ unit, step, testOut, canTestOut = true, color, starting, onClose, onStart, onUpgrade }: {
  unit: DpPathUnit;
  step: DpPathStep;
  testOut: boolean;
  canTestOut?: boolean;
  color: { from: string; to: string };
  starting: boolean;
  onClose: () => void;
  onStart: () => void;
  onUpgrade?: () => void;
}) {
  const order = unit.steps.findIndex((item) => item.key === step.key) + 1;
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 120, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [pop]);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.quitBackdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 360 }}>
          <Animated.View style={[styles.hubModalCard, gradient(color.from, color.to), { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>
            <Pressable onPress={onClose} style={styles.popoverClose} accessibilityRole="button" hitSlop={8} accessibilityLabel="Đóng">
              <X size={18} color="rgba(255,255,255,0.85)" />
            </Pressable>
            <Text style={styles.popoverTitle}>{testOut ? 'Kiểm tra vượt chủ đề' : step.label}</Text>
            <Text style={styles.popoverMeta}>
              {testOut ? `Chủ đề ${unit.index} · Đạt ${step.passPercent}% để vượt chủ đề` : `Bước ${order}/${unit.steps.length} · Cần đúng ${step.passPercent}%`}
            </Text>
            <Text style={styles.popoverHint}>
              {testOut
                ? (!canTestOut
                  ? (isNativeCompanionMode()
                    ? 'Hoàn thành các bài học trong chủ đề để mở khóa chủ đề tiếp theo.'
                    : 'Đặc quyền chỉ dành cho học viên mua khóa / gói Google Meet (+300 XP/ngày). Học viên miễn phí không thể thi vượt chủ đề.')
                  : `Đạt thì được ${TEST_OUT_XP} XP và vượt chủ đề. Không đạt hoặc thoát thì chưa hoàn lại ${TEST_OUT_XP} XP.`)
                : step.state === 'completed'
                  ? 'Ôn lại miễn phí: làm sai không trừ XP, thoát giữa chừng không mất XP.'
                  : `${QUESTION_STAKE_XP} XP/câu · Đạt % yêu cầu nhận +${QUESTION_STAKE_XP} XP/câu đúng (ôn lại không mất XP).`}
            </Text>
            {testOut && !canTestOut ? (
              isNativeCompanionMode() ? (
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.popoverButton, { transform: [{ translateY: pressed ? 3 : 0 }] }]}
                >
                  <Text style={[styles.popoverButtonText, { color: color.to }]}>Đã hiểu</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={onUpgrade}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.popoverButton, { backgroundColor: '#FBBF24', transform: [{ translateY: pressed ? 3 : 0 }] }]}
                >
                  <Crown size={16} color={fixedColor('#451A03')} />
                  <Text style={[styles.popoverButtonText, { color: fixedColor('#451A03') }]}>Nâng cấp gói để vượt</Text>
                </Pressable>
              )
            ) : (
              <Pressable
                onPress={onStart}
                disabled={starting}
                accessibilityRole="button"
                style={({ pressed }) => [styles.popoverButton, { transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: `0px ${pressed ? 1 : 4}px 0px rgba(15,23,42,0.18)` } as never]}
              >
                {starting ? <ActivityIndicator color={color.to} /> : <Play size={16} color={color.to} />}
                <Text style={[styles.popoverButtonText, { color: color.to }]}>
                  {step.state === 'completed' && !testOut
                    ? 'Ôn lại · Miễn phí XP'
                    : `Bắt đầu · ${testOut ? `${TEST_OUT_XP} XP` : `${QUESTION_STAKE_XP}/câu`}`}
                </Text>
              </Pressable>
            )}
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Bài đang mở của chặng: bài học thì vào bài, câu hỏi thì vào đúng nấc - đồng bộ Web PathView. */
function continuePracticeTarget(topic: DpTopicPath | null | undefined) {
  const next = topic?.next;
  if (!next?.unitId) return null;
  const unit = (topic?.units || []).find((item) => item.id === next.unitId);
  if (!unit || unit.state === 'locked') return null;
  const node = (unit.pathNodes || []).find((item) => item.key === next.nodeKey);
  const level = (node?.levels || []).find((item) => item.key === next.step)
    || (node?.levels || []).find((item) => item.state === 'active')
    || null;
  if (level?.state === 'locked') return null;
  return {
    topicId: topic?.topic?.id || '',
    unit,
    level,
    kind: level?.kind || next.kind || 'quiz',
    nodeKey: node?.key || next.nodeKey || 'study',
    step: level?.key || next.step || 'learn',
  };
}

const STARTED_UNITS_STORAGE_KEY = 'cms_started_path_units';

/** Lộ trình luyện tập: chủ đề → chặng → Học / Luyện / Thử thách / Kiểm tra chặng (mở khóa tuần tự). */
function PathView({
  topics,
  loading,
  error,
  canTestOut = true,
  starting,
  play,
  initialTopicId = '',
  activeTopicId = '',
  onTopicChange,
  onStartStep,
  onPathChanged,
  onOpenUpgrade,
  continueVideo = false,
  onContinueVideoOpened,
  pendingResume = null,
  onResumeConsumed,
  requestedLesson = null,
  onRequestedLessonOpened,
  focusLessonSeq = 0,
  xpTotal = null,
  onBuyXp,
  bleedEdge = true,
  freePortal = false,
  stats: _stats = null,
  dewClasses = [],
  onRefreshCourses,
  lockedTopicIds,
  previewTopicId = '',
  previewTopicSeq = 0,
  onLockedTopicAction,
}: {
  topics: DpTopicPath[];
  activeTopicId?: string;
  lockedTopicIds?: Set<string>;
  previewTopicId?: string;
  previewTopicSeq?: number;
  onLockedTopicAction?: (topicName: string) => void;
  loading: boolean;
  error: string;
  canTestOut?: boolean;
  starting: boolean;
  play: (s: GameSound) => void;
  initialTopicId?: string;
  onTopicChange?: (topicId: string) => void;
  onStartStep: (unitId: string, nodeKey: string, step: DpStepKey, testOut: boolean, opts?: { review?: boolean }) => void;
  onPathChanged: () => void;
  onOpenUpgrade?: () => void;
  continueVideo?: boolean;
  onContinueVideoOpened?: () => void;
  pendingResume?: PendingPathResume | null;
  onResumeConsumed?: () => void;
  requestedLesson?: { unit: DpPathUnit; level?: DpPathStep | null; nodeKey: string } | null;
  onRequestedLessonOpened?: () => void;
  focusLessonSeq?: number;
  xpTotal?: number | null;
  onBuyXp?: () => void;
  bleedEdge?: boolean;
  freePortal?: boolean;
  stats?: DpStats | null;
  dewClasses?: GiaSuTinHoc24hClassItem[];
  onRefreshCourses?: () => void;
}) {
  const { user } = useAuth();
  const { width: pathWindowWidth } = useWindowDimensions();
  const isNarrowMobilePath = pathWindowWidth < 720;
  const [expandedLockedIds, setExpandedLockedIds] = useState<Record<string, boolean>>({});
  const [expandedTopicIds, setExpandedTopicIds] = useState<Record<string, boolean>>({});
  const [topicId, setTopicId] = useState('');
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [upgradeModalCourse, setUpgradeModalCourse] = useState<GiaSuTinHoc24hClassItem | null>(null);
  const [videoOpen, setVideoOpen] = useState<{
    unit: DpPathUnit;
    videoId: string;
    nodeKey?: string;
    singleVideoOnly?: boolean;
    initialAtSec?: number;
  } | null>(null);
  const [roadmapOpen, setRoadmapOpen] = useState<DpPathUnit | null>(null);
  const [lessonOpen, setLessonOpen] = useState<{ unit: DpPathUnit; step: DpPathStep } | null>(null);
  const [milestoneOpen, setMilestoneOpen] = useState<{
    unitId: string;
    nodeKey: string;
    initialDifficulty?: DpDifficulty | null;
    initialSection?: DpSectionKey | null;
    initialAtSec?: number;
  } | null>(null);
  const [trophyCeremonyOpen, setTrophyCeremonyOpen] = useState(false);
  const [startedUnitIds, setStartedUnitIds] = useState<string[]>([]);
  const targetAppliedRef = useRef(false);
  const lastNotifiedTopicRef = useRef('');
  const lastSyncedPropTopicRef = useRef(activeTopicId);
  const onTopicChangeRef = useRef(onTopicChange);
  onTopicChangeRef.current = onTopicChange;

  useEffect(() => {
    AsyncStorage.getItem(STARTED_UNITS_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setStartedUnitIds(parsed.filter((v) => typeof v === 'string'));
      })
      .catch(() => { });
  }, []);

  const markUnitStarted = useCallback((unitId: string) => {
    if (!unitId) return;
    setStartedUnitIds((prev) => {
      if (prev.includes(unitId)) return prev;
      const next = [...prev, unitId];
      AsyncStorage.setItem(STARTED_UNITS_STORAGE_KEY, JSON.stringify(next)).catch(() => { });
      return next;
    });
  }, []);

  useEffect(() => {
    if (!requestedLesson?.unit || !requestedLesson?.level) return;
    const nodeKey = requestedLesson.nodeKey || 'study';
    markUnitStarted(requestedLesson.unit.id);
    setPopover(null);
    setMilestoneOpen({ unitId: requestedLesson.unit.id, nodeKey });
    onRequestedLessonOpened?.();
  }, [requestedLesson, markUnitStarted, onRequestedLessonOpened]);

  useEffect(() => {
    if (!continueVideo) {
      targetAppliedRef.current = false;
      return;
    }
    if (videoOpen || lessonOpen || targetAppliedRef.current) return;
    const currentTopic = topics.find((item) => item.topic.id === topicId);
    const currentTarget = currentTopic ? continueStageTarget(currentTopic) : null;
    const preferred = currentTarget
      ? currentTopic
      : (topics.find((item) => item.next && continueStageTarget(item))
        || topics.find((item) => continueStageTarget(item))
        || topics[0]);
    const target = currentTarget || (preferred ? continueStageTarget(preferred) : null);
    if (!preferred || !target) return;
    if (topicId !== preferred.topic.id) {
      setTopicId(preferred.topic.id);
      return;
    }
    targetAppliedRef.current = true;
    onContinueVideoOpened?.();
    if (freePortal) {
      const wsNodes = target.unit.pathNodes || [];
      const wsNode = wsNodes.find((n) => (n.kind === 'study' || n.icon === 'book' || n.icon === 'clipboard') && n.state === 'active')
        || wsNodes.find((n) => (n.kind === 'study' || n.icon === 'book' || n.icon === 'clipboard') && n.state !== 'locked')
        || wsNodes.find((n) => n.kind === 'study' || n.icon === 'book' || n.icon === 'clipboard');
      if (wsNode) {
        markUnitStarted(target.unit.id);
        setPopover(null);
        setMilestoneOpen({ unitId: target.unit.id, nodeKey: wsNode.key });
        return;
      }
    }
    setVideoOpen({ unit: target.unit, videoId: target.videoId });
  }, [continueVideo, freePortal, markUnitStarted, topics, topicId, videoOpen, lessonOpen, onContinueVideoOpened]);

  useEffect(() => {
    if (!pendingResume || !topics.length) return;
    const byTopic = pendingResume.topicId
      ? topics.find((item) => item.topic.id === pendingResume.topicId)
      : null;
    const byUnit = pendingResume.unitId
      ? topics.find((item) => item.units?.some((u) => u.id === pendingResume.unitId))
      : null;
    const targetTopic = byTopic
      || byUnit
      || pickActivePathTopic({ topics, activeTopicId }, initialTopicId, activeTopicId)
      || topics[0];
    if (!targetTopic) {
      onResumeConsumed?.();
      return;
    }
    if (topicId !== targetTopic.topic.id) {
      setTopicId(targetTopic.topic.id);
      return;
    }
    onResumeConsumed?.();
    setLessonOpen(null);
    setVideoOpen(null);
    setRoadmapOpen(null);
    setMilestoneOpen(null);
    setPopover(null);

    const targetUnit = (pendingResume.unitId
      && targetTopic.units.find((u) => u.id === pendingResume.unitId && u.state !== 'locked'))
      || (targetTopic.next?.unitId
        && targetTopic.units.find((u) => u.id === targetTopic.next?.unitId && u.state !== 'locked'))
      || targetTopic.units.find((u) => u.state === 'active')
      || targetTopic.units.find((u) => u.state !== 'locked');
    if (!targetUnit) return;

    const desiredNodeKey = pendingResume.nodeKey
      || (targetTopic.next?.unitId === targetUnit.id ? targetTopic.next?.nodeKey : '')
      || targetUnit.pathNodes?.find((n) => n.state === 'active')?.key
      || targetUnit.pathNodes?.[0]?.key
      || 'study';
    const targetNode = targetUnit.pathNodes?.find((n) => n.key === desiredNodeKey);
    const isWsNode = (n: DpPathNode | undefined) => Boolean(
      n && (n.kind === 'study' || n.icon === 'book' || (freePortal && n.icon === 'clipboard')),
    );
    const workspaceNode = isWsNode(targetNode)
      ? targetNode
      : freePortal
        ? (targetUnit.pathNodes?.find((n) => isWsNode(n) && n.state === 'active')
          || targetUnit.pathNodes?.find((n) => isWsNode(n) && n.state !== 'locked')
          || targetUnit.pathNodes?.find((n) => isWsNode(n)))
        : undefined;

    if (freePortal && workspaceNode) {
      const [rawDiff, rawSec] = String(pendingResume.sectionId || '').split(':');
      const initialDifficulty: DpDifficulty | null = (rawDiff === 'easy' || rawDiff === 'medium' || rawDiff === 'hard')
        ? rawDiff
        : null;
      const initialSection: DpSectionKey | null = (rawSec === 'content' || rawSec === 'file' || rawSec === 'video' || rawSec === 'practice')
        ? rawSec
        : null;
      markUnitStarted(targetUnit.id);
      setPopover(null);
      setVideoOpen(null);
      setMilestoneOpen({
        unitId: targetUnit.id,
        nodeKey: workspaceNode.key,
        initialDifficulty,
        initialSection,
        initialAtSec: pendingResume.atSec || 0,
      });
      return;
    }

    const wantsVideo = Boolean(
      pendingResume.watchStage
      || pendingResume.sectionId === 'video'
      || pendingResume.videoId,
    );
    if (wantsVideo) {
      const unitVideos = collectUnitVideos(targetUnit);
      const exactVideo = pendingResume.videoId
        ? unitVideos.find((v) => v.id === pendingResume.videoId && v.state !== 'locked')
        : null;
      const stageFallback = continueStageTarget(targetTopic);
      const resolvedUnit = exactVideo ? targetUnit : (stageFallback?.unit || targetUnit);
      const resolvedVideoId = exactVideo?.id
        || stageFallback?.videoId
        || unitVideos.find((v) => v.state !== 'completed' && v.state !== 'locked')?.id
        || unitVideos.find((v) => v.state !== 'locked')?.id
        || '';
      if (resolvedVideoId || resolvedUnit.lesson) {
        markUnitStarted(resolvedUnit.id);
        setPopover(null);
        setMilestoneOpen(null);
        setVideoOpen({
          unit: resolvedUnit,
          videoId: resolvedVideoId,
          nodeKey: pendingResume.nodeKey || '',
          initialAtSec: pendingResume.atSec || 0,
        });
        return;
      }
    }

    if (targetNode && (targetNode.kind === 'study' || targetNode.icon === 'book')) {
      const [rawDiff, rawSec] = String(pendingResume.sectionId || '').split(':');
      const initialDifficulty: DpDifficulty | null = (rawDiff === 'easy' || rawDiff === 'medium' || rawDiff === 'hard')
        ? rawDiff
        : null;
      const initialSection: DpSectionKey | null = (rawSec === 'content' || rawSec === 'file' || rawSec === 'video' || rawSec === 'practice')
        ? rawSec
        : null;
      markUnitStarted(targetUnit.id);
      setPopover(null);
      setMilestoneOpen({
        unitId: targetUnit.id,
        nodeKey: targetNode.key,
        initialDifficulty,
        initialSection,
        initialAtSec: pendingResume.atSec || 0,
      });
      return;
    }

    if (targetNode) {
      markUnitStarted(targetUnit.id);
      if (targetTopic.next?.unitId === targetUnit.id && targetTopic.next?.nodeKey === targetNode.key) {
        onStartStep(targetUnit.id, targetNode.key, targetTopic.next.step || 'learn', false);
        return;
      }
      setPopover({ unitId: targetUnit.id, nodeKey: targetNode.key, testOut: false });
      return;
    }

    openUnitStageAction(targetUnit, targetTopic.next?.unitId === targetUnit.id);
  }, [pendingResume, freePortal, topics, topicId, activeTopicId, initialTopicId, markUnitStarted, onResumeConsumed, onStartStep]);

  useEffect(() => {
    if (topicId && topics.some((item) => item.topic.id === topicId)) return;
    if (!topics.length) return;
    let cancelled = false;
    const userKey = String(user?.id || user?._id || '').trim();
    void (async () => {
      const savedId = await resolveSavedPathTopicId(userKey, activeTopicId);
      if (cancelled) return;
      const picked = pickActivePathTopic({ topics, activeTopicId }, initialTopicId, savedId);
      if (picked?.topic?.id) setTopicId(picked.topic.id);
    })();
    return () => { cancelled = true; };
  }, [topicId, topics, initialTopicId, activeTopicId, user?.id, user?._id]);

  useEffect(() => {
    if (!activeTopicId) return;
    const userKey = String(user?.id || user?._id || '').trim();
    void syncLastPathTopicFromServer(activeTopicId, userKey);
  }, [activeTopicId, user?.id, user?._id]);

  useEffect(() => {
    if (!activeTopicId) {
      lastSyncedPropTopicRef.current = '';
      return;
    }
    if (!topics.some((item) => item.topic.id === activeTopicId)) return;
    if (activeTopicId === lastSyncedPropTopicRef.current) return;
    lastSyncedPropTopicRef.current = activeTopicId;
    if (activeTopicId === lastNotifiedTopicRef.current) return;
    setTopicId((prev) => (prev === activeTopicId ? prev : activeTopicId));
    setPopover(null);
  }, [activeTopicId, topics]);

  useEffect(() => {
    if (!topicId) return;
    lastNotifiedTopicRef.current = topicId;
    onTopicChangeRef.current?.(topicId);
    const userKey = String(user?.id || user?._id || '').trim();
    void persistLastPathTopicId(topicId, userKey);
    setExpandedTopicIds((prev) => (prev[topicId] ? prev : { ...prev, [topicId]: true }));
  }, [topicId, user?.id, user?._id]);

  useEffect(() => {
    if (!previewTopicId || !previewTopicSeq) return;
    setExpandedTopicIds((prev) => ({ ...prev, [previewTopicId]: true }));
  }, [previewTopicId, previewTopicSeq]);

  useEffect(() => {
    if (error) setPopover(null);
  }, [error]);

  const current = topics.find((item) => item.topic.id === topicId) || null;
  const newlyUnlockedUnitId = useNewlyUnlockedUnit(current?.units || []);
  const newlyUnlockedUnit = useMemo(
    () => (newlyUnlockedUnitId ? current?.units?.find((u) => u.id === newlyUnlockedUnitId) || null : null),
    [current, newlyUnlockedUnitId],
  );
  const topicsRef = useRef(topics);
  const currentRef = useRef(current);
  topicsRef.current = topics;
  currentRef.current = current;

  useEffect(() => {
    if (!focusLessonSeq) return;
    const list = topicsRef.current || [];
    const topic = (currentRef.current?.next ? currentRef.current : list.find((item) => item.next)) || currentRef.current;
    const next = topic?.next;
    if (!topic || !next) return;
    if (next.unitId) markUnitStarted(next.unitId);
    if (topic.topic.id !== currentRef.current?.topic?.id) setTopicId(topic.topic.id);
    const targetKey = next.nodeKey || 'study';
    const targetUnit = (topic.units || []).find((u) => u.id === next.unitId);
    const targetNode = (targetUnit?.pathNodes || []).find((n) => n.key === targetKey);
    if (targetNode && (targetNode.kind === 'study' || targetNode.icon === 'book')) {
      setPopover(null);
      setMilestoneOpen({ unitId: next.unitId, nodeKey: targetKey });
    } else {
      setPopover({ unitId: next.unitId, nodeKey: targetKey, testOut: false });
    }
  }, [focusLessonSeq, markUnitStarted]);

  const topicThemes = useMemo(() => resolveTopicThemesForList(topics, lockedTopicIds), [topics, lockedTopicIds]);

  if (loading && !topics.length) return <ActivityIndicator color={theme.brand} />;
  if (!topics.length) {
    return (
      <View style={styles.gapMd}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.empty}>
          <Mascot mood="thinking" size={72} />
          <Text style={styles.emptyTitle}>Trung tâm đang soạn lộ trình luyện tập.</Text>
          <Text style={[styles.muted, styles.center]}>Vui lòng quay lại sau nhé!</Text>
        </View>
      </View>
    );
  }

  const triggerCourseUpgrade = (topicIdOverride?: string) => {
    const topicIdForUnit = topicIdOverride || current?.topic?.id;
    const matching = topicIdForUnit
      ? (dewClasses || []).find((c) => extractCourseTopicIds(c).includes(String(topicIdForUnit)))
      : undefined;
    const target = matching || (dewClasses || []).find((c) => c.accessLevel !== 'full') || (dewClasses || [])[0] || null;
    if (freePortal && target) {
      setUpgradeModalCourse(target);
      return;
    }
    onOpenUpgrade?.();
  };

  const toggleTopicExpanded = (tItem: DpTopicPath, topicLocked: boolean) => {
    play('tap');
    const id = tItem.topic.id;
    const willExpand = !expandedTopicIds[id];
    setExpandedTopicIds((prev) => ({ ...prev, [id]: willExpand }));
    if (!topicLocked && willExpand) {
      setTopicId(id);
    }
  };

  const isStudyFirstNode = (unit: DpPathUnit, nodeKey: string) => {
    const nodes = unit?.pathNodes || [];
    const idx = nodes.findIndex((n) => n.key === nodeKey);
    const node = idx >= 0 ? nodes[idx] : null;
    return Boolean(node && (idx === 0 || node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard'));
  };
  const toggleHub = (unit: DpPathUnit, nodeKey: string, topicIdOverride?: string) => {
    play('tap');
    if (unit?.id) markUnitStarted(unit.id);
    if (unit?.state === 'locked' && unit?.requiresSubscription) {
      triggerCourseUpgrade(topicIdOverride);
      return;
    }
    const node = unit.pathNodes?.find((n) => n.key === nodeKey);
    if (unit?.state !== 'locked' && node && node.state !== 'locked' && isStudyFirstNode(unit, nodeKey)) {
      setPopover(null);
      setMilestoneOpen({ unitId: unit.id, nodeKey });
      return;
    }
    setPopover((prev) => (prev && prev.unitId === unit.id && !prev.testOut && prev.nodeKey === nodeKey ? null : { unitId: unit.id, nodeKey, testOut: false }));
  };
  const openUnitStageAction = (unit: DpPathUnit, isNextUnit: boolean, ownerTopic?: DpTopicPath | null) => {
    play('tap');
    markUnitStarted(unit.id);
    if (unit?.state === 'locked' && unit?.requiresSubscription) {
      triggerCourseUpgrade(ownerTopic?.topic?.id);
      return;
    }
    const topicRef = ownerTopic || current;
    let nodeKey = 'study';
    if (unit.state === 'completed') {
      nodeKey = unit.pathNodes?.[0]?.key || 'study';
    } else if (isNextUnit && topicRef?.next?.unitId === unit.id && topicRef.next.nodeKey) {
      nodeKey = topicRef.next.nodeKey;
    } else {
      const active = unit.pathNodes?.find((n) => n.state === 'active');
      nodeKey = active?.key || unit.pathNodes?.[0]?.key || 'study';
    }
    const node = unit.pathNodes?.find((n) => n.key === nodeKey);
    if (unit.state !== 'locked' && node && node.state !== 'locked' && (node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard')) {
      setPopover(null);
      setMilestoneOpen({ unitId: unit.id, nodeKey });
      return;
    }
    setPopover({ unitId: unit.id, nodeKey, testOut: false });
  };

  const activeHubPopover = popover && !popover.testOut ? popover : null;
  const activePopoverMatch = activeHubPopover
    ? findUnitAndTopic(topics, activeHubPopover.unitId, lockedTopicIds)
    : null;
  const activePopoverUnit: DpPathUnit | null = activePopoverMatch?.unit || null;
  const activePopoverNode: DpPathNode | null = activePopoverUnit && activeHubPopover
    ? activePopoverUnit.pathNodes?.find((n: DpPathNode) => n.key === activeHubPopover.nodeKey) || null
    : null;
  const companionMode = isNativeCompanionMode();
  const allCourseDone = isEntireCourseCompleted(topics, lockedTopicIds);
  const showTopicAccordion = topics.length >= 1;
  const renderUnitList = (topicItem: DpTopicPath, topicLockReason: 'subscription' | 'admin' | 'sequential' | null) => (
    <View style={freePortal ? styles.dewPathTimelineWrap : [styles.pathTimelineWrap, !bleedEdge && styles.pathTimelineWrapBoxed]}>
      {topicItem.units.map((rawUnit, unitIdx) => {
        const unit = resolveDisplayUnitForTopic(rawUnit, topicLockReason);
        const locked = unit.state === 'locked';
        const doneSteps = unit.steps.filter((step) => step.state === 'completed').length;
        const totalSteps = unit.steps.length;
        const progress = totalSteps ? doneSteps / totalSteps : 0;
        const testOutStep = unit.pathNodes?.flatMap((n) => n.levels || []).find((level) => level.key === 'challenge')
          || unit.steps.find((step) => step.key === 'challenge');
        const testOutOpen = Boolean(popover?.unitId === unit.id && popover?.testOut);
        const isNextUnit = !topicLockReason && topicItem.next?.unitId === unit.id;
        const tone = unitColor(unit.index);
        const isLast = unitIdx === topicItem.units.length - 1;
        const pathItems = buildUnitPathItems(unit);
        const nextIdx = pathItems.findIndex((item) => (
          !topicLockReason
          && topicItem.next?.unitId === unit.id
          && (topicItem.next?.nodeKey ? topicItem.next?.nodeKey === item.node?.key : item.node?.key === 'study')
        ));
        const isLockedExpanded = Boolean(expandedLockedIds[unit.id]);
        const showMobileJourney = !freePortal || !locked || isLockedExpanded;
        const unitDone = unit.state === 'completed';
        const unitStarted = !locked && (doneSteps > 0 || startedUnitIds.includes(unit.id));
        const lessonPalette = resolveLessonCardPalette(unit, {
          locked,
          done: unitDone,
          activeAndStarted: unitStarted,
        });
        const renderUnitHeaderEl = (attach: boolean) => (
          <UnitStageHeader
            unit={unit}
            tone={tone}
            locked={locked}
            isNextUnit={isNextUnit}
            doneSteps={doneSteps}
            totalSteps={totalSteps}
            progress={progress}
            freePortal={freePortal}
            attachedBottom={attach}
            isStarted={startedUnitIds.includes(unit.id)}
            isLockedExpanded={isLockedExpanded}
            onTogglePreview={freePortal && locked ? () => {
              play('tap');
              setExpandedLockedIds((prev) => ({ ...prev, [unit.id]: !prev[unit.id] }));
            } : undefined}
            onStartUnit={() => openUnitStageAction(unit, isNextUnit, topicItem)}
            onOpenRoadmap={() => {
              if (freePortal) return;
              play('tap');
              setPopover(null);
              if (unit.requiresSubscription) {
                triggerCourseUpgrade(topicItem.topic.id);
                return;
              }
              setRoadmapOpen(unit);
            }}
            onStageAction={() => openUnitStageAction(unit, isNextUnit, topicItem)}
            onUpgrade={() => {
              play('tap');
              setPopover(null);
              triggerCourseUpgrade(topicItem.topic.id);
            }}
          />
        );
        return (
          <View key={unit.id} style={freePortal ? styles.dewUnitCard : [styles.pathUnitRow, !isLast && styles.pathUnitRowBorder]}>
            {!freePortal ? (
              <PathITBackdrop
                accentSoft={tone.soft}
                hideMap
                fullBleed
                topicCompletedUnits={topicItem.completedUnits}
                topicTotalUnits={topicItem.totalUnits}
                unitIndex={unitIdx}
                unitTotal={topicItem.units.length}
                unitState={unit.state}
              />
            ) : null}
            {freePortal && showMobileJourney ? (
              <View style={[styles.dewUnifiedLessonCard, { borderColor: lessonPalette.borderColor }]}>
                {renderUnitHeaderEl(true)}
                <View style={styles.dewLessonDividerRow}>
                  <View style={[styles.dewLessonDividerLine, { backgroundColor: lessonPalette.borderColor }]} />
                  <View style={[styles.dewLessonDividerDot, { backgroundColor: lessonPalette.progressDot }]} />
                  <View style={[styles.dewLessonDividerDiamond, { backgroundColor: lessonPalette.progressDot }]} />
                  <View style={[styles.dewLessonDividerDot, { backgroundColor: lessonPalette.progressDot }]} />
                  <View style={[styles.dewLessonDividerLine, { backgroundColor: lessonPalette.borderColor }]} />
                </View>
                <DewdropHorizontalJourney
                  unit={unit}
                  pathItems={pathItems}
                  nextIdx={nextIdx}
                  attachedTop
                  hubSelectedKey={popover && !popover.testOut && popover.unitId === unit.id ? (popover.nodeKey || '') : ''}
                  locked={locked}
                  onSelectNode={(nodeKey) => {
                    if (locked && unit.requiresSubscription) {
                      play('tap');
                      triggerCourseUpgrade(topicItem.topic.id);
                      return;
                    }
                    toggleHub(unit, nodeKey, topicItem.topic.id);
                  }}
                />
              </View>
            ) : (
              <>
                {renderUnitHeaderEl(false)}
                {testOutOpen && testOutStep ? (
                  <StepPopover
                    unit={unit}
                    step={testOutStep}
                    testOut
                    canTestOut={canTestOut}
                    color={{ from: '#64748B', to: '#334155' }}
                    starting={starting}
                    onClose={() => setPopover(null)}
                    onUpgrade={() => {
                      setPopover(null);
                      triggerCourseUpgrade(topicItem.topic.id);
                    }}
                    onStart={() => onStartStep(unit.id, 'study', 'challenge', true)}
                  />
                ) : null}
                {!freePortal ? (
                  <View style={styles.nodeSnakeWrap}>
                    <VietnamJourneyStage
                      pathItems={pathItems as never}
                      laneWidthPx={NODE_LANE_WIDTH}
                      nextIdx={nextIdx}
                      locked={locked}
                      mapProps={{
                        topicCompletedUnits: topicItem.completedUnits,
                        topicTotalUnits: topicItem.totalUnits,
                        unitIndex: unitIdx,
                        unitTotal: topicItem.units.length,
                        unitState: unit.state,
                      }}
                      renderNode={(item, { hubNext, index }) => {
                        const rawItem = item as unknown as { kind?: string; node: DpPathNode };
                        const hubSelected = rawItem.kind === 'hub' && popover && !popover.testOut && popover.unitId === unit.id && popover.nodeKey === rawItem.node.key;
                        const nodeTone = pathNodeColor(rawItem.node, index, { mapDuo: true });
                        return (
                          <View style={styles.nodeSlot}>
                            <PracticeHubNode
                              node={rawItem.node}
                              color={nodeTone}
                              isNext={hubNext}
                              selected={Boolean(hubSelected)}
                              nodeIndex={index}
                              completedSections={unit.completedSections}
                              onPress={() => toggleHub(unit, rawItem.node.key, topicItem.topic.id)}
                            />
                          </View>
                        );
                      }}
                    />
                  </View>
                ) : null}
              </>
            )}
            {(!freePortal || unit.state === 'completed') ? (
              <View style={styles.pathUnitFooter}>
                <UnitStageChest unit={unit} play={play} variant="chip" onClaimed={onPathChanged} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );

  return (
    <View style={styles.gapMd}>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {newlyUnlockedUnit ? <LevelUnlockBanner unit={newlyUnlockedUnit} /> : null}

      {showTopicAccordion ? (
        <View style={styles.gapMd}>
          {topics.map((topicItem, topicIdx) => {
            const topicLockReason = getTopicLockReason(topicItem, lockedTopicIds);
            const topicLocked = Boolean(topicLockReason);
            const topicDone = isTopicCompletedItem(topicItem, topicLocked);
            const isExpanded = Boolean(expandedTopicIds[topicItem.topic.id]);
            const isActiveTopic = !topicLocked && topicItem.topic.id === topicId;
            const prevExpanded = topicIdx > 0 && Boolean(expandedTopicIds[topics[topicIdx - 1].topic.id]);
            const topicPct = topicItem.totalUnits > 0
              ? Math.round(((topicItem.completedUnits || 0) / topicItem.totalUnits) * 100)
              : 0;
            const hasStartedUnit = !topicLocked && (topicItem.units || []).some(
              (u) => startedUnitIds.includes(u.id) || (u.steps || []).some((s) => s.state === 'completed'),
            );
            const showInProgress = !topicLocked && !topicDone && (isActiveTopic || hasStartedUnit);
            const topicTheme = topicThemes[topicIdx];
            const heroPalette = topicTheme.hero;
            const shell = topicTheme.shell;
            const topicMascot = resolveUnitBannerMascot(topicItem.units?.[0]);
            const sparkleColor = heroPalette.isLightBg ? '#D97706' : '#FACC15';
            const pillBg = topicDone
              ? 'rgba(34, 197, 94, 0.2)'
              : showInProgress
                ? 'rgba(255, 255, 255, 0.16)'
                : heroPalette.pillBg;
            const pillBorder = topicDone
              ? 'rgba(74, 222, 128, 0.45)'
              : showInProgress
                ? heroPalette.progressDot
                : heroPalette.pillBorder;
            const pillTextColor = topicDone
              ? '#86EFAC'
              : showInProgress
                ? '#FFFFFF'
                : heroPalette.pillText;
            const pillLabel = topicLockReason === 'sequential'
              ? 'Chưa mở'
              : topicLockReason
                ? 'Đã khóa'
                : topicDone
                  ? 'Hoàn thành'
                  : showInProgress
                    ? 'Đang học'
                    : 'Đã sẵn sàng';
            const subtitle = String(topicItem.topic.description || '').trim()
              || (topicLockReason === 'sequential'
                ? `Hoàn thành ${topicItem.topic.previousTopicName || 'chủ đề trước'} để mở khóa`
                : topicLockReason === 'admin'
                  ? 'Chủ đề này đang được quản trị viên khóa'
                  : topicLocked
                    ? 'Bấm để xem danh sách bài trong chủ đề này'
                    : '');

            return (
              <View key={topicItem.topic.id} style={styles.dewTopicAccordionSection}>
                {prevExpanded ? (
                  <View style={styles.dewTopicNextDivider}>
                    <View style={styles.dewTopicNextLine} />
                    <View
                      style={[
                        styles.dewTopicNextPill,
                        topicLockReason === 'sequential'
                          ? { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' }
                          : topicLocked && styles.dewTopicNextPillLocked,
                      ]}
                    >
                      {topicLocked
                        ? <Lock size={12} color={topicLockReason === 'sequential' ? '#475569' : '#B45309'} strokeWidth={2} />
                        : <ChevronDown size={12} color="#0369A1" strokeWidth={2} />}
                      <Text
                        style={[
                          styles.dewTopicNextPillText,
                          topicLockReason === 'sequential'
                            ? { color: '#475569' }
                            : topicLocked && { color: '#B45309' },
                        ]}
                      >
                        {topicLockReason === 'sequential'
                          ? 'Chủ đề tiếp theo · Chưa mở'
                          : topicLocked
                            ? 'Chủ đề tiếp theo · Đã khóa'
                            : 'Chủ đề tiếp theo'}
                      </Text>
                    </View>
                    <View style={styles.dewTopicNextLine} />
                  </View>
                ) : null}

                <View
                  style={[
                    styles.dewTopicGroupShell,
                    !isExpanded && styles.dewTopicGroupShellCollapsed,
                    {
                      backgroundColor: shell.bg,
                      borderColor: shell.borderColor,
                      borderStyle: shell.dashed ? 'dashed' : 'solid',
                    },
                  ]}
                >
                  <DewGradientFill
                    colors={[shell.bg, shell.bgEnd]}
                    direction="vertical"
                    borderRadius={isExpanded ? 24 : 22}
                  />
                  <Pressable
                    onPress={() => toggleTopicExpanded(topicItem, topicLocked)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isExpanded }}
                    style={({ pressed }) => [
                      styles.dewMobileStageHeroCard,
                      { borderColor: heroPalette.borderColor },
                      dewShadows.card,
                      pressed && { transform: [{ scale: 0.99 }] },
                    ]}
                  >
                    <DewGradientFill
                      colors={[heroPalette.from, heroPalette.mid, heroPalette.to]}
                      direction="diagonal"
                      borderRadius={20}
                    />
                    <View
                      pointerEvents="none"
                      style={[styles.dewStageWavePrimary, { backgroundColor: heroPalette.waveBg }]}
                    />
                    <View
                      pointerEvents="none"
                      style={[styles.dewStageWaveSecondary, { backgroundColor: heroPalette.waveSecondaryBg }]}
                    />

                    <View style={styles.dewMobileHeroTopRow}>
                      <View style={styles.dewStageMascotSlot}>
                        {!topicLocked ? (
                          <View style={styles.dewStageSparklesRow}>
                            <View style={[styles.dewStageSparkleTick, { backgroundColor: sparkleColor, transform: [{ rotate: '-18deg' }] }]} />
                            <View style={[styles.dewStageSparkleTickTall, { backgroundColor: sparkleColor, transform: [{ rotate: '14deg' }] }]} />
                          </View>
                        ) : null}
                        <View
                          style={[
                            styles.dewStageMascotMedallionSm,
                            { backgroundColor: heroPalette.glassBg, borderColor: heroPalette.glassBorder },
                          ]}
                        >
                          <GiaSuTinHoc24hMascotAvatar
                            size={36}
                            mascotId={topicMascot.mascotId}
                            customUrl={topicMascot.customUrl}
                            userId={user?.id}
                            framed
                            style={topicLocked ? { opacity: 0.65 } : undefined}
                          />
                          {topicLocked ? (
                            <View style={styles.dewStageLockBadge}>
                              <Lock size={10} color="#FFFFFF" strokeWidth={2} />
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.dewMobileHeroTextCol}>
                        <View style={[styles.dewStageHeaderTopMeta, { alignItems: 'flex-start' }]}>
                          <Text
                            numberOfLines={2}
                            style={[styles.dewMobileStageHeroTitle, { color: heroPalette.textColor, flex: 1 }]}
                          >
                            {formatTopicBannerTitle(topicItem, topicIdx)}
                          </Text>
                          <View
                            style={[
                              styles.dewUnitStatusBadge,
                              { backgroundColor: pillBg, borderColor: pillBorder, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
                            ]}
                          >
                            {topicLocked ? <Lock size={10} color={pillTextColor} strokeWidth={2} /> : null}
                            {topicDone ? <Check size={10} color={pillTextColor} strokeWidth={2} /> : null}
                            <Text style={[styles.dewUnitStatusText, { color: pillTextColor }]}>
                              {pillLabel}
                            </Text>
                          </View>
                        </View>
                        {subtitle ? (
                          <Text
                            numberOfLines={2}
                            style={[styles.dewMobileStageHeroDesc, { color: heroPalette.subTextColor }]}
                          >
                            {subtitle}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.dewUnitHeaderFooter}>
                      <View style={styles.dewUnitProgressGroup}>
                        <View style={[styles.unitHeaderProgressTrack, { backgroundColor: heroPalette.trackBg }]}>
                          {topicPct > 0 ? (
                            <View
                              style={[
                                styles.unitHeaderProgressFill,
                                { backgroundColor: heroPalette.progressFill, width: `${topicPct}%` },
                              ]}
                            />
                          ) : null}
                          <View
                            pointerEvents="none"
                            style={[
                              styles.dewStageProgressDot,
                              {
                                left: `${Math.max(0, Math.min(topicPct, 95))}%`,
                                backgroundColor: heroPalette.progressDot,
                              },
                            ]}
                          />
                        </View>
                        <Text style={[styles.unitHeaderProgressCount, { color: heroPalette.countTextColor }]}>
                          {`${topicItem.completedUnits || 0}/${topicItem.totalUnits || 0} bài · ${topicPct}%`}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.dewStagePreviewBtn,
                          { backgroundColor: heroPalette.guideBtnBg, borderColor: heroPalette.guideBtnBorder },
                        ]}
                      >
                        <Text style={[styles.dewStagePreviewBtnText, { color: heroPalette.guideIconColor }]}>
                          {isExpanded ? 'Thu gọn' : (topicLocked ? 'Xem trước' : 'Xem bài')}
                        </Text>
                        {isExpanded ? (
                          <ChevronUp size={14} color={heroPalette.guideIconColor} strokeWidth={2} />
                        ) : (
                          <ChevronDown size={14} color={heroPalette.guideIconColor} strokeWidth={2} />
                        )}
                      </View>
                    </View>
                  </Pressable>

                  {isExpanded ? (
                    <View style={styles.dewTopicAccordionBody}>
                      {topicLockReason === 'subscription' ? (
                        <View style={styles.dewTopicLockedBanner}>
                          <Lock size={14} color="#B45309" strokeWidth={2} />
                          <Text style={styles.dewTopicLockedBannerText}>
                            {companionMode
                              ? 'Chủ đề này thuộc khóa học đầy đủ — Đồng bộ hoặc liên hệ hỗ trợ để mở khóa'
                              : 'Đăng ký khóa học để mở toàn bộ chủ đề này'}
                          </Text>
                          <DewButton
                            variant="gold"
                            size="xs"
                            label={companionMode ? 'Liên hệ hỗ trợ' : 'Mở khóa'}
                            onPress={() => {
                              play('tap');
                              if (onLockedTopicAction) {
                                onLockedTopicAction(topicItem.topic.name);
                              } else {
                                triggerCourseUpgrade(topicItem.topic.id);
                              }
                            }}
                          />
                        </View>
                      ) : topicLockReason === 'sequential' ? (
                        <View style={[styles.dewTopicLockedBanner, { backgroundColor: '#F0F9FF', borderColor: '#BAE6FD' }]}>
                          <Lock size={14} color="#0369A1" strokeWidth={2} />
                          <Text style={[styles.dewTopicLockedBannerText, { color: '#0C4A6E' }]}>
                            {`Hoàn thành ${topicItem.topic.previousTopicName || 'chủ đề trước'} để mở khóa chủ đề này`}
                          </Text>
                        </View>
                      ) : topicLockReason === 'admin' ? (
                        <View style={[styles.dewTopicLockedBanner, { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' }]}>
                          <Lock size={14} color="#BE123C" strokeWidth={2} />
                          <Text style={[styles.dewTopicLockedBannerText, { color: '#881337' }]}>
                            Chủ đề này đang được quản trị viên khóa
                          </Text>
                        </View>
                      ) : null}
                      {renderUnitList(topicItem, topicLockReason)}
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : current ? (
        renderUnitList(current, getTopicLockReason(current, lockedTopicIds))
      ) : null}

      {allCourseDone ? (
        <CourseFinaleCup
          courseDone
          onPress={() => { play('win'); setTrophyCeremonyOpen(true); }}
        />
      ) : null}
      {
        activePopoverUnit && activePopoverNode ? (
          freePortal ? (() => {
            const unitStages = buildUnitStages(activePopoverUnit, activePopoverUnit.state === 'locked', _stats);
            const selectedStage = unitStages.find((s) => s.nodeKey === activePopoverNode.key) || unitStages[0] || null;
            return (
              <StageNodePopover
                open
                stage={selectedStage}
                stages={unitStages}
                starting={starting}
                onClose={() => setPopover(null)}
                onSelectStage={(nextStage) => {
                  setPopover({ unitId: activePopoverUnit.id, nodeKey: nextStage.nodeKey, testOut: false });
                }}
                onOpenLesson={(st) => {
                  play('tap');
                  setPopover(null);
                  setMilestoneOpen({ unitId: activePopoverUnit.id, nodeKey: st.nodeKey });
                }}
                onStartPractice={(st, opts) => {
                  setPopover(null);
                  onStartStep(activePopoverUnit.id, st.nodeKey, (opts.stepKey as DpStepKey) || 'learn', false, { review: opts.review });
                }}
                onStartMilestone={(st) => {
                  setPopover(null);
                  onStartStep(
                    activePopoverUnit.id,
                    st.nodeKey,
                    (st.nextLevelKey as DpStepKey) || 'challenge',
                    false,
                    { review: st.status === 'completed' },
                  );
                }}
              />
            );
          })() : activePopoverNode.kind === 'study' || activePopoverNode.icon === 'book' ? (
            <StudyHubPopover
              node={activePopoverNode}
              color={unitColor(activePopoverUnit.index)}
              onClose={() => setPopover(null)}
              onOpenLesson={(step) => {
                play('tap');
                setPopover(null);
                setLessonOpen({ unit: activePopoverUnit, step });
              }}
            />
          ) : (
            <LevelHubPopover
              node={activePopoverNode}
              color={unitColor(activePopoverUnit.index)}
              starting={starting}
              onClose={() => setPopover(null)}
              onStartStep={(stepKey, opts) => {
                setPopover(null);
                onStartStep(activePopoverUnit.id, activePopoverNode.key, stepKey, false, opts);
              }}
            />
          )
        ) : null
      }
      {freePortal && upgradeModalCourse ? (
        <DewCourseEnrollmentModal
          open
          course={upgradeModalCourse}
          onClose={() => setUpgradeModalCourse(null)}
          onActivated={() => {
            setUpgradeModalCourse(null);
            onRefreshCourses?.();
            onPathChanged();
          }}
          onEnterCourse={() => setUpgradeModalCourse(null)}
        />
      ) : null}
      {
        trophyCeremonyOpen && current ? (
          <CourseTrophyCeremonyModal
            current={current}
            play={play}
            onClose={() => setTrophyCeremonyOpen(false)}
          />
        ) : null
      }
      {
        milestoneOpen ? (() => {
          const match = findUnitAndTopic(topics, milestoneOpen.unitId, lockedTopicIds);
          const mUnit: DpPathUnit | null = match?.unit || null;
          const mTopic = match?.topicItem || current;
          const mNodes = mUnit?.pathNodes || [];
          const mIdx = mNodes.findIndex((n: DpPathNode) => n.key === milestoneOpen.nodeKey);
          const mNode = mIdx >= 0 ? mNodes[mIdx] : null;
          if (!mUnit || !mNode) return null;
          if (freePortal) {
            const prevStageNode = mIdx > 0 ? mNodes[mIdx - 1] : null;
            const nextNodeInOrder = mIdx >= 0 && mIdx + 1 < mNodes.length ? mNodes[mIdx + 1] : null;
            const nextStageNode = nextNodeInOrder
              || (mIdx >= 0 ? mNodes.find((n: DpPathNode, idx: number) => idx > mIdx && n.state !== 'locked') || null : null);
            const openStageNode = (target: DpPathNode | null) => {
              if (!mUnit || !target || target.key === mNode?.key) {
                setMilestoneOpen(null);
                return;
              }
              const isWorkspaceNode = target.kind === 'study'
                || target.icon === 'book'
                || target.icon === 'clipboard';
              if (isWorkspaceNode) {
                setMilestoneOpen({
                  unitId: mUnit.id,
                  nodeKey: target.key,
                  initialDifficulty: null,
                });
              } else {
                setMilestoneOpen(null);
                onStartStep(mUnit.id, target.key, 'learn', false);
              }
            };
            return (
              <VideoLessonWorkspace
                key={`${mUnit?.id || ''}:${mNode?.key || ''}`}
                visible={Boolean(mUnit && mNode)}
                topicName={mTopic?.topic?.name || ''}
                topicId={mTopic?.topic?.id || ''}
                userId={String(user?.id || '')}
                unit={mUnit}
                node={mNode}
                prevNode={prevStageNode}
                nextNode={nextStageNode}
                initialDifficulty={milestoneOpen.initialDifficulty ?? null}
                initialAtSec={milestoneOpen.initialAtSec ?? 0}
                xpTotal={xpTotal}
                play={play}
                onClose={() => setMilestoneOpen(null)}
                onProgressChanged={onPathChanged}
                onBuyXp={onBuyXp ? () => {
                  setMilestoneOpen(null);
                  onBuyXp();
                } : undefined}
                onGoPrevStage={prevStageNode && mUnit ? async () => {
                  await onPathChanged?.();
                  openStageNode(prevStageNode);
                } : undefined}
                onStartNextStage={nextStageNode && mUnit ? async () => {
                  await onPathChanged?.();
                  openStageNode(nextStageNode);
                } : undefined}
              />
            );
          }
          return (
            <MilestoneHubModal
              visible={Boolean(mUnit && mNode)}
              suspended={Platform.OS !== 'web' && Boolean(videoOpen)}
              userId={String(user?.id || '')}
              topicId={mTopic?.topic?.id || ''}
              courseTitle={mTopic?.topic?.name || ''}
              color={mUnit ? unitColor(mUnit.index) : undefined}
              xpTotal={xpTotal}
              play={play}
              onBuyXp={onBuyXp ? () => {
                setMilestoneOpen(null);
                onBuyXp();
              } : undefined}
              initialDifficulty={milestoneOpen.initialDifficulty ?? null}
              initialSection={milestoneOpen.initialSection ?? null}
              unit={mUnit}
              node={mNode}
              milestoneIndex={mIdx >= 0 ? mIdx : 0}
              onClose={() => setMilestoneOpen(null)}
              onProgressChanged={onPathChanged}
              onOpenVideo={(targetUnit, videoId) => setVideoOpen({ unit: targetUnit, videoId, nodeKey: mNode?.key || '', singleVideoOnly: true })}
              onStartPractice={(stepKey) => {
                if (!mUnit || !mNode) return;
                const practiceNodeKey = mNode.key || 'study';
                setMilestoneOpen(null);
                onStartStep(mUnit.id, practiceNodeKey, stepKey || 'learn', false);
              }}
            />
          );
        })() : null
      }
      {
        lessonOpen ? (() => {
          const liveUnit = findUnitAndTopic(topics, lessonOpen.unit.id, lockedTopicIds)?.unit || lessonOpen.unit;
          return (
            <PathLessonModal
              unit={liveUnit}
              step={lessonOpen.step}
              color={unitColor(liveUnit.index)}
              play={play}
              onClose={() => setLessonOpen(null)}
              onCompleted={onPathChanged}
              onOpenVideo={(videoId) => setVideoOpen({ unit: liveUnit, videoId })}
            />
          );
        })() : null
      }
      {
        roadmapOpen && !freePortal ? (() => {
          const liveUnit = current?.units.find((u) => u.id === roadmapOpen.id) || roadmapOpen;
          return (
            <UnitStageRoadmapModal
              unit={liveUnit}
              tone={unitColor(liveUnit.index)}
              play={play}
              onClose={() => setRoadmapOpen(null)}
              onPickNode={(nodeKey) => {
                const pickedNode = liveUnit.pathNodes?.find((n) => n.key === nodeKey);
                setRoadmapOpen(null);
                if (pickedNode && (pickedNode.kind === 'study' || pickedNode.icon === 'book')) {
                  setMilestoneOpen({ unitId: liveUnit.id, nodeKey });
                } else {
                  setPopover({ unitId: liveUnit.id, nodeKey, testOut: false });
                }
              }}
              onOpenVideo={() => {
                const unitVideos = collectUnitVideos(liveUnit);
                const preferredVideoId = unitVideos.find((v) => v.state !== 'completed' && v.state !== 'locked')?.id || unitVideos[0]?.id || '';
                setRoadmapOpen(null);
                setVideoOpen({ unit: liveUnit, videoId: preferredVideoId });
              }}
            />
          );
        })() : null
      }
      {
        videoOpen ? (() => {
          const match = findUnitAndTopic(topics, videoOpen.unit.id, lockedTopicIds);
          const liveUnit = match?.unit || videoOpen.unit;
          const liveTopic = match?.topicItem || current;
          return (
            <PathVideoModal
              unit={liveUnit}
              initialVideoId={videoOpen.videoId}
              initialAtSec={videoOpen.initialAtSec || 0}
              topicId={liveTopic?.topic?.id || ''}
              nodeKey={videoOpen.nodeKey || ''}
              singleVideoOnly={Boolean(videoOpen.singleVideoOnly)}
              color={unitColor(liveUnit.index)}
              userId={String(user?.id || '')}
              courseTitle={liveTopic?.topic?.name || ''}
              xpTotal={xpTotal}
              play={play}
              onClose={() => setVideoOpen(null)}
              onWatched={async (videoId) => {
                await dailyPracticeApi.videoWatched(liveUnit.id, videoId);
                onPathChanged();
              }}
              onChecksChanged={onPathChanged}
              onBuyXp={onBuyXp ? () => {
                setVideoOpen(null);
                onBuyXp();
              } : undefined}
            />
          );
        })() : null
      }
    </View >
  );
}

function PathResultCard({ result }: { result: DpPathResult }) {
  const passed = result.passed;
  const isCourseComplete = passed && Boolean(result.topicCompleted && (result.unitCompleted || result.testOut));
  const isUnitTrophy = passed && Boolean(result.unitCompleted || result.testOut);
  let title: string;
  let text: string;
  if (!passed) {
    title = `Chưa qua ${result.testOut ? 'bài kiểm tra vượt chủ đề' : `bước ${result.stepLabel}`}`;
    text = result.testOut
      ? `Bạn đạt ${result.scorePercent}% (cần ${result.passPercent}%). Mất ${TEST_OUT_XP} XP. Ôn lại rồi thử lại nhé!`
      : `Bạn đạt ${result.scorePercent}%, cần từ ${result.passPercent}%. Sai −${QUESTION_STAKE_XP}/câu và không nhận XP câu đúng. Thử lại nhé!`;
  } else if (isCourseComplete) {
    title = 'Hoàn thành toàn bộ lộ trình!';
    text = 'Bạn đã chinh phục mọi chủ đề trong lộ trình này và giành Cúp Vàng Vinh Danh. Tuyệt vời!';
  } else if (result.testOut) {
    title = 'Vượt chủ đề thành công!';
    text = `Đã hoàn thành đến chủ đề “${result.unitTitle}”. Bạn được +${TEST_OUT_XP} XP.`;
  } else if (result.unitCompleted && (result.step === 'challenge' || result.step === 'checkpoint')) {
    title = `Hoàn thành chủ đề “${result.unitTitle}”!`;
    text = result.unlockedUnit ? `Đã mở khóa Chủ đề ${result.unlockedUnit.index}: ${result.unlockedUnit.title}` : 'Tiếp tục giữ phong độ nhé!';
  } else {
    title = `Qua bước ${result.stepLabel} (${result.scorePercent}%)`;
    text = result.next ? `Bước tiếp theo: ${result.next.stepLabel} · ${result.next.unitTitle}` : 'Tiếp tục giữ phong độ nhé!';
  }

  if (isCourseComplete || isUnitTrophy) {
    return (
      <View style={styles.pathTrophyResult}>
        <View style={styles.finaleCupCircleSmall}>
          <Trophy size={28} color="#FFFFFF" />
        </View>
        <View style={styles.flex}>
          <View style={styles.inline}>
            <Sparkles size={14} color="#D97706" />
            <Text style={styles.pathTrophyEyebrow}>
              {isCourseComplete ? 'CÚP VÀNG HOÀN THÀNH KHÓA HỌC' : 'DANH HIỆU VƯỢT CHỦ ĐỀ'}
            </Text>
          </View>
          <Text style={styles.pathTrophyTitle}>{title}</Text>
          <Text style={styles.muted}>{text}</Text>
        </View>
        <Mascot mood="happy" size={56} />
      </View>
    );
  }

  return (
    <View style={[styles.pathResult, passed ? styles.pathResultOk : styles.pathResultBad]}>
      <View style={[styles.pathResultIcon, { backgroundColor: passed ? '#16A34A' : '#F59E0B' }]}>
        {passed ? <Route size={22} color="#FFFFFF" /> : <Lock size={20} color="#FFFFFF" />}
      </View>
      <View style={styles.flex}>
        <Text style={[styles.pathResultTitle, { color: passed ? '#166534' : '#92400E' }]}>{title}</Text>
        <Text style={styles.muted}>{text}</Text>
      </View>
    </View>
  );
}

// ── Xác nhận mức cược XP trước khi vào bài ───────────────────────────────────
function StakeSessionConfirm({
  variant = 'rematch',
  stakeXp,
  xpTotal,
  testOut = false,
  testOutLocked = false,
  review = false,
  busy,
  play,
  onCancel,
  onConfirm,
  onBuyXp,
}: {
  variant?: 'start' | 'rematch';
  stakeXp: number;
  xpTotal?: number | null;
  testOut?: boolean;
  testOutLocked?: boolean;
  review?: boolean;
  busy: boolean;
  play: (s: GameSound) => void;
  onCancel: () => void;
  onConfirm: () => void;
  onBuyXp: () => void;
}) {
  const { user } = useAuth();
  const isGiaSuTinHoc24h = isFreePortalMenu(user);
  const isBrandStudent = Boolean(user && user.role === 'student' && !isGiaSuTinHoc24h);
  const isStart = variant === 'start';
  const isReviewMode = Boolean(review || stakeXp === 0);
  const notEnough = false;
  const isBlockedFreeTestOut = testOut && testOutLocked;
  const canAutoStart = !isBlockedFreeTestOut && !notEnough;
  const COUNTDOWN_MS = 3000;
  const [remainingMs, setRemainingMs] = useState(COUNTDOWN_MS);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const triggeredRef = useRef(false);
  const cardAnim = useRef(new Animated.Value(0)).current;
  const mascotFloat = useRef(new Animated.Value(0)).current;
  const badgePulse = useRef(new Animated.Value(1)).current;
  const lastPulseSecRef = useRef<number | null>(null);
  const useNative = Platform.OS !== 'web';

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleStartNow = useCallback(() => {
    if (busy || triggeredRef.current) return;
    triggeredRef.current = true;
    clearTimer();
    play('win');
    onConfirmRef.current();
  }, [busy, clearTimer, play]);

  const handleCancel = useCallback(() => {
    if (busy) return;
    triggeredRef.current = true;
    clearTimer();
    onCancel();
  }, [busy, clearTimer, onCancel]);

  useEffect(() => { play('pick'); }, [play]);
  useEffect(() => {
    if (!canAutoStart || busy) return undefined;
    triggeredRef.current = false;
    setRemainingMs(COUNTDOWN_MS);
    const startedAt = Date.now();
    timerRef.current = setInterval(() => {
      const left = Math.max(0, COUNTDOWN_MS - (Date.now() - startedAt));
      setRemainingMs(left);
      if (left <= 0 && !triggeredRef.current) {
        triggeredRef.current = true;
        clearTimer();
        play('win');
        onConfirmRef.current();
      }
    }, 50);
    return clearTimer;
  }, [canAutoStart, busy, clearTimer, play]);

  const pct = Math.max(0, Math.min(100, (remainingMs / COUNTDOWN_MS) * 100));
  const secLeft = remainingMs <= 0 ? 0 : Math.max(1, Math.ceil(remainingMs / 1000));
  const showXpPill = !isReviewMode;

  useEffect(() => {
    if (!isGiaSuTinHoc24h) return undefined;
    Animated.parallel([
      Animated.spring(cardAnim, {
        toValue: 1,
        friction: 7,
        tension: 120,
        useNativeDriver: useNative,
      }),
      Animated.timing(cardAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
    ]).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(mascotFloat, {
          toValue: -3.5,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(mascotFloat, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [isGiaSuTinHoc24h, cardAnim, mascotFloat, useNative]);

  useEffect(() => {
    if (!isGiaSuTinHoc24h || !canAutoStart || busy || secLeft <= 0) return;
    if (lastPulseSecRef.current === secLeft) return;
    const isInitial = lastPulseSecRef.current === null;
    lastPulseSecRef.current = secLeft;
    if (isInitial) return;
    badgePulse.setValue(1.16);
    Animated.spring(badgePulse, {
      toValue: 1,
      friction: 5,
      tension: 220,
      useNativeDriver: useNative,
    }).start();
    triggerDewHaptic('tap');
  }, [isGiaSuTinHoc24h, canAutoStart, busy, secLeft, badgePulse, useNative]);

  const nativeCompanion = isNativeCompanionMode();
  let title = 'Bắt đầu lượt luyện?';
  let body = '';
  if (isBlockedFreeTestOut) {
    title = nativeCompanion ? 'Chưa mở khóa vượt chủ đề' : 'Đặc quyền học viên gói Meet';
    body = nativeCompanion
      ? 'Hoàn thành các bài học trước đó để mở chủ đề tiếp theo nhé.'
      : 'Kiểm tra vượt chủ đề là tính năng chỉ dành riêng cho học viên đã mua khóa / gói Google Meet. Vui lòng nâng cấp gói để mở khóa đặc quyền này và nhận thêm XP theo gói!';
  } else if (isReviewMode) {
    title = 'Chuẩn bị ôn lại';
    body = isGiaSuTinHoc24h
      ? 'Ôn lại bài đã qua hoàn toàn miễn phí,\nkhông trừ XP.'
      : 'Ôn lại bài đã qua hoàn toàn miễn phí, không trừ XP.';
  } else if (notEnough) {
    title = 'Không đủ XP để làm bài';
    body = nativeCompanion
      ? `Bài tập này cần ${stakeXp} XP (hiện có ${xpTotal} XP). Hãy ôn lại bài đã học hoặc hoàn thành nhiệm vụ hằng ngày để nhận thêm XP miễn phí nhé!`
      : `Bài tập này yêu cầu ${stakeXp} XP (cần ≥ ${stakeXp} XP để bắt đầu). Hiện bạn chỉ có ${xpTotal} XP trong ví. Vui lòng nâng cấp gói Meet hoặc mua thêm XP để tiếp tục!`;
  } else if (isStart) {
    title = testOut ? 'Thử thách vượt chủ đề?' : 'Chuẩn bị vào luyện tập';
    body = testOut
      ? `Hoàn thành thử thách vượt chủ đề để mở khóa chủ đề tiếp theo và nhận thưởng +${stakeXp} XP Học tập.`
      : `Hoàn thành đạt yêu cầu để nhận thưởng +${QUESTION_STAKE_XP} XP/câu đúng vào XP Học tập & Chuỗi học.`;
  } else {
    title = 'Làm lại lượt luyện tập?';
    body = `Hoàn thành đạt yêu cầu để nhận thưởng +${QUESTION_STAKE_XP} XP/câu đúng vào XP Học tập & Chuỗi học.`;
  }

  // ── Thiết kế riêng cho tài khoản GiaSuTinHoc24h (KHÔNG ảnh hưởng Tài khoản Trung tâm) ──
  if (isGiaSuTinHoc24h) {
    const ringRadius = 50;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringProgress = canAutoStart ? Math.max(0, Math.min(1, remainingMs / COUNTDOWN_MS)) : 1;
    const ringDashOffset = ringCircumference * (1 - ringProgress);
    const primaryCtaLabel = isReviewMode
      ? 'Vào ôn ngay'
      : testOut
        ? 'Vào kiểm tra ngay'
        : 'Vào học ngay';
    const eyebrowLabel = isReviewMode
      ? 'ÔN TẬP MIỄN PHÍ'
      : testOut
        ? 'THỬ THÁCH VƯỢT CHỦ ĐỀ'
        : isStart
          ? 'LUYỆN TẬP HẰNG NGÀY'
          : 'LÀM LẠI LƯỢT LUYỆN';
    const heroGradient: readonly [string, string, string] = testOut
      ? ['#FFFBEB', '#FEFCE8', '#FFFFFF']
      : ['#F8FAFC', '#F8FAFC', '#FFFFFF'];
    const ambientRingColor = testOut ? 'rgba(245, 158, 11, 0.08)' : 'rgba(15, 23, 42, 0.05)';
    const cardScale = cardAnim.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1] });
    const cardTranslateY = cardAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });

    return (
      <Modal visible transparent animationType="fade" onRequestClose={handleCancel}>
        <Pressable
          style={[
            styles.quitBackdrop,
            Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)' } as Record<string, unknown>) : null,
          ]}
          onPress={handleCancel}
        >
          <Animated.View
            style={{
              width: '100%',
              maxWidth: 380,
              opacity: cardAnim,
              transform: [{ translateY: cardTranslateY }, { scale: cardScale }],
            }}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                {
                  width: '100%',
                  borderRadius: 28,
                  overflow: 'hidden',
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: testOut ? 'rgba(253, 230, 138, 0.9)' : 'rgba(187, 247, 208, 0.9)',
                  alignItems: 'center',
                  shadowColor: '#0F172A',
                  shadowOffset: { width: 0, height: 18 },
                  shadowOpacity: 0.24,
                  shadowRadius: 32,
                  elevation: 18,
                },
                Platform.OS === 'web'
                  ? ({ boxShadow: '0 24px 60px -12px rgba(15, 23, 42, 0.26)' } as Record<string, unknown>)
                  : null,
              ]}
            >
              {/* Khu vực Hero phủ tràn mép trên nền gradient dịu */}
              <View
                style={{
                  width: '100%',
                  paddingTop: 22,
                  paddingBottom: 18,
                  paddingHorizontal: 22,
                  alignItems: 'center',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <DewGradientFill colors={heroGradient} direction="vertical" borderRadius={0} />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: -36,
                    left: -34,
                    width: 112,
                    height: 112,
                    borderRadius: 56,
                    backgroundColor: ambientRingColor,
                  }}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    bottom: -24,
                    right: -28,
                    width: 96,
                    height: 96,
                    borderRadius: 48,
                    backgroundColor: ambientRingColor,
                  }}
                />

                {/* Nút đóng X góc trên phải */}
                <Pressable
                  onPress={handleCancel}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng"
                  hitSlop={8}
                  style={({ pressed }) => ({
                    position: 'absolute',
                    top: 14,
                    right: 14,
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: pressed ? '#F1F5F9' : 'rgba(255, 255, 255, 0.85)',
                    borderWidth: 1,
                    borderColor: '#E2E8F0',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 4,
                    opacity: busy ? 0.5 : 1,
                  })}
                >
                  <X size={16} color="#64748B" strokeWidth={2} />
                </Pressable>

                {/* Nhãn chế độ nhỏ gọn phía trên vòng mascot */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 11,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: testOut ? '#FDE68A' : '#E2E8F0',
                    marginBottom: 14,
                    shadowColor: testOut ? '#B45309' : '#0F172A',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.06,
                    shadowRadius: 4,
                    elevation: 1,
                  }}
                >
                  {isReviewMode ? (
                    <BookOpen size={12} color="#334155" strokeWidth={2} />
                  ) : testOut ? (
                    <Crown size={12} color="#B45309" strokeWidth={2} />
                  ) : (
                    <Sparkles size={12} color="#334155" strokeWidth={2} />
                  )}
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '800',
                      letterSpacing: 0.6,
                      color: testOut ? '#B45309' : '#0F172A',
                    }}
                  >
                    {eyebrowLabel}
                  </Text>
                </View>

                {/* Vòng tròn đếm ngược chính xác quanh Mascot */}
                <View style={{ width: 112, height: 112, alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      width: 96,
                      height: 96,
                      borderRadius: 48,
                      backgroundColor: '#FFFFFF',
                      shadowColor: '#334155',
                      shadowOffset: { width: 0, height: 6 },
                      shadowOpacity: 0.18,
                      shadowRadius: 16,
                      elevation: 4,
                    }}
                  />
                  <Svg width={112} height={112} viewBox="0 0 112 112" style={{ position: 'absolute' }}>
                    <SvgCircle
                      cx={56}
                      cy={56}
                      r={43}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth={1.5}
                      strokeDasharray="3 5"
                    />
                    <SvgCircle
                      cx={56}
                      cy={56}
                      r={ringRadius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth={7}
                    />
                    <SvgCircle
                      cx={56}
                      cy={56}
                      r={ringRadius}
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth={7}
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      origin="56, 56"
                      rotation={-90}
                    />
                  </Svg>
                  <Animated.View style={{ transform: [{ translateY: mascotFloat }] }}>
                    <GiaSuTinHoc24hMascotAvatar size={82} userId={user?.id} />
                  </Animated.View>
                  {canAutoStart ? (
                    <Animated.View
                      style={{
                        position: 'absolute',
                        bottom: -6,
                        paddingHorizontal: 11,
                        paddingVertical: 2.5,
                        borderRadius: 999,
                        backgroundColor: brandScale[600],
                        borderWidth: 2.5,
                        borderColor: '#FFFFFF',
                        shadowColor: '#334155',
                        shadowOffset: { width: 0, height: 3 },
                        shadowOpacity: 0.28,
                        shadowRadius: 6,
                        elevation: 4,
                        transform: [{ scale: badgePulse }],
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>
                        {remainingMs <= 0 ? '0s' : `${secLeft}s`}
                      </Text>
                    </Animated.View>
                  ) : null}
                </View>
              </View>

              {/* Phần nội dung chính */}
              <View style={{ width: '100%', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, alignItems: 'center' }}>
                <Text style={{ fontSize: 18.5, fontWeight: '800', color: '#0F172A', textAlign: 'center', letterSpacing: -0.3 }}>
                  {title}
                </Text>
                <Text
                  style={[
                    {
                      marginTop: 6,
                      maxWidth: 280,
                      fontSize: 13.5,
                      lineHeight: 20,
                      color: '#475569',
                      textAlign: 'center',
                    },
                    Platform.OS === 'web' ? ({ textWrap: 'balance' } as Record<string, unknown>) : null,
                  ]}
                >
                  {body}
                </Text>

                {/* Dải thẻ thông số XP dạng Bento gọn gàng */}
                {showXpPill ? (
                  <View style={{ marginTop: 16, width: '100%', flexDirection: 'row', gap: 8 }}>
                    <View
                      style={{
                        flex: 1,
                        borderRadius: 16,
                        backgroundColor: '#F8FAFC',
                        borderWidth: 1,
                        borderColor: '#F1F5F9',
                        paddingVertical: 10,
                        paddingHorizontal: 6,
                        alignItems: 'center',
                      }}
                    >
                      <View
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 13,
                          backgroundColor: '#F1F5F9',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: 5,
                        }}
                      >
                        <Zap size={14} color="#15803D" fill="#E2E8F0" />
                      </View>
                      <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: '#475569', fontVariant: ['tabular-nums'] }}>
                        {testOut ? `${stakeXp} XP` : `+${QUESTION_STAKE_XP} XP`}
                      </Text>
                      <Text numberOfLines={1} style={{ marginTop: 1.5, fontSize: 10.5, fontWeight: '600', color: '#475569' }}>
                        {testOut ? 'Vượt chủ đề' : 'Mỗi câu đúng'}
                      </Text>
                    </View>

                    <View
                      style={{
                        flex: 1,
                        borderRadius: 16,
                        backgroundColor: '#FFFBEB',
                        borderWidth: 1,
                        borderColor: '#FEF3C7',
                        paddingVertical: 10,
                        paddingHorizontal: 6,
                        alignItems: 'center',
                      }}
                    >
                      <View
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 13,
                          backgroundColor: '#FEF3C7',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: 5,
                        }}
                      >
                        <Trophy size={14} color="#B45309" />
                      </View>
                      <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: '#B45309', fontVariant: ['tabular-nums'] }}>
                        {`+${stakeXp} XP`}
                      </Text>
                      <Text numberOfLines={1} style={{ marginTop: 1.5, fontSize: 10.5, fontWeight: '600', color: '#475569' }}>
                        {testOut ? 'Thưởng đạt' : 'Tối đa thưởng'}
                      </Text>
                    </View>

                    {typeof xpTotal === 'number' ? (
                      <View
                        style={{
                          flex: 1,
                          borderRadius: 16,
                          backgroundColor: '#FFF7ED',
                          borderWidth: 1,
                          borderColor: '#FFEDD5',
                          paddingVertical: 10,
                          paddingHorizontal: 6,
                          alignItems: 'center',
                        }}
                      >
                        <View
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 13,
                            backgroundColor: '#FFEDD5',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: 5,
                          }}
                        >
                          <Flame size={14} color="#EA580C" fill="#FDBA74" />
                        </View>
                        <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: '#C2410C', fontVariant: ['tabular-nums'] }}>
                          {xpTotal}
                        </Text>
                        <Text numberOfLines={1} style={{ marginTop: 1.5, fontSize: 10.5, fontWeight: '600', color: '#475569' }}>
                          XP hiện có
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* Thanh tiến độ mảnh đếm ngược tự động */}
                {canAutoStart ? (
                  <View style={{ marginTop: 16, width: '100%', paddingHorizontal: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#22C55E' }} />
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#475569', fontVariant: ['tabular-nums'] }}>
                          {busy || remainingMs <= 0
                            ? 'Đang bắt đầu...'
                            : `Tự động bắt đầu sau ${secLeft} giây...`}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569', fontVariant: ['tabular-nums'] }}>
                        {remainingMs <= 0 ? '0s' : `${secLeft}s`}
                      </Text>
                    </View>
                    <View style={{ height: 6, width: '100%', borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' }}>
                      <View style={{ height: '100%', width: `${pct}%`, borderRadius: 999, overflow: 'hidden' }}>
                        <DewGradientFill colors={['#EF4444', brandScale[600]]} direction="horizontal" borderRadius={999} />
                      </View>
                    </View>
                  </View>
                ) : null}

                {/* Nút hành động đúng thứ tự ưu tiên */}
                {canAutoStart ? (
                  <>
                    <DewButton
                      variant="primary"
                      size="lg"
                      fullWidth
                      glossyHighlight={false}
                      loading={busy}
                      disabled={busy}
                      label={primaryCtaLabel}
                      rightIcon={<CtaArrowBadge size="md" />}
                      onPress={handleStartNow}
                      style={{ marginTop: 16, minHeight: 52 }}
                      textStyle={{ fontSize: 15.5, fontWeight: '800', letterSpacing: -0.1 }}
                    />
                    <Pressable
                      onPress={handleCancel}
                      disabled={busy}
                      accessibilityRole="button"
                      style={({ pressed }) => ({
                        marginTop: 8,
                        width: '100%',
                        borderRadius: 999,
                        paddingVertical: 10,
                        alignItems: 'center',
                        backgroundColor: pressed ? '#F1F5F9' : 'transparent',
                        opacity: busy ? 0.5 : 1,
                      })}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748B' }}>Để sau</Text>
                    </Pressable>
                  </>
                ) : nativeCompanion ? (
                  <DewButton
                    variant="primary"
                    size="lg"
                    fullWidth
                    glossyHighlight={false}
                    label="Đã hiểu"
                    onPress={handleCancel}
                    style={{ marginTop: 16, minHeight: 52 }}
                    textStyle={{ fontSize: 15.5, fontWeight: '800' }}
                  />
                ) : (
                  <>
                    <DewButton
                      variant="primary"
                      size="lg"
                      fullWidth
                      glossyHighlight={false}
                      label="Nâng cấp gói"
                      icon={<Crown size={16} color="#FEF08A" />}
                      onPress={() => {
                        play('tap');
                        handleCancel();
                        onBuyXp();
                      }}
                      style={{ marginTop: 16, minHeight: 52 }}
                      textStyle={{ fontSize: 15.5, fontWeight: '800' }}
                    />
                    <Pressable
                      onPress={handleCancel}
                      disabled={busy}
                      accessibilityRole="button"
                      style={({ pressed }) => ({
                        marginTop: 8,
                        width: '100%',
                        borderRadius: 999,
                        paddingVertical: 10,
                        alignItems: 'center',
                        backgroundColor: pressed ? '#F1F5F9' : 'transparent',
                        opacity: busy ? 0.5 : 1,
                      })}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748B' }}>Để sau</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleCancel}>
      <View style={styles.quitBackdrop}>
        <View style={[styles.quitCard, { maxWidth: 380, borderRadius: 26, borderWidth: 1, borderColor: '#F1F5F9' }]}>
          <View style={[styles.quitHero, { backgroundColor: '#F8FAFC', paddingBottom: 14 }]}>
            <Mascot mood={isBlockedFreeTestOut || notEnough ? 'thinking' : 'determined'} size={86} />
            <Text style={styles.quitTitle}>{title}</Text>
            <Text style={[styles.quitText, { marginTop: 4 }]}>{body}</Text>
            {showXpPill ? (
              <View style={[styles.quitProgress, { marginTop: 10 }]}>
                <Zap size={14} color="#D97706" fill="#FCD34D" />
                <Text style={styles.quitProgressText}>
                  {testOut ? `Thử thách ${stakeXp} XP` : `${QUESTION_STAKE_XP} XP/câu · tối đa ${stakeXp} XP`}
                  {typeof xpTotal === 'number' ? ` · đang có ${xpTotal}` : ''}
                </Text>
              </View>
            ) : null}
          </View>
          {isBlockedFreeTestOut || notEnough ? (
            <View style={[styles.quitActions, { gap: 10 }]}>
              {nativeCompanion ? (
                <DuoButton
                  variant="primary"
                  size="lg"
                  fullWidth
                  text="Đã hiểu"
                  disabled={busy}
                  onPress={onCancel}
                />
              ) : (
                <>
                  <DuoButton
                    variant="gold"
                    size="lg"
                    fullWidth
                    text="Nâng cấp gói"
                    icon={<Crown size={16} color="#FFFFFF" />}
                    onPress={() => { play('tap'); onCancel(); onBuyXp(); }}
                  />
                  <DuoButton
                    variant="secondary"
                    size="md"
                    fullWidth
                    text="Để sau"
                    disabled={busy}
                    onPress={onCancel}
                  />
                </>
              )}
            </View>
          ) : (
            <View style={{ padding: spacing.lg, gap: 12 }}>
              <View style={{ backgroundColor: '#F8FAFC', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#F1F5F9', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                    {busy || remainingMs <= 0 ? 'Đang vào bài luyện…' : 'Tự động vào luyện sau'}
                  </Text>
                  <View style={{ backgroundColor: brandScale[600], borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 11, fontWeight: '900', color: '#FFFFFF' }}>
                      {remainingMs <= 0 ? '0s' : `${secLeft}s`}
                    </Text>
                  </View>
                </View>
                <View style={{ height: 10, borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: `${pct}%`, borderRadius: 999, backgroundColor: brandScale[600] }} />
                </View>
              </View>
              <DuoButton
                variant="secondary"
                size="md"
                fullWidth
                text="Để sau"
                disabled={busy}
                onPress={onCancel}
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ── Thông báo sau khi tải lại / rời giữa lượt ────────────────────────────────
function ReloadAbandonNoticeModal({
  lostXp, play, onClose,
}: {
  lostXp: number;
  play: (s: GameSound) => void;
  onClose: () => void;
}) {
  useEffect(() => { play('sad'); }, [play]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.quitBackdrop}>
        <View style={styles.quitCard} accessibilityViewIsModal>
          <View style={styles.quitHero}>
            <Mascot mood="thinking" size={88} />
            <Text style={styles.quitTitle}>Lượt luyện tập trước đã hủy</Text>
            <Text style={styles.quitText}>
              {lostXp > 0
                ? `Bạn vừa tải lại hoặc rời trang khi đang luyện. Lượt đó đã bị hủy (có thể mất tối đa −${lostXp} XP). Lần sau xác nhận trước khi rời.`
                : 'Bạn vừa tải lại hoặc rời trang khi đang luyện. Lượt trước đã bị hủy - bắt đầu lượt mới khi sẵn sàng.'}
            </Text>
          </View>
          <View style={styles.quitActions}>
            <DuoButton variant="primary" size="lg" fullWidth text="Đã hiểu" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Xác nhận thoát ───────────────────────────────────────────────────────────
function QuitConfirm({
  mode = 'quit', answered, total, stakeXp = 0, quitLossXp = 0, mandatory = false, busy, play, onStay, onQuit,
}: {
  mode?: 'quit' | 'reload';
  stats?: DpStats | null;
  answered: number;
  total: number;
  stakeXp?: number;
  quitLossXp?: number;
  mandatory?: boolean;
  busy?: boolean;
  play: (s: GameSound) => void;
  onStay: () => void;
  onQuit: () => void;
}) {
  const safeTotal = Math.max(0, Number(total) || 0);
  const safeAnswered = Math.min(safeTotal, Math.max(0, Number(answered) || 0));
  const left = Math.max(0, safeTotal - safeAnswered);
  const progressPct = safeTotal > 0 ? Math.min(100, Math.round((safeAnswered / safeTotal) * 100)) : 0;
  const lossOnQuit = Math.max(stakeXp, quitLossXp);
  const loseXp = lossOnQuit > 0;
  const isReload = mode === 'reload';
  const useNative = Platform.OS !== 'web';
  const cardAnim = useRef(new Animated.Value(0)).current;
  const mascotSway = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    play('sad');
    Animated.parallel([
      Animated.spring(cardAnim, {
        toValue: 1,
        friction: 7,
        tension: 120,
        useNativeDriver: useNative,
      }),
      Animated.timing(cardAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
    ]).start();
    const sway = Animated.loop(
      Animated.sequence([
        Animated.timing(mascotSway, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(mascotSway, {
          toValue: -1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ]),
    );
    sway.start();
    return () => { sway.stop(); };
  }, [play, cardAnim, mascotSway, useNative]);

  const cardScale = cardAnim.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1] });
  const cardTranslateY = cardAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  const mascotRotate = mascotSway.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] });
  const eyebrowLabel = isReload
    ? 'CẢNH BÁO TẢI LẠI'
    : (loseXp ? 'ĐỪNG ĐỂ ĐỨT CHUỖI!' : 'SẮP HOÀN THÀNH RỒI!');
  const heroGradient: readonly [string, string, string] = loseXp
    ? ['#F8FAFC', '#FFFFFF', '#FFFFFF']
    : ['#FFFBEB', '#FEFCE8', '#FFFFFF'];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onStay}>
      <Pressable
        style={[
          styles.quitBackdrop,
          Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)' } as Record<string, unknown>) : null,
        ]}
        onPress={busy ? undefined : onStay}
      >
        <Animated.View
          style={{
            width: '100%',
            maxWidth: 380,
            opacity: cardAnim,
            transform: [{ translateY: cardTranslateY }, { scale: cardScale }],
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            accessibilityViewIsModal
            style={[
              {
                width: '100%',
                borderRadius: 28,
                overflow: 'hidden',
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: loseXp ? '#FECDD3' : '#E2E8F0',
                alignItems: 'center',
                shadowColor: '#0F172A',
                shadowOffset: { width: 0, height: 18 },
                shadowOpacity: 0.24,
                shadowRadius: 32,
                elevation: 18,
              },
              Platform.OS === 'web'
                ? ({ boxShadow: '0 24px 60px -12px rgba(15, 23, 42, 0.26)' } as Record<string, unknown>)
                : null,
            ]}
          >
            {/* Khu vực Hero phủ tràn mép trên nền gradient dịu */}
            <View
              style={{
                width: '100%',
                paddingTop: 22,
                paddingBottom: 16,
                paddingHorizontal: 22,
                alignItems: 'center',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <DewGradientFill colors={heroGradient} direction="vertical" borderRadius={0} />
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: -36,
                  left: -32,
                  width: 112,
                  height: 112,
                  borderRadius: 56,
                  backgroundColor: 'rgba(244, 63, 94, 0.06)',
                }}
              />
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  bottom: -24,
                  right: -28,
                  width: 96,
                  height: 96,
                  borderRadius: 48,
                  backgroundColor: 'rgba(245, 158, 11, 0.07)',
                }}
              />

              {/* Nút đóng X góc trên phải */}
              <Pressable
                onPress={onStay}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                hitSlop={8}
                style={({ pressed }) => ({
                  position: 'absolute',
                  top: 14,
                  right: 14,
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: pressed ? '#F1F5F9' : 'rgba(255, 255, 255, 0.85)',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 4,
                  opacity: busy ? 0.5 : 1,
                })}
              >
                <X size={16} color="#64748B" strokeWidth={2} />
              </Pressable>

              {/* Eyebrow Pill */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 11,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: loseXp || isReload ? '#FECDD3' : '#FDE68A',
                  marginBottom: 14,
                }}
              >
                {loseXp || isReload ? (
                  <Flame size={12} color="#E11D48" strokeWidth={2} />
                ) : (
                  <Sparkles size={12} color="#B45309" strokeWidth={2} />
                )}
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: '800',
                    letterSpacing: 0.6,
                    color: loseXp || isReload ? '#E11D48' : '#B45309',
                  }}
                >
                  {eyebrowLabel}
                </Text>
              </View>

              {/* Khung Mascot kèm vòng nét đứt & huy hiệu trạng thái */}
              <View style={{ width: 108, height: 108, alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    width: 108,
                    height: 108,
                    borderRadius: 54,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: loseXp ? '#FECDD3' : '#FDE68A',
                  }}
                />
                <View
                  style={{
                    width: 94,
                    height: 94,
                    borderRadius: 47,
                    backgroundColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    shadowColor: '#F43F5E',
                    shadowOffset: { width: 0, height: 8 },
                    shadowOpacity: 0.14,
                    shadowRadius: 16,
                    elevation: 4,
                  }}
                >
                  <Animated.View style={{ transform: [{ rotate: mascotRotate }] }}>
                    <Mascot mood="quit" size={76} />
                  </Animated.View>
                </View>
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    right: 2,
                    bottom: 2,
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: loseXp ? '#F43F5E' : '#F59E0B',
                    borderWidth: 2.5,
                    borderColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    shadowColor: '#0F172A',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.18,
                    shadowRadius: 4,
                    elevation: 3,
                  }}
                >
                  {loseXp ? (
                    <Flame size={14} color="#FFFFFF" fill="#FDE68A" />
                  ) : (
                    <Sparkles size={14} color="#FFFFFF" />
                  )}
                </View>
              </View>
            </View>

            {/* Nội dung chính */}
            <View style={{ width: '100%', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, alignItems: 'center' }}>
              <Text style={{ fontSize: 18.5, fontWeight: '800', color: '#0F172A', textAlign: 'center', letterSpacing: -0.3 }}>
                {isReload
                  ? (loseXp ? 'Tải lại trang sẽ mất XP!' : 'Tải lại trang lúc này?')
                  : (loseXp ? 'Bạn sẽ mất chuỗi hôm nay!' : 'Thoát lượt này?')}
              </Text>
              <Text
                style={[
                  {
                    marginTop: 6,
                    maxWidth: 285,
                    fontSize: 13.5,
                    lineHeight: 20,
                    color: '#475569',
                    textAlign: 'center',
                  },
                  Platform.OS === 'web' ? ({ textWrap: 'balance' } as Record<string, unknown>) : null,
                ]}
              >
                {isReload
                  ? (loseXp
                    ? 'Tải lại trang lúc này sẽ hủy tiến độ bài đang làm và trừ XP của các câu chưa hoàn thành.'
                    : 'Tải lại trang lúc này sẽ làm mất tiến độ câu vừa làm. Chỉ còn vài câu nữa là xong!')
                  : (loseXp
                    ? 'Cố thêm chút nữa để giữ vững chuỗi học và nhận trọn XP thưởng hôm nay nhé.'
                    : 'Thoát bây giờ sẽ không trừ XP, nhưng tiến độ lượt này sẽ không được lưu.')}
              </Text>

              {/* Thanh tiến độ bài học đang làm */}
              {safeTotal > 0 ? (
                <View style={{ marginTop: 16, width: '100%', paddingHorizontal: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748B' }}>Tiến độ bài học</Text>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569', fontVariant: ['tabular-nums'] }}>
                      {`${safeAnswered}/${safeTotal} câu`}
                    </Text>
                  </View>
                  <View style={{ height: 7, width: '100%', borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' }}>
                    <View
                      style={{
                        height: '100%',
                        width: `${Math.max(safeAnswered > 0 ? 8 : 0, progressPct)}%`,
                        borderRadius: 999,
                        overflow: 'hidden',
                      }}
                    >
                      <DewGradientFill colors={['#EF4444', brandScale[600]]} direction="horizontal" borderRadius={999} />
                    </View>
                  </View>
                </View>
              ) : null}

              {/* 2 Thẻ Bento tóm tắt ngắn gọn */}
              <View style={{ marginTop: 14, width: '100%', flexDirection: 'row', gap: 10 }}>
                <View
                  style={{
                    flex: 1,
                    borderRadius: 16,
                    backgroundColor: '#FFFBEB',
                    borderWidth: 1,
                    borderColor: '#FEF3C7',
                    paddingVertical: 10,
                    paddingHorizontal: 8,
                    alignItems: 'center',
                  }}
                >
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: '#FEF3C7',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 5,
                    }}
                  >
                    <Target size={14} color="#B45309" />
                  </View>
                  <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: '#B45309', fontVariant: ['tabular-nums'] }}>
                    {left > 0 ? `Còn ${left} câu` : 'Câu cuối cùng'}
                  </Text>
                  <Text numberOfLines={1} style={{ marginTop: 1.5, fontSize: 10.5, fontWeight: '600', color: '#475569' }}>
                    Sắp về đích rồi!
                  </Text>
                </View>

                {loseXp ? (
                  <View
                    style={{
                      flex: 1,
                      borderRadius: 16,
                      backgroundColor: '#F8FAFC',
                      borderWidth: 1,
                      borderColor: '#FFE4E6',
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      alignItems: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        backgroundColor: '#FFE4E6',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 5,
                      }}
                    >
                      <Flame size={14} color="#E11D48" />
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: '#BE123C', fontVariant: ['tabular-nums'] }}>
                      {`-${lossOnQuit} XP`}
                    </Text>
                    <Text numberOfLines={1} style={{ marginTop: 1.5, fontSize: 10.5, fontWeight: '600', color: '#475569' }}>
                      Mất tối đa nếu thoát
                    </Text>
                  </View>
                ) : (
                  <View
                    style={{
                      flex: 1,
                      borderRadius: 16,
                      backgroundColor: '#F8FAFC',
                      borderWidth: 1,
                      borderColor: '#F1F5F9',
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      alignItems: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        backgroundColor: '#F1F5F9',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 5,
                      }}
                    >
                      <ShieldCheck size={14} color="#15803D" />
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: '#475569', fontVariant: ['tabular-nums'] }}>
                      0 XP
                    </Text>
                    <Text numberOfLines={1} style={{ marginTop: 1.5, fontSize: 10.5, fontWeight: '600', color: '#475569' }}>
                      An toàn, không trừ XP
                    </Text>
                  </View>
                )}
              </View>

              {/* Cụm nút hành động */}
              <View style={{ marginTop: 18, width: '100%', gap: 8 }}>
                <DewButton
                  variant="primary"
                  size="lg"
                  fullWidth
                  glossyHighlight={false}
                  label="Ở lại luyện tiếp"
                  icon={<Play size={16} color="#FFFFFF" fill="#FFFFFF" />}
                  disabled={busy}
                  onPress={onStay}
                  style={{ minHeight: 52 }}
                  textStyle={{ fontSize: 15.5, fontWeight: '800' }}
                />
                <Pressable
                  disabled={busy}
                  onPress={onQuit}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    width: '100%',
                    borderRadius: 999,
                    paddingVertical: 11,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: pressed ? '#FEE2E2' : 'transparent',
                    opacity: busy ? 0.5 : 1,
                  })}
                >
                  <LogOut size={14} color="#E11D48" />
                  <Text style={{ color: '#E11D48', fontSize: 13.5, fontWeight: '700', textAlign: 'center' }}>
                    {isReload
                      ? (loseXp ? `Tải lại và mất tối đa ${lossOnQuit} XP` : 'Vẫn tải lại trang')
                      : (loseXp ? `Thoát và mất tối đa ${lossOnQuit} XP` : 'Vẫn thoát')}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

// ── Màn chơi ─────────────────────────────────────────────────────────────────
function PlayView({ session, stats, pathUnit, play, onQuit, onFinished, onDraggingChange, quitRequestSeq = 0 }: {
  session: DpSession;
  stats: DpStats | null;
  pathUnit?: DpPathUnit | null;
  play: (s: GameSound) => void;
  onQuit: (info?: { abandoned?: boolean; profileXp?: number; stats?: DpStats } | null) => void;
  onFinished: (summary: DpSummary) => void;
  onDraggingChange: (dragging: boolean) => void;
  quitRequestSeq?: number;
}) {
  const { user, refreshUser } = useAuth();
  const isGiaSuTinHoc24hPlay = isFreePortalMenu(user);
  const { language } = useLanguage();
  const { width: playWindowWidth } = useWindowDimensions();
  const prevWasWrongRef = useRef(false);
  const wrongStreakRef = useRef(0);
  const [spokenLine, setSpokenLine] = useState('');

  useEffect(() => {
    void refreshUser();
    resetRecentMascotLines();
    return () => {
      cancelMascotSpeech();
    };
  }, [refreshUser]);
  const [quitOpen, setQuitOpen] = useState(false);
  const [quitMode, setQuitMode] = useState<'quit' | 'reload'>('quit');
  const [quitting, setQuitting] = useState(false);
  const lastHandledQuitSeqRef = useRef(quitRequestSeq);
  useEffect(() => {
    if (quitRequestSeq > lastHandledQuitSeqRef.current) {
      lastHandledQuitSeqRef.current = quitRequestSeq;
      if (!quitting) {
        setXpDetailOpen(false);
        setQuitMode('quit');
        setQuitOpen(true);
      }
    }
  }, [quitRequestSeq, quitting]);
  const allowUnloadRef = useRef(false);
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState<DpAnswer | null>(null);
  const [chosen, setChosen] = useState<number | boolean | null>(null);
  const [result, setResult] = useState<DpAnswerResult | null>(null);
  const [reveal, setReveal] = useState<DpReveal | null>(null);
  const [hintText, setHintText] = useState('');
  const [hintChargedXp, setHintChargedXp] = useState(0);
  const [busy, setBusy] = useState(false);
  const [xp, setXp] = useState(0);
  const [totalComboBonusXp, setTotalComboBonusXp] = useState(0);
  const [xpDetailOpen, setXpDetailOpen] = useState(false);
  const [profileXp, setProfileXp] = useState<number | null>(() => (
    typeof session.profileXp === 'number' ? session.profileXp : typeof stats?.xpTotal === 'number' ? stats.xpTotal : null
  ));
  const [studyXp, setStudyXp] = useState<number>(() => (
    Math.max(0, Number(stats?.studyXpTotal ?? stats?.xpTotal ?? 0) || 0)
  ));
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [combo, setCombo] = useState(0);
  const [comboBonusXp, setComboBonusXp] = useState(0);
  const comboRef = useRef(0);
  const [comboCelebration, setComboCelebration] = useState<number | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);
  const [videoDoneIds, setVideoDoneIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const q of session?.questions || []) {
      const qAny = q as { id?: string; type?: string; watched?: boolean };
      if (qAny?.type === 'video' && qAny.watched && qAny.id) {
        init[qAny.id] = true;
      }
    }
    return init;
  });
  const { focusMode, toggle: toggleFocus, setFocusMode } = useMobileFocusMode();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const comboPop = useRef(new Animated.Value(1)).current;
  const question = session.questions[index];
  const total = session.questions.length;
  const meta = DP_TYPES[question.type] || DP_TYPES.mcq;
  const level = DP_DIFFICULTIES.find((d) => d.id === question.difficulty) || DP_DIFFICULTIES[0];
  const isVideoQuestion = question.type === 'video';
  const videoCompleted = isVideoQuestion && Boolean(videoDoneIds[question.id]);

  useEffect(() => {
    let active = true;
    getMobileSoundEnabled()
      .then((enabled) => { if (active) setSoundEnabled(enabled); })
      .catch(() => { });
    const unsub = subscribeToMobileSoundPreference((enabled) => setSoundEnabled(enabled));
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => () => {
    setFocusMode(false);
  }, [setFocusMode]);

  const toggleSound = useCallback(() => {
    const nextEnabled = !soundEnabled;
    void setMobileSoundEnabled(nextEnabled)
      .then(() => setSoundEnabled(nextEnabled))
      .catch(() => { });
  }, [soundEnabled]);

  useEffect(() => {
    setExplainOpen(false);
    setHintChargedXp(0);
  }, [question.id]);

  const isPathSession = session.mode === 'path' || Boolean(session.path);
  const xpDisabled = Boolean(session.xpDisabled || (!isPathSession && session.mode === 'free') || session.review || session.path?.review);
  const stakeXp = xpDisabled ? 0 : (Number(session.stakeXp) || 0);
  const isTestOutStake = Boolean(session.path?.testOut && stakeXp > 0);
  const isPerQuestionStake = Boolean(!xpDisabled && !session.recovery && !isTestOutStake && isPathSession);
  const walletXp = profileXp !== null ? inPlayWalletXp(profileXp, isTestOutStake ? stakeXp : 0) : null;
  const earnedSessionXp = xpDisabled ? 0 : (Math.max(0, Number(xp) || 0) + totalComboBonusXp);
  const perQuestionStakeXp = session.perQuestionStakeXp || QUESTION_STAKE_XP;
  const mandatory = !xpDisabled && Boolean(session.mandatory ?? (stakeXp > 0 || isPerQuestionStake));
  const hintCostXp = xpDisabled
    ? 0
    : (isPerQuestionStake
      ? Math.floor(perQuestionStakeXp / 2)
      : (stakeXp > 0 && total > 0 ? Math.floor(stakeXp / (2 * total)) : 0));
  const shakeX = useShake(result && !result.correct ? `${index}-wrong` : null);
  const progress = useRef(new Animated.Value(0)).current;
  const questionSlide = useRef(new Animated.Value(1)).current;
  const progressPulse = useRef(new Animated.Value(1)).current;
  const prevQuestionIdxRef = useRef(index);

  useEffect(() => {
    if (prevQuestionIdxRef.current !== index) {
      prevQuestionIdxRef.current = index;
      questionSlide.setValue(0);
      Animated.spring(questionSlide, {
        toValue: 1,
        friction: 8,
        tension: 110,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }
  }, [index, questionSlide]);

  useEffect(() => {
    if (result?.correct) {
      progressPulse.setValue(1);
      Animated.sequence([
        Animated.spring(progressPulse, { toValue: 1.035, friction: 4, tension: 200, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.spring(progressPulse, { toValue: 1, friction: 6, tension: 140, useNativeDriver: USE_NATIVE_DRIVER }),
      ]).start();
    }
  }, [progressPulse, result?.correct]);

  useEffect(() => {
    if (typeof stats?.xpTotal === 'number') setProfileXp(stats.xpTotal);
    if (typeof stats?.studyXpTotal === 'number') setStudyXp(Math.max(0, stats.studyXpTotal));
  }, [stats?.xpTotal, stats?.studyXpTotal]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(DAILY_PRACTICE_STATS_EVENT, (detail?: Partial<DpStats> & { stats?: Partial<DpStats>; xpTotal?: number | null; spendXp?: number }) => {
      if (typeof detail?.xpTotal === 'number') setProfileXp(detail.xpTotal);
      else if (typeof detail?.stats?.xpTotal === 'number') setProfileXp(detail.stats.xpTotal);
      if (typeof detail?.studyXpTotal === 'number') setStudyXp(Math.max(0, detail.studyXpTotal));
      else if (typeof detail?.stats?.studyXpTotal === 'number') setStudyXp(Math.max(0, detail.stats.studyXpTotal));
      const spendXp = Number(detail?.spendXp || 0);
      if (spendXp > 0) setHintChargedXp(spendXp);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const stepDone = isVideoQuestion ? videoCompleted : Boolean(result);
    Animated.timing(progress, { toValue: (index + (stepDone ? 1 : 0)) / total, duration: 400, useNativeDriver: false }).start();
  }, [index, isVideoQuestion, progress, result, total, videoCompleted]);

  const submit = useCallback(async (answer: DpAnswer | null) => {
    if (!answer || busy || result) return;
    setBusy(true);
    setError('');
    setChosen('index' in answer ? answer.index : 'value' in answer ? answer.value : null);
    try {
      const data = await dailyPracticeApi.answer(session.id, question.id, answer);
      setResult(data);
      // Máy chủ chỉ chốt XP lượt khi hoàn thành, nên ô XP cộng dồn thưởng từng câu đúng.
      if (isPerQuestionStake) setXp((prev) => prev + Math.max(0, Number(data.rewardXp) || 0));
      else setXp(Math.max(0, Number(data.sessionXp) || 0));
      if (typeof data.profileXp === 'number') setProfileXp(data.profileXp);
      const nextStudyXp = (data as { studyXpTotal?: number }).studyXpTotal;
      if (typeof nextStudyXp === 'number') setStudyXp(Math.max(0, nextStudyXp));
      const isCorrect = data.correct;
      const prevWasWrong = prevWasWrongRef.current;
      setTitle(isCorrect ? randomPraise() : randomComfort());
      const nextCombo = isCorrect ? comboRef.current + 1 : 0;
      comboRef.current = nextCombo;
      setCombo(nextCombo);
      const nextWrongStreak = isCorrect ? 0 : wrongStreakRef.current + 1;
      wrongStreakRef.current = nextWrongStreak;
      prevWasWrongRef.current = !isCorrect;
      const comboMilestone = COMBO_CELEBRATION_TIERS.includes(nextCombo);
      if (comboMilestone) {
        setComboCelebration(nextCombo);
      }
      const comboStep = evaluateComboStep({
        prevCombo: Math.max(0, nextCombo - (isCorrect ? 1 : 0)),
        isCorrect,
        isGiaSuTinHoc24h: isGiaSuTinHoc24hPlay,
        xpDisabled,
      });
      setComboBonusXp(comboStep.bonusXp);
      if (comboStep.bonusXp > 0) {
        setTotalComboBonusXp((prev) => prev + comboStep.bonusXp);
      }
      if (isCorrect) {
        comboPop.setValue(0.6);
        Animated.spring(comboPop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: USE_NATIVE_DRIVER }).start();
      }
      play(isCorrect ? 'correct' : 'wrong');
      const answerRewardXp = Math.max(0, Number(data.rewardXp) || 0);
      if (isCorrect && isGiaSuTinHoc24hPlay && answerRewardXp > 0) {
        DeviceEventEmitter.emit('dew:xp-burst', { xp: answerRewardXp });
      }
      // Mốc ×3/×5/×10 rung theo nhịp đếm của màn chúc mừng; gọi ở đây để gộp với nhịp rung của tiếng "đúng".
      triggerDewHaptic(comboMilestone
        ? (`combo${nextCombo}` as DewHapticType)
        : (isCorrect ? (nextCombo >= 3 ? 'combo' : 'correct') : 'wrong'));
      const langCode = language === 'en' ? 'en' : 'vi';
      const line = pickContextualMascotLine({
        isCorrect: Boolean(isCorrect),
        comboCount: nextCombo,
        prevWasWrong,
        wrongStreak: nextWrongStreak,
        questionIndex: index,
        totalQuestions: total,
        user,
        lang: langCode,
      });
      setSpokenLine(line);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gửi được câu trả lời');
    } finally {
      setBusy(false);
    }
  }, [busy, comboPop, index, isGiaSuTinHoc24hPlay, isPerQuestionStake, language, play, question.id, result, session.id, total, user, xpDisabled]);

  const askHint = async () => {
    if (reveal || result || busy) return;
    setBusy(true);
    try {
      const data = await dailyPracticeApi.hint(session.id, question.id);
      play('hint');
      const charged = Math.max(0, Number((data as { charged?: number }).charged) || 0);
      setReveal(data.reveal || {});
      setHintText(data.hint || '');
      if (typeof data.profileXp === 'number') setProfileXp(data.profileXp);
      if (charged > 0) setHintChargedXp(charged);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lấy được gợi ý');
    } finally {
      setBusy(false);
    }
  };

  const next = async () => {
    cancelMascotSpeech();
    setSpokenLine('');
    setXpDetailOpen(false);
    if (index + 1 < total) {
      setIndex(index + 1);
      setPending(null);
      setChosen(null);
      setResult(null);
      setReveal(null);
      setHintText('');
      return;
    }
    setBusy(true);
    try {
      onFinished(withCompletionBonus(await dailyPracticeApi.finish(session.id), result?.studyXpTotal));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được kết quả');
      setBusy(false);
    }
  };

  const confirmQuit = async () => {
    if (quitting) return;
    setQuitting(true);
    try {
      const data = await dailyPracticeApi.abandon(session.id);
      allowUnloadRef.current = true;
      if (quitMode === 'reload' && Platform.OS === 'web' && typeof window !== 'undefined') {
        await writeReloadAbandonNotice(quitLossXp);
        setQuitOpen(false);
        window.location.reload();
        return;
      }
      onQuit(data);
    } catch {
      allowUnloadRef.current = true;
      if (quitMode === 'reload' && Platform.OS === 'web' && typeof window !== 'undefined') {
        await writeReloadAbandonNotice(quitLossXp);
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

  const props = { question, reveal, result, play, onChange: setPending };
  const immediate = question.type === 'mcq' || question.type === 'truefalse';
  const remainingQuestions = Math.max(0, total - index);
  const remainingMsg = isGiaSuTinHoc24hPlay ? getRemainingQuestionsMessage(remainingQuestions) : '';
  const isFocusedStep = Boolean(
    isGiaSuTinHoc24hPlay && (question.difficulty === 'hard' || session.path?.step === 'challenge' || session.path?.testOut),
  );
  const mood: MascotMood = quitOpen
    ? 'quit'
    : result
      ? (result.correct ? 'happy' : 'thinking')
      : combo >= 3 && isGiaSuTinHoc24hPlay
        ? 'happy'
        : reveal || isFocusedStep
          ? 'thinking'
          : 'idle';
  const stepTitle = session.spacedReview
    ? `Ôn tập ngắt quãng · ${session.topic?.name || 'Củng cố'}`
    : session.path
      ? `Chủ đề ${session.path.unitIndex} · ${session.path.pathNodeLabel || session.path.unitTitle} · ${session.path.stepLabel}`
      : `Luyện tự do · ${level.label}`;
  const answeredCount = index + ((isVideoQuestion ? videoCompleted : Boolean(result)) ? 1 : 0);
  const quitLossXp = xpDisabled ? 0 : (isPerQuestionStake ? Math.max(0, total - answeredCount) * perQuestionStakeXp : stakeXp);
  const leaveGuardRef = useRef({ sessionId: session.id, lossOnQuit: 0 });
  leaveGuardRef.current = { sessionId: session.id, lossOnQuit: quitLossXp };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;

    const handleReloadShortcut = (event: KeyboardEvent) => {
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
        void dailyPracticeApi.abandon(sessionId).catch(() => undefined);
      }
      void writeReloadAbandonNotice(loss);
    };

    const handleNavigate = (event: { navigationType?: string; preventDefault?: () => void }) => {
      if (allowUnloadRef.current) return;
      if (event?.navigationType !== 'reload') return;
      event.preventDefault?.();
      setQuitMode('reload');
      setQuitOpen(true);
    };

    window.addEventListener('keydown', handleReloadShortcut, true);
    window.addEventListener('pagehide', handlePageHide);
    type ReloadNavListener = (event: { navigationType?: string; preventDefault?: () => void }) => void;
    type ReloadNavApi = {
      addEventListener?: (type: string, listener: ReloadNavListener) => void;
      removeEventListener?: (type: string, listener: ReloadNavListener) => void;
    };
    const nav = (window as unknown as { navigation?: ReloadNavApi }).navigation;
    nav?.addEventListener?.('navigate', handleNavigate);
    return () => {
      window.removeEventListener('keydown', handleReloadShortcut, true);
      window.removeEventListener('pagehide', handlePageHide);
      nav?.removeEventListener?.('navigate', handleNavigate);
    };
  }, [session.id]);

  const confirmedQuestionXp = result?.correct
    ? (Number(result.rewardXp) > 0
      ? Number(result.rewardXp)
      : (isPerQuestionStake && !xpDisabled ? perQuestionStakeXp : 0))
    : 0;

  const keyActionsRef = useRef({
    question,
    isVideoQuestion,
    videoCompleted,
    reveal,
    result,
    busy,
    immediate,
    pending,
    blocked: quitOpen || Boolean(comboCelebration),
    submit,
    next,
    askHint,
  });
  keyActionsRef.current = {
    question,
    isVideoQuestion,
    videoCompleted,
    reveal,
    result,
    busy,
    immediate,
    pending,
    blocked: quitOpen || Boolean(comboCelebration),
    submit,
    next,
    askHint,
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const current = keyActionsRef.current;
      if (current.blocked || current.busy) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (current.isVideoQuestion) {
        if (current.videoCompleted && (event.key === 'Enter' || event.key === 'ArrowRight')) {
          event.preventDefault();
          void current.next();
        }
        return;
      }
      if (current.result) {
        if (event.key === 'Enter' || event.key === 'ArrowRight') {
          event.preventDefault();
          void current.next();
        }
        return;
      }

      if (key === 'h' && !current.reveal) {
        event.preventDefault();
        void current.askHint();
        return;
      }

      let optionIndex = -1;
      if (key >= '1' && key <= '4') optionIndex = Number(key) - 1;
      else if (key === 'a') optionIndex = 0;
      else if (key === 'b') optionIndex = 1;
      else if (key === 'c') optionIndex = 2;
      else if (key === 'd') optionIndex = 3;

      if (optionIndex >= 0) {
        if (current.question.type === 'mcq' && optionIndex < (current.question.options?.length || 0)) {
          if (current.reveal?.eliminate?.includes(optionIndex)) return;
          event.preventDefault();
          play('tap');
          void current.submit({ index: optionIndex });
          return;
        }
        if (current.question.type === 'truefalse' && optionIndex < 2) {
          event.preventDefault();
          play('tap');
          void current.submit({ value: optionIndex === 0 });
          return;
        }
      }

      if (!current.immediate && current.pending && event.key === 'Enter') {
        event.preventDefault();
        void current.submit(current.pending);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [play]);

  return (
    <DragProvider onDraggingChange={onDraggingChange}>
      <View
        style={[
          styles.playWrap,
          isGiaSuTinHoc24hPlay && result
            ? (result.correct
              ? (combo >= 3
                ? Platform.select({
                  web: { boxShadow: 'inset 0 0 30px rgba(245, 158, 11, 0.42)', borderRadius: 24 } as never,
                  default: { borderWidth: 2, borderColor: 'rgba(245, 158, 11, 0.72)', borderRadius: 24 },
                })
                : Platform.select({
                  web: { boxShadow: 'inset 0 0 26px rgba(34, 197, 94, 0.36)', borderRadius: 24 } as never,
                  default: { borderWidth: 2, borderColor: 'rgba(34, 197, 94, 0.55)', borderRadius: 24 },
                }))
              : Platform.select({
                web: { boxShadow: 'inset 0 0 26px rgba(239, 68, 68, 0.28)', borderRadius: 24 } as never,
                default: { borderWidth: 2, borderColor: 'rgba(239, 68, 68, 0.5)', borderRadius: 24 },
              }))
            : null,
        ]}
      >
        {isGiaSuTinHoc24hPlay ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.92)',
              backgroundColor: 'rgba(255, 255, 255, 0.88)',
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          >
            <Pressable
              onPress={() => { setXpDetailOpen(false); setQuitOpen(true); }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: '#F1F5F9',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityRole="button"
              hitSlop={8}
              accessibilityLabel="Thoát lượt luyện tập"
            >
              <X size={16} color="#475569" strokeWidth={2} />
            </Pressable>

            <Animated.View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0, transform: [{ scale: progressPulse }] }}>
              <View style={{ flex: 1, height: 12, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(148, 163, 184, 0.22)' }}>
                <Animated.View
                  style={{
                    height: '100%',
                    borderRadius: 999,
                    overflow: 'hidden',
                    backgroundColor: brandScale[600],
                    width: progress.interpolate({ inputRange: [0, 1], outputRange: ['8%', '100%'] }),
                  }}
                >
                  <DewGradientFill colors={['#EF4444', brandScale[600], brandScale[600]]} direction="horizontal" borderRadius={999} />
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: 2,
                      left: 6,
                      right: 6,
                      height: 3.5,
                      borderRadius: 999,
                      backgroundColor: 'rgba(255, 255, 255, 0.44)',
                    }}
                  />
                </Animated.View>
              </View>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#1E293B' }}>
                {`${index + 1}/${total}`}
              </Text>
            </Animated.View>

            {combo >= 2 ? (
              <Animated.View
                style={[
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 2,
                    borderRadius: 999,
                    backgroundColor: '#F59E0B',
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  },
                  { transform: [{ scale: comboPop }] },
                ]}
              >
                <Flame size={12} color="#FFFFFF" fill="#FFFFFF" />
                <Text style={{ fontSize: 11, fontWeight: '900', color: '#FFFFFF' }}>{`x${combo}`}</Text>
              </Animated.View>
            ) : null}

            <View style={{ position: 'relative' }}>
              <Pressable
                onPress={() => setXpDetailOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel="Xem chi tiết XP lượt này và ví XP hôm nay"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  borderRadius: 999,
                  backgroundColor: '#F59E0B',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  overflow: 'hidden',
                }}
              >
                <DewGradientFill colors={['#FBBF24', '#F59E0B']} direction="vertical" borderRadius={999} />
                <Zap size={12} color={fixedColor('#0F172A')} fill={fixedColor('#0F172A')} style={{ zIndex: 1 }} />
                <Text style={{ fontSize: 12, fontWeight: '900', color: fixedColor('#0F172A'), zIndex: 1 }}>
                  {xpDisabled
                    ? (session.spacedReview ? `+${session.spacedRewardXp || 15} XP` : 'Ôn tập')
                    : `+${earnedSessionXp} XP`}
                </Text>
              </Pressable>
              {hintChargedXp > 0 ? (
                <View
                  pointerEvents="none"
                  accessibilityLiveRegion="polite"
                  accessibilityLabel={`Đã trừ ${hintChargedXp} XP`}
                  style={{
                    position: 'absolute',
                    top: -7,
                    right: -6,
                    zIndex: 10,
                    minWidth: 20,
                    height: 17,
                    paddingHorizontal: 5,
                    borderRadius: 999,
                    backgroundColor: '#EF4444',
                    borderWidth: 1.5,
                    borderColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '900', color: '#FFFFFF', lineHeight: 12 }}>
                    {`-${hintChargedXp}`}
                  </Text>
                </View>
              ) : null}
            </View>

          </View>
        ) : (
          <>
            <Pressable onPress={() => setQuitOpen(true)} style={styles.quitBtn} accessibilityRole="button">
              <LogOut size={16} color="#475569" />
              <Text style={styles.quitBtnText}>Thoát</Text>
            </Pressable>
            <View style={styles.topBarCard}>
              <View style={styles.topBarProgressCol}>
                <View style={styles.topBarMetaRow}>
                  <Text numberOfLines={1} style={styles.topBarStepTitle}>{stepTitle}</Text>
                  <Text style={styles.topBarCount}>{`${index + 1}/${total}`}</Text>
                </View>
                <View style={styles.playProgressTrack}>
                  <Animated.View style={[styles.progressFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
                </View>
                {remainingMsg ? (
                  <Text numberOfLines={1} style={{ marginTop: 3, fontSize: 11, fontWeight: '700', color: '#475569' }}>
                    {remainingMsg}
                  </Text>
                ) : null}
              </View>
              {combo >= 2 ? (
                <Animated.View style={[styles.comboChip, { transform: [{ scale: comboPop }] }]} accessibilityLabel={`Combo ${combo} câu đúng liên tiếp`}>
                  <Flame size={14} color="#FFFFFF" fill="#FCD34D" />
                  <Text style={styles.comboText}>{`x${combo}`}</Text>
                </Animated.View>
              ) : null}
              {session.xpDisabled && !(isPathSession && walletXp !== null) ? (
                <View
                  style={[
                    styles.xpPill,
                    session.spacedReview
                      ? { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }
                      : { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
                  ]}
                >
                  <Text
                    style={[
                      styles.xpText,
                      { color: session.spacedReview ? '#15803D' : '#64748B', fontSize: 12 },
                    ]}
                  >
                    {session.spacedReview
                      ? `+${session.spacedRewardXp || 15} XP nếu ≥70%`
                      : session.review || session.path?.review
                        ? 'Ôn tập · 0 XP'
                        : '0 XP'}
                  </Text>
                </View>
              ) : walletXp !== null ? (
                <Pressable
                  onPress={() => setXpDetailOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel="Xem chi tiết XP lượt này và ví XP hôm nay"
                  style={[styles.xpPill, { overflow: 'hidden', borderWidth: 1, borderColor: '#FBBF24', backgroundColor: '#F59E0B', paddingHorizontal: 12, paddingVertical: 6 }]}
                >
                  <DewGradientFill colors={['#FBBF24', '#F59E0B', '#D97706']} direction="vertical" borderRadius={999} />
                  <Zap size={14} color={fixedColor('#451A03')} fill={fixedColor('#451A03')} style={{ zIndex: 1 }} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, zIndex: 1 }}>
                    <Text style={[styles.xpText, { color: fixedColor('#451A03'), fontWeight: '900' }]}>
                      {xpDisabled ? 'Ôn tập' : `+${earnedSessionXp} XP`}
                    </Text>
                    {!xpDisabled ? (
                      <Text style={[styles.xpSubText, { color: fixedColor('#78350F'), fontWeight: '800' }]}>{`· Ví ${walletXp}`}</Text>
                    ) : (
                      <Text style={[styles.xpSubText, { color: fixedColor('#78350F'), fontWeight: '800' }]}>· 0 XP</Text>
                    )}
                    {hintChargedXp > 0 ? (
                      <Text style={[styles.xpHintSpend, { color: fixedColor('#8B1A1A') }]} accessibilityLiveRegion="polite">{`−${hintChargedXp}`}</Text>
                    ) : null}
                  </View>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => setXpDetailOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel="Xem chi tiết XP lượt này và ví XP hôm nay"
                  style={[styles.xpPill, { overflow: 'hidden', borderWidth: 1, borderColor: '#FBBF24', backgroundColor: '#F59E0B' }]}
                >
                  <DewGradientFill colors={['#FBBF24', '#F59E0B', '#D97706']} direction="vertical" borderRadius={999} />
                  <Zap size={14} color={fixedColor('#451A03')} fill={fixedColor('#451A03')} style={{ zIndex: 1 }} />
                  <Text style={[styles.xpText, { color: fixedColor('#451A03'), fontWeight: '900', zIndex: 1 }]}>{`+${earnedSessionXp} XP`}</Text>
                </Pressable>
              )}
            </View>
          </>
        )}

        {xpDetailOpen ? (
          <View
            style={{
              marginTop: 8,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#FDE68A',
              backgroundColor: '#FFFBEB',
              padding: 12,
              gap: 8,
              shadowColor: '#0F172A',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.08,
              shadowRadius: 10,
              elevation: 4,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 12.5, fontWeight: '900', color: '#92400E' }}>
                Chi tiết 2 hệ XP
              </Text>
              <Pressable
                onPress={() => setXpDetailOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng chi tiết XP"
                style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: '#FEF3C7' }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400E' }}>Đóng</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>XP nhận lượt này</Text>
                <Text style={{ fontSize: 11, color: '#64748B' }}>Cộng vào XP học tập khi hoàn thành</Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '900', color: '#15803D' }}>
                {`+${earnedSessionXp} XP`}
              </Text>
            </View>
            <View style={{ height: 1, backgroundColor: '#FDE68A' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>Ví XP hôm nay</Text>
                <Text style={{ fontSize: 11, color: '#64748B' }}>Dùng trừ gợi ý / câu sai / thoát giữa chừng · Làm mới mỗi ngày</Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '900', color: (walletXp ?? 0) > 0 ? '#B45309' : brandScale[600] }}>
                {`${walletXp ?? 0} XP`}
              </Text>
            </View>
            <View style={{ height: 1, backgroundColor: '#FDE68A' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>XP học tập tích lũy</Text>
                <Text style={{ fontSize: 11, color: '#64748B' }}>Đua bảng xếp hạng & đổi quà Cửa hàng (không bị trừ khi sai)</Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '900', color: '#0369A1' }}>
                {`${studyXp.toLocaleString('vi-VN')} XP`}
              </Text>
            </View>
          </View>
        ) : null}

        <ComboBadge correctCombo={combo} bonusXp={comboBonusXp} visible={isGiaSuTinHoc24hPlay} />

        <Animated.View
          style={[
            styles.playQuestionCard,
            {
              overflow: 'hidden',
              opacity: questionSlide.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
              transform: [
                {
                  translateX: Animated.add(
                    shakeX,
                    questionSlide.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }),
                  ),
                },
              ],
            },
          ]}
        >
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, overflow: 'hidden' }}>
            <DewGradientFill colors={['#65E01B', '#22C55E', '#16A34A']} direction="horizontal" />
          </View>
          <DewWaterOrb size={24} opacity={0.65} style={{ position: 'absolute', top: 112, left: -10, zIndex: 1 }} />
          <DewWaterOrb size={28} opacity={0.6} style={{ position: 'absolute', top: 140, right: -12, zIndex: 1 }} />
          {!isGiaSuTinHoc24hPlay && !result && !isVideoQuestion ? (
            <Pressable
              onPress={() => { void askHint(); }}
              disabled={Boolean(reveal) || busy}
              style={[
                styles.hintCornerBtn,
                reveal ? styles.disabled : null,
              ]}
              accessibilityRole="button"
            >
              <Lightbulb size={PLAY_QUESTION_CHROME.icon.hintSize} color="#64748B" strokeWidth={PLAY_QUESTION_CHROME.icon.strokeWidth} />
              <Text style={styles.hintCornerBtnText}>
                {reveal ? 'Đã gợi ý' : xpDisabled ? 'Gợi ý' : `Gợi ý · −${hintCostXp}`}
              </Text>
            </Pressable>
          ) : null}
          <View style={[styles.promptRow, !isGiaSuTinHoc24hPlay && !result && !isVideoQuestion ? styles.promptRowHintPad : null]}>
            <View style={styles.promptMascotBox}>
              <Mascot mood={isVideoQuestion ? (videoCompleted ? 'happy' : 'idle') : mood} size={PLAY_QUESTION_CHROME.mascotSize.mobile} />
            </View>
            <View style={styles.flex}>
              <View style={styles.questionMetaRow}>
                <Text style={styles.questionEyebrow}>{PLAY_QUESTION_CHROME.label}</Text>
                <Text style={styles.questionMetaSep} aria-hidden>·</Text>
                <Text style={styles.playTypeChip} numberOfLines={1}>{meta.label}</Text>
              </View>
              <Text style={styles.playPrompt} maxFontSizeMultiplier={1.3}>
                {question.prompt}
              </Text>
            </View>
          </View>
          {isVideoQuestion ? (
            <View style={styles.videoStepWrap}>
              {(() => {
                const videoUnit: DpPathUnit = pathUnit || {
                  id: session.path?.unitId || '',
                  title: session.path?.unitTitle || 'Luyện tập',
                  description: '',
                  index: session.path?.unitIndex || 1,
                  state: 'active',
                  testedOut: false,
                  canTestOut: false,
                  pathNodes: [],
                  steps: [],
                  lesson: null,
                };
                return (
                  <PathVideoModal
                    key={`${session.id}:${question.id}`}
                    unit={videoUnit}
                    initialVideoId={question.video?.id || ''}
                    nodeKey={session.path?.pathNodeKey || ''}
                    topicId={session.topic?.id || ''}
                    userId={String(user?.id || '')}
                    xpTotal={profileXp ?? stats?.xpTotal ?? 0}
                    color={unitColor(videoUnit.index)}
                    play={play}
                    singleVideoOnly
                    inline
                    hideStudyTools
                    frameless
                    review={xpDisabled}
                    onWatched={async (videoId, metaInfo) => {
                      const targetUnitId = session.path?.unitId;
                      if (targetUnitId && videoId && !metaInfo?.initialSync) {
                        await dailyPracticeApi.videoWatched(targetUnitId, videoId);
                      }
                      setVideoDoneIds((prev) => ({ ...prev, [question.id]: true }));
                      if (metaInfo?.completedJustNow) {
                        setHintChargedXp(0);
                        play('correct');
                        setError('');
                      }
                    }}
                    onBuyXp={() => openAiPackagesModal(null)}
                  />
                );
              })()}
              {error ? <Text style={styles.errorInline}>{error}</Text> : null}
              <View style={[styles.videoGateNotice, videoCompleted && styles.videoGateNoticeDone]}>
                <Text style={[styles.videoGateNoticeText, videoCompleted && styles.videoGateNoticeTextDone]}>
                  {videoCompleted
                    ? ((question as { watched?: boolean }).watched
                      ? 'Video này bạn đã hoàn thành trước đó - đáp án đã được ghi nhớ ở trên, bạn có thể bấm tiếp tục ngay.'
                      : 'Đã xem video và trả lời đúng hết câu hỏi tương tác - bạn có thể chuyển sang câu tiếp theo.')
                    : 'Xem video và trả lời đúng tất cả mốc trắc nghiệm trong video để mở khóa câu tiếp theo.'}
                </Text>
              </View>
              <DuoButton
                variant={videoCompleted ? 'primary' : 'secondary'}
                size="md"
                text={videoCompleted ? (index + 1 >= total ? 'Hoàn thành' : 'Tiếp tục') : 'Hoàn thành video để tiếp tục'}
                icon={videoCompleted ? <ChevronRight size={18} color="#FFFFFF" /> : <Lock size={16} color="#94A3B8" />}
                disabled={!videoCompleted || busy}
                onPress={() => {
                  if (!videoCompleted || busy) return;
                  play('tap');
                  void next();
                }}
              />
            </View>
          ) : (
            <>
              {question.imageUrl ? <Image source={getMobileImageSource(question.imageUrl)} style={styles.image as ImageStyle} resizeMode="contain" /> : null}
              <View key={question.id} style={styles.answerArea}>
                {question.type === 'mcq' ? (
                  <McqQuestion
                    question={question}
                    reveal={reveal}
                    result={result}
                    chosen={typeof chosen === 'number' ? chosen : null}
                    onSubmit={submit}
                    play={play}
                  />
                ) : null}
                {question.type === 'truefalse' ? (
                  <TrueFalseQuestion
                    result={result}
                    chosen={typeof chosen === 'boolean' ? chosen : null}
                    onSubmit={submit}
                    play={play}
                  />
                ) : null}
                {question.type === 'order' ? <OrderQuestion {...props} /> : null}
                {question.type === 'match' ? <MatchQuestion {...props} /> : null}
                {question.type === 'fill' ? <FillQuestion {...props} /> : null}
                {question.type === 'sort' ? <SortQuestion {...props} /> : null}
                {question.type === 'ribbon_sim' ? (
                  <RibbonSimulatorQuestion
                    question={question}
                    reveal={reveal}
                    result={result}
                    onChange={setPending}
                    busy={busy}
                    play={play}
                  />
                ) : null}
              </View>
              {error ? <Text style={styles.errorInline}>{error}</Text> : null}

              {result ? (
                <MobileAnswerFeedback
                  question={question}
                  result={result}
                  confirmedXp={confirmedQuestionXp}
                  rewardKey={`${session.id}:${question.id}`}
                  feedbackTitle={title}
                  busy={busy}
                  play={play}
                  onNext={() => { void next(); }}
                  xpDisabled={xpDisabled}
                  explainOpen={explainOpen}
                  onExplainOpenChange={setExplainOpen}
                  isGiaSuTinHoc24h={isGiaSuTinHoc24hPlay}
                  combo={combo}
                  spokenLine={spokenLine}
                  user={user}
                  language={language === 'en' ? 'en' : 'vi'}
                />
              ) : null}

              {!result ? (
                <View style={styles.playCardFooter}>
                  {isGiaSuTinHoc24hPlay ? (
                    <Pressable
                      onPress={() => { void askHint(); }}
                      disabled={Boolean(reveal) || busy}
                      style={[
                        {
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          paddingHorizontal: 11,
                          paddingVertical: 8,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#E2E8F0',
                          backgroundColor: '#FFFFFF',
                        },
                        reveal ? styles.disabled : null,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={reveal ? 'Đã dùng gợi ý' : xpDisabled ? 'Gợi ý' : `Gợi ý, trừ ${hintCostXp} XP`}
                    >
                      <Lightbulb size={PLAY_QUESTION_CHROME.icon.hintSize} color={reveal ? '#94A3B8' : '#F59E0B'} strokeWidth={PLAY_QUESTION_CHROME.icon.strokeWidth} />
                      <Text style={styles.hintCornerBtnText}>
                        {reveal ? 'Đã gợi ý' : xpDisabled ? 'Gợi ý' : `Gợi ý · −${hintCostXp}`}
                      </Text>
                    </Pressable>
                  ) : null}
                  {!immediate ? (
                    <DuoButton
                      variant="primary"
                      size="md"
                      text="Kiểm tra"
                      icon={busy ? undefined : <CheckCircle2 size={18} color="#FFFFFF" />}
                      loading={busy}
                      haptic={false}
                      disabled={!pending || busy}
                      onPress={() => { void submit(pending); }}
                    />
                  ) : (
                    <Text style={[styles.selectAnswerHint, isGiaSuTinHoc24hPlay ? { textAlign: 'right', flexShrink: 1 } : null]}>
                      Chọn 1 đáp án bên trên
                    </Text>
                  )}
                </View>
              ) : null}
            </>
          )}
        </Animated.View>

        {!isVideoQuestion && hintText ? (
          <View style={[styles.hintRevealWrap, { marginTop: 12 }]} accessibilityLiveRegion="polite">
            <View
              style={[
                styles.hintBox,
                isGiaSuTinHoc24hPlay
                  ? {
                    backgroundColor: 'rgba(255, 255, 255, 0.96)',
                    borderColor: 'rgba(253, 230, 138, 0.9)',
                    borderRadius: 16,
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    shadowColor: '#0F172A',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.06,
                    shadowRadius: 10,
                    elevation: 2,
                  }
                  : null,
              ]}
            >
              <Lightbulb
                size={PLAY_QUESTION_CHROME.icon.hintSize}
                color={isGiaSuTinHoc24hPlay ? '#F59E0B' : '#64748B'}
                strokeWidth={PLAY_QUESTION_CHROME.icon.strokeWidth}
              />
              <Text style={styles.hintText}>{hintText}</Text>
            </View>
            {!isGiaSuTinHoc24hPlay && hintChargedXp > 0 ? (
              <Text style={styles.hintChargeLine}>{`Đã trừ −${hintChargedXp} XP từ ví của bạn.`}</Text>
            ) : null}
          </View>
        ) : null}

        {Platform.OS === 'web' && (!isGiaSuTinHoc24hPlay || playWindowWidth >= 1024) ? (
          <Text style={styles.shortcutLegend}>
            {isVideoQuestion
              ? 'Phím tắt: Enter tiếp tục sau khi hoàn thành video'
              : question.type === 'mcq'
                ? 'Phím tắt: 1–4 / A–D chọn đáp án · H gợi ý · Enter tiếp tục'
                : question.type === 'truefalse'
                  ? 'Phím tắt: 1–2 / A–B chọn Đúng hoặc Sai · H gợi ý · Enter tiếp tục'
                  : 'Phím tắt: H gợi ý · Enter kiểm tra / tiếp tục'}
          </Text>
        ) : null}

        {quitOpen ? (
          <QuitConfirm
            mode={quitMode}
            stats={stats}
            answered={answeredCount}
            total={total}
            stakeXp={stakeXp}
            quitLossXp={quitLossXp}
            mandatory={mandatory}
            busy={quitting}
            play={play}
            onStay={() => { setQuitOpen(false); setQuitMode('quit'); }}
            onQuit={() => { void confirmQuit(); }}
          />
        ) : null}
        {comboCelebration ? (
          <MobileComboCelebrationOverlay
            combo={comboCelebration}
            bonusXp={comboBonusXp}
            play={play}
            onDone={() => setComboCelebration(null)}
          />
        ) : null}
      </View>
    </DragProvider>
  );
}

// ── Màn kết quả ──────────────────────────────────────────────────────────────
function RelatedLessonCard({ lesson }: { lesson: DpRelatedLesson }) {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const open = () => navigation.navigate('MainTabs', {
    screen: 'DailyPractice',
    params: {
      resumeKey: Date.now(),
      resumeSubjectId: lesson.subjectId,
      resumeCourseId: lesson.courseId,
      resumeUnitId: lesson.unitId,
      resumeSectionId: lesson.sectionId,
    },
  });
  return (
    <View style={styles.relatedCard}>
      <View style={styles.relatedRow}>
        <View style={styles.relatedIcon}><PlayCircle size={24} color="#FFFFFF" /></View>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.relatedEyebrow}>
            {`${lesson.completed ? 'Ôn lại video liên quan' : 'Học tiếp video liên quan'} · ${lesson.subjectName}`}
          </Text>
          <Text numberOfLines={1} style={styles.relatedTitle}>{lesson.unitTitle}</Text>
          {lesson.itemTitle ? <Text numberOfLines={1} style={styles.muted}>{lesson.itemTitle}</Text> : null}
        </View>
      </View>
      <Pressable onPress={open} style={styles.primary} accessibilityRole="button">
        <PlayCircle size={18} color="#FFFFFF" />
        <Text style={styles.primaryText}>Xem video liên quan</Text>
      </Pressable>
    </View>
  );
}

function ResultView({ summary, play, starting, onReplay, onHome, onNextStep, onBuyXp }: {
  summary: DpSummary;
  play: (s: GameSound) => void;
  starting: boolean;
  onReplay: () => void;
  onHome: () => void;
  onNextStep: (next: DpNextStep) => void;
  /** Điều hướng đến màn mua gói khi free hết XP. */
  onBuyXp: () => void;
}) {
  const [showReview, setShowReview] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const pathResult = summary.path || null;
  const nextStep = pathResult?.passed ? pathResult.next : null;
  const good = summary.stars >= 2;
  const message = resultMessage(summary.stars);
  const stars = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  /** Lượt này không tính XP do hết 60 XP free/ngày. */
  const capReached = Boolean(summary.xpCapReached || summary.xpDisabled);
  /** Khi cap reached: chặn nút mở bài tiếp theo, chỉ cho ôn lại. */
  const canProceedToNext = nextStep && !summary.xpCapReached;
  const finishXp = practiceFinishXpDisplay(summary);

  useEffect(() => {
    Animated.stagger(180, stars.map((value, i) => Animated.spring(value, {
      toValue: i < summary.stars ? 1 : 0.6, friction: 4, tension: 120, useNativeDriver: USE_NATIVE_DRIVER,
    }))).start();
  }, [stars, summary.stars]);

  return (
    <View style={styles.gapLg}>
      <View style={[styles.resultCard, good ? styles.resultGood : styles.resultSoft]}>
        {good ? <Confetti count={30} spread={200} /> : null}
        <Mascot mood={good ? 'happy' : 'sad'} size={110} />
        <View style={styles.starsBig}>
          {stars.map((value, i) => (
            <Animated.View key={i} style={{ transform: [{ scale: value }] }}>
              <Star size={42} color={i < summary.stars ? '#F59E0B' : '#CBD5E1'} fill={i < summary.stars ? '#FBBF24' : '#E2E8F0'} />
            </Animated.View>
          ))}
        </View>
        <Text style={styles.resultTitle}>{message.title}</Text>
        <Text style={[styles.muted, styles.center]}>{message.text}</Text>
        <View style={styles.resultStats}>
          <View style={styles.resultStat}><Text style={[styles.resultValue, { color: '#15803D' }]}>{`${summary.correctCount}/${summary.total}`}</Text><Text style={styles.statLabel}>câu đúng</Text></View>
          <View style={styles.resultStat}>
            <Text style={[styles.resultValue, { color: !finishXp.positive ? '#16A34A' : finishXp.amount > 0 ? '#D97706' : '#64748B' }]}>
              {`${finishXp.prefix}${finishXp.amount}`}
            </Text>
            <Text style={styles.statLabel}>{summary.xpCapReached ? 'Đã hết XP hôm nay' : 'XP nhận được'}</Text>
          </View>
          <View style={styles.resultStat}>
            <View style={styles.inline}><Flame size={20} color="#EA580C" fill="#FDBA74" /><Text style={[styles.resultValue, { color: '#C2410C' }]}>{summary.stats.streak}</Text></View>
            <Text style={styles.statLabel}>{summary.streakIncreased ? 'chuỗi ngày tăng!' : 'ngày liên tiếp'}</Text>
          </View>
        </View>
      </View>

      {/* Banner hết XP free - chặn mở bài mới, kích thích mua gói */}
      {summary.xpCapReached ? (
        <View style={styles.resultCapBanner}>
          <View style={styles.xpCapBannerTop}>
            <Lock size={16} color="#15803D" />
            <Text style={styles.xpCapBannerTitle}>Đã dùng hết {DP_PLAN_XP_CAP.free} XP miễn phí hôm nay</Text>
          </View>
          <Text style={styles.xpCapBannerDesc}>
            {isNativeCompanionMode() ? (
              'Bạn đã hoàn thành hạn mức XP miễn phí hôm nay (làm mới lúc 00:00). Bạn vẫn có thể ôn lại các bài đã học để giữ vững chuỗi Streak!'
            ) : (
              <>
                {'Streak & tiến độ bài cũ vẫn được ghi nhận. Nhưng để '}
                <Text style={styles.xpCapBannerBold}>mở khóa bài tiếp theo</Text>
                {' bạn cần nâng cấp gói (+300 XP/ngày).'}
              </>
            )}
          </Text>
          {!isNativeCompanionMode() ? (
            <Pressable onPress={onBuyXp} style={styles.xpCapBannerBtn} accessibilityRole="button">
              <Crown size={16} color="#FFFFFF" />
              <Text style={styles.xpCapBannerBtnText}>Nâng cấp gói Google Meet ngay</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {pathResult ? <PathResultCard result={pathResult} /> : null}
      {summary.relatedLesson ? <RelatedLessonCard lesson={summary.relatedLesson} /> : null}

      {summary.review.length ? (
        <View style={styles.reviewAccordionCard}>
          <Pressable
            onPress={() => setShowReview((prev) => !prev)}
            style={({ pressed }) => [styles.reviewToggleBtn, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityState={{ expanded: showReview }}
          >
            <View style={styles.reviewToggleLeft}>
              <View style={styles.reviewToggleIconBox}>
                <Sparkles size={16} color="#D97706" />
              </View>
              <View style={styles.reviewToggleTitleWrap}>
                <Text style={styles.reviewToggleTitle}>Xem lại câu chưa đúng</Text>
                <Text style={styles.reviewToggleSub}>
                  {showReview
                    ? `Đang hiện ${summary.review.length} câu cần ôn lại`
                    : `Bấm để xem lại đáp án (${summary.review.length} câu)`}
                </Text>
              </View>
            </View>
            <View style={styles.reviewToggleAction}>
              <Text style={styles.reviewToggleActionText}>{showReview ? 'Thu gọn' : 'Xem lại'}</Text>
              {showReview ? <ChevronUp size={16} color="#B45309" /> : <ChevronDown size={16} color="#B45309" />}
            </View>
          </Pressable>

          {showReview ? (
            <View style={styles.reviewListBody}>
              {summary.review.map((item, idx) => {
                const answerText = String(item.correctAnswer?.text || '').trim();
                const followUp = reviewItemFollowUpLine(item);
                return (
                  <View key={item.id || idx} style={styles.reviewItem}>
                    <Text style={styles.reviewPrompt}>{item.prompt}</Text>
                    {answerText ? (
                      <Text style={styles.reviewAnswer}>{`✓ ${answerText}`}</Text>
                    ) : followUp ? (
                      <Text style={styles.reviewExplain}>{followUp}</Text>
                    ) : null}
                    {answerText && followUp ? <Text style={styles.reviewExplain}>{followUp}</Text> : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      <ShareTriggerButton
        onPress={() => {
          play('tap');
          setShareOpen(true);
        }}
        label="Chia sẻ thành tích"
      />

      <View style={styles.row}>
        <Pressable onPress={onHome} style={[styles.secondary, styles.flex]} accessibilityRole="button">
          <ArrowLeft size={18} color={colors.ink} />
          <Text style={styles.secondaryText}>{pathResult ? 'Về lộ trình' : 'Chủ đề khác'}</Text>
        </Pressable>
        {canProceedToNext ? (
          <Pressable onPress={() => onNextStep(nextStep)} disabled={starting} style={[styles.primary, styles.flex, starting && styles.disabled]} accessibilityRole="button">
            {starting ? <ActivityIndicator color="#FFFFFF" /> : <Play size={18} color="#FFFFFF" />}
            <Text numberOfLines={1} style={styles.primaryText}>{`Tiếp: ${nextStep.stepLabel}`}</Text>
          </Pressable>
        ) : capReached && nextStep && !isNativeCompanionMode() ? (
          /* Có bài tiếp nhưng hết XP - hiện nút mua thay nút tiếp */
          <Pressable onPress={onBuyXp} style={[styles.primary, styles.flex, { backgroundColor: '#7C3AED' } as never]} accessibilityRole="button">
            <Crown size={18} color="#FFFFFF" />
            <Text style={styles.primaryText}>Mua gói để tiếp</Text>
          </Pressable>
        ) : (
          <Pressable onPress={onReplay} disabled={starting} style={[styles.primary, styles.flex, starting && styles.disabled]} accessibilityRole="button">
            <RotateCcw size={18} color="#FFFFFF" />
            <Text style={styles.primaryText}>{pathResult && !pathResult.passed ? 'Làm lại' : 'Ôn lại'}</Text>
          </Pressable>
        )}
      </View>
      <ShareAchievementModal
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        data={buildPracticeShareData(summary) as ShareAchievementData}
      />
    </View>
  );
}

type PracticePick =
  | { mode: 'free'; topicId: string; difficulty: DpDifficulty }
  | { mode: 'path'; unitId: string; nodeKey: string; step: DpStepKey; testOut: boolean; review?: boolean }
  | { mode: 'spaced' };

/** Luyện tập hằng ngày kiểu trò chơi - cùng API, luật chơi với web. */
function shuffleList<T>(list: T[]): T[] {
  if (!Array.isArray(list)) return [];
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isPathPickCompleted(pathTopics: DpTopicPath[], pick: PracticePick | null): boolean {
  if (!pick || pick.mode !== 'path' || pick.testOut) return false;
  for (const t of pathTopics || []) {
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

function clientStakeMeta(pick: PracticePick | null) {
  if (pick?.mode !== 'path') return null;
  if (pick.review) return { stakeXp: 0, testOut: false, review: true };
  if (pick.testOut) return { stakeXp: TEST_OUT_XP, testOut: true, review: false };
  return { stakeXp: SESSION_STAKE_XP, testOut: false, review: false };
}

export function DailyPracticeScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const route = useRoute<RouteProp<AppStackParamList, 'DailyPractice'>>();
  const linkedTopicId = route.params?.topicId || '';
  const linkedCourseId = String(route.params?.courseId || '').trim();
  const dewStudentId = String(user?.id || (user as { _id?: string } | null)?._id || '').trim();
  const play = useGameSounds();
  const [topics, setTopics] = useState<DpTopic[]>([]);
  const [stats, setStats] = useState<DpStats | null>(null);
  const [spacedRepetition, setSpacedRepetition] = useState<DpSpacedRepetitionSummary | null>(null);
  const [placementOpen, setPlacementOpen] = useState(false);
  const [placementResult, setPlacementResult] = useState<PlacementResult | null>(null);
  const [recommendedTopic, setRecommendedTopic] = useState<{ id: string; seq: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [session, setSession] = useState<DpSession | null>(null);
  const [summary, setSummary] = useState<DpSummary | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [finishRematchOpen, setFinishRematchOpen] = useState(false);
  const [quitRequestSeq, setQuitRequestSeq] = useState(0);
  const [lastPick, setLastPick] = useState<PracticePick | null>(null);
  const [starting, setStarting] = useState(false);
  const [scrollEnabled, setScrollEnabled] = useState(true);
  useEffect(() => {
    if (!session) setScrollEnabled(true);
  }, [session]);
  const isGiaSuTinHoc24hStudent = isFreePortalMenu(user);
  useEffect(() => {
    if (isGiaSuTinHoc24hStudent && user?.id) {
      void hydrateGiaSuTinHoc24hMascotCache(user.id);
    }
  }, [isGiaSuTinHoc24hStudent, user]);
  const [dewVisibleClasses, setDewVisibleClasses] = useState<GiaSuTinHoc24hClassItem[]>([]);
  const [trialCourseIds, setTrialCourseIds] = useState<string[]>([]);
  const [activeCourseId, setActiveCourseId] = useState('');
  const [mode, setMode] = useState<PracticeMode>(() => (isGiaSuTinHoc24hStudent ? 'path' : 'free'));
  const [pathTopics, setPathTopics] = useState<DpTopicPath[]>([]);
  const completedSubjectsForModal = useMemo(
    () => (isGiaSuTinHoc24hStudent ? getCompletedRegisteredSubjects(pathTopics, dewVisibleClasses) : []),
    [isGiaSuTinHoc24hStudent, pathTopics, dewVisibleClasses],
  );
  const [pathActiveTopicId, setPathActiveTopicId] = useState('');
  const [pathCanTestOut, setPathCanTestOut] = useState(true);
  const [pathLoading, setPathLoading] = useState(isGiaSuTinHoc24hStudent);
  const [pathError, setPathError] = useState('');
  const [stakePrompt, setStakePrompt] = useState<{
    pick: Extract<PracticePick, { mode: 'path' }>;
    stakeXp: number;
    testOut: boolean;
    review: boolean;
  } | null>(null);
  const [welcomeTarget, setWelcomeTarget] = useState<{
    topicId: string;
    unit: DpPathUnit;
    level: DpPathStep | null;
    kind: string;
    nodeKey: string;
    step: DpStepKey;
  } | null>(null);
  const [requestedLesson, setRequestedLesson] = useState<{
    unit: DpPathUnit;
    level?: DpPathStep | null;
    nodeKey: string;
  } | null>(null);
  const [pendingWatchStage, setPendingWatchStage] = useState(false);
  const [pendingResume, setPendingResume] = useState<PendingPathResume | null>(null);
  const [pendingCenterSubjectId, setPendingCenterSubjectId] = useState('');
  const [pendingCenterUnitId, setPendingCenterUnitId] = useState('');
  const [pendingCenterSectionId, setPendingCenterSectionId] = useState('');
  const consumeCenterSubject = useCallback(() => {
    setPendingCenterSubjectId('');
    setPendingCenterUnitId('');
    setPendingCenterSectionId('');
  }, []);
  const handledResumeKeyRef = useRef(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const practiceLockRef = useRef(false);
  const afterFinishModalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (afterFinishModalTimerRef.current) clearTimeout(afterFinishModalTimerRef.current);
  }, []);
  const runAfterFinishModalDismiss = useCallback((fn: () => void) => {
    if (afterFinishModalTimerRef.current) {
      clearTimeout(afterFinishModalTimerRef.current);
      afterFinishModalTimerRef.current = null;
    }
    if (Platform.OS === 'ios') {
      afterFinishModalTimerRef.current = setTimeout(() => {
        afterFinishModalTimerRef.current = null;
        fn();
      }, 340);
    } else {
      fn();
    }
  }, []);

  const applyStats = useCallback((statsPatch?: Partial<DpStats> | null) => {
    if (!statsPatch) return;
    setStats((prev) => {
      const next = { ...(prev || ({} as DpStats)), ...statsPatch };
      if (typeof next.xpTotal === 'number') {
        next.xpEmpty = next.xpTotal < SESSION_STAKE_XP;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let alive = true;
    void readPlacementResult(user?.id).then((loaded) => {
      if (alive) setPlacementResult(loaded);
    });
    return () => { alive = false; };
  }, [user?.id]);

  // Chào mời nâng cấp Meet cho tài khoản miễn phí - đồng bộ Web DailyPracticePage
  useEffect(() => {
    if (!isFreePortalMenu(user) || session) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const studentId = String(user?.id || user?._id || 'student').trim();
    const today = (() => {
      try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      } catch {
        return new Date().toISOString().slice(0, 10);
      }
    })();
    subscriptionApi.overview()
      .then((data) => {
        if (cancelled) return;
        const sub = data?.subscription;
        if (sub?.meetLifetime || sub?.state === 'active') return;
        let storageKey = `cms_meet_offer:${studentId}:${today}`;
        if (sub?.state === 'expiring') {
          const days = Math.max(1, Number(sub.daysLeft) || 1);
          const milestone = days <= 1 ? 1 : 7;
          storageKey = `cms_meet_remind:${studentId}:${sub.expiresAt}:${milestone}`;
        }
        AsyncStorage.getItem(storageKey)
          .then((seen) => {
            if (cancelled || seen === '1') return;
            timer = setTimeout(() => {
              if (cancelled) return;
              void AsyncStorage.setItem(storageKey, '1').catch(() => { });
            }, 5000);
          })
          .catch(() => { });
      })
      .catch(() => { });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [user, session]);

  const load = useCallback((silent = false, force = false) => {
    if (!silent) setLoading(true);
    dailyPracticeApi.overview(force ? { force: true } : undefined)
      .then((data) => {
        setTopics(data.topics);
        setStats(() => {
          const s = { ...data.stats };
          if (typeof s.xpTotal === 'number') s.xpEmpty = s.xpTotal < SESSION_STAKE_XP;
          return s;
        });
        setSpacedRepetition(data.spacedRepetition || data.stats?.spacedRepetition || null);
        setError('');
      })
      .catch((err: unknown) => {
        if (!silent) setError(err instanceof Error ? err.message : 'Không tải được luyện tập hằng ngày');
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);
  const loadPath = useCallback((silent = false, force = false) => {
    if (!isGiaSuTinHoc24hStudent) {
      setPathTopics([]);
      setPathActiveTopicId('');
      setPathCanTestOut(false);
      setPathError('');
      setPathLoading(false);
      return;
    }
    if (!silent) setPathLoading(true);
    dailyPracticeApi.path(force ? { force: true } : undefined)
      .then((data) => {
        setPathTopics(data.topics);
        setPathActiveTopicId(String(data.activeTopicId || '').trim());
        setPathCanTestOut(data.canTestOut !== false);
      })
      .catch((err: unknown) => {
        if (!silent) setPathError(err instanceof Error ? err.message : 'Không tải được lộ trình luyện tập');
      })
      .finally(() => {
        if (!silent) setPathLoading(false);
      });
  }, [isGiaSuTinHoc24hStudent]);
  useEffect(() => {
    if (!isGiaSuTinHoc24hStudent || !dewStudentId) {
      setTrialCourseIds([]);
      return undefined;
    }
    let alive = true;
    void Promise.all([readTrialCourseIds(dewStudentId), readActiveCourseId(dewStudentId)]).then(([ids, storedActive]) => {
      if (!alive) return;
      setTrialCourseIds(ids);
      if (!linkedCourseId && storedActive) {
        setActiveCourseId((prev) => prev || storedActive);
      }
    });
    const sub = DeviceEventEmitter.addListener(
      GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT,
      (payload?: { studentId?: string; trialIds?: string[]; activeCourseId?: string }) => {
        if (!alive) return;
        if (payload?.studentId && payload.studentId !== dewStudentId) return;
        if (Array.isArray(payload?.trialIds)) {
          setTrialCourseIds(payload.trialIds);
        }
        if (typeof payload?.activeCourseId === 'string' && payload.activeCourseId.trim()) {
          setActiveCourseId(payload.activeCourseId.trim());
        }
      },
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, [isGiaSuTinHoc24hStudent, dewStudentId, linkedCourseId]);

  useEffect(() => {
    if (!isGiaSuTinHoc24hStudent || !linkedCourseId) return;
    setActiveCourseId(linkedCourseId);
    void writeActiveCourseId(dewStudentId, linkedCourseId);
  }, [isGiaSuTinHoc24hStudent, linkedCourseId, dewStudentId]);

  const loadDewClasses = useCallback(() => {
    if (!isGiaSuTinHoc24hStudent) {
      setDewVisibleClasses([]);
      return;
    }
    giaSuTinHoc24hClassApi.myVisible()
      .then((res) => {
        const items = Array.isArray(res?.data) ? res.data : [];
        setDewVisibleClasses(items);
        if (dewStudentId) {
          items.forEach((cls) => {
            if (cls?.accessLevel === 'full') {
              const cid = String(cls._id || cls.id || '').trim();
              if (cid) void removeTrialCourseId(dewStudentId, cid);
            }
          });
        }
      })
      .catch(() => { });
  }, [isGiaSuTinHoc24hStudent, dewStudentId]);

  useEffect(() => {
    if (!isGiaSuTinHoc24hStudent || !dewVisibleClasses.length) return;
    const merged = mergeEnrolledAndTrialCourses(dewVisibleClasses, trialCourseIds);
    setActiveCourseId((prev) => {
      const has = (id: string) => Boolean(id) && merged.some((c) => String(c.id || c._id) === id);
      if (linkedCourseId && has(linkedCourseId)) return linkedCourseId;
      if (has(prev)) return prev;
      const first = merged[0];
      return first ? String(first.id || first._id || '') : '';
    });
  }, [isGiaSuTinHoc24hStudent, dewVisibleClasses, trialCourseIds, linkedCourseId]);

  const handleChangeCourseId = useCallback((nextId: string) => {
    const clean = String(nextId || '').trim();
    setActiveCourseId(clean);
    void writeActiveCourseId(dewStudentId, clean);
  }, [dewStudentId]);
  useEffect(() => { load(false); loadPath(false); loadDewClasses(); }, [load, loadPath, loadDewClasses]);

  useEffect(() => {
    if (!isGiaSuTinHoc24hStudent || !stats) return;
    void syncSmartStreakReminders({
      playedToday: Boolean(stats.playedToday),
      streak: Number(stats.streak) || 0,
    }).catch(() => { });
  }, [isGiaSuTinHoc24hStudent, stats?.playedToday, stats?.streak]);

  useEffect(() => {
    if (!isGiaSuTinHoc24hStudent) return undefined;
    const onDewClassChanged = () => {
      loadDewClasses();
      load(true, true);
      loadPath(true, true);
    };
    const sub1 = DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_PAID, onDewClassChanged);
    const sub2 = DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_EXPIRED, onDewClassChanged);
    return () => {
      sub1.remove();
      sub2.remove();
    };
  }, [isGiaSuTinHoc24hStudent, loadDewClasses, load, loadPath]);

  const didFocusSyncRef = useRef(false);
  const lastFocusSyncAtRef = useRef(0);
  useFocusEffect(useCallback(() => {
    if (!didFocusSyncRef.current) {
      didFocusSyncRef.current = true;
      lastFocusSyncAtRef.current = Date.now();
      return;
    }
    const now = Date.now();
    if (now - lastFocusSyncAtRef.current < 4000) return;
    lastFocusSyncAtRef.current = now;
    load(true, true);
    loadPath(true, true);
    loadDewClasses();
  }, [load, loadPath, loadDewClasses]));

  useEffect(() => {
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        load(true, true);
        loadPath(true, true);
        loadDewClasses();
      }
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
      const onForeground = () => {
        if (document.visibilityState !== 'hidden') {
          load(true, true);
          loadPath(true, true);
          loadDewClasses();
        }
      };
      window.addEventListener('focus', onForeground);
      document.addEventListener('visibilitychange', onForeground);
      return () => {
        appSub.remove();
        window.removeEventListener('focus', onForeground);
        document.removeEventListener('visibilitychange', onForeground);
      };
    }
    return () => {
      appSub.remove();
    };
  }, [load, loadPath, loadDewClasses]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(DAILY_PRACTICE_STATS_EVENT, (detail?: Partial<DpStats> & { stats?: Partial<DpStats>; xpTotal?: number | null }) => {
      if (!detail) return;
      const nextPatch = detail.stats || detail;
      applyStats({
        ...nextPatch,
        ...(typeof detail.xpTotal === 'number' ? { xpTotal: detail.xpTotal } : {}),
      });
    });
    const reloadOnUnlock = () => {
      load(true, true);
      loadPath(true, true);
      loadDewClasses();
    };
    const unlockSubs = [
      DeviceEventEmitter.addListener('mobile:free-portal-unlocked', reloadOnUnlock),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.FREE_PORTAL_UNLOCKED, reloadOnUnlock),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.FREE_PORTAL_LOCKED, reloadOnUnlock),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.SUBSCRIPTION_UPDATED, reloadOnUnlock),
    ];
    return () => {
      sub.remove();
      unlockSubs.forEach((s) => s.remove());
    };
  }, [applyStats, load, loadPath, loadDewClasses]);

  const begin = useCallback(async (pick: PracticePick) => {
    setStarting(true);
    setError('');
    setPathError('');
    try {
      const data = pick.mode === 'spaced'
        ? await dailyPracticeApi.startSpacedReview()
        : pick.mode === 'path'
          ? await dailyPracticeApi.startPath(pick.unitId, pick.step, pick.testOut, pick.nodeKey || '', { review: pick.review })
          : await dailyPracticeApi.start(pick.topicId, pick.difficulty);
      setStakePrompt(null);
      setLastPick(pick);
      setSummary(null);
      setSession({
        ...data,
        questions: data.preserveOrder ? (data.questions || []) : shuffleList(data.questions),
      });
      if (typeof data.profileXp === 'number') applyStats({ xpTotal: data.profileXp });
      load(true);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không bắt đầu được lượt chơi';
      if (pick.mode === 'path') {
        setStakePrompt(null);
        setPathError(message);
        setSummary(null);
        loadPath();
        Alert.alert('Không bắt đầu được lượt chơi', message);
      } else {
        setError(message);
      }
    } finally {
      setStarting(false);
    }
  }, [applyStats, load, loadPath]);

  const queueBegin = useCallback((pick: PracticePick) => {
    const resolvedPick: PracticePick = pick.mode === 'path' && !pick.testOut
      ? { ...pick, review: Boolean(pick.review || isPathPickCompleted(pathTopics, pick)) }
      : pick;
    const meta = clientStakeMeta(resolvedPick);
    if (!meta || resolvedPick.mode !== 'path') {
      void begin(resolvedPick);
      return;
    }
    setStakePrompt({
      pick: resolvedPick,
      stakeXp: meta.stakeXp,
      testOut: meta.testOut,
      review: meta.review,
    });
  }, [begin, pathTopics]);

  const start = (topicId: string, difficulty: DpDifficulty) => void begin({ mode: 'free', topicId, difficulty });
  const startSpacedReview = () => { void begin({ mode: 'spaced' }); };
  const startStep = (unitId: string, nodeKey: string, step: DpStepKey, testOut = false, opts: { review?: boolean } = {}) => {
    queueBegin({ mode: 'path', unitId, nodeKey: nodeKey || '', step, testOut, review: opts.review === true });
  };
  /** Nút "Học tiếp": bắt đầu lượt không trừ XP nên vào thẳng câu hỏi, không qua hộp chuẩn bị. */
  const startNextDirect = useCallback((topic: DpTopicPath) => {
    const target = continuePracticeTarget(topic);
    if (!target) return false;
    if (target.kind === 'lesson' && target.level) {
      setRequestedLesson(target);
      return true;
    }
    const pick: PracticePick = { mode: 'path', unitId: target.unit.id, nodeKey: target.nodeKey, step: target.step, testOut: false };
    void begin({ ...pick, review: isPathPickCompleted(pathTopics, pick) });
    return true;
  }, [begin, pathTopics]);
  const quickStart = (preferredTopic?: DpTopicPath | null) => {
    const remembered = pickActivePathTopic(
      { topics: pathTopics, activeTopicId: pathActiveTopicId },
      linkedTopicId,
      pathActiveTopicId,
    );
    const target = (preferredTopic?.next ? preferredTopic : null)
      || (remembered?.next ? remembered : null)
      || (linkedTopicId ? pathTopics.find((t) => t.topic.id === linkedTopicId && t.next) : null)
      || pathTopics.find((t) => t.next);
    if (target?.next) {
      setMode('path');
      // Chỉ tài khoản miễn phí vào thẳng câu hỏi; tài khoản trung tâm vẫn qua hộp chuẩn bị.
      if (isGiaSuTinHoc24hStudent) startNextDirect(target);
      else startStep(target.next.unitId, target.next.nodeKey || 'practice-1', target.next.step, false);
      return;
    }
    if (isGiaSuTinHoc24hStudent) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (topics[0]) {
      setMode('free');
      start(topics[0].id, 'easy');
    }
  };
  useEffect(() => {
    const resumeKey = route.params?.resumeKey || 0;
    if (resumeKey && handledResumeKeyRef.current !== resumeKey) {
      handledResumeKeyRef.current = resumeKey;
      if (!isGiaSuTinHoc24hStudent) {
        setMode('free');
        if (route.params?.resumeSubjectId) {
          setPendingCenterSubjectId(String(route.params.resumeSubjectId));
        }
        if (route.params?.resumeUnitId) {
          setPendingCenterUnitId(String(route.params.resumeUnitId));
        }
        if (route.params?.resumeSectionId) {
          setPendingCenterSectionId(String(route.params.resumeSectionId));
        }
        navigation.setParams({
          resumeKey: undefined,
          resumeSubjectId: undefined,
          resumeCourseId: undefined,
          resumeUnitId: undefined,
          resumeSectionId: undefined,
          resumeAtSec: undefined,
        } as never);
        return;
      }
      setMode('path');
      if (!session) {
        setCelebrating(false);
        setSummary(null);
      }
      setPendingResume({
        key: resumeKey,
        topicId: route.params?.topicId,
        unitId: route.params?.resumeUnitId,
        nodeKey: route.params?.resumeNodeKey,
        sectionId: route.params?.resumeSectionId,
        videoId: route.params?.resumeVideoId,
        atSec: route.params?.resumeAtSec,
        watchStage: route.params?.watch === 'stage',
      });
      navigation.setParams({
        resumeKey: undefined,
        resumeUnitId: undefined,
        resumeNodeKey: undefined,
        resumeSectionId: undefined,
        resumeVideoId: undefined,
        resumeAtSec: undefined,
        watch: undefined,
      } as never);
      return;
    }
    if (!isGiaSuTinHoc24hStudent && route.params?.resumeSubjectId) {
      setMode('free');
      setPendingCenterSubjectId(String(route.params.resumeSubjectId));
      if (route.params?.resumeUnitId) setPendingCenterUnitId(String(route.params.resumeUnitId));
      if (route.params?.resumeSectionId) setPendingCenterSectionId(String(route.params.resumeSectionId));
      navigation.setParams({
        resumeSubjectId: undefined,
        resumeCourseId: undefined,
        resumeUnitId: undefined,
        resumeSectionId: undefined,
      } as never);
      return;
    }
    if (route.params?.watch === 'stage' && isGiaSuTinHoc24hStudent) {
      setMode('path');
      setPendingWatchStage(true);
      navigation.setParams({ watch: undefined } as never);
    }
  }, [
    route.params?.resumeKey,
    route.params?.resumeSubjectId,
    route.params?.topicId,
    route.params?.resumeUnitId,
    route.params?.resumeNodeKey,
    route.params?.resumeSectionId,
    route.params?.resumeVideoId,
    route.params?.resumeAtSec,
    route.params?.watch,
    navigation,
    session,
    isGiaSuTinHoc24hStudent,
  ]);

  useEffect(() => {
    if (!isGiaSuTinHoc24hStudent || route.params?.practice !== 'stage' || session || summary || pathLoading || !pathTopics.length) return;
    if (practiceLockRef.current) return;
    const topic = pathTopics.find((item) => continuePracticeTarget(item));
    const target = topic ? continuePracticeTarget(topic) : null;
    practiceLockRef.current = true;
    navigation.setParams({ practice: undefined } as never);
    setMode('path');
    if (!target) {
      practiceLockRef.current = false;
      return;
    }
    void takeWelcomeBackTurn(String(user?.id || user?._id || '')).then((shouldWelcome) => {
      if (shouldWelcome) {
        setWelcomeTarget(target);
        return;
      }
      if (target.kind === 'lesson' && target.level) {
        setRequestedLesson(target);
        practiceLockRef.current = false;
        return;
      }
      queueBegin({ mode: 'path', unitId: target.unit.id, nodeKey: target.nodeKey, step: target.step, testOut: false });
      practiceLockRef.current = false;
    });
  }, [route.params?.practice, navigation, session, summary, pathLoading, pathTopics, queueBegin, user?.id, user?._id]);

  useEffect(() => {
    if (!isGiaSuTinHoc24hStudent || route.params?.practice !== 'next') return;
    if (session) {
      // Đang làm dở một lượt: giữ nguyên câu hiện tại.
      navigation.setParams({ practice: undefined } as never);
      return;
    }
    if (pathLoading || !pathTopics.length || practiceLockRef.current) return;
    navigation.setParams({ practice: undefined } as never);
    setMode('path');
    setCelebrating(false);
    setSummary(null);
    const wanted = pickActivePathTopic({ topics: pathTopics, activeTopicId: pathActiveTopicId }, linkedTopicId, pathActiveTopicId);
    const topic = (wanted && continuePracticeTarget(wanted)) ? wanted : pathTopics.find((item) => continuePracticeTarget(item));
    if (topic) startNextDirect(topic);
  }, [route.params?.practice, navigation, session, pathLoading, pathTopics, pathActiveTopicId, linkedTopicId, isGiaSuTinHoc24hStudent, startNextDirect]);

  const enterWelcome = () => {
    const target = welcomeTarget;
    if (!target) return;
    setWelcomeTarget(null);
    if (target.kind === 'lesson' && target.level) {
      setRequestedLesson(target);
      practiceLockRef.current = false;
      return;
    }
    queueBegin({ mode: 'path', unitId: target.unit.id, nodeKey: target.nodeKey, step: target.step, testOut: false });
    practiceLockRef.current = false;
  };

  const resumeMilestoneAfterPractice = (preferNext: boolean, activeSession?: DpSession | null) => {
    const pathPick = lastPick?.mode === 'path' ? lastPick : null;
    const unitId = summary?.path?.unitId || activeSession?.path?.unitId || pathPick?.unitId || '';
    const nodeKey = (summary?.path as { pathNodeKey?: string } | null | undefined)?.pathNodeKey
      || activeSession?.path?.pathNodeKey
      || pathPick?.nodeKey
      || 'study';
    const step = summary?.path?.step || activeSession?.path?.step || pathPick?.step || 'learn';
    const isTestOut = Boolean(summary?.path?.testOut ?? activeSession?.path?.testOut ?? pathPick?.testOut);

    if (!isTestOut && unitId) {
      const matchedTopic = pathTopics.find((t) => t.units?.some((u) => u.id === unitId));
      const matchedUnit = matchedTopic?.units?.find((u) => u.id === unitId);
      const matchedNode = matchedUnit?.pathNodes?.find((n) => n.key === nodeKey);
      const currDiff: DpDifficulty = step === 'challenge' ? 'hard' : step === 'practice' ? 'medium' : 'easy';
      const resumeTopicId = matchedTopic?.topic?.id;

      if (matchedNode && (matchedNode.kind === 'study' || matchedNode.icon === 'book')) {
        setCelebrating(false);
        setSummary(null);
        setPathError('');
        load(true);
        loadPath(true);

        if (preferNext && (summary?.path?.passed || summary?.xpDisabled)) {
          const doneSet = new Set(matchedUnit?.completedSections || []);
          doneSet.add(`${matchedNode.key}:${currDiff}:practice`);

          const levelCfg = matchedNode.levelConfigs?.[currDiff];
          const hiddenCurr = new Set(levelCfg?.hiddenSections || []);
          const secOrder = ((levelCfg?.sectionOrder?.length
            ? levelCfg.sectionOrder
            : ['content', 'file', 'video', 'practice']) as DpSectionKey[])
            .filter((k) => !hiddenCurr.has(k) && levelCfg?.sectionLocks?.[k] !== 'locked');
          const pIdx = secOrder.indexOf('practice');
          const nextInCurrDiff = pIdx >= 0
            ? secOrder.slice(pIdx + 1).find((k) => !doneSet.has(`${matchedNode.key}:${currDiff}:${k}`))
            : undefined;

          if (nextInCurrDiff) {
            setPendingResume({
              key: Date.now(),
              topicId: resumeTopicId,
              unitId,
              nodeKey,
              sectionId: `${currDiff}:${nextInCurrDiff}`,
            });
            return;
          }

          const isNodeDiffDone = (diff: DpDifficulty) => {
            const c = matchedNode.levelConfigs?.[diff];
            if (!c) return diff !== 'easy';
            const hidden = new Set(c.hiddenSections || []);
            const secs = (c.sectionOrder?.length
              ? c.sectionOrder
              : (['content', 'file', 'video', 'practice'] as DpSectionKey[]))
              .filter((k) => !hidden.has(k) && c.sectionLocks?.[k] !== 'locked');
            return !secs.length || secs.every((k) => doneSet.has(`${matchedNode.key}:${diff}:${k}`));
          };

          const allNodeDone = isNodeDiffDone('easy') && isNodeDiffDone('medium') && isNodeDiffDone('hard');
          const nextStep = summary?.path?.next;
          if (allNodeDone && nextStep && (nextStep.unitId !== unitId || nextStep.nodeKey !== nodeKey)) {
            const nextTopic = pathTopics.find((t) => t.units?.some((u) => u.id === nextStep.unitId));
            const nextUnit = nextTopic?.units?.find((u) => u.id === nextStep.unitId);
            const nextNode = nextUnit?.pathNodes?.find((n) => n.key === nextStep.nodeKey);
            if (nextNode && (nextNode.kind === 'study' || nextNode.icon === 'book')) {
              setPendingResume({
                key: Date.now(),
                topicId: nextTopic?.topic?.id || resumeTopicId,
                unitId: nextStep.unitId,
                nodeKey: nextStep.nodeKey,
              });
              return;
            }
            runAfterFinishModalDismiss(() => {
              startStep(nextStep.unitId, nextStep.nodeKey || 'study', nextStep.step);
            });
            return;
          }

          setPendingResume({
            key: Date.now(),
            topicId: resumeTopicId,
            unitId,
            nodeKey,
          });
          return;
        }

        setPendingResume({
          key: Date.now(),
          topicId: resumeTopicId,
          unitId,
          nodeKey,
          sectionId: currDiff,
        });
        return;
      }
    }

    if (preferNext && summary?.path?.passed && summary.path.next) {
      const nextStep = summary.path.next;
      setCelebrating(false);
      setSummary(null);
      runAfterFinishModalDismiss(() => {
        startStep(nextStep.unitId, nextStep.nodeKey || 'study', nextStep.step);
      });
      return;
    }

    setCelebrating(false);
    setSummary(null);
    setPathError('');
    load();
    loadPath();
  };

  const goHome = () => {
    resumeMilestoneAfterPractice(false);
  };

  const handleFinishContinue = () => {
    resumeMilestoneAfterPractice(true);
  };

  const finishRematchStakeXp = summary?.xpDisabled ? 0 : (
    summary?.path?.testOut ? TEST_OUT_XP
      : (summary?.recovery ? 0 : ((summary?.total || 10) * QUESTION_STAKE_XP))
  );

  const resolveReplayPick = useCallback((): PracticePick | null => {
    const pathResult = summary?.path;
    const fallbackPick: PracticePick | null = pathResult?.unitId
      ? {
        mode: 'path',
        unitId: pathResult.unitId,
        nodeKey: (pathResult as { pathNodeKey?: string }).pathNodeKey || 'study',
        step: pathResult.step || 'learn',
        testOut: Boolean(pathResult.testOut),
      }
      : null;
    const basePick = lastPick || fallbackPick;
    if (!basePick) return null;
    if (basePick.mode === 'path') {
      return { ...basePick, review: Boolean(pathResult?.passed) };
    }
    return basePick;
  }, [lastPick, summary]);

  const handleFinishReplay = () => {
    if (starting) return;
    const replayPick = resolveReplayPick();
    if (!replayPick) {
      setFinishRematchOpen(false);
      setCelebrating(false);
      setSummary(null);
      return;
    }
    setFinishRematchOpen(false);
    setCelebrating(false);
    setSummary(null);
    void begin(replayPick);
  };

  const handleFinishRelatedVideo = () => {
    const lesson = summary?.relatedLesson;
    if (!lesson) return;
    navigation.navigate('MainTabs', {
      screen: 'DailyPractice',
      params: {
        resumeKey: Date.now(),
        resumeSubjectId: lesson.subjectId,
        resumeCourseId: lesson.courseId,
        resumeUnitId: lesson.unitId,
        resumeSectionId: lesson.sectionId,
      },
    });
  };
  const goToBuyXp = () => {
    if (!isNativeCompanionMode()) navigation.navigate('StudentCourses');
  };

  const hasActiveSession = Boolean(session);
  useLayoutEffect(() => {
    const opts = { gestureEnabled: !hasActiveSession };
    try {
      (navigation as unknown as { setOptions?: (o: Record<string, unknown>) => void }).setOptions?.(opts);
    } catch { /* ignore */ }
    const parent = navigation.getParent?.() as unknown as { setOptions?: (o: Record<string, unknown>) => void } | undefined;
    try {
      parent?.setOptions?.(opts);
    } catch { /* ignore */ }
    return () => {
      try {
        (navigation as unknown as { setOptions?: (o: Record<string, unknown>) => void }).setOptions?.({ gestureEnabled: true });
        parent?.setOptions?.({ gestureEnabled: true });
      } catch { /* ignore */ }
    };
  }, [hasActiveSession, navigation]);

  useEffect(() => {
    if (!hasActiveSession) return undefined;
    const handleBeforeRemove = (e: { preventDefault: () => void }) => {
      e.preventDefault();
      setQuitRequestSeq((n) => n + 1);
    };
    const parent = navigation.getParent?.() as unknown as {
      addListener?: (event: string, cb: (e: { preventDefault: () => void }) => void) => () => void;
    } | undefined;
    const unsubSelf = navigation.addListener('beforeRemove', handleBeforeRemove);
    const unsubParent = parent?.addListener?.('beforeRemove', handleBeforeRemove);
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      setQuitRequestSeq((n) => n + 1);
      return true;
    });
    return () => {
      unsubSelf();
      unsubParent?.();
      backSub.remove();
    };
  }, [hasActiveSession, navigation]);

  useFocusEffect(useCallback(() => {
    setMobilePracticeSessionActive(Boolean(session));
    return () => {
      setMobilePracticeSessionActive(false);
    };
  }, [session]));

  const [reloadNotice, setReloadNotice] = useState<{ lostXp: number } | null>(null);
  const [reloadNoticeOpen, setReloadNoticeOpen] = useState(false);
  useEffect(() => {
    void readReloadAbandonNotice().then((notice) => {
      if (!notice) return;
      setReloadNotice(notice);
      setReloadNoticeOpen(true);
    });
  }, []);

  return (
    <AppScreen scroll={false} hideBrandingTopBar={Boolean(session)} contentStyle={styles.appScreenZeroPad}>
      {isGiaSuTinHoc24hStudent ? <DewScreenBackdrop /> : null}
      <ChromeScrollView
        ref={scrollRef}
        scrollEnabled={scrollEnabled}
        showsVerticalScrollIndicator={mode !== 'path'}
        contentContainerStyle={[
          styles.screen,
          !session && mode === 'path' && styles.screenPathMode,
          !session && isGiaSuTinHoc24hStudent && styles.screenDewPathMode,
          Boolean(session) && styles.screenPlayMode,
        ]}
        style={mode === 'path' ? ({ scrollbarWidth: 'none' } as never) : undefined}
        keyboardShouldPersistTaps="handled"
      >
        {session ? (
          <PlayView
            session={session}
            pathUnit={pathTopics.flatMap((t) => t.units || []).find((u) => u.id === session.path?.unitId) || null}
            play={play}
            stats={stats}
            quitRequestSeq={quitRequestSeq}
            onQuit={(info) => {
              const prevSession = session;
              setSession(null);
              if (info?.stats) applyStats(info.stats);
              else if (typeof info?.profileXp === 'number') applyStats({ xpTotal: info.profileXp });
              resumeMilestoneAfterPractice(false, prevSession);
            }}
            onDraggingChange={(dragging) => {
              (scrollRef.current as unknown as { setNativeProps?: (props: { scrollEnabled: boolean }) => void } | null)
                ?.setNativeProps?.({ scrollEnabled: !dragging });
              setScrollEnabled(!dragging);
            }}
            onFinished={(data) => {
              setSession(null);
              setSummary(data);
              setCelebrating(true);
              if (isGiaSuTinHoc24hStudent && data.total > 0 && data.correctCount === data.total) {
                DeviceEventEmitter.emit('dew:milestone', { kind: 'session', correct: data.correctCount, total: data.total });
              }
              applyStats(data.stats);
              load(true);
              loadPath(true);
              if (data.spacedRepetition) {
                setSpacedRepetition(data.spacedRepetition);
              }
              invalidateLearningGoalCache();
              DeviceEventEmitter.emit(LEARNING_GOAL_CHANGED_EVENT, null);
              scrollRef.current?.scrollTo({ y: 0, animated: false });
            }}
          />
        ) : (
          <HomeView
            key={linkedTopicId || 'daily-practice'}
            topics={topics}
            stats={stats}
            loading={loading}
            error={error}
            starting={starting}
            onStart={(t, d) => { start(t, d); }}
            play={play}
            initialTopicId={linkedTopicId}
            mode={mode}
            onModeChange={setMode}
            pathTopics={pathTopics}
            pathLoading={pathLoading}
            pathError={pathError}
            pathCanTestOut={pathCanTestOut}
            onStartStep={(unitId, nodeKey, step, testOut, opts) => { startStep(unitId, nodeKey, step, testOut, opts); }}
            onQuickStart={quickStart}
            onPathChanged={() => { load(true, true); loadPath(true, true); loadDewClasses(); }}
            onBuyXp={goToBuyXp}
            onOpenUpgrade={() => navigation.navigate(isNativeCompanionMode() ? 'Support' : 'StudentCourses')}
            onViewProgress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
            onScrollToPath={() => scrollRef.current?.scrollTo({ y: 360, animated: true })}
            initialWatchStage={pendingWatchStage}
            onContinueVideoOpened={() => setPendingWatchStage(false)}
            pendingResume={pendingResume}
            onResumeConsumed={() => setPendingResume(null)}
            pathActiveTopicId={pathActiveTopicId}
            requestedLesson={requestedLesson}
            onRequestedLessonOpened={() => setRequestedLesson(null)}
            spacedRepetition={spacedRepetition}
            onStartSpacedReview={startSpacedReview}
            placementResult={placementResult}
            onOpenPlacement={() => setPlacementOpen(true)}
            recommendedTopic={recommendedTopic}
            resumeSubjectId={pendingCenterSubjectId}
            resumeUnitId={pendingCenterUnitId}
            resumeSectionId={pendingCenterSectionId}
            onConsumeResumeSubject={consumeCenterSubject}
            dewVisibleClasses={dewVisibleClasses}
            trialCourseIds={trialCourseIds}
            activeCourseId={activeCourseId}
            onChangeCourseId={handleChangeCourseId}
            onOpenCourses={() => navigation.navigate('StudentCourses')}
            onRefreshCourses={loadDewClasses}
          />
        )}
      </ChromeScrollView>
      {summary && celebrating ? (
        <PracticeFinishOverlay
          visible
          isGiaSuTinHoc24h={isGiaSuTinHoc24hStudent}
          pathTopics={pathTopics}
          summary={summary}
          play={play}
          onDismiss={goHome}
          onContinue={handleFinishContinue}
          onReplay={lastPick || (summary.path && !summary.path.passed) ? handleFinishReplay : undefined}
          onRelatedVideo={handleFinishRelatedVideo}
        />
      ) : null}
      <WelcomeBackModal
        visible={Boolean(welcomeTarget && !session)}
        unitIndex={welcomeTarget?.unit?.index}
        unitTitle={welcomeTarget?.unit?.title}
        lessonLabel={welcomeTarget?.level?.title || welcomeTarget?.level?.label || ''}
        play={play}
        onEnter={enterWelcome}
      />
      {stakePrompt && !session && !celebrating ? (
        <StakeSessionConfirm
          variant="start"
          stakeXp={stakePrompt.stakeXp}
          xpTotal={stats?.xpTotal ?? 0}
          testOut={stakePrompt.testOut}
          testOutLocked={stakePrompt.testOut && !pathCanTestOut}
          review={stakePrompt.review}
          busy={starting}
          play={play}
          onCancel={() => { if (!starting) setStakePrompt(null); }}
          onConfirm={() => {
            const nextPick = stakePrompt.pick;
            void begin(nextPick);
          }}
          onBuyXp={() => {
            setStakePrompt(null);
            if (!isNativeCompanionMode()) navigation.navigate('StudentCourses');
          }}
        />
      ) : null}
      {finishRematchOpen && summary && !celebrating ? (
        <StakeSessionConfirm
          variant="rematch"
          stakeXp={finishRematchStakeXp}
          xpTotal={stats?.xpTotal ?? 0}
          busy={starting}
          play={play}
          onCancel={() => { if (!starting) setFinishRematchOpen(false); }}
          onBuyXp={() => {
            setFinishRematchOpen(false);
            if (!isNativeCompanionMode()) navigation.navigate('StudentCourses');
          }}
          onConfirm={() => {
            setFinishRematchOpen(false);
            setCelebrating(false);
            setSummary(null);
            const replayPick = resolveReplayPick();
            if (replayPick) void begin(replayPick);
          }}
        />
      ) : null}
      <PlacementTestModal
        visible={placementOpen && completedSubjectsForModal.length > 0}
        onClose={() => {
          setPlacementOpen(false);
          void readPlacementResult(user?.id).then(setPlacementResult);
        }}
        studentId={user?.id}
        completedSubjects={completedSubjectsForModal}
        topics={pathTopics.length ? pathTopics : topics}
        onApplied={(res) => {
          setPlacementResult(res);
        }}
      />
      {reloadNoticeOpen && reloadNotice ? (
        <ReloadAbandonNoticeModal
          lostXp={reloadNotice.lostXp}
          play={play}
          onClose={() => {
            setReloadNoticeOpen(false);
            setReloadNotice(null);
          }}
        />
      ) : null}
    </AppScreen>
  );
}

const styles = createThemedStyles((colors) => StyleSheet.create({
  appScreenZeroPad: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 },
  screen: { padding: spacing.lg, paddingBottom: spacing.xl },
  screenPathMode: { paddingBottom: spacing.lg },
  screenPlayMode: { paddingBottom: spacing.xl, backgroundColor: 'transparent' },
  relatedCard: { gap: spacing.md, padding: spacing.md, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.brandSoft },
  relatedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  relatedIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand },
  relatedEyebrow: { color: colors.brand, fontSize: 12, fontWeight: '600' },
  relatedTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  gapMd: { gap: spacing.md },
  gapLg: { gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20, fontWeight: '400' },
  socialInline: { color: '#0F172A', fontWeight: '600' },
  error: { color: '#92400E', backgroundColor: '#FFFBEB', padding: 12, borderRadius: 12, fontSize: 13, fontWeight: '600' },
  errorInline: { color: '#DC2626', fontSize: 13, fontWeight: '600', marginTop: 8 },
  hero: {
    padding: 13, borderRadius: 16, borderWidth: 1, borderColor: colors.line, gap: 10, backgroundColor: colors.brandSoft,
    backgroundImage: 'linear-gradient(135deg, #F8FAFC 0%, #FFFFFF 50%, #F8FAFC 100%)',
  } as never,
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  eyebrow: { color: colors.brand, fontSize: 12, fontWeight: '600' },
  heroTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 6 },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.85)' },
  statIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statValue: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 12, fontWeight: '400' },
  empty: { alignItems: 'center', gap: 6, padding: spacing.xl, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  emptyTitle: { color: colors.ink, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  topicGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  topic: { width: '48%', flexGrow: 1, padding: 12, borderRadius: 18, borderWidth: 1.5, gap: 4 },
  topicIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  topicName: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  topicDesc: { color: colors.muted, fontSize: 13, fontWeight: '400' },
  topicCheck: { position: 'absolute', top: 10, right: 10 },
  level: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 16, borderWidth: 1.5, gap: 2 },
  starsRow: { flexDirection: 'row', gap: 2 },
  levelLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  levelMeta: { color: '#64748B', fontSize: 12, fontWeight: '400' },
  primary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 40, paddingHorizontal: 14, borderRadius: 11,
    backgroundColor: colors.brand, backgroundImage: 'linear-gradient(180deg, #C62828 0%, #A61E1E 55%, #8B1A1A 100%)',
    boxShadow: '0px 6px 14px rgba(139, 26, 26, 0.24)',
  } as never,
  primaryBig: { minHeight: 42 },
  primaryText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
  secondary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 11,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  secondaryText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  disabled: { opacity: 0.55 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quitBtn: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 14, borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF',
  },
  quitBtnText: { color: '#475569', fontSize: 13, fontWeight: '800' },
  quitBackdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  quitCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.18,
    shadowRadius: 32,
    elevation: 12,
  },
  quitHero: {
    alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg, gap: 6, backgroundColor: '#F0F9FF',
    backgroundImage: 'linear-gradient(135deg, #F0F9FF 0%, #FFFFFF 50%, #F1F5F9 100%)',
  } as never,
  quitTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  quitText: { color: '#475569', fontSize: 14, lineHeight: 20, textAlign: 'center', fontWeight: '400' },
  quitProgress: {
    flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 999, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB',
  },
  quitProgressText: { color: '#B45309', fontSize: 12, fontWeight: '600' },
  quitActions: { gap: spacing.sm, padding: spacing.lg },
  progressTrack: { flex: 1, height: 14, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: brandScale[600] },
  xpPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  xpText: { color: '#B45309', fontSize: 13, fontWeight: '600' },
  card: { padding: 13, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 9 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badgeDark: { color: '#FFFFFF', backgroundColor: '#0F172A', fontSize: 12, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  badge: { fontSize: 12, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  promptRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  promptRowHintPad: { paddingRight: 88 },
  prompt: { color: colors.ink, fontSize: 16, fontWeight: '600', lineHeight: 24 },
  instruction: { color: '#64748B', fontSize: 13, fontWeight: '400', marginTop: 2 },
  image: { width: '100%', height: 180, borderRadius: 12, backgroundColor: '#F8FAFC' },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: PLAY_QUESTION_CHROME.hintRevealBox.backgroundColor,
    borderWidth: 1,
    borderColor: PLAY_QUESTION_CHROME.hintRevealBox.borderColor,
  },
  hintText: {
    flex: 1,
    color: PLAY_QUESTION_CHROME.hintRevealBox.color,
    fontSize: PLAY_QUESTION_CHROME.hintRevealBox.fontSize,
    fontWeight: PLAY_QUESTION_CHROME.hintRevealBox.fontWeight as TextStyle['fontWeight'],
    lineHeight: 20,
  },
  hintRevealWrap: { marginTop: 12, gap: 6 },
  hintChargeLine: { color: '#B45309', fontSize: 12, fontWeight: '600', paddingHorizontal: 4 },
  xpHintSpend: { color: '#334155', fontSize: 10, fontWeight: '800', marginTop: 2 },
  answerArea: { marginTop: 2, width: '100%' },
  feedback: {
    padding: 13,
    borderRadius: 16,
    gap: 10,
    borderWidth: 1.5,
    marginTop: spacing.sm,
  },
  feedbackOk: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  feedbackBad: {
    backgroundColor: '#F1F5F9',
    borderColor: '#FCA5A5',
  },
  feedbackRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  feedbackTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  feedbackTitle: { fontSize: 16, fontWeight: '700' },
  feedbackXp: { color: '#B45309', fontSize: 14, fontWeight: '600' },
  feedbackAnswer: { color: '#334155', fontSize: 14, fontWeight: '600', marginTop: 2 },
  feedbackExplain: { color: '#475569', fontSize: 13, marginTop: 4, lineHeight: 19, fontWeight: '400' },
  confettiLayer: { position: 'absolute', left: '50%', top: '40%', width: 0, height: 0, zIndex: 20 },
  confetti: { position: 'absolute', width: 8, height: 12, borderRadius: 2 },
  resultCard: { alignItems: 'center', padding: 16, borderRadius: 18, borderWidth: 1, gap: 6, overflow: 'hidden' },
  resultGood: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  resultSoft: { backgroundColor: '#F0F9FF', borderColor: '#BAE6FD' },
  starsBig: { flexDirection: 'row', gap: 8, marginTop: 4 },
  resultTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', marginTop: 4 },
  resultStats: { flexDirection: 'row', gap: 8, marginTop: 10, alignSelf: 'stretch' },
  resultStat: { flex: 1, alignItems: 'center', padding: 8, borderRadius: 12, backgroundColor: '#FFFFFF' },
  resultValue: { fontSize: 18, fontWeight: '700' },
  reviewAccordionCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FED7AA',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  reviewToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFBEB',
    gap: 10,
  },
  reviewToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  reviewToggleIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reviewToggleTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reviewToggleTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#92400E',
  },
  reviewToggleSub: {
    fontSize: 12,
    fontWeight: '400',
    color: '#B45309',
  },
  reviewToggleAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexShrink: 0,
  },
  reviewToggleActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#B45309',
  },
  reviewListBody: {
    padding: 12,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#FEEBC8',
    backgroundColor: '#FFFCF7',
  },
  reviewItem: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 3,
  },
  reviewPrompt: { color: colors.ink, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  reviewAnswer: { color: '#475569', fontSize: 13, fontWeight: '600', lineHeight: 18 },
  reviewExplain: { color: colors.muted, fontSize: 12, fontWeight: '400', lineHeight: 17 },
  modeTabs: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
  },
  modeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  modeTabText: { color: '#64748B', fontSize: 13, fontWeight: '700' },
  modeTabTextActive: { color: '#0F172A', fontWeight: '800' },
  practicePanel: {
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FFFFFF',
    marginBottom: 4,
  },
  subjectGrid2Col: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    columnGap: 8,
  },
  subjectGridCard: {
    width: '48.2%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  subjectGridIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  subjectGridName: {
    color: '#0F172A',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  subjectGridMeta: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '600',
  },
  subjectStageHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBECE0',
    backgroundColor: '#FFFFFF',
  },
  subjectStageBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subjectStageBackText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '800',
  },
  subjectStageTitleWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    gap: 2,
  },
  subjectStageTitle: {
    color: '#0F172A',
    fontSize: 13.5,
    fontWeight: '800',
  },
  subjectStageProgress: {
    color: '#334155',
    fontSize: 11.5,
    fontWeight: '700',
  },
  chipScroller: { flexGrow: 0, minHeight: 58, marginHorizontal: -2 },
  chipRow: { gap: 8, paddingRight: spacing.sm, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    maxWidth: 220,
  },
  chipName: { color: colors.ink, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  chipIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chipMeta: { color: colors.muted, fontSize: 12, fontWeight: '400' },
  pathEyebrow: { fontSize: 12, fontWeight: '600' },
  pathTrack: { flex: 1, height: 12, borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  pathFill: { height: '100%', borderRadius: 999 },
  pathCount: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  pathTimeline: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFC',
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  pathTimelineWrap: {
    position: 'relative',
    backgroundColor: '#F0F7FF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#DCE8F5',
    overflow: 'hidden',
    marginBottom: 0,
    paddingBottom: spacing.lg,
    marginHorizontal: 0,
    width: undefined,
    alignSelf: 'stretch',
  },
  pathTimelineWrapBoxed: {
    borderRadius: 22,
    overflow: 'hidden',
    paddingBottom: spacing.lg + 4,
  },
  pathSummaryCard: { position: 'relative', overflow: 'hidden', paddingRight: 56 },
  pathSummaryMascot: { position: 'absolute', right: 4, top: 8 },
  pathUnitRow: {
    position: 'relative',
    alignItems: 'center',
    minHeight: undefined,
    paddingHorizontal: 0,
    paddingVertical: spacing.sm,
    gap: 6,
    zIndex: 2,
    overflow: 'visible',
  },
  pathUnitRowBorder: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  unitStageCenter: { alignItems: 'center', width: '100%', maxWidth: 360, gap: 6 },
  unitStageHeader: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  unitStageNum: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  unitStageNumText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  unitStageCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.06)',
  },
  unitStageMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6 },
  unitStageEyebrow: { color: '#64748B', fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  unitStagePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  unitStagePillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  unitStageActivePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#FBBF24' },
  unitStageActivePillText: { color: '#78350F', fontSize: 11, fontWeight: '600' },
  unitStageTitleCenter: { color: colors.ink, fontSize: 16, fontWeight: '600', textAlign: 'center', maxWidth: 280 },
  unitStageDescCenter: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 300, fontWeight: '400' },
  unitStageProgressRowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, width: '100%', maxWidth: 260 },
  unitStageTitle: { color: colors.ink, fontSize: 16, fontWeight: '600', marginTop: 2 },
  unitStageDesc: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 2, fontWeight: '400' },
  unitStageProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  unitStageTrack: { flex: 1, height: 6, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  unitStageFill: { height: '100%', borderRadius: 999 },
  unitStageCount: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  unitStageActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8 },
  unitStageBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 999 },
  unitStageBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  nodeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingVertical: 4, paddingRight: spacing.md },
  nodeRowItem: { flexDirection: 'row', alignItems: 'flex-end' },
  nodeRowDash: { width: 14, height: 3, borderRadius: 999, marginBottom: 28, marginHorizontal: 2 },
  nodeSnakeWrap: { alignSelf: 'stretch', width: '100%', maxWidth: '100%', paddingHorizontal: 6, position: 'relative', marginTop: 8, overflow: 'visible' },
  pathMascotSide: { position: 'absolute', top: 12, zIndex: 0, opacity: 0.95 },
  unitBanner: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
    borderRadius: 22,
    overflow: 'visible',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg + 4,
  },
  unitBannerShine: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    right: spacing.lg,
    height: '50%',
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  unitBannerBody: { alignItems: 'center', gap: 4, zIndex: 1 },
  unitBannerChip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(0,0,0,0.1)',
  },
  unitBannerMiniBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.25)' },
  unitBannerMiniBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  unitBannerNotch: {
    position: 'absolute',
    bottom: -10,
    alignSelf: 'center',
    width: 22,
    height: 22,
    borderRadius: 4,
    transform: [{ rotate: '45deg' }],
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  unitEyebrow: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  unitTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  unitDesc: { color: 'rgba(255,255,255,0.9)', fontSize: 13, lineHeight: 19, textAlign: 'center', fontWeight: '400' },
  unitProgressText: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '500', marginTop: 2 },
  unitActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 10 },
  unitVideoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  unitBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  unitTestOut: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: '#FFFFFF' },
  unitTestOutText: { color: '#334155', fontSize: 12, fontWeight: '600' },
  nodeColumn: { alignItems: 'center', alignSelf: 'center', gap: 0, paddingVertical: spacing.xs, zIndex: 1 },
  nodeSlot: { alignItems: 'center', gap: spacing.sm },
  connector: { position: 'absolute', top: -24, left: '50%', width: 0, height: 0 },
  connectorDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  connectorDroplet: { position: 'absolute' },
  unitSection: { gap: spacing.lg, padding: 8, paddingBottom: spacing.lg, borderRadius: 26, borderWidth: 1, overflow: 'hidden' },
  decorBubble: { position: 'absolute', width: 120, height: 120, borderRadius: 60 },
  decorBubbleSmall: { width: 70, height: 70, borderRadius: 35 },
  decorIcon: { position: 'absolute', bottom: 18, opacity: 0.08 },
  decorSparkle: { position: 'absolute', opacity: 0.6 },
  mascotShadow: { position: 'absolute', bottom: -2, alignSelf: 'center', width: 64, height: 12, borderRadius: 999 },
  unitLockChip: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.2)' },
  unitLockText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  nodeWrap: { alignItems: 'center' },
  hubRoot: { position: 'relative', overflow: 'visible', alignItems: 'center', justifyContent: 'center' },
  hubRootColumn: { flexDirection: 'column', width: 'auto' },
  pathNodeLabelBelow: {
    marginTop: 6,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    maxWidth: 120,
    paddingHorizontal: 4,
  },
  pathNodeLabelCurrentText: { fontWeight: '800', color: '#334155' },
  pathNodeLabelPill: {
    position: 'absolute',
    top: '50%',
    marginTop: -11,
    zIndex: 0,
    maxWidth: 112,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  pathNodeLabelRight: { left: '100%', marginLeft: 14 },
  pathNodeLabelLeft: { right: '100%', marginRight: 14 },
  pathNodeLabelDone: { borderColor: '#BBF7D0' },
  pathNodeLabelLocked: { borderColor: '#E2E8F0' },
  pathNodeLabelText: { fontSize: 12, fontWeight: '700', color: '#334155', lineHeight: 16 },
  pathNodeLabelCurrent: {
    shadowColor: '#334155',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 2,
  },
  pathUnitFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 6,
    zIndex: 2,
  },
  pathStartBubbleMap: {
    position: 'absolute',
    bottom: '100%',
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
  },
  pathStartBubblePointer: {
    position: 'absolute',
    bottom: -6,
    width: 10,
    height: 10,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#E2E8F0',
    transform: [{ rotate: '45deg' }],
  },
  pathStartBubble: {
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBECE0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  pathStartBubbleText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
    color: '#079D68',
  },
  node: { alignItems: 'center', justifyContent: 'center' },
  nodeCrown: { position: 'absolute', top: -8 },
  nodeCrownRight: { right: -2 },
  nodeCrownLeft: { left: -2 },
  pathHubLockBadge: {
    position: 'absolute',
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#CBD5E1',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  videoWatchedBadge: {
    position: 'absolute', top: -4, right: -4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#16A34A', borderWidth: 2, borderColor: '#FFFFFF',
  },
  videoLabel: { maxWidth: 150, textAlign: 'center' },
  ring: { position: 'absolute', left: 0, top: 0 },
  pathMascot: { position: 'absolute' },
  popover: { width: 270, padding: spacing.md, borderRadius: 18, gap: 2, marginTop: 6 },
  popoverArrow: { position: 'absolute', top: -7, left: 127, width: 16, height: 16, transform: [{ rotate: '45deg' }] },
  popoverClose: { position: 'absolute', top: 12, right: 12, padding: 6, zIndex: 10 },
  popoverTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  popoverMeta: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600', marginBottom: 2 },
  popoverHint: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2, fontWeight: '400' },
  popoverButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, marginTop: 10, borderRadius: 12, backgroundColor: '#FFFFFF',
  },
  popoverButtonText: { fontSize: 14, fontWeight: '700' },
  hubModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    padding: spacing.lg,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 10,
  },
  hubPopover: { width: '100%', maxWidth: 340, alignSelf: 'center', gap: 8 },
  hubLevelRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(255,255,255,0.12)',
  },
  hubLevelRowLocked: { opacity: 0.6, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(0,0,0,0.12)' },
  hubLevelIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  hubLevelTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  hubLevelHint: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 1, fontWeight: '400' },
  hubLevelXp: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '500', marginTop: 2 },
  hubLevelBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#FFFFFF', minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  hubLevelBtnText: { color: '#0F172A', fontSize: 13, fontWeight: '700' },
  comboChip: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F97316' },
  comboText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  nodeBubble: {
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  pathNudgeBubble: {
    position: 'absolute',
    top: -34,
    left: 0,
    right: 0,
    alignSelf: 'center',
    zIndex: 30,
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBECE0',
    shadowColor: '#079D68',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  pathNudgeBubbleText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  nodeLabel: { marginTop: 8, color: '#334155', fontSize: 13, fontWeight: '600' },
  unitChestWrap: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 22,
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  unitChestBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  unitChestBoxPending: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  unitChestBoxDone: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  unitChestIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitChestIconPending: {
    backgroundColor: '#E2E8F0',
  },
  unitChestIconDone: {
    backgroundColor: '#F59E0B',
  },
  unitChestTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
  },
  unitChestTitleDone: {
    color: '#92400E',
  },
  unitChestSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  unitChestBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pathResult: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: 22, borderWidth: 1 },
  pathResultOk: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  pathResultBad: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  pathResultIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pathResultTitle: { fontSize: 14, fontWeight: '600' },
  xpCapWrap: { gap: 6, padding: 12, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FDE68A' },
  xpCapRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  xpCapLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  xpCapLabel: { color: '#B45309', fontSize: 12, fontWeight: '600' },
  xpCapLabelFull: { color: '#334155' },
  xpCapPct: { color: '#B45309', fontSize: 12, fontWeight: '600' },
  xpCapTrack: { height: 8, borderRadius: 999, backgroundColor: '#FEF3C7', overflow: 'hidden' },
  xpCapFill: { height: '100%', borderRadius: 999 },
  xpCapHint: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  xpCapHintBold: { color: '#B45309', fontWeight: '600' },
  xpCapBanner: {
    padding: spacing.md, borderRadius: 20, borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', gap: 10,
  },
  xpCapBannerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  xpCapBannerTitle: { color: '#0F172A', fontSize: 15, fontWeight: '700' },
  xpCapBannerDesc: { color: '#475569', fontSize: 13, lineHeight: 18 },
  xpCapBannerBold: { color: '#0F172A', fontWeight: '600' },
  xpCapBannerPlans: { gap: 6, paddingVertical: 4 },
  xpCapPlanRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  xpCapPlanText: { color: '#334155', fontSize: 13 },
  xpCapPlanBold: { color: '#0F172A', fontWeight: '600' },
  xpCapPlanBadge: { color: '#334155', fontWeight: '600', fontSize: 12 },
  xpCapBannerBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40,
    borderRadius: 12, backgroundColor: brandScale[600],
  },
  xpCapBannerBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  resultCapBanner: {
    padding: spacing.md, borderRadius: 18, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB', gap: 8,
  },
  quickStatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickStatCard: {
    flexBasis: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10,
    borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF',
  },
  quickStatValue: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  quickBuyBtn: {
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFFBEB',
    borderWidth: 1, borderColor: '#FDE68A',
  },
  quickBuyBtnText: { color: '#B45309', fontSize: 11, fontWeight: '600' },
  lessonModalHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: spacing.lg },
  lessonModalEyebrow: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },
  lessonModalTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', marginTop: 2 },
  lessonModalClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  lessonVideoCallout: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16,
    borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC',
  },
  lessonVideoCalloutTitle: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  lessonFileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  lessonFileIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonFileSubtitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
    letterSpacing: 0.5,
  },
  lessonFileName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 1,
  },
  lessonFileBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#D97706',
  },
  lessonFileBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  lessonBodyBox: { gap: 8, padding: 14, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(22, 163, 74, 0.20)' },
  lessonBodyText: { color: '#334155', fontSize: 14, lineHeight: 21 },
  lessonCheckCard: { padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  lessonCheckPrompt: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  lessonCheckOpt: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12,
    borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC',
  },
  lessonCheckOptLetter: {
    width: 24, height: 24, borderRadius: 8, textAlign: 'center', lineHeight: 24,
    backgroundColor: '#E2E8F0', color: '#334155', fontSize: 12, fontWeight: '600', overflow: 'hidden',
  },
  lessonCheckOptText: { color: colors.ink, fontSize: 14, fontWeight: '500' },
  lessonVideoFrameWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 2,
    borderColor: '#1E293B',
    position: 'relative',
  },
  videoGateOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    zIndex: 40,
  },
  videoGateOverlayScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 10,
  },
  lessonPendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  lessonPendingNote: {
    flex: 1,
    color: '#92400E',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  lessonModalFoot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  lessonFootCloseBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  lessonFootCloseBtnText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  lessonFootDoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: brandScale[600],
  },
  lessonFootDoneBtnDone: {
    backgroundColor: '#4ADE80',
  },
  lessonFootDoneBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  finaleLockedCard: {
    alignItems: 'center', gap: 6, padding: spacing.lg, borderRadius: 24, borderWidth: 2, borderStyle: 'dashed',
    borderColor: '#FDE68A', backgroundColor: '#FFFBEB',
  },
  finaleLockedCup: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FDE68A',
  },
  finaleLockedEyebrow: { color: '#B45309', fontSize: 11, fontWeight: '600' },
  finaleLockedTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  finaleGhost: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 0,
    marginBottom: 4,
    paddingVertical: 2,
  },
  finaleCupStage: {
    width: 230,
    height: 250,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
  finaleDoneCard: {
    alignItems: 'center', gap: 10, padding: spacing.xl, borderRadius: 28, borderWidth: 2, borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB', overflow: 'hidden',
    backgroundImage: 'linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 50%, #FEF3C7 100%)',
  } as never,
  finaleBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 5,
    borderRadius: 999, backgroundColor: '#D97706',
  },
  finaleBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  finaleStageRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 14, marginVertical: 6 },
  finaleCupWrap: { alignItems: 'center' },
  finaleCrownBadge: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#EA580C', borderWidth: 2, borderColor: '#FFFFFF', marginBottom: -10, zIndex: 2,
  },
  finaleCupCircle: {
    width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#F59E0B', borderWidth: 4, borderColor: '#FEF3C7',
    boxShadow: '0px 10px 24px rgba(217, 119, 6, 0.35)',
  } as never,
  finaleCupCircleSmall: {
    width: 56, height: 56, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#F59E0B', borderWidth: 2, borderColor: '#FEF3C7',
  },
  finaleStarsRow: {
    flexDirection: 'row', gap: 3, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FDE68A', marginTop: -10,
  },
  finaleDoneTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  finaleDoneSub: { color: '#475569', fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 380, fontWeight: '400' },
  finaleBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, paddingHorizontal: 22,
    borderRadius: 16, backgroundColor: '#D97706', marginTop: 4,
    backgroundImage: 'linear-gradient(180deg, #F59E0B 0%, #D97706 55%, #B45309 100%)',
  } as never,
  finaleBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  finaleModalCard: {
    maxWidth: 460, padding: spacing.xl, alignItems: 'center', gap: 10, backgroundColor: '#FFFBEB',
    borderWidth: 2, borderColor: '#FCD34D',
  },
  finaleModalTopic: { color: '#B45309', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  finaleStatsRow: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginVertical: 4 },
  finaleStatBox: {
    flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#FDE68A',
  },
  finaleStatVal: { color: '#B45309', fontSize: 15, fontWeight: '700' },
  finaleStatLbl: { color: '#64748B', fontSize: 11, fontWeight: '500', marginTop: 2 },
  pathTrophyResult: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: spacing.lg, borderRadius: 24,
    borderWidth: 2, borderColor: '#FCD34D', backgroundColor: '#FFFBEB',
  },
  pathTrophyEyebrow: { color: '#B45309', fontSize: 11, fontWeight: '600' },
  pathTrophyTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 2 },
  stakeGrid2Col: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 8 },
  stakeColBox: {
    flex: 1, padding: 12, borderRadius: 16, backgroundColor: '#FFFFFF',
    borderWidth: 1.5, borderColor: '#E2E8F0', alignItems: 'center', gap: 3,
  },
  stakeColValue: { color: colors.ink, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  playWrap: { gap: 10, paddingTop: 12, paddingBottom: 92, maxWidth: 760, width: '100%', alignSelf: 'center' },
  topBarCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.92)', backgroundColor: 'rgba(255,255,255,0.82)',
    shadowColor: '#0EA5E9', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 2,
  },
  topBarProgressCol: { flex: 1, minWidth: 64 },
  topBarUtilities: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  topBarUtilityBtn: {
    width: 34, height: 34, borderRadius: 12, borderWidth: 1.5, borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  topBarUtilityBtnActive: { borderColor: '#CBD5E1', backgroundColor: '#F1F5F9' },
  shortcutLegend: { color: '#64748B', fontSize: 12, fontWeight: '500', textAlign: 'center', paddingTop: 2 },
  topBarMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  topBarStepTitle: { flex: 1, color: '#64748B', fontSize: 12, fontWeight: '700', marginRight: 8 },
  topBarCount: { color: '#0F172A', fontSize: 12, fontWeight: '800' },
  playProgressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  xpSubText: { color: '#B45309', fontSize: 11, fontWeight: '500' },
  playQuestionCard: {
    position: 'relative',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
    backgroundColor: 'rgba(255,255,255,0.96)',
    gap: 10,
    shadowColor: '#0EA5E9',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 4,
  },
  hintCornerBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PLAY_QUESTION_CHROME.hintButton.borderColor,
    backgroundColor: PLAY_QUESTION_CHROME.hintButton.backgroundColor,
  },
  hintCornerBtnText: {
    color: PLAY_QUESTION_CHROME.hintButton.color,
    fontSize: PLAY_QUESTION_CHROME.hintButton.fontSize,
    fontWeight: PLAY_QUESTION_CHROME.hintButton.fontWeight as TextStyle['fontWeight'],
    maxWidth: 120,
  },
  playMetaChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  playMetaChip: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
    maxWidth: '72%',
  },
  promptMascotBox: {
    width: 44,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: PLAY_QUESTION_CHROME.mascotWrap.backgroundColor,
    borderWidth: 1,
    borderColor: PLAY_QUESTION_CHROME.mascotWrap.borderColor,
  },
  playPrompt: {
    color: PLAY_QUESTION_CHROME.prompt.color,
    fontSize: PLAY_QUESTION_CHROME.prompt.fontSize,
    fontWeight: PLAY_QUESTION_CHROME.prompt.fontWeight as TextStyle['fontWeight'],
    lineHeight: PLAY_QUESTION_CHROME.prompt.lineHeight,
    flexShrink: 1,
    marginTop: 4,
  },
  questionMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  questionEyebrow: {
    fontSize: PLAY_QUESTION_CHROME.eyebrow.fontSize,
    fontWeight: PLAY_QUESTION_CHROME.eyebrow.fontWeight as TextStyle['fontWeight'],
    color: PLAY_QUESTION_CHROME.eyebrow.color,
  },
  questionMetaSep: { color: '#CBD5E1', fontSize: 12, fontWeight: '400' },
  playTypeChip: {
    fontSize: PLAY_QUESTION_CHROME.typeChip.fontSize,
    fontWeight: PLAY_QUESTION_CHROME.typeChip.fontWeight as TextStyle['fontWeight'],
    color: PLAY_QUESTION_CHROME.typeChip.color,
    flexShrink: 1,
    maxWidth: '70%',
  },
  playCardFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    paddingTop: 10, marginTop: 2, borderTopWidth: 1, borderTopColor: '#F1F5F9',
  },
  playCardFooterTight: {
    paddingTop: 8,
    marginTop: 0,
  },
  playCardFooterExplainOnly: {
    justifyContent: 'flex-start',
  },
  explainFooterBtn: {
    borderColor: PLAY_QUESTION_CHROME.hintButton.borderColor,
    backgroundColor: PLAY_QUESTION_CHROME.hintButton.backgroundColor,
  },
  explainFooterBtnText: {
    color: PLAY_QUESTION_CHROME.hintButton.color,
    fontSize: PLAY_QUESTION_CHROME.hintButton.fontSize,
    fontWeight: PLAY_QUESTION_CHROME.hintButton.fontWeight as TextStyle['fontWeight'],
  },
  hintFooterBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9,
    borderRadius: 14, borderWidth: 1.5, borderColor: '#FDE68A', backgroundColor: '#FFFBEB',
  },
  hintFooterBtnNudge: {
    borderColor: '#F59E0B',
    borderWidth: 2,
    backgroundColor: '#FEF3C7',
    shadowColor: '#F59E0B',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  hintFooterBtnText: { color: '#B45309', fontSize: 13, fontWeight: '800' },
  selectAnswerHint: { color: '#64748B', fontSize: 13, fontWeight: '400' },
  pageEyebrow: { color: colors.brand, fontSize: 12, fontWeight: '600' },
  topGamifiedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
    marginBottom: 2,
  },
  topTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  topPageTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  topBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  streakBadgeText: {
    color: '#C2410C',
    fontSize: 12,
    fontWeight: '900',
  },
  xpBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  xpBadgeText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '900',
  },
  mascotMotivationCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#334155',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  mascotWrapCompact: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    flexShrink: 0,
  },
  mascotContent: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  mascotHeadline: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
    lineHeight: 20,
  },
  mascotSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  mascotProgressTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: '#E2F1EB',
    marginTop: 4,
    overflow: 'hidden',
  },
  mascotProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.brand,
  },
  xpEmptyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: spacing.md,
    borderRadius: 18,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  xpEmptyIconWrap: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  xpEmptyTitle: { color: colors.brandDark, fontSize: 14, fontWeight: '600' },
  xpEmptyDesc: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  xpEmptyBuyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 12, backgroundColor: colors.brand,
  },
  xpEmptyBuyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  goalCard: {
    padding: spacing.md,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  goalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  goalIconBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  goalCardTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  goalCardSub: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  goalBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  goalBadgeText: { fontSize: 12, fontWeight: '700' },
  goalInfoBox: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  goalMinuteTrack: {
    width: '100%',
    height: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  goalInfoTitle: { fontSize: 13, fontWeight: '700' },
  goalInfoSub: { fontSize: 12, marginTop: 1, lineHeight: 18 },
  goalLabelSmall: { color: '#64748B', fontSize: 13, fontWeight: '600' },
  goalValueSmall: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  goalTargetBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  goalTargetBtnActive: {
    backgroundColor: brandScale[600],
    borderColor: brandScale[600],
  },
  goalTargetBtnText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  goalFooterBox: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  goalFooterText: { color: '#64748B', fontSize: 13, fontWeight: '500' },
  questItemBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 12, borderWidth: 1 },
  questCheckCircle: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  questItemTitle: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  questItemDesc: { color: colors.muted, fontSize: 13 },
  questItemTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  weekCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  freeModeNotice: {
    padding: 10, borderRadius: 14, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE',
  },
  freeModeNoticeBold: { color: dewColors.blue600, fontSize: 13, fontWeight: '600' },
  freeModeNoticeText: { color: '#1E3A8A', fontSize: 13, lineHeight: 18 },
  unitHeaderOuter: { width: '100%', alignSelf: 'stretch', marginBottom: 10 },
  unitHeaderBanner: {
    flexDirection: 'row', alignItems: 'stretch', borderRadius: 16, overflow: 'hidden',
  },
  unitHeaderLeft: { flex: 1, paddingHorizontal: 13, paddingVertical: 11, gap: 2 },
  unitHeaderEyebrow: { color: 'rgba(255,255,255,0.9)', fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase' },
  unitHeaderTitle: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' },
  unitHeaderDesc: { color: 'rgba(255,255,255,0.85)', fontSize: 12, lineHeight: 16 },
  unitHeaderProgressWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  unitHeaderProgressTrack: { flex: 1, minWidth: 72, height: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', position: 'relative' },
  unitHeaderProgressFill: { height: '100%', borderRadius: 999, backgroundColor: '#2DD4BF' },
  unitHeaderProgressCount: { color: 'rgba(226,232,240,0.95)', fontSize: 11.5, fontWeight: '800' },
  unitHeaderRight: {
    width: 90,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  unitHeaderCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    width: '100%',
  },
  unitHeaderCtaText: { color: '#0F172A', fontSize: 10, fontWeight: '800', textAlign: 'center' },
  unitHeaderGuideBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  unitHeaderGuideBtnLit: {
    backgroundColor: '#FDE047',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.92)',
    boxShadow: '0px 0px 14px rgba(254,240,138,0.95)',
  },
  roadmapBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  roadmapSheet: {
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  roadmapHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  roadmapHeaderIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  roadmapEyebrow: { fontSize: 10, fontWeight: '800', color: brandScale[600], textTransform: 'uppercase', letterSpacing: 0.4 },
  roadmapTitle: { fontSize: 18, fontWeight: '900', color: '#0F172A', marginTop: 2 },
  roadmapSub: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 4 },
  roadmapClose: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  roadmapScroll: { maxHeight: 420 },
  roadmapScrollInner: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, gap: 12 },
  roadmapRow: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  roadmapNodeCol: { alignItems: 'center', width: 48 },
  roadmapNodeBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roadmapNodeLocked: { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
  roadmapNodeDone: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  roadmapNodeActive: { borderColor: '#FCD34D', backgroundColor: '#FFFBEB', boxShadow: '0px 0px 12px rgba(251,191,36,0.55)' },
  roadmapNodeIndex: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '900',
    backgroundColor: '#F1F5F9',
    color: '#475569',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  roadmapNodeTitle: { fontSize: 15, fontWeight: '900', color: '#0F172A', flexShrink: 1 },
  roadmapStatusPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  roadmapStatusText: { fontSize: 9, fontWeight: '800', textTransform: 'uppercase' },
  roadmapLevelLine: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 2 },
  roadmapHint: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 4 },
  roadmapGoRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  roadmapGoText: { fontSize: 11, fontWeight: '800', color: '#0F172A' },
  roadmapVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  roadmapVideoBtnText: { fontSize: 14, fontWeight: '800', color: '#334155' },
  missionRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  missionSquareIcon: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missionCircleIcon: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missionCheckBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0F172A',
  },
  missionRowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  missionRowSub: {
    fontSize: 12,
    fontWeight: '400',
    marginTop: 1,
  },
  missionRowTrack: {
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 4,
  },
  missionRowFill: {
    height: '100%',
    borderRadius: 999,
  },
  missionFooterText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 6,
    textAlign: 'center',
  },
  pathSummaryTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  videoStepWrap: { marginTop: 12, gap: 12 },
  videoGateNotice: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  videoGateNoticeDone: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  videoGateNoticeText: { fontSize: 11.5, fontWeight: '600', color: '#475569', lineHeight: 16 },
  videoGateNoticeTextDone: { color: '#475569', fontWeight: '700' },
  dewCourseSwitcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  dewCourseSwitcherLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  dewAddCourseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#E2E8F0',
    backgroundColor: 'rgba(236, 253, 245, 0.8)',
  },
  dewAddCourseBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  dewLowAiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: 'rgba(255, 251, 235, 0.92)',
    flexWrap: 'wrap',
  },
  dewLowAiBannerDark: { backgroundColor: fixedColor('#131D31'), borderColor: fixedColor('#8A6A1F') },
  dewLowAiTitleDark: { color: fixedColor('#FDE68A') },
  dewLowAiDescDark: { color: fixedColor('#CBD5E1') },
  dewLowAiIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewLowAiTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#92400E',
  },
  dewLowAiDesc: {
    fontSize: 12,
    color: '#B45309',
    marginTop: 1,
    lineHeight: 17,
  },
  dewMainGridWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 24,
  },
  dewMainLeftCol: {
    flex: 1,
    minWidth: 0,
    gap: 14,
  },
  dewMainRightCol: {
    width: 340,
    flexShrink: 0,
    gap: 16,
  },
  dewSubjectCarouselRow: {
    gap: 10,
    paddingVertical: 2,
    paddingRight: 8,
    alignItems: 'center',
  },
  dewSubjectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  dewSubjectChipActive: {
    borderColor: '#0EA5E9',
  },
  dewSubjectChipIdle: {
    borderColor: 'rgba(226, 232, 240, 0.95)',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  dewSubjectChipIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewSubjectChipName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  dewSubjectChipMeta: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  dewSubjectDivider: {
    height: 1,
    backgroundColor: 'rgba(187, 247, 208, 0.65)',
  },
  dewUnitHeaderOuter: {
    width: '100%',
    marginBottom: 0,
  },
  dewUnitHeaderBanner: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    padding: 13,
    gap: 8,
  },
  dewUnitHeaderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dewUnitStatusBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  dewUnitStatusBadgeDone: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
    borderColor: 'rgba(34, 197, 94, 0.45)',
  },
  dewUnitStatusBadgeActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  dewUnitStatusText: {
    color: '#F1F5F9',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  dewUnitStatusTextDone: {
    color: '#86EFAC',
  },
  dewUnitStatusTextActive: {
    color: '#BAE6FD',
  },
  dewUnitHeaderDesc: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 12.5,
    lineHeight: 17,
  },
  dewUnitHeaderFooter: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
  },
  dewUnitProgressGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dewUnitGuideBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  dewStagePreviewBtn: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dewStagePreviewBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  screenDewPathMode: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: spacing.xl,
    backgroundColor: 'transparent',
  },
  dewPathTimelineWrap: {
    width: '100%',
    gap: 14,
    backgroundColor: 'transparent',
  },
  dewUnitCard: {
    width: '100%',
    alignItems: 'stretch',
    padding: 0,
    gap: 10,
  },
  dewUnifiedLessonCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  dewLessonDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 1,
    backgroundColor: '#F6FBFF',
  },
  dewLessonDividerLine: {
    flex: 1,
    height: 1,
    opacity: 0.75,
  },
  dewLessonDividerDot: {
    width: 4,
    height: 4,
    borderRadius: 999,
    opacity: 0.75,
  },
  dewLessonDividerDiamond: {
    width: 5,
    height: 5,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  dewTopicAccordionSection: {
    width: '100%',
    gap: 10,
  },
  dewTopicGroupShell: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 10,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  dewTopicGroupShellCollapsed: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 5,
    gap: 0,
  },
  dewTopicNextDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
    paddingTop: 4,
  },
  dewTopicNextLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dewTopicNextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: '#F0F9FF',
  },
  dewTopicNextPillLocked: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  dewTopicNextPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369A1',
  },
  dewTopicAccordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    ...dewShadows.card,
  },
  dewTopicAccordionHeaderExpanded: {
    borderColor: '#7DD3FC',
    backgroundColor: '#F8FCFF',
  },
  dewTopicAccordionHeaderLocked: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFDF7',
  },
  dewTopicAccordionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    flexShrink: 0,
  },
  dewTopicAccordionLockDot: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 19,
    height: 19,
    borderRadius: 999,
    backgroundColor: '#B45309',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewTopicAccordionEyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#0369A1',
  },
  dewTopicAccordionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  dewTopicAccordionPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  dewTopicAccordionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 19,
  },
  dewTopicAccordionSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  dewTopicAccordionChevron: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dewTopicAccordionBody: {
    width: '100%',
    gap: 10,
    paddingTop: 2,
  },
  dewTopicLockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  dewTopicLockedBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 17,
  },
  dewMobileTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    ...dewShadows.card,
  },
  dewMobileTopBarCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 7,
  },
  dewMobileClassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: 340,
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: dewColors.borderStrong,
    backgroundColor: dewColors.surfaceSolid,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  dewMobileClassBtnCompact: {
    width: '100%',
    maxWidth: '100%',
  },
  dewMobileClassBtnText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '800',
    color: dewColors.text1,
  },
  dewMobileClassBtnPrefix: {
    color: dewColors.primary600,
    fontWeight: '800',
  },
  dewMobileClassTrialPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  dewMobileClassTrialPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#B45309',
  },
  dewMobileStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  dewMobileStatsRowCompact: {
    width: '100%',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  dewMobileStatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
  },
  dewMobileStatStreak: {
    backgroundColor: dewBadges.amber.bg,
    borderColor: dewBadges.amber.border,
  },
  dewMobileStatStreakText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: dewBadges.amber.text,
  },
  dewMobileStatXp: {
    backgroundColor: '#FEFCE8',
    borderColor: '#FDE68A',
  },
  dewMobileStatXpText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  dewMobileStatAi: {
    backgroundColor: dewBadges.blue.bg,
    borderColor: dewBadges.blue.border,
  },
  dewStatDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  dewStatTarget: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FECACA',
  },
  dewMobileStatAiText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: dewBadges.blue.text,
  },
  dewMobilePickerSheet: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: '#FFFFFF',
    padding: 16,
    gap: 10,
    ...dewShadows.card,
  },
  dewMobilePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dewMobilePickerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  dewMobilePickerSectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
    marginTop: 6,
    marginBottom: 2,
    letterSpacing: 0.4,
  },
  dewMobilePickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dewMobilePickerOptionActive: {
    backgroundColor: brandScale[600],
    borderColor: brandScale[600],
  },
  dewMobilePickerTopicActive: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  dewMobilePickerOptionText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  dewMobilePickerOptionTextActive: {
    color: '#FFFFFF',
  },
  dewMobilePickerTopicTextActive: {
    color: '#166534',
  },
  dewMobilePickerOptionLocked: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.72,
  },
  dewMobilePickerTrialPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dewMobilePickerTrialPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#B45309',
  },
  dewMobilePickerOwnedPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dewMobilePickerOwnedPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#475569',
  },
  dewMobileStageHeroCard: {
    position: 'relative',
    overflow: 'hidden',
    zIndex: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.28)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  dewStageDesktopCard: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  dewStageWavePrimary: {
    position: 'absolute',
    right: -42,
    top: -64,
    width: 240,
    height: 185,
    borderRadius: 999,
    transform: [{ rotate: '-14deg' }],
  },
  dewStageWaveSecondary: {
    position: 'absolute',
    right: 36,
    bottom: -76,
    width: 210,
    height: 160,
    borderRadius: 999,
    transform: [{ rotate: '10deg' }],
  },
  dewStageMascotSlot: {
    position: 'relative',
    paddingTop: 4,
    flexShrink: 0,
  },
  dewStageSparklesRow: {
    position: 'absolute',
    top: -2,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    zIndex: 3,
  },
  dewStageSparkleTick: {
    width: 2,
    height: 7,
    borderRadius: 1,
  },
  dewStageSparkleTickTall: {
    width: 2,
    height: 9,
    borderRadius: 1,
  },
  dewStageMascotMedallion: {
    position: 'relative',
    width: 52,
    height: 52,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.28)',
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dewStageMascotMedallionSm: {
    position: 'relative',
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.28)',
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dewStageLockBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewStageDivider: {
    width: 1,
    height: 40,
    marginTop: 6,
    flexShrink: 0,
  },
  dewStageHeaderTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  dewStageIndexText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  dewStageProgressDot: {
    position: 'absolute',
    top: -1.5,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dewStageDesktopTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  dewStageActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  dewMobileHeroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    zIndex: 2,
  },
  dewMobileHeroTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  dewStageDesktopTitle: {
    minWidth: 0,
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 23,
  },
  dewStageDesktopDesc: {
    color: 'rgba(226, 232, 240, 0.86)',
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 17,
  },
  dewMobileStageHeroTitle: {
    minWidth: 0,
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
  dewMobileStageHeroDesc: {
    color: 'rgba(226, 232, 240, 0.86)',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  dewMobileLockedAccordionCard: {
    padding: 16,
    gap: 12,
  },
  dewMobileLockedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  dewMobileLockedPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  dewMobileLockedPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.35,
    color: '#64748B',
    textTransform: 'uppercase',
  },
  dewMobileLockedTitle: {
    fontSize: 16.5,
    fontWeight: '900',
    lineHeight: 22,
    color: '#1E293B',
  },
  dewMobileLockedTrophyBox: {
    position: 'relative',
    width: 54,
    height: 54,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewMobileLockedLockBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewMobileLockedExpandBody: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.7)',
    gap: 10,
  },
  newLearnerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  newLearnerTitle: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  newLearnerDesc: {
    color: '#475569',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  newLearnerCloseBtn: {
    padding: 4,
    borderRadius: 999,
  },
}));
