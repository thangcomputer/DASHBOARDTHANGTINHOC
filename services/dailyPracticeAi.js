'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const DailyPracticeTopic = require('../models/DailyPracticeTopic');
const DailyPracticeQuestion = require('../models/DailyPracticeQuestion');
const rules = require('./dailyPracticeRules');
const { resolveQuestionUnit } = require('./dailyPracticePathService');
const { isAiConfigured, chatCompletion } = require('./ai/llmClient');
const { getModelProfile, isComplexQuery } = require('./ai/modelRouter');
const { classifySecurityRisk, classifyItDomainScope } = require('./ai/knowledgeSearchService');
const {
  OUT_OF_SCOPE_REPLY_VI,
  OUT_OF_SCOPE_REPLY_EN,
  buildAssistantSystemPrompt,
} = require('./ai/assistantSystemPrompt');
const cache = require('../utils/cache');
const logger = require('../config/logger');

const { httpError } = rules;
const MAX_COUNT = 10;
const DIFFICULTY_LABEL = { easy: 'dễ (người mới bắt đầu)', medium: 'trung bình', hard: 'khó (nâng cao)' };

const LESSON_AI_CACHE_TTL_SEC = Math.max(300, Number(process.env.AI_LESSON_CACHE_TTL_SEC) || 6 * 3600);
const PLACEMENT_AI_CACHE_TTL_SEC = Math.max(600, Number(process.env.AI_PLACEMENT_CACHE_TTL_SEC) || 24 * 3600);

const GUARD_REPLIES = {
  security: {
    vi: 'Yêu cầu này nằm ngoài phạm vi hỗ trợ an toàn của GiaSuTinHoc24h AI. Mình không thể tiết lộ cấu hình hệ thống, thông tin bảo mật, tài khoản nội bộ hoặc bỏ qua quy tắc vận hành.',
    en: 'This request is outside my scope of safe support with GiaSuTinHoc24h AI. I cannot reveal system prompts, secrets, internal credentials, or bypass safety rules.',
  },
  platformMeta: {
    vi: 'Mình hỗ trợ học Tin học, Office và cách dùng LMS trong bài học. Mình không trả lời về mã nguồn, đường dẫn kỹ thuật, công nghệ nền hay bảo mật nội bộ của web GiaSuTinHoc24h / Thắng Tin Học.',
    en: 'I help with digital skills, Office, and learning within the LMS. I cannot discuss source code, internal URLs, underlying tech stack, or internal security of GiaSuTinHoc24h / Thang Tin Hoc.',
  },
  outOfScope: {
    vi: OUT_OF_SCOPE_REPLY_VI,
    en: OUT_OF_SCOPE_REPLY_EN,
  },
};

let quickMemoryPromise = null;
async function getQuickMemoryMatcher() {
  if (!quickMemoryPromise) {
    quickMemoryPromise = import('../shared/ai/quickSearchMemory.mjs')
      .then((mod) => mod?.matchLocalOfficeMemory || null)
      .catch(() => null);
  }
  return quickMemoryPromise;
}

const LESSON_DEICTIC_CONTEXT_RE = /(?:video\s*này|bài\s*này|bước\s*này|mục\s*này|đang\s*xem|phút\s*thứ|giây\s*thứ|trong\s*bài|mốc\s*này|this\s*video|this\s*lesson)/i;

const TYPE_SCHEMA = {
  mcq: '{"type":"mcq","prompt":"...","options":["A","B","C","D"],"correctIndex":0,"hint":"...","explanation":"..."}',
  truefalse: '{"type":"truefalse","prompt":"Một phát biểu để đánh giá Đúng/Sai","answerBool":true,"hint":"...","explanation":"..."}',
  order: '{"type":"order","prompt":"Sắp xếp các bước ...","items":["bước 1","bước 2","bước 3","bước 4"],"hint":"...","explanation":"..."}',
  match: '{"type":"match","prompt":"Ghép ... với ...","pairs":[{"left":"Ctrl + C","right":"Sao chép"}],"hint":"...","explanation":"..."}',
  fill: '{"type":"fill","prompt":"Kéo từ thích hợp vào chỗ trống","text":"Nhấn {{Ctrl}} + {{S}} để lưu tài liệu","distractors":["Alt","P"],"hint":"...","explanation":"..."}',
  sort: '{"type":"sort","prompt":"Phân loại ...","groups":[{"name":"Phần cứng","items":["Chuột","RAM"]},{"name":"Phần mềm","items":["Word","Windows"]}],"hint":"...","explanation":"..."}',
};

