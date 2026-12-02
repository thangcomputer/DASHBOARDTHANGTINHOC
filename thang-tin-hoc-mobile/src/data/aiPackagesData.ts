export type AiPackageId = '1d' | '1m' | '3m' | '6m' | '12m';

export type AiPackageConfig = {
  id: AiPackageId;
  code: string;
  group: 'day' | 'standard' | 'longterm';
  badge: string;
  name: string;
  shortLabel: string;
  durationLabel: string;
  durationHours: number;
  durationDays: number;
  price: number;
  originalPrice: number;
  savingsLabel: string;
  subtitle: string;
  benefits: string[];
  ctaLabel: string;
};

export type AiPackageCardConfig = {
  key: 'day' | 'standard' | 'longterm';
  accent: 'blue' | 'emerald' | 'amber';
  badge: string;
  title: string;
  defaultPlanId: AiPackageId;
  options: AiPackageId[];
  featured?: boolean;
  subtitle: string;
  benefits: string[];
};

export const AI_PACKAGES: Record<AiPackageId, AiPackageConfig> = {
  '1d': {
    id: '1d',
    code: '1D',
    group: 'day',
    badge: 'Dùng nhanh 24h',
    name: 'Gói 1 Ngày',
    shortLabel: '1 ngày',
    durationLabel: '24 giờ',
    durationHours: 24,
    durationDays: 1,
    price: 15000,
    originalPrice: 25000,
    savingsLabel: '',
    subtitle: 'Hỏi AI không giới hạn trong 24 giờ · Phù hợp ôn thi gấp',
    benefits: [
      'Hỏi văn bản không giới hạn 24h (Model Nhanh)',
      '15 lượt câu khó & đọc ảnh (tối đa 5 ảnh) · Gemini Flash',
      '5 lượt giải file bài tập nhanh (Word, Excel, PDF)',
    ],
    ctaLabel: 'Chọn gói 1 ngày',
  },
  '1m': {
    id: '1m',
    code: '1M',
    group: 'standard',
    badge: 'Phổ biến nhất',
    name: 'Gói Tiêu Chuẩn · 1 Tháng',
    shortLabel: '1 tháng',
    durationLabel: '30 ngày',
    durationHours: 0,
    durationDays: 30,
    price: 59000,
    originalPrice: 89000,
    savingsLabel: '',
    subtitle: 'Hỏi AI không giới hạn mỗi ngày · Giải bài Word, Excel, MOS, Tin học 1–12',
    benefits: [
      'Hỏi văn bản không giới hạn mỗi ngày (Model Nhanh)',
      '15 lượt câu khó & đọc ảnh/ngày (tối đa 8 ảnh) · Gemini Flash',
      '3 lượt giải file bài tập/ngày · Tự hạ model nhanh khi hết lượt',
    ],
    ctaLabel: 'Đăng ký gói 1 tháng',
  },
  '3m': {
    id: '3m',
    code: '3M',
    group: 'standard',
    badge: 'Phổ biến nhất',
    name: 'Gói Tiêu Chuẩn · 3 Tháng',
    shortLabel: '3 tháng',
    durationLabel: '90 ngày',
    durationHours: 0,
    durationDays: 90,
    price: 149000,
    originalPrice: 177000,
    savingsLabel: 'Tiết kiệm 16%',
    subtitle: 'Hỏi AI không giới hạn mỗi ngày · Giải bài Word, Excel, MOS, Tin học 1–12',
    benefits: [
      'Hỏi văn bản không giới hạn mỗi ngày (Model Nhanh)',
      '20 lượt câu khó & đọc ảnh/ngày (tối đa 10 ảnh) · Gemini Flash',
      '2 lượt giải file chuyên sâu Gemini Pro + 5 lượt giải file Flash/ngày',
    ],
    ctaLabel: 'Đăng ký gói 3 tháng',
  },
  '6m': {
    id: '6m',
    code: '6M',
    group: 'longterm',
    badge: 'Tiết kiệm nhất',
    name: 'Gói Dài Hạn · 6 Tháng',
    shortLabel: '6 tháng',
    durationLabel: '180 ngày',
    durationHours: 0,
    durationDays: 180,
    price: 269000,
    originalPrice: 354000,
    savingsLabel: 'Tiết kiệm 24%',
    subtitle: 'Hỏi AI không giới hạn nửa năm · Ưu tiên phản hồi nhanh nhất',
    benefits: [
      'Hỏi văn bản không giới hạn nửa năm · Ưu tiên fallback nâng cao',
      '30 lượt câu khó & đọc ảnh/ngày (tối đa 15 ảnh) · Gemini Flash',
      '4 lượt giải file chuyên sâu Gemini Pro + 8 lượt giải file Flash/ngày',
    ],
    ctaLabel: 'Đăng ký gói 6 tháng',
  },
  '12m': {
    id: '12m',
    code: '12M',
    group: 'longterm',
    badge: 'Tiết kiệm nhất',
    name: 'Gói Dài Hạn · 12 Tháng',
    shortLabel: '12 tháng',
    durationLabel: '365 ngày',
    durationHours: 0,
    durationDays: 365,
    price: 479000,
    originalPrice: 708000,
    savingsLabel: 'Tiết kiệm 32%',
    subtitle: 'Hỏi AI không giới hạn cả năm · Ưu tiên phản hồi nhanh nhất',
    benefits: [
      'Hỏi văn bản không giới hạn cả năm · Ưu tiên cao nhất',
      '40 lượt câu khó & đọc ảnh/ngày (tối đa 20 ảnh) · Gemini Flash',
      '6 lượt giải file chuyên sâu Gemini Pro (tư duy sâu) + 12 lượt Flash/ngày',
    ],
    ctaLabel: 'Đăng ký gói 12 tháng',
  },
};

