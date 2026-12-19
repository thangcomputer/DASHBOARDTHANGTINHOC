/**
 * Cấu hình chủ đề Banner chào mừng theo ngày (ngày thường & các dịp lễ 2026–2030).
 * Dùng chung cho Web App (ESM) và Mobile App (Metro / TypeScript).
 */
import {
  BANNER_TO_AVATAR_FRAME_ID,
  isYmdWithinRange,
  sanitizeSeasonalConfig,
  shiftYmd,
} from './seasonalConfig.mjs';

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

const LUNAR_EXTRA_RANGES = {
  'gio-to-hung-vuong': [
    { start: '2026-04-25', end: '2026-04-26' },
    { start: '2027-04-15', end: '2027-04-16' },
    { start: '2028-04-03', end: '2028-04-04' },
    { start: '2029-04-22', end: '2029-04-23' },
    { start: '2030-04-11', end: '2030-04-12' },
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
  '24-11': 'van-hoa',
  culture: 'van-hoa',
  'gio-to-hung-vuong': 'gio-to-hung-vuong',
  'gio-to': 'gio-to-hung-vuong',
  'hung-vuong': 'gio-to-hung-vuong',
  '10-3': 'gio-to-hung-vuong',
  '10-03': 'gio-to-hung-vuong',
  'quoc-te-lao-dong': 'quoc-te-lao-dong',
  'lao-dong': 'quoc-te-lao-dong',
  '1-5': 'quoc-te-lao-dong',
  '01-05': 'quoc-te-lao-dong',
  'thuong-binh-liet-si': 'thuong-binh-liet-si',
  'thuong-binh': 'thuong-binh-liet-si',
  'liet-si': 'thuong-binh-liet-si',
  '27-7': 'thuong-binh-liet-si',
  '27-07': 'thuong-binh-liet-si',
  normal: 'normal',
  default: 'normal',
};

export const SEASONAL_THEMES = {
  tet: {
    id: 'tet',
    isHoliday: true,
    isLight: true,
    badgeText: 'Chúc Mừng Năm Mới · Tết Nguyên Đán',
    greetingPrefix: 'Chào năm mới',
    greetingQuote: 'Năm mới bứt phá kỹ năng Tin học cùng Thắng Tin Học!',
    bgGradient: 'linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 55%, #FDE68A 100%)',
    pastelGradientColors: ['#FFFBEB', '#FEF3C7', '#FDE68A'],
    mobileBgGradient: 'linear-gradient(135deg, #B91C1C 0%, #DC2626 55%, #D97706 100%)',
    mobileGradientColors: ['#B91C1C', '#DC2626', '#D97706'],
    borderColor: '#FCD34D',
    textColor: '#064E3B',
    subTextColor: '#78350F',
    mobileTextColor: '#FFFFFF',
    accentColor: '#D97706',
    badgeBg: 'rgba(255, 251, 235, 0.92)',
    badgeTextColor: '#064E3B',
    badgeBorder: '#FDE68A',
    chipBg: '#FFFFFF',
    chipText: '#064E3B',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Chúc Mừng Năm Mới',
    holidayPillEmoji: '🧨',
    holidayPillBg: 'linear-gradient(135deg, #B91C1C 0%, #991B1B 100%)',
    holidayPillTextColor: '#FEF3C7',
    holidayPillBorder: '#F59E0B',
    ringColor: 'rgba(245, 158, 11, 0.22)',
    ringFill: 'rgba(253, 230, 138, 0.35)',
    practiceTileBg: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
    practiceTileBorder: '#F59E0B',
    practiceBadgeBg: '#FEF2F2',
    practiceBadgeText: '#B91C1C',
    practiceBadgeBorder: '#FECACA',
    mascotKey: 'tet',
    mascotImage: '/assets/mascots/seasonal/mascot-tet.png',
    patternType: 'tet',
  },
  'new-year': {
    id: 'new-year',
    isHoliday: true,
    isLight: true,
    badgeText: 'Chúc Mừng Năm Mới · 01/01',
    greetingPrefix: 'Chúc mừng năm mới',
    greetingQuote: 'Khởi đầu năm mới tràn đầy năng lượng và bứt phá mục tiêu!',
    bgGradient: 'linear-gradient(135deg, #F0F9FF 0%, #E0F2FE 55%, #DBEAFE 100%)',
    pastelGradientColors: ['#F0F9FF', '#E0F2FE', '#DBEAFE'],
    mobileBgGradient: 'linear-gradient(135deg, #1D4ED8 0%, #0284C7 100%)',
    mobileGradientColors: ['#1D4ED8', '#0284C7'],
    borderColor: '#BAE6FD',
    textColor: '#064E3B',
    subTextColor: '#1E3A8A',
    mobileTextColor: '#FFFFFF',
    accentColor: '#0284C7',
    badgeBg: 'rgba(240, 249, 255, 0.92)',
    badgeTextColor: '#0C4A6E',
    badgeBorder: '#BAE6FD',
    chipBg: '#FFFFFF',
    chipText: '#0F172A',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Chào Năm Mới',
    holidayPillEmoji: '🎉',
    holidayPillBg: 'linear-gradient(135deg, #1D4ED8 0%, #0369A1 100%)',
    holidayPillTextColor: '#FEF9C3',
    holidayPillBorder: '#FACC15',
    ringColor: 'rgba(56, 189, 248, 0.2)',
    ringFill: 'rgba(224, 242, 254, 0.55)',
    practiceTileBg: 'linear-gradient(135deg, #E0F2FE 0%, #BAE6FD 100%)',
    practiceTileBorder: '#7DD3FC',
    practiceBadgeBg: '#EFF6FF',
    practiceBadgeText: '#1D4ED8',
    practiceBadgeBorder: '#BFDBFE',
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
    bgGradient: 'linear-gradient(135deg, #FFF1F2 0%, #FCE7F3 60%, #FBCFE8 100%)',
    pastelGradientColors: ['#FFF1F2', '#FCE7F3', '#FBCFE8'],
    mobileBgGradient: 'linear-gradient(135deg, #EC4899 0%, #DB2777 100%)',
    mobileGradientColors: ['#EC4899', '#DB2777'],
    borderColor: '#FBCFE8',
    textColor: '#831843',
    subTextColor: '#9D174D',
    mobileTextColor: '#FFFFFF',
    accentColor: '#DB2777',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#831843',
    badgeBorder: '#F9A8D4',
    chipBg: '#FFFFFF',
    chipText: '#831843',
    chipBorder: '#FBCFE8',
    holidayPillText: 'Chúc mừng Ngày 8/3',
    holidayPillEmoji: '💐',
    holidayPillBg: 'linear-gradient(135deg, #F43F5E 0%, #DB2777 100%)',
    holidayPillTextColor: '#FFFFFF',
    holidayPillBorder: '#F9A8D4',
    ringColor: 'rgba(244, 114, 182, 0.22)',
    ringFill: 'rgba(252, 231, 243, 0.55)',
    practiceTileBg: 'linear-gradient(135deg, #FCE7F3 0%, #FBCFE8 100%)',
    practiceTileBorder: '#F472B6',
    practiceBadgeBg: '#FDF2F8',
    practiceBadgeText: '#BE185D',
    practiceBadgeBorder: '#FBCFE8',
    mascotKey: '8-3',
    mascotImage: '/assets/mascots/seasonal/mascot-8-3.png',
    patternType: 'blossom',
  },
  '30-4': {
    id: '30-4',
    isHoliday: true,
    isLight: true,
    badgeText: 'Mừng Đại Lễ 30/4',
    greetingPrefix: null,
    greetingQuote: 'Tự hào truyền thống – vững bước chinh phục tri thức số hôm nay!',
    bgGradient: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 55%, #FEE2E2 100%)',
    pastelGradientColors: ['#FFF7ED', '#FFEDD5', '#FEE2E2'],
    mobileBgGradient: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
    mobileGradientColors: ['#DC2626', '#B91C1C'],
    borderColor: '#FED7AA',
    textColor: '#064E3B',
    subTextColor: '#7C2D12',
    mobileTextColor: '#FFFFFF',
    accentColor: '#DC2626',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#9A3412',
    badgeBorder: '#FED7AA',
    chipBg: '#FFFFFF',
    chipText: '#7C2D12',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Mừng Đại Lễ 30/4',
    holidayPillEmoji: '🇻🇳',
    holidayPillBg: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
    holidayPillTextColor: '#FEF9C3',
    holidayPillBorder: '#FACC15',
    ringColor: 'rgba(248, 113, 113, 0.18)',
    ringFill: 'rgba(254, 215, 170, 0.4)',
    practiceTileBg: 'linear-gradient(135deg, #FFEDD5 0%, #FED7AA 100%)',
    practiceTileBorder: '#FB923C',
    practiceBadgeBg: '#FEF2F2',
    practiceBadgeText: '#DC2626',
    practiceBadgeBorder: '#FECACA',
    mascotKey: 'flag',
    mascotImage: '/assets/mascots/seasonal/mascot-flag.png',
    patternType: 'star',
  },
  '2-9': {
    id: '2-9',
    isHoliday: true,
    isLight: true,
    badgeText: 'Mừng Quốc Khánh 2/9',
    greetingPrefix: null,
    greetingQuote: 'Mừng Quốc Khánh 2/9 – học tập hăng say, làm chủ kỹ năng số!',
    bgGradient: 'linear-gradient(135deg, #FEF2F2 0%, #FFEDD5 55%, #FEF3C7 100%)',
    pastelGradientColors: ['#FEF2F2', '#FFEDD5', '#FEF3C7'],
    mobileBgGradient: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)',
    mobileGradientColors: ['#DC2626', '#B91C1C'],
    borderColor: '#FECACA',
    textColor: '#064E3B',
    subTextColor: '#7F1D1D',
    mobileTextColor: '#FFFFFF',
    accentColor: '#DC2626',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#991B1B',
    badgeBorder: '#FECACA',
    chipBg: '#FFFFFF',
    chipText: '#7F1D1D',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Mừng Quốc Khánh 2/9',
    holidayPillEmoji: '🇻🇳',
    holidayPillBg: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
    holidayPillTextColor: '#FEF08A',
    holidayPillBorder: '#FACC15',
    ringColor: 'rgba(239, 68, 68, 0.18)',
    ringFill: 'rgba(254, 226, 226, 0.45)',
    practiceTileBg: 'linear-gradient(135deg, #FEE2E2 0%, #FED7AA 100%)',
    practiceTileBorder: '#F87171',
    practiceBadgeBg: '#FEF2F2',
    practiceBadgeText: '#B91C1C',
    practiceBadgeBorder: '#FECACA',
    mascotKey: '2-9',
    mascotImage: '/assets/mascots/seasonal/mascot-2-9.png',
    patternType: 'star',
  },
  'trung-thu': {
    id: 'trung-thu',
    isHoliday: true,
    isLight: true,
    badgeText: 'Vui Tết Trung Thu',
    greetingPrefix: null,
    greetingQuote: 'Đêm rằm tỏa sáng – cùng Thắng Tin Học rèn luyện thật vui nhé!',
    bgGradient: 'linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 55%, #E0E7FF 100%)',
    pastelGradientColors: ['#F5F3FF', '#EDE9FE', '#E0E7FF'],
    mobileBgGradient: 'linear-gradient(135deg, #312E81 0%, #4338CA 100%)',
    mobileGradientColors: ['#312E81', '#4338CA'],
    borderColor: '#DDD6FE',
    textColor: '#064E3B',
    subTextColor: '#3730A3',
    mobileTextColor: '#FFFFFF',
    accentColor: '#4F46E5',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#312E81',
    badgeBorder: '#DDD6FE',
    chipBg: '#FFFFFF',
    chipText: '#312E81',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Vui Tết Trung Thu',
    holidayPillEmoji: '🏮',
    holidayPillBg: 'linear-gradient(135deg, #4338CA 0%, #312E81 100%)',
    holidayPillTextColor: '#FEF3C7',
    holidayPillBorder: '#F59E0B',
    ringColor: 'rgba(129, 140, 248, 0.22)',
    ringFill: 'rgba(224, 231, 255, 0.5)',
    practiceTileBg: 'linear-gradient(135deg, #EDE9FE 0%, #DDD6FE 100%)',
    practiceTileBorder: '#A78BFA',
    practiceBadgeBg: '#EEF2FF',
    practiceBadgeText: '#4338CA',
    practiceBadgeBorder: '#C7D2FE',
    mascotKey: 'trung-thu',
    mascotImage: '/assets/mascots/seasonal/mascot-trung-thu.png',
    patternType: 'lantern',
  },
  '19-11': {
    id: '19-11',
    isHoliday: true,
    isLight: true,
    badgeText: 'Chúc Mừng Ngày Quốc Tế Đàn Ông 19/11',
    greetingPrefix: null,
    greetingQuote: 'Bản lĩnh, vững vàng và không ngừng nâng tầm kỹ năng mỗi ngày!',
    bgGradient: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 55%, #E0E7FF 100%)',
    pastelGradientColors: ['#F8FAFC', '#EFF6FF', '#E0E7FF'],
    mobileBgGradient: 'linear-gradient(135deg, #1E3A8A 0%, #0F172A 100%)',
    mobileGradientColors: ['#1E3A8A', '#0F172A'],
    borderColor: '#CBD5E1',
    textColor: '#064E3B',
    subTextColor: '#1E3A8A',
    mobileTextColor: '#FFFFFF',
    accentColor: '#1E40AF',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#1E3A8A',
    badgeBorder: '#CBD5E1',
    chipBg: '#FFFFFF',
    chipText: '#0F172A',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Chúc mừng 19/11',
    holidayPillEmoji: '💼',
    holidayPillBg: 'linear-gradient(135deg, #1E3A8A 0%, #0F172A 100%)',
    holidayPillTextColor: '#F8FAFC',
    holidayPillBorder: '#94A3B8',
    ringColor: 'rgba(59, 130, 246, 0.16)',
    ringFill: 'rgba(219, 234, 254, 0.45)',
    practiceTileBg: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)',
    practiceTileBorder: '#93C5FD',
    practiceBadgeBg: '#EFF6FF',
    practiceBadgeText: '#1E40AF',
    practiceBadgeBorder: '#BFDBFE',
    mascotKey: '19-11',
    mascotImage: '/assets/mascots/seasonal/mascot-19-11.png',
    patternType: 'gentleman',
  },
  '20-11': {
    id: '20-11',
    isHoliday: true,
    isLight: true,
    badgeText: 'Tri Ân Ngày Nhà Giáo Việt Nam 20/11',
    greetingPrefix: null,
    greetingQuote: 'Gửi trọn lời tri ân tới thầy cô – những người truyền lửa tri thức!',
    bgGradient: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 55%, #D1FAE5 100%)',
    pastelGradientColors: ['#F0FDF4', '#ECFDF5', '#D1FAE5'],
    mobileBgGradient: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
    mobileGradientColors: ['#16A34A', '#15803D'],
    borderColor: '#A7F3D0',
    textColor: '#064E3B',
    subTextColor: '#15803D',
    mobileTextColor: '#FFFFFF',
    accentColor: '#16A34A',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#065F46',
    badgeBorder: '#A7F3D0',
    chipBg: '#FFFFFF',
    chipText: '#065F46',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Chúc mừng 20/11',
    holidayPillEmoji: '💐',
    holidayPillBg: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
    holidayPillTextColor: '#FEF3C7',
    holidayPillBorder: '#86EFAC',
    ringColor: 'rgba(16, 185, 129, 0.2)',
    ringFill: 'rgba(209, 250, 229, 0.5)',
    practiceTileBg: 'linear-gradient(135deg, #DCFCE7 0%, #BBF7D0 100%)',
    practiceTileBorder: '#4ADE80',
    practiceBadgeBg: '#ECFDF5',
    practiceBadgeText: '#047857',
    practiceBadgeBorder: '#A7F3D0',
    mascotKey: '20-11',
    mascotImage: '/assets/mascots/seasonal/mascot-20-11.png',
    patternType: 'teacher',
  },
  noel: {
    id: 'noel',
    isHoliday: true,
    isLight: true,
    badgeText: 'Giáng Sinh An Lành',
    greetingPrefix: null,
    greetingQuote: 'Mùa Giáng Sinh ấm áp – giữ chuỗi học đều mỗi ngày nhé!',
    bgGradient: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 60%, #DCFCE7 100%)',
    pastelGradientColors: ['#F0FDF4', '#ECFDF5', '#DCFCE7'],
    mobileBgGradient: 'linear-gradient(135deg, #14532D 0%, #15803D 58%, #B91C1C 100%)',
    mobileGradientColors: ['#14532D', '#15803D', '#B91C1C'],
    borderColor: '#BBF7D0',
    textColor: '#064E3B',
    subTextColor: '#166534',
    mobileTextColor: '#FFFFFF',
    accentColor: '#15803D',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#065F46',
    badgeBorder: '#BBF7D0',
    chipBg: '#FFFFFF',
    chipText: '#14532D',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Giáng Sinh An Lành',
    holidayPillEmoji: '🎄',
    holidayPillBg: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
    holidayPillTextColor: '#FFFFFF',
    holidayPillBorder: '#F87171',
    ringColor: 'rgba(34, 197, 94, 0.2)',
    ringFill: 'rgba(220, 252, 231, 0.5)',
    practiceTileBg: 'linear-gradient(135deg, #DCFCE7 0%, #FEE2E2 100%)',
    practiceTileBorder: '#86EFAC',
    practiceBadgeBg: '#FEF2F2',
    practiceBadgeText: '#B91C1C',
    practiceBadgeBorder: '#FECACA',
    mascotKey: 'noel',
    mascotImage: '/assets/mascots/seasonal/mascot-noel.png',
    patternType: 'snow',
  },
  'van-hoa': {
    id: 'van-hoa',
    isHoliday: true,
    isLight: true,
    badgeText: 'Ngày Hội Văn Hóa',
    greetingPrefix: null,
    greetingQuote: 'Lan tỏa bản sắc văn hóa Việt – tự tin hội nhập cùng công nghệ!',
    bgGradient: 'linear-gradient(135deg, #F0FDF4 0%, #ECFEFF 55%, #CCFBF1 100%)',
    pastelGradientColors: ['#F0FDF4', '#ECFEFF', '#CCFBF1'],
    mobileBgGradient: 'linear-gradient(135deg, #0284C7 0%, #0D9488 100%)',
    mobileGradientColors: ['#0284C7', '#0D9488'],
    borderColor: '#99F6E4',
    textColor: '#064E3B',
    subTextColor: '#115E59',
    mobileTextColor: '#FFFFFF',
    accentColor: '#0D9488',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#0F766E',
    badgeBorder: '#99F6E4',
    chipBg: '#FFFFFF',
    chipText: '#0F172A',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Ngày Hội Văn Hóa',
    holidayPillEmoji: '🪷',
    holidayPillBg: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)',
    holidayPillTextColor: '#FFFFFF',
    holidayPillBorder: '#5EEAD4',
    ringColor: 'rgba(20, 184, 166, 0.2)',
    ringFill: 'rgba(204, 251, 241, 0.48)',
    practiceTileBg: 'linear-gradient(135deg, #CCFBF1 0%, #A7F3D0 100%)',
    practiceTileBorder: '#2DD4BF',
    practiceBadgeBg: '#F0FDFA',
    practiceBadgeText: '#0F766E',
    practiceBadgeBorder: '#99F6E4',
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
    bgGradient: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 55%, #DCFCE7 100%)',
    pastelGradientColors: ['#F0FDF4', '#ECFDF5', '#DCFCE7'],
    mobileBgGradient: 'linear-gradient(135deg, #22C55E 0%, #16A34A 100%)',
    mobileGradientColors: ['#22C55E', '#16A34A'],
    borderColor: '#BBF7D0',
    textColor: '#064E3B',
    subTextColor: '#475569',
    mobileTextColor: '#FFFFFF',
    accentColor: '#16A34A',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#047857',
    badgeBorder: '#BBF7D0',
    chipBg: '#FFFFFF',
    chipText: '#334155',
    chipBorder: '#E2E8F0',
    holidayPillText: null,
    holidayPillEmoji: null,
    holidayPillBg: null,
    holidayPillTextColor: null,
    holidayPillBorder: null,
    ringColor: 'rgba(16, 185, 129, 0.16)',
    ringFill: 'rgba(220, 252, 231, 0.5)',
    practiceTileBg: 'linear-gradient(135deg, #E0F2FE 0%, #ECFDF5 100%)',
    practiceTileBorder: '#BAE6FD',
    practiceBadgeBg: '#ECFDF5',
    practiceBadgeText: '#047857',
    practiceBadgeBorder: '#A7F3D0',
    mascotKey: 'normal',
    mascotImage: '/assets/mascots/seasonal/mascot-normal.png',
    patternType: 'normal',
  },
};

