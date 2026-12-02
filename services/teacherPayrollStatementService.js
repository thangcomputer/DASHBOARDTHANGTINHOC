'use strict';

/**
 * Service quản lý Bảng lương tháng Giảng viên (8 trạng thái).
 * - Tách bạch Lương đã tính / Lương đã duyệt / Lương điều chỉnh / Thực trả.
 * - Mọi mốc tháng theo Asia/Ho_Chi_Minh (YYYY-MM).
 */

const mongoose = require('mongoose');
const TeacherPayrollStatement = require('../models/TeacherPayrollStatement');
const Teacher = require('../models/Teacher');
const Schedule = require('../models/Schedule');
const Transaction = require('../models/Transaction');
const cache = require('../utils/cache');
const { vnMonthKey } = require('../utils/vnTimezone');
const { runInMongoTransaction, withSessionOpt } = require('../utils/mongoTransaction');
const {
  PAYABLE_CONFIRM_FILTER,
  resolveSessionRate,
  sumSessionAmounts,
} = require('./teacherPayrollSummaryService');
const { computeStarBonusSummary } = require('./teacherStarBonus');
const { postSalary } = require('./ledgerService');
const { writeAudit } = require('./auditLogService');
const { buildSessionOrdinalMap, buildPaymentSessionSnapshots } = require('./financePayoutDetailService');

function parseMonthWindowVn(monthInput) {
  const raw = String(monthInput || '').trim() || vnMonthKey(new Date());
  const match = raw.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    const err = new Error('Định dạng tháng phải là YYYY-MM');
    err.status = 400;
    throw err;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    const err = new Error('Tháng không hợp lệ (01-12)');
    err.status = 400;
    throw err;
  }
  return {
    monthKey: raw,
    year,
    month,
    start: new Date(Date.UTC(year, month - 1, 1, -7, 0, 0, 0)),
    end: new Date(Date.UTC(year, month, 1, -7, 0, 0, 0)),
  };
}

function actorObjectId(actor) {
  const raw = actor?.id || actor?._id;
  return mongoose.Types.ObjectId.isValid(raw) ? new mongoose.Types.ObjectId(String(raw)) : null;
}

function makeError(message, code, status = 400) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
}

async function generatePayrollStatement({ teacherId, month, actor = {}, note = '' } = {}) {
  if (!teacherId) throw makeError('Thiếu teacherId', 'TEACHER_REQUIRED', 400);
  const teacher = await Teacher.findById(teacherId);
  if (!teacher) throw makeError('Không tìm thấy giảng viên', 'TEACHER_NOT_FOUND', 404);

  const { monthKey, start, end } = parseMonthWindowVn(month);
  const existing = await TeacherPayrollStatement.findOne({ teacherId: teacher._id, month: monthKey });
  if (existing && ['approved', 'partially_paid', 'paid', 'locked'].includes(String(existing.status))) {
    throw makeError(
      `Bảng lương tháng ${monthKey} của ${teacher.name} đang ở trạng thái "${existing.status}", không thể tạo lại.`,
      'PAYROLL_ALREADY_APPROVED',
      409,
    );
  }

  const sessions = await Schedule.find({
    teacherId: teacher._id,
    status: 'completed',
    is_paid_to_teacher: { $ne: true },
    countsForTeacherPayroll: { $ne: false },
    studentConfirmStatus: PAYABLE_CONFIRM_FILTER,
    date: { $gte: start, $lt: end },
  })
    .sort({ date: 1, createdAt: 1 })
    .lean();

  const sessionSubtotal = sumSessionAmounts(sessions, teacher);
  const starSummary = await computeStarBonusSummary(teacher);
  const matchingBonusMonths = (starSummary?.unpaidMonths || []).filter((m) => m.month === monthKey);
  const starBonusAmount = matchingBonusMonths.reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const starBonusMonths = matchingBonusMonths.map((m) => m.month);
  const calculatedAmount = sessionSubtotal + starBonusAmount;

  const sessionIds = sessions.map((s) => s._id);
  const sessionDetails = sessions.map((s) => ({
    scheduleId: s._id,
    studentId: s.studentId || null,
    studentName: s.studentName || '',
    course: s.course || s.courseName || '',
    date: s.date || null,
    startTime: s.startTime || '',
    rate: resolveSessionRate(s, teacher),
    attendanceStatus: s.attendanceStatus || 'present',
  }));

  const payload = {
    teacherId: teacher._id,
    teacherName: teacher.name,
    teacherPhone: teacher.phone || '',
    branchId: teacher.branchId || null,
    branchCode: teacher.branchCode || '',
    month: monthKey,
    status: 'draft',
    sessionsCount: sessions.length,
    sessionIds,
    sessionDetails,
    sessionSubtotal,
    starBonusAmount,
    starBonusMonths,
    calculatedAmount,
    approvedAmount: 0,
    adjustmentAmount: 0,
    netPayableAmount: calculatedAmount,
    paidAmount: 0,
    remainingAmount: calculatedAmount,
    generatedById: String(actor?.id || actor?._id || ''),
    generatedByName: String(actor?.name || 'Admin'),
    note: String(note || ''),
  };

  if (existing) {
    Object.assign(existing, payload);
    existing.statusHistory = [
      ...(Array.isArray(existing.statusHistory) ? existing.statusHistory : []),
      {
        from: existing.status || '',
        to: 'draft',
        actorId: String(actor?.id || actor?._id || ''),
        actorName: String(actor?.name || 'Admin'),
        reason: 'Tạo lại bảng lương nháp',
        at: new Date(),
      },
    ];
    await existing.save();
    return existing;
  }

  return TeacherPayrollStatement.create({
    ...payload,
    statusHistory: [
      {
        from: '',
        to: 'draft',
        actorId: String(actor?.id || actor?._id || ''),
        actorName: String(actor?.name || 'Admin'),
        reason: 'Khởi tạo bảng lương tháng',
        at: new Date(),
      },
    ],
  });
}

