import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Globe } from 'lucide-react-native';
import { RawText } from '../i18n/reactNativeTranslated';
import { useLanguage } from '../i18n/LanguageContext';
import { useAppTheme } from '../theme/ThemeContext';

interface LanguageSwitcherProps {
  variant?: 'pill' | 'card';
  theme?: 'light' | 'dark';
}

export default function LanguageSwitcher({
  variant = 'pill',
  theme,
}: LanguageSwitcherProps) {
  const { language, setLanguage } = useLanguage();
  const { isDark: appIsDark } = useAppTheme();

  if (variant === 'card') {
    const options: Array<{ code: 'vi' | 'en'; flag: string; label: string; sub: string }> = [
      { code: 'vi', flag: 'VI', label: 'Tiếng Việt', sub: language === 'en' ? 'Default' : 'Mặc định' },
      { code: 'en', flag: 'EN', label: 'English', sub: 'International' },
    ];

    return (
      <View style={[styles.card, appIsDark && styles.cardDark]}>
        <View style={styles.cardHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Globe size={13} color={appIsDark ? '#94A3B8' : '#64748B'} />
            <RawText style={[styles.cardTitle, appIsDark && styles.cardTitleDark]}>
              {language === 'en' ? 'LANGUAGE' : 'NGÔN NGỮ'}
            </RawText>
          </View>
          <View style={[styles.cardBadge, appIsDark && styles.cardBadgeDark]}>
            <RawText style={[styles.cardBadgeText, appIsDark && styles.cardBadgeTextDark]}>
              {language === 'en' ? 'English' : 'Tiếng Việt'}
            </RawText>
          </View>
        </View>

        <View style={styles.cardRow}>
          {options.map((opt) => {
            const active = language === opt.code;
            return (
              <Pressable
                key={opt.code}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setLanguage(opt.code)}
                style={[
                  styles.cardOption,
                  appIsDark && styles.cardOptionDark,
                  active && (appIsDark ? styles.cardOptionActiveDark : styles.cardOptionActive),
                ]}
              >
                <View style={[styles.flagPill, active && styles.flagPillActive]}>
                  <RawText style={[styles.flag, active && styles.flagActive]}>{opt.flag}</RawText>
                </View>
                <View style={styles.optionTextWrap}>
                  <RawText
                    style={[
                      styles.optionLabel,
                      appIsDark && styles.optionLabelDark,
                      active && (appIsDark ? styles.optionLabelActiveDark : styles.optionLabelActive),
                    ]}
                  >
                    {opt.label}
                  </RawText>
                  <RawText style={[styles.optionSub, appIsDark && styles.optionSubDark]}>{opt.sub}</RawText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  const isDark = theme ? theme === 'dark' : appIsDark;

  return (
    <View style={[styles.pillWrap, isDark ? styles.pillWrapDark : styles.pillWrapLight]}>
      {(['vi', 'en'] as const).map((code) => {
        const active = language === code;
        const label = code === 'vi' ? 'VI' : 'EN';
        return (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityLabel={code === 'vi' ? 'Tiếng Việt' : 'English'}
            accessibilityState={{ selected: active }}
            onPress={() => setLanguage(code)}
            style={[styles.pillBtn, active && styles.pillBtnActive]}
          >
            <RawText
              style={[
                styles.pillText,
                isDark ? styles.pillTextDark : styles.pillTextLight,
                active && styles.pillTextActive,
              ]}
            >
              {label}
            </RawText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pillWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  pillWrapLight: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  pillWrapDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  pillBtn: {
    minWidth: 32,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 7,
    outlineStyle: 'none' as never,
  },
  pillBtnActive: {
    backgroundColor: '#DC2626',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  pillTextLight: {
    color: '#475569',
  },
  pillTextDark: {
    color: '#E2E8F0',
  },
  pillTextActive: {
    color: '#FFFFFF',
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
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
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
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  cardOptionActiveDark: {
    borderColor: '#F87171',
    backgroundColor: 'rgba(220, 38, 38, 0.16)',
  },
  flagPill: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagPillActive: {
    backgroundColor: '#DC2626',
  },
  flag: {
    fontSize: 12,
    fontWeight: '900',
    color: '#475569',
    letterSpacing: 0.4,
  },
  flagActive: {
    color: '#FFFFFF',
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
    color: '#B91C1C',
  },
  optionLabelActiveDark: {
    color: '#FCA5A5',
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
