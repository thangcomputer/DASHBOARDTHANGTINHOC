'use strict';

const crypto = require('crypto');
const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const MobileBillingTransaction = require('../models/MobileBillingTransaction');
const billing = require('../services/mobileBillingService');
const { decodeJwsPayload } = require('../services/storeVerifiers/appleAppStoreVerifier');
const logger = require('../config/logger');

const router = express.Router();

function isSafeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (!bufA.length || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

router.get('/catalog', authMiddleware, (_req, res) => {
  return res.json({
    success: true,
    data: {
      storeStatus: billing.getStoreConfigStatus(),
      products: billing.PRODUCT_CLASSIFICATION_CATALOG,
      skus: billing.STORE_SKU_CATALOG,
    },
  });
});

router.get('/history', authMiddleware, async (req, res) => {
  if (req.user?.role !== 'student') {
    return res.status(403).json({ success: false, message: 'Chỉ học viên mới có lịch sử giao dịch.' });
  }
  try {
    const rows = await MobileBillingTransaction.find({ studentId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return res.json({ success: true, data: rows });
  } catch (err) {
    logger.error('[MOBILE_BILLING] history error:', err);
    return res.status(500).json({ success: false, message: 'Không thể tải lịch sử giao dịch.' });
  }
});

router.post('/verify', authMiddleware, async (req, res) => {
  if (req.user?.role !== 'student') {
    return res.status(403).json({ success: false, message: 'Chỉ tài khoản học viên mới được xác minh giao dịch.' });
  }
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = await billing.verifyAndFulfillPurchase({
      studentId: req.user.id,
      platform: String(body.platform || ''),
      environment: body.environment === 'production' ? 'production' : 'sandbox',
      productCategory: String(body.productCategory || ''),
      productId: String(body.productId || ''),
      targetEntityId: String(body.targetEntityId || ''),
      storeTransactionId: String(body.storeTransactionId || ''),
      originalTransactionId: String(body.originalTransactionId || ''),
      purchaseToken: String(body.purchaseToken || ''),
      jwsRepresentation: String(body.jwsRepresentation || ''),
      storeProductType: String(body.storeProductType || 'in-app'),
      amount: Number(body.amount || 0),
      currency: String(body.currency || 'VND'),
      courseTitle: String(body.courseTitle || ''),
      io: req.app.get('io'),
      reqMeta: { ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '') },
    });
    return res.json({
      success: true,
      alreadyGranted: result.alreadyGranted,
      data: result.transaction,
      entitlement: result.entitlement || null,
    });
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({
      success: false,
      code: err.code || 'BILLING_VERIFY_ERROR',
      message: err.message || 'Không thể xác minh giao dịch cửa hàng.',
      storeStatus: billing.getStoreConfigStatus(),
    });
  }
});

router.post('/restore', authMiddleware, async (req, res) => {
  if (req.user?.role !== 'student') {
    return res.status(403).json({ success: false, message: 'Chỉ tài khoản học viên mới có giao dịch cần khôi phục.' });
  }
  try {
    const purchases = Array.isArray(req.body?.purchases) ? req.body.purchases.slice(0, 30) : [];
    const io = req.app.get('io');
    let verifiedFromStoreCount = 0;

    for (const item of purchases) {
      if (!item || typeof item !== 'object') continue;
      const productId = String(item.productId || '').trim();
      const platform = String(item.platform || '').trim();
      if (!productId || !['apple_iap', 'google_play'].includes(platform)) continue;
      const resolved = billing.resolveStoreSku(productId);
      const category = String(item.productCategory || resolved?.productCategory || '');
      if (!category) continue;
      try {
        const verified = await billing.verifyAndFulfillPurchase({
          studentId: req.user.id,
          platform,
          environment: item.environment === 'production' ? 'production' : 'sandbox',
          productCategory: category,
          productId,
          targetEntityId: String(item.targetEntityId || resolved?.targetEntityId || ''),
          storeTransactionId: String(item.storeTransactionId || ''),
          originalTransactionId: String(item.originalTransactionId || ''),
          purchaseToken: String(item.purchaseToken || ''),
          jwsRepresentation: String(item.jwsRepresentation || ''),
          storeProductType: String(item.storeProductType || resolved?.storeType || 'in-app'),
          amount: Number(item.amount || 0),
          currency: String(item.currency || 'VND'),
          io,
          reqMeta: { ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '') },
        });
        if (!verified.alreadyGranted) verifiedFromStoreCount += 1;
      } catch (itemErr) {
        logger.warn('[MOBILE_BILLING] restore store item skipped product=%s: %s', productId, itemErr.message);
      }
    }

    const result = await billing.restorePurchasesForStudent(req.user.id);
    const totalCourses = (result.restoredCourseIds?.length || 0) + (result.restoredClassIds?.length || 0);
    return res.json({
      success: true,
      data: { ...result, verifiedFromStoreCount },
      message: `Đã đồng bộ ${totalCourses} khóa học đã mua và trạng thái gói Hỏi AI.`,
    });
  } catch (err) {
    logger.error('[MOBILE_BILLING] restore error:', err);
    return res.status(500).json({ success: false, message: 'Không thể khôi phục giao dịch lúc này.' });
  }
});

