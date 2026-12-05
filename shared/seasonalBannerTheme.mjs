/**
 * Cấu hình chủ đề Banner chào mừng theo ngày (ngày thường & các dịp lễ 2026–2030).
 * Dùng chung cho Web App (ESM) và Mobile App (Metro / TypeScript).
 */

export const LUNAR_HOLIDAY_RANGES = {
  tet: [
    // 26 Tết → Mùng 7 Tết (Mùng 1: 17/02/2026, 06/02/2027, 26/01/2028, 13/02/2029, 03/02/2030)
    { start: '2026-02-13', end: '2026-02-23' },
    { start: '2027-02-02', end: '2027-02-12' },
    { start: '2028-01-22', end: '2028-02-01' },
    { start: '2029-02-09', end: '2029-02-19' },
    { start: '2030-01-30', end: '2030-02-09' },
  ],
  'trung-thu': [
    // ~13–16/8 Âm lịch (Rằm tháng 8: 25/09/2026, 15/09/2027, 03/10/2028, 22/09/2029, 12/09/2030)
    { start: '2026-09-23', end: '2026-09-26' },
    { start: '2027-09-13', end: '2027-09-16' },
    { start: '2028-10-01', end: '2028-10-04' },
    { start: '2029-09-20', end: '2029-09-23' },
    { start: '2030-09-10', end: '2030-09-13' },
  ],
};

const PREVIEW_ALIASES = {
  tet: 'tet',
  'tet-nguyen-dan': 'tet',
  lunar: 'tet',
  'new-year': 'new-year',
  newyear: 'new-year',
  '1-1': 'new-year',
  '01-01': 'new-year',
  'tet-duong': 'new-year',
  '8-3': '8-3',
  '08-03': '8-3',
  women: '8-3',
  '30-4': '30-4',
  '30-04': '30-4',
  '2-9': '2-9',
  '02-09': '2-9',
  'quoc-khanh': '2-9',
  'trung-thu': 'trung-thu',
  trungthu: 'trung-thu',
  'mid-autumn': 'trung-thu',
  '19-11': '19-11',
  men: '19-11',
  '20-11': '20-11',
  'nha-giao': '20-11',
  teacher: '20-11',
  noel: 'noel',
  christmas: 'noel',
  'giang-sinh': 'noel',
  'van-hoa': 'van-hoa',
  vanhoa: 'van-hoa',
  '21-5': 'van-hoa',
  '21-05': 'van-hoa',
  culture: 'van-hoa',
  normal: 'normal',
  default: 'normal',
};

