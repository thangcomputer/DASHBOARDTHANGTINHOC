import { Routes, Route, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { SocketProvider } from './context/SocketContext';
import { StudentsProvider } from './context/StudentsContext';
import { TeachersProvider } from './context/TeachersContext';
import { ScheduleProvider } from './context/ScheduleContext';
import { FinanceProvider } from './context/FinanceContext';
import { DataProvider } from './context/DataContext';
import { ToastProvider } from './utils/toast.jsx';
import ErrorBoundary from './components/ErrorBoundary';
import { LanguageProvider } from './context/LanguageContext';
// Giai đoạn 1 (hiệu năng): trang đăng nhập/đăng ký tách chunk riêng,
// người đã đăng nhập không phải tải các trang này.
const LoginPage = lazy(() => import('./components/LoginPage'));
const FreePortalPage = lazy(() => import('./components/FreePortalPage'));

const AdminLoginPage = lazy(() => import('./components/AdminLoginPage'));
const RegistrationForm = lazy(() => import('./components/RegistrationForm'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const TeacherDashboard = lazy(() => import('./components/TeacherDashboard'));
const StudentDashboard = lazy(() => import('./components/StudentDashboard'));
const StudentExamRoom = lazy(() => import('./components/StudentExamRoom'));
const StudentTest = lazy(() => import('./components/StudentTest'));
const TeacherTest = lazy(() => import('./components/TeacherTest'));
const TeacherFinanceAndTraining = lazy(() => import('./components/TeacherFinanceAndTraining'));
const Inbox = lazy(() => import('./components/Inbox'));
const NotificationCenterPage = lazy(() => import('./components/NotificationCenterPage'));
const FileCenterPage = lazy(() => import('./components/FileCenterPage'));
const BackupCenterPage = lazy(() => import('./components/BackupCenterPage'));
const MonitoringPage = lazy(() => import('./components/MonitoringPage'));
const AiCenterPage = lazy(() => import('./components/AiCenterPage'));
const BiDashboardPage = lazy(() => import('./components/BiDashboardPage'));
const WorkflowCenterPage = lazy(() => import('./components/WorkflowCenterPage'));
const FormReportBuilderPage = lazy(() => import('./components/FormReportBuilderPage'));
const TenantManagementPage = lazy(() => import('./components/TenantManagementPage'));
const PublicPaymentPage = lazy(() => import('./components/PublicPaymentPage'));
const FeedBoard = lazy(() => import('./components/FeedBoard'));
const NewsPage = lazy(() => import('./components/NewsPage'));
const CenterInfoPage = lazy(() => import('./components/centerInfo/CenterInfoPage'));
const SupportEntryPage = lazy(() => import('./components/SupportEntryPage'));
const LegalDocumentPage = lazy(() => import('./components/LegalDocumentPage'));
const DeleteAccountPage = lazy(() => import('./components/DeleteAccountPage'));
const CenterInfoManagePage = lazy(() => import('./components/centerInfo/CenterInfoManagePage'));
const CertPrepCatalogPage = lazy(() => import('./components/student/certPrep/CertPrepCatalogPage'));
const CertPrepLevelPage = lazy(() => import('./components/student/certPrep/CertPrepLevelPage'));
const CertPrepStudentPlayer = lazy(() => import('./components/student/certPrep/CertPrepStudentPlayer'));
const CertPrepResult = lazy(() => import('./components/student/certPrep/CertPrepResult'));
const LessonPracticeCatalogPage = lazy(() => import('./components/student/lessonPractice/LessonPracticeCatalogPage'));
const LessonPracticeUnitsPage = lazy(() => import('./components/student/lessonPractice/LessonPracticeUnitsPage'));
const LessonPracticePlayerPage = lazy(() => import('./components/student/lessonPractice/LessonPracticePlayerPage'));
const DailyPracticePage = lazy(() => import('./components/student/dailyPractice/DailyPracticePage'));
const GiaSuTinHoc24hXPShop = lazy(() => import('./components/student/dailyPractice/GiaSuTinHoc24hXPShop'));
const StudentCoursesCatalogPage = lazy(() => import('./components/student/courses/StudentCoursesCatalogPage'));
const StudentCourseCheckoutPage = lazy(() => import('./components/student/courses/StudentCourseCheckoutPage'));
const AIPackagesView = lazy(() => import('./components/ai/AIPackagesView'));
// Khung sau đăng nhập tách riêng để trang đăng nhập, đăng ký không phải tải; nạp sẵn khi máy rảnh.
const loadDashboardLayout = () => import('./components/DashboardLayout');
const DashboardLayout = lazy(loadDashboardLayout);
import StudentLearningAccessGate from './components/student/StudentLearningAccessGate';
import { ActiveCourseProvider } from './context/ActiveCourseContext';
import { SelfStudyLock } from './components/student/subscription/SubscriptionGate';
import FreeFeatureLock, { FreeHiddenRoute } from './components/student/dailyPractice/FreeFeatureLock';
import api, { clearTokens, getAccessToken, getRefreshToken, NetworkOfflineError } from './services/api';
import { getDeviceFingerprint } from './utils/deviceFingerprint';
import { useIsDesktopExamDevice } from './utils/examDevice';
import { BranchProvider } from './context/BranchContext';
import LoadingScreen from './components/LoadingScreen';
import DewMobileSplashLoader, { resetDewMobileSplashSession } from './components/giasutinhoc24h/DewMobileSplashLoader';
import { isGiaSuTinHoc24hAccount } from './utils/giaSuTinHoc24hTheme';
import TopLoadingBar from './components/ui/TopLoadingBar';
import PopupBanner from './components/PopupBanner';
import StreakHonorToast from './components/student/StreakHonorToast';
import StudyHeartbeat from './components/student/StudyHeartbeat';
import OfflineBanner from './components/OfflineBanner';
import { ModalProvider, useModal } from './utils/Modal.jsx';
import SecurityGuard from './components/SecurityGuard';
import FaviconSwitcher from './components/FaviconSwitcher';
import { unlockAudio } from './utils/sound';
import { getMessagingRole } from './lib/messagingRoles';
import { hasPermission, PERMISSIONS } from './constants/permissions';
import { isFreePortalSelfRegistrationStudent } from './utils/enrollments';
import { clearStorageKeepingPreferences, clearMessagingClientState } from './utils/logoutStorage';
import './App.css';

// ── Session helpers ──────────────────────────────────────────────────────────

const loadSession = () => {
  try {
    // Lấy link prefix của URL hiện tại để đoán Role đang định truy cập
    // ví dụ /admin/... -> ưu tiên tìm admin_user
    const path = window.location.pathname;
    const priorityRole = path.startsWith('/admin') ? 'admin'
      : path.startsWith('/teacher') ? 'teacher'
        : path.startsWith('/student') ? 'student'
          : null;

    const roles = ['admin', 'staff', 'teacher', 'student'];

    // 1. Kiểm tra role ưu tiên theo URL trước
    if (priorityRole === 'admin') {
      for (const r of ['admin', 'staff']) {
        const userStr = localStorage.getItem(`${r}_user`);
        if (userStr && (localStorage.getItem(`${r}_access_token`) || localStorage.getItem(`${r}_refresh_token`))) {
          return JSON.parse(userStr);
        }
      }
    } else if (priorityRole) {
      const userStr = localStorage.getItem(`${priorityRole}_user`);
      if (userStr && (localStorage.getItem(`${priorityRole}_access_token`) || localStorage.getItem(`${priorityRole}_refresh_token`))) {
        return JSON.parse(userStr);
      }
    }

    // 2. Fallback tìm bất kỳ role nào đang active
    for (const role of roles) {
      if (role === priorityRole) continue;
      const userStr = localStorage.getItem(`${role}_user`);
      if (userStr && (localStorage.getItem(`${role}_access_token`) || localStorage.getItem(`${role}_refresh_token`))) {
        return JSON.parse(userStr);
      }
    }
    return null;
  } catch { return null; }
};

const saveSession = (user) => {
  if (!user) return;
  const key = user.adminRole === 'STAFF' || user.role === 'staff' ? 'staff' : (user.role || 'admin');
  localStorage.setItem(`${key}_user`, JSON.stringify(user));
};
// ── Protected Route ───────────────────────────────────────────────────────────
const Guard = ({ allowedRoles, session, children }) => {
  const { showModal } = useModal();
  const location = useLocation();
  const sStatus = String(session?.status || '').toLowerCase();
  const isOnTeacherTest = session?.role === 'teacher' && location.pathname.includes('/teacher/test');
  const isTeacherExamOnly = session?.role === 'teacher' && ['pending', 'locked'].includes(sStatus);

  const isBanned = session?.isLocked === true || session?.exam_status === 'failed' || ['locked', 'failed', 'suspended'].includes(sStatus);
  const isInactive = session?.role === 'teacher' && sStatus === 'inactive';
  // GV pending/locked: vào /teacher/test xem tiến trình - không kick ra login
  const mustKick = !!(session && !isOnTeacherTest && !isTeacherExamOnly && (isBanned || isInactive) && session.role !== 'admin');

  // Dọn phiên server khi bị kick - tránh báo “đăng nhập máy khác” khi vào lại
  useEffect(() => {
    if (!mustKick || !session) return;
    const deviceId = getDeviceFingerprint();
    const role = session.role;
    let reason = session.lockReason || 'Tài khoản của bạn đã bị khóa do vi phạm hoặc bài thi KHÔNG ĐẠT.';
    if (isInactive) reason = 'Tài khoản chưa được cấp quyền đăng nhập. Vui lòng đợi Admin thao tác hoặc liên hệ lại.';
    localStorage.setItem(`${role}_ban_error`, reason);

    if (!localStorage.getItem('alerted_ban')) {
      showModal({
        title: 'Hệ thống thông báo',
        content: reason,
        type: 'warning',
        confirmText: 'Tôi đã hiểu',
      });
      localStorage.setItem('alerted_ban', 'true');
    }

    (async () => {
      try { await api.auth.logout(); } catch { /* ignore */ }
      clearTokens(role);
      clearMessagingClientState();
      localStorage.removeItem(`${role}_user`);
      if (deviceId) localStorage.setItem('cms_device_id_v1', deviceId);
    })();
  }, [mustKick, session, isInactive, showModal]);

  if (!session) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(session.role)) return <Navigate to="/login" replace />;

  if (mustKick) {
    return <Navigate to="/login" replace />;
  }
  localStorage.removeItem('alerted_ban');

  // GV pending/locked: chỉ được truy cập phòng kiểm tra /teacher/test.
  if (isTeacherExamOnly) {
    const p = location.pathname || '';
    const allowed = p === '/teacher/test' || p.startsWith('/teacher/test/');
    if (!allowed) {
      return <Navigate to="/teacher/test" replace />;
    }
  }

  return children;
};

/** Chặn deep-link trang admin khi STAFF thiếu quyền (menu đã ẩn nhưng URL vẫn mở được). */
const PermissionGuard = ({ session, permission, anyOf, superAdminOnly, children, fallback = '/admin' }) => {
  const isSuper = session?.id === 'admin' || session?.adminRole === 'SUPER_ADMIN';
  if (superAdminOnly && !isSuper) return <Navigate to={fallback} replace />;
  if (anyOf?.length) {
    if (!anyOf.some((p) => hasPermission(session, p))) return <Navigate to={fallback} replace />;
  } else if (permission && !hasPermission(session, permission)) {
    return <Navigate to={fallback} replace />;
  }
  return children;
};

function LessonPracticeRedirect() {
  const location = useLocation();
  return <Navigate to={`/student/daily-practice${location.search || ''}`} replace />;
}

// ── Student exam wrappers ─────────────────────────────────────────────────────
function StudentExamWrapper() {
  const nav = useNavigate();
  return (
    <ErrorBoundary inline>
      <StudentExamRoom
        onNavigate={(page) => nav(page === 'register' ? '/dangkykhoahoc' : `/${page}`)}
        onStartExam={(subjectId) => nav(`/student/exam/${subjectId}`)}
      />
    </ErrorBoundary>
  );
}

function StudentTestWrapper({ session }) {
  const { subjectId } = useParams();
  const nav = useNavigate();
  const allowStartExam = useIsDesktopExamDevice();

  if (!allowStartExam) {
    return (
      <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex items-center justify-center p-6 bg-slate-50">
        <div className="w-full max-w-md bg-white rounded-2xl border border-amber-200 shadow-sm p-6 text-center">
          <p className="text-lg font-bold text-slate-900">Thi chỉ dành cho máy tính</p>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed">
            Điện thoại và máy tính bảng không được làm bài thi. Bạn vẫn xem điểm tại Phòng thi.
          </p>
          <button
            type="button"
            onClick={() => nav('/student/exam')}
            className="mt-5 w-full min-h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
          >
            Về Phòng thi (xem điểm)
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="h-[100dvh] max-h-[100dvh] overflow-hidden">
        <StudentTest
          subjectId={subjectId}
          studentSbd={session?.phone || session?.sbd || '---'}
          studentName={session?.name || 'Học viên'}
          onBack={() => nav('/student/exam')}
        />
      </div>
    </ErrorBoundary>
  );
}

// ── Main Routes ───────────────────────────────────────────────────────────────
function AppRoutes({ session, isAuthLoading, onLogin, onLogout }) {
  const nav = useNavigate();

  const go = useCallback((page, data) => {
    const routes = {
      register: '/dangkykhoahoc',
      login: '/login',
      admin: '/admin',
      teacher: '/teacher',
      student: '/student',
      finance: '/teacher/finance',
      inbox: session?.role === 'student' ? '/student/inbox'
        : (session?.role === 'admin' || session?.role === 'staff') ? '/admin/inbox'
          : '/teacher/inbox',
      test: '/teacher/test',
    };
    nav(routes[page] || '/', { state: data });
  }, [nav, session]);

  // Đã đăng nhập: tải khung ngay. Chưa đăng nhập: đợi trang hiện xong rồi mới nạp sẵn.
  useEffect(() => {
    const preload = () => { loadDashboardLayout().catch(() => { /* Suspense sẽ tải lại khi cần */ }); };
    if (session || (isAuthLoading && loadSession())) { preload(); return undefined; }
    if (isAuthLoading) return undefined;
    const timer = setTimeout(preload, 3000);
    return () => clearTimeout(timer);
  }, [session, isAuthLoading]);

  // Hiển thị loading khi đang verify token
  if (isAuthLoading) {
    return (
      <LoadingScreen
        message="Đang xác thực tài khoản…"
        subtext="Hệ thống quản lý đào tạo Thắng Tin Học"
      />
    );
  }

  const sessionHome = session
    ? (session.role === 'admin' || session.role === 'staff' || session.adminRole === 'STAFF')
      ? '/admin'
      : session.role === 'teacher'
        ? (String(session.status || '').toLowerCase() === 'active' ? '/teacher' : '/teacher/test')
        : '/student'
    : null;
  const isAdminSession = Boolean(
    session && (session.role === 'admin' || session.role === 'staff' || session.adminRole === 'STAFF'),
  );

  return (
    <Suspense fallback={<LoadingScreen message="Đang tải dữ liệu trang…" />}><Routes>
      {/* ═══ Public ═══ */}
      <Route
        path="/"
        element={sessionHome
          ? <Navigate to={sessionHome} replace />
          : <Navigate to="/login" replace />}
      />
      <Route
        path="/login"
        element={sessionHome ? <Navigate to={sessionHome} replace /> : <LoginPage onLogin={onLogin} />}
      />
      <Route
        path="/DANGNHAPMIENPHI"
        element={sessionHome ? <Navigate to={sessionHome} replace /> : <FreePortalPage onLogin={onLogin} />}
      />
      <Route
        path="/admin/login"
        element={isAdminSession ? <Navigate to="/admin" replace /> : <AdminLoginPage onLogin={onLogin} />}
      />
      <Route path="/dangkykhoahoc" element={<RegistrationForm onNavigate={go} />} />
      <Route path="/dieu-khoan" element={<LegalDocumentPage initialTab="terms" />} />
      <Route path="/terms-of-service" element={<LegalDocumentPage initialTab="terms" />} />
      <Route path="/bao-mat" element={<LegalDocumentPage initialTab="privacy" />} />
      <Route path="/privacy-policy" element={<LegalDocumentPage initialTab="privacy" />} />
      <Route path="/xoa-tai-khoan" element={<DeleteAccountPage />} />
      <Route path="/delete-account" element={<DeleteAccountPage />} />
      <Route path="/pay/:sessionId" element={<Suspense fallback={<LoadingScreen message="Đang nạp cổng thanh toán…" />}><PublicPaymentPage /></Suspense>} />

      {/* ═══ Admin ═══ */}
      <Route element={
        <Guard allowedRoles={['admin', 'staff']} session={session}>
          <DashboardLayout role="admin" session={session} onLogout={onLogout} />
        </Guard>
      }>
        <Route path="/admin" element={<ErrorBoundary inline><AdminDashboard onNavigate={go} /></ErrorBoundary>} />
        <Route path="/admin/notifications" element={
          <ErrorBoundary inline><NotificationCenterPage role="admin" session={session} /></ErrorBoundary>
        } />
        <Route path="/admin/files" element={
          <PermissionGuard session={session} permission={PERMISSIONS.SYSTEM_SETTINGS}>
            <ErrorBoundary inline><FileCenterPage /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/backups" element={
          <PermissionGuard session={session} superAdminOnly>
            <ErrorBoundary inline><BackupCenterPage /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/monitoring" element={
          <PermissionGuard session={session} permission={PERMISSIONS.VIEW_LOGS}>
            <ErrorBoundary inline><MonitoringPage session={session} /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/ai" element={
          <PermissionGuard session={session} permission={PERMISSIONS.SYSTEM_SETTINGS}>
            <ErrorBoundary inline><AiCenterPage /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/bi" element={
          <PermissionGuard
            session={session}
            anyOf={[PERMISSIONS.MANAGE_FINANCE, PERMISSIONS.VIEW_BRANCH_REVENUE]}
          >
            <ErrorBoundary inline><BiDashboardPage /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/workflows" element={
          <PermissionGuard session={session} permission={PERMISSIONS.SYSTEM_SETTINGS}>
            <ErrorBoundary inline><WorkflowCenterPage /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/builder" element={
          <PermissionGuard session={session} permission={PERMISSIONS.SYSTEM_SETTINGS}>
            <ErrorBoundary inline><FormReportBuilderPage /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/tenants" element={
          <PermissionGuard session={session} superAdminOnly>
            <ErrorBoundary inline><TenantManagementPage /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/inbox" element={
          <PermissionGuard session={session} permission={PERMISSIONS.MANAGE_MESSAGES}>
            <ErrorBoundary inline>
              <Inbox
                currentUserId={session?.id}
                currentUserName={session?.name}
                currentUserRole={getMessagingRole(session)}
                onNavigate={go}
              />
            </ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/feed" element={
          <PermissionGuard session={session} anyOf={[PERMISSIONS.MANAGE_MESSAGES, PERMISSIONS.MANAGE_STUDENTS, PERMISSIONS.VIEW_TEACHERS]}>
            <ErrorBoundary inline><FeedBoard session={session} role="admin" /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/news" element={
          <PermissionGuard session={session} anyOf={[PERMISSIONS.MANAGE_BLOG, PERMISSIONS.MANAGE_MESSAGES, PERMISSIONS.VIEW_TEACHERS]}>
            <ErrorBoundary inline><NewsPage session={session} role="admin" /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/news/:slug" element={
          <PermissionGuard session={session} anyOf={[PERMISSIONS.MANAGE_BLOG, PERMISSIONS.MANAGE_MESSAGES, PERMISSIONS.VIEW_TEACHERS]}>
            <ErrorBoundary inline><NewsPage session={session} role="admin" /></ErrorBoundary>
          </PermissionGuard>
        } />
        <Route path="/admin/center-info" element={
          <ErrorBoundary inline><CenterInfoPage session={session} role="admin" /></ErrorBoundary>
        } />
        <Route path="/admin/center-info/manage" element={
          <PermissionGuard session={session} anyOf={[PERMISSIONS.MANAGE_CENTER_INFO]}>
            <ErrorBoundary inline><CenterInfoManagePage /></ErrorBoundary>
          </PermissionGuard>
        } />
      </Route>

      {/* ═══ Teacher ═══ */}
      <Route element={
        <Guard allowedRoles={['teacher', 'admin']} session={session}>
          <DashboardLayout role="teacher" session={session} onLogout={onLogout} />
        </Guard>
      }>
        <Route path="/teacher" element={<ErrorBoundary inline><TeacherDashboard onNavigate={go} /></ErrorBoundary>} />
        <Route path="/teacher/finance" element={<ErrorBoundary inline><TeacherFinanceAndTraining onNavigate={go} /></ErrorBoundary>} />
        <Route path="/teacher/notifications" element={
          <ErrorBoundary inline><NotificationCenterPage role="teacher" session={session} /></ErrorBoundary>
        } />
        <Route path="/teacher/inbox" element={
          <ErrorBoundary inline>
            <Inbox currentUserId={session?.id} currentUserName={session?.name} currentUserRole={getMessagingRole(session)} onNavigate={go} />
          </ErrorBoundary>
        } />
        <Route path="/teacher/feed" element={
          <ErrorBoundary inline><FeedBoard session={session} role="teacher" /></ErrorBoundary>
        } />
        <Route path="/teacher/news" element={
          <ErrorBoundary inline><NewsPage session={session} role="teacher" /></ErrorBoundary>
        } />
        <Route path="/teacher/news/:slug" element={
          <ErrorBoundary inline><NewsPage session={session} role="teacher" /></ErrorBoundary>
        } />
        <Route path="/teacher/center-info" element={
          <ErrorBoundary inline><CenterInfoPage session={session} role="teacher" /></ErrorBoundary>
        } />
        <Route path="/teacher/support" element={
          <ErrorBoundary inline><SupportEntryPage /></ErrorBoundary>
        } />
        <Route path="/teacher/test" element={
          <ErrorBoundary>
            <TeacherTest teacherName={session?.name || 'Giảng Viên'} onBack={() => nav('/teacher')} />
          </ErrorBoundary>
        } />
      </Route>

      {/* ═══ Student ═══ */}
      <Route element={
        <Guard allowedRoles={['student', 'admin']} session={session}>
          <ActiveCourseProvider session={session}>
            <StudentLearningAccessGate session={session}>
              <DashboardLayout role="student" session={session} onLogout={onLogout} />
            </StudentLearningAccessGate>
          </ActiveCourseProvider>
        </Guard>
      }>
        <Route path="/student" element={
          <ErrorBoundary inline>
            <StudentDashboard onNavigate={go} />
          </ErrorBoundary>
        } />
        <Route path="/student/courses" element={
          (session?.role === 'admin' || session?.accountType === 'dewskill' || session?.freePortal === true || isFreePortalSelfRegistrationStudent(session)) ? (
            <ErrorBoundary inline>
              <StudentCoursesCatalogPage session={session} />
            </ErrorBoundary>
          ) : (
            <Navigate to="/student" replace />
          )
        } />
        <Route path="/student/courses/pay/:sessionId" element={
          (session?.role === 'admin' || session?.accountType === 'dewskill' || session?.freePortal === true || isFreePortalSelfRegistrationStudent(session)) ? (
            <ErrorBoundary inline>
              <StudentCourseCheckoutPage />
            </ErrorBoundary>
          ) : (
            <Navigate to="/student" replace />
          )
        } />
        <Route path="/student/ai-packages" element={
          <ErrorBoundary inline>
            <AIPackagesView user={session} />
          </ErrorBoundary>
        } />
        <Route path="/student/exam" element={
          <ErrorBoundary inline>
            <FreeFeatureLock session={session}>
              <SelfStudyLock><StudentExamWrapper session={session} /></SelfStudyLock>
            </FreeFeatureLock>
          </ErrorBoundary>
        } />
        <Route path="/student/notifications" element={
          <ErrorBoundary inline><NotificationCenterPage role="student" session={session} /></ErrorBoundary>
        } />
        <Route path="/student/inbox" element={
          <ErrorBoundary inline>
            <FreeFeatureLock session={session}>
              <Inbox currentUserId={session?.id} currentUserName={session?.name} currentUserRole={getMessagingRole(session)} onNavigate={go} />
            </FreeFeatureLock>
          </ErrorBoundary>
        } />
        <Route path="/student/feed" element={
          <ErrorBoundary inline>
            <FreeFeatureLock session={session}>
              <FeedBoard session={session} role="student" />
            </FreeFeatureLock>
          </ErrorBoundary>
        } />
        <Route path="/student/news" element={
          <ErrorBoundary inline>
            <FreeHiddenRoute session={session}><NewsPage session={session} role="student" /></FreeHiddenRoute>
          </ErrorBoundary>
        } />
        <Route path="/student/news/:slug" element={
          <ErrorBoundary inline>
            <FreeHiddenRoute session={session}><NewsPage session={session} role="student" /></FreeHiddenRoute>
          </ErrorBoundary>
        } />
        <Route path="/student/center-info" element={
          <ErrorBoundary inline>
            <FreeHiddenRoute session={session}><CenterInfoPage session={session} role="student" /></FreeHiddenRoute>
          </ErrorBoundary>
        } />
        <Route path="/student/support" element={
          <ErrorBoundary inline>
            <FreeFeatureLock session={session}>
              <SelfStudyLock><SupportEntryPage /></SelfStudyLock>
            </FreeFeatureLock>
          </ErrorBoundary>
        } />
        <Route path="/student/cert-prep" element={
          <ErrorBoundary inline>
            <FreeFeatureLock session={session}>
              <SelfStudyLock><CertPrepCatalogPage /></SelfStudyLock>
            </FreeFeatureLock>
          </ErrorBoundary>
        } />
        <Route path="/student/cert-prep/levels/:levelId" element={
          <ErrorBoundary inline>
            <FreeFeatureLock session={session}>
              <SelfStudyLock><CertPrepLevelPage /></SelfStudyLock>
            </FreeFeatureLock>
          </ErrorBoundary>
        } />
        <Route path="/student/cert-prep/result/:sessionId" element={
          <ErrorBoundary inline>
            <FreeFeatureLock session={session}>
              <SelfStudyLock><CertPrepResult /></SelfStudyLock>
            </FreeFeatureLock>
          </ErrorBoundary>
        } />
        <Route path="/student/lesson-practice" element={<LessonPracticeRedirect />} />
        <Route path="/student/lesson-practice/subjects/:subjectId" element={
          <ErrorBoundary inline>
            <FreeHiddenRoute session={session}>
              <SelfStudyLock><LessonPracticeUnitsPage /></SelfStudyLock>
            </FreeHiddenRoute>
          </ErrorBoundary>
        } />
        <Route path="/student/lesson-practice/units/:unitId" element={<LessonPracticeRedirect />} />
        <Route path="/student/daily-practice" element={
          <ErrorBoundary inline>
            <SelfStudyLock allowWhenExpired={session?.freePortal === true || session?.accountType === 'dewskill'}><DailyPracticePage /></SelfStudyLock>
          </ErrorBoundary>
        } />
        <Route path="/student/xp-shop" element={
          <ErrorBoundary inline>
            <SelfStudyLock allowWhenExpired={session?.freePortal === true || session?.accountType === 'dewskill'}><GiaSuTinHoc24hXPShop /></SelfStudyLock>
          </ErrorBoundary>
        } />
      </Route>

      {/* ═══ Fullscreen Exam (chỉ khi vào làm bài) ═══ */}
      <Route path="/student/exam/quiz" element={<Navigate to="/student/exam" replace />} />
      <Route path="/student/exam/cert" element={<Navigate to="/student/exam" replace />} />
      <Route path="/student/exam/:subjectId" element={
        <Guard allowedRoles={['student', 'admin']} session={session}>
          <StudentLearningAccessGate session={session} allowHashes={[]}>
            <FreeFeatureLock session={session}>
              <SelfStudyLock><StudentTestWrapper session={session} /></SelfStudyLock>
            </FreeFeatureLock>
          </StudentLearningAccessGate>
        </Guard>
      } />

      <Route path="/student/cert-prep/play/:sessionId" element={
        <Guard allowedRoles={['student', 'admin']} session={session}>
          <StudentLearningAccessGate session={session} allowHashes={[]}>
            <ErrorBoundary inline>
              <FreeFeatureLock session={session}>
                <SelfStudyLock><CertPrepStudentPlayer /></SelfStudyLock>
              </FreeFeatureLock>
            </ErrorBoundary>
          </StudentLearningAccessGate>
        </Guard>
      } />

      {/* ═══ Fallback ═══ */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────

import { useToast } from './utils/useToast';
function GlobalApiErrorHandler() {
  const toast = useToast();
  useEffect(() => {
    const handler = (e) => {
      const msg = e.detail?.message || 'Lỗi API';
      const status = e.detail?.status;
      if (status === 403 || status >= 500) {
        toast.error(msg);
      }
    };
    window.addEventListener('cms:api-error', handler);
    return () => window.removeEventListener('cms:api-error', handler);
  }, [toast]);
  return null;
}

function App() {
  const [session, setSession] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [dewSplashKey, setDewSplashKey] = useState(1);
  const [initialSavedUser] = useState(() => loadSession());
  const initialDewMobile = typeof window !== 'undefined'
    && window.innerWidth < 1024
    && isGiaSuTinHoc24hAccount(initialSavedUser);
  const navigate = useNavigate();

  // Mở khóa AudioContext sau tương tác đầu tiên (Chrome/Safari yêu cầu)
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // ── Khôi phục session khi reload ──────────────────────────────────────────
  useEffect(() => {
    const restoreSession = async () => {
      const savedUser = loadSession();

      if (!savedUser) {
        setIsAuthLoading(false);
        return;
      }

      try {
        const res = await api.auth.me();

        if (res.success && res.data) {
          const storageRole = savedUser.adminRole === 'STAFF' || savedUser.role === 'staff' ? 'staff' : (savedUser.role || 'student');
          const storedToken = getAccessToken(storageRole) || savedUser.token || savedUser.accessToken || '';
          // /me cũ có thể thiếu key gender → không xóa gender đã có trong session
          const freshUser = {
            ...savedUser,
            ...res.data,
            ...(storedToken ? { token: storedToken, accessToken: storedToken } : {}),
            gender: Object.prototype.hasOwnProperty.call(res.data, 'gender')
              ? (res.data.gender || savedUser.gender || '')
              : (savedUser.gender || ''),
            avatar: Object.prototype.hasOwnProperty.call(res.data, 'avatar')
              ? (res.data.avatar || savedUser.avatar || '')
              : (savedUser.avatar || ''),
          };
          setSession(freshUser);
          saveSession(freshUser);
        } else {
          const storageRole = savedUser.adminRole === 'STAFF' || savedUser.role === 'staff' ? 'staff' : (savedUser.role || 'student');
          const fatalCodes = new Set([
            'TOKEN_VERSION_MISMATCH',
            'SESSION_REVOKED',
            'TOKEN_REVOKED',
            'REFRESH_REUSE',
            'REFRESH_REPLAY',
            'ACCOUNT_LOCKED',
            'ACCOUNT_DISABLED',
            'USER_NOT_FOUND',
          ]);
          const tokensCleared = !getAccessToken(storageRole) && !getRefreshToken(storageRole);
          const isFatalAuth = res?.status === 401 && res?.code && fatalCodes.has(res.code);
          if (tokensCleared || isFatalAuth) {
            clearTokens(savedUser.role);
            if (storageRole !== savedUser.role) clearTokens(storageRole);
            clearMessagingClientState();
            setSession(null);
          } else {
            // Lỗi tạm thời (502/503/429/mạng) → giữ nguyên phiên đăng nhập
            setSession(savedUser);
          }
        }
      } catch (err) {
        // Mất mạng / server unreachable → giữ phiên local, không đá về login
        if (err?.name === 'NetworkOfflineError' || err instanceof NetworkOfflineError || err?.isNetworkError) {
          setSession(savedUser);
        } else {
          const storageRole = savedUser.adminRole === 'STAFF' || savedUser.role === 'staff' ? 'staff' : (savedUser.role || 'student');
          const fatalCodes = new Set([
            'TOKEN_VERSION_MISMATCH',
            'SESSION_REVOKED',
            'TOKEN_REVOKED',
            'REFRESH_REUSE',
            'REFRESH_REPLAY',
            'ACCOUNT_LOCKED',
            'ACCOUNT_DISABLED',
            'USER_NOT_FOUND',
          ]);
          const tokensCleared = !getAccessToken(storageRole) && !getRefreshToken(storageRole);
          const isFatalAuth = err?.status === 401 && err?.code && fatalCodes.has(err.code);
          if (tokensCleared || isFatalAuth) {
            clearTokens(savedUser.role);
            if (storageRole !== savedUser.role) clearTokens(storageRole);
            clearMessagingClientState();
            setSession(null);
          } else {
            setSession(savedUser);
          }
        }
      } finally {
        setIsAuthLoading(false);
      }
    };

    restoreSession();
  }, []);

  // Sidebar / modal có thể patch session (gender, isFirstLogin, welcome…) vào localStorage
  useEffect(() => {
    const onPatched = (e) => {
      const patched = e?.detail;
      if (!patched) return;
      setSession((prev) => {
        if (!prev) return prev;
        if (String(prev.id || prev._id) !== String(patched.id || patched._id)) return prev;
        const next = { ...prev, ...patched };
        // Giữ id/_id ổn định
        next.id = prev.id || prev._id;
        next._id = prev._id || prev.id;
        try {
          const key = `${prev.role || 'student'}_user`;
          localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) || '{}'), ...next }));
        } catch { /* ignore */ }
        return next;
      });
    };
    window.addEventListener('cms:session-patched', onPatched);
    return () => window.removeEventListener('cms:session-patched', onPatched);
  }, []);

  // Cập nhật token mới vào React session ngay khi api.js xoay vòng token để SocketProvider tự kết nối lại
  useEffect(() => {
    const onTokensUpdated = (e) => {
      const detail = e?.detail;
      if (!detail?.accessToken) return;
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          token: detail.accessToken,
          accessToken: detail.accessToken,
          ...(detail.refreshToken ? { refreshToken: detail.refreshToken } : {}),
        };
      });
    };
    window.addEventListener('cms:tokens-updated', onTokensUpdated);
    return () => window.removeEventListener('cms:tokens-updated', onTokensUpdated);
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    const decodeDsid = (jwtStr) => {
      try {
        const part = String(jwtStr || '').split('.')[1];
        if (!part) return '';
        const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
        return JSON.parse(json)?.dsid || '';
      } catch {
        return '';
      }
    };
    const storageRole = session.adminRole === 'STAFF' || session.role === 'staff'
      ? 'staff'
      : (session.role || 'student');
    const loginPath = session.role === 'admin' || session.role === 'staff' || session.adminRole === 'STAFF'
      ? '/admin/login?msg=session_replaced'
      : '/login?msg=session_replaced';
    const currentSessionToken = session.token || session.accessToken || getAccessToken(storageRole) || '';

    const handleKickOrSync = (event, checkDsid = false) => {
      const eventToken = event?.detail?.token;
      if (eventToken && currentSessionToken && eventToken !== currentSessionToken) return;
      if (checkDsid) {
        const targetDsid = event?.detail?.deviceSessionId;
        if (targetDsid && currentSessionToken) {
          const currentDsid = decodeDsid(currentSessionToken);
          if (currentDsid && currentDsid !== targetDsid) return;
        }
      }

      const latestStoredToken = getAccessToken(storageRole);
      if (latestStoredToken && currentSessionToken && latestStoredToken !== currentSessionToken) {
        const latestUser = loadSession();
        if (latestUser) {
          setSession({ ...latestUser, token: latestStoredToken, accessToken: latestStoredToken });
          return;
        }
      }

      clearTokens(storageRole);
      if (session.role && session.role !== storageRole) clearTokens(session.role);
      clearMessagingClientState();
      setSession(null);
      navigate(loginPath, { replace: true });
    };

    const onSessionReplaced = (event) => handleKickOrSync(event, false);
    const onForceLogout = (event) => handleKickOrSync(event, true);

    window.addEventListener('cms:session-replaced', onSessionReplaced);
    window.addEventListener('cms:force-logout', onForceLogout);
    return () => {
      window.removeEventListener('cms:session-replaced', onSessionReplaced);
      window.removeEventListener('cms:force-logout', onForceLogout);
    };
  }, [navigate, session]);

  // Tab nền chuyển lại sang active → kiểm tra nhanh phiên với server để đá ngay nếu đã đăng nhập nơi khác
  useEffect(() => {
    if (!session) return undefined;
    let lastCheckAt = Date.now();
    const verifyActiveSession = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastCheckAt < 5000) return;
      lastCheckAt = now;
      try {
        await api.auth.me();
      } catch {
        /* apiFetch đã xử lý 401 fatal và điều hướng */
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') verifyActiveSession();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', verifyActiveSession);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', verifyActiveSession);
    };
  }, [session]);

  const handleLogout = useCallback(async () => {
    if (!session) {
      navigate('/login');
      return;
    }
    const deviceId = getDeviceFingerprint();
    const role = session.role;
    try { await api.auth.logout(); } catch { /* ignore */ }
    clearTokens(role);
    clearStorageKeepingPreferences();
    resetDewMobileSplashSession();
    if (deviceId) localStorage.setItem('cms_device_id_v1', deviceId);
    setSession(null);
    navigate('/login');
  }, [navigate, session]);

  const handleLogin = useCallback((account) => {
    // ⭐ Fix: Login mới thì dọn dẹp sạch sẽ session cũ của role khác để tránh xung đột
    const keepKey = account.adminRole === 'STAFF' || account.role === 'staff' ? 'staff' : (account.role || 'admin');
    const roles = ['admin', 'staff', 'teacher', 'student'];
    roles.forEach((r) => {
      if (r !== keepKey) {
        localStorage.removeItem(`${r}_user`);
        localStorage.removeItem(`${r}_access_token`);
        localStorage.removeItem(`${r}_refresh_token`);
      }
    });
    localStorage.removeItem('thvp_user');
    clearMessagingClientState();

    saveSession(account);
    setSession(account);
    if (isGiaSuTinHoc24hAccount(account)) {
      resetDewMobileSplashSession();
      setDewSplashKey((prev) => prev + 1);
    }
    const teacherHome = String(account.status || '').toLowerCase() === 'active' ? '/teacher' : '/teacher/test';
    const redirects = { admin: '/admin', staff: '/admin', teacher: teacherHome, student: '/student' };
    navigate(redirects[account.role] || '/');
  }, [navigate]);

  const handleSessionChange = useCallback((newSession) => {
    setSession(newSession);
    saveSession(newSession);
  }, []);

  useEffect(() => {
    const unlock = (event) => {
      const nextSub = event?.detail?.subscription;
      setSession((prev) => {
        if (!prev?.freePortal) return prev;
        if (prev.freeUnlocked && !nextSub) return prev;
        const next = {
          ...prev,
          freeUnlocked: true,
          ...(nextSub ? { subscription: nextSub } : {}),
        };
        saveSession(next);
        return next;
      });
    };
    window.addEventListener('free-portal-unlocked', unlock);
    const lockMenus = (event) => {
      const nextSub = event?.detail?.subscription;
      setSession((prev) => {
        if (!prev?.freePortal) return prev;
        if (prev.freeUnlocked === false && !nextSub) return prev;
        const next = {
          ...prev,
          freeUnlocked: false,
          ...(nextSub ? { subscription: nextSub } : {}),
        };
        saveSession(next);
        return next;
      });
    };
    window.addEventListener('free-portal-locked', lockMenus);
    const onSubUpdated = (event) => {
      const detail = event?.detail;
      if (!detail || typeof detail !== 'object') return;
      setSession((prev) => {
        if (!prev || prev.role !== 'student') return prev;
        const next = {
          ...prev,
          ...(typeof detail.freeUnlocked === 'boolean' ? { freeUnlocked: detail.freeUnlocked } : {}),
          ...(detail.subscription ? { subscription: detail.subscription } : {}),
        };
        saveSession(next);
        return next;
      });
    };
    window.addEventListener('cms:subscription-updated', onSubUpdated);
    const surveyDone = () => {
      setSession((prev) => {
        if (!prev?.freePortal || prev.needsFreeSurvey === false) return prev;
        const next = { ...prev, needsFreeSurvey: false };
        saveSession(next);
        return next;
      });
    };
    window.addEventListener('free-survey-done', surveyDone);
    return () => {
      window.removeEventListener('free-portal-unlocked', unlock);
      window.removeEventListener('free-portal-locked', lockMenus);
      window.removeEventListener('cms:subscription-updated', onSubUpdated);
      window.removeEventListener('free-survey-done', surveyDone);
    };
  }, []);

  return (
    <LanguageProvider>
      <ErrorBoundary>
        <TopLoadingBar />
      {!initialDewMobile ? <LoadingScreen splash onReady={() => {}} /> : null}
      <DewMobileSplashLoader
        user={session || (isAuthLoading && initialDewMobile ? initialSavedUser : null)}
        triggerKey={dewSplashKey}
      />
      <OfflineBanner />
      <SocketProvider
        userId={session ? (session.id || session._id) : ''}
        role={getMessagingRole(session) || session?.role || ''}
        adminRole={session?.adminRole || ''}
        name={session?.name || ''}
        token={session ? (session.token || session.accessToken || getAccessToken(session.adminRole === 'STAFF' || session.role === 'staff' ? 'staff' : (session.role || 'student')) || '') : ''}
      >
        <ModalProvider>
          <SecurityGuard />
          <FaviconSwitcher />
          <StudentsProvider user={session}>
            <TeachersProvider user={session}>
              <ScheduleProvider user={session}>
                <FinanceProvider user={session}>
                  <DataProvider key={session?.id || 'guest'} user={session} onLogout={handleLogout}>
                    <BranchProvider session={session}>
                      <ToastProvider>
                        <GlobalApiErrorHandler />
                        <AppRoutes
                          session={session}
                          onSessionChange={handleSessionChange}
                          isAuthLoading={isAuthLoading}
                          onLogin={handleLogin}
                          onLogout={handleLogout}
                        />
                        {/* Popup thông báo - Nhân viên (cùng cấu hình với tab Popup) */}
                        {session?.role === 'staff' && <PopupBanner role="staff" />}
                        {session?.role === 'student' && <StudyHeartbeat />}
                        <StreakHonorToast session={session} />
                      </ToastProvider>
                    </BranchProvider>
                  </DataProvider>
                </FinanceProvider>
              </ScheduleProvider>
            </TeachersProvider>
          </StudentsProvider>
        </ModalProvider>
      </SocketProvider>
      </ErrorBoundary>
    </LanguageProvider>
  );
}

export default App;
