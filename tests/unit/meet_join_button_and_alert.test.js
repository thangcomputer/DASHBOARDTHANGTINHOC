'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const readUtf8 = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('meetJoin & shared meetStartAlert timing: disabled and no popup before startTime, red/live at exact startTime', async () => {
  const { isMeetLiveNow, isMeetJoinWindow, isMeetEnded, MEET_JOIN_EARLY_MINUTES } = await import('../../client/src/utils/meetJoin.js');
  const { meetAlertKicker, minutesUntilMeetStart } = await import('../../shared/meetStartAlert.mjs');

  assert.equal(MEET_JOIN_EARLY_MINUTES, 0);

  // 16:57 before 19:00–21:00
  const m1657 = 16 * 60 + 57;
  assert.equal(isMeetLiveNow({ day: '2026-11-17', startTime: '19:00', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m1657 }), false);
  assert.equal(isMeetJoinWindow({ day: '2026-11-17', startTime: '19:00', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m1657 }), false);

  // 18:59 -> 1 minute before 19:00: no popup yet (strict exact start time)
  const m1859 = 18 * 60 + 59;
  assert.equal(isMeetLiveNow({ day: '2026-11-17', startTime: '19:00', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m1859 }), false);
  assert.equal(isMeetJoinWindow({ day: '2026-11-17', startTime: '19:00', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m1859 }), false);
  assert.equal(minutesUntilMeetStart('19:00', m1859), 1);

  // 19:00 -> exact class start time: popup opens & live red join button enabled
  const m1900 = 19 * 60;
  assert.equal(isMeetLiveNow({ day: '2026-11-17', startTime: '19:00', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m1900 }), true);
  assert.equal(isMeetJoinWindow({ day: '2026-11-17', startTime: '19:00', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m1900 }), true);
  assert.equal(isMeetEnded({ day: '2026-11-17', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m1900 }), false);
  assert.equal(
    meetAlertKicker({ isLive: true, isTeacher: false, minutesUntilStart: 0 }),
    '🔴 ĐÃ ĐẾN GIỜ VÀO HỌC!',
  );

  // 21:00 -> ended
  const m2100 = 21 * 60;
  assert.equal(isMeetEnded({ day: '2026-11-17', endTime: '21:00', nowDay: '2026-11-17', nowMinutes: m2100 }), true);
});

