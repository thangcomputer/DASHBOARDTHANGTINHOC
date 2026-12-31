import { brandScale } from '../../theme/tokens';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fixedColor } from '../../theme/darkAdapt';
import { Animated, Easing, Image, Platform, Text, useWindowDimensions, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { DewGradientFill } from './DewGradientFill';
import { peekCachedBrandAssets } from '../../services/webSettingsApi';
import { isFreePortalMenu } from '../../utils/freePortalHelper';
import { getLearnerCallName } from '../../utils/dewMascotVoice';
import { setMobileOverlay } from '../../utils/mobileOverlayGate';
import { getDewPremiereSeen, loadDewRecordingMode, subscribeDewRecordingQuiet } from '../../utils/dewRecordingMode';
import type { DemoUser } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';

const GIASUTINHOC24H_LOGO = require('../../../assets/logo.webp');

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const HOLD_MS = 400;
const EXIT_MS = 180;
const DEW_SPLASH_SEEN_KEY = 'dew_mobile_splash_seen';

const SPLASH_TIPS = [
  { vi: 'Mẹo nhanh: Nhấn Ctrl + S thường xuyên để lưu bài Word & Excel.', en: 'Quick tip: Press Ctrl + S regularly to save your Word and Excel work.' },
  { vi: 'Mẹo nhanh: Luyện đều 5 phút mỗi ngày để giữ chuỗi và nhân thưởng XP.', en: 'Quick tip: Practice for 5 minutes every day to maintain your streak and earn bonus XP.' },
  { vi: 'Mẹo nhanh: Dùng Ctrl + Z để hoàn tác ngay thao tác vừa làm.', en: 'Quick tip: Press Ctrl + Z to undo your last action.' },
  { vi: 'Mẹo nhanh: Chọn Ctrl + Shift + V để dán văn bản không dính định dạng cũ.', en: 'Quick tip: Press Ctrl + Shift + V to paste as plain text.' },
] as const;

let nativeShownUserId = '';

function getSplashUid(user: DemoUser | null): string {
  return String(user?.id || user?._id || user?.phone || user?.email || 'dewskill').trim();
}

function hasSeenSplash(user: DemoUser | null): boolean {
  const uid = getSplashUid(user);
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      return window.sessionStorage.getItem(DEW_SPLASH_SEEN_KEY) === uid;
    } catch {
      return false;
    }
  }
  return nativeShownUserId === uid;
}

function markSplashSeen(user: DemoUser | null): void {
  const uid = getSplashUid(user);
  nativeShownUserId = uid;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(DEW_SPLASH_SEEN_KEY, uid);
    } catch {
      // ignore storage errors
    }
  }
}

