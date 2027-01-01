import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';
import { Check, X } from 'lucide-react-native';
import { GiaSuTinHoc24hMascotAvatar } from './GiaSuTinHoc24hMascotAvatar';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import { DewWaterOrb } from '../giasutinhoc24h/DewWaterOrb';
import {
  buildStreakWeekDays,
  getVnTodayKey,
  markStreakCelebrationShownToday,
} from '../../utils/dewCelebrationQueue';
import { triggerMobileHaptic, type GameSound } from './useGameSounds';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

function Flame3DSvg() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const outerGradId = `dewFlameOuter_${uid}`;
  const innerGradId = `dewFlameInner_${uid}`;

  return (
    <Svg width={62} height={72} viewBox="0 0 64 76" fill="none">
      <Defs>
        <LinearGradient id={outerGradId} x1="32" y1="4" x2="32" y2="70" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FDE047" />
          <Stop offset="45%" stopColor="#FB923C" />
          <Stop offset="100%" stopColor="#EA580C" />
        </LinearGradient>
        <LinearGradient id={innerGradId} x1="32" y1="24" x2="32" y2="64" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FEF9C3" />
          <Stop offset="100%" stopColor="#FACC15" />
        </LinearGradient>
      </Defs>
      <Ellipse cx="32" cy="48" rx="22" ry="22" fill="#F97316" fillOpacity="0.22" />
      <Path
        d="M34.5 6C34.5 6 42 15.5 41.5 24.5C45.5 21 48 16.5 48 16.5C54.5 24.5 56 34 55 43C53.7 56.8 44 68 32 68C19.5 68 9.5 57.5 9.5 43.5C9.5 31 17.5 20.5 27.5 14C27.5 14 26 22 30.5 25.5C29.5 17 31.5 10.5 34.5 6Z"
        fill={`url(#${outerGradId})`}
        stroke="#FED7AA"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <Path
        d="M32 28C32 28 39 36 39 45C39 51.6 35.8 57 31.5 57C26.8 57 23.5 52 23.5 45.5C23.5 38.5 28.5 33 32 28Z"
        fill={`url(#${innerGradId})`}
      />
      <Ellipse cx="22" cy="36" rx="2.8" ry="5.5" transform="rotate(-18 22 36)" fill="#FFFFFF" fillOpacity="0.45" />
    </Svg>
  );
}

/**
 * Popup "Giữ vững chuỗi ngày!" phong cách Giọt Nước 3D (tối đa 1 lần/ngày).
 */
