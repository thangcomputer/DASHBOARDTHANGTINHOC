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

const Schedule = require('../../models/Schedule');
const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const Invoice = require('../../models/Invoice');
const LedgerEntry = require('../../models/LedgerEntry');
const Transaction = require('../../models/Transaction');
const AuditLog = require('../../models/AuditLog');
const Evaluation = require('../../models/Evaluation');
const Notification = require('../../models/Notification');
const TeacherPayrollStatement = require('../../models/TeacherPayrollStatement');
const { PAYROLL_STATUSES } = TeacherPayrollStatement;
const AttendanceMakeupRequest = require('../../models/AttendanceMakeupRequest');

const payrollService = require('../../services/teacherPayrollStatementService');
const { resolveAttendancePolicyFlags } = require('../../services/attendanceService');
const { buildFourWayReconciliation } = require('../../services/fourWayReconciliationService');

const payrollRoutes = require('../../routes/payrollRoutes');
const attendanceMakeupRoutes = require('../../routes/attendanceMakeupRoutes');
const financeRoutes = require('../../routes/financeRoutes');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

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

function withPatched(patches, fn) {
  const originals = patches.map(([obj, key]) => [obj, key, obj[key]]);
  for (const [obj, key, impl] of patches) {
    obj[key] = impl;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [obj, key, orig] of originals) {
        obj[key] = orig;
      }
    });
}

test('P4 HIGH-14 Schema Contracts: 8 payroll statuses + extended Schedule & Transaction fields', () => {
  assert.deepEqual(PAYROLL_STATUSES, [
    'draft',
    'pending_review',
    'approved',
    'partially_paid',
    'paid',
    'disputed',
    'adjusted',
    'locked',
  ]);

  for (const field of [
    'attendanceStatus',
    'sessionType',
    'originalTeacherId',
    'substituteTeacherId',
    'makeupForScheduleId',
    'countsForStudent',
    'countsForTeacherPayroll',
  ]) {
    assert.ok(Schedule.schema.path(field), `Schedule schema missing field ${field}`);
  }

  for (const field of ['payrollStatementId', 'approvedById', 'paidById', 'paymentMethod', 'proofUrl']) {
    assert.ok(Transaction.schema.path(field), `Transaction schema missing field ${field}`);
  }
});

