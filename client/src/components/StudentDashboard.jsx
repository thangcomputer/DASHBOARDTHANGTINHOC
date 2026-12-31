import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { FileUp, XCircle } from 'lucide-react';
import ClassReminder from './ClassReminder';
import { useData } from '../context/DataContext';
import { useScheduleContext } from '../context/ScheduleContext';
import PopupBanner from './PopupBanner';
import TuitionPaymentModal from './TuitionPaymentModal';
import StudentProfileUpdateModal from './StudentProfileUpdateModal';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import {
  getActiveClientEnrollments, scopeStudentToEnrollment, filterSchedulesByCourse,
  filterStudentTrainingFiles,
  filterStudentTrainingVideos,
  enrichEnrollmentsWithTeachers,
  uniqueTeacherNames,
  formatTeacherDisplay,
  isFreePortalSelfRegistrationStudent,
} from '../utils/enrollments';
import { getSubjectIdsForCourseFilter, getSubjectIdsForStudent } from '../utils/examSubjects';
import { getScheduleDisplayKind } from '../utils/scheduleTime';
import { setLoginOverlay } from '../utils/loginOverlayGate';
import { buildStudentActivityLogs, isStudentScheduleLog, isStudentScoreLog } from '../utils/studentActivityLogs';
import { MilestoneEvaluationModal } from './student/MilestoneEvaluationModal';
import { StudentNoteModal } from './student/StudentNoteModal';
import { useStudentSubscription } from './student/subscription/subscriptionContext';
import { useFreePortalLock, useFreePortalMenu } from './student/dailyPractice/FreeFeatureLock';
import FreeFeatureLock from './student/dailyPractice/FreeFeatureLock';
import {
  StudentLazyEvaluationTab,
  StudentLazyScheduleTab,
  StudentLazyMaterialsTab,
  StudentLazyProfileTab,
  StudentLazyOverviewTab,
} from './student/StudentLazyTabShell';
import MilestoneRatingCard from './student/MilestoneRatingCard';
import { isMilestoneSnoozed, snoozeMilestone } from '../utils/milestoneSnooze';

function ExpiredPackageBanner() {
  const ctx = useStudentSubscription();
  if (ctx?.subscription?.state !== 'expired') return null;
  return (
    <button type="button" onClick={ctx.openRenew} className="mb-3 w-full rounded-2xl bg-red-50 px-4 py-3 text-left text-sm font-semibold text-red-800 ring-1 ring-red-100">
      Gói tự học đã hết hạn. Bấm để gia hạn rồi luyện tập và xem video. Lịch học, chat và link lớp vẫn dùng được.
    </button>
  );
}

function parseLogDateToMs(dStr) {
  if (!dStr) return 0;
  if (dStr instanceof Date) return dStr.getTime();
  if (typeof dStr === 'number') return dStr;
  const str = String(dStr).trim();
  if (str.includes('/')) {
    const parts = str.split('/');
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      const dt = new Date(year, month, day);
      if (!Number.isNaN(dt.getTime())) return dt.getTime();
    }
  }
  const dt = new Date(str);
  return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
}

function parseScheduleLogTimestamp(dateVal, timeStr) {
  const dateMs = parseLogDateToMs(dateVal);
  if (!dateMs) return 0;
  const m = String(timeStr || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return dateMs;
  const d = new Date(dateMs);
  d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), 0, 0);
  return d.getTime();
}

/** Lịch sắp tới / đang diễn ra / chờ điểm danh - không gồm buổi đã hoàn thành. */
function buildPendingScheduleLogs(schedules, student) {
  if (!student) return [];
  const pendingLogs = [];
  const seenKeys = new Set();
  (schedules || []).forEach((s, sIdx) => {
    const dateStr = s.date ? new Date(s.date).toLocaleDateString('vi-VN') : '';
    const ts = parseScheduleLogTimestamp(s.date, s.startTime) || Date.now();
    const kind = getScheduleDisplayKind(s);

    if (kind === 'upcoming' || kind === 'ongoing') {
      const key = `sched_${dateStr}_${s.startTime || sIdx}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      pendingLogs.push({
        type: 'scheduled',
        displayKind: kind,
        date: dateStr,
        time: s.startTime ? `${s.startTime}${s.endTime ? ` - ${s.endTime}` : ''}` : (s.time || ''),
        note: s.title || s.subject || `Lịch học giảng viên xếp (${s.teacherName || student.teacher || 'Giảng viên'})`,
        grade: null,
        index: null,
        timestamp: ts,
      });
      return;
    }

    if (kind === 'past_pending' || kind === 'pending_attendance' || kind === 'overdue_attendance') {
      const key = `past_${dateStr}_${s.startTime || sIdx}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      const pendingNote = kind === 'overdue_attendance'
        ? `Quá hạn điểm danh. Chờ quản trị viên điểm danh bù (${s.teacherName || student.teacher || 'Giảng viên'})`
        : `Chưa điểm danh. Buổi đã kết thúc (${s.teacherName || student.teacher || 'Giảng viên'})`;
      pendingLogs.push({
        type: kind === 'overdue_attendance' ? 'overdue_attendance' : 'pending_attendance',
        displayKind: kind,
        date: dateStr,
        time: s.startTime ? `${s.startTime}${s.endTime ? ` - ${s.endTime}` : ''}` : (s.time || ''),
        note: s.title || s.subject || pendingNote,
        grade: null,
        index: null,
        timestamp: ts,
      });
    }
  });
  return pendingLogs;
}

