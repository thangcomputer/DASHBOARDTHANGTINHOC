import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { DpSummary, DpTopicPath } from '../services/dailyPracticeApi';

export const STREAK_SHOWN_DATE_KEY = 'dewskill_streak_shown_date';
export const COMBO_BONUS_MILESTONES = [3, 5];
// Máy chủ không cộng XP combo, nên không báo số XP; chỉ giữ hiệu ứng.
export const COMBO_BONUS_XP = 0;
export const WEEK_LABELS_MON_SUN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

export function getVnTodayKey(date = new Date()): string {
  const vnMs = date.getTime() + 7 * 60 * 60 * 1000;
  const d = new Date(vnMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function evaluateComboStep({
  prevCombo = 0,
  isCorrect = false,
  isGiaSuTinHoc24h = false,
  xpDisabled = false,
}: {
  prevCombo?: number;
  isCorrect?: boolean;
  isGiaSuTinHoc24h?: boolean;
  xpDisabled?: boolean;
}) {
  if (!isCorrect) {
    return { nextCombo: 0, isMilestone: false, bonusXp: 0, shouldShowBadge: false };
  }
  const nextCombo = (Number(prevCombo) || 0) + 1;
  const isMilestone = COMBO_BONUS_MILESTONES.includes(nextCombo);
  const bonusXp = isGiaSuTinHoc24h && isMilestone && !xpDisabled ? COMBO_BONUS_XP : 0;
  const shouldShowBadge = Boolean(isGiaSuTinHoc24h && nextCombo >= 3);
  return { nextCombo, isMilestone, bonusXp, shouldShowBadge };
}

export function getRemainingQuestionsMessage(remainingQuestions: number): string {
  const count = Number(remainingQuestions);
  if (Number.isFinite(count) && count > 0 && count <= 2) {
    return `Chỉ còn ${count} câu nữa là hoàn thành lượt học!`;
  }
  return '';
}

export async function canShowStreakCelebrationToday(todayKey: string): Promise<boolean> {
  if (!todayKey) return false;
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      return localStorage.getItem(STREAK_SHOWN_DATE_KEY) !== String(todayKey);
    }
    const stored = await AsyncStorage.getItem(STREAK_SHOWN_DATE_KEY);
    return stored !== String(todayKey);
  } catch {
    return true;
  }
}

export async function markStreakCelebrationShownToday(todayKey: string): Promise<boolean> {
  if (!todayKey) return false;
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(STREAK_SHOWN_DATE_KEY, String(todayKey));
    }
    await AsyncStorage.setItem(STREAK_SHOWN_DATE_KEY, String(todayKey));
    return true;
  } catch {
    return false;
  }
}

export function isStageUnlockPassed(summary?: DpSummary | null): boolean {
  const p = summary?.path;
  if (!p?.passed) return false;
  if (typeof p.scorePercent === 'number' && typeof p.passPercent === 'number' && p.scorePercent < p.passPercent) {
    return false;
  }
  return Boolean(p.testOut || p.unitCompleted || p.unlockedUnit);
}

export function resolveStageBadgeTitle({
  topicName = '',
  unitTitle = '',
  currentStageTitle = '',
}: {
  topicName?: string;
  unitTitle?: string;
  currentStageTitle?: string;
}): string {
  const combined = `${topicName || ''} ${unitTitle || ''}`.toLowerCase();
  if (/windows/.test(combined)) return 'Chiến binh Windows';
  if (/word/.test(combined)) return 'Bậc thầy Word';
  if (/excel/.test(combined)) return 'Cao thủ Excel';
  if (/powerpoint|slide|trình chiếu/.test(combined)) return 'Nghệ sĩ PowerPoint';
  if (/mos/.test(combined)) return 'Chinh phục MOS';
  if (/ic3/.test(combined)) return 'Chinh phục IC3';
  if (/scratch|lập trình|python|code/.test(combined)) return 'Nhà sáng tạo Code';
  if (/internet|an toàn|mạng/.test(combined)) return 'Công dân số thông minh';
  if (/bàn phím|gõ 10 ngón|chuột|máy tính|lớp 1|lớp 2|lớp 3/.test(combined)) return 'Kỹ sư nhí Tin học';

  const cleanTopic = String(topicName || '').trim();
  if (cleanTopic) return `Chiến binh ${cleanTopic}`;
  const cleanStage = String(currentStageTitle || '').trim();
  if (cleanStage) return `Chinh phục ${cleanStage}`;
  return 'Chiến binh GiaSuTinHoc24h';
}

export type StreakWeekDayItem = {
  key: string;
  label: string;
  achieved: boolean;
  isToday: boolean;
};

function getMondayBasedWeekdayIndex(todayKey: string): number {
  const parsed = todayKey ? new Date(`${todayKey}T00:00:00Z`) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const utcDay = safeDate.getUTCDay();
  return utcDay === 0 ? 6 : utcDay - 1;
}

