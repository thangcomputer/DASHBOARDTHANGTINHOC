import { buildStageCoachLine, buildStreakCoachLine } from '../../../shared/dailyPractice/mascotCoachLines.mjs';
import { translateIfLoaded } from '../context/LanguageContext';

export const DEW_VOICE_ENABLED_KEY = 'dew_voice_enabled';
export const DEW_VOICE_CHANGED_EVENT = 'dew:voice-enabled-changed';
export const DEW_VOICE_GENDER_KEY = 'dew_voice_gender';
export const DEW_VOICE_GENDER_CHANGED_EVENT = 'dew:voice-gender-changed';
export const DEW_VOICE_REGION_KEY = 'dew_voice_region';
export const DEW_VOICE_REGION_CHANGED_EVENT = 'dew:voice-region-changed';

const TTS_API_VERSION = '8';
const BROWSER_TTS_CACHE_NAME = `dew-mascot-tts-v${TTS_API_VERSION}`;
const BROWSER_TTS_CACHE_PREFIX = 'dew-mascot-tts-v';
const MASCOT_PLAYBACK_RATE = 1.12;
const BLOB_CACHE = new Map();
const INFLIGHT_FETCH = new Map();
const WARMED_SIGNATURES = new Set();
const POSITIVE_GROUPS = ['first_correct', 'correct_normal', 'comeback', 'combo_3', 'combo_5', 'near_finish'];
const WRONG_GROUPS = ['wrong_first', 'wrong_streak'];
let activeAudio = null;
let activeFinishCallback = null;
let prefetchAbortController = null;
let speakSeq = 0;
let voicePrefVersion = 0;
let speakingNow = false;
let legacyCacheCleaned = false;

function resetPrefetchAbortController() {
  try {
    if (prefetchAbortController) {
      prefetchAbortController.abort();
    }
  } catch {
    // ignore AbortController errors
  }
  prefetchAbortController = typeof AbortController === 'function' ? new AbortController() : null;
  return prefetchAbortController;
}

function getPrefetchSignal() {
  if (!prefetchAbortController && typeof AbortController === 'function') {
    prefetchAbortController = new AbortController();
  }
  return prefetchAbortController?.signal || null;
}

function cleanupLegacyBrowserTtsCaches() {
  if (legacyCacheCleaned) return;
  legacyCacheCleaned = true;
  try {
    if (typeof window === 'undefined' || !('caches' in window) || !window.caches?.keys) return;
    void window.caches.keys()
      .then((keys) => Promise.allSettled(
        keys
          .filter((name) => name.startsWith(BROWSER_TTS_CACHE_PREFIX) && name !== BROWSER_TTS_CACHE_NAME)
          .map((name) => window.caches.delete(name)),
      ))
      .catch(() => {});
  } catch {
    // ignore CacheStorage cleanup errors
  }
}

cleanupLegacyBrowserTtsCaches();

// Anti-Repeat Buffer: lưu tối đa 3 câu gần nhất đã đọc trong phiên
const recentLines = [];
const MAX_RECENT_LINES = 3;

export function isMascotSpeaking() {
  return speakingNow;
}

export function resetRecentMascotLines() {
  recentLines.length = 0;
}

function stripVietnameseDiacritics(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function readStoredUserCandidates() {
  const results = [];
  try {
    if (typeof window === 'undefined' || !window.localStorage) return results;
    const keys = ['student_user', 'cms_student_user', 'auth_user', 'user', 'dewskill_user'];
    for (const key of keys) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') results.push(parsed);
      } catch {
        // ignore invalid JSON
      }
    }
  } catch {
    // ignore storage errors
  }
  return results;
}

const GENERIC_PLACEHOLDER_NAMES = new Set([
  'hoc vien',
  'hoc vien mien phi',
  'hoc vien dewskill',
  'hoc vien thang tin hoc',
  'student',
  'free student',
  'user',
  'guest',
  'admin',
  'ban',
  'friend',
]);

const COMMON_VN_SURNAMES = new Set([
  'nguyen', 'tran', 'le', 'pham', 'huynh', 'hoang', 'phan', 'vu', 'vo', 'dang',
  'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'dao', 'dinh', 'trinh', 'doan',
  'lam', 'mai', 'to', 'cao', 'ta', 'truong', 'vuong', 'chu', 'chau', 'phung',
  'tang', 'quach', 'hua', 'thai', 'luu', 'kieu', 'luong', 'tong', 'ha',
]);

const SINGLE_NAME_MIDDLE_MARKERS = new Set([
  'van', 'thi', 'dinh', 'cong', 'duc', 'quoc', 'huu', 'manh', 'tien', 'thanh',
  'trung', 'quang', 'tuan', 'xuan', 'the', 'trong', 'ba', 'ngoc', 'hong', 'kim',
]);

