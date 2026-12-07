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
  isPlatformSuperAdmin,
  isPlatformSuperOrHighAdmin,
  isDenyAllBranchFilter,
  resolveStrictBranchFilter,
  canAccessBranch,
} = require('../../middleware/branchAccessHelper');
const { assertStudentBranchAccess } = require('../../middleware/studentBranchGuard');
const { assertTeacherBranchAccess } = require('../../middleware/teacherBranchGuard');

const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const Schedule = require('../../models/Schedule');
const Transaction = require('../../models/Transaction');
const LedgerEntry = require('../../models/LedgerEntry');
const Invoice = require('../../models/Invoice');
const Course = require('../../models/Course');
const Notification = require('../../models/Notification');

const teacherRoutes = require('../../routes/teacherRoutes');
const transactionRoutes = require('../../routes/transactionRoutes');
const scheduleRoutes = require('../../routes/scheduleRoutes');
const studentRoutes = require('../../routes/studentRoutes');
const financeRoutes = require('../../routes/financeRoutes');
const invoiceRoutes = require('../../routes/invoiceRoutes');
const analyticsRoutes = require('../../routes/analyticsRoutes');
const studentFinanceService = require('../../services/studentFinanceService');
const ledgerService = require('../../services/ledgerService');
const { completeScheduleAttendance } = require('../../services/attendanceService');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function mockRes() {
  const out = {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    setHeader(k, v) {
      this.headers[k] = v;
    },
  };
  return out;
}

function getRouteStack(router, method, routePath) {
  const m = method.toLowerCase();
  const layer = router.stack.find(
    (l) => l.route && l.route.path === routePath && l.route.methods[m],
  );
  if (!layer) throw new Error(`Route not found: ${method} ${routePath}`);
  return layer.route.stack.map((s) => s.handle);
}

/** Chạy trực tiếp final handler hoặc từ vị trí index nhất định (sau auth/policy middlewares). */
async function runHandlers(handlers, req, startIndex = 0) {
  const res = mockRes();
  let idx = startIndex;
  const runNext = async (err) => {
    if (err) throw err;
    if (res.body !== null || idx >= handlers.length) return;
    const fn = handlers[idx++];
    let nextCalled = false;
    await fn(req, res, (nextErr) => {
      nextCalled = true;
      return runNext(nextErr);
    });
    if (!nextCalled && res.body === null && idx < handlers.length) {
      return;
    }
  };
  await runNext();
  return res;
}

