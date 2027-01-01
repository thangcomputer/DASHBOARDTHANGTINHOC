'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const DailyPracticeTopic = require('../models/DailyPracticeTopic');
const DailyPracticeQuestion = require('../models/DailyPracticeQuestion');
const DailyPracticeSession = require('../models/DailyPracticeSession');
const DailyPracticeProfile = require('../models/DailyPracticeProfile');
const LessonSubject = require('../models/LessonSubject');
const LessonUnit = require('../models/LessonUnit');
const DailyPracticeUnit = require('../models/DailyPracticeUnit');
const DailyPracticePathProgress = require('../models/DailyPracticePathProgress');
const Student = require('../models/Student');
const PaymentSession = require('../models/PaymentSession');
const DailyPracticeXpPackPrice = require('../models/DailyPracticeXpPackPrice');
const LmsXpGrant = require('../models/LmsXpGrant');
const LmsLearnerProgress = require('../models/LmsLearnerProgress');
const rules = require('./dailyPracticeRules');
const pathService = require('./dailyPracticePathService');
const learningGoalService = require('./learningGoalService');
const lessonPracticeService = require('./lessonPracticeService');
const subscriptionService = require('./subscriptionService');
const referralConfigService = require('./referralConfigService');
const logger = require('../config/logger');

const { httpError } = rules;

const SPACED_INTERVAL_DAYS = [1, 3, 7];
const SPACED_REVIEW_PASS_PERCENT = 70;
const SPACED_REVIEW_REWARD_XP = 15;
const SPACED_QUEUE_MAX = 120;

function shiftVnDayKey(dayKey, deltaDays) {
  const [y, m, d] = String(dayKey || learningGoalService.vnDayKey()).split('-').map(Number);
  if (!y || !m || !d) return learningGoalService.vnDayKey();
  return new Date(Date.UTC(y, m - 1, d + (Number(deltaDays) || 0))).toISOString().slice(0, 10);
}

function buildReferralCode(student) {
  const idStr = String(student?._id || student || '').trim();
  const suffix = idStr.slice(-6).toUpperCase();
  return suffix ? `DEW-${suffix}` : '';
}

function spacedSummaryFromQueue(queue, today) {
  const list = Array.isArray(queue) ? queue : [];
  const due = list.filter((item) => !item.dueDay || String(item.dueDay) <= today);
  const upcoming = list
    .filter((item) => item.dueDay && String(item.dueDay) > today)
    .map((item) => String(item.dueDay))
    .sort();
  return {
    totalQueued: list.length,
    dueCount: due.length,
    nextDueDay: due.length > 0 ? '' : (upcoming[0] || ''),
    rewardXp: SPACED_REVIEW_REWARD_XP,
  };
}

/** Tự động gom tối đa 15 câu từng làm sai gần nhất nếu học viên chưa có hàng đợi ôn tập. */
async function ensureSpacedQueue(studentId, profile, today) {
  const existing = Array.isArray(profile?.spacedQueue) ? profile.spacedQueue : [];
  if (profile?.spacedBackfilled || existing.length > 0) return profile;
  const recentSessions = await DailyPracticeSession.find({
    studentId,
    status: 'finished',
    spacedReview: { $ne: true },
  })
    .sort({ finishedAt: -1 })
    .limit(20)
    .select('answers day')
    .lean();
  const seen = new Set();
  const seeded = [];
  for (const sess of recentSessions) {
    for (const ans of sess.answers || []) {
      if (ans?.correct !== false || !ans?.questionId) continue;
      const qid = String(ans.questionId);
      if (seen.has(qid)) continue;
      seen.add(qid);
      seeded.push({
        questionId: ans.questionId,
        stage: 0,
        dueDay: shiftVnDayKey(sess.day || today, 1),
        wrongCount: 1,
        lastReviewedDay: '',
      });
      if (seeded.length >= 15) break;
    }
    if (seeded.length >= 15) break;
  }
  const updated = await DailyPracticeProfile.findOneAndUpdate(
    { studentId },
    { $set: { spacedBackfilled: true, ...(seeded.length ? { spacedQueue: seeded } : {}) } },
    { new: true },
  ).lean();
  return updated || { ...profile, spacedBackfilled: true, spacedQueue: seeded };
}

function computeNextSpacedQueue({ existingQueue = [], finished, day }) {
  const queueMap = new Map();
  for (const item of existingQueue) {
    if (!item?.questionId) continue;
    queueMap.set(String(item.questionId), { ...item });
  }
  const answers = finished?.answers || [];
  const wrongIds = new Set(answers.filter((a) => !a.correct && a.questionId).map((a) => String(a.questionId)));
  const correctIds = new Set(answers.filter((a) => a.correct && a.questionId).map((a) => String(a.questionId)));

  if (finished?.spacedReview === true) {
    for (const rawId of finished.questionIds || []) {
      const qid = String(rawId);
      const prev = queueMap.get(qid);
      if (correctIds.has(qid)) {
        const nextStage = (Number(prev?.stage) || 0) + 1;
        if (nextStage >= SPACED_INTERVAL_DAYS.length) {
          queueMap.delete(qid);
        } else {
          queueMap.set(qid, {
            questionId: prev?.questionId || rawId,
            stage: nextStage,
            dueDay: shiftVnDayKey(day, SPACED_INTERVAL_DAYS[nextStage]),
            wrongCount: Number(prev?.wrongCount) || 1,
            lastReviewedDay: day,
          });
        }
      } else {
        queueMap.set(qid, {
          questionId: prev?.questionId || rawId,
          stage: 0,
          dueDay: shiftVnDayKey(day, SPACED_INTERVAL_DAYS[0]),
          wrongCount: (Number(prev?.wrongCount) || 0) + (wrongIds.has(qid) ? 1 : 0),
          lastReviewedDay: day,
        });
      }
    }
  } else {
    for (const qid of wrongIds) {
      const prev = queueMap.get(qid);
      queueMap.set(qid, {
        questionId: prev?.questionId || qid,
        stage: 0,
        dueDay: shiftVnDayKey(day, SPACED_INTERVAL_DAYS[0]),
        wrongCount: (Number(prev?.wrongCount) || 0) + 1,
        lastReviewedDay: prev?.lastReviewedDay || '',
      });
    }
  }
  return Array.from(queueMap.values()).slice(-SPACED_QUEUE_MAX);
}

function referralSummaryView(profile, student, referralConfig = null) {
  const cfg = referralConfigService.sanitizeReferralConfig(referralConfig || {});
  return {
    enabled: Boolean(cfg.enabled),
    rewardType: 'discount',
    code: buildReferralCode(student),
    discountAmountVnd: cfg.discountAmountVnd,
    referrerRewardVnd: cfg.referrerRewardVnd,
    minOrderAmountVnd: cfg.minOrderAmountVnd,
    applyToCourses: cfg.applyToCourses,
    applyToAiPackages: cfg.applyToAiPackages,
    availableDiscountVnd: Math.max(0, Math.round(Number(profile?.referralDiscountAvailableVnd) || 0)),
    usedDiscountVnd: Math.max(0, Math.round(Number(profile?.referralDiscountUsedVnd) || 0)),
    earnedDiscountVnd: Math.max(0, Math.round(Number(profile?.referralDiscountEarnedVnd) || 0)),
    rewardXp: 0,
    referralCount: Number(profile?.referralCount) || 0,
    referralXpEarned: Number(profile?.referralXpEarned) || 0,
    redeemed: Boolean(profile?.referredByStudentId),
    referredByCode: profile?.referredByCode || '',
  };
}

async function listXpPacks() {
  const doc = await DailyPracticeXpPackPrice.findOne({ key: 'default' }).lean();
  const saved = doc?.prices && typeof doc.prices === 'object' ? doc.prices : {};
  return rules.XP_PACKS.map((pack) => {
    const raw = Number(saved[pack.id]);
    const priceVnd = Number.isFinite(raw) && raw >= 1000 && raw <= 5_000_000 ? Math.round(raw) : pack.priceVnd;
    return { id: pack.id, xp: pack.xp, label: pack.label, priceVnd };
  });
}

async function resolveXpPack(packId) {
  const packs = await listXpPacks();
  return packs.find((pack) => pack.id === String(packId || '')) || null;
}

async function saveXpPackPrices(prices = {}) {
  const next = {};
  for (const pack of rules.XP_PACKS) {
    const raw = Number(prices[pack.id]);
    if (!Number.isFinite(raw) || raw < 1000 || raw > 5_000_000) {
      throw httpError(400, `Giá gói ${pack.label} phải từ 1.000 đến 5.000.000 đồng`);
    }
    next[pack.id] = Math.round(raw);
  }
  await DailyPracticeXpPackPrice.updateOne(
    { key: 'default' },
    { $set: { prices: next } },
    { upsert: true },
  );
  return listXpPacks();
}

function requireId(value, label) {
  if (!mongoose.Types.ObjectId.isValid(String(value || ''))) throw httpError(400, `${label} không hợp lệ`);
  return new mongoose.Types.ObjectId(String(value));
}

const TOPIC_UNLOCK_MODES = ['sequential', 'open', 'locked'];

function normalizeTopicUnlockMode(raw) {
  return TOPIC_UNLOCK_MODES.includes(raw) ? raw : 'sequential';
}

function topicView(topic, counts = {}) {
  return {
    id: String(topic._id),
    name: topic.name,
    description: topic.description || '',
    icon: topic.icon || 'book',
    color: topic.color || 'red',
    sortOrder: topic.sortOrder || 0,
    active: topic.active !== false,
    unlockMode: normalizeTopicUnlockMode(topic.unlockMode),
    requireSubscription: Boolean(topic.requireSubscription),
    lessonSubjectId: topic.lessonSubjectId ? String(topic.lessonSubjectId) : '',
    lessonUnitIds: (topic.lessonUnitIds || []).map(String),
    counts: { easy: counts.easy || 0, medium: counts.medium || 0, hard: counts.hard || 0, draft: counts.draft || 0 },
  };
}

function questionAdminView(q) {
  return {
    id: String(q._id),
    topicId: String(q.topicId),
    difficulty: q.difficulty,
    type: q.type,
    status: q.status,
    source: q.source,
    prompt: q.prompt,
    imageUrl: q.imageUrl || '',
    explanation: q.explanation || '',
    hint: q.hint || '',
    options: q.options,
    correctIndex: q.correctIndex,
    answerBool: q.answerBool,
    items: q.items,
    pairs: q.pairs,
    text: q.text,
    distractors: q.distractors,
    groups: q.groups,
    app: q.app,
    tabs: q.tabs,
    correctTabId: q.correctTabId,
    correctCommandId: q.correctCommandId,
    xpReward: q.xpReward,
    unitId: q.unitId ? String(q.unitId) : '',
    nodeKey: String(q.nodeKey || ''),
    forTestOut: Boolean(q.forTestOut),
    updatedAt: q.updatedAt,
  };
}

async function questionCounts(topicIds, { freeOnly = false } = {}) {
  const match = { topicId: { $in: topicIds } };
  if (freeOnly) match.unitId = null;
  const rows = await DailyPracticeQuestion.aggregate([
    { $match: match },
    { $group: { _id: { topicId: '$topicId', difficulty: '$difficulty', status: '$status' }, n: { $sum: 1 } } },
  ]);
  const byTopic = new Map();
  for (const row of rows) {
    const key = String(row._id.topicId);
    const counts = byTopic.get(key) || {};
    if (row._id.status === 'published') counts[row._id.difficulty] = (counts[row._id.difficulty] || 0) + row.n;
    else counts.draft = (counts.draft || 0) + row.n;
    byTopic.set(key, counts);
  }
  return byTopic;
}

