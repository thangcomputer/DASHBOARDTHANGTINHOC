'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Schedule = require('../../models/Schedule');
const Student = require('../../models/Student');
const scheduleRoutes = require('../../routes/scheduleRoutes');

const ROOT = path.join(__dirname, '../..');
const readUtf8 = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('scheduleRoutes exports attachFallbackScheduleLinks', () => {
  assert.equal(typeof scheduleRoutes.attachFallbackScheduleLinks, 'function');
});

test('attachFallbackScheduleLinks resolves only the matched student/enrollment link, never borrows cross-student/cross-course links, and clears stale polluted schedule links', async () => {
  const origStudentFind = Student.find;
  const origScheduleFind = Schedule.find;

  const studentIdA = '6aaaaaaaaaaaaaaaaaaaaaa1';
  const studentIdB = '6aaaaaaaaaaaaaaaaaaaaaa2';
  const studentIdC = '6aaaaaaaaaaaaaaaaaaaaaa3';
  const teacherIdA = '6bbbbbbbbbbbbbbbbbbbbbb1';
  const teacherIdB = '6bbbbbbbbbbbbbbbbbbbbbb2';
  let scheduleFindCalled = false;

  try {
    Student.find = (query) => ({
      select() {
        return {
          async lean() {
            if (query?._id?.$in) {
              return [
                {
                  _id: studentIdA,
                  linkHoc: 'https://meet.google.com/profile-link',
                  online_meeting_url: '',
                  enrollments: [
                    {
                      _id: '6cccccccccccccccccccccc1',
                      teacherId: teacherIdA,
                      courseName: 'TIN HỌC VĂN PHÒNG NC (1 KÈM 1)',
                      status: 'cancelled',
                      linkHoc: 'https://meet.google.com/old-cancelled',
                    },
                    {
                      _id: '6cccccccccccccccccccccc2',
                      teacherId: teacherIdA,
                      courseName: 'TIN HỌC VĂN PHÒNG NC (1 KÈM 1)',
                      status: 'active',
                      linkHoc: 'https://meet.google.com/active-1on1-room',
                    },
                  ],
                },
                {
                  _id: studentIdB,
                  linkHoc: '',
                  online_meeting_url: '',
                  enrollments: [],
                },
                {
                  _id: studentIdC,
                  linkHoc: 'https://meet.google.com/primary-course-room',
                  online_meeting_url: 'https://meet.google.com/primary-course-room',
                  enrollments: [
                    {
                      _id: '6cccccccccccccccccccccc3',
                      teacherId: teacherIdA,
                      courseName: 'Powerpoint trình chiếu',
                      status: 'active',
                      isPrimary: true,
                      linkHoc: 'https://meet.google.com/primary-course-room',
                    },
                    {
                      _id: '6cccccccccccccccccccccc4',
                      teacherId: teacherIdB,
                      courseName: 'Tin học văn phòng cơ bản',
                      status: 'active',
                      isPrimary: false,
                      linkHoc: '',
                    },
                  ],
                },
              ];
            }
            return [];
          },
        };
      },
    });

    Schedule.find = () => {
      scheduleFindCalled = true;
      throw new Error('attachFallbackScheduleLinks must not query other schedules to borrow links');
    };

    const schedules = [
      {
        _id: '6dddddddddddddddddddddd1',
        studentId: studentIdA,
        teacherId: teacherIdA,
        course: 'TIN HỌC VĂN PHÒNG NC (1 KÈM 1)',
        linkHoc: '',
      },
      {
        _id: '6dddddddddddddddddddddd2',
        studentId: studentIdB,
        teacherId: teacherIdB,
        course: 'TIN HỌC VĂN PHÒNG CB (1 KÈM 1)',
        // Simulates a stale/polluted schedule link saved by older fallback logic
        linkHoc: 'https://meet.google.com/teacher-b-other-student-room',
      },
      {
        _id: '6dddddddddddddddddddddd3',
        studentId: studentIdC,
        teacherId: teacherIdB,
        enrollmentId: '6cccccccccccccccccccccc4',
        course: 'Tin học văn phòng cơ bản',
        linkHoc: 'https://meet.google.com/primary-course-room',
      },
      {
        _id: '6dddddddddddddddddddddd4',
        studentId: studentIdC,
        teacherId: teacherIdA,
        enrollmentId: '6cccccccccccccccccccccc3',
        course: 'Powerpoint trình chiếu',
        linkHoc: '',
      },
    ];

    await scheduleRoutes.attachFallbackScheduleLinks(schedules);

    assert.equal(scheduleFindCalled, false, 'never queries other schedules');
    assert.equal(schedules[0].linkHoc, 'https://meet.google.com/active-1on1-room');
    assert.equal(schedules[1].linkHoc, '', 'unattached student does not keep or borrow another student link');
    assert.equal(schedules[2].linkHoc, '', 'secondary enrollment without link does not inherit primary course link');
    assert.equal(schedules[3].linkHoc, 'https://meet.google.com/primary-course-room');
  } finally {
    Student.find = origStudentFind;
    Schedule.find = origScheduleFind;
  }
});

