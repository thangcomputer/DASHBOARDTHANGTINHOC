import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Moon, Sun } from 'lucide-react-native';
import { RawText } from '../i18n/reactNativeTranslated';
import { useLanguage } from '../i18n/LanguageContext';
import { useAppTheme, type ThemeMode } from '../theme/ThemeContext';
import { dewGradients } from '../theme/dewskillTokens';
import { DewGradientFill } from './dewskill/DewGradientFill';

interface ThemeSwitcherCardProps {
  variant?: 'pill' | 'card';
}

export default function ThemeSwitcherCard({ variant = 'card' }: ThemeSwitcherCardProps) {
  const { isDark, setTheme } = useAppTheme();
  const { language } = useLanguage();
  const isEn = language === 'en';

  if (variant === 'card') {
    const options: Array<{ key: ThemeMode; label: string; sub: string; Icon: typeof Sun }> = [
      { key: 'light', label: isEn ? 'Light' : 'Sáng', sub: isEn ? 'Default' : 'Mặc định', Icon: Sun },
      { key: 'dark', label: isEn ? 'Dark' : 'Tối', sub: isEn ? 'Easy on eyes' : 'Dịu mắt ban đêm', Icon: Moon },
    ];

    return (
      <View style={[styles.card, isDark && styles.cardDark]}>
        <View style={styles.cardHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Sun size={13} color={isDark ? '#94A3B8' : '#64748B'} />
            <RawText style={[styles.cardTitle, isDark && styles.cardTitleDark]}>
              {isEn ? 'APPEARANCE' : 'GIAO DIỆN'}
            </RawText>
          </View>
          <View style={[styles.cardBadge, isDark && styles.cardBadgeDark]}>
            <RawText style={[styles.cardBadgeText, isDark && styles.cardBadgeTextDark]}>
              {isDark ? (isEn ? 'Dark' : 'Tối') : (isEn ? 'Light' : 'Sáng')}
            </RawText>
          </View>
        </View>

        <View style={styles.cardRow}>
          {options.map(({ key, label, sub, Icon }) => {
            const active = key === (isDark ? 'dark' : 'light');
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setTheme(key)}
                style={[
                  styles.cardOption,
                  isDark && styles.cardOptionDark,
                  active && (isDark ? styles.cardOptionActiveDark : styles.cardOptionActive),
                ]}
              >
                <View
                  style={[
                    styles.iconBox,
                    isDark && styles.iconBoxDark,
                    active && styles.iconBoxActive,
                  ]}
                >
                  {active ? (
                    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#FFFFFF' : '#0F172A', borderRadius: 9 }]} />
                  ) : null}
                  <Icon
                    size={16}
                    color={active ? (isDark ? '#0F172A' : '#FFFFFF') : isDark ? (key === 'light' ? '#FBBF24' : '#CBD5E1') : '#475569'}
                  />
                </View>
                <View style={styles.optionTextWrap}>
                  <RawText
                    style={[
                      styles.optionLabel,
                      isDark && styles.optionLabelDark,
                      active && (isDark ? styles.optionLabelActiveDark : styles.optionLabelActive),
                    ]}
                  >
                    {label}
                  </RawText>
                  <RawText style={[styles.optionSub, isDark && styles.optionSubDark]}>{sub}</RawText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.pillWrap, isDark ? styles.pillWrapDark : styles.pillWrapLight]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isEn ? 'Light mode' : 'Giao diện Sáng'}
        accessibilityState={{ selected: !isDark }}
        onPress={() => setTheme('light')}
        style={[styles.pillBtn, !isDark && styles.pillBtnActive]}
      >
        {!isDark ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#0F172A', borderRadius: 999 }]} />
        ) : null}
        <Sun size={14} color={!isDark ? '#FFFFFF' : '#FBBF24'} style={styles.pillIcon} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isEn ? 'Dark mode' : 'Giao diện Tối'}
        accessibilityState={{ selected: isDark }}
        onPress={() => setTheme('dark')}
        style={[styles.pillBtn, isDark && styles.pillBtnActive]}
      >
        {isDark ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', borderRadius: 999 }]} />
        ) : null}
        <Moon size={14} color={isDark ? '#0F172A' : '#475569'} style={styles.pillIcon} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pillWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  pillWrapLight: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  pillWrapDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  pillBtn: {
    position: 'relative',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtnActive: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#0F172A',
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  pillGloss: {
    position: 'absolute',
    top: 2,
    left: 5,
    right: 5,
    height: '42%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  pillIcon: {
    position: 'relative',
    zIndex: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 12,
  },
  cardDark: {
    backgroundColor: '#111827',
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
  },
  cardTitleDark: {
    color: '#94A3B8',
  },
  cardBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  cardBadgeDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
  },
  cardBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  cardBadgeTextDark: {
    color: '#E2E8F0',
  },
  cardRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cardOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardOptionDark: {
    borderColor: 'rgba(148, 163, 184, 0.22)',
    backgroundColor: '#182234',
  },
  cardOptionActive: {
    borderColor: '#0F172A',
    backgroundColor: '#0F172A',
  },
  cardOptionActiveDark: {
    borderColor: '#FFFFFF',
    backgroundColor: '#FFFFFF',
  },
  iconBox: {
    position: 'relative',
    overflow: 'hidden',
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxDark: {
    backgroundColor: '#334155',
  },
  iconBoxActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  optionTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  optionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  optionLabelDark: {
    color: '#E2E8F0',
  },
  optionLabelActive: {
    color: '#FFFFFF',
  },
  optionLabelActiveDark: {
    color: '#0F172A',
  },
  optionSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  optionSubDark: {
    color: '#94A3B8',
  },
});
