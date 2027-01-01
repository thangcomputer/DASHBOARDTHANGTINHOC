import { DeviceEventEmitter } from 'react-native';
import { MobileApiError, mobileApiRequest } from './apiClient';
import { invalidateLearningGoalCache, LEARNING_GOAL_CHANGED_EVENT } from './learningGoalApi';
import {
  emitAiQuotaUpdated,
  type AiImageQuota,
  type AiQuestionQuota,
} from './aiSupportApi';
import { coalesceCached, invalidateCache, peekCached, setCached } from '../utils/requestCache';
import { setGiaSuTinHoc24hMascotState } from '../utils/dewMascotStore';
import { finishXpBreakdown } from '../../../shared/dailyPractice/finishXpBonus.mjs';
import type { RibbonTab } from '../constants/ribbonPresets';

const DP_OVERVIEW_CACHE_KEY = 'daily-practice:overview';
const DP_PATH_CACHE_KEY = 'daily-practice:path';
const DP_PATH_SUMMARY_CACHE_KEY = 'daily-practice:path-summary';
const DP_CACHE_TTL_MS = 4 * 1000;

export type DpOverviewPayload = {
  topics: DpTopic[];
  stats: DpStats;
  spacedRepetition?: DpSpacedRepetitionSummary | null;
  referral?: DpReferralInfo | null;
};

export const DAILY_PRACTICE_STATS_EVENT = 'cms:daily-practice-stats';
export const OPEN_XP_SHOP_EVENT = 'cms:open-xp-shop';
export const QUESTION_STAKE_XP = 5;
export const SESSION_STAKE_XP = 50;
export const TEST_OUT_XP = 40;
export const UNIT_CHEST_REWARD_XP = 50;

export function openXpShopModal() {
  DeviceEventEmitter.emit(OPEN_XP_SHOP_EVENT);
}

export function emitDailyPracticeStats(payload: unknown) {
  if (!payload || typeof payload !== 'object') return;
  const obj = payload as Record<string, unknown>;
  const stats = (obj.stats && typeof obj.stats === 'object') ? { ...(obj.stats as Record<string, unknown>) } : {};
  if (typeof obj.profileXp === 'number') {
    stats.xpTotal = obj.profileXp;
  }
  if (typeof obj.currentXp === 'number' && typeof stats.xpTotal !== 'number') {
    stats.xpTotal = obj.currentXp;
  }
  if (typeof obj.xpTotal === 'number' && typeof stats.xpTotal !== 'number') {
    stats.xpTotal = obj.xpTotal;
  }
  if (typeof obj.studyXpTotal === 'number') {
    stats.studyXpTotal = obj.studyXpTotal;
  } else if (typeof obj.userXP === 'number' && typeof stats.studyXpTotal !== 'number') {
    stats.studyXpTotal = obj.userXP;
  }
  for (const key of [
    'studyXpTotal',
    'purchasedXp',
    'dailyXp',
    'dailyAllowanceXp',
    'dailyRefillXp',
    'xpEmpty',
    'todayXp',
    'todayXpCap',
    'todayQuestions',
    'todayVideos',
    'claimedDailyQuestIds',
    'streak',
    'bestStreak',
    'playedToday',
    'microGoalMinutes',
    'streakReminderEnabled',
  ] as const) {
    if (obj[key] !== undefined && stats[key] === undefined) {
      stats[key] = obj[key];
    }
  }
  const ownedMascots = Array.isArray(obj.ownedMascotIds)
    ? obj.ownedMascotIds
    : (Array.isArray(obj.ownedMascotAccessories)
      ? obj.ownedMascotAccessories
      : (Array.isArray(stats.ownedMascotIds)
        ? stats.ownedMascotIds
        : (Array.isArray(stats.ownedMascotAccessories) ? stats.ownedMascotAccessories : null)));
  const equippedMascot = typeof obj.equippedMascotId === 'string'
    ? obj.equippedMascotId
    : (typeof obj.equippedMascotAccessory === 'string'
      ? obj.equippedMascotAccessory
      : (typeof stats.equippedMascotId === 'string'
        ? stats.equippedMascotId
        : (typeof stats.equippedMascotAccessory === 'string' ? stats.equippedMascotAccessory : null)));
  if (ownedMascots !== null || equippedMascot !== null) {
    setGiaSuTinHoc24hMascotState({
      ...(ownedMascots !== null ? { ownedMascotIds: ownedMascots } : {}),
      ...(equippedMascot !== null ? { equippedMascotId: equippedMascot } : {}),
    });
  }
  if (Object.keys(stats).length === 0) return;
  const cachedOverview = peekCached<DpOverviewPayload>(DP_OVERVIEW_CACHE_KEY);
  if (cachedOverview?.stats) {
    setCached(
      DP_OVERVIEW_CACHE_KEY,
      { ...cachedOverview, stats: { ...cachedOverview.stats, ...(stats as Partial<DpStats>) } },
      DP_CACHE_TTL_MS,
    );
  }
  DeviceEventEmitter.emit(DAILY_PRACTICE_STATS_EVENT, stats);
}

export type DpDifficulty = 'easy' | 'medium' | 'hard';
export type DpType = 'mcq' | 'truefalse' | 'order' | 'match' | 'fill' | 'sort' | 'ribbon_sim' | 'video';

export type DpXpPack = {
  id?: string;
  xp: number;
  priceVnd: number;
  label: string;
};

export type DpTopic = {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  counts: { easy: number; medium: number; hard: number };
};

export type DpSpacedRepetitionSummary = {
  totalQueued: number;
  dueCount: number;
  nextDueDay: string;
  rewardXp: number;
};

export type DpPlacementSkillRow = {
  skill: string;
  keywords?: string[];
  correct: number;
  total: number;
  percent: number;
};

export type DpPlacementAdvice = {
  summary?: string;
  recommendedTopic?: string;
  levelLabel?: string;
  strengths?: string[];
  focus?: string[];
  plan?: Array<{ title: string; detail?: string }>;
};

