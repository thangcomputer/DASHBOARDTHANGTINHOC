/**
 * Design tokens dùng chung cho app Mobile - đồng bộ với hệ CSS Variables bên Web (`client/src/index.css`).
 */
export const brandScale = {
  50: '#FEF2F2',
  100: '#FEE2E2',
  200: '#FECACA',
  300: '#FCA5A5',
  400: '#F87171',
  500: '#EF4444',
  600: '#DC2626',
  700: '#B91C1C',
  800: '#991B1B',
  900: '#7F1D1D',
} as const;

export const surface = {
  surface0: '#FFFFFF',
  surface1: '#F8FAFC',
  surface2: '#F1F5F9',
  canvas: '#F8FAFC',
} as const;

export const ink = {
  ink900: '#0F172A',
  ink700: '#334155',
  ink600: '#475569',
  ink400: '#94A3B8',
} as const;

export const semantic = {
  brand: brandScale[600],
  brandDark: brandScale[700],
  brandSoft: brandScale[50],
  accent: '#F59E0B',
  accentSoft: '#FEF9C3',
  info: '#0EA5E9',
  infoSoft: '#E0F2FE',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
} as const;

export const colors = {
  brand: semantic.brand,
  brandDark: semantic.brandDark,
  brandSoft: semantic.brandSoft,
  ink: ink.ink900,
  muted: '#475569',
  canvas: surface.canvas,
  surface: surface.surface0,
  line: '#E2E8F0',
  gold: semantic.accent,
  goldSoft: '#FEF9C3',
  green: '#22C55E',
  greenSoft: '#DCFCE7',
  red: semantic.danger,
  redSoft: '#FEE2E2',
  blue: '#0EA5E9',
  blueSoft: '#E0F2FE',
  purple: '#8B5CF6',
  purpleSoft: '#F5F3FF',
  overlay: 'rgba(15, 23, 42, 0.32)',
} as const;

export type Palette = { [K in keyof typeof colors]: string };
export const brandColors: Palette = {
  ...colors,
  brand: brandScale[600],
  brandDark: brandScale[700],
  brandSoft: brandScale[50],
};

export const darkPalette: Palette = {
  ...colors,
  brand: '#F87171',
  brandDark: '#EF4444',
  brandSoft: 'rgba(239, 68, 68, 0.16)',
  ink: '#F8FAFC',
  muted: '#94A3B8',
  canvas: '#0B1018',
  surface: '#111827',
  line: 'rgba(148, 163, 184, 0.22)',
  goldSoft: 'rgba(245, 158, 11, 0.18)',
  greenSoft: 'rgba(34, 197, 94, 0.16)',
  redSoft: 'rgba(220, 38, 38, 0.18)',
  blueSoft: 'rgba(14, 165, 233, 0.18)',
  purpleSoft: 'rgba(139, 92, 246, 0.18)',
  overlay: 'rgba(2, 6, 23, 0.65)',
};

/** Cờ theme hiện tại, AuthContext & ThemeContext cập nhật mỗi lần user đổi. */
export const themeState = { brand: false, dark: false };

/** Màu theo theme hiện tại (đọc lúc render). */
export const theme: Palette = new Proxy({} as Palette, {
  get: (_target, key: string) =>
    (themeState.dark ? darkPalette : themeState.brand ? brandColors : colors)[key as keyof Palette],
});

/** Tạo StyleSheet dùng bảng màu thống nhất từ design tokens (hỗ trợ cả sáng & tối). */
export function createThemedStyles<T extends object>(factory: (palette: Palette) => T, _options?: { remapGreen?: boolean }): T {
  let lightBase: T | undefined;
  let darkBase: T | undefined;
  return new Proxy({} as T, {
    get: (_target, key) => {
      if (themeState.dark) {
        darkBase ??= factory(darkPalette);
        return (darkBase as Record<PropertyKey, unknown>)[key];
      }
      lightBase ??= factory(colors);
      return (lightBase as Record<PropertyKey, unknown>)[key];
    },
  });
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
} as const;

/** Bóng Dewdrop kính mờ dịu - đồng bộ với hệ DewSkill. */
export const droplet = {
  button: '0px 4px 12px rgba(15, 23, 42, 0.08), inset 0 1.5px 0 rgba(255, 255, 255, 0.96)',
  buttonPressed: '0px 2px 6px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.92)',
  navBar: '0px -6px 24px rgba(15, 23, 42, 0.08), inset 0px 1px 0px rgba(255, 255, 255, 0.96)',
  navItemActive: '0px 4px 12px rgba(220, 38, 38, 0.18), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
  navTile: '0px 2px 6px rgba(15, 23, 42, 0.06)',
  navTileActive: '0px 5px 14px rgba(220, 38, 38, 0.24), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)',
  logo: '0px 4px 12px rgba(15, 23, 42, 0.08), inset 0px 1.5px 0px rgba(255, 255, 255, 0.96)',
  navHome: '0px 6px 18px rgba(220, 38, 38, 0.26), 0px 0px 0px 3px rgba(254, 202, 202, 0.55), inset 0px 2px 4px rgba(255, 255, 255, 0.55)',
  navHomeBrand: '0px 6px 18px rgba(220, 38, 38, 0.26), 0px 0px 0px 3px rgba(254, 202, 202, 0.55), inset 0px 2px 4px rgba(255, 255, 255, 0.55)',
} as const;

/** Cùng thang với web: tên 24, tiêu đề 20, thẻ 17, nội dung 15, phụ 13, chú thích 12. */
export const typography = {
  hero: 24,
  display: 20,
  title: 17,
  heading: 17,
  subheading: 15,
  body: 15,
  small: 13,
  secondary: 13,
  caption: 12,
  micro: 12,
} as const;

export const fontWeights = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
} as const;

/** Thẻ / modal / ô nhập kính mờ Dewdrop đồng bộ Web & Mobile. */
export const surfaces = {
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  modal: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 10,
  },
  input: {
    minHeight: 48,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
} as const;

export const darkColors = {
  canvas: '#0B1018',
  surface: '#111827',
  surfaceElevated: '#1E293B',
  line: 'rgba(148, 163, 184, 0.22)',
  ink: '#F8FAFC',
  muted: '#94A3B8',
  brand: '#F87171',
  brandDark: '#EF4444',
  brandSoft: 'rgba(239, 68, 68, 0.16)',
} as const;

export const tabularNums = {
  fontVariant: ['tabular-nums'] as const,
};
