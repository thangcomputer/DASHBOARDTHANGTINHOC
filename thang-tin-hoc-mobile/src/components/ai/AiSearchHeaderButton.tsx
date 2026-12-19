import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Search } from 'lucide-react-native';
import { useAppTheme } from '../../theme/ThemeContext';
import { dewGradients } from '../../theme/dewskillTokens';
import { DewGradientFill } from '../dewskill/DewGradientFill';

type Props = {
  onPress: () => void;
  onOpenSearch?: () => void;
  onOpenAI?: () => void;
  compact?: boolean;
  iconOnly?: boolean;
};

/**
 * Viên thuốc gọn 1 khối ([🔍 | AI]) trên Header Mobile App —
 * Đồng bộ nút AI Giọt Nước 3D (DewDrop Leaf-Green) cho mọi tài khoản.
 */
export function AiSearchHeaderButton({ onPress, onOpenSearch, onOpenAI }: Props) {
  const { isDark } = useAppTheme();
  const handleSearch = onOpenSearch || onPress;
  const handleAI = onOpenAI || onPress;
  const webNoOutline = Platform.OS === 'web'
    ? ({ outlineStyle: 'none', outlineWidth: 0, cursor: 'pointer' } as unknown as ViewStyle)
    : undefined;

  return (
    <View style={[styles.pill, styles.pillDew, isDark && styles.pillDark]}>
      <Pressable
        onPress={handleSearch}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 2 }}
        accessibilityRole="button"
        accessibilityLabel="Tìm kiếm"
        style={({ pressed }) => [
          styles.searchBtn,
          webNoOutline,
          pressed && (isDark ? styles.searchBtnPressedDark : styles.searchBtnPressed),
        ]}
      >
        <Search size={17} strokeWidth={2.2} color={isDark ? '#E2E8F0' : '#475569'} />
      </Pressable>

      <View style={[styles.divider, isDark && styles.dividerDark]} pointerEvents="none" />

      <Pressable
        onPress={handleAI}
        hitSlop={{ top: 4, bottom: 4, left: 2, right: 4 }}
        accessibilityRole="button"
        accessibilityLabel="Mở Trợ lý AI GiaSuTinHoc24h"
        style={({ pressed }) => [
          styles.aiBtn,
          webNoOutline,
          pressed && styles.aiBtnDewPressed,
        ]}
      >
        <DewGradientFill colors={dewGradients.primary} direction="vertical" borderRadius={14} />
        <View pointerEvents="none" style={styles.aiGloss} />
        <Text style={styles.aiBtnText}>AI</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 36,
    padding: 4,
    borderRadius: 9999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(187, 247, 208, 0.95)',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#15803D',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  pillDew: {
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.90)',
    boxShadow: '0 4px 12px -4px rgba(21, 128, 61, 0.12), inset 0 1.5px 1px rgba(255, 255, 255, 0.96)',
  },
  pillDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  searchBtn: {
    width: 32,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnPressed: {
    backgroundColor: '#F1F5F9',
    transform: [{ scale: 0.95 }],
  },
  searchBtnPressedDark: {
    backgroundColor: '#334155',
    transform: [{ scale: 0.95 }],
  },
  divider: {
    width: 1,
    height: 16,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 4,
  },
  dividerDark: {
    backgroundColor: '#334155',
  },
  aiBtn: {
    position: 'relative',
    overflow: 'hidden',
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#16A34A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    borderBottomColor: 'rgba(21, 128, 61, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#16A34A',
    shadowOpacity: 0.28,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  aiGloss: {
    position: 'absolute',
    top: 2,
    left: 6,
    right: 6,
    height: '42%',
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  aiBtnDewPressed: {
    transform: [{ scale: 0.96 }],
    opacity: 0.94,
  },
  aiBtnText: {
    position: 'relative',
    zIndex: 1,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
