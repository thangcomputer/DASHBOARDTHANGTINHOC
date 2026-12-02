const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: VIETNAM_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatVietnamDateYmd(date) {
  const parts = VN_DATE_FORMATTER.formatToParts(date);
  let y = '';
  let m = '';
  let d = '';
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (part.type === 'year') y = part.value;
    else if (part.type === 'month') m = part.value;
    else if (part.type === 'day') d = part.value;
  }
  return y && m && d ? `${y}-${m}-${d}` : '';
}

/** Normalize HH:mm (or "H:mm - HH:mm" start time) into zero-padded 24h "HH:mm". */
export function normalizeTimeHHmm(raw) {
  if (raw == null || raw === '') return '';
  const match = String(raw).trim().match(/(\d{1,2}):(\d{2})/);
  if (!match) return '';
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return '';
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Return YYYY-MM-DD for the instant in Asia/Ho_Chi_Minh. */
export function getVietnamTodayKey(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) return formatVietnamDateYmd(new Date());
  return formatVietnamDateYmd(d);
}

/** Normalize schedule date (YYYY-MM-DD or ISO timestamp) into Asia/Ho_Chi_Minh YYYY-MM-DD. */
export function normalizeScheduleDateKey(raw) {
  if (raw == null || raw === '') return '';
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? '' : formatVietnamDateYmd(raw);
  }
  const s = String(raw).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return formatVietnamDateYmd(d);
}

export function resolveScheduleStudentId(sch) {
  return String(
    sch?.studentId?._id
    || sch?.studentId?.id
    || sch?.studentId
    || sch?.student?._id
    || sch?.student?.id
    || sch?.student
    || '',
  ).trim();
}

export function resolveScheduleStudentKey(sch) {
  const sid = resolveScheduleStudentId(sch);
  if (sid) return `id:${sid}`;
  const rawName = String(
    sch?.studentName
    || (typeof sch?.studentId === 'object' ? sch?.studentId?.name : '')
    || sch?.person
    || '',
  ).trim().replace(/\s+/g, ' ').toLowerCase();
  return rawName ? `name:${rawName}` : '';
}

function isCancelledStatus(sch) {
  const st = String(sch?.status || '').trim().toLowerCase();
  return st === 'cancelled' || st === 'canceled' || st === 'no_show';
}

function schedulePriorityRank(sch) {
  const st = String(sch?.status || '').trim().toLowerCase();
  if (st === 'completed') return 4;
  if (isCancelledStatus(sch)) return 1;
  const confirm = String(sch?.studentConfirmStatus || sch?.attendanceConfirmStatus || '').trim().toLowerCase();
  if (confirm === 'pending' || confirm === 'confirm_expired' || Boolean(sch?.attendanceConfirmPending)) return 3;
  return 2;
}

function updatedAtMs(sch) {
  const raw = sch?.updatedAt || sch?.studentConfirmRequestedAt || sch?.createdAt;
  if (!raw) return 0;
  const t = new Date(raw).getTime();
  return Number.isFinite(t) ? t : 0;
}

function pickPreferredSchedule(existing, candidate) {
  const rankDiff = schedulePriorityRank(candidate) - schedulePriorityRank(existing);
  if (rankDiff !== 0) return rankDiff > 0 ? candidate : existing;

  const existingId = String(existing?._id || existing?.id || '');
  const candidateId = String(candidate?._id || candidate?.id || '');
  const existingIsTemp = /^temp_/.test(existingId);
  const candidateIsTemp = /^temp_/.test(candidateId);
  if (existingIsTemp !== candidateIsTemp) return candidateIsTemp ? existing : candidate;

  const candidateTs = updatedAtMs(candidate);
  const existingTs = updatedAtMs(existing);
  if (candidateTs !== existingTs) return candidateTs > existingTs ? candidate : existing;

  return candidate;
}

/**
 * Deduplicate teacher schedules by real record ID and (for active/completed sessions)
 * by semantic slot (date + startTime + student).
 */
export function dedupeTeacherSchedules(schedules = []) {
  const byId = new Map();
  const idless = [];

  for (const sch of schedules || []) {
    if (!sch || typeof sch !== 'object') continue;
    const rawId = String(sch._id || sch.id || '').trim();
    if (!rawId) {
      idless.push(sch);
      continue;
    }
    const prev = byId.get(rawId);
    byId.set(rawId, prev ? pickPreferredSchedule(prev, sch) : sch);
  }

  const stageOne = [...byId.values(), ...idless];
  const semanticIndex = new Map();
  const output = [];

  for (const sch of stageOne) {
    if (isCancelledStatus(sch)) {
      output.push(sch);
      continue;
    }
    const dateKey = normalizeScheduleDateKey(sch.date);
    const startTime = normalizeTimeHHmm(sch.startTime || sch.time);
    const studentKey = resolveScheduleStudentKey(sch);
    if (!dateKey || !startTime || !studentKey) {
      output.push(sch);
      continue;
    }
    const slotKey = `${dateKey}|${startTime}|${studentKey}`;
    const existingIdx = semanticIndex.get(slotKey);
    if (existingIdx === undefined) {
      semanticIndex.set(slotKey, output.length);
      output.push(sch);
    } else {
      output[existingIdx] = pickPreferredSchedule(output[existingIdx], sch);
    }
  }

  return output;
}

function scheduleStartSortKey(sch) {
  return normalizeTimeHHmm(sch?.startTime || sch?.time) || '99:99';
}

function scheduleEndSortKey(sch) {
  return normalizeTimeHHmm(sch?.endTime) || '99:99';
}

function scheduleStudentSortName(sch) {
  return String(
    sch?.studentName
    || (typeof sch?.studentId === 'object' ? sch?.studentId?.name : '')
    || sch?.person
    || '',
  ).trim().toLowerCase();
}

/** Select, deduplicate, and chronologically sort a teacher's non-cancelled schedules for today (Asia/Ho_Chi_Minh). */
export function selectTeacherTodaySchedules(schedules = [], now = new Date()) {
  const todayKey = getVietnamTodayKey(now);
  const todayItems = (schedules || []).filter((sch) => {
    if (!sch || isCancelledStatus(sch)) return false;
    return normalizeScheduleDateKey(sch.date) === todayKey;
  });

  return dedupeTeacherSchedules(todayItems).sort((a, b) => {
    const startCmp = scheduleStartSortKey(a).localeCompare(scheduleStartSortKey(b));
    if (startCmp !== 0) return startCmp;
    const endCmp = scheduleEndSortKey(a).localeCompare(scheduleEndSortKey(b));
    if (endCmp !== 0) return endCmp;
    return scheduleStudentSortName(a).localeCompare(scheduleStudentSortName(b), 'vi');
  });
}