export const SEASONAL_THEMES = {
  tet: {
    id: 'tet',
    isHoliday: true,
    isLight: false,
    badgeText: 'Chúc Mừng Năm Mới · Tết Nguyên Đán',
    greetingPrefix: 'Chào năm mới',
    greetingQuote: 'Năm mới bứt phá kỹ năng Tin học cùng Thắng Tin Học!',
    bgGradient: 'linear-gradient(135deg, #B91C1C 0%, #DC2626 55%, #D97706 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #B91C1C 0%, #DC2626 55%, #D97706 100%)',
    mobileGradientColors: ['#B91C1C', '#DC2626', '#D97706'],
    borderColor: 'rgba(253, 224, 71, 0.45)',
    textColor: '#FFFFFF',
    subTextColor: '#FEF3C7',
    mobileTextColor: '#FFFFFF',
    accentColor: '#FDE68A',
    badgeBg: 'rgba(127, 29, 29, 0.55)',
    badgeTextColor: '#FEF3C7',
    badgeBorder: 'rgba(253, 224, 71, 0.45)',
    chipBg: '#FEF3C7',
    chipText: '#78350F',
    chipBorder: 'rgba(253, 224, 71, 0.65)',
    mascotKey: 'tet',
    mascotImage: '/assets/mascots/seasonal/mascot-tet.png',
    patternType: 'tet',
  },
  'new-year': {
    id: 'new-year',
    isHoliday: true,
    isLight: false,
    badgeText: 'Chúc Mừng Năm Mới · 01/01',
    greetingPrefix: 'Chúc mừng năm mới',
    greetingQuote: 'Khởi đầu năm mới tràn đầy năng lượng và bứt phá mục tiêu!',
    bgGradient: 'linear-gradient(135deg, #1D4ED8 0%, #0284C7 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #1D4ED8 0%, #0284C7 100%)',
    mobileGradientColors: ['#1D4ED8', '#0284C7'],
    borderColor: 'rgba(186, 230, 253, 0.45)',
    textColor: '#FFFFFF',
    subTextColor: '#E0F2FE',
    mobileTextColor: '#FFFFFF',
    accentColor: '#FDE047',
    badgeBg: 'rgba(30, 58, 138, 0.55)',
    badgeTextColor: '#FEF08A',
    badgeBorder: 'rgba(253, 224, 71, 0.45)',
    chipBg: 'rgba(255, 255, 255, 0.92)',
    chipText: '#1E3A8A',
    chipBorder: 'rgba(255, 255, 255, 0.7)',
    mascotKey: 'new-year',
    mascotImage: '/assets/mascots/seasonal/mascot-new-year.png',
    patternType: 'fireworks',
  },
  '8-3': {
    id: '8-3',
    isHoliday: true,
    isLight: true,
    badgeText: 'Chúc Mừng Ngày Quốc Tế Phụ Nữ 8/3',
    greetingPrefix: null,
    greetingQuote: 'Chúc bạn luôn rạng rỡ, tự tin và gặt hái thật nhiều thành công!',
    bgGradient: 'linear-gradient(135deg, #FDF2F8 0%, #FCE7F3 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #EC4899 0%, #DB2777 100%)',
    mobileGradientColors: ['#EC4899', '#DB2777'],
    borderColor: '#FBCFE8',
    textColor: '#831843',
    subTextColor: '#9D174D',
    mobileTextColor: '#FFFFFF',
    accentColor: '#DB2777',
    badgeBg: 'rgba(255, 255, 255, 0.88)',
    badgeTextColor: '#9D174D',
    badgeBorder: '#F9A8D4',
    chipBg: '#FFFFFF',
    chipText: '#831843',
    chipBorder: '#FBCFE8',
    mascotKey: '8-3',
    mascotImage: '/assets/mascots/seasonal/mascot-8-3.png',
    patternType: 'blossom',
  },
  '30-4': {
    id: '30-4',
    isHoliday: true,
    isLight: false,
    badgeText: 'Mừng Đại Lễ 30/4',
    greetingPrefix: null,
    greetingQuote: 'Tự hào truyền thống – vững bước chinh phục tri thức số hôm nay!',
    bgGradient: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
    mobileGradientColors: ['#DC2626', '#B91C1C'],
    borderColor: 'rgba(250, 204, 21, 0.45)',
    textColor: '#FFFFFF',
    subTextColor: '#FEF9C3',
    mobileTextColor: '#FFFFFF',
    accentColor: '#FACC15',
    badgeBg: 'rgba(127, 29, 29, 0.55)',
    badgeTextColor: '#FEF08A',
    badgeBorder: 'rgba(250, 204, 21, 0.48)',
    chipBg: '#FEF3C7',
    chipText: '#991B1B',
    chipBorder: 'rgba(253, 224, 71, 0.7)',
    mascotKey: 'flag',
    mascotImage: '/assets/mascots/seasonal/mascot-flag.png',
    patternType: 'star',
  },
  '2-9': {
    id: '2-9',
    isHoliday: true,
    isLight: false,
    badgeText: 'Mừng Quốc Khánh 2/9',
    greetingPrefix: null,
    greetingQuote: 'Mừng Quốc Khánh 2/9 – học tập hăng say, làm chủ kỹ năng số!',
    bgGradient: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
    mobileGradientColors: ['#DC2626', '#B91C1C'],
    borderColor: 'rgba(250, 204, 21, 0.45)',
    textColor: '#FFFFFF',
    subTextColor: '#FEF9C3',
    mobileTextColor: '#FFFFFF',
    accentColor: '#FACC15',
    badgeBg: 'rgba(127, 29, 29, 0.55)',
    badgeTextColor: '#FEF08A',
    badgeBorder: 'rgba(250, 204, 21, 0.48)',
    chipBg: '#FEF3C7',
    chipText: '#991B1B',
    chipBorder: 'rgba(253, 224, 71, 0.7)',
    mascotKey: 'flag',
    mascotImage: '/assets/mascots/seasonal/mascot-flag.png',
    patternType: 'star',
  },
  'trung-thu': {
    id: 'trung-thu',
    isHoliday: true,
    isLight: false,
    badgeText: 'Vui Tết Trung Thu',
    greetingPrefix: null,
    greetingQuote: 'Đêm rằm tỏa sáng – cùng Thắng Tin Học rèn luyện thật vui nhé!',
    bgGradient: 'linear-gradient(135deg, #312E81 0%, #4338CA 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #312E81 0%, #4338CA 100%)',
    mobileGradientColors: ['#312E81', '#4338CA'],
    borderColor: 'rgba(253, 224, 71, 0.42)',
    textColor: '#FFFFFF',
    subTextColor: '#E0E7FF',
    mobileTextColor: '#FFFFFF',
    accentColor: '#FDE047',
    badgeBg: 'rgba(30, 27, 75, 0.65)',
    badgeTextColor: '#FEF08A',
    badgeBorder: 'rgba(253, 224, 71, 0.45)',
    chipBg: '#FEF3C7',
    chipText: '#312E81',
    chipBorder: 'rgba(253, 224, 71, 0.6)',
    mascotKey: 'trung-thu',
    mascotImage: '/assets/mascots/seasonal/mascot-trung-thu.png',
    patternType: 'lantern',
  },
  '19-11': {
    id: '19-11',
    isHoliday: true,
    isLight: false,
    badgeText: 'Chúc Mừng Ngày Quốc Tế Đàn Ông 19/11',
    greetingPrefix: null,
    greetingQuote: 'Bản lĩnh, vững vàng và không ngừng nâng tầm kỹ năng mỗi ngày!',
    bgGradient: 'linear-gradient(135deg, #1E3A8A 0%, #0F172A 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #1E3A8A 0%, #0F172A 100%)',
    mobileGradientColors: ['#1E3A8A', '#0F172A'],
    borderColor: 'rgba(147, 197, 253, 0.35)',
    textColor: '#FFFFFF',
    subTextColor: '#DBEAFE',
    mobileTextColor: '#FFFFFF',
    accentColor: '#93C5FD',
    badgeBg: 'rgba(15, 23, 42, 0.55)',
    badgeTextColor: '#DBEAFE',
    badgeBorder: 'rgba(147, 197, 253, 0.4)',
    chipBg: 'rgba(255, 255, 255, 0.94)',
    chipText: '#0F172A',
    chipBorder: 'rgba(147, 197, 253, 0.5)',
    mascotKey: '19-11',
    mascotImage: '/assets/mascots/seasonal/mascot-19-11.png',
    patternType: 'gentleman',
  },
  '20-11': {
    id: '20-11',
    isHoliday: true,
    isLight: false,
    badgeText: 'Tri Ân Ngày Nhà Giáo Việt Nam 20/11',
    greetingPrefix: null,
    greetingQuote: 'Gửi trọn lời tri ân tới thầy cô – những người truyền lửa tri thức!',
    bgGradient: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
    mobileGradientColors: ['#16A34A', '#15803D'],
    borderColor: 'rgba(253, 230, 138, 0.45)',
    textColor: '#FFFFFF',
    subTextColor: '#DCFCE7',
    mobileTextColor: '#FFFFFF',
    accentColor: '#FDE68A',
    badgeBg: 'rgba(20, 83, 45, 0.5)',
    badgeTextColor: '#FEF3C7',
    badgeBorder: 'rgba(253, 230, 138, 0.45)',
    chipBg: '#FFFFFF',
    chipText: '#14532D',
    chipBorder: 'rgba(255, 255, 255, 0.7)',
    mascotKey: '20-11',
    mascotImage: '/assets/mascots/seasonal/mascot-20-11.png',
    patternType: 'teacher',
  },
  noel: {
    id: 'noel',
    isHoliday: true,
    isLight: false,
    badgeText: 'Giáng Sinh An Lành',
    greetingPrefix: null,
    greetingQuote: 'Mùa Giáng Sinh ấm áp – giữ chuỗi học đều mỗi ngày nhé!',
    bgGradient: 'linear-gradient(135deg, #14532D 0%, #15803D 58%, #B91C1C 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #14532D 0%, #15803D 58%, #B91C1C 100%)',
    mobileGradientColors: ['#14532D', '#15803D', '#B91C1C'],
    borderColor: 'rgba(255, 255, 255, 0.3)',
    textColor: '#FFFFFF',
    subTextColor: '#DCFCE7',
    mobileTextColor: '#FFFFFF',
    accentColor: '#FECACA',
    badgeBg: 'rgba(153, 27, 27, 0.72)',
    badgeTextColor: '#FFFFFF',
    badgeBorder: 'rgba(255, 255, 255, 0.35)',
    chipBg: 'rgba(255, 255, 255, 0.94)',
    chipText: '#14532D',
    chipBorder: 'rgba(255, 255, 255, 0.75)',
    mascotKey: 'noel',
    mascotImage: '/assets/mascots/seasonal/mascot-noel.png',
    patternType: 'snow',
  },
  'van-hoa': {
    id: 'van-hoa',
    isHoliday: true,
    isLight: false,
    badgeText: 'Ngày Hội Văn Hóa',
    greetingPrefix: null,
    greetingQuote: 'Lan tỏa bản sắc văn hóa Việt – tự tin hội nhập cùng công nghệ!',
    bgGradient: 'linear-gradient(135deg, #0284C7 0%, #0D9488 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #0284C7 0%, #0D9488 100%)',
    mobileGradientColors: ['#0284C7', '#0D9488'],
    borderColor: 'rgba(186, 230, 253, 0.4)',
    textColor: '#FFFFFF',
    subTextColor: '#E0F2FE',
    mobileTextColor: '#FFFFFF',
    accentColor: '#BAE6FD',
    badgeBg: 'rgba(12, 74, 110, 0.45)',
    badgeTextColor: '#E0F2FE',
    badgeBorder: 'rgba(186, 230, 253, 0.45)',
    chipBg: 'rgba(255, 255, 255, 0.94)',
    chipText: '#0F172A',
    chipBorder: 'rgba(255, 255, 255, 0.75)',
    mascotKey: 'van-hoa',
    mascotImage: '/assets/mascots/seasonal/mascot-van-hoa.png',
    patternType: 'culture',
  },
  normal: {
    id: 'normal',
    isHoliday: false,
    isLight: true,
    badgeText: 'Trung tâm Thắng Tin Học',
    greetingPrefix: null,
    greetingQuote: 'Kiến thức là hành trang theo bạn suốt đời.',
    bgGradient: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 100%)',
    mobileBgGradient: 'linear-gradient(135deg, #22C55E 0%, #16A34A 100%)',
    mobileGradientColors: ['#22C55E', '#16A34A'],
    borderColor: '#BBF7D0',
    textColor: '#065F46',
    subTextColor: '#475569',
    mobileTextColor: '#FFFFFF',
    accentColor: '#16A34A',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#047857',
    badgeBorder: '#BBF7D0',
    chipBg: 'rgba(255, 255, 255, 0.92)',
    chipText: '#334155',
    chipBorder: '#E2E8F0',
    mascotKey: 'normal',
    mascotImage: '/assets/mascots/mascot-graduation.png',
    patternType: 'normal',
  },
};