export function resetDewMobileSplashSession(): void {
  nativeShownUserId = '';
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.removeItem(DEW_SPLASH_SEEN_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

/**
 * SVG Hạt Nước GiaSuTinHoc24h bóng 3D (không nền trắng) với 2 mắt nháy thật (scaleY 1 -> 0.08 -> 1).
 */
function DewMascotSplashSvgNative({ blinkScaleY }: { blinkScaleY: Animated.Value }) {
  return (
    <View style={{ width: 128, height: 128, position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={128} height={128} viewBox="0 0 160 160">
        <Defs>
          <RadialGradient id="mDewBodyGrad" cx="38%" cy="28%" r="72%">
            <Stop offset="0%" stopColor="#D9F99D" />
            <Stop offset="30%" stopColor="#A3E635" />
            <Stop offset="68%" stopColor="#22C55E" />
            <Stop offset="100%" stopColor="#16A34A" />
          </RadialGradient>
          <LinearGradient id="mDewGlossGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.88} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.12} />
          </LinearGradient>
          <LinearGradient id="mDewCapTopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#4ADE80" />
            <Stop offset="55%" stopColor="#22C55E" />
            <Stop offset="100%" stopColor="#15803D" />
          </LinearGradient>
          <LinearGradient id="mDewCapBaseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#16A34A" />
            <Stop offset="45%" stopColor="#22C55E" />
            <Stop offset="100%" stopColor="#15803D" />
          </LinearGradient>
          <LinearGradient id="mDewArmGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#84CC16" />
            <Stop offset="100%" stopColor="#16A34A" />
          </LinearGradient>
          <LinearGradient id="mDewFootGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#15803D" />
            <Stop offset="100%" stopColor="#166534" />
          </LinearGradient>
          <LinearGradient id="mDewTasselGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FDE047" />
            <Stop offset="100%" stopColor="#D97706" />
          </LinearGradient>
        </Defs>

        <Ellipse cx={80} cy={148} rx={34} ry={7} fill="#16A34A" opacity={0.16} />
        <Ellipse cx={66} cy={140} rx={10} ry={6} fill="url(#mDewFootGrad)" />
        <Ellipse cx={94} cy={140} rx={10} ry={6} fill="url(#mDewFootGrad)" />

        <Path d="M35 96 C25 102 25 117 34 120 C40 122 44 114 43 104 Z" fill="url(#mDewArmGrad)" />
        <Path d="M125 96 C135 102 135 117 126 120 C120 122 116 114 117 104 Z" fill="url(#mDewArmGrad)" />

        <Path
          d="M80 34 C96 42 126 78 126 105 C126 129 106 142 80 142 C54 142 34 129 34 105 C34 78 64 42 80 34 Z"
          fill="url(#mDewBodyGrad)"
        />
        <Path
          d="M46 118 C54 134 106 134 114 118 C105 130 55 130 46 118 Z"
          fill="#BBF7D0"
          opacity={0.45}
        />
        <Path
          d="M68 48 C54 62 43 84 44 102 C44.5 107 51 106 52 100 C53 84 62 65 73 53 C76 49 71 45 68 48 Z"
          fill="url(#mDewGlossGrad)"
        />
        <Ellipse cx={48} cy={112} rx={3.2} ry={4.5} fill="#FFFFFF" opacity={0.58} />

        {/* Mũ tốt nghiệp xanh ngọc + tua vàng */}
        <Path d="M57 37 C57 32 103 32 103 37 L101 51 C91 46 69 46 59 51 Z" fill="url(#mDewCapBaseGrad)" />
        <Polygon
          points="80,14 124,30 80,43 36,30"
          fill="url(#mDewCapTopGrad)"
          stroke="#15803D"
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
        <Polygon points="80,17 112,29 80,38 48,29" fill="#FFFFFF" opacity={0.16} />
        <Ellipse cx={80} cy={28} rx={4.5} ry={2.6} fill="#FBBF24" />
        <Path d="M80 28 Q106 27 110 38 L110 53" fill="none" stroke="#F59E0B" strokeWidth={3} strokeLinecap="round" />
        <Circle cx={110} cy={54} r={3.2} fill="#FBBF24" />
        <Path d="M107 56 L113 56 L115 68 Q110 70 105 68 Z" fill="url(#mDewTasselGrad)" />

        {/* Má hồng */}
        <Ellipse cx={52} cy={107} rx={8.5} ry={5} fill="#FB7185" opacity={0.42} />
        <Ellipse cx={108} cy={107} rx={8.5} ry={5} fill="#FB7185" opacity={0.42} />

        {/* Miệng cười chữ D tươi tắn */}
        <Path d="M71 102 Q80 105 89 102 C89 112 85 116 80 116 C75 116 71 112 71 102 Z" fill="#451A03" />
        <Path d="M74.5 110.5 Q80 107.5 85.5 110.5 C84.5 114.5 75.5 114.5 74.5 110.5 Z" fill="#FB7185" />
      </Svg>

      {/* 2 mắt đen tròn có đốm sáng trắng nháy thật 2 nhịp (scaleY 1 -> 0.08 -> 1) */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 42.8,
          top: 67.6,
          width: 15.2,
          height: 15.2,
          borderRadius: 999,
          backgroundColor: '#0F172A',
          transform: [{ scaleY: blinkScaleY }],
        }}
      >
        <View style={{ position: 'absolute', left: 3.1, top: 2.8, width: 5.4, height: 5.4, borderRadius: 999, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', right: 2.5, bottom: 2.5, width: 2.7, height: 2.7, borderRadius: 999, backgroundColor: '#FFFFFF', opacity: 0.9 }} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 70,
          top: 67.6,
          width: 15.2,
          height: 15.2,
          borderRadius: 999,
          backgroundColor: '#0F172A',
          transform: [{ scaleY: blinkScaleY }],
        }}
      >
        <View style={{ position: 'absolute', left: 3.1, top: 2.8, width: 5.4, height: 5.4, borderRadius: 999, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', right: 2.5, bottom: 2.5, width: 2.7, height: 2.7, borderRadius: 999, backgroundColor: '#FFFFFF', opacity: 0.9 }} />
      </Animated.View>
    </View>
  );
}

/**
 * Màn hình chờ khởi động chuẩn Duolingo dành riêng cho Mobile App (< 1024px) tài khoản GiaSuTinHoc24h.
 * Hạt Nước SVG bóng 3D nháy mắt thật + nảy nhẹ + gợn sóng nước + thanh tiến độ mảnh 0% -> 100%,
 * phóng nhẹ & mờ tan 300ms sau 1200ms để lộ Trang Tổng quan. Không ảnh hưởng Tài khoản Trung tâm.
 */
export function DewMobileSplashLoader({
  user,
  onFinish,
}: {
  user: DemoUser | null;
  onFinish?: () => void;
}) {
  const { language, t } = useLanguage();
  const { width } = useWindowDimensions();
  const isGiaSuTinHoc24h = Boolean(user && user.role === 'student' && isFreePortalMenu(user));
  const shouldShow = isGiaSuTinHoc24h && width < 1024;

  const [visible, setVisible] = useState(false);
  const [premiereSeen, setPremiereSeen] = useState<boolean | null>(null);
  const [recordingQuiet, setRecordingQuiet] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const cachedRemoteLogo = peekCachedBrandAssets()?.dewskillMobileLogoUrl || '';
  const logoSource = cachedRemoteLogo && !logoFailed ? { uri: cachedRemoteLogo } : GIASUTINHOC24H_LOGO;
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const bounceAnim = useRef(new Animated.Value(0)).current;
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const blinkScaleY = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const sparkleAnim = useRef(new Animated.Value(0)).current;
  const finishCbRef = useRef(onFinish);
  finishCbRef.current = onFinish;
  const tipText = useMemo(
    () => {
      const tip = SPLASH_TIPS[new Date().getMinutes() % SPLASH_TIPS.length];
      return t(tip.vi, tip.en);
    },
    [t],
  );

  useEffect(() => {
    let alive = true;
    loadDewRecordingMode().then((on) => { if (alive) setRecordingQuiet(on); }).catch(() => undefined);
    const unsubscribe = subscribeDewRecordingQuiet((on) => { if (alive) setRecordingQuiet(on); });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    getDewPremiereSeen().then((seen) => {
      if (alive) setPremiereSeen(seen);
    }).catch(() => {
      if (alive) setPremiereSeen(true);
    });
    return () => { alive = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!shouldShow || premiereSeen !== true || recordingQuiet || hasSeenSplash(user)) {
      if (shouldShow && premiereSeen === false) markSplashSeen(user);
      setVisible(false);
      return undefined;
    }

    markSplashSeen(user);
    setVisible(true);
    containerOpacity.setValue(1);
    containerScale.setValue(1);
    bounceAnim.setValue(0);
    ripple1.setValue(0);
    ripple2.setValue(0);
    blinkScaleY.setValue(1);
    progressAnim.setValue(0);
    contentAnim.setValue(0);
    shimmerAnim.setValue(0);
    sparkleAnim.setValue(0);

    // Thanh tiến độ mảnh chạy 0% -> 100% trong 1.1s
    const progressRun = Animated.timing(progressAnim, {
      toValue: 1,
      duration: 1100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    progressRun.start();

    // Phần chữ & mẹo học trượt nhẹ lên
    const contentRun = Animated.timing(contentAnim, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    contentRun.start();

    // Vệt sáng shimmer lướt ngang thanh tiến độ
    const shimmerLoop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );
    shimmerLoop.start();

    // Sao lấp lánh nhẹ quanh huy hiệu mascot
    const sparkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkleAnim, {
          toValue: 1,
          duration: 550,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(sparkleAnim, {
          toValue: 0,
          duration: 550,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    sparkleLoop.start();

    // Hạt nước nảy nhẹ kiểu Duolingo (1.4s loop)
    const bounceLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceAnim, { toValue: 1, duration: 630, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(bounceAnim, { toValue: 2, duration: 280, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(bounceAnim, { toValue: 0, duration: 490, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    bounceLoop.start();

    // Vòng sóng nước lan tỏa (1.5s loop)
    const ripple1Loop = Animated.loop(
      Animated.timing(ripple1, { toValue: 1, duration: 1500, easing: Easing.out(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
    );
    ripple1Loop.start();

    let ripple2Loop: Animated.CompositeAnimation | null = null;
    const ripple2Timer = setTimeout(() => {
      ripple2Loop = Animated.loop(
        Animated.timing(ripple2, { toValue: 1, duration: 1500, easing: Easing.out(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      );
      ripple2Loop.start();
    }, 650);

    // Chớp mắt thật 2 nhịp rõ rệt (scaleY 1 -> 0.08 -> 1)
    const blinkLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(350),
        Animated.timing(blinkScaleY, { toValue: 0.08, duration: 85, easing: Easing.ease, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(blinkScaleY, { toValue: 1, duration: 90, easing: Easing.ease, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.delay(540),
        Animated.timing(blinkScaleY, { toValue: 0.08, duration: 85, easing: Easing.ease, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(blinkScaleY, { toValue: 1, duration: 90, easing: Easing.ease, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.delay(960),
      ]),
    );
    blinkLoop.start();

    // Sau 1200ms: phóng nhẹ scale 1.05 + mờ tan trong 300ms rồi unmount
    const exitTimer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(containerOpacity, { toValue: 0, duration: EXIT_MS, easing: Easing.out(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(containerScale, { toValue: 1.05, duration: EXIT_MS, easing: Easing.out(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      ]).start(({ finished }) => {
        if (finished) {
          setVisible(false);
          finishCbRef.current?.();
        }
      });
    }, HOLD_MS);

    return () => {
      clearTimeout(ripple2Timer);
      clearTimeout(exitTimer);
      progressRun.stop();
      contentRun.stop();
      shimmerLoop.stop();
      sparkleLoop.stop();
      bounceLoop.stop();
      ripple1Loop.stop();
      ripple2Loop?.stop();
      blinkLoop.stop();
    };
  }, [premiereSeen, recordingQuiet, shouldShow, user?.id, blinkScaleY, bounceAnim, containerOpacity, containerScale, contentAnim, progressAnim, ripple1, ripple2, shimmerAnim, sparkleAnim]);

  useEffect(() => {
    setMobileOverlay('dew-mobile-splash', Boolean(shouldShow && visible));
    return () => setMobileOverlay('dew-mobile-splash', false);
  }, [shouldShow, visible]);

  if (!shouldShow || !visible) return null;

  const callName = getLearnerCallName(user, language);

  const bounceY = bounceAnim.interpolate({ inputRange: [0, 1, 2], outputRange: [0, -7, 0] });
  const bounceScaleX = bounceAnim.interpolate({ inputRange: [0, 1, 2], outputRange: [1, 1.03, 0.98] });
  const bounceScaleY = bounceAnim.interpolate({ inputRange: [0, 1, 2], outputRange: [1, 0.98, 1.02] });

  const ripple1Scale = ripple1.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.48] });
  const ripple1Opacity = ripple1.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });
  const ripple2Scale = ripple2.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.48] });
  const ripple2Opacity = ripple2.interpolate({ inputRange: [0, 1], outputRange: [0.36, 0] });

  const contentTranslateY = contentAnim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  const shimmerTranslateX = shimmerAnim.interpolate({ inputRange: [0, 1], outputRange: [-60, 220] });
  const sparkleScale = sparkleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.15] });
  const sparkleOpacity = sparkleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  const sparkleAltScale = sparkleAnim.interpolate({ inputRange: [0, 1], outputRange: [1.12, 0.72] });
  const sparkleAltOpacity = sparkleAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] });

  const progressWidth = progressAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Animated.View
      pointerEvents="auto"
      accessibilityLabel="Đang mở ứng dụng GiaSuTinHoc24h"
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 9990,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 56,
        paddingBottom: 42,
        paddingHorizontal: 24,
        backgroundColor: '#F8FAFC',
        overflow: 'hidden',
        opacity: containerOpacity,
        transform: [{ scale: containerScale }],
      }}
    >
      <DewGradientFill colors={['#F8FAFC', '#F8FAFC', '#FFFFFF']} direction="vertical" />

      {/* Các vầng sáng trang trí dịu nền */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -70,
          left: -70,
          width: 240,
          height: 240,
          borderRadius: 120,
          backgroundColor: 'rgba(148, 163, 184, 0.08)',
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 90,
          right: -90,
          width: 220,
          height: 220,
          borderRadius: 110,
          backgroundColor: 'rgba(148, 163, 184, 0.07)',
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '36%',
          width: 280,
          height: 280,
          borderRadius: 140,
          backgroundColor: 'rgba(226, 232, 240, 0.25)',
        }}
      />

      {/* Phần trên: Nhãn thương hiệu gọn gàng */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 13,
          paddingVertical: 5,
          borderRadius: 999,
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          borderWidth: 1,
          borderColor: '#E2E8F0',
          zIndex: 2,
          shadowColor: '#0F172A',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: brandScale[600] }} />
        <Text
          style={{
            fontSize: 10.5,
            fontWeight: '800',
            letterSpacing: 1.3,
            color: '#0F172A',
          }}
        >
          GIASUTINHOC24H
        </Text>
      </View>

      {/* Phần giữa: Huy hiệu Mascot 3D + sóng nước + lời chào + thanh tiến độ shimmer + mẹo học */}
      <View style={{ alignItems: 'center', width: '100%', zIndex: 2 }}>
        <View style={{ width: 184, height: 184, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: 152,
              height: 152,
              borderRadius: 76,
              borderWidth: 2,
              borderColor: 'rgba(198, 40, 40, 0.16)',
              opacity: ripple1Opacity,
              transform: [{ scale: ripple1Scale }],
            }}
          />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: 152,
              height: 152,
              borderRadius: 76,
              borderWidth: 2,
              borderColor: 'rgba(198, 40, 40, 0.10)',
              opacity: ripple2Opacity,
              transform: [{ scale: ripple2Scale }],
            }}
          />

          {/* Huy hiệu kính trắng nổi bật nâng đỡ Mascot */}
          <View
            style={{
              width: 148,
              height: 148,
              borderRadius: 74,
              backgroundColor: '#FFFFFF',
              borderWidth: 2,
              borderColor: '#FEE2E2',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: brandScale[600],
              shadowOffset: { width: 0, height: 12 },
              shadowOpacity: 0.08,
              shadowRadius: 24,
              elevation: 10,
            }}
          >
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: 132,
                height: 132,
                borderRadius: 66,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: '#FECACA',
              }}
            />
            <Animated.View
              style={{
                zIndex: 2,
                transform: [
                  { translateY: bounceY },
                  { scaleX: bounceScaleX },
                  { scaleY: bounceScaleY },
                ],
              }}
            >
              <DewMascotSplashSvgNative blinkScaleY={blinkScaleY} />
            </Animated.View>
          </View>

          {/* 3 ngôi sao lấp lánh quanh viền huy hiệu */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 18,
              right: 14,
              opacity: sparkleOpacity,
              transform: [{ scale: sparkleScale }],
            }}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#FACC15" />
            </Svg>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 30,
              left: 10,
              opacity: sparkleAltOpacity,
              transform: [{ scale: sparkleAltScale }],
            }}
          >
            <Svg width={13} height={13} viewBox="0 0 24 24">
              <Path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#F87171" />
            </Svg>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: 20,
              right: 18,
              opacity: sparkleAltOpacity,
              transform: [{ scale: sparkleAltScale }],
            }}
          >
            <Svg width={12} height={12} viewBox="0 0 24 24">
              <Path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#F59E0B" />
            </Svg>
          </Animated.View>
        </View>

        <Animated.View
          style={{
            alignItems: 'center',
            width: '100%',
            opacity: contentAnim,
            transform: [{ translateY: contentTranslateY }],
          }}
        >
          <Text
            style={{
              marginTop: 20,
              fontSize: 23,
              fontWeight: '900',
              color: '#0F172A',
              letterSpacing: -0.4,
              textAlign: 'center',
            }}
          >
            {t(`Chào ${callName}!`, `Hello ${callName}!`)}
          </Text>
          <Text
            style={{
              marginTop: 5,
              fontSize: 13.5,
              fontWeight: '600',
              color: '#64748B',
              textAlign: 'center',
            }}
          >
            {t('Đang mở không gian học tập của bạn...', 'Opening your learning space...')}
          </Text>

          {/* Thanh tiến độ gradient có vệt sáng shimmer lướt mượt */}
          <View
            style={{
              marginTop: 20,
              width: 220,
              height: 8,
              borderRadius: 999,
              backgroundColor: '#FEE2E2',
              borderWidth: 1,
              borderColor: '#FECACA',
              overflow: 'hidden',
            }}
          >
            <Animated.View
              style={{
                height: '100%',
                width: progressWidth,
                borderRadius: 999,
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              <DewGradientFill colors={[brandScale[600], '#EF4444', brandScale[700]]} direction="horizontal" borderRadius={999} />
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  width: 56,
                  backgroundColor: 'rgba(255, 255, 255, 0.48)',
                  transform: [{ translateX: shimmerTranslateX }, { skewX: '-20deg' }],
                }}
              />
            </Animated.View>
          </View>

          {/* Thẻ mẹo học nhỏ giúp thời gian chờ hữu ích hơn */}
          <View
            style={{
              marginTop: 20,
              maxWidth: 310,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 16,
              backgroundColor: 'rgba(255, 255, 255, 0.9)',
              borderWidth: 1,
              borderColor: '#E2E8F0',
              shadowColor: '#0F172A',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.05,
              shadowRadius: 10,
              elevation: 2,
            }}
          >
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: '#FEF2F2',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={14} color={brandScale[600]} strokeWidth={2} />
            </View>
            <Text style={{ flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600', color: '#475569' }}>
              {tipText}
            </Text>
          </View>
        </Animated.View>
      </View>

      {/* Phần đáy: Capsule trắng liền mạch che hoàn toàn viền nền ảnh logo */}
      <View style={{ alignItems: 'center', zIndex: 2 }}>
        <View
          style={{
            backgroundColor: fixedColor('#FFFFFF'),
            borderRadius: 999,
            paddingHorizontal: 18,
            paddingVertical: 8,
            borderWidth: 1,
            borderColor: '#E2E8F0',
            shadowColor: '#0F172A',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.06,
            shadowRadius: 12,
            elevation: 3,
          }}
        >
          <Image
            source={logoSource}
            style={{ width: 138, height: 34 }}
            resizeMode="contain"
            accessibilityLabel="Logo GiaSuTinHoc24h"
            onError={() => setLogoFailed(true)}
          />
        </View>
        <Text style={{ marginTop: 8, fontSize: 12, fontWeight: '600', color: '#64748B', letterSpacing: 0.2 }}>
          {t('Học Tin học thông minh mỗi ngày', 'Learn computer skills the smart way, every day.')}
        </Text>
      </View>
    </Animated.View>
  );
}
