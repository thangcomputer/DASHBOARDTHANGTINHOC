'use strict';

/**
 * Service đối soát chéo 4 nguồn dữ liệu trong kỳ (YYYY-MM theo Asia/Ho_Chi_Minh):
 * 1) Schedules (lịch hoàn thành, đủ điều kiện trả lương, đã/chưa thanh toán, tiền công từng GV)
 * 2) PayrollStatements + Transactions (bảng lương 8 trạng thái & phiếu chi thực tế)
 * 3) Enrollments & Invoices (học phí ghi danh trung tâm vs hóa đơn phát hành)
 * 4) LedgerEntry (sổ cái append-only thu / hoàn / chi phí / lương GV & HR)
 */

const mongoose = require('mongoose');
const Schedule = require('../models/Schedule');
const Teacher = require('../models/Teacher');
const Transaction = require('../models/Transaction');
const TeacherPayrollStatement = require('../models/TeacherPayrollStatement');
const Student = require('../models/Student');
const Invoice = require('../models/Invoice');
const LedgerEntry = require('../models/LedgerEntry');
const { vnMonthKey } = require('../utils/vnTimezone');
const { PAYABLE_CONFIRM_FILTER, resolveSessionRate } = require('./teacherPayrollSummaryService');
const { sumFinancialRevenue } = require('./ledgerService');
const { sumStudentPaidTuition } = require('./revenueAggregate');

function resolveMonthRange(monthInput) {
  const raw = String(monthInput || '').trim() || vnMonthKey(new Date());
  const match = raw.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    const err = new Error('Định dạng tháng đối soát phải là YYYY-MM');
    err.status = 400;
    throw err;
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) {
    const err = new Error('Tháng không hợp lệ (01-12)');
    err.status = 400;
    throw err;
  }
  return {
    monthKey: raw,
    monthLabel: `Tháng ${m}/${y}`,
    start: new Date(Date.UTC(y, m - 1, 1, -7, 0, 0, 0)),
    end: new Date(Date.UTC(y, m, 1, -7, 0, 0, 0)),
  };
}

function asBranchMatch(branchId) {
  if (!branchId || branchId === 'all') return {};
  return mongoose.Types.ObjectId.isValid(String(branchId))
    ? { branchId: new mongoose.Types.ObjectId(String(branchId)) }
    : { branchId };
}

function isPayableConfirmStatus(status) {
  const s = String(status || 'none');
  return !['pending', 'disputed', 'confirm_expired', 'admin_rejected'].includes(s);
}

