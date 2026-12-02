/**
 * Guard fail-closed khi thao tác với một Student theo `:id` (sau `branchFilter`).
 * Ngăn STAFF/SUPPORT/HIGH_ADMIN truy cập học viên khác chi nhánh, ngoài tenant,
 * hoặc học viên chưa gán `branchId` (null).
 * Teacher và Student đi qua đây sẽ được kiểm tra ownership ở route handler.
 */
const Student = require('../models/Student');
const { canAccessBranch } = require('./branchAccessHelper');

const assertStudentBranchAccess = async (req, res, next) => {
  if (req.user?.role && req.user.role !== 'admin' && req.user.role !== 'staff') {
    return next();
  }

  try {
    const student = await Student.findById(req.params.id).select('branchId').lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    }

    if (!canAccessBranch(req, student.branchId)) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền thao tác học viên chi nhánh khác hoặc ngoài phạm vi',
      });
    }

    next();
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi kiểm tra chi nhánh' });
  }
};

module.exports = { assertStudentBranchAccess };
