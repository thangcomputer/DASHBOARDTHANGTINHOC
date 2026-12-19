'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const {
  createAppleAppStoreJwt,
  decodeJwsPayload,
  verifyAppleTransaction,
} = require('../../services/storeVerifiers/appleAppStoreVerifier');
const {
  _clearTokenCache,
  getGooglePlayAccessToken,
  parseGoogleServiceAccount,
  verifyGooglePlayPurchase,
} = require('../../services/storeVerifiers/googlePlayVerifier');
const billingService = require('../../services/mobileBillingService');

function makeUnsignedJws(payloadObj) {
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  return `${header}.${payload}.fakesig`;
}

test('Apple App Store Verifier: signs ES256 JWT, verifies transaction, falls back to sandbox on 404, rejects mismatch & revocation', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const jwt = createAppleAppStoreJwt({
    issuerId: 'issuer-123',
    keyId: 'KEY123',
    privateKey,
    bundleId: 'vn.thangcomputer.thangtinhoc.mobile',
    nowSec: 1700000000,
  });

  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const claims = decodeJwsPayload(jwt);
  assert.equal(header.alg, 'ES256');
  assert.equal(header.kid, 'KEY123');
  assert.equal(claims.iss, 'issuer-123');
  assert.equal(claims.bid, 'vn.thangcomputer.thangtinhoc.mobile');
  assert.equal(claims.aud, 'appstoreconnect-v1');

  const sigValid = crypto.verify(
    'sha256',
    Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8'),
    { key: publicKey, dsaEncoding: 'ieee-p1363' },
    Buffer.from(parts[2], 'base64url'),
  );
  assert.equal(sigValid, true);

  const calls = [];
  const signedTx = makeUnsignedJws({
    transactionId: '2000000123',
    originalTransactionId: '2000000100',
    bundleId: 'vn.thangcomputer.thangtinhoc.mobile',
    productId: 'vn.thangcomputer.thangtinhoc.ai.3m',
    environment: 'Sandbox',
    type: 'Auto-Renewable Subscription',
    price: 149000000,
    currency: 'VND',
  });

  const fetchFallbackMock = async (url) => {
    calls.push(url);
    if (url.startsWith('https://api.storekit.itunes.apple.com/')) {
      return {
        ok: false,
        status: 404,
        json: async () => ({ errorCode: 4040010, errorMessage: 'Transaction id not found' }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ signedTransactionInfo: signedTx }),
    };
  };

  const okRes = await verifyAppleTransaction({
    storeTransactionId: '2000000123',
    productId: 'vn.thangcomputer.thangtinhoc.ai.3m',
    environment: 'production',
    config: {
      issuerId: 'issuer-123',
      keyId: 'KEY123',
      privateKey,
      bundleId: 'vn.thangcomputer.thangtinhoc.mobile',
    },
    fetchImpl: fetchFallbackMock,
  });

  assert.equal(calls.length, 2);
  assert.ok(calls[0].startsWith('https://api.storekit.itunes.apple.com/'));
  assert.ok(calls[1].startsWith('https://api.storekit-sandbox.itunes.apple.com/'));
  assert.equal(okRes.valid, true);
  assert.equal(okRes.environment, 'sandbox');
  assert.equal(okRes.amount, 149000);
  assert.equal(okRes.source, 'apple_app_store_server_api_v2');

  const mismatchRes = await verifyAppleTransaction({
    storeTransactionId: '2000000123',
    productId: 'vn.thangcomputer.thangtinhoc.ai.12m',
    environment: 'sandbox',
    config: {
      issuerId: 'issuer-123',
      keyId: 'KEY123',
      privateKey,
      bundleId: 'vn.thangcomputer.thangtinhoc.mobile',
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ signedTransactionInfo: signedTx }),
    }),
  });
  assert.equal(mismatchRes.valid, false);

  const revokedSigned = makeUnsignedJws({
    transactionId: '2000000999',
    bundleId: 'vn.thangcomputer.thangtinhoc.mobile',
    productId: 'vn.thangcomputer.thangtinhoc.ai.3m',
    revocationDate: 1700001000000,
  });
  const revokedRes = await verifyAppleTransaction({
    storeTransactionId: '2000000999',
    productId: 'vn.thangcomputer.thangtinhoc.ai.3m',
    environment: 'sandbox',
    config: {
      issuerId: 'issuer-123',
      keyId: 'KEY123',
      privateKey,
      bundleId: 'vn.thangcomputer.thangtinhoc.mobile',
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ signedTransactionInfo: revokedSigned }),
    }),
  });
  assert.equal(revokedRes.valid, false);
});

