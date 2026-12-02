/**
 * transactionRoutes.js - Quản lý phiếu chi lương giảng viên
 * Có branchFilter: STAFF chỉ thấy giao dịch của chi nhánh mình
 */
const express = require('express');
const router = express.Router();
const Transaction = require('../models/Transaction');
const Teacher = require('../models/Teacher');
const Schedule = require('../models/Schedule');
const { authMiddleware, checkPermission, isTeacher, branchFilter } = require('../middleware/auth');
const { canAccessBranch, resolveStrictBranchFilter } = require('../middleware/branchAccessHelper');
const cache = require('../utils/cache');
const { PERMISSIONS } = require('../constants/permissions');
const { policyShadowFinance } = require('../middleware/policyShadowFinance');
const { sanitizeRegex } = require('../middleware/sanitizeRegex');
const logger = require('../config/logger');
const { postSalary, voidLedgerEntry } = require('../services/ledgerService');
const {
  enrichTransactionsWithSessionDetails,
  buildTransactionsExportWorkbook,
} = require('../services/financePayoutDetailService');
const LedgerEntry = require('../models/LedgerEntry');
const { allowHardDeleteFinance } = require('../utils/financeFlags');
const { emitFinanceEvent, emitDataRefresh } = require('../utils/realtimeEmit');
const { notifyTeacherPaymentReceived, teacherPaymentNotice } = require('../services/teacherPaymentNotice');

async function resolveTransactionBranchId(tx) {
  if (tx?.branchId) return tx.branchId;
  const tid = tx?.teacherId?._id || tx?.teacherId;
  if (!tid) return null;
  const t = await Teacher.findById(tid).select('branchId').lean();
  return t?.branchId || null;
}