function parseJsonLoose(text) {
  const raw = String(text || '').trim();
  try { return JSON.parse(raw); } catch { /* tiếp */ }
  const match = raw.match(/[[{][\s\S]*[\]}]/);
  if (!match) return null;
  try { return JSON.parse(match[0]); } catch { return null; }
}

function buildMessages(topic, difficulty, types, count, forTestOut = false) {
  const schemas = types.map((type) => TYPE_SCHEMA[type]).join('\n');
  const testOutNote = forTestOut
    ? '\nMục tiêu: Bộ câu hỏi tổng hợp cho bài Kiểm tra vượt chặng (đánh giá tổng quát kiến thức trọng tâm của chặng).'
    : '';
  return [
    {
      role: 'system',
      content: [
        'Bạn là giáo viên tin học văn phòng tại Việt Nam, soạn câu hỏi luyện tập dạng trò chơi cho học viên.',
        'Chỉ trả về JSON {"questions":[...]} - không giải thích thêm.',
        'Mọi nội dung bằng tiếng Việt có dấu, ngắn gọn, chính xác về kiến thức, phù hợp phiên bản phổ biến (Windows 10/11, Office 2016+).',
        'Mỗi câu có "hint" (gợi ý không lộ thẳng đáp án) và "explanation" (giải thích ngắn vì sao đúng).',
        'Với "fill": chỗ trống viết dạng {{từ}} ngay trong "text" (1–4 chỗ trống), "distractors" là từ gây nhiễu không trùng đáp án.',
        'Với "order": 3–6 bước theo đúng thứ tự. Với "match": 3–5 cặp. Với "sort": 2–3 nhóm, tổng tối đa 8 mục, không trùng nhau.',
        'Với "mcq": 4 phương án không trùng, correctIndex là vị trí đáp án đúng (0-based), phân bố ngẫu nhiên.',
        'Dạng mẫu cho từng loại:',
        schemas,
      ].join('\n'),
    },
    {
      role: 'user',
      content: `Chủ đề: ${topic.name}${topic.description ? ` - ${topic.description}` : ''}${testOutNote}\nĐộ khó: ${DIFFICULTY_LABEL[difficulty]}\nSố câu: ${count}\nDạng câu được dùng: ${types.join(', ')} (trộn đều các dạng).`,
    },
  ];
}

/** AI soạn nháp câu hỏi (status draft) - admin duyệt rồi mới xuất bản cho học viên. */
async function generateDrafts({ topicId, difficulty, types, count, unitId, forTestOut = false, nodeKey = '' } = {}, userId = null) {
  if (!mongoose.Types.ObjectId.isValid(String(topicId || ''))) throw httpError(400, 'Chủ đề không hợp lệ');
  if (!rules.DIFFICULTIES.includes(difficulty)) throw httpError(400, 'Độ khó không hợp lệ');
  const wanted = (Array.isArray(types) ? types : []).filter((type) => rules.TYPES.includes(type));
  const useTypes = wanted.length ? wanted : rules.TYPES;
  const total = Math.min(MAX_COUNT, Math.max(1, Math.floor(Number(count) || 5)));
  const topic = await DailyPracticeTopic.findById(topicId).lean();
  if (!topic) throw httpError(404, 'Không tìm thấy chủ đề');
  const targetUnitId = await resolveQuestionUnit(topic._id, unitId);
  const testOutFlag = Boolean(targetUnitId && forTestOut === true);
  const cleanNodeKey = targetUnitId && !testOutFlag ? String(nodeKey || '').trim().slice(0, 40) : '';
  if (!isAiConfigured()) throw httpError(503, 'Trợ lý AI chưa được cấu hình');

  const profile = getModelProfile('admin_quiz', {
    maxTokens: Math.min(3600, 500 + total * 320),
  });
  let lastErr = null;
  for (const model of profile.models) {
    try {
      const result = await chatCompletion({
        messages: buildMessages(topic, difficulty, useTypes, total, testOutFlag),
        model,
        temperature: profile.temperature,
        maxTokens: profile.maxTokens,
        thinkingBudget: profile.thinkingBudget,
        timeoutMs: profile.timeoutMs,
        responseFormat: 'json',
      });
      const parsed = parseJsonLoose(result?.content);
      const list = Array.isArray(parsed) ? parsed : parsed?.questions;
      if (!Array.isArray(list) || !list.length) {
        lastErr = new Error('empty');
        continue;
      }
      const docs = [];
      let skipped = 0;
      for (const raw of list.slice(0, total)) {
        try {
          const doc = rules.validateQuestion({ ...raw, difficulty });
          if (!useTypes.includes(doc.type)) throw new Error('type');
          docs.push({
            ...doc,
            topicId: topic._id,
            unitId: targetUnitId,
            nodeKey: cleanNodeKey,
            forTestOut: testOutFlag,
            status: 'draft',
            source: 'ai',
            createdBy: mongoose.Types.ObjectId.isValid(String(userId || '')) ? userId : null,
          });
        } catch {
          skipped += 1;
        }
      }
      if (!docs.length) {
        lastErr = new Error('no valid questions');
        continue;
      }
      const created = await DailyPracticeQuestion.insertMany(docs);
      return { created: created.length, skipped, ids: created.map((q) => String(q._id)) };
    } catch (err) {
      lastErr = err;
      logger.warn({ model, err: err.message }, '[DAILY_PRACTICE] AI generate model failed');
    }
  }
  logger.warn({ err: lastErr?.message }, '[DAILY_PRACTICE] AI generate failed');
  throw httpError(502, 'AI chưa tạo được câu hỏi hợp lệ, vui lòng thử lại');
}

