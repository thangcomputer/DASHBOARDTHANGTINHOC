const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  // Người nhận (Giảng viên)
  teacherId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Teacher',
    required: true,
  },
  teacherName: {
    type: String,
    required: true,
  },
  teacherPhone: {
    type: String,
    default: '',
  },

  // Thông tin giao dịch
  amount: {
    type: Number,
    required: [true, 'Số tiền là bắt buộc'],
    min: 0,
  },
  description: {
    type: String,
    default: '',
    // VD: "Thù lao 8 buổi dạy tháng 3/2026"
  },
  month: {
    type: String,
    default: '',
    // VD: "Tháng 3/2026"
  },

  // Trạng thái
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled'],
    default: 'pending',
  },

  // Admin xác nhận
  confirmedBy: {
    type: String,
    default: 'Admin',
  },
  confirmedAt: {
    type: Date,
  },

  // Thông tin ngân hàng
  bankName: { type: String, default: '' },
  bankAccount: { type: String, default: '' },

  // Ghi chú
  note: { type: String, default: '' },

  // Snapshot các buổi/học viên tại thời điểm thanh toán để lịch sử không đổi
  paymentSessionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Schedule' }],
  paymentSessionDetails: [{
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule' },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
    studentCode: { type: String, default: '' },
    studentName: { type: String, default: '' },
    enrollmentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null },
    date: { type: Date, default: null },
    startTime: { type: String, default: '' },
    endTime: { type: String, default: '' },
    courseName: { type: String, default: '' },
    sessionNo: { type: Number, default: null },
    allocatedAmount: { type: Number, default: 0, min: 0 },
  }],

  /** Số buổi được trả trong phiếu (hiển thị popup cho GV) */
  sessionsCount: { type: Number, default: 0, min: 0 },
  /** GV chưa xem popup "Bạn vừa nhận được thanh toán" cho phiếu đã xác nhận này */
  teacherPaymentNoticePending: { type: Boolean, default: false },

  /** Thưởng sao cộng kèm (VNĐ) - tách khỏi lương cứng × buổi */
  starBonusAmount: { type: Number, default: 0, min: 0 },
  /** Các tháng YYYY-MM đã chi thưởng trong phiếu này */
  starBonusMonths: { type: [String], default: [] },

  // Idempotency (tránh double-pay khi retry)
  idempotencyKey: { type: String, default: null },

  // Kiểm soát nội bộ & liên kết Bảng lương tháng GV (P4)
  payrollStatementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TeacherPayrollStatement',
    default: null,
  },
  approvedById: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  paidById: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  paymentMethod: {
    type: String,
    enum: ['', 'bank_transfer', 'cash', 'vietqr', 'other'],
    default: '',
  },
  proofUrl: { type: String, default: '' },

  // Chi nhánh
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Branch',
    default: null,
  },
  branchCode: { type: String, default: '' },
}, {
  timestamps: true,
});

// Index cho truy vấn nhanh
transactionSchema.index({ teacherId: 1, status: 1 });
transactionSchema.index({ teacherId: 1, createdAt: -1 });
transactionSchema.index({ createdAt: -1 });
transactionSchema.index({ status: 1, createdAt: -1 });
transactionSchema.index({ branchId: 1, status: 1 });
transactionSchema.index({ branchId: 1, createdAt: -1 });
transactionSchema.index(
  { teacherId: 1, confirmedAt: 1 },
  { partialFilterExpression: { teacherPaymentNoticePending: true } },
);
transactionSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('Transaction', transactionSchema);
