/**
 * Tiện ích Giải đấu Tuần (Weekly League) chuẩn Duolingo:
 * - 5 bậc hạng: Đồng -> Bạc -> Vàng -> Bạch kim -> Kim cương
 * - Mốc phân tách Vùng thăng hạng (xanh) & Vùng cần giữ hạng (đỏ)
 * - Đếm ngược kết thúc giải đấu lúc Chủ nhật 23:59 giờ Việt Nam (UTC+7)
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export const WEEKLY_LEAGUE_TIERS = [
  { key: 'bronze', name: 'Đồng', minMinutes: 0 },
  { key: 'silver', name: 'Bạc', minMinutes: 60 },
  { key: 'gold', name: 'Vàng', minMinutes: 120 },
  { key: 'platinum', name: 'Bạch kim', minMinutes: 210 },
  { key: 'diamond', name: 'Kim cương', minMinutes: 300 },
];

/**
 * Tính vị trí chèn dải phân cách Vùng thăng hạng & Vùng cần giữ hạng theo số dòng hiển thị.
 */
export function getLeagueZoneDividers(totalRows = 0) {
  const count = Math.max(0, Math.floor(Number(totalRows) || 0));
  if (count < 4) {
    return {
      promoteCount: 0,
      promoteAfterIndex: -1,
      demoteBeforeIndex: -1,
    };
  }
  if (count < 6) {
    return {
      promoteCount: 2,
      promoteAfterIndex: 1,
      demoteBeforeIndex: -1,
    };
  }
  if (count < 10) {
    return {
      promoteCount: 3,
      promoteAfterIndex: 2,
      demoteBeforeIndex: count - 2,
    };
  }
  return {
    promoteCount: 5,
    promoteAfterIndex: 4,
    demoteBeforeIndex: count - 3,
  };
}

/**
 * Đếm ngược tới 23:59:59 Chủ nhật theo giờ Việt Nam (UTC+7).
 */
export function formatWeeklyLeagueCountdown(nowMs = Date.now()) {
  const safeNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const vnDate = new Date(safeNow + VN_OFFSET_MS);
  const vnDay = vnDate.getUTCDay(); // 0 = Sunday, 1 = Monday...
  const daysUntilSunday = (7 - vnDay) % 7;

  const endSundayVnMs = Date.UTC(
    vnDate.getUTCFullYear(),
    vnDate.getUTCMonth(),
    vnDate.getUTCDate() + daysUntilSunday,
    23,
    59,
    59,
    999,
  );
  const targetUtcMs = endSundayVnMs - VN_OFFSET_MS;
  const diffMs = Math.max(0, targetUtcMs - safeNow);
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const daysLeft = Math.floor(totalMinutes / (24 * 60));
  const hoursLeft = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutesLeft = totalMinutes % 60;

  let label = '';
  if (daysLeft > 0) {
    label = hoursLeft > 0 ? `Còn ${daysLeft} ngày ${hoursLeft} giờ` : `Còn ${daysLeft} ngày`;
  } else if (hoursLeft > 0) {
    label = `Còn ${hoursLeft} giờ ${minutesLeft} phút`;
  } else {
    label = `Còn ${minutesLeft} phút`;
  }

  return {
    daysLeft,
    hoursLeft,
    minutesLeft,
    urgent: totalMinutes <= 12 * 60,
    label,
  };
}

/** Thứ hạng tuần để ghi ngay trên dòng thu gọn ở Trang chủ; chưa có hạng thì trả null. */
export function weeklyRankOf(board) {
  const rank = Number(board?.me?.rank) || 0;
  if (rank < 1) return null;
  return { rank, total: Math.max(rank, Number(board?.participants) || 0) };
}
