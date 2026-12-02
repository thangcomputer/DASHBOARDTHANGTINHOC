'use strict';

function extractId(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry.trim();
  return String(entry._id || entry.id || '').trim();
}

function collectRegisteredTopicIds(visibleClasses = []) {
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

function getCompletedRegisteredSubjects(pathTopics = [], visibleClasses = []) {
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

module.exports = {
  collectRegisteredTopicIds,
  getCompletedRegisteredSubjects,
};
