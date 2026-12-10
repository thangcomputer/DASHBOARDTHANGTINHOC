import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
import { Pause, Play } from 'lucide-react-native';
import { DewGradientFill } from './dewskill/DewGradientFill';

const ORB_GRADIENT = ['#4ADE80', '#22C55E', '#16A34A'] as const;

type BrandPlayOrbProps = {
  size?: number;
  iconSize?: number;
  icon?: 'play' | 'pause';
  rippleSpeed?: 'normal' | 'burst';
  label?: string;
  onPress?: () => void;
  disabled?: boolean;
  animated?: boolean;
  accessibilityLabel?: string;
};

/**
 * Nút phát/tạm dừng video bóng 3D đồng bộ Web `.lms-play-orb` (tông xanh lá DewDrop + vòng sóng lan tỏa).
 */
export function BrandPlayOrb({
  size = 72,
  iconSize = 30,
  icon = 'play',
  rippleSpeed = 'normal',
  label,
  onPress,
  disabled = false,
  animated = true,
  accessibilityLabel = 'Phát video',
}: BrandPlayOrbProps) {
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const breath = useRef(new Animated.Value(0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!animated || disabled) {
      ripple1.setValue(0);
      ripple2.setValue(0);
      breath.setValue(0);
      return undefined;
    }

    if (rippleSpeed === 'burst') {
      ripple1.setValue(0);
      ripple2.setValue(0);
      breath.setValue(0);

      const burst1 = Animated.timing(ripple1, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      });
      const burst2 = Animated.timing(ripple2, {
        toValue: 1,
        duration: 580,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      });

      burst1.start();
      const delayTimer = setTimeout(() => {
        burst2.start();
      }, 130);

      return () => {
        clearTimeout(delayTimer);
        burst1.stop();
        burst2.stop();
      };
    }

    const r1Loop = Animated.loop(
      Animated.timing(ripple1, {
        toValue: 1,
        duration: 2400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );

    const r2Loop = Animated.loop(
      Animated.timing(ripple2, {
        toValue: 1,
        duration: 2400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );

    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );

    r1Loop.start();
    const delayTimer = setTimeout(() => {
      r2Loop.start();
    }, 1200);
    breathLoop.start();

    return () => {
      clearTimeout(delayTimer);
      r1Loop.stop();
      r2Loop.stop();
      breathLoop.stop();
    };
  }, [animated, disabled, rippleSpeed, ripple1, ripple2, breath]);

  const radius = size / 2;
  const maxRippleScale = rippleSpeed === 'burst' ? 1.72 : 1.56;
  const r1Style = {
    width: size,
    height: size,
    borderRadius: radius,
    opacity: ripple1.interpolate({ inputRange: [0, 1], outputRange: [rippleSpeed === 'burst' ? 0.65 : 0.58, 0] }),
    transform: [{ scale: ripple1.interpolate({ inputRange: [0, 1], outputRange: [1, maxRippleScale] }) }],
  };
  const r2Style = {
    width: size,
    height: size,
    borderRadius: radius,
    opacity: ripple2.interpolate({ inputRange: [0, 1], outputRange: [rippleSpeed === 'burst' ? 0.56 : 0.52, 0] }),
    transform: [{ scale: ripple2.interpolate({ inputRange: [0, 1], outputRange: [1, maxRippleScale] }) }],
  };
  const orbTransform = [
    { scale: Animated.multiply(pressScale, breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] })) },
  ];

  const orbBody = (
    <Animated.View
      style={[
        styles.orbShadowWrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
          opacity: disabled ? 0.5 : 1,
          transform: orbTransform,
        },
      ]}
    >
      <View
        style={[
          styles.orbCircle,
          {
            width: size,
            height: size,
            borderRadius: radius,
          },
        ]}
      >
        <DewGradientFill colors={ORB_GRADIENT} direction="vertical" borderRadius={radius} />
        <View
          pointerEvents="none"
          style={[
            styles.specularArc,
            {
              top: 4,
              left: size * 0.16,
              right: size * 0.16,
              height: size * 0.4,
              borderRadius: radius,
            },
          ]}
        />
        <View style={styles.iconWrap} pointerEvents="none">
          {icon === 'pause' ? (
            <Pause
              size={iconSize}
              color="#FFFFFF"
              fill="#FFFFFF"
            />
          ) : (
            <Play
              size={iconSize}
              color="#FFFFFF"
              fill="#FFFFFF"
              style={{ marginLeft: Math.max(3, Math.round(iconSize * 0.14)) }}
            />
          )}
        </View>
      </View>
    </Animated.View>
  );

  const stage = (
    <View style={styles.container}>
      <View style={[styles.orbStage, { width: size, height: size }]}>
        {animated && !disabled ? (
          <>
            <Animated.View pointerEvents="none" style={[styles.rippleRing, r1Style]} />
            <Animated.View pointerEvents="none" style={[styles.rippleRing, r2Style]} />
          </>
        ) : null}
        {onPress ? (
          <Pressable
            onPress={onPress}
            disabled={disabled}
            onPressIn={() => {
              Animated.spring(pressScale, {
                toValue: 0.93,
                useNativeDriver: USE_NATIVE_DRIVER,
                speed: 40,
                bounciness: 6,
              }).start();
            }}
            onPressOut={() => {
              Animated.spring(pressScale, {
                toValue: 1,
                useNativeDriver: USE_NATIVE_DRIVER,
                speed: 28,
                bounciness: 8,
              }).start();
            }}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
          >
            {orbBody}
          </Pressable>
        ) : orbBody}
      </View>

      {label ? (
        <View style={styles.labelPill}>
          <View style={styles.labelDot} />
          <Text style={styles.labelText}>{label}</Text>
        </View>
      ) : null}
    </View>
  );

  return stage;
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbStage: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  rippleRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(74, 222, 128, 0.65)',
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
  },
  orbShadowWrap: {
    shadowColor: '#22C55E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.52,
    shadowRadius: 18,
    elevation: 10,
  },
  orbCircle: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.5)',
    borderBottomWidth: 3,
    borderBottomColor: '#15803D',
  },
  specularArc: {
    position: 'absolute',
    zIndex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  iconWrap: {
    position: 'relative',
    zIndex: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelPill: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.38)',
    backgroundColor: 'rgba(7, 14, 24, 0.72)',
  },
  labelDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#4ADE80',
  },
  labelText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
