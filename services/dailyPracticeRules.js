'use strict';

const ribbonPresets = require('../shared/dailyPractice/ribbonPresets.json');
const xpShopCatalog = require('../shared/dailyPractice/xpShopCatalog.json');

const TYPES = ['mcq', 'truefalse', 'order', 'match', 'fill', 'sort', 'ribbon_sim'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const XP_BY_DIFFICULTY = { easy: 10, medium: 15, hard: 20 };
/** Mỗi lần nộp đáp án ở mốc video: trừ XP luyện khi chưa hoàn thành bài/video. */
const VIDEO_CHECK_ANSWER_XP = 5;
/** Phí XP bỏ qua câu hỏi mốc video khi học viên bấm "Khó quá bỏ qua". */
const VIDEO_CHECK_SKIP_XP = 15;

/**
 * Tính XP áp dụng cho câu hỏi mốc video.
 * Khi học viên đang ôn lại video/chặng/bài đã hoàn thành thì không trừ hay cộng XP.
 */
function videoCheckXpConfig({ isReview = false, firstPass = false, hintCostXp = 0 } = {}) {
  const review = Boolean(isReview);
  const wrongCost = review ? 0 : VIDEO_CHECK_ANSWER_XP;
  const hintCost = review ? 0 : Math.max(0, Number(hintCostXp) || 0);
  const reward = review ? 0 : (firstPass ? VIDEO_CHECK_ANSWER_XP : 0);
  return { review, wrongCost, hintCost, reward };
}

function videoCheckSkipCost(isReview = false) {
  return isReview ? 0 : VIDEO_CHECK_SKIP_XP;
}
const SESSION_SIZE = 10;
/** Mỗi câu lộ trình: sai −5 XP ngay; đạt % yêu cầu mới nhận +5/câu đúng. */
const QUESTION_STAKE_XP = 5;
/** Cược tối đa một lượt mặc định (SESSION_SIZE câu). */
const SESSION_STAKE_XP = SESSION_SIZE * QUESTION_STAKE_XP;
/** Kiểm tra vượt chặng: đạt được thêm 40 XP, không đạt hoặc thoát thì mất 40 XP. */
const TEST_OUT_XP = 40;
/** Phần thưởng mở rương khi hoàn thành toàn bộ chặng trên lộ trình. */
const UNIT_CHEST_REWARD_XP = 50;
/** Mỗi ngày (giờ VN) phần XP của gói đặt về mức này. XP đã mua được giữ và cộng thêm. */
const DAILY_ALLOWANCE_XP = 200;
/** Tài khoản miễn phí, khi không có gói Meet: mỗi ngày 60 XP. */
const FREE_PORTAL_DAILY_XP = 60;
/** Hết XP: phục hồi bằng làm lại nấc đã xong - tối đa XP nhận được mỗi ngày. */
const RECOVERY_DAILY_CAP_XP = FREE_PORTAL_DAILY_XP;
/** Gói Meet còn hạn: mỗi ngày 300 XP. Hết hạn quay về mức tài khoản. */
const MEET_PLAN_DAILY_XP = 300;
/** @deprecated tên cũ - cùng mức đặt lại mỗi ngày. */
const DAILY_REFILL_XP = DAILY_ALLOWANCE_XP;
/** % đúng tối thiểu để «đạt» ở Luyện tự do. */
const FREE_PASS_PERCENT = 60;
/** Mức trừ khi không đạt kiểm tra vượt. */
const CHECKPOINT_FAIL_PENALTY = TEST_OUT_XP;
/** Gói mua XP (chuyển khoản → SePay cộng XP). */
const XP_PACKS = [
  { id: 'xp100', xp: 100, priceVnd: 10000, label: '100 XP' },
  { id: 'xp300', xp: 300, priceVnd: 25000, label: '300 XP' },
  { id: 'xp800', xp: 800, priceVnd: 59000, label: '800 XP' },
];
const TOPIC_ICONS = ['book', 'monitor', 'file-text', 'sheet', 'presentation', 'globe', 'keyboard', 'shield', 'cpu', 'mail', 'image', 'code'];
const TOPIC_COLORS = ['red', 'blue', 'green', 'orange', 'purple', 'teal', 'pink', 'amber', 'sky', 'slate'];
const DEFAULT_HINT = 'Đọc kỹ đề và loại trừ những phương án chắc chắn sai trước nhé.';
const BLANK_RE = /\{\{([^{}]+)\}\}/g;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const clean = (value, max = 200) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const norm = (value) => clean(value).toLocaleLowerCase('vi');

function cleanList(list, { min, max, label, maxLen = 120 }) {
  const values = (Array.isArray(list) ? list : []).map((item) => clean(item, maxLen)).filter(Boolean);
  if (values.length < min || values.length > max) throw httpError(400, `${label} cần từ ${min} đến ${max} mục`);
  return values;
}

function assertUnique(values, label) {
  const seen = new Set(values.map(norm));
  if (seen.size !== values.length) throw httpError(400, `${label} không được trùng nhau`);
}

function shuffle(list, rng = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Câu trắc nghiệm mẫu được soạn với đáp án đúng luôn ở ô A; xoay vị trí theo số thứ tự
 * để đáp án rải đều A/B/C/D (học viên không thể chỉ bấm A là qua).
 */
function spreadCorrectOption(q, index = 0) {
  const size = Array.isArray(q?.options) ? q.options.length : 0;
  if (size < 2 || !Number.isInteger(q.correctIndex)) return q;
  const shift = index % size;
  const options = q.options.map((_, i) => q.options[(i - shift + size) % size]);
  return { ...q, options, correctIndex: (q.correctIndex + shift) % size };
}

/** Trộn nhưng tránh trùng đúng thứ tự gốc (không thì câu sắp xếp đã có sẵn đáp án). */
function shuffleChanged(list, rng = Math.random) {
  if (list.length < 2) return [...list];
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const next = shuffle(list, rng);
    if (next.some((item, index) => item !== list[index])) return next;
  }
  return [...list.slice(1), list[0]];
}

/** "Nhấn {{Ctrl}} + {{C}} để sao chép" → đoạn chữ + chỗ trống, và đáp án theo thứ tự. */
function parseFill(text) {
  const segments = [];
  const answers = [];
  let last = 0;
  String(text || '').replace(BLANK_RE, (match, word, offset) => {
    if (offset > last) segments.push({ text: text.slice(last, offset) });
    segments.push({ blank: answers.length });
    answers.push(clean(word, 60));
    last = offset + match.length;
    return match;
  });
  if (last < String(text || '').length) segments.push({ text: text.slice(last) });
  return { segments, answers };
}

/** Chuẩn hóa + kiểm tra câu hỏi do admin/AI gửi lên; trả về các trường lưu DB. */
function validateQuestion(input = {}) {
  const type = String(input.type || '');
  if (!TYPES.includes(type)) throw httpError(400, 'Dạng câu hỏi không hợp lệ');
  const difficulty = String(input.difficulty || '');
  if (!DIFFICULTIES.includes(difficulty)) throw httpError(400, 'Độ khó không hợp lệ');
  const prompt = clean(input.prompt, 600);
  if (!prompt) throw httpError(400, 'Câu hỏi không được để trống');

  const doc = {
    type,
    difficulty,
    prompt,
    imageUrl: clean(input.imageUrl, 500),
    explanation: clean(input.explanation, 800),
    hint: clean(input.hint, 300),
    options: undefined,
    correctIndex: undefined,
    answerBool: undefined,
    items: undefined,
    pairs: undefined,
    text: undefined,
    distractors: undefined,
    groups: undefined,
    app: undefined,
    tabs: undefined,
    correctTabId: undefined,
    correctCommandId: undefined,
    xpReward: undefined,
  };

  if (type === 'mcq') {
    doc.options = cleanList(input.options, { min: 2, max: 6, label: 'Phương án' });
    assertUnique(doc.options, 'Phương án');
    const index = Number(input.correctIndex);
    if (!Number.isInteger(index) || index < 0 || index >= doc.options.length) throw httpError(400, 'Chưa chọn đáp án đúng');
    doc.correctIndex = index;
  } else if (type === 'truefalse') {
    if (typeof input.answerBool !== 'boolean') throw httpError(400, 'Chưa chọn Đúng hoặc Sai');
    doc.answerBool = input.answerBool;
  } else if (type === 'order') {
    doc.items = cleanList(input.items, { min: 3, max: 8, label: 'Các bước' });
    assertUnique(doc.items, 'Các bước');
  } else if (type === 'match') {
    const pairs = (Array.isArray(input.pairs) ? input.pairs : [])
      .map((pair) => ({ left: clean(pair?.left, 120), right: clean(pair?.right, 120) }))
      .filter((pair) => pair.left && pair.right);
    if (pairs.length < 2 || pairs.length > 6) throw httpError(400, 'Cần từ 2 đến 6 cặp ghép');
    assertUnique(pairs.map((pair) => pair.left), 'Vế trái');
    assertUnique(pairs.map((pair) => pair.right), 'Vế phải');
    doc.pairs = pairs;
  } else if (type === 'fill') {
    const text = clean(input.text, 600);
    const { answers } = parseFill(text);
    if (answers.length < 1 || answers.length > 5) throw httpError(400, 'Đoạn văn cần 1–5 chỗ trống dạng {{từ}}');
    if (answers.some((word) => !word)) throw httpError(400, 'Chỗ trống không được rỗng');
    doc.text = text;
    doc.distractors = (Array.isArray(input.distractors) ? input.distractors : [])
      .map((word) => clean(word, 60)).filter(Boolean).slice(0, 6);
    const answerSet = new Set(answers.map(norm));
    if (doc.distractors.some((word) => answerSet.has(norm(word)))) throw httpError(400, 'Từ gây nhiễu không được trùng đáp án');
  } else if (type === 'sort') {
    const groups = (Array.isArray(input.groups) ? input.groups : [])
      .map((group) => ({
        name: clean(group?.name, 60),
        items: (Array.isArray(group?.items) ? group.items : []).map((item) => clean(item, 80)).filter(Boolean),
      }))
      .filter((group) => group.name && group.items.length);
    if (groups.length < 2 || groups.length > 4) throw httpError(400, 'Cần từ 2 đến 4 nhóm, mỗi nhóm ít nhất 1 mục');
    const allItems = groups.flatMap((group) => group.items);
    if (allItems.length > 12) throw httpError(400, 'Tối đa 12 mục để phân loại');
    assertUnique(groups.map((group) => group.name), 'Tên nhóm');
    assertUnique(allItems, 'Các mục phân loại');
    doc.groups = groups;
  } else if (type === 'ribbon_sim') {
    const appKey = String(input.app || 'word').trim().toLowerCase();
    const app = ['word', 'excel', 'powerpoint'].includes(appKey) ? appKey : 'word';
    const rawTabs = Array.isArray(input.tabs) && input.tabs.length > 0
      ? input.tabs
      : (ribbonPresets[app]?.tabs || ribbonPresets.word.tabs);
    const tabs = rawTabs
      .map((tab) => ({
        id: clean(tab?.id, 40).toLowerCase(),
        label: clean(tab?.label, 40),
        commands: (Array.isArray(tab?.commands) ? tab.commands : [])
          .map((cmd) => ({
            id: clean(cmd?.id, 60).toLowerCase(),
            label: clean(cmd?.label, 60),
            icon: clean(cmd?.icon || 'sparkles', 40) || 'sparkles',
          }))
          .filter((cmd) => cmd.id && cmd.label)
          .slice(0, 12),
      }))
      .filter((tab) => tab.id && tab.label && tab.commands.length > 0)
      .slice(0, 10);
    if (tabs.length < 2) throw httpError(400, 'Thanh Ribbon cần ít nhất 2 thẻ (tab) hợp lệ');
    const correctTabId = clean(input.correctTabId, 40).toLowerCase();
    const matchedTab = tabs.find((t) => t.id === correctTabId);
    if (!matchedTab) throw httpError(400, 'Chưa chọn thẻ (tab) đúng hợp lệ cho câu hỏi Ribbon');
    const correctCommandId = clean(input.correctCommandId, 60).toLowerCase();
    const matchedCmd = matchedTab.commands.find((c) => c.id === correctCommandId);
    if (!matchedCmd) throw httpError(400, 'Chưa chọn nút lệnh đúng hợp lệ trong thẻ Ribbon');
    const xpRewardRaw = Number(input.xpReward);
    const xpReward = Number.isFinite(xpRewardRaw) && xpRewardRaw > 0
      ? Math.min(50, Math.max(1, Math.round(xpRewardRaw)))
      : 10;
    doc.app = app;
    doc.tabs = tabs;
    doc.correctTabId = correctTabId;
    doc.correctCommandId = correctCommandId;
    doc.xpReward = xpReward;
  }
  return doc;
}

function findRibbonTabAndCmd(q) {
  const appKey = ['word', 'excel', 'powerpoint'].includes(String(q?.app || '').toLowerCase())
    ? String(q.app).toLowerCase()
    : 'word';
  const tabs = Array.isArray(q?.tabs) && q.tabs.length > 0
    ? q.tabs
    : (ribbonPresets[appKey]?.tabs || ribbonPresets.word.tabs);
  const tab = tabs.find((t) => norm(t.id) === norm(q?.correctTabId));
  const cmd = tab?.commands?.find((c) => norm(c.id) === norm(q?.correctCommandId));
  return {
    tabLabel: tab?.label || String(q?.correctTabId || ''),
    commandLabel: cmd?.label || String(q?.correctCommandId || ''),
  };
}

const EXPLANATION_MIN_LEN = 10;

/** Bắt buộc giải thích riêng khi xuất bản (không trùng gợi ý). */
function assertExplanationForPublish(doc, status) {
  if (status !== 'published') return;
  const explain = clean(doc.explanation, 800);
  const hint = clean(doc.hint, 300);
  if (!explain) return;
  if (explain.length < EXPLANATION_MIN_LEN) {
    throw httpError(400, `Cần nhập Giải thích chi tiết (tối thiểu ${EXPLANATION_MIN_LEN} ký tự) trước khi xuất bản`);
  }
  if (hint && norm(explain) === norm(hint)) {
    throw httpError(400, 'Giải thích không được trùng nội dung Gợi ý');
  }
}

/** Bản câu hỏi gửi cho học viên - không lộ đáp án. */
function publicQuestion(q, rng = Math.random) {
  const view = {
    id: String(q._id),
    type: q.type,
    difficulty: q.difficulty,
    prompt: q.prompt,
    imageUrl: q.imageUrl || '',
    hasHint: true,
    rewardXp: XP_BY_DIFFICULTY[q.difficulty] || XP_BY_DIFFICULTY.easy,
    penaltyXp: xpPenalty(q.difficulty),
  };
  if (q.type === 'mcq') view.options = [...q.options];
  if (q.type === 'order') view.items = shuffleChanged(q.items, rng);
  if (q.type === 'match') {
    view.lefts = q.pairs.map((pair) => pair.left);
    view.rights = shuffleChanged(q.pairs.map((pair) => pair.right), rng);
  }
  if (q.type === 'fill') {
    const { segments, answers } = parseFill(q.text);
    view.segments = segments;
    view.bank = shuffle([...answers, ...(q.distractors || [])], rng);
  }
  if (q.type === 'sort') {
    view.groups = q.groups.map((group) => group.name);
    view.items = shuffle(q.groups.flatMap((group) => group.items), rng);
  }
  if (q.type === 'ribbon_sim') {
    const appKey = ['word', 'excel', 'powerpoint'].includes(String(q.app || '').toLowerCase())
      ? String(q.app).toLowerCase()
      : 'word';
    const fallbackTabs = ribbonPresets[appKey]?.tabs || ribbonPresets.word.tabs;
    view.app = appKey;
    view.tabs = Array.isArray(q.tabs) && q.tabs.length > 0 ? q.tabs : fallbackTabs;
    view.xpReward = Number(q.xpReward) > 0 ? Number(q.xpReward) : 10;
    view.rewardXp = view.xpReward;
  }
  return view;
}

function gradeAnswer(q, answer = {}) {
  if (q.type === 'mcq') return Number(answer.index) === q.correctIndex;
  if (q.type === 'truefalse') return typeof answer.value === 'boolean' && answer.value === q.answerBool;
  if (q.type === 'order') {
    const items = Array.isArray(answer.items) ? answer.items : [];
    return items.length === q.items.length && q.items.every((item, index) => norm(items[index]) === norm(item));
  }
  if (q.type === 'match') {
    const given = new Map((Array.isArray(answer.pairs) ? answer.pairs : []).map((pair) => [norm(pair?.left), norm(pair?.right)]));
    return given.size === q.pairs.length && q.pairs.every((pair) => given.get(norm(pair.left)) === norm(pair.right));
  }
  if (q.type === 'fill') {
    const { answers } = parseFill(q.text);
    const blanks = Array.isArray(answer.blanks) ? answer.blanks : [];
    return blanks.length === answers.length && answers.every((word, index) => norm(blanks[index]) === norm(word));
  }
  if (q.type === 'sort') {
    const hasEntries = Array.isArray(answer.entries) && answer.entries.length > 0;
    const given = new Map();
    if (hasEntries) {
      for (const entry of answer.entries) {
        if (entry && typeof entry === 'object') {
          given.set(norm(entry.item), norm(entry.group));
        }
      }
    } else {
      const placements = answer.placements && typeof answer.placements === 'object' && !Array.isArray(answer.placements)
        ? answer.placements
        : {};
      for (const [item, group] of Object.entries(placements)) {
        given.set(norm(item), norm(group));
      }
    }
    const expected = q.groups.flatMap((group) => group.items.map((item) => {
      const raw = String(item ?? '');
      return {
        raw,
        item: norm(item),
        sanitized: norm(raw.replace(/[$.]/g, '_')),
        group: norm(group.name),
      };
    }));
    if (given.size !== expected.length) return false;
    return expected.every(({ raw, item, sanitized, group }) => {
      const matched = given.get(item)
        ?? ((raw.startsWith('$') || raw.includes('.')) ? given.get(sanitized) : undefined);
      return matched === group;
    });
  }
  if (q.type === 'ribbon_sim') {
    return Boolean(
      q.correctTabId
      && q.correctCommandId
      && norm(answer.tabId) === norm(q.correctTabId)
      && norm(answer.commandId) === norm(q.correctCommandId),
    );
  }
  return false;
}

/** Đáp án đúng để hiển thị sau khi học viên đã trả lời. */
function correctAnswerView(q) {
  if (q.type === 'mcq') return { correctIndex: q.correctIndex, text: q.options[q.correctIndex] };
  if (q.type === 'truefalse') return { answerBool: q.answerBool, text: q.answerBool ? 'Đúng' : 'Sai' };
  if (q.type === 'order') return { items: q.items, text: q.items.join(' → ') };
  if (q.type === 'match') return { pairs: q.pairs, text: q.pairs.map((pair) => `${pair.left} ↔ ${pair.right}`).join(' · ') };
  if (q.type === 'fill') {
    const { answers } = parseFill(q.text);
    return { answers, text: String(q.text).replace(BLANK_RE, (_, word) => word) };
  }
  if (q.type === 'sort') {
    return { groups: q.groups, text: q.groups.map((group) => `${group.name}: ${group.items.join(', ')}`).join(' · ') };
  }
  if (q.type === 'ribbon_sim') {
    const { tabLabel, commandLabel } = findRibbonTabAndCmd(q);
    return {
      tabId: q.correctTabId,
      commandId: q.correctCommandId,
      tabLabel,
      commandLabel,
      text: `Vào thẻ ${tabLabel} → chọn ${commandLabel}`,
    };
  }
  return { text: '' };
}

/** Gợi ý: lời nhắc + một phần đáp án (loại bớt phương án sai / lộ sẵn một bước). */
function hintReveal(q, rng = Math.random) {
  const hint = q.hint || DEFAULT_HINT;
  if (q.type === 'mcq') {
    const wrong = q.options.map((_, index) => index).filter((index) => index !== q.correctIndex);
    const removeCount = Math.min(2, Math.max(0, q.options.length - 2));
    return { hint, reveal: { eliminate: shuffle(wrong, rng).slice(0, removeCount).sort((a, b) => a - b) } };
  }
  if (q.type === 'order') return { hint, reveal: { first: q.items[0] } };
  if (q.type === 'match') return { hint, reveal: { pair: q.pairs[0] } };
  if (q.type === 'fill') return { hint, reveal: { blank: { index: 0, word: parseFill(q.text).answers[0] } } };
  if (q.type === 'sort') return { hint, reveal: { item: { name: q.groups[0].items[0], group: q.groups[0].name } } };
  if (q.type === 'ribbon_sim') {
    const { tabLabel } = findRibbonTabAndCmd(q);
    return {
      hint: q.hint || `Mở thẻ ${tabLabel} trên thanh công cụ để tìm đúng nút lệnh nhé!`,
      reveal: { tabId: q.correctTabId, tabLabel },
    };
  }
  return { hint, reveal: {} };
}

function xpFor(difficulty, { correct, hintUsed }) {
  if (!correct) return 0;
  const base = XP_BY_DIFFICULTY[difficulty] || XP_BY_DIFFICULTY.easy;
  return hintUsed ? Math.floor(base / 2) : base;
}

/** XP bị trừ nếu trả lời sai (bằng XP gốc của độ khó). */
function xpPenalty(difficulty) {
  return XP_BY_DIFFICULTY[difficulty] || XP_BY_DIFFICULTY.easy;
}

/** Delta XP một câu: đúng → cộng, sai → trừ. */
function xpDelta(difficulty, { correct, hintUsed }) {
  if (correct) return xpFor(difficulty, { correct: true, hintUsed });
  return -xpPenalty(difficulty);
}

function clampXp(value) {
  return Math.max(0, Math.round(Number(value) || 0));
}

function xpPack(packId) {
  return XP_PACKS.find((pack) => pack.id === String(packId || '')) || null;
}

function starsFor(correct, total) {
  if (!total) return 0;
  const ratio = correct / total;
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.7) return 2;
  if (ratio >= 0.4) return 1;
  return 0;
}

