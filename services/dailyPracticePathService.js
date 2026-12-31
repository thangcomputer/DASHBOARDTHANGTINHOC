'use strict';

const mongoose = require('mongoose');
const DailyPracticeTopic = require('../models/DailyPracticeTopic');
const DailyPracticeUnit = require('../models/DailyPracticeUnit');
const DailyPracticeQuestion = require('../models/DailyPracticeQuestion');
const DailyPracticePathProgress = require('../models/DailyPracticePathProgress');
const DailyPracticeProfile = require('../models/DailyPracticeProfile');
const LessonUnit = require('../models/LessonUnit');
const Student = require('../models/Student');
const GiaSuTinHoc24hClass = require('../models/GiaSuTinHoc24hClass');
const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');
const rules = require('./dailyPracticeRules');
const lessonPracticeService = require('./lessonPracticeService');
const lmsProgressService = require('./lmsProgressService');
const learningGoalService = require('./learningGoalService');
const subscriptionService = require('./subscriptionService');
const logger = require('../config/logger');
const {
  PRACTICE_VIDEO_TOKEN,
  buildPracticeSequence,
  splitPracticeSequence,
} = require('../shared/dailyPractice/practiceSequence.cjs');
const { getCompletedRegisteredSubjects } = require('../shared/dailyPractice/completedSubjects.cjs');
const {
  normalizeStageBannerColor,
  normalizeStageBannerMascot,
} = require('../shared/dailyPractice/stageBannerTheme.cjs');
const { gradeExerciseSubmission } = require('./dailyPracticeExerciseGrader');

const { httpError } = rules;

/** Mỗi chặng: 3 cấp Dễ → Vừa → Khó (làm xong cấp trước mới mở cấp sau; xong Khó mở chặng tiếp). */
const PATH_STEPS = [
  { key: 'learn', label: 'Dễ', difficulty: 'easy' },
  { key: 'practice', label: 'Vừa', difficulty: 'medium' },
  { key: 'challenge', label: 'Khó', difficulty: 'hard' },
];
/** Chỉ dùng nội bộ / dữ liệu cũ (kiểm tra vượt, tiến độ legacy). */
const LEGACY_CHECKPOINT = 'checkpoint';
const STEPS = [...PATH_STEPS, { key: LEGACY_CHECKPOINT, label: 'Kiểm tra chặng', difficulty: null }];
const STEP_KEYS = STEPS.map((step) => step.key);
const PATH_STEP_KEYS = PATH_STEPS.map((step) => step.key);
const STEP_PASS_PERCENT = 60;
const CHECKPOINT_PASS_PERCENT = 80;
/** Nút mặc định trên lộ trình mỗi chặng mới (admin có thể thêm/bớt/sửa). */
const DEFAULT_PATH_NODES = [
  { key: 'study', label: 'Học bài', icon: 'book' },
  { key: 'practice-1', label: 'Luyện tập', icon: 'dumbbell' },
  { key: 'challenge', label: 'Thử thách', icon: 'flame' },
  { key: 'practice-2', label: 'Luyện tập', icon: 'dumbbell' },
  { key: 'complete', label: 'Hoàn thành', icon: 'crown' },
];
const MIN_UNIT_QUESTIONS = 4;
const GENERAL_UNIT = { autoKey: 'general', title: 'Tổng hợp', description: 'Ôn tập tổng hợp các câu hỏi của chủ đề' };

function requireId(value, label) {
  if (!mongoose.Types.ObjectId.isValid(String(value || ''))) throw httpError(400, `${label} không hợp lệ`);
  return new mongoose.Types.ObjectId(String(value));
}

function stepMeta(key) {
  return STEPS.find((step) => step.key === key) || null;
}

function passPercent(step, { testOut = false } = {}) {
  if (testOut || step === LEGACY_CHECKPOINT) return CHECKPOINT_PASS_PERCENT;
  return STEP_PASS_PERCENT;
}

function hasTestOutAccess(student, now = new Date()) {
  if (student?.freePortal !== true) return true;
  const status = subscriptionService.statusOf(student, now);
  if (status.state === 'expired' || status.freeTier) return false;
  return Boolean(status.meetLifetime || status.state === 'active' || status.state === 'expiring');
}

async function loadFullAccessTopicIds(studentId, now = new Date()) {
  if (!mongoose.Types.ObjectId.isValid(String(studentId || ''))) return new Set();
  const accessRows = await StudentGiaSuTinHoc24hClassAccess.find({
    studentId,
    isVisible: true,
    accessLevel: { $ne: 'preview' },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  })
    .select('classId')
    .lean();
  const classIds = [...new Set(accessRows.map((row) => row.classId).filter(Boolean))];
  if (!classIds.length) return new Set();
  const classes = await GiaSuTinHoc24hClass.find({ _id: { $in: classIds }, isActive: true })
    .select('dailyPracticeTopicIds')
    .lean();
  const topicIds = new Set();
  for (const cls of classes) {
    for (const topicId of Array.isArray(cls.dailyPracticeTopicIds) ? cls.dailyPracticeTopicIds : []) {
      if (topicId) topicIds.add(String(topicId));
    }
  }
  return topicIds;
}

function emptyStepVideos() {
  return { learn: [], practice: [], challenge: [] };
}

function isStudyNode(node) {
  return String(node?.icon || '') === 'book';
}

function normalizePathNodes(unit) {
  const raw = unit?.pathNodes;
  if (Array.isArray(raw) && raw.length) {
    return [...raw]
      .filter((node) => node.active !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || String(a.key).localeCompare(String(b.key)));
  }
  /** Chặng chưa cấu hình nút → đủ 5 nút kiểu Duolingo (Học bài → Luyện → Thử thách → …). */
  return DEFAULT_PATH_NODES.map((preset, index) => ({
    ...preset,
    sortOrder: index,
    active: true,
    stepVideos: index === 0 ? (unit?.stepVideos || emptyStepVideos()) : emptyStepVideos(),
  }));
}

function progressStepKey(nodeKey, levelKey) {
  return `${nodeKey}:${levelKey}`;
}

function usesCompositeProgress(done) {
  for (const key of done) {
    if (String(key).includes(':')) return true;
  }
  return false;
}

function isLevelDone(done, nodeKey, levelKey, nodeIndex, unitCompleted) {
  if (unitCompleted) return true;
  if (done.has(progressStepKey(nodeKey, levelKey))) return true;
  if (done.has(LEGACY_CHECKPOINT)) return true;
  if (nodeIndex === 0 && !usesCompositeProgress(done) && done.has(levelKey)) return true;
  return false;
}

function studyLessonVideos(node) {
  return node?.stepVideos?.learn || [];
}

function isLessonWatched(watched, nodeKey, video) {
  if (!watched) return false;
  const mongoId = String(video.id || video._id || '');
  if (!mongoId) return false;
  return watched.has(stepVideoId(nodeKey, 'learn', mongoId)) || watched.has(mongoId);
}

function hasSingleLevelContent(raw) {
  if (!raw || typeof raw !== 'object') return false;
  return Boolean(
    String(raw.content?.body || '').trim()
    || String(raw.content?.title || '').trim()
    || String(raw.content?.description || '').trim()
    || (Array.isArray(raw.files) && raw.files.length > 0)
    || String(raw.video?.url || '').trim()
    || String(raw.practice?.title || '').trim()
    || String(raw.practice?.description || '').trim()
    || String(raw.practice?.video?.url || '').trim(),
  );
}

function isLevelConfigComplete(node, diff, completedSections) {
  const levelConfigs = buildNodeLevelConfigsForStudent(node);
  const cfg = levelConfigs?.[diff];
  if (!cfg) return false;
  if (!hasSingleLevelContent(cfg)) return true;
  if (!completedSections || completedSections.size === 0) return false;
  const hidden = new Set(Array.isArray(cfg.hiddenSections) ? cfg.hiddenSections : []);
  const locks = cfg.sectionLocks || {};
  const order = (Array.isArray(cfg.sectionOrder) ? cfg.sectionOrder : DEFAULT_SECTION_ORDER)
    .filter((k) => DEFAULT_SECTION_ORDER.includes(k) && !hidden.has(k) && locks[k] !== 'locked');
  if (!order.length) return true;
  return order.every((secKey) => completedSections.has(`${node.key}:${diff}:${secKey}`));
}

function hasConfiguredLevelContent(node) {
  if (!node?.levelConfigs) return false;
  return DIFFICULTY_KEYS.some((diff) => hasSingleLevelContent(node.levelConfigs[diff]));
}

function areExercisesComplete(node, passedExercises = null, skippedExercises = null) {
  const list = Array.isArray(node?.exercises) ? node.exercises : [];
  if (!list.length) return true;
  const hasPassed = Boolean(passedExercises && passedExercises.size > 0);
  const hasSkipped = Boolean(skippedExercises && skippedExercises.size > 0);
  if (!hasPassed && !hasSkipped) return false;
  return list.every((ex) => {
    const eid = String(ex?._id || ex?.id || '');
    const key = `${node.key}:${eid}`;
    return Boolean(eid && ((hasPassed && passedExercises.has(key)) || (hasSkipped && skippedExercises.has(key))));
  });
}

function unitHasInteractiveContent(unit) {
  const nodes = normalizePathNodes(unit);
  return nodes.some((node) => (
    (Array.isArray(node.exercises) && node.exercises.length > 0)
    || hasConfiguredLevelContent(node)
    || (Array.isArray(node.stepVideos?.learn) && node.stepVideos.learn.length > 0)
  ));
}

/** Nút Học bài (icon book) hoặc Bài tập (clipboard): xong khi hoàn thành cả 3 mức / bài tập; nút khác: xong 3 nấc Dễ/Vừa/Khó. */
function isNodeComplete(done, node, nodeIndex, unitCompleted, watched = null, completedSections = null, passedExercises = null, skippedExercises = null) {
  if (unitCompleted) return true;
  const exercises = Array.isArray(node?.exercises) ? node.exercises : [];
  const hasExercises = exercises.length > 0;
  const exercisesDone = !hasExercises || areExercisesComplete(node, passedExercises, skippedExercises);
  if (isStudyNode(node) || String(node?.icon || '') === 'clipboard') {
    const hasConfiguredLevels = hasConfiguredLevelContent(node);
    const lessons = studyLessonVideos(node);
    if (!hasConfiguredLevels && !lessons.length && !hasExercises) return true;
    const studyOk = hasConfiguredLevels
      ? DIFFICULTY_KEYS.every((diff) => isLevelConfigComplete(node, diff, completedSections))
      : (!lessons.length || lessons.every((video) => isLessonWatched(watched, node.key, video)));
    return studyOk && exercisesDone;
  }
  const quizOk = PATH_STEP_KEYS.every((levelKey) => isLevelDone(done, node.key, levelKey, nodeIndex, false));
  return quizOk && exercisesDone;
}

function isFinalUnitLevel(unit, nodeKey, levelKey) {
  const nodes = normalizePathNodes(unit);
  const last = nodes[nodes.length - 1];
  return Boolean(last && last.key === nodeKey && levelKey === 'challenge');
}

const DEFAULT_SECTION_ORDER = ['content', 'file', 'video', 'practice'];
const DIFFICULTY_KEYS = ['easy', 'medium', 'hard'];
const DIFFICULTY_STEP_MAP = { easy: 'learn', medium: 'practice', hard: 'challenge' };
const STEP_DIFFICULTY_MAP = { learn: 'easy', practice: 'medium', challenge: 'hard' };

function normalizeSectionOrder(raw) {
  const seen = new Set();
  const list = [];
  for (const key of Array.isArray(raw) ? raw : []) {
    const clean = String(key || '').trim();
    if (DEFAULT_SECTION_ORDER.includes(clean) && !seen.has(clean)) {
      seen.add(clean);
      list.push(clean);
    }
  }
  for (const key of DEFAULT_SECTION_ORDER) {
    if (!seen.has(key)) list.push(key);
  }
  return list;
}

function normalizeHiddenSections(raw) {
  const seen = new Set();
  const list = [];
  for (const key of Array.isArray(raw) ? raw : []) {
    const clean = String(key || '').trim();
    if (DEFAULT_SECTION_ORDER.includes(clean) && !seen.has(clean)) {
      seen.add(clean);
      list.push(clean);
    }
  }
  return list;
}

const SECTION_LOCK_MODES = ['auto', 'unlocked', 'locked'];

function normalizeSectionLocks(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const key of DEFAULT_SECTION_ORDER) {
    const val = String(src[key] || '').trim();
    out[key] = SECTION_LOCK_MODES.includes(val) ? val : 'auto';
  }
  return out;
}

function isSectionUnlockedForStudent(cfg, secKey, completedSet, nodeKey, diff, testedOut = false) {
  const locks = normalizeSectionLocks(cfg?.sectionLocks);
  if (locks[secKey] === 'locked') return false;
  if (locks[secKey] === 'unlocked') return true;
  if (testedOut || !cfg || cfg.sequentialSections === false) return true;
  const hidden = new Set(cfg.hiddenSections || []);
  const order = (cfg.sectionOrder?.length ? cfg.sectionOrder : DEFAULT_SECTION_ORDER)
    .filter((k) => !hidden.has(k) && locks[k] !== 'locked');
  const idx = order.indexOf(secKey);
  if (idx <= 0) return idx === 0;
  return order.slice(0, idx).every((prevKey) => completedSet.has(`${nodeKey}:${diff}:${prevKey}`));
}

function mapLevelFiles(list) {
  return (Array.isArray(list) ? list : [])
    .filter((f) => f && String(f.url || '').trim())
    .map((f, idx) => ({
      id: String(f.id || `file-${idx + 1}`),
      title: String(f.title || f.name || '').trim().slice(0, 180),
      url: String(f.url || '').trim().slice(0, 500),
      name: String(f.name || f.title || '').trim().slice(0, 180) || 'Tài liệu bài học',
      size: Number(f.size) || 0,
    }));
}

function emptyVideoGuide() {
  return {
    customized: false,
    formulas: [],
    focusSummary: '',
    shortcuts: [],
    checklist: [],
  };
}

function normalizeVideoGuide(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const formulas = (Array.isArray(src.formulas) ? src.formulas : [])
    .map((item) => ({
      name: String(item?.name || '').trim().slice(0, 160),
      syntax: String(item?.syntax || '').trim().slice(0, 300),
      note: String(item?.note || '').trim().slice(0, 400),
    }))
    .filter((item) => item.name || item.syntax || item.note)
    .slice(0, 20);
  const shortcuts = (Array.isArray(src.shortcuts) ? src.shortcuts : [])
    .map((line) => String(line || '').trim().slice(0, 260))
    .filter(Boolean)
    .slice(0, 25);
  const checklist = (Array.isArray(src.checklist) ? src.checklist : [])
    .map((line) => String(line || '').trim().slice(0, 260))
    .filter(Boolean)
    .slice(0, 25);
  const focusSummary = String(src.focusSummary || '').trim().slice(0, 1500);
  const customized = Boolean(
    src.customized === true
    || formulas.length
    || focusSummary
    || shortcuts.length
    || checklist.length,
  );
  return {
    customized,
    formulas,
    focusSummary,
    shortcuts,
    checklist,
  };
}

function normalizePracticeItemOrder(raw) {
  const seen = new Set();
  const out = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const token = String(entry || '').trim();
    if (!token || seen.has(token)) continue;
    if (token === PRACTICE_VIDEO_TOKEN || mongoose.Types.ObjectId.isValid(token)) {
      seen.add(token);
      out.push(token);
    }
  }
  return out.slice(0, 60);
}

function emptyLevelConfig() {
  return {
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    hiddenSections: [],
    sequentialSections: true,
    sectionLocks: normalizeSectionLocks(),
    content: { title: '', description: '', body: '' },
    files: [],
    video: { title: '', url: '', antiSeek: true, checks: [], guide: emptyVideoGuide() },
    practice: { title: '', description: '', itemOrder: [], video: { title: '', url: '', antiSeek: true, checks: [], guide: emptyVideoGuide() } },
  };
}

function mapSingleLevelConfig(raw, fallbackVideo = null, { admin = false } = {}) {
  const hasRaw = raw && typeof raw === 'object' && (
    raw.content?.body || raw.content?.title || raw.content?.description
    || (Array.isArray(raw.files) && raw.files.length)
    || raw.video?.url || (Array.isArray(raw.video?.checks) && raw.video.checks.length)
    || raw.video?.guide?.customized
    || raw.practice?.title || raw.practice?.description
    || (Array.isArray(raw.practice?.itemOrder) && raw.practice.itemOrder.length)
    || raw.practice?.video?.url || (Array.isArray(raw.practice?.video?.checks) && raw.practice.video.checks.length)
    || raw.practice?.video?.guide?.customized
    || (Array.isArray(raw.sectionOrder) && raw.sectionOrder.length)
    || (Array.isArray(raw.hiddenSections) && raw.hiddenSections.length)
    || raw.sequentialSections === false
    || Object.values(raw.sectionLocks || {}).some((v) => v && v !== 'auto')
    || raw.video?.antiSeek === false
  );
  if (hasRaw) {
    return {
      sectionOrder: normalizeSectionOrder(raw.sectionOrder),
      hiddenSections: normalizeHiddenSections(raw.hiddenSections),
      sequentialSections: raw.sequentialSections !== false,
      sectionLocks: normalizeSectionLocks(raw.sectionLocks),
      content: {
        title: String(raw.content?.title || '').trim(),
        description: String(raw.content?.description || '').trim(),
        body: String(raw.content?.body || '').trim(),
      },
      files: mapLevelFiles(raw.files),
      video: {
        title: String(raw.video?.title || '').trim(),
        url: String(raw.video?.url || '').trim(),
        antiSeek: raw.video?.antiSeek !== false,
        checks: mapChecks(raw.video?.checks, { admin }),
        guide: normalizeVideoGuide(raw.video?.guide),
      },
      practice: {
        title: String(raw.practice?.title || '').trim(),
        description: String(raw.practice?.description || '').trim(),
        itemOrder: normalizePracticeItemOrder(raw.practice?.itemOrder),
        video: {
          title: String(raw.practice?.video?.title || '').trim(),
          url: String(raw.practice?.video?.url || '').trim(),
          antiSeek: raw.practice?.video?.antiSeek !== false,
          checks: mapChecks(raw.practice?.video?.checks, { admin }),
          guide: normalizeVideoGuide(raw.practice?.video?.guide),
        },
      },
    };
  }
  if (fallbackVideo && (fallbackVideo.content || fallbackVideo.fileUrl || fallbackVideo.url || fallbackVideo.title)) {
    return {
      sectionOrder: [...DEFAULT_SECTION_ORDER],
      hiddenSections: [],
      sequentialSections: true,
      sectionLocks: normalizeSectionLocks(),
      content: {
        title: String(fallbackVideo.title || '').trim(),
        description: '',
        body: String(fallbackVideo.content || '').trim(),
      },
      files: fallbackVideo.fileUrl
        ? [{
          id: 'legacy-file-1',
          title: String(fallbackVideo.fileName || 'Tài liệu đính kèm').trim(),
          url: String(fallbackVideo.fileUrl || '').trim(),
          name: String(fallbackVideo.fileName || 'Tài liệu đính kèm').trim(),
          size: 0,
        }]
        : [],
      video: {
        title: String(fallbackVideo.title || '').trim(),
        url: String(fallbackVideo.url || '').trim(),
        antiSeek: fallbackVideo.antiSeek !== false,
        checks: mapChecks(fallbackVideo.checks, { admin }),
        guide: emptyVideoGuide(),
      },
      practice: { title: '', description: '', itemOrder: [], video: { title: '', url: '', antiSeek: true, checks: [], guide: emptyVideoGuide() } },
    };
  }
  return emptyLevelConfig();
}

