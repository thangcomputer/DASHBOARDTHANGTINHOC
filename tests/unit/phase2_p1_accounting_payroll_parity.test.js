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

const LedgerEntry = require('../../models/LedgerEntry');
const Invoice = require('../../models/Invoice');
const Schedule = require('../../models/Schedule');
const Teacher = require('../../models/Teacher');
const Student = require('../../models/Student');
const Transaction = require('../../models/Transaction');
const ExamResult = require('../../models/ExamResult');
const Employee = require('../../models/Employee');
const PayrollLog = require('../../models/PayrollLog');
const Evaluation = require('../../models/Evaluation');
const ScheduleHistory = require('../../models/ScheduleHistory');
const AuditLog = require('../../models/AuditLog');
const Branch = require('../../models/Branch');

const ledgerService = require('../../services/ledgerService');
const revenueAggregate = require('../../services/revenueAggregate');
const biService = require('../../services/biService');
const { completeScheduleAttendance } = require('../../services/attendanceService');
const teacherPayrollSummaryService = require('../../services/teacherPayrollSummaryService');
const teacherStarBonus = require('../../services/teacherStarBonus');

const employeeRoutes = require('../../routes/employeeRoutes');
const studentRoutes = require('../../routes/studentRoutes');
const teacherRoutes = require('../../routes/teacherRoutes');
const transactionRoutes = require('../../routes/transactionRoutes');
const cache = require('../../utils/cache');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function mockRes() {
  const out = {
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
  return out;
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
    lean: async () => val,
    then(resolve, reject) {
      return Promise.resolve(val).then(resolve, reject);
    },
  };
  return q;
}

test('P1 CRIT-12/HIGH-07/08: Ledger classification tách DewSkill vs Center, discount/adjustment & issued non-credit invoices', async () => {
  assert.ok(LedgerEntry.schema.path('ecosystem'));
  assert.ok(LedgerEntry.schema.path('businessLine'));
  assert.ok(LedgerEntry.schema.path('isSimulated'));

  assert.equal(ledgerService.inferLedgerClassification({ source: 'video_course' }).ecosystem, 'dewskill');
  assert.equal(ledgerService.inferLedgerClassification({ source: 'daily_practice_xp' }).businessLine, 'xp_pack');
  assert.equal(ledgerService.inferLedgerClassification({ source: 'mobile_iap' }).ecosystem, 'dewskill');
  assert.equal(ledgerService.inferLedgerClassification({ source: 'student_pay' }).ecosystem, 'center');
  assert.equal(ledgerService.inferLedgerClassification({ source: 'hr_salary' }).businessLine, 'hr_salary');

  const capturedPipelines = [];
  const origAggregate = LedgerEntry.aggregate;
  const origInvoiceAggregate = Invoice.aggregate;
  LedgerEntry.aggregate = async (pipeline) => {
    capturedPipelines.push(pipeline);
    return [
      { _id: { type: 'payment', direction: 'credit' }, total: 1000000, count: 1 },
      { _id: { type: 'refund', direction: 'debit' }, total: 200000, count: 1 },
      { _id: { type: 'discount', direction: 'debit' }, total: 50000, count: 1 },
      { _id: { type: 'coupon', direction: 'debit' }, total: 25000, count: 1 },
      { _id: { type: 'adjustment', direction: 'credit' }, total: 100000, count: 1 },
      { _id: { type: 'adjustment', direction: 'debit' }, total: 30000, count: 1 },
    ];
  };
  Invoice.aggregate = async (pipeline) => {
    capturedPipelines.push(pipeline);
    return [{ _id: null, total: 800000, count: 1 }];
  };

  try {
    const rev = await ledgerService.sumFinancialRevenue({ ecosystem: 'center' });
    // 1000k - 50k - 25k - 200k + (100k - 30k) = 795k
    assert.equal(rev.payments, 1000000);
    assert.equal(rev.discounts, 75000);
    assert.equal(rev.adjustments, 70000);
    assert.equal(rev.refunds, 200000);
    assert.equal(rev.net, 795000);

    const ledgerMatch = capturedPipelines[0][0].$match;
    assert.ok(JSON.stringify(ledgerMatch).includes('"isSimulated":true'));
    assert.ok(ledgerMatch.$and?.some((c) => JSON.stringify(c).includes('center')));

    const rec = await ledgerService.reconciliationReport();
    assert.equal(rec.invoices.total, 800000);
    assert.equal(rec.invoices.count, 1);
    const invMatch = capturedPipelines.find((p) => p[0]?.$match?.status === 'issued')?.[0]?.$match;
    assert.ok(invMatch);
    assert.equal(invMatch.docType.$ne, 'credit');
  } finally {
    LedgerEntry.aggregate = origAggregate;
    Invoice.aggregate = origInvoiceAggregate;
  }

  const invoiceSrc = read('routes/invoiceRoutes.js');
  assert.match(invoiceSrc, /status:\s*'issued'[\s\S]*docType:\s*\{\s*\$ne:\s*'credit'\s*\}/);
});