function bonusFor(correct, total) {
  if (!total) return 0;
  if (correct === total) return 20;
  return correct / total >= 0.8 ? 10 : 0;
}

function previousDayKey(dayKey) {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function canUseStreakFreeze(profile, day) {
  if (!profile || !day) return false;
  const streak = Number(profile.streak) || 0;
  if (streak <= 0) return false;
  const yesterday = previousDayKey(day);
  const twoDaysAgo = previousDayKey(yesterday);
  if (String(profile.lastPlayedDay || '') !== twoDaysAgo) return false;
  return (Number(profile.streakFreezeCount) || 0) > 0 || String(profile.lastFreezeUsedDay || '') === yesterday;
}

function canRecoverBrokenStreak(profile, day) {
  if (!profile || !day) return false;
  const streak = Number(profile.streak) || 0;
  if (streak <= 0) return false;
  const yesterday = previousDayKey(day);
  const twoDaysAgo = previousDayKey(yesterday);
  if (String(profile.lastPlayedDay || '') !== twoDaysAgo) return false;
  if (String(profile.lastStreakRecoveredDay || '') === String(day)) return false;
  if (String(profile.lastFreezeUsedDay || '') === yesterday) return false;
  return true;
}

/** Chuỗi ngày sau khi hoàn thành một lượt trong ngày `day`. */
function nextStreak(profile, day) {
  const last = profile?.lastPlayedDay || '';
  const current = profile?.streak || 0;
  if (last === day) return current || 1;
  if (last && last === previousDayKey(day)) return current + 1;
  if (canUseStreakFreeze(profile, day)) return current + 1;
  return 1;
}

/** Chuỗi đang hiển thị: chỉ còn giữ nếu đã chơi hôm nay, hôm qua, hoặc có Khiên Giọt Băng bảo vệ 1 ngày bận. */
function liveStreak(profile, today) {
  const last = profile?.lastPlayedDay || '';
  if (last === today || last === previousDayKey(today)) return profile?.streak || 0;
  if (canUseStreakFreeze(profile, today)) return profile?.streak || 0;
  return 0;
}

function dayDiff(fromKey, toKey) {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / (24 * 60 * 60 * 1000));
}

