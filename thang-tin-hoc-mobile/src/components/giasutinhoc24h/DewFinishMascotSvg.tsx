import React, { useEffect, useId, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const TEAR_DROPS = [
  // 3 giọt nước mắt rơi lệch pha bên mắt trái
  { id: 'l1', cx: 46, cy: 84, rot: 22, scale: 1.0, delayMs: 0 },
  { id: 'l2', cx: 36, cy: 90, rot: 30, scale: 0.85, delayMs: 380 },
  { id: 'l3', cx: 52, cy: 92, rot: 14, scale: 0.78, delayMs: 760 },
  // 3 giọt nước mắt rơi lệch pha bên mắt phải
  { id: 'r1', cx: 114, cy: 84, rot: -22, scale: 1.0, delayMs: 190 },
  { id: 'r2', cx: 124, cy: 90, rot: -30, scale: 0.85, delayMs: 570 },
  { id: 'r3', cx: 108, cy: 92, rot: -14, scale: 0.78, delayMs: 950 },
] as const;

interface DewFinishMascotSvgProps {
  passed?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

function AnimatedTearDrop({
  cx,
  cy,
  rot,
  dropScale,
  delayMs,
  scale,
  gradId,
}: {
  cx: number;
  cy: number;
  rot: number;
  dropScale: number;
  delayMs: number;
  scale: number;
  gradId: string;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    const startLoop = () => {
      progress.setValue(0);
      loop = Animated.loop(
        Animated.timing(progress, {
          toValue: 1,
          duration: 1150,
          easing: Easing.bezier(0.4, 0, 0.8, 1),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      );
      loop.start();
    };

    const timer = delayMs > 0 ? setTimeout(startLoop, delayMs) : null;
    if (delayMs === 0) {
      startLoop();
    }

    return () => {
      if (timer) clearTimeout(timer);
      loop?.stop();
    };
  }, [delayMs, progress]);

  const boxW = 14 * scale;
  const boxH = 20 * scale;
  const translateY = progress.interpolate({
    inputRange: [0, 0.2, 0.85, 1],
    outputRange: [0, 6 * scale, 34 * scale, 42 * scale],
  });
  const animScale = progress.interpolate({
    inputRange: [0, 0.2, 0.85, 1],
    outputRange: [0.6 * dropScale, 1.0 * dropScale, 0.95 * dropScale, 0.5 * dropScale],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.2, 0.85, 1],
    outputRange: [0, 0.95, 0.85, 0],
  });

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: cx * scale - boxW / 2,
        top: cy * scale - boxH / 2,
        width: boxW,
        height: boxH,
        transform: [{ rotate: `${rot}deg` }],
      }}
    >
      <Animated.View
        style={{
          width: boxW,
          height: boxH,
          opacity,
          transform: [{ translateY }, { scale: animScale }],
        }}
      >
        <Svg width={boxW} height={boxH} viewBox="-7 -10 14 20">
          <Defs>
            <LinearGradient id={gradId} x1="50%" y1="0%" x2="50%" y2="100%">
              <Stop offset="0%" stopColor="#E0F2FE" />
              <Stop offset="45%" stopColor="#38BDF8" />
              <Stop offset="100%" stopColor="#0284C7" />
            </LinearGradient>
          </Defs>
          <Path
            d="M0 -8C0 -8 5.2 -0.5 5.2 3.2C5.2 6.1 2.9 8.4 0 8.4C-2.9 8.4 -5.2 6.1 -5.2 3.2C-5.2 -0.5 0 -8 0 -8Z"
            fill={`url(#${gradId})`}
            stroke="#BAE6FD"
            strokeWidth={0.9}
          />
          <Circle cx={-1.6} cy={1.8} r={1.35} fill="#FFFFFF" opacity={0.85} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Mascot Hạt Nước GiaSuTinHoc24h thuần react-native-svg + Animated 60fps (KHÔNG GIF)
 * dành riêng cho màn Tổng kết tài khoản GiaSuTinHoc24h trên Mobile App:
 * - passed === false: đội mũ cử nhân, mắt rưng rưng + 6 giọt nước mắt rơi lệch pha như mưa, thân cúi buồn nhẹ.
 * - passed === true: vẫy tay ăn mừng, nhún vui 60fps + nháy mắt tinh nghịch + hoa giấy bay nhẹ.
 */
export function DewFinishMascotSvg({ passed = true, size = 116, style }: DewFinishMascotSvgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const scale = size / 160;
  const height = Math.round(156 * scale);

  const sadSway = useRef(new Animated.Value(0)).current;
  const happyBounce = useRef(new Animated.Value(0)).current;
  const winkEye = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!passed) {
      sadSway.setValue(0);
      const swayLoop = Animated.loop(
        Animated.timing(sadSway, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      );
      swayLoop.start();
      return () => swayLoop.stop();
    }

    happyBounce.setValue(0);
    winkEye.setValue(0);
    const bounceLoop = Animated.loop(
      Animated.timing(happyBounce, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );
    const winkLoop = Animated.loop(
      Animated.timing(winkEye, {
        toValue: 1,
        duration: 2400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );
    bounceLoop.start();
    winkLoop.start();
    return () => {
      bounceLoop.stop();
      winkLoop.stop();
    };
  }, [passed, sadSway, happyBounce, winkEye]);

  const bodyGradId = `dewBody_${uid}`;
  const shineGradId = `dewShine_${uid}`;
  const capGradId = `dewCap_${uid}`;
  const armGradId = `dewArm_${uid}`;
  const shadowGradId = `dewShadow_${uid}`;

  if (!passed) {
    const bodyTranslateY = sadSway.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0, 2 * scale, 0],
    });
    const bodyRotate = sadSway.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: ['0deg', '-1.8deg', '0deg'],
    });

    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel="Hạt Nước GiaSuTinHoc24h buồn rớt nước mắt khi chưa đạt yêu cầu"
        style={[styles.wrap, { width: size, height }, style]}
      >
        {/* Bóng mềm dưới chân */}
        <Svg width={size} height={height} viewBox="0 0 160 156" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#0F172A" stopOpacity={0.16} />
              <Stop offset="100%" stopColor="#0F172A" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={80} cy={144} rx={34} ry={7} fill={`url(#${shadowGradId})`} />
        </Svg>

        {/* Thân Hạt Nước cúi buồn rung nhẹ 60fps */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transform: [{ translateY: bodyTranslateY }, { rotate: bodyRotate }] },
          ]}
        >
          <Svg width={size} height={height} viewBox="0 0 160 156">
            <Defs>
              <RadialGradient id={bodyGradId} cx="38%" cy="30%" r="68%">
                <Stop offset="0%" stopColor="#D9F99D" />
                <Stop offset="46%" stopColor="#65D62F" />
                <Stop offset="86%" stopColor="#22A83B" />
                <Stop offset="100%" stopColor="#15803D" />
              </RadialGradient>
              <LinearGradient id={shineGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.82} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
              </LinearGradient>
              <LinearGradient id={capGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#4ADE80" />
                <Stop offset="55%" stopColor="#16A34A" />
                <Stop offset="100%" stopColor="#14532D" />
              </LinearGradient>
            </Defs>

            {/* Chân giọt nước */}
            <Ellipse cx={66} cy={133} rx={9} ry={6.5} fill="#15803D" />
            <Ellipse cx={94} cy={133} rx={9} ry={6.5} fill="#15803D" />
            <Ellipse cx={64} cy={131.5} rx={4.5} ry={2.5} fill="#4ADE80" opacity={0.45} />
            <Ellipse cx={92} cy={131.5} rx={4.5} ry={2.5} fill="#4ADE80" opacity={0.45} />

            {/* Tay xuôi buồn hai bên */}
            <Path
              d="M44 97C36 104 35 113 40 117C44 120 49 115 51 108"
              fill="#22A83B"
              stroke="#15803D"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
            <Path
              d="M116 97C124 104 125 113 120 117C116 120 111 115 109 108"
              fill="#22A83B"
              stroke="#15803D"
              strokeWidth={1.5}
              strokeLinecap="round"
            />

            {/* Thân giọt nước 3D */}
            <Path
              d="M80 28C80 28 122 69 122 99C122 121.6 103.2 136 80 136C56.8 136 38 121.6 38 99C38 69 80 28 80 28Z"
              fill={`url(#${bodyGradId})`}
              stroke="#16A34A"
              strokeWidth={1.6}
            />

            {/* Mảng phản sáng kính bóng */}
            <Ellipse
              cx={62}
              cy={72}
              rx={12}
              ry={22}
              rotation={24}
              originX={62}
              originY={72}
              fill={`url(#${shineGradId})`}
            />
            <Circle cx={52} cy={94} r={3.2} fill="#FFFFFF" opacity={0.55} />

            {/* Mũ cử nhân xanh lá + tua vàng */}
            <G>
              <Path d="M58 43C65 48 95 48 102 43L99 54C92 58 68 58 61 54Z" fill="#14532D" />
              <Polygon
                points="80,18 117,33 80,47 43,33"
                fill={`url(#${capGradId})`}
                stroke="#14532D"
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
              <Circle cx={80} cy={32.5} r={3} fill="#FACC15" />
              <Path d="M80 32.5C94 34 103 39 105 49" stroke="#F59E0B" strokeWidth={2.2} strokeLinecap="round" fill="none" />
              <Ellipse cx={105.5} cy={52.5} rx={3.2} ry={5.5} fill="#FACC15" stroke="#D97706" strokeWidth={1} />
            </G>

            {/* Lông mày buồn xếch lên ở giữa */}
            <Path d="M56 76C61 73 66 72 70 73.5" stroke="#14532D" strokeWidth={2.6} strokeLinecap="round" fill="none" />
            <Path d="M104 76C99 73 94 72 90 73.5" stroke="#14532D" strokeWidth={2.6} strokeLinecap="round" fill="none" />

            {/* Má hồng dịu */}
            <Ellipse cx={52} cy={96} rx={6.5} ry={4} fill="#FB7185" opacity={0.34} />
            <Ellipse cx={108} cy={96} rx={6.5} ry={4} fill="#FB7185" opacity={0.34} />

            {/* Đôi mắt long lanh ngấn nước */}
            <G>
              <Ellipse cx={64} cy={86} rx={8.2} ry={9} fill="#0F172A" />
              <Circle cx={61.5} cy={82.5} r={3} fill="#FFFFFF" />
              <Circle cx={67.2} cy={87} r={1.4} fill="#FFFFFF" opacity={0.85} />
              <Path d="M57.5 91C60.5 94 67.5 94 70.5 91" stroke="#7DD3FC" strokeWidth={2.2} strokeLinecap="round" fill="none" />

              <Ellipse cx={96} cy={86} rx={8.2} ry={9} fill="#0F172A" />
              <Circle cx={93.5} cy={82.5} r={3} fill="#FFFFFF" />
              <Circle cx={99.2} cy={87} r={1.4} fill="#FFFFFF" opacity={0.85} />
              <Path d="M89.5 91C92.5 94 99.5 94 102.5 91" stroke="#7DD3FC" strokeWidth={2.2} strokeLinecap="round" fill="none" />
            </G>

            {/* Miệng mếu buồn */}
            <Path
              d="M73 105C76.2 100.8 83.8 100.8 87 105"
              stroke="#14532D"
              strokeWidth={2.8}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>

        {/* 6 giọt nước mắt pha lê rơi lệch pha như mưa (60fps) */}
        {TEAR_DROPS.map((drop) => (
          <AnimatedTearDrop
            key={drop.id}
            cx={drop.cx}
            cy={drop.cy}
            rot={drop.rot}
            dropScale={drop.scale}
            delayMs={drop.delayMs}
            scale={scale}
            gradId={`dewTear_${uid}_${drop.id}`}
          />
        ))}
      </View>
    );
  }

  const bounceTranslateY = happyBounce.interpolate({
    inputRange: [0, 0.45, 0.7, 1],
    outputRange: [0, -7 * scale, 1 * scale, 0],
  });
  const bounceScaleX = happyBounce.interpolate({
    inputRange: [0, 0.45, 0.7, 1],
    outputRange: [1, 1.03, 0.99, 1],
  });
  const bounceScaleY = happyBounce.interpolate({
    inputRange: [0, 0.45, 0.7, 1],
    outputRange: [1, 0.98, 1.02, 1],
  });
  const winkScaleY = winkEye.interpolate({
    inputRange: [0, 0.22, 0.28, 0.34, 0.72, 0.77, 0.82, 1],
    outputRange: [1, 1, 0.1, 1, 1, 0.1, 1, 1],
  });

  const rightEyeBoxSize = 20 * scale;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Hạt Nước GiaSuTinHoc24h tươi cười nháy mắt ăn mừng khi vượt qua"
      style={[styles.wrap, { width: size, height }, style]}
    >
      {/* Bóng mềm + hoa giấy lấp lánh */}
      <Svg width={size} height={height} viewBox="0 0 160 156" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#15803D" stopOpacity={0.18} />
            <Stop offset="100%" stopColor="#15803D" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={80} cy={144} rx={34} ry={7} fill={`url(#${shadowGradId})`} />
        <G opacity={0.92}>
          <Path d="M22 52L27 46L30 53Z" fill="#FACC15" />
          <Rect x={128} y={46} width={8} height={4.5} rx={2} rotation={-24} originX={128} originY={46} fill="#4ADE80" />
          <Rect x={133} y={76} width={7} height={4} rx={2} rotation={28} originX={133} originY={76} fill="#FB7185" />
          <Rect x={20} y={78} width={7} height={4} rx={2} rotation={-30} originX={20} originY={78} fill="#38BDF8" />
          <Circle cx={32} cy={36} r={2.8} fill="#86EFAC" />
          <Circle cx={126} cy={34} r={3} fill="#FDE047" />
          <Circle cx={138} cy={60} r={2.2} fill="#4ADE80" />
        </G>
      </Svg>

      {/* Thân Hạt Nước nhún vui 60fps + mắt phải nháy tinh nghịch */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              { translateY: bounceTranslateY },
              { scaleX: bounceScaleX },
              { scaleY: bounceScaleY },
            ],
          },
        ]}
      >
        <Svg width={size} height={height} viewBox="0 0 160 156">
          <Defs>
            <RadialGradient id={bodyGradId} cx="38%" cy="28%" r="70%">
              <Stop offset="0%" stopColor="#ECFCCB" />
              <Stop offset="44%" stopColor="#65E02A" />
              <Stop offset="84%" stopColor="#22C55E" />
              <Stop offset="100%" stopColor="#15803D" />
            </RadialGradient>
            <LinearGradient id={shineGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.88} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={armGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#84CC16" />
              <Stop offset="100%" stopColor="#16A34A" />
            </LinearGradient>
          </Defs>

          {/* Chân giọt nước */}
          <Ellipse cx={66} cy={133} rx={9} ry={6.5} fill="#15803D" />
          <Ellipse cx={94} cy={133} rx={9} ry={6.5} fill="#15803D" />
          <Ellipse cx={64} cy={131.5} rx={4.5} ry={2.5} fill="#86EFAC" opacity={0.5} />
          <Ellipse cx={92} cy={131.5} rx={4.5} ry={2.5} fill="#86EFAC" opacity={0.5} />

          {/* Hai tay giơ lên ăn mừng */}
          <Path
            d="M44 96C32 90 25 81 28 74C31 69 38 72 44 80L49 88Z"
            fill={`url(#${armGradId})`}
            stroke="#15803D"
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
          <Path
            d="M116 96C128 90 135 81 132 74C129 69 122 72 116 80L111 88Z"
            fill={`url(#${armGradId})`}
            stroke="#15803D"
            strokeWidth={1.4}
            strokeLinejoin="round"
          />

          {/* Thân giọt nước 3D */}
          <Path
            d="M80 22C80 22 123 66 123 98C123 121.4 103.8 136 80 136C56.2 136 37 121.4 37 98C37 66 80 22 80 22Z"
            fill={`url(#${bodyGradId})`}
            stroke="#16A34A"
            strokeWidth={1.6}
          />

          {/* Ánh bóng giọt nước trong veo */}
          <Ellipse
            cx={62}
            cy={68}
            rx={12.5}
            ry={23}
            rotation={24}
            originX={62}
            originY={68}
            fill={`url(#${shineGradId})`}
          />
          <Circle cx={51} cy={92} r={3.4} fill="#FFFFFF" opacity={0.62} />

          {/* Má hồng tươi tắn */}
          <Ellipse cx={52} cy={97} rx={7.2} ry={4.4} fill="#FB7185" opacity={0.48} />
          <Ellipse cx={108} cy={97} rx={7.2} ry={4.4} fill="#FB7185" opacity={0.48} />

          {/* Mắt trái mở tròn long lanh */}
          <G>
            <Ellipse cx={64} cy={86} rx={8.2} ry={9} fill="#0F172A" />
            <Circle cx={61.5} cy={82.5} r={3.2} fill="#FFFFFF" />
            <Circle cx={67.2} cy={88} r={1.5} fill="#FFFFFF" opacity={0.9} />
          </G>

          {/* Miệng cười tươi rạng rỡ */}
          <Path
            d="M69 98C70.5 110.5 89.5 110.5 91 98C85 99.6 75 99.6 69 98Z"
            fill="#881337"
            stroke="#14532D"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <Ellipse cx={80} cy={105.5} rx={6.2} ry={3.2} fill="#FB7185" />
        </Svg>

        {/* Mắt phải nháy tinh nghịch (60fps scaleY loop) */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 86 * scale,
            top: 76 * scale,
            width: rightEyeBoxSize,
            height: rightEyeBoxSize,
            transform: [{ scaleY: winkScaleY }],
          }}
        >
          <Svg width={rightEyeBoxSize} height={rightEyeBoxSize} viewBox="86 76 20 20">
            <Ellipse cx={96} cy={86} rx={8.2} ry={8.8} fill="#0F172A" />
            <Circle cx={93.5} cy={82.5} r={3.1} fill="#FFFFFF" />
            <Circle cx={99.2} cy={88} r={1.4} fill="#FFFFFF" opacity={0.9} />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    overflow: 'visible',
    alignSelf: 'center',
  },
});

/** Alias tiện dụng cho mascot Hạt Nước chuyển động 60fps thuần SVG theo mood ('passed' | 'failed'). */
export function DewAnimatedMascot({
  mood = 'passed',
  size = 76,
  style,
}: {
  mood?: 'passed' | 'failed' | 'sad';
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return <DewFinishMascotSvg passed={mood !== 'failed' && mood !== 'sad'} size={size} style={style} />;
}
