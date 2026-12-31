'use strict';

const express = require('express');
const router = express.Router();
const { authMiddleware, checkAnyPermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../constants/permissions');
const logger = require('../config/logger');
const Student = require('../models/Student');
const service = require('../services/dailyPracticeService');
const pathService = require('../services/dailyPracticePathService');
const aiService = require('../services/dailyPracticeAi');
const starter = require('../services/dailyPracticeStarter');

const requireAdmin = [
  authMiddleware,
  checkAnyPermission(PERMISSIONS.MANAGE_GIASUTINHOC24H_PRACTICE, PERMISSIONS.MANAGE_STUDENT_TRAINING),
];

function requireStudentRole(req, res, next) {
  if (!req.user) return res.status(401).json({ success: false, message: 'Chưa xác thực' });
  if (req.user.role !== 'student') {
    return res.status(403).json({ success: false, message: 'Chỉ học viên được dùng chức năng này' });
  }
  return next();
}

async function requireGiaSuTinHoc24hStudent(req, res, next) {
  try {
    const sid = req.user?.id || req.user?._id;
    const student = await Student.findById(sid).select('accountType freePortal').lean();
    if (!student || (student.accountType !== 'dewskill' && student.freePortal !== true)) {
      return res.status(403).json({
        success: false,
        message: 'Chế độ luyện tập theo lộ trình chỉ dành cho tài khoản GiaSuTinHoc24h.',
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

const requireStudent = [authMiddleware, requireStudentRole];
const requireGiaSuTinHoc24hPath = [authMiddleware, requireStudentRole, requireGiaSuTinHoc24hStudent];
const userId = (req) => req.user.id || req.user._id;

function sendError(res, err) {
  if (err && err.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      code: err.code || undefined,
      ...(typeof err.currentXp === 'number' ? { currentXp: err.currentXp } : {}),
      ...(typeof err.needXp === 'number' ? { needXp: err.needXp } : {}),
      ...(typeof err.isFreeTier === 'boolean' ? { isFreeTier: err.isFreeTier } : {}),
      ...(err.suggestedAction ? { suggestedAction: err.suggestedAction } : {}),
      ...(err.xpWallet ? { xpWallet: err.xpWallet } : {}),
      ...(err.questionQuota ? { questionQuota: err.questionQuota } : {}),
      ...(err.imageQuota ? { imageQuota: err.imageQuota } : {}),
    });
  }
  logger.error('[DAILY_PRACTICE]', err);
  return res.status(500).json({ success: false, message: 'Lỗi server nội bộ' });
}

const handle = (fn) => async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    return res.json({ success: true, data: await fn(req) });
  } catch (err) {
    return sendError(res, err);
  }
};

// ── Admin ────────────────────────────────────────────────────────────────────
router.get('/topics', ...requireAdmin, handle(() => service.listTopics({ includeInactive: true })));
router.post('/topics', ...requireAdmin, handle((req) => service.createTopic(req.body || {})));
router.post('/curriculum/outline-from-document', ...requireAdmin, handle((req) => aiService.generateCurriculumOutline({
  sourceFileUrl: req.body?.sourceFileUrl,
  sourceFileName: req.body?.sourceFileName,
})));
router.put('/topics/:id', ...requireAdmin, handle((req) => service.updateTopic(req.params.id, req.body || {})));
router.delete('/topics/:id', ...requireAdmin, handle((req) => service.deleteTopic(req.params.id)));
router.post('/topics/:id/publish-drafts', ...requireAdmin, handle((req) => service.publishDrafts(req.params.id)));
router.post('/starter', ...requireAdmin, handle(() => starter.installStarterContent()));
router.get('/xp-packs', ...requireAdmin, handle(() => service.listXpPacks()));
router.put('/xp-packs', ...requireAdmin, handle((req) => service.saveXpPackPrices(req.body?.prices || {})));

// Chặng lộ trình
router.get('/topics/:id/units', ...requireAdmin, handle((req) => pathService.listUnits(req.params.id)));
router.post('/topics/:id/units', ...requireAdmin, handle((req) => pathService.createUnit(req.params.id, req.body || {})));
router.put('/topics/:id/units/order', ...requireAdmin, handle((req) => pathService.reorderUnits(req.params.id, req.body?.unitIds)));
router.post('/topics/:id/units/assign-unassigned', ...requireAdmin, handle((req) => pathService.assignUnassigned(req.params.id, {
  unitId: String(req.body?.unitId || ''),
  title: String(req.body?.title || ''),
})));
router.put('/units/:id', ...requireAdmin, handle((req) => pathService.updateUnit(req.params.id, req.body || {})));
router.delete('/units/:id', ...requireAdmin, handle((req) => pathService.deleteUnit(req.params.id)));

router.get('/questions', ...requireAdmin, handle((req) => service.listQuestions({
  topicId: req.query.topicId,
  difficulty: req.query.difficulty,
  type: req.query.type,
  status: req.query.status,
  unitId: req.query.unitId,
  nodeKey: req.query.nodeKey,
  forTestOut: req.query.forTestOut,
  limit: req.query.limit,
  offset: req.query.offset,
})));
router.post('/questions', ...requireAdmin, handle((req) => service.createQuestion(req.body || {}, userId(req))));
router.post('/questions/ai-generate', ...requireAdmin, handle((req) => aiService.generateDrafts(req.body || {}, userId(req))));
router.put('/questions/:id', ...requireAdmin, handle((req) => service.updateQuestion(req.params.id, req.body || {})));
router.delete('/questions/:id', ...requireAdmin, handle((req) => service.deleteQuestion(req.params.id)));
router.post('/exercises/test-grade', ...requireAdmin, handle((req) => pathService.testGradeExercise(req.body || {})));

// ── Học viên (web + mobile dùng chung) ────────────────────────────────────────
router.get('/my/overview', ...requireStudent, handle((req) => service.getOverview(userId(req))));
router.put('/my/preferences', ...requireStudent, handle((req) => service.updatePreferences(userId(req), {
  microGoalMinutes: req.body?.microGoalMinutes,
  streakReminderEnabled: req.body?.streakReminderEnabled,
})));
router.get('/my/path', ...requireStudent, handle((req) => pathService.getPath(userId(req), {
  summary: req.query?.summary === '1' || req.query?.summary === 'true',
  authStudent: req.user?.role === 'student' ? req.user : null,
})));
router.put('/my/path/active-topic', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.setActivePathTopic(userId(req), req.body?.topicId)));
router.get('/my/path/units/:unitId/videos', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.unitVideos(userId(req), req.params.unitId)));
router.post('/my/path/units/:unitId/videos/:videoId/checks/:checkId/answer', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.answerVideoCheck(userId(req), {
  unitId: req.params.unitId,
  videoId: decodeURIComponent(req.params.videoId),
  checkId: req.params.checkId,
  choiceIndex: req.body?.choiceIndex,
  text: req.body?.text,
  imageDataUrl: req.body?.imageDataUrl,
})));
router.post(['/my/path/videos/check', '/path/videos/check'], ...requireGiaSuTinHoc24hPath, handle((req) => pathService.answerVideoCheck(userId(req), {
  unitId: req.body?.unitId,
  videoId: decodeURIComponent(req.body?.videoId || ''),
  checkId: req.body?.checkId,
  checkIndex: req.body?.checkIndex,
  choiceIndex: req.body?.choiceIndex !== undefined ? req.body.choiceIndex : req.body?.optionIndex,
  text: req.body?.text,
  imageDataUrl: req.body?.imageDataUrl,
})));
router.post('/my/path/units/:unitId/videos/:videoId/checks/:checkId/hint', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.buyVideoHint(userId(req), {
  unitId: req.params.unitId,
  videoId: decodeURIComponent(req.params.videoId),
  checkId: req.params.checkId,
})));
router.post(['/my/path/videos/hint', '/path/videos/hint'], ...requireGiaSuTinHoc24hPath, handle((req) => pathService.buyVideoHint(userId(req), {
  unitId: req.body?.unitId,
  videoId: decodeURIComponent(req.body?.videoId || ''),
  checkId: req.body?.checkId,
  checkIndex: req.body?.checkIndex,
})));
router.post('/my/path/units/:unitId/videos/:videoId/checks/:checkId/skip', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.skipVideoCheck(userId(req), {
  unitId: req.params.unitId,
  videoId: decodeURIComponent(req.params.videoId),
  checkId: req.params.checkId,
})));
router.post(['/my/path/videos/skip', '/path/videos/skip'], ...requireGiaSuTinHoc24hPath, handle((req) => pathService.skipVideoCheck(userId(req), {
  unitId: req.body?.unitId,
  videoId: decodeURIComponent(req.body?.videoId || ''),
  checkId: req.body?.checkId,
  checkIndex: req.body?.checkIndex,
})));
router.post('/my/path/videos/watched', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.markVideoWatched(userId(req), {
  unitId: req.body?.unitId,
  videoId: String(req.body?.videoId || ''),
  watchRatio: req.body?.watchRatio,
})));
router.post('/my/path/units/:unitId/sections/complete', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.toggleSectionProgress(userId(req), {
  unitId: req.params.unitId,
  nodeKey: String(req.body?.nodeKey || ''),
  difficulty: String(req.body?.difficulty || ''),
  sectionKey: String(req.body?.sectionKey || ''),
  completed: req.body?.completed !== false,
})));
router.post('/my/path/units/:unitId/nodes/:nodeKey/exercises/:exerciseId/submit', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.submitNodeExercise(userId(req), {
  unitId: req.params.unitId,
  nodeKey: decodeURIComponent(req.params.nodeKey || ''),
  exerciseId: decodeURIComponent(req.params.exerciseId || ''),
  answer: req.body?.answer,
})));
router.get('/my/path/units/:unitId/nodes/:nodeKey/exercises/:exerciseId/hint', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.getNodeExerciseHint(userId(req), {
  unitId: req.params.unitId,
  nodeKey: decodeURIComponent(req.params.nodeKey || ''),
  exerciseId: decodeURIComponent(req.params.exerciseId || ''),
})));
router.post('/my/path/units/:unitId/nodes/:nodeKey/exercises/skip-stage', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.skipNodeExercisesForStage(userId(req), {
  unitId: req.params.unitId,
  nodeKey: decodeURIComponent(req.params.nodeKey || ''),
})));
router.post('/my/path/units/:unitId/chest/claim', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.claimUnitChest(userId(req), req.params.unitId)));
router.post('/my/daily-quests/:questId/claim', ...requireStudent, handle((req) => service.claimDailyQuest(userId(req), req.params.questId)));
router.post('/my/sessions', ...requireStudent, handle((req) => service.startSession(userId(req), {
  topicId: req.body?.topicId,
  difficulty: String(req.body?.difficulty || ''),
  mode: req.body?.mode === 'path' ? 'path' : 'free',
  unitId: req.body?.unitId,
  step: String(req.body?.step || ''),
  nodeKey: String(req.body?.nodeKey || req.body?.pathNodeKey || ''),
  testOut: req.body?.testOut === true,
})));
router.post('/my/sessions/:id/answer', ...requireStudent, handle((req) => service.answerQuestion(userId(req), req.params.id, {
  questionId: req.body?.questionId,
  answer: req.body?.answer,
})));
router.post('/my/sessions/:id/hint', ...requireStudent, handle((req) => service.useHint(userId(req), req.params.id, {
  questionId: req.body?.questionId,
})));
router.post('/my/sessions/:id/finish', ...requireStudent, handle((req) => service.finishSession(userId(req), req.params.id)));
router.post('/my/sessions/:id/abandon', ...requireStudent, handle((req) => service.abandonSession(userId(req), req.params.id)));
router.post('/my/spaced-review/start', ...requireStudent, handle((req) => service.startSpacedReviewSession(userId(req))));
router.post('/my/referral/redeem', ...requireStudent, handle((req) => service.redeemReferralCode(userId(req), req.body?.code, { io: req.app.get('io') })));
router.get('/my/shop', ...requireStudent, handle((req) => service.getXpShopState(userId(req))));
router.post('/my/shop/redeem', ...requireStudent, handle((req) => service.redeemXpShopItem(userId(req), String(req.body?.itemId || ''))));
router.post('/my/shop/equip', ...requireStudent, handle((req) => service.equipMascotAccessory(userId(req), String(req.body?.accessoryId || ''))));
router.get('/my/related-topics', ...requireStudent, handle((req) => service.relatedTopics({
  subjectId: String(req.query?.subjectId || ''),
  unitId: String(req.query?.unitId || ''),
})));
router.post('/my/ai-assistant', ...requireStudent, handle((req) => aiService.askLessonAssistant({
  question: req.body?.question,
  lessonTitle: req.body?.lessonTitle,
  unitTitle: req.body?.unitTitle,
  courseTitle: req.body?.courseTitle,
  history: req.body?.history,
  user: req.user,
})));
router.post('/my/knowledge-assessment/questions', ...requireGiaSuTinHoc24hPath, handle((req) => pathService.buildKnowledgeAssessmentQuiz(userId(req), {
  topicIds: req.body?.topicIds,
  count: req.body?.count,
})));
router.post('/my/placement-advice', ...requireStudent, handle((req) => aiService.placementAdvice({
  mode: req.body?.mode,
  selectedSubjects: req.body?.selectedSubjects,
  score: req.body?.score,
  total: req.body?.total,
  bySkill: req.body?.bySkill,
  wrongTopics: req.body?.wrongTopics,
  surveyLevel: req.body?.surveyLevel,
  topics: req.body?.topics,
})));
router.post(
  ['/my/xp/purchase', '/my/xp-purchases', '/my/xp-purchase', '/my-xp-purchases', '/my/xp/purchases'],
  ...requireStudent,
  handle((req) => service.createXpPurchase(userId(req), String(req.body?.packId || ''))),
);
router.get(
  ['/my/xp/purchase/:sessionId', '/my/xp-purchases/:sessionId', '/my/xp-purchase/:sessionId', '/my-xp-purchases/:sessionId', '/my/xp/purchases/:sessionId'],
  ...requireStudent,
  handle((req) => service.getXpPurchaseStatus(userId(req), req.params.sessionId)),
);
router.post(
  ['/my/xp/purchase/:sessionId/simulate-paid', '/my/xp-purchases/:sessionId/simulate-paid', '/my/xp-purchase/:sessionId/simulate-paid', '/my-xp-purchases/:sessionId/simulate-paid', '/my/xp/purchases/:sessionId/simulate-paid'],
  ...requireStudent,
  async (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      return res.status(404).json({ success: false, message: 'Không tìm thấy endpoint' });
    }
    try {
      return res.json({ success: true, data: await service.simulateXpPurchase(userId(req), req.params.sessionId) });
    } catch (err) {
      return sendError(res, err);
    }
  },
);

module.exports = router;
