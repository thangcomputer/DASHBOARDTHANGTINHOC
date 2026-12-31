import { apiFetch, keepalivePost } from './api';
import { LEARNING_GOAL_CHANGED_EVENT } from '../utils/learningGoal';
import { setGiaSuTinHoc24hMascotState } from '../utils/dewMascotAccessory';
import { emitAiQuotaUpdated } from '../components/ui/AiUsageIndicator';

export const DAILY_PRACTICE_STATS_EVENT = 'cms:daily-practice-stats';

export function emitDailyPracticeStats(patch) {
  if (!patch || typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(DAILY_PRACTICE_STATS_EVENT, { detail: patch }));
  } catch { /* ignore */ }
}

function emitLearningGoalChanged() {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(LEARNING_GOAL_CHANGED_EVENT));
  } catch { /* ignore */ }
}

const FULL_PATH_CACHE_MS = 4000;
let _lastFullPathCache = null;

async function parse(res, emitStats = false, extraStatsMeta = null) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    if (emitStats && typeof data?.currentXp === 'number') {
      emitDailyPracticeStats({ xpTotal: data.currentXp });
    }
    if (data?.questionQuota || data?.imageQuota) {
      emitAiQuotaUpdated({
        ...(data.questionQuota ? { questionQuota: data.questionQuota } : {}),
        ...(data.imageQuota ? { imageQuota: data.imageQuota } : {}),
      });
    }
    const err = new Error(data.message || `Lỗi ${res.status}`);
    err.status = res.status;
    err.code = data.code || '';
    if (typeof data?.currentXp === 'number') err.currentXp = data.currentXp;
    if (typeof data?.needXp === 'number') err.needXp = data.needXp;
    if (data?.questionQuota) err.questionQuota = data.questionQuota;
    if (data?.imageQuota) err.imageQuota = data.imageQuota;
    throw err;
  }
  const payload = data.data;
  if (payload && typeof payload === 'object' && (payload.questionQuota || payload.imageQuota)) {
    emitAiQuotaUpdated({
      ...(payload.questionQuota ? { questionQuota: payload.questionQuota } : {}),
      ...(payload.imageQuota ? { imageQuota: payload.imageQuota } : {}),
    });
  }
  if (emitStats && payload && typeof payload === 'object') {
    const statsPatch = payload.stats && typeof payload.stats === 'object' ? { ...payload.stats } : {};
    if (typeof payload.profileXp === 'number') statsPatch.xpTotal = payload.profileXp;
    if (typeof payload.studyXpTotal === 'number') statsPatch.studyXpTotal = payload.studyXpTotal;
    else if (typeof payload.userXP === 'number' && typeof statsPatch.studyXpTotal !== 'number') {
      statsPatch.studyXpTotal = payload.userXP;
    }
    if (typeof payload.purchasedXp === 'number') statsPatch.purchasedXp = payload.purchasedXp;
    if (typeof payload.dailyXp === 'number') statsPatch.dailyXp = payload.dailyXp;
    if (typeof payload.todayXp === 'number') statsPatch.todayXp = payload.todayXp;
    if (Array.isArray(payload.claimedDailyQuestIds)) statsPatch.claimedDailyQuestIds = payload.claimedDailyQuestIds;
    if (payload.microGoalMinutes !== undefined) statsPatch.microGoalMinutes = payload.microGoalMinutes;
    if (typeof payload.streakReminderEnabled === 'boolean' || payload.streakReminderEnabled === null) {
      statsPatch.streakReminderEnabled = payload.streakReminderEnabled;
    }
    const ownedList = Array.isArray(payload.ownedMascotIds)
      ? payload.ownedMascotIds
      : (Array.isArray(payload.ownedMascotAccessories)
        ? payload.ownedMascotAccessories
        : (Array.isArray(statsPatch.ownedMascotIds)
          ? statsPatch.ownedMascotIds
          : (Array.isArray(statsPatch.ownedMascotAccessories) ? statsPatch.ownedMascotAccessories : null)));
    const equipped = typeof payload.equippedMascotId === 'string'
      ? payload.equippedMascotId
      : (typeof payload.equippedMascotAccessory === 'string'
        ? payload.equippedMascotAccessory
        : (typeof statsPatch.equippedMascotId === 'string'
          ? statsPatch.equippedMascotId
          : (typeof statsPatch.equippedMascotAccessory === 'string' ? statsPatch.equippedMascotAccessory : null)));
    if (ownedList !== null || equipped !== null) {
      setGiaSuTinHoc24hMascotState({
        ...(ownedList !== null ? { ownedMascotIds: ownedList } : {}),
        ...(equipped !== null ? { equippedMascotId: equipped } : {}),
      });
    }
    if (Object.keys(statsPatch).length > 0) {
      emitDailyPracticeStats(extraStatsMeta ? { ...statsPatch, ...extraStatsMeta } : statsPatch);
    }
  }
  return payload;
}

