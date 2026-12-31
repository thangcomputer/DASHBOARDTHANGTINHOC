import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Clock, Video, Volume2, VolumeX, X } from 'lucide-react';
import meetClassApi from '../../services/meetClassApi';
import api from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import {
  formatLocalEquivalentRange,
  getServerNowMs,
  isMeetLiveNow,
  isMeetJoinWindow,
  meetLessonName,
  syncServerClock,
  vnDateKeyFromInput,
  vnScheduleClock,
  vnSlotStartMs,
  vnWeekdayLabel,
} from '../../utils/meetJoin';
import { normalizeScheduleDate } from '../../utils/scheduleTime';
import { hasRealCourseEnrollment } from '../../utils/enrollments';
import { isStudentSchedulesApiBlocked } from '../../utils/freePortalSession';
import { NOTIFICATION_SOUND_URL, isSoundMuted, setSoundMuted, unlockAudio } from '../../utils/sound';
import { playDewNotificationSound } from '../../utils/dewNotificationSounds';
import {
  MEET_ALERT_SNOOZE_MS,
  meetAlertDismissMs,
  meetAlertIds,
  meetAlertKicker,
  minutesUntilMeetStart,
  resolveMeetJoinLink,
  sameMeetAlert,
} from '../../../../shared/meetStartAlert.mjs';

const STORAGE_KEY = 'meet_start_alerted';

function readDismissed() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}');
    return typeof raw === 'object' && raw !== null ? raw : {};
  } catch {
    return {};
  }
}

function rememberDismissedKeys(ids, durationMs) {
  const map = readDismissed();
  const until = Date.now() + durationMs;
  ids.forEach((id) => {
    if (id) map[String(id)] = until;
  });
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage error */
  }
}

function isDismissed(itemOrId) {
  const map = readDismissed();
  const ids = typeof itemOrId === 'object' && itemOrId
    ? meetAlertIds(itemOrId)
    : [String(itemOrId || '')];
  return ids.some((id) => {
    const until = map[String(id)];
    return Boolean(until && Date.now() < until);
  });
}

function dayLabel(day) {
  const key = vnDateKeyFromInput(day);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return 'Hôm nay';
  const weekday = vnWeekdayLabel(key);
  const [, month, dateNum] = key.split('-');
  return weekday ? `${weekday}, ${dateNum}/${month}` : `${dateNum}/${month}`;
}

function resolveScheduleFallbackLink(scheduleRow) {
  return resolveMeetJoinLink(
    scheduleRow?.linkHoc,
    scheduleRow?.meetingUrl,
    scheduleRow?.joinClassUrl,
  );
}

/**
 * Popup giữa màn hình + chuông khi đến giờ vào lớp học / dạy học theo lịch.
 * Hỗ trợ cả Học viên (role === 'student') và Giảng viên (role === 'teacher').
 */