export type DpKnowledgeAssessmentSubject = {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  completedUnits: number;
  totalUnits: number;
};

export type DpKnowledgeAssessmentQuestion = {
  id: string;
  topicId: string;
  topicName: string;
  unitTitle?: string;
  skill: string;
  difficulty?: string;
  question: string;
  options: string[];
  answer: number;
  tip?: string;
};

export type DpKnowledgeAssessmentQuiz = {
  completedSubjects: DpKnowledgeAssessmentSubject[];
  selectedSubjects: DpKnowledgeAssessmentSubject[];
  questions: DpKnowledgeAssessmentQuestion[];
};

export type DpReferralInfo = {
  enabled?: boolean;
  rewardType?: 'discount' | 'xp';
  code: string;
  discountAmountVnd?: number;
  referrerRewardVnd?: number;
  minOrderAmountVnd?: number;
  availableDiscountVnd?: number;
  usedDiscountVnd?: number;
  earnedDiscountVnd?: number;
  rewardXp?: number;
  referralCount: number;
  referralXpEarned?: number;
  redeemed: boolean;
  referredByCode?: string;
};

export type DpStats = {
  xpTotal: number;
  studyXpTotal?: number;
  purchasedXp?: number;
  dailyXp?: number;
  dailyAllowanceXp?: number;
  dailyRefillXp?: number;
  sessionStakeXp?: number;
  xpEmpty?: boolean;
  xpPacks?: DpXpPack[];
  streak: number;
  bestStreak: number;
  playedToday: boolean;
  sessionsCount: number;
  todaySessions?: number;
  todayQuestions?: number;
  todayVideos?: number;
  todayMinutes?: number;
  todayXp?: number;
  todayPlayers?: number;
  claimedDailyQuestIds?: string[];
  streakState?: 'new' | 'active' | 'at_risk' | 'lost';
  lostStreak?: number;
  missedDays?: number;
  planType?: DpPlanType | string;
  todayXpCap?: number;
  xpCapReached?: boolean;
  spacedRepetition?: DpSpacedRepetitionSummary | null;
  referral?: DpReferralInfo | null;
  ownedMascotIds?: string[];
  equippedMascotId?: string;
  ownedMascotAccessories?: string[];
  equippedMascotAccessory?: string;
  microGoalMinutes?: number | null;
  streakReminderEnabled?: boolean | null;
};

export type DpShopResponse = {
  userXP?: number;
  studyXpTotal?: number;
  streakFreezeCount?: number;
  doubleXpUntil?: string | null;
  canRecoverStreak?: boolean;
  recoverableStreakDays?: number;
  ownedMascotIds?: string[];
  equippedMascotId?: string;
  ownedMascotAccessories?: string[];
  equippedMascotAccessory?: string;
  stats?: DpStats;
};

export type DpQuestion = {
  id: string;
  type: DpType;
  difficulty: DpDifficulty;
  prompt: string;
  imageUrl: string;
  options?: string[];
  items?: string[];
  lefts?: string[];
  rights?: string[];
  segments?: Array<{ text?: string; blank?: number }>;
  bank?: string[];
  groups?: string[];
  app?: string;
  tabs?: RibbonTab[];
  correctTabId?: string;
  correctCommandId?: string;
  xpReward?: number;
  rewardXp?: number;
  watched?: boolean;
  passedCheckIds?: string[];
  video?: {
    id?: string;
    title?: string;
    url?: string;
    antiSeek?: boolean;
    checks?: DpVideoCheck[];
  };
};

export type DpAnswer =
  | { index: number }
  | { value: boolean }
  | { items: string[] }
  | { pairs: Array<{ left: string; right: string }> }
  | { blanks: string[] }
  | { placements: Record<string, string>; entries?: Array<{ item: string; group: string }> }
  | { tabId: string; commandId: string };

export type DpCorrectAnswer = {
  text: string;
  correctIndex?: number;
  answerBool?: boolean;
  items?: string[];
  pairs?: Array<{ left: string; right: string }>;
  answers?: string[];
  groups?: Array<{ name: string; items: string[] }>;
  tabId?: string;
  commandId?: string;
};

export type DpAnswerResult = {
  correct: boolean;
  xp: number;
  rewardXp?: number;
  studyXpTotal?: number;
  sessionXp: number;
  correctCount: number;
  answered: number;
  correctAnswer: DpCorrectAnswer;
  explanation: string;
  profileXp?: number;
  wrongPenaltyXp?: number;
  wrongTryCount?: number;
  xpDelta?: number;
};

export type DpReveal = {
  eliminate?: number[];
  first?: string;
  pair?: { left: string; right: string };
  blank?: { index: number; word: string };
  item?: { name: string; group: string };
  tabId?: string;
};

export type DpStepKey = 'learn' | 'practice' | 'challenge' | 'checkpoint' | string;
export type DpNodeState = 'completed' | 'active' | 'locked';

export type DpVideoCheck = {
  id?: string;
  _id?: string;
  atSec?: number;
  kind?: string;
  prompt: string;
  choices?: string[];
  options: string[];
  hintCostXp?: number;
  passed?: boolean;
  hintBought?: boolean;
  hint?: string;
  reviewHint?: string;
  reviewAnswer?: string;
  reviewChoiceIndex?: number;
};

export type DpPathStep = {
  key: DpStepKey;
  label: string;
  title?: string;
  content?: string;
  fileUrl?: string;
  fileName?: string;
  kind?: 'lesson' | 'quiz';
  difficulty: DpDifficulty | null;
  passPercent: number;
  state: DpNodeState;
  videos?: DpPathVideo[];
};

export type DpSectionKey = 'content' | 'file' | 'video' | 'practice';
export type DpSectionLockMode = 'auto' | 'unlocked' | 'locked';

export type DpLevelFile = {
  id: string;
  title?: string;
  url: string;
  name: string;
  size?: number;
};

export type DpVideoGuideFormula = {
  id?: string;
  title?: string;
  name?: string;
  formula?: string;
  syntax?: string;
  code?: string;
  note?: string;
  desc?: string;
  description?: string;
};

