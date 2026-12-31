import { Alert, Platform, Share } from 'react-native';
import { mobileApiRequest } from './apiClient';

export type LinkedTopic = {
  _id: string;
  name: string;
  icon?: string;
  color?: string;
};

export type LinkedCertCourse = {
  _id: string;
  name: string;
  slug?: string;
};

export type GiaSuTinHoc24hClassItem = {
  _id: string;
  id?: string;
  slug?: string;
  name: string;
  code?: string;
  appleProductId?: string;
  googleProductId?: string;
  tier: string;
  level?: 'basic' | 'intermediate' | 'advanced' | string;
  grade?: number | null;
  track?: string;
  curriculumSource?: string;
  badge?: string;
  shortDescription?: string;
  description?: string;
  thumbnail?: string;
  accentColor?: string;
  price?: number;
  originalPrice?: number;
  durationMonths?: number;
  includesMeet?: boolean;
  allowTrial?: boolean;
  allowRegistration?: boolean;
  freePreviewTopics?: number;
  accessLevel?: 'full' | 'preview';
  accessExpiresAt?: string | null;
  dailyPracticeTopicIds?: LinkedTopic[];
  topicIds?: LinkedTopic[];
  certPrepCourseIds?: LinkedCertCourse[];
};

export type GiaSuTinHoc24hHeroSlide = {
  id: string;
  title: string;
  description: string;
  ctaLabel: string;
  mascotUrl?: string;
  imageMode?: 'mascot' | 'cover' | string;
  showOfficeBadges?: boolean;
  gradient?: string;
  isActive?: boolean;
  action?: { type?: string; tier?: string };
};

export type GiaSuTinHoc24hMiniBanner = {
  id: string;
  title: string;
  subtitle: string;
  gradient?: string;
  visual?: string;
  customImageUrl?: string;
  targetTier?: string;
  isActive?: boolean;
};

export type GiaSuTinHoc24hFeaturedBanner = {
  titleLine1?: string;
  titleLine2?: string;
  subtitle?: string;
  ctaLabel?: string;
  mascotUrl?: string;
  gradient?: string;
};

export type GiaSuTinHoc24hCatalogUi = {
  showHeroSection?: boolean;
  showFilterBar?: boolean;
  showFeaturedBanner?: boolean;
  autoPlaySeconds?: number;
  sectionTitle?: string;
  heroSlides?: GiaSuTinHoc24hHeroSlide[];
  miniBanners?: GiaSuTinHoc24hMiniBanner[];
  featuredBanner?: GiaSuTinHoc24hFeaturedBanner;
};

export type GiaSuTinHoc24hReferralDiscount = {
  enabled?: boolean;
  availableDiscountVnd?: number;
  minOrderAmountVnd?: number;
  applyToCourses?: boolean;
  referredByCode?: string;
};

export type GiaSuTinHoc24hTierOption = {
  id: string;
  label: string;
  shortLabel: string;
};

export type GiaSuTinHoc24hBankInfo = {
  bankCode?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
};

export type GiaSuTinHoc24hCheckoutResponse = {
  owned?: boolean;
  sessionId?: string;
  ref?: string;
  amount?: number;
  basePrice?: number;
  referralDiscountVnd?: number;
  classId?: string;
  courseTitle?: string;
  durationMonths?: number;
  includesMeet?: boolean;
  expiresAt?: string | null;
  qrUrl?: string | null;
  bankInfo?: GiaSuTinHoc24hBankInfo;
};

export type GiaSuTinHoc24hPaymentSession = {
  sessionId: string;
  ref: string;
  amount: number;
  basePrice?: number;
  referralDiscountVnd?: number;
  classId?: string;
  courseName?: string;
  status: 'pending' | 'paid' | 'expired' | 'not_found' | string;
  paid: boolean;
  unlockedByAdmin?: boolean;
  durationMonths?: number;
  includesMeet?: boolean;
  expiresAt?: string | null;
  qrUrl?: string | null;
  bankInfo?: GiaSuTinHoc24hBankInfo;
};

export type GiaSuTinHoc24hPurchaseHistoryItem = {
  id?: string;
  _id?: string;
  purchaseType?: 'course' | 'ai_package' | 'tuition' | string;
  classId?: string;
  planId?: string;
  courseName?: string;
  courseCode?: string;
  source?: string;
  amount?: number;
  durationMonths?: number;
  durationLabel?: string;
  includesMeet?: boolean;
  paymentRef?: string;
  activationCode?: string;
  startsAt?: string | null;
  expiresAt?: string | null;
  status?: string;
  note?: string;
  paidAt?: string;
  createdAt?: string;
};

