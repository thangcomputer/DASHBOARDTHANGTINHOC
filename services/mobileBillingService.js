'use strict';

const mongoose = require('mongoose');
const MobileBillingTransaction = require('../models/MobileBillingTransaction');
const VideoCoursePurchase = require('../models/VideoCoursePurchase');
const Student = require('../models/Student');
const GiaSuTinHoc24hClass = require('../models/GiaSuTinHoc24hClass');
const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');
const GiaSuTinHoc24hClassPurchaseLog = require('../models/GiaSuTinHoc24hClassPurchaseLog');
const { writeAudit } = require('./auditLogService');
const { settlePayment, postRefund } = require('./ledgerService');
const { verifyAppleTransaction } = require('./storeVerifiers/appleAppStoreVerifier');
const { verifyGooglePlayPurchase } = require('./storeVerifiers/googlePlayVerifier');
const logger = require('../config/logger');

const PRODUCT_CLASSIFICATION_CATALOG = [
  {
    category: 'digital_video_course',
    title: 'Khóa học video số',
    requiresStoreBillingOnNative: true,
    storeProductType: 'non_consumable',
    companionReadOnlyOnNative: true,
    exemptionBasis: null,
    recommendedMobileBehavior: 'Sử dụng Apple IAP / Google Play Billing (non-consumable) hoặc chỉ cho phép xem nội dung đã sở hữu ở chế độ Reader/Companion (không đặt nút/QR thanh toán ngoài).',
  },
  {
    category: 'digital_ai_package',
    title: 'Gói Hỏi AI Không Giới Hạn (1d / 1m / 3m / 6m / 12m)',
    requiresStoreBillingOnNative: true,
    storeProductType: 'subscription',
    companionReadOnlyOnNative: true,
    exemptionBasis: null,
    recommendedMobileBehavior: 'Dùng Auto-Renewable Subscription trên App Store / Google Play cho gói 1m–12m (và consumable cho gói 1d), hỗ trợ Restore Purchases & xử lý hoàn tiền webhook.',
  },
  {
    category: 'digital_dewskill_class',
    title: 'Khóa học GiaSuTinHoc24h (tích hợp video, bài tập & Google Meet)',
    requiresStoreBillingOnNative: true,
    storeProductType: 'non_consumable',
    companionReadOnlyOnNative: true,
    exemptionBasis: null,
    recommendedMobileBehavior: 'Sử dụng Apple IAP / Google Play Billing (non-consumable) theo từng khóa học hoặc khôi phục giao dịch đã mua; quyền học Google Meet được gộp trực tiếp theo khóa học.',
  },
  {
    category: 'live_1on1_tutoring',
    title: 'Học trực tuyến 1 kèm 1 với giảng viên',
    requiresStoreBillingOnNative: false,
    storeProductType: 'exempt_real_time_tutoring',
    companionReadOnlyOnNative: true,
    exemptionBasis: 'Apple Guideline 3.1.3(d) Real-time person-to-person tutoring / Google Play physical/live services',
    recommendedMobileBehavior: 'Hiển thị trạng thái học phí theo khóa từ hệ thống; tránh gắn nút dẫn thanh toán kèm tính năng số trong app nếu có gói video gộp chung.',
  },
  {
    category: 'live_group_class',
    title: 'Lớp trực tuyến theo nhóm qua Google Meet',
    requiresStoreBillingOnNative: false,
    storeProductType: 'exempt_live_group_or_review_needed',
    companionReadOnlyOnNative: true,
    exemptionBasis: 'Apple Guideline 3.1.3(d) (chỉ miễn trừ khi học tương tác trực tiếp với giáo viên, không bao gồm kho video thu sẵn bán kèm)',
    recommendedMobileBehavior: 'Tách bạch lớp Meet trực tiếp với nội dung số thu sẵn trong danh mục sản phẩm gửi Apple/Google Review.',
  },
  {
    category: 'offline_classroom',
    title: 'Khóa học trực tiếp tại trung tâm',
    requiresStoreBillingOnNative: false,
    storeProductType: 'exempt_offline_service',
    companionReadOnlyOnNative: true,
    exemptionBasis: 'Apple Guideline 3.1.3(e) Physical services outside the app',
    recommendedMobileBehavior: 'Chỉ xem lịch học, điểm danh và công nợ học phí do trung tâm ghi nhận.',
  },
];