test('P4 HIGH-14 Lifecycle: draft -> submit -> dispute -> adjust -> approve -> partial pay -> idempotent retry -> final pay -> lock', async () => {
  const teacherId = new mongoose.Types.ObjectId();
  const branchId = new mongoose.Types.ObjectId();
  const s1Id = new mongoose.Types.ObjectId();
  const s2Id = new mongoose.Types.ObjectId();
  const stuId = new mongoose.Types.ObjectId();

  const teacherDoc = {
    _id: teacherId,
    name: 'GV Minh',
    phone: '0901234567',
    branchId,
    branchCode: 'CS1',
    baseSalaryPerSession: 150000,
    ratePerSession: 150000,
    starHistory: [],
    bankAccount: { bankName: 'VCB', accountNumber: '123456' },
    async save() { return this; },
  };

  let storedStatement = null;
  let txCounter = 0;
  const createdTransactions = [];
  const ledgerSalaryCalls = [];
  const updatedScheduleCalls = [];
  const auditLogs = [];

  const attachSave = (doc) => {
    doc.save = async () => doc;
    return doc;
  };

  const findSessionDocs = () => ([
    {
      _id: s1Id,
      teacherId,
      studentId: stuId,
      studentName: 'HV A',
      course: 'Tin học văn phòng',
      date: new Date('2026-11-10T02:00:00Z'),
      startTime: '09:00',
      sessionPayAmount: 150000,
      status: 'completed',
      attendanceStatus: 'present',
      is_paid_to_teacher: false,
      countsForTeacherPayroll: true,
      studentConfirmStatus: 'accepted',
    },
    {
      _id: s2Id,
      teacherId,
      studentId: stuId,
      studentName: 'HV B',
      course: 'Excel nâng cao',
      date: new Date('2026-11-12T02:00:00Z'),
      startTime: '14:00',
      sessionPayAmount: 150000,
      status: 'completed',
      attendanceStatus: 'present',
      is_paid_to_teacher: false,
      countsForTeacherPayroll: true,
      studentConfirmStatus: 'accepted',
    },
  ]);

  await withPatched([
    [Teacher, 'findById', () => chainableQuery(teacherDoc)],
    [Teacher, 'findByIdAndUpdate', async () => teacherDoc],
    [Evaluation, 'find', () => chainableQuery([])],
    [Evaluation, 'findOne', () => chainableQuery(null)],
    [Evaluation, 'aggregate', async () => []],
    [Student, 'find', () => chainableQuery([])],
    [Student, 'findById', () => chainableQuery(null)],
    [Schedule, 'find', () => chainableQuery(findSessionDocs())],
    [Schedule, 'countDocuments', async () => 2],
    [Schedule, 'updateMany', async (q, u) => { updatedScheduleCalls.push({ q, u }); return { modifiedCount: 2 }; }],
    [TeacherPayrollStatement, 'findOne', async () => storedStatement],
    [TeacherPayrollStatement, 'create', async (payload) => {
      storedStatement = attachSave({
        _id: new mongoose.Types.ObjectId(),
        adjustments: [],
        payouts: [],
        statusHistory: [],
        ...payload,
      });
      return storedStatement;
    }],
    [TeacherPayrollStatement, 'findOneAndUpdate', async (_q, payload) => {
      const setData = payload.$set || payload;
      storedStatement = attachSave({
        _id: new mongoose.Types.ObjectId(),
        adjustments: [],
        payouts: [],
        statusHistory: [],
        ...setData,
      });
      return storedStatement;
    }],
    [TeacherPayrollStatement, 'findById', () => chainableQuery(storedStatement)],
    [Transaction, 'create', async (payload) => {
      const item = Array.isArray(payload) ? payload[0] : payload;
      txCounter += 1;
      const doc = { ...item, _id: new mongoose.Types.ObjectId(), createdAt: new Date() };
      createdTransactions.push(doc);
      return Array.isArray(payload) ? [doc] : doc;
    }],
    [Transaction, 'findById', () => chainableQuery(createdTransactions[createdTransactions.length - 1] || null)],
    [LedgerEntry, 'findOneAndUpdate', async (_q, update) => {
      const entry = { _id: new mongoose.Types.ObjectId(), ...(update.$setOnInsert || {}) };
      ledgerSalaryCalls.push(entry);
      return entry;
    }],
    [LedgerEntry, 'findOne', async () => null],
    [LedgerEntry, 'create', async (doc) => {
      const created = { _id: new mongoose.Types.ObjectId(), ...(Array.isArray(doc) ? doc[0] : doc) };
      ledgerSalaryCalls.push(created);
      return Array.isArray(doc) ? [created] : created;
    }],
    [AuditLog, 'create', async (doc) => {
      auditLogs.push(doc);
      return doc;
    }],
  ], async () => {
    const actor = { id: 'admin', role: 'admin', name: 'Super Admin' };

    // 1. Generate draft
    const draft = await payrollService.generatePayrollStatement({
      teacherId,
      month: '2026-11',
      actor,
    });
    assert.equal(draft.status, 'draft');
    assert.equal(draft.sessionsCount, 2);
    assert.equal(draft.calculatedAmount, 300000);
    assert.equal(draft.netPayableAmount, 300000);
    assert.equal(draft.remainingAmount, 300000);

    // 2. Submit -> pending_review
    const submitted = await payrollService.submitPayrollStatement({ statementId: draft._id, actor });
    assert.equal(submitted.status, 'pending_review');

    // 3. Dispute -> disputed
    const disputed = await payrollService.disputePayrollStatement({
      statementId: draft._id,
      actor: { id: String(teacherId), role: 'teacher', name: 'GV Minh' },
      reason: 'Thiếu phụ cấp hỗ trợ thiết bị',
    });
    assert.equal(disputed.status, 'disputed');

    // 4. Adjust +50,000 -> adjusted (net = 350,000)
    const adjusted = await payrollService.adjustPayrollStatement({
      statementId: draft._id,
      amount: 50000,
      reason: 'Bổ sung phụ cấp thiết bị',
      actor,
    });
    assert.equal(adjusted.status, 'adjusted');
    assert.equal(adjusted.adjustmentAmount, 50000);
    assert.equal(adjusted.netPayableAmount, 350000);
    assert.equal(adjusted.remainingAmount, 350000);

    // 5. Approve -> approved
    const approved = await payrollService.approvePayrollStatement({
      statementId: draft._id,
      actor,
      note: 'Đã kiểm tra',
    });
    assert.equal(approved.status, 'approved');
    assert.equal(approved.netPayableAmount, 350000);

    // 6. Partial payment 200,000 -> partially_paid
    const pay1 = await payrollService.payPayrollStatement({
      statementId: draft._id,
      amount: 200000,
      paymentMethod: 'bank_transfer',
      idempotencyKey: 'idem-part-1',
      actor,
    });
    assert.equal(pay1.idempotent, false);
    assert.equal(pay1.statement.status, 'partially_paid');
    assert.equal(pay1.statement.paidAmount, 200000);
    assert.equal(pay1.statement.remainingAmount, 150000);
    assert.equal(updatedScheduleCalls.length, 0);

    // 7. Idempotent retry with same key -> no duplicate transaction
    const retry1 = await payrollService.payPayrollStatement({
      statementId: draft._id,
      amount: 200000,
      idempotencyKey: 'idem-part-1',
      actor,
    });
    assert.equal(retry1.idempotent, true);
    assert.equal(txCounter, 1);

    // 8. Overpayment guard -> 409 PAYROLL_OVERPAYMENT
    await assert.rejects(
      () => payrollService.payPayrollStatement({
        statementId: draft._id,
        amount: 200000,
        idempotencyKey: 'idem-overpay',
        actor,
      }),
      (err) => err.status === 409 && err.code === 'PAYROLL_OVERPAYMENT',
    );

    // 9. Final payment 150,000 -> paid & schedules settled
    const pay2 = await payrollService.payPayrollStatement({
      statementId: draft._id,
      amount: 150000,
      paymentMethod: 'vietqr',
      idempotencyKey: 'idem-final-2',
      actor,
    });
    assert.equal(pay2.statement.status, 'paid');
    assert.equal(pay2.statement.paidAmount, 350000);
    assert.equal(pay2.statement.remainingAmount, 0);
    assert.equal(txCounter, 2);
    assert.equal(updatedScheduleCalls.length, 1);

    // 10. Lock period -> locked; further adjustment rejected 409
    const locked = await payrollService.lockPayrollStatement({
      statementId: draft._id,
      actor,
      reason: 'Chốt sổ cuối tháng',
    });
    assert.equal(locked.status, 'locked');

    await assert.rejects(
      () => payrollService.adjustPayrollStatement({
        statementId: draft._id,
        amount: 10000,
        reason: 'Thử sửa sau khóa',
        actor,
      }),
      (err) => err.status === 409 && err.code === 'PAYROLL_LOCKED',
    );

    assert.ok(auditLogs.length >= 4);
  });
});