export type DpVideoGuideShortcut = string | {
  keys?: string;
  key?: string;
  shortcut?: string;
  title?: string;
  label?: string;
  desc?: string;
  description?: string;
};

export type DpVideoGuideChecklistItem = string | {
  id?: string;
  text?: string;
  label?: string;
  title?: string;
  desc?: string;
};

export type DpVideoGuide = {
  customized?: boolean;
  focusSummary?: string;
  formulas?: DpVideoGuideFormula[];
  shortcuts?: DpVideoGuideShortcut[];
  checklist?: DpVideoGuideChecklistItem[];
};

export type DpLevelSectionConfig = {
  sectionOrder: DpSectionKey[];
  hiddenSections?: DpSectionKey[];
  sequentialSections?: boolean;
  sectionLocks?: Partial<Record<DpSectionKey, DpSectionLockMode>>;
  content: { title?: string; description?: string; body?: string };
  files: DpLevelFile[];
  video: { id?: string; title?: string; url?: string; antiSeek?: boolean; checks?: DpVideoCheck[]; guide?: DpVideoGuide | null };
  practice: {
    title?: string;
    description?: string;
    itemOrder?: string[];
    video?: { id?: string; title?: string; url?: string; antiSeek?: boolean; checks?: DpVideoCheck[]; guide?: DpVideoGuide | null };
  };
};

export type DpNodeExercise = {
  id: string;
  title?: string;
  prompt?: string;
  description?: string;
  gradingMode?: 'auto' | 'ai' | 'hybrid';
  xpReward?: number;
  passed?: boolean;
  skipped?: boolean;
  fileUrl?: string;
  fileName?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  hint?: string;
  explanation?: string;
  sampleFormat?: string;
};

export type DpPathNode = {
  key: string;
  label: string;
  icon: string;
  kind?: 'study' | 'quiz';
  sortOrder: number;
  lockMode?: 'sequential' | 'unlocked' | 'locked';
  state: DpNodeState;
  progress?: number;
  hasStudyContent?: boolean;
  hasExercises?: boolean;
  exercisesTotalCount?: number;
  exercisesPassedCount?: number;
  exercisesSkippedCount?: number;
  hasIncompleteExercises?: boolean;
  exercises?: DpNodeExercise[];
  levels: DpPathStep[];
  levelConfigs?: Record<DpDifficulty, DpLevelSectionConfig>;
};

export type DpPathUnit = {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  bannerColor?: string;
  bannerMascot?: string;
  index: number;
  state: DpNodeState;
  testedOut: boolean;
  canTestOut: boolean;
  requiresSubscription?: boolean;
  requiresPreviousTopic?: boolean;
  previousTopicName?: string;
  lockMode?: 'unlocked' | 'sequential' | 'locked';
  adminLocked?: boolean;
  chestClaimed?: boolean;
  chestRewardXp?: number;
  completedSections?: string[];
  watchedVideoIds?: string[];
  passedExercises?: string[];
  skippedExercises?: string[];
  counts?: { easy?: number; medium?: number; hard?: number; draft?: number; total?: number };
  pathNodes: DpPathNode[];
  steps: DpPathStep[];
  videos?: DpPathVideo[];
  lesson: { unitId: string; subjectId: string; title: string } | null;
};

export type DpPathVideo = {
  id: string;
  title: string;
  url: string;
  fileUrl?: string;
  fileName?: string;
  antiSeek?: boolean;
  content?: string;
  state: DpNodeState;
  source?: 'unit' | 'step';
  step?: DpStepKey;
  stepLabel?: string;
  checks?: DpVideoCheck[];
  checksPassed?: boolean;
  hintCostXp?: number;
  guide?: DpVideoGuide | null;
};

/** Danh sách phát của popup video: video riêng của chặng + video buổi bài giảng đã gắn (nếu HV được mở). */
export type DpUnitVideos = {
  unitId: string;
  unitTitle: string;
  unitIndex: number;
  state: DpNodeState;
  videos: DpPathVideo[];
  passedCheckIds?: string[];
  lesson: {
    unitId: string;
    subjectId: string;
    title: string;
    locked: boolean;
    message: string;
    videos: Array<{ id: string; title: string; url: string }>;
  } | null;
};

export type DpNextStep = {
  unitId: string;
  unitTitle: string;
  nodeKey: string;
  nodeLabel: string;
  step: DpStepKey;
  stepLabel: string;
  kind?: 'lesson' | 'quiz';
};

export type DpTopicPath = {
  topic: {
    id: string;
    name: string;
    description: string;
    icon: string;
    color: string;
    unlockMode?: 'sequential' | 'open' | 'locked';
    adminLocked?: boolean;
    requireSubscription?: boolean;
    requiresSubscription?: boolean;
    requiresPreviousTopic?: boolean;
    previousTopicName?: string;
    hasFullAccess?: boolean;
  };
  locked?: boolean;
  units: DpPathUnit[];
  completedUnits: number;
  totalUnits: number;
  next: DpNextStep | null;
};

export type DpPathResult = {
  unitId: string;
  unitTitle: string;
  step: DpStepKey;
  stepLabel: string;
  testOut: boolean;
  passed: boolean;
  scorePercent: number;
  passPercent: number;
  unitCompleted: boolean;
  unlockedUnit: { id: string; title: string; index: number } | null;
  topicCompleted: boolean;
  next: DpNextStep | null;
};

export type DpSession = {
  id: string;
  mode?: 'path' | 'free';
  topic?: { id?: string; name?: string } | null;
  difficulty: DpDifficulty;
  preserveOrder?: boolean;
  total: number;
  questions: DpQuestion[];
  xpDisabled?: boolean;
  stakeXp?: number;
  perQuestionStakeXp?: number;
  sessionStakeXp?: number;
  recovery?: boolean;
  review?: boolean;
  spacedReview?: boolean;
  spacedRewardXp?: number;
  mandatory?: boolean;
  profileXp?: number;
  xpPacks?: DpXpPack[];
  path?: {
    unitId: string;
    unitTitle: string;
    unitIndex: number;
    pathNodeKey?: string;
    pathNodeLabel?: string;
    step: DpStepKey;
    stepLabel: string;
    testOut: boolean;
    review?: boolean;
    passPercent: number;
  };
};

