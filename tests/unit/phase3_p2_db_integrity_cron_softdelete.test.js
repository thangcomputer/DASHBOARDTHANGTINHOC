'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

process.env.JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
  ? process.env.JWT_SECRET
  : 'a'.repeat(40);
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET && process.env.JWT_REFRESH_SECRET.length >= 16
  ? process.env.JWT_REFRESH_SECRET
  : 'b'.repeat(40);

const {
  isRetryableWritesUnsupportedError,
  isTransactionUnsupportedError,
  withSessionOpt,
  runInMongoTransaction,
} = require('../../utils/mongoTransaction');
const { resolveMongoConnectOptions } = require('../../config/db');
const Schedule = require('../../models/Schedule');
const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const Invoice = require('../../models/Invoice');
const LedgerEntry = require('../../models/LedgerEntry');
const Transaction = require('../../models/Transaction');
const Notification = require('../../models/Notification');
const TeacherAssignmentSegment = require('../../models/TeacherAssignmentSegment');
const Message = require('../../models/Message');
const Employee = require('../../models/Employee');
const PayrollLog = require('../../models/PayrollLog');
const ExamResult = require('../../models/ExamResult');
const AuditLog = require('../../models/AuditLog');
const Course = require('../../models/Course');
const ConversationVisibility = require('../../models/ConversationVisibility');

const attendanceService = require('../../services/attendanceService');
const schedulingValidation = require('../../services/schedulingValidation');
const userCascadeCleanup = require('../../services/userCascadeCleanup');
const { describeAction } = require('../../middleware/systemLogger');
const { isVisibleSystemLogAction } = require('../../constants/systemLogActions');
const { parseCliFlags, buildReconciliationReport } = require('../../scripts/reconcile_audit_p2_dryrun');

const scheduleRoutes = require('../../routes/scheduleRoutes');
const studentRoutes = require('../../routes/studentRoutes');
const teacherRoutes = require('../../routes/teacherRoutes');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

function findRouteHandler(router, method, routePath) {
  for (const layer of router.stack || []) {
    if (layer.route && layer.route.path === routePath && layer.route.methods[method]) {
      const stack = layer.route.stack || [];
      return stack[stack.length - 1].handle;
    }
  }
  throw new Error(`Route not found: ${method.toUpperCase()} ${routePath}`);
}

function chainableQuery(val) {
  const q = {
    sort() { return q; },
    select() { return q; },
    populate() { return q; },
    limit() { return q; },
    skip() { return q; },
    lean: async () => val,
    then(resolve, reject) {
      return Promise.resolve(val).then(resolve, reject);
    },
  };
  return q;
}

