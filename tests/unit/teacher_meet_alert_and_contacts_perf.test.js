'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const ROOT = path.join(__dirname, '../..');
const readUtf8 = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

const Schedule = require('../../models/Schedule');
const MeetClass = require('../../models/MeetClass');
const Message = require('../../models/Message');
const Teacher = require('../../models/Teacher');
const Student = require('../../models/Student');
const Branch = require('../../models/Branch');
const UserBlock = require('../../models/UserBlock');
const SystemSettings = require('../../models/SystemSettings');
const scheduleRoutes = require('../../routes/scheduleRoutes');
const meetClassRoutes = require('../../routes/meetClassRoutes');
const messageRoutes = require('../../routes/messageRoutes');
const { listDiscoverableContacts } = require('../../services/messagingContactsService');

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
  return res;
}

function findRouteHandler(router, method, routePath) {
  const layer = router.stack.find((l) => l.route?.path === routePath && l.route.methods?.[method]);
  assert.ok(layer, `Expected ${method.toUpperCase()} ${routePath} handler`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

test('GET /api/schedules?date=YYYY-MM-DD filters by VN day & vnDateKey before sort/limit so >100 future classes never hide today', async () => {
  const origFind = Schedule.find;
  const origCount = Schedule.countDocuments;
  let capturedFilter = null;

  try {
    Schedule.find = (filter) => {
      capturedFilter = filter;
      return {
        populate() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit: async () => [],
      };
    };
    Schedule.countDocuments = async () => 0;

    const handler = findRouteHandler(scheduleRoutes, 'get', '/');
    const res = mockRes();
    await handler({
      user: { id: '6aaaaaaaaaaaaaaaaaaaaaa1', role: 'teacher' },
      branchFilter: {},
      query: { date: '2026-12-09', status: 'scheduled', limit: '200' },
      app: { get() { return null; } },
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body?.success, true);
    assert.equal(String(capturedFilter?.teacherId), '6aaaaaaaaaaaaaaaaaaaaaa1');
    assert.equal(capturedFilter?.status, 'scheduled');
    assert.ok(Array.isArray(capturedFilter?.$and), 'uses $and date clause');
    const dateClause = capturedFilter.$and.find((c) => Array.isArray(c?.$or));
    assert.ok(dateClause, 'includes $or for vnDateKey or VN day timestamp range');
    assert.equal(dateClause.$or[0]?.vnDateKey, '2026-12-09');
    assert.equal(dateClause.$or[1]?.date?.$gte?.toISOString(), new Date('2026-12-09T00:00:00+07:00').toISOString());
    assert.equal(dateClause.$or[1]?.date?.$lte?.toISOString(), new Date('2026-12-09T23:59:59.999+07:00').toISOString());
  } finally {
    Schedule.find = origFind;
    Schedule.countDocuments = origCount;
  }
});

test('PUT /api/schedules/:scheduleId resets reminderSent when date/startTime/endTime/teacherId changes', () => {
  const src = readUtf8('routes/scheduleRoutes.js');
  assert.ok(src.includes('reschedulingReminderTarget'), 'detects reschedule/teacher reassignment');
  assert.ok(src.includes('updates.reminderSent = false;'), 'resets reminderSent on reschedule');
  assert.ok(src.includes('updates.reminderSentAt = null;'), 'resets reminderSentAt on reschedule');
});

test('MeetClass schema, GET /meet-classes/mine for teachers, and server cron teacher reminder work together', async () => {
  assert.ok(MeetClass.schema.path('teacherId'), 'MeetClass schema defines teacherId');
  assert.ok(MeetClass.schema.path('teacherName'), 'MeetClass schema defines teacherName');
  const meetIdx = MeetClass.schema.indexes().map(([keys]) => Object.keys(keys));
  assert.ok(meetIdx.some((k) => k[0] === 'teacherId' && k[1] === 'status'), 'MeetClass indexes { teacherId, status, day }');

  const origFind = MeetClass.find;
  let capturedFilter = null;
  const teacherId = '6bbbbbbbbbbbbbbbbbbbbbb1';
  try {
    MeetClass.find = (filter) => {
      capturedFilter = filter;
      return {
        sort() { return this; },
        limit() { return this; },
        lean: async () => [{
          _id: '6cccccccccccccccccccccc1',
          title: 'Lớp Meet Word',
          day: '2026-12-09',
          slot: 'evening',
          startTime: '19:00',
          endTime: '21:00',
          status: 'scheduled',
          linkHoc: 'https://meet.google.com/abc-defg-hij',
          teacherId,
          teacherName: 'Cô Lan',
          studentIds: ['6aaaaaaaaaaaaaaaaaaaaaa1'],
        }],
      };
    };

    const handler = findRouteHandler(meetClassRoutes, 'get', '/mine');
    const res = mockRes();
    await handler({ user: { id: teacherId, role: 'teacher' } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body?.meetAccess, true);
    assert.equal(res.body?.data?.length, 1);
    assert.equal(res.body.data[0].teacherId, teacherId);
    assert.equal(res.body.data[0].teacherName, 'Cô Lan');
    assert.equal(capturedFilter?.status, 'scheduled');
    assert.ok(Array.isArray(capturedFilter?.$or), 'queries MeetClass by teacherId or createdById');
  } finally {
    MeetClass.find = origFind;
  }

  const serverSrc = readUtf8('server.js');
  assert.ok(serverSrc.includes("if (mc.teacherId)") && serverSrc.includes("app.notifyUser('teacher', mc.teacherId, 'class:reminder'"), 'server cron notifies MeetClass teacherId');
});

test('meetAlertIds prevents dismiss-key collisions across distinct classes sharing the same startTime', async () => {
  const { meetAlertIds, sameMeetAlert } = await import('../../shared/meetStartAlert.mjs');

  const classA = {
    id: '6dddddddddddddddddddddd1',
    scheduleId: '6dddddddddddddddddddddd1',
    course: 'Word cơ bản',
    day: '2026-12-09',
    startTime: '19:00',
  };
  const classB = {
    id: '6dddddddddddddddddddddd2',
    scheduleId: '6dddddddddddddddddddddd2',
    course: 'Excel nâng cao',
    day: '2026-12-09',
    startTime: '19:00',
  };

  assert.equal(meetAlertIds(classA).includes('socket-19:00'), false);
  assert.equal(sameMeetAlert(classA, classB), false);
});

test('Web & Mobile MeetStartAlert query today date, avoid IdleMount delay, buffer reminders & recover audio autoplay', () => {
  const dashboardLayout = readUtf8('client/src/components/DashboardLayout.jsx');
  assert.equal(dashboardLayout.includes('<IdleMount><MeetStartAlert'), false, 'MeetStartAlert is not delayed by IdleMount');

  const socketCtx = readUtf8('client/src/context/SocketContext.jsx');
  assert.ok(socketCtx.includes('window.__lastLiveClassReminder'), 'SocketContext buffers latest live reminder across lazy mount');

  const webAlert = readUtf8('client/src/components/student/MeetStartAlert.jsx');
  assert.ok(webAlert.includes("date: todayStr, status: 'scheduled', limit: 200"), 'Web MeetStartAlert filters today schedule');
  assert.ok(webAlert.includes('setSoundBlocked(true)'), 'Web MeetStartAlert tracks blocked autoplay & offers ring enable CTA');
  assert.ok(webAlert.includes('window.__lastLiveClassReminder'), 'Web MeetStartAlert replays buffered reminder');

  const mobileAlert = readUtf8('thang-tin-hoc-mobile/src/components/MeetStartAlert.tsx');
  assert.ok(mobileAlert.includes('/schedules?date='), 'Mobile MeetStartAlert filters today schedule');
  assert.ok(mobileAlert.includes('status=scheduled&limit=200'), 'Mobile MeetStartAlert asks for scheduled rows up to 200');
});

test('Message & Teacher models include performance indexes for /conversations, /sync, and adminRole lookups', () => {
  const msgIdx = Message.schema.indexes().map(([keys]) => Object.keys(keys));
  assert.ok(msgIdx.some((k) => k.includes('aiMetadata.recipientId')), 'Message schema indexes aiMetadata.recipientId');
  assert.ok(msgIdx.some((k) => k.includes('groupId')), 'Message schema indexes groupId');

  const teacherIdx = Teacher.schema.indexes().map(([keys]) => Object.keys(keys));
  assert.ok(teacherIdx.some((k) => k[0] === 'adminRole' && k[1] === 'branchId'), 'Teacher schema indexes adminRole + branchId');
});

test('listDiscoverableContacts queries Branch once per call and supports compact mode payload', async () => {
  const origTeacherFind = Teacher.find;
  const origTeacherFindById = Teacher.findById;
  const origStudentFind = Student.find;
  const origBranchFind = Branch.find;

  let branchCalls = 0;
  const studentId = '6eeeeeeeeeeeeeeeeeeeeee1';
  const teacherId = '6eeeeeeeeeeeeeeeeeeeeee2';
  const branchId = '6eeeeeeeeeeeeeeeeeeeeee9';
  const tenantId = '6ffffffffffffffffffffff1';

  try {
    Teacher.find = () => ({
      select() { return this; },
      lean: async () => ([{
        _id: teacherId, name: 'GV Hoa', role: 'teacher', status: 'Active',
        branchId, branchCode: 'CN1',
      }]),
    });
    Teacher.findById = () => ({ select() { return this; }, lean: async () => null });
    Student.find = () => ({
      select() { return this; },
      lean: async () => ([{
        _id: studentId,
        name: 'HV Minh',
        role: 'student',
        branchId,
        branchCode: 'CN1',
        course: 'MOS Excel',
        notes: 'Rất dài ghi chú không nên có ở chế độ compact',
        enrollments: [{ _id: 'e1', courseName: 'MOS Excel', status: 'active' }],
      }]),
    });
    Branch.find = () => {
      branchCalls += 1;
      return {
        select() { return this; },
        lean: async () => [{ _id: branchId, name: 'Cơ sở 1', code: 'CN1', phone: '0900', address: 'HN', tenantId }],
      };
    };

    const actor = {
      id: '6eeeeeeeeeeeeeeeeeeeeee3',
      role: 'admin',
      adminRole: 'SUPPORT',
      branchId,
      branchCode: 'CN1',
    };
    const compactContacts = await listDiscoverableContacts(actor, { compact: true });
    assert.equal(branchCalls, 1, 'Expected exactly 1 Branch.find query');
    const stContact = compactContacts.find((c) => c.id === studentId);
    assert.ok(stContact, 'student included in SUPPORT contacts');
    assert.equal(stContact.enrollments, undefined, 'compact mode omits heavy enrollments array');
    assert.equal(stContact.notes, undefined, 'compact mode omits heavy notes');
  } finally {
    Teacher.find = origTeacherFind;
    Teacher.findById = origTeacherFindById;
    Student.find = origStudentFind;
    Branch.find = origBranchFind;
  }
});

test('resolveDirectSendPermissionsBatch evaluates multiple peers in O(1) DB queries with exact readOnly parity', async () => {
  const origTeacherFind = Teacher.find;
  const origTeacherFindById = Teacher.findById;
  const origStudentFind = Student.find;
  const origStudentFindById = Student.findById;
  const origBranchFind = Branch.find;
  const origBlockFind = UserBlock.find;
  const origSettingsFindOne = SystemSettings.findOne;

  let queryCount = 0;
  const branchA = '61111111111111111111111a';
  const tenantA = '62222222222222222222222a';
  const teacherId = '633333333333333333333331';
  const assignedStuId = '644444444444444444444441';
  const unassignedStuId = '644444444444444444444442';
  const blockedStuId = '644444444444444444444443';
  const staffId = '655555555555555555555551';

  try {
    Teacher.find = () => {
      queryCount += 1;
      return {
        select() { return this; },
        lean: async () => [{ _id: staffId, name: 'NV Thu', role: 'staff', adminRole: 'STAFF', branchId: branchA, branchCode: 'A' }],
      };
    };
    Teacher.findById = (id) => {
      queryCount += 1;
      return {
        select() { return this; },
        lean: async () => (String(id) === teacherId
          ? { _id: teacherId, name: 'GV Nam', role: 'teacher', adminRole: null, branchId: branchA, branchCode: 'A' }
          : null),
      };
    };
    Student.find = () => {
      queryCount += 1;
      return {
        select() { return this; },
        lean: async () => ([
          { _id: assignedStuId, name: 'HV 1', role: 'student', branchId: branchA, teacherId, enrollments: [{ teacherId, status: 'active' }] },
          { _id: unassignedStuId, name: 'HV 2', role: 'student', branchId: branchA, teacherId: '633333333333333333333999', enrollments: [{ teacherId: '633333333333333333333999', status: 'active' }] },
          { _id: blockedStuId, name: 'HV 3', role: 'student', branchId: branchA, teacherId, enrollments: [{ teacherId, status: 'active' }] },
        ]),
      };
    };
    Student.findById = () => ({ select() { return this; }, lean: async () => null });
    Branch.find = () => {
      queryCount += 1;
      return {
        select() { return this; },
        lean: async () => [{ _id: branchA, tenantId: tenantA }],
      };
    };
    UserBlock.find = () => {
      queryCount += 1;
      return {
        select() { return this; },
        lean: async () => [{ blockerId: teacherId, blockedId: blockedStuId }],
      };
    };
    SystemSettings.findOne = () => ({ select() { return this; }, lean: async () => null });

    const reqUser = { id: teacherId, role: 'teacher', branchId: branchA, branchCode: 'A' };
    const convs = [
      { conversationId: `student_${assignedStuId}__teacher_${teacherId}`, otherUser: { id: assignedStuId, name: 'HV 1', role: 'student' } },
      { conversationId: `student_${unassignedStuId}__teacher_${teacherId}`, otherUser: { id: unassignedStuId, name: 'HV 2', role: 'student' } },
      { conversationId: `student_${blockedStuId}__teacher_${teacherId}`, otherUser: { id: blockedStuId, name: 'HV 3', role: 'student' } },
      { conversationId: `staff_${staffId}__teacher_${teacherId}`, otherUser: { id: staffId, name: 'NV Thu', role: 'staff' } },
      { conversationId: `student_699999999999999999999999__teacher_${teacherId}`, otherUser: { id: '699999999999999999999999', name: 'Deleted User', role: 'student' } },
      { conversationId: 'group_666666666666666666666661', otherUser: { id: '666666666666666666666661', name: 'Nhóm', role: 'group' } },
    ];

    const out = await messageRoutes.resolveDirectSendPermissionsBatch(reqUser, convs);
    assert.ok(queryCount <= 6, `Expected <= 6 fixed batch queries, got ${queryCount}`);
    assert.equal(out.length, 5, 'drops deleted/orphan user cleanly');

    const byPeer = new Map(out.map((c) => [String(c.otherUser.id), c]));
    assert.equal(byPeer.get(assignedStuId)?.canSend, true);
    assert.equal(byPeer.get(assignedStuId)?.readOnly, false);

    assert.equal(byPeer.get(unassignedStuId)?.canSend, false);
    assert.equal(byPeer.get(unassignedStuId)?.readOnly, true);

    assert.equal(byPeer.get(blockedStuId)?.canSend, false);
    assert.equal(byPeer.get(blockedStuId)?.readOnly, true);
    assert.ok(byPeer.get(blockedStuId)?.readOnlyReason.includes('chặn liên hệ'));

    assert.equal(byPeer.get(staffId)?.canSend, true);
    assert.equal(byPeer.get('666666666666666666666661')?.canSend, true);
  } finally {
    Teacher.find = origTeacherFind;
    Teacher.findById = origTeacherFindById;
    Student.find = origStudentFind;
    Student.findById = origStudentFindById;
    Branch.find = origBranchFind;
    UserBlock.find = origBlockFind;
    SystemSettings.findOne = origSettingsFindOne;
  }
});

test('Web & Mobile contacts clients apply request coalescing, decoupled loading & list pagination', () => {
  const apiSrc = readUtf8('client/src/services/api.js');
  assert.ok(apiSrc.includes('_contactsInflight') && apiSrc.includes('invalidateContactsCache'), 'Web api.js coalesces and caches getContacts');

  const inboxSrc = readUtf8('client/src/components/Inbox.jsx');
  assert.ok(inboxSrc.includes('visibleConvCount') && inboxSrc.includes('loading="lazy"'), 'Web Inbox slices list & lazy loads avatars');
  assert.ok(!inboxSrc.includes('messagesAPI.purgeOrphans()'), 'Web Inbox does not auto-call purge-orphans on mount');

  const mobMsgApi = readUtf8('thang-tin-hoc-mobile/src/services/messageApi.ts');
  assert.ok(mobMsgApi.includes('/messages/contacts?mode=compact'), 'Mobile messageApi requests compact contacts');
});