async function submitPayrollStatement({ statementId, actor = {} } = {}) {
  const statement = await TeacherPayrollStatement.findById(statementId);
  if (!statement) throw makeError('Không tìm thấy bảng lương', 'PAYROLL_NOT_FOUND', 404);
  if (!['draft', 'disputed'].includes(statement.status)) {
    throw makeError(`Không thể gửi duyệt bảng lương ở trạng thái "${statement.status}"`, 'PAYROLL_INVALID_TRANSITION', 409);
  }
  const prev = statement.status;
  statement.status = 'pending_review';
  statement.statusHistory.push({
    from: prev,
    to: 'pending_review',
    actorId: String(actor?.id || actor?._id || ''),
    actorName: String(actor?.name || ''),
    reason: 'Gửi kiểm tra / phê duyệt',
    at: new Date(),
  });
  await statement.save();
  return statement;
}

async function approvePayrollStatement({ statementId, actor = {}, note = '' } = {}) {
  const statement = await TeacherPayrollStatement.findById(statementId);
  if (!statement) throw makeError('Không tìm thấy bảng lương', 'PAYROLL_NOT_FOUND', 404);
  if (!['draft', 'pending_review', 'disputed', 'adjusted'].includes(statement.status)) {
    throw makeError(`Không thể duyệt bảng lương ở trạng thái "${statement.status}"`, 'PAYROLL_INVALID_TRANSITION', 409);
  }
  const prev = statement.status;
  const approvedAmt = Number(statement.calculatedAmount) || 0;
  const adjAmt = Number(statement.adjustmentAmount) || 0;
  const net = Math.max(0, approvedAmt + adjAmt);
  const paid = Number(statement.paidAmount) || 0;

  statement.status = 'approved';
  statement.approvedAmount = approvedAmt;
  statement.netPayableAmount = net;
  statement.remainingAmount = Math.max(0, net - paid);
  statement.approvedById = actorObjectId(actor);
  statement.approvedByName = String(actor?.name || 'Admin');
  statement.approvedAt = new Date();
  if (note) statement.note = String(note);
  statement.statusHistory.push({
    from: prev,
    to: 'approved',
    actorId: String(actor?.id || actor?._id || ''),
    actorName: String(actor?.name || 'Admin'),
    reason: String(note || 'Phê duyệt bảng lương'),
    at: new Date(),
  });
  await statement.save();

  await writeAudit({
    action: 'payroll.approved',
    actorUserId: String(actor?.id || actor?._id || ''),
    actorRole: String(actor?.role || 'admin'),
    branchId: statement.branchId || null,
    entityType: 'TeacherPayrollStatement',
    entityId: String(statement._id),
    teacherId: statement.teacherId,
    oldValue: { status: prev },
    newValue: { status: 'approved', approvedAmount: approvedAmt, netPayableAmount: net },
  }).catch(() => {});

  return statement;
}

