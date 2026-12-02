'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const rootDir = path.join(__dirname, '../..');
const readText = (relPath) => fs.readFileSync(path.join(rootDir, relPath), 'utf8');

async function loadModules() {
  const shared = await import(
    pathToFileURL(path.join(rootDir, 'shared/students/teacherAssignedStudents.mjs')).href
  );
  const webEnrollments = await import(
    pathToFileURL(path.join(rootDir, 'client/src/utils/enrollments.js')).href
  );
  return { shared, webEnrollments };
}

const TEACHER_GV2 = '6b0fa66544d8616cedabad9f';
const TEACHER_GV_TEST = '6b0b132615d86980db34fe25';
const OTHER_TEACHER = '6b0b99999999999999999999';

function createMultiTeacherRawStudent() {
  return {
    _id: '6b0b12b4848c411bd94a6170',
    name: 'HỌC VIÊN TEST NAM',
    course: 'Powerpoint trình chiếu',
    teacherId: { _id: TEACHER_GV2, name: 'giáo viên test 2' },
    teacherName: 'giáo viên test 2',
    totalSessions: 12,
    completedSessions: 0,
    remainingSessions: 12,
    status: 'Đang học',
    linkHoc: 'https://meet.example/ppt-gv2',
    avgGrade: 9.2,
    enrollments: [
      {
        _id: '6b0b12d9848c411bd94a61a4',
        courseName: 'Powerpoint trình chiếu',
        teacherId: TEACHER_GV2,
        teacherName: 'giáo viên test 2',
        status: 'active',
        totalSessions: 12,
        completedSessions: 0,
        remainingSessions: 12,
        isPrimary: true,
        linkHoc: 'https://meet.example/ppt-gv2',
        avgGrade: 9.2,
      },
      {
        _id: '6b0b12d9848c411bd94a61a5',
        courseName: 'Tin học văn phòng cơ bản',
        teacherId: TEACHER_GV_TEST,
        teacherName: 'GV TEST',
        status: 'active',
        totalSessions: 8,
        completedSessions: 0,
        remainingSessions: 8,
        isPrimary: false,
      },
    ],
  };
}

test('filterTeacherRawEnrollments & expandStudentsForTeacher isolate each teacher course and session count', async () => {
  const { shared, webEnrollments } = await loadModules();
  const rawStudent = createMultiTeacherRawStudent();

  const gvTestFiltered = shared.filterTeacherRawEnrollments(rawStudent, TEACHER_GV_TEST);
  assert.equal(gvTestFiltered.hasStructuredEnrollments, true);
  assert.equal(gvTestFiltered.enrollments.length, 1);
  assert.equal(gvTestFiltered.enrollments[0].courseName, 'Tin học văn phòng cơ bản');
  assert.equal(gvTestFiltered.enrollments[0].totalSessions, 8);
  assert.equal(gvTestFiltered.enrollments[0].completedSessions, 0);

  const gv2Filtered = shared.filterTeacherRawEnrollments(rawStudent, TEACHER_GV2);
  assert.equal(gv2Filtered.enrollments.length, 1);
  assert.equal(gv2Filtered.enrollments[0].courseName, 'Powerpoint trình chiếu');
  assert.equal(gv2Filtered.enrollments[0].totalSessions, 12);

  const otherFiltered = shared.filterTeacherRawEnrollments(rawStudent, OTHER_TEACHER);
  assert.equal(otherFiltered.hasStructuredEnrollments, true);
  assert.equal(otherFiltered.enrollments.length, 0);

  const webGvTest = webEnrollments.expandStudentsForTeacher([rawStudent], TEACHER_GV_TEST);
  assert.equal(webGvTest.length, 1);
  assert.equal(webGvTest[0].course, 'Tin học văn phòng cơ bản');
  assert.equal(webGvTest[0].totalSessions, 8);
  assert.equal(webGvTest[0].completedSessions, 0);
  assert.equal(webGvTest[0].remainingSessions, 8);
  assert.equal(webGvTest[0].enrollmentStatus, 'active');
  assert.equal(webGvTest[0].linkHoc, '');
  assert.equal(webGvTest[0].avgGrade, 0);

  const webGv2 = webEnrollments.expandStudentsForTeacher([rawStudent], TEACHER_GV2);
  assert.equal(webGv2.length, 1);
  assert.equal(webGv2[0].course, 'Powerpoint trình chiếu');
  assert.equal(webGv2[0].totalSessions, 12);
  assert.equal(webGv2[0].linkHoc, 'https://meet.example/ppt-gv2');
  assert.equal(webGv2[0].avgGrade, 9.2);

  assert.equal(webEnrollments.expandStudentsForTeacher([rawStudent], OTHER_TEACHER).length, 0);
});