export default function MeetStartAlert({ role = 'student', session = null }) {
  const [item, setItem] = useState(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [mutedUi, setMutedUi] = useState(() => isSoundMuted());
  const audioRef = useRef(null);
  const tickRef = useRef(null);
  const nextStartTimerRef = useRef(null);
  const onDataRefresh = useSocket()?.onDataRefresh;
  const isFreePortal = role === 'student' && (
    session?.freePortal === true
    || session?.accountType === 'dewskill'
    || (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'))
  );
  const skipSchedulesApi = role === 'student' && (
    isStudentSchedulesApiBlocked(session ? { ...session, role } : { role })
    || (isFreePortal && !hasRealCourseEnrollment(session))
  );

  // Lắng nghe socket event 'class:reminder' từ server
  useEffect(() => {
    const onClassReminder = (e) => {
      const reminder = e?.detail;
      if (!reminder) return;
      if (reminder.serverNow != null) syncServerClock(reminder.serverNow);
      if (Number(reminder.offsetMinutes) > 0) return;
      const clock = vnScheduleClock();
      const reminderDay = vnDateKeyFromInput(reminder.day) || clock.day;
      if (reminder.startTime && !isMeetJoinWindow({
        day: reminderDay,
        startTime: reminder.startTime,
        endTime: reminder.endTime,
        nowDay: clock.day,
        nowMinutes: clock.minutes,
        earlyMinutes: 0,
      })) {
        tickRef.current?.();
        return;
      }
      const isLive = reminder.startTime ? isMeetLiveNow({
        day: reminderDay,
        startTime: reminder.startTime,
        endTime: reminder.endTime,
        nowDay: clock.day,
        nowMinutes: clock.minutes,
      }) : reminder.isLive === true;
      if (!isLive) return;
      const incoming = {
        id: String(reminder.scheduleId || reminder.id || `socket-${reminder.startTime || Date.now()}`),
        scheduleId: reminder.scheduleId ? String(reminder.scheduleId) : '',
        title: reminder.course || reminder.title || 'Buổi học trực tuyến',
        course: reminder.course || reminder.title || 'Buổi học trực tuyến',
        day: reminderDay,
        startTime: reminder.startTime || '',
        endTime: reminder.endTime || '',
        linkHoc: resolveMeetJoinLink(
          reminder.linkHoc,
          reminder.meetingUrl,
          reminder.joinClassUrl,
        ),
        personInfo: role === 'teacher' ? (reminder.studentName ? `Học viên: ${reminder.studentName}` : '') : (reminder.teacherName ? `Giảng viên: ${reminder.teacherName}` : ''),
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
        tickRef.current?.();
      }
    };

    window.addEventListener('class:live-reminder', onClassReminder);
    const cached = typeof window !== 'undefined' ? window.__lastLiveClassReminder : null;
    if (cached?.reminder && Date.now() - Number(cached.receivedAt || 0) < 90000) {
      window.__lastLiveClassReminder = null;
      onClassReminder({ detail: cached.reminder });
    }
    return () => window.removeEventListener('class:live-reminder', onClassReminder);
  }, [role, session]);

  // Quét định kỳ lịch học hôm nay từ API
  useEffect(() => {
    let active = true;

    const tick = async () => {
      if (nextStartTimerRef.current) {
        clearTimeout(nextStartTimerRef.current);
        nextStartTimerRef.current = null;
      }
      try {
        const clock = vnScheduleClock();
        const todayStr = clock.day;
        const nowServerMs = getServerNowMs();
        let nextStartMs = Number.POSITIVE_INFINITY;
        const trackUpcomingStart = (rowForKey, dayVal, startVal) => {
          const startAtMs = vnSlotStartMs(dayVal, startVal);
          if (!Number.isFinite(startAtMs) || startAtMs <= nowServerMs) return;
          if (isDismissed(rowForKey)) return;
          if (startAtMs < nextStartMs) nextStartMs = startAtMs;
        };

        // 1. Quét lịch từ Schedule (Lịch 1 kèm 1 / lịch theo khóa - lọc đúng ngày hôm nay để không bị limit cắt mất ca của GV)
        let allSch = [];
        let scheduleRows = [];
        if (!skipSchedulesApi) {
          try {
            const schRes = await api.schedules.getAll({ date: todayStr, status: 'scheduled', limit: 200 });
            allSch = Array.isArray(schRes) ? schRes : (Array.isArray(schRes?.data) ? schRes.data : []);
            scheduleRows = allSch.filter((s) => {
              const sDate = normalizeScheduleDate(s.date);
              const st = String(s.status || '').toLowerCase();
              return sDate === todayStr && st !== 'cancelled' && st !== 'no_show' && st !== 'completed';
            });
          } catch {
            /* Bỏ qua lỗi fetch schedules */
          }
        }

        // 2. Quét thêm từ MeetClass (Lớp Meet nhóm/chung nếu có)
        let meetRows = [];
        try {
          const mRes = await meetClassApi.mine();
          meetRows = Array.isArray(mRes?.data) ? mRes.data : [];
        } catch {
          /* Bỏ qua lỗi fetch meetClass */
        }

        // Gom danh sách ca học hôm nay
        const candidateItems = [];

        // Chuyển scheduleRows thành chuẩn chung
        scheduleRows.forEach((s) => {
          const id = String(s._id || s.id || '');
          if (!id) return;
          const sDay = normalizeScheduleDate(s.date);
          const inWindow = isMeetJoinWindow({
            day: sDay,
            startTime: s.startTime,
            endTime: s.endTime,
            nowDay: clock.day,
            nowMinutes: clock.minutes,
            earlyMinutes: 0,
          });

          const row = {
            id,
            scheduleId: id,
            course: s.course || s.courseName || 'Khóa học',
            title: s.title || s.course || 'Ca học theo lịch',
            day: sDay,
            startTime: s.startTime,
            endTime: s.endTime || '',
            linkHoc: resolveScheduleFallbackLink(s),
            personInfo: role === 'teacher'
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
            if (isDismissed(row)) return;
            candidateItems.push(row);
          } else {
            trackUpcomingStart(row, sDay, s.startTime);
          }
        });

        // Chuyển meetRows thành chuẩn chung
        meetRows.forEach((m) => {
          const id = String(m._id || m.id || '');
          if (!id || String(m.status) === 'cancelled') return;
          const mDay = vnDateKeyFromInput(m.day);
          const inWindow = isMeetJoinWindow({
            day: mDay,
            startTime: m.startTime,
            endTime: m.endTime,
            nowDay: clock.day,
            nowMinutes: clock.minutes,
            earlyMinutes: 0,
          });

          const row = {
            id,
            scheduleId: id,
            course: m.title || 'Lớp học trực tuyến',
            title: meetLessonName(m),
            day: mDay,
            startTime: m.startTime,
            endTime: m.endTime || '',
            linkHoc: resolveMeetJoinLink(m.linkHoc),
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
            if (isDismissed(row)) return;
            candidateItems.push(row);
          } else if (mDay === todayStr) {
            trackUpcomingStart(row, mDay, m.startTime);
          }
        });

        if (active && Number.isFinite(nextStartMs) && nextStartMs > nowServerMs) {
          const delayMs = Math.min(Math.max(250, nextStartMs - nowServerMs + 250), 60 * 60 * 1000);
          nextStartTimerRef.current = setTimeout(() => {
            if (active) void tick();
          }, delayMs);
        }

        // Tìm ca học ưu tiên nhất (ưu tiên ca đang diễn ra isLive trước)
        if (candidateItems.length > 0 && active) {
          candidateItems.sort((a, b) => (b.isLive ? 1 : 0) - (a.isLive ? 1 : 0));
          const target = candidateItems[0];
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
        } else if (active) {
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
        /* Im lặng khi mất kết nối */
      }
    };

    tickRef.current = tick;
    tick();
    const timer = setInterval(tick, 15000); // Quét định kỳ 15s + hẹn giờ chính xác tới HH:mm:00 VN
    const onVisibleOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibleOrFocus);
    window.addEventListener('focus', onVisibleOrFocus);
    const unsubRefresh = typeof onDataRefresh === 'function'
      ? onDataRefresh((payload) => {
        const type = String(payload?.type || '').toLowerCase();
        if (!type || type.includes('schedule') || type.includes('meet')) {
          tick();
        }
      })
      : null;
    return () => {
      active = false;
      tickRef.current = null;
      if (nextStartTimerRef.current) {
        clearTimeout(nextStartTimerRef.current);
        nextStartTimerRef.current = null;
      }
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
      window.removeEventListener('focus', onVisibleOrFocus);
      unsubRefresh?.();
    };
  }, [role, skipSchedulesApi, session, onDataRefresh]);

  // Âm thanh chuông báo khi popup hiện (hỗ trợ retry sau gesture nếu trình duyệt chặn autoplay)
  useEffect(() => {
    setSoundBlocked(false);
    setMutedUi(isSoundMuted());
    if (!item) return undefined;
    if (isFreePortal) {
      playDewNotificationSound();
      const repeatTimer = window.setInterval(() => {
        playDewNotificationSound();
      }, 3500);
      return () => {
        window.clearInterval(repeatTimer);
      };
    }
    if (isSoundMuted()) return undefined;
    unlockAudio();
    const audio = new Audio(NOTIFICATION_SOUND_URL);
    audio.loop = true;
    audio.volume = 0.85;
    audioRef.current = audio;

    let cancelled = false;
    let cleanupGestureRetry = null;
    const attachGestureRetry = () => {
      if (cleanupGestureRetry || cancelled) return;
      const retryPlay = () => {
        if (cancelled) return;
        unlockAudio();
        void audio.play().then(() => {
          if (!cancelled) setSoundBlocked(false);
          cleanupGestureRetry?.();
        }).catch(() => {});
      };
      window.addEventListener('pointerdown', retryPlay, { passive: true });
      window.addEventListener('keydown', retryPlay, { passive: true });
      cleanupGestureRetry = () => {
        window.removeEventListener('pointerdown', retryPlay);
        window.removeEventListener('keydown', retryPlay);
        cleanupGestureRetry = null;
      };
    };

    audio.play()
      .then(() => {
        if (!cancelled) setSoundBlocked(false);
      })
      .catch(() => {
        if (cancelled) return;
        playDewNotificationSound();
        setSoundBlocked(true);
        attachGestureRetry();
      });

    return () => {
      cancelled = true;
      cleanupGestureRetry?.();
      audio.pause();
      audioRef.current = null;
    };
  }, [item?.id, isFreePortal]);

  if (!item) return null;

  const stopAlert = (durationMs) => {
    setSoundBlocked(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    rememberDismissedKeys(meetAlertIds(item), durationMs);
    setItem(null);
  };

  const enableRingSound = () => {
    unlockAudio();
    if (mutedUi) {
      setSoundMuted(false);
      setMutedUi(false);
    }
    if (!audioRef.current) {
      const audio = new Audio(NOTIFICATION_SOUND_URL);
      audio.loop = true;
      audio.volume = 0.85;
      audioRef.current = audio;
    }
    audioRef.current.play()
      .then(() => setSoundBlocked(false))
      .catch(() => {
        playDewNotificationSound();
      });
  };

  const closeQuiet = () => {
    stopAlert(meetAlertDismissMs(item, vnScheduleClock().minutes));
  };

  const snoozeFive = () => {
    stopAlert(MEET_ALERT_SNOOZE_MS);
  };

  const onJoin = () => {
    stopAlert(meetAlertDismissMs(item, vnScheduleClock().minutes));
  };

  const link = resolveMeetJoinLink(item.linkHoc);
  const isTeacher = role === 'teacher';
  const untilStart = minutesUntilMeetStart(item.startTime, vnScheduleClock().minutes);
  const kicker = meetAlertKicker({ isLive: item.isLive, isTeacher, minutesUntilStart: untilStart });
  const localRange = formatLocalEquivalentRange(item.day, item.startTime, item.endTime);

  return (
    <div className="meet-start-alert" role="dialog" aria-modal="true" aria-labelledby="meet-start-alert-title">
      <button type="button" className="meet-start-alert__backdrop" aria-label="Đóng cảnh báo" onClick={closeQuiet} />
      <div className="meet-start-alert__card">
        <button type="button" className="meet-start-alert__close" onClick={closeQuiet} aria-label="Đóng">
          <X size={18} />
        </button>

        <p className="meet-start-alert__kicker">
          {kicker}
        </p>

        <h2 id="meet-start-alert-title" className="meet-start-alert__title">
          {item.course || item.title}
        </h2>

        <p className="meet-start-alert__meta">
          <Clock size={16} className="text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{item.startTime} {item.endTime ? `– ${item.endTime}` : ''} (Giờ VN)</span>
        </p>
        {localRange ? (
          <p className="text-[11px] font-semibold text-slate-500 -mt-1">
            Giờ tại nơi bạn ở: {localRange}
          </p>
        ) : null}

        <p className="meet-start-alert__meta">
          <Calendar size={16} className="text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{dayLabel(item.day)}</span>
        </p>

        {item.personInfo ? (
          <p className="mt-1 text-xs font-bold text-slate-600 bg-slate-50 py-1 px-3 rounded-lg inline-block border border-slate-200/60">
            {item.personInfo}
          </p>
        ) : null}

        <div className="meet-start-alert__actions mt-4">
          {link ? (
            <a
              className="meet-start-alert__join bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm py-2.5 px-4 rounded-xl shadow-md transition flex items-center justify-center gap-2"
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onJoin}
            >
              <Video size={18} aria-hidden="true" />
              <span>{isTeacher ? 'Vào lớp dạy ngay' : 'Vào lớp ngay'}</span>
            </a>
          ) : isTeacher ? (
            <a
              className="meet-start-alert__join bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm py-2.5 px-4 rounded-xl shadow-md transition flex items-center justify-center gap-2"
              href="/teacher/students"
              onClick={(e) => {
                e.preventDefault();
                closeQuiet();
                window.location.assign('/teacher/students');
              }}
            >
              <Video size={18} aria-hidden="true" />
              <span>Cấu hình link &amp; vào lớp</span>
            </a>
          ) : (
            <p className="meet-start-alert__nolink text-xs font-semibold text-amber-600 bg-amber-50 py-2 px-3 rounded-lg border border-amber-200">
              Buổi học này chưa được cấu hình đường link vào lớp
            </p>
          )}
          {(soundBlocked || mutedUi) && !isFreePortal ? (
            <button
              type="button"
              onClick={enableRingSound}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
            >
              {mutedUi ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
              <span>{mutedUi ? 'Đang tắt tiếng — bấm để bật chuông' : 'Trình duyệt chặn tự phát — bấm để kêu chuông'}</span>
            </button>
          ) : null}
          <button
            type="button"
            className="meet-start-alert__later text-xs font-bold text-slate-500 hover:text-slate-700 py-1.5 transition"
            onClick={snoozeFive}
          >
            Nhắc lại sau 5 phút
          </button>
        </div>
      </div>
    </div>
  );
}
