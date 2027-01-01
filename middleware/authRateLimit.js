/**
 * Rate limiting cho /api/auth - chống brute-force và lạm dụng CAPTCHA.
 * Giá trị có thể chỉnh qua biến môi trường (xem README).
 */
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

function parseMax(envKey, defaultVal) {
  const raw = process.env[envKey];
  if (raw === undefined || raw === '') return defaultVal;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : defaultVal;
}

const jsonMessage = (message) => ({ success: false, code: 'RATE_LIMITED', message });

function rateLimitHandler(baseMessage) {
  return (req, res, _next, options) => {
    const windowMs = Number(options?.windowMs) || 60_000;
    const resetMs = req.rateLimit?.resetTime instanceof Date
      ? req.rateLimit.resetTime.getTime()
      : Date.now() + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - Date.now()) / 1000));
    const lockDurationSeconds = Math.max(1, Math.ceil(windowMs / 1000));
    res.set('Retry-After', String(retryAfterSeconds));
    res.status(options?.statusCode || 429).json({
      success: false,
      publicMessage: true,
      code: 'RATE_LIMITED',
      retryAfterSeconds,
      lockDurationSeconds,
      message: baseMessage,
    });
  };
}

const skipInDev = () => process.env.NODE_ENV === 'development';

function clientIpKey(req) {
  const rawIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  return ipKeyGenerator(rawIp);
}

function loginAccountIdentifier(req) {
  const raw = req.body?.identifier || req.body?.phone || req.body?.deviceFingerprint || 'anon';
  return String(raw).trim().toLowerCase().slice(0, 80) || 'anon';
}

function buildLoginLimiter({ windowMs, max, keyGenerator, skipSuccessfulRequests = false, message }) {
  return rateLimit({
    windowMs,
    max,
    keyGenerator,
    skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipInDev,
    handler: rateLimitHandler(message),
    message: jsonMessage(message),
  });
}

const BURST_MESSAGE = 'Phát hiện đăng nhập dồn dập từ mạng này. Vui lòng đợi vài giây rồi thử lại.';
const IP_MESSAGE = 'Đăng nhập quá nhiều lần từ địa chỉ này. Vui lòng thử lại sau ít phút.';

/** Chống spam đăng nhập hàng loạt từ 1 mạng (10 giây). Mức cao để cả lớp chung một mạng vào cùng lúc. */
const loginBurstLimiter = buildLoginLimiter({
  windowMs: 10 * 1000,
  max: () => parseMax('RATE_LIMIT_LOGIN_BURST_MAX', 60),
  keyGenerator: (req) => `burst:${clientIpKey(req)}`,
  message: BURST_MESSAGE,
});

/**
 * Giới hạn số lần đăng nhập SAI từ 1 mạng trong 15 phút.
 * Không dùng skipSuccessfulRequests của express-rate-limit: nó đếm trước rồi mới trừ,
 * nên cả lớp bấm đúng mật khẩu cùng lúc vẫn bị chặn.
 */
function buildFailedLoginIpLimiter({ windowMs, max, message }) {
  const entries = new Map();
  const reject = rateLimitHandler(message);
  return (req, res, next) => {
    if (skipInDev()) return next();
    const now = Date.now();
    const key = clientIpKey(req);
    let entry = entries.get(key);
    if (!entry || entry.resetAt <= now) {
      if (entries.size >= 5000) {
        for (const [k, v] of entries) if (v.resetAt <= now) entries.delete(k);
      }
      entry = { failed: 0, resetAt: now + windowMs };
      entries.set(key, entry);
    }
    if (entry.failed >= max()) {
      req.rateLimit = { resetTime: new Date(entry.resetAt) };
      return reject(req, res, next, { windowMs });
    }
    res.on('finish', () => {
      if (res.statusCode >= 400) entry.failed += 1;
    });
    return next();
  };
}

const loginIpLimiter = buildFailedLoginIpLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => parseMax('RATE_LIMIT_LOGIN_MAX', 25),
  message: IP_MESSAGE,
});

/** Cổng quản trị / nhân viên giữ mức chặt: đếm mọi lượt, đúng hay sai. */
const internalBurstLimiter = buildLoginLimiter({
  windowMs: 10 * 1000,
  max: () => parseMax('RATE_LIMIT_INTERNAL_LOGIN_BURST_MAX', 8),
  keyGenerator: (req) => `burst:${clientIpKey(req)}`,
  message: BURST_MESSAGE,
});
const internalIpLimiter = buildLoginLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => parseMax('RATE_LIMIT_LOGIN_MAX', 25),
  keyGenerator: (req) => `ip:${clientIpKey(req)}`,
  message: IP_MESSAGE,
});

/** Chống dò mật khẩu theo từng tài khoản/thiết bị cụ thể (chỉ đếm lần thất bại) */
const loginAccountLimiter = buildLoginLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => parseMax('RATE_LIMIT_LOGIN_ACCOUNT_MAX', 8),
  keyGenerator: (req) => `acct:${clientIpKey(req)}:${loginAccountIdentifier(req)}`,
  skipSuccessfulRequests: true,
  message: 'Tài khoản này thử đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.',
});

/** Đăng nhập học viên/giảng viên - 3 tầng: Burst IP -> lần sai theo IP 15p -> Tài khoản 15p */
const loginLimiter = [loginBurstLimiter, loginIpLimiter, loginAccountLimiter];
/** Đăng nhập quản trị, nhân viên và bước xác thực hai lớp */
const internalLoginLimiter = [internalBurstLimiter, internalIpLimiter, loginAccountLimiter];

/** Lấy CAPTCHA SVG */
const captchaLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseMax('RATE_LIMIT_CAPTCHA_MAX', 120),
  standardHeaders: true,
  legacyHeaders: false,
  message: jsonMessage('Yêu cầu mã xác thực quá nhanh. Vui lòng đợi rồi thử lại.'),
});

/** Refresh token - vừa phải để app không bị chặn khi nhiều tab */
const refreshTokenLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseMax('RATE_LIMIT_REFRESH_MAX', 200),
  standardHeaders: true,
  legacyHeaders: false,
  message: jsonMessage('Quá nhiều yêu cầu làm mới phiên. Vui lòng thử lại sau.'),
});

/** Quên mật khẩu / đặt lại / đăng ký - window dài hơn */
const sensitiveFlowLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: parseMax('RATE_LIMIT_SENSITIVE_MAX', 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: jsonMessage('Quá nhiều yêu cầu từ địa chỉ này. Vui lòng thử lại sau một lúc.'),
});

/** Kiểm tra role theo SĐT/email - hạn chế enumeration */
const checkRoleLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseMax('RATE_LIMIT_CHECK_ROLE_MAX', 60),
  standardHeaders: true,
  legacyHeaders: false,
  message: jsonMessage('Quá nhiều yêu cầu kiểm tra. Vui lòng thử lại sau.'),
});

module.exports = {
  loginLimiter,
  internalLoginLimiter,
  captchaLimiter,
  refreshTokenLimiter,
  sensitiveFlowLimiter,
  checkRoleLimiter,
};
