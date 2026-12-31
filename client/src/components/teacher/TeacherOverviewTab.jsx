import React, { useMemo, useState, useEffect } from 'react';
import {
  AlertTriangle, CalendarDays, ChevronRight, Award, Zap, UserCheck, Clipboard, GraduationCap, WalletCards, Clock, TrendingUp,
} from 'lucide-react';
import { computeAtRiskStudents } from '../../utils/atRiskStudents';
import { resolveAvatarUrl } from '../../utils/defaultAvatars';
import api from '../../services/api';
import TeacherRatingDisplay from './TeacherRatingDisplay';
import WelcomeHero from '../WelcomeHero';
import DashboardAdBannerCarousel from '../DashboardAdBannerCarousel';
import {
  isScheduleOngoingNow,
  getScheduleDisplayKind,
  normalizeScheduleDate,
  formatLocalDateKey,
} from '../../utils/scheduleTime';
import {
  dedupeTeacherSchedules,
  normalizeTimeHHmm,
  selectTeacherTodaySchedules,
} from '../../../../shared/schedule/dedupeTodaySchedules.mjs';
import { STAR_BONUS_MIN_STUDENTS, STAR_BONUS_MIN_STARS } from '../../utils/teacherCommission';
import { isEnrollmentCompleted, isPlaceholderCourseName } from '../../utils/enrollments';
import { starsFromRating } from '../../context/useDataRatings';
import '../dashboard-overview.css';

function scheduleStudentId(sch) {
  return String(sch?.studentId?._id || sch?.studentId?.id || sch?.studentId || '');
}

function normalizeCourseKey(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function formatSessionDayLabel(date) {
  const d = date ? new Date(date) : null;
  if (!d || Number.isNaN(d.getTime())) return { weekday: '', dateLabel: '' };
  return {
    weekday: d.toLocaleDateString('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' }),
    dateLabel: d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }),
  };
}

const TODAY_STATUS_BADGE = {
  completed: { text: 'Đã dạy', badgeClass: 'bg-emerald-50 text-emerald-700' },
  ongoing: { text: 'Đang diễn ra', badgeClass: 'bg-white/20 text-white' },
  awaiting_confirm: { text: 'Chờ HV xác nhận', badgeClass: 'bg-amber-50 text-amber-700' },
  pending_attendance: { text: 'Chưa điểm danh', badgeClass: 'bg-orange-50 text-orange-700' },
  overdue_attendance: { text: 'Chưa điểm danh', badgeClass: 'bg-rose-50 text-rose-700' },
  past_pending: { text: 'Chưa điểm danh', badgeClass: 'bg-orange-50 text-orange-700' },
  makeup_attendance: { text: 'Điểm danh bù', badgeClass: 'bg-amber-50 text-amber-700' },
  upcoming: { text: 'Sắp tới', badgeClass: 'bg-blue-50 text-blue-700' },
};

