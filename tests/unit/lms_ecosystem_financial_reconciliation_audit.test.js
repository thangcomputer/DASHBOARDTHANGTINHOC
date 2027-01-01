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
const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const ledgerService = require('../../services/ledgerService');
const payrollRoutes = require('../../routes/payrollRoutes');
const { PERMISSIONS } = require('../../constants/permissions');

const ROOT = path.join(__dirname, '../..');
const readRel = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function chainableQuery(val) {
  const q = {
    sort() { return q; },
    select() { return q; },
    skip() { return q; },
    limit() { return q; },
    populate() { return q; },
    lean: async () => val,
    then(resolve, reject) {
      return Promise.resolve(val).then(resolve, reject);
    },
  };
  return q;
}

test('BUG-01: inferLedgerClassification classifies dewskill_class/subscription_renewal to dewskill and center flows accurately', () => {
  const dsClass = ledgerService.inferLedgerClassification({
    type: 'payment',
    source: 'sepay',
    metadata: { purchaseType: 'dewskill_class' },
  });
  assert.equal(dsClass.ecosystem, 'dewskill');
  assert.equal(dsClass.businessLine, 'dewskill_class');
  assert.equal(dsClass.isSimulated, false);

  const subRenew = ledgerService.inferLedgerClassification({
    type: 'payment',
    source: 'sepay',
    metadata: { purchaseType: 'subscription_renewal' },
  });
  assert.equal(subRenew.ecosystem, 'dewskill');
  assert.equal(subRenew.businessLine, 'dewskill_class');

  const tuition = ledgerService.inferLedgerClassification({
    type: 'payment',
    source: 'admin_pay',
  });
  assert.equal(tuition.ecosystem, 'center');
  assert.equal(tuition.businessLine, 'tuition');

  const salary = ledgerService.inferLedgerClassification({
    type: 'salary',
    source: 'teacher_pay',
  });
  assert.equal(salary.ecosystem, 'center');
  assert.equal(salary.businessLine, 'teacher_salary');

  const simulated = ledgerService.inferLedgerClassification({
    type: 'payment',
    source: 'sepay_session',
    isSimulated: true,
    metadata: { purchaseType: 'dewskill_class' },
  });
  assert.equal(simulated.isSimulated, true);
  assert.equal(simulated.ecosystem, 'dewskill');
  assert.equal(LedgerEntry.schema.path('ledgerBucket')?.defaultValue || 'real', 'real');

  const dewClassSvcSrc = readRel('services/giaSuTinHoc24hClassService.js');
  assert.match(dewClassSvcSrc, /ecosystem:\s*'dewskill'[\s\S]{0,120}businessLine:\s*'dewskill_class'/);
  const subSvcSrc = readRel('services/subscriptionService.js');
  assert.match(subSvcSrc, /ecosystem:\s*'dewskill'[\s\S]{0,120}businessLine:\s*'dewskill_class'/);
});

test('BUG-02: Analytics, BI, and 4-Way Reconciliation exclude GiaSuTinHoc24h students via canonical accountType & freePortal filter', () => {
  const files = [
    'routes/analyticsRoutes.js',
    'services/biService.js',
    'services/fourWayReconciliationService.js',
  ];
  for (const rel of files) {
    const src = readRel(rel);
    assert.doesNotMatch(src, /appSource/, `${rel} must not use non-existent appSource field`);
    assert.doesNotMatch(src, /registrationType/, `${rel} must not use non-existent registrationType field`);
    assert.match(src, /accountType:\s*\{\s*\$ne:\s*'dewskill'\s*\}/, `${rel} must exclude accountType=dewskill`);
    assert.match(src, /freePortal:\s*\{\s*\$ne:\s*true\s*\}/, `${rel} must exclude freePortal=true`);
  }
});

