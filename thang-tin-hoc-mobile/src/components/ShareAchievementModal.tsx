import React, { useCallback, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share as NativeShare,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Award, Check, Clock, Copy, ExternalLink, Flame, Share, Sparkles, Star, Target, Trophy, X, Zap,
} from 'lucide-react-native';
import { buildPlatformShareUrls } from '../../../shared/dailyPractice/shareAchievement.mjs';
import { translateText } from '../i18n/lazyTranslate';
import { useLanguage } from '../i18n/LanguageContext';
import { Mascot, type MascotMood } from './dailyPractice/Mascot';

export type ShareStatItem = {
  key: string;
  icon: string;
  color: string;
  bg: string;
  value: string;
  label: string;
};

export type ShareAchievementData = {
  topPrompt: string;
  eyebrow: string;
  heroLabel: string;
  headline: string;
  mood?: string;
  stats: ShareStatItem[];
  footerNote: string;
  shareTitle: string;
  shareText: string;
  shareUrl: string;
};

function renderStatIcon(icon: string, color: string) {
  switch (icon) {
    case 'trophy':
      return <Trophy size={17} color={color} strokeWidth={2.4} />;
    case 'flame':
      return <Flame size={17} color={color} strokeWidth={2.4} />;
    case 'zap':
      return <Zap size={17} color={color} strokeWidth={2.4} />;
    case 'clock':
      return <Clock size={17} color={color} strokeWidth={2.4} />;
    case 'check':
      return <Check size={17} color={color} strokeWidth={2.6} />;
    case 'target':
      return <Target size={17} color={color} strokeWidth={2.4} />;
    case 'star':
      return <Star size={17} color={color} strokeWidth={2.4} />;
    default:
      return <Award size={17} color={color} strokeWidth={2.4} />;
  }
}

/**
 * Nút chuẩn có chữ SHARE để gắn đồng nhất trên các màn hoàn thành Mobile.
 */
