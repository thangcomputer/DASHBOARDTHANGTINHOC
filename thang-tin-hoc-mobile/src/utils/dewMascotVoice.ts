import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter, Platform } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { getMobileApiBaseUrl } from '../services/apiClient';
import { buildStageCoachLine, buildStreakCoachLine } from '../../../shared/dailyPractice/mascotCoachLines.mjs';
import { translateText } from '../i18n/lazyTranslate';

export const DEW_VOICE_ENABLED_KEY = 'dew_voice_enabled';
export const DEW_VOICE_GENDER_KEY = 'dew_voice_gender';
export const DEW_VOICE_REGION_KEY = 'dew_voice_region';
export const DEW_VOICE_CHANGED_EVENT = 'mobile:dew-voice-changed';

export type DewVoiceGender = 'female' | 'male';
export type DewVoiceRegion = 'nam' | 'bac';
export type DewVoiceLang = 'vi' | 'en';
export type DewVoiceContextGroup =
  | 'first_correct'
  | 'correct_normal'
  | 'comeback'
  | 'combo_3'
  | 'combo_5'
  | 'near_finish'
  | 'wrong_first'
  | 'wrong_streak';
export type DewVoiceFeedbackType = DewVoiceContextGroup | 'correct' | 'combo' | 'wrong';

type UserLike = {
  fullName?: string;
  full_name?: string;
  hoTen?: string;
  ho_ten?: string;
  displayName?: string;
  display_name?: string;
  studentName?: string;
  ten?: string;
  name?: string;
  profile?: {
    fullName?: string;
    full_name?: string;
    hoTen?: string;
    ho_ten?: string;
    displayName?: string;
    name?: string;
  } | null;
  student?: {
    fullName?: string;
    hoTen?: string;
    name?: string;
  } | null;
  user?: {
    fullName?: string;
    hoTen?: string;
    name?: string;
  } | null;
} | null | undefined;

let voiceEnabledCache = true;
let voiceGenderCache: DewVoiceGender = 'female';
let voiceRegionCache: DewVoiceRegion = 'nam';
let hydrated = false;

const TTS_API_VERSION = '8';
const BROWSER_TTS_CACHE_NAME = `dew-mascot-tts-v${TTS_API_VERSION}`;
const BROWSER_TTS_CACHE_PREFIX = 'dew-mascot-tts-v';
const MASCOT_PLAYBACK_RATE = 1.12;
const WEB_BLOB_CACHE = new Map<string, string>();
const WEB_INFLIGHT = new Map<string, { promise: Promise<string>; priority: 'high' | 'low' }>();
const WARMED_SIGNATURES = new Set<string>();
const POSITIVE_GROUPS: DewVoiceContextGroup[] = ['first_correct', 'correct_normal', 'comeback', 'combo_3', 'combo_5', 'near_finish'];
const WRONG_GROUPS: DewVoiceContextGroup[] = ['wrong_first', 'wrong_streak'];
let activeWebAudio: HTMLAudioElement | null = null;
let activeNativePlayer: AudioPlayer | null = null;
let activeFinishCallback: (() => void) | null = null;
let prefetchAbortController: AbortController | null = null;
let speakSeq = 0;
let voicePrefVersion = 0;
let speakingNow = false;
let legacyCacheCleaned = false;

