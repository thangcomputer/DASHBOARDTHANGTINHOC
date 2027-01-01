import { brandScale } from '../../theme/tokens';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Search, Sparkles } from 'lucide-react-native';
import { useAppTheme } from '../../theme/ThemeContext';

type Props = {
  onPress: () => void;
  onOpenSearch?: () => void;
  onOpenAI?: () => void;
  compact?: boolean;
  iconOnly?: boolean;
};

/**
 * Tìm kiếm + Trợ lý AI trên header mobile: hai nút rời cùng cao 40 với nút chuông,
 * nút AI nền đỏ nhạt để không tranh với nút chính của trang.
 */
export function AiSearchHeaderButton({ onPress, onOpenSearch, onOpenAI }: Props) {
  const { isDark } = useAppTheme();
  const handleSearch = onOpenSearch || onPress;
  const handleAI = onOpenAI || onPress;
  const webNoOutline = Platform.OS === 'web'
    ? ({ outlineStyle: 'none', outlineWidth: 0, cursor: 'pointer' } as unknown as ViewStyle)
    : undefined;

  return (
    <View style={styles.controlGroup}>
      <Pressable
        onPress={handleSearch}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 2 }}
        accessibilityRole="button"
        accessibilityLabel="Tìm kiếm"
        style={({ pressed }) => [
          styles.searchBtn,
          isDark && styles.searchBtnDark,
          webNoOutline,
          pressed && (isDark ? styles.searchBtnPressedDark : styles.searchBtnPressed),
        ]}
      >
        <Search size={20} strokeWidth={2} color={isDark ? '#E2E8F0' : '#475569'} />
      </Pressable>

      <Pressable
        onPress={handleAI}
        hitSlop={{ top: 6, bottom: 6, left: 2, right: 6 }}
        accessibilityRole="button"
        accessibilityLabel="Mở Trợ lý AI GiaSuTinHoc24h"
        style={({ pressed }) => [
          styles.aiBtn,
          isDark && styles.aiBtnDark,
          webNoOutline,
          pressed && styles.aiBtnPressed,
        ]}
      >
        <View pointerEvents="none" style={styles.aiBtnContent}>
          <Sparkles size={16} strokeWidth={2} color={isDark ? '#FCA5A5' : brandScale[600]} />
          <Text style={[styles.aiBtnText, isDark && styles.aiBtnTextDark]}>AI</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  controlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  searchBtnDark: {
    backgroundColor: '#1E293B',
  },
  searchBtnPressed: {
    backgroundColor: '#E2E8F0',
  },
  searchBtnPressedDark: {
    backgroundColor: '#334155',
  },
  aiBtn: {
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEECEC',
  },
  aiBtnDark: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  aiBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  aiBtnPressed: {
    opacity: 0.75,
  },
  aiBtnText: {
    color: brandScale[600],
    fontSize: 14,
    fontWeight: '800',
  },
  aiBtnTextDark: {
    color: '#FCA5A5',
  },
});
