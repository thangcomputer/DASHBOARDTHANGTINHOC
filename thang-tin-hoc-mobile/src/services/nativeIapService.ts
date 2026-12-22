import { Platform } from 'react-native';
import type {
  ExpoPurchaseError,
  Product,
  ProductSubscription,
  Purchase,
  RequestPurchaseProps,
} from 'expo-iap';
import {
  restoreMobileBillingPurchases,
  verifyMobileBillingPurchase,
  type MobileBillingRestoreResult,
  type MobileBillingVerifyRequest,
  type MobileBillingVerifyResponse,
} from './subscriptionApi';
import { resolveStoreSkuDescriptorByProductId, type StoreProductKind } from './storeSkuCatalog';
import { triggerDewHaptic } from '../utils/dewHaptics';

export type NativeStoreProductInfo = {
  id: string;
  title: string;
  description: string;
  displayPrice: string;
  price: number | null;
  currency: string;
  type: StoreProductKind;
  offerTokenAndroid?: string;
};

export type NativeStorePurchaseParams = {
  productId: string;
  productCategory: MobileBillingVerifyRequest['productCategory'];
  targetEntityId?: string;
  storeType: StoreProductKind;
  isConsumable: boolean;
  fallbackAmount?: number;
  courseTitle?: string;
};

export type NativeStorePurchaseOutcome =
  | {
    status: 'verified';
    verifyResponse: MobileBillingVerifyResponse;
    productId: string;
    storeTransactionId: string;
  }
  | { status: 'cancelled' }
  | { status: 'pending'; message: string };

type ExpoIapApi = typeof import('expo-iap');

