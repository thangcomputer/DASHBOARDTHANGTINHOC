import React, { useEffect, useRef, useState } from 'react';
import { Animated, DeviceEventEmitter, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CalendarX2, Flame, Gamepad2, Play, Trophy, Users, X, Zap } from 'lucide-react-native';
import { useAuth } from '../../app/AuthContext';
import { isFreePortalMenu } from '../../utils/freePortalHelper';
import { navigationRef } from '../../navigation/navigationRef';
import { DAILY_PRACTICE_STATS_EVENT, dailyPracticeApi, reminderCopy, type DpStats } from '../../services/dailyPracticeApi';
import { CENTER_REMINDER_BRAND, disableSmartStreakReminders, syncSmartStreakReminders } from '../../services/mobilePushNotifications';
import { brandScale, colors, radius, spacing, theme, createThemedStyles } from '../../theme/tokens';
import { Mascot } from './Mascot';
import { useGameSounds } from './useGameSounds';
import { isMobileOverlayOpen, setMobileOverlay, setMobileOverlayCheckPending, subscribeMobileOverlays } from '../../utils/mobileOverlayGate';

const STORAGE_PREFIX = 'mobile_daily_practice_reminder:';

/** Ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD), khớp cách server tính chuỗi ngày. */
function vnTodayKey(date = new Date()) {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Nhắc luyện tập hằng ngày: tối đa một lần mỗi ngày, chỉ khi hôm nay chưa luyện tập.
 * `ready` do LearningGoalHost quyết định - sau popup mục tiêu học và không khi đang khóa PIN.
 */
export function DailyPracticeReminder({ userId, ready: hostReady }: { userId: string; ready: boolean }) {
  // Nhường khảo sát đăng ký lần đầu: không chồng hai hộp thoại lên nhau.
  const [surveyOpen, setSurveyOpen] = useState(() => isMobileOverlayOpen('free-survey'));
  useEffect(() => {
    const sync = () => setSurveyOpen(isMobileOverlayOpen('free-survey'));
    sync();
    return subscribeMobileOverlays(sync);
  }, []);
  const ready = hostReady && !surveyOpen;
  const play = useGameSounds();
  const [data, setData] = useState<{ stats: DpStats; topicCount: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const checkedRef = useRef(false);
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    dailyPracticeApi.overview()
      .then((overview) => { if (active) setData({ stats: overview.stats, topicCount: overview.topics.length }); })
      .catch(() => { if (active) setChecked(true); });
    return () => { active = false; };
  }, []);

  // Hẹn nhắc học trên máy ngay khi mở app, và hẹn lại khi học xong một lượt.
  const { user } = useAuth();
  const brandName = isFreePortalMenu(user) ? undefined : CENTER_REMINDER_BRAND;
  const streakInfoRef = useRef({ playedToday: false, streak: 0 });
  useEffect(() => {
    if (!data) return undefined;
    streakInfoRef.current = { playedToday: Boolean(data.stats.playedToday), streak: Number(data.stats.streak) || 0 };
    const task = data.stats.streakReminderEnabled === false
      ? disableSmartStreakReminders()
      : syncSmartStreakReminders({ ...streakInfoRef.current, brandName });
    void task.catch(() => { });
    const sub = DeviceEventEmitter.addListener(DAILY_PRACTICE_STATS_EVENT, (detail?: { playedToday?: boolean; streak?: number }) => {
      const prev = streakInfoRef.current;
      const next = {
        playedToday: detail?.playedToday ?? prev.playedToday,
        streak: detail?.streak ?? prev.streak,
      };
      if (next.playedToday === prev.playedToday && next.streak === prev.streak) return;
      streakInfoRef.current = next;
      void syncSmartStreakReminders({ ...next, brandName }).catch(() => { });
    });
    return () => sub.remove();
  }, [brandName, data]);

  useEffect(() => {
    setMobileOverlayCheckPending('daily-reminder-check', !checked);
    return () => setMobileOverlayCheckPending('daily-reminder-check', false);
  }, [checked]);

  useEffect(() => {
    setMobileOverlay('daily-practice-reminder', Boolean(open && ready && data));
    return () => setMobileOverlay('daily-practice-reminder', false);
  }, [open, ready, data]);

  useEffect(() => {
    if (!ready || !data || checkedRef.current) return;
    if (data.stats.playedToday || !data.topicCount) {
      checkedRef.current = true;
      setChecked(true);
      return;
    }
    if (navigationRef.isReady() && navigationRef.getCurrentRoute()?.name === 'DailyPractice') {
      checkedRef.current = true;
      setChecked(true);
      return;
    }
    checkedRef.current = true;
    const key = `${STORAGE_PREFIX}${userId}`;
    const today = vnTodayKey();
    AsyncStorage.getItem(key)
      .then((seen) => {
        if (seen === today) return;
        void AsyncStorage.setItem(key, today);
        setOpen(true);
        play(data.stats.streakState === 'lost' ? 'sad' : 'hint');
        Animated.spring(enter, { toValue: 1, friction: 7, tension: 90, useNativeDriver: Platform.OS !== 'web' }).start();
      })
      .catch(() => {})
      .finally(() => setChecked(true));
  }, [data, enter, play, ready, userId]);

  if (!open || !ready || !data) return null;
  const { stats } = data;
  const copy = reminderCopy(stats, data.topicCount);
  const lost = stats.streakState === 'lost';
  const players = stats.todayPlayers || 0;
  const close = () => setOpen(false);
  const tiles = lost
    ? [
      { icon: CalendarX2, value: stats.missedDays || 0, label: 'ngày đã nghỉ', color: '#475569', bg: '#F1F5F9' },
      { icon: Flame, value: stats.lostStreak || 0, label: 'chuỗi vừa mất', color: '#C2410C', bg: '#FFF7ED' },
      { icon: Trophy, value: stats.bestStreak || 0, label: 'kỷ lục chuỗi', color: '#B45309', bg: '#FFFBEB' },
    ]
    : [
      { icon: Flame, value: stats.streak || 0, label: 'ngày liên tiếp', color: '#C2410C', bg: '#FFF7ED' },
      { icon: Zap, value: stats.xpTotal || 0, label: 'tổng XP', color: '#B45309', bg: '#FFFBEB' },
      { icon: Trophy, value: stats.bestStreak || 0, label: 'kỷ lục chuỗi', color: '#B45309', bg: '#FFFBEB' },
    ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Animated.View
          style={[styles.card, {
            opacity: enter,
            transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
          }]}
          accessibilityViewIsModal
        >
          <View style={[styles.hero, lost && styles.heroLost]}>
            <Pressable onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Để sau">
              <X size={18} color={colors.muted} />
            </Pressable>
            <Mascot mood={copy.mood} size={100} />
            <View style={[styles.pill, lost && styles.pillLost]}>
              <Gamepad2 size={14} color="#FFFFFF" />
              <Text style={styles.pillText}>{copy.badge}</Text>
            </View>
            <Text style={styles.title}>{copy.title}</Text>
            <Text style={styles.subtitle}>{copy.text}</Text>
          </View>

          <View style={styles.stats}>
            {tiles.map(({ icon: Icon, value, label, color, bg }) => (
              <View key={label} style={[styles.stat, { backgroundColor: bg }]}>
                <Icon size={18} color={color} />
                <Text style={[styles.statValue, { color }]}>{value}</Text>
                <Text style={styles.statLabel}>{label}</Text>
              </View>
            ))}
          </View>

          {players > 0 ? (
            <View style={styles.social}>
              <Users size={14} color="#475569" />
              <Text style={styles.socialText}>{`${players} học viên đã luyện tập hôm nay - đừng để bị bỏ lại!`}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable onPress={close} style={styles.secondary} accessibilityRole="button">
              <Text style={styles.secondaryText}>Để sau</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                close();
                if (navigationRef.isReady()) navigationRef.navigate('DailyPractice');
              }}
              style={styles.primary}
              accessibilityRole="button"
            >
              <Play size={16} color="#FFFFFF" />
              <Text style={styles.primaryText}>{copy.cta}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = createThemedStyles((colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 360, borderRadius: 18, backgroundColor: colors.surface, overflow: 'hidden', boxShadow: '0px 24px 48px rgba(15, 23, 42, 0.25)' },
  hero: {
    alignItems: 'center', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 14, backgroundColor: '#F8FAFC',
    borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
  } as never,
  close: {
    position: 'absolute', top: 12, right: 12, width: 40, height: 40, borderRadius: 20, zIndex: 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  heroLost: {
    backgroundColor: '#F0F9FF',
    backgroundImage: 'linear-gradient(135deg, #F0F9FF 0%, #FFFFFF 50%, #F1F5F9 100%)',
  } as never,
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: brandScale[600] },
  pillLost: { backgroundColor: '#475569' },
  social: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginHorizontal: spacing.lg, marginTop: spacing.md,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0',
  },
  socialText: { flexShrink: 1, color: '#475569', fontSize: 12, fontWeight: '700' },
  pillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  title: { marginTop: 6, color: colors.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' },
  subtitle: { marginTop: 6, color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  stats: { flexDirection: 'row', gap: 8, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 16 },
  statValue: { marginTop: 2, fontSize: 18, fontWeight: '900' },
  statLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg },
  secondary: {
    flex: 1, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
  },
  secondaryText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  primary: {
    flex: 1.4, minHeight: 40, borderRadius: 10, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
    backgroundColor: brandScale[600], borderWidth: 1, borderColor: brandScale[600],
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
  } as never,
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
}));