function resetPrefetchAbortController(): AbortController | null {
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

function getPrefetchSignal(): AbortSignal | undefined {
  if (!prefetchAbortController && typeof AbortController === 'function') {
    prefetchAbortController = new AbortController();
  }
  return prefetchAbortController?.signal;
}

function cleanupLegacyBrowserTtsCaches(): void {
  if (legacyCacheCleaned) return;
  legacyCacheCleaned = true;
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('caches' in window) || !window.caches?.keys) {
    return;
  }
  try {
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

const recentLines: string[] = [];
const MAX_RECENT_LINES = 3;

export function isMascotSpeaking(): boolean {
  return speakingNow;
}

export function resetRecentMascotLines(): void {
  recentLines.length = 0;
}

function initSyncStorage() {
  if (hydrated) return;
  hydrated = true;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      voiceEnabledCache = window.localStorage.getItem(DEW_VOICE_ENABLED_KEY) !== 'false';
      voiceGenderCache = window.localStorage.getItem(DEW_VOICE_GENDER_KEY) === 'male' ? 'male' : 'female';
      voiceRegionCache = window.localStorage.getItem(DEW_VOICE_REGION_KEY) === 'bac' ? 'bac' : 'nam';
    } catch {
      // ignore storage errors
    }
    return;
  }
  void AsyncStorage.multiGet([DEW_VOICE_ENABLED_KEY, DEW_VOICE_GENDER_KEY, DEW_VOICE_REGION_KEY])
    .then((entries) => {
      const enabledVal = entries.find(([k]) => k === DEW_VOICE_ENABLED_KEY)?.[1];
      const genderVal = entries.find(([k]) => k === DEW_VOICE_GENDER_KEY)?.[1];
      const regionVal = entries.find(([k]) => k === DEW_VOICE_REGION_KEY)?.[1];
      if (enabledVal !== null && enabledVal !== undefined) {
        voiceEnabledCache = enabledVal !== 'false';
      }
      if (genderVal === 'male' || genderVal === 'female') {
        voiceGenderCache = genderVal;
      }
      if (regionVal === 'bac' || regionVal === 'nam') {
        voiceRegionCache = regionVal;
      }
      DeviceEventEmitter.emit(DEW_VOICE_CHANGED_EVENT);
    })
    .catch(() => {});
}

initSyncStorage();

export function isDewVoiceEnabled(): boolean {
  initSyncStorage();
  return voiceEnabledCache;
}

export function getDewVoiceGender(): DewVoiceGender {
  initSyncStorage();
  return voiceGenderCache;
}

export function getDewVoiceRegion(): DewVoiceRegion {
  initSyncStorage();
  return voiceRegionCache;
}

export function cancelMascotSpeech(): void {
  speakSeq += 1;
  speakingNow = false;
  const prevFinish = activeFinishCallback;
  activeFinishCallback = null;
  try {
    if (activeWebAudio) {
      activeWebAudio.pause();
      activeWebAudio.currentTime = 0;
      activeWebAudio = null;
    }
  } catch {
    // ignore
  }
  try {
    if (activeNativePlayer) {
      activeNativePlayer.pause();
      activeNativePlayer.remove();
      activeNativePlayer = null;
    }
  } catch {
    // ignore
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  }
  try {
    prevFinish?.();
  } catch {
    // ignore
  }
}

export function setDewVoiceEnabled(enabled: boolean): boolean {
  voiceEnabledCache = Boolean(enabled);
  if (!voiceEnabledCache) {
    resetPrefetchAbortController();
    cancelMascotSpeech();
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DEW_VOICE_ENABLED_KEY, voiceEnabledCache ? 'true' : 'false');
    } catch {
      // ignore
    }
  } else {
    void AsyncStorage.setItem(DEW_VOICE_ENABLED_KEY, voiceEnabledCache ? 'true' : 'false').catch(() => {});
  }
  DeviceEventEmitter.emit(DEW_VOICE_CHANGED_EVENT);
  return voiceEnabledCache;
}

export function toggleDewVoiceEnabled(): boolean {
  return setDewVoiceEnabled(!isDewVoiceEnabled());
}

export function setDewVoiceGender(gender: DewVoiceGender): DewVoiceGender {
  voiceGenderCache = gender === 'male' ? 'male' : 'female';
  voicePrefVersion += 1;
  resetPrefetchAbortController();
  cancelMascotSpeech();
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DEW_VOICE_GENDER_KEY, voiceGenderCache);
    } catch {
      // ignore
    }
  } else {
    void AsyncStorage.setItem(DEW_VOICE_GENDER_KEY, voiceGenderCache).catch(() => {});
  }
  DeviceEventEmitter.emit(DEW_VOICE_CHANGED_EVENT);
  return voiceGenderCache;
}

export function toggleDewVoiceGender(): DewVoiceGender {
  return setDewVoiceGender(getDewVoiceGender() === 'male' ? 'female' : 'male');
}