export const EXTRA_HOLIDAY_BANNER_THEMES = {
  'gio-to-hung-vuong': {
    id: 'gio-to-hung-vuong',
    isHoliday: true,
    isLight: true,
    badgeText: 'Giỗ Tổ Hùng Vương · 10/3 Âm lịch',
    greetingPrefix: null,
    greetingQuote: 'Hướng về cội nguồn – vững bước tri thức, rèn luyện mỗi ngày!',
    bgGradient: 'linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 55%, #FDE68A 100%)',
    pastelGradientColors: ['#FFFBEB', '#FEF3C7', '#FDE68A'],
    mobileBgGradient: 'linear-gradient(135deg, #B45309 0%, #78350F 100%)',
    mobileGradientColors: ['#B45309', '#78350F'],
    borderColor: '#FCD34D',
    textColor: '#064E3B',
    subTextColor: '#78350F',
    mobileTextColor: '#FFFFFF',
    accentColor: '#B45309',
    badgeBg: 'rgba(255, 251, 235, 0.92)',
    badgeTextColor: '#78350F',
    badgeBorder: '#FDE68A',
    chipBg: '#FFFFFF',
    chipText: '#78350F',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Giỗ Tổ Hùng Vương 10/3',
    holidayPillEmoji: '🪷',
    holidayPillBg: 'linear-gradient(135deg, #B45309 0%, #78350F 100%)',
    holidayPillTextColor: '#FEF3C7',
    holidayPillBorder: '#F59E0B',
    ringColor: 'rgba(217, 119, 6, 0.2)',
    ringFill: 'rgba(253, 230, 138, 0.42)',
    practiceTileBg: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
    practiceTileBorder: '#F59E0B',
    practiceBadgeBg: '#FFFBEB',
    practiceBadgeText: '#B45309',
    practiceBadgeBorder: '#FDE68A',
    mascotKey: 'gio-to-hung-vuong',
    mascotImage: '/assets/mascots/seasonal/mascot-van-hoa.png',
    patternType: 'culture',
  },
  'quoc-te-lao-dong': {
    id: 'quoc-te-lao-dong',
    isHoliday: true,
    isLight: true,
    badgeText: 'Mừng Ngày Quốc Tế Lao Động 1/5',
    greetingPrefix: null,
    greetingQuote: 'Chào mừng Ngày Quốc tế Lao động 1/5 – học tập chủ động, tự tin bứt phá!',
    bgGradient: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 55%, #FED7AA 100%)',
    pastelGradientColors: ['#FFF7ED', '#FFEDD5', '#FED7AA'],
    mobileBgGradient: 'linear-gradient(135deg, #EA580C 0%, #9A3412 100%)',
    mobileGradientColors: ['#EA580C', '#9A3412'],
    borderColor: '#FED7AA',
    textColor: '#064E3B',
    subTextColor: '#9A3412',
    mobileTextColor: '#FFFFFF',
    accentColor: '#EA580C',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#9A3412',
    badgeBorder: '#FED7AA',
    chipBg: '#FFFFFF',
    chipText: '#9A3412',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Quốc tế Lao động 1/5',
    holidayPillEmoji: '🚩',
    holidayPillBg: 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)',
    holidayPillTextColor: '#FEF9C3',
    holidayPillBorder: '#FB923C',
    ringColor: 'rgba(234, 88, 12, 0.18)',
    ringFill: 'rgba(254, 215, 170, 0.45)',
    practiceTileBg: 'linear-gradient(135deg, #FFEDD5 0%, #FED7AA 100%)',
    practiceTileBorder: '#FB923C',
    practiceBadgeBg: '#FFF7ED',
    practiceBadgeText: '#C2410C',
    practiceBadgeBorder: '#FED7AA',
    mascotKey: 'quoc-te-lao-dong',
    mascotImage: '/assets/mascots/seasonal/mascot-flag.png',
    patternType: 'star',
  },
  'thuong-binh-liet-si': {
    id: 'thuong-binh-liet-si',
    isHoliday: true,
    isLight: true,
    badgeText: 'Tri Ân Ngày Thương Binh Liệt Sĩ 27/7',
    greetingPrefix: null,
    greetingQuote: 'Uống nước nhớ nguồn – trân trọng tri ân những hy sinh vì Tổ quốc!',
    bgGradient: 'linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 55%, #FEE2E2 100%)',
    pastelGradientColors: ['#FFFBEB', '#FEF3C7', '#FEE2E2'],
    mobileBgGradient: 'linear-gradient(135deg, #D97706 0%, #991B1B 100%)',
    mobileGradientColors: ['#D97706', '#991B1B'],
    borderColor: '#FDE68A',
    textColor: '#064E3B',
    subTextColor: '#92400E',
    mobileTextColor: '#FFFFFF',
    accentColor: '#D97706',
    badgeBg: 'rgba(255, 255, 255, 0.92)',
    badgeTextColor: '#92400E',
    badgeBorder: '#FDE68A',
    chipBg: '#FFFFFF',
    chipText: '#92400E',
    chipBorder: '#E2E8F0',
    holidayPillText: 'Tri Ân 27/7',
    holidayPillEmoji: '🎗️',
    holidayPillBg: 'linear-gradient(135deg, #D97706 0%, #991B1B 100%)',
    holidayPillTextColor: '#FEF9C3',
    holidayPillBorder: '#F59E0B',
    ringColor: 'rgba(217, 119, 6, 0.18)',
    ringFill: 'rgba(254, 243, 199, 0.5)',
    practiceTileBg: 'linear-gradient(135deg, #FEF3C7 0%, #FEE2E2 100%)',
    practiceTileBorder: '#FBBF24',
    practiceBadgeBg: '#FFFBEB',
    practiceBadgeText: '#92400E',
    practiceBadgeBorder: '#FDE68A',
    mascotKey: 'thuong-binh-liet-si',
    mascotImage: '/assets/mascots/seasonal/mascot-flag.png',
    patternType: 'star',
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

function getAudienceTarget(options = {}) {
  if (String(options?.role || '').toLowerCase() === 'teacher') return 'teacher';
  return options?.isDewSkill ? 'dewskill' : 'student';
}

function findMatchingCustomEvent(cfg, ymd, options = {}) {
  const target = getAudienceTarget(options);
  for (const ev of cfg.customEvents || []) {
    if (!ev || ev.enabled === false) continue;
    const targets = Array.isArray(ev.targets) && ev.targets.length ? ev.targets : ['student', 'dewskill', 'teacher'];
    if (!targets.includes(target)) continue;
    if (isYmdWithinRange(ymd, ev.startDate, ev.endDate)) return ev;
  }
  return null;
}

function resolveWithSeasonalConfig(date, cfg, options = {}) {
  const { ymd, year } = getVnYmdParts(date);
  if (cfg.mode === 'normal') return 'normal';

  if (cfg.mode === 'manual') {
    if ((cfg.manualStartDate || cfg.manualEndDate) && !isYmdWithinRange(ymd, cfg.manualStartDate, cfg.manualEndDate)) {
      return 'normal';
    }
    const mid = String(cfg.manualHolidayId || '').trim();
    if (!mid) return 'normal';
    if (SEASONAL_THEMES[mid] || EXTRA_HOLIDAY_BANNER_THEMES[mid]) return mid;
    const customMatch = (cfg.customEvents || []).find((ev) => ev.id === mid);
    return customMatch ? customMatch.id : 'normal';
  }

  // mode === 'auto'
  const activeCustom = findMatchingCustomEvent(cfg, ymd, options);
  if (activeCustom) return activeCustom.id;

  const ovMap = cfg.holidayOverrides || {};
  const builtinCheckOrder = [
    'tet',
    'trung-thu',
    'gio-to-hung-vuong',
    'new-year',
    '8-3',
    '30-4',
    'quoc-te-lao-dong',
    'thuong-binh-liet-si',
    'van-hoa',
    '2-9',
    '20-11',
    '19-11',
    'noel',
  ];

  // Explicit admin startDate/endDate overrides on built-in holidays take precedence
  for (const hid of builtinCheckOrder) {
    const ov = ovMap[hid];
    if (!ov || ov.enabled === false) continue;
    if (ov.startDate || ov.endDate) {
      if (isYmdWithinRange(ymd, ov.startDate, ov.endDate)) return hid;
    }
  }

  const isEnabled = (id) => ovMap[id]?.enabled !== false;
  const leadFor = (id, fallbackDefault = cfg.defaultDaysBefore) => {
    const v = ovMap[id]?.daysBefore;
    return v !== null && v !== undefined && Number.isFinite(Number(v))
      ? Math.max(0, Math.min(14, Math.round(Number(v))))
      : fallbackDefault;
  };

  if (isEnabled('tet')) {
    const tetExtra = Math.max(0, leadFor('tet') - 2);
    for (const range of LUNAR_HOLIDAY_RANGES.tet) {
      if (isYmdWithinRange(ymd, shiftYmd(range.start, -tetExtra), range.end)) return 'tet';
    }
  }

  if (isEnabled('trung-thu')) {
    const ttExtra = Math.max(0, leadFor('trung-thu') - 2);
    for (const range of LUNAR_HOLIDAY_RANGES['trung-thu']) {
      if (isYmdWithinRange(ymd, shiftYmd(range.start, -ttExtra), range.end)) return 'trung-thu';
    }
  }

  if (isEnabled('gio-to-hung-vuong')) {
    const gtExtra = Math.max(0, leadFor('gio-to-hung-vuong') - 1);
    for (const range of LUNAR_EXTRA_RANGES['gio-to-hung-vuong']) {
      if (isYmdWithinRange(ymd, shiftYmd(range.start, -gtExtra), range.end)) return 'gio-to-hung-vuong';
    }
  }

  if (isEnabled('new-year')) {
    const nyLead = Math.max(1, leadFor('new-year'));
    for (const checkYear of [year, year + 1]) {
      if (isYmdWithinRange(ymd, shiftYmd(`${checkYear}-01-01`, -nyLead), `${checkYear}-01-02`)) {
        return 'new-year';
      }
    }
  }

  if (isEnabled('8-3')) {
    const l = leadFor('8-3');
    if (isYmdWithinRange(ymd, shiftYmd(`${year}-03-08`, -l), `${year}-03-08`)) return '8-3';
  }

  if (isEnabled('quoc-te-lao-dong')) {
    if (isYmdWithinRange(ymd, `${year}-05-01`, `${year}-05-01`)) return 'quoc-te-lao-dong';
  }

  if (isEnabled('30-4')) {
    const l = leadFor('30-4');
    const end430 = isEnabled('quoc-te-lao-dong') ? `${year}-04-30` : `${year}-05-01`;
    if (isYmdWithinRange(ymd, shiftYmd(`${year}-04-30`, -l), end430)) return '30-4';
  }

  if (isEnabled('thuong-binh-liet-si')) {
    const l = leadFor('thuong-binh-liet-si');
    if (isYmdWithinRange(ymd, shiftYmd(`${year}-07-27`, -l), `${year}-07-27`)) return 'thuong-binh-liet-si';
  }

  if (isEnabled('van-hoa')) {
    const l = leadFor('van-hoa');
    if (
      isYmdWithinRange(ymd, shiftYmd(`${year}-05-21`, -l), `${year}-05-21`)
      || isYmdWithinRange(ymd, shiftYmd(`${year}-11-24`, -l), `${year}-11-24`)
    ) {
      return 'van-hoa';
    }
  }

  if (isEnabled('2-9')) {
    const l = leadFor('2-9');
    if (isYmdWithinRange(ymd, shiftYmd(`${year}-09-02`, -l), `${year}-09-03`)) return '2-9';
  }

  if (isEnabled('20-11')) {
    if (isYmdWithinRange(ymd, `${year}-11-20`, `${year}-11-21`)) return '20-11';
  }

  if (isEnabled('19-11')) {
    const l = leadFor('19-11');
    if (isYmdWithinRange(ymd, shiftYmd(`${year}-11-19`, -l), `${year}-11-19`)) return '19-11';
  }

  if (isEnabled('noel')) {
    const l = Math.max(7, leadFor('noel'));
    if (isYmdWithinRange(ymd, shiftYmd(`${year}-12-25`, -l), `${year}-12-26`)) return 'noel';
  }

  return 'normal';
}

export function resolveSeasonalHolidayId(
  date = new Date(),
  previewHoliday = null,
  seasonalConfig = null,
  options = {},
) {
  const rawPreview = String(previewHoliday || '').trim();
  const preview = normalizePreviewHolidayKey(rawPreview);
  if (preview) return preview;

  if (rawPreview && seasonalConfig && Array.isArray(seasonalConfig.customEvents)) {
    const customPreview = seasonalConfig.customEvents.find(
      (ev) => ev && ev.id === rawPreview,
    );
    if (customPreview) return customPreview.id;
  }

  if (seasonalConfig && typeof seasonalConfig === 'object') {
    const cfg = sanitizeSeasonalConfig(seasonalConfig);
    return resolveWithSeasonalConfig(date, cfg, options);
  }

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
 * Lấy cấu hình giao diện banner chào mừng theo ngày hiện tại, seasonalConfig từ Admin hoặc ?previewHoliday=...
 * @param {Date} [date]
 * @param {{ previewHoliday?: string | null, isDewSkill?: boolean, role?: string, seasonalConfig?: object | null }} [options]
 */
export function getSeasonalBannerTheme(date = new Date(), options = {}) {
  const safeOpts = options && typeof options === 'object' ? options : {};
  const cfg = safeOpts.seasonalConfig && typeof safeOpts.seasonalConfig === 'object'
    ? sanitizeSeasonalConfig(safeOpts.seasonalConfig)
    : null;
  const holidayId = resolveSeasonalHolidayId(date, safeOpts.previewHoliday, cfg, safeOpts);

  const customEv = cfg && Array.isArray(cfg.customEvents)
    ? cfg.customEvents.find((ev) => ev && ev.id === holidayId)
    : null;

  if (customEv) {
    const presetBase = SEASONAL_THEMES[customEv.themePreset] || SEASONAL_THEMES.tet;
    return {
      ...presetBase,
      id: customEv.id,
      isHoliday: true,
      badgeText: customEv.name || presetBase.badgeText,
      holidayPillText: customEv.holidayPillText || customEv.name || presetBase.holidayPillText,
      holidayPillEmoji: customEv.holidayPillEmoji || presetBase.holidayPillEmoji || '🎉',
      greetingQuote: customEv.greetingQuote || presetBase.greetingQuote,
      customImageUrl: customEv.imageUrl || '',
      mascotImage: customEv.imageUrl || presetBase.mascotImage,
      syncedFrameId: customEv.frameId || BANNER_TO_AVATAR_FRAME_ID[customEv.themePreset] || null,
    };
  }

  const base = SEASONAL_THEMES[holidayId] || EXTRA_HOLIDAY_BANNER_THEMES[holidayId] || SEASONAL_THEMES.normal;
  const overrideFrame = cfg?.holidayOverrides?.[base.id]?.frameId || '';
  const syncedFrameId = overrideFrame || BANNER_TO_AVATAR_FRAME_ID[base.id] || null;

  if (!base.isHoliday && safeOpts.isDewSkill) {
    return {
      ...base,
      badgeText: 'GiaSuTinHoc24h',
      customImageUrl: '',
      syncedFrameId: null,
    };
  }
  return {
    ...base,
    customImageUrl: '',
    syncedFrameId: base.isHoliday ? syncedFrameId : null,
  };
}
