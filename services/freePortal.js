'use strict';

const mongoose = require('mongoose');
const Student = require('../models/Student');

const FREE_COURSE_NAME = 'Tài khoản miễn phí';

function hasRealCourseEnrollment(student) {
  const list = Array.isArray(student?.enrollments) ? student.enrollments : [];
  const freeName = FREE_COURSE_NAME.toLowerCase();
  return list.some((enrollment) => {
    if (enrollment?.learningAccess === false) return false;
    const status = String(enrollment?.status || 'active').toLowerCase();
    if (status === 'cancelled' || status === 'refunded' || status === 'pending_payment') return false;
    if (status === 'completed' || status === 'hoàn thành' || status === 'hoan thanh') return false;
    if (status !== 'active' && status !== 'paused') return false;
    const total = Number(enrollment?.totalSessions) || 0;
    const done = Number(enrollment?.completedSessions) || 0;
    if (total > 0 && done >= total) return false;
    const label = String(enrollment?.courseName || '').trim().toLowerCase();
    return Boolean(label) && label !== freeName;
  });
}

function isSubscriptionExpired(student, now = new Date()) {
  const sub = student?.subscription;
  if (!sub || sub.plan === 'lifetime' || !sub.expiresAt) return false;
  const exp = new Date(sub.expiresAt);
  return !Number.isNaN(exp.getTime()) && exp.getTime() <= now.getTime();
}

function isFreePortalLocked(student) {
  if (student?.freePortal !== true) return false;
  if (isSubscriptionExpired(student) && !hasRealCourseEnrollment(student)) return true;
  return student?.freeUnlocked !== true;
}

/** Tài khoản miễn phí chưa có gói: chỉ được nhắn chuyên viên hỗ trợ và Trợ lý AI. */
async function isMessagingLimitedToSupport(student) {
  if (!student || (student.freePortal !== true && student.accountType !== 'dewskill')) return false;
  if (hasRealCourseEnrollment(student)) return false;
  if (student.freeUnlocked === true && !isSubscriptionExpired(student)) return false;
  if (mongoose.connection.readyState !== 1) return true;
  const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');
  const hasFullClass = await StudentGiaSuTinHoc24hClassAccess.exists({
    studentId: student._id,
    accessLevel: 'full',
    isVisible: { $ne: false },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }).catch(() => null);
  return !hasFullClass;
}

const SURVEY_SOURCES = new Set(['google', 'tiktok', 'facebook', 'referral', 'other']);
const SURVEY_LEVELS = new Set(['beginner', 'some', 'advanced']);
const SURVEY_FEARS = new Set(['scam', 'no_guidance', 'not_understand', 'no_support', 'none']);

function freePortalFlags(student) {
  const isGiaSuTinHoc24h = Boolean(student && (student.accountType === 'dewskill' || student.freePortal === true));
  if (!isGiaSuTinHoc24h) {
    return {
      accountType: 'center',
      freePortal: false,
      freeUnlocked: false,
      needsFreeSurvey: false,
      hasRealCourseEnrollment: true,
      hideExamRoom: false,
    };
  }
  const hasSurvey = Boolean(student.freeSurvey?.answeredAt || student.freeSurvey?.done);
  const hasCourse = hasRealCourseEnrollment(student);
  const unlocked = student.freeUnlocked === true
    && (!isSubscriptionExpired(student) || hasCourse);
  return {
    accountType: 'dewskill',
    freePortal: true,
    freeUnlocked: unlocked,
    needsFreeSurvey: !hasSurvey,
    hasRealCourseEnrollment: hasCourse,
    hideExamRoom: !hasCourse,
  };
}

async function saveFreeSurvey(studentId, body = {}) {
  const isMobileFormat = Boolean(body.fromWhere || body.birthYear || body.occupation);
  let survey = {};
  if (isMobileFormat) {
    const fromWhere = String(body.fromWhere || '').trim().slice(0, 100);
    const birthYear = Number(body.birthYear) || null;
    const occupation = String(body.occupation || '').trim().slice(0, 100);
    survey = {
      fromWhere,
      birthYear,
      occupation,
      done: true,
      answeredAt: new Date(),
    };
  } else {
    const source = String(body.source || '');
    const level = String(body.level || '');
    const fear = String(body.fear || '');
    const sourceNote = String(body.sourceNote || '').trim().slice(0, 80);
    if (!SURVEY_SOURCES.has(source) || !SURVEY_LEVELS.has(level) || !SURVEY_FEARS.has(fear)) {
      const error = new Error('Hãy chọn đủ 3 câu');
      error.status = 400;
      throw error;
    }
    if (source === 'other' && sourceNote.length < 2) {
      const error = new Error('Hãy ghi bạn biết trung tâm qua đâu');
      error.status = 400;
      throw error;
    }
    survey = {
      source,
      sourceNote: source === 'other' ? sourceNote : '',
      level,
      fear,
      done: true,
      answeredAt: new Date(),
    };
  }
  const student = await Student.findById(studentId).select('freePortal freeSurvey').lean();
  if (!student?.freePortal) {
    const error = new Error('Chỉ tài khoản miễn phí làm khảo sát');
    error.status = 403;
    throw error;
  }
  if (student.freeSurvey?.answeredAt) return student.freeSurvey;
  await Student.updateOne(
    { _id: studentId, freePortal: true },
    { $set: { freeSurvey: survey } },
  );
  return survey;
}

async function unlockFreePortal(studentId) {
  if (!studentId) return;
  await Student.updateOne(
    { _id: studentId, freePortal: true, freeUnlocked: { $ne: true } },
    { $set: { freeUnlocked: true } },
  );
}

module.exports = {
  FREE_COURSE_NAME,
  isFreePortalLocked,
  isMessagingLimitedToSupport,
  hasRealCourseEnrollment,
  isSubscriptionExpired,
  freePortalFlags,
  saveFreeSurvey,
  unlockFreePortal,
};
