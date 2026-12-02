/**
 * financeRoutes - Ledger SoT (P0–P4).
 */
const express = require('express');
const router = express.Router();
const { authMiddleware, checkAnyPermission, checkPermission, branchFilter } = require('../middleware/auth');
const { canAccessBranch, resolveStrictBranchFilter, isPlatformSuperOrHighAdmin } = require('../middleware/branchAccessHelper');
const { PERMISSIONS } = require('../constants/permissions');
const { policyShadowFinance } = require('../middleware/policyShadowFinance');
const {
  sumFinancialRevenue,
  listLedgerEntries,
  listAllLedgerEntriesForExport,
  getStudentFinanceCard,
  voidLedgerEntry,
  reconciliationReport,
  rebuildDailySnapshots,
  syncStudentFinanceCache,
  postDiscount,
  healOrphanEnrollmentPayments,
} = require('../services/ledgerService');
const { buildLedgerExportWorkbook } = require('../services/financePayoutDetailService');
const { buildFourWayReconciliation } = require('../services/fourWayReconciliationService');
const Student = require('../models/Student');
const LedgerEntry = require('../models/LedgerEntry');
const logger = require('../config/logger');
const { isLedgerSot } = require('../utils/financeFlags');

const readGuard = (action) => [
  authMiddleware,
  branchFilter,
  policyShadowFinance(action),
  checkAnyPermission(PERMISSIONS.MANAGE_FINANCE, PERMISSIONS.VIEW_BRANCH_REVENUE),
];

const manageGuard = (action) => [
  authMiddleware,
  branchFilter,
  policyShadowFinance(action),
  checkPermission(PERMISSIONS.MANAGE_FINANCE),
];

function resolveBranchId(req) {
  if (req.user?.adminRole === 'SUPPORT') {
    return { denied: true, forbidden: true, branchId: null };
  }
  const { denied, filter } = resolveStrictBranchFilter(req);
  if (denied) {
    return { denied: true, forbidden: false, branchId: null };
  }
  const q = req.query.branchId;
  if (filter?.branchId && typeof filter.branchId !== 'object') {
    if (q && q !== 'all' && String(q) !== String(filter.branchId)) {
      return { denied: true, forbidden: true, branchId: null };
    }
    return { denied: false, forbidden: false, branchId: String(filter.branchId) };
  }
  if (q && q !== 'all') {
    if (!canAccessBranch(req, q)) {
      return { denied: true, forbidden: true, branchId: null };
    }
    return { denied: false, forbidden: false, branchId: String(q) };
  }
  return { denied: false, forbidden: false, branchId: null };
}

function actorOf(req) {
  return {
    id: req.user?.id || req.user?._id || '',
    name: req.user?.name || '',
    role: req.user?.role || '',
  };
}

