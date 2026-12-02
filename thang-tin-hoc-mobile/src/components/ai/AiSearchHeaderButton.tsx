import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Search } from 'lucide-react-native';
import { useAppTheme } from '../../theme/ThemeContext';

type Props = {
  onPress: () => void;
  onOpenSearch?: () => void;
  onOpenAI?: () => void;
  compact?: boolean;
  iconOnly?: boolean;
};

/**
 * Mẫu 2 - Viên thuốc gọn 1 khối ([🔍 | AI]) trên Header Mobile App:
 * - DewSkill: viền xanh lá non + nút AI Xanh Linh Vật (#16A34A)
 * - Trung tâm: giữ nguyên 100% emerald gốc (#059669)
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
        accessibilityLabel="Mở Trợ lý AI DewSkill"
        style={({ pressed }) => [
          styles.aiBtn,
          styles.aiBtnDew,
          webNoOutline,
          pressed && styles.aiBtnDewPressed,
        ]}
      >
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
    borderColor: 'rgba(167, 243, 208, 0.9)',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  pillDew: {
    borderColor: 'rgba(187, 247, 208, 0.95)',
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
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiBtnDew: {
    backgroundColor: '#16A34A',
  },
  aiBtnPressed: {
    backgroundColor: '#047857',
    transform: [{ scale: 0.95 }],
  },
  aiBtnDewPressed: {
    backgroundColor: '#15803D',
    transform: [{ scale: 0.95 }],
  },
  aiBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