test('Mobile HomeScreen & schedule CTAs always label scheduled classes "Vào học", turn red when live, and stay active green for early join when link exists', () => {
  const home = readUtf8('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.ok(home.includes('{primaryTodayClass ? ('), 'checks primaryTodayClass before meetEmptyMode so scheduled class never falls back to Mở khóa Meet');
  assert.ok(home.includes('variant="danger"') && home.includes('variant="red"'), 'renders red button when class is live/joinable');
  assert.ok(home.includes('variant="primary"') && home.includes('openDashboardLink('), 'renders prominent primary button for early join when meeting link exists');
  assert.ok(home.includes('label="Vào học"'), 'uses "Vào học" label for scheduled classes');
  assert.ok(!home.includes('label="Vào Meet"'), 'replaces "Vào Meet" with "Vào học" on HomeScreen');
  assert.ok(home.includes('(nextMeetForEmpty || nextLesson.length > 0)'), 'keeps upcoming schedule branch for early-join CTA');

  const mobileCard = readUtf8('thang-tin-hoc-mobile/src/components/duo/DuoScheduleCard.tsx');
  assert.ok(mobileCard.includes('variant="danger"'), 'Mobile DuoScheduleCard uses red variant when joinable');
  assert.ok(mobileCard.includes('variant="primary"') && mobileCard.includes('item.meetLink ?'), 'Mobile DuoScheduleCard keeps active primary "Vào học" button before start when link exists');
  assert.ok(mobileCard.includes('text="Vào học"'), 'Mobile DuoScheduleCard labels button "Vào học"');
  assert.ok(!mobileCard.includes('text="Vào Meet"'), 'Mobile DuoScheduleCard replaces "Vào Meet"');

  const features = readUtf8('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(features.includes("diaryStatus.tone === 'ongoing' && item.meetingUrl"), 'ScheduleScreen diary gates red join button on ongoing status');
  assert.ok(features.includes('variant="danger"') || features.includes("backgroundColor: '#EF4444'"), 'ScheduleScreen diary button turns red when ongoing');
  assert.ok(features.includes('variant="primary"') && features.includes('item.meetingUrl'), 'ScheduleScreen diary enables prominent primary "Vào học" button before start when link exists');
  assert.ok(features.includes('label="Vào học"') || features.includes('>Vào học<'), 'ScheduleScreen diary button says "Vào học"');
  assert.ok(!/label="Vào học"\s+disabled/.test(features), 'ScheduleScreen does not hard-disable "Vào học" when a link exists');
});

test('Web overview, DuoScheduleCard, StudentDiaryLog & CSS use red live "Vào học" and disabled pre-start button', () => {
  const css = readUtf8('client/src/index.css');
  assert.ok(css.includes('@keyframes duo-meet-live-red-glow'), 'adds red glow keyframes without removing duo-meet-glow');
  assert.ok(css.includes('background: #ef4444;') && css.includes('border-bottom-color: var(--brand-700);'), 'styles .duo-btn--meet-live in red');

  const overview = readUtf8('client/src/components/student/StudentOverviewTab.jsx');
  assert.ok(overview.includes('variant="danger"'), 'Web StudentOverviewTab uses red danger variant when joinable');
  assert.ok(overview.includes('label="Vào học"'), 'Web StudentOverviewTab uses "Vào học"');
  assert.ok(!overview.includes('label="Vào Meet"'), 'Web StudentOverviewTab removes "Vào Meet"');

  const webCard = readUtf8('client/src/components/duo/DuoScheduleCard.jsx');
  assert.ok(webCard.includes('variant="danger"'), 'Web DuoScheduleCard uses red danger variant when joinable');
  assert.ok(webCard.includes('label="Vào học"'), 'Web DuoScheduleCard uses "Vào học"');

  const diary = readUtf8('client/src/components/student/StudentDiaryLog.jsx');
  assert.ok(diary.includes("const isOngoing = diaryStatus.tone === 'ongoing'"), 'Web StudentDiaryLog separates ongoing vs upcoming');
  assert.ok(diary.includes('dew-btn-danger') || diary.includes('bg-red-500 hover:bg-red-600'), 'Web StudentDiaryLog uses red CTA when ongoing');
});

test('Server cron and Web/Mobile MeetStartAlert enforce exact VN start-time reminder window without early popups', () => {
  const server = readUtf8('server.js');
  assert.ok(server.includes("const MeetClass = require('./models/MeetClass');"), 'server cron imports MeetClass');
  assert.ok(server.includes('todayMeetClasses'), 'server cron checks MeetClass at exact startTime');
  assert.ok(server.includes('nowMinutes >= startMinutes && nowMinutes < endMinutes'), 'server cron triggers at exact startTime');
  assert.equal(server.includes('ADVANCE_REMINDER_OFFSETS'), false, 'server cron no longer emits 1440/60/15-minute advance reminder popups');

  const socketCtx = readUtf8('client/src/context/SocketContext.jsx');
  assert.ok(socketCtx.includes('Number(reminder.offsetMinutes) > 0'), 'SocketContext skips advance reminders (> 0 minute)');

  const webAlert = readUtf8('client/src/components/student/MeetStartAlert.jsx');
  assert.ok(webAlert.includes('Number(reminder.offsetMinutes) > 0'), 'Web MeetStartAlert skips advance reminders (> 0 minute)');
  assert.ok((webAlert.match(/earlyMinutes:\s*0\b/g) || []).length >= 3, 'Web MeetStartAlert enforces earlyMinutes: 0');

  const mobileAlert = readUtf8('thang-tin-hoc-mobile/src/components/MeetStartAlert.tsx');
  assert.ok(mobileAlert.includes('Number(data.offsetMinutes) > 0'), 'Mobile MeetStartAlert skips advance reminders (> 0 minute)');
  assert.ok(mobileAlert.includes('function resolveScheduleFallbackLink'), 'Mobile MeetStartAlert ports Web link fallback helper');
  assert.ok(mobileAlert.includes('if (!incoming.linkHoc)'), 'Mobile MeetStartAlert refetches when socket reminder lacks link');
  assert.ok(mobileAlert.includes('tickRef.current?.()'), 'Mobile MeetStartAlert calls tickRef');
  assert.ok(mobileAlert.includes('SOCKET_EVENTS.SCHEDULE_NEW'), 'Mobile MeetStartAlert refreshes on schedule:new');
  assert.ok(mobileAlert.includes('15000'), 'Mobile MeetStartAlert polls every 15s plus exact start timer');
  assert.ok((mobileAlert.match(/earlyMinutes:\s*0\b/g) || []).length >= 3, 'Mobile MeetStartAlert uses exact start-time window across socket & polling');
});

test('MeetStartAlert & freePortalSession skip /api/schedules for GiaSuTinHoc24h students without Center enrollment', async () => {
  const { isStudentSchedulesApiBlocked } = await import('../../client/src/utils/freePortalSession.js');

  assert.equal(
    isStudentSchedulesApiBlocked({
      role: 'student',
      freePortal: true,
      freeUnlocked: true,
      hasOwnedClass: true,
      enrollments: [],
    }),
    true,
    'paid GiaSuTinHoc24h student without Center enrollment must not poll /api/schedules',
  );
  assert.equal(
    isStudentSchedulesApiBlocked({
      role: 'student',
      accountType: 'dewskill',
      freePortal: false,
      enrollments: [],
    }),
    true,
    'accountType=dewskill without Center enrollment must not poll /api/schedules',
  );
  assert.equal(
    isStudentSchedulesApiBlocked({
      role: 'student',
      freePortal: true,
      enrollments: [{ courseName: 'Tin học văn phòng', status: 'active', completedSessions: 0, totalSessions: 12 }],
    }),
    false,
    'student with real Center enrollment keeps /api/schedules access',
  );
  assert.equal(
    isStudentSchedulesApiBlocked({ role: 'teacher' }),
    false,
    'teacher keeps /api/schedules access',
  );

  const webAlert = readUtf8('client/src/components/student/MeetStartAlert.jsx');
  const mobileAlert = readUtf8('thang-tin-hoc-mobile/src/components/MeetStartAlert.tsx');
  assert.equal(webAlert.includes('hasPaidCourseAccess'), false);
  assert.ok(webAlert.includes('isStudentSchedulesApiBlocked') && webAlert.includes('hasRealCourseEnrollment'));
  assert.equal(mobileAlert.includes('hasPaidCourseAccess'), false);
  assert.ok(mobileAlert.includes('hasRealCourseEnrollment'));
});
