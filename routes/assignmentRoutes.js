const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const mongoose = require('mongoose');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const Student = require('../models/Student');
const { authMiddleware, branchFilter, userHasPermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../constants/permissions');
const logger = require('../config/logger');
const { normalizeMulterFile } = require('../utils/escapeRegex');
const { emitDataRefresh } = require('../utils/realtimeEmit');
const { pickAssignmentCreate, pickAssignmentUpdate } = require('../utils/assignmentDto');
const { studentMatchesTeacher } = require('../services/enrollmentService');
const {
  STUDENT_SCOPE_FIELDS,
  canAccessStudentWork,
  staffMayManage,
  mayAccessStudentWork,
} = require('../services/assignmentAccess');
const { hasRealCourseEnrollment } = require('../services/freePortal');
const { policyShadowAssignment } = require('../middleware/policyShadowAssignment');
const { assignmentsCutoverGate } = require('../middleware/assignmentsCutoverGate');
const { validateUploadedFileMagic } = require('../utils/uploadSniff');

const router = express.Router();

/** Phase 7.23: policyShadowAssignment → assignmentsCutoverGate */
function assignmentsGuard(action) {
  return [policyShadowAssignment(action), assignmentsCutoverGate(action)];
}
async function assignmentHasGradedSubmission(assignmentId) {
  const n = await Submission.countDocuments({ assignmentId, status: 'graded' });
  return n > 0;
}

async function emitAssignmentRealtime(io, assignment, eventName, payload = assignment) {
  if (!io || !assignment) return;

  const studentIds = assignment.studentId
    ? [String(assignment.studentId)]
    : (await Student.find({ course: assignment.courseId }).select('_id enrollments teacherId').lean())
      .flatMap((student) => [String(student._id)]);

  [...new Set(studentIds.filter(Boolean))].forEach((studentId) => {
    io.to(studentId).to(`student_${studentId}`).emit(eventName, payload);
  });

  const teacherIds = new Set();
  if (assignment.teacherId) teacherIds.add(String(assignment.teacherId));
  if (!assignment.studentId) {
    const students = await Student.find({ course: assignment.courseId })
      .select('enrollments teacherId')
      .lean();
    students.forEach((student) => {
      resolveTeacherIdsForStudentCourse(student, assignment.courseId)
        .forEach((teacherId) => teacherIds.add(String(teacherId)));
    });
  }
  [...teacherIds].filter(Boolean).forEach((teacherId) => {
    io.to(teacherId).to(`teacher_${teacherId}`).emit(eventName, payload);
  });
}

function normCourseLabel(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Lấy teacherId theo đúng khóa enrollment (fallback teacher root). */
function resolveTeacherIdsForStudentCourse(student, courseName) {
  const ids = [];
  const want = normCourseLabel(courseName);
  const enrollments = Array.isArray(student?.enrollments) ? student.enrollments : [];
  enrollments.forEach((e) => {
    if (want && normCourseLabel(e.courseName || e.course) !== want) return;
    const tid = e.teacherId?._id || e.teacherId;
    if (tid) ids.push(String(tid));
  });
  if (!ids.length && student?.teacherId) {
    ids.push(String(student.teacherId._id || student.teacherId));
  }
  return [...new Set(ids.filter(Boolean))];
}

// Tự động tạo thư mục uploads/assignments nếu chưa có
const uploadDir = path.join(__dirname, '..', 'uploads', 'assignments');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Cấu hình Multer cho Bài tập (Giới hạn 3MB)
const ALLOWED_ASSIGNMENT_EXT = new Set([
  '.zip', '.rar', '.tar', '.7z',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.jpg', '.jpeg', '.png',
]);

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const ext = ALLOWED_ASSIGNMENT_EXT.has(rawExt) ? rawExt : '';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const safeField = String(file.fieldname || 'file').replace(/[^a-zA-Z0-9_-]/g, '');
    cb(null, `${safeField}-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 3 * 1024 * 1024 }, // Giới hạn 3MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_ASSIGNMENT_EXT.has(ext)) {
      return cb(new Error('Định dạng file không được phép. Chỉ hỗ trợ ZIP/RAR/PDF/DOC/XLS/PPT/JPG/PNG.'));
    }
    const mime = String(file.mimetype || '').toLowerCase();
    const okMime = /^(application\/(zip|x-(rar|7z)-compressed|x-tar|pdf|msword|vnd\.|octet-stream)|image\/(jpeg|png))/.test(mime);
    if (!okMime) {
      return cb(new Error('MIME type không khớp định dạng cho phép.'));
    }
    cb(null, true);
  }
});

// ─── Tải file đính kèm/nộp bài chung ─────────────────────────────────────────
router.post('/upload', [authMiddleware, ...assignmentsGuard('upload')], upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Chưa chọn file để tải lên' });
    }
    const isCertificationSubmission = req.query.context === 'certification';
    if (isCertificationSubmission && req.user?.role !== 'student') {
      await fs.promises.unlink(req.file.path);
      return res.status(403).json({ success: false, message: 'Chỉ học viên mới được tải bài thi chứng nhận' });
    }
    const fileCheck = validateUploadedFileMagic(req.file.path, req.file.originalname);
    if (!fileCheck.ok) {
      try {
        await fs.promises.unlink(req.file.path);
      } catch (cleanupError) {
        logger.warn({ err: cleanupError.message, filePath: req.file.path }, '[ASSIGNMENTS] Invalid upload cleanup failed');
      }
      return res.status(400).json({
        success: false,
        message: 'Nội dung file không khớp với định dạng đã chọn',
      });
    }
    normalizeMulterFile(req.file);
    const fileUrl = `/uploads/assignments/${req.file.filename}`;
    try {
      const fileService = require('../services/fileService');
      await fileService.registerUploadedFile(req.file, {
        category: 'assignments',
        uploadedBy: String(req.user?.id || ''),
        uploadedByRole: req.user?.role || '',
        relatedType: isCertificationSubmission ? 'certification_submission' : 'assignment',
      });
    } catch (regErr) {
      logger.warn({ err: regErr.message }, '[ASSIGNMENTS] FileAsset register failed');
      if (isCertificationSubmission) {
        try {
          await fs.promises.unlink(req.file.path);
        } catch (cleanupError) {
          logger.warn({ err: cleanupError.message, filePath: req.file.path }, '[ASSIGNMENTS] Registration cleanup failed');
        }
        return res.status(503).json({ success: false, message: 'Chưa thể lưu metadata bài nộp, vui lòng thử lại' });
      }
    }
    return res.json({ success: true, fileUrl, message: 'Tải file lên thành công!' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server khi tải file' });
  }
});

// Error handling cho multer lỗi kích thước
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'File tải lên quá lớn. Xin vui lòng giới hạn dưới 3MB!' });
    }
  } else if (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
  next();
});

// ─── Lấy danh sách giao bài (Theo Course) ──────────────────────────────────
router.get('/course/:courseId', [authMiddleware, branchFilter, ...assignmentsGuard('get_course')], async (req, res) => {
  try {
    // Danh sách này kèm bài nộp của cả lớp nên không dành cho học viên
    if (!['admin', 'staff', 'teacher'].includes(req.user.role) || !(await staffMayManage(req))) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem bài nộp của khóa học' });
    }
    const assignments = await Assignment.find({ courseId: req.params.courseId }).sort({ createdAt: -1 });
    const submissions = await Submission.find({ assignmentId: { $in: assignments.map((a) => a._id) } })
      .populate('studentId', 'name email avatar');

    const studentIds = [
      ...assignments.map((a) => a.studentId),
      ...submissions.map((s) => s.studentId?._id),
    ].filter(Boolean);
    const students = await Student.find({ _id: { $in: studentIds } }).select(STUDENT_SCOPE_FIELDS).lean();
    const studentById = new Map(students.map((s) => [String(s._id), s]));

    // Dành cho giáo viên: kèm theo submissions của bài đó, chỉ trong phạm vi phụ trách
    const data = assignments
      .filter((a) => !a.studentId || canAccessStudentWork(req, {
        assignment: a,
        student: studentById.get(String(a.studentId)) || null,
      }))
      .map((a) => ({
        ...a.toObject(),
        submissions: submissions.filter((s) => (
          String(s.assignmentId) === String(a._id)
          && canAccessStudentWork(req, {
            assignment: a,
            submission: s,
            student: studentById.get(String(s.studentId?._id || '')) || null,
          })
        )),
      }));
    return res.json({ success: true, data });
  } catch (err) {
    logger.error("error GET /course/:courseId:", err);
    return res.status(500).json({ success: false, message: 'Lỗi server', err: err.message });
  }
});

// ─── Lấy Bài tập cho Học viên (Kèm Submission cá nhân) ─────────────────────
router.get('/student/:studentId/course/:courseId', [authMiddleware, branchFilter, ...assignmentsGuard('get_student')], async (req, res) => {
  try {
    // Authorization: Học viên chỉ xem bài của mình
    if (req.user.role === 'student' && String(req.user.id || req.user._id) !== String(req.params.studentId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem bài tập của học viên khác' });
    }
    if (req.user.role !== 'student' && !(await mayAccessStudentWork(req, { studentId: req.params.studentId }))) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem bài tập của học viên này' });
    }
    if (req.user.role === 'student' && req.user.freePortal === true && !hasRealCourseEnrollment(req.user)) {
      return res.json({ success: true, data: [] });
    }

    // Khớp đúng tên khóa (không phân biệt hoa thường / khoảng trắng thừa).
    // Không dùng token substring (vd. "TIN") - sẽ làm CB và NC trùng nhau.
    const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rawCourse = String(req.params.courseId || '');
    const normalizedCourse = rawCourse.trim().replace(/\s+/g, ' ');
    if (!normalizedCourse) {
      return res.json({ success: true, data: [] });
    }
    const spaced = escapeRegex(normalizedCourse).replace(/\\ /g, '\\s+');
    const exactCourseRegex = new RegExp(`^${spaced}$`, 'i');

    // Chỉ bài giao đích danh cho học viên này (bài cũ không có studentId không còn hiển thị ở đây)
    const sid = String(req.params.studentId || '');
    const studentOnlyScope = {
      $or: [
        { studentId: sid },
        ...(mongoose.Types.ObjectId.isValid(sid)
          ? [{ studentId: new mongoose.Types.ObjectId(sid) }]
          : []),
      ],
    };

    const assignments = await Assignment.find({
      $and: [
        {
          $or: [
            { courseId: normalizedCourse },
            { courseId: { $regex: exactCourseRegex } },
          ],
        },
        studentOnlyScope,
      ],
    })
      .sort({ createdAt: -1 })
      .limit(200);
    const data = await Promise.all(assignments.map(async (a) => {
      const sub = await Submission.findOne({ assignmentId: a._id, studentId: req.params.studentId });
      return { ...a.toObject(), mySubmission: sub };
    }));
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── Giáo viên tạo bài tập ─────────────────────────────────────────────────
router.post('/', [authMiddleware, branchFilter, ...assignmentsGuard('create')], async (req, res) => {
  try {
    if (!['admin', 'staff', 'teacher'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền tạo bài tập' });
    }

    const role = String(req.user.role || '').toLowerCase();
    const userId = String(req.user.id || req.user._id || '');
    const userName = String(req.user.name || req.user.fullName || req.user.username || '').trim();

    if (role === 'admin' || role === 'staff') {
      const allowed = await userHasPermission(req.user, PERMISSIONS.MANAGE_STUDENTS);
      if (!allowed) {
        return res.status(403).json({ success: false, message: 'Thiếu quyền quản lý học viên để giao bài' });
      }
    }

    const payload = pickAssignmentCreate(req.body);
    if (payload.studentId != null && String(payload.studentId).trim() !== '') {
      const rawSid = String(payload.studentId).trim();
      if (mongoose.Types.ObjectId.isValid(rawSid)) {
        payload.studentId = rawSid;
      } else {
        delete payload.studentId;
      }
    } else {
      payload.studentId = null;
    }

    // Teacher luôn gán chính mình - không tin teacherId client
    if (role === 'teacher') {
      payload.teacherId = userId;
    } else if (payload.teacherId === 'admin' || payload.teacherId === '') {
      payload.teacherId = null;
    }

    if (payload.status != null && !['active', 'closed'].includes(String(payload.status))) {
      return res.status(400).json({ success: false, message: 'status không hợp lệ' });
    }

    if (payload.studentId) {
      const targetStudent = await Student.findById(payload.studentId)
        .select('branchId teacherId enrollments')
        .lean();
      if (!targetStudent) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
      }
      if (req.userBranchId && targetStudent.branchId
        && String(targetStudent.branchId) !== String(req.userBranchId)) {
        return res.status(403).json({
          success: false,
          message: 'Không có quyền giao bài cho học viên chi nhánh khác',
        });
      }
      if (role === 'teacher' && !studentMatchesTeacher(targetStudent, userId)) {
        return res.status(403).json({
          success: false,
          message: 'Chỉ giao bài cho học viên mình phụ trách',
        });
      }
    }

    // Server-owned attribution - never from client
    payload.assignedById = userId;
    payload.assignedByRole = role;
    payload.assignedByName = userName || (role === 'teacher' ? 'Giảng viên' : 'Admin');

    const newAssignment = new Assignment(payload);
    await newAssignment.save();

    const io = req.app.get('io');
    if (io) {
      await emitAssignmentRealtime(io, newAssignment, 'assignment:new');

      try {
        const NotificationService = require('../services/NotificationService');

        let studentDoc = null;
        let studentIds;
        if (newAssignment.studentId) {
          studentIds = [newAssignment.studentId.toString()];
          studentDoc = await Student.findById(newAssignment.studentId)
            .select('name teacherId enrollments course branchId')
            .lean();
        } else {
          const students = await Student.find(
            { course: newAssignment.courseId },
            '_id name teacherId enrollments branchId',
          ).lean();
          studentIds = students.map((s) => s._id.toString());
          studentDoc = students[0] || null;
        }

        if (studentIds.length > 0) {
          await NotificationService.send(io, {
            type: 'COURSE',
            title: '📝 Bài tập mới',
            content: `${newAssignment.assignedByRole === 'teacher' ? 'Giảng viên' : 'Admin'} vừa giao bài tập mới: "${newAssignment.title}"`,
            receivers: studentIds,
            payload: {
              assignmentId: String(newAssignment._id),
              type: 'assignment',
            },
            link: '/student#materials-assignments'
          });
        }

        // Admin/Staff giao bài → báo GV phụ trách khóa đó
        if (role === 'admin' || role === 'staff') {
          let teacherIds = [];
          if (newAssignment.teacherId) teacherIds.push(String(newAssignment.teacherId));
          if (studentDoc) {
            teacherIds.push(...resolveTeacherIdsForStudentCourse(studentDoc, newAssignment.courseId));
          }
          teacherIds = [...new Set(teacherIds.filter(Boolean))];

          // Gắn teacherId lên bài (để nộp bài báo đúng GV) nếu còn thiếu
          if (!newAssignment.teacherId && teacherIds[0] && mongoose.Types.ObjectId.isValid(teacherIds[0])) {
            newAssignment.teacherId = teacherIds[0];
            await newAssignment.save();
          }

          const studentName = studentDoc?.name || 'học viên';
          if (teacherIds.length > 0) {
            const teacherMsg =
              `Admin giao bài tập "${newAssignment.title}" cho học viên ${studentName}. Hãy chấm bài khi học viên nộp.`;
            await NotificationService.send(io, {
              type: 'COURSE',
              title: '📝 Admin giao bài tập',
              content: teacherMsg,
              receivers: teacherIds,
              payload: {
                assignmentId: String(newAssignment._id),
                studentId: newAssignment.studentId ? String(newAssignment.studentId) : '',
                type: 'assignment',
              },
              link: '/teacher#students',
            });
          }
        }

        const refreshUsers = [
          ...(studentIds || []),
          newAssignment.teacherId,
        ].filter(Boolean);
        emitDataRefresh(io, { type: 'assignment', action: 'create' }, {
          branchId: studentDoc?.branchId || null,
          userIds: refreshUsers,
        });
      } catch (e) {
        logger.error('Error sending notif for new assignment:', e);
      }
    }
    return res.json({ success: true, data: newAssignment });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── Giáo viên cập nhật bài tập ────────────────────────────────────────────
router.put('/:id', [authMiddleware, branchFilter, ...assignmentsGuard('update')], async (req, res) => {
  try {
    if (!['admin', 'staff', 'teacher'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền chỉnh sửa bài tập' });
    }

    const role = String(req.user.role || '').toLowerCase();
    const userId = String(req.user.id || req.user._id || '');

    if (role === 'admin' || role === 'staff') {
      const allowed = await userHasPermission(req.user, PERMISSIONS.MANAGE_STUDENTS);
      if (!allowed) {
        return res.status(403).json({ success: false, message: 'Thiếu quyền quản lý học viên' });
      }
    }

    const existing = await Assignment.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bài tập' });

    if (role === 'teacher' && existing.teacherId && String(existing.teacherId) !== userId) {
      return res.status(403).json({ success: false, message: 'Chỉ sửa bài tập của chính bạn' });
    }

    if (existing.studentId) {
      const stu = await Student.findById(existing.studentId).select('branchId teacherId enrollments').lean();
      if (req.userBranchId && stu?.branchId && String(stu.branchId) !== String(req.userBranchId)) {
        return res.status(403).json({
          success: false,
          message: 'Không có quyền sửa bài tập học viên chi nhánh khác',
        });
      }
      if (role === 'teacher' && stu && !studentMatchesTeacher(stu, userId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền sửa bài tập học viên này' });
      }
    }

    if (await assignmentHasGradedSubmission(req.params.id)) {
      return res.status(403).json({
        success: false,
        message: 'Bài tập đã được chấm điểm - không thể chỉnh sửa. Chỉ có thể sửa điểm.',
      });
    }

    const updates = pickAssignmentUpdate(req.body);
    if (role === 'teacher') {
      updates.teacherId = userId;
    }
    if (updates.status != null && !['active', 'closed'].includes(String(updates.status))) {
      return res.status(400).json({ success: false, message: 'status không hợp lệ' });
    }
    // Never allow client to rewrite attribution
    delete updates.assignedById;
    delete updates.assignedByRole;
    delete updates.assignedByName;

    if (updates.studentId) {
      const targetStudent = await Student.findById(updates.studentId).select('branchId teacherId enrollments').lean();
      if (!targetStudent) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
      }
      if (req.userBranchId && targetStudent.branchId
        && String(targetStudent.branchId) !== String(req.userBranchId)) {
        return res.status(403).json({
          success: false,
          message: 'Không có quyền gán học viên chi nhánh khác',
        });
      }
    }

    const updated = await Assignment.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: 'after' },
    );
    if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy bài tập' });

    const io = req.app.get('io');
    if (io) await emitAssignmentRealtime(io, updated, 'assignment:updated');

    return res.json({ success: true, data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── Giáo viên xóa bài tập ─────────────────────────────────────────────────
router.delete('/:id', [authMiddleware, branchFilter, ...assignmentsGuard('delete')], async (req, res) => {
  try {
    if (!['admin', 'staff', 'teacher'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xóa bài tập' });
    }

    if (req.user.role === 'teacher') {
      const existing = await Assignment.findById(req.params.id).select('teacherId').lean();
      if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bài tập' });
      if (existing.teacherId && String(existing.teacherId) !== String(req.user.id || req.user._id || '')) {
        return res.status(403).json({ success: false, message: 'Chỉ xóa bài tập của chính bạn' });
      }
    } else {
      const existing = await Assignment.findById(req.params.id).select('teacherId studentId courseId').lean();
      if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy bài tập' });
      const allowed = existing.studentId
        ? await mayAccessStudentWork(req, { assignment: existing })
        : await staffMayManage(req);
      if (!allowed) {
        return res.status(403).json({ success: false, message: 'Không có quyền xóa bài tập này' });
      }
    }

    if (await assignmentHasGradedSubmission(req.params.id)) {
      return res.status(403).json({
        success: false,
        message: 'Bài tập đã được chấm điểm - không thể xóa.',
      });
    }

    const deleted = await Assignment.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: 'Không tìm thấy bài tập' });

    await Submission.deleteMany({ assignmentId: req.params.id });

    const io = req.app.get('io');
    if (io) await emitAssignmentRealtime(io, deleted, 'assignment:deleted', deleted._id);

    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── Học viên nộp bài ──────────────────────────────────────────────────────
router.post('/:id/submit', [authMiddleware, ...assignmentsGuard('submit')], async (req, res) => {
  try {
    const { studentId, teacherId, submittedFileUrl } = req.body;

    const assignmentForSubmit = await Assignment.findById(req.params.id);
    if (!assignmentForSubmit) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài tập' });
    }
    if (assignmentForSubmit.studentId && String(assignmentForSubmit.studentId) !== String(studentId)) {
      return res.status(403).json({ success: false, message: 'Bài tập này không được giao cho bạn' });
    }

    if (req.user.role === 'student' && !assignmentForSubmit.studentId) {
      return res.status(403).json({
        success: false,
        message: 'Bài tập không gắn học viên. Vui lòng nhờ giảng viên giao lại bài.',
      });
    }

    // Authorization: Học viên chỉ được nộp bài cho chính mình
    if (req.user.role === 'student' && String(req.user.id || req.user._id) !== String(studentId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền nộp bài cho học viên khác' });
    }

    const io = req.app.get('io');
    const student = await Student.findById(studentId);

    let resolvedTeacherId = mongoose.Types.ObjectId.isValid(String(teacherId || '')) ? teacherId : null;
    if (!resolvedTeacherId) {
      const fromEnrollment = resolveTeacherIdsForStudentCourse(student, assignmentForSubmit.courseId)[0];
      resolvedTeacherId =
        assignmentForSubmit.teacherId ||
        fromEnrollment ||
        student?.teacherId ||
        null;
    }
    if (resolvedTeacherId) resolvedTeacherId = String(resolvedTeacherId);

    const submission = await Submission.findOneAndUpdate(
      { assignmentId: req.params.id, studentId },
      {
        submittedFileUrl,
        status: 'submitted',
        submittedAt: new Date(),
        ...(resolvedTeacherId ? { teacherId: resolvedTeacherId } : {}),
      },
      { returnDocument: 'after', upsert: true }
    );

    if (resolvedTeacherId) {
      const assignment = assignmentForSubmit;
      const isAdminAssign = ['admin', 'staff'].includes(String(assignment?.assignedByRole || '').toLowerCase());
      const submitTitle = '📋 Bài tập mới được nộp';
      const submitContent = isAdminAssign
        ? `Học viên ${student?.name || 'Vô danh'} vừa nộp bài "${assignment?.title || ''}" (Admin giao). Hãy chấm bài.`
        : `Học viên ${student?.name || 'Vô danh'} vừa nộp bài tập "${assignment?.title || ''}".`;

      if (io) {
        const NotificationService = require('../services/NotificationService');
        io.to(`teacher_${resolvedTeacherId}`).emit('submission:new', submission);

        await NotificationService.send(io, {
          type: 'COURSE',
          title: submitTitle,
          content: submitContent,
          receivers: resolvedTeacherId,
          payload: { studentId, assignmentId: req.params.id, type: 'assignment' },
          link: `/teacher#assignments?courseId=${assignment?.courseId || ''}&assignmentId=${req.params.id}&studentId=${studentId}`
        });

        emitDataRefresh(io, { type: 'submission', action: 'create' }, {
          branchId: student?.branchId || null,
          userIds: [studentId, resolvedTeacherId].filter(Boolean),
        });
      }
    }
    try {
      await require('../services/lmsProgressService').grantActivity({
        studentId,
        activity: 'assignment',
        sourceKey: `assignment:${req.params.id}:${studentId}`,
      });
    } catch (xpErr) {
      require('../config/logger').warn({ err: xpErr }, '[LMS_XP] bỏ qua XP bài tập, bài nộp vẫn được ghi');
    }
    return res.json({ success: true, data: submission });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── Giáo viên chấm điểm ───────────────────────────────────────────────────
