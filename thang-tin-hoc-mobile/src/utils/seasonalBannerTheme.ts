import { Platform, type ImageSourcePropType } from 'react-native';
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

export interface MobileSeasonalBannerTheme {
  id: string;
  isHoliday: boolean;
  isLight: boolean;
  badgeText: string;
  greetingPrefix: string | null;
  greetingQuote: string;
  bgGradient: string;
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
  'trung-thu': require('../assets/mascots/seasonal/mascot-trung-thu.png'),
  '19-11': require('../assets/mascots/seasonal/mascot-19-11.png'),
  '20-11': require('../assets/mascots/seasonal/mascot-20-11.png'),
  noel: require('../assets/mascots/seasonal/mascot-noel.png'),
  'van-hoa': require('../assets/mascots/seasonal/mascot-van-hoa.png'),
  normal: require('../assets/mascots/mascot-graduation.png'),
};

export function getSeasonalBannerTheme(
  date: Date = new Date(),
  options: { previewHoliday?: string | null; isDewSkill?: boolean } = {},
): MobileSeasonalBannerTheme {
  const opts = { ...options };
  if (opts.previewHoliday === undefined && Platform.OS === 'web' && typeof window !== 'undefined') {
    opts.previewHoliday = resolvePreviewHolidayFromSearch(window.location?.search || '');
  }
  const resolved = resolveBaseSeasonalBannerTheme(date, opts);
  const mascotSource = MOBILE_MASCOT_SOURCES[resolved.mascotKey] || MOBILE_MASCOT_SOURCES.normal;
  const gradColors = (
    Array.isArray(resolved.mobileGradientColors) && resolved.mobileGradientColors.length >= 2
      ? resolved.mobileGradientColors
      : ['#22C55E', '#16A34A']
  ) as [string, string, ...string[]];

  return {
    ...(resolved as Omit<MobileSeasonalBannerTheme, 'mascotSource' | 'mobileGradientColors'>),
    mobileGradientColors: gradColors,
    mascotSource,
  };
}