test('scopeStudentToEnrollment & resolveStudentChatInfo do not leak primary course link onto unlinked secondary course', async () => {
  const { pathToFileURL } = require('node:url');
  const { scopeStudentToEnrollment } = await import(
    pathToFileURL(path.join(ROOT, 'client/src/utils/enrollments.js')).href
  );
  const { resolveStudentChatInfo } = await import(
    pathToFileURL(path.join(ROOT, 'shared/students/teacherAssignedStudents.mjs')).href
  );

  const student = {
    _id: 'stu_1',
    name: 'Học viên A',
    linkHoc: 'https://meet.google.com/primary-room',
    online_meeting_url: 'https://meet.google.com/primary-room',
    joinClassUrl: 'https://meet.google.com/primary-room',
    enrollments: [
      {
        _id: 'enr_1',
        courseName: 'Word cơ bản',
        teacherId: 'teacher_1',
        status: 'active',
        isPrimary: true,
        linkHoc: 'https://meet.google.com/primary-room',
      },
      {
        _id: 'enr_2',
        courseName: 'Excel nâng cao',
        teacherId: 'teacher_2',
        status: 'active',
        isPrimary: false,
        linkHoc: '',
      },
    ],
  };

  const scopedSecondary = scopeStudentToEnrollment(student, student.enrollments[1]);
  assert.equal(scopedSecondary.linkHoc, '');
  assert.equal(scopedSecondary.online_meeting_url, '');
  assert.equal(scopedSecondary.joinClassUrl, '');

  const scopedPrimary = scopeStudentToEnrollment(student, student.enrollments[0]);
  assert.equal(scopedPrimary.linkHoc, 'https://meet.google.com/primary-room');
  assert.equal(scopedPrimary.joinClassUrl, 'https://meet.google.com/primary-room');

  const chatTeacher2 = resolveStudentChatInfo(student, { viewerRole: 'teacher', viewerId: 'teacher_2' });
  assert.equal(chatTeacher2.meetingUrl, '');

  const chatTeacher1 = resolveStudentChatInfo(student, { viewerRole: 'teacher', viewerId: 'teacher_1' });
  assert.equal(chatTeacher1.meetingUrl, 'https://meet.google.com/primary-room');
});

test('server cron resolves fallback links before emitting class:reminder', () => {
  const serverCode = readUtf8('server.js');
  const cronIdx = serverCode.indexOf("cron.schedule('* * * * *'");
  const attachIdx = Math.max(
    serverCode.indexOf('scheduleRoutes.attachFallbackScheduleLinks(todaySchedules)', cronIdx),
    serverCode.indexOf('scheduleRoutes.attachFallbackScheduleLinks(upcomingSchedules)', cronIdx),
  );
  const notifyIdx = serverCode.indexOf("'class:reminder'", cronIdx);

  assert.ok(cronIdx > 0, 'cron job present in server.js');
  assert.ok(attachIdx > cronIdx, 'attachFallbackScheduleLinks runs in cron');
  assert.ok(notifyIdx > attachIdx, 'attachFallbackScheduleLinks runs before class:reminder emission');
});

test('MeetStartAlert uses earlyMinutes: 1, filters advance offsetMinutes > 1, immediately triggers tickRef when reminder lacks link, and keeps join CTA button for teachers', () => {
  const alertCode = readUtf8('client/src/components/student/MeetStartAlert.jsx');
  const earlyMatches = alertCode.match(/earlyMinutes:\s*1\b/g) || [];
  assert.ok(earlyMatches.length >= 3, 'socket listener, scheduleRows, and meetRows use earlyMinutes: 1');
  assert.ok(alertCode.includes('Number(reminder.offsetMinutes) > 1'), 'ignores early advance reminders (> 1 minute)');
  assert.ok(alertCode.includes('if (!incoming.linkHoc)'), 'checks empty incoming linkHoc');
  assert.ok(alertCode.includes('tickRef.current?.()'), 'triggers immediate schedule refetch when link missing');
  assert.ok(alertCode.includes(') : isTeacher ? ('), 'teacher branch renders primary join button even if link missing');
  assert.ok(alertCode.includes('/teacher/students'), 'teacher fallback action navigates to student link configuration');
});

test('index.css does not strip .meet-start-alert__nolink border/background CSS', () => {
  const css = readUtf8('client/src/index.css');
  assert.ok(!/\.meet-start-alert__later,\s*\.meet-start-alert__nolink\s*\{/.test(css));
  const nolinkBlock = css.match(/\.meet-start-alert__nolink\s*\{([^}]*)\}/);
  assert.ok(nolinkBlock, '.meet-start-alert__nolink CSS block exists');
  assert.ok(!/background:\s*transparent/.test(nolinkBlock[1]), '.meet-start-alert__nolink must not set transparent background');
  assert.ok(/background:\s*#fffbeb/.test(nolinkBlock[1]), '.meet-start-alert__nolink sets amber pill background');
});

