/**
 * employeeRoutes.js - CRUD Nhân sự + Trả lương
 * Branch-aware: STAFF chỉ thấy nhân viên chi nhánh mình
 */
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const PayrollLog = require('../models/PayrollLog');
const { authMiddleware, branchFilter } = require('../middleware/auth');
const { canAccessBranch, resolveStrictBranchFilter, isPlatformSuperOrHighAdmin } = require('../middleware/branchAccessHelper');
const { policyShadowEmployee } = require('../middleware/policyShadowEmployee');
const { employeesCutoverGate } = require('../middleware/employeesCutoverGate');
const { generateEmployeeCode } = require('../services/businessCodeService');
const { postEntry } = require('../services/ledgerService');
const { getVnParts } = require('../utils/vnTimezone');
const { runInMongoTransaction } = require('../utils/mongoTransaction');
const cache = require('../utils/cache');

function normalizeEmployeeBranchFilter(req) {
  const { denied, filter } = resolveStrictBranchFilter(req);
  if (denied) return { denied: true, filter: { _id: { $in: [] } } };
  const out = { ...filter };
  if (out.branchId) {
    const rawList = (typeof out.branchId === 'object' && Array.isArray(out.branchId.$in))
      ? out.branchId.$in
      : [out.branchId];
    const expanded = [];
    for (const raw of rawList) {
      if (!raw) continue;
      const str = String(raw);
      expanded.push(str);
      if (mongoose.Types.ObjectId.isValid(str)) {
        expanded.push(new mongoose.Types.ObjectId(str));
      }
    }
    out.branchId = expanded.length ? { $in: expanded } : { $in: [] };
  }
  return { denied: false, filter: out };
}

/**
 * Phase 7.29 - Controlled cutover for LIVE /api/employees ONLY.
 *
 * Flow: auth → branchFilter (DATA SCOPE + trusted userBranchId)
 *   → policyShadowEmployee → employeesCutoverGate → handler
 * Legacy MANAGE_HR permission gate retained inside employeesCutoverGate.
 * Cross-branch mutation messages remain handler-owned on Legacy;
 * Policy mirrors those gates when primary.
 * Employee/PayrollLog mutations + emitEmployeesChanged remain handler-owned.
 */
const hrGuard = (action) => [
  authMiddleware,
  branchFilter,
  policyShadowEmployee(action),
  employeesCutoverGate(action),
];

function emitEmployeesChanged(req, action = 'update') {
  const io = req.app.get('io');
  if (!io) return;
  const { emitBranch, emitDataRefresh } = require('../utils/realtimeEmit');
  // Trusted scope from auth branchFilter - không tin body.branchId
  const branchId = req.userBranchId || null;
  emitBranch(io, branchId, 'employees:updated', { action });
  emitDataRefresh(io, { type: 'employees', action }, { branchId });
}

