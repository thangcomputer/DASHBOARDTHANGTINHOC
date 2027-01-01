import React, { useEffect, useRef, useState } from 'react';
import { Animated, DeviceEventEmitter, Easing, Platform, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Award, Flame } from 'lucide-react-native';
import { useGameSounds } from '../dailyPractice/useGameSounds';
import { DEW_MILESTONE_EVENT, DEW_XP_BURST_EVENT, isDewRecordingQuiet } from '../../utils/dewRecordingMode';

type Reward =
  | { kind: 'xp'; xp: number; key: string }
  | { kind: 'streak'; streak: number; key: string }
  | { kind: 'session'; correct: number; total: number; key: string };

const STREAK_SEEN_KEY = 'dew_milestone_streak_seen_v1';

export function DewRewardHost({ enabled }: { enabled: boolean }) {
  const [reward, setReward] = useState<Reward | null>(null);
  const play = useGameSounds();
  const playRef = useRef(play);
  playRef.current = play;
  const rise = useRef(new Animated.Value(12)).current;
  const streakSeen = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;
    AsyncStorage.getItem(STREAK_SEEN_KEY).then((value) => {
      const parsed = Number(value || 0);
      if (Number.isFinite(parsed)) streakSeen.current = parsed;
    }).catch(() => undefined);

    const xpSub = DeviceEventEmitter.addListener(DEW_XP_BURST_EVENT, (payload?: { xp?: number }) => {
      const xp = Math.max(1, Number(payload?.xp || 10));
      setReward({ kind: 'xp', xp, key: `xp-${Date.now()}` });
    });
    const mileSub = DeviceEventEmitter.addListener(DEW_MILESTONE_EVENT, (payload?: { kind?: string; streak?: number; correct?: number; total?: number }) => {
      if (payload?.kind === 'streak') {
        const streak = Number(payload.streak || 0);
        const gate = streak >= 30 ? 30 : streak >= 7 ? 7 : 0;
        if (!gate || streakSeen.current >= gate) return;
        streakSeen.current = gate;
        AsyncStorage.setItem(STREAK_SEEN_KEY, String(gate)).catch(() => undefined);
        setReward({ kind: 'streak', streak: gate, key: `streak-${gate}` });
        if (!isDewRecordingQuiet()) playRef.current('streak');
        return;
      }
      if (payload?.kind === 'session') {
        setReward({
          kind: 'session',
          correct: Number(payload.correct || 0),
          total: Number(payload.total || 0),
          key: `session-${Date.now()}`,
        });
        if (!isDewRecordingQuiet()) playRef.current('win');
      }
    });
    return () => {
      xpSub.remove();
      mileSub.remove();
    };
  }, [enabled]);

  useEffect(() => {
    if (!reward) return undefined;
    rise.setValue(16);
    const anim = Animated.timing(rise, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    anim.start();
    const hide = setTimeout(() => setReward(null), reward.kind === 'xp' ? 1400 : 2600);
    return () => {
      anim.stop();
      clearTimeout(hide);
    };
  }, [reward, rise]);

  if (!enabled || !reward) return null;

  const title = reward.kind === 'xp'
    ? `+${reward.xp} XP`
    : reward.kind === 'streak'
      ? `Chuỗi ${reward.streak} ngày`
      : 'Buổi học hoàn thành';
  const detail = reward.kind === 'xp'
    ? 'Điểm XP vừa được cộng'
    : reward.kind === 'streak'
      ? 'Giữ nhịp này để có thành tích đáng khoe'
      : `${reward.correct}/${reward.total} câu đúng`;

  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 72, left: 0, right: 0, alignItems: 'center', zIndex: 80 }}>
      <Animated.View style={{
        transform: [{ translateY: rise }],
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        paddingHorizontal: 16,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderColor: 'rgba(34, 197, 94, 0.28)',
      }}
      >
        {reward.kind === 'streak' ? <Flame size={18} color="#F59E0B" fill="#FACC15" /> : <Award size={18} color="#16A34A" />}
        <View>
          <Text style={{ color: reward.kind === 'xp' ? '#D97706' : '#14532D', fontSize: 18, fontWeight: '800' }}>{title}</Text>
          <Text style={{ color: '#3F6212', fontSize: 13, marginTop: 2 }}>{detail}</Text>
        </View>
      </Animated.View>
    </View>
  );
}