export function StreakCelebrationModal({
  streakDays = 1,
  week = [],
  todayKey = '',
  play,
  onContinue,
  onClose,
}: {
  streakDays?: number;
  week?: Array<{ day?: string; label?: string; played?: boolean; achieved?: boolean; today?: boolean }>;
  todayKey?: string;
  play?: (s: GameSound) => void;
  onContinue: () => void;
  onClose?: () => void;
}) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(width - 28, 290), 420);
  const safeStreakDays = Math.max(1, Number(streakDays) || 1);
  const resolvedToday = todayKey || getVnTodayKey();

  const weekDays = useMemo(
    () => buildStreakWeekDays({ week, streakDays: safeStreakDays, todayKey: resolvedToday }),
    [week, safeStreakDays, resolvedToday],
  );

  const pop = useRef(new Animated.Value(0)).current;
  const flamePulse = useRef(new Animated.Value(0)).current;
  const dayAnims = useRef(Array.from({ length: 7 }, () => new Animated.Value(0))).current;
  const [displayStreak, setDisplayStreak] = useState(safeStreakDays > 1 ? safeStreakDays - 1 : 0);

  useEffect(() => {
    void markStreakCelebrationShownToday(resolvedToday);
    play?.('streak');
    triggerMobileHaptic('celebration');

    pop.setValue(0);
    Animated.spring(pop, {
      toValue: 1,
      friction: 6.5,
      tension: 120,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    const flameLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flamePulse, {
          toValue: 1,
          duration: 720,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(flamePulse, {
          toValue: 0,
          duration: 720,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    flameLoop.start();

    dayAnims.forEach((v) => v.setValue(0));
    const staggerAnims = dayAnims.map((v, idx) => (
      Animated.spring(v, {
        toValue: 1,
        friction: 5.5,
        tension: 160,
        delay: 120 + idx * 55,
        useNativeDriver: USE_NATIVE_DRIVER,
      })
    ));
    Animated.parallel(staggerAnims).start();

    const startVal = safeStreakDays > 1 ? safeStreakDays - 1 : 0;
    const countTimer = setTimeout(() => {
      setDisplayStreak(safeStreakDays);
    }, 320);
    setDisplayStreak(startVal);

    return () => {
      flameLoop.stop();
      clearTimeout(countTimer);
    };
  }, [dayAnims, flamePulse, play, pop, resolvedToday, safeStreakDays]);

  return (
    <Animated.View
      style={[
        styles.card,
        {
          width: cardWidth,
          opacity: pop,
          transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
        },
      ]}
    >
      {/* Thanh nhấn 4px trên cùng */}
      <View pointerEvents="none" style={styles.topBar}>
        <DewGradientFill colors={['#F97316', '#22C55E']} direction="horizontal" />
      </View>

      <DewWaterOrb size={28} opacity={0.7} style={styles.orbLeft} />
      <DewWaterOrb size={22} opacity={0.6} style={styles.orbRight} />

      {onClose ? (
        <Pressable
          onPress={() => {
            play?.('tap');
            onClose();
          }}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Đóng"
        >
          <X size={16} color="#64748B" />
        </Pressable>
      ) : null}

      <Text style={styles.heading}>Giữ vững chuỗi ngày!</Text>

      <View style={styles.heroRow}>
        <Animated.View
          style={[
            styles.flameWrap,
            {
              transform: [
                { scale: flamePulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.08] }) },
                { translateY: flamePulse.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
              ],
            },
          ]}
        >
          <Flame3DSvg />
        </Animated.View>
        <GiaSuTinHoc24hMascotAvatar size={98} />
      </View>

      <Text style={styles.streakCount}>{`${displayStreak} ngày liên tiếp!`}</Text>
      <Text style={styles.subtitle}>
        Tuyệt vời! Bạn đã giữ vững thói quen tự học hôm nay.
      </Text>

      {/* Dải 7 ngày T2 -> CN */}
      <View style={styles.weekRow}>
        {weekDays.map((day, idx) => {
          const dotAnim = dayAnims[idx] || dayAnims[0];
          return (
            <Animated.View
              key={day.key}
              style={[
                styles.dayCol,
                {
                  opacity: dotAnim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
                  transform: [{ scale: dotAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }],
                },
              ]}
            >
              {day.achieved ? (
                <>
                  <View style={styles.dayCircleOn}>
                    <DewGradientFill colors={['#FDBA74', '#F97316', '#EA580C']} direction="vertical" borderRadius={999} />
                    <Check size={18} color="#FFFFFF" strokeWidth={3.2} style={{ zIndex: 1 }} />
                  </View>
                  <Text style={styles.dayLabelOn}>{day.label}</Text>
                </>
              ) : (
                <>
                  <View style={styles.dayCircleOff}>
                    <Text style={styles.dayTextOff}>{day.label}</Text>
                  </View>
                  <Text style={styles.dayLabelGhost}>{day.label}</Text>
                </>
              )}
            </Animated.View>
          );
        })}
      </View>

      <DewButton
        variant="primary"
        size="lg"
        fullWidth
        label="Tiếp tục chinh phục"
        onPress={() => {
          play?.('tap');
          onContinue();
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.22,
    shadowRadius: 30,
    elevation: 10,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    zIndex: 10,
  },
  orbLeft: {
    position: 'absolute',
    top: 46,
    left: -10,
  },
  orbRight: {
    position: 'absolute',
    bottom: 68,
    right: -8,
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  heading: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 2,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  flameWrap: {
    marginRight: -12,
    zIndex: 2,
  },
  streakCount: {
    marginTop: 6,
    fontSize: 22,
    fontWeight: '900',
    color: '#C2410C',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13.5,
    fontWeight: '500',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    width: '100%',
    marginVertical: 18,
    gap: 4,
  },
  dayCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  dayCircleOn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#FED7AA',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#F97316',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 4,
  },
  dayCircleOff: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayTextOff: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  dayLabelOn: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  dayLabelGhost: {
    fontSize: 11,
    color: 'transparent',
  },
});