test('P2 CRIT-06: mongoTransaction handles replica-set transaction, standalone code 20 fallback, and non-retry domain error', async () => {
  assert.equal(isTransactionUnsupportedError({ code: 20 }), true);
  assert.equal(isTransactionUnsupportedError({ codeName: 'IllegalOperation' }), true);
  assert.equal(
    isTransactionUnsupportedError(new Error('Transaction numbers are only allowed on a replica set member')),
    true,
  );
  assert.equal(isTransactionUnsupportedError(new Error('Validation failed')), false);
  assert.deepEqual(withSessionOpt(null), {});
  assert.deepEqual(withSessionOpt({ id: 's1' }), { session: { id: 's1' } });

  // Disconnected -> runs with session=null
  const outDisconnected = await runInMongoTransaction(async (sess) => ({ sess }));
  assert.equal(outDisconnected.sess, null);

  // Connected replica-set mock -> uses session.withTransaction
  const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  const origStartSession = mongoose.startSession;
  let ended = 0;

  try {
    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
    const fakeSession = { id: 'tx-session' };
    mongoose.startSession = async () => ({
      async withTransaction(fn) {
        return fn();
      },
      async endSession() {
        ended += 1;
      },
    });
    const outReplica = await runInMongoTransaction(async (sess) => {
      assert.ok(sess);
      return { ok: true, id: fakeSession.id };
    });
    assert.deepEqual(outReplica, { ok: true, id: 'tx-session' });
    assert.equal(ended, 1);

    // Standalone code 20 -> falls back once to session=null
    let calls = 0;
    mongoose.startSession = async () => ({
      async withTransaction() {
        const err = new Error('Transaction numbers are only allowed on a replica set member');
        err.code = 20;
        throw err;
      },
      async endSession() {},
    });
    const outFallback = await runInMongoTransaction(async (sess) => {
      calls += 1;
      return { calls, sess };
    });
    assert.equal(calls, 1);
    assert.equal(outFallback.sess, null);

    // Domain error inside transaction -> never retries
    let domainCalls = 0;
    mongoose.startSession = async () => ({
      async withTransaction(fn) {
        return fn();
      },
      async endSession() {},
    });
    await assert.rejects(
      () => runInMongoTransaction(async () => {
        domainCalls += 1;
        throw new Error('Duplicate payroll');
      }),
      /Duplicate payroll/,
    );
    assert.equal(domainCalls, 1);

    // Retryable writes unsupported error (MMAPv1 / IllegalOperation wrapper with missing top-level code)
    const retryWritesErr = new Error(
      'This MongoDB deployment does not support retryable writes. Please add retryWrites=false to your connection string.',
    );
    retryWritesErr.originalError = { code: 20 };
    assert.equal(isRetryableWritesUnsupportedError(retryWritesErr), true);
    assert.equal(isTransactionUnsupportedError(retryWritesErr), true);

    const origGetClient = Object.getOwnPropertyDescriptor(mongoose.connection, 'getClient');
    try {
      // Single/Standalone topology skips startSession completely
      let startSessionCalled = 0;
      const singleClient = {
        options: { retryWrites: true },
        s: { options: { retryWrites: true } },
        topology: { description: { type: 'Single' }, s: { options: { retryWrites: true } } },
      };
      Object.defineProperty(mongoose.connection, 'getClient', {
        value: () => singleClient,
        configurable: true,
      });
      mongoose.startSession = async () => {
        startSessionCalled += 1;
        throw new Error('should not startSession on Single topology');
      };
      const outSingle = await runInMongoTransaction(async (sess) => ({ sess }));
      assert.equal(startSessionCalled, 0);
      assert.equal(outSingle.sess, null);

      // ReplicaSet-shaped topology whose writes reject retryableWrites -> disables retryWrites & retries once
      const mmapClient = {
        options: { retryWrites: true },
        s: { options: { retryWrites: true } },
        topology: { description: { type: 'ReplicaSetWithPrimary' }, s: { options: { retryWrites: true } } },
      };
      Object.defineProperty(mongoose.connection, 'getClient', {
        value: () => mmapClient,
        configurable: true,
      });
      mongoose.startSession = async () => ({
        async withTransaction(fn) {
          return fn();
        },
        async endSession() {},
      });
      let attempts = 0;
      const outSelfHeal = await runInMongoTransaction(async (sess) => {
        attempts += 1;
        if (mmapClient.s.options.retryWrites !== false) {
          throw retryWritesErr;
        }
        return { attempts, sess, retryWrites: mmapClient.s.options.retryWrites };
      });
      assert.equal(attempts, 2);
      assert.equal(outSelfHeal.sess, null);
      assert.equal(outSelfHeal.retryWrites, false);
      assert.equal(mmapClient.options.retryWrites, false);
      assert.equal(mmapClient.topology.s.options.retryWrites, false);
    } finally {
      if (origGetClient) {
        Object.defineProperty(mongoose.connection, 'getClient', origGetClient);
      } else {
        delete mongoose.connection.getClient;
      }
    }

    // resolveMongoConnectOptions automatically sets retryWrites: false only for non-RS URIs without explicit setting
    assert.deepEqual(
      resolveMongoConnectOptions('mongodb://127.0.0.1:27017/dashboardthangtinhoc', {}),
      { retryWrites: false },
    );
    assert.deepEqual(
      resolveMongoConnectOptions('mongodb://127.0.0.1:27017/dashboardthangtinhoc?replicaSet=rs0', {}),
      {},
    );
    assert.deepEqual(
      resolveMongoConnectOptions('mongodb+srv://cluster.example.mongodb.net/db', {}),
      {},
    );
    assert.deepEqual(
      resolveMongoConnectOptions('mongodb://127.0.0.1:27017/db?retryWrites=true', {}),
      {},
    );
    assert.deepEqual(
      resolveMongoConnectOptions('mongodb://127.0.0.1:27017/db?replicaSet=rs0', { MONGO_RETRY_WRITES: 'false' }),
      { retryWrites: false },
    );
  } finally {
    if (origReady) Object.defineProperty(mongoose.connection, 'readyState', origReady);
    mongoose.startSession = origStartSession;
  }
});

