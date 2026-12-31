'use strict';

const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const { canAccessBranch, isPlatformSuperOrHighAdmin } = require('../middleware/branchAccessHelper');

/**
 * Buổi Meet không lưu chi nhánh, nên phạm vi suy từ học viên và giảng viên của buổi.
 * Trả về các buổi mà người gọi được xem/sửa: do chính họ tạo, hoặc mọi người trong buổi thuộc chi nhánh của họ.
 * Cần chạy sau branchFilter.
 */
async function filterMeetClassesInScope(req, rows) {
  if (isPlatformSuperOrHighAdmin(req)) return rows;
  const actorId = String(req.user?.id || req.user?._id || '');
  const studentIds = [...new Set(rows.flatMap((row) => (row.studentIds || []).map(String)))];
  const teacherIds = [...new Set(rows.map((row) => String(row.teacherId || '')).filter(Boolean))];
  const [students, teachers] = await Promise.all([
    studentIds.length ? Student.find({ _id: { $in: studentIds } }).select('branchId').lean() : [],
    teacherIds.length ? Teacher.find({ _id: { $in: teacherIds } }).select('branchId').lean() : [],
  ]);
  const branchOf = new Map([...students, ...teachers].map((doc) => [String(doc._id), doc.branchId]));
  const inScope = (id) => canAccessBranch(req, branchOf.get(String(id)));
  return rows.filter((row) => {
    if (actorId && String(row.createdById || '') === actorId) return true;
    const members = [...(row.studentIds || []), ...(row.teacherId ? [row.teacherId] : [])];
    return members.length > 0 && members.every(inScope);
  });
}

module.exports = { filterMeetClassesInScope };
