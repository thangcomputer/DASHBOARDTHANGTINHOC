/** Câu khen chung máy chủ lưu khi câu trắc nghiệm trả lời đúng (services/lessonPracticeRules.js). */
export const GENERIC_CORRECT_LINE = 'Chúc mừng! Bạn đã chọn đúng.';

/** Lời giải thích giảng viên đã nhập; rỗng khi chỉ có câu khen chung. */
export function enteredExplanation(explanation) {
  const text = String(explanation || '').trim();
  return text === GENERIC_CORRECT_LINE ? '' : text;
}

/** Thời gian giữ câu vừa đúng trước khi phát tiếp video: có lời giải thích thì chờ đủ để đọc. */
export function resumeDelayMs(explanation, baseMs) {
  const text = enteredExplanation(explanation);
  if (!text) return baseMs;
  return Math.max(baseMs, Math.min(8000, Math.max(2500, 1500 + text.length * 45)));
}

function answerText(item) {
  const optionText = (id) => String((item?.options || []).find((opt) => String(opt.id) === String(id))?.text || '');
  if (item?.type === 'mcq') return optionText(item.correctOptionId);
  if (item?.type === 'multi') return (item.correctOptionIds || []).map(optionText).filter(Boolean).join('; ');
  if (item?.type === 'match') return (item.pairs || []).map((pair) => `${pair.left} → ${pair.right}`).join('; ');
  if (item?.type === 'drag') return (item.options || []).map((opt, idx) => `${idx + 1}. ${opt.text}`).join('; ');
  if (item?.type === 'sort') {
    return (item.correctGroups || []).map((group) => `${group.name}: ${(group.items || []).join(', ')}`).join('; ');
  }
  if (item?.type === 'written') return String(item.answer?.text || '');
  return '';
}

/**
 * Dữ liệu màn tổng kết bài trung tâm, cùng định dạng với màn tổng kết bài theo chặng.
 * Bài trung tâm phải trả lời đúng hết mới xong nên luôn đạt; "câu đúng" là đúng ngay lần đầu trong lượt này.
 *
 * @param {{ id?: string, items?: any[], wrongItemIds?: Iterable<string>, xp?: number, bonusXp?: number, durationSeconds?: number, review?: boolean }} [input]
 */
export function buildCenterLessonSummary({
  id = '', items = [], wrongItemIds = [], xp = 0, bonusXp = 0, durationSeconds = 0, review = false,
} = {}) {
  const wrong = new Set([...wrongItemIds].map(String));
  const reviewAll = items.map((item) => ({
    id: String(item.id),
    prompt: item.prompt || '',
    correct: !wrong.has(String(item.id)),
    correctAnswer: { text: answerText(item) },
    explanation: enteredExplanation(item.explanation),
  }));
  const total = reviewAll.length;
  const correctCount = reviewAll.filter((item) => item.correct).length;
  const answerXp = Math.max(0, Number(xp) || 0);
  const completionBonusXp = Math.max(0, Number(bonusXp) || 0);
  const percent = total ? Math.round((correctCount / total) * 100) : 0;
  return {
    id: String(id),
    total,
    correctCount,
    passed: true,
    stars: percent >= 90 ? 3 : 2,
    xp: answerXp,
    studyXpGained: answerXp,
    completionBonusXp,
    bonusXp: 0,
    gainedXp: answerXp,
    netXp: answerXp + completionBonusXp,
    durationSeconds: Math.max(0, Math.round(Number(durationSeconds) || 0)),
    xpDisabled: Boolean(review),
    streakIncreased: false,
    review: reviewAll.filter((item) => !item.correct),
    reviewAll,
  };
}