export type DpSummary = {
  id?: string;
  sessionId?: string;
  total: number;
  correctCount: number;
  scorePercent?: number;
  passed?: boolean;
  stars: number;
  xp: number;
  studyXpGained?: number;
  completionBonusXp?: number;
  bonusXp: number;
  hintPenaltyXp?: number;
  failPenaltyXp?: number;
  gainedXp: number;
  stakeXp?: number;
  recovery?: boolean;
  reviewMode?: boolean;
  spacedReview?: boolean;
  spacedRepetition?: DpSpacedRepetitionSummary | null;
  streakIncreased: boolean;
  stats: DpStats;
  review: Array<{ id: string; prompt: string; correct?: boolean; correctAnswer: DpCorrectAnswer; explanation: string }>;
  reviewAll?: Array<{ id: string; prompt: string; correct?: boolean; correctAnswer: DpCorrectAnswer; explanation: string }>;
  relatedLesson?: DpRelatedLesson | null;
  path?: DpPathResult | null;
  maxCombo?: number;
  durationSeconds?: number;
  firstToday?: boolean;
  week?: Array<{ day: string; label: string; played: boolean; today: boolean }>;
  xpDisabled?: boolean;
  xpCapReached?: boolean;
};

/** Video bài giảng admin gắn với chủ đề - mở đúng môn → buổi → mục. */
export type DpRelatedLesson = {
  subjectId: string;
  subjectName: string;
  courseId: string;
  unitId: string;
  unitTitle: string;
  sectionId: string;
  kind: 'video' | 'note' | 'practice' | '';
  itemTitle: string;
  completed?: boolean;
};

export type DpXpCheckout = {
  sessionId?: string;
  ref?: string;
  orderCode?: string;
  xp: number;
  amount: number;
  qrUrl?: string;
  bankName?: string;
  accountNo?: string;
  accountName?: string;
  transferContent?: string;
  canSimulate?: boolean;
  payment?: {
    qrUrl?: string;
    bankName?: string;
    accountNo?: string;
    accountName?: string;
    transferContent?: string;
    canSimulate?: boolean;
  };
};

export type DpXpPurchaseStatus = {
  sessionId?: string;
  orderCode?: string;
  ref?: string;
  paid?: boolean;
  status: 'pending' | 'paid' | 'expired' | 'cancelled' | string;
  xp?: number;
  currentXp?: number;
  profileXp?: number;
  purchasedXp?: number;
  dailyXp?: number;
};

async function call<T>(path: string, body?: unknown, method: 'POST' | 'PUT' | 'DELETE' = 'POST'): Promise<T> {
  try {
    const init = body === undefined && method === 'POST'
      ? undefined
      : {
          method,
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        };
    const payload = await mobileApiRequest<{ data?: T }>(
      `/daily-practice/my${path}`,
      init,
    );
    if (payload.data === undefined) throw new Error('Máy chủ không trả dữ liệu luyện tập');
    return payload.data;
  } catch (err) {
    if (err instanceof MobileApiError && typeof err.currentXp === 'number') {
      emitDailyPracticeStats({ xpTotal: err.currentXp });
    }
    throw err;
  }
}

