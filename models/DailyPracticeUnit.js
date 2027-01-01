const mongoose = require('mongoose');

const videoCheckSchema = new mongoose.Schema({
  atSec: { type: Number, default: 0 },
  kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
  prompt: { type: String, default: '', trim: true, maxlength: 300 },
  choices: { type: [String], default: [] },
  answer: { type: String, default: '', trim: true, maxlength: 200 },
  criteria: { type: String, default: '', trim: true, maxlength: 500 },
  shortHint: { type: String, default: '', trim: true, maxlength: 160 },
  paidHint: { type: String, default: '', trim: true, maxlength: 300 },
  hintCostXp: { type: Number, default: 5 },
}, { _id: true });

const lessonFileSchema = new mongoose.Schema({
  id: { type: String, default: '', trim: true, maxlength: 80 },
  title: { type: String, default: '', trim: true, maxlength: 180 },
  url: { type: String, default: '', trim: true, maxlength: 500 },
  name: { type: String, default: '', trim: true, maxlength: 180 },
  size: { type: Number, default: 0 },
}, { _id: false });

const videoGuideFormulaSchema = new mongoose.Schema({
  name: { type: String, default: '', trim: true, maxlength: 160 },
  syntax: { type: String, default: '', trim: true, maxlength: 300 },
  note: { type: String, default: '', trim: true, maxlength: 400 },
}, { _id: false });

const videoGuideSchema = new mongoose.Schema({
  customized: { type: Boolean, default: false },
  formulas: { type: [videoGuideFormulaSchema], default: [] },
  focusSummary: { type: String, default: '', trim: true, maxlength: 1500 },
  shortcuts: { type: [String], default: [] },
  checklist: { type: [String], default: [] },
}, { _id: false });

const dropletExerciseSchema = new mongoose.Schema({
  title: { type: String, default: '', trim: true, maxlength: 180 },
  prompt: { type: String, required: true, trim: true, maxlength: 5000 },
  attachmentUrl: { type: String, default: '', trim: true, maxlength: 500 },
  attachmentName: { type: String, default: '', trim: true, maxlength: 180 },
  expectedAnswers: { type: [String], default: [] },
  gradingMode: { type: String, enum: ['auto', 'ai', 'hybrid'], default: 'hybrid' },
  matchOptions: {
    ignoreCase: { type: Boolean, default: true },
    trimSpaces: { type: Boolean, default: true },
    ignoreAccents: { type: Boolean, default: false },
    numericTolerance: { type: Number, default: 0 },
  },
  aiCriteria: { type: String, default: '', trim: true, maxlength: 1000 },
  hint: { type: String, default: '', trim: true, maxlength: 300 },
  explanation: { type: String, default: '', trim: true, maxlength: 1000 },
  xpReward: { type: Number, default: 10 },
}, { _id: true });

const levelSectionConfigSchema = new mongoose.Schema({
  sectionOrder: {
    type: [String],
    default: () => ['content', 'file', 'video', 'practice'],
  },
  hiddenSections: { type: [String], default: [] },
  sequentialSections: { type: Boolean, default: true },
  sectionLocks: {
    content: { type: String, enum: ['auto', 'unlocked', 'locked'], default: 'auto' },
    file: { type: String, enum: ['auto', 'unlocked', 'locked'], default: 'auto' },
    video: { type: String, enum: ['auto', 'unlocked', 'locked'], default: 'auto' },
    practice: { type: String, enum: ['auto', 'unlocked', 'locked'], default: 'auto' },
  },
  content: {
    title: { type: String, default: '', trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 320 },
    body: { type: String, default: '', trim: true, maxlength: 15000 },
  },
  files: { type: [lessonFileSchema], default: [] },
  video: {
    title: { type: String, default: '', trim: true, maxlength: 160 },
    url: { type: String, default: '', trim: true, maxlength: 500 },
    antiSeek: { type: Boolean, default: true },
    checks: { type: [videoCheckSchema], default: [] },
    guide: { type: videoGuideSchema, default: () => ({}) },
  },
  practice: {
    title: { type: String, default: '', trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 320 },
    questionIds: { type: [String], default: [] },
    itemOrder: { type: [String], default: [] },
    video: {
      title: { type: String, default: '', trim: true, maxlength: 160 },
      url: { type: String, default: '', trim: true, maxlength: 500 },
      antiSeek: { type: Boolean, default: true },
      checks: { type: [videoCheckSchema], default: [] },
      guide: { type: videoGuideSchema, default: () => ({}) },
    },
  },
}, { _id: false });

