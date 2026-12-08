'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

test('StudentVideoPlayer and TeacherTrainingLMS enforce +1.25s anti-seek in 250ms uiTickRef and guard ENDED 100% bump', () => {
  const student = read('client/src/components/lms/StudentVideoPlayer.jsx');
  const teacher = read('client/src/components/TeacherTrainingLMS.jsx');

  // 250ms uiTickRef blocks > +1.25s jumps instead of advancing maxPosRef
  assert.ok(student.includes('if (seekGuardRef.current) return;\n          if (t > maxPosRef.current + 1.25)'));
  assert.ok(teacher.includes('if (seekGuardRef.current) return;\n          if (t > maxPosRef.current + 1.25)'));

  // ENDED only sets actualWatchedRef = finalDur when eligible
  assert.ok(student.includes('const isEligibleEnd ='));
  assert.ok(student.includes('if (finalDur > 0 && isEligibleEnd && actualWatchedRef.current < finalDur)'));
  assert.ok(teacher.includes('const isEligibleEnd ='));
  assert.ok(teacher.includes('if (finalDur > 0 && isEligibleEnd && actualWatchedRef.current < finalDur)'));
});

test('TeacherTrainingLMS uses selectedCourse._id || selectedCourse.id and skips subject filter for admins', () => {
  const teacher = read('client/src/components/TeacherTrainingLMS.jsx');
  assert.ok(teacher.includes('const list = isAdmin\n            ? res.data.courses'));
  assert.ok(teacher.includes('const cid = selectedCourse?._id || selectedCourse?.id;'));
  assert.ok(teacher.includes('lmsApiFetch(`/courses/${selectedCourse._id || selectedCourse.id}/lessons`)'));
  assert.ok(teacher.includes('<AdminProgressPanel courseId={courses[0]?._id || courses[0]?.id} />'));
  assert.ok(teacher.includes('courseId={selectedCourse?._id || selectedCourse?.id}'));
});

test('StudentTrainingLMS prevents unpaid paywall trap, duplicate fetchLessons, and mid-playback jump', () => {
  const src = read('client/src/components/StudentTrainingLMS.jsx');
  assert.ok(src.includes('setOwnedCourseIds(paidIds);'));
  assert.ok(src.includes('const canContinueLearning = selectedCourseOwned;'));
  assert.ok(!src.includes('selectedCourseHasProgress'));
  assert.ok(src.includes('if (selectedCoursePrice > 0 && !selectedCourseOwned) return;'));
  assert.ok(src.includes('await fetchLessons(courseId, { preserveCurrentLesson: true });'));
  assert.ok(src.includes('fetchSeqRef'));
});

test('Web hotspot containers shrink-wrap image without w-full object-contain letterboxing', () => {
  const adminTab = read('client/src/components/admin/tabs/AdminLessonPracticeTab.jsx');
  const catalogPage = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  const playerPage = read('client/src/components/student/lessonPractice/LessonPracticePlayerPage.jsx');

  assert.ok(!adminTab.includes('max-h-80 w-full object-contain'));
  assert.ok(!catalogPage.includes('max-h-64 w-full object-contain'));
  assert.ok(!playerPage.includes('w-full object-contain pointer-events-none'));
  assert.ok(adminTab.includes('relative inline-block max-w-full'));
  assert.ok(catalogPage.includes('relative inline-block max-w-full'));
  assert.ok(playerPage.includes('relative inline-block max-w-full'));
});

test('LessonPracticePlayerPage handles xpExhausted cleanly and LessonPracticeUnitsPage preserves courseId and section', () => {
  const playerPage = read('client/src/components/student/lessonPractice/LessonPracticePlayerPage.jsx');
  const unitsPage = read('client/src/components/student/lessonPractice/LessonPracticeUnitsPage.jsx');
  const catalogPage = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');

  assert.ok(playerPage.includes('if (res.data?.xpExhausted)'));
  assert.ok(playerPage.includes('emitDailyPracticeStats'));
  assert.ok(unitsPage.includes("searchParams.get('courseId')"));
  assert.ok(unitsPage.includes("searchParams.get('section')"));
  assert.ok(catalogPage.includes("searchParams.get('section')"));
  assert.ok(catalogPage.includes('initialSection={sectionParam}'));
});

test('VideoLessonWorkspace avoids currentTime thrashing and setState inside updater; Checkout/Builder/PayModal fixes present', () => {
  const workspace = read('client/src/components/student/dailyPractice/VideoLessonWorkspace.jsx');
  const checkout = read('client/src/components/student/courses/StudentCourseCheckoutPage.jsx');
  const builder = read('client/src/components/AdminCourseBuilder.jsx');
  const payModal = read('client/src/components/VideoCoursePayModal.jsx');

  assert.ok(workspace.includes('atSec: Math.floor(currentTimeRef.current)'));
  assert.ok(workspace.includes('[unit?.id, unit?.index, unit?.title, node?.key, node?.label, matchedServerVideo?.id]'));
  assert.ok(!workspace.includes('setCurrentTime((prev) => {\n        const next'));
  assert.ok(checkout.includes('[sessionId, hasSession, isSessionPaid, isSessionExpired, fetchStatus]'));
  assert.ok(builder.includes('priceInputRef.current?.focus?.()'));
  assert.ok(payModal.includes('onPaidRef.current()'));
});
