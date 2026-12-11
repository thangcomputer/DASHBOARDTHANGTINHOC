import { mobileApiRequest } from './apiClient';
import { hasRealCourseEnrollment } from '../utils/freePortalHelper';

export type SubscriptionPlanId = '1m' | '3m' | '6m' | '12m' | 'lifetime';

export type StudentSubscription = {
  plan: SubscriptionPlanId | 'free' | 'course';
  planLabel: string;
  expiresAt: string | null;
  state: 'lifetime' | 'active' | 'expiring' | 'expired' | 'free' | 'course';
  daysLeft: number | null;
  activated: boolean;
  meetLifetime?: boolean;
  freeTier?: boolean;
  hasOwnedClass?: boolean;
  hasCourseMeetAccess?: boolean;
  ownedClassCount?: number;
  ownedClassName?: string;
};

export type SubscriptionPlan = { id: SubscriptionPlanId; label: string; months: number | null; price: number };

export type SubscriptionHistoryRow = {
  id: string;
  source: 'code' | 'payment' | 'admin';
  plan: SubscriptionPlanId;
  planLabel: string;
  newExpiresAt: string | null;
  amount: number;
  createdAt: string;
};

export type SubscriptionOverview = {
  subscription: StudentSubscription;
  plans: SubscriptionPlan[];
  history: SubscriptionHistoryRow[];
};

export type SubscriptionCheckout = { sessionId: string; ref: string; amount: number; plan: SubscriptionPlanId; planLabel: string };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const payload = await mobileApiRequest<{ data?: T }>(
    `/subscription/my${path}`,
    body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) },
  );
  if (payload.data === undefined) throw new Error('Máy chủ không trả dữ liệu gói tài khoản');
  return payload.data;
}

/** Gói tài khoản HV - cùng API với web; dùng được cả khi đã hết hạn. */
export const subscriptionApi = {
  overview: () => call<SubscriptionOverview>(''),
  redeem: (code: string) => call<StudentSubscription & { redeemedPlanLabel?: string }>('/redeem', { code }),
  checkout: (plan: SubscriptionPlanId) => call<SubscriptionCheckout>('/checkout', { plan }),
  session: (sessionId: string) => call<{ paid: boolean; status: string }>(`/sessions/${encodeURIComponent(sessionId)}`),
  simulatePaid: (sessionId: string) => call<unknown>(`/sessions/${encodeURIComponent(sessionId)}/simulate-paid`, {}),
};

export type MobileBillingRestoreResult = {
  restoredCourseIds: string[];
  restoredClassIds?: string[];
  subscription: StudentSubscription | null;
  aiPlan?: Record<string, unknown> | null;
  verifiedTransactionCount: number;
  reconciledCount: number;
  verifiedFromStoreCount?: number;
};

export type MobileBillingVerifyRequest = {
  platform: 'apple_iap' | 'google_play';
  environment?: 'sandbox' | 'production';
  productCategory:
    | 'digital_video_course'
    | 'digital_ai_package'
    | 'digital_dewskill_class';
  productId: string;
  targetEntityId?: string;
  storeTransactionId: string;
  originalTransactionId?: string;
  purchaseToken?: string;
  jwsRepresentation?: string;
  storeProductType?: 'in-app' | 'subs';
  amount?: number;
  currency?: string;
  courseTitle?: string;
};

export type MobileBillingVerifyResponse = {
  success?: boolean;
  alreadyGranted?: boolean;
  data?: Record<string, unknown>;
  entitlement?: Record<string, unknown> | null;
};