export const AI_PACKAGE_CARDS: AiPackageCardConfig[] = [
  {
    key: 'day',
    accent: 'blue',
    badge: 'Dùng nhanh 24h',
    title: 'Gói 1 Ngày',
    defaultPlanId: '1d',
    options: ['1d'],
    subtitle: 'Hỏi AI không giới hạn trong 24 giờ · Phù hợp ôn thi gấp',
    benefits: [
      'Hỏi văn bản không giới hạn 24h (Model Nhanh)',
      '15 lượt câu khó & đọc ảnh (tối đa 5 ảnh) · Gemini Flash',
      '5 lượt giải file bài tập nhanh (Word, Excel, PDF)',
    ],
  },
  {
    key: 'standard',
    accent: 'emerald',
    badge: 'Phổ biến nhất',
    title: 'Gói Tiêu Chuẩn',
    defaultPlanId: '3m',
    options: ['1m', '3m'],
    featured: true,
    subtitle: 'Hỏi AI không giới hạn mỗi ngày · Giải bài Word, Excel, MOS, Tin học 1–12',
    benefits: [
      'Hỏi văn bản không giới hạn mỗi ngày (Model Nhanh)',
      '20 lượt câu khó & đọc ảnh/ngày (tối đa 10 ảnh) · Gemini Flash',
      '2 lượt giải file chuyên sâu Gemini Pro + 5 lượt giải file Flash/ngày',
    ],
  },
  {
    key: 'longterm',
    accent: 'amber',
    badge: 'Tiết kiệm nhất',
    title: 'Gói Dài Hạn',
    defaultPlanId: '12m',
    options: ['6m', '12m'],
    subtitle: 'Hỏi AI không giới hạn cả năm · Ưu tiên phản hồi nhanh nhất',
    benefits: [
      'Hỏi văn bản không giới hạn cả năm · Ưu tiên cao nhất',
      '40 lượt câu khó & đọc ảnh/ngày (tối đa 20 ảnh) · Gemini Flash',
      '6 lượt giải file chuyên sâu Gemini Pro (tư duy sâu) + 12 lượt Flash/ngày',
    ],
  },
];

export const AI_QUICK_CHIPS = [
  { group: 'day' as const, planId: '1d' as AiPackageId, label: '1 ngày' },
  { group: 'standard' as const, planId: '3m' as AiPackageId, label: '1–3 tháng' },
  { group: 'longterm' as const, planId: '12m' as AiPackageId, label: '6–12 tháng' },
];

export const AI_PLAN_RANK: Record<string, number> = {
  '1d': 1,
  '1m': 2,
  '3m': 3,
  '6m': 4,
  '12m': 5,
};

const PLAN_NAME_MAP: Record<string, string> = {
  '1d': 'Gói AI 1 Ngày',
  '1m': 'Gói AI 1 Tháng',
  '3m': 'Gói AI 3 Tháng',
  '6m': 'Gói AI 6 Tháng',
  '12m': 'Gói AI 12 Tháng',
};

export type AiPlanSummary = {
  plan?: string;
  code?: string;
  label?: string;
  isUnlimited?: boolean;
  activatedAt?: string | null;
  expiresAt?: string | null;
};

export type SidebarAiCardVariant = 'subscribed' | 'free_high' | 'free_low' | 'free_empty';