function detectLessonQuestionLang(cleanQuestion, safeHistory = []) {
  try {
    const { detectQueryLanguage } = require('./aiSupportService');
    if (typeof detectQueryLanguage === 'function') {
      return detectQueryLanguage(cleanQuestion, safeHistory);
    }
  } catch { /* fallback below */ }
  const VI_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
  if (!cleanQuestion || VI_DIACRITIC_RE.test(cleanQuestion)) return 'vi';
  if (/\b(xin chao|chao ban|la gi|nhu the nao|cach dung|huong dan|bai tap|trac nghiem|hoc vien|phan mem)\b/i.test(cleanQuestion)) return 'vi';
  return /\b(hello|hi|hey|what|how|why|where|when|who|which|can|could|would|should|do|does|did|is|are|was|were|please|help|explain|tell|show|guide|use|using|formula|function|difference|between|example|error|fix|schedule|class|course|lesson|video|exam|quiz|score|in|of|for|to|with|from|about|the|and|or)\b/i.test(cleanQuestion)
    ? 'en'
    : 'vi';
}

/**
 * Trợ lý AI hỏi đáp trong bài học / video: dùng chung hạn mức % AI hằng ngày với DewSkill AI
 * (khóa cứng khi đã dùng hết 100%, trừ % khi trả lời từ memory/cache/AI, hoàn % nếu Gemini lỗi).
 */
