import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlarmClock, CalendarX2, LogOut } from 'lucide-react';
import api, { clearTokens } from '../../../services/api';
import subscriptionApi from '../../../services/subscriptionApi';
import { clearStorageKeepingPreferences } from '../../../utils/logoutStorage';
import { hasBlockingLoginOverlay, setLoginOverlay, subscribeLoginOverlays } from '../../../utils/loginOverlayGate';
import {
  SUBSCRIPTION_EXPIRED_EVENT, formatExpiryDate, reminderMilestoneKey, reminderStorageKey,
} from '../../../utils/subscription';
import { MEET_MODAL_SHELL_CLASS } from './meetPlanConstants';
import { MeetModalHeader } from './MeetPlanShared';
import SubscriptionRenewPanel from './SubscriptionRenewPanel';
import { SubscriptionContext, useStudentSubscription } from './subscriptionContext';

const BuyXpModal = lazy(() => import('../dailyPractice/BuyXpModal'));
const AIPackagesView = lazy(() => import('../../ai/AIPackagesView'));

async function logoutToLogin() {
  try { await api.auth.logout(); } catch { /* ignore */ }
  clearTokens('student');
  clearStorageKeepingPreferences();
  window.location.replace('/login');
}

function RenewModal({ overview, onClose, onRenewed, isCourseStudent }) {
  const sub = overview?.subscription;
  const headerBadge = sub?.expiresAt && sub.state !== 'expired' ? (
    <span className="inline-flex items-center rounded-full bg-emerald-100/85 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-800">
      Hạn đến {formatExpiryDate(sub.expiresAt)}
    </span>
  ) : !isCourseStudent ? (
    <span className="inline-flex items-center rounded-full bg-emerald-100/85 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800">
      GiaSuTinHoc24h
    </span>
  ) : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9500] flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/55 p-3 sm:p-5 backdrop-blur-xs"
      role="presentation"
      onClick={onClose}
    >
      <div
        className={MEET_MODAL_SHELL_CLASS}
        role="dialog"
        aria-modal="true"
        aria-label={isCourseStudent ? 'Gói Khóa học' : 'Gói hỗ trợ AI'}
        onClick={(e) => e.stopPropagation()}
      >
        <MeetModalHeader
          title={isCourseStudent ? 'Gói Khóa học' : 'Gói hỗ trợ AI'}
          subtitle={isCourseStudent
            ? 'Gia hạn gói để tiếp tục học tập và sử dụng đầy đủ tính năng'
            : 'Gia hạn gói hỗ trợ AI & mở khóa luyện tập GiaSuTinHoc24h'}
          badge={headerBadge}
          isCourseStudent={isCourseStudent}
          onClose={onClose}
        />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <SubscriptionRenewPanel overview={overview} onRenewed={onRenewed} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Trang tự học: hết hạn thì hiện bảng gói, layout chat/lịch vẫn ở ngoài. Tài khoản miễn phí vẫn vào luyện tập. */
export function SelfStudyLock({ children, allowWhenExpired = false }) {
  const ctx = useStudentSubscription();
  if (allowWhenExpired || ctx?.subscription?.state !== 'expired') return children;
  return <ExpiredScreen overview={ctx.overview} onRenewed={ctx.refresh} />;
}

function ExpiredScreen({ overview, onRenewed }) {
  const subscription = overview?.subscription;
  const neverActivated = subscription && !subscription.activated;
  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-emerald-50 via-white to-teal-50 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-col items-center gap-3 rounded-[28px] bg-white p-6 text-center shadow-sm ring-1 ring-emerald-100">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-b from-emerald-500 to-emerald-700 text-white shadow-lg">
            <CalendarX2 size={30} aria-hidden="true" />
          </span>
          <h1 className="text-xl font-black text-slate-900 sm:text-2xl">
            {neverActivated ? 'Tài khoản chưa được kích hoạt' : 'Tài khoản đã hết hạn'}
          </h1>
          <p className="max-w-xl text-sm text-slate-600">
            {neverActivated
              ? 'Nhập mã kích hoạt trung tâm cấp hoặc chọn gói để bắt đầu học.'
              : `Gói tự học đã hết hạn ngày ${formatExpiryDate(subscription?.expiresAt)}. Gia hạn để luyện tập, xem video và nhờ giáo viên hỗ trợ. Tiến độ học vẫn giữ. Lịch học, chat và link lớp vẫn dùng được.`}
          </p>
          <button type="button" onClick={logoutToLogin} className="cms-btn cms-btn-outline !py-2 text-sm">
            <LogOut size={15} aria-hidden="true" /> Đăng xuất
          </button>
        </div>
        <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <SubscriptionRenewPanel overview={overview} onRenewed={onRenewed} />
        </div>
      </div>
    </div>
  );
}