test('P2 HIGH-03 & MED-03: overdueNotifiedAt độc lập với reminderSent, scanOverdueAndExpiredAttendance, và chặn xác nhận quá 1h', async () => {
  assert.ok(Schedule.schema.path('overdueNotifiedAt'));
  assert.ok(Schedule.schema.path('confirmExpiredNotifiedAt'));

  const origNotifFindOne = Notification.findOne;
  const origNotifCreate = Notification.create;
  const origSchFind = Schedule.find;
  const origSchUpdateOne = Schedule.updateOne;
  const origSchFindOneAndUpdate = Schedule.findOneAndUpdate;
  const origSchFindById = Schedule.findById;

  const updates = [];
  const notifSvc = require('../../services/NotificationService');
  const origNotifyAdmins = notifSvc.notifyAdmins;

  try {
    Notification.findOne = () => chainableQuery(null);
    Notification.create = async (d) => d;
    notifSvc.notifyAdmins = async () => ({ ok: true });
    Schedule.updateOne = async (q, u) => {
      updates.push({ q, u });
      return { modifiedCount: 1 };
    };
    Schedule.findOneAndUpdate = () => chainableQuery({ _id: 'sch-exp', studentConfirmStatus: 'confirm_expired' });

    // Schedule has reminderSent: true (class start alert sent), overdueNotifiedAt: null -> MUST still notify overdue!
    const pastEnd = new Date(Date.now() - 120 * 60 * 1000);
    const pastStart = new Date(pastEnd.getTime() - 90 * 60 * 1000);
    const fmtTime = (d) => {
      const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
      return p;
    };
    const pastOverdueRow = {
      _id: new mongoose.Types.ObjectId(),
      status: 'scheduled',
      reminderSent: true,
      overdueNotifiedAt: null,
      studentConfirmStatus: 'none',
      date: pastStart,
      startTime: fmtTime(pastStart),
      endTime: fmtTime(pastEnd),
      studentName: 'HV Quá Hạn',
      teacherName: 'GV Test',
      course: 'Excel',
    };

    const expiredPendingRow = {
      _id: new mongoose.Types.ObjectId(),
      status: 'scheduled',
      studentConfirmStatus: 'pending',
      studentConfirmRequestedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      confirmExpiredNotifiedAt: null,
      date: pastStart,
      startTime: fmtTime(pastStart),
      endTime: fmtTime(pastEnd),
      studentName: 'HV Quá 1h',
      teacherName: 'GV Test',
      course: 'Word',
    };

    Schedule.find = () => chainableQuery([pastOverdueRow, expiredPendingRow]);

    const scanRes = await attendanceService.scanOverdueAndExpiredAttendance(null, { limit: 50 });
    assert.equal(scanRes.scanned, 2);
    assert.equal(scanRes.overdueNotified, 1);
    assert.equal(scanRes.confirmEscalated, 1);
    assert.ok(updates.some((u) => u.u.$set && u.u.$set.overdueNotifiedAt instanceof Date));
    assert.ok(!updates.some((u) => u.u.$set && Object.prototype.hasOwnProperty.call(u.u.$set, 'reminderSent')));

    // MED-03: Student tries to accept/dispute after 1h -> 409 ATTENDANCE_CONFIRM_EXPIRED
    await assert.rejects(
      () => attendanceService.respondStudentAttendanceConfirm({
        schedule: {
          _id: new mongoose.Types.ObjectId(),
          studentId: 'stu-1',
          status: 'scheduled',
          studentConfirmStatus: 'pending',
          studentConfirmRequestedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        },
        actor: { id: 'stu-1', role: 'student' },
        decision: 'accept',
      }),
      (err) => err.code === 'ATTENDANCE_CONFIRM_EXPIRED' && err.status === 409,
    );

    const serverSrc = read('server.js');
    assert.match(serverSrc, /scanOverdueAndExpiredAttendance/);
  } finally {
    Notification.findOne = origNotifFindOne;
    Notification.create = origNotifCreate;
    Schedule.find = origSchFind;
    Schedule.updateOne = origSchUpdateOne;
    Schedule.findOneAndUpdate = origSchFindOneAndUpdate;
    Schedule.findById = origSchFindById;
    notifSvc.notifyAdmins = origNotifyAdmins;
  }
});