const json = (method, body) => ({ method, body: JSON.stringify(body || {}) });

const dailyPracticeApi = {
  student: {
    overview: async () => parse(await apiFetch('/daily-practice/my/overview', { cache: 'no-store' }), true, { _fromOverviewRead: true }),
    updatePreferences: async (body) => parse(await apiFetch('/daily-practice/my/preferences', json('PUT', body)), true),
    start: async (topicId, difficulty) => parse(await apiFetch('/daily-practice/my/sessions', json('POST', { topicId, difficulty })), true),
    path: async () => {
      const data = await parse(await apiFetch('/daily-practice/my/path', { cache: 'no-store' }));
      if (data && typeof data === 'object') {
        _lastFullPathCache = { data, expiresAt: Date.now() + FULL_PATH_CACHE_MS };
      }
      return data;
    },
    pathSummary: async () => {
      if (_lastFullPathCache && _lastFullPathCache.expiresAt > Date.now()) {
        return _lastFullPathCache.data;
      }
      return parse(await apiFetch('/daily-practice/my/path?summary=1', { cache: 'no-store' }));
    },
    setActivePathTopic: async (topicId) => parse(await apiFetch('/daily-practice/my/path/active-topic', {
      method: 'PUT',
      body: JSON.stringify({ topicId }),
    })),
    unitVideos: async (unitId) => parse(await apiFetch(`/daily-practice/my/path/units/${unitId}/videos`, { cache: 'no-store' })),
    videoWatched: async (unitId, videoId) => {
      const data = await parse(await apiFetch('/daily-practice/my/path/videos/watched', json('POST', { unitId, videoId })));
      emitLearningGoalChanged();
      return data;
    },
    completeSection: async (unitId, body) => {
      const data = await parse(await apiFetch(`/daily-practice/my/path/units/${encodeURIComponent(unitId)}/sections/complete`, json('POST', body)));
      if (body?.sectionKey === 'video' && body?.completed !== false) {
        emitLearningGoalChanged();
      }
      return data;
    },
    submitExercise: async (unitId, nodeKey, exerciseId, answer) => parse(await apiFetch(
      `/daily-practice/my/path/units/${encodeURIComponent(unitId)}/nodes/${encodeURIComponent(nodeKey)}/exercises/${encodeURIComponent(exerciseId)}/submit`,
      json('POST', { answer }),
    ), true),
    getExerciseHint: async (unitId, nodeKey, exerciseId) => parse(await apiFetch(
      `/daily-practice/my/path/units/${encodeURIComponent(unitId)}/nodes/${encodeURIComponent(nodeKey)}/exercises/${encodeURIComponent(exerciseId)}/hint`,
    ), true),
    skipNodeExercises: async (unitId, nodeKey) => parse(await apiFetch(
      `/daily-practice/my/path/units/${encodeURIComponent(unitId)}/nodes/${encodeURIComponent(nodeKey)}/exercises/skip-stage`,
      json('POST', {}),
    ), true),
    claimUnitChest: async (unitId) => parse(await apiFetch(`/daily-practice/my/path/units/${encodeURIComponent(unitId)}/chest/claim`, json('POST', {})), true),
    claimDailyQuest: async (questId) => {
      const payload = await parse(await apiFetch(`/daily-practice/my/daily-quests/${encodeURIComponent(questId)}/claim`, json('POST', {})), true);
      emitLearningGoalChanged();
      return payload;
    },
    answerVideoCheck: async (unitId, videoId, checkId, body) => parse(await apiFetch(
      `/daily-practice/my/path/units/${unitId}/videos/${encodeURIComponent(videoId)}/checks/${checkId}/answer`,
      json('POST', body),
    ), true),
    buyVideoHint: async (unitId, videoId, checkId) => parse(await apiFetch(
      `/daily-practice/my/path/units/${unitId}/videos/${encodeURIComponent(videoId)}/checks/${checkId}/hint`,
      json('POST', {}),
    ), true),
    skipVideoCheck: async (unitId, videoId, checkId) => parse(await apiFetch(
      `/daily-practice/my/path/units/${unitId}/videos/${encodeURIComponent(videoId)}/checks/${checkId}/skip`,
      json('POST', {}),
    ), true),
    startPath: async (unitId, step, testOut = false, nodeKey = '') => parse(await apiFetch('/daily-practice/my/sessions', json('POST', {
      mode: 'path', unitId, step, testOut, nodeKey,
    })), true),
    answer: async (sessionId, questionId, answer) => parse(await apiFetch(`/daily-practice/my/sessions/${sessionId}/answer`, json('POST', { questionId, answer })), true),
    hint: async (sessionId, questionId) => parse(await apiFetch(`/daily-practice/my/sessions/${sessionId}/hint`, json('POST', { questionId })), true),
    finish: async (sessionId) => parse(await apiFetch(`/daily-practice/my/sessions/${sessionId}/finish`, json('POST')), true),
    abandon: async (sessionId) => parse(await apiFetch(`/daily-practice/my/sessions/${sessionId}/abandon`, json('POST')), true),
    abandonBeacon: (sessionId) => keepalivePost(`/daily-practice/my/sessions/${sessionId}/abandon`, {}, 'student'),
    relatedTopics: async (subjectId, unitId = '') => {
      const query = new URLSearchParams({ subjectId, ...(unitId ? { unitId } : {}) }).toString();
      return parse(await apiFetch(`/daily-practice/my/related-topics?${query}`));
    },
    askLessonAssistant: async (body) => parse(await apiFetch('/daily-practice/my/ai-assistant', json('POST', body))),
    knowledgeAssessmentQuestions: async (body) => parse(await apiFetch('/daily-practice/my/knowledge-assessment/questions', json('POST', body))),
    placementAdvice: async (body) => parse(await apiFetch('/daily-practice/my/placement-advice', json('POST', body))),
    buyXp: async (packId) => parse(await apiFetch('/daily-practice/my/xp/purchase', json('POST', { packId }))),
    startSpacedReview: async () => parse(await apiFetch('/daily-practice/my/spaced-review/start', json('POST')), true),
    redeemReferral: async (code) => parse(await apiFetch('/daily-practice/my/referral/redeem', json('POST', { code })), true),
    shop: async () => parse(await apiFetch('/daily-practice/my/shop', { cache: 'no-store' }), true),
    redeemShopItem: async (itemId) => parse(await apiFetch('/daily-practice/my/shop/redeem', json('POST', { itemId })), true),
    equipMascotAccessory: async (accessoryId) => parse(await apiFetch('/daily-practice/my/shop/equip', json('POST', { accessoryId })), true),
    xpPurchaseStatus: async (sessionId) => parse(await apiFetch(`/daily-practice/my/xp/purchase/${encodeURIComponent(sessionId)}`, { cache: 'no-store' }), true),
    simulateXpPaid: async (sessionId) => parse(await apiFetch(`/daily-practice/my/xp/purchase/${encodeURIComponent(sessionId)}/simulate-paid`, json('POST')), true),
  },
  admin: {
    topics: async () => parse(await apiFetch('/daily-practice/topics')),
    createTopic: async (body) => parse(await apiFetch('/daily-practice/topics', json('POST', body))),
    updateTopic: async (id, body) => parse(await apiFetch(`/daily-practice/topics/${id}`, json('PUT', body))),
    deleteTopic: async (id) => parse(await apiFetch(`/daily-practice/topics/${id}`, { method: 'DELETE' })),
    publishDrafts: async (id) => parse(await apiFetch(`/daily-practice/topics/${id}/publish-drafts`, json('POST'))),
    installStarter: async () => parse(await apiFetch('/daily-practice/starter', json('POST'))),
    xpPacks: async () => parse(await apiFetch('/daily-practice/xp-packs')),
    saveXpPacks: async (prices) => parse(await apiFetch('/daily-practice/xp-packs', json('PUT', { prices }))),
    questions: async (params) => {
      const query = new URLSearchParams(Object.entries(params || {}).filter(([, value]) => value)).toString();
      return parse(await apiFetch(`/daily-practice/questions?${query}`));
    },
    createQuestion: async (body) => parse(await apiFetch('/daily-practice/questions', json('POST', body))),
    updateQuestion: async (id, body) => parse(await apiFetch(`/daily-practice/questions/${id}`, json('PUT', body))),
    deleteQuestion: async (id) => parse(await apiFetch(`/daily-practice/questions/${id}`, { method: 'DELETE' })),
    aiGenerate: async (body) => parse(await apiFetch('/daily-practice/questions/ai-generate', json('POST', body))),
    curriculumOutlineFromDocument: async (body) => parse(await apiFetch('/daily-practice/curriculum/outline-from-document', json('POST', body))),
    testGradeExercise: async (body) => parse(await apiFetch('/daily-practice/exercises/test-grade', json('POST', body))),
    units: async (topicId) => parse(await apiFetch(`/daily-practice/topics/${topicId}/units`)),
    createUnit: async (topicId, body) => parse(await apiFetch(`/daily-practice/topics/${topicId}/units`, json('POST', body))),
    reorderUnits: async (topicId, unitIds) => parse(await apiFetch(`/daily-practice/topics/${topicId}/units/order`, json('PUT', { unitIds }))),
    assignUnassigned: async (topicId, body) => parse(await apiFetch(`/daily-practice/topics/${topicId}/units/assign-unassigned`, json('POST', body))),
    updateUnit: async (id, body) => parse(await apiFetch(`/daily-practice/units/${id}`, json('PUT', body))),
    deleteUnit: async (id) => parse(await apiFetch(`/daily-practice/units/${id}`, { method: 'DELETE' })),
  },
};

export default dailyPracticeApi;
