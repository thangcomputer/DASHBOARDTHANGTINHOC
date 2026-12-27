import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  LayoutDashboard, Home, BookOpen, Droplets, Calendar, CalendarDays, MessageSquare, MessageCircle, UserRound,
  Trophy, FileText, Download, Video, Bell, LogOut, ChevronDown, ChevronUp,
  GraduationCap, Users, DollarSign, ClipboardList, CheckSquare, Pin, PinOff,
  Settings, User, Star, AlertTriangle, Lock, Volume2, VolumeX, BarChart3, HardDrive, Archive, Activity, Sparkles, GitBranch, FormInput, Building2,
  Newspaper, Radio, Award, FileBox, Headphones, Layers, Link2, WalletCards, KeyRound, Gamepad2, ShoppingBag, Ticket,
} from 'lucide-react';
import { PIN_SETTINGS_EVENT } from '../utils/pinLock';
import { useNavigate, useLocation } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { isSoundMuted, setSoundMuted, SOUND_MUTE_CHANGED_EVENT } from '../utils/sound';
import { DEWSKILL_SOUND_MUTE_EVENT, dewSound, isDewSoundMuted, setDewSoundMuted } from '../utils/dewSound';
import { PERMISSIONS, DEWSKILL_ADMIN_DEFAULT_PERMISSIONS } from '../constants/permissions';
import { hasLearningAccessEnrollment, isFreePortalSelfRegistrationStudent, isUnpaidTuitionAlertStudent } from '../utils/enrollments';
import { visibleInboxUnread } from '../lib/inboxUnread';
import { useStudentSubscription } from './student/subscription/subscriptionContext';
import { useFreePortalLock, useFreePortalMenu, FREE_HIDDEN_KEYS } from './student/dailyPractice/FreeFeatureLock';
import { hasFeedPostAccess } from '../utils/subscription';
import useAIQuota from '../hooks/useAIQuota';
import SidebarAIPlanCard from './ai/SidebarAIPlanCard';
import { deriveSidebarAiPlan } from '../utils/sidebarAiPlan';
import EditableAvatar from './EditableAvatar';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeModeCard from './ThemeModeCard';
import { useTheme } from '../utils/theme';
import api, { getWebSettingsCached } from '../services/api';
import { prefetchRouteByPath } from '../utils/routePrefetch';
import { useLanguage } from '../context/LanguageContext';

const INBOX_FOOTER_HIDE_MS = 1500;

/** Màu icon dock đồng bộ Dewdrop. */
const MOBILE_NAV_TONE_HEX = {
  schedule: '#2563EB',
  inbox: '#7C3AED',
  feed: '#D97706',
  dashboard: '#DC2626',
  'courses-catalog': '#DC2626',
  finance: '#DC2626',
  'daily-practice': '#DC2626',
  'xp-shop': '#F59E0B',
  'lesson-practice': '#0891B2',
  support: '#0891B2',
  profile: '#4F46E5',
};

const DESKTOP_NAV_TONE_HEX = {
  dashboard: '#DC2626',
  'courses-catalog': '#059669',
  'daily-practice': '#2563EB',
  'lesson-practice': '#0891B2',
  schedule: '#2563EB',
  inbox: '#7C3AED',
  feed: '#D97706',
  finance: '#0F766E',
  'xp-shop': '#D97706',
  support: '#0891B2',
  profile: '#4F46E5',
  password: '#DC2626',
  logout: '#E11D48',
};

/** Icon footer khớp TAB_ICONS trong thang-tin-hoc-mobile. */
const MOBILE_FOOTER_ICONS = {
  schedule: CalendarDays,
  inbox: MessageCircle,
  feed: Newspaper,
  dashboard: Home,
  'courses-catalog': Layers,
  finance: DollarSign,
  'daily-practice': Gamepad2,
  'xp-shop': ShoppingBag,
  support: Headphones,
  'lesson-practice': BookOpen,
  profile: UserRound,
};

