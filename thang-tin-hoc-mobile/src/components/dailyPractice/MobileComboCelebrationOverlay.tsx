import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { Zap } from 'lucide-react-native';
import {
  COMBO_FADE_MS,
  COMBO_RAYS,
  comboParticles,
  comboScaleStops,
  comboTier,
  comboTimeline,
} from '../../../../shared/dailyPractice/comboCelebration.mjs';
import { prefersReducedMotion } from '../../i18n/reactNativeMotion';
import type { GameSound } from './useGameSounds';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const SHAKE = [0, 9, -8, 6, -4, 2, 0];

/** Mốc đúng liên tiếp ×3 / ×5 / ×10: đếm nhịp, bung biểu tượng, rung khớp nhịp. Chạm để bỏ qua. */
export function MobileComboCelebrationOverlay({
  combo = 3,
  bonusXp = 0,
  play,
  onDone,
}: {
  combo?: number;
  bonusXp?: number;
  play: (sound: GameSound) => void;
  onDone: () => void;
}) {
  const look = comboTier(combo);
  const { tier, shine } = look;
  const { ticks, hit, end } = comboTimeline(tier);
  const particles = useMemo(() => comboParticles(tier), [tier]);
  const scale = useMemo(() => comboScaleStops(tier), [tier]);
  const [count, setCount] = useState(() => (prefersReducedMotion() ? tier : 1));
  // Một trục thời gian tính bằng mili giây; giá trị cuối là khung hình đứng yên.
  const clock = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const playRef = useRef(play);
  const onDoneRef = useRef(onDone);
  playRef.current = play;
  onDoneRef.current = onDone;

  useEffect(() => {
    const time = comboTimeline(tier);
    const reduced = prefersReducedMotion();
    setCount(reduced ? tier : 1);
    clock.setValue(0);
    opacity.setValue(1);
    Animated.timing(clock, {
      toValue: time.end, duration: time.end, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
    const timers = [
      ...(reduced ? [] : time.ticks.map((at, i) => setTimeout(() => setCount(i + 1), at))),
      setTimeout(() => playRef.current('lightning'), reduced ? 0 : time.hit - 60),
      setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: COMBO_FADE_MS, useNativeDriver: USE_NATIVE_DRIVER }).start();
      }, time.end),
      setTimeout(() => onDoneRef.current(), time.displayMs),
    ];
    return () => {
      timers.forEach(clearTimeout);
      clock.stopAnimation();
    };
  }, [clock, opacity, tier]);

  const at = <T extends number | string>(inputRange: number[], outputRange: T[]) => (
    clock.interpolate({ inputRange, outputRange: outputRange as number[], extrapolate: 'clamp' })
  );
  const shakeAt = SHAKE.map((_, i) => hit + i * 40);
  const textIn = (order: number) => {
    const from = hit + 40 + order * 70;
    return {
      opacity: at([from, from + 160], [0, 1]),
      transform: [{ translateY: at([from, from + 170, from + 240], [18, -3, 0]) }],
    };
  };

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => onDoneRef.current()}>
      <Animated.View style={[styles.root, { opacity }]}>
        <Pressable
          style={styles.touch}
          onPress={() => onDoneRef.current()}
          accessibilityRole="button"
          accessibilityLabel={`Combo ${tier} câu đúng liên tiếp`}
          accessibilityLiveRegion="polite"
        >
          <Animated.View style={[styles.dim, { opacity: at([0, 160], [0, 1]) }]} />
          <Animated.View
            style={[styles.stage, { transform: [{ translateX: at(shakeAt, SHAKE) }, { translateY: at(shakeAt, SHAKE.map((x) => -x / 2)) }] }]}
          >
            <View style={styles.burst}>
              <Animated.View
                style={[styles.rays, {
                  opacity: at([hit - 40, hit + 240], [0, 0.24]),
                  transform: [
                    { scale: at([hit - 40, hit + 240], [0.4, 1]) },
                    { rotate: at([hit - 40, hit + 240, end], ['0deg', '14deg', '60deg']) },
                  ],
                }]}
              >
                <Svg width={360} height={360} viewBox="0 0 400 400"><Path d={COMBO_RAYS} fill={look.ray} /></Svg>
              </Animated.View>
              {[0, 100].map((late) => (
                <Animated.View
                  key={late}
                  style={[styles.ring, {
                    borderColor: look.ray,
                    opacity: at([hit + late, hit + late + 20, hit + late + 460], [0, 0.9, 0]),
                    transform: [{ scale: at([hit + late, hit + late + 200, hit + late + 460], [0.6, 1.7, 2.3]) }],
                  }]}
                />
              ))}
              {particles.map((spark, i) => {
                const stops = [hit - 10, hit + 20, hit + 160, hit + 420, hit + 720];
                return (
                  <Animated.View
                    key={i}
                    style={[styles.spark, {
                      width: spark.size,
                      height: spark.size,
                      marginLeft: -spark.size / 2,
                      marginTop: -spark.size / 2,
                      backgroundColor: spark.color,
                      opacity: at(stops, [0, 1, 1, 1, 0]),
                      transform: [
                        { translateX: at(stops, [0, spark.x * 0.3, spark.x * 0.82, spark.x, spark.x * 1.08]) },
                        { translateY: at(stops, [0, spark.y * 0.3, spark.y * 0.82, spark.y, spark.y * 1.08 + 26]) },
                        { scale: at(stops, [0.4, 1.2, 1, 0.9, 0.2]) },
                      ],
                    }]}
                  />
                );
              })}
              <Animated.View style={[styles.emblem, { transform: [{ scale: at(scale.at, scale.value) }] }]}>
                <Svg width={190} height={200} viewBox="-10 -6 220 232">
                  <Path d={look.shape} fill={look.edge} stroke="#FFFFFF" strokeWidth={16} strokeLinejoin="round" transform="translate(0 6)" />
                  <Path d={look.shape} fill={look.main} />
                  <Path d={look.core} fill={look.coreColor} />
                  <Ellipse cx={shine.cx} cy={shine.cy} rx={shine.rx} ry={shine.ry} fill="#FFFFFF" opacity={0.6} transform={`rotate(${shine.tilt} ${shine.cx} ${shine.cy})`} />
                </Svg>
                <View style={styles.numberWrap}>
                  <Text style={[styles.number, count >= 10 && styles.numberWide, { textShadowColor: look.edge }]}>{`×${count}`}</Text>
                </View>
              </Animated.View>
            </View>
            <View style={styles.dots}>
              {ticks.map((tick) => (
                <View key={tick} style={styles.dot}>
                  <Animated.View
                    style={[styles.dotFill, {
                      backgroundColor: look.ray,
                      transform: [{ scale: at([tick - 15, tick + 30, tick + 110], [0.001, 1.5, 1]) }],
                    }]}
                  />
                </View>
              ))}
            </View>
            <Animated.View style={textIn(0)}><Text style={styles.title}>{look.title}</Text></Animated.View>
            <Animated.View style={textIn(1)}><Text style={styles.message}>{look.message}</Text></Animated.View>
            {bonusXp > 0 ? (
              <Animated.View style={[styles.bonusPill, textIn(2)]}>
                <Zap size={14} color="#78350F" fill="#78350F" />
                <Text style={styles.bonusPillText}>{`+${bonusXp} XP Combo!`}</Text>
              </Animated.View>
            ) : null}
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  touch: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(15, 23, 42, 0.84)' },
  stage: { alignItems: 'center', paddingHorizontal: 16 },
  burst: { width: 200, height: 212, alignItems: 'center', justifyContent: 'center' },
  rays: { position: 'absolute', left: -80, top: -74, width: 360, height: 360 },
  ring: { position: 'absolute', left: 10, top: 16, width: 180, height: 180, borderRadius: 90, borderWidth: 7 },
  spark: { position: 'absolute', left: '50%', top: '50%', borderRadius: 99 },
  emblem: { width: 190, height: 200, transformOrigin: '50% 62%' },
  numberWrap: { position: 'absolute', left: 0, right: 0, top: 78, height: 76, alignItems: 'center', justifyContent: 'center' },
  number: { color: '#FFFFFF', fontSize: 66, lineHeight: 76, fontWeight: '900', textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 0.1 },
  numberWide: { fontSize: 54 },
  dots: { flexDirection: 'row', gap: 8, marginTop: 22 },
  dot: { width: 13, height: 13, borderRadius: 7, backgroundColor: 'rgba(255, 255, 255, 0.24)' },
  dotFill: { width: 13, height: 13, borderRadius: 7 },
  title: { marginTop: 16, color: '#FFFFFF', fontSize: 26, lineHeight: 34, fontWeight: '900', textAlign: 'center' },
  message: { marginTop: 4, color: '#E2E8F0', fontSize: 15, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  bonusPill: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: '#FDE047' },
  bonusPillText: { color: '#78350F', fontWeight: '900', fontSize: 13 },
});