function mapNodeLevelConfigs(node, { admin = false } = {}) {
  const rawLevels = node?.levelConfigs || {};
  const sv = node?.stepVideos || {};
  return {
    easy: mapSingleLevelConfig(rawLevels.easy, sv.learn?.[0] || null, { admin }),
    medium: mapSingleLevelConfig(rawLevels.medium, sv.practice?.[0] || null, { admin }),
    hard: mapSingleLevelConfig(rawLevels.hard, sv.challenge?.[0] || null, { admin }),
  };
}

function levelConfigsInput(raw, nodeLabel = 'Bài') {
  const out = {};
  for (const diff of DIFFICULTY_KEYS) {
    const cfg = raw?.[diff] || {};
    const files = (Array.isArray(cfg.files) ? cfg.files : [])
      .map((f, idx) => {
        const url = String(f?.url || '').trim().slice(0, 500);
        if (!url) return null;
        if (!isValidMediaUrl(url)) throw httpError(400, `${nodeLabel} (${diff}): file ${idx + 1} không hợp lệ`);
        const name = String(f?.name || f?.title || '').trim().slice(0, 180) || `Tài liệu ${idx + 1}`;
        return {
          id: String(f?.id || `file-${idx + 1}`).trim().slice(0, 80),
          title: String(f?.title || name).trim().slice(0, 180),
          url,
          name,
          size: Math.max(0, Number(f?.size) || 0),
        };
      })
      .filter(Boolean)
      .slice(0, 20);
    const videoUrl = String(cfg.video?.url || '').trim().slice(0, 500);
    if (videoUrl && !isValidMediaUrl(videoUrl)) {
      throw httpError(400, `${nodeLabel} (${diff}): link video không hợp lệ`);
    }
    const practiceVideoUrl = String(cfg.practice?.video?.url || '').trim().slice(0, 500);
    if (practiceVideoUrl && !isValidMediaUrl(practiceVideoUrl)) {
      throw httpError(400, `${nodeLabel} (${diff}): link video luyện tập không hợp lệ`);
    }
    out[diff] = {
      sectionOrder: normalizeSectionOrder(cfg.sectionOrder),
      hiddenSections: normalizeHiddenSections(cfg.hiddenSections),
      sequentialSections: cfg.sequentialSections !== false,
      sectionLocks: normalizeSectionLocks(cfg.sectionLocks),
      content: {
        title: String(cfg.content?.title || '').trim().slice(0, 160),
        description: String(cfg.content?.description || '').trim().slice(0, 320),
        body: String(cfg.content?.body || '').trim().slice(0, 15000),
      },
      files,
      video: {
        title: String(cfg.video?.title || '').trim().slice(0, 160),
        url: videoUrl,
        antiSeek: cfg.video?.antiSeek !== false,
        checks: checksInput(cfg.video?.checks, `${nodeLabel} (${diff})`),
        guide: normalizeVideoGuide(cfg.video?.guide),
      },
      practice: {
        title: String(cfg.practice?.title || '').trim().slice(0, 160),
        description: String(cfg.practice?.description || '').trim().slice(0, 320),
        itemOrder: normalizePracticeItemOrder(cfg.practice?.itemOrder),
        video: {
          title: String(cfg.practice?.video?.title || '').trim().slice(0, 160),
          url: practiceVideoUrl,
          antiSeek: cfg.practice?.video?.antiSeek !== false,
          checks: checksInput(cfg.practice?.video?.checks, `${nodeLabel} (${diff}) · Luyện tập`),
          guide: normalizeVideoGuide(cfg.practice?.video?.guide),
        },
      },
    };
  }
  return out;
}

function buildExerciseHint(ex = {}) {
  const explicit = String(ex?.hint || '').trim();
  if (explicit) return explicit;

  const expectedList = Array.isArray(ex?.expectedAnswers)
    ? ex.expectedAnswers.map((a) => String(a || '').trim()).filter(Boolean)
    : [];
  const first = expectedList[0] || '';
  if (first) {
    if (first.startsWith('=')) {
      const fnMatch = first.match(/^=([A-Za-z0-9_.]+)\(/);
      if (fnMatch) {
        return `Gợi ý: Công thức bắt đầu bằng dấu "=" và sử dụng hàm ${fnMatch[1].toUpperCase()}(...). Chú ý đủ dấu ngoặc và đối số.`;
      }
      return `Gợi ý: Bắt đầu bằng "${first.slice(0, Math.min(8, first.length))}..." (gồm ${first.length} ký tự).`;
    }
    if (/\+/.test(first)) {
      const parts = first.split('+').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const lastInitial = parts[parts.length - 1].slice(0, 1);
        return `Gợi ý: Tổ hợp gồm ${parts.length} phím nối bằng dấu "+", bắt đầu bằng "${parts[0]} + ${lastInitial}..."`;
      }
    }
    const prefixLen = Math.min(8, Math.max(2, Math.floor(first.length * 0.35)));
    return `Gợi ý: Đáp án ngắn gồm khoảng ${first.length} ký tự, bắt đầu bằng "${first.slice(0, prefixLen)}..."`;
  }

  const criteria = String(ex?.aiCriteria || '').trim();
  if (criteria) {
    return `Gợi ý: ${criteria.slice(0, 160)}`;
  }
  return 'Gợi ý: Hãy đọc kỹ yêu cầu đề bài và nhập ngắn gọn đúng tổ hợp phím, công thức hoặc từ khóa chính.';
}

function mapExercises(list, { admin = false, passedSet = null, skippedSet = null, nodeKey = '' } = {}) {
  return (Array.isArray(list) ? list : []).map((ex, idx) => {
    const id = String(ex._id || ex.id || `ex-${idx + 1}`);
    const key = `${nodeKey}:${id}`;
    const passed = Boolean(passedSet && nodeKey && passedSet.has(key));
    const skipped = !passed && Boolean(skippedSet && nodeKey && skippedSet.has(key));
    const base = {
      id,
      title: String(ex.title || '').trim() || `Bài tập ${idx + 1}`,
      prompt: String(ex.prompt || '').trim(),
      attachmentUrl: String(ex.attachmentUrl || '').trim(),
      attachmentName: String(ex.attachmentName || '').trim(),
      gradingMode: ['auto', 'ai', 'hybrid'].includes(ex.gradingMode) ? ex.gradingMode : 'hybrid',
      xpReward: Math.max(0, Math.min(50, Math.round(Number(ex.xpReward) || 10))),
    };
    if (admin) {
      return {
        ...base,
        expectedAnswers: Array.isArray(ex.expectedAnswers) ? ex.expectedAnswers.map((a) => String(a || '').trim()).filter(Boolean) : [],
        matchOptions: {
          ignoreCase: ex.matchOptions?.ignoreCase !== false,
          trimSpaces: ex.matchOptions?.trimSpaces !== false,
          ignoreAccents: Boolean(ex.matchOptions?.ignoreAccents),
          numericTolerance: Math.max(0, Number(ex.matchOptions?.numericTolerance) || 0),
        },
        aiCriteria: String(ex.aiCriteria || '').trim(),
        hint: String(ex.hint || '').trim(),
        explanation: String(ex.explanation || '').trim(),
      };
    }
    return {
      ...base,
      passed,
      skipped,
      hint: buildExerciseHint(ex),
      ...(passed && ex.explanation ? { explanation: String(ex.explanation).trim() } : {}),
    };
  });
}

function mapPathNodesRaw(unit, { admin = false } = {}) {
  return normalizePathNodes(unit).map((node, index) => ({
    key: String(node.key),
    label: String(node.label || node.key),
    icon: String(node.icon || 'dumbbell'),
    sortOrder: node.sortOrder ?? index,
    active: node.active !== false,
    lockMode: ['sequential', 'unlocked', 'locked'].includes(node.lockMode) ? node.lockMode : 'sequential',
    stepVideos: mapStepVideos({ stepVideos: node.stepVideos || emptyStepVideos() }, { admin }),
    levelConfigs: mapNodeLevelConfigs(node, { admin }),
    exercises: mapExercises(node.exercises, { admin }),
  }));
}

function mapChecks(list, { admin = false } = {}) {
  return (list || []).map((check) => {
    const pub = {
      id: String(check._id || check.id),
      atSec: Number(check.atSec) || 0,
      kind: check.kind || 'choice',
      prompt: check.prompt || '',
      choices: check.kind === 'choice' ? (check.choices || []) : [],
      hintCostXp: Number(check.hintCostXp) || 0,
    };
    if (!admin) return pub;
    return {
      ...pub,
      answer: check.answer || '',
      criteria: check.criteria || '',
      shortHint: check.shortHint || '',
      paidHint: check.paidHint || '',
    };
  });
}

function mapVideos(list, { admin = false } = {}) {
  return (list || []).map((video) => ({
    id: String(video._id || video.id),
    title: video.title,
    url: video.url || '',
    content: video.content || '',
    fileUrl: video.fileUrl || '',
    fileName: video.fileName || '',
    checks: mapChecks(video.checks, { admin }),
  }));
}

function isValidMediaUrl(url) {
  return /^https?:\/\/\S+$/i.test(url) || /^\/uploads\/\S+$/.test(url);
}

function mapStepVideos(unit, { admin = false } = {}) {
  const raw = unit.stepVideos || {};
  return {
    learn: mapVideos(raw.learn, { admin }),
    practice: mapVideos(raw.practice, { admin }),
    challenge: mapVideos(raw.challenge, { admin }),
  };
}

function stepVideoId(nodeKey, levelKey, videoId) {
  return `${nodeKey}:${levelKey}:${videoId}`;
}

function parseStepVideoId(videoId) {
  const modern = String(videoId || '').match(/^([^:]+):(learn|practice|challenge):(.+)$/);
  if (modern) return { nodeKey: modern[1], stepKey: modern[2], mongoId: modern[3] };
  const legacy = String(videoId || '').match(/^(learn|practice|challenge)-(.+)$/);
  if (legacy) return { nodeKey: 'study', stepKey: legacy[1], mongoId: legacy[2] };
  return null;
}

function unitIsCompleted(progress, done, unit) {
  if (progress?.completedAt) return true;
  if (done.has(LEGACY_CHECKPOINT)) return true;
  const nodes = normalizePathNodes(unit);
  if (!nodes.length) return false;
  const watched = new Set(progress?.watchedVideoIds || []);
  const completedSections = new Set(progress?.completedSections || []);
  const passedExercises = new Set(progress?.passedExercises || []);
  const skippedExercises = new Set(progress?.skippedExercises || []);
  return nodes.every((node, nodeIndex) => {
    const mapped = { ...node, stepVideos: mapStepVideos({ stepVideos: node.stepVideos || emptyStepVideos() }) };
    return isNodeComplete(done, mapped, nodeIndex, false, watched, completedSections, passedExercises, skippedExercises);
  });
}

async function unitCounts(unitIds) {
  if (!unitIds.length) return new Map();
  const rows = await DailyPracticeQuestion.aggregate([
    { $match: { unitId: { $in: unitIds } } },
    {
      $group: {
        _id: {
          unitId: '$unitId',
          nodeKey: { $ifNull: ['$nodeKey', ''] },
          difficulty: '$difficulty',
          status: '$status',
          forTestOut: { $ifNull: ['$forTestOut', false] },
        },
        n: { $sum: 1 },
      },
    },
  ]);
  const byUnit = new Map();
  for (const row of rows) {
    const key = String(row._id.unitId);
    const counts = byUnit.get(key) || { easy: 0, medium: 0, hard: 0, testOut: 0, draft: 0, total: 0, byNode: {} };
    const nk = String(row._id.nodeKey || '').trim();
    if (row._id.status === 'published') {
      if (row._id.forTestOut) counts.testOut += row.n;
      else counts[row._id.difficulty] += row.n;
      counts.total += row.n;
    } else {
      counts.draft += row.n;
    }
    if (nk && !row._id.forTestOut) {
      const nc = counts.byNode[nk] || { easy: 0, medium: 0, hard: 0, draft: 0, total: 0 };
      if (row._id.status === 'published') {
        nc[row._id.difficulty] = (nc[row._id.difficulty] || 0) + row.n;
        nc.total += row.n;
      } else {
        nc.draft += row.n;
      }
      counts.byNode[nk] = nc;
    }
    byUnit.set(key, counts);
  }
  return byUnit;
}

function normalizeImageUrl(raw) {
  const url = String(raw || '').trim().slice(0, 500);
  if (!url) return '';
  if (!/^https?:\/\/\S+$/i.test(url) && !/^\/uploads\/\S+$/.test(url)) {
    throw httpError(400, 'Link ảnh chặng không hợp lệ (http/https hoặc /uploads/...)');
  }
  return url;
}

const TOPIC_UNLOCK_MODES = ['sequential', 'open', 'locked'];
const UNIT_LOCK_MODES = ['sequential', 'unlocked', 'locked'];

function normalizeTopicUnlockMode(raw) {
  return TOPIC_UNLOCK_MODES.includes(raw) ? raw : 'sequential';
}

function normalizeUnitLockMode(raw) {
  return UNIT_LOCK_MODES.includes(raw) ? raw : 'sequential';
}

function unitLockedErrorMessage(view) {
  if (view?.adminLocked) {
    return 'Bài học này đang được quản trị viên khóa.';
  }
  if (view?.requiresSubscription) {
    return 'Vui lòng đăng ký khóa học để mở khóa nội dung này.';
  }
  if (view?.requiresPreviousTopic) {
    return `Hoàn thành ${view.previousTopicName || 'chủ đề trước'} để mở chủ đề này.`;
  }
  return 'Bài học này chưa mở';
}

function isTopicSequentiallyLocked(topic, hasPreviousTopic, previousTopicCompleted, topicAccessAvailable = true) {
  return Boolean(
    topicAccessAvailable
    && normalizeTopicUnlockMode(topic?.unlockMode) === 'sequential'
    && hasPreviousTopic
    && !previousTopicCompleted,
  );
}

function buildCourseCurriculumMeta(classes = [], playableTopicIds = new Set()) {
  const starterTopicIds = new Set();
  const prevTopicIdByTopicId = new Map();
  const topicsInAnyCourse = new Set();
  const trialAllowedTopicIds = new Set();
  for (const cls of classes) {
    const linked = (Array.isArray(cls?.dailyPracticeTopicIds) ? cls.dailyPracticeTopicIds : [])
      .map((id) => String(id || '').trim())
      .filter((id) => id && playableTopicIds.has(id));
    if (!linked.length) continue;
    const uniqueLinked = [...new Set(linked)];
    const previewCap = Math.max(0, Number(cls?.freePreviewTopics ?? 1));
    uniqueLinked.forEach((tid, idx) => {
      topicsInAnyCourse.add(tid);
      if (idx === 0) starterTopicIds.add(tid);
      else if (!prevTopicIdByTopicId.has(tid)) prevTopicIdByTopicId.set(tid, uniqueLinked[idx - 1]);
      if (idx < previewCap) trialAllowedTopicIds.add(tid);
    });
  }
  return {
    starterTopicIds,
    prevTopicIdByTopicId,
    topicsInAnyCourse,
    trialAllowedTopicIds,
  };
}

const CURRICULUM_CACHE_TTL_MS = 30_000;
let curriculumCache = null;

function invalidateCurriculumPathCache() {
  curriculumCache = null;
}

function unitBaseForPath(unit, counts) {
  const { byNode = {}, ...plainCounts } = counts || { easy: 0, medium: 0, hard: 0, testOut: 0, draft: 0, total: 0 };
  return {
    id: String(unit._id),
    topicId: String(unit.topicId),
    title: unit.title,
    description: unit.description || '',
    imageUrl: unit.imageUrl || '',
    bannerColor: unit.bannerColor || '',
    bannerMascot: unit.bannerMascot || '',
    sortOrder: unit.sortOrder || 0,
    active: unit.active !== false,
    lockMode: normalizeUnitLockMode(unit.lockMode),
    videos: unit.videos || [],
    stepVideos: unit.stepVideos || emptyStepVideos(),
    pathNodes: unit.pathNodes || [],
    counts: plainCounts,
    nodeCounts: byNode,
  };
}

function unitView(unit, counts) {
  const { byNode = {}, ...plainCounts } = counts || { easy: 0, medium: 0, hard: 0, testOut: 0, draft: 0, total: 0 };
  return {
    id: String(unit._id),
    topicId: String(unit.topicId),
    title: unit.title,
    description: unit.description || '',
    imageUrl: unit.imageUrl || '',
    bannerColor: unit.bannerColor || '',
    bannerMascot: unit.bannerMascot || '',
    sortOrder: unit.sortOrder || 0,
    active: unit.active !== false,
    lockMode: normalizeUnitLockMode(unit.lockMode),
    lessonUnitId: unit.lessonUnitId ? String(unit.lessonUnitId) : '',
    videos: mapVideos(unit.videos, { admin: true }),
    stepVideos: mapStepVideos(unit, { admin: true }),
    pathNodes: mapPathNodesRaw(unit, { admin: true }),
    auto: Boolean(unit.autoKey),
    counts: plainCounts,
    nodeCounts: byNode,
  };
}

/**
 * Chủ đề chưa có chặng nào: gom các câu đã có vào chặng "Tổng hợp" để lộ trình dùng được ngay.
 * Idempotent (unique topicId + autoKey).
 */
