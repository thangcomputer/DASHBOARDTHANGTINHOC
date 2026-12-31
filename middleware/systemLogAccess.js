/**
 * Phạm vi xem/xóa nhật ký hệ thống, chạy sau cổng vai trò Admin.
 * - Cần quyền view_logs (Super Admin luôn có).
 * - Tài khoản thuộc chi nhánh chỉ thấy nhật ký do người của chi nhánh đó tạo.
 */
const Branch = require('../models/Branch');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const logger = require('../config/logger');
const { PERMISSIONS } = require('../constants/permissions');
const { branchFilter, userHasPermission } = require('./auth');
const { resolveStrictBranchFilter } = require('./branchAccessHelper');

async function buildSystemLogScope(req) {
  const { denied, branchIds } = resolveStrictBranchFilter(req);
  if (denied) return { _id: { $in: [] } };
  if (!Array.isArray(branchIds)) return {};

  const inBranches = { branchId: { $in: branchIds } };
  const [branches, staffIds, studentIds] = await Promise.all([
    Branch.find({ _id: { $in: branchIds } }).select('code').lean(),
    Teacher.distinct('_id', inBranches),
    Student.distinct('_id', inBranches),
  ]);
  const codes = branches.map((b) => String(b.code || '').trim()).filter(Boolean);
  return {
    $or: [
      { branchCode: { $in: codes } },
      // Dòng cũ/dòng dịch vụ không ghi mã chi nhánh: xác định theo người thực hiện
      { branchCode: { $in: ['', null] }, user_id: { $in: [...staffIds, ...studentIds].map(String) } },
    ],
  };
}

async function requireLogScope(req, res, next) {
  try {
    if (!(await userHasPermission(req.user, PERMISSIONS.VIEW_LOGS))) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xem nhật ký hệ thống' });
    }
    req.systemLogScope = await buildSystemLogScope(req);
    return next();
  } catch (err) {
    logger.error({ err: err.message }, '[SYSTEM_LOGS] scope check failed');
    return res.status(500).json({ success: false, message: 'Không kiểm tra được phạm vi nhật ký. Thử lại sau.' });
  }
}

module.exports = {
  buildSystemLogScope,
  systemLogAccess: [branchFilter, requireLogScope],
};
