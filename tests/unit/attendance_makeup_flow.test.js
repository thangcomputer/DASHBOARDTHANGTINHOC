'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

const scheduleRoutes = require('../../routes/scheduleRoutes');

test('attachMakeupRequestState hydrates makeupRequestPending accurately across plain and Mongoose-like docs', async () => {
  const idPending = '64abc1234567890123456701';
  const idApproved = '64abc1234567890123456702';
  const idCompletedWithPending = '64abc1234567890123456703';
  const idNone = '64abc1234567890123456704';

  const sampleSchedules = [
    { _id: idPending, status: 'scheduled', toObject() { return { _id: idPending, status: 'scheduled' }; } },
    { _id: idApproved, status: 'scheduled' },
    { _id: idCompletedWithPending, status: 'completed' },
    { _id: idNone, status: 'scheduled' },
  ];

  const hydrated = await scheduleRoutes.attachMakeupRequestState(sampleSchedules, {
    async lookupFn(ids) {
      assert.equal(ids.length, 4);
      // Sorted desc by createdAt: first hit per scheduleId wins
      return [
        { _id: 'req-1', scheduleId: idPending, status: 'pending', createdAt: new Date('2026-12-28T01:00:00Z') },
        { _id: 'req-0', scheduleId: idPending, status: 'rejected', createdAt: new Date('2026-12-27T01:00:00Z') },
        { _id: 'req-2', scheduleId: idApproved, status: 'approved', createdAt: new Date('2026-12-28T02:00:00Z') },
        { _id: 'req-3', scheduleId: idCompletedWithPending, status: 'pending', createdAt: new Date('2026-12-28T03:00:00Z') },
      ];
    },
  });

  assert.equal(hydrated[0].makeupRequestPending, true);
  assert.equal(hydrated[0].makeupRequestStatus, 'pending');
  assert.equal(hydrated[0].makeupRequestId, 'req-1');

  assert.equal(hydrated[1].makeupRequestPending, false);
  assert.equal(hydrated[1].makeupRequestStatus, 'approved');

  // Completed schedule must never report makeupRequestPending = true
  assert.equal(hydrated[2].makeupRequestPending, false);
  assert.equal(hydrated[2].makeupRequestStatus, 'pending');

  assert.equal(hydrated[3].makeupRequestPending, false);
  assert.equal(hydrated[3].makeupRequestStatus, '');
});

test('Backend routes reject cancelled makeup requests, hydrate schedules, and close requests on admin decision', () => {
  const makeupRoutes = read('routes/attendanceMakeupRoutes.js');
  assert.ok(makeupRoutes.includes('SCHEDULE_CANCELLED'));
  assert.ok(makeupRoutes.includes("emit('schedule:updated'"));
  assert.ok(makeupRoutes.includes("kind: 'attendance_makeup_rejected'"));

  const schedSrc = read('routes/scheduleRoutes.js');
  const attachCalls = schedSrc.match(/await attachMakeupRequestState\(schedules\)/g) || [];
  assert.ok(attachCalls.length >= 2, 'Expected attachMakeupRequestState in GET / and GET /teacher/:teacherId');
  assert.ok(schedSrc.includes("status: 'approved'"));
  assert.ok(schedSrc.includes("status: 'rejected'"));
});

test('Web teacher UI shows "Đã gửi cho Admin", hides button after sending, and prevents duplicate Admin chat spam', () => {
  const modal = read('client/src/components/teacher/AttendanceMakeupRequestModal.jsx');
  assert.ok(modal.includes('schedule?.makeupRequestPending'));
  assert.ok(modal.includes('Đã gửi cho Admin'));
  assert.ok(modal.includes("created?.code === 'MAKEUP_REQUEST_ALREADY_PENDING'"));

  const log = read('client/src/components/teacher/TeacherTeachingLog.jsx');
  assert.ok(log.includes('sch?.makeupRequestPending'));
  assert.ok(log.includes("makeupStatus === 'approved' || makeupStatus === 'rejected'"));
  assert.ok(log.includes('Đã gửi cho Admin'));
  assert.equal(log.includes('Yêu cầu điểm danh bù đã gửi Admin'), false);

  const card = read('client/src/components/teacher/TeacherStudentCard.jsx');
  assert.ok(card.includes('attendanceMakeupAPI.create('));
  assert.ok(card.includes('serverMakeupPending'));
  assert.ok(card.includes('role="status"'));
  assert.ok(card.includes('Đã gửi cho'));

  const cal = read('client/src/components/teacher/TeacherMonthlyCalendar.jsx');
  assert.ok(cal.includes('s?.makeupRequestPending'));
  assert.ok(cal.includes("'Đã gửi cho Admin'"));
  assert.equal(cal.includes('Điểm danh bù · đã gửi Admin'), false);
});

test('Mobile teacher UI hydrates makeupRequestPending, styles "Đã gửi cho Admin", and hides "Điểm danh bù" button', () => {
  const mockSvc = read('thang-tin-hoc-mobile/src/services/mockService.ts');
  assert.ok(mockSvc.includes('makeupRequestPending:'));

  const ui = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  assert.ok(ui.includes("'Đã gửi cho Admin':"));

  const feature = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(feature.includes('item.makeupRequestPending'));
  assert.ok(feature.includes('makeupTarget.makeupRequestPending'));
  assert.ok(feature.includes("label={makeupOverdue && makeupRequestSent ? 'Đã gửi cho Admin'"));
  assert.ok(feature.includes('attendancePending && !(makeupOverdue && makeupRequestSent)'));
  assert.ok(feature.includes("Alert.alert('Đã gửi trước đó'"));
});