function allowanceForSubscription(subscriptionStatus, student, xpConfig = null) {
  const state = subscriptionStatus?.state;
  const plan = subscriptionStatus?.plan;
  const freeXp = Number(xpConfig?.freeAccountXp) > 0 ? Number(xpConfig.freeAccountXp) : FREE_PORTAL_DAILY_XP;
  const courseXp = Number(xpConfig?.courseAccountXp) > 0 ? Number(xpConfig.courseAccountXp) : DAILY_ALLOWANCE_XP;
  const planXp = xpConfig?.planXp || {};
  const ownedClassXp = subscriptionStatus?.hasOwnedClass
    ? (Number.isFinite(Number(subscriptionStatus.ownedClassDailyXp)) && Number(subscriptionStatus.ownedClassDailyXp) >= 0
      ? Math.round(Number(subscriptionStatus.ownedClassDailyXp))
      : 100)
    : 0;
  const getPlanXp = (p, fallback = MEET_PLAN_DAILY_XP) => {
    const val = Number(planXp[p]);
    return Number.isFinite(val) && val > 0 ? val : fallback;
  };

  if (state === 'lifetime' && student?.freePortal === true && subscriptionStatus?.meetLifetime) {
    return Math.max(getPlanXp('lifetime', 1000), ownedClassXp);
  }
  if ((state === 'active' || state === 'expiring') && plan && plan !== 'lifetime') {
    return Math.max(getPlanXp(plan, 400), ownedClassXp);
  }
  if (state === 'course' || (student?.freePortal === true && subscriptionStatus?.hasOwnedClass)) {
    return subscriptionStatus?.hasOwnedClass ? ownedClassXp : courseXp;
  }
  if (student?.freePortal === true) {
    return freeXp;
  }
  return courseXp;
}