const DOUBLE_GIVEN_ENDINGS = new Set([
  'anh', 'nhi', 'linh', 'trang', 'thu', 'vy', 'my', 'chi', 'an', 'chau',
  'han', 'khang', 'khanh', 'phuc', 'minh', 'kiet', 'khoa', 'long', 'nam',
  'huy', 'phong', 'duy', 'quan', 'tam', 'thao', 'huong', 'quynh', 'phuong',
  'tram', 'giang', 'ha', 'ngoc', 'nhu', 'tien', 'trinh', 'uyen',
]);

function toVietnameseTitleCase(input) {
  return String(input || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLocaleLowerCase('vi-VN');
      return lower.charAt(0).toLocaleUpperCase('vi-VN') + lower.slice(1);
    })
    .join(' ');
}

function extractRawNameFromObject(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const candidates = [
    obj?.fullName,
    obj?.full_name,
    obj?.hoTen,
    obj?.ho_ten,
    obj?.displayName,
    obj?.display_name,
    obj?.studentName,
    obj?.ten,
    obj?.name,
    obj?.profile?.fullName,
    obj?.profile?.full_name,
    obj?.profile?.hoTen,
    obj?.profile?.ho_ten,
    obj?.profile?.displayName,
    obj?.profile?.name,
    obj?.student?.fullName,
    obj?.student?.hoTen,
    obj?.student?.name,
    obj?.user?.fullName,
    obj?.user?.hoTen,
    obj?.user?.name,
  ];
  for (const raw of candidates) {
    const cleaned = String(raw || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    if (cleaned.includes('@')) continue;
    if (/^[\d\s+\-()._]+$/.test(cleaned)) continue;
    const normalized = stripVietnameseDiacritics(cleaned).toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
    if (!normalized || GENERIC_PLACEHOLDER_NAMES.has(normalized)) continue;
    return cleaned;
  }
  return '';
}

function extractPreferredGivenName(rawName) {
  const tokens = String(rawName || '')
    .split(/\s+/)
    .map((part) => part.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
    .filter((part) => /\p{L}/u.test(part) && !/^\d+$/.test(part));

  if (!tokens.length) return '';
  if (tokens.length === 1) return toVietnameseTitleCase(tokens[0]);

  const last = tokens[tokens.length - 1];
  const prev = tokens[tokens.length - 2];
  const lastAscii = stripVietnameseDiacritics(last).toLowerCase();
  const prevAscii = stripVietnameseDiacritics(prev).toLowerCase();

  if (tokens.length === 2) {
    // VD: "Minh Anh" -> giữ "Minh Anh"; "Nguyễn Thắng" -> "Thắng"
    if (!COMMON_VN_SURNAMES.has(prevAscii) && DOUBLE_GIVEN_ENDINGS.has(lastAscii)) {
      return toVietnameseTitleCase(`${prev} ${last}`);
    }
    return toVietnameseTitleCase(last);
  }

  // 3+ từ: VD "Nguyễn Văn Thắng" -> "Thắng"; "Trần Minh Anh" -> "Minh Anh"
  if (
    !SINGLE_NAME_MIDDLE_MARKERS.has(prevAscii)
    && !COMMON_VN_SURNAMES.has(prevAscii)
    && DOUBLE_GIVEN_ENDINGS.has(lastAscii)
  ) {
    return toVietnameseTitleCase(`${prev} ${last}`);
  }
  return toVietnameseTitleCase(last);
}

export function hasRealLearnerName(user) {
  const objectsToCheck = [];
  if (user && typeof user === 'object') objectsToCheck.push(user);
  objectsToCheck.push(...readStoredUserCandidates());
  for (const obj of objectsToCheck) {
    const raw = extractRawNameFromObject(obj);
    if (raw && extractPreferredGivenName(raw)) return true;
  }
  return false;
}

export function isDewVoiceEnabled() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    return window.localStorage.getItem(DEW_VOICE_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function getDewVoiceGender() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'female';
    return window.localStorage.getItem(DEW_VOICE_GENDER_KEY) === 'male' ? 'male' : 'female';
  } catch {
    return 'female';
  }
}

export function getDewVoiceRegion() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'nam';
    return window.localStorage.getItem(DEW_VOICE_REGION_KEY) === 'bac' ? 'bac' : 'nam';
  } catch {
    return 'nam';
  }
}

export function cancelMascotSpeech() {
  speakSeq += 1;
  speakingNow = false;
  const prevFinish = activeFinishCallback;
  activeFinishCallback = null;
  try {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio = null;
    }
  } catch {
    // ignore audio stop errors
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore unsupported environments
  }
  try {
    prevFinish?.();
  } catch {
    // ignore listener errors
  }
}

export function setDewVoiceEnabled(enabled) {
  const next = Boolean(enabled);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DEW_VOICE_ENABLED_KEY, next ? 'true' : 'false');
    }
  } catch {
    // ignore storage errors
  }
  if (!next) {
    resetPrefetchAbortController();
    cancelMascotSpeech();
  }
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEW_VOICE_CHANGED_EVENT, { detail: { enabled: next } }));
    }
  } catch {
    // ignore event errors
  }
  return next;
}

export function toggleDewVoiceEnabled() {
  return setDewVoiceEnabled(!isDewVoiceEnabled());
}

