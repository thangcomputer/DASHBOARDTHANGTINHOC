/**
 * OfflineBanner.tsx
 * Hiển thị thanh thông báo khi mất kết nối mạng / server unreachable.
 * Đồng bộ với OfflineBanner.jsx trên web app.
 */
import React, { useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WifiOff } from 'lucide-react-native';
import { MOBILE_NETWORK_STATUS_EVENT } from '../services/apiClient';
import { SOCKET_EVENTS } from '../services/socketService';
import { typography } from '../theme/tokens';

export const OfflineBanner = React.memo(function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const [isOffline, setIsOffline] = useState(false);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearDisconnectTimer = () => {
      if (disconnectTimerRef.current) {
        clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = null;
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleOnline = () => setIsOffline(false);
      const handleOffline = () => setIsOffline(true);

      setIsOffline(!window.navigator.onLine);

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    const netSub = DeviceEventEmitter.addListener(
      MOBILE_NETWORK_STATUS_EVENT,
      (payload?: { online?: boolean }) => {
        clearDisconnectTimer();
        setIsOffline(payload?.online === false);
      },
    );
    const connectedSub = DeviceEventEmitter.addListener(SOCKET_EVENTS.CONNECTED, () => {
      clearDisconnectTimer();
      setIsOffline(false);
    });
    const disconnectedSub = DeviceEventEmitter.addListener(SOCKET_EVENTS.DISCONNECTED, () => {
      clearDisconnectTimer();
      disconnectTimerRef.current = setTimeout(() => {
        disconnectTimerRef.current = null;
        setIsOffline(true);
      }, 2500);
    });

    return () => {
      clearDisconnectTimer();
      netSub.remove();
      connectedSub.remove();
      disconnectedSub.remove();
    };
  }, []);

  if (!isOffline) return null;

  return (
    <View style={[styles.banner, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.content}>
        <WifiOff size={16} color="#FFFBEB" />
        <Text style={styles.text}>
          Mất kết nối máy chủ - đang giữ phiên đăng nhập và tự thử lại…
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 999999,
    backgroundColor: '#B45309', // Amber / Gold tone from web
    paddingBottom: 8,
    paddingHorizontal: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 8,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  text: {
    color: '#FFFBEB',
    fontSize: typography.caption,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
});
