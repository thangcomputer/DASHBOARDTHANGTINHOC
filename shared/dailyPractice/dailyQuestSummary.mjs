/** Tóm tắt 3 nhiệm vụ ngày cho dòng thu gọn (mốc khớp DuoDailyQuestsCard trên app và web). */
export const DAILY_QUEST_TARGETS = [
  { id: 'quiz', field: 'answers', target: 10 },
  { id: 'video', field: 'videos', target: 1 },
  { id: 'xp', field: 'xp', target: 50 },
];

/** @param {{ answers?: number, videos?: number, xp?: number, claimedIds?: string[] }} [input] */
export function summarizeDailyQuests({ answers = 0, videos = 0, xp = 0, claimedIds = [] } = {}) {
  const current = { answers, videos, xp };
  const claimed = new Set((Array.isArray(claimedIds) ? claimedIds : []).map(String));
  const doneIds = DAILY_QUEST_TARGETS
    .filter((quest) => (Number(current[quest.field]) || 0) >= quest.target)
    .map((quest) => quest.id);
  return {
    done: doneIds.length,
    total: DAILY_QUEST_TARGETS.length,
    claimable: doneIds.filter((id) => !claimed.has(id)).length,
  };
}
