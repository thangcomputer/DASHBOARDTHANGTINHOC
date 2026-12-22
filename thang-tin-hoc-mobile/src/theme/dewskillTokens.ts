import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/** Type scale giasutinhoc24h - 12 / 14 / 16 / 20 / 24 / 32 */
export const dewType = {
  micro: 12,
  caption: 14,
  body: 16,
  title: 20,
  display: 24,
  hero: 32,
} as const;

export const dewFontFamily = {
  regular: 'BeVietnamPro_400Regular',
  medium: 'BeVietnamPro_500Medium',
  semibold: 'BeVietnamPro_600SemiBold',
  bold: 'BeVietnamPro_700Bold',
  web: '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
} as const;

export const dewTextBase: TextStyle = {
  fontFamily: Platform.OS === 'web' ? dewFontFamily.web : dewFontFamily.regular,
  fontSize: dewType.body,
};

/** Bo góc đồng tâm (Concentric Radii) giasutinhoc24h - đồng bộ với giasutinhoc24h-tokens.css */
export const dewRadius = {
  card: 16,
  inner: 12,
  control: 12,
  pill: 9999,
  modal: 20,
} as const;

/** Nhịp khoảng cách 8px giasutinhoc24h - 4 / 8 / 12 / 16 / 20 / 24 / 32 */
export const dewSpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

/**
 * Hệ thống token Giọt Nước 3D (Dewdrop Glossy) cho nền tảng giasutinhoc24h trên Mobile.
 * Single Source of Truth đồng bộ 100% với client/src/styles/giasutinhoc24h-tokens.css.
 * CHỈ áp dụng khi isgiasutinhoc24hAccount(user) === true.
 */
export const dewColors = {
  /* 1. Nền & Bề mặt (Trắng sạch & xám slate trung tính) */
  canvasTop: '#F8FAFC',
  canvasMid: '#F8FAFC',
  canvasBottom: '#FFFFFF',
  canvasBg: '#F8FAFC',
  surfaceCard: 'rgba(255, 255, 255, 0.94)',
  surfaceSolid: '#FFFFFF',
  surfaceSoft: '#F8FAFC',
  surfaceSky: '#F0F9FF',
  cardBg: 'rgba(255, 255, 255, 0.94)',
  cardBorder: '#E2E8F0',
  modalBg: 'rgba(255, 255, 255, 0.97)',

  /* 2. Đỏ thương hiệu (tiết chế cho CTA chính & active nav) + Xanh lá ngữ nghĩa */
  lime400: '#65E01B',
  lime500: '#58CC02',
  primary400: '#F87171',
  primary500: '#EF4444',
  primary600: '#DC2626',
  primary700: '#B91C1C',
  primarySoft: '#FEE2E2',
  primaryTint: '#FEF2F2',
  emerald: '#22C55E',
  emeraldLight: '#4ADE80',
  emeraldDark: '#16A34A',
  emeraldDeep: '#15803D',
  emeraldSoft: '#ECFDF5',
  emeraldTint: '#DCFCE7',
  emeraldBorder: '#BBF7D0',

  /* 3. Xanh dương Laptop (Thẻ khóa học, Nút Bắt đầu, Đánh giá năng lực, Giọt 2) */
  blue400: '#38BDF8',
  blue500: '#0EA5E9',
  blue600: '#0284C7',
  blueSoft: '#E0F2FE',
  sky: '#0EA5E9',
  skyLight: '#38BDF8',
  skyDark: '#0284C7',
  skySoft: '#F0F9FF',
  skyTint: '#E0F2FE',

  /* 4. Vàng nắng Linh Vật (Streak, XP, Bảng xếp hạng, Gói AI Pro) */
  amber400: '#FACC15',
  amber500: '#F59E0B',
  amber600: '#D97706',
  amberSoft: '#FEF9C3',
  amber: '#F59E0B',
  amberLight: '#FDE68A',
  amberDark: '#D97706',
  orange: '#F59E0B',
  orangeDark: '#D97706',

  /* 5. Đỏ san hô (Trả lời sai, Mức Khó, Cảnh báo) */
  danger500: '#EF4444',
  danger600: '#DC2626',
  dangerSoft: '#FEF2F2',
  rose: '#EF4444',
  roseDark: '#DC2626',
  red: '#EF4444',
  redDark: '#DC2626',

  /* 6. Chữ & Viền */
  text1: '#0F172A',
  text2: '#475569',
  text3: '#64748B',
  ink: '#0F172A',
  muted: '#475569',
  subtle: '#64748B',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  lineSoft: '#E2E8F0',
};