test('P2 HIGH-12: Schedule vnDateKey hook, partial unique indexes, vnDayRange, Idempotency-Key & lock cancelled revival', async () => {
  assert.ok(Schedule.schema.path('vnDateKey'));
  assert.ok(Schedule.schema.path('idempotencyKey'));

  const indexes = Schedule.schema.indexes();
  assert.ok(
    indexes.some(([keys, opts]) => keys.studentId === 1 && keys.enrollmentId === 1 && keys.vnDateKey === 1 && keys.startTime === 1 && opts.unique === true),
    'Expected partial unique index on (studentId, enrollmentId, vnDateKey, startTime)',
  );
  assert.ok(
    indexes.some(([keys, opts]) => keys.idempotencyKey === 1 && opts.unique === true && opts.sparse === true),
    'Expected sparse unique index on idempotencyKey',
  );

  // pre('validate') sets vnDateKey in Asia/Ho_Chi_Minh (2026-11-30T18:00:00Z = 2026-12-01 in VN)
  const sampleDoc = new Schedule({
    teacherId: new mongoose.Types.ObjectId(),
    teacherName: 'GV A',
    studentName: 'HV B',
    date: new Date('2026-11-30T18:00:00Z'),
    startTime: '08:00',
    course: 'Tin học',
  });
  await sampleDoc.validate();
  assert.equal(sampleDoc.vnDateKey, '2026-12-01');

  const rVn = schedulingValidation.vnDayRange('2026-11-30T18:00:00Z');
  assert.equal(rVn.dateKey, '2026-12-01');
  assert.equal(rVn.start.toISOString(), '2026-11-30T17:00:00.000Z');

  // POST /schedules idempotencyKey returns existing without creating duplicate
  const postHandler = findRouteHandler(scheduleRoutes, 'post', '/');
  const origSchFindOne = Schedule.findOne;
  const origSchCreate = Schedule.create;
  try {
    Schedule.findOne = () => chainableQuery({ _id: 'sch-idem', idempotencyKey: 'idem-123' });
    let createCalled = false;
    Schedule.create = async () => { createCalled = true; };
    const reqIdem = {
      user: { id: 'admin', role: 'admin', name: 'Admin' },
      headers: { 'idempotency-key': 'idem-123' },
      body: {
        studentId: String(new mongoose.Types.ObjectId()),
        teacherId: String(new mongoose.Types.ObjectId()),
        date: '2026-12-10',
        startTime: '08:00',
      },
    };
    const resIdem = mockRes();
    await postHandler(reqIdem, resIdem);
    assert.equal(resIdem.statusCode, 200);
    assert.equal(resIdem.body.idempotent, true);
    assert.equal(createCalled, false);
  } finally {
    Schedule.findOne = origSchFindOne;
    Schedule.create = origSchCreate;
  }

  // PUT /schedules/:scheduleId blocks reviving cancelled schedule
  const putHandler = findRouteHandler(scheduleRoutes, 'put', '/:scheduleId');
  const origSchFindById = Schedule.findById;
  try {
    Schedule.findById = async () => ({
      _id: new mongoose.Types.ObjectId(),
      status: 'cancelled',
      teacherId: new mongoose.Types.ObjectId(),
      studentId: new mongoose.Types.ObjectId(),
      branchId: new mongoose.Types.ObjectId(),
    });
    const resRevive = mockRes();
    await putHandler(
      {
        params: { scheduleId: String(new mongoose.Types.ObjectId()) },
        body: { status: 'scheduled' },
        user: { id: 'admin', role: 'admin', name: 'Admin' },
      },
      resRevive,
    );
    assert.equal(resRevive.statusCode, 409);
    assert.equal(resRevive.body.code, 'CANCELLED_SCHEDULE_LOCKED');
  } finally {
    Schedule.findById = origSchFindById;
  }
});

