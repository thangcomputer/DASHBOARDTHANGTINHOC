import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '../i18n/reactNativeMotion';

/** Ảnh mí mắt cùng khung 512x512 với ảnh gốc, chỉ có phần mắt nhắm. */
const FRAMES = {
  graduation: {
    open: require('../assets/mascots/mascot-graduation.png'),
    lids: require('../assets/mascots/mascot-graduation-blink.png'),
  },
  coder: {
    open: require('../assets/mascots/mascot-coder.png'),
    lids: require('../assets/mascots/mascot-coder-blink.png'),
  },
} as const;

type Props = {
  id?: keyof typeof FRAMES;
  size: number;
  style?: StyleProp<ViewStyle>;
};

/** Linh vật nháy mắt và nhún nhẹ. Đứng yên khi người dùng bật giảm chuyển động. */
export function BlinkingMascot({ id = 'graduation', size, style }: Props) {
  const reduced = useReducedMotion();
  const breath = useRef(new Animated.Value(0)).current;
  const lids = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) {
      breath.setValue(0);
      lids.setValue(0);
      return undefined;
    }
    const sway = (toValue: number) => Animated.timing(breath, {
      toValue, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web',
    });
    const lid = (toValue: number, delay: number) => Animated.timing(lids, {
      toValue, delay, duration: 50, useNativeDriver: Platform.OS !== 'web',
    });
    const breathing = Animated.loop(Animated.sequence([sway(1), sway(0)]));
    // Nháy một cái, nghỉ, rồi nháy đôi
    const blinking = Animated.loop(Animated.sequence([
      lid(1, 2100), lid(0, 110),
      lid(1, 2600), lid(0, 90), lid(1, 130), lid(0, 90),
    ]));
    breathing.start();
    blinking.start();
    return () => {
      breathing.stop();
      blinking.stop();
    };
  }, [breath, lids, reduced]);

  const frame = { width: size, height: size };
  return (
    <View style={[frame, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View
        style={[frame, styles.body, {
          transform: [
            { rotate: breath.interpolate({ inputRange: [0, 1], outputRange: ['-1.5deg', '1.5deg'] }) },
            { scaleX: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) },
            { scaleY: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) },
          ],
        }]}
      >
        <Image source={FRAMES[id].open} style={frame} resizeMode="contain" />
        <Animated.Image source={FRAMES[id].lids} style={[frame, styles.lids, { opacity: lids }]} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { transformOrigin: 'bottom' },
  lids: { position: 'absolute', top: 0, left: 0 },
});