/** Luyện tập hằng ngày - cùng API với web. */
export const dailyPracticeApi = {
  peekOverview: () => peekCached<DpOverviewPayload>(DP_OVERVIEW_CACHE_KEY),
  overview: (opts?: { force?: boolean }) => {
    if (opts?.force) invalidateCache(DP_OVERVIEW_CACHE_KEY);
    return coalesceCached(DP_OVERVIEW_CACHE_KEY, DP_CACHE_TTL_MS, () =>
      call<DpOverviewPayload>('/overview').then((data) => {
        emitDailyPracticeStats(data);
        return data;
      }),
    );
  },
  updatePreferences: (payload: { microGoalMinutes?: number; streakReminderEnabled?: boolean }) => call<{
    microGoalMinutes?: number | null;
    streakReminderEnabled?: boolean | null;
    stats?: DpStats;
  }>('/preferences', payload, 'PUT').then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  start: (topicId: string, difficulty: DpDifficulty) => call<DpSession>('/sessions', { topicId, difficulty }).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  path: (opts?: { force?: boolean }) => {
    if (opts?.force) {
      invalidateCache(DP_PATH_CACHE_KEY);
      invalidateCache(DP_PATH_SUMMARY_CACHE_KEY);
    }
    return coalesceCached(
      DP_PATH_CACHE_KEY,
      DP_CACHE_TTL_MS,
      () => call<{ topics: DpTopicPath[] }>('/path') as Promise<{ topics: DpTopicPath[]; activeTopicId?: string; canTestOut?: boolean }>,
    );
  },
  pathSummary: (opts?: { force?: boolean }) => {
    if (opts?.force) {
      invalidateCache(DP_PATH_CACHE_KEY);
      invalidateCache(DP_PATH_SUMMARY_CACHE_KEY);
    }
    const fullCached = peekCached<{ topics: DpTopicPath[]; activeTopicId?: string; canTestOut?: boolean }>(DP_PATH_CACHE_KEY);
    if (fullCached) return Promise.resolve(fullCached);
    return coalesceCached(
      DP_PATH_SUMMARY_CACHE_KEY,
      DP_CACHE_TTL_MS,
      () => call<{ topics: DpTopicPath[] }>('/path?summary=1') as Promise<{ topics: DpTopicPath[]; activeTopicId?: string; canTestOut?: boolean }>,
    );
  },
  setActivePathTopic: (topicId: string) => call<{ topicId: string }>('/path/active-topic', { topicId }, 'PUT').then((data) => {
    invalidateCache(DP_PATH_CACHE_KEY);
    invalidateCache(DP_PATH_SUMMARY_CACHE_KEY);
    return data;
  }),
  claimUnitChest: (unitId: string) => call<{ xp: number; chestClaimed: boolean; profileXp?: number; already?: boolean }>(
    `/path/units/${encodeURIComponent(unitId)}/chest/claim`,
    {},
  ).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  claimDailyQuest: (questId: string) => call<{
    questId: string;
    xp: number;
    rewardXp: number;
    already?: boolean;
    claimedDailyQuestIds?: string[];
    profileXp?: number;
    studyXpTotal?: number;
    todayXp?: number;
    stats?: DpStats;
  }>(
    `/daily-quests/${encodeURIComponent(questId)}/claim`,
    {},
  ).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    invalidateLearningGoalCache();
    DeviceEventEmitter.emit(LEARNING_GOAL_CHANGED_EVENT);
    return data;
  }),
  unitVideos: (unitId: string) => call<DpUnitVideos>(`/path/units/${encodeURIComponent(unitId)}/videos`),
  videoWatched: (unitId: string, videoId: string) => call<{ watched: boolean }>('/path/videos/watched', { unitId, videoId }).then((data) => {
    invalidateCache('daily-practice:');
    invalidateLearningGoalCache();
    DeviceEventEmitter.emit(LEARNING_GOAL_CHANGED_EVENT);
    return data;
  }),
  completeSection: (
    unitId: string,
    payload: { nodeKey: string; difficulty: DpDifficulty; sectionKey: DpSectionKey; completed?: boolean },
  ) => call<{ unitId: string; completedSections: string[] }>(
    `/path/units/${encodeURIComponent(unitId)}/sections/complete`,
    payload,
  ).then((data) => {
    invalidateCache('daily-practice:');
    if (payload?.sectionKey === 'video' && payload?.completed !== false) {
      invalidateLearningGoalCache();
      DeviceEventEmitter.emit(LEARNING_GOAL_CHANGED_EVENT);
    }
    return data;
  }),
  submitExercise: (unitId: string, nodeKey: string, exerciseId: string, answer: string) => call<{
    correct: boolean;
    alreadyPassed?: boolean;
    xpDelta?: number;
    profileXp?: number;
    feedback?: string;
    hint?: string;
    explanation?: string;
    gradedBy?: string;
    passedExercises?: string[];
    skippedExercises?: string[];
  }>(
    `/path/units/${encodeURIComponent(unitId)}/nodes/${encodeURIComponent(nodeKey)}/exercises/${encodeURIComponent(exerciseId)}/submit`,
    { answer },
  ).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  getExerciseHint: (unitId: string, nodeKey: string, exerciseId: string) => call<{
    exerciseId?: string;
    hint?: string;
  }>(
    `/path/units/${encodeURIComponent(unitId)}/nodes/${encodeURIComponent(nodeKey)}/exercises/${encodeURIComponent(exerciseId)}/hint`,
  ),
  skipNodeExercises: (unitId: string, nodeKey: string) => call<{
    unitId: string;
    nodeKey: string;
    passedExercises?: string[];
    skippedExercises?: string[];
    completedSections?: string[];
    skippedCount?: number;
  }>(
    `/path/units/${encodeURIComponent(unitId)}/nodes/${encodeURIComponent(nodeKey)}/exercises/skip-stage`,
    {},
  ).then((data) => {
    invalidateCache('daily-practice:');
    return data;
  }),
  answerVideoCheck: (
    unitId: string,
    videoId: string,
    checkIndex: number,
    optionIndex: number,
    extra: { text?: string; checkId?: string; imageDataUrl?: string } = {},
  ) => {
    const cleanCheckId = String(extra?.checkId || '').trim();
    const endpoint = cleanCheckId
      ? `/path/units/${encodeURIComponent(unitId)}/videos/${encodeURIComponent(videoId)}/checks/${encodeURIComponent(cleanCheckId)}/answer`
      : '/path/videos/check';
    const body = cleanCheckId
      ? { choiceIndex: optionIndex, ...extra }
      : { unitId, videoId, checkIndex, choiceIndex: optionIndex, optionIndex, ...extra };
    return call<{
      correct: boolean;
      alreadyPassed?: boolean;
      passed?: boolean;
      allChecksPassed?: boolean;
      xpDelta?: number;
      profileXp?: number;
      hint?: string;
      reviewAnswer?: string;
      reviewHint?: string;
      reviewChoiceIndex?: number;
      needsReview?: boolean;
    }>(endpoint, body).then((data) => {
      invalidateCache('daily-practice:');
      emitDailyPracticeStats(data);
      return data;
    });
  },
  buyVideoHint: (unitId: string, videoId: string, checkIndex: number, checkId?: string) => {
    const cleanCheckId = String(checkId || '').trim();
    const endpoint = cleanCheckId
      ? `/path/units/${encodeURIComponent(unitId)}/videos/${encodeURIComponent(videoId)}/checks/${encodeURIComponent(cleanCheckId)}/hint`
      : '/path/videos/hint';
    const body = cleanCheckId ? {} : { unitId, videoId, checkIndex };
    return call<{
      hint: string;
      cost?: number;
      costXp?: number;
      profileXp: number;
      purchasedXp?: number;
      dailyXp?: number;
    }>(endpoint, body).then((data) => {
      invalidateCache('daily-practice:');
      emitDailyPracticeStats(data);
      return data;
    });
  },
  skipVideoCheck: (unitId: string, videoId: string, checkIndex: number, checkId?: string) => {
    const cleanCheckId = String(checkId || '').trim();
    const endpoint = cleanCheckId
      ? `/path/units/${encodeURIComponent(unitId)}/videos/${encodeURIComponent(videoId)}/checks/${encodeURIComponent(cleanCheckId)}/skip`
      : '/path/videos/skip';
    const body = cleanCheckId ? {} : { unitId, videoId, checkIndex };
    return call<{
      skipped: boolean;
      passed: boolean;
      review?: boolean;
      reviewAnswer?: string;
      reviewHint?: string;
      reviewChoiceIndex?: number;
      cost?: number;
      charged?: number;
      xpDelta?: number;
      profileXp?: number;
      purchasedXp?: number;
      dailyXp?: number;
    }>(endpoint, body).then((data) => {
      invalidateCache('daily-practice:');
      emitDailyPracticeStats(data);
      return data;
    });
  },
  startPath: (unitId: string, step: DpStepKey, testOut = false, nodeKey = '', opts: { review?: boolean } = {}) => call<DpSession>(
    '/sessions',
    { mode: 'path', unitId, step, testOut, nodeKey, review: Boolean(opts.review) },
  ).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  answer: (sessionId: string, questionId: string, answer: DpAnswer) => call<DpAnswerResult>(`/sessions/${sessionId}/answer`, { questionId, answer }).then((data) => {
    emitDailyPracticeStats(data);
    return data;
  }),
  hint: (sessionId: string, questionId: string) => call<{ hint: string; reveal: DpReveal; profileXp?: number; charged?: number; hintCostXp?: number; xpDelta?: number }>(`/sessions/${sessionId}/hint`, { questionId }).then((data) => {
    emitDailyPracticeStats(data);
    return data;
  }),
  finish: (sessionId: string) => call<DpSummary>(`/sessions/${sessionId}/finish`, {}).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    invalidateLearningGoalCache();
    DeviceEventEmitter.emit(LEARNING_GOAL_CHANGED_EVENT);
    return data;
  }),
  abandon: (sessionId: string) => call<{ abandoned?: boolean; profileXp?: number; stats?: DpStats }>(`/sessions/${sessionId}/abandon`, {}).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  relatedTopics: (subjectId: string, unitId = '') => call<DpTopic[]>(
    `/related-topics?subjectId=${encodeURIComponent(subjectId)}${unitId ? `&unitId=${encodeURIComponent(unitId)}` : ''}`,
  ),
  askLessonAssistant: async (body: {
    question: string;
    lessonTitle?: string;
    unitTitle?: string;
    courseTitle?: string;
    history?: Array<{ role: string; body?: string; content?: string; text?: string }>;
  }) => {
    try {
      const data = await call<{
        answer: string;
        text?: string;
        questionQuota?: AiQuestionQuota;
        imageQuota?: AiImageQuota;
      }>('/ai-assistant', body);
      if (data?.questionQuota || data?.imageQuota) {
        emitAiQuotaUpdated({
          ...(data.questionQuota ? { questionQuota: data.questionQuota } : {}),
          ...(data.imageQuota ? { imageQuota: data.imageQuota } : {}),
        });
      }
      return data;
    } catch (err) {
      if (err instanceof MobileApiError && (err.questionQuota || err.imageQuota)) {
        emitAiQuotaUpdated({
          ...(err.questionQuota ? { questionQuota: err.questionQuota as AiQuestionQuota } : {}),
          ...(err.imageQuota ? { imageQuota: err.imageQuota as AiImageQuota } : {}),
        });
      }
      throw err;
    }
  },
  knowledgeAssessmentQuestions: (body: { topicIds: string[]; count?: number }) =>
    call<DpKnowledgeAssessmentQuiz>('/knowledge-assessment/questions', body),
  placementAdvice: (body: Record<string, unknown>) => call<DpPlacementAdvice>('/placement-advice', body),
  startSpacedReview: () => call<DpSession>('/spaced-review/start', {}).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  redeemReferral: (code: string) => call<{
    rewardType?: string;
    discountAmountVnd?: number;
    referrerRewardVnd?: number;
    availableDiscountVnd?: number;
    rewardXp?: number;
    referrerName: string;
    code: string;
    profileXp?: number;
    referral?: DpReferralInfo | null;
  }>('/referral/redeem', { code }).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  shop: () => call<DpShopResponse>('/shop').then((data) => {
    emitDailyPracticeStats(data);
    return data;
  }),
  redeemShopItem: (itemId: string) => call<DpShopResponse>('/shop/redeem', { itemId }).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  equipMascotAccessory: (accessoryId: string) => call<DpShopResponse>('/shop/equip', { accessoryId }).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
  buyXp: (packId: string) => call<DpXpCheckout>('/xp/purchase', { packId }),
  createXpCheckout: (packIdOrXp: string | number) => {
    const packId = typeof packIdOrXp === 'string' ? packIdOrXp : `xp_${packIdOrXp}`;
    return call<DpXpCheckout>('/xp/purchase', { packId });
  },
  xpPurchaseStatus: (sessionId: string) => call<DpXpPurchaseStatus>(`/xp/purchase/${encodeURIComponent(sessionId)}`).then((data) => {
    emitDailyPracticeStats(data);
    return data;
  }),
  simulateXpPaid: (sessionId: string) => call<DpXpPurchaseStatus>(`/xp/purchase/${encodeURIComponent(sessionId)}/simulate-paid`, {}).then((data) => {
    invalidateCache('daily-practice:');
    emitDailyPracticeStats(data);
    return data;
  }),
};

