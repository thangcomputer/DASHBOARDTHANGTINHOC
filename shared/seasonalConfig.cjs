// Shared Seasonal Banner & Avatar Frame Configuration (CommonJS for Express backend)

const DEFAULT_SEASONAL_CONFIG = Object.freeze({
  mode: 'auto', // 'auto' | 'manual' | 'normal'
  manualHolidayId: '',
  manualStartDate: '',
  manualEndDate: '',
  syncAvatarFrame: true,
  manualFrameId: '', // '' = synced to active banner | 'none' = off | explicit frame id
  defaultDaysBefore: 2,
  holidayOverrides: {},
  customEvents: [],
});

const BANNER_TO_AVATAR_FRAME_ID = Object.freeze({
  'new-year': 'tet-duong-lich',
  tet: 'tet-nguyen-dan',
  'gio-to-hung-vuong': 'gio-to-hung-vuong',
  '8-3': 'quoc-te-phu-nu-8-3',
  '30-4': 'giai-phong-mien-nam',
  'quoc-te-lao-dong': 'quoc-te-lao-dong',
  'thuong-binh-liet-si': 'thuong-binh-liet-si',
  '2-9': 'quoc-khanh',
  'trung-thu': 'trung-thu',
  '19-11': 'quoc-te-dan-ong-19-11',
  '20-11': 'nha-giao-viet-nam',
  'van-hoa': 'van-hoa-viet-nam',
  noel: 'giang-sinh-noel',
  normal: null,
});

const SEASONAL_HOLIDAY_CATALOG = Object.freeze([
  {
    id: 'new-year',
    name: 'Tết Dương lịch (01/01)',
    defaultWindowLabel: '31/12 – 02/01 (tự hiện sớm theo cấu hình)',
    defaultFrameId: 'tet-duong-lich',
    calendarType: 'solar',
    monthDay: '01-01',
    baseEndOffset: 1,
  },
  {
    id: 'tet',
    name: 'Tết Nguyên Đán',
    defaultWindowLabel: '26 Tết – Mùng 7 ÂL (tự hiện sớm theo cấu hình)',
    defaultFrameId: 'tet-nguyen-dan',
    calendarType: 'lunar',
  },
  {
    id: '8-3',
    name: 'Quốc tế Phụ nữ (08/03)',
    defaultWindowLabel: '07/03 – 08/03 (tự hiện sớm theo cấu hình)',
    defaultFrameId: 'quoc-te-phu-nu-8-3',
    calendarType: 'solar',
    monthDay: '03-08',
    baseEndOffset: 0,
  },
  {
    id: 'gio-to-hung-vuong',
    name: 'Giỗ Tổ Hùng Vương (10/03 ÂL)',
    defaultWindowLabel: '09/03 – 10/03 ÂL',
    defaultFrameId: 'gio-to-hung-vuong',
    calendarType: 'lunar',
  },
  {
    id: '30-4',
    name: 'Giải phóng miền Nam (30/04)',
    defaultWindowLabel: '29/04 – 30/04 (tự hiện sớm theo cấu hình)',
    defaultFrameId: 'giai-phong-mien-nam',
    calendarType: 'solar',
    monthDay: '04-30',
    baseEndOffset: 0,
  },
  {
    id: 'quoc-te-lao-dong',
    name: 'Quốc tế Lao động (01/05)',
    defaultWindowLabel: '01/05',
    defaultFrameId: 'quoc-te-lao-dong',
    calendarType: 'solar',
    monthDay: '05-01',
    baseEndOffset: 0,
  },
  {
    id: 'van-hoa',
    name: 'Ngày Hội Văn Hóa (21/05 & 24/11)',
    defaultWindowLabel: '21/05 & 23–24/11',
    defaultFrameId: 'van-hoa-viet-nam',
    calendarType: 'solar',
    monthDay: '05-21',
    baseEndOffset: 0,
  },
  {
    id: 'thuong-binh-liet-si',
    name: 'Thương binh Liệt sĩ (27/07)',
    defaultWindowLabel: '26/07 – 27/07 (tự hiện sớm theo cấu hình)',
    defaultFrameId: 'thuong-binh-liet-si',
    calendarType: 'solar',
    monthDay: '07-27',
    baseEndOffset: 0,
  },
  {
    id: '2-9',
    name: 'Quốc Khánh (02/09)',
    defaultWindowLabel: '01/09 – 03/09 (tự hiện sớm theo cấu hình)',
    defaultFrameId: 'quoc-khanh',
    calendarType: 'solar',
    monthDay: '09-02',
    baseEndOffset: 1,
  },
  {
    id: 'trung-thu',
    name: 'Tết Trung Thu (Rằm tháng 8 ÂL)',
    defaultWindowLabel: '13/08 – 16/08 ÂL',
    defaultFrameId: 'trung-thu',
    calendarType: 'lunar',
  },
  {
    id: '19-11',
    name: 'Quốc tế Đàn ông (19/11)',
    defaultWindowLabel: '19/11 (tự hiện sớm theo cấu hình)',
    defaultFrameId: 'quoc-te-dan-ong-19-11',
    calendarType: 'solar',
    monthDay: '11-19',
    baseEndOffset: 0,
  },
  {
    id: '20-11',
    name: 'Nhà giáo Việt Nam (20/11)',
    defaultWindowLabel: '20/11 – 21/11',
    defaultFrameId: 'nha-giao-viet-nam',
    calendarType: 'solar',
    monthDay: '11-20',
    baseEndOffset: 1,
  },
  {
    id: 'noel',
    name: 'Giáng Sinh Noel (25/12)',
    defaultWindowLabel: '18/12 – 26/12',
    defaultFrameId: 'giang-sinh-noel',
    calendarType: 'solar',
    monthDay: '12-25',
    baseEndOffset: 1,
  },
]);