export const CATALOG_CATEGORY_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'my-courses', label: 'Khóa của tôi' },
  { id: 'cap-1', label: 'Tiểu học' },
  { id: 'cap-2', label: 'THCS' },
  { id: 'cap-3', label: 'THPT' },
  { id: 'mos', label: 'MOS' },
  { id: 'hs-sv', label: 'Sinh viên' },
  { id: 'nguoi-di-lam', label: 'Người đi làm' },
] as const;

export const CATALOG_LEVEL_FILTERS = [
  { id: 'all', label: 'Mọi trình độ' },
  { id: 'basic', label: 'Cơ bản' },
  { id: 'intermediate', label: 'Trung cấp' },
  { id: 'advanced', label: 'Nâng cao' },
] as const;

export const TIER_STYLES_MOBILE: Record<
  string,
  {
    label: string;
    shortLabel: string;
    cardTag: string;
    tagline: string;
    curriculum: string;
    gradient: readonly string[];
    thumbBg: readonly string[];
    accent: string;
    pillBg: string;
    pillText: string;
    pillBorder: string;
  }
> = {
  'cap-1': {
    label: 'Tin học Cấp 1 (Lớp 1–5)',
    shortLabel: 'Cấp 1',
    cardTag: 'Khởi động',
    tagline: 'Làm quen máy tính, gõ phím 10 ngón & tư duy lập trình kéo thả Scratch chuẩn SGK Kết nối tri thức.',
    curriculum: 'GDPT 2018 · SGK Kết nối tri thức',
    gradient: ['#60A5FA', '#0EA5E9', '#0284C7'],
    thumbBg: ['#E0F2FE', '#BAE6FD'],
    accent: '#0EA5E9',
    pillBg: '#F0F9FF',
    pillText: '#0369A1',
    pillBorder: '#BAE6FD',
  },
  'cap-2': {
    label: 'Tin học Cấp 2 (Lớp 6–9)',
    shortLabel: 'Cấp 2',
    cardTag: 'THCS',
    tagline: 'Internet, an toàn số, Word, bảng tính Excel, trình chiếu & giải quyết vấn đề theo lộ trình Kết nối tri thức.',
    curriculum: 'GDPT 2018 · SGK Kết nối tri thức',
    gradient: ['#4ADE80', '#22C55E', '#16A34A'],
    thumbBg: ['#DCFCE7', '#BBF7D0'],
    accent: '#22C55E',
    pillBg: '#F0FDF4',
    pillText: '#15803D',
    pillBorder: '#BBF7D0',
  },
  'cap-3': {
    label: 'Tin học Cấp 3 (Lớp 10–12)',
    shortLabel: 'Cấp 3',
    cardTag: 'THPT',
    tagline: 'Chuyên sâu định hướng Tin học ứng dụng (ICT) & Khoa học máy tính (CS), Python, CSDL và ôn thi Tốt nghiệp THPT.',
    curriculum: 'GDPT 2018 · ICT & CS · SGK KNTT',
    gradient: ['#C084FC', '#8B5CF6', '#6D28D9'],
    thumbBg: ['#EDE9FE', '#DDD6FE'],
    accent: '#8B5CF6',
    pillBg: '#F5F3FF',
    pillText: '#6D28D9',
    pillBorder: '#DDD6FE',
  },
  mos: {
    label: 'Học & Luyện thi MOS',
    shortLabel: 'MOS',
    cardTag: 'MOS',
    tagline: 'Tách rõ 3 chủ đề Học từ gốc → Luyện bộ đề sát → Thi thử 50 phút chuẩn thang điểm 1000 Certiport / IIG.',
    curriculum: 'Chứng chỉ Quốc tế Certiport',
    gradient: ['#FBBF24', '#F59E0B', '#D97706'],
    thumbBg: ['#FEF3C7', '#FDE68A'],
    accent: '#F59E0B',
    pillBg: '#FFFBEB',
    pillText: '#92400E',
    pillBorder: '#FDE68A',
  },
  'hs-sv': {
    label: 'Tin học cho HS – Sinh viên',
    shortLabel: 'HS – SV',
    cardTag: 'HS – SV',
    tagline: 'Thành thạo Word tiểu luận, Excel phân tích số liệu, PowerPoint bảo vệ & chuẩn đầu ra CNTT.',
    curriculum: 'Kỹ năng học tập & Đầu ra ĐH',
    gradient: ['#818CF8', '#4F46E5', '#4338CA'],
    thumbBg: ['#E0E7FF', '#C7D2FE'],
    accent: '#4F46E5',
    pillBg: '#EEF2FF',
    pillText: '#4338CA',
    pillBorder: '#C7D2FE',
  },
  'nguoi-di-lam': {
    label: 'Tin học cho Người đi làm',
    shortLabel: 'Người đi làm',
    cardTag: 'Người đi làm',
    tagline: 'Excel Kế toán – Nhân sự, XLOOKUP, SUMIFS, PivotTable và văn bản hành chính áp dụng ngay vào công việc.',
    curriculum: 'Thực chiến công sở GiaSuTinHoc24h',
    gradient: ['#4ADE80', '#22C55E', '#15803D'],
    thumbBg: ['#F0FDF4', '#DCFCE7'],
    accent: '#16A34A',
    pillBg: '#F0FDFA',
    pillText: '#115E59',
    pillBorder: '#99F6E4',
  },
  'chung-chi': {
    label: 'Chứng chỉ khác (IC3 / TT03 / THPT)',
    shortLabel: 'Chứng chỉ',
    cardTag: 'Chứng chỉ',
    tagline: 'Phòng thi mô phỏng IC3 GS5/GS6, Ứng dụng CNTT Thông tư 03 và Tin học THPT Quốc gia.',
    curriculum: 'IC3 / Thông tư 03 / Bộ GD&ĐT',
    gradient: ['#FB7185', '#F43F5E', '#E11D48'],
    thumbBg: ['#FFE4E6', '#FECDD3'],
    accent: '#F43F5E',
    pillBg: '#FFF1F2',
    pillText: '#BE123C',
    pillBorder: '#FECDD3',
  },
};