// ─── Cấu hình menu theo role ──────────────────────────────────────────────────
const MENU_CONFIG = {
  student: {
    brand: { label: 'Học viên', color: 'from-[#0D1524] to-[#0D1524]' },
    items: [
      { key: 'dashboard', icon: Home, label: 'Tổng quan', sectionLabel: 'KHÔNG GIAN HỌC TẬP', path: '/student', requiresLearningAccess: true },
      { key: 'schedule', icon: CalendarDays, label: 'Lịch học', path: '/student', hash: 'schedule', requiresLearningAccess: true },
      { key: 'materials-files', icon: FileBox, label: 'Bài tập và tài nguyên', path: '/student', hash: 'materials-files', altHashes: ['materials-software', 'materials-assignments'], requiresLearningAccess: true },
      { key: 'daily-practice', icon: Gamepad2, label: 'Luyện tập', path: '/student/daily-practice', mobileLabel: 'Luyện tập', requiresLearningAccess: true },
      { key: 'exam', icon: GraduationCap, label: 'Phòng thi', path: '/student/exam', requiresLearningAccess: true },
      { key: 'inbox', icon: MessageCircle, label: 'Hộp thư', path: '/student/inbox' },
      { key: 'feed', icon: Newspaper, label: 'Bảng tin', sectionLabel: 'THÔNG TIN & HỖ TRỢ', path: '/student/feed' },
      { key: 'news', icon: Newspaper, label: 'Tin tức', path: '/student/news' },
      { key: 'evaluation', icon: Star, label: 'Đánh giá giảng viên', path: '/student', hash: 'evaluation', requiresLearningAccess: true },
      { key: 'center-info', icon: Building2, label: 'Liên hệ Trung tâm', path: '/student/center-info' },
      { key: 'support', icon: Headphones, label: 'Hỗ trợ', mobileLabel: 'Hỗ trợ', path: '/student/support' },
    ],
    bottomItems: [
      { key: 'profile', icon: UserRound, label: 'Hồ sơ', path: '/student', hash: 'profile' },
      { key: 'logout', icon: LogOut, label: 'Đăng xuất', isLogout: true },
    ],
    accentColor: 'bg-red-600',
    activeClass: 'cms-sidebar-glass__nav-active',
  },
  teacher: {
    brand: { label: 'Giảng viên', color: 'from-[#0D1524] to-[#0D1524]' },
    items: [
      { key: 'dashboard', icon: LayoutDashboard, label: 'Tổng quan', mobileLabel: 'Tổng quan', sectionLabel: 'KHÔNG GIAN LÀM VIỆC', path: '/teacher' },
      { key: 'inbox', icon: MessageCircle, label: 'Hộp thư', mobileLabel: 'Tin nhắn', path: '/teacher/inbox' },
      { key: 'students', icon: Users, label: 'Quản lý học viên', path: '/teacher', hash: 'students' },
      { key: 'schedule', icon: CalendarDays, label: 'Lịch dạy', sidebarLabel: 'Lịch dạy & điểm danh', mobileLabel: 'Lịch', path: '/teacher', hash: 'schedule' },
      { key: 'assignments', icon: CheckSquare, label: 'Giao bài tập & kiểm tra', sidebarLabel: 'Bài tập & kiểm tra', sectionLabel: 'QUẢN LÝ ĐÀO TẠO', path: '/teacher', hash: 'assignments', altHashes: ['quizzes', 'test'] },
      { key: 'training', icon: BookOpen, label: 'Khóa đào tạo', path: '/teacher', hash: 'training' },
      { key: 'finance', icon: DollarSign, label: 'Tài chính', mobileLabel: 'Tài chính', path: '/teacher/finance' },
      { key: 'feed', icon: Newspaper, label: 'Bảng tin', mobileLabel: 'Bảng tin', sectionLabel: 'THÔNG TIN', path: '/teacher/feed' },
      { key: 'news', icon: Newspaper, label: 'Tin tức', path: '/teacher/news' },
      { key: 'center-info', icon: Building2, label: 'Thông tin Trung tâm', path: '/teacher/center-info' },
      { key: 'support', icon: Headphones, label: 'Hỗ trợ', mobileLabel: 'Hỗ trợ', path: '/teacher/support' },
    ],
    bottomItems: [
      { key: 'profile', icon: UserRound, label: 'Hồ sơ', mobileLabel: 'Hồ sơ', path: '/teacher', hash: 'profile' },
      { key: 'logout', icon: LogOut, label: 'Đăng xuất', isLogout: true },
    ],
    accentColor: 'bg-red-600',
    activeClass: 'cms-sidebar-glass__nav-active',
  },
  admin: {
    brand: { label: 'Quản trị', color: 'from-[#0D1524] to-[#0D1524]' },
    items: [
      {
        key: 'dashboard', section: 'KHÔNG GIAN LÀM VIỆC', icon: LayoutDashboard, label: 'Tổng quan', path: '/admin', hash: 'dashboard', permission: [
          PERMISSIONS.MANAGE_STUDENTS, PERMISSIONS.VIEW_TEACHERS, PERMISSIONS.MANAGE_SCHEDULE,
          PERMISSIONS.MANAGE_FINANCE, PERMISSIONS.MANAGE_TRAINING, PERMISSIONS.MANAGE_HR,
          PERMISSIONS.SYSTEM_SETTINGS, PERMISSIONS.VIEW_BRANCH_REVENUE,
          ...DEWSKILL_ADMIN_DEFAULT_PERMISSIONS
        ]
      },
      { key: 'news', section: 'KHÔNG GIAN LÀM VIỆC', icon: FileText, label: 'Tin tức', path: '/admin/news', permission: [PERMISSIONS.MANAGE_BLOG, PERMISSIONS.MANAGE_MESSAGES] },
      { key: 'feed', section: 'KHÔNG GIAN LÀM VIỆC', icon: Newspaper, label: 'Bảng tin', path: '/admin/feed', permission: [PERMISSIONS.MANAGE_BLOG, PERMISSIONS.MANAGE_MESSAGES] },
      { key: 'inbox', section: 'KHÔNG GIAN LÀM VIỆC', icon: MessageSquare, label: 'Hộp thư', path: '/admin/inbox', permission: PERMISSIONS.MANAGE_MESSAGES },

      { key: 'students', section: 'HỌC VIÊN TT', icon: Users, label: 'Học viên TT', path: '/admin', hash: 'students', permission: PERMISSIONS.MANAGE_STUDENTS },
      { key: 'lesson-practice', section: 'HỌC VIÊN TT', icon: BookOpen, label: 'Luyện tập tự do', path: '/admin', hash: 'lesson-practice', permission: PERMISSIONS.MANAGE_STUDENT_TRAINING },
      { key: 'student-resources', section: 'HỌC VIÊN TT', icon: FileText, label: 'Tài liệu & Phần mềm', path: '/admin', hash: 'student-resources', permission: PERMISSIONS.MANAGE_STUDENT_TRAINING },
      { key: 'student-training', section: 'HỌC VIÊN TT', icon: Trophy, label: 'Phòng thi', path: '/admin', hash: 'student-training', permission: PERMISSIONS.MANAGE_STUDENT_TRAINING },
      { key: 'cert-prep', section: 'HỌC VIÊN TT', icon: Trophy, label: 'Ôn thi MOS/IC3', path: '/admin', hash: 'cert-prep', permission: PERMISSIONS.MANAGE_CERT_PREP },

      { key: 'dewskill-students', section: 'GIASUTINHOC24H', icon: Users, label: 'Học viên GiaSuTinHoc24h', path: '/admin', hash: 'dewskill-students', permission: PERMISSIONS.MANAGE_DEWSKILL_STUDENTS },
      { key: 'dewskill-classes', section: 'GIASUTINHOC24H', icon: Layers, label: 'Quản lý lớp học', path: '/admin', hash: 'dewskill-classes', permission: PERMISSIONS.MANAGE_DEWSKILL_CLASSES },
      { key: 'daily-practice', section: 'GIASUTINHOC24H', icon: Gamepad2, label: 'Luyện tập & Tài nguyên', path: '/admin', hash: 'daily-practice', permission: [PERMISSIONS.MANAGE_DEWSKILL_PRACTICE, PERMISSIONS.MANAGE_STUDENT_TRAINING] },
      { key: 'lms-xp-settings', section: 'GIASUTINHOC24H', icon: Award, label: 'Điểm XP học bài', path: '/admin', hash: 'lms-xp-settings', permission: [PERMISSIONS.MANAGE_DEWSKILL_XP, PERMISSIONS.MANAGE_STUDENT_TRAINING] },
      { key: 'subscription-codes', section: 'GIASUTINHOC24H', icon: Ticket, label: 'Mã kích hoạt & Gói', path: '/admin', hash: 'subscription-codes', permission: [PERMISSIONS.MANAGE_DEWSKILL_SUBSCRIPTIONS, PERMISSIONS.MANAGE_STUDENTS] },
      { key: 'meet-classes', section: 'GIASUTINHOC24H', icon: Video, label: 'Lịch Meet', path: '/admin', hash: 'meet-classes', permission: [PERMISSIONS.MANAGE_DEWSKILL_STUDENTS, PERMISSIONS.MANAGE_STUDENTS] },

      { key: 'teachers', section: 'GIẢNG VIÊN', icon: GraduationCap, label: 'Giảng viên', path: '/admin', hash: 'teachers', permission: PERMISSIONS.VIEW_TEACHERS },
      { key: 'training-videos', section: 'GIẢNG VIÊN', icon: Video, label: 'Video đào tạo', path: '/admin', hash: 'training-videos', permission: PERMISSIONS.MANAGE_TRAINING },
      { key: 'training-resources', section: 'GIẢNG VIÊN', icon: FileText, label: 'Tài liệu & Phần mềm', path: '/admin', hash: 'training-resources', permission: PERMISSIONS.MANAGE_TRAINING },
      { key: 'training-exam-room', section: 'GIẢNG VIÊN', icon: Trophy, label: 'Phòng thi', path: '/admin', hash: 'training-exam-room', permission: PERMISSIONS.MANAGE_TRAINING },
      { key: 'training-guides-evaluations', section: 'GIẢNG VIÊN', icon: FileText, label: 'Quy trình & Đánh giá', path: '/admin', hash: 'training-guides-evaluations', permission: [PERMISSIONS.MANAGE_TRAINING, PERMISSIONS.VIEW_EVALUATIONS] },

      { key: 'staff', section: 'NHÂN SỰ', icon: Users, label: 'Phân quyền NV', path: '/admin', hash: 'staff', permission: PERMISSIONS.MANAGE_STAFF },
      { key: 'hr', section: 'NHÂN SỰ', icon: ClipboardList, label: 'Nhân sự & Lương', path: '/admin', hash: 'hr', permission: PERMISSIONS.MANAGE_HR },

      { key: 'finance', section: 'TÀI CHÍNH', icon: DollarSign, label: 'Tài chính', path: '/admin', hash: 'finance', permission: PERMISSIONS.MANAGE_FINANCE },
      { key: 'analytics', section: 'TÀI CHÍNH', icon: BarChart3, label: 'Báo cáo doanh thu', path: '/admin', hash: 'analytics', permission: [PERMISSIONS.MANAGE_FINANCE, PERMISSIONS.VIEW_BRANCH_REVENUE] },
      { key: 'bi', section: 'TÀI CHÍNH', icon: BarChart3, label: 'BI Dashboard', path: '/admin/bi', permission: [PERMISSIONS.MANAGE_FINANCE, PERMISSIONS.VIEW_BRANCH_REVENUE] },

      { key: 'settings', section: 'HỆ THỐNG', icon: Settings, label: 'Cài đặt hệ thống', path: '/admin', hash: 'settings', permission: PERMISSIONS.SYSTEM_SETTINGS },
      { key: 'center-info', section: 'HỆ THỐNG', icon: Building2, label: 'Thông tin trung tâm', path: '/admin/center-info' },
      {
        key: 'system-group',
        section: 'HỆ THỐNG',
        label: 'Công cụ & Vận hành',
        icon: HardDrive,
        isGroup: true,
        children: [
          { key: 'logs', icon: Lock, label: 'Nhật ký hệ thống', path: '/admin', hash: 'logs', permission: PERMISSIONS.VIEW_LOGS },
          { key: 'device-security', icon: KeyRound, label: 'Thiết bị & 2FA', path: '/admin', hash: 'device-security', permission: PERMISSIONS.SYSTEM_SETTINGS },
          { key: 'files', icon: HardDrive, label: 'Quản lý file', path: '/admin/files', permission: PERMISSIONS.SYSTEM_SETTINGS },
          { key: 'backups', icon: Archive, label: 'Sao lưu dữ liệu', path: '/admin/backups', superAdminOnly: true },
          { key: 'monitoring', icon: Activity, label: 'Monitoring', path: '/admin/monitoring', permission: PERMISSIONS.VIEW_LOGS },
          { key: 'ai', icon: Sparkles, label: 'AI Center', path: '/admin/ai', permission: PERMISSIONS.SYSTEM_SETTINGS },
          { key: 'workflows', icon: GitBranch, label: 'Workflow', path: '/admin/workflows', permission: PERMISSIONS.SYSTEM_SETTINGS },
          { key: 'builder', icon: FormInput, label: 'Form & Report', path: '/admin/builder', permission: PERMISSIONS.SYSTEM_SETTINGS },
          { key: 'tenants', icon: Building2, label: 'Multi-tenant', path: '/admin/tenants', superAdminOnly: true },
        ],
      },
    ],
    bottomItems: [
      { key: 'pin-lock', icon: KeyRound, label: 'Khóa mã PIN', isPinLock: true },
      { key: 'logout', icon: LogOut, label: 'Đăng xuất', isLogout: true },
    ],
    accentColor: 'bg-red-600',
    activeClass: 'cms-sidebar-glass__nav-active font-bold',
  },
};