test('BUG-03: getStudentFinanceCard calculates exact debt across full, partial, pending, cancelled, refunded & discount cases', async () => {
  const origStudentFindById = Student.findById;
  const origLedgerAggregate = LedgerEntry.aggregate;
  const origLedgerFind = LedgerEntry.find;
  const origLedgerCount = LedgerEntry.countDocuments;

  const sid = new mongoose.Types.ObjectId();
  const enr1 = new mongoose.Types.ObjectId();
  const enr2 = new mongoose.Types.ObjectId();
  const enr3 = new mongoose.Types.ObjectId();
  const enr4 = new mongoose.Types.ObjectId();

  async function runScenario({ enrollments, aggRows, ledgerItems, studentPaid = false, studentPaidAmount = 0 }) {
    Student.findById = () => chainableQuery({
      _id: sid,
      name: 'Audit Test Student',
      branchId: new mongoose.Types.ObjectId(),
      paid: studentPaid,
      paidAmount: studentPaidAmount,
      price: enrollments.reduce((s, e) => s + (e.price || 0), 0),
      enrollments,
    });
    LedgerEntry.aggregate = async () => aggRows;
    LedgerEntry.find = () => chainableQuery(ledgerItems);
    LedgerEntry.countDocuments = async () => ledgerItems.length;
    return ledgerService.getStudentFinanceCard(sid);
  }

  try {
    // (a) Fully paid single enrollment -> outstanding = 0
    const fullCard = await runScenario({
      enrollments: [{ _id: enr1, courseName: 'CENTER_01', price: 2400000, status: 'active', paid: true, paidAmount: 2400000 }],
      aggRows: [{ _id: { type: 'payment', direction: 'credit' }, total: 2400000, count: 1 }],
      ledgerItems: [{ _id: new mongoose.Types.ObjectId(), type: 'payment', amount: 2400000, enrollmentId: String(enr1), status: 'posted' }],
    });
    assert.equal(fullCard.activeCourseValue, 2400000);
    assert.equal(fullCard.paidCashIn, 2400000);
    assert.equal(fullCard.outstanding, 0);

    // (b) Partially paid active enrollment (3.6M price, 1.8M paid) -> outstanding = 1.8M
    const partialCard = await runScenario({
      enrollments: [{ _id: enr2, courseName: 'CENTER_03', price: 3600000, status: 'active', paid: false, paidAmount: 1800000 }],
      aggRows: [{ _id: { type: 'payment', direction: 'credit' }, total: 1800000, count: 1 }],
      ledgerItems: [{ _id: new mongoose.Types.ObjectId(), type: 'payment', amount: 1800000, enrollmentId: String(enr2), status: 'posted' }],
    });
    assert.equal(partialCard.activeCourseValue, 3600000);
    assert.equal(partialCard.paidCashIn, 1800000);
    assert.equal(partialCard.outstanding, 1800000);

    // (c) Combined active + pending_payment + cancelled + refunded -> cancelled/refunded excluded from active & outstanding
    const comboCard = await runScenario({
      enrollments: [
        { _id: enr1, courseName: 'CENTER_02', price: 3000000, status: 'active', paid: true, paidAmount: 3000000 },
        { _id: enr2, courseName: 'CENTER_01', price: 2400000, status: 'pending_payment', paid: false, paidAmount: 0 },
        { _id: enr3, courseName: 'CENTER_03', price: 3600000, status: 'cancelled', paid: false, paidAmount: 0 },
        { _id: enr4, courseName: 'CENTER_02', price: 3000000, status: 'refunded', paid: false, paidAmount: 0, refundedAmount: 3000000 },
      ],
      aggRows: [
        { _id: { type: 'payment', direction: 'credit' }, total: 6000000, count: 2 },
        { _id: { type: 'refund', direction: 'debit' }, total: 3000000, count: 1 },
      ],
      ledgerItems: [
        { _id: new mongoose.Types.ObjectId(), type: 'payment', amount: 3000000, enrollmentId: String(enr1), status: 'posted' },
        { _id: new mongoose.Types.ObjectId(), type: 'payment', amount: 3000000, enrollmentId: String(enr4), status: 'posted' },
        { _id: new mongoose.Types.ObjectId(), type: 'refund', amount: 3000000, enrollmentId: String(enr4), status: 'posted' },
      ],
    });
    assert.equal(comboCard.activeCourseValue, 5400000);
    assert.equal(comboCard.paidCashIn, 3000000);
    assert.equal(comboCard.refundedCashOut, 3000000);
    assert.equal(comboCard.outstanding, 2400000);

    // (d) Discount posted reduces outstanding cleanly
    const discountCard = await runScenario({
      enrollments: [{ _id: enr2, courseName: 'CENTER_03', price: 3600000, status: 'active', paid: false, paidAmount: 1800000 }],
      aggRows: [
        { _id: { type: 'payment', direction: 'credit' }, total: 1800000, count: 1 },
        { _id: { type: 'discount', direction: 'debit' }, total: 300000, count: 1 },
      ],
      ledgerItems: [
        { _id: new mongoose.Types.ObjectId(), type: 'payment', amount: 1800000, enrollmentId: String(enr2), status: 'posted' },
        { _id: new mongoose.Types.ObjectId(), type: 'discount', amount: 300000, enrollmentId: String(enr2), status: 'posted' },
      ],
    });
    assert.equal(discountCard.discounts, 300000);
    assert.equal(discountCard.outstanding, 1500000);
  } finally {
    Student.findById = origStudentFindById;
    LedgerEntry.aggregate = origLedgerAggregate;
    LedgerEntry.find = origLedgerFind;
    LedgerEntry.countDocuments = origLedgerCount;
  }
});

