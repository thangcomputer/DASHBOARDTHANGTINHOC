import { useEffect, useRef } from 'react';

export function isFreePortalAccount() {
  try {
    if (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student')) {
      return true;
    }
    const u = JSON.parse(localStorage.getItem('student_user') || '{}');
    if (u?.accountType === 'dewskill') return true;
    if (u?.freePortal === true) return true;
    const course = String(u?.course || '').toLowerCase();
    return course === 'tài khoản miễn phí' || course.includes('miễn phí');
  } catch {
    return false;
  }
}

/**
 * Đã tắt hoàn toàn popup "Học tin học cùng giảng viên qua Google Meet" theo yêu cầu.
 */
export default function FreeMeetPlanModal({ open, onClose }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) onCloseRef.current?.();
  }, [open]);

  return null;
}
