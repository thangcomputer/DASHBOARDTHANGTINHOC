import { Platform, type ImageSourcePropType } from 'react-native';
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
import { peekCachedSeasonalConfig, useWebSettingsSnapshot } from '../services/webSettingsApi';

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

export interface HolidayAvatarFramePalette {
  ringStart: string;
  ringMid: string;
  ringEnd: string;
  trimLight: string;
  trimDark: string;
  glow: string;
  accent: string;
}

export interface MobileHolidayAvatarFrame {
  id: string;
  order: number;
  name: string;
  shortLabel: string;
  dateSummary: string;
  calendarType: 'solar' | 'lunar';
  fileName: string;
  imagePath: string;
  hasCustomAsset: boolean;
  frameScale: number;
  offsetX: number;
  offsetY: number;
  palette: HolidayAvatarFramePalette;
  ornamentType: string;
  imageSource: ImageSourcePropType | null;
}

export const MOBILE_AVATAR_FRAME_SOURCES: Partial<Record<string, ImageSourcePropType>> = {
  'tet-duong-lich': require('../assets/avatar-frames/frame-tet-duong-lich.png'),
  'tet-nguyen-dan': require('../assets/avatar-frames/frame-tet-nguyen-dan.png'),
  'gio-to-hung-vuong': require('../assets/avatar-frames/frame-gio-to-hung-vuong.png'),
  'giai-phong-mien-nam': require('../assets/avatar-frames/frame-giai-phong-mien-nam.png'),
  'quoc-te-lao-dong': require('../assets/avatar-frames/frame-quoc-te-lao-dong.png'),
  'thuong-binh-liet-si': require('../assets/avatar-frames/frame-thuong-binh-liet-si.png'),
  'quoc-khanh': require('../assets/avatar-frames/frame-quoc-khanh.png'),
  'nha-giao-viet-nam': require('../assets/avatar-frames/frame-nha-giao-viet-nam.png'),
  'van-hoa-viet-nam': require('../assets/avatar-frames/frame-van-hoa-viet-nam.png'),
};

export function getActiveHolidayAvatarFrame(
  date: Date = new Date(),
  options: { previewFrame?: string | null; seasonalConfig?: Record<string, unknown> | null } = {},
): MobileHolidayAvatarFrame | null {
  const opts = { ...options };
  if (opts.previewFrame === undefined && Platform.OS === 'web' && typeof window !== 'undefined') {
    opts.previewFrame = resolvePreviewFrameFromSearch(window.location?.search || '');
  }
  if (opts.seasonalConfig === undefined) {
    opts.seasonalConfig = peekCachedSeasonalConfig();
  }
  const resolved = resolveBaseHolidayAvatarFrame(date, opts);
  if (!resolved) return null;

  const registeredSource = MOBILE_AVATAR_FRAME_SOURCES[resolved.id] ?? null;
  const imageSource = resolved.hasCustomAsset ? registeredSource : null;

  return {
    ...(resolved as Omit<MobileHolidayAvatarFrame, 'imageSource'>),
    imageSource,
  };
}

export function useHolidayAvatarFrame(
  options: { previewFrame?: string | null; enabled?: boolean } = {},
): MobileHolidayAvatarFrame | null {
  const webSettings = useWebSettingsSnapshot();
  if (options.enabled === false) return null;
  return getActiveHolidayAvatarFrame(new Date(), {
    previewFrame: options.previewFrame,
    seasonalConfig: webSettings?.seasonalConfig ?? peekCachedSeasonalConfig(),
  });
}
