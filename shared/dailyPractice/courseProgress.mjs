/**
 * Tính tiến độ khóa học dùng chung cho Web (ActiveCourseContext) và Mobile (HomeScreen).
 * Tổng hợp trên toàn bộ chủ đề gắn với khóa học, ưu tiên doneSteps/totalSteps rồi mới đến doneUnits/totalUnits.
 */

export function extractCourseTopicIds(course) {
  const sources = [
    ...(Array.isArray(course?.dailyPracticeTopicIds) ? course.dailyPracticeTopicIds : []),
    ...(Array.isArray(course?.topicIds) ? course.topicIds : []),
  ];
  const seen = new Set();
  const out = [];
  for (const item of sources) {
    const id = typeof item === 'string'
      ? item.trim()
      : String(item?._id ?? item?.id ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function resolveCourseTopics(course, pathTopics = []) {
  if (!course) {
    return { topics: Array.isArray(pathTopics) ? pathTopics : [], needsTopicMapping: false };
  }

  const topicsById = new Map(
    (Array.isArray(pathTopics) ? pathTopics : [])
      .map((item) => [String(item?.topic?.id || ''), item])
      .filter(([id]) => id),
  );
  const topicIds = extractCourseTopicIds(course);
  const topics = topicIds.map((id) => topicsById.get(id)).filter(Boolean);

  return {
    topics,
    needsTopicMapping: topics.length === 0,
  };
}

export function computeCourseProgress(cls, pathTopics = []) {
  const topicIds = extractCourseTopicIds(cls);
  const topicNames = (Array.isArray(cls?.dailyPracticeTopicIds) ? cls.dailyPracticeTopicIds : [])
    .map((t) => String(t?.name || '').trim())
    .filter(Boolean);
  const topicSet = new Set(topicIds);

  const matchedTopics = topicSet.size > 0
    ? (Array.isArray(pathTopics) ? pathTopics : []).filter((pt) => topicSet.has(String(pt?.topic?.id || '')))
    : [];

  let doneSteps = 0;
  let totalSteps = 0;
  let doneUnits = 0;
  let totalUnits = 0;
  let activeUnitIndex = 1;
  let foundActive = false;

  matchedTopics.forEach((pt) => {
    const units = Array.isArray(pt?.units) ? pt.units : [];
    totalUnits += Number(pt?.totalUnits) || units.length;
    doneUnits += Number(pt?.completedUnits) || 0;
    units.forEach((unit) => {
      if (!foundActive && unit?.state === 'active') {
        activeUnitIndex = Number(unit.index) || 1;
        foundActive = true;
      }
      const steps = Array.isArray(unit?.steps) ? unit.steps : [];
      totalSteps += steps.length;
      doneSteps += steps.filter((s) => s?.state === 'completed').length;
    });
  });

  if (!foundActive && matchedTopics.length > 0 && doneUnits >= totalUnits && totalUnits > 0) {
    activeUnitIndex = totalUnits;
  }

  let progress = 0;
  if (totalSteps > 0) {
    progress = Math.min(100, Math.round((doneSteps / totalSteps) * 100));
  } else if (totalUnits > 0) {
    progress = Math.min(100, Math.round((doneUnits / totalUnits) * 100));
  }

  const isOwned = cls?.accessLevel === 'full';
  let currentStage;
  if (progress >= 100) {
    currentStage = `Chủ đề ${activeUnitIndex} · Đã hoàn thành 100%`;
  } else if (progress > 0) {
    currentStage = `Chủ đề ${activeUnitIndex} · Đã hoàn thành ${progress}%`;
  } else if (!isOwned) {
    currentStage = 'Chủ đề khởi động · Học thử 0%';
  } else {
    currentStage = 'Chủ đề khởi động · Mới mở 0%';
  }

  return {
    progress,
    doneUnits,
    totalUnits,
    doneSteps,
    totalSteps,
    activeUnitIndex,
    currentStage,
    topicIds,
    topicNames,
  };
}