async function ensureDefaultUnit(topicId) {
  if (await DailyPracticeUnit.exists({ topicId })) return false;
  const unassigned = await DailyPracticeQuestion.countDocuments({ topicId, unitId: null, status: 'published' });
  if (unassigned < MIN_UNIT_QUESTIONS) return false;
  let unit;
  try {
    unit = await DailyPracticeUnit.findOneAndUpdate(
      { topicId, autoKey: GENERAL_UNIT.autoKey },
      { $setOnInsert: { title: GENERAL_UNIT.title, description: GENERAL_UNIT.description, sortOrder: 1 } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).lean();
  } catch (err) {
    if (err?.code !== 11000) throw err;
    unit = await DailyPracticeUnit.findOne({ topicId, autoKey: GENERAL_UNIT.autoKey }).lean();
  }
  if (!unit) return false;
  await DailyPracticeQuestion.updateMany({ topicId, unitId: null }, { $set: { unitId: unit._id } });
  return true;
}

// ── Admin ────────────────────────────────────────────────────────────────────
async function assertTopic(topicId) {
  const id = requireId(topicId, 'Chủ đề');
  if (!await DailyPracticeTopic.exists({ _id: id })) throw httpError(404, 'Không tìm thấy chủ đề');
  return id;
}

async function listUnits(topicId) {
  const tid = await assertTopic(topicId);
  await ensureDefaultUnit(tid);
  const units = await DailyPracticeUnit.find({ topicId: tid }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const counts = await unitCounts(units.map((unit) => unit._id));
  const unassigned = await DailyPracticeQuestion.countDocuments({ topicId: tid, unitId: null });
  return { units: units.map((unit) => unitView(unit, counts.get(String(unit._id)))), unassigned };
}

const MAX_UNIT_VIDEOS = 20;

/**
 * Mục bài / video: giữ id cũ.
 * requireUrl=true (video chung chặng): bắt buộc link.
 * requireUrl=false (bài học nút Học bài): cần nội dung chữ và/hoặc video.
 */
function checksInput(list, label) {
  const items = Array.isArray(list) ? list.slice(0, 6) : [];
  return items.map((raw, index) => {
    const atSec = Math.max(0, Math.min(86400, Math.round(Number(raw?.atSec) || 0)));
    const kind = ['choice', 'text', 'screen'].includes(raw?.kind) ? raw.kind : 'choice';
    const prompt = String(raw?.prompt || '').trim().slice(0, 300);
    if (!prompt) throw httpError(400, `${label}, mốc ${index + 1}: chưa có câu hỏi`);
    const choices = (Array.isArray(raw?.choices) ? raw.choices : [])
      .map((item) => String(item || '').trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 4);
    const answer = String(raw?.answer ?? '').trim().slice(0, 200);
    if (kind === 'choice') {
      if (choices.length < 2) throw httpError(400, `${label}, mốc ${index + 1}: cần ít nhất 2 đáp án`);
      const picked = Number(answer);
      if (!Number.isInteger(picked) || picked < 0 || picked >= choices.length) {
        throw httpError(400, `${label}, mốc ${index + 1}: chọn đáp án đúng`);
      }
    }
    if (kind === 'text' && !answer) throw httpError(400, `${label}, mốc ${index + 1}: chưa có đáp án nhập`);
    const criteria = String(raw?.criteria || '').trim().slice(0, 500);
    if (kind === 'screen' && !criteria) throw httpError(400, `${label}, mốc ${index + 1}: chưa có tiêu chí AI chấm`);
    const check = {
      atSec,
      kind,
      prompt,
      choices: kind === 'choice' ? choices : [],
      answer: kind === 'screen' ? '' : answer,
      criteria,
      shortHint: String(raw?.shortHint || '').trim().slice(0, 160),
      paidHint: String(raw?.paidHint || '').trim().slice(0, 300),
      hintCostXp: Math.max(0, Math.min(50, Math.round(Number(raw?.hintCostXp) || 5))),
    };
    if (mongoose.Types.ObjectId.isValid(String(raw?.id || ''))) check._id = new mongoose.Types.ObjectId(String(raw.id));
    return check;
  }).sort((a, b) => a.atSec - b.atSec);
}

function videosInput(list, { requireUrl = true, label = 'Video' } = {}) {
  if (list.length > MAX_UNIT_VIDEOS) throw httpError(400, `Tối đa ${MAX_UNIT_VIDEOS} mục`);
  return list.map((raw, index) => {
    const title = String(raw?.title || '').trim().slice(0, 120);
    const url = String(raw?.url || '').trim().slice(0, 500);
    const content = String(raw?.content || '').trim().slice(0, 5000);
    const fileUrl = String(raw?.fileUrl || '').trim().slice(0, 500);
    const fileName = String(raw?.fileName || '').trim().slice(0, 180);
    if (!title) throw httpError(400, `${label} ${index + 1}: chưa nhập tên`);
    if (url && !isValidMediaUrl(url)) throw httpError(400, `${label} ${index + 1}: link video không hợp lệ`);
    if (fileUrl && !isValidMediaUrl(fileUrl)) throw httpError(400, `${label} ${index + 1}: file không hợp lệ`);
    if (requireUrl) {
      if (!url) throw httpError(400, `${label} ${index + 1}: chưa có link video`);
    } else if (!url && !content && !fileUrl) {
      throw httpError(400, `${label} ${index + 1}: cần nội dung, file hoặc video`);
    }
    const video = { title, url: url || '', content: content || '', fileUrl: fileUrl || '', fileName: fileName || '', checks: checksInput(raw?.checks, `${label} ${index + 1}`) };
    if (mongoose.Types.ObjectId.isValid(String(raw?.id || ''))) video._id = new mongoose.Types.ObjectId(String(raw.id));
    return video;
  });
}

function exercisesInput(list, label = 'Hạt nước') {
  const items = Array.isArray(list) ? list.slice(0, 10) : [];
  return items.map((raw, index) => {
    const title = String(raw?.title || '').trim().slice(0, 180);
    const prompt = String(raw?.prompt || '').trim().slice(0, 5000);
    if (!prompt) throw httpError(400, `${label}, bài tập ${index + 1}: chưa nhập đề bài`);
    const gradingMode = ['auto', 'ai', 'hybrid'].includes(raw?.gradingMode) ? raw.gradingMode : 'hybrid';
    const expectedAnswers = (Array.isArray(raw?.expectedAnswers)
      ? raw.expectedAnswers
      : String(raw?.expectedAnswers || '').split('\n'))
      .map((item) => String(item || '').trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 20);
    const aiCriteria = String(raw?.aiCriteria || '').trim().slice(0, 1000);
    if (gradingMode === 'auto' && !expectedAnswers.length) {
      throw httpError(400, `${label}, bài tập ${index + 1}: chế độ Tự khớp cần ít nhất 1 đáp án chuẩn`);
    }
    if (gradingMode === 'ai' && !expectedAnswers.length && !aiCriteria) {
      throw httpError(400, `${label}, bài tập ${index + 1}: chế độ AI chấm cần đáp án tham khảo hoặc tiêu chí chấm`);
    }
    const attachmentUrl = String(raw?.attachmentUrl || '').trim().slice(0, 500);
    if (attachmentUrl && !isValidMediaUrl(attachmentUrl)) {
      throw httpError(400, `${label}, bài tập ${index + 1}: file đính kèm không hợp lệ`);
    }
    const attachmentName = String(raw?.attachmentName || '').trim().slice(0, 180);
    const ex = {
      title: title || `Bài tập ${index + 1}`,
      prompt,
      attachmentUrl,
      attachmentName,
      expectedAnswers,
      gradingMode,
      matchOptions: {
        ignoreCase: raw?.matchOptions?.ignoreCase !== false,
        trimSpaces: raw?.matchOptions?.trimSpaces !== false,
        ignoreAccents: Boolean(raw?.matchOptions?.ignoreAccents),
        numericTolerance: Math.max(0, Number(raw?.matchOptions?.numericTolerance) || 0),
      },
      aiCriteria,
      hint: String(raw?.hint || '').trim().slice(0, 300),
      explanation: String(raw?.explanation || '').trim().slice(0, 1000),
      xpReward: Math.max(0, Math.min(50, Math.round(Number(raw?.xpReward) || 10))),
    };
    if (mongoose.Types.ObjectId.isValid(String(raw?.id || ''))) {
      ex._id = new mongoose.Types.ObjectId(String(raw.id));
    }
    return ex;
  });
}

function pathNodesInput(list) {
  if (!Array.isArray(list)) throw httpError(400, 'Danh sách nút lộ trình không hợp lệ');
  if (!list.length) throw httpError(400, 'Mỗi chặng cần ít nhất một hạt nước trên lộ trình');
  const keys = new Set();
  return list.map((raw, index) => {
    const key = String(raw?.key || '').trim().slice(0, 40);
    if (!/^[a-z0-9][a-z0-9-_]*$/i.test(key)) throw httpError(400, `Hạt nước ${index + 1}: mã hạt nước không hợp lệ (chữ, số, -, _)`);
    if (keys.has(key)) throw httpError(400, `Trùng mã hạt nước "${key}"`);
    keys.add(key);
    const label = String(raw?.label || '').trim().slice(0, 40);
    if (!label) throw httpError(400, `Hạt nước ${index + 1}: chưa nhập tên hiển thị`);
    const node = {
      key,
      label,
      icon: String(raw?.icon || 'dumbbell').trim().slice(0, 24) || 'dumbbell',
      sortOrder: Number.isFinite(Number(raw?.sortOrder)) ? Number(raw.sortOrder) : index,
      active: raw?.active !== false,
      lockMode: ['sequential', 'unlocked', 'locked'].includes(raw?.lockMode) ? raw.lockMode : 'sequential',
      stepVideos: emptyStepVideos(),
      exercises: exercisesInput(raw?.exercises, label),
    };
    const sv = raw?.stepVideos;
    if (sv && typeof sv === 'object') {
      const study = String(raw?.icon || '') === 'book';
      for (const level of PATH_STEP_KEYS) {
        if (!Array.isArray(sv[level])) continue;
        // Học bài · learn = bài học (nội dung/video); các cấp khác / nút luyện = video ôn (nếu có).
        const lessonLike = study && level === 'learn';
        node.stepVideos[level] = videosInput(sv[level], {
          requireUrl: !lessonLike,
          label: lessonLike ? 'Bài' : 'Video',
        });
      }
    }
    if (raw?.levelConfigs && typeof raw.levelConfigs === 'object') {
      node.levelConfigs = levelConfigsInput(raw.levelConfigs, label);
      // Đồng bộ ngược stepVideos.learn[0] từ levelConfigs.easy nếu stepVideos.learn đang trống (hỗ trợ API/UI cũ)
      const easy = node.levelConfigs.easy;
      const hasEasy = Boolean(easy.content.body || easy.files.length || easy.video.url);
      if (node.icon === 'book' && hasEasy && !node.stepVideos.learn.length) {
        node.stepVideos.learn = [{
          title: easy.content.title || label,
          url: easy.video.url || '',
          content: easy.content.body || '',
          fileUrl: easy.files[0]?.url || '',
          fileName: easy.files[0]?.name || '',
          checks: easy.video.checks || [],
        }];
      }
    }
    return node;
  });
}

async function unitInput(body = {}, { allowPartial = false } = {}) {
  const hasOwn = (key) => Object.prototype.hasOwnProperty.call(body, key);
  const input = {};
  if (!allowPartial || hasOwn('title')) {
    const title = String(body.title || '').trim().slice(0, 80);
    if (!title) throw httpError(400, 'Tên chặng không được để trống');
    input.title = title;
  }
  if (!allowPartial || hasOwn('description')) {
    input.description = String(body.description || '').trim().slice(0, 240);
  }
  if (!allowPartial || hasOwn('active')) {
    input.active = body.active !== false;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'imageUrl')) {
    input.imageUrl = normalizeImageUrl(body.imageUrl);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'bannerColor')) {
    const color = normalizeStageBannerColor(body.bannerColor);
    if (color === null) throw httpError(400, 'Mã màu nền banner chặng không hợp lệ (dùng #RRGGBB)');
    input.bannerColor = color;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'bannerMascot')) {
    const mascot = normalizeStageBannerMascot(body.bannerMascot);
    if (mascot === null) throw httpError(400, 'Mẫu linh vật banner chặng không hợp lệ');
    input.bannerMascot = mascot;
  }
  if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) input.sortOrder = Number(body.sortOrder);
  if (Object.prototype.hasOwnProperty.call(body, 'lockMode')) {
    if (!UNIT_LOCK_MODES.includes(body.lockMode)) {
      throw httpError(400, 'Chế độ khóa chặng không hợp lệ (unlocked, sequential, locked)');
    }
    input.lockMode = body.lockMode;
  }
  if (Array.isArray(body.videos)) input.videos = videosInput(body.videos);
  if (body.stepVideos && typeof body.stepVideos === 'object') {
    input.stepVideos = {};
    for (const key of PATH_STEP_KEYS) {
      if (Array.isArray(body.stepVideos[key])) input.stepVideos[key] = videosInput(body.stepVideos[key]);
    }
  }
  if (Array.isArray(body.pathNodes)) input.pathNodes = pathNodesInput(body.pathNodes);
  if (Object.prototype.hasOwnProperty.call(body, 'lessonUnitId')) {
    const raw = String(body.lessonUnitId || '').trim();
    if (!raw) {
      input.lessonUnitId = null;
    } else {
      const lessonUnitId = requireId(raw, 'Buổi video');
      if (!await LessonUnit.exists({ _id: lessonUnitId })) throw httpError(400, 'Không tìm thấy buổi video');
      input.lessonUnitId = lessonUnitId;
    }
  }
  return input;
}

async function createUnit(topicId, body) {
  const tid = await assertTopic(topicId);
  const input = await unitInput(body);
  if (input.sortOrder === undefined) {
    const last = await DailyPracticeUnit.findOne({ topicId: tid }).sort({ sortOrder: -1 }).select('sortOrder').lean();
    input.sortOrder = (last?.sortOrder || 0) + 1;
  }
  if (!input.pathNodes?.length) {
    input.pathNodes = DEFAULT_PATH_NODES.map((preset, index) => ({
      ...preset,
      sortOrder: index,
      active: true,
      stepVideos: emptyStepVideos(),
    }));
  }
  const unit = await DailyPracticeUnit.create({ ...input, topicId: tid });
  invalidateCurriculumPathCache();
  return unitView(unit.toObject());
}

async function updateUnit(id, body) {
  const unit = await DailyPracticeUnit.findByIdAndUpdate(
    requireId(id, 'Chặng'),
    { $set: await unitInput(body, { allowPartial: true }) },
    { returnDocument: 'after' },
  ).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  invalidateCurriculumPathCache();
  const counts = await unitCounts([unit._id]);
  return unitView(unit, counts.get(String(unit._id)));
}

/** Đổi thứ tự chặng trong chủ đề theo danh sách id. */
async function reorderUnits(topicId, unitIds = []) {
  const tid = await assertTopic(topicId);
  const ids = (Array.isArray(unitIds) ? unitIds : []).map((value) => requireId(value, 'Chặng'));
  await Promise.all(ids.map((unitId, index) => DailyPracticeUnit.updateOne({ _id: unitId, topicId: tid }, { $set: { sortOrder: index + 1 } })));
  invalidateCurriculumPathCache();
  return listUnits(tid);
}

/** Xóa chặng: câu hỏi chuyển về "chưa xếp chặng", tiến độ của chặng bị xóa. */
async function deleteUnit(id) {
  const unitId = requireId(id, 'Chặng');
  const unit = await DailyPracticeUnit.findByIdAndDelete(unitId).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const { modifiedCount } = await DailyPracticeQuestion.updateMany({ unitId }, { $set: { unitId: null } });
  await DailyPracticePathProgress.deleteMany({ unitId });
  invalidateCurriculumPathCache();
  return { releasedQuestions: modifiedCount || 0 };
}

/** Xếp toàn bộ câu chưa có chặng của chủ đề vào một chặng (có sẵn hoặc tạo mới). */
async function assignUnassigned(topicId, { unitId = '', title = '' } = {}) {
  const tid = await assertTopic(topicId);
  let unit;
  if (unitId) {
    unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), topicId: tid }).lean();
    if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  } else {
    unit = await createUnit(tid, { title: String(title || '').trim() || GENERAL_UNIT.title });
    unit = { _id: new mongoose.Types.ObjectId(unit.id) };
  }
  const { modifiedCount } = await DailyPracticeQuestion.updateMany({ topicId: tid, unitId: null }, { $set: { unitId: unit._id } });
  return { unitId: String(unit._id), assigned: modifiedCount || 0 };
}

/** Kiểm tra chặng thuộc đúng chủ đề (dùng khi tạo/sửa câu hỏi). '' → null. */
async function resolveQuestionUnit(topicId, rawUnitId) {
  const raw = String(rawUnitId || '').trim();
  if (!raw) return null;
  const unitId = requireId(raw, 'Chặng');
  const unit = await DailyPracticeUnit.findOne({ _id: unitId, topicId }).select('_id').lean();
  if (!unit) throw httpError(400, 'Chặng không thuộc chủ đề này');
  return unit._id;
}

// ── Học viên ────────────────────────────────────────────────────────────────
function mapNodeForProgress(node) {
  return { ...node, stepVideos: mapStepVideos({ stepVideos: node.stepVideos || emptyStepVideos() }) };
}

function buildNodeLevelConfigsForStudent(node) {
  const mapped = mapNodeLevelConfigs(node, { admin: false });
  for (const diff of DIFFICULTY_KEYS) {
    const vid = mapped[diff].video;
    if (vid) {
      vid.id = `${node.key}:level:${diff}`;
      vid.nodeKey = node.key;
      vid.difficulty = diff;
    }
    const pVid = mapped[diff].practice?.video;
    if (pVid) {
      pVid.id = `${node.key}:practice:${diff}`;
      pVid.nodeKey = node.key;
      pVid.difficulty = diff;
    }
  }
  return mapped;
}

