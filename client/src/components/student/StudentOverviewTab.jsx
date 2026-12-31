import React, { useEffect, useMemo, useState } from 'react';
import FreeMeetPlanModal from './dailyPractice/FreeMeetPlanModal';
import MeetScheduleEmptyState from './MeetScheduleEmptyState';
import { useStudentSubscription } from './subscription/subscriptionContext';
import { hasMeetAccessClient } from '../../utils/subscription';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Award, BookOpen, Calendar, CheckCircle2, ChevronRight, ClipboardList, Clock, Code2, Compass, Copy, Cpu, ExternalLink, FileText, Flame, Gamepad2, Gift, Laptop, Monitor, Play, Plus,
  PlayCircle, Presentation, Sheet, Target, TrendingUp, Trophy, Video, Zap,
} from 'lucide-react';
import { useToast } from '../../utils/useToast';
import { useActiveCourse } from '../../context/ActiveCourseContext';
import DigitalCertificateModal from './DigitalCertificateModal';
import ShareAchievementModal, { ShareTriggerButton } from './ShareAchievementModal';
import { buildCourseOrCertShareData } from '../../../../shared/dailyPractice/shareAchievement.mjs';
import LearningLeaderboardCard from './LearningLeaderboardCard';
import { CompactCoursePicker } from './StudentShared';
import WelcomeHero from '../WelcomeHero';
import DashboardAdBannerCarousel from '../DashboardAdBannerCarousel';
import SeasonalBannerDecor from '../SeasonalBannerDecor';
import { resolvePreviewHolidayFromSearch, useSeasonalBannerTheme } from '../../utils/seasonalBannerTheme';
import GiaSuTinHoc24hMascotAvatar from './dailyPractice/GiaSuTinHoc24hMascotAvatar';
import api, { resolveMediaUrl } from '../../services/api';
import dailyPracticeApi, { DAILY_PRACTICE_STATS_EVENT } from '../../services/dailyPracticeApi';
import lessonPracticeApi from '../../services/lessonPracticeApi';
import { LEARNING_GOAL_CHANGED_EVENT, STUDY_MINUTE_EVENT, formatStudyMinutes, openLearningGoal } from '../../utils/learningGoal';
import { LAST_STUDY_UPDATED_EVENT, formatResumeTimeAgo, readLastStudySession } from '../../utils/resumeLearning';
import { formatLmsTimestamp } from '../../utils/lmsLessonUi';
import { isScheduleOngoingNow, getScheduleDisplayKind, normalizeScheduleDate } from '../../utils/scheduleTime';
import { isFreePortalCourseName, isFreePortalSelfRegistrationStudent } from '../../utils/enrollments';
import { isMeetEnded, isMeetLiveNow, meetLessonName, vnScheduleClock } from '../../utils/meetJoin';
import { isFreePortalLocked, useFreePortalLock } from './dailyPractice/FreeFeatureLock';
import meetClassApi from '../../services/meetClassApi';
import { DuoButton, DuoDailyQuestsCard } from '../duo';
import { pickActivePathTopic } from './dailyPractice/PathView';
import { pathTopicNextLinePrefix } from '../../../../shared/dailyPractice/lastPathTopic.mjs';
import { resolveSavedPathTopicId, syncLastPathTopicFromServer } from '../../utils/lastPathTopic';

function normalizeCourseName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function getCourseSubjectVisual(title = '') {
  const s = normalizeCourseName(title);
  if (/excel|bảng tính|sheet/.test(s)) {
    return {
      Icon: Sheet,
      gradient: 'from-[#34D399] via-[#10B981] to-[#047857]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(16,185,129,0.42)]',
    };
  }
  if (/word|văn bản|soạn thảo/.test(s)) {
    return {
      Icon: FileText,
      gradient: 'from-[#60A5FA] via-[#2563EB] to-[#1D4ED8]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(37,99,235,0.42)]',
    };
  }
  if (/powerpoint|trình chiếu|slide/.test(s)) {
    return {
      Icon: Presentation,
      gradient: 'from-[#FB923C] via-[#F97316] to-[#C2410C]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(249,115,22,0.42)]',
    };
  }
  if (/mos|ic3|chung chi|chung nhan/.test(s)) {
    return {
      Icon: Award,
      gradient: 'from-[#FBBF24] via-[#F59E0B] to-[#D97706]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(245,158,11,0.42)]',
    };
  }
  if (/lop\s*5|tieu hoc/.test(s)) {
    return {
      Icon: Cpu,
      gradient: 'from-[#F472B6] via-[#EC4899] to-[#DB2777]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(236,72,153,0.42)]',
    };
  }
  if (/lop\s*4/.test(s)) {
    return {
      Icon: BookOpen,
      gradient: 'from-[#34D399] via-[#10B981] to-[#047857]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(16,185,129,0.42)]',
    };
  }
  if (/lop\s*3|go phim/.test(s)) {
    return {
      Icon: Laptop,
      gradient: 'from-[#818CF8] via-[#6366F1] to-[#4F46E5]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(99,102,241,0.42)]',
    };
  }
  if (/scratch|python|code|lap trinh|thcs|lop\s*[6789]/.test(s)) {
    return {
      Icon: Code2,
      gradient: 'from-[#A78BFA] via-[#7C3AED] to-[#5B21B6]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(124,58,237,0.42)]',
    };
  }
  if (/thpt|lop\s*1[012]/.test(s)) {
    return {
      Icon: Compass,
      gradient: 'from-[#34D399] via-[#10B981] to-[#047857]',
      shadow: 'shadow-[0_8px_16px_-4px_rgba(16,185,129,0.42)]',
    };
  }
  return {
    Icon: Monitor,
    gradient: 'from-[#38BDF8] via-[#0EA5E9] to-[#0284C7]',
    shadow: 'shadow-[0_8px_16px_-4px_rgba(14,165,233,0.42)]',
  };
}

function getVnGreetingAndDate(now = new Date()) {
  const vnParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: 'numeric',
    hour12: false,
  }).format(now);
  const hour = Number(vnParts) || 9;
  const greeting = hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  const weekday = now.toLocaleDateString('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' });
  const dayMonth = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
  return { greeting, dateText: `${weekday}, ${dayMonth}` };
}

function formatDayLabel(date) {
  const d = date ? new Date(date) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  const weekday = d.toLocaleDateString('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' });
  const day = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
  return `${weekday} ${day}`;
}


function shortDayLabel(dayKey) {
  const [, month, day] = String(dayKey || '').split('-');
  return day && month ? `${day}/${month}` : 'Hôm nay';
}

function formatDeadline(deadline) {
  const d = deadline ? new Date(deadline) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
}

function deadlineMs(item) {
  const t = new Date(item?.deadline || 0).getTime();
  return Number.isFinite(t) && t > 0 ? t : Number.MAX_SAFE_INTEGER;
}

function parseHmToMinutes(timeStr) {
  const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function sortMeetClasses(rows = [], clock = vnScheduleClock()) {
  return [...rows]
    .filter((m) => m?.status !== 'cancelled')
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
      let dayLabel = shortDayLabel(m.day);
      if (live) dayLabel = 'Đang diễn ra';
      else if (isToday) dayLabel = 'Hôm nay';
      return { ...m, live, nextStart, dayLabel };
    })
    .sort((a, b) => a.nextStart - b.nextStart);
}

function TaskRow({ icon: Icon, tone, title, sub, cta, onClick, freePortalUi = false }) {
  if (freePortalUi) {
    return (
      <div
        onClick={onClick}
        className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/85 backdrop-blur-md border border-slate-200/80 px-4 py-3 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.08)] hover:bg-white transition cursor-pointer"
      >
        <div className="flex min-w-[170px] flex-1 items-center gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${tone || 'bg-red-600'}`}>
            <Icon size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <span className="block truncate text-sm font-extrabold text-slate-900">{title}</span>
            {sub ? <span className="block line-clamp-2 text-xs font-medium leading-snug text-slate-500">{sub}</span> : null}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          className="dew-btn-primary ml-auto w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
        >
          <span>{cta}</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className="duo-pressable flex w-full flex-wrap items-center justify-between gap-2.5 rounded-2xl border bg-white p-3 shadow-sm transition cursor-pointer border-[#E2E8F0] hover:border-slate-300"
    >
      <div className="flex min-w-[170px] flex-1 items-center gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white ${tone}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <span className="block text-sm font-black leading-snug text-slate-900">{title}</span>
          {sub ? <span className="block text-xs leading-snug text-slate-500">{sub}</span> : null}
        </div>
      </div>
      <DuoButton
        variant="primary"
        size="sm"
        className="ml-auto w-full shrink-0 sm:w-auto"
        rightIcon={<ChevronRight size={14} aria-hidden="true" />}
        label={cta}
        onClick={(e) => {
          e?.stopPropagation?.();
          onClick();
        }}
      />
    </div>
  );
}

