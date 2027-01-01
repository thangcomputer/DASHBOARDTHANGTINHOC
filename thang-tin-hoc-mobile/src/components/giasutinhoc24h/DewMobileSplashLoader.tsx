import { brandScale } from '../../theme/tokens';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fixedColor } from '../../theme/darkAdapt';
import { Animated, Easing, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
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
import { isFreePortalMenu } from '../../utils/freePortalHelper';
import { getLearnerCallName } from '../../utils/dewMascotVoice';
import { isMobileOverlayOpen, setMobileOverlay, subscribeMobileOverlays } from '../../utils/mobileOverlayGate';
import { getDewPremiereSeen, loadDewRecordingMode, subscribeDewRecordingQuiet } from '../../utils/dewRecordingMode';
import type { DemoUser } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
// Cả màn chào dài 3 giây: giữ 2,8 giây rồi mờ dần 0,2 giây (chạm để bỏ qua sớm).
const HOLD_MS = 2800;
const EXIT_MS = 200;
const SPLASH_MS = HOLD_MS + EXIT_MS;
const SPLASH_OVERLAY_ID = 'dew-mobile-splash';
const TRACK_WIDTH = 230;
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

type Anim = Animated.AnimatedInterpolation<number>;

/** Còn đang chờ màn chào hay không, để popup tự mở đợi màn chào xong rồi mới hiện. */
export function useDewSplashBusy(): boolean {
  const [busy, setBusy] = useState(() => isMobileOverlayOpen(SPLASH_OVERLAY_ID));
  useEffect(() => {
    const sync = () => setBusy(isMobileOverlayOpen(SPLASH_OVERLAY_ID));
    sync();
    return subscribeMobileOverlays(sync);
  }, []);
  return busy;
}

/** Hạt Nước GiaSuTinHoc24h bóng 3D; hai mắt là lớp riêng để chớp và nháy một bên. */
function DewMascotSplashSvgNative({
  size,
  blinkLeft,
  blinkRight,
  rightEyeOpacity,
  winkOpacity,
}: {
  size: number;
  blinkLeft: Anim;
  blinkRight: Anim;
  rightEyeOpacity: Anim;
  winkOpacity: Anim;
}) {
  const k = size / 160;
  const eye = (centerX: number) => ({
    position: 'absolute' as const,
    left: (centerX - 9.5) * k,
    top: 84.5 * k,
    width: 19 * k,
    height: 19 * k,
    borderRadius: 999,
    backgroundColor: '#0F172A',
  });
  const glint = { position: 'absolute' as const, borderRadius: 999, backgroundColor: fixedColor('#FFFFFF') };
  const glints = (
    <>
      <View style={[glint, { left: 3.1 * k, top: 2.6 * k, width: 6.8 * k, height: 6.8 * k }]} />
      <View style={[glint, { left: 11 * k, top: 11.3 * k, width: 3.4 * k, height: 3.4 * k }]} />
    </>
  );
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 160 160">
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

      <Animated.View pointerEvents="none" style={[eye(63), { transform: [{ scaleY: blinkLeft }] }]}>
        {glints}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[eye(97), { opacity: rightEyeOpacity, transform: [{ scaleY: blinkRight }] }]}>
        {glints}
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, opacity: winkOpacity }}>
        <Svg width={size} height={size} viewBox="0 0 160 160">
          <Path d="M87 96 Q97 85 107 96" fill="none" stroke="#0F172A" strokeWidth={4.5} strokeLinecap="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Màn chào 3 giây dành riêng cho tài khoản GiaSuTinHoc24h (màn hình < 1024px): linh vật nhảy vào,
 * chớp mắt, nháy một mắt rồi nhún vào trang. Chạm bất kỳ đâu để bỏ qua. Không ảnh hưởng Tài khoản Trung tâm.
 */