export function setDewVoiceGender(gender) {
  const next = gender === 'male' ? 'male' : 'female';
  voicePrefVersion += 1;
  resetPrefetchAbortController();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DEW_VOICE_GENDER_KEY, next);
    }
  } catch {
    // ignore storage errors
  }
  cancelMascotSpeech();
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEW_VOICE_GENDER_CHANGED_EVENT, { detail: { gender: next } }));
    }
  } catch {
    // ignore event errors
  }
  return next;
}

export function toggleDewVoiceGender() {
  return setDewVoiceGender(getDewVoiceGender() === 'male' ? 'female' : 'male');
}

export function setDewVoiceRegion(region) {
  const next = region === 'bac' ? 'bac' : 'nam';
  voicePrefVersion += 1;
  resetPrefetchAbortController();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DEW_VOICE_REGION_KEY, next);
    }
  } catch {
    // ignore storage errors
  }
  cancelMascotSpeech();
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEW_VOICE_REGION_CHANGED_EVENT, { detail: { region: next } }));
    }
  } catch {
    // ignore event errors
  }
  return next;
}

export function toggleDewVoiceRegion() {
  return setDewVoiceRegion(getDewVoiceRegion() === 'bac' ? 'nam' : 'bac');
}

/**
 * Tách tên gọi thật của học viên từ mọi nguồn user/profile/localStorage (tuyệt đối không đọc SĐT / email).
 * - VD: "Nguyễn Văn Thắng" -> "bạn Thắng" (vi) | "Thang" (en)
 * - VD: "Trần Minh Anh" -> "bạn Minh Anh" (vi) | "Minh Anh" (en)
 * - VD: "0935758111" / "abc@gmail.com" / "" -> "bạn" (vi) | "friend" (en)
 */