export async function verifyMobileBillingPurchase(
  payload: MobileBillingVerifyRequest,
): Promise<MobileBillingVerifyResponse> {
  return mobileApiRequest<MobileBillingVerifyResponse>('/mobile-billing/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function getMobileBillingCatalog() {
  return mobileApiRequest<{
    data?: {
      storeStatus: {
        billingMode: 'reader_companion' | 'sandbox' | 'production';
        appleConfigured: boolean;
        googleConfigured: boolean;
        missingCredentials: { apple_iap: string[]; google_play: string[] };
      };
      products: Array<Record<string, unknown>>;
      skus?: Record<string, unknown>;
    };
  }>('/mobile-billing/catalog');
}

export async function restoreMobileBillingPurchases(
  purchases: Array<Partial<MobileBillingVerifyRequest>> = [],
): Promise<{
  message: string;
  data: MobileBillingRestoreResult;
}> {
  const payload = await mobileApiRequest<{
    message?: string;
    data?: MobileBillingRestoreResult;
  }>('/mobile-billing/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(purchases.length > 0 ? { purchases } : {}),
  });
  return {
    message: payload.message || 'Đã đồng bộ quyền truy cập khóa học và gói tài khoản.',
    data: payload.data || {
      restoredCourseIds: [],
      restoredClassIds: [],
      subscription: null,
      verifiedTransactionCount: 0,
      reconciledCount: 0,
    },
  };
}

export function formatExpiryDate(iso: string | null | undefined) {
  if (!iso) return '';
  const date = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
}

export function subscriptionShortLabel(subscription: StudentSubscription | null | undefined) {
  if (!subscription) return '';
  if (subscription.state === 'lifetime') return 'Gói Vĩnh viễn';
  if (subscription.state === 'expired') {
    return subscription.activated ? `Đã hết hạn ${formatExpiryDate(subscription.expiresAt)}` : 'Chưa kích hoạt';
  }
  return `Hạn: ${formatExpiryDate(subscription.expiresAt)} · còn ${subscription.daysLeft} ngày`;
}

/** Khớp server `hasMeetAccess` và web client. */
export function hasMeetAccessClient(subscription: StudentSubscription | null | undefined) {
  if (!subscription) return false;
  if (subscription.state === 'course' || subscription.hasOwnedClass) {
    return subscription.hasCourseMeetAccess !== false;
  }
  if (subscription.state === 'expired' || subscription.freeTier || subscription.state === 'free') return false;
  return Boolean(subscription.meetLifetime || subscription.state === 'active' || subscription.state === 'expiring');
}

/** Mở toàn bộ tính năng khi học viên đã đăng ký khóa học còn hiệu lực. */
export function hasOwnedCourseAccess(
  user?: any,
  subscription?: StudentSubscription | null,
): boolean {
  const sub = subscription || user?.subscription;
  if (sub?.state === 'course' || Boolean(sub?.hasOwnedClass)) return true;
  if (user?.hasOwnedClass === true || user?.hasRealCourseEnrollment === true) return true;
  return hasRealCourseEnrollment(user);
}

/**
 * Quyền đăng bảng tin trên mobile:
 * - Đã đăng ký khóa học còn hiệu lực (course, hasOwnedClass) hoặc mua gói còn hạn: MỞ (true)
 * - Chưa đăng ký khóa học / gói (free, freeTier) hoặc hết hạn (expired): KHÓA (false)
 */
export function hasFeedPostAccess({
  role,
  user,
  subscription,
}: {
  role?: string;
  user?: any;
  subscription?: StudentSubscription | null;
}) {
  if (role !== 'student') return true;
  if (hasOwnedCourseAccess(user, subscription)) return true;
  const sub = subscription || user?.subscription;
  if (!sub) {
    if (user?.freePortal === true) return false;
    return false;
  }
  const state = sub.state;
  if (state === 'expired' || state === 'free' || sub.freeTier) return false;
  if (state === 'active' || state === 'expiring') return true;
  if (state === 'lifetime') {
    if (user?.freePortal === true) return Boolean(sub.meetLifetime || sub.activated);
    return true;
  }
  return false;
}

export function isFeedPostLocked({
  role,
  user,
  subscription,
}: {
  role?: string;
  user?: any;
  subscription?: StudentSubscription | null;
}) {
  return !hasFeedPostAccess({ role, user, subscription });
}

export function formatActivationCodeInput(value: string) {
  const raw = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^TTH/, '').slice(0, 8);
  if (!raw) return '';
  return raw.length > 4 ? `TTH-${raw.slice(0, 4)}-${raw.slice(4)}` : `TTH-${raw}`;
}
