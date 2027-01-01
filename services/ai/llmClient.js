/**
 * OpenAI-compatible / Gemini chat client.
 * Gemini: hỗ trợ nhiều key (GEMINI_API_KEYS) - round-robin + cooldown khi 429.
 */
const axios = require('axios');
const logger = require('../../config/logger');

let GoogleGenAI = null;
try {
  ({ GoogleGenAI } = require('@google/genai'));
} catch {
  GoogleGenAI = null;
}

/** key -> cooldown until (ms epoch) */
const geminiKeyCooldownUntil = new Map();
const geminiClientCache = new Map();
let geminiRrIndex = 0;

function getCachedGoogleGenAI(apiKey, timeoutMs) {
  if (!GoogleGenAI) return null;
  const cacheKey = `${apiKey}:${timeoutMs}`;
  let client = geminiClientCache.get(cacheKey);
  if (!client) {
    if (geminiClientCache.size > 32) geminiClientCache.clear();
    client = new GoogleGenAI({
      apiKey,
      httpOptions: { timeout: timeoutMs },
    });
    geminiClientCache.set(cacheKey, client);
  }
  return client;
}

const KEY_COOLDOWN_MS = Math.max(10_000, Number(process.env.GEMINI_KEY_COOLDOWN_MS) || 60_000);

function parseGeminiKeys() {
  const multi = String(process.env.GEMINI_API_KEYS || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const singles = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ].map((s) => String(s || '').trim()).filter(Boolean);

  const seen = new Set();
  const keys = [];
  for (const k of [...multi, ...singles]) {
    if (seen.has(k)) continue;
    seen.add(k);
    keys.push(k);
  }
  return keys;
}

function isAiConfigured() {
  if (process.env.AI_ENABLED === '0') return false;
  if (parseGeminiKeys().length) return true;
  return Boolean(process.env.AI_API_KEY || process.env.OPENAI_API_KEY);
}

function markGeminiKeyCooldown(apiKey, ms = KEY_COOLDOWN_MS) {
  if (!apiKey) return;
  geminiKeyCooldownUntil.set(apiKey, Date.now() + ms);
  logger.warn(
    { keyHint: `${String(apiKey).slice(0, 6)}…`, cooldownSec: Math.round(ms / 1000) },
    '[AI] gemini key cooldown',
  );
}

function pickGeminiKey() {
  const keys = parseGeminiKeys();
  if (!keys.length) return '';
  const now = Date.now();
  const n = keys.length;

  for (let i = 0; i < n; i += 1) {
    const idx = (geminiRrIndex + i) % n;
    const k = keys[idx];
    if ((geminiKeyCooldownUntil.get(k) || 0) <= now) {
      geminiRrIndex = (idx + 1) % n;
      return k;
    }
  }

  // All cooling - use the one that frees soonest
  let best = keys[0];
  let bestUntil = geminiKeyCooldownUntil.get(best) || 0;
  for (const k of keys) {
    const until = geminiKeyCooldownUntil.get(k) || 0;
    if (until < bestUntil) {
      best = k;
      bestUntil = until;
    }
  }
  geminiRrIndex = (keys.indexOf(best) + 1) % n;
  return best;
}

function getConfig(apiKeyOverride) {
  const geminiKeys = parseGeminiKeys();
  const geminiKey = apiKeyOverride || geminiKeys[0] || '';
  const apiKey = apiKeyOverride
    || process.env.AI_API_KEY
    || process.env.OPENAI_API_KEY
    || geminiKey
    || '';
  const useGeminiDefaults = geminiKeys.length > 0
    && !process.env.AI_BASE_URL
    && !process.env.OPENAI_BASE_URL;
  const defaultBase = useGeminiDefaults
    ? 'https://generativelanguage.googleapis.com/v1beta/openai'
    : 'https://api.openai.com/v1';
  const defaultModel = useGeminiDefaults && !process.env.AI_MODEL && !process.env.OPENAI_MODEL
    ? 'gemini-flash-latest'
    : 'gpt-4o-mini';
  return {
    apiKey,
    baseUrl: (process.env.AI_BASE_URL || process.env.OPENAI_BASE_URL || defaultBase).replace(/\/$/, ''),
    model: process.env.AI_MODEL || process.env.OPENAI_MODEL || defaultModel,
    timeoutMs: Math.max(5000, Number(process.env.AI_TIMEOUT_MS) || 45000),
    geminiKeyCount: geminiKeys.length,
  };
}

function isGeminiProvider(cfg) {
  return parseGeminiKeys().length > 0
    || Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)
    || /generativelanguage\.googleapis\.com/i.test(cfg.baseUrl || '');
}

function isRateLimitError(err) {
  const status = err?.status || err?.response?.status || err?.code;
  if (status === 429) return true;
  const msg = String(
    err?.response?.data?.error?.message
    || err?.message
    || err
    || '',
  );
  return /429|RESOURCE_EXHAUSTED|rate.?limit|quota|too many requests/i.test(msg);
}