function mergeScheduleLogs(pendingLogs, activityLogs) {
  const fromActivity = (activityLogs || []).filter(isStudentScheduleLog);
  return [...pendingLogs, ...fromActivity].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

const StudentDashboard = () => {
  const [activeCourseName, setActiveCourseName] = useState('');
  const [evaluatingCourseId, setEvaluatingCourseId] = useState(null);
  const [noteModalSched, setNoteModalSched] = useState(null);
  let session = {};
  try {
    session = JSON.parse(localStorage.getItem('student_user') || '{}') || {};
  } catch {
    session = {};
  }
  const STUDENT_ID = session.id || session._id || null;
  const freePortalApiLocked = useFreePortalLock(session);
  const { students, teachers, getSchedulesByStudent, rateTeacher, getTeacherRating, RATING_CRITERIA, privateEvaluations, submitPrivateEvaluation, studentTrainingData, examSubjectsCatalog } = useData();
  const { setSchedulesLocal } = useScheduleContext();
  const student = students.find(s => String(s.id) === String(STUDENT_ID));
  const location = useLocation();
  const { onDataRefresh, socket } = useSocket();

  const studentData = useMemo(() => {
    if (!student) return null;

    const courses = enrichEnrollmentsWithTeachers(getActiveClientEnrollments(student), teachers);

    const namesFromCourses = uniqueTeacherNames(courses);

    // Properly handle populated vs unpopulated `teacherId`
    // Backend có thể trả `teacherId` dạng mảng (nhiều môn / nhiều GV)
    const rawTeacherId = student.teacherId;
    const actualTeacherId = (typeof rawTeacherId === 'object' && rawTeacherId !== null)
      ? rawTeacherId._id || rawTeacherId.id
      : rawTeacherId;

    const teacherIdsFromCourses = courses.map((c) => String(c.teacherId || '')).filter(Boolean);
    const teacherIds = Array.isArray(student.teacherIds) && student.teacherIds.length
      ? student.teacherIds.map((id) => String(id))
      : (teacherIdsFromCourses.length
        ? [...new Set(teacherIdsFromCourses)]
        : (actualTeacherId ? [String(actualTeacherId)] : []));

    const teacherNamesFromApi = Array.isArray(student.teacherNames) && student.teacherNames.length
      ? student.teacherNames.map((n) => String(n)).filter(Boolean)
      : [];

    const teacherRecords = teacherIds
      .map((id) => teachers?.find((t) => String(t.id) === String(id) || String(t._id) === String(id)))
      .filter(Boolean);

    const teacherNames = namesFromCourses.length
      ? namesFromCourses
      : (teacherNamesFromApi.length
        ? teacherNamesFromApi
        : teacherRecords.map((t) => t.name).filter(Boolean));

    const extractedTeacherPhone = (typeof rawTeacherId === 'object' && rawTeacherId?.phone)
      ? rawTeacherId.phone
      : (teacherRecords[0]?.phone || student.zalo || '');

    const teacherDisplay = formatTeacherDisplay(teacherNames);

    const joinClassUrl = [student.linkHoc, student.online_meeting_url]
      .map((u) => (u && String(u).trim()) || '')
      .find(Boolean) || '';

    let isLikelyLiveClass = false;
    if (student.nextClassTime && joinClassUrl) {
      const t = new Date(student.nextClassTime).getTime();
      if (!Number.isNaN(t)) {
        const now = Date.now();
        isLikelyLiveClass = now >= t - 15 * 60 * 1000 && now <= t + 4 * 60 * 60 * 1000;
      }
    }

    const result = {
      ...student,
      gender: student.gender || session?.gender || '',
      avatar: student.avatar || session?.avatar || '',
      joinClassUrl,
      isLikelyLiveClass,
      teacher: teacherDisplay,
      teacherId: teacherIds[0] || actualTeacherId || '',
      teacherIds,
      teacherNames,
      teacherZalo: extractedTeacherPhone,
      attendanceHistory: student.grades || [],
      courses,
      completedSessions: Number(student.completedSessions) >= 0
        ? Number(student.completedSessions)
        : (student.sessionsCompleted
          || Math.max(0, (student.totalSessions || 12) - (Number(student.remainingSessions) || 0))
          || 0),
      remainingSessions: Number(student.remainingSessions) >= 0
        ? Number(student.remainingSessions)
        : Math.max(0, (student.totalSessions || 12) - (Number(student.completedSessions) || 0)),
      totalSessions: student.totalSessions || 12,
    };
    // Tính nhãn trạng thái dựa vào tiến độ thực tế
    const comp = Number(result.completedSessions) || 0;
    const total = Number(result.totalSessions) || 12;
    const rawStatus = String(student.status || '').toLowerCase();
    const isCompletedByStatus = rawStatus === 'completed' || rawStatus === 'hoàn thành' || rawStatus === 'hoan thanh';
    const isCompletedBySessions = total > 0 && comp >= total;
    result.status = (isCompletedByStatus || isCompletedBySessions) ? 'Đã hoàn thành' : 'Đang học';
    return result;
  }, [student, teachers, session?.gender, session?.avatar]);

  const isFreeStudent = Boolean(
    session?.freePortal === true
    || studentData?.freePortal === true
    || isFreePortalSelfRegistrationStudent(studentData)
    || (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'))
  );

  const enrollments = useMemo(() => studentData?.courses || [], [studentData?.courses]);
  const selectableEnrollments = useMemo(
    () => enrollments,
    [enrollments],
  );

  useEffect(() => {
    const activeExists = enrollments.some(
      (enrollment) => (enrollment.courseName || enrollment.name) === activeCourseName,
    );
    if (selectableEnrollments.length && (!activeCourseName || !activeExists)) {
      setActiveCourseName(selectableEnrollments[0].courseName || selectableEnrollments[0].name);
    } else if (!selectableEnrollments.length && activeCourseName) {
      setActiveCourseName('');
    } else if (!enrollments.length && activeCourseName) {
      setActiveCourseName('');
    }
  }, [enrollments, selectableEnrollments, activeCourseName]);

  const activeEnrollment = useMemo(() => {
    if (!selectableEnrollments.length) return null;
    return selectableEnrollments.find((e) => (e.courseName || e.name) === activeCourseName)
      || selectableEnrollments[0];
  }, [selectableEnrollments, activeCourseName]);

  const viewStudent = useMemo(() => {
    if (!studentData) return null;
    const base = !activeEnrollment
      ? studentData
      : scopeStudentToEnrollment(studentData, activeEnrollment);
    const joinClassUrl = activeEnrollment
      ? String(base.linkHoc || '').trim()
      : ([base.linkHoc, studentData.online_meeting_url, studentData.joinClassUrl]
        .map((u) => (u && String(u).trim()) || '')
        .find(Boolean) || '');
    let isLikelyLiveClass = false;
    if (base.nextClassTime && joinClassUrl) {
      const t = new Date(base.nextClassTime).getTime();
      if (!Number.isNaN(t)) {
        const now = Date.now();
        isLikelyLiveClass = now >= t - 15 * 60 * 1000 && now <= t + 4 * 60 * 60 * 1000;
      }
    }
    return { ...base, joinClassUrl, isLikelyLiveClass };
  }, [studentData, activeEnrollment]);

  const studentTrainingForLms = useMemo(() => {
    const fallbackCourse = viewStudent?.course || studentData?.course;
    const courseName = activeCourseName || fallbackCourse;
    const videoSubjectIds = getSubjectIdsForStudent(enrollments, fallbackCourse, examSubjectsCatalog);
    const fileSubjectIds = getSubjectIdsForCourseFilter(enrollments, courseName, fallbackCourse, examSubjectsCatalog);
    const opts = {
      enrollments,
      fallbackCourse,
      activeCourseName: courseName,
    };
    return {
      videos: filterStudentTrainingVideos(studentTrainingData?.videos, { ...opts, allowedSubjectIds: videoSubjectIds, catalog: examSubjectsCatalog }),
      files: filterStudentTrainingFiles(studentTrainingData?.files, { ...opts, allowedSubjectIds: fileSubjectIds, catalog: examSubjectsCatalog }),
    };
  }, [studentTrainingData?.videos, studentTrainingData?.files, enrollments, viewStudent?.course, studentData?.course, activeCourseName, examSubjectsCatalog]);

  const progressPct = useMemo(() => {
    if (!viewStudent || !viewStudent.totalSessions) return 0;
    const pct = Math.round((viewStudent.completedSessions / viewStudent.totalSessions) * 100);
    return isNaN(pct) ? 0 : pct;
  }, [viewStudent]);

  const [showTuitionModal, setShowTuitionModal] = useState(false);
  const [showUpdateProfileModal, setShowUpdateProfileModal] = useState(false);

  // ─── Assignments State ───
  const [myAssignments, setMyAssignments] = useState([]);
  const [freePortalTrainingData, setFreePortalTrainingData] = useState({ files: [], softwareLinks: [], assignments: [] });
  const [activeAssignment, setActiveAssignment] = useState(null);
  const [submissionLink, setSubmissionLink] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleStudentUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      window.cmsAlert("File bài làm quá lớn. Xin vui lòng giới hạn dưới 3MB!", "error");
      e.target.value = '';
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await api.assignments.uploadFile(file);
      if (res.success) {
        setSubmissionLink(res.fileUrl);
      } else {
        window.cmsAlert(res.message || "Lỗi tải file", "error");
      }
    } catch {
      window.cmsAlert("Lỗi mạng khi tải file", "error");
    }
    setIsSubmitting(false);
    e.target.value = '';
  };

  const fetchMyAssignments = useCallback(() => {
    if (!STUDENT_ID || freePortalApiLocked) return;
    const names = [...new Set(
      (enrollments || [])
        .map((e) => String(e.courseName || e.name || '').trim())
        .filter(Boolean)
    )];
    const fallback = String(viewStudent?.course || studentData?.course || '').trim();
    if (fallback && !names.includes(fallback)) names.push(fallback);
    if (names.length === 0) {
      setMyAssignments([]);
      return;
    }

    const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
    Promise.all(
      names.map((name) => api.assignments.getByStudentAndCourse(STUDENT_ID, name).catch(() => null))
    )
      .then((results) => {
        const merged = [];
        const seen = new Set();
        results.forEach((res, idx) => {
          const want = norm(names[idx]);
          (res?.success ? res.data : []).forEach((a) => {
            if (want && norm(a.courseId) !== want) return;
            const id = String(a._id || a.id || '');
            if (!id || seen.has(id)) return;
            seen.add(id);
            merged.push(a);
          });
        });
        merged.sort((a, b) => new Date(b.deadline || b.createdAt || 0) - new Date(a.deadline || a.createdAt || 0));
        setMyAssignments(merged);
      })
      .catch(() => { });
  }, [enrollments, viewStudent?.course, studentData?.course, STUDENT_ID, freePortalApiLocked]);

  useEffect(() => {
    fetchMyAssignments();
  }, [fetchMyAssignments]);

  /** Realtime: GV tạo/sửa/xóa bài tập hoặc chấm điểm → cập nhật ngay không cần F5 */
  useEffect(() => {
    if (!socket || !STUDENT_ID) return;
    const sid = String(STUDENT_ID);

    const onNewAssignment = (assignment) => {
      const target = String(assignment?.studentId?._id || assignment?.studentId || '');
      if (target && target !== sid) return;
      setMyAssignments((prev) => {
        const id = String(assignment._id || assignment.id);
        if (prev.some((a) => String(a._id || a.id) === id)) return prev;
        return [{ ...assignment, mySubmission: null }, ...prev];
      });
    };

    const shouldRefresh = (data) => {
      if (!data || typeof data !== 'object') return false;
      if (data.type === 'assignment' || data.type === 'submission') return true;
      const ev = data.eventName;
      if (typeof ev === 'string' && (ev.startsWith('assignment:') || ev.startsWith('submission:'))) return true;
      if (data.title != null && (data._id != null || data.id != null)) return true;
      return false;
    };

    const onAssignmentUpdated = () => fetchMyAssignments();
    const onAssignmentDeleted = () => fetchMyAssignments();
    const onSubmissionGraded = () => fetchMyAssignments();

    socket.on('assignment:new', onNewAssignment);
    socket.on('assignment:updated', onAssignmentUpdated);
    socket.on('assignment:deleted', onAssignmentDeleted);
    socket.on('submission:graded', onSubmissionGraded);

    const unsubRefresh = onDataRefresh((data) => {
      if (shouldRefresh(data)) fetchMyAssignments();
    });

    return () => {
      socket.off('assignment:new', onNewAssignment);
      socket.off('assignment:updated', onAssignmentUpdated);
      socket.off('assignment:deleted', onAssignmentDeleted);
      socket.off('submission:graded', onSubmissionGraded);
      unsubRefresh?.();
    };
  }, [socket, STUDENT_ID, onDataRefresh, fetchMyAssignments]);

  // Hash-based section
  const currentHash = (location.hash?.replace('#', '') || '').split(/[?#]/)[0];
  const freeMenu = useFreePortalMenu();
  const sectionHash = freeMenu && currentHash === 'evaluation' ? '' : currentHash;
  const freeLocked = useFreePortalLock();
  const freeHashLocked = freeLocked && freeMenu && [
    'schedule', 'materials', 'materials-videos', 'materials-files', 'materials-software', 'materials-assignments', 'exam-scores',
  ].includes(sectionHash);

  const fetchFreePortalTraining = useCallback(() => {
    if (!freeMenu || freePortalApiLocked) {
      setFreePortalTrainingData({ files: [], softwareLinks: [], assignments: [] });
      return Promise.resolve();
    }
    return api.settings.getFreePortalTrainingData()
      .then((res) => {
        if (res?.success && res.data) {
          setFreePortalTrainingData({
            files: Array.isArray(res.data.files) ? res.data.files : [],
            softwareLinks: Array.isArray(res.data.softwareLinks) ? res.data.softwareLinks : [],
            assignments: Array.isArray(res.data.assignments) ? res.data.assignments : [],
          });
        }
      })
      .catch(() => { });
  }, [freeMenu, freePortalApiLocked]);

  useEffect(() => {
    fetchFreePortalTraining();
  }, [fetchFreePortalTraining]);

  useEffect(() => {
    if (!freeMenu || freePortalApiLocked || !onDataRefresh) return undefined;
    return onDataRefresh((data) => {
      if (data?.type === 'settings') fetchFreePortalTraining();
    });
  }, [freeMenu, freePortalApiLocked, onDataRefresh, fetchFreePortalTraining]);

  // Rating state
  const [ratingCriteria, setRatingCriteria] = useState({ teaching: '', voice: '', guidance: '', support: '' });
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [isEditingRating, setIsEditingRating] = useState(false);

  const mySchedulesAll = useMemo(() => getSchedulesByStudent(STUDENT_ID), [getSchedulesByStudent, STUDENT_ID]);
  const mySchedules = useMemo(
    () => filterSchedulesByCourse(mySchedulesAll, viewStudent?.course || activeCourseName),
    [mySchedulesAll, viewStudent?.course, activeCourseName]
  );

  const [teacherRatingData, setTeacherRatingData] = useState({ avg: 0, count: 0, ratings: [] });
  useEffect(() => {
    if (!viewStudent?.teacherId) return;
    api.evaluations.getByTeacher(viewStudent.teacherId).then(res => {
      if (res.success && res.data) {
        const validRatings = res.data.filter(r => r.criteria && r.criteria.stars);
        const count = validRatings.length;
        const avg = count > 0 ? (Math.round((validRatings.reduce((s, r) => s + r.criteria.stars, 0) / count) * 10) / 10) : 0;
        setTeacherRatingData({ avg, count, ratings: res.data });
      }
    }).catch(() => undefined);
  }, [viewStudent?.teacherId]);
  // ─── Quizzes State (Trắc nghiệm Giảng viên giao) ───
  const [myQuizzes, setMyQuizzes] = useState([]);

  const fetchMyQuizzes = useCallback(async () => {
    if (!STUDENT_ID || freePortalApiLocked) return;
    try {
      const res = await api.quizzes.getStudentQuizzes();
      if (res.success) setMyQuizzes(res.data || []);
    } catch { /* ignore */ }
  }, [STUDENT_ID, freePortalApiLocked]);

  useEffect(() => {
    fetchMyQuizzes();
  }, [fetchMyQuizzes]);

  const activeAssignments = useMemo(() => {
    const normalizeCourse = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const activeCourse = normalizeCourse(viewStudent?.course);
    if (!activeCourse) return myAssignments || [];
    return (myAssignments || []).filter((assignment) => {
      const assignmentCourse = normalizeCourse(
        assignment?.courseName || assignment?.course || assignment?.courseId || '',
      );
      return !assignmentCourse || assignmentCourse === activeCourse;
    });
  }, [myAssignments, viewStudent?.course]);

  const displayGrades = useMemo(() => {
    if (!viewStudent) return [];
    return buildStudentActivityLogs({
      student: viewStudent,
      assignments: activeAssignments,
      quizzes: myQuizzes || [],
      evaluations: privateEvaluations || [],
      schedules: mySchedules || [],
    });
  }, [viewStudent, activeAssignments, myQuizzes, privateEvaluations, mySchedules]);

  /** Tổng quan: bài nộp / TN / điểm / đánh giá (không gồm lịch & điểm danh buổi). */
  const scoreLogs = useMemo(
    () => (displayGrades || []).filter(isStudentScoreLog),
    [displayGrades],
  );

  /** Tab Lịch: giữ cả lịch chờ điểm danh và hoạt động của khóa đang chọn. */
  const studyLogs = useMemo(() => {
    if (!viewStudent) return [];
    return mergeScheduleLogs(buildPendingScheduleLogs(mySchedules, viewStudent), displayGrades);
  }, [viewStudent, mySchedules, displayGrades]);

  const [activeMilestone, setActiveMilestone] = useState(null);
  // Mốc đang chờ đánh giá: hiện thẻ nhỏ ở Tổng quan, chỉ mở bảng khi học viên bấm.
  const [pendingMilestone, setPendingMilestone] = useState(null);
  const [serverMilestoneEvals, setServerMilestoneEvals] = useState([]);
  const [milestoneEvalsReady, setMilestoneEvalsReady] = useState(false);
  const submittedMilestonesStorageKey = `thvp_submittedMilestones_${String(STUDENT_ID || 'unknown')}`;
  const [submittedMilestones, setSubmittedMilestones] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(submittedMilestonesStorageKey) || '[]');
      return new Set(Array.isArray(saved) ? saved : []);
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    localStorage.setItem(submittedMilestonesStorageKey, JSON.stringify([...submittedMilestones]));
  }, [submittedMilestones, submittedMilestonesStorageKey]);

  useEffect(() => {
    if (!STUDENT_ID || freePortalApiLocked) {
      setMilestoneEvalsReady(true);
      return undefined;
    }
    let cancelled = false;
    api.evaluations.getMine().then((res) => {
      if (cancelled) return;
      if (res?.success && Array.isArray(res.data)) {
        setServerMilestoneEvals(res.data);
        setSubmittedMilestones((prev) => {
          const next = new Set(prev);
          res.data.forEach((evaluation) => {
            const milestone = String(evaluation?.milestone || '').trim();
            if (!milestone) return;
            const evaluationStudentId = String(evaluation?.studentId || STUDENT_ID || '');
            const evaluationCourse = String(evaluation?.courseName || '').trim().replace(/\s+/g, ' ').toLowerCase();
            if (evaluationStudentId && evaluationCourse) {
              next.add(`${evaluationStudentId}::${evaluationCourse}::${milestone}`);
            }
          });
          return next;
        });
      }
    }).catch(() => { }).finally(() => {
      if (!cancelled) setMilestoneEvalsReady(true);
    });
    return () => { cancelled = true; };
  }, [STUDENT_ID, freePortalApiLocked]);

  // Thẻ mời đánh giá mốc: buổi 1 (GV) | hết khóa (trung tâm → GV trong MỘT modal)
  useEffect(() => {
    if (freeMenu || isFreeStudent) return undefined;
    if (!milestoneEvalsReady) return undefined;
    if (!viewStudent?.id || !viewStudent?.teacherId) return undefined;
    // Đang mở modal - không schedule mở thêm (tránh popup GV trùng sau khi gửi bước trung tâm)
    if (activeMilestone) return undefined;
    setPendingMilestone(null);

    const studentId = String(STUDENT_ID || viewStudent.id || viewStudent._id);
    const normalizeCourse = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const courseName = normalizeCourse(viewStudent.course);
    const idSet = new Set(
      [viewStudent.id, viewStudent._id, STUDENT_ID].filter(Boolean).map((v) => String(v)),
    );
    // `/evaluations/mine` is already scoped to the authenticated student. Some
    // legacy records may omit studentId, so don't reject those records here.
    const matchesStudent = (e) => !e?.studentId || idSet.has(String(e.studentId));
    const matchesCourse = (e) => {
      const saved = normalizeCourse(e?.courseName);
      if (!courseName || !saved) return true;
      return saved === courseName;
    };
    const pool = [...(privateEvaluations || []), ...serverMilestoneEvals];
    const done = (m) => {
      const hasMatchingEvaluation = pool.some((e) => {
        if (!matchesStudent(e)) return false;
        const milestone = String(e?.milestone || '').trim();
        // lesson_1 is a one-time feedback prompt. Legacy records can have a
        // stale course name after a course/enrollment rename.
        if (milestone === m && (m === 'lesson_1' || matchesCourse(e))) return true;
        // Legacy lesson-one evaluations were saved before milestone was added.
        return m === 'lesson_1'
          && (!milestone || milestone === 'manual_feedback')
          && (e?.type === 'admin_feedback' || e?.criteria?.satisfied || e?.criteria?.lessonClear);
      });
      return hasMatchingEvaluation
        || submittedMilestones.has(`${studentId}::${courseName}::${m}`)
        // lesson_1 is a one-time student milestone; older local keys may use
        // the profile id instead of the authenticated account id.
        || (m === 'lesson_1' && [...submittedMilestones].some((key) => (
          key.endsWith('::lesson_1') && key.includes(`::${courseName}::`)
        )));
    };
    let next = null;
    if (Number(viewStudent.completedSessions) === 1 && !done('lesson_1')) {
      next = 'lesson_1';
    } else {
      const total = Number(viewStudent.totalSessions) || 12;
      const completed = Number(viewStudent.completedSessions) || 0;
      if (completed > 0 && completed >= total) {
        const centerDone = done('course_end_center');
        const teacherDone = done('course_end_teacher');
        if (!centerDone || !teacherDone) {
          next = 'course_end';
        }
      }
    }

    if (next && !isMilestoneSnoozed(studentId, next)) setPendingMilestone(next);
    return undefined;
  }, [
    activeMilestone,
    milestoneEvalsReady,
    viewStudent?.completedSessions,
    viewStudent?.id,
    viewStudent?._id,
    viewStudent?.totalSessions,
    viewStudent?.teacherId,
    viewStudent?.course,
    privateEvaluations,
    serverMilestoneEvals,
    submittedMilestones,
    STUDENT_ID,
    freeMenu,
    isFreeStudent,
  ]);

  useEffect(() => {
    setLoginOverlay('milestone', Boolean(activeMilestone));
    return () => setLoginOverlay('milestone', false);
  }, [activeMilestone]);

  const postponeMilestone = (milestone) => {
    snoozeMilestone(String(STUDENT_ID || viewStudent?.id || viewStudent?._id), milestone);
    setPendingMilestone(null);
    setActiveMilestone(null);
  };

  const existingPublicRating = (teacherRatingData?.ratings || []).find(
    (r) => String(r.studentId) === String(STUDENT_ID) && (r.criteria?.stars || r.criteria?.teaching),
  ) || null;
  const courseEndStartStep = (() => {
    if (activeMilestone !== 'course_end' || !viewStudent?.id) return 'center';
    const sid = String(viewStudent.id);
    const idSet = new Set(
      [viewStudent.id, viewStudent._id, STUDENT_ID].filter(Boolean).map((v) => String(v)),
    );
    const courseName = String(viewStudent.course || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const pool = [...(privateEvaluations || []), ...serverMilestoneEvals];
    const hasMilestone = (m) => pool.some((e) => {
      if (!idSet.has(String(e?.studentId || '')) && String(e?.studentId || '') !== sid) return false;
      if (e.milestone !== m) return false;
      const saved = String(e?.courseName || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (!courseName || !saved) return true;
      return saved === courseName;
    });
    const centerDone = hasMilestone('course_end_center');
    const teacherDone = hasMilestone('course_end_teacher');
    if (centerDone && !teacherDone) return 'teacher';
    return 'center';
  })();
  if (!studentData || !viewStudent) return <div className="p-20 text-center text-gray-500">Không tìm thấy học viên.</div>;

  // ── RENDER ──────────────────────────────────────────────────────────────────

  return (
    <div className="bg-transparent font-sans h-full">
      {/* Popup thông báo - hiện 1 lần/ngày */}
      <PopupBanner role="student" />
      <ExpiredPackageBanner />

      {/* Modal đóng học phí (tự động qua SePay) */}
      {noteModalSched && (
        <StudentNoteModal
          schedule={noteModalSched}
          onClose={() => setNoteModalSched(null)}
          onSubmit={async (noteText) => {
            const targetId = String(noteModalSched._id || noteModalSched.id || '');
            const nextNote = String(noteText || '').trim();
            setNoteModalSched(null);
            if (targetId && typeof setSchedulesLocal === 'function') {
              setSchedulesLocal((prev) => (prev || []).map((s) => (
                String(s._id || s.id) === targetId
                  ? { ...s, studentNote: nextNote, hasUnreadStudentNote: Boolean(nextNote) }
                  : s
              )));
            }
            try {
              await api.schedules.update(targetId, {
                studentNote: nextNote,
                hasUnreadStudentNote: Boolean(nextNote),
              });
            } catch (e) {
              console.error('Lỗi khi gửi Note:', e);
            }
          }}
        />
      )}

      {showTuitionModal && (
        <TuitionPaymentModal
          student={studentData}
          onClose={() => setShowTuitionModal(false)}
          onPaid={() => { setShowTuitionModal(false); window.location.reload(); }}
        />
      )}

      {/* Modal cập nhật hồ sơ cá nhân */}
      {showUpdateProfileModal && (
        <StudentProfileUpdateModal
          student={studentData}
          onClose={() => setShowUpdateProfileModal(false)}
        />
      )}

      {/* Modal Nộp bài tập */}
      {activeAssignment && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50 min-w-0">
              <h3 className="font-bold text-base sm:text-lg text-slate-800 flex items-center gap-2 min-w-0">
                <FileUp size={20} className="text-blue-600" /> Nộp bài tập
              </h3>
              <button onClick={() => setActiveAssignment(null)} className="text-slate-400 hover:text-emerald-600 transition-colors p-1 bg-white hover:bg-emerald-50 rounded-xl">
                <XCircle size={24} />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <div className="mb-6">
                <p className="text-xs text-slate-500  font-black tracking-widest mb-1">Tên bài tập</p>
                <p className="font-bold text-slate-800 text-lg">{activeAssignment.title}</p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Link bài làm hoặc Tải file lên</label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="url"
                      placeholder="HTTPS://drive.google.com/... hoặc link file"
                      className="flex-1 border-2 border-slate-200 focus:border-blue-500 rounded-xl px-4 py-3 outline-none transition-all placeholder:text-slate-300 font-medium"
                      value={submissionLink}
                      onChange={(e) => setSubmissionLink(e.target.value)}
                    />
                    <label className="bg-blue-100 hover:bg-blue-200 text-blue-700 px-4 py-3 rounded-xl cursor-pointer transition flex items-center justify-center font-bold sm:w-auto w-full" title="Tải file trực tiếp (Tối đa 3MB)">
                      {isSubmitting ? <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" /> : <FileUp size={20} />}
                      <input type="file" className="hidden" onChange={handleStudentUpload} accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.rar" disabled={isSubmitting} />
                    </label>
                  </div>
                  <p className="text-xs text-slate-400 mt-2 italic">* Tối đa 3MB (PDF, Word, Excel, ZIP, RAR). Nhớ mở quyền truy cập nếu là link Drive.</p>
                </div>
                <button
                  disabled={!submissionLink || isSubmitting}
                  onClick={() => {
                    setIsSubmitting(true);
                    api.assignments.submit(activeAssignment._id, { studentId: STUDENT_ID, teacherId: viewStudent.teacherId, submittedFileUrl: submissionLink })
                      .then(res => {
                        setIsSubmitting(false);
                        if (res.success) {
                          setMyAssignments(prev => prev.map(a => a._id === activeAssignment._id ? { ...a, mySubmission: res.data } : a));
                          setActiveAssignment(null);
                          setSubmissionLink('');
                        } else {
                          window.cmsAlert?.(res.message || 'Nộp bài thất bại', 'error');
                        }
                      }).catch(() => {
                        setIsSubmitting(false);
                        window.cmsAlert?.('Lỗi kết nối khi nộp bài. Vui lòng thử lại.', 'error');
                      });
                  }}
                  className={`w-full ${isFreeStudent ? 'bg-emerald-600 hover:bg-emerald-700 shadow-slate-900/10' : 'bg-emerald-600 hover:bg-emerald-700 shadow-slate-900/10'} disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-xl shadow-lg transition-all active:scale-[0.98] mt-4`}
                >
                  {isSubmitting ? 'Đang nộp...' : 'Xác nhận Nộp bài'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="min-w-0">
        {currentHash && (
          <ClassReminder
            nextClassTime={viewStudent.nextClassTime}
            linkHoc={viewStudent.joinClassUrl}
            courseName={viewStudent.course}
            studentName={viewStudent.name}
          />
        )}


        {/* Topbar removed - using DashboardLayout header */}
        <div className="pt-4 lg:hidden"></div>

        {/* ═══ CONTENT - Switch based on hash ═══ */}
        {freeHashLocked ? (
          <FreeFeatureLock
            title={sectionHash === 'schedule' ? 'Lịch học đang khóa' : 'Mục này đang khóa'}
            description={
              sectionHash === 'schedule'
                ? 'Lịch học trực tiếp 1 kèm 1 cùng Giảng viên chỉ dành cho học viên chính thức hoặc đã đăng ký gói khóa học.'
                : 'Bài tập và tài nguyên học tập chỉ dành cho học viên chính thức hoặc đã đăng ký gói khóa học.'
            }
          />
        ) : sectionHash === 'schedule' ? (
          <StudentLazyScheduleTab
            viewStudent={viewStudent}
            mySchedules={mySchedulesAll}
            enrollments={enrollments}
            activeCourseName={activeCourseName}
            setActiveCourseName={setActiveCourseName}
            setNoteModalSched={setNoteModalSched}
            displayGrades={studyLogs}
          />
        ) : ['materials', 'materials-videos', 'materials-files', 'materials-software', 'materials-assignments', 'exam-scores'].includes(sectionHash) ? (
          <StudentLazyMaterialsTab
            viewStudent={viewStudent}
            studentTrainingForLms={studentTrainingForLms}
            myAssignments={activeAssignments}
            studentTrainingData={studentTrainingData}
            freePortalTrainingData={freePortalTrainingData}
            isFreePortalOnly={freeMenu}
            enrollments={enrollments}
            activeCourseName={activeCourseName}
            setActiveCourseName={setActiveCourseName}
            initialMainTab={{
              materials: 'courses',
              'materials-videos': 'courses',
              'materials-files': 'files',
              'materials-software': 'software',
              'materials-assignments': 'assignments',
              'exam-scores': 'exams',
            }[sectionHash]}
            hideTabBar
            focusAssignmentId={(location.hash.match(/[?&]assignmentId=([^&]+)/) || [])[1] || ''}
          />
        ) : sectionHash === 'evaluation' ? (
          <StudentLazyEvaluationTab
            studentData={{ ...viewStudent, courses: enrollments }}
            evaluatingCourseId={evaluatingCourseId}
            setEvaluatingCourseId={setEvaluatingCourseId}
            STUDENT_ID={STUDENT_ID}
            submitPrivateEvaluation={submitPrivateEvaluation}
            getTeacherRating={getTeacherRating}
            ratingSubmitted={ratingSubmitted}
            setRatingSubmitted={setRatingSubmitted}
            isEditingRating={isEditingRating}
            setIsEditingRating={setIsEditingRating}
            ratingCriteria={ratingCriteria}
            setRatingCriteria={setRatingCriteria}
            ratingComment={ratingComment}
            setRatingComment={setRatingComment}
            RATING_CRITERIA={RATING_CRITERIA}
            rateTeacher={rateTeacher}
            privateEvaluations={privateEvaluations}
            milestoneEvals={serverMilestoneEvals}
            teacherRatingData={teacherRatingData}
            setTeacherRatingData={setTeacherRatingData}
            api={api}
          />
        ) : sectionHash === 'profile' ? (
          <StudentLazyProfileTab
            studentData={studentData}
            sessionGender={session?.gender || ''}
            progressPct={progressPct}
            setShowUpdateProfileModal={setShowUpdateProfileModal}
            setShowTuitionModal={setShowTuitionModal}
          />
        ) : (
          <StudentLazyOverviewTab
            studentData={studentData}
            enrollments={enrollments}
            activeCourseName={activeCourseName}
            setActiveCourseName={setActiveCourseName}
            viewStudent={viewStudent}
            progressPct={progressPct}
            myAssignments={activeAssignments}
            mySchedules={mySchedules}
            studyLogs={scoreLogs}
            ratingPrompt={pendingMilestone && !activeMilestone ? (
              <MilestoneRatingCard
                milestone={pendingMilestone}
                teacherName={viewStudent?.teacher || studentData.teacher}
                onOpen={() => setActiveMilestone(pendingMilestone)}
                onLater={() => postponeMilestone(pendingMilestone)}
              />
            ) : null}
          />
        )}
      </div>

      {activeMilestone && (
        <MilestoneEvaluationModal
          key={activeMilestone}
          milestone={activeMilestone}
          startStep={activeMilestone === 'course_end' ? courseEndStartStep : undefined}
          studentId={STUDENT_ID}
          teacherId={viewStudent?.teacherId || studentData.teacherId}
          teacherName={viewStudent?.teacher || studentData.teacher}
          courseName={viewStudent?.course || studentData.course}
          onClose={() => setActiveMilestone(null)}
          onLater={() => postponeMilestone(activeMilestone)}
          onSubmit={async (payload) => {
            await submitPrivateEvaluation(payload);
            const normalizedCourse = String(payload.courseName || '').trim().replace(/\s+/g, ' ').toLowerCase();
            const submittedStudentId = String(payload.studentId || STUDENT_ID || viewStudent?.id || viewStudent?._id);
            setSubmittedMilestones((prev) => {
              const next = new Set(prev);
              next.add(`${submittedStudentId}::${normalizedCourse}::${payload.milestone}`);
              return next;
            });
            setServerMilestoneEvals((prev) => {
              const rest = (prev || []).filter((e) => !(
                String(e.studentId) === String(payload.studentId)
                && e.milestone === payload.milestone
                && String(e.courseName || '') === String(payload.courseName || '')
              ));
              return [...rest, {
                ...payload,
                studentId: String(payload.studentId),
                comment: payload.comment || '',
              }];
            });
          }}
          rateTeacher={rateTeacher}
          RATING_CRITERIA={RATING_CRITERIA}
          existingPublicRating={existingPublicRating}
          onPublicRated={(criteria, comment) => {
            setRatingSubmitted(true);
            setIsEditingRating(false);
            setRatingCriteria((prev) => ({ ...prev, ...criteria }));
            setRatingComment(comment || '');
            const targetTeacherId = viewStudent?.teacherId || studentData.teacherId;
            if (!targetTeacherId || !api?.evaluations?.getByTeacher) return;
            api.evaluations.getByTeacher(targetTeacherId).then((res) => {
              if (res.success && res.data) {
                const validRatings = res.data.filter((r) => r.criteria && r.criteria.stars);
                const count = validRatings.length;
                const avg = count > 0
                  ? (Math.round((validRatings.reduce((s, r) => s + r.criteria.stars, 0) / count) * 10) / 10)
                  : 0;
                setTeacherRatingData({ avg, count, ratings: res.data });
              }
            }).catch(() => { });
          }}
        />
      )}
    </div>
  );
};

export default StudentDashboard;