async function buildFourWayReconciliation({
  month = null,
  branchId = null,
  ecosystem = 'center',
  includeSimulated = false,
} = {}) {
  const { monthKey, monthLabel, start, end } = resolveMonthRange(month);
  const bf = asBranchMatch(branchId);

  const [
    teachers,
    monthSchedules,
    statements,
    confirmedTransactions,
    studentsInMonth,
    issuedInvoices,
    ledgerSummary,
    ledgerSalaryRows,
  ] = await Promise.all([
    Teacher.find({ ...bf, role: { $in: ['teacher'] } }).select('_id name phone baseSalaryPerSession').lean(),
    Schedule.find({
      ...bf,
      date: { $gte: start, $lt: end },
    })
      .select('_id teacherId teacherName status studentConfirmStatus is_paid_to_teacher countsForTeacherPayroll salaryRateSnapshot')
      .lean(),
    TeacherPayrollStatement.find({ ...bf, month: monthKey }).lean(),
    Transaction.find({
      ...bf,
      status: 'confirmed',
      $or: [
        { confirmedAt: { $gte: start, $lt: end } },
        { confirmedAt: null, createdAt: { $gte: start, $lt: end } },
      ],
    })
      .select('_id teacherId teacherName amount starBonusAmount paymentSessionIds sessionsCount month')
      .lean(),
    Student.find({
      ...bf,
      appSource: { $ne: 'dewskill' },
      registrationType: { $ne: 'dewskill_free' },
      $or: [
        { paidAt: { $gte: start, $lt: end } },
        { 'enrollments.paidAt': { $gte: start, $lt: end } },
      ],
    })
      .select('_id name paid paidAmount price enrollments branchId')
      .lean(),
    Invoice.find({
      ...bf,
      status: 'issued',
      docType: { $ne: 'credit' },
      createdAt: { $gte: start, $lt: end },
    })
      .select('_id hocPhi hocVien')
      .lean(),
    sumFinancialRevenue({ branchId: branchId && branchId !== 'all' ? branchId : null, from: start, to: end, ecosystem, includeSimulated }),
    LedgerEntry.aggregate([
      {
        $match: {
          ...bf,
          status: 'posted',
          type: 'salary',
          postedAt: { $gte: start, $lt: end },
          isSimulated: { $ne: true },
        },
      },
      {
        $group: {
          _id: '$businessLine',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const teacherMap = new Map(
    (teachers || []).map((t) => [String(t._id), t]),
  );

  // 1) Schedules per teacher + global summary
  const byTeacher = new Map();
  const ensureTeacherRow = (tid, nameHint = '') => {
    const key = String(tid || 'unknown');
    if (!byTeacher.has(key)) {
      const tDoc = teacherMap.get(key);
      byTeacher.set(key, {
        teacherId: key,
        teacherName: tDoc?.name || nameHint || 'Giảng viên',
        baseSalaryPerSession: Number(tDoc?.baseSalaryPerSession) || 0,
        scheduledCount: 0,
        completedCount: 0,
        payableCount: 0,
        paidSessionCount: 0,
        unpaidSessionCount: 0,
        earnedAmount: 0,
        unpaidAmount: 0,
        statementCalculated: 0,
        statementApproved: 0,
        statementPaid: 0,
        statementStatus: 'none',
        transactionPaid: 0,
        transactionCount: 0,
        phantomTxCount: 0,
        deltaEarnedVsPaid: 0,
      });
    }
    return byTeacher.get(key);
  };

  let totalCompleted = 0;
  let totalPayable = 0;
  let totalPaidSessions = 0;
  let totalUnpaidSessions = 0;
  let totalEarnedAmount = 0;
  let totalUnpaidAmount = 0;

  for (const sch of monthSchedules || []) {
    const tid = String(sch.teacherId || '');
    const row = ensureTeacherRow(tid, sch.teacherName);
    row.scheduledCount += 1;
    if (sch.status === 'completed') {
      totalCompleted += 1;
      row.completedCount += 1;
      const eligible = sch.countsForTeacherPayroll !== false && isPayableConfirmStatus(sch.studentConfirmStatus);
      if (eligible) {
        const rate = resolveSessionRate(sch, teacherMap.get(tid));
        totalPayable += 1;
        totalEarnedAmount += rate;
        row.payableCount += 1;
        row.earnedAmount += rate;
        if (sch.is_paid_to_teacher === true) {
          totalPaidSessions += 1;
          row.paidSessionCount += 1;
        } else {
          totalUnpaidSessions += 1;
          totalUnpaidAmount += rate;
          row.unpaidSessionCount += 1;
          row.unpaidAmount += rate;
        }
      }
    }
  }

  // 2) Statements + Transactions
  let statementCalculated = 0;
  let statementApproved = 0;
  let statementPaid = 0;
  let statementRemaining = 0;
  for (const st of statements || []) {
    statementCalculated += Number(st.calculatedAmount) || 0;
    statementApproved += Number(st.approvedAmount) || 0;
    statementPaid += Number(st.paidAmount) || 0;
    statementRemaining += Number(st.remainingAmount) || 0;
    const row = ensureTeacherRow(String(st.teacherId), st.teacherName);
    row.statementCalculated += Number(st.calculatedAmount) || 0;
    row.statementApproved += Number(st.approvedAmount) || 0;
    row.statementPaid += Number(st.paidAmount) || 0;
    row.statementStatus = st.status || 'draft';
  }

  let txPaidTotal = 0;
  let phantomTxCount = 0;
  const anomalies = [];
  for (const tx of confirmedTransactions || []) {
    const amt = Number(tx.amount) || 0;
    txPaidTotal += amt;
    const row = ensureTeacherRow(String(tx.teacherId), tx.teacherName);
    row.transactionPaid += amt;
    row.transactionCount += 1;
    const hasSessionRefs = Array.isArray(tx.paymentSessionIds) && tx.paymentSessionIds.length > 0;
    if (!hasSessionRefs && row.completedCount === 0 && amt > 0) {
      phantomTxCount += 1;
      row.phantomTxCount += 1;
      anomalies.push({
        type: 'PHANTOM_PAYOUT_CANDIDATE',
        severity: 'critical',
        transactionId: String(tx._id),
        teacherId: String(tx.teacherId),
        teacherName: row.teacherName,
        amount: amt,
        message: `Phiếu chi ${amt.toLocaleString('vi-VN')}đ cho ${row.teacherName} không gắn buổi dạy và GV có 0 buổi hoàn thành trong kỳ.`,
      });
    }
  }

  for (const row of byTeacher.values()) {
    row.deltaEarnedVsPaid = row.transactionPaid - row.earnedAmount;
  }

  // 3) Enrollments & Invoices
  const enrollmentPaidTotal = (studentsInMonth || []).reduce(
    (sum, stu) => sum + sumStudentPaidTuition(stu),
    0,
  );
  const invoiceIssuedTotal = (issuedInvoices || []).reduce(
    (sum, inv) => sum + (Number(inv.hocPhi) || 0),
    0,
  );

  // 4) Ledger salary breakdown
  let ledgerTeacherSalary = 0;
  let ledgerHrSalary = 0;
  for (const row of ledgerSalaryRows || []) {
    if (row._id === 'hr_salary') ledgerHrSalary += Number(row.total) || 0;
    else ledgerTeacherSalary += Number(row.total) || 0;
  }

  const deltas = {
    enrollmentVsInvoice: enrollmentPaidTotal - invoiceIssuedTotal,
    invoiceVsLedgerPayments: invoiceIssuedTotal - (Number(ledgerSummary?.payments) || 0),
    scheduleEarnedVsTxPaid: totalEarnedAmount - txPaidTotal,
    txPaidVsLedgerSalary: txPaidTotal - ledgerTeacherSalary,
  };

  if (deltas.enrollmentVsInvoice !== 0) {
    anomalies.push({
      type: 'ENROLLMENT_VS_INVOICE_MISMATCH',
      severity: 'high',
      delta: deltas.enrollmentVsInvoice,
      message: `Lệch Ghi danh học phí vs Hóa đơn phát hành: ${deltas.enrollmentVsInvoice.toLocaleString('vi-VN')}đ.`,
    });
  }
  if (deltas.invoiceVsLedgerPayments !== 0) {
    anomalies.push({
      type: 'INVOICE_VS_LEDGER_MISMATCH',
      severity: 'high',
      delta: deltas.invoiceVsLedgerPayments,
      message: `Lệch Hóa đơn phát hành vs Ledger thu: ${deltas.invoiceVsLedgerPayments.toLocaleString('vi-VN')}đ.`,
    });
  }
  if (deltas.txPaidVsLedgerSalary !== 0) {
    anomalies.push({
      type: 'TX_VS_LEDGER_SALARY_MISMATCH',
      severity: 'high',
      delta: deltas.txPaidVsLedgerSalary,
      message: `Lệch Phiếu chi lương GV vs Sổ cái lương GV: ${deltas.txPaidVsLedgerSalary.toLocaleString('vi-VN')}đ.`,
    });
  }

  return {
    month: monthKey,
    monthLabel,
    dateRange: { from: start.toISOString(), to: end.toISOString() },
    sources: {
      schedules: {
        scheduledCount: (monthSchedules || []).length,
        completedCount: totalCompleted,
        payableCount: totalPayable,
        paidSessionCount: totalPaidSessions,
        unpaidSessionCount: totalUnpaidSessions,
        earnedAmount: totalEarnedAmount,
        unpaidAmount: totalUnpaidAmount,
      },
      payroll: {
        statementsCount: (statements || []).length,
        calculatedAmount: statementCalculated,
        approvedAmount: statementApproved,
        paidAmount: statementPaid,
        remainingAmount: statementRemaining,
        transactionsCount: (confirmedTransactions || []).length,
        transactionsPaidTotal: txPaidTotal,
        phantomTxCount,
      },
      tuition: {
        studentsCount: (studentsInMonth || []).length,
        enrollmentPaidTotal,
        invoicesCount: (issuedInvoices || []).length,
        invoiceIssuedTotal,
      },
      ledger: {
        payments: Number(ledgerSummary?.payments) || 0,
        discounts: Number(ledgerSummary?.discounts) || 0,
        adjustments: Number(ledgerSummary?.adjustments) || 0,
        refunds: Number(ledgerSummary?.refunds) || 0,
        netRevenue: Number(ledgerSummary?.net) || 0,
        teacherSalary: ledgerTeacherSalary,
        hrSalary: ledgerHrSalary,
        totalCosts: Number(ledgerSummary?.costs) || 0,
        profit: Number(ledgerSummary?.profit) || 0,
      },
    },
    deltas,
    anomalies,
    teachers: [...byTeacher.values()].sort((a, b) => b.earnedAmount - a.earnedAmount),
  };
}

module.exports = {
  resolveMonthRange,
  buildFourWayReconciliation,
};
