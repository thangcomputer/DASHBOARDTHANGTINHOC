'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const LessonSubject = require('../models/LessonSubject');
const LessonUnit = require('../models/LessonUnit');
const LessonItem = require('../models/LessonItem');
const LessonUnitProgress = require('../models/LessonUnitProgress');
const LessonAnswer = require('../models/LessonAnswer');
const StudyResumePoint = require('../models/StudyResumePoint');
const Student = require('../models/Student');
const Course = require('../models/Course');
const { effectiveCoursePrice } = require('../utils/coursePricing');
const SystemSettings = require('../models/SystemSettings');
const {
  getMergedExamCatalog,
  normalizeCustomList,
  resolveExamSubjectsForCourse,
} = require('./examSubjectCatalog');
const { isAiConfigured, chatCompletion } = require('./ai/llmClient');
const logger = require('../config/logger');
const rules = require('./lessonPracticeRules');
const learningGoalService = require('./learningGoalService');
const lmsProgressService = require('./lmsProgressService');

function isPreviewUnit(unit) {
  return unit?.isPreviewAllowed === true;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function isId(value) {
  return mongoose.Types.ObjectId.isValid(String(value || ''));
}

function isGiaSuTinHoc24hStudentDoc(student) {
  return Boolean(student && (student.accountType === 'dewskill' || student.freePortal === true));
}

async function assertCenterStudent(studentId) {
  if (!isId(studentId)) throw httpError(400, 'Học viên không hợp lệ');
  const student = await Student.findById(studentId)
    .select('accountType freePortal course courseId enrollments')
    .lean();
  if (!student) throw httpError(404, 'Không tìm thấy học viên');
  if (isGiaSuTinHoc24hStudentDoc(student)) {
    throw httpError(403, 'Chức năng Luyện tập tự do chỉ dành cho học viên Trung tâm');
  }
  return student;
}

function mapSubject(doc, extra = {}) {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    examSubjectId: doc.examSubjectId || '',
    summary: doc.summary || '',
    icon: doc.icon || 'book',
    color: doc.color || 'green',
    unlockMode: doc.unlockMode || 'open',
    sortOrder: doc.sortOrder || 0,
    isActive: doc.isActive !== false,
    ...extra,
  };
}

function safeHttpUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('/uploads/') || raw.startsWith('uploads/')) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' || url.protocol === 'http:') return raw.slice(0, 2000);
  } catch { /* not a url */ }
  return null;
}

function normalizeExerciseFiles(files, fallbackPrefix = 'Tài liệu') {
  if (!Array.isArray(files)) return [];
  const usedIds = new Set();
  return files.slice(0, 50).flatMap((item, index) => {
    const rawUrl = String(item?.url || '').trim();
    if (!rawUrl) return [];
    const url = safeHttpUrl(rawUrl);
    if (url == null) {
      throw httpError(400, `Link ${fallbackPrefix.toLowerCase()} ${index + 1} cần là địa chỉ http hoặc https`);
    }
    const baseId = String(item?.id || crypto.randomUUID()).slice(0, 100);
    const id = usedIds.has(baseId) ? `${baseId}-${index}` : baseId;
    usedIds.add(id);
    return [{
      id,
      name: String(item?.name || '').trim().slice(0, 240) || `${fallbackPrefix} ${index + 1}`,
      url,
      size: Math.max(0, Number(item?.size) || 0),
    }];
  });
}

function normalizeExercises(exercises) {
  if (!Array.isArray(exercises)) return [];
  const usedIds = new Set();
  return exercises.slice(0, 100).flatMap((item, index) => {
    const title = String(item?.title || '').trim().slice(0, 200);
    const description = String(item?.description || '').trim().slice(0, 4000);
    const sampleFiles = normalizeExerciseFiles(item?.sampleFiles, 'File mẫu');
    const workFiles = normalizeExerciseFiles(item?.workFiles, 'File làm');
    if (!title && !description && !sampleFiles.length && !workFiles.length) return [];
    const baseId = String(item?.id || crypto.randomUUID()).slice(0, 100);
    if (usedIds.has(baseId)) throw httpError(400, 'Mỗi bài tập cần có mã riêng');
    usedIds.add(baseId);
    return [{
      id: baseId,
      title: title || `Bài tập ${index + 1}`,
      description,
      sampleFiles,
      workFiles,
    }];
  });
}

function mapExerciseFiles(files, fallbackPrefix) {
  return (Array.isArray(files) ? files : []).map((file, index) => ({
    id: String(file?.id || `${fallbackPrefix}-${index + 1}`),
    name: String(file?.name || `${fallbackPrefix} ${index + 1}`),
    url: String(file?.url || ''),
    size: Math.max(0, Number(file?.size) || 0),
  }));
}

function mapUnit(doc, extra = {}) {
  const videos = Array.isArray(doc.videos) && doc.videos.length
    ? doc.videos
    : (String(doc.videoUrl || '').trim() ? [{ id: 'legacy-video', title: 'Video 1', url: doc.videoUrl }] : []);
  const contents = Array.isArray(doc.contents) && doc.contents.length
    ? doc.contents
    : (String(doc.note || '').trim() ? [{ id: 'legacy-note', title: 'Nội dung 1', content: doc.note }] : []);
  const exercises = Array.isArray(doc.exercises) ? doc.exercises : [];
  return {
    id: String(doc._id),
    subjectId: String(doc.subjectId),
    title: doc.title,
    videoUrl: doc.videoUrl || '',
    note: doc.note || '',
    videos: videos.map((item, index) => ({
      id: String(item.id || `video-${index + 1}`),
      title: String(item.title || `Video ${index + 1}`),
      url: String(item.url || ''),
      antiSeek: typeof item.antiSeek === 'boolean' ? item.antiSeek : doc.antiSeek !== false,
    })),
    contents: contents.map((item, index) => ({
      id: String(item.id || `note-${index + 1}`),
      title: String(item.title || `Nội dung ${index + 1}`),
      content: String(item.content || ''),
    })),
    exercises: exercises.map((item, index) => ({
      id: String(item.id || `exercise-${index + 1}`),
      title: String(item.title || `Bài tập ${index + 1}`),
      description: String(item.description || ''),
      sampleFiles: mapExerciseFiles(item.sampleFiles, 'File mẫu'),
      workFiles: mapExerciseFiles(item.workFiles, 'File làm'),
    })),
    contentOrder: Array.isArray(doc.contentOrder) ? doc.contentOrder.map(String) : [],
    antiSeek: doc.antiSeek !== false,
    isPreviewAllowed: doc.isPreviewAllowed === true,
    timeLimitSec: rules.clampTimeLimit(doc.timeLimitSec),
    practiceTimeLimits: Array.isArray(doc.practiceTimeLimits)
      ? doc.practiceTimeLimits.map((entry) => ({
        groupId: String(entry.groupId || ''),
        timeLimitSec: rules.clampTimeLimit(entry.timeLimitSec),
      })).filter((entry) => entry.groupId)
      : [],
    sortOrder: doc.sortOrder || 0,
    isActive: doc.isActive !== false,
    ...extra,
  };
}

function mapItemAdmin(doc) {
  return {
    id: String(doc._id),
    unitId: String(doc.unitId),
    subjectId: String(doc.subjectId),
    practiceGroupId: String(doc.practiceGroupId || ''),
    videoId: String(doc.videoId || ''),
    type: doc.type,
    sortOrder: doc.sortOrder || 0,
    prompt: doc.prompt || '',
    imageUrl: doc.imageUrl || '',
    imageName: doc.imageName || '',
    caption: doc.caption || '',
    region: doc.region || null,
    options: doc.options || [],
    correctOptionId: doc.correctOptionId || '',
    correctOptionIds: doc.correctOptionIds || [],
    pairs: doc.pairs || [],
    groups: doc.groups || [],
    rubric: doc.rubric || '',
    modelAnswer: doc.modelAnswer || '',
    hint: doc.hint || '',
    explanation: doc.explanation || '',
    timeLimitSec: rules.clampTimeLimit(doc.timeLimitSec),
    checkpointSec: rules.clampCheckpointSec(doc.checkpointSec),
  };
}

function catalogLabel(entry) {
  return entry.label;
}

const DEFAULT_CENTER_SUBJECTS = [
  {
    name: 'Windows cơ bản',
    slug: 'windows-co-ban',
    icon: 'monitor',
    color: 'blue',
    summary: 'Thao tác máy tính, quản lý tệp và thư mục',
  },
  {
    name: 'Microsoft Word',
    slug: 'microsoft-word',
    icon: 'file-text',
    color: 'sky',
    summary: 'Soạn thảo, căn chỉnh và trình bày văn bản',
  },
  {
    name: 'Microsoft Excel',
    slug: 'microsoft-excel',
    icon: 'sheet',
    color: 'green',
    summary: 'Bảng tính, công thức, hàm và biểu đồ',
  },
  {
    name: 'PowerPoint',
    slug: 'powerpoint',
    icon: 'presentation',
    color: 'orange',
    summary: 'Thiết kế slide thuyết trình chuyên nghiệp',
  },
  {
    name: 'Phím tắt văn phòng',
    slug: 'phim-tat-van-phong',
    icon: 'keyboard',
    color: 'purple',
    summary: 'Tổng hợp phím tắt tăng tốc làm việc',
  },
  {
    name: 'Internet & An toàn thông tin',
    slug: 'internet-an-toan-thong-tin',
    icon: 'shield',
    color: 'teal',
    summary: 'Tra cứu thông tin, email và bảo mật trực tuyến',
  },
];

