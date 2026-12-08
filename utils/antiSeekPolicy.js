'use strict';

/**
 * Anti-seek policy - SoT: lesson.antiSeek
 * Convention: antiSeek !== false => ENABLED (undefined/null => ON)
 *
 * Duration SoT for threshold (Module 5):
 * prefer live YouTube duration when sane; fall back to Admin lesson.duration.
 */

function isLessonAntiSeekEnabled(lesson) {
  return lesson?.antiSeek !== false;
}

const FIRST_SAVE_MAX_SECONDS = 65;

/** Parse lesson.duration (seconds number, "mm:ss", or "hh:mm:ss"). */
function parseLessonDurationSeconds(duration) {
  if (duration == null || duration === '') return 0;
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    return Math.max(0, Math.floor(duration));
  }
  const s = String(duration).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.max(0, Math.floor(Number(s)));
  const hms = s.match(/^(\d+)\s*:\s*(\d{1,2})\s*:\s*(\d{1,2})$/);
  if (hms) {
    return Math.max(0, Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]));
  }
  const m = s.match(/^(\d+)\s*:\s*(\d{1,2})$/);
  if (m) return Math.max(0, Number(m[1]) * 60 + Number(m[2]));
  return 0;
}

/** Business rule: require ceil(2/3) of duration. */
function requiredWatchSeconds(durationSeconds) {
  const d = Number(durationSeconds) || 0;
  if (d <= 0) return 0;
  return Math.ceil((d * 2) / 3);
}

/**
 * Unify FE/BE threshold duration.
 * @param {number|string} adminDuration - lesson.duration from Course Builder
 * @param {number} reportedDuration - YouTube getDuration() from client
 */
function resolveEffectiveDuration(adminDuration, reportedDuration) {
  const admin = parseLessonDurationSeconds(adminDuration);
  const reported = Math.max(0, Math.floor(Number(reportedDuration) || 0));

  if (reported <= 0 && admin <= 0) return 0;
  if (reported <= 0) return admin;
  if (admin <= 0) return reported;

  // Client under-reports to lower threshold → fail-closed to admin
  if (reported < admin * 0.45) return admin;

  // Prefer live player duration (fixes Admin duration mismatch)
  return reported;
}

/** Flatten course lessons with consistent synthetic IDs matching collectCourseLessons (`v-*`, `ls-*`). */
function normalizeCourseLessonsForPolicy(course) {
  if (!course) return [];
  let list = [];
  if (Array.isArray(course.lessons) && course.lessons.length) list = course.lessons;
  else if (Array.isArray(course.videos) && course.videos.length) list = course.videos;
  else if (Array.isArray(course.chapters) && course.chapters.length) {
    course.chapters.forEach((ch) => {
      if (Array.isArray(ch?.lessons)) list = list.concat(ch.lessons);
    });
  }
  if (list.length === 0 && (course.videoUrl || course.url || course.youtubeUrl || course.link)) {
    const cid = course.id || course._id;
    list = [{
      ...course,
      id: `v-${cid}`,
      _id: `v-${cid}`,
      videoUrl: course.videoUrl || course.url || course.youtubeUrl || course.link,
    }];
  }
  return list.map((l, i) => {
    if (!l || typeof l !== 'object') return l;
    const resolvedId = l.id ?? l._id ?? `ls-${i}`;
    return { ...l, _resolvedId: String(resolvedId) };
  });
}

function findLessonInCourse(course, lessonId) {
  if (!course || lessonId == null) return null;
  const id = String(lessonId);
  const lessons = normalizeCourseLessonsForPolicy(course);
  return lessons.find((l) => l && l._resolvedId === id) || null;
}

/**
 * Cap watch progress growth using wall-clock since last save (anti one-shot inflate).
 * First record: bounded by FIRST_SAVE_MAX_SECONDS (and optional maxSeconds).
 */
function clampWatchProgressIncrease({ previous = 0, incoming, lastWatchedAt, maxSeconds = 0 }) {
  const prev = Math.max(0, Number(previous) || 0);
  const nextRaw = Math.max(0, Number(incoming) || 0);
  if (nextRaw <= prev) return prev;

  let cap;
  if (!lastWatchedAt) {
    const upper = maxSeconds > 0 ? Math.min(FIRST_SAVE_MAX_SECONDS, maxSeconds) : FIRST_SAVE_MAX_SECONDS;
    cap = Math.min(nextRaw, upper);
  } else {
    const elapsed = Math.max(0, (Date.now() - new Date(lastWatchedAt).getTime()) / 1000);
    cap = prev + Math.ceil(elapsed) + 8;
    if (maxSeconds > 0) cap = Math.min(cap, maxSeconds);
  }
  return Math.min(nextRaw, Math.max(prev, cap));
}

/** Ordered lesson ids for a course (chapters flattened). */
function listCourseLessonIds(course) {
  return normalizeCourseLessonsForPolicy(course)
    .filter((l) => l && l._resolvedId != null)
    .map((l) => l._resolvedId);
}

function previousLessonId(course, lessonId) {
  const ids = listCourseLessonIds(course);
  const idx = ids.indexOf(String(lessonId));
  if (idx <= 0) return null;
  return ids[idx - 1];
}

module.exports = {
  FIRST_SAVE_MAX_SECONDS,
  isLessonAntiSeekEnabled,
  parseLessonDurationSeconds,
  requiredWatchSeconds,
  resolveEffectiveDuration,
  findLessonInCourse,
  clampWatchProgressIncrease,
  listCourseLessonIds,
  previousLessonId,
};
