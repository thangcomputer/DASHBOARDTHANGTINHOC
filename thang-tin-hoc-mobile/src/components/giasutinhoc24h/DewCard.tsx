import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { dewColors, dewGradients, dewShadows } from '../../theme/giaSuTinHoc24hTokens';
import { useAppTheme } from '../../theme/ThemeContext';
import { DewGradientFill } from './DewGradientFill';

export type DewCardAccent = 'none' | 'emerald' | 'blue' | 'amber' | 'danger' | 'rose';

interface DewCardProps {
  children: React.ReactNode;
  accent?: DewCardAccent;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  /** Chỉ bật khi chữ/icon bên trong cũng đổi màu theo giao diện tối; nếu không thẻ giữ nền sáng để chữ luôn đọc được. */
  adaptive?: boolean;
}

const ACCENT_GRADIENTS: Record<Exclude<DewCardAccent, 'none'>, readonly string[]> = {
  emerald: dewGradients.accentEmerald,
  blue: dewGradients.accentBlue,
  amber: dewGradients.accentAmber,
  danger: dewGradients.accentDanger,
  rose: dewGradients.accentDanger,
};

/**
 * Thẻ kính giọt nước 3D (.dew-card / .dew-app-card) kèm thanh nhấn 3px ở cạnh trên.
 */
export function DewCard({ children, accent = 'none', style, contentStyle, adaptive = false }: DewCardProps) {
  const { isDark } = useAppTheme();
  return (
    <View style={[styles.card, dewShadows.card, isDark && (adaptive ? styles.cardDark : styles.cardLightOnDark), style]}>
      {accent !== 'none' && accent !== 'emerald' ? (
        <View pointerEvents="none" style={styles.accentBar}>
          <DewGradientFill colors={ACCENT_GRADIENTS[accent]} direction="horizontal" />
        </View>
      ) : null}
      <View style={[styles.inner, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 15,
    backgroundColor: dewColors.surfaceCard,
    borderWidth: 1,
    borderColor: dewColors.border,
  },
  cardDark: {
    backgroundColor: '#111827',
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  cardLightOnDark: {
    backgroundColor: '#FFFFFF',
  },
  accentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    zIndex: 2,
  },
  inner: {
    padding: 13,
    gap: 10,
  },
});
