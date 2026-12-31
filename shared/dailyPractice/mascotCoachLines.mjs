/**
 * Câu thoại Hạt Nước cá nhân hóa cho Trang Tổng quan (theo trạng thái chuỗi thật)
 * và Trang Luyện tập hằng ngày (theo tiến độ chặng đang học).
 * Dùng chung 100% giữa Web App và Mobile App.
 */
let registeredTranslator = null;

export function setMascotCoachTranslator(fn) {
  if (typeof fn === 'function') {
    registeredTranslator = fn;
  }
}

function resolveStageTitleTranslator(translateFn) {
  if (typeof translateFn === 'function') return translateFn;
  if (typeof registeredTranslator === 'function') return registeredTranslator;
  if (
    typeof process !== 'undefined'
    && process.versions?.node
    && typeof process.getBuiltinModule === 'function'
  ) {
    try {
      const nodeModule = process.getBuiltinModule('node:module');
      const req = nodeModule?.createRequire?.(import.meta.url);
      const relPath = ['..', 'i18n', 'translate.mjs'].join('/');
      const mod = req ? req(relPath) : null;
      if (typeof mod?.translateText === 'function') {
        registeredTranslator = mod.translateText;
        return registeredTranslator;
      }
    } catch {
      // Bỏ qua trên môi trường trình duyệt / bundler
    }
  }
  return null;
}

function capitalizeFirst(text, lang = 'vi') {
  const s = String(text || '').trim();
  if (!s) return '';
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  return s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
}

function normalizeCallNames(callName, lang = 'vi') {
  const normalizedLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const fallback = normalizedLang === 'en' ? 'friend' : 'bạn';
  const rawInput = String(callName || '').trim();
  const raw = (!rawInput || (normalizedLang === 'en' && /^bạn$/i.test(rawInput))) ? fallback : rawInput;
  const shortName = normalizedLang === 'vi'
    ? (raw.replace(/^bạn\s+/i, '').trim() || fallback)
    : raw;
  const cap = capitalizeFirst(raw, normalizedLang);
  return { raw, shortName, cap, lang: normalizedLang };
}

/**
 * Câu thoại Hạt Nước tại Trang Tổng quan theo trạng thái chuỗi học tập thật của học viên:
 * - Bỏ học lâu / đứt chuỗi (streakState === 'lost' | missedDays >= 2 | streak === 0 đã từng học)
 * - Học 1 ngày rồi vào lại / mới bắt đầu (streak <= 1)
 * - Chuỗi >= 2 ngày
 */
export function buildStreakCoachLine({
  callName = 'bạn',
  streak = 0,
  streakState = 'new',
  missedDays = 0,
  sessionsCount = 0,
  lang = 'vi',
} = {}) {
  const { raw, shortName, cap, lang: normalizedLang } = normalizeCallNames(callName, lang);
  const safeStreak = Math.max(0, Math.floor(Number(streak) || 0));
  const safeMissed = Math.max(0, Math.floor(Number(missedDays) || 0));
  const safeSessions = Math.max(0, Math.floor(Number(sessionsCount) || 0));
  const state = String(streakState || '').toLowerCase();

  const isLongAbsent = state === 'lost'
    || safeMissed >= 2
    || (safeStreak === 0 && safeSessions > 0);

  if (isLongAbsent) {
    if (normalizedLang === 'en') {
      return `You have been away for a while, ${raw}! Jump back into practice right now!`;
    }
    return `Bạn đã bỏ học lâu rồi đó ${shortName} ơi, hãy vào luyện tập ngay nào!`;
  }

  if (safeStreak >= 2) {
    if (normalizedLang === 'en') {
      return `${cap}, you are on a ${safeStreak}-day streak! Complete 1 more lesson today to keep it strong!`;
    }
    return `${cap} đang giữ chuỗi ${safeStreak} ngày rồi đó, học thêm 1 bài hôm nay cho chắc nhé!`;
  }

  // Học 1 ngày rồi vào lại hoặc mới bắt đầu
  if (normalizedLang === 'en') {
    return `Let's practice a new lesson now, ${raw}, no slacking off!`;
  }
  return `Hãy luyện tiếp bài mới đi nào ${raw}, không được lười đó!`;
}

/**
 * Câu thoại Hạt Nước tại Banner Chặng đang học theo tiến độ chặng:
 * - Đã xong (done hoặc 100%)
 * - >= 70%
 * - < 30%
 * - 30% - 69%
 *
 * @param {object} [options]
 * @param {string} [options.callName]
 * @param {string} [options.stageTitle]
 * @param {number} [options.progressPct]
 * @param {boolean} [options.done]
 * @param {string} [options.lang]
 * @param {((text: string, lang?: 'vi' | 'en') => string) | null} [options.translateFn]
 */
export function buildStageCoachLine({
  callName = 'bạn',
  stageTitle = '',
  progressPct = 0,
  done = false,
  lang = 'vi',
  translateFn = null,
} = {}) {
  const { raw, cap, lang: normalizedLang } = normalizeCallNames(callName, lang);
  const pct = Math.min(100, Math.max(0, Math.round(Number(progressPct) || 0)));
  const rawTitle = String(stageTitle || '').trim();
  const translator = normalizedLang === 'en' && rawTitle ? resolveStageTitleTranslator(translateFn) : null;
  const cleanTitle = (translator ? translator(rawTitle, 'en') : rawTitle)
    || (normalizedLang === 'en' ? 'this topic' : 'chủ đề này');

  if (done || pct >= 100) {
    if (normalizedLang === 'en') {
      return `${cap} finished ${cleanTitle} brilliantly! Review it or jump to the next stage!`;
    }
    return `${cap} đã hoàn thành xuất sắc ${cleanTitle} rồi, ôn lại hoặc sang chủ đề tiếp nhé!`;
  }

  if (pct >= 70) {
    if (normalizedLang === 'en') {
      return `${cap}, you are almost done with ${cleanTitle}! Finish the last few lessons!`;
    }
    return `${cap} sắp xong ${cleanTitle} rồi, làm nốt mấy bài cuối nhé!`;
  }

  if (pct < 30) {
    if (normalizedLang === 'en') {
      return `Hi ${raw}, let's conquer ${cleanTitle} together right now!`;
    }
    return `Chào ${raw}, cùng chinh phục ${cleanTitle} ngay thôi nào!`;
  }

  if (normalizedLang === 'en') {
    return `${pct}% done already, ${raw} - keep going a little more!`;
  }
  return `Tiến độ ${pct}% rồi đó ${raw}, cố thêm chút nữa nha!`;
}