export function setDewVoiceRegion(region: DewVoiceRegion): DewVoiceRegion {
  voiceRegionCache = region === 'bac' ? 'bac' : 'nam';
  voicePrefVersion += 1;
  resetPrefetchAbortController();
  cancelMascotSpeech();
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DEW_VOICE_REGION_KEY, voiceRegionCache);
    } catch {
      // ignore
    }
  } else {
    void AsyncStorage.setItem(DEW_VOICE_REGION_KEY, voiceRegionCache).catch(() => {});
  }
  DeviceEventEmitter.emit(DEW_VOICE_CHANGED_EVENT);
  return voiceRegionCache;
}

export function toggleDewVoiceRegion(): DewVoiceRegion {
  return setDewVoiceRegion(getDewVoiceRegion() === 'bac' ? 'nam' : 'bac');
}

function stripVietnameseDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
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

function readWebStoredUserCandidates(): UserLike[] {
  const results: UserLike[] = [];
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.localStorage) return results;
  try {
    const keys = ['student_user', 'cms_student_user', 'auth_user', 'user', 'dewskill_user'];
    for (const key of keys) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') results.push(parsed as UserLike);
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
  return results;
}

function extractRawNameFromObject(obj: UserLike): string {
  if (!obj || typeof obj !== 'object') return '';
  const candidates = [
    obj.fullName,
    obj.full_name,
    obj.hoTen,
    obj.ho_ten,
    obj.displayName,
    obj.display_name,
    obj.studentName,
    obj.ten,
    obj.name,
    obj.profile?.fullName,
    obj.profile?.full_name,
    obj.profile?.hoTen,
    obj.profile?.ho_ten,
    obj.profile?.displayName,
    obj.profile?.name,
    obj.student?.fullName,
    obj.student?.hoTen,
    obj.student?.name,
    obj.user?.fullName,
    obj.user?.hoTen,
    obj.user?.name,
  ];
  for (const raw of candidates) {
    const cleaned = String(raw || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned.includes('@') || /^[\d\s+\-()._]+$/.test(cleaned)) continue;
    const normalized = stripVietnameseDiacritics(cleaned).toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
    if (!normalized || GENERIC_PLACEHOLDER_NAMES.has(normalized)) continue;
    return cleaned;
  }
  return '';
}

function toVietnameseTitleCase(input: string): string {
  return String(input || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLocaleLowerCase('vi-VN');
      return lower.charAt(0).toLocaleUpperCase('vi-VN') + lower.slice(1);
    })
    .join(' ');
}

function extractPreferredGivenName(rawName: string): string {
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
    if (!COMMON_VN_SURNAMES.has(prevAscii) && DOUBLE_GIVEN_ENDINGS.has(lastAscii)) {
      return toVietnameseTitleCase(`${prev} ${last}`);
    }
    return toVietnameseTitleCase(last);
  }

  if (
    !SINGLE_NAME_MIDDLE_MARKERS.has(prevAscii)
    && !COMMON_VN_SURNAMES.has(prevAscii)
    && DOUBLE_GIVEN_ENDINGS.has(lastAscii)
  ) {
    return toVietnameseTitleCase(`${prev} ${last}`);
  }
  return toVietnameseTitleCase(last);
}

export function hasRealLearnerName(user: UserLike): boolean {
  const objectsToCheck: UserLike[] = [];
  if (user && typeof user === 'object') objectsToCheck.push(user);
  objectsToCheck.push(...readWebStoredUserCandidates());
  for (const obj of objectsToCheck) {
    const raw = extractRawNameFromObject(obj);
    if (raw && extractPreferredGivenName(raw)) return true;
  }
  return false;
}

