import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User, Settings,
  ChevronRight, ChevronDown,
  KeyRound, Target, Camera, Bell, LogOut,
  Crown, History, Sparkles, Shield,
  Laptop, Smartphone, Users,
  Trash2, Scale, ShieldCheck, X,
} from 'lucide-react';
import api from '../../services/api';
import EditableAvatar from '../EditableAvatar';
import { openPinLockSettings } from '../../utils/pinLock';
import { openLearningGoal } from '../../utils/learningGoal';
import giaSuTinHoc24hClassApi from '../../services/giaSuTinHoc24hClassApi';
import dailyPracticeApi from '../../services/dailyPracticeApi';
import { useStudentSubscription } from './subscription/subscriptionContext';
import useAIQuota from '../../hooks/useAIQuota';
import { deriveSidebarAiPlan } from '../../utils/sidebarAiPlan';
import { formatAiPlanExpiry } from '../../data/aiPackagesData';
import { getGiaSuTinHoc24hThemeAttr } from '../../utils/giaSuTinHoc24hTheme';
import { formatCourseExpiryDate, getCourseTimeRemaining } from '../../utils/courseAccessTime';
import { formatVnd } from '../../utils/subscription';
import { useData } from '../../context/DataContext';
import { useToast } from '../../utils/useToast';
import { clearStorageKeepingPreferences } from '../../utils/logoutStorage';
import LanguageSwitcher from '../LanguageSwitcher';
import ThemeModeCard from '../ThemeModeCard';
import AudioVoiceFeedbackCard from '../AudioVoiceFeedbackCard';
import { useLanguage } from '../../context/LanguageContext';
import {
  getLearnerCallName,
  hasRealLearnerName,
} from '../../utils/dewMascotVoice';
import GiaSuTinHoc24hMascotAvatar from './dailyPractice/GiaSuTinHoc24hMascotAvatar';
import { useGiaSuTinHoc24hMascotState } from '../../utils/dewMascotAccessory';
import { getGiaSuTinHoc24hMascotById } from '../../constants/giaSuTinHoc24hMascots';

function openChangePassword() {
  window.dispatchEvent(new CustomEvent('open-change-password-modal'));
}

