/**
 * webhookRoutes.js
 *
 * POST /api/webhooks/sepay              - SePay gọi khi có tiền vào TK
 * GET  /api/webhooks/payment-status/:id - Polling kiểm tra HV đã thanh toán
 * POST /api/webhooks/payment-session    - Tạo session thanh toán tạm (đăng ký mới)
 * GET  /api/webhooks/payment-session/:id - Kiểm tra session
 * POST /api/webhooks/registration-session     - Đăng ký công khai (không cần đăng nhập)
 * GET  /api/webhooks/registration-session/:id - Trạng thái phiên đăng ký công khai
 */

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const mongoose = require('mongoose');
const Student = require('../models/Student');
const { authMiddleware, checkPermission, branchFilter } = require('../middleware/auth');
const { canAccessBranch } = require('../middleware/branchAccessHelper');
const { PERMISSIONS } = require('../constants/permissions');
const { policyShadowFinance } = require('../middleware/policyShadowFinance');
const { policyShadowWebhook } = require('../middleware/policyShadowWebhook');

const PaymentSession = require('../models/PaymentSession');
const logger = require('../config/logger');
const { emitFinanceEvent } = require('../utils/realtimeEmit');
const { verifySepayRequest } = require('../services/sepayWebhookAuth');
const { effectiveCoursePrice } = require('../utils/coursePricing');
const { amountsMatch } = require('../utils/sepayMatch');
const { sensitiveFlowLimiter } = require('../middleware/authRateLimit');
const registrationPayment = require('../services/registrationPaymentService');

// ── SePay Webhook verification ────────────────────────────────────────────────
// SePay hỗ trợ 2 kiểu chứng thực:
// 1. API Key: Authorization: Apikey <KEY>
// 2. HMAC-SHA256: X-SePay-Signature + X-SePay-Timestamp
function verifySepaySignature(req, res, next) {
  logger.info('[SEPAY] Incoming webhook', {
    hasAuthorization: Boolean(req.headers['authorization']),
    hasSepayToken: Boolean(req.headers['x-sepay-token']),
    hasSepaySignature: Boolean(req.headers['x-sepay-signature']),
    hasApiKeyHeader: Boolean(req.headers['x-api-key']),
  });

  const apiKey = String(process.env.SEPAY_API_KEY || '').trim();
  const hmacSecret = String(
    process.env.SEPAY_WEBHOOK_SECRET || process.env.SEPAY_SECRET_KEY || '',
  ).trim();

  if (!apiKey && !hmacSecret) {
    if (process.env.NODE_ENV === 'production') {
      logger.error('[SEPAY] Webhook rejected - API Key / HMAC secret not configured');
      return res.status(503).json({ success: false, message: 'Webhook payment not configured' });
    }
    logger.warn('[SEPAY] Dev mode - webhook verification skipped (no SEPAY keys)');
    req.sepayVerificationStatus = 'dev_skip';
    return next();
  }

  const result = verifySepayRequest({
    headers: req.headers,
    rawBody: req.rawBody,
    apiKey,
    hmacSecret,
  });
  if (result.valid) {
    logger.info(`[SEPAY] ${result.mechanism} verified`);
    req.sepayVerificationStatus = 'verified';
    return next();
  }

  logger.warn(`[SEPAY] Webhook authentication rejected: ${result.reason}`);
  return res.status(result.reason === 'not_configured' ? 503 : 401).json({
    success: false,
    message: result.reason === 'expired_timestamp'
      ? 'Expired webhook timestamp'
      : 'Invalid webhook credentials',
  });
}

const SESSION_TTL_MS = 15 * 60 * 1000; // 15 phút
/** Nội dung CK do admin nhập phải đủ dài để không khớp nhầm giao dịch của người khác. */
const MIN_SESSION_REF_LENGTH = 8;
/** Thời gian một request giữ quyền xử lý giao dịch SePay; quá hạn (process chết) thì lần gửi lại được chạy tiếp. */
const SEPAY_LEASE_MS = 60 * 1000;

/** Sinh nội dung CK duy nhất phía server: "<mã HV> HOC PHI <5 số>". */
async function generateTuitionRef(student) {
  const code = String(student.studentCode || `HV${String(student._id).slice(-6)}`)
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `${code} HOC PHI ${crypto.randomInt(10000, 100000)}`;
    if (!(await PaymentSession.exists({ ref: candidate, status: 'pending' }))) return candidate;
  }
  throw new Error('Không tạo được nội dung chuyển khoản duy nhất');
}

