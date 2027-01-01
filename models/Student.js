const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { getTodayAgeReferenceDate } = require('../utils/studentAge');

/**
 * Schema cho Học Viên
 * Lưu thông tin đăng ký, học phí, tiến độ học
 */
const StudentSchema = new mongoose.Schema(
  {
    // ── Thông tin cá nhân ──────────────────────────────────────────
    name: {
      type: String,
      required: [true, 'Tên học viên là bắt buộc'],
      trim: true,
      uppercase: true,
    },
    email: { type: String, trim: true, lowercase: true },
    googleId: { type: String, sparse: true, unique: true },
    facebookId: { type: String, sparse: true, unique: true },
    zaloId: { type: String, sparse: true, unique: true },
    avatar: { type: String, default: '' },
    gender: { type: String, enum: ['male', 'female', 'Nam', 'Nữ', ''], default: '' },
    age: {
      type: Number,
      min: [10, 'Tuổi tối thiểu là 10'],
      max: [80, 'Tuổi tối đa là 80'],
    },
    ageAsOf: {
      type: String,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Ngày mốc tuổi không hợp lệ'],
    },
    phone: {
      type: String,
      trim: true,
    },
    zalo: {
      type: String,
      required: [function () { return !this.email; }, 'Số Zalo là bắt buộc'],
      trim: true,
    },
    address: { type: String, trim: true },

    // ── Thông tin khóa học ─────────────────────────────────────────
    learningMode: {
      type: String,
      enum: ['ONLINE', 'OFFLINE'],
      default: 'OFFLINE',
    },
    course: {
      type: String,
      required: [true, 'Tên khóa học là bắt buộc'],
      trim: true,
    },
    // Nhiều khóa học / nhiều giảng viên trên cùng 1 tài khoản học viên
    enrollments: [{
      courseName: { type: String, required: true, trim: true },
      courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
      examSubjects: [{ type: String }],
      teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null },
      teacherName: { type: String, default: '' },
      price: { type: Number, default: 0, min: 0 },
      paid: { type: Boolean, default: false },
      paidAt: { type: Date },
      totalSessions: { type: Number, default: 12 },
      remainingSessions: { type: Number, default: 12 },
      completedSessions: { type: Number, default: 0 },
      avgGrade: { type: Number, default: 0, min: 0, max: 10 },
      grades: [{
        date: String,
        note: String,
        grade: Number,
        /** Giờ thao tác (HH:mm) - khi điểm danh / cập nhật */
        time: { type: String, default: '' },
        /** Timestamp thao tác thực tế */
        at: { type: Date },
        assignmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment' },
      }],
      linkHoc: { type: String, default: '' },
      nextClass: { type: String, default: '' },
      nextClassTime: { type: String, default: '' },
      status: {
        type: String,
        enum: ['active', 'completed', 'paused', 'pending_payment', 'refunded', 'cancelled'],
        default: 'active',
      },
      isPrimary: { type: Boolean, default: false },
      registeredAt: { type: Date, default: Date.now },
      /** Quyền học theo enrollment - thu hồi khi hoàn 100% (undefined/true = được học) */
      learningAccess: { type: Boolean, default: true },
      // Quyền theo từng khóa (môn cần camera / mở khóa thi riêng)
      requireWebcam: { type: Boolean, default: false },
      examUnlocked: { type: Boolean, default: false },
      /** Lưu ý Admin gửi GV khi đăng ký khóa - hiện banner trên hồ sơ HV */
      teacherAlert: { type: String, default: '', maxlength: 500 },
      paymentSessionId: { type: String, default: '' },
      /** Đã xem pháo hoa hoàn thành khóa. false = vừa hoàn thành chưa xem. thiếu field = đã cũ, không hiện. */
      courseCelebrationSeen: { type: Boolean },
      // Soft-cancel enrollment
      cancelledAt: { type: Date, default: null },
      cancelReason: { type: String, default: '' },
      refundedAmount: { type: Number, default: 0 },
    }],
    price: {
      type: Number,
      required: [true, 'Học phí là bắt buộc'],
      min: [0, 'Học phí không thể âm'],
    },
    totalSessions: {
      type: Number,
      default: 12,
    },
    remainingSessions: {
      type: Number,
      default: function () { return this.totalSessions; },
    },

    // ── Thanh toán ────────────────────────────────────────────────
    paid: {
      type: Boolean,
      default: false,
    },
    paidAt: { type: Date },
    paidAmount: { type: Number, default: 0 },  // Số tiền thực nhận qua SePay
    paidNote: { type: String, default: '' },    // Nội dung CK ghi nhận
    studentCode: { type: String, default: '' }, // Canonical HV###### (server-generated)
    /** Historical codes for payment/search compatibility - never rewrite finance history */
    legacyStudentCodes: {
      type: [String],
      default: undefined,
      validate: {
        validator(arr) {
          if (arr == null) return true;
          if (!Array.isArray(arr)) return false;
          const seen = new Set();
          for (const c of arr) {
            if (typeof c !== 'string') return false;
            const t = c.trim();
            if (!t) return false;
            const key = t.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
          }
          return true;
        },
        message: 'legacyStudentCodes must be unique non-empty strings',
      },
    },
    // Chi nhánh học viên đăng ký
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      default: null,
    },
    branchCode: { type: String, default: '' }, // Cached: CS1, CS2... dùng trong QR
    // Lịch sử điều chỉnh học phí bởi Admin
    priceHistory: [{
      oldPrice: { type: Number },
      newPrice: { type: Number },
      reason: { type: String, default: '' },
      changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      changedAt: { type: Date, default: Date.now },
    }],
    paymentMethod: {
      type: String,
      default: 'transfer',
    },

    // ── Học tập ───────────────────────────────────────────────────
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teacher',
      default: null,
    },
    grade: {
      type: Number,
      min: 0,
      max: 10,
      default: null,
    },
    lastGrade: {
      type: Number,
      min: 0,
      max: 10,
      default: null,
    },
    avgGrade: {
      type: Number,
      min: 0,
      max: 10,
      default: 0,
    },
    grades: [{
      date: String,
      note: String,
      grade: Number,
      /** Giờ thao tác (HH:mm) - khi điểm danh / cập nhật */
      time: { type: String, default: '' },
      /** Timestamp thao tác thực tế */
      at: { type: Date },
      assignmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment' },
    }],
    /** Nhật ký điểm danh / hủy điểm danh / hủy ca - không tính buổi học */
    activityLog: [{
      type: { type: String, default: 'attendance' },
      date: { type: String, default: '' },
      note: { type: String, default: '' },
      sessionNumber: { type: Number },
      at: { type: Date, default: Date.now },
      byId: { type: String, default: '' },
      byName: { type: String, default: '' },
      scheduleId: { type: String },
      course: { type: String },
    }],
    completedSessions: {
      type: Number,
      default: 0,
    },
    attendanceDates: [{ type: Date }],
    notes: { type: String, default: '' },
    linkHoc: { type: String, default: '' },

    // ── Lớp học Trực tuyến / Virtual Class ───────────────────────
    online_meeting_url: { type: String, default: '' },
    platform_type: {
      type: String,
      enum: ['GOOGLE_MEET', 'ZOOM', 'OTHER'],
      default: 'OTHER'
    },

    // ── Nợ lương Giảng viên ──────────────────────────────────────
    teacher_payment_status: {
      type: String,
      enum: ['UNPAID', 'PARTIAL', 'PAID_IN_ADVANCE', 'COMPLETED'],
      default: 'UNPAID',
    },

    // ── Lịch học kế tiếp (đồng bộ) ──────────────────────────────
    nextClass: { type: String, default: '' },
    nextClassTime: { type: String, default: '' },

    // ── Kiểm soát Phòng Thi (Workflow 2) ─────────────────────────
    studentExamUnlocked: {
      type: Boolean,
      default: false,
      // Chỉ được set = true khi đã hoàn thành đủ totalSessions buổi học
    },
    /** Alias nghiệp vụ / workflow - đồng bộ với studentExamUnlocked khi mở khóa */
    examApproved: {
      type: Boolean,
      default: false,
    },
    requireWebcam: {
      type: Boolean,
      default: false,
      // true: Bắt buộc bật webcam khi thi; false (mặc định): không bắt buộc - admin bật từng HV/khóa
    },

    // ── Tiến độ thi tốt nghiệp (per-subject) ────────────────────
    examProgress: [{
      id: { type: String },                        // Configured exam subject ID
      status: { type: String, default: 'chua_thi' },   // 'chua_thi' | 'dang_thi' | 'dat' | 'khong_dat'
      tracNghiem: {
        score: { type: Number, default: 0 },
        total: { type: Number, default: 15 }
      },
      thucHanh: { type: String, default: 'chua_nop' },   // 'chua_nop' | 'da_nop'
      essayFile: { type: String, default: '' },            // URL file bài tự luận đã upload
      essayScore: { type: Number, default: null },          // Điểm chấm bởi admin (0-10)
      lockUntil: { type: Number, default: null },          // Timestamp: khóa thi lại trong 7 ngày
      /** Optional fields for server-issued, idempotent exam attempts. */
      attemptId: { type: String, default: null },
      attemptStatus: {
        type: String,
        enum: ['active', 'submitted', 'forfeited', null],
        default: null,
      },
      attemptStartedAt: { type: Date, default: null },
      attemptSubmittedAt: { type: Date, default: null },
    }],

    // ── Tài khoản học viên (login) ────────────────────────────────
    password: {
      type: String,
      select: false, // không trả về khi query
    },
    status: {
      type: String,
      default: 'Chờ xếp lớp',
    },
    isFirstLogin: {
      type: Boolean,
      default: false,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    /** Đã xem pháo hoa chào mừng lần đầu (HV/GV). Tài khoản cũ thiếu field = coi như đã xem. */
    welcomeCelebrationSeen: {
      type: Boolean,
      default: false,
    },
    /** Phân loại tài khoản theo hệ sinh thái: 'center' (Thắng Tin Học) hoặc 'dewskill' (GiaSuTinHoc24h). */
    accountType: { type: String, enum: ['center', 'dewskill'], default: 'center', index: true },
    /** Tự đăng ký ở /DANGNHAPMIENPHI. Học viên trung tâm không có field này. */
    freePortal: { type: Boolean, default: false },
    /** Gói Meet còn hạn thì mở hỗ trợ, tin nhắn, phòng thi và bài tập. Mua XP không mở các mục này. */
    freeUnlocked: { type: Boolean, default: false },
    /** Khảo sát một lần khi vào tài khoản miễn phí. */
    freeSurvey: {
      source: { type: String, default: '' },
      sourceNote: { type: String, default: '' },
      level: { type: String, default: '' },
      fear: { type: String, default: '' },
      answeredAt: { type: Date, default: null },
    },
    /** Pháo hoa hoàn thành khóa (legacy 1 khóa, không enrollment). false = chờ xem. */
    courseCelebrationSeen: { type: Boolean },
    tokenVersion: { type: Number, default: 0 },   // ⭐ Anti-sharing: tăng mỗi lần login
    loginAttempts: { type: Number, default: 0 },
    loginLockUntil: { type: Date, default: null },
    lastLogin: { type: Date, default: null },
    lastAccessAt: { type: Date, default: null },
    loginCount: { type: Number, default: 0 },
    refreshToken: { type: String, select: false }, // Refresh token rotation (server-side)
    deviceFingerprint: { type: String, default: null, select: false }, // ⭐ Device lock: fingerprint máy đang đăng nhập
    /** Lịch sử thiết bị đăng nhập (HV). Logout chỉ xóa deviceFingerprint phiên hiện tại, không xóa mảng này. */
    knownDevices: {
      type: [{
        fingerprint: { type: String, default: '' },
        fingerprints: { type: [String], default: [] },
        userAgent: { type: String, default: '' },
        deviceType: { type: String, enum: ['laptop', 'phone', 'tablet'], default: 'laptop' },
        deviceLabel: { type: String, default: '' },
        osFamily: { type: String, default: '' },
        ip: { type: String, default: '' },
        networkKey: { type: String, default: '' },
        locations: { type: [String], default: [] },
        firstSeenAt: { type: Date, default: Date.now },
        lastSeenAt: { type: Date, default: Date.now },
      }],
      default: [],
      select: false,
    },
    knownDeviceCount: { type: Number, default: 0 },
    knownDeviceSummary: { type: String, default: '' },
    /** Khóa đăng nhập HV - tách khỏi status học vụ (Đang học / Chờ xếp lớp). */
    accountLocked: { type: Boolean, default: false },
    accountLockReason: { type: String, default: '' },
    /**
     * Gói tài khoản theo thời hạn. Thiếu trường (HV cũ) = vĩnh viễn.
     * expiresAt null = không hết hạn; quá hạn thì chỉ còn màn gia hạn.
     */
    subscription: {
      plan: { type: String, enum: ['1m', '3m', '6m', '12m', 'lifetime'], default: 'lifetime' },
      expiresAt: { type: Date, default: null },
      activatedAt: { type: Date, default: null },
      /** Phiên thanh toán gần nhất đã cộng hạn - SePay gửi lại thì không cộng lần hai. */
      lastPaymentSessionId: { type: String, default: undefined },
      /** Mốc nhắc đã gửi cho kỳ hạn hiện tại, ví dụ "2026-12-01:7". */
      remindedFor: { type: [String], default: [] },
    },
    /** Gói Hỏi AI Không Giới Hạn (dùng chung GiaSuTinHoc24h & Trung tâm). */
    aiPlan: {
      plan: { type: String, enum: ['', '1d', '1m', '3m', '6m', '12m'], default: '' },
      isUnlimited: { type: Boolean, default: false },
      activatedAt: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
      lastPaymentSessionId: { type: String, default: '' },
    },

    // ── Audit: Ai là người thêm học viên này ──────────────────────
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdByName: { type: String, default: '' },
    createdByBranch: { type: String, default: '' },

    // Soft-delete / lưu trữ khi có lịch sử điểm danh hoặc tài chính
    deletedAt: { type: Date, default: null, index: true },
    archivedReason: { type: String, default: '' },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ── Virtual: Số buổi đã học ────────────────────────────────────────
StudentSchema.virtual('sessionsCompleted').get(function () {
  return this.totalSessions - this.remainingSessions;
});

// ── Virtual: % tiến độ ────────────────────────────────────────────
StudentSchema.virtual('progressPercent').get(function () {
  if (!this.totalSessions) return 0;
  const done = this.completedSessions != null ? this.completedSessions : Math.max(0, this.totalSessions - this.remainingSessions);
  const total = Math.max(this.totalSessions, done + this.remainingSessions);
  return Math.round((done / total) * 100);
});

// ── Middleware: Hash password trước khi save ───────────────────────
StudentSchema.pre('save', async function () {
  this.$locals.welcomeXp = this.isNew;
  if (this.isModified('age')) {
    if (this.age == null) {
      this.ageAsOf = undefined;
    } else {
      this.ageAsOf = getTodayAgeReferenceDate();
    }
  }
  if (this.isModified('password') && this.password) {
    this.password = await bcrypt.hash(this.password, 10);
  }
  // Tự động set paidAt khi paid = true
  if (this.isModified('paid') && this.paid && !this.paidAt) {
    this.paidAt = new Date();
  }
});

StudentSchema.post('save', async function (doc) {
  if (!this.$locals?.welcomeXp) return;
  try {
    await require('../services/lmsProgressService').grantWelcomeXp(doc._id);
  } catch (err) {
    try {
      require('../config/logger').warn({ err }, '[LMS_XP] bỏ qua XP chào mừng, tài khoản vẫn được tạo');
    } catch { /* ignore */ }
  }
});

// ── Virtual: Tài khoản có đang bị tạm khóa đăng nhập không ──────
StudentSchema.virtual('isLoginLocked').get(function () {
  return !!(this.loginLockUntil && new Date(this.loginLockUntil).getTime() > Date.now());
});

// ── Method: Kiểm tra password ────────────────────────────────────
StudentSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// ── Method: Xử lý đăng nhập sai mật khẩu ─────────────────────────
StudentSchema.methods.incLoginAttempts = async function () {
  const { incrementAccountLoginAttempts } = require('../services/loginAttemptService');
  return incrementAccountLoginAttempts({ doc: this, lockField: 'loginLockUntil' });
};

// ── Indexes ──────────────────────────────────────────────────────────────────────
StudentSchema.index({ zalo: 1 });
StudentSchema.index({ phone: 1 });                    // Auth lookup
StudentSchema.index({ course: 1 });
StudentSchema.index({ teacherId: 1 });
StudentSchema.index({ branchId: 1 });
StudentSchema.index({ paid: 1 });
StudentSchema.index({ status: 1 });                    // Lọc "Chờ xếp lớp" / "Đang học"
StudentSchema.index({ studentExamUnlocked: 1 });       // Kiểm tra phòng thi
StudentSchema.index({ teacherId: 1, status: 1 });      // Bộ đôi hay dùng nhất
StudentSchema.index({ 'enrollments.teacherId': 1 });    // GV xem HV qua enrollments
StudentSchema.index({ paid: 1, updatedAt: -1 });     // SePay webhook - HV chưa TT gần đây
StudentSchema.index({ studentCode: 1 }, { sparse: true }); // Match mã HV trong nội dung CK
StudentSchema.index({ branchId: 1, status: 1 });

const Student = mongoose.models.Student || mongoose.model('Student', StudentSchema);
module.exports = Student;
