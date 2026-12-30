'use strict';

const crypto = require('crypto');
const PaymentSession = require('../models/PaymentSession');
const VideoCoursePurchase = require('../models/VideoCoursePurchase');
const Student = require('../models/Student');
const SystemSettings = require('../models/SystemSettings');
const logger = require('../config/logger');
const NotificationService = require('./NotificationService');
const { settlePayment } = require('./ledgerService');
const { coursePriceOf, studentOwnsVideoCourse } = require('../utils/videoCourseAccess');

function findVideoCourseInSettings(settings, courseId) {
  const id = String(courseId || '');
  if (!id) return null;
  const studentVideos = (settings?.studentTrainingRawData && settings.studentTrainingRawData.videos) || [];
  const teacherVideos = (settings?.trainingRawData && settings.trainingRawData.videos) || [];
  return (
    studentVideos.find((c) => String(c.id || c._id) === id)
    || teacherVideos.find((c) => String(c.id || c._id) === id)
    || null
  );
}

function makeRef(studentCode) {
  const code = String(studentCode || 'HV').replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase() || 'HV';
  const suffix = String(crypto.randomInt(10000, 100000));
  return `${code} VIDEO ${suffix}`;
}

async function checkoutVideoCourse({ user, course }) {
  const studentId = user.id || user._id;
  const courseId = String(course.id || course._id || '');
  const amount = coursePriceOf(course);
  if (!courseId || amount <= 0) {
    return { error: 400, message: 'Khóa học này không bán lẻ / miễn phí' };
  }
  if (await studentOwnsVideoCourse(studentId, courseId)) {
    return { owned: true, amount: 0 };
  }

  const student = await Student.findById(studentId).select('name studentCode branchId').lean();

  const pending = await VideoCoursePurchase.findOne({
    studentId,
    courseId,
    status: 'pending',
  }).sort({ createdAt: -1 });
  if (pending?.paymentSessionId) {
    const sess = await PaymentSession.findOne({
      sessionId: pending.paymentSessionId,
      status: 'pending',
      kind: 'video_course',
    }).lean();
    if (sess && Number(sess.amount) === amount) {
      return {
        owned: false,
        sessionId: sess.sessionId,
        ref: sess.ref,
        amount: sess.amount,
        courseTitle: course.title || pending.courseTitle || '',
        studentName: student?.name || user.name || '',
      };
    }
  }

  const ref = makeRef(student?.studentCode);

  const purchase = await VideoCoursePurchase.create({
    studentId,
    courseId,
    courseTitle: course.title || '',
    amount,
    status: 'pending',
    ref,
    branchId: student?.branchId || null,
  });

  const sessionId = `ps_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await PaymentSession.create({
    sessionId,
    ref,
    amount,
    status: 'pending',
    studentName: student?.name || user.name || '',
    courseName: course.title || '',
    courseId: null,
    branchId: student?.branchId || null,
    studentId,
    kind: 'video_course',
    purchaseId: purchase._id,
  });

  await VideoCoursePurchase.updateOne(
    { _id: purchase._id },
    { $set: { paymentSessionId: sessionId } },
  );

  return {
    owned: false,
    sessionId,
    ref,
    amount,
    courseTitle: course.title || '',
    studentName: student?.name || '',
  };
}

async function fulfillVideoCoursePurchase({ session, amount, io }) {
  const sid = session.studentId;
  const existingById = session.purchaseId
    ? await VideoCoursePurchase.findById(session.purchaseId).lean()
    : null;
  if (existingById?.status === 'paid') {
    return existingById;
  }
  const courseId = String(
    existingById?.courseId
    || (session.ref
      ? (await VideoCoursePurchase.findOne({ ref: session.ref }).select('courseId').lean())?.courseId
      : '')
    || '',
  );
  if (!courseId) {
    throw new Error(`Không tìm thấy khóa video hợp lệ để kích hoạt cho session ${session.sessionId}`);
  }
  const settings = await SystemSettings.findOne().lean();
  const courseObj = findVideoCourseInSettings(settings, courseId);
  if (courseObj) {
    const expectedPrice = coursePriceOf(courseObj);
    if (expectedPrice > 0 && Number(amount) + 1 < expectedPrice) {
      throw new Error(`Số tiền thanh toán không đủ giá khóa video (${Number(amount) || 0} < ${expectedPrice})`);
    }
  } else if (!existingById) {
    throw new Error(`Không tìm thấy khóa video ${courseId} trong cấu hình hệ thống`);
  }
  if (sid && courseId && await studentOwnsVideoCourse(sid, courseId)) {
    return existingById || await VideoCoursePurchase.findOne({ studentId: sid, courseId, status: 'paid' }).lean();
  }

  // Ghi sổ trước khi kích hoạt: ledger idempotent theo phiên nên lỗi thì SePay gửi lại vẫn an toàn.
  const settleAmount = Number(amount || session.amount || 0);
  if (settleAmount > 0) {
    const label = String(existingById?.courseTitle || session.courseName || courseObj?.title || 'Khóa video').trim();
    const ref = String(existingById?.ref || session.ref || '').trim();
    await settlePayment({
      student: {
        _id: sid || existingById?.studentId || null,
        branchId: session.branchId || existingById?.branchId || null,
      },
      amount: settleAmount,
      courseName: label,
      source: 'video_course',
      sourceRef: ref || session.sessionId,
      ecosystem: 'dewskill',
      businessLine: 'video_course',
      isSimulated: Boolean(session.metadata?.simulated || session.source === 'dev_simulate'),
      idempotencyKey: `payment:video_course:${session.sessionId}`,
      actor: { id: 'sepay', role: 'system' },
      note: `Mua khóa video: ${label}`,
      metadata: {
        sessionId: session.sessionId,
        purchaseId: String(session.purchaseId || ''),
        courseId,
        ref,
      },
      reqMeta: { branchId: session.branchId || existingById?.branchId || null },
    });
  }

  let purchase = null;
  if (session.purchaseId) {
    purchase = await VideoCoursePurchase.findOneAndUpdate(
      { _id: session.purchaseId, status: { $ne: 'paid' } },
      {
        $set: {
          status: 'paid',
          paidAt: new Date(),
          paidAmount: Number(amount) || session.amount || 0,
        },
      },
      { returnDocument: 'after' },
    );
  }
  if (!purchase && sid && session.ref) {
    purchase = await VideoCoursePurchase.findOneAndUpdate(
      { studentId: sid, ref: session.ref, status: { $ne: 'paid' } },
      {
        $set: {
          status: 'paid',
          paidAt: new Date(),
          paidAmount: Number(amount) || session.amount || 0,
          paymentSessionId: session.sessionId,
        },
      },
      { returnDocument: 'after' },
    );
  }
  if (!purchase && sid && courseId) {
    purchase = await VideoCoursePurchase.findOneAndUpdate(
      { studentId: sid, courseId, status: { $ne: 'paid' } },
      {
        $set: {
          status: 'paid',
          paidAt: new Date(),
          paidAmount: Number(amount) || session.amount || 0,
          paymentSessionId: session.sessionId,
        },
      },
      { returnDocument: 'after' },
    );
  }

  if (!purchase && sid) {
    purchase = await VideoCoursePurchase.create({
      studentId: sid,
      courseId,
      courseTitle: session.courseName || courseObj?.title || '',
      amount: session.amount || amount,
      paidAmount: Number(amount) || 0,
      status: 'paid',
      paymentSessionId: session.sessionId,
      ref: session.ref,
      paidAt: new Date(),
      branchId: session.branchId || null,
    });
  }

  const title = purchase?.courseTitle || session.courseName || 'khóa video';
  const studentId = String(sid || purchase?.studentId || '');
  const paidAmount = Number(amount || session.amount || purchase?.paidAmount || purchase?.amount || 0);
  const orderRef = String(purchase?.ref || session.ref || '').trim();
  const orderLabel = String(title || 'Khóa video').trim();
  const amountText = paidAmount.toLocaleString('vi-VN');
  const courseIdForLink = String(purchase?.courseId || '');
  try {
    if (io && studentId) {
      await NotificationService.send(io, {
        type: 'FINANCE',
        title: 'Thanh toán khóa video thành công',
        content: `Đã thanh toán đơn mua «${orderLabel}» - ${amountText}đ${orderRef ? ` · Mã CK: ${orderRef}` : ''}. Bấm để vào học ngay.`,
        receivers: studentId,
        payload: {
          kind: 'video_course_paid',
          courseId: courseIdForLink,
          purchaseId: String(purchase?._id || ''),
          courseTitle: orderLabel,
          amount: paidAmount,
          ref: orderRef,
        },
        link: courseIdForLink
          ? `/student#materials-videos?courseId=${encodeURIComponent(courseIdForLink)}`
          : '/student#materials-videos',
      });
      await NotificationService.notifyAdmins(
        io,
        'HV thanh toán khóa video',
        `${session.studentName || 'Học viên'} đã thanh toán đơn «${orderLabel}» - ${amountText}đ${orderRef ? ` (${orderRef})` : ''}.`,
        {
          kind: 'video_course_paid',
          studentId,
          courseId: courseIdForLink,
          courseTitle: orderLabel,
          amount: paidAmount,
          ref: orderRef,
          purchaseId: String(purchase?._id || ''),
        },
        '/admin#student-training',
      );
      io.to(studentId).emit('videoCourse:paid', {
        sessionId: session.sessionId,
        courseId: purchase?.courseId,
        amount: Number(amount) || session.amount,
      });
    }
  } catch (err) {
    logger.warn('[VIDEO-COURSE] notify: %s', err.message);
  }

  logger.info('[VIDEO-COURSE] Paid session %s student %s course %s', session.sessionId, studentId, purchase?.courseId);
  return purchase;
}

module.exports = {
  checkoutVideoCourse,
  fulfillVideoCoursePurchase,
};