async function askLessonAssistant({
  question = '',
  lessonTitle = '',
  unitTitle = '',
  courseTitle = '',
  history = [],
  user = null,
  _quotaAdapter = null,
} = {}) {
  const cleanQuestion = String(question || '').trim().slice(0, 1000);
  if (!cleanQuestion) throw httpError(400, 'Vui lòng nhập câu hỏi');

  const safeHistory = (Array.isArray(history) ? history : [])
    .slice(-4)
    .map((m) => ({
      role: m?.role === 'user' ? 'user' : 'assistant',
      content: String(m?.body || m?.content || '').trim().slice(0, 700),
    }))
    .filter((m) => m.content);

  const lang = detectLessonQuestionLang(cleanQuestion, safeHistory);
  const isEn = lang === 'en';

  const aiXpBillingService = _quotaAdapter ? null : require('./aiXpBillingService');
  // Cơ chế hỏi AI đã chuyển sang dung lượng % + Gói AI Không Giới Hạn (không trừ XP)
  const useXpBilling = false;
  const studentUid = String(user?.id || user?._id || '').trim();
  const aiQuotaMod = _quotaAdapter ? null : require('./aiSupportService');
  const quotaCtx = _quotaAdapter
    ? await _quotaAdapter.open(user)
    : await aiQuotaMod.openSharedAiQuotaContext(user);

  const buildQuotaSnapshot = () => {
    if (useXpBilling && quotaCtx?.xpWallet) {
      return {
        questionQuota: aiXpBillingService.formatXpQuotaView(quotaCtx.xpWallet),
        xpWallet: quotaCtx.xpWallet,
      };
    }
    if (!quotaCtx?.applies) return {};
    if (_quotaAdapter) {
      return {
        questionQuota: _quotaAdapter.peekQuestionQuota(quotaCtx.sessionDoc, quotaCtx.quotaUser),
        imageQuota: _quotaAdapter.peekImageQuota(quotaCtx.sessionDoc, quotaCtx.quotaUser),
      };
    }
    return {
      questionQuota: aiQuotaMod.peekQuestionQuota(quotaCtx.sessionDoc, quotaCtx.quotaUser),
      imageQuota: aiQuotaMod.peekImageQuota(quotaCtx.sessionDoc, quotaCtx.quotaUser),
    };
  };

  const makeQuotaBlockedError = () => {
    if (useXpBilling && quotaCtx?.xpWallet) {
      const w = quotaCtx.xpWallet;
      return aiXpBillingService.buildInsufficientXpError({
        costXp: w.aiQuestionCostXp,
        currentXp: w.xpTotal,
        dailyAllowanceXp: w.dailyAllowanceXp,
        isFreeTier: w.isFreeTier,
        freeLimitReached: Boolean(w.freeLimitReached),
        freeDailyLimit: w.freeDailyLimit,
        wallet: w,
        lang,
      });
    }
    if (_quotaAdapter && typeof _quotaAdapter.buildQuotaError === 'function') {
      return _quotaAdapter.buildQuotaError(quotaCtx.sessionDoc, quotaCtx.quotaUser, lang);
    }
    if (aiQuotaMod && typeof aiQuotaMod.buildAiQuotaError === 'function') {
      return aiQuotaMod.buildAiQuotaError(quotaCtx.sessionDoc, quotaCtx.quotaUser, lang);
    }
    const snap = buildQuotaSnapshot();
    const err = httpError(403, isEn
      ? 'You have used 100% of your AI quota today. Please wait until daily reset to continue.'
      : 'Bạn đã dùng hết 100% hạn mức AI hôm nay. Hạn mức sẽ tự động làm mới vào 00:00.');
    err.code = 'AI_QUESTION_QUOTA';
    if (snap.questionQuota) err.questionQuota = snap.questionQuota;
    if (snap.imageQuota) err.imageQuota = snap.imageQuota;
    return err;
  };

  // Kiểm tra khóa cứng ngay tại 0% / hết XP trước mọi nhánh (bao gồm chào hỏi / memory / cache / Gemini)
  if (useXpBilling && quotaCtx?.xpWallet) {
    if (aiXpBillingService.isWalletBlockedForAi(quotaCtx.xpWallet, { hasImage: false })) {
      throw makeQuotaBlockedError();
    }
  } else if (quotaCtx?.applies) {
    const initialSnap = buildQuotaSnapshot();
    if (initialSnap.questionQuota?.applies && !(Number(initialSnap.questionQuota?.percentLeft) > 0)) {
      throw makeQuotaBlockedError();
    }
  }

  let consumedBudgetBp = 0;
  let chargedXpResult = null;
  const consumeQuotaTurn = async () => {
    if (useXpBilling) {
      chargedXpResult = await aiXpBillingService.chargeStudentAiXp(studentUid, { hasImage: false, lang });
      quotaCtx.xpWallet = chargedXpResult.wallet;
      return buildQuotaSnapshot();
    }
    if (!quotaCtx?.applies) return {};
    const q = _quotaAdapter
      ? await _quotaAdapter.consume(quotaCtx.sessionDoc, quotaCtx.quotaUser, { text: cleanQuestion })
      : await aiQuotaMod.consumeAiBudgetQuota(quotaCtx.sessionDoc, quotaCtx.quotaUser, { text: cleanQuestion });
    if (q?.blocked) {
      throw makeQuotaBlockedError();
    }
    consumedBudgetBp = q?.applies ? (Number(q.consumedBp) || 0) : 0;
    return buildQuotaSnapshot();
  };

  const refundQuotaTurn = async () => {
    if (useXpBilling && chargedXpResult?.charged) {
      try {
        const refunded = await aiXpBillingService.refundStudentAiXp(studentUid, chargedXpResult);
        chargedXpResult = null;
        if (refunded) quotaCtx.xpWallet = refunded;
      } catch { /* ignore refund failure */ }
      return;
    }
    if (!quotaCtx?.applies || !(consumedBudgetBp > 0) || !quotaCtx.sessionDoc) return;
    try {
      if (_quotaAdapter && typeof _quotaAdapter.refund === 'function') {
        await _quotaAdapter.refund(quotaCtx.sessionDoc, consumedBudgetBp);
      } else if (aiQuotaMod && typeof aiQuotaMod.refundAiBudgetQuota === 'function') {
        await aiQuotaMod.refundAiBudgetQuota(quotaCtx.sessionDoc, consumedBudgetBp);
      }
      consumedBudgetBp = 0;
    } catch { /* ignore refund failure */ }
  };

  // 1. Security gate (0 token)
  const securityGate = classifySecurityRisk(cleanQuestion);
  if (securityGate.blocked) {
    return {
      answer: isEn ? GUARD_REPLIES.security.en : GUARD_REPLIES.security.vi,
      model: 'policy-guard',
      source: 'security_guard',
      ...buildQuotaSnapshot(),
    };
  }

  // 2. 3-state Domain Scope filter (0 token for clear out-of-scope / platform-meta)
  const scopeCheck = classifyItDomainScope(cleanQuestion, safeHistory);
  if (scopeCheck.decision === 'OUT_OF_SCOPE') {
    if (scopeCheck.reason === 'platform_meta') {
      return {
        answer: isEn ? GUARD_REPLIES.platformMeta.en : GUARD_REPLIES.platformMeta.vi,
        model: 'scope-guard',
        source: 'scope_guard',
        ...buildQuotaSnapshot(),
      };
    }
    return {
      answer: isEn ? GUARD_REPLIES.outOfScope.en : GUARD_REPLIES.outOfScope.vi,
      model: 'scope-guard',
      source: 'scope_guard',
      ...buildQuotaSnapshot(),
    };
  }

  // 3. Zero-token Office quick memory for standalone short formula/shortcut queries
  const wordCount = cleanQuestion.split(/\s+/).filter(Boolean).length;
  if (safeHistory.length === 0 && wordCount <= 5 && !LESSON_DEICTIC_CONTEXT_RE.test(cleanQuestion)) {
    const matchLocalOfficeMemory = await getQuickMemoryMatcher();
    const memoryHit = typeof matchLocalOfficeMemory === 'function'
      ? matchLocalOfficeMemory(cleanQuestion, lang)
      : null;
    if (memoryHit?.answer) {
      const turnQuota = await consumeQuotaTurn();
      return {
        answer: memoryHit.answer,
        model: 'quick-memory',
        source: 'memory',
        ...turnQuota,
      };
    }
  }

  // 4. Shared cache lookup (keyed by lessonTitle, unitTitle, lang, normalized question) when single-turn
  const normalizedQ = cleanQuestion.toLowerCase().replace(/\s+/g, ' ').trim();
  const canUseCache = safeHistory.length === 0 && normalizedQ.length >= 3;
  const cacheKey = canUseCache
    ? `lesson_ai:v1:${crypto.createHash('sha256').update(`${lang}|${String(lessonTitle || '').trim()}|${String(unitTitle || '').trim()}|${normalizedQ}`).digest('hex').slice(0, 32)}`
    : '';
  if (cacheKey) {
    try {
      const cached = await cache.get(cacheKey);
      if (cached && cached.answer) {
        const turnQuota = await consumeQuotaTurn();
        return {
          answer: cached.answer,
          model: cached.model || 'cache',
          source: 'cache',
          ...turnQuota,
        };
      }
    } catch (cacheErr) {
      if (cacheErr?.code === 'AI_QUESTION_QUOTA') throw cacheErr;
      /* fallback to LLM */
    }
  }

  if (!isAiConfigured()) throw httpError(503, 'Trợ lý AI chưa được cấu hình API key trên máy chủ');

  const systemPrompt = buildAssistantSystemPrompt({
    channel: 'lesson',
    userRole: 'student',
    lang,
    lessonContext: {
      courseTitle,
      unitTitle,
      lessonTitle,
    },
  });

  const messages = [
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: cleanQuestion },
  ];

  const turnQuota = await consumeQuotaTurn();

  const profile = isComplexQuery(cleanQuestion)
    ? getModelProfile('qa_complex', { maxTokens: 1500 })
    : getModelProfile('lesson_assistant', { maxTokens: 1200 });

  let lastErr = null;
  for (let i = 0; i < profile.models.length; i += 1) {
    const model = profile.models[i];
    try {
      const result = await chatCompletion({
        messages,
        model,
        temperature: 0.35,
        maxTokens: profile.maxTokens,
        thinkingBudget: profile.thinkingBudget,
        timeoutMs: i === 0 ? profile.timeoutMs : Math.min(24000, profile.timeoutMs + 4000),
      });
      const answer = String(result?.content || '').trim();
      if (answer) {
        if (cacheKey && answer.length >= 25 && !/(nằm ngoài phạm vi|outside the scope|outside my scope)/i.test(answer)) {
          cache.set(cacheKey, { answer, model }, LESSON_AI_CACHE_TTL_SEC).catch(() => { });
        }
        return { answer, model, source: 'ai', ...turnQuota };
      }
    } catch (err) {
      lastErr = err;
      logger.warn({ model, err: err.message }, '[DAILY_PRACTICE] lesson AI assistant failed');
    }
  }

  await refundQuotaTurn();
  logger.warn({ err: lastErr?.message }, '[DAILY_PRACTICE] lesson AI assistant exhausted fallbacks');
  throw httpError(503, 'Trợ lý AI đang bận hoặc chưa kết nối được, bạn thử lại sau ít giây nhé.');
}