export function getLearnerCallName(user, lang = 'vi') {
  const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const fallback = normalizedLang === 'en' ? 'friend' : 'bạn';

  const objectsToCheck = [];
  if (user && typeof user === 'object') objectsToCheck.push(user);
  objectsToCheck.push(...readStoredUserCandidates());

  let rawName = '';
  for (const obj of objectsToCheck) {
    rawName = extractRawNameFromObject(obj);
    if (rawName) break;
  }

  if (!rawName) return fallback;

  const givenName = extractPreferredGivenName(rawName);
  if (!givenName || /^\d+$/.test(givenName)) return fallback;

  if (normalizedLang === 'en') {
    const asciiName = stripVietnameseDiacritics(givenName)
      .replace(/[^a-zA-Z\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return asciiName || fallback;
  }

  return `bạn ${givenName}`;
}

export const CONTEXTUAL_FEEDBACK_LINES = {
  first_correct: {
    vi: [
      'Mở màn suôn sẻ rồi {callName} ơi!',
      'Câu đầu chuẩn luôn, khởi động quá tốt {callName}!',
      'Bắt nhịp rất nhanh đó {callName}!',
    ],
    en: [
      'Great start, {callName}!',
      'Off to a smooth start, {callName}!',
      'Nice warm-up, {callName}!',
    ],
  },
  correct_normal: {
    vi: [
      'Chính xác rồi {callName} ơi!',
      'Chuẩn không cần chỉnh!',
      'Quá mượt luôn {callName}!',
      'Tuyệt vời, đúng ý luôn!',
    ],
    en: [
      'Spot on, {callName}!',
      'Nailed it!',
      'Clean answer, {callName}!',
      'Right on target!',
    ],
  },
  comeback: {
    vi: [
      'Lấy lại phong độ ngay, hay lắm {callName}!',
      'Sửa sai quá nhanh, chuẩn rồi {callName}!',
      'Đứng dậy rất nhanh luôn {callName}!',
    ],
    en: [
      'Great comeback, {callName}!',
      'Back on track right away!',
      'Way to bounce back, {callName}!',
    ],
  },
  combo_3: {
    vi: [
      '{CallName} càng ngày càng tiến bộ rồi đó!',
      'Vào guồng rồi nhé {callName}, giữ phong độ nha!',
      'Chuỗi đúng liên tiếp, {callName} học nhanh thật!',
    ],
    en: [
      "You're improving every day, {callName}!",
      'On a roll now, {callName}!',
      'What a solid streak, {callName}!',
    ],
  },
  combo_5: {
    vi: [
      'Không thể cản nổi luôn {callName} ơi!',
      'Xuất sắc tuyệt đối, {callName} làm chủ phần này rồi!',
      'Phong độ đỉnh cao luôn {callName}!',
    ],
    en: [
      'Unstoppable, {callName}!',
      "You've mastered this part, {callName}!",
      'On fire today, {callName}!',
    ],
  },
  near_finish: {
    vi: [
      'Sắp về đích rồi {callName} ơi, cố lên!',
      'Còn chút xíu nữa thôi là xong bài rồi {callName}!',
    ],
    en: [
      'Almost at the finish line, {callName}!',
      'Just a step away from finishing, {callName}!',
    ],
  },
  wrong_first: {
    vi: [
      'Gần đúng rồi {callName} ơi, xem mẹo nhớ nhé!',
      'Không sao đâu {callName}, sai một lần để nhớ lâu hơn!',
      'Chút xíu nữa thôi {callName}, xem đáp án chuẩn nha!',
    ],
    en: [
      'Almost there, {callName}! Check the quick tip!',
      'No worries, {callName}, mistakes help it stick!',
      "So close, {callName}! Let's check the right answer.",
    ],
  },
  wrong_streak: {
    vi: [
      'Bình tĩnh đọc kỹ từng từ nhé {callName}, mình làm được mà!',
      'Cứ từ từ thôi {callName}, bấm Giải thích để xem mẹo nha!',
      'Chậm lại một nhịp nhé {callName}, câu sau lấy lại điểm nào!',
    ],
    en: [
      'Take a breath and read carefully, {callName}!',
      'No rush, {callName}, tap Explain for a quick hint!',
      "Slow down a bit, {callName}, you've got the next one!",
    ],
  },
};

const LEGACY_TYPE_MAP = {
  correct: 'correct_normal',
  combo: 'combo_3',
  wrong: 'wrong_first',
};

function formatTemplate(template, user, normalizedLang) {
  const callName = getLearnerCallName(user, normalizedLang);
  const capCallName = callName ? callName.charAt(0).toUpperCase() + callName.slice(1) : callName;
  return String(template || '')
    .replace(/\{CallName\}/g, capCallName)
    .replace(/\{callName\}/g, callName);
}

function recordRecentLine(line) {
  if (!line) return;
  recentLines.push(line);
  while (recentLines.length > MAX_RECENT_LINES) {
    recentLines.shift();
  }
}

export function resolveMascotContextGroup({
  isCorrect,
  comboCount = 0,
  prevWasWrong = false,
  wrongStreak = 0,
  questionIndex = 0,
  totalQuestions = 1,
}) {
  if (isCorrect) {
    if (totalQuestions > 2 && questionIndex >= totalQuestions - 2 && comboCount < 5) {
      return 'near_finish';
    }
    if (comboCount >= 5) return 'combo_5';
    if (comboCount >= 3) return 'combo_3';
    if (prevWasWrong) return 'comeback';
    if (questionIndex === 0) return 'first_correct';
    return 'correct_normal';
  }
  if (wrongStreak >= 2) return 'wrong_streak';
  return 'wrong_first';
}

/**
 * Chọn câu thoại theo 8 nhóm hoàn cảnh thực tế kiểu Duolingo + chống lặp 3 câu gần nhất.
 */
export function pickContextualMascotLine({
  isCorrect,
  comboCount = 0,
  prevWasWrong = false,
  wrongStreak = 0,
  questionIndex = 0,
  totalQuestions = 1,
  user = null,
  lang = 'vi',
}) {
  const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const group = resolveMascotContextGroup({
    isCorrect,
    comboCount,
    prevWasWrong,
    wrongStreak,
    questionIndex,
    totalQuestions,
  });

  const bucket = CONTEXTUAL_FEEDBACK_LINES[group] || CONTEXTUAL_FEEDBACK_LINES.correct_normal;
  const templates = bucket[normalizedLang] || bucket.vi;
  const candidates = templates.map((tpl) => formatTemplate(tpl, user, normalizedLang));

  // Lọc bỏ các câu nằm trong 3 câu gần nhất
  let pool = candidates.filter((line) => !recentLines.includes(line));

  // Nếu tất cả đều trùng mới lấy lại (khác với câu gần nhất)
  if (!pool.length) {
    const lastSpoken = recentLines[recentLines.length - 1];
    const diffFromLast = candidates.filter((line) => line !== lastSpoken);
    pool = diffFromLast.length ? diffFromLast : candidates;
  }

  // Ưu tiên TUYỆT ĐỐI câu đã có sẵn trong BLOB_CACHE để bấm là nói tức thì 0ms
  const gender = getDewVoiceGender();
  const region = getDewVoiceRegion();
  const isCached = (line) => BLOB_CACHE.has(`${TTS_API_VERSION}:${normalizedLang}:${region}:${gender}:${line}`);
  const lastSpoken = recentLines[recentLines.length - 1];

  const cachedPool = pool.filter(isCached);
  let chosen = '';
  if (cachedPool.length) {
    chosen = cachedPool[Math.floor(Math.random() * cachedPool.length)];
  } else {
    const anyTargetCached = candidates.filter((line) => line !== lastSpoken && isCached(line));
    if (anyTargetCached.length) {
      chosen = anyTargetCached[Math.floor(Math.random() * anyTargetCached.length)];
    } else {
      const fallbackGroups = isCorrect ? POSITIVE_GROUPS : WRONG_GROUPS;
      const sentimentCached = [];
      for (const g of fallbackGroups) {
        const tpls = CONTEXTUAL_FEEDBACK_LINES[g]?.[normalizedLang] || CONTEXTUAL_FEEDBACK_LINES[g]?.vi || [];
        for (const tpl of tpls) {
          const line = formatTemplate(tpl, user, normalizedLang);
          if (isCached(line) && !recentLines.includes(line)) {
            sentimentCached.push(line);
          }
        }
      }
      if (sentimentCached.length) {
        chosen = sentimentCached[Math.floor(Math.random() * sentimentCached.length)];
        if (candidates[0]) {
          void fetchTtsBlobUrl(candidates[0], normalizedLang, gender, region, {
            priority: 'low',
            signal: getPrefetchSignal(),
          }).catch(() => {});
        }
      } else {
        chosen = pool[Math.floor(Math.random() * pool.length)] || candidates[0];
      }
    }
  }

  recordRecentLine(chosen);
  return chosen;
}

export function getMascotFeedbackLine(type, user, lang = 'vi', seedIndex = null) {
  const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const resolvedGroup = LEGACY_TYPE_MAP[type] || type;
  const bucket = CONTEXTUAL_FEEDBACK_LINES[resolvedGroup] || CONTEXTUAL_FEEDBACK_LINES.correct_normal;
  const templates = bucket[normalizedLang] || bucket.vi;

  if (Number.isInteger(seedIndex)) {
    const idx = Math.abs(seedIndex) % templates.length;
    return formatTemplate(templates[idx] || templates[0], user, normalizedLang);
  }

  const formatted = templates.map((tpl) => formatTemplate(tpl, user, normalizedLang));
  return formatted[Math.floor(Math.random() * formatted.length)] || formatted[0];
}

function buildTtsUrl(text, lang, gender, region = getDewVoiceRegion()) {
  const params = new URLSearchParams({ text, lang, gender, region, v: TTS_API_VERSION });
  return `/api/tts/mascot?${params.toString()}`;
}

function buildNetworkTtsUrl(text, lang, gender, region = getDewVoiceRegion(), priority = 'high') {
  const resolvedPriority = priority === 'low' ? 'low' : 'high';
  const params = new URLSearchParams({
    text,
    lang,
    gender,
    region,
    v: TTS_API_VERSION,
    priority: resolvedPriority,
  });
  return `/api/tts/mascot?${params.toString()}`;
}

async function readBlobUrlFromCacheStorage(cache, cacheUrl, cacheKey) {
  const existing = BLOB_CACHE.get(cacheKey);
  if (existing) return existing;
  if (!cache) return null;
  try {
    const hit = await cache.match(cacheUrl);
    if (!hit) return null;
    const blob = await hit.blob();
    if (blob && blob.size > 44) {
      const objUrl = URL.createObjectURL(blob);
      BLOB_CACHE.set(cacheKey, objUrl);
      return objUrl;
    }
  } catch {
    // ignore CacheStorage read errors
  }
  return null;
}

async function hydrateCacheStorageLines(lines, lang, gender, region) {
  if (!Array.isArray(lines) || !lines.length) return;
  if (typeof window === 'undefined' || !('caches' in window) || !window.caches) return;
  try {
    const cache = await window.caches.open(BROWSER_TTS_CACHE_NAME);
    const missingLines = lines.filter((line) => line && !BLOB_CACHE.has(`${TTS_API_VERSION}:${lang}:${region}:${gender}:${line}`));
    if (!missingLines.length) return;
    await Promise.allSettled(
      missingLines.map((line) => {
        const cacheKey = `${TTS_API_VERSION}:${lang}:${region}:${gender}:${line}`;
        const cacheUrl = buildTtsUrl(line, lang, gender, region);
        return readBlobUrlFromCacheStorage(cache, cacheUrl, cacheKey);
      }),
    );
  } catch {
    // ignore CacheStorage open errors
  }
}

async function fetchTtsBlobUrl(
  text,
  lang,
  gender,
  region = getDewVoiceRegion(),
  { priority = 'high', signal = null } = {},
) {
  const cacheKey = `${TTS_API_VERSION}:${lang}:${region}:${gender}:${text}`;
  const cached = BLOB_CACHE.get(cacheKey);
  if (cached) return cached;

  const resolvedPriority = priority === 'low' ? 'low' : 'high';
  const existing = INFLIGHT_FETCH.get(cacheKey);
  if (existing) {
    if (resolvedPriority === 'high' && existing.priority === 'low') {
      try {
        return await existing.promise;
      } catch {
        // Nếu prefetch nền vừa bị abort, gọi ngay lượt priority=high thay vì bỏ dở
      }
    } else {
      return existing.promise;
    }
  }

  const cacheUrl = buildTtsUrl(text, lang, gender, region);
  const netUrl = buildNetworkTtsUrl(text, lang, gender, region, resolvedPriority);
  const fetchInit = resolvedPriority === 'low' && signal ? { signal } : undefined;

  let entryRef = null;
  const pending = (async () => {
    try {
      if (typeof window !== 'undefined' && 'caches' in window && window.caches) {
        const cache = await window.caches.open(BROWSER_TTS_CACHE_NAME);
        const hitUrl = await readBlobUrlFromCacheStorage(cache, cacheUrl, cacheKey);
        if (hitUrl) return hitUrl;
      }
    } catch {
      // ignore CacheStorage read errors
    }

    const res = await fetch(netUrl, fetchInit);
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const engine = String(res.headers.get('X-TTS-Engine') || '').toLowerCase();
    const contentType = String(res.headers.get('Content-Type') || '').toLowerCase();
    const resRegion = String(res.headers.get('X-TTS-Region') || '').toLowerCase();
    const resGender = String(res.headers.get('X-TTS-Gender') || '').toLowerCase();
    const isFallback = engine === 'fallback' || contentType.includes('audio/mpeg');
    // Tiếng Việt tuyệt đối không phát/cache audio fallback hay lệch vùng miền/giới tính
    if (lang === 'vi' && (isFallback || (resRegion && resRegion !== region) || (resGender && resGender !== gender))) {
      throw new Error('Mismatched TTS voice/region');
    }
    if (!isFallback) {
      try {
        if (typeof window !== 'undefined' && 'caches' in window && window.caches) {
          const cache = await window.caches.open(BROWSER_TTS_CACHE_NAME);
          void cache.put(cacheUrl, res.clone());
        }
      } catch {
        // ignore CacheStorage write errors
      }
    }
    const blob = await res.blob();
    if (!blob || !blob.size) throw new Error('Empty TTS audio');
    const objUrl = URL.createObjectURL(blob);
    if (!isFallback) {
      BLOB_CACHE.set(cacheKey, objUrl);
    }
    return objUrl;
  })().finally(() => {
    if (INFLIGHT_FETCH.get(cacheKey) === entryRef) {
      INFLIGHT_FETCH.delete(cacheKey);
    }
  });
  entryRef = { promise: pending, priority: resolvedPriority };
  INFLIGHT_FETCH.set(cacheKey, entryRef);
  return pending;
}

function pickPreferredBrowserVoice(voices, lang) {
  if (!Array.isArray(voices) || !voices.length) return null;
  const preferredNames = lang === 'en'
    ? ['google us english', 'samantha', 'jenny']
    : ['google tiếng việt', 'microsoft hoaimy', 'hoaimy', 'namminh', 'linh'];

  for (const nameHint of preferredNames) {
    const match = voices.find((v) => String(v?.name || '').toLowerCase().includes(nameHint));
    if (match) return match;
  }

  const langPrefix = lang === 'en' ? 'en-us' : 'vi';
  const exactLang = voices.find((v) => String(v?.lang || '').toLowerCase().startsWith(langPrefix));
  if (exactLang) return exactLang;

  return null;
}

function speakWithBrowserFallback(text, normalizedLang, onDone) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
      onDone?.();
      return false;
    }
    if (typeof window.SpeechSynthesisUtterance !== 'function') {
      onDone?.();
      return false;
    }

    const voices = window.speechSynthesis.getVoices?.() || [];
    const chosenVoice = pickPreferredBrowserVoice(voices, normalizedLang);
    if (normalizedLang === 'vi' && !chosenVoice) {
      onDone?.();
      return false;
    }

    window.speechSynthesis.cancel();
    const utter = new window.SpeechSynthesisUtterance(text);
    utter.lang = normalizedLang === 'en' ? 'en-US' : 'vi-VN';
    utter.rate = normalizedLang === 'en' ? 0.98 : 1.0;
    utter.pitch = normalizedLang === 'en' ? 1.04 : 1.06;
    if (chosenVoice) utter.voice = chosenVoice;
    utter.onend = () => onDone?.();
    utter.onerror = () => onDone?.();

    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    onDone?.();
    return false;
  }
}

