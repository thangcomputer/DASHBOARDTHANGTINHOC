import {
  SEASONAL_THEMES,
  getSeasonalBannerTheme as resolveBaseSeasonalBannerTheme,
  normalizePreviewHolidayKey,
  resolvePreviewHolidayFromSearch,
  resolveSeasonalHolidayId,
} from '../../../shared/seasonalBannerTheme.mjs';

export {
  SEASONAL_THEMES,
  normalizePreviewHolidayKey,
  resolvePreviewHolidayFromSearch,
  resolveSeasonalHolidayId,
};

/**
 * Tự động phát hiện theme ngày lễ theo ngày hiện tại hoặc query param `?previewHoliday=...`.
 */
export function getSeasonalBannerTheme(date = new Date(), options = {}) {
  const opts = options && typeof options === 'object' ? { ...options } : {};
  if (opts.previewHoliday === undefined && typeof window !== 'undefined') {
    opts.previewHoliday = resolvePreviewHolidayFromSearch(window.location?.search || '');
  }
  return resolveBaseSeasonalBannerTheme(date, opts);
}
