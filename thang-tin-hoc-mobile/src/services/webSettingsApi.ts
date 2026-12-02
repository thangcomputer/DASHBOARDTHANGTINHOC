import { Platform } from 'react-native';
import { getMobileApiBaseUrl, mobileApiRequest } from './apiClient';
import { coalesceCached, invalidateCache, peekCached } from '../utils/requestCache';

const WEB_SETTINGS_CACHE_KEY = 'settings:web';
const WEB_SETTINGS_TTL_MS = 5 * 60 * 1000;

export type BrandKind = 'center' | 'dewskill';

export type WebSettingsData = {
  logoUrl?: string;
  mobileLogoUrl?: string;
  dewskillLogoUrl?: string;
  dewskillMobileLogoUrl?: string;
  faviconUrl?: string;
  faviconAdminUrl?: string;
  dewskillFaviconUrl?: string;
  studentBanners?: unknown;
  teacherBanners?: unknown;
  studentBannerSpeed?: number;
  teacherBannerSpeed?: number;
};

type WebSettings = {
  data?: WebSettingsData;
};

export type MobileBrandAssets = {
  centerWebLogoUrl: string;
  centerMobileLogoUrl: string;
  dewskillWebLogoUrl: string;
  dewskillMobileLogoUrl: string;
  centerFaviconUrl: string;
  adminFaviconUrl: string;
  dewskillFaviconUrl: string;
};

function resolveWebAssetUrl(value: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  try {
    return new URL(raw, `${getMobileApiBaseUrl()}/`).toString();
  } catch {
    return raw;
  }
}

