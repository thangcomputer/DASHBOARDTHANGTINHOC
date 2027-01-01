/**
 * Chuẩn hóa trạng thái ĐẠT / CHƯA ĐẠT, số sao, biểu cảm Mascot (vui/buồn)
 * và âm thanh tổng kết cho cả lần đầu làm bài lẫn ôn tập lại (Web + Mobile).
 */
export function resolvePracticeFinishState(summary) {
  const totalCount = Math.max(1, Number(summary?.total) || 1);
  const correctCount = Math.max(0, Number(summary?.correctCount) || 0);
  const accuracy = typeof summary?.path?.scorePercent === 'number'
    ? summary.path.scorePercent
    : typeof summary?.scorePercent === 'number'
      ? summary.scorePercent
      : Math.round((correctCount / totalCount) * 100);

  const passThreshold = typeof summary?.path?.passPercent === 'number'
    ? summary.path.passPercent
    : 60;

  // Ưu tiên cờ passed từ backend (áp dụng chuẩn cho cả lượt lần đầu lẫn lượt ôn tập lại)
  const passed = typeof summary?.path?.passed === 'boolean'
    ? summary.path.passed
    : typeof summary?.passed === 'boolean'
      ? summary.passed
      : accuracy >= passThreshold;

  const isPerfect = Boolean(
    passed
    && summary
    && totalCount >= 2
    && (correctCount >= totalCount || summary.maxCombo === totalCount),
  );

  // Tôn trọng 0 sao (tránh dùng `||` khiến 0 sao ở lượt làm kém bị đẩy thành 1 sao vàng)
  const hasExplicitStars = summary?.stars !== undefined && summary?.stars !== null && Number.isFinite(Number(summary.stars));
  const rawStars = hasExplicitStars
    ? Math.max(0, Math.min(3, Math.round(Number(summary.stars))))
    : (accuracy >= 90 ? 3 : accuracy >= 70 ? 2 : accuracy >= 40 ? 1 : 0);

  const stars = passed ? Math.max(2, rawStars) : Math.min(1, rawStars);
  // summary.review còn là danh sách câu sai để xem lại; danh sách đó không có nghĩa đây là lượt ôn tập.
  const isReview = Boolean(summary?.path?.review || summary?.xpDisabled || (summary?.review && !Array.isArray(summary.review)));

  return {
    totalCount,
    correctCount,
    accuracy,
    passThreshold,
    passed,
    isPerfect,
    stars,
    isReview,
    webMascotMood: passed ? (isPerfect ? 'celebrate' : 'completed') : 'sad',
    mobileMascotMood: passed ? 'celebrate' : 'sad',
    soundKey: passed ? (isPerfect ? 'mascotVictory' : 'complete') : 'sad',
    mobileSoundKey: passed ? (isPerfect ? 'mascotVictory' : 'win') : 'sad',
    headline: !passed
      ? 'Chưa đạt yêu cầu!'
      : isPerfect
        ? 'Xuất sắc tuyệt đối!'
        : 'Đã luyện tập xong!',
  };
}
