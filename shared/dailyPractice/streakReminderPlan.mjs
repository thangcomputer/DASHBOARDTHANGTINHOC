/**
 * Lịch nhắc nhở giữ chuỗi thông minh theo giờ Việt Nam (UTC+7):
 * - 20:00 VN: Nhắc nhẹ hoàn thành bài ngắn 5 phút
 * - 22:00 VN: Nhắc khẩn cấp bảo vệ chuỗi Streak trước 00:00
 * Nếu học viên đã hoàn thành bài trong ngày (playedToday = true) -> không nhắc trong ngày đó.
 * daysAhead: hẹn sẵn thêm vài ngày sau (mỗi ngày một lần lúc 20:00), để hôm nào không mở app vẫn được nhắc.
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export const SMART_STREAK_REMINDER_STORAGE_KEY = 'dewskill_smart_streak_notif_ids';

export function computeSmartStreakReminders({
  playedToday = false,
  streak = 0,
  iceShields = 0,
  nowMs = Date.now(),
  daysAhead = 0,
  brandName = 'GiaSuTinHoc24h',
} = {}) {
  const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const currentStreak = Math.max(0, Math.floor(Number(streak) || 0));
  const safeDaysAhead = Math.max(0, Math.min(7, Math.floor(Number(daysAhead) || 0)));
  const safeShields = Math.max(0, Math.floor(Number(iceShields) || 0));

  const vnDate = new Date(safeNow + VN_OFFSET_MS);
  const vnYear = vnDate.getUTCFullYear();
  const vnMonth = vnDate.getUTCMonth();
  const vnDay = vnDate.getUTCDate();

  // Chưa học hôm nay thì sang ngày mai chuỗi có thể đã đứt, nên không hứa giữ chuỗi cũ.
  const slotsFor = (safeStreak) => [
    {
      slotId: 'evening_20',
      hour: 20,
      minute: 0,
      title: safeStreak > 0
        ? `Giữ chuỗi ${safeStreak} ngày cùng ${brandName}!`
        : `5 phút luyện tập buổi tối cùng ${brandName}`,
      body: safeStreak > 0
        ? 'Chỉ cần làm 1 bài ngắn 3–5 phút hôm nay để không đứt chuỗi học của bạn.'
        : 'Hoàn thành 1 bài luyện tập nhỏ để mở khóa chuỗi Streak ngày đầu tiên ngay tối nay!',
    },
    {
      slotId: 'last_call_22',
      hour: 22,
      minute: 0,
      title: safeStreak > 0
        ? `Sắp hết ngày! Bảo vệ chuỗi ${safeStreak} ngày`
        : 'Nhắc cuối ngày · Đừng bỏ lỡ XP hôm nay',
      body: safeStreak > 0
        ? (safeShields > 0
          ? `Còn 2 tiếng nữa qua ngày mới! Làm ngay 1 bài để giữ chuỗi ${safeStreak} ngày (bạn đang có ${safeShields} Khiên Băng dự phòng).`
          : `Chỉ còn 2 tiếng trước 00:00! Vào luyện ngay 1 bài để bảo vệ chuỗi ${safeStreak} ngày liên tiếp.`)
        : 'Chỉ 3 phút trước khi ngủ để tích lũy XP và giữ nhịp học mỗi ngày nhé!',
    },
  ];

  const reminders = [];
  for (let dayOffset = playedToday ? 1 : 0; dayOffset <= safeDaysAhead; dayOffset += 1) {
    const keepsStreak = dayOffset === 0 || (playedToday && dayOffset === 1);
    const daySlots = slotsFor(keepsStreak ? currentStreak : 0);
    for (const slot of dayOffset === 0 ? daySlots : daySlots.slice(0, 1)) {
      const targetUtcMs = Date.UTC(vnYear, vnMonth, vnDay + dayOffset, slot.hour, slot.minute, 0, 0) - VN_OFFSET_MS;
      const secondsDelay = Math.floor((targetUtcMs - safeNow) / 1000);
      if (secondsDelay >= 60) {
        reminders.push({
          slotId: slot.slotId,
          dayOffset,
          hour: slot.hour,
          minute: slot.minute,
          secondsDelay,
          title: slot.title,
          body: slot.body,
        });
      }
    }
  }

  return {
    shouldSchedule: reminders.length > 0,
    reminders,
  };
}
