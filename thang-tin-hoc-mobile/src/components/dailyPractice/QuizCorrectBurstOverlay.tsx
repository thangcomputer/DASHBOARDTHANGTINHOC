import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { triggerDewHaptic } from '../../utils/dewHaptics';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const FIREWORK_COLORS = [
  '#22C55E',
  '#4ADE80',
  '#FACC15',
  '#EF4444',
  '#38BDF8',
  '#A855F7',
  '#F97316',
  '#EC4899',
];

const PARTICLES = Array.from({ length: 24 }, (_, i) => {
  const isOuter = i % 2 === 0;
  const angle = (i / 24) * Math.PI * 2 + (isOuter ? 0 : 0.13);
  const dist = isOuter ? 84 + ((i * 23) % 44) : 48 + ((i * 19) % 28);
  const size = i % 3 === 0 ? 10 : isOuter ? 8 : 6;
  return {
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * dist - (isOuter ? 20 : 10),
    rot: `${(i % 2 === 0 ? 1 : -1) * (160 + i * 18)}deg`,
    color: FIREWORK_COLORS[i % FIREWORK_COLORS.length],
    size,
    isRound: i % 4 === 1,
    isOuter,
  };
});

export type QuizCorrectBurstOverlayProps = {
  visible: boolean;
  burstKey: number;
  title?: string;
  subtitle?: string;
  compact?: boolean;
};

export function QuizCorrectBurstOverlay({
  visible,
  burstKey,
  title = 'Chính xác!',
  subtitle,
  compact = false,
}: QuizCorrectBurstOverlayProps) {
  const burstAnim = useRef(new Animated.Value(0)).current;
  const badgeScale = useRef(new Animated.Value(0.4)).current;
  const badgeOpacity = useRef(new Animated.Value(0)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;
  const lastHapticKeyRef = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) return undefined;
    if (lastHapticKeyRef.current !== burstKey) {
      lastHapticKeyRef.current = burstKey;
      triggerDewHaptic('correct');
    }

    burstAnim.stopAnimation();
    badgeScale.stopAnimation();
    badgeOpacity.stopAnimation();
    ringAnim.stopAnimation();

    burstAnim.setValue(0);
    badgeScale.setValue(0.4);
    badgeOpacity.setValue(0);
    ringAnim.setValue(0);

    const anim = Animated.parallel([
      Animated.timing(burstAnim, {
        toValue: 1,
        duration: 1150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(ringAnim, {
        toValue: 1,
        duration: 780,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.sequence([
        Animated.spring(badgeScale, {
          toValue: 1.06,
          friction: 5,
          tension: 120,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(badgeScale, {
          toValue: 1,
          duration: 160,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.sequence([
        Animated.timing(badgeOpacity, {
          toValue: 1,
          duration: 140,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.delay(820),
        Animated.timing(badgeOpacity, {
          toValue: 0,
          duration: 280,
          easing: Easing.in(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]);

    anim.start();
    return () => {
      anim.stop();
    };
  }, [visible, burstKey, burstAnim, badgeScale, badgeOpacity, ringAnim]);

  if (!visible) return null;

  const spreadScale = compact ? 0.72 : 1;
  const circleSize = compact ? 54 : 68;
  const iconSize = compact ? 28 : 34;

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={styles.centerStage}>
        <Animated.View
          style={[
            styles.shockwaveRing,
            {
              width: circleSize,
              height: circleSize,
              borderRadius: circleSize / 2,
              opacity: ringAnim.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [0.72, 0.6, 0],
              }),
              transform: [
                {
                  scale: ringAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.55, 2.15],
                  }),
                },
              ],
            },
          ]}
        />

        {PARTICLES.map((p, idx) => {
          const dx = p.dx * spreadScale;
          const dy = p.dy * spreadScale;
          return (
            <Animated.View
              key={`${burstKey}-${idx}`}
              style={[
                styles.particle,
                {
                  width: p.size,
                  height: p.isRound ? p.size : p.size * 1.45,
                  borderRadius: p.isRound ? p.size / 2 : 2,
                  backgroundColor: p.color,
                  opacity: burstAnim.interpolate({
                    inputRange: [0, 0.12, 0.72, 1],
                    outputRange: [0, 1, 0.92, 0],
                  }),
                  transform: [
                    {
                      translateX: burstAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, dx],
                      }),
                    },
                    {
                      translateY: burstAnim.interpolate({
                        inputRange: [0, 0.62, 1],
                        outputRange: [0, dy, dy + (p.isOuter ? 42 : 26) * spreadScale],
                      }),
                    },
                    {
                      rotate: burstAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', p.rot],
                      }),
                    },
                    {
                      scale: burstAnim.interpolate({
                        inputRange: [0, 0.25, 1],
                        outputRange: [0.45, 1.18, 0.65],
                      }),
                    },
                  ],
                },
              ]}
            />
          );
        })}

        <Animated.View
          style={[
            styles.badgeWrap,
            {
              opacity: badgeOpacity,
              transform: [{ scale: badgeScale }],
            },
          ]}
        >
          <View
            style={[
              styles.checkCircle,
              {
                width: circleSize,
                height: circleSize,
                borderRadius: circleSize / 2,
              },
            ]}
          >
            <Check size={iconSize} color="#FFFFFF" strokeWidth={3.2} />
          </View>

          <View style={[styles.labelPill, compact && styles.labelPillCompact]}>
            <Text style={[styles.titleText, compact && styles.titleTextCompact]}>{title}</Text>
            {subtitle ? (
              <Text numberOfLines={1} style={[styles.subtitleText, compact && styles.subtitleTextCompact]}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 80,
    ...(Platform.OS === 'android' ? { elevation: 80 } : null),
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shockwaveRing: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#4ADE80',
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
  },
  particle: {
    position: 'absolute',
  },
  badgeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    backgroundColor: '#16A34A',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#15803D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 12,
  },
  labelPill: {
    marginTop: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.55)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
    alignItems: 'center',
    maxWidth: 280,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
  },
  labelPillCompact: {
    marginTop: 7,
    paddingHorizontal: 12,
    paddingVertical: 5,
    maxWidth: 230,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  titleTextCompact: {
    fontSize: 13,
  },
  subtitleText: {
    color: '#86EFAC',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 1,
  },
  subtitleTextCompact: {
    fontSize: 11,
  },
});