export function getLearnerCallName(user: UserLike, lang: DewVoiceLang = 'vi'): string {
  const normalizedLang: DewVoiceLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const fallback = normalizedLang === 'en' ? 'friend' : 'bạn';

  const objectsToCheck: UserLike[] = [];
  if (user && typeof user === 'object') objectsToCheck.push(user);
  objectsToCheck.push(...readWebStoredUserCandidates());

  let rawName = '';
  for (const obj of objectsToCheck) {
    rawName = extractRawNameFromObject(obj);
    if (rawName) break;
  }

  if (!rawName) return fallback;

  const givenName = extractPreferredGivenName(rawName);
  if (!givenName || /^\d+$/.test(givenName)) return fallback;

  if (normalizedLang === 'en') {
    const ascii = stripVietnameseDiacritics(givenName)
      .replace(/[^a-zA-Z\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return ascii || fallback;
  }
  return `bạn ${givenName}`;
}

export const CONTEXTUAL_FEEDBACK_LINES: Record<DewVoiceContextGroup, Record<DewVoiceLang, string[]>> = {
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

const LEGACY_TYPE_MAP: Record<string, DewVoiceContextGroup> = {
  correct: 'correct_normal',
  combo: 'combo_3',
  wrong: 'wrong_first',
};

function formatTemplate(template: string, user: UserLike, normalizedLang: DewVoiceLang): string {
  const callName = getLearnerCallName(user, normalizedLang);
  const capCallName = callName ? callName.charAt(0).toUpperCase() + callName.slice(1) : callName;
  return String(template || '')
    .replace(/\{CallName\}/g, capCallName)
    .replace(/\{callName\}/g, callName);
}

function recordRecentLine(line: string): void {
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
}: {
  isCorrect: boolean;
  comboCount?: number;
  prevWasWrong?: boolean;
  wrongStreak?: number;
  questionIndex?: number;
  totalQuestions?: number;
}): DewVoiceContextGroup {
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

export function pickContextualMascotLine({
  isCorrect,
  comboCount = 0,
  prevWasWrong = false,
  wrongStreak = 0,
  questionIndex = 0,
  totalQuestions = 1,
  user = null,
  lang = 'vi',
}: {
  isCorrect: boolean;
  comboCount?: number;
  prevWasWrong?: boolean;
  wrongStreak?: number;
  questionIndex?: number;
  totalQuestions?: number;
  user?: UserLike;
  lang?: DewVoiceLang;
}): string {
  const normalizedLang: DewVoiceLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const group = resolveMascotContextGroup({
    isCorrect,
    comboCount,
    prevWasWrong,
    wrongStreak,
    questionIndex,
    totalQuestions,
  });

  const templates = CONTEXTUAL_FEEDBACK_LINES[group]?.[normalizedLang] || CONTEXTUAL_FEEDBACK_LINES.correct_normal.vi;
  const candidates = templates.map((tpl) => formatTemplate(tpl, user, normalizedLang));

  let pool = candidates.filter((line) => !recentLines.includes(line));
  if (!pool.length) {
    const lastSpoken = recentLines[recentLines.length - 1];
    const diffFromLast = candidates.filter((line) => line !== lastSpoken);
    pool = diffFromLast.length ? diffFromLast : candidates;
  }

  const gender = getDewVoiceGender();
  const region = getDewVoiceRegion();
  const isCached = (line: string) => WEB_BLOB_CACHE.has(`${TTS_API_VERSION}:${normalizedLang}:${region}:${gender}:${line}`);
  const lastSpoken = recentLines[recentLines.length - 1];

  let chosen = '';
  if (Platform.OS === 'web') {
    const cachedPool = pool.filter(isCached);
    if (cachedPool.length) {
      chosen = cachedPool[Math.floor(Math.random() * cachedPool.length)];
    } else {
      const anyTargetCached = candidates.filter((line) => line !== lastSpoken && isCached(line));
      if (anyTargetCached.length) {
        chosen = anyTargetCached[Math.floor(Math.random() * anyTargetCached.length)];
      } else {
        const fallbackGroups = isCorrect ? POSITIVE_GROUPS : WRONG_GROUPS;
        const sentimentCached: string[] = [];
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
            void fetchWebBlobUrl(candidates[0], normalizedLang, gender, region, {
              priority: 'low',
              signal: getPrefetchSignal(),
            }).catch(() => {});
          }
        } else {
          chosen = pool[Math.floor(Math.random() * pool.length)] || candidates[0];
        }
      }
    }
  } else {
    chosen = pool[Math.floor(Math.random() * pool.length)] || candidates[0];
  }

  recordRecentLine(chosen);
  return chosen;
}

export function getMascotFeedbackLine(
  type: DewVoiceFeedbackType,
  user: UserLike,
  lang: DewVoiceLang = 'vi',
  seedIndex: number | null = null,
): string {
  const normalizedLang: DewVoiceLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const resolvedGroup: DewVoiceContextGroup = (LEGACY_TYPE_MAP[type] || type) as DewVoiceContextGroup;
  const templates = CONTEXTUAL_FEEDBACK_LINES[resolvedGroup]?.[normalizedLang] || CONTEXTUAL_FEEDBACK_LINES.correct_normal.vi;

  if (seedIndex !== null && Number.isInteger(seedIndex)) {
    const idx = Math.abs(seedIndex) % templates.length;
    return formatTemplate(templates[idx] || templates[0], user, normalizedLang);
  }

  const formatted = templates.map((tpl) => formatTemplate(tpl, user, normalizedLang));
  return formatted[Math.floor(Math.random() * formatted.length)] || formatted[0];
}

function buildMobileTtsUrl(
  text: string,
  lang: DewVoiceLang,
  gender: DewVoiceGender,
  region: DewVoiceRegion = getDewVoiceRegion(),
): string {
  const baseUrl = getMobileApiBaseUrl().replace(/\/+$/, '');
  const apiRoot = baseUrl.endsWith('/api') ? baseUrl : `${baseUrl}/api`;
  const params = new URLSearchParams({ text, lang, gender, region, v: TTS_API_VERSION });
  return `${apiRoot}/tts/mascot?${params.toString()}`;
}

function buildMobileNetworkTtsUrl(
  text: string,
  lang: DewVoiceLang,
  gender: DewVoiceGender,
  region: DewVoiceRegion = getDewVoiceRegion(),
  priority: 'high' | 'low' = 'high',
): string {
  const baseUrl = getMobileApiBaseUrl().replace(/\/+$/, '');
  const apiRoot = baseUrl.endsWith('/api') ? baseUrl : `${baseUrl}/api`;
  const params = new URLSearchParams({
    text,
    lang,
    gender,
    region,
    v: TTS_API_VERSION,
    priority: priority === 'low' ? 'low' : 'high',
  });
  return `${apiRoot}/tts/mascot?${params.toString()}`;
}

async function readBlobUrlFromCacheStorage(
  cache: Cache | null,
  cacheUrl: string,
  cacheKey: string,
): Promise<string | null> {
  const existing = WEB_BLOB_CACHE.get(cacheKey);
  if (existing) return existing;
  if (!cache) return null;
  try {
    const hit = await cache.match(cacheUrl);
    if (!hit) return null;
    const blob = await hit.blob();
    if (blob && blob.size > 44) {
      const objUrl = URL.createObjectURL(blob);
      WEB_BLOB_CACHE.set(cacheKey, objUrl);
      return objUrl;
    }
  } catch {
    // ignore CacheStorage read errors
  }
  return null;
}

async function hydrateCacheStorageLines(
  lines: string[],
  lang: DewVoiceLang,
  gender: DewVoiceGender,
  region: DewVoiceRegion,
): Promise<void> {
  if (!Array.isArray(lines) || !lines.length) return;
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('caches' in window) || !window.caches) {
    return;
  }
  try {
    const cache = await window.caches.open(BROWSER_TTS_CACHE_NAME);
    const missingLines = lines.filter(
      (line) => line && !WEB_BLOB_CACHE.has(`${TTS_API_VERSION}:${lang}:${region}:${gender}:${line}`),
    );
    if (!missingLines.length) return;
    await Promise.allSettled(
      missingLines.map((line) => {
        const key = `${TTS_API_VERSION}:${lang}:${region}:${gender}:${line}`;
        const cacheUrl = buildMobileTtsUrl(line, lang, gender, region);
        return readBlobUrlFromCacheStorage(cache, cacheUrl, key);
      }),
    );
  } catch {
    // ignore CacheStorage open errors
  }
}

