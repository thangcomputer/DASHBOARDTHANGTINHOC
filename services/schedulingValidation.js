'use strict';

/**
 * Shared scheduling business rules (student-scoped).
 * Backend SoT - do not trust FE progress/status.
 *
 * RULE A: MAX_STUDENT_SESSIONS_PER_DAY per studentId+date (not teacherId).
 * RULE B: enrollment capacity = lịch (scheduled+completed) + buổi ghi nhận trước
 *         (completedSessions DB − completed trên lịch) < totalSessions; status active.
 * Teacher conflict is independent (time overlap on teacherId+date).
 */

const mongoose = require('mongoose');
const Schedule = require('../models/Schedule');
const Student = require('../models/Student');
const { getEnrollmentsFromStudent, normCourseName } = require('./enrollmentService');
const { vnDateKey, vnStartOfDay, addCalendarDaysVn } = require('../utils/vnTimezone');

/** Hard limit: mỗi học viên tối đa 1 ca / ngày */
const MAX_STUDENT_SESSIONS_PER_DAY = 1;

/** Statuses that reserve/consume a session toward enrollment totalSessions */
const SESSION_USAGE_STATUSES = ['scheduled', 'completed'];

/** Statuses that occupy a calendar slot (daily / teacher clash) */
const SLOT_OCCUPYING_STATUSES = ['scheduled', 'completed', 'no_show'];

const SESSION_DURATION_MINS = 90;

const ERROR_CODES = {
  ENROLLMENT_NOT_ACTIVE: 'ENROLLMENT_NOT_ACTIVE',
  ENROLLMENT_COMPLETED: 'ENROLLMENT_COMPLETED',
  ENROLLMENT_SESSION_LIMIT_REACHED: 'ENROLLMENT_SESSION_LIMIT_REACHED',
  STUDENT_DAILY_SESSION_LIMIT: 'STUDENT_DAILY_SESSION_LIMIT',
  TEACHER_SCHEDULE_CONFLICT: 'TEACHER_SCHEDULE_CONFLICT',
  ENROLLMENT_NOT_FOUND: 'ENROLLMENT_NOT_FOUND',
  SCHEDULE_DATE_PAST: 'SCHEDULE_DATE_PAST',
};

function schedulingError(code, message, extra = {}) {
  const err = new Error(message);
  err.status = 409;
  err.code = code;
  err.extra = extra;
  return err;
}

function parseTimeToMinutes(raw) {
  if (raw == null || raw === '') return null;
  const m = String(raw).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return null;
  return h * 60 + min;
}