router.put('/submissions/:submissionId/grade', [authMiddleware, branchFilter, ...assignmentsGuard('grade')], async (req, res) => {
  try {
    if (!['admin', 'staff', 'teacher'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền chấm điểm' });
    }

    const { grade, teacherFeedback } = req.body;
    const existingSubmission = await Submission.findById(req.params.submissionId);
    if (!existingSubmission) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài nộp' });
    }
    const gradedAssignment = await Assignment.findById(existingSubmission.assignmentId)
      .select('teacherId studentId courseId').lean();
    if (!(await mayAccessStudentWork(req, { assignment: gradedAssignment, submission: existingSubmission }))) {
      return res.status(403).json({ success: false, message: 'Bạn không phụ trách bài nộp này nên không thể chấm điểm' });
    }

    const newGrade = Number(grade);
    if (!Number.isFinite(newGrade) || newGrade < 0 || newGrade > 10) {
      return res.status(400).json({ success: false, message: 'Điểm không hợp lệ (0-10)' });
    }

    const isRegrade = existingSubmission.status === 'graded'
      || (existingSubmission.grade != null && Number(existingSubmission.grade) !== newGrade);
    const prevGrade = existingSubmission.grade != null ? Number(existingSubmission.grade) : null;
    const auditAction = isRegrade ? 'assignment.regrade' : 'assignment.grade';

    const historyEntry = {
      at: new Date(),
      oldGrade: isRegrade ? prevGrade : null,
      newGrade,
      actorUserId: String(req.user?.id || ''),
      actorRole: String(req.user?.role || ''),
      actorName: String(req.user?.name || ''),
      note: String(teacherFeedback || '').slice(0, 300),
    };

    const submission = await Submission.findByIdAndUpdate(
      req.params.submissionId,
      {
        $set: { grade: newGrade, teacherFeedback, status: 'graded' },
        $push: { gradeHistory: historyEntry },
      },
      { returnDocument: 'after' },
    );

    try {
      const { writeAudit } = require('../services/auditLogService');
      await writeAudit({
        action: auditAction,
        actorUserId: String(req.user?.id || ''),
        actorRole: String(req.user?.role || ''),
        studentId: submission.studentId,
        entityType: 'submission',
        entityId: String(submission._id),
        oldValue: { grade: prevGrade },
        newValue: { grade: newGrade },
        ip: req.ip,
        userAgent: req.headers['user-agent'] || '',
      });
    } catch (auditErr) {
      logger.warn('[ASSIGNMENTS] grade audit: %s', auditErr.message);
    }

    // Lấy thông tin Assignment để làm "note" (VD: Chấm bài: Thực hành Excel Buổi 3)
    const assignment = await Assignment.findById(submission.assignmentId);
    if (assignment) {
      const student = await Student.findById(submission.studentId);
      const grades = [...(student?.grades || [])];
      const assignmentIdStr = String(assignment._id);
      const titleLower = assignment.title.toLowerCase();

      const matchesAssignment = (g) => {
        if (g.assignmentId && String(g.assignmentId) === assignmentIdStr) return true;
        const note = (g.note || '').toLowerCase();
        if (!note.includes(titleLower)) return false;
        return note.startsWith('bài nộp:') || note.startsWith('cập nhật điểm:') || note.startsWith('sửa điểm:');
      };

      const feedback = teacherFeedback
        || (isRegrade ? 'Giảng viên đã sửa điểm' : 'Đã chấm điểm trực tiếp');

      const newEntry = {
        date: new Date().toISOString(),
        note: isRegrade
          ? `Cập nhật điểm: ${assignment.title} (${prevGrade} → ${grade}) - ${feedback}`
          : `Bài nộp: ${assignment.title} - ${feedback}`,
        grade: Number(grade),
        assignmentId: assignment._id,
      };

      if (isRegrade || grades.some(matchesAssignment)) {
        const filtered = grades.filter((g) => !matchesAssignment(g));
        filtered.push(newEntry);
        await Student.findByIdAndUpdate(submission.studentId, { $set: { grades: filtered } });
      } else {
        await Student.findByIdAndUpdate(submission.studentId, { $push: { grades: newEntry } });
      }
    }

    const io = req.app.get('io');
    if (io) {
      // Emit to student
      io.to(`student_${submission.studentId}`).emit('submission:graded', submission);

      try {
        const NotificationService = require('../services/NotificationService');
        await NotificationService.send(io, {
          type: 'EVALUATION',
          title: isRegrade ? '📝 Điểm bài tập đã được cập nhật' : '✅ Bài tập đã được chấm',
          content: isRegrade
            ? `Giảng viên đã sửa điểm bài tập "${assignment?.title || 'không tên'}". Điểm mới: ${grade}/10.`
            : `Giảng viên đã chấm điểm bài tập "${assignment?.title || 'không tên'}". Điểm: ${grade}/10.`,
          receivers: submission.studentId.toString(),
          payload: {
            assignmentId: String(assignment?._id || submission.assignmentId || ''),
            type: 'assignment',
          },
          link: '/student#materials-assignments'
        });

        let branchId = null;
        try {
          const stu = await Student.findById(submission.studentId).select('branchId').lean();
          branchId = stu?.branchId || null;
        } catch { /* ignore */ }
        emitDataRefresh(io, { type: 'submission', id: submission._id }, {
          branchId,
          userIds: [submission.studentId, submission.teacherId, assignment?.teacherId].filter(Boolean),
        });
      } catch (e) {
        logger.error('Error sending notif for grading:', e);
      }
    }
    return res.json({ success: true, data: submission });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

module.exports = router;