async function fetchWebBlobUrl(
  text: string,
  lang: DewVoiceLang,
  gender: DewVoiceGender,
  region: DewVoiceRegion = getDewVoiceRegion(),
  { priority = 'high', signal = undefined }: { priority?: 'high' | 'low'; signal?: AbortSignal } = {},
): Promise<string> {
  const key = `${TTS_API_VERSION}:${lang}:${region}:${gender}:${text}`;
  const cached = WEB_BLOB_CACHE.get(key);
  if (cached) return cached;

  const resolvedPriority: 'high' | 'low' = priority === 'low' ? 'low' : 'high';
  const existing = WEB_INFLIGHT.get(key);
  if (existing) {
    if (resolvedPriority === 'high' && existing.priority === 'low') {
      try {
        return await existing.promise;
      } catch {
        // Retry cleanly as priority=high if low prefetch was aborted
      }
    } else {
      return existing.promise;
    }
  }

  const cacheUrl = buildMobileTtsUrl(text, lang, gender, region);
  const netUrl = buildMobileNetworkTtsUrl(text, lang, gender, region, resolvedPriority);
  const fetchInit = resolvedPriority === 'low' && signal ? { signal } : undefined;

  let entryRef: { promise: Promise<string>; priority: 'high' | 'low' } | null = null;
  const pending = (async () => {
    try {
      if (typeof window !== 'undefined' && 'caches' in window && window.caches) {
        const cache = await window.caches.open(BROWSER_TTS_CACHE_NAME);
        const hitUrl = await readBlobUrlFromCacheStorage(cache, cacheUrl, key);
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
      WEB_BLOB_CACHE.set(key, objUrl);
    }
    return objUrl;
  })().finally(() => {
    if (WEB_INFLIGHT.get(key) === entryRef) {
      WEB_INFLIGHT.delete(key);
    }
  });
  entryRef = { promise: pending, priority: resolvedPriority };
  WEB_INFLIGHT.set(key, entryRef);
  return pending;
}

export function speakMascot(
  text: string,
  options: { lang?: DewVoiceLang; gender?: DewVoiceGender | null; region?: DewVoiceRegion | null; force?: boolean; onEnd?: () => void } = {},
): boolean {
  try {
    const cleanText = String(text || '').trim();
    if (!cleanText || (!options.force && !isDewVoiceEnabled())) {
      options.onEnd?.();
      return false;
    }

    const normalizedLang: DewVoiceLang = String(options.lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender: DewVoiceGender = options.gender === 'male' || options.gender === 'female'
      ? options.gender
      : getDewVoiceGender();
    const resolvedRegion: DewVoiceRegion = options.region === 'bac' || options.region === 'nam'
      ? options.region
      : getDewVoiceRegion();

    cancelMascotSpeech();
    const currentSeq = speakSeq;
    const expectedPrefVersion = voicePrefVersion;
    speakingNow = true;

    let finished = false;
    let safetyTimer = setTimeout(() => {
      if (!finished) finish();
    }, 12000);

    const scheduleSafetyTimeout = (ms: number) => {
      clearTimeout(safetyTimer);
      safetyTimer = setTimeout(() => {
        if (!finished) finish();
      }, ms);
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(safetyTimer);
      if (activeFinishCallback === finish) {
        activeFinishCallback = null;
      }
      if (currentSeq === speakSeq) {
        speakingNow = false;
      }
      options.onEnd?.();
    };
    activeFinishCallback = finish;

    const isSelectionStillValid = () => (
      currentSeq === speakSeq
      && expectedPrefVersion === voicePrefVersion
      && (options.gender != null || getDewVoiceGender() === resolvedGender)
      && (options.region != null || getDewVoiceRegion() === resolvedRegion)
    );

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const playWebBlob = (blobUrl: string) => {
        if (!isSelectionStillValid()) {
          finish();
          return;
        }
        const audio = new window.Audio(blobUrl);
        try {
          audio.preservesPitch = true;
          audio.playbackRate = MASCOT_PLAYBACK_RATE;
        } catch {
          // ignore
        }
        activeWebAudio = audio;
        audio.onloadedmetadata = () => {
          if (finished || !isSelectionStillValid()) return;
          const dur = Number(audio.duration);
          if (Number.isFinite(dur) && dur > 0) {
            const playMs = Math.ceil((dur / MASCOT_PLAYBACK_RATE) * 1000) + 1200;
            scheduleSafetyTimeout(Math.max(2500, Math.min(14000, playMs)));
          }
        };
        audio.onended = () => {
          if (activeWebAudio === audio) activeWebAudio = null;
          finish();
        };
        audio.onerror = () => {
          if (activeWebAudio === audio) activeWebAudio = null;
          finish();
        };
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            finish();
          });
        }
      };

      const syncKey = `${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${cleanText}`;
      const instantUrl = WEB_BLOB_CACHE.get(syncKey);
      if (instantUrl) {
        playWebBlob(instantUrl);
        return true;
      }

      void fetchWebBlobUrl(cleanText, normalizedLang, resolvedGender, resolvedRegion, { priority: 'high' })
        .then(playWebBlob)
        .catch(() => {
          finish();
        });
      return true;
    }

    const url = buildMobileNetworkTtsUrl(cleanText, normalizedLang, resolvedGender, resolvedRegion, 'high');
    const player = createAudioPlayer({ uri: url });
    activeNativePlayer = player;
    try {
      if (typeof (player as AudioPlayer & { setPlaybackRate?: (rate: number, pitch?: string) => void }).setPlaybackRate === 'function') {
        (player as AudioPlayer & { setPlaybackRate: (rate: number, pitch?: string) => void }).setPlaybackRate(MASCOT_PLAYBACK_RATE, 'high');
      }
    } catch {
      // ignore
    }
    const statusSub = player.addListener?.('playbackStatusUpdate', (status: { didJustFinish?: boolean }) => {
      if (status?.didJustFinish) {
        statusSub?.remove?.();
        finish();
      }
    });
    player.play();
    return true;
  } catch {
    speakingNow = false;
    options.onEnd?.();
    return false;
  }
}

