import { brandScale } from '../theme/tokens';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Calendar, Clock, User, Video, X } from 'lucide-react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { mobileApiRequest } from '../services/apiClient';
import {
  formatLocalEquivalentRange,
  getServerNowMs,
  isMeetEnded,
  isMeetLiveNow,
  isMeetJoinWindow,
  meetLessonName,
  syncServerClock,
  vnDateKeyFromInput,
  vnScheduleClock,
  vnSlotStartMs,
  vnWeekdayLabel,
} from '../utils/meetJoin';
import { getMobileSoundEnabled } from '../services/soundPreferences';
import { playDewNotificationSound } from '../utils/dewNotificationSounds';
import { SOCKET_EVENTS } from '../services/socketService';
import { DuoButton } from './duo/DuoButton';
import { useAuth } from '../app/AuthContext';
import { isFreePortalMenu } from './FreePortalModals';
import { hasRealCourseEnrollment } from '../utils/freePortalHelper';
import type { DemoUser } from '../types';
import {
  MEET_ALERT_SNOOZE_MS,
  meetAlertDismissMs,
  meetAlertIds,
  meetAlertKicker,
  minutesUntilMeetStart,
  resolveMeetJoinLink,
  sameMeetAlert,
} from '../../../shared/meetStartAlert.mjs';

type AlertClassItem = {
  id: string;
  scheduleId?: string;
  course: string;
  title: string;
  day?: string;
  startTime: string;
  endTime: string;
  linkHoc: string;
  personInfo?: string;
  isLive: boolean;
};

const STORAGE_KEY = 'meet_start_alerted_map';

function dayLabel(day?: string) {
  const key = vnDateKeyFromInput(day);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return 'Hôm nay';
  const weekday = vnWeekdayLabel(key);
  const [, month, date] = key.split('-');
  return weekday ? `${weekday}, ${date}/${month}` : `${date}/${month}`;
}

function normalizeScheduleDay(raw?: unknown): string {
  return vnDateKeyFromInput(raw);
}

function resolveScheduleFallbackLink(scheduleRow: any): string {
  return resolveMeetJoinLink(
    scheduleRow?.linkHoc,
    scheduleRow?.meetingUrl,
    scheduleRow?.joinClassUrl,
  );
}