test('P2 HIGH-05: purgeSideEffects bảo toàn buổi completed/paid & đóng segment; DELETE teacher/student soft-delete khi có lịch sử', async () => {
  assert.ok(Student.schema.path('deletedAt'));
  assert.ok(Teacher.schema.path('deletedAt'));

  const origSchDeleteMany = Schedule.deleteMany;
  const origSchUpdateMany = Schedule.updateMany;
  const origSchCount = Schedule.countDocuments;
  const origTxCount = Transaction.countDocuments;
  const origLedgerCount = LedgerEntry.countDocuments;
  const origMsgDelete = Message.deleteMany;
  const origStuUpdate = Student.updateMany;
  const origSegUpdate = TeacherAssignmentSegment.updateMany;
  const origConvVis = ConversationVisibility.updateMany;
  const origTeacherFindById = Teacher.findById;
  const origTeacherFindByIdAndUpdate = Teacher.findByIdAndUpdate;
  const origTeacherDelete = Teacher.findByIdAndDelete;

  const capturedDeletes = [];
  let capturedSegClose = null;
  let softDeletedTeacher = false;
  let hardDeletedTeacher = false;

  try {
    Schedule.deleteMany = async (q) => {
      capturedDeletes.push(q);
      return { deletedCount: 2 };
    };
    Schedule.updateMany = async () => ({ modifiedCount: 1 });
    Message.deleteMany = async () => ({ deletedCount: 0 });
    Student.updateMany = async () => ({ modifiedCount: 1 });
    ConversationVisibility.updateMany = async () => ({ modifiedCount: 0 });
    TeacherAssignmentSegment.updateMany = async (q, u) => {
      capturedSegClose = { q, u };
      return { modifiedCount: 1 };
    };

    const tid = String(new mongoose.Types.ObjectId());
    await userCascadeCleanup.purgeTeacherSideEffects(tid, { teacherName: 'GV Test' });
    assert.equal(capturedDeletes[0].status.$ne, 'completed');
    assert.equal(capturedDeletes[0].is_paid_to_teacher.$ne, true);
    assert.equal(capturedSegClose.q.teacherId, tid);
    assert.equal(capturedSegClose.q.endedAt, null);

    // DELETE /api/teachers/:id with financial/attendance history -> soft-delete
    const delTeacher = findRouteHandler(teacherRoutes, 'delete', '/:id');
    Teacher.findById = async () => ({ _id: tid, name: 'GV History', status: 'active', branchId: null });
    Schedule.countDocuments = async () => 2;
    Transaction.countDocuments = async () => 1;
    LedgerEntry.countDocuments = async () => 1;
    Teacher.findByIdAndUpdate = async () => {
      softDeletedTeacher = true;
      return { _id: tid };
    };
    Teacher.findByIdAndDelete = async () => {
      hardDeletedTeacher = true;
    };
    AuditLog.create = async (d) => d;

    const delRes = mockRes();
    await delTeacher(
      { params: { id: tid }, user: { id: 'admin', role: 'admin' }, app: { get: () => null } },
      delRes,
    );
    assert.equal(delRes.statusCode, 200);
    assert.equal(delRes.body.softDeleted, true);
    assert.equal(softDeletedTeacher, true);
    assert.equal(hardDeletedTeacher, false);
  } finally {
    Schedule.deleteMany = origSchDeleteMany;
    Schedule.updateMany = origSchUpdateMany;
    Schedule.countDocuments = origSchCount;
    Transaction.countDocuments = origTxCount;
    LedgerEntry.countDocuments = origLedgerCount;
    Message.deleteMany = origMsgDelete;
    Student.updateMany = origStuUpdate;
    ConversationVisibility.updateMany = origConvVis;
    TeacherAssignmentSegment.updateMany = origSegUpdate;
    Teacher.findById = origTeacherFindById;
    Teacher.findByIdAndUpdate = origTeacherFindByIdAndUpdate;
    Teacher.findByIdAndDelete = origTeacherDelete;
  }
});