function buildNodeLevels(
  node,
  nodeIndex,
  nodes,
  done,
  unitUnlocked,
  unitCompleted,
  watched,
  completedSections = null,
  passedExercises = null,
  skippedExercises = null,
) {
  const nodeKey = node.key;
  const isMilestoneNode = node.icon === 'crown' || (nodes.length >= 2 && nodeIndex === nodes.length - 1);
  const allPrevNodesDone = nodeIndex === 0 || nodes.slice(0, nodeIndex).every((prevNode, prevIdx) => (
    isNodeComplete(done, mapNodeForProgress(prevNode), prevIdx, unitCompleted, watched, completedSections, passedExercises, skippedExercises)
  ));
  const lockMode = ['sequential', 'unlocked', 'locked'].includes(node.lockMode) ? node.lockMode : 'sequential';
  const nodeUnlocked = lockMode === 'locked'
    ? false
    : isMilestoneNode
      ? unitUnlocked && (unitCompleted || allPrevNodesDone)
      : lockMode === 'unlocked'
        ? unitUnlocked
        : unitUnlocked && (unitCompleted || allPrevNodesDone);
  const icon = node.icon || 'dumbbell';
  const levelConfigs = buildNodeLevelConfigsForStudent(node);
  const exercises = mapExercises(node.exercises, { admin: false, passedSet: passedExercises, skippedSet: skippedExercises, nodeKey });
  const hasExercises = exercises.length > 0;
  const exercisesTotalCount = exercises.length;
  const exercisesPassedCount = exercises.filter((ex) => Boolean(ex.passed)).length;
  const exercisesSkippedCount = exercises.filter((ex) => !ex.passed && Boolean(ex.skipped)).length;
  const hasIncompleteExercises = exercisesTotalCount > 0 && exercisesPassedCount < exercisesTotalCount && exercisesSkippedCount > 0;
  const exercisesDone = !hasExercises || areExercisesComplete(node, passedExercises, skippedExercises);
  const hasStudyContent = hasConfiguredLevelContent(node);

  if (isStudyNode(node) || icon === 'clipboard') {
    const lessons = studyLessonVideos(node);
    const levels = lessons.map((video, index) => {
      const videoId = stepVideoId(nodeKey, 'learn', video.id);
      const lessonDone = unitCompleted || isLessonWatched(watched, nodeKey, video);
      const prevLessonDone = index === 0
        || unitCompleted
        || isLessonWatched(watched, nodeKey, lessons[index - 1]);
      const lessonUnlocked = nodeUnlocked && (unitCompleted || index === 0 || prevLessonDone);
      return {
        key: `lesson-${index + 1}`,
        label: `Bài ${index + 1}`,
        kind: 'lesson',
        title: video.title,
        content: video.content || '',
        fileUrl: video.fileUrl || '',
        fileName: video.fileName || '',
        passPercent: 0,
        state: lessonDone ? 'completed' : lessonUnlocked ? 'active' : 'locked',
        videos: [{
          id: videoId,
          title: video.title,
          url: video.url || '',
          content: video.content || '',
          fileUrl: video.fileUrl || '',
          fileName: video.fileName || '',
          checks: video.checks || [],
          nodeKey,
          nodeLabel: node.label,
          step: 'learn',
          stepLabel: `Bài ${index + 1}`,
          state: lessonDone ? 'completed' : lessonUnlocked ? 'active' : 'locked',
        }],
      };
    });
    const studyDone = hasStudyContent
      ? DIFFICULTY_KEYS.every((diff) => isLevelConfigComplete(node, diff, completedSections))
      : (!lessons.length || levels.every((level) => level.state === 'completed'));
    const nodeComplete = studyDone && exercisesDone;
    return {
      key: nodeKey,
      label: node.label,
      icon,
      kind: 'study',
      sortOrder: node.sortOrder ?? nodeIndex,
      lockMode,
      state: unitCompleted || (nodeUnlocked && nodeComplete) ? 'completed' : nodeUnlocked ? 'active' : 'locked',
      levels,
      levelConfigs,
      exercises,
      hasStudyContent,
      hasExercises,
      exercisesTotalCount,
      exercisesPassedCount,
      exercisesSkippedCount,
      hasIncompleteExercises,
    };
  }

  const levels = PATH_STEPS.map((step, levelIndex) => {
    const levelDone = isLevelDone(done, nodeKey, step.key, nodeIndex, unitCompleted);
    const prevLevelDone = levelIndex === 0 || isLevelDone(done, nodeKey, PATH_STEPS[levelIndex - 1].key, nodeIndex, unitCompleted);
    const levelUnlocked = nodeUnlocked && (unitCompleted || levelIndex === 0 || prevLevelDone);
    const stepVideos = node.stepVideos?.[step.key] || [];
    return {
      key: step.key,
      label: step.label,
      kind: 'quiz',
      difficulty: step.difficulty,
      passPercent: passPercent(step.key),
      state: levelDone ? 'completed' : levelUnlocked ? 'active' : 'locked',
      videos: stepVideos.map((video) => ({
        id: stepVideoId(nodeKey, step.key, video.id),
        title: video.title,
        url: video.url,
        checks: video.checks || [],
        nodeKey,
        nodeLabel: node.label,
        step: step.key,
        stepLabel: step.label,
        state: watched.has(stepVideoId(nodeKey, step.key, video.id)) ? 'completed' : levelUnlocked ? 'active' : 'locked',
      })),
    };
  });
  const nodeComplete = levels.every((level) => level.state === 'completed') && exercisesDone;
  return {
    key: nodeKey,
    label: node.label,
    icon,
    kind: 'quiz',
    sortOrder: node.sortOrder ?? nodeIndex,
    lockMode,
    state: unitCompleted || nodeComplete ? 'completed' : nodeUnlocked ? 'active' : 'locked',
    levels,
    levelConfigs,
    exercises,
    hasStudyContent,
    hasExercises,
    exercisesTotalCount,
    exercisesPassedCount,
    exercisesSkippedCount,
    hasIncompleteExercises,
  };
}

/**
 * Trạng thái các bài (đã sắp xếp):
 * - Admin khóa chủ đề hoặc khóa bài (`adminLocked`): luôn khóa kể cả đã mua khóa (không hiện thông báo mua gói).
 * - Tài khoản miễn phí/hết hạn (!hasFullPathAccess): mặc định mở thử Bài 1, khóa từ Bài 2 (requiresSubscription), hoặc khóa toàn bộ chủ đề nếu requireSubscription/freePreviewTopics=0.
 * - Khi đã đăng ký gói / mua khóa (!unitRequiresSub): theo cấu hình admin của từng chủ đề/bài (`lockMode`: 'sequential' = theo trình tự [mặc định], 'unlocked' = mở sẵn, 'locked' = admin khóa).
 */
function computeUnits(units, progressByUnit, {
  hasFullPathAccess = true,
  requireSubscription = false,
  requiresPreviousTopic = false,
  previousTopicName = '',
  topicAdminLocked = false,
} = {}) {
  const allCompleted = units.length > 0 && units.every((unit) => {
    const progress = progressByUnit.get(String(unit.id)) || null;
    const done = new Set(progress?.completedSteps || []);
    return unitIsCompleted(progress, done, unit);
  });
  let previousCompleted = true;
  return units.map((unit, index) => {
    const progress = progressByUnit.get(String(unit.id)) || null;
    const done = new Set(progress?.completedSteps || []);
    const completed = unitIsCompleted(progress, done, unit);
    const lockMode = normalizeUnitLockMode(unit.lockMode);
    const adminLocked = Boolean(topicAdminLocked || lockMode === 'locked');
    // Khi hết hạn gói Meet / chưa mua khóa (!hasFullPathAccess) và môn học chưa hoàn thành toàn bộ (!allCompleted):
    // - Nếu admin bật khóa cả môn (requireSubscription === true): khóa toàn bộ các chặng (kể cả Bài 1).
    // - Mặc định: giữ Bài 1 (index === 0) làm học thử, khóa từ Bài 2 trở đi (index > 0).
    const unitRequiresSub = !hasFullPathAccess && !allCompleted && !adminLocked && (requireSubscription || index > 0);
    const unitRequiresPrevTopic = Boolean(requiresPreviousTopic && !adminLocked && !unitRequiresSub);
    const unlocked = !adminLocked && !unitRequiresSub && !unitRequiresPrevTopic && (
      completed
      || lockMode === 'unlocked'
      || index === 0
      || previousCompleted
    );
    const watched = new Set(progress?.watchedVideoIds || []);
    const completedSections = new Set(progress?.completedSections || []);
    const passedExercises = new Set(progress?.passedExercises || []);
    const skippedExercises = new Set(progress?.skippedExercises || []);
    const rawNodes = normalizePathNodes(unit);
    const pathNodes = rawNodes.map((node, nodeIndex) => buildNodeLevels(
      { ...node, stepVideos: mapStepVideos({ stepVideos: node.stepVideos || emptyStepVideos() }) },
      nodeIndex,
      rawNodes,
      done,
      unlocked,
      completed,
      watched,
      completedSections,
      passedExercises,
      skippedExercises,
    ));
    const steps = pathNodes.flatMap((node) => node.levels.map((level) => ({
      ...level,
      nodeKey: node.key,
      nodeLabel: node.label,
    })));
    previousCompleted = completed;
    const state = !unlocked ? 'locked' : (completed ? 'completed' : 'active');
    return {
      ...unit,
      index: index + 1,
      state,
      lockMode,
      adminLocked,
      requiresSubscription: unitRequiresSub,
      requiresPreviousTopic: unitRequiresPrevTopic,
      previousTopicName: unitRequiresPrevTopic ? previousTopicName : '',
      testedOut: Boolean(progress?.testedOut),
      canTestOut: false,
      chestClaimed: Boolean(progress?.chestClaimedAt),
      chestRewardXp: rules.UNIT_CHEST_REWARD_XP,
      watchedVideoIds: progress?.watchedVideoIds || [],
      completedSections: progress?.completedSections || [],
      passedExercises: progress?.passedExercises || [],
      skippedExercises: progress?.skippedExercises || [],
      pathNodes,
      steps,
      stepVideos: mapStepVideos({ stepVideos: unit.stepVideos || emptyStepVideos() }),
      videos: (unit.videos || []).map((video) => ({
        id: String(video.id || video._id),
        title: video.title,
        url: video.url,
        checks: mapChecks(video.checks),
        state: !unlocked ? 'locked' : (watched.has(String(video.id || video._id)) ? 'completed' : 'active'),
      })),
    };
  });
}

function nextStepOf(units) {
  for (const unit of units) {
    if (unit.state !== 'active') continue;
    for (const node of unit.pathNodes || []) {
      if (node.state === 'locked' || node.state === 'completed') continue;
      const level = (node.levels || []).find((item) => item.state === 'active');
      if (level) {
        return {
          unitId: unit.id,
          unitTitle: unit.title,
          nodeKey: node.key,
          nodeLabel: node.label,
          step: level.key,
          stepLabel: level.label,
          kind: level.kind || node.kind || 'quiz',
        };
      }
    }
  }
  return null;
}