test('BUG-04: payrollRoutes finance authority guards deny students, teachers, and unprivileged staff', async () => {
  const { hasFinanceReadAuthority, hasFinanceWriteAuthority } = payrollRoutes._testHelpers;
  assert.equal(typeof hasFinanceReadAuthority, 'function');
  assert.equal(typeof hasFinanceWriteAuthority, 'function');

  const origTeacherFindById = Teacher.findById;
  const fakeId = new mongoose.Types.ObjectId();

  try {
    // Student/Teacher must ALWAYS be denied even if Teacher.findById returns nothing or anything
    Teacher.findById = () => chainableQuery(null);
    assert.equal(await hasFinanceReadAuthority({ user: { id: String(fakeId), role: 'student' } }), false);
    assert.equal(await hasFinanceWriteAuthority({ user: { id: String(fakeId), role: 'student' } }), false);
    assert.equal(await hasFinanceReadAuthority({ user: { id: String(fakeId), role: 'teacher' } }), false);
    assert.equal(await hasFinanceWriteAuthority({ user: { id: String(fakeId), role: 'teacher' } }), false);

    // Staff with empty permissions must be denied both read & write
    Teacher.findById = () => chainableQuery({ _id: fakeId, role: 'staff', adminRole: 'STAFF', permissions: [] });
    assert.equal(await hasFinanceReadAuthority({ user: { id: String(fakeId), role: 'staff', adminRole: 'STAFF' } }), false);
    assert.equal(await hasFinanceWriteAuthority({ user: { id: String(fakeId), role: 'staff', adminRole: 'STAFF' } }), false);

    // Staff with VIEW_BRANCH_REVENUE gets read=true, write=false
    Teacher.findById = () => chainableQuery({
      _id: fakeId,
      role: 'staff',
      adminRole: 'STAFF',
      permissions: [PERMISSIONS.VIEW_BRANCH_REVENUE],
    });
    assert.equal(await hasFinanceReadAuthority({ user: { id: String(fakeId), role: 'staff', adminRole: 'STAFF' } }), true);
    assert.equal(await hasFinanceWriteAuthority({ user: { id: String(fakeId), role: 'staff', adminRole: 'STAFF' } }), false);

    // Staff with MANAGE_FINANCE gets both read=true and write=true
    Teacher.findById = () => chainableQuery({
      _id: fakeId,
      role: 'staff',
      adminRole: 'STAFF',
      permissions: [PERMISSIONS.MANAGE_FINANCE],
    });
    assert.equal(await hasFinanceReadAuthority({ user: { id: String(fakeId), role: 'staff', adminRole: 'STAFF' } }), true);
    assert.equal(await hasFinanceWriteAuthority({ user: { id: String(fakeId), role: 'staff', adminRole: 'STAFF' } }), true);

    // Hardcoded admin has full read & write authority
    assert.equal(await hasFinanceReadAuthority({ user: { id: 'admin', role: 'admin' } }), true);
    assert.equal(await hasFinanceWriteAuthority({ user: { id: 'admin', role: 'admin' } }), true);
  } finally {
    Teacher.findById = origTeacherFindById;
  }
});