test('P2 MED-09/LOW-05/MED-06/HIGH-02 & Reconcile Dry-Run Guard', async () => {
  // MED-09: GET /students/:id/full-detail is read-only (does NOT call student.save())
  const fullDetailHandler = findRouteHandler(studentRoutes, 'get', '/:id/full-detail');
  const sid = new mongoose.Types.ObjectId();
  let studentSaveCalled = false;
  const origStuFindById = Student.findById;
  const origSchFind = Schedule.find;
  const origSchAggregate = Schedule.aggregate;
  const origInvFind = Invoice.find;
  const origLedgerFind = LedgerEntry.find;
  const origExamFind = ExamResult.find;
  const origCourseFindOne = Course.findOne;
  const origCourseFind = Course.find;

  try {
    const fakeDoc = {
      _id: sid,
      name: 'HV ReadOnly',
      course: 'Excel',
      enrollments: [{ courseName: 'Excel', status: 'active', totalSessions: 12, completedSessions: 0 }],
      toObject() {
        return {
          _id: sid,
          name: 'HV ReadOnly',
          course: 'Excel',
          enrollments: [{ courseName: 'Excel', status: 'active', totalSessions: 12, completedSessions: 0 }],
        };
      },
      async save() {
        studentSaveCalled = true;
      },
    };
    Student.findById = () => chainableQuery(fakeDoc);
    Schedule.find = () => chainableQuery([]);
    Schedule.aggregate = async () => [];
    Invoice.find = () => chainableQuery([]);
    LedgerEntry.find = () => chainableQuery([]);
    ExamResult.find = () => chainableQuery([]);
    Course.findOne = () => chainableQuery(null);
    Course.find = () => chainableQuery([]);

    const resFd = mockRes();
    await fullDetailHandler(
      { params: { id: String(sid) }, user: { id: 'admin', role: 'admin' } },
      resFd,
    );
    assert.equal(resFd.statusCode, 200);
    assert.equal(studentSaveCalled, false);
  } finally {
    Student.findById = origStuFindById;
    Schedule.find = origSchFind;
    Schedule.aggregate = origSchAggregate;
    Invoice.find = origInvFind;
    LedgerEntry.find = origLedgerFind;
    ExamResult.find = origExamFind;
    Course.findOne = origCourseFindOne;
    Course.find = origCourseFind;
  }

  // LOW-05: pendingTeacherPaymentSessions uses $ne: true in routes/studentRoutes.js
  const stuSrc = read('routes/studentRoutes.js');
  assert.match(stuSrc, /\$ne:\s*\['\$is_paid_to_teacher',\s*true\]/);

  // MED-06: Employee & PayrollLog branchId String setter + PayrollLog partial unique index
  const emp = new Employee({ name: 'NV', branchId: new mongoose.Types.ObjectId('69ef38930000000000000001') });
  assert.equal(typeof emp.branchId, 'string');
  assert.equal(emp.branchId, '69ef38930000000000000001');
  assert.ok(PayrollLog.schema.path('status'));
  const plIndexes = PayrollLog.schema.indexes();
  assert.ok(
    plIndexes.some(([keys, opts]) => keys.employeeId === 1 && keys.monthLabel === 1 && opts.unique === true),
    'Expected partial unique index on PayrollLog(employeeId, monthLabel)',
  );

  // HIGH-02: systemLogger covers /api/schedules
  const logCompleted = describeAction('PUT', '/api/schedules/123', { status: 'completed' }, { success: true, data: { studentName: 'An', course: 'Excel' } });
  assert.equal(logCompleted.action, 'ĐIỂM DANH BUỔI HỌC');
  assert.equal(isVisibleSystemLogAction(logCompleted.action), true);
  const logCancelled = describeAction('PATCH', '/api/schedules/123/cancel', {}, { success: true, data: { studentName: 'An', course: 'Excel' } });
  assert.equal(logCancelled.action, 'HỦY LỊCH HỌC');
  assert.equal(isVisibleSystemLogAction(logCancelled.action), true);

  // Dry-run CLI guard refuses --apply without --confirm-backup
  assert.deepEqual(parseCliFlags([]).dryRun, true);
  assert.throws(() => parseCliFlags(['--apply']), /BACKUP_CONFIRMATION_REQUIRED|--confirm-backup/);
  assert.equal(parseCliFlags(['--apply', '--confirm-backup']).apply, true);

  // Dry-run report aggregates anomalies with mocked models
  const fakeModels = {
    LedgerEntry: { find: () => chainableQuery([]) },
    Schedule: { find: () => chainableQuery([]) },
    TeacherAssignmentSegment: { find: () => chainableQuery([{ _id: 'seg1', studentId: 's1', enrollmentId: 'e1' }, { _id: 'seg2', studentId: 's1', enrollmentId: 'e1' }]) },
    Invoice: { find: () => chainableQuery([]) },
    Transaction: { find: () => chainableQuery([{ _id: 'tx-phantom', teacherId: 't-phantom', teacherName: 'GV X', amount: 450000, paymentSessionIds: [] }]) },
    Student: { find: () => chainableQuery([]) },
    Teacher: { find: () => chainableQuery([]) },
  };
  const report = await buildReconciliationReport(fakeModels);
  assert.equal(report.summary.duplicateOpenSegments, 1);
  assert.equal(report.summary.phantomCandidateTransactions, 1);
  assert.equal(report.details.phantomCandidateTransactions[0].manualReviewOnly, true);
});
