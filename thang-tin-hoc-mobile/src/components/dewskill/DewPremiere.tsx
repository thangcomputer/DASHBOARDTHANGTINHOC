import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { Award, Check, Flame, X } from 'lucide-react-native';
import { setMobileOverlay } from '../../utils/mobileOverlayGate';
import { markDewPremiereSeen } from '../../utils/dewRecordingMode';

const BEAT_MS = 2800;

const BEATS = [
  { key: 'brand', kicker: 'DewSkill', title: 'Học 5 phút mỗi ngày', detail: 'Luyện tin học, giữ chuỗi, nhận chứng nhận.' },
  { key: 'correct', kicker: 'Đúng rồi', title: '+10 XP', detail: 'Một câu đúng, điểm bay vào ví XP.' },
  { key: 'streak', kicker: 'Chuỗi 7 ngày', title: 'Chứng nhận buổi học', detail: 'Đủ một tuần là có thành tích để khoe.' },
] as const;

export function DewPremiere({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [beat, setBeat] = useState(0);
  const opacity = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(18)).current;
  const xpFly = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setMobileOverlay('dew-premiere', visible);
    return () => setMobileOverlay('dew-premiere', false);
  }, [visible]);

  useEffect(() => {
    if (!visible) return undefined;
    setBeat(0);
    opacity.setValue(0);
    rise.setValue(18);
    const fade = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(rise, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }),
    ]);
    fade.start();
    const timers = [0, 1].map((index) => setTimeout(() => setBeat(index + 1), BEAT_MS * (index + 1)));
    const done = setTimeout(() => {
      void markDewPremiereSeen();
      onClose();
    }, BEAT_MS * 3);
    return () => {
      fade.stop();
      timers.forEach(clearTimeout);
      clearTimeout(done);
    };
  }, [visible, onClose, opacity, rise]);

  useEffect(() => {
    if (!visible || beat !== 1) return undefined;
    xpFly.setValue(0);
    const fly = Animated.timing(xpFly, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    fly.start();
    return () => fly.stop();
  }, [beat, visible, xpFly]);

  if (!visible) return null;

  const scene = BEATS[beat] || BEATS[0];
  const xpY = xpFly.interpolate({ inputRange: [0, 1], outputRange: [28, -36] });
  const xpOpacity = xpFly.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 0] });

  const finish = () => {
    void markDewPremiereSeen();
    onClose();
  };

  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 9980,
        backgroundColor: '#F0FDF4',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 28,
        opacity,
      }}
      accessibilityLabel="Cảnh mở đầu DewSkill"
    >
      <Pressable
        onPress={finish}
        style={{ position: 'absolute', top: 54, right: 20, padding: 8 }}
        accessibilityRole="button"
        accessibilityLabel="Bỏ qua cảnh mở đầu"
      >
        <X size={22} color="#166534" />
      </Pressable>
      <Animated.View style={{ alignItems: 'center', transform: [{ translateY: rise }] }}>
        <View style={{
          width: 96,
          height: 96,
          borderRadius: 48,
          backgroundColor: '#22C55E',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 22,
        }}
        >
          {beat === 0 ? <Text style={{ color: '#FFFFFF', fontSize: 28, fontWeight: '800' }}>D</Text> : null}
          {beat === 1 ? <Check size={42} color="#FFFFFF" strokeWidth={3} /> : null}
          {beat === 2 ? <Flame size={40} color="#FACC15" fill="#FACC15" /> : null}
        </View>
        <Text style={{ color: '#15803D', fontSize: 14, fontWeight: '700', letterSpacing: 0.4 }}>{scene.kicker}</Text>
        <Text style={{ color: '#14532D', fontSize: 32, fontWeight: '800', textAlign: 'center', marginTop: 8 }}>{scene.title}</Text>
        <Text style={{ color: '#3F6212', fontSize: 16, textAlign: 'center', marginTop: 10, lineHeight: 24 }}>{scene.detail}</Text>
        {beat === 2 ? (
          <View style={{
            marginTop: 22,
            borderRadius: 16,
            backgroundColor: '#FFFFFF',
            paddingHorizontal: 16,
            paddingVertical: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
          >
            <Award size={18} color="#16A34A" />
            <Text style={{ color: '#166534', fontWeight: '700' }}>Sẵn sàng cho một buổi học thật</Text>
          </View>
        ) : null}
      </Animated.View>
      {beat === 1 ? (
        <Animated.Text
          style={{
            position: 'absolute',
            bottom: 180,
            color: '#D97706',
            fontSize: 22,
            fontWeight: '800',
            opacity: xpOpacity,
            transform: [{ translateY: xpY }],
          }}
        >
          +10 XP
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
}
