import { brandScale } from '../theme/tokens';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  DeviceEventEmitter,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MessageCircle, X } from 'lucide-react-native';
import { Avatar } from './ui';
import { SOCKET_EVENTS } from '../services/socketService';
import { navigationRef } from '../navigation/navigationRef';
import { useAppTheme } from '../theme/ThemeContext';
import type { DemoUser } from '../types';

type BannerMessage = {
  key: string;
  conversationId: string;
  senderId: string;
  senderRole: string;
  senderName: string;
  senderAvatar?: string;
  isGroup: boolean;
  groupName?: string;
  preview: string;
};

const AUTO_HIDE_MS = 5500;

function formatPreview(raw: Record<string, unknown>): string {
  const messageType = String(raw.messageType || '').toLowerCase();
  if (messageType === 'image') return 'Đã gửi một hình ảnh';
  if (messageType === 'file') {
    const fileName = String(raw.fileName || '').trim();
    return fileName ? fileName : 'Đã gửi một tệp đính kèm';
  }
  if (messageType === 'sticker') return 'Đã gửi một nhãn dán';
  if (messageType === 'gif') return 'Đã gửi một ảnh động';
  const text = String(raw.content || '').replace(/\s+/g, ' ').trim();
  return text || 'Bạn vừa nhận được tin nhắn mới.';
}

export const InAppMessageBanner = React.memo(function InAppMessageBanner({
  user,
  suppressed = false,
}: {
  user: DemoUser;
  suppressed?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { isDark } = useAppTheme();
  const [banner, setBanner] = useState<BannerMessage | null>(null);
  const translateY = useRef(new Animated.Value(-140)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const useNativeDriver = Platform.OS !== 'web';

  const clearTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const hideBanner = useCallback(() => {
    clearTimer();
    Animated.parallel([
      Animated.timing(translateY, { toValue: -140, duration: 200, useNativeDriver }),
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver }),
    ]).start(({ finished }) => {
      if (finished) setBanner(null);
    });
  }, [clearTimer, opacity, translateY, useNativeDriver]);

  useEffect(() => {
    if (suppressed && banner) {
      hideBanner();
    }
  }, [banner, hideBanner, suppressed]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_RECEIVED, (event?: unknown) => {
      if (suppressed || !event || typeof event !== 'object') return;
      const raw = event as Record<string, unknown>;
      const senderId = String(raw.senderId || '').trim();
      if (!senderId || senderId === String(user.id)) return;
      const conversationId = String(raw.conversationId || '').trim();
      if (!conversationId) return;

      if (navigationRef.isReady()) {
        const route = navigationRef.getCurrentRoute();
        if (route?.name === 'Call') return;
        const params = route?.params as { conversationId?: string } | undefined;
        if (route?.name === 'Conversation' && params?.conversationId === conversationId) {
          return;
        }
        // Đang ở trang tin nhắn thì AI trả lời không cần báo thêm.
        const fromAi = senderId === 'ai_support' || conversationId.includes('system_ai_support');
        if (fromAi && (route?.name === 'Messages' || route?.name === 'Conversation')) return;
      }

      const senderName = String(raw.senderName || 'Tin nhắn mới').trim() || 'Tin nhắn mới';
      const isGroup = Boolean(raw.isGroup || conversationId.startsWith('group_'));
      const groupName = String(raw.groupName || '').trim();
      const next: BannerMessage = {
        key: `${conversationId}:${String(raw._id || raw.id || Date.now())}`,
        conversationId,
        senderId,
        senderRole: String(raw.senderRole || '').trim(),
        senderName,
        senderAvatar: typeof raw.senderAvatar === 'string' ? raw.senderAvatar : undefined,
        isGroup,
        groupName: groupName || undefined,
        preview: formatPreview(raw),
      };

      clearTimer();
      setBanner(next);
      translateY.setValue(-140);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver,
          speed: 22,
          bounciness: 5,
        }),
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver }),
      ]).start();

      hideTimerRef.current = setTimeout(() => {
        hideBanner();
      }, AUTO_HIDE_MS);
    });

    return () => {
      sub.remove();
      clearTimer();
    };
  }, [clearTimer, hideBanner, opacity, suppressed, translateY, useNativeDriver, user.id]);

  const handleOpen = () => {
    const current = banner;
    hideBanner();
    if (!current || !navigationRef.isReady()) return;
    navigationRef.navigate('Conversation', {
      conversationId: current.conversationId,
      conversationName: current.isGroup ? (current.groupName || current.senderName) : current.senderName,
      participantId: current.isGroup ? undefined : current.senderId,
      participantRole: current.isGroup ? 'group' : (current.senderRole || undefined),
      participantAvatarUri: current.senderAvatar,
    });
  };

  if (!banner) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.host,
        {
          top: Math.max(insets.top, 8) + 6,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <Pressable
        onPress={handleOpen}
        style={({ pressed }) => [
          styles.card,
          isDark && styles.cardDark,
          pressed && styles.cardPressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Tin nhắn từ ${banner.senderName}: ${banner.preview}`}
      >
        <View style={styles.avatarWrap}>
          <Avatar
            name={banner.senderName}
            avatar={banner.senderAvatar}
            size={40}
            color="#FEE2E2"
          />
          <View style={styles.badgeIcon}>
            <MessageCircle size={12} color="#FFFFFF" strokeWidth={2} />
          </View>
        </View>
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text numberOfLines={1} style={[styles.sender, isDark && styles.senderDark]}>
              {banner.isGroup && banner.groupName
                ? `${banner.senderName} · ${banner.groupName}`
                : banner.senderName}
            </Text>
            <View style={[styles.replyPill, isDark && styles.replyPillDark]}>
              <Text style={[styles.replyText, isDark && styles.replyTextDark]}>Trả lời</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.preview, isDark && styles.previewDark]}>
            {banner.preview}
          </Text>
        </View>
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            hideBanner();
          }}
          hitSlop={10}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Đóng thông báo tin nhắn"
        >
          <X size={16} color={isDark ? '#94A3B8' : '#64748B'} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 9600,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 10,
  },
  cardDark: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
  avatarWrap: {
    position: 'relative',
  },
  badgeIcon: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: brandScale[600],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sender: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  senderDark: {
    color: '#F8FAFC',
  },
  replyPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FEE2E2',
  },
  replyPillDark: {
    backgroundColor: 'rgba(198, 40, 40, 0.25)',
  },
  replyText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: brandScale[600],
  },
  replyTextDark: {
    color: '#FCA5A5',
  },
  preview: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#475569',
  },
  previewDark: {
    color: '#CBD5E1',
  },
  closeBtn: {
    padding: 4,
    borderRadius: 999,
  },
});