router.post('/webhook', async (req, res) => {
  const configuredSecret = process.env.MOBILE_BILLING_WEBHOOK_SECRET || '';
  if (!configuredSecret) {
    return res.status(503).json({
      success: false,
      code: 'WEBHOOK_SECRET_NOT_CONFIGURED',
      message: 'Chưa cấu hình MOBILE_BILLING_WEBHOOK_SECRET.',
    });
  }
  const incomingToken = req.get('x-billing-webhook-secret') || '';
  if (!isSafeEqual(configuredSecret, incomingToken)) {
    return res.status(401).json({ success: false, message: 'Chữ ký webhook không hợp lệ.' });
  }

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const eventType = String(body.eventType || 'REFUND').toUpperCase();
    if (!['REFUND', 'REVOKE', 'EXPIRED'].includes(eventType)) {
      return res.json({ success: true, ignored: true });
    }
    const result = await billing.handleStoreRefundOrRevoke({
      platform: String(body.platform || 'apple_iap'),
      storeTransactionId: String(body.storeTransactionId || ''),
      originalTransactionId: String(body.originalTransactionId || ''),
      eventType,
      reason: String(body.reason || ''),
      reqMeta: { ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '') },
    });
    return res.json({ success: true, data: result });
  } catch (err) {
    logger.error('[MOBILE_BILLING] webhook error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi xử lý webhook thanh toán cửa hàng.' });
  }
});

router.post('/webhooks/apple', async (req, res) => {
  const configuredSecret = process.env.MOBILE_BILLING_WEBHOOK_SECRET || '';
  if (!configuredSecret) {
    return res.status(503).json({
      success: false,
      code: 'WEBHOOK_SECRET_NOT_CONFIGURED',
      message: 'Chưa cấu hình MOBILE_BILLING_WEBHOOK_SECRET.',
    });
  }
  const incomingToken = req.get('x-billing-webhook-secret') || String(req.query?.secret || '');
  if (!isSafeEqual(configuredSecret, incomingToken)) {
    return res.status(401).json({ success: false, message: 'Chữ ký webhook Apple không hợp lệ.' });
  }
  try {
    const signedPayload = String(req.body?.signedPayload || '').trim();
    if (!signedPayload) {
      return res.status(400).json({ success: false, message: 'Thiếu signedPayload.' });
    }
    const outer = decodeJwsPayload(signedPayload);
    const notifType = String(outer.notificationType || '').toUpperCase();
    const txSigned = outer.data?.signedTransactionInfo || '';
    const txInfo = txSigned ? decodeJwsPayload(txSigned) : {};
    const expectedBundleId = process.env.APPLE_BUNDLE_ID || '';
    if (expectedBundleId && txInfo.bundleId && txInfo.bundleId !== expectedBundleId) {
      return res.status(400).json({ success: false, message: 'Bundle ID không khớp.' });
    }

    if (['REFUND', 'REVOKE', 'EXPIRED'].includes(notifType)) {
      const result = await billing.handleStoreRefundOrRevoke({
        platform: 'apple_iap',
        storeTransactionId: String(txInfo.transactionId || ''),
        originalTransactionId: String(txInfo.originalTransactionId || ''),
        eventType: notifType,
        reason: String(outer.subtype || notifType),
        reqMeta: { ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '') },
      });
      return res.json({ success: true, data: result });
    }
    return res.json({ success: true, ignored: true, notificationType: notifType });
  } catch (err) {
    logger.error('[MOBILE_BILLING] apple webhook error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Lỗi webhook Apple.' });
  }
});