export const HERO_SLIDES_FALLBACK: GiaSuTinHoc24hHeroSlide[] = [
  {
    id: 'trial-stage-1',
    title: 'Học thử miễn phí Chủ đề 1',
    description: 'Trải nghiệm bài giảng ngắn, bài tập thực hành và chấm điểm trực tiếp',
    ctaLabel: 'Khám phá ngay',
    mascotUrl: '/mascot/wor-excel-powerpoint-mascot.gif',
    showOfficeBadges: true,
    action: { type: 'scroll' },
  },
  {
    id: 'mos-prep',
    title: 'Luyện thi MOS chuẩn Certiport',
    description: 'Ôn luyện từng kỹ năng Word, Excel, PowerPoint với phòng thi mô phỏng 50 phút sát đề thật',
    ctaLabel: 'Xem lớp MOS',
    mascotUrl: '/mascot/tot-nghiep-vui-ve.gif',
    showOfficeBadges: false,
    action: { type: 'tier', tier: 'mos' },
  },
  {
    id: 'k12-kntt',
    title: 'Tin học SGK Kết nối tri thức',
    description: 'Lộ trình Cấp 1–2–3 bám sát chương trình học, thực hành tương tác và tích lũy XP mỗi ngày',
    ctaLabel: 'Học ngay hôm nay',
    mascotUrl: '/mascot/nang-dong.gif',
    showOfficeBadges: true,
    action: { type: 'tier', tier: 'cap-1' },
  },
];

export const HERO_MINI_BANNERS_FALLBACK: GiaSuTinHoc24hMiniBanner[] = [
  {
    id: 'mini-mos',
    title: 'Luyện thi MOS sát đề 95%',
    subtitle: 'Mục tiêu từ 700/1000 điểm',
    visual: 'trophy',
    targetTier: 'mos',
  },
  {
    id: 'mini-excel',
    title: 'Excel Công sở Thực chiến',
    subtitle: 'Kèm 1-1 ca tối linh hoạt',
    visual: 'excel-chart',
    targetTier: 'nguoi-di-lam',
  },
];

export const FEATURED_BANNER_FALLBACK: GiaSuTinHoc24hFeaturedBanner = {
  titleLine1: 'GIASUTINHOC24H',
  titleLine2: 'CHỌN LỌC',
  subtitle: 'Lộ trình học thực hành bài bản cho mọi đối tượng',
  ctaLabel: 'Nhận tư vấn lộ trình',
  mascotUrl: '/mascot/cam-xuc-vui.gif',
};

const VALID_LEVELS = new Set(['basic', 'intermediate', 'advanced']);