// ── Admin: chủ đề ───────────────────────────────────────────────────────────
async function listTopics({ includeInactive = false } = {}) {
  const topics = await DailyPracticeTopic.find(includeInactive ? {} : { active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const counts = await questionCounts(topics.map((topic) => topic._id));
  return topics.map((topic) => topicView(topic, counts.get(String(topic._id))));
}

function topicInput(body = {}, { isCreate = false } = {}) {
  const name = String(body.name || '').trim().slice(0, 80);
  if (!name) throw httpError(400, 'Tên chủ đề không được để trống');
  const input = {
    name,
    description: String(body.description || '').trim().slice(0, 240),
    icon: rules.TOPIC_ICONS.includes(body.icon) ? body.icon : 'book',
    color: rules.TOPIC_COLORS.includes(body.color) ? body.color : 'red',
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
    active: body.active !== false,
    requireSubscription: body.requireSubscription === true,
  };
  if (Object.prototype.hasOwnProperty.call(body, 'unlockMode')) {
    if (!TOPIC_UNLOCK_MODES.includes(body.unlockMode)) {
      throw httpError(400, 'Chế độ mở khóa chủ đề không hợp lệ (sequential, open, locked)');
    }
    input.unlockMode = body.unlockMode;
  } else if (isCreate) {
    input.unlockMode = 'sequential';
  }
  return input;
}

/** Môn + buổi video khớp với chủ đề; chỉ nhận buổi thuộc đúng môn đã chọn. */
async function lessonLinkInput(body = {}) {
  if (!Object.prototype.hasOwnProperty.call(body, 'lessonSubjectId')) return {};
  const raw = String(body.lessonSubjectId || '').trim();
  if (!raw) return { lessonSubjectId: null, lessonUnitIds: [] };
  const subjectId = requireId(raw, 'Môn video');
  if (!(await LessonSubject.exists({ _id: subjectId }))) throw httpError(400, 'Không tìm thấy môn video');
  const wanted = (Array.isArray(body.lessonUnitIds) ? body.lessonUnitIds : [])
    .map(String)
    .filter((value) => mongoose.Types.ObjectId.isValid(value))
    .slice(0, 50);
  const units = wanted.length
    ? await LessonUnit.find({ _id: { $in: wanted }, subjectId }).select('_id').lean()
    : [];
  return { lessonSubjectId: subjectId, lessonUnitIds: units.map((unit) => unit._id) };
}

async function createTopic(body) {
  const topic = await DailyPracticeTopic.create({ ...topicInput(body, { isCreate: true }), ...(await lessonLinkInput(body)) });
  pathService.invalidateCurriculumPathCache?.();
  return topicView(topic.toObject());
}

async function updateTopic(id, body) {
  const update = { ...topicInput(body), ...(await lessonLinkInput(body)) };
  const topic = await DailyPracticeTopic.findByIdAndUpdate(requireId(id, 'Chủ đề'), { $set: update }, { new: true }).lean();
  if (!topic) throw httpError(404, 'Không tìm thấy chủ đề');
  pathService.invalidateCurriculumPathCache?.();
  const counts = await questionCounts([topic._id]);
  return topicView(topic, counts.get(String(topic._id)));
}

async function deleteTopic(id) {
  const topicId = requireId(id, 'Chủ đề');
  const topic = await DailyPracticeTopic.findByIdAndDelete(topicId);
  if (!topic) throw httpError(404, 'Không tìm thấy chủ đề');
  const { deletedCount } = await DailyPracticeQuestion.deleteMany({ topicId });
  const units = await DailyPracticeUnit.deleteMany({ topicId });
  const progress = await DailyPracticePathProgress.deleteMany({ topicId });
  pathService.invalidateCurriculumPathCache?.();
  return {
    name: topic.name,
    deletedQuestions: deletedCount || 0,
    deletedUnits: units.deletedCount || 0,
    deletedProgress: progress.deletedCount || 0,
  };
}

// ── Admin: câu hỏi ──────────────────────────────────────────────────────────
async function listQuestions({ topicId, difficulty, type, status, unitId, forTestOut, nodeKey, limit, offset } = {}) {
  const filter = { topicId: requireId(topicId, 'Chủ đề') };
  if (rules.DIFFICULTIES.includes(difficulty)) filter.difficulty = difficulty;
  if (rules.TYPES.includes(type)) filter.type = type;
  if (status === 'draft' || status === 'published') filter.status = status;
  if (unitId === 'none') filter.unitId = null;
  else if (mongoose.Types.ObjectId.isValid(String(unitId || ''))) filter.unitId = new mongoose.Types.ObjectId(String(unitId));
  if (forTestOut === 'true' || forTestOut === true) filter.forTestOut = true;
  else if (forTestOut === 'false' || forTestOut === false) filter.forTestOut = { $ne: true };
  if (nodeKey === '__unit__') filter.nodeKey = { $in: ['', null] };
  else if (String(nodeKey || '').trim()) filter.nodeKey = String(nodeKey).trim();
  const pageSize = Number.isFinite(Number(limit)) && Number(limit) > 0
    ? Math.min(500, Math.floor(Number(limit)))
    : 500;
  const skip = Number.isFinite(Number(offset)) && Number(offset) > 0
    ? Math.floor(Number(offset))
    : 0;
  const questions = await DailyPracticeQuestion.find(filter)
    .sort({ status: 1, updatedAt: -1 })
    .skip(skip)
    .limit(pageSize)
    .lean();
  return questions.map(questionAdminView);
}

async function createQuestion(body, userId) {
  const topicId = requireId(body?.topicId, 'Chủ đề');
  if (!await DailyPracticeTopic.exists({ _id: topicId })) throw httpError(404, 'Không tìm thấy chủ đề');
  const doc = rules.validateQuestion(body);
  const status = body?.status === 'draft' ? 'draft' : 'published';
  rules.assertExplanationForPublish(doc, status);
  const unitId = await pathService.resolveQuestionUnit(topicId, body?.unitId);
  const forTestOut = Boolean(unitId && body?.forTestOut === true);
  const nodeKey = unitId && !forTestOut ? String(body?.nodeKey || '').trim().slice(0, 40) : '';
  const question = await DailyPracticeQuestion.create({
    ...doc,
    topicId,
    unitId,
    nodeKey,
    forTestOut,
    status,
    source: 'manual',
    createdBy: mongoose.Types.ObjectId.isValid(String(userId || '')) ? userId : null,
  });
  pathService.invalidateCurriculumPathCache?.();
  return questionAdminView(question.toObject());
}

async function updateQuestion(id, body) {
  const questionId = requireId(id, 'Câu hỏi');
  const existing = await DailyPracticeQuestion.findById(questionId).lean();
  if (!existing) throw httpError(404, 'Không tìm thấy câu hỏi');
  const onlyStatus = body && Object.keys(body).length === 1 && 'status' in body;
  const set = onlyStatus ? {} : rules.validateQuestion({ ...existing, ...body });
  if (body?.status === 'draft' || body?.status === 'published') set.status = body.status;
  const nextStatus = set.status || existing.status;
  const merged = { ...existing, ...set };
  rules.assertExplanationForPublish(merged, nextStatus);
  if (!onlyStatus && body?.topicId) {
    const topicId = requireId(body.topicId, 'Chủ đề');
    if (!await DailyPracticeTopic.exists({ _id: topicId })) throw httpError(404, 'Không tìm thấy chủ đề');
    set.topicId = topicId;
  }
  if (!onlyStatus) {
    const targetTopic = set.topicId || existing.topicId;
    if (body && Object.prototype.hasOwnProperty.call(body, 'unitId')) {
      set.unitId = await pathService.resolveQuestionUnit(targetTopic, body.unitId);
    } else if (set.topicId && String(set.topicId) !== String(existing.topicId)) {
      set.unitId = null;
    }
    const nextUnitId = Object.prototype.hasOwnProperty.call(set, 'unitId') ? set.unitId : existing.unitId;
    if (body && Object.prototype.hasOwnProperty.call(body, 'forTestOut')) {
      set.forTestOut = Boolean(nextUnitId && body.forTestOut === true);
    } else if (!nextUnitId) {
      set.forTestOut = false;
    }
    const nextTestOut = Object.prototype.hasOwnProperty.call(set, 'forTestOut') ? set.forTestOut : existing.forTestOut;
    if (!nextUnitId || nextTestOut) {
      set.nodeKey = '';
    } else if (body && Object.prototype.hasOwnProperty.call(body, 'nodeKey')) {
      set.nodeKey = String(body.nodeKey || '').trim().slice(0, 40);
    }
  }
  const unset = {};
  for (const [key, value] of Object.entries(set)) {
    if (value === undefined) {
      unset[key] = 1;
      delete set[key];
    }
  }
  const question = await DailyPracticeQuestion.findByIdAndUpdate(
    questionId,
    { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    { new: true },
  ).lean();
  pathService.invalidateCurriculumPathCache?.();
  return questionAdminView(question);
}

async function deleteQuestion(id) {
  const result = await DailyPracticeQuestion.deleteOne({ _id: requireId(id, 'Câu hỏi') });
  if (!result.deletedCount) throw httpError(404, 'Không tìm thấy câu hỏi');
  pathService.invalidateCurriculumPathCache?.();
  return { deleted: true };
}

async function publishDrafts(topicId) {
  const tid = requireId(topicId, 'Chủ đề');
  const drafts = await DailyPracticeQuestion.find({ topicId: tid, status: 'draft' }).lean();
  const missing = drafts.filter((q) => String(q.explanation || '').trim().length < rules.EXPLANATION_MIN_LEN);
  if (missing.length) {
    throw httpError(400, `${missing.length} câu nháp chưa có Giải thích chi tiết. Mở sửa và điền phần Giải thích (khác Gợi ý) trước khi xuất bản.`);
  }
  const dupHint = drafts.filter((q) => {
    const explain = String(q.explanation || '').trim();
    const hint = String(q.hint || '').trim();
    return hint && explain.toLocaleLowerCase('vi') === hint.toLocaleLowerCase('vi');
  });
  if (dupHint.length) {
    throw httpError(400, `${dupHint.length} câu nháp có Giải thích trùng Gợi ý. Hãy viết giải thích chi tiết riêng.`);
  }
  const { modifiedCount } = await DailyPracticeQuestion.updateMany(
    { topicId: tid, status: 'draft' },
    { $set: { status: 'published' } },
  );
  pathService.invalidateCurriculumPathCache?.();
  return { published: modifiedCount || 0 };
}

// ── Học viên ────────────────────────────────────────────────────────────────
async function getProfile(studentId) {
  if (!studentId) return null;
  await refillDailyXp(studentId);
  return DailyPracticeProfile.findOne({ studentId }).lean();
}

/** Đặt ví về mức gói theo chu kỳ (mỗi ngày, mỗi tháng hoặc không reset). */
async function refillDailyXp(studentId) {
  const today = learningGoalService.vnDayKey();
  const giaSuTinHoc24hClassService = require('./giaSuTinHoc24hClassService');
  const [xpConfig, student, ownedClassSummary] = await Promise.all([
    subscriptionService.getXpConfig(),
    Student.findById(studentId).select('subscription freePortal').lean(),
    giaSuTinHoc24hClassService.getStudentOwnedClassXpSummary(studentId).catch(() => null),
  ]);
  const status = subscriptionService.statusOf(student, new Date(), xpConfig, ownedClassSummary);
  const allowance = rules.allowanceForSubscription(status, student, xpConfig);
  const isMeetActive = status.meetLifetime || ((status.state === 'active' || status.state === 'expiring') && status.plan !== 'lifetime');
  const hasOwnedClass = Boolean(status.hasOwnedClass || status.state === 'course');
  if (isMeetActive || hasOwnedClass) {
    const { unlockFreePortal } = require('./freePortal');
    await unlockFreePortal(studentId);
  }

  const resetCycle = xpConfig.resetCycle || 'daily';
  let periodKey = today;
  let isSamePeriod = false;

  let profile = await DailyPracticeProfile.findOne({ studentId }).lean();

  if (resetCycle === 'daily') {
    periodKey = today;
    isSamePeriod = Boolean(profile) && String(profile.xpAllowanceDay || '') === periodKey;
  } else if (resetCycle === 'monthly') {
    periodKey = today.slice(0, 7); // YYYY-MM
    isSamePeriod = Boolean(profile) && String(profile.xpAllowanceDay || '').slice(0, 7) === periodKey;
  } else if (resetCycle === 'never') {
    periodKey = 'never';
    isSamePeriod = Boolean(profile?.xpAllowanceDay);
  }

  if (!profile) {
    const lmsDoc = await LmsLearnerProgress.findOne({ studentId }).select('xpTotal').lean().catch(() => null);
    const seedStudyXp = Math.max(0, Number(lmsDoc?.xpTotal) || 0);
    try {
      return await DailyPracticeProfile.create({
        studentId,
        xpTotal: allowance,
        dailyXp: allowance,
        purchasedXp: 0,
        studyXpTotal: seedStudyXp,
        xpBrokeDay: '',
        xpAllowanceDay: periodKey,
        xpAllowanceAmount: allowance,
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
      profile = await DailyPracticeProfile.findOne({ studentId }).lean();
    }
  }
  const next = rules.applyDailyAllowance(profile, periodKey, allowance, isSamePeriod);
  const needsStudyInit = profile.studyXpTotal == null;
  if (!next.changed && !needsStudyInit) return profile;

  let initStudyXp = null;
  if (needsStudyInit) {
    const lmsDoc = await LmsLearnerProgress.findOne({ studentId }).select('xpTotal').lean().catch(() => null);
    initStudyXp = Math.max(0, Number(lmsDoc?.xpTotal) || 0) + Math.max(0, Number(next.migratedExcessStudyXp) || 0);
  }

  if (!next.changed && needsStudyInit) {
    const initialized = await DailyPracticeProfile.findOneAndUpdate(
      { studentId, $or: [{ studyXpTotal: null }, { studyXpTotal: { $exists: false } }] },
      { $set: { studyXpTotal: initStudyXp } },
      { new: true },
    ).lean();
    return initialized || DailyPracticeProfile.findOne({ studentId }).lean();
  }

  const filter = next.sameDayClamp
    ? {
      studentId,
      xpAllowanceDay: profile.xpAllowanceDay,
      dailyXp: { $gt: allowance },
    }
    : next.sameDayUpgrade
      ? {
        studentId,
        xpAllowanceDay: profile.xpAllowanceDay,
        $or: [
          { xpAllowanceAmount: { $lt: allowance } },
          { xpAllowanceAmount: null },
          { xpAllowanceAmount: { $exists: false } },
        ],
      }
      : next.sameDayDowngrade
        ? {
          studentId,
          xpAllowanceDay: profile.xpAllowanceDay,
          $or: [
            { xpAllowanceAmount: { $gt: allowance } },
            { xpAllowanceAmount: null },
            { xpAllowanceAmount: { $exists: false } },
          ],
        }
        : {
          studentId,
          $or: [
            { xpAllowanceDay: { $ne: periodKey } },
            { xpAllowanceDay: null },
            { xpAllowanceDay: { $exists: false } },
          ],
        };
  const setFields = {
    xpTotal: next.xpTotal,
    dailyXp: next.dailyXp,
    purchasedXp: next.purchasedXp,
    xpBrokeDay: next.xpBrokeDay,
    xpAllowanceDay: periodKey,
    xpAllowanceAmount: next.xpAllowanceAmount,
  };
  if (needsStudyInit) {
    setFields.studyXpTotal = initStudyXp;
  }
  const updateDoc = { $set: setFields };
  if (!needsStudyInit && next.migratedExcessStudyXp > 0 && Number(profile.studyXpTotal) === 0) {
    updateDoc.$inc = { studyXpTotal: next.migratedExcessStudyXp };
  }
  const updated = await DailyPracticeProfile.findOneAndUpdate(
    filter,
    updateDoc,
    { new: true },
  ).lean();
  return updated || DailyPracticeProfile.findOne({ studentId }).lean();
}

async function sumRecoveryXpEarnedToday(studentId, day = learningGoalService.vnDayKey()) {
  const rows = await DailyPracticeSession.find({
    studentId,
    status: 'finished',
    mode: 'path',
    recovery: true,
    day,
  }).select('xp bonusXp').lean();
  return rows.reduce((sum, row) => sum + Math.max(0, (Number(row.xp) || 0) + (Number(row.bonusXp) || 0)), 0);
}

/** XP luyện hôm nay (mọi lượt hoàn thành + XP học bài + mở rương) — hero / quest, không dùng cho sidebar. */
async function sumTodayPracticeDisplayXp(studentId, day = learningGoalService.vnDayKey(), { includeQuestBonus = true } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const dayStart = new Date(`${day}T00:00:00.000+07:00`);
  const validDay = Number.isFinite(dayStart.getTime());
  const dayEnd = validDay ? new Date(dayStart.getTime() + 86400000) : null;
  const grantFilter = includeQuestBonus
    ? { $ne: 'welcome' }
    : { $nin: ['welcome', 'daily_quest'] };
  const [rows, studyGrants, chestCount] = await Promise.all([
    DailyPracticeSession.find({
      studentId: sid,
      status: 'finished',
      day,
    }).select('xp bonusXp stakeXp mode status recovery answers testOut review').lean(),
    validDay
      ? LmsXpGrant.find({
        studentId: sid,
        reason: grantFilter,
        createdAt: { $gte: dayStart, $lt: dayEnd },
      }).select('amount').lean()
      : Promise.resolve([]),
    validDay
      ? DailyPracticePathProgress.countDocuments({
        studentId: sid,
        chestClaimedAt: { $gte: dayStart, $lt: dayEnd },
      })
      : Promise.resolve(0),
  ]);
  const sessionXp = rows.reduce((sum, row) => sum + rules.sessionTodayDisplayXp(row), 0);
  const studyXp = studyGrants.reduce((sum, row) => sum + Math.max(0, Number(row?.amount) || 0), 0);
  const chestXp = (Number(chestCount) || 0) * rules.UNIT_CHEST_REWARD_XP;
  return Math.max(0, sessionXp + studyXp + chestXp);
}

const DAILY_QUESTS = Object.freeze([
  Object.freeze({ id: 'quiz', key: 'quiz', target: 10, rewardXp: 20 }),
  Object.freeze({ id: 'video', key: 'video', target: 1, rewardXp: 15 }),
  Object.freeze({ id: 'xp', key: 'xp50', target: 50, rewardXp: 25 }),
]);

function normalizeDailyQuestId(rawId) {
  const s = String(rawId || '').trim().toLowerCase();
  if (s === 'xp50') return 'xp';
  return DAILY_QUESTS.some((q) => q.id === s) ? s : '';
}

function dailyQuestSourceKey(quest, studentId, day) {
  return `daily_quest:${quest.key}:${studentId}:${day}`;
}

async function getClaimedDailyQuestIds(studentId, day = learningGoalService.vnDayKey()) {
  if (!mongoose.Types.ObjectId.isValid(String(studentId || '')) || !day) return [];
  const keyToId = new Map(DAILY_QUESTS.map((q) => [dailyQuestSourceKey(q, studentId, day), q.id]));
  const rows = await LmsXpGrant.find({
    studentId,
    reason: 'daily_quest',
    sourceKey: { $in: [...keyToId.keys()] },
  }).select('sourceKey').lean();
  const ids = [];
  for (const row of rows) {
    const id = keyToId.get(row.sourceKey);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Cộng thưởng XP nhiệm vụ hằng ngày khi học viên bấm mở rương (chống nhận trùng theo sourceKey). */
async function claimDailyQuest(studentId, rawQuestId) {
  const sid = requireId(studentId, 'Học viên');
  const questId = normalizeDailyQuestId(rawQuestId);
  const quest = DAILY_QUESTS.find((q) => q.id === questId);
  if (!quest) throw httpError(400, 'Nhiệm vụ không hợp lệ');

  const day = learningGoalService.vnDayKey();
  const [goalData, todaySessions, todayXpBefore, claimedBefore, recoveryEarned] = await Promise.all([
    learningGoalService.getLearningGoal(sid).catch(() => null),
    DailyPracticeSession.countDocuments({ studentId: sid, status: 'finished', day }),
    sumTodayPracticeDisplayXp(sid, day),
    getClaimedDailyQuestIds(sid, day),
    sumRecoveryXpEarnedToday(sid, day),
  ]);
  const todayVideos = goalData?.progress?.todayVideos || 0;
  const todayQuestions = Math.max(
    goalData?.progress?.todayQuestions || 0,
    (todaySessions || 0) * rules.SESSION_SIZE,
  );
  const todayMinutes = goalData?.progress?.todayMinutes || 0;

  if (claimedBefore.includes(quest.id)) {
    const latestProfile = await getProfile(sid);
    return {
      questId: quest.id,
      xp: 0,
      rewardXp: quest.rewardXp,
      already: true,
      claimedDailyQuestIds: claimedBefore,
      profileXp: rules.clampXp(latestProfile?.xpTotal),
      studyXpTotal: rules.clampXp(latestProfile?.studyXpTotal),
      todayXp: todayXpBefore,
      stats: {
        ...profileView(latestProfile, day, recoveryEarned),
        todaySessions,
        todayXp: todayXpBefore,
        todayVideos,
        todayQuestions,
        todayMinutes,
        claimedDailyQuestIds: claimedBefore,
      },
    };
  }

  if (quest.id === 'quiz' && todayQuestions < quest.target) {
    throw httpError(400, 'Bạn cần hoàn thành 10 câu trắc nghiệm hôm nay trước khi mở rương');
  }
  if (quest.id === 'video' && todayVideos < quest.target) {
    throw httpError(400, 'Bạn cần xem xong 1 video bài học hôm nay trước khi mở rương');
  }
  if (quest.id === 'xp' && todayXpBefore < quest.target) {
    throw httpError(400, 'Bạn cần kiếm đủ 50 XP hôm nay trước khi mở rương');
  }

  const lmsProgressService = require('./lmsProgressService');
  const grantRes = await lmsProgressService.grantXp({
    studentId: sid,
    amount: quest.rewardXp,
    reason: 'daily_quest',
    sourceKey: dailyQuestSourceKey(quest, sid, day),
    countsForStreak: false,
  });
  const granted = grantRes?.granted !== false;

  const [latestProfile, todayXp, claimedDailyQuestIds] = await Promise.all([
    getProfile(sid),
    sumTodayPracticeDisplayXp(sid, day),
    getClaimedDailyQuestIds(sid, day),
  ]);

  return {
    questId: quest.id,
    xp: granted ? quest.rewardXp : 0,
    rewardXp: quest.rewardXp,
    already: !granted,
    claimedDailyQuestIds,
    profileXp: rules.clampXp(latestProfile?.xpTotal),
    studyXpTotal: rules.clampXp(latestProfile?.studyXpTotal),
    todayXp,
    stats: {
      ...profileView(latestProfile, day, recoveryEarned),
      todaySessions,
      todayXp,
      todayVideos,
      todayQuestions,
      todayMinutes,
      claimedDailyQuestIds,
    },
  };
}

/** Cộng thưởng XP nhiệm vụ hằng ngày (tối đa 1 lần/nhiệm vụ/ngày theo sourceKey). */
async function syncDailyQuestRewards(
  studentId,
  day,
  { todayQuestions = 0, todayVideos = 0, baseTodayXp = 0, hasPaidOrPathActivity = false } = {},
) {
  if (!mongoose.Types.ObjectId.isValid(String(studentId || '')) || !day) return;
  const lmsProgressService = require('./lmsProgressService');
  const grants = [];
  if (todayQuestions >= 10 && hasPaidOrPathActivity) {
    grants.push(lmsProgressService.grantXp({
      studentId,
      amount: 20,
      reason: 'daily_quest',
      sourceKey: `daily_quest:quiz:${studentId}:${day}`,
      countsForStreak: false,
    }));
  }
  if (todayVideos >= 1) {
    grants.push(lmsProgressService.grantXp({
      studentId,
      amount: 15,
      reason: 'daily_quest',
      sourceKey: `daily_quest:video:${studentId}:${day}`,
      countsForStreak: false,
    }));
  }
  if (baseTodayXp >= 50) {
    grants.push(lmsProgressService.grantXp({
      studentId,
      amount: 25,
      reason: 'daily_quest',
      sourceKey: `daily_quest:xp50:${studentId}:${day}`,
      countsForStreak: false,
    }));
  }
  if (grants.length) {
    await Promise.all(grants);
  }
}

function profileView(profile, today, recoveryXpEarnedToday = 0) {
  const status = rules.streakStatus(profile, today);
  const xpTotal = rules.clampXp(profile?.xpTotal);
  const studyXpTotal = rules.clampXp(profile?.studyXpTotal);
  const allowance = Number(profile?.xpAllowanceAmount) > 0 ? Number(profile.xpAllowanceAmount) : rules.DAILY_ALLOWANCE_XP;
  const doubleXpMs = profile?.doubleXpUntil ? new Date(profile.doubleXpUntil).getTime() : 0;
  const doubleXpRemainingSec = Number.isFinite(doubleXpMs) && doubleXpMs > Date.now()
    ? Math.ceil((doubleXpMs - Date.now()) / 1000)
    : 0;
  const doubleXpActive = doubleXpRemainingSec > 0;
  const canRecoverStreak = rules.canRecoverBrokenStreak(profile, today);
  const recoverableStreakDays = canRecoverStreak ? (Number(profile?.streak) || 0) : 0;
  const ownedMascotIds = rules.normalizeOwnedMascotIds(profile?.ownedMascotAccessories);
  const normalizedEquipped = rules.normalizeMascotId(profile?.equippedMascotAccessory);
  const equippedMascotId = ownedMascotIds.includes(normalizedEquipped)
    ? normalizedEquipped
    : rules.DEFAULT_MASCOT_ID;

  return {
    xpTotal,
    studyXpTotal,
    xpEmpty: false,
    recoveryXpEarnedToday,
    recoveryXpRemainingToday: Math.max(0, rules.RECOVERY_DAILY_CAP_XP - recoveryXpEarnedToday),
    recoveryDailyCapXp: rules.RECOVERY_DAILY_CAP_XP,
    dailyRefillXp: allowance,
    dailyAllowanceXp: allowance,
    todayXpCap: allowance,
    dailyXp: rules.clampXp(profile?.dailyXp),
    purchasedXp: rules.clampXp(profile?.purchasedXp),
    xpRefillsTomorrow: false,
    streak: rules.liveStreak(profile, today),
    bestStreak: profile?.bestStreak || 0,
    playedToday: profile?.lastPlayedDay === today,
    sessionsCount: profile?.sessionsCount || 0,
    streakState: status.state,
    lostStreak: status.lostStreak,
    missedDays: status.missedDays,
    freezeProtected: Boolean(status.freezeProtected),
    streakFreezeCount: Math.max(0, Number(profile?.streakFreezeCount) || 0),
    doubleXpUntil: doubleXpActive ? new Date(doubleXpMs).toISOString() : null,
    doubleXpActive,
    doubleXpRemainingSec,
    ownedMascotIds,
    equippedMascotId,
    ownedMascotAccessories: ownedMascotIds,
    equippedMascotAccessory: equippedMascotId,
    microGoalMinutes: [5, 10, 15, 20].includes(Number(profile?.microGoalMinutes))
      ? Number(profile.microGoalMinutes)
      : null,
    streakReminderEnabled: typeof profile?.streakReminderEnabled === 'boolean'
      ? profile.streakReminderEnabled
      : null,
    canRecoverStreak,
    recoverableStreakDays,
    checkpointFailPenalty: rules.CHECKPOINT_FAIL_PENALTY,
    sessionStakeXp: rules.SESSION_STAKE_XP,
    perQuestionStakeXp: rules.QUESTION_STAKE_XP,
    xpPacks: rules.XP_PACKS,
  };
}

/** Cộng/trừ XP hồ sơ, không âm. Tách biệt ví quy định (dailyXp + purchasedXp) và studyXpTotal. */
async function adjustProfileXp(studentId, delta, { source = 'reward' } = {}) {
  await refillDailyXp(studentId);
  const amount = Math.round(Number(delta) || 0);
  let profile = await DailyPracticeProfile.findOne({ studentId }).lean();
  if (!profile) {
    try {
      const created = await DailyPracticeProfile.create({
        studentId,
        xpTotal: 0,
        dailyXp: 0,
        purchasedXp: 0,
        studyXpTotal: 0,
      });
      profile = created.toObject();
    } catch (err) {
      if (err?.code !== 11000) throw err;
      profile = await DailyPracticeProfile.findOne({ studentId }).lean();
    }
  }
  if (!amount) return profile;
  if (source === 'reward' && amount > 0) {
    return DailyPracticeProfile.findOneAndUpdate(
      { studentId },
      { $inc: { studyXpTotal: amount } },
      { returnDocument: 'after' },
    ).lean();
  }
  if (source === 'purchase' && amount > 0) {
    const updated = await DailyPracticeProfile.findOneAndUpdate(
      { studentId },
      { $inc: { purchasedXp: amount, xpTotal: amount } },
      { returnDocument: 'after' },
    ).lean();
    if (updated && updated.xpTotal >= rules.SESSION_STAKE_XP && updated.xpBrokeDay) {
      return DailyPracticeProfile.findOneAndUpdate(
        { studentId, xpTotal: { $gte: rules.SESSION_STAKE_XP } },
        { $set: { xpBrokeDay: '' } },
        { returnDocument: 'after' },
      ).lean();
    }
    return updated;
  }
  const today = learningGoalService.vnDayKey();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const current = attempt === 0 ? profile : await DailyPracticeProfile.findOne({ studentId }).lean();
    if (!current) return null;
    const next = rules.applyXpDelta(current, amount, source);
    if ((source === 'stake_refund' || source === 'refund') && amount > 0) {
      const cap = Number(current?.xpAllowanceAmount) > 0 ? Number(current.xpAllowanceAmount) : rules.DAILY_ALLOWANCE_XP;
      if (next.dailyXp > cap) {
        const overflow = next.dailyXp - cap;
        next.dailyXp = cap;
        next.purchasedXp += overflow;
        next.xpTotal = next.dailyXp + next.purchasedXp;
      }
    }
    const broke = next.xpTotal < rules.SESSION_STAKE_XP;
    const saved = await DailyPracticeProfile.findOneAndUpdate(
      { studentId, dailyXp: current.dailyXp, purchasedXp: current.purchasedXp },
      {
        $set: {
          xpTotal: next.xpTotal,
          dailyXp: next.dailyXp,
          purchasedXp: next.purchasedXp,
          studyXpTotal: next.studyXpTotal,
          xpBrokeDay: broke ? today : '',
        },
      },
      { returnDocument: 'after' },
    ).lean();
    if (saved) return saved;
  }
  return DailyPracticeProfile.findOne({ studentId }).lean();
}

async function enrichXpInsufficientError(studentId, err) {
  if (!err) return err;
  const giaSuTinHoc24hClassService = require('./giaSuTinHoc24hClassService');
  const [student, xpConfig, ownedClassSummary] = await Promise.all([
    Student.findById(studentId).select('subscription freePortal').lean(),
    subscriptionService.getXpConfig(),
    giaSuTinHoc24hClassService.getStudentOwnedClassXpSummary(studentId).catch(() => null),
  ]);
  const subStatus = subscriptionService.statusOf(student, new Date(), xpConfig, ownedClassSummary);
  const isFreeTier = Boolean(subStatus?.freeTier);
  const suggestedAction = isFreeTier ? 'upgrade_plan' : 'buy_xp';
  err.code = err.code || 'XP_EMPTY';
  err.isFreeTier = isFreeTier;
  err.suggestedAction = suggestedAction;
  return { err, isFreeTier, suggestedAction };
}

/**
 * Kiểm tra XP trước khi vào lượt.
 * - Lượt mới / cược: bắt buộc số XP trong ví quy định (xpTotal) phải ≥ stake thì mới được làm.
 */
async function assertCanSpendXp(studentId, { recovery = false, stake = rules.SESSION_STAKE_XP } = {}) {
  const profile = await getProfile(studentId);
  const xpTotal = rules.clampXp(profile?.xpTotal);
  const need = Math.max(0, Number(stake) || rules.SESSION_STAKE_XP);
  const allowance = Number(profile?.xpAllowanceAmount) > 0 ? Number(profile.xpAllowanceAmount) : rules.DAILY_ALLOWANCE_XP;

  if (xpTotal >= need) return { profile, stakeXp: need };

  const baseErr = httpError(402, '');
  baseErr.needXp = need;
  baseErr.currentXp = xpTotal;
  const { isFreeTier } = await enrichXpInsufficientError(studentId, baseErr);
  baseErr.message = isFreeTier
    ? `Không đủ Ví XP quy định để làm bài này (Cần ${need} XP · Bạn đang có ${xpTotal} XP). Tài khoản miễn phí bị giới hạn ${allowance} XP/ngày — vui lòng đăng ký gói tháng/năm để nhận thêm XP mỗi ngày!`
    : `Không đủ Ví XP quy định để làm bài này (Cần ${need} XP · Bạn đang có ${xpTotal} XP). Vui lòng mua thêm gói XP để tiếp tục (hoặc đợi ngày mai nhận lại ${allowance} XP).`;
  throw baseErr;
}

/** Tạo session + trừ stake (nếu có). */
async function createStakedSession(fields, { stakeXp = 0 } = {}) {
  const session = await DailyPracticeSession.create({
    ...fields,
    stakeXp,
    recovery: fields.recovery === true,
  });
  let profileXp = 0;
  if (stakeXp > 0) {
    const profile = await adjustProfileXp(fields.studentId, -stakeXp, { source: 'spend' });
    profileXp = rules.clampXp(profile?.xpTotal);
  } else {
    const profile = await getProfile(fields.studentId);
    profileXp = rules.clampXp(profile?.xpTotal);
  }
  return { session, profileXp, stakeXp };
}

/** Số học viên đã hoàn thành ít nhất một lượt hôm nay (tạo động lực thi đua). */
async function countTodayPlayers(today) {
  const [row] = await DailyPracticeSession.aggregate([
    { $match: { status: 'finished', day: today } },
    { $group: { _id: '$studentId' } },
    { $count: 'n' },
  ]);
  return row?.n || 0;
}

async function getOverview(studentId) {
  const sid = requireId(studentId, 'Học viên');
  const today = learningGoalService.vnDayKey();
  const lmsProgressService = require('./lmsProgressService');
  const topics = await DailyPracticeTopic.find({ active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const [freeCounts, student, lmsSettings, todaySessions, todayPlayers, recoveryEarned, goalData] = await Promise.all([
    questionCounts(topics.map((topic) => topic._id), { freeOnly: true }),
    Student.findById(sid).select('_id name studentCode freePortal accountType').lean(),
    lmsProgressService.loadSettings(),
    DailyPracticeSession.countDocuments({ studentId: sid, status: 'finished', day: today }),
    countTodayPlayers(today),
    sumRecoveryXpEarnedToday(sid, today),
    learningGoalService.getLearningGoal(sid).catch(() => null),
  ]);
  const isGiaSuTinHoc24h = Boolean(student && (student.accountType === 'dewskill' || student.freePortal === true));
  const todayVideos = goalData?.progress?.todayVideos || 0;
  const todayQuestions = Math.max(
    goalData?.progress?.todayQuestions || 0,
    (todaySessions || 0) * rules.SESSION_SIZE,
  );
  const todayMinutes = goalData?.progress?.todayMinutes || 0;
  const [rawProfile, todayXp, claimedDailyQuestIds, xpConfig, ownedClassSummary, referralConfig] = await Promise.all([
    getProfile(sid),
    sumTodayPracticeDisplayXp(sid, today),
    getClaimedDailyQuestIds(sid, today),
    subscriptionService.getXpConfig(),
    require('./giaSuTinHoc24hClassService').getStudentOwnedClassXpSummary(sid).catch(() => null),
    referralConfigService.getReferralConfig().catch(() => null),
  ]);
  const subStatus = subscriptionService.statusOf(student || {}, new Date(), xpConfig, ownedClassSummary);
  const isFreeTier = Boolean(subStatus?.freeTier);
  const profile = await ensureSpacedQueue(sid, rawProfile, today);
  const spacedRepetition = spacedSummaryFromQueue(profile?.spacedQueue, today);
  const referral = referralSummaryView(profile, student || { _id: sid }, referralConfig);
  return {
    accountType: isGiaSuTinHoc24h ? 'dewskill' : 'center',
    allowedPracticeMode: isGiaSuTinHoc24h ? 'path' : 'free',
    /** Luyện tự do: chỉ câu chưa xếp chặng (không dùng câu lộ trình). */
    topics: topics
      .map((topic) => topicView(topic, freeCounts.get(String(topic._id))))
      .map(({ counts, ...topic }) => ({ ...topic, counts: { easy: counts.easy, medium: counts.medium, hard: counts.hard } }))
      .filter((topic) => topic.counts.easy + topic.counts.medium + topic.counts.hard > 0),
    stats: {
      ...profileView(profile, today, recoveryEarned),
      xpPacks: await listXpPacks(),
      aiQuestionCostXp: subStatus.aiQuestionCostXp ?? xpConfig.aiQuestionCostXp ?? 10,
      aiImageCostXp: subStatus.aiImageCostXp ?? xpConfig.aiImageCostXp ?? 20,
      isFreeTier,
      suggestedAction: isFreeTier ? 'upgrade_plan' : 'buy_xp',
      hasOwnedClass: Boolean(subStatus.hasOwnedClass),
      ownedClassName: String(subStatus.ownedClassName || ''),
      ownedClassDailyXp: Number(subStatus.ownedClassDailyXp) || 0,
      todaySessions,
      todayXp,
      todayVideos,
      todayQuestions,
      todayMinutes,
      todayPlayers,
      claimedDailyQuestIds,
      spacedRepetition,
      referral,
    },
    claimedDailyQuestIds,
    spacedRepetition,
    referral,
  };
}

/** Luyện tự do: chỉ lấy câu published chưa gắn chặng lộ trình. */
async function pickQuestions(topicId, difficulty) {
  const base = { topicId, status: 'published', unitId: null };
  const picked = await DailyPracticeQuestion.aggregate([
    { $match: { ...base, difficulty } },
    { $sample: { size: rules.SESSION_SIZE } },
  ]);
  if (picked.length < rules.SESSION_SIZE) {
    const more = await DailyPracticeQuestion.aggregate([
      { $match: { ...base, difficulty: { $ne: difficulty } } },
      { $sample: { size: rules.SESSION_SIZE - picked.length } },
    ]);
    picked.push(...more);
  }
  return picked;
}

async function startPathSession(studentId, { unitId, step, nodeKey, testOut }) {
  const sid = requireId(studentId, 'Học viên');
  const prepared = await pathService.preparePathSession(sid, { unitId, step, nodeKey, testOut });
  const stepCompleted = Boolean(prepared.pathInfo.stepCompleted) && !testOut;
  const qCount = prepared.questions.length;
  const stakeNeed = testOut ? rules.TEST_OUT_XP : rules.sessionStakeTotal(qCount);
  const review = stepCompleted; // Bước đã xong thì chỉ là ôn lại (không mất stake, không nhận XP ví)
  const recovery = false;
  const stakeDeductAtStart = 0;
  const sessionQuestions = prepared.questions;
  const pv = prepared.practiceVideo || null;
  const { session, profileXp } = await createStakedSession({
    studentId: sid,
    topicId: prepared.topic._id,
    difficulty: prepared.difficulty,
    mode: 'path',
    unitId: prepared.unit._id,
    step,
    pathNodeKey: prepared.pathInfo.pathNodeKey,
    testOut: Boolean(testOut),
    practiceVideoId: pv?.id || '',
    practiceVideoRequiredAfterIndex: pv ? pv.insertIndex : -1,
    questionIds: sessionQuestions.map((q) => q._id),
    recovery: false,
    review,
  }, { stakeXp: stakeDeductAtStart });
  const questionsPayload = sessionQuestions.map((q) => rules.publicQuestion(q));
  if (pv) {
    const insertAt = Math.max(0, Math.min(pv.insertIndex, questionsPayload.length));
    questionsPayload.splice(insertAt, 0, {
      id: `video:${pv.id}`,
      type: 'video',
      difficulty: prepared.difficulty,
      prompt: pv.video.title,
      imageUrl: '',
      watched: pv.watched,
      passedCheckIds: pv.passedCheckIds || [],
      video: pv.video,
    });
  }
  const xpOff = review;
  return {
    id: String(session._id),
    mode: 'path',
    recovery: false,
    topic: topicView(prepared.topic),
    difficulty: prepared.difficulty,
    preserveOrder: Boolean(prepared.preserveOrder || pv),
    total: questionsPayload.length,
    questions: questionsPayload,
    path: { ...prepared.pathInfo, recovery, review },
    profileXp,
    review,
    stakeXp: stakeDeductAtStart,
    sessionStakeXp: review ? 0 : stakeNeed,
    perQuestionStakeXp: rules.QUESTION_STAKE_XP,
    testOutRewardXp: testOut ? rules.TEST_OUT_XP : 0,
    mandatory: !recovery && !review && stakeNeed > 0,
    xpDisabled: xpOff,
    checkpointFailPenalty: testOut ? rules.TEST_OUT_XP : rules.CHECKPOINT_FAIL_PENALTY,
  };
}

async function startSession(studentId, { topicId, difficulty, mode, unitId, step, nodeKey, testOut } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const student = await Student.findById(sid).select('_id freePortal accountType').lean();
  if (!student) throw httpError(404, 'Không tìm thấy tài khoản học viên');
  const isGiaSuTinHoc24h = student.accountType === 'dewskill' || student.freePortal === true;
  if (mode === 'path' && !isGiaSuTinHoc24h) {
    throw httpError(403, 'Chế độ luyện tập theo lộ trình chỉ dành cho tài khoản GiaSuTinHoc24h.');
  }
  if (mode !== 'path' && isGiaSuTinHoc24h) {
    throw httpError(403, 'Tài khoản GiaSuTinHoc24h chỉ hỗ trợ luyện tập theo lộ trình.');
  }
  if (mode === 'path') return startPathSession(sid, { unitId, step, nodeKey, testOut: Boolean(testOut) });
  const tid = requireId(topicId, 'Chủ đề');
  if (!rules.DIFFICULTIES.includes(difficulty)) throw httpError(400, 'Độ khó không hợp lệ');
  const topic = await DailyPracticeTopic.findOne({ _id: tid, active: true }).lean();
  if (!topic) throw httpError(404, 'Chủ đề không còn hoạt động');
  const questions = await pickQuestions(tid, difficulty);
  if (!questions.length) throw httpError(404, 'Chủ đề này chưa có câu Luyện tự do (chưa xếp chặng). Hãy soạn câu riêng cho Luyện tự do.');
  // Luyện tự do: tuyệt đối không cược / không cộng trừ XP hồ sơ.
  const profile = await getProfile(sid);
  const shuffledQuestions = rules.shuffle(questions);
  const session = await DailyPracticeSession.create({
    studentId: sid,
    topicId: tid,
    difficulty,
    mode: 'free',
    questionIds: shuffledQuestions.map((q) => q._id),
    stakeXp: 0,
    recovery: false,
  });
  return {
    id: String(session._id),
    topic: topicView(topic),
    difficulty,
    total: shuffledQuestions.length,
    mode: 'free',
    questions: shuffledQuestions.map((q) => rules.publicQuestion(q)),
    profileXp: rules.clampXp(profile?.xpTotal),
    stakeXp: 0,
    sessionStakeXp: 0,
    mandatory: false,
    xpDisabled: true,
    checkpointFailPenalty: 0,
  };
}

/** Bắt đầu phiên Ôn tập ngắt quãng (Spaced Repetition 1-3-7 ngày), tối đa 10 câu, không trừ XP cược. */
async function startSpacedReviewSession(studentId) {
  const sid = requireId(studentId, 'Học viên');
  const today = learningGoalService.vnDayKey();
  const profile = await ensureSpacedQueue(sid, await getProfile(sid), today);
  const queue = Array.isArray(profile?.spacedQueue) ? profile.spacedQueue : [];
  if (!queue.length) throw httpError(400, 'Bạn chưa có câu hỏi nào trong hàng đợi ôn tập.');

  const ranked = [...queue].sort((a, b) => {
    const aDue = !a.dueDay || String(a.dueDay) <= today ? 0 : 1;
    const bDue = !b.dueDay || String(b.dueDay) <= today ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    const dayCmp = String(a.dueDay || '').localeCompare(String(b.dueDay || ''));
    if (dayCmp !== 0) return dayCmp;
    return (Number(b.wrongCount) || 0) - (Number(a.wrongCount) || 0);
  });

  const candidateIds = ranked.map((item) => item.questionId).filter(Boolean);
  const published = await DailyPracticeQuestion.find({
    _id: { $in: candidateIds },
    status: 'published',
  }).lean();
  const qById = new Map(published.map((q) => [String(q._id), q]));

  // Dọn các câu đã bị xóa / ẩn khỏi hàng đợi.
  const validQueue = queue.filter((item) => qById.has(String(item.questionId)));
  if (validQueue.length !== queue.length) {
    await DailyPracticeProfile.updateOne({ studentId: sid }, { $set: { spacedQueue: validQueue } });
  }

  const picked = [];
  for (const item of ranked) {
    const q = qById.get(String(item.questionId));
    if (!q) continue;
    picked.push(q);
    if (picked.length >= rules.SESSION_SIZE) break;
  }
  if (!picked.length) throw httpError(400, 'Hiện chưa có câu hỏi hợp lệ để ôn tập ngắt quãng.');

  const firstQuestion = picked[0];
  const topicDoc = await DailyPracticeTopic.findById(firstQuestion.topicId).lean();
  const difficulty = rules.DIFFICULTIES.includes(firstQuestion.difficulty) ? firstQuestion.difficulty : 'medium';
  const session = await DailyPracticeSession.create({
    studentId: sid,
    topicId: firstQuestion.topicId,
    difficulty,
    mode: 'free',
    review: true,
    spacedReview: true,
    questionIds: picked.map((q) => q._id),
    stakeXp: 0,
    recovery: false,
  });

  return {
    id: String(session._id),
    topic: topicDoc ? topicView(topicDoc) : {
      id: String(firstQuestion.topicId),
      name: 'Ôn tập ngắt quãng',
      icon: 'book',
      color: 'green',
    },
    difficulty,
    total: picked.length,
    mode: 'free',
    review: true,
    spacedReview: true,
    spacedRewardXp: SPACED_REVIEW_REWARD_XP,
    questions: picked.map((q) => rules.publicQuestion(q)),
    profileXp: rules.clampXp(profile?.xpTotal),
    stakeXp: 0,
    sessionStakeXp: 0,
    mandatory: false,
    xpDisabled: true,
    checkpointFailPenalty: 0,
  };
}

const MAX_REFERRALS_PER_STUDENT = 10;
const MAX_REFERRALS_PER_DAY = 2;

function normalizePhoneTokens(student) {
  const tokens = new Set();
  for (const raw of [student?.phone, student?.zalo]) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (!digits) continue;
    if (digits.startsWith('84') && digits.length >= 10) digits = `0${digits.slice(2)}`;
    if (digits.length >= 8) tokens.add(digits);
  }
  return tokens;
}

function collectDeviceFingerprints(student) {
  const fps = new Set();
  if (student?.deviceFingerprint) fps.add(String(student.deviceFingerprint).trim());
  for (const d of student?.knownDevices || []) {
    if (d?.fingerprint) fps.add(String(d.fingerprint).trim());
    for (const sub of d?.fingerprints || []) {
      if (sub) fps.add(String(sub).trim());
    }
  }
  fps.delete('');
  return fps;
}

/** Nhập mã giới thiệu bạn bè: nhận ưu đãi giảm học phí (mặc định 50.000đ) kèm chống tạo nhiều tài khoản ảo. */
async function redeemReferralCode(studentId, rawCode, { io = null } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const cfg = await referralConfigService.getReferralConfig();
  if (!cfg.enabled) {
    throw httpError(403, 'Chương trình giới thiệu bạn bè hiện đang tạm tắt.');
  }
  if (cfg.discountAmountVnd <= 0 && cfg.referrerRewardVnd <= 0) {
    throw httpError(400, 'Mức ưu đãi giới thiệu hiện chưa được cấu hình.');
  }

  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) throw httpError(400, 'Vui lòng nhập mã giới thiệu.');

  const myProfile = await getProfile(sid);
  if (myProfile?.referredByStudentId) {
    throw httpError(409, 'Tài khoản của bạn đã áp dụng mã giới thiệu trước đó.');
  }

  const students = await Student.find({ status: { $nin: ['suspended', 'inactive'] } })
    .select('_id name studentCode phone zalo freePortal +deviceFingerprint +knownDevices')
    .lean();
  const meDoc = students.find((s) => String(s._id) === String(sid)) || { _id: sid };
  const referrer = students.find((s) => {
    const built = buildReferralCode(s);
    const sc = String(s.studentCode || '').trim().toUpperCase();
    return built === code || (sc && sc === code);
  });
  if (!referrer) throw httpError(404, 'Mã giới thiệu không tồn tại hoặc không hợp lệ.');
  if (String(referrer._id) === String(sid)) {
    throw httpError(400, 'Bạn không thể tự nhập mã giới thiệu của chính mình.');
  }

  // 1) Chống giới thiệu chéo (A ↔ B)
  const referrerProfile = await getProfile(referrer._id);
  if (String(referrerProfile?.referredByStudentId || '') === String(sid)) {
    throw httpError(403, 'Hai tài khoản không thể nhập mã giới thiệu chéo cho nhau.');
  }

  // 2) Chống trùng số điện thoại / Zalo
  const myPhones = normalizePhoneTokens(meDoc);
  const refPhones = normalizePhoneTokens(referrer);
  for (const p of myPhones) {
    if (refPhones.has(p)) {
      throw httpError(403, 'Không thể áp dụng mã giới thiệu giữa các tài khoản dùng chung số điện thoại / Zalo.');
    }
  }

  // 3) Chống tạo nhiều tài khoản trên cùng thiết bị
  const myDevices = collectDeviceFingerprints(meDoc);
  const refDevices = collectDeviceFingerprints(referrer);
  for (const fp of myDevices) {
    if (refDevices.has(fp)) {
      throw httpError(403, 'Không thể áp dụng mã giới thiệu giữa các tài khoản đăng nhập trên cùng thiết bị.');
    }
  }

  // 4) Tuỳ chọn Admin: yêu cầu tài khoản miễn phí hoàn thành ít nhất 1 bài luyện tập mới được nhập mã
  if (cfg.requireFinishedSession && meDoc.freePortal) {
    const hasFinishedSession = (Number(myProfile?.sessionsCount) || 0) >= 1
      || Boolean(await DailyPracticeSession.exists({ studentId: sid, status: 'finished' }));
    if (!hasFinishedSession) {
      throw httpError(403, 'Hãy hoàn thành ít nhất 1 bài luyện tập trước khi nhập mã giới thiệu.');
    }
  }

  // 5) Giới hạn tổng số lượt & giới hạn theo ngày cho người giới thiệu (theo cấu hình Admin)
  const maxPerStudent = cfg.maxReferralsPerStudent || MAX_REFERRALS_PER_STUDENT;
  const maxPerDay = cfg.maxReferralsPerDay || MAX_REFERRALS_PER_DAY;
  if ((Number(referrerProfile?.referralCount) || 0) >= maxPerStudent) {
    throw httpError(409, `Người giới thiệu đã đạt giới hạn nhận thưởng tối đa (${maxPerStudent} bạn).`);
  }
  const todayStart = new Date(`${learningGoalService.vnDayKey()}T00:00:00.000+07:00`);
  const todayCount = await DailyPracticeProfile.countDocuments({
    referredByStudentId: referrer._id,
    referredAt: { $gte: todayStart },
  });
  if (todayCount >= maxPerDay) {
    throw httpError(429, `Người giới thiệu đã đạt giới hạn tối đa ${maxPerDay} lượt giới thiệu trong hôm nay.`);
  }

  const discountAmountVnd = cfg.discountAmountVnd;
  const referrerRewardVnd = cfg.referrerRewardVnd;
  const referrerCode = buildReferralCode(referrer);

  const refereeInc = {};
  if (discountAmountVnd > 0) {
    refereeInc.referralDiscountAvailableVnd = discountAmountVnd;
    refereeInc.referralDiscountEarnedVnd = discountAmountVnd;
  }

  const claimed = await DailyPracticeProfile.findOneAndUpdate(
    {
      studentId: sid,
      $or: [{ referredByStudentId: null }, { referredByStudentId: { $exists: false } }],
    },
    {
      $set: { referredByStudentId: referrer._id, referredByCode: referrerCode, referredAt: new Date() },
      ...(Object.keys(refereeInc).length ? { $inc: refereeInc } : {}),
    },
    { new: true },
  ).lean();
  if (!claimed) throw httpError(409, 'Tài khoản của bạn đã áp dụng mã giới thiệu trước đó.');

  const referrerInc = { referralCount: 1 };
  if (referrerRewardVnd > 0) {
    referrerInc.referralDiscountAvailableVnd = referrerRewardVnd;
    referrerInc.referralDiscountEarnedVnd = referrerRewardVnd;
  }
  await DailyPracticeProfile.updateOne(
    { studentId: referrer._id },
    { $inc: referrerInc },
  );

  const NotificationService = require('./NotificationService');
  const notifyTasks = [];
  if (discountAmountVnd > 0) {
    notifyTasks.push(
      NotificationService.send(io, {
        type: 'FINANCE',
        title: `🎁 Nhận ưu đãi giảm ${discountAmountVnd.toLocaleString('vi-VN')}đ`,
        content: `Bạn đã áp mã giới thiệu ${referrerCode} từ ${referrer.name || 'bạn bè'}. Số tiền giảm sẽ tự động trừ khi đăng ký khóa học.`,
        receivers: [String(sid)],
        link: '/student/courses',
        payload: { kind: 'referral_discount', discountAmountVnd, code: referrerCode },
      }).catch(() => {}),
    );
  }
  if (referrerRewardVnd > 0) {
    notifyTasks.push(
      NotificationService.send(io, {
        type: 'FINANCE',
        title: `🎁 Bạn nhận thưởng giới thiệu giảm ${referrerRewardVnd.toLocaleString('vi-VN')}đ`,
        content: `${meDoc.name || 'Một học viên'} vừa áp dụng mã giới thiệu của bạn. Ưu đãi sẽ tự động trừ khi bạn đăng ký khóa học.`,
        receivers: [String(referrer._id)],
        link: '/student/courses',
        payload: { kind: 'referral_reward', discountAmountVnd: referrerRewardVnd, referredStudentId: String(sid) },
      }).catch(() => {}),
    );
  }
  if (notifyTasks.length > 0) {
    await Promise.all(notifyTasks);
  }

  const updatedProfile = await getProfile(sid);
  return {
    rewardType: 'discount',
    discountAmountVnd,
    referrerRewardVnd,
    rewardXp: 0,
    referrerName: referrer.name || 'Học viên',
    code: referrerCode,
    availableDiscountVnd: Math.max(0, Math.round(Number(updatedProfile?.referralDiscountAvailableVnd) || 0)),
    referral: referralSummaryView(updatedProfile, meDoc, cfg),
  };
}

async function loadOwnSession(studentId, sessionId) {
  const sid = requireId(studentId, 'Học viên');
  const session = await DailyPracticeSession.findById(requireId(sessionId, 'Lượt chơi')).lean();
  if (!session || String(session.studentId) !== String(sid)) throw httpError(404, 'Không tìm thấy lượt chơi');
  return session;
}

async function loadSessionQuestion(session, questionId) {
  const qid = requireId(questionId, 'Câu hỏi');
  if (!session.questionIds.some((id) => String(id) === String(qid))) throw httpError(400, 'Câu hỏi không thuộc lượt chơi này');
  const question = await DailyPracticeQuestion.findById(qid).lean();
  if (!question) throw httpError(404, 'Câu hỏi đã bị xóa');
  return question;
}

async function assertPracticeVideoCompletedIfRequired(session, questionIndex = null) {
  if (!session?.practiceVideoId || session.review === true || session.testOut === true) return;
  const threshold = Number(session.practiceVideoRequiredAfterIndex);
  if (questionIndex !== null && (!Number.isInteger(threshold) || threshold < 0 || questionIndex < threshold)) {
    return;
  }
  const watched = await DailyPracticePathProgress.exists({
    studentId: session.studentId,
    unitId: session.unitId,
    watchedVideoIds: session.practiceVideoId,
  });
  if (!watched) {
    throw httpError(
      403,
      questionIndex === null
        ? 'Hãy xem video và trả lời đúng hết câu hỏi trong video trước khi hoàn thành lượt luyện tập'
        : 'Hãy xem video và trả lời đúng hết câu hỏi trong video trước khi sang câu trắc nghiệm tiếp theo',
    );
  }
}

async function answerQuestion(studentId, sessionId, { questionId, answer } = {}) {
  const session = await loadOwnSession(studentId, sessionId);
  if (session.status !== 'in_progress') throw httpError(409, 'Lượt chơi đã kết thúc');
  const question = await loadSessionQuestion(session, questionId);
  const qIdx = (session.questionIds || []).findIndex((id) => String(id) === String(question._id));
  await assertPracticeVideoCompletedIfRequired(session, qIdx);
  const existing = (session.answers || []).find((row) => String(row.questionId) === String(question._id));
  if (existing?.correct) throw httpError(409, 'Câu này đã được trả lời đúng');
  const correct = rules.gradeAnswer(question, answer || {});
  const hintUsed = (session.hintsUsed || []).some((id) => String(id) === String(question._id))
    || Boolean(existing?.hintUsed);
  const perQuestion = rules.usesPerQuestionStake(session);
  let xpDelta = 0;
  if (perQuestion && !correct) {
    const before = await getProfile(session.studentId);
    const cost = rules.QUESTION_STAKE_XP;
    const available = rules.clampXp(before?.xpTotal);
    const deduct = Math.min(cost, available);
    xpDelta = deduct > 0 ? -deduct : 0;
    if (xpDelta < 0) await adjustProfileXp(session.studentId, xpDelta, { source: 'spend' });
  }
  const hintPaid = perQuestion && hintUsed && !existing ? rules.hintChargeOf(session, question._id) : 0;
  let updated;
  if (existing && !existing.correct) {
    updated = await DailyPracticeSession.findOneAndUpdate(
      {
        _id: session._id,
        status: 'in_progress',
        answers: { $elemMatch: { questionId: question._id, correct: false } },
      },
      {
        $set: {
          'answers.$.correct': correct,
          ...(correct ? { 'answers.$.answeredAt': new Date() } : {}),
        },
        $inc: {
          correctCount: correct ? 1 : 0,
          'answers.$.xp': xpDelta,
          'answers.$.wrongAttempts': correct ? 0 : 1,
        },
      },
      { new: true },
    ).lean();
    if (!updated) throw httpError(409, 'Không thể cập nhật câu trả lời');
  } else {
    updated = await DailyPracticeSession.findOneAndUpdate(
      { _id: session._id, status: 'in_progress', 'answers.questionId': { $ne: question._id } },
      {
        $push: {
          answers: {
            questionId: question._id,
            correct,
            hintUsed,
            xp: xpDelta - hintPaid,
            wrongAttempts: correct ? 0 : 1,
            answeredAt: new Date(),
          },
        },
        $inc: { correctCount: correct ? 1 : 0 },
      },
      { new: true },
    ).lean();
    if (!updated) throw httpError(409, 'Câu này đã được trả lời');
  }
  const profile = await getProfile(session.studentId);
  if (!existing) learningGoalService.trackStudyActivity(session.studentId, { questions: 1 });
  const answerRow = (updated.answers || []).find((row) => String(row.questionId) === String(question._id));
  const wrongTryCount = correct ? 0 : Math.max(1, Number(answerRow?.wrongAttempts) || 1);
  const doubleXpActive = Boolean(profile?.doubleXpUntil && new Date(profile.doubleXpUntil).getTime() > Date.now());
  const baseQuestionReward = question.type === 'ribbon_sim'
    ? (Number(question.xpReward) > 0 ? Number(question.xpReward) : 10)
    : rules.QUESTION_STAKE_XP;
  return {
    correct,
    xp: xpDelta,
    xpDelta,
    rewardXp: correct && !rules.isPracticeXpDisabled(session)
      ? (doubleXpActive ? baseQuestionReward * 2 : baseQuestionReward)
      : 0,
    doubleXpActive,
    wrongPenaltyXp: Math.abs(xpDelta),
    wrongTryCount,
    stakeXp: session.stakeXp || 0,
    sessionXp: updated.xp || 0,
    profileXp: rules.clampXp(profile?.xpTotal),
    studyXpTotal: rules.clampXp(profile?.studyXpTotal),
    purchasedXp: rules.clampXp(profile?.purchasedXp),
    dailyXp: rules.clampXp(profile?.dailyXp),
    xpEmpty: rules.clampXp(profile?.xpTotal) <= 0,
    correctCount: updated.correctCount,
    answered: (updated.answers || []).filter((row) => row.correct).length,
    correctAnswer: rules.correctAnswerView(question),
    explanation: question.explanation || '',
  };
}

async function useHint(studentId, sessionId, { questionId } = {}) {
  const session = await loadOwnSession(studentId, sessionId);
  if (session.status !== 'in_progress') throw httpError(409, 'Lượt chơi đã kết thúc');
  const question = await loadSessionQuestion(session, questionId);
  if ((session.answers || []).some((a) => String(a.questionId) === String(question._id) && a.correct)) {
    throw httpError(409, 'Câu này đã được trả lời đúng');
  }
  const qid = question._id;
  const xpOff = rules.isPracticeXpDisabled(session);
  const perQuestionHint = !xpOff && rules.usesPerQuestionStake(session);
  const alreadyHinted = (session.hintsUsed || []).some((id) => String(id) === String(qid));
  let chargedXp = 0;
  if (!alreadyHinted) {
    const marked = await DailyPracticeSession.findOneAndUpdate(
      { _id: session._id, status: 'in_progress', hintsUsed: { $ne: qid } },
      { $addToSet: { hintsUsed: qid } },
      { new: true },
    );
    if (perQuestionHint && marked) {
      const before = await getProfile(session.studentId);
      const available = rules.clampXp(before?.xpTotal);
      chargedXp = Math.min(rules.hintCostXp(), available);
      if (chargedXp > 0) await adjustProfileXp(session.studentId, -chargedXp, { source: 'spend' });
      await DailyPracticeSession.updateOne(
        { _id: session._id },
        { $push: { hintCharges: { questionId: qid, xp: chargedXp } } },
      );
    }
  }
  const profileAfter = await getProfile(session.studentId);
  const total = session.questionIds?.length || rules.SESSION_SIZE;
  const perQuestion = rules.usesPerQuestionStake(session);
  const hintCostXp = session.mode === 'free' ? 0
    : (perQuestion ? rules.hintCostXp()
      : (session.stakeXp > 0 && total > 0 ? Math.floor(session.stakeXp / (2 * total)) : 0));
  const stakeXp = session.mode === 'free' ? 0 : (session.stakeXp || 0);
  return {
    ...rules.hintReveal(question),
    hintCostXp,
    charged: chargedXp,
    xpDelta: chargedXp > 0 ? -chargedXp : 0,
    profileXp: rules.clampXp(profileAfter?.xpTotal),
    studyXpTotal: rules.clampXp(profileAfter?.studyXpTotal),
    purchasedXp: rules.clampXp(profileAfter?.purchasedXp),
    dailyXp: rules.clampXp(profileAfter?.dailyXp),
    stakeXp,
    xpDisabled: xpOff,
  };
}

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function addDays(dayKey, delta) {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Tuần hiện tại (T2 → CN) và những ngày đã hoàn thành ít nhất một lượt. */
async function weekActivity(studentId, today) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const monday = addDays(today, weekday === 0 ? -6 : 1 - weekday);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const played = new Set(await DailyPracticeSession.distinct('day', { studentId, status: 'finished', day: { $in: days } }));
  return days.map((day) => ({
    day,
    label: WEEKDAY_LABELS[new Date(`${day}T00:00:00Z`).getUTCDay()],
    played: played.has(day),
    today: day === today,
  }));
}

/** Chuỗi câu đúng liên tiếp dài nhất trong lượt. */
function maxComboOf(answers = []) {
  let best = 0;
  let current = 0;
  for (const answer of [...answers].sort((a, b) => new Date(a.answeredAt) - new Date(b.answeredAt))) {
    current = answer.correct ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return best;
}

async function finishSession(studentId, sessionId) {
  const session = await loadOwnSession(studentId, sessionId);
  if (session.status !== 'in_progress') throw httpError(409, 'Lượt chơi đã kết thúc');
  await assertPracticeVideoCompletedIfRequired(session, null);
  const total = session.questionIds.length;
  const correct = session.correctCount || 0;
  const stars = rules.starsFor(correct, total);
  const scorePercent = total ? Math.round((correct / total) * 100) : 0;
  const day = learningGoalService.vnDayKey();
  const finished = await DailyPracticeSession.findOneAndUpdate(
    { _id: session._id, status: 'in_progress' },
    { $set: { status: 'finished', stars, day, finishedAt: new Date() } },
    { new: true },
  ).lean();
  if (!finished) throw httpError(409, 'Lượt chơi đã kết thúc');

  const before = await getProfile(session.studentId);
  const streak = rules.nextStreak(before, day);
  let path = null;
  if (finished.mode === 'path') {
    try {
      path = await pathService.recordPathResult(finished);
    } catch (err) {
      logger.error(`[DAILY_PRACTICE] record path result failed: ${err.message}`);
    }
  }
  const isFree = finished.mode === 'free';
  const xpOff = rules.isPracticeXpDisabled(finished);
  const isReview = finished.review === true;
  const passed = isFree
    ? scorePercent >= rules.FREE_PASS_PERCENT
    : Boolean(path?.passed);
  let stakeXp = xpOff ? 0 : (finished.stakeXp || 0);
  const isRecovery = !xpOff && finished.recovery === true;
  const perQuestionStake = !xpOff && rules.usesPerQuestionStake(finished);
  const perQ = rules.QUESTION_STAKE_XP;
  // Cược theo câu: sai và gợi ý đều đã trừ ngay - lấy đúng tổng đã trừ (ghi trong answers).
  const answerLossXp = perQuestionStake ? Math.abs(rules.answerXpLoss(finished)) : 0;
  // Luyện tự do: không đụng XP. Lộ trình: cược theo câu hoặc lump test-out; phục hồi: +XP (cap/ngày).
  let rewardXp = 0;
  let hintPenaltyXp = 0;
  let stakeRefundXp = 0;
  if (!xpOff && passed) {
    const hinted = new Set([
      ...(finished.hintsUsed || []).map(String),
      ...(finished.answers || []).filter((a) => a.hintUsed).map((a) => String(a.questionId)),
    ]);
    if (perQuestionStake) {
      // Gợi ý đã trừ ngay khi mở; câu đúng thưởng vào XP Học tập & Chuỗi.
      hintPenaltyXp = [...hinted].reduce((sum, id) => sum + rules.hintChargeOf(finished, id), 0);
      const correctIds = (finished.answers || []).filter((a) => a.correct).map((a) => a.questionId);
      const qDocs = correctIds.length
        ? await DailyPracticeQuestion.find({ _id: { $in: correctIds } }).select('type xpReward').lean()
        : [];
      const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
      const summed = correctIds.reduce((sum, qid) => {
        const q = qMap.get(String(qid));
        const pts = q?.type === 'ribbon_sim' ? (Number(q.xpReward) > 0 ? Number(q.xpReward) : 10) : perQ;
        return sum + pts;
      }, 0);
      rewardXp = Math.max(0, summed || (correct * perQ));
    } else if (isRecovery) {
      const earnedBefore = await sumRecoveryXpEarnedToday(session.studentId, day);
      const room = Math.max(0, rules.RECOVERY_DAILY_CAP_XP - earnedBefore);
      const base = Math.min(correct * perQ, room);
      const perQuestion = total > 0 ? base / total : 0;
      hintPenaltyXp = Math.round(hinted.size * (perQuestion / 2));
      rewardXp = Math.max(0, Math.round(base - hintPenaltyXp));
    } else {
      const lump = stakeXp > 0 ? stakeXp : 0;
      const perQuestion = total > 0 ? lump / total : 0;
      hintPenaltyXp = Math.round(hinted.size * (perQuestion / 2));
      stakeRefundXp = Math.max(0, Math.round(lump - hintPenaltyXp));
      rewardXp = finished.testOut ? (stakeRefundXp + rules.TEST_OUT_XP) : stakeRefundXp;
    }
  }
  const doubleXpActive = Boolean(before?.doubleXpUntil && new Date(before.doubleXpUntil).getTime() > Date.now());
  const doubleXpApplied = Boolean(doubleXpActive && !xpOff && passed && rewardXp > 0);
  if (doubleXpApplied) {
    rewardXp *= 2;
  }
  const lostXp = (!xpOff && !passed && !isRecovery)
    ? (perQuestionStake ? answerLossXp : stakeXp)
    : 0;
  let gainedXp = 0;
  if (!xpOff) {
    if (isRecovery && passed) gainedXp = rewardXp;
    else if (perQuestionStake) gainedXp = passed ? (rewardXp - answerLossXp) : -answerLossXp;
    else if (passed) gainedXp = rewardXp - stakeXp;
    else gainedXp = -lostXp;
  }
  const nextSpacedQueue = computeNextSpacedQueue({
    existingQueue: before?.spacedQueue || [],
    finished,
    day,
  });
  let spacedRewardXp = 0;
  if (finished.spacedReview === true && total > 0 && scorePercent >= SPACED_REVIEW_PASS_PERCENT) {
    const lmsProgressService = require('./lmsProgressService');
    await lmsProgressService.grantXp({
      studentId: session.studentId,
      amount: SPACED_REVIEW_REWARD_XP,
      reason: 'spaced_review',
      sourceKey: `spaced:${finished._id}`,
      countsForStreak: false,
    });
    spacedRewardXp = SPACED_REVIEW_REWARD_XP;
    rewardXp = spacedRewardXp;
    gainedXp = spacedRewardXp;
  } else if (finished.testOut && passed) {
    if (stakeRefundXp > 0) {
      await adjustProfileXp(session.studentId, stakeRefundXp, { source: 'stake_refund' });
    }
    await adjustProfileXp(session.studentId, rules.TEST_OUT_XP, { source: 'reward' });
  } else if (rewardXp > 0) {
    await adjustProfileXp(session.studentId, rewardXp, { source: 'reward' });
  }
  const studyXpGained = spacedRewardXp > 0
    ? spacedRewardXp
    : (passed ? (finished.testOut ? rules.TEST_OUT_XP : rewardXp) : 0);
  const walletXpSpent = perQuestionStake ? answerLossXp : (passed ? 0 : lostXp);
  if (perQuestionStake) stakeXp = answerLossXp;
  await DailyPracticeSession.updateOne(
    { _id: finished._id },
    { $set: { xp: rewardXp, bonusXp: 0, stakeXp } },
  );
  const yesterdayKey = rules.previousDayKey(day);
  const consumedFreeze = Boolean(
    before
    && (Number(before.streakFreezeCount) || 0) > 0
    && String(before.lastPlayedDay || '') === rules.previousDayKey(yesterdayKey)
    && String(before.lastFreezeUsedDay || '') !== yesterdayKey,
  );
  const profile = await DailyPracticeProfile.findOneAndUpdate(
    { studentId: session.studentId },
    {
      $inc: { sessionsCount: 1, ...(consumedFreeze ? { streakFreezeCount: -1 } : {}) },
      $set: {
        streak,
        lastPlayedDay: day,
        spacedQueue: nextSpacedQueue,
        spacedBackfilled: true,
        ...(consumedFreeze ? { lastFreezeUsedDay: yesterdayKey } : {}),
      },
      $max: { bestStreak: streak },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();

  const answered = new Map((finished.answers || []).map((a) => [String(a.questionId), a]));
  const { review, reviewAll } = await buildFinishReview(finished, answered);
  const relatedLesson = await relatedLessonForTopic(session.studentId, session.topicId);
  const finishedAt = finished.finishedAt ? new Date(finished.finishedAt) : new Date();
  const durationSeconds = Math.max(1, Math.round((finishedAt - new Date(finished.createdAt || finishedAt)) / 1000));
  learningGoalService.trackStudyDuration(session.studentId, durationSeconds);
  const spacedRepetition = spacedSummaryFromQueue(profile?.spacedQueue, day);
  return {
    path,
    maxCombo: maxComboOf(finished.answers),
    durationSeconds,
    firstToday: before?.lastPlayedDay !== day,
    week: await weekActivity(session.studentId, day),
    relatedLesson,
    spacedReview: finished.spacedReview === true,
    spacedRepetition,
    total,
    correctCount: correct,
    scorePercent,
    passed,
    stars,
    stakeXp,
    xp: rewardXp,
    bonusXp: 0,
    hintPenaltyXp,
    failPenaltyXp: lostXp,
    gainedXp,
    studyXpGained,
    walletXpSpent,
    xpDisabled: spacedRewardXp > 0 ? false : xpOff,
    doubleXpApplied,
    freezeConsumed: consumedFreeze,
    streakIncreased: streak > rules.liveStreak(before, day),
    stats: {
      ...(await (async () => {
        const [goalData, todaySessionsCount, recoveryEarned] = await Promise.all([
          learningGoalService.getLearningGoal(session.studentId).catch(() => null),
          DailyPracticeSession.countDocuments({ studentId: session.studentId, status: 'finished', day }),
          sumRecoveryXpEarnedToday(session.studentId, day),
        ]);
        const todayVideos = goalData?.progress?.todayVideos || 0;
        const todayQuestions = Math.max(
          goalData?.progress?.todayQuestions || 0,
          (todaySessionsCount || 0) * rules.SESSION_SIZE,
        );
        const todayMinutes = goalData?.progress?.todayMinutes || 0;
        const [latestProfile, todayXpDone, claimedDailyQuestIds] = await Promise.all([
          getProfile(session.studentId),
          sumTodayPracticeDisplayXp(session.studentId, day),
          getClaimedDailyQuestIds(session.studentId, day),
        ]);
        return {
          ...profileView(latestProfile, day, recoveryEarned),
          todaySessions: todaySessionsCount,
          todayXp: todayXpDone,
          todayVideos,
          todayQuestions,
          todayMinutes,
          claimedDailyQuestIds,
          spacedRepetition,
        };
      })()),
    },
    review,
    reviewAll,
  };
}

/** review = câu chưa đúng; reviewAll = toàn bộ lượt (popup Xem lại). */
async function buildFinishReview(finished, answered) {
  const ids = (finished.questionIds || []).map(String);
  if (!ids.length) return { review: [], reviewAll: [] };
  const questions = await DailyPracticeQuestion.find({ _id: { $in: ids } }).lean();
  const order = new Map(ids.map((id, i) => [id, i]));
  questions.sort((a, b) => (order.get(String(a._id)) ?? 0) - (order.get(String(b._id)) ?? 0));
  const reviewAll = questions.map((q) => {
    const qid = String(q._id);
    const ans = answered.get(qid);
    return {
      id: qid,
      type: q.type,
      prompt: q.prompt,
      answered: answered.has(qid),
      correct: Boolean(ans?.correct),
      correctAnswer: rules.correctAnswerView(q),
      explanation: q.explanation || '',
    };
  });
  const review = reviewAll.filter((item) => !item.correct);
  return { review, reviewAll };
}

/** Thoát giữa chừng - mất stake đã trừ / còn lại (theo câu hoặc lump). */
async function abandonSession(studentId, sessionId) {
  const session = await loadOwnSession(studentId, sessionId);
  if (session.status !== 'in_progress') return { abandoned: true, lostXp: session.stakeXp || 0 };
  const day = learningGoalService.vnDayKey();
  if (session.review === true) {
    await DailyPracticeSession.updateOne(
      { _id: session._id, status: 'in_progress' },
      { $set: { status: 'abandoned', xp: 0, bonusXp: 0, day, finishedAt: new Date() } },
    );
    const profile = await getProfile(session.studentId);
    const recoveryEarned = await sumRecoveryXpEarnedToday(session.studentId, day);
    return {
      abandoned: true,
      lostXp: 0,
      mandatory: false,
      profileXp: rules.clampXp(profile?.xpTotal),
      stats: profileView(profile, day, recoveryEarned),
    };
  }
  const perQuestionStake = rules.usesPerQuestionStake(session);
  const perQ = rules.QUESTION_STAKE_XP;
  const answered = (session.answers || []).length;
  const total = session.questionIds?.length || 0;
  const wrongLoss = -rules.answerXpLoss(session);
  const answeredIds = new Set((session.answers || []).map((a) => String(a.questionId)));
  const hintedOpen = (session.hintsUsed || []).filter((id) => !answeredIds.has(String(id)));
  const hintOpenCost = perQuestionStake ? hintedOpen.length * rules.hintCostXp() : 0;
  const hintOpenPaid = perQuestionStake
    ? hintedOpen.reduce((sum, id) => sum + rules.hintChargeOf(session, id), 0)
    : 0;
  let remainingLoss = 0;
  if (perQuestionStake) {
    // Câu chưa làm mất trọn XP câu; phần gợi ý đã trừ trước được tính vào.
    remainingLoss = Math.max(0, Math.max(0, total - answered) * perQ - hintOpenCost);
    // Ví không âm: chỉ trừ và báo đúng số còn lại trong ví.
    const before = await getProfile(session.studentId);
    remainingLoss = Math.min(remainingLoss, rules.clampXp(before?.xpTotal));
    if (remainingLoss > 0) await adjustProfileXp(session.studentId, -remainingLoss, { source: 'spend' });
  }
  const lostXp = perQuestionStake ? wrongLoss + hintOpenPaid + remainingLoss : (session.stakeXp || 0);
  await DailyPracticeSession.updateOne(
    { _id: session._id, status: 'in_progress' },
    { $set: { status: 'abandoned', xp: 0, bonusXp: 0, stakeXp: perQuestionStake ? lostXp : session.stakeXp, day, finishedAt: new Date() } },
  );
  const profile = await getProfile(session.studentId);
  const recoveryEarned = await sumRecoveryXpEarnedToday(session.studentId, day);
  return {
    abandoned: true,
    lostXp,
    mandatory: perQuestionStake || (session.stakeXp || 0) > 0,
    profileXp: rules.clampXp(profile?.xpTotal),
    stats: profileView(profile, day, recoveryEarned),
  };
}

async function relatedLessonForTopic(studentId, topicId) {
  try {
    const topic = await DailyPracticeTopic.findById(topicId).select('lessonSubjectId lessonUnitIds').lean();
    if (!topic?.lessonSubjectId) return null;
    return await lessonPracticeService.relatedLessonForStudent(studentId, {
      subjectId: topic.lessonSubjectId,
      unitIds: topic.lessonUnitIds || [],
    });
  } catch (err) {
    logger.warn(`[DAILY_PRACTICE] related lesson lookup failed: ${err.message}`);
    return null;
  }
}

/** Chủ đề luyện tập gắn với một môn/buổi video (để gợi ý ngay trong bài học). */
async function relatedTopics({ subjectId, unitId } = {}) {
  const sid = requireId(subjectId, 'Môn video');
  const or = [{ lessonSubjectId: sid, lessonUnitIds: { $size: 0 } }];
  if (mongoose.Types.ObjectId.isValid(String(unitId || ''))) {
    or.push({ lessonSubjectId: sid, lessonUnitIds: new mongoose.Types.ObjectId(String(unitId)) });
  }
  const topics = await DailyPracticeTopic.find({ active: true, $or: or }).sort({ sortOrder: 1, createdAt: 1 }).limit(6).lean();
  const counts = await questionCounts(topics.map((topic) => topic._id));
  return topics
    .map((topic) => topicView(topic, counts.get(String(topic._id))))
    .filter((topic) => topic.counts.easy + topic.counts.medium + topic.counts.hard > 0)
    .map(({ counts, lessonUnitIds: _units, ...topic }) => ({
      ...topic,
      counts: { easy: counts.easy, medium: counts.medium, hard: counts.hard },
    }));
}

/** XP luyện tập theo học viên trong khoảng thời gian (cho bảng xếp hạng tuần). */
async function xpByStudent(start, end, studentIds = null) {
  const match = { status: { $in: ['finished', 'abandoned'] }, finishedAt: { $gte: start, $lt: end }, mode: { $ne: 'free' } };
  if (studentIds) match.studentId = { $in: studentIds.map((id) => new mongoose.Types.ObjectId(String(id))) };
  const rows = await DailyPracticeSession.aggregate([
    { $match: match },
    {
      $addFields: {
        netXp: {
          $cond: [
            { $gt: [{ $add: [{ $ifNull: ['$xp', 0] }, { $ifNull: ['$bonusXp', 0] }] }, 0] },
            {
              $subtract: [
                { $add: [{ $ifNull: ['$xp', 0] }, { $ifNull: ['$bonusXp', 0] }] },
                { $ifNull: ['$stakeXp', 0] },
              ],
            },
            {
              $cond: [
                { $gt: [{ $ifNull: ['$stakeXp', 0] }, 0] },
                { $multiply: [{ $ifNull: ['$stakeXp', 0] }, -1] },
                0,
              ],
            },
          ],
        },
      },
    },
    { $group: { _id: '$studentId', xp: { $sum: '$netXp' } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.xp]));
}

function makeXpRef(studentCode) {
  const code = String(studentCode || 'HV').replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase() || 'HV';
  const suffix = String(crypto.randomInt(10000, 100000));
  return `${code} XP ${suffix}`;
}

/** Tạo phiên chuyển khoản mua gói XP. */
async function createXpPurchase(studentId, packId) {
  const sid = requireId(studentId, 'Học viên');
  const pack = await resolveXpPack(packId);
  if (!pack) throw httpError(400, 'Gói XP không hợp lệ');
  const student = await Student.findById(sid).select('name fullName studentCode branchId').lean();
  if (!student) throw httpError(404, 'Không tìm thấy học viên');

  const existing = await PaymentSession.findOne({
    studentId: sid,
    kind: 'daily_practice_xp',
    status: 'pending',
    plan: pack.id,
  }).sort({ createdAt: -1 }).lean();
  if (existing && Number(existing.amount) === pack.priceVnd) {
    return {
      sessionId: existing.sessionId,
      ref: existing.ref,
      amount: existing.amount,
      xp: pack.xp,
      pack,
      studentName: existing.studentName || student.name || student.fullName || '',
    };
  }

  const ref = makeXpRef(student.studentCode);
  const sessionId = `ps_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  await PaymentSession.create({
    sessionId,
    ref,
    amount: pack.priceVnd,
    status: 'pending',
    studentName: student.name || student.fullName || '',
    courseName: `Luyện tập · ${pack.label}`,
    studentId: sid,
    branchId: student.branchId || null,
    kind: 'daily_practice_xp',
    plan: pack.id,
  });
  return {
    sessionId,
    ref,
    amount: pack.priceVnd,
    xp: pack.xp,
    pack,
    studentName: student.name || student.fullName || '',
  };
}

async function getXpPurchaseStatus(studentId, sessionId) {
  const sid = requireId(studentId, 'Học viên');
  const session = await PaymentSession.findOne({ sessionId: String(sessionId || ''), studentId: sid, kind: 'daily_practice_xp' }).lean();
  if (!session) throw httpError(404, 'Không tìm thấy đơn mua XP');
  const pack = await resolveXpPack(session.plan);
  const profile = await getProfile(sid);
  return {
    sessionId: session.sessionId,
    status: session.status,
    paid: session.status === 'paid',
    amount: session.amount,
    ref: session.ref,
    xp: pack?.xp || 0,
    pack,
    profileXp: rules.clampXp(profile?.xpTotal),
    studyXpTotal: rules.clampXp(profile?.studyXpTotal),
    purchasedXp: rules.clampXp(profile?.purchasedXp),
    dailyXp: rules.clampXp(profile?.dailyXp),
  };
}

/** Thanh toán ảo: đánh dấu đơn đã trả rồi cộng XP. Không dùng trên production. */
async function simulateXpPurchase(studentId, sessionId) {
  const sid = requireId(studentId, 'Học viên');
  const session = await PaymentSession.findOne({
    sessionId: String(sessionId || ''),
    studentId: sid,
    kind: 'daily_practice_xp',
  });
  if (!session) throw httpError(404, 'Không tìm thấy đơn mua XP');
  if (session.status === 'paid') return getXpPurchaseStatus(sid, session.sessionId);
  if (session.status !== 'pending') throw httpError(409, 'Đơn mua XP không còn hiệu lực');
  const claimed = await PaymentSession.findOneAndUpdate(
    { _id: session._id, status: 'pending' },
    { $set: { status: 'paid', paidAmount: session.amount } },
    { returnDocument: 'after' },
  ).lean();
  if (!claimed) throw httpError(409, 'Đơn mua XP không còn hiệu lực');
  try {
    await fulfillDailyPracticeXpPurchase({ session: claimed, isSimulated: true });
  } catch (err) {
    await PaymentSession.updateOne(
      { _id: session._id, status: 'paid', purchaseId: null },
      { $set: { status: 'pending' }, $unset: { paidAmount: 1 } },
    );
    throw err;
  }
  return getXpPurchaseStatus(sid, session.sessionId);
}

/** SePay đã khớp phiên → cộng XP một lần. */
async function fulfillDailyPracticeXpPurchase({ session, isSimulated = false }) {
  const pack = await resolveXpPack(session.plan);
  const xp = pack?.xp || 0;
  if (!session.studentId || xp <= 0) {
    throw new Error(`Phiên mua XP thiếu học viên hoặc gói: ${session.sessionId}`);
  }
  // Ghi sổ trước khi cộng XP: ledger idempotent theo phiên nên lỗi thì chạy lại an toàn.
  const paidAmt = Number(session.paidAmount || session.amount || 0);
  if (paidAmt > 0) {
    const { settlePayment } = require('./ledgerService');
    await settlePayment({
      student: { _id: session.studentId, branchId: session.branchId || null },
      amount: paidAmt,
      courseName: `Gói XP ${session.plan || ''}`.trim(),
      source: 'daily_practice_xp',
      sourceRef: session.sessionId,
      ecosystem: 'dewskill',
      businessLine: 'xp_pack',
      isSimulated: Boolean(isSimulated || session.metadata?.simulated || session.source === 'dev_simulate'),
      idempotencyKey: `payment:xp_pack:${session.sessionId}`,
      actor: { id: isSimulated ? 'dev_simulate' : 'sepay', role: 'system' },
      note: `Mua gói XP (${xp} XP)`,
      metadata: {
        sessionId: session.sessionId,
        packId: String(session.plan || ''),
        xp,
        simulated: Boolean(isSimulated),
      },
      reqMeta: { branchId: session.branchId || null },
    });
  }
  // Idempotent: purchaseId đánh dấu phiên đã cộng XP (tái dùng field).
  const claimed = await PaymentSession.findOneAndUpdate(
    { _id: session._id, kind: 'daily_practice_xp', purchaseId: null },
    { $set: { purchaseId: session._id } },
    { new: true },
  ).lean();
  if (!claimed) {
    const profile = await getProfile(session.studentId);
    return { xp: 0, already: true, profileXp: rules.clampXp(profile?.xpTotal) };
  }
  let profile;
  try {
    profile = await adjustProfileXp(session.studentId, xp, { source: 'purchase' });
  } catch (err) {
    // Chưa cộng được XP: gỡ đánh dấu để lần gửi lại cộng tiếp
    await PaymentSession.updateOne({ _id: session._id }, { $set: { purchaseId: null } });
    throw err;
  }
  await DailyPracticeProfile.updateOne(
    { studentId: session.studentId, 'xpPurchases.sessionId': { $ne: String(session.sessionId || '') } },
    {
      $push: {
        xpPurchases: {
          $each: [{
            sessionId: String(session.sessionId || ''),
            xp,
            amount: Number(session.paidAmount || session.amount || 0),
            packId: String(session.plan || ''),
            at: new Date(),
          }],
          $position: 0,
          $slice: 20,
        }
      }
    },
  );
  logger.info(`[DAILY_PRACTICE] Credited ${xp} XP to student ${session.studentId} via ${session.sessionId}`);
  return { xp, profileXp: rules.clampXp(profile?.xpTotal), studentId: String(session.studentId) };
}

async function getXpShopState(studentId) {
  const sid = requireId(studentId, 'Học viên');
  const profile = await getProfile(sid);
  const day = learningGoalService.vnDayKey();
  const view = profileView(profile, day);
  return {
    userXP: view.studyXpTotal,
    items: rules.xpShopCatalog,
    ...view,
    stats: view,
  };
}

async function redeemXpShopItem(studentId, itemId) {
  const sid = requireId(studentId, 'Học viên');
  const rawId = String(itemId || '').trim();
  const mappedAccessoryId = rules.LEGACY_MASCOT_ID_MAP?.[rawId] || rawId;
  const item = (rules.xpShopCatalog || []).find((row) => row.id === rawId || row.id === mappedAccessoryId);
  if (!item) throw httpError(404, 'Không tìm thấy vật phẩm trong Cửa hàng Đổi XP');

  const profile = await getProfile(sid);
  const day = learningGoalService.vnDayKey();
  const ownedIds = rules.normalizeOwnedMascotIds(profile?.ownedMascotAccessories);

  if (item.category === 'accessory' && (item.isDefault || ownedIds.includes(item.id))) {
    throw httpError(409, 'Bạn đã sở hữu phụ kiện này rồi');
  }
  if (item.id === 'streak_recovery' && !rules.canRecoverBrokenStreak(profile, day)) {
    throw httpError(400, 'Chỉ dùng được khi chuỗi vừa đứt trong vòng 24 giờ gần nhất');
  }
  rules.applyStudyXpSpend(profile, item.price);

  const query = {
    studentId: sid,
    studyXpTotal: { $gte: item.price },
  };
  const updateDoc = {
    $inc: { studyXpTotal: -item.price },
  };
  const setPatch = {};

  if (item.id === 'ice_shield') {
    updateDoc.$inc.streakFreezeCount = 1;
  } else if (item.id === 'double_xp_15m') {
    const durationMs = Math.max(1, Number(item.durationMinutes) || 15) * 60 * 1000;
    const currentEnd = profile?.doubleXpUntil ? new Date(profile.doubleXpUntil).getTime() : 0;
    const baseMs = Number.isFinite(currentEnd) && currentEnd > Date.now() ? currentEnd : Date.now();
    setPatch.doubleXpUntil = new Date(baseMs + durationMs);
  } else if (item.id === 'streak_recovery') {
    const twoDaysAgo = rules.previousDayKey(rules.previousDayKey(day));
    const yesterday = rules.previousDayKey(day);
    query.lastPlayedDay = twoDaysAgo;
    query.lastStreakRecoveredDay = { $ne: day };
    setPatch.lastPlayedDay = yesterday;
    setPatch.lastStreakRecoveredDay = day;
  } else if (item.category === 'accessory') {
    const aliases = rules.legacyAliasesForMascot(item.id);
    query.ownedMascotAccessories = { $nin: aliases };
    updateDoc.$addToSet = { ownedMascotAccessories: item.id };
    setPatch.equippedMascotAccessory = item.id;
  }

  if (Object.keys(setPatch).length > 0) {
    updateDoc.$set = setPatch;
  }

  const updated = await DailyPracticeProfile.findOneAndUpdate(query, updateDoc, { new: true }).lean();
  if (!updated) {
    throw httpError(409, 'Không thể đổi vật phẩm lúc này, vui lòng tải lại và thử lại');
  }

  const view = profileView(updated, day);
  return {
    item,
    unlocked: true,
    userXP: view.studyXpTotal,
    items: rules.xpShopCatalog,
    ...view,
    stats: view,
  };
}

async function equipMascotAccessory(studentId, accessoryId) {
  const sid = requireId(studentId, 'Học viên');
  const profile = await getProfile(sid);
  const targetId = rules.normalizeMascotId(accessoryId);
  const ownedIds = rules.normalizeOwnedMascotIds(profile?.ownedMascotAccessories);
  if (!ownedIds.includes(targetId)) {
    throw httpError(403, 'Bạn chưa mở khóa phụ kiện này');
  }

  const updated = await DailyPracticeProfile.findOneAndUpdate(
    { studentId: sid },
    { $set: { equippedMascotAccessory: targetId } },
    { new: true },
  ).lean();

  const day = learningGoalService.vnDayKey();
  const view = profileView(updated || profile, day);
  return {
    equippedMascotId: view.equippedMascotId,
    equippedMascotAccessory: view.equippedMascotAccessory,
    ownedMascotIds: view.ownedMascotIds,
    ownedMascotAccessories: view.ownedMascotAccessories,
    userXP: view.studyXpTotal,
    items: rules.xpShopCatalog,
    ...view,
    stats: view,
  };
}

const VALID_MICRO_GOAL_MINUTES = new Set([5, 10, 15, 20]);

async function updatePreferences(studentId, { microGoalMinutes, streakReminderEnabled } = {}) {
  const sid = requireId(studentId, 'Học viên');
  const existing = await getProfile(sid);
  const patch = {};

  if (microGoalMinutes !== undefined && microGoalMinutes !== null && microGoalMinutes !== '') {
    const minutes = Number(microGoalMinutes);
    if (!VALID_MICRO_GOAL_MINUTES.has(minutes)) {
      throw httpError(400, 'Mức nhịp học mỗi ngày không hợp lệ (5, 10, 15 hoặc 20 phút)');
    }
    patch.microGoalMinutes = minutes;
  }

  if (typeof streakReminderEnabled === 'boolean') {
    patch.streakReminderEnabled = streakReminderEnabled;
  } else if (streakReminderEnabled === 'true' || streakReminderEnabled === 'false') {
    patch.streakReminderEnabled = streakReminderEnabled === 'true';
  }

  const updated = Object.keys(patch).length > 0
    ? await DailyPracticeProfile.findOneAndUpdate(
      { studentId: sid },
      { $set: patch },
      { new: true },
    ).lean()
    : existing;

  const day = learningGoalService.vnDayKey();
  const view = profileView(updated || existing, day);
  return {
    microGoalMinutes: view.microGoalMinutes,
    streakReminderEnabled: view.streakReminderEnabled,
    ...view,
    stats: view,
  };
}

module.exports = {
  listTopics,
  createTopic,
  updateTopic,
  deleteTopic,
  listQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  publishDrafts,
  getOverview,
  startSession,
  startSpacedReviewSession,
  redeemReferralCode,
  answerQuestion,
  useHint,
  finishSession,
  abandonSession,
  relatedTopics,
  xpByStudent,
  maxComboOf,
  createXpPurchase,
  getXpPurchaseStatus,
  simulateXpPurchase,
  fulfillDailyPracticeXpPurchase,
  listXpPacks,
  saveXpPackPrices,
  refillDailyXp,
  adjustProfileXp,
  enrichXpInsufficientError,
  getProfile,
  getXpShopState,
  redeemXpShopItem,
  equipMascotAccessory,
  DAILY_QUESTS,
  getClaimedDailyQuestIds,
  claimDailyQuest,
  updatePreferences,
};