function isValidYmd(str) {
  if (typeof str !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y
    && dt.getUTCMonth() + 1 === m
    && dt.getUTCDate() === d
  );
}

function getVietnamYmd(date = new Date()) {
  const safe = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const shifted = new Date(safe.getTime() + 7 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftYmd(ymd, deltaDays) {
  if (!isValidYmd(ymd)) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(deltaDays) || 0)));
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const rd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

function isYmdWithinRange(ymd, startDate, endDate) {
  if (!isValidYmd(ymd)) return false;
  const hasStart = isValidYmd(startDate);
  const hasEnd = isValidYmd(endDate);
  if (!hasStart && !hasEnd) return true;
  if (hasStart && hasEnd) {
    const s = startDate <= endDate ? startDate : endDate;
    const e = startDate <= endDate ? endDate : startDate;
    return ymd >= s && ymd <= e;
  }
  if (hasStart) return ymd >= startDate;
  return ymd <= endDate;
}

function sanitizeImageOrPath(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (/^(?:https?:\/\/|\/uploads\/|\/assets\/)/i.test(clean)) return clean;
  return '';
}

function sanitizeLinkUrl(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (/^(?:https?:\/\/|\/(?!\/))/i.test(clean)) return clean;
  return '';
}

function sanitizeSeasonalConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const modeRaw = String(src.mode || 'auto').trim().toLowerCase();
  const mode = ['auto', 'manual', 'normal'].includes(modeRaw) ? modeRaw : 'auto';
  const defaultDaysBefore = Number.isFinite(Number(src.defaultDaysBefore))
    ? Math.max(0, Math.min(14, Math.round(Number(src.defaultDaysBefore))))
    : 2;

  const holidayOverrides = {};
  if (src.holidayOverrides && typeof src.holidayOverrides === 'object' && !Array.isArray(src.holidayOverrides)) {
    for (const [key, val] of Object.entries(src.holidayOverrides)) {
      if (!key || !val || typeof val !== 'object') continue;
      const cleanId = String(key).trim().slice(0, 64);
      if (!cleanId) continue;
      const daysVal = val.daysBefore === null || val.daysBefore === '' || val.daysBefore === undefined
        ? null
        : Math.max(0, Math.min(14, Math.round(Number(val.daysBefore) || 0)));
      holidayOverrides[cleanId] = {
        enabled: val.enabled !== false,
        startDate: isValidYmd(val.startDate) ? val.startDate : '',
        endDate: isValidYmd(val.endDate) ? val.endDate : '',
        daysBefore: daysVal,
        frameId: String(val.frameId || '').trim().slice(0, 64),
      };
    }
  }

  const VALID_PRESETS = new Set([
    'tet', 'new-year', '8-3', '30-4', '2-9', 'trung-thu', '19-11', '20-11', 'noel', 'van-hoa', 'normal',
  ]);
  const VALID_TARGETS = new Set(['student', 'dewskill', 'teacher']);

  const customEvents = [];
  if (Array.isArray(src.customEvents)) {
    for (let i = 0; i < src.customEvents.length && customEvents.length < 30; i += 1) {
      const ev = src.customEvents[i];
      if (!ev || typeof ev !== 'object') continue;
      const id = String(ev.id || `custom-${i + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
      if (!id) continue;
      const preset = VALID_PRESETS.has(String(ev.themePreset || '').trim())
        ? String(ev.themePreset).trim()
        : 'tet';
      const targets = Array.isArray(ev.targets)
        ? ev.targets.filter((t) => VALID_TARGETS.has(t))
        : ['student', 'dewskill', 'teacher'];
      customEvents.push({
        id,
        name: String(ev.name || 'Sự kiện đặc biệt').trim().slice(0, 100),
        enabled: ev.enabled !== false,
        startDate: isValidYmd(ev.startDate) ? ev.startDate : '',
        endDate: isValidYmd(ev.endDate) ? ev.endDate : '',
        holidayPillText: String(ev.holidayPillText || ev.name || 'Sự kiện đặc biệt').trim().slice(0, 80),
        holidayPillEmoji: String(ev.holidayPillEmoji || '🎉').trim().slice(0, 8),
        greetingQuote: String(ev.greetingQuote || '').trim().slice(0, 220),
        themePreset: preset,
        imageUrl: sanitizeImageOrPath(ev.imageUrl),
        frameId: String(ev.frameId || '').trim().slice(0, 64),
        targets: targets.length ? targets : ['student', 'dewskill', 'teacher'],
      });
    }
  }

  return {
    mode,
    manualHolidayId: String(src.manualHolidayId || '').trim().slice(0, 64),
    manualStartDate: isValidYmd(src.manualStartDate) ? src.manualStartDate : '',
    manualEndDate: isValidYmd(src.manualEndDate) ? src.manualEndDate : '',
    syncAvatarFrame: src.syncAvatarFrame !== false,
    manualFrameId: String(src.manualFrameId || '').trim().slice(0, 64),
    defaultDaysBefore,
    holidayOverrides,
    customEvents,
  };
}

function sanitizeBannerList(rawList, { allowTargetScope = false } = {}) {
  if (!Array.isArray(rawList)) return [];
  const validScopes = new Set(['all', 'center', 'dewskill']);
  const out = [];
  for (let i = 0; i < rawList.length && out.length < 30; i += 1) {
    const item = rawList[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const imageUrl = sanitizeImageOrPath(item.imageUrl);
    if (!imageUrl) continue;
    const clean = {
      imageUrl,
      linkUrl: sanitizeLinkUrl(item.linkUrl),
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : i,
      startDate: isValidYmd(item.startDate) ? item.startDate : '',
      endDate: isValidYmd(item.endDate) ? item.endDate : '',
    };
    if (allowTargetScope) {
      const scope = String(item.targetScope || 'all').trim().toLowerCase();
      clean.targetScope = validScopes.has(scope) ? scope : 'all';
    }
    out.push(clean);
  }
  return out;
}

function filterActiveBannersByDate(banners, date = new Date(), audience = 'all') {
  if (!Array.isArray(banners) || !banners.length) return [];
  const ymd = getVietnamYmd(date);
  const normAudience = String(audience || 'all').trim().toLowerCase();
  return banners.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const img = String(item.imageUrl || '').trim();
    if (!img) return false;
    if (!isYmdWithinRange(ymd, item.startDate, item.endDate)) return false;
    const scope = String(item.targetScope || 'all').trim().toLowerCase();
    if (normAudience === 'center' && scope === 'dewskill') return false;
    if (normAudience === 'dewskill' && scope === 'center') return false;
    return true;
  });
}

module.exports = {
  DEFAULT_SEASONAL_CONFIG,
  BANNER_TO_AVATAR_FRAME_ID,
  SEASONAL_HOLIDAY_CATALOG,
  isValidYmd,
  getVietnamYmd,
  shiftYmd,
  isYmdWithinRange,
  sanitizeSeasonalConfig,
  sanitizeBannerList,
  filterActiveBannersByDate,
};