export function normalizePreviewHolidayKey(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return null;
  return PREVIEW_ALIASES[key] || null;
}

export function resolvePreviewHolidayFromSearch(search = '') {
  try {
    const rawSearch = String(search || '');
    if (!rawSearch) return null;
    const params = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch : `?${rawSearch}`);
    return normalizePreviewHolidayKey(params.get('previewHoliday'));
  } catch {
    return null;
  }
}

export function getVnYmdParts(date = new Date()) {
  const safeDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(safeDate);
  const [yearStr, monthStr, dayStr] = formatted.split('-');
  return {
    ymd: formatted,
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
    mmdd: `${monthStr}-${dayStr}`,
  };
}

export function resolveSeasonalHolidayId(date = new Date(), previewHoliday = null) {
  const preview = normalizePreviewHolidayKey(previewHoliday);
  if (preview) return preview;

  const { ymd, month, day } = getVnYmdParts(date);

  for (const range of LUNAR_HOLIDAY_RANGES.tet) {
    if (ymd >= range.start && ymd <= range.end) return 'tet';
  }
  for (const range of LUNAR_HOLIDAY_RANGES['trung-thu']) {
    if (ymd >= range.start && ymd <= range.end) return 'trung-thu';
  }

  if ((month === 12 && day === 31) || (month === 1 && day >= 1 && day <= 2)) {
    return 'new-year';
  }
  if (month === 3 && (day === 7 || day === 8)) {
    return '8-3';
  }
  if ((month === 4 && (day === 29 || day === 30)) || (month === 5 && day === 1)) {
    return '30-4';
  }
  if (month === 5 && day === 21) {
    return 'van-hoa';
  }
  if (month === 9 && day >= 1 && day <= 3) {
    return '2-9';
  }
  if (month === 11 && day === 20) {
    return '20-11';
  }
  if (month === 11 && day === 19) {
    return '19-11';
  }
  if (month === 12 && day >= 18 && day <= 26) {
    return 'noel';
  }

  return 'normal';
}

/**
 * Lấy cấu hình giao diện banner chào mừng theo ngày hiện tại hoặc ?previewHoliday=...
 * @param {Date} [date]
 * @param {{ previewHoliday?: string | null, isDewSkill?: boolean }} [options]
 */
export function getSeasonalBannerTheme(date = new Date(), options = {}) {
  const safeOpts = options && typeof options === 'object' ? options : {};
  const holidayId = resolveSeasonalHolidayId(date, safeOpts.previewHoliday);
  const base = SEASONAL_THEMES[holidayId] || SEASONAL_THEMES.normal;
  if (!base.isHoliday && safeOpts.isDewSkill) {
    return {
      ...base,
      badgeText: 'DewSkill',
    };
  }
  return { ...base };
}