const SKU_PREFIX = 'com.giasutinhoc24h.app';

const STORE_SKU_CATALOG = {
  prefix: SKU_PREFIX,
  aiPackages: {
    '1d': { productId: `${SKU_PREFIX}.ai.1d`, storeType: 'in-app', isConsumable: true, targetEntityId: '1d' },
    '1m': { productId: `${SKU_PREFIX}.ai.1m`, storeType: 'subs', isConsumable: false, targetEntityId: '1m' },
    '3m': { productId: `${SKU_PREFIX}.ai.3m`, storeType: 'subs', isConsumable: false, targetEntityId: '3m' },
    '6m': { productId: `${SKU_PREFIX}.ai.6m`, storeType: 'subs', isConsumable: false, targetEntityId: '6m' },
    '12m': { productId: `${SKU_PREFIX}.ai.12m`, storeType: 'subs', isConsumable: false, targetEntityId: '12m' },
  },
  courseSkuPrefix: `${SKU_PREFIX}.course.`,
};

const REVERSE_SKU_INDEX = new Map();
for (const entry of Object.values(STORE_SKU_CATALOG.aiPackages)) {
  REVERSE_SKU_INDEX.set(entry.productId, { ...entry, productCategory: 'digital_ai_package' });
}

function resolveStoreSku(productId) {
  const clean = String(productId || '').trim();
  if (!clean) return null;
  if (REVERSE_SKU_INDEX.has(clean)) {
    return REVERSE_SKU_INDEX.get(clean);
  }
  if (clean.startsWith(STORE_SKU_CATALOG.courseSkuPrefix)) {
    const slugOrId = clean.slice(STORE_SKU_CATALOG.courseSkuPrefix.length).trim();
    if (slugOrId) {
      return {
        productId: clean,
        productCategory: 'digital_dewskill_class',
        targetEntityId: slugOrId,
        storeType: 'in-app',
        isConsumable: false,
      };
    }
  }
  return null;
}

