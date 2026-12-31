const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Tên nhóm không được để trống'],
    trim: true,
  },
  avatar: {
    type: String,
    default: '',
  },
  description: {
    type: String,
    default: '',
  },
  // Phân loại nhóm: 'general' (nhóm chat thường) | 'dewskill_class' (nhóm theo lớp GiaSuTinHoc24h)
  groupType: {
    type: String,
    enum: ['general', 'dewskill_class'],
    default: 'general',
    index: true,
  },
  // Lớp GiaSuTinHoc24h liên kết (nếu là nhóm theo lớp GiaSuTinHoc24h)
  dewskillClassId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DewskillClass',
    default: null,
    index: true,
  },
  dewskillClassName: {
    type: String,
    default: '',
    trim: true,
    maxlength: 160,
  },
  // Danh sách thành viên
  participants: [{
    userId: { type: String, required: true },
    name:   { type: String, required: true },
    role:   { type: String, enum: ['admin', 'teacher', 'student', 'staff'], required: true },
    joinedAt: { type: Date, default: Date.now }
  }],
  // Người tạo nhóm
  createdBy: {
    userId: { type: String, required: true },
    name:   { type: String },
  },
  // Tin nhắn cuối cùng để hiển thị ở sidebar
  lastMessage: {
    content:   { type: String, default: '' },
    senderName: { type: String, default: '' },
    sentAt:    { type: Date, default: Date.now }
  }
}, {
  timestamps: true,
});

// Index để tìm kiếm nhanh nhóm của một user
groupSchema.index({ 'participants.userId': 1 });

module.exports = mongoose.model('Group', groupSchema);
