import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import AppSidebar from './AppSidebar';
import BranchFilterDropdown from './BranchFilterDropdown';

const FloatingMessenger = lazy(() => import('./FloatingMessenger'));
import IncomingMessageToast from './IncomingMessageToast';
import WebCallManager from './WebCallManager';
const StudentQuizInviteHost = lazy(() => import('./student/StudentQuizInviteHost'));
const MeetStartAlert = lazy(() => import('./student/MeetStartAlert'));
const StudentAttendanceConfirmModal = lazy(() => import('./student/StudentAttendanceConfirmModal'));
const WelcomeCelebrationOverlay = lazy(() => import('./WelcomeCelebrationOverlay'));
const FreeSurveyModal = lazy(() => import('./student/FreeSurveyModal'));
const LoginInboxAlertPopup = lazy(() => import('./LoginInboxAlertPopup'));
const ClassRoomHost = lazy(() => import('./classRoom/ClassRoom'));
const LearningGoalModal = lazy(() => import('./student/LearningGoalModal'));
import { FloatingMessengerProvider } from '../context/FloatingMessengerContext';
import { useData } from '../context/DataContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../utils/useToast';
import api, { clearWebSettingsCache, resolveMediaUrl, tryRefreshAccessToken } from '../services/api';
import { applyWebSettingsPayload } from '../utils/seasonalSettingsStore';
import {
  Bell, MessageCircle, CheckCircle2, Clock, X, Lock, Eye, EyeOff, ShieldCheck, LogOut,
  Calendar, DollarSign, UserPlus, Zap, BookOpen, Award, Menu, Star,
  Minimize2,
  ClipboardCheck,
} from 'lucide-react';
import DewHeaderSearchAI from './ui/DewHeaderSearchAI';
import { useFocusMode } from '../utils/focusMode';
import { usePracticeSessionActive, setPracticeSessionActive } from '../utils/practiceSessionMode';
import { isStudyLocation } from '../utils/learningGoal';

const OPEN_COMMAND_PALETTE_EVENT = 'cms:open-command-palette';
const CommandPalette = lazy(() => import('./ui/CommandPalette'));

import { formatNotificationStudentMask } from '../utils/studentMask';
import { playDewNotificationSound } from '../utils/dewNotificationSounds';
import { isSoundMuted } from '../utils/sound';
import { LMS_PLAYER_OPEN_EVENT, isLmsPlayerOpen } from '../utils/lmsPlayerOverlay';
import { getMessagingRole } from '../lib/messagingRoles';
import StudentAssignedTeacherModal from './student/StudentAssignedTeacherModal';
import AdminAttendanceDisputeModal from './admin/shared/AdminAttendanceDisputeModal';
import DeferredMount, { IdleMount } from './ui/DeferredMount';
import { useAttendanceConfirmFlush } from '../utils/attendanceConfirmStore';
import { isStudentConfirmExpired } from '../utils/scheduleTime';
import { useAttendanceRealtimeSync } from '../hooks/useAttendanceRealtimeSync';
import { emitTabAttention } from '../utils/tabAttention';
import TeacherRatingDetailModal, {
  getEvaluationIdFromNotif,
  isTeacherRatingNotif,
} from './teacher/TeacherRatingDetailModal';
import TeacherAttendanceConfirmedModal from './teacher/TeacherAttendanceConfirmedModal';
import TeacherStudentNoteModal, {
  isStudentScheduleNoteNotif,
} from './teacher/TeacherStudentNoteModal';
import TeacherPaymentCelebration from './teacher/TeacherPaymentCelebration';
import DailyPracticeReminder from './student/dailyPractice/DailyPracticeReminder';
import { isStudentSchedulesApiBlocked, useFreePortalLock, useFreePortalMenu } from './student/dailyPractice/FreeFeatureLock';
import dailyPracticeApi from '../services/dailyPracticeApi';
import { vnTodayKey } from '../utils/dailyPractice';
import lessonPracticeApi from '../services/lessonPracticeApi';
import { LEARNING_GOAL_CHANGED_EVENT, OPEN_LEARNING_GOAL_EVENT } from '../utils/learningGoal';
import { isFreePortalSelfRegistrationStudent } from '../utils/enrollments';
import { PENDING_TEACHER_QUIZ_DETAIL_KEY } from './teacher/teacherQuizKeys';
import { RATING_CRITERIA } from '../context/useDataRatings';
import NavArrow from './ui/NavArrow';
import { setLoginOverlay, setLoginOverlayCheckPending } from '../utils/loginOverlayGate';
import { resetCoachSpokenSession } from './giasutinhoc24h/DewMascotCoach';
import { hasPermission, PERMISSIONS } from '../constants/permissions';
import PinLockGate from './pinLock/PinLockGate';
import PinLockSettingsModal from './pinLock/PinLockSettingsModal';
import { clearLastActive, setLockedFlag } from '../utils/pinLock';
import {
  isLongNotificationText,
  isPurchaseNotification,
  PurchaseNotificationReceipt,
} from './notifications/PurchaseNotificationReceipt';

const PAGE_TITLES = {
  dashboard: 'Tổng quan',
  students: 'Học viên TT',
  teachers: 'Giảng viên',
  evaluations: 'Đánh giá',
  finance: 'Tài chính',
  training: 'Đào tạo GV',
  'student-training': 'Đào tạo HV',
  'lesson-practice': 'Luyện tập tự do',
  'dewskill-students': 'Học viên GiaSuTinHoc24h',
  'dewskill-classes': 'Quản lý lớp học',
  'daily-practice': 'Luyện tập',
  'lms-xp-settings': 'Điểm XP học bài',
  'subscription-codes': 'Mã kích hoạt & gói',
  'meet-classes': 'Lịch Meet',
  'cert-prep': 'Ôn thi MOS/IC3',
  staff: 'Phân quyền',
  hr: 'Nhân sự',
  analytics: 'Doanh thu',
  settings: 'Cài đặt',
  'device-security': 'Thiết bị & 2FA',
  logs: 'Nhật ký',
  schedule: 'Lịch học',
  materials: 'Tài liệu',
  evaluation: 'Đánh giá',
  profile: 'Hồ sơ',
};

const ROLE_PAGE_TITLES = {
  student: {
    dashboard: 'Tổng quan',
    'courses-catalog': 'Danh mục khóa học',
    schedule: 'Lịch học',
    'lesson-practice': 'Luyện tập tự do',
    'daily-practice': 'Luyện tập',
    'materials-files': 'Bài tập và tài nguyên',
    'materials-software': 'Bài tập và tài nguyên',
    exam: 'Phòng thi',
    evaluation: 'Đánh giá GV',
    profile: 'Hồ sơ',
  },
  teacher: {
    dashboard: 'Tổng quan',
    schedule: 'Lịch dạy',
    students: 'Quản lý học viên',
    assignments: 'Giao bài tập & kiểm tra',
    training: 'Khóa đào tạo',
    finance: 'Tài chính',
    profile: 'Hồ sơ',
  },
};

function isTeacherAttendanceConfirmedNotif(n) {
  if (String(n?.payload?.kind || '') === 'attendance_confirmed') return true;
  return String(n?.title || '').includes('Học viên đã xác nhận điểm danh');
}

function isTeacherAttendanceRejectedNotif(n) {
  const kind = String(n?.payload?.kind || '');
  if (kind === 'attendance_rejected' || kind === 'admin_makeup_rejected') return true;
  const title = String(n?.title || '');
  return title.includes('Buổi học không được tính')
    || title.includes('Buổi điểm danh bù không được tính');
}

function attendancePayloadMissingTeacherOrCa(payload) {
  const name = String(payload?.teacherName || '').trim();
  const hasName = name && name !== 'Giảng viên';
  const hasCa = Boolean(String(payload?.timeRange || '').trim() || payload?.startTime);
  return !hasName || !hasCa;
}

function formatScheduleForConfirmModal(sch) {
  const d = sch?.date ? new Date(sch.date) : null;
  const ok = d && !Number.isNaN(d.getTime());
  const start = sch?.startTime || '';
  const end = sch?.endTime || '';
  const sessionNumber = Number(sch?.sessionOrdinalPreview);
  const totalSessions = Number(sch?.sessionTotalPreview);
  return {
    scheduleId: String(sch?._id || sch?.id || ''),
    teacherName: sch?.teacherName || sch?.teacherId?.name || '',
    weekday: ok ? d.toLocaleDateString('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' }) : '',
    dateLabel: ok ? d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '',
    startTime: start,
    endTime: end,
    timeRange: end ? `${start} - ${end}` : start,
    sessionNumber: Number.isFinite(sessionNumber) && sessionNumber > 0 ? sessionNumber : null,
    totalSessions: Number.isFinite(totalSessions) && totalSessions > 0 ? totalSessions : null,
    course: sch?.course || '',
  };
}

function matchScheduleForAttendanceNotif(list, base) {
  const arr = Array.isArray(list) ? list : [];
  const sid = String(base?.scheduleId || '').trim();
  if (sid) {
    const hit = arr.find((s) => String(s._id || s.id) === sid);
    if (hit) return hit;
  }
  const course = String(base?.course || '').trim().toLowerCase();
  const completed = arr.filter((s) => String(s.status) === 'completed');
  const byCourse = course
    ? completed.filter((s) => String(s.course || '').trim().toLowerCase() === course)
    : completed;
  const pool = byCourse.length ? byCourse : completed;
  if (!pool.length) return null;

  const sessionNo = Number(base?.sessionNumber || base?.completedSessions);
  const sorted = [...pool].sort((a, b) => {
    const da = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (da !== 0) return da;
    return String(a.startTime || '').localeCompare(String(b.startTime || ''));
  });
  if (Number.isFinite(sessionNo) && sessionNo > 0) {
    const byOrdinal = pool.find((s) => Number(s.sessionOrdinalPreview) === sessionNo);
    if (byOrdinal) return byOrdinal;
    if (sorted[sessionNo - 1]) return sorted[sessionNo - 1];
  }
  return sorted[sorted.length - 1] || null;
}

async function enrichAttendancePayloadFromSchedules(base, studentId) {
  if (!attendancePayloadMissingTeacherOrCa(base) || !studentId) return base;
  try {
    const stored = JSON.parse(localStorage.getItem('student_user') || 'null');
    if (isStudentSchedulesApiBlocked(stored)) return base;
  } catch { /* ignore */ }
  try {
    const res = await api.schedules.getByStudent(studentId);
    const sch = matchScheduleForAttendanceNotif(res?.data, base);
    if (!sch) return base;
    const extra = formatScheduleForConfirmModal(sch);
    return {
      ...base,
      ...extra,
      sessionNumber: base.sessionNumber || base.completedSessions || extra.sessionNumber,
      totalSessions: base.totalSessions || base.totalRequired || extra.totalSessions,
      course: base.course || extra.course,
      teacherName: extra.teacherName || base.teacherName,
    };
  } catch {
    return base;
  }
}

function resolvePageTitle(role, pathname, hash) {
  const key = (hash || '').replace('#', '');
  if (key && ROLE_PAGE_TITLES[role]?.[key]) return ROLE_PAGE_TITLES[role][key];
  if (key && PAGE_TITLES[key]) return PAGE_TITLES[key];
  if (pathname.includes('/inbox')) return 'Hộp thư';
  if (pathname.includes('/feed')) return 'Bảng tin';
  if (pathname.includes('/news')) return 'Tin tức';
  if (pathname.includes('/support')) return 'Hỗ trợ';
  if (pathname.includes('/center-info')) return 'Liên hệ Trung tâm';
  if (pathname.includes('/notifications')) return 'Thông báo';
  if (pathname.includes('/bi')) return 'BI Dashboard';
  if (pathname.includes('/files')) return 'Quản lý file';
  if (pathname.includes('/backups')) return 'Sao lưu';
  if (pathname.includes('/monitoring')) return 'Monitoring';
  if (pathname.includes('/ai')) return 'AI Center';
  if (pathname.includes('/workflows')) return 'Workflow';
  if (pathname.includes('/builder')) return 'Form & Report';
  if (pathname.includes('/tenants')) return 'Multi-tenant';
  if (pathname.includes('/exam')) return 'Phòng thi';
  if (pathname.includes('/cert-prep')) return 'Ôn thi MOS/IC3';
  if (pathname.includes('/courses')) return 'Danh mục khóa học';
  if (pathname.includes('/lesson-practice')) return 'Bài học';
  if (pathname.includes('/xp-shop')) return 'Cửa hàng XP';
  if (pathname.includes('/daily-practice')) return 'Luyện tập';
  if (pathname.includes('/test')) return 'Bài test';
  if (pathname.includes('/finance')) return 'Tài chính';
  if (role === 'admin') return 'Quản trị';
  return 'Tổng quan';
}