/**
 * Phát giọng đọc chuẩn (Miền Nam / Miền Bắc · Nữ / Nam) qua Backend Neural TTS (/api/tts/mascot),
 * có cache Blob URL phát tức thì và callback onEnd khi đọc xong.
 */
export function speakMascot(text, { lang = 'vi', gender = null, region = null, force = false, onEnd = null } = {}) {
  try {
    const cleanText = String(text || '').trim();
    if (!cleanText || (!force && !isDewVoiceEnabled()) || typeof window === 'undefined') {
      onEnd?.();
      return false;
    }

    const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender = gender === 'male' || gender === 'female' ? gender : getDewVoiceGender();
    const resolvedRegion = region === 'bac' || region === 'nam' ? region : getDewVoiceRegion();

    cancelMascotSpeech();
    const currentSeq = speakSeq;
    const expectedPrefVersion = voicePrefVersion;
    speakingNow = true;

    let finished = false;
    let safetyTimer = window.setTimeout(() => {
      if (!finished) finish();
    }, 12000);

    const scheduleSafetyTimeout = (ms) => {
      window.clearTimeout(safetyTimer);
      safetyTimer = window.setTimeout(() => {
        if (!finished) finish();
      }, ms);
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safetyTimer);
      if (activeFinishCallback === finish) {
        activeFinishCallback = null;
      }
      if (currentSeq === speakSeq) {
        speakingNow = false;
      }
      onEnd?.();
    };
    activeFinishCallback = finish;

    const isSelectionStillValid = () => (
      currentSeq === speakSeq
      && expectedPrefVersion === voicePrefVersion
      && (gender != null || getDewVoiceGender() === resolvedGender)
      && (region != null || getDewVoiceRegion() === resolvedRegion)
    );

    const playBlobUrl = (blobUrl) => {
      if (!isSelectionStillValid()) {
        finish();
        return;
      }
      const audio = new window.Audio(blobUrl);
      try {
        audio.preservesPitch = true;
        audio.playbackRate = MASCOT_PLAYBACK_RATE;
      } catch {
        // ignore unsupported rate properties
      }
      activeAudio = audio;
      audio.onloadedmetadata = () => {
        if (finished || !isSelectionStillValid()) return;
        const dur = Number(audio.duration);
        if (Number.isFinite(dur) && dur > 0) {
          const playMs = Math.ceil((dur / MASCOT_PLAYBACK_RATE) * 1000) + 1200;
          scheduleSafetyTimeout(Math.max(2500, Math.min(14000, playMs)));
        }
      };
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        finish();
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        finish();
      };
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Tuyệt đối không rơi sang giọng hệ thống (thường là Nữ miền Bắc) cho tiếng Việt
          if (isSelectionStillValid() && normalizedLang === 'en') {
            speakWithBrowserFallback(cleanText, normalizedLang, finish);
          } else {
            finish();
          }
        });
      }
    };

    const syncCacheKey = `${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${cleanText}`;
    const instantBlobUrl = BLOB_CACHE.get(syncCacheKey);
    if (instantBlobUrl) {
      playBlobUrl(instantBlobUrl);
      return true;
    }

    void fetchTtsBlobUrl(cleanText, normalizedLang, resolvedGender, resolvedRegion, { priority: 'high' })
      .then(playBlobUrl)
      .catch(() => {
        // Tuyệt đối không rơi sang giọng hệ thống cho tiếng Việt để tránh lẫn vùng miền/giới tính
        if (isSelectionStillValid() && normalizedLang === 'en') {
          speakWithBrowserFallback(cleanText, normalizedLang, finish);
        } else {
          finish();
        }
      });

    return true;
  } catch {
    speakingNow = false;
    onEnd?.();
    return false;
  }
}