/**
 * Đặt lại ví XP theo chu kỳ (ngày / tháng / không reset):
 * phần XP của gói về đúng mức gói, XP đã mua giữ nguyên và cộng thêm.
 * Trong cùng kỳ không đụng số đang có, trừ khi mức gói tăng thì cộng phần chênh lệch.
 */
function applyDailyAllowance(profile, today, allowance = DAILY_ALLOWANCE_XP, isSamePeriod = null) {
  const day = String(today || '');
  const sameDay = isSamePeriod !== null
    ? Boolean(isSamePeriod)
    : (Boolean(profile) && String(profile.xpAllowanceDay || '') === day);
  const tracked = profile?.purchasedXp != null && profile?.dailyXp != null;
  const applied = Number(profile?.xpAllowanceAmount) > 0
    ? Number(profile.xpAllowanceAmount)
    : (sameDay ? DAILY_ALLOWANCE_XP : 0);
  if (sameDay && tracked && applied === allowance) {
    const rawDailyXp = clampXp(profile.dailyXp);
    const purchasedXp = clampXp(profile.purchasedXp);
    if (rawDailyXp > allowance) {
      const migratedExcessStudyXp = rawDailyXp - allowance;
      return {
        changed: true,
        sameDayUpgrade: false,
        sameDayDowngrade: true,
        sameDayClamp: true,
        migratedExcessStudyXp,
        dailyXp: allowance,
        purchasedXp,
        xpTotal: allowance + purchasedXp,
        xpBrokeDay: String(profile.xpBrokeDay || ''),
        xpAllowanceDay: day,
        xpAllowanceAmount: allowance,
      };
    }
    return {
      changed: false,
      sameDayUpgrade: false,
      sameDayDowngrade: false,
      sameDayClamp: false,
      migratedExcessStudyXp: 0,
      dailyXp: rawDailyXp,
      purchasedXp,
      xpTotal: rawDailyXp + purchasedXp,
      xpBrokeDay: String(profile.xpBrokeDay || ''),
      xpAllowanceDay: day,
      xpAllowanceAmount: applied,
    };
  }
  if (sameDay && tracked && applied > allowance) {
    const dailyXp = Math.min(clampXp(profile.dailyXp), allowance);
    const purchasedXp = clampXp(profile.purchasedXp);
    return {
      changed: true,
      sameDayUpgrade: false,
      sameDayDowngrade: true,
      sameDayClamp: false,
      migratedExcessStudyXp: 0,
      dailyXp,
      purchasedXp,
      xpTotal: dailyXp + purchasedXp,
      xpBrokeDay: String(profile.xpBrokeDay || ''),
      xpAllowanceDay: day,
      xpAllowanceAmount: allowance,
    };
  }
  if (sameDay && tracked && applied < allowance) {
    const dailyXp = Math.min(allowance, clampXp(profile.dailyXp) + (allowance - applied));
    const purchasedXp = clampXp(profile.purchasedXp);
    return {
      changed: true,
      sameDayUpgrade: true,
      sameDayDowngrade: false,
      sameDayClamp: false,
      migratedExcessStudyXp: 0,
      dailyXp,
      purchasedXp,
      xpTotal: dailyXp + purchasedXp,
      xpBrokeDay: String(profile.xpBrokeDay || ''),
      xpAllowanceDay: day,
      xpAllowanceAmount: allowance,
    };
  }
  const purchasedXp = tracked
    ? clampXp(profile.purchasedXp)
    : Math.max(0, clampXp(profile?.xpTotal) - allowance);
  const dailyXp = sameDay
    ? Math.max(0, clampXp(profile?.xpTotal) - purchasedXp)
    : allowance;
  return {
    changed: true,
    sameDayUpgrade: false,
    sameDayDowngrade: false,
    sameDayClamp: false,
    migratedExcessStudyXp: 0,
    dailyXp,
    purchasedXp,
    xpTotal: dailyXp + purchasedXp,
    xpBrokeDay: sameDay ? String(profile?.xpBrokeDay || '') : '',
    xpAllowanceDay: day,
    xpAllowanceAmount: allowance,
  };
}