router.post('/webhooks/google', async (req, res) => {
  const configuredSecret = process.env.MOBILE_BILLING_WEBHOOK_SECRET || '';
  if (!configuredSecret) {
    return res.status(503).json({
      success: false,
      code: 'WEBHOOK_SECRET_NOT_CONFIGURED',
      message: 'Chưa cấu hình MOBILE_BILLING_WEBHOOK_SECRET.',
    });
  }
  const incomingToken = req.get('x-billing-webhook-secret') || String(req.query?.secret || '');
  if (!isSafeEqual(configuredSecret, incomingToken)) {
    return res.status(401).json({ success: false, message: 'Chữ ký webhook Google Play không hợp lệ.' });
  }
  try {
    const rawData = req.body?.message?.data || '';
    if (!rawData) {
      return res.status(400).json({ success: false, message: 'Thiếu message.data RTDN.' });
    }
    const decoded = JSON.parse(Buffer.from(String(rawData), 'base64').toString('utf8'));
    const expectedPkg = process.env.GOOGLE_PLAY_PACKAGE_NAME || '';
    if (expectedPkg && decoded.packageName && decoded.packageName !== expectedPkg) {
      return res.status(400).json({ success: false, message: 'Package name không khớp.' });
    }

    const subNotif = decoded.subscriptionNotification;
    const voidedNotif = decoded.voidedPurchaseNotification;
    const oneTimeNotif = decoded.oneTimeProductNotification;
    const token = String(subNotif?.purchaseToken || voidedNotif?.purchaseToken || oneTimeNotif?.purchaseToken || '');
    const notifType = Number(subNotif?.notificationType || oneTimeNotif?.notificationType || 0);
    // Google Play Subscription RTDN: 12=REVOKED, 13=EXPIRED; VoidedPurchase = refund/chargeback
    const isRevokeOrExpire = Boolean(voidedNotif) || notifType === 12 || notifType === 13;

    if (isRevokeOrExpire && token) {
      const eventType = voidedNotif ? 'REFUND' : (notifType === 12 ? 'REVOKE' : 'EXPIRED');
      const txMatch = await MobileBillingTransaction.findOne({
        platform: 'google_play',
        purchaseToken: token,
        status: 'verified',
      }).lean();
      if (txMatch) {
        const result = await billing.handleStoreRefundOrRevoke({
          platform: 'google_play',
          storeTransactionId: txMatch.storeTransactionId,
          eventType,
          reason: `Google RTDN ${eventType}`,
          reqMeta: { ip: req.ip || '', userAgent: String(req.headers['user-agent'] || '') },
        });
        return res.json({ success: true, data: result });
      }
      return res.json({ success: true, matched: false });
    }

    return res.json({ success: true, ignored: true });
  } catch (err) {
    logger.error('[MOBILE_BILLING] google webhook error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi xử lý RTDN Google Play.' });
  }
});

module.exports = router;
