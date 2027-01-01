export const STREAK_SHOWN_DATE_KEY = 'dewskill_streak_shown_date';
export const COMBO_BONUS_MILESTONES = [3, 5];
// Máy chủ không cộng XP combo, nên không báo số XP; chỉ giữ hiệu ứng.
export const COMBO_BONUS_XP = 0;
export const WEEK_LABELS_MON_SUN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function resolveStorage(explicitStorage) {
  if (explicitStorage) return explicitStorage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function evaluateComboStep({
  prevCombo = 0,
  isCorrect = false,
  isGiaSuTinHoc24h = false,
  xpDisabled = false,
} = {}) {
  if (!isCorrect) {
    return { nextCombo: 0, isMilestone: false, bonusXp: 0, shouldShowBadge: false };
  }
  const nextCombo = (Number(prevCombo) || 0) + 1;
  const isMilestone = COMBO_BONUS_MILESTONES.includes(nextCombo);
  const bonusXp = isGiaSuTinHoc24h && isMilestone && !xpDisabled ? COMBO_BONUS_XP : 0;
  const shouldShowBadge = Boolean(isGiaSuTinHoc24h && nextCombo >= 3);
  return { nextCombo, isMilestone, bonusXp, shouldShowBadge };
}

export function getRemainingQuestionsMessage(remainingQuestions) {
  const count = Number(remainingQuestions);
  if (Number.isFinite(count) && count > 0 && count <= 2) {
    return `Chỉ còn ${count} câu nữa là hoàn thành lượt học!`;
  }
  return '';
}

export function resolvePracticeMascotMood({
  isGiaSuTinHoc24h = false,
  isVideoQuestion = false,
  videoCompleted = false,
  result = null,
  correctCombo = 0,
  difficulty = 'easy',
  step = '',
  testOut = false,
  busy = false,
  reveal = false,
  quitOpen = false,
} = {}) {
  if (!isGiaSuTinHoc24h) {
    if (isVideoQuestion) return videoCompleted ? 'correct' : 'learning';
    if (result) return result.correct ? 'correct' : 'incorrect';
    if (busy) return 'loading';
    if (reveal) return 'idea';
    return 'learning';
  }

  if (quitOpen) return 'sad';
  if (isVideoQuestion) return videoCompleted ? 'cheering' : 'reading';
  if (result?.correct) return 'cheering';
  if (result && !result.correct) return 'incorrect';
  if (Number(correctCombo) >= 3) return 'cheering';
  if (difficulty === 'hard' || step === 'challenge' || testOut) return 'focused';
  if (busy) return 'loading';
  if (reveal) return 'idea';
  return 'reading';
}

export function canShowStreakCelebrationToday(todayKey, storage) {
  if (!todayKey) return false;
  const store = resolveStorage(storage);
  if (!store || typeof store.getItem !== 'function') return true;
  try {
    return store.getItem(STREAK_SHOWN_DATE_KEY) !== String(todayKey);
  } catch {
    return true;
  }
}

export function markStreakCelebrationShownToday(todayKey, storage) {
  if (!todayKey) return false;
  const store = resolveStorage(storage);
  if (!store || typeof store.setItem !== 'function') return false;
  try {
    store.setItem(STREAK_SHOWN_DATE_KEY, String(todayKey));
    return true;
  } catch {
    return false;
  }
}

export function isStageUnlockPassed(summary) {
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
} = {}) {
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

function getMondayBasedWeekdayIndex(todayKey) {
  const parsed = todayKey ? new Date(`${todayKey}T00:00:00Z`) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const utcDay = safeDate.getUTCDay();
  return utcDay === 0 ? 6 : utcDay - 1;
}

export function buildStreakWeekDays({ week = [], streakDays = 1, todayKey = '' } = {}) {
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

export function buildDewCelebrationQueue(summary, { path = null, todayKey = '', storage } = {}) {
  if (!summary) return [];

  const streakDays = Math.max(0, Number(summary?.stats?.streak) || 0);
  const hasStreakEligible = canShowStreakCelebrationToday(todayKey, storage)
    && Boolean(summary?.firstToday || summary?.streakIncreased || streakDays >= 1);
  const effectiveStreakDays = Math.max(1, streakDays);

  if (isStageUnlockPassed(summary)) {
    const unitId = summary.path?.unitId;
    const topicsList = Array.isArray(path?.topics) ? path.topics : [];
    const matchedTopic = unitId
      ? topicsList.find((t) => (t.units || []).some((u) => u.id === unitId))
      : null;
    const matchedUnit = matchedTopic?.units?.find((u) => u.id === unitId) || null;
    const topicName = matchedTopic?.topic?.name || '';
    const currentIndex = matchedUnit?.index
      || (summary.path?.unlockedUnit?.index ? summary.path.unlockedUnit.index - 1 : null);
    const currentStageTitle = currentIndex
      ? `Chủ đề ${currentIndex}`
      : (summary.path?.unitTitle || 'Chủ đề hiện tại');
    const nextStageTitle = summary.path?.unlockedUnit?.index
      ? `Chủ đề ${summary.path.unlockedUnit.index}`
      : (summary.path?.unlockedUnit?.title || (summary.path?.topicCompleted ? 'Toàn khóa' : 'Chủ đề mới'));
    const xpReward = Math.max(0, Number(summary?.studyXpGained ?? summary?.xp ?? summary?.gainedXp) || 0)
      + Math.max(0, Number(summary?.completionBonusXp) || 0);

    return [
      {
        type: 'stage_unlock',
        payload: {
          currentStageTitle,
          nextStageTitle,
          badgeTitle: resolveStageBadgeTitle({
            topicName,
            unitTitle: summary.path?.unitTitle || '',
            currentStageTitle,
          }),
          xpReward,
          unlockedUnit: summary.path?.unlockedUnit || null,
          topicCompleted: Boolean(summary.path?.topicCompleted),
          topicName,
          showInlineStreak: hasStreakEligible,
          streakDays: effectiveStreakDays,
          todayKey,
          summary,
        },
      },
    ];
  }

  const queue = [
    {
      type: 'completion',
      payload: { summary },
    },
  ];

  if (hasStreakEligible) {
    queue.push({
      type: 'streak',
      payload: {
        streakDays: effectiveStreakDays,
        week: buildStreakWeekDays({
          week: summary?.week,
          streakDays: effectiveStreakDays,
          todayKey,
        }),
        todayKey,
        summary,
      },
    });
  }

  return queue;
}
