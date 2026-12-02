import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Lock, Sparkles } from 'lucide-react';
import { useData } from '../../../context/DataContext';
import { hasRealCourseEnrollment } from '../../../utils/enrollments';
import { useStudentSubscription } from '../subscription/subscriptionContext';

export const FREE_HIDDEN_KEYS = new Set(['news', 'evaluation', 'center-info', 'lesson-practice']);

export function isFreePortalLocked(session) {
  return session?.role === 'student' && session?.freePortal === true && session?.freeUnlocked !== true;
}

/** HV miễn phí: session React hoặc `student_user` trong localStorage. */
export function resolveStudentSession(session) {
  if (session?.freePortal === true) return session;
  const stored = readStudentSession();
  return stored?.role === 'student' ? (stored || session) : session;
}

/** Khớp middleware - freePortal chưa có khóa 1 kèm 1 thì `/api/schedules` luôn 403. */
export function isStudentSchedulesApiBlocked(session) {
  const source = resolveStudentSession(session);
  if (source?.role !== 'student' || source?.freePortal !== true) return false;
  return !hasRealCourseEnrollment(source);
}

function readStudentSession() {
  try {
    return JSON.parse(localStorage.getItem('student_user') || 'null');
  } catch {
    return null;
  }
}

export function useFreePortalLock(session) {
  const [stored, setStored] = useState(readStudentSession);
  const [unlockOverride, setUnlockOverride] = useState(null);
  const subCtx = useStudentSubscription();
  const sub = subCtx?.subscription;
  const subUnlocked = Boolean(
    sub && (
      sub.hasOwnedClass
      || sub.state === 'course'
      || sub.state === 'active'
      || sub.state === 'expiring'
      || sub.meetLifetime
    ),
  );
  useEffect(() => {
    const onUnlock = () => {
      setUnlockOverride(true);
      setStored(readStudentSession());
    };
    const onLock = () => {
      setUnlockOverride(false);
      setStored(readStudentSession());
    };
    const onSubUpdated = (e) => {
      if (typeof e?.detail?.freeUnlocked === 'boolean') {
        setUnlockOverride(e.detail.freeUnlocked);
      }
      setStored(readStudentSession());
    };
    window.addEventListener('free-portal-unlocked', onUnlock);
    window.addEventListener('free-portal-locked', onLock);
    window.addEventListener('cms:subscription-updated', onSubUpdated);
    return () => {
      window.removeEventListener('free-portal-unlocked', onUnlock);
      window.removeEventListener('free-portal-locked', onLock);
      window.removeEventListener('cms:subscription-updated', onSubUpdated);
    };
  }, []);
  useEffect(() => {
    setStored(readStudentSession());
    if (typeof session?.freeUnlocked === 'boolean') {
      setUnlockOverride(null);
    }
  }, [session?.freePortal, session?.freeUnlocked]);
  const source = session?.freePortal === true ? session : (stored || session);
  if (subUnlocked && source?.role === 'student') {
    return false;
  }
  if (typeof unlockOverride === 'boolean' && source?.role === 'student' && source?.freePortal === true) {
    return !unlockOverride;
  }
  return isFreePortalLocked(source);
}

/** Tài khoản miễn phí chưa được admin thêm khóa 1 kèm 1. */
export function useFreePortalMenu(session) {
  const { students } = useData();
  const stored = readStudentSession();
  const source = session?.freePortal === true ? session : (stored || session);
  const sid = source?.id || source?._id;
  const me = sid && Array.isArray(students)
    ? students.find((student) => String(student?.id || student?._id) === String(sid))
    : null;
  const target = me || source;
  if (source?.accountType === 'dewskill' || me?.accountType === 'dewskill') return true;
  if (source?.freePortal !== true && me?.freePortal !== true) return false;
  return !hasRealCourseEnrollment(target);
}

export function FreeHiddenRoute({ session, children }) {
  const hidden = useFreePortalMenu(session);
  if (hidden) return <Navigate to="/student" replace />;
  return children;
}

function LockCard({ title = 'Mục này đang khóa', description = 'Tính năng này chỉ dành cho học viên chính thức hoặc đã đăng ký gói khóa học.', onBuy }) {
  return (
    <div className="w-[min(100vw-2rem,24rem)] rounded-[24px] bg-white px-6 py-7 text-center shadow-[0_14px_38px_rgba(15,23,42,0.08)] ring-1 ring-slate-100">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100/90 text-amber-600">
        <Lock size={30} strokeWidth={2.4} aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">{description}</p>
      <button
        type="button"
        onClick={onBuy}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(16,185,129,0.28)] hover:bg-emerald-600 transition-all cursor-pointer border-0"
      >
        <Sparkles size={16} aria-hidden="true" />
        Đăng ký gói khóa học để mở khóa
      </button>
    </div>
  );
}

export default function FreeFeatureLock({ session, children, onClose, title, description }) {
  const navigate = useNavigate();
  const restricted = useFreePortalMenu(session);
  const locked = useFreePortalLock(session) && restricted;
  if (!locked) return children || null;

  const card = (
    <LockCard
      title={title}
      description={description}
      onBuy={() => {
        onClose?.();
        navigate('/student/courses');
      }}
    />
  );

  return onClose ? card : (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-10">{card}</div>
  );
}
