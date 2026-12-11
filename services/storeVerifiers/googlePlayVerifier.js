'use strict';

const crypto = require('crypto');
const fs = require('fs');

const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ANDROID_PUBLISHER_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const ANDROID_PUBLISHER_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3';

const tokenCache = new Map();

function makeGoogleError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function parseGoogleServiceAccount(raw) {
  if (!raw) {
    throw makeGoogleError(
      412,
      'Chưa cấu hình GOOGLE_PLAY_SERVICE_ACCOUNT_JSON.',
      'STORE_CREDENTIALS_MISSING',
    );
  }
  let parsed = null;
  if (typeof raw === 'object' && !Buffer.isBuffer(raw)) {
    parsed = { ...raw };
  } else {
    const str = String(raw).trim();
    if (!str) {
      throw makeGoogleError(412, 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON rỗng.', 'STORE_CREDENTIALS_MISSING');
    }
    if (str.startsWith('{')) {
      parsed = JSON.parse(str);
    } else if (fs.existsSync(str)) {
      parsed = JSON.parse(fs.readFileSync(str, 'utf8'));
    } else {
      const decoded = Buffer.from(str, 'base64').toString('utf8');
      parsed = JSON.parse(decoded);
    }
  }
  if (!parsed?.client_email || !parsed?.private_key) {
    throw makeGoogleError(
      412,
      'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON thiếu client_email hoặc private_key.',
      'STORE_CREDENTIALS_INVALID',
    );
  }
  return {
    ...parsed,
    private_key: String(parsed.private_key).replace(/\\n/g, '\n'),
  };
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64url');
}

async function getGooglePlayAccessToken(serviceAccount, fetchImpl = globalThis.fetch) {
  const sa = parseGoogleServiceAccount(serviceAccount);
  const nowMs = Date.now();
  const cached = tokenCache.get(sa.client_email);
  if (cached && cached.expiresAtMs > nowMs + 60_000) {
    return cached.accessToken;
  }
  if (typeof fetchImpl !== 'function') {
    throw makeGoogleError(500, 'Thiếu fetch client để xác thực Google OAuth2.', 'FETCH_UNAVAILABLE');
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: sa.client_email,
    scope: ANDROID_PUBLISHER_SCOPE,
    aud: GOOGLE_OAUTH_TOKEN_URL,
    iat: nowSec,
    exp: nowSec + 3600,
  };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), sa.private_key);
  const assertion = `${signingInput}.${base64UrlEncode(signature)}`;

  const formBody = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  }).toString();

  const res = await fetchImpl(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data?.access_token) {
    throw makeGoogleError(
      502,
      data?.error_description || data?.error || `Không lấy được access token Google Play (HTTP ${res.status}).`,
      'GOOGLE_OAUTH_FAILED',
    );
  }
  const expiresInSec = Math.max(120, Number(data.expires_in) || 3600);
  tokenCache.set(sa.client_email, {
    accessToken: data.access_token,
    expiresAtMs: nowMs + (expiresInSec - 60) * 1000,
  });
  return data.access_token;
}

function _clearTokenCache() {
  tokenCache.clear();
}

async function verifyGooglePlayPurchase({
  productId = '',
  purchaseToken = '',
  storeTransactionId = '',
  storeProductType = 'in-app',
  config = null,
  fetchImpl = globalThis.fetch,
}) {
  const serviceAccountRaw = config?.serviceAccountJson ?? process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  const packageName = config?.packageName ?? process.env.GOOGLE_PLAY_PACKAGE_NAME;

  const missing = [];
  if (!serviceAccountRaw) missing.push('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
  if (!packageName) missing.push('GOOGLE_PLAY_PACKAGE_NAME');
  if (missing.length > 0) {
    throw makeGoogleError(
      412,
      `Chưa cấu hình Google Play Developer API (${missing.join(', ')}).`,
      'STORE_CREDENTIALS_MISSING',
    );
  }

  const tokenStr = String(purchaseToken || '').trim();
  if (!tokenStr) {
    throw makeGoogleError(400, 'Thiếu purchaseToken từ Google Play.', 'MISSING_PURCHASE_TOKEN');
  }
  if (typeof fetchImpl !== 'function') {
    throw makeGoogleError(500, 'Thiếu fetch client để kết nối Google Play API.', 'FETCH_UNAVAILABLE');
  }

  const sa = parseGoogleServiceAccount(serviceAccountRaw);
  const accessToken = await getGooglePlayAccessToken(sa, fetchImpl);
  const isSubs = storeProductType === 'subs' || storeProductType === 'subscription';

  const endpoint = isSubs
    ? `${ANDROID_PUBLISHER_BASE}/applications/${encodeURIComponent(packageName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(tokenStr)}`
    : `${ANDROID_PUBLISHER_BASE}/applications/${encodeURIComponent(packageName)}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(tokenStr)}`;

  const res = await fetchImpl(endpoint, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok || !data) {
    return {
      valid: false,
      message: data?.error?.message || `Google Play Developer API trả về HTTP ${res.status}`,
      status: res.status,
    };
  }

  if (isSubs) {
    const activeStates = new Set([
      'SUBSCRIPTION_STATE_ACTIVE',
      'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
    ]);
    if (!activeStates.has(String(data.subscriptionState || ''))) {
      return {
        valid: false,
        message: `Gói thuê bao Google Play không ở trạng thái hiệu lực (${data.subscriptionState || 'UNKNOWN'}).`,
      };
    }
    const lineItems = Array.isArray(data.lineItems) ? data.lineItems : [];
    if (productId && lineItems.length > 0 && !lineItems.some((item) => item?.productId === productId)) {
      return {
        valid: false,
        message: 'Mã gói thuê bao Google Play không khớp.',
      };
    }
    const isTest = Boolean(data.testPurchase);
    return {
      valid: true,
      environment: isTest ? 'sandbox' : 'production',
      storeTransactionId: String(data.latestOrderId || storeTransactionId || tokenStr.slice(0, 64)),
      originalTransactionId: String(data.linkedPurchaseToken || tokenStr.slice(0, 64)),
      productId: String(productId || lineItems[0]?.productId || ''),
      source: 'google_play_developer_api_v3',
      summary: {
        subscriptionState: data.subscriptionState,
        regionCode: data.regionCode || '',
        lineItems,
      },
    };
  }

  if (Number(data.purchaseState) !== 0) {
    const label = Number(data.purchaseState) === 1
      ? 'Giao dịch Google Play đã bị hủy'
      : 'Giao dịch Google Play đang chờ xử lý';
    return {
      valid: false,
      message: label,
    };
  }

  // purchaseType: 0 = Test, 1 = Promo, undefined/null = Standard paid purchase
  const isTest = data.purchaseType === 0 || data.purchaseType === '0';
  return {
    valid: true,
    environment: isTest ? 'sandbox' : 'production',
    storeTransactionId: String(data.orderId || storeTransactionId || tokenStr.slice(0, 64)),
    originalTransactionId: String(data.orderId || ''),
    productId: String(productId || ''),
    source: 'google_play_developer_api_v3',
    summary: {
      purchaseState: data.purchaseState,
      acknowledgementState: data.acknowledgementState,
      consumptionState: data.consumptionState,
      purchaseTimeMillis: data.purchaseTimeMillis || null,
      purchaseType: data.purchaseType ?? null,
    },
  };
}

module.exports = {
  _clearTokenCache,
  getGooglePlayAccessToken,
  parseGoogleServiceAccount,
  verifyGooglePlayPurchase,
};
