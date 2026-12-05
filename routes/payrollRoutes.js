'use strict';

const express = require('express');
const router = express.Router();
const Teacher = require('../models/Teacher');
const TeacherPayrollStatement = require('../models/TeacherPayrollStatement');
const { authMiddleware, branchFilter, userHasPermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../constants/permissions');
const { canAccessBranch, resolveStrictBranchFilter, isPlatformSuperOrHighAdmin } = require('../middleware/branchAccessHelper');
const {
  generatePayrollStatement,
  submitPayrollStatement,
  approvePayrollStatement,
  disputePayrollStatement,
  adjustPayrollStatement,
  payPayrollStatement,
  lockPayrollStatement,
} = require('../services/teacherPayrollStatementService');

function blockSupport(req, res) {
  if (String(req.user?.adminRole || '').toUpperCase() === 'SUPPORT') {
    res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền truy cập bảng lương' });
    return true;
  }
  return false;
}

async function hasFinanceWriteAuthority(req) {
  const role = String(req.user?.role || '').toLowerCase();
  if (!['admin', 'staff'].includes(role)) return false;
  if (req.user?.id === 'admin' || isPlatformSuperOrHighAdmin(req)) return true;
  if (await userHasPermission(req.user, PERMISSIONS.MANAGE_FINANCE)) return true;
  const userDoc = await Teacher.findById(req.user.id).select('adminRole permissions').lean().catch(() => null);
  if (['SUPER_ADMIN', 'HIGH_ADMIN'].includes(String(userDoc?.adminRole || '').toUpperCase())) return true;
  return Array.isArray(userDoc?.permissions) && userDoc.permissions.includes(PERMISSIONS.MANAGE_FINANCE);
}

async function hasFinanceReadAuthority(req) {
  const role = String(req.user?.role || '').toLowerCase();
  if (!['admin', 'staff'].includes(role)) return false;
  if (await hasFinanceWriteAuthority(req)) return true;
  if (await userHasPermission(req.user, PERMISSIONS.VIEW_BRANCH_REVENUE)) return true;
  const userDoc = await Teacher.findById(req.user.id).select('permissions').lean().catch(() => null);
  return Array.isArray(userDoc?.permissions) && userDoc.permissions.includes(PERMISSIONS.VIEW_BRANCH_REVENUE);
}

function actorFromReq(req) {
  return {
    id: String(req.user?.id || req.user?._id || ''),
    role: String(req.user?.role || ''),
    name: String(req.user?.name || 'Admin'),
  };
}

// GET /api/payroll?month=YYYY-MM&branchId=...&status=...
router.get('/', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const role = String(req.user?.role || '').toLowerCase();
    const filter = {};

    if (role === 'teacher') {
      filter.teacherId = req.user.id;
    } else if (await hasFinanceReadAuthority(req)) {
      const { denied, filter: bf } = resolveStrictBranchFilter(req);
      if (denied) return res.json({ success: true, data: [] });
      if (bf.branchId) filter.branchId = bf.branchId;
      const qBranch = req.query.branchId || req.query.branch_id;
      if (qBranch && qBranch !== 'all' && !req.userBranchId) {
        if (!canAccessBranch(req, qBranch)) {
          return res.status(403).json({ success: false, message: 'Không có quyền xem bảng lương chi nhánh khác' });
        }
        filter.branchId = qBranch;
      }
      if (req.query.teacherId) filter.teacherId = req.query.teacherId;
    } else {
      return res.status(403).json({ success: false, message: 'Không có quyền xem bảng lương giảng viên' });
    }

    if (req.query.month) filter.month = String(req.query.month).trim();
    if (req.query.status && req.query.status !== 'all') filter.status = String(req.query.status).trim();

    const items = await TeacherPayrollStatement.find(filter)
      .sort({ month: -1, createdAt: -1 })
      .limit(200)
      .lean();
    return res.json({ success: true, data: items });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// GET /api/payroll/:id
router.get('/:id', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const doc = await TeacherPayrollStatement.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy bảng lương' });

    const role = String(req.user?.role || '').toLowerCase();
    if (role === 'teacher') {
      if (String(doc.teacherId) !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Chỉ được xem bảng lương của chính mình' });
      }
      return res.json({ success: true, data: doc });
    }
    if (!(await hasFinanceReadAuthority(req)) || !canAccessBranch(req, doc.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem bảng lương này' });
    }
    return res.json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// POST /api/payroll/generate
router.post('/generate', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    if (!(await hasFinanceWriteAuthority(req))) {
      return res.status(403).json({ success: false, message: 'Cần quyền Tài chính hoặc Super/High Admin để tạo bảng lương' });
    }
    const { teacherId, month, note } = req.body || {};
    if (teacherId) {
      const t = await Teacher.findById(teacherId).select('branchId').lean();
      if (t && !canAccessBranch(req, t.branchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền tạo bảng lương cho GV chi nhánh khác' });
      }
    }
    const doc = await generatePayrollStatement({
      teacherId,
      month,
      note,
      actor: actorFromReq(req),
    });
    return res.status(201).json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

// PUT /api/payroll/:id/submit
router.put('/:id/submit', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const existing = await TeacherPayrollStatement.findById(req.params.id).select('teacherId branchId').lean();
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bảng lương' });
    const isSelfTeacher = String(req.user?.role || '').toLowerCase() === 'teacher'
      && String(existing.teacherId) === String(req.user.id);
    if (!isSelfTeacher && (!(await hasFinanceWriteAuthority(req)) || !canAccessBranch(req, existing.branchId))) {
      return res.status(403).json({ success: false, message: 'Không có quyền gửi duyệt bảng lương này' });
    }
    const doc = await submitPayrollStatement({ statementId: req.params.id, actor: actorFromReq(req) });
    return res.json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

// PUT /api/payroll/:id/approve
router.put('/:id/approve', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const existing = await TeacherPayrollStatement.findById(req.params.id).select('branchId').lean();
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bảng lương' });
    if (!(await hasFinanceWriteAuthority(req)) || !canAccessBranch(req, existing.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền phê duyệt bảng lương này' });
    }
    const doc = await approvePayrollStatement({
      statementId: req.params.id,
      actor: actorFromReq(req),
      note: req.body?.note || '',
    });
    return res.json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

// PUT /api/payroll/:id/dispute
router.put('/:id/dispute', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const existing = await TeacherPayrollStatement.findById(req.params.id).select('teacherId branchId').lean();
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bảng lương' });
    const isSelfTeacher = String(req.user?.role || '').toLowerCase() === 'teacher'
      && String(existing.teacherId) === String(req.user.id);
    if (!isSelfTeacher && (!(await hasFinanceWriteAuthority(req)) || !canAccessBranch(req, existing.branchId))) {
      return res.status(403).json({ success: false, message: 'Không có quyền phản hồi bảng lương này' });
    }
    const doc = await disputePayrollStatement({
      statementId: req.params.id,
      actor: actorFromReq(req),
      reason: req.body?.reason || '',
    });
    return res.json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

// POST /api/payroll/:id/adjust
router.post('/:id/adjust', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const existing = await TeacherPayrollStatement.findById(req.params.id).select('branchId').lean();
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bảng lương' });
    if (!(await hasFinanceWriteAuthority(req)) || !canAccessBranch(req, existing.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền điều chỉnh bảng lương này' });
    }
    const doc = await adjustPayrollStatement({
      statementId: req.params.id,
      amount: req.body?.amount,
      reason: req.body?.reason,
      actor: actorFromReq(req),
    });
    return res.json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

// POST /api/payroll/:id/pay
router.post('/:id/pay', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const existing = await TeacherPayrollStatement.findById(req.params.id).select('branchId').lean();
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bảng lương' });
    if (!(await hasFinanceWriteAuthority(req)) || !canAccessBranch(req, existing.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền chi trả bảng lương này' });
    }
    const idempotencyKey = String(req.headers?.['idempotency-key'] || req.body?.idempotencyKey || '').trim();
    const out = await payPayrollStatement({
      statementId: req.params.id,
      amount: req.body?.amount,
      paymentMethod: req.body?.paymentMethod,
      proofUrl: req.body?.proofUrl,
      note: req.body?.note,
      idempotencyKey,
      actor: actorFromReq(req),
    });
    return res.json({
      success: true,
      idempotent: !!out.idempotent,
      data: out.statement,
      transaction: out.transaction,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

// PUT /api/payroll/:id/lock
router.put('/:id/lock', authMiddleware, branchFilter, async (req, res) => {
  try {
    if (blockSupport(req, res)) return;
    const existing = await TeacherPayrollStatement.findById(req.params.id).select('branchId').lean();
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bảng lương' });
    if (!(await hasFinanceWriteAuthority(req)) || !canAccessBranch(req, existing.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền khóa kỳ bảng lương này' });
    }
    const doc = await lockPayrollStatement({
      statementId: req.params.id,
      actor: actorFromReq(req),
      reason: req.body?.reason || '',
    });
    return res.json({ success: true, data: doc });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, code: err.code, message: err.message });
  }
});

router._testHelpers = { hasFinanceWriteAuthority, hasFinanceReadAuthority };

module.exports = router;
