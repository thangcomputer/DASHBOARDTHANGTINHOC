export function normalizeTimeHHmm(raw?: string | number | null): string;
export function getVietnamTodayKey(now?: Date | number | string): string;
export function normalizeScheduleDateKey(raw?: Date | string | number | null): string;
export function resolveScheduleStudentId(sch?: Record<string, any> | null): string;
export function resolveScheduleStudentKey(sch?: Record<string, any> | null): string;
export function dedupeTeacherSchedules<T extends Record<string, any>>(schedules?: T[]): T[];
export function selectTeacherTodaySchedules<T extends Record<string, any>>(
  schedules?: T[],
  now?: Date | number | string,
): T[];