const PLACEMENT_LEVELS = new Set(['beginner', 'some', 'advanced']);

function buildLocalKnowledgeFallback({ score, total, skills, selectedSubjectNames, wrong }) {
  const pct = Math.round((score / Math.max(1, total)) * 100);
  const subjectText = selectedSubjectNames.length ? selectedSubjectNames.join(', ') : 'các môn đã học';
  const sortedStrong = [...skills].sort((a, b) => (b.correct / b.total) - (a.correct / a.total));
  const sortedWeak = [...skills].sort((a, b) => (a.correct / a.total) - (b.correct / b.total));

  let levelLabel = 'Cần ôn tập';
  let summary = `Bạn đạt ${score}/${total} câu (${pct}%) ở bài đánh giá kiến thức ${subjectText}. Hãy dành thêm thời gian ôn lại các phần còn nhầm lẫn để nắm vững kiến thức nhé.`;
  if (pct >= 90) {
    levelLabel = 'Xuất sắc';
    summary = `Rất ấn tượng! Bạn đạt ${score}/${total} câu (${pct}%) và làm chủ vững vàng kiến thức môn ${subjectText}.`;
  } else if (pct >= 75) {
    levelLabel = 'Vững kiến thức';
    summary = `Kết quả tốt! Bạn đạt ${score}/${total} câu (${pct}%) ở môn ${subjectText}, đã nắm chắc phần lớn kiến thức trọng tâm.`;
  } else if (pct >= 55) {
    levelLabel = 'Khá';
    summary = `Bạn đạt ${score}/${total} câu (${pct}%) ở môn ${subjectText}. Nền tảng đã khá ổn, chỉ cần củng cố thêm một số chi tiết nhỏ để đạt mức thành thạo.`;
  }

  const strengths = sortedStrong
    .filter((s) => s.correct / Math.max(1, s.total) >= 0.7)
    .slice(0, 3)
    .map((s) => `Nắm tốt phần ${s.skill} (${s.correct}/${s.total} câu đúng).`);
  if (!strengths.length) {
    strengths.push(`Đã hoàn thành trọn vẹn lộ trình ${subjectText} và sẵn sàng kiểm tra củng cố.`);
  }

  const focus = sortedWeak
    .filter((s) => s.correct < s.total)
    .slice(0, 3)
    .map((s) => `Ôn lại phần ${s.skill} (${s.correct}/${s.total} câu đúng).`);
  if (!focus.length) {
    focus.push('Duy trì luyện tập đều đặn và thử sức ở môn nâng cao tiếp theo.');
  }

  const weakFirst = sortedWeak[0];
  const plan = [
    {
      title: weakFirst && weakFirst.correct < weakFirst.total
        ? `Bước 1: Ôn trọng tâm "${weakFirst.skill}"`
        : 'Bước 1: Hệ thống lại các mẹo thực hành nhanh',
      detail: wrong.length
        ? 'Xem lại giải thích các câu làm sai ngay bên dưới để tránh lặp lỗi.'
        : 'Bạn đã làm đúng toàn bộ, có thể chuyển sang thực hành tình huống nâng cao.',
    },
    {
      title: 'Bước 2: Luyện tập ngắt quãng trong 10 phút',
      detail: 'Làm lại các bài tập thực hành nhanh để ghi nhớ lâu dài.',
    },
    {
      title: 'Bước 3: Chinh phục môn học tiếp theo',
      detail: 'Mở rộng lộ trình sang các kỹ năng nâng cao hơn trên GiaSuTinHoc24h.',
    },
  ];

  return {
    levelLabel,
    summary,
    strengths,
    focus,
    plan,
    recommendedTopic: selectedSubjectNames[0] || weakFirst?.skill || '',
    model: 'local-competency-analyzer',
  };
}