test('Google Play Verifier: exchanges RS256 OAuth2 token, verifies in-app & subs purchases, rejects canceled/expired', async () => {
  _clearTokenCache();
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const serviceAccountJson = JSON.stringify({
    client_email: 'billing@thangtinhoc.iam.gserviceaccount.com',
    private_key: privateKey,
  });

  const parsedSa = parseGoogleServiceAccount(Buffer.from(serviceAccountJson).toString('base64'));
  assert.equal(parsedSa.client_email, 'billing@thangtinhoc.iam.gserviceaccount.com');

  let oauthCount = 0;
  const mockFetch = async (url) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      oauthCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'goog-token-abc', expires_in: 3600 }),
      };
    }
    if (url.includes('/purchases/products/vn.thangcomputer.thangtinhoc.ai.1d/tokens/tok-ok')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          orderId: 'GPA.1234-5678-9012',
          purchaseState: 0,
          purchaseType: 0,
          acknowledgementState: 0,
          consumptionState: 0,
        }),
      };
    }
    if (url.includes('/purchases/products/vn.thangcomputer.thangtinhoc.ai.1d/tokens/tok-cancel')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          orderId: 'GPA.0000',
          purchaseState: 1,
        }),
      };
    }
    if (url.includes('/purchases/subscriptionsv2/tokens/sub-active')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
          latestOrderId: 'GPA.9999-1111',
          lineItems: [{ productId: 'vn.thangcomputer.thangtinhoc.ai.3m' }],
        }),
      };
    }
    if (url.includes('/purchases/subscriptionsv2/tokens/sub-expired')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED',
          latestOrderId: 'GPA.9999-0000',
          lineItems: [{ productId: 'vn.thangcomputer.thangtinhoc.ai.3m' }],
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({ error: { message: 'Not found' } }) };
  };

  const token = await getGooglePlayAccessToken(parsedSa, mockFetch);
  assert.equal(token, 'goog-token-abc');

  const inAppOk = await verifyGooglePlayPurchase({
    productId: 'vn.thangcomputer.thangtinhoc.ai.1d',
    purchaseToken: 'tok-ok',
    storeProductType: 'in-app',
    config: { serviceAccountJson, packageName: 'vn.thangcomputer.thangtinhoc.mobile' },
    fetchImpl: mockFetch,
  });
  assert.equal(inAppOk.valid, true);
  assert.equal(inAppOk.environment, 'sandbox');
  assert.equal(inAppOk.storeTransactionId, 'GPA.1234-5678-9012');
  assert.equal(oauthCount, 1);

  const inAppCancel = await verifyGooglePlayPurchase({
    productId: 'vn.thangcomputer.thangtinhoc.ai.1d',
    purchaseToken: 'tok-cancel',
    storeProductType: 'in-app',
    config: { serviceAccountJson, packageName: 'vn.thangcomputer.thangtinhoc.mobile' },
    fetchImpl: mockFetch,
  });
  assert.equal(inAppCancel.valid, false);

  const subOk = await verifyGooglePlayPurchase({
    productId: 'vn.thangcomputer.thangtinhoc.ai.3m',
    purchaseToken: 'sub-active',
    storeProductType: 'subs',
    config: { serviceAccountJson, packageName: 'vn.thangcomputer.thangtinhoc.mobile' },
    fetchImpl: mockFetch,
  });
  assert.equal(subOk.valid, true);
  assert.equal(subOk.environment, 'production');

  const subExpired = await verifyGooglePlayPurchase({
    productId: 'vn.thangcomputer.thangtinhoc.ai.3m',
    purchaseToken: 'sub-expired',
    storeProductType: 'subs',
    config: { serviceAccountJson, packageName: 'vn.thangcomputer.thangtinhoc.mobile' },
    fetchImpl: mockFetch,
  });
  assert.equal(subExpired.valid, false);
});