function normalizeTimeInput(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s === '24:00') return '23:59';
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return s;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return s;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function addMinutesToTimeHHmm(time, addMins) {
  const mins = parseTimeToMinutes(time);
  if (mins == null) return '';
  const total = Math.min(mins + addMins, 23 * 60 + 59);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function endTimeFromStartOrDefault(startTime, endTime) {
  const explicitEnd = normalizeTimeInput(endTime);
  if (explicitEnd) return explicitEnd;
  const fromStart = addMinutesToTimeHHmm(startTime, SESSION_DURATION_MINS);
  if (!fromStart) return '';
  return fromStart;
}

function assertEndAfterStart(startTime, endTime) {
  const s = parseTimeToMinutes(startTime);
  if (s == null) return 'Giờ bắt đầu hoặc kết thúc không hợp lệ';
  const end = String(endTime ?? '').trim();
  if (!end) return null;
  const e = parseTimeToMinutes(end);
  if (e == null) return 'Giờ bắt đầu hoặc kết thúc không hợp lệ';
  if (e <= s) return 'Giờ kết thúc phải lớn hơn giờ bắt đầu';
  return null;
}

function timeRangesOverlap(start1, end1, start2, end2) {
  const s1 = parseTimeToMinutes(start1);
  const s2 = parseTimeToMinutes(start2);
  if (s1 == null || s2 == null) return false;
  const e1 = parseTimeToMinutes(end1) ?? (s1 + SESSION_DURATION_MINS);
  const e2 = parseTimeToMinutes(end2) ?? (s2 + SESSION_DURATION_MINS);
  return s1 < e2 && s2 < e1;
}

function dayRange(dateInput) {
  const d = new Date(dateInput);
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function vnDayRange(dateInput) {
  const d = new Date(dateInput);
  const start = vnStartOfDay(d);
  const nextStart = addCalendarDaysVn(d, 1);
  const end = new Date(nextStart.getTime() - 1);
  return { start, end, dateKey: vnDateKey(d) };
}

function resolveEnrollmentForCourse(studentDoc, courseName, enrollmentId = null) {
  const list = getEnrollmentsFromStudent(studentDoc);
  if (!list.length) return null;

  if (enrollmentId) {
    const byId = list.find((e) => e?._id && String(e._id) === String(enrollmentId));
    if (byId) return byId;
  }

  const key = normCourseName(courseName);
  const notCancelled = (e) => !['cancelled', 'refunded'].includes(String(e?.status || '').toLowerCase());
  const isActive = (e) => String(e?.status || '').toLowerCase() === 'active';

  if (!key) {
    return list.find((e) => e.isPrimary && isActive(e))
      || list.find(isActive)
      || list.find((e) => e.isPrimary && notCancelled(e))
      || list.find(notCancelled)
      || list.find((e) => e.isPrimary)
      || list[0];
  }

  const matches = list.filter((e) => normCourseName(e.courseName || e.course) === key);
  if (!matches.length) return null;

  // Ưu tiên khóa đang active trước (tránh lấy nhầm khóa cũ đã hủy/hoàn tiền cùng tên môn)
  return matches.find(isActive)
    || matches.find(notCancelled)
    || matches[0];
}

function buildEnrollmentScheduleScopeFilter(courseName, enrollment = null, allEnrollments = []) {
  const course = String(courseName || '').trim();
  const normTarget = normCourseName(course || enrollment?.courseName);
  const sameCourseCount = normTarget
    ? (allEnrollments || []).filter((e) => normCourseName(e.courseName || e.course) === normTarget).length
    : 0;

  if (enrollment?._id) {
    const enrObjId = mongoose.Types.ObjectId.isValid(String(enrollment._id))
      ? new mongoose.Types.ObjectId(String(enrollment._id))
      : enrollment._id;
    if (sameCourseCount > 1) {
      // Nhiều khóa cùng tên (vd: khóa cũ hoàn phí + khóa mới active):
      // chỉ tính lịch gắn đúng enrollmentId mới (hoặc lịch unlinked tạo sau registeredAt khóa mới)
      const orConds = [{ enrollmentId: enrObjId }];
      if (enrollment.registeredAt) {
        const regDate = new Date(enrollment.registeredAt);
        if (!Number.isNaN(regDate.getTime())) {
          orConds.push({
            enrollmentId: null,
            ...(course ? { course } : {}),
            createdAt: { $gte: regDate },
          });
        }
      }
      return { $or: orConds };
    }
    return {
      $or: [
        { enrollmentId: enrObjId },
        { enrollmentId: null, ...(course ? { course } : {}) },
      ],
    };
  }

  return course ? { course } : {};
}

/**
 * Count sessions that consume enrollment capacity for student+course.
 * cancelled does NOT count. scheduled + completed count.
 */
async function getEnrollmentSessionUsage({
  studentId, courseName, excludeScheduleId, enrollment = null, allEnrollments = [],
} = {}) {
  const scopeFilter = buildEnrollmentScheduleScopeFilter(courseName, enrollment, allEnrollments);
  const filter = {
    studentId,
    status: { $in: SESSION_USAGE_STATUSES },
    ...scopeFilter,
  };
  if (excludeScheduleId) filter._id = { $ne: excludeScheduleId };
  const used = await Schedule.countDocuments(filter);
  return { used, statuses: SESSION_USAGE_STATUSES };
}

async function countStudentSessionsOnDate({ studentId, date, excludeScheduleId } = {}) {
  const { start, end, dateKey } = vnDayRange(date);
  const filter = {
    studentId,
    status: { $in: SLOT_OCCUPYING_STATUSES },
    $or: [
      { vnDateKey: dateKey },
      { date: { $gte: start, $lte: end } },
    ],
  };
  if (excludeScheduleId) filter._id = { $ne: excludeScheduleId };
  return Schedule.countDocuments(filter);
}

async function findTeacherScheduleClash({
  teacherId, date, startTime, endTime, excludeScheduleId,
} = {}) {
  const { start, end, dateKey } = vnDayRange(date);
  const filter = {
    teacherId,
    status: { $in: SLOT_OCCUPYING_STATUSES },
    $or: [
      { vnDateKey: dateKey },
      { date: { $gte: start, $lte: end } },
    ],
  };
  if (excludeScheduleId) filter._id = { $ne: excludeScheduleId };
  const existing = await Schedule.find(filter)
    .select('startTime endTime studentName course studentId')
    .lean();
  return existing.find((ex) => timeRangesOverlap(startTime, endTime, ex.startTime, ex.endTime)) || null;
}

/**
 * Assert enrollment can accept a new (or additional) schedule slot.
 * Loads student from DB - never trusts FE counters.
 */
async function assertEnrollmentCanSchedule({
  studentId, courseName, excludeScheduleId, enrollmentId = null, studentDoc = null,
} = {}) {
  const student = studentDoc || await Student.findById(studentId)
    .select('name course totalSessions remainingSessions completedSessions enrollments status')
    .lean();
  if (!student) {
    throw schedulingError(ERROR_CODES.ENROLLMENT_NOT_FOUND, 'Không tìm thấy học viên', {});
  }

  const allEnrollments = getEnrollmentsFromStudent(student);
  const enr = resolveEnrollmentForCourse(student, courseName, enrollmentId);
  if (!enr) {
    throw schedulingError(
      ERROR_CODES.ENROLLMENT_NOT_FOUND,
      `Không tìm thấy khóa học "${courseName || ''}" của học viên`,
      {},
    );
  }

  const status = String(enr.status || 'active').toLowerCase();
  const totalSessions = Number(enr.totalSessions) > 0 ? Number(enr.totalSessions) : 12;
  const courseKey = enr.courseName || courseName || student.course || '';

  const storedDoneEarly = enr.completedSessions != null
    ? Math.max(0, Number(enr.completedSessions) || 0)
    : Math.max(0, totalSessions - (Number(enr.remainingSessions) || 0));
  const reopened = status === 'completed' && storedDoneEarly < totalSessions;

  if (status === 'completed' && !reopened) {
    throw schedulingError(
      ERROR_CODES.ENROLLMENT_COMPLETED,
      `Khóa học đã hoàn thành đủ ${totalSessions}/${totalSessions} buổi, không thể xếp thêm lịch.`,
      { totalSessions, used: totalSessions, course: courseKey },
    );
  }

  if (status !== 'active' && !reopened) {
    throw schedulingError(
      ERROR_CODES.ENROLLMENT_NOT_ACTIVE,
      `Khóa học đang ở trạng thái "${status}", không thể xếp lịch.`,
      { status, course: courseKey },
    );
  }

  const scopeFilter = buildEnrollmentScheduleScopeFilter(courseKey, enr, allEnrollments);

  // Chạy song song 2 count queries để giảm tối đa độ trễ
  const [{ used }, calendarCompleted] = await Promise.all([
    getEnrollmentSessionUsage({
      studentId,
      courseName: courseKey,
      excludeScheduleId,
      enrollment: enr,
      allEnrollments,
    }),
    Schedule.countDocuments({
      studentId,
      status: 'completed',
      ...scopeFilter,
      ...(excludeScheduleId ? { _id: { $ne: excludeScheduleId } } : {}),
    }),
  ]);

  const storedDone = enr.completedSessions != null
    ? Math.max(0, Number(enr.completedSessions) || 0)
    : Math.max(0, totalSessions - (Number(enr.remainingSessions) || 0));
  const priorCredit = Math.max(0, storedDone - calendarCompleted);
  const effectiveUsed = used + priorCredit;

  if (effectiveUsed >= totalSessions) {
    throw schedulingError(
      ERROR_CODES.ENROLLMENT_SESSION_LIMIT_REACHED,
      `Khóa học đã hoàn thành đủ ${totalSessions}/${totalSessions} buổi, không thể xếp thêm lịch.`,
      { totalSessions, used: effectiveUsed, course: courseKey },
    );
  }

  return {
    student,
    enrollment: enr,
    totalSessions,
    used: effectiveUsed,
    remaining: Math.max(0, totalSessions - effectiveUsed),
    course: courseKey,
  };
}

async function assertStudentDailyLimit({ studentId, date, excludeScheduleId } = {}) {
  const count = await countStudentSessionsOnDate({ studentId, date, excludeScheduleId });
  if (count >= MAX_STUDENT_SESSIONS_PER_DAY) {
    const d = new Date(date);
    const label = Number.isNaN(d.getTime())
      ? String(date)
      : d.toLocaleDateString('vi-VN');
    throw schedulingError(
      ERROR_CODES.STUDENT_DAILY_SESSION_LIMIT,
      `Học viên đã có đủ số ca học trong ngày này (${label}).`,
      { count, max: MAX_STUDENT_SESSIONS_PER_DAY, date: label },
    );
  }
  return { count, max: MAX_STUDENT_SESSIONS_PER_DAY };
}

async function assertTeacherNoConflict({
  teacherId, date, startTime, endTime, excludeScheduleId,
} = {}) {
  const clash = await findTeacherScheduleClash({
    teacherId, date, startTime, endTime, excludeScheduleId,
  });
  if (clash) {
    const end = clash.endTime ? ` - ${clash.endTime}` : '';
    throw schedulingError(
      ERROR_CODES.TEACHER_SCHEDULE_CONFLICT,
      `Giáo viên đã có lịch trùng thời gian này (${clash.startTime}${end}`
      + (clash.studentName ? `, HV: ${clash.studentName}` : '') + ').',
      { clash },
    );
  }
  return null;
}

/** Không cho xếp/sửa lịch về ngày trước hôm nay (Asia/Ho_Chi_Minh). */
function assertScheduleDateNotPast(dateInput) {
  const start = vnStartOfDay(dateInput);
  const today = vnStartOfDay(new Date());
  if (start.getTime() < today.getTime()) {
    throw schedulingError(
      ERROR_CODES.SCHEDULE_DATE_PAST,
      'Không thể xếp hoặc sửa lịch cho ngày đã qua.',
      {},
    );
  }
}

/**
 * Full CREATE validation (student enrollment + daily + teacher conflict).
 * Usage re-check still applies if moving would somehow add capacity (normally same slot).
 */
async function validateScheduleCreate(opts = {}) {
  const {
    studentId, teacherId, courseName, date, startTime, endTime,
    enrollmentId = null, studentDoc = null,
  } = opts;

  assertScheduleDateNotPast(date);

  const results = await Promise.allSettled([
    assertEnrollmentCanSchedule({
      studentId,
      courseName,
      enrollmentId,
      studentDoc,
    }),
    assertStudentDailyLimit({ studentId, date }),
    teacherId
      ? assertTeacherNoConflict({ teacherId, date, startTime, endTime })
      : Promise.resolve(null),
  ]);

  for (const res of results) {
    if (res.status === 'rejected') throw res.reason;
  }

  return results[0].value;
}

/**
 * RESCHEDULE: exclude current schedule from daily + teacher + usage counts.
 * Usage re-check still applies if moving would somehow add capacity (normally same slot).
 */
async function validateScheduleReschedule(opts = {}) {
  const {
    studentId, teacherId, courseName, date, startTime, endTime, excludeScheduleId,
    originalDate, enrollmentId = null, studentDoc = null,
  } = opts;

  if (originalDate != null) assertScheduleDateNotPast(originalDate);
  assertScheduleDateNotPast(date);

  const results = await Promise.allSettled([
    assertEnrollmentCanSchedule({
      studentId,
      courseName,
      excludeScheduleId,
      enrollmentId,
      studentDoc,
    }),
    assertStudentDailyLimit({
      studentId,
      date,
      excludeScheduleId,
    }),
    teacherId
      ? assertTeacherNoConflict({
        teacherId, date, startTime, endTime, excludeScheduleId,
      })
      : Promise.resolve(null),
  ]);

  for (const res of results) {
    if (res.status === 'rejected') throw res.reason;
  }

  return results[0].value;
}

function sendSchedulingError(res, err) {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 409;
  return res.status(status).json({
    success: false,
    code: err.code || 'SCHEDULING_ERROR',
    message: err.message || 'Không thể xếp lịch',
    ...(err.extra || {}),
  });
}

module.exports = {
  MAX_STUDENT_SESSIONS_PER_DAY,
  SESSION_USAGE_STATUSES,
  SLOT_OCCUPYING_STATUSES,
  ERROR_CODES,
  schedulingError,
  dayRange,
  vnDayRange,
  normalizeTimeInput,
  addMinutesToTimeHHmm,
  endTimeFromStartOrDefault,
  assertEndAfterStart,
  timeRangesOverlap,
  getEnrollmentSessionUsage,
  countStudentSessionsOnDate,
  resolveEnrollmentForCourse,
  assertEnrollmentCanSchedule,
  assertStudentDailyLimit,
  assertTeacherNoConflict,
  findTeacherScheduleClash,
  validateScheduleCreate,
  validateScheduleReschedule,
  assertScheduleDateNotPast,
  sendSchedulingError,
};