test('P1 CRIT-10: 5 money flows đều ghi Ledger hoặc bảo vệ import có học phí', () => {
  const videoSrc = read('services/videoCoursePurchaseService.js');
  assert.match(videoSrc, /settlePayment/);
  assert.match(videoSrc, /ecosystem:\s*'dewskill'/);

  const dpSrc = read('services/dailyPracticeService.js');
  assert.match(dpSrc, /isSimulated:\s*true/);
  assert.match(dpSrc, /ecosystem:\s*'dewskill'/);

  const mobSrc = read('services/mobileBillingService.js');
  assert.match(mobSrc, /settlePayment/);
  assert.match(mobSrc, /postRefund/);

  const stuSrc = read('routes/studentRoutes.js');
  assert.match(stuSrc, /student_import_paid/);
  assert.match(stuSrc, /MANAGE_FINANCE/);
});

test('P1 CRIT-10/MED-06: HR payroll normalize branch filter, chặn chi trùng tháng (409) & rollback PayrollLog khi Ledger lỗi', async () => {
  const payHandler = findRouteHandler(employeeRoutes, 'post', '/:id/pay');
  const empId = new mongoose.Types.ObjectId();
  const branchId = new mongoose.Types.ObjectId();

  const origFindById = Employee.findById;
  const origFindOneLog = PayrollLog.findOne;
  const origCreateLog = PayrollLog.create;
  const origDeleteLog = PayrollLog.findByIdAndDelete;
  const origCreateLedger = LedgerEntry.create;
  const origDelPrefix = cache.delByPrefix;

  try {
    Employee.findById = async () => ({
      _id: empId,
      name: 'NV Test',
      position: 'Kế toán',
      branchId,
      branchCode: 'CN1',
    });

    // Case 1: duplicate month returns 409
    PayrollLog.findOne = () => chainableQuery({ _id: new mongoose.Types.ObjectId(), monthLabel: '2026-12' });
    const reqDup = {
      params: { id: String(empId) },
      body: { amount: 5000000, monthLabel: '2026-12' },
      user: { _id: new mongoose.Types.ObjectId(), role: 'admin', adminRole: 'SUPER_ADMIN', name: 'Boss' },
    };
    const resDup = mockRes();
    await payHandler(reqDup, resDup);
    assert.equal(resDup.statusCode, 409);

    // Case 2: fail-closed rollback PayrollLog when postEntry fails + verify LedgerEntry payload enum
    PayrollLog.findOne = () => chainableQuery(null);
    const createdLogId = new mongoose.Types.ObjectId();
    PayrollLog.create = async (doc) => ({ ...doc, _id: createdLogId });
    let rolledBackId = null;
    PayrollLog.findByIdAndDelete = async (id) => {
      rolledBackId = String(id);
      return null;
    };
    let capturedLedgerPayload = null;
    LedgerEntry.create = async (payload) => {
      capturedLedgerPayload = payload;
      throw new Error('ledger simulated failure');
    };
    const reqFail = {
      params: { id: String(empId) },
      body: { amount: 5000000, monthLabel: '2026-11' },
      user: { _id: new mongoose.Types.ObjectId(), role: 'admin', adminRole: 'SUPER_ADMIN', name: 'Boss' },
    };
    const resFail = mockRes();
    await payHandler(reqFail, resFail);
    assert.equal(resFail.statusCode, 400);
    assert.equal(rolledBackId, String(createdLogId));
    assert.equal(capturedLedgerPayload.businessLine, 'hr_salary');
    assert.ok(LedgerEntry.schema.path('businessLine').enumValues.includes(capturedLedgerPayload.businessLine));
    assert.ok(capturedLedgerPayload.postedAt instanceof Date);
    assert.equal(capturedLedgerPayload.sourceRef, `payroll:${createdLogId}`);
    assert.match(capturedLedgerPayload.note, /NV Test/);
    assert.ok(cache.delByPrefix === origDelPrefix);
  } finally {
    Employee.findById = origFindById;
    PayrollLog.findOne = origFindOneLog;
    PayrollLog.create = origCreateLog;
    PayrollLog.findByIdAndDelete = origDeleteLog;
    LedgerEntry.create = origCreateLedger;
  }
});

