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
 * Thanh tìm kiếm gọn trên header mobile (cùng kiểu với web app): chạm vào chữ để tìm,
 * nút "Hỏi AI" nền đỏ nhạt ở cuối thanh. Chiếm phần chỗ còn trống, cao 40 như nút chuông.
 */
export function AiSearchHeaderButton({ onPress, onOpenSearch, onOpenAI, iconOnly }: Props) {
  const { isDark } = useAppTheme();
  const handleSearch = onOpenSearch || onPress;
  const handleAI = onOpenAI || onPress;
  const webNoOutline = Platform.OS === 'web'
    ? ({ outlineStyle: 'none', outlineWidth: 0, cursor: 'pointer' } as unknown as ViewStyle)
    : undefined;

  return (
    <View style={[styles.bar, isDark && styles.barDark]}>
      <Pressable
        onPress={handleSearch}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 2 }}
        accessibilityRole="button"
        accessibilityLabel="Tìm kiếm"
        style={({ pressed }) => [styles.searchArea, webNoOutline, pressed && styles.pressed]}
      >
        <Search size={16} strokeWidth={2.2} color="#94A3B8" />
        {iconOnly ? null : (
          <Text style={styles.placeholder} numberOfLines={1}>Tìm bài học hoặc hỏi AI...</Text>
        )}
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
          pressed && styles.pressed,
        ]}
      >
        <View pointerEvents="none" style={styles.aiBtnContent}>
          <Sparkles size={12} strokeWidth={2.2} color={isDark ? '#FCA5A5' : brandScale[600]} />
          <Text style={[styles.aiBtnText, isDark && styles.aiBtnTextDark]}>Hỏi AI</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flex: 1,
    minWidth: 0,
    maxWidth: 300,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingLeft: 10,
    paddingRight: 3,
  },
  barDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  searchArea: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  placeholder: {
    flex: 1,
    minWidth: 0,
    color: '#94A3B8',
    fontSize: 13,
  },
  aiBtn: {
    height: 32,
    marginLeft: 4,
    paddingHorizontal: 7,
    borderRadius: 16,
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
    gap: 4,
  },
  pressed: {
    opacity: 0.75,
  },
  aiBtnText: {
    color: brandScale[600],
    fontSize: 12,
    fontWeight: '800',
  },
  aiBtnTextDark: {
    color: '#FCA5A5',
  },
});