export default function TeacherOverviewTab({
  navigate, totalMonthlyIncome, teacherName,
  teacherRating, students, mySchedules = [], RATING_CRITERIA,
}) {
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [pendingGradeCount, setPendingGradeCount] = useState(0);

  const todayKey = formatLocalDateKey(new Date());

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const dedupedMySchedules = useMemo(
    () => dedupeTeacherSchedules(mySchedules || []),
    [mySchedules],
  );

  const studentLookup = useMemo(() => {
    const byId = new Map();
    const byIdCourse = new Map();
    const score = (st) => {
      const status = String(st?.enrollmentStatus || st?.status || '').toLowerCase();
      if (status === 'active' || status === 'đang học') return 3;
      if (status === 'paused' || status === 'pending_payment') return 2;
      if (status === 'completed' || status === 'hoàn thành') return 1;
      return 0;
    };
    for (const st of students || []) {
      const sid = String(st?._id || st?.id || '').trim();
      if (!sid) continue;
      const existing = byId.get(sid);
      if (!existing || score(st) > score(existing)) {
        byId.set(sid, st);
      }
      const cKey = normalizeCourseKey(st?.course);
      if (cKey) {
        const pairKey = `${sid}::${cKey}`;
        const existingPair = byIdCourse.get(pairKey);
        if (!existingPair || score(st) > score(existingPair)) {
          byIdCourse.set(pairKey, st);
        }
      }
    }
    return { byId, byIdCourse };
  }, [students]);

  // Đếm bài tập đã nộp chờ chấm - không dùng lastGrade (HV mới luôn bị báo sai)
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      const courses = [...new Set((students || [])
        .map((s) => String(s.course || '').trim())
        .filter(Boolean))];
      if (!courses.length) {
        setPendingGradeCount(0);
        return;
      }
      Promise.all(courses.map((c) => api.assignments.getByCourse(c).catch(() => null)))
        .then((results) => {
          if (cancelled) return;
          const studentIds = new Set();
          for (const res of results) {
            if (!res?.success || !Array.isArray(res.data)) continue;
            for (const a of res.data) {
              for (const sub of (a.submissions || [])) {
                if (String(sub.status || '') !== 'submitted') continue;
                const sid = String(sub.studentId?._id || sub.studentId?.id || sub.studentId || '');
                if (sid) studentIds.add(sid);
              }
            }
          }
          setPendingGradeCount(studentIds.size);
        })
        .catch(() => {
          if (!cancelled) setPendingGradeCount(0);
        });
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [students]);

  // Check if there is a live schedule right now
  const ongoingSchedule = useMemo(() => {
    void nowTick;
    return dedupedMySchedules.find((s) => s.status === 'scheduled' && isScheduleOngoingNow(s));
  }, [dedupedMySchedules, nowTick]);

  const todaySessions = useMemo(() => {
    void nowTick;
    const now = new Date();
    const todayItems = selectTeacherTodaySchedules(dedupedMySchedules, now);
    return todayItems
      .map((sch) => {
        const sid = scheduleStudentId(sch);
        const courseKey = normalizeCourseKey(sch.course || sch.courseName);
        const matchedCourseStudent = sid && courseKey ? studentLookup.byIdCourse.get(`${sid}::${courseKey}`) : null;
        const matchedStudent = matchedCourseStudent
          || (sid ? studentLookup.byId.get(sid) : null)
          || null;
        const kind = getScheduleDisplayKind(sch, now);
        const live = kind === 'ongoing';
        const badge = TODAY_STATUS_BADGE[kind] || TODAY_STATUS_BADGE.upcoming;
        const { weekday, dateLabel } = formatSessionDayLabel(sch.date);
        const linkSourceStudent = courseKey ? matchedCourseStudent : matchedStudent;
        const joinUrl = sch.linkHoc || linkSourceStudent?.linkHoc || '';
        const studentName = sch.studentName
          || (typeof sch.studentId === 'object' ? sch.studentId?.name : '')
          || matchedStudent?.name
          || 'Học viên';
        const courseName = sch.course || sch.courseName || matchedStudent?.course || '';
        const startNorm = normalizeTimeHHmm(sch.startTime) || sch.startTime || '';
        const endNorm = normalizeTimeHHmm(sch.endTime) || sch.endTime || '';
        const timeRange = startNorm && endNorm ? `${startNorm} - ${endNorm}` : (startNorm || endNorm || '-');
        return {
          sch,
          studentName,
          courseName,
          timeRange,
          sortTime: startNorm || '99:99',
          weekday,
          dateLabel,
          joinUrl,
          kind,
          live,
          statusText: badge.text,
          badgeClass: badge.badgeClass,
        };
      })
      .sort((a, b) => {
        if (a.live !== b.live) return a.live ? -1 : 1;
        return a.sortTime.localeCompare(b.sortTime);
      });
  }, [dedupedMySchedules, studentLookup, nowTick]);

  /** Ca sắp tới gần nhất (dùng cho nhãn thẻ chào mừng khi chưa có ca đang dạy). */
  const nextUpcoming = useMemo(() => {
    void nowTick;
    const now = new Date();
    return dedupedMySchedules
      .filter((s) => String(s?.status || '') === 'scheduled' && getScheduleDisplayKind(s, now) === 'upcoming')
      .sort((a, b) => `${normalizeScheduleDate(a.date)}-${normalizeTimeHHmm(a.startTime) || a.startTime || ''}`.localeCompare(`${normalizeScheduleDate(b.date)}-${normalizeTimeHHmm(b.startTime) || b.startTime || ''}`))[0] || null;
  }, [dedupedMySchedules, nowTick]);

  /** Ca hôm nay đã tới giờ nhưng chưa điểm danh (chưa gửi xác nhận cho HV). */
  const unmarkedToday = useMemo(() => {
    void nowTick;
    const now = new Date();
    return dedupedMySchedules
      .filter((s) => String(s?.status || '') === 'scheduled'
        && normalizeScheduleDate(s.date) === todayKey
        && getScheduleDisplayKind(s, now) !== 'upcoming'
        && String(s.studentConfirmStatus || 'none') !== 'pending')
      .sort((a, b) => String(normalizeTimeHHmm(a.startTime) || a.startTime || '').localeCompare(String(normalizeTimeHHmm(b.startTime) || b.startTime || '')));
  }, [dedupedMySchedules, nowTick, todayKey]);

  const taughtThisMonth = useMemo(() => {
    const monthKey = todayKey.slice(0, 7);
    return dedupedMySchedules.filter((s) => String(s?.status || '') === 'completed'
      && normalizeScheduleDate(s.date).slice(0, 7) === monthKey).length;
  }, [dedupedMySchedules, todayKey]);

  /** HV đạt ≥5★ trong tháng hiện tại; Đạt khi đủ ngưỡng thưởng sao (≥5 HV/tháng). */
  const fiveStarStats = useMemo(() => {
    const ratings = Array.isArray(teacherRating?.ratings) ? teacherRating.ratings : [];
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
    const seen = new Set();
    for (const r of ratings) {
      if (starsFromRating(r) < STAR_BONUS_MIN_STARS) continue;
      const t = new Date(r.createdAt || r.updatedAt || 0).getTime();
      if (!Number.isFinite(t) || t < monthStart || t >= monthEnd) continue;
      const sid = String(r.studentId?._id || r.studentId || r._id || r.id || '');
      if (!sid) continue;
      seen.add(sid);
    }
    const need = STAR_BONUS_MIN_STUDENTS;
    const count = seen.size;
    return {
      count,
      need,
      achieved: count >= need,
    };
  }, [teacherRating]);

  const activeStudents = useMemo(
    () => (students || []).filter((student) => (
      student?.enrollmentStatus === 'active'
      && !student.interactionLocked
      && !isEnrollmentCompleted(student)
      && !isPlaceholderCourseName(student.course)
    )),
    [students],
  );
  const atRiskStudents = useMemo(
    () => computeAtRiskStudents(activeStudents, mySchedules),
    [activeStudents, mySchedules],
  );

  const heroChips = ongoingSchedule
    ? [{ tone: 'live', label: `Đang dạy: ${ongoingSchedule.studentName || 'Học viên'} · ${ongoingSchedule.course || ''} · ${ongoingSchedule.startTime}–${ongoingSchedule.endTime}` }]
    : nextUpcoming
      ? [{
        icon: CalendarDays,
        label: `Ca tới: ${nextUpcoming.startTime || ''} · ${nextUpcoming.studentName || 'Học viên'} · ${[formatSessionDayLabel(nextUpcoming.date).weekday, formatSessionDayLabel(nextUpcoming.date).dateLabel].filter(Boolean).join(' ')}`,
      }]
      : [{ icon: CalendarDays, label: 'Chưa có ca dạy sắp tới' }];

  const openStudentAttendance = (sch) => {
    const stId = sch?.studentId?._id || sch?.studentId?.id || sch?.studentId;
    if (!stId) { navigate('/teacher#students'); return; }
    navigate(`/teacher#students?studentId=${stId}&course=${encodeURIComponent(sch.course || sch.courseName || '')}`);
  };

  const todoItems = [];
  if (unmarkedToday.length) {
    const first = unmarkedToday[0];
    const firstStudentId = scheduleStudentId(first);
    const firstCourseKey = normalizeCourseKey(first.course || first.courseName);
    const scheduleStudent = typeof first.studentId === 'object' ? first.studentId : null;
    const matchedStudent = (firstCourseKey
      ? studentLookup.byIdCourse.get(`${firstStudentId}::${firstCourseKey}`)
      : null)
      || studentLookup.byId.get(firstStudentId)
      || scheduleStudent
      || {};
    const studentName = first.studentName || matchedStudent.name || 'Học viên';
    todoItems.push({
      key: 'attendance',
      icon: UserCheck,
      avatar: resolveAvatarUrl({
        avatar: matchedStudent.avatar || scheduleStudent?.avatar,
        name: studentName,
        role: 'student',
        gender: matchedStudent.gender || scheduleStudent?.gender,
      }),
      avatarName: studentName,
      title: `Ca chưa điểm danh (${unmarkedToday.length})`,
      sub: `${studentName} · ${first.startTime || ''}${first.endTime ? `–${first.endTime}` : ''}`,
      cta: 'Điểm danh',
      action: () => openStudentAttendance(first),
    });
  }
  if (pendingGradeCount > 0) {
    todoItems.push({
      key: 'grading',
      icon: Clipboard,
      tone: 'bg-gradient-to-b from-amber-400 to-orange-500',
      title: `Bài chờ chấm (${pendingGradeCount} HV)`,
      sub: 'Học viên đã nộp, đang chờ bạn chấm điểm',
      cta: 'Chấm bài',
      action: () => navigate('/teacher#assignments'),
    });
  }

  return (
    <div className="bg-transparent py-3 sm:py-5 md:py-6 lg:py-0 space-y-4 lg:space-y-6 animate-in fade-in slide-in-from-bottom-5 duration-700 w-full min-w-0 max-w-full overflow-x-hidden pb-4 lg:pb-0 th-dashboard-overview th-dashboard-overview--teacher">

      <header className="flex flex-col gap-3 min-w-0">
        <WelcomeHero
          role="teacher"
          accent="emerald"
          name={teacherName}
          chips={heroChips}
          showJoin={false}
        />
        <DashboardAdBannerCarousel role="teacher" />
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* ── Cần xử lý: chỉ hiện việc còn tồn, bấm là tới đúng việc ── */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-100 p-3 sm:p-4 shadow-sm flex flex-col gap-2.5 min-w-0">
          <h3 className="flex items-center gap-2 font-bold text-sm lg:text-base text-slate-800">
            <Zap size={16} className="text-amber-500 shrink-0" aria-hidden="true" /> Cần xử lý
          </h3>
          {todoItems.length ? todoItems.map(({ key, icon: Icon, tone, avatar, avatarName, title, sub, cta, action }) => (
            <button
              key={key}
              type="button"
              onClick={action}
              className="group flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 text-left transition hover:border-slate-200 hover:bg-slate-100/40"
            >
              {avatar ? (
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-amber-200 bg-amber-50 shadow-sm" aria-hidden="true">
                  <img
                    src={avatar}
                    alt=""
                    onError={(e) => {
                      if (e.currentTarget.dataset.fallbackApplied) return;
                      e.currentTarget.dataset.fallbackApplied = '1';
                      e.currentTarget.src = resolveAvatarUrl({ name: avatarName || 'Học viên' });
                    }}
                    className="h-full w-full object-cover"
                  />
                </span>
              ) : (
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${tone}`}>
                  <Icon size={19} aria-hidden="true" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-black text-slate-900">{title}</span>
                {sub && <span className="block truncate text-xs text-slate-500">{sub}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-0.5 text-xs font-black text-slate-700">
                {cta} <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </button>
          )) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-4 py-6 text-center">
              <UserCheck size={28} className="text-slate-700" aria-hidden="true" />
              <p className="text-sm font-black text-slate-700">Không còn việc tồn đọng</p>
              <p className="text-xs text-slate-700">Các ca đã điểm danh và không có bài chờ chấm.</p>
            </div>
          )}
        </section>

        {/* ── Tháng này: 3 cột gọn (giống mobile) ── */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-100 p-3 sm:p-4 shadow-sm flex flex-col gap-2.5 min-w-0">
          <h3 className="flex items-center gap-2 font-bold text-sm lg:text-base text-slate-800">
            <TrendingUp size={16} className="text-sky-500 shrink-0" aria-hidden="true" /> Tháng này
          </h3>
          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
            {[
              {
                icon: WalletCards,
                tint: 'bg-sky-50 text-sky-600',
                label: `Thu nhập T${new Date().getMonth() + 1}`,
                value: `${(Number(totalMonthlyIncome) || 0).toLocaleString('vi-VN')}đ`,
                onClick: () => navigate('/teacher/finance'),
              },
              {
                icon: CalendarDays,
                tint: 'bg-slate-100 text-slate-700',
                label: 'Buổi đã dạy',
                value: taughtThisMonth,
                onClick: () => navigate('/teacher#schedule'),
              },
              {
                icon: Award,
                tint: 'bg-amber-50 text-amber-600',
                label: fiveStarStats.achieved ? 'Thưởng sao · đã đạt' : 'Thưởng sao',
                value: `${fiveStarStats.count}/${fiveStarStats.need} HV`,
                title: fiveStarStats.achieved ? 'Đã đạt thưởng' : `Cần thêm ${Math.max(0, fiveStarStats.need - fiveStarStats.count)} HV đánh giá 5★`,
              },
            ].map(({ icon: Icon, tint, label, value, title, onClick }) => {
              const Tag = onClick ? 'button' : 'div';
              return (
                <Tag
                  key={label}
                  type={onClick ? 'button' : undefined}
                  onClick={onClick}
                  title={title}
                  className={`flex min-w-0 flex-row items-center gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-2.5 text-left !shadow-none transition sm:flex-col sm:items-start sm:gap-2 sm:p-3 ${onClick ? 'cursor-pointer hover:border-slate-200 hover:bg-slate-100/40' : ''}`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${tint}`}>
                    <Icon size={20} strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 w-full flex-1 flex-col">
                    <span className="truncate text-base font-black tabular-nums text-slate-900 sm:text-lg">{value}</span>
                    <span className="text-[11px] font-bold leading-tight text-slate-500 sm:text-xs">{label}</span>
                  </span>
                </Tag>
              );
            })}
          </div>
        </section>
      </div>

      {/* ── Học viên / Lịch dạy ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 items-stretch">

        {/* Cột 1: Học viên được phân công - hiện ~5-6, scroll thêm */}
        <div className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-sm space-y-3 flex flex-col min-w-0 w-full h-full">
          <div className="flex items-center justify-between gap-2 min-w-0 pb-2 border-b border-slate-100 shrink-0">
            <h3 className="text-sm sm:text-base lg:text-lg font-bold text-slate-800 flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white shadow-sm shrink-0">
                <GraduationCap size={17} strokeWidth={2.4} aria-hidden="true" />
              </span>
              <span className="truncate">Học viên được phân công ({activeStudents.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => navigate('/teacher#students')}
              className="text-[11px] font-bold text-slate-700 hover:underline shrink-0 cursor-pointer inline-flex items-center gap-0.5"
            >
              Xem chi tiết
              <ChevronRight size={12} aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2.5 flex-1 min-h-0 max-h-[26rem] overflow-y-auto overscroll-contain pr-1">
            {activeStudents.slice(0, 12).map((s) => {
              const done = s.completedSessions != null
                ? Math.max(0, Number(s.completedSessions) || 0)
                : Math.max(0, (Number(s.totalSessions) || 12) - (Number(s.remainingSessions) || 0));
              const total = Number(s.totalSessions) > 0 ? Number(s.totalSessions) : 12;
              const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100) || 0)) : 0;
              const studentId = s._id || s.id;
              const enrollmentKey = s._enrollmentKey || studentId;
              const openStudent = () => {
                const q = new URLSearchParams();
                if (studentId) q.set('studentId', String(studentId));
                if (enrollmentKey) q.set('enrollmentKey', String(enrollmentKey));
                if (s.course) q.set('course', String(s.course));
                navigate(`/teacher#students?${q.toString()}`);
              };
              return (
                <button
                  type="button"
                  key={enrollmentKey}
                  onClick={openStudent}
                  className="w-full text-left bg-[#F7F9FC] dark:bg-slate-800 rounded-xl p-2.5 sm:p-3 border border-slate-100 flex items-center gap-2.5 sm:gap-3 hover:bg-slate-100/60 hover:border-slate-200 transition group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 bg-white shadow-sm border border-slate-200">
                    <img
                      src={resolveAvatarUrl({ avatar: s.avatar, name: s.name, role: 'student', gender: s.gender })}
                      alt={s.name || ''}
                      onError={(e) => {
                        if (e.currentTarget.dataset.fallbackApplied) return;
                        e.currentTarget.dataset.fallbackApplied = '1';
                        e.currentTarget.src = resolveAvatarUrl({ name: s.name });
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold text-slate-800 truncate uppercase group-hover:text-slate-700 transition-colors">{s.name}</p>
                      <p className="shrink-0 text-[11px] sm:text-xs font-black text-slate-800 tabular-nums">{pct}%</p>
                    </div>
                    <p className="text-[10px] sm:text-xs text-slate-400 truncate uppercase">{s.course}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 min-w-0 flex-1 bg-slate-200/60 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${pct >= 70 ? 'bg-red-600' : pct >= 40 ? 'bg-amber-500' : 'bg-red-600'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="shrink-0 text-[10px] text-slate-400 tabular-nums">{done}/{total} buổi</p>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition shrink-0" />
                </button>
              );
            })}

            {activeStudents.length === 0 && (
              <div className="py-6 text-center text-slate-400 text-xs font-medium">Chưa được phân công học viên nào.</div>
            )}
          </div>
        </div>

        {/* Cột 2: Lịch dạy hôm nay (từ danh sách ca đã khử trùng theo lịch thật) */}
        <div className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-sm space-y-3 flex flex-col min-w-0 w-full h-full">
          <div className="flex items-center justify-between gap-2 min-w-0 pb-2 border-b border-slate-100 shrink-0">
            <h3 className="text-sm sm:text-base lg:text-lg font-bold text-slate-800 flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white shadow-md shadow-slate-900/10 shrink-0">
                <Clock size={17} strokeWidth={2.4} aria-hidden="true" />
              </span>
              <span className="truncate">Lịch dạy hôm nay ({todaySessions.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => navigate('/teacher#schedule')}
              className="text-[11px] font-bold text-slate-700 hover:underline shrink-0 cursor-pointer inline-flex items-center gap-0.5"
            >
              Cả tháng
              <ChevronRight size={12} aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2.5 flex-1 min-h-0 max-h-[26rem] overflow-y-auto overscroll-contain pr-1">
            {todaySessions.map(({ sch, studentName, courseName, timeRange, weekday, dateLabel, live, statusText, badgeClass }) => {
              const rowKey = String(sch._id || sch.id || `${sch.date}-${sch.startTime}-${studentName}`);
              return (
                <button
                  type="button"
                  key={rowKey}
                  onClick={() => openStudentAttendance(sch)}
                  className={`w-full text-left rounded-xl p-3 border transition cursor-pointer ${live
                    ? 'bg-red-50 border border-red-200 text-red-700 border-emerald-400/40 shadow-md shadow-slate-900/10 animate-pulse'
                    : 'bg-slate-50/80 border-slate-100 hover:border-slate-200'
                    }`}
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      {live && (
                        <p className="text-[11px] font-black tracking-wider text-emerald-100 flex items-center gap-1.5 mb-1">
                          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                          </span>
                          Đang diễn ra
                        </p>
                      )}
                      <p className={`text-xs sm:text-sm lg:text-base font-bold truncate ${live ? 'text-white' : 'text-slate-800'}`}>
                        {studentName}
                      </p>
                      {courseName && (
                        <p className={`text-[11px] sm:text-xs lg:text-sm truncate ${live ? 'text-emerald-100' : 'text-slate-400'}`}>
                          {courseName}
                        </p>
                      )}
                      <p className={`text-xs font-black tabular-nums mt-1 ${live ? 'text-yellow-200' : 'text-slate-700'}`}>
                        {timeRange}
                      </p>
                      <p className={`text-[11px] font-semibold capitalize ${live ? 'text-emerald-100' : 'text-slate-500'}`}>
                        {[weekday, dateLabel].filter(Boolean).join(' · ') || '-'}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                      {statusText}
                    </span>
                  </div>
                </button>
              );
            })}

            {todaySessions.length === 0 && (
              <div className="py-6 text-center text-slate-400 text-xs font-medium">
                Hôm nay không có ca dạy.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Đánh giá từ học viên - full width, bố cục ngang 2 cột tránh khoảng trắng */}
      {teacherRating?.count > 0 && (
        <div className="min-w-0 w-full">
          <TeacherRatingDisplay rating={teacherRating} RATING_CRITERIA={RATING_CRITERIA} students={students} reviewsScrollLimit={3} wide />
        </div>
      )}

      {/* Bảng cảnh báo học viên có nguy cơ bỏ học */}
      <section className="rounded-3xl border border-amber-200/80 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
              <AlertTriangle size={18} aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Cảnh báo học viên có nguy cơ bỏ học
              </h3>
              <p className="text-xs font-medium text-slate-500">
                Theo dõi học viên lâu không truy cập (≥ 5 ngày), điểm giảm hoặc gián đoạn lịch học.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-black ${atRiskStudents.length > 0 ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-700'
              }`}
          >
            {atRiskStudents.length > 0 ? `${atRiskStudents.length} học viên cần quan tâm` : 'Tất cả ổn định'}
          </span>
        </div>

        {atRiskStudents.length > 0 ? (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {atRiskStudents.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/teacher#students?studentId=${item.id}`)}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-amber-300 hover:bg-amber-50/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{item.name}</p>
                    <p className="truncate text-xs font-medium text-slate-500">{item.course}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${item.level === 'high' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                      }`}
                  >
                    {item.level === 'high' ? 'Nguy cơ cao' : 'Cần nhắc'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {item.reasons.map((reason) => (
                    <span
                      key={reason}
                      className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200/70"
                    >
                      {reason}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 pt-1 border-t border-slate-200/60">
                  <span>Còn {item.remainingSessions} buổi</span>
                  <span className="inline-flex items-center gap-0.5">
                    Mở hồ sơ <ChevronRight size={13} aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="py-4 text-center text-xs font-medium text-slate-500">
            Không có học viên nào có dấu hiệu gián đoạn hoặc giảm điểm trong lớp bạn phụ trách.
          </p>
        )}
      </section>
    </div>
  );
}