async function loadCurriculumSnapshot() {
  const useCache = process.env.NODE_ENV !== 'test';
  const now = Date.now();
  if (useCache && curriculumCache && curriculumCache.expiresAt > now) {
    return curriculumCache;
  }
  const topics = await DailyPracticeTopic.find({ active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const topicIds = topics.map((topic) => topic._id);
  const existingUnitTopicIds = new Set(
    (await DailyPracticeUnit.distinct('topicId', { topicId: { $in: topicIds } })).map((id) => String(id)),
  );
  const missingTopics = topics.filter((topic) => !existingUnitTopicIds.has(String(topic._id)));
  if (missingTopics.length > 0) {
    await Promise.all(missingTopics.map(async (topic) => {
      try {
        await ensureDefaultUnit(topic._id);
      } catch (err) {
        logger.warn(`[DAILY_PRACTICE] ensure default unit failed: ${err.message}`);
      }
    }));
  }
  const units = await DailyPracticeUnit.find({ topicId: { $in: topicIds }, active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const countsMap = await unitCounts(units.map((unit) => unit._id));
  const playableUnits = units.filter((unit) => (
    (countsMap.get(String(unit._id))?.total || 0) >= MIN_UNIT_QUESTIONS
    || unitHasInteractiveContent(unit)
  ));
  const lessonIds = playableUnits.map((unit) => unit.lessonUnitId).filter(Boolean);
  const [lessonUnits, activeClasses] = await Promise.all([
    lessonIds.length
      ? LessonUnit.find({ _id: { $in: lessonIds } }).select('title subjectId').lean()
      : Promise.resolve([]),
    GiaSuTinHoc24hClass.find({ isActive: true }).select('_id dailyPracticeTopicIds freePreviewTopics').lean(),
  ]);
  const lessonById = new Map(lessonUnits.map((unit) => [String(unit._id), unit]));
  const playableTopicIds = new Set(playableUnits.map((unit) => String(unit.topicId)));
  const courseMeta = buildCourseCurriculumMeta(activeClasses, playableTopicIds);
  const snapshot = {
    topics,
    playableUnits,
    countsMap,
    lessonById,
    courseMeta,
    expiresAt: now + CURRICULUM_CACHE_TTL_MS,
  };
  if (useCache) curriculumCache = snapshot;
  return snapshot;
}

async function loadTopicsPath(
  studentId,
  topics,
  {
    hasFullPathAccess = true,
    unlockedTopicIds = null,
    summary = false,
    snapshot = null,
    progressByUnit: preloadedProgressByUnit = null,
    courseMeta: preloadedCourseMeta = null,
  } = {},
) {
  let playable;
  let counts;
  let lessonById;
  let courseMeta = preloadedCourseMeta || snapshot?.courseMeta || null;
  if (snapshot) {
    const allowedTopicIds = new Set(topics.map((t) => String(t._id)));
    playable = snapshot.playableUnits.filter((unit) => allowedTopicIds.has(String(unit.topicId)));
    counts = snapshot.countsMap;
    lessonById = snapshot.lessonById;
  } else {
    const topicIds = topics.map((topic) => topic._id);
    const units = await DailyPracticeUnit.find({ topicId: { $in: topicIds }, active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
    counts = await unitCounts(units.map((unit) => unit._id));
    playable = units.filter((unit) => (
      (counts.get(String(unit._id))?.total || 0) >= MIN_UNIT_QUESTIONS
      || unitHasInteractiveContent(unit)
    ));
    const lessonIds = playable.map((unit) => unit.lessonUnitId).filter(Boolean);
    const [lessonUnits, activeClasses] = await Promise.all([
      lessonIds.length
        ? LessonUnit.find({ _id: { $in: lessonIds } }).select('title subjectId').lean()
        : Promise.resolve([]),
      courseMeta
        ? Promise.resolve([])
        : GiaSuTinHoc24hClass.find({ isActive: true }).select('_id dailyPracticeTopicIds freePreviewTopics').lean(),
    ]);
    lessonById = new Map(lessonUnits.map((unit) => [String(unit._id), unit]));
    if (!courseMeta) {
      const playableTopicIds = new Set(playable.map((unit) => String(unit.topicId)));
      courseMeta = buildCourseCurriculumMeta(activeClasses, playableTopicIds);
    }
  }
  const progressByUnit = preloadedProgressByUnit || new Map(
    (await DailyPracticePathProgress.find({ studentId, unitId: { $in: playable.map((unit) => unit._id) } }).lean())
      .map((row) => [String(row.unitId), row]),
  );

  const ownByTopicId = new Map();
  const topicById = new Map();
  const topicCompletedById = new Map();
  for (const topic of topics) {
    const tid = String(topic._id);
    topicById.set(tid, topic);
    const own = playable
      .filter((unit) => String(unit.topicId) === tid)
      .map((unit) => {
        const lesson = unit.lessonUnitId ? lessonById.get(String(unit.lessonUnitId)) : null;
        const view = unitBaseForPath(unit, counts.get(String(unit._id)));
        return {
          ...view,
          lesson: lesson ? { unitId: String(lesson._id), subjectId: String(lesson.subjectId), title: lesson.title || '' } : null,
        };
      });
    ownByTopicId.set(tid, own);
    const completed = own.length > 0 && own.every((unit) => {
      const progress = progressByUnit.get(String(unit.id)) || null;
      return unitIsCompleted(progress, new Set(progress?.completedSteps || []), unit);
    });
    topicCompletedById.set(tid, completed);
  }

  let previousAvailableTopic = null;
  let previousAvailableTopicCompleted = true;
  return topics.map((topic) => {
    const tid = String(topic._id);
    const own = ownByTopicId.get(tid) || [];
    const unlockMode = normalizeTopicUnlockMode(topic.unlockMode);
    const topicAdminLocked = unlockMode === 'locked';
    const topicHasFullAccess = Boolean(hasFullPathAccess || (unlockedTopicIds && unlockedTopicIds.has(tid)));
    const courseBlocksTrial = !topicHasFullAccess
      && Boolean(courseMeta?.topicsInAnyCourse?.has(tid))
      && !courseMeta?.trialAllowedTopicIds?.has(tid);
    const effectiveRequireSub = !topicHasFullAccess && (Boolean(topic.requireSubscription) || courseBlocksTrial);
    const topicAccessAvailable = !topicAdminLocked && (topicHasFullAccess || !effectiveRequireSub);

    let hasPrev = Boolean(previousAvailableTopic);
    let prevDone = previousAvailableTopicCompleted;
    let previousTopicName = previousAvailableTopic?.name || '';
    if (courseMeta?.starterTopicIds?.has(tid)) {
      hasPrev = false;
      prevDone = true;
      previousTopicName = '';
    } else if (courseMeta?.prevTopicIdByTopicId?.has(tid)) {
      const prevId = courseMeta.prevTopicIdByTopicId.get(tid);
      if (prevId && topicById.has(prevId)) {
        hasPrev = true;
        prevDone = Boolean(topicCompletedById.get(prevId));
        previousTopicName = topicById.get(prevId)?.name || '';
      } else {
        hasPrev = false;
        prevDone = true;
        previousTopicName = '';
      }
    }

    const requiresPreviousTopic = !topicAdminLocked
      && !effectiveRequireSub
      && isTopicSequentiallyLocked({ unlockMode }, hasPrev, prevDone, true);
    const computed = computeUnits(own, progressByUnit, {
      hasFullPathAccess: topicHasFullAccess,
      requireSubscription: effectiveRequireSub,
      requiresPreviousTopic,
      previousTopicName,
      topicAdminLocked,
    });
    const topicCompletedForSequence = Boolean(topicCompletedById.get(tid));
    if (topicAccessAvailable && own.length > 0) {
      previousAvailableTopic = topic;
      previousAvailableTopicCompleted = topicCompletedForSequence;
    }
    const locked = computed.length > 0 && computed.every((unit) => unit.state === 'locked');
    const next = nextStepOf(computed);
    const unitsOut = summary
      ? computed.map(({ pathNodes: _pn, videos: _v, stepVideos: _sv, ...rest }) => rest)
      : computed;
    return {
      topic: {
        id: tid,
        name: topic.name,
        description: topic.description || '',
        icon: topic.icon || 'book',
        color: topic.color || 'red',
        unlockMode,
        adminLocked: topicAdminLocked,
        requireSubscription: Boolean(topic.requireSubscription),
        requiresSubscription: effectiveRequireSub,
        requiresPreviousTopic,
        previousTopicName: requiresPreviousTopic ? String(previousTopicName) : '',
        hasFullAccess: topicHasFullAccess,
      },
      locked,
      canTestOut: topicHasFullAccess,
      units: unitsOut,
      completedUnits: computed.filter((unit) => unit.state === 'completed').length,
      totalUnits: computed.length,
      next,
    };
  });
}

async function readActivePathTopicId(studentId) {
  const profile = await DailyPracticeProfile.findOne({ studentId }).select('lastPathTopicId').lean();
  return String(profile?.lastPathTopicId || '').trim();
}

/** Lưu chủ đề lộ trình đang học (đồng bộ web + mobile). */
async function setActivePathTopic(studentId, topicId) {
  const sid = requireId(studentId, 'Học viên');
  const id = requireId(topicId, 'Chủ đề');
  const topic = await DailyPracticeTopic.findOne({ _id: id, active: true }).select('_id').lean();
  if (!topic) throw httpError(404, 'Chủ đề không còn hoạt động');
  await DailyPracticeProfile.findOneAndUpdate(
    { studentId: sid },
    { $set: { lastPathTopicId: String(topic._id) } },
    { upsert: true, setDefaultsOnInsert: true },
  );
  return { topicId: String(topic._id) };
}

/** Lộ trình của mọi chủ đề đang mở (chỉ chủ đề có chặng đủ câu hỏi). */
async function getPath(studentId, { summary = false, authStudent = null } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const student = (authStudent && authStudent.subscription !== undefined && authStudent.accountType !== undefined)
    ? authStudent
    : await Student.findById(sid).select('subscription freePortal accountType enrollments').lean();
  if (!student || (student.accountType !== 'dewskill' && student.freePortal !== true)) {
    return {
      canTestOut: false,
      steps: [],
      topics: [],
      activeTopicId: '',
      disabledForAccount: true,
    };
  }
  const hasFullPathAccess = hasTestOutAccess(student);
  const [snapshot, unlockedTopicIds, saved] = await Promise.all([
    loadCurriculumSnapshot(),
    hasFullPathAccess ? Promise.resolve(new Set()) : loadFullAccessTopicIds(sid),
    readActivePathTopicId(sid),
  ]);
  const progressRows = snapshot.playableUnits.length
    ? await DailyPracticePathProgress.find({
      studentId: sid,
      unitId: { $in: snapshot.playableUnits.map((unit) => unit._id) },
    }).lean()
    : [];
  const progressByUnit = new Map(progressRows.map((row) => [String(row.unitId), row]));
  const paths = await loadTopicsPath(sid, snapshot.topics, {
    hasFullPathAccess,
    unlockedTopicIds,
    summary,
    snapshot,
    progressByUnit,
  });
  const topicsOut = paths.filter((path) => path.units.length > 0);
  const allowed = new Set(topicsOut.map((path) => String(path.topic.id)));
  const activeTopicId = allowed.has(saved) ? saved : '';
  return {
    canTestOut: hasFullPathAccess || unlockedTopicIds.size > 0,
    steps: PATH_STEPS.map((step) => ({ ...step, passPercent: passPercent(step.key) })),
    topics: topicsOut,
    activeTopicId,
  };
}

async function topicPathForUnit(studentId, unit) {
  const [topics, student] = await Promise.all([
    DailyPracticeTopic.find({ active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    Student.findById(studentId).select('subscription freePortal enrollments').lean(),
  ]);
  const topic = topics.find((t) => String(t._id) === String(unit.topicId));
  if (!topic) throw httpError(404, 'Chủ đề không còn hoạt động');
  const hasFullPathAccess = hasTestOutAccess(student);
  const unlockedTopicIds = hasFullPathAccess ? new Set() : await loadFullAccessTopicIds(studentId);
  const topicIndex = topics.findIndex((item) => String(item._id) === String(unit.topicId));
  const isSequential = normalizeTopicUnlockMode(topic.unlockMode) === 'sequential';
  const topicsToCheck = isSequential ? topics.slice(0, topicIndex + 1) : [topic];
  const paths = await loadTopicsPath(studentId, topicsToCheck, { hasFullPathAccess, unlockedTopicIds });
  const path = paths.find((item) => item.topic.id === String(topic._id));
  if (!path) throw httpError(404, 'Không tìm thấy lộ trình của chủ đề');
  return { topic, path };
}

async function pickUnitQuestions(unitId, step, { testOut = false, nodeKey = '' } = {}) {
  const base = { unitId, status: 'published' };
  let picked = [];
  if (testOut || step === LEGACY_CHECKPOINT) {
    const dedicated = await DailyPracticeQuestion.aggregate([
      { $match: { ...base, forTestOut: true } },
      { $sample: { size: rules.SESSION_SIZE } },
    ]);
    if (dedicated.length) return rules.shuffle(dedicated);
    picked = await DailyPracticeQuestion.aggregate([{ $match: base }, { $sample: { size: rules.SESSION_SIZE } }]);
    return rules.shuffle(picked);
  }
  const cleanNodeKey = String(nodeKey || '').trim();
  const nodeScopedCount = cleanNodeKey
    ? await DailyPracticeQuestion.countDocuments({ ...base, forTestOut: { $ne: true }, nodeKey: cleanNodeKey })
    : 0;
  const regularBase = nodeScopedCount > 0
    ? { ...base, forTestOut: { $ne: true }, nodeKey: cleanNodeKey }
    : { ...base, forTestOut: { $ne: true } };
  const meta = stepMeta(step);
  if (!meta?.difficulty) {
    picked = await DailyPracticeQuestion.aggregate([{ $match: regularBase }, { $sample: { size: rules.SESSION_SIZE } }]);
    if (!picked.length) picked = await DailyPracticeQuestion.aggregate([{ $match: base }, { $sample: { size: rules.SESSION_SIZE } }]);
    return rules.shuffle(picked);
  }
  picked = await DailyPracticeQuestion.aggregate([
    { $match: { ...regularBase, difficulty: meta.difficulty } },
    { $sample: { size: rules.SESSION_SIZE } },
  ]);
  if (picked.length < rules.SESSION_SIZE) {
    const more = await DailyPracticeQuestion.aggregate([
      { $match: { ...regularBase, difficulty: { $ne: meta.difficulty } } },
      { $sample: { size: rules.SESSION_SIZE - picked.length } },
    ]);
    picked.push(...more);
  }
  if (!picked.length) {
    picked = await DailyPracticeQuestion.aggregate([{ $match: base }, { $sample: { size: rules.SESSION_SIZE } }]);
  }
  return picked;
}

/** Kiểm tra quyền vào bước của chặng + chọn câu. testOut: làm kiểm tra chặng để vượt chặng chưa mở. */
async function preparePathSession(studentId, { unitId, step, nodeKey, testOut = false } = {}) {
  const sid = requireId(studentId, 'Học viên');
  if (!STEP_KEYS.includes(step)) throw httpError(400, 'Bước lộ trình không hợp lệ');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const { topic, path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view) throw httpError(404, 'Chặng này chưa đủ câu hỏi');
  if (view.requiresSubscription) {
    const err = httpError(403, 'Tài khoản miễn phí chỉ mở Chặng 1. Vui lòng đăng ký gói để mở khóa từ Chặng 2 trở đi.');
    err.code = 'SUBSCRIPTION_REQUIRED';
    throw err;
  }
  if (view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }
  let nk = String(nodeKey || '').trim();
  if (!nk && !testOut) {
    const activeQuiz = (view.pathNodes || []).find((node) => node.kind !== 'study' && node.state === 'active');
    nk = activeQuiz?.key || (view.pathNodes || []).find((node) => node.kind !== 'study')?.key || '';
  }
  if (!nk) nk = view.pathNodes?.[0]?.key || 'study';
  const pathNode = (view.pathNodes || []).find((item) => item.key === nk);
  if (!pathNode && !testOut) throw httpError(400, 'Nút lộ trình không hợp lệ');
  const levelState = pathNode?.levels?.find((item) => item.key === step)?.state || '';
  let studyStepCompleted = false;
  let studyQuestionIds = [];
  let studyPracticeCfg = null;
  let studyDiff = '';
  let studyProg = null;
  if (testOut) {
    throw httpError(403, 'Chức năng thi nhảy cóc (Kiểm tra vượt chặng) đã tắt. Học viên phải học đầy đủ các bước theo lộ trình.');
  } else if (pathNode?.kind === 'study') {
    if (pathNode.state === 'locked') {
      throw httpError(403, 'Bài học này chưa mở');
    }
    const diff = STEP_DIFFICULTY_MAP[step];
    if (!diff) throw httpError(400, 'Mức độ luyện tập không hợp lệ');
    const prog = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: unit._id })
      .select('completedSections watchedVideoIds passedVideoChecks')
      .lean();
    const completedSet = new Set(prog?.completedSections || []);
    const easyDone = isLevelConfigComplete(pathNode, 'easy', completedSet);
    const mediumDone = isLevelConfigComplete(pathNode, 'medium', completedSet);
    const diffUnlocked = view.testedOut || diff === 'easy'
      || (diff === 'medium' && easyDone)
      || (diff === 'hard' && easyDone && mediumDone);
    if (!diffUnlocked) {
      throw httpError(403, 'Hãy hoàn thành mức độ trước để mở khóa mức này');
    }
    const cfg = pathNode.levelConfigs?.[diff];
    if (cfg && !isSectionUnlockedForStudent(cfg, 'practice', completedSet, nk, diff, view.testedOut)) {
      const msg = cfg.sectionLocks?.practice === 'locked'
        ? 'Phần luyện tập đang được admin khóa'
        : 'Hãy hoàn thành phần trước để mở khóa phần luyện tập';
      throw httpError(403, msg);
    }
    studyStepCompleted = completedSet.has(`${nk}:${diff}:practice`);
    studyQuestionIds = Array.isArray(cfg?.practice?.questionIds) ? cfg.practice.questionIds.filter(Boolean) : [];
    studyPracticeCfg = cfg?.practice || null;
    studyDiff = diff;
    studyProg = prog;
  } else if (levelState === 'locked') {
    throw httpError(403, 'Hoàn thành bước trước để mở khóa bước này');
  }
  let questions = [];
  let preserveOrder = false;
  let practiceVideo = null;
  if (pathNode?.kind === 'study' && !testOut) {
    let pool = [];
    if (studyQuestionIds.length) {
      const validIds = studyQuestionIds
        .filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
        .map((id) => new mongoose.Types.ObjectId(String(id)));
      if (validIds.length) {
        pool = await DailyPracticeQuestion.find({ _id: { $in: validIds }, status: 'published' }).lean();
      }
    }
    if (!pool.length && studyDiff) {
      pool = await DailyPracticeQuestion.find({
        unitId: unit._id,
        nodeKey: nk,
        difficulty: studyDiff,
        status: 'published',
        forTestOut: { $ne: true },
      })
        .sort({ createdAt: 1, _id: 1 })
        .lean();
    }
    if (!pool.length && studyDiff) {
      pool = await DailyPracticeQuestion.find({
        unitId: unit._id,
        difficulty: studyDiff,
        status: 'published',
        forTestOut: { $ne: true },
      })
        .sort({ createdAt: 1, _id: 1 })
        .lean();
    }
    if (!pool.length) {
      pool = await pickUnitQuestions(unit._id, step, { testOut, nodeKey: nk });
    }
    const practiceVideoUrl = String(studyPracticeCfg?.video?.url || '').trim();
    const seq = buildPracticeSequence({
      hasVideo: Boolean(practiceVideoUrl),
      itemOrder: studyPracticeCfg?.itemOrder || [],
      questions: pool,
    });
    const { orderedQuestions, videoInsertIndex } = splitPracticeSequence(seq);
    questions = orderedQuestions.slice(0, rules.SESSION_SIZE);
    preserveOrder = true;
    if (practiceVideoUrl) {
      const practiceVideoId = `${nk}:practice:${studyDiff}`;
      const watchedSet = new Set(studyProg?.watchedVideoIds || []);
      const practiceVideoWatched = Boolean(view.testedOut || studyStepCompleted || watchedSet.has(practiceVideoId));
      const prefix = `${practiceVideoId}:`;
      const passedCheckIds = (studyProg?.passedVideoChecks || []).filter((id) => String(id).startsWith(prefix));
      const rawNode = normalizePathNodes(unit).find((n) => String(n.key) === String(nk));
      const rawVideoCfg = rawNode?.levelConfigs?.[studyDiff]?.practice?.video || {};
      const checks = enrichCompletedVideoChecks(studyPracticeCfg?.video?.checks || [], rawVideoCfg?.checks || [], {
        videoId: practiceVideoId,
        passedSet: new Set(passedCheckIds),
        videoCompleted: practiceVideoWatched,
      });
      practiceVideo = {
        id: practiceVideoId,
        insertIndex: Math.max(0, Math.min(videoInsertIndex >= 0 ? videoInsertIndex : 0, questions.length)),
        watched: practiceVideoWatched,
        passedCheckIds,
        video: {
          id: practiceVideoId,
          title: studyPracticeCfg?.video?.title || `${pathNode?.label || nk} · Video tương tác`,
          url: practiceVideoUrl,
          antiSeek: studyPracticeCfg?.video?.antiSeek !== false,
          checks,
        },
      };
    }
  } else {
    questions = await pickUnitQuestions(unit._id, step, { testOut, nodeKey: nk });
  }
  if (!questions.length) throw httpError(404, 'Chặng này chưa có câu hỏi');
  return {
    topic,
    unit,
    questions,
    preserveOrder,
    practiceVideo,
    difficulty: stepMeta(step).difficulty || 'medium',
    pathInfo: {
      unitId: String(unit._id),
      unitTitle: unit.title,
      unitIndex: view.index,
      pathNodeKey: nk,
      pathNodeLabel: pathNode?.label || nk,
      step,
      stepLabel: stepMeta(step).label,
      testOut: Boolean(testOut),
      passPercent: passPercent(step, { testOut }),
      stepCompleted: !testOut && (pathNode?.kind === 'study' ? studyStepCompleted : levelState === 'completed'),
      failPenaltyXp: testOut ? rules.TEST_OUT_XP : 0,
    },
  };
}

async function markSteps(studentId, topicId, unitId, steps, { complete = false, testedOut = false } = {}) {
  const filter = { studentId, unitId };
  const update = { $addToSet: { completedSteps: { $each: steps } }, $setOnInsert: { topicId } };
  try {
    await DailyPracticePathProgress.updateOne(filter, update, { upsert: true });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    await DailyPracticePathProgress.updateOne(filter, update);
  }
  if (complete) {
    await DailyPracticePathProgress.updateOne(
      { ...filter, completedAt: null },
      { $set: { completedAt: new Date(), ...(testedOut ? { testedOut: true } : {}) } },
    );
  }
}

function buildVideoCheckReviewMeta(raw = {}) {
  const reviewHint = String(raw.paidHint || raw.shortHint || '').trim();
  let reviewAnswer = '';
  let reviewChoiceIndex = null;
  if (raw.kind === 'choice') {
    const ansIdx = Number(raw.answer);
    if (Number.isInteger(ansIdx) && ansIdx >= 0) {
      reviewChoiceIndex = ansIdx;
      reviewAnswer = String(raw.choices?.[ansIdx] || '').trim();
    }
  } else if (raw.kind === 'text') {
    reviewAnswer = String(raw.answer || '').trim();
  } else if (raw.kind === 'screen') {
    reviewAnswer = String(raw.criteria || '').trim();
  }
  return { reviewHint, reviewAnswer, reviewChoiceIndex };
}

function enrichCompletedVideoChecks(checks = [], rawChecks = [], opts = null) {
  const videoCompleted = opts == null ? true : Boolean(opts.videoCompleted);
  const passedSet = opts?.passedSet instanceof Set ? opts.passedSet : null;
  const videoId = String(opts?.videoId || '');
  return (checks || []).map((check, idx) => {
    const cid = String(check?.id || check?._id || '');
    const fullKey = videoId && cid ? `${videoId}:${cid}` : '';
    const isPassed = Boolean(
      videoCompleted
      || check?.passed === true
      || (passedSet && ((fullKey && passedSet.has(fullKey)) || (cid && passedSet.has(cid)))),
    );
    if (!isPassed) {
      const clean = { ...check, passed: false };
      delete clean.reviewHint;
      delete clean.reviewAnswer;
      delete clean.reviewChoiceIndex;
      return clean;
    }
    const raw = (rawChecks || []).find((r) => String(r?._id || r?.id || '') === cid)
      || (rawChecks || [])[idx]
      || {};
    const { reviewHint, reviewAnswer, reviewChoiceIndex } = buildVideoCheckReviewMeta(raw);
    return {
      ...check,
      passed: true,
      reviewHint,
      reviewAnswer,
      ...(reviewChoiceIndex !== null ? { reviewChoiceIndex } : {}),
    };
  });
}

/**
 * Danh sách phát của chặng cho popup video: video riêng của chặng + video của buổi bài giảng đã gắn
 * (chỉ khi HV được mở buổi đó - cùng luật mua khóa / mở tuần tự như trang bài giảng).
 */
async function unitVideos(studentId, unitId) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const { path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view) throw httpError(404, 'Chặng này chưa đủ câu hỏi');
  if (view.requiresSubscription) {
    const err = httpError(403, 'Tài khoản miễn phí chỉ mở Chặng 1. Vui lòng đăng ký gói để mở khóa từ Chặng 2 trở đi.');
    err.code = 'SUBSCRIPTION_REQUIRED';
    throw err;
  }
  if (view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }
  let lesson = null;
  if (unit.lessonUnitId) {
    const base = await LessonUnit.findById(unit.lessonUnitId).select('title subjectId').lean();
    if (base) {
      lesson = { unitId: String(base._id), subjectId: String(base.subjectId), title: base.title || '', locked: false, message: '', videos: [] };
      try {
        const { unit: lessonUnit } = await lessonPracticeService.loadStudentUnit(sid, unit.lessonUnitId);
        lesson.videos = (lessonUnit.videos || [])
          .filter((video) => video.url)
          .map((video, index) => ({ id: `lesson-${video.id || index}`, title: video.title || `${lessonUnit.title} · Video ${index + 1}`, url: video.url }));
      } catch (err) {
        lesson.locked = true;
        lesson.message = err?.status === 403 ? err.message : 'Buổi bài giảng này chưa mở';
      }
    }
  }
  const stepLabels = { learn: 'Dễ', practice: 'Vừa', challenge: 'Khó' };
  const diffLabels = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
  const progress = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: unit._id })
    .select('passedVideoChecks watchedVideoIds completedSections')
    .lean();
  const watchedSet = new Set(progress?.watchedVideoIds || []);
  const completedSet = new Set(progress?.completedSections || []);
  const passedSet = new Set(progress?.passedVideoChecks || []);
  const isDiffUnlockedInNode = (node, diff) => {
    if (view.testedOut || diff === 'easy') return true;
    const easyDone = isLevelConfigComplete(node, 'easy', completedSet);
    if (diff === 'medium') return easyDone;
    if (diff === 'hard') return easyDone && isLevelConfigComplete(node, 'medium', completedSet);
    return false;
  };
  const isVideoSectionUnlockedInNode = (node, diff) => {
    const cfg = node.levelConfigs?.[diff];
    if (!cfg?.video?.url) return false;
    const hidden = new Set(cfg.hiddenSections || []);
    if (hidden.has('video')) return false;
    return isSectionUnlockedForStudent(cfg, 'video', completedSet, node.key, diff, view.testedOut);
  };
  const rawNodesByKey = new Map(normalizePathNodes(unit).map((n) => [String(n.key), n]));
  const stepLevelVideos = (view.pathNodes || []).flatMap((node) => {
    const rawNode = rawNodesByKey.get(String(node.key));
    const nodeUnlocked = view.state !== 'locked' && node.state !== 'locked';
    const rawLevelEntries = DIFFICULTY_KEYS.flatMap((diff) => {
      const cfg = node.levelConfigs?.[diff];
      const rawCfg = rawNode?.levelConfigs?.[diff];
      const hidden = new Set(cfg?.hiddenSections || []);
      const entries = [];
      const vid = cfg?.video;
      if (vid && vid.url && !hidden.has('video')) {
        const vidId = `${node.key}:level:${diff}`;
        const unlocked = nodeUnlocked && isDiffUnlockedInNode(node, diff) && isVideoSectionUnlockedInNode(node, diff);
        const isCompleted = unlocked && (watchedSet.has(vidId) || completedSet.has(`${node.key}:${diff}:video`) || view.state === 'completed');
        const checks = unlocked
          ? enrichCompletedVideoChecks(vid.checks || [], rawCfg?.video?.checks || [], { videoId: vidId, passedSet, videoCompleted: isCompleted })
          : [];
        entries.push({
          rawUrl: String(vid.url || '').trim(),
          item: {
            id: vidId,
            title: vid.title || `${node.label} (${diffLabels[diff]})`,
            url: unlocked ? vid.url : '',
            antiSeek: vid.antiSeek !== false,
            checks,
            guide: vid.guide || emptyVideoGuide(),
            nodeKey: node.key,
            nodeLabel: node.label,
            step: DIFFICULTY_STEP_MAP[diff],
            stepLabel: diffLabels[diff],
            state: !unlocked ? 'locked' : isCompleted ? 'completed' : 'active',
            source: 'step',
          },
        });
      }
      const pVid = cfg?.practice?.video;
      if (pVid && pVid.url && !hidden.has('practice')) {
        const pVidId = `${node.key}:practice:${diff}`;
        const pUnlocked = nodeUnlocked && isDiffUnlockedInNode(node, diff)
          && isSectionUnlockedForStudent(cfg, 'practice', completedSet, node.key, diff, view.testedOut);
        const isCompleted = pUnlocked && (watchedSet.has(pVidId) || completedSet.has(`${node.key}:${diff}:practice`) || view.state === 'completed');
        const checks = pUnlocked
          ? enrichCompletedVideoChecks(pVid.checks || [], rawCfg?.practice?.video?.checks || [], { videoId: pVidId, passedSet, videoCompleted: isCompleted })
          : [];
        entries.push({
          rawUrl: String(pVid.url || '').trim(),
          item: {
            id: pVidId,
            title: pVid.title || `Video luyện tập · ${node.label} (${diffLabels[diff]})`,
            url: pUnlocked ? pVid.url : '',
            antiSeek: pVid.antiSeek !== false,
            checks,
            guide: pVid.guide || emptyVideoGuide(),
            nodeKey: node.key,
            nodeLabel: node.label,
            step: DIFFICULTY_STEP_MAP[diff],
            stepLabel: diffLabels[diff],
            state: !pUnlocked ? 'locked' : isCompleted ? 'completed' : 'active',
            source: 'step',
          },
        });
      }
      return entries;
    });
    const fromLevels = rawLevelEntries.map((e) => e.item);
    const hasLevelConfigVideo = DIFFICULTY_KEYS.some((d) => Boolean(node.levelConfigs?.[d]?.video?.url));
    const fromSteps = (node.levels || []).flatMap((level) => {
      const mappedDiff = STEP_DIFFICULTY_MAP[level.key];
      // Tránh lặp lại video từ stepVideos khi bài đã dùng levelConfigs (pathNodesInput đồng bộ easy -> learn[0])
      if (hasLevelConfigVideo && (node.kind === 'study' || Boolean(node.levelConfigs?.[mappedDiff]?.video?.url))) {
        return [];
      }
      const stepUnlocked = nodeUnlocked && level.state !== 'locked';
      return (level.videos || []).map((video) => {
        const isCompleted = stepUnlocked && (video.state === 'completed' || watchedSet.has(video.id) || view.state === 'completed');
        const rawVid = (rawNode?.stepVideos?.[level.key] || []).find((rv) => stepVideoId(node.key, level.key, String(rv._id)) === String(video.id));
        const checks = stepUnlocked
          ? enrichCompletedVideoChecks(video.checks || [], rawVid?.checks || [], { videoId: video.id, passedSet, videoCompleted: isCompleted })
          : [];
        return {
          ...video,
          url: stepUnlocked ? video.url : '',
          checks,
          state: !stepUnlocked ? 'locked' : isCompleted ? 'completed' : video.state,
          step: level.key,
          stepLabel: stepLabels[level.key],
          nodeKey: node.key,
          nodeLabel: node.label,
          source: 'step',
        };
      });
    });
    const seenUrls = new Set(rawLevelEntries.map((e) => e.rawUrl).filter(Boolean));
    return [...fromLevels, ...fromSteps.filter((v) => !seenUrls.has(String(v.url || '').trim()))];
  });
  return {
    unitId: String(unit._id),
    unitTitle: unit.title,
    unitIndex: view.index,
    state: view.state,
    passedCheckIds: progress?.passedVideoChecks || [],
    videos: [
      ...(view.videos || []).map((video) => {
        const isCompleted = video.state === 'completed' || watchedSet.has(video.id) || view.state === 'completed';
        const rawVid = (unit.videos || []).find((rv) => String(rv._id) === String(video.id));
        const checks = enrichCompletedVideoChecks(video.checks || [], rawVid?.checks || [], { videoId: video.id, passedSet, videoCompleted: isCompleted });
        return {
          ...video,
          checks,
          state: isCompleted ? 'completed' : video.state,
          source: 'unit',
        };
      }),
      ...stepLevelVideos,
    ],
    lesson,
  };
}

function parseLevelVideoId(videoId) {
  const m = String(videoId || '').match(/^([^:]+):(level|practice):(easy|medium|hard)$/);
  return m ? { nodeKey: m[1], kind: m[2], difficulty: m[3] } : null;
}

function locateVideo(unit, videoId) {
  const levelParsed = parseLevelVideoId(videoId);
  if (levelParsed) {
    const node = normalizePathNodes(unit).find((item) => item.key === levelParsed.nodeKey);
    if (!node) return null;
    const cfg = mapNodeLevelConfigs(node, { admin: true })[levelParsed.difficulty];
    const video = levelParsed.kind === 'practice' ? cfg?.practice?.video : cfg?.video;
    if (!video || !video.url) return null;
    return {
      video: { ...video, title: video.title || node.label },
      storageId: `${levelParsed.nodeKey}:${levelParsed.kind}:${levelParsed.difficulty}`,
      levelRef: levelParsed,
    };
  }
  const parsed = parseStepVideoId(videoId);
  if (parsed) {
    const node = normalizePathNodes(unit).find((item) => item.key === parsed.nodeKey);
    const video = (node?.stepVideos?.[parsed.stepKey] || []).find((item) => String(item._id) === parsed.mongoId);
    return video ? { video, storageId: stepVideoId(parsed.nodeKey, parsed.stepKey, parsed.mongoId) } : null;
  }
  const video = (unit.videos || []).find((item) => String(item._id) === String(videoId));
  return video ? { video, storageId: String(video._id) } : null;
}

function normAnswer(value) {
  return String(value || '').trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');
}

const VI_NUMBER_WORDS = [
  ['không', 0], ['khong', 0],
  ['một', 1], ['mot', 1],
  ['hai', 2],
  ['ba', 3],
  ['bốn', 4], ['bon', 4], ['tư', 4], ['tu', 4],
  ['năm', 5], ['nam', 5],
  ['sáu', 6], ['sau', 6],
  ['bảy', 7], ['bay', 7],
  ['tám', 8], ['tam', 8],
  ['chín', 9], ['chin', 9],
  ['mười', 10], ['muoi', 10],
];

function answerTokens(value) {
  return normAnswer(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function loneNumber(value) {
  const tokens = answerTokens(value);
  if (tokens.length !== 1) return null;
  if (/^\d+$/.test(tokens[0])) return String(Number(tokens[0]));
  const word = VI_NUMBER_WORDS.find(([label]) => label === tokens[0]);
  return word ? String(word[1]) : null;
}

function numbersIn(value) {
  const found = [];
  for (const token of answerTokens(value)) {
    if (/^\d+$/.test(token)) found.push(String(Number(token)));
    else {
      const word = VI_NUMBER_WORDS.find(([label]) => label === token);
      if (word) found.push(String(word[1]));
    }
  }
  return found;
}

/** true/false khi so được ngay. null thì đưa AI chấm ý. */
function textAnswersEquivalent(expected, given) {
  const left = normAnswer(expected);
  const right = normAnswer(given);
  if (!right) return false;
  if (left === right) return true;
  const expectedNum = loneNumber(expected);
  if (expectedNum == null) return null;
  const found = numbersIn(given);
  if (found.length === 1 && found[0] === expectedNum) return true;
  if (found.length && !found.includes(expectedNum)) return false;
  return null;
}

async function gradeText(check, text) {
  const given = String(text || '').trim().slice(0, 400);
  const fast = textAnswersEquivalent(check.answer, given);
  if (fast === true) return 'CORRECT';
  if (fast === false) return 'INCORRECT';
  const { gradeInstructorAnswer } = require('./ai/instructorGrade');
  const verdict = await gradeInstructorAnswer({
    prompt: check.prompt,
    officialAnswer: check.answer,
    rubric: '',
    studentAnswer: given,
  });
  return verdict.status;
}

const MAX_SCREEN_IMAGE_BASE64_LEN = 7_000_000; // ~5 MB ảnh gốc (dưới giới hạn JSON_BODY_LIMIT 10mb)

async function gradeScreen(check, imageDataUrl) {
  const match = String(imageDataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw httpError(400, 'Ảnh chụp màn hình không hợp lệ');
  if (match[2].length > MAX_SCREEN_IMAGE_BASE64_LEN) {
    throw httpError(400, 'Ảnh quá nặng (tối đa 5 MB). Hãy chọn ảnh nhỏ hơn hoặc chụp vùng bài làm.');
  }
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const { isAiConfigured } = require('./ai/llmClient');
  const { chatWithProfile } = require('./ai/modelRouter');
  if (!isAiConfigured()) throw httpError(503, 'Chưa chấm được lúc này. Hãy gửi lại ảnh sau.');
  const result = await chatWithProfile('grade_vision', {
    temperature: 0.1,
    maxTokens: 200,
    thinkingBudget: 0,
    responseFormat: 'json',
    images: [{ mimeType, data: match[2] }],
    messages: [
      {
        role: 'system',
        content: 'Bạn chấm bài thực hành tin học qua ảnh chụp màn hình. Chỉ trả JSON {"correct":true|false}. correct=true khi ảnh thể hiện học viên đã làm đúng tiêu chí. Không viết lời giải.',
      },
      {
        role: 'user',
        content: `Đề: ${check.prompt}\nTiêu chí đúng (không tiết lộ cho học viên): ${check.criteria}`,
      },
    ],
  });
  let correct = false;
  try {
    correct = JSON.parse(String(result.content || '').replace(/```json|```/g, '').trim()).correct === true;
  } catch {
    correct = /"correct"\s*:\s*true/.test(String(result.content || ''));
  }
  return correct;
}

/** Xác định video đang được học viên ôn lại (video/phần/chặng đã hoàn thành) để không cộng/trừ XP. */
async function isVideoReviewCompleted(studentId, unit, located) {
  const [prog, { path }] = await Promise.all([
    DailyPracticePathProgress.findOne({ studentId, unitId: unit._id })
      .select('watchedVideoIds completedSections testedOut')
      .lean(),
    topicPathForUnit(studentId, unit),
  ]);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (view?.state === 'completed' || prog?.testedOut) return true;
  const watchedSet = new Set(prog?.watchedVideoIds || []);
  if (watchedSet.has(located.storageId)) return true;
  const completedSet = new Set(prog?.completedSections || []);

  if (located.levelRef) {
    const { nodeKey, kind, difficulty } = located.levelRef;
    const secKey = `${nodeKey}:${difficulty}:${kind === 'practice' ? 'practice' : 'video'}`;
    if (completedSet.has(secKey)) return true;
    const nodeView = (view?.pathNodes || []).find((n) => n.key === nodeKey);
    if (nodeView?.state === 'completed') return true;
    const stepKey = DIFFICULTY_STEP_MAP[difficulty];
    const levelView = stepKey ? (nodeView?.levels || []).find((l) => l.key === stepKey) : null;
    return Boolean(levelView?.state === 'completed');
  }

  const stepParsed = parseStepVideoId(located.storageId);
  if (stepParsed) {
    const nodeView = (view?.pathNodes || []).find((n) => n.key === stepParsed.nodeKey);
    const levelView = (nodeView?.levels || []).find((l) => l.key === stepParsed.stepKey);
    const vidView = (levelView?.videos || []).find((v) => v.id === located.storageId);
    const mappedDiff = STEP_DIFFICULTY_MAP[stepParsed.stepKey];
    return Boolean(
      nodeView?.state === 'completed'
      || levelView?.state === 'completed'
      || vidView?.state === 'completed'
      || (mappedDiff && completedSet.has(`${stepParsed.nodeKey}:${mappedDiff}:video`)),
    );
  }

  const unitVidView = (view?.videos || []).find((v) => v.id === located.storageId);
  return Boolean(unitVidView?.state === 'completed');
}

async function answerVideoCheck(studentId, { unitId, videoId, checkId, checkIndex, choiceIndex, text, imageDataUrl } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const located = locateVideo(unit, videoId);
  if (!located) throw httpError(404, 'Không tìm thấy video');
  const check = (located.video.checks || []).find((item, idx) => (
    checkId ? String(item._id || item.id) === String(checkId) : idx === Number(checkIndex)
  ));
  if (!check) throw httpError(404, 'Không tìm thấy câu hỏi trong video');

  const resolvedCheckId = String(check._id || check.id || '');
  const key = `${located.storageId}:${resolvedCheckId}`;
  const existingProg = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: unit._id })
    .select('passedVideoChecks watchedVideoIds testedOut')
    .lean();
  const passedList = Array.isArray(existingProg?.passedVideoChecks) ? existingProg.passedVideoChecks : [];
  const watchedList = Array.isArray(existingProg?.watchedVideoIds) ? existingProg.watchedVideoIds : [];
  const fastAlreadyPassed = Boolean(
    existingProg?.testedOut
    || passedList.includes(key)
    || watchedList.includes(located.storageId),
  );
  const reviewMode = fastAlreadyPassed ? true : await isVideoReviewCompleted(sid, unit, located);
  const alreadyPassed = Boolean(fastAlreadyPassed || reviewMode);
  const { adjustProfileXp, getProfile } = require('./dailyPracticeService');
  const reviewMeta = buildVideoCheckReviewMeta(check);

  if (alreadyPassed) {
    if (!passedList.includes(key)) await rememberPassedCheck(sid, unit, key);
    const profile = await getProfile(sid);
    return {
      correct: true,
      alreadyPassed: true,
      needsReview: false,
      review: true,
      hint: '',
      reviewHint: reviewMeta.reviewHint,
      reviewAnswer: reviewMeta.reviewAnswer,
      ...(reviewMeta.reviewChoiceIndex !== null ? { reviewChoiceIndex: reviewMeta.reviewChoiceIndex } : {}),
      cost: 0,
      xpDelta: 0,
      gainedXp: 0,
      profileXp: rules.clampXp(profile?.xpTotal),
      studyXpTotal: rules.clampXp(profile?.studyXpTotal),
      purchasedXp: rules.clampXp(profile?.purchasedXp),
      dailyXp: rules.clampXp(profile?.dailyXp),
    };
  }

  if (check.kind === 'text' && !normAnswer(text)) throw httpError(400, 'Hãy nhập đáp án');
  if (check.kind === 'choice' && !Number.isInteger(Number(choiceIndex))) throw httpError(400, 'Hãy chọn đáp án');
  if (check.kind === 'screen' && !imageDataUrl) throw httpError(400, 'Hãy gửi ảnh bài làm');

  let status = 'INCORRECT';
  if (check.kind === 'choice') status = Number(choiceIndex) === Number(check.answer) ? 'CORRECT' : 'INCORRECT';
  else if (check.kind === 'text') status = await gradeText(check, text);
  else status = (await gradeScreen(check, imageDataUrl)) ? 'CORRECT' : 'INCORRECT';

  if (status === 'CORRECT') {
    const firstPass = await rememberPassedCheck(sid, unit, key);
    // Đúng lần đầu khi chưa hoàn thành video/bài: +XP vào studyXpTotal (không cộng vào Ví XP quy định).
    const { reward } = rules.videoCheckXpConfig({ isReview: reviewMode, firstPass });
    const profile = reward > 0
      ? await adjustProfileXp(sid, reward, { source: 'reward' })
      : await getProfile(sid);
    return {
      correct: true,
      needsReview: false,
      review: reviewMode,
      hint: '',
      reviewHint: reviewMeta.reviewHint,
      reviewAnswer: reviewMeta.reviewAnswer,
      ...(reviewMeta.reviewChoiceIndex !== null ? { reviewChoiceIndex: reviewMeta.reviewChoiceIndex } : {}),
      cost: 0,
      xpDelta: reward,
      gainedXp: reward,
      profileXp: rules.clampXp(profile?.xpTotal),
      studyXpTotal: rules.clampXp(profile?.studyXpTotal),
      purchasedXp: rules.clampXp(profile?.purchasedXp),
      dailyXp: rules.clampXp(profile?.dailyXp),
    };
  }
  if (status === 'NEEDS_REVIEW') {
    const profile = await getProfile(sid);
    return {
      correct: false,
      needsReview: true,
      review: reviewMode,
      cost: 0,
      xpDelta: 0,
      profileXp: rules.clampXp(profile?.xpTotal),
      studyXpTotal: rules.clampXp(profile?.studyXpTotal),
      purchasedXp: rules.clampXp(profile?.purchasedXp),
      dailyXp: rules.clampXp(profile?.dailyXp),
      hint: 'Chưa đủ ý để kết luận. Hãy viết rõ hơn, lần này không mất XP.',
    };
  }
  const { wrongCost: cost } = rules.videoCheckXpConfig({ isReview: reviewMode });
  const profile = await getProfile(sid);
  const deduct = Math.min(cost, rules.clampXp(profile?.xpTotal));
  const next = deduct > 0 ? await adjustProfileXp(sid, -deduct, { source: 'spend' }) : profile;
  return {
    correct: false,
    needsReview: false,
    review: reviewMode,
    cost: deduct,
    xpDelta: deduct > 0 ? -deduct : 0,
    profileXp: rules.clampXp(next?.xpTotal),
    studyXpTotal: rules.clampXp(next?.studyXpTotal),
    purchasedXp: rules.clampXp(next?.purchasedXp),
    dailyXp: rules.clampXp(next?.dailyXp),
    hint: check.shortHint || 'Bài này chưa được. Xem lại thao tác vừa làm.',
  };
}

async function buyVideoHint(studentId, { unitId, videoId, checkId, checkIndex } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const located = locateVideo(unit, videoId);
  const check = located && (located.video.checks || []).find((item, idx) => (
    checkId ? String(item._id || item.id) === String(checkId) : idx === Number(checkIndex)
  ));
  if (!check) throw httpError(404, 'Không tìm thấy câu hỏi trong video');
  const hintText = String(check.paidHint || check.shortHint || rules.DEFAULT_HINT).trim();
  const reviewMode = await isVideoReviewCompleted(sid, unit, located);
  const { hintCost: cost } = rules.videoCheckXpConfig({
    isReview: reviewMode,
    hintCostXp: check.hintCostXp,
  });
  const { adjustProfileXp, getProfile } = require('./dailyPracticeService');
  if (cost > 0) {
    const profile = await getProfile(sid);
    const deduct = Math.min(cost, rules.clampXp(profile?.xpTotal));
    const next = deduct > 0 ? await adjustProfileXp(sid, -deduct, { source: 'spend' }) : profile;
    return {
      hint: hintText,
      review: reviewMode,
      cost: deduct,
      charged: deduct,
      xpDelta: deduct > 0 ? -deduct : 0,
      profileXp: rules.clampXp(next?.xpTotal),
      studyXpTotal: rules.clampXp(next?.studyXpTotal),
      purchasedXp: rules.clampXp(next?.purchasedXp),
      dailyXp: rules.clampXp(next?.dailyXp),
      passed: false,
    };
  }
  const profile = await getProfile(sid);
  return {
    hint: hintText,
    review: reviewMode,
    cost: 0,
    charged: 0,
    xpDelta: 0,
    profileXp: rules.clampXp(profile?.xpTotal),
    studyXpTotal: rules.clampXp(profile?.studyXpTotal),
    purchasedXp: rules.clampXp(profile?.purchasedXp),
    dailyXp: rules.clampXp(profile?.dailyXp),
    passed: false,
  };
}

/** Bỏ qua câu hỏi mốc video: trừ VIDEO_CHECK_SKIP_XP (trừ chế độ ôn lại) và mở khóa xem tiếp. */
async function skipVideoCheck(studentId, { unitId, videoId, checkId, checkIndex } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const located = locateVideo(unit, videoId);
  const check = located && (located.video.checks || []).find((item, idx) => (
    checkId ? String(item._id || item.id) === String(checkId) : idx === Number(checkIndex)
  ));
  if (!check) throw httpError(404, 'Không tìm thấy câu hỏi trong video');

  const reviewMode = await isVideoReviewCompleted(sid, unit, located);
  const cost = rules.videoCheckSkipCost(reviewMode);
  const { adjustProfileXp, getProfile } = require('./dailyPracticeService');
  let nextProfile = null;
  if (cost > 0) {
    const profile = await getProfile(sid);
    const deduct = Math.min(cost, rules.clampXp(profile?.xpTotal));
    nextProfile = deduct > 0 ? await adjustProfileXp(sid, -deduct, { source: 'spend' }) : profile;
  } else {
    nextProfile = await getProfile(sid);
  }

  const resolvedCheckId = String(check._id || check.id || '');
  const key = `${located.storageId}:${resolvedCheckId}`;
  await rememberPassedCheck(sid, unit, key);
  const reviewMeta = buildVideoCheckReviewMeta(check);

  return {
    skipped: true,
    passed: true,
    review: reviewMode,
    reviewHint: reviewMeta.reviewHint,
    reviewAnswer: reviewMeta.reviewAnswer,
    ...(reviewMeta.reviewChoiceIndex !== null ? { reviewChoiceIndex: reviewMeta.reviewChoiceIndex } : {}),
    cost,
    charged: cost,
    xpDelta: cost > 0 ? -cost : 0,
    profileXp: rules.clampXp(nextProfile?.xpTotal),
    studyXpTotal: rules.clampXp(nextProfile?.studyXpTotal),
    purchasedXp: rules.clampXp(nextProfile?.purchasedXp),
    dailyXp: rules.clampXp(nextProfile?.dailyXp),
  };
}

async function rememberPassedCheck(studentId, unit, key) {
  const filter = { studentId, unitId: unit._id };
  const update = { $addToSet: { passedVideoChecks: key }, $setOnInsert: { topicId: unit.topicId } };
  try {
    const res = await DailyPracticePathProgress.updateOne(filter, update, { upsert: true });
    return Boolean(res.modifiedCount || res.upsertedCount);
  } catch (err) {
    if (err?.code !== 11000) throw err;
    const res = await DailyPracticePathProgress.updateOne(filter, { $addToSet: { passedVideoChecks: key } });
    return Boolean(res.modifiedCount);
  }
}

/** HV xem đủ video của chặng (≥ 2/3 thời lượng) → đánh dấu đã xem. Chặng còn khóa thì không ghi. */
/** Nhận thưởng rương chặng (+UNIT_CHEST_REWARD_XP) một lần khi chặng đã hoàn thành. */
async function claimUnitChest(studentId, unitId) {
  const sid = requireId(studentId, 'Học viên');
  const uid = requireId(unitId, 'Chặng');
  const unit = await DailyPracticeUnit.findOne({ _id: uid, active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const { path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view) throw httpError(404, 'Chặng này chưa đủ câu hỏi');
  if (view.requiresSubscription) {
    const err = httpError(403, 'Tài khoản miễn phí chỉ mở Chặng 1. Vui lòng đăng ký gói để mở khóa từ Chặng 2 trở đi.');
    err.code = 'SUBSCRIPTION_REQUIRED';
    throw err;
  }
  if (view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }
  if (view.state !== 'completed') {
    throw httpError(403, 'Hoàn thành toàn bộ chặng trước khi mở rương phần thưởng');
  }
  const existing = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: uid }).lean();
  if (existing?.chestClaimedAt) {
    const dailyPracticeService = require('./dailyPracticeService');
    const profile = await dailyPracticeService.getProfile(sid);
    return {
      xp: 0,
      already: true,
      chestClaimed: true,
      profileXp: rules.clampXp(profile?.xpTotal),
    };
  }
  const claimed = await DailyPracticePathProgress.findOneAndUpdate(
    {
      studentId: sid,
      unitId: uid,
      $or: [{ chestClaimedAt: null }, { chestClaimedAt: { $exists: false } }],
    },
    {
      $set: { chestClaimedAt: new Date(), topicId: unit.topicId },
      $setOnInsert: { completedSteps: [] },
    },
    { new: true, upsert: true },
  ).lean();
  if (!claimed?.chestClaimedAt) {
    const row = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: uid }).lean();
    const dailyPracticeService = require('./dailyPracticeService');
    const profile = await dailyPracticeService.getProfile(sid);
    if (row?.chestClaimedAt) {
      return {
        xp: 0,
        already: true,
        chestClaimed: true,
        profileXp: rules.clampXp(profile?.xpTotal),
        studyXpTotal: rules.clampXp(profile?.studyXpTotal),
      };
    }
    throw httpError(409, 'Không mở được rương lúc này. Hãy thử lại.');
  }
  const dailyPracticeService = require('./dailyPracticeService');
  const reward = rules.UNIT_CHEST_REWARD_XP;
  const profile = await dailyPracticeService.adjustProfileXp(sid, reward, { source: 'reward' });
  return {
    xp: reward,
    chestClaimed: true,
    profileXp: rules.clampXp(profile?.xpTotal),
    studyXpTotal: rules.clampXp(profile?.studyXpTotal),
  };
}

const SECTION_ACTIVITY_MAP = {
  content: 'theory',
  file: 'assignment',
  video: 'video',
  practice: 'practice',
};

async function checkAndGrantPathMilestoneXp(studentId, unit, { precomputedTopicCompleted = false } = {}) {
  if (!unit?.topicId) return;
  let topicDone = precomputedTopicCompleted;
  if (!topicDone) {
    const { path } = await topicPathForUnit(studentId, unit);
    topicDone = path.units.length > 0 && path.units.every((item) => item.state === 'completed');
  }
  if (!topicDone) return;
  await lmsProgressService.grantActivity({
    studentId,
    activity: 'subject',
    sourceKey: `dp:subject:${studentId}:${unit.topicId}`,
  });
  const overview = await getPath(studentId);
  const allTopics = overview?.topics || [];
  const allCompleted = allTopics.length > 0
    && allTopics.every((topic) => topic.units.length > 0 && topic.units.every((item) => item.state === 'completed'));
  if (allCompleted) {
    await lmsProgressService.grantActivity({
      studentId,
      activity: 'course',
      sourceKey: `dp:course:${studentId}:all`,
    });
  }
}

async function markVideoWatched(studentId, { unitId, videoId, watchRatio } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const rawId = String(videoId || '');
  const levelParsed = parseLevelVideoId(rawId);
  const parsed = parseStepVideoId(rawId);
  let storageId = rawId;
  const extraWatchedIds = [];
  const extraSectionKeys = [];

  if (levelParsed) {
    const locatedLevel = locateVideo(unit, rawId);
    if (!locatedLevel) throw httpError(404, 'Không tìm thấy video');
    storageId = locatedLevel.storageId;
    if (levelParsed.kind !== 'practice') {
      extraSectionKeys.push(`${levelParsed.nodeKey}:${levelParsed.difficulty}:video`);
      // Đồng bộ legacy watchedVideoIds nếu là mức easy của node học bài
      if (levelParsed.difficulty === 'easy') {
        const node = normalizePathNodes(unit).find((item) => item.key === levelParsed.nodeKey);
        const legacyVid = node?.stepVideos?.learn?.[0];
        if (legacyVid?._id) extraWatchedIds.push(stepVideoId(levelParsed.nodeKey, 'learn', String(legacyVid._id)));
      }
    }
  } else if (parsed) {
    const nodes = normalizePathNodes(unit);
    const node = nodes.find((item) => item.key === parsed.nodeKey);
    const list = node?.stepVideos?.[parsed.stepKey] || [];
    if (!list.some((video) => String(video._id) === parsed.mongoId)) throw httpError(404, 'Không tìm thấy video');
    storageId = stepVideoId(parsed.nodeKey, parsed.stepKey, parsed.mongoId);
    const diff = STEP_DIFFICULTY_MAP[parsed.stepKey];
    if (diff) {
      extraSectionKeys.push(`${parsed.nodeKey}:${diff}:video`);
      if (node?.levelConfigs?.[diff]?.video?.url) {
        extraWatchedIds.push(`${parsed.nodeKey}:level:${diff}`);
      }
    }
  } else if (!(unit.videos || []).some((video) => String(video._id) === rawId)) {
    throw httpError(404, 'Không tìm thấy video');
  }
  const located = locateVideo(unit, rawId);
  const pending = (located?.video?.checks || []).filter((check) => Boolean(check?._id || check?.id));
  if (pending.length) {
    const progress = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: unit._id }).select('passedVideoChecks').lean();
    const passed = new Set(progress?.passedVideoChecks || []);
    const missing = pending.some((check) => !passed.has(`${storageId}:${check._id || check.id}`));
    if (missing) throw httpError(403, 'Hãy trả lời hết câu hỏi trong video rồi mới tính là đã xem');
  }
  const { path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view || view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }
  if (levelParsed || parsed) {
    const targetKey = levelParsed ? levelParsed.nodeKey : parsed.nodeKey;
    const targetNode = (view.pathNodes || []).find((n) => n.key === targetKey);
    if (!targetNode || targetNode.state === 'locked') {
      throw httpError(403, 'Bài học này chưa mở');
    }
    if (levelParsed) {
      const diff = levelParsed.difficulty;
      const prog = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: unit._id })
        .select('completedSections')
        .lean();
      const completedSet = new Set(prog?.completedSections || []);
      const easyDone = isLevelConfigComplete(targetNode, 'easy', completedSet);
      const mediumDone = isLevelConfigComplete(targetNode, 'medium', completedSet);
      const diffUnlocked = view.testedOut || diff === 'easy'
        || (diff === 'medium' && easyDone)
        || (diff === 'hard' && easyDone && mediumDone);
      if (!diffUnlocked) throw httpError(403, 'Hãy hoàn thành mức độ trước rồi mới mở video này');
      const cfg = targetNode.levelConfigs?.[diff];
      const secName = levelParsed.kind === 'practice' ? 'practice' : 'video';
      if (cfg && !isSectionUnlockedForStudent(cfg, secName, completedSet, targetNode.key, diff, view.testedOut)) {
        const msg = cfg.sectionLocks?.[secName] === 'locked'
          ? 'Phần này đang được admin khóa'
          : 'Hãy hoàn thành phần trước rồi mới mở video này';
        throw httpError(403, msg);
      }
    } else if (parsed) {
      const targetLevel = (targetNode.levels || []).find((l) => l.key === parsed.stepKey);
      if (targetLevel?.state === 'locked') {
        throw httpError(403, 'Cấp độ này chưa mở');
      }
    }
  }
  const filter = { studentId: sid, unitId: unit._id };
  const addSet = { watchedVideoIds: { $each: [storageId, ...extraWatchedIds] } };
  if (extraSectionKeys.length) addSet.completedSections = { $each: extraSectionKeys };
  const update = { $addToSet: addSet, $setOnInsert: { topicId: unit.topicId } };
  try {
    await DailyPracticePathProgress.updateOne(filter, update, { upsert: true });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    await DailyPracticePathProgress.updateOne(filter, update);
  }
  learningGoalService.trackStudyActivity(sid, { videos: 1 });
  await lmsProgressService.grantActivity({
    studentId: sid,
    activity: 'video',
    sourceKey: `dp:video:${sid}:${unit._id}:${storageId}`,
    watchRatio: watchRatio !== undefined ? Number(watchRatio) : 1,
  });
  if (extraSectionKeys.length) {
    await checkAndGrantPathMilestoneXp(sid, unit);
  }
  return { unitId: String(unit._id), videoId: storageId, watched: true };
}

