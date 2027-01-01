import { useEffect, useState } from 'react';
import { DeviceEventEmitter, Platform } from 'react-native';
import { filterActiveBannersByDate } from '../../../shared/seasonalConfig.mjs';
import { SOCKET_EVENTS } from './socketService';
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
  seasonalConfig?: Record<string, unknown> | null;
};

type WebSettings = {
  data?: WebSettingsData;
};

export type MobileBrandAssets = {
  centerWebLogoUrl: string;
  centerMobileLogoUrl: string;
  giaSuTinHoc24hWebLogoUrl: string;
  dewskillMobileLogoUrl: string;
  centerFaviconUrl: string;
  adminFaviconUrl: string;
  dewskillFaviconUrl: string;
};

export function resolveWebAssetUrl(value: string): string {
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
    giaSuTinHoc24hWebLogoUrl: dewWeb,
    dewskillMobileLogoUrl: dewMobile,
    centerFaviconUrl: resolveWebAssetUrl(d.faviconUrl || ''),
    adminFaviconUrl: resolveWebAssetUrl(d.faviconAdminUrl || ''),
    dewskillFaviconUrl: resolveWebAssetUrl(d.dewskillFaviconUrl || ''),
  };
}

export function resolveMobileWebFavicon(
  assets: MobileBrandAssets | null | undefined,
  opts: { isAdmin?: boolean; isGiaSuTinHoc24h?: boolean } = {},
): { href: string; isCustom: boolean } {
  const isAdmin = !!opts.isAdmin;
  const isGiaSuTinHoc24h = !isAdmin && !!opts.isGiaSuTinHoc24h;
  const custom = isAdmin
    ? (assets?.adminFaviconUrl || assets?.centerFaviconUrl || '')
    : isGiaSuTinHoc24h
      ? (assets?.dewskillFaviconUrl || '')
      : (assets?.centerFaviconUrl || '');
  if (custom) {
    return { href: custom, isCustom: true };
  }
  const webBaseUrl = getConfiguredWebBaseUrl();
  if (isGiaSuTinHoc24h) {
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
  startDate?: string;
  endDate?: string;
  targetScope?: string;
};

export async function getDashboardBanners(
  role: 'student' | 'teacher',
  options: { audience?: 'all' | 'center' | 'dewskill'; forceRefresh?: boolean } = {},
) {
  const response = await fetchWebSettingsCached(Boolean(options.forceRefresh));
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
  const normalized = rawBanners.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('Dữ liệu banner trang tổng quan không hợp lệ.');
    }
    const banner = entry as Record<string, unknown>;
    const imagePath = typeof banner.imageUrl === 'string' ? banner.imageUrl.trim() : '';
    if (!imagePath) throw new Error('Banner trang tổng quan thiếu hình ảnh.');
    return {
      imageUrl: resolveWebAssetUrl(imagePath),
      linkUrl: typeof banner.linkUrl === 'string' ? banner.linkUrl.trim() : '',
      startDate: typeof banner.startDate === 'string' ? banner.startDate : '',
      endDate: typeof banner.endDate === 'string' ? banner.endDate : '',
      targetScope: typeof banner.targetScope === 'string' ? banner.targetScope : 'all',
    };
  });
  const audience = options.audience || 'all';
  const banners = filterActiveBannersByDate(normalized, new Date(), audience) as DashboardBanner[];
  const rawSpeed = role === 'teacher' ? data.teacherBannerSpeed : data.studentBannerSpeed;
  const speedSeconds = Number.isFinite(Number(rawSpeed)) && Number(rawSpeed) > 0
    ? Number(rawSpeed)
    : 5;
  return { banners, speedSeconds };
}

export function peekCachedSeasonalConfig(): Record<string, unknown> | null {
  const cached = peekCached<WebSettings>(WEB_SETTINGS_CACHE_KEY);
  const cfg = cached?.data?.seasonalConfig;
  return cfg && typeof cfg === 'object' ? cfg : null;
}

export async function getSeasonalConfig(forceRefresh = false): Promise<Record<string, unknown> | null> {
  const response = await fetchWebSettingsCached(forceRefresh);
  const cfg = response?.data?.seasonalConfig;
  return cfg && typeof cfg === 'object' ? cfg : null;
}

export function useWebSettingsSnapshot() {
  const [data, setData] = useState<WebSettingsData | null>(() => {
    return peekCached<WebSettings>(WEB_SETTINGS_CACHE_KEY)?.data || null;
  });

  useEffect(() => {
    let cancelled = false;
    fetchWebSettingsCached(false)
      .then((res) => {
        if (!cancelled && res?.data) setData(res.data);
      })
      .catch(() => {});

    const sub = DeviceEventEmitter.addListener(SOCKET_EVENTS.WEB_SETTINGS_UPDATED, (payload) => {
      if (cancelled) return;
      if (payload && typeof payload === 'object' && 'seasonalConfig' in payload) {
        setData((prev) => ({ ...(prev || {}), ...(payload as WebSettingsData) }));
      } else {
        fetchWebSettingsCached(true)
          .then((res) => {
            if (!cancelled && res?.data) setData(res.data);
          })
          .catch(() => {});
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  return data;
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