test('P4 HIGH-01: resolveAttendancePolicyFlags + payroll excludes countsForTeacherPayroll=false', () => {
  assert.deepEqual(resolveAttendancePolicyFlags('absent_excused', 'regular'), {
    attendanceStatus: 'absent_excused',
    sessionType: 'regular',
    countsForStudent: false,
    countsForTeacherPayroll: false,
  });

  assert.deepEqual(resolveAttendancePolicyFlags('absent_unexcused', 'regular'), {
    attendanceStatus: 'absent_unexcused',
    sessionType: 'regular',
    countsForStudent: true,
    countsForTeacherPayroll: false,
  });

  for (const st of ['present', 'late', 'makeup', 'substitute']) {
    const out = resolveAttendancePolicyFlags(st, st === 'substitute' ? 'substitute' : 'regular');
    assert.equal(out.countsForStudent, true);
    assert.equal(out.countsForTeacherPayroll, true);
  }

  const payrollSummarySrc = read('services/teacherPayrollSummaryService.js');
  assert.match(payrollSummarySrc, /countsForTeacherPayroll:\s*\{\s*\$ne:\s*false\s*\}/);
});

test('P4 MED-04 & LOW-03: AttendanceMakeupRequest routes + GiaSuTinHoc24hClass populate fix', async () => {
  const teacherId = new mongoose.Types.ObjectId();
  const scheduleId = new mongoose.Types.ObjectId();
  const branchId = new mongoose.Types.ObjectId();
  const reqId = new mongoose.Types.ObjectId();

  const postHandler = findRouteHandler(attendanceMakeupRoutes, 'post', '/');
  const reviewHandler = findRouteHandler(attendanceMakeupRoutes, 'put', '/:id/review');

  // 1. Duplicate pending guard -> 409 MAKEUP_REQUEST_ALREADY_PENDING
  await withPatched([
    [Schedule, 'findById', () => chainableQuery({ _id: scheduleId, teacherId, branchId, status: 'scheduled' })],
    [AttendanceMakeupRequest, 'findOne', () => chainableQuery({ _id: reqId, scheduleId, status: 'pending' })],
  ], async () => {
    const res = mockRes();
    await postHandler(
      { user: { id: String(teacherId), role: 'teacher' }, body: { scheduleId: String(scheduleId), reason: 'Xin bù' } },
      res,
    );
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, 'MAKEUP_REQUEST_ALREADY_PENDING');
  });

  // 2. Teacher cannot review makeup requests (403)
  {
    const res = mockRes();
    await reviewHandler(
      { user: { id: String(teacherId), role: 'teacher' }, params: { id: String(reqId) }, body: { decision: 'approve' } },
      res,
    );
    assert.equal(res.statusCode, 403);
  }

  // 3. Admin reject writes AuditLog and marks request rejected
  const savedReq = {
    _id: reqId,
    scheduleId,
    teacherId,
    branchId,
    requestType: 'makeup',
    status: 'pending',
    async save() { return this; },
  };
  let audited = null;
  await withPatched([
    [AttendanceMakeupRequest, 'findById', async () => savedReq],
    [AuditLog, 'create', async (doc) => { audited = doc; return doc; }],
    [Notification, 'create', async (doc) => doc],
  ], async () => {
    const res = mockRes();
    await reviewHandler(
      {
        user: { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN', name: 'Admin' },
        params: { id: String(reqId) },
        body: { decision: 'reject', reviewNote: 'Học viên báo chưa học' },
      },
      res,
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.status, 'rejected');
    assert.equal(audited?.action, 'attendance_makeup.reviewed');
  });

  // 4. GiaSuTinHoc24hClass field mapping fix check
  const dewSrc = read('routes/giaSuTinHoc24hStudentRoutes.js');
  assert.match(dewSrc, /populate\(['"]classId['"],\s*['"]name code tier grade track isActive['"]\)/);
  assert.doesNotMatch(dewSrc, /populate\(['"]classId['"],\s*['"][^'"]*\btitle\b/);
});

test('P4 Four-way reconciliation service + GET /api/finance/reconciliation-4-way RBAC & anomalies', async () => {
  const teacherId = new mongoose.Types.ObjectId();
  const phantomTeacherId = new mongoose.Types.ObjectId();
  const s1Id = new mongoose.Types.ObjectId();
  const s2Id = new mongoose.Types.ObjectId();
  const phantomTxId = new mongoose.Types.ObjectId();
  const normalTxId = new mongoose.Types.ObjectId();

  const report = await withPatched([
    [Schedule, 'find', () => chainableQuery([
      {
        _id: s1Id,
        teacherId,
        teacherName: 'GV A',
        status: 'completed',
        studentConfirmStatus: 'accepted',
        countsForTeacherPayroll: true,
        is_paid_to_teacher: true,
        sessionPayAmount: 150000,
      },
      {
        _id: s2Id,
        teacherId,
        teacherName: 'GV A',
        status: 'completed',
        studentConfirmStatus: 'accepted',
        countsForTeacherPayroll: true,
        is_paid_to_teacher: false,
        sessionPayAmount: 150000,
      },
    ])],
    [Teacher, 'find', () => chainableQuery([
      { _id: teacherId, name: 'GV A', baseSalaryPerSession: 150000 },
      { _id: phantomTeacherId, name: 'GV Ao', baseSalaryPerSession: 150000 },
    ])],
    [TeacherPayrollStatement, 'find', () => chainableQuery([
      {
        teacherId,
        teacherName: 'GV A',
        calculatedAmount: 300000,
        approvedAmount: 300000,
        netPayableAmount: 300000,
        paidAmount: 150000,
        remainingAmount: 150000,
        status: 'partially_paid',
      },
    ])],
    [Transaction, 'find', () => chainableQuery([
      { _id: normalTxId, teacherId, amount: 150000, payrollStatementId: new mongoose.Types.ObjectId(), paymentSessionIds: [s1Id] },
      { _id: phantomTxId, teacherId: phantomTeacherId, teacherName: 'GV Ao', amount: 50000, payrollStatementId: null, paymentSessionIds: [] },
    ])],
    [Student, 'find', () => chainableQuery([{ _id: new mongoose.Types.ObjectId(), paid: true, paidAmount: 5000000, price: 5000000 }])],
    [Invoice, 'find', () => chainableQuery([{ _id: new mongoose.Types.ObjectId(), hocPhi: 4500000 }])],
    [LedgerEntry, 'aggregate', async (pipeline) => {
      const match = pipeline?.[0]?.$match || {};
      if (match.type === 'salary') {
        return [{ _id: 'teacher_salary', total: 200000, count: 2 }];
      }
      return [{ _id: 'payment', total: 4500000 }];
    }],
  ], async () => buildFourWayReconciliation({ month: '2026-11' }));

  assert.equal(report.sources.schedules.payableCount, 2);
  assert.equal(report.sources.schedules.earnedAmount, 300000);
  assert.equal(report.sources.payroll.transactionsPaidTotal, 200000);
  assert.equal(report.sources.payroll.phantomTxCount, 1);
  assert.equal(report.deltas.enrollmentVsInvoice, 500000);
  assert.equal(report.deltas.txPaidVsLedgerSalary, 0);
  assert.ok(report.anomalies.some((a) => a.type === 'ENROLLMENT_VS_INVOICE_MISMATCH'));
  assert.ok(report.anomalies.some((a) => a.type === 'PHANTOM_PAYOUT_CANDIDATE'));

  // Route RBAC & finance static invariant
  const reconHandler = findRouteHandler(financeRoutes, 'get', '/reconciliation-4-way');
  const staffRes = mockRes();
  await reconHandler({ user: { id: 'u1', role: 'staff', adminRole: 'ACCOUNTANT' }, query: {} }, staffRes);
  assert.equal(staffRes.statusCode, 403);

  const financeSrc = read('routes/financeRoutes.js');
  assert.doesNotMatch(financeSrc, /\bio\.emit\(/);
});

test('P3-P4 Web & Mobile Frontend Parity Contracts', () => {
  const hookSrc = read('client/src/components/admin/hooks/useAdminTeachers.jsx');
  for (const key of ['admin_finance_v2', 'finance_summary', 'finance_ledger', 'payroll_statements', 'reconciliation_4way']) {
    assert.ok(hookSrc.includes(key), `useAdminTeachers.jsx missing cache key ${key}`);
  }

  const revSrc = read('client/src/components/RevenueAnalyticsTab.jsx');
  assert.match(revSrc, /data\?\.timeSeries\s*\|\|\s*data\?\.timeline/);

  const schSrc = read('client/src/components/teacher/TeacherScheduleTab.jsx');
  assert.doesNotMatch(schSrc, /buildQuickAttendancePin/);
  assert.doesNotMatch(schSrc, /Điểm danh QR \/ Meet/);

  const apiSrc = read('client/src/services/api.js');
  for (const symbol of ['reconciliation4Way:', 'export const payrollAPI', 'export const attendanceMakeupAPI', 'payroll: payrollAPI']) {
    assert.ok(apiSrc.includes(symbol), `api.js missing ${symbol}`);
  }

  const makeupModalSrc = read('client/src/components/teacher/AttendanceMakeupRequestModal.jsx');
  assert.match(makeupModalSrc, /attendanceMakeupAPI\.create/);

  const adminFinSrc = read('client/src/components/admin/tabs/AdminFinanceTab.jsx');
  assert.match(adminFinSrc, /AdminPayrollReconciliationPanel/);

  const mobileTypesSrc = read('thang-tin-hoc-mobile/src/types/index.ts');
  assert.match(mobileTypesSrc, /attendanceConfirmRequestedAt/);

  const mobileMockSrc = read('thang-tin-hoc-mobile/src/services/mockService.ts');
  assert.match(mobileMockSrc, /attendanceConfirmRequestedAt/);

  const mobileScreenSrc = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.match(mobileScreenSrc, /attendanceConfirmRequestedAt/);
  assert.match(mobileScreenSrc, /\/attendance-makeup-requests/);

  const mobileSocketSrc = read('thang-tin-hoc-mobile/src/services/socketService.ts');
  assert.match(mobileSocketSrc, /case SOCKET_EVENTS\.STUDENT_CHANGED:/);
  assert.match(mobileSocketSrc, /student:assigned/);
});