// ── POST /api/webhooks/payment-session & /api/webhooks/create-session ──
const handleCreateSession = async (req, res) => {
  try {
    let {
      ref, content, amount, studentName, courseName, courseId, branchId,
      branchCode, studentId, kind, teacherId, totalSessions, teacherAlert,
    } = req.body;
    const sessionKind = String(kind || 'tuition');
    const isStudent = req.user?.role === 'student';
    if (!isStudent && !['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Không có quyền tạo phiên thanh toán' });
    }
    if (isStudent) {
      if (sessionKind === 'admin_enrollment') {
        return res.status(403).json({ success: false, message: 'Học viên không thể tạo phiên admin_enrollment' });
      }
      studentId = req.user.id;
    } else if ((req.user?.role === 'admin' || req.user?.role === 'staff') && req.user?.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền tạo phiên thanh toán' });
    }
    let resolvedBranchId = branchId || null;
    let resolvedBranchCode = branchCode || '';
    if ((req.user?.role === 'admin' || req.user?.role === 'staff') && sessionKind !== 'admin_enrollment') {
      if (studentId && mongoose.Types.ObjectId.isValid(studentId)) {
        const stu = await Student.findById(studentId).select('branchId branchCode').lean();
        if (!stu) {
          return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
        }
        if (!canAccessBranch(req, stu.branchId)) {
          return res.status(403).json({ success: false, message: 'Không có quyền tạo phiên thanh toán cho học viên chi nhánh khác' });
        }
        resolvedBranchId = stu.branchId || resolvedBranchId;
        resolvedBranchCode = stu.branchCode || resolvedBranchCode;
      } else if (resolvedBranchId && !canAccessBranch(req, resolvedBranchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền tạo phiên thanh toán chi nhánh khác' });
      }
    }
    let finalRef = sessionKind === 'admin_enrollment'
      ? ''
      : String(ref || content || '').toLowerCase().trim();
    if (sessionKind !== 'admin_enrollment' && !isStudent && finalRef.length < MIN_SESSION_REF_LENGTH) {
      return res.status(400).json({ success: false, message: 'Nội dung chuyển khoản (ref/content) thiếu hoặc quá ngắn' });
    }
    if (sessionKind === 'admin_enrollment' && (!studentId || !courseId || !(Number(amount) > 0))) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin học viên, khóa học hoặc học phí' });
    }
    if (
      sessionKind === 'admin_enrollment'
      && (!mongoose.Types.ObjectId.isValid(studentId)
        || !mongoose.Types.ObjectId.isValid(courseId)
        || (teacherId && !mongoose.Types.ObjectId.isValid(teacherId)))
    ) {
      return res.status(400).json({ success: false, message: 'Mã học viên, khóa học hoặc giảng viên không hợp lệ' });
    }
    if (!['tuition', 'admin_enrollment'].includes(sessionKind)) {
      return res.status(400).json({
        success: false,
        message: 'Loại thanh toán này phải tạo qua endpoint checkout riêng',
      });
    }
    if (isStudent) {
      // Học viên chỉ được chọn khóa: giá, tên khóa và nội dung CK đều do server quyết định.
      if (!mongoose.Types.ObjectId.isValid(courseId)) {
        return res.status(400).json({ success: false, message: 'Thiếu hoặc sai mã khóa học' });
      }
      const Course = require('../models/Course');
      const [student, course] = await Promise.all([
        Student.findById(studentId).select('name studentCode branchId branchCode').lean(),
        Course.findOne({ _id: courseId, status: 'published', deletedAt: null })
          .select('name price discountPercent discountStartsAt discountEndsAt')
          .lean(),
      ]);
      if (!student || !course) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy học viên hoặc khóa học' });
      }
      amount = effectiveCoursePrice(course);
      courseName = course.name;
      studentName = student.name;
      resolvedBranchId = student.branchId || null;
      resolvedBranchCode = student.branchCode || '';
      finalRef = await generateTuitionRef(student);
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Số tiền thanh toán không hợp lệ' });
    }
    if (sessionKind === 'admin_enrollment') {
      const Course = require('../models/Course');
      const Teacher = require('../models/Teacher');
      const [student, course] = await Promise.all([
        Student.findById(studentId).select('studentCode enrollments branchId branchCode').lean(),
        Course.findById(courseId).select('name').lean(),
      ]);
      if (!student || !course) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy học viên hoặc khóa học' });
      }
      finalRef = await generateTuitionRef(student);
      if (!canAccessBranch(req, student.branchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền thao tác học viên chi nhánh khác' });
      }
      resolvedBranchId = student.branchId || req.userBranchId || null;
      resolvedBranchCode = student.branchCode || '';
      if (teacherId && !(await Teacher.exists({ _id: teacherId }))) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy giảng viên' });
      }
      const duplicate = (student.enrollments || []).some((enrollment) => {
        if (['cancelled', 'refunded'].includes(String(enrollment.status || '').toLowerCase())) return false;
        if (enrollment.courseId && String(enrollment.courseId) === String(courseId)) return true;
        return String(enrollment.courseName || '').toLowerCase() === String(course.name || '').toLowerCase();
      });
      if (duplicate) {
        return res.status(409).json({ success: false, message: 'Học viên đã đăng ký khóa học này' });
      }
    }

    const sessionId = `ps_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    await PaymentSession.create({
      sessionId,
      ref: finalRef,
      amount: parsedAmount,
      status: 'pending',
      studentName: studentName || '',
      courseName: courseName || '',
      courseId: courseId || null,
      branchId: resolvedBranchId,
      branchCode: resolvedBranchCode,
      studentId: studentId || null,
      kind: sessionKind,
      teacherId: teacherId || null,
      totalSessions: Number(totalSessions) > 0 ? Number(totalSessions) : 12,
      teacherAlert: String(teacherAlert || '').slice(0, 500),
    });

    logger.info(`[PAYMENT SESSION] Tạo mới (DB): ${sessionId} - ref: "${finalRef}"`);
    return res.json({
      success: true,
      sessionId,
      ref: finalRef,
      amount: parsedAmount,
      expiresIn: SESSION_TTL_MS / 1000,
    });
  } catch (err) {
    logger.error('[CREATE SESSION ERROR]', err);
    return res.status(500).json({ success: false, message: 'Lỗi server khi tạo phiên' });
  }
};

router.post(
  '/payment-session',
  authMiddleware,
  branchFilter,
  (req, res, next) => req.body?.kind === 'admin_enrollment'
    ? checkPermission(PERMISSIONS.MANAGE_STUDENTS)(req, res, next)
    : next(),
  policyShadowFinance('wh_payment_session'),
  handleCreateSession,
);
router.post(
  '/create-session',
  authMiddleware,
  branchFilter,
  (req, res, next) => req.body?.kind === 'admin_enrollment'
    ? checkPermission(PERMISSIONS.MANAGE_STUDENTS)(req, res, next)
    : next(),
  policyShadowFinance('wh_payment_session'),
  handleCreateSession,
);

// ── Đăng ký công khai (/dangkykhoahoc) ── khách chưa có tài khoản nên không qua authMiddleware
router.post('/registration-session', sensitiveFlowLimiter, async (req, res) => {
  try {
    const session = await registrationPayment.createRegistrationSession(req.body || {});
    return res.status(201).json({
      success: true,
      sessionId: session.sessionId,
      ref: session.ref,
      amount: session.amount,
      courseName: session.courseName,
      expiresIn: SESSION_TTL_MS / 1000,
    });
  } catch (err) {
    if (err.expose) {
      return res.status(err.status).json({ success: false, ...(err.code ? { code: err.code } : {}), message: err.message });
    }
    logger.error('[REGISTRATION SESSION ERROR]', err);
    return res.status(500).json({ success: false, message: 'Không tạo được phiên thanh toán. Vui lòng thử lại.' });
  }
});

router.get('/registration-session/:id', async (req, res) => {
  try {
    const result = await registrationPayment.getRegistrationStatus(req.params.id, SESSION_TTL_MS);
    return res.json({ success: true, ...result });
  } catch (err) {
    logger.error('[REGISTRATION STATUS ERROR]', err);
    return res.status(500).json({ success: false, message: 'Lỗi server khi kiểm tra phiên' });
  }
});

router.post('/cancel-session', authMiddleware, branchFilter, checkPermission(PERMISSIONS.MANAGE_STUDENTS), policyShadowFinance('wh_payment_session'), async (req, res) => {
  try {
    const sessionId = String(req.body?.sessionId || '').trim();
    if (!sessionId) return res.status(400).json({ success: false, message: 'Thiếu sessionId' });
    const existingSession = await PaymentSession.findOne({ sessionId }).select('branchId studentId status').lean();
    if (existingSession) {
      let sesBranchId = existingSession.branchId || null;
      if (!sesBranchId && existingSession.studentId) {
        const stu = await Student.findById(existingSession.studentId).select('branchId').lean();
        sesBranchId = stu?.branchId || null;
      }
      if (!canAccessBranch(req, sesBranchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền hủy phiên thanh toán chi nhánh khác' });
      }
    }
    const cancelled = await PaymentSession.findOneAndUpdate(
      { sessionId, kind: 'admin_enrollment', status: 'pending' },
      { $set: { status: 'expired' } },
      { returnDocument: 'after' },
    );
    if (cancelled) return res.json({ success: true, status: 'expired' });
    const current = await PaymentSession.findOne({ sessionId }).select('status').lean();
    if (current?.status === 'paid' || current?.status === 'processing') {
      return res.status(409).json({
        success: false,
        status: current.status,
        message: current.status === 'paid'
          ? 'Thanh toán đã được xác nhận'
          : 'Giao dịch đang được xử lý, vui lòng chờ xác nhận',
      });
    }
    return res.json({ success: true, status: current?.status || 'not_found' });
  } catch (error) {
    logger.error('[CANCEL PAYMENT SESSION ERROR]', error);
    return res.status(500).json({ success: false, message: 'Không thể hủy phiên thanh toán' });
  }
});

// ── GET /api/webhooks/payment-session/:id & /api/webhooks/payment-status ── Polling
const handleCheckSession = async (req, res) => {
  try {
    const sessionId = req.params.id || req.query.sessionId;
    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'Missing sessionId' });
    }

    const session = await PaymentSession.findOne({ sessionId });
    if (!session) {
      return res.json({ success: true, status: 'not_found', paid: false });
    }

    const role = String(req.user?.role || '').toLowerCase();
    if (role === 'student') {
      if (session.studentId && String(session.studentId) !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xem phiên thanh toán của học viên khác' });
      }
    } else if (role === 'admin' || role === 'staff') {
      if (req.user?.adminRole === 'SUPPORT') {
        return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền xem phiên thanh toán' });
      }
      let sesBranchId = session.branchId || null;
      if (!sesBranchId && session.studentId) {
        const stu = await Student.findById(session.studentId).select('branchId').lean();
        sesBranchId = stu?.branchId || null;
      }
      if (!canAccessBranch(req, sesBranchId)) {
        return res.status(403).json({ success: false, message: 'Không có quyền xem phiên thanh toán chi nhánh khác' });
      }
    } else {
      return res.status(403).json({ success: false, message: 'Không có quyền truy cập phiên thanh toán' });
    }

    const elapsed = Date.now() - session.createdAt.getTime();
    const remaining = Math.max(0, Math.floor((SESSION_TTL_MS - elapsed) / 1000));

    // Logic kiểm tra hết hạn (nếu cần thiết ngoài TTL của Mongo)
    if (session.status !== 'paid' && elapsed > SESSION_TTL_MS) {
      session.status = 'expired';
      await session.save();
    }

    return res.json({
      success: true,
      status: session.status,   // 'pending' | 'paid' | 'expired'
      paid: session.status === 'paid',
      studentName: session.studentName,
      courseName: session.courseName,
      amount: session.amount,
      ref: session.ref,
      remaining,
      paidAmount: session.paidAmount || 0,
    });
  } catch (err) {
    logger.error('[CHECK SESSION ERROR]', err);
    return res.status(500).json({ success: false, message: 'Lỗi server khi kiểm tra phiên' });
  }
};

router.get('/payment-session/:id', authMiddleware, branchFilter, policyShadowFinance('wh_payment_session'), handleCheckSession);
router.get('/payment-status', authMiddleware, branchFilter, policyShadowFinance('wh_payment_session'), handleCheckSession);


// ── POST /api/webhooks/sepay ── SePay Webhook (HMAC verified) ──────────────────
// Policy SHADOW after Legacy verification - never re-verifies / never mutates finance
router.post('/sepay', verifySepaySignature, policyShadowWebhook('sepay'), async (req, res) => {
  try {
    const SepayWebhookEvent = require('../models/SepayWebhookEvent');
    const body = req.body;
    const content = (body.content || body.description || '').toLowerCase().trim();
    const amount = Number(body.transferAmount || body.amount || 0);
    let gatewayTxnId = String(
      body.id || body.transactionID || body.transaction_id || body.referenceCode || body.transferId || ''
    ).trim();

    // Stable fallback idempotency when gateway omits txn id
    if (!gatewayTxnId) {
      gatewayTxnId = crypto
        .createHash('sha256')
        .update([
          String(amount),
          content,
          String(body.accountNumber || body.account || ''),
          String(body.transactionDate || body.when || body.transferDate || ''),
        ].join('|'))
        .digest('hex')
        .slice(0, 40);
      if (process.env.NODE_ENV === 'production') {
        logger.warn('[SEPAY] Missing gateway txn id - using content hash fallback');
      }
    }

    logger.info('[SEPAY WEBHOOK]', {
      amount,
      contentLen: content.length,
      gatewayTxnId: gatewayTxnId || null,
    });

    if (!content || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin giao dịch' });
    }

    // Idempotency theo mã giao dịch cổng
    let linkedSessionId = '';
    {
      const leaseUntil = new Date(Date.now() + SEPAY_LEASE_MS);
      try {
        await SepayWebhookEvent.create({
          gatewayTxnId,
          leaseUntil,
          amount,
          content: content.slice(0, 500),
          rawSummary: JSON.stringify({
            transferType: body.transferType,
            accountNumber: body.accountNumber,
          }).slice(0, 300),
        });
      } catch (dupErr) {
        if (dupErr?.code === 11000) {
          const existing = await SepayWebhookEvent.findOne({ gatewayTxnId }).select('matched matchedRef').lean();
          // Đã khớp trước đó → idempotent OK; chưa khớp (crash giữa chừng) → rematch bên dưới
          if (existing?.matched) {
            return res.json({
              success: true,
              matched: true,
              duplicate: true,
              matchedRef: existing.matchedRef || '',
            });
          }
          const leased = await SepayWebhookEvent.findOneAndUpdate(
            {
              gatewayTxnId,
              matched: { $ne: true },
              $or: [{ leaseUntil: null }, { leaseUntil: { $lte: new Date() } }],
            },
            { $set: { leaseUntil } },
            { returnDocument: 'after' },
          );
          if (!leased) {
            return res.status(503).json({
              success: false,
              code: 'SEPAY_IN_PROGRESS',
              message: 'Giao dịch đang được xử lý, vui lòng gửi lại sau',
            });
          }
          linkedSessionId = String(leased.sessionId || '');
          logger.warn(`[SEPAY] Duplicate gatewayTxnId chưa matched - rematch: ${gatewayTxnId}`);
        } else {
          throw dupErr;
        }
      }
    }

    let matched = false;
    let matchedRef = '';
    /** Đã khớp giao dịch nhưng xử lý lỗi → trả 500 để SePay gửi lại, không báo thành công. */
    let processingError = null;

    // ── 1. Payment sessions: khớp ref + số tiền ───────────────────────────────
    let pendingSession = null;
    let claimFilter = null;
    if (linkedSessionId) {
      // Gửi lại: dùng đúng phiên lần trước, kể cả khi phiên đã quá 15 phút hoặc process chết giữa chừng
      claimFilter = {
        sessionId: linkedSessionId,
        $or: [{ status: { $in: ['pending', 'expired'] } }, { gatewayTxnId }],
      };
      pendingSession = await PaymentSession.findOne(claimFilter);
    }
    let pendingSessions = [];
    if (!pendingSession) {
      // Phiên đăng ký công khai tra đúng theo mã, tách khỏi lượt quét chung để khách tạo nhiều phiên
      // không đẩy phiên của học viên khác ra ngoài giới hạn 200.
      const registrationRefs = registrationPayment.extractRegistrationRefs(content);
      if (registrationRefs.length) {
        pendingSessions = await PaymentSession.find({ status: 'pending', ref: { $in: registrationRefs } }).limit(20);
      }
      if (!pendingSessions.length) {
        pendingSessions = await PaymentSession.find({ status: 'pending', registration: null }).limit(200);
      }
    }
    for (const sess of pendingSessions) {
      const ref = String(sess.ref || '').toLowerCase();
      if (!ref || !content.includes(ref)) continue;
      // Fail-closed: phiên không có số tiền hợp lệ không được khớp với giao dịch bất kỳ
      if (!amountsMatch(sess.amount, amount)) continue;
      pendingSession = sess;
      claimFilter = { _id: sess._id, status: 'pending' };
      break;
    }

    if (pendingSession) {
      // Ghi liên kết trước khi nhận phiên để lần gửi lại luôn tìm được phiên này
      await SepayWebhookEvent.updateOne(
        { gatewayTxnId },
        { $set: { sessionId: pendingSession.sessionId } },
      );
      const claimed = await PaymentSession.findOneAndUpdate(
        claimFilter,
        {
          $set: {
            gatewayTxnId,
            status: String(pendingSession.kind || '') === 'admin_enrollment' ? 'processing' : 'paid',
            paidAmount: amount,
          },
        },
        { returnDocument: 'after' }
      );

      if (claimed) {
        try {
          if (String(claimed.kind || 'tuition') === 'video_course') {
            const { fulfillVideoCoursePurchase } = require('../services/videoCoursePurchaseService');
            await fulfillVideoCoursePurchase({
              session: claimed,
              amount,
              io: req.app.get('io'),
            });
            matched = true;
            matchedRef = claimed.ref;
            logger.info(`[SEPAY] Video-course session ${claimed.sessionId} - ${amount}đ`);
          } else if (String(claimed.kind || 'tuition') === 'daily_practice_xp') {
            const { fulfillDailyPracticeXpPurchase } = require('../services/dailyPracticeService');
            const credited = await fulfillDailyPracticeXpPurchase({ session: claimed, amount });
            matched = true;
            matchedRef = claimed.ref;
            logger.info(
              `[SEPAY] Daily-practice XP session ${claimed.sessionId} - +${credited.xp || 0} XP student ${claimed.studentId} - ${amount}đ`,
            );
          } else if (String(claimed.kind || 'tuition') === 'course_purchase') {
            const { fulfillCoursePurchase } = require('../services/lessonPracticePurchaseService');
            const purchase = await fulfillCoursePurchase({ session: claimed, amount });
            const io = req.app.get('io');
            if (io) {
              emitFinanceEvent(io, {
                branchId: claimed.branchId || null,
                userIds: claimed.studentId ? [claimed.studentId] : [],
              }, 'tuition:paid', {
                sessionId: claimed.sessionId,
                amount,
                message: `✅ Đã nhận ${amount.toLocaleString('vi-VN')}đ`,
              });
            }
            matched = true;
            matchedRef = claimed.ref;
            logger.info(
              `[SEPAY] Course-purchase session ${claimed.sessionId} - student ${purchase.studentId} course ${purchase.courseId} - ${amount}đ`,
            );
          } else if (String(claimed.kind || 'tuition') === 'dewskill_class') {
            const giaSuTinHoc24hClassService = require('../services/giaSuTinHoc24hClassService');
            const purchase = await giaSuTinHoc24hClassService.fulfillClassPurchase({
              session: claimed,
              amount,
              grantedBy: 'sepay',
              io: req.app.get('io'),
            });
            const io = req.app.get('io');
            if (io) {
              emitFinanceEvent(io, {
                branchId: claimed.branchId || null,
                userIds: claimed.studentId ? [claimed.studentId] : [],
              }, 'dewskillClass:paid', {
                sessionId: claimed.sessionId,
                classId: purchase.classId,
                amount,
                message: `✅ Đã nhận ${amount.toLocaleString('vi-VN')}đ`,
              });
            }
            matched = true;
            matchedRef = claimed.ref;
            logger.info(
              `[SEPAY] GiaSuTinHoc24h class session ${claimed.sessionId} - student ${purchase.studentId} class ${purchase.classId} - ${amount}đ`,
            );
          } else if (String(claimed.kind || 'tuition') === 'subscription_renewal') {
            const { fulfillSubscriptionPayment } = require('../services/subscriptionService');
            const renewal = await fulfillSubscriptionPayment({ session: claimed, amount });
            const io = req.app.get('io');
            if (io) {
              emitFinanceEvent(io, {
                branchId: claimed.branchId || null,
                userIds: claimed.studentId ? [claimed.studentId] : [],
              }, 'subscription:renewed', {
                sessionId: claimed.sessionId,
                amount,
                subscription: renewal.subscription || null,
                message: `✅ Đã gia hạn tài khoản (${amount.toLocaleString('vi-VN')}đ)`,
              });
            }
            matched = true;
            matchedRef = claimed.ref;
            logger.info(
              `[SEPAY] Subscription session ${claimed.sessionId} - student ${renewal.studentId} plan ${renewal.plan} - ${amount}đ`,
            );
          } else if (String(claimed.kind || 'tuition') === 'ai_package') {
            const { fulfillAiPackagePurchase } = require('../services/aiPackageService');
            const purchase = await fulfillAiPackagePurchase({
              session: claimed,
              amount,
              grantedBy: 'sepay',
              io: req.app.get('io'),
            });
            matched = true;
            matchedRef = claimed.ref;
            logger.info(
              `[SEPAY] AI-package session ${claimed.sessionId} - student ${purchase.studentId} plan ${purchase.plan} - ${amount}đ`,
            );
          } else if (String(claimed.kind || 'tuition') === 'admin_enrollment') {
            const { fulfillAdminEnrollmentPayment } = require('../services/adminEnrollmentPaymentService');
            const enrollment = await fulfillAdminEnrollmentPayment({
              session: claimed,
              amount,
              transferContent: String(body.content || ''),
            });
            const paidSession = await PaymentSession.findOneAndUpdate(
              { _id: claimed._id, status: 'processing' },
              { $set: { status: 'paid' } },
              { returnDocument: 'after' },
            );
            if (!paidSession) {
              throw new Error(`Could not finalize payment session ${claimed.sessionId}`);
            }
            const io = req.app.get('io');
            if (io) {
              emitFinanceEvent(io, {
                branchId: claimed.branchId || null,
                userIds: claimed.studentId ? [claimed.studentId] : [],
              }, 'tuition:paid', {
                sessionId: claimed.sessionId,
                amount,
                message: `✅ Đã nhận ${amount.toLocaleString('vi-VN')}đ`,
              });
            }
            matched = true;
            matchedRef = claimed.ref;
            logger.info(
              `[SEPAY] Admin enrollment session ${claimed.sessionId} - student ${claimed.studentId} enrollment ${enrollment._id} - ${amount}đ`,
            );
          } else {
            let linkedEnrollmentId = '';
            // Update student BEFORE settlePayment để gắn đúng enrollmentId, tránh double-count khi heal orphans.
            // Lỗi ở đây phải ném ra: không ghi sổ khi khóa học chưa mở.
            if (claimed.studentId || claimed.registration) {
              const Course = require('../models/Course');
              const { applyReEnrollmentAfterPayment } = require('../services/enrollmentService');

              const studentDoc = claimed.studentId
                ? await Student.findById(claimed.studentId)
                : await registrationPayment.resolveRegistrationStudent(claimed);
              if (!studentDoc) throw new Error(`Không tìm thấy học viên ${claimed.studentId}`);

              // Gửi lại sau khi đã mở khóa học: dùng lại enrollment của phiên, không tạo trùng
              let savedEnr = (studentDoc.enrollments || [])
                .find((e) => e?.paymentSessionId && e.paymentSessionId === claimed.sessionId);
              if (!savedEnr) {
                let totalSessions = 12;
                if (claimed.courseId) {
                  const courseDoc = await Course.findById(claimed.courseId).select('totalSessions').lean();
                  if (Number(courseDoc?.totalSessions) > 0) totalSessions = Number(courseDoc.totalSessions);
                }
                await applyReEnrollmentAfterPayment(studentDoc, {
                  courseName: claimed.courseName || '',
                  courseId: claimed.courseId || null,
                  branchId: claimed.branchId || null,
                  branchCode: claimed.branchCode || '',
                  amount,
                  totalSessions,
                  learningMode: 'OFFLINE',
                  paymentSessionId: claimed.sessionId,
                });
                studentDoc.paidNote = String(body.content || '').slice(0, 300);
                const isNewStudent = studentDoc.isNew;
                await studentDoc.save({ validateModifiedOnly: true });
                savedEnr = studentDoc.enrollments[studentDoc.enrollments.length - 1];
                if (isNewStudent) {
                  await registrationPayment.announceNewStudent(req.app.get('io'), studentDoc, claimed.registration.phone);
                }
                logger.info(`[SEPAY] Re-enrolled student ${studentDoc._id} with fresh enrollment (${totalSessions} buổi)`);
              }
              if (savedEnr?._id) linkedEnrollmentId = String(savedEnr._id);
              if (!claimed.studentId) {
                claimed.studentId = studentDoc._id;
                await PaymentSession.updateOne({ _id: claimed._id }, { $set: { studentId: studentDoc._id } });
              }
            }

            const { settlePayment } = require('../services/ledgerService');
            await settlePayment({
              student: claimed.studentId
                ? { _id: claimed.studentId, branchId: claimed.branchId || null }
                : { _id: null, branchId: claimed.branchId || null },
              amount,
              enrollmentId: linkedEnrollmentId,
              courseName: claimed.courseName || '',
              source: 'sepay_session',
              sourceRef: claimed.sessionId,
              idempotencyKey: `payment:sepay:session:${claimed.sessionId}`,
              actor: { id: 'sepay', role: 'system' },
              note: String(body.content || '').slice(0, 300),
              metadata: {
                sessionId: claimed.sessionId,
                ref: claimed.ref,
                studentName: claimed.studentName || '',
                ...(linkedEnrollmentId ? { enrollmentId: linkedEnrollmentId } : {}),
              },
              reqMeta: { ip: req.ip, userAgent: 'sepay-webhook', branchId: claimed.branchId || null },
            });
            matched = true;
            matchedRef = claimed.ref;
            logger.info(`[SEPAY] Session ${claimed.sessionId} khớp ref="${claimed.ref}" - ${amount}đ (+Ledger)`);

            const io = req.app.get('io');
            if (io) {
              emitFinanceEvent(io, {
                branchId: claimed.branchId || null,
                userIds: claimed.studentId ? [claimed.studentId] : [],
              }, 'tuition:paid', {
                sessionId: claimed.sessionId,
                amount,
                message: `✅ Đã nhận ${amount.toLocaleString('vi-VN')}đ`,
              });
            }
          } // end else tuition session
        } catch (ledgerErr) {
          processingError = ledgerErr;
          matched = false;
          matchedRef = '';
          logger.error('[SEPAY] session processing FAILED - rollback session: %s', ledgerErr.message);
          try {
            await PaymentSession.findByIdAndUpdate(claimed._id, {
              $set: { status: 'pending' },
              $unset: { paidAmount: 1 },
            });
          } catch (rbErr) {
            logger.error('[SEPAY] session rollback failed: %s', rbErr.message);
          }
        }
      }
    }

    // ── 2. Học viên hiện có: studentCode OR legacyStudentCodes - FAIL CLOSED nếu >1 ─
    if (!matched && !processingError) {
      const {
        extractStudentCodeCandidates,
        selectUnpaidStudentCandidates,
      } = require('../utils/sepayMatch');
      const variants = extractStudentCodeCandidates(content);

      const unpaid = variants.length
        ? await Student.find({
          paid: false,
          $or: [
            { studentCode: { $in: variants } },
            { legacyStudentCodes: { $in: variants } },
          ],
        })
          .select('studentCode legacyStudentCodes name price paid enrollments course branchId')
          .limit(50)
          .lean()
        : [];

      const selection = selectUnpaidStudentCandidates(unpaid, content, amount);

      if (selection.status === 'ambiguous') {
        const ids = selection.candidates.map((c) => String(c.student._id));
        logger.error(
          '[SEPAY] FAIL CLOSED multi-match unpaid students - no settlement. ids=%j identities=%j amount=%s',
          ids,
          selection.candidates.map((c) => c.matchedIdentity),
          amount,
        );
        if (gatewayTxnId) {
          try {
            await SepayWebhookEvent.updateOne(
              { gatewayTxnId },
              {
                $set: {
                  matched: false,
                  matchedRef: 'ambiguous_student_code',
                  ambiguityStudentIds: ids,
                },
              },
            );
          } catch (e) {
            logger.warn('[SEPAY] ambiguous audit update failed: %s', e.message);
          }
        }
      } else if (selection.status === 'one') {
        const { student: s, matchedIdentity } = selection.candidates[0];
        const list = Array.isArray(s.enrollments) ? s.enrollments : [];
        // Chỉ gắn lại enrollment chưa hủy/chưa đóng. Nếu chỉ còn cancelled → enrollment mới (không hồi sinh khóa cũ).
        const unpaidEnr = list.find((e) => {
          const st = String(e.status || 'active');
          if (st === 'cancelled' || st === 'refunded') return false;
          return e.paid !== true;
        });
        const needsFreshEnrollment = !unpaidEnr;
        let updated = null;
        let enrId = '';
        let settledCourseName = '';

        if (needsFreshEnrollment) {
          try {
            const Course = require('../models/Course');
            const { applyReEnrollmentAfterPayment } = require('../services/enrollmentService');
            const lastCancelled = [...list].reverse().find((e) => {
              const st = String(e?.status || '').toLowerCase();
              return st === 'cancelled' || st === 'refunded';
            });
            const rootCourse = String(s.course || '').trim();
            const courseName = (rootCourse && rootCourse !== '(Đã hủy)')
              ? rootCourse
              : (lastCancelled?.courseName || 'Khóa học mới');
            let totalSessions = Number(lastCancelled?.totalSessions) > 0
              ? Number(lastCancelled.totalSessions)
              : 12;
            const courseId = lastCancelled?.courseId || null;
            if (courseId) {
              const courseDoc = await Course.findById(courseId).select('totalSessions').lean();
              if (Number(courseDoc?.totalSessions) > 0) totalSessions = Number(courseDoc.totalSessions);
            }
            const studentDoc = await Student.findOne({ _id: s._id, paid: false });
            if (studentDoc) {
              await applyReEnrollmentAfterPayment(studentDoc, {
                courseName,
                courseId,
                branchId: studentDoc.branchId || s.branchId || null,
                amount,
                totalSessions,
                learningMode: 'OFFLINE',
              });
              studentDoc.paidNote = String(body.content || '').slice(0, 300);
              updated = await studentDoc.save({ validateModifiedOnly: true });
              const primaryAfter = (updated.enrollments || []).find((e) => e.isPrimary)
                || (updated.enrollments || [])[(updated.enrollments || []).length - 1];
              enrId = primaryAfter?._id ? String(primaryAfter._id) : '';
              settledCourseName = courseName;
              logger.info(`[SEPAY] Code-match re-enrolled ${s._id} with fresh enrollment (${totalSessions} buổi)`);
            }
          } catch (reEnrErr) {
            processingError = reEnrErr;
            logger.error('[SEPAY] code-match re-enroll failed: %s', reEnrErr.message);
          }
        } else {
          enrId = unpaidEnr?._id ? String(unpaidEnr._id) : '';
          settledCourseName = unpaidEnr?.courseName || s.course || '';

          const setFields = {
            paid: true,
            paidAmount: amount,
            paidAt: new Date(),
            paidNote: String(body.content || '').slice(0, 300),
          };
          if (enrId) {
            setFields['enrollments.$[enr].paid'] = true;
            setFields['enrollments.$[enr].paidAt'] = new Date();
            setFields['enrollments.$[enr].learningAccess'] = true;
            setFields['enrollments.$[enr].status'] = 'active';
          }

          const updateOpts = { returnDocument: 'after' };
          if (enrId) {
            updateOpts.arrayFilters = [{ 'enr._id': unpaidEnr._id }];
          }

          updated = await Student.findOneAndUpdate(
            { _id: s._id, paid: false },
            { $set: setFields },
            updateOpts
          );
        }

        if (updated) {
          matched = true;
          matchedRef = matchedIdentity;
          let sepayInvoice = null;
          try {
            const Invoice = require('../models/Invoice');
            const count = await Invoice.countDocuments();
            const now = new Date();
            const maHD = `HD${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`;
            sepayInvoice = await Invoice.create({
              maHoaDon: maHD,
              hocVien: updated._id,
              hoTen: updated.name || s.name,
              khoaHoc: settledCourseName || updated.course || unpaidEnr?.courseName || 'Học phí',
              hocPhi: amount,
              ghiChu: `SePay CK - ${String(body.content || '').slice(0, 120)}`,
            });
          } catch (invErr) {
            logger.warn('[SEPAY] Invoice create skipped:', invErr.message);
          }
          try {
            const { settlePayment } = require('../services/ledgerService');
            const primary = (updated.enrollments || []).find((e) => enrId && String(e._id) === enrId)
              || (updated.enrollments || []).find((e) => e.isPrimary)
              || (updated.enrollments || [])[0];
            const settledEnrId = primary?._id ? String(primary._id) : enrId;
            await settlePayment({
              student: updated,
              amount,
              invoice: sepayInvoice,
              enrollmentId: settledEnrId,
              courseName: settledCourseName || updated.course || primary?.courseName || '',
              source: 'sepay',
              sourceRef: sepayInvoice?.maHoaDon || gatewayTxnId || matchedRef,
              idempotencyKey: settledEnrId
                ? `payment:student:${updated._id}:enr:${settledEnrId}`
                : `payment:student:${updated._id}:primary`,
              actor: { id: 'sepay', role: 'system' },
              note: String(body.content || '').slice(0, 300),
              reqMeta: { ip: req.ip, userAgent: 'sepay-webhook', branchId: updated.branchId },
            });
          } catch (ledgerErr) {
            processingError = ledgerErr;
            logger.error('[SEPAY] ledger settle FAILED - rollback paid: %s', ledgerErr.message);
            try {
              if (needsFreshEnrollment) {
                // Gỡ enrollment vừa thêm; giữ các enrollment cancelled cũ
                const doc = await Student.findById(updated._id);
                if (doc && Array.isArray(doc.enrollments) && enrId) {
                  doc.enrollments = doc.enrollments.filter((e) => String(e._id) !== enrId);
                  doc.paid = false;
                  doc.paidAmount = 0;
                  doc.paidNote = '';
                  doc.paidAt = undefined;
                  const { syncStudentFromPrimaryEnrollment } = require('../services/enrollmentService');
                  syncStudentFromPrimaryEnrollment(doc);
                  await doc.save({ validateModifiedOnly: true });
                }
              } else {
                const rollbackSet = {
                  paid: false,
                  paidAmount: 0,
                  paidNote: '',
                };
                if (enrId) {
                  rollbackSet['enrollments.$[enr].paid'] = false;
                  rollbackSet['enrollments.$[enr].learningAccess'] = false;
                  rollbackSet['enrollments.$[enr].status'] = 'pending_payment';
                }
                const rbOpts = { $set: rollbackSet, $unset: { paidAt: 1 } };
                if (enrId) {
                  await Student.findByIdAndUpdate(updated._id, rbOpts, {
                    arrayFilters: [{ 'enr._id': unpaidEnr._id }],
                  });
                } else {
                  await Student.findByIdAndUpdate(updated._id, rbOpts);
                }
              }
              if (sepayInvoice?._id) {
                const Invoice = require('../models/Invoice');
                await Invoice.findByIdAndUpdate(sepayInvoice._id, { status: 'void' });
              }
            } catch (rbErr) {
              logger.error('[SEPAY] student paid rollback failed: %s', rbErr.message);
            }
            matched = false;
            matchedRef = '';
          }

          if (matched) {
            const io = req.app.get('io');
            if (io) {
              emitFinanceEvent(io, {
                branchId: updated?.branchId || s.branchId || null,
                userIds: [s._id],
              }, 'tuition:paid', {
                studentId: String(s._id),
                amount,
                message: `✅ ${s.name} đã thanh toán ${amount.toLocaleString('vi-VN')}đ`,
              });
            }
            logger.info(`[SEPAY] Học viên ${s.name} đã thanh toán ${amount}đ (identity=${matchedIdentity})`);
          }
        }
      }
    }

    await SepayWebhookEvent.updateOne(
      { gatewayTxnId },
      { $set: matched ? { matched: true, matchedRef, leaseUntil: null } : { leaseUntil: null } },
    );

    if (processingError) {
      logger.error({ gatewayTxnId, amount, err: processingError.message }, '[SEPAY] Đã nhận tiền nhưng xử lý thất bại - chờ SePay gửi lại');
      return res.status(500).json({
        success: false,
        code: 'SEPAY_PROCESSING_FAILED',
        message: 'Xử lý giao dịch thất bại, vui lòng gửi lại',
      });
    }

    if (!matched) {
      logger.warn('[SEPAY] Không match được - contentLen=', content.length);
    }

    return res.json({ success: true });

  } catch (err) {
    logger.error('[SEPAY WEBHOOK ERROR]', err);
    return res.status(500).json({ success: false, message: 'Lỗi server khi xử lý webhook' });
  }
});

// ── GET /api/webhooks/payment-status/:studentId ── Polling HV đã có tài khoản ─
router.get('/payment-status/:studentId', authMiddleware, branchFilter, policyShadowFinance('wh_payment_status_student'), async (req, res) => {
  try {
    const sid = String(req.params.studentId);
    const isSelf = req.user.role === 'student' && String(req.user.id) === sid;
    const isStaff = req.user.role === 'admin' || req.user.role === 'staff';
    if (!isSelf && !isStaff) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem trạng thái thanh toán' });
    }
    if (isStaff && req.user.adminRole === 'SUPPORT') {
      return res.status(403).json({ success: false, message: 'Tài khoản Hỗ trợ không có quyền xem trạng thái thanh toán' });
    }

    const student = await Student.findById(sid).select('paid paidAmount paidAt branchId').lean();
    if (!student) return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });
    if (isStaff && !canAccessBranch(req, student.branchId)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem trạng thái thanh toán học viên chi nhánh khác' });
    }
    return res.json({
      success: true,
      paid: student.paid === true,
      paidAmount: student.paidAmount || 0,
      paidAt: student.paidAt || null,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