export function prefetchMascotLine(
  text: string,
  {
    lang = 'vi',
    gender = null,
    region = null,
    priority = 'high',
  }: {
    lang?: DewVoiceLang;
    gender?: DewVoiceGender | null;
    region?: DewVoiceRegion | null;
    priority?: 'high' | 'low';
  } = {},
): void {
  try {
    const cleanText = String(text || '').trim();
    if (!cleanText || !isDewVoiceEnabled()) return;
    const normalizedLang: DewVoiceLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender: DewVoiceGender = gender === 'male' || gender === 'female'
      ? gender
      : getDewVoiceGender();
    const resolvedRegion: DewVoiceRegion = region === 'bac' || region === 'nam'
      ? region
      : getDewVoiceRegion();
    const signal = priority === 'low' ? getPrefetchSignal() : undefined;
    if (Platform.OS === 'web') {
      void fetchWebBlobUrl(cleanText, normalizedLang, resolvedGender, resolvedRegion, {
        priority,
        signal,
      }).catch(() => {});
    } else {
      const url = buildMobileNetworkTtsUrl(cleanText, normalizedLang, resolvedGender, resolvedRegion, priority);
      void fetch(url, priority === 'low' && signal ? { signal } : undefined).catch(() => {});
    }
  } catch {
    // ignore single-line prefetch errors
  }
}