const getNotifStyle = (type, role = '') => {
  switch (String(type || '').toUpperCase()) {
    case 'FINANCE':
      return { icon: DollarSign, color: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-200', label: 'Tài chính' };
    case 'STUDENT':
    case 'COURSE':
      return { icon: UserPlus, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100', label: 'Khóa học' };
    case 'SCHEDULE':
      return { icon: Calendar, color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-100', label: role === 'student' ? 'Lịch học' : 'Lịch dạy' };
    case 'EXAM':
      return { icon: Award, color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-100', label: 'Thi' };
    case 'EVALUATION':
    case 'GRADE':
      return { icon: Star, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100', label: 'Đánh giá' };
    case 'ADMIN':
      return { icon: Zap, color: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-200', label: 'Admin' };
    case 'SYSTEM':
      return { icon: Zap, color: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-200', label: 'Hệ thống' };
    case 'NEWS':
      return { icon: Bell, color: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-200', label: 'Tin tức' };
    case 'TRAINING':
      return { icon: BookOpen, color: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-100', label: 'Đào tạo' };
    default:
      return { icon: Bell, color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-100', label: 'Thông báo' };
  }
};

const formatTime = (date) => {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return String(date);
  const now = new Date();
  const diffMs = now - d;
  if (diffMs < 0) return 'Vừa xong';
  if (diffMs < 60000) return 'Vừa xong';
  if (diffMs < 3600000) return `${Math.floor(diffMs / 60000)} phút trước`;
  if (diffMs < 86400000) return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};

const DashboardLayout = ({ role, session, onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { focusMode, setFocusMode } = useFocusMode();
  const practiceSessionActive = usePracticeSessionActive();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileFooterHiddenRouteKey, setMobileFooterHiddenRouteKey] = useState(null);
  const [mobileFooterInputFocused, setMobileFooterInputFocused] = useState(false);
  const mobileFooterRouteKey = `${location.pathname}${location.hash}`;
  const mobileFooterVisible = mobileFooterHiddenRouteKey !== mobileFooterRouteKey;
  const [brandLogo, setBrandLogo] = useState('');
  const [giaSuTinHoc24hBrandLogo, setGiaSuTinHoc24hBrandLogo] = useState('');
  const handleBrandLogoChange = useCallback((payload) => {
    if (typeof payload === 'string') {
      setBrandLogo(payload);
      return;
    }
    if (payload && typeof payload === 'object') {
      if (payload.centerWeb !== undefined) setBrandLogo(payload.centerWeb || '');
      if (payload.giaSuTinHoc24hWeb !== undefined) setGiaSuTinHoc24hBrandLogo(payload.giaSuTinHoc24hWeb || '');
    }
  }, []);
  const studentForPortalUi = session || (() => {
    try {
      return JSON.parse(localStorage.getItem('student_user') || 'null');
    } catch {
      return null;
    }
  })();
  const freeMenuFromData = useFreePortalMenu(studentForPortalUi);
  const freePortalLocked = useFreePortalLock(studentForPortalUi);
  const isFreeTierAiStudent = role === 'student' && Boolean(freeMenuFromData && freePortalLocked);
  const isFreePortalStudent = role === 'student' && Boolean(
    freeMenuFromData
    || studentForPortalUi?.freePortal === true
    || studentForPortalUi?.accountType === 'dewskill'
    || isFreePortalSelfRegistrationStudent(studentForPortalUi)
  );
  useEffect(() => {
    const root = document.documentElement;
    if (isFreePortalStudent) {
      root.setAttribute('data-free-portal-student', 'true');
    } else {
      root.removeAttribute('data-free-portal-student');
    }
    document.body.setAttribute('data-theme', isFreePortalStudent ? 'giasutinhoc24h' : 'center');
    return () => {
      root.removeAttribute('data-free-portal-student');
      document.body.removeAttribute('data-theme');
    };
  }, [isFreePortalStudent]);
  useEffect(() => {
    if (focusMode && role === 'student' && !isStudyLocation(location.pathname, location.hash)) {
      setFocusMode(false);
    }
  }, [focusMode, role, location.pathname, location.hash, setFocusMode]);
  useEffect(() => () => setFocusMode(false), [setFocusMode]);
  useEffect(() => {
    if (practiceSessionActive && !isStudyLocation(location.pathname, location.hash)) {
      setPracticeSessionActive(false);
    }
  }, [practiceSessionActive, location.pathname, location.hash]);
  useEffect(() => () => setPracticeSessionActive(false), []);
  useEffect(() => {
    if (practiceSessionActive) {
      setMobileNavOpen(false);
    }
  }, [practiceSessionActive]);
  const scrollPositions = useRef(new WeakMap());
  const focusRestoreTimer = useRef(null);
  const [ratingDetail, setRatingDetail] = useState(null);
  const [ratingDetailLoading, setRatingDetailLoading] = useState(false);
  const [ratingDetailError, setRatingDetailError] = useState('');
  const [adminQuickPopup, setAdminQuickPopup] = useState(null);
  const [lmsPlayerOpen, setLmsPlayerOpen] = useState(() => isLmsPlayerOpen());
  const [lmsPlayerOpenedAt, setLmsPlayerOpenedAt] = useState(null);
  const { socket, unreadNotificationCount } = useSocket() || {};
  useEffect(() => {
    if (!socket?.on) return undefined;
    const onWebSettingsUpdated = (data) => {
      if (!data || typeof data !== 'object') return;
      clearWebSettingsCache();
      applyWebSettingsPayload(data);
      if (data.logoUrl !== undefined) {
        const raw = String(data.logoUrl || '').trim();
        setBrandLogo(raw ? (resolveMediaUrl(raw) || raw) : '');
      }
      if (data.dewskillLogoUrl !== undefined) {
        const raw = String(data.dewskillLogoUrl || '').trim();
        setGiaSuTinHoc24hBrandLogo(raw ? (resolveMediaUrl(raw) || raw) : '');
      }
    };
    socket.on('web-settings:updated', onWebSettingsUpdated);
    return () => socket.off('web-settings:updated', onWebSettingsUpdated);
  }, [socket]);
  const { students, teachers, schedules, isRefetching, triggerBackgroundSync, notifications: allNotifications, markNotificationRead, getConversations } = useData();
  const API = import.meta.env.VITE_API_URL || (import.meta.env.VITE_API_URL || "");
  const myId = String(session?.id || session?._id || '');
  const isSupportAccount = session?.adminRole === 'SUPPORT' || session?.role === 'support';
  const isStaffAccount = session?.role === 'staff'
    || session?.adminRole === 'STAFF'
    || isSupportAccount;
  const canManageStudentAdminPopups = hasPermission(session, PERMISSIONS.MANAGE_STUDENTS);
  const canManageAttendanceAdminPopups = canManageStudentAdminPopups
    || hasPermission(session, PERMISSIONS.MANAGE_SCHEDULE);
  const canViewEvaluationNotifications = hasPermission(session, PERMISSIONS.VIEW_EVALUATIONS);
  useAttendanceConfirmFlush({
    enabled: role === 'teacher',
    teacherId: myId,
  });
  useAttendanceRealtimeSync({
    enabled: role === 'teacher' || role === 'admin' || role === 'staff' || role === 'student',
    myId,
    role,
  });

  const openTeacherRatingDetail = async (notifOrIds = {}) => {
    const evaluationId = notifOrIds.evaluationId
      || getEvaluationIdFromNotif(notifOrIds)
      || null;
    const studentId = notifOrIds.studentId || notifOrIds.payload?.studentId || null;
    const teacherId = myId;
    if (!teacherId) return;

    setRatingDetailLoading(true);
    setRatingDetailError('');
    setRatingDetail(null);
    try {
      const res = await api.evaluations.getByTeacher(teacherId);
      const list = (res?.success && Array.isArray(res.data)) ? res.data : [];
      const found = list.find((e) => String(e.id || e._id) === String(evaluationId))
        || list.find((e) => studentId && String(e.studentId) === String(studentId))
        || (list.length === 1 ? list[0] : null);
      if (!found) {
        setRatingDetailError('Không tìm thấy nội dung đánh giá.');
      } else {
        setRatingDetail(found);
      }
    } catch {
      setRatingDetailError('Không tải được đánh giá. Thử lại sau.');
    } finally {
      setRatingDetailLoading(false);
    }
  };

  useEffect(() => {
    const onOpen = (e) => {
      openTeacherRatingDetail(e.detail || {});
    };
    window.addEventListener('open-teacher-rating', onOpen);
    return () => window.removeEventListener('open-teacher-rating', onOpen);
  }, [myId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep-link ?evaluationId= từ thông báo
  useEffect(() => {
    if (role !== 'teacher' || !myId) return;
    try {
      const params = new URLSearchParams(location.search || '');
      const evaluationId = params.get('evaluationId');
      if (!evaluationId) return;
      openTeacherRatingDetail({ evaluationId });
      params.delete('evaluationId');
      const next = params.toString();
      navigate({ pathname: location.pathname, search: next ? `?${next}` : '', hash: location.hash }, { replace: true });
    } catch { /* ignore */ }
  }, [role, myId, location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.documentElement.classList.add('cms-app-shell');
    document.body.classList.add('cms-app-shell');
    return () => {
      document.documentElement.classList.remove('cms-app-shell');
      document.body.classList.remove('cms-app-shell');
    };
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const onBlog = (payload) => {
      if (payload?.targetAudience) {
        if (role === 'teacher' && payload.targetAudience === 'student') return;
        if (role === 'student' && payload.targetAudience === 'teacher') return;
      }
      const title = payload?.title ? `Có bài viết mới: '${payload.title}'` : 'Có bài viết mới';
      toast.info(title);
    };
    socket.on('blog:published', onBlog);
    return () => socket.off('blog:published', onBlog);
  }, [socket, toast, role]);

  useEffect(() => {
    const key = `${role}_user`;
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '{}');
      if (stored && !stored.token && session?.sbd) {
        if (stored.refreshToken) {
          void tryRefreshAccessToken().catch((error) => {
            console.warn('Unable to refresh the stored access token:', error);
          });
        }
      }
    } catch {
      // The persisted session is optional; the in-memory session remains usable.
    }
  }, []);

  const sessionTeacherId = session?.id || session?._id;

  const currentTeacher = role === 'teacher' && sessionTeacherId
    ? teachers.find(t => String(t.id) === String(sessionTeacherId))
    : null;

  // ⭐ Fix: Chuyển sang logic "Pessimistic" (Mặc định là Pending trừ khi có bằng chứng là Active)
  // Việc này giúp tránh bị "Flash" mở khóa menu khi login (do data chưa load kịp)
  const isTeacherPending = (role === 'teacher' && sessionTeacherId) ? (
    String(session?.status || '').toLowerCase() !== 'active' &&
    (!currentTeacher || String(currentTeacher.status || '').toLowerCase() !== 'active')
  ) : false;

  useEffect(() => {
    if (role !== 'teacher' || !sessionTeacherId) return;
    if (window.location.pathname.includes('/teacher/test')) return;

    // Nếu hệ thống đang tải hoặc currentTeacher chưa có nhưng session lại nói là active/pending thì CHỜ.
    const isLocalStatusValid = ['pending', 'active', 'locked'].includes(String(session?.status).toLowerCase());
    if (isRefetching || (!currentTeacher && isLocalStatusValid)) return;

    const currentStatus = currentTeacher?.status || session?.status;
    if (currentStatus === undefined || currentStatus === '') return;

    const allowed = ['pending', 'active'];
    const s = String(currentStatus).toLowerCase();

    // Khóa / chờ chấm: chuyển sang trang test thay vì đá ra login
    if (!allowed.includes(s)) {
      navigate('/teacher/test', { replace: true });
    }
  }, [currentTeacher, role, session, sessionTeacherId, isRefetching, navigate]);

  useEffect(() => {
    if (role !== 'teacher' || !sessionTeacherId) return;

    const isLocalStatusValid = String(session?.status).toLowerCase();
    if (isRefetching || (!currentTeacher && isLocalStatusValid)) return;

    const status = String(currentTeacher?.status || session?.status || '').toLowerCase();
    if (!status) return;

    const path = location.pathname || '';
    const onTest = path.includes('/teacher/test');

    // Pending / locked: chỉ được trang bài test
    if ((status === 'pending' || status === 'locked') && !onTest) {
      navigate('/teacher/test', { replace: true });
      return;
    }
    // Active: không ở trang Test
    if (status === 'active' && onTest) {
      navigate('/teacher', { replace: true });
    }
  }, [currentTeacher?.status, session?.status, role, sessionTeacherId, navigate, isRefetching, location.pathname]);

  // Admin/staff + HV lần đầu: mở đổi MK ngay. GV: đổi thủ công ở Hồ sơ/menu.
  // Giữ gate pending để QC/tin nhắn không đè trong lúc chờ mở modal.
  // Lưu ý: /student/exam/:id nằm ngoài layout → quay lại remount; phải tin localStorage/sessionStorage
  // nếu đã đổi MK/chào mừng, vì App session có thể còn stale.
  const firstLoginDoneKey = React.useMemo(() => {
    const uid = session?.id || session?._id || '';
    return uid ? `cms_first_login_pw_done_${uid}` : '';
  }, [session?.id, session?._id]);
  const readStoredSessionFlags = React.useCallback(() => {
    try {
      const key = `${role === 'staff' ? 'staff' : role}_user`;
      return JSON.parse(localStorage.getItem(key) || '{}');
    } catch {
      return {};
    }
  }, [role]);
  const [mustResetPwDone, setMustResetPwDone] = useState(() => {
    try {
      const uid = session?.id || session?._id || '';
      if (uid && sessionStorage.getItem(`cms_first_login_pw_done_${uid}`) === '1' && session?.mustChangePassword !== true) return true;
      const stored = JSON.parse(localStorage.getItem(`${role === 'staff' ? 'staff' : role}_user`) || '{}');
      if (stored?.mustChangePassword === false) return true;
    } catch { /* ignore */ }
    return session?.mustChangePassword !== true;
  });
  useEffect(() => {
    const stored = readStoredSessionFlags();
    const uid = session?.id || session?._id;
    // Đồng bộ App session nếu localStorage đã ghi nhận xong welcome / reset password
    if (uid && (
      (session?.isFirstLogin === true && stored.isFirstLogin === false)
      || (session?.mustChangePassword === true && stored.mustChangePassword === false)
      || (session?.showWelcomeCelebration === true && stored.showWelcomeCelebration === false)
    )) {
      window.dispatchEvent(new CustomEvent('cms:session-patched', {
        detail: {
          id: uid,
          _id: uid,
          ...(stored.isFirstLogin === false ? { isFirstLogin: false } : {}),
          ...(stored.mustChangePassword === false ? { mustChangePassword: false } : {}),
          ...(stored.showWelcomeCelebration === false ? { showWelcomeCelebration: false } : {}),
        },
      }));
    }
    const done = session?.mustChangePassword !== true || stored.mustChangePassword === false;
    setMustResetPwDone(done);
  }, [
    session?.isFirstLogin,
    session?.mustChangePassword,
    session?.showWelcomeCelebration,
    session?.id,
    session?._id,
    readStoredSessionFlags,
  ]);
  useEffect(() => {
    const onDone = () => {
      setMustResetPwDone(true);
      if (firstLoginDoneKey) {
        try { sessionStorage.setItem(firstLoginDoneKey, '1'); } catch { /* ignore */ }
      }
    };
    window.addEventListener('cms:first-login-password-done', onDone);
    return () => window.removeEventListener('cms:first-login-password-done', onDone);
  }, [firstLoginDoneKey]);
  useEffect(() => {
    const stored = readStoredSessionFlags();
    const mustResetPw = session?.mustChangePassword === true && stored.mustChangePassword !== false && !mustResetPwDone;
    setLoginOverlay('change-password-pending', mustResetPw);
    if (!mustResetPw) return undefined;
    const timer = setTimeout(() => {
      window.dispatchEvent(new CustomEvent('open-change-password-modal'));
    }, 120);
    return () => clearTimeout(timer);
  }, [session?.mustChangePassword, mustResetPwDone, readStoredSessionFlags]);

  const [showWelcomeCelebration, setShowWelcomeCelebration] = useState(false);
  const [freeSurveyClosed, setFreeSurveyClosed] = useState(false);
  const [freeUnlockShow, setFreeUnlockShow] = useState(null);
  const finishFreeFireworks = useCallback(() => {
    setFreeUnlockShow(null);
  }, []);
  const welcomeMarkedRef = React.useRef(false);
  const [courseCelebration, setCourseCelebration] = useState(null);
  const courseCelebrationTimerRef = React.useRef(null);
  const [starBonusCelebration, setStarBonusCelebration] = useState(null);
  const [learningGoalData, setLearningGoalData] = useState(null);
  const [learningGoalOpen, setLearningGoalOpen] = useState(false);
  const [teacherPaymentNotices, setTeacherPaymentNotices] = useState([]);
  const teacherPaymentCelebration = teacherPaymentNotices[0] || null;
  const starBonusShownRef = React.useRef(new Set());
  const [attendanceConfirm, setAttendanceConfirm] = useState(null);
  const [attendanceConfirmBusy, setAttendanceConfirmBusy] = useState(false);
  const attendanceConfirmRevisionRef = React.useRef(0);
  const [attendanceDispute, setAttendanceDispute] = useState(null);
  const [attendanceDisputeBusy, setAttendanceDisputeBusy] = useState(false);
  const [teacherAttendanceConfirm, setTeacherAttendanceConfirm] = useState(null);
  const teacherRejectPopupShownRef = React.useRef(new Set());
  const [studentNotePopup, setStudentNotePopup] = useState(null);
  const studentNotePopupLive = React.useMemo(() => {
    if (!studentNotePopup) return null;
    if (studentNotePopup.deleted) return studentNotePopup;
    const sid = String(studentNotePopup.scheduleId || '');
    const sch = sid
      ? (schedules || []).find((s) => String(s._id || s.id) === sid)
      : null;
    if (!sch) return studentNotePopup;
    const liveNote = String(sch.studentNote || '').trim();
    if (!liveNote) return { ...studentNotePopup, studentNote: '', deleted: true };
    return { ...studentNotePopup, studentNote: liveNote, deleted: false };
  }, [studentNotePopup, schedules]);

  const starBonusSeenKey = React.useCallback((teacherId, month) => (
    `star_bonus_celeb_${teacherId}_${month}`
  ), []);

  const markStarBonusSeen = React.useCallback((teacherId, month) => {
    if (!teacherId || !month) return;
    const key = starBonusSeenKey(teacherId, month);
    starBonusShownRef.current.add(key);
    try { localStorage.setItem(key, '1'); } catch { /* ignore */ }
  }, [starBonusSeenKey]);

  const hasSeenStarBonus = React.useCallback((teacherId, month) => {
    if (!teacherId || !month) return true;
    const key = starBonusSeenKey(teacherId, month);
    if (starBonusShownRef.current.has(key)) return true;
    try {
      if (localStorage.getItem(key) === '1') {
        starBonusShownRef.current.add(key);
        return true;
      }
    } catch { /* ignore */ }
    return false;
  }, [starBonusSeenKey]);

  const teacherRejectSeenKey = React.useCallback((teacherId, scheduleId) => (
    `teacher_att_reject_seen_${teacherId}_${scheduleId}`
  ), []);

  const hasSeenTeacherReject = React.useCallback((teacherId, scheduleId) => {
    if (!teacherId || !scheduleId) return false;
    const key = teacherRejectSeenKey(teacherId, scheduleId);
    if (teacherRejectPopupShownRef.current.has(key)) return true;
    try {
      if (localStorage.getItem(key) === '1') {
        teacherRejectPopupShownRef.current.add(key);
        return true;
      }
    } catch { /* ignore */ }
    return false;
  }, [teacherRejectSeenKey]);

  const markTeacherRejectSeen = React.useCallback((teacherId, scheduleId, notifId) => {
    if (teacherId && scheduleId) {
      const key = teacherRejectSeenKey(teacherId, scheduleId);
      teacherRejectPopupShownRef.current.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* ignore */ }
    }
    if (notifId && typeof markNotificationRead === 'function') {
      markNotificationRead(notifId);
    }
  }, [teacherRejectSeenKey, markNotificationRead]);

  const dismissTeacherAttendanceConfirm = React.useCallback(() => {
    const p = teacherAttendanceConfirm;
    if (p?.rejected) {
      markTeacherRejectSeen(
        myId,
        String(p.scheduleId || ''),
        p.notifId || p.notificationId || '',
      );
    }
    setTeacherAttendanceConfirm(null);
  }, [teacherAttendanceConfirm, markTeacherRejectSeen, myId]);

  const queueStarBonusCelebration = React.useCallback((raw) => {
    if (!raw?.month) return;
    const teacherId = String(raw.teacherId || myId || '');
    if (teacherId && myId && teacherId !== myId) return;
    if (hasSeenStarBonus(myId || teacherId, raw.month)) return;
    setStarBonusCelebration({
      month: String(raw.month),
      monthLabel: raw.monthLabel || '',
      amount: Number(raw.amount) || 0,
      minStudents: raw.minStudents,
      minStars: raw.minStars,
      teacherId: myId || teacherId,
    });
  }, [myId, hasSeenStarBonus]);

  const queueCourseCelebration = React.useCallback((raw) => {
    if (!raw) return;
    if (courseCelebrationTimerRef.current) {
      clearTimeout(courseCelebrationTimerRef.current);
      courseCelebrationTimerRef.current = null;
    }
    const payload = {
      courseName: raw.courseName || raw.course || 'khóa học',
      enrollmentId: raw.enrollmentId || null,
      completedSessions: raw.completedSessions,
      totalRequired: raw.totalRequired,
      showAfter: raw.showAfter || null,
    };
    const afterMs = payload.showAfter ? new Date(payload.showAfter).getTime() : 0;
    const delay = Number.isFinite(afterMs) ? Math.max(0, afterMs - Date.now()) : 0;
    if (delay <= 0) {
      setCourseCelebration(payload);
      return;
    }
    courseCelebrationTimerRef.current = setTimeout(() => {
      courseCelebrationTimerRef.current = null;
      setCourseCelebration(payload);
    }, delay);
  }, []);

  useEffect(() => () => {
    if (courseCelebrationTimerRef.current) clearTimeout(courseCelebrationTimerRef.current);
  }, []);

  useEffect(() => {
    if (role !== 'student' && role !== 'teacher') return;
    if (role === 'student' && session?.freePortal === true && session?.freeUnlocked !== true) {
      setShowWelcomeCelebration(false);
      return;
    }
    if (session?.showWelcomeCelebration !== true) {
      setShowWelcomeCelebration(false);
      return;
    }
    try {
      const key = `${role === 'staff' ? 'staff' : role}_user`;
      const stored = JSON.parse(localStorage.getItem(key) || '{}');
      if (stored.showWelcomeCelebration === false) {
        setShowWelcomeCelebration(false);
        return;
      }
    } catch { /* ignore */ }
    setShowWelcomeCelebration(true);
  }, [role, session?.freePortal, session?.freeUnlocked, session?.showWelcomeCelebration, session?.id, session?._id]);

  useEffect(() => {
    setFreeSurveyClosed(false);
  }, [session?.id, session?._id]);

  useEffect(() => {
    const onUnlock = () => {
      if (role !== 'student' || session?.freePortal !== true || session?.freeUnlocked === true) return;
      setFreeUnlockShow('fireworks');
    };
    window.addEventListener('free-portal-unlocked', onUnlock);
    return () => window.removeEventListener('free-portal-unlocked', onUnlock);
  }, [role, session?.freePortal, session?.freeUnlocked]);

  const surveySkippedStorage = (() => {
    try {
      return localStorage.getItem(`dewskill_free_survey_skipped:${myId || 'guest'}`) === '1';
    } catch {
      return false;
    }
  })();

  const showFreeSurvey = role === 'student'
    && session?.freePortal === true
    && session?.needsFreeSurvey !== false
    && !freeSurveyClosed
    && !surveySkippedStorage;

  useEffect(() => {
    if (role !== 'student') return;
    const pending = session?.pendingCourseCelebration;
    if (!pending?.courseName && !pending?.enrollmentId) return;
    if (showWelcomeCelebration) return;
    queueCourseCelebration(pending);
  }, [role, session?.pendingCourseCelebration, showWelcomeCelebration, session?.id, session?._id, queueCourseCelebration]);

  useEffect(() => {
    if (!socket || role !== 'student') return undefined;
    const onCourseCelebration = (payload) => {
      if (!payload) return;
      if (String(payload.studentId || '') && myId && String(payload.studentId) !== myId) return;
      queueCourseCelebration(payload);
    };
    const onPortalLocked = (payload) => {
      if (payload?.studentId && myId && String(payload.studentId) !== String(myId)) return;
      window.dispatchEvent(new CustomEvent('free-portal-locked', { detail: payload }));
      window.dispatchEvent(new CustomEvent('cms:subscription-updated', { detail: { ...(payload || {}), freeUnlocked: false } }));
    };
    const onPortalUnlocked = (payload) => {
      if (payload?.studentId && myId && String(payload.studentId) !== String(myId)) return;
      window.dispatchEvent(new CustomEvent('free-portal-unlocked', { detail: payload }));
      window.dispatchEvent(new CustomEvent('cms:subscription-updated', { detail: { ...(payload || {}), freeUnlocked: true } }));
    };
    const onSubscriptionUpdated = (payload) => {
      if (payload?.studentId && myId && String(payload.studentId) !== String(myId)) return;
      if (payload?.freeUnlocked === true) {
        window.dispatchEvent(new CustomEvent('free-portal-unlocked', { detail: payload }));
      } else if (payload?.freeUnlocked === false) {
        window.dispatchEvent(new CustomEvent('free-portal-locked', { detail: payload }));
      }
      window.dispatchEvent(new CustomEvent('cms:subscription-updated', { detail: payload }));
    };
    socket.on('course:celebration', onCourseCelebration);
    socket.on('free-portal-locked', onPortalLocked);
    socket.on('free-portal-unlocked', onPortalUnlocked);
    socket.on('subscription:updated', onSubscriptionUpdated);
    return () => {
      socket.off('course:celebration', onCourseCelebration);
      socket.off('free-portal-locked', onPortalLocked);
      socket.off('free-portal-unlocked', onPortalUnlocked);
      socket.off('subscription:updated', onSubscriptionUpdated);
    };
  }, [socket, role, myId, queueCourseCelebration]);

  useEffect(() => {
    if (!socket || role !== 'teacher') return undefined;
    const onStarBonus = (payload) => {
      if (!payload) return;
      queueStarBonusCelebration(payload);
    };
    socket.on('teacher:star-bonus-celebration', onStarBonus);
    return () => { socket.off('teacher:star-bonus-celebration', onStarBonus); };
  }, [socket, role, queueStarBonusCelebration]);

  // HV: chỉ tự động mở popup khi HẾT THỜI GIAN MỤC TIÊU (goal?.expired === true).
  // Khi chưa có mục tiêu hoặc đang trong kỳ mục tiêu: không tự bật (học viên muốn đổi thì tự vào đổi).
  const learningGoalDismissedKey = React.useCallback(
    (endsAt) => (myId ? `cms_goal_expired_dismissed:${myId}:${endsAt || ''}` : ''),
    [myId]
  );
  const [learningGoalLoaded, setLearningGoalLoaded] = useState(false);
  const learningGoalRef = React.useRef(null);
  learningGoalRef.current = learningGoalData?.goal || null;
  useEffect(() => {
    if (role !== 'student' || !myId) {
      setLearningGoalLoaded(true);
      return undefined;
    }
    let cancelled = false;
    setLearningGoalLoaded(false);
    lessonPracticeApi.student.learningGoal()
      .then((res) => { if (!cancelled) setLearningGoalData(res?.data || { goal: null }); })
      .catch(() => { })
      .finally(() => { if (!cancelled) setLearningGoalLoaded(true); });
    const onOpen = () => setLearningGoalOpen(true);
    const onChanged = (event) => { if (event.detail) setLearningGoalData(event.detail); };
    const onPartCompleted = () => {
      if (session?.freePortal === true || session?.accountType === 'dewskill') return;
      if (typeof document !== 'undefined' && document.body.style.overflow === 'hidden') return;
      if (learningGoalRef.current) return;
      const key = `cms_goal_first_prompted:${myId}`;
      try {
        if (localStorage.getItem(key) === '1') return;
        localStorage.setItem(key, '1');
      } catch { /* ignore */ }
      setLearningGoalOpen(true);
    };
    window.addEventListener(OPEN_LEARNING_GOAL_EVENT, onOpen);
    window.addEventListener(LEARNING_GOAL_CHANGED_EVENT, onChanged);
    window.addEventListener('cms:part-completed', onPartCompleted);
    return () => {
      cancelled = true;
      window.removeEventListener(OPEN_LEARNING_GOAL_EVENT, onOpen);
      window.removeEventListener(LEARNING_GOAL_CHANGED_EVENT, onChanged);
      window.removeEventListener('cms:part-completed', onPartCompleted);
    };
  }, [role, myId]);

  useEffect(() => {
    if (role !== 'student' || !learningGoalData || learningGoalOpen) return;
    if (showWelcomeCelebration || courseCelebration) return;
    const goal = learningGoalData.goal;
    // CHỈ HIỂN THỊ KHI HẾT THỜI GIAN MỤC TIÊU:
    if (!goal || !goal.expired) return;
    try {
      const dismissKey = learningGoalDismissedKey(goal.endsAt);
      if (dismissKey && (sessionStorage.getItem(dismissKey) === '1' || localStorage.getItem(dismissKey) === '1')) {
        return;
      }
    } catch { /* ignore */ }
    setLearningGoalOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tự mở một lần khi hết hạn mục tiêu
  }, [role, learningGoalData, showWelcomeCelebration, courseCelebration, learningGoalDismissedKey]);

  const closeLearningGoal = React.useCallback(() => {
    setLearningGoalOpen(false);
    try {
      const goal = learningGoalData?.goal;
      if (goal?.expired) {
        const dismissKey = learningGoalDismissedKey(goal.endsAt);
        if (dismissKey) {
          sessionStorage.setItem(dismissKey, '1');
          localStorage.setItem(dismissKey, '1');
        }
      }
    } catch { /* ignore */ }
  }, [learningGoalData, learningGoalDismissedKey]);

  // HV: nhắc luyện tập hằng ngày - một lần mỗi ngày, sau popup chào mừng / mục tiêu học, khi hôm nay chưa luyện.
  const [dailyReminder, setDailyReminder] = useState(null);
  const [dailyReminderOpen, setDailyReminderOpen] = useState(false);
  const [dailyReminderLoaded, setDailyReminderLoaded] = useState(false);
  const dailyReminderKey = myId ? `cms_daily_practice_reminder:${myId}` : '';

  useEffect(() => {
    if (role !== 'student' || !myId) {
      setDailyReminderLoaded(true);
      return undefined;
    }
    let cancelled = false;
    setDailyReminderLoaded(false);
    dailyPracticeApi.student.overview()
      .then((data) => { if (!cancelled) setDailyReminder(data || null); })
      .catch(() => { })
      .finally(() => { if (!cancelled) setDailyReminderLoaded(true); });
    return () => { cancelled = true; };
  }, [role, myId]);

  useEffect(() => {
    const checking = role === 'student' && Boolean(myId) && (!learningGoalLoaded || !dailyReminderLoaded);
    setLoginOverlayCheckPending('dashboard-student-reminders', checking);
    return () => setLoginOverlayCheckPending('dashboard-student-reminders', false);
  }, [role, myId, learningGoalLoaded, dailyReminderLoaded]);

  useEffect(() => {
    if (role !== 'student' || !dailyReminder || dailyReminderOpen || !dailyReminderKey) return;
    if (showWelcomeCelebration || courseCelebration || learningGoalOpen || !learningGoalData) return;
    if (dailyReminder.stats?.playedToday || !dailyReminder.topics?.length) return;
    if (location.pathname.startsWith('/student/daily-practice')) return;
    const goal = learningGoalData.goal;
    try {
      const dismissKey = learningGoalDismissedKey(goal?.endsAt);
      const goalPromptPending = Boolean(goal?.expired && (!dismissKey || !localStorage.getItem(dismissKey)));
      if (goalPromptPending) return;
      if (localStorage.getItem(dailyReminderKey) === vnTodayKey()) return;
      localStorage.setItem(dailyReminderKey, vnTodayKey());
    } catch { return; }
    setDailyReminderOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ xét lại khi các popup khác đóng / dữ liệu về
  }, [role, dailyReminder, learningGoalOpen, learningGoalData, showWelcomeCelebration, courseCelebration, learningGoalDismissedKey]);

  // GV: mỗi phiếu lương đã chi hiện popup đúng một lần - kể cả khi GV offline lúc Admin chi.
  const enqueueTeacherPaymentNotices = React.useCallback((notices) => {
    const incoming = (Array.isArray(notices) ? notices : [notices]).filter((notice) => notice?.id);
    if (!incoming.length) return;
    setTeacherPaymentNotices((queue) => {
      const known = new Set(queue.map((notice) => notice.id));
      const fresh = incoming.filter((notice) => !known.has(notice.id));
      return fresh.length ? [...queue, ...fresh] : queue;
    });
  }, []);

  const dismissTeacherPaymentNotice = React.useCallback(() => {
    const currentId = teacherPaymentCelebration?.id;
    if (!currentId) return;
    api.transactions.markPaymentNoticeSeen(currentId).catch(() => { });
    setTeacherPaymentNotices((queue) => queue.filter((notice) => notice.id !== currentId));
  }, [teacherPaymentCelebration?.id]);

  useEffect(() => {
    if (role !== 'teacher' || !myId) return undefined;
    let cancelled = false;
    api.transactions.getPaymentNotices()
      .then((res) => { if (!cancelled && Array.isArray(res?.data)) enqueueTeacherPaymentNotices(res.data); })
      .catch(() => { });
    if (!socket) return () => { cancelled = true; };
    const onTeacherPayment = (notice) => {
      if (!notice?.id) return;
      if (notice.teacherId && String(notice.teacherId) !== String(myId)) return;
      enqueueTeacherPaymentNotices(notice);
    };
    socket.on('teacher:payment-received', onTeacherPayment);
    return () => {
      cancelled = true;
      socket.off('teacher:payment-received', onTeacherPayment);
    };
  }, [socket, role, myId, enqueueTeacherPaymentNotices]);

  // HV: modal xác nhận điểm danh (blocking)
  useEffect(() => {
    if (role !== 'student' || !myId || isStudentSchedulesApiBlocked(session)) return undefined;
    let cancelled = false;
    const requestRevision = attendanceConfirmRevisionRef.current;
    const loadPending = async () => {
      try {
        const res = await api.schedules.getPendingConfirm();
        if (cancelled || requestRevision !== attendanceConfirmRevisionRef.current) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        // Chỉ auto-mở khi còn bắt buộc xác nhận (pending / confirm_expired chưa quá hạn). Disputed → không chặn.
        const firstPending = list.find((p) => (
          ['pending', 'confirm_expired'].includes(String(p?.studentConfirmStatus || '').toLowerCase())
          && !isStudentConfirmExpired(p)
        ));
        if (firstPending?.scheduleId) {
          setAttendanceConfirm({
            ...firstPending,
            studentConfirmStatus: 'pending',
            resolved: false,
            waiting: false,
          });
        }
      } catch { /* ignore */ }
    };
    loadPending();

    if (!socket) return () => { cancelled = true; };
    const onAwait = (payload) => {
      if (!payload) return;
      if (payload.studentId && String(payload.studentId) !== myId) return;
      attendanceConfirmRevisionRef.current += 1;
      setAttendanceConfirm({ ...payload, resolved: false, waiting: false });
    };
    const onResolved = (payload, outcome) => {
      if (!payload?.scheduleId) return;
      if (payload.studentId && String(payload.studentId) !== myId) return;
      attendanceConfirmRevisionRef.current += 1;
      setAttendanceConfirm((prev) => {
        const same = prev && String(prev.scheduleId) === String(payload.scheduleId);
        const st = String(payload.studentConfirmStatus || '').toLowerCase();
        const isAdminResolve = outcome === 'rejected'
          || st === 'admin_approved'
          || st === 'admin_rejected';
        // HV tự Đồng ý: đã đóng modal → không mở lại «Đã giải quyết»
        if (!same && !isAdminResolve) return prev || null;
        return {
          ...payload,
          resolved: true,
          waiting: false,
          resolveOutcome: outcome === 'rejected' ? 'rejected' : 'approved',
          studentConfirmStatus: outcome === 'rejected'
            ? 'admin_rejected'
            : (payload.studentConfirmStatus || 'admin_approved'),
        };
      });
    };
    const onConfirmed = (p) => onResolved(p, 'approved');
    const onRejected = (p) => onResolved(p, 'rejected');
    const onDisputed = (payload) => {
      if (!payload?.scheduleId) return;
      if (payload.studentId && String(payload.studentId) !== myId) return;
      attendanceConfirmRevisionRef.current += 1;
      // Sau khi HV gửi tranh chấp: đóng modal chặn; có thể mở lại dạng chờ khi bấm thông báo
      setAttendanceConfirm((prev) => (
        prev && String(prev.scheduleId) === String(payload.scheduleId) ? null : prev
      ));
    };
    const onAdminMakeupCompleted = (payload) => {
      if (!payload?.scheduleId) return;
      if (payload.studentId && String(payload.studentId) !== myId) return;
      attendanceConfirmRevisionRef.current += 1;
      setAttendanceConfirm((prev) => (
        prev && String(prev.scheduleId) === String(payload.scheduleId) ? null : prev
      ));
      setAttendanceConfirmBusy(false);
      toast.info('Buổi học đã được Admin điểm danh bù và hoàn tất.');
      if (typeof triggerBackgroundSync === 'function') {
        Promise.resolve(triggerBackgroundSync({ force: true })).catch(() => { });
      }
    };
    socket.on('attendance:awaiting-confirm', onAwait);
    socket.on('attendance:confirmed', onConfirmed);
    socket.on('attendance:disputed', onDisputed);
    socket.on('attendance:rejected', onRejected);
    socket.on('attendance:admin-makeup-completed', onAdminMakeupCompleted);
    return () => {
      cancelled = true;
      socket.off('attendance:awaiting-confirm', onAwait);
      socket.off('attendance:confirmed', onConfirmed);
      socket.off('attendance:disputed', onDisputed);
      socket.off('attendance:rejected', onRejected);
      socket.off('attendance:admin-makeup-completed', onAdminMakeupCompleted);
    };
  }, [socket, role, myId, toast, triggerBackgroundSync]);

  // GV: Admin không tính buổi → popup tự động (socket realtime, 1 lần / buổi)
  useEffect(() => {
    if (!socket || role !== 'teacher' || !myId) return undefined;
    const onRejected = async (payload) => {
      if (!payload) return;
      const tid = payload.teacherId != null ? String(payload.teacherId) : '';
      if (tid && tid !== String(myId)) return;
      const scheduleId = String(payload.scheduleId || '');
      if (scheduleId && hasSeenTeacherReject(myId, scheduleId)) return;
      const matchNotif = (allNotifications || []).find((n) => (
        isTeacherAttendanceRejectedNotif(n)
        && String(n?.payload?.scheduleId || '') === scheduleId
      ));
      let merged = {
        ...payload,
        rejected: true,
        kind: payload.kind || 'attendance_rejected',
        studentName: payload.studentName || '',
        notifId: matchNotif ? String(matchNotif.id || matchNotif._id || '') : '',
      };
      const missingSession = !(Number(merged.sessionNumber) > 0)
        && !(Number(merged.sessionOrdinalPreview) > 0);
      if ((missingSession || !merged.timeRange) && scheduleId) {
        try {
          const res = await api.schedules.getByTeacher(myId);
          const list = Array.isArray(res?.data) ? res.data : [];
          const sch = list.find((s) => String(s._id || s.id) === scheduleId);
          if (sch) {
            const extra = formatScheduleForConfirmModal(sch);
            merged = {
              ...extra,
              ...merged,
              sessionNumber: Number(merged.sessionNumber) > 0
                ? Number(merged.sessionNumber)
                : extra.sessionNumber,
              totalSessions: Number(merged.totalSessions) > 0
                ? Number(merged.totalSessions)
                : extra.totalSessions,
              timeRange: merged.timeRange || extra.timeRange,
              weekday: merged.weekday || extra.weekday,
              dateLabel: merged.dateLabel || extra.dateLabel,
              course: merged.course || extra.course,
              studentName: merged.studentName || sch.studentName || sch.studentId?.name || '',
            };
          }
        } catch { /* dùng payload socket */ }
      }
      setStudentNotePopup(null);
      setTeacherAttendanceConfirm(merged);
    };
    socket.on('attendance:rejected', onRejected);
    return () => { socket.off('attendance:rejected', onRejected); };
  }, [socket, role, myId, hasSeenTeacherReject, allNotifications]);

  // Admin: tranh chấp → chỉ toast + badge chuông (không auto-mở modal, tránh chen thao tác)
  useEffect(() => {
    if (!socket || (role !== 'admin' && role !== 'staff') || !canManageAttendanceAdminPopups) return undefined;
    const onDispute = (payload) => {
      if (!payload?.scheduleId) return;
      toast.info(
        `Tranh chấp điểm danh: ${payload.studentName || 'HV'} - buổi ${payload.sessionNumber || '?'}. Bấm chuông để xử lý.`,
      );
    };
    socket.on('attendance:disputed', onDispute);
    return () => { socket.off('attendance:disputed', onDispute); };
  }, [socket, role, toast, canManageAttendanceAdminPopups]);

  const handleStudentAttendanceDecision = React.useCallback(async (decision) => {
    const sid = attendanceConfirm?.scheduleId;
    if (!sid) return;
    attendanceConfirmRevisionRef.current += 1;
    setAttendanceConfirmBusy(true);
    try {
      const res = await api.schedules.studentConfirm(sid, decision);
      if (!res?.success) {
        if (res?.code === 'ALREADY_COMPLETED' || res?.code === 'ATTENDANCE_ALREADY_COMPLETED') {
          setAttendanceConfirm(null);
          toast.info('Buổi học đã được Admin điểm danh bù và hoàn tất.');
          if (typeof triggerBackgroundSync === 'function') {
            Promise.resolve(triggerBackgroundSync({ force: true })).catch(() => { });
          }
          return;
        }
        toast.error(res?.message || 'Không gửi được xác nhận');
        return;
      }
      setAttendanceConfirm(null);
      if (res.disputed) {
        toast.info('Đã gửi tranh chấp - chờ Admin giải quyết. Buổi chưa được tính.');
      } else {
        toast.success('Đã xác nhận điểm danh - buổi học được tính.');
      }
      if (typeof triggerBackgroundSync === 'function') {
        Promise.resolve(triggerBackgroundSync({ force: true })).catch(() => { });
      }
    } catch (e) {
      toast.error(e?.message || 'Lỗi kết nối');
    } finally {
      setAttendanceConfirmBusy(false);
    }
  }, [attendanceConfirm, toast, triggerBackgroundSync]);

  /** Mở modal HV từ thông báo: luôn check trạng thái thật (tránh mở Đồng ý khi đã xong). */
  const openStudentAttendanceFromNotif = React.useCallback(async (rawPayload, opts = {}) => {
    if (isStudentSchedulesApiBlocked(session)) return;
    attendanceConfirmRevisionRef.current += 1;
    const base = rawPayload && typeof rawPayload === 'object' ? { ...rawPayload } : {};
    const scheduleId = base.scheduleId || opts.scheduleId;
    const forceResolved = opts.forceResolved === true;
    const forceRejected = opts.forceRejected === true;

    if (forceResolved || forceRejected) {
      const merged = await enrichAttendancePayloadFromSchedules(base, myId);
      setAttendanceConfirm({
        ...merged,
        scheduleId: merged.scheduleId || scheduleId,
        sessionNumber: merged.sessionNumber || merged.completedSessions || '?',
        totalSessions: merged.totalSessions || merged.totalRequired,
        resolved: true,
        waiting: false,
        resolveOutcome: forceRejected ? 'rejected' : 'approved',
        studentConfirmStatus: forceRejected
          ? 'admin_rejected'
          : (merged.studentConfirmStatus || 'admin_approved'),
        kind: forceRejected ? 'attendance_rejected' : (merged.kind || 'attendance_taken'),
      });
      return;
    }

    if (!scheduleId) {
      // Thông báo cũ «Đã điểm danh» không có scheduleId → bổ sung GV/ca từ lịch HV
      const merged = await enrichAttendancePayloadFromSchedules(base, myId);
      setAttendanceConfirm({
        ...merged,
        sessionNumber: merged.sessionNumber || merged.completedSessions || '?',
        totalSessions: merged.totalSessions || merged.totalRequired,
        resolved: true,
        waiting: false,
        kind: merged.kind || 'attendance_taken',
        studentConfirmStatus: 'accepted',
      });
      return;
    }

    try {
      const res = await api.schedules.getPendingConfirm();
      const list = Array.isArray(res?.data) ? res.data : [];
      const live = list.find((p) => String(p?.scheduleId) === String(scheduleId));
      const st = String(live?.studentConfirmStatus || '').toLowerCase();
      if (live && (st === 'pending' || st === 'confirm_expired')) {
        setAttendanceConfirm({ ...live, studentConfirmStatus: 'pending', resolved: false, waiting: false });
        return;
      }
      if (live && st === 'disputed') {
        setAttendanceConfirm({ ...live, resolved: false, waiting: true });
        return;
      }
      let sch = (schedules || []).find((s) => String(s._id || s.id) === String(scheduleId)) || null;
      if (!sch) {
        try {
          const one = await api.schedules.getById(scheduleId);
          if (one?.success && one?.data) sch = one.data;
        } catch { /* ignore */ }
      }
      const schStatus = String(sch?.status || '').toLowerCase();
      const schConfirm = String(sch?.studentConfirmStatus || '').toLowerCase();
      if (sch && schStatus === 'scheduled' && (schConfirm === 'pending' || schConfirm === 'confirm_expired')) {
        const extra = formatScheduleForConfirmModal(sch);
        setAttendanceConfirm({
          ...base,
          ...extra,
          scheduleId,
          teacherName: base.teacherName || extra.teacherName || sch.teacherName || 'Giảng viên',
          course: base.course || sch.course || extra.course,
          studentConfirmStatus: 'pending',
          resolved: false,
          waiting: false,
        });
        return;
      }
      if (sch && schStatus === 'scheduled' && schConfirm === 'disputed') {
        const extra = formatScheduleForConfirmModal(sch);
        setAttendanceConfirm({
          ...base,
          ...extra,
          scheduleId,
          studentConfirmStatus: 'disputed',
          resolved: false,
          waiting: true,
        });
        return;
      }
      const rejected = schConfirm === 'admin_rejected' || schStatus === 'cancelled' || schStatus === 'no_show';
      setAttendanceConfirm({
        ...base,
        ...(live || {}),
        scheduleId,
        sessionNumber: base.completedSessions
          || live?.sessionNumber
          || base.sessionNumber
          || '?',
        totalSessions: base.totalRequired
          || base.totalSessions
          || live?.totalSessions,
        resolved: true,
        waiting: false,
        resolveOutcome: rejected ? 'rejected' : 'approved',
        studentConfirmStatus: rejected ? 'admin_rejected' : (base.studentConfirmStatus || sch?.studentConfirmStatus || 'accepted'),
        kind: rejected ? 'attendance_rejected' : (base.kind || 'attendance_taken'),
      });
    } catch {
      setAttendanceConfirm({ ...base, scheduleId, resolved: false, waiting: false });
    }
  }, [myId, schedules, session]);

  const dismissStudentAttendanceConfirm = React.useCallback(() => {
    attendanceConfirmRevisionRef.current += 1;
    setAttendanceConfirm(null);
  }, []);

  React.useEffect(() => {
    const onOpenAttendanceConfirm = (event) => {
      const detail = event?.detail && typeof event.detail === 'object' ? event.detail : {};
      const scheduleId = detail.scheduleId;
      if (role !== 'student' || !scheduleId) return;
      const kind = String(detail.kind || '');
      const forceResolved = ['attendance_admin_approved', 'attendance_confirmed', 'attendance_taken'].includes(kind);
      const forceRejected = kind === 'attendance_rejected';
      void openStudentAttendanceFromNotif(detail, { forceResolved, forceRejected });
    };
    window.addEventListener('cms:open-student-attendance-confirm', onOpenAttendanceConfirm);
    return () => window.removeEventListener('cms:open-student-attendance-confirm', onOpenAttendanceConfirm);
  }, [openStudentAttendanceFromNotif, role]);

  const handleAdminDisputeDecision = React.useCallback(async (decision) => {
    const sid = attendanceDispute?.scheduleId;
    if (!sid) return;
    setAttendanceDisputeBusy(true);
    try {
      const res = await api.schedules.resolveDispute(sid, decision);
      if (!res?.success) {
        toast.error(res?.message || 'Không xử lý được tranh chấp');
        return;
      }
      setAttendanceDispute(null);
      if (res.rejected) {
        toast.success('Đã từ chối - buổi không tính. Đã báo GV và HV.');
      } else {
        toast.success('Đã chấp thuận - buổi được tính.');
      }
      if (typeof triggerBackgroundSync === 'function') {
        Promise.resolve(triggerBackgroundSync({ force: true })).catch(() => { });
      }
    } catch (e) {
      toast.error(e?.message || 'Lỗi kết nối');
    } finally {
      setAttendanceDisputeBusy(false);
    }
  }, [attendanceDispute, toast, triggerBackgroundSync]);

  const openTeacherAttendanceConfirmed = React.useCallback(async (n, opts = {}) => {
    const rejected = opts.rejected === true
      || String(n?.payload?.kind || '') === 'attendance_rejected'
      || String(n?.payload?.kind || '') === 'admin_makeup_rejected'
      || isTeacherAttendanceRejectedNotif(n);
    const base = { ...(n?.payload || {}) };
    const confirmedAt = base.studentConfirmedAt || n?.time || n?.createdAt || n?.timestamp || null;
    const notifId = String(n?.id || n?._id || base.notifId || '');
    let payload = {
      ...base,
      studentName: base.studentName || '',
      confirmedAt,
      rejected,
      notifId,
      kind: rejected
        ? (base.kind || 'attendance_rejected')
        : (base.kind || 'attendance_confirmed'),
    };
    const missingCa = !String(payload.timeRange || '').trim() && !payload.startTime;
    const missingSession = payload.sessionNumber == null && payload.sessionOrdinalPreview == null;
    const missingName = !String(payload.studentName || '').trim();
    if ((missingCa || missingSession || missingName) && myId) {
      try {
        const res = await api.schedules.getByTeacher(myId);
        const list = Array.isArray(res?.data) ? res.data : [];
        const sid = String(payload.scheduleId || '');
        const sch = sid
          ? list.find((s) => String(s._id || s.id) === sid)
          : null;
        if (sch) {
          const extra = formatScheduleForConfirmModal(sch);
          payload = {
            ...extra,
            ...payload,
            studentName: payload.studentName || sch.studentName || sch.studentId?.name || '',
            timeRange: payload.timeRange || extra.timeRange,
            sessionNumber: payload.sessionNumber ?? extra.sessionNumber,
            totalSessions: payload.totalSessions ?? extra.totalSessions,
            weekday: payload.weekday || extra.weekday,
            dateLabel: payload.dateLabel || extra.dateLabel,
            course: payload.course || extra.course,
            confirmedAt: payload.confirmedAt || sch.studentConfirmedAt || confirmedAt,
            rejected,
          };
        }
      } catch { /* dùng payload thông báo */ }
    }
    setStudentNotePopup(null);
    setTeacherAttendanceConfirm(payload);
  }, [myId]);

  const openStudentNoteFromNotif = React.useCallback((n) => {
    const p = { ...(n?.payload || {}) };
    const sid = String(p.scheduleId || '');
    const sch = sid
      ? (schedules || []).find((s) => String(s._id || s.id) === sid)
      : null;
    const start = p.startTime || sch?.startTime || '';
    const end = p.endTime || sch?.endTime || '';
    const dateRaw = p.date || sch?.date;
    let dateLabel = p.dateLabel || '';
    if (!dateLabel && dateRaw) {
      const d = new Date(dateRaw);
      if (!Number.isNaN(d.getTime())) {
        dateLabel = d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      }
    }
    const liveNote = sch ? String(sch.studentNote || '').trim() : '';
    const deletedLocal = Boolean(sch) && !liveNote;
    setTeacherAttendanceConfirm(null);
    setStudentNotePopup({
      scheduleId: sid || String(sch?._id || sch?.id || ''),
      studentName: p.studentName || sch?.studentName || sch?.studentId?.name || 'Học viên',
      studentNote: deletedLocal ? '' : (liveNote || String(p.studentNote || '').trim()),
      deleted: deletedLocal,
      date: dateRaw,
      dateLabel,
      startTime: start,
      endTime: end,
      timeRange: p.timeRange || (start && end ? `${start} – ${end}` : start),
      course: p.course || sch?.course || '',
    });
    if (!sid) return;
    api.schedules.getById(sid).then((res) => {
      const found = res?.success ? res.data : null;
      const live = String(found?.studentNote || '').trim();
      const gone = !found || !live;
      setStudentNotePopup((prev) => {
        if (!prev || String(prev.scheduleId || '') !== sid) return prev;
        return { ...prev, studentNote: live, deleted: gone };
      });
    }).catch(() => { });
  }, [schedules]);

  React.useEffect(() => {
    if (!socket) return undefined;
    const onRemoved = (data) => {
      if (String(data?.kind || '') !== 'student_schedule_note') return;
      setStudentNotePopup((prev) => {
        if (!prev) return prev;
        if (data.scheduleId && String(prev.scheduleId || '') === String(data.scheduleId)) return null;
        if (data.studentName && String(prev.studentName || '') === String(data.studentName)
          && data.dateLabel && String(prev.dateLabel || '') === String(data.dateLabel)) return null;
        return prev;
      });
    };
    socket.on('notification:removed', onRemoved);
    return () => socket.off('notification:removed', onRemoved);
  }, [socket]);

  const dismissWelcomeCelebration = React.useCallback(async () => {
    setShowWelcomeCelebration(false);
    if (welcomeMarkedRef.current) return;
    welcomeMarkedRef.current = true;
    try {
      await api.auth.markWelcomeCelebrationSeen();
      const key = role === 'staff' ? 'staff' : role;
      const stored = JSON.parse(localStorage.getItem(`${key}_user`) || '{}');
      const next = { ...stored, showWelcomeCelebration: false };
      localStorage.setItem(`${key}_user`, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('cms:session-patched', {
        detail: {
          id: stored.id || stored._id || session?.id || session?._id,
          _id: stored._id || stored.id || session?._id || session?.id,
          showWelcomeCelebration: false,
        },
      }));
    } catch {
      welcomeMarkedRef.current = false;
    }
  }, [role, session?.id, session?._id]);

  const dismissCourseCelebration = React.useCallback(async () => {
    const current = courseCelebration;
    setCourseCelebration(null);
    if (!current) return;
    try {
      await api.auth.markCourseCelebrationSeen({
        enrollmentId: current?.enrollmentId,
        courseName: current?.courseName,
      });
      const key = 'student';
      const stored = JSON.parse(localStorage.getItem(`${key}_user`) || '{}');
      localStorage.setItem(`${key}_user`, JSON.stringify({ ...stored, pendingCourseCelebration: null }));
    } catch { /* lần sau /me sẽ hiện lại nếu chưa lưu */ }
  }, [courseCelebration]);

  const dismissStarBonusCelebration = React.useCallback(() => {
    const current = starBonusCelebration;
    setStarBonusCelebration(null);
    if (!current?.month) return;
    markStarBonusSeen(current.teacherId || myId, current.month);
    // Đánh dấu notif thưởng sao tháng đó đã đọc (nếu còn unread)
    try {
      const hit = (allNotifications || []).find((n) => (
        n?.payload?.kind === 'star_bonus_eligible'
        && String(n.payload?.month) === String(current.month)
        && !n.read
      ));
      if (hit && typeof markNotificationRead === 'function') {
        markNotificationRead(hit.id || hit._id);
      }
    } catch { /* ignore */ }
  }, [starBonusCelebration, markStarBonusSeen, myId, allNotifications, markNotificationRead]);

  const pinUserKey = myId ? `${role}:${myId}` : '';
  const handleLogout = () => {
    resetCoachSpokenSession();
    if (pinUserKey) {
      clearLastActive(pinUserKey);
      setLockedFlag(pinUserKey, false);
    }
    onLogout?.();
  };

  const [showNotif, setShowNotif] = React.useState(false);
  useEffect(() => {
    if (practiceSessionActive) {
      setShowNotif(false);
    }
  }, [practiceSessionActive]);
  const [notifLimit, setNotifLimit] = React.useState(5);
  const [notifPos, setNotifPos] = React.useState({ top: 72, right: 16 });
  const [expandedNotifIds, setExpandedNotifIds] = React.useState({});
  const [notifDetailModal, setNotifDetailModal] = React.useState(null);
  const [assignedTeacherModal, setAssignedTeacherModal] = React.useState({
    open: false,
    loading: false,
    teacher: null,
  });

  // Gate overlay layout → PopupBanner / LoginInbox xếp hàng (không đè nhau)
  useEffect(() => {
    setLoginOverlay('welcome-celebration', Boolean(showWelcomeCelebration));
  }, [showWelcomeCelebration]);
  useEffect(() => {
    setLoginOverlay('course-celebration', Boolean(courseCelebration));
  }, [courseCelebration]);
  useEffect(() => {
    setLoginOverlay('star-bonus-celebration', Boolean(starBonusCelebration));
  }, [starBonusCelebration]);
  useEffect(() => {
    setLoginOverlay('teacher-payment-celebration', role === 'teacher' && Boolean(teacherPaymentCelebration));
  }, [role, teacherPaymentCelebration]);
  useEffect(() => {
    setLoginOverlay('attendance-confirm', role === 'student' && Boolean(attendanceConfirm));
  }, [role, attendanceConfirm]);
  useEffect(() => {
    setLoginOverlay('assigned-teacher', role === 'student' && Boolean(assignedTeacherModal.open));
  }, [role, assignedTeacherModal.open]);
  useEffect(() => {
    setLoginOverlay('attendance-dispute', (role === 'admin' || role === 'staff') && Boolean(attendanceDispute));
  }, [role, attendanceDispute]);
  useEffect(() => {
    setLoginOverlay('teacher-attendance-confirm', role === 'teacher' && Boolean(teacherAttendanceConfirm));
  }, [role, teacherAttendanceConfirm]);
  useEffect(() => {
    setLoginOverlay('teacher-student-note', role === 'teacher' && Boolean(studentNotePopup));
  }, [role, studentNotePopup]);
  useEffect(() => {
    setLoginOverlay('admin-quick-popup', Boolean(adminQuickPopup));
  }, [adminQuickPopup]);
  useEffect(() => {
    setLoginOverlay('free-survey', Boolean(showFreeSurvey));
    return () => setLoginOverlay('free-survey', false);
  }, [showFreeSurvey]);
  useEffect(() => {
    setLoginOverlay('free-unlock-show', Boolean(freeUnlockShow));
    return () => setLoginOverlay('free-unlock-show', false);
  }, [freeUnlockShow]);
  useEffect(() => {
    setLoginOverlay('learning-goal', role === 'student' && Boolean(learningGoalOpen));
    return () => setLoginOverlay('learning-goal', false);
  }, [role, learningGoalOpen]);
  useEffect(() => {
    setLoginOverlay('daily-practice-reminder', role === 'student' && Boolean(dailyReminderOpen));
    return () => setLoginOverlay('daily-practice-reminder', false);
  }, [role, dailyReminderOpen]);
  useEffect(() => {
    setLoginOverlay('notif-detail-modal', Boolean(notifDetailModal));
    return () => setLoginOverlay('notif-detail-modal', false);
  }, [notifDetailModal]);

  const notifRef = React.useRef(null);
  const bellRef = React.useRef(null);

  const openAssignedTeacherFromNotif = React.useCallback(async (payload = {}) => {
    const teacherId = String(payload?.teacherId || '').trim();
    const fallback = {
      id: teacherId,
      name: payload?.teacherName || 'Giảng viên',
      age: payload?.age ?? null,
      specialty: payload?.specialty || '',
      averageRating: Number(payload?.averageRating) || 0,
      ratingCount: Number(payload?.ratingCount) || 0,
      voiceRegion: payload?.voiceRegion || '',
      avatar: payload?.avatar || '',
    };
    setAssignedTeacherModal({ open: true, loading: Boolean(teacherId), teacher: fallback });
    if (!teacherId) {
      setAssignedTeacherModal({ open: true, loading: false, teacher: fallback });
      return;
    }
    try {
      const res = await api.teachers.getPublicCard(teacherId);
      if (res?.success && res?.data) {
        setAssignedTeacherModal({
          open: true,
          loading: false,
          teacher: { ...fallback, ...res.data },
        });
        return;
      }
    } catch { /* keep fallback */ }
    setAssignedTeacherModal({ open: true, loading: false, teacher: fallback });
  }, []);

  useEffect(() => {
    const handleOpenTeacherCard = (event) => {
      openAssignedTeacherFromNotif(event?.detail || {});
    };
    window.addEventListener('open-assigned-teacher-card', handleOpenTeacherCard);
    return () => window.removeEventListener('open-assigned-teacher-card', handleOpenTeacherCard);
  }, [openAssignedTeacherFromNotif]);

  useLayoutEffect(() => {
    if (!showNotif) return undefined;
    const updatePos = () => {
      const el = bellRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setNotifPos({
        top: Math.round(r.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - r.right)),
      });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [showNotif]);

  React.useEffect(() => {
    if (!showNotif) return;
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target) &&
        bellRef.current && !bellRef.current.contains(e.target)) {
        setShowNotif(false);
      }
    };
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showNotif]);

  const myNotifications = allNotifications.filter(n => {
    // Nếu có mảng receivers, kiểm tra quyền
    if (Array.isArray(n.receivers) && n.receivers.length > 0) {
      const recs = n.receivers.map((r) => String(r));
      const myIdStr = myId != null ? String(myId) : '';
      const branchId = String(session?.branchId || '').trim();
      const isAdminRole = role === 'admin' && !isStaffAccount;
      const isSupportReceiver = isSupportAccount && (
        recs.includes('ALL_SUPPORT')
        || (branchId && recs.includes(`ALL_SUPPORT_${branchId}`))
      );
      const isStaffBranchReceiver = isStaffAccount && !isSupportAccount && (
        recs.includes('ALL_STAFF')
        || (branchId && recs.includes(`ALL_STAFF_${branchId}`))
        || (branchId && recs.includes(`ALL_ADMIN_${branchId}`))
      );
      const isHighAdminBranchReceiver = session?.adminRole === 'HIGH_ADMIN' && (
        branchId && (
          recs.includes(`ALL_ADMIN_${branchId}`)
          || recs.includes(`ALL_STAFF_${branchId}`)
        )
      );
      if (recs.includes('ALL_ADMIN') && !isAdminRole) return false;
      if (recs.includes('ALL_TEACHER') && role !== 'teacher') return false;
      if (recs.includes('ALL_STUDENT') && role !== 'student') return false;

      const isForMe = (myIdStr && recs.includes(myIdStr)) ||
        (role && recs.includes(String(role))) ||
        (isStaffAccount && recs.includes('staff')) ||
        (isAdminRole && recs.includes('ALL_ADMIN')) ||
        isSupportReceiver ||
        isHighAdminBranchReceiver ||
        (role === 'teacher' && recs.includes('ALL_TEACHER')) ||
        (role === 'student' && recs.includes('ALL_STUDENT')) ||
        isStaffBranchReceiver ||
        recs.includes('GLOBAL') ||
        recs.includes('ALL');
      if (!isForMe) return false;
    }
    return ((myId && String(n.userId) === String(myId)) || !n.userId) &&
      (n.role === role || (isStaffAccount && n.role === 'staff') || !n.role);
  }).sort((a, b) => new Date(b.time || Date.now()) - new Date(a.time || Date.now()));


  const lmsUnreadMessageBaselineRef = React.useRef(new Map());
  const localUnreadCount = myNotifications.filter((notification) => !notification.read).length;
  const unreadCount = typeof unreadNotificationCount === 'number' ? unreadNotificationCount : localUnreadCount;
  const unreadMessageCount = React.useMemo(() => {
    if (!myId || typeof getConversations !== 'function') return 0;
    return (getConversations(myId) || []).reduce((sum, conversation) => (
      sum + (Number(conversation?.unread) || 0)
    ), 0);
  }, [getConversations, myId]);

  const prevDewUnreadNotifRef = React.useRef(null);
  const prevDewUnreadMsgRef = React.useRef(null);

  React.useEffect(() => {
    emitTabAttention({
      unreadMessages: unreadMessageCount,
      unreadNotifications: unreadCount,
    });
  }, [unreadMessageCount, unreadCount]);

  React.useEffect(() => {
    if (prevDewUnreadNotifRef.current !== null && unreadCount > prevDewUnreadNotifRef.current && !isSoundMuted()) {
      playDewNotificationSound();
    }
    prevDewUnreadNotifRef.current = unreadCount;
  }, [unreadCount]);

  React.useEffect(() => {
    if (prevDewUnreadMsgRef.current !== null && unreadMessageCount > prevDewUnreadMsgRef.current && !isSoundMuted()) {
      playDewNotificationSound();
    }
    prevDewUnreadMsgRef.current = unreadMessageCount;
  }, [unreadMessageCount]);

  React.useEffect(() => () => {
    emitTabAttention({ unreadMessages: 0, unreadNotifications: 0 });
  }, []);
  const newUnreadNotificationCount = React.useMemo(() => {
    if (!lmsPlayerOpen || !lmsPlayerOpenedAt) return 0;
    return myNotifications.filter((notification) => {
      if (notification.read) return false;
      const timestamp = new Date(
        notification.time || notification.createdAt || notification.timestamp || 0,
      ).getTime();
      return Number.isFinite(timestamp) && timestamp >= lmsPlayerOpenedAt;
    }).length;
  }, [lmsPlayerOpen, lmsPlayerOpenedAt, myNotifications]);
  const newUnreadMessageCount = React.useMemo(() => {
    if (!lmsPlayerOpen || !lmsPlayerOpenedAt || !myId || typeof getConversations !== 'function') return 0;
    return (getConversations(myId) || []).reduce((sum, conversation) => {
      const timestamp = new Date(conversation?.lastTime || conversation?.updatedAt || 0).getTime();
      if (!Number.isFinite(timestamp) || timestamp < lmsPlayerOpenedAt) return sum;
      const currentUnread = Number(conversation?.unread) || 0;
      const baselineUnread = lmsUnreadMessageBaselineRef.current.get(String(conversation?.id || '')) || 0;
      return sum + Math.max(0, currentUnread - baselineUnread);
    }, 0);
  }, [getConversations, lmsPlayerOpen, lmsPlayerOpenedAt, myId, unreadMessageCount]);
  const [lmsAttentionVisible, setLmsAttentionVisible] = React.useState(true);
  const inboxPath = role === 'student'
    ? '/student/inbox'
    : role === 'teacher'
      ? '/teacher/inbox'
      : '/admin/inbox';

  React.useEffect(() => {
    const onLmsPlayerChange = (event) => {
      const open = Boolean(event?.detail?.open);
      if (open) {
        const openedAt = Date.now();
        const baseline = new Map();
        if (myId && typeof getConversations === 'function') {
          (getConversations(myId) || []).forEach((conversation) => {
            if (!conversation?.id) return;
            baseline.set(String(conversation.id), Number(conversation.unread) || 0);
          });
        }
        lmsUnreadMessageBaselineRef.current = baseline;
        setLmsPlayerOpenedAt(openedAt);
      } else {
        lmsUnreadMessageBaselineRef.current = new Map();
        setLmsPlayerOpenedAt(null);
      }
      setLmsPlayerOpen(open);
    };
    window.addEventListener(LMS_PLAYER_OPEN_EVENT, onLmsPlayerChange);
    return () => window.removeEventListener(LMS_PLAYER_OPEN_EVENT, onLmsPlayerChange);
  }, [getConversations, myId]);

  React.useEffect(() => {
    if (!lmsPlayerOpen || (newUnreadNotificationCount <= 0 && newUnreadMessageCount <= 0)) {
      setLmsAttentionVisible(false);
      return undefined;
    }
    setLmsAttentionVisible(true);
    const timer = window.setTimeout(() => setLmsAttentionVisible(false), 10000);
    return () => window.clearTimeout(timer);
  }, [lmsPlayerOpen, newUnreadNotificationCount, newUnreadMessageCount]);

  // GV offline lúc đạt mốc → hiện popup khi vào lại (notif chưa xem + chưa celeb)
  useEffect(() => {
    if (role !== 'teacher' || !myId) return;
    if (showWelcomeCelebration || starBonusCelebration) return;
    const hit = myNotifications.find((n) => (
      n?.payload?.kind === 'star_bonus_eligible'
      && n?.payload?.month
      && !n.read
      && !hasSeenStarBonus(myId, n.payload.month)
    ));
    if (!hit) return;
    queueStarBonusCelebration({
      teacherId: myId,
      month: hit.payload.month,
      monthLabel: hit.payload.monthLabel,
      amount: hit.payload.amount,
      minStudents: hit.payload.minStudents,
      minStars: hit.payload.minStars,
    });
  }, [
    role,
    myId,
    myNotifications,
    showWelcomeCelebration,
    starBonusCelebration,
    hasSeenStarBonus,
    queueStarBonusCelebration,
  ]);

  // GV offline lúc Admin không tính buổi → mở popup 1 lần khi vào lại (notif chưa đọc + chưa xem)
  useEffect(() => {
    if (role !== 'teacher' || !myId) return;
    if (showWelcomeCelebration || starBonusCelebration || teacherAttendanceConfirm) return;
    const hit = myNotifications.find((n) => {
      if (n?.read) return false;
      if (!isTeacherAttendanceRejectedNotif(n)) return false;
      const scheduleId = String(n?.payload?.scheduleId || '');
      if (scheduleId && hasSeenTeacherReject(myId, scheduleId)) return false;
      const key = String(n.id || n._id || scheduleId || '');
      if (!key || teacherRejectPopupShownRef.current.has(`session:${key}`)) return false;
      return true;
    });
    if (!hit) return;
    const key = String(hit.id || hit._id || hit.payload?.scheduleId || '');
    if (key) teacherRejectPopupShownRef.current.add(`session:${key}`);
    openTeacherAttendanceConfirmed(hit, { rejected: true });
  }, [
    role,
    myId,
    myNotifications,
    showWelcomeCelebration,
    starBonusCelebration,
    teacherAttendanceConfirm,
    openTeacherAttendanceConfirmed,
    hasSeenTeacherReject,
  ]);

  useEffect(() => {
    triggerBackgroundSync?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Deep-link hồ sơ HV từ chat (điểm danh bù…): hoạt động cả khi đang ở /admin/inbox (AdminDashboard chưa mount). */
  useEffect(() => {
    if (role !== 'admin' && role !== 'staff') return undefined;
    const onOpenStudentDetail = (e) => {
      const { id, tab, scheduleId } = e.detail || {};
      const sid = String(id || '').trim();
      if (!sid) return;
      const q = new URLSearchParams();
      q.set('studentId', sid);
      const safeTab = String(tab || 'summary').trim();
      if (safeTab) q.set('tab', safeTab === 'overview' ? 'summary' : safeTab);
      const sch = String(scheduleId || '').trim();
      if (sch) q.set('scheduleId', sch);
      const hash = `students?${q.toString()}`;
      // Hash-only trên /admin: navigate('/admin#…') bị RR bỏ qua → modal không mở tới khi F5.
      navigate({ pathname: '/admin', hash });
      window.location.hash = hash;
    };
    window.addEventListener('open-student-detail', onOpenStudentDetail);
    return () => window.removeEventListener('open-student-detail', onOpenStudentDetail);
  }, [role, navigate]);

  const displayName = role === 'teacher'
    ? (currentTeacher?.name && !/^\d+$/.test(currentTeacher.name)
      ? currentTeacher.name
      : currentTeacher?.email || currentTeacher?.phone || session?.name || 'Giảng viên')
    : (session?.name || 'Admin');
  const pageTitle = resolvePageTitle(role, location.pathname, location.hash);
  const activeHash = (location.hash || '').replace('#', '').split('?')[0];
  const adminHash = activeHash || (location.pathname === '/admin' ? 'dashboard' : '');
  // GV Tổng quan = /teacher (không hash) - KHÔNG immersive; chỉ #students mới khóa scroll như split-pane.
  const isTeacherStudentsTab =
    role === 'teacher' && location.pathname === '/teacher' && activeHash === 'students';
  const isStudentsTab = adminHash === 'students' || isTeacherStudentsTab;
  const isInboxPage = location.pathname.includes('/inbox');
  const isBiPage = location.pathname.includes('/bi');
  const isLessonPracticeCoursePage = role === 'student'
    && (
      /^\/student\/lesson-practice\/(subjects|units)\//.test(location.pathname)
      || (
        (location.pathname === '/student/daily-practice' || location.pathname === '/student/lesson-practice')
        && Boolean(new URLSearchParams(location.search).get('unitId') || new URLSearchParams(location.search).get('lesson'))
      )
    );
  const isImmersivePage =
    isInboxPage
    || isBiPage
    || (role === 'teacher' && location.pathname === '/teacher/test')
    || isTeacherStudentsTab;
  const showAdminBranch = role === 'admin';
  const handleContentScroll = (event) => {
    const scrollTarget = event.target;
    if (!(scrollTarget instanceof HTMLElement)
      || scrollTarget.scrollHeight <= scrollTarget.clientHeight + 1) return;

    const scrollTop = scrollTarget.scrollTop;
    const previousScrollTop = scrollPositions.current.get(scrollTarget) ?? 0;
    const delta = scrollTop - previousScrollTop;
    scrollPositions.current.set(scrollTarget, scrollTop);
    if (scrollTop <= 24) {
      setMobileFooterHiddenRouteKey(null);
    } else if (delta > 4) {
      setMobileFooterHiddenRouteKey(mobileFooterRouteKey);
    } else if (delta < -4) {
      setMobileFooterHiddenRouteKey(null);
    }
  };

  useEffect(() => {
    const shouldHideMobileFooter = (target) => target instanceof HTMLElement && (
      target.isContentEditable
      || Boolean(target.closest('.cms-chat-input-bar'))
      || target.matches(
        'textarea, select, input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="hidden"])',
      )
    );
    const handleFocusIn = (event) => {
      if (!shouldHideMobileFooter(event.target)) return;
      window.clearTimeout(focusRestoreTimer.current);
      setMobileFooterInputFocused(true);
    };
    const handleFocusOut = (event) => {
      window.clearTimeout(focusRestoreTimer.current);
      focusRestoreTimer.current = window.setTimeout(() => {
        const activeElement = document.activeElement;
        if (
          activeElement === document.body
          && event.target instanceof HTMLElement
          && event.target.closest('.cms-chat-input-bar')
        ) return;
        setMobileFooterInputFocused(shouldHideMobileFooter(activeElement));
      }, 0);
    };
    const handlePointerDown = (event) => {
      if (event.target instanceof HTMLElement && event.target.closest('.cms-chat-input-bar')) {
        setMobileFooterInputFocused(true);
        return;
      }
      setMobileFooterInputFocused(false);
    };
    const handleChatMessageSent = () => setMobileFooterInputFocused(true);

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('cms-chat-message-sent', handleChatMessageSent);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('cms-chat-message-sent', handleChatMessageSent);
      window.clearTimeout(focusRestoreTimer.current);
    };
  }, []);

  useEffect(() => {
    scrollPositions.current = new WeakMap();
    setMobileFooterHiddenRouteKey(null);
  }, [location.pathname, location.hash]);

  const showMobileFooter = mobileFooterVisible
    && !mobileFooterInputFocused
    && !isLessonPracticeCoursePage
    && !practiceSessionActive
    && !lmsPlayerOpen;
  const mobileScrollChromeHidden = mobileFooterHiddenRouteKey === mobileFooterRouteKey
    && !mobileFooterInputFocused
    && !isLessonPracticeCoursePage
    && !practiceSessionActive;

  return (
    <FloatingMessengerProvider
      currentUserId={myId}
      currentUserRole={getMessagingRole(session) || role}
      getConversations={getConversations}
    >
      <div
        data-theme={isFreePortalStudent ? 'giasutinhoc24h' : 'center'}
        className="flex w-full max-w-full min-w-0 h-[100dvh] max-h-[100dvh] lms-canvas dew-page-bg dark:bg-[#0b1018] relative font-sans overflow-hidden"
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 dark:hidden" aria-hidden="true">
          <span className="dew-water-orb absolute -top-10 left-[220px] h-28 w-28 opacity-55" />
          <span className="dew-water-orb absolute top-14 right-10 h-20 w-20 opacity-45" />
          <span className="dew-water-orb absolute bottom-20 left-8 h-32 w-32 opacity-40" />
          <span className="dew-water-orb absolute -bottom-10 right-[18%] h-28 w-28 opacity-50" />
        </div>
        {isRefetching ? (
          <div className="sr-only" role="status" aria-live="polite">
            Đang đồng bộ dữ liệu
          </div>
        ) : null}

        <AppSidebar
          session={session}
          role={role}
          userName={displayName}
          userAvatar={session?.avatar || session?.avatarUrl || ''}
          onLogout={handleLogout}
          teacherPending={isTeacherPending}
          adminRole={session?.adminRole || null}
          userPermissions={session?.permissions || []}
          mobileOpen={mobileNavOpen}
          onMobileOpenChange={setMobileNavOpen}
          mobileNavVisible={!isImmersivePage || isInboxPage}
          mobileFooterVisible={showMobileFooter}
          hidden={practiceSessionActive}
          onBrandLogoChange={handleBrandLogoChange}
        />

        <main id="main-content" className="relative flex-1 min-w-0 flex flex-col h-[100dvh] max-h-[100dvh] max-w-full overflow-hidden" tabIndex={-1}>
          {(() => {
            const isTopbarHidden = (role === 'teacher' && location.pathname === '/teacher/test') || practiceSessionActive;
            const isFloatingTopbar = !isImmersivePage && !isTopbarHidden;
            const hasMobileBranchRow = showAdminBranch && !isStudentsTab;
            return (
              <>
                <header className={`cms-topbar dew-topbar flex flex-col ${!isImmersivePage ? 'cms-shell-gutter' : ''
                  } ${isFloatingTopbar ? 'cms-topbar--floating' : ''
                  } ${(role === 'teacher' && location.pathname === '/teacher/test') || practiceSessionActive ? 'hidden' : ''
                  } ${mobileScrollChromeHidden && !isImmersivePage ? 'cms-topbar--scroll-away' : ''
                  }`}>
            <div className="cms-topbar__row">
              <button
                type="button"
                className="cms-topbar__menu shrink-0"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Mở menu điều hướng"
                aria-expanded={mobileNavOpen}
              >
                <Menu size={24} strokeWidth={2.2} aria-hidden="true" />
                <span className="cms-topbar__menu-label">Menu</span>
              </button>
              <div className="min-w-0 flex-1 flex items-center overflow-hidden">
                <h1 className="cms-topbar__title cms-topbar__title--mobile-hidden">{pageTitle}</h1>
              </div>
              <button
                type="button"
                className="cms-topbar__brand"
                onClick={() => navigate(role === 'teacher' ? '/teacher' : role === 'student' ? '/student' : role === 'staff' ? '/staff' : '/admin')}
                aria-label={isFreePortalStudent ? "Về trang chủ GiaSuTinHoc24h" : "Về trang tổng quan"}
                title={isFreePortalStudent ? "Về trang chủ GiaSuTinHoc24h" : "Về trang tổng quan"}
              >
                <img
                  src={isFreePortalStudent
                    ? (giaSuTinHoc24hBrandLogo || '/brand/logo.webp')
                    : (brandLogo || '/logo-thang-tin-hoc.svg')}
                  alt={isFreePortalStudent ? "GiaSuTinHoc24h" : "Logo Thắng Tin Học"}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = isFreePortalStudent ? '/brand/logo.png' : '/logo-thang-tin-hoc.png';
                  }}
                />
              </button>

              <div className="cms-topbar__actions flex items-center flex-nowrap justify-end gap-1.5 sm:gap-2.5 pr-1.5 sm:pr-2 shrink-0 relative z-10">
                {showAdminBranch && (
                  <div className={isStudentsTab ? 'hidden lg:block' : 'hidden md:block'}>
                    <BranchFilterDropdown />
                  </div>
                )}

                {focusMode && (
                  <button
                    type="button"
                    onClick={() => setFocusMode(false)}
                    className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 transition text-xs font-bold shrink-0"
                    title="Thoát Chế độ Tập trung"
                    aria-label="Thoát Chế độ Tập trung"
                  >
                    <Minimize2 size={14} className="shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Thoát tập trung</span>
                  </button>
                )}

                <DewHeaderSearchAI
                  compact={showAdminBranch}
                  showShortcut={role !== 'student'}
                  onOpenSearch={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
                  onOpenAI={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
                />

                <div className="relative mr-0.5">
                  <button
                    ref={bellRef}
                    type="button"
                    onClick={() => { setShowNotif(!showNotif); setNotifLimit(5); }}
                    aria-label={unreadCount > 0 ? `Thông báo, ${unreadCount} chưa đọc` : 'Thông báo'}
                    aria-expanded={showNotif}
                    aria-haspopup="dialog"
                    className={`cms-topbar__action relative w-12 h-12 rounded-full flex items-center justify-center transition-colors duration-200 ${showNotif ? 'is-open' : ''}`}
                  >
                    <Bell size={22} strokeWidth={2.2} aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center" aria-hidden="true">
                        <span className="absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75 animate-ping" />
                        <span className="relative min-w-[1.1rem] h-[1.1rem] px-1 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      </span>
                    )}
                  </button>
                </div>

              </div>
            </div>

            {/* Mobile: branch full-width row (not students - students keeps prior lg-only behavior) */}
            {showAdminBranch && !isStudentsTab && (
              <div className="md:hidden w-full cms-page-gutter pb-2.5">
                <BranchFilterDropdown fullWidth />
              </div>
            )}
          </header>

                <div
                  onScrollCapture={handleContentScroll}
                  className={
                    isInboxPage || isBiPage
                      ? `flex-1 min-h-0 w-full overflow-hidden flex flex-col cms-page-gutter py-3 sm:py-3 md:py-4 ${isInboxPage
                        ? ''
                        : 'pb-[env(safe-area-inset-bottom,0px)]'
                      }`
                      : isImmersivePage
                        ? 'flex-1 min-h-0 w-full overflow-hidden flex flex-col p-0'
                        : `flex-1 min-h-0 cms-page-gutter cms-shell-gutter py-3 sm:py-4 lg:px-0 lg:py-0 w-full max-w-full overflow-x-hidden overflow-y-auto overscroll-y-contain pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:pb-0 scroll-pb-[calc(1rem+env(safe-area-inset-bottom,0px))]${isFloatingTopbar ? ' cms-main-scroll--under-topbar' : ''}${isFloatingTopbar && hasMobileBranchRow ? ' cms-main-scroll--under-topbar-branch' : ''}${isFreePortalStudent ? ' student-canvas-bg' : ''}`
                  }
                  style={isInboxPage
                    ? { paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }
                    : undefined}
                >
            <div
              data-desktop-container={
                (isInboxPage || isBiPage || isImmersivePage)
                  ? 'full'
                  : (practiceSessionActive || isLessonPracticeCoursePage)
                    ? 'practice'
                    : 'standard'
              }
              className={
                isInboxPage || isBiPage
                  ? `cms-page min-w-0 w-full max-w-none flex-1 min-h-0 h-full flex flex-col overflow-hidden ${isInboxPage ? 'pt-4' : ''}${role === 'student' ? ' student-canvas' : ''}`
                  : isImmersivePage
                    ? `cms-page min-w-0 w-full max-w-none flex-1 min-h-0 h-full flex flex-col overflow-hidden${role === 'student' ? ' student-canvas' : ''}`
                    : (practiceSessionActive || isLessonPracticeCoursePage)
                      ? `cms-page min-w-0 w-full lg:max-w-5xl lg:mx-auto lg:px-8 lg:py-6${role === 'student' ? ' student-canvas' : ''}`
                      : `cms-page min-w-0 w-full lg:max-w-[1180px] lg:mx-auto lg:px-8 lg:py-6${role === 'student' ? ' student-canvas' : ''}`
              }
              {...(role === 'student'
                ? { 'data-student-shell': true, ...(isFreePortalStudent ? { 'data-free-portal-student': true } : {}) }
                : role === 'teacher'
                  ? { 'data-teacher-shell': true }
                  : role === 'admin' || role === 'staff'
                    ? { 'data-admin-shell': true }
                    : {})}
            >
              <Outlet context={{ session, role }} />
                  </div>
                </div>
              </>
            );
          })()}
        </main>

        {role === 'student' ? (
          <IdleMount><StudentQuizInviteHost /></IdleMount>
        ) : null}
        {(role === 'student' || role === 'teacher') ? (
          <Suspense fallback={null}><MeetStartAlert role={role} session={session} /></Suspense>
        ) : null}
        <IdleMount><ClassRoomHost /></IdleMount>

        <IdleMount>
          <LoginInboxAlertPopup
            role={role}
            userId={myId}
            adminRole={session?.adminRole || ''}
            blocked={
              showFreeSurvey
              || showWelcomeCelebration
              || !!courseCelebration
              || !!starBonusCelebration
              || (role === 'teacher' && !!teacherPaymentCelebration)
              || (role === 'student' && !!attendanceConfirm)
              || (role === 'student' && assignedTeacherModal.open)
              || (canManageAttendanceAdminPopups && !!attendanceDispute)
              || (role === 'teacher' && !!teacherAttendanceConfirm)
              || (role === 'teacher' && !!studentNotePopup)
              || (session?.mustChangePassword === true)
            }
          />
        </IdleMount>
        <DeferredMount when={showFreeSurvey}>
          <FreeSurveyModal
            open={showFreeSurvey}
            studentId={myId}
            onDone={() => {
              setFreeSurveyClosed(true);
              window.dispatchEvent(new Event('free-survey-done'));
            }}
          />
        </DeferredMount>
        <DeferredMount when={freeUnlockShow === 'fireworks'}>
          <WelcomeCelebrationOverlay
            open={freeUnlockShow === 'fireworks'}
            fireworksOnly
            onClose={finishFreeFireworks}
          />
        </DeferredMount>
        <DeferredMount when={showWelcomeCelebration && !showFreeSurvey}>
          <WelcomeCelebrationOverlay
            open={showWelcomeCelebration && !showFreeSurvey}
            role={role}
            name={displayName || session?.name || ''}
            variant="welcome"
            onClose={dismissWelcomeCelebration}
          />
        </DeferredMount>
        <DeferredMount when={!showWelcomeCelebration && !!courseCelebration}>
          <WelcomeCelebrationOverlay
            open={!showWelcomeCelebration && !!courseCelebration}
            role="student"
            name={displayName || session?.name || ''}
            variant="course_complete"
            courseName={courseCelebration?.courseName || ''}
            onClose={dismissCourseCelebration}
          />
        </DeferredMount>
        <DeferredMount when={!showWelcomeCelebration && !courseCelebration && !!starBonusCelebration}>
          <WelcomeCelebrationOverlay
            open={!showWelcomeCelebration && !courseCelebration && !!starBonusCelebration}
            role="teacher"
            name={displayName || session?.name || ''}
            variant="star_bonus"
            starBonus={starBonusCelebration}
            onClose={dismissStarBonusCelebration}
          />
        </DeferredMount>
        {role === 'student' && dailyReminderOpen && (
          <DailyPracticeReminder
            stats={dailyReminder?.stats}
            topicCount={dailyReminder?.topics?.length || 0}
            onClose={() => setDailyReminderOpen(false)}
            onStart={() => {
              setDailyReminderOpen(false);
              navigate('/student/daily-practice');
            }}
          />
        )}
        {role === 'student' && (
          <DeferredMount when={learningGoalOpen}>
            <LearningGoalModal
              open={learningGoalOpen}
              currentGoal={learningGoalData?.goal || null}
              onClose={closeLearningGoal}
              onSaved={(data) => {
                if (data) setLearningGoalData(data);
                setLearningGoalOpen(false);
              }}
            />
          </DeferredMount>
        )}
        <TeacherPaymentCelebration
          key={teacherPaymentCelebration?.id || 'none'}
          payment={teacherPaymentCelebration}
          remaining={Math.max(0, teacherPaymentNotices.length - 1)}
          onClose={dismissTeacherPaymentNotice}
          onViewDetail={() => {
            dismissTeacherPaymentNotice();
            navigate('/teacher/finance');
          }}
        />
        <DeferredMount when={role === 'student' && !!attendanceConfirm}>
          <StudentAttendanceConfirmModal
            open={role === 'student' && !!attendanceConfirm}
            payload={attendanceConfirm}
            busy={attendanceConfirmBusy}
            onAccept={() => handleStudentAttendanceDecision('accept')}
            onDispute={() => handleStudentAttendanceDecision('dispute')}
            onDismiss={dismissStudentAttendanceConfirm}
          />
        </DeferredMount>
        <StudentAssignedTeacherModal
          open={role === 'student' && assignedTeacherModal.open}
          teacher={assignedTeacherModal.teacher}
          loading={assignedTeacherModal.loading}
          onClose={() => setAssignedTeacherModal({ open: false, loading: false, teacher: null })}
        />
        <AdminAttendanceDisputeModal
          open={canManageAttendanceAdminPopups && !!attendanceDispute}
          payload={attendanceDispute}
          busy={attendanceDisputeBusy}
          onApprove={() => handleAdminDisputeDecision('approve')}
          onReject={() => handleAdminDisputeDecision('reject')}
          onClose={() => setAttendanceDispute(null)}
        />
        <TeacherAttendanceConfirmedModal
          open={role === 'teacher' && !!teacherAttendanceConfirm}
          payload={teacherAttendanceConfirm}
          onClose={dismissTeacherAttendanceConfirm}
        />
        <TeacherStudentNoteModal
          open={role === 'teacher' && !!studentNotePopup}
          payload={studentNotePopupLive}
          onClose={() => setStudentNotePopup(null)}
        />

        {showNotif && typeof document !== 'undefined' && createPortal(
          <div data-theme="giasutinhoc24h">
            <div
              className="cms-notif-backdrop md:hidden"
              aria-hidden="true"
              onClick={() => setShowNotif(false)}
            />
            <div
              ref={notifRef}
              role="dialog"
              aria-modal="true"
              aria-label="Danh sách thông báo"
              className="cms-notif-sheet dew-popover"
              style={{
                '--notif-top': `${notifPos.top}px`,
                '--notif-right': `${notifPos.right}px`,
              }}
            >
              <div className="md:hidden flex justify-center pt-2 pb-1" aria-hidden="true">
                <span className="w-10 h-1 rounded-full bg-slate-200" />
              </div>
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 flex-shrink-0">
                <h3 className="font-semibold text-slate-900 text-base">Thông báo mới</h3>
                <button
                  type="button"
                  onClick={() => setShowNotif(false)}
                  aria-label="Đóng thông báo"
                  className="w-11 h-11 rounded-xl bg-slate-50 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors duration-200"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                {myNotifications.length === 0 ? (
                  <div className="p-10 text-center">
                    <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
                      <Bell size={28} className="text-slate-300" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-slate-400">Không có thông báo mới nào</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-50">
                    {myNotifications.slice(0, notifLimit).map((n, idx) => {
                      const style = getNotifStyle(n.type, role);
                      const Icon = style.icon;
                      const nid = String(n.id || n._id || idx);
                      const rawNotifText = formatNotificationStudentMask(n.text || n.message || n.content, students, role === 'admin' || role === 'staff' || role === 'teacher');
                      const isPurchase = isPurchaseNotification(n);
                      const isLong = isPurchase || isLongNotificationText(rawNotifText);
                      const isExpanded = Boolean(expandedNotifIds[nid]);
                      return (
                        <div
                          key={`${n.id || n._id}-${idx}`}
                          onClick={() => {
                            markNotificationRead(n.id || n._id);
                            if (isPurchase) {
                              setShowNotif(false);
                              setNotifDetailModal(n);
                              return;
                            }
                            if (n.payload?.action === 'RESET_PASSWORD') {
                              window.dispatchEvent(new CustomEvent('open-reset-pw', { detail: n.payload }));
                            } else if (n.payload?.action === 'blog_published' && n.payload?.slug) {
                              const base = role === 'teacher' ? '/teacher' : role === 'student' ? '/student' : '/admin';
                              navigate(`${base}/news/${n.payload.slug}`);
                            } else if (n.payload?.kind === 'lms_qa' && n.payload?.qaId) {
                              const qaId = n.payload.qaId;
                              if (role === 'admin' || role === 'staff') {
                                navigate(`/admin/notifications?qaId=${encodeURIComponent(qaId)}`);
                              } else if (role === 'teacher') {
                                navigate(`/teacher/notifications?qaId=${encodeURIComponent(qaId)}`);
                              } else if (role === 'student') {
                                const p = n.path || `/student#materials?tab=qa&qaId=${encodeURIComponent(qaId)}`;
                                navigate(p.includes('#') ? p : `/student#materials?tab=qa&qaId=${encodeURIComponent(qaId)}`);
                              }
                            } else if (n.payload?.kind === 'attendance_dispute' && (role === 'admin' || role === 'staff') && canManageAttendanceAdminPopups) {
                              setShowNotif(false);
                              (async () => {
                                const fallback = {
                                  scheduleId: n.payload.scheduleId,
                                  studentName: n.payload.studentName,
                                  teacherName: n.payload.teacherName,
                                  course: n.payload.course,
                                  sessionNumber: n.payload.sessionNumber,
                                  totalSessions: n.payload.totalSessions,
                                  weekday: n.payload.weekday,
                                  dateLabel: n.payload.dateLabel,
                                  timeRange: n.payload.timeRange,
                                };
                                try {
                                  const res = await api.schedules.getDisputes();
                                  const live = (Array.isArray(res?.data) ? res.data : []).find(
                                    (p) => String(p?.scheduleId) === String(n.payload.scheduleId),
                                  );
                                  if (live) {
                                    setAttendanceDispute({ ...live, resolved: false });
                                    return;
                                  }
                                  // Đã giải quyết: lấy schedule để biết chấp thuận / không chấp thuận
                                  let sch = null;
                                  try {
                                    const one = await api.schedules.getById(n.payload.scheduleId);
                                    if (one?.success) sch = one.data;
                                  } catch { /* ignore */ }
                                  const st = String(sch?.studentConfirmStatus || '').toLowerCase();
                                  const status = String(sch?.status || '').toLowerCase();
                                  const rejected = st === 'admin_rejected'
                                    || status === 'cancelled'
                                    || status === 'canceled'
                                    || status === 'no_show';
                                  const approved = st === 'admin_approved'
                                    || st === 'accepted'
                                    || status === 'completed';
                                  setAttendanceDispute({
                                    ...fallback,
                                    ...(sch ? {
                                      studentName: sch.studentName || sch.studentId?.name || fallback.studentName,
                                      teacherName: sch.teacherName || sch.teacherId?.name || fallback.teacherName,
                                      course: sch.course || fallback.course,
                                      status: sch.status,
                                      studentConfirmStatus: sch.studentConfirmStatus
                                        || (rejected ? 'admin_rejected' : approved ? 'admin_approved' : 'admin_approved'),
                                    } : {
                                      studentConfirmStatus: 'admin_approved',
                                    }),
                                    resolved: true,
                                    resolveOutcome: rejected ? 'rejected' : 'approved',
                                  });
                                } catch {
                                  setAttendanceDispute({
                                    ...fallback,
                                    resolved: true,
                                    studentConfirmStatus: 'admin_approved',
                                    resolveOutcome: 'approved',
                                  });
                                }
                              })();
                            } else if (n.payload?.kind === 'attendance_confirm_pending' && role === 'student') {
                              setShowNotif(false);
                              openStudentAttendanceFromNotif(n.payload);
                            } else if (
                              role === 'student'
                              && (n.payload?.kind === 'attendance_admin_approved'
                                || n.payload?.kind === 'attendance_confirmed'
                                || n.payload?.kind === 'attendance_taken')
                            ) {
                              setShowNotif(false);
                              openStudentAttendanceFromNotif(n.payload, { forceResolved: true });
                            } else if (
                              role === 'student'
                              && n.payload?.kind === 'attendance_rejected'
                            ) {
                              setShowNotif(false);
                              openStudentAttendanceFromNotif(n.payload, { forceRejected: true });
                            } else if (
                              role === 'student'
                              && n.payload?.kind === 'attendance_dispute'
                            ) {
                              setShowNotif(false);
                              openStudentAttendanceFromNotif({
                                ...n.payload,
                                studentConfirmStatus: 'disputed',
                                waiting: true,
                              });
                            } else if (
                              role === 'student'
                              && (
                                String(n.title || '').includes('Đã điểm danh buổi học')
                                || String(n.title || '').includes('Điểm danh đã được chấp thuận')
                              )
                            ) {
                              setShowNotif(false);
                              openStudentAttendanceFromNotif({
                                ...(n.payload || {}),
                                course: n.payload?.course,
                                sessionNumber: n.payload?.completedSessions || n.payload?.sessionNumber,
                                totalSessions: n.payload?.totalRequired || n.payload?.totalSessions,
                                teacherName: n.payload?.teacherName,
                              }, { forceResolved: true });
                            } else if (
                              role === 'teacher'
                              && n.payload?.kind === 'admin_makeup_attendance'
                            ) {
                              setShowNotif(false);
                              openTeacherAttendanceConfirmed(n);
                            } else if (
                              role === 'student'
                              && (
                                n.payload?.kind === 'teacher_assigned'
                                || n.payload?.kind === 'teacher_reassigned'
                                || String(n.title || '').includes('Phân công giảng viên')
                                || String(n.title || '').includes('Giảng viên khóa học đã đổi')
                              )
                            ) {
                              setShowNotif(false);
                              openAssignedTeacherFromNotif(n.payload || {});
                            } else if (n.payload?.kind === 'star_bonus_eligible' && role === 'teacher') {
                              setShowNotif(false);
                              setStarBonusCelebration({
                                month: String(n.payload.month || ''),
                                monthLabel: n.payload.monthLabel || '',
                                amount: Number(n.payload.amount) || 0,
                                minStudents: n.payload.minStudents,
                                minStars: n.payload.minStars,
                                teacherId: myId,
                              });
                            } else if (n.payload?.kind === 'feed_interaction') {
                              setShowNotif(false);
                              const feedRole = role === 'admin' || role === 'staff'
                                ? 'admin'
                                : role === 'teacher' ? 'teacher' : 'student';
                              const params = new URLSearchParams();
                              if (n.payload?.postId) params.set('postId', String(n.payload.postId));
                              if (n.payload?.commentId) params.set('commentId', String(n.payload.commentId));
                              if (n.payload?.parentCommentId) params.set('parentCommentId', String(n.payload.parentCommentId));
                              const query = params.toString();
                              navigate(`/${feedRole}/feed${query ? `?${query}` : ''}`);
                            } else if (n.payload?.kind === 'lms_course_update') {
                              const action = n.payload?.action || '';
                              const isSoftware = String(action).startsWith('software_link');
                              const fallback = role === 'teacher'
                                ? (isSoftware ? '/teacher#software-links' : `/teacher#training?courseId=${encodeURIComponent(n.payload?.courseId || '')}`)
                                : (isSoftware ? '/student#materials-software' : `/student#materials-videos?courseId=${encodeURIComponent(n.payload?.courseId || '')}`);
                              const p = n.path || fallback;
                              if (String(p).includes('#')) {
                                const [pathPart, hashPart] = String(p).split('#');
                                navigate(pathPart || (role === 'teacher' ? '/teacher' : '/student'));
                                window.location.hash = hashPart || '';
                              } else {
                                navigate(p);
                              }
                            } else if (role === 'student' && n.payload?.kind === 'video_course_paid') {
                              setShowNotif(false);
                              const cid = String(n.payload?.courseId || '').trim();
                              const p = n.path || (cid
                                ? `/student#materials-videos?courseId=${encodeURIComponent(cid)}`
                                : '/student#materials-videos');
                              if (String(p).includes('#')) {
                                const [pathPart, hashPart] = String(p).split('#');
                                navigate(pathPart || '/student');
                                window.location.hash = hashPart || '';
                              } else {
                                navigate(p);
                              }
                            } else if (n.payload?.kind === 'lms_review') {
                              navigate(n.path || `/admin/notifications?reviewId=${encodeURIComponent(n.payload?.reviewId || '')}`);
                            } else if (role === 'teacher' && isTeacherRatingNotif(n)) {
                              openTeacherRatingDetail({
                                evaluationId: getEvaluationIdFromNotif(n),
                                studentId: n.payload?.studentId,
                                ...n,
                              });
                            } else if (role === 'teacher' && isTeacherAttendanceRejectedNotif(n)) {
                              setShowNotif(false);
                              openTeacherAttendanceConfirmed(n, { rejected: true });
                            } else if (role === 'teacher' && isTeacherAttendanceConfirmedNotif(n)) {
                              setShowNotif(false);
                              openTeacherAttendanceConfirmed(n);
                            } else if (role === 'teacher' && n.payload?.quizId) {
                              setShowNotif(false);
                              const detail = {
                                quizId: n.payload?.quizId,
                                studentId: n.payload?.studentId,
                                payload: n.payload,
                              };
                              try {
                                sessionStorage.setItem(PENDING_TEACHER_QUIZ_DETAIL_KEY, JSON.stringify(detail));
                              } catch { /* ignore */ }
                              if (location.pathname === '/teacher') {
                                window.dispatchEvent(new CustomEvent('open-teacher-quiz-detail', { detail }));
                              } else {
                                navigate('/teacher');
                              }
                            } else if (role === 'teacher' && isStudentScheduleNoteNotif(n)) {
                              setShowNotif(false);
                              openStudentNoteFromNotif(n);
                            } else if (role === 'teacher' && (n.payload?.type === 'schedule' || n.type === 'schedule')) {
                              // Chuyển hướng đến tab lịch học của giảng viên khi nhận thông báo ghi chú từ học viên
                              navigate('/teacher#schedule');
                            } else if (
                              (role === 'admin' || role === 'staff')
                              && canViewEvaluationNotifications
                              && (n.payload?.kind === 'admin_feedback'
                                || String(n.type || '').toUpperCase() === 'EVALUATION')
                            ) {
                              navigate('/admin#evaluations');
                            } else if (
                              (
                                (canManageStudentAdminPopups && n.title?.includes('Học viên mới đăng ký'))
                                || (canManageAttendanceAdminPopups && n.title?.includes('Điểm danh buổi học'))
                              )
                            ) {

                              const openPopup = (studentData) => {
                                setAdminQuickPopup({
                                  type: n.title?.includes('Học viên mới đăng ký') ? 'register' : 'attendance',
                                  notif: n,
                                  student: studentData,
                                });
                              };

                              if (n.payload?.studentId) {
                                api.students.getById(n.payload.studentId)
                                  .then(res => {
                                    if (res?.success && res?.data) {
                                      openPopup(res.data);
                                    } else {
                                      // fallback to local state
                                      const st = students.find((s) => String(s._id || s.id) === String(n.payload?.studentId));
                                      if (st) openPopup(st);
                                      else if (n.path) navigate(n.path);
                                    }
                                  })
                                  .catch(() => {
                                    const st = students.find((s) => String(s._id || s.id) === String(n.payload?.studentId));
                                    if (st) openPopup(st);
                                    else if (n.path) navigate(n.path);
                                  });
                              } else {
                                const st = students.find((s) => String(s._id || s.id) === String(n.payload?.studentId));
                                if (st) openPopup(st);
                                else if (n.path) navigate(n.path);
                              }
                            } else if (
                              canManageStudentAdminPopups
                              && n.payload?.kind === 'student_device_alert'
                              && n.payload?.studentId
                            ) {
                              setShowNotif(false);
                              window.dispatchEvent(new CustomEvent('open-student-detail', {
                                detail: { id: String(n.payload.studentId), tab: 'summary' },
                              }));
                            } else if (
                              role === 'student'
                              && n.payload?.kind === 'class_link_updated'
                              && /^https?:\/\//i.test(String(n.payload?.linkHoc || '').trim())
                            ) {
                              window.location.assign(String(n.payload.linkHoc).trim());
                            } else if (
                              !n.path
                              && String(n.type || '').toLowerCase() === 'message'
                            ) {
                              navigate(`/${role}/inbox`);
                            } else if (n.path) {
                              let targetPath = n.path;

                              if (targetPath.startsWith('http')) {
                                try {
                                  const urlObj = new URL(targetPath);
                                  targetPath = urlObj.pathname + urlObj.search + urlObj.hash;
                                } catch {
                                  // Keep the original target when it is not a valid absolute URL.
                                }
                              }

                              const targetPathname = targetPath.split(/[?#]/, 1)[0];
                              const studentSpaRoutes = [
                                '/student/exam',
                                '/student/inbox',
                                '/student/notifications',
                                '/student/news',
                                '/student/feed',
                                '/student/daily-practice',
                                '/student/cert-prep',
                                '/student/courses',
                                '/student/support',
                                '/student/center-info',
                                '/student/xp-shop',
                                '/student/ai-packages',
                                '/student/lesson-practice',
                              ];
                              const isStudentSpa = studentSpaRoutes.some((p) => targetPathname === p || targetPathname.startsWith(`${p}/`));
                              if (targetPath.startsWith('/admin/') && !['/admin/inbox', '/admin/news', '/admin/feed'].includes(targetPathname) && !targetPath.includes('/news/') && !targetPath.includes('#')) {
                                targetPath = '/admin#' + targetPath.replace('/admin/', '');
                              } else if (targetPath.startsWith('/student/') && !isStudentSpa && !targetPath.includes('/news/') && !targetPath.includes('#')) {
                                targetPath = '/student#' + targetPath.replace('/student/', '');
                              } else if (targetPath.startsWith('/teacher/') && !['/teacher/test', '/teacher/finance', '/teacher/inbox', '/teacher/profile', '/teacher/news', '/teacher/feed'].includes(targetPathname) && !targetPath.includes('/news/') && !targetPath.includes('#')) {
                                targetPath = '/teacher#' + targetPath.replace('/teacher/', '');
                              }

                              // /teacher?evaluationId=… → mở popup thay vì chỉ về trang chủ
                              if (role === 'teacher' && String(targetPath).includes('evaluationId=')) {
                                openTeacherRatingDetail({ path: targetPath, payload: n.payload });
                              } else {
                                if (role === 'student' && String(n.type).toLowerCase() === 'exam' && n.payload?.quizId) {
                                  targetPath = '/student/exam';
                                }
                                if (
                                  role === 'student'
                                  && targetPath === '/student#materials'
                                  && (/bài tập/i.test(String(n.title || '')) || String(n.payload?.type || '') === 'assignment')
                                ) {
                                  targetPath = '/student#materials-assignments';
                                }
                                if (String(targetPath).includes('#')) {
                                  const [pathPart, hashPart] = String(targetPath).split('#');
                                  navigate(pathPart || location.pathname || '/');
                                  window.location.hash = hashPart || '';
                                } else {
                                  navigate(targetPath);
                                }
                              }
                            }
                            setShowNotif(false);
                          }}
                          className={`px-4 py-3 hover:bg-slate-50 active:bg-slate-50 transition-colors duration-200 cursor-pointer flex gap-3 border-l-[3px] min-w-0 ${!n.read ? 'bg-slate-50/90 border-l-slate-900' : 'bg-white border-l-transparent opacity-80'}`}
                        >
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 relative ${style.bg} ${style.color}`}>
                            <Icon size={18} aria-hidden="true" />
                            {!n.read && (
                              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white bg-red-600" aria-hidden="true" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-0.5">
                              <span className={`text-[11px] font-semibold ${style.color}`}>{style.label}</span>
                              <span className="text-[11px] text-slate-400 font-medium flex-shrink-0">{formatTime(n.time || n.createdAt || n.timestamp)}</span>
                            </div>
                            {n.title && <h4 className={`text-sm font-semibold mb-0.5 break-anywhere ${!n.read ? 'text-slate-900' : 'text-slate-600'}`}>{n.title}</h4>}
                            {isPurchase && isExpanded ? (
                              <div className="mt-1.5" onClick={(e) => e.stopPropagation()}>
                                <PurchaseNotificationReceipt notif={n} compact />
                              </div>
                            ) : (
                              <p className={`text-[13px] leading-snug whitespace-pre-line break-anywhere ${isExpanded ? '' : 'line-clamp-2'} ${!n.read && !n.title ? 'text-slate-900 font-semibold' : !n.read ? 'text-slate-700' : 'text-slate-500'}`}>
                                {rawNotifText}
                              </p>
                            )}
                            {isLong ? (
                              <div className="mt-1 flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedNotifIds((prev) => ({ ...prev, [nid]: !prev[nid] }));
                                  }}
                                  className="text-[11.5px] font-bold text-slate-900 hover:text-slate-700 hover:underline cursor-pointer"
                                >
                                  {isExpanded ? 'Thu gọn' : 'Xem thêm'}
                                </button>
                                {isPurchase ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markNotificationRead(n.id || n._id);
                                      setShowNotif(false);
                                      setNotifDetailModal(n);
                                    }}
                                    className="text-[11.5px] font-bold text-slate-900 hover:text-slate-700 hover:underline cursor-pointer"
                                  >
                                    Chi tiết giao dịch ›
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2 flex-shrink-0">
                <button type="button" onClick={() => markNotificationRead()} className="text-[12px] font-semibold text-slate-500 hover:text-slate-900 transition-colors duration-200">Đọc tất cả</button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotif(false);
                    const base = role === 'teacher' ? '/teacher' : role === 'student' ? '/student' : '/admin';
                    navigate(`${base}/notifications`);
                  }}
                  className="text-[12px] font-semibold text-slate-900 hover:underline inline-flex items-center gap-0.5"
                >
                  Xem tất cả
                  <NavArrow size={14} className="text-slate-900" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {notifDetailModal && createPortal(
          <div
            data-theme="giasutinhoc24h"
            className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={notifDetailModal.title || 'Chi tiết thông báo'}
            onClick={(e) => {
              if (e.target === e.currentTarget) setNotifDetailModal(null);
            }}
          >
            <div className="dew-modal w-full max-w-md rounded-3xl border border-slate-100 bg-white p-5 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Chi tiết thông báo thanh toán
                  </p>
                  <h3 className="mt-0.5 text-base font-black text-slate-900 leading-snug">
                    {notifDetailModal.title || 'Thông báo giao dịch'}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                    {formatTime(notifDetailModal.time || notifDetailModal.createdAt || notifDetailModal.timestamp)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifDetailModal(null)}
                  aria-label="Đóng chi tiết thông báo"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {isPurchaseNotification(notifDetailModal) ? (
                <PurchaseNotificationReceipt notif={notifDetailModal} />
              ) : (
                <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                  {notifDetailModal.message || notifDetailModal.content || notifDetailModal.text}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setNotifDetailModal(null);
                    navigate('/student#profile');
                  }}
                  className="dew-btn-primary px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Xem lịch sử trong Hồ sơ
                </button>
                <button
                  type="button"
                  onClick={() => setNotifDetailModal(null)}
                  className="dew-btn-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        <ChangePasswordModal session={session} role={role} onLogout={handleLogout} />
        {pinUserKey ? (
          <>
            <PinLockSettingsModal userKey={pinUserKey} />
            <PinLockGate userKey={pinUserKey} userName={session?.name || ''} onLogout={handleLogout} />
          </>
        ) : null}

        {(ratingDetailLoading || ratingDetail || ratingDetailError) && role === 'teacher' ? (
          <TeacherRatingDetailModal
            rating={ratingDetail}
            loading={ratingDetailLoading}
            error={ratingDetailError}
            students={students}
            criteriaConfig={RATING_CRITERIA}
            onClose={() => {
              setRatingDetail(null);
              setRatingDetailError('');
              setRatingDetailLoading(false);
            }}
          />
        ) : null}
        {adminQuickPopup && (
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-bold text-slate-900 flex items-center gap-2 text-base">
                  {adminQuickPopup.type === 'register' ? <UserPlus size={18} className="text-red-600" aria-hidden="true" /> : <ClipboardCheck size={18} className="text-red-600" aria-hidden="true" />}
                  {adminQuickPopup.type === 'register' ? 'Học viên mới đăng ký' : 'Điểm danh buổi học'}
                </h3>
                <button aria-label="Đóng" type="button" onClick={() => setAdminQuickPopup(null)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100">
                  <X size={18} />
                </button>
              </div>
              <div className="p-5 space-y-4 text-sm font-medium">
                {adminQuickPopup.type === 'register' ? (
                  <>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Cơ sở:</span>
                      <span className="font-black text-slate-800">{adminQuickPopup.student.branchId?.name || adminQuickPopup.student.branchCode || adminQuickPopup.student.createdByBranch || 'Không rõ'}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Học viên:</span>
                      <span className="font-bold text-slate-800">{adminQuickPopup.student.name}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Môn học:</span>
                      <span className="font-bold text-blue-700">{adminQuickPopup.student.course}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Thời gian:</span>
                      <span className="font-bold text-slate-800">{formatTime(adminQuickPopup.notif.time || adminQuickPopup.notif.createdAt)}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">SĐT:</span>
                      <span className="font-bold text-slate-800">{adminQuickPopup.student.phone || adminQuickPopup.student.zalo || 'Không có'}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Thanh toán:</span>
                      <span className="font-bold text-emerald-600">{adminQuickPopup.student.paymentMethod === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Người lập phiếu:</span>
                      <span className="font-bold text-slate-800">
                        {adminQuickPopup.notif.payload?.creatorName
                          ? `${adminQuickPopup.notif.payload.creatorName} (${adminQuickPopup.notif.payload.creatorRole})`
                          : 'Hệ thống'}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Học viên:</span>
                      <span className="font-bold text-slate-800">{adminQuickPopup.student.name}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Môn học:</span>
                      <span className="font-bold text-blue-700">{adminQuickPopup.notif.payload?.course || adminQuickPopup.student.course}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Giảng viên:</span>
                      <span className="font-bold text-slate-800">{adminQuickPopup.notif.payload?.teacherName || 'Không rõ'}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Tiến độ:</span>
                      <span className="font-black text-emerald-600">Buổi {adminQuickPopup.notif.payload?.completedSessions || '?'} / {adminQuickPopup.notif.payload?.totalRequired || '?'}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Thời gian:</span>
                      <span className="font-bold text-slate-800">{formatTime(adminQuickPopup.notif.time || adminQuickPopup.notif.createdAt)}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">SĐT Học viên:</span>
                      <span className="font-bold text-slate-800">{adminQuickPopup.student.phone || adminQuickPopup.student.zalo || 'Không có'}</span>
                    </div>
                  </>
                )}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-3">
                <button
                  onClick={() => setAdminQuickPopup(null)}
                  className="flex-1 py-2.5 rounded-xl font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition"
                >
                  Đóng
                </button>
                <button
                  onClick={() => {
                    setAdminQuickPopup(null);
                    if (adminQuickPopup.type === 'register') {
                      navigate(`/admin#students?studentId=${adminQuickPopup.student._id || adminQuickPopup.student.id}`);
                    } else {
                      navigate(`/admin#students?studentId=${adminQuickPopup.student._id || adminQuickPopup.student.id}&tab=attendance`);
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 transition"
                >
                  Xem chi tiết
                </button>
              </div>
            </div>
          </div>
        )}


        {/* Thông báo tin nhắn mới & cuộc gọi nhỡ trượt từ phải & tự ẩn sau 10s */}
        <IncomingMessageToast session={session} role={role} />
        <WebCallManager session={session} role={role} />

        {/* Chat nổi toàn site + Command Palette (Ctrl+K) tải nền sau initial paint */}
        <IdleMount>
          <FloatingMessenger session={session} role={role} hidden={practiceSessionActive} />
          <CommandPalette
            role={role}
            userId={String(session?.id || session?._id || '')}
            isFreeTierStudent={isFreeTierAiStudent}
            isDewStudent={isFreePortalStudent}
          />
        </IdleMount>
        {lmsPlayerOpen && lmsAttentionVisible && (newUnreadNotificationCount > 0 || newUnreadMessageCount > 0) ? (
          <div className="cms-lms-attention" role="status" aria-live="polite">
            <span className="cms-lms-attention__label">Trong LMS</span>
            {newUnreadNotificationCount > 0 ? (
              <button
                type="button"
                className="cms-lms-attention__item cms-lms-attention__item--notification"
                onClick={() => { setShowNotif(true); setNotifLimit(5); }}
                aria-label={`${newUnreadNotificationCount} thông báo mới chưa đọc`}
              >
                <Bell size={15} aria-hidden="true" />
                <span>Thông báo</span>
                <strong>{newUnreadNotificationCount > 99 ? '99+' : newUnreadNotificationCount}</strong>
              </button>
            ) : null}
            {newUnreadMessageCount > 0 ? (
              <button
                type="button"
                className="cms-lms-attention__item cms-lms-attention__item--message"
                onClick={() => {
                  const latestUnreadDirectConversation = (getConversations(myId) || [])
                    .filter((conversation) => (
                      !conversation?.isGroup
                      && conversation?.user?.id != null
                      && Number(conversation?.unread) > 0
                    ))
                    .sort((a, b) => {
                      const timeA = new Date(a.lastTime || a.updatedAt || 0).getTime();
                      const timeB = new Date(b.lastTime || b.updatedAt || 0).getTime();
                      return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0);
                    })[0];
                  const peerId = latestUnreadDirectConversation?.user?.id;
                  navigate(inboxPath, {
                    state: peerId != null ? { openPeerId: String(peerId) } : null,
                  });
                }}
                aria-label={`${newUnreadMessageCount} tin nhắn mới chưa đọc`}
              >
                <MessageCircle size={15} aria-hidden="true" />
                <span>Tin nhắn</span>
                <strong>{newUnreadMessageCount > 99 ? '99+' : newUnreadMessageCount}</strong>
              </button>
            ) : null}
            <button
              type="button"
              className="cms-lms-attention__close"
              onClick={() => setLmsAttentionVisible(false)}
              aria-label="Thu gọn chỉ báo LMS"
              title="Thu gọn"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </FloatingMessengerProvider>
  );
};

const ChangePasswordModal = ({ session, role, onLogout }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [oldPassword, setOldPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [success, setSuccess] = React.useState(false);

  const isOtpReset = session?.mustChangePassword === true;
  const isSocialFirstSetup = Boolean(isOtpReset && session?.isFirstLogin === true);
  const skipOldPassword = isOtpReset;

  React.useEffect(() => {
    const handleOpen = () => {
      setIsOpen(true);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setError('');
      setSuccess(false);
    };
    window.addEventListener('open-change-password-modal', handleOpen);
    return () => window.removeEventListener('open-change-password-modal', handleOpen);
  }, []);

  React.useEffect(() => {
    setLoginOverlay('change-password', isOpen);
    if (isOpen) {
      setLoginOverlay('change-password-pending', false);
      return () => setLoginOverlay('change-password', false);
    }
    // Đóng modal: nếu đang buộc đặt lại MK từ Quên mật khẩu → giữ gate
    try {
      const stored = JSON.parse(localStorage.getItem(`${role}_user`) || '{}');
      if (stored?.mustChangePassword === true) {
        setLoginOverlay('change-password-pending', true);
      }
    } catch { /* ignore */ }
    return () => setLoginOverlay('change-password', false);
  }, [isOpen, role]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if ((!skipOldPassword && !oldPassword) || !newPassword || !confirmPassword) return setError('Vui lòng nhập đầy đủ thông tin.');
    if (newPassword !== confirmPassword) return setError('Mật khẩu mới không khớp.');
    if (newPassword.length < 6) return setError('Mật khẩu mới phải có ít nhất 6 ký tự.');

    setLoading(true); setError('');
    try {
      const res = await api.auth.changePassword(oldPassword, newPassword);
      if (res.success) {
        setSuccess(true);
        const key = `${role}_user`;
        try {
          const stored = JSON.parse(localStorage.getItem(key) || '{}');
          const next = { ...stored, isFirstLogin: false, mustChangePassword: false };
          localStorage.setItem(key, JSON.stringify(next));
          window.dispatchEvent(new CustomEvent('cms:session-patched', {
            detail: {
              id: stored.id || stored._id || session?.id || session?._id,
              _id: stored._id || stored.id || session?._id || session?.id,
              isFirstLogin: false,
              mustChangePassword: false,
            },
          }));
        } catch { /* ignore */ }
        setLoginOverlay('change-password-pending', false);
        window.dispatchEvent(new CustomEvent('cms:first-login-password-done'));
        setTimeout(() => setIsOpen(false), 1600);
      } else {
        setError(res.message || 'Lỗi khi đổi mật khẩu.');
      }
    } catch {
      setError('Lỗi kết nối đến máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  const pwThemeAttr = 'giasutinhoc24h';
  const isDewPw = true;

  return createPortal(
    <div
      data-theme={pwThemeAttr}
      className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-[2px]"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
    >
      <div className={`bg-white rounded-2xl sm:rounded-3xl w-full max-w-[420px] max-h-[min(92dvh,900px)] overflow-y-auto overflow-x-hidden shadow-2xl${isDewPw ? ' dew-modal' : ''}`}>
        <div className={isDewPw
          ? 'bg-gradient-to-r from-red-800 via-red-600 to-[#EF4444] px-6 py-5 flex items-center justify-between'
          : 'bg-red-600 px-6 py-5 flex items-center justify-between'}
        >
          <h3 id="change-password-title" className="text-white font-black text-lg flex items-center gap-2">
            <Lock size={20} aria-hidden="true" />
            {isSocialFirstSetup
              ? 'Tạo mật khẩu cho tài khoản'
              : isOtpReset
                ? 'Đặt lại mật khẩu mới'
                : session?.isFirstLogin === true
                  ? 'Tạo mật khẩu cá nhân'
                  : 'Đổi mật khẩu'}
          </h3>
          {!isOtpReset ? (
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng"
              className={isDewPw
                ? 'flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30 transition cursor-pointer'
                : 'text-white/80 hover:text-white transition cursor-pointer'}
            >
              <X size={isDewPw ? 17 : 20} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <div className="p-6">
          {success ? (
            <div className="text-center py-6">
              <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 size={32} className="text-emerald-600" aria-hidden="true" />
              </div>
              <p className="font-bold text-gray-800 text-lg">Đổi mật khẩu thành công!</p>
              <p className="text-gray-600 text-sm mt-1">Sử dụng mật khẩu mới cho lần đăng nhập sau.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {isOtpReset ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex items-start gap-2.5">
                  <ShieldCheck size={17} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs font-semibold text-emerald-800 leading-relaxed">
                    {isSocialFirstSetup
                      ? 'Đăng ký bằng Google / Facebook thành công. Hãy tạo mật khẩu cá nhân để bảo vệ tài khoản và dùng cho các lần đăng nhập sau.'
                      : 'Xác thực OTP thành công. Hãy tạo mật khẩu mới để bảo vệ tài khoản và tiếp tục sử dụng hệ thống.'}
                  </p>
                </div>
              ) : null}
              {error && <div role="alert" className="bg-red-50 text-red-700 text-xs font-bold p-3 rounded-xl border border-red-100">{error}</div>}
              {!skipOldPassword && (
                <div>
                  <label htmlFor="cms-old-password" className="text-xs font-bold text-slate-600 block mb-1">Mật khẩu hiện tại</label>
                  <input id="cms-old-password" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} autoComplete="current-password"
                    className="input-field" />
                </div>
              )}
              <div>
                <label htmlFor="cms-new-password" className="text-xs font-bold text-slate-600 block mb-1">Mật khẩu mới (ít nhất 6 ký tự)</label>
                <div className="relative">
                  <input id="cms-new-password" type={showNewPassword ? 'text' : 'password'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password"
                    className="input-field pr-10" />
                  <button type="button" onClick={() => setShowNewPassword((v) => !v)} aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="cms-confirm-password" className="text-xs font-bold text-slate-600 block mb-1">Nhập lại mật khẩu mới</label>
                <div className="relative">
                  <input id="cms-confirm-password" type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password"
                    className="input-field pr-10" />
                  <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} aria-label={showConfirmPassword ? 'Ẩn xác nhận mật khẩu' : 'Hiện xác nhận mật khẩu'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className={isDewPw
                  ? 'dew-btn-primary w-full py-3 text-sm font-extrabold cursor-pointer disabled:opacity-60'
                  : 'w-full btn-primary-blue py-3 cursor-pointer'}
              >
                {loading ? 'Đang xử lý...' : isOtpReset ? 'Lưu mật khẩu mới' : 'Xác nhận đổi'}
              </button>
              {isOtpReset && typeof onLogout === 'function' ? (
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={loading}
                  className={isDewPw
                    ? 'dew-btn-white w-full py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer'
                    : 'w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-700 transition inline-flex items-center justify-center gap-1.5 cursor-pointer'}
                >
                  <LogOut size={13} aria-hidden="true" />
                  Đăng xuất về trang đăng nhập
                </button>
              ) : null}
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default DashboardLayout;