async function disputePayrollStatement({ statementId, actor = {}, reason = '' } = {}) {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) throw makeError('Vui lòng nhập lý do khiếu nại / phản hồi bảng lương', 'REASON_REQUIRED', 400);

  const statement = await TeacherPayrollStatement.findById(statementId);
  if (!statement) throw makeError('Không tìm thấy bảng lương', 'PAYROLL_NOT_FOUND', 404);
  if (!['pending_review', 'approved'].includes(statement.status)) {
    throw makeError(`Không thể phản hồi bảng lương ở trạng thái "${statement.status}"`, 'PAYROLL_INVALID_TRANSITION', 409);
  }
  const prev = statement.status;
  statement.status = 'disputed';
  statement.disputeReason = cleanReason;
  statement.statusHistory.push({
    from: prev,
    to: 'disputed',
    actorId: String(actor?.id || actor?._id || ''),
    actorName: String(actor?.name || ''),
    reason: cleanReason,
    at: new Date(),
  });
  await statement.save();

  await writeAudit({
    action: 'payroll.disputed',
    actorUserId: String(actor?.id || actor?._id || ''),
    actorRole: String(actor?.role || ''),
    branchId: statement.branchId || null,
    entityType: 'TeacherPayrollStatement',
    entityId: String(statement._id),
    teacherId: statement.teacherId,
    oldValue: { status: prev },
    newValue: { status: 'disputed', reason: cleanReason },
  }).catch(() => {});

  return statement;
}

async function adjustPayrollStatement({ statementId, amount, reason = '', actor = {} } = {}) {
  const adjAmt = Number(amount);
  const cleanReason = String(reason || '').trim();
  if (!Number.isFinite(adjAmt) || adjAmt === 0) {
    throw makeError('Số tiền điều chỉnh phải khác 0', 'INVALID_ADJUSTMENT_AMOUNT', 400);
  }
  if (!cleanReason) {
    throw makeError('Bắt buộc nhập lý do điều chỉnh bảng lương', 'REASON_REQUIRED', 400);
  }

  const statement = await TeacherPayrollStatement.findById(statementId);
  if (!statement) throw makeError('Không tìm thấy bảng lương', 'PAYROLL_NOT_FOUND', 404);
  if (statement.status === 'locked') {
    throw makeError('Bảng lương đã khóa kỳ, không thể điều chỉnh', 'PAYROLL_LOCKED', 409);
  }

  const prev = statement.status;
  const baseAmt = Number(statement.approvedAmount || statement.calculatedAmount) || 0;
  const nextTotalAdjustment = (Number(statement.adjustmentAmount) || 0) + adjAmt;
  const nextNet = Math.max(0, baseAmt + nextTotalAdjustment);
  const paid = Number(statement.paidAmount) || 0;
  const nextRemaining = Math.max(0, nextNet - paid);

  statement.adjustments.push({
    amount: adjAmt,
    reason: cleanReason,
    actorId: String(actor?.id || actor?._id || ''),
    actorName: String(actor?.name || 'Admin'),
    createdAt: new Date(),
  });
  statement.adjustmentAmount = nextTotalAdjustment;
  statement.netPayableAmount = nextNet;
  statement.remainingAmount = nextRemaining;
  statement.status = nextRemaining === 0 && paid > 0 ? 'paid' : 'adjusted';
  statement.statusHistory.push({
    from: prev,
    to: statement.status,
    actorId: String(actor?.id || actor?._id || ''),
    actorName: String(actor?.name || 'Admin'),
    reason: `Điều chỉnh ${adjAmt > 0 ? '+' : ''}${adjAmt}: ${cleanReason}`,
    at: new Date(),
  });
  await statement.save();

  await writeAudit({
    action: 'payroll.adjusted',
    actorUserId: String(actor?.id || actor?._id || ''),
    actorRole: String(actor?.role || 'admin'),
    branchId: statement.branchId || null,
    entityType: 'TeacherPayrollStatement',
    entityId: String(statement._id),
    teacherId: statement.teacherId,
    oldValue: { status: prev, netPayableAmount: baseAmt },
    newValue: { status: statement.status, adjustmentAmount: nextTotalAdjustment, netPayableAmount: nextNet, reason: cleanReason },
  }).catch(() => {});

  return statement;
}

