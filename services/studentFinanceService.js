/**
 * studentFinanceService - extracted money mutations (keep route URLs stable).
 * Live path helpers used by routes/studentRoutes.js
 */
const Student = require('../models/Student');
const Schedule = require('../models/Schedule');
const Transaction = require('../models/Transaction');
const Teacher = require('../models/Teacher');
const { postRefund, postSalary } = require('./ledgerService');
const { syncStudentFromPrimaryEnrollment, studentMatchesTeacher } = require('./enrollmentService');
const {
  buildSessionOrdinalMap,
  buildPaymentSessionSnapshots,
} = require('./financePayoutDetailService');
const { sumSessionAmounts } = require('./teacherPayrollSummaryService');
const { getVnParts } = require('../utils/vnTimezone');
const { runInMongoTransaction, withSessionOpt } = require('../utils/mongoTransaction');
const logger = require('../config/logger');

const PAYABLE_CONFIRM_FILTER = { $nin: ['pending', 'disputed', 'confirm_expired', 'admin_rejected'] };

async function refundStudentTuition({
  studentId,
  enrollmentId = null,
  amount,
  note = 'Hoàn tiền / hủy xác nhận thanh toán',
  refundId = '',
  actor = {},
  reqMeta = {},
}) {
  const student = await Student.findById(studentId);
  if (!student) {
    const err = new Error('Không tìm thấy học viên');
    err.status = 404;
    throw err;
  }

  const targetEnrollment = enrollmentId && Array.isArray(student.enrollments)
    ? student.enrollments.find((e) => e && String(e._id) === String(enrollmentId))
    : null;
  if (enrollmentId && !targetEnrollment) {
    const err = new Error('Không tìm thấy khóa đăng ký cần hoàn tiền');
    err.status = 404;
    throw err;
  }

  const prevPaidAmount = Number(student.paidAmount) || 0;
  const fallbackPrice = targetEnrollment
    ? (Number(targetEnrollment.price) || Number(student.price) || 0)
    : (Number(student.price) || 0);
  const available = prevPaidAmount > 0
    ? (targetEnrollment ? Math.min(prevPaidAmount, Number(targetEnrollment.price) || prevPaidAmount) : prevPaidAmount)
    : ((targetEnrollment ? targetEnrollment.paid : student.paid) ? fallbackPrice : 0);

  if (!(targetEnrollment ? targetEnrollment.paid : student.paid) || !(available > 0)) {
    const err = new Error('Học viên/khóa học chưa thanh toán - không thể hoàn');
    err.status = 409;
    throw err;
  }

  let refundAmt = available;
  let partial = false;
  if (amount !== undefined && amount !== null && amount !== '') {
    refundAmt = Number(amount);
    if (!(refundAmt > 0) || Number.isNaN(refundAmt) || refundAmt !== Math.round(refundAmt)) {
      const err = new Error('Số tiền hoàn không hợp lệ (VND nguyên)');
      err.status = 400;
      throw err;
    }
    if (refundAmt > available) {
      const err = new Error(
        `Số tiền hoàn (${refundAmt.toLocaleString('vi-VN')}đ) vượt quá đã thanh toán (${available.toLocaleString('vi-VN')}đ)`
      );
      err.status = 400;
      throw err;
    }
    partial = refundAmt < (prevPaidAmount > 0 ? prevPaidAmount : available);
  } else if (targetEnrollment && prevPaidAmount > available) {
    partial = true;
  }

  const oldSnapshot = {
    paid: !!student.paid,
    paidAmount: prevPaidAmount > 0 ? prevPaidAmount : available,
    paidAt: student.paidAt || null,
    paidNote: student.paidNote || '',
    paymentMethod: student.paymentMethod || '',
    status: student.status || '',
    course: student.course || '',
    price: Number(student.price) || 0,
    teacherId: student.teacherId || null,
    teacherName: student.teacherName || '',
    completedSessions: Number(student.completedSessions) || 0,
    remainingSessions: Number(student.remainingSessions) || 0,
    totalSessions: Number(student.totalSessions) || 12,
    enrollments: Array.isArray(student.enrollments)
      ? student.enrollments.map((e) => (typeof e?.toObject === 'function' ? e.toObject() : { ...e }))
      : [],
  };
  const remainingAfter = partial ? Math.max(0, (prevPaidAmount > 0 ? prevPaidAmount : available) - refundAmt) : 0;
  const stableRefundId = String(refundId || '').trim()
    || `auto:${student._id}:${enrollmentId ? `${enrollmentId}:` : ''}${Date.now()}:${refundAmt}`;

  if (!(prevPaidAmount > 0) && student.paid && fallbackPrice > 0) {
    await Student.updateOne(
      { _id: student._id, paid: true, $or: [{ paidAmount: 0 }, { paidAmount: null }, { paidAmount: { $exists: false } }] },
      { $set: { paidAmount: fallbackPrice } }
    );
  }

  const claimUpdate = partial
    ? { $inc: { paidAmount: -refundAmt }, $set: { paidNote: note } }
    : {
      $set: {
        paid: false,
        paidAmount: 0,
        paidAt: null,
        paidNote: note,
        paymentMethod: '',
      },
    };

  return runInMongoTransaction(async (session) => {
    const sessOpt = withSessionOpt(session);
    const claimed = await Student.findOneAndUpdate(
      { _id: student._id, paid: true, paidAmount: { $gte: refundAmt } },
      claimUpdate,
      { returnDocument: 'after', ...sessOpt }
    );
    if (!claimed) {
      const err = new Error('Không thể hoàn - số dư đã thay đổi hoặc đang được xử lý bởi request khác');
      err.status = 409;
      throw err;
    }

    let revokedTeacherIds = [];
    if (claimed.enrollments?.length) {
      const candidateTids = new Set();
      if (claimed.teacherId) candidateTids.add(String(claimed.teacherId));
      const shouldRevokeAll = !partial && !enrollmentId;
      const fullTargetRefund = Boolean(enrollmentId) && refundAmt >= (Number(targetEnrollment?.price) || available);
      claimed.enrollments.forEach((e) => {
        if (!e) return;
        if (e.teacherId) candidateTids.add(String(e.teacherId));
        const isMatch = enrollmentId ? String(e._id) === String(enrollmentId) : true;
        if ((shouldRevokeAll || (fullTargetRefund && isMatch)) && e.paid) {
          e.paid = false;
          e.paidAt = undefined;
          e.learningAccess = false;
          e.status = 'refunded';
        }
      });
      if (shouldRevokeAll || fullTargetRefund) {
        syncStudentFromPrimaryEnrollment(claimed);
        claimed.markModified('enrollments');
        await claimed.save({ validateModifiedOnly: true, ...sessOpt });
        revokedTeacherIds = [...candidateTids].filter((tid) => !studentMatchesTeacher(claimed, tid));
        if (revokedTeacherIds.length) {
          await Teacher.updateMany(
            { _id: { $in: revokedTeacherIds } },
            { $pull: { assignedStudents: claimed._id } },
            sessOpt,
          ).catch(() => {});
        }
      }
    }

    const rollbackStudentSnapshot = async () => {
      if (session) return;
      await Student.findByIdAndUpdate(student._id, {
        $set: {
          paid: oldSnapshot.paid,
          paidAmount: oldSnapshot.paidAmount,
          paidAt: oldSnapshot.paidAt,
          paidNote: oldSnapshot.paidNote,
          paymentMethod: oldSnapshot.paymentMethod,
          status: oldSnapshot.status,
          course: oldSnapshot.course,
          price: oldSnapshot.price,
          teacherId: oldSnapshot.teacherId,
          teacherName: oldSnapshot.teacherName,
          completedSessions: oldSnapshot.completedSessions,
          remainingSessions: oldSnapshot.remainingSessions,
          totalSessions: oldSnapshot.totalSessions,
          enrollments: oldSnapshot.enrollments,
        },
      });
      if (revokedTeacherIds.length) {
        await Teacher.updateMany(
          { _id: { $in: revokedTeacherIds } },
          { $addToSet: { assignedStudents: claimed._id } },
        ).catch(() => {});
      }
    };

    try {
      const posted = await postRefund({
        student: claimed,
        amount: refundAmt,
        courseName: targetEnrollment?.courseName || claimed.course,
        enrollmentId: targetEnrollment?._id || enrollmentId || null,
        sourceRef: `refund:student:${claimed._id}:${stableRefundId}`,
        idempotencyKey: `refund:student:${claimed._id}:${stableRefundId}`,
        actor,
        note,
        metadata: {
          partial,
          remaining: remainingAfter,
          refundId: stableRefundId,
          ...(enrollmentId ? { enrollmentId: String(enrollmentId) } : {}),
        },
        reqMeta,
        session,
      });
      if (!posted?.created) {
        await rollbackStudentSnapshot();
        return {
          idempotent: true,
          student: claimed,
          refundedAmount: refundAmt,
          partial,
          remainingPaidAmount: remainingAfter,
          ledgerEntryId: posted?.entry?._id || null,
          oldSnapshot,
        };
      }
      return {
        idempotent: false,
        student: claimed,
        refundedAmount: refundAmt,
        partial,
        remainingPaidAmount: Number(claimed.paidAmount) || 0,
        ledgerEntryId: posted?.entry?._id || null,
        oldSnapshot,
        revokedTeacherIds,
      };
    } catch (ledgerErr) {
      logger.error('[studentFinance] refund ledger FAILED - rollback: %s', ledgerErr.message);
      await rollbackStudentSnapshot().catch(() => {});
      throw ledgerErr;
    }
  }, { logger });
}