/** Chặng trong lộ trình luyện tập của một chủ đề (Học → Luyện → Thử thách → Kiểm tra chặng). */
const dailyPracticeUnitSchema = new mongoose.Schema({
  topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'DailyPracticeTopic', required: true },
  title: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, default: '', trim: true, maxlength: 240 },
  /** Ảnh minh họa chặng (URL) - hiện cạnh lộ trình kiểu Duolingo. */
  imageUrl: { type: String, default: '', trim: true, maxlength: 500 },
  /** Màu nền banner chặng (#RRGGBB hoặc rỗng = mặc định). */
  bannerColor: { type: String, default: '', trim: true, maxlength: 20 },
  /** Linh vật banner chặng (id preset, 'custom' dùng imageUrl, hoặc rỗng = tự động). */
  bannerMascot: { type: String, default: '', trim: true, maxlength: 60 },
  sortOrder: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
  /** Buổi video nên xem trước khi luyện chặng này. */
  lessonUnitId: { type: mongoose.Schema.Types.ObjectId, ref: 'LessonUnit', default: null },
  /** Video riêng của chặng - popup danh sách phát. */
  videos: {
    type: [{
      title: { type: String, required: true, trim: true, maxlength: 120 },
      url: { type: String, default: '', trim: true, maxlength: 500 },
      /** Nội dung chữ (bài học) - dùng khi không chỉ có video. */
      content: { type: String, default: '', trim: true, maxlength: 5000 },
      fileUrl: { type: String, default: '', trim: true, maxlength: 500 },
      fileName: { type: String, default: '', trim: true, maxlength: 180 },
      /** Mốc dừng video: chọn, nhập chữ, hoặc chụp màn hình cho AI chấm. */
      checks: {
        type: [{
          atSec: { type: Number, default: 0 },
          kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
          prompt: { type: String, default: '', trim: true, maxlength: 300 },
          choices: { type: [String], default: [] },
          answer: { type: String, default: '', trim: true, maxlength: 200 },
          criteria: { type: String, default: '', trim: true, maxlength: 500 },
          shortHint: { type: String, default: '', trim: true, maxlength: 160 },
          paidHint: { type: String, default: '', trim: true, maxlength: 300 },
          hintCostXp: { type: Number, default: 5 },
        }],
        default: [],
      },
    }],
    default: [],
  },
  /**
   * Nút trên lộ trình chặng.
   * Học bài (icon book): stepVideos.learn = Bài 1, 2… (nội dung +/hoặc video).
   * Luyện/Thử thách: 3 nấc trắc nghiệm Dễ/Vừa/Khó; stepVideos tùy chọn (video ôn).
   */
  pathNodes: {
    type: [{
      key: { type: String, required: true, trim: true, maxlength: 40 },
      label: { type: String, required: true, trim: true, maxlength: 40 },
      icon: { type: String, default: 'dumbbell', trim: true, maxlength: 24 },
      sortOrder: { type: Number, default: 0 },
      active: { type: Boolean, default: true },
      lockMode: { type: String, enum: ['sequential', 'unlocked', 'locked'], default: 'sequential' },
      stepVideos: {
        learn: {
          type: [{
            title: { type: String, required: true, trim: true, maxlength: 120 },
            url: { type: String, default: '', trim: true, maxlength: 500 },
            content: { type: String, default: '', trim: true, maxlength: 5000 },
      fileUrl: { type: String, default: '', trim: true, maxlength: 500 },
      fileName: { type: String, default: '', trim: true, maxlength: 180 },
            /** Mốc dừng video: chọn, nhập chữ, hoặc chụp màn hình cho AI chấm. */
            checks: {
              type: [{
                atSec: { type: Number, default: 0 },
                kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
                prompt: { type: String, default: '', trim: true, maxlength: 300 },
                choices: { type: [String], default: [] },
                answer: { type: String, default: '', trim: true, maxlength: 200 },
                criteria: { type: String, default: '', trim: true, maxlength: 500 },
                shortHint: { type: String, default: '', trim: true, maxlength: 160 },
                paidHint: { type: String, default: '', trim: true, maxlength: 300 },
                hintCostXp: { type: Number, default: 5 },
              }],
              default: [],
            },
          }],
          default: [],
        },
        practice: {
          type: [{
            title: { type: String, required: true, trim: true, maxlength: 120 },
            url: { type: String, default: '', trim: true, maxlength: 500 },
            content: { type: String, default: '', trim: true, maxlength: 5000 },
      fileUrl: { type: String, default: '', trim: true, maxlength: 500 },
      fileName: { type: String, default: '', trim: true, maxlength: 180 },
            /** Mốc dừng video: chọn, nhập chữ, hoặc chụp màn hình cho AI chấm. */
            checks: {
              type: [{
                atSec: { type: Number, default: 0 },
                kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
                prompt: { type: String, default: '', trim: true, maxlength: 300 },
                choices: { type: [String], default: [] },
                answer: { type: String, default: '', trim: true, maxlength: 200 },
                criteria: { type: String, default: '', trim: true, maxlength: 500 },
                shortHint: { type: String, default: '', trim: true, maxlength: 160 },
                paidHint: { type: String, default: '', trim: true, maxlength: 300 },
                hintCostXp: { type: Number, default: 5 },
              }],
              default: [],
            },
          }],
          default: [],
        },
        challenge: {
          type: [{
            title: { type: String, required: true, trim: true, maxlength: 120 },
            url: { type: String, default: '', trim: true, maxlength: 500 },
            content: { type: String, default: '', trim: true, maxlength: 5000 },
      fileUrl: { type: String, default: '', trim: true, maxlength: 500 },
      fileName: { type: String, default: '', trim: true, maxlength: 180 },
            /** Mốc dừng video: chọn, nhập chữ, hoặc chụp màn hình cho AI chấm. */
            checks: {
              type: [{
                atSec: { type: Number, default: 0 },
                kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
                prompt: { type: String, default: '', trim: true, maxlength: 300 },
                choices: { type: [String], default: [] },
                answer: { type: String, default: '', trim: true, maxlength: 200 },
                criteria: { type: String, default: '', trim: true, maxlength: 500 },
                shortHint: { type: String, default: '', trim: true, maxlength: 160 },
                paidHint: { type: String, default: '', trim: true, maxlength: 300 },
                hintCostXp: { type: Number, default: 5 },
              }],
              default: [],
            },
          }],
          default: [],
        },
      },
      /** Cấu hình 3 mức độ độc lập (Dễ, Vừa, Khó) với thứ tự 4 phần (Nội dung, File, Video, Luyện tập). */
      levelConfigs: {
        easy: { type: levelSectionConfigSchema, default: undefined },
        medium: { type: levelSectionConfigSchema, default: undefined },
        hard: { type: levelSectionConfigSchema, default: undefined },
      },
      /** Đề bài tập tự nhập đáp án (Tự khớp / AI chấm) của hạt nước. */
      exercises: { type: [dropletExerciseSchema], default: [] },
    }],
    default: undefined,
  },
  /** @deprecated - ưu tiên pathNodes. */
  stepVideos: {
    learn: {
      type: [{
        title: { type: String, required: true, trim: true, maxlength: 120 },
        url: { type: String, default: '', trim: true, maxlength: 500 },
        content: { type: String, default: '', trim: true, maxlength: 5000 },
      fileUrl: { type: String, default: '', trim: true, maxlength: 500 },
      fileName: { type: String, default: '', trim: true, maxlength: 180 },
        /** Mốc dừng video: chọn, nhập chữ, hoặc chụp màn hình cho AI chấm. */
        checks: {
          type: [{
            atSec: { type: Number, default: 0 },
            kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
            prompt: { type: String, default: '', trim: true, maxlength: 300 },
            choices: { type: [String], default: [] },
            answer: { type: String, default: '', trim: true, maxlength: 200 },
            criteria: { type: String, default: '', trim: true, maxlength: 500 },
            shortHint: { type: String, default: '', trim: true, maxlength: 160 },
            paidHint: { type: String, default: '', trim: true, maxlength: 300 },
            hintCostXp: { type: Number, default: 5 },
          }],
          default: [],
        },
      }],
      default: [],
    },
    practice: {
      type: [{
        title: { type: String, required: true, trim: true, maxlength: 120 },
        url: { type: String, default: '', trim: true, maxlength: 500 },
        content: { type: String, default: '', trim: true, maxlength: 5000 },
      fileUrl: { type: String, default: '', trim: true, maxlength: 500 },
      fileName: { type: String, default: '', trim: true, maxlength: 180 },
        /** Mốc dừng video: chọn, nhập chữ, hoặc chụp màn hình cho AI chấm. */
        checks: {
          type: [{
            atSec: { type: Number, default: 0 },
            kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
            prompt: { type: String, default: '', trim: true, maxlength: 300 },
            choices: { type: [String], default: [] },
            answer: { type: String, default: '', trim: true, maxlength: 200 },
            criteria: { type: String, default: '', trim: true, maxlength: 500 },
            shortHint: { type: String, default: '', trim: true, maxlength: 160 },
            paidHint: { type: String, default: '', trim: true, maxlength: 300 },
            hintCostXp: { type: Number, default: 5 },
          }],
          default: [],
        },
      }],
      default: [],
    },
    challenge: {
      type: [{
        title: { type: String, required: true, trim: true, maxlength: 120 },
        url: { type: String, default: '', trim: true, maxlength: 500 },
        content: { type: String, default: '', trim: true, maxlength: 5000 },
      fileUrl: { type: String, default: '', trim: true, maxlength: 500 },
      fileName: { type: String, default: '', trim: true, maxlength: 180 },
        /** Mốc dừng video: chọn, nhập chữ, hoặc chụp màn hình cho AI chấm. */
        checks: {
          type: [{
            atSec: { type: Number, default: 0 },
            kind: { type: String, enum: ['choice', 'text', 'screen'], default: 'choice' },
            prompt: { type: String, default: '', trim: true, maxlength: 300 },
            choices: { type: [String], default: [] },
            answer: { type: String, default: '', trim: true, maxlength: 200 },
            criteria: { type: String, default: '', trim: true, maxlength: 500 },
            shortHint: { type: String, default: '', trim: true, maxlength: 160 },
            paidHint: { type: String, default: '', trim: true, maxlength: 300 },
            hintCostXp: { type: Number, default: 5 },
          }],
          default: [],
        },
      }],
      default: [],
    },
  },
  /** Chế độ mở khóa bài (áp dụng khi HV có quyền học chủ đề): 'sequential' = Theo lộ trình [mặc định], 'unlocked' = Mở sẵn, 'locked' = Admin khóa. */
  lockMode: { type: String, enum: ['sequential', 'unlocked', 'locked'], default: 'sequential' },
  /** Chặng hệ thống tự tạo để gom câu hỏi cũ chưa xếp chặng. */
  autoKey: { type: String, default: undefined },
}, { timestamps: true });

dailyPracticeUnitSchema.index({ topicId: 1, sortOrder: 1, createdAt: 1 });
dailyPracticeUnitSchema.index(
  { topicId: 1, autoKey: 1 },
  { unique: true, partialFilterExpression: { autoKey: { $type: 'string' } } },
);

module.exports = mongoose.models.DailyPracticeUnit || mongoose.model('DailyPracticeUnit', dailyPracticeUnitSchema);
