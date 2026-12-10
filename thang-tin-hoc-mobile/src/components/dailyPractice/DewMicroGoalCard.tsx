import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, BellOff, Clock, Flame, Sparkles } from 'lucide-react-native';
import {
  MICRO_GOAL_CHANGED_EVENT,
  MICRO_GOAL_PRESETS,
  MICRO_GOAL_STORAGE_KEY,
  getMicroGoalPreset,
  normalizeMicroGoalMinutes,
} from '../../../../shared/dailyPractice/microGoalPresets.mjs';
import { DewCard } from '../dewskill/DewCard';
import { dewColors } from '../../theme/dewskillTokens';
import {
  disableSmartStreakReminders,
  enableSmartStreakRemindersWithPermission,
  getSmartStreakReminderEnabled,
} from '../../services/mobilePushNotifications';
import { useGameSounds } from './useGameSounds';

type Props = {
  todayXp?: number;
  playedToday?: boolean;
  streak?: number;
  iceShields?: number;
};

export function DewMicroGoalCard({
  todayXp = 0,
  playedToday = false,
  streak = 0,
  iceShields = 0,
}: Props) {
  const play = useGameSounds();
  const [minutes, setMinutes] = useState<number>(10);
  const [reminderOn, setReminderOn] = useState<boolean>(true);
  const [reminderHint, setReminderHint] = useState<string>('');

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(MICRO_GOAL_STORAGE_KEY)
      .then((raw) => {
        if (alive && raw) setMinutes(normalizeMicroGoalMinutes(Number(raw)));
      })
      .catch(() => {});
    void getSmartStreakReminderEnabled()
      .then((enabled) => {
        if (alive) setReminderOn(enabled);
      })
      .catch(() => {});
    const sub = DeviceEventEmitter.addListener(MICRO_GOAL_CHANGED_EVENT, (nextMin: unknown) => {
      if (alive) setMinutes(normalizeMicroGoalMinutes(Number(nextMin) || 10));
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const preset = getMicroGoalPreset(minutes);
  const safeXp = Math.max(0, Number(todayXp) || 0);
  const pct = Math.min(100, Math.round((safeXp / Math.max(1, preset.xpTarget)) * 100));
  const goalReached = safeXp >= preset.xpTarget;

  const chooseMinutes = (nextMin: number) => {
    const normalized = normalizeMicroGoalMinutes(nextMin);
    setMinutes(normalized);
    play('tap');
    void AsyncStorage.setItem(MICRO_GOAL_STORAGE_KEY, String(normalized)).catch(() => {});
    DeviceEventEmitter.emit(MICRO_GOAL_CHANGED_EVENT, normalized);
  };

  const toggleReminder = async () => {
    play('tap');
    if (reminderOn) {
      await disableSmartStreakReminders();
      setReminderOn(false);
      setReminderHint('Đã tạm tắt nhắc giữ chuỗi buổi tối.');
      return;
    }
    const res = await enableSmartStreakRemindersWithPermission({ playedToday, streak, iceShields });
    if (Platform.OS === 'web') {
      setReminderOn(true);
      setReminderHint('Thông báo đẩy 20:00 hoạt động tốt nhất trên app Android/iOS.');
      return;
    }
    if (res.granted) {
      setReminderOn(true);
      setReminderHint(
        playedToday
          ? 'Đã bật nhắc giữ chuỗi 20:00 (hôm nay bạn đã hoàn thành bài!).'
          : 'Đã bật nhắc tự động lúc 20:00 & 22:00 VN nếu chưa học.',
      );
    } else {
      setReminderOn(false);
      setReminderHint('Hãy cấp quyền thông báo trong Cài đặt để nhận nhắc lúc 20:00.');
    }
  };

  return (
    <DewCard accent="emerald" contentStyle={styles.cardBody}>
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <Clock size={15} color={dewColors.primary600} />
            <Text style={styles.title}>Nhịp học mỗi ngày</Text>
          </View>
          <Text numberOfLines={1} style={styles.subTitle}>{preset.hint}</Text>
        </View>
        <View style={[styles.xpBadge, goalReached && styles.xpBadgeDone]}>
          <Text style={[styles.xpBadgeText, goalReached && styles.xpBadgeTextDone]}>
            {goalReached ? 'Đạt mục tiêu!' : `${safeXp}/${preset.xpTarget} XP`}
          </Text>
        </View>
      </View>

      <View style={styles.presetGrid}>
        {MICRO_GOAL_PRESETS.map((item) => {
          const active = item.minutes === preset.minutes;
          return (
            <Pressable
              key={item.id}
              onPress={() => chooseMinutes(item.minutes)}
              style={[styles.presetBtn, active && styles.presetBtnActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.presetMinutes, active && styles.presetTextActive]}>{`${item.minutes}p`}</Text>
              <Text numberOfLines={1} style={[styles.presetLabel, active && styles.presetTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.progressRow}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${pct}%` }]} />
        </View>
        <View style={styles.pctWrap}>
          {goalReached ? <Sparkles size={12} color="#16A34A" /> : <Flame size={12} color="#F97316" />}
          <Text style={styles.pctText}>{`${pct}%`}</Text>
        </View>
      </View>

      <Pressable
        onPress={() => { void toggleReminder(); }}
        style={({ pressed }) => [
          styles.reminderPill,
          reminderOn ? styles.reminderPillOn : styles.reminderPillOff,
          pressed && { opacity: 0.85 },
        ]}
        accessibilityRole="button"
      >
        {reminderOn ? <Bell size={13} color="#15803D" /> : <BellOff size={13} color="#64748B" />}
        <Text numberOfLines={1} style={[styles.reminderText, !reminderOn && { color: '#475569' }]}>
          {reminderOn
            ? (playedToday ? 'Nhắc 20:00 đã bật · Hôm nay đã học' : 'Nhắc giữ chuỗi lúc 20:00 & 22:00 đang bật')
            : 'Bật nhắc giữ chuỗi 20:00 mỗi tối'}
        </Text>
      </Pressable>

      {reminderHint ? <Text style={styles.hintText}>{reminderHint}</Text> : null}
    </DewCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  cardBody: { padding: 14, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
  subTitle: { color: '#64748B', fontSize: 11, fontWeight: '600', marginTop: 2 },
  xpBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  xpBadgeDone: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  xpBadgeText: { color: '#15803D', fontSize: 11, fontWeight: '800' },
  xpBadgeTextDone: { color: '#FFFFFF' },
  presetGrid: { flexDirection: 'row', gap: 6 },
  presetBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  presetBtnActive: {
    borderColor: '#22C55E',
    backgroundColor: '#F0FDF4',
  },
  presetMinutes: { color: '#334155', fontSize: 12, fontWeight: '900' },
  presetLabel: { color: '#64748B', fontSize: 10, fontWeight: '700', marginTop: 2 },
  presetTextActive: { color: '#15803D' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressTrack: { flex: 1, height: 7, borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: '#22C55E' },
  pctWrap: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pctText: { color: '#475569', fontSize: 11, fontWeight: '800' },
  reminderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  reminderPillOn: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  reminderPillOff: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  reminderText: { flex: 1, color: '#15803D', fontSize: 11.5, fontWeight: '700' },
  hintText: { color: '#64748B', fontSize: 11, fontWeight: '600', lineHeight: 15 },
});