export function inPlayWalletXp(profileXp = 0, stakeXp = 0) {
  return Math.max(0, (Number(profileXp) || 0) + (Number(stakeXp) || 0));
}

export function practiceFinishXpDisplay(summary: Partial<DpSummary> = {}) {
  if (!summary || summary.xpDisabled) {
    return {
      amount: 0,
      prefix: '',
      positive: true,
      caption: summary.reviewMode
        ? 'Ôn lại - không cộng và không trừ XP'
        : 'Không tính XP',
    };
  }
  const gained = Number(summary.gainedXp) || 0;
  const reward = Math.max(0, Number(summary.xp) || 0);
  const answerXp = Math.max(0, Number(summary.studyXpGained ?? reward) || 0);
  const bonusXp = Math.max(0, Number(summary.completionBonusXp) || 0);
  const studyXp = answerXp + bonusXp;
  const hintNote = summary.hintPenaltyXp ? ` (−${summary.hintPenaltyXp} gợi ý)` : '';
  const passed = summary.passed !== undefined
    ? Boolean(summary.passed)
    : (summary.path ? Boolean(summary.path.passed) : true);

  if (!passed) {
    return {
      amount: gained,
      prefix: gained < 0 ? '' : '+',
      positive: false,
      caption: 'Chưa đạt yêu cầu nên chưa nhận XP học tập',
    };
  }
  if (studyXp > 0) {
    return {
      amount: studyXp,
      prefix: '+',
      positive: true,
      caption: summary.recovery
        ? `Phục hồi · miễn phí XP · nhận +${studyXp} XP`
        : `+${studyXp} XP Học tập (tích lũy)${hintNote}`,
      breakdown: finishXpBreakdown(answerXp, bonusXp),
    };
  }
  if (reward > 0) {
    return {
      amount: reward,
      prefix: '+',
      positive: true,
      caption: `+${reward} XP Học tập${hintNote}`,
    };
  }
  return {
    amount: 0,
    prefix: '',
    positive: true,
    caption: `Hoàn tất lượt luyện${hintNote}`,
  };
}

