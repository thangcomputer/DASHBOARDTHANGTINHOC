'use strict';

const crypto = require('crypto');

const QUESTION_TYPES = new Set(['hotspot', 'mcq', 'multi', 'match', 'drag', 'sort', 'written']);
const RETRY_TYPES = new Set(['hotspot', 'mcq', 'multi', 'match', 'drag', 'sort']);

function normText(value) {
  return String(value || '').trim().toLowerCase();
}

function stableShuffleStrings(list, seed) {
  const hashEntry = (entry) => {
    const str = `${seed || ''}:${entry}`;
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  return [...list].sort((a, b) => {
    const diff = hashEntry(a) - hashEntry(b);
    return diff !== 0 ? diff : String(a).localeCompare(String(b));
  });
}

function clampPercent(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return null;
  return Math.min(100, Math.max(0, x));
}

function clampTimeLimit(n) {
  const x = Math.round(Number(n) || 0);
  if (!Number.isFinite(x) || x <= 0) return 0;
  return Math.min(3600, x);
}

function clampCheckpointSec(n) {
  const x = Math.round(Number(n) || 0);
  if (!Number.isFinite(x) || x <= 0) return 0;
  return Math.min(86400, x);
}

function pointInRegion(x, y, region) {
  const px = clampPercent(x);
  const py = clampPercent(y);
  if (px == null || py == null || !region) return false;
  const rx = Number(region.x);
  const ry = Number(region.y);
  const rw = Number(region.w);
  const rh = Number(region.h);
  if (![rx, ry, rw, rh].every(Number.isFinite)) return false;
  return px >= rx && py >= ry && px <= rx + rw && py <= ry + rh;
}

function isQuestionType(type) {
  return QUESTION_TYPES.has(type);
}

function needsExactCorrect(type) {
  return RETRY_TYPES.has(type);
}

function completedPracticeGroupIds(questions, answersByItem, unitId) {
  const groups = new Map();
  questions.forEach((question) => {
    const groupId = String(question.practiceGroupId || unitId);
    if (!groups.has(groupId)) groups.set(groupId, []);
    groups.get(groupId).push(question);
  });
  return [...groups.entries()]
    .filter(([, groupQuestions]) => groupQuestions.every((question) => {
      const answer = answersByItem.get(String(question._id));
      if (!answer) return false;
      return !(needsExactCorrect(question.type) || question.type === 'written') || answer.correct === true;
    }))
    .map(([groupId]) => groupId);
}

function writtenPercent(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function writtenPasses(score) {
  const percent = writtenPercent(score);
  return percent != null && percent > 70;
}

function compareByOrder(a, b) {
  const d = (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
  if (d !== 0) return d;
  const at = new Date(a.createdAt || 0).getTime();
  const bt = new Date(b.createdAt || 0).getTime();
  return at - bt;
}

function unitVideos(unit) {
  if (Array.isArray(unit?.videos) && unit.videos.length) {
    return unit.videos.filter((v) => Boolean(String(v?.url || '').trim()));
  }
  return String(unit?.videoUrl || '').trim()
    ? [{ id: 'legacy-video', url: unit.videoUrl }]
    : [];
}

function unitContents(unit) {
  if (Array.isArray(unit?.contents) && unit.contents.length) return unit.contents;
  return String(unit?.note || '').trim()
    ? [{ id: 'legacy-note', content: unit.note }]
    : [];
}

function unitChecklist(unit, progress = {}, practiceFinished = false, hasPractice = null) {
  const videos = unitVideos(unit);
  const contents = unitContents(unit);
  const hasAnyContent = videos.length > 0 || contents.length > 0 || hasPractice === true;
  const sticky = hasAnyContent && progress?.status === 'completed';
  const videoIds = new Set((progress?.completedVideoIds || []).map(String));
  const noteIds = new Set((progress?.completedNoteIds || []).map(String));
  if (sticky && videos.some((video) => video.id === 'legacy-video')) videoIds.add('legacy-video');
  if (sticky && contents.some((content) => content.id === 'legacy-note')) noteIds.add('legacy-note');
  if (progress?.videoDone === true && videos.length === 1 && videos[0].id === 'legacy-video') videoIds.add('legacy-video');
  if (progress?.noteDone === true && contents.length === 1 && contents[0].id === 'legacy-note') noteIds.add('legacy-note');
  const videoDone = videos.every((video) => videoIds.has(String(video.id)));
  const noteDone = contents.every((content) => noteIds.has(String(content.id)));
  const practiceDone = progress?.practiceDone === true || practiceFinished === true;
  return {
    videoDone,
    noteDone,
    practiceDone,
    completed: hasAnyContent && videoDone && noteDone && practiceDone,
    videoDoneIds: [...videoIds],
    noteDoneIds: [...noteIds],
  };
}

function isUnitLocked(units, completedIds, unitId, previewUnitIds = new Set()) {
  const previews = previewUnitIds instanceof Set ? previewUnitIds : new Set(previewUnitIds || []);
  if (previews.has(String(unitId))) return false;
  const ordered = [...(units || [])].sort(compareByOrder);
  const index = ordered.findIndex((u) => String(u._id || u.id) === String(unitId));
  if (index <= 0) return false;
  const done = completedIds instanceof Set ? completedIds : new Set(completedIds || []);
  const previousUnit = ordered[index - 1];
  return !done.has(String(previousUnit._id || previousUnit.id));
}

function normalizeSubjectKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function subjectOpenedByKeys(subject, grantedKeys) {
  const granted = grantedKeys instanceof Set ? grantedKeys : new Set(grantedKeys || []);
  const slug = normalizeSubjectKey(subject?.slug || subject?.name);
  const examId = normalizeSubjectKey(subject?.examSubjectId);
  const keys = new Set([slug, examId].filter(Boolean));
  for (const key of keys) {
    if (granted.has(key)) return true;
  }
  return false;
}

function courseSubjectsCovered(courseSubjectKeys, ownedSubjectKeys) {
  const courseKeys = [...new Set((courseSubjectKeys || []).map(normalizeSubjectKey).filter(Boolean))];
  const ownedKeys = ownedSubjectKeys instanceof Set
    ? ownedSubjectKeys
    : new Set((ownedSubjectKeys || []).map(normalizeSubjectKey).filter(Boolean));
  return courseKeys.length > 0 && courseKeys.every((key) => ownedKeys.has(key));
}

function normalizeCourseExamSubjectIds(examSubjectIds) {
  const seen = new Set();
  const normalized = [];
  (Array.isArray(examSubjectIds) ? examSubjectIds : []).forEach((examSubjectId) => {
    const key = normalizeSubjectKey(examSubjectId);
    if (!key) return;
    if (seen.has(key)) return;
    seen.add(key);
    normalized.push(String(examSubjectId));
  });
  return [...new Set(normalized)];
}

function mapCourseSubjectsToLessons(examSubjectIds, subjects, labelsById, grantedKeys) {
  const granted = grantedKeys instanceof Set ? grantedKeys : new Set(grantedKeys || []);
  const rows = Array.isArray(subjects) ? subjects : [];
  return normalizeCourseExamSubjectIds(examSubjectIds).map((examSubjectId) => {
    const key = normalizeSubjectKey(examSubjectId);
    const subject = rows.find((row) => {
      const examId = normalizeSubjectKey(row.examSubjectId);
      const slug = normalizeSubjectKey(row.slug);
      return (examId && examId === key) || (slug && slug === key);
    });
    if (subject) {
      return {
        id: subject.id,
        name: subject.name,
        opened: subject.opened === true,
        completedUnitCount: subject.completedUnitCount || 0,
        totalUnitCount: subject.totalUnitCount || 0,
      };
    }
    return {
      id: '',
      name: labelsById?.get(examSubjectId) || examSubjectId,
      opened: granted.has(key),
      completedUnitCount: 0,
      totalUnitCount: 0,
    };
  }).filter(Boolean);
}

function describeProgress(units, progressDocs) {
  const activeUnits = [...(units || [])].filter((u) => u.isActive !== false).sort(compareByOrder);
  const byUnit = new Map((progressDocs || []).map((p) => [String(p.unitId), p]));
  const completedUnitCount = activeUnits.filter((u) => byUnit.get(String(u._id || u.id))?.status === 'completed').length;
  const inProgress = activeUnits.filter((u) => byUnit.get(String(u._id || u.id))?.status === 'in_progress');
  const started = (progressDocs || []).length > 0;
  let status = 'not_started';
  if (activeUnits.length && completedUnitCount === activeUnits.length) status = 'completed';
  else if (started) status = 'in_progress';
  const current = inProgress[inProgress.length - 1]
    || activeUnits.find((u) => byUnit.get(String(u._id || u.id))?.status !== 'completed');
  return {
    completedUnitCount,
    totalUnitCount: activeUnits.length,
    currentUnitTitle: status === 'completed' ? '' : (current?.title || ''),
    status,
  };
}

function matchRightToken(item, pairId) {
  const itemKey = item?._id || item?.id;
  if (!itemKey) return String(pairId || '');
  return `r_${crypto
    .createHash('sha256')
    .update(`${String(itemKey)}:match-right:${String(pairId || '')}`)
    .digest('hex')
    .slice(0, 12)}`;
}

function optionViews(item) {
  return (item.options || []).map((opt) => ({ id: opt.id, text: opt.text || '' }));
}

function publicItem(item) {
  const base = {
    id: String(item._id || item.id),
    practiceGroupId: String(item.practiceGroupId || ''),
    videoId: String(item.videoId || ''),
    type: item.type,
    sortOrder: item.sortOrder || 0,
    prompt: item.prompt || '',
    imageUrl: item.imageUrl || '',
    caption: item.caption || '',
    hint: item.hint || '',
    timeLimitSec: clampTimeLimit(item.timeLimitSec),
    checkpointSec: clampCheckpointSec(item.checkpointSec),
  };
  if (item.type === 'mcq' || item.type === 'multi') {
    base.options = optionViews(item);
  }
  if (item.type === 'drag') {
    base.options = optionViews(item).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }
  if (item.type === 'match') {
    const pairs = item.pairs || [];
    base.lefts = pairs.map((pair) => ({ id: pair.id, text: pair.left || '' }));
    base.rights = pairs.map((pair) => ({ id: matchRightToken(item, pair.id), text: pair.right || '' }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }
  if (item.type === 'sort') {
    const groups = Array.isArray(item.groups) ? item.groups : [];
    base.groups = groups.map((g) => String(g?.name || ''));
    const allItems = groups
      .flatMap((g) => (Array.isArray(g?.items) ? g.items : []).map((x) => String(x || '')))
      .filter(Boolean);
    base.items = stableShuffleStrings(allItems, base.id);
  }
  return base;
}

const GENERIC_CORRECT_LINE = 'Chúc mừng! Bạn đã chọn đúng.';

function withConfirmedAnswer(item, answerDoc) {
  const view = {
    ...publicItem(item),
    confirmed: true,
    correct: answerDoc.correct == null ? null : !!answerDoc.correct,
    // Câu khen chung chỉ hiện khi câu hỏi chưa có lời giải thích; áp dụng cả câu đã trả lời trước đây.
    explanation: (answerDoc.explanation === GENERIC_CORRECT_LINE && String(item.explanation || '').trim())
      || answerDoc.explanation || '',
    answer: answerDoc.answer || null,
  };
  if (item.type === 'mcq') view.correctOptionId = item.correctOptionId || '';
  if (item.type === 'multi') view.correctOptionIds = item.correctOptionIds || [];
  if (item.type === 'drag') view.options = optionViews(item);
  if (item.type === 'match') {
    view.pairs = (item.pairs || []).map((pair) => ({ id: pair.id, left: pair.left || '', right: pair.right || '' }));
  }
  if (item.type === 'sort') {
    view.correctGroups = (item.groups || []).map((g) => ({
      name: String(g?.name || ''),
      items: (Array.isArray(g?.items) ? g.items : []).map((x) => String(x || '')),
    }));
  }
  if (item.type === 'hotspot' && item.region) {
    view.region = {
      x: item.region.x, y: item.region.y, w: item.region.w, h: item.region.h,
    };
  }
  return view;
}

function gradeObjective(item, body) {
  if (item.type === 'mcq') {
    const choiceId = String(body?.choiceId || '');
    if (!choiceId) {
      const err = new Error('Hãy chọn một đáp án');
      err.status = 400;
      throw err;
    }
    const known = (item.options || []).some((opt) => opt.id === choiceId);
    if (!known) {
      const err = new Error('Đáp án không thuộc câu hỏi này');
      err.status = 400;
      throw err;
    }
    const correct = choiceId === String(item.correctOptionId || '');
    return {
      correct,
      answer: { choiceId },
      explanation: item.explanation || (correct ? 'Bạn chọn đúng.' : 'Chưa đúng. Đáp án đúng được đánh dấu bên dưới.'),
    };
  }
  if (item.type === 'multi') {
    const chosen = [...new Set((Array.isArray(body?.choiceIds) ? body.choiceIds : []).map(String))].filter(Boolean).sort();
    const known = new Set((item.options || []).map((opt) => String(opt.id)));
    if (!chosen.length || chosen.some((id) => !known.has(id))) {
      const err = new Error('Hãy chọn đáp án');
      err.status = 400;
      throw err;
    }
    const expected = [...new Set(item.correctOptionIds || [])].map(String).sort();
    const correct = chosen.length === expected.length && chosen.every((id, index) => id === expected[index]);
    return {
      correct,
      answer: { choiceIds: chosen },
      explanation: item.explanation || (correct ? 'Bạn chọn đúng.' : 'Chưa đúng hết các đáp án.'),
    };
  }
  if (item.type === 'match') {
    const submitted = Array.isArray(body?.matches) ? body.matches : [];
    const byLeft = new Map(submitted.map((row) => [String(row.leftId), String(row.rightId)]));
    const pairs = item.pairs || [];
    if (pairs.some((pair) => !byLeft.get(String(pair.id)))) {
      const err = new Error('Hãy ghép hết các đáp án');
      err.status = 400;
      throw err;
    }
    const correct = pairs.every((pair) => byLeft.get(String(pair.id)) === matchRightToken(item, pair.id));
    return {
      correct,
      answer: { matches: pairs.map((pair) => ({ leftId: pair.id, rightId: byLeft.get(String(pair.id)) })) },
      explanation: item.explanation || (correct ? 'Bạn ghép đúng.' : 'Ghép chưa đúng.'),
    };
  }
  if (item.type === 'drag') {
    const order = (Array.isArray(body?.order) ? body.order : []).map(String);
    const expected = (item.options || []).map((opt) => String(opt.id));
    if (order.length !== expected.length || order.some((id) => !expected.includes(id))) {
      const err = new Error('Hãy kéo đủ các đáp án');
      err.status = 400;
      throw err;
    }
    const correct = order.every((id, index) => id === expected[index]);
    return {
      correct,
      answer: { order },
      explanation: item.explanation || (correct ? 'Bạn xếp đúng.' : 'Thứ tự chưa đúng.'),
    };
  }
  if (item.type === 'sort') {
    const groups = Array.isArray(item.groups) ? item.groups : [];
    const expected = groups.flatMap((group) => (
      (Array.isArray(group?.items) ? group.items : []).map((entry) => ({
        item: String(entry || ''),
        group: String(group?.name || ''),
      }))
    ));
    const canonicalGroupByNorm = new Map(groups.map((g) => [normText(g?.name), String(g?.name || '')]));
    const givenMap = new Map();
    if (Array.isArray(body?.entries) && body.entries.length > 0) {
      body.entries.forEach((entry) => {
        if (entry && typeof entry === 'object') {
          givenMap.set(normText(entry.item), normText(entry.group));
        }
      });
    } else if (body?.placements && typeof body.placements === 'object' && !Array.isArray(body.placements)) {
      Object.entries(body.placements).forEach(([label, groupName]) => {
        givenMap.set(normText(label), normText(groupName));
      });
    }
    if (!expected.length || expected.some(({ item: label }) => {
      const pickedGroupNorm = givenMap.get(normText(label));
      return !pickedGroupNorm || !canonicalGroupByNorm.has(pickedGroupNorm);
    })) {
      const err = new Error('Hãy phân loại đủ tất cả các thẻ');
      err.status = 400;
      throw err;
    }
    const correct = expected.every(({ item: label, group }) => givenMap.get(normText(label)) === normText(group));
    const placements = {};
    const entries = expected.map(({ item: label }) => {
      const canonicalGroup = canonicalGroupByNorm.get(givenMap.get(normText(label))) || '';
      placements[label] = canonicalGroup;
      return { item: label, group: canonicalGroup };
    });
    return {
      correct,
      answer: { placements, entries },
      explanation: item.explanation || (correct ? 'Bạn phân loại đúng.' : 'Phân loại chưa đúng.'),
    };
  }
  if (item.type === 'hotspot') {
    const x = clampPercent(body?.x);
    const y = clampPercent(body?.y);
    if (x == null || y == null) {
      const err = new Error('Hãy bấm một điểm trên ảnh');
      err.status = 400;
      throw err;
    }
    const correct = pointInRegion(x, y, item.region);
    return {
      correct,
      answer: { x, y },
      explanation: item.explanation || (correct ? 'Bạn bấm đúng vùng.' : 'Chưa đúng vùng. Vùng đúng được khoanh bên dưới.'),
    };
  }
  return null;
}

function cleanOptions(body) {
  const options = Array.isArray(body?.options) ? body.options : [];
  if (options.length < 2 || options.length > 6) return { error: 'Cần từ 2 đến 6 đáp án' };
  if (options.some((opt) => !String(opt?.text || '').trim() || !String(opt?.id || '').trim())) {
    return { error: 'Mỗi đáp án cần có nội dung' };
  }
  const ids = new Set(options.map((opt) => String(opt.id)));
  if (ids.size !== options.length) return { error: 'Mã đáp án bị trùng' };
  return { options, ids };
}

function validateItemPayload(body) {
  const type = String(body?.type || '');
  if (!['image_view', 'hotspot', 'mcq', 'multi', 'match', 'drag', 'sort', 'written'].includes(type)) {
    return 'Loại nội dung không hợp lệ';
  }
  const imageUrl = String(body?.imageUrl || '').trim();
  const prompt = String(body?.prompt || '').trim();
  if (type === 'image_view' && !imageUrl) return 'Ảnh xem cần có hình';
  if (type === 'hotspot') {
    if (!imageUrl) return 'Câu chọn vùng ảnh cần có hình';
    const region = body?.region || {};
    const x = clampPercent(region.x);
    const y = clampPercent(region.y);
    const w = clampPercent(region.w);
    const h = clampPercent(region.h);
    if (x == null || y == null || w == null || h == null || w < 1 || h < 1) {
      return 'Hãy khoanh vùng đúng trên ảnh';
    }
    if (x + w > 100.01 || y + h > 100.01) return 'Vùng khoanh nằm ngoài ảnh';
  }
  if (type === 'mcq' || type === 'multi' || type === 'drag') {
    if (!prompt) return 'Câu hỏi cần nội dung';
    const checked = cleanOptions(body);
    if (checked.error) return checked.error;
    if (type === 'mcq' && !checked.ids.has(String(body?.correctOptionId || ''))) return 'Hãy chọn đáp án đúng';
    if (type === 'multi') {
      const picked = [...new Set((body?.correctOptionIds || []).map(String))].filter((id) => checked.ids.has(id));
      if (!picked.length) return 'Hãy chọn ít nhất một đáp án đúng';
    }
  }
  if (type === 'match') {
    if (!prompt) return 'Câu ghép cần nội dung';
    const pairs = Array.isArray(body?.pairs) ? body.pairs : [];
    if (pairs.length < 2 || pairs.length > 6) return 'Cần từ 2 đến 6 cặp đáp án';
    if (pairs.some((pair) => !String(pair?.left || '').trim() || !String(pair?.right || '').trim() || !String(pair?.id || '').trim())) {
      return 'Mỗi cặp cần đủ hai vế';
    }
  }
  if (type === 'sort') {
    if (!prompt) return 'Câu phân loại cần nội dung';
    const groups = Array.isArray(body?.groups) ? body.groups : [];
    if (groups.length < 2 || groups.length > 4) return 'Cần từ 2 đến 4 nhóm phân loại';
    const seenGroups = new Set();
    const seenItems = new Set();
    let totalItems = 0;
    for (const group of groups) {
      const name = String(group?.name || '').trim();
      if (!name) return 'Mỗi nhóm cần có tên';
      const groupKey = normText(name);
      if (seenGroups.has(groupKey)) return 'Tên các nhóm không được trùng nhau';
      seenGroups.add(groupKey);
      const items = (Array.isArray(group?.items) ? group.items : []).map((x) => String(x || '').trim()).filter(Boolean);
      if (!items.length) return 'Mỗi nhóm cần ít nhất 1 thẻ';
      for (const entry of items) {
        const itemKey = normText(entry);
        if (seenItems.has(itemKey)) return 'Các thẻ phân loại không được trùng nhau';
        seenItems.add(itemKey);
        totalItems += 1;
      }
    }
    if (totalItems > 16) return 'Tối đa 16 thẻ phân loại';
  }
  if (type === 'written') {
    if (!prompt) return 'Câu tự ghi cần nội dung';
    if (!String(body?.rubric || '').trim() && !String(body?.modelAnswer || '').trim()) {
      return 'Câu tự ghi cần barem hoặc đáp án mẫu để AI giải thích';
    }
  }
  return '';
}

function normalizeItem(body) {
  const type = String(body.type);
  const item = {
    type,
    practiceGroupId: String(body.practiceGroupId || '').trim().slice(0, 100),
    videoId: String(body.videoId || '').trim().slice(0, 100),
    prompt: String(body.prompt || '').trim(),
    imageUrl: String(body.imageUrl || '').trim(),
    imageName: String(body.imageName || '').trim().slice(0, 255),
    caption: String(body.caption || '').trim(),
    hint: String(body.hint || '').trim(),
    explanation: String(body.explanation || '').trim(),
    sortOrder: Number(body.sortOrder) || 0,
    timeLimitSec: clampTimeLimit(body.timeLimitSec),
    checkpointSec: clampCheckpointSec(body.checkpointSec),
    rubric: '',
    modelAnswer: '',
    correctOptionId: '',
    correctOptionIds: [],
    options: [],
    pairs: [],
    groups: [],
    region: undefined,
  };
  if (type === 'hotspot') {
    item.region = {
      x: clampPercent(body.region.x),
      y: clampPercent(body.region.y),
      w: clampPercent(body.region.w),
      h: clampPercent(body.region.h),
    };
  }
  if (type === 'mcq' || type === 'multi' || type === 'drag') {
    item.options = body.options.map((opt) => ({ id: String(opt.id), text: String(opt.text || '').trim() }));
  }
  if (type === 'mcq') item.correctOptionId = String(body.correctOptionId);
  if (type === 'multi') {
    const ids = new Set(item.options.map((opt) => opt.id));
    item.correctOptionIds = [...new Set((body.correctOptionIds || []).map(String))].filter((id) => ids.has(id));
  }
  if (type === 'match') {
    item.pairs = body.pairs.map((pair) => ({
      id: String(pair.id),
      left: String(pair.left || '').trim(),
      right: String(pair.right || '').trim(),
    }));
  }
  if (type === 'sort') {
    item.groups = (Array.isArray(body.groups) ? body.groups : [])
      .map((group) => ({
        name: String(group?.name || '').trim().slice(0, 80),
        items: (Array.isArray(group?.items) ? group.items : [])
          .map((entry) => String(entry || '').trim().slice(0, 120))
          .filter(Boolean),
      }))
      .filter((group) => group.name && group.items.length);
  }
  if (type === 'written') {
    item.rubric = String(body.rubric || '').trim();
    item.modelAnswer = String(body.modelAnswer || '').trim();
  }
  return item;
}

module.exports = {
  clampPercent,
  clampTimeLimit,
  clampCheckpointSec,
  pointInRegion,
  isQuestionType,
  needsExactCorrect,
  completedPracticeGroupIds,
  writtenPercent,
  writtenPasses,
  compareByOrder,
  unitChecklist,
  unitVideos,
  unitContents,
  isUnitLocked,
  describeProgress,
  subjectOpenedByKeys,
  courseSubjectsCovered,
  normalizeCourseExamSubjectIds,
  mapCourseSubjectsToLessons,
  normalizeSubjectKey,
  publicItem,
  matchRightToken,
  withConfirmedAnswer,
  GENERIC_CORRECT_LINE,
  gradeObjective,
  validateItemPayload,
  normalizeItem,
};
