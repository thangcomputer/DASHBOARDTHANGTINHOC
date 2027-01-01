import { useEffect, useState } from 'react';
import { Platform, type ImageSourcePropType } from 'react-native';
import {
  EXTRA_HOLIDAY_BANNER_THEMES,
  SEASONAL_THEMES,
  getSeasonalBannerTheme as resolveBaseSeasonalBannerTheme,
  normalizePreviewHolidayKey,
  resolvePreviewHolidayFromSearch,
  resolveSeasonalHolidayId,
} from '../../../shared/seasonalBannerTheme.mjs';
import {
  peekCachedSeasonalConfig,
  resolveWebAssetUrl,
  useWebSettingsSnapshot,
} from '../services/webSettingsApi';

export {
  EXTRA_HOLIDAY_BANNER_THEMES,
  SEASONAL_THEMES,
  normalizePreviewHolidayKey,
  resolvePreviewHolidayFromSearch,
  resolveSeasonalHolidayId,
};

export interface MobileSeasonalBannerTheme {
  id: string;
  isHoliday: boolean;
  isLight: boolean;
  badgeText: string;
  greetingPrefix: string | null;
  greetingQuote: string;
  bgGradient: string;
  pastelGradientColors: [string, string, ...string[]];
  mobileBgGradient: string;
  mobileGradientColors: [string, string, ...string[]];
  borderColor: string;
  textColor: string;
  subTextColor: string;
  mobileTextColor: string;
  accentColor: string;
  badgeBg: string;
  badgeTextColor: string;
  badgeBorder: string;
  chipBg: string;
  chipText: string;
  chipBorder: string;
  holidayPillText?: string | null;
  holidayPillEmoji?: string | null;
  holidayPillBg?: string | null;
  holidayPillTextColor?: string | null;
  holidayPillBorder?: string | null;
  ringColor?: string;
  ringFill?: string;
  practiceTileBg?: string;
  practiceTileBorder?: string;
  practiceBadgeBg?: string;
  practiceBadgeText?: string;
  practiceBadgeBorder?: string;
  customImageUrl?: string;
  syncedFrameId?: string | null;
  mascotKey: string;
  mascotImage: string;
  mascotSource: ImageSourcePropType;
  patternType: string;
}

const MOBILE_MASCOT_SOURCES: Record<string, ImageSourcePropType> = {
  tet: require('../assets/mascots/seasonal/mascot-tet.png'),
  'new-year': require('../assets/mascots/seasonal/mascot-new-year.png'),
  '8-3': require('../assets/mascots/seasonal/mascot-8-3.png'),
  flag: require('../assets/mascots/seasonal/mascot-flag.png'),
  '2-9': require('../assets/mascots/seasonal/mascot-2-9.png'),
  'trung-thu': require('../assets/mascots/seasonal/mascot-trung-thu.png'),
  '19-11': require('../assets/mascots/seasonal/mascot-19-11.png'),
  '20-11': require('../assets/mascots/seasonal/mascot-20-11.png'),
  noel: require('../assets/mascots/seasonal/mascot-noel.png'),
  'van-hoa': require('../assets/mascots/seasonal/mascot-van-hoa.png'),
  'gio-to-hung-vuong': require('../assets/mascots/seasonal/mascot-van-hoa.png'),
  'quoc-te-lao-dong': require('../assets/mascots/seasonal/mascot-flag.png'),
  'thuong-binh-liet-si': require('../assets/mascots/seasonal/mascot-flag.png'),
  normal: require('../assets/mascots/seasonal/mascot-normal.png'),
};

export function getSeasonalBannerTheme(
  date: Date = new Date(),
  options: {
    previewHoliday?: string | null;
    isGiaSuTinHoc24h?: boolean;
    role?: string;
    seasonalConfig?: Record<string, unknown> | null;
  } = {},
): MobileSeasonalBannerTheme {
  const opts = { ...options };
  if (opts.previewHoliday === undefined && Platform.OS === 'web' && typeof window !== 'undefined') {
    opts.previewHoliday = resolvePreviewHolidayFromSearch(window.location?.search || '');
  }
  if (opts.seasonalConfig === undefined) {
    opts.seasonalConfig = peekCachedSeasonalConfig();
  }
  const resolved = resolveBaseSeasonalBannerTheme(date, opts);
  const customUri = resolved.customImageUrl ? resolveWebAssetUrl(resolved.customImageUrl) : '';
  const mascotSource: ImageSourcePropType = customUri
    ? { uri: customUri }
    : (MOBILE_MASCOT_SOURCES[resolved.mascotKey] || MOBILE_MASCOT_SOURCES.normal);
  const gradColors = (
    Array.isArray(resolved.mobileGradientColors) && resolved.mobileGradientColors.length >= 2
      ? resolved.mobileGradientColors
      : ['#22C55E', '#16A34A']
  ) as [string, string, ...string[]];
  const pastelColors = (
    Array.isArray(resolved.pastelGradientColors) && resolved.pastelGradientColors.length >= 2
      ? resolved.pastelGradientColors
      : ['#F0FDF4', '#ECFDF5', '#DCFCE7']
  ) as [string, string, ...string[]];

  return {
    ...(resolved as Omit<MobileSeasonalBannerTheme, 'mascotSource' | 'mobileGradientColors' | 'pastelGradientColors'>),
    mobileGradientColors: gradColors,
    pastelGradientColors: pastelColors,
    mascotSource,
  };
}

export function useSeasonalBannerTheme(
  options: { previewHoliday?: string | null; isGiaSuTinHoc24h?: boolean; role?: string } = {},
): MobileSeasonalBannerTheme {
  const webSettings = useWebSettingsSnapshot();
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  return getSeasonalBannerTheme(new Date(nowTick), {
    ...options,
    seasonalConfig: webSettings?.seasonalConfig ?? peekCachedSeasonalConfig(),
  });
}
