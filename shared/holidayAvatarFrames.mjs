/**
 * Cấu hình Khung Avatar Ngày Lễ (9 dịp lễ chính thức tại Việt Nam, 2026–2030).
 * Thiết kế kiểu viền nổi 3D 2 lớp + chi tiết lễ hội góc bo tròn,
 * đồng thời sẵn sàng thay thế bằng ảnh PNG nền trong suốt do admin gửi sau.
 */

export const HOLIDAY_AVATAR_FRAME_IDS = [
  'tet-duong-lich',
  'tet-nguyen-dan',
  'gio-to-hung-vuong',
  'giai-phong-mien-nam',
  'quoc-te-lao-dong',
  'thuong-binh-liet-si',
  'quoc-khanh',
  'nha-giao-viet-nam',
  'van-hoa-viet-nam',
];

export const LUNAR_AVATAR_FRAME_RANGES = {
  'tet-nguyen-dan': [
    // 26 Tết → Mùng 7 Tết (Mùng 1: 17/02/2026, 06/02/2027, 26/01/2028, 13/02/2029, 03/02/2030)
    { start: '2026-02-13', end: '2026-02-23' },
    { start: '2027-02-02', end: '2027-02-12' },
    { start: '2028-01-22', end: '2028-02-01' },
    { start: '2029-02-09', end: '2029-02-19' },
    { start: '2030-01-30', end: '2030-02-09' },
  ],
  'gio-to-hung-vuong': [
    // 09–10/03 Âm lịch (Mùng 10/3 ÂL: 26/04/2026, 16/04/2027, 04/04/2028, 23/04/2029, 12/04/2030)
    { start: '2026-04-25', end: '2026-04-26' },
    { start: '2027-04-15', end: '2027-04-16' },
    { start: '2028-04-03', end: '2028-04-04' },
    { start: '2029-04-22', end: '2029-04-23' },
    { start: '2030-04-11', end: '2030-04-12' },
  ],
};