export function prefetchMascotLine(
  text,
  { lang = 'vi', gender = null, region = null, priority = 'high' } = {},
) {
  try {
    const cleanText = String(text || '').trim();
    if (!cleanText || typeof window === 'undefined' || !isDewVoiceEnabled()) return;
    const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender = gender === 'male' || gender === 'female' ? gender : getDewVoiceGender();
    const resolvedRegion = region === 'bac' || region === 'nam' ? region : getDewVoiceRegion();
    const signal = priority === 'low' ? getPrefetchSignal() : null;
    void fetchTtsBlobUrl(cleanText, normalizedLang, resolvedGender, resolvedRegion, {
      priority,
      signal,
    }).catch(() => {});
  } catch {
    // ignore single-line prefetch errors
  }
}

let pendingVoicePrefetchTimer = null;

/**
 * Nạp tức thì CacheStorage + tải trước theo 2 luồng ưu tiên các câu thoại thường gặp
 * sau khi giao diện chính ổn định để không chặn tải trang đầu tiên.
 */
export function prefetchMascotVoices(user, lang = 'vi', gender = null, region = null) {
  try {
    if (typeof window === 'undefined' || !isDewVoiceEnabled()) return;
    const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender = gender === 'male' || gender === 'female' ? gender : getDewVoiceGender();
    const resolvedRegion = region === 'bac' || region === 'nam' ? region : getDewVoiceRegion();
    const prefVer = voicePrefVersion;
    const callName = getLearnerCallName(user, normalizedLang);
    const sig = `${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${callName}`;

    const priorityTargets = [
      ['first_correct', 0],
      ['wrong_first', 0],
      ['correct_normal', 0],
      ['combo_3', 0],
      ['near_finish', 0],
      ['wrong_streak', 0],
      ['correct_normal', 1],
      ['wrong_first', 1],
      ['comeback', 0],
      ['combo_5', 0],
    ];

    const seen = new Set();
    const orderedLines = [];
    for (const [group, idx] of priorityTargets) {
      const line = getMascotFeedbackLine(group, user, normalizedLang, idx);
      if (line && !seen.has(line)) {
        seen.add(line);
        orderedLines.push(line);
      }
    }

    const signal = getPrefetchSignal();
    const alreadyWarmed = WARMED_SIGNATURES.has(sig);

    const runWarmup = async () => {
      if (prefVer !== voicePrefVersion || !isDewVoiceEnabled() || signal?.aborted) return;
      await hydrateCacheStorageLines(orderedLines, normalizedLang, resolvedGender, resolvedRegion);
      if (alreadyWarmed || prefVer !== voicePrefVersion || !isDewVoiceEnabled() || signal?.aborted) {
        return;
      }

      const missingLines = orderedLines
        .filter((line) => !BLOB_CACHE.has(`${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${line}`))
        .slice(0, 6);

      if (!missingLines.length) {
        WARMED_SIGNATURES.add(sig);
        return;
      }

      for (let i = 0; i < missingLines.length; i += 2) {
        if (prefVer !== voicePrefVersion || !isDewVoiceEnabled() || signal?.aborted) return;
        const batch = missingLines.slice(i, i + 2);
        await Promise.allSettled(
          batch.map((line) => fetchTtsBlobUrl(line, normalizedLang, resolvedGender, resolvedRegion, {
            priority: 'low',
            signal,
          })),
        );
        if (prefVer !== voicePrefVersion || !isDewVoiceEnabled() || signal?.aborted) return;
        if (i + 2 < missingLines.length) {
          await new Promise((r) => window.setTimeout(r, 120));
        }
      }

      if (prefVer === voicePrefVersion && isDewVoiceEnabled() && !signal?.aborted) {
        WARMED_SIGNATURES.add(sig);
      }
    };

    if (pendingVoicePrefetchTimer) {
      window.clearTimeout(pendingVoicePrefetchTimer);
      pendingVoicePrefetchTimer = null;
    }
    pendingVoicePrefetchTimer = window.setTimeout(() => {
      pendingVoicePrefetchTimer = null;
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => { void runWarmup(); }, { timeout: 1500 });
      } else {
        void runWarmup();
      }
    }, 2200);
  } catch {
    // ignore prefetch errors
  }
}