/** Mở 1 nhóm → đóng các sibling cùng cấp */
const SIDEBAR_GROUP_SIBLINGS = {
  'teaching-group': ['news-training-group'],
  'news-training-group': ['teaching-group'],
};

const NESTED_ACTIVE_CLASS = 'cms-sidebar-glass__nav-active font-semibold';

// ─── AppSidebar Component ─────────────────────────────────────────────────────
const AppSidebar = ({
  session,
  role = 'student',
  userName = '',
  userAvatar = '',
  onLogout,
  activeKey,
  onNavigateItem,
  teacherPending = false,
  adminRole = null,       // 'SUPER_ADMIN' | 'STAFF' | null
  userPermissions = [],   // ['manage_students', ...]
  mobileOpen: mobileOpenProp,
  onMobileOpenChange,
  mobileNavVisible = true,
  mobileFooterVisible = true,
  hidden = false,
  onBrandLogoChange,
}) => {
  const { t } = useLanguage();
  const PINNED_MENU_KEY = 'cms_sidebar_pinned';
  const LAPTOP_MQ = '(min-width: 992px)';
  const TABLET_MQ = '(min-width: 768px)';
  const [mobileOpenInternal, setMobileOpenInternal] = useState(false);
  const isMobileNavControlled = typeof onMobileOpenChange === 'function';
  const mobileOpen = isMobileNavControlled ? Boolean(mobileOpenProp) : mobileOpenInternal;
  const [isLaptopOrLarger, setIsLaptopOrLarger] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(LAPTOP_MQ).matches
  ));
  const [isTabletOrLarger, setIsTabletOrLarger] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(TABLET_MQ).matches
  ));
  const [menuPinned, setMenuPinned] = useState(() => {
    try {
      return localStorage.getItem(PINNED_MENU_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const pinnedSidebarVisible = isLaptopOrLarger && menuPinned;
  const mobileDrawerRef = useRef(null);
  const mobileDockRef = useRef(null);
  const blurActiveInside = (el) => {
    if (typeof document === 'undefined' || !el) return;
    const activeEl = document.activeElement;
    if (activeEl && el.contains(activeEl) && typeof activeEl.blur === 'function') {
      activeEl.blur();
    }
  };
  const setMobileOpen = (next) => {
    const value = typeof next === 'function' ? next(mobileOpen) : next;
    if (!value) blurActiveInside(mobileDrawerRef.current);
    if (isMobileNavControlled) onMobileOpenChange(value);
    else setMobileOpenInternal(value);
  };

  useEffect(() => {
    if (!mobileOpen) blurActiveInside(mobileDrawerRef.current);
  }, [mobileOpen]);

  useEffect(() => {
    const mediaQuery = window.matchMedia(LAPTOP_MQ);
    const syncViewport = () => setIsLaptopOrLarger(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener('change', syncViewport);
    return () => mediaQuery.removeEventListener('change', syncViewport);
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia(TABLET_MQ);
    const syncViewport = () => setIsTabletOrLarger(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener('change', syncViewport);
    return () => mediaQuery.removeEventListener('change', syncViewport);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('cms-sidebar-pinned', pinnedSidebarVisible && !hidden);
    return () => document.documentElement.classList.remove('cms-sidebar-pinned');
  }, [pinnedSidebarVisible, hidden]);

  const toggleMenuPin = () => {
    const nextPinned = !menuPinned;
    setMenuPinned(nextPinned);
    try {
      localStorage.setItem(PINNED_MENU_KEY, nextPinned ? '1' : '0');
    } catch { /* ignore unavailable storage */ }
    if (nextPinned) setMobileOpen(false);
  };
  const navigate = useNavigate();
  const location = useLocation();
  const { isDark } = useTheme();
  const isInboxRoute = location.pathname.includes('/inbox');
  const [inboxFooterOpen, setInboxFooterOpen] = useState(false);
  const inboxFooterTimerRef = useRef(null);
  const footerShown = mobileFooterVisible && (!isInboxRoute || inboxFooterOpen);
  const keepInboxFooter = () => {
    window.clearTimeout(inboxFooterTimerRef.current);
  };
  const scheduleInboxFooterHide = () => {
    window.clearTimeout(inboxFooterTimerRef.current);
    inboxFooterTimerRef.current = window.setTimeout(() => setInboxFooterOpen(false), INBOX_FOOTER_HIDE_MS);
  };
  const revealInboxFooter = () => {
    setInboxFooterOpen(true);
    scheduleInboxFooterHide();
  };
  useEffect(() => {
    setInboxFooterOpen(false);
    return () => window.clearTimeout(inboxFooterTimerRef.current);
  }, [isInboxRoute]);
  useEffect(() => {
    if (!footerShown) blurActiveInside(mobileDockRef.current);
  }, [footerShown]);

  const [openGroups, setOpenGroups] = useState(() => {
    const defaults = {
      'system-group': false,
      'exam-group': false,
      'schedule-materials-group': false,
      'teaching-group': false,
      'news-training-group': false,
      // legacy keys (localStorage cũ)
      'people-group': false,
      'training-group': false,
    };
    try {
      const saved = localStorage.getItem('cms_sidebar_groups');
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch {
      return defaults;
    }
  });
  const {
    students, teachers, staffs, getPrivateEvaluationsForAdmin, getConversations,
  } = useData();
  const aiQuota = useAIQuota({ autoFetch: role === 'student' });
  const sidebarAiPlan = useMemo(
    () => deriveSidebarAiPlan({
      aiQuotaPercent: aiQuota.aiQuotaPercent,
      aiPlan: aiQuota.aiPlan,
      isPaidUnlimited: aiQuota.isPaidUnlimited,
    }),
    [aiQuota.aiQuotaPercent, aiQuota.aiPlan, aiQuota.isPaidUnlimited],
  );

  // Session login/me có thể thiếu gender → bổ sung từ hồ sơ self (mọi role)
  const selfProfile = useMemo(() => {
    if (!session) return null;
    const sid = String(session.id || session._id || '');
    if (!sid || sid === 'admin') return null;
    const pools = [
      ...(Array.isArray(students) ? students : []),
      ...(Array.isArray(teachers) ? teachers : []),
      ...(Array.isArray(staffs) ? staffs : []),
    ];
    return pools.find((p) => String(p?.id || p?._id) === sid) || null;
  }, [session, students, teachers, staffs]);

  const effectiveGender = session?.gender || selfProfile?.gender || '';
  const effectiveAvatar = session?.avatar || selfProfile?.avatar || userAvatar || '';

  const sessionStorageKey = (() => {
    if (!session) return null;
    if (session.adminRole === 'STAFF' || session.role === 'staff') return 'staff_user';
    return `${session.role || 'admin'}_user`;
  })();

  // Persist: giữ gender session nếu đã có; chỉ bổ sung từ self khi session thiếu
  useEffect(() => {
    if (!session || !sessionStorageKey) return;
    const nextGender = selfProfile?.gender || session.gender || '';
    const nextAvatar = selfProfile?.avatar || session.avatar || '';
    if (!nextGender && !nextAvatar) return;
    if ((session.gender || '') === (nextGender || '') && (session.avatar || '') === (nextAvatar || '')) return;
    const patched = {
      ...session,
      gender: nextGender || '',
      avatar: nextAvatar || session.avatar || '',
    };
    try {
      localStorage.setItem(sessionStorageKey, JSON.stringify(patched));
      window.dispatchEvent(new CustomEvent('cms:session-patched', { detail: patched }));
    } catch { /* ignore */ }
  }, [session, selfProfile, sessionStorageKey]);

  // Fallback: /me + teachers/staff profile khi thiếu gender (SUPPORT/HIGH/GV)
  useEffect(() => {
    if (!session || session.gender || !sessionStorageKey) return;
    const sid = session.id || session._id;
    if (!sid || sid === 'admin') return;
    let cancelled = false;
    const snap = session;
    (async () => {
      try {
        let g = '';
        let a = '';
        let res = null;

        try {
          res = await api.auth.me();
        } catch { /* ignore */ }
        if (res?.success && res.data) {
          if (Object.prototype.hasOwnProperty.call(res.data, 'gender') && res.data.gender) {
            g = res.data.gender;
          }
          if (res.data.avatar) a = res.data.avatar;
        }

        if (!g && role !== 'student') {
          try {
            const tRes = await api.teachers.getById(sid);
            if (tRes?.success && tRes.data) {
              if (tRes.data.gender) g = tRes.data.gender;
              if (!a && tRes.data.avatar) a = tRes.data.avatar;
            }
          } catch { /* ignore */ }
        }

        // Chỉ thử /api/staff khi có quyền manage_staff hoặc super_admin (tránh 403 ồn console cho SUPPORT/staff thường)
        const canManageStaff = adminRole === 'SUPER_ADMIN' || (Array.isArray(userPermissions) && userPermissions.includes('manage_staff'));
        if (!g && role !== 'student' && role !== 'teacher' && canManageStaff) {
          try {
            const sRes = await api.staff.getAll();
            const list = Array.isArray(sRes?.data) ? sRes.data : [];
            const self = list.find((x) => String(x.id || x._id) === String(sid));
            if (self?.gender) g = self.gender;
            if (!a && self?.avatar) a = self.avatar;
          } catch { /* ignore */ }
        }

        if (!g && role === 'student') {
          try {
            const st = await api.students.getById(sid);
            if (st?.success && st.data?.gender) g = st.data.gender;
            if (!a && st?.data?.avatar) a = st.data.avatar;
          } catch { /* ignore */ }
        }

        if (cancelled || (!g && !a)) return;
        const patched = {
          ...snap,
          ...(res?.data || {}),
          gender: g || snap.gender || '',
          avatar: a || snap.avatar || '',
        };
        localStorage.setItem(sessionStorageKey, JSON.stringify(patched));
        window.dispatchEvent(new CustomEvent('cms:session-patched', { detail: patched }));
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run when identity/gender key changes
  }, [session?.id, session?.gender, sessionStorageKey, role]);

  const [muted, setMutedState] = useState(() => isSoundMuted());
  const API = import.meta.env.VITE_API_URL || (import.meta.env.VITE_API_URL || "");

  useEffect(() => {
    if (!mobileOpen) {
      document.documentElement.classList.remove('cms-menu-open');
      document.body.classList.remove('cms-menu-open');
      return;
    }
    document.documentElement.classList.add('cms-menu-open');
    document.body.classList.add('cms-menu-open');
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.classList.remove('cms-menu-open');
      document.body.classList.remove('cms-menu-open');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  // Fetch dynamic logos from web settings & sync when Admin updates branding
  useEffect(() => {
    let cancelled = false;
    const loadBrandLogos = (force = false) => {
      getWebSettingsCached({ force })
        .then((res) => {
          if (cancelled || !res?.success || !res.data) return;
          const resolveUrl = (raw) => {
            const val = String(raw || '').trim();
            if (!val) return '';
            return val.startsWith('http') ? val : `${API}${val}`;
          };
          onBrandLogoChange?.({
            centerWeb: resolveUrl(res.data.logoUrl),
            dewskillWeb: resolveUrl(res.data.dewskillLogoUrl),
          });
        })
        .catch(() => { });
    };
    const handleChanged = () => loadBrandLogos(true);
    loadBrandLogos(false);
    window.addEventListener('web-settings-changed', handleChanged);
    return () => {
      cancelled = true;
      window.removeEventListener('web-settings-changed', handleChanged);
    };
  }, [API, onBrandLogoChange]);

  const config = MENU_CONFIG[role] || MENU_CONFIG.student;

  const studentHasLearningAccess = (() => {
    if (role !== 'student') return true;
    const sid = session?.id || session?._id;
    if (!sid || !Array.isArray(students)) return false;
    const me = students.find((s) => String(s?.id || s?._id) === String(sid));
    return hasLearningAccessEnrollment(me);
  })();

  const freeMenu = useFreePortalMenu(session) || isFreePortalSelfRegistrationStudent(session) || session?.accountType === 'dewskill';
  const isStudentNav = role === 'student';
  const isTeacherNav = role === 'teacher';
  const isCourseStudent = isStudentNav && !freeMenu;
  const isFreeStudent = isStudentNav && freeMenu;
  const freePortalStudentNav = isFreeStudent;

  const handleToggleMute = () => {
    const newState = !muted;
    if (isFreeStudent) {
      setDewSoundMuted(newState);
      setSoundMuted(newState);
      setMutedState(newState);
      if (!newState) dewSound.tap();
      return;
    }
    setSoundMuted(newState);
    setMutedState(newState);
  };

  useEffect(() => {
    const syncMute = () => {
      setMutedState(isFreeStudent ? isDewSoundMuted() : isSoundMuted());
    };
    syncMute();
    window.addEventListener(SOUND_MUTE_CHANGED_EVENT, syncMute);
    window.addEventListener(DEWSKILL_SOUND_MUTE_EVENT, syncMute);
    window.addEventListener('storage', syncMute);
    return () => {
      window.removeEventListener(SOUND_MUTE_CHANGED_EVENT, syncMute);
      window.removeEventListener(DEWSKILL_SOUND_MUTE_EVENT, syncMute);
      window.removeEventListener('storage', syncMute);
    };
  }, [isFreeStudent]);
  const sidebarShellProps = isTeacherNav
    ? { 'data-role-teacher': true }
    : (isFreeStudent
      ? { 'data-free-portal-student': true }
      : (isCourseStudent ? { 'data-course-student': true } : {}));
  const navIconShellClass = (active) => {
    if (!active) {
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    }
    return 'bg-white/25 text-white';
  };
  const freeLocked = useFreePortalLock(session) && freeMenu;
  const freeLockKeys = new Set(['inbox', 'schedule', 'feed', 'materials-files', 'exam', 'support']);
  const itemFreeLocked = (item) => freeLocked && freeLockKeys.has(item?.key);
  const studentSubContext = useStudentSubscription();
  const feedLocked = role === 'student' && !hasFeedPostAccess({
    role,
    session,
    subscription: studentSubContext?.subscription,
  });

  const FREE_PORTAL_STUDENT_ITEMS = useMemo(() => [
    { key: 'dashboard', icon: Home, label: 'Tổng quan', sectionLabel: 'KHÔNG GIAN HỌC TẬP', path: '/student', requiresLearningAccess: true },
    { key: 'courses-catalog', icon: Layers, label: 'Danh mục khóa học', mobileLabel: 'Khóa học', path: '/student/courses' },
    { key: 'daily-practice', icon: Gamepad2, label: 'Luyện tập', mobileLabel: 'Luyện tập', path: '/student/daily-practice', requiresLearningAccess: true },
    { key: 'xp-shop', icon: ShoppingBag, label: 'Cửa hàng Đổi XP', mobileLabel: 'Đổi XP', path: '/student/xp-shop', requiresLearningAccess: true, hideInSidebar: true },
    { key: 'inbox', icon: MessageCircle, label: 'Hộp thư', path: '/student/inbox' },
    { key: 'schedule', icon: CalendarDays, label: 'Lịch học', path: '/student', hash: 'schedule', requiresLearningAccess: true },
    { key: 'materials-files', icon: FileBox, label: 'Bài tập và tài nguyên', path: '/student', hash: 'materials-files', altHashes: ['materials-software', 'materials-assignments'], requiresLearningAccess: true },
    { key: 'exam', icon: GraduationCap, label: 'Phòng thi', path: '/student/exam', requiresLearningAccess: true },
    { key: 'feed', icon: Radio, label: 'Bảng tin', sectionLabel: 'THÔNG TIN & HỖ TRỢ', path: '/student/feed' },
    { key: 'support', icon: Headphones, label: 'Hỗ trợ', mobileLabel: 'Hỗ trợ', path: '/student/support' },
  ], []);
  const effectiveSourceItems = freePortalStudentNav ? FREE_PORTAL_STUDENT_ITEMS : config.items;

  const mobilePrimaryKeys = role === 'teacher'
    ? ['schedule', 'inbox', 'feed', 'dashboard', 'finance', 'support', 'profile']
    : role === 'admin' || role === 'staff'
      ? ['students', 'finance', 'dashboard', 'inbox', 'feed']
      : freeMenu
        ? ['inbox', 'daily-practice', 'dashboard', 'feed', 'profile']
        : ['schedule', 'inbox', 'feed', 'dashboard', 'daily-practice', 'profile'];

  const canSeeItem = (item) => {
    if (role === 'student' && freeMenu && FREE_HIDDEN_KEYS.has(item.key)) return false;
    if (role === 'student' && item.requiresLearningAccess && !studentHasLearningAccess) return false;
    if (role !== 'admin' && role !== 'staff') return true;
    if (session?.id === 'admin' || adminRole === 'SUPER_ADMIN') return true;
    // HIGH_ADMIN: check permissions (không bypass toàn quyền)
    if (adminRole === 'HIGH_ADMIN') {
      if (item.superAdminOnly) return false;
      if (!item.permission) return true;
      // Nhật ký thêm/xóa/tài chính/đổi TT HV–GV: luôn hiện cho HIGH_ADMIN
      const wantsLogs = item.permission === PERMISSIONS.VIEW_LOGS
        || (Array.isArray(item.permission) && item.permission.includes(PERMISSIONS.VIEW_LOGS));
      if (wantsLogs) return true;
      if (Array.isArray(item.permission)) {
        return item.permission.some((p) => userPermissions.includes(p));
      }
      return userPermissions.includes(item.permission);
    }
    if (item.superAdminOnly) return false;
    if (!item.permission) return true;
    if (Array.isArray(item.permission)) {
      return item.permission.some((p) => userPermissions.includes(p));
    }
    return userPermissions.includes(item.permission);
  };

  // ── Filter menu theo permissions (RBAC) - đệ quy nhóm 3 cấp ─────────────────
  const filterItems = (items) => {
    return (items || [])
      .map((item) => {
        if (item.isGroup && Array.isArray(item.children)) {
          const children = filterItems(item.children);
          if (children.length === 0) return null;
          return { ...item, children };
        }
        return canSeeItem(item) ? item : null;
      })
      .filter(Boolean);
  };

  const itemOrDescendantActive = (node) => {
    if (!node) return false;
    if (node.isGroup && Array.isArray(node.children)) {
      return node.children.some((c) => itemOrDescendantActive(c));
    }
    return isActive(node);
  };

  const collectGroupBadge = (nodes) => (nodes || []).reduce((sum, c) => {
    if (c.isGroup && Array.isArray(c.children)) return sum + collectGroupBadge(c.children);
    return sum + getBadgeCount(c.key);
  }, 0);

  const flattenLeaves = (nodes) => {
    const out = [];
    (nodes || []).forEach((n) => {
      if (n.isGroup && Array.isArray(n.children)) out.push(...flattenLeaves(n.children));
      else out.push(n);
    });
    return out;
  };
  const flatVisibleItems = flattenLeaves(filterItems(effectiveSourceItems));
  const mobileItems = [
    ...flatVisibleItems,
    ...(config.bottomItems || []).filter((item) => item.key === 'profile'),
  ];
  const visibleMobileNavItems = mobilePrimaryKeys
    .map((key) => mobileItems.find((item) => item.key === key))
    .filter(Boolean);
  const mobileHomeItem = visibleMobileNavItems.find((item) => item.key === 'dashboard');
  const mobileOtherItems = visibleMobileNavItems.filter((item) => item.key !== 'dashboard');
  const mobileHomeIndex = Math.ceil(mobileOtherItems.length / 2);
  const mobileNavItems = mobileNavVisible
    ? mobileHomeItem
      ? [
        ...mobileOtherItems.slice(0, mobileHomeIndex),
        mobileHomeItem,
        ...mobileOtherItems.slice(mobileHomeIndex),
      ]
      : visibleMobileNavItems
    : [];

  const persistOpenGroups = (next) => {
    try { localStorage.setItem('cms_sidebar_groups', JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  };

  const toggleGroup = (groupKey) => {
    setOpenGroups((prev) => {
      const opening = !prev[groupKey];
      const next = { ...prev, [groupKey]: opening };
      if (opening) {
        (SIDEBAR_GROUP_SIBLINGS[groupKey] || []).forEach((sib) => {
          next[sib] = false;
        });
      }
      return persistOpenGroups(next);
    });
  };

  const getBadgeCount = (itemKey) => {
    if (itemKey === 'inbox' && session?.id) {
      try {
        return visibleInboxUnread(getConversations(session.id), {
          userId: session.id,
          adminRole: role === 'admin' ? (adminRole || session?.adminRole || '') : '',
        });
      } catch {
        return 0;
      }
    }
    if (role === 'admin') {
      if (itemKey === 'students') {
        return (students || []).filter((s) => isUnpaidTuitionAlertStudent(s)).length;
      }
      if (itemKey === 'teachers') {
        return (teachers || []).filter(t => {
          if (!t) return false;
          const s = String(t.status || '').toLowerCase();
          const p = String(t.practicalStatus || '').toLowerCase();
          return s === 'pending' || p === 'pending' || p === 'submitted';
        }).length;
      }
      if (itemKey === 'evaluations') {
        return (getPrivateEvaluationsForAdmin?.() || []).filter(e => !e.read).length;
      }
    }
    return 0;
  };

  const handleClick = (item) => {
    blurActiveInside(mobileDockRef.current);
    blurActiveInside(mobileDrawerRef.current);
    if (item?.key === 'feed') {
      navigate(item.path || '/student/feed');
      setMobileOpen(false);
      return;
    }
    if (item.key === 'support') {
      navigate(item.path);
      setMobileOpen(false);
      return;
    }
    window.dispatchEvent(new CustomEvent('cms:exit-support-page'));
    if (item.isLogout) { onLogout?.(); return; }
    if (item.isChangePassword) {
      window.dispatchEvent(new CustomEvent('open-change-password-modal'));
      setMobileOpen(false);
      return;
    }
    if (item.isPinLock) {
      window.dispatchEvent(new CustomEvent(PIN_SETTINGS_EVENT));
      setMobileOpen(false);
      return;
    }
    if (onNavigateItem) { onNavigateItem(item); setMobileOpen(false); return; }
    // Hash trên cùng pathname: navigate('/admin#tab') bị React Router bỏ qua.
    if (item.hash) {
      navigate({ pathname: item.path, hash: item.hash });
    } else {
      navigate(item.path);
    }
    setMobileOpen(false);
  };

  const isActive = (item) => {
    if (activeKey) return item.key === activeKey;
    // Hash có thể kèm query: #students?studentId=… → chỉ lấy phần tab
    const currentHash = (location.hash?.replace('#', '') || '').split(/[?#]/)[0];

    // Item has a hash → active when path matches AND (hash khớp, hoặc hash rỗng với tab mặc định dashboard)
    if (item.hash) {
      if (location.pathname !== item.path) return false;
      if (currentHash === item.hash || item.altHashes?.includes(currentHash)) return true;
      // /admin không hash = Tổng quan (dashboard)
      if (!currentHash && item.hash === 'dashboard' && item.path === '/admin') return true;
      return false;
    }
    if (
      role === 'teacher'
      && item.key === 'dashboard'
      && location.pathname === '/teacher'
      && currentHash === 'software-links'
    ) return true;
    // Base dashboard (Tổng quan) - chỉ active đúng path gốc, không active trên /student/feed, /teacher/finance…
    const basePaths = ['/student', '/teacher', '/admin'];
    if (basePaths.includes(item.path)) {
      return location.pathname === item.path && !currentHash;
    }
    // Tin tức + slug chi tiết
    if (item.path?.endsWith('/news')) {
      const onNews = location.pathname === item.path
        || location.pathname.startsWith(`${item.path}/`);
      return onNews && !currentHash;
    }
    // Phòng thi + môn thi fullscreen
    if (item.path?.endsWith('/exam')) {
      const onExam = location.pathname === item.path
        || location.pathname.startsWith(`${item.path}/`);
      return onExam && !currentHash;
    }
    if (item.altHashes?.includes(currentHash) && location.pathname === '/student') return true;
    if (item.path?.endsWith('/cert-prep') || item.path?.endsWith('/lesson-practice') || item.path?.endsWith('/courses')) {
      const onSection = location.pathname === item.path
        || location.pathname.startsWith(`${item.path}/`);
      return onSection && !currentHash;
    }
    // Các trang lá khác: khớp path tuyệt đối
    return location.pathname === item.path && !currentHash;
  };

  // Điều hướng → mở exclusive nhóm/hub chứa trang active
  useEffect(() => {
    // This route-driven synchronization must update the persisted menu state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenGroups((prev) => {
      const next = { ...prev };
      let changed = false;
      const activateExclusive = (key) => {
        if (!next[key]) {
          next[key] = true;
          changed = true;
        }
        (SIDEBAR_GROUP_SIBLINGS[key] || []).forEach((sib) => {
          if (next[sib]) {
            next[sib] = false;
            changed = true;
          }
        });
      };
      const walk = (nodes) => {
        (nodes || []).forEach((n) => {
          if (!n?.isGroup || !Array.isArray(n.children)) return;
          if (itemOrDescendantActive(n)) {
            activateExclusive(n.key);
            walk(n.children);
          }
        });
      };
      walk(filterItems(effectiveSourceItems));
      if (!changed) return prev;
      return persistOpenGroups(next);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.hash, role]);

  // Trả về element (không khai báo component con) - tránh unmount/remount mỗi lần data refresh → sidebar nhảy cuộn
  const renderSidebarContent = () => (
    <div className="cms-sidebar-glass__content relative flex flex-col h-full min-h-0 overflow-x-hidden text-[#0F172A] dark:text-white">
      {/* ── User info ── */}
      <div className="cms-sidebar-glass__profile relative z-10 mx-2.5 mt-2.5 mb-1.5 flex flex-col gap-2 rounded-[18px] border border-slate-200 bg-slate-50/95 px-2.5 py-2 shadow-xs dark:border-slate-700/60 dark:bg-slate-800/80">
        <div className="flex items-center gap-2.5">
          <EditableAvatar
            avatar={effectiveAvatar}
            name={userName}
            role={role}
            adminRole={session?.adminRole}
            gender={effectiveGender}
            mobileStyle={isStudentNav}
            className="w-10 h-10 rounded-full flex-shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[#0F172A] dark:text-[#F8FAFC] font-extrabold text-[13.5px] leading-tight truncate">{userName || 'Người dùng'}</p>
            <p className="mt-1 inline-flex rounded-full bg-slate-200/80 px-2 py-[2px] text-slate-700 text-[10px] font-extrabold tracking-[0.4px] leading-tight dark:bg-slate-700 dark:text-slate-200">
              {(() => {
                if (role === 'teacher') return 'GIẢNG VIÊN';
                if (role === 'student') return (session?.freePortal === true || isFreeStudent) ? 'HỌC VIÊN GIASUTINHOC24H' : 'THANGTINHOC';
                if (session?.id === 'admin' || session?.adminRole === 'SUPER_ADMIN') return 'QUẢN TRỊ';
                if (session?.adminRole === 'HIGH_ADMIN') return 'ADMIN CẤP CAO';
                if (session?.adminRole === 'SUPPORT') return 'CHUYÊN VIÊN HỖ TRỢ';
                const perms = Array.isArray(session?.permissions) ? session.permissions : [];
                if (perms.length === 1 && perms.includes('manage_messages')) {
                  return 'CHUYÊN VIÊN HỖ TRỢ';
                }
                return 'ADMIN-STAFF';
              })()}
            </p>
          </div>
        </div>
        {role === 'student' && (
          <SidebarAIPlanCard
            aiPlan={sidebarAiPlan}
            onOpenPackages={() => {
              setMobileOpen(false);
              aiQuota.openPackagesModal();
            }}
            user={session}
          />
        )}
      </div>

      <nav className="flex-1 min-h-0 px-2.5 py-0.5 pb-6 space-y-0.5 overflow-y-auto overflow-x-hidden overscroll-contain" aria-label="Menu chính" style={{ overflowAnchor: 'none' }}>
        {filterItems(effectiveSourceItems)
          .filter(item => {
            if (item.hideInSidebar) return false;
            // Ẩn mục 'Bài Test' khi GV đã được kích hoạt giảng dạy
            if (role === 'teacher' && item.key === 'test' && !teacherPending) return false;
            return true;
          })
          .map((item, index, visibleItems) => {
            // Tiêu đề phần: GV/HV khai báo ở mục đầu; admin theo `section`, hiện khi phần đổi giữa các mục đang hiển thị.
            const sectionHeading = (role === 'teacher' || role === 'student')
              ? item.sectionLabel || ''
              : (item.section && item.section !== visibleItems[index - 1]?.section ? item.section : '');
            const headingEl = sectionHeading ? (
              <div
                className="px-2.5 pt-2 pb-1 text-[10.5px] font-black tracking-[1px] text-[#475569] uppercase dark:text-[#94A3B8]"
                role="heading"
                aria-level={2}
              >
                {t(sectionHeading)}
              </div>
            ) : null;
            const renderNavButton = (navItem, { nested = false } = {}) => {
              const Icon = navItem.icon;
              const active = isActive(navItem);
              const isLocked = teacherPending && navItem.key !== 'test';
              const showFreeLock = itemFreeLocked(navItem) || (navItem.key === 'feed' && feedLocked);
              return (
                <div key={navItem.key} className="relative group/nav">
                  <button
                    type="button"
                    onClick={() => !isLocked && handleClick(navItem)}
                    onMouseEnter={() => !isLocked && !itemFreeLocked(navItem) && navItem.path && prefetchRouteByPath(navItem.path)}
                    onFocus={() => !isLocked && !itemFreeLocked(navItem) && navItem.path && prefetchRouteByPath(navItem.path)}
                    disabled={isLocked}
                    aria-current={active ? 'page' : undefined}
                    title={isLocked ? 'Bạn chưa phải là giáo viên chính thức nên chưa được mở' : undefined}
                    className={`cms-sidebar-glass__nav-item w-full flex items-center transition-all min-w-0 rounded-full gap-2.5 px-2.5 py-1 min-h-[38px] outline-none focus:outline-none focus-visible:ring-0 ${nested ? 'pl-5' : ''
                      } ${isLocked
                        ? 'text-slate-400 dark:text-white/40 cursor-not-allowed'
                        : active
                          ? (nested ? NESTED_ACTIVE_CLASS : config.activeClass)
                          : 'text-[#0F172A] font-bold dark:text-[#D5DCE7]'
                      }`}
                  >
                    <span
                      className={`flex shrink-0 items-center justify-center w-[30px] h-[30px] rounded-full transition-colors ${active ? 'bg-white/25 text-white' : 'bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}
                      style={active ? undefined : { color: DESKTOP_NAV_TONE_HEX[navItem.key] || '#64748B' }}
                    >
                      <Icon
                        size={nested ? 15 : 16}
                        strokeWidth={2}
                        className="flex-shrink-0"
                        aria-hidden="true"
                      />
                    </span>
                    <span className={`truncate text-[13.5px] ${active ? 'font-black text-white' : 'font-bold text-[#0F172A] dark:text-[#D5DCE7]'}`}>
                      {navItem.sidebarLabel || navItem.label}
                    </span>
                    {isLocked && (
                      <Lock size={13} className="ml-auto text-slate-400 dark:text-white/40 flex-shrink-0" aria-hidden="true" />
                    )}
                    {showFreeLock && (
                      <Lock size={isStudentNav ? 14 : 13} className={`ml-auto flex-shrink-0 ${active ? 'text-amber-100' : 'text-[#D97706]'}`} aria-label="Đang khóa" />
                    )}
                    {!isLocked && getBadgeCount(navItem.key) > 0 && (
                      <span
                        className={`ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none drop-shadow-md ${active ? 'bg-white text-[#B91C1C]' : 'bg-[#DC2626] text-white shadow-red-500/40'}`}
                        title={role === 'admin' && navItem.key === 'students' ? `${getBadgeCount(navItem.key)} học viên chưa thu` : undefined}
                        aria-label={role === 'admin' && navItem.key === 'students' ? `${getBadgeCount(navItem.key)} chưa thu` : `${getBadgeCount(navItem.key)} thông báo`}
                      >
                        {role === 'admin' && navItem.key === 'students'
                          ? `${getBadgeCount(navItem.key)} chưa thu`
                          : (getBadgeCount(navItem.key) > 99 ? '99+' : getBadgeCount(navItem.key))}
                      </span>
                    )}
                    {isStudentNav && active && !isLocked && !showFreeLock && getBadgeCount(navItem.key) === 0 && (
                      <span className="ml-auto h-[7px] w-[7px] shrink-0 rounded-full bg-white" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            };

            if (item.isGroup && item.children?.length) {
              const GroupIcon = item.icon;
              const childActive = itemOrDescendantActive(item);
              const isOpen = !!openGroups[item.key];
              const groupBadge = collectGroupBadge(item.children);
              const renderMidHub = (hub) => {
                const HubIcon = hub.icon;
                const hubActive = itemOrDescendantActive(hub);
                const hubBadge = collectGroupBadge(hub.children);
                const hubOpen = !!openGroups[hub.key];

                return (
                  <div key={hub.key} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(hub.key)}
                      aria-expanded={hubOpen}
                      className={`cms-sidebar-glass__nav-item w-full flex items-center gap-2.5 rounded-full transition-all px-2.5 py-1 pl-5 min-h-[38px]
                      ${hubActive ? 'cms-sidebar-glass__nav-active text-white' : 'text-[#0F172A] dark:text-[#D5DCE7]'}
                    `}
                    >
                      <span
                        className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full ${navIconShellClass(hubActive)}`}
                        style={hubActive ? undefined : { color: DESKTOP_NAV_TONE_HEX[hub.key] || '#64748B' }}
                      >
                        <HubIcon size={15} className="flex-shrink-0" aria-hidden="true" />
                      </span>
                      <span className="text-[13px] font-bold flex-1 text-left truncate">{hub.label}</span>
                      {hubBadge > 0 && (
                        <span className={`px-1.5 py-0.5 rounded-full text-xs font-black leading-none ${hubActive ? 'bg-white text-[#B91C1C]' : 'bg-[#DC2626] text-white'}`}>
                          {hubBadge > 99 ? '99+' : hubBadge}
                        </span>
                      )}
                      <ChevronDown
                        size={14}
                        className={`flex-shrink-0 transition-transform ${hubActive ? 'text-white/80' : 'text-slate-400 dark:text-white/50'} ${hubOpen ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                    {hubOpen && (
                      <div className="space-y-0.5">
                        {hub.children.map((leaf) => (
                          <div key={leaf.key} className="pl-3">
                            {renderNavButton(leaf, { nested: true })}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              };

              return (
                <div key={item.key}>
                  {headingEl}
                  <button
                    type="button"
                    onClick={() => toggleGroup(item.key)}
                    aria-expanded={isOpen}
                    className={`cms-sidebar-glass__nav-item w-full flex items-center gap-2.5 rounded-full transition-all px-2.5 py-1 min-h-[38px]
                    ${childActive ? 'cms-sidebar-glass__nav-active text-white' : 'text-[#0F172A] dark:text-[#D5DCE7]'}
                  `}
                  >
                    <span
                      className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full ${navIconShellClass(childActive)}`}
                      style={childActive ? undefined : { color: DESKTOP_NAV_TONE_HEX[item.key] || '#64748B' }}
                    >
                      <GroupIcon size={16} className="flex-shrink-0" aria-hidden="true" />
                    </span>
                    <span className="text-[13.5px] font-bold flex-1 text-left">{item.label}</span>
                    {groupBadge > 0 && (
                      <span className={`px-1.5 py-0.5 rounded-full text-xs font-black leading-none ${childActive ? 'bg-white text-[#B91C1C]' : 'bg-[#DC2626] text-white'}`}>
                        {groupBadge > 99 ? '99+' : groupBadge}
                      </span>
                    )}
                    <ChevronDown
                      size={16}
                      className={`flex-shrink-0 transition-transform ${childActive ? 'text-white/80' : 'text-slate-400 dark:text-white/50'} ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="mt-0.5 space-y-0.5">
                      {item.children.map((child) => (
                        child.isGroup && child.children?.length
                          ? renderMidHub(child)
                          : renderNavButton(child, { nested: true })
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div key={item.key} className="pb-0.5">
                {headingEl}
                {renderNavButton(item)}
              </div>
            );
          })}

      </nav>

      {/* ── Bottom items (đồng bộ bố cục tinh gọn Mobile App) ── */}
      <div className="cms-sidebar-glass__footer relative z-10 shrink-0 px-2.5 space-y-2 border-t border-[#E2E8F0] pt-2.5 mt-1 dark:border-slate-400/15 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center gap-1 p-1 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] dark:border-white/10 dark:bg-white/5">
          <LanguageSwitcher variant="pill" shape="segmented" theme={isDark ? 'dark' : 'light'} showIcon={false} />
          <ThemeModeCard variant="pill" shape="segmented" />
          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            aria-pressed={!muted}
            className={`flex-1 min-w-0 h-[32px] inline-flex items-center justify-center gap-1 px-1.5 rounded-[9px] border text-[11.5px] font-bold transition cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${muted
              ? 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-400 dark:hover:bg-slate-800'
              : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:bg-slate-800'}`}
          >
            {muted
              ? <VolumeX size={14} strokeWidth={2.2} className="shrink-0 text-[#64748B] dark:text-slate-400" aria-hidden="true" />
              : <Volume2 size={14} strokeWidth={2.2} className="shrink-0 text-[#DC2626] dark:text-red-400" aria-hidden="true" />}
            <span className="truncate whitespace-nowrap">{muted ? 'Tắt âm' : 'Bật âm'}</span>
          </button>
          <button
            type="button"
            onClick={toggleMenuPin}
            aria-pressed={menuPinned}
            aria-label={menuPinned ? 'Bỏ ghim menu' : 'Ghim menu'}
            title={menuPinned ? 'Bỏ ghim menu' : 'Ghim menu'}
            className={`${isLaptopOrLarger ? 'flex' : 'hidden'} h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px] border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50 transition cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-300 dark:hover:bg-slate-800`}
          >
            {menuPinned
              ? <PinOff size={14} strokeWidth={2} aria-hidden="true" />
              : <Pin size={14} strokeWidth={2} aria-hidden="true" />}
          </button>
        </div>
        <div className={config.bottomItems.length === 2 ? 'grid grid-cols-2 gap-2' : 'space-y-1.5'}>
          {config.bottomItems.map((item) => {
            const Icon = isStudentNav && item.key === 'profile' ? UserRound : item.icon;
            const active = !item.isLogout && !item.isChangePassword && !item.isPinLock && isActive(item);
            const btnClass = item.isLogout
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] hover:border-[#FCA5A5] dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25'
              : active
                ? 'border-[#DC2626] bg-[#DC2626] text-white font-extrabold hover:bg-[#B91C1C]'
                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50 hover:border-slate-300 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10';
            const iconClass = item.isLogout
              ? 'text-[#DC2626] dark:text-red-300'
              : active
                ? 'text-white'
                : 'text-[#334155] dark:text-slate-300';
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleClick(item)}
                onMouseEnter={() => !item.isLogout && !item.isChangePassword && !item.isPinLock && !itemFreeLocked(item) && item.path && prefetchRouteByPath(item.path)}
                onFocus={() => !item.isLogout && !item.isChangePassword && !item.isPinLock && !itemFreeLocked(item) && item.path && prefetchRouteByPath(item.path)}
                className={`cms-sidebar-footer-btn min-w-0 h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-[12px] border text-[13px] font-bold transition cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${btnClass}`}
              >
                <Icon size={15} strokeWidth={2.1} className={`shrink-0 ${iconClass}`} aria-hidden="true" />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  if (hidden) return null;

  return (
    <>
      {/* ── Responsive navigation drawer ── */}
      {pinnedSidebarVisible ? (
        <>
          <aside
            className="cms-sidebar-glass flex fixed left-0 top-0 z-30 h-[100dvh] max-h-[100dvh] w-[284px] overflow-hidden"
            {...sidebarShellProps}
          >
            {renderSidebarContent()}
          </aside>
          <div className="w-[284px] shrink-0" aria-hidden="true" />
        </>
      ) : (
        <div
          ref={mobileDrawerRef}
          className={`cms-mobile-drawer-shell fixed inset-0 z-[100] ${mobileOpen ? '' : 'pointer-events-none'}`}
          role="dialog"
          aria-modal={mobileOpen}
          inert={!mobileOpen}
          aria-label="Menu điều hướng"
        >
          <div
            className={`cms-mobile-drawer-backdrop absolute inset-0 bg-black/50 ${mobileOpen ? 'is-open' : ''}`}
            onClick={() => setMobileOpen(false)}
          />
          <div
            className={`cms-mobile-drawer-panel cms-sidebar-glass absolute left-0 top-0 h-[100dvh] max-h-[100dvh] w-[min(82vw,292px)] max-w-[292px] overflow-hidden rounded-r-[26px] pt-[env(safe-area-inset-top,0px)] ${mobileOpen ? 'is-open' : ''}`}
            {...sidebarShellProps}
          >
            <div className="h-full relative overflow-hidden">
              {renderSidebarContent()}
            </div>
          </div>
        </div>
      )}

      {mobileNavItems.length > 0 && !pinnedSidebarVisible && (
        role === 'student' && !isTabletOrLarger ? (
          <nav
            ref={mobileDockRef}
            aria-label={isFreeStudent ? 'Điều hướng chính GiaSuTinHoc24h' : 'Điều hướng chính'}
            inert={!footerShown}
            {...(isFreeStudent ? { 'data-free-portal-student': true } : {})}
            className={`md:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] inset-x-3 mx-auto max-w-[440px] z-40 h-[66px] px-2 py-1 rounded-full dew-bottom-dock transition-all duration-300 ease-out ${footerShown ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-[150%] opacity-0 pointer-events-none'
              }`}
          >
            <div className="grid grid-cols-5 items-center h-full">
              {[
                { key: 'schedule', label: 'Lịch học', path: '/student', hash: 'schedule', Icon: CalendarDays },
                { key: 'daily-practice', label: 'Học tập', path: '/student/daily-practice', Icon: Gamepad2 },
                { key: 'dashboard', label: 'Trang chủ', path: '/student', Icon: Home },
                { key: 'inbox', label: 'Trao đổi', path: '/student/inbox', Icon: MessageCircle, badge: getBadgeCount('inbox') },
                { key: 'profile', label: 'Hồ sơ', path: '/student', hash: 'profile', Icon: UserRound },
              ].map((tab) => {
                const active = isActive(tab);
                const isHome = tab.key === 'dashboard';
                const TabIcon = tab.Icon;
                const locked = itemFreeLocked(tab);
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => handleClick(tab)}
                    onMouseEnter={() => !locked && prefetchRouteByPath(tab.path)}
                    onTouchStart={() => !locked && prefetchRouteByPath(tab.path)}
                    aria-label={locked ? `${tab.label} (Đang khóa)` : tab.label}
                    aria-current={active ? 'page' : undefined}
                    title={locked ? `${tab.label} · Đang khóa` : tab.label}
                    tabIndex={footerShown ? 0 : -1}
                    className="relative h-full rounded-full flex flex-col items-center justify-center gap-0.5 transition-transform duration-200 active:scale-95 cursor-pointer outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 border-0 bg-transparent"
                  >
                    <span
                      className={`relative flex items-center justify-center transition-all duration-200 ${isHome
                        ? 'w-11 h-11 rounded-full border-2 border-white bg-[#DC2626] text-white'
                        : active
                        ? 'w-[36px] h-[36px] rounded-full dew-dock-droplet text-[#DC2626] dark:text-red-400'
                        : 'w-8 h-8 rounded-full text-slate-500 hover:text-[#DC2626] dark:text-slate-400 dark:hover:text-red-400'
                        }`}
                    >
                      <TabIcon size={isHome ? 23 : 18} strokeWidth={isHome || active ? 2.4 : 2} aria-hidden="true" />
                      {active && !isHome ? (
                        <span
                          className="dew-dock-droplet-dot absolute -bottom-0.5 -right-0.5 w-[6px] h-[6px] rounded-full pointer-events-none"
                          aria-hidden="true"
                        />
                      ) : null}
                      {locked && !(tab.badge > 0) ? (
                        <span
                          className="absolute -top-0.5 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-500 text-white border border-white shadow-xs"
                          aria-hidden="true"
                        >
                          <Lock size={8} strokeWidth={2.6} />
                        </span>
                      ) : null}
                      {tab.badge > 0 ? (
                        <span className="absolute -top-0.5 -right-1 min-w-[18px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-[15px] text-center border-[1.5px] border-white shadow-xs">
                          {tab.badge > 9 ? '9+' : tab.badge}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`max-w-[66px] truncate text-[10px] leading-none ${isHome || active
                        ? 'font-extrabold text-[#B91C1C] dark:text-red-300'
                        : 'font-semibold text-slate-500 dark:text-slate-400'
                        }`}
                    >
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        ) : (
          <nav
            ref={mobileDockRef}
            className={`cms-mobile-bottom-nav cms-mobile-bottom-nav--dock ${isCourseStudent ? 'cms-mobile-bottom-nav--brand' : ''} ${isTabletOrLarger ? '' : 'md:hidden'} ${footerShown ? 'pointer-events-auto' : 'pointer-events-none'}`}
            aria-label="Điều hướng chính"
            inert={!footerShown}
            {...((freePortalStudentNav || isTeacherNav) ? { 'data-free-portal-student': true } : {})}
            style={{
              ...(isTabletOrLarger
                ? {
                  left: '50%',
                  right: 'auto',
                  width: 'min(47.5rem, calc(100vw - 2rem))',
                  transform: footerShown
                    ? 'translateX(-50%)'
                    : 'translate(-50%, calc(100% + 1rem))',
                }
                : {
                  left: 'max(0.75rem, env(safe-area-inset-left, 0px))',
                  right: 'max(0.75rem, env(safe-area-inset-right, 0px))',
                  width: 'auto',
                  transform: footerShown ? 'translateY(0)' : 'translateY(calc(100% + 0.5rem))',
                }),
              opacity: footerShown ? 1 : 0,
              visibility: footerShown ? 'visible' : 'hidden',
              transition: `transform 450ms cubic-bezier(0.22, 1, 0.36, 1), opacity 350ms ease, visibility 0s linear ${footerShown ? '0s' : '450ms'}`,
            }}
          >
            <div
              className="cms-mobile-bottom-nav__track"
              onMouseEnter={isInboxRoute ? keepInboxFooter : undefined}
              onMouseLeave={isInboxRoute ? scheduleInboxFooterHide : undefined}
              onFocus={isInboxRoute ? keepInboxFooter : undefined}
              onBlur={isInboxRoute ? scheduleInboxFooterHide : undefined}
              onTouchStart={isInboxRoute ? scheduleInboxFooterHide : undefined}
            >
              {mobileNavItems.map((item) => {
                const Icon = MOBILE_FOOTER_ICONS[item.key] || item.mobileIcon || item.icon || LayoutDashboard;
                const active = isActive(item);
                const isHome = item.key === 'dashboard';
                const badgeCount = getBadgeCount(item.key);
                const tone = MOBILE_NAV_TONE_HEX[item.key] || '#DC2626';
                const iconColor = isHome ? '#FFFFFF' : (active ? '#DC2626' : tone);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleClick(item)}
                    onTouchStart={() => !itemFreeLocked(item) && item.path && prefetchRouteByPath(item.path)}
                    onMouseEnter={() => !itemFreeLocked(item) && item.path && prefetchRouteByPath(item.path)}
                    onFocus={() => !itemFreeLocked(item) && item.path && prefetchRouteByPath(item.path)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={item.label}
                    tabIndex={footerShown ? 0 : -1}
                    className={`cms-mobile-bottom-nav__item ${isHome ? 'cms-mobile-bottom-nav__item--home' : 'cms-mobile-bottom-nav__item--card'} ${!isHome && active ? 'cms-mobile-bottom-nav__item--active' : ''}`}
                  >
                    <span
                      className={`cms-mobile-bottom-nav__tile ${isHome ? 'cms-mobile-bottom-nav__tile--home' : ''} ${!isHome && active ? 'cms-mobile-bottom-nav__tile--active' : ''}`}
                    >
                      <Icon size={isHome ? 28 : 20} color={iconColor} strokeWidth={isHome || active ? 2.5 : 2} aria-hidden="true" />
                      {badgeCount > 0 ? (
                        <span className="cms-mobile-bottom-nav__badge">{badgeCount > 99 ? '99+' : badgeCount}</span>
                      ) : null}
                      {(itemFreeLocked(item) || (item.key === 'feed' && feedLocked)) ? (
                        <span className="cms-mobile-bottom-nav__lock" aria-hidden="true">
                          <Lock size={10} strokeWidth={2.5} />
                        </span>
                      ) : null}
                    </span>
                    {isHome ? null : (
                      <span className={`cms-mobile-bottom-nav__label ${active ? 'cms-mobile-bottom-nav__label--active' : ''}`}>
                        {item.mobileLabel || item.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )
      )}

      {mobileNavItems.length > 0 && !pinnedSidebarVisible && isInboxRoute && mobileFooterVisible && !inboxFooterOpen && (
        <button
          type="button"
          onMouseEnter={revealInboxFooter}
          onFocus={revealInboxFooter}
          onClick={revealInboxFooter}
          aria-label="Hiện thanh điều hướng"
          title="Hiện thanh điều hướng"
          className={`${isTabletOrLarger ? '' : 'md:hidden'} cms-inbox-footer-peek fixed bottom-0 left-1/2 z-40 flex h-8 w-32 -translate-x-1/2 items-center justify-center rounded-t-2xl border border-b-0 border-white/80 bg-white/85 text-slate-500 backdrop-blur-xl transition-colors hover:text-red-600`}
          style={{
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
            boxShadow: '0 -4px 14px rgba(15,23,42,0.08)',
          }}
        >
          <ChevronUp size={20} strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}

    </>
  );
};

export default AppSidebar;
