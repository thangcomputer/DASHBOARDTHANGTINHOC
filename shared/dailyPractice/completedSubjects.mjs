/**
 * Quy tắc xác định các môn học mà học viên ĐÃ ĐĂNG KÝ và ĐÃ HOÀN THÀNH
 * để mở khóa chức năng "Đánh giá kiến thức qua những môn đã học".
 * Nếu học viên chưa đăng ký môn nào hoặc chưa hoàn thành trọn vẹn môn nào -> trả về mảng rỗng [].
 */

function extractId(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry.trim();
  return String(entry._id || entry.id || '').trim();
}

export function collectRegisteredTopicIds(visibleClasses = []) {
  const owned = new Set();
  for (const cls of Array.isArray(visibleClasses) ? visibleClasses : []) {
    if (!cls || typeof cls !== 'object') continue;
    const isRegistered = cls.accessLevel === 'full' || cls.isOwned === true;
    if (!isRegistered) continue;
    const linked = [
      ...(Array.isArray(cls.dailyPracticeTopicIds) ? cls.dailyPracticeTopicIds : []),
      ...(Array.isArray(cls.topicIds) ? cls.topicIds : []),
    ];
    for (const ref of linked) {
      const id = extractId(ref);
      if (id) owned.add(id);
    }
  }
  return owned;
}

export function getCompletedRegisteredSubjects(pathTopics = [], visibleClasses = []) {
  const ownedTopicIds = collectRegisteredTopicIds(visibleClasses);
  const seen = new Set();
  const completed = [];

  for (const item of Array.isArray(pathTopics) ? pathTopics : []) {
    if (!item || typeof item !== 'object') continue;
    const topicObj = item.topic && typeof item.topic === 'object' ? item.topic : item;
    const id = extractId(topicObj);
    const name = String(topicObj?.name || item?.name || '').trim();
    if (!id || !name || seen.has(id)) continue;

    const units = Array.isArray(item.units) ? item.units : [];
    const totalUnits = Number(item.totalUnits) || units.length;
    const completedUnits = typeof item.completedUnits === 'number'
      ? item.completedUnits
      : units.filter((u) => u?.state === 'completed').length;

    const isRegistered = Boolean(item.canTestOut === true || ownedTopicIds.has(id));
    const isCompleted = Boolean(totalUnits > 0 && completedUnits >= totalUnits && item.locked !== true);
    if (!isRegistered || !isCompleted) continue;

    seen.add(id);
    completed.push({
      id,
      name,
      icon: String(topicObj?.icon || ''),
      color: String(topicObj?.color || ''),
      completedUnits,
      totalUnits,
      units: units
        .map((u) => ({
          id: extractId(u),
          title: String(u?.title || '').trim(),
        }))
        .filter((u) => u.id || u.title),
    });
  }

  return completed;
}

export function computeKnowledgeAssessmentResult(questions = [], answers = {}, selectedSubjects = []) {
  const safeQuestions = Array.isArray(questions) ? questions : [];
  const safeAnswers = answers && typeof answers === 'object' ? answers : {};
  const buckets = {};
  let totalCorrect = 0;
  const wrongTopics = [];

  for (const q of safeQuestions) {
    const skillName = String(q?.skill || q?.unitTitle || q?.topicName || 'Kiến thức tổng hợp').trim();
    if (!buckets[skillName]) {
      buckets[skillName] = {
        skill: skillName,
        topicId: String(q?.topicId || ''),
        topicName: String(q?.topicName || ''),
        correct: 0,
        total: 0,
      };
    }
    buckets[skillName].total += 1;
    if (safeAnswers[q.id] === q.answer) {
      buckets[skillName].correct += 1;
      totalCorrect += 1;
    } else {
      wrongTopics.push(`[${skillName}] ${q.question}`);
    }
  }

  const total = safeQuestions.length;
  const percent = total > 0 ? Math.round((totalCorrect / total) * 100) : 0;

  const bySkill = Object.values(buckets).map((b) => ({
    ...b,
    percent: Math.round((b.correct / Math.max(1, b.total)) * 100),
  }));
  const sortedWeakest = [...bySkill].sort((a, b) => a.percent - b.percent || a.correct - b.correct);
  const sortedStrongest = [...bySkill].sort((a, b) => b.percent - a.percent || b.correct - a.correct);
  const weakest = sortedWeakest[0] || null;
  const strongest = sortedStrongest[0] || null;

  let recommendedLevel = 'Cần ôn tập thêm';
  if (percent >= 90) recommendedLevel = 'Xuất sắc (Thành thạo vững vàng)';
  else if (percent >= 75) recommendedLevel = 'Vững kiến thức (Nắm chắc trọng tâm)';
  else if (percent >= 55) recommendedLevel = 'Khá (Cần củng cố vài điểm nhỏ)';

  const subjects = (Array.isArray(selectedSubjects) ? selectedSubjects : [])
    .map((s) => ({
      id: String(s?.id || '').trim(),
      name: String(s?.name || '').trim(),
    }))
    .filter((s) => s.name);

  const subjectNames = subjects.map((s) => s.name);
  const subjectIds = subjects.map((s) => s.id).filter(Boolean);
  const subjectLabel = subjectNames.length > 2
    ? `${subjectNames.slice(0, 2).join(', ')} +${subjectNames.length - 2} môn`
    : (subjectNames.join(', ') || weakest?.topicName || 'Môn đã học');

  const focusTopicId = weakest?.topicId || subjectIds[0] || '';
  const focusTopicName = weakest?.topicName || subjectNames[0] || subjectLabel;

  return {
    mode: 'knowledge_assessment',
    score: totalCorrect,
    total,
    percent,
    bySkill,
    recommendedSkill: weakest?.skill || subjectLabel,
    strongestSkill: strongest?.skill || subjectLabel,
    recommendedLevel,
    subjectIds,
    subjectNames,
    subjectLabel,
    matchedTopicId: focusTopicId,
    matchedTopicName: focusTopicName,
    wrongTopics,
    completedAt: new Date().toISOString(),
  };
}