async function toggleSectionProgress(studentId, { unitId, nodeKey, difficulty, sectionKey, completed = true } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const cleanNodeKey = String(nodeKey || '').trim();
  const cleanDiff = String(difficulty || '').trim();
  const cleanSection = String(sectionKey || '').trim();
  if (!cleanNodeKey) throw httpError(400, 'Thiếu mã bài học');
  if (!DIFFICULTY_KEYS.includes(cleanDiff)) throw httpError(400, 'Mức độ không hợp lệ');
  if (!DEFAULT_SECTION_ORDER.includes(cleanSection)) throw httpError(400, 'Phần học không hợp lệ');

  const { path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view || view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }

  const targetNode = (view.pathNodes || []).find((n) => n.key === cleanNodeKey);
  const targetCfg = targetNode?.levelConfigs?.[cleanDiff];
  if (completed !== false && targetCfg?.sectionLocks?.[cleanSection] === 'locked') {
    throw httpError(403, 'Phần này đang được admin khóa');
  }

  const key = `${cleanNodeKey}:${cleanDiff}:${cleanSection}`;
  const filter = { studentId: sid, unitId: unit._id };
  const levelVideoSyncId = cleanSection === 'video' && targetCfg?.video?.url
    ? `${cleanNodeKey}:level:${cleanDiff}`
    : '';
  if (completed !== false) {
    const addSet = { completedSections: key };
    if (levelVideoSyncId) addSet.watchedVideoIds = levelVideoSyncId;
    const update = { $addToSet: addSet, $setOnInsert: { topicId: unit.topicId } };
    try {
      await DailyPracticePathProgress.updateOne(filter, update, { upsert: true });
    } catch (err) {
      if (err?.code !== 11000) throw err;
      await DailyPracticePathProgress.updateOne(filter, update);
    }
    const activity = SECTION_ACTIVITY_MAP[cleanSection];
    if (activity) {
      if (activity === 'video') {
        learningGoalService.trackStudyActivity(sid, { videos: 1 });
      }
      const sourceKey = activity === 'video'
        ? `dp:video:${sid}:${unit._id}:${cleanNodeKey}:level:${cleanDiff}`
        : `dp:${activity}:${sid}:${unit._id}:${cleanNodeKey}:${cleanDiff}`;
      await lmsProgressService.grantActivity({
        studentId: sid,
        activity,
        sourceKey,
        ...(activity === 'video' ? { watchRatio: 1 } : {}),
      });
    }
    await checkAndGrantPathMilestoneXp(sid, unit);
  } else {
    const pullSet = { completedSections: key };
    if (levelVideoSyncId) pullSet.watchedVideoIds = levelVideoSyncId;
    await DailyPracticePathProgress.updateOne(filter, { $pull: pullSet });
  }
  const doc = await DailyPracticePathProgress.findOne(filter).select('completedSections').lean();
  return { unitId: String(unit._id), completedSections: doc?.completedSections || [] };
}

