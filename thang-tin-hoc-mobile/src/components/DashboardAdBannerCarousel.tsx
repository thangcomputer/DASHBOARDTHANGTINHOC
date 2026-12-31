import React, { useCallback, useEffect, useState } from 'react';
import { fixedColor } from '../theme/darkAdapt';
import { DeviceEventEmitter, Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { SOCKET_EVENTS } from '../services/socketService';
import { getDashboardBanners, type DashboardBanner } from '../services/webSettingsApi';

function canOpenLink(url: string) {
  return /^https?:\/\//i.test(String(url || '').trim());
}

/**
 * Carousel banner quảng cáo / thông báo do Admin cấu hình (WebSettingsTab).
 * Tự lọc theo khoảng ngày (startDate → endDate), đối tượng và tự reload qua Socket.IO.
 */
export function DashboardAdBannerCarousel({
  role = 'student',
  isGiaSuTinHoc24h = false,
}: {
  role?: 'student' | 'teacher';
  isGiaSuTinHoc24h?: boolean;
}) {
  const [banners, setBanners] = useState<DashboardBanner[]>([]);
  const [speedSec, setSpeedSec] = useState(5);
  const [activeIdx, setActiveIdx] = useState(0);

  const audience = role === 'teacher' ? 'all' : (isGiaSuTinHoc24h ? 'dewskill' : 'center');

  const loadBanners = useCallback(async (forceRefresh = false) => {
    try {
      const res = await getDashboardBanners(role, { audience, forceRefresh });
      setBanners(res.banners);
      setSpeedSec(res.speedSeconds || 5);
    } catch {
      // ignore offline or fetch errors gracefully
    }
  }, [role, audience]);

  useEffect(() => {
    void loadBanners(false);
    const sub = DeviceEventEmitter.addListener(SOCKET_EVENTS.WEB_SETTINGS_UPDATED, () => {
      void loadBanners(true);
    });
    return () => sub.remove();
  }, [loadBanners]);

  const safeIdx = banners.length ? activeIdx % banners.length : 0;

  useEffect(() => {
    if (banners.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % banners.length);
    }, Math.max(1, speedSec) * 1000);
    return () => clearInterval(timer);
  }, [banners.length, speedSec]);

  if (!banners.length) return null;

  const current = banners[safeIdx];
  const hasLink = canOpenLink(current?.linkUrl);

  const handlePress = () => {
    if (!hasLink) return;
    Linking.openURL(current.linkUrl).catch(() => {});
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={hasLink ? handlePress : undefined}
        disabled={!hasLink}
        accessibilityRole={hasLink ? 'link' : 'image'}
        style={styles.card}
      >
        <Image
          source={{ uri: current.imageUrl }}
          style={styles.image}
          resizeMode="cover"
        />

        {banners.length > 1 ? (
          <>
            <Pressable
              onPress={() => setActiveIdx((prev) => (prev - 1 + banners.length) % banners.length)}
              style={[styles.arrowBtn, styles.arrowLeft]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Banner trước"
            >
              <ChevronLeft size={16} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => setActiveIdx((prev) => (prev + 1) % banners.length)}
              style={[styles.arrowBtn, styles.arrowRight]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Banner tiếp theo"
            >
              <ChevronRight size={16} color="#FFFFFF" />
            </Pressable>
            <View style={styles.dots}>
              {banners.map((_, idx) => (
                <Pressable
                  key={idx}
                  onPress={() => setActiveIdx(idx)}
                  hitSlop={6}
                  style={[styles.dot, idx === safeIdx && styles.dotActive]}
                />
              ))}
            </View>
          </>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  card: {
    position: 'relative',
    width: '100%',
    aspectRatio: 5 / 1,
    minHeight: 74,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  arrowBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -13,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLeft: {
    left: 8,
  },
  arrowRight: {
    right: 8,
  },
  dots: {
    position: 'absolute',
    bottom: 6,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  dotActive: {
    width: 14,
    backgroundColor: fixedColor('#FFFFFF'),
  },
});