test('P1 HIGH-09/13/MED-05: BI Overview tách DewSkill, fix studentsUnpaid & Transaction/ExamResult branch scope + chặn teacher ở /students/stats', async () => {
  // revenueAggregate excludes cancelled & refunded
  assert.equal(
    revenueAggregate.sumStudentPaidTuition({
      enrollments: [
        { paid: true, price: 3000000, status: 'active' },
        { paid: true, price: 2000000, status: 'cancelled' },
        { paid: true, price: 1500000, status: 'refunded' },
      ],
    }),
    3000000,
  );

  // /students/stats blocks teacher with 403 while retaining middleware string
  const statsHandler = findRouteHandler(studentRoutes, 'get', '/stats');
  const resTeacher = mockRes();
  await statsHandler({ user: { role: 'teacher', id: 't1' }, query: {} }, resTeacher);
  assert.equal(resTeacher.statusCode, 403);

  // biService.getOverview branch scoping & KPI formulas
  const origCacheWrap = cache.wrap;
  const origStudentCount = Student.countDocuments;
  const origStudentFind = Student.find;
  const origStudentAgg = Student.aggregate;
  const origTeacherCount = Teacher.countDocuments;
  const origScheduleCount = Schedule.countDocuments;
  const origTxCount = Transaction.countDocuments;
  const origExamCount = ExamResult.countDocuments;
  const origBranchFind = Branch.find;
  const origLedgerAgg = LedgerEntry.aggregate;

  const branchOid = new mongoose.Types.ObjectId();
  const capturedQueries = { tx: [], exam: [], studentCounts: [] };

  try {
    cache.wrap = async (_k, _ttl, fn) => fn();
    Student.countDocuments = async (q) => {
      capturedQueries.studentCounts.push(q);
      return q.paid ? 7 : 10;
    };
    Student.find = () => chainableQuery([{ _id: 'stu1' }, { _id: 'stu2' }]);
    Student.aggregate = async () => [];
    Teacher.countDocuments = async () => 2;
    Schedule.countDocuments = async () => 4;
    Transaction.countDocuments = async (q) => {
      capturedQueries.tx.push(q);
      return 1;
    };
    ExamResult.countDocuments = async (q) => {
      capturedQueries.exam.push(q);
      return 3;
    };
    Branch.find = () => chainableQuery([]);
    LedgerEntry.aggregate = async () => [];

    const overview = await biService.getOverview({
      period: '7d',
      branchFilter: { branchId: branchOid },
    });

    assert.equal(overview.kpis.studentsTotal, 10);
    assert.equal(overview.kpis.studentsPaid, 7);
    assert.equal(overview.kpis.studentsUnpaid, 3);
    assert.equal(capturedQueries.studentCounts[0].accountType.$ne, 'dewskill');
    assert.equal(capturedQueries.studentCounts[0].freePortal.$ne, true);
    assert.equal(String(capturedQueries.tx[0].branchId), String(branchOid));
    assert.deepEqual(capturedQueries.exam[0].studentId.$in, ['stu1', 'stu2']);
  } finally {
    cache.wrap = origCacheWrap;
    Student.countDocuments = origStudentCount;
    Student.find = origStudentFind;
    Student.aggregate = origStudentAgg;
    Teacher.countDocuments = origTeacherCount;
    Schedule.countDocuments = origScheduleCount;
    Transaction.countDocuments = origTxCount;
    ExamResult.countDocuments = origExamCount;
    Branch.find = origBranchFind;
    LedgerEntry.aggregate = origLedgerAgg;
  }
});

