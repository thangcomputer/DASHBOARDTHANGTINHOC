import { computeSmartStreakReminders } from '../../../shared/dailyPractice/streakReminderPlan.mjs';

export const WEB_STREAK_REMINDER_KEY = 'dewskill_web_streak_reminder_enabled';

export function isWebStreakReminderSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getWebStreakReminderOptIn() {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(WEB_STREAK_REMINDER_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getWebStreakReminderStatus() {
  const supported = isWebStreakReminderSupported();
  const permission = supported ? Notification.permission : 'unsupported';
  const optedIn = getWebStreakReminderOptIn();
  return {
    supported,
    permission,
    enabled: supported && optedIn && permission === 'granted',
    optedIn,
  };
}

export async function enableWebStreakReminder() {
  if (!isWebStreakReminderSupported()) {
    return { ok: false, reason: 'Trình duyệt chưa hỗ trợ thông báo nền.' };
  }
  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    try {
      localStorage.setItem(WEB_STREAK_REMINDER_KEY, 'false');
    } catch { /* ignore */ }
    return { ok: false, reason: 'Bạn chưa cấp quyền thông báo cho trình duyệt.' };
  }
  try {
    localStorage.setItem(WEB_STREAK_REMINDER_KEY, 'true');
  } catch { /* ignore */ }
  return { ok: true, reason: '' };
}

export function disableWebStreakReminder() {
  try {
    localStorage.setItem(WEB_STREAK_REMINDER_KEY, 'false');
  } catch { /* ignore */ }
}

/**
 * Hẹn lịch nhắc ngay trong phiên trình duyệt nếu học viên đã bật opt-in và chưa học hôm nay.
 */
export function scheduleInTabStreakReminder({ playedToday = false, streak = 0, iceShields = 0 } = {}) {
  const status = getWebStreakReminderStatus();
  if (!status.enabled || playedToday) return () => {};
  const plan = computeSmartStreakReminders({ playedToday, streak, iceShields });
  if (!plan.shouldSchedule || !plan.reminders.length) return () => {};

  const timers = plan.reminders
    .filter((slot) => slot.secondsDelay > 0 && slot.secondsDelay <= 8 * 3600)
    .map((slot) => window.setTimeout(() => {
      try {
        if (Notification.permission === 'granted') {
          new Notification(slot.title, { body: slot.body, tag: `dew-streak-${slot.slotId}` });
        }
      } catch { /* ignore */ }
    }, slot.secondsDelay * 1000));

  return () => {
    timers.forEach((id) => window.clearTimeout(id));
  };
}
