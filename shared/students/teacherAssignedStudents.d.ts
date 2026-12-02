export type NormalizedEnrollmentStatus = 'active' | 'completed' | 'cancelled' | 'paused';

export interface TeacherOverviewAssignmentItem {
  key: string;
  studentId: string;
  enrollmentId?: string;
  name: string;
  color: string;
  avatar?: string;
  course: string;
  status: 'Đang học' | 'Cần hỗ trợ';
  completedSessions: number;
  totalSessions: number;
  remainingSessions: number;
  progress: number;
}

export function extractTeacherId(value: unknown): string;
export function isPlaceholderCourseName(name?: string | null): boolean;
export function normalizeEnrollmentStatus(
  rawStatus?: string | null,
  completedSessions?: number | null,
  totalSessions?: number | null,
): NormalizedEnrollmentStatus;
export function filterTeacherRawEnrollments<T extends Record<string, any>>(
  rawStudent: Record<string, any> | null | undefined,
  teacherId: string,
): { hasStructuredEnrollments: boolean; enrollments: T[] };
export function buildTeacherOverviewAssignments(
  students?: Array<Record<string, any>>,
): TeacherOverviewAssignmentItem[];

export interface ResolvedStudentChatInfo {
  course: string;
  remainingSessions: number | null;
  totalSessions: number | null;
  completedSessions: number | null;
  notes: string;
  meetingUrl: string;
  scopedEnrollments: Array<Record<string, any>>;
  hasActiveEnrollment: boolean;
}

export function resolveStudentChatInfo(
  rawStudent: Record<string, any> | null | undefined,
  options?: { viewerRole?: string; viewerId?: string },
): ResolvedStudentChatInfo;

export function formatCompactContactStatus(statusText?: string | null): string;