export function ShareTriggerButton({
  onPress,
  label = 'Chia sẻ',
  size = 'md',
  variant = 'sky',
  style,
}: {
  onPress: () => void;
  label?: string;
  size?: 'sm' | 'md';
  variant?: 'sky' | 'white';
  style?: object;
}) {
  const isSm = size === 'sm';
  const isWhite = variant === 'white';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.triggerBase,
        isSm ? styles.triggerSm : styles.triggerMd,
        isWhite ? styles.triggerWhite : styles.triggerBrand,
        pressed && styles.triggerPressed,
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel="Chia sẻ thành tích lên nền tảng khác"
    >
      <Share size={isSm ? 13 : 14} color="#DC2626" strokeWidth={2.4} />
      <Text style={[styles.triggerText, isSm && styles.triggerTextSm]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Màn hình thẻ chia sẻ thành tích kiểu Duolingo trên Mobile App & Expo Web.
 */
export function ShareAchievementModal({
  visible,
  onClose,
  data,
  inlineOverlay = false,
}: {
  visible: boolean;
  onClose: () => void;
  data: ShareAchievementData | null;
  /** Đặt true khi mở bên trong một Modal sẵn có để tránh lỗi chồng Modal trên iOS. */
  inlineOverlay?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { language } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const translatedShareTitle = language === 'en' && data?.shareTitle ? translateText(data.shareTitle, 'en') : data?.shareTitle;
  const translatedShareText = language === 'en' && data?.shareText ? translateText(data.shareText, 'en') : data?.shareText;
  const translatedHeadline = language === 'en' && data?.headline ? translateText(data.headline, 'en') : data?.headline;

  const urls = buildPlatformShareUrls({
    title: translatedShareTitle,
    text: translatedShareText,
    url: data?.shareUrl,
  });

  const copyCaption = useCallback(async (noticeText = 'Đã sao chép nội dung để dán lên nền tảng khác!') => {
    const text = translatedShareText || translatedHeadline || '';
    try {
      if (Platform.OS === 'web' && typeof globalThis.navigator !== 'undefined' && globalThis.navigator.clipboard) {
        await globalThis.navigator.clipboard.writeText(text);
        setCopied(true);
        setStatusNotice(noticeText);
        setTimeout(() => setCopied(false), 2400);
        return true;
      }
    } catch {
      /* fallback below */
    }
    if (Platform.OS !== 'web') {
      try {
        await NativeShare.share({ title: translatedShareTitle, message: text });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }, [translatedHeadline, translatedShareText, translatedShareTitle]);

  const handlePrimaryShare = async () => {
    if (!data) return;
    setStatusNotice('');
    if (Platform.OS !== 'web') {
      try {
        await NativeShare.share({
          title: translatedShareTitle,
          message: translatedShareText || '',
        });
      } catch {
        /* dismissed */
      }
      return;
    }

    const nav = typeof globalThis !== 'undefined' ? globalThis.navigator : undefined;
    if (nav && typeof nav.share === 'function') {
      try {
        await nav.share({
          title: translatedShareTitle,
          text: translatedShareText,
          url: data.shareUrl,
        });
        setStatusNotice('Đã mở hộp thoại chia sẻ!');
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }

    await copyCaption('Đã chép nội dung thành tích - dán để đăng lên Zalo / Facebook nhé!');
  };

  const handleOpenPlatform = async (platform: 'facebook' | 'zalo' | 'telegram') => {
    const targetUrl = platform === 'facebook'
      ? urls.facebook
      : platform === 'telegram'
        ? urls.telegram
        : urls.zaloWeb;
    if (Platform.OS !== 'web') {
      try {
        await NativeShare.share({ title: translatedShareTitle, message: translatedShareText || '' });
        return;
      } catch {
        /* fallback open url */
      }
    } else {
      await copyCaption(
        platform === 'zalo'
          ? 'Đã chép nội dung thành tích - dán vào Zalo để chia sẻ nhé!'
          : 'Đã chép nội dung & mở trang chia sẻ!',
      );
    }
    void Linking.openURL(targetUrl).catch(() => undefined);
  };

  if (!visible || !data) return null;

  const content = (
    <View
      style={[
        styles.backdrop,
        { paddingTop: Math.max(insets.top + 12, 16), paddingBottom: Math.max(insets.bottom + 12, 16) },
      ]}
    >
      <Pressable style={styles.backdropDismiss} onPress={onClose} accessibilityLabel="Đóng chia sẻ" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderTextWrap}>
              <Text style={styles.sheetTitle}>Chia sẻ thành tích</Text>
              <Text style={styles.sheetSubtitle} numberOfLines={1}>
                Lan tỏa cảm hứng học tập
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel="Đóng cửa sổ chia sẻ"
            >
              <X size={18} color="#475569" strokeWidth={2.4} />
            </Pressable>
          </View>

          <View style={styles.card}>
            <View style={styles.cardBanner}>
              <View style={styles.cardHeader}>
                <View style={styles.brandRow}>
                  <View style={styles.brandDot}>
                    <Sparkles size={12} color="#FFFFFF" strokeWidth={2.5} />
                  </View>
                  <Text style={styles.brandText}>GiaSuTinHoc24h</Text>
                </View>
                <View style={styles.eyebrowPill}>
                  <Text style={styles.eyebrowText} numberOfLines={1}>{data.eyebrow}</Text>
                </View>
              </View>

              <View style={styles.mascotWrap}>
                <Mascot mood={(data.mood as MascotMood) || 'graduate'} size={72} />
              </View>
            </View>

            <View style={styles.cardBody}>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{data.heroLabel}</Text>
              </View>

              <Text style={styles.headline}>{translatedHeadline || data.headline}</Text>

              <View style={styles.statsGrid}>
                {(data.stats || []).slice(0, 4).map((item) => (
                  <View key={item.key} style={styles.statTile}>
                    <View style={[styles.statIconBox, { backgroundColor: item.bg }]}>
                      {renderStatIcon(item.icon, item.color)}
                    </View>
                    <View style={styles.statTextWrap}>
                      <Text style={styles.statVal} numberOfLines={1}>
                        {item.value}
                      </Text>
                      <Text style={styles.statLbl} numberOfLines={1}>
                        {item.label}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>

              <Text style={styles.footerNote}>{data.footerNote}</Text>
            </View>
          </View>

          <Pressable
            onPress={() => { void handlePrimaryShare(); }}
            style={({ pressed }) => [styles.shareBtn, pressed && styles.shareBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel="Chia sẻ thành tích"
          >
            <Share size={16} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.shareBtnText}>Chia sẻ</Text>
          </Pressable>

          <View style={styles.platformRow}>
            <Pressable onPress={() => { void handleOpenPlatform('facebook'); }} style={styles.platformPill} accessibilityRole="button">
              <ExternalLink size={12} color="#334155" />
              <Text style={styles.platformPillText}>Facebook</Text>
            </Pressable>
            <Pressable onPress={() => { void handleOpenPlatform('zalo'); }} style={styles.platformPill} accessibilityRole="button">
              <ExternalLink size={12} color="#334155" />
              <Text style={styles.platformPillText}>Zalo</Text>
            </Pressable>
            <Pressable onPress={() => { void handleOpenPlatform('telegram'); }} style={styles.platformPill} accessibilityRole="button">
              <ExternalLink size={12} color="#334155" />
              <Text style={styles.platformPillText}>Telegram</Text>
            </Pressable>
            {Platform.OS === 'web' ? (
              <Pressable onPress={() => { void copyCaption(); }} style={styles.platformPill} accessibilityRole="button">
                {copied ? <Check size={12} color="#16A34A" /> : <Copy size={12} color="#334155" />}
                <Text style={[styles.platformPillText, copied && { color: '#15803D' }]}>{copied ? 'Đã chép' : 'Sao chép'}</Text>
              </Pressable>
            ) : null}
          </View>

          {statusNotice ? (
            <View style={styles.noticePill}>
              <Text style={styles.noticeText}>{statusNotice}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );

  if (inlineOverlay) {
    return <View style={styles.inlineOverlayRoot}>{content}</View>;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineOverlayRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 50,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  backdropDismiss: {
    ...StyleSheet.absoluteFill,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
  },
  sheet: {
    width: '100%',
    maxWidth: 368,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 2,
  },
  sheetHeaderTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  sheetTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 21,
  },
  sheetSubtitle: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  card: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  cardBanner: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24,
    alignItems: 'center',
  },
  cardHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandDot: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  eyebrowPill: {
    flexShrink: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  eyebrowText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  mascotWrap: {
    marginTop: 10,
    alignItems: 'center',
  },
  cardBody: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    alignItems: 'center',
  },
  heroPill: {
    marginTop: -17,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
  },
  heroPillText: {
    color: '#B91C1C',
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '900',
    textAlign: 'center',
  },
  headline: {
    marginTop: 8,
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 4,
  },
  statsGrid: {
    marginTop: 12,
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statTile: {
    width: '48.5%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  statIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  statVal: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 17,
  },
  statLbl: {
    color: '#64748B',
    fontSize: 10.5,
    fontWeight: '500',
    lineHeight: 14,
  },
  footerNote: {
    marginTop: 10,
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  shareBtn: {
    width: '100%',
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  shareBtnPressed: {
    backgroundColor: '#B91C1C',
    transform: [{ scale: 0.99 }],
  },
  shareBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  platformRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  platformPill: {
    flexGrow: 1,
    minWidth: '47%',
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  platformPillText: {
    color: '#334155',
    fontSize: 11.5,
    fontWeight: '700',
  },
  noticePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  noticeText: {
    color: '#15803D',
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  triggerBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
  },
  triggerSm: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 5,
  },
  triggerMd: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  triggerBrand: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  triggerWhite: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  triggerPressed: {
    opacity: 0.88,
  },
  triggerText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800',
  },
  triggerTextSm: {
    fontSize: 11,
  },
});