export default function StudentProfileTab({
  studentData,
  progressPct: _progressPct = 0,
  setShowUpdateProfileModal,
  setShowTuitionModal: _setShowTuitionModal,
  sessionGender = '',
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const { language, t, tr } = useLanguage();
  const { onLogout } = useData();
  const subCtx = useStudentSubscription();
  const aiQuota = useAIQuota({ autoFetch: true });
  const themeAttr = getGiaSuTinHoc24hThemeAttr(studentData ? { ...studentData, role: 'student' } : null);
  const history = subCtx?.overview?.history || [];

  const [openSections, setOpenSections] = useState({
    devices: false,
    support: false,
  });
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [coursePurchases, setCoursePurchases] = useState([]);
  const [showAllCoursePurchases, setShowAllCoursePurchases] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const studentId = String(
    studentData?.id || studentData?._id || (() => {
      try { return JSON.parse(localStorage.getItem('student_user') || '{}').id; } catch { return ''; }
    })(),
  );
  const { equippedMascotId } = useGiaSuTinHoc24hMascotState(studentId);
  const equippedMascot = getGiaSuTinHoc24hMascotById(equippedMascotId);

  useEffect(() => {
    dailyPracticeApi.student.overview().catch(() => {});
  }, [studentId]);

  useEffect(() => {
    if (!studentId) return undefined;
    let cancelled = false;
    const loadPurchaseHistory = async () => {
      try {
        const res = await giaSuTinHoc24hClassApi.myPurchaseHistory();
        if (!cancelled && Array.isArray(res?.data)) {
          setCoursePurchases(res.data);
        }
      } catch { /* ignore */ }
    };
    loadPurchaseHistory();
    window.addEventListener('focus', loadPurchaseHistory);
    window.addEventListener('cms:subscription-updated', loadPurchaseHistory);
    window.addEventListener('cms:ai-plan-updated', loadPurchaseHistory);
    window.addEventListener('free-portal-unlocked', loadPurchaseHistory);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', loadPurchaseHistory);
      window.removeEventListener('cms:subscription-updated', loadPurchaseHistory);
      window.removeEventListener('cms:ai-plan-updated', loadPurchaseHistory);
      window.removeEventListener('free-portal-unlocked', loadPurchaseHistory);
    };
  }, [studentId]);

  const toggleSection = (key) => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const profileGender = studentData?.gender || sessionGender || '';

  const handleEnableNotification = async () => {
    if (!('Notification' in window)) {
      toast.error('Trình duyệt không hỗ trợ thông báo.');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      if (res === 'granted') {
        toast.success('Đã bật quyền thông báo cho trình duyệt này!');
      } else if (res === 'denied') {
        toast.error('Quyền thông báo đang bị chặn. Vui lòng cho phép trong cài đặt trình duyệt.');
      } else {
        toast.info('Bạn chưa xác nhận quyền thông báo.');
      }
    } catch {
      toast.error('Không thể kích hoạt thông báo.');
    }
  };

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      clearStorageKeepingPreferences();
      window.location.href = '/login';
    }
  };

  const handleConfirmDeleteAccount = async (e) => {
    e.preventDefault();
    if (deletingAccount) return;
    if (!deletePassword.trim() && deleteConfirmText.trim().toUpperCase() !== 'XOA TAI KHOAN') {
      toast.error('Vui lòng nhập mật khẩu hiện tại hoặc nhập chính xác cụm XOA TAI KHOAN.');
      return;
    }
    setDeletingAccount(true);
    try {
      await api.auth.deleteAccount({
        password: deletePassword,
        confirmText: deleteConfirmText,
        reason: deleteReason,
      });
      toast.success('Đã xóa tài khoản vĩnh viễn.');
      setDeleteOpen(false);
      handleLogout();
    } catch (err) {
      toast.error(err?.message || err?.response?.data?.message || 'Không thể xóa tài khoản. Vui lòng kiểm tra lại mật khẩu.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const aiPlanCard = deriveSidebarAiPlan({
    aiQuotaPercent: aiQuota.aiQuotaPercent,
    aiPlan: aiQuota.aiPlan,
    isPaidUnlimited: aiQuota.isPaidUnlimited,
  });
  const aiExpiryText = formatAiPlanExpiry(aiQuota.aiPlan?.expiresAt);
  const aiDurationLine = aiPlanCard.remainingDays > 0
    ? `Còn ${aiPlanCard.remainingDays} ngày sử dụng`
    : `Còn ${aiPlanCard.remainingHours} giờ`;
  const aiCardTone = aiPlanCard.isSubscribed
    ? {
      iconBg: 'bg-gradient-to-br from-[#F59E0B] to-[#D97706]',
      text: 'text-[#B45309]',
    }
    : aiPlanCard.quotaPercent <= 0
      ? {
        iconBg: 'bg-gradient-to-br from-[#EF4444] to-red-600',
        text: 'text-red-600',
      }
      : aiPlanCard.quotaPercent <= 20
        ? {
          iconBg: 'bg-gradient-to-br from-[#F97316] to-[#EA580C]',
          text: 'text-[#EA580C]',
        }
        : {
          iconBg: 'bg-gradient-to-br from-emerald-500 to-emerald-600',
          text: 'text-emerald-700',
        };

  return (
    <div data-theme="giasutinhoc24h" data-account-theme={themeAttr} className="w-full max-w-6xl lg:max-w-none mx-auto space-y-4 sm:space-y-5 lg:space-y-6 py-2 sm:py-4 lg:py-0 px-1 sm:px-2 lg:px-0 animate-in fade-in duration-300">
      {/* ── 1. Thẻ Hero hồ sơ cá nhân (Đồng bộ 100% Mobile App + Responsive Desktop) ── */}
      <div
        data-dewskill-profile-mascot="true"
        className="rounded-[22px] sm:rounded-[24px] border-[1.5px] p-4 sm:p-5 lg:px-7 lg:py-6 flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
          <div className="relative shrink-0">
            <EditableAvatar
              avatar={studentData?.avatar}
              name={studentData?.name}
              role="student"
              gender={profileGender}
              blankPlaceholder
              className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] lg:w-[84px] lg:h-[84px] rounded-full border-2 border-white dark:border-slate-700 shadow-sm cursor-pointer bg-[#E2E8F0] dark:bg-slate-800"
            />
            <div className="absolute right-0 bottom-0 z-20 w-[25px] h-[25px] lg:w-[28px] lg:h-[28px] rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center text-white shadow-sm pointer-events-none bg-red-600">
              <Camera size={14} className="text-white" />
            </div>
          </div>
          <div className="flex-1 min-w-0 space-y-0.5 sm:space-y-1">
            <p className="text-[11px] font-black tracking-[0.8px] uppercase text-slate-500 dark:text-slate-400">
              Hồ sơ cá nhân
            </p>
            <h2 className="text-[18px] sm:text-[22px] lg:text-[24px] font-black text-[#0F172A] dark:text-slate-50 truncate leading-tight">
              {studentData?.name || studentData?.phone || 'Học viên'}
            </h2>
            <p className="text-[12px] sm:text-[13px] font-medium text-[#64748B] dark:text-slate-300 leading-snug">
              Chạm vào ảnh để thay đổi ảnh đại diện
            </p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-800 lg:w-auto lg:shrink-0 lg:justify-end lg:border-t-0 lg:pt-0">
          <button
            type="button"
            data-dewskill-profile-companion="true"
            onClick={() => navigate('/student/xp-shop')}
            className="inline-flex min-w-0 items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left shadow-2xs transition hover:border-slate-300 hover:bg-white cursor-pointer"
          >
            <GiaSuTinHoc24hMascotAvatar size={40} framed />
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 whitespace-nowrap">Bạn đồng hành</p>
              <p className="max-w-[140px] truncate text-xs font-black text-slate-900">{equippedMascot.name}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => navigate('/student/xp-shop')}
            className="dew-btn-primary inline-flex shrink-0 items-center justify-center whitespace-nowrap px-4 py-2 text-xs sm:text-sm font-extrabold text-white cursor-pointer"
          >
            Đổi phụ kiện
          </button>
        </div>
      </div>

      {/* ── Lưới 2 cột Responsive cho Màn hình Vừa & Rộng ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="lg:col-span-6 space-y-4 lg:space-y-6">
          {/* ── 2. Gói hỗ trợ AI & Lịch sử gia hạn ── */}
          <div className="rounded-[20px] bg-white border-[1.5px] border-[#E2E8F0] shadow-[0_2px_8px_rgba(15,23,42,0.06)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2">
                <Crown size={18} className="text-[#F59E0B]" />
                <h3 className="text-[15px] font-extrabold text-[#1E293B]">Gói hỗ trợ AI</h3>
              </div>
              {aiPlanCard.isSubscribed && (
                <span
                  title="Không giới hạn"
                  className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#B45309]"
                >
                  Không giới hạn
                </span>
              )}
            </div>

            <div className="mt-3.5 p-3.5 rounded-[16px] bg-[#F8FAFC] border border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className={`w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 text-white ${aiCardTone.iconBg}`}>
                  <Sparkles size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-[14px] font-black text-[#0F172A] truncate">
                    {aiPlanCard.isSubscribed ? aiPlanCard.planName : 'Gói AI Miễn phí'}
                  </h4>
                  <p className={`text-[12px] font-bold truncate mt-0.5 ${aiCardTone.text}`}>
                    {aiPlanCard.isSubscribed
                      ? `${aiExpiryText ? `Hạn đến ${aiExpiryText} · ` : ''}${aiDurationLine}`
                      : (aiPlanCard.quotaPercent > 0
                        ? `Còn ${aiPlanCard.quotaPercent}% dung lượng AI hôm nay`
                        : 'Đã hết dung lượng AI hôm nay')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => aiQuota.openPackagesModal()}
                className="dew-btn-primary shrink-0 min-h-[38px] px-4 py-1.5 text-[12.5px] font-extrabold text-white cursor-pointer"
              >
                {aiPlanCard.isSubscribed ? 'Gia hạn' : 'Nâng cấp'}
              </button>
            </div>

            {history.length > 0 && (
              <div className="mt-4 pt-3 border-t border-[#F1F5F9]">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#64748B] mb-2">
                  <History size={14} />
                  <span>Lịch sử gia hạn</span>
                </div>
                <div className="divide-y divide-[#F1F5F9]">
                  {(showAllHistory ? history : history.slice(0, 1)).map((h, idx) => {
                    const sourceText = h.source === 'code'
                      ? 'Mã kích hoạt'
                      : h.source === 'admin'
                        ? 'Trung tâm cập nhật'
                        : 'Thanh toán';
                    return (
                      <div key={h.id || idx} className="py-2 flex items-center justify-between text-[12px]">
                        <div className="min-w-0 flex-1 pr-2">
                          <p className="font-semibold text-[#334155] truncate">
                            {sourceText} · {h.planLabel || h.planId || h.plan || 'Gói hỗ trợ AI'} {h.amount ? `· ${formatVnd(h.amount)}` : ''}
                          </p>
                        </div>
                        <span className="text-[#94A3B8] font-medium shrink-0">
                          {h.createdAt ? new Date(h.createdAt).toLocaleDateString('vi-VN') : '-'}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {history.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowAllHistory((prev) => !prev)}
                    className="mt-2 w-full py-1.5 rounded-[10px] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[12px] font-bold flex items-center justify-center gap-1 transition cursor-pointer !shadow-none text-slate-900"
                  >
                    <span>{showAllHistory ? 'Thu gọn' : `Xem thêm (${history.length - 1})`}</span>
                    <ChevronDown size={14} className={`transition-transform duration-200 ${showAllHistory ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* ── Lịch sử thanh toán (Khóa học, Gói AI & Học phí Trung tâm) ── */}
          <div className="rounded-[20px] bg-white border-[1.5px] border-[#E2E8F0] shadow-[0_2px_8px_rgba(15,23,42,0.06)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2">
                <History size={17} className="text-slate-700" />
                <h3 className="text-[14px] font-extrabold text-[#0F172A]">{t('Lịch sử thanh toán', 'Payment history')}</h3>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-extrabold">
                {coursePurchases.length} {t('giao dịch', 'transactions')}
              </span>
            </div>

            {coursePurchases.length === 0 ? (
              <p className="py-4 text-center text-[12px] font-medium text-[#64748B]">
                {t('Chưa có lịch sử thanh toán. Khi đăng ký khóa học hoặc Gói AI, thông tin sẽ được lưu tại đây.', 'No payment history yet. When you enroll in a course or purchase an AI plan, details will appear here.')}
              </p>
            ) : (
              <>
                <div className="divide-y divide-[#F1F5F9]">
                  {(showAllCoursePurchases ? coursePurchases : coursePurchases.slice(0, 1)).map((item, idx) => {
                    const isAi = item.purchaseType === 'ai_package';
                    const isTuition = item.purchaseType === 'tuition';
                    const sourceLabel = item.source === 'code'
                      ? t('Mã kích hoạt', 'Activation code')
                      : item.source === 'admin'
                        ? t('Trung tâm cấp', 'Provided by center')
                        : item.source === 'cash'
                          ? t('Tiền mặt', 'Cash')
                          : t('Chuyển khoản QR', 'QR transfer');
                    const timeLeft = getCourseTimeRemaining(item.expiresAt);
                    const isExpired = !isTuition && (item.status === 'expired' || timeLeft.isExpired);
                    const durationText = item.durationLabel || `${item.durationMonths || 12} tháng`;
                    const typeBadgeClass = isAi
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : isTuition
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200';
                    const typeBadgeLabel = isTuition ? t('Học phí', 'Tuition') : (isAi ? t('Gói AI', 'AI Plan') : t('Khóa học', 'Course'));
                    const statusBadgeLabel = isTuition
                      ? t('Đã thanh toán', 'Paid')
                      : isExpired
                        ? (isAi ? t('Đã hết hạn', 'Expired') : t('Đã hết hạn · Đã đặt lại', 'Expired · Reset'))
                        : tr(timeLeft.shortNote);
                    return (
                      <div key={item.id || idx} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-[12px]">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold border ${typeBadgeClass}`}>
                              {typeBadgeLabel}
                            </span>
                            <p className="font-extrabold text-[#0F172A] truncate">{item.courseName}</p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${isExpired
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                            >
                              {statusBadgeLabel}
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-[#64748B]">
                            {sourceLabel}
                            {item.amount > 0 ? ` · ${language === 'en' ? `${item.amount.toLocaleString('en-US')} VND` : formatVnd(item.amount)}` : ''}
                            {isTuition ? t(' · Học phí Trung tâm', ' · Center tuition') : t(` · Gói ${durationText}`, ` · ${durationText} plan`)}
                            {!isTuition ? (isAi ? t(' · Hỏi AI Không giới hạn', ' · Unlimited AI questions') : (item.includesMeet !== false ? t(' · Có học Meet GV', ' · Includes teacher Meet lessons') : '')) : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0 text-[11px] font-semibold text-[#64748B]">
                          <div>{t('Mua:', 'Purchased:')} {formatCourseExpiryDate(item.startsAt || item.createdAt) || '-'}</div>
                          {item.expiresAt ? (
                            <div className={isExpired ? 'text-rose-600' : 'text-slate-900'}>
                              {t('Hạn:', 'Expires:')} {formatCourseExpiryDate(item.expiresAt)}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {coursePurchases.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCoursePurchases((prev) => !prev)}
                    className="mt-2 w-full py-1.5 rounded-[10px] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[12px] font-bold flex items-center justify-center gap-1 transition cursor-pointer !shadow-none text-slate-900"
                  >
                    <span>{showAllCoursePurchases ? t('Thu gọn', 'Show less') : t(`Xem thêm (${coursePurchases.length - 1})`, `Show more (${coursePurchases.length - 1})`)}</span>
                    <ChevronDown size={14} className={`transition-transform duration-200 ${showAllCoursePurchases ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4 lg:space-y-6">
          {/* ── 5. Menu Bảo mật & Tiện ích (Đồng bộ vị trí & giao diện Mobile App) ── */}
          <div className="rounded-[20px] bg-white border-[1.5px] border-[#E2E8F0] shadow-[0_2px_8px_rgba(15,23,42,0.06)] px-4 py-1 divide-y divide-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setShowUpdateProfileModal(true)}
              className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer !shadow-none"
            >
              <span className="w-[38px] h-[38px] rounded-[12px] bg-slate-100 flex items-center justify-center shrink-0 text-slate-700">
                <User size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-[#0F172A]">{t('Thông tin cá nhân', 'Personal information')}</p>
                <p className="text-[12px] text-[#64748B] mt-0.5">{t('Xem và chỉnh sửa họ tên, liên hệ, hồ sơ', 'View and edit your name, contact details, and profile')}</p>
              </div>
              <ChevronRight size={18} className="text-[#64748B] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openChangePassword}
              className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer !shadow-none"
            >
              <span className="w-[38px] h-[38px] rounded-[12px] bg-slate-100 flex items-center justify-center shrink-0 text-slate-700">
                <Settings size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-[#0F172A]">{t('Thay đổi mật khẩu', 'Change password')}</p>
                <p className="text-[12px] text-[#64748B] mt-0.5">{t('Cập nhật mật khẩu đăng nhập', 'Update your sign-in password')}</p>
              </div>
              <ChevronRight size={18} className="text-[#64748B] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openPinLockSettings}
              className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer !shadow-none"
            >
              <span className="w-[38px] h-[38px] rounded-[12px] bg-slate-100 flex items-center justify-center shrink-0 text-slate-700">
                <KeyRound size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-[#0F172A]">Khóa mã PIN</p>
                <p className="text-[12px] text-[#64748B] mt-0.5">Tự khóa màn hình khi không thao tác</p>
              </div>
              <ChevronRight size={18} className="text-[#64748B] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openLearningGoal}
              className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer !shadow-none"
            >
              <span className="w-[38px] h-[38px] rounded-[12px] bg-slate-100 flex items-center justify-center shrink-0 text-slate-700">
                <Target size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-[#0F172A]">Mục tiêu học</p>
                <p className="text-[12px] text-[#64748B] mt-0.5">Đặt hoặc đổi số giờ học mỗi ngày</p>
              </div>
              <ChevronRight size={18} className="text-[#64748B] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/student/center-info')}
              className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer !shadow-none"
            >
              <span className="w-[38px] h-[38px] rounded-[12px] bg-slate-100 flex items-center justify-center shrink-0 text-slate-700">
                <Users size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-[#0F172A]">Liên hệ Trung tâm</p>
                <p className="text-[12px] text-[#64748B] mt-0.5">Thông tin trung tâm</p>
              </div>
              <ChevronRight size={18} className="text-[#64748B] shrink-0" />
            </button>

            {/* Thiết bị đã đăng nhập & bảo vệ tài khoản */}
            {(() => {
              const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
              const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
              const osLabel = /Windows NT/i.test(ua)
                ? 'Windows PC'
                : /Mac OS X|Macintosh/i.test(ua)
                  ? 'macOS'
                  : /Android/i.test(ua)
                    ? 'Android'
                    : /iPhone|iPad|iPod/i.test(ua)
                      ? 'iPhone / iPad'
                      : /Linux/i.test(ua)
                        ? 'Linux'
                        : 'Thiết bị Web';
              const browserLabel = /Edg\//i.test(ua)
                ? 'Microsoft Edge'
                : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
                  ? 'Google Chrome'
                  : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
                    ? 'Safari'
                    : /Firefox\//i.test(ua)
                      ? 'Firefox'
                      : 'Trình duyệt';
              const deviceCount = Math.min(3, Math.max(1, Number(studentData?.knownDeviceCount) || 1));
              const deviceSummary = String(studentData?.knownDeviceSummary || '').trim();
              const DeviceIcon = isMobileUa ? Smartphone : Laptop;
              return (
                <div>
                  <button
                    type="button"
                    onClick={() => toggleSection('devices')}
                    className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer !shadow-none"
                  >
                    <span className="w-[38px] h-[38px] rounded-[12px] bg-slate-100 flex items-center justify-center shrink-0 text-slate-700">
                      <Shield size={18} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-[#0F172A]">Thiết bị đã đăng nhập</p>
                      <p className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                        {deviceCount}/3 thiết bị được phép • Bảo vệ tài khoản
                      </p>
                    </div>
                    {openSections.devices ? (
                      <ChevronDown size={18} className="text-[#64748B] shrink-0" />
                    ) : (
                      <ChevronRight size={18} className="text-[#64748B] shrink-0" />
                    )}
                  </button>

                  {openSections.devices && (
                    <div className="pb-3.5 pt-1 pl-[52px] pr-1 space-y-2.5">
                      <div className="p-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-[10px] bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                            <DeviceIcon size={16} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-bold text-[#0F172A] truncate">
                              {osLabel} • {browserLabel}
                            </p>
                            <p className="text-[11px] text-[#64748B] mt-0.5">
                              Phiên trình duyệt hiện tại
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Đang hoạt động
                        </span>
                      </div>

                      {deviceSummary ? (
                        <p className="text-[11.5px] text-[#475569] leading-relaxed">
                          <span className="font-semibold text-[#0F172A]">Thiết bị đã ghi nhận:</span>{' '}
                          {deviceSummary}
                        </p>
                      ) : null}

                      <div className="p-2.5 rounded-[10px] bg-slate-50 border border-slate-200 text-[11px] text-slate-700 leading-relaxed">
                        Hệ thống tự động ghi nhớ tối đa <strong>3 thiết bị</strong> quen thuộc ({deviceCount}/3 đang dùng) để bảo vệ tiến độ học tập và ngăn đăng nhập trái phép.
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
            {/* Cài đặt và hỗ trợ (mặc định thu gọn, bấm vào mới mở) */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection('support')}
                aria-expanded={openSections.support}
                className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer !shadow-none"
              >
                <span className="w-[38px] h-[38px] rounded-[12px] bg-slate-100 flex items-center justify-center shrink-0 text-slate-700">
                  <Settings size={18} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-[#0F172A]">Cài đặt và hỗ trợ</p>
                  <p className="text-[12px] text-[#64748B] mt-0.5">Ngôn ngữ, thông báo thiết bị &amp; hỗ trợ</p>
                </div>
                {openSections.support ? (
                  <ChevronDown size={18} className="text-[#64748B] shrink-0" />
                ) : (
                  <ChevronRight size={18} className="text-[#64748B] shrink-0" />
                )}
              </button>

              {openSections.support && (
                <div className="pb-3.5 pt-1 pl-1 sm:pl-[52px] pr-1 space-y-2.5">
                  <LanguageSwitcher variant="card" />
                  <ThemeModeCard variant="card" />
                  <AudioVoiceFeedbackCard
                    user={studentData}
                    callName={getLearnerCallName(studentData, language)}
                    hasRealName={hasRealLearnerName(studentData)}
                    onEditName={() => setShowUpdateProfileModal(true)}
                  />
                  <button
                    type="button"
                    onClick={handleEnableNotification}
                    className="w-full min-h-[56px] flex items-center gap-3 text-left rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100/70 px-3 py-2 transition-colors cursor-pointer !shadow-none"
                  >
                    <span className="w-[34px] h-[34px] rounded-[10px] bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Bell size={16} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-[#0F172A]">Bật thông báo trên thiết bị</p>
                      <p className="text-[11.5px] text-[#64748B] mt-0.5">Bật quyền thông báo cho trình duyệt này</p>
                    </div>
                    <ChevronRight size={16} className="text-[#64748B] shrink-0" />
                  </button>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      to="/dieu-khoan"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                    >
                      <Scale size={14} />
                      <span>Điều khoản sử dụng</span>
                    </Link>
                    <Link
                      to="/bao-mat"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                    >
                      <ShieldCheck size={14} />
                      <span>Chính sách bảo mật</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Xóa tài khoản vĩnh viễn */}
            <div className="border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="w-full min-h-[60px] flex items-center gap-3.5 py-2.5 text-left hover:bg-rose-50/60 transition-colors cursor-pointer !shadow-none"
              >
                <span className="w-[38px] h-[38px] rounded-[12px] bg-rose-50 flex items-center justify-center shrink-0 text-rose-600">
                  <Trash2 size={18} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-rose-600">Xóa tài khoản vĩnh viễn</p>
                  <p className="text-[12px] text-[#64748B] mt-0.5">Xóa hồ sơ cá nhân, tiến độ và lịch học khỏi hệ thống</p>
                </div>
                <ChevronRight size={18} className="text-rose-400 shrink-0" />
              </button>
            </div>
          </div>

          {/* ── 8. Nút Đăng xuất ── */}
          <div className="pt-1 pb-6 flex justify-center lg:justify-end">
            <button
              type="button"
              onClick={handleLogout}
              className="dew-btn-white min-h-[46px] px-7 text-[14px] font-extrabold !text-rose-600 hover:!text-rose-700 dark:bg-rose-950/30 dark:border-rose-800/70 dark:text-rose-300 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut size={18} />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </div>

      {deleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xóa tài khoản vĩnh viễn"
          className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => { if (!deletingAccount) setDeleteOpen(false); }}
        >
          <form
            onSubmit={handleConfirmDeleteAccount}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-rose-600">Xóa tài khoản vĩnh viễn</h3>
                <p className="text-xs text-slate-500 mt-0.5">Hành động không thể hoàn tác sau khi xác nhận</p>
              </div>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteOpen(false)}
                aria-label="Đóng hộp thoại xóa tài khoản"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 rounded-xl border border-rose-100 bg-rose-50/70 p-3">
              Hồ sơ, tiến độ học, tin nhắn và phiên đăng nhập trên tất cả thiết bị sẽ bị xóa vĩnh viễn ngay lập tức. Chứng từ giao dịch (nếu có) được lưu tách biệt và ẩn danh theo quy định pháp luật.
            </p>

            <div className="space-y-2.5">
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại"
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-rose-500"
              />
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Hoặc nhập XOA TAI KHOAN để xác nhận"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-rose-500 uppercase"
              />
              <textarea
                rows={2}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Lý do xóa tài khoản (tùy chọn)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Quay lại
              </button>
              <button
                type="submit"
                disabled={deletingAccount}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 size={15} />
                <span>{deletingAccount ? 'Đang xóa…' : 'Xóa tài khoản'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
