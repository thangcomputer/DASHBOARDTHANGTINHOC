import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { X } from 'lucide-react-native';
import { mobileApiRequest, resolveMobilePublicUrl } from '../services/apiClient';
import { DuoButton } from './duo/DuoButton';
import { colors, spacing, typography } from '../theme/tokens';
import {
  hasOtherMobileOverlay,
  setMobileOverlay,
  setMobileOverlayCheckPending,
  subscribeMobileOverlays,
} from '../utils/mobileOverlayGate';

const STORAGE_PREFIX = 'cms_popup_seen_';
const OVERLAY_ID = 'mobile-popup-banner';
const DEFAULT_IMAGE_RATIO = 4 / 5;

function seenStamp(version?: string) {
  return `${new Date().toISOString().slice(0, 10)}_${version || ''}`;
}

export type PopupData = {
  isActive: boolean;
  targetRole: string;
  title?: string;
  content?: string;
  imageUrl?: string;
  linkUrl?: string;
  linkLabel?: string;
  version?: string;
};

export const MobilePopupBanner = React.memo(function MobilePopupBanner({ role = 'student' }: { role?: string }) {
  const [popup, setPopup] = useState<PopupData | null>(null);
  const [visible, setVisible] = useState(false);
  const [imageRatio, setImageRatio] = useState(DEFAULT_IMAGE_RATIO);
  const window = useWindowDimensions();

  useEffect(() => {
    let cancelled = false;
    setMobileOverlayCheckPending('mobile-popup-banner-check', true);

    // Máy chủ đã lọc thời gian, đối tượng và nội dung không được phép hiện trên app.
    mobileApiRequest<{ success: boolean; data?: PopupData }>('/settings/popup')
      .then(async (res) => {
        if (cancelled || !res?.success || !res.data) return;
        const { isActive, targetRole, title, content, imageUrl, version } = res.data;
        if (!isActive) return;
        if (targetRole !== 'all' && targetRole !== role) return;
        if (!title && !content && !imageUrl) return;
        const seen = await AsyncStorage.getItem(STORAGE_PREFIX + role).catch(() => null);
        if (seen === seenStamp(version)) return;
        if (!cancelled) setPopup(res.data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setMobileOverlayCheckPending('mobile-popup-banner-check', false);
      });

    return () => {
      cancelled = true;
      setMobileOverlayCheckPending('mobile-popup-banner-check', false);
    };
  }, [role]);

  useEffect(() => {
    const uri = popup?.imageUrl ? resolveMobilePublicUrl(popup.imageUrl) : '';
    if (!uri) return;
    Image.getSize(uri, (width, height) => {
      if (width && height) setImageRatio(width / height);
    }, () => {});
  }, [popup]);

  // iOS không mở được hai Modal cùng lúc: đợi các màn khác đóng xong mới hiện.
  useEffect(() => {
    if (!popup || visible) return undefined;
    const tryShow = () => {
      if (!hasOtherMobileOverlay(OVERLAY_ID)) setVisible(true);
    };
    tryShow();
    return subscribeMobileOverlays(tryShow);
  }, [popup, visible]);

  useEffect(() => {
    setMobileOverlay(OVERLAY_ID, Boolean(visible && popup));
    return () => setMobileOverlay(OVERLAY_ID, false);
  }, [visible, popup]);

  const handleClose = () => {
    void AsyncStorage.setItem(STORAGE_PREFIX + role, seenStamp(popup?.version)).catch(() => {});
    setPopup(null);
    setVisible(false);
  };

  // Ảnh không tải được: vẫn hiện phần chữ, không có chữ thì ẩn hẳn (chưa tính là đã xem).
  const handleImageError = () => {
    if (popup?.title || popup?.content) setPopup({ ...popup, imageUrl: '' });
    else {
      setPopup(null);
      setVisible(false);
    }
  };

  if (!visible || !popup) return null;

  const imageUri = popup.imageUrl ? resolveMobilePublicUrl(popup.imageUrl) : null;
  const linkUrl = /^https:\/\//i.test(popup.linkUrl || '') ? popup.linkUrl! : '';
  const linkLabel = popup.linkLabel || 'Xem chi tiết';
  const cardWidth = Math.min(420, window.width - spacing.lg * 2);
  const imageHeight = Math.min(cardWidth / imageRatio, window.height * 0.56);
  const openLink = () => {
    handleClose();
    void Linking.openURL(linkUrl).catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={10} accessibilityLabel="Đóng thông báo">
            <X size={18} color="#FFFFFF" strokeWidth={2} />
          </Pressable>

          {imageUri ? (
            <Pressable
              onPress={openLink}
              disabled={!linkUrl}
              accessibilityRole={linkUrl ? 'link' : 'image'}
              accessibilityLabel={linkUrl ? linkLabel : (popup.title || 'Thông báo')}
            >
              <Image
                source={{ uri: imageUri }}
                style={[styles.bannerImage, { height: imageHeight }]}
                resizeMode="contain"
                onError={handleImageError}
              />
            </Pressable>
          ) : null}

          {popup.title || popup.content ? (
            <ScrollView style={styles.contentWrap} contentContainerStyle={styles.contentContainer}>
              {popup.title ? <Text style={styles.title}>{popup.title}</Text> : null}
              {popup.content ? <Text style={styles.content}>{popup.content}</Text> : null}
            </ScrollView>
          ) : null}

          <View style={styles.actionWrap}>
            {linkUrl ? <DuoButton variant="primary" size="lg" fullWidth text={linkLabel} onPress={openLink} /> : null}
            <DuoButton
              variant={linkUrl ? 'secondary' : 'primary'}
              size="lg"
              fullWidth
              text={linkUrl ? 'Đóng' : 'Đã hiểu, đóng thông báo'}
              onPress={handleClose}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    zIndex: 9200,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  bannerImage: {
    width: '100%',
    backgroundColor: '#F8FAFC',
  },
  contentWrap: {
    maxHeight: 220,
  },
  contentContainer: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: {
    fontSize: typography.heading,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 24,
  },
  content: {
    fontSize: typography.small,
    color: '#475569',
    lineHeight: 20,
  },
  actionWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
});
