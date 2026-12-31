import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, AppState, DeviceEventEmitter, Easing, Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  ArrowRight, Award, BookOpen, Calendar, CalendarDays, CheckCircle, ChevronLeft, ChevronRight, ClipboardList,
  Clock, Code2, Compass, Cpu, ExternalLink, Flame, Gamepad2, GraduationCap, Laptop, Lock, Monitor, Play, PlayCircle, Plus, Presentation, Sheet, Target, Trophy, Video, X, Zap, type LucideIcon,
} from 'lucide-react-native';
import { ClipboardCheck, FileText, WalletCards } from 'lucide-react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useAuth } from '../app/AuthContext';
import { Avatar, AppScreen, Card, ErrorState, LoadingSkeleton, SectionHeading, StatusBadge, ProgressBar } from '../components/ui';
import { LearningLeaderboardCard } from '../components/LearningLeaderboardCard';
import { pickActivePathTopic } from '../utils/pickActivePathTopic';
import { computeCourseProgress } from '../../../shared/dailyPractice/courseProgress.mjs';
import { pathTopicHasLearningProgress, pathTopicNextLinePrefix } from '../../../shared/dailyPractice/lastPathTopic.mjs';
import { formatFriendlySubjectName } from '../../../shared/lms/formatFriendlySubjectName.mjs';
import { resolveSavedPathTopicId, syncLastPathTopicFromServer } from '../utils/lastPathTopic';
import {
  LAST_STUDY_UPDATED_EVENT,
  formatLmsTimestamp,
  formatResumeTimeAgo,
  readLastStudySession,
  type LastStudySession,
} from '../utils/resumeLearning';
import { isMeetEnded, isMeetLiveNow, meetLessonName, vnScheduleClock } from '../utils/meetJoin';
import { dedupeTeacherSchedules, normalizeTimeHHmm, selectTeacherTodaySchedules } from '../../../shared/schedule/dedupeTodaySchedules.mjs';
import { buildTeacherOverviewAssignments } from '../../../shared/students/teacherAssignedStudents.mjs';
import { isFreePortalLocked, isFreePortalMenu } from '../components/FreePortalModals';
import { hasMeetAccessClient } from '../services/subscriptionApi';
import { CompactCoursePicker, type CoursePickerItem } from '../components/CompactCoursePicker';
import { WelcomeHero, type WelcomeChip } from '../components/WelcomeHero';
import { DashboardAdBannerCarousel } from '../components/DashboardAdBannerCarousel';
import { DAILY_PRACTICE_STATS_EVENT, dailyPracticeApi, type DpStats } from '../services/dailyPracticeApi';
import {
  LEARNING_GOAL_CHANGED_EVENT,
  OPEN_LEARNING_GOAL_EVENT,
  STUDY_MINUTE_EVENT,
  formatStudyMinutes,
  getLearningGoal,
  periodLabel,
  type LearningGoalData,
} from '../services/learningGoalApi';
import {
  assignmentService, evaluationService,
  quizService, scheduleService, studentProfileService, studentService,
} from '../services/mockService';
import { useMockResource } from '../hooks/useMockResource';
import { SOCKET_EVENTS } from '../services/socketService';
import { mobileApiRequest } from '../services/apiClient';
import { getTeacherDashboardMetrics } from '../services/teacherApi';
import { buildStudentDashboardActivity } from '../services/studentDashboardActivity';
import { brandScale, colors, radius, spacing, typography } from '../theme/tokens';
import type { AppStackParamList, MainTabsParamList } from '../navigation/types';
import { DuoButton } from '../components/duo/DuoButton';
import { DuoDailyQuestsCard } from '../components/duo/DuoDailyQuestsCard';
import { ReferralRewardCard } from '../components/ReferralRewardCard';
import { DewButton } from '../components/giasutinhoc24h/DewButton';
import { DewCard } from '../components/giasutinhoc24h/DewCard';
import { DewGradientFill } from '../components/giasutinhoc24h/DewGradientFill';
import { DewScreenBackdrop } from '../components/giasutinhoc24h/DewScreenBackdrop';
import { GiaSuTinHoc24hMascotAvatar } from '../components/dailyPractice/GiaSuTinHoc24hMascotAvatar';
import { useSafeIsFocused } from '../hooks/useSafeIsFocused';
import { SeasonalBannerDecor } from '../components/SeasonalBannerDecor';
import { useSeasonalBannerTheme } from '../utils/seasonalBannerTheme';
import { GiaSuTinHoc24hXPShopModal } from '../components/dailyPractice/GiaSuTinHoc24hXPShopModal';
import { hydrateGiaSuTinHoc24hMascotCache } from '../utils/dewMascotStore';
import { cleanCourseShortTitle, giaSuTinHoc24hClassApi, type GiaSuTinHoc24hClassItem } from '../services/giaSuTinHoc24hClassApi';
import {
  GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT,
  extractCourseTopicIds,
  mergeEnrolledAndTrialCourses,
  readTrialCourseIds,
  writeActiveCourseId,
  type DewEnrolledCourse,
} from '../utils/trialCoursesStorage';
import { isNativeCompanionMode } from '../services/nativeIapService';
import { useLanguage } from '../i18n/LanguageContext';

function getMobileCourseSubjectVisual(title = ''): { Icon: LucideIcon; gradient: readonly [string, string, string] } {
  const s = String(title || '').toLowerCase();
  if (/excel|bảng tính|sheet/.test(s)) {
    return { Icon: Sheet, gradient: ['#4ADE80', '#22C55E', '#15803D'] };
  }
  if (/word|văn bản|soạn thảo/.test(s)) {
    return { Icon: FileText, gradient: ['#60A5FA', '#2563EB', '#1D4ED8'] };
  }
  if (/powerpoint|trình chiếu|slide/.test(s)) {
    return { Icon: Presentation, gradient: ['#FB923C', '#F97316', '#C2410C'] };
  }
  if (/mos|ic3|chứng chỉ|chứng nhận/.test(s)) {
    return { Icon: Award, gradient: ['#FBBF24', '#F59E0B', '#D97706'] };
  }
  if (/lớp\s*5|tiểu học/.test(s)) {
    return { Icon: Cpu, gradient: ['#F472B6', '#EC4899', '#DB2777'] };
  }
  if (/lớp\s*4/.test(s)) {
    return { Icon: BookOpen, gradient: ['#4ADE80', '#22C55E', '#16A34A'] };
  }
  if (/lớp\s*3|gõ phím/.test(s)) {
    return { Icon: Laptop, gradient: ['#818CF8', '#6366F1', '#4F46E5'] };
  }
  if (/scratch|python|code|lập trình|thcs|lớp\s*[6789]/.test(s)) {
    return { Icon: Code2, gradient: ['#A78BFA', '#7C3AED', '#5B21B6'] };
  }
  if (/thpt|lớp\s*1[012]/.test(s)) {
    return { Icon: Compass, gradient: ['#4ADE80', '#22C55E', '#16A34A'] };
  }
  return { Icon: Monitor, gradient: ['#38BDF8', '#0EA5E9', '#0284C7'] };
}
import { dewGradients, dewShadows } from '../theme/giaSuTinHoc24hTokens';
import { listOfflineVideos } from '../services/offlineVideos';
import { saveHomeWidgetSnapshot } from '../services/widgetSync';

type RootNavigation = NativeStackNavigationProp<AppStackParamList>;
type TabNavigation = BottomTabNavigationProp<MainTabsParamList>;

function scheduleIsLive(item: { date?: string; startTime?: string; endTime?: string; time: string } | undefined) {
  if (!item?.date) return false;
  const times = item.time.match(/\d{1,2}:\d{2}/g) || [];
  const start = normalizeTimeHHmm(item.startTime || times[0]);
  const end = normalizeTimeHHmm(item.endTime || times[1]);
  if (!start || !end) return false;
  const startAt = new Date(`${item.date}T${start}:00+07:00`).getTime();
  const endAt = new Date(`${item.date}T${end}:00+07:00`).getTime();
  const now = Date.now();
  return Number.isFinite(startAt) && Number.isFinite(endAt) && now >= startAt && now <= endAt;
}

function scheduleIsCurrentOrFuture(item: { date?: string; startTime?: string; endTime?: string; time: string; status: string }) {
  if (item.status !== 'upcoming' || !item.date) return false;
  const times = item.time.match(/\d{1,2}:\d{2}/g) || [];
  const start = normalizeTimeHHmm(item.startTime || times[0]);
  const end = normalizeTimeHHmm(item.endTime || times[1] || start);
  if (!start) {
    const todayKey = vnScheduleClock().day;
    return item.date >= todayKey;
  }
  const startAt = new Date(`${item.date}T${start}:00+07:00`).getTime();
  const endAt = new Date(`${item.date}T${end}:00+07:00`).getTime();
  return Number.isFinite(startAt) && Number.isFinite(endAt) && endAt >= Date.now();
}