export function DewMobileSplashLoader({
  user,
  onFinish,
}: {
  user: DemoUser | null;
  onFinish?: () => void;
}) {
  const { language, t } = useLanguage();
  const { width, height } = useWindowDimensions();
  const isGiaSuTinHoc24h = Boolean(user && user.role === 'student' && isFreePortalMenu(user));
  const shouldShow = isGiaSuTinHoc24h && width < 1024;

  const [visible, setVisible] = useState(false);
  const [premiereSeen, setPremiereSeen] = useState<boolean | null>(null);
  const [recordingQuiet, setRecordingQuiet] = useState(false);
  const [doneUid, setDoneUid] = useState('');
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const timeline = useRef(new Animated.Value(0)).current;
  const leaveRef = useRef<() => void>(() => {});
  const uid = getSplashUid(user);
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
    if (!shouldShow || premiereSeen === null) return undefined;
    if (premiereSeen !== true || recordingQuiet || hasSeenSplash(user)) {
      if (premiereSeen === false) markSplashSeen(user);
      setVisible(false);
      setDoneUid(uid);
      return undefined;
    }

    markSplashSeen(user);
    setVisible(true);
    containerOpacity.setValue(1);
    containerScale.setValue(1);
    timeline.setValue(0);

    const run = Animated.timing(timeline, {
      toValue: 1,
      duration: SPLASH_MS,
      easing: Easing.linear,
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    run.start();

    let leaving = false;
    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    const leave = () => {
      if (leaving) return;
      leaving = true;
      if (exitTimer) clearTimeout(exitTimer);
      Animated.parallel([
        Animated.timing(containerOpacity, { toValue: 0, duration: EXIT_MS, easing: Easing.out(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(containerScale, { toValue: 1.05, duration: EXIT_MS, easing: Easing.out(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      ]).start(({ finished }) => {
        if (finished) {
          setVisible(false);
          setDoneUid(uid);
          finishCbRef.current?.();
        }
      });
    };
    leaveRef.current = leave;
    exitTimer = setTimeout(leave, HOLD_MS);

    return () => {
      if (exitTimer) clearTimeout(exitTimer);
      run.stop();
    };
  }, [premiereSeen, recordingQuiet, shouldShow, user?.id, containerOpacity, containerScale, timeline]);

  // Giữ cờ từ lúc còn đang quyết định, để popup không kịp mở trước màn chào.
  useEffect(() => {
    setMobileOverlay(SPLASH_OVERLAY_ID, shouldShow && doneUid !== uid);
    return () => setMobileOverlay(SPLASH_OVERLAY_ID, false);
  }, [shouldShow, doneUid, uid]);

  if (!shouldShow || !visible) return null;

  const callName = getLearnerCallName(user, language);
  const mascotSize = Math.min(210, Math.round(height * 0.28));

  // Mốc thời gian tính theo phần của 3 giây, khớp với keyframe dew-hello-* bên web.
  const at = (...points: Array<[number, number | string]>): Anim => timeline.interpolate({
    inputRange: points.map((point) => point[0]),
    outputRange: points.map((point) => point[1]) as number[],
    extrapolate: 'clamp',
  });
  const jumpY = at([0, 60], [0.11, -14], [0.17, 0], [0.7, 0], [0.78, 4], [0.84, -26], [0.9, 0], [1, 0]);
  const jumpScaleX = at([0, 0.6], [0.11, 1.06], [0.17, 1.08], [0.22, 1], [0.7, 1], [0.78, 1.08], [0.84, 0.96], [0.9, 1.06], [0.94, 1], [1, 1]);
  const jumpScaleY = at([0, 0.6], [0.11, 1.06], [0.17, 0.92], [0.22, 1], [0.7, 1], [0.78, 0.9], [0.84, 1.05], [0.9, 0.94], [0.94, 1], [1, 1]);
  const tilt = at([0, '0deg'], [0.48, '0deg'], [0.55, '-6deg'], [0.64, '-6deg'], [0.7, '0deg'], [1, '0deg']);
  const mascotOpacity = at([0, 0], [0.11, 1], [1, 1]);
  const blink = [[0, 1], [0.23, 1], [0.25, 0.08], [0.27, 1], [0.32, 1], [0.34, 0.08], [0.36, 1], [0.73, 1], [0.75, 0.08], [0.77, 1], [1, 1]] as Array<[number, number]>;
  const blinkLeft = at(...blink);
  const blinkRight = at(...blink);
  const rightEyeOpacity = at([0, 1], [0.499, 1], [0.5, 0], [0.66, 0], [0.661, 1], [1, 1]);
  const winkOpacity = at([0, 0], [0.499, 0], [0.5, 1], [0.66, 1], [0.661, 0], [1, 0]);
  const bubbleOpacity = at([0, 0], [0.09, 0], [0.17, 1], [1, 1]);
  const bubbleScale = at([0, 0.5], [0.09, 0.5], [0.17, 1.08], [0.21, 1], [1, 1]);
  const starOpacity = at([0, 0], [0.5, 0], [0.57, 1], [0.68, 0], [1, 0]);
  const starScale = at([0, 0.2], [0.5, 0.2], [0.57, 1.25], [0.68, 0.7], [1, 0.7]);
  const starRotate = at([0, '0deg'], [0.5, '0deg'], [0.57, '30deg'], [0.68, '60deg'], [1, '60deg']);
  const fillX = at([0, -220], [0.05, -220], [0.3, -150], [0.55, -70], [0.75, -20], [0.92, 0], [1, 0]);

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
        elevation: 40,
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
        opacity: containerOpacity,
        transform: [{ scale: containerScale }],
      }}
    >
      <Pressable
        onPress={() => leaveRef.current()}
        accessibilityRole="button"
        accessibilityLabel={t('Chạm để bỏ qua', 'Tap to skip')}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 60 }}
      >
        <Animated.View style={{ alignItems: 'center', opacity: bubbleOpacity, transform: [{ scale: bubbleScale }] }}>
          <View style={{ borderRadius: 18, borderWidth: 2, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', paddingHorizontal: 18, paddingVertical: 10 }}>
            <Text style={{ fontSize: 19, fontWeight: '800', color: '#0F172A', textAlign: 'center' }}>
              {t(`Chào ${callName}!`, `Hello ${callName}!`)}
            </Text>
          </View>
          <View
            style={{
              width: 14,
              height: 14,
              marginTop: -8,
              backgroundColor: '#F8FAFC',
              borderRightWidth: 2,
              borderBottomWidth: 2,
              borderColor: '#E2E8F0',
              transform: [{ rotate: '45deg' }],
            }}
          />
        </Animated.View>

        <View style={{ width: mascotSize, height: mascotSize, marginTop: 14 }}>
          <Animated.View
            style={{
              transformOrigin: '50% 92%',
              opacity: mascotOpacity,
              transform: [{ translateY: jumpY }, { rotate: tilt }, { scaleX: jumpScaleX }, { scaleY: jumpScaleY }],
            }}
          >
            <DewMascotSplashSvgNative
              size={mascotSize}
              blinkLeft={blinkLeft}
              blinkRight={blinkRight}
              rightEyeOpacity={rightEyeOpacity}
              winkOpacity={winkOpacity}
            />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={{ position: 'absolute', right: 4, top: mascotSize * 0.25, opacity: starOpacity, transform: [{ scale: starScale }, { rotate: starRotate }] }}
          >
            <Svg width={26} height={26} viewBox="0 0 24 24">
              <Path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z" fill="#FACC15" />
            </Svg>
          </Animated.View>
        </View>

        <View style={{ marginTop: 14, width: TRACK_WIDTH, height: 16, borderRadius: 999, backgroundColor: '#E2E8F0', overflow: 'hidden' }}>
          <Animated.View style={{ width: TRACK_WIDTH, height: 16, borderRadius: 999, backgroundColor: brandScale[600], transform: [{ translateX: fillX }] }}>
            <View style={{ position: 'absolute', left: 10, right: 10, top: 3, height: 4, borderRadius: 999, backgroundColor: 'rgba(255, 255, 255, 0.4)' }} />
          </Animated.View>
        </View>
        <Text style={{ marginTop: 16, fontSize: 13.5, fontWeight: '600', color: '#64748B', textAlign: 'center' }}>
          {t('Đang mở không gian học tập của bạn...', 'Opening your learning space...')}
        </Text>
        <Text style={{ marginTop: 24, maxWidth: 260, fontSize: 12, lineHeight: 19, fontWeight: '600', color: '#64748B', textAlign: 'center' }}>
          {tipText}
        </Text>

        <Text style={{ position: 'absolute', bottom: 34, fontSize: 11.5, fontWeight: '600', color: '#64748B' }}>
          {t('Chạm để bỏ qua', 'Tap to skip')}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