async function uniqueSubjectSlug(name) {
  const base = rules.normalizeSubjectKey(name) || 'mon-hoc';
  let slug = base;
  let suffix = 2;
  // Ensure slug uniqueness across LessonSubject documents
  while (await LessonSubject.exists({ slug })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

async function aggregateSubjectCounts(subjectIds, activeOnly = false) {
  const unitCount = new Map();
  const videoCount = new Map();
  const contentCount = new Map();
  const questionCount = new Map();
  if (!Array.isArray(subjectIds) || !subjectIds.length) {
    return { unitCount, videoCount, contentCount, questionCount };
  }
  const unitFilter = { subjectId: { $in: subjectIds } };
  if (activeOnly) unitFilter.isActive = { $ne: false };
  const [units, items] = await Promise.all([
    LessonUnit.find(unitFilter).select('_id subjectId videos videoUrl contents note').lean(),
    LessonItem.find({ subjectId: { $in: subjectIds } }).select('subjectId unitId type').lean(),
  ]);
  const activeUnitIds = new Set();
  units.forEach((u) => {
    const sid = String(u.subjectId);
    activeUnitIds.add(String(u._id));
    unitCount.set(sid, (unitCount.get(sid) || 0) + 1);
    videoCount.set(sid, (videoCount.get(sid) || 0) + rules.unitVideos(u).length);
    contentCount.set(sid, (contentCount.get(sid) || 0) + rules.unitContents(u).length);
  });
  items.forEach((item) => {
    if (!rules.isQuestionType(item.type)) return;
    if (activeOnly && !activeUnitIds.has(String(item.unitId))) return;
    const sid = String(item.subjectId);
    questionCount.set(sid, (questionCount.get(sid) || 0) + 1);
  });
  return { unitCount, videoCount, contentCount, questionCount };
}

async function createSubject(body) {
  const name = String(body?.name || '').trim();
  if (!name) throw httpError(400, 'Tên môn học không được để trống');
  const slug = await uniqueSubjectSlug(name);
  let sortOrder = body?.sortOrder != null ? Number(body.sortOrder) : null;
  if (!Number.isFinite(sortOrder)) {
    const last = await LessonSubject.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean();
    sortOrder = (last?.sortOrder || 0) + 1;
  }
  const doc = await LessonSubject.create({
    name,
    slug,
    examSubjectId: String(body?.examSubjectId || '').trim(),
    summary: String(body?.summary || '').trim().slice(0, 300),
    icon: String(body?.icon || 'book').trim() || 'book',
    color: String(body?.color || 'green').trim() || 'green',
    unlockMode: 'open',
    sortOrder,
    isActive: body?.isActive !== false,
  });
  const createDefaultUnit = body?.createDefaultUnit !== false;
  if (createDefaultUnit) {
    await LessonUnit.create({
      subjectId: doc._id,
      title: 'Tổng hợp',
      sortOrder: 1,
      antiSeek: false,
      isPreviewAllowed: true,
      isActive: true,
    });
  }
  return mapSubject(doc, {
    unitCount: createDefaultUnit ? 1 : 0,
    videoCount: 0,
    contentCount: 0,
    questionCount: 0,
  });
}

function defaultVisualForSubject(idOrName) {
  const key = rules.normalizeSubjectKey(idOrName);
  if (key.includes('word') || key.includes('van-ban')) return { icon: 'file-text', color: 'sky' };
  if (key.includes('excel') || key.includes('bang-tinh') || key.includes('tinh-toan')) return { icon: 'sheet', color: 'green' };
  if (key.includes('powerpoint') || key.includes('trinh-chieu')) return { icon: 'presentation', color: 'orange' };
  if (key.includes('windows') || key.includes('may-tinh') || key.includes('tin-hoc-co-ban')) return { icon: 'monitor', color: 'blue' };
  if (key.includes('phim-tat') || key.includes('go-phim')) return { icon: 'keyboard', color: 'purple' };
  if (key.includes('internet') || key.includes('an-toan') || key.includes('bao-mat')) return { icon: 'shield', color: 'teal' };
  if (key.includes('photoshop') || key.includes('do-hoa') || key.includes('anh')) return { icon: 'image', color: 'pink' };
  if (key.includes('code') || key.includes('python') || key.includes('lap-trinh')) return { icon: 'code', color: 'purple' };
  return { icon: 'book', color: 'green' };
}

/**
 * Đồng bộ danh sách môn Luyện tập tự do từ các môn Admin đã tạo trong Quản lý Khóa học
 * (`examSubjectsCustomRaw` + `Course.examSubjects`). Không tạo bài học rỗng mặc định.
 */
async function syncCourseSubjectsToLessonSubjects() {
  const [settings, courses] = await Promise.all([
    SystemSettings.findOne().select('examSubjectsCustomRaw').lean(),
    Course.find({ deletedAt: null }).select('name examSubjects status').sort({ createdAt: 1 }).lean(),
  ]);
  const customEntries = normalizeCustomList(settings?.examSubjectsCustomRaw);
  const catalogEntries = getMergedExamCatalog(settings?.examSubjectsCustomRaw);
  const catalogById = new Map(catalogEntries.map((entry) => [entry.id, entry]));

  const orderedCatalogEntries = [];
  const seenIds = new Set();
  customEntries.forEach((entry) => {
    if (!entry?.id || seenIds.has(entry.id)) return;
    seenIds.add(entry.id);
    orderedCatalogEntries.push(entry);
  });

  const courseMapBySubjectId = new Map();
  courses.forEach((course) => {
    const subjectIds = resolveExamSubjectsForCourse(course, settings?.examSubjectsCustomRaw);
    subjectIds.forEach((sid) => {
      const normalizedId = rules.normalizeSubjectKey(sid);
      if (!normalizedId) return;
      if (!courseMapBySubjectId.has(normalizedId)) {
        courseMapBySubjectId.set(normalizedId, []);
      }
      courseMapBySubjectId.get(normalizedId).push({
        id: String(course._id),
        name: course.name,
        status: course.status || 'published',
      });
      if (!seenIds.has(normalizedId) && catalogById.has(normalizedId)) {
        seenIds.add(normalizedId);
        orderedCatalogEntries.push(catalogById.get(normalizedId));
      }
    });
  });

  if (orderedCatalogEntries.length) {
    const existingDocs = await LessonSubject.find({}).lean();
    for (let idx = 0; idx < orderedCatalogEntries.length; idx += 1) {
      const entry = orderedCatalogEntries[idx];
      const match = existingDocs.find((doc) => rules.normalizeSubjectKey(doc.examSubjectId) === entry.id)
        || existingDocs.find((doc) => !doc.examSubjectId && rules.normalizeSubjectKey(doc.slug) === entry.id);
      if (match) {
        const patch = {};
        if (match.examSubjectId !== entry.id) patch.examSubjectId = entry.id;
        if (match.name !== entry.label) patch.name = entry.label;
        if (Object.keys(patch).length) {
          await LessonSubject.updateOne({ _id: match._id }, { $set: patch });
        }
      } else {
        const visual = defaultVisualForSubject(entry.id || entry.label);
        const slug = await uniqueSubjectSlug(entry.id || entry.label);
        try {
          const created = await LessonSubject.create({
            name: entry.label,
            slug,
            examSubjectId: entry.id,
            summary: '',
            icon: visual.icon,
            color: visual.color,
            unlockMode: 'open',
            sortOrder: idx + 1,
            isActive: true,
          });
          existingDocs.push(created.toObject());
        } catch (err) {
          if (err?.code !== 11000) throw err;
        }
      }
    }
  }

  return {
    allowedExamIds: new Set(orderedCatalogEntries.map((entry) => entry.id)),
    orderedIds: orderedCatalogEntries.map((entry) => entry.id),
    courseMapBySubjectId,
  };
}

async function listSubjectsAdmin() {
  const { allowedExamIds, orderedIds, courseMapBySubjectId } = await syncCourseSubjectsToLessonSubjects();
  const rows = await LessonSubject.find({
    $or: [
      ...(allowedExamIds.size ? [{ examSubjectId: { $in: [...allowedExamIds] } }] : []),
      { examSubjectId: { $in: ['', null] } },
    ],
  })
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();
  if (!rows.length) return [];
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
  rows.sort((a, b) => {
    const d = (a.sortOrder || 0) - (b.sortOrder || 0);
    if (d !== 0) return d;
    return (orderMap.get(a.examSubjectId) ?? 999) - (orderMap.get(b.examSubjectId) ?? 999);
  });
  const counts = await aggregateSubjectCounts(rows.map((r) => r._id), false);
  return rows.map((row) => {
    const id = String(row._id);
    return mapSubject(row, {
      courses: courseMapBySubjectId.get(row.examSubjectId) || [],
      unitCount: counts.unitCount.get(id) || 0,
      videoCount: counts.videoCount.get(id) || 0,
      contentCount: counts.contentCount.get(id) || 0,
      questionCount: counts.questionCount.get(id) || 0,
    });
  });
}

async function listCoursesForAdmin() {
  const [settings, courses] = await Promise.all([
    SystemSettings.findOne().select('examSubjectsCustomRaw').lean(),
    Course.find({ status: 'published', deletedAt: null })
      .select('name examSubjects')
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  return courses.map((course) => ({
    id: String(course._id),
    name: course.name,
    examSubjects: rules.normalizeCourseExamSubjectIds(
      resolveExamSubjectsForCourse(course, settings?.examSubjectsCustomRaw),
    ),
  }));
}

async function updateSubject(id, body) {
  if (!isId(id)) throw httpError(400, 'Môn không hợp lệ');
  const doc = await LessonSubject.findById(id);
  if (!doc) throw httpError(404, 'Không tìm thấy môn');
  if (body.name != null && !doc.examSubjectId) {
    const name = String(body.name).trim();
    if (!name) throw httpError(400, 'Tên môn không được để trống');
    doc.name = name;
  }
  if (body.summary != null) doc.summary = String(body.summary).trim().slice(0, 300);
  if (body.icon != null) doc.icon = String(body.icon).trim() || 'book';
  if (body.color != null) doc.color = String(body.color).trim() || 'green';
  if (body.unlockMode != null) doc.unlockMode = body.unlockMode === 'sequential' ? 'sequential' : 'open';
  if (body.sortOrder != null) doc.sortOrder = Number(body.sortOrder) || 0;
  if (body.isActive != null) doc.isActive = !!body.isActive;
  await doc.save();
  const counts = await aggregateSubjectCounts([doc._id], false);
  const sid = String(doc._id);
  return mapSubject(doc, {
    unitCount: counts.unitCount.get(sid) || 0,
    videoCount: counts.videoCount.get(sid) || 0,
    contentCount: counts.contentCount.get(sid) || 0,
    questionCount: counts.questionCount.get(sid) || 0,
  });
}

async function deleteSubject(id) {
  if (!isId(id)) throw httpError(400, 'Môn không hợp lệ');
  const doc = await LessonSubject.findById(id);
  if (!doc) throw httpError(404, 'Không tìm thấy môn');
  const units = await LessonUnit.find({ subjectId: id }).select('_id').lean();
  const unitIds = units.map((u) => u._id);
  await LessonItem.deleteMany({ subjectId: id });
  await LessonUnit.deleteMany({ subjectId: id });
  await LessonUnitProgress.deleteMany({ subjectId: id });
  await LessonAnswer.deleteMany({ subjectId: id });
  await doc.deleteOne();
  return { id: String(id), removedUnits: unitIds.length };
}

async function seedDefaults() {
  let created = 0;
  for (let i = 0; i < DEFAULT_CENTER_SUBJECTS.length; i += 1) {
    const preset = DEFAULT_CENTER_SUBJECTS[i];
    const exists = await LessonSubject.exists({ slug: preset.slug });
    if (exists) continue;
    const doc = await LessonSubject.create({
      name: preset.name,
      slug: preset.slug,
      examSubjectId: '',
      summary: preset.summary,
      icon: preset.icon,
      color: preset.color,
      unlockMode: 'open',
      sortOrder: i + 1,
      isActive: true,
    });
    await LessonUnit.create({
      subjectId: doc._id,
      title: 'Tổng hợp',
      sortOrder: 1,
      antiSeek: false,
      isPreviewAllowed: true,
      isActive: true,
    });
    created += 1;
  }
  const subjects = await listSubjectsAdmin();
  return { created, subjects };
}

async function assertSubject(id) {
  if (!isId(id)) throw httpError(400, 'Môn không hợp lệ');
  const doc = await LessonSubject.findById(id);
  if (!doc) throw httpError(404, 'Không tìm thấy môn');
  return doc;
}

async function listUnits(subjectId) {
  await assertSubject(subjectId);
  const [rows, items] = await Promise.all([
    LessonUnit.find({ subjectId }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    LessonItem.find({ subjectId }).select('unitId type').lean(),
  ]);
  const qCounts = new Map();
  items.forEach((item) => {
    if (!rules.isQuestionType(item.type)) return;
    const key = String(item.unitId);
    qCounts.set(key, (qCounts.get(key) || 0) + 1);
  });
  return rows.map((row) => mapUnit(row, {
    questionCount: qCounts.get(String(row._id)) || 0,
  }));
}

async function reorderUnits(subjectId, unitIds = []) {
  await assertSubject(subjectId);
  const validIds = (Array.isArray(unitIds) ? unitIds : []).filter((id) => isId(id));
  await Promise.all(
    validIds.map((unitId, index) => LessonUnit.updateOne(
      { _id: unitId, subjectId },
      { $set: { sortOrder: index + 1 } },
    )),
  );
  return listUnits(subjectId);
}

async function createUnit(subjectId, body) {
  await assertSubject(subjectId);
  const title = String(body?.title || '').trim();
  if (!title) throw httpError(400, 'Tên bài học không được để trống');
  const last = await LessonUnit.find({ subjectId }).sort({ sortOrder: -1 }).limit(1).lean();
  const sortOrder = body?.sortOrder != null ? Number(body.sortOrder) || 0 : ((last[0]?.sortOrder || 0) + 1);
  const doc = await LessonUnit.create({
    subjectId,
    title,
    sortOrder,
    antiSeek: body?.antiSeek === true,
    isPreviewAllowed: body?.isPreviewAllowed !== false,
    isActive: body?.isActive !== false,
  });
  return mapUnit(doc, { questionCount: 0 });
}

async function updateUnit(id, body) {
  if (!isId(id)) throw httpError(400, 'Buổi không hợp lệ');
  const doc = await LessonUnit.findById(id);
  if (!doc) throw httpError(404, 'Không tìm thấy buổi');
  if (body.title != null) {
    const title = String(body.title).trim();
    if (!title) throw httpError(400, 'Tên buổi không được để trống');
    doc.title = title;
  }
  if (body.sortOrder != null) doc.sortOrder = Number(body.sortOrder) || 0;
  if (body.isActive != null) doc.isActive = !!body.isActive;
  if (body.isPreviewAllowed != null) doc.isPreviewAllowed = body.isPreviewAllowed === true;
  if (body.videoUrl != null) {
    const videoUrl = safeHttpUrl(body.videoUrl);
    if (videoUrl == null) throw httpError(400, 'Link video cần là địa chỉ http hoặc https');
    doc.videoUrl = videoUrl;
  }
  if (body.note != null) doc.note = String(body.note).slice(0, 20000);
  if (Array.isArray(body.videos)) {
    const usedIds = new Set();
    doc.videos = body.videos.flatMap((item, index) => {
      const url = safeHttpUrl(item?.url);
      if (url == null) throw httpError(400, `Link video ${index + 1} cần là địa chỉ http hoặc https`);
      if (!url) return [];
      const videoId = String(item.id || crypto.randomUUID()).slice(0, 100);
      if (usedIds.has(videoId)) throw httpError(400, 'Mỗi video cần có mã riêng');
      usedIds.add(videoId);
      return [{
        id: videoId,
        title: String(item.title || '').trim().slice(0, 200) || `Video ${index + 1}`,
        url,
        antiSeek: typeof item.antiSeek === 'boolean' ? item.antiSeek : body.antiSeek !== false && doc.antiSeek !== false,
      }];
    });
    doc.videoUrl = doc.videos[0]?.url || '';
  }
  if (Array.isArray(body.contents)) {
    const usedIds = new Set();
    doc.contents = body.contents.flatMap((item, index) => {
      const content = String(item?.content || '').slice(0, 200000);
      if (!content.trim()) return [];
      const contentId = String(item.id || crypto.randomUUID()).slice(0, 100);
      if (usedIds.has(contentId)) throw httpError(400, 'Mỗi nội dung cần có mã riêng');
      usedIds.add(contentId);
      return [{
        id: contentId,
        title: String(item.title || '').trim().slice(0, 200) || `Nội dung ${index + 1}`,
        content,
      }];
    });
    doc.note = doc.contents[0]?.content || '';
  }
  if (Array.isArray(body.exercises)) {
    doc.exercises = normalizeExercises(body.exercises);
  }
  if (Array.isArray(body.contentOrder)) {
    const videos = mapUnit(doc).videos;
    const contents = mapUnit(doc).contents;
    const allowed = new Set([
      ...videos.map((item) => `video:${item.id}`),
      ...contents.map((item) => `content:${item.id}`),
      `practice:${doc._id}`,
      ...((await LessonItem.find({ unitId: doc._id }).select('_id practiceGroupId').lean()).flatMap((item) => [
        `quiz:${item._id}`,
        ...(item.practiceGroupId ? [`practice:${item.practiceGroupId}`] : []),
      ])),
    ]);
    const seen = new Set();
    doc.contentOrder = body.contentOrder
      .map((entry) => String(entry))
      .filter((entry) => allowed.has(entry) && !seen.has(entry) && seen.add(entry));
  }
  if (body.antiSeek != null) doc.antiSeek = !!body.antiSeek;
  if (body.timeLimitSec != null) doc.timeLimitSec = rules.clampTimeLimit(body.timeLimitSec);
  if (Array.isArray(body.practiceTimeLimits)) {
    const seenGroupIds = new Set();
    doc.practiceTimeLimits = body.practiceTimeLimits
      .slice(0, 200)
      .flatMap((entry) => {
        const groupId = String(entry?.groupId || '').trim().slice(0, 100);
        if (!groupId || seenGroupIds.has(groupId)) return [];
        seenGroupIds.add(groupId);
        return [{ groupId, timeLimitSec: rules.clampTimeLimit(entry.timeLimitSec) }];
      });
  }
  await doc.save();
  return mapUnit(doc);
}

async function deleteUnit(id) {
  if (!isId(id)) throw httpError(400, 'Buổi không hợp lệ');
  const doc = await LessonUnit.findById(id);
  if (!doc) throw httpError(404, 'Không tìm thấy buổi');
  await LessonItem.deleteMany({ unitId: id });
  await LessonUnitProgress.deleteMany({ unitId: id });
  await LessonAnswer.deleteMany({ unitId: id });
  await doc.deleteOne();
  return { id: String(id) };
}

async function listItems(unitId) {
  if (!isId(unitId)) throw httpError(400, 'Buổi không hợp lệ');
  const unit = await LessonUnit.findById(unitId).lean();
  if (!unit) throw httpError(404, 'Không tìm thấy buổi');
  const rows = await LessonItem.find({ unitId }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return rows.map(mapItemAdmin);
}

async function createItem(unitId, body) {
  if (!isId(unitId)) throw httpError(400, 'Buổi không hợp lệ');
  const unit = await LessonUnit.findById(unitId);
  if (!unit) throw httpError(404, 'Không tìm thấy buổi');
  const message = rules.validateItemPayload(body);
  if (message) throw httpError(400, message);
  const data = rules.normalizeItem(body);
  if (body?.sortOrder == null) {
    const last = await LessonItem.find({ unitId }).sort({ sortOrder: -1 }).limit(1).lean();
    data.sortOrder = (last[0]?.sortOrder || 0) + 1;
  }
  const doc = await LessonItem.create({ ...data, unitId, subjectId: unit.subjectId });
  return mapItemAdmin(doc);
}

async function updateItem(id, body) {
  if (!isId(id)) throw httpError(400, 'Nội dung không hợp lệ');
  const doc = await LessonItem.findById(id);
  if (!doc) throw httpError(404, 'Không tìm thấy nội dung');
  const next = { ...mapItemAdmin(doc), ...body, type: body?.type || doc.type };
  const message = rules.validateItemPayload(next);
  if (message) throw httpError(400, message);
  const unit = await LessonUnit.findById(doc.unitId);
  if (!unit) throw httpError(404, 'Không tìm thấy buổi');
  const data = rules.normalizeItem(next);
  Object.assign(doc, data);
  if (data.region) doc.region = data.region;
  else doc.region = undefined;
  await doc.save();
  return mapItemAdmin(doc);
}

async function deleteItem(id) {
  if (!isId(id)) throw httpError(400, 'Nội dung không hợp lệ');
  const doc = await LessonItem.findById(id);
  if (!doc) throw httpError(404, 'Không tìm thấy nội dung');
  await LessonAnswer.deleteMany({ itemId: id });
  await doc.deleteOne();
  return { id: String(id) };
}

async function listProgress(subjectId) {
  const filter = {};
  if (subjectId) {
    if (!isId(subjectId)) throw httpError(400, 'Môn không hợp lệ');
    filter.subjectId = subjectId;
  }
  const progress = await LessonUnitProgress.find(filter).select('studentId subjectId unitId status').lean();
  const subjectIds = [...new Set(progress.map((p) => String(p.subjectId)))];
  const studentIds = [...new Set(progress.map((p) => String(p.studentId)))];
  const [subjects, units, students] = await Promise.all([
    LessonSubject.find({ _id: { $in: subjectIds } }).select('name').lean(),
    LessonUnit.find({ subjectId: { $in: subjectIds }, isActive: true }).select('subjectId title sortOrder isActive createdAt').lean(),
    Student.find({ _id: { $in: studentIds } }).select('name').lean(),
  ]);
  const subjectName = new Map(subjects.map((s) => [String(s._id), s.name]));
  const studentName = new Map(students.map((s) => [String(s._id), s.name]));
  const groups = new Map();
  progress.forEach((row) => {
    const key = `${row.studentId}:${row.subjectId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return [...groups.entries()].map(([key, docs]) => {
    const [sid, subId] = key.split(':');
    const subjectUnits = units.filter((u) => String(u.subjectId) === subId);
    const summary = rules.describeProgress(subjectUnits, docs);
    return {
      studentId: sid,
      studentName: studentName.get(sid) || 'Học viên',
      subjectId: subId,
      subjectName: subjectName.get(subId) || 'Môn học',
      ...summary,
    };
  }).sort((a, b) => a.studentName.localeCompare(b.studentName, 'vi'));
}

async function completionStates(studentId, units) {
  const unitIds = units.map((unit) => unit._id || unit.id);
  if (!unitIds.length) return new Map();
  const [progressRows, itemRows] = await Promise.all([
    LessonUnitProgress.find({ studentId, unitId: { $in: unitIds } }).lean(),
    LessonItem.find({ unitId: { $in: unitIds } }).lean(),
  ]);
  const questions = itemRows.filter((item) => rules.isQuestionType(item.type));
  const answers = questions.length
    ? await LessonAnswer.find({
      studentId,
      itemId: { $in: questions.map((item) => item._id) },
    }).select('itemId correct').lean()
    : [];
  const progressByUnit = new Map(progressRows.map((row) => [String(row.unitId), row]));
  const itemsByUnit = new Map();
  itemRows.forEach((item) => {
    const key = String(item.unitId);
    if (!itemsByUnit.has(key)) itemsByUnit.set(key, []);
    itemsByUnit.get(key).push(item);
  });
  const answersByItem = new Map(answers.map((answer) => [String(answer.itemId), answer]));
  return new Map(units.map((unit) => {
    const id = String(unit._id || unit.id);
    const unitQuestions = (itemsByUnit.get(id) || []).filter((item) => rules.isQuestionType(item.type));
    const practiceDoneGroupIds = rules.completedPracticeGroupIds(unitQuestions, answersByItem, id);
    const practiceGroupIds = [...new Set(unitQuestions.map((question) => String(question.practiceGroupId || id)))];
    const practiceFinished = unitQuestions.length === 0 || practiceDoneGroupIds.length === practiceGroupIds.length;
    const progress = progressByUnit.get(id) || {};
    const check = rules.unitChecklist(unit, progress, practiceFinished, unitQuestions.length > 0);
    return [id, {
      check,
      completed: check.completed,
      hasPractice: unitQuestions.length > 0,
      practiceGroupIds,
      practiceDoneGroupIds,
    }];
  }));
}

async function completedUnitIds(studentId, subjectId, units) {
  const rows = units || await LessonUnit.find({ subjectId, isActive: true }).lean();
  const states = await completionStates(studentId, rows);
  return new Set([...states.entries()].filter(([, state]) => state.completed).map(([id]) => id));
}

async function grantedSubjectKeys(studentId, studentRecord = null) {
  const [student, settings, courses] = await Promise.all([
    studentRecord
      ? Promise.resolve(studentRecord)
      : Student.findById(studentId).select('course courseId enrollments').lean(),
    SystemSettings.findOne().select('examSubjectsCustomRaw').lean(),
    Course.find({ deletedAt: null }).select('name examSubjects').lean(),
  ]);
  if (!student) return new Set();

  const usableStatuses = new Set(['active', 'completed', 'paused', 'hoàn thành', 'hoan thanh']);
  const isUsableLegacyCourse = (name) => {
    const clean = String(name || '').trim().toLowerCase();
    return Boolean(clean) && clean !== '(đã hủy)' && clean !== 'chưa xếp lớp';
  };

  const enrollments = Array.isArray(student.enrollments) && student.enrollments.length
    ? student.enrollments
    : (isUsableLegacyCourse(student.course)
      ? [{ courseName: student.course, courseId: student.courseId, status: 'active', learningAccess: true }]
      : []);

  const open = enrollments.filter((enr) => {
    if (enr?.learningAccess === false) return false;
    const status = String(enr?.status || 'active').trim().toLowerCase();
    return usableStatuses.has(status);
  });

  const courseById = new Map(courses.map((course) => [String(course._id), course]));
  const courseByNameKey = new Map(
    courses.map((course) => [rules.normalizeSubjectKey(course.name), course]).filter(([key]) => Boolean(key)),
  );

  const keys = new Set();
  open.forEach((enr) => {
    const matchedCourse = (enr.courseId && courseById.get(String(enr.courseId)))
      || (enr.courseName && courseByNameKey.get(rules.normalizeSubjectKey(enr.courseName)))
      || null;
    if (matchedCourse) {
      const liveIds = resolveExamSubjectsForCourse(matchedCourse, settings?.examSubjectsCustomRaw);
      const sourceIds = liveIds.length ? liveIds : (enr.examSubjects || []);
      sourceIds.forEach((id) => {
        const key = rules.normalizeSubjectKey(id);
        if (key) keys.add(key);
      });
    } else {
      (enr.examSubjects || []).forEach((id) => {
        const key = rules.normalizeSubjectKey(id);
        if (key) keys.add(key);
      });
      const nameKey = rules.normalizeSubjectKey(enr.courseName);
      if (nameKey) keys.add(nameKey);
    }
  });
  return keys;
}

async function previewCourseForSubject(subject, requestedCourseId = '') {
  const [settings, courses] = await Promise.all([
    SystemSettings.findOne().select('examSubjectsCustomRaw').lean(),
    Course.find({ status: 'published', deletedAt: null })
      .select('name price discountPrice discountPercent discountStartsAt discountEndsAt examSubjects')
      .lean(),
  ]);
  const candidates = courses.filter((course) => {
    const subjectIds = resolveExamSubjectsForCourse(course, settings?.examSubjectsCustomRaw);
    return rules.subjectOpenedByKeys(subject, subjectIds.map((id) => rules.normalizeSubjectKey(id)));
  });
  const selected = candidates.find((course) => String(course._id) === String(requestedCourseId))
    || candidates
      .filter((course) => (course.examSubjects || []).length === 1)
      .sort((a, b) => effectiveCoursePriceForPreview(a) - effectiveCoursePriceForPreview(b))[0]
    || candidates.sort((a, b) => effectiveCoursePriceForPreview(a) - effectiveCoursePriceForPreview(b))[0];
  if (!selected) return null;
  const catalogById = new Map(
    getMergedExamCatalog(settings?.examSubjectsCustomRaw)
      .map((entry) => [entry.id, catalogLabel(entry)]),
  );
  const subjectIds = resolveExamSubjectsForCourse(selected, settings?.examSubjectsCustomRaw);
  return {
    id: String(selected._id),
    name: selected.name,
    price: effectiveCoursePriceForPreview(selected),
    subjects: subjectIds.map((id) => catalogById.get(id) || id),
  };
}

function effectiveCoursePriceForPreview(course) {
  return effectiveCoursePrice(course);
}

async function listSubjectsForStudent(studentId) {
  const student = await Student.findById(studentId)
    .select('accountType freePortal course courseId enrollments')
    .lean();
  if (!student || isGiaSuTinHoc24hStudentDoc(student)) {
    return { subjects: [], courses: [] };
  }
  const { allowedExamIds, orderedIds } = await syncCourseSubjectsToLessonSubjects();
  if (!allowedExamIds.size) {
    return { subjects: [], courses: [] };
  }
  const grantedKeys = await grantedSubjectKeys(studentId, student);
  if (!grantedKeys.size) {
    return { subjects: [], courses: [] };
  }
  const syncedSubjects = await LessonSubject.find({
    isActive: { $ne: false },
    examSubjectId: { $in: [...allowedExamIds] },
  })
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
  const subjects = syncedSubjects
    .filter((s) => rules.subjectOpenedByKeys(s, grantedKeys))
    .sort((a, b) => {
      const d = (a.sortOrder || 0) - (b.sortOrder || 0);
      if (d !== 0) return d;
      return (orderMap.get(a.examSubjectId) ?? 999) - (orderMap.get(b.examSubjectId) ?? 999);
    });
  if (!subjects.length) {
    return { subjects: [], courses: [] };
  }
  const subjectIds = subjects.map((s) => s._id);
  const [counts, units] = await Promise.all([
    aggregateSubjectCounts(subjectIds, true),
    LessonUnit.find({ subjectId: { $in: subjectIds }, isActive: { $ne: false } })
      .select('subjectId videos videoUrl contents note')
      .lean(),
  ]);
  const states = await completionStates(studentId, units);
  const doneBySubject = new Map();
  units.forEach((u) => {
    const uid = String(u._id);
    if (!states.get(uid)?.completed) return;
    const key = String(u.subjectId);
    doneBySubject.set(key, (doneBySubject.get(key) || 0) + 1);
  });
  const studentSubjects = subjects.map((s) => {
    const id = String(s._id);
    return mapSubject(s, {
      opened: true,
      completedUnitCount: doneBySubject.get(id) || 0,
      totalUnitCount: counts.unitCount.get(id) || 0,
      videoCount: counts.videoCount.get(id) || 0,
      contentCount: counts.contentCount.get(id) || 0,
      questionCount: counts.questionCount.get(id) || 0,
    });
  });
  return { subjects: studentSubjects, courses: [] };
}

async function listUnitsForStudent(studentId, subjectId) {
  const student = await assertCenterStudent(studentId);
  const { allowedExamIds } = await syncCourseSubjectsToLessonSubjects();
  const subject = await assertSubject(subjectId);
  if (
    subject.isActive === false
    || (subject.examSubjectId && !allowedExamIds.has(rules.normalizeSubjectKey(subject.examSubjectId)))
  ) {
    throw httpError(404, 'Không tìm thấy môn');
  }
  const grantedKeys = await grantedSubjectKeys(studentId, student);
  if (!rules.subjectOpenedByKeys(subject, grantedKeys)) {
    throw httpError(403, 'Bạn chưa đăng ký môn học này');
  }
  const units = await LessonUnit.find({ subjectId, isActive: { $ne: false } })
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();
  const [progress, states, itemRows] = await Promise.all([
    LessonUnitProgress.find({ studentId, subjectId }).lean(),
    completionStates(studentId, units),
    LessonItem.find({ subjectId }).select('unitId type').lean(),
  ]);
  const doneIds = new Set(
    [...states.entries()].filter(([, state]) => state.completed).map(([id]) => id),
  );
  const previewUnitIds = new Set(units.filter(isPreviewUnit).map((u) => String(u._id)));
  const progressByUnit = new Map(progress.map((p) => [String(p.unitId), p]));
  const questionCountByUnit = new Map();
  itemRows.forEach((item) => {
    if (!rules.isQuestionType(item.type)) return;
    const key = String(item.unitId);
    questionCountByUnit.set(key, (questionCountByUnit.get(key) || 0) + 1);
  });
  return {
    subject: mapSubject(subject, {
      previewOnly: false,
      purchaseCourse: null,
    }),
    units: units.map((unit) => {
      const uid = String(unit._id);
      const row = progressByUnit.get(uid);
      const hasPractice = (questionCountByUnit.get(uid) || 0) > 0;
      const check = states.get(uid)?.check || rules.unitChecklist(unit, row, false, hasPractice);
      const status = check.completed ? 'completed' : row ? 'in_progress' : 'open';
      const locked = subject.unlockMode === 'sequential'
        ? rules.isUnitLocked(units, doneIds, uid, previewUnitIds)
        : false;
      return mapUnit(unit, {
        locked,
        purchaseRequired: false,
        isPreview: false,
        status,
        videoDone: check.videoDone,
        noteDone: check.noteDone,
        videoDoneIds: check.videoDoneIds,
        noteDoneIds: check.noteDoneIds,
        practiceDone: check.practiceDone,
        hasPractice: states.get(uid)?.hasPractice === true,
        questionCount: questionCountByUnit.get(uid) || 0,
        practiceGroupIds: states.get(uid)?.practiceGroupIds || [],
        practiceDoneGroupIds: states.get(uid)?.practiceDoneGroupIds || [],
      });
    }),
  };
}

async function loadStudentUnit(studentId, unitId) {
  const student = await assertCenterStudent(studentId);
  if (!isId(unitId)) throw httpError(400, 'Bài học không hợp lệ');
  const unit = await LessonUnit.findById(unitId);
  if (!unit || unit.isActive === false) throw httpError(404, 'Không tìm thấy bài học');
  const subject = await LessonSubject.findById(unit.subjectId);
  if (!subject || subject.isActive === false) {
    throw httpError(404, 'Không tìm thấy môn');
  }
  const grantedKeys = await grantedSubjectKeys(studentId, student);
  if (!rules.subjectOpenedByKeys(subject, grantedKeys)) {
    throw httpError(403, 'Bạn chưa đăng ký môn học này');
  }
  if (subject.unlockMode === 'sequential' && !isPreviewUnit(unit)) {
    const units = await LessonUnit.find({ subjectId: subject._id, isActive: { $ne: false } })
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();
    const idx = units.findIndex((u) => String(u._id) === String(unit._id));
    if (idx > 0) {
      const doneIds = await completedUnitIds(studentId, subject._id, units);
      const previewUnitIds = new Set(units.filter(isPreviewUnit).map((u) => String(u._id)));
      if (rules.isUnitLocked(units, doneIds, String(unit._id), previewUnitIds)) {
        throw httpError(403, 'Hoàn thành buổi học trước để mở buổi này');
      }
    }
  }
  return { unit, subject, isPreview: false };
}

async function practiceFinishedFor(studentId, unit, items) {
  const questions = items.filter((item) => rules.isQuestionType(item.type));
  if (!questions.length) return true;
  const answers = await LessonAnswer.find({
    studentId, unitId: unit._id, itemId: { $in: questions.map((q) => q._id) },
  }).select('itemId correct').lean();
  const byItem = new Map(answers.map((row) => [String(row.itemId), row]));
  return questions.every((question) => {
    const saved = byItem.get(String(question._id));
    if (!saved) return false;
    if (rules.needsExactCorrect(question.type) || question.type === 'written') return saved.correct === true;
    return true;
  });
}

function checklistPayload(status, check) {
  return {
    status,
    videoDone: check.videoDone,
    noteDone: check.noteDone,
    videoDoneIds: check.videoDoneIds,
    noteDoneIds: check.noteDoneIds,
    practiceDone: check.practiceDone,
  };
}

async function refreshUnitStatus(studentId, unit, items) {
  const hasPractice = items.some((item) => rules.isQuestionType(item.type));
  const practiceFinished = await practiceFinishedFor(studentId, unit, items);
  const existing = await LessonUnitProgress.findOne({ studentId, unitId: unit._id });
  const check = rules.unitChecklist(unit, {
    ...existing?.toObject?.() || existing || {},
    practiceDone: practiceFinished,
  }, practiceFinished, hasPractice);
  const previouslyCompleted = Boolean(existing?.completedAt || existing?.status === 'completed');
  const nextStatus = (check.completed || previouslyCompleted) ? 'completed' : 'in_progress';
  const patch = {
    subjectId: unit.subjectId,
    status: nextStatus,
    videoDone: check.videoDone,
    noteDone: check.noteDone,
    practiceDone: check.practiceDone,
  };
  const justCompleted = nextStatus === 'completed' && !previouslyCompleted;
  if (justCompleted) patch.completedAt = new Date();
  try {
    await LessonUnitProgress.updateOne(
      { studentId, unitId: unit._id },
      { $set: patch },
      { upsert: true },
    );
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }
  const hadNotes = rules.unitContents(unit).length > 0;
  if (hadNotes && !existing?.noteDone && check.noteDone) {
    await awardLessonXp(studentId, 'theory', `theory:${studentId}:${unit._id}`);
  }
  if (hasPractice && !existing?.practiceDone && check.practiceDone) {
    await awardLessonXp(studentId, 'practice', `practice:${studentId}:${unit._id}`);
  }
  return nextStatus;
}

async function awardLessonXp(studentId, activity, sourceKey, watchRatio) {
  try {
    await lmsProgressService.grantActivity({ studentId, activity, sourceKey, watchRatio });
  } catch (err) {
    logger.warn({ err }, '[LMS_XP] bỏ qua cộng XP, bài học vẫn được ghi');
  }
}

async function markUnitSection(studentId, unitId, section, itemId = '', watchRatio = 0) {
  const { unit } = await loadStudentUnit(studentId, unitId);
  const items = await LessonItem.find({ unitId: unit._id }).select('type').lean();
  const hasPractice = items.some((item) => rules.isQuestionType(item.type));
  const collection = section === 'video' ? rules.unitVideos(unit) : section === 'note' ? rules.unitContents(unit) : null;
  if (!collection) throw httpError(400, 'Phần không hợp lệ');
  if (!collection.length) throw httpError(400, section === 'video' ? 'Buổi này chưa có video' : 'Buổi này chưa có nội dung');
  const selectedId = String(itemId || collection[0].id || '');
  if (!collection.some((item) => String(item.id) === selectedId)) throw httpError(400, 'Nội dung không hợp lệ');
  const field = section === 'video' ? 'completedVideoIds' : 'completedNoteIds';
  const marked = await LessonUnitProgress.updateOne(
    { studentId, unitId: unit._id, [field]: { $ne: selectedId } },
    { $addToSet: { [field]: selectedId }, $set: { subjectId: unit.subjectId } },
  );
  if (!marked.modifiedCount) {
    try {
      const created = await LessonUnitProgress.updateOne(
        { studentId, unitId: unit._id },
        { $setOnInsert: { subjectId: unit.subjectId, [field]: [selectedId] } },
        { upsert: true },
      );
      if (created.upsertedCount) marked.modifiedCount = 1;
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  if (section === 'video' && marked.modifiedCount) {
    learningGoalService.trackStudyActivity(studentId, { videos: 1 });
  }
  if (section === 'video' && Number(watchRatio) > 0) {
    await awardLessonXp(studentId, 'video', `video:${studentId}:${unit._id}:${selectedId}`, Number(watchRatio));
  }
  const status = await refreshUnitStatus(studentId, unit, items);
  const row = await LessonUnitProgress.findOne({ studentId, unitId: unit._id }).lean();
  return checklistPayload(status, rules.unitChecklist(unit, row, row?.practiceDone, hasPractice));
}

async function getUnitForStudent(studentId, unitId) {
  const { unit, subject, isPreview } = await loadStudentUnit(studentId, unitId);
  const items = await LessonItem.find({ unitId }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const hasPractice = items.some((item) => rules.isQuestionType(item.type));
  const answers = await LessonAnswer.find({ studentId, unitId }).lean();
  const byItem = new Map(answers.map((a) => [String(a.itemId), a]));
  const status = await refreshUnitStatus(studentId, unit, items);
  const row = await LessonUnitProgress.findOne({ studentId, unitId }).lean();
  const check = rules.unitChecklist(unit, row, row?.practiceDone, hasPractice);
  return {
    subject: mapSubject(subject),
    unit: mapUnit(unit, { ...checklistPayload(status, check), isPreview }),
    items: items.map((item) => {
      const saved = byItem.get(String(item._id));
      if (!saved) return rules.publicItem(item);
      if ((rules.needsExactCorrect(item.type) || item.type === 'written') && saved.correct !== true) return rules.publicItem(item);
      return rules.withConfirmedAnswer(item, saved);
    }),
  };
}

function parseJsonLoose(text) {
  const raw = String(text || '').trim();
  try { return JSON.parse(raw); } catch { /* continue */ }
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]); } catch { return null; }
}

async function explainWritten(item, text) {
  const answer = String(text || '').trim();
  if (!answer) throw httpError(400, 'Hãy ghi câu trả lời trước khi xác nhận');
  if (answer.length > 4000) throw httpError(400, 'Câu trả lời quá dài');
  if (!isAiConfigured()) {
    logger.warn('[LESSON] written grade skipped: chatbot AI key is not configured');
    return {
      passed: false,
      score: null,
      explanation: '',
      feedback: 'Trợ lý AI chưa kết nối được. Vui lòng thử lại sau.',
    };
  }
  const { getModelProfile } = require('./ai/modelRouter');
  const gradeModels = getModelProfile('grade_text').models;
  const messages = [
    {
      role: 'system',
      content: 'Bạn là giáo viên tin học. Đối chiếu câu hỏi, barem và đáp án mẫu với bài học viên. Chỉ trả về JSON {"score":0-100,"explanation":"tiếng Việt, một câu"}. score là phần trăm ý đúng. explanation khi chưa đạt chỉ nói còn thiếu ý gì, không chép lại đáp án mẫu.',
    },
    {
      role: 'user',
      content: `Câu hỏi: ${item.prompt}\nBarem: ${item.rubric || ''}\nĐáp án mẫu: ${item.modelAnswer || ''}\nBài học viên: ${answer}`,
    },
  ];
  let lastErr = null;
  for (const model of gradeModels) {
    try {
      const result = await chatCompletion({
        messages,
        model,
        temperature: 0.2,
        maxTokens: 320,
        thinkingBudget: 0,
        responseFormat: 'json',
      });
      const parsed = parseJsonLoose(result?.content);
      const score = rules.writtenPercent(parsed?.score);
      if (!parsed || score == null) {
        lastErr = new Error('missing score');
        continue;
      }
      const passed = rules.writtenPasses(score);
      const note = String(parsed.explanation || '').trim().slice(0, 500);
      return {
        passed,
        score,
        explanation: passed ? (note || `Chúc mừng! Bạn đã đạt ${score}%.`) : note,
        feedback: passed ? '' : `Bạn đúng khoảng ${score}%. Cần đúng trên 70% mới qua, vui lòng trả lời lại.${note ? ` ${note}` : ''}`,
      };
    } catch (err) {
      lastErr = err;
      logger.warn({ model, err: err.message }, '[LESSON] written grade model failed');
    }
  }
  logger.warn({ err: lastErr?.message }, '[LESSON] written explain fallback');
  return {
    passed: false,
    score: null,
    explanation: '',
    feedback: 'Chưa đối chiếu được câu trả lời. Vui lòng viết lại.',
  };
}

async function wrongQuestionXpResult({ isReview, item, currentXp, feedback, dailyPracticeService, dailyPracticeRules }) {
  let xpDelta = 0;
  let nextXp = currentXp;
  if (!isReview) {
    const deduct = Math.min(currentXp, dailyPracticeRules.QUESTION_STAKE_XP);
    if (deduct > 0) {
      const updated = await dailyPracticeService.adjustProfileXp(item.studentId, -deduct, { source: 'spend' });
      xpDelta = -deduct;
      nextXp = dailyPracticeRules.clampXp(updated?.xpTotal);
    }
  }
  const xpExhausted = !isReview && nextXp <= 0;
  return {
    retry: true,
    xpDelta,
    xpTotal: nextXp,
    xpExhausted,
    message: xpExhausted ? 'Hôm nay bạn đã sử dụng hết XP, bạn có thể ôn bài cũ hoặc đợi ngày mai.' : '',
    item: {
      ...rules.publicItem(item.doc),
      confirmed: false,
      correct: false,
      feedback: `${feedback}${xpDelta < 0 ? ` (${xpDelta} XP)` : ''}`,
    },
  };
}

const STREAK_SEVEN_BONUS_XP = 100;

async function recordCenterPracticeStreakAndHonor(studentId, { dailyPracticeService, dailyPracticeRules }) {
  const DailyPracticeProfile = require('../models/DailyPracticeProfile');
  const day = learningGoalService.vnDayKey();
  const before = await dailyPracticeService.getProfile(studentId);
  const nextStreak = dailyPracticeRules.nextStreak(before, day);
  const updatedProfile = await DailyPracticeProfile.findOneAndUpdate(
    { studentId },
    {
      $set: { streak: nextStreak, lastPlayedDay: day },
      $max: { bestStreak: nextStreak },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();

  let streakBonusXp = 0;
  let streakHonor = null;
  let updatedXpTotal = null;
  let updatedStudyXpTotal = null;
  if (nextStreak >= 7 && nextStreak % 7 === 0) {
    const streakStartedOn = lmsProgressService.shiftDayKey(day, -(nextStreak - 1));
    const milestoneKey = `streak7:${nextStreak}:${streakStartedOn}`;
    const claimed = await DailyPracticeProfile.findOneAndUpdate(
      { studentId, streak7RewardKeys: { $ne: milestoneKey } },
      { $addToSet: { streak7RewardKeys: milestoneKey } },
      { new: true },
    ).lean();
    if (claimed) {
      streakBonusXp = STREAK_SEVEN_BONUS_XP;
      const bonusRes = await dailyPracticeService.adjustProfileXp(studentId, STREAK_SEVEN_BONUS_XP, { source: 'reward' });
      updatedXpTotal = dailyPracticeRules.clampXp(bonusRes?.xpTotal);
      updatedStudyXpTotal = dailyPracticeRules.clampXp(bonusRes?.studyXpTotal);
      try {
        await lmsProgressService.grantXp({
          studentId,
          amount: STREAK_SEVEN_BONUS_XP,
          reason: 'streak7_bonus',
          sourceKey: `center_streak7:${studentId}:${milestoneKey}`,
          countsForStreak: false,
          skipDailyPracticeSync: true,
        });
      } catch (grantErr) {
        logger.warn({ err: grantErr?.message }, '[LESSON_PRACTICE] streak7 LmsXpGrant log failed');
      }
      const student = await Student.findById(studentId).select('name fullName avatar').lean().catch(() => null);
      streakHonor = {
        id: `${studentId}:${milestoneKey}`,
        studentId: String(studentId),
        studentName: String(student?.fullName || student?.name || 'Học viên').trim(),
        studentAvatar: String(student?.avatar || '').trim(),
        streak: nextStreak,
        rewardXp: STREAK_SEVEN_BONUS_XP,
        achievedAt: new Date().toISOString(),
        message: `Chúc mừng ${String(student?.fullName || student?.name || 'Học viên').trim()} hoàn thành chuỗi ${nextStreak} ngày liên tục (+${STREAK_SEVEN_BONUS_XP} XP)!`,
      };
      try {
        const socketHub = require('../config/socketHub');
        socketHub.getIo()?.to('CENTER_STUDENTS').emit('streak:honor', streakHonor);
      } catch (err) {
        logger.warn({ err: err?.message }, '[STREAK_HONOR] broadcast failed');
      }
    }
  }
  return {
    streak: nextStreak,
    bestStreak: Math.max(nextStreak, updatedProfile?.bestStreak || 0),
    streakBonusXp,
    streakHonor,
    updatedXpTotal,
    updatedStudyXpTotal,
  };
}

async function confirmItem(studentId, itemId, body) {
  if (!isId(itemId)) throw httpError(400, 'Câu hỏi không hợp lệ');
  const item = await LessonItem.findById(itemId);
  if (!item || !rules.isQuestionType(item.type)) throw httpError(404, 'Không tìm thấy câu hỏi');
  const { unit } = await loadStudentUnit(studentId, item.unitId);
  const existing = await LessonAnswer.findOne({ studentId, itemId });
  if (existing?.correct === true) {
    return { item: rules.withConfirmedAnswer(item, existing), alreadyConfirmed: true, isReview: true };
  }
  const unitProgress = await LessonUnitProgress.findOne({ studentId, unitId: item.unitId })
    .select('status completedAt')
    .lean();
  const isReview = Boolean(unitProgress?.status === 'completed' || unitProgress?.completedAt);

  const dailyPracticeService = require('./dailyPracticeService');
  const dailyPracticeRules = require('./dailyPracticeRules');
  const profile = await dailyPracticeService.getProfile(studentId);
  const currentXp = dailyPracticeRules.clampXp(profile?.xpTotal);

  if (!isReview && currentXp <= 0) {
    return {
      xpExhausted: true,
      xpTotal: 0,
      xpDelta: 0,
      message: 'Hôm nay bạn đã sử dụng hết XP, bạn có thể ôn bài cũ hoặc đợi ngày mai.',
    };
  }

  let graded;
  if (rules.needsExactCorrect(item.type)) {
    graded = rules.gradeObjective(item, body || {});
    if (!graded.correct) {
      return wrongQuestionXpResult({
        isReview,
        item: { doc: item, studentId },
        currentXp,
        feedback: 'Bạn sai rồi, vui lòng chọn lại đáp án',
        dailyPracticeService,
        dailyPracticeRules,
      });
    }
    graded.explanation = rules.GENERIC_CORRECT_LINE;
  } else if (item.type === 'written') {
    const explained = await explainWritten(item, body?.text);
    if (!explained.passed) {
      return wrongQuestionXpResult({
        isReview,
        item: { doc: item, studentId },
        currentXp,
        feedback: explained.feedback,
        dailyPracticeService,
        dailyPracticeRules,
      });
    }
    graded = {
      correct: true,
      explanation: explained.explanation,
      answer: { text: String(body.text || '').trim() },
    };
  } else {
    graded = rules.gradeObjective(item, body || {});
  }
  const saved = await LessonAnswer.findOneAndUpdate(
    { studentId, itemId },
    {
      $set: {
        studentId,
        itemId,
        unitId: item.unitId,
        subjectId: item.subjectId,
        answer: graded.answer,
        correct: graded.correct,
        explanation: graded.explanation,
      },
    },
    { upsert: true, new: true },
  );
  let questionXpDelta = 0;
  let firstTimeCredit = false;
  let nextXp = currentXp;
  let nextStudyXp = dailyPracticeRules.clampXp(profile?.studyXpTotal);
  if (!isReview) {
    const reward = dailyPracticeRules.QUESTION_STAKE_XP;
    try {
      const LmsXpGrant = require('../models/LmsXpGrant');
      await LmsXpGrant.create({
        studentId,
        amount: reward,
        reason: 'lesson_practice_question',
        sourceKey: `center_lesson_item:${studentId}:${itemId}`,
      });
      firstTimeCredit = true;
    } catch (grantErr) {
      if (grantErr?.code !== 11000) {
        logger.warn({ err: grantErr?.message }, '[LESSON_PRACTICE] LmsXpGrant log failed');
      }
    }
    if (firstTimeCredit) {
      const updated = await dailyPracticeService.adjustProfileXp(studentId, reward, { source: 'reward' });
      questionXpDelta = reward;
      nextXp = dailyPracticeRules.clampXp(updated?.xpTotal);
      nextStudyXp = dailyPracticeRules.clampXp(updated?.studyXpTotal);
    }
  }
  const streakInfo = await recordCenterPracticeStreakAndHonor(studentId, { dailyPracticeService, dailyPracticeRules });
  const finalXpTotal = streakInfo.updatedXpTotal != null ? streakInfo.updatedXpTotal : nextXp;
  const finalStudyXpTotal = streakInfo.updatedStudyXpTotal != null ? streakInfo.updatedStudyXpTotal : nextStudyXp;
  const items = await LessonItem.find({ unitId: item.unitId }).select('type').lean();
  const unitStatus = await refreshUnitStatus(studentId, unit, items);
  return {
    item: rules.withConfirmedAnswer(item, saved),
    unitStatus,
    alreadyConfirmed: false,
    firstTimeCredit,
    questionXpDelta,
    streakBonusXp: streakInfo.streakBonusXp,
    xpDelta: questionXpDelta + streakInfo.streakBonusXp,
    xpTotal: finalXpTotal,
    studyXpTotal: finalStudyXpTotal,
    streak: streakInfo.streak,
    bestStreak: streakInfo.bestStreak,
    playedToday: true,
    streakHonor: streakInfo.streakHonor,
  };
}

async function resetPractice(studentId, unitId, practiceGroupId = '') {
  const { unit } = await loadStudentUnit(studentId, unitId);
  const quizQuery = {
    unitId: unit._id,
    type: { $in: ['mcq', 'multi', 'match', 'drag', 'sort', 'hotspot', 'written'] },
  };
  if (practiceGroupId) {
    quizQuery.practiceGroupId = practiceGroupId === String(unit._id)
      ? { $in: ['', null] }
      : practiceGroupId;
  }
  const quizzes = await LessonItem.find(quizQuery).select('_id').lean();
  if (quizzes.length) {
    await LessonAnswer.deleteMany({
      studentId,
      unitId: unit._id,
      itemId: { $in: quizzes.map((item) => item._id) },
    });
  }
  return getUnitForStudent(studentId, unit._id);
}

const BACKUP_FORMAT = 'lesson-practice-backup';

async function backupSubjectsForCourse(courseId) {
  if (!courseId) return null;
  if (!isId(courseId)) throw httpError(400, 'Khóa học không hợp lệ');
  const [course, settings] = await Promise.all([
    Course.findOne({ _id: courseId, status: 'published', deletedAt: null }).lean(),
    SystemSettings.findOne().select('examSubjectsCustomRaw').lean(),
  ]);
  if (!course) throw httpError(404, 'Không tìm thấy khóa học');
  const examSubjectIds = resolveExamSubjectsForCourse(course, settings?.examSubjectsCustomRaw);
  return LessonSubject.find({ examSubjectId: { $in: examSubjectIds } }).select('_id examSubjectId').lean();
}

async function exportBackup(courseId = '') {
  const courseSubjects = await backupSubjectsForCourse(courseId);
  let subjectFilter;
  if (courseSubjects) {
    subjectFilter = { _id: { $in: courseSubjects.map((subject) => subject._id) } };
  } else {
    const { allowedExamIds } = await syncCourseSubjectsToLessonSubjects();
    subjectFilter = {
      $or: [
        ...(allowedExamIds.size ? [{ examSubjectId: { $in: [...allowedExamIds] } }] : []),
        { examSubjectId: { $in: ['', null] } },
      ],
    };
  }
  const subjectIds = courseSubjects ? courseSubjects.map((subject) => subject._id) : null;
  const unitFilter = subjectIds ? { subjectId: { $in: subjectIds } } : {};
  const [subjects, units, items] = await Promise.all([
    LessonSubject.find(subjectFilter).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    LessonUnit.find(unitFilter).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    LessonItem.find(unitFilter).sort({ sortOrder: 1, createdAt: 1 }).lean(),
  ]);
  const itemsByUnit = new Map();
  items.forEach((item) => {
    const key = String(item.unitId);
    if (!itemsByUnit.has(key)) itemsByUnit.set(key, []);
    itemsByUnit.get(key).push(mapItemAdmin(item));
  });
  const unitsBySubject = new Map();
  units.forEach((unit) => {
    const key = String(unit.subjectId);
    if (!unitsBySubject.has(key)) unitsBySubject.set(key, []);
    unitsBySubject.get(key).push({
      ...mapUnit(unit),
      items: itemsByUnit.get(String(unit._id)) || [],
    });
  });
  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    subjects: subjects.map((subject) => ({
      ...mapSubject(subject),
      units: unitsBySubject.get(String(subject._id)) || [],
    })),
  };
}

async function findBackupSubject(entry) {
  const examSubjectId = String(entry?.examSubjectId || '').trim();
  if (examSubjectId) {
    const found = await LessonSubject.findOne({ examSubjectId });
    if (found) return found;
  }
  const slug = String(entry?.slug || '').trim();
  if (slug) {
    const found = await LessonSubject.findOne({ slug });
    if (found) return found;
  }
  const name = String(entry?.name || '').trim();
  return name ? LessonSubject.findOne({ name }) : null;
}

async function importBackup(payload, courseId = '') {
  if (!payload || payload.format !== BACKUP_FORMAT || !Array.isArray(payload.subjects)) {
    throw httpError(400, 'File sao lưu không hợp lệ');
  }
  const courseSubjects = await backupSubjectsForCourse(courseId);
  const allowedExamSubjectIds = courseSubjects
    ? new Set(courseSubjects.map((subject) => String(subject.examSubjectId || '')))
    : null;
  const result = {
    subjects: 0, units: 0, items: 0, skippedSubjects: [], skippedItems: 0,
  };
  for (const entry of payload.subjects) {
    if (allowedExamSubjectIds && !allowedExamSubjectIds.has(String(entry?.examSubjectId || ''))) continue;
    const subject = await findBackupSubject(entry);
    if (!subject) {
      result.skippedSubjects.push(String(entry?.name || 'Không rõ tên'));
      continue;
    }
    result.subjects += 1;
    for (const unitEntry of Array.isArray(entry.units) ? entry.units : []) {
      const title = String(unitEntry?.title || '').trim();
      if (!title) continue;
      let unit = null;
      if (isId(unitEntry.id)) {
        unit = await LessonUnit.findById(unitEntry.id);
        if (unit && String(unit.subjectId) !== String(subject._id)) unit = null;
      }
      if (!unit) unit = await LessonUnit.findOne({ subjectId: subject._id, title });
      if (!unit) {
        const reuseId = isId(unitEntry.id) && !(await LessonUnit.exists({ _id: unitEntry.id }));
        unit = await LessonUnit.create({
          ...(reuseId ? { _id: unitEntry.id } : {}),
          subjectId: subject._id,
          title,
          sortOrder: Number(unitEntry.sortOrder) || 0,
        });
      }
      const savedUnit = await updateUnit(unit._id, {
        title,
        sortOrder: unitEntry.sortOrder,
        isActive: unitEntry.isActive,
        isPreviewAllowed: unitEntry.isPreviewAllowed,
        antiSeek: unitEntry.antiSeek,
        timeLimitSec: unitEntry.timeLimitSec,
        practiceTimeLimits: unitEntry.practiceTimeLimits,
        videos: Array.isArray(unitEntry.videos) ? unitEntry.videos : undefined,
        contents: Array.isArray(unitEntry.contents) ? unitEntry.contents : undefined,
        exercises: Array.isArray(unitEntry.exercises) ? unitEntry.exercises : undefined,
      });
      const validVideoIds = new Set(
        (savedUnit?.videos || []).map((v) => String(v.id || '')).filter(Boolean),
      );
      for (const itemEntry of Array.isArray(unitEntry.items) ? unitEntry.items : []) {
        if (rules.validateItemPayload(itemEntry)) {
          result.skippedItems += 1;
          continue;
        }
        const rawVideoId = String(itemEntry?.videoId || '').trim();
        const videoId = rawVideoId && (!validVideoIds.size || validVideoIds.has(rawVideoId))
          ? rawVideoId
          : '';
        const data = { ...rules.normalizeItem(itemEntry), videoId, unitId: unit._id, subjectId: subject._id };
        let item = isId(itemEntry.id) ? await LessonItem.findById(itemEntry.id) : null;
        if (item && String(item.unitId) !== String(unit._id)) item = null;
        if (item) {
          Object.assign(item, data);
          if (!data.region) item.region = undefined;
          await item.save();
        } else {
          const reuseId = isId(itemEntry.id) && !(await LessonItem.exists({ _id: itemEntry.id }));
          await LessonItem.create({ ...(reuseId ? { _id: itemEntry.id } : {}), ...data });
        }
        result.items += 1;
      }
      if (Array.isArray(unitEntry.contentOrder)) {
        await updateUnit(unit._id, { contentOrder: unitEntry.contentOrder });
      }
      result.units += 1;
    }
  }
  return result;
}

// ── Vị trí học dở (Học tiếp) ────────────────────────────────────────────────
const RESUME_KINDS = new Set(['video', 'note', 'practice']);

function parseSectionId(sectionId) {
  const raw = String(sectionId || '').slice(0, 200);
  const at = raw.indexOf(':');
  if (at <= 0) return null;
  const kind = raw.slice(0, at);
  const itemId = raw.slice(at + 1);
  return RESUME_KINDS.has(kind) && itemId ? { kind, itemId } : null;
}

/** Mục nên mở khi học tiếp: mục đã lưu (nếu còn tồn tại) → video chưa xem đầu tiên → video/nội dung đầu tiên. */
function resumeSection(unit, row, sectionId) {
  const videos = rules.unitVideos(unit);
  const contents = rules.unitContents(unit);
  const asVideo = (video) => ({
    sectionId: `video:${video.id}`,
    kind: 'video',
    itemTitle: video.title || `Video ${videos.indexOf(video) + 1}`,
  });
  const asNote = (content) => ({
    sectionId: `note:${content.id}`,
    kind: 'note',
    itemTitle: content.title || `Nội dung ${contents.indexOf(content) + 1}`,
  });
  const parsed = parseSectionId(sectionId);
  if (parsed?.kind === 'video') {
    const video = videos.find((item) => String(item.id) === parsed.itemId);
    if (video) return asVideo(video);
  } else if (parsed?.kind === 'note') {
    const content = contents.find((item) => String(item.id) === parsed.itemId);
    if (content) return asNote(content);
  } else if (parsed?.kind === 'practice') {
    return { sectionId: `practice:${parsed.itemId}`, kind: 'practice', itemTitle: 'Luyện tập bài học' };
  }
  const watched = new Set((row?.completedVideoIds || []).map(String));
  const video = videos.find((item) => !watched.has(String(item.id))) || videos[0];
  if (video) return asVideo(video);
  if (contents[0]) return asNote(contents[0]);
  return { sectionId: '', kind: '', itemTitle: '' };
}

async function saveResumePoint(studentId, { unitId, sectionId = '', courseId = '' } = {}) {
  const { unit } = await loadStudentUnit(studentId, unitId);
  const parsed = parseSectionId(sectionId);
  await StudyResumePoint.updateOne(
    { studentId },
    {
      $set: {
        subjectId: unit.subjectId,
        unitId: unit._id,
        courseId: String(courseId || '').slice(0, 64),
        sectionId: parsed ? `${parsed.kind}:${parsed.itemId}` : '',
      },
    },
    { upsert: true },
  );
  return { saved: true };
}

async function resolveResumeUnit(studentId, unitId) {
  try {
    return await loadStudentUnit(studentId, unitId);
  } catch {
    return null;
  }
}

/** Bài đang học dở gần nhất; không có vị trí đã lưu thì lấy buổi có tiến độ mới nhất. */
async function getResumePoint(studentId) {
  if (!isId(studentId)) throw httpError(400, 'Học viên không hợp lệ');
  const saved = await StudyResumePoint.findOne({ studentId }).lean();
  let loaded = saved ? await resolveResumeUnit(studentId, saved.unitId) : null;
  let sectionId = saved && loaded ? saved.sectionId : '';
  const courseId = saved && loaded ? saved.courseId || '' : '';
  if (!loaded) {
    const recent = await LessonUnitProgress.find({ studentId })
      .sort({ updatedAt: -1 })
      .limit(5)
      .select('unitId status')
      .lean();
    const ordered = [...recent.filter((row) => row.status !== 'completed'), ...recent.filter((row) => row.status === 'completed')];
    for (const row of ordered) {
      loaded = await resolveResumeUnit(studentId, row.unitId);
      if (loaded) break;
    }
  }
  if (!loaded) return null;

  let { unit, subject } = loaded;
  let row = await LessonUnitProgress.findOne({ studentId, unitId: unit._id }).lean();
  if (row?.status === 'completed') {
    const units = await LessonUnit.find({ subjectId: subject._id, isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
    const index = units.findIndex((item) => String(item._id) === String(unit._id));
    for (const candidate of units.slice(index + 1)) {
      const next = await resolveResumeUnit(studentId, candidate._id);
      if (!next) break;
      const nextRow = await LessonUnitProgress.findOne({ studentId, unitId: candidate._id }).lean();
      if (nextRow?.status === 'completed') continue;
      ({ unit, subject } = next);
      row = nextRow;
      sectionId = '';
      break;
    }
  }

  const section = resumeSection(unit, row, sectionId);
  return {
    subjectId: String(subject._id),
    subjectName: subject.name || '',
    courseId,
    unitId: String(unit._id),
    unitTitle: unit.title || '',
    ...section,
  };
}

/**
 * Video liên quan tới một chủ đề luyện tập: ưu tiên buổi HV đang học dở, rồi buổi chưa xong đầu tiên
 * HV được vào; buổi khóa/không có quyền thì bỏ qua.
 */
async function relatedLessonForStudent(studentId, { subjectId, unitIds = [] } = {}) {
  if (!isId(studentId) || !isId(subjectId)) return null;
  const filter = { subjectId, isActive: true };
  const ids = (unitIds || []).filter(isId);
  if (ids.length) filter._id = { $in: ids };
  const units = await LessonUnit.find(filter).sort({ sortOrder: 1, createdAt: 1 }).select('_id').limit(60).lean();
  if (!units.length) return null;
  const [saved, progress] = await Promise.all([
    StudyResumePoint.findOne({ studentId }).lean(),
    LessonUnitProgress.find({ studentId, unitId: { $in: units.map((unit) => unit._id) } }).lean(),
  ]);
  const rowByUnit = new Map(progress.map((row) => [String(row.unitId), row]));
  const savedIndex = saved ? units.findIndex((unit) => String(unit._id) === String(saved.unitId)) : -1;
  const ordered = savedIndex >= 0 ? [units[savedIndex], ...units.filter((_, i) => i !== savedIndex)] : units;
  let fallback = null;
  for (const candidate of ordered) {
    const loaded = await resolveResumeUnit(studentId, candidate._id);
    if (!loaded) continue;
    const row = rowByUnit.get(String(candidate._id)) || null;
    const sameAsSaved = saved && String(saved.unitId) === String(candidate._id);
    const point = {
      subjectId: String(loaded.subject._id),
      subjectName: loaded.subject.name || '',
      courseId: saved && String(saved.subjectId) === String(loaded.subject._id) ? saved.courseId || '' : '',
      unitId: String(loaded.unit._id),
      unitTitle: loaded.unit.title || '',
      completed: row?.status === 'completed',
      ...resumeSection(loaded.unit, row, sameAsSaved ? saved.sectionId : ''),
    };
    if (!point.completed) return point;
    fallback = fallback || point;
  }
  return fallback;
}

module.exports = {
  exportBackup,
  importBackup,
  syncCourseSubjectsToLessonSubjects,
  listSubjectsAdmin,
  listCoursesForAdmin,
  createSubject,
  updateSubject,
  deleteSubject,
  seedDefaults,
  listUnits,
  reorderUnits,
  createUnit,
  updateUnit,
  deleteUnit,
  listItems,
  createItem,
  updateItem,
  deleteItem,
  listProgress,
  listSubjectsForStudent,
  listUnitsForStudent,
  previewCourseForSubject,
  isPreviewUnit,
  getUnitForStudent,
  loadStudentUnit,
  markUnitSection,
  confirmItem,
  resetPractice,
  saveResumePoint,
  getResumePoint,
  relatedLessonForStudent,
  normalizeExercises,
  mapUnit,
};