let cachedModule: ExpoIapApi | null | undefined;
function getExpoIapModule(): ExpoIapApi | null {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  if (cachedModule !== undefined) return cachedModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-iap') as ExpoIapApi;
    if (mod && typeof mod.initConnection === 'function' && typeof mod.requestPurchase === 'function') {
      cachedModule = mod;
    } else {
      cachedModule = null;
    }
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

export function isNativeStorePlatform(): boolean {
  return true;
}

export function isNativeIapEnabled(): boolean {
  return (Platform.OS === 'ios' || Platform.OS === 'android')
    && process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED === 'true';
}

export function isNativeCompanionMode(): boolean {
  return isNativeStorePlatform() && !isNativeIapEnabled();
}

export function isNativeIapModuleAvailable(): boolean {
  return Boolean(getExpoIapModule());
}

export function getNativeStoreBrand(): {
  platform: 'apple_iap' | 'google_play' | 'web';
  shortName: string;
  fullName: string;
  payButtonPrefix: string;
} {
  if (Platform.OS === 'ios') {
    return {
      platform: 'apple_iap',
      shortName: 'App Store',
      fullName: 'Apple App Store (In-App Purchase)',
      payButtonPrefix: 'Thanh toán qua App Store',
    };
  }
  if (Platform.OS === 'android') {
    return {
      platform: 'google_play',
      shortName: 'Google Play',
      fullName: 'Google Play Billing',
      payButtonPrefix: 'Thanh toán qua Google Play',
    };
  }
  return {
    platform: 'google_play',
    shortName: 'Cửa hàng ứng dụng',
    fullName: 'App Store / Google Play',
    payButtonPrefix: 'Thanh toán qua cửa hàng',
  };
}

function extractOfferTokenAndroid(item: Product | ProductSubscription): string | undefined {
  const subs = (item as { subscriptionOffers?: Array<{ offerTokenAndroid?: string | null }> }).subscriptionOffers;
  if (Array.isArray(subs) && subs.length > 0) {
    const withToken = subs.find((s) => Boolean(s?.offerTokenAndroid));
    if (withToken?.offerTokenAndroid) return withToken.offerTokenAndroid;
  }
  return undefined;
}

export async function fetchNativeStoreProducts(
  skus: string[],
  type: StoreProductKind = 'in-app',
): Promise<Record<string, NativeStoreProductInfo>> {
  const cleanSkus = Array.from(new Set(skus.map((s) => String(s || '').trim()).filter(Boolean)));
  if (!cleanSkus.length || !isNativeIapEnabled()) return {};
  const iap = getExpoIapModule();
  if (!iap) return {};

  const result: Record<string, NativeStoreProductInfo> = {};
  try {
    await iap.initConnection();
    const list = await iap.fetchProducts({ skus: cleanSkus, type });
    if (Array.isArray(list)) {
      for (const item of list) {
        if (!item?.id) continue;
        result[item.id] = {
          id: item.id,
          title: item.displayName || item.title || item.id,
          description: item.description || '',
          displayPrice: item.displayPrice || '',
          price: item.price ?? null,
          currency: item.currency || 'VND',
          type: item.type === 'subs' ? 'subs' : 'in-app',
          offerTokenAndroid: extractOfferTokenAndroid(item),
        };
      }
    }
  } catch {
    // Graceful when testing in Expo Go or before store products are published
  }
  return result;
}

function buildVerifyPayloadFromPurchase(
  purchase: Purchase,
  params: {
    productCategory: MobileBillingVerifyRequest['productCategory'];
    targetEntityId?: string;
    storeType: StoreProductKind;
    fallbackAmount?: number;
    currency?: string;
    courseTitle?: string;
  },
): MobileBillingVerifyRequest {
  const platform: 'apple_iap' | 'google_play' = Platform.OS === 'ios' ? 'apple_iap' : 'google_play';
  const rawRecord = purchase as unknown as Record<string, unknown>;
  const txId = String(rawRecord.transactionId || purchase.id || purchase.purchaseToken || Date.now());
  const originalTxId = String(rawRecord.originalTransactionIdentifierIOS || '');
  const purchaseToken = String(purchase.purchaseToken || '');
  const envIos = String(rawRecord.environmentIOS || '').toLowerCase();
  const environment: 'sandbox' | 'production' = envIos === 'production'
    ? 'production'
    : (envIos === 'sandbox' ? 'sandbox' : (__DEV__ ? 'sandbox' : 'production'));

  return {
    platform,
    environment,
    productCategory: params.productCategory,
    productId: purchase.productId,
    targetEntityId: params.targetEntityId || '',
    storeTransactionId: txId,
    originalTransactionId: originalTxId,
    purchaseToken,
    jwsRepresentation: platform === 'apple_iap' ? purchaseToken : '',
    storeProductType: params.storeType,
    amount: params.fallbackAmount || 0,
    currency: params.currency || 'VND',
    courseTitle: params.courseTitle || '',
  };
}

function isPurchaseUserCancelled(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = String((error as { code?: unknown }).code || '').toLowerCase();
  return code === 'user-cancelled' || code === 'e_user_canceled' || code === 'user_cancelled';
}

export async function purchaseViaNativeStore(
  params: NativeStorePurchaseParams,
): Promise<NativeStorePurchaseOutcome> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    throw new Error('Thanh toán App Store / Google Play chỉ khả dụng trên iOS và Android.');
  }
  const iap = getExpoIapModule();
  if (!iap) {
    throw new Error(
      'Tính năng thanh toán cửa hàng hiện chưa sẵn sàng trên thiết bị này. Vui lòng thử lại sau.',
    );
  }

  await iap.initConnection();

  let offerTokenAndroid: string | undefined;
  let storePrice = params.fallbackAmount || 0;
  let storeCurrency = 'VND';
  try {
    const products = await fetchNativeStoreProducts([params.productId], params.storeType);
    const meta = products[params.productId];
    if (meta) {
      offerTokenAndroid = meta.offerTokenAndroid;
      if (meta.price != null && Number.isFinite(meta.price)) {
        storePrice = meta.price;
      }
      if (meta.currency) storeCurrency = meta.currency;
    }
  } catch {
    // Proceed even if metadata fetch did not return offerToken (iOS or standard SKUs)
  }

  return new Promise<NativeStorePurchaseOutcome>((resolve, reject) => {
    let settled = false;
    let updateSub: { remove: () => void } | null = null;
    let errorSub: { remove: () => void } | null = null;

    const cleanup = () => {
      try { updateSub?.remove(); } catch { /* ignore */ }
      try { errorSub?.remove(); } catch { /* ignore */ }
    };

    const finishWithError = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (isPurchaseUserCancelled(err)) {
        resolve({ status: 'cancelled' });
        return;
      }
      const message = err instanceof Error && err.message
        ? err.message
        : 'Giao dịch cửa hàng chưa thể hoàn tất. Vui lòng thử lại.';
      reject(new Error(message));
    };

    updateSub = iap.purchaseUpdatedListener((purchase: Purchase) => {
      if (settled) return;
      if (purchase.productId && purchase.productId !== params.productId) {
        return;
      }
      if (purchase.purchaseState === 'pending') {
        settled = true;
        cleanup();
        resolve({
          status: 'pending',
          message: 'Giao dịch đang chờ cửa hàng xác nhận. Khi hoàn tất, hệ thống sẽ tự kích hoạt quyền truy cập.',
        });
        return;
      }

      settled = true;
      cleanup();

      void (async () => {
        try {
          const verifyPayload = buildVerifyPayloadFromPurchase(purchase, {
            productCategory: params.productCategory,
            targetEntityId: params.targetEntityId,
            storeType: params.storeType,
            fallbackAmount: storePrice,
            currency: storeCurrency,
            courseTitle: params.courseTitle,
          });
          const verifyResponse = await verifyMobileBillingPurchase(verifyPayload);
          await iap.finishTransaction({ purchase, isConsumable: params.isConsumable });
          triggerDewHaptic('complete');
          resolve({
            status: 'verified',
            verifyResponse,
            productId: purchase.productId,
            storeTransactionId: verifyPayload.storeTransactionId,
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Không xác minh được giao dịch cửa hàng.'));
        }
      })();
    });

    errorSub = iap.purchaseErrorListener((error: ExpoPurchaseError) => {
      finishWithError(error);
    });

    const props: RequestPurchaseProps = params.storeType === 'subs'
      ? {
        type: 'subs',
        request: {
          apple: { sku: params.productId },
          google: {
            skus: [params.productId],
            ...(offerTokenAndroid
              ? { subscriptionOffers: [{ sku: params.productId, offerToken: offerTokenAndroid }] }
              : {}),
          },
        },
      }
      : {
        type: 'in-app',
        request: {
          apple: { sku: params.productId },
          google: { skus: [params.productId] },
        },
      };

    void iap.requestPurchase(props).catch((err: unknown) => {
      finishWithError(err);
    });
  });
}

export async function restoreViaNativeStore(): Promise<{
  message: string;
  data: MobileBillingRestoreResult;
}> {
  const storePurchases: Array<Partial<MobileBillingVerifyRequest>> = [];
  const iap = isNativeIapEnabled() ? getExpoIapModule() : null;
  if (iap) {
    try {
      await iap.initConnection();
      if (typeof iap.restorePurchases === 'function') {
        await iap.restorePurchases().catch(() => undefined);
      }
      const available = await iap.getAvailablePurchases();
      if (Array.isArray(available)) {
        for (const p of available) {
          if (!p?.productId) continue;
          const desc = resolveStoreSkuDescriptorByProductId(p.productId);
          if (!desc) continue;
          storePurchases.push(
            buildVerifyPayloadFromPurchase(p, {
              productCategory: desc.productCategory,
              targetEntityId: desc.targetEntityId,
              storeType: desc.storeType,
            }),
          );
        }
      }
    } catch {
      // Fallback to server-side restore even if native store session unavailable
    }
  }
  const res = await restoreMobileBillingPurchases(storePurchases);
  if (res.data.reconciledCount > 0 || (res.data.verifiedFromStoreCount || 0) > 0) {
    triggerDewHaptic('correct');
  }
  return res;
}
