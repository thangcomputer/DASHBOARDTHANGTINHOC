import React, { useEffect, useRef } from 'react';
import { Animated, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, GraduationCap, Presentation, Video, type LucideIcon } from 'lucide-react-native';
import { brandScale, colors, spacing } from '../theme/tokens';
import { fixedColor } from '../theme/darkAdapt';
import { useAppTheme } from '../theme/ThemeContext';
import { DewGradientFill } from './giasutinhoc24h/DewGradientFill';
import { SeasonalBannerDecor } from './SeasonalBannerDecor';
import { useSeasonalBannerTheme } from '../utils/seasonalBannerTheme';
import { useLanguage } from '../i18n/LanguageContext';

const HERO_HEIGHT = 132;
const HERO_WIDTH = Math.round(HERO_HEIGHT * (238 / 542));
const JOIN_SPACE = 34;
const FIGURE_WIDTH = 112;
const FIGURE_RIGHT = 6;

const VARIANTS = {
  student: {
    image: require('../assets/student-hero.png'),
    eyebrow: 'GIASUTINHOC24H',
    eyebrowIcon: GraduationCap,
    fallbackName: 'Học viên',
    joinLabel: 'Vào học ngay',
    quotes: [
      'Học hôm nay, thành công mai sau.',
      'Mỗi ngày một chút, giỏi lên từng ngày.',
      'Kiến thức là hành trang theo bạn suốt đời.',
      'Chăm chỉ hôm nay là tự tin ngày mai.',
      'Không có gì là khó nếu bạn bắt đầu.',
      'Thành thạo tin học - mở rộng cơ hội.',
      'Kiên trì là chìa khóa của thành công.',
    ],
  },
  teacher: {
    image: require('../assets/teacher-hero.png'),
    eyebrow: 'KHÔNG GIAN GIẢNG DẠY',
    eyebrowIcon: Presentation,
    fallbackName: 'Giảng viên',
    joinLabel: 'Vào dạy ngay',
    quotes: [
      'Mỗi buổi dạy là một hạt giống tri thức.',
      'Người thầy giỏi thắp lên niềm đam mê học tập.',
      'Dạy bằng tâm, học viên sẽ nhớ bằng tim.',
      'Một lời khen đúng lúc giúp học viên tiến xa.',
      'Kiên nhẫn là phẩm chất quý nhất của người thầy.',
      'Học viên tiến bộ là niềm vui của người dạy.',
      'Truyền cảm hứng trước, truyền kiến thức sau.',
    ],
  },
} as const;

export type WelcomeChip = { icon?: LucideIcon; label?: string; live?: boolean };

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Giờ Việt Nam tính thủ công - Hermes không phải lúc nào cũng có đủ dữ liệu múi giờ cho Intl. */
function vnNow() {
  const vn = new Date(Date.now() + 7 * 3600e3);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    hour: vn.getUTCHours(),
    date: `${WEEKDAYS[vn.getUTCDay()]}, ${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()}`,
    dayIndex: Math.floor(vn.getTime() / 86400e3),
  };
}

function greetingFor(hour: number) {
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 13) return 'Chào buổi trưa';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

/** Thẻ chào mừng Tổng quan (giống web): tên đầy đủ, hình hoạt hình theo vai trò, nút vào lớp trên đầu nhân vật.
 * accent: 'brand' (đỏ GiaSuTinHoc24h) | 'emerald' (xanh cho HV cổng tự do / miễn phí).
 */
