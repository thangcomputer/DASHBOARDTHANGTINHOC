'use strict';

/**
 * Single Source of Truth cho công / lương / thưởng sao Giảng viên.
 * - Mọi tính toán tháng dùng múi giờ VN (Asia/Ho_Chi_Minh).
 * - Tôn trọng salaryRateSnapshot trên Schedule (fallback baseSalaryPerSession).
 * - Chỉ cộng doanh thu/thu nhập đã xác nhận (Transaction.status === 'confirmed').
 */

const Schedule = require('../models/Schedule');
const Teacher = require('../models/Teacher');
const Transaction = require('../models/Transaction');
const { computeStarBonusSummary } = require('./teacherStarBonus');
const { vnMonthKey } = require('../utils/vnTimezone');

const PAYABLE_CONFIRM_FILTER = {
  $nin: ['pending', 'disputed', 'confirm_expired', 'admin_rejected'],
};

function resolveSessionRate(schedule, teacher) {
  if (
    schedule
    && schedule.salaryRateSnapshot !== null
    && schedule.salaryRateSnapshot !== undefined
    && Number.isFinite(Number(schedule.salaryRateSnapshot))
  ) {
    return Math.max(0, Number(schedule.salaryRateSnapshot));
  }
  return Math.max(0, Number(teacher?.baseSalaryPerSession) || 0);
}

function sumSessionAmounts(sessions = [], teacher = null) {
  return (Array.isArray(sessions) ? sessions : []).reduce(
    (sum, session) => sum + resolveSessionRate(session, teacher),
    0,
  );
}

async function getTeacherFinanceSummary({
  teacherId,
  teacher: providedTeacher = null,
  month = null,
  includeStarBonus = true,
} = {}) {
  const teacher = providedTeacher || await Teacher.findById(teacherId);
  if (!teacher) return null;

  const tid = teacher._id || teacherId;
  const targetMonth = String(month || '').trim() || vnMonthKey(new Date());

  const [totalSessions, pendingSchedules, confirmedTxs, starBonus] = await Promise.all([
    Schedule.countDocuments({
      teacherId: tid,
      status: 'completed',
    }),
    Schedule.find({
      teacherId: tid,
      status: 'completed',
      is_paid_to_teacher: { $ne: true },
      countsForTeacherPayroll: { $ne: false },
      studentConfirmStatus: PAYABLE_CONFIRM_FILTER,
    })
      .select('_id salaryRateSnapshot date')
      .lean(),
    Transaction.find({
      teacherId: tid,
      status: 'confirmed',
    })
      .select('amount starBonusAmount confirmedAt paidAt createdAt')
      .lean(),
    includeStarBonus ? computeStarBonusSummary(teacher) : Promise.resolve(null),
  ]);

  const salaryPerSession = Math.max(0, Number(teacher.baseSalaryPerSession) || 0);
  const pendingSessionsCount = pendingSchedules.length;
  const unpaidSessionAmount = sumSessionAmounts(pendingSchedules, teacher);
  const starBonusUnpaidAmount = Number(starBonus?.unpaidBonusTotal) || 0;

  let paidAmount = 0;
  let monthlyIncome = 0;
  let starBonusPaidTotal = 0;
  const monthlyTotals = {};

  for (const tx of confirmedTxs) {
    const amt = Number(tx.amount) || 0;
    const bonus = Number(tx.starBonusAmount) || 0;
    paidAmount += amt;
    starBonusPaidTotal += bonus;
    const ts = tx.confirmedAt || tx.paidAt || tx.createdAt;
    if (ts) {
      const mKey = vnMonthKey(ts);
      monthlyTotals[mKey] = (monthlyTotals[mKey] || 0) + amt;
      if (mKey === targetMonth) {
        monthlyIncome += amt;
      }
    }
  }

  return {
    totalSessions,
    pendingSessionsCount,
    salaryPerSession,
    unpaidAmount: unpaidSessionAmount,
    unpaidSessionAmount,
    starBonusUnpaidAmount,
    unpaidTotalWithBonus: unpaidSessionAmount + starBonusUnpaidAmount,
    paidAmount,
    monthlyIncome,
    month: targetMonth,
    starBonusPaidTotal,
    monthlyTotals,
    starBonus,
  };
}

async function getTeacherPendingPayoutDetails({
  teacherId,
  teacher: providedTeacher = null,
} = {}) {
  const teacher = providedTeacher || await Teacher.findById(teacherId);
  if (!teacher) return null;

  const teacherOid = teacher._id || teacherId;
  const pending = await Schedule.find({
    teacherId: teacherOid,
    status: 'completed',
    is_paid_to_teacher: { $ne: true },
    countsForTeacherPayroll: { $ne: false },
    studentConfirmStatus: PAYABLE_CONFIRM_FILTER,
  })
    .sort({ date: 1, createdAt: 1 })
    .lean();

  const pendingSessionsCount = pending.length;
  const salaryPerSession = Math.max(0, Number(teacher.baseSalaryPerSession) || 0);
  const unpaidAmount = sumSessionAmounts(pending, teacher);
  const starBonus = await computeStarBonusSummary(teacher);

  const studentIds = [
    ...new Set(
      pending.map((s) => (s.studentId ? String(s.studentId) : '')).filter(Boolean),
    ),
  ];
  const sessionNoMap = new Map();
  if (studentIds.length > 0) {
    const allCompleted = await Schedule.find({
      teacherId: teacherOid,
      status: 'completed',
      studentId: { $in: studentIds },
    })
      .sort({ date: 1, createdAt: 1 })
      .select('_id studentId course')
      .lean();

    const groups = Object.create(null);
    for (const s of allCompleted) {
      const key = `${s.studentId || ''}|${s.course || ''}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(s);
    }
    for (const list of Object.values(groups)) {
      list.forEach((s, i) => sessionNoMap.set(String(s._id), i + 1));
    }
  }

  const pendingSessions = pending.map((s) => ({
    id: s._id,
    date: s.date,
    startTime: s.startTime || '',
    endTime: s.endTime || '',
    course: s.course || '',
    studentId: s.studentId || null,
    studentName: s.studentName || '',
    sessionNo: sessionNoMap.get(String(s._id)) || null,
    salaryRateSnapshot: resolveSessionRate(s, teacher),
  }));

  return {
    pendingSessionsCount,
    salaryPerSession,
    unpaidAmount,
    starBonus,
    pendingSessions,
    bankInfo: {
      bankName: teacher.bankAccount?.bankName || '',
      accountNumber: teacher.bankAccount?.accountNumber || '',
      accountHolder: teacher.bankAccount?.accountHolder || teacher.name || '',
      bankCode: teacher.bankAccount?.bankCode || '',
    },
  };
}

module.exports = {
  PAYABLE_CONFIRM_FILTER,
  resolveSessionRate,
  sumSessionAmounts,
  getTeacherFinanceSummary,
  getTeacherPendingPayoutDetails,
};
