import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter, Platform } from 'react-native';
import type { GiaSuTinHoc24hClassItem } from '../services/giaSuTinHoc24hClassApi';
import { resolveCourseTopics } from '../../../shared/dailyPractice/courseProgress.mjs';

export const GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT = 'dewskill:trial-courses-changed';

export type DewEnrolledCourse = GiaSuTinHoc24hClassItem & {
  courseStatus: 'owned' | 'trial';
};

function trialKey(studentId?: string | null) {
  return `dewskill_trial_courses:${String(studentId || '').trim() || 'guest'}`;
}

function activeKey(studentId?: string | null) {
  return `dewskill_active_course:${String(studentId || '').trim() || 'guest'}`;
}

async function readStorageValue(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return globalThis.localStorage?.getItem(key) ?? null;
    }
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function writeStorageValue(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (value) globalThis.localStorage?.setItem(key, value);
      else globalThis.localStorage?.removeItem(key);
      return;
    }
    if (value) await AsyncStorage.setItem(key, value);
    else await AsyncStorage.removeItem(key);
  } catch {
    /* ignore storage error */
  }
}

function normalizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const id = typeof item === 'string'
      ? item.trim()
      : String((item as { id?: unknown; _id?: unknown } | null)?._id ?? (item as { id?: unknown } | null)?.id ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export async function readTrialCourseIds(studentId?: string | null): Promise<string[]> {
  const raw = await readStorageValue(trialKey(studentId));
  if (!raw) return [];
  try {
    return normalizeIdList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export async function readActiveCourseId(studentId?: string | null): Promise<string> {
  const raw = await readStorageValue(activeKey(studentId));
  return String(raw || '').trim();
}

export async function writeActiveCourseId(
  studentId: string | null | undefined,
  courseId: string,
): Promise<void> {
  const cleanId = String(courseId || '').trim();
  const cleanStudentId = String(studentId || '').trim();
  await writeStorageValue(activeKey(cleanStudentId), cleanId);
  DeviceEventEmitter.emit(GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT, {
    studentId: cleanStudentId,
    activeCourseId: cleanId,
  });
}

export async function addTrialCourseId(
  studentId: string | null | undefined,
  courseId: string,
): Promise<string[]> {
  const cleanId = String(courseId || '').trim();
  const cleanStudentId = String(studentId || '').trim();
  const prev = await readTrialCourseIds(cleanStudentId);
  if (!cleanId) return prev;
  const next = prev.includes(cleanId) ? prev : [...prev, cleanId];
  await writeStorageValue(trialKey(cleanStudentId), JSON.stringify(next));
  await writeStorageValue(activeKey(cleanStudentId), cleanId);
  DeviceEventEmitter.emit(GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT, {
    studentId: cleanStudentId,
    trialIds: next,
    activeCourseId: cleanId,
  });
  return next;
}

export async function removeTrialCourseId(
  studentId: string | null | undefined,
  courseId: string,
): Promise<string[]> {
  const cleanId = String(courseId || '').trim();
  const cleanStudentId = String(studentId || '').trim();
  const prev = await readTrialCourseIds(cleanStudentId);
  if (!cleanId || !prev.includes(cleanId)) return prev;
  const next = prev.filter((id) => id !== cleanId);
  await writeStorageValue(trialKey(cleanStudentId), JSON.stringify(next));
  DeviceEventEmitter.emit(GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT, {
    studentId: cleanStudentId,
    trialIds: next,
  });
  return next;
}

export function extractCourseTopicIds(course?: Partial<GiaSuTinHoc24hClassItem> | null): string[] {
  const sources = [
    ...(Array.isArray(course?.dailyPracticeTopicIds) ? course.dailyPracticeTopicIds : []),
    ...(Array.isArray(course?.topicIds) ? course.topicIds : []),
  ];
  return normalizeIdList(sources);
}

export function mergeEnrolledAndTrialCourses(
  visibleClasses: GiaSuTinHoc24hClassItem[],
  trialIds: string[],
): DewEnrolledCourse[] {
  if (!Array.isArray(visibleClasses) || !visibleClasses.length) return [];
  const trialSet = new Set(
    (Array.isArray(trialIds) ? trialIds : []).map((id) => String(id || '').trim()).filter(Boolean),
  );
  return visibleClasses
    .filter((cls) => {
      const cid = String(cls?._id || cls?.id || '').trim();
      return cls?.accessLevel === 'full' || (Boolean(cid) && trialSet.has(cid));
    })
    .map((cls) => ({
      ...cls,
      courseStatus: cls.accessLevel === 'full' ? 'owned' : 'trial',
    }));
}

export function resolveCourseScopedTopics<
  T extends { topic: { id: string; name?: string; title?: string } },
>(
  course: DewEnrolledCourse | GiaSuTinHoc24hClassItem | null | undefined,
  allTopics: T[],
): {
  topics: T[];
  unlockedTopics: T[];
  lockedTopicIds: Set<string>;
  needsTopicMapping: boolean;
  previewCap: number;
  isTrial: boolean;
} {
  if (!course) {
    return {
      topics: allTopics || [],
      unlockedTopics: allTopics || [],
      lockedTopicIds: new Set<string>(),
      needsTopicMapping: false,
      previewCap: (allTopics || []).length,
      isTrial: false,
    };
  }

  const { topics: matched, needsTopicMapping } = resolveCourseTopics(
    course,
    Array.isArray(allTopics) ? allTopics : [],
  );

  const isTrial = course.accessLevel !== 'full';
  const previewCap = isTrial
    ? Math.max(0, Number(course.freePreviewTopics ?? 1))
    : matched.length;
  const lockedTopicIds = new Set<string>();
  if (isTrial) {
    matched.forEach((item, index) => {
      if (index >= previewCap) {
        lockedTopicIds.add(String(item.topic.id));
      }
    });
  }
  const unlockedTopics = isTrial
    ? matched.filter((item) => !lockedTopicIds.has(String(item.topic.id)))
    : matched;

  return {
    topics: matched,
    unlockedTopics,
    lockedTopicIds,
    needsTopicMapping,
    previewCap,
    isTrial,
  };
}
