import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Web StudentScheduleTab wires useActiveCourse and filters out TÀI KHOẢN MIỄN PHÍ', () => {
  const src = read('client/src/components/student/StudentScheduleTab.jsx');

  assert.match(src, /useActiveCourse/);
  assert.match(src, /enrolledCourses/);
  assert.match(src, /isFreePortalCourseName/);
  assert.match(src, /isPlaceholderCourseName/);
  assert.match(src, /effectiveEnrollments/);
  assert.match(src, /c\?\.status === 'owned'/);
  assert.match(src, /isGiaSuTinHoc24hCourse:\s*true/);
  assert.doesNotMatch(src, /activeCourseName=\{scheduleCourseName \|\| activeCourseName \|\| viewStudent\?\.course\}/);
});

test('Web StudentWeeklyScheduleGrid filters placeholder/free labels and shows registered courses dropdown', () => {
  const src = read('client/src/components/student/StudentWeeklyScheduleGrid.jsx');

  assert.match(src, /isFreePortalCourseName/);
  assert.match(src, /isPlaceholderCourseName/);
  assert.match(src, /isValidCourseLabel/);
  assert.match(src, /if \(sch\?\.isMeetClass\) return;/);
  assert.match(src, /Chưa đăng ký khóa học/);
  assert.doesNotMatch(src, /currentCourse \|\| 'Khóa học'/);
});

test('Mobile ScheduleScreen loads registered GiaSuTinHoc24h classes and excludes Tài khoản miễn phí', () => {
  const src = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');

  assert.match(src, /function isFreePortalScheduleCourse/);
  assert.match(src, /tai khoan mien phi/);
  assert.match(src, /dewScheduleClasses/);
  assert.match(src, /loadDewScheduleClasses/);
  assert.match(src, /giaSuTinHoc24hClassApi\.myVisible\(\)/);
  assert.match(src, /cls\?\.accessLevel === 'full'/);
  assert.match(src, /dewRegisteredCourses/);
  assert.match(src, /Chưa đăng ký khóa học/);
});