function normalizeDashboardCourse(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

type MeetClassRow = {
  _id?: string;
  id?: string;
  title?: string;
  day?: string;
  slot?: string;
  slotKey?: string;
  slotLabel?: string;
  startTime?: string;
  endTime?: string;
  linkHoc?: string;
  status?: string;
  note?: string;
};

type MeetCardItem = MeetClassRow & {
  live: boolean;
  dayLabel: string;
  nextStart: number;
};

function shortDayLabel(dayKey?: string) {
  const [, month, day] = String(dayKey || '').split('-');
  return day && month ? `${day}/${month}` : 'Hôm nay';
}

function parseHmToMinutes(timeStr?: string) {
  const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function upcomingDayLabel(day?: string) {
  const key = String(day || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return formatMeetDayLabel(day);
  const weekday = new Date(`${key}T12:00:00+07:00`).toLocaleDateString('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' });
  const [, month, date] = key.split('-');
  return `${weekday} ${date}/${month}`;
}

function formatMeetDayLabel(day?: string) {
  const key = String(day || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return key || 'Hôm nay';
  const [, month, date] = key.split('-');
  return `${date}/${month}`;
}

/** Khớp web StudentOverviewTab - live theo ngày `day` từ admin + giờ VN. */
function sortMeetClasses(rows: MeetClassRow[] = []): MeetCardItem[] {
  const clock = vnScheduleClock();
  return [...rows]
    .map((m) => {
      const isToday = m.day === clock.day;
      const live = isMeetLiveNow({
        day: m.day,
        startTime: m.startTime,
        endTime: m.endTime,
        nowDay: clock.day,
        nowMinutes: clock.minutes,
      });
      const start = parseHmToMinutes(m.startTime) ?? 0;
      const futureToday = isToday && clock.minutes < start;
      const nextStart = live
        ? -1
        : futureToday
          ? start - clock.minutes
          : m.day && m.day > clock.day
            ? 100000 + start
            : 200000 + start;
      let dayLabel = formatMeetDayLabel(m.day);
      if (live) dayLabel = 'Đang diễn ra';
      else if (isToday) dayLabel = 'Hôm nay';
      return { ...m, live, nextStart, dayLabel };
    })
    .sort((a, b) => a.nextStart - b.nextStart);
}

async function openDashboardLink(url: string) {
  try {
    await Linking.openURL(url);
  } catch (error) {
    Alert.alert('Không thể mở liên kết', error instanceof Error ? error.message : 'Vui lòng thử lại.');
  }
}

const HomeOverviewMascotCoach = React.memo(function HomeOverviewMascotCoach({
  holidayMascotSource,
  userId,
}: {
  holidayMascotSource?: React.ComponentProps<typeof Image>['source'];
  userId?: string;
}) {
  return (
    <View style={[styles.dewHeroMascotWrap, { position: 'relative', zIndex: 30, width: 50, height: 50, marginTop: 0, marginRight: 0 }]}>
      {holidayMascotSource ? (
        <View style={{ width: 50, height: 50, alignItems: 'center', justifyContent: 'center' }}>
          <Image source={holidayMascotSource} style={{ width: 50, height: 50 }} resizeMode="contain" />
        </View>
      ) : (
        <GiaSuTinHoc24hMascotAvatar size={48} userId={userId} />
      )}
    </View>
  );
});

export function HomeScreen() {
  const { user, subscription, refreshSubscription } = useAuth();
  const { t, tr } = useLanguage();
  const [xpShopOpen, setXpShopOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const { width: windowWidth } = useWindowDimensions();
  const isWide = windowWidth >= 1024;
  const tabNavigation = useNavigation<TabNavigation>();
  const navigation = tabNavigation.getParent<RootNavigation>();
  const isTeacher = user?.role === 'teacher';
  const [selectedCourse, setSelectedCourse] = useState('');
  const [practice, setPractice] = useState<Awaited<ReturnType<typeof dailyPracticeApi.overview>> | null>(null);
  const [pathData, setPathData] = useState<Awaited<ReturnType<typeof dailyPracticeApi.path>> | null>(null);
  const [meetClasses, setMeetClasses] = useState<MeetClassRow[]>([]);
  const [savedPathTopicId, setSavedPathTopicId] = useState('');
  const [lastStudy, setLastStudy] = useState<LastStudySession | null>(null);
  const [goalData, setGoalData] = useState<LearningGoalData | null>(null);
  const [dewVisibleCourses, setDewVisibleCourses] = useState<GiaSuTinHoc24hClassItem[]>([]);
  const [trialCourseIds, setTrialCourseIds] = useState<string[]>([]);
  const dewStudentId = String(user?.id || (user as { _id?: string } | null)?._id || '').trim();

  const isHomeFocused = useSafeIsFocused();

  useEffect(() => {
    if (isTeacher || !dewStudentId) {
      setTrialCourseIds([]);
      return undefined;
    }
    let alive = true;
    void readTrialCourseIds(dewStudentId).then((ids) => {
      if (alive) setTrialCourseIds(ids);
    });
    const sub = DeviceEventEmitter.addListener(
      GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT,
      (payload?: { studentId?: string; trialIds?: string[] }) => {
        if (!alive) return;
        if (payload?.studentId && payload.studentId !== dewStudentId) return;
        if (Array.isArray(payload?.trialIds)) {
          setTrialCourseIds(payload.trialIds);
        } else {
          void readTrialCourseIds(dewStudentId).then((ids) => {
            if (alive) setTrialCourseIds(ids);
          });
        }
      },
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, [isTeacher, dewStudentId, isHomeFocused]);

  useEffect(() => {
    if (!isHomeFocused) return undefined;
    setNowTick(Date.now());
    const t = setInterval(() => {
      if (AppState.currentState === 'active') setNowTick(Date.now());
    }, 15_000);
    return () => clearInterval(t);
  }, [isHomeFocused]);

  const reloadStudentHomeData = useCallback((force = false) => {
    if (isTeacher || !user || user.previewMode) return;
    const userKey = String(user.id || user._id || '').trim();
    if (isFreePortalMenu(user)) {
      void hydrateGiaSuTinHoc24hMascotCache(userKey);
    }
    void readLastStudySession(userKey).then(setLastStudy);
    getLearningGoal().then(setGoalData).catch(() => { });
    dailyPracticeApi.overview(force ? { force: true } : undefined).then(setPractice).catch(() => { });
    dailyPracticeApi.pathSummary(force ? { force: true } : undefined)
      .then((data) => {
        setPathData(data);
        const serverId = String(data.activeTopicId || '').trim();
        void syncLastPathTopicFromServer(serverId, userKey);
        void resolveSavedPathTopicId(userKey, serverId).then(setSavedPathTopicId);
      })
      .catch(() => { });
    mobileApiRequest<{ data?: MeetClassRow[] }>('/meet-classes/mine')
      .then((res) => setMeetClasses(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setMeetClasses([]));
    if (isFreePortalMenu(user)) {
      giaSuTinHoc24hClassApi.myVisible()
        .then((res) => setDewVisibleCourses(Array.isArray(res?.data) ? res.data : []))
        .catch(() => { });
    }
  }, [isTeacher, user]);

  const didInitialStudentFocusRef = useRef(false);
  const lastStudentReloadAtRef = useRef(Date.now());
  useFocusEffect(useCallback(() => {
    if (!didInitialStudentFocusRef.current) {
      didInitialStudentFocusRef.current = true;
      lastStudentReloadAtRef.current = Date.now();
      reloadStudentHomeData();
      return;
    }
    if (Date.now() - lastStudentReloadAtRef.current < 4_000) return;
    lastStudentReloadAtRef.current = Date.now();
    reloadStudentHomeData(true);
  }, [reloadStudentHomeData]));

  useEffect(() => {
    if (isTeacher || !user || user.previewMode) return undefined;
    const onUnlockOrSubChanged = () => {
      reloadStudentHomeData(true);
      void refreshSubscription();
    };
    const subs = [
      DeviceEventEmitter.addListener('mobile:free-portal-unlocked', onUnlockOrSubChanged),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.FREE_PORTAL_UNLOCKED, onUnlockOrSubChanged),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.FREE_PORTAL_LOCKED, onUnlockOrSubChanged),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.SUBSCRIPTION_UPDATED, onUnlockOrSubChanged),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_PAID, onUnlockOrSubChanged),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.GIASUTINHOC24H_CLASS_EXPIRED, onUnlockOrSubChanged),
    ];
    return () => {
      subs.forEach((s) => s.remove());
    };
  }, [isTeacher, refreshSubscription, reloadStudentHomeData, user]);
  useEffect(() => {
    if (isTeacher || !user || user.previewMode) return undefined;
    const userKey = String(user.id || user._id || '').trim();
    const sub = DeviceEventEmitter.addListener(
      DAILY_PRACTICE_STATS_EVENT,
      (detail?: Partial<DpStats> & { stats?: Partial<DpStats>; xpTotal?: number | null; studyXpTotal?: number | null }) => {
        if (!detail) return;
        setPractice((prev) => {
          if (!prev) return prev;
          const patch: Partial<DpStats> = detail.stats ? { ...detail.stats } : {};
          if (typeof detail.studyXpTotal === 'number') patch.studyXpTotal = detail.studyXpTotal;
          if (typeof detail.xpTotal === 'number') patch.xpTotal = detail.xpTotal;
          if (typeof detail.todayXp === 'number') patch.todayXp = detail.todayXp;
          if (typeof detail.streak === 'number') patch.streak = detail.streak;
          if (typeof detail.playedToday === 'boolean') patch.playedToday = detail.playedToday;
          if (Array.isArray(detail.claimedDailyQuestIds)) patch.claimedDailyQuestIds = detail.claimedDailyQuestIds;
          if (Object.keys(patch).length === 0) return prev;
          return { ...prev, stats: { ...prev.stats, ...patch } };
        });
      },
    );
    const resumeSub = DeviceEventEmitter.addListener(LAST_STUDY_UPDATED_EVENT, (sessionData?: LastStudySession) => {
      if (!sessionData) return;
      if (userKey && sessionData.studentId && sessionData.studentId !== userKey) return;
      setLastStudy(sessionData);
    });
    const goalChangedSub = DeviceEventEmitter.addListener(LEARNING_GOAL_CHANGED_EVENT, (next?: LearningGoalData | null) => {
      if (next && typeof next === 'object' && 'progress' in next) setGoalData(next);
      else getLearningGoal().then(setGoalData).catch(() => { });
      dailyPracticeApi.overview({ force: true }).then(setPractice).catch(() => { });
      dailyPracticeApi.pathSummary({ force: true }).then(setPathData).catch(() => { });
    });
    const minuteSub = DeviceEventEmitter.addListener(STUDY_MINUTE_EVENT, (result: { todayMinutes?: number }) => {
      const todayMinutes = Number(result?.todayMinutes);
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
    return () => {
      sub.remove();
      resumeSub.remove();
      goalChangedSub.remove();
      minuteSub.remove();
    };
  }, [isTeacher, user]);
  const schedulesLoader = useCallback(() => (
    isTeacher
      ? scheduleService.list('teacher')
      : isFreePortalMenu(user)
        ? Promise.resolve([])
        : scheduleService.list('student')
  ), [isTeacher, user]);
  const assignmentsLoader = useCallback(() => (
    isTeacher
      ? assignmentService.list('teacher', user)
      : isFreePortalLocked(user)
        ? Promise.resolve([])
        : assignmentService.list('student', user)
  ), [isTeacher, user]);
  const studentsLoader = useCallback(() => studentService.assigned(user), [user]);
  const teacherMetricsLoader = useCallback(() => isTeacher && user
    ? getTeacherDashboardMetrics(user)
    : Promise.resolve(null), [isTeacher, user]);
  const profileLoader = useCallback(() => !isTeacher && user
    ? studentProfileService.get(user)
    : Promise.resolve(null), [isTeacher, user]);
  const quizzesLoader = useCallback(() => (
    !isTeacher && user && !isFreePortalLocked(user)
      ? quizService.studentList(user)
      : Promise.resolve([])
  ), [isTeacher, user]);
  const evaluationActivityLoader = useCallback(() => (
    isTeacher || !user || isFreePortalMenu(user)
      ? Promise.resolve([])
      : evaluationService.activity(user)
  ), [isTeacher, user]);
  const schedules = useMockResource(schedulesLoader);
  const assignments = useMockResource(assignmentsLoader);
  const students = useMockResource(studentsLoader);
  const teacherMetrics = useMockResource(teacherMetricsLoader);
  const profile = useMockResource(profileLoader);
  const quizzes = useMockResource(quizzesLoader);
  const evaluationActivity = useMockResource(evaluationActivityLoader);
  const didInitialResourceFocusRef = useRef(false);
  const lastResourceFocusAtRef = useRef(Date.now());
  useFocusEffect(useCallback(() => {
    if (!didInitialResourceFocusRef.current) {
      didInitialResourceFocusRef.current = true;
      lastResourceFocusAtRef.current = Date.now();
      return;
    }
    if (Date.now() - lastResourceFocusAtRef.current < 10_000) return;
    lastResourceFocusAtRef.current = Date.now();
    schedules.silentReload();
    assignments.silentReload();
    students.silentReload();
    teacherMetrics.silentReload();
    profile.silentReload();
    quizzes.silentReload();
    evaluationActivity.silentReload();
  }, [
    assignments.silentReload, evaluationActivity.silentReload, profile.silentReload, quizzes.silentReload, schedules.silentReload, students.silentReload, teacherMetrics.silentReload,
  ]));
  useEffect(() => {
    const reloadTeacherStudents = () => {
      if (isTeacher) students.silentReload();
    };
    const onDataRefresh = (payload?: { type?: string }) => {
      if (!payload?.type || /schedule|attendance/i.test(String(payload.type))) {
        schedules.silentReload();
      }
      if (isTeacher && (!payload?.type || /student|attendance/i.test(String(payload.type)))) {
        students.silentReload();
      }
    };
    const subscriptions = [
      DeviceEventEmitter.addListener(SOCKET_EVENTS.SCHEDULE_NEW, schedules.silentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.SCHEDULE_UPDATED, schedules.silentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.SCHEDULE_CANCELLED, schedules.silentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.ATTENDANCE_AWAITING_CONFIRM, schedules.silentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.ATTENDANCE_CONFIRMED, () => {
        schedules.silentReload();
        reloadTeacherStudents();
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.ATTENDANCE_REJECTED, schedules.silentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.ATTENDANCE_ADMIN_MAKEUP_COMPLETED, () => {
        schedules.silentReload();
        reloadTeacherStudents();
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.STUDENT_CHANGED, reloadTeacherStudents),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.DATA_REFRESH, onDataRefresh),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [isTeacher, schedules.silentReload, students.silentReload]);

  const studentEnrollments = profile.data?.enrollments || user?.enrollments || [];
  const freeMenu = isFreePortalMenu(user, studentEnrollments);
  const isBrandStudent = Boolean(user && user.role === 'student' && !freeMenu);
  const activeEnrollments = studentEnrollments.filter((enrollment) => enrollment.status === 'Đang học');
  const courseOptions = useMemo(() => [...studentEnrollments].sort((a, b) => {
    const aCompleted = a.status === 'Hoàn thành'
      || ((a.totalSessions ?? 0) > 0 && (a.completedSessions || 0) >= (a.totalSessions ?? 0));
    const bCompleted = b.status === 'Hoàn thành'
      || ((b.totalSessions ?? 0) > 0 && (b.completedSessions || 0) >= (b.totalSessions ?? 0));
    return Number(aCompleted) - Number(bCompleted);
  }), [studentEnrollments]);
  const currentEnrollment = courseOptions.find((enrollment) => enrollment.courseName === selectedCourse)
    || activeEnrollments[0]
    || courseOptions[0];
  const currentCourse = currentEnrollment?.courseName || user?.course || '';
  const freePortalCourse = currentCourse.trim().toLocaleLowerCase('vi') === 'tài khoản miễn phí' || freeMenu;

  const coursePickerItems = useMemo<CoursePickerItem[]>(() => courseOptions.map((enrollment) => {
    const total = Number(enrollment.totalSessions) > 0 ? Number(enrollment.totalSessions) : 12;
    const done = enrollment.completedSessions ?? 0;
    return {
      key: enrollment.id,
      name: enrollment.courseName,
      teacherName: enrollment.teacherName,
      done,
      total,
      pct: Math.min(100, Math.max(0, enrollment.progress ?? (total > 0 ? Math.round(done / total * 100) : 0))),
      completed: enrollment.status === 'Hoàn thành' || (total > 0 && done >= total),
    };
  }), [courseOptions]);
  const scheduleMatchesCourse = useCallback((item: { courseName?: string; subject?: string; title: string }) => {
    if (isTeacher || !currentCourse) return true;
    const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
    const itemCourse = item.courseName || item.subject || item.title;
    return normalize(itemCourse) === normalize(currentCourse);
  }, [currentCourse, isTeacher]);
  const studentSchedules = useMemo(
    () => (schedules.data || []).filter(scheduleMatchesCourse),
    [scheduleMatchesCourse, schedules.data],
  );
  const studentAssignments = useMemo(() => {
    if (isTeacher || !currentCourse) return assignments.data || [];
    const activeCourse = normalizeDashboardCourse(currentCourse);
    return (assignments.data || []).filter((item) => {
      const course = normalizeDashboardCourse(item.courseName || '');
      return !course || course === activeCourse;
    });
  }, [assignments.data, currentCourse, isTeacher]);
  const firstSchedule = useMemo(() => {
    void nowTick;
    const now = Date.now();
    const { day: todayKey } = vnScheduleClock();
    const source = isTeacher ? dedupeTeacherSchedules(schedules.data || []) : studentSchedules;
    const upcoming = source
      .filter((item) => item.status === 'upcoming' && item.date)
      .filter(scheduleIsCurrentOrFuture)
      .sort((a, b) => `${a.date} ${normalizeTimeHHmm(a.startTime || a.time)}`.localeCompare(`${b.date} ${normalizeTimeHHmm(b.startTime || b.time)}`));
    return upcoming.find((item) => {
      if (item.date !== todayKey) return false;
      const start = normalizeTimeHHmm(item.startTime || item.time.match(/\d{1,2}:\d{2}/)?.[0]);
      const end = normalizeTimeHHmm(item.endTime || item.time.match(/\d{1,2}:\d{2}/g)?.[1]);
      if (!start || !end) return false;
      const startAt = new Date(`${item.date}T${start}:00+07:00`).getTime();
      const endAt = new Date(`${item.date}T${end}:00+07:00`).getTime();
      return Number.isFinite(startAt) && Number.isFinite(endAt) && now >= startAt && now <= endAt;
    }) || upcoming[0];
  }, [isTeacher, schedules.data, studentSchedules, nowTick]);
  const firstScheduleIsLive = scheduleIsLive(firstSchedule);
  const meetCards = useMemo(() => sortMeetClasses(meetClasses), [meetClasses, nowTick]);
  const liveMeet = useMemo(() => meetCards.find((m) => m.live) || null, [meetCards]);
  const nextMeetForEmpty = useMemo(() => {
    const { day: todayKey } = vnScheduleClock();
    return [...meetClasses]
      .filter((m) => m.status !== 'cancelled' && m.day && m.day >= todayKey)
      .sort((a, b) => `${a.day || ''} ${a.startTime || ''}`.localeCompare(`${b.day || ''} ${b.startTime || ''}`))[0] || null;
  }, [meetClasses, nowTick]);
  const nextMeet = meetCards[0] || null;
  const studentHeroChips = useMemo<WelcomeChip[]>(() => {
    if (firstScheduleIsLive && firstSchedule) {
      return [{ live: true, label: `Đang diễn ra · ${firstSchedule.time} · ${firstSchedule.courseName || currentCourse || 'Buổi học'}` }];
    }
    if (liveMeet) {
      return [{ live: true, label: `Đang diễn ra · Meet ${meetLessonName(liveMeet)} ${liveMeet.startTime || ''}–${liveMeet.endTime || ''}` }];
    }
    const chips: WelcomeChip[] = [];
    if (firstSchedule) {
      chips.push({ icon: Calendar, label: `Buổi tới: ${firstSchedule.time} · ${firstSchedule.dateLabel}` });
    }
    if (nextMeet) {
      chips.push({ icon: Video, label: `Meet · ${meetLessonName(nextMeet)} · ${nextMeet.startTime || ''}–${nextMeet.endTime || ''} · ${nextMeet.dayLabel}` });
    }
    return chips;
  }, [currentCourse, firstSchedule, firstScheduleIsLive, liveMeet, nextMeet]);

  // ── Lịch học hôm nay trên mobile ──────────────────────────────────────────
  const todayMobileClasses = useMemo(() => {
    void nowTick;
    const { day: todayKey, minutes: nowMinutes } = vnScheduleClock();
    const list: Array<{
      id: string;
      title: string;
      time: string;
      dateLabel: string;
      meetLink: string;
      live: boolean;
      joinable?: boolean;
      ended?: boolean;
      waitLabel?: string;
      teacher?: string;
    }> = [];

    (studentSchedules || [])
      .filter((item) => item.date === todayKey && item.status !== 'cancelled')
      .forEach((item) => {
        const ended = isMeetEnded({
          day: item.date,
          endTime: item.endTime,
          nowDay: todayKey,
          nowMinutes,
        });
        const live = scheduleIsLive(item) && !ended;
        const enrollmentLinks = Array.isArray(profile.data?.enrollments)
          ? profile.data.enrollments
          : [];
        const nonCancelledEnrollments = enrollmentLinks.filter(
          (e) => !['cancelled', 'refunded'].includes(String((e as { status?: string }).status || '').toLowerCase()),
        );
        const itemCourseNorm = String(item.courseName || '').trim().toLowerCase();
        const matchedEnrollment = (item.teacherId && itemCourseNorm
          ? nonCancelledEnrollments.find((e) => (
            e.teacherId === item.teacherId
            && String(e.courseName || '').trim().toLowerCase() === itemCourseNorm
          ))
          : null)
          || (itemCourseNorm
            ? nonCancelledEnrollments.find((e) => String(e.courseName || '').trim().toLowerCase() === itemCourseNorm)
            : null)
          || (item.teacherId && !itemCourseNorm
            ? nonCancelledEnrollments.find((e) => e.teacherId === item.teacherId)
            : null)
          || null;
        const allowRootFallback = enrollmentLinks.length === 0
          || (matchedEnrollment && (Boolean((matchedEnrollment as { isPrimary?: boolean }).isPrimary) || enrollmentLinks.length === 1));
        const rootMeetFallback = allowRootFallback
          ? (
            (typeof profile.data?.student?.linkHoc === 'string' ? profile.data.student.linkHoc : '')
            || (typeof profile.data?.student?.joinClassUrl === 'string' ? profile.data.student.joinClassUrl : '')
            || (typeof profile.data?.student?.online_meeting_url === 'string' ? profile.data.student.online_meeting_url : '')
            || (typeof (user as { linkHoc?: string } | null)?.linkHoc === 'string' ? (user as { linkHoc?: string }).linkHoc : '')
          )
          : '';
        const rawMeetLink = item.meetingUrl
          || (item as { linkHoc?: string }).linkHoc
          || matchedEnrollment?.linkHoc
          || rootMeetFallback;
        const trimmedLink = String(rawMeetLink || '').trim();
        const normalizedLink = trimmedLink && !/^https?:\/\//i.test(trimmedLink)
          ? `https://${trimmedLink}`
          : trimmedLink;
        list.push({
          id: String(item.id || `1on1-${item.date}-${item.time}`),
          title: item.title || item.subject || item.courseName || currentCourse || 'Buổi học 1 kèm 1',
          time: item.time || `${item.startTime || ''} - ${item.endTime || ''}`,
          dateLabel: shortDayLabel(item.date) || 'Hôm nay',
          meetLink: normalizedLink,
          live,
          joinable: live,
          ended,
          waitLabel: item.startTime ? `Vào lúc ${item.startTime}` : 'Chưa đến giờ vào lớp',
          teacher: item.teacherName || item.person || '',
        });
      });

    (meetClasses || [])
      .filter((m) => m.status !== 'cancelled' && m.day === todayKey)
      .forEach((m) => {
        const ended = isMeetEnded({
          day: m.day,
          endTime: m.endTime,
          nowDay: todayKey,
          nowMinutes,
        });
        const live = isMeetLiveNow({
          day: m.day,
          startTime: m.startTime,
          endTime: m.endTime,
          nowDay: todayKey,
          nowMinutes,
        }) && !ended;
        const joinable = live;
        const rawLink = String(m.linkHoc || '').trim();
        const normalizedMeetLink = rawLink && !/^https?:\/\//i.test(rawLink) ? `https://${rawLink}` : rawLink;
        list.push({
          id: String(m._id || m.id || `meet-${m.day}-${m.startTime}`),
          title: meetLessonName(m),
          time: m.startTime && m.endTime ? `${m.startTime} – ${m.endTime}` : (m.slotLabel || 'Trong ngày'),
          dateLabel: shortDayLabel(m.day),
          meetLink: normalizedMeetLink,
          live,
          joinable,
          ended,
          waitLabel: m.startTime ? `Vào lúc ${m.startTime}` : 'Chưa đến giờ vào lớp',
          teacher: '',
        });
      });

    return list.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0));
  }, [studentSchedules, meetClasses, currentCourse, profile.data, user, nowTick]);
  const nextLesson = useMemo(() => {
    const { day: todayKey } = vnScheduleClock();
    const rows: Array<{ sort: string; name: string; meta: string; meetLink?: string }> = [];
    const normalizeLink = (raw?: string | null) => {
      const trimmed = String(raw || '').trim();
      return trimmed && !/^https?:\/\//i.test(trimmed) ? `https://${trimmed}` : trimmed;
    };
    meetClasses.forEach((item) => {
      if (!item.day || item.day <= todayKey || item.status === 'cancelled') return;
      rows.push({
        sort: `${item.day} ${item.startTime || ''}`,
        name: meetLessonName(item),
        meta: `${item.startTime || ''}–${item.endTime || ''} (${upcomingDayLabel(item.day)})`,
        meetLink: normalizeLink(item.linkHoc),
      });
    });
    studentSchedules.forEach((item) => {
      if (!item.date || item.date <= todayKey || item.status === 'cancelled') return;
      rows.push({
        sort: `${item.date} ${item.startTime || ''}`,
        name: item.title || item.subject || item.courseName || 'Buổi học',
        meta: `${item.time || `${item.startTime || ''}–${item.endTime || ''}`} (${upcomingDayLabel(item.date)})`,
        meetLink: normalizeLink(item.meetingUrl || (item as { linkHoc?: string }).linkHoc),
      });
    });
    rows.sort((a, b) => a.sort.localeCompare(b.sort));
    return rows;
  }, [meetClasses, studentSchedules, nowTick]);
  const assignmentsToGrade = assignments.data?.filter((item) => item.status === 'Cần chấm') || [];
  const pendingAssignments = studentAssignments.filter((item) => item.mySubmission
    ? false
    : item.status === 'Chưa làm' || item.status === 'Quá hạn');
  const gradeEntries = buildStudentDashboardActivity(
    profile.data?.student,
    studentAssignments,
    quizzes.data || [],
    evaluationActivity.data || [],
    currentCourse,
  );
  const completedSessions = Number(currentEnrollment?.completedSessions ?? user?.completedSessions) || 0;
  const rawTotalSessions = currentEnrollment?.totalSessions ?? user?.totalSessions;
  const totalSessions = currentEnrollment
    ? (Number(rawTotalSessions) > 0 ? Number(rawTotalSessions) : 12)
    : (Number(rawTotalSessions) > 0 ? Number(rawTotalSessions) : null);
  const sessionCountsAvailable = completedSessions != null && totalSessions != null && totalSessions > 0;
  const studentProgress = currentEnrollment?.progress != null
    ? Math.min(100, Math.max(0, Math.round(currentEnrollment.progress)))
    : completedSessions != null && totalSessions != null && totalSessions > 0
      ? Math.round((completedSessions / totalSessions) * 100)
      : null;
  const todayKey = vnScheduleClock().day;
  const nowMs = Date.now();
  const sessionStartMs = (item: { date?: string; startTime?: string; time: string }) => {
    const start = normalizeTimeHHmm(item.startTime || item.time.match(/\d{1,2}:\d{2}/)?.[0]);
    return start && item.date ? new Date(`${item.date}T${start}:00+07:00`).getTime() : Number.NaN;
  };
  const teacherTodayAll = useMemo(() => {
    void nowTick;
    return selectTeacherTodaySchedules(schedules.data || [], new Date());
  }, [schedules.data, nowTick]);
  const teacherUnmarked = teacherTodayAll.filter((item) => item.status === 'upcoming'
    && !item.attendanceConfirmPending
    && Number.isFinite(sessionStartMs(item))
    && sessionStartMs(item) <= nowMs);
  const teacherSessionState = (item: (typeof teacherTodayAll)[number]) => {
    if (item.status === 'completed') return { label: 'Đã dạy', color: '#0F172A', background: '#F0FDF4', live: false };
    if (item.attendanceConfirmPending) return { label: 'Chờ HV xác nhận', color: '#B45309', background: '#FFFBEB', live: false };
    if (scheduleIsLive(item)) return { label: 'Đang dạy', color: '#FFFFFF', background: 'rgba(255,255,255,0.22)', live: true };
    if (Number.isFinite(sessionStartMs(item)) && sessionStartMs(item) <= nowMs) return { label: 'Chưa điểm danh', color: brandScale[700], background: '#FEF2F2', live: false };
    return { label: 'Sắp tới', color: '#2563EB', background: '#EFF6FF', live: false };
  };
  const taughtThisMonth = useMemo(() => (
    dedupeTeacherSchedules(schedules.data || [])
      .filter((item) => item.status === 'completed' && item.date?.slice(0, 7) === todayKey.slice(0, 7))
      .length
  ), [schedules.data, todayKey]);
  const activeTeacherAssignments = useMemo(
    () => buildTeacherOverviewAssignments(students.data || []),
    [students.data],
  );

  const teacherTasks: OverviewTask[] = [];
  if (teacherUnmarked.length) {
    const first = teacherUnmarked[0];
    teacherTasks.push({
      key: 'attendance',
      icon: ClipboardCheck,
      tone: '#16A34A',
      title: `Ca chưa điểm danh (${teacherUnmarked.length})`,
      sub: `${first.studentName || first.person || 'Học viên'} · ${first.startTime || first.time}`,
      cta: 'Điểm danh',
      onPress: () => navigation?.navigate('Attendance', { scheduleId: first.id }),
    });
  }
  if (assignmentsToGrade.length) {
    teacherTasks.push({
      key: 'grading',
      icon: FileText,
      tone: '#D97706',
      title: `Bài chờ chấm (${assignmentsToGrade.length})`,
      sub: `Mới nhất: ${assignmentsToGrade[0].subject || assignmentsToGrade[0].title}`,
      cta: 'Chấm bài',
      onPress: () => navigation?.navigate('Assignments'),
    });
  }

  const deadlineOf = (value?: string) => {
    const t = value ? Date.parse(value) : Number.NaN;
    return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
  };
  const nextHomework = [...pendingAssignments].sort((a, b) => deadlineOf(a.deadlineDate) - deadlineOf(b.deadlineDate))[0];
  const pendingQuizzes = (quizzes.data || [])
    .filter((quiz) => !quiz.mySubmission && (!quiz.deadline || deadlineOf(quiz.deadline) > nowMs))
    .sort((a, b) => deadlineOf(a.deadline) - deadlineOf(b.deadline));
  const practiceStats = practice?.stats;
  const isTabletHero = windowWidth >= 768;
  useEffect(() => {
    const streak = Number(practiceStats?.streak || 0);
    if (!freeMenu || streak < 7) return;
    DeviceEventEmitter.emit('dew:milestone', { kind: 'streak', streak });
  }, [freeMenu, practiceStats?.streak]);
  const [offlineVideosCount, setOfflineVideosCount] = useState(0);
  useFocusEffect(useCallback(() => {
    let alive = true;
    void listOfflineVideos().then((items) => {
      if (alive) setOfflineVideosCount(items.length);
    }).catch(() => { });
    return () => { alive = false; };
  }, []));
  const studentTasks: OverviewTask[] = [];
  if (nextHomework) {
    studentTasks.push({
      key: 'homework',
      icon: ClipboardList,
      tone: '#EA580C',
      title: `Bài tập cần nộp (${pendingAssignments.length})`,
      sub: `${nextHomework.title}${nextHomework.deadline ? ` · hạn ${nextHomework.deadline}` : ''}`,
      cta: 'Nộp bài',
      onPress: () => navigation?.navigate('Assignments', { assignmentId: nextHomework.id }),
    });
  }
  if (pendingQuizzes.length) {
    studentTasks.push({
      key: 'quiz',
      icon: Trophy,
      tone: '#16A34A',
      title: `Trắc nghiệm chưa làm (${pendingQuizzes.length})`,
      sub: pendingQuizzes[0].title,
      cta: 'Làm bài',
      onPress: () => navigation?.navigate('StudentExam', { quizId: pendingQuizzes[0].id }),
    });
  }
  if (practiceStats && !practiceStats.playedToday && practice?.topics.length) {
    const atRisk = practiceStats.streakState === 'at_risk' && practiceStats.streak > 0;
    const lost = practiceStats.streakState === 'lost';
    studentTasks.push({
      key: 'practice',
      icon: lost ? Gamepad2 : Flame,
      tone: lost ? '#64748B' : (isBrandStudent ? '#16A34A' : '#22C55E'),
      title: isBrandStudent
        ? (atRisk ? t(`Giữ chuỗi ${practiceStats.streak} ngày`, `Maintain your ${practiceStats.streak}-day streak`) : lost ? t('Lấy lại chuỗi luyện tập', 'Restore your practice streak') : t('Luyện tập', 'Practice'))
        : (atRisk ? t(`Duy trì chuỗi ${practiceStats.streak} ngày`, `Maintain your ${practiceStats.streak}-day streak`) : lost ? t('Luyện tập để lấy lại chuỗi', 'Practice to restore your streak') : t('Luyện tập', 'Practice')),
      sub: isBrandStudent
        ? (atRisk ? t('Chuỗi về 0 lúc nửa đêm nếu chưa luyện', 'Your streak resets at midnight if you do not practice') : t('10 câu · khoảng 5 phút', '10 questions · about 5 minutes'))
        : (atRisk ? t('Luyện tập hôm nay để giữ vững chuỗi học', 'Practice today to maintain your learning streak') : t('Khoảng 5 phút mỗi ngày để củng cố kiến thức', 'About 5 minutes each day to reinforce knowledge')),
      cta: isBrandStudent ? t('Làm ngay', 'Start now') : (freeMenu ? t('Luyện ngay', 'Practice now') : t('Làm ngay', 'Start now')),
      onPress: () => navigation?.navigate('DailyPractice'),
    });
  }

  const practiceLocked = isFreePortalLocked(user);
  const pathTopic = useMemo(
    () => pickActivePathTopic(pathData, '', savedPathTopicId),
    [pathData, savedPathTopicId],
  );
  const activePathUnit = useMemo(() => {
    if (!pathTopic?.units?.length) return null;
    const nextId = pathTopic.next?.unitId;
    return pathTopic.units.find((u) => u.id === nextId)
      || pathTopic.units.find((u) => u.state !== 'locked' && u.state !== 'completed')
      || pathTopic.units[0];
  }, [pathTopic]);
  const activeUnitSteps = Array.isArray(activePathUnit?.steps) ? activePathUnit.steps : [];
  const activeUnitDoneSteps = activeUnitSteps.filter((s) => s.state === 'completed').length;
  const activeUnitPct = activeUnitSteps.length
    ? Math.round((activeUnitDoneSteps / activeUnitSteps.length) * 100)
    : 0;
  const topicUnitPct = pathTopic?.totalUnits
    ? Math.round(((pathTopic.completedUnits || 0) / pathTopic.totalUnits) * 100)
    : 0;
  const heroProgress = activeUnitPct > 0
    ? activeUnitPct
    : (pathTopic?.totalUnits ? topicUnitPct : (practiceStats?.playedToday ? 100 : 0));
  const effectiveLastStudy = useMemo<LastStudySession | null>(() => {
    if (lastStudy) return lastStudy;
    if (!practiceLocked && (pathTopic || activePathUnit)) {
      const topicName = pathTopic?.topic?.name || 'Lộ trình GiaSuTinHoc24h';
      const lessonTitle = pathTopic?.next?.unitTitle || activePathUnit?.title || topicName;
      const stepLabel = pathTopic?.next?.stepLabel
        ? `${pathTopicNextLinePrefix(pathTopic)} · ${pathTopic.next.stepLabel}`
        : `Chủ đề ${activePathUnit?.index || 1}`;
      return {
        kind: 'daily_practice',
        studentId: String(user?.id || user?._id || ''),
        topicId: String(pathTopic?.topic?.id || ''),
        nodeKey: String(pathTopic?.next?.nodeKey || activePathUnit?.pathNodes?.[0]?.key || 'study'),
        courseId: '',
        courseTitle: topicName,
        subjectId: '',
        subjectName: '',
        lessonId: '',
        lessonTitle,
        unitId: String(activePathUnit?.id || ''),
        unitTitle: activePathUnit?.title || '',
        sectionId: '',
        sectionLabel: stepLabel,
        atSec: 0,
        durationSec: 0,
        progressPct: heroProgress,
        href: '/student/daily-practice',
        updatedAt: 0,
      };
    }
    return null;
  }, [lastStudy, practiceLocked, pathTopic, activePathUnit, heroProgress, user?._id, user?.id]);
  const handleResumeLastStudy = useCallback(() => {
    if (!effectiveLastStudy) return;
    if (effectiveLastStudy.kind === 'daily_practice') {
      const isVideoResume = !freeMenu && Boolean(
        effectiveLastStudy.atSec > 0
        || effectiveLastStudy.sectionId === 'video'
        || effectiveLastStudy.href?.includes('watch=stage'),
      );
      tabNavigation.navigate('DailyPractice', {
        topicId: effectiveLastStudy.topicId || pathTopic?.topic?.id || undefined,
        resumeKey: Date.now(),
        resumeUnitId: effectiveLastStudy.unitId || pathTopic?.next?.unitId || activePathUnit?.id || undefined,
        resumeNodeKey: effectiveLastStudy.nodeKey || pathTopic?.next?.nodeKey || undefined,
        resumeSectionId: effectiveLastStudy.sectionId || undefined,
        resumeVideoId: isVideoResume ? (effectiveLastStudy.lessonId || undefined) : undefined,
        resumeAtSec: effectiveLastStudy.atSec || 0,
        watch: isVideoResume ? 'stage' : undefined,
      });
      return;
    }
    tabNavigation.navigate('DailyPractice', {
      resumeKey: Date.now(),
      resumeCourseId: effectiveLastStudy.courseId,
      resumeSubjectId: effectiveLastStudy.subjectId,
      resumeUnitId: effectiveLastStudy.unitId,
      resumeSectionId: effectiveLastStudy.sectionId,
      resumeAtSec: effectiveLastStudy.atSec || 0,
    });
  }, [activePathUnit?.id, effectiveLastStudy, freeMenu, pathTopic?.next?.nodeKey, pathTopic?.next?.unitId, pathTopic?.topic?.id, tabNavigation]);
  const resumeKindLabel = effectiveLastStudy?.kind === 'lesson_practice'
    ? 'Bài giảng thực hành'
    : effectiveLastStudy?.kind === 'daily_practice'
      ? 'Lộ trình GiaSuTinHoc24h'
      : 'Video khóa học';
  const scheduleAccent = '#0F172A';
  const portalSub = subscription?.subscription;
  const meetAccess = hasMeetAccessClient(portalSub);
  const needsUnlockMeetCta = freeMenu && !meetAccess && user?.freeUnlocked !== true;
  const nativeCompanion = isNativeCompanionMode();
  const meetEmptyMode: 'default' | 'purchase' | 'renew' = freeMenu
    ? (portalSub?.state === 'expired'
      ? 'renew'
      : !meetAccess
        ? 'purchase'
        : 'default')
    : 'default';

  const widgetPrimaryClass = todayMobileClasses[0];
  const widgetNextTime = widgetPrimaryClass
    ? widgetPrimaryClass.time
    : firstSchedule
      ? (firstSchedule.startTime && firstSchedule.endTime
        ? `${firstSchedule.startTime} - ${firstSchedule.endTime}`
        : firstSchedule.startTime || firstSchedule.time || '')
      : (nextMeetForEmpty?.startTime || '');
  const widgetNextLabel = widgetPrimaryClass
    ? widgetPrimaryClass.title
    : firstSchedule
      ? (firstSchedule.title || firstSchedule.courseName || firstSchedule.subject || 'Buổi học')
      : (nextMeetForEmpty ? meetLessonName(nextMeetForEmpty) : 'Không có lịch học hôm nay');
  const widgetNextLive = Boolean(widgetPrimaryClass?.live || (firstSchedule && scheduleIsLive(firstSchedule)));

  useEffect(() => {
    if (isTeacher || !user) return;
    void saveHomeWidgetSnapshot({
      userId: String(user.id || user._id || ''),
      studentName: user.name || 'Học viên',
      streak: Number(practiceStats?.streak || 0),
      playedToday: Boolean(practiceStats?.playedToday),
      todayXp: Number(practiceStats?.todayXp || 0),
      xp: Number(practiceStats?.studyXpTotal ?? practiceStats?.xpTotal ?? 0),
      todayClassesCount: todayMobileClasses.length,
      nextClassLabel: widgetNextLabel,
      nextClassTime: widgetNextTime,
      nextClassLive: widgetNextLive,
      offlineVideosCount,
    });
  }, [
    isTeacher,
    offlineVideosCount,
    practiceStats?.playedToday,
    practiceStats?.streak,
    practiceStats?.studyXpTotal,
    practiceStats?.todayXp,
    practiceStats?.xpTotal,
    todayMobileClasses.length,
    user,
    widgetNextLabel,
    widgetNextLive,
    widgetNextTime,
  ]);

  const goalObj = goalData?.goal || null;
  const goalProgress = goalData?.progress;
  const todayMinutes = goalProgress?.todayMinutes ?? practiceStats?.todayMinutes ?? 0;
  const dailyTargetMinutes = goalProgress?.dailyTargetMinutes || (goalObj ? goalObj.hoursPerDay * 60 : 60);
  const todayGoalPct = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyTargetMinutes)) * 100));
  const todayGoalDone = Boolean(goalObj) && todayGoalPct >= 100;
  const vnHeroClock = getVnHeroClock();
  const seasonalTheme = useSeasonalBannerTheme({
    isGiaSuTinHoc24h: freeMenu,
    role: isTeacher ? 'teacher' : 'student',
  });
  const primaryTodayClass = todayMobileClasses[0] || null;
  const primaryTask = studentTasks[0] || null;
  const remainingTasks = studentTasks.slice(1);
  const priorityCount = (primaryTodayClass ? 1 : 0) + studentTasks.length;
  const enrolledDewCourses = useMemo(
    () => mergeEnrolledAndTrialCourses(dewVisibleCourses, trialCourseIds),
    [dewVisibleCourses, trialCourseIds],
  );
  const todayQuestAnswers = Math.max(
    Number((practiceStats as { todayQuestions?: number } | null)?.todayQuestions) || 0,
    (Number(practiceStats?.todaySessions) || 0) * 10,
  );
  const todayQuestVideos = Number((practiceStats as { todayVideos?: number } | null)?.todayVideos) || 0;
  const todayQuestXp = practiceStats?.todayXp ?? (user as typeof user & { lms?: { dailyXpToday?: number } })?.lms?.dailyXpToday ?? 0;
  const dewStudyXp = Number(practiceStats?.studyXpTotal ?? practiceStats?.xpTotal ?? 0);

  return (
    <AppScreen
      contentStyle={isTeacher ? styles.screen : styles.dewStudentScreen}
      safeAreaStyle={{ backgroundColor: '#F8FAFC' }}
    >
      <DewScreenBackdrop />
      {isTeacher ? (
        <View style={{ gap: 12 }}>
          <WelcomeHero
            role="teacher"
            name={user?.name || ''}
            chips={firstScheduleIsLive && firstSchedule
              ? [{ live: true, label: `Đang dạy: ${[firstSchedule.studentName || firstSchedule.person, firstSchedule.courseName || firstSchedule.title].filter(Boolean).join(' · ')}` }]
              : firstSchedule
                ? [{ icon: Calendar, label: `Ca tới: ${firstSchedule.startTime || firstSchedule.time} · ${firstSchedule.dateLabel} · ${firstSchedule.studentName || firstSchedule.person || 'Học viên'}` }]
                : [{ icon: Calendar, label: 'Chưa có ca dạy sắp tới' }]}
            showJoin={false}
            accent="emerald"
          />
          <DashboardAdBannerCarousel role="teacher" />
        </View>
      ) : (() => {
        const studentSeasonalHeroCard = (
          <View
            style={[
              styles.bHeroCard,
              {
                overflow: 'visible',
                zIndex: 20,
                backgroundColor: '#FFFFFF',
                borderColor: seasonalTheme.isHoliday ? seasonalTheme.borderColor : '#E2E8F0',
              },
            ]}
          >
            <DewGradientFill
              colors={seasonalTheme.isHoliday ? seasonalTheme.pastelGradientColors : ['#FFFFFF', '#F8FAFC']}
              direction="diagonal"
              borderRadius={24}
            />
            <SeasonalBannerDecor
              patternType={seasonalTheme.patternType}
              ringColor={seasonalTheme.ringColor}
              ringFill={seasonalTheme.ringFill}
              isLight
            />

            {seasonalTheme.isHoliday ? (
              <View style={{ zIndex: 25, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <View
                  style={{
                    flexShrink: 1,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: seasonalTheme.id === 'noel' ? '#C62828' : seasonalTheme.badgeBorder,
                    backgroundColor: seasonalTheme.id === 'noel' ? '#C62828' : seasonalTheme.badgeBg,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 10.5,
                      fontWeight: '800',
                      color: seasonalTheme.id === 'noel' ? '#FFFFFF' : seasonalTheme.badgeTextColor,
                    }}
                  >
                    {seasonalTheme.holidayPillEmoji ? `${seasonalTheme.holidayPillEmoji} ` : ''}
                    {seasonalTheme.holidayPillText || seasonalTheme.badgeText}
                  </Text>
                </View>
                <View style={styles.bHeroChipsRow}>
                  <View style={styles.bStreakBadge}>
                    <Flame size={12} color="#D97706" fill="#F59E0B" />
                    <Text style={styles.bStreakBadgeText}>{`${practiceStats?.streak ?? 0} ngày`}</Text>
                  </View>
                  <Pressable
                    onPress={() => setXpShopOpen(true)}
                    accessibilityRole="button"
                    hitSlop={8}
                    accessibilityLabel={t('Mở Cửa hàng Đổi XP', 'Open XP Store')}
                    style={({ pressed }) => [styles.bXpBadge, pressed && styles.pressed]}
                  >
                    <Zap size={12} color="#F59E0B" fill="#FBBF24" />
                    <Text style={styles.bXpBadgeText}>{`${dewStudyXp.toLocaleString('vi-VN')} XP`}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={[styles.dewHeroTopRow, { zIndex: 30, alignItems: 'center' }]}>
              <View style={styles.bHeroIdentityCol}>
                <Text style={[styles.bHeroGreeting, { color: '#475569' }]} numberOfLines={1}>
                  {`${vnHeroClock.greeting} · ${vnHeroClock.dateText}`}
                </Text>
                <Text style={[styles.bHeroName, { color: '#0F172A', fontSize: 18, fontWeight: '800', lineHeight: 23 }]} numberOfLines={1}>
                  {user?.name || 'Học viên'}
                </Text>
                {!seasonalTheme.isHoliday ? (
                  <View style={[styles.bHeroChipsRow, { flexWrap: 'wrap', marginTop: 4 }]}>
                    <View style={styles.bBrandChip}>
                      <Text style={styles.bBrandChipText}>GiaSuTinHoc24h</Text>
                    </View>
                    <View style={styles.bStreakBadge}>
                      <Flame size={12} color="#D97706" fill="#F59E0B" />
                      <Text style={styles.bStreakBadgeText}>{`${practiceStats?.streak ?? 0} ngày`}</Text>
                    </View>
                    <Pressable
                      onPress={() => setXpShopOpen(true)}
                      accessibilityRole="button"
                      hitSlop={8}
                      accessibilityLabel={t('Mở Cửa hàng Đổi XP', 'Open XP Store')}
                      style={({ pressed }) => [styles.bXpBadge, pressed && styles.pressed]}
                    >
                      <Zap size={12} color="#F59E0B" fill="#FBBF24" />
                      <Text style={styles.bXpBadgeText}>{`${dewStudyXp.toLocaleString('vi-VN')} XP`}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <HomeOverviewMascotCoach
                holidayMascotSource={seasonalTheme.mascotSource}
                userId={user?.id}
              />
            </View>

            <View style={[styles.bGoalPanel, { zIndex: 10 }]}>
              <View style={styles.bGoalHeaderRow}>
                <View style={styles.bGoalLabelGroup}>
                  <Target size={14} color="#D97706" />
                  <Text style={styles.bGoalLabelText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {goalObj
                      ? t(`Mục tiêu: ${formatStudyMinutes(todayMinutes)} / ${goalObj.hoursPerDay} giờ`, `Goal: ${tr(formatStudyMinutes(todayMinutes))} / ${goalObj.hoursPerDay} hr`)
                      : t(`Mục tiêu ngày · ${formatStudyMinutes(todayMinutes)}`, `Daily goal · ${tr(formatStudyMinutes(todayMinutes))}`)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => DeviceEventEmitter.emit(OPEN_LEARNING_GOAL_EVENT)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.bGoalEditBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={goalObj && !goalObj.expired ? t('Đổi mục tiêu học', 'Edit study goal') : t('Đặt mục tiêu học', 'Set study goal')}
                >
                  <Text style={styles.bGoalEditText}>{goalObj && !goalObj.expired ? t('Đổi mục tiêu', 'Edit Goal') : t('Đặt mục tiêu', 'Set Goal')}</Text>
                </Pressable>
              </View>

              <View style={styles.bGoalTrack}>
                <View
                  style={[
                    styles.bGoalFill,
                    {
                      width: `${Math.max(todayGoalPct, todayMinutes > 0 ? 6 : 0)}%`,
                      backgroundColor: todayGoalDone ? '#16A34A' : brandScale[600],
                    },
                  ]}
                />
              </View>

              <View style={styles.bGoalFootRow}>
                <Text style={styles.bGoalFootText} numberOfLines={1}>
                  {goalObj
                    ? (goalObj.expired
                      ? t(`Đạt ${todayGoalPct}% · Chu kỳ đã kết thúc`, `${todayGoalPct}% · Cycle ended`)
                      : t(`${todayGoalPct}% · ${periodLabel(goalObj.period)} · Còn ${goalProgress?.daysLeft ?? 0} ngày`, `${todayGoalPct}% · ${tr(periodLabel(goalObj.period))} · ${goalProgress?.daysLeft ?? 0} days left`))
                    : t('Đặt mục tiêu giờ học để duy trì tiến độ', 'Set a study goal to maintain progress')}
                </Text>
                {studentHeroChips[0]?.label ? (
                  <View style={[styles.bNextSessionPill, studentHeroChips[0].live && styles.bNextSessionPillLive]}>
                    {studentHeroChips[0].live ? <View style={styles.bLiveDot} /> : null}
                    <Text
                      style={[styles.bNextSessionText, studentHeroChips[0].live && styles.bNextSessionTextLive]}
                      numberOfLines={1}
                    >
                      {studentHeroChips[0].label}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        );

        if (!freeMenu) {
          return (
            <View style={styles.dewTopStack}>
              {studentSeasonalHeroCard}
              <DashboardAdBannerCarousel role="student" isGiaSuTinHoc24h={false} />
            </View>
          );
        }

        return (
          <View style={styles.dewTopStack}>
            {studentSeasonalHeroCard}
            <DashboardAdBannerCarousel role="student" isGiaSuTinHoc24h />
            {effectiveLastStudy ? (
              <View style={styles.resumeCard}>
                <View style={styles.resumeHeaderRow}>
                  <View style={styles.resumeBadgeGroup}>
                    <View style={styles.resumeBadge}>
                      <Zap size={12} color="#FFFFFF" />
                      <Text style={styles.resumeBadgeText}>HỌC TIẾP 1 CHẠM</Text>
                    </View>
                    <Text style={styles.resumeKindText}>{resumeKindLabel}</Text>
                  </View>
                  <Text style={styles.resumeAgoText}>
                    {effectiveLastStudy.updatedAt > 0
                      ? formatResumeTimeAgo(effectiveLastStudy.updatedAt)
                      : 'Đang mở'}
                  </Text>
                </View>

                <Text style={styles.resumeTitle} numberOfLines={2}>
                  {effectiveLastStudy.lessonTitle || effectiveLastStudy.unitTitle || effectiveLastStudy.courseTitle || 'Tiếp tục bài học'}
                </Text>
                <Text style={styles.resumeMeta} numberOfLines={1}>
                  {[formatFriendlySubjectName(effectiveLastStudy.courseTitle || effectiveLastStudy.subjectName), effectiveLastStudy.sectionLabel]
                    .filter((part) => Boolean(part) && part !== (effectiveLastStudy.lessonTitle || effectiveLastStudy.unitTitle))
                    .join(' · ') || 'Quay lại đúng vị trí bạn đang học dở'}
                </Text>

                {(effectiveLastStudy.atSec > 0 || effectiveLastStudy.progressPct != null) ? (
                  <View style={styles.resumeTimeRow}>
                    {effectiveLastStudy.atSec > 0 ? (
                      <View style={styles.resumeTimePill}>
                        <Clock size={12} color="#475569" />
                        <Text style={styles.resumeTimeText}>{`Đang xem tại ${formatLmsTimestamp(effectiveLastStudy.atSec)}`}</Text>
                      </View>
                    ) : null}
                    {effectiveLastStudy.progressPct != null ? (
                      <Text style={styles.resumePercentText}>{`${effectiveLastStudy.progressPct}% hoàn thành`}</Text>
                    ) : null}
                  </View>
                ) : null}

                <DuoButton
                  variant="primary"
                  size="md"
                  fullWidth
                  icon={<PlayCircle size={16} color="#FFFFFF" />}
                  rightIcon={<ChevronRight size={14} color="#FFFFFF" />}
                  label={t('Học tiếp ngay', 'Resume Now')}
                  onPress={handleResumeLastStudy}
                />
              </View>
            ) : null}
          </View>
        );
      })()}

      {schedules.loading || assignments.loading || students.loading || (isTeacher && teacherMetrics.loading) || (!isTeacher && (profile.loading || quizzes.loading || evaluationActivity.loading))
        ? <LoadingSkeleton rows={1} />
        : null}
      {schedules.error || assignments.error || students.error || (isTeacher && teacherMetrics.error) || (!isTeacher && (profile.error || quizzes.error || evaluationActivity.error)) ? (
        <ErrorState onRetry={() => {
          schedules.reload();
          assignments.reload();
          students.reload();
          teacherMetrics.reload();
          profile.reload();
          quizzes.reload();
          evaluationActivity.reload();
        }} />
      ) : null}
      {isTeacher ? (
        <>
          <Card style={styles.ovCard}>
            <View style={styles.ovHeadRow}>
              <Zap size={18} color="#F59E0B" fill="#FCD34D" />
              <Text style={styles.ovTitle}>Cần xử lý</Text>
            </View>
            {teacherTasks.length
              ? teacherTasks.map(({ key, ...task }) => <OverviewTaskRow key={key} {...task} freeMenu={false} />)
              : <OverviewDoneBox title="Không còn việc tồn đọng" text="Các ca đã điểm danh và không có bài chờ chấm." />}
          </Card>

          <Card style={styles.ovCard}>
            <View style={styles.ovHeadRow}>
              <Clock size={18} color={colors.brand} />
              <Text style={[styles.ovTitle, styles.flex]}>Lịch dạy hôm nay</Text>
              <Pressable onPress={() => tabNavigation.navigate('Schedule')} accessibilityRole="button">
                <Text style={styles.ovLink}>Cả tháng</Text>
              </Pressable>
            </View>
            {teacherTodayAll.length ? teacherTodayAll.map((item) => {
              const state = teacherSessionState(item);
              return (
                <Pressable
                  key={item.id}
                  onPress={() => navigation?.navigate('Attendance', { scheduleId: item.id })}
                  style={[styles.ovSessionRow, state.live && styles.ovSessionLive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.ovSessionTime, state.live && styles.ovSessionLiveText]}>{item.startTime || item.time}</Text>
                  <View style={styles.flex}>
                    <Text numberOfLines={1} style={[styles.cardTitle, state.live && styles.ovSessionLiveText]}>{item.studentName || item.person || 'Học viên'}</Text>
                    <Text numberOfLines={1} style={[styles.muted, state.live && styles.ovSessionLiveText]}>{item.courseName || item.subject}</Text>
                  </View>
                  <Text style={[styles.ovSessionBadge, { color: state.color, backgroundColor: state.background }]}>{state.label}</Text>
                </Pressable>
              );
            }) : <Text style={styles.muted}>Hôm nay không có ca dạy.</Text>}
          </Card>

          <View style={styles.sectionWrap}>
            <SectionHeading title="Tháng này" />
            <View style={styles.ovStatRow}>
              {[
                { label: `Thu nhập T${Number(todayKey.slice(5, 7))}`, value: teacherMetrics.data ? formatCurrency(teacherMetrics.data.monthlyIncome) : '-', icon: WalletCards, tint: colors.blue, soft: '#EFF6FF', onPress: () => navigation?.navigate('TeacherFinance') },
                { label: 'Buổi đã dạy', value: schedules.data ? String(taughtThisMonth) : '-', icon: CalendarDays, tint: '#4F46E5', soft: '#EEF2FF', onPress: () => tabNavigation.navigate('Schedule') },
                { label: 'Thưởng sao', value: teacherMetrics.data ? `${teacherMetrics.data.fiveStarStudentCount}/5 HV` : '-', icon: Award, tint: '#D97706', soft: '#FFFBEB', onPress: undefined },
              ].map(({ label, value, icon: Icon, tint, soft, onPress }) => (
                <Pressable key={label} onPress={onPress} disabled={!onPress} style={styles.ovStat} accessibilityRole={onPress ? 'button' : undefined}>
                  <View style={[styles.ovStatIcon, { backgroundColor: soft }]}><Icon size={22} color={tint} /></View>
                  <View style={styles.flex}>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ovStatValue}>{value}</Text>
                    <Text numberOfLines={1} style={styles.ovStatLabel}>{label}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.sectionWrap}>
            <SectionHeading
              title={students.data ? `Học viên được phân công (${activeTeacherAssignments.length})` : 'Học viên được phân công'}
              action="Xem tất cả"
              onPress={() => navigation?.navigate('Students')}
            />
            {activeTeacherAssignments.slice(0, 3).map((item) => (
              <Pressable
                key={item.key}
                onPress={() => navigation?.navigate('Students', {
                  studentId: item.studentId,
                  course: item.course,
                  enrollmentId: item.enrollmentId,
                })}
                accessibilityRole="button"
              >
                <Card style={styles.teacherStudentCard}>
                  <Avatar name={item.name} color={item.color} avatar={item.avatar} size={42} />
                  <View style={styles.flex}>
                    <View style={styles.taskTop}>
                      <Text numberOfLines={1} style={styles.cardTitle}>{item.name}</Text>
                      <StatusBadge label={item.status} />
                    </View>
                    <Text numberOfLines={1} style={styles.muted}>
                      {item.course} · {`${item.completedSessions}/${item.totalSessions} buổi`}
                    </Text>
                    <ProgressBar value={item.progress} />
                  </View>
                </Card>
              </Pressable>
            ))}
            {!students.loading && !students.error && activeTeacherAssignments.length === 0 ? (
              <Card><Text style={styles.muted}>Chưa được phân công học viên nào.</Text></Card>
            ) : null}
          </View>

          <View style={styles.sectionWrap}>
            <SectionHeading title="Đánh giá mới" />
            {teacherMetrics.data?.recentRatings.length ? teacherMetrics.data.recentRatings.slice(0, 2).map((rating) => (
              <Card key={rating.id || `${rating.studentName}-${rating.createdAt}`} style={styles.ratingCard}>
                <View style={styles.ratingTop}>
                  <Text style={styles.cardTitle}>{rating.studentName}</Text>
                  <Text style={styles.ratingStars}>{'★'.repeat(Math.max(0, Math.min(5, rating.stars)))}</Text>
                </View>
                <Text style={styles.muted}>{rating.comment || 'Chưa có nhận xét.'}</Text>
              </Card>
            )) : (
              <Card><Text style={styles.muted}>Chưa có đánh giá từ học viên.</Text></Card>
            )}
          </View>
        </>
      ) : (
        <View style={styles.duoStudentContainer}>
          {freeMenu ? (
            <View style={isWide ? styles.duoGridWide : styles.studentGridStack}>
              <View style={isWide ? styles.duoColLeft : styles.studentColStack}>
                {/* 1. Khóa học của tôi (khớp web StudentOverviewTab) */}
                <DewCard accent="emerald">
                  <View style={styles.dewCourseHeaderRow}>
                    <View style={styles.dewCourseHeaderLeft}>
                      <BookOpen size={18} color="#334155" />
                      <Text numberOfLines={1} style={styles.dewSectionTitleUpper}>
                        {`Khóa học của tôi (${enrolledDewCourses.length})`}
                      </Text>
                    </View>
                    <DewButton
                      variant="primary"
                      size="xs"
                      icon={<Plus size={14} color="#FFFFFF" />}
                      label={isNativeCompanionMode() ? 'Khám phá khóa học' : 'Đăng ký thêm khóa'}
                      onPress={() => navigation?.navigate('StudentCourses')}
                    />
                  </View>

                  {enrolledDewCourses.length > 0 ? (
                    (() => {
                      const renderCourseCard = (course: DewEnrolledCourse, cardStyle?: object) => {
                        const courseId = String(course._id || course.id || '').trim();
                        const progressMeta = computeCourseProgress(course, pathData?.topics || []);
                        const topicId = progressMeta.topicIds[0] || '';
                        const isTrial = course.courseStatus === 'trial';
                        const pct = progressMeta.progress;
                        const hasProgress = pct > 0;
                        const visual = getMobileCourseSubjectVisual(course.name);
                        const SubjectIcon = visual.Icon;
                        return (
                          <View
                            key={courseId || course.name}
                            style={[
                              styles.dewCourseItem,
                              hasProgress ? styles.dewCourseItemProgress : styles.dewCourseItemFresh,
                              cardStyle,
                            ]}
                          >
                            <View style={{ gap: 8 }}>
                              <View style={styles.dewCourseHeadRow}>
                                <View style={styles.dewCourseIconBox}>
                                  <DewGradientFill colors={visual.gradient} direction="diagonal" borderRadius={13} />
                                  <View pointerEvents="none" style={styles.dewCourseIconGloss} />
                                  <View style={styles.dewCourseIconFg}>
                                    <SubjectIcon size={19} color="#FFFFFF" strokeWidth={2.2} />
                                  </View>
                                </View>
                                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                                  <Text numberOfLines={2} style={styles.dewCourseTitle}>
                                    {cleanCourseShortTitle(course.name)}
                                  </Text>
                                  {isTrial ? (
                                    <View style={styles.dewTrialPill}>
                                      <Text style={styles.dewTrialPillText}>Học thử</Text>
                                    </View>
                                  ) : (
                                    <View style={styles.dewOwnedPill}>
                                      <Text style={styles.dewOwnedPillText}>Đã sở hữu</Text>
                                    </View>
                                  )}
                                </View>
                              </View>
                              <Text style={styles.dewCourseStage} numberOfLines={1}>
                                {progressMeta.totalUnits > 0
                                  ? progressMeta.currentStage
                                  : (isTrial ? 'Chủ đề khởi động · Học thử' : (course.shortDescription || 'Lộ trình GiaSuTinHoc24h'))}
                              </Text>
                              <View style={styles.dewProgressTrack}>
                                <View style={[styles.dewProgressFill, { width: `${pct}%` }]}>
                                  <DewGradientFill colors={dewGradients.primary} direction="horizontal" borderRadius={999} />
                                </View>
                              </View>
                            </View>
                            <View style={{ marginTop: 'auto', alignItems: 'flex-end' }}>
                              <DewButton
                                variant="primary"
                                size="xs"
                                label={hasProgress ? 'Tiếp tục' : (isTrial ? 'Học thử' : 'Bắt đầu')}
                                rightIcon={<ArrowRight size={14} color="#FFFFFF" />}
                                onPress={() => {
                                  if (courseId) void writeActiveCourseId(dewStudentId, courseId);
                                  tabNavigation.navigate('DailyPractice', {
                                    ...(topicId ? { topicId } : {}),
                                    ...(courseId ? { courseId } : {}),
                                  });
                                }}
                              />
                            </View>
                          </View>
                        );
                      };

                      if (isWide) {
                        return (
                          <View style={styles.dewCourseGridWide}>
                            {enrolledDewCourses.map((course) => renderCourseCard(course, styles.dewCourseGridItem))}
                          </View>
                        );
                      }
                      if (enrolledDewCourses.length === 1) {
                        return renderCourseCard(enrolledDewCourses[0]);
                      }
                      return (
                        <DewCoursesCarousel>
                          {enrolledDewCourses.map((course) => renderCourseCard(course, styles.dewScrollCourseCard))}
                        </DewCoursesCarousel>
                      );
                    })()
                  ) : (
                    <View style={styles.dewEmptyCoursesBox}>
                      <Text style={styles.dewEmptyCoursesTitle}>Hôm nay chỉ cần 5 phút</Text>
                      <Text style={styles.dewEmptyCoursesSub}>
                        Một bài đang mở. Khóa tiếp theo vẫn khóa cho đến khi bạn chọn lộ trình.
                      </Text>
                      <View style={styles.dewStarterRow}>
                        <View style={styles.dewStarterDot} />
                        <View style={styles.flex}>
                          <Text style={styles.dewStarterTitle}>Hôm nay · 5 phút</Text>
                          <Text style={styles.dewStarterSub}>Luyện một câu, nhận XP</Text>
                        </View>
                      </View>
                      <View style={styles.dewStarterRow}>
                        <Play size={14} color="#0F172A" fill="#0F172A" />
                        <View style={styles.flex}>
                          <Text style={styles.dewStarterTitle}>Bài đang mở · Chủ đề 1</Text>
                          <Text style={styles.dewStarterSub}>Bắt đầu miễn phí</Text>
                        </View>
                      </View>
                      <View style={styles.dewStarterRow}>
                        <Lock size={14} color="#94A3B8" />
                        <View style={styles.flex}>
                          <Text style={styles.dewStarterTitle}>Khóa tiếp theo</Text>
                          <Text style={styles.dewStarterSub}>Mở khi bạn chọn lộ trình</Text>
                        </View>
                      </View>
                      <View style={styles.dewEmptyCoursesBtns}>
                        <DewButton
                          variant="white"
                          size="xs"
                          label="Chọn lộ trình"
                          onPress={() => navigation?.navigate('StudentCourses')}
                        />
                        <DewButton
                          variant="primary"
                          size="xs"
                          label="Học thử Chủ đề 1"
                          icon={<Play size={12} color="#FFFFFF" fill="#FFFFFF" />}
                          onPress={() => tabNavigation.navigate('DailyPractice')}
                        />
                      </View>
                    </View>
                  )}
                </DewCard>

                {/* 2. Lịch học hôm nay (luôn hiển thị giống web StudentOverviewTab) */}
                <DewCard>
                  <View style={styles.ovHeadRow}>
                    <Calendar size={18} color="#334155" />
                    <Text style={[styles.ovTitle, styles.flex]}>Lịch học hôm nay</Text>
                    {todayMobileClasses.some((c) => c.live) ? (
                      <View style={styles.dewMeetLivePill}>
                        <View style={styles.dewLivePulseDot} />
                        <Text style={styles.dewMeetLivePillText}>Đang diễn ra</Text>
                      </View>
                    ) : null}
                  </View>

                  {todayMobileClasses.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      {todayMobileClasses.map((item) => (
                        <View key={item.id} style={[styles.dewMeetRow, item.live && styles.dewMeetRowLive]}>
                          <View style={styles.flex}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {item.live ? (
                                <View style={styles.dewMeetLiveTag}>
                                  <Text style={styles.dewMeetLiveTagText}>ĐANG DIỄN RA</Text>
                                </View>
                              ) : null}
                              <Text numberOfLines={1} style={[styles.todayClassTitle, styles.flex]}>{item.title}</Text>
                            </View>
                            <View style={styles.todayClassMetaRow}>
                              <Clock size={12} color="#64748B" />
                              <Text numberOfLines={1} style={styles.todayClassMetaText}>
                                {`${item.time} · ${item.dateLabel}`}
                              </Text>
                              {item.teacher ? (
                                <Text numberOfLines={1} style={[styles.todayClassMetaText, { color: '#334155', fontWeight: '700' }]}>
                                  {`· GV: ${item.teacher}`}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          {item.ended ? (
                            <DewButton variant="white" size="xs" disabled label="Đã kết thúc" />
                          ) : item.meetLink && item.joinable ? (
                            <DewButton
                              variant="red"
                              size="xs"
                              glossyHighlight={false}
                              icon={<Video size={14} color="#FFFFFF" />}
                              rightIcon={<ExternalLink size={12} color="#FFFFFF" />}
                              label="Vào học"
                              onPress={() => { void openDashboardLink(item.meetLink); }}
                            />
                          ) : item.meetLink ? (
                            <DewButton
                              variant="primary"
                              size="xs"
                              glossyHighlight={false}
                              icon={<Video size={14} color="#FFFFFF" />}
                              rightIcon={<ExternalLink size={12} color="#FFFFFF" />}
                              label="Vào học"
                              accessibilityLabel={item.waitLabel ? `Vào học sớm (${item.waitLabel})` : 'Vào học sớm'}
                              onPress={() => { void openDashboardLink(item.meetLink); }}
                            />
                          ) : (
                            <View style={styles.dewNoLinkPill}>
                              <Text style={styles.dewNoLinkText}>{t('Chưa có link', 'No link')}</Text>
                            </View>
                          )}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.dewMeetEmptyBox}>
                      {meetEmptyMode === 'purchase' ? (
                        <>
                          <View style={[styles.dewMeetEmptyIcon, { backgroundColor: '#F1F5F9' }]}>
                            <BookOpen size={22} color="#334155" />
                          </View>
                          <Text style={styles.dewMeetEmptyTitle}>
                            {nativeCompanion ? t('Khám phá khóa học', 'Explore courses') : t('Đăng ký khóa học', 'Enroll in course')}
                          </Text>
                          <Text style={styles.dewMeetEmptySub}>
                            {nativeCompanion
                              ? 'Xem lộ trình học thử và các khóa học đã kích hoạt trên tài khoản GiaSuTinHoc24h của bạn.'
                              : 'Khám phá danh mục khóa học GiaSuTinHoc24h để chọn lộ trình phù hợp, học thực hành và chấm điểm trực tiếp.'}
                          </Text>
                          <DewButton
                            variant="primary"
                            size="xs"
                            icon={<BookOpen size={14} color="#FFFFFF" />}
                            label={nativeCompanion ? t('Xem khóa học', 'View courses') : t('Đăng ký khóa học', 'Enroll in course')}
                            onPress={() => navigation?.navigate('StudentCourses')}
                          />
                        </>
                      ) : meetEmptyMode === 'renew' ? (
                        <>
                          <View style={[styles.dewMeetEmptyIcon, { backgroundColor: '#FEF3C7' }]}>
                            <Calendar size={22} color="#B45309" />
                          </View>
                          <Text style={styles.dewMeetEmptyTitle}>
                            {nativeCompanion ? 'Chưa có lịch Meet đang hoạt động' : 'Gói Meet đã hết hạn'}
                          </Text>
                          <Text style={styles.dewMeetEmptySub}>
                            {nativeCompanion
                              ? 'Các khóa học đang hiệu lực trên tài khoản của bạn sẽ tự động đồng bộ lịch học tại đây.'
                              : 'Gia hạn để tiếp tục nhận lịch học Meet và vào lớp cùng giảng viên.'}
                          </Text>
                          <DewButton
                            variant="primary"
                            size="xs"
                            icon={<Calendar size={14} color="#FFFFFF" />}
                            label={t('Xem khóa học', 'View courses')}
                            onPress={() => navigation?.navigate('StudentCourses')}
                          />
                        </>
                      ) : (
                        <>
                          <View style={[styles.dewMeetEmptyIcon, { backgroundColor: '#E2E8F0' }]}>
                            <Calendar size={20} color="#64748B" />
                          </View>
                          <Text style={styles.dewMeetEmptyTitle}>Hôm nay chưa có lịch Meet</Text>
                          {nextLesson.length === 0 && nextMeetForEmpty ? (
                            <Text style={styles.dewMeetEmptySub}>
                              {`Lịch Meet tới: ${meetLessonName(nextMeetForEmpty)} · ${nextMeetForEmpty.startTime || ''}–${nextMeetForEmpty.endTime || ''} (${upcomingDayLabel(nextMeetForEmpty.day)})`}
                            </Text>
                          ) : null}
                        </>
                      )}
                    </View>
                  )}

                  {nextLesson.length > 0 ? (
                    <View style={styles.dewNextLessonsWrap}>
                      <Text style={styles.dewNextLessonsHeading}>Lịch học tiếp theo</Text>
                      <View style={{ gap: 6 }}>
                        {nextLesson.map((item) => (
                          <View key={`${item.sort}-${item.name}`} style={styles.dewNextLessonRow}>
                            <View style={styles.dewNextLessonPlus}>
                              <Plus size={10} color="#334155" strokeWidth={3} />
                            </View>
                            <Text style={styles.dewNextLessonText} numberOfLines={2}>
                              <Text style={styles.dewNextLessonName}>{item.name}</Text>
                              {` · ${item.meta}`}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}
                </DewCard>
              </View>

              {!user?.previewMode ? (
                <View style={isWide ? styles.duoColRight : styles.studentColStack}>
                  <LearningLeaderboardCard isBrandStudent={false} dewdropStyle />

                  {!nativeCompanion && (practice?.referral || practiceStats?.referral) ? (
                    <ReferralRewardCard
                      referral={(practice?.referral || practiceStats?.referral)!}
                      dewdropStyle
                      onRedeemed={() => {
                        dailyPracticeApi.overview().then(setPractice).catch(() => { });
                      }}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={isWide ? styles.duoGridWide : styles.studentGridStack}>
              <View style={isWide ? styles.duoColLeft : styles.studentColStack}>
                {!isTeacher && effectiveLastStudy ? (
                  <View style={styles.resumeCard}>
                    <View style={styles.resumeHeaderRow}>
                      <View style={styles.resumeBadgeGroup}>
                        <View style={styles.resumeBadge}>
                          <Zap size={12} color="#FFFFFF" />
                          <Text style={styles.resumeBadgeText}>HỌC TIẾP 1 CHẠM</Text>
                        </View>
                        <Text style={styles.resumeKindText}>{resumeKindLabel}</Text>
                      </View>
                      <Text style={styles.resumeAgoText}>
                        {effectiveLastStudy.updatedAt > 0
                          ? formatResumeTimeAgo(effectiveLastStudy.updatedAt)
                          : 'Lộ trình hiện tại'}
                      </Text>
                    </View>
                    <Text style={styles.resumeTitle} numberOfLines={2}>
                      {effectiveLastStudy.lessonTitle || effectiveLastStudy.unitTitle || effectiveLastStudy.courseTitle || 'Tiếp tục bài học'}
                    </Text>
                    <Text style={styles.resumeMeta} numberOfLines={1}>
                      {[formatFriendlySubjectName(effectiveLastStudy.courseTitle || effectiveLastStudy.subjectName), effectiveLastStudy.sectionLabel]
                        .filter((part) => Boolean(part) && part !== (effectiveLastStudy.lessonTitle || effectiveLastStudy.unitTitle))
                        .join(' · ') || 'Quay lại đúng vị trí bạn đang học dở'}
                    </Text>
                    {(effectiveLastStudy.atSec > 0 || effectiveLastStudy.progressPct != null) ? (
                      <View style={styles.resumeTimeRow}>
                        {effectiveLastStudy.atSec > 0 ? (
                          <View style={styles.resumeTimePill}>
                            <Clock size={12} color="#475569" />
                            <Text style={styles.resumeTimeText}>
                              {`Đang xem tại ${formatLmsTimestamp(effectiveLastStudy.atSec)}`}
                            </Text>
                          </View>
                        ) : null}
                        {effectiveLastStudy.progressPct != null ? (
                          <Text style={styles.resumePercentText}>
                            {`${effectiveLastStudy.progressPct}% hoàn thành`}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                    <DuoButton
                      variant="primary"
                      size="md"
                      fullWidth
                      icon={<PlayCircle size={16} color="#FFFFFF" />}
                      rightIcon={<ChevronRight size={14} color="#FFFFFF" />}
                      label={t('Học tiếp ngay', 'Resume Now')}
                      onPress={handleResumeLastStudy}
                    />
                  </View>
                ) : null}
                <View style={styles.bSectionHeader}>
                  <Text style={styles.bSectionTitle}>{t('Việc cần làm hôm nay', 'To-Do Today')}</Text>
                  <View style={styles.bSectionPill}>
                    <Text style={styles.bSectionPillText}>
                      {priorityCount > 0 ? t(`${priorityCount} mục ưu tiên`, `${priorityCount} priority items`) : t('Đã sẵn sàng', 'Ready')}
                    </Text>
                  </View>
                </View>

                <View style={styles.bTwoColRow}>
                  {/* Thẻ trái: Lịch học / Google Meet hôm nay */}
                  <View style={[styles.bMiniCard, primaryTodayClass?.live && styles.bMiniCardLive]}>
                    <View style={[styles.bMiniTag, primaryTodayClass?.live ? styles.bMiniTagLive : styles.bMiniTagAmber]}>
                      <Clock size={12} color={primaryTodayClass?.live ? '#15803D' : '#B45309'} />
                      <Text style={[styles.bMiniTagText, primaryTodayClass?.live ? styles.bMiniTagLiveText : styles.bMiniTagAmberText]} numberOfLines={1}>
                        {primaryTodayClass
                          ? (primaryTodayClass.live ? t('Đang diễn ra', 'Live now') : t(`Hôm nay ${primaryTodayClass.time}`, `Today ${primaryTodayClass.time}`))
                          : nextMeetForEmpty
                            ? `Sắp tới ${formatMeetDayLabel(nextMeetForEmpty.day)}`
                            : nextLesson[0]
                              ? 'Lịch sắp tới'
                              : t('Lịch học hôm nay', 'Today’s Schedule')}
                      </Text>
                    </View>
                    <Text style={styles.bMiniTitle} numberOfLines={2}>
                      {primaryTodayClass?.title
                        || (nextMeetForEmpty ? meetLessonName(nextMeetForEmpty) : null)
                        || nextLesson[0]?.name
                        || t('Hôm nay chưa có lịch Meet', 'No Meet class today')}
                    </Text>
                    <Text style={styles.bMiniMeta} numberOfLines={2}>
                      {primaryTodayClass
                        ? (primaryTodayClass.teacher ? `GV: ${primaryTodayClass.teacher}` : primaryTodayClass.waitLabel)
                        : nextMeetForEmpty
                          ? `${nextMeetForEmpty.startTime || ''}–${nextMeetForEmpty.endTime || ''}`
                          : nextLesson[0]
                            ? nextLesson[0].meta
                            : meetAccess
                              ? t('Chưa có lịch Meet · Giữ chuỗi XP', 'No Meet schedule · Keep your XP streak')
                              : t('Luyện tập & giữ chuỗi XP', 'Practice & keep your XP streak')}
                    </Text>
                    <View style={styles.bMiniActionWrap}>
                      {primaryTodayClass ? (
                        primaryTodayClass.ended ? (
                          <DuoButton
                            variant="secondary"
                            size="sm"
                            fullWidth
                            disabled
                            label="Đã kết thúc"
                          />
                        ) : primaryTodayClass.meetLink && primaryTodayClass.joinable ? (
                          <DuoButton
                            variant="danger"
                            size="sm"
                            fullWidth
                            icon={<Video size={14} color="#FFFFFF" />}
                            label={t('Vào học', 'Join class')}
                            onPress={() => { void openDashboardLink(primaryTodayClass.meetLink); }}
                          />
                        ) : primaryTodayClass.meetLink ? (
                          <DuoButton
                            variant="primary"
                            size="sm"
                            fullWidth
                            icon={<Video size={14} color="#FFFFFF" />}
                            label="Vào học"
                            accessibilityLabel={primaryTodayClass.waitLabel ? `Vào học sớm (${primaryTodayClass.waitLabel})` : 'Vào học sớm'}
                            onPress={() => { void openDashboardLink(primaryTodayClass.meetLink); }}
                          />
                        ) : (
                          <DuoButton
                            variant="secondary"
                            size="sm"
                            fullWidth
                            disabled
                            label={t('Chưa có link', 'No link')}
                            accessibilityLabel="Giảng viên chưa cập nhật link lớp học"
                          />
                        )
                      ) : meetEmptyMode === 'purchase' ? (
                        <DuoButton
                          variant="primary"
                          size="sm"
                          fullWidth
                          label={nativeCompanion ? t('Xem khóa học', 'View courses') : t('Đăng ký khóa học', 'Enroll in course')}
                          onPress={() => navigation?.navigate('StudentCourses')}
                        />
                      ) : meetEmptyMode === 'renew' ? (
                        <DuoButton
                          variant="primary"
                          size="sm"
                          fullWidth
                          label={t('Xem khóa học', 'View courses')}
                          onPress={() => navigation?.navigate('StudentCourses')}
                        />
                      ) : (nextMeetForEmpty || nextLesson.length > 0) ? (() => {
                        const rawUpcoming = String(nextMeetForEmpty?.linkHoc || nextLesson[0]?.meetLink || '').trim();
                        const upcomingLink = rawUpcoming && !/^https?:\/\//i.test(rawUpcoming) ? `https://${rawUpcoming}` : rawUpcoming;
                        return upcomingLink ? (
                          <DuoButton
                            variant="primary"
                            size="sm"
                            fullWidth
                            icon={<Video size={14} color="#FFFFFF" />}
                            label="Vào học"
                            accessibilityLabel="Vào học sớm"
                            onPress={() => { void openDashboardLink(upcomingLink); }}
                          />
                        ) : (
                          <DuoButton
                            variant="secondary"
                            size="sm"
                            fullWidth
                            disabled
                            label="Chưa có link"
                            accessibilityLabel="Giảng viên chưa cập nhật link lớp học"
                          />
                        );
                      })() : (
                        <DuoButton
                          variant="secondary"
                          size="sm"
                          fullWidth
                          label={needsUnlockMeetCta
                            ? (nativeCompanion ? t('Xem khóa học', 'View courses') : t('Đăng ký khóa học', 'Enroll in course'))
                            : t('Xem lịch học', 'View schedule')}
                          onPress={() => {
                            if (needsUnlockMeetCta) navigation?.navigate('StudentCourses');
                            else tabNavigation.navigate('Schedule');
                          }}
                        />
                      )}
                    </View>
                  </View>

                  {/* Thẻ phải: Việc ưu tiên / Ôn tập nhanh */}
                  <View style={[styles.bMiniCard, styles.bMiniCardAccent]}>
                    {primaryTask ? (
                      <>
                        <View style={[styles.bMiniTag, styles.bMiniTagBlue]}>
                          <Zap size={12} color="#1D4ED8" />
                          <Text style={[styles.bMiniTagText, styles.bMiniTagBlueText]} numberOfLines={1}>Ưu tiên hôm nay</Text>
                        </View>
                        <Text style={styles.bMiniTitle} numberOfLines={2}>{primaryTask.title}</Text>
                        <Text style={styles.bMiniMeta} numberOfLines={2}>{primaryTask.sub || 'Hoàn thành để ghi nhận tiến độ'}</Text>
                        <View style={styles.bMiniActionWrap}>
                          <DuoButton
                            variant="primary"
                            size="sm"
                            fullWidth
                            label={primaryTask.cta}
                            onPress={primaryTask.onPress}
                          />
                        </View>
                      </>
                    ) : (
                      <>
                        <View style={[styles.bMiniTag, styles.bMiniTagGreen]}>
                          <CheckCircle size={12} color="#15803D" />
                          <Text style={[styles.bMiniTagText, styles.bMiniTagGreenText]} numberOfLines={1}>
                            {practiceStats?.playedToday ? 'Đã giữ chuỗi' : 'Ôn tập XP'}
                          </Text>
                        </View>
                        <Text style={styles.bMiniTitle} numberOfLines={2}>
                          {practiceLocked ? t('Mở khóa Luyện tập XP', 'Unlock XP Practice') : t('Luyện tập & Tích XP', 'Practice & Earn XP')}
                        </Text>
                        <Text style={styles.bMiniMeta} numberOfLines={2}>
                          {practiceStats?.playedToday
                            ? `Hôm nay đã đạt ${practiceStats.todayXp ?? 0} XP`
                            : t('Hoàn thành 1 lượt để giữ chuỗi ngày', 'Complete one run to maintain your streak')}
                        </Text>
                        <View style={styles.bMiniActionWrap}>
                          <DuoButton
                            variant="secondary"
                            size="sm"
                            fullWidth
                            label={practiceStats?.playedToday ? t('Ôn thêm', 'Practice more') : t('Luyện ngay', 'Practice Now')}
                            onPress={() => tabNavigation.navigate('DailyPractice')}
                          />
                        </View>
                      </>
                    )}
                  </View>
                </View>

                {todayMobileClasses.length > 1 ? (
                  <View style={styles.bCardChunky}>
                    <View style={styles.ovHeadRow}>
                      <CalendarDays size={18} color="#334155" />
                      <Text style={[styles.ovTitle, styles.flex]}>{`Thêm lịch hôm nay (${todayMobileClasses.length - 1})`}</Text>
                    </View>
                    {todayMobileClasses.slice(1).map((item) => (
                      <View key={item.id} style={[styles.todayClassBox, item.live && styles.todayClassBoxLive]}>
                        <View style={styles.flex}>
                          <Text numberOfLines={1} style={styles.todayClassTitle}>{item.title}</Text>
                          <Text numberOfLines={1} style={styles.todayClassMetaText}>{`${item.time}${item.teacher ? ` · ${item.teacher}` : ''}`}</Text>
                        </View>
                        {item.ended ? (
                          <DuoButton variant="secondary" size="sm" disabled label="Đã kết thúc" />
                        ) : item.meetLink && item.joinable ? (
                          <DuoButton
                            variant="danger"
                            size="sm"
                            icon={<Video size={14} color="#FFFFFF" />}
                            label="Vào học"
                            onPress={() => { void openDashboardLink(item.meetLink); }}
                          />
                        ) : item.meetLink ? (
                          <DuoButton
                            variant="primary"
                            size="sm"
                            icon={<Video size={14} color="#FFFFFF" />}
                            label="Vào học"
                            accessibilityLabel={item.waitLabel ? `Vào học sớm (${item.waitLabel})` : 'Vào học sớm'}
                            onPress={() => { void openDashboardLink(item.meetLink); }}
                          />
                        ) : (
                          <DuoButton
                            variant="secondary"
                            size="sm"
                            disabled
                            label="Chưa có link"
                            accessibilityLabel="Giảng viên chưa cập nhật link lớp học"
                          />
                        )}
                      </View>
                    ))}
                  </View>
                ) : null}

              {remainingTasks.length > 0 ? (
                <View style={styles.bCardChunky}>
                  <View style={styles.ovHeadRow}>
                    <CheckCircle size={18} color="#16A34A" />
                    <Text style={[styles.ovTitle, styles.flex]}>{`Việc khác cần làm (${remainingTasks.length})`}</Text>
                  </View>
                  {remainingTasks.map(({ key, ...task }) => (
                    <OverviewTaskRow key={key} {...task} freeMenu={freeMenu} isBrandStudent={isBrandStudent} />
                  ))}
                </View>
              ) : null}

              {!freePortalCourse && Boolean(currentCourse) ? (
                <View style={styles.bCardChunky}>
                  <View style={styles.ovHeadRow}>
                    <BookOpen size={18} color="#334155" />
                    <Text style={[styles.ovTitle, styles.flex]}>{t('Khóa học của tôi', 'My Courses')}</Text>
                    <Pressable onPress={() => tabNavigation.navigate('DailyPractice')} accessibilityRole="button" style={styles.ovLinkPressable}>
                      <Text style={styles.ovLink}>{t('Xem tất cả ›', 'View all ›')}</Text>
                    </Pressable>
                  </View>
                  <CompactCoursePicker
                    items={coursePickerItems}
                    activeName={currentCourse}
                    onChange={setSelectedCourse}
                    showProgress={false}
                  />
                  <View style={styles.ovProgressBlock}>
                    <View style={styles.ovProgressHeaderRow}>
                      {coursePickerItems.length <= 1 ? (
                        <Text numberOfLines={2} style={[styles.ovCourseName, styles.flex]}>{currentCourse || 'Chưa có khóa học'}</Text>
                      ) : (
                        <View style={styles.flex} />
                      )}
                      <Text style={styles.ovCoursePct}>{`${studentProgress ?? 0}%`}</Text>
                    </View>
                    <ProgressBar value={studentProgress ?? 0} />
                  </View>
                  <Text style={styles.ovCourseMeta}>
                    {[
                      sessionCountsAvailable ? `Đã học ${completedSessions}/${totalSessions} buổi` : '',
                      currentEnrollment?.teacherName ? `GV: ${currentEnrollment.teacherName}` : '',
                    ].filter(Boolean).join('  ·  ') || 'Tiến độ sẽ cập nhật sau buổi học đầu tiên.'}
                  </Text>
                  <View style={[styles.ovButtonRow, styles.ovButtonRowEnd]}>
                    <DuoButton
                      variant="primary"
                      size="md"
                      icon={<Video size={16} color="#FFFFFF" />}
                      label={t('Vào bài học', 'Open Lessons')}
                      onPress={() => tabNavigation.navigate('DailyPractice')}
                      style={styles.ovCourseActionBtn}
                    />
                  </View>
                </View>
              ) : null}
            </View>

            {!user?.previewMode ? (
              <View style={isWide ? styles.duoColRight : styles.studentColStack}>
                {!practiceLocked ? (
                  <DuoDailyQuestsCard
                    todayAnswers={todayQuestAnswers}
                    todayVideos={todayQuestVideos}
                    todayXp={todayQuestXp}
                    claimedQuestIds={practiceStats?.claimedDailyQuestIds}
                    onOpenPractice={() => tabNavigation.navigate('DailyPractice')}
                    isBrandStudent={isBrandStudent}
                    dewdropStyle
                  />
                ) : null}
                <LearningLeaderboardCard isBrandStudent={isBrandStudent} dewdropStyle />
                {!nativeCompanion && isBrandStudent && (practice?.referral || practiceStats?.referral) ? (
                  <ReferralRewardCard
                    referral={(practice?.referral || practiceStats?.referral)!}
                    dewdropStyle
                    onRedeemed={() => {
                      dailyPracticeApi.overview().then(setPractice).catch(() => { });
                    }}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
          )}
        </View>
      )}
      {!isTeacher ? (
        <GiaSuTinHoc24hXPShopModal
          visible={xpShopOpen}
          userId={user?.id}
          onClose={() => setXpShopOpen(false)}
        />
      ) : null}
    </AppScreen>
  );
}

type OverviewTask = {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  sub?: string;
  cta: string;
  onPress: () => void;
};

/** Một dòng "việc cần làm" - bấm là tới đúng việc (mở bài tập, điểm danh ca…). */
function OverviewTaskRow({ icon: Icon, tone, title, sub, cta, onPress }: Omit<OverviewTask, 'key'> & { freeMenu?: boolean; isBrandStudent?: boolean }) {
  return (
    <View style={styles.ovTask}>
      <Pressable onPress={onPress} style={styles.ovTaskMain} accessibilityLabel={`${title}. ${cta}`}>
        <View style={[styles.ovTaskIcon, { backgroundColor: tone }]}><Icon size={19} color="#FFFFFF" /></View>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.cardTitle}>{title}</Text>
          {sub ? <Text numberOfLines={1} style={styles.muted}>{sub}</Text> : null}
        </View>
      </Pressable>
      <DewButton
        variant="primary"
        size="xs"
        label={cta}
        rightIcon={<ChevronRight size={14} color="#FFFFFF" />}
        onPress={onPress}
      />
    </View>
  );
}

function DewCoursesCarousel({ children }: { children: React.ReactNode }) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [scrollX, setScrollX] = useState(0);
  const [viewportW, setViewportW] = useState(0);
  const [contentW, setContentW] = useState(0);
  const [arrowsVisible, setArrowsVisible] = useState(false);
  const hoveringRef = useRef(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arrowOpacity = useRef(new Animated.Value(0)).current;

  const hasOverflow = contentW > viewportW + 8;
  const maxScroll = Math.max(0, contentW - viewportW);
  const canScrollLeft = hasOverflow && scrollX > 6;
  const canScrollRight = hasOverflow && scrollX < maxScroll - 6;

  const animateArrows = useCallback((show: boolean) => {
    setArrowsVisible(show);
    Animated.timing(arrowOpacity, {
      toValue: show ? 1 : 0,
      duration: show ? 160 : 240,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [arrowOpacity]);

  const scheduleHide = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (!hoveringRef.current) animateArrows(false);
    }, 3200);
  }, [animateArrows]);

  const revealArrows = useCallback(() => {
    if (!hasOverflow) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    animateArrows(true);
    if (!hoveringRef.current) scheduleHide();
  }, [hasOverflow, animateArrows, scheduleHide]);

  useEffect(() => () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  }, []);

  const nudge = useCallback((dir: -1 | 1) => {
    const nextX = Math.max(0, Math.min(maxScroll, scrollX + dir * 225));
    scrollRef.current?.scrollTo({ x: nextX, animated: true });
    revealArrows();
  }, [maxScroll, scrollX, revealArrows]);

  const webHoverProps = Platform.OS === 'web'
    ? ({
      onMouseEnter: () => {
        hoveringRef.current = true;
        revealArrows();
      },
      onMouseLeave: () => {
        hoveringRef.current = false;
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        animateArrows(false);
      },
    } as Record<string, unknown>)
    : {};

  return (
    <View
      style={styles.dewCarouselWrap}
      onStartShouldSetResponderCapture={() => {
        revealArrows();
        return false;
      }}
      onTouchStart={revealArrows}
      {...webHoverProps}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={225}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onLayout={(e) => setViewportW(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContentW(w)}
        onScrollBeginDrag={revealArrows}
        onScroll={(e) => setScrollX(e.nativeEvent.contentOffset.x)}
        contentContainerStyle={{ gap: 10, paddingRight: 6 }}
      >
        {children}
      </ScrollView>

      {hasOverflow ? (
        <>
          <Animated.View
            pointerEvents={arrowsVisible && canScrollLeft ? 'box-none' : 'none'}
            style={[
              styles.dewCarouselArrowSlot,
              styles.dewCarouselArrowLeft,
              { opacity: arrowOpacity },
            ]}
          >
            <Pressable
              onPress={() => canScrollLeft && nudge(-1)}
              disabled={!canScrollLeft}
              accessibilityRole="button"
              accessibilityLabel="Xem khóa học trước"
              style={({ pressed }) => [
                styles.dewCarouselArrowBtn,
                !canScrollLeft && styles.dewCarouselArrowBtnDisabled,
                pressed && canScrollLeft && styles.dewCarouselArrowBtnPressed,
              ]}
            >
              <ChevronLeft size={18} color={canScrollLeft ? '#0F172A' : '#94A3B8'} strokeWidth={2} />
            </Pressable>
          </Animated.View>

          <Animated.View
            pointerEvents={arrowsVisible && canScrollRight ? 'box-none' : 'none'}
            style={[
              styles.dewCarouselArrowSlot,
              styles.dewCarouselArrowRight,
              { opacity: arrowOpacity },
            ]}
          >
            <Pressable
              onPress={() => canScrollRight && nudge(1)}
              disabled={!canScrollRight}
              accessibilityRole="button"
              accessibilityLabel="Xem khóa học tiếp theo"
              style={({ pressed }) => [
                styles.dewCarouselArrowBtn,
                !canScrollRight && styles.dewCarouselArrowBtnDisabled,
                pressed && canScrollRight && styles.dewCarouselArrowBtnPressed,
              ]}
            >
              <ChevronRight size={18} color={canScrollRight ? '#0F172A' : '#94A3B8'} strokeWidth={2} />
            </Pressable>
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

function OverviewDoneBox({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.ovDone}>
      <CheckCircle size={26} color="#22C55E" />
      <View style={styles.flex}>
        <Text style={styles.ovDoneTitle}>{title}</Text>
        <Text style={styles.ovDoneText}>{text}</Text>
      </View>
    </View>
  );
}

function StudentHero({ progress, compact, onPress }: { progress: number; compact: boolean; onPress: () => void }) {
  const { user } = useAuth();
  return (
    <Pressable onPress={onPress} style={[styles.heroCard, compact && styles.heroCompact]} accessibilityRole="button">
      <View style={styles.heroTop}>
        <View style={styles.courseTag}><GraduationCap size={14} color="#F1F5F9" /><Text style={styles.courseTagText}>Khóa học của bạn</Text></View>
        <ArrowRight size={18} color="#FFFFFF" />
      </View>
      <Text style={styles.heroTitle}>{user?.course}</Text>
      <Text style={styles.heroMeta}>Giảng viên · Cô Ngọc Hà</Text>
      <View style={styles.heroProgress}>
        <View style={styles.heroProgressRow}><Text style={styles.heroMeta}>Tiến độ học tập</Text><Text style={styles.heroPercent}>{progress}%</Text></View>
        <ProgressBar value={progress} />
      </View>
    </Pressable>
  );
}

function formatCurrency(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(value)} đ`;
}

const VN_HERO_WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

function getVnHeroClock() {
  const vn = new Date(Date.now() + 7 * 3600e3);
  const hour = vn.getUTCHours();
  const pad = (n: number) => String(n).padStart(2, '0');
  const greeting = hour < 11 ? 'Chào buổi sáng' : hour < 13 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  return {
    greeting,
    dateText: `${VN_HERO_WEEKDAYS[vn.getUTCDay()]}, ${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}`,
  };
}

const styles = StyleSheet.create({
  todayLiveBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: 1, borderColor: '#FECACA' },
  todayLiveBadgeText: { color: brandScale[700], fontSize: 11, fontWeight: '800' },
  todayClassBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: '#F8FAFC' },
  todayClassBoxLive: { borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  todayClassTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  todayClassMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  todayClassMetaText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  todayClassMetaDot: { color: colors.muted, fontSize: 12 },
  todayClassTeacherText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  todayJoinBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 12, backgroundColor: '#2563EB', paddingHorizontal: 12, paddingVertical: 8 },
  todayJoinBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  todayNoLinkBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  todayNoLinkText: { color: '#B45309', fontSize: 11, fontWeight: '700' },
  todayEmptyBox: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 18, paddingHorizontal: spacing.md, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, backgroundColor: '#F8FAFC' },
  todayEmptyTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  todayEmptySub: { color: colors.muted, fontSize: 12, textAlign: 'center', fontWeight: '500' },
  ovCard: { gap: spacing.sm },
  ovHeadRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ovTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  ovLinkPressable: { minHeight: 36, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  ovLink: { color: colors.brand, fontSize: 12, fontWeight: '900' },
  studentGridWide: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  studentGridStack: { gap: spacing.md },
  studentColLeft: { flex: 7, minWidth: 0, gap: spacing.md },
  studentColRight: { flex: 5, minWidth: 0, gap: spacing.md },
  studentColStack: { gap: spacing.md },
  meetGrid: { gap: spacing.xs },
  meetCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: 10, borderRadius: 14,
    borderWidth: 1, borderColor: colors.line, backgroundColor: '#F8FAFC',
  },
  meetCardLive: { borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  meetIconWrap: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  meetDayLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  meetDayLabelLive: { color: colors.brand, fontWeight: '800' },
  meetJoinBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, backgroundColor: colors.brand,
    paddingHorizontal: 10, paddingVertical: 7,
  },
  meetJoinText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  meetPendingText: { color: '#B45309', fontSize: 12, fontWeight: '800' },
  meetIdleText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  ovTask: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 10,
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  ovTaskMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ovTaskIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ovTaskCta: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ovTaskCtaText: { color: colors.brand, fontSize: 12, fontWeight: '900' },
  ovDone: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: '#F0FDF4' },
  ovDoneTitle: { color: '#0F172A', fontSize: 14, fontWeight: '900' },
  ovDoneText: { color: '#15803D', fontSize: 12, lineHeight: 17, marginTop: 2 },
  ovSessionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: 10, borderRadius: 14,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  ovSessionLive: { backgroundColor: colors.brand, borderColor: colors.brand },
  ovSessionLiveText: { color: '#FFFFFF' },
  ovSessionTime: { width: 48, color: colors.brand, fontSize: 13, fontWeight: '900' },
  ovSessionBadge: { fontSize: 12, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  ovStatRow: { flexDirection: 'row', gap: spacing.sm },
  ovStat: {
    flex: 1, minWidth: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 6, padding: 10,
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  ovStatIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ovStatValue: { color: colors.ink, fontSize: 14, fontWeight: '900' },
  ovStatLabel: { color: colors.muted, fontSize: 11.5, lineHeight: 15, fontWeight: '700' },
  ovCourseName: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  ovProgressBlock: { gap: 6 },
  ovProgressHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ovCoursePct: { color: '#0F172A', fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] },
  ovCourseMeta: { color: colors.muted, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  ovButtonRow: { flexDirection: 'row', gap: spacing.sm },
  ovButtonRowEnd: { justifyContent: 'flex-end' },
  ovCourseActionBtn: { width: '48.5%', minWidth: 160 },
  ovPrimary: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
    backgroundColor: colors.brand,
  },
  ovPrimaryText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  ovSecondary: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  ovSecondaryText: { color: colors.ink, fontSize: 12.5, fontWeight: '800' },
  screen: { paddingTop: 10, paddingBottom: 14, gap: 12, backgroundColor: 'transparent' },
  studentScreen: { paddingTop: 8, paddingBottom: 14, gap: 11, backgroundColor: 'transparent' },
  bHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 9,
  },
  bHeroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  bHeroIdentityCol: { flex: 1, minWidth: 150, gap: 2 },
  bHeroGreeting: { color: '#475569', fontSize: 11.5, fontWeight: '700' },
  bHeroName: { color: '#0F172A', fontSize: 17, fontWeight: '900', letterSpacing: -0.3 },
  bHeroChipsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bBrandChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bBrandChipText: { color: '#0F172A', fontSize: 11, fontWeight: '800' },
  bStreakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  bStreakBadgeText: { color: '#92400E', fontSize: 11.5, fontWeight: '800' },
  bXpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 30,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  bXpBadgeText: { color: brandScale[700], fontSize: 11, fontWeight: '800' },
  bGoalPanel: {
    backgroundColor: '#F8FAFC',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  bGoalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bGoalLabelGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bGoalLabelText: { flex: 1, color: '#0F172A', fontSize: 12, fontWeight: '800' },
  bGoalEditBtn: {
    paddingHorizontal: 8,
    minHeight: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  bGoalEditText: { color: '#0F172A', fontSize: 12, fontWeight: '800' },
  bGoalTrack: {
    height: 9,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  bGoalFill: { height: '100%', borderRadius: 999 },
  bGoalFootRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  bGoalFootText: { color: '#475569', fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  bNextSessionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bNextSessionPillLive: { backgroundColor: brandScale[600], borderColor: brandScale[600] },
  bLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FEF08A' },
  bNextSessionText: { color: '#334155', fontSize: 11, fontWeight: '700', flexShrink: 1 },
  bNextSessionTextLive: { color: '#FFFFFF' },
  bSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  bSectionTitle: { color: '#1E293B', fontSize: 15, fontWeight: '900' },
  bSectionPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  bSectionPillText: { color: '#334155', fontSize: 11, fontWeight: '800' },
  bTwoColRow: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  bMiniCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 11,
    gap: 5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  bMiniCardLive: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  bMiniCardAccent: { borderColor: '#FDE68A' },
  bMiniTag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  bMiniTagAmber: { backgroundColor: '#FEF3C7' },
  bMiniTagAmberText: { color: '#B45309' },
  bMiniTagBlue: { backgroundColor: '#E0F2FE' },
  bMiniTagBlueText: { color: '#0369A1' },
  bMiniTagGreen: { backgroundColor: '#F1F5F9' },
  bMiniTagGreenText: { color: '#0F172A' },
  bMiniTagLive: { backgroundColor: '#FEE2E2' },
  bMiniTagLiveText: { color: brandScale[700] },
  bMiniTagText: { fontSize: 11, fontWeight: '800' },
  bMiniTitle: { color: '#1E293B', fontSize: 13.5, fontWeight: '800', lineHeight: 18, marginTop: 2 },
  bMiniMeta: { color: '#64748B', fontSize: 11.5, fontWeight: '600', lineHeight: 16 },
  bMiniActionWrap: { marginTop: 'auto', paddingTop: 4 },
  bCardChunky: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 9,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: '#DFEAF2', backgroundColor: '#F0F6FA' },
  greetingIcon: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#0F172A', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  greeting: { flex: 1, gap: 4 },
  greetingMeta: { color: colors.brand, fontSize: typography.micro, fontWeight: '800', letterSpacing: 1.1 },
  greetingTitle: { color: '#17314C', fontSize: typography.title, fontWeight: '800', letterSpacing: -0.5 },
  greetingSub: { color: '#63778B', fontSize: typography.small, lineHeight: 19 },
  inlineError: { color: colors.red, fontSize: typography.caption, fontWeight: '600' },
  heroCard: { backgroundColor: colors.brandDark, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md, overflow: 'hidden' },
  heroCompact: { padding: spacing.lg },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  courseTag: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  courseTagText: { color: '#E2E8F0', fontSize: typography.micro, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: typography.heading, fontWeight: '800', lineHeight: 25, marginTop: spacing.xs },
  heroMeta: { color: '#C3DDDC', fontSize: typography.small },
  heroProgress: { gap: spacing.sm, marginTop: spacing.sm },
  heroProgressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  heroPercent: { color: '#FFFFFF', fontSize: typography.heading, fontWeight: '800' },
  sectionWrap: { gap: spacing.md },
  teacherActionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between' },
  teacherAction: { minHeight: 92, borderRadius: radius.md, borderWidth: 1, borderColor: '#E1EAF1', padding: 11, justifyContent: 'space-between', gap: spacing.xs, shadowColor: '#1E3A5F', shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  teacherActionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  teacherActionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, shadowColor: '#1E3A5F', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  liveClassCard: { minHeight: 68, padding: 11, borderRadius: radius.lg, backgroundColor: colors.brandDark, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.brand },
  liveClassIcon: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  liveClassEyebrow: { color: '#E2E8F0', fontSize: typography.micro, fontWeight: '900', letterSpacing: 0.7 },
  liveClassTitle: { color: '#FFFFFF', fontSize: typography.small, fontWeight: '800' },
  liveClassTime: { color: '#FEF08A', fontSize: typography.caption, fontWeight: '800', marginTop: 2 },
  liveClassCopy: { color: '#F1F5F9' },
  liveClassNoLink: { color: '#E2E8F0', fontSize: typography.micro, fontWeight: '700' },
  teacherStatsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between' },
  teacherStatCard: { width: '48%', minHeight: 88, padding: 11, gap: spacing.xs, borderRadius: radius.md, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: colors.surface, shadowColor: '#1E3A5F', shadowOpacity: 0.045, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  teacherStatCardWide: { width: '100%', minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  teacherStatTop: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  teacherStatTopWide: { flex: 1 },
  teacherStatValueGroup: { gap: spacing.xs },
  teacherStatValueGroupWide: { alignItems: 'flex-end' },
  teacherStatIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  teacherStatLabel: { flex: 1, color: colors.muted, fontSize: typography.caption, fontWeight: '700', lineHeight: 15 },
  teacherStatValue: { color: colors.ink, fontSize: typography.heading, fontWeight: '800' },
  teacherStudentCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  upcomingSessionRow: { minHeight: 52, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10 },
  upcomingDate: { width: 38, height: 42, borderRadius: 11, backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' },
  upcomingDateDay: { color: colors.blueText, fontSize: typography.small, fontWeight: '900' },
  upcomingDateMonth: { color: colors.blueText, fontSize: typography.micro, fontWeight: '800' },
  ratingCard: { gap: spacing.xs },
  ratingTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  ratingStars: { color: '#B45309', fontSize: typography.small, fontWeight: '900', letterSpacing: 1 },
  studentCourseCard: { backgroundColor: '#123F5A', borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: '#2A7180', overflow: 'hidden' },
  studentCourseTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  studentCourseStatus: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  studentCourseEyebrow: { color: '#BDEBE5', fontSize: typography.caption, fontWeight: '800', letterSpacing: 0.8 },
  studentCourseTitle: { color: '#FFFFFF', fontSize: typography.heading, lineHeight: 25, fontWeight: '800' },
  studentCourseMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  studentCourseCopy: { color: '#D7E8F2', fontSize: typography.small, lineHeight: 20, fontWeight: '600' },
  studentCourseFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)', paddingTop: spacing.sm },
  studentCourseTeacher: { flex: 1, color: '#FFFFFF', fontSize: typography.small, fontWeight: '700' },
  studentRating: { color: '#FDE68A', fontSize: typography.small, fontWeight: '800' },
  studentJoinAction: { minHeight: 40, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 12, backgroundColor: '#FFFFFF' },
  studentJoinActionText: { color: '#123F5A', fontSize: typography.caption, fontWeight: '900', letterSpacing: 0.4 },
  studentKpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  studentKpi: { width: '48%', minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: spacing.sm, padding: 10, borderRadius: 14 },
  studentKpiIcon: { width: 38, height: 38, flexShrink: 0, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.78)', shadowColor: '#1E3A5F', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  studentKpiContent: { flex: 1, minWidth: 0, gap: spacing.xs },
  studentKpiLabel: { color: colors.muted, fontSize: typography.caption, fontWeight: '700' },
  studentKpiMetric: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.xs },
  studentKpiValue: { flexShrink: 1, fontSize: typography.heading, lineHeight: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  studentKpiUnit: { color: colors.muted, fontSize: typography.micro, fontWeight: '600' },
  todoPanel: { gap: spacing.sm, overflow: 'hidden' },
  todoHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  todoHeaderIcon: { width: 40, height: 40, borderRadius: 16, backgroundColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' },
  todoOverviewPill: { overflow: 'hidden', borderRadius: radius.pill, backgroundColor: '#F1F5F9', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, color: colors.muted, fontSize: typography.micro, fontWeight: '900', letterSpacing: 0.6 },
  todoCards: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  todoSubtitle: { color: colors.muted, fontSize: typography.caption, fontWeight: '600', marginTop: 2 },
  todoCard: { width: '48%', height: 128, borderWidth: 1, borderRadius: 14, padding: spacing.sm, alignItems: 'flex-start', gap: spacing.xs, overflow: 'hidden' },
  quizTodo: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  homeworkTodo: { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' },
  scheduleTodo: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
  messagesTodo: { backgroundColor: '#FAF5FF', borderColor: '#E9D5FF' },
  todoCardIcon: { width: 36, height: 36, flexShrink: 0, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  todoBadge: { position: 'absolute', top: -7, right: -8, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, textAlign: 'center', overflow: 'hidden', backgroundColor: colors.brand, color: '#FFFFFF', fontSize: typography.micro, lineHeight: 20, fontWeight: '900', borderWidth: 2, borderColor: '#FFFFFF' },
  quizTodoIcon: { backgroundColor: brandScale[600] },
  homeworkTodoIcon: { backgroundColor: '#F97316' },
  scheduleTodoIcon: { backgroundColor: '#3B82F6' },
  messagesTodoIcon: { backgroundColor: '#8B5CF6' },
  todoCardContent: { flex: 1, width: '100%', minWidth: 0, alignItems: 'flex-start', gap: 2 },
  todoCardTitle: { minHeight: 36, color: colors.ink, fontWeight: '700', fontSize: typography.caption, lineHeight: 18 },
  todoDetail: { minHeight: 16, fontSize: typography.caption, lineHeight: 16, fontWeight: '700' },
  todoCta: { minHeight: 28, marginTop: 'auto', paddingHorizontal: spacing.sm, borderRadius: 9, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 2 },
  todoCtaText: { color: colors.ink, fontSize: typography.caption, fontWeight: '800' },
  materialPanel: { backgroundColor: '#334155', borderRadius: 16, padding: spacing.lg, gap: spacing.sm },
  materialHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  materialHeadingText: { color: '#CBD5E1', fontSize: typography.small, fontWeight: '800', letterSpacing: 0.5 },
  materialRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(71, 85, 105, 0.75)', borderRadius: 12, paddingHorizontal: spacing.md },
  materialType: { color: '#FFFFFF', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 3, fontSize: typography.micro, fontWeight: '900' },
  materialTypePdf: { backgroundColor: '#EF4444' },
  materialTypeExcel: { backgroundColor: '#22C55E' },
  materialTypeOther: { backgroundColor: '#F97316' },
  materialTitle: { flex: 1, color: '#FFFFFF', fontSize: typography.caption, fontWeight: '700' },
  materialEmpty: { color: '#CBD5E1', fontSize: typography.caption, paddingVertical: spacing.md },
  materialAction: { minHeight: 40, marginTop: spacing.xs, backgroundColor: 'rgba(71, 85, 105, 0.55)', borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  materialActionText: { color: '#BAE6FD', fontSize: typography.caption, fontWeight: '700' },
  gradePanel: { padding: 0, overflow: 'hidden' },
  gradeHeading: { minHeight: 50, paddingHorizontal: spacing.md, paddingVertical: 7, backgroundColor: '#FCFDFE', borderBottomWidth: 1, borderBottomColor: '#E8EEF2', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  gradeHeadingTitle: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  gradeHeadingIcon: { width: 34, height: 34, flexShrink: 0, borderRadius: 11, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  gradeHeadingText: { flex: 1, minWidth: 0, color: colors.ink, fontWeight: '800', fontSize: typography.caption, lineHeight: 18 },
  gradeCount: { maxWidth: 112, overflow: 'hidden', borderRadius: radius.pill, backgroundColor: '#F1F5F9', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, color: '#475569', fontSize: typography.micro, fontWeight: '800', textAlign: 'center' },
  gradeRow: { paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', gap: spacing.xs },
  gradeRowTitle: { color: colors.ink, fontSize: typography.caption, lineHeight: 19, fontWeight: '700' },
  gradeRowMeta: { color: colors.muted, fontSize: typography.caption, lineHeight: 17 },
  gradeEmpty: { minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.lg },
  gradeEmptyIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9', marginBottom: spacing.xs },
  gradeEmptyTitle: { color: '#475569', fontSize: typography.caption, fontWeight: '800' },
  gradeEmptyCopy: { color: '#64748B', fontSize: typography.caption, textAlign: 'center' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  quickAction: { width: '47.8%', minHeight: 82, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: '#E2E8F0', padding: 11, justifyContent: 'space-between', shadowColor: '#1E3A5F', shadowOpacity: 0.04, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  quickActionSmall: { width: '47%' },
  quickIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, shadowColor: '#1E3A5F', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  quickTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '700', lineHeight: 20 },
  flex: { flex: 1 },
  muted: { color: colors.muted, fontSize: typography.small, lineHeight: 19 },
  cardTitle: { color: colors.ink, fontWeight: '700', fontSize: typography.body, lineHeight: 21 },
  reviewCard: { flexDirection: 'row', alignItems: 'center' },
  reviewIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center', shadowColor: colors.purple, shadowOpacity: 0.2, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  taskCard: { gap: spacing.sm },
  taskTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  taskIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  helpCard: { minHeight: 86, position: 'relative', overflow: 'hidden', backgroundColor: brandScale[700], borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.xs, shadowColor: brandScale[800], shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  helpRobotStage: { width: 60, height: 64, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  helpRobotHalo: { position: 'absolute', width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  helpRobot: { width: 44, height: 44, borderRadius: 15, backgroundColor: brandScale[600], borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', alignItems: 'center', justifyContent: 'center', shadowColor: brandScale[800], shadowOpacity: 0.3, shadowRadius: 9, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  helpRobotSparkle: { position: 'absolute', top: 0, right: 0 },
  helpRobotStatus: { position: 'absolute', bottom: 0, right: -2, height: 20, minWidth: 30, paddingHorizontal: 5, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: brandScale[700], flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  helpRobotStatusDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#22C55E' },
  helpRobotStatusText: { color: '#0F172A', fontSize: 8, lineHeight: 12, fontWeight: '900' },
  helpTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  helpTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: typography.body },
  helpOnline: { borderRadius: radius.pill, backgroundColor: 'rgba(34, 197, 94,0.16)', paddingHorizontal: 7, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 4 },
  helpOnlineDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#86EFAC' },
  helpOnlineText: { color: '#E2E8F0', fontSize: 8, lineHeight: 10, fontWeight: '900', letterSpacing: 0.5 },
  helpText: { color: '#E2E8F0', fontSize: typography.caption, lineHeight: 17, marginTop: 4 },
  helpArrow: { width: 32, height: 32, flexShrink: 0, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  duoStudentContainer: {
    gap: 11,
    paddingBottom: 0,
  },
  duoGridWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  duoColLeft: {
    flex: 1,
    gap: 11,
  },
  duoColRight: {
    width: 360,
    gap: 11,
  },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2, 6, 23, 0.5)' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: colors.surface },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, paddingBottom: 8 },
  sheetTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  sheetBody: { padding: 14, paddingTop: 0, paddingBottom: 20 },
  resumeCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 8,
  },
  resumeHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  resumeBadgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resumeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  resumeBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: 0.4 },
  resumeKindText: { color: '#475569', fontSize: 11, fontWeight: '700' },
  resumeAgoText: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  resumeTitle: { color: '#0F172A', fontSize: 15, fontWeight: '900', lineHeight: 20 },
  resumeMeta: { color: '#475569', fontSize: 12, fontWeight: '600' },
  resumeTimeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 2, paddingBottom: 2 },
  resumeTimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  resumeTimeText: { color: '#475569', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  resumePercentText: { color: '#64748B', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dewTopStack: {
    gap: 11,
  },
  dewHeroCard: {
    borderRadius: 16,
  },
  dewHeroCardInner: {
    padding: 12,
    gap: 9,
  },
  dewHeroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  dewHeroIdentityCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  dewHeroPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  dewHeroMascotGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  dewHeroMascotWrap: {
    width: 62,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
    marginRight: -2,
  },
  dewHeroGreeting: {
    color: '#64748B',
    fontSize: 11.5,
    fontWeight: '700',
  },
  dewHeroName: {
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  dewHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  dewHeroPillOrange: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  dewHeroPillEmerald: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  dewHeroPillText: {
    color: '#92400E',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dewGoalPanel: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  dewGoalLabelText: {
    flex: 1,
    color: '#334155',
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dewGoalActionPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  dewGoalActionText: {
    color: '#334155',
    fontSize: 11,
    fontWeight: '600',
  },
  dewGoalTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  dewGoalFootText: {
    color: '#475569',
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  dewNextSessionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dewNextSessionText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  dewResumeCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    ...dewShadows.card,
  },
  dewMiniCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    ...dewShadows.card,
  },
  dewCourseItem: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  dewCourseItemProgress: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  dewCourseItemFresh: {
    borderColor: '#BAE6FD',
    backgroundColor: '#F0F9FF',
  },
  dewCourseTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 19,
  },
  dewOwnedPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  dewCourseHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  dewCourseIconBox: {
    position: 'relative',
    overflow: 'hidden',
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  dewCourseIconGloss: {
    position: 'absolute',
    top: 2,
    left: 5,
    right: 5,
    height: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  dewCourseIconFg: {
    position: 'relative',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewOwnedPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F172A',
  },
  dewTrialPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  dewTrialPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  dewCourseStage: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  dewProgressTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(226, 232, 240, 0.85)',
    overflow: 'hidden',
  },
  dewProgressFill: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  dewEmptyCoursesBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
    padding: 14,
    gap: 8,
  },
  dewEmptyCoursesTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  dewEmptyCoursesSub: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
    lineHeight: 17,
  },
  dewStarterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  dewStarterDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#F1F5F9',
  },
  dewStarterTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#14532D',
  },
  dewStarterSub: {
    fontSize: 12,
    color: '#3F6212',
    marginTop: 2,
  },
  dewEmptyCoursesBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  dewStudentScreen: {
    paddingTop: 8,
    paddingBottom: 14,
    gap: 11,
    backgroundColor: 'transparent',
  },
  dewHeroResumeBox: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    backgroundColor: brandScale[600],
    padding: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  dewResumeGloss: {
    position: 'absolute',
    top: -18,
    right: -18,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  dewHeroResumeInner: {
    position: 'relative',
    zIndex: 2,
    gap: 9,
  },
  dewResumeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  dewResumeBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  dewResumeAgoText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  dewHeroResumeTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 20,
  },
  dewResumeTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dewResumeTimeText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dewResumeProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dewResumeProgressTrack: {
    flex: 1,
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.26)',
    overflow: 'hidden',
  },
  dewResumeProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  dewResumePercentText: {
    color: '#E2E8F0',
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  dewMeetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 11,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: 'rgba(248, 250, 252, 0.9)',
  },
  dewMeetRowLive: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  dewLivePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  dewScrollCourseCard: {
    width: 215,
    minHeight: 142,
    padding: 14,
    justifyContent: 'space-between',
  },
  dewCarouselWrap: {
    position: 'relative',
  },
  dewCarouselArrowSlot: {
    position: 'absolute',
    top: '50%',
    marginTop: -17,
    zIndex: 10,
  },
  dewCarouselArrowLeft: {
    left: 4,
  },
  dewCarouselArrowRight: {
    right: 4,
  },
  dewCarouselArrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.28)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
  dewCarouselArrowBtnDisabled: {
    opacity: 0.42,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  dewCarouselArrowBtnPressed: {
    transform: [{ scale: 0.94 }],
    backgroundColor: '#F8FAFC',
  },
  dewCourseHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dewCourseHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  dewSectionTitleUpper: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  dewCourseGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  dewCourseGridItem: {
    width: '48.5%',
    minHeight: 146,
    justifyContent: 'space-between',
  },
  dewMeetLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  dewMeetLivePillText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '900',
  },
  dewMeetLiveTag: {
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dewMeetLiveTagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  dewNoLinkPill: {
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dewNoLinkText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  dewMeetEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(248, 250, 252, 0.78)',
    paddingHorizontal: 16,
    paddingVertical: 22,
  },
  dewMeetEmptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewMeetEmptyTitle: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  dewMeetEmptySub: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    textAlign: 'center',
  },
  dewNextLessonsWrap: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    gap: 6,
  },
  dewNextLessonsHeading: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '900',
  },
  dewNextLessonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dewNextLessonPlus: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewNextLessonText: {
    flex: 1,
    color: '#64748B',
    fontSize: 12,
    fontWeight: '500',
  },
  dewNextLessonName: {
    color: '#1E293B',
    fontWeight: '900',
  },
});