export function resolvePlanDisplayName(aiPlan?: AiPlanSummary | null): string {
  const planKey = String(aiPlan?.plan || '').trim().toLowerCase();
  if (planKey && PLAN_NAME_MAP[planKey]) return PLAN_NAME_MAP[planKey];
  const rawLabel = String(aiPlan?.label || '').trim();
  if (rawLabel) {
    if (rawLabel.toLowerCase().startsWith('gói ai')) return rawLabel;
    if (rawLabel.toLowerCase().startsWith('gói ')) return rawLabel.replace(/^gói\s+/i, 'Gói AI ');
    return `Gói AI ${rawLabel}`;
  }
  return 'Gói AI Không giới hạn';
}

export function resolveSidebarAiCardVariant({
  isSubscribed = false,
  quotaPercent = 100,
}: {
  isSubscribed?: boolean;
  quotaPercent?: number;
} = {}): SidebarAiCardVariant {
  if (isSubscribed) return 'subscribed';
  const pct = Math.max(0, Math.min(100, Math.round(Number(quotaPercent) || 0)));
  if (pct <= 0) return 'free_empty';
  if (pct <= 20) return 'free_low';
  return 'free_high';
}

export function deriveSidebarAiPlan({
  aiQuotaPercent = 100,
  aiPlan = null,
  isPaidUnlimited = false,
  nowMs = Date.now(),
}: {
  aiQuotaPercent?: number;
  aiPlan?: AiPlanSummary | null;
  isPaidUnlimited?: boolean;
  nowMs?: number;
} = {}) {
  const expiresMs = aiPlan?.expiresAt ? new Date(aiPlan.expiresAt).getTime() : NaN;
  const activatedMs = aiPlan?.activatedAt ? new Date(aiPlan.activatedAt).getTime() : NaN;
  const msLeft = Number.isFinite(expiresMs) ? Math.max(0, expiresMs - nowMs) : 0;

  const isSubscribed = Boolean(
    isPaidUnlimited || (aiPlan?.isUnlimited && (!aiPlan?.expiresAt || msLeft > 0)),
  );

  const planKey = String(aiPlan?.plan || '').trim().toLowerCase() as AiPackageId;
  const pkg = planKey && AI_PACKAGES[planKey] ? AI_PACKAGES[planKey] : null;
  const defaultDurationMs = pkg
    ? (pkg.durationHours > 0 ? pkg.durationHours * 3600e3 : pkg.durationDays * 86400e3)
    : 30 * 86400e3;

  let remainingDays = 0;
  let remainingHours = 0;
  let timeRemainingPercent = 100;

  if (isSubscribed) {
    if (!Number.isFinite(expiresMs)) {
      remainingDays = pkg?.durationDays || 30;
      remainingHours = pkg?.durationHours || remainingDays * 24;
      timeRemainingPercent = 100;
    } else if (msLeft > 0) {
      const isShortHourDisplay = (planKey === '1d' && msLeft <= 48 * 3600e3) || msLeft < 86400e3;
      if (isShortHourDisplay) {
        remainingDays = 0;
        remainingHours = Math.max(1, Math.ceil(msLeft / 3600e3));
      } else {
        remainingDays = Math.max(1, Math.ceil(msLeft / 86400e3));
        remainingHours = Math.max(1, Math.ceil(msLeft / 3600e3));
      }
      const spanMs = (Number.isFinite(activatedMs) && expiresMs > activatedMs)
        ? Math.max(defaultDurationMs, expiresMs - activatedMs)
        : defaultDurationMs;
      timeRemainingPercent = Math.max(4, Math.min(100, Math.round((msLeft / spanMs) * 100)));
    } else {
      timeRemainingPercent = 0;
    }
  }

  const quotaPercent = Math.max(0, Math.min(100, Math.round(Number(aiQuotaPercent ?? 100) || 0)));
  const variant = resolveSidebarAiCardVariant({ isSubscribed, quotaPercent });

  return {
    isSubscribed,
    planName: resolvePlanDisplayName(aiPlan),
    quotaPercent,
    remainingDays,
    remainingHours,
    timeRemainingPercent,
    variant,
  };
}

export function formatAiPackagePrice(value?: number | null): string {
  const amount = Math.round(Number(value) || 0);
  return amount > 0 ? `${amount.toLocaleString('vi-VN')}đ` : '0đ';
}

export function formatAiPlanExpiry(expiresAt?: string | null): string {
  if (!expiresAt) return '';
  const dt = new Date(expiresAt);
  if (Number.isNaN(dt.getTime())) return '';
  const vn = new Date(dt.getTime() + 7 * 3600e3);
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vn.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function buildAiPackageTransferRef(planCode?: string, user?: { phone?: string; zalo?: string; code?: string } | null): string {
  const cleanCode = String(planCode || '3M').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || '3M';
  const rawContact = String(user?.phone || user?.zalo || user?.code || '').trim();
  const cleanContact = rawContact.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `DEW AI ${cleanCode}${cleanContact ? ` ${cleanContact}` : ''}`.trim();
}
