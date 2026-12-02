const mongoose = require('mongoose');
const { vnDateKey: toVnDateKey } = require('../utils/vnTimezone');

const scheduleSchema = new mongoose.Schema({
  // Giảng viên đặt lịch
  teacherId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Teacher',
    required: true,
  },
  teacherName: { type: String, required: true },

  // Học viên
  studentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
  },
  studentName: { type: String, required: true },
  /** Enrollment cụ thể của học viên; lịch cũ có thể không có field này. */
  enrollmentId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
  },
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    default: null,
  },

  // Lịch
  date: { type: Date, required: true },
  startTime: { type: String, required: true }, // "19:00"
  endTime:   { type: String, default: '' },   // "21:00"

  // Thông tin học
  course: { type: String, required: true },
  linkHoc: { type: String, default: '' }, // Google Meet / Zoom

  // Trạng thái
  status: {
    type: String,
    enum: ['scheduled', 'completed', 'cancelled', 'no_show'],
    default: 'scheduled',
  },

  /**
   * Xác nhận điểm danh của HV (sau cửa sổ 10s hủy của GV).
   * none → pending (chờ HV) → accepted | disputed | confirm_expired
   * confirm_expired: HV không xác nhận trong 1 giờ, chuyển điểm danh bù cho Admin.
   * Chỉ khi accepted/admin_approved (kèm status=completed) mới tính buổi/lương.
   */
  studentConfirmStatus: {
    type: String,
    enum: ['none', 'pending', 'accepted', 'disputed', 'admin_approved', 'admin_rejected', 'confirm_expired'],
    default: 'none',
  },
  studentConfirmExpiredAt: { type: Date, default: null },
  studentConfirmRequestedAt: { type: Date, default: null },
  studentConfirmedAt: { type: Date, default: null },
  attendanceDisputeResolvedAt: { type: Date, default: null },
  attendanceDisputeResolvedBy: { type: String, default: '' },
  /** Điểm / ghi chú tạm khi chờ HV xác nhận (chưa ghi enrollment). */
  attendancePendingGrade: { type: Number, default: null },
  attendancePendingNote: { type: String, default: '' },
  /** Buổi thứ N dự kiến (preview) lúc GV gửi xác nhận. */
  sessionOrdinalPreview: { type: Number, default: null },
  sessionTotalPreview: { type: Number, default: null },

  // Thanh toán
  is_paid_to_teacher: { type: Boolean, default: false }, 
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid'],
    default: 'pending',
  },

  // Nhắc nhở & cảnh báo quá hạn
  reminderSent: { type: Boolean, default: false },
  reminderSentAt: { type: Date },
  overdueNotifiedAt: { type: Date, default: null },
  confirmExpiredNotifiedAt: { type: Date, default: null },

  /** Ngày học theo lịch VN (YYYY-MM-DD, Asia/Ho_Chi_Minh) & khóa idempotent */
  vnDateKey: { type: String, default: '', index: true },
  idempotencyKey: { type: String, default: undefined },

  note: { type: String, default: '' },
  studentNote: { type: String, default: '' },
  hasUnreadStudentNote: { type: Boolean, default: false },
  /** Thời điểm thao tác hủy ca (không phải ngày học). */
  cancelledAt: { type: Date, default: null },
  cancelledBy: { type: String, default: '' },

  /** Snapshot đơn giá lương/buổi tại thời điểm điểm danh hoàn thành + provenance */
  salaryRateSnapshot: { type: Number, default: null, min: 0 },
  attendedBy: { type: String, default: '' },
  attendedByRole: { type: String, default: '' },
  attendedAt: { type: Date, default: null },
  attendanceMethod: { type: String, default: '' },

  /** Trạng thái điểm danh mở rộng & chính sách học bù / dạy thay (P4 HIGH-01) */
  attendanceStatus: {
    type: String,
    enum: ['none', 'present', 'absent_excused', 'absent_unexcused', 'late', 'makeup', 'substitute'],
    default: 'none',
  },
  sessionType: {
    type: String,
    enum: ['regular', 'makeup', 'substitute'],
    default: 'regular',
  },
  originalTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
  substituteTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
  makeupForScheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', default: null },
  countsForStudent: { type: Boolean, default: true },
  countsForTeacherPayroll: { type: Boolean, default: true },

  // Chi nhánh
  branchId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
  branchCode: { type: String, default: '' },
}, {
  timestamps: true,
});

scheduleSchema.index({ teacherId: 1, date: 1 });
scheduleSchema.index({ studentId: 1, date: 1 });
scheduleSchema.index({ studentId: 1, status: 1 });
scheduleSchema.index({ studentId: 1, status: 1, createdAt: -1 });
scheduleSchema.index({ studentId: 1, studentConfirmStatus: 1 });
scheduleSchema.index({ studentConfirmStatus: 1, status: 1 });
scheduleSchema.index({ branchId: 1, date: 1 });
scheduleSchema.index({ branchId: 1, status: 1 });
scheduleSchema.index({ status: 1, date: 1 });

scheduleSchema.pre('validate', function syncVnDateKey(next) {
  if (this.date) {
    const d = new Date(this.date);
    if (!Number.isNaN(d.getTime())) {
      this.vnDateKey = toVnDateKey(d);
    }
  }
  if (typeof next === 'function') next();
});

// ✅ CHỐNG RACE CONDITION: Đảm bảo không trùng lịch Giảng viên
// partialFilter dùng $in (Mongo không hỗ trợ $ne/$not trong partial index)
scheduleSchema.index(
  { teacherId: 1, date: 1, startTime: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['scheduled', 'completed', 'no_show'] } } }
);

// Chống tạo trùng ca cho cùng học viên / khóa học trong ngày VN & chống double submit
scheduleSchema.index(
  { studentId: 1, enrollmentId: 1, vnDateKey: 1, startTime: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['scheduled', 'completed', 'no_show'] }, vnDateKey: { $gt: '' } } }
);
scheduleSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Schedule', scheduleSchema);