/**
 * Tách 2 hệ XP:
 * - Ví XP quy định (dailyXp + purchasedXp = xpTotal): dùng tiêu cho AI / trắc nghiệm sai / gợi ý;
 *   chỉ tăng khi mua thêm ('purchase') hoặc hoàn cược ('stake_refund'/'refund').
 * - XP học tập & chuỗi tích lũy (studyXpTotal): nhận mọi thưởng học tập / chuỗi ('reward'), chỉ tăng không trừ.
 */
function applyXpDelta(profile, delta, source = 'reward') {
  let dailyXp = clampXp(profile?.dailyXp);
  let purchasedXp = clampXp(profile?.purchasedXp);
  let studyXpTotal = clampXp(profile?.studyXpTotal);
  const amount = Math.round(Number(delta) || 0);
  if (source === 'purchase' && amount > 0) {
    purchasedXp += amount;
  } else if ((source === 'stake_refund' || source === 'refund') && amount > 0) {
    dailyXp += amount;
  } else if (amount > 0) {
    studyXpTotal += amount;
  } else if (amount < 0) {
    let left = -amount;
    const fromDaily = Math.min(dailyXp, left);
    dailyXp -= fromDaily;
    left -= fromDaily;
    purchasedXp = Math.max(0, purchasedXp - left);
  }
  return { dailyXp, purchasedXp, xpTotal: dailyXp + purchasedXp, studyXpTotal };
}