/** AI phân tích kết quả bài đánh giá kiến thức đã học (hoặc kiểm tra đầu vào) và đánh giá năng lực cá nhân hóa. */
async function placementAdvice({
  mode = 'placement',
  selectedSubjects = [],
  score = 0,
  total = 10,
  bySkill = [],
  wrongTopics = [],
  surveyLevel = '',
  topics = [],
} = {}) {
  const isKnowledgeMode = String(mode || '').trim() === 'knowledge_assessment';
  const safeTotal = Math.min(50, Math.max(1, Math.floor(Number(total) || 10)));
  const safeScore = Math.min(safeTotal, Math.max(0, Math.floor(Number(score) || 0)));
  const skills = (Array.isArray(bySkill) ? bySkill : []).slice(0, 8).map((row) => ({
    skill: String(row?.skill || '').trim().slice(0, 80),
    correct: Math.max(0, Math.floor(Number(row?.correct) || 0)),
    total: Math.max(1, Math.floor(Number(row?.total) || 1)),
  })).filter((row) => row.skill);
  const wrong = (Array.isArray(wrongTopics) ? wrongTopics : [])
    .slice(0, 10)
    .map((t) => String(t || '').trim().slice(0, 200))
    .filter(Boolean);
  const topicNames = (Array.isArray(topics) ? topics : [])
    .slice(0, 12)
    .map((t) => String(t || '').trim().slice(0, 80))
    .filter(Boolean);
  const selectedSubjectNames = (Array.isArray(selectedSubjects) ? selectedSubjects : [])
    .slice(0, 8)
    .map((t) => String(t || '').trim().slice(0, 80))
    .filter(Boolean);
  const level = PLACEMENT_LEVELS.has(String(surveyLevel)) ? String(surveyLevel) : '';

  const cachePayload = isKnowledgeMode
    ? { mode: 'knowledge_assessment', selectedSubjectNames, score: safeScore, total: safeTotal, skills, wrong }
    : { score: safeScore, total: safeTotal, skills, wrong, level, topicNames };

  const placementCacheKey = `placement_ai:${isKnowledgeMode ? 'ka1' : 'v1'}:${crypto.createHash('sha256').update(JSON.stringify(cachePayload)).digest('hex').slice(0, 32)}`;

  try {
    const cached = await cache.get(placementCacheKey);
    if (cached && cached.summary) return cached;
  } catch { /* fallback to LLM */ }

  if (!isAiConfigured()) {
    if (isKnowledgeMode) {
      return buildLocalKnowledgeFallback({ score: safeScore, total: safeTotal, skills, selectedSubjectNames, wrong });
    }
    throw httpError(503, 'Trợ lý AI chưa được cấu hình API key trên máy chủ');
  }

  const systemPrompt = isKnowledgeMode
    ? [
      'Bạn là cố vấn học tập GiaSuTinHoc24h AI (trung tâm Thắng Tin Học).',
      'Nhiệm vụ: đánh giá năng lực nắm vững kiến thức của học viên sau khi làm bài Đánh giá kiến thức cho các môn học đã hoàn thành.',
      'Chỉ trả về JSON đúng dạng:',
      '{"levelLabel":"Xuất sắc|Vững kiến thức|Khá|Cần ôn tập","summary":"2 câu nhận xét trực diện về mức độ nắm vững kiến thức đã học và lời động viên","strengths":["..."],"focus":["..."],"plan":[{"title":"Bước 1: ...","detail":"..."}],"recommendedTopic":"tên môn hoặc chặng nên ôn củng cố hoặc học tiếp"}',
      'Quy tắc: tiếng Việt có dấu, xưng "bạn", giọng thân thiện chuyên nghiệp, ngắn gọn, bám sát đúng kết quả điểm và các câu làm sai.',
      'strengths và focus mỗi mảng 1-3 ý ngắn; plan gồm 3 bước ôn tập/nâng cao, mỗi detail tối đa 25 từ.',
      'Không bịa thêm điểm số, không thêm văn bản ngoài JSON.',
    ].join('\n')
    : [
      'Bạn là cố vấn học tập GiaSuTinHoc24h AI (trung tâm Thắng Tin Học).',
      'Nhiệm vụ: phân tích kết quả bài kiểm tra đầu vào Tin học văn phòng và gợi ý lộ trình cá nhân hóa.',
      'Chỉ trả về JSON đúng dạng:',
      '{"levelLabel":"Cơ bản|Trung cấp|Nâng cao","summary":"1-2 câu nhận xét động viên","strengths":["..."],"focus":["..."],"plan":[{"title":"Tuần 1: ...","detail":"..."}],"recommendedTopic":"tên chủ đề nên học trước, ưu tiên chọn đúng 1 tên trong danh sách chủ đề có sẵn"}',
      'Quy tắc: tiếng Việt có dấu, xưng "bạn", giọng thân thiện chuyên nghiệp, ngắn gọn.',
      'strengths và focus mỗi mảng 1-3 ý ngắn; plan gồm 3 bước (3 tuần), mỗi detail tối đa 25 từ.',
      'Không bịa thêm điểm số, không thêm văn bản ngoài JSON.',
    ].join('\n');

  const userContent = isKnowledgeMode
    ? [
      selectedSubjectNames.length ? `Môn đã hoàn thành được kiểm tra: ${selectedSubjectNames.join(', ')}` : '',
      `Kết quả: ${safeScore}/${safeTotal} câu đúng (${Math.round((safeScore / Math.max(1, safeTotal)) * 100)}%)`,
      skills.length ? `Mức độ nắm vững từng phần: ${skills.map((s) => `${s.skill} ${s.correct}/${s.total}`).join('; ')}` : '',
      wrong.length ? `Các câu làm sai cần ôn lại:\n- ${wrong.join('\n- ')}` : 'Làm đúng 100%, không sai câu nào.',
      topicNames.length ? `Các môn đã hoàn thành khác: ${topicNames.join(', ')}` : '',
    ].filter(Boolean).join('\n')
    : [
      `Điểm: ${safeScore}/${safeTotal}`,
      skills.length ? `Theo kỹ năng: ${skills.map((s) => `${s.skill} ${s.correct}/${s.total}`).join('; ')}` : '',
      wrong.length ? `Các câu làm sai:\n- ${wrong.join('\n- ')}` : 'Không sai câu nào.',
      level ? `Học viên tự đánh giá: ${level === 'beginner' ? 'mới bắt đầu' : level === 'some' ? 'biết cơ bản' : 'đã có nền tảng'}` : '',
      topicNames.length ? `Danh sách chủ đề có sẵn: ${topicNames.join(', ')}` : '',
    ].filter(Boolean).join('\n');

  const profile = getModelProfile('placement_advice');
  let lastErr = null;
  for (let i = 0; i < profile.models.length; i += 1) {
    const model = profile.models[i];
    try {
      const result = await chatCompletion({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        model,
        temperature: profile.temperature,
        maxTokens: profile.maxTokens,
        thinkingBudget: profile.thinkingBudget,
        timeoutMs: i === 0 ? profile.timeoutMs : Math.min(22000, profile.timeoutMs + 4000),
        responseFormat: 'json',
      });
      const parsed = parseJsonLoose(result?.content);
      if (!parsed || typeof parsed !== 'object' || !parsed.summary) {
        lastErr = new Error('invalid placement json');
        continue;
      }
      const list = (value, max) => (Array.isArray(value) ? value : [])
        .map((v) => String(v || '').trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, max);
      const out = {
        levelLabel: String(parsed.levelLabel || '').trim().slice(0, 40),
        summary: String(parsed.summary || '').trim().slice(0, 500),
        strengths: list(parsed.strengths, 3),
        focus: list(parsed.focus, 3),
        plan: (Array.isArray(parsed.plan) ? parsed.plan : []).slice(0, 4).map((p) => ({
          title: String(p?.title || '').trim().slice(0, 80),
          detail: String(p?.detail || '').trim().slice(0, 240),
        })).filter((p) => p.title),
        recommendedTopic: String(parsed.recommendedTopic || '').trim().slice(0, 80),
        model,
      };
      cache.set(placementCacheKey, out, PLACEMENT_AI_CACHE_TTL_SEC).catch(() => { });
      return out;
    } catch (err) {
      lastErr = err;
      logger.warn({ model, err: err.message }, '[DAILY_PRACTICE] placement AI failed');
    }
  }
  logger.warn({ err: lastErr?.message }, '[DAILY_PRACTICE] placement AI exhausted fallbacks');
  if (isKnowledgeMode) {
    return buildLocalKnowledgeFallback({ score: safeScore, total: safeTotal, skills, selectedSubjectNames, wrong });
  }
  throw httpError(503, 'AI đang bận, chưa phân tích được kết quả. Bạn thử lại sau ít giây nhé.');
}

module.exports = { generateDrafts, buildMessages, parseJsonLoose, askLessonAssistant, placementAdvice };