test('P1 HIGH-02/06: Attendance snapshot lương + provenance + PUT teacher salary requires MANAGE_FINANCE', async () => {
  assert.ok(Schedule.schema.path('salaryRateSnapshot'));
  assert.ok(Schedule.schema.path('attendedBy'));
  assert.ok(Schedule.schema.path('attendedAt'));
  assert.ok(Schedule.schema.path('attendanceMethod'));
  assert.ok(Teacher.schema.path('salaryHistory'));

  const schId = new mongoose.Types.ObjectId();
  const teacherId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();

  const origTeacherFindById = Teacher.findById;
  const origSchFindOneAndUpdate = Schedule.findOneAndUpdate;
  const origSchUpdateOne = Schedule.updateOne;
  const origStuFindById = Student.findById;
  const origHistCreate = ScheduleHistory.create;
  const origAuditCreate = AuditLog.create;

  let capturedSetDoc = null;
  let capturedHist = null;
  let capturedAudit = null;

  try {
    Teacher.findById = () => chainableQuery({ _id: teacherId, baseSalaryPerSession: 175000, name: 'GV Snapshot' });
    Schedule.findOneAndUpdate = (_filter, update) => {
      capturedSetDoc = update.$set;
      return {
        populate: async () => ({
          _id: schId,
          teacherId: { _id: teacherId, name: 'GV Snapshot' },
          studentId: { _id: studentId, name: 'HV Test', totalSessions: 12 },
          course: 'Tin hoc VP',
          date: new Date('2026-12-01T02:00:00Z'),
          status: 'completed',
          studentConfirmStatus: 'accepted',
          salaryRateSnapshot: update.$set.salaryRateSnapshot,
        }),
      };
    };
    Schedule.updateOne = async () => ({ modifiedCount: 1 });
    Student.findById = () => chainableQuery(null);
    ScheduleHistory.create = async (doc) => {
      capturedHist = doc;
      return doc;
    };
    AuditLog.create = async (doc) => {
      capturedAudit = doc;
      return doc;
    };

    const res = await completeScheduleAttendance({
      schedule: {
        _id: schId,
        teacherId,
        studentId,
        course: 'Tin hoc VP',
        status: 'scheduled',
        studentConfirmStatus: 'pending',
        date: new Date('2026-12-01T02:00:00Z'),
        startTime: '08:00',
        endTime: '09:30',
      },
      actor: { id: String(teacherId), role: 'teacher', name: 'GV Snapshot' },
      attendanceMethod: 'teacher',
      forceFinalizeConfirm: true,
    });

    assert.equal(capturedSetDoc.salaryRateSnapshot, 175000);
    assert.equal(capturedSetDoc.attendedBy, 'GV Snapshot');
    assert.equal(capturedSetDoc.attendanceMethod, 'student_confirm');
    assert.ok(capturedSetDoc.attendedAt instanceof Date);
    assert.equal(res.schedule.salaryRateSnapshot, 175000);
    assert.equal(capturedHist.action, 'COMPLETED');
    assert.equal(capturedAudit.action, 'attendance.completed');

    // Non-finance staff cannot edit baseSalaryPerSession on PUT /api/teachers/:id
    const putTeacher = findRouteHandler(teacherRoutes, 'put', '/:id');
    Teacher.findById = () => chainableQuery({
      _id: 'staff-training',
      adminRole: 'STAFF',
      permissions: ['manage_teachers'],
    });
    const resForbidden = mockRes();
    await putTeacher(
      {
        params: { id: String(teacherId) },
        body: { baseSalaryPerSession: 999999 },
        user: { id: 'staff-training', role: 'staff' },
      },
      resForbidden,
    );
    assert.equal(resForbidden.statusCode, 403);
  } finally {
    Teacher.findById = origTeacherFindById;
    Schedule.findOneAndUpdate = origSchFindOneAndUpdate;
    Schedule.updateOne = origSchUpdateOne;
    Student.findById = origStuFindById;
    ScheduleHistory.create = origHistCreate;
    AuditLog.create = origAuditCreate;
  }
});