// GET /api/finance/summary
router.get('/summary', readGuard('summary'), async (req, res) => {
  try {
    const scope = resolveBranchId(req);
    if (scope.forbidden) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem tài chính chi nhánh này' });
    }
    if (scope.denied) {
      return res.json({
        success: true,
        data: {
          source: 'ledger',
          ledgerSot: isLedgerSot(),
          branchId: 'none',
          from: req.query.from || null,
          to: req.query.to || null,
          payments: 0,
          refunds: 0,
          net: 0,
          costs: 0,
          profit: 0,
          adjustments: 0,
          paymentCount: 0,
          refundCount: 0,
        },
      });
    }
    const branchId = scope.branchId;
    const from = req.query.from || null;
    const to = req.query.to || null;
    const studentId = req.query.studentId || null;
    const ecosystem = req.query.ecosystem || 'center';
    const includeSimulated = req.query.includeSimulated === 'true';

    if (studentId) {
      const stu = await Student.findById(studentId).select('branchId').lean();
      if (stu && !canAccessBranch(req, stu.branchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xem tài chính học viên chi nhánh khác' });
      }
    }

    const ledger = await sumFinancialRevenue({ branchId, from, to, studentId, ecosystem, includeSimulated });

    return res.json({
      success: true,
      data: {
        source: 'ledger',
        ledgerSot: isLedgerSot(),
        ecosystem,
        includeSimulated,
        branchId: branchId || 'all',
        from,
        to,
        payments: ledger.payments,
        refunds: ledger.refunds,
        discounts: ledger.discounts || 0,
        net: ledger.net,
        costs: ledger.costs,
        profit: ledger.profit,
        adjustments: ledger.adjustments,
        paymentCount: ledger.paymentCount,
        refundCount: ledger.refundCount,
      },
    });
  } catch (err) {
    logger.error('[FINANCE] summary error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// GET /api/finance/ledger
router.get('/ledger', readGuard('ledger_list'), async (req, res) => {
  try {
    const scope = resolveBranchId(req);
    if (scope.forbidden) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem sổ cái chi nhánh khác' });
    }
    if (scope.denied) {
      return res.json({
        success: true,
        data: { items: [], total: 0, page: Number(req.query.page) || 1, limit: Number(req.query.limit) || 50 },
      });
    }
    const branchId = scope.branchId;
    const ecosystem = req.query.ecosystem || 'center';
    const includeSimulated = req.query.includeSimulated === 'true';
    const data = await listLedgerEntries({
      branchId,
      studentId: req.query.studentId || null,
      teacherId: req.query.teacherId || null,
      type: req.query.type || null,
      from: req.query.from || null,
      to: req.query.to || null,
      status: req.query.status || 'posted',
      ecosystem,
      includeSimulated,
      page: req.query.page || 1,
      limit: req.query.limit || 50,
    });
    return res.json({ success: true, data });
  } catch (err) {
    logger.error('[FINANCE] ledger error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// GET /api/finance/ledger/export - Xuất Excel (.xlsx) đầy đủ chi tiết học viên & buổi học
router.get('/ledger/export', readGuard('ledger_export'), async (req, res) => {
  try {
    const scope = resolveBranchId(req);
    if (scope.forbidden || scope.denied) {
      return res.status(403).json({ success: false, message: 'Không có quyền xuất sổ cái chi nhánh khác' });
    }
    const branchId = scope.branchId;
    const ecosystem = req.query.ecosystem || 'center';
    const includeSimulated = req.query.includeSimulated === 'true';
    const items = await listAllLedgerEntriesForExport({
      branchId,
      studentId: req.query.studentId || null,
      teacherId: req.query.teacherId || null,
      type: req.query.type || null,
      from: req.query.from || null,
      to: req.query.to || null,
      status: req.query.status || 'posted',
      ecosystem,
      includeSimulated,
      maxRows: 5000,
    });
    const buffer = buildLedgerExportWorkbook(items);
    const dateStamp = new Date().toISOString().split('T')[0];

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="SoCai_ChiTiet_${dateStamp}.xlsx"`);
    return res.send(buffer);
  } catch (err) {
    logger.error('[FINANCE] ledger export error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Lỗi xuất sổ cái' });
  }
});

// GET /api/finance/students/:id - card 5 chỉ tiêu TO-BE
router.get('/students/:id', readGuard('student_card'), async (req, res) => {
  try {
    if (req.user?.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền xem tài chính học viên' });
    }
    const student = await Student.findById(req.params.id).select('branchId').lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    }
    if (!canAccessBranch(req, student.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem HV chi nhánh khác' });
    }
    const card = await getStudentFinanceCard(req.params.id);
    return res.json({ success: true, data: card });
  } catch (err) {
    const status = err.status || 500;
    logger.error('[FINANCE] student card error:', err);
    return res.status(status).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// POST /api/finance/students/:id/heal-orphans - admin reconcile only (not on GET card)
router.post('/students/:id/heal-orphans', manageGuard('heal_orphans'), async (req, res) => {
  try {
    if (req.user?.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền đối soát tài chính' });
    }
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    }
    if (!canAccessBranch(req, student.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền heal HV chi nhánh khác' });
    }
    const result = await healOrphanEnrollmentPayments(student);
    return res.json({ success: true, data: result });
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// POST /api/finance/ledger/:id/void
router.post('/ledger/:id/void', manageGuard('ledger_void'), async (req, res) => {
  try {
    if (req.user?.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền hủy bút toán' });
    }
    const entry = await LedgerEntry.findById(req.params.id).select('branchId studentId').lean();
    if (!entry) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bút toán sổ cái' });
    }
    let targetBranchId = entry.branchId || null;
    if (!targetBranchId && entry.studentId) {
      const stu = await Student.findById(entry.studentId).select('branchId').lean();
      targetBranchId = stu?.branchId || null;
    }
    if (!canAccessBranch(req, targetBranchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền hủy bút toán chi nhánh khác' });
    }

    const result = await voidLedgerEntry({
      entryId: req.params.id,
      reason: req.body?.reason || '',
      actor: actorOf(req),
      createReversal: req.body?.createReversal !== false,
    });
    return res.json({
      success: true,
      message: result.created ? 'Đã void dòng ledger' : 'Dòng đã void trước đó',
      data: result,
    });
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// POST /api/finance/discount - ghi discount/coupon
router.post('/discount', manageGuard('discount'), async (req, res) => {
  try {
    if (req.user?.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền áp dụng giảm giá' });
    }
    const { studentId, amount, kind, enrollmentId, courseName, note, sourceRef } = req.body || {};
    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Thiếu studentId' });
    }
    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    }
    if (!canAccessBranch(req, student.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền áp dụng giảm giá cho học viên chi nhánh khác' });
    }
    const { entry, created } = await postDiscount({
      student,
      amount,
      kind: kind === 'coupon' ? 'coupon' : 'discount',
      enrollmentId,
      courseName,
      sourceRef: sourceRef || `discount:${studentId}:${enrollmentId || 'x'}`,
      actor: actorOf(req),
      note: note || '',
    });
    return res.json({ success: true, created, data: entry });
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// GET /api/finance/reconcile
router.get('/reconcile', manageGuard('reconcile'), async (req, res) => {
  try {
    if (!isPlatformSuperOrHighAdmin(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ Super Admin hoặc High Admin mới được đối soát hệ thống' });
    }
    const scope = resolveBranchId(req);
    if (scope.forbidden || scope.denied) {
      return res.status(403).json({ success: false, message: 'Phạm vi chi nhánh đối soát không hợp lệ' });
    }
    const report = await reconciliationReport({
      branchId: scope.branchId,
      from: req.query.from || null,
      to: req.query.to || null,
      ecosystem: req.query.ecosystem || 'center',
      includeSimulated: req.query.includeSimulated === 'true',
    });
    return res.json({ success: true, data: report });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// GET /api/finance/reconciliation-4-way
router.get('/reconciliation-4-way', manageGuard('reconcile'), async (req, res) => {
  try {
    if (!isPlatformSuperOrHighAdmin(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ Super Admin hoặc High Admin mới được đối soát 4 nguồn hệ thống' });
    }
    const scope = resolveBranchId(req);
    if (scope.forbidden || scope.denied) {
      return res.status(403).json({ success: false, message: 'Phạm vi chi nhánh đối soát không hợp lệ' });
    }
    const report = await buildFourWayReconciliation({
      month: req.query.month || null,
      branchId: scope.branchId,
      ecosystem: req.query.ecosystem || 'center',
      includeSimulated: req.query.includeSimulated === 'true',
    });
    return res.json({ success: true, data: report });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// POST /api/finance/snapshots/rebuild
router.post('/snapshots/rebuild', manageGuard('snapshots_rebuild'), async (req, res) => {
  try {
    if (!isPlatformSuperOrHighAdmin(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ Super Admin hoặc High Admin mới được dựng lại snapshot tài chính' });
    }
    const scope = resolveBranchId(req);
    if (scope.forbidden || scope.denied) {
      return res.status(403).json({ success: false, message: 'Phạm vi chi nhánh snapshot không hợp lệ' });
    }
    const result = await rebuildDailySnapshots({
      branchId: scope.branchId,
      from: req.body?.from || req.query.from || null,
      to: req.body?.to || req.query.to || null,
      ecosystem: req.body?.ecosystem || req.query.ecosystem || 'all',
      includeSimulated: req.body?.includeSimulated === true || req.query.includeSimulated === 'true',
    });
    return res.json({ success: true, data: result });
  } catch (err) {
    logger.error('[FINANCE] snapshot rebuild:', err);
    return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// POST /api/finance/students/:id/sync-cache - recompute paidAmount từ Ledger
router.post('/students/:id/sync-cache', manageGuard('sync_cache'), async (req, res) => {
  try {
    if (req.user?.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền đồng bộ tài chính' });
    }
    const stu = await Student.findById(req.params.id).select('branchId').lean();
    if (!stu) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    }
    if (!canAccessBranch(req, stu.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền đồng bộ học viên chi nhánh khác' });
    }
    const data = await syncStudentFinanceCache(req.params.id);
    if (!data) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    }
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

module.exports = router;