export function WelcomeHero({
  role = 'student',
  name,
  chips = [],
  joinUrl = '',
  joinHint = '',
  onJoin,
  showJoin = true,
  accent = 'brand',
}: {
  role?: 'student' | 'teacher';
  name: string;
  chips?: WelcomeChip[];
  joinUrl?: string;
  joinHint?: string;
  onJoin?: (url: string) => void;
  showJoin?: boolean;
  accent?: 'brand' | 'emerald';
}) {
  const { language, t } = useLanguage();
  const variant = VARIANTS[role];
  const EyebrowIcon = variant.eyebrowIcon;
  const { hour, date, dayIndex } = vnNow();
  const displayDate = language === 'en'
    ? date.replace(/^(Chủ nhật|Thứ Hai|Thứ Ba|Thứ Tư|Thứ Năm|Thứ Sáu|Thứ Bảy)/, (weekday) => WEEKDAYS_EN[WEEKDAYS.indexOf(weekday)] || weekday)
    : date;
  const pulse = useRef(new Animated.Value(0)).current;
  const isBrand = accent === 'brand';
  const { isDark } = useAppTheme();
  const isStudent = role === 'student';
  const seasonalTheme = useSeasonalBannerTheme({
    isGiaSuTinHoc24h: isStudent && accent === 'emerald',
    role,
  });
  const eyebrowLabel = isStudent
    ? 'GiaSuTinHoc24h'
    : variant.eyebrow;
  const heroQuote = seasonalTheme.isHoliday || isStudent
    ? seasonalTheme.greetingQuote
    : variant.quotes[dayIndex % variant.quotes.length];

  useEffect(() => {
    if (!joinUrl) return undefined;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => { loop.stop(); pulse.setValue(0); };
  }, [joinUrl, pulse]);

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.card,
          isBrand && styles.cardBrand,
          !showJoin && styles.cardNoJoin,
          { borderColor: seasonalTheme.borderColor },
        ]}
      >
        <DewGradientFill colors={seasonalTheme.pastelGradientColors} direction="diagonal" borderRadius={18} />
        <SeasonalBannerDecor
          patternType={seasonalTheme.patternType}
          ringColor={seasonalTheme.ringColor}
          ringFill={seasonalTheme.ringFill}
          isLight
        />

        <View style={styles.content}>
          <View
            style={[
              styles.eyebrow,
              isBrand && styles.eyebrowBrand,
              {
                backgroundColor: seasonalTheme.badgeBg,
                borderColor: seasonalTheme.badgeBorder,
              },
            ]}
          >
            <EyebrowIcon size={12} color={seasonalTheme.badgeTextColor} />
            <Text style={[styles.eyebrowText, isBrand && styles.eyebrowTextBrand, { color: seasonalTheme.badgeTextColor }]}>
              {eyebrowLabel}
            </Text>
          </View>
          <Text style={styles.greeting}>
            {seasonalTheme.isHoliday && seasonalTheme.greetingPrefix
              ? t(seasonalTheme.greetingPrefix)
              : language === 'en'
                ? (hour < 11 ? 'Good morning' : hour < 13 ? 'Good afternoon' : hour < 18 ? 'Good afternoon' : 'Good evening')
                : greetingFor(hour)}
          </Text>
          <Text style={[styles.name, isBrand && styles.nameBrand, { color: isDark ? fixedColor('#F8FAFC') : seasonalTheme.textColor }]}>
            {name || variant.fallbackName}
          </Text>
          <View style={styles.quoteRow}>
            <Text style={[styles.quote, { color: isDark ? fixedColor('#CBD5E1') : seasonalTheme.subTextColor }]}>{`“${heroQuote}”`}</Text>
          </View>
          <View style={styles.chips}>
            <View style={[styles.chip, { backgroundColor: seasonalTheme.chipBg, borderColor: seasonalTheme.chipBorder }]}>
              <CalendarDays size={12} color={seasonalTheme.accentColor} />
              <Text style={[styles.chipText, { color: seasonalTheme.chipText }]}>{displayDate}</Text>
            </View>
            {seasonalTheme.isHoliday && seasonalTheme.holidayPillText ? (
              <View
                style={[
                  styles.holidayPill,
                  {
                    backgroundColor: seasonalTheme.practiceBadgeBg || '#ECFDF5',
                    borderColor: seasonalTheme.practiceBadgeBorder || '#A7F3D0',
                  },
                ]}
              >
                <Text style={[styles.holidayPillText, { color: seasonalTheme.practiceBadgeText || '#064E3B' }]} numberOfLines={1}>
                  {seasonalTheme.holidayPillEmoji ? `${seasonalTheme.holidayPillEmoji} ` : ''}
                  {seasonalTheme.holidayPillText}
                </Text>
              </View>
            ) : null}
            {chips.filter((chip) => chip.label).map(({ icon: Icon, label, live }) => (
              <View key={label} style={[styles.chip, live && (isBrand ? styles.chipLiveBrand : styles.chipLive)]}>
                {live ? (
                  <View style={[styles.liveDot, isBrand && styles.liveDotBrand]} />
                ) : Icon ? (
                  <Icon size={12} color={seasonalTheme.accentColor} />
                ) : null}
                <Text numberOfLines={1} style={[styles.chipText, styles.chipCourse, live && styles.chipLiveText]}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={[styles.figure, !showJoin && styles.figureNoJoin]}>
        {showJoin ? (
        <View style={styles.joinSlot}>
          {joinUrl ? (
            <Pressable onPress={() => onJoin?.(joinUrl)} style={[styles.joinActive, isBrand && styles.joinActiveBrand]} accessibilityRole="button" accessibilityLabel={variant.joinLabel}>
              <Animated.View
                pointerEvents="none"
                style={[styles.joinPulse, isBrand && styles.joinPulseBrand, {
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
                }]}
              />
              <Video size={14} color="#FFFFFF" />
              <Text style={styles.joinActiveText}>{variant.joinLabel}</Text>
            </Pressable>
          ) : joinHint ? (
            <View style={styles.joinIdle} accessibilityState={{ disabled: true }} accessibilityLabel={joinHint}>
              <Video size={14} color="#334155" style={{ opacity: 0.7 }} />
              <Text style={styles.joinIdleText}>{joinHint}</Text>
            </View>
          ) : null}
        </View>
        ) : null}
        <View style={styles.heroBox}>
          <View style={styles.shadow} />
          <Image
            source={seasonalTheme.mascotSource || variant.image}
            style={styles.heroArtwork}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  card: {
    minHeight: HERO_HEIGHT + JOIN_SPACE + 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    backgroundImage: 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 55%, #F1F5F9 100%)',
    boxShadow: '0px 10px 24px rgba(15, 23, 42, 0.06)',
  } as never,
  cardNoJoin: {
    minHeight: HERO_HEIGHT + 12,
  },
  cardBrand: {
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    backgroundImage: 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 55%, #F1F5F9 100%)',
    boxShadow: '0px 10px 24px rgba(15, 23, 42, 0.06)',
  } as never,
  decor: { ...StyleSheet.absoluteFill, borderRadius: 18, overflow: 'hidden' },
  blob: {
    position: 'absolute', right: -60, bottom: -80, width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(15, 23, 42, 0.04)',
    backgroundImage: 'linear-gradient(135deg, rgba(15, 23, 42, 0.05) 0%, rgba(100, 116, 139, 0.04) 55%, rgba(226, 232, 240, 0.14) 100%)',
  } as never,
  blobBrand: {
    backgroundColor: 'rgba(15, 23, 42, 0.04)',
    backgroundImage: 'linear-gradient(135deg, rgba(15, 23, 42, 0.05) 0%, rgba(100, 116, 139, 0.04) 55%, rgba(226, 232, 240, 0.14) 100%)',
  } as never,
  ring: { position: 'absolute', right: 18, bottom: -30, width: 140, height: 140, borderRadius: 70, borderWidth: 8, borderColor: 'rgba(255,255,255,0.75)' },
  glow: { position: 'absolute', left: -40, top: -50, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(226, 232, 240, 0.35)' },
  glowBrand: {
    backgroundColor: 'rgba(226, 232, 240, 0.40)',
  },
  content: { paddingVertical: 12, paddingLeft: 13, paddingRight: FIGURE_RIGHT + (FIGURE_WIDTH + HERO_WIDTH) / 2 + 6, gap: 3 },
  eyebrow: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4,
    borderRadius: 12, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0',
  },
  eyebrowBrand: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  eyebrowText: { color: '#334155', fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  eyebrowTextBrand: { color: '#334155' },
  greeting: { marginTop: 3, color: colors.muted, fontSize: 12, fontWeight: '700' },
  name: { color: colors.brandDark, fontSize: 18, fontWeight: '900', lineHeight: 23 },
  nameBrand: { color: '#0F172A' },
  quoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  quote: { flex: 1, color: colors.muted, fontSize: 11.5, fontStyle: 'italic', lineHeight: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 4 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: 9999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0',
  },
  chipText: { color: '#334155', fontSize: 11, fontWeight: '800' },
  chipCourse: { flexShrink: 1 },
  chipLive: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', borderBottomColor: brandScale[600] },
  chipLiveBrand: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', borderBottomColor: brandScale[700] },
  chipLiveText: { color: brandScale[800] },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  liveDotBrand: { backgroundColor: '#22C55E' },
  figure: { position: 'absolute', right: FIGURE_RIGHT, bottom: 0, width: FIGURE_WIDTH, alignItems: 'center' },
  figureNoJoin: { bottom: 4 },
  joinSlot: { height: JOIN_SPACE, justifyContent: 'center', alignItems: 'center' },
  heroBox: { width: HERO_WIDTH, height: HERO_HEIGHT, alignItems: 'center' },
  shadow: { position: 'absolute', bottom: 4, width: 76, height: 8, borderRadius: 999, backgroundColor: 'rgba(15, 23, 42, 0.1)' },
  hero: { width: HERO_WIDTH, height: HERO_HEIGHT },
  heroArtwork: { width: 88, height: 88, marginTop: 16 },
  holidayPill: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 9999, borderWidth: 1,
  },
  holidayPillText: { fontSize: 10.5, fontWeight: '800' },
  joinActive: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 9999,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.34)', backgroundColor: brandScale[600],
  } as never,
  joinActiveBrand: {
    backgroundColor: brandScale[700],
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.34)',
  } as never,
  joinPulse: { ...StyleSheet.absoluteFill, borderRadius: 14, backgroundColor: 'rgba(248, 113, 113, 0.35)' },
  joinPulseBrand: { backgroundColor: 'rgba(248, 113, 113, 0.35)' },
  joinActiveText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  joinIdle: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: FIGURE_WIDTH, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12,
    borderWidth: 1, borderColor: '#E2E8F0', borderBottomWidth: 2, borderBottomColor: '#CBD5E1', backgroundColor: '#FFFFFF',
  },
  joinIdleText: { flexShrink: 1, color: '#334155', fontSize: 11, fontWeight: '800' },
});