/** Ghi kết quả một lượt lộ trình đã hoàn thành; trả trạng thái mới + bước kế tiếp. */
async function recordPathResult(session) {
  const unit = await DailyPracticeUnit.findById(session.unitId).lean();
  if (!unit || !STEP_KEYS.includes(session.step)) return null;
  const total = session.questionIds?.length || 0;
  const scorePercent = total ? Math.round(((session.correctCount || 0) / total) * 100) : 0;
  const required = passPercent(session.step, { testOut: session.testOut });
  const passed = scorePercent >= required;
  const studentId = session.studentId;
  const nodeKey = String(session.pathNodeKey || 'study').trim();

  if (session.review === true) {
    const { path } = await topicPathForUnit(studentId, unit);
    const after = path.units.find((item) => item.id === String(unit._id));
    const position = path.units.findIndex((item) => item.id === String(unit._id));
    const following = position >= 0 ? path.units[position + 1] : null;
    const pathNode = (after?.pathNodes || []).find((item) => item.key === nodeKey);
    return {
      unitId: String(unit._id),
      unitTitle: unit.title,
      pathNodeKey: nodeKey,
      pathNodeLabel: pathNode?.label || nodeKey,
      step: session.step,
      stepLabel: stepMeta(session.step).label,
      testOut: false,
      passed,
      scorePercent,
      passPercent: required,
      unitCompleted: after?.state === 'completed',
      unlockedUnit: null,
      topicCompleted: path.units.length > 0 && path.units.every((item) => item.state === 'completed'),
      next: path.next,
      review: true,
    };
  }

  if (passed) {
    if (session.testOut) {
      const { path } = await topicPathForUnit(studentId, unit);
      const target = path.units.findIndex((item) => item.id === String(unit._id));
      for (const item of path.units.slice(0, target + 1)) {
        if (item.state === 'completed') continue;
        const rawUnit = await DailyPracticeUnit.findById(item.id).lean();
        const nodes = normalizePathNodes(rawUnit || {});
        const allSteps = nodes.flatMap((node) => PATH_STEP_KEYS.map((level) => progressStepKey(node.key, level)));
        await markSteps(
          studentId,
          unit.topicId,
          new mongoose.Types.ObjectId(item.id),
          allSteps,
          { complete: true, testedOut: true },
        );
      }
    } else {
      const unitComplete = isFinalUnitLevel(unit, nodeKey, session.step);
      await markSteps(studentId, unit.topicId, unit._id, [progressStepKey(nodeKey, session.step)], { complete: unitComplete });
      const diff = STEP_DIFFICULTY_MAP[session.step];
      if (diff) {
        await DailyPracticePathProgress.updateOne(
          { studentId, unitId: unit._id },
          { $addToSet: { completedSections: `${nodeKey}:${diff}:practice` }, $setOnInsert: { topicId: unit.topicId } },
          { upsert: true },
        ).catch(() => {});
      }
    }
    const diff = STEP_DIFFICULTY_MAP[session.step] || session.step;
    if (session.testOut) {
      await lmsProgressService.grantExam(studentId, `dp-testout:${unit._id}`, scorePercent);
    } else {
      await lmsProgressService.grantActivity({
        studentId,
        activity: 'practice',
        sourceKey: `dp:practice:${studentId}:${unit._id}:${nodeKey}:${diff}`,
      });
      if (scorePercent >= 80) {
        await lmsProgressService.grantExam(studentId, `dp-step:${unit._id}:${nodeKey}:${diff}`, scorePercent);
      }
    }
  }

  const { path } = await topicPathForUnit(studentId, unit);
  const after = path.units.find((item) => item.id === String(unit._id));
  const position = path.units.findIndex((item) => item.id === String(unit._id));
  const following = position >= 0 ? path.units[position + 1] : null;
  const pathNode = (after?.pathNodes || []).find((item) => item.key === nodeKey);
  const topicCompleted = path.units.length > 0 && path.units.every((item) => item.state === 'completed');
  if (passed && topicCompleted) {
    await checkAndGrantPathMilestoneXp(studentId, unit, { precomputedTopicCompleted: true });
  }
  return {
    unitId: String(unit._id),
    unitTitle: unit.title,
    pathNodeKey: nodeKey,
    pathNodeLabel: pathNode?.label || nodeKey,
    step: session.step,
    stepLabel: stepMeta(session.step).label,
    testOut: Boolean(session.testOut),
    passed,
    scorePercent,
    passPercent: required,
    unitCompleted: after?.state === 'completed',
    unlockedUnit: passed && after?.state === 'completed' && following && following.state !== 'locked'
      ? { id: following.id, title: following.title, index: following.index }
      : null,
    topicCompleted,
    next: path.next,
  };
}

