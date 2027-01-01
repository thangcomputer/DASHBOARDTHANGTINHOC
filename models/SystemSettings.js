const mongoose = require('mongoose');

/**
 * Lưu cấu hình toàn hệ thống (Singleton document).
 * Dùng upsert với key cố định 'main' để luôn chỉ có 1 record.
 */
const systemSettingsSchema = new mongoose.Schema({
  _key: { type: String, default: 'main', unique: true },

  // ── Tài khoản ngân hàng thu học phí của Trung tâm ──────────────────
  centerBankCode: { type: String, default: '' },        // BIN/shortName từ VietQR
  centerBankName: { type: String, default: '' },        // Tên hiển thị
  centerBankAccountNumber: { type: String, default: '' },
  centerBankAccountName: { type: String, default: '' }, // Tên chủ tài khoản

  // ── Giá gói tài khoản HV (VND). 0 = chưa bán qua thanh toán, chỉ kích hoạt bằng mã. ──
  subscriptionPrices: {
    '1m': { type: Number, default: 0 },
    '3m': { type: Number, default: 0 },
    '6m': { type: Number, default: 0 },
    '12m': { type: Number, default: 0 },
    lifetime: { type: Number, default: 0 },
  },

  // ── Cấu hình mức XP và chu kỳ đặt lại ví theo loại tài khoản / gói (Admin thiết lập) ──
  subscriptionXpSettings: {
    freeAccountXp: { type: Number, default: 60 },
    courseAccountXp: { type: Number, default: 200 },
    planXp: {
      '1m': { type: Number, default: 400 },
      '3m': { type: Number, default: 500 },
      '6m': { type: Number, default: 600 },
      '12m': { type: Number, default: 800 },
      lifetime: { type: Number, default: 1000 },
    },
    resetCycle: {
      type: String,
      enum: ['daily', 'monthly', 'never'],
      default: 'daily',
    },
    aiQuestionCostXp: { type: Number, default: 10 },
    aiImageCostXp: { type: Number, default: 20 },
  },

  // ── Popup thông báo/quảng cáo (HV / GV / Nhân viên) ─────────────────────
  popupIsActive: { type: Boolean, default: false },
  popupTitle: { type: String, default: '' },
  popupContent: { type: String, default: '' },
  popupImageUrl: { type: String, default: '' },
  popupTargetRole: {
    type: String,
    enum: ['all', 'student', 'student_free', 'student_dewskill', 'student_center', 'teacher', 'staff'],
    default: 'all',
  },
  popupStartAt: { type: Date, default: null }, // null = không giới hạn
  popupEndAt: { type: Date, default: null },
  popupLinkUrl: { type: String, default: '' },
  popupLinkLabel: { type: String, default: '' },
  popupPlatform: { type: String, enum: ['all', 'web', 'app'], default: 'all' },
  popupPurpose: { type: String, enum: ['info', 'sale'], default: 'info' }, // sale: không gửi xuống app

  // ── Cài đặt Web & Mobile Branding (Logo, Favicon, Loading) ─────────────────
  logoUrl: { type: String, default: '' },                 // Logo Web App - Trung tâm
  mobileLogoUrl: { type: String, default: '' },           // Logo Mobile App - Trung tâm
  dewskillLogoUrl: { type: String, default: '' },         // Logo Web App - GiaSuTinHoc24h
  dewskillMobileLogoUrl: { type: String, default: '' },   // Logo Mobile App - GiaSuTinHoc24h
  faviconUrl: { type: String, default: '' },              // Favicon Trung tâm (Public / HV / GV)
  faviconAdminUrl: { type: String, default: '' },         // Favicon khu vực Admin
  dewskillFaviconUrl: { type: String, default: '' },      // Favicon GiaSuTinHoc24h (Cổng & HV GiaSuTinHoc24h)
  loadingStyle: { type: Number, default: 1, min: 1, max: 4 }, // 1-4 kiểu loading screen

  // Legacy staffPopup - giữ schema để không lỗi dữ liệu cũ; UI dùng popupTargetRole=staff
  staffPopup: {
    isActive: { type: Boolean, default: false },
    title: { type: String, default: '' },
    content: { type: String, default: '' },
    updatedAt: { type: Date, default: Date.now },
  },

  // ── Training Data Raw (Dữ liệu Admin tạo ra cho khóa học nội bộ) ─────────
  trainingRawData: {
    type: mongoose.Schema.Types.Mixed,
    default: { videos: [], guides: [], files: [] }
  },

  // ── Student Training Data Raw (Dữ liệu Admin tạo cho học viên) ─────────
  studentTrainingRawData: {
    type: mongoose.Schema.Types.Mixed,
    default: { videos: [], guides: [], files: [] }
  },

  // ── Free Portal Training Data Raw (Tài liệu, Phần mềm, Bài tập riêng cho tài khoản miễn phí) ──
  freePortalTrainingRawData: {
    type: mongoose.Schema.Types.Mixed,
    default: { files: [], softwareLinks: [], assignments: [] }
  },

  // ── Ngân hàng câu hỏi thi + thời gian làm bài (HV) - đồng bộ mọi máy ───
  // Chỉ ghi khi admin PUT; undefined = chưa cấu hình trên server (client dùng local seed cũ)
  studentExamBankRawData: { type: mongoose.Schema.Types.Mixed },
  studentExamMinutesRaw: { type: mongoose.Schema.Types.Mixed },
  /** Thời gian làm bài tự luận / thực hành theo môn (phút) */
  studentEssayExamMinutesRaw: { type: mongoose.Schema.Types.Mixed },

  /** Bắt buộc phần tự luận theo môn: { [subjectId]: true|false }. Mặc định true. */
  studentEssayRequiredRaw: { type: mongoose.Schema.Types.Mixed },

  /** Đề thực hành / tự luận theo môn: { [subjectId]: { fileUrl, fileName, fileType } } */
  studentExamFilesRaw: { type: mongoose.Schema.Types.Mixed, default: {} },

  /** URL âm thanh cảnh báo phòng thi TN (click ngoài / chuyển tab). Trống = beep mặc định. */
  examWarningSoundUrl: { type: String, default: '' },

  // ── Ngân hàng câu hỏi thi Giảng viên (Admin CRUD) - đồng bộ GV mọi máy ───
  teacherExamBankRawData: { type: mongoose.Schema.Types.Mixed },
  /** Tổng thời gian làm bài test trắc nghiệm GV (phút). null = client tự tính theo số câu */
  teacherExamTimeLimitMinutes: { type: Number, default: null },
  teacherExamMinutesRaw: { type: mongoose.Schema.Types.Mixed },
  teacherEssayExamMinutesRaw: { type: mongoose.Schema.Types.Mixed },

  /** Chi tiet mon thi tuy chinh (ngoai 5 mon mac dinh) */
  examSubjectsCustomRaw: { type: mongoose.Schema.Types.Mixed, default: [] },
  /** Nhan nhom mon do Admin tao (mac dinh: Admin tao) */
  examAdminGroupLabel: { type: String, default: 'Admin tạo' },

  // ── Invoice Settings ─────────────────────────────────────────────
  invoiceLogoUrl: { type: String, default: '' },
  invoiceSignatureUrl: { type: String, default: '' },
  invoiceStampText: { type: String, default: 'ĐÃ THANH TOÁN' },

  // ── Admin Profile (cho tài khoản hardcoded) ─────────────────────────────
  adminName: { type: String, default: '' },   // Nếu empty → fallback 'Admin Thắng Tin Học'
  adminAvatar: { type: String, default: '' },
  adminPasswordHash: { type: String, default: '' },   // Nếu empty → dùng MASTER_ADMIN_PASSWORD hoặc dev fallback
  adminTokenVersion: { type: Number, default: 0 },

  // ── Super Admin MFA (TOTP) ─────────────────────────────────────────────
  adminMfaEnabled: { type: Boolean, default: false },
  adminMfaSecret: { type: String, default: '', select: false },
  /** Secret tạm khi setup MFA (chưa enable) */
  adminMfaPendingSecret: { type: String, default: '', select: false },

  // ── Super Admin 2FA OTP qua Zalo OA / Email (Mục 4.3.2) ────────────────
  adminOtp2faEnabled: { type: Boolean, default: false },
  adminOtp2faChannel: { type: String, enum: ['zalo', 'email', 'both'], default: 'both' },
  adminOtp2faPhone: { type: String, default: '' },
  adminOtp2faEmail: { type: String, default: '' },

  // ── Khung Banner Quảng Cáo Học viên & Giảng viên (Carousel) ─────────────────────────────
  studentBanners: [{
    imageUrl: { type: String, default: '' },
    linkUrl: { type: String, default: '' },
    order: { type: Number, default: 0 },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    targetScope: { type: String, default: 'all' },
  }],
  studentBannerSpeed: { type: Number, default: 5 }, // giây

  teacherBanners: [{
    imageUrl: { type: String, default: '' },
    linkUrl: { type: String, default: '' },
    order: { type: Number, default: 0 },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
  }],
  teacherBannerSpeed: { type: Number, default: 5 }, // giây

  // ── Cấu hình Banner Ngày lễ & Khung Avatar đồng bộ (Admin quản trị) ──────────────
  seasonalConfig: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },

  // ── Cấu hình toàn cục GiaSuTinHoc24h AI Auto-Reply (Admin quản trị) ──────────────
  aiAutoReplyGlobal: {
    enabled: { type: Boolean, default: true },
    defaultDelayMinutes: { type: Number, enum: [1, 3, 5, 10, 15, 30], default: 5 },
    allowTeacherToggle: { type: Boolean, default: true },
    maxConsecutiveReplies: { type: Number, default: 2 },
    maxDailyRepliesPerConversation: { type: Number, default: 10 },
    updatedBy: { type: String, default: '' },
    updatedByName: { type: String, default: '' },
    updatedAt: { type: Date, default: null },
  },

  // ── Cấu hình giao diện Danh mục khóa học GiaSuTinHoc24h (Admin chỉnh sửa) ────
  dewskillCatalogUi: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },

  // ── Cấu hình phân tầng Model AI & giới hạn Fair-Use theo từng gói (Admin) ──
  aiPlanModelPolicy: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },

  // ── Cấu hình ưu đãi Giới thiệu bạn bè (giảm học phí, Admin chỉnh sửa) ──
  referralSettings: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },
}, { timestamps: true });

module.exports = mongoose.model('SystemSettings', systemSettingsSchema);