test('same teacher with multiple active enrollments sees every active course on overview without duplication', async () => {
  const { shared, webEnrollments } = await loadModules();
  const sameTeacherStudent = {
    id: 'st-multi-1',
    _id: 'st-multi-1',
    name: 'Nguyễn Văn A',
    color: '#DDF1EB',
    status: 'Đang học',
    enrollments: [
      {
        _id: 'enr-excel',
        id: 'enr-excel',
        courseName: 'Excel nâng cao',
        teacherId: TEACHER_GV_TEST,
        status: 'active',
        completedSessions: 3,
        totalSessions: 10,
        remainingSessions: 7,
      },
      {
        _id: 'enr-word',
        id: 'enr-word',
        courseName: 'Word cơ bản',
        teacherId: TEACHER_GV_TEST,
        status: 'active',
        completedSessions: 2,
        totalSessions: 8,
        remainingSessions: 6,
      },
      // Duplicate ID must be ignored
      {
        _id: 'enr-word',
        id: 'enr-word',
        courseName: 'Word cơ bản',
        teacherId: TEACHER_GV_TEST,
        status: 'active',
        completedSessions: 2,
        totalSessions: 8,
        remainingSessions: 6,
      },
    ],
  };

  const overviewItems = shared.buildTeacherOverviewAssignments([sameTeacherStudent]);
  assert.equal(overviewItems.length, 2);
  assert.deepEqual(
    overviewItems.map((i) => ({ course: i.course, done: i.completedSessions, total: i.totalSessions, progress: i.progress })),
    [
      { course: 'Excel nâng cao', done: 3, total: 10, progress: 30 },
      { course: 'Word cơ bản', done: 2, total: 8, progress: 25 },
    ],
  );

  const webExpanded = webEnrollments.expandStudentsForTeacher([sameTeacherStudent], TEACHER_GV_TEST);
  assert.equal(webExpanded.length, 2);
  assert.deepEqual(
    webExpanded.map((i) => ({ course: i.course, done: i.completedSessions, total: i.totalSessions })),
    [
      { course: 'Excel nâng cao', done: 3, total: 10 },
      { course: 'Word cơ bản', done: 2, total: 8 },
    ],
  );
});

