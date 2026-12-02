import { useAuth } from '../app/AuthContext';
import type { DemoEnrollment, DemoUser } from '../types';
import { isFreePortalMenu } from './freePortalHelper';

/**
 * Kiểm tra tài khoản học viên thuộc nền tảng DewSkill (tách biệt tuyệt đối khỏi học viên Trung tâm / giảng viên).
 */
export function isDewSkillAccount(
  user?: DemoUser | null,
  enrollmentsOverride?: DemoEnrollment[] | null,
): boolean {
  if (!user || user.role !== 'student') return false;
  return isFreePortalMenu(user, enrollmentsOverride);
}

/** Hook xác định tài khoản đang đăng nhập có dùng theme Dewdrop 3D (DewSkill) hay không. */
export function useIsDewSkillAccount(): boolean {
  const auth = useAuth();
  return isDewSkillAccount(auth?.user);
}