export function normalizeVietnameseSearch(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveCourseLevel(cls: GiaSuTinHoc24hClassItem): 'basic' | 'intermediate' | 'advanced' {
  const explicit = String(cls?.level || '').trim().toLowerCase();
  if (VALID_LEVELS.has(explicit)) return explicit as 'basic' | 'intermediate' | 'advanced';

  const tier = String(cls?.tier || '').trim().toLowerCase();
  const curriculum = String(cls?.curriculumSource || '').trim().toUpperCase();
  const grade = Number(cls?.grade);
  const text = normalizeVietnameseSearch([
    cls?.name,
    cls?.badge,
    cls?.shortDescription,
    cls?.description,
  ].filter(Boolean).join(' '));

  if (
    tier === 'mos'
    || tier === 'chung-chi'
    || curriculum === 'CERTIPORT'
    || curriculum === 'TT03_IC3'
    || /\b(luyen thi|nang cao|chung chi|mos|ic3|thpt quoc gia|chuyen sau)\b/i.test(text)
  ) {
    return 'advanced';
  }

  if (
    tier === 'cap-1'
    || (Number.isFinite(grade) && grade > 0 && grade <= 5)
    || /\b(khoi dong|co ban|mat goc|lam quen|nhap mon|nen tang)\b/i.test(text)
  ) {
    return 'basic';
  }

  return 'intermediate';
}

export function filterCatalogCourses(
  items: GiaSuTinHoc24hClassItem[] = [],
  {
    selectedCategory = 'all',
    selectedLevel = 'all',
    searchQuery = '',
    myCourseIds = new Set<string>(),
  }: {
    selectedCategory?: string;
    selectedLevel?: string;
    searchQuery?: string;
    myCourseIds?: Set<string> | string[];
  } = {},
): GiaSuTinHoc24hClassItem[] {
  const list = Array.isArray(items) ? items : [];
  const normalizedQuery = normalizeVietnameseSearch(searchQuery);
  const ownedSet = myCourseIds instanceof Set
    ? myCourseIds
    : new Set(Array.isArray(myCourseIds) ? myCourseIds.map(String) : []);

  return list.filter((cls) => {
    if (selectedCategory && selectedCategory !== 'all') {
      if (selectedCategory === 'my-courses') {
        const id = String(cls?._id || cls?.id || '');
        if (!ownedSet.has(id) && cls?.accessLevel !== 'full') return false;
      } else if (cls?.tier !== selectedCategory) {
        return false;
      }
    }

    if (selectedLevel && selectedLevel !== 'all') {
      if (resolveCourseLevel(cls) !== selectedLevel) return false;
    }

    if (normalizedQuery) {
      const hay = normalizeVietnameseSearch([
        cls?.name,
        cls?.code,
        cls?.badge,
        cls?.shortDescription,
        cls?.tier,
      ].filter(Boolean).join(' '));
      if (!hay.includes(normalizedQuery)) return false;
    }

    return true;
  });
}

export function cleanCourseShortTitle(name?: string | null): string {
  const cleaned = String(name || '')
    .replace(/^(?:DEWSKILL|COURSE|CLASS|TTH)[_-]?\d*\s*[:–—-]\s*/i, '')
    .replace(/\s*\([^)]*\)\s*/g, '')
    .trim();
  return cleaned || String(name || 'Khóa học GiaSuTinHoc24h');
}

export function formatPriceVnd(value?: number | null): string {
  const amount = Math.round(Number(value) || 0);
  return amount > 0 ? `${amount.toLocaleString('vi-VN')}đ` : '';
}