export default function StudentOverviewTab({
  studentData,
  enrollments = [],
  activeCourseName,
  setActiveCourseName,
  viewStudent,
  progressPct,
  myAssignments = [],
  mySchedules = [],
  studyLogs: _studyLogs = [],
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { enrolledCourses, setActiveCourseId, openAddCourse } = useActiveCourse();
  const [practice, setPractice] = useState(null);
  const [pathData, setPathData] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [meetClasses, setMeetClasses] = useState([]);
  const [pendingQuizzes, setPendingQuizzes] = useState([]);
  const [meetPlanOpen, setMeetPlanOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [shareResumeOpen, setShareResumeOpen] = useState(false);
  const [learningGoalData, setLearningGoalData] = useState(null);
  const [referralInput, setReferralInput] = useState('');
  const [referralBusy, setReferralBusy] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);
  const [referralFeedback, setReferralFeedback] = useState({ type: '', text: '' });
  const overviewStudentId = studentData?.id || studentData?._id || '';
  const [lastStudy, setLastStudy] = useState(() => readLastStudySession(overviewStudentId));
  const subCtx = useStudentSubscription();
  const portalSub = subCtx?.subscription;
  const portalSession = (() => {
    try { return JSON.parse(localStorage.getItem('student_user') || 'null'); } catch { return null; }
  })();
  const freePortalLocked = useFreePortalLock(portalSession);

  useEffect(() => {
    const refreshLastStudy = () => setLastStudy(readLastStudySession(overviewStudentId));
    refreshLastStudy();
    window.addEventListener(LAST_STUDY_UPDATED_EVENT, refreshLastStudy);
    window.addEventListener('focus', refreshLastStudy);
    return () => {
      window.removeEventListener(LAST_STUDY_UPDATED_EVENT, refreshLastStudy);
      window.removeEventListener('focus', refreshLastStudy);
    };
  }, [overviewStudentId]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const reloadMeetClasses = () => {
    meetClassApi.mine()
      .then((res) => setMeetClasses(res.data || []))
      .catch(() => setMeetClasses([]));
  };

  const meetSubInitRef = React.useRef(false);
  useEffect(() => {
    reloadMeetClasses();
    const onVisible = () => {
      if (document.visibilityState === 'visible') reloadMeetClasses();
    };
    const onUnlock = () => reloadMeetClasses();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('free-portal-unlocked', onUnlock);
    window.addEventListener('cms:subscription-updated', onUnlock);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('free-portal-unlocked', onUnlock);
      window.removeEventListener('cms:subscription-updated', onUnlock);
    };
  }, []);

  useEffect(() => {
    if (!meetSubInitRef.current) {
      meetSubInitRef.current = true;
      return;
    }
    reloadMeetClasses();
  }, [portalSub?.state, portalSub?.expiresAt, portalSub?.meetLifetime]);

  useEffect(() => {
    let cancelled = false;
    const loadQuizzes = (forceUnlocked = false) => {
      let portalSession = null;
      try {
        portalSession = JSON.parse(localStorage.getItem('student_user') || 'null');
      } catch { /* ignore */ }
      if (!forceUnlocked && isFreePortalLocked(portalSession)) return;
      api.quizzes.getStudentQuizzes()
        .then((res) => {
          if (!res?.success || cancelled) return;
          const nowMs = Date.now();
          setPendingQuizzes((res.data || []).filter((q) => {
            if (q.mySubmission) return false;
            return !q.deadline || new Date(q.deadline).getTime() > nowMs;
          }));
        })
        .catch(() => { if (!cancelled) setPendingQuizzes([]); });
    };
    loadQuizzes(false);
    const onUnlock = () => loadQuizzes(true);
    window.addEventListener('free-portal-unlocked', onUnlock);
    return () => {
      cancelled = true;
      window.removeEventListener('free-portal-unlocked', onUnlock);
    };
  }, [freePortalLocked]);

  useEffect(() => {
    const load = () => {
      dailyPracticeApi.student.overview().then(setPractice).catch(() => { });
      dailyPracticeApi.student.pathSummary()
        .then((data) => {
          setPathData(data);
          syncLastPathTopicFromServer(data?.activeTopicId);
        })
        .catch(() => { setPathData(null); });
    };
    load();
    const onFocus = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onFocus);
    const onStats = (event) => {
      const detail = event?.detail || {};
      setPractice((prev) => {
        if (!prev) return prev;
        const patch = detail.stats ? { ...detail.stats } : {};
        if (typeof detail.studyXpTotal === 'number') patch.studyXpTotal = detail.studyXpTotal;
        if (typeof detail.xpTotal === 'number') patch.xpTotal = detail.xpTotal;
        if (typeof detail.todayXp === 'number') patch.todayXp = detail.todayXp;
        if (typeof detail.streak === 'number') patch.streak = detail.streak;
        if (typeof detail.playedToday === 'boolean') patch.playedToday = detail.playedToday;
        if (Array.isArray(detail.claimedDailyQuestIds)) patch.claimedDailyQuestIds = detail.claimedDailyQuestIds;
        if (Object.keys(patch).length === 0) return prev;
        return { ...prev, stats: { ...prev.stats, ...patch } };
      });
    };
    window.addEventListener(LEARNING_GOAL_CHANGED_EVENT, load);
    window.addEventListener(DAILY_PRACTICE_STATS_EVENT, onStats);
    window.addEventListener('free-portal-unlocked', load);
    window.addEventListener('free-portal-locked', load);
    window.addEventListener('cms:subscription-updated', load);
    return () => {
      window.removeEventListener(LEARNING_GOAL_CHANGED_EVENT, load);
      window.removeEventListener(DAILY_PRACTICE_STATS_EVENT, onStats);
      window.removeEventListener('free-portal-unlocked', load);
      window.removeEventListener('free-portal-locked', load);
      window.removeEventListener('cms:subscription-updated', load);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  const ongoingSchedule = useMemo(() => {
    void nowTick;
    return (mySchedules || []).find((s) => s.status === 'scheduled' && isScheduleOngoingNow(s));
  }, [mySchedules, nowTick]);

  const nextSchedule = useMemo(() => {
    void nowTick;
    if (ongoingSchedule) return ongoingSchedule;
    return (mySchedules || [])
      .filter((s) => String(s?.status || '') === 'scheduled' && getScheduleDisplayKind(s) === 'upcoming')
      .sort((a, b) => `${normalizeScheduleDate(a.date)}-${a.startTime || ''}`.localeCompare(`${normalizeScheduleDate(b.date)}-${b.startTime || ''}`))[0] || null;
  }, [mySchedules, ongoingSchedule, nowTick]);

  const sessionRange = nextSchedule
    ? `${nextSchedule.startTime || ''}${nextSchedule.endTime ? `–${nextSchedule.endTime}` : ''}`
    : '';

  const clockForMeet = vnScheduleClock();
  const meetCardsPre = useMemo(
    () => sortMeetClasses(meetClasses, clockForMeet),
    [meetClasses, clockForMeet.day, clockForMeet.minutes],
  );

  const currentCourseName = activeCourseName || viewStudent?.course || '';

  const todayKey = clockForMeet.day;
  const todayClasses = useMemo(() => {
    const today1on1Schedules = (mySchedules || [])
      .filter((s) => s.status !== 'cancelled' && normalizeScheduleDate(s.date) === todayKey)
      .sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || '')));

    const todayMeetClasses = meetCardsPre.filter((item) => item.day === todayKey);

    const list = [];
    today1on1Schedules.forEach((s) => {
      const sDay = normalizeScheduleDate(s.date);
      const liveByClock = isMeetLiveNow({
        day: sDay,
        startTime: s.startTime,
        endTime: s.endTime,
        nowDay: todayKey,
        nowMinutes: clockForMeet.minutes,
      });
      const live = isScheduleOngoingNow(s) || (s.status !== 'cancelled' && s.status !== 'no_show' && liveByClock);
      const sTeacherId = String(s.teacherId?._id || s.teacherId?.id || s.teacherId || '');
      const sEnrollmentId = String(s.enrollmentId?._id || s.enrollmentId?.id || s.enrollmentId || '').trim();
      const sCourse = normalizeCourseName(s.course || s.courseName || '');
      const nonCancelledEnrollments = (enrollments || []).filter(
        (e) => !['cancelled', 'refunded'].includes(String(e?.status || '').toLowerCase()),
      );
      const matchedEnrollment = (sEnrollmentId && (enrollments || []).find((e) => (
        String(e?._id || e?.id || e?.enrollmentId || '').trim() === sEnrollmentId
      )))
        || (sTeacherId && sCourse && nonCancelledEnrollments.find((e) => (
          String(e?.teacherId?._id || e?.teacherId?.id || e?.teacherId || '') === sTeacherId
          && normalizeCourseName(e?.courseName || e?.name || '') === sCourse
        )))
        || (sCourse && nonCancelledEnrollments.find((e) => (
          normalizeCourseName(e?.courseName || e?.name || '') === sCourse
        )))
        || (sTeacherId && !sCourse && nonCancelledEnrollments.find((e) => (
          String(e?.teacherId?._id || e?.teacherId?.id || e?.teacherId || '') === sTeacherId
        )))
        || null;
      const hasStructuredEnrollments = (enrollments || []).length > 0;
      const matchedIsCancelled = matchedEnrollment
        && ['cancelled', 'refunded'].includes(String(matchedEnrollment.status || '').toLowerCase());
      const allowRootFallback = !hasStructuredEnrollments
        || (matchedEnrollment && !matchedIsCancelled && (Boolean(matchedEnrollment.isPrimary) || enrollments.length === 1));
      const enrollmentLink = matchedEnrollment && !matchedIsCancelled
        ? String(matchedEnrollment.linkHoc || '').trim()
        : '';
      const rootFallbackLink = allowRootFallback
        ? String(
          viewStudent?.linkHoc
          || viewStudent?.joinClassUrl
          || viewStudent?.online_meeting_url
          || studentData?.linkHoc
          || studentData?.online_meeting_url
          || '',
        ).trim()
        : '';
      const rawMeetLink = String(
        s.linkHoc
        || s.meetingUrl
        || enrollmentLink
        || rootFallbackLink
        || '',
      ).trim();
      const meetLink = rawMeetLink && !/^https?:\/\//i.test(rawMeetLink)
        ? `https://${rawMeetLink}`
        : rawMeetLink;
      const joinable = live || isScheduleOngoingNow(s);
      const ended = isMeetEnded({
        day: sDay,
        endTime: s.endTime,
        nowDay: todayKey,
        nowMinutes: clockForMeet.minutes,
      });
      list.push({
        id: s._id || s.id || `1on1-${s.date}-${s.startTime}`,
        title: s.title || s.subject || s.content || s.course || s.courseName || currentCourseName || 'Buổi học 1 kèm 1',
        time: s.startTime && s.endTime ? `${s.startTime} – ${s.endTime}` : (s.startTime || 'Trong ngày'),
        dateLabel: shortDayLabel(sDay) || 'Hôm nay',
        meetLink,
        live: live && !ended,
        joinable: joinable && !ended,
        ended,
        waitLabel: s.startTime ? `Vào lúc ${s.startTime}` : '',
        teacher: s.teacherName || s.teacher || viewStudent?.teacher || '',
      });
    });
    todayMeetClasses.forEach((m) => {
      const joinable = isMeetLiveNow({
        day: m.day,
        startTime: m.startTime,
        endTime: m.endTime,
        nowDay: todayKey,
        nowMinutes: clockForMeet.minutes,
      });
      const ended = isMeetEnded({
        day: m.day,
        endTime: m.endTime,
        nowDay: todayKey,
        nowMinutes: clockForMeet.minutes,
      });
      list.push({
        id: m.id || `meet-${m.day}-${m.startTime}`,
        title: meetLessonName(m),
        time: m.startTime && m.endTime ? `${m.startTime} – ${m.endTime}` : (m.slotLabel || 'Trong ngày'),
        dateLabel: shortDayLabel(m.day),
        meetLink: String(m.linkHoc || '').trim(),
        live: m.live && !ended,
        joinable: joinable && !ended,
        ended,
        waitLabel: m.startTime ? `Vào lúc ${m.startTime}` : 'Chưa đến giờ vào lớp',
        teacher: m.teacherName || m.teacher || '',
      });
    });
    return list.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0));
  }, [mySchedules, meetCardsPre, todayKey, currentCourseName, viewStudent, enrollments, studentData?.linkHoc, studentData?.online_meeting_url, clockForMeet.minutes, nowTick]);

  const nextLessons = useMemo(() => {
    const rows = [];
    meetCardsPre.forEach((item) => {
      if (!item.day || item.day <= todayKey || item.status === 'cancelled') return;
      rows.push({
        sort: `${item.day} ${item.startTime || ''}`,
        name: meetLessonName(item),
        meta: `${item.startTime || ''}–${item.endTime || ''} (${formatDayLabel(item.day)})`,
        teacher: item.teacherName || item.teacher || '',
      });
    });
    (mySchedules || []).forEach((item) => {
      if (item.status === 'cancelled') return;
      const day = normalizeScheduleDate(item.date);
      if (!day || day <= todayKey) return;
      rows.push({
        sort: `${day} ${item.startTime || ''}`,
        name: item.course || item.title || item.subject || item.content || item.courseName || currentCourseName || 'Buổi học',
        meta: `${item.startTime || ''}${item.endTime ? `–${item.endTime}` : ''} (${formatDayLabel(item.date)})`,
        teacher: item.teacherName || item.teacher || '',
      });
    });
    rows.sort((a, b) => a.sort.localeCompare(b.sort));
    return rows;
  }, [meetCardsPre, mySchedules, todayKey, currentCourseName]);

  const coursePickerItems = useMemo(() => {
    return (enrollments || []).map((c, index) => {
      const name = c.courseName || c.name || `Khóa học ${index + 1}`;
      const d = Number(c.completedSessions) || 0;
      const t = Number(c.totalSessions) > 0 ? Number(c.totalSessions) : 12;
      const p = t ? Math.min(100, Math.round((d / t) * 100)) : 0;
      return {
        key: c.enrollmentId || c.id || name,
        name,
        teacherName: c.teacherName || c.teacher,
        done: d,
        total: t,
        unit: 'buổi',
        pct: p,
        completed: t > 0 && d >= t,
      };
    });
  }, [enrollments]);

  const activeCourseStats = coursePickerItems.find((item) => item.name === currentCourseName) || coursePickerItems[0] || null;
  const done = activeCourseStats ? activeCourseStats.done : (Number(viewStudent?.completedSessions) || 0);
  const total = activeCourseStats
    ? activeCourseStats.total
    : (Number(viewStudent?.totalSessions) > 0 ? Number(viewStudent.totalSessions) : 12);
  const unit = 'buổi';
  const pct = activeCourseStats
    ? activeCourseStats.pct
    : (Number(progressPct) || (total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0));
  const freePortalCourse = isFreePortalCourseName(currentCourseName);
  const freePortalUi = Boolean(
    portalSession?.freePortal === true
    || viewStudent?.freePortal === true
    || studentData?.freePortal === true
    || isFreePortalCourseName(currentCourseName)
    || isFreePortalCourseName(portalSession?.course)
    || isFreePortalCourseName(viewStudent?.course)
    || isFreePortalSelfRegistrationStudent({
      ...(portalSession || {}),
      role: 'student',
      course: currentCourseName || portalSession?.course,
      enrollments,
      courses: viewStudent?.courses,
    })
    || (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'))
  );
  const accentIconClass = 'text-slate-600';
  const freePortalAccount = freePortalUi;
  const practiceLocked = portalSub?.state === 'expired' && !freePortalAccount;

  useEffect(() => {
    const loadGoal = () => {
      lessonPracticeApi.student.learningGoal()
        .then((res) => setLearningGoalData(res?.data || null))
        .catch(() => { });
    };
    loadGoal();
    const onChanged = (event) => {
      if (event.detail) setLearningGoalData(event.detail);
      else loadGoal();
    };
    const onMinute = (event) => {
      const todayMinutes = event.detail?.todayMinutes;
      if (typeof todayMinutes !== 'number') return;
      setLearningGoalData((prev) => {
        if (!prev?.progress) return prev;
        const delta = Math.max(0, todayMinutes - (prev.progress.todayMinutes || 0));
        return {
          ...prev,
          progress: {
            ...prev.progress,
            todayMinutes,
            periodMinutes: (prev.progress.periodMinutes || 0) + delta,
          },
        };
      });
    };
    window.addEventListener(LEARNING_GOAL_CHANGED_EVENT, onChanged);
    window.addEventListener(STUDY_MINUTE_EVENT, onMinute);
    return () => {
      window.removeEventListener(LEARNING_GOAL_CHANGED_EVENT, onChanged);
      window.removeEventListener(STUDY_MINUTE_EVENT, onMinute);
    };
  }, [overviewStudentId]);

  const meetAccess = hasMeetAccessClient(portalSub);
  const meetScheduleEmptyMode = freePortalAccount
    ? (portalSub?.state === 'expired'
      ? 'renew'
      : !meetAccess
        ? 'purchase'
        : 'default')
    : 'default';
  const canOpenScheduleTab = meetScheduleEmptyMode === 'default' && (!freePortalAccount || meetAccess);

  const practiceStats = practice?.stats;
  const dewStudyXp = Number(practiceStats?.studyXpTotal ?? practiceStats?.xpTotal ?? 0);
  const goalObj = learningGoalData?.goal || null;
  const goalProgress = learningGoalData?.progress || {};
  const todayGoalMin = Number(goalProgress?.todayMinutes ?? practiceStats?.todayMinutes ?? 0);
  const dailyTargetMin = Number(goalProgress?.dailyTargetMinutes || (goalObj?.hoursPerDay ? goalObj.hoursPerDay * 60 : 60));
  const todayGoalPct = dailyTargetMin > 0 ? Math.min(100, Math.round((todayGoalMin / dailyTargetMin) * 100)) : 0;
  const daysLeft = Number(goalProgress?.daysLeft ?? 0);
  const vnGreeting = getVnGreetingAndDate(new Date(nowTick));
  const referralInfo = practice?.referral || practiceStats?.referral || null;
  const formatShortReferralVnd = (amount) => {
    const val = Math.max(0, Math.round(Number(amount) || 0));
    if (val === 0) return '0đ';
    if (val >= 1000 && val % 1000 === 0) return `${val / 1000}K`;
    return `${val.toLocaleString('vi-VN')}đ`;
  };
  const referralDiscountVnd = Math.max(0, Math.round(Number(referralInfo?.discountAmountVnd ?? 50000)));
  const referralReferrerVnd = Math.max(0, Math.round(Number(referralInfo?.referrerRewardVnd ?? 50000)));
  const referralAvailableVnd = Math.max(0, Math.round(Number(referralInfo?.availableDiscountVnd || 0)));
  const referralShortDiscount = formatShortReferralVnd(referralDiscountVnd);
  const referralShortReferrer = formatShortReferralVnd(referralReferrerVnd);
  const handleCopyReferral = async () => {
    if (!referralInfo?.code) return;
    try {
      await navigator.clipboard?.writeText(referralInfo.code);
      setReferralCopied(true);
      toast.success('Đã sao chép mã giới thiệu!');
      setTimeout(() => setReferralCopied(false), 2000);
    } catch {
      setReferralFeedback({ type: 'error', text: `Mã của bạn là ${referralInfo.code}` });
    }
  };
  const handleRedeemReferral = async (e) => {
    e.preventDefault();
    const cleaned = String(referralInput || '').trim();
    if (!cleaned || referralBusy) return;
    setReferralBusy(true);
    setReferralFeedback({ type: '', text: '' });
    try {
      const data = await dailyPracticeApi.student.redeemReferral(cleaned);
      setReferralInput('');
      const gained = Math.max(0, Math.round(Number(data?.discountAmountVnd ?? referralDiscountVnd)));
      setReferralFeedback({
        type: 'success',
        text: gained > 0
          ? `Đã áp mã từ ${data.referrerName}! Bạn nhận ngay ưu đãi giảm ${gained.toLocaleString('vi-VN')}đ khi đăng ký khóa học.`
          : `Đã áp dụng mã giới thiệu từ ${data.referrerName}!`,
      });
      dailyPracticeApi.student.overview().then(setPractice).catch(() => { });
    } catch (err) {
      setReferralFeedback({ type: 'error', text: err.message || 'Không thể áp dụng mã giới thiệu' });
    } finally {
      setReferralBusy(false);
    }
  };
  const pathTopic = useMemo(
    () => pickActivePathTopic(pathData, '', resolveSavedPathTopicId(undefined, pathData?.activeTopicId)),
    [pathData],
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
  const avgCourseProgress = enrolledCourses.length
    ? Math.round(enrolledCourses.reduce((sum, c) => sum + (Number(c.progress) || 0), 0) / enrolledCourses.length)
    : 0;

  const effectiveLastStudy = useMemo(() => {
    if (lastStudy) return lastStudy;
    if (!practiceLocked && (pathTopic || activePathUnit)) {
      const topicName = pathTopic?.topic?.name || 'Lộ trình GiaSuTinHoc24h';
      const lessonTitle = pathTopic?.next?.unitTitle || activePathUnit?.title || topicName;
      const stepLabel = pathTopic?.next?.stepLabel
        ? `${pathTopicNextLinePrefix(pathTopic)} · ${pathTopic.next.stepLabel}`
        : `Chủ đề ${activePathUnit?.index || 1}`;
      return {
        kind: 'daily_practice',
        courseTitle: topicName,
        lessonTitle,
        sectionLabel: stepLabel,
        atSec: 0,
        progressPct: heroProgress,
        href: '/student/daily-practice',
        updatedAt: 0,
      };
    }
    return null;
  }, [lastStudy, practiceLocked, pathTopic, activePathUnit, heroProgress]);

  const activeResumeCertReady = Boolean(
    effectiveLastStudy
    && (effectiveLastStudy.kind === 'daily_practice'
      ? Boolean(pathTopic?.totalUnits && (pathTopic.completedUnits || 0) >= pathTopic.totalUnits)
      : Number(effectiveLastStudy.progressPct) >= 100),
  );
  const resumeKindLabel = effectiveLastStudy?.kind === 'lesson_practice'
    ? 'Bài giảng thực hành'
    : effectiveLastStudy?.kind === 'daily_practice'
      ? (freePortalUi ? 'Lộ trình GiaSuTinHoc24h' : 'Tự luyện thêm')
      : 'Video khóa học';

  const liveMeet = meetCardsPre.find((item) => item.live);
  const nextMeet = meetCardsPre[0] || null;
  const isLiveSchedule = Boolean(ongoingSchedule);
  const isLiveMeet = Boolean(liveMeet);
  const heroChips = useMemo(() => {
    if (isLiveSchedule) {
      return [{ tone: 'live', label: `Đang học · Ca ${sessionRange}` }];
    }
    if (isLiveMeet && liveMeet) {
      return [{ tone: 'live', label: `Đang diễn ra · Meet ${meetLessonName(liveMeet)} ${liveMeet.startTime || ''}–${liveMeet.endTime || ''}` }];
    }
    const chips = [];
    if (nextSchedule) {
      chips.push({ icon: Calendar, label: `Buổi tới: Ca ${sessionRange} · ${formatDayLabel(nextSchedule.date)}` });
    }
    if (nextMeet) {
      chips.push({
        icon: Video,
        label: `Meet · ${meetLessonName(nextMeet)} · ${nextMeet.startTime || ''}–${nextMeet.endTime || ''} · ${nextMeet.dayLabel || formatDayLabel(nextMeet.day)}`,
      });
    }
    return chips;
  }, [isLiveSchedule, sessionRange, isLiveMeet, liveMeet, nextSchedule, nextMeet]);

  const pendingHomework = useMemo(
    () => (myAssignments || []).filter((a) => !a.mySubmission).sort((a, b) => deadlineMs(a) - deadlineMs(b)),
    [myAssignments],
  );
  const nearestQuiz = [...pendingQuizzes].sort((a, b) => deadlineMs(a) - deadlineMs(b))[0];
  const tasks = [];
  if (pendingHomework.length) {
    const first = pendingHomework[0];
    const firstId = first._id || first.id;
    tasks.push({
      key: 'hw',
      icon: ClipboardList,
      tone: freePortalUi ? 'bg-amber-500' : 'bg-gradient-to-b from-orange-400 to-orange-600',
      title: `Bài tập cần nộp (${pendingHomework.length})`,
      sub: `${first.title || 'Bài tập'}${first.deadline ? ` · hạn ${formatDeadline(first.deadline)}` : ''}`,
      cta: 'Nộp bài',
      onClick: () => navigate(`/student#materials-assignments${firstId ? `?assignmentId=${firstId}` : ''}`),
    });
  }
  if (pendingQuizzes.length) {
    tasks.push({
      key: 'quiz',
      icon: Trophy,
      tone: freePortalUi ? 'bg-indigo-600' : 'bg-gradient-to-b from-indigo-500 to-indigo-700',
      title: `Trắc nghiệm chưa làm (${pendingQuizzes.length})`,
      sub: `${nearestQuiz?.title || 'Bài trắc nghiệm'}${nearestQuiz?.deadline ? ` · hạn ${formatDeadline(nearestQuiz.deadline)}` : ''}`,
      cta: 'Làm bài',
      onClick: () => navigate('/student/exam'),
    });
  }
  if (practiceStats && !practiceStats.playedToday) {
    const lost = practiceStats.streakState === 'lost';
    const atRisk = practiceStats.streakState === 'at_risk' && practiceStats.streak > 0;
    tasks.push({
      key: 'practice',
      icon: lost ? Gamepad2 : Flame,
      tone: lost
        ? 'bg-slate-600'
        : 'bg-orange-500',
      title: freePortalUi
        ? (atRisk ? `Duy trì chuỗi ${practiceStats.streak} ngày` : lost ? 'Luyện tập để lấy lại chuỗi' : 'Luyện tập')
        : (atRisk ? `Giữ chuỗi ${practiceStats.streak} ngày` : lost ? 'Lấy lại chuỗi luyện tập' : 'Luyện tập'),
      sub: freePortalUi
        ? (atRisk ? 'Luyện tập hôm nay để giữ vững chuỗi học' : 'Khoảng 5 phút mỗi ngày để củng cố kiến thức')
        : (atRisk ? 'Chuỗi về 0 lúc nửa đêm nếu chưa luyện' : '10 câu · khoảng 5 phút'),
      cta: 'Làm ngay',
      onClick: () => navigate('/student/daily-practice'),
    });
  }

  const todayTasksSection = (
    <section className={freePortalUi
      ? `dew-app-card dew-app-card--emerald flex min-w-0 flex-col gap-3 ${tasks.length ? 'p-5' : 'p-4'}`
      : 'flex min-w-0 flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm'}
    >
      <h3 className={`flex items-center gap-2 ${freePortalUi ? 'text-[15px] font-extrabold text-slate-900' : 'text-base font-black text-slate-900'}`}>
        <CheckCircle2 size={18} className={accentIconClass} aria-hidden="true" /> Việc cần làm hôm nay
      </h3>
      {tasks.length ? (
        <div className="flex flex-col gap-2.5">
          {tasks.map(({ key, ...task }) => <TaskRow key={key} freePortalUi={freePortalUi} {...task} />)}
        </div>
      ) : (
        <div className={`flex items-center gap-3 rounded-2xl px-4 ${freePortalUi ? 'py-2.5 bg-emerald-50/80 border border-emerald-100' : 'py-3 bg-emerald-50'}`}>
          <CheckCircle2 size={26} className="shrink-0 text-emerald-500" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-black text-emerald-700">Hôm nay bạn đã hoàn thành hết việc!</p>
            <p className="text-xs text-emerald-600">Không còn bài tập, trắc nghiệm hay lượt luyện tập nào đang chờ.</p>
          </div>
        </div>
      )}
    </section>
  );

  const handleOpenLastStudy = () => {
    if (!effectiveLastStudy?.href) return;
    const [pathname, hash] = String(effectiveLastStudy.href || '').split('#');
    if (hash) {
      navigate({ pathname: pathname || '/student', hash });
      window.location.hash = hash;
    } else {
      navigate(effectiveLastStudy.href);
    }
  };

  const hasLiveTodayClass = todayClasses.some((c) => c.live);
  const rawResumeTitle = effectiveLastStudy?.lessonTitle || effectiveLastStudy?.unitTitle || effectiveLastStudy?.courseTitle || '';
  const resumeTitle = !freePortalUi && (!rawResumeTitle || rawResumeTitle === 'Học bài' || rawResumeTitle === 'Lộ trình DewSkill')
    ? (effectiveLastStudy?.unitTitle || (effectiveLastStudy?.courseTitle && effectiveLastStudy.courseTitle !== 'Lộ trình DewSkill' ? effectiveLastStudy.courseTitle : currentCourseName) || 'Bài tự luyện tiếp theo')
    : (rawResumeTitle || 'Tiếp tục bài học');
  const rawResumeSubtitle = [effectiveLastStudy?.courseTitle || effectiveLastStudy?.subjectName, effectiveLastStudy?.sectionLabel]
    .filter((part) => Boolean(part) && (freePortalUi || part !== 'Lộ trình DewSkill'))
    .join(' · ');
  const resumeSubtitle = !freePortalUi && currentCourseName && rawResumeSubtitle && !rawResumeSubtitle.includes(currentCourseName)
    ? `${currentCourseName} · ${rawResumeSubtitle}`
    : (rawResumeSubtitle || 'Quay lại đúng vị trí bạn đang học dở');

  const todayScheduleSection = (
    <section className={freePortalUi
      ? 'dew-app-card flex min-w-0 flex-col gap-3.5 p-5'
      : 'flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm'}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className={`flex items-center gap-2 ${freePortalUi ? 'text-[15px] font-extrabold text-slate-900' : 'text-base font-black text-slate-900'}`}>
          <Calendar size={18} className={accentIconClass} aria-hidden="true" /> Lịch học hôm nay
        </h3>
        {canOpenScheduleTab && (freePortalUi || todayClasses.length > 0) ? (
          <button
            type="button"
            onClick={() => navigate('/student#schedule')}
            className="text-xs font-bold text-slate-700 hover:text-red-600 hover:underline whitespace-nowrap cursor-pointer"
          >
            Xem lịch ›
          </button>
        ) : null}
      </div>

      {todayClasses.length > 0 ? (
        <div className="space-y-2.5">
          {todayClasses.map((item) => (
            <div
              key={item.id}
              className={`flex flex-row items-center justify-between gap-2.5 rounded-[16px] border-[1.5px] p-3 transition-all ${item.live ? 'border-slate-300 bg-white shadow-xs' : 'border-[#E2E8F0] bg-[#F8FAFC]'
                }`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  {item.live ? (
                    <span className="shrink-0 rounded-[6px] bg-red-600 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-white uppercase">
                      ĐANG DIỄN RA
                    </span>
                  ) : null}
                  <p className="truncate text-[14px] font-extrabold text-[#1E293B]">{item.title}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[12px] font-semibold text-[#64748B]">
                  <Clock size={13} className="shrink-0 text-[#64748B]" aria-hidden="true" />
                  <span>{item.time}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span>{item.dateLabel}</span>
                  {item.teacher ? (
                    <>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="font-bold text-red-700">GV: {item.teacher}</span>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="shrink-0">
                {item.ended ? (
                  <DuoButton
                    variant="secondary"
                    size="sm"
                    disabled
                    label="Đã kết thúc"
                  />
                ) : item.meetLink && item.joinable ? (
                  <DuoButton
                    variant="danger"
                    className="duo-btn--meet-live"
                    size="sm"
                    icon={<Video size={14} color="#FFFFFF" aria-hidden="true" />}
                    rightIcon={<ExternalLink size={12} color="#FFFFFF" aria-hidden="true" />}
                    label="Vào học"
                    onClick={() => window.open(item.meetLink, '_blank', 'noopener,noreferrer')}
                  />
                ) : !item.joinable ? (
                  <DuoButton
                    variant="secondary"
                    size="sm"
                    disabled
                    icon={<Video size={14} color="#94A3B8" aria-hidden="true" />}
                    label="Vào học"
                    title={item.waitLabel || 'Chưa đến giờ vào lớp'}
                  />
                ) : (
                  <span className="inline-flex items-center rounded-[10px] bg-[#F1F5F9] px-2.5 py-1.5 text-[11px] font-bold text-[#94A3B8]">
                    Chưa có link
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <MeetScheduleEmptyState
          mode={meetScheduleEmptyMode}
          freePortalUi={freePortalUi}
          nextSchedule={nextLessons.length ? null : nextSchedule}
          sessionRange={sessionRange}
          formatDayLabel={formatDayLabel}
          nextMeet={nextLessons.length ? null : meetCardsPre[0]}
          onViewSchedule={canOpenScheduleTab ? () => navigate('/student#schedule') : undefined}
          onPurchaseMeet={() => navigate('/student/courses')}
          onRenewMeet={() => subCtx?.openRenew?.()}
        />
      )}
      {nextLessons.length > 0 ? (
        <div className="border-t border-slate-100 pt-2.5">
          <p className="text-xs font-black text-slate-500">Lịch học tiếp theo</p>
          <ul className="mt-1.5 space-y-1">
            {nextLessons.map((item) => (
              <li key={`${item.sort}-${item.name}`} className="flex items-start gap-2 text-xs font-medium text-slate-500">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700">
                  <Clock size={10} strokeWidth={2.4} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <strong className="font-black text-slate-800">{item.name}</strong>
                  {' · '}
                  {item.meta}
                  {item.teacher ? ` · GV: ${item.teacher}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );

  const centerCourseSection = !freePortalCourse && Boolean(currentCourseName) ? (
    <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
          <BookOpen size={18} className={accentIconClass} aria-hidden="true" /> Khóa học của tôi
        </h3>
      </div>

      {coursePickerItems.length > 1 ? (
        <CompactCoursePicker
          aria-label="Chọn khóa học"
          items={coursePickerItems}
          activeCourseName={currentCourseName}
          onChange={setActiveCourseName}
          showProgress={false}
        />
      ) : null}

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          {coursePickerItems.length <= 1 ? (
            <p className="line-clamp-2 text-base font-black text-slate-800">{currentCourseName || 'Chưa có khóa học'}</p>
          ) : (
            <span />
          )}
          <span className="shrink-0 text-xs font-black text-red-600 tabular-nums">{pct}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${pct >= 100 ? 'bg-emerald-600' : 'bg-red-600'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-slate-600">
            <span>Đã học <span className="text-slate-900">{done}/{total}</span> {unit}</span>
            {viewStudent?.teacher && (
              <span className="truncate">GV: {viewStudent.teacher}</span>
            )}
          </div>
          <DuoButton
            variant={hasLiveTodayClass ? 'secondary' : 'primary'}
            size="md"
            className="w-full sm:w-auto sm:min-w-[148px] shrink-0"
            icon={<Video size={16} color={hasLiveTodayClass ? '#0F172A' : '#FFFFFF'} aria-hidden="true" />}
            label="Vào bài học"
            onClick={() => navigate('/student/daily-practice')}
          />
        </div>
      </div>
    </section>
  ) : null;

  const resumeOneTapCard = effectiveLastStudy ? (
    <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-slate-700 uppercase">
            <Zap size={11} aria-hidden="true" /> Học tiếp 1 chạm
          </span>
          <span className="text-[11px] font-bold text-slate-600">
            {resumeKindLabel}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-slate-500">
          {effectiveLastStudy.updatedAt > 0
            ? formatResumeTimeAgo(effectiveLastStudy.updatedAt)
            : 'Lộ trình hiện tại'}
        </span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate text-[15px] font-black text-slate-900">
            {resumeTitle}
          </h3>
          <p className="truncate text-xs font-semibold text-slate-600">
            {resumeSubtitle}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {effectiveLastStudy.atSec > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-900 tabular-nums">
                <Clock size={11} aria-hidden="true" />
                Đang xem tại {formatLmsTimestamp(effectiveLastStudy.atSec)}
              </span>
            ) : null}
            {effectiveLastStudy.progressPct != null ? (
              <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                {effectiveLastStudy.progressPct}% hoàn thành
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <DuoButton
            variant={hasLiveTodayClass ? 'secondary' : 'primary'}
            size="sm"
            className="w-full shrink-0 sm:w-auto"
            icon={<PlayCircle size={15} color={hasLiveTodayClass ? '#0F172A' : '#FFFFFF'} aria-hidden="true" />}
            rightIcon={<ChevronRight size={14} color={hasLiveTodayClass ? '#0F172A' : '#FFFFFF'} aria-hidden="true" />}
            label="Học tiếp ngay"
            onClick={handleOpenLastStudy}
          />
        </div>
      </div>
    </section>
  ) : null;

  const previewHoliday = resolvePreviewHolidayFromSearch(location?.search || '');
  const seasonalTheme = useSeasonalBannerTheme({
    previewHoliday,
    isGiaSuTinHoc24h: freePortalUi,
    role: 'student',
  });
  const mobileArtworkSrc = resolveMediaUrl(seasonalTheme.customImageUrl)
    || seasonalTheme.customImageUrl
    || seasonalTheme.mascotImage;

  const nextChip = heroChips[0] || null;

  const overviewHeroMetrics = freePortalUi ? [
    {
      key: 'courses',
      label: 'Khóa học',
      value: `${enrolledCourses.length}`,
      icon: BookOpen,
      iconWrapClass: 'bg-slate-100 text-slate-700',
      valueClass: 'text-slate-900',
      title: 'Số khóa học hiện có của bạn',
      onClick: () => navigate('/student/courses'),
    },
    {
      key: 'progress',
      label: 'Tiến độ',
      value: `${avgCourseProgress}%`,
      icon: TrendingUp,
      iconWrapClass: 'bg-slate-100 text-slate-700',
      valueClass: 'text-slate-900',
      title: 'Tiến độ trung bình các khóa học',
    },
    {
      key: 'streak',
      label: 'Chuỗi học',
      value: `${practiceStats?.streak ?? 0} ngày`,
      icon: Flame,
      iconWrapClass: 'bg-orange-50 text-orange-500',
      valueClass: 'text-orange-600',
      title: 'Chuỗi ngày học liên tiếp',
    },
    {
      key: 'xp',
      label: 'XP Học tập',
      value: `${dewStudyXp.toLocaleString('vi-VN')} XP`,
      icon: Zap,
      iconWrapClass: 'bg-amber-50 text-amber-500',
      valueClass: 'text-red-700',
      title: 'Mở Cửa hàng Đổi XP',
      onClick: () => navigate('/student/xp-shop'),
    },
  ] : [
    {
      key: 'courses',
      label: 'Khóa học',
      value: `${Math.max(coursePickerItems.length, currentCourseName ? 1 : 0)}`,
      icon: BookOpen,
      iconWrapClass: 'bg-slate-100 text-slate-700',
      valueClass: 'text-slate-900',
      title: 'Số khóa học Trung tâm đang theo học',
    },
    {
      key: 'sessions',
      label: 'Buổi học',
      value: `${done}/${total || 0}`,
      icon: Calendar,
      iconWrapClass: 'bg-slate-100 text-slate-700',
      valueClass: 'text-slate-900',
      title: `Tiến độ buổi học khóa đang xem (${pct}%)`,
    },
    {
      key: 'streak',
      label: 'Chuỗi học',
      value: `${practiceStats?.streak ?? 0} ngày`,
      icon: Flame,
      iconWrapClass: 'bg-orange-50 text-orange-500',
      valueClass: 'text-orange-600',
      title: 'Chuỗi ngày học liên tiếp',
    },
    {
      key: 'xp',
      label: 'XP Học tập',
      value: `${dewStudyXp.toLocaleString('vi-VN')} XP`,
      icon: Zap,
      iconWrapClass: 'bg-amber-50 text-amber-500',
      valueClass: 'text-red-700',
      title: 'XP tích lũy luyện tập',
    },
  ];

  const overviewQuickAction = freePortalUi ? {
    label: 'Học tiếp ngay',
    onClick: () => {
      if (effectiveLastStudy?.href) handleOpenLastStudy();
      else navigate('/student/daily-practice');
    },
  } : {
    label: 'Vào bài học',
    onClick: () => navigate('/student/daily-practice'),
  };

  const referralSection = freePortalUi && referralInfo && referralInfo.enabled !== false ? (
    <section className="dew-app-card flex min-w-0 flex-col gap-3 p-4 md:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[15px] font-extrabold text-slate-900">
            <Gift size={18} className="shrink-0 text-amber-500" aria-hidden="true" />
            {referralDiscountVnd > 0
              ? `Giới thiệu bạn bè · Giảm ${referralShortDiscount}`
              : 'Giới thiệu bạn bè'}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {referralDiscountVnd > 0 ? (
              <>
                Giảm ngay{' '}
                <span className="font-extrabold text-slate-900">
                  {referralDiscountVnd.toLocaleString('vi-VN')}đ
                </span>{' '}
                khi được giới thiệu
                {referralReferrerVnd > 0 ? ` · Người giới thiệu nhận giảm ${referralShortReferrer}` : ''}
                {Number(referralInfo.minOrderAmountVnd) > 0
                  ? ` (khóa từ ${formatShortReferralVnd(referralInfo.minOrderAmountVnd)})`
                  : ''}.
              </>
            ) : (
              'Chia sẻ mã để giới thiệu bạn bè cùng học tại GiaSuTinHoc24h.'
            )}
          </p>
        </div>
        {(referralAvailableVnd > 0 || referralInfo.referralCount > 0) ? (
          <span className="shrink-0 rounded-full bg-amber-100/90 border border-amber-200/70 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-800">
            {referralAvailableVnd > 0
              ? `Đang có -${referralAvailableVnd.toLocaleString('vi-VN')}đ`
              : `${referralInfo.referralCount} bạn`}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch min-w-0">
        <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-white/90 border border-slate-200/70 px-3.5 py-2.5">
          <p className="min-w-0 truncate text-xs text-slate-500 font-semibold">
            MÃ CỦA BẠN:{' '}
            <span className="font-mono text-sm font-bold tracking-wide text-slate-900">{referralInfo.code}</span>
          </p>
          <button
            type="button"
            onClick={handleCopyReferral}
            className="dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <Copy size={13} aria-hidden="true" />
            {referralCopied ? 'Đã sao chép' : 'Sao chép'}
          </button>
        </div>

        {referralInfo.redeemed ? (
          <p className="flex min-w-0 items-center rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700">
            ✓ Đã áp dụng mã giới thiệu {referralInfo.referredByCode || ''}
            {referralAvailableVnd > 0
              ? ` · Còn ưu đãi giảm ${referralAvailableVnd.toLocaleString('vi-VN')}đ.`
              : '.'}
          </p>
        ) : (
          <form onSubmit={handleRedeemReferral} className="flex min-w-0 items-center gap-2">
            <input
              type="text"
              value={referralInput}
              onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
              placeholder="Nhập mã bạn bè..."
              maxLength={32}
              className="min-w-0 flex-1 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-bold uppercase text-slate-800 placeholder:normal-case placeholder:font-medium placeholder:text-slate-400 focus:border-red-500 focus:ring-2 focus:ring-red-500/15"
            />
            <button
              type="submit"
              disabled={referralBusy || !referralInput.trim()}
              className="dew-btn-primary shrink-0 px-3.5 py-2 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
            >
              {referralBusy
                ? 'Đang gửi...'
                : referralDiscountVnd > 0
                  ? `Nhận giảm ${referralShortDiscount}`
                  : 'Áp dụng'}
            </button>
          </form>
        )}
      </div>

      {referralFeedback.text ? (
        <p
          className={`rounded-2xl px-3.5 py-2 text-xs font-semibold ${referralFeedback.type === 'success'
            ? 'bg-slate-100 text-slate-800'
            : 'bg-rose-50 text-rose-700'
            }`}
        >
          {referralFeedback.text}
        </p>
      ) : null}
    </section>
  ) : null;

  return (
    <div className="cms-sd cms-sd-stack min-w-0 lg:!gap-6 lg:mb-0 th-dashboard-overview th-dashboard-overview--student">
      <header className="hidden lg:flex flex-col gap-3 cms-sd-page !py-0 min-w-0">
        <WelcomeHero
          role="student"
          name={studentData?.name}
          chips={heroChips}
          showJoin={false}
          accent={freePortalAccount ? 'emerald' : 'brand'}
          overviewMetrics={overviewHeroMetrics}
          quickAction={overviewQuickAction}
        />
        <DashboardAdBannerCarousel role="student" isGiaSuTinHoc24h={freePortalUi} />
      </header>

      <div className="lg:hidden pt-1 space-y-3.5 min-w-0">
        {/* 1. Banner Chào mừng Mobile (đồng bộ nền trắng sạch như Desktop cho cả Trung tâm & GiaSuTinHoc24h) */}
        <section
          data-seasonal-holiday={seasonalTheme.id}
          style={{
            background: seasonalTheme.isHoliday
              ? seasonalTheme.bgGradient
              : 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
            borderColor: seasonalTheme.isHoliday ? seasonalTheme.borderColor : 'rgba(226, 232, 240, 0.92)',
          }}
          className="relative !overflow-visible rounded-[22px] p-4 shadow-[0_8px_22px_-12px_rgba(15,23,42,0.12)] border text-slate-900"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]" aria-hidden="true">
            <SeasonalBannerDecor
              patternType={seasonalTheme.patternType}
              ringColor={seasonalTheme.ringColor}
              ringFill={seasonalTheme.ringFill}
              compact
            />
          </div>

          <div className="relative z-20 flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              {seasonalTheme.isHoliday ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    style={seasonalTheme.id === 'noel'
                      ? { backgroundColor: '#C62828', color: '#FFFFFF', borderColor: '#C62828' }
                      : {
                        background: seasonalTheme.holidayPillBg || seasonalTheme.badgeBg,
                        color: seasonalTheme.holidayPillTextColor || seasonalTheme.badgeTextColor,
                        borderColor: seasonalTheme.holidayPillBorder || seasonalTheme.badgeBorder,
                      }}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold truncate"
                  >
                    {seasonalTheme.holidayPillEmoji ? <span aria-hidden="true">{seasonalTheme.holidayPillEmoji}</span> : null}
                    <span>{seasonalTheme.holidayPillText || seasonalTheme.badgeText}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums text-amber-800">
                    <Flame size={11} className="text-amber-500 fill-amber-400" aria-hidden="true" />
                    <span>{practiceStats?.streak ?? 0} ngày</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/student/xp-shop')}
                    title="Mở Cửa hàng Đổi XP"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50/90 border border-amber-200/80 px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums text-red-700 hover:bg-amber-100/70 active:translate-y-px cursor-pointer"
                  >
                    <Zap size={11} className="text-amber-500 fill-amber-400" aria-hidden="true" />
                    <span>{dewStudyXp.toLocaleString('vi-VN')} XP</span>
                  </button>
                </div>
              ) : null}

              <p className="text-xs font-bold text-slate-600 truncate">
                {vnGreeting.greeting} · {vnGreeting.dateText}
              </p>
              <h1 className="text-[17px] sm:text-lg font-extrabold leading-tight break-words line-clamp-2 tracking-tight text-slate-900">
                {studentData?.name || viewStudent?.name || 'Học viên'}
              </h1>

              {!seasonalTheme.isHoliday ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 border border-slate-200 px-2.5 py-0.5 text-[10.5px] font-extrabold text-slate-900">
                    <span>{freePortalUi ? 'GiaSuTinHoc24h' : 'Thắng Tin Học'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-amber-800">
                    <Flame size={12} className="text-amber-500 fill-amber-400" aria-hidden="true" />
                    <span>{practiceStats?.streak ?? 0} ngày</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/student/xp-shop')}
                    title="Mở Cửa hàng Đổi XP"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50/90 border border-amber-200/80 px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums text-red-700 hover:bg-amber-100/70 active:translate-y-px cursor-pointer"
                  >
                    <Zap size={12} className="text-amber-500 fill-amber-400" aria-hidden="true" />
                    <span>{dewStudyXp.toLocaleString('vi-VN')} XP</span>
                  </button>
                </div>
              ) : null}
            </div>

            <div className="relative z-30 shrink-0 -mt-1 -mr-0.5">
              {mobileArtworkSrc ? (
                <img
                  src={mobileArtworkSrc}
                  alt={seasonalTheme.badgeText}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/assets/mascots/mascot-graduation.png';
                  }}
                  className="w-12 h-12 sm:w-16 sm:h-16 object-contain drop-shadow-[0_6px_12px_rgba(15,23,42,0.14)] pointer-events-none"
                />
              ) : (
                <GiaSuTinHoc24hMascotAvatar
                  size={56}
                  blendOnLight
                  className="pointer-events-none w-14 h-14 drop-shadow-[0_6px_10px_rgba(15,23,42,0.12)]"
                />
              )}
            </div>
          </div>

          <div className="relative z-10 mt-3 rounded-2xl bg-slate-50 border border-slate-200/90 px-3 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 text-xs font-extrabold tabular-nums text-slate-900">
                <Target size={14} className="shrink-0 text-amber-600" aria-hidden="true" />
                <span className="truncate">
                  {goalObj
                    ? `Mục tiêu ngày · ${formatStudyMinutes(todayGoalMin)} / ${goalObj.hoursPerDay} giờ`
                    : `Mục tiêu ngày · ${formatStudyMinutes(todayGoalMin)}`}
                </span>
              </div>
              <button
                type="button"
                onClick={openLearningGoal}
                className="shrink-0 rounded-full bg-white border border-slate-300 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-800 hover:bg-slate-100 active:translate-y-px cursor-pointer"
              >
                {goalObj && !goalObj.expired ? 'Đổi mục tiêu' : 'Đặt mục tiêu'}
              </button>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className={`h-full rounded-full transition-all duration-500 ${todayGoalPct >= 100
                  ? 'bg-emerald-600'
                  : 'bg-red-600'
                  }`}
                style={{ width: `${Math.max(todayGoalPct, todayGoalMin > 0 ? 6 : 0)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-600 truncate">
                {goalObj
                  ? (goalObj.expired
                    ? `Đạt ${todayGoalPct}% · Chu kỳ đã kết thúc`
                    : `Còn ${daysLeft} ngày · ${todayGoalPct}% hôm nay`)
                  : 'Đặt mục tiêu giờ học để duy trì tiến độ'}
              </span>
              {nextChip?.label ? (
                <span
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                    nextChip.tone === 'live'
                      ? 'bg-red-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {nextChip.tone === 'live' ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-yellow-300" /> : null}
                  <span className="truncate">{nextChip.label}</span>
                </span>
              ) : null}
            </div>
          </div>
        </section>

        <DashboardAdBannerCarousel role="student" isGiaSuTinHoc24h={freePortalUi} />

        {/* 2. Thẻ HỌC TIẾP 1 CHẠM nổi bật (Mobile GiaSuTinHoc24h) */}
        {freePortalUi && effectiveLastStudy ? (
          <section className="rounded-[24px] bg-white border border-slate-200/90 p-4 text-slate-900 shadow-sm relative overflow-hidden space-y-3">
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-black tracking-wide uppercase text-white">
                <Zap size={10} aria-hidden="true" />
                HỌC TIẾP 1 CHẠM
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                {effectiveLastStudy.updatedAt > 0 ? formatResumeTimeAgo(effectiveLastStudy.updatedAt) : 'Đang mở'}
              </span>
            </div>

            <div className="relative z-10 space-y-1">
              <h3 className="text-[15px] font-black leading-snug text-slate-900 line-clamp-2">
                {[
                  [effectiveLastStudy.courseTitle || effectiveLastStudy.subjectName, effectiveLastStudy.sectionLabel]
                    .filter(Boolean)
                    .join(' · '),
                  effectiveLastStudy.lessonTitle || effectiveLastStudy.unitTitle,
                ]
                  .filter((part, idx, arr) => Boolean(part) && (idx === 0 || part !== arr[0]))
                  .join(' - ') || 'Tiếp tục bài học'}
              </h3>
              {effectiveLastStudy.atSec > 0 ? (
                <p className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 tabular-nums">
                  <Clock size={11} aria-hidden="true" />
                  <span>Đang xem tại {formatLmsTimestamp(effectiveLastStudy.atSec)}</span>
                </p>
              ) : null}
            </div>

            <div className="relative z-10 flex items-center gap-2.5">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${(effectiveLastStudy.progressPct ?? 0) >= 100 ? 'bg-emerald-600' : 'bg-red-600'}`}
                  style={{ width: `${Math.max(effectiveLastStudy.progressPct ?? 0, 4)}%` }}
                />
              </div>
              <span className="text-[11px] font-extrabold text-slate-900 tabular-nums">
                {effectiveLastStudy.progressPct ?? 0}%
              </span>
            </div>

            <button
              type="button"
              onClick={handleOpenLastStudy}
              className="relative z-10 dew-btn-primary w-full py-2.5 px-4 text-sm font-black text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play size={14} fill="currentColor" aria-hidden="true" />
              <span>Học tiếp ngay</span>
            </button>
          </section>
        ) : null}
      </div>

      <div className={freePortalUi ? 'cms-sd-page !py-0 cms-sd-stack mt-3.5 md:mt-5 lg:mt-0 lg:!gap-6' : 'cms-overview-shell cms-sd-page !py-0 cms-sd-stack mt-3.5 lg:mt-0 lg:!gap-6'}>
        <div className={freePortalUi ? 'cms-overview-grid grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5 lg:gap-5 xl:grid-cols-12' : 'cms-overview-grid cms-overview-split grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5'}>
          <div className={freePortalUi ? 'flex min-w-0 flex-col gap-4 md:gap-5 xl:col-span-7 lg:gap-6' : 'cms-overview-main flex min-w-0 flex-col gap-4 lg:gap-6'}>
            {freePortalUi ? (
              <section className="dew-app-card dew-app-card--emerald flex min-w-0 flex-col gap-3.5 md:gap-4 p-4 md:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen size={18} className="shrink-0 text-slate-700" aria-hidden="true" />
                    <h2 className="truncate text-[14px] md:text-[15px] font-extrabold uppercase tracking-wide text-slate-900">
                      Khóa học của tôi ({enrolledCourses.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddCourse()}
                    className="dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>Đăng ký thêm khóa</span>
                  </button>
                </div>

                {enrolledCourses.length > 0 ? (
                  <div className={`flex gap-3 overflow-x-auto pb-2 snap-x ${enrolledCourses.length === 1 ? 'md:grid md:grid-cols-1 md:overflow-visible md:pb-0' : 'md:grid md:grid-cols-2 md:gap-4 lg:gap-5 md:overflow-visible md:pb-0'}`}>
                    {enrolledCourses.map((course) => {
                      const hasProgress = course.progress > 0;
                      const isSingleCourse = enrolledCourses.length === 1;
                      const visual = getCourseSubjectVisual(course.title);
                      const SubjectIcon = visual.Icon;
                      const goPractice = () => {
                        setActiveCourseId(course.id);
                        const firstTopicId = course.topicIds?.[0];
                        navigate(firstTopicId
                          ? `/student/daily-practice?topicId=${encodeURIComponent(firstTopicId)}`
                          : '/student/daily-practice');
                      };
                      return (
                        <div
                          key={course.id}
                          className={`min-w-[205px] w-[215px] shrink-0 snap-start dew-card p-3.5 md:w-auto md:min-w-0 md:p-4 flex flex-col justify-between gap-3 transition hover:-translate-y-0.5 ${isSingleCourse ? 'md:w-full md:flex-row md:items-center md:justify-between md:gap-5' : ''} ${hasProgress
                            ? 'border-slate-200/90 bg-white'
                            : 'border-slate-200/90 bg-white'
                            }`}
                        >
                          <div className={isSingleCourse ? 'space-y-2 md:flex-1 md:min-w-0' : 'space-y-2'}>
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${visual.gradient} ${visual.shadow} text-white overflow-hidden`}
                              >
                                <span className="pointer-events-none absolute top-0.5 left-1.5 right-1.5 h-3 rounded-full bg-white/35" aria-hidden="true" />
                                <SubjectIcon size={19} strokeWidth={2.2} className="relative z-10" aria-hidden="true" />
                                {course.thumbnail ? (
                                  <img
                                    src={resolveMediaUrl(course.thumbnail)}
                                    alt=""
                                    className="absolute inset-0 z-20 h-full w-full object-cover"
                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                  />
                                ) : null}
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <h3 className="line-clamp-2 text-[14px] font-black leading-snug text-slate-900">
                                  {course.title}
                                </h3>
                                {course.status === 'trial' ? (
                                  <span className="inline-block rounded-full border border-sky-200 bg-sky-100/90 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
                                    Học thử
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <p className="text-xs font-semibold text-slate-600 truncate">
                              {course.currentStage}
                            </p>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/75 shadow-inner">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${course.progress >= 100 ? 'bg-emerald-600' : 'bg-red-600'}`}
                                style={{ width: `${course.progress}%` }}
                              />
                            </div>
                          </div>

                          <div className={`flex justify-end pt-0.5 ${isSingleCourse ? 'md:shrink-0 md:pt-0' : ''}`}>
                            <button
                              type="button"
                              onClick={goPractice}
                              className="dew-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              <span>{hasProgress ? 'Tiếp tục' : 'Bắt đầu'}</span>
                              <ArrowRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-extrabold text-slate-900">
                        Chào mừng bạn đến với GiaSuTinHoc24h!
                      </p>
                      <p className="text-xs font-medium text-slate-600">
                        Chọn lớp học phù hợp để mở lộ trình từng chủ đề hoặc học thử Chủ đề 1 miễn phí ngay.
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openAddCourse()}
                        className="dew-btn-white inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        Chọn lộ trình
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/student/daily-practice')}
                        className="dew-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        <Play size={13} fill="currentColor" aria-hidden="true" />
                        <span>Học thử Chủ đề 1</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <>
                {todayScheduleSection}
                {centerCourseSection}
                {resumeOneTapCard}
              </>
            )}

            {freePortalUi ? todayScheduleSection : null}
            {freePortalUi ? referralSection : null}

          </div>

          <div className={freePortalUi ? 'flex min-w-0 flex-col gap-5 xl:col-span-5 lg:gap-6' : 'cms-overview-side flex min-w-0 flex-col gap-4 lg:gap-6'}>
            {todayTasksSection}
            <DuoDailyQuestsCard
              todayAnswers={Number(practiceStats?.todayAnswers ?? practiceStats?.todayQuestions) || 0}
              todayVideos={Number(practiceStats?.todayVideos) || 0}
              todayXp={Number(practiceStats?.todayXp) || 0}
              claimedQuestIds={practiceStats?.claimedDailyQuestIds}
              onOpenPractice={() => navigate('/student/daily-practice')}
              dewdropStyle={freePortalUi}
            />
            <LearningLeaderboardCard dewdropStyle={freePortalUi} />
          </div>
        </div>
      </div>
      <FreeMeetPlanModal
        open={meetPlanOpen}
        onClose={() => setMeetPlanOpen(false)}
        onPaid={() => {
          setMeetPlanOpen(false);
          subCtx?.refresh?.();
          reloadMeetClasses();
        }}
      />
      {certOpen && (
        <DigitalCertificateModal
          open={certOpen}
          onClose={() => setCertOpen(false)}
          studentName={studentData?.name || viewStudent?.name || 'Học viên GiaSuTinHoc24h'}
          studentCode={studentData?.studentCode || viewStudent?.studentCode || ''}
          studentId={overviewStudentId}
          courseId={pathTopic?.topic?.id || currentCourseName || 'dewskill'}
          courseTitle={effectiveLastStudy?.courseTitle || currentCourseName || pathTopic?.topic?.name || 'Lộ trình Tin học GiaSuTinHoc24h'}
          instructorName="GiaSuTinHoc24h"
          certificateScope={freePortalUi ? 'subject' : 'course'}
          completionRate={activeResumeCertReady ? 100 : (effectiveLastStudy?.progressPct ?? (Number.isFinite(Number(progressPct)) ? Number(progressPct) : heroProgress))}
        />
      )}
      <ShareAchievementModal
        open={shareResumeOpen}
        onClose={() => setShareResumeOpen(false)}
        data={buildCourseOrCertShareData({
          title: effectiveLastStudy?.courseTitle || currentCourseName || pathTopic?.topic?.name || 'Lộ trình Tin học GiaSuTinHoc24h',
          scope: freePortalUi ? 'subject' : 'course',
          studentName: studentData?.name || viewStudent?.name || '',
          completionRate: 100,
        })}
      />
    </div>
  );
}
