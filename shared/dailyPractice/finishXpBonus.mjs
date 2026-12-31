/**
 * Kết thúc lượt luyện, máy chủ cộng thêm thưởng hoàn thành / đạt mốc ngoài điểm câu hỏi.
 * Tính phần thưởng đó từ tổng XP học tập trước và sau khi nộp để màn kết quả báo đủ.
 * @param {any} summary Kết quả nộp lượt luyện
 * @param {any} studyXpBefore studyXpTotal trong phản hồi của câu trả lời cuối
 */
export function withCompletionBonus(summary, studyXpBefore) {
  const before = studyXpBefore;
  const after = summary?.stats?.studyXpTotal;
  if (typeof before !== 'number' || typeof after !== 'number') return summary;
  const reported = Math.max(0, Number(summary.studyXpGained ?? summary.xp) || 0);
  return { ...summary, completionBonusXp: Math.max(0, after - before - reported) };
}

/** Dòng giải thích các khoản XP; rỗng khi không có thưởng thêm. */
export function finishXpBreakdown(studyXp, bonusXp) {
  if (!(bonusXp > 0)) return '';
  return studyXp > 0
    ? `${studyXp} XP câu đúng · ${bonusXp} XP thưởng hoàn thành`
    : `${bonusXp} XP thưởng hoàn thành`;
}