function ExpiringReminder({ subscription, studentId, onRenew }) {
  const [open, setOpen] = useState(false);
  const milestoneKey = reminderMilestoneKey(subscription);

  useEffect(() => {
    if (!milestoneKey) return undefined;
    try {
      if (localStorage.getItem(reminderStorageKey(studentId)) === milestoneKey) return undefined;
    } catch { /* ignore */ }
    let timer = null;
    const tryOpen = () => {
      if (hasBlockingLoginOverlay(['subscription-reminder'])) return;
      setOpen(true);
    };
    timer = window.setTimeout(tryOpen, 2500);
    const unsubscribe = subscribeLoginOverlays(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(tryOpen, 1200);
    });
    return () => { window.clearTimeout(timer); unsubscribe(); };
  }, [milestoneKey, studentId]);

  useEffect(() => {
    setLoginOverlay('subscription-reminder', open);
    return () => setLoginOverlay('subscription-reminder', false);
  }, [open]);

  if (!open || !milestoneKey) return null;
  const lastDay = Number(subscription.daysLeft) <= 1;
  // "Để sau" / "Gia hạn ngay": mốc này coi như đã nhắc; mốc kế tiếp (ngày cuối) vẫn nhắc.
  const close = () => {
    try { localStorage.setItem(reminderStorageKey(studentId), milestoneKey); } catch { /* ignore */ }
    setOpen(false);
  };
  return createPortal(
    <div className="fixed inset-0 z-[9450] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <div className="w-full max-w-sm overflow-hidden rounded-[24px] bg-white text-center shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="sub-reminder-title">
        <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50 px-6 pb-4 pt-6">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-b from-amber-400 to-orange-600 text-white shadow-lg">
            <AlarmClock size={26} aria-hidden="true" />
          </span>
          <h2 id="sub-reminder-title" className="mt-3 text-lg font-black text-slate-900">
            {lastDay ? 'Hôm nay là ngày cuối của gói' : 'Tài khoản sắp hết hạn'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {lastDay ? (
              <>Tài khoản hết hạn <strong className="text-red-600">{formatExpiryDate(subscription.expiresAt)}</strong>. Gia hạn ngay để không bị gián đoạn việc học nhé!</>
            ) : (
              <>Còn <strong className="text-orange-600">{subscription.daysLeft} ngày</strong> (hết hạn {formatExpiryDate(subscription.expiresAt)}). Gia hạn sớm để việc học không bị gián đoạn nhé!</>
            )}
          </p>
        </div>
        <div className="flex gap-2 p-4">
          <button type="button" onClick={close} className="cms-btn cms-btn-outline flex-1">Để sau</button>
          <button type="button" onClick={() => { close(); onRenew(); }} className="cms-btn cms-btn-primary cms-btn-brand flex-1">Gia hạn ngay</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Gói tài khoản HV: hết hạn → chỉ còn màn gia hạn (server cũng chặn API);
 * còn hạn → cung cấp trạng thái cho sidebar/hồ sơ + popup nhắc khi sắp hết hạn.
 */
export default function SubscriptionGate({ session, children }) {
  const role = String(session?.role || '').toLowerCase();
  const isStudent = role === 'student';
  const studentId = session?.id || session?._id || '';
  const [overview, setOverview] = useState(() => (session?.subscription ? { subscription: session.subscription, plans: [], history: [] } : null));
  const [renewOpen, setRenewOpen] = useState(false);
  const [buyXpOpen, setBuyXpOpen] = useState(false);
  const [aiPackagesOpen, setAiPackagesOpen] = useState(false);
  const [aiPackagesInitialGroup, setAiPackagesInitialGroup] = useState(null);

  const refresh = useCallback(async () => {
    if (!isStudent) return;
    try {
      const data = await subscriptionApi.student.overview();
      setOverview(data);
      const sub = data?.subscription;
      const shouldUnlock = Boolean(
        sub && (
          sub.hasOwnedClass
          || sub.state === 'course'
          || sub.state === 'active'
          || sub.state === 'expiring'
          || sub.meetLifetime
        ),
      );
      if (sub) {
        try {
          const raw = localStorage.getItem('student_user');
          const parsed = raw ? JSON.parse(raw) : null;
          if (parsed && (parsed.freePortal === true || parsed.accountType === 'dewskill')) {
            if (shouldUnlock && parsed.freeUnlocked !== true) {
              localStorage.setItem('student_user', JSON.stringify({ ...parsed, freeUnlocked: true }));
              window.dispatchEvent(new CustomEvent('free-portal-unlocked'));
              window.dispatchEvent(new CustomEvent('cms:subscription-updated', { detail: { freeUnlocked: true } }));
            } else if (!shouldUnlock && parsed.freeUnlocked === true) {
              localStorage.setItem('student_user', JSON.stringify({ ...parsed, freeUnlocked: false }));
              window.dispatchEvent(new CustomEvent('free-portal-locked'));
              window.dispatchEvent(new CustomEvent('cms:subscription-updated', { detail: { freeUnlocked: false } }));
            }
          }
        } catch { /* ignore */ }
      }
    } catch { /* giữ trạng thái cũ khi lỗi mạng */ }
  }, [isStudent]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!isStudent) return undefined;
    const onExpired = () => refresh();
    window.addEventListener(SUBSCRIPTION_EXPIRED_EVENT, onExpired);
    window.addEventListener('free-portal-unlocked', onExpired);
    window.addEventListener('cms:subscription-updated', onExpired);
    window.addEventListener('cms:xp-updated', onExpired);
    window.addEventListener('xp-config-updated', onExpired);
    return () => {
      window.removeEventListener(SUBSCRIPTION_EXPIRED_EVENT, onExpired);
      window.removeEventListener('free-portal-unlocked', onExpired);
      window.removeEventListener('cms:subscription-updated', onExpired);
      window.removeEventListener('cms:xp-updated', onExpired);
      window.removeEventListener('xp-config-updated', onExpired);
    };
  }, [isStudent, refresh]);

  const onRenewed = useCallback(() => {
    setRenewOpen(false);
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (renewOpen) refresh();
  }, [renewOpen, refresh]);

  useEffect(() => {
    const handler = (e) => setRenewOpen(Boolean(e.detail));
    const onOpenBuyXp = () => setAiPackagesOpen(true);
    const onOpenUpgradePlan = () => setAiPackagesOpen(true);
    const onOpenAiPackages = (e) => {
      setAiPackagesInitialGroup(e?.detail?.group || null);
      setAiPackagesOpen(true);
    };
    window.addEventListener('dewskill-test-renew-modal', handler);
    window.addEventListener('cms:open-buy-xp', onOpenBuyXp);
    window.addEventListener('cms:open-upgrade-plan', onOpenUpgradePlan);
    window.addEventListener('cms:open-ai-packages', onOpenAiPackages);
    return () => {
      window.removeEventListener('dewskill-test-renew-modal', handler);
      window.removeEventListener('cms:open-buy-xp', onOpenBuyXp);
      window.removeEventListener('cms:open-upgrade-plan', onOpenUpgradePlan);
      window.removeEventListener('cms:open-ai-packages', onOpenAiPackages);
    };
  }, []);

  const value = useMemo(() => ({
    overview,
    subscription: overview?.subscription || null,
    refresh,
    openRenew: () => setRenewOpen(true),
    openBuyXp: () => setBuyXpOpen(true),
  }), [overview, refresh]);

  if (!isStudent) return children;

  const subscription = overview?.subscription;

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
      {renewOpen && overview && (
        <RenewModal
          overview={overview}
          onClose={() => setRenewOpen(false)}
          onRenewed={onRenewed}
          isCourseStudent={session?.freePortal !== true}
        />
      )}
      {buyXpOpen && (
        <Suspense fallback={null}>
          <BuyXpModal
            onClose={() => setBuyXpOpen(false)}
            onPaid={() => refresh()}
          />
        </Suspense>
      )}
      {aiPackagesOpen && createPortal(
        <div
          className="fixed inset-0 z-[9600] flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/55 p-2.5 sm:p-4 md:p-6 backdrop-blur-sm"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAiPackagesOpen(false);
          }}
        >
          <div className="my-auto w-full max-w-[94vw] sm:max-w-xl md:max-w-3xl lg:max-w-[880px] xl:max-w-[920px]">
            <Suspense fallback={null}>
              <AIPackagesView
                inModal
                initialGroup={aiPackagesInitialGroup}
                onClose={() => setAiPackagesOpen(false)}
                user={session}
              />
            </Suspense>
          </div>
        </div>,
        document.body,
      )}
      {subscription && session?.freePortal !== true && (
        <ExpiringReminder subscription={subscription} studentId={studentId} onRenew={() => setRenewOpen(true)} />
      )}
    </SubscriptionContext.Provider>
  );
}