function buildTransactionFilter(req) {
  const { status, teacherId, month, branchId: queryBranch, branch_id, from, to } = req.query || {};
  const { filter: strictFilter, denied } = resolveStrictBranchFilter(req);
  if (denied) return { _id: { $in: [] } };

  const filter = { ...strictFilter };
  const branchParam = queryBranch || branch_id;
  if (branchParam && branchParam !== 'all' && !filter.branchId) {
    if (!canAccessBranch(req, branchParam)) {
      return { _id: { $in: [] } };
    }
    filter.branchId = branchParam;
  }
  if (status) filter.status = status;
  if (teacherId) filter.teacherId = teacherId;
  if (month) {
    const safeMonth = sanitizeRegex(String(month), 32);
    if (safeMonth) filter.month = { $regex: safeMonth, $options: 'i' };
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  return filter;
}

// ─── GET /api/transactions ─────────────────────────────────────────────────────
// Admin/Staff: Lấy giao dịch lương (STAFF chỉ thấy chi nhánh của mình)
router.get('/', [authMiddleware, branchFilter, policyShadowFinance('tx_list'), checkPermission(PERMISSIONS.MANAGE_FINANCE)], async (req, res) => {
  try {
    const { page, limit } = req.query;
    const filter = buildTransactionFilter(req);

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));
    const skip = (pageNum - 1) * limitNum;

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .populate('teacherId', 'name phone specialty bankAccount branchId branchCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Transaction.countDocuments(filter),
    ]);

    const enriched = await enrichTransactionsWithSessionDetails(transactions);

    res.json({
      success: true,
      count: enriched.length,
      total,
      page: pageNum,
      limit: limitNum,
      data: enriched,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── GET /api/transactions/export ─────────────────────────────────────────────
// Admin/Staff: Xuất Excel (.xlsx) đầy đủ chi tiết học viên, buổi thứ mấy, ngày học
router.get('/export', [authMiddleware, branchFilter, policyShadowFinance('tx_export'), checkPermission(PERMISSIONS.MANAGE_FINANCE)], async (req, res) => {
  try {
    const filter = buildTransactionFilter(req);
    const transactions = await Transaction.find(filter)
      .populate('teacherId', 'name phone specialty bankAccount branchId branchCode')
      .sort({ createdAt: -1 })
      .limit(5000)
      .lean();

    const enriched = await enrichTransactionsWithSessionDetails(transactions);
    const buffer = buildTransactionsExportWorkbook(enriched);
    const dateStamp = new Date().toISOString().split('T')[0];

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="BaoCaoLuongGV_ChiTiet_${dateStamp}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    logger.error('[TRANSACTIONS] export error:', err);
    res.status(500).json({ success: false, message: err.message || 'Lỗi xuất báo cáo lương GV' });
  }
});

// ─── GET /api/transactions/stats ──────────────────────────────────────────────
// Thống kê tài chính giảng viên (Admin/Staff, branch-aware)
router.get('/stats', [authMiddleware, branchFilter, policyShadowFinance('tx_stats'), checkPermission(PERMISSIONS.MANAGE_FINANCE)], async (req, res) => {
  try {
    // ⭐ Fix: branch-aware stats
    const matchFilter = { status: 'confirmed' };
    const pendingMatchFilter = { status: 'pending' };

    // STAFF chỉ thấy giao dịch của GV thuộc chi nhánh mình
    if (req.userBranchId) {
      // Lấy danh sách teacherIds thuộc chi nhánh
      const branchTeachers = await Teacher.find({ branchId: req.userBranchId }).select('_id').lean();
      const teacherIds = branchTeachers.map(t => t._id);
      matchFilter.teacherId = { $in: teacherIds };
      pendingMatchFilter.teacherId = { $in: teacherIds };
    } else if (req.query.branch_id && req.query.branch_id !== 'all') {
      const branchTeachers = await Teacher.find({ branchId: req.query.branch_id }).select('_id').lean();
      const teacherIds = branchTeachers.map(t => t._id);
      matchFilter.teacherId = { $in: teacherIds };
      pendingMatchFilter.teacherId = { $in: teacherIds };
    }

    const totalResult = await Transaction.aggregate([
      { $match: matchFilter },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    const pendingResult = await Transaction.aggregate([
      { $match: pendingMatchFilter },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);

    const totalPaid = totalResult[0]?.total || 0;
    const totalPending = pendingResult[0]?.total || 0;
    const countPending = await Transaction.countDocuments(pendingMatchFilter);
    const countTotal = await Transaction.countDocuments(
      req.userBranchId ? { teacherId: matchFilter.teacherId } : {}
    );

    res.json({
      success: true,
      data: { totalPaid, totalPending, countPending, countTotal },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── GET /api/transactions/teacher/:teacherId ──────────────────────────────────
// Giảng viên xem lịch sử nhận lương
router.get('/teacher/:teacherId', authMiddleware, branchFilter, policyShadowFinance('tx_teacher_history'), async (req, res) => {
  try {
    const isAdminOrStaff = req.user.role === 'admin' || req.user.role === 'staff';
    if (!isAdminOrStaff) {
      if (req.user.role !== 'teacher' || req.user.id !== req.params.teacherId) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền xem thông tin này' });
      }
    } else {
      if (req.user.adminRole === 'SUPPORT') {
        return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền xem dữ liệu lương giảng viên' });
      }
      const targetTeacher = await Teacher.findById(req.params.teacherId).select('branchId').lean();
      if (!targetTeacher) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy giảng viên' });
      }
      if (!canAccessBranch(req, targetTeacher.branchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xem giao dịch giảng viên chi nhánh khác' });
      }
    }
    const transactions = await Transaction.find({ teacherId: req.params.teacherId })
      .sort({ createdAt: -1 });
    res.json({ success: true, data: transactions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── GET /api/transactions/me/payment-notices ─────────────────────────────────
// GV: các phiếu lương đã xác nhận mà GV chưa xem popup (hiện lần lượt, mỗi phiếu một lần)
router.get('/me/payment-notices', authMiddleware, policyShadowFinance('tx_payment_notices'), async (req, res) => {
  try {
    if (req.user.role !== 'teacher') return res.json({ success: true, data: [] });
    const rows = await Transaction.find({
      teacherId: req.user.id,
      status: 'confirmed',
      teacherPaymentNoticePending: true,
    })
      .sort({ confirmedAt: 1, createdAt: 1 })
      .limit(20)
      .lean();
    res.json({ success: true, data: rows.map((row) => teacherPaymentNotice(row)) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── PUT /api/transactions/:id/payment-notice-seen ────────────────────────────
// GV đã xem popup thanh toán của phiếu này
router.put('/:id/payment-notice-seen', authMiddleware, policyShadowFinance('tx_payment_notice_seen'), async (req, res) => {
  try {
    if (req.user.role !== 'teacher') {
      return res.status(403).json({ success: false, message: 'Chỉ giảng viên mới xác nhận đã xem' });
    }
    await Transaction.updateOne(
      { _id: req.params.id, teacherId: req.user.id },
      { $set: { teacherPaymentNoticePending: false } },
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── POST /api/transactions/calculate ─────────────────────────────────────────
// Tính lương tự động theo buổi dạy đã hoàn thành trong tháng
router.post('/calculate', authMiddleware, branchFilter, policyShadowFinance('tx_calculate'), isTeacher, async (req, res) => {
  try {
    const { teacherId, month } = req.body;
    const isAdminOrStaff = req.user.role === 'admin' || req.user.role === 'staff';

    // Nếu không phải Admin/Staff, chỉ được tự tính lương của chính mình
    if (!isAdminOrStaff && String(req.user.id) !== String(teacherId)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này' });
    }
    if (isAdminOrStaff && req.user.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền tính lương giảng viên' });
    }
    // month: "YYYY-MM"
    if (!teacherId || !month) {
      return res.status(400).json({ success: false, message: 'Cần teacherId và month (YYYY-MM)' });
    }

    const teacher = await Teacher.findById(teacherId);
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giảng viên' });
    }
    if (isAdminOrStaff && !canAccessBranch(req, teacher.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền tính lương giảng viên chi nhánh khác' });
    }

    const [year, m] = String(month).split('-').map(Number);
    if (!Number.isInteger(year) || !Number.isInteger(m) || m < 1 || m > 12) {
      return res.status(400).json({ success: false, message: 'Định dạng tháng không hợp lệ (YYYY-MM)' });
    }
    const { sumSessionAmounts, PAYABLE_CONFIRM_FILTER } = require('../services/teacherPayrollSummaryService');
    const startDate = new Date(Date.UTC(year, m - 1, 1, -7, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, m, 1, -7, 0, 0, 0));

    // Lấy toàn bộ buổi completed đủ điều kiện trong tháng (múi giờ VN) để phân tách đã trả vs chưa trả
    const eligibleSessions = await Schedule.find({
      teacherId,
      status: 'completed',
      studentConfirmStatus: PAYABLE_CONFIRM_FILTER,
      date: { $gte: startDate, $lt: endDate },
    })
      .select('salaryRateSnapshot is_paid_to_teacher')
      .lean();

    const unpaidSessions = eligibleSessions.filter((s) => !s.is_paid_to_teacher);
    const completedSessions = unpaidSessions.length;
    const totalSessionsInMonth = eligibleSessions.length;
    const salaryPerSession = teacher.baseSalaryPerSession || 0;
    const totalAmount = sumSessionAmounts(unpaidSessions, teacher);
    const grossEarnedAmount = sumSessionAmounts(eligibleSessions, teacher);
    const monthLabel = `Tháng ${m}/${year}`;

    res.json({
      success: true,
      data: {
        teacherId,
        teacherName: teacher.name,
        month: monthLabel,
        completedSessions,
        totalSessionsInMonth,
        unpaidSessionsCount: completedSessions,
        alreadyPaidSessionsCount: totalSessionsInMonth - completedSessions,
        salaryPerSession,
        totalAmount,
        grossEarnedAmount,
        bankAccount: teacher.bankAccount,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── POST /api/transactions ────────────────────────────────────────────────────
// Admin tạo phiếu chi lương cho giảng viên
router.post('/', authMiddleware, branchFilter, policyShadowFinance('tx_create'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res) => {
  try {
    const { teacherId, amount, description, month, note } = req.body;

    if (!teacherId || !(Number(amount) > 0)) {
      return res.status(400).json({ success: false, message: 'Thiếu teacherId hoặc amount không hợp lệ' });
    }

    const teacher = await Teacher.findById(teacherId);
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giảng viên' });
    }
    if (!canAccessBranch(req, teacher.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền tạo phiếu chi cho giảng viên chi nhánh khác' });
    }

    const numAmount = Number(amount);
    const transaction = await Transaction.create({
      teacherId,
      teacherName: teacher.name,
      teacherPhone: teacher.phone || '',
      amount: numAmount,
      description: description || `Thù lao giảng dạy ${month || ''}`,
      month: month || '',
      note: note || '',
      bankName: teacher.bankAccount?.bankName || '',
      bankAccount: teacher.bankAccount?.accountNumber || '',
      // Gắn branchId từ teacher để filter sau này
      branchId: teacher.branchId || null,
      branchCode: teacher.branchCode || '',
      status: 'pending',
    });

    // Thông báo real-time cho giảng viên
    const io = req.app.get('io');
    if (io) {
      const NotificationService = require('../services/NotificationService');
      await NotificationService.send(io, {
        type: 'FINANCE',
        title: '💵 Phiếu chi lương mới',
        content: `Admin đã tạo phiếu chi ${numAmount.toLocaleString('vi-VN')}đ cho tháng ${month || ''}`,
        receivers: teacherId.toString(),
        payload: { transactionId: transaction._id },
        link: '/teacher/finance'
      });

      emitDataRefresh(io, { type: 'transaction', id: transaction._id }, {
        branchId: teacher.branchId,
        userIds: [teacherId],
      });
    }

    res.status(201).json({ success: true, data: transaction });
  } catch (err) {
    logger.error('[TRANSACTIONS] Create error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── PUT /api/transactions/:id/confirm ────────────────────────────────────────
// Admin xác nhận đã thanh toán lương
router.put('/:id/confirm', authMiddleware, branchFilter, policyShadowFinance('tx_confirm'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res) => {
  try {
    const previous = await Transaction.findById(req.params.id).lean();
    if (!previous) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' });
    }

    const txBranchId = await resolveTransactionBranchId(previous);
    if (!canAccessBranch(req, txBranchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xác nhận giao dịch chi nhánh khác' });
    }

    if (previous.status === 'cancelled') {
      return res.status(409).json({ success: false, message: 'Không thể xác nhận phiếu chi đã hủy' });
    }
    if (previous.status === 'confirmed') {
      return res.json({ success: true, data: previous, idempotent: true });
    }

    // Luôn lấy người xác nhận từ tài khoản đã xác thực, không tin req.body.confirmedBy
    const confirmedBy = req.user?.name || req.user?.id || 'Admin';

    const transaction = await Transaction.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      {
        $set: {
          status: 'confirmed',
          confirmedBy,
          confirmedAt: new Date(),
          teacherPaymentNoticePending: true,
          ...(previous.branchId ? {} : { branchId: txBranchId || null }),
        },
      },
      { returnDocument: 'after' }
    ).populate('teacherId', 'name phone branchId branchCode');

    if (!transaction) {
      const latest = await Transaction.findById(req.params.id).lean();
      if (latest?.status === 'confirmed') {
        return res.json({ success: true, data: latest, idempotent: true });
      }
      return res.status(409).json({ success: false, message: 'Trạng thái phiếu chi đã thay đổi' });
    }

    try {
      const teacherDoc = transaction.teacherId?._id
        ? transaction.teacherId
        : await Teacher.findById(transaction.teacherId).lean();
      await postSalary({
        teacher: teacherDoc,
        amount: transaction.amount,
        transaction,
        branchId: teacherDoc?.branchId || transaction.branchId || null,
        idempotencyKey: `salary:tx:${transaction._id}`,
        sourceRef: `tx:${transaction._id}`,
        actor: { id: req.user?.id || '', role: req.user?.role || 'admin', name: confirmedBy },
        note: transaction.description || `Chi lương ${transaction.month || ''}`,
      });
    } catch (ledgerErr) {
      logger.error('[TRANSACTIONS] salary ledger on confirm FAILED - rollback: %s', ledgerErr.message);
      try {
        await Transaction.findByIdAndUpdate(transaction._id, {
          status: 'pending',
          confirmedBy: '',
          confirmedAt: null,
          teacherPaymentNoticePending: false,
        });
      } catch (rbErr) {
        logger.error('[TRANSACTIONS] confirm rollback failed: %s', rbErr.message);
      }
      return res.status(500).json({
        success: false,
        message: 'Ghi sổ lương thất bại - phiếu vẫn pending. Thử lại.',
      });
    }

    await cache.delByPrefix('bi:overview').catch(() => {});

    // Thông báo real-time cho giảng viên
    const io = req.app.get('io');
    if (io) {
      const NotificationService = require('../services/NotificationService');
      await NotificationService.send(io, {
        type: 'FINANCE',
        title: '✅ Lương đã được thanh toán',
        content: `Đã xác nhận thanh toán ${transaction.amount.toLocaleString('vi-VN')}đ cho ${transaction.month}`,
        receivers: transaction.teacherId._id.toString(),
        link: '/teacher/finance'
      });

      const branchId = transaction.branchId
        || transaction.teacherId?.branchId
        || null;
      const teacherUid = transaction.teacherId?._id || transaction.teacherId;
      emitFinanceEvent(io, { branchId, userIds: teacherUid ? [teacherUid] : [] }, 'revenue:updated', {
        amount: transaction.amount,
        type: 'salary',
      });
      emitDataRefresh(io, { type: 'transaction', id: transaction._id }, {
        branchId,
        userIds: teacherUid ? [teacherUid] : [],
      });
      notifyTeacherPaymentReceived(io, transaction);
    }

    res.json({ success: true, data: transaction });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── PUT /api/transactions/:id/cancel ─────────────────────────────────────────
router.put('/:id/cancel', authMiddleware, branchFilter, policyShadowFinance('tx_cancel'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res) => {
  try {
    const prev = await Transaction.findById(req.params.id);
    if (!prev) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' });
    }
    const txBranchId = await resolveTransactionBranchId(prev);
    if (!canAccessBranch(req, txBranchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền hủy giao dịch chi nhánh khác' });
    }
    if (prev.status === 'cancelled') {
      return res.json({ success: true, data: prev, idempotent: true });
    }

    const transaction = await Transaction.findOneAndUpdate(
      { _id: req.params.id, status: { $ne: 'cancelled' } },
      { $set: { status: 'cancelled', teacherPaymentNoticePending: false } },
      { returnDocument: 'after' }
    );
    if (!transaction) {
      const latest = await Transaction.findById(req.params.id).lean();
      return res.json({ success: true, data: latest || prev, idempotent: true });
    }

    // H8: hủy phiếu confirmed → void SALARY ledger
    if (prev.status === 'confirmed') {
      try {
        const salaryEntry = await LedgerEntry.findOne({
          type: 'salary',
          status: 'posted',
          $or: [
            { sourceRef: `tx:${prev._id}` },
            { idempotencyKey: `salary:tx:${prev._id}` },
            { 'metadata.transactionId': String(prev._id) },
          ],
        });
        if (salaryEntry) {
          await voidLedgerEntry({
            entryId: salaryEntry._id,
            reason: `Hủy phiếu chi ${prev._id}`,
            actor: { id: req.user?.id || '', role: req.user?.role || 'admin' },
            createReversal: true,
          });
        }
      } catch (voidErr) {
        logger.error('[TRANSACTIONS] void salary on cancel: %s', voidErr.message);
        // Không rollback cancel phiếu - admin có thể void tay; log để reconcile
      }
    }

    // Giải phóng các buổi dạy & thưởng sao đã khóa bởi phiếu chi này để tránh mất quyền nhận lương
    if (Array.isArray(prev.paymentSessionIds) && prev.paymentSessionIds.length > 0) {
      await Schedule.updateMany(
        { _id: { $in: prev.paymentSessionIds }, is_paid_to_teacher: true },
        { $set: { is_paid_to_teacher: false, paymentStatus: 'pending' } },
      ).catch((rbErr) => logger.error('[TRANSACTIONS] release sessions on cancel failed: %s', rbErr.message));
    }
    if (Array.isArray(prev.starBonusMonths) && prev.starBonusMonths.length > 0 && prev.teacherId) {
      await Teacher.findByIdAndUpdate(prev.teacherId, {
        $pull: { starBonusPaidMonths: { $in: prev.starBonusMonths } },
      }).catch((rbErr) => logger.error('[TRANSACTIONS] release starBonusPaidMonths on cancel failed: %s', rbErr.message));
    }

    await cache.delByPrefix('bi:overview').catch(() => {});

    const io = req.app.get('io');
    if (io) {
      const teacherUid = prev.teacherId?._id || prev.teacherId;
      emitFinanceEvent(io, { branchId: txBranchId, userIds: teacherUid ? [teacherUid] : [] }, 'teacher:financeUpdated', {
        teacherId: String(teacherUid || ''),
        message: 'Một phiếu chi lương đã bị hủy; các buổi học được mở lại để quyết toán.',
      });
      emitDataRefresh(io, { type: 'transaction', id: prev._id }, {
        branchId: txBranchId,
        userIds: teacherUid ? [teacherUid] : [],
      });
    }

    res.json({ success: true, data: transaction });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── DELETE /api/transactions/:id ────────────────────────────────────────────
// P3: cấm hard-delete phiếu đã confirmed; chỉ cho phép khi FINANCE_ALLOW_HARD_DELETE=true
router.delete('/:id', authMiddleware, branchFilter, policyShadowFinance('tx_delete'), checkPermission(PERMISSIONS.MANAGE_FINANCE), async (req, res) => {
  try {
    const transaction = await Transaction.findById(req.params.id);
    if (!transaction) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' });
    }
    const txBranchId = await resolveTransactionBranchId(transaction);
    if (!canAccessBranch(req, txBranchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xóa giao dịch chi nhánh khác' });
    }
    if (transaction.status === 'confirmed' && !allowHardDeleteFinance()) {
      return res.status(405).json({
        success: false,
        message: 'Không được xóa phiếu lương đã xác nhận. Hãy hủy (cancel) hoặc void ledger.',
      });
    }
    if (!allowHardDeleteFinance() && transaction.status !== 'pending' && transaction.status !== 'cancelled') {
      return res.status(405).json({
        success: false,
        message: 'Hard-delete bị tắt. Dùng PUT /cancel.',
      });
    }
    await Transaction.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Đã xóa giao dịch' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
