/**
 * Phạm vi truy cập bài tập và bài nộp.
 * - Giảng viên: người giao bài, hoặc đang phụ trách học viên ở đúng khóa của bài.
 * - Admin/nhân viên: có quyền quản lý học viên và cùng chi nhánh với học viên.
 */
const Student = require('../models/Student');
const { PERMISSIONS } = require('../constants/permissions');
const { userHasPermission } = require('../middleware/auth');
const { canAccessBranch } = require('../middleware/branchAccessHelper');

const STUDENT_SCOPE_FIELDS = 'branchId teacherId enrollments.teacherId enrollments.courseName enrollments.course';

const idOf = (value) => String(value?._id || value || '');
const normCourse = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const isStaffRole = (role) => role === 'admin' || role === 'staff';

/**
 * Giảng viên của học viên; có courseName thì chỉ xét đúng khóa đó.
 * Tính cả khóa đã hủy để giảng viên cũ vẫn xem được lịch sử.
 */
function isTeacherOfStudent(student, teacherId, courseName = '') {
  const tid = idOf(teacherId);
  if (!student || !tid) return false;
  const enrollments = Array.isArray(student.enrollments) ? student.enrollments : [];
  const want = normCourse(courseName);
  const scoped = want
    ? enrollments.filter((e) => normCourse(e.courseName || e.course) === want)
    : enrollments;
  const assigned = scoped.map((e) => idOf(e.teacherId)).filter(Boolean);
  if (assigned.length) return assigned.includes(tid);
  return idOf(student.teacherId) === tid;
}

/** Quyết định thuần, không truy vấn DB. */
function canAccessStudentWork(req, { assignment = null, submission = null, student = null, courseName = '' }) {
  const role = String(req.user?.role || '').toLowerCase();
  const userId = idOf(req.user?.id || req.user);
  if (role === 'teacher') {
    if (!userId) return false;
    if (idOf(assignment?.teacherId) === userId) return true;
    return isTeacherOfStudent(
      student,
      userId,
      assignment?.courseId || courseName,
    );
  }
  if (isStaffRole(role)) {
    const branchId = student ? student.branchId : null;
    return Boolean((student || submission || assignment) && canAccessBranch(req, branchId));
  }
  return false;
}

async function staffMayManage(req) {
  const role = String(req.user?.role || '').toLowerCase();
  if (!isStaffRole(role)) return true;
  return userHasPermission(req.user, PERMISSIONS.MANAGE_STUDENTS);
}

/** Kiểm tra đầy đủ cho một học viên/bài tập/bài nộp. */
async function mayAccessStudentWork(req, { assignment = null, submission = null, studentId = null, courseName = '' }) {
  if (!(await staffMayManage(req))) return false;
  const sid = studentId || submission?.studentId || assignment?.studentId || null;
  const student = sid ? await Student.findById(sid).select(STUDENT_SCOPE_FIELDS).lean() : null;
  return canAccessStudentWork(req, { assignment, submission, student, courseName });
}

module.exports = {
  STUDENT_SCOPE_FIELDS,
  isTeacherOfStudent,
  canAccessStudentWork,
  staffMayManage,
  mayAccessStudentWork,
};