async function payPayrollStatement({
  statementId,
  amount = null,
  paymentMethod = 'bank_transfer',
  proofUrl = '',
  note = '',
  idempotencyKey = '',
  actor = {},
} = {}) {
  const statement = await TeacherPayrollStatement.findById(statementId);
  if (!statement) throw makeError('Không tìm thấy bảng lương', 'PAYROLL_NOT_FOUND', 404);

  const cleanKey = String(idempotencyKey || '').trim();
  if (cleanKey) {
    const dupPayout = (statement.payouts || []).find((p) => p.idempotencyKey === cleanKey);
    if (dupPayout) {
      const existingTx = dupPayout.transactionId
        ? await Transaction.findById(dupPayout.transactionId).lean().catch(() => null)
        : null;
      return { idempotent: true, statement, transaction: existingTx };
    }
  }

  if (!['approved', 'partially_paid', 'adjusted'].includes(statement.status)) {
    throw makeError(
      `Bảng lương ở trạng thái "${statement.status}" không thể chi trả (cần approved/partially_paid/adjusted)`,
      'PAYROLL_NOT_PAYABLE',
      409,
    );
  }

  const remainingBefore = Math.max(0, Number(statement.remainingAmount) || 0);
  const payAmt = amount != null ? Number(amount) : remainingBefore;
  if (!Number.isFinite(payAmt) || payAmt <= 0) {
    throw makeError('Số tiền chi trả phải lớn hơn 0', 'INVALID_PAYMENT_AMOUNT', 400);
  }
  if (payAmt > remainingBefore) {
    throw makeError(
      `Số tiền chi (${payAmt.toLocaleString('vi-VN')}đ) vượt quá số còn phải trả (${remainingBefore.toLocaleString('vi-VN')}đ)`,
      'PAYROLL_OVERPAYMENT',
      409,
    );
  }

  const teacher = await Teacher.findById(statement.teacherId);
  if (!teacher) throw makeError('Không tìm thấy giảng viên', 'TEACHER_NOT_FOUND', 404);

  const validMethod = ['bank_transfer', 'cash', 'vietqr', 'other'].includes(paymentMethod)
    ? paymentMethod
    : 'bank_transfer';

  const nextPaid = (Number(statement.paidAmount) || 0) + payAmt;
  const nextRemaining = Math.max(0, (Number(statement.netPayableAmount) || 0) - nextPaid);
  const isFinalPayment = nextRemaining === 0;
  const [yStr, mStr] = String(statement.month).split('-');
  const monthLabel = `Tháng ${Number(mStr)}/${yStr}`;

  let sessionDocs = [];
  let sessionNoMap = new Map();
  let studentCodeMap = new Map();
  if (isFinalPayment && Array.isArray(statement.sessionIds) && statement.sessionIds.length > 0) {
    sessionDocs = await Schedule.find({ _id: { $in: statement.sessionIds } }).lean();
    sessionNoMap = await buildSessionOrdinalMap(sessionDocs);
  }

  let createdTx = null;
  await runInMongoTransaction(async (session) => {
    const sessOpt = withSessionOpt(session);
    const txPayload = {
      teacherId: teacher._id,
      teacherName: teacher.name,
      teacherPhone: teacher.phone || '',
      branchId: statement.branchId || teacher.branchId || null,
      branchCode: statement.branchCode || teacher.branchCode || '',
      payrollStatementId: statement._id,
      approvedById: statement.approvedById || actorObjectId(actor),
      paidById: actorObjectId(actor),
      paymentMethod: validMethod,
      proofUrl: String(proofUrl || '').slice(0, 500),
      amount: payAmt,
      description: note || `Chi lương kỳ ${monthLabel}${isFinalPayment ? '' : ' (từng phần)'}`,
      month: monthLabel,
      status: 'confirmed',
      confirmedBy: String(actor?.name || 'Admin'),
      confirmedAt: new Date(),
      bankName: teacher.bankAccount?.bankName || '',
      bankAccount: teacher.bankAccount?.accountNumber || '',
      note: String(note || ''),
      paymentSessionIds: isFinalPayment ? (statement.sessionIds || []) : [],
      paymentSessionDetails: isFinalPayment
        ? buildPaymentSessionSnapshots(sessionDocs, payAmt, Number(statement.starBonusAmount) || 0, {
          sessionNoMap,
          studentCodeMap,
        })
        : [],
      sessionsCount: isFinalPayment ? (statement.sessionsCount || 0) : 0,
      starBonusAmount: isFinalPayment ? (Number(statement.starBonusAmount) || 0) : 0,
      starBonusMonths: isFinalPayment ? (statement.starBonusMonths || []) : [],
      teacherPaymentNoticePending: true,
      ...(cleanKey ? { idempotencyKey: cleanKey } : {}),
    };

    createdTx = session
      ? (await Transaction.create([txPayload], { session }))[0]
      : await Transaction.create(txPayload);

    await postSalary({
      teacher,
      amount: payAmt,
      transaction: createdTx,
      branchId: statement.branchId || teacher.branchId || null,
      idempotencyKey: `salary:tx:${createdTx._id}`,
      sourceRef: `payroll:${statement._id}:tx:${createdTx._id}`,
      actor,
      note: txPayload.description,
      metadata: {
        payrollStatementId: String(statement._id),
        month: statement.month,
        isFinalPayment,
        paymentMethod: validMethod,
      },
      session,
    });

    const prevStatus = statement.status;
    statement.paidAmount = nextPaid;
    statement.remainingAmount = nextRemaining;
    statement.status = isFinalPayment ? 'paid' : 'partially_paid';
    statement.payouts.push({
      transactionId: createdTx._id,
      amount: payAmt,
      paymentMethod: validMethod,
      proofUrl: String(proofUrl || '').slice(0, 500),
      note: String(note || ''),
      paidById: String(actor?.id || actor?._id || ''),
      paidByName: String(actor?.name || 'Admin'),
      paidAt: new Date(),
      idempotencyKey: cleanKey,
    });
    statement.statusHistory.push({
      from: prevStatus,
      to: statement.status,
      actorId: String(actor?.id || actor?._id || ''),
      actorName: String(actor?.name || 'Admin'),
      reason: `Chi trả ${payAmt.toLocaleString('vi-VN')}đ`,
      at: new Date(),
    });
    await statement.save(sessOpt);

    if (isFinalPayment && Array.isArray(statement.sessionIds) && statement.sessionIds.length > 0) {
      await Schedule.updateMany(
        { _id: { $in: statement.sessionIds }, is_paid_to_teacher: { $ne: true } },
        { $set: { is_paid_to_teacher: true, paymentStatus: 'paid' } },
        sessOpt,
      );
    }
    if (isFinalPayment && Array.isArray(statement.starBonusMonths) && statement.starBonusMonths.length > 0) {
      await Teacher.findByIdAndUpdate(
        teacher._id,
        { $addToSet: { starBonusPaidMonths: { $each: statement.starBonusMonths } } },
        sessOpt,
      );
    }
  });

  try { await cache.delByPrefix('bi:overview'); } catch { /* ignore */ }

  await writeAudit({
    action: 'payroll.paid',
    actorUserId: String(actor?.id || actor?._id || ''),
    actorRole: String(actor?.role || 'admin'),
    branchId: statement.branchId || null,
    entityType: 'TeacherPayrollStatement',
    entityId: String(statement._id),
    teacherId: statement.teacherId,
    oldValue: { remainingAmount: remainingBefore },
    newValue: {
      paidNow: payAmt,
      paidAmount: nextPaid,
      remainingAmount: nextRemaining,
      status: statement.status,
      transactionId: String(createdTx?._id || ''),
    },
  }).catch(() => {});

  return { idempotent: false, statement, transaction: createdTx };
}