/**
 * Trạng thái chuỗi để chọn lời nhắc:
 * - new: chưa từng luyện; active: hôm nay đã luyện;
 * - at_risk: hôm qua có luyện, hôm nay chưa (chuỗi mất lúc nửa đêm);
 * - lost: đã bỏ ít nhất một ngày - lostStreak là chuỗi vừa mất, missedDays là số ngày đã bỏ.
 */
function streakStatus(profile, today) {
  const last = profile?.lastPlayedDay || '';
  const streak = profile?.streak || 0;
  if (!last) return { state: 'new', lostStreak: 0, missedDays: 0 };
  if (last === today) return { state: 'active', lostStreak: 0, missedDays: 0 };
  const missedDays = Math.max(0, dayDiff(last, today) - 1);
  if (missedDays === 0) return { state: 'at_risk', lostStreak: 0, missedDays: 0 };
  if (missedDays === 1 && canUseStreakFreeze(profile, today)) {
    return { state: 'at_risk', lostStreak: 0, missedDays: 0, freezeProtected: true };
  }
  return {
    state: 'lost',
    lostStreak: streak,
    missedDays,
    canRecover: canRecoverBrokenStreak(profile, today),
  };
}

const DEFAULT_MASCOT_ID = 'graduation';
const LEGACY_MASCOT_ID_MAP = Object.freeze({
  dev_glasses: 'coder',
  astronaut_helmet: 'astronaut',
  'mos-crown': 'mos_crown',
});
const VALID_MASCOT_IDS = new Set(
  (Array.isArray(xpShopCatalog) ? xpShopCatalog : [])
    .filter((item) => item?.category === 'accessory')
    .map((item) => item.id),
);

