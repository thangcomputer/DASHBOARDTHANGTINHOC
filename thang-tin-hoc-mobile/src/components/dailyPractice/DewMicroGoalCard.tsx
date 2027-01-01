import { brandScale } from '../../theme/tokens';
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
import { DewCard } from '../giasutinhoc24h/DewCard';
import { dewColors } from '../../theme/giaSuTinHoc24hTokens';
import {
  disableSmartStreakReminders,
  enableSmartStreakRemindersWithPermission,
  getSmartStreakReminderEnabled,
  SMART_STREAK_OPT_IN_KEY,
  syncSmartStreakReminders,
} from '../../services/mobilePushNotifications';
import { dailyPracticeApi } from '../../services/dailyPracticeApi';
import { useGameSounds } from './useGameSounds';
import { useLanguage } from '../../i18n/LanguageContext';

type Props = {
  todayXp?: number;
  playedToday?: boolean;
  streak?: number;
  iceShields?: number;
  serverMicroGoalMinutes?: number | null;
  serverReminderEnabled?: boolean | null;
};

export function DewMicroGoalCard({
  todayXp = 0,
  playedToday = false,
  streak = 0,
  iceShields = 0,
  serverMicroGoalMinutes = null,
  serverReminderEnabled = null,
}: Props) {
  const play = useGameSounds();
  const { t } = useLanguage();
  const [minutes, setMinutes] = useState<number>(() => (
    [5, 10, 15, 20].includes(Number(serverMicroGoalMinutes))
      ? Number(serverMicroGoalMinutes)
      : 10
  ));
  const [reminderOn, setReminderOn] = useState<boolean>(() => (
    typeof serverReminderEnabled === 'boolean' ? serverReminderEnabled : true
  ));
  const [reminderHint, setReminderHint] = useState<string>('');

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(MICRO_GOAL_STORAGE_KEY)
      .then((raw) => {
        if (alive && raw && ![5, 10, 15, 20].includes(Number(serverMicroGoalMinutes))) {
          setMinutes(normalizeMicroGoalMinutes(Number(raw)));
        }
      })
      .catch(() => {});
    void getSmartStreakReminderEnabled()
      .then((enabled) => {
        if (alive && typeof serverReminderEnabled !== 'boolean') setReminderOn(enabled);
      })
      .catch(() => {});
    const sub = DeviceEventEmitter.addListener(MICRO_GOAL_CHANGED_EVENT, (nextMin: unknown) => {
      if (alive) setMinutes(normalizeMicroGoalMinutes(Number(nextMin) || 10));
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [serverMicroGoalMinutes, serverReminderEnabled]);

  useEffect(() => {
    if ([5, 10, 15, 20].includes(Number(serverMicroGoalMinutes))) {
      const normalized = Number(serverMicroGoalMinutes);
      setMinutes(normalized);
      void AsyncStorage.setItem(MICRO_GOAL_STORAGE_KEY, String(normalized)).catch(() => {});
    }
  }, [serverMicroGoalMinutes]);

  useEffect(() => {
    if (typeof serverReminderEnabled !== 'boolean') return;
    if (!serverReminderEnabled) {
      setReminderOn(false);
      void disableSmartStreakReminders().catch(() => {});
      return;
    }
    setReminderOn(true);
    void AsyncStorage.setItem(SMART_STREAK_OPT_IN_KEY, 'true')
      .then(() => syncSmartStreakReminders({ playedToday, streak, iceShields }))
      .catch(() => {});
  }, [serverReminderEnabled, playedToday, streak, iceShields]);

  const preset = getMicroGoalPreset(minutes);
  const presetCopyById: Record<string, { label: string; hint: string }> = {
    casual: {
      label: t('Thong thả', 'Easygoing'),
      hint: t('Nhẹ nhàng tạo thói quen mỗi ngày', 'Build a daily habit at a comfortable pace'),
    },
    regular: {
      label: t('Đều đặn', 'Steady'),
      hint: t('Phổ biến nhất · Giữ chuỗi siêu dễ', 'Most Popular · Keep your streak with ease'),
    },
    serious: {
      label: t('Nghiêm túc', 'Focused'),
      hint: t('Tăng tốc kỹ năng văn phòng nhanh', 'Build office skills faster'),
    },
    intense: {
      label: t('Siêu tốc', 'Intensive'),
      hint: t('Bứt phá Top giải đấu mỗi tuần', 'Climb the weekly leaderboard'),
    },
  };
  const presetCopy = presetCopyById[preset.id] || {
    label: t(preset.label),
    hint: t(preset.hint),
  };
  const safeXp = Math.max(0, Number(todayXp) || 0);
  const pct = Math.min(100, Math.round((safeXp / Math.max(1, preset.xpTarget)) * 100));
  const goalReached = safeXp >= preset.xpTarget;

  const chooseMinutes = (nextMin: number) => {
    const normalized = normalizeMicroGoalMinutes(nextMin);
    setMinutes(normalized);
    play('tap');
    void AsyncStorage.setItem(MICRO_GOAL_STORAGE_KEY, String(normalized)).catch(() => {});
    DeviceEventEmitter.emit(MICRO_GOAL_CHANGED_EVENT, normalized);
    void dailyPracticeApi.updatePreferences({ microGoalMinutes: normalized }).catch(() => {});
  };

  const toggleReminder = async () => {
    play('tap');
    if (reminderOn) {
      await disableSmartStreakReminders();
      setReminderOn(false);
      setReminderHint(t('Đã tạm tắt nhắc giữ chuỗi buổi tối (đồng bộ Web & Mobile).', 'Evening streak reminders are paused (synced across Web & Mobile).'));
      void dailyPracticeApi.updatePreferences({ streakReminderEnabled: false }).catch(() => {});
      return;
    }
    const res = await enableSmartStreakRemindersWithPermission({ playedToday, streak, iceShields });
    if (Platform.OS === 'web') {
      setReminderOn(true);
      setReminderHint(t('Đã bật nhắc giữ chuỗi (đồng bộ; đẩy nhắc tự động hoạt động trên app Android/iOS).', 'Streak reminders are on (synced; automatic push reminders work on Android and iOS).'));
      void dailyPracticeApi.updatePreferences({ streakReminderEnabled: true }).catch(() => {});
      return;
    }
    if (res.granted) {
      setReminderOn(true);
      setReminderHint(
        playedToday
          ? t('Đã bật nhắc giữ chuỗi 20:00 (hôm nay bạn đã hoàn thành bài!).', 'Streak reminder set for 8:00 PM (you have already practiced today).')
          : t('Đã bật nhắc tự động lúc 20:00 & 22:00 VN nếu chưa học.', 'Automatic reminders set for 8:00 PM and 10:00 PM Vietnam time if you have not practiced.'),
      );
      void dailyPracticeApi.updatePreferences({ streakReminderEnabled: true }).catch(() => {});
    } else {
      setReminderOn(false);
      setReminderHint(t('Hãy cấp quyền thông báo trong Cài đặt để nhận nhắc lúc 20:00.', 'Allow notifications in Settings to receive the 8:00 PM reminder.'));
    }
  };

  return (
    <DewCard accent="none" contentStyle={styles.cardBody}>
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <Clock size={16} color={brandScale[600]} />
            <Text style={styles.title}>{t('Nhịp học mỗi ngày', 'Daily study pace')}</Text>
          </View>
          <Text numberOfLines={1} style={styles.subTitle}>{presetCopy.hint}</Text>
        </View>
        <View style={[styles.xpBadge, goalReached && styles.xpBadgeDone]}>
          <Text style={[styles.xpBadgeText, goalReached && styles.xpBadgeTextDone]}>
            {goalReached ? t('Đạt mục tiêu!', 'Goal reached!') : `${safeXp}/${preset.xpTarget} XP`}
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
                {(presetCopyById[item.id] || { label: t(item.label) }).label}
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
        hitSlop={8}
        style={({ pressed }) => [
          styles.reminderPill,
          reminderOn ? styles.reminderPillOn : styles.reminderPillOff,
          pressed && { opacity: 0.85 },
        ]}
        accessibilityRole="button"
      >
        {reminderOn ? <Bell size={14} color={brandScale[600]} /> : <BellOff size={14} color="#64748B" />}
        <Text numberOfLines={1} style={[styles.reminderText, !reminderOn && { color: '#475569' }]}>
          {reminderOn
            ? (playedToday
              ? t('Nhắc 20:00 đã bật · Hôm nay đã học', '8:00 PM reminder is on · Studied today')
              : t('Nhắc giữ chuỗi lúc 20:00 & 22:00 đang bật', 'Streak reminders at 8:00 PM and 10:00 PM are on'))
            : t('Bật nhắc giữ chuỗi 20:00 mỗi tối', 'Enable the 8:00 PM nightly streak reminder')}
        </Text>
      </Pressable>

      {reminderHint ? <Text style={styles.hintText}>{reminderHint}</Text> : null}
    </DewCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  cardBody: { padding: 12, gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
  subTitle: { color: '#64748B', fontSize: 11, fontWeight: '600', marginTop: 2 },
  xpBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  xpBadgeDone: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  xpBadgeText: { color: brandScale[700], fontSize: 11, fontWeight: '800' },
  xpBadgeTextDone: { color: '#FFFFFF' },
  presetGrid: { flexDirection: 'row', gap: 6 },
  presetBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingVertical: 6,
    paddingHorizontal: 3,
  },
  presetBtnActive: {
    borderColor: brandScale[600],
    backgroundColor: brandScale[600],
  },
  presetMinutes: { color: '#334155', fontSize: 12, fontWeight: '900' },
  presetLabel: { color: '#64748B', fontSize: 10, fontWeight: '700', marginTop: 2 },
  presetTextActive: { color: '#FFFFFF' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressTrack: { flex: 1, height: 7, borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: brandScale[600] },
  pctWrap: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pctText: { color: '#475569', fontSize: 11, fontWeight: '800' },
  reminderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  reminderPillOn: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  reminderPillOff: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  reminderText: { flex: 1, color: '#334155', fontSize: 11.5, fontWeight: '700' },
  hintText: { color: '#64748B', fontSize: 11, fontWeight: '600', lineHeight: 15 },
});