export const HOLIDAY_AVATAR_FRAMES = {
  'tet-duong-lich': {
    id: 'tet-duong-lich',
    order: 1,
    name: 'Tết Dương lịch',
    shortLabel: 'Tết Dương lịch',
    dateSummary: '31/12 – 02/01',
    calendarType: 'solar',
    fileName: 'frame-tet-duong-lich.png',
    imagePath: '/assets/avatar-frames/frame-tet-duong-lich.png',
    hasCustomAsset: true,
    frameScale: 1.49,
    offsetX: 0.4,
    offsetY: 3.9,
    palette: {
      ringStart: '#38BDF8',
      ringMid: '#0284C7',
      ringEnd: '#1D4ED8',
      trimLight: '#FDE68A',
      trimDark: '#D97706',
      glow: 'rgba(56, 189, 248, 0.35)',
      accent: '#FACC15',
    },
    ornamentType: 'tet-duong-lich',
  },
  'tet-nguyen-dan': {
    id: 'tet-nguyen-dan',
    order: 2,
    name: 'Tết Nguyên Đán',
    shortLabel: 'Tết Nguyên Đán',
    dateSummary: '26 Tết – Mùng 7 ÂL',
    calendarType: 'lunar',
    fileName: 'frame-tet-nguyen-dan.png',
    imagePath: '/assets/avatar-frames/frame-tet-nguyen-dan.png',
    hasCustomAsset: true,
    frameScale: 1.6,
    offsetX: -0.2,
    offsetY: 10.3,
    palette: {
      ringStart: '#EF4444',
      ringMid: '#DC2626',
      ringEnd: '#991B1B',
      trimLight: '#FDE047',
      trimDark: '#B45309',
      glow: 'rgba(239, 68, 68, 0.36)',
      accent: '#FACC15',
    },
    ornamentType: 'tet-nguyen-dan',
  },
  'gio-to-hung-vuong': {
    id: 'gio-to-hung-vuong',
    order: 3,
    name: 'Giỗ Tổ Hùng Vương',
    shortLabel: 'Giỗ Tổ 10/3',
    dateSummary: '09/03 – 10/03 ÂL',
    calendarType: 'lunar',
    fileName: 'frame-gio-to-hung-vuong.png',
    imagePath: '/assets/avatar-frames/frame-gio-to-hung-vuong.png',
    hasCustomAsset: true,
    frameScale: 1.53,
    offsetX: -3,
    offsetY: 7.7,
    palette: {
      ringStart: '#F59E0B',
      ringMid: '#B45309',
      ringEnd: '#78350F',
      trimLight: '#FEF08A',
      trimDark: '#92400E',
      glow: 'rgba(245, 158, 11, 0.34)',
      accent: '#DC2626',
    },
    ornamentType: 'gio-to-hung-vuong',
  },
  'giai-phong-mien-nam': {
    id: 'giai-phong-mien-nam',
    order: 4,
    name: 'Ngày Giải phóng miền Nam',
    shortLabel: 'Lễ 30/4',
    dateSummary: '29/04 – 30/04',
    calendarType: 'solar',
    fileName: 'frame-giai-phong-mien-nam.png',
    imagePath: '/assets/avatar-frames/frame-giai-phong-mien-nam.png',
    hasCustomAsset: true,
    frameScale: 1.52,
    offsetX: -5.1,
    offsetY: 2.7,
    palette: {
      ringStart: '#EF4444',
      ringMid: '#B91C1C',
      ringEnd: '#7F1D1D',
      trimLight: '#FDE047',
      trimDark: '#CA8A04',
      glow: 'rgba(220, 38, 38, 0.35)',
      accent: '#FACC15',
    },
    ornamentType: 'giai-phong-mien-nam',
  },
  'quoc-te-lao-dong': {
    id: 'quoc-te-lao-dong',
    order: 5,
    name: 'Ngày Quốc tế Lao động',
    shortLabel: 'Lễ 1/5',
    dateSummary: '01/05',
    calendarType: 'solar',
    fileName: 'frame-quoc-te-lao-dong.png',
    imagePath: '/assets/avatar-frames/frame-quoc-te-lao-dong.png',
    hasCustomAsset: true,
    frameScale: 1.58,
    offsetX: 0.6,
    offsetY: 5.1,
    palette: {
      ringStart: '#FB923C',
      ringMid: '#EA580C',
      ringEnd: '#9A3412',
      trimLight: '#FEF08A',
      trimDark: '#C2410C',
      glow: 'rgba(234, 88, 12, 0.34)',
      accent: '#FACC15',
    },
    ornamentType: 'quoc-te-lao-dong',
  },
  'thuong-binh-liet-si': {
    id: 'thuong-binh-liet-si',
    order: 6,
    name: 'Ngày Thương binh Liệt sĩ',
    shortLabel: 'Ngày 27/7',
    dateSummary: '26/07 – 27/07',
    calendarType: 'solar',
    fileName: 'frame-thuong-binh-liet-si.png',
    imagePath: '/assets/avatar-frames/frame-thuong-binh-liet-si.png',
    hasCustomAsset: true,
    frameScale: 1.56,
    offsetX: -0.3,
    offsetY: 10.6,
    palette: {
      ringStart: '#FBBF24',
      ringMid: '#D97706',
      ringEnd: '#991B1B',
      trimLight: '#FEF9C3',
      trimDark: '#92400E',
      glow: 'rgba(217, 119, 6, 0.34)',
      accent: '#F472B6',
    },
    ornamentType: 'thuong-binh-liet-si',
  },
  'quoc-khanh': {
    id: 'quoc-khanh',
    order: 7,
    name: 'Ngày Quốc khánh',
    shortLabel: 'Quốc khánh 2/9',
    dateSummary: '01/09 – 03/09',
    calendarType: 'solar',
    fileName: 'frame-quoc-khanh.png',
    imagePath: '/assets/avatar-frames/frame-quoc-khanh.png',
    hasCustomAsset: true,
    frameScale: 1.51,
    offsetX: -7.1,
    offsetY: -0.2,
    palette: {
      ringStart: '#F87171',
      ringMid: '#DC2626',
      ringEnd: '#991B1B',
      trimLight: '#FEF08A',
      trimDark: '#B45309',
      glow: 'rgba(220, 38, 38, 0.38)',
      accent: '#FACC15',
    },
    ornamentType: 'quoc-khanh',
  },
  'nha-giao-viet-nam': {
    id: 'nha-giao-viet-nam',
    order: 8,
    name: 'Ngày Nhà giáo Việt Nam',
    shortLabel: 'Nhà giáo 20/11',
    dateSummary: '19/11 – 20/11',
    calendarType: 'solar',
    fileName: 'frame-nha-giao-viet-nam.png',
    imagePath: '/assets/avatar-frames/frame-nha-giao-viet-nam.png',
    hasCustomAsset: true,
    frameScale: 1.49,
    offsetX: -1.6,
    offsetY: 2.7,
    palette: {
      ringStart: '#34D399',
      ringMid: '#16A34A',
      ringEnd: '#166534',
      trimLight: '#FDE68A',
      trimDark: '#B45309',
      glow: 'rgba(22, 163, 74, 0.34)',
      accent: '#F472B6',
    },
    ornamentType: 'nha-giao-viet-nam',
  },
  'van-hoa-viet-nam': {
    id: 'van-hoa-viet-nam',
    order: 9,
    name: 'Ngày Văn hóa Việt Nam',
    shortLabel: 'Văn hóa 24/11',
    dateSummary: '23/11 – 24/11',
    calendarType: 'solar',
    fileName: 'frame-van-hoa-viet-nam.png',
    imagePath: '/assets/avatar-frames/frame-van-hoa-viet-nam.png',
    hasCustomAsset: true,
    frameScale: 1.6,
    offsetX: -3.1,
    offsetY: 8.4,
    palette: {
      ringStart: '#2DD4BF',
      ringMid: '#0D9488',
      ringEnd: '#0F766E',
      trimLight: '#FDE68A',
      trimDark: '#B45309',
      glow: 'rgba(13, 148, 136, 0.35)',
      accent: '#F472B6',
    },
    ornamentType: 'van-hoa-viet-nam',
  },
};