async function submitNodeExercise(studentId, { unitId, nodeKey, exerciseId, answer } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const { path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view || view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }
  const cleanNodeKey = String(nodeKey || '').trim();
  const nodeView = (view.pathNodes || []).find((n) => n.key === cleanNodeKey);
  if (!nodeView || nodeView.state === 'locked') {
    throw httpError(403, 'Bài học này chưa mở');
  }
  const rawNode = normalizePathNodes(unit).find((n) => String(n.key) === cleanNodeKey);
  const rawEx = (rawNode?.exercises || []).find((ex) => String(ex._id || ex.id) === String(exerciseId || ''));
  if (!rawEx) throw httpError(404, 'Không tìm thấy đề bài tập');

  const resolvedExId = String(rawEx._id || rawEx.id);
  const progressKey = `${cleanNodeKey}:${resolvedExId}`;
  const existingProg = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: unit._id })
    .select('passedExercises skippedExercises testedOut')
    .lean();
  const prevPassed = Array.isArray(existingProg?.passedExercises) ? existingProg.passedExercises : [];
  const prevSkipped = Array.isArray(existingProg?.skippedExercises) ? existingProg.skippedExercises : [];
  const alreadyPassed = prevPassed.includes(progressKey);

  const graded = await gradeExerciseSubmission(rawEx, answer);
  let gainedXp = 0;
  let passedExercises = prevPassed;
  let skippedExercises = prevSkipped;
  const { adjustProfileXp, getProfile } = require('./dailyPracticeService');

  if (graded.correct) {
    const upd = await DailyPracticePathProgress.findOneAndUpdate(
      { studentId: sid, unitId: unit._id },
      {
        $addToSet: { passedExercises: progressKey },
        $pull: { skippedExercises: progressKey },
        $setOnInsert: { topicId: unit.topicId },
      },
      { upsert: true, returnDocument: 'after' },
    ).lean();
    passedExercises = Array.isArray(upd?.passedExercises) ? upd.passedExercises : prevPassed;
    skippedExercises = Array.isArray(upd?.skippedExercises) ? upd.skippedExercises : prevSkipped;
    const isReview = alreadyPassed || Boolean(existingProg?.testedOut) || view.state === 'completed';
    const reward = isReview ? 0 : Math.max(0, Math.min(50, Math.round(Number(rawEx.xpReward) || 10)));
    if (reward > 0) {
      gainedXp = reward;
      await adjustProfileXp(sid, reward, { source: 'reward' });
    }
    if (!alreadyPassed) {
      learningGoalService.trackStudyActivity(sid, { questions: 1 });
      await lmsProgressService.grantActivity({
        studentId: sid,
        activity: 'assignment',
        sourceKey: `dp:exercise:${sid}:${unit._id}:${cleanNodeKey}:${resolvedExId}`,
      });
    }
    await checkAndGrantPathMilestoneXp(sid, unit);
  }

  const profile = await getProfile(sid);
  return {
    correct: graded.correct,
    status: graded.status,
    score: graded.score,
    feedback: graded.feedback,
    matchedBy: graded.matchedBy,
    alreadyPassed,
    xpDelta: gainedXp,
    gainedXp,
    hint: graded.correct ? '' : String(rawEx.hint || '').trim(),
    explanation: graded.correct ? String(rawEx.explanation || '').trim() : '',
    passedExercises,
    skippedExercises,
    profileXp: rules.clampXp(profile?.xpTotal),
    studyXpTotal: rules.clampXp(profile?.studyXpTotal),
    purchasedXp: rules.clampXp(profile?.purchasedXp),
    dailyXp: rules.clampXp(profile?.dailyXp),
  };
}

async function getNodeExerciseHint(studentId, { unitId, nodeKey, exerciseId } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const { path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view || view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }
  const cleanNodeKey = String(nodeKey || '').trim();
  const nodeView = (view.pathNodes || []).find((n) => n.key === cleanNodeKey);
  if (!nodeView || nodeView.state === 'locked') {
    throw httpError(403, 'Bài học này chưa mở');
  }
  const rawNode = normalizePathNodes(unit).find((n) => String(n.key) === cleanNodeKey);
  const rawEx = (rawNode?.exercises || []).find((ex) => String(ex._id || ex.id) === String(exerciseId || ''));
  if (!rawEx) throw httpError(404, 'Không tìm thấy đề bài tập');

  return {
    exerciseId: String(rawEx._id || rawEx.id),
    hint: buildExerciseHint(rawEx),
  };
}

async function skipNodeExercisesForStage(studentId, { unitId, nodeKey } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const unit = await DailyPracticeUnit.findOne({ _id: requireId(unitId, 'Chặng'), active: true }).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy chặng');
  const { path } = await topicPathForUnit(sid, unit);
  const view = path.units.find((item) => item.id === String(unit._id));
  if (!view || view.state === 'locked') {
    throw httpError(403, unitLockedErrorMessage(view));
  }
  const cleanNodeKey = String(nodeKey || '').trim();
  const nodeView = (view.pathNodes || []).find((n) => n.key === cleanNodeKey);
  if (!nodeView || nodeView.state === 'locked') {
    throw httpError(403, 'Bài học này chưa mở');
  }
  const rawNode = normalizePathNodes(unit).find((n) => String(n.key) === cleanNodeKey);
  if (!rawNode) throw httpError(404, 'Không tìm thấy bài học');

  const existingProg = await DailyPracticePathProgress.findOne({ studentId: sid, unitId: unit._id })
    .select('passedExercises skippedExercises completedSections')
    .lean();
  const passedSet = new Set(existingProg?.passedExercises || []);
  const toSkip = (rawNode.exercises || [])
    .map((ex) => String(ex._id || ex.id || ''))
    .filter(Boolean)
    .map((eid) => `${cleanNodeKey}:${eid}`)
    .filter((key) => !passedSet.has(key));

  const sectionsToMark = [];
  if (hasConfiguredLevelContent(rawNode)) {
    for (const diff of DIFFICULTY_KEYS) {
      const cfg = rawNode.levelConfigs?.[diff];
      if (!hasSingleLevelContent(cfg)) continue;
      for (const secKey of DEFAULT_SECTION_ORDER) {
        if (secKey === 'video' && cfg?.video?.url) continue;
        sectionsToMark.push(`${cleanNodeKey}:${diff}:${secKey}`);
      }
    }
  }

  const updateOps = { $setOnInsert: { topicId: unit.topicId } };
  const addToSet = {};
  if (toSkip.length) addToSet.skippedExercises = { $each: toSkip };
  if (sectionsToMark.length) addToSet.completedSections = { $each: sectionsToMark };
  if (Object.keys(addToSet).length) updateOps.$addToSet = addToSet;

  const upd = await DailyPracticePathProgress.findOneAndUpdate(
    { studentId: sid, unitId: unit._id },
    updateOps,
    { upsert: true, returnDocument: 'after' },
  ).lean();

  return {
    unitId: String(unit._id),
    nodeKey: cleanNodeKey,
    passedExercises: Array.isArray(upd?.passedExercises) ? upd.passedExercises : [],
    skippedExercises: Array.isArray(upd?.skippedExercises) ? upd.skippedExercises : [],
    completedSections: Array.isArray(upd?.completedSections) ? upd.completedSections : [],
    skippedCount: toSkip.length,
  };
}

async function testGradeExercise({ exercise = {}, answer = '' } = {}) {
  const [validated] = exercisesInput([exercise], 'Thử chấm');
  return gradeExerciseSubmission(validated, answer);
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function toAssessmentItem(q, { topicName, unitTitle, multiSubject }) {
  const id = String(q._id);
  const topicId = String(q.topicId || '');
  const skill = multiSubject
    ? (topicName || 'Kiến thức đã học')
    : (unitTitle || topicName || 'Kiến thức tổng hợp');
  const tip = String(q.explanation || q.hint || '').trim();

  if (q.type === 'mcq') {
    const options = Array.isArray(q.options) ? q.options.map((o) => String(o || '').trim()).filter(Boolean) : [];
    const ans = Number(q.correctIndex);
    if (options.length < 2 || !Number.isInteger(ans) || ans < 0 || ans >= options.length) return null;
    return {
      id,
      topicId,
      topicName,
      unitTitle,
      skill,
      difficulty: q.difficulty || 'medium',
      question: String(q.prompt || '').trim(),
      options,
      answer: ans,
      tip,
      priority: 1,
    };
  }

  if (q.type === 'truefalse') {
    return {
      id,
      topicId,
      topicName,
      unitTitle,
      skill,
      difficulty: q.difficulty || 'medium',
      question: String(q.prompt || '').trim(),
      options: ['Đúng', 'Sai'],
      answer: q.answerBool === true ? 0 : 1,
      tip,
      priority: 1,
    };
  }

  if (q.type === 'fill') {
    const rawText = String(q.text || '').trim();
    const matches = [...rawText.matchAll(/\{\{([^}]+)\}\}/g)];
    if (matches.length !== 1) return null;
    const correctVal = String(matches[0][1] || '').trim();
    if (!correctVal) return null;
    const distractors = (Array.isArray(q.distractors) ? q.distractors : [])
      .map((d) => String(d || '').trim())
      .filter((d) => d && d.toLowerCase() !== correctVal.toLowerCase());
    const uniqueDistractors = [...new Set(distractors)].slice(0, 3);
    if (uniqueDistractors.length < 1) return null;
    const options = shuffleArray([correctVal, ...uniqueDistractors]);
    const promptPrefix = String(q.prompt || '').trim();
    const blankSentence = rawText.replace(/\{\{[^}]+\}\}/g, '_____');
    const questionText = promptPrefix && !blankSentence.toLowerCase().includes(promptPrefix.toLowerCase())
      ? `${promptPrefix}: ${blankSentence}`
      : blankSentence;
    return {
      id,
      topicId,
      topicName,
      unitTitle,
      skill,
      difficulty: q.difficulty || 'medium',
      question: questionText,
      options,
      answer: options.indexOf(correctVal),
      tip,
      priority: 2,
    };
  }

  return null;
}

function pickBalancedQuestions(pool, targetCount) {
  const bySkill = new Map();
  for (const item of shuffleArray(pool)) {
    const key = item.skill || 'general';
    if (!bySkill.has(key)) bySkill.set(key, []);
    bySkill.get(key).push(item);
  }
  const buckets = shuffleArray([...bySkill.values()]);
  const picked = [];
  const usedIds = new Set();

  let progressed = true;
  while (picked.length < targetCount && progressed) {
    progressed = false;
    for (const bucket of buckets) {
      while (bucket.length && usedIds.has(bucket[0].id)) bucket.shift();
      if (bucket.length && picked.length < targetCount) {
        const next = bucket.shift();
        usedIds.add(next.id);
        picked.push(next);
        progressed = true;
      }
    }
  }
  return picked;
}

/**
 * Tạo bộ câu hỏi Đánh giá kiến thức từ đúng các môn học mà học viên đã đăng ký và đã hoàn thành.
 */
async function buildKnowledgeAssessmentQuiz(studentId, { topicIds = [], count = 10 } = {}) {
  const pathData = await getPath(studentId);
  const completedSubjects = getCompletedRegisteredSubjects(pathData?.topics || []);
  if (!completedSubjects.length) {
    throw httpError(403, 'Bạn cần đăng ký và hoàn thành ít nhất 1 môn học để mở bài đánh giá kiến thức.');
  }

  const completedById = new Map(completedSubjects.map((s) => [s.id, s]));
  const requestedIds = [...new Set(
    (Array.isArray(topicIds) ? topicIds : [topicIds])
      .map((id) => String(id || '').trim())
      .filter(Boolean),
  )];

  const selectedSubjects = requestedIds.length
    ? requestedIds.map((id) => completedById.get(id)).filter(Boolean)
    : [completedSubjects[0]];

  if (!selectedSubjects.length) {
    throw httpError(403, 'Chỉ có thể đánh giá kiến thức ở những môn học bạn đã đăng ký và hoàn thành.');
  }

  const targetCount = Math.min(15, Math.max(5, Math.floor(Number(count) || 10)));
  const selectedObjectIds = selectedSubjects
    .map((s) => s.id)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const topicNameById = new Map(selectedSubjects.map((s) => [s.id, s.name]));
  const unitTitleById = new Map();
  for (const subj of selectedSubjects) {
    for (const u of subj.units || []) {
      if (u.id && u.title) unitTitleById.set(u.id, u.title);
    }
  }

  const rawQuestions = await DailyPracticeQuestion.find({
    topicId: { $in: selectedObjectIds },
    status: 'published',
    type: { $in: ['mcq', 'truefalse', 'fill'] },
  })
    .select('_id topicId unitId difficulty type prompt explanation hint options correctIndex answerBool text distractors')
    .lean();

  const multiSubject = selectedSubjects.length > 1;
  const primaryPool = [];
  const secondaryPool = [];

  for (const q of rawQuestions) {
    const item = toAssessmentItem(q, {
      topicName: topicNameById.get(String(q.topicId || '')) || 'Môn đã học',
      unitTitle: unitTitleById.get(String(q.unitId || '')) || '',
      multiSubject,
    });
    if (!item || !item.question) continue;
    if (item.priority === 1) primaryPool.push(item);
    else secondaryPool.push(item);
  }

  let selectedQuestions = pickBalancedQuestions(primaryPool, targetCount);
  if (selectedQuestions.length < targetCount && secondaryPool.length > 0) {
    const need = targetCount - selectedQuestions.length;
    const extra = pickBalancedQuestions(secondaryPool, need);
    selectedQuestions = [...selectedQuestions, ...extra];
  }

  if (!selectedQuestions.length) {
    throw httpError(400, 'Môn học đã chọn hiện chưa có đủ câu hỏi trắc nghiệm để tạo bài đánh giá.');
  }

  return {
    completedSubjects: completedSubjects.map(({ id, name, icon, color, completedUnits, totalUnits }) => ({
      id,
      name,
      icon,
      color,
      completedUnits,
      totalUnits,
    })),
    selectedSubjects: selectedSubjects.map(({ id, name, icon, color, completedUnits, totalUnits }) => ({
      id,
      name,
      icon,
      color,
      completedUnits,
      totalUnits,
    })),
    questions: selectedQuestions.map(({ priority: _p, ...rest }) => rest),
  };
}

module.exports = {
  STEPS,
  DEFAULT_PATH_NODES,
  STEP_PASS_PERCENT,
  CHECKPOINT_PASS_PERCENT,
  MIN_UNIT_QUESTIONS,
  ensureDefaultUnit,
  invalidateCurriculumPathCache,
  listUnits,
  unitInput,
  createUnit,
  updateUnit,
  reorderUnits,
  deleteUnit,
  assignUnassigned,
  resolveQuestionUnit,
  computeUnits,
  normalizeTopicUnlockMode,
  isTopicSequentiallyLocked,
  hasTestOutAccess,
  loadFullAccessTopicIds,
  getPath,
  setActivePathTopic,
  buildKnowledgeAssessmentQuiz,
  preparePathSession,
  recordPathResult,
  markVideoWatched,
  toggleSectionProgress,
  submitNodeExercise,
  getNodeExerciseHint,
  skipNodeExercisesForStage,
  testGradeExercise,
  answerVideoCheck,
  buyVideoHint,
  skipVideoCheck,
  unitVideos,
  claimUnitChest,
  enrichCompletedVideoChecks,
  buildVideoCheckReviewMeta,
  pathNodesInput,
  mapPathNodesRaw,
  mapExercises,
};
