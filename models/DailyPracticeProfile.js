const mongoose = require('mongoose');

/** Tổng XP và chuỗi ngày luyện tập liên tục của học viên. */
const dailyPracticeProfileSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, unique: true },
  xpTotal: { type: Number, default: 0 },
  dailyXp: { type: Number, default: null }, // XP của gói trong ngày, sang ngày đặt lại
  purchasedXp: { type: Number, default: null }, // XP đã mua, giữ qua ngày
  studyXpTotal: { type: Number, default: null }, // XP học tập & luyện tập theo chuỗi tích lũy (tách riêng ví XP quy định, chỉ tăng không trừ)
  streak: { type: Number, default: 0 },
  bestStreak: { type: Number, default: 0 },
  lastPlayedDay: { type: String, default: '' }, // YYYY-MM-DD giờ VN
  streak7RewardKeys: { type: [String], default: [] },
  xpBrokeDay: { type: String, default: '' }, // Ngày VN học viên dùng XP xuống dưới một lượt
  xpAllowanceDay: { type: String, default: '' }, // Ngày VN đã đặt ví về mức gói
  xpAllowanceAmount: { type: Number, default: 0 }, // Mức XP gói đã đặt cho ngày đó (200 hoặc 300)
  aiFreeAskDay: { type: String, default: '' }, // Ngày VN đếm câu hỏi AI miễn phí
  aiFreeAskCount: { type: Number, default: 0 }, // Số câu hỏi AI miễn phí đã dùng trong ngày (tối đa 2)
  xpPurchases: {
    type: [{
      sessionId: { type: String, default: '' },
      xp: { type: Number, default: 0 },
      amount: { type: Number, default: 0 },
      packId: { type: String, default: '' },
      at: { type: Date, default: Date.now },
    }],
    default: [],
  },
  sessionsCount: { type: Number, default: 0 },
  /** Chủ đề lộ trình học viên chọn gần nhất (đồng bộ web + mobile). */
  lastPathTopicId: { type: String, default: '' },
  /** Nhịp học mỗi ngày (5 | 10 | 15 | 20 phút) và trạng thái nhắc giữ chuỗi (đồng bộ web + mobile). */
  microGoalMinutes: { type: Number, default: null },
  streakReminderEnabled: { type: Boolean, default: null },
  spacedBackfilled: { type: Boolean, default: false },
  /** Hàng đợi câu làm sai cho Ôn tập ngắt quãng (Spaced Repetition 1-3-7 ngày). */
  spacedQueue: [{
    _id: false,
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'DailyPracticeQuestion', required: true },
    stage: { type: Number, default: 0 }, // 0: mới sai (+1 ngày), 1: (+3 ngày), 2: (+7 ngày), >=3: hoàn tất
    dueDay: { type: String, default: '' }, // YYYY-MM-DD (giờ VN)
    wrongCount: { type: Number, default: 1 },
    lastReviewedDay: { type: String, default: '' },
  }],
  /** Thông tin mã giới thiệu bạn bè (ưu đãi giảm học phí khi được giới thiệu). */
  referredByStudentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
  referredByCode: { type: String, default: '' },
  referredAt: { type: Date, default: null },
  referralCount: { type: Number, default: 0 },
  referralXpEarned: { type: Number, default: 0 },
  referralDiscountAvailableVnd: { type: Number, default: 0 },
  referralDiscountEarnedVnd: { type: Number, default: 0 },
  referralDiscountUsedVnd: { type: Number, default: 0 },
  referralDiscountConsumedSessions: { type: [String], default: [] },
  /** Vật phẩm Cửa hàng Đổi XP & Phụ kiện Mascot GiaSuTinHoc24h (không ảnh hưởng gói AI). */
  streakFreezeCount: { type: Number, default: 0 },
  lastFreezeUsedDay: { type: String, default: '' },
  lastStreakRecoveredDay: { type: String, default: '' },
  doubleXpUntil: { type: Date, default: null },
  ownedMascotAccessories: { type: [String], default: [] },
  equippedMascotAccessory: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.models.DailyPracticeProfile || mongoose.model('DailyPracticeProfile', dailyPracticeProfileSchema);
