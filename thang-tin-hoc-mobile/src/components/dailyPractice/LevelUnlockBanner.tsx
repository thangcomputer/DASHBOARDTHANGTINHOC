import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { LockOpen, Sparkles, Unlock } from 'lucide-react-native';
import { Mascot } from './Mascot';
import { triggerMobileHaptic } from './useGameSounds';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
type Unit = { id?: string; index?: number; title?: string };

export function LevelUnlockBanner({
  unit,
}: {
  unit: Unit | null;
}) {
  const enterAnim = useRef(new Animated.Value(0)).current;
  const sparklePulse = useRef(new Animated.Value(0)).current;
  const unitKey = `${unit?.id || ''}:${unit?.title || ''}`;

  useEffect(() => {
    if (!unit) return undefined;
    enterAnim.setValue(0);
    sparklePulse.setValue(0);
    triggerMobileHaptic('celebration');

    Animated.spring(enterAnim, {
      toValue: 1,
      friction: 6.5,
      tension: 120,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparklePulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(sparklePulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enterAnim, sparklePulse, unit, unitKey]);

  if (!unit) return null;
  return (
    <Animated.View
      style={[
        styles.banner,
        {
          opacity: enterAnim,
          transform: [
            { translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            { scale: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
          ],
        },
      ]}
    >
      <View style={styles.iconWrap}>
        <LockOpen size={22} color="#FFFFFF" strokeWidth={2} />
        <Animated.View
          style={[
            styles.sparkle,
            {
              opacity: sparklePulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] }),
              transform: [{ scale: sparklePulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.25] }) }],
            },
          ]}
        >
          <Sparkles size={12} color="#FCD34D" />
        </Animated.View>
      </View>
      <View style={styles.body}>
        <View style={styles.badge}>
          <Unlock size={12} color="#15803D" />
          <Text style={styles.badgeText}>Mở khóa chủ đề mới</Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {unit.index ? `Chủ đề ${unit.index}: ` : ''}
          {unit.title || 'Chủ đề tiếp theo đã sẵn sàng!'}
        </Text>
        <Text style={styles.sub}>Đường dẫn tới chủ đề mới đã bừng sáng - tiếp tục chinh phục nhé!</Text>
      </View>
      <Mascot mood="celebrate" size={52} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
    marginBottom: 10,
    overflow: 'hidden',
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkle: {
    position: 'absolute',
    top: -2,
    right: -2,
  },
  body: { flex: 1, minWidth: 0 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803D',
    textTransform: 'uppercase',
  },
  title: { marginTop: 4, fontSize: 14, fontWeight: '800', color: '#0F172A' },
  sub: { marginTop: 2, fontSize: 11, fontWeight: '600', color: '#15803D' },
});
