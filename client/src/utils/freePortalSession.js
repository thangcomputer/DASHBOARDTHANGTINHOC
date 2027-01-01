import { hasRealCourseEnrollment } from './enrollments.js';

export function readStudentSession() {
  try {
    return JSON.parse(localStorage.getItem('student_user') || 'null');
  } catch {
    return null;
  }
}

export function isFreePortalLocked(session) {
  return session?.role === 'student' && session?.freePortal === true && session?.freeUnlocked !== true;
}

/** HV miễn phí / GiaSuTinHoc24h: session React hoặc `student_user` trong localStorage. */
export function resolveStudentSession(session) {
  if (session?.freePortal === true || session?.accountType === 'dewskill') return session;
  const stored = readStudentSession();
  return stored?.role === 'student' ? (stored || session) : session;
}

/** Khớp middleware - freePortal / GiaSuTinHoc24h chưa có khóa trung tâm 1 kèm 1 thì `/api/schedules` luôn 403. */
export function isStudentSchedulesApiBlocked(session) {
  const source = resolveStudentSession(session);
  const isGiaSuTinHoc24h = source?.freePortal === true || source?.accountType === 'dewskill';
  if (source?.role !== 'student' || !isGiaSuTinHoc24h) return false;
  return !hasRealCourseEnrollment(source);
}