function normalizeMascotId(id) {
  const raw = String(id || '').trim();
  if (!raw) return DEFAULT_MASCOT_ID;
  const mapped = LEGACY_MASCOT_ID_MAP[raw] || raw;
  return VALID_MASCOT_IDS.has(mapped) ? mapped : DEFAULT_MASCOT_ID;
}

function normalizeOwnedMascotIds(list = []) {
  const result = [DEFAULT_MASCOT_ID];
  const seen = new Set(result);
  for (const entry of Array.isArray(list) ? list : []) {
    const normalized = normalizeMascotId(entry);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

function legacyAliasesForMascot(mascotId) {
  const target = normalizeMascotId(mascotId);
  const aliases = [target];
  for (const [legacy, mapped] of Object.entries(LEGACY_MASCOT_ID_MAP)) {
    if (mapped === target) aliases.push(legacy);
  }
  return aliases;
}

/** Chi tiêu XP trong Cửa hàng Đổi XP chỉ trừ trên studyXpTotal (không chạm ví ngày hay gói AI). */
function applyStudyXpSpend(profile, cost) {
  const studyBefore = clampXp(profile?.studyXpTotal);
  const price = Math.max(0, Math.round(Number(cost) || 0));
  if (studyBefore < price) {
    throw httpError(400, `Không đủ XP tích lũy (cần ${price} XP, hiện có ${studyBefore} XP)`);
  }
  return {
    studyXpTotal: studyBefore - price,
    dailyXp: clampXp(profile?.dailyXp),
    purchasedXp: clampXp(profile?.purchasedXp),
    xpTotal: clampXp(profile?.xpTotal),
  };
}

function answerXpLoss(session = {}) {
  return (session.answers || []).reduce((sum, row) => sum + Math.min(0, Number(row.xp) || 0), 0);
}

/** Lộ trình thường: cược theo câu (không trừ trước). Kiểm tra vượt: cược lump TEST_OUT_XP. */
function usesPerQuestionStake(session = {}) {
  return session.mode === 'path' && session.recovery !== true && session.review !== true && session.testOut !== true;
}

function isPracticeXpDisabled(session = {}) {
  return session.mode === 'free' || session.review === true;
}

function sessionStakeTotal(questionCount) {
  const n = Math.max(0, Math.round(Number(questionCount) || 0));
  return n * QUESTION_STAKE_XP;
}

/** Gợi ý trong lượt cược theo câu: trừ ngay ½ XP của câu. */
function hintCostXp() {
  return Math.floor(QUESTION_STAKE_XP / 2);
}

/** XP thật sự đã trừ khi mở gợi ý một câu; lượt cũ chưa ghi số thì lấy theo giá. */
function hintChargeOf(session = {}, questionId) {
  const row = (session.hintCharges || []).find((item) => String(item.questionId) === String(questionId));
  return row ? Math.max(0, Number(row.xp) || 0) : hintCostXp();
}

/** Thay đổi ròng ví sau lượt. */
function sessionNetXp(session = {}) {
  if (isPracticeXpDisabled(session)) return 0;
  const reward = Math.max(0, (Number(session.xp) || 0) + (Number(session.bonusXp) || 0));
  const upfront = Math.max(0, Number(session.stakeXp) || 0);
  const perQLoss = answerXpLoss(session);
  if (session.recovery === true) return reward;
  if (session.testOut === true) {
    if (reward > 0) return reward - upfront;
    if (upfront > 0 && (session.status === 'finished' || session.status === 'abandoned')) return -upfront;
    return 0;
  }
  if (usesPerQuestionStake(session)) {
    if (reward > 0) return reward + perQLoss;
    if (session.status === 'finished' || session.status === 'abandoned') return perQLoss;
    return 0;
  }
  if (reward > 0) return reward - upfront;
  if (upfront > 0 && (session.status === 'finished' || session.status === 'abandoned')) return -upfront;
  return 0;
}

/** XP «luyện hôm nay» - chỉ cộng phục hồi / lời ròng; hoàn cược lượt cược không tính. */
function sessionTodayDisplayXp(session = {}) {
  if (isPracticeXpDisabled(session)) return 0;
  if (session.recovery === true) {
    const reward = Math.max(0, (Number(session.xp) || 0) + (Number(session.bonusXp) || 0));
    return reward;
  }
  return sessionNetXp(session);
}

module.exports = {
  TYPES,
  DIFFICULTIES,
  XP_BY_DIFFICULTY,
  VIDEO_CHECK_ANSWER_XP,
  VIDEO_CHECK_SKIP_XP,
  videoCheckXpConfig,
  videoCheckSkipCost,
  QUESTION_STAKE_XP,
  SESSION_STAKE_XP,
  sessionStakeTotal,
  hintCostXp,
  answerXpLoss,
  hintChargeOf,
  usesPerQuestionStake,
  isPracticeXpDisabled,
  TEST_OUT_XP,
  UNIT_CHEST_REWARD_XP,
  DAILY_ALLOWANCE_XP,
  MEET_PLAN_DAILY_XP,
  FREE_PORTAL_DAILY_XP,
  RECOVERY_DAILY_CAP_XP,
  DAILY_REFILL_XP,
  DEFAULT_HINT,
  allowanceForSubscription,
  applyDailyAllowance,
  applyXpDelta,
  FREE_PASS_PERCENT,
  CHECKPOINT_FAIL_PENALTY,
  XP_PACKS,
  SESSION_SIZE,
  TOPIC_ICONS,
  TOPIC_COLORS,
  httpError,
  shuffle,
  spreadCorrectOption,
  parseFill,
  validateQuestion,
  assertExplanationForPublish,
  EXPLANATION_MIN_LEN,
  publicQuestion,
  gradeAnswer,
  correctAnswerView,
  hintReveal,
  xpFor,
  xpPenalty,
  xpDelta,
  clampXp,
  xpPack,
  starsFor,
  bonusFor,
  previousDayKey,
  canUseStreakFreeze,
  canRecoverBrokenStreak,
  applyStudyXpSpend,
  DEFAULT_MASCOT_ID,
  LEGACY_MASCOT_ID_MAP,
  normalizeMascotId,
  normalizeOwnedMascotIds,
  legacyAliasesForMascot,
  xpShopCatalog,
  ribbonPresets,
  nextStreak,
  liveStreak,
  streakStatus,
  sessionNetXp,
  sessionTodayDisplayXp,
};