export const HOLIDAY_AVATAR_FRAME_LIST = HOLIDAY_AVATAR_FRAME_IDS.map((id) => HOLIDAY_AVATAR_FRAMES[id]);

const FRAME_KEY_ALIASES = {
  'tet-duong-lich': 'tet-duong-lich',
  'tet-duong': 'tet-duong-lich',
  'new-year': 'tet-duong-lich',
  newyear: 'tet-duong-lich',
  '1-1': 'tet-duong-lich',
  '01-01': 'tet-duong-lich',

  'tet-nguyen-dan': 'tet-nguyen-dan',
  tet: 'tet-nguyen-dan',
  'tet-am': 'tet-nguyen-dan',
  lunar: 'tet-nguyen-dan',

  'gio-to-hung-vuong': 'gio-to-hung-vuong',
  'gio-to': 'gio-to-hung-vuong',
  'hung-vuong': 'gio-to-hung-vuong',
  '10-3': 'gio-to-hung-vuong',
  '10-03': 'gio-to-hung-vuong',

  'giai-phong-mien-nam': 'giai-phong-mien-nam',
  'giai-phong': 'giai-phong-mien-nam',
  '30-4': 'giai-phong-mien-nam',
  '30-04': 'giai-phong-mien-nam',

  'quoc-te-lao-dong': 'quoc-te-lao-dong',
  'lao-dong': 'quoc-te-lao-dong',
  '1-5': 'quoc-te-lao-dong',
  '01-05': 'quoc-te-lao-dong',

  'thuong-binh-liet-si': 'thuong-binh-liet-si',
  'thuong-binh': 'thuong-binh-liet-si',
  'liet-si': 'thuong-binh-liet-si',
  '27-7': 'thuong-binh-liet-si',
  '27-07': 'thuong-binh-liet-si',

  'quoc-khanh': 'quoc-khanh',
  '2-9': 'quoc-khanh',
  '02-09': 'quoc-khanh',

  'nha-giao-viet-nam': 'nha-giao-viet-nam',
  'nha-giao': 'nha-giao-viet-nam',
  '20-11': 'nha-giao-viet-nam',
  teacher: 'nha-giao-viet-nam',

  'van-hoa-viet-nam': 'van-hoa-viet-nam',
  'van-hoa': 'van-hoa-viet-nam',
  vanhoa: 'van-hoa-viet-nam',
  '24-11': 'van-hoa-viet-nam',
  culture: 'van-hoa-viet-nam',

  none: 'none',
  normal: 'none',
  off: 'none',
  default: 'none',
};