let pendingMobileVoicePrefetchTimer: ReturnType<typeof setTimeout> | null = null;

export function prefetchMascotVoices(
  user: UserLike,
  lang: DewVoiceLang = 'vi',
  gender: DewVoiceGender | null = null,
  region: DewVoiceRegion | null = null,
): void {
  try {
    if (!isDewVoiceEnabled()) return;
    const normalizedLang: DewVoiceLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender: DewVoiceGender = gender === 'male' || gender === 'female'
      ? gender
      : getDewVoiceGender();
    const resolvedRegion: DewVoiceRegion = region === 'bac' || region === 'nam'
      ? region
      : getDewVoiceRegion();
    const prefVer = voicePrefVersion;
    const callName = getLearnerCallName(user, normalizedLang);
    const sig = `${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${callName}`;

    const priorityTargets: Array<[DewVoiceContextGroup, number]> = [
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

    const seen = new Set<string>();
    const orderedLines: string[] = [];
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

      const missingLines = (Platform.OS === 'web'
        ? orderedLines.filter((line) => !WEB_BLOB_CACHE.has(`${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${line}`))
        : orderedLines
      ).slice(0, 6);

      if (!missingLines.length) {
        WARMED_SIGNATURES.add(sig);
        return;
      }

      for (let i = 0; i < missingLines.length; i += 2) {
        if (prefVer !== voicePrefVersion || !isDewVoiceEnabled() || signal?.aborted) return;
        const batch = missingLines.slice(i, i + 2);
        await Promise.allSettled(
          batch.map((line) => (
            Platform.OS === 'web'
              ? fetchWebBlobUrl(line, normalizedLang, resolvedGender, resolvedRegion, { priority: 'low', signal })
              : fetch(
                  buildMobileNetworkTtsUrl(line, normalizedLang, resolvedGender, resolvedRegion, 'low'),
                  signal ? { signal } : undefined,
                )
          )),
        );
        if (prefVer !== voicePrefVersion || !isDewVoiceEnabled() || signal?.aborted) return;
        if (i + 2 < missingLines.length) {
          await new Promise((r) => setTimeout(r, 120));
        }
      }

      if (prefVer === voicePrefVersion && isDewVoiceEnabled() && !signal?.aborted) {
        WARMED_SIGNATURES.add(sig);
      }
    };

    if (pendingMobileVoicePrefetchTimer) {
      clearTimeout(pendingMobileVoicePrefetchTimer);
      pendingMobileVoicePrefetchTimer = null;
    }
    pendingMobileVoicePrefetchTimer = setTimeout(() => {
      pendingMobileVoicePrefetchTimer = null;
      void runWarmup();
    }, 2200);
  } catch {
    // ignore
  }
}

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
}: {
  comboCount?: number;
  prevWasWrong?: boolean;
  wrongStreak?: number;
  questionIndex?: number;
  totalQuestions?: number;
  user?: UserLike;
  lang?: DewVoiceLang;
  gender?: DewVoiceGender | null;
  region?: DewVoiceRegion | null;
}): void {
  try {
    if (!isDewVoiceEnabled()) return;
    const normalizedLang: DewVoiceLang = String(lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const resolvedGender: DewVoiceGender = gender === 'male' || gender === 'female'
      ? gender
      : getDewVoiceGender();
    const resolvedRegion: DewVoiceRegion = region === 'bac' || region === 'nam'
      ? region
      : getDewVoiceRegion();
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

    const allCandidates: string[] = [];
    const primaryLines: string[] = [];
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

      const toFetch = (Platform.OS === 'web'
        ? primaryLines.filter((line) => !WEB_BLOB_CACHE.has(`${TTS_API_VERSION}:${normalizedLang}:${resolvedRegion}:${resolvedGender}:${line}`))
        : primaryLines
      ).slice(0, 2);

      if (!toFetch.length) return;
      await Promise.allSettled(
        toFetch.map((line) => (
          Platform.OS === 'web'
            ? fetchWebBlobUrl(line, normalizedLang, resolvedGender, resolvedRegion, { priority: 'low', signal })
            : fetch(
                buildMobileNetworkTtsUrl(line, normalizedLang, resolvedGender, resolvedRegion, 'low'),
                signal ? { signal } : undefined,
              )
        )),
      );
    })();
  } catch {
    // ignore
  }
}

export function getStreakCoachLine({
  user = null,
  streak = 0,
  streakState = 'new',
  missedDays = 0,
  sessionsCount = 0,
  lang = 'vi',
}: {
  user?: UserLike;
  streak?: number;
  streakState?: string;
  missedDays?: number;
  sessionsCount?: number;
  lang?: DewVoiceLang;
} = {}): string {
  const callName = getLearnerCallName(user, lang);
  return buildStreakCoachLine({ callName, streak, streakState, missedDays, sessionsCount, lang });
}

export function getStageCoachLine({
  user = null,
  stageTitle = '',
  progressPct = 0,
  done = false,
  lang = 'vi',
}: {
  user?: UserLike;
  stageTitle?: string;
  progressPct?: number;
  done?: boolean;
  lang?: DewVoiceLang;
} = {}): string {
  const callName = getLearnerCallName(user, lang);
  return buildStageCoachLine({ callName, stageTitle, progressPct, done, lang, translateFn: translateText });
}