function getConfiguredWebBaseUrl(): string {
  const configured = String(process.env.EXPO_PUBLIC_WEB_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (__DEV__ && Platform.OS === 'web') {
    const webHost = globalThis.location?.hostname || 'localhost';
    return `http://${webHost}:5173`;
  }
  return '';
}

export function mapBrandAssetsFromData(data: WebSettingsData | undefined): MobileBrandAssets {
  const d = data || {};
  const centerWeb = resolveWebAssetUrl(d.logoUrl || '');
  const centerMobile = resolveWebAssetUrl(d.mobileLogoUrl || '') || centerWeb;
  const dewWeb = resolveWebAssetUrl(d.dewskillLogoUrl || '');
  const dewMobile = resolveWebAssetUrl(d.dewskillMobileLogoUrl || '') || dewWeb;
  return {
    centerWebLogoUrl: centerWeb,
    centerMobileLogoUrl: centerMobile,
    dewskillWebLogoUrl: dewWeb,
    dewskillMobileLogoUrl: dewMobile,
    centerFaviconUrl: resolveWebAssetUrl(d.faviconUrl || ''),
    adminFaviconUrl: resolveWebAssetUrl(d.faviconAdminUrl || ''),
    dewskillFaviconUrl: resolveWebAssetUrl(d.dewskillFaviconUrl || ''),
  };
}

export function resolveMobileWebFavicon(
  assets: MobileBrandAssets | null | undefined,
  opts: { isAdmin?: boolean; isDewSkill?: boolean } = {},
): { href: string; isCustom: boolean } {
  const isAdmin = !!opts.isAdmin;
  const isDewSkill = !isAdmin && !!opts.isDewSkill;
  const custom = isAdmin
    ? (assets?.adminFaviconUrl || assets?.centerFaviconUrl || '')
    : isDewSkill
      ? (assets?.dewskillFaviconUrl || '')
      : (assets?.centerFaviconUrl || '');
  if (custom) {
    return { href: custom, isCustom: true };
  }
  const webBaseUrl = getConfiguredWebBaseUrl();
  if (isDewSkill) {
    return { href: '/favicon.ico', isCustom: false };
  }
  if (isAdmin) {
    return {
      href: webBaseUrl ? `${webBaseUrl}/favicon-admin.svg` : '/favicon.ico',
      isCustom: false,
    };
  }
  return {
    href: webBaseUrl ? `${webBaseUrl}/favicon.svg` : '/favicon.ico',
    isCustom: false,
  };
}

async function fetchWebSettingsCached(forceRefresh = false) {
  if (forceRefresh) {
    invalidateCache(WEB_SETTINGS_CACHE_KEY);
  }
  return coalesceCached(
    WEB_SETTINGS_CACHE_KEY,
    WEB_SETTINGS_TTL_MS,
    () => mobileApiRequest<WebSettings>(
      forceRefresh ? `/settings/web?_t=${Date.now()}` : '/settings/web',
      forceRefresh ? { cache: 'no-store' } : {},
      false,
    ),
  );
}

export function invalidateWebSettingsCache(): void {
  invalidateCache(WEB_SETTINGS_CACHE_KEY);
}

function resolveWebLogoFromResponse(response: WebSettings | undefined, brand: BrandKind = 'center'): string {
  const assets = mapBrandAssetsFromData(response?.data);
  if (brand === 'dewskill') {
    return assets.dewskillMobileLogoUrl;
  }
  if (assets.centerMobileLogoUrl) return assets.centerMobileLogoUrl;
  const webBaseUrl = getConfiguredWebBaseUrl();
  return webBaseUrl ? `${webBaseUrl}/logo-thang-tin-hoc.svg` : '';
}

export type DashboardBanner = {
  imageUrl: string;
  linkUrl: string;
};

export async function getDashboardBanners(role: 'student' | 'teacher') {
  const response = await fetchWebSettingsCached();
  const data = response.data || {};
  const key = role === 'teacher' ? 'teacherBanners' : 'studentBanners';
  const rawBanners = data[key];
  if (rawBanners == null) {
    return {
      banners: [] as DashboardBanner[],
      speedSeconds: 5,
    };
  }
  if (!Array.isArray(rawBanners)) {
    throw new Error('Danh sách banner trang tổng quan không hợp lệ.');
  }
  const banners = rawBanners.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('Dữ liệu banner trang tổng quan không hợp lệ.');
    }
    const banner = entry as Record<string, unknown>;
    const imagePath = typeof banner.imageUrl === 'string' ? banner.imageUrl.trim() : '';
    if (!imagePath) throw new Error('Banner trang tổng quan thiếu hình ảnh.');
    return {
      imageUrl: resolveWebAssetUrl(imagePath),
      linkUrl: typeof banner.linkUrl === 'string' ? banner.linkUrl.trim() : '',
    };
  });
  const rawSpeed = role === 'teacher' ? data.teacherBannerSpeed : data.studentBannerSpeed;
  const speedSeconds = Number.isFinite(Number(rawSpeed)) && Number(rawSpeed) > 0
    ? Number(rawSpeed)
    : 5;
  return { banners, speedSeconds };
}

export function peekCachedBrandAssets(): MobileBrandAssets | null {
  const cached = peekCached<WebSettings>(WEB_SETTINGS_CACHE_KEY);
  return cached ? mapBrandAssetsFromData(cached.data) : null;
}

export async function getBrandAssets(forceRefresh = false): Promise<MobileBrandAssets> {
  const response = await fetchWebSettingsCached(forceRefresh);
  return mapBrandAssetsFromData(response?.data);
}

export function peekCachedMobileBrandLogoUrl(brand: BrandKind = 'center'): string {
  const cached = peekCached<WebSettings>(WEB_SETTINGS_CACHE_KEY);
  return cached ? resolveWebLogoFromResponse(cached, brand) : '';
}

export async function getMobileBrandLogoUrl(brand: BrandKind = 'center', forceRefresh = false): Promise<string> {
  const response = await fetchWebSettingsCached(forceRefresh);
  return resolveWebLogoFromResponse(response, brand);
}

export function peekCachedWebLogoUrl(): string {
  return peekCachedMobileBrandLogoUrl('center');
}

export async function getWebLogoUrl(): Promise<string> {
  return getMobileBrandLogoUrl('center');
}