export function buildStreakWeekDays({
  week = [],
  streakDays = 1,
  todayKey = '',
}: {
  week?: Array<{ day?: string; label?: string; played?: boolean; achieved?: boolean; today?: boolean }>;
  streakDays?: number;
  todayKey?: string;
}): StreakWeekDayItem[] {
  const safeStreak = Math.max(0, Number(streakDays) || 0);
  if (Array.isArray(week) && week.length === 7) {
    return week.map((item, idx) => {
      const label = WEEK_LABELS_MON_SUN[idx] || item?.label || WEEK_LABELS_MON_SUN[idx % 7];
      const isToday = Boolean(item?.today || (todayKey && item?.day === todayKey));
      const achieved = Boolean(item?.played || item?.achieved || (isToday && safeStreak >= 1));
      return {
        key: item?.day || `day-${idx}`,
        label,
        achieved,
        isToday,
      };
    });
  }

  const todayIdx = getMondayBasedWeekdayIndex(todayKey);
  const achievedBackCount = safeStreak > 0 ? Math.min(safeStreak - 1, todayIdx) : -1;
  return WEEK_LABELS_MON_SUN.map((label, idx) => {
    const isToday = idx === todayIdx;
    const achieved = safeStreak > 0 && idx <= todayIdx && idx >= todayIdx - achievedBackCount;
    return {
      key: `week-${idx}`,
      label,
      achieved,
      isToday,
    };
  });
}

export type CelebrationQueueItem =
  | {
    type: 'completion';
  }
  | {
    type: 'streak';
    streakDays: number;
    week: Array<{ day?: string; label?: string; played?: boolean; achieved?: boolean; today?: boolean }>;
    todayKey: string;
  }
  | {
    type: 'stage_unlock';
    currentStageTitle: string;
    nextStageTitle: string;
    badgeTitle: string;
    xpReward: number;
    topicCompleted: boolean;
    topicName: string;
    showInlineStreak: boolean;
    streakDays: number;
    todayKey: string;
  };

export function buildDewCelebrationQueue(
  summary: DpSummary | null | undefined,
  {
    pathTopics = [],
    todayKey = '',
    canShowStreak = false,
  }: {
    pathTopics?: DpTopicPath[];
    todayKey?: string;
    canShowStreak?: boolean;
  } = {},
): CelebrationQueueItem[] {
  if (!summary) return [];

  const summaryExt = summary as DpSummary & {
    studyXpGained?: number;
    xpGained?: number;
    xpEarned?: number;
    stats?: { streak?: number; week?: Array<{ day?: string; label?: string; played?: boolean; achieved?: boolean; today?: boolean }> };
    path?: (NonNullable<DpSummary['path']> & { bonusXp?: number });
  };

  const resolvedToday = todayKey || getVnTodayKey();
  const streakDays = Math.max(0, Number(summaryExt?.stats?.streak) || 0);
  const hasStreakEligible = Boolean(
    canShowStreak && (summary?.firstToday || summary?.streakIncreased || streakDays >= 1),
  );
  const effectiveStreakDays = Math.max(1, streakDays);

  if (isStageUnlockPassed(summary)) {
    const unitId = summary.path?.unitId;
    const matchedTopic = unitId
      ? pathTopics.find((t) => (t.units || []).some((u) => u.id === unitId))
      : null;
    const matchedUnit = matchedTopic?.units?.find((u) => u.id === unitId) || null;
    const topicName = matchedTopic?.topic?.name || '';
    const currentIndex = matchedUnit?.index
      || (summary.path?.unlockedUnit?.index ? summary.path.unlockedUnit.index - 1 : 1);
    const currentStageTitle = `Chủ đề ${currentIndex}`;
    const nextIndex = summary.path?.unlockedUnit?.index;
    const nextStageTitle = nextIndex ? `Chủ đề ${nextIndex}` : (summary.path?.topicCompleted ? '' : `Chủ đề ${currentIndex + 1}`);
    const badgeTitle = resolveStageBadgeTitle({
      topicName,
      unitTitle: summary.path?.unitTitle || matchedUnit?.title || '',
      currentStageTitle,
    });
    const xpReward = Math.max(
      0,
      Number(summaryExt.studyXpGained ?? summaryExt.xpGained ?? summaryExt.xpEarned ?? summaryExt.xp ?? summaryExt.path?.bonusXp ?? 0) || 0,
    ) + Math.max(0, Number(summaryExt.completionBonusXp) || 0);

    return [
      {
        type: 'stage_unlock',
        currentStageTitle,
        nextStageTitle,
        badgeTitle,
        xpReward,
        topicCompleted: Boolean(summary.path?.topicCompleted),
        topicName,
        showInlineStreak: hasStreakEligible,
        streakDays: effectiveStreakDays,
        todayKey: resolvedToday,
      },
    ];
  }

  const queue: CelebrationQueueItem[] = [{ type: 'completion' }];
  if (hasStreakEligible) {
    queue.push({
      type: 'streak',
      streakDays: effectiveStreakDays,
      week: Array.isArray(summaryExt?.stats?.week) ? summaryExt.stats.week : [],
      todayKey: resolvedToday,
    });
  }
  return queue;
}
