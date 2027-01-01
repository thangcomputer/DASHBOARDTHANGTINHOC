import { useEffect, useState } from 'react';
import {
  EXTRA_HOLIDAY_BANNER_THEMES,
  SEASONAL_THEMES,
  getSeasonalBannerTheme as resolveBaseSeasonalBannerTheme,
  normalizePreviewHolidayKey,
  resolvePreviewHolidayFromSearch,
  resolveSeasonalHolidayId,
} from '../../../shared/seasonalBannerTheme.mjs';
import { getWebSeasonalState, useWebSeasonalState } from './seasonalSettingsStore';

export {
  EXTRA_HOLIDAY_BANNER_THEMES,
  SEASONAL_THEMES,
  normalizePreviewHolidayKey,
  resolvePreviewHolidayFromSearch,
  resolveSeasonalHolidayId,
};

function getWindowSearch() {
  if (typeof window === 'undefined') return '';
  return window.location?.search || '';
}

/**
 * Tự động phát hiện theme ngày lễ theo ngày hiện tại, cấu hình Admin hoặc query param `?previewHoliday=...`.
 */
export function getSeasonalBannerTheme(date = new Date(), options = {}) {
  const opts = options && typeof options === 'object' ? { ...options } : {};
  if (opts.previewHoliday === undefined) {
    opts.previewHoliday = resolvePreviewHolidayFromSearch(getWindowSearch());
  }
  if (opts.seasonalConfig === undefined) {
    const snap = getWebSeasonalState();
    opts.seasonalConfig = snap.seasonalConfig;
  }
  return resolveBaseSeasonalBannerTheme(date, opts);
}

/**
 * React hook tự động đồng bộ banner theo Admin settings (Socket/Web event), URL ?previewHoliday, và thời gian thực.
 */
export function useSeasonalBannerTheme({
  date,
  previewHoliday,
  isGiaSuTinHoc24h = false,
  role = 'student',
} = {}) {
  const { seasonalConfig } = useWebSeasonalState();
  const [search, setSearch] = useState(getWindowSearch);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncSearch = () => setSearch(getWindowSearch());
    window.addEventListener('popstate', syncSearch);
    window.addEventListener('hashchange', syncSearch);
    syncSearch();
    const timer = setInterval(() => setNowTick(Date.now()), 60_000);
    return () => {
      window.removeEventListener('popstate', syncSearch);
      window.removeEventListener('hashchange', syncSearch);
      clearInterval(timer);
    };
  }, []);

  const resolvedPreview = previewHoliday !== undefined
    ? previewHoliday
    : resolvePreviewHolidayFromSearch(search || getWindowSearch());

  return resolveBaseSeasonalBannerTheme(date || new Date(nowTick), {
    previewHoliday: resolvedPreview,
    isGiaSuTinHoc24h,
    role,
    seasonalConfig,
  });
}