// ─── GET /api/employees ─────────────────────────────────────────────────────────
// Danh sách nhân sự (branch-aware)
router.get('/', hrGuard('list'), async (req, res) => {
  try {
    const { denied, filter: branchScopedFilter } = normalizeEmployeeBranchFilter(req);
    if (denied) return res.json({ success: true, data: [] });
    const filter = { ...branchScopedFilter };
    if (req.query.position && req.query.position !== 'all') filter.position = req.query.position;
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.search) {
      // Escape ký tự đặc biệt regex → chống ReDoS / injection
      const safeSearch = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 100);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { phone: { $regex: safeSearch, $options: 'i' } },
        { employeeCode: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    const employees = await Employee.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: employees });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── GET /api/employees/stats ────────────────────────────────────────────────────
router.get('/stats', hrGuard('stats'), async (req, res) => {
  try {
    const { denied, filter: bf } = normalizeEmployeeBranchFilter(req);
    if (denied) {
      return res.json({ success: true, data: { total: 0, totalSalary: 0, paidThisMonth: 0, byPosition: [] } });
    }
    const total = await Employee.countDocuments({ ...bf, status: 'active' });
    const salaryResult = await Employee.aggregate([
      { $match: { ...bf, status: 'active' } },
      { $group: { _id: null, total: { $sum: '$baseSalary' } } },
    ]);
    const totalSalary = salaryResult[0]?.total || 0;

    // Tổng đã trả trong tháng hiện tại
    const nowVN = new Date(new Date().getTime() + 7 * 60 * 60 * 1000);
    const startOfMonth = new Date(Date.UTC(nowVN.getUTCFullYear(), nowVN.getUTCMonth(), 1) - 7 * 60 * 60 * 1000);
    const paidFilter = { ...bf, payDate: { $gte: startOfMonth }, salaryType: 'LUONG_CUNG' };
    const paidResult = await PayrollLog.aggregate([
      { $match: paidFilter },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);
    const paidThisMonth = paidResult[0]?.total || 0;

    // Phân bổ theo chức vụ
    const byPosition = await Employee.aggregate([
      { $match: { ...bf, status: 'active' } },
      { $group: { _id: '$position', count: { $sum: 1 }, salary: { $sum: '$baseSalary' } } },
      { $sort: { count: -1 } },
    ]);

    res.json({ success: true, data: { total, totalSalary, paidThisMonth, byPosition } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── POST /api/employees ────────────────────────────────────────────────────────
router.post('/', hrGuard('create'), async (req, res) => {
  try {
    const { name, phone, position, baseSalary, startDate, note, branchId, branchCode, linkedTeacherId, bankAccount } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Tên nhân viên là bắt buộc' });

    // STAFF: auto-assign branch
    const finalBranchId = req.userBranchId || branchId || '';
    const finalBranchCode = req.userBranchCode || branchCode || '';

    const employee = await Employee.create({
      name, phone: phone || '',
      position: position || 'KHAC',
      baseSalary: Number(baseSalary) || 0,
      startDate: startDate ? new Date(startDate) : new Date(),
      note: note || '',
      branchId: finalBranchId,
      branchCode: finalBranchCode,
      linkedTeacherId: linkedTeacherId || null,
      bankAccount: bankAccount || { bankCode: '', accountNumber: '', accountName: '' },
      employeeCode: await generateEmployeeCode(),
    });

    emitEmployeesChanged(req, 'create');
    res.status(201).json({ success: true, data: employee });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ─── PUT /api/employees/:id ─────────────────────────────────────────────────────
router.put('/:id', hrGuard('update'), async (req, res) => {
  try {
    const existingEmp = await Employee.findById(req.params.id).select('branchId branchCode').lean();
    if (!existingEmp) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
    if (!canAccessBranch(req, existingEmp.branchId)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền sửa nhân viên chi nhánh khác' });
    }
    const updates = { ...req.body };
    if (!isPlatformSuperOrHighAdmin(req)) {
      delete updates.branchId;
      delete updates.branchCode;
    }
    if (updates.baseSalary !== undefined) updates.baseSalary = Number(updates.baseSalary);
    if (updates.startDate) updates.startDate = new Date(updates.startDate);

    const employee = await Employee.findByIdAndUpdate(req.params.id, updates, { returnDocument: 'after', runValidators: true });
    if (!employee) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
    emitEmployeesChanged(req, 'update');
    res.json({ success: true, data: employee });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ─── DELETE /api/employees/:id ──────────────────────────────────────────────────
router.delete('/:id', hrGuard('delete'), async (req, res) => {
  try {
    const existingEmp = await Employee.findById(req.params.id).select('branchId').lean();
    if (!existingEmp) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
    if (!canAccessBranch(req, existingEmp.branchId)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa nhân viên chi nhánh khác' });
    }
    const employee = await Employee.findByIdAndDelete(req.params.id);
    if (!employee) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
    emitEmployeesChanged(req, 'delete');
    res.json({ success: true, message: `Đã xóa nhân viên ${employee.name}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── POST /api/employees/:id/pay ────────────────────────────────────────────────
// Trả lương cho nhân viên → ghi vào PayrollLog
router.post('/:id/pay', hrGuard('pay'), async (req, res) => {
  let createdLogId = null;
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });

    if (!canAccessBranch(req, employee.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền trả lương nhân viên chi nhánh khác' });
    }

    const { amount, payDate, note, monthLabel } = req.body;
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Số tiền phải lớn hơn 0' });
    }

    const effectivePayDate = payDate ? new Date(payDate) : new Date();
    const vnParts = getVnParts(effectivePayDate);
    const resolvedMonthLabel = String(monthLabel || '').trim()
      || `${vnParts.year}-${String(vnParts.month).padStart(2, '0')}`;

    const existingMonthLog = await PayrollLog.findOne({
      employeeId: employee._id,
      monthLabel: resolvedMonthLabel,
    }).lean();
    if (existingMonthLog) {
      return res.status(409).json({
        success: false,
        message: `Nhân viên ${employee.name} đã được chi trả lương kỳ ${resolvedMonthLabel} rồi`,
      });
    }

    const log = await runInMongoTransaction(async (session) => {
      const logPayload = {
        employeeId: employee._id,
        employeeName: employee.name,
        position: employee.position,
        branchId: employee.branchId,
        branchCode: employee.branchCode,
        amount: numericAmount,
        payDate: effectivePayDate,
        monthLabel: resolvedMonthLabel,
        note: note || '',
        paidBy: req.user?.name || 'Admin',
        salaryType: 'LUONG_CUNG',
      };
      const createdLog = session
        ? (await PayrollLog.create([logPayload], { session }))[0]
        : await PayrollLog.create(logPayload);
      createdLogId = createdLog._id;

      await postEntry({
        type: 'salary',
        amount: numericAmount,
        source: 'hr_payroll',
        sourceRef: `payroll:${createdLog._id}`,
        ecosystem: 'center',
        businessLine: 'hr_salary',
        branchId: employee.branchId || null,
        note: `Lương nhân sự ${employee.name} (${resolvedMonthLabel})`,
        postedAt: effectivePayDate,
        postedBy: String(req.user?.id || req.user?._id || ''),
        postedByRole: String(req.user?.role || 'admin'),
        idempotencyKey: `hr_salary:${createdLog._id}`,
        metadata: {
          payrollLogId: String(createdLog._id),
          employeeId: String(employee._id),
          employeeName: employee.name,
          position: employee.position || '',
          branchCode: employee.branchCode || '',
          monthLabel: resolvedMonthLabel,
        },
        session,
      });
      return createdLog;
    });

    try { cache.delByPrefix('bi:overview'); } catch { /* ignore */ }
    emitEmployeesChanged(req, 'pay');
    res.status(201).json({ success: true, data: log, message: `Đã trả lương ${employee.name}: ${numericAmount.toLocaleString('vi-VN')}đ` });
  } catch (err) {
    if (createdLogId) {
      try { await PayrollLog.findByIdAndDelete(createdLogId); } catch { /* ignore */ }
    }
    res.status(400).json({ success: false, message: err.message });
  }
});

// ─── GET /api/employees/payroll ─────────────────────────────────────────────────
// Lịch sử trả lương (branch-aware)
router.get('/payroll', hrGuard('payroll'), async (req, res) => {
  try {
    const { denied, filter: branchScopedFilter } = normalizeEmployeeBranchFilter(req);
    if (denied) return res.json({ success: true, data: [] });
    const filter = { ...branchScopedFilter };
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;
    if (req.query.month) {
      const match = String(req.query.month).trim().match(/^(\d{4})-(\d{1,2})$/);
      if (match) {
        const y = Number(match[1]);
        const m = Number(match[2]);
        if (m >= 1 && m <= 12) {
          filter.payDate = {
            $gte: new Date(Date.UTC(y, m - 1, 1, -7, 0, 0, 0)),
            $lt: new Date(Date.UTC(y, m, 1, -7, 0, 0, 0)),
          };
        }
      }
    }
    const logs = await PayrollLog.find(filter)
      .populate('employeeId', 'name position phone')
      .sort({ payDate: -1 })
      .limit(200)
      .lean();
    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
