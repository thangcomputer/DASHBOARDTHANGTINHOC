'use strict';

const crypto = require('crypto');

const APPLE_PROD_HOST = 'https://api.storekit.itunes.apple.com';
const APPLE_SANDBOX_HOST = 'https://api.storekit-sandbox.itunes.apple.com';

function makeAppleError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64url');
}

function decodeJwsPayload(jws) {
  const raw = String(jws || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 3 || !parts[1]) {
    throw makeAppleError(400, 'Dữ liệu JWS từ Apple không hợp lệ.', 'APPLE_INVALID_JWS');
  }
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw makeAppleError(400, 'Không giải mã được payload JWS từ Apple.', 'APPLE_INVALID_JWS');
  }
}

function createAppleAppStoreJwt({
  issuerId,
  keyId,
  privateKey,
  bundleId,
  nowSec = Math.floor(Date.now() / 1000),
}) {
  if (!issuerId || !keyId || !privateKey || !bundleId) {
    throw makeAppleError(
      412,
      'Thiếu thông số cấu hình Apple App Store Server API.',
      'STORE_CREDENTIALS_MISSING',
    );
  }
  const normalizedKey = String(privateKey).replace(/\\n/g, '\n').trim();
  const iat = Math.floor(Number(nowSec) || Math.floor(Date.now() / 1000));
  const header = { alg: 'ES256', kid: String(keyId).trim(), typ: 'JWT' };
  const payload = {
    iss: String(issuerId).trim(),
    iat,
    exp: iat + 300,
    aud: 'appstoreconnect-v1',
    bid: String(bundleId).trim(),
  };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signature = crypto.sign('sha256', Buffer.from(signingInput, 'utf8'), {
    key: normalizedKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

async function fetchAppleTransactionEndpoint(host, transactionId, token, fetchImpl) {
  const url = `${host}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { ok: res.ok, status: res.status, body };
}

async function verifyAppleTransaction({
  storeTransactionId,
  productId = '',
  environment = 'sandbox',
  jwsRepresentation = '',
  config = null,
  fetchImpl = globalThis.fetch,
}) {
  const issuerId = config?.issuerId ?? process.env.APPLE_IAP_ISSUER_ID;
  const keyId = config?.keyId ?? process.env.APPLE_IAP_KEY_ID;
  const privateKey = config?.privateKey ?? process.env.APPLE_IAP_PRIVATE_KEY;
  const bundleId = config?.bundleId ?? process.env.APPLE_BUNDLE_ID;

  const missing = [];
  if (!issuerId) missing.push('APPLE_IAP_ISSUER_ID');
  if (!keyId) missing.push('APPLE_IAP_KEY_ID');
  if (!privateKey) missing.push('APPLE_IAP_PRIVATE_KEY');
  if (!bundleId) missing.push('APPLE_BUNDLE_ID');
  if (missing.length > 0) {
    throw makeAppleError(
      412,
      `Chưa cấu hình Apple App Store Server API (${missing.join(', ')}).`,
      'STORE_CREDENTIALS_MISSING',
    );
  }

  let txId = String(storeTransactionId || '').trim();
  if (!txId && jwsRepresentation) {
    try {
      const localDecoded = decodeJwsPayload(jwsRepresentation);
      txId = String(localDecoded.transactionId || '').trim();
    } catch {
      // ignore; handled below
    }
  }
  if (!txId) {
    throw makeAppleError(400, 'Thiếu mã giao dịch Apple IAP (transactionId).', 'MISSING_STORE_TRANSACTION');
  }
  if (typeof fetchImpl !== 'function') {
    throw makeAppleError(500, 'Thiếu fetch client để kết nối Apple App Store API.', 'FETCH_UNAVAILABLE');
  }

  const token = createAppleAppStoreJwt({ issuerId, keyId, privateKey, bundleId });
  const primaryHost = environment === 'production' ? APPLE_PROD_HOST : APPLE_SANDBOX_HOST;
  let resp = await fetchAppleTransactionEndpoint(primaryHost, txId, token, fetchImpl);

  // Apple App Review runs sandbox receipts even against production-signed binaries: fallback once on 404 / 4040010.
  if (!resp.ok && primaryHost === APPLE_PROD_HOST && (resp.status === 404 || resp.body?.errorCode === 4040010)) {
    resp = await fetchAppleTransactionEndpoint(APPLE_SANDBOX_HOST, txId, token, fetchImpl);
  }

  if (!resp.ok) {
    const errMsg = resp.body?.errorMessage || `Apple App Store trả về HTTP ${resp.status}`;
    return {
      valid: false,
      message: errMsg,
      status: resp.status,
      errorCode: resp.body?.errorCode || null,
    };
  }

  const signedInfo = resp.body?.signedTransactionInfo;
  if (!signedInfo) {
    return {
      valid: false,
      message: 'Apple App Store không trả về signedTransactionInfo.',
    };
  }

  const tx = decodeJwsPayload(signedInfo);
  if (tx.bundleId !== bundleId) {
    return {
      valid: false,
      message: 'Bundle ID không khớp với ứng dụng.',
    };
  }
  if (productId && tx.productId && tx.productId !== productId) {
    return {
      valid: false,
      message: 'Mã sản phẩm Apple IAP không khớp.',
    };
  }
  if (tx.revocationDate) {
    return {
      valid: false,
      message: 'Giao dịch Apple IAP đã bị hoàn tiền hoặc thu hồi.',
    };
  }

  const resolvedEnv = String(tx.environment || environment).toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';
  const parsedAmount = tx.price != null && Number.isFinite(Number(tx.price))
    ? Math.round(Number(tx.price) / 1000)
    : undefined;

  return {
    valid: true,
    environment: resolvedEnv,
    storeTransactionId: String(tx.transactionId || txId),
    originalTransactionId: String(tx.originalTransactionId || ''),
    productId: String(tx.productId || productId),
    amount: parsedAmount,
    currency: String(tx.currency || 'VND'),
    source: 'apple_app_store_server_api_v2',
    summary: {
      bundleId: tx.bundleId,
      type: tx.type || '',
      purchaseDate: tx.purchaseDate || null,
      expiresDate: tx.expiresDate || null,
      storefront: tx.storefront || '',
    },
  };
}

module.exports = {
  createAppleAppStoreJwt,
  decodeJwsPayload,
  verifyAppleTransaction,
};
