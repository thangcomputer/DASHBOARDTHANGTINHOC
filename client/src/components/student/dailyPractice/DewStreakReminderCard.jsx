import React, { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2 } from 'lucide-react';
import {
  disableWebStreakReminder,
  enableWebStreakReminder,
  getWebStreakReminderStatus,
  scheduleInTabStreakReminder,
} from '../../../utils/dewStreakReminder';
import { gameSounds } from '../../../utils/sound';
import { useToast } from '../../../utils/useToast';

export default function DewStreakReminderCard({ stats, compact = false }) {
  const toast = useToast();
  const [status, setStatus] = useState(() => getWebStreakReminderStatus());
  const playedToday = Boolean(stats?.playedToday);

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
      toast.info('Đã tắt nhắc giữ chuỗi buổi tối trên trình duyệt này.');
      return;
    }
    const res = await enableWebStreakReminder();
    setStatus(getWebStreakReminderStatus());
    if (res.ok) {
      toast.success('Đã bật nhắc giữ chuỗi lúc 20:00 & 22:00!');
    } else if (res.reason) {
      toast.error(res.reason);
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
          <span className="truncate">
            {playedToday
              ? 'Đã giữ chuỗi hôm nay'
              : status.enabled
                ? 'Nhắc giữ chuỗi 20:00 & 22:00'
                : 'Nhắc giữ chuỗi lúc 20:00'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleToggle}
          className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold transition cursor-pointer ${
            status.enabled
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-700'
          }`}
        >
          {status.enabled ? 'Đang bật' : 'Bật nhắc'}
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
            <span>Nhắc giữ chuỗi 20:00</span>
          </h3>
          <p className="mt-1 text-[11.5px] font-medium leading-relaxed text-slate-500">
            {playedToday
              ? 'Hôm nay bạn đã hoàn thành bài tập rồi, không cần nhắc thêm.'
              : status.enabled
                ? 'Đang bật · Tự nhắc lúc 20:00 & 22:00 nếu bạn chưa hoàn thành bài hôm nay.'
                : 'Nhận thông báo nhắc nhẹ lúc 20:00 để không bị mất chuỗi Streak.'}
          </p>
        </div>
        {playedToday ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-black text-emerald-700 border border-emerald-200/80">
            <CheckCircle2 size={11} aria-hidden="true" />
            Xong hôm nay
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
        <span>{status.enabled ? 'Đang bật nhắc tối nay · Tắt' : 'Bật nhắc giữ chuỗi'}</span>
      </button>
    </section>
  );
}