test('MobileBillingService: preserves 6-item catalog, resolves active SKUs, and ignores retired Meet/XP SKUs', () => {
  assert.equal(billingService.PRODUCT_CLASSIFICATION_CATALOG.length, 6);
  assert.equal(billingService.STORE_SKU_CATALOG.prefix, 'vn.thangcomputer.thangtinhoc');

  const ai3m = billingService.resolveStoreSku('vn.thangcomputer.thangtinhoc.ai.3m');
  assert.equal(ai3m.productCategory, 'digital_ai_package');
  assert.equal(ai3m.targetEntityId, '3m');
  assert.equal(ai3m.storeType, 'subs');

  const ai1d = billingService.resolveStoreSku('vn.thangcomputer.thangtinhoc.ai.1d');
  assert.equal(ai1d.productCategory, 'digital_ai_package');
  assert.equal(ai1d.targetEntityId, '1d');
  assert.equal(ai1d.isConsumable, true);

  const course = billingService.resolveStoreSku('vn.thangcomputer.thangtinhoc.course.excel-co-ban');
  assert.equal(course.productCategory, 'digital_dewskill_class');
  assert.equal(course.targetEntityId, 'excel-co-ban');
  assert.equal(course.storeType, 'in-app');

  assert.equal(billingService.resolveStoreSku('vn.thangcomputer.thangtinhoc.sub.3m'), null);
  assert.equal(billingService.resolveStoreSku('vn.thangcomputer.thangtinhoc.sub.lifetime'), null);
  assert.equal(billingService.resolveStoreSku('vn.thangcomputer.thangtinhoc.xp.100'), null);
  assert.equal(billingService.resolveStoreSku('vn.thangcomputer.thangtinhoc.xp.300'), null);
});

test('Store release readiness: Admin SKU fields, Apple 3.1.2 renewal disclosures, zero native steering, and canonical legal URLs', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ROOT = path.resolve(__dirname, '../..');
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  const classService = read('services/dewskillClassService.js');
  assert.match(classService, /out\.appleProductId\s*=/);
  assert.match(classService, /out\.googleProductId\s*=/);

  const formModal = read('client/src/components/admin/dewskillClasses/DewskillClassFormModal.jsx');
  assert.match(formModal, /dew-class-apple-sku/);
  assert.match(formModal, /dew-class-google-sku/);
  assert.match(formModal, /appleProductId:\s*form\.appleProductId\.trim\(\)/);
  assert.match(formModal, /googleProductId:\s*form\.googleProductId\.trim\(\)/);

  const enrollModal = read('thang-tin-hoc-mobile/src/components/dewskill/DewCourseEnrollmentModal.tsx');
  assert.match(enrollModal, /https:\/\/dashboard\.thangtinhoc\.edu\.vn\/terms-of-service/);
  assert.match(enrollModal, /https:\/\/dashboard\.thangtinhoc\.edu\.vn\/privacy-policy/);
  assert.match(enrollModal, /tự động gia hạn trừ khi bạn hủy ít nhất 24 giờ/);
  assert.match(enrollModal, /\{!isNativeStoreApp \? \([\s\S]*?Tư vấn Zalo/);

  const aiModal = read('thang-tin-hoc-mobile/src/components/dewskill/DewAiPackagesModal.tsx');
  assert.match(aiModal, /https:\/\/dashboard\.thangtinhoc\.edu\.vn\/terms-of-service/);
  assert.match(aiModal, /https:\/\/dashboard\.thangtinhoc\.edu\.vn\/privacy-policy/);
  assert.match(aiModal, /tự động gia hạn qua tài khoản Apple ID/);
  assert.match(aiModal, /tự động gia hạn qua Google Play/);

  const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.equal(featureScreens.includes('WEB-ONLY TẠM THỜI'), false);

  const appConfig = JSON.parse(read('thang-tin-hoc-mobile/app.json')).expo;
  assert.equal(appConfig.ios?.supportsTablet, false);
  assert.equal(appConfig.ios?.infoPlist?.NSAppTransportSecurity?.NSAllowsArbitraryLoads, false);
  assert.ok(Array.isArray(appConfig.android?.blockedPermissions));
  assert.ok(appConfig.android.blockedPermissions.includes('android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK'));
  assert.ok(appConfig.android.blockedPermissions.includes('android.permission.SYSTEM_ALERT_WINDOW'));
  const audioPlugin = (appConfig.plugins || []).find((p) => Array.isArray(p) && p[0] === 'expo-audio');
  assert.ok(audioPlugin && audioPlugin[1]?.enableBackgroundPlayback === false && audioPlugin[1]?.microphonePermission);

  const legalScreen = read('thang-tin-hoc-mobile/src/screens/LegalDocumentScreen.tsx');
  assert.match(legalScreen, /https:\/\/dashboard\.thangtinhoc\.edu\.vn\/privacy-policy/);
  assert.match(legalScreen, /https:\/\/dashboard\.thangtinhoc\.edu\.vn\/terms-of-service/);

  const policyRoutes = read('routes/publicPolicyRoutes.js');
  assert.match(policyRoutes, /router\.get\('\/bao-mat'.*\/privacy-policy/);
  assert.match(policyRoutes, /router\.get\('\/dieu-khoan'.*\/terms-of-service/);
  assert.match(policyRoutes, /router\.get\('\/xoa-tai-khoan'.*\/delete-account/);
});