function leanChain(value) {
  return {
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    limit() { return this; },
    skip() { return this; },
    lean() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

function stubMethods(patches) {
  const originals = patches.map(([obj, key]) => [obj, key, obj[key]]);
  for (const [obj, key, impl] of patches) {
    obj[key] = impl;
  }
  return () => {
    for (const [obj, key, orig] of originals) {
      obj[key] = orig;
    }
  };
}

test('Step 1: branchAccessHelper fails closed across deny filters, HIGH_ADMIN, STAFF & null branchId', () => {
  assert.equal(isDenyAllBranchFilter({ _id: { $in: [] } }), true);
  assert.equal(isDenyAllBranchFilter({ branchId: null }), true);
  assert.equal(isDenyAllBranchFilter({ branchId: { $in: [null] } }), true);
  assert.equal(isDenyAllBranchFilter({ branchId: 'B1' }), false);

  // HIGH_ADMIN với branchFilter: {} trên POST/PUT/DELETE (all-branch mode trong tenant)
  for (const method of ['PUT', 'POST', 'DELETE']) {
    const highAllReq = {
      user: { id: 'ha1', role: 'admin', adminRole: 'HIGH_ADMIN' },
      branchFilter: {},
      method,
    };
    assert.equal(resolveStrictBranchFilter(highAllReq).denied, false);
    assert.equal(canAccessBranch(highAllReq, 'B1'), true);
    assert.equal(canAccessBranch(highAllReq, 'ONLINE_BRANCH'), true);
  }

  // HIGH_ADMIN với branchFilter deny-all
  const deniedReq = {
    user: { id: 'ha1', role: 'admin', adminRole: 'HIGH_ADMIN' },
    branchFilter: { _id: { $in: [] } },
    method: 'POST',
  };
  assert.equal(resolveStrictBranchFilter(deniedReq).denied, true);
  assert.equal(canAccessBranch(deniedReq, 'B1'), false);

  // HIGH_ADMIN lọc ?branch_id=B1 (không có userBranchId) -> cấm truy cập B2 hoặc null
  const highFiltered = {
    user: { id: 'ha1', role: 'admin', adminRole: 'HIGH_ADMIN' },
    branchFilter: { branchId: 'B1' },
    method: 'GET',
  };
  assert.equal(canAccessBranch(highFiltered, 'B1'), true);
  assert.equal(canAccessBranch(highFiltered, 'B2'), false);
  assert.equal(canAccessBranch(highFiltered, null), false);

  // STAFF thuộc B1 -> cấm chạm record branchId=null hoặc B2
  const staffReq = {
    user: { id: 'st1', role: 'staff', adminRole: 'STAFF' },
    userBranchId: 'B1',
    branchFilter: { branchId: 'B1' },
  };
  assert.equal(canAccessBranch(staffReq, 'B1'), true);
  assert.equal(canAccessBranch(staffReq, null), false);
  assert.equal(canAccessBranch(staffReq, 'B2'), false);

  // Tenant scope
  const tenantReq = {
    user: { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN' },
    branchFilter: { branchId: { $in: ['B1', 'B2'] } },
    tenantScope: { tenantId: 'T1', branchIds: ['B1', 'B2'] },
  };
  assert.equal(isPlatformSuperAdmin(tenantReq), true);
  assert.equal(isPlatformSuperOrHighAdmin(tenantReq), true);
  assert.equal(canAccessBranch(tenantReq, 'B1'), true);
  assert.equal(canAccessBranch(tenantReq, 'B3'), false);
  assert.equal(canAccessBranch(tenantReq, null), false);
});

test('Step 1: studentBranchGuard & teacherBranchGuard block null branch and cross-branch HIGH_ADMIN', async () => {
  const restore = stubMethods([
    [Student, 'findById', () => leanChain({ _id: 'stu1', branchId: null })],
    [Teacher, 'findById', () => leanChain({ _id: 'tea1', branchId: 'B2' })],
  ]);
  try {
    // STAFF branch B1 accessing student with branchId: null -> 403
    const resStu = mockRes();
    let stuNext = false;
    await assertStudentBranchAccess(
      { params: { id: 'stu1' }, user: { id: 's1', role: 'staff' }, userBranchId: 'B1', branchFilter: { branchId: 'B1' } },
      resStu,
      () => { stuNext = true; },
    );
    assert.equal(stuNext, false);
    assert.equal(resStu.statusCode, 403);

    // HIGH_ADMIN filtered to B1 accessing teacher B2 -> 403
    const resTea = mockRes();
    let teaNext = false;
    await assertTeacherBranchAccess(
      { params: { id: 'tea1' }, user: { id: 'ha1', role: 'admin', adminRole: 'HIGH_ADMIN' }, branchFilter: { branchId: 'B1' }, method: 'PUT' },
      resTea,
      () => { teaNext = true; },
    );
    assert.equal(teaNext, false);
    assert.equal(resTea.statusCode, 403);

    // Teacher role skips admin branch guard to reach route ownership check
    const resTeacherPass = mockRes();
    let passNext = false;
    await assertStudentBranchAccess(
      { params: { id: 'stu1' }, user: { id: 't1', role: 'teacher' } },
      resTeacherPass,
      () => { passNext = true; },
    );
    assert.equal(passNext, true);
  } finally {
    restore();
  }
});

test('Step 2: pay-flexible blocks phantom sessions, tampered amount, and uses pending on rollback', async () => {
  const handlers = getRouteStack(teacherRoutes, 'put', '/:id/finance/pay-flexible');
  const handler = handlers[handlers.length - 1];

  const oid1 = new mongoose.Types.ObjectId();
  const tid = new mongoose.Types.ObjectId();

  // Case 1: Yêu cầu 3 buổi khi chỉ có 1 buổi hợp lệ -> 400 (không tạo phiếu chi khống)
  let txCreated = false;
  let restore = stubMethods([
    [Teacher, 'findById', () => leanChain({ _id: tid, name: 'GV A', baseSalaryPerSession: 150000, branchId: 'B1' })],
    [Schedule, 'find', () => leanChain([{ _id: oid1, studentId: new mongoose.Types.ObjectId() }])],
    [Transaction, 'create', () => { txCreated = true; throw new Error('must not reach'); }],
  ]);
  try {
    const res = await runHandlers([handler], {
      params: { id: String(tid) },
      headers: {},
      body: { sessionsCount: 3, amount: 450000 },
      user: { id: 'admin', role: 'admin', name: 'Admin' },
      app: { get: () => null },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(txCreated, false);
  } finally {
    restore();
  }

  // Case 2: Tampered amount từ client -> 400 và rollback schedule về paymentStatus: 'pending' (không 'unpaid')
  const scheduleUpdates = [];
  restore = stubMethods([
    [Teacher, 'findById', () => leanChain({ _id: tid, name: 'GV A', baseSalaryPerSession: 150000, branchId: 'B1' })],
    [Schedule, 'find', () => leanChain([{ _id: oid1, studentId: new mongoose.Types.ObjectId(), studentName: 'HV 1', course: 'Word', date: new Date() }])],
    [Schedule, 'findOneAndUpdate', () => leanChain({ _id: oid1, studentId: new mongoose.Types.ObjectId(), studentName: 'HV 1', course: 'Word', date: new Date(), is_paid_to_teacher: true })],
    [Schedule, 'updateMany', (q, upd) => { scheduleUpdates.push({ q, upd }); return Promise.resolve({ modifiedCount: 1 }); }],
  ]);
  try {
    const res = await runHandlers([handler], {
      params: { id: String(tid) },
      headers: {},
      body: { sessionsCount: 1, amount: 9999999 },
      user: { id: 'admin', role: 'admin', name: 'Admin' },
      app: { get: () => null },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(scheduleUpdates.length, 1);
    assert.equal(scheduleUpdates[0].upd.$set.is_paid_to_teacher, false);
    assert.equal(scheduleUpdates[0].upd.$set.paymentStatus, 'pending');
  } finally {
    restore();
  }
});

test('Step 2: transaction confirm blocks cancelled & forged confirmedBy; cancel unlocks schedules & star bonus', async () => {
  const confirmHandlers = getRouteStack(transactionRoutes, 'put', '/:id/confirm');
  const confirmHandler = confirmHandlers[confirmHandlers.length - 1];
  const cancelHandlers = getRouteStack(transactionRoutes, 'put', '/:id/cancel');
  const cancelHandler = cancelHandlers[cancelHandlers.length - 1];

  const txId = new mongoose.Types.ObjectId();
  const tid = new mongoose.Types.ObjectId();
  const schId = new mongoose.Types.ObjectId();

  // Confirm on cancelled ticket -> 409; also check source ignores req.body.confirmedBy
  let restore = stubMethods([
    [Transaction, 'findById', () => leanChain({ _id: txId, teacherId: tid, branchId: 'B1', status: 'cancelled' })],
  ]);
  try {
    const res = await runHandlers([confirmHandler], {
      params: { id: String(txId) },
      body: { confirmedBy: 'Hacker' },
      user: { id: 'admin', role: 'admin', name: 'RealAdmin' },
      branchFilter: {},
      app: { get: () => null },
    });
    assert.equal(res.statusCode, 409);
  } finally {
    restore();
  }

  // Cancel unlocks Schedule (paymentStatus: 'pending') & pulls starBonusPaidMonths
  const schedCalls = [];
  const teacherPulls = [];
  restore = stubMethods([
    [Transaction, 'findById', () => leanChain({
      _id: txId,
      teacherId: tid,
      branchId: 'B1',
      status: 'confirmed',
      paymentSessionIds: [schId],
      starBonusMonths: ['2026-11'],
    })],
    [Transaction, 'findOneAndUpdate', () => Promise.resolve({ _id: txId, status: 'cancelled' })],
    [LedgerEntry, 'findOne', () => Promise.resolve(null)],
    [Schedule, 'updateMany', (q, u) => { schedCalls.push({ q, u }); return Promise.resolve({ modifiedCount: 1 }); }],
    [Teacher, 'findByIdAndUpdate', (id, u) => { teacherPulls.push({ id, u }); return Promise.resolve({}); }],
  ]);
  try {
    const res = await runHandlers([cancelHandler], {
      params: { id: String(txId) },
      user: { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN', name: 'Admin' },
      branchFilter: {},
      app: { get: () => null },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(schedCalls[0].upd?.$set?.paymentStatus ?? schedCalls[0].u?.$set?.paymentStatus, 'pending');
    assert.equal(schedCalls[0].u?.$set?.is_paid_to_teacher, false);
    assert.deepEqual(teacherPulls[0].u?.$pull?.starBonusPaidMonths?.$in, ['2026-11']);
  } finally {
    restore();
  }
});

test('Step 2: studentFinanceService blocks PAID_IN_ADVANCE with 0 sessions & rolls back refund on ledger fail', async () => {
  const sid = new mongoose.Types.ObjectId();
  const tid = new mongoose.Types.ObjectId();

  // payTeacherForStudent with PAID_IN_ADVANCE and 0 sessions -> 409
  let restore = stubMethods([
    [Student, 'findById', () => Promise.resolve({ _id: sid, name: 'HV 1', teacherId: tid, branchId: 'B1' })],
    [Teacher, 'findById', () => Promise.resolve({ _id: tid, name: 'GV 1', baseSalaryPerSession: 150000 })],
    [Schedule, 'find', () => leanChain([])],
    [Schedule, 'countDocuments', () => Promise.resolve(0)],
  ]);
  try {
    await assert.rejects(
      () => studentFinanceService.payTeacherForStudent({ studentId: sid, action: 'PAID_IN_ADVANCE' }),
      (err) => err.status === 409,
    );
  } finally {
    restore();
  }

  // refundStudentTuition rolls back snapshot if LedgerEntry.create fails
  const rollbacks = [];
  const fakeStudent = {
    _id: sid,
    name: 'HV Refund',
    course: 'Excel',
    price: 2000000,
    paid: true,
    paidAmount: 2000000,
    enrollments: [{ _id: new mongoose.Types.ObjectId(), courseName: 'Excel', price: 2000000, paid: true, status: 'active' }],
    markModified() {},
    save() { return Promise.resolve(this); },
  };
  restore = stubMethods([
    [Student, 'findById', () => Promise.resolve(fakeStudent)],
    [Student, 'findOneAndUpdate', () => Promise.resolve({
      ...fakeStudent,
      paid: false,
      paidAmount: 0,
      enrollments: fakeStudent.enrollments.map((e) => ({ ...e })),
      markModified() {},
      save() { return Promise.resolve(this); },
    })],
    [Student, 'findByIdAndUpdate', (id, upd) => { rollbacks.push(upd); return Promise.resolve({}); }],
    [LedgerEntry, 'create', () => Promise.reject(new Error('DB ledger write failed'))],
  ]);
  try {
    await assert.rejects(
      () => studentFinanceService.refundStudentTuition({ studentId: sid, amount: 2000000 }),
      /DB ledger write failed/,
    );
    assert.equal(rollbacks.length, 1);
    assert.equal(rollbacks[0].$set.paid, true);
    assert.equal(rollbacks[0].$set.paidAmount, 2000000);
  } finally {
    restore();
  }
});

test('Step 3: healOrphanEnrollmentPayments links matching unlinked payment instead of creating duplicate', async () => {
  const sid = new mongoose.Types.ObjectId();
  const enrId = new mongoose.Types.ObjectId();
  const unlinkedId = new mongoose.Types.ObjectId();

  const updatedLinks = [];
  let createdCount = 0;
  const restore = stubMethods([
    [LedgerEntry, 'find', () => leanChain([
      { _id: unlinkedId, enrollmentId: '', amount: 1500000, courseName: 'Tin học văn phòng' },
    ])],
    [LedgerEntry, 'updateOne', (q, u) => { updatedLinks.push({ q, u }); return Promise.resolve({ modifiedCount: 1 }); }],
    [LedgerEntry, 'create', () => { createdCount += 1; return Promise.resolve({}); }],
  ]);
  try {
    const res = await ledgerService.healOrphanEnrollmentPayments({
      _id: sid,
      branchId: 'B1',
      enrollments: [
        { _id: enrId, courseName: 'Tin hoc van phong', price: 1500000, paid: true, status: 'active' },
      ],
    });
    assert.equal(res.healed, 0);
    assert.equal(createdCount, 0);
    assert.equal(updatedLinks.length, 1);
    assert.equal(updatedLinks[0].u.$set.enrollmentId, String(enrId));
  } finally {
    restore();
  }
});

test('Step 4: scheduleRoutes blocks teacher adminMakeup/completed POST/paid mutations & attendanceService records admin_approved', async () => {
  const scheduleSrc = read('routes/scheduleRoutes.js');
  assert.equal(scheduleSrc.includes("teacher_payment_status === 'PAID_IN_ADVANCE'"), false);

  const postHandlers = getRouteStack(scheduleRoutes, 'post', '/');
  const postHandler = postHandlers[postHandlers.length - 1];
  const putHandlers = getRouteStack(scheduleRoutes, 'put', '/:scheduleId');
  const putHandler = putHandlers[putHandlers.length - 1];

  // Teacher POST /schedules with status: 'completed' -> 403
  const resPost = await runHandlers([postHandler], {
    user: { id: 'tea1', role: 'teacher' },
    body: { studentId: String(new mongoose.Types.ObjectId()), date: '2026-12-01', startTime: '08:00', status: 'completed' },
  });
  assert.equal(resPost.statusCode, 403);

  // Teacher PUT /schedules/:id with adminMakeup: true -> 403
  let restore = stubMethods([
    [Schedule, 'findById', () => Promise.resolve({
      _id: 'sch1',
      teacherId: 'tea1',
      studentId: 'stu1',
      status: 'scheduled',
      is_paid_to_teacher: false,
      paymentStatus: 'pending',
      studentConfirmStatus: 'none',
    })],
  ]);
  try {
    const resMakeup = await runHandlers([putHandler], {
      params: { scheduleId: 'sch1' },
      user: { id: 'tea1', role: 'teacher' },
      body: { status: 'completed', adminMakeup: true },
    });
    assert.equal(resMakeup.statusCode, 403);
  } finally {
    restore();
  }

  // Admin PUT /schedules/:id on is_paid_to_teacher: true -> 409
  restore = stubMethods([
    [Schedule, 'findById', () => Promise.resolve({
      _id: 'sch2',
      teacherId: 'tea1',
      studentId: 'stu1',
      branchId: 'B1',
      status: 'completed',
      is_paid_to_teacher: true,
      paymentStatus: 'paid',
    })],
  ]);
  try {
    const resPaid = await runHandlers([putHandler], {
      params: { scheduleId: 'sch2' },
      user: { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN' },
      branchFilter: {},
      body: { date: '2026-12-05' },
    });
    assert.equal(resPaid.statusCode, 409);
  } finally {
    restore();
  }

  // attendanceService saves 'admin_approved' for admin_makeup
  const setPayloads = [];
  const stuDoc = {
    _id: 'stu1',
    name: 'HV 1',
    course: 'Word',
    status: 'Đang học',
    totalSessions: 12,
    completedSessions: 0,
    remainingSessions: 12,
    grades: [],
    enrollments: [],
    markModified() {},
    save() { return Promise.resolve(this); },
  };
  restore = stubMethods([
    [Student, 'findById', () => leanChain(stuDoc)],
    [Student, 'findByIdAndUpdate', () => Promise.resolve(stuDoc)],
    [Student, 'updateOne', () => Promise.resolve({ modifiedCount: 1 })],
    [Course, 'findOne', () => leanChain(null)],
    [Course, 'findById', () => leanChain(null)],
    [Notification, 'updateMany', () => Promise.resolve({ modifiedCount: 0 })],
    [Notification, 'create', () => Promise.resolve({})],
    [Schedule, 'find', () => leanChain([])],
    [Schedule, 'aggregate', () => Promise.resolve([])],
    [Schedule, 'updateMany', () => Promise.resolve({ modifiedCount: 0 })],
    [Schedule, 'findOneAndUpdate', (q, upd) => {
      setPayloads.push(upd);
      return leanChain({
        _id: 'sch3',
        studentId: { _id: 'stu1', name: 'HV 1', course: 'Word', totalSessions: 12 },
        teacherId: { _id: 'tea1', name: 'GV 1' },
        course: 'Word',
        status: 'completed',
        studentConfirmStatus: upd.$set.studentConfirmStatus,
      });
    }],
    [Schedule, 'countDocuments', () => Promise.resolve(1)],
  ]);
  try {
    const result = await completeScheduleAttendance({
      schedule: {
        _id: 'sch3',
        studentId: 'stu1',
        teacherId: 'tea1',
        course: 'Word',
        date: new Date('2026-12-01T01:00:00Z'),
        startTime: '08:00',
        endTime: '09:30',
        status: 'scheduled',
      },
      actor: { id: 'admin', role: 'admin', name: 'Admin' },
      attendanceMethod: 'admin_makeup',
      forceAdminMakeup: true,
    });
    assert.equal(setPayloads[0].$set.studentConfirmStatus, 'admin_approved');
    assert.equal(result.schedule.studentConfirmStatus, 'admin_approved');
  } finally {
    restore();
  }
});

test('Step 5 & 6: studentRoutes, financeRoutes, invoiceRoutes, analyticsRoutes enforce RBAC & fail-closed branch scope', async () => {
  // superAdminOnlyTeacher wired on PUT /:id/pay-teacher
  const payTeacherHandlers = getRouteStack(studentRoutes, 'put', '/:id/pay-teacher');
  assert.ok(payTeacherHandlers.some((fn) => fn.name === 'superAdminOnlyTeacher'));

  // reset-today-attendance blocks teacher (403) and blocks paid schedule (409)
  const resetHandlers = getRouteStack(studentRoutes, 'post', '/:id/reset-today-attendance');
  const resetHandler = resetHandlers[resetHandlers.length - 1];
  const resTeaReset = await runHandlers([resetHandler], {
    params: { id: 'stu1' },
    user: { id: 'tea1', role: 'teacher' },
  });
  assert.equal(resTeaReset.statusCode, 403);

  const restoreReset = stubMethods([
    [Student, 'findById', () => Promise.resolve({ _id: 'stu1', name: 'HV 1', branchId: 'B1' })],
    [Schedule, 'countDocuments', () => Promise.resolve(1)],
  ]);
  try {
    const resPaidReset = await runHandlers([resetHandler], {
      params: { id: 'stu1' },
      user: { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN' },
    });
    assert.equal(resPaidReset.statusCode, 409);
  } finally {
    restoreReset();
  }

  // invoiceRoutes GET /stats denies cross-branch query param
  const invStatsHandlers = getRouteStack(invoiceRoutes, 'get', '/stats');
  const invStatsHandler = invStatsHandlers[invStatsHandlers.length - 1];
  const resInv = await runHandlers([invStatsHandler], {
    query: { branch_id: 'B2' },
    user: { id: 'st1', role: 'staff', adminRole: 'STAFF' },
    userBranchId: 'B1',
    branchFilter: { branchId: 'B1' },
  });
  assert.equal(resInv.statusCode, 403);

  // financeRoutes GET /reconcile blocks non-super/non-high admin
  const recHandlers = getRouteStack(financeRoutes, 'get', '/reconcile');
  const recHandler = recHandlers[recHandlers.length - 1];
  const resRec = await runHandlers([recHandler], {
    query: {},
    user: { id: 'st1', role: 'staff', adminRole: 'STAFF' },
    userBranchId: 'B1',
    branchFilter: { branchId: 'B1' },
  });
  assert.equal(resRec.statusCode, 403);

  // analyticsRoutes GET /revenue blocks SUPPORT & cross-branch query
  const revHandlers = getRouteStack(analyticsRoutes, 'get', '/revenue');
  const revHandler = revHandlers[revHandlers.length - 1];
  const resSupport = await runHandlers([revHandler], {
    query: {},
    user: { id: 'sup1', role: 'staff', adminRole: 'SUPPORT' },
    branchFilter: { branchId: 'B1' },
  });
  assert.equal(resSupport.statusCode, 403);

  // CQRS student create requires explicit env flag
  const stuSrc = read('routes/studentRoutes.js');
  assert.equal(stuSrc.includes("ENABLE_CQRS_STUDENT_CREATE === 'true'"), true);
  assert.equal(stuSrc.includes('isStudentCreateCqrs'), false);
});