// ── Gói XP ───────────────────────────────────────────────────────────────────

export type DpPlanType = 'free' | '1m' | '3m' | '6m' | '12m' | 'lifetime';

/** Giới hạn XP/ngày theo từng gói (tất cả các gói mua đều là 300 XP mỗi ngày, gói Free là 60 XP). */
export const DP_PLAN_XP_CAP: Record<DpPlanType, number> = {
  free: 60,   // Miễn phí - 60 XP/ngày, chỉ ôn bài cũ khi hết
  '1m': 300,  // 1 tháng  - 300 XP/ngày, mở bài mới
  '3m': 300,  // 3 tháng  - 300 XP/ngày, mở bài mới
  '6m': 300,  // 6 tháng  - 300 XP/ngày, mở bài mới
  '12m': 300,  // 1 năm    - 300 XP/ngày, mở bài mới
  lifetime: 300,  // Vĩnh viễn - 300 XP/ngày, mở bài mới
};

export const DP_PLANS: Array<{
  id: DpPlanType;
  label: string;
  duration: string;
  priceText: string;
  xpPerDay: number;
  canUnlock: boolean;
  hint: string;
  badge?: string;
}> = [
    { id: 'free', label: 'Miễn phí', duration: '', priceText: '0đ', xpPerDay: 60, canUnlock: false, hint: 'Mồi nhử trải nghiệm' },
    { id: '1m', label: '1 tháng', duration: '1 tháng', priceText: '199.000đ', xpPerDay: 300, canUnlock: true, hint: 'Làm quen' },
    { id: '3m', label: '3 tháng', duration: '3 tháng', priceText: '399.000đ', xpPerDay: 300, canUnlock: true, hint: 'Phổ biến', badge: 'Nên chọn' },
    { id: '6m', label: '6 tháng', duration: '6 tháng', priceText: '599.000đ', xpPerDay: 300, canUnlock: true, hint: 'Học chắc' },
    { id: '12m', label: '1 năm', duration: '1 năm', priceText: '999.000đ', xpPerDay: 300, canUnlock: true, hint: 'Tiết kiệm nhất' },
    { id: 'lifetime', label: 'Vĩnh viễn', duration: 'Vĩnh viễn', priceText: '1.500.000đ', xpPerDay: 300, canUnlock: true, hint: 'Học mãi', badge: 'Tốt nhất' },
  ];

/** Học viên có gói trả phí (được mở khóa bài mới). */
export function dpIsPro(planType?: DpPlanType | string): boolean {
  return planType === '1m' || planType === '3m' || planType === '6m' || planType === '12m' || planType === 'lifetime'
    || planType === 'monthly' || planType === 'quarterly' || planType === 'biannual';
}

/** Học viên free đã hết XP ngày (không mở khóa bài mới được). */
export function dpXpCapReached(stats: DpStats): boolean {
  if (dpIsPro(stats.planType)) return false;
  return (stats.todayXp || 0) >= (stats.todayXpCap ?? DP_PLAN_XP_CAP.free);
}

export const DP_DIFFICULTIES: Array<{ id: DpDifficulty; label: string; stars: number; color: string; soft: string; xp: number }> = [
  { id: 'easy', label: 'Dễ', stars: 1, color: '#22C55E', soft: '#F0FDF4', xp: 10 },
  { id: 'medium', label: 'Vừa', stars: 2, color: '#F59E0B', soft: '#FFFBEB', xp: 15 },
  { id: 'hard', label: 'Khó', stars: 3, color: '#EF4444', soft: '#FEF2F2', xp: 20 },
];

export const DP_TYPES: Record<DpType, { label: string; instruction: string }> = {
  mcq: { label: 'Trắc nghiệm', instruction: 'Chọn đáp án đúng' },
  truefalse: { label: 'Đúng hay Sai', instruction: 'Phát biểu này đúng hay sai?' },
  order: { label: 'Sắp xếp', instruction: 'Kéo thả để sắp xếp đúng thứ tự' },
  match: { label: 'Ghép cặp', instruction: 'Kéo mỗi thẻ vào đúng ô bên trái' },
  fill: { label: 'Điền vào chỗ trống', instruction: 'Kéo từ vào đúng chỗ trống' },
  sort: { label: 'Phân loại', instruction: 'Kéo từng mục vào đúng nhóm' },
  ribbon_sim: { label: 'Thực hành Ribbon', instruction: 'Chọn đúng thẻ và nút lệnh trên thanh công cụ' },
  video: { label: 'Video tương tác', instruction: 'Xem video và trả lời đúng hết câu hỏi trong video' },
};

const TYPE_CHIP = { soft: '#F1F5F9', color: '#475569' };