async function payTeacherForStudent({
  studentId,
  action = 'PARTIAL',
  idempotencyKey = '',
  actor = {},
}) {
  const student = await Student.findById(studentId);
  if (!student) {
    const err = new Error('Không tìm thấy học viên');
    err.status = 404;
    throw err;
  }
  if (!student.teacherId) {
    const err = new Error('Học viên chưa có giảng viên');
    err.status = 400;
    throw err;
  }

  const teacher = await Teacher.findById(student.teacherId);
  if (!teacher) {
    const err = new Error('Không tìm thấy giảng viên');
    err.status = 404;
    throw err;
  }

  const salaryPerSession = Number(teacher.baseSalaryPerSession) || 0;

  // Chỉ buổi do đúng giảng viên này dạy, đã completed và đủ điều kiện xác nhận.
  const pendingSessions = await Schedule.find({
    studentId,
    teacherId: teacher._id,
    status: 'completed',
    is_paid_to_teacher: { $ne: true },
    studentConfirmStatus: PAYABLE_CONFIRM_FILTER,
  })
    .sort({ date: 1, createdAt: 1 })
    .select('_id studentId studentName enrollmentId courseId date startTime endTime course salaryRateSnapshot')
    .lean();

  if (pendingSessions.length <= 0) {
    const otherTeacherCount = await Schedule.countDocuments({
      studentId,
      status: 'completed',
      is_paid_to_teacher: { $ne: true },
      studentConfirmStatus: PAYABLE_CONFIRM_FILTER,
      teacherId: { $ne: teacher._id },
    });
    const err = new Error(otherTeacherCount > 0
      ? 'Các buổi chưa trả lương thuộc giảng viên đã dạy trước. Thanh toán tại sổ lương của giảng viên đó.'
      : 'Không có buổi hoàn thành hợp lệ chưa thanh toán');
    err.status = 409;
    throw err;
  }

  if (sumSessionAmounts(pendingSessions, teacher) <= 0 && salaryPerSession <= 0) {
    const err = new Error('Giảng viên chưa được cấu hình mức lương/buổi');
    err.status = 400;
    throw err;
  }

  const key = String(idempotencyKey || '').trim()
    || `pay-teacher:${studentId}:${action}:${pendingSessions.map((s) => String(s._id)).join(',')}`;

  const existingTx = await Transaction.findOne({ idempotencyKey: key }).lean();
  if (existingTx) {
    return { idempotent: true, transaction: existingTx, student, teacher, paidSessions: 0, amount: existingTx.amount };
  }

  const claimedSessions = [];
  for (const s of pendingSessions) {
    const updated = await Schedule.findOneAndUpdate(
      {
        _id: s._id,
        teacherId: teacher._id,
        status: 'completed',
        is_paid_to_teacher: { $ne: true },
        studentConfirmStatus: PAYABLE_CONFIRM_FILTER,
      },
      { $set: { is_paid_to_teacher: true, paymentStatus: 'paid' } },
      { returnDocument: 'after' },
    ).lean();
    if (updated) claimedSessions.push(updated);
  }

  const actualCount = claimedSessions.length;
  const sessionIds = claimedSessions.map((s) => s._id);
  if (actualCount <= 0) {
    const err = new Error('Các buổi đã được thanh toán bởi yêu cầu khác');
    err.status = 409;
    throw err;
  }

  const amount = sumSessionAmounts(claimedSessions, teacher);
  const sessionNoMap = await buildSessionOrdinalMap(claimedSessions);
  const prevTeacherPaymentStatus = student.teacher_payment_status;

  if (action === 'PAID_IN_ADVANCE') {
    student.teacher_payment_status = 'PAID_IN_ADVANCE';
    await student.save({ validateModifiedOnly: true });
  } else if (student.teacher_payment_status === 'UNPAID') {
    student.teacher_payment_status = 'PARTIAL';
    await student.save({ validateModifiedOnly: true });
  }

  const now = new Date();
  const vnNow = getVnParts(now);
  const monthLabel = `Tháng ${vnNow.month}/${vnNow.year}`;
  const defaultDesc = action === 'PAID_IN_ADVANCE'
    ? `Trả trước / thanh toán theo HV ${student.name} (${actualCount} buổi)`
    : `Thù lao ${actualCount} buổi - HV ${student.name}`;

  const studentCodeMap = new Map([[String(student._id), String(student.studentCode || '')]]);

  let transaction = null;
  try {
    await runInMongoTransaction(async (session) => {
      const txPayload = {
        teacherId: teacher._id,
        teacherName: teacher.name,
        teacherPhone: teacher.phone || '',
        branchId: teacher.branchId || student.branchId || null,
        branchCode: teacher.branchCode || student.branchCode || '',
        amount,
        description: defaultDesc,
        month: monthLabel,
        status: 'confirmed',
        confirmedBy: actor.name || 'Admin',
        confirmedAt: now,
        bankName: teacher.bankAccount?.bankName || '',
        bankAccount: teacher.bankAccount?.accountNumber || '',
        note: `student:${studentId}`,
        paymentSessionIds: sessionIds,
        paymentSessionDetails: buildPaymentSessionSnapshots(claimedSessions, amount, 0, {
          sessionNoMap,
          studentCodeMap,
        }),
        idempotencyKey: key,
        sessionsCount: actualCount,
        teacherPaymentNoticePending: true,
      };
      transaction = session
        ? (await Transaction.create([txPayload], { session }))[0]
        : await Transaction.create(txPayload);
      await postSalary({
        teacher,
        amount,
        transaction,
        branchId: teacher.branchId || student.branchId || null,
        idempotencyKey: `salary:tx:${transaction._id}`,
        sourceRef: `tx:${transaction._id}`,
        actor,
        note: defaultDesc,
        metadata: {
          studentId: String(student._id),
          sessionsCount: actualCount,
          sessionIds: sessionIds.map(String),
          action,
        },
        session,
      });
    }, { logger });
  } catch (finErr) {
    logger.error('[studentFinance] pay-teacher FAILED - rollback: %s', finErr.message);
    if (sessionIds.length > 0) {
      await Schedule.updateMany(
        { _id: { $in: sessionIds }, is_paid_to_teacher: true },
        { $set: { is_paid_to_teacher: false, paymentStatus: 'pending' } }
      ).catch(() => {});
    }
    if (transaction?._id) {
      await Transaction.findByIdAndUpdate(transaction._id, {
        status: 'cancelled',
        teacherPaymentNoticePending: false,
      }).catch(() => {});
    }
    if (student.teacher_payment_status !== prevTeacherPaymentStatus) {
      await Student.findByIdAndUpdate(student._id, {
        $set: { teacher_payment_status: prevTeacherPaymentStatus },
      }).catch(() => {});
    }
    const err = new Error('Ghi sổ lương thất bại - đã rollback buổi dạy');
    err.status = 500;
    throw err;
  }

  return {
    idempotent: false,
    student,
    teacher,
    paidSessions: actualCount,
    amount,
    transaction,
    action,
    defaultDesc,
  };
}

module.exports = {
  refundStudentTuition,
  payTeacherForStudent,
};