export const dewBadges = {
  emerald: {
    bg: '#ECFDF5',
    text: '#15803D',
    border: 'rgba(22, 163, 74, 0.24)',
  },
  blue: {
    bg: dewColors.blueSoft,
    text: dewColors.blue600,
    border: 'rgba(14, 165, 233, 0.28)',
  },
  amber: {
    bg: dewColors.amberSoft,
    text: dewColors.amber600,
    border: 'rgba(245, 158, 11, 0.28)',
  },
  danger: {
    bg: dewColors.dangerSoft,
    text: dewColors.danger600,
    border: 'rgba(239, 68, 68, 0.28)',
  },
} as const;

export const dewGradients = {
  primary: ['#DC2626', '#B91C1C', '#991B1B'] as const,
  banner: ['#0F172A', '#1E293B', '#334155'] as const,
  white: ['#FFFFFF', '#F8FAFC', '#F1F5F9'] as const,
  blue: ['#38BDF8', '#0EA5E9', '#0284C7'] as const,
  amber: ['#FACC15', '#F59E0B', '#D97706'] as const,
  orange: ['#FACC15', '#F59E0B', '#D97706'] as const,
  danger: ['#F87171', '#EF4444', '#DC2626'] as const,
  red: ['#F87171', '#EF4444', '#DC2626'] as const,
  gold: ['#FACC15', '#F59E0B', '#D97706'] as const,
  accentEmerald: ['#22C55E', '#22C55E'] as const,
  accentBlue: ['#0EA5E9', '#0EA5E9'] as const,
  accentAmber: ['#F59E0B', '#F59E0B'] as const,
  accentDanger: ['#EF4444', '#EF4444'] as const,
  accentRose: ['#EF4444', '#EF4444'] as const,
  heroMintSky: ['#FFFFFF', '#F8FAFC', '#F8FAFC'] as const,
  canvasSpace: ['#F8FAFC', '#F8FAFC', '#FFFFFF'] as const,
  sidebarActive: ['#DC2626', '#B91C1C', '#991B1B'] as const,
  aiCardHigh: ['#22C55E', '#16A34A', '#15803D'] as const,
  aiCardLow: ['#FACC15', '#F59E0B', '#D97706'] as const,
  aiCardEmpty: ['#F87171', '#EF4444', '#DC2626'] as const,
  aiCardGold: ['#FEF9C3', '#FACC15', '#F59E0B'] as const,
};

export const dewShadows: Record<
  'card' | 'modal' | 'btnPrimary' | 'btnWhite' | 'btnBlue' | 'btnAmber' | 'btnOrange' | 'btnDanger' | 'btnRed' | 'btnGold',
  ViewStyle
> = {
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
    ...(Platform.OS === 'web'
      ? {
        boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05), inset 0 1.5px 0 rgba(255, 255, 255, 0.96)',
      }
      : {}),
  } as ViewStyle,
  modal: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    ...(Platform.OS === 'web'
      ? {
        boxShadow: '0 16px 36px -12px rgba(15, 23, 42, 0.14), 0 4px 12px rgba(15, 23, 42, 0.05)',
      }
      : {}),
  } as ViewStyle,
  btnPrimary: {
    shadowColor: '#991B1B',
    shadowOpacity: 0.20,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    ...(Platform.OS === 'web'
      ? {
        boxShadow: '0 4px 12px rgba(153, 27, 27, 0.22), inset 0 1.5px 0 rgba(255, 255, 255, 0.32)',
      }
      : {}),
  } as ViewStyle,
  btnWhite: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08), inset 0 1.5px 0 #FFFFFF' }
      : {}),
  } as ViewStyle,
  btnBlue: {
    shadowColor: '#0284C7',
    shadowOpacity: 0.26,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 5px 14px rgba(2, 132, 199, 0.28), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)' }
      : {}),
  } as ViewStyle,
  btnAmber: {
    shadowColor: '#D97706',
    shadowOpacity: 0.26,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 16px rgba(217, 119, 6, 0.28), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)' }
      : {}),
  } as ViewStyle,
  btnOrange: {
    shadowColor: '#D97706',
    shadowOpacity: 0.26,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 16px rgba(217, 119, 6, 0.28), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)' }
      : {}),
  } as ViewStyle,
  btnDanger: {
    shadowColor: '#DC2626',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 16px rgba(220, 38, 38, 0.26), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)' }
      : {}),
  } as ViewStyle,
  btnRed: {
    shadowColor: '#DC2626',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 16px rgba(220, 38, 38, 0.26), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)' }
      : {}),
  } as ViewStyle,
  btnGold: {
    shadowColor: '#D97706',
    shadowOpacity: 0.26,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 16px rgba(217, 119, 6, 0.28), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)' }
      : {}),
  } as ViewStyle,
};
