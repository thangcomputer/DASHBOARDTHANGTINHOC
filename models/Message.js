const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  // Cuộc trò chuyện
  conversationId: {
    type: String,
    required: true,
    index: true,
    // Format: "role1_id1__role2_id2" (sắp xếp alphabetically)
  },

  // Người gửi
  senderId: {
    type: String,
    required: true,
  },
  senderName: {
    type: String,
    required: true,
  },
  senderRole: {
    type: String,
    enum: ['admin', 'teacher', 'student', 'staff', 'system'],
    required: true,
  },
  senderBranchCode: {
    type: String,
    default: '',
  },

  // Người nhận
  receiverId: {
    type: String,
    required: true,
  },
  receiverName: {
    type: String,
    required: true,
  },
  receiverRole: {
    type: String,
    enum: ['admin', 'teacher', 'student', 'staff', 'system', 'group'],
    required: true,
  },
  receiverBranchCode: {
    type: String,
    default: '',
  },

  // Nội dung
  content: {
    type: String,
    required: [true, 'Nội dung tin nhắn không được trống'],
    maxlength: 16000,
  },
  messageType: {
    type: String,
    enum: ['text', 'file', 'image', 'system'],
    default: 'text',
  },
  fileUrl: { type: String, default: '' },
  fileName: { type: String, default: '' },
  fileExpired: { type: Boolean, default: false },
  fileExpiredAt: { type: Date },
  /** Metadata tùy chọn (vd. xếp lịch: scheduleId, date, course…). */
  payload: { type: mongoose.Schema.Types.Mixed, default: null },
  /** Nguồn gửi: human (người dùng), ai (GiaSuTinHoc24h AI Auto-Reply), system. */
  senderType: {
    type: String,
    enum: ['human', 'ai', 'system'],
    default: 'human',
  },
  /** Metadata tin nhắn GiaSuTinHoc24h AI Auto-Reply (source, trigger, triggeringMessageId, idempotencyKey, knowledgeReferences...). */
  aiMetadata: { type: mongoose.Schema.Types.Mixed, default: null },
  /** Số lượt ảnh AI còn lại sau tin này (chỉ tin ảnh gửi Trợ lý AI). */
  aiImageRemaining: { type: Number, default: null },

  // Trạng thái Read & Recall
  isRead:     { type: Boolean, default: false },
  readAt:     { type: Date },
  /** Danh sách userId đã đọc (dùng cho nhóm chat để không mất trạng thái chưa đọc của thành viên khác). */
  readBy:     { type: [{ type: String }], default: [] },
  isRecalled: { type: Boolean, default: false },
  isPinned: { type: Boolean, default: false },
  recipientRejected: { type: Boolean, default: false },

  // Nhóm trò chuyện (nếu có)
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' },
  isGroup: { type: Boolean, default: false },

  // Phản ứng (like, heart, laugh, wow, sad, angry)
  reactions: [{
    type: { type: String },
    userId: { type: String },
    userName: { type: String }
  }],

  // Danh sách ID người dùng đã Xóa mềm tin nhắn này
  hiddenFor: [{ type: String }],
}, {
  timestamps: true,
});

// Index cho truy vấn nhanh
messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ receiverId: 1, isRead: 1 });
messageSchema.index({ senderId: 1, createdAt: -1 });
messageSchema.index({ receiverId: 1, createdAt: -1 });
messageSchema.index({ messageType: 1, fileExpired: 1, createdAt: 1 });
messageSchema.index({ 'aiMetadata.recipientId': 1, createdAt: -1 }, { sparse: true });
messageSchema.index({ groupId: 1, createdAt: -1 }, { sparse: true });
messageSchema.index(
  { 'aiMetadata.idempotencyKey': 1 },
  { unique: true, sparse: true },
);

module.exports = mongoose.model('Message', messageSchema);