function ensureHttpUrl(rawLink: string): string {
  const trimmed = String(rawLink || '').trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export const MeetStartAlert = React.memo(function MeetStartAlert({ user }: { user?: DemoUser | null }) {
  const auth = useAuth();
  const currentUser = user || auth?.user;
  const role = String(currentUser?.role || 'student').toLowerCase();
  const isTeacher = role === 'teacher';
  const userIdKey = String(currentUser?.id || currentUser?._id || 'anon').trim() || 'anon';
  const storageKey = `${STORAGE_KEY}:${userIdKey}`;
  const isFreePortal = role === 'student' && (
    (currentUser as any)?.freePortal === true
    || (currentUser as any)?.accountType === 'dewskill'
    || isFreePortalMenu(currentUser)
  );
  const skipSchedulesApi = isFreePortal && !hasRealCourseEnrollment(currentUser);

  const [item, setItem] = useState<AlertClassItem | null>(null);
  const [ready, setReady] = useState(false);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const dismissedMapRef = useRef<Record<string, number>>({});
  const tickRef = useRef<(() => Promise<void>) | null>(null);
  const nextStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);

  useEffect(() => () => {
    const p = playerRef.current;
    playerRef.current = null;
    if (p) {
      try {
        p.pause();
        p.remove?.();
      } catch {
        // ignore cleanup error
      }
    }
  }, []);

  const isDismissed = (itemOrId: AlertClassItem | string) => {
    const ids = typeof itemOrId === 'string' ? [itemOrId] : meetAlertIds(itemOrId);
    return ids.some((id) => {
      const until = dismissedMapRef.current[id];
      return Boolean(until && Date.now() < until);
    });
  };

  const rememberDismissed = (target: AlertClassItem, durationMs: number) => {
    const until = Date.now() + durationMs;
    meetAlertIds(target).forEach((id) => {
      dismissedMapRef.current[id] = until;
    });
    void AsyncStorage.setItem(storageKey, JSON.stringify(dismissedMapRef.current)).catch(() => { });
  };

  useEffect(() => {
    let active = true;
    setReady(false);
    dismissedMapRef.current = {};
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!raw || !active) return;
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          dismissedMapRef.current = parsed as Record<string, number>;
        }
      })
      .catch(() => { })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [storageKey]);

  // Lắng nghe socket event 'class:reminder' và thay đổi lịch để cập nhật tức thì
  useEffect(() => {
    const subReminder = DeviceEventEmitter.addListener(SOCKET_EVENTS.CLASS_REMINDER, (data: any) => {
      if (!data) return;
      if (data.serverNow != null) syncServerClock(data.serverNow);
      if (Number(data.offsetMinutes) > 0) return;
      const clock = vnScheduleClock();
      const day = vnDateKeyFromInput(data.day) || clock.day;
      if (data.startTime && !isMeetJoinWindow({
        day,
        startTime: data.startTime,
        endTime: data.endTime,
        nowDay: clock.day,
        nowMinutes: clock.minutes,
        earlyMinutes: 0,
      })) {
        void tickRef.current?.();
        return;
      }
      if (data.endTime && isMeetEnded({ day, endTime: data.endTime, nowDay: clock.day, nowMinutes: clock.minutes })) {
        return;
      }
      const isLive = data.startTime ? isMeetLiveNow({
        day,
        startTime: data.startTime,
        endTime: data.endTime,
        nowDay: clock.day,
        nowMinutes: clock.minutes,
      }) : data.isLive === true;
      if (!isLive) return;
      const incoming: AlertClassItem = {
        id: String(data.scheduleId || data.id || `socket-${data.startTime || Date.now()}`),
        scheduleId: data.scheduleId ? String(data.scheduleId) : '',
        course: data.course || data.title || 'Buổi học trực tuyến',
        title: data.title || data.course || 'Ca học theo lịch',
        day,
        startTime: data.startTime || '',
        endTime: data.endTime || '',
        linkHoc: resolveMeetJoinLink(
          data.linkHoc,
          data.meetingUrl,
          data.joinClassUrl,
        ),
        personInfo: isTeacher
          ? (data.studentName ? `Học viên: ${data.studentName}` : '')
          : (data.teacherName ? `Giảng viên: ${data.teacherName}` : ''),
        isLive,
      };
      if (isDismissed(incoming)) return;
      setItem((current) => {
        if (current && sameMeetAlert(current, incoming)) {
          return {
            ...current,
            ...incoming,
            id: current.id,
            linkHoc: resolveMeetJoinLink(incoming.linkHoc),
          };
        }
        return current || incoming;
      });
      if (!incoming.linkHoc) {
        void tickRef.current?.();
      }
    });

    const triggerTick = () => {
      void tickRef.current?.();
    };
    const subNew = DeviceEventEmitter.addListener(SOCKET_EVENTS.SCHEDULE_NEW, triggerTick);
    const subUpdated = DeviceEventEmitter.addListener(SOCKET_EVENTS.SCHEDULE_UPDATED, triggerTick);
    const subRefresh = DeviceEventEmitter.addListener(SOCKET_EVENTS.DATA_REFRESH, (payload: any) => {
      const type = String(payload?.type || '').toLowerCase();
      if (!type || type === 'schedule' || type === 'schedules' || type === 'meet' || type === 'meet-class') {
        triggerTick();
      }
    });
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') triggerTick();
    });

    return () => {
      subReminder.remove();
      subNew.remove();
      subUpdated.remove();
      subRefresh.remove();
      appStateSub.remove();
    };
  }, [role, isTeacher, userIdKey]);

  // Quét định kỳ lịch học mỗi 30 giây khi app đang active
  useEffect(() => {
    if (!ready || !userIdKey || userIdKey === 'anon') {
      tickRef.current = null;
      return undefined;
    }
    let active = true;

    const tick = async () => {
      if (nextStartTimerRef.current) {
        clearTimeout(nextStartTimerRef.current);
        nextStartTimerRef.current = null;
      }
      if (AppState.currentState !== 'active') return;
      try {
        const clock = vnScheduleClock();
        const todayStr = clock.day;
        const nowServerMs = getServerNowMs();
        let nextStartMs = Number.POSITIVE_INFINITY;
        const trackUpcomingStart = (rowForKey: AlertClassItem, dayVal: string, startVal: string) => {
          const startAtMs = vnSlotStartMs(dayVal, startVal);
          if (!Number.isFinite(startAtMs) || startAtMs <= nowServerMs) return;
          if (isDismissed(rowForKey)) return;
          if (startAtMs < nextStartMs) nextStartMs = startAtMs;
        };
        const candidates: AlertClassItem[] = [];

        // 1. Quét lịch học 1 kèm 1 / lịch theo khóa từ /schedules (chỉ dành cho GV hoặc học viên chính quy / đã mua khóa)
        if (!skipSchedulesApi) {
          try {
            const schRes = await mobileApiRequest<{ data?: any[] }>(
              `/schedules?date=${encodeURIComponent(todayStr)}&status=scheduled&limit=200`,
            );
            const schList = Array.isArray(schRes?.data) ? schRes.data : [];
            for (const s of schList) {
              const id = String(s._id || s.id || '');
              if (!id) continue;
              const sDay = normalizeScheduleDay(s.date);
              if (sDay !== todayStr) continue;
              const status = String(s.status || '').toLowerCase();
              if (status === 'cancelled' || status === 'completed' || status === 'no_show') continue;

              const inWindow = isMeetJoinWindow({
                day: sDay,
                startTime: s.startTime,
                endTime: s.endTime,
                nowDay: clock.day,
                nowMinutes: clock.minutes,
                earlyMinutes: 0,
              });

              const row: AlertClassItem = {
                id,
                scheduleId: id,
                course: s.course || s.courseName || 'Khóa học',
                title: s.title || s.course || 'Ca học theo lịch',
                day: sDay,
                startTime: s.startTime || '',
                endTime: s.endTime || '',
                linkHoc: resolveScheduleFallbackLink(s),
                personInfo: isTeacher
                  ? `Học viên: ${s.studentName || s.studentId?.name || 'Học viên'}`
                  : `Giảng viên: ${s.teacherName || s.teacherId?.name || 'Giảng viên'}`,
                isLive: false,
              };

              if (inWindow) {
                row.isLive = isMeetLiveNow({
                  day: sDay,
                  startTime: s.startTime,
                  endTime: s.endTime,
                  nowDay: clock.day,
                  nowMinutes: clock.minutes,
                });
                if (isDismissed(row)) continue;
                candidates.push(row);
              } else {
                trackUpcomingStart(row, sDay, row.startTime);
              }
            }
          } catch {
            /* Bỏ qua lỗi fetch schedules */
          }
        }

        // 2. Quét thêm từ meet-classes (lớp Meet nhóm)
        try {
          const meetRes = await mobileApiRequest<{ data?: any[] }>('/meet-classes/mine');
          const meetList = Array.isArray(meetRes?.data) ? meetRes.data : [];
          for (const m of meetList) {
            const id = String(m._id || m.id || '');
            if (!id || String(m.status) === 'cancelled') continue;
            const mDay = vnDateKeyFromInput(m.day);
            const inWindow = isMeetJoinWindow({
              day: mDay,
              startTime: m.startTime,
              endTime: m.endTime,
              nowDay: clock.day,
              nowMinutes: clock.minutes,
              earlyMinutes: 0,
            });
            const row: AlertClassItem = {
              id,
              scheduleId: id,
              course: m.title || 'Lớp học trực tuyến',
              title: meetLessonName(m),
              day: mDay,
              startTime: m.startTime || '',
              endTime: m.endTime || '',
              linkHoc: resolveMeetJoinLink(
                m.linkHoc,
                m.meetingUrl,
              ),
              personInfo: '',
              isLive: false,
            };
            if (inWindow) {
              row.isLive = isMeetLiveNow({
                day: mDay,
                startTime: m.startTime,
                endTime: m.endTime,
                nowDay: clock.day,
                nowMinutes: clock.minutes,
              });
              if (isDismissed(row)) continue;
              candidates.push(row);
            } else if (mDay === todayStr) {
              trackUpcomingStart(row, mDay, row.startTime);
            }
          }
        } catch {
          /* Bỏ qua lỗi fetch meet-classes */
        }

        if (!active) return;

        if (Number.isFinite(nextStartMs) && nextStartMs > nowServerMs) {
          const delayMs = Math.min(Math.max(250, nextStartMs - nowServerMs + 250), 60 * 60 * 1000);
          nextStartTimerRef.current = setTimeout(() => {
            if (active) void tick();
          }, delayMs);
        }

        if (candidates.length > 0) {
          candidates.sort((a, b) => (b.isLive ? 1 : 0) - (a.isLive ? 1 : 0));
          const target = candidates[0];
          setItem((current) => {
            if (current && sameMeetAlert(current, target)) {
              return {
                ...current,
                ...target,
                id: current.id,
                linkHoc: resolveMeetJoinLink(target.linkHoc),
              };
            }
            return current || target;
          });
        } else {
          setItem((current) => {
            if (!current) return null;
            return isMeetJoinWindow({
              day: current.day,
              startTime: current.startTime,
              endTime: current.endTime,
              nowDay: clock.day,
              nowMinutes: clock.minutes,
              earlyMinutes: 0,
            })
              ? current
              : null;
          });
        }
      } catch {
        /* Bỏ qua lỗi */
      }
    };

    tickRef.current = tick;
    void tick();
    const timer = setInterval(() => {
      void tick();
    }, 15000);
    return () => {
      active = false;
      tickRef.current = null;
      if (nextStartTimerRef.current) {
        clearTimeout(nextStartTimerRef.current);
        nextStartTimerRef.current = null;
      }
      clearInterval(timer);
    };
  }, [ready, role, isTeacher, skipSchedulesApi, userIdKey]);

  useEffect(() => {
    if (!item) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') setClockTick(Date.now());
    }, 15000);
    return () => clearInterval(timer);
  }, [item?.id]);

  // Âm thanh chuông báo
  useEffect(() => {
    if (!item) {
      const p = playerRef.current;
      if (p) {
        p.pause();
        void p.seekTo(0).catch(() => { });
      }
      return undefined;
    }
    if (isFreePortal) {
      const p = playerRef.current;
      if (p) {
        p.pause();
        void p.seekTo(0).catch(() => { });
      }
      void playDewNotificationSound();
      const dewReminderTimer = setInterval(() => {
        if (AppState.currentState === 'active') void playDewNotificationSound();
      }, 3500);
      return () => {
        clearInterval(dewReminderTimer);
      };
    }
    let stopped = false;
    getMobileSoundEnabled()
      .then((enabled) => {
        if (stopped || !enabled) return;
        if (!playerRef.current) {
          playerRef.current = createAudioPlayer(require('../assets/audio/notification.wav'));
        }
        const p = playerRef.current;
        p.loop = true;
        return p.seekTo(0).then(() => {
          if (!stopped) p.play();
        });
      })
      .catch(() => { });
    return () => {
      stopped = true;
      const p = playerRef.current;
      if (p) {
        p.pause();
        void p.seekTo(0).catch(() => { });
      }
    };
  }, [item?.id, isFreePortal]);

  const handleClose = (durationMs: number) => {
    if (item) rememberDismissed(item, durationMs);
    const p = playerRef.current;
    if (p) {
      p.pause();
      void p.seekTo(0).catch(() => { });
    }
    setItem(null);
  };

  if (!item) return null;
  void clockTick;
  const clock = vnScheduleClock();
  const link = ensureHttpUrl(resolveMeetJoinLink(item.linkHoc));
  const untilStart = minutesUntilMeetStart(item.startTime, clock.minutes);
  const effectiveLive = item.isLive || untilStart <= 0;
  const kickerText = meetAlertKicker({
    isLive: effectiveLive,
    isTeacher,
    minutesUntilStart: untilStart,
  });
  const quietMs = meetAlertDismissMs(item, clock.minutes);
  const localRange = formatLocalEquivalentRange(item.day, item.startTime, item.endTime);

  const actionText = isTeacher
    ? 'Vào lớp dạy ngay'
    : (effectiveLive ? 'Vào học ngay' : 'Vào lớp ngay');

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => handleClose(quietMs)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Pressable
            onPress={() => handleClose(quietMs)}
            style={styles.close}
            accessibilityRole="button"
            accessibilityLabel="Đóng"
          >
            <X size={18} color="#475569" />
          </Pressable>

          <Text style={styles.kicker}>{kickerText}</Text>
          <Text style={styles.title} numberOfLines={2}>{item.title}</Text>

          {item.personInfo ? (
            <View style={styles.personBadge}>
              <User size={14} color={brandScale[600]} />
              <Text style={styles.personText}>{item.personInfo}</Text>
            </View>
          ) : null}

          <View style={styles.metaRow}>
            <Clock size={16} color={brandScale[600]} />
            <Text style={styles.meta}>{item.startTime}{item.endTime ? ` – ${item.endTime}` : ''} (Giờ VN)</Text>
          </View>
          {localRange ? (
            <Text style={styles.localMeta}>Giờ tại nơi bạn ở: {localRange}</Text>
          ) : null}

          <View style={styles.metaRow}>
            <Calendar size={16} color={brandScale[600]} />
            <Text style={styles.meta}>{dayLabel(item.day)}</Text>
          </View>

          {link ? (
            <DuoButton
              variant="primary"
              text={actionText}
              icon={<Video size={16} color="#FFFFFF" />}
              onPress={() => {
                handleClose(quietMs);
                void Linking.openURL(link);
              }}
              style={styles.join}
            />
          ) : (
            <Text style={styles.nolink}>Buổi học trực tuyến chưa có link Meet</Text>
          )}

          <Pressable onPress={() => handleClose(MEET_ALERT_SNOOZE_MS)} accessibilityRole="button" style={styles.laterPress}>
            <Text style={styles.later}>Để sau (nhắc lại sau 5 phút)</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
  },
  card: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 20,
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  close: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kicker: {
    color: brandScale[600],
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingHorizontal: 28,
  },
  title: {
    marginTop: 6,
    marginBottom: 8,
    color: '#0F172A',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 28,
  },
  personBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  personText: {
    color: brandScale[700],
    fontSize: 13,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  meta: {
    color: '#1E293B',
    fontSize: 14,
    fontWeight: '700',
  },
  localMeta: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  join: {
    alignSelf: 'stretch',
    marginTop: 18,
  },
  nolink: {
    marginTop: 14,
    color: '#D97706',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  laterPress: {
    marginTop: 12,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  later: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
});