export function playQuestionHeaderChips(path: DpSession['path'], typeLabel: string, levelMeta: typeof DP_DIFFICULTIES[number]) {
  if (path) {
    const pathText = path.testOut
      ? `Chủ đề ${path.unitIndex} · Kiểm tra vượt`
      : [`Chủ đề ${path.unitIndex}`, path.pathNodeLabel, path.stepLabel].filter(Boolean).join(' · ');
    return [
      { id: 'path', text: pathText, soft: '#F0FDF4', color: '#15803D' },
      { id: 'type', text: typeLabel, ...TYPE_CHIP },
    ];
  }
  return [
    { id: 'level', text: levelMeta.label, soft: levelMeta.soft, color: levelMeta.color },
    { id: 'type', text: typeLabel, ...TYPE_CHIP },
  ];
}

export const DP_TOPIC_COLORS: Record<string, { from: string; to: string; soft: string }> = {
  red: { from: '#F87171', to: '#B91C1C', soft: '#FEF2F2' },
  blue: { from: '#60A5FA', to: '#1D4ED8', soft: '#EFF6FF' },
  green: { from: '#4ADE80', to: '#15803D', soft: '#F0FDF4' },
  orange: { from: '#FB923C', to: '#C2410C', soft: '#FFF7ED' },
  purple: { from: '#C084FC', to: '#7E22CE', soft: '#FAF5FF' },
  teal: { from: '#2DD4BF', to: '#0F766E', soft: '#F0FDFA' },
  pink: { from: '#F472B6', to: '#BE185D', soft: '#FDF2F8' },
  amber: { from: '#FBBF24', to: '#B45309', soft: '#FFFBEB' },
  sky: { from: '#38BDF8', to: '#0369A1', soft: '#F0F9FF' },
  slate: { from: '#94A3B8', to: '#334155', soft: '#F8FAFC' },
};

/** Mỗi chặng lộ trình một màu (xoay vòng) - giống các "phần" của Duolingo; cùng bảng màu với web. */
export const DP_UNIT_COLORS: Array<{ from: string; to: string; soft: string }> = [
  { from: '#4ADE80', to: '#16A34A', soft: '#F0FDF4' },
  { from: '#60A5FA', to: '#2563EB', soft: '#EFF6FF' },
  { from: '#C084FC', to: '#9333EA', soft: '#FAF5FF' },
  { from: '#FB923C', to: '#EA580C', soft: '#FFF7ED' },
  { from: '#F472B6', to: '#DB2777', soft: '#FDF2F8' },
  { from: '#2DD4BF', to: '#16A34A', soft: '#F0FDFA' },
  { from: '#FBBF24', to: '#D97706', soft: '#FFFBEB' },
  { from: '#818CF8', to: '#4F46E5', soft: '#EEF2FF' },
];
export const unitColor = (index: number) => DP_UNIT_COLORS[(Math.max(1, Number(index) || 1) - 1) % DP_UNIT_COLORS.length];

const PRAISE = ['Tuyệt vời!', 'Chính xác!', 'Giỏi quá!', 'Xuất sắc!', 'Quá đỉnh!', 'Làm tốt lắm!'];
const COMFORT = ['Chưa đúng rồi', 'Tiếc quá!', 'Gần đúng rồi đó', 'Không sao, thử câu tiếp nhé'];
export const randomPraise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
export const randomComfort = () => COMFORT[Math.floor(Math.random() * COMFORT.length)];

/** Lời nhắc theo trạng thái chuỗi - cùng nội dung với web. */
export function reminderCopy(stats: DpStats, topicCount: number) {
  const streak = stats.streak || 0;
  const missed = stats.missedDays || 0;
  if (stats.streakState === 'lost' && (stats.lostStreak || 0) > 0) {
    return {
      mood: 'sad' as const,
      badge: 'BẠN ĐÃ LỠ CHUỖI',
      title: `Bạn đã lỡ chuỗi ${stats.lostStreak} ngày!`,
      text: `Đã ${missed} ngày bạn chưa luyện tập. Đừng để công sức trôi đi - luyện tập ngay bây giờ để lấy lại phong độ, chỉ 5 phút thôi!`,
      cta: 'Lấy lại phong độ ngay',
    };
  }
  if (stats.streakState === 'lost') {
    return {
      mood: 'sad' as const,
      badge: 'ĐỪNG BỎ CUỘC',
      title: 'Lâu rồi bạn chưa luyện tập!',
      text: `Đã ${missed} ngày rồi đó. Kiến thức sẽ quên dần nếu không ôn - làm ngay 10 câu để lấy lại phong độ nhé!`,
      cta: 'Lấy lại phong độ ngay',
    };
  }
  if (streak > 0) {
    return {
      mood: 'thinking' as const,
      badge: 'CHUỖI SẮP MẤT',
      title: `Chuỗi ${streak} ngày sắp mất!`,
      text: 'Hôm nay bạn chưa luyện tập - chuỗi sẽ về 0 lúc nửa đêm. Làm ngay 10 câu để giữ lửa!',
      cta: 'Giữ chuỗi ngay',
    };
  }
  return {
    mood: 'happy' as const,
    badge: 'THỬ THÁCH HÔM NAY',
    title: 'Luyện tập 5 phút mỗi ngày',
    text: `10 câu trắc nghiệm, kéo thả vui như trò chơi${topicCount ? ` với ${topicCount} chủ đề` : ''}. Bắt đầu chuỗi ngày đầu tiên nào!`,
    cta: 'Luyện tập ngay',
  };
}

export function resultMessage(stars: number) {
  if (stars >= 3) return { title: 'Hoàn hảo!', text: 'Bạn nắm chủ đề này rất chắc. Thử độ khó cao hơn nhé!' };
  if (stars === 2) return { title: 'Rất tốt!', text: 'Chỉ sai vài câu - xem lại phần giải thích để nhớ lâu hơn.' };
  if (stars === 1) return { title: 'Cố lên!', text: 'Bạn đang tiến bộ. Ôn lại các câu sai rồi chơi lại nhé.' };
  return { title: 'Đừng nản nhé!', text: 'Ai cũng bắt đầu từ đây. Thử độ khó Dễ để làm quen trước.' };
}