test('completed, paused, cancelled, and placeholder enrollments are excluded from active overview and root Hoan thanh does not leak', async () => {
  const { shared, webEnrollments } = await loadModules();
  const rootCompletedOtherTeacher = {
    _id: 'st-root-done',
    id: 'st-root-done',
    name: 'Trần Thị B',
    color: '#F6E9D9',
    course: 'Photoshop cơ bản',
    status: 'Hoàn thành',
    enrollments: [
      {
        _id: 'enr-other-done',
        id: 'enr-other-done',
        courseName: 'Photoshop cơ bản',
        teacherId: TEACHER_GV2,
        status: 'completed',
        completedSessions: 12,
        totalSessions: 12,
        remainingSessions: 0,
        isPrimary: true,
      },
      {
        _id: 'enr-mine-active',
        id: 'enr-mine-active',
        courseName: 'Tin học văn phòng cơ bản',
        teacherId: TEACHER_GV_TEST,
        status: 'active',
        completedSessions: 2,
        totalSessions: 8,
        remainingSessions: 6,
      },
    ],
  };

  const webRows = webEnrollments.expandStudentsForTeacher([rootCompletedOtherTeacher], TEACHER_GV_TEST);
  assert.equal(webRows.length, 1);
  assert.equal(webRows[0].enrollmentStatus, 'active');
  assert.equal(webRows[0].status, 'Đang học');

  const mobileOverviewInput = {
    id: 'st-inactive-mix',
    name: 'Phạm Văn C',
    color: '#E9E5FA',
    status: 'Đang học',
    enrollments: [
      {
        id: 'e-done-count',
        courseName: 'Excel cơ bản',
        status: 'Đang học',
        completedSessions: 8,
        totalSessions: 8,
      },
      {
        id: 'e-paused',
        courseName: 'Word cơ bản',
        status: 'Tạm dừng',
        completedSessions: 1,
        totalSessions: 8,
      },
      {
        id: 'e-cancelled',
        courseName: 'PowerPoint',
        status: 'Thôi học',
        completedSessions: 0,
        totalSessions: 8,
      },
      {
        id: 'e-placeholder',
        courseName: '(Đã hủy)',
        status: 'Đang học',
        completedSessions: 0,
        totalSessions: 8,
      },
    ],
  };
  assert.equal(shared.buildTeacherOverviewAssignments([mobileOverviewInput]).length, 0);

  const webMixed = webEnrollments.expandStudentsForTeacher([
    {
      _id: 'st-web-mix',
      name: 'Phạm Văn C',
      enrollments: [
        { _id: 'w1', courseName: 'Excel cơ bản', teacherId: TEACHER_GV_TEST, status: 'active', completedSessions: 8, totalSessions: 8, remainingSessions: 0 },
        { _id: 'w2', courseName: 'Word cơ bản', teacherId: TEACHER_GV_TEST, status: 'paused', completedSessions: 1, totalSessions: 8, remainingSessions: 7 },
        { _id: 'w3', courseName: '(Đã hủy)', teacherId: TEACHER_GV_TEST, status: 'active', completedSessions: 0, totalSessions: 8, remainingSessions: 8 },
      ],
    },
  ], TEACHER_GV_TEST);
  assert.equal(webMixed.length, 2);
  assert.equal(webMixed[0].enrollmentStatus, 'paused');
  assert.equal(webMixed[0].status, 'Tạm dừng');
  assert.equal(webMixed[1].enrollmentStatus, 'completed');
  assert.equal(webMixed[1].status, 'Hoàn thành');
});

test('static contract: Mobile HomeScreen routes to stack Students screen & Web getTeacherStats scopes via expandStudentsForTeacher', () => {
  const homeScreen = readText('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.ok(!homeScreen.includes("tabNavigation.navigate('Students')"), 'must not navigate to missing tab Students');
  assert.ok(homeScreen.includes("navigation?.navigate('Students')"), 'Xem tất cả opens root stack Students');
  assert.ok(homeScreen.includes("navigation?.navigate('Students', {"), 'Card tap deep-links to stack Students');
  assert.ok(homeScreen.includes('SOCKET_EVENTS.STUDENT_CHANGED'), 'reloads assigned students on student socket event');

  const studentApi = readText('thang-tin-hoc-mobile/src/services/studentApi.ts');
  assert.ok(studentApi.includes('filterTeacherRawEnrollments(raw, teacherId)'), 'filters raw enrollments by logged-in teacherId');

  const adminCrud = readText('client/src/context/useDataAdminCrud.js');
  assert.ok(adminCrud.includes('expandStudentsForTeacher(students.filter(Boolean), teacherId)'), 'getTeacherStats expands teacher-owned enrollments');
});
