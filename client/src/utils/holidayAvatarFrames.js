import { useEffect, useState } from 'react';
import {
  ALL_HOLIDAY_AVATAR_FRAME_LIST,
  ALL_HOLIDAY_AVATAR_FRAMES,
  HOLIDAY_AVATAR_FRAME_IDS,
  HOLIDAY_AVATAR_FRAME_LIST,
  HOLIDAY_AVATAR_FRAMES,
  LUNAR_AVATAR_FRAME_RANGES,
  SEASONAL_COMPANION_AVATAR_FRAMES,
  getActiveHolidayAvatarFrame as resolveBaseHolidayAvatarFrame,
  normalizeHolidayFrameKey,
  resolveActiveHolidayFrameId,
  resolvePreviewFrameFromSearch,
} from '../../../shared/holidayAvatarFrames.mjs';
import { getWebSeasonalState, useWebSeasonalState } from './seasonalSettingsStore';

export {
  ALL_HOLIDAY_AVATAR_FRAME_LIST,
  ALL_HOLIDAY_AVATAR_FRAMES,
  HOLIDAY_AVATAR_FRAME_IDS,
  HOLIDAY_AVATAR_FRAME_LIST,
  HOLIDAY_AVATAR_FRAMES,
  LUNAR_AVATAR_FRAME_RANGES,
  SEASONAL_COMPANION_AVATAR_FRAMES,
  normalizeHolidayFrameKey,
  resolveActiveHolidayFrameId,
  resolvePreviewFrameFromSearch,
};

function getWindowSearch() {
  if (typeof window === 'undefined') return '';
  return window.location?.search || '';
}

/**
 * Trả về cấu hình khung avatar ngày lễ đang kích hoạt theo ngày hiện tại, cấu hình Admin hoặc `?previewFrame=` / `?previewHoliday=`.
 */
export function getActiveHolidayAvatarFrame(date = new Date(), options = {}) {
  const opts = options && typeof options === 'object' ? { ...options } : {};
  if (opts.previewFrame === undefined) {
    opts.previewFrame = resolvePreviewFrameFromSearch(getWindowSearch());
  }
  if (opts.seasonalConfig === undefined) {
    opts.seasonalConfig = getWebSeasonalState().seasonalConfig;
  }
  return resolveBaseHolidayAvatarFrame(date, opts);
}

/**
 * React hook tự cập nhật khi Admin settings hoặc URL query param (`?previewFrame=` / `?previewHoliday=`) thay đổi.
 */
export function useHolidayAvatarFrame({ date, previewFrame, enabled = true, isGiaSuTinHoc24h, role } = {}) {
  const { seasonalConfig } = useWebSeasonalState();
  const [search, setSearch] = useState(getWindowSearch);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncSearch = () => {
      setSearch(getWindowSearch());
    };
    window.addEventListener('popstate', syncSearch);
    window.addEventListener('hashchange', syncSearch);
    syncSearch();
    return () => {
      window.removeEventListener('popstate', syncSearch);
      window.removeEventListener('hashchange', syncSearch);
    };
  }, []);

  if (!enabled) return null;
  const resolvedPreview = previewFrame !== undefined
    ? previewFrame
    : resolvePreviewFrameFromSearch(search || getWindowSearch());

  return resolveBaseHolidayAvatarFrame(date || new Date(), {
    previewFrame: resolvedPreview,
    seasonalConfig,
    isGiaSuTinHoc24h,
    role,
  });
}