/**
 * Dự đoán và tải trước song song 2 câu thoại (1 Đúng / 1 Sai) trong lúc học viên đang đọc đề -> bấm đáp án phát 0ms.
 */
export function prefetchNextMascotVoices({
  comboCount = 0,
  prevWasWrong = false,
  wrongStreak = 0,
  questionIndex = 0,
  totalQuestions = 1,
  user = null,
  lang = 'vi',
  gender = null,
  region = null,
}) {
  try {
    if (typeof window === 'undefined' || !isDewVoiceEnabled()) return;
    const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender = gender === 'male' || gender === 'female' ? gender : getDewVoiceGender();
    const resolvedRegion = region === 'bac' || region === 'nam' ? region : getDewVoiceRegion();
    const prefVer = voicePrefVersion;
    const signal = getPrefetchSignal();

    const nextRightGroup = resolveMascotContextGroup({
      isCorrect: true,
      comboCount: comboCount + 1,
      prevWasWrong,
      wrongStreak: 0,
      questionIndex,
      totalQuestions,
    });
    const nextWrongGroup = resolveMascotContextGroup({
      isCorrect: false,
      comboCount: 0,
      prevWasWrong,
      wrongStreak: wrongStreak + 1,
      questionIndex,
      totalQuestions,
    });

    const allCandidates = [];
    const primaryLines = [];
    for (const group of [nextRightGroup, nextWrongGroup]) {
      const templates = CONTEXTUAL_FEEDBACK_LINES[group]?.[normalizedLang] || CONTEXTUAL_FEEDBACK_LINES[group]?.vi || [];
      if (templates[0]) {
        const firstLine = formatTemplate(templates[0], user, normalizedLang);
        if (firstLine && !primaryLines.includes(firstLine)) {
          primaryLines.push(firstLine);
        }
        if (firstLine && !allCandidates.includes(firstLine)) {
          allCandidates.push(firstLine);
        }
      }
      if (templates[1]) {
        const secondLine = formatTemplate(templates[1], user, normalizedLang);
        if (secondLine && !allCandidates.includes(secondLine)) {
          allCandidates.push(secondLine);
        }
      }
    }

    if (!allCandidates.length) return;
    void (async () => {
      await hydrateCacheStorageLines(allCandidates, normalizedLang, resolvedGender, resolvedRegion);
      if (prefVer !== voicePrefVersion || !isDewVoiceEnabled() || signal?.aborted) return;

      const toFetch = primaryLines
        .filter((line) => !BLOB_CACHE.has(`${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${line}`))
        .slice(0, 2);

      if (!toFetch.length) return;
      await Promise.allSettled(
        toFetch.map((line) => fetchTtsBlobUrl(line, normalizedLang, resolvedGender, resolvedRegion, {
          priority: 'low',
          signal,
        })),
      );
    })();
  } catch {
    // ignore prefetch errors
  }
}

export function getStreakCoachLine({
  user = null,
  streak = 0,
  streakState = 'new',
  missedDays = 0,
  sessionsCount = 0,
  lang = 'vi',
} = {}) {
  const callName = getLearnerCallName(user, lang);
  return buildStreakCoachLine({ callName, streak, streakState, missedDays, sessionsCount, lang });
}

export function getStageCoachLine({
  user = null,
  stageTitle = '',
  progressPct = 0,
  done = false,
  lang = 'vi',
} = {}) {
  const callName = getLearnerCallName(user, lang);
  return buildStageCoachLine({ callName, stageTitle, progressPct, done, lang, translateFn: translateIfLoaded });
}
