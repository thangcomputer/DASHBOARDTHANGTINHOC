import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, View, type HostInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { prefersReducedMotion } from '../i18n/reactNativeMotion';

/** Lúc bắt đầu phóng (cũng là lúc mở bài) và tổng thời gian; giữ khớp với dropletRocket.js của web. */
const LAUNCH_MS = 400;
const TOTAL_MS = 950;
const LAUNCH = LAUNCH_MS / TOTAL_MS;
const SIZE = 104;
// Các mốc sau LAUNCH đi theo đường gia tốc: chậm lúc rời nút, nhanh dần khi vọt lên.
const STEPS = [0, 0.16, 0.22, LAUNCH, 0.56, 0.7, 0.85, 1];
const DROPS = Array.from({ length: 14 }, (_, i) => ({
  size: 8 + (i % 4) * 4,
  dx: ((i % 7) - 3) * 26,
  dy: 34 + (i % 5) * 12,
  color: i % 3 ? '#38A9EC' : '#7CC8F5',
}));

type Spot = { x: number; y: number };
let startRocket: ((spot: Spot, onLaunch: () => void) => void) | null = null;

/** Hạt nước bật ra từ nút rồi phóng lên. onLaunch chạy đúng một lần; giảm chuyển động thì chạy ngay. */
export function launchDropletRocket(origin: HostInstance | null, onLaunch: () => void) {
  if (!startRocket || !origin || prefersReducedMotion()) {
    onLaunch();
    return;
  }
  origin.measureInWindow((x, y, width) => {
    if (startRocket) startRocket({ x: x + width / 2, y: y + 8 }, onLaunch);
    else onLaunch();
  });
}

export function DropletRocketHost() {
  const [spot, setSpot] = useState<Spot | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    let busy = false;
    startRocket = (nextSpot, onLaunch) => {
      if (busy) return;
      busy = true;
      let launched = false;
      const runLaunch = () => {
        if (launched) return;
        launched = true;
        onLaunch();
      };
      const launchTimer = setTimeout(runLaunch, LAUNCH_MS);
      const finish = () => {
        if (!busy) return;
        clearTimeout(launchTimer);
        clearTimeout(endTimer);
        progress.stopAnimation();
        busy = false;
        setSpot(null);
        runLaunch();
      };
      const endTimer = setTimeout(finish, TOTAL_MS);
      finishRef.current = finish;
      progress.setValue(0);
      setSpot(nextSpot);
      Animated.timing(progress, {
        toValue: 1, duration: TOTAL_MS, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web',
      }).start();
    };
    return () => {
      startRocket = null;
      finishRef.current();
    };
  }, [progress]);

  if (!spot) return null;

  const at = (outputRange: number[]) => progress.interpolate({ inputRange: STEPS, outputRange });
  const flight = -(spot.y + 160);
  const burst = (outputRange: number[]) => progress.interpolate({ inputRange: [0, LAUNCH, LAUNCH + 0.08, 0.95, 1], outputRange });
  return (
    <Pressable
      onPress={() => finishRef.current()}
      style={styles.layer}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {DROPS.map((drop, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: spot.x - drop.size / 2,
            top: spot.y - drop.size / 2,
            width: drop.size,
            height: drop.size,
            borderRadius: drop.size / 2,
            backgroundColor: drop.color,
            opacity: burst([0, 0, 1, 0, 0]),
            transform: [
              { translateX: burst([0, 0, drop.dx * 0.4, drop.dx, drop.dx]) },
              { translateY: burst([0, 0, 12, drop.dy, drop.dy]) },
              { scale: burst([1, 1, 1, 0.3, 0.3]) },
            ],
          }}
        />
      ))}
      <Animated.View
        style={[styles.rocket, {
          left: spot.x - SIZE / 2,
          top: spot.y - SIZE,
          opacity: at([0, 1, 1, 1, 1, 1, 1, 1]),
          transform: [
            { translateY: at([56, -6, 0, 6, flight * 0.06, flight * 0.24, flight * 0.56, flight]) },
            { scaleX: at([0.2, 1.06, 1, 1.16, 0.94, 0.92, 0.92, 0.92]) },
            { scaleY: at([0.2, 1.06, 1, 0.82, 1.08, 1.12, 1.12, 1.12]) },
          ],
        }]}
      >
        <Animated.View style={[styles.under, { opacity: burst([0, 0, 1, 1, 1]) }]}>
          <Svg width={SIZE} height={200} viewBox="0 0 104 200">
            <Path d="M34 92 Q52 220 70 92Z" fill="#7CC8F5" />
            <Path d="M42 92 Q52 176 62 92Z" fill="#E0F2FE" />
          </Svg>
        </Animated.View>
        <View style={styles.under}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 104 104">
            <Path d="M30 58 L6 98 L36 90Z M74 58 L98 98 L68 90Z" fill="#C62828" />
          </Svg>
        </View>
        <Image source={require('../assets/mascots/mascot-graduation.png')} resizeMode="contain" style={styles.mascot} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 200, elevation: 200, overflow: 'hidden' },
  rocket: { position: 'absolute', width: SIZE, height: SIZE, transformOrigin: 'bottom' },
  under: { position: 'absolute', left: 0, top: 0 },
  mascot: { width: SIZE, height: SIZE },
});