async function lockPayrollStatement({ statementId, actor = {}, reason = '' } = {}) {
  const statement = await TeacherPayrollStatement.findById(statementId);
  if (!statement) throw makeError('Không tìm thấy bảng lương', 'PAYROLL_NOT_FOUND', 404);
  if (statement.status === 'locked') return statement;
  if (statement.status !== 'paid' && !(statement.status === 'approved' && Number(statement.remainingAmount) === 0)) {
    throw makeError('Chỉ được khóa kỳ sau khi đã thanh toán đủ (status = paid)', 'PAYROLL_NOT_PAID', 409);
  }
  const prev = statement.status;
  statement.status = 'locked';
  statement.lockedById = actorObjectId(actor);
  statement.lockedAt = new Date();
  statement.statusHistory.push({
    from: prev,
    to: 'locked',
    actorId: String(actor?.id || actor?._id || ''),
    actorName: String(actor?.name || 'Admin'),
    reason: String(reason || 'Khóa sổ kỳ lương'),
    at: new Date(),
  });
  await statement.save();

  await writeAudit({
    action: 'payroll.locked',
    actorUserId: String(actor?.id || actor?._id || ''),
    actorRole: String(actor?.role || 'admin'),
    branchId: statement.branchId || null,
    entityType: 'TeacherPayrollStatement',
    entityId: String(statement._id),
    teacherId: statement.teacherId,
    oldValue: { status: prev },
    newValue: { status: 'locked' },
  }).catch(() => {});

  return statement;
}

module.exports = {
  parseMonthWindowVn,
  generatePayrollStatement,
  submitPayrollStatement,
  approvePayrollStatement,
  disputePayrollStatement,
  adjustPayrollStatement,
  payPayrollStatement,
  lockPayrollStatement,
};