export function formatCourseExpiryDate(iso?: string | Date | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const vn = new Date(dt.getTime() + 7 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()}`;
}

export function getCourseTimeRemaining(expiresAt?: string | null, now = new Date()) {
  if (!expiresAt) {
    return {
      hasExpiry: false,
      isExpired: false,
      isExpiringSoon: false,
      daysLeft: null as number | null,
      hoursLeft: null as number | null,
      expiryDateText: '',
      shortNote: 'Thời hạn 12 tháng',
      detailNote: 'Thời hạn 12 tháng',
    };
  }

  const exp = new Date(expiresAt);
  if (Number.isNaN(exp.getTime())) {
    return {
      hasExpiry: false,
      isExpired: false,
      isExpiringSoon: false,
      daysLeft: null as number | null,
      hoursLeft: null as number | null,
      expiryDateText: '',
      shortNote: 'Thời hạn 12 tháng',
      detailNote: 'Thời hạn 12 tháng',
    };
  }

  const expiryDateText = formatCourseExpiryDate(exp);
  const diffMs = exp.getTime() - now.getTime();
  if (diffMs <= 0) {
    return {
      hasExpiry: true,
      isExpired: true,
      isExpiringSoon: false,
      daysLeft: 0,
      hoursLeft: 0,
      expiryDateText,
      shortNote: 'Đã hết hạn',
      detailNote: 'Đã hết hạn · Đã khóa & đặt lại về ban đầu',
    };
  }

  const daysLeft = Math.max(1, Math.ceil(diffMs / 86400000));
  const hoursLeft = Math.max(1, Math.ceil(diffMs / 3600000));
  const isExpiringSoon = daysLeft <= 30;
  const monthsApprox = Math.max(1, Math.round(daysLeft / 30));
  const remainingLabel = daysLeft <= 1 && hoursLeft <= 24 ? `Còn ${hoursLeft} giờ` : `Còn ${daysLeft} ngày`;
  const shortNote = daysLeft >= 300 ? `${remainingLabel} (~${monthsApprox} tháng)` : remainingLabel;
  const detailNote = `${remainingLabel} · Hết hạn ${expiryDateText}`;

  return {
    hasExpiry: true,
    isExpired: false,
    isExpiringSoon,
    daysLeft,
    hoursLeft,
    expiryDateText,
    shortNote,
    detailNote,
  };
}

export async function copyTextWithFeedback(
  text: string,
  shareTitle = 'Thông tin GiaSuTinHoc24h',
): Promise<'copied' | 'shared' | 'failed'> {
  const clean = String(text || '').trim();
  if (!clean) return 'failed';
  if (Platform.OS === 'web') {
    try {
      await globalThis.navigator?.clipboard?.writeText(clean);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  try {
    const clipboard = (globalThis as { navigator?: { clipboard?: { writeText?: (v: string) => Promise<void> } } })
      ?.navigator?.clipboard;
    if (clipboard?.writeText) {
      await clipboard.writeText(clean);
      return 'copied';
    }
  } catch {
    // Fallback to native Share sheet / Alert on iOS & Android
  }
  try {
    await Share.share({ title: shareTitle, message: clean });
    return 'shared';
  } catch {
    Alert.alert(shareTitle, clean);
    return 'copied';
  }
}

export const giaSuTinHoc24hClassApi = {
  myVisible: () =>
    mobileApiRequest<{
      success: boolean;
      data?: GiaSuTinHoc24hClassItem[];
      meta?: {
        tiers?: GiaSuTinHoc24hTierOption[];
        previewAsAdmin?: boolean;
        catalogUi?: GiaSuTinHoc24hCatalogUi;
        referralDiscount?: GiaSuTinHoc24hReferralDiscount | null;
      };
    }>('/dewskill-classes/my-visible'),

  getCatalogUi: () =>
    mobileApiRequest<{
      success: boolean;
      data?: GiaSuTinHoc24hCatalogUi;
    }>('/dewskill-classes/catalog-ui'),

  myPurchaseHistory: () =>
    mobileApiRequest<{
      success: boolean;
      data?: GiaSuTinHoc24hPurchaseHistoryItem[];
    }>('/dewskill-classes/my/purchase-history'),

  checkoutClass: (classId: string) =>
    mobileApiRequest<{
      success: boolean;
      data?: GiaSuTinHoc24hCheckoutResponse;
    }>('/dewskill-classes/my/checkout', {
      method: 'POST',
      body: JSON.stringify({ classId }),
    }),

  redeemClassCode: (classId: string, code: string) =>
    mobileApiRequest<{
      success: boolean;
      data?: {
        expiresAt?: string | null;
        durationMonths?: number;
        includesMeet?: boolean;
      };
    }>('/dewskill-classes/my/redeem-code', {
      method: 'POST',
      body: JSON.stringify({ classId, code }),
    }),

  getPaymentSession: (sessionId: string) =>
    mobileApiRequest<{
      success: boolean;
      data?: GiaSuTinHoc24hPaymentSession;
      paid?: boolean;
      status?: string;
    }>(`/dewskill-classes/my/payment-sessions/${encodeURIComponent(sessionId)}`),

  simulateClassPaid: (sessionId: string) =>
    mobileApiRequest<{
      success: boolean;
      paid?: boolean;
      data?: GiaSuTinHoc24hPaymentSession;
    }>(`/dewskill-classes/my/payment-sessions/${encodeURIComponent(sessionId)}/simulate-paid`, {
      method: 'POST',
      body: '{}',
    }),
};
