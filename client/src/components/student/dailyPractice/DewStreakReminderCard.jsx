import React, { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2 } from 'lucide-react';
import {
  WEB_STREAK_REMINDER_KEY,
  disableWebStreakReminder,
  enableWebStreakReminder,
  getWebStreakReminderStatus,
  scheduleInTabStreakReminder,
} from '../../../utils/dewStreakReminder';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import { gameSounds } from '../../../utils/sound';
import { useToast } from '../../../utils/useToast';
import { useLanguage } from '../../../context/LanguageContext';

export default function DewStreakReminderCard({ stats, compact = false }) {
  const toast = useToast();
  const { t, tr } = useLanguage();
  const [status, setStatus] = useState(() => getWebStreakReminderStatus());
  const playedToday = Boolean(stats?.playedToday);
  const serverReminder = stats?.streakReminderEnabled;

  useEffect(() => {
    if (typeof serverReminder !== 'boolean') return;
    if (serverReminder === false) {
      disableWebStreakReminder();
      setStatus(getWebStreakReminderStatus());
      return;
    }
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        localStorage.setItem(WEB_STREAK_REMINDER_KEY, 'true');
      } catch { /* ignore */ }
      setStatus(getWebStreakReminderStatus());
    }
  }, [serverReminder]);

  useEffect(() => {
    const cleanup = scheduleInTabStreakReminder({
      playedToday: Boolean(stats?.playedToday),
      streak: Number(stats?.streak) || 0,
      iceShields: Number(stats?.iceShields) || 0,
    });
    return cleanup;
  }, [stats?.playedToday, stats?.streak, stats?.iceShields, status.enabled]);

  if (!status.supported) return null;

  const handleToggle = async () => {
    gameSounds.tap();
    if (status.enabled) {
      disableWebStreakReminder();
      setStatus(getWebStreakReminderStatus());
      void dailyPracticeApi.student.updatePreferences({ streakReminderEnabled: false }).catch(() => {});
      toast.info(t('Đã tắt nhắc giữ chuỗi buổi tối (đồng bộ Web & Mobile).', 'Evening streak reminders are off (synced across Web & Mobile).'));
      return;
    }
    const res = await enableWebStreakReminder();
    setStatus(getWebStreakReminderStatus());
    if (res.ok) {
      void dailyPracticeApi.student.updatePreferences({ streakReminderEnabled: true }).catch(() => {});
      toast.success(t('Đã bật nhắc giữ chuỗi lúc 20:00 & 22:00!', 'Streak reminders are on for 8:00 PM and 10:00 PM!'));
    } else if (res.reason) {
      toast.error(tr(res.reason));
    }
  };

  if (compact) {
    return (
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          {status.enabled ? (
            <Bell size={13} className="shrink-0 text-emerald-600" aria-hidden="true" />
          ) : (
            <BellOff size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
          )}
          <span className="truncate text-[10.5px] sm:text-[11px]">
            {playedToday
              ? t('Đã giữ chuỗi hôm nay', 'Streak maintained today')
              : status.enabled
                ? t('Nhắc chuỗi 20:00 & 22:00', 'Streak reminders at 8:00 PM & 10:00 PM')
                : t('Nhắc giữ chuỗi 20:00', 'Streak reminder at 8:00 PM')}
          </span>
        </div>
        <button
          type="button"
          onClick={handleToggle}
          className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold outline-none transition cursor-pointer ${
            status.enabled
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 focus-visible:ring-2 focus-visible:ring-emerald-500/35'
              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-700 focus-visible:ring-2 focus-visible:ring-slate-300'
          }`}
        >
          {status.enabled ? t('Đang bật', 'On') : t('Bật nhắc', 'Enable reminder')}
        </button>
      </div>
    );
  }

  return (
    <section className="dew-card p-4">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            {status.enabled ? (
              <Bell size={15} className="shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <BellOff size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
            )}
            <span>{t('Nhắc giữ chuỗi 20:00', 'Streak reminder at 8:00 PM')}</span>
          </h3>
          <p className="mt-1 text-[11.5px] font-medium leading-relaxed text-slate-500">
            {playedToday
              ? t('Hôm nay bạn đã hoàn thành bài tập rồi, không cần nhắc thêm.', 'You have completed today’s practice, so no reminder is needed.')
              : status.enabled
                ? t('Đang bật · Tự nhắc lúc 20:00 & 22:00 nếu bạn chưa hoàn thành bài hôm nay.', 'On · We’ll remind you at 8:00 PM and 10:00 PM if you have not practiced today.')
                : t('Nhận thông báo nhắc nhẹ lúc 20:00 để không bị mất chuỗi Streak.', 'Get a gentle reminder at 8:00 PM so you do not lose your streak.')}
          </p>
        </div>
        {playedToday ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-black text-emerald-700 border border-emerald-200/80">
            <CheckCircle2 size={11} aria-hidden="true" />
            {t('Xong hôm nay', 'Done today')}
          </span>
        ) : null}
      </div>

      <button
        type="button"
        onClick={handleToggle}
        className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border py-2 text-xs font-extrabold transition cursor-pointer ${
          status.enabled
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800'
        }`}
      >
        {status.enabled ? <Bell size={13} aria-hidden="true" /> : <BellOff size={13} aria-hidden="true" />}
        <span>{status.enabled
          ? t('Đang bật nhắc tối nay · Tắt', 'Reminder on for tonight · Turn off')
          : t('Bật nhắc giữ chuỗi', 'Enable streak reminders')}</span>
      </button>
    </section>
  );
}