function getStoreConfigStatus() {
  const appleMissing = [];
  if (!process.env.APPLE_IAP_ISSUER_ID) appleMissing.push('APPLE_IAP_ISSUER_ID');
  if (!process.env.APPLE_IAP_KEY_ID) appleMissing.push('APPLE_IAP_KEY_ID');
  if (!process.env.APPLE_IAP_PRIVATE_KEY) appleMissing.push('APPLE_IAP_PRIVATE_KEY');
  if (!process.env.APPLE_BUNDLE_ID) appleMissing.push('APPLE_BUNDLE_ID');

  const googleMissing = [];
  if (!process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) googleMissing.push('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
  if (!process.env.GOOGLE_PLAY_PACKAGE_NAME) googleMissing.push('GOOGLE_PLAY_PACKAGE_NAME');

  const appleConfigured = appleMissing.length === 0;
  const googleConfigured = googleMissing.length === 0;
  const requestedMode = String(process.env.MOBILE_STORE_BILLING_MODE || '').toLowerCase();
  const billingMode = (requestedMode === 'production' && (appleConfigured || googleConfigured))
    ? 'production'
    : (requestedMode === 'sandbox' && (appleConfigured || googleConfigured))
      ? 'sandbox'
      : 'reader_companion';

  return {
    billingMode,
    appleConfigured,
    googleConfigured,
    missingCredentials: {
      apple_iap: appleMissing,
      google_play: googleMissing,
    },
    complianceSummary: 'Không cho phép hiển thị mã QR / cổng thanh toán ngoài trên iOS/Android native cho nội dung số (Apple 3.1.1 / Google Play Payments).',
  };
}

function makeStoreError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

async function verifyWithPlatformAdapter({
  platform,
  storeTransactionId,
  productId,
  environment,
  purchaseToken = '',
  jwsRepresentation = '',
  storeProductType = 'in-app',
  storeVerifier,
}) {
  if (typeof storeVerifier === 'function') {
    return storeVerifier({
      platform,
      storeTransactionId,
      productId,
      environment,
      purchaseToken,
      jwsRepresentation,
      storeProductType,
    });
  }
  const config = getStoreConfigStatus();
  if (platform === 'apple_iap') {
    if (!config.appleConfigured) {
      throw makeStoreError(
        412,
        `Chưa cấu hình Apple App Store Server API (${config.missingCredentials.apple_iap.join(', ')}).`,
        'STORE_CREDENTIALS_MISSING',
      );
    }
    return verifyAppleTransaction({
      storeTransactionId,
      productId,
      environment,
      jwsRepresentation,
    });
  }
  if (platform === 'google_play') {
    if (!config.googleConfigured) {
      throw makeStoreError(
        412,
        `Chưa cấu hình Google Play Developer API (${config.missingCredentials.google_play.join(', ')}).`,
        'STORE_CREDENTIALS_MISSING',
      );
    }
    return verifyGooglePlayPurchase({
      productId,
      purchaseToken,
      storeTransactionId,
      storeProductType,
    });
  }
  throw makeStoreError(
    400,
    'Nền tảng cửa hàng không được hỗ trợ.',
    'INVALID_PLATFORM',
  );
}

async function findGiaSuTinHoc24hClassByTargetOrSku(targetEntityId, productId) {
  const candidates = [String(targetEntityId || '').trim(), String(productId || '').trim()].filter(Boolean);
  for (const cand of candidates) {
    if (mongoose.Types.ObjectId.isValid(cand)) {
      const byId = await GiaSuTinHoc24hClass.findById(cand).lean();
      if (byId) return byId;
    }
  }
  const slugCandidate = String(targetEntityId || '').trim().toLowerCase();
  const skuPrefix = STORE_SKU_CATALOG.courseSkuPrefix;
  const fromSku = String(productId || '').startsWith(skuPrefix)
    ? String(productId).slice(skuPrefix.length).trim().toLowerCase()
    : '';
  const queryOr = [];
  if (productId) {
    queryOr.push({ appleProductId: productId }, { googleProductId: productId });
  }
  if (slugCandidate) {
    queryOr.push({ slug: slugCandidate }, { code: slugCandidate.toUpperCase() });
  }
  if (fromSku) {
    queryOr.push({ slug: fromSku }, { code: fromSku.toUpperCase() });
  }
  if (!queryOr.length) return null;
  return GiaSuTinHoc24hClass.findOne({ $or: queryOr }).lean();
}

function addMonthsSafe(date, months) {
  const next = new Date(date.getTime());
  const day = next.getDate();
  next.setMonth(next.getMonth() + months);
  if (next.getDate() < day) next.setDate(0);
  return next;
}

async function grantEntitlementForTransaction(tx, { io = null } = {}) {
  const studentId = tx.studentId;
  const sessionRef = `iap:${tx.platform}:${tx.storeTransactionId}`;

  if (tx.productCategory === 'digital_video_course') {
    const courseId = String(tx.targetEntityId || tx.productId || '');
    await VideoCoursePurchase.findOneAndUpdate(
      { studentId, courseId, paymentSessionId: sessionRef },
      {
        $set: {
          studentId,
          courseId,
          courseTitle: String(tx.rawSummary?.courseTitle || tx.productId || ''),
          amount: Number(tx.amount || 0),
          paidAmount: Number(tx.amount || 0),
          status: 'paid',
          paymentSessionId: sessionRef,
          ref: tx.storeTransactionId,
          paidAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
    return { granted: 'digital_video_course', courseId };
  }

  if (tx.productCategory === 'digital_ai_package') {
    const aiPackageService = require('./aiPackageService');
    const { emitFinanceEvent } = require('../utils/realtimeEmit');
    const skuMatch = resolveStoreSku(tx.productId);
    const planId = String(tx.targetEntityId || skuMatch?.targetEntityId || tx.productId || '3m').trim().toLowerCase();
    const planDef = aiPackageService.getAiPackagePlan(planId);
    if (!planDef) {
      throw makeStoreError(400, `Không tìm thấy gói Hỏi AI "${planId}".`, 'INVALID_AI_PACKAGE');
    }
    const student = await Student.findById(studentId).select('_id branchId aiPlan').lean();
    if (!student) throw makeStoreError(404, 'Không tìm thấy học viên.');

    if (student.aiPlan?.lastPaymentSessionId === sessionRef) {
      return {
        granted: 'digital_ai_package',
        plan: planDef.id,
        aiPlan: aiPackageService.formatAiPlanStatus(student),
        alreadyApplied: true,
      };
    }

    const now = new Date();
    const nextExpiry = aiPackageService.computeNextAiPlanExpiry(student.aiPlan, planDef, now);
    const updatedStudent = await Student.findByIdAndUpdate(
      student._id,
      {
        $set: {
          aiPlan: {
            plan: planDef.id,
            isUnlimited: true,
            activatedAt: now,
            expiresAt: nextExpiry,
            lastPaymentSessionId: sessionRef,
          },
        },
      },
      { returnDocument: 'after' },
    ).select('_id aiPlan').lean();

    const aiPlanStatus = aiPackageService.formatAiPlanStatus(
      updatedStudent || { aiPlan: { plan: planDef.id, isUnlimited: true, activatedAt: now, expiresAt: nextExpiry } },
    );

    const existingLog = await GiaSuTinHoc24hClassPurchaseLog.findOne({
      sessionId: sessionRef,
      purchaseType: 'ai_package',
    }).lean();
    if (!existingLog) {
      const aiMonths = { '1d': 0, '1m': 1, '3m': 3, '6m': 6, '12m': 12 };
      await GiaSuTinHoc24hClassPurchaseLog.create({
        purchaseType: 'ai_package',
        studentId: student._id,
        classId: null,
        planId: planDef.id,
        courseName: planDef.name,
        courseCode: planDef.code,
        source: 'payment',
        amount: Number(tx.amount || planDef.price || 0),
        durationMonths: aiMonths[planDef.id] ?? 1,
        durationLabel: planDef.shortLabel || planDef.durationLabel || '',
        includesMeet: false,
        paymentRef: tx.storeTransactionId,
        sessionId: sessionRef,
        startsAt: now,
        expiresAt: nextExpiry,
        status: 'active',
        note: `Gói Hỏi AI Không Giới Hạn (${tx.platform === 'apple_iap' ? 'Apple App Store' : 'Google Play'})`,
      });
    }

    if (io) {
      emitFinanceEvent(
        io,
        { branchId: student.branchId || null, userIds: [String(student._id)] },
        'aiPackage:paid',
        {
          sessionId: sessionRef,
          plan: planDef.id,
          amount: Number(tx.amount || planDef.price || 0),
          aiPlan: aiPlanStatus,
          message: `Đã kích hoạt ${planDef.name} (Không giới hạn hỏi AI)`,
        },
      );
    }

    return { granted: 'digital_ai_package', plan: planDef.id, aiPlan: aiPlanStatus };
  }

  if (tx.productCategory === 'digital_dewskill_class') {
    const cls = await findGiaSuTinHoc24hClassByTargetOrSku(tx.targetEntityId, tx.productId);
    if (!cls) {
      throw makeStoreError(404, 'Không tìm thấy khóa học GiaSuTinHoc24h tương ứng với sản phẩm cửa hàng.', 'CLASS_NOT_FOUND');
    }
    const student = await Student.findById(studentId).select('_id branchId').lean();
    if (!student) throw makeStoreError(404, 'Không tìm thấy học viên.');

    const now = new Date();
    const durationMonths = Math.max(1, Number(cls.durationMonths) || 12);
    const includesMeet = cls.includesMeet !== false;
    const existingAccess = await StudentGiaSuTinHoc24hClassAccess.findOne({ studentId: student._id, classId: cls._id }).lean();
    const baseDate = existingAccess?.accessLevel === 'full' && existingAccess?.expiresAt && new Date(existingAccess.expiresAt) > now
      ? new Date(existingAccess.expiresAt)
      : now;
    const expiresAt = addMonthsSafe(baseDate, durationMonths);

    await StudentGiaSuTinHoc24hClassAccess.findOneAndUpdate(
      { studentId: student._id, classId: cls._id },
      {
        $set: {
          isVisible: true,
          accessLevel: 'full',
          expiresAt,
          purchasedAt: now,
          durationMonths,
          expiredResetAt: null,
          grantedBy: tx.platform,
          grantedAt: now,
          note: `Mở khóa lớp ${durationMonths} tháng qua ${tx.platform === 'apple_iap' ? 'Apple App Store' : 'Google Play'} (${tx.storeTransactionId})`,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );

    const existingLog = await GiaSuTinHoc24hClassPurchaseLog.findOne({ sessionId: sessionRef }).lean();
    if (!existingLog) {
      await GiaSuTinHoc24hClassPurchaseLog.create({
        purchaseType: 'course',
        studentId: student._id,
        classId: cls._id,
        courseName: cls.name,
        courseCode: cls.code || '',
        source: 'payment',
        amount: Number(tx.amount || cls.price || 0),
        durationMonths,
        includesMeet,
        paymentRef: tx.storeTransactionId,
        sessionId: sessionRef,
        startsAt: now,
        expiresAt,
        status: 'active',
        note: `Gói khóa học ${durationMonths} tháng qua ${tx.platform === 'apple_iap' ? 'Apple App Store' : 'Google Play'}`,
      });
    }

    await require('./dailyPracticeService').refillDailyXp(student._id).catch(() => {});
    await require('./freePortal').unlockFreePortal(student._id).catch(() => {});

    if (io) {
      const { emitFinanceEvent } = require('../utils/realtimeEmit');
      emitFinanceEvent(
        io,
        { branchId: student.branchId || null, userIds: [String(student._id)] },
        'dewskillClass:paid',
        {
          sessionId: sessionRef,
          classId: String(cls._id),
          amount: Number(tx.amount || cls.price || 0),
          expiresAt: expiresAt.toISOString(),
          durationMonths,
          includesMeet,
          message: `Đã mở khóa lớp ${cls.name}`,
        },
      );
    }

    return {
      granted: 'digital_dewskill_class',
      classId: String(cls._id),
      courseName: cls.name,
      expiresAt: expiresAt.toISOString(),
      durationMonths,
      includesMeet,
    };
  }

  return { granted: 'none' };
}

async function verifyAndFulfillPurchase({
  studentId,
  platform,
  environment = 'sandbox',
  productCategory,
  productId,
  targetEntityId = '',
  storeTransactionId,
  originalTransactionId = '',
  purchaseToken = '',
  jwsRepresentation = '',
  storeProductType = 'in-app',
  amount = 0,
  currency = 'VND',
  xpGranted = 0,
  courseTitle = '',
  storeVerifier = null,
  io = null,
  reqMeta = {},
}) {
  if (!studentId || !['apple_iap', 'google_play'].includes(platform)) {
    throw makeStoreError(400, 'Nền tảng giao dịch không hợp lệ.', 'INVALID_PLATFORM');
  }
  const skuResolved = resolveStoreSku(productId);
  const resolvedCategory = productCategory || skuResolved?.productCategory || '';
  const resolvedTarget = String(targetEntityId || skuResolved?.targetEntityId || productId || '');

  if (!['digital_video_course', 'digital_ai_package', 'digital_dewskill_class'].includes(resolvedCategory)) {
    throw makeStoreError(400, 'Loại sản phẩm số không hợp lệ.', 'INVALID_PRODUCT_CATEGORY');
  }
  if ((!storeTransactionId && !purchaseToken && !jwsRepresentation) || !productId) {
    throw makeStoreError(400, 'Thiếu mã giao dịch cửa hàng hoặc mã sản phẩm.', 'MISSING_STORE_TRANSACTION');
  }

  const lookupTxId = String(storeTransactionId || '').trim();
  if (lookupTxId) {
    const existing = await MobileBillingTransaction.findOne({ platform, storeTransactionId: lookupTxId }).lean();
    if (existing && existing.status === 'verified') {
      return {
        alreadyGranted: true,
        transaction: existing,
      };
    }
    if (existing && (existing.status === 'refunded' || existing.status === 'revoked')) {
      throw makeStoreError(409, 'Giao dịch này đã được hoàn tiền hoặc thu hồi.', 'TRANSACTION_ALREADY_REFUNDED');
    }
  }

  const verification = await verifyWithPlatformAdapter({
    platform,
    storeTransactionId: lookupTxId,
    productId,
    environment,
    purchaseToken,
    jwsRepresentation,
    storeProductType: storeProductType || skuResolved?.storeType || 'in-app',
    storeVerifier,
  });
  if (!verification?.valid) {
    throw makeStoreError(402, verification?.message || 'Xác minh giao dịch cửa hàng thất bại.', 'STORE_VERIFICATION_FAILED');
  }

  const finalTxId = String(verification.storeTransactionId || lookupTxId || purchaseToken.slice(0, 64));
  const verifiedExisting = await MobileBillingTransaction.findOne({ platform, storeTransactionId: finalTxId }).lean();
  if (verifiedExisting && verifiedExisting.status === 'verified') {
    return {
      alreadyGranted: true,
      transaction: verifiedExisting,
    };
  }
  if (verifiedExisting && (verifiedExisting.status === 'refunded' || verifiedExisting.status === 'revoked')) {
    throw makeStoreError(409, 'Giao dịch này đã được hoàn tiền hoặc thu hồi.', 'TRANSACTION_ALREADY_REFUNDED');
  }

  const verifiedRecord = await MobileBillingTransaction.findOneAndUpdate(
    { platform, storeTransactionId: finalTxId, status: { $ne: 'verified' } },
    {
      $set: {
        studentId,
        platform,
        environment: verification.environment || environment,
        productCategory: resolvedCategory,
        productId,
        targetEntityId: resolvedTarget,
        originalTransactionId: String(originalTransactionId || verification.originalTransactionId || ''),
        purchaseToken: String(purchaseToken || '').slice(0, 1024),
        storeProductType: String(storeProductType || skuResolved?.storeType || ''),
        status: 'verified',
        amount: Number(verification.amount ?? amount ?? 0),
        currency: String(verification.currency || currency || 'VND'),
        xpGranted: Number(verification.xpGranted ?? xpGranted ?? skuResolved?.xp ?? 0),
        verificationSource: String(verification.source || `${platform}_server_api`),
        rawSummary: { ...(verification.summary || {}), courseTitle },
        grantedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );

  const entitlement = await grantEntitlementForTransaction(verifiedRecord, { io });

  const iapAmount = Number(verifiedRecord.amount) || 0;
  if (iapAmount > 0) {
    const resolvedEnv = verification.environment || environment;
    try {
      await settlePayment({
        student: { _id: studentId, branchId: null },
        amount: iapAmount,
        courseName: courseTitle || productId,
        source: 'mobile_iap',
        sourceRef: finalTxId,
        ecosystem: 'dewskill',
        businessLine: 'iap',
        isSimulated: resolvedEnv === 'sandbox',
        idempotencyKey: `payment:iap:${platform}:${finalTxId}`,
        actor: { id: platform, role: 'system' },
        note: `Mobile IAP (${platform}): ${resolvedCategory}`,
        metadata: {
          platform,
          productCategory: resolvedCategory,
          productId,
          storeTransactionId: finalTxId,
          environment: resolvedEnv,
        },
      });
    } catch (ledgerErr) {
      logger.error('[MOBILE_BILLING] settlePayment IAP FAILED tx=%s: %s', finalTxId, ledgerErr.message);
    }
  }

  await writeAudit({
    action: 'MOBILE_BILLING_VERIFIED',
    actorUserId: String(studentId),
    actorRole: 'student',
    entityType: 'MobileBillingTransaction',
    entityId: String(verifiedRecord._id),
    studentId,
    newValue: {
      platform,
      productCategory: resolvedCategory,
      productId,
      storeTransactionId: finalTxId,
      entitlement,
    },
    ip: reqMeta.ip || '',
    userAgent: reqMeta.userAgent || '',
  });

  return {
    alreadyGranted: false,
    transaction: verifiedRecord.toObject ? verifiedRecord.toObject() : verifiedRecord,
    entitlement,
  };
}

async function restorePurchasesForStudent(studentId) {
  const [verifiedTx, paidCourses, activeClasses, student] = await Promise.all([
    MobileBillingTransaction.find({ studentId, status: 'verified' }).sort({ grantedAt: -1 }).lean(),
    VideoCoursePurchase.find({ studentId, status: 'paid' }).sort({ paidAt: -1 }).lean(),
    StudentGiaSuTinHoc24hClassAccess.find({ studentId, accessLevel: 'full' }).lean(),
    Student.findById(studentId).select('subscription freePortal aiPlan').lean(),
  ]);

  const ownedCourseIds = new Set(paidCourses.map((c) => String(c.courseId)));
  const ownedClassIds = new Set(activeClasses.map((c) => String(c.classId)));
  let reconciled = 0;

  for (const tx of verifiedTx) {
    if (tx.productCategory === 'digital_video_course') {
      const cid = String(tx.targetEntityId || tx.productId || '');
      if (cid && !ownedCourseIds.has(cid)) {
        await grantEntitlementForTransaction(tx);
        ownedCourseIds.add(cid);
        reconciled += 1;
      }
    } else if (tx.productCategory === 'digital_dewskill_class') {
      const cls = await findGiaSuTinHoc24hClassByTargetOrSku(tx.targetEntityId, tx.productId);
      const clsId = cls ? String(cls._id) : '';
      if (clsId && !ownedClassIds.has(clsId)) {
        await grantEntitlementForTransaction(tx);
        ownedClassIds.add(clsId);
        reconciled += 1;
      }
    } else if (tx.productCategory === 'digital_ai_package') {
      const sessionRef = `iap:${tx.platform}:${tx.storeTransactionId}`;
      if (student?.aiPlan?.lastPaymentSessionId !== sessionRef && !student?.aiPlan?.isUnlimited) {
        await grantEntitlementForTransaction(tx);
        reconciled += 1;
      }
    }
  }

  return {
    restoredCourseIds: [...ownedCourseIds],
    restoredClassIds: [...ownedClassIds],
    subscription: student?.subscription || null,
    aiPlan: student?.aiPlan || null,
    verifiedTransactionCount: verifiedTx.length,
    reconciledCount: reconciled,
  };
}

async function handleStoreRefundOrRevoke({
  platform,
  storeTransactionId,
  originalTransactionId = '',
  eventType = 'REFUND',
  reason = '',
  reqMeta = {},
}) {
  const query = storeTransactionId
    ? { platform, storeTransactionId }
    : { platform, originalTransactionId };
  const targetStatus = String(eventType).toUpperCase() === 'REVOKE' ? 'revoked' : 'refunded';

  const updated = await MobileBillingTransaction.findOneAndUpdate(
    { ...query, status: 'verified' },
    {
      $set: {
        status: targetStatus,
        refundedAt: new Date(),
        'rawSummary.refundReason': String(reason || '').slice(0, 200),
      },
    },
    { returnDocument: 'after' },
  ).lean();

  if (!updated) {
    return { matched: false, message: 'Không tìm thấy giao dịch đã xác minh cần thu hồi.' };
  }

  const sessionRef = `iap:${updated.platform}:${updated.storeTransactionId}`;
  if (updated.productCategory === 'digital_video_course') {
    const courseId = String(updated.targetEntityId || updated.productId || '');
    await VideoCoursePurchase.updateMany(
      { studentId: updated.studentId, courseId, paymentSessionId: sessionRef, status: 'paid' },
      { $set: { status: 'cancelled' } },
    );
  } else if (updated.productCategory === 'digital_ai_package') {
    await Student.updateOne(
      { _id: updated.studentId, 'aiPlan.lastPaymentSessionId': sessionRef },
      { $set: { 'aiPlan.isUnlimited': false } },
    ).catch((err) => logger.warn('[MOBILE_BILLING] aiPackage revoke warn:', err.message));
  } else if (updated.productCategory === 'digital_dewskill_class') {
    const cls = await findGiaSuTinHoc24hClassByTargetOrSku(updated.targetEntityId, updated.productId);
    if (cls?._id) {
      await StudentGiaSuTinHoc24hClassAccess.updateOne(
        { studentId: updated.studentId, classId: cls._id },
        { $set: { accessLevel: 'preview', note: `Thu hồi do ${targetStatus} trên ${updated.platform}` } },
      ).catch((err) => logger.warn('[MOBILE_BILLING] dewskill class revoke warn:', err.message));
    }
  }

  await writeAudit({
    action: 'MOBILE_BILLING_REFUNDED',
    actorUserId: String(updated.platform),
    actorRole: 'system',
    entityType: 'MobileBillingTransaction',
    entityId: String(updated._id),
    studentId: updated.studentId,
    oldValue: { status: 'verified' },
    newValue: { status: targetStatus, reason: String(reason || '') },
    ip: reqMeta.ip || '',
    userAgent: reqMeta.userAgent || '',
  });

  const refundAmt = Number(updated.amount) || 0;
  if (refundAmt > 0) {
    try {
      await postRefund({
        student: { _id: updated.studentId, branchId: null },
        amount: refundAmt,
        courseName: updated.rawSummary?.courseTitle || updated.productId || '',
        sourceRef: `iap_refund:${updated.platform}:${updated.storeTransactionId}`,
        ecosystem: 'dewskill',
        businessLine: 'iap',
        isSimulated: updated.environment === 'sandbox',
        idempotencyKey: `refund:iap:${updated.platform}:${updated.storeTransactionId}`,
        actor: { id: updated.platform, role: 'system' },
        note: String(reason || `Store ${targetStatus}`).slice(0, 200),
        metadata: {
          platform: updated.platform,
          storeTransactionId: updated.storeTransactionId,
          eventType: targetStatus,
        },
      });
    } catch (ledgerErr) {
      logger.error('[MOBILE_BILLING] postRefund IAP FAILED tx=%s: %s', updated.storeTransactionId, ledgerErr.message);
    }
  }

  return { matched: true, transaction: updated };
}

module.exports = {
  PRODUCT_CLASSIFICATION_CATALOG,
  STORE_SKU_CATALOG,
  getStoreConfigStatus,
  handleStoreRefundOrRevoke,
  resolveStoreSku,
  restorePurchasesForStudent,
  verifyAndFulfillPurchase,
  verifyWithPlatformAdapter,
};