/**
 * AIza + AQ. auth keys đều dùng x-goog-api-key.
 * Authorization: Bearer với key AQ. gây 400/401 (OpenAI-compat / native).
 */
function buildGeminiHeaders(apiKey) {
  return { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' };
}

async function chatCompletionGeminiNative(cfg, opts) {
  const model = String(opts.model || cfg.model || 'gemini-flash-latest').replace(/^models\//, '');
  const system = opts.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const userParts = opts.messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
    .join('\n\n');
  const prompt = system ? `${system}\n\n${userParts}` : userParts;

function normalizeGeminiContents(rawMessages, rawImages = []) {
  const images = Array.isArray(rawImages) ? rawImages.filter((i) => i?.data && i?.mimeType) : [];

  const turns = (rawMessages || [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant' || m.role === 'model'))
    .map((m) => ({
      role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
      text: typeof m.content === 'string' ? m.content.trim() : (m.parts?.[0]?.text || ''),
    }))
    .filter((m) => m.text.length > 0);

  const collapsed = [];
  for (const item of turns) {
    const prev = collapsed[collapsed.length - 1];
    if (prev && prev.role === item.role) {
      prev.text = `${prev.text}\n\n${item.text}`;
    } else {
      collapsed.push({ role: item.role, text: item.text });
    }
  }

  while (collapsed.length > 0 && collapsed[0].role !== 'user') {
    collapsed.shift();
  }

  while (collapsed.length > 0 && collapsed[collapsed.length - 1].role !== 'user') {
    collapsed.pop();
  }

  if (collapsed.length === 0) {
    collapsed.push({ role: 'user', text: 'Xin chào' });
  }

  const contents = collapsed.map((c) => ({
    role: c.role,
    parts: [{ text: c.text }],
  }));

  if (images.length) {
    const lastUser = [...contents].reverse().find((c) => c.role === 'user');
    if (lastUser) {
      lastUser.parts = [
        ...images.map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.data } })),
        ...lastUser.parts,
      ];
    } else {
      contents.push({
        role: 'user',
        parts: [
          ...images.map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.data } })),
          { text: 'Hãy xem ảnh này' },
        ],
      });
    }
  }

  return contents;
}

  const effectiveTimeoutMs = Math.max(4000, Number(opts.timeoutMs) || cfg.timeoutMs);

  if (GoogleGenAI) {
    const ai = getCachedGoogleGenAI(cfg.apiKey, effectiveTimeoutMs);
    const config = {
      temperature: opts.temperature ?? 0.4,
      maxOutputTokens: opts.maxTokens ?? 1200,
    };
    if (opts.responseFormat === 'json') config.responseMimeType = 'application/json';
    if (system) config.systemInstruction = system;
    // Only apply thinkingConfig to non-lite thinking-capable Gemini models (lite returns 400 INVALID_ARGUMENT)
    if (typeof opts.thinkingBudget === 'number' && !/lite/i.test(model)) {
      config.thinkingConfig = { thinkingBudget: Math.max(0, Math.floor(opts.thinkingBudget)) };
    }

    const contents = normalizeGeminiContents(opts.messages, opts.images);

    let timeoutHandle = null;
    try {
      const res = await Promise.race([
        ai.models.generateContent({ model, contents, config }),
        new Promise((_, reject) => {
          timeoutHandle = setTimeout(() => {
            const err = new Error('Không gọi được AI. Hãy gửi lại ảnh.');
            err.status = 504;
            reject(err);
          }, effectiveTimeoutMs);
        }),
      ]);
      return { content: res.text || '', model, usage: res.usageMetadata || null };
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const contents = normalizeGeminiContents(opts.messages, opts.images);
  const body = {
    contents,
    generationConfig: {
      temperature: opts.temperature ?? 0.4,
      maxOutputTokens: opts.maxTokens ?? 1200,
    },
  };
  if (typeof opts.thinkingBudget === 'number' && !/lite/i.test(model)) {
    body.generationConfig.thinkingConfig = { thinkingBudget: Math.max(0, Math.floor(opts.thinkingBudget)) };
  }
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (opts.responseFormat === 'json') {
    body.generationConfig.responseMimeType = 'application/json';
  }
  const res = await axios.post(url, body, {
    timeout: effectiveTimeoutMs,
    headers: buildGeminiHeaders(cfg.apiKey),
  });
  const text = res.data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('') || '';
  return { content: text, model, usage: res.data?.usageMetadata || null };
}

function humanizeAiError(raw) {
  const msg = String(raw || '');
  let parsed = null;
  try {
    if (msg.trim().startsWith('{')) parsed = JSON.parse(msg);
    else {
      const m = msg.match(/\{[\s\S]*\}/);
      if (m) parsed = JSON.parse(m[0]);
    }
  } catch { /* ignore */ }
  const inner = parsed?.error?.message || parsed?.message || msg;
  const blob = `${inner} ${msg}`;
  if (/bound service account is deleted or disabled/i.test(blob)) {
    return 'Key Gemini het hieu luc (service account bi xoa/tat). Tao key moi tai aistudio.google.com/apikey roi cap nhat GEMINI_API_KEYS.';
  }
  if (/401|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED|invalid authentication|API key not valid/i.test(blob)) {
    return 'Google chua chap nhan key. Tao key moi (AI Studio) va dam bao Generative Language API dang bat.';
  }
  if (/prepayment credits are depleted|prepay/i.test(blob)) {
    return 'Project Gemini het credit tra truoc (AI Studio Billing). Key moi van dung chung credit project - nap tai ai.studio/projects.';
  }
  if (/fetch failed|ECONNRESET|ETIMEDOUT|UND_ERR|network|socket hang up/i.test(blob)) {
    return 'Không gọi được AI. Hãy gửi lại ảnh.';
  }
  if (/high demand|currently experiencing|UNAVAILABLE|503/i.test(blob)) {
    return 'Model Gemini dang qua tai (503). Thu lai sau vai giay.';
  }
  if (/429|RESOURCE_EXHAUSTED|rate.?limit|quota/i.test(blob)) {
    return 'AI dang qua tai (het han muc). Thu lai sau vai phut hoac them GEMINI_API_KEYS.';
  }
  if (/not found|is not found for API version|NOT_FOUND/i.test(blob)) {
    return 'Model AI khong ton tai. Dat AI_MODEL=gemini-flash-latest trong .env.';
  }
  return String(inner).replace(/\s+/g, ' ').slice(0, 180);
}

async function chatCompletionGeminiWithFailover(opts) {
  const keys = parseGeminiKeys();
  if (!keys.length) {
    const err = new Error('AI chua duoc cau hinh (GEMINI_API_KEY)');
    err.code = 'AI_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }

  const tried = new Set();
  let lastErr = null;
  const maxAttempts = Math.max(keys.length, 2);

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let apiKey = pickGeminiKey();
    if (!apiKey || tried.has(apiKey)) {
      apiKey = keys.find((k) => !tried.has(k));
    }
    if (!apiKey) break;
    tried.add(apiKey);

    try {
      const result = await chatCompletionGeminiNative(getConfig(apiKey), opts);
      if (attempt > 0) {
        logger.info({ attempt: attempt + 1, keys: keys.length }, '[AI] gemini failover ok');
      }
      return result;
    } catch (e) {
      lastErr = e;
      const retryable = isRateLimitError(e)
        || e?.status === 503
        || e?.status === 504
        || /fetch failed|Không gọi được AI|503|qua tai/i.test(String(e?.message || ''));
      if (!retryable || attempt + 1 >= maxAttempts) throw wrapGeminiError(e);
      markGeminiKeyCooldown(apiKey, 5_000);
      logger.warn(
        { attempt: attempt + 1, keys: keys.length },
        '[AI] gemini 429 - try next key',
      );
    }
  }

  throw wrapGeminiError(lastErr || new Error('Gemini rate limited on all keys'));
}

function wrapGeminiError(e) {
  const status = e?.status || e?.response?.status || 502;
  const msg = humanizeAiError(e?.response?.data?.error?.message || e?.message || 'Gemini request failed');
  logger.warn({ status, msg: String(msg).slice(0, 200) }, '[AI] gemini native failed');
  const err = new Error(msg);
  err.status = status >= 400 && status < 600 ? status : 502;
  err.code = isRateLimitError(e) || status === 429 ? 'AI_RATE_LIMITED' : 'AI_PROVIDER_ERROR';
  return err;
}

async function chatCompletion(opts) {
  if (!isAiConfigured()) {
    const err = new Error('AI chua duoc cau hinh (AI_API_KEY / GEMINI_API_KEY)');
    err.code = 'AI_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }
  const cfg = getConfig();

  if (isGeminiProvider(cfg)) {
    return chatCompletionGeminiWithFailover(opts);
  }

  const body = {
    model: cfg.model,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.4,
    max_tokens: opts.maxTokens ?? 1200,
  };
  if (opts.responseFormat === 'json') {
    body.response_format = { type: 'json_object' };
  }

  try {
    const res = await axios.post(cfg.baseUrl + '/chat/completions', body, {
      timeout: cfg.timeoutMs,
      headers: {
        Authorization: 'Bearer ' + cfg.apiKey,
        'Content-Type': 'application/json',
      },
    });
    const choice = res.data?.choices?.[0]?.message?.content || '';
    return {
      content: choice,
      model: res.data?.model || cfg.model,
      usage: res.data?.usage || null,
    };
  } catch (e) {
    const status = e.response?.status || 502;
    const msg = humanizeAiError(e.response?.data?.error?.message || e.message || 'AI request failed');
    logger.warn({ status, msg: String(msg).slice(0, 200) }, '[AI] chatCompletion failed');
    const err = new Error(msg);
    err.status = status >= 400 && status < 600 ? status : 502;
    err.code = 'AI_PROVIDER_ERROR';
    throw err;
  }
}

module.exports = {
  isAiConfigured,
  getConfig,
  isGeminiProvider,
  chatCompletion,
  humanizeAiError,
  parseGeminiKeys,
  pickGeminiKey,
};
