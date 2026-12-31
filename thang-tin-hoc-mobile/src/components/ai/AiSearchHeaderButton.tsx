import { brandScale } from '../../theme/tokens';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Search, Sparkles } from 'lucide-react-native';
import { useAppTheme } from '../../theme/ThemeContext';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';

type Props = {
  onPress: () => void;
  onOpenSearch?: () => void;
  onOpenAI?: () => void;
  compact?: boolean;
  iconOnly?: boolean;
};

/**
 * Cụm Tìm kiếm + Trợ lý AI trên header mobile: một viên thuốc liền khối,
 * bên trái là nút tìm kiếm, bên phải là nút AI nền đỏ có biểu tượng lấp lánh.
 */
export function AiSearchHeaderButton({ onPress, onOpenSearch, onOpenAI }: Props) {
  const { isDark } = useAppTheme();
  const handleSearch = onOpenSearch || onPress;
  const handleAI = onOpenAI || onPress;
  const webNoOutline = Platform.OS === 'web'
    ? ({ outlineStyle: 'none', outlineWidth: 0, cursor: 'pointer' } as unknown as ViewStyle)
    : undefined;

  return (
    <View style={[styles.controlGroup, isDark && styles.controlGroupDark]}>
      <Pressable
        onPress={handleSearch}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 2 }}
        accessibilityRole="button"
        accessibilityLabel="Tìm kiếm"
        style={({ pressed }) => [
          styles.searchBtn,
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
          webNoOutline,
          pressed && styles.aiBtnPressed,
        ]}
      >
        <DewGradientFill colors={['#EF4444', brandScale[600], brandScale[700]]} direction="diagonal" borderRadius={999} />
        <View pointerEvents="none" style={styles.aiBtnContent}>
          <Sparkles size={16} strokeWidth={2} color="#FFFFFF" fill="#FFFFFF" />
          <Text style={styles.aiBtnText}>AI</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  controlGroup: {
    height: 44,
    padding: 3,
    gap: 2,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  controlGroupDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  searchBtn: {
    width: 36,
    height: 36,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnPressed: {
    backgroundColor: '#F1F5F9',
  },
  searchBtnPressedDark: {
    backgroundColor: '#334155',
  },
  aiBtn: {
    position: 'relative',
    overflow: 'hidden',
    height: 36,
    minWidth: 60,
    paddingHorizontal: 10,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: brandScale[600],
  },
  aiBtnContent: {
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  aiBtnPressed: {
    opacity: 0.85,
  },
  aiBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