export function normalizeHolidayFrameKey(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[\s_/]+/g, '-');
  return FRAME_KEY_ALIASES[cleaned] || null;
}

export function resolvePreviewFrameFromSearch(search = '') {
  if (!search || typeof search !== 'string') return null;
  try {
    const query = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(query);
    const explicitFrame = params.get('previewFrame');
    if (explicitFrame) {
      const normalized = normalizeHolidayFrameKey(explicitFrame);
      if (normalized) return normalized;
    }
    const holidayParam = params.get('previewHoliday');
    if (holidayParam) {
      const normalized = normalizeHolidayFrameKey(holidayParam);
      if (normalized) return normalized;
    }
  } catch {
    return null;
  }
  return null;
}

function getVietnamDateParts(date = new Date()) {
  const target = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const iso = fmt.format(target); // YYYY-MM-DD
  return {
    iso,
    mmdd: iso.slice(5),
  };
}

function isIsoInRanges(iso, ranges) {
  return Array.isArray(ranges) && ranges.some((r) => iso >= r.start && iso <= r.end);
}

export function resolveActiveHolidayFrameId(date = new Date(), previewFrame = null) {
  const previewKey = normalizeHolidayFrameKey(previewFrame);
  if (previewKey === 'none') return null;
  if (previewKey && HOLIDAY_AVATAR_FRAMES[previewKey]) return previewKey;

  const { iso, mmdd } = getVietnamDateParts(date);

  if (isIsoInRanges(iso, LUNAR_AVATAR_FRAME_RANGES['tet-nguyen-dan'])) return 'tet-nguyen-dan';
  if (mmdd === '12-31' || mmdd === '01-01' || mmdd === '01-02') return 'tet-duong-lich';
  if (isIsoInRanges(iso, LUNAR_AVATAR_FRAME_RANGES['gio-to-hung-vuong'])) return 'gio-to-hung-vuong';
  if (mmdd === '04-29' || mmdd === '04-30') return 'giai-phong-mien-nam';
  if (mmdd === '05-01') return 'quoc-te-lao-dong';
  if (mmdd === '07-26' || mmdd === '07-27') return 'thuong-binh-liet-si';
  if (mmdd >= '09-01' && mmdd <= '09-03') return 'quoc-khanh';
  if (mmdd === '11-19' || mmdd === '11-20') return 'nha-giao-viet-nam';
  if (mmdd === '11-23' || mmdd === '11-24') return 'van-hoa-viet-nam';

  return null;
}

export function getActiveHolidayAvatarFrame(date = new Date(), options = {}) {
  const previewFrame = options && typeof options === 'object' ? options.previewFrame : null;
  const id = resolveActiveHolidayFrameId(date, previewFrame);
  if (!id || !HOLIDAY_AVATAR_FRAMES[id]) return null;
  return {
    ...HOLIDAY_AVATAR_FRAMES[id],
    palette: { ...HOLIDAY_AVATAR_FRAMES[id].palette },
  };
}
