/**
 * Guard fail-closed khi thao tác với một Teacher theo `:id` (sau `branchFilter`).
 * Ngăn STAFF/SUPPORT/HIGH_ADMIN truy cập giảng viên khác chi nhánh, ngoài tenant,
 * hoặc giảng viên chưa gán `branchId`.
 * Teacher đi qua đây sẽ được kiểm tra ownership ở route handler.
 */
const Teacher = require('../models/Teacher');
const { canAccessBranch } = require('./branchAccessHelper');

const assertTeacherBranchAccess = async (req, res, next) => {
  if (req.user?.role && req.user.role !== 'admin' && req.user.role !== 'staff') {
    return next();
  }

  try {
    const teacher = await Teacher.findById(req.params.id).select('branchId').lean();
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giảng viên' });
    }

    if (!canAccessBranch(req, teacher.branchId)) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền thao tác giảng viên chi nhánh khác hoặc ngoài phạm vi',
      });
    }

    next();
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi kiểm tra chi nhánh giảng viên' });
  }
};

module.exports = { assertTeacherBranchAccess };
