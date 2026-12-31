/** Giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7, không đổi DST). */
export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Đúng giờ bắt đầu (0 phút sớm) theo giờ VN mới mở popup / báo vào lớp. */
export const MEET_JOIN_EARLY_MINUTES = 0;

const VN_WEEKDAYS = [
  'Chủ nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

const MIN_VALID_SERVER_MS = 1_577_836_800_000; // 2020-01-01T00:00:00Z
let serverClockOffsetMs = 0;

export function syncServerClock(serverNowMs?: unknown, roundTripMs = 0) {
  const parsed = Number(serverNowMs);
  if (!Number.isFinite(parsed) || parsed < MIN_VALID_SERVER_MS) return;
  const rtt = Number(roundTripMs);
  const adjustedServerMs = Number.isFinite(rtt) && rtt > 0 && rtt < 30_000
    ? parsed + Math.round(rtt / 2)
    : parsed;
  serverClockOffsetMs = adjustedServerMs - Date.now();
}

export function getServerNowMs() {
  return Date.now() + serverClockOffsetMs;
}

export function resetServerClockOffset() {
  serverClockOffsetMs = 0;
}

export function clockMinutes(value?: string) {
  const [hour, minute] = String(value || '').split(':').map(Number);
  if (!Number.isFinite(hour)) return 0;
  return hour * 60 + (Number.isFinite(minute) ? minute : 0);
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

/** Tính ngày/giờ hiện tại theo UTC+7 hoàn toàn bằng toán UTC (an toàn trên Hermes & mọi múi giờ). */
export function vnScheduleClock(date?: Date | number | null) {
  const ms = date !== undefined && date !== null
    ? (date instanceof Date ? date.getTime() : Number(date))
    : getServerNowMs();
  const safeMs = Number.isFinite(ms) ? ms : getServerNowMs();
  const vn = new Date(safeMs + VN_OFFSET_MS);
  const year = vn.getUTCFullYear();
  const month = vn.getUTCMonth() + 1;
  const day = vn.getUTCDate();
  const hour = vn.getUTCHours();
  const minute = vn.getUTCMinutes();
  const second = vn.getUTCSeconds();
  return {
    day: `${year}-${pad2(month)}-${pad2(day)}`,
    minutes: hour * 60 + minute,
    seconds: second,
  };
}

/** Chuẩn hóa chuỗi/Date lịch về YYYY-MM-DD theo giờ VN (UTC+7). */
export function vnDateKeyFromInput(raw?: unknown): string {
  if (raw == null || raw === '') return '';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const d = new Date(trimmed);
    if (Number.isNaN(d.getTime())) return '';
    return vnScheduleClock(d).day;
  }
  const d = raw instanceof Date ? raw : new Date(raw as string | number);
  if (Number.isNaN(d.getTime())) return '';
  return vnScheduleClock(d).day;
}

/** UTC epoch ms của mốc (day YYYY-MM-DD, startTime HH:mm) hiểu theo giờ VN (UTC+7). */
export function vnSlotStartMs(day?: string, startTime?: string): number {
  const dayStr = vnDateKeyFromInput(day);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr);
  if (!m) return Number.NaN;
  const t = /^(\d{1,2}):(\d{2})/.exec(String(startTime || '').trim());
  if (!t) return Number.NaN;
  const hour = Number(t[1]);
  const minute = Number(t[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return Number.NaN;
  }
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hour - 7, minute, 0, 0);
}

/** Thứ tiếng Việt cho ngày YYYY-MM-DD (không dùng Intl). */
export function vnWeekdayLabel(day?: string): string {
  const dayStr = vnDateKeyFromInput(day);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr);
  if (!m) return '';
  const dow = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return VN_WEEKDAYS[dow] || '';
}

/** Nếu thiết bị không ở múi giờ VN (UTC+7), trả về khung giờ tương đương theo giờ địa phương. */
export function formatLocalEquivalentRange(day?: string, startTime?: string, endTime?: string): string {
  if (new Date().getTimezoneOffset() === -420) return '';
  const startMs = vnSlotStartMs(day, startTime);
  if (!Number.isFinite(startMs)) return '';
  const sDate = new Date(startMs);
  const localStartDay = `${sDate.getFullYear()}-${pad2(sDate.getMonth() + 1)}-${pad2(sDate.getDate())}`;
  const fmtHm = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const startLabel = fmtHm(sDate);
  const vnDay = vnDateKeyFromInput(day);
  const daySuffix = localStartDay !== vnDay
    ? ` (ngày ${pad2(sDate.getDate())}/${pad2(sDate.getMonth() + 1)})`
    : '';
  if (!endTime) return `${startLabel}${daySuffix}`;
  const endMs = vnSlotStartMs(day, endTime);
  if (!Number.isFinite(endMs)) return `${startLabel}${daySuffix}`;
  const eDate = new Date(endMs);
  return `${startLabel} – ${fmtHm(eDate)}${daySuffix}`;
}

export function isMeetJoinWindow({
  day,
  startTime,
  endTime,
  nowDay,
  nowMinutes,
  earlyMinutes = MEET_JOIN_EARLY_MINUTES,
}: {
  day?: string;
  startTime?: string;
  endTime?: string;
  nowDay: string;
  nowMinutes: number;
  earlyMinutes?: number;
}) {
  if (!day || day !== nowDay) return false;
  const start = clockMinutes(startTime);
  const end = clockMinutes(endTime) || start + 60;
  return nowMinutes >= start - earlyMinutes && nowMinutes < end;
}

/** Tên buổi HV thấy: ghi chú admin/GV, không dùng nhãn mặc định «Học Meet». */
export function meetLessonName(row?: { note?: string | null; title?: string | null; slotLabel?: string | null } | null) {
  const note = String(row?.note || '').trim();
  if (note) return note;
  const title = String(row?.title || '').trim();
  if (title && title !== 'Học Meet') return title;
  const slotLabel = String(row?.slotLabel || '').trim();
  if (slotLabel) return slotLabel;
  return 'Buổi Meet';
}

export function isMeetEnded({
  day,
  endTime,
  nowDay,
  nowMinutes,
}: {
  day?: string;
  endTime?: string;
  nowDay: string;
  nowMinutes: number;
}) {
  if (!day || !nowDay) return false;
  if (day < nowDay) return true;
  if (day !== nowDay) return false;
  const end = clockMinutes(endTime);
  if (!end) return false;
  return nowMinutes >= end;
}

export function isMeetLiveNow({
  day,
  startTime,
  endTime,
  nowDay,
  nowMinutes,
}: {
  day?: string;
  startTime?: string;
  endTime?: string;
  nowDay: string;
  nowMinutes: number;
}) {
  if (!day || day !== nowDay) return false;
  const start = clockMinutes(startTime);
  const end = clockMinutes(endTime) || start + 60;
  return nowMinutes >= start && nowMinutes < end;
}
