/**
 * Tính tiến độ thực tế và trạng thái bỏ qua chưa hoàn thành cho các Đề bài tập tự nhập trong một giọt nước.
 * Dùng chung giữa Web App và Mobile App để hiển thị đúng % đã làm (0%, 33%, 67%...)
 * và tô đỏ giọt nước + thẻ chặng khi học viên bấm bỏ qua qua chặng mà chưa hoàn thành đủ 100%.
 *
 * @param {any} [node]
 * @param {{ passedExercises?: string[] | Set<string>; skippedExercises?: string[] | Set<string> }} [options]
 */
export function resolveNodeExerciseProgress(node = {}, options = {}) {
  const { passedExercises = [], skippedExercises = [] } = options || {};
  const exercises = Array.isArray(node?.exercises) ? node.exercises : [];
  const totalCount = exercises.length;
  if (totalCount === 0) {
    return {
      totalCount: 0,
      passedCount: 0,
      skippedCount: 0,
      unfinishedCount: 0,
      percent: 100,
      hasSkippedIncomplete: false,
    };
  }

  const nodeKey = String(node?.key || node?.nodeKey || '').trim();
  const passedSet = passedExercises instanceof Set
    ? passedExercises
    : new Set(Array.isArray(passedExercises) ? passedExercises : []);
  const skippedSet = skippedExercises instanceof Set
    ? skippedExercises
    : new Set(Array.isArray(skippedExercises) ? skippedExercises : []);

  let passedCount = 0;
  let skippedCount = 0;
  for (const ex of exercises) {
    const eid = String(ex?._id || ex?.id || '').trim();
    const key = nodeKey && eid ? `${nodeKey}:${eid}` : '';
    const isPassed = Boolean(ex?.passed || (key && passedSet.has(key)));
    if (isPassed) {
      passedCount += 1;
    } else if (Boolean(ex?.skipped || (key && skippedSet.has(key)))) {
      skippedCount += 1;
    }
  }

  const unfinishedCount = Math.max(0, totalCount - passedCount);
  const percent = Math.round((passedCount / totalCount) * 100);
  const hasSkippedIncomplete = unfinishedCount > 0 && (
    skippedCount > 0 || Boolean(node?.hasIncompleteExercises)
  );

  return {
    totalCount,
    passedCount,
    skippedCount,
    unfinishedCount,
    percent,
    hasSkippedIncomplete,
  };
}