test('P1 HIGH-10: Unified TeacherPayrollSummaryService + VN StarBonus + /transactions/calculate unpaid snapshot', async () => {
  const teacher = { _id: new mongoose.Types.ObjectId(), baseSalaryPerSession: 200000, customStarBonusAmount: 250000, starBonusPaidMonths: [] };

  assert.equal(teacherPayrollSummaryService.resolveSessionRate({ salaryRateSnapshot: 140000 }, teacher), 140000);
  assert.equal(teacherPayrollSummaryService.resolveSessionRate({ salaryRateSnapshot: null }, teacher), 200000);

  const origSchCount = Schedule.countDocuments;
  const origSchFind = Schedule.find;
  const origTxFind = Transaction.find;
  const origEvalFind = Evaluation.find;
  const origEvalAgg = Evaluation.aggregate;
  const origEvalFindOne = Evaluation.findOne;
  const origTeacherFindById = Teacher.findById;

  try {
    Schedule.countDocuments = async () => 5;
    Schedule.find = () => chainableQuery([
      { _id: 's1', salaryRateSnapshot: 150000, date: new Date('2026-12-01T02:00:00Z') },
      { _id: 's2', salaryRateSnapshot: null, date: new Date('2026-12-02T02:00:00Z') },
    ]);
    Transaction.find = () => chainableQuery([
      // 2026-11-30T18:00:00Z = 2026-12-01 01:00 VN -> tháng 12 ở VN!
      { amount: 300000, starBonusAmount: 0, confirmedAt: new Date('2026-11-30T18:00:00Z') },
      // 2026-11-30T16:00:00Z = 2026-11-30 23:00 VN -> tháng 11 ở VN!
      { amount: 400000, starBonusAmount: 200000, confirmedAt: new Date('2026-11-30T16:00:00Z') },
    ]);
    Evaluation.find = () => chainableQuery([]);
    Evaluation.aggregate = async () => [];
    Evaluation.findOne = () => chainableQuery(null);

    const summary = await teacherPayrollSummaryService.getTeacherFinanceSummary({
      teacher,
      month: '2026-12',
    });
    assert.equal(summary.unpaidAmount, 350000);
    assert.equal(summary.pendingSessionsCount, 2);
    assert.equal(summary.paidAmount, 700000);
    assert.equal(summary.monthlyIncome, 300000);
    assert.equal(summary.starBonusPaidTotal, 200000);

    // StarBonus VN month boundary check
    const range = await (async () => {
      let capturedMatch = null;
      Evaluation.aggregate = async (p) => {
        capturedMatch = p[0].$match;
        return [{ n: 5 }];
      };
      const n = await teacherStarBonus.countFiveStarStudentsInMonth(teacher._id, 2026, 12);
      assert.equal(n, 5);
      return capturedMatch.createdAt;
    })();
    assert.equal(range.$gte.toISOString(), '2026-11-30T17:00:00.000Z');
    assert.equal(range.$lt.toISOString(), '2026-12-31T17:00:00.000Z');

    // POST /api/transactions/calculate calculates ONLY unpaid eligible sessions with snapshot rate & VN month
    const calcHandler = findRouteHandler(transactionRoutes, 'post', '/calculate');
    Teacher.findById = async () => ({ ...teacher, name: 'GV Calc', branchId: null, bankAccount: {} });
    Schedule.find = () => chainableQuery([
      { salaryRateSnapshot: 150000, is_paid_to_teacher: false },
      { salaryRateSnapshot: 150000, is_paid_to_teacher: true },
    ]);
    const calcRes = mockRes();
    await calcHandler(
      {
        body: { teacherId: String(teacher._id), month: '2026-12' },
        user: { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN' },
      },
      calcRes,
    );
    assert.equal(calcRes.statusCode, 200);
    assert.equal(calcRes.body.data.completedSessions, 1);
    assert.equal(calcRes.body.data.totalSessionsInMonth, 2);
    assert.equal(calcRes.body.data.alreadyPaidSessionsCount, 1);
    assert.equal(calcRes.body.data.totalAmount, 150000);
  } finally {
    Schedule.countDocuments = origSchCount;
    Schedule.find = origSchFind;
    Transaction.find = origTxFind;
    Evaluation.find = origEvalFind;
    Evaluation.aggregate = origEvalAgg;
    Evaluation.findOne = origEvalFindOne;
    Teacher.findById = origTeacherFindById;
  }
});

test('P1 HIGH-10/LOW-04: Web & Mobile Teacher Finance UI parity checks', () => {
  const webUtil = read('client/src/utils/teacherFinance.js');
  assert.match(webUtil, /Asia\/Ho_Chi_Minh/);
  assert.match(webUtil, /toLowerCase\(\) === 'pending'/);

  const webDash = read('client/src/components/TeacherDashboard.jsx');
  assert.match(webDash, /status \|\| ''\)\.toLowerCase\(\) !== 'confirmed'/);
  assert.match(webDash, /Asia\/Ho_Chi_Minh/);

  const webFin = read('client/src/components/TeacherFinanceAndTraining.jsx');
  assert.match(webFin, /const isPendingTxStatus = \(status\) => String\(status \|\| ''\)\.toLowerCase\(\) === 'pending'/);
  assert.match(webFin, /getVnMonthKey/);
  assert.match(webFin, /salaryRateSnapshot/);

  const mobApi = read('thang-tin-hoc-mobile/src/services/teacherApi.ts');
  assert.match(mobApi, /vnMonthKeyMobile/);
  assert.match(mobApi, /status \|\| ''\)\.toLowerCase\(\) !== 'confirmed'/);
  assert.match(mobApi, /starBonusUnpaidAmount/);

  const mobScreen = read('thang-tin-hoc-mobile/src/screens/TeacherFinanceScreen.tsx');
  assert.match(mobScreen, /financeMonthSortKeyMobile/);
  assert.match(mobScreen, /getVnMonthKeyMobile/);
  assert.match(mobScreen, /salaryRateSnapshot/);
});
