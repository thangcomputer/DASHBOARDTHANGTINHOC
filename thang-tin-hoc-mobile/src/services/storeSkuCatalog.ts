import { Platform } from 'react-native';

export const STORE_SKU_PREFIX = 'vn.thangcomputer.thangtinhoc';

export type StoreProductKind = 'in-app' | 'subs';

export type StoreSkuDescriptor = {
  productId: string;
  storeType: StoreProductKind;
  isConsumable: boolean;
  productCategory:
    | 'digital_video_course'
    | 'digital_ai_package'
    | 'digital_dewskill_class';
  targetEntityId: string;
};

export const AI_PACKAGE_STORE_SKUS: Record<string, StoreSkuDescriptor> = {
  '1d': {
    productId: `${STORE_SKU_PREFIX}.ai.1d`,
    storeType: 'in-app',
    isConsumable: true,
    productCategory: 'digital_ai_package',
    targetEntityId: '1d',
  },
  '1m': {
    productId: `${STORE_SKU_PREFIX}.ai.1m`,
    storeType: 'subs',
    isConsumable: false,
    productCategory: 'digital_ai_package',
    targetEntityId: '1m',
  },
  '3m': {
    productId: `${STORE_SKU_PREFIX}.ai.3m`,
    storeType: 'subs',
    isConsumable: false,
    productCategory: 'digital_ai_package',
    targetEntityId: '3m',
  },
  '6m': {
    productId: `${STORE_SKU_PREFIX}.ai.6m`,
    storeType: 'subs',
    isConsumable: false,
    productCategory: 'digital_ai_package',
    targetEntityId: '6m',
  },
  '12m': {
    productId: `${STORE_SKU_PREFIX}.ai.12m`,
    storeType: 'subs',
    isConsumable: false,
    productCategory: 'digital_ai_package',
    targetEntityId: '12m',
  },
};

export function resolveAiPackageStoreSku(planId: string): StoreSkuDescriptor {
  const key = String(planId || '3m').trim().toLowerCase();
  return AI_PACKAGE_STORE_SKUS[key] || {
    productId: `${STORE_SKU_PREFIX}.ai.${key}`,
    storeType: key === '1d' ? 'in-app' : 'subs',
    isConsumable: key === '1d',
    productCategory: 'digital_ai_package',
    targetEntityId: key,
  };
}

export function resolveCourseStoreSku(course: {
  _id?: string;
  id?: string;
  slug?: string;
  code?: string;
  appleProductId?: string;
  googleProductId?: string;
} | null | undefined): StoreSkuDescriptor {
  const customSku = Platform.OS === 'ios'
    ? String(course?.appleProductId || '').trim()
    : String(course?.googleProductId || '').trim();
  const slugPart = String(course?.slug || course?.code || course?._id || course?.id || 'course')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-');
  const productId = customSku || `${STORE_SKU_PREFIX}.course.${slugPart}`;
  const targetEntityId = String(course?._id || course?.id || slugPart);
  return {
    productId,
    storeType: 'in-app',
    isConsumable: false,
    productCategory: 'digital_dewskill_class',
    targetEntityId,
  };
}

export function resolveStoreSkuDescriptorByProductId(productId: string): StoreSkuDescriptor | null {
  const clean = String(productId || '').trim();
  if (!clean) return null;
  const found = Object.values(AI_PACKAGE_STORE_SKUS).find((item) => item.productId === clean);
  if (found) return found;
  const coursePrefix = `${STORE_SKU_PREFIX}.course.`;
  if (clean.startsWith(coursePrefix)) {
    return {
      productId: clean,
      storeType: 'in-app',
      isConsumable: false,
      productCategory: 'digital_dewskill_class',
      targetEntityId: clean.slice(coursePrefix.length),
    };
  }
  return null;
}
