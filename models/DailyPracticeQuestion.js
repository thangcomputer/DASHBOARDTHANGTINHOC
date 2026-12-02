const mongoose = require('mongoose');

/**
 * Câu hỏi luyện tập hằng ngày. Dữ liệu đáp án theo dạng:
 * - mcq: options + correctIndex
 * - truefalse: answerBool
 * - order: items (đúng thứ tự)
 * - match: pairs [{ left, right }]
 * - fill: text có chỗ trống dạng {{từ}} + distractors (từ gây nhiễu)
 * - sort: groups [{ name, items }]
 * - ribbon_sim: app ('word'|'excel'|'powerpoint'), tabs, correctTabId, correctCommandId, xpReward
 */
const dailyPracticeQuestionSchema = new mongoose.Schema({
  topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'DailyPracticeTopic', required: true },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], required: true },
  type: { type: String, enum: ['mcq', 'truefalse', 'order', 'match', 'fill', 'sort', 'ribbon_sim'], required: true },
  status: { type: String, enum: ['draft', 'published'], default: 'published' },
  source: { type: String, enum: ['manual', 'ai', 'starter'], default: 'manual' },
  prompt: { type: String, required: true, trim: true, maxlength: 600 },
  imageUrl: { type: String, default: '' },
  explanation: { type: String, default: '', trim: true, maxlength: 800 },
  hint: { type: String, default: '', trim: true, maxlength: 300 },
  options: { type: [String], default: undefined },
  correctIndex: { type: Number, default: undefined },
  answerBool: { type: Boolean, default: undefined },
  items: { type: [String], default: undefined },
  pairs: { type: [{ _id: false, left: String, right: String }], default: undefined },
  text: { type: String, default: undefined },
  distractors: { type: [String], default: undefined },
  groups: { type: [{ _id: false, name: String, items: [String] }], default: undefined },
  app: { type: String, enum: ['word', 'excel', 'powerpoint'], default: undefined },
  tabs: {
    type: [{
      _id: false,
      id: String,
      label: String,
      commands: [{
        _id: false,
        id: String,
        label: String,
        icon: String,
      }],
    }],
    default: undefined,
  },
  correctTabId: { type: String, default: undefined },
  correctCommandId: { type: String, default: undefined },
  xpReward: { type: Number, default: undefined },
  createdBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  /** Chặng lộ trình (null = chỉ dùng ở chế độ Luyện tự do). */
  unitId: { type: mongoose.Schema.Types.ObjectId, ref: 'DailyPracticeUnit', default: null },
  /** Mã hạt nước (rỗng = câu dùng chung của cả chặng). */
  nodeKey: { type: String, default: '', trim: true, maxlength: 40 },
  /** Chỉ dùng cho bài Kiểm tra vượt chặng của unitId (không trộn vào bài học thường). */
  forTestOut: { type: Boolean, default: false },
}, { timestamps: true });

dailyPracticeQuestionSchema.index({ topicId: 1, difficulty: 1, status: 1 });
dailyPracticeQuestionSchema.index({ unitId: 1, status: 1, difficulty: 1 });
dailyPracticeQuestionSchema.index({ unitId: 1, nodeKey: 1, difficulty: 1, status: 1 });
dailyPracticeQuestionSchema.index({ unitId: 1, forTestOut: 1, status: 1 });

module.exports = mongoose.models.DailyPracticeQuestion || mongoose.model('DailyPracticeQuestion', dailyPracticeQuestionSchema);
