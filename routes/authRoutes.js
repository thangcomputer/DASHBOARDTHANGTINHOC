const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const blacklist = require('../middleware/tokenBlacklist');
const { authMiddleware } = require('../middleware/auth');
const { policyShadowAuth } = require('../middleware/policyShadowAuth');
const {
  loginLimiter,
  internalLoginLimiter,
  captchaLimiter,
  refreshTokenLimiter,
  sensitiveFlowLimiter,
  checkRoleLimiter,
} = require('../middleware/authRateLimit');
const SystemSettings = require('../models/SystemSettings');
const { verifyAdminPassword } = require('../utils/adminPassword');
const { issueCsrfToken } = require('../middleware/csrf');
const { generateSecret, verifyTotp, otpauthUrl } = require('../utils/totp');
const { invalidateSettingsCache } = require('../services/settingsCache');
const { enqueueOtp } = require('../services/queue/jobQueue');
const QRCode = require('qrcode');
const { generateTeacherCode } = require('../services/businessCodeService');
const { studentHasLearningAccess } = require('../services/enrollmentService');
const {
  recordStudentKnownDevice,
  notifyIfNewStudentDevice,
  isStudentAccountLocked,
  buildStudentLockedResponse,
} = require('../services/studentKnownDevices');
const { socialOAuthDisabled } = require('../utils/googleOAuthDisabled');
const { resolveFirstLoginSession } = require('../utils/firstLoginSession');
const { statusOf: subscriptionStatusOf, getXpConfig: getSubscriptionXpConfig } = require('../services/subscriptionService');
const { freePortalFlags, FREE_COURSE_NAME, saveFreeSurvey } = require('../services/freePortal');
const freePortalSocial = require('../services/freePortalSocial');
const freePortalOtp = require('../services/freePortalOtp');
const { isMobileMultiSessionAuthEnabled } = require('../config/mobileMultiSessionAuth');
const { revokeMobileSessionsForUser } = require('../services/mobileAuthSessionSecurity');
const deviceSessionService = require('../services/deviceSessionService');
const registeredDeviceService = require('../services/registeredDeviceService');
const adminOtp2faService = require('../services/adminOtp2faService');
const forgotPasswordOtpService = require('../services/forgotPasswordOtpService');
const {
  LOGIN_MAX_ATTEMPTS,
  getAccountLockSeconds,
  getMasterAdminLockState,
  recordMasterAdminFailure,
  resetMasterAdminFailures,
  buildTemporarilyLockedPayload,
  buildWrongPasswordPayload,
} = require('../services/loginAttemptService');
const {
  normalizeVNPhone,
  phoneLookupVariants,
  maskPhone,
} = require('../utils/phoneIdentity');

const router = express.Router();

// ─── Helpers ──────────────────────────────────────────────────────────────────
const svgCaptcha = require('svg-captcha');
const logger = require('../config/logger');
const INVALID_CREDENTIALS = {
  success: false,
  code: 'INVALID_CREDENTIALS',
  message: 'Số điện thoại hoặc mật khẩu không đúng',
};
const WRONG_PASSWORD_CREDENTIALS = {
  success: false,
  code: 'INVALID_CREDENTIALS',
  publicMessage: true,
  message: 'Mật khẩu không đúng.',
};
function accountNotFoundPayload(role, flow = 'login') {
  if (role === 'teacher') {
    return {
      success: false,
      code: 'ACCOUNT_NOT_FOUND',
      suggestRegister: true,
      message: flow === 'forgot'
        ? 'Tài khoản giảng viên không tồn tại. Vui lòng đăng ký hoặc liên hệ Học vụ.'
        : 'Tài khoản giảng viên không tồn tại. Vui lòng đăng ký hoặc liên hệ Học vụ để được cấp tài khoản.',
    };
  }
  return {
    success: false,
    code: 'ACCOUNT_NOT_FOUND',
    suggestRegister: true,
    message: flow === 'forgot'
      ? 'Tài khoản không tồn tại. Vui lòng đăng ký tài khoản mới.'
      : 'Tài khoản không tồn tại. Vui lòng đăng ký tài khoản mới để bắt đầu học.',
  };
}
const TEACHER_LOGIN_LOCK_THRESHOLD = LOGIN_MAX_ATTEMPTS;

function clearUserLoginFailures(user) {
  if (!user) return;
  user.loginAttempts = 0;
  if (user.lockUntil) user.lockUntil = undefined;
  if (user.loginLockUntil) user.loginLockUntil = null;
}

function rejectIfTemporarilyLocked(res, user, userRole) {
  const lockField = userRole === 'student' ? 'loginLockUntil' : 'lockUntil';
  const lockSeconds = getAccountLockSeconds(user, lockField);
  if (lockSeconds <= 0) return false;
  res.set('Retry-After', String(lockSeconds));
  res.status(403).json(buildTemporarilyLockedPayload({
    maxAttempts: LOGIN_MAX_ATTEMPTS,
    lockSeconds,
    lockUntil: user?.[lockField] || null,
  }));
  return true;
}

function sendFailedPasswordResponse(res, basePayload, attemptInfo) {
  if (attemptInfo?.isLocked && attemptInfo.lockSeconds > 0) {
    res.set('Retry-After', String(attemptInfo.lockSeconds));
    return res.status(403).json(buildTemporarilyLockedPayload({
      maxAttempts: attemptInfo.maxAttempts,
      lockSeconds: attemptInfo.lockSeconds,
      lockUntil: attemptInfo.lockUntil,
      lockDurationSeconds: attemptInfo.lockDurationSeconds,
    }));
  }
  return res.status(401).json(buildWrongPasswordPayload({ basePayload, attemptInfo }));
}

async function findPhoneMatches(value) {
  const phone = normalizeVNPhone(value);
  if (!phone) return [];
  const variants = phoneLookupVariants(phone);
  const phoneQuery = { $or: [{ phone: { $in: variants } }, { zalo: { $in: variants } }], deletedAt: null };
  const [teachers, students] = await Promise.all([
    Teacher.find(phoneQuery)
      .select('+password +refreshToken +mfaSecret')
      .limit(2),
    Student.find(phoneQuery)
      .select('+password +knownDevices')
      .limit(2),
  ]);
  return [
    ...teachers.map((user) => ({ type: 'teacher', user, role: user.role })),
    ...students.map((user) => ({ type: 'student', user, role: 'student' })),
  ];
}

async function lookupUserByPhone(value, requestedRole = null) {
  const phone = normalizeVNPhone(value);
  if (!phone) return null;
  const masterPhone = normalizeVNPhone(process.env.MASTER_ADMIN_PHONE);
  if (masterPhone && phone === masterPhone) {
    logger.warn({ phone: maskPhone(phone) }, '[AUTH] MASTER_ADMIN_PHONE cannot log in as another role');
    return null;
  }
  const matches = await findPhoneMatches(phone);
  if (matches.length !== 1) {
    if (matches.length > 1) {
      logger.warn({ phone: maskPhone(phone), count: matches.length }, '[AUTH] ambiguous phone identity');
    }
    return null;
  }
  const found = matches[0];
  if (requestedRole && found.role !== requestedRole) return null;
  return found;
}

async function recordFailedLoginAttempt(user, role, io) {
  if (typeof user?.incLoginAttempts !== 'function') return null;

  const lockField = role === 'student' ? 'loginLockUntil' : 'lockUntil';
  const rawLock = user[lockField];
  const lockExpired = rawLock && new Date(rawLock).getTime() <= Date.now();
  const isAlreadyLocked = !lockExpired && getAccountLockSeconds(user, lockField) > 0;
  const nextCount = lockExpired ? 1 : Number(user.loginAttempts || 0) + 1;
  const willLockTeacher = role === 'teacher'
    && !isAlreadyLocked
    && nextCount >= TEACHER_LOGIN_LOCK_THRESHOLD;

  const attemptInfo = await user.incLoginAttempts();
  if (!willLockTeacher) return attemptInfo;

  try {
    await revokeMobileSessionsForUser({
      userId: user._id,
      role: 'teacher',
      reason: 'account_locked',
      io,
    });
  } catch (cause) {
    const error = new Error('Teacher account was locked but mobile session revocation failed', { cause });
    error.code = 'MOBILE_SESSION_REVOCATION_FAILED';
    throw error;
  }
  return attemptInfo;
}

function mobileSessionRevocationFailure(res) {
  return res.status(503).json({
    success: false,
    code: 'MOBILE_SESSION_REVOCATION_FAILED',
    message: 'Không thể cập nhật an toàn các phiên đăng nhập trước. Vui lòng thử lại.',
  });
}

function disconnectUserSockets(io, userId) {
  if (!io || !userId) return;
  try {
    const userRoom = io.in(String(userId));
    userRoom.emit('auth:session-replaced', {});
    userRoom.disconnectSockets(true);
  } catch (error) {
    logger.warn({ err: error.message, userId: String(userId) }, '[AUTH] failed to disconnect replaced user sockets');
  }
}

async function revokePreviousMobileSessions({ userId, role, io }) {
  try {
    return await revokeMobileSessionsForUser({
      userId,
      role,
      reason: 'new_login',
      io,
    });
  } catch (cause) {
    const error = new Error('Failed to revoke previous mobile sessions', { cause });
    error.code = 'MOBILE_SESSION_REVOCATION_FAILED';
    throw error;
  }
}

// In-memory CAPTCHA store (cid → { text, expiresAt })
// Tự động dọn dẹp sau 5 phút
const captchaStore = new Map();
const CAPTCHA_TTL = 5 * 60 * 1000; // 5 phút
const captchaCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, c] of captchaStore.entries()) {
    if (c.expiresAt < now) captchaStore.delete(id);
  }
}, 60000);
if (typeof captchaCleanupTimer.unref === 'function') captchaCleanupTimer.unref();

/** So sánh refresh token đã lưu DB (chống timing attack) */
function safeEqualRefresh(stored, incoming) {
  if (!stored || !incoming || typeof stored !== 'string' || typeof incoming !== 'string') return false;
  const a = Buffer.from(stored, 'utf8');
  const b = Buffer.from(incoming, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Tạo JWT với audience ('public' hoặc 'internal') để phân tách 2 luồng */
const generateTokens = (payload, audience = 'public') => {
  const base = { ...payload, aud: audience };
  const accessToken = jwt.sign(base, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  const refreshToken = jwt.sign(base, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '3650d',
  });
  return { accessToken, refreshToken };
};

/**
 * Chặn đăng nhập khi còn phiên thật trên máy khác.
 * Chỉ báo xung đột khi refreshToken còn hiệu lực, chưa logout, và tài khoản đang online (socket).
 * Phiên cũ sau logout / đóng tab → tự dọn, không báo oan.
 */
async function clearStaleDeviceSession(Model, userId) {
  await Model.findByIdAndUpdate(userId, { $unset: { refreshToken: 1, deviceFingerprint: 1 } });
}

function isAccountSocketOnline(userId, role, onlineUsers, io) {
  if (!onlineUsers || !userId || !role) return false;
  const uid = String(userId);
  const sockets = io?.sockets?.sockets;
  return [...onlineUsers.values()].some((user) => {
    if (String(user?.userId || '') !== uid || String(user?.role || '') !== role) return false;
    if (!sockets) return true;
    return Boolean(user.socketId) && sockets.has(user.socketId);
  });
}

async function checkDeviceConflict(Model, userId, fp, force, req) {
  if (!fp || force) return null;
  const stored = await Model.findById(userId).select('+refreshToken +deviceFingerprint').lean();
  if (!stored?.deviceFingerprint || stored.deviceFingerprint === fp) return null;
  if (!stored.refreshToken) return null;

  try {
    jwt.verify(stored.refreshToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    await clearStaleDeviceSession(Model, userId);
    return null;
  }

  if (await blacklist.isBlacklisted(stored.refreshToken)) {
    await clearStaleDeviceSession(Model, userId);
    return null;
  }

  const onlineUsers = req?.app?.get?.('onlineUsers');
  const io = req?.app?.get?.('io');
  const roleHint = Model.modelName === 'Student' ? 'student' : 'teacher';
  if (io?.sockets?.sockets) {
    require('../config/presenceStore').dropOfflineSockets((socketId) => io.sockets.sockets.has(socketId));
  }
  if (!isAccountSocketOnline(userId, roleHint, onlineUsers, io)) {
    await clearStaleDeviceSession(Model, userId);
    return null;
  }

  return {
    success: false,
    code: 'DEVICE_CONFLICT',
    message: 'Tài khoản đang đăng nhập trên máy tính khác. Đăng nhập sẽ đăng xuất phiên đó. Bạn có muốn tiếp tục không?',
  };
}

function deviceProofCookieName(userId) {
  const cleanId = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return cleanId ? `cms_dp_${cleanId}` : '';
}

function getIncomingDeviceSecret(req, userId) {
  const fromBody = String(req?.body?.deviceSecret || '').trim();
  if (fromBody) return fromBody;
  const cookieName = deviceProofCookieName(userId);
  return cookieName ? String(req?.cookies?.[cookieName] || '').trim() : '';
}

function syncDeviceProofCookie(res, req, userId, secret) {
  const cookieName = deviceProofCookieName(userId);
  if (!res || typeof res.cookie !== 'function' || !cookieName || !secret) return;
  const secure = req?.secure || String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  res.cookie(cookieName, String(secret), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 400 * 24 * 60 * 60 * 1000,
    secure: Boolean(secure),
  });
}

/** HV/GV: 2 thiết bị cố định. Không xóa đăng ký khi logout. Không khóa tài khoản khi máy thứ 3. */
async function gateFixedRegisteredDevice(req, res, user, userRole) {
  if (!['student', 'teacher'].includes(userRole)) return true;
  const deviceKey = String(req.body?.deviceKey || req.body?.deviceFingerprint || '').trim();
  if (!deviceKey) return true;
  try {
    const incomingSecret = getIncomingDeviceSecret(req, user._id);
    const claim = await registeredDeviceService.claimLoginDevice({
      userId: user._id,
      role: userRole,
      deviceKey,
      deviceSecret: incomingSecret,
      platform: req.body?.platform || 'web',
      req,
    });
    req.fixedDeviceClaim = claim;
    const effectiveSecret = claim?.deviceSecret || incomingSecret;
    if (effectiveSecret) {
      req.resolvedDeviceSecret = effectiveSecret;
      syncDeviceProofCookie(res, req, user._id, effectiveSecret);
    }
    return true;
  } catch (err) {
    if (sendFixedDeviceError(res, err)) return false;
    throw err;
  }
}

/** Học viên/giảng viên: làm mới phiên không được đăng ký máy mới và không bỏ qua máy đã thu hồi. */
async function gateRefreshDevice(req, res, userId, role) {
  if (!['student', 'teacher'].includes(role)) return true;
  try {
    await registeredDeviceService.assertRefreshDevice({
      userId,
      role,
      deviceKey: req.body?.deviceKey || req.body?.deviceFingerprint,
      deviceSecret: getIncomingDeviceSecret(req, userId),
      platform: req.body?.platform || (req.headers['x-client-platform'] === 'mobile' ? 'mobile' : 'web'),
      req,
    });
    const activeSecret = getIncomingDeviceSecret(req, userId);
    if (activeSecret) syncDeviceProofCookie(res, req, userId, activeSecret);
    return true;
  } catch (err) {
    if (sendFixedDeviceError(res, err)) return false;
    if (err.code === 'DEVICE_REFRESH_UNREGISTERED') {
      res.status(403).json({
        success: false,
        code: err.code,
        message: err.message,
      });
      return false;
    }
    throw err;
  }
}

function sendFixedDeviceError(res, err) {
  if (err.code === 'DEVICE_NOT_REGISTERED_LIMIT_REACHED') {
    res.status(403).json({
      success: false,
      code: err.code,
      title: 'Đã đạt giới hạn thiết bị',
      message: registeredDeviceService.LIMIT_MESSAGE,
    });
    return true;
  }
  if (err.code === 'DEVICE_KEY_REQUIRED' || err.code === 'DEVICE_PROOF_INVALID') {
    res.status(err.status || 403).json({
      success: false,
      code: err.code,
      title: err.code === 'DEVICE_PROOF_INVALID' ? 'Không xác minh được thiết bị' : 'Thiếu thiết bị',
      message: err.message,
    });
    return true;
  }
  return false;
}

/** Bất cứ lần đăng nhập mới nào hợp lệ (khác trình duyệt cùng máy hoặc máy khác) → đá phiên cũ tức thì. */
async function confirmOrKickActiveSession(req, res, user, userRole, fingerprint) {
  const Model = userRole === 'student' ? Student : Teacher;
  await checkDeviceConflict(Model, user._id, fingerprint, false, req);
  const io = req.app.get('io');
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.markModified('tokenVersion');
  await revokePreviousMobileSessions({
    userId: user._id,
    role: userRole,
    io,
  });
  await deviceSessionService.revokeOtherDeviceSessions({
    userId: String(user._id),
    scope: 'mine',
    actor: { id: String(user._id), role: userRole },
    io,
    reason: 'session_replaced',
  });
  disconnectUserSockets(io, user._id);
  return true;
}

/** HV: ghi nhận thiết bị & vị trí mạng lịch sử (không thay DEVICE_CONFLICT 1 phiên). GV không gọi. */
function trackStudentKnownDevice(user, userRole, fingerprint, req, platformHint = '') {
  if (userRole !== 'student') return null;
  return recordStudentKnownDevice(user, fingerprint, {
    userAgent: req?.headers?.['user-agent'] || '',
    ip: req?.headers?.['x-forwarded-for'] || req?.ip || req?.socket?.remoteAddress || '',
    platform: platformHint || req?.body?.platform || '',
  });
}

function fireStudentDeviceAlert(req, user, userRole, record) {
  if (userRole !== 'student' || !record) return;
  notifyIfNewStudentDevice(req.app?.get?.('io'), user, record).catch(() => { });
}

/** Khóa tài khoản HV ngay lập tức nếu đăng nhập bất thường từ 3 thiết bị trở lên. */
async function enforceStudentDeviceLockIfNeeded(req, res, user, userRole, knownDevice) {
  if (userRole !== 'student' || !knownDevice?.shouldLock) return false;
  const io = req.app?.get?.('io');
  user.accountLocked = true;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.refreshToken = undefined;
  user.deviceFingerprint = undefined;
  user.markModified('tokenVersion');
  await user.save({ validateModifiedOnly: true });

  try {
    await revokeMobileSessionsForUser({
      userId: user._id,
      role: 'student',
      reason: 'account_locked',
      io,
    });
  } catch (err) {
    logger.warn('[AUTH] student auto-lock mobile revocation: %s', err.message);
  }
  disconnectUserSockets(io, user._id);
  if (io) {
    io.emit('auth:forceLogout', {
      userId: String(user._id),
      role: 'student',
      reason: 'account_locked',
    });
  }
  fireStudentDeviceAlert(req, user, userRole, knownDevice);
  res.status(403).json(buildStudentLockedResponse(user));
  return true;
}

function issueAdminMfaChallenge(sysSettings, audience = 'internal', deviceFingerprint = null) {
  const dbAdminName = sysSettings?.adminName || 'Admin Thắng Tin Học';
  const mfaToken = jwt.sign(
    { purpose: 'mfa', id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN', aud: audience, fp: deviceFingerprint || undefined },
    process.env.JWT_SECRET,
    { expiresIn: '5m' },
  );
  return {
    success: true,
    mfaRequired: true,
    mfaToken,
    data: { mfaRequired: true, mfaToken, name: dbAdminName },
  };
}

/** Thử thách MFA cho tài khoản admin/staff trong DB - chưa cấp access token */
function issueUserMfaChallenge(user, deviceFingerprint = null) {
  const mfaToken = jwt.sign(
    {
      purpose: 'mfa',
      id: String(user._id),
      role: user.role,
      adminRole: user.adminRole || null,
      aud: 'internal',
      fp: deviceFingerprint || undefined,
    },
    process.env.JWT_SECRET,
    { expiresIn: '5m' },
  );
  return {
    success: true,
    mfaRequired: true,
    mfaToken,
    data: { mfaRequired: true, mfaToken, name: user.name },
  };
}

/** Thử thách 2FA OTP Zalo/Email cho Super Admin */
async function issueAdminOtpMfaChallenge(sysSettings, audience = 'internal', deviceFingerprint = null) {
  const dbAdminName = sysSettings?.adminName || 'Admin Thắng Tin Học';
  const phone = sysSettings?.adminOtp2faPhone || process.env.MASTER_ADMIN_PHONE || '';
  const email = sysSettings?.adminOtp2faEmail || process.env.MASTER_ADMIN_EMAIL || '';
  const channel = sysSettings?.adminOtp2faChannel || 'both';
  const sent = await adminOtp2faService.createAndSendOtpChallenge({
    userId: 'admin',
    role: 'admin',
    purpose: 'login_otp',
    channel,
    phone,
    email,
    userName: dbAdminName,
  });
  const mfaToken = jwt.sign(
    {
      purpose: 'mfa',
      method: 'otp_zalo_email',
      challengeId: sent.challengeId,
      id: 'admin',
      role: 'admin',
      adminRole: 'SUPER_ADMIN',
      aud: audience,
      fp: deviceFingerprint || undefined,
    },
    process.env.JWT_SECRET,
    { expiresIn: '5m' },
  );
  return {
    success: true,
    mfaRequired: true,
    mfaMethod: 'otp_zalo_email',
    mfaToken,
    data: {
      mfaRequired: true,
      mfaMethod: 'otp_zalo_email',
      channel,
      maskedPhone: sent.maskedPhone,
      maskedEmail: sent.maskedEmail,
      sentVia: sent.sentVia,
      deliveryOk: sent.deliveryOk,
      expiresIn: sent.expiresIn,
      resendAfterSec: sent.resendAfterSec,
      mfaToken,
      name: dbAdminName,
    },
  };
}

/** Thử thách 2FA OTP Zalo/Email cho tài khoản admin/staff trong DB */
async function issueUserOtpMfaChallenge(user, deviceFingerprint = null) {
  const phone = user.otp2faPhone || user.zalo || user.phone || '';
  const email = user.email || '';
  const channel = user.otp2faChannel || 'both';
  const sent = await adminOtp2faService.createAndSendOtpChallenge({
    userId: String(user._id),
    role: user.role,
    purpose: 'login_otp',
    channel,
    phone,
    email,
    userName: user.name,
  });
  const mfaToken = jwt.sign(
    {
      purpose: 'mfa',
      method: 'otp_zalo_email',
      challengeId: sent.challengeId,
      id: String(user._id),
      role: user.role,
      adminRole: user.adminRole || null,
      aud: 'internal',
      fp: deviceFingerprint || undefined,
    },
    process.env.JWT_SECRET,
    { expiresIn: '5m' },
  );
  return {
    success: true,
    mfaRequired: true,
    mfaMethod: 'otp_zalo_email',
    mfaToken,
    data: {
      mfaRequired: true,
      mfaMethod: 'otp_zalo_email',
      channel,
      maskedPhone: sent.maskedPhone,
      maskedEmail: sent.maskedEmail,
      sentVia: sent.sentVia,
      deliveryOk: sent.deliveryOk,
      expiresIn: sent.expiresIn,
      resendAfterSec: sent.resendAfterSec,
      mfaToken,
      name: user.name,
    },
  };
}

/**
 * Hoàn tất đăng nhập nội bộ cho tài khoản DB: gắn fingerprint, tăng tokenVersion,
 * ký token aud='internal' và lưu refresh token.
 * Dùng chung bởi /login/internal và /mfa/verify.
 */
async function completeInternalLogin(user, userRole, deviceFingerprint, io, req = null) {
  if (deviceFingerprint) user.deviceFingerprint = deviceFingerprint;

  const newTokenVersion = (user.tokenVersion || 0) + 1;
  user.tokenVersion = newTokenVersion;
  const dsid = deviceSessionService.createDeviceSessionId();

  const tokenPayload = {
    id: user._id, role: userRole, name: user.name,
    adminRole: user.adminRole || null,
    permissions: user.permissions || [],
    branchId: user.branchId || null,
    branchCode: user.branchCode || '',
    tokenVersion: newTokenVersion,
    dsid,
  };
  const { accessToken, refreshToken } = generateTokens(tokenPayload, 'internal');

  user.refreshToken = refreshToken;
  user.lastLogin = new Date();
  clearUserLoginFailures(user);
  user.markModified('tokenVersion');
  await user.save({ validateModifiedOnly: true });

  await deviceSessionService.recordWebDeviceSession({
    sessionId: dsid,
    userId: String(user._id),
    userName: user.name,
    role: userRole,
    adminRole: user.adminRole || '',
    req,
    fingerprint: deviceFingerprint || '',
    loginChannel: 'internal',
  });
  await deviceSessionService.revokeOtherDeviceSessions({
    currentSessionId: dsid,
    userId: String(user._id),
    scope: 'mine',
    actor: { id: String(user._id), role: userRole },
    io,
    reason: 'session_replaced',
  });
  disconnectUserSockets(io, user._id);

  return {
    success: true,
    message: `Chào mừng ${user.name} - ${userRole === 'admin' ? 'Quản trị viên' : 'Nhân viên'}`,
    data: {
      user: {
        _id: user._id, name: user.name, role: userRole,
        phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
        avatar: user.avatar || '',
        gender: user.gender || '',
        adminRole: user.adminRole || null,
        permissions: user.permissions || [],
        branchId: user.branchId || null,
        branchCode: user.branchCode || '',
        status: user.status,
        isFirstLogin: !!user.isFirstLogin,
      },
      accessToken,
      refreshToken,
      deviceSessionId: dsid,
    },
  };
}

async function issueAdminTokens(sysSettings, audience = 'public', io, req = null) {
  const dbAdminName = (sysSettings?.adminName && sysSettings.adminName.trim()) ? sysSettings.adminName.trim() : 'Admin';
  const dbAdminAvatar = sysSettings?.adminAvatar || '';
  const versionSettings = await SystemSettings.findOneAndUpdate(
    { _key: 'main' },
    { $inc: { adminTokenVersion: 1 } },
    { upsert: true, new: true },
  ).select('adminTokenVersion');
  const tokenVersion = versionSettings?.adminTokenVersion || 1;
  const dsid = deviceSessionService.createDeviceSessionId();
  const { accessToken, refreshToken } = generateTokens(
    {
      id: 'admin',
      role: 'admin',
      name: dbAdminName,
      adminRole: 'SUPER_ADMIN',
      permissions: [],
      branchId: null,
      branchCode: '',
      tokenVersion,
      dsid,
    },
    audience,
  );
  await deviceSessionService.recordWebDeviceSession({
    sessionId: dsid,
    userId: 'admin',
    userName: dbAdminName,
    role: 'admin',
    adminRole: 'SUPER_ADMIN',
    req,
    loginChannel: audience,
  });
  await deviceSessionService.revokeOtherDeviceSessions({
    currentSessionId: dsid,
    userId: 'admin',
    scope: 'mine',
    actor: { id: 'admin', role: 'admin' },
    io,
    reason: 'session_replaced',
  });
  disconnectUserSockets(io, 'admin');
  return {
    success: true,
    data: {
      id: 'admin',
      _id: 'admin',
      name: dbAdminName,
      phone: normalizeVNPhone(process.env.MASTER_ADMIN_PHONE),
      role: 'admin',
      adminRole: 'SUPER_ADMIN',
      avatar: dbAdminAvatar,
      accessToken,
      refreshToken,
      deviceSessionId: dsid,
      user: {
        _id: 'admin',
        id: 'admin',
        name: dbAdminName,
        phone: normalizeVNPhone(process.env.MASTER_ADMIN_PHONE),
        role: 'admin',
        adminRole: 'SUPER_ADMIN',
        permissions: [],
        status: 'active',
        avatar: dbAdminAvatar,
        gender: '',
      },
    },
  };
}

// ─── GET /api/auth/csrf-token ────────────────────────────────────────────────
// Legacy remains PRIMARY; Policy is SHADOW ONLY (observational).
router.get('/csrf-token', policyShadowAuth('csrf_token'), (req, res) => {
  const token = issueCsrfToken(res, req.cookies?.csrf_token);
  res.json({ success: true, csrfToken: token });
});

// ─── GET /api/auth/captcha  - Sinh CAPTCHA mới ────────────────────────────────
router.get('/captcha', captchaLimiter, policyShadowAuth('captcha'), (req, res) => {
  const captcha = svgCaptcha.create({
    size: 5,
    ignoreChars: '0oOlI1',
    noise: 2,
    color: true,
    background: '#1e293b',
    fontSize: 48,
    width: 140,
    height: 50,
  });
  const cid = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  captchaStore.set(cid, { text: captcha.text.toLowerCase(), expiresAt: Date.now() + CAPTCHA_TTL });
  const payload = { success: true, cid, svg: captcha.data };
  const allowCaptchaHint = process.env.NODE_ENV !== 'production';
  if (allowCaptchaHint) {
    payload.answer = captcha.text;
  }
  res.json(payload);
});

// ─── POST /api/auth/captcha/verify  - Xác thực CAPTCHA (nội bộ) ───────────────
function verifyCaptcha(cid, input) {
  const record = captchaStore.get(cid);
  if (!record) return { ok: false, reason: 'Mã bảo vệ hết hạn. Vui lòng làm mới.' };
  if (record.expiresAt < Date.now()) { captchaStore.delete(cid); return { ok: false, reason: 'Mã bảo vệ đã hết hạn. Vui lòng làm mới.' }; }
  if (record.text !== (input || '').toLowerCase().trim()) return { ok: false, reason: 'Mã bảo vệ không đúng. Vui lòng thử lại.' };
  captchaStore.delete(cid); // Dùng 1 lần
  return { ok: true };
}

// ─── POST /api/auth/refresh - xoay refresh token + blacklist bản cũ ───────────
router.post('/refresh', refreshTokenLimiter, policyShadowAuth('refresh'), async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ success: false, message: 'Thiếu refreshToken' });

    if (await blacklist.isBlacklisted(refreshToken)) {
      return res.status(401).json({ success: false, message: 'Phiên không hợp lệ.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'refreshToken không hợp lệ hoặc đã hết hạn' });
    }

    if (decoded.sid) {
      if (!isMobileMultiSessionAuthEnabled()) {
        return res.status(401).json({
          success: false,
          code: 'MOBILE_SESSION_AUTH_DISABLED',
          message: 'Phiên mobile không được bật.',
        });
      }
      if (
        decoded.aud !== 'mobile'
        || !decoded.jti
        || !decoded.id
        || !['student', 'teacher'].includes(decoded.role)
      ) {
        return res.status(401).json({ success: false, code: 'INVALID_SESSION_TOKEN', message: 'Phiên không hợp lệ.' });
      }

      const nextJti = crypto.randomUUID();
      const nextPayload = {
        id: decoded.id,
        role: decoded.role,
        name: decoded.name,
        adminRole: null,
        permissions: [],
        branchId: null,
        branchCode: '',
        tokenVersion: decoded.tokenVersion,
        sid: decoded.sid,
        jti: nextJti,
      };
      const nextTokens = generateTokens(nextPayload, 'mobile');
      const nextRefreshClaims = jwt.decode(nextTokens.refreshToken);
      if (!nextRefreshClaims?.exp) {
        return res.status(500).json({ success: false, message: 'Không thể tạo phiên mới.' });
      }

      if (!(await gateRefreshDevice(req, res, decoded.id, decoded.role))) return;

      const sessionService = require('../services/mobileAuthSessionService');
      const rotated = await sessionService.rotateRefreshToken({
        sessionId: decoded.sid,
        userId: decoded.id,
        role: decoded.role,
        currentRefreshJtiHash: sessionService.hashRefreshJti(decoded.jti),
        nextRefreshJtiHash: sessionService.hashRefreshJti(nextJti),
        nextExpiresAt: new Date(nextRefreshClaims.exp * 1000),
      });
      if (!rotated) {
        const session = await sessionService.getSession(decoded.sid);
        return res.status(401).json({
          success: false,
          code: session && !session.revokedAt ? 'REFRESH_REPLAY' : 'SESSION_REVOKED',
          message: 'Phiên không còn hợp lệ. Vui lòng đăng nhập lại.',
        });
      }

      await blacklist.add(
        refreshToken,
        Math.min(Math.max(1, decoded.exp - Math.floor(Date.now() / 1000)), 30 * 86400),
      );
      return res.json({
        success: true,
        accessToken: nextTokens.accessToken,
        refreshToken: nextTokens.refreshToken,
        sessionId: decoded.sid,
      });
    }

    if (decoded.dsid && (await deviceSessionService.isDeviceSessionRevoked(decoded.dsid))) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_REVOKED',
        message: 'Phiên thiết bị đã bị đăng xuất từ xa. Vui lòng đăng nhập lại.',
      });
    }

    const aud = decoded.aud || 'public';
    const id = decoded.id;
    const expSec = decoded.exp ? Math.max(1, decoded.exp - Math.floor(Date.now() / 1000)) : 86400 * 30;

    const tokenPayload = {
      id: decoded.id,
      role: decoded.role,
      name: decoded.name,
      adminRole: decoded.adminRole || null,
      permissions: decoded.permissions || [],
      branchId: decoded.branchId || null,
      branchCode: decoded.branchCode || '',
      tokenVersion: decoded.tokenVersion,
      ...(decoded.dsid ? { dsid: decoded.dsid } : {}),
    };

    // Tài khoản admin cứng - không lưu refresh trong DB, chỉ ký JWT
    if (id === 'admin') {
      const currentSettings = await SystemSettings.findOne({ _key: 'main' }).select('adminTokenVersion').lean();
      if ((currentSettings?.adminTokenVersion || 0) !== decoded.tokenVersion) {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_VERSION_MISMATCH',
          message: 'Tài khoản đã đăng nhập ở thiết bị khác. Phiên này đã bị vô hiệu.',
        });
      }
      await blacklist.add(refreshToken, Math.min(expSec, 30 * 86400));
      const { accessToken, refreshToken: newRefresh } = generateTokens({
        id: 'admin',
        role: 'admin',
        name: decoded.name || 'Admin',
        adminRole: 'SUPER_ADMIN',
        tokenVersion: decoded.tokenVersion,
        ...(decoded.dsid ? { dsid: decoded.dsid } : {}),
      }, aud);
      if (decoded.dsid) deviceSessionService.touchDeviceSession(decoded.dsid, req);
      return res.json({ success: true, accessToken, refreshToken: newRefresh });
    }

    const role = decoded.role;
    let dbUser = null;
    if (role === 'student') {
      dbUser = await Student.findById(id).select('+refreshToken tokenVersion');
    } else {
      dbUser = await Teacher.findById(id).select('+refreshToken tokenVersion');
    }

    if (!dbUser || !dbUser.refreshToken) {
      return res.status(401).json({ success: false, message: 'Phiên đã hết hạn. Vui lòng đăng nhập lại.' });
    }

    if (!safeEqualRefresh(dbUser.refreshToken, refreshToken)) {
      await blacklist.add(refreshToken, Math.min(expSec, 86400));
      return res.status(401).json({
        success: false,
        code: 'REFRESH_REUSE',
        message: 'Phiên này đã được thay thế bằng lần đăng nhập mới hơn. Vui lòng đăng nhập lại.',
      });
    }

    if (
      dbUser.tokenVersion !== undefined &&
      decoded.tokenVersion !== undefined &&
      dbUser.tokenVersion !== decoded.tokenVersion
    ) {
      return res.status(401).json({ success: false, code: 'TOKEN_VERSION_MISMATCH', message: 'Phiên đã vô hiệu.' });
    }

    if (!(await gateRefreshDevice(req, res, id, role))) return;

    await blacklist.add(refreshToken, Math.min(expSec, 30 * 86400));
    const { accessToken, refreshToken: newRefresh } = generateTokens(tokenPayload, aud);

    if (role === 'student') {
      await Student.findByIdAndUpdate(id, { refreshToken: newRefresh });
    } else {
      await Teacher.findByIdAndUpdate(id, { refreshToken: newRefresh });
    }
    if (decoded.dsid) deviceSessionService.touchDeviceSession(decoded.dsid, req);

    return res.json({ success: true, accessToken, refreshToken: newRefresh });
  } catch (err) {
    logger.error('[AUTH] refresh', err);
    return res.status(401).json({ success: false, message: 'refreshToken không hợp lệ hoặc đã hết hạn' });
  }
});

// ─── POST /api/auth/check-role ────────────────────────────────────────────────
// Endpoint legacy: chỉ kiểm tra cú pháp phone, không tiết lộ account/role.
router.post('/check-role', checkRoleLimiter, policyShadowAuth('check_role'), async (req, res) => {
  const phone = normalizeVNPhone(req.body?.phone ?? req.body?.identifier);
  if (!phone) return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ' });
  return res.json({ success: true, data: null });
});

// Social OAuth is permanently disabled; email/Zalo fields remain contact data.
router.get('/google', socialOAuthDisabled('google'));
router.get('/google/callback', socialOAuthDisabled('google'));
router.get('/zalo', socialOAuthDisabled('zalo'));
router.get('/zalo/callback', socialOAuthDisabled('zalo'));

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
/**
 * @route   POST /api/auth/login
 * @desc    Đăng nhập bằng Số điện thoại + Mật khẩu
 * @access  Public
 *
 * Body: { phone: "0935758462", password: "123456", role: "teacher"|"admin"|"student" }
 */
router.post('/login', loginLimiter, policyShadowAuth('login'), async (req, res) => {
  try {
    // Legacy payload key "identifier" remains accepted, but its value must be a phone.
    const { identifier, phone: legacyPhone, password, role = 'teacher' } = req.body;
    const rawId = identifier ?? legacyPhone;

    if (!rawId || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập số điện thoại và mật khẩu' });
    }
    const phone = normalizeVNPhone(rawId);
    if (!phone || String(rawId).trim().toLowerCase() === 'admin') {
      return res.status(401).json(INVALID_CREDENTIALS);
    }
    const found = await lookupUser(phone, role);
    if (!found || ['admin', 'staff'].includes(found.role)) {
      return res.status(401).json(INVALID_CREDENTIALS);
    }
    const { user, role: userRole } = found;
    if (!user.password) return res.status(401).json(INVALID_CREDENTIALS);
    if (rejectIfTemporarilyLocked(res, user, userRole)) return;

    // ── Kiểm tra mật khẩu ─────────────────────────────────────────
    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      const attemptInfo = await recordFailedLoginAttempt(user, userRole, req.app.get('io'));
      return sendFailedPasswordResponse(res, INVALID_CREDENTIALS, attemptInfo);
    }
    if (userRole === 'teacher') {
      if (user.isLocked) return res.status(403).json({ success: false, message: 'Tài khoản không thể đăng nhập. Vui lòng liên hệ quản trị.' });
      const sStatus = String(user.status || '').toLowerCase();
      if (['inactive', 'suspended'].includes(sStatus)) {
        return res.status(403).json({ success: false, message: 'Tài khoản không thể đăng nhập. Vui lòng liên hệ quản trị.' });
      }
    } else if (isStudentAccountLocked(user)) {
      return res.status(403).json(buildStudentLockedResponse(user));
    }

    // Lần đăng nhập mới thay thế phiên cũ trên web và mobile.
    const { deviceFingerprint: fp1 } = req.body;
    const knownDevice1 = trackStudentKnownDevice(user, userRole, fp1, req);
    if (await enforceStudentDeviceLockIfNeeded(req, res, user, userRole, knownDevice1)) return;
    await revokePreviousMobileSessions({
      userId: user._id,
      role: userRole,
      io: req.app.get('io'),
    });
    if (fp1) user.deviceFingerprint = fp1;

    // ⭐ Fix 1: Increment tokenVersion → vô hiệu token cũ trên thiết bị khác
    const newTokenVersion = (user.tokenVersion || 0) + 1;
    user.tokenVersion = newTokenVersion;
    const dsid = deviceSessionService.createDeviceSessionId();

    // ── Tạo tokens ────────────────────────────────────────────────
    const tokenPayload = {
      id: user._id,
      role: userRole,
      name: user.name,
      adminRole: user.adminRole || null,
      permissions: user.permissions || [],
      branchId: user.branchId || null,
      branchCode: user.branchCode || '',
      tokenVersion: newTokenVersion,                // ⭐ Embed version in JWT
      dsid,
    };

    const { accessToken, refreshToken } = generateTokens(tokenPayload);

    // Lưu refresh token + tokenVersion vào DB
    user.refreshToken = refreshToken;
    const isFirstLoginSession = resolveFirstLoginSession(user);
    user.lastLogin = new Date();
    user.loginCount = Math.max(0, Number(user.loginCount) || 0) + 1;
    if (userRole === 'student') user.lastAccessAt = new Date();
    clearUserLoginFailures(user);
    user.markModified('tokenVersion');  // Force Mongoose to persist new field
    await user.save({ validateModifiedOnly: true });
    await deviceSessionService.recordWebDeviceSession({
      sessionId: dsid,
      userId: String(user._id),
      userName: user.name,
      role: userRole,
      adminRole: user.adminRole || '',
      req,
      fingerprint: fp1 || '',
      loginChannel: 'legacy',
    });
    await deviceSessionService.revokeOtherDeviceSessions({
      currentSessionId: dsid,
      userId: String(user._id),
      scope: 'mine',
      actor: { id: String(user._id), role: userRole },
      io: req.app.get('io'),
      reason: 'session_replaced',
    });
    disconnectUserSockets(req.app.get('io'), user._id);
    fireStudentDeviceAlert(req, user, userRole, knownDevice1);

    // ── Chuẩn bị response data (không trả password) ───────────────
    const userData = {
      _id: user._id,
      name: user.name,
      phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
      role: userRole,
      adminRole: user.adminRole || null,
      permissions: user.permissions || [],
      branchId: user.branchId || null,
      branchCode: user.branchCode || '',
      status: user.status,
      avatar: user.avatar || '',
      gender: user.gender || '',
      ...(userRole === 'teacher' || userRole === 'admin' || userRole === 'staff'
        ? {
          testScore: user.testScore,
          testStatus: user.testStatus,
          practicalStatus: user.practicalStatus,
          assignedClasses: user.assignedClasses,
          specialty: user.specialty,
          subjectIds: Array.isArray(user.subjectIds) ? user.subjectIds : [],
          isFirstLogin: !!user.isFirstLogin,
          isFirstLoginSession,
          loginCount: user.loginCount,
          mustChangePassword: !!user.mustChangePassword,
          showWelcomeCelebration: user.welcomeCelebrationSeen === false,
        }
        : {
          course: user.course,
          remainingSessions: user.remainingSessions,
          grade: user.grade,
          isFirstLogin: !!user.isFirstLogin,
          isFirstLoginSession,
          loginCount: user.loginCount,
          mustChangePassword: !!user.mustChangePassword,
          showWelcomeCelebration: user.welcomeCelebrationSeen === false,
          subscription: subscriptionStatusOf(user, new Date(), await getSubscriptionXpConfig()),
          ...freePortalFlags(user),
        }),
    };

    // ── Trả về response ───────────────────────────────────────────
    return res.status(200).json({
      success: true,
      message: `Đăng nhập thành công! Chào ${user.name}`,
      data: {
        user: userData,
        accessToken,
        refreshToken,
        deviceSessionId: dsid,
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      },
    });

  } catch (error) {
    logger.error('[AUTH] Login error:', error);
    if (error.code === 'MOBILE_SESSION_REVOCATION_FAILED') return mobileSessionRevocationFailure(res);
    return res.status(500).json({
      success: false,
      message: 'Lỗi server. Vui lòng thử lại sau.',
    });
  }
});

// Single phone-only resolver. It always checks both collections so duplicates
// across roles fail closed instead of silently choosing one account.
async function lookupUser(rawId, requestedRole = null) {
  return lookupUserByPhone(rawId, requestedRole);
}

const LOGIN_EMAIL_RE = /^[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}$/;

async function findEmailMatches(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!LOGIN_EMAIL_RE.test(email)) return [];
  const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const emailQuery = { email: new RegExp(`^${escaped}$`, 'i'), deletedAt: null };
  const [teachers, students] = await Promise.all([
    Teacher.find(emailQuery)
      .select('+password +refreshToken +mfaSecret')
      .limit(2),
    Student.find(emailQuery)
      .select('+password +knownDevices')
      .limit(2),
  ]);
  return [
    ...teachers.map((user) => ({ type: 'teacher', user, role: user.role })),
    ...students.map((user) => ({ type: 'student', user, role: 'student' })),
  ];
}

async function lookupUserByEmail(value, requestedRole = null) {
  const email = String(value || '').trim().toLowerCase();
  if (!LOGIN_EMAIL_RE.test(email)) return null;
  const masterEmail = String(process.env.MASTER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (masterEmail && email === masterEmail) {
    logger.warn('[AUTH] MASTER_ADMIN_EMAIL cannot log in as another role');
    return null;
  }
  const matches = await findEmailMatches(email);
  if (matches.length !== 1) {
    if (matches.length > 1) {
      logger.warn({ count: matches.length }, '[AUTH] ambiguous email identity');
    }
    return null;
  }
  const found = matches[0];
  if (requestedRole && found.role !== requestedRole) return null;
  return found;
}

// ─── POST /api/auth/login/public ─────────────────────────────────────────────
// Cổng đăng nhập bằng số điện thoại cho HỌC VIÊN & GIẢNG VIÊN.
router.post('/login/public', loginLimiter, policyShadowAuth('login_public'), async (req, res) => {
  try {
    const { identifier, phone: phoneField, password, role } = req.body;
    const rawId = identifier ?? phoneField;
    if (!rawId || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập số điện thoại và mật khẩu' });
    }
    const trimmedRawId = String(rawId || '').trim();
    if (!['student', 'teacher'].includes(role)) {
      return res.status(401).json(INVALID_CREDENTIALS);
    }
    let found = null;
    if (LOGIN_EMAIL_RE.test(trimmedRawId)) {
      found = await lookupUserByEmail(trimmedRawId, role);
    } else {
      const phone = normalizeVNPhone(trimmedRawId);
      if (!phone) {
        return res.status(400).json({ success: false, message: 'Số điện thoại hoặc Gmail không hợp lệ' });
      }
      found = await lookupUser(phone, role);
    }
    if (!found || ['admin', 'staff'].includes(found.role)) {
      return res.status(404).json(accountNotFoundPayload(role, 'login'));
    }

    const { user, role: userRole } = found;
    if (rejectIfTemporarilyLocked(res, user, userRole)) return;

    // Xác thực mật khẩu
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      const attemptInfo = await recordFailedLoginAttempt(user, userRole, req.app.get('io'));
      return sendFailedPasswordResponse(res, WRONG_PASSWORD_CREDENTIALS, attemptInfo);
    }

    const sStatus = String(user.status || '').toLowerCase();
    if (userRole === 'student' && isStudentAccountLocked(user)) {
      return res.status(403).json(buildStudentLockedResponse(user));
    }
    if (
      (userRole === 'teacher' && (user.isLocked || ['inactive', 'suspended'].includes(sStatus)))
      || (userRole === 'student' && ['inactive', 'suspended'].includes(sStatus))
    ) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản không thể đăng nhập. Vui lòng liên hệ quản trị.',
      });
    }

    // HV hết khóa (hủy/hoàn) → không cấp session Dashboard; phải đăng ký + thanh toán lại
    if (userRole === 'student' && user.freePortal !== true && !studentHasLearningAccess(user)) {
      return res.status(403).json({
        success: false,
        code: 'NEEDS_RE_ENROLL',
        redirect: '/dangkykhoahoc',
        phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
        message: 'Bạn không còn khóa học đang học (đã hủy/hoàn phí). Vui lòng đăng ký và thanh toán khóa mới để đăng nhập lại.',
      });
    }

    // Máy thứ 3: từ chối. Hai máy đã đăng ký: nếu máy kia đang online thì hỏi xác nhận trước khi đá phiên.
    const { deviceFingerprint: fp2 } = req.body;
    const knownDevice2 = trackStudentKnownDevice(user, userRole, fp2, req);
    const previewKey2 = String(req.body?.deviceKey || fp2 || '').trim();
    if (previewKey2) {
      try {
        await registeredDeviceService.previewLoginDevice({
          userId: user._id,
          role: userRole,
          deviceKey: previewKey2,
          deviceSecret: getIncomingDeviceSecret(req, user._id),
          platform: req.body?.platform || 'web',
          req,
        });
      } catch (previewErr) {
        if (sendFixedDeviceError(res, previewErr)) return;
        throw previewErr;
      }
    }
    if (!(await gateFixedRegisteredDevice(req, res, user, userRole))) return;
    if (!(await confirmOrKickActiveSession(req, res, user, userRole, fp2))) return;
    if (fp2) user.deviceFingerprint = fp2;

    const newTokenVersion = user.tokenVersion || 0;
    const dsid = deviceSessionService.createDeviceSessionId();

    const tokenPayload = {
      id: user._id, role: userRole, name: user.name,
      adminRole: null, permissions: [], branchId: null, branchCode: '',
      tokenVersion: newTokenVersion,
      dsid,
    };
    const { accessToken, refreshToken } = generateTokens(tokenPayload, 'public');

    const isFirstLoginSession = resolveFirstLoginSession(user);
    user.refreshToken = refreshToken;
    user.lastLogin = new Date();
    user.loginCount = Math.max(0, Number(user.loginCount) || 0) + 1;
    if (userRole === 'student') user.lastAccessAt = new Date();
    clearUserLoginFailures(user);
    user.markModified('tokenVersion');
    await user.save({ validateModifiedOnly: true });
    await deviceSessionService.recordWebDeviceSession({
      sessionId: dsid,
      userId: String(user._id),
      userName: user.name,
      role: userRole,
      adminRole: '',
      req,
      fingerprint: fp2 || '',
      loginChannel: 'public',
    });
    fireStudentDeviceAlert(req, user, userRole, knownDevice2);

    return res.json({
      success: true,
      message: `Chào mừng ${user.name}!`,
      data: {
        user: {
          _id: user._id,
          name: user.name,
          role: userRole,
          phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
          email: user.email || '',
          status: user.status,
          course: user.course,
          remainingSessions: user.remainingSessions,
          isFirstLogin: !!user.isFirstLogin,
          isFirstLoginSession,
          loginCount: user.loginCount,
          mustChangePassword: !!user.mustChangePassword,
          // HV + GV: hiện pháo hoa ngay lúc login (trước đây chỉ student → GV phải chờ /me)
          showWelcomeCelebration:
            (userRole === 'student' || userRole === 'teacher')
            && user.welcomeCelebrationSeen === false,
          avatar: user.avatar || '',
          gender: user.gender || '',
          ...(userRole === 'teacher' ? {
            testScore: user.testScore,
            testStatus: user.testStatus,
            practicalStatus: user.practicalStatus,
            specialty: user.specialty,
            subjectIds: Array.isArray(user.subjectIds) ? user.subjectIds : [],
          } : {
            subscription: subscriptionStatusOf(user, new Date(), await getSubscriptionXpConfig()),
            ...freePortalFlags(user),
          }),
        },
        accessToken,
        refreshToken,
        deviceSessionId: dsid,
        ...((req.fixedDeviceClaim?.deviceSecret || (!req.body?.deviceSecret && req.resolvedDeviceSecret))
          ? { deviceSecret: req.fixedDeviceClaim?.deviceSecret || req.resolvedDeviceSecret }
          : {}),
        registeredDeviceSlot: req.fixedDeviceClaim?.slot || null,
      },
    });
  } catch (err) {
    logger.error('[AUTH] login/public error:', err);
    if (err.code === 'MOBILE_SESSION_REVOCATION_FAILED') return mobileSessionRevocationFailure(res);
    res.status(500).json({ success: false, message: 'Lỗi server. Vui lòng thử lại.' });
  }
});

// A new login replaces the previous account session across web and mobile.
router.post('/login/mobile', loginLimiter, policyShadowAuth('login_public'), async (req, res) => {
  if (!isMobileMultiSessionAuthEnabled()) {
    return res.status(404).json({
      success: false,
      code: 'MOBILE_SESSION_AUTH_DISABLED',
      message: 'Đăng nhập mobile chưa được bật.',
    });
  }

  try {
    const { identifier, phone: phoneField, password, role, platform } = req.body || {};
    const rawId = identifier ?? phoneField;
    if (!rawId || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập số điện thoại và mật khẩu' });
    }
    if (!['student', 'teacher'].includes(role)) {
      return res.status(403).json({ success: false, code: 'MOBILE_ROLE_NOT_ALLOWED', message: 'Vai trò này chưa được hỗ trợ trên mobile.' });
    }
    if (!['android', 'ios', 'web'].includes(platform)) {
      return res.status(400).json({ success: false, message: 'platform phải là android, ios hoặc web' });
    }

    const trimmedRawId = String(rawId || '').trim();
    let found = null;
    if (LOGIN_EMAIL_RE.test(trimmedRawId)) {
      found = await lookupUserByEmail(trimmedRawId, role);
    } else {
      const phone = normalizeVNPhone(trimmedRawId);
      if (!phone) {
        return res.status(400).json({ success: false, message: 'Số điện thoại hoặc Gmail không hợp lệ' });
      }
      found = await lookupUser(phone, role);
    }
    if (!found || !['student', 'teacher'].includes(found.role)) {
      return res.status(404).json(accountNotFoundPayload(role, 'login'));
    }

    const { user, role: userRole } = found;
    if (rejectIfTemporarilyLocked(res, user, userRole)) return;

    const passwordMatches = await user.comparePassword(password);
    if (!passwordMatches) {
      const attemptInfo = await recordFailedLoginAttempt(user, userRole, req.app.get('io'));
      return sendFailedPasswordResponse(res, WRONG_PASSWORD_CREDENTIALS, attemptInfo);
    }

    const status = String(user.status || '').toLowerCase();
    if (userRole === 'student' && isStudentAccountLocked(user)) {
      return res.status(403).json(buildStudentLockedResponse(user));
    }
    if (
      (userRole === 'teacher' && (user.isLocked || ['inactive', 'suspended'].includes(status)))
      || (userRole === 'student' && ['inactive', 'suspended'].includes(status))
    ) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản không thể đăng nhập. Vui lòng liên hệ quản trị.',
      });
    }
    if (userRole === 'student' && user.freePortal !== true && !studentHasLearningAccess(user)) {
      return res.status(403).json({
        success: false,
        code: 'NEEDS_RE_ENROLL',
        redirect: '/dangkykhoahoc',
        phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
        message: 'Bạn không còn khóa học đang học (đã hủy/hoàn phí). Vui lòng đăng ký và thanh toán khóa mới để đăng nhập lại.',
      });
    }

    const mobileFp = String(req.body?.deviceKey || req.body?.deviceFingerprint || '').trim();
    const knownDeviceMobile = mobileFp
      ? trackStudentKnownDevice(user, userRole, mobileFp, req, platform)
      : null;
    if (mobileFp) {
      try {
        await registeredDeviceService.previewLoginDevice({
          userId: user._id,
          role: userRole,
          deviceKey: mobileFp,
          deviceSecret: getIncomingDeviceSecret(req, user._id),
          platform: platform || 'web',
          req,
        });
      } catch (previewErr) {
        if (sendFixedDeviceError(res, previewErr)) return;
        throw previewErr;
      }
    }
    if (!(await gateFixedRegisteredDevice(req, res, user, userRole))) return;
    if (!(await confirmOrKickActiveSession(req, res, user, userRole, mobileFp))) return;

    const isFirstLoginSession = resolveFirstLoginSession(user);
    user.lastLogin = new Date();
    user.loginCount = Math.max(0, Number(user.loginCount) || 0) + 1;
    if (userRole === 'student') user.lastAccessAt = new Date();
    clearUserLoginFailures(user);
    user.markModified('tokenVersion');
    await user.save({ validateModifiedOnly: true });
    fireStudentDeviceAlert(req, user, userRole, knownDeviceMobile);

    const sessionId = crypto.randomUUID();
    const refreshJti = crypto.randomUUID();
    const tokenPayload = {
      id: String(user._id),
      role: userRole,
      name: user.name,
      adminRole: null,
      permissions: [],
      branchId: null,
      branchCode: '',
      tokenVersion: user.tokenVersion,
      sid: sessionId,
      jti: refreshJti,
    };
    const tokens = generateTokens(tokenPayload, 'mobile');
    const refreshClaims = jwt.decode(tokens.refreshToken);
    if (!refreshClaims?.exp) throw new Error('Unable to determine refresh token expiry');

    const now = new Date();
    const sessionService = require('../services/mobileAuthSessionService');
    await sessionService.createSession({
      sessionId,
      userId: user._id,
      role: userRole,
      clientType: 'mobile',
      platform,
      deviceLabel: String(req.body?.deviceLabel || '').trim().slice(0, 100),
      appVersion: String(req.body?.appVersion || '').trim().slice(0, 50),
      userAgent: String(req.get('user-agent') || '').slice(0, 300),
      createdAt: now,
      lastUsedAt: now,
      absoluteExpiresAt: new Date(refreshClaims.exp * 1000),
      revokedAt: null,
      revocationReason: '',
      refreshFamilyId: crypto.randomUUID(),
      currentRefreshJtiHash: sessionService.hashRefreshJti(refreshJti),
    });

    return res.json({
      success: true,
      message: `Chào mừng ${user.name}!`,
      data: {
        user: {
          _id: user._id,
          name: user.name,
          role: userRole,
          phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
          email: user.email || '',
          status: user.status,
          course: user.course,
          remainingSessions: user.remainingSessions,
          isFirstLogin: !!user.isFirstLogin,
          isFirstLoginSession,
          loginCount: user.loginCount,
          mustChangePassword: !!user.mustChangePassword,
          showWelcomeCelebration:
            (userRole === 'student' || userRole === 'teacher')
            && user.welcomeCelebrationSeen === false,
          avatar: user.avatar || '',
          gender: user.gender || '',
          ...(userRole === 'teacher' ? {
            testScore: user.testScore,
            testStatus: user.testStatus,
            practicalStatus: user.practicalStatus,
            specialty: user.specialty,
            subjectIds: Array.isArray(user.subjectIds) ? user.subjectIds : [],
          } : {
            subscription: subscriptionStatusOf(user, new Date(), await getSubscriptionXpConfig()),
            ...freePortalFlags(user),
          }),
        },
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        sessionId,
        ...((req.fixedDeviceClaim?.deviceSecret || (!req.body?.deviceSecret && req.resolvedDeviceSecret))
          ? { deviceSecret: req.fixedDeviceClaim?.deviceSecret || req.resolvedDeviceSecret }
          : {}),
        registeredDeviceSlot: req.fixedDeviceClaim?.slot || null,
      },
    });
  } catch (err) {
    logger.error('[AUTH] login/mobile error:', err);
    if (err.code === 'MOBILE_SESSION_REVOCATION_FAILED') return mobileSessionRevocationFailure(res);
    return res.status(500).json({ success: false, message: 'Lỗi server. Vui lòng thử lại.' });
  }
});

// ─── POST /api/auth/login/internal ───────────────────────────────────────────
// Cổng đăng nhập nội bộ - CHỈ ADMIN & STAFF - yêu cầu CAPTCHA
router.post('/login/internal', internalLoginLimiter, policyShadowAuth('login_internal'), async (req, res) => {
  try {
    const { identifier, phone: phoneField, password, captchaId, captchaAnswer, forceTicket } = req.body;
    const rawId = identifier ?? phoneField;
    const phone = normalizeVNPhone(rawId);

    // Vé cấp sau khi đã qua CAPTCHA + mật khẩu ở lần gọi trước, dùng cho thao tác
    // "đăng nhập và đăng xuất máy kia" - CAPTCHA chỉ dùng được 1 lần nên không gửi lại được.
    let forceFromTicket = false;
    if (forceTicket) {
      try {
        const t = jwt.verify(forceTicket, process.env.JWT_SECRET);
        forceFromTicket = t.purpose === 'device_force' && t.phone === phone;
      } catch { /* vé hỏng/hết hạn → bắt nhập lại CAPTCHA */ }
    }

    // Bước 1: Xác thực CAPTCHA
    if (!forceFromTicket) {
      const captchaResult = verifyCaptcha(captchaId, captchaAnswer);
      if (!captchaResult.ok) {
        return res.status(400).json({ success: false, message: captchaResult.reason, captchaError: true });
      }
    }

    if (!rawId || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập số điện thoại và mật khẩu' });
    }
    if (!phone || String(rawId).trim().toLowerCase() === 'admin') {
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    // Bước 2: Super Admin configured phone (JWT id remains "admin" for compatibility).
    const masterPhone = normalizeVNPhone(process.env.MASTER_ADMIN_PHONE);
    if (masterPhone && phone === masterPhone) {
      const masterIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
      const masterLock = getMasterAdminLockState(masterIp, phone);
      if (masterLock.isLocked) {
        res.set('Retry-After', String(masterLock.lockSeconds));
        return res.status(403).json(buildTemporarilyLockedPayload(masterLock));
      }
      const sysSettings = await SystemSettings.findOne({ _key: 'main' })
        .select('+adminMfaSecret adminPasswordHash adminName adminMfaEnabled adminOtp2faEnabled adminOtp2faChannel adminOtp2faPhone adminOtp2faEmail');
      const adminPasswordMatch = await verifyAdminPassword(password, sysSettings);
      if (!adminPasswordMatch) {
        const attemptInfo = recordMasterAdminFailure(masterIp, phone);
        return sendFailedPasswordResponse(res, INVALID_CREDENTIALS, attemptInfo);
      }
      resetMasterAdminFailures(masterIp, phone);
      // Trùng SĐT với HV/GV: cảnh báo nhưng vẫn cho Super Admin vào nếu mật khẩu master đúng
      const collisions = await findPhoneMatches(phone);
      if (collisions.length) {
        logger.warn(
          { phone: maskPhone(phone), count: collisions.length },
          '[AUTH] MASTER_ADMIN_PHONE collides with HV/GV - allowing master login after password OK',
        );
      }
      if (sysSettings?.adminMfaEnabled && sysSettings?.adminMfaSecret) {
        return res.json(issueAdminMfaChallenge(sysSettings, 'internal'));
      }
      if (sysSettings?.adminOtp2faEnabled && (sysSettings.adminOtp2faPhone || sysSettings.adminOtp2faEmail || process.env.MASTER_ADMIN_PHONE || process.env.MASTER_ADMIN_EMAIL)) {
        return res.json(await issueAdminOtpMfaChallenge(sysSettings, 'internal'));
      }
      const tokens = await issueAdminTokens(sysSettings, 'internal', req.app.get('io'), req);
      return res.json({
        success: true,
        data: {
          user: tokens.data.user,
          accessToken: tokens.data.accessToken,
          refreshToken: tokens.data.refreshToken,
          deviceSessionId: tokens.data.deviceSessionId,
        },
      });
    }

    // Bước 3: Tìm user
    const found = await lookupUser(phone);
    if (!found || found.type === 'student') {
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    const { user, role: userRole } = found;

    // Chỉ admin/staff được vào
    if (!['admin', 'staff'].includes(userRole)) {
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    // Bước 4: Xác thực mật khẩu
    if (rejectIfTemporarilyLocked(res, user, userRole)) return;
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      const attemptInfo = await recordFailedLoginAttempt(user, userRole, req.app.get('io'));
      return sendFailedPasswordResponse(res, INVALID_CREDENTIALS, attemptInfo);
    }
    const sStatus = String(user.status || '').toLowerCase();
    if (user.isLocked || ['inactive', 'suspended'].includes(sStatus)) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản không thể đăng nhập. Vui lòng liên hệ quản trị.',
      });
    }

    // Lần đăng nhập nội bộ mới cũng thay thế phiên trước đó trên thiết bị khác.
    const { deviceFingerprint: fp3 } = req.body;

    // Bước 5: MFA - nếu tài khoản đã bật TOTP hoặc OTP Zalo/Email thì dừng ở đây, chưa cấp token
    if (user.mfaEnabled && user.mfaSecret) {
      return res.json(issueUserMfaChallenge(user, fp3));
    }
    if (user.otp2faEnabled && (user.otp2faPhone || user.zalo || user.phone || user.email)) {
      return res.json(await issueUserOtpMfaChallenge(user, fp3));
    }

    return res.json(await completeInternalLogin(user, userRole, fp3, req.app.get('io'), req));
  } catch (err) {
    logger.error('[AUTH] login/internal error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server. Vui lòng thử lại.' });
  }
});

// ─── MFA (Super Admin TOTP & 2FA OTP Zalo/Email) ───────────────────────────────

/** Xác thực mã MFA sau bước mật khẩu (hỗ trợ cả TOTP app và OTP Zalo/Email) */
router.post('/mfa/verify', internalLoginLimiter, policyShadowAuth('mfa_verify'), async (req, res) => {
  try {
    const { mfaToken, code } = req.body || {};
    if (!mfaToken || !code) {
      return res.status(400).json({ success: false, message: 'Thiếu mfaToken hoặc mã OTP' });
    }
    let decoded;
    try {
      decoded = jwt.verify(mfaToken, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Phiên MFA hết hạn. Đăng nhập lại.' });
    }
    if (decoded.purpose !== 'mfa') {
      return res.status(401).json({ success: false, message: 'Token MFA không hợp lệ' });
    }

    if (decoded.method === 'otp_zalo_email') {
      const check = adminOtp2faService.verifyOtpChallenge(decoded.challengeId, code, decoded.id, 'login_otp');
      if (!check.ok) {
        return res.status(check.status || 401).json({ success: false, message: check.message });
      }
      if (decoded.id !== 'admin') {
        const user = await Teacher.findById(decoded.id).select('+refreshToken');
        if (!user || !['admin', 'staff'].includes(user.role)) {
          return res.status(403).json({ success: false, message: 'Tài khoản không có quyền truy cập khu vực quản trị.' });
        }
        return res.json(await completeInternalLogin(user, user.role, decoded.fp || null, req.app.get('io'), req));
      }
      const sysSettings = await SystemSettings.findOne({ _key: 'main' }).lean();
      const audience = decoded.aud === 'internal' ? 'internal' : 'public';
      const tokens = await issueAdminTokens(sysSettings, audience, req.app.get('io'), req);
      if (audience === 'internal') {
        return res.json({
          success: true,
          data: {
            user: tokens.data.user,
            accessToken: tokens.data.accessToken,
            refreshToken: tokens.data.refreshToken,
            deviceSessionId: tokens.data.deviceSessionId,
          },
        });
      }
      return res.json(tokens);
    }

    // Tài khoản admin/staff trong DB (TOTP Authenticator)
    if (decoded.id !== 'admin') {
      const user = await Teacher.findById(decoded.id).select('+refreshToken +mfaSecret');
      if (!user || !user.mfaEnabled || !user.mfaSecret) {
        return res.status(400).json({ success: false, message: 'MFA chưa được bật cho tài khoản này' });
      }
      if (!['admin', 'staff'].includes(user.role)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập khu vực quản trị.' });
      }
      if (rejectIfTemporarilyLocked(res, user, user.role)) return;
      if (!verifyTotp(user.mfaSecret, code)) {
        const attemptInfo = await recordFailedLoginAttempt(user, user.role, req.app.get('io'));
        return sendFailedPasswordResponse(
          res,
          { success: false, publicMessage: true, code: 'INVALID_MFA_CODE', message: 'Mã OTP không đúng' },
          attemptInfo,
        );
      }
      return res.json(await completeInternalLogin(user, user.role, decoded.fp || null, req.app.get('io'), req));
    }

    const sysSettings = await SystemSettings.findOne({ _key: 'main' }).select('+adminMfaSecret');
    if (!sysSettings?.adminMfaEnabled || !sysSettings.adminMfaSecret) {
      return res.status(400).json({ success: false, message: 'MFA chưa được bật' });
    }
    if (!verifyTotp(sysSettings.adminMfaSecret, code)) {
      return res.status(401).json({ success: false, message: 'Mã OTP không đúng' });
    }
    const audience = decoded.aud === 'internal' ? 'internal' : 'public';
    const tokens = await issueAdminTokens(sysSettings, audience, req.app.get('io'), req);
    if (audience === 'internal') {
      return res.json({
        success: true,
        data: {
          user: tokens.data.user,
          accessToken: tokens.data.accessToken,
          refreshToken: tokens.data.refreshToken,
          deviceSessionId: tokens.data.deviceSessionId,
        },
      });
    }
    return res.json(tokens);
  } catch (err) {
    logger.error('[AUTH] mfa/verify error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

/** Gửi lại OTP qua Zalo / Email trong bước xác thực 2FA khi đăng nhập */
router.post('/mfa/otp-resend', internalLoginLimiter, async (req, res) => {
  try {
    const { mfaToken } = req.body || {};
    if (!mfaToken) return res.status(400).json({ success: false, message: 'Thiếu mfaToken' });
    let decoded;
    try {
      decoded = jwt.verify(mfaToken, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Phiên MFA đã hết hạn. Vui lòng đăng nhập lại.' });
    }
    if (decoded.purpose !== 'mfa' || decoded.method !== 'otp_zalo_email' || !decoded.challengeId) {
      return res.status(400).json({ success: false, message: 'Phiên OTP không hợp lệ' });
    }
    const resent = await adminOtp2faService.resendOtpChallenge(decoded.challengeId);
    if (!resent.ok) {
      return res.status(resent.status || 429).json({
        success: false,
        retryAfterSec: resent.retryAfterSec,
        message: resent.message,
      });
    }
    return res.json({
      success: true,
      data: {
        sentVia: resent.sentVia,
        deliveryOk: resent.deliveryOk,
        maskedPhone: resent.maskedPhone,
        maskedEmail: resent.maskedEmail,
        resendAfterSec: resent.resendAfterSec,
      },
    });
  } catch (err) {
    logger.error('[AUTH] mfa/otp-resend error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

/**
 * Nạp tài khoản nội bộ (admin/staff) đang thao tác MFA.
 * Trả về null nếu là admin cứng (dùng SystemSettings) hoặc không đủ quyền.
 */
async function loadInternalMfaUser(req, extraSelect = '') {
  if (req.user?.id === 'admin') return null;
  if (!['admin', 'staff'].includes(req.user?.role)) return null;
  return Teacher.findById(req.user.id).select(`+mfaSecret +mfaPendingSecret ${extraSelect}`.trim());
}

/** Bắt đầu setup MFA - trả secret + QR (chưa bật) */
router.post('/mfa/setup', authMiddleware, policyShadowAuth('mfa_setup'), async (req, res) => {
  try {
    if (req.user?.id !== 'admin' && !['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được MFA' });
    }

    // Tài khoản admin/staff trong DB - secret lưu trên chính user
    const dbUser = await loadInternalMfaUser(req);
    if (dbUser) {
      const secret = generateSecret();
      dbUser.mfaPendingSecret = secret;
      await dbUser.save({ validateModifiedOnly: true });
      const uri = otpauthUrl(secret, dbUser.email || dbUser.phone || dbUser.name, 'DashboardThangTinHoc');
      const qrDataUrl = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
      return res.json({ success: true, data: { secret, otpauthUrl: uri, qrDataUrl } });
    }

    const secret = generateSecret();
    const sysSettings = await SystemSettings.findOneAndUpdate(
      { _key: 'main' },
      { $set: { adminMfaPendingSecret: secret } },
      { upsert: true, returnDocument: 'after' },
    );
    const account = sysSettings.adminName || 'admin';
    const uri = otpauthUrl(secret, account, 'DashboardThangTinHoc');
    const qrDataUrl = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
    res.json({
      success: true,
      data: { secret, otpauthUrl: uri, qrDataUrl },
    });
  } catch (err) {
    logger.error('[AUTH] mfa/setup error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

/** Xác nhận enable MFA bằng mã OTP từ app authenticator */
router.post('/mfa/enable', authMiddleware, policyShadowAuth('mfa_enable'), async (req, res) => {
  try {
    if (req.user?.id !== 'admin' && !['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được MFA' });
    }
    const { code } = req.body || {};

    const dbUser = await loadInternalMfaUser(req);
    if (dbUser) {
      if (!dbUser.mfaPendingSecret) {
        return res.status(400).json({ success: false, message: 'Chưa gọi /mfa/setup' });
      }
      if (!verifyTotp(dbUser.mfaPendingSecret, code)) {
        return res.status(401).json({ success: false, message: 'Mã OTP không đúng' });
      }
      dbUser.mfaSecret = dbUser.mfaPendingSecret;
      dbUser.mfaEnabled = true;
      dbUser.mfaPendingSecret = '';
      await dbUser.save({ validateModifiedOnly: true });
      return res.json({ success: true, message: 'Đã bật MFA cho tài khoản này' });
    }

    const sysSettings = await SystemSettings.findOne({ _key: 'main' }).select('+adminMfaPendingSecret +adminMfaSecret');
    const pending = sysSettings?.adminMfaPendingSecret;
    if (!pending) {
      return res.status(400).json({ success: false, message: 'Chưa gọi /mfa/setup' });
    }
    if (!verifyTotp(pending, code)) {
      return res.status(401).json({ success: false, message: 'Mã OTP không đúng' });
    }
    sysSettings.adminMfaSecret = pending;
    sysSettings.adminMfaEnabled = true;
    sysSettings.adminMfaPendingSecret = '';
    await sysSettings.save();
    await invalidateSettingsCache();
    res.json({ success: true, message: 'Đã bật MFA cho Super Admin' });
  } catch (err) {
    logger.error('[AUTH] mfa/enable error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

/** Tắt MFA - cần mật khẩu + OTP hiện tại */
router.post('/mfa/disable', authMiddleware, policyShadowAuth('mfa_disable'), async (req, res) => {
  try {
    if (req.user?.id !== 'admin' && !['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được MFA' });
    }
    const { password, code } = req.body || {};

    const dbUser = await loadInternalMfaUser(req, '+password');
    if (dbUser) {
      const pwMatch = await dbUser.comparePassword(password || '');
      if (!pwMatch) return res.status(401).json({ success: false, message: 'Mật khẩu không đúng' });
      if (dbUser.mfaEnabled && dbUser.mfaSecret && !verifyTotp(dbUser.mfaSecret, code)) {
        return res.status(401).json({ success: false, message: 'Mã OTP không đúng' });
      }
      dbUser.mfaEnabled = false;
      dbUser.mfaSecret = '';
      dbUser.mfaPendingSecret = '';
      await dbUser.save({ validateModifiedOnly: true });
      return res.json({ success: true, message: 'Đã tắt MFA' });
    }

    const sysSettings = await SystemSettings.findOne({ _key: 'main' }).select('+adminMfaSecret adminPasswordHash');
    const pwOk = await verifyAdminPassword(password, sysSettings);
    if (!pwOk) return res.status(401).json({ success: false, message: 'Mật khẩu không đúng' });
    if (sysSettings?.adminMfaEnabled && sysSettings.adminMfaSecret) {
      if (!verifyTotp(sysSettings.adminMfaSecret, code)) {
        return res.status(401).json({ success: false, message: 'Mã OTP không đúng' });
      }
    }
    sysSettings.adminMfaEnabled = false;
    sysSettings.adminMfaSecret = '';
    sysSettings.adminMfaPendingSecret = '';
    await sysSettings.save();
    await invalidateSettingsCache();
    res.json({ success: true, message: 'Đã tắt MFA' });
  } catch (err) {
    logger.error('[AUTH] mfa/disable error:', err);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.get('/mfa/status', authMiddleware, policyShadowAuth('mfa_status'), async (req, res) => {
  if (req.user?.id !== 'admin' && !['admin', 'staff'].includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được MFA' });
  }
  if (req.user?.id !== 'admin') {
    const dbUser = await Teacher.findById(req.user.id).select('mfaEnabled otp2faEnabled otp2faChannel').lean();
    return res.json({
      success: true,
      data: {
        enabled: !!dbUser?.mfaEnabled,
        otp2faEnabled: !!dbUser?.otp2faEnabled,
        otp2faChannel: dbUser?.otp2faChannel || 'both',
      },
    });
  }
  const sysSettings = await SystemSettings.findOne({ _key: 'main' }).lean();
  res.json({
    success: true,
    data: {
      enabled: !!sysSettings?.adminMfaEnabled,
      otp2faEnabled: !!sysSettings?.adminOtp2faEnabled,
      otp2faChannel: sysSettings?.adminOtp2faChannel || 'both',
    },
  });
});

// ─── 2FA OTP qua Zalo OA / Email cho Admin & Staff (Mục 4.3.2) ────────────────
function canManageInternalOtp2fa(req) {
  return req.user?.id === 'admin' || ['admin', 'staff'].includes(req.user?.role);
}

router.get('/mfa/otp-config', authMiddleware, async (req, res) => {
  try {
    if (!canManageInternalOtp2fa(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được 2FA OTP' });
    }
    const readiness = adminOtp2faService.getChannelReadiness();
    if (req.user.id !== 'admin') {
      const dbUser = await Teacher.findById(req.user.id)
        .select('name phone zalo email otp2faEnabled otp2faChannel otp2faPhone')
        .lean();
      if (!dbUser) return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });
      const phone = dbUser.otp2faPhone || dbUser.zalo || dbUser.phone || '';
      return res.json({
        success: true,
        data: {
          enabled: !!dbUser.otp2faEnabled,
          channel: dbUser.otp2faChannel || 'both',
          phone,
          email: dbUser.email || '',
          maskedPhone: phone ? maskPhone(phone) : '',
          maskedEmail: dbUser.email ? adminOtp2faService.maskEmail(dbUser.email) : '',
          ...readiness,
        },
      });
    }
    const sysSettings = await SystemSettings.findOne({ _key: 'main' }).lean();
    const phone = sysSettings?.adminOtp2faPhone || normalizeVNPhone(process.env.MASTER_ADMIN_PHONE) || '';
    const email = sysSettings?.adminOtp2faEmail || process.env.MASTER_ADMIN_EMAIL || '';
    return res.json({
      success: true,
      data: {
        enabled: !!sysSettings?.adminOtp2faEnabled,
        channel: sysSettings?.adminOtp2faChannel || 'both',
        phone,
        email,
        maskedPhone: phone ? maskPhone(phone) : '',
        maskedEmail: email ? adminOtp2faService.maskEmail(email) : '',
        ...readiness,
      },
    });
  } catch (err) {
    logger.error('[AUTH] mfa/otp-config error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.post('/mfa/otp-setup/send', authMiddleware, sensitiveFlowLimiter, async (req, res) => {
  try {
    if (!canManageInternalOtp2fa(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được 2FA OTP' });
    }
    const { channel = 'both', phone: rawPhone, email: rawEmail } = req.body || {};
    if (!['zalo', 'email', 'both'].includes(channel)) {
      return res.status(400).json({ success: false, message: 'Kênh OTP phải là zalo, email hoặc both' });
    }
    const cleanPhone = rawPhone ? (normalizeVNPhone(rawPhone) || String(rawPhone).trim()) : '';
    const cleanEmail = String(rawEmail || '').trim().toLowerCase();

    if ((channel === 'zalo' || channel === 'both') && !cleanPhone) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập số điện thoại nhận OTP Zalo' });
    }
    if ((channel === 'email' || channel === 'both') && (!cleanEmail || !cleanEmail.includes('@'))) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập Gmail / Email hợp lệ nhận OTP' });
    }

    const userName = req.user.name || (req.user.id === 'admin' ? 'Super Admin' : 'Quản trị viên');
    const sent = await adminOtp2faService.createAndSendOtpChallenge({
      userId: String(req.user.id),
      role: req.user.role || 'admin',
      purpose: 'setup_otp',
      channel,
      phone: cleanPhone,
      email: cleanEmail,
      userName,
      meta: { channel, phone: cleanPhone, email: cleanEmail },
    });

    const setupToken = jwt.sign(
      { purpose: 'otp_setup', challengeId: sent.challengeId, id: String(req.user.id) },
      process.env.JWT_SECRET,
      { expiresIn: '10m' },
    );

    return res.json({
      success: true,
      data: {
        setupToken,
        sentVia: sent.sentVia,
        deliveryOk: sent.deliveryOk,
        maskedPhone: sent.maskedPhone,
        maskedEmail: sent.maskedEmail,
        expiresIn: sent.expiresIn,
      },
    });
  } catch (err) {
    logger.error('[AUTH] mfa/otp-setup/send error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.post('/mfa/otp-setup/verify', authMiddleware, async (req, res) => {
  try {
    if (!canManageInternalOtp2fa(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được 2FA OTP' });
    }
    const { setupToken, code } = req.body || {};
    if (!setupToken || !code) {
      return res.status(400).json({ success: false, message: 'Thiếu setupToken hoặc mã OTP' });
    }
    let decoded;
    try {
      decoded = jwt.verify(setupToken, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Phiên xác thực thiết lập đã hết hạn' });
    }
    if (decoded.purpose !== 'otp_setup' || String(decoded.id) !== String(req.user.id)) {
      return res.status(400).json({ success: false, message: 'Token thiết lập không hợp lệ' });
    }
    const verify = adminOtp2faService.verifyOtpChallenge(decoded.challengeId, code, String(req.user.id), 'setup_otp');
    if (!verify.ok) {
      return res.status(verify.status || 401).json({ success: false, message: verify.message });
    }

    const { channel, phone, email } = verify.meta || {};
    if (req.user.id !== 'admin') {
      const update = {
        otp2faEnabled: true,
        otp2faChannel: channel || 'both',
      };
      if (phone) update.otp2faPhone = phone;
      if (email) update.email = email;
      await Teacher.findByIdAndUpdate(req.user.id, { $set: update });
    } else {
      await SystemSettings.findOneAndUpdate(
        { _key: 'main' },
        {
          $set: {
            adminOtp2faEnabled: true,
            adminOtp2faChannel: channel || 'both',
            ...(phone ? { adminOtp2faPhone: phone } : {}),
            ...(email ? { adminOtp2faEmail: email } : {}),
          },
        },
        { upsert: true },
      );
      await invalidateSettingsCache();
    }
    return res.json({ success: true, message: 'Đã kích hoạt xác thực 2 lớp qua OTP Zalo/Email' });
  } catch (err) {
    logger.error('[AUTH] mfa/otp-setup/verify error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.post('/mfa/otp-disable', authMiddleware, async (req, res) => {
  try {
    if (!canManageInternalOtp2fa(req)) {
      return res.status(403).json({ success: false, message: 'Chỉ tài khoản nội bộ mới cấu hình được 2FA OTP' });
    }
    const { password } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập mật khẩu để tắt 2FA OTP' });
    }

    if (req.user.id !== 'admin') {
      const dbUser = await Teacher.findById(req.user.id).select('+password');
      if (!dbUser || !(await dbUser.comparePassword(password))) {
        return res.status(401).json({ success: false, message: 'Mật khẩu không đúng' });
      }
      dbUser.otp2faEnabled = false;
      await dbUser.save({ validateModifiedOnly: true });
      return res.json({ success: true, message: 'Đã tắt xác thực 2 lớp qua OTP Zalo/Email' });
    }

    const sysSettings = await SystemSettings.findOne({ _key: 'main' }).select('adminPasswordHash');
    const pwOk = await verifyAdminPassword(password, sysSettings);
    if (!pwOk) return res.status(401).json({ success: false, message: 'Mật khẩu không đúng' });

    await SystemSettings.findOneAndUpdate(
      { _key: 'main' },
      { $set: { adminOtp2faEnabled: false } },
      { upsert: true },
    );
    await invalidateSettingsCache();
    return res.json({ success: true, message: 'Đã tắt xác thực 2 lớp qua OTP Zalo/Email' });
  } catch (err) {
    logger.error('[AUTH] mfa/otp-disable error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
/**
 * @route   POST /api/auth/logout
 * @desc    Đăng xuất - blacklist token + xóa refreshToken/deviceFingerprint khỏi DB.
 *          Không bắt buộc access token còn hạn (tránh phiên “ma” khi bị kick / token hết hạn).
 * @access  Public (cần access hoặc refresh token trong body/header)
 */
router.post('/logout', policyShadowAuth('logout'), async (req, res) => {
  try {
    let userId = null;
    let role = null;
    let accessToken = null;
    let verifiedIdentity = false;
    let verifiedAccessClaims = null;
    let verifiedRefreshClaims = null;

    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      accessToken = authHeader.slice(7);
      try {
        const decoded = jwt.verify(accessToken, process.env.JWT_SECRET);
        verifiedAccessClaims = decoded;
        if (decoded?.id) {
          userId = decoded.id;
          role = decoded.role;
          verifiedIdentity = true;
        }
      } catch {
        try {
          verifiedAccessClaims = jwt.verify(accessToken, process.env.JWT_SECRET, { ignoreExpiration: true });
        } catch { /* invalid signature: do not trust claims */ }
        // Access token hết hạn: vẫn blacklist theo decode nhưng KHÔNG xóa session DB theo id giả
        try {
          const decoded = jwt.decode(accessToken);
          if (decoded?.id) {
            userId = decoded.id;
            role = decoded.role;
          }
        } catch { /* ignore */ }
      }
    }

    const bodyRefresh = req.body?.refreshToken;
    if (bodyRefresh) {
      try {
        const dec = jwt.verify(bodyRefresh, process.env.JWT_REFRESH_SECRET);
        verifiedRefreshClaims = dec;
        if (dec?.id) {
          userId = String(dec.id);
          role = dec.role || role;
          verifiedIdentity = true;
        }
        const ttl = dec?.exp ? Math.max(1, dec.exp - Math.floor(Date.now() / 1000)) : 86400 * 30;
        await blacklist.add(bodyRefresh, ttl);
      } catch {
        // Refresh không hợp lệ: blacklist chuỗi thô, không tin id trong payload
        await blacklist.add(bodyRefresh, 86400);
      }
    }

    if (accessToken) {
      try {
        const decoded = jwt.decode(accessToken);
        if (decoded?.exp) {
          const remainingSeconds = decoded.exp - Math.floor(Date.now() / 1000);
          if (remainingSeconds > 0) await blacklist.add(accessToken, remainingSeconds);
        } else {
          await blacklist.add(accessToken, 28800);
        }
      } catch {
        await blacklist.add(accessToken, 28800);
      }
    }

    if (verifiedIdentity && userId === 'admin') {
      const logoutClaims = verifiedAccessClaims?.id === 'admin'
        ? verifiedAccessClaims
        : (verifiedRefreshClaims?.id === 'admin' ? verifiedRefreshClaims : null);
      if (logoutClaims?.tokenVersion !== undefined) {
        await SystemSettings.updateOne(
          { _key: 'main', adminTokenVersion: logoutClaims.tokenVersion },
          { $inc: { adminTokenVersion: 1 } },
        );
      }
    }

    const accessSession = verifiedAccessClaims?.sid ? verifiedAccessClaims : null;
    const refreshSession = verifiedRefreshClaims?.sid ? verifiedRefreshClaims : null;
    const sessionClaims = accessSession || refreshSession;
    if (sessionClaims) {
      if (
        (accessSession && refreshSession && (
          accessSession.sid !== refreshSession.sid
          || String(accessSession.id) !== String(refreshSession.id)
          || accessSession.role !== refreshSession.role
        ))
        || !['student', 'teacher'].includes(sessionClaims.role)
      ) {
        return res.status(400).json({ success: false, message: 'Thông tin phiên không khớp.' });
      }
      await require('../models/MobilePushToken').deleteMany({
        userId: String(sessionClaims.id),
        role: sessionClaims.role,
        sessionId: String(sessionClaims.sid),
      });
      const revoked = await require('../services/mobileAuthSessionService').revokeSession({
        sessionId: sessionClaims.sid,
        userId: sessionClaims.id,
        role: sessionClaims.role,
        reason: 'user_logout',
      });
      if (revoked) {
        const io = req.app.get('io');
        if (io) {
          try {
            io.in(`session:${sessionClaims.sid}`).disconnectSockets(true);
          } catch (err) {
            logger.warn({ err: err.message }, '[AUTH] failed to disconnect revoked session sockets');
          }
        }
      }
      return res.status(200).json({ success: true, message: 'Đăng xuất thành công' });
    }

    // Chỉ xóa phiên DB nếu token logout vẫn thuộc phiên hiện tại.
    if (verifiedIdentity) {
      const logoutDsid = verifiedAccessClaims?.dsid || verifiedRefreshClaims?.dsid;
      if (logoutDsid) {
        await deviceSessionService.revokeDeviceSession({
          sessionId: logoutDsid,
          actor: { id: userId, role },
          reason: 'user_logout',
          io: req.app.get('io'),
        }).catch(() => { });
      }
    }

    if (verifiedIdentity && userId && userId !== 'admin') {
      const uid = String(userId);
      const Model = role === 'student' ? Student : Teacher;
      const currentUser = await Model.findById(uid).select('+refreshToken tokenVersion').lean();
      const refreshMatches = Boolean(bodyRefresh && safeEqualRefresh(currentUser?.refreshToken, bodyRefresh));
      const accessMatches = Boolean(
        !bodyRefresh
        && verifiedAccessClaims
        && String(verifiedAccessClaims.id) === uid
        && verifiedAccessClaims.tokenVersion === currentUser?.tokenVersion,
      );
      if (refreshMatches) {
        await Model.updateOne({ _id: uid, refreshToken: bodyRefresh }, { $unset: { refreshToken: 1, deviceFingerprint: 1 } });
      } else if (accessMatches) {
        await Model.updateOne(
          { _id: uid, tokenVersion: verifiedAccessClaims.tokenVersion },
          { $unset: { refreshToken: 1, deviceFingerprint: 1 } },
        );
      }
    }

    return res.status(200).json({ success: true, message: 'Đăng xuất thành công' });
  } catch {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── Thiết bị đang đăng nhập & Đăng xuất từ xa (Mục 4.3.2) ───────────────────
function canViewAllDeviceSessions(user) {
  if (!user) return false;
  if (user.id === 'admin' || user.adminRole === 'SUPER_ADMIN' || user.adminRole === 'HIGH_ADMIN' || user.role === 'admin') {
    return true;
  }
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return user.role === 'staff' && (perms.includes('settings') || perms.includes('logs'));
}

function canManageAllDeviceSessions(user) {
  if (!user) return false;
  if (user.id === 'admin' || user.adminRole === 'SUPER_ADMIN' || user.adminRole === 'HIGH_ADMIN' || user.role === 'admin') {
    return true;
  }
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return user.role === 'staff' && perms.includes('settings');
}

router.get('/registered-devices', authMiddleware, async (req, res) => {
  try {
    if (!canViewAllDeviceSessions(req.user)) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem thiết bị đã đăng ký' });
    }
    const userId = String(req.query.userId || '').trim();
    const role = String(req.query.role || '').trim();
    if (!userId) return res.status(400).json({ success: false, message: 'Thiếu userId' });
    const items = await registeredDeviceService.listForAccount(userId, role);
    return res.json({
      success: true,
      data: {
        items: items.map((row) => ({
          id: row._id,
          slot: row.slot,
          status: row.status,
          platform: row.platform,
          deviceLabel: row.deviceLabel,
          deviceType: row.deviceType,
          os: row.os,
          browser: row.browser,
          registeredAt: row.registeredAt,
          lastActiveAt: row.lastActiveAt,
          revokedAt: row.revokedAt,
          revokedBy: row.revokedBy,
          revokeReason: row.revokeReason,
        })),
      },
    });
  } catch (err) {
    logger.error('[AUTH] registered-devices list error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.post('/registered-devices/:id/revoke', authMiddleware, async (req, res) => {
  try {
    if (!canManageAllDeviceSessions(req.user)) {
      return res.status(403).json({ success: false, message: 'Không có quyền gỡ thiết bị cố định' });
    }
    const doc = await registeredDeviceService.revokeByAdmin({
      id: req.params.id,
      actorId: req.user.id,
      reason: req.body?.reason,
    });
    logger.info('[AUTH] registered device revoked by %s slot=%s user=%s', req.user.id, doc.slot, doc.userId);
    return res.json({
      success: true,
      message: 'Đã gỡ thiết bị khỏi danh sách cố định. Lượt đăng ký trống có thể dùng cho thiết bị mới sau khi xác minh chủ tài khoản.',
      data: { id: doc._id, slot: doc.slot, status: doc.status },
    });
  } catch (err) {
    if (err.code === 'DEVICE_NOT_FOUND') {
      return res.status(404).json({ success: false, message: err.message });
    }
    logger.error('[AUTH] registered-devices revoke error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.get('/device-sessions', authMiddleware, async (req, res) => {
  try {
    const requestedScope = req.query.scope === 'mine' ? 'mine' : 'all';
    const effectiveScope = canViewAllDeviceSessions(req.user) ? requestedScope : 'mine';
    const data = await deviceSessionService.listDeviceSessions({
      scope: effectiveScope,
      roleFilter: String(req.query.role || '').trim(),
      statusFilter: String(req.query.status || 'active').trim(),
      search: String(req.query.search || '').trim(),
      limit: Number(req.query.limit) || 100,
      currentSessionId: req.deviceSessionId || req.sessionId || '',
      currentUserId: String(req.user.id),
    });
    return res.json({
      success: true,
      data: {
        ...data,
        scope: effectiveScope,
        currentSessionId: req.deviceSessionId || req.sessionId || '',
      },
    });
  } catch (err) {
    logger.error('[AUTH] device-sessions list error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.post('/device-sessions/revoke-others', authMiddleware, async (req, res) => {
  try {
    const requestedScope = req.body?.scope === 'all' ? 'all' : 'mine';
    const scope = (requestedScope === 'all' && canManageAllDeviceSessions(req.user)) ? 'all' : 'mine';
    const result = await deviceSessionService.revokeOtherDeviceSessions({
      currentSessionId: req.deviceSessionId || req.sessionId || '',
      userId: String(req.user.id),
      scope,
      actor: req.user,
      io: req.app.get('io'),
    });
    return res.json({
      success: true,
      message: `Đã đăng xuất từ xa ${result.revokedCount} thiết bị khác`,
      data: result,
    });
  } catch (err) {
    logger.error('[AUTH] device-sessions revoke-others error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

router.post('/device-sessions/:sessionId/revoke', authMiddleware, async (req, res) => {
  try {
    const targetSessionId = String(req.params.sessionId || '').trim();
    if (!targetSessionId) {
      return res.status(400).json({ success: false, message: 'Thiếu sessionId' });
    }
    const canManageAll = canManageAllDeviceSessions(req.user);
    if (!canManageAll) {
      const ownList = await deviceSessionService.listDeviceSessions({
        scope: 'mine',
        statusFilter: 'all',
        currentUserId: String(req.user.id),
      });
      const ownsTarget = ownList.items.some((s) => s.sessionId === targetSessionId);
      if (!ownsTarget) {
        return res.status(403).json({ success: false, message: 'Bạn chỉ có thể đăng xuất thiết bị của chính mình' });
      }
    }
    const result = await deviceSessionService.revokeDeviceSession({
      sessionId: targetSessionId,
      clientType: req.body?.clientType || '',
      actor: req.user,
      reason: 'remote_logout_by_admin',
      io: req.app.get('io'),
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ success: false, message: result.message });
    }
    return res.json({ success: true, message: 'Đã đăng xuất thiết bị từ xa thành công' });
  } catch (err) {
    logger.error('[AUTH] device-sessions revoke error:', err);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/auth/register-teacher ─────────────────────────────────────────
/**
 * @route   POST /api/auth/register-teacher
 * @desc    Đăng ký tài khoản giảng viên (chờ Admin duyệt)
 * @access  Public
 */
router.post('/register-teacher', sensitiveFlowLimiter, policyShadowAuth('register_teacher'), async (req, res) => {
  try {
    const { name, phone, password, password2, specialty, email } = req.body;

    if (!name || !phone || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ: Tên, Số điện thoại, Mật khẩu',
      });
    }
    const canonicalPhone = normalizeVNPhone(phone);
    const rawEmail = String(email || '').trim().toLowerCase();
    if (!canonicalPhone) {
      return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ' });
    }

    if (password !== password2) {
      return res.status(400).json({ success: false, message: 'Mật khẩu xác nhận không khớp' });
    }

    try {
      const { assertUniqueContact } = require('../utils/uniqueContact');
      await assertUniqueContact({ phone: canonicalPhone, ...(rawEmail ? { email: rawEmail } : {}) });
    } catch (dupErr) {
      if (dupErr.status === 409) {
        return res.status(409).json({ success: false, message: dupErr.message });
      }
      throw dupErr;
    }

    const teacher = await Teacher.create({
      name,
      phone: canonicalPhone,
      ...(rawEmail ? { email: rawEmail } : {}),
      password, // sẽ được hash bởi pre-save hook
      specialty: specialty || '',
      status: 'pending',
      role: 'teacher',
      teacherCode: await generateTeacherCode(),
    });

    return res.status(201).json({
      success: true,
      message: 'Đăng ký thành công! Tài khoản đang chờ Admin Thắng Tin Học phê duyệt.',
      data: {
        _id: teacher._id,
        name: teacher.name,
        phone: teacher.phone,
        status: teacher.status,
      },
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Số điện thoại đã tồn tại' });
    }
    logger.error('[AUTH] Register error:', error);
    return res.status(500).json({ success: false, message: error.message || 'Lỗi server' });
  }
});

router.get('/sessions', authMiddleware, async (req, res) => {
  if (!isMobileMultiSessionAuthEnabled()) {
    return res.status(404).json({ success: false, code: 'MOBILE_SESSION_AUTH_DISABLED' });
  }
  if (!['student', 'teacher'].includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: 'Không có quyền xem phiên đăng nhập.' });
  }
  try {
    const sessions = await require('../services/mobileAuthSessionService').listUserSessions({
      userId: req.user.id,
      role: req.user.role,
    });
    return res.json({ success: true, data: sessions });
  } catch (err) {
    logger.error('[AUTH] list sessions error:', err);
    return res.status(500).json({ success: false, message: 'Không thể tải danh sách phiên.' });
  }
});

router.delete('/sessions/:sessionId', authMiddleware, async (req, res) => {
  if (!isMobileMultiSessionAuthEnabled()) {
    return res.status(404).json({ success: false, code: 'MOBILE_SESSION_AUTH_DISABLED' });
  }
  if (!['student', 'teacher'].includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: 'Không có quyền thu hồi phiên đăng nhập.' });
  }
  try {
    await require('../models/MobilePushToken').deleteMany({
      userId: String(req.user.id),
      role: req.user.role,
      sessionId: String(req.params.sessionId),
    });
    const revoked = await require('../services/mobileAuthSessionService').revokeSession({
      sessionId: req.params.sessionId,
      userId: req.user.id,
      role: req.user.role,
      reason: 'user_revoked',
    });
    if (!revoked) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phiên đang hoạt động.' });
    }
    const io = req.app.get('io');
    if (io) {
      try {
        io.in(`session:${req.params.sessionId}`).disconnectSockets(true);
      } catch (err) {
        logger.warn({ err: err.message }, '[AUTH] failed to disconnect revoked session sockets');
      }
    }
    return res.json({ success: true, message: 'Đã thu hồi phiên đăng nhập.' });
  } catch (err) {
    logger.error('[AUTH] revoke session error:', err);
    return res.status(500).json({ success: false, message: 'Không thể thu hồi phiên đăng nhập.' });
  }
});

// ─── POST /api/auth/change-password ──────────────────────────────────────────
/**
 * @route   POST /api/auth/change-password
 * @desc    Đổi mật khẩu
 * @access  Protected (cần accessToken)
 */
router.post('/change-password', authMiddleware, policyShadowAuth('change_password'), async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const { id: userId, role } = req.user;

    if (!newPassword) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập mật khẩu mới' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Mật khẩu mới phải ít nhất 6 ký tự' });
    }

    const Model = role === 'student' ? Student : Teacher;
    const user = await Model.findById(userId).select('+password');

    if (!user) return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });

    if (!user.isFirstLogin && !user.mustChangePassword) {
      if (!oldPassword) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập mật khẩu cũ' });
      }
      const isMatch = await user.comparePassword(oldPassword);
      if (!isMatch) return res.status(401).json({ success: false, message: 'Mật khẩu cũ không đúng' });
    }

    user.password = newPassword;
    if (user.isFirstLogin) {
      user.isFirstLogin = false;
    }
    if (user.mustChangePassword) {
      user.mustChangePassword = false;
    }
    await user.save({ validateModifiedOnly: true });
    try {
      await revokeMobileSessionsForUser({
        userId,
        role,
        reason: 'password_changed',
        io: req.app.get('io'),
        excludeSessionId: req.sessionId,
      });
    } catch (revokeError) {
      logger.error('[AUTH] Password changed but mobile session revocation failed:', revokeError);
      return res.status(503).json({
        success: false,
        code: 'MOBILE_SESSION_REVOCATION_FAILED',
        message: 'Mật khẩu đã đổi nhưng chưa thể thu hồi toàn bộ phiên mobile. Vui lòng thử lại.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Đổi mật khẩu thành công',
      data: { mustChangePassword: false, isFirstLogin: false },
    });

  } catch (error) {
    logger.error('[AUTH] Change password error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/auth/delete-account ───────────────────────────────────────────
/**
 * @route   POST /api/auth/delete-account
 * @desc    Học viên hoặc giảng viên tự xóa vĩnh viễn tài khoản cá nhân (Apple 5.1.1(v) / Google Play)
 * @access  Protected (student / teacher only; re-authenticated)
 */
router.post('/delete-account', authMiddleware, sensitiveFlowLimiter, async (req, res) => {
  try {
    const userId = String(req.user?.id || req.user?._id || '');
    const role = String(req.user?.role || '').toLowerCase();
    const adminRole = String(req.user?.adminRole || '').toUpperCase();

    if (!userId || userId === 'admin' || !['student', 'teacher'].includes(role) || adminRole) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ tài khoản học viên hoặc giảng viên mới có thể tự xóa tại đây.',
      });
    }

    const Model = role === 'student' ? Student : Teacher;
    const user = await Model.findById(userId).select('+password +refreshToken');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }
    if (role === 'teacher' && (user.role !== 'teacher' || user.adminRole)) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản quản trị/nhân viên phải do Super Admin xử lý.',
      });
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmText = String(req.body?.confirmText || '').trim().toUpperCase();
    const reason = String(req.body?.reason || '').trim().slice(0, 300);

    if (user.password) {
      if (!password) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập mật khẩu để xác nhận xóa tài khoản.' });
      }
      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Mật khẩu xác nhận không đúng.' });
      }
    } else if (confirmText !== 'XOA TAI KHOAN' && !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập mật khẩu hoặc cụm xác nhận XOA TAI KHOAN để xóa tài khoản.',
      });
    }

    const io = req.app?.get?.('io');
    await revokeMobileSessionsForUser({
      userId,
      role,
      reason: 'account_self_deleted',
      io,
    }).catch((err) => logger.warn('[AUTH] delete-account mobile revocation warn:', err.message));

    const UserDeviceSession = require('../models/UserDeviceSession');
    const MobilePushToken = require('../models/MobilePushToken');
    await Promise.all([
      UserDeviceSession.deleteMany({ userId, role }).catch(() => { }),
      MobilePushToken.deleteMany({ userId, role }).catch(() => { }),
    ]);

    const authHeader = req.get('authorization');
    const bearer = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (bearer) {
      await blacklist.add(bearer, 28800).catch(() => { });
    }
    if (user.refreshToken) {
      await blacklist.add(user.refreshToken, 86400).catch(() => { });
    }

    const { purgeStudentSideEffects, purgeTeacherSideEffects } = require('../services/userCascadeCleanup');
    const purgeResult = role === 'student'
      ? await purgeStudentSideEffects(userId, { studentName: user.name })
      : await purgeTeacherSideEffects(userId, { teacherName: user.name });

    const { writeAudit } = require('../services/auditLogService');
    await writeAudit({
      action: 'ACCOUNT_SELF_DELETED',
      actorUserId: userId,
      actorRole: role,
      branchId: user.branchId || null,
      entityType: role === 'student' ? 'Student' : 'Teacher',
      entityId: userId,
      studentId: role === 'student' ? user._id : null,
      teacherId: role === 'teacher' ? user._id : null,
      oldValue: { name: user.name, status: user.status, freePortal: Boolean(user.freePortal) },
      newValue: { deleted: true, reason: reason || 'self_service', purgeResult },
      ip: req.ip || '',
      userAgent: String(req.headers['user-agent'] || ''),
    });

    await Model.findByIdAndDelete(userId);
    disconnectUserSockets(io, userId);

    return res.json({
      success: true,
      message: 'Tài khoản đã được xóa vĩnh viễn. Hóa đơn và chứng từ kế toán bắt buộc được lưu giữ tách biệt theo quy định.',
    });
  } catch (error) {
    logger.error('[AUTH] Delete account error:', error);
    return res.status(500).json({ success: false, message: 'Không thể xóa tài khoản lúc này.' });
  }
});

// ─── POST /api/auth/free-survey ───────────────────────────────────────────────
/** Khảo sát onboarding cổng miễn phí (3 câu, lưu một lần). */
router.post('/free-survey', authMiddleware, async (req, res) => {
  try {
    if (req.user?.role !== 'student') {
      return res.status(403).json({ success: false, message: 'Chỉ học viên' });
    }
    const userId = req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(400).json({ success: false, message: 'Không xác định được tài khoản' });
    }
    const survey = await saveFreeSurvey(userId, req.body || {});
    return res.json({ success: true, data: survey });
  } catch (error) {
    const status = Number(error.status) || 500;
    if (status >= 500) logger.error('[AUTH] free-survey:', error);
    return res.status(status).json({
      success: false,
      message: error.message || 'Lỗi server',
    });
  }
});

// ─── POST /api/auth/welcome-celebration/seen ──────────────────────────────────
/**
 * Đánh dấu đã xem pháo hoa chào mừng lần đầu (HV/GV).
 * Không đụng isFirstLogin / mật khẩu.
 */
router.post('/welcome-celebration/seen', authMiddleware, async (req, res) => {
  try {
    const role = req.user?.role;
    const userId = req.user?.id || req.user?._id;
    if (role !== 'student' && role !== 'teacher') {
      return res.status(403).json({ success: false, message: 'Chỉ học viên / giảng viên' });
    }
    if (!userId || userId === 'admin') {
      return res.status(400).json({ success: false, message: 'Không xác định được tài khoản' });
    }
    const Model = role === 'student' ? Student : Teacher;
    await Model.updateOne(
      { _id: userId },
      { $set: { welcomeCelebrationSeen: true } },
    );
    return res.json({ success: true, message: 'Đã ghi nhận' });
  } catch (error) {
    logger.error('[AUTH] welcome-celebration/seen:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

/** Đánh dấu đã xem pháo hoa hoàn thành khóa (HV). */
router.post('/course-celebration/seen', authMiddleware, async (req, res) => {
  try {
    if (req.user?.role !== 'student') {
      return res.status(403).json({ success: false, message: 'Chỉ học viên' });
    }
    const userId = req.user?.id || req.user?._id;
    if (!userId) return res.status(400).json({ success: false, message: 'Không xác định được tài khoản' });
    const enrollmentId = req.body?.enrollmentId ? String(req.body.enrollmentId).trim() : '';
    const courseName = String(req.body?.courseName || req.body?.course || '').trim();

    const student = await Student.findById(userId);
    if (!student) return res.status(404).json({ success: false, message: 'Không tìm thấy học viên' });

    let updated = false;
    if (Array.isArray(student.enrollments) && student.enrollments.length) {
      for (let i = 0; i < student.enrollments.length; i += 1) {
        const enr = student.enrollments[i];
        const idMatch = enrollmentId && String(enr._id) === enrollmentId;
        const nameMatch = courseName
          && String(enr.courseName || '').trim().toLowerCase() === courseName.toLowerCase();
        if (idMatch || nameMatch || (!enrollmentId && !courseName && enr.courseCelebrationSeen === false)) {
          student.enrollments[i].courseCelebrationSeen = true;
          updated = true;
          if (idMatch || nameMatch) break;
        }
      }
      if (updated) student.markModified('enrollments');
    }
    if (student.courseCelebrationSeen === false) {
      student.courseCelebrationSeen = true;
      updated = true;
    }
    if (updated) await student.save({ validateModifiedOnly: true });
    return res.json({ success: true, message: 'Đã ghi nhận' });
  } catch (error) {
    logger.error('[AUTH] course-celebration/seen:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
/**
 * @route   GET /api/auth/me
 * @desc    Xác minh token + trả về thông tin user hiện tại (dùng khi reload trang)
 * @access  Protected
 */
router.get('/me', authMiddleware, policyShadowAuth('me'), async (req, res) => {
  try {
    const decoded = req.user; // Đã được verify bởi authMiddleware

    // Lấy thông tin mới nhất từ DB
    let user = null;

    if (decoded.id === 'admin') {
      // Hardcoded admin - lấy tên từ DB nếu đã đổi
      const sysSettings = await SystemSettings.findOne({ _key: 'main' });
      const dbAdminName = sysSettings?.adminName || 'Admin Thắng Tin Học';
      return res.json({
        success: true,
        data: {
          _id: 'admin',
          id: 'admin',
          name: dbAdminName,
          phone: normalizeVNPhone(process.env.MASTER_ADMIN_PHONE),
          role: 'admin',
          status: 'active',
          avatar: sysSettings?.adminAvatar || '',
          gender: '',
        },
      });
    }

    if (decoded.role === 'student') {
      user = await Student.findById(decoded.id).select('-password');
    } else {
      user = await Teacher.findById(decoded.id).select('-password -refreshToken');
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'Tài khoản không tồn tại' });
    }

    // ⭐ Fix: Kiểm tra tokenVersion nếu user có đổi mật khẩu/đăng xuất thiết bị khác
    if (decoded.tokenVersion !== undefined && user.tokenVersion !== undefined && decoded.tokenVersion < user.tokenVersion) {
      return res.status(401).json({ success: false, message: 'Phiên đăng nhập đã hết hạn (đã đăng nhập ở máy khác hoặc đổi mật khẩu)' });
    }

    let pendingCourseCelebration = null;
    if (decoded.role === 'student') {
      try {
        const { buildPendingCourseCelebration } = require('../services/courseCelebration');
        pendingCourseCelebration = await buildPendingCourseCelebration(user);
      } catch (e) {
        logger.warn('[AUTH] /me pendingCourseCelebration:', e.message);
      }
    }

    return res.json({
      success: true,
      data: {
        _id: user._id,
        id: user._id,
        name: user.name,
        phone: normalizeVNPhone(user.phone) || user.phone || '',
        role: decoded.role,
        adminRole: user.adminRole || null,
        permissions: user.permissions || [],
        branchId: user.branchId || null,
        branchCode: user.branchCode || '',
        status: user.status,
        avatar: user.avatar || '',
        gender: user.gender || '',
        isFirstLogin: !!user.isFirstLogin,
        loginCount: Number(user.loginCount) || 0,
        mustChangePassword: !!user.mustChangePassword,
        showWelcomeCelebration:
          (decoded.role === 'student' || decoded.role === 'teacher')
          && user.welcomeCelebrationSeen === false,
        ...(decoded.role === 'teacher' || decoded.role === 'admin' || decoded.role === 'staff' ? {
          testScore: user.testScore,
          testStatus: user.testStatus,
          practicalStatus: user.practicalStatus,
          assignedClasses: user.assignedClasses,
          specialty: user.specialty,
          subjectIds: Array.isArray(user.subjectIds) ? user.subjectIds : [],
        } : {}),
        ...(decoded.role === 'student' ? {
          course: user.course,
          remainingSessions: user.remainingSessions,
          studentExamUnlocked: user.studentExamUnlocked,
          grade: user.grade,
          learningAccess: studentHasLearningAccess(user),
          pendingCourseCelebration,
          subscription: subscriptionStatusOf(user, new Date(), await getSubscriptionXpConfig()),
          ...freePortalFlags(user),
        } : {}),
      },
    });
  } catch (error) {
    logger.error('[AUTH] /me error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/auth/avatar ── Đổi avatar cá nhân cho mọi role ─────────────────
router.post('/avatar', authMiddleware, policyShadowAuth('avatar'), async (req, res) => {
  try {
    const { avatar } = req.body || {};
    if (!avatar) return res.status(400).json({ success: false, message: 'Thiếu đường dẫn avatar' });

    const userId = req.user.id || req.user._id;
    const role = req.user.role;

    if (String(userId) === 'admin' || req.user.adminRole === 'SUPER_ADMIN') {
      await SystemSettings.findOneAndUpdate(
        { _key: 'main' },
        { $set: { adminAvatar: String(avatar).trim() } },
        { upsert: true },
      );
    } else if (role === 'student') {
      await Student.findByIdAndUpdate(userId, { avatar });
    } else {
      await Teacher.findByIdAndUpdate(userId, { avatar });
    }

    const trimmedAvatar = String(avatar).trim();
    try {
      const FeedPost = require('../models/FeedPost');
      await Promise.all([
        FeedPost.updateMany(
          { authorId: String(userId) },
          { $set: { authorAvatar: trimmedAvatar } },
        ),
        FeedPost.updateMany(
          { 'comments.authorId': String(userId) },
          { $set: { 'comments.$[elem].authorAvatar': trimmedAvatar } },
          { arrayFilters: [{ 'elem.authorId': String(userId) }] },
        ),
      ]);
    } catch (feedSyncErr) {
      logger.warn('[AUTH] sync feed post avatar error:', feedSyncErr.message);
    }

    try {
      const io = req.app?.get?.('io');
      if (io) {
        io.emit('CONTACT_LIST_UPDATED', {
          userId: String(userId),
          role: String(role || ''),
          avatar: trimmedAvatar,
        });
      }
    } catch { /* ignore */ }

    res.json({ success: true, message: 'Cập nhật avatar thành công', avatar });
  } catch (error) {
    logger.error('[AUTH] update avatar error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── OTP Store (in-memory, key = phone+role) ─────────────────────────────────
const otpStore = new Map(); // "phone:role" → { otp, expiresAt, userId, userName }

// ─── POST /api/auth/forgot-password/request ───────────────────────────────────
/**
 * @route   POST /api/auth/forgot-password/request
 * @desc    Bước 1: Gửi mã OTP 6 số về Gmail hoặc tin nhắn điện thoại (SMS) để khôi phục mật khẩu
 * @access  Public
 */
router.post('/forgot-password/request', sensitiveFlowLimiter, policyShadowAuth('forgot_password_request'), async (req, res) => {
  try {
    const { identifier, phone, email, role } = req.body || {};
    const rawContact = String(identifier ?? phone ?? email ?? '').trim();
    if (!['student', 'teacher'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ' });
    }
    const isEmail = LOGIN_EMAIL_RE.test(rawContact);
    const canonicalPhone = isEmail ? '' : normalizeVNPhone(rawContact);
    if (!isEmail && !canonicalPhone) {
      return res.status(400).json({ success: false, message: 'Số điện thoại hoặc Gmail không hợp lệ' });
    }

    const found = isEmail
      ? await lookupUserByEmail(rawContact, role)
      : await lookupUser(canonicalPhone, role);
    const user = found?.user && found.role === role ? found.user : null;

    if (!user) {
      return res.status(404).json(accountNotFoundPayload(role, 'forgot'));
    }

    const sStatus = String(user.status || '').toLowerCase();
    if (
      (role === 'student' && isStudentAccountLocked(user))
      || (role === 'teacher' && (user.isLocked || ['inactive', 'suspended'].includes(sStatus)))
      || (role === 'student' && ['inactive', 'suspended'].includes(sStatus))
    ) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản đang bị khóa hoặc tạm ngừng. Vui lòng liên hệ quản trị.',
      });
    }

    const otpResult = await forgotPasswordOtpService.createAndSendForgotPasswordOtp({
      user,
      role,
      contactType: isEmail ? 'email' : 'sms',
      contactValue: isEmail ? rawContact.toLowerCase() : canonicalPhone,
    });

    const { emailConfigured, smsConfigured } = forgotPasswordOtpService.getChannelReadiness();
    const channel = otpResult?.deliveryChannel || (isEmail ? 'email' : 'sms');
    const fallbackToLinkedEmail = Boolean(otpResult?.fallbackToLinkedEmail);
    const maskedDeliveryTarget = String(otpResult?.maskedDeliveryTarget || '');
    const channelConfigured = channel === 'email' ? emailConfigured : smsConfigured;
    const message = fallbackToLinkedEmail && channelConfigured
      ? `Mã xác nhận 6 chữ số đã được gửi về Gmail liên kết (${maskedDeliveryTarget || 'Gmail tài khoản'}).`
      : 'Mã xác nhận 6 chữ số đã được gửi tới kênh liên hệ của bạn.';

    return res.status(202).json({
      success: true,
      channel,
      channelConfigured,
      fallbackToLinkedEmail,
      maskedDeliveryTarget,
      hasLinkedEmail: Boolean(otpResult?.hasLinkedEmail),
      emailConfigured,
      smsConfigured,
      expiresIn: 300,
      resendAfterSec: 45,
      message,
    });
  } catch (error) {
    logger.error('[AUTH] forgot-password/request error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/auth/forgot-password/verify ────────────────────────────────────
/**
 * @route   POST /api/auth/forgot-password/verify
 * @desc    Bước 2: Xác minh mã OTP 6 số, tạo phiên đăng nhập tạm (mustChangePassword=true) vào App/Web để đổi mật khẩu mới
 * @access  Public
 */
router.post('/forgot-password/verify', sensitiveFlowLimiter, policyShadowAuth('forgot_password_verify'), async (req, res) => {
  try {
    const {
      identifier,
      phone,
      email,
      role,
      otp,
      code,
      clientType,
      platform,
      deviceFingerprint,
      deviceLabel,
      appVersion,
    } = req.body || {};
    const rawContact = String(identifier ?? phone ?? email ?? '').trim();
    const rawOtp = String(otp ?? code ?? '').replace(/\D/g, '');
    if (!['student', 'teacher'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ' });
    }
    const isEmail = LOGIN_EMAIL_RE.test(rawContact);
    const canonicalPhone = isEmail ? '' : normalizeVNPhone(rawContact);
    if ((!isEmail && !canonicalPhone) || rawOtp.length !== 6) {
      return res.status(400).json({ success: false, message: 'Thông tin hoặc mã xác nhận không hợp lệ' });
    }

    let verifiedUserId = '';
    const check = await forgotPasswordOtpService.verifyForgotPasswordOtp({
      role,
      contactType: isEmail ? 'email' : 'sms',
      contactValue: isEmail ? rawContact.toLowerCase() : canonicalPhone,
      code: rawOtp,
    });
    if (check.ok) {
      verifiedUserId = check.userId;
    } else if (!isEmail) {
      // Backward compat cho OTP 120s do Admin tao bang /admin/generate-otp
      const key = `${canonicalPhone}:${role}`;
      const record = otpStore.get(key);
      if (record && Date.now() <= record.expiresAt) {
        const a = Buffer.from(String(record.otp || ''), 'utf8');
        const b = Buffer.from(rawOtp, 'utf8');
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          otpStore.delete(key);
          verifiedUserId = String(record.userId);
        }
      } else if (record) {
        otpStore.delete(key);
      }
    }

    if (!verifiedUserId) {
      return res.status(check.status || 400).json({
        success: false,
        message: check.message || 'Mã xác nhận không đúng hoặc đã hết hạn. Vui lòng yêu cầu lại.',
      });
    }

    let user = null;
    if (role === 'teacher') {
      user = await Teacher.findById(verifiedUserId).select('+password +refreshToken +mfaSecret');
    } else {
      user = await Student.findById(verifiedUserId).select('+password +knownDevices');
    }
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });
    }
    const userRole = role === 'teacher' ? user.role : 'student';
    if (!['student', 'teacher'].includes(userRole) || userRole !== role) {
      return res.status(403).json({ success: false, message: 'Tài khoản không hỗ trợ luồng khôi phục này' });
    }

    const sStatus = String(user.status || '').toLowerCase();
    if (userRole === 'student' && isStudentAccountLocked(user)) {
      return res.status(403).json(buildStudentLockedResponse(user));
    }
    if (
      (userRole === 'teacher' && (user.isLocked || ['inactive', 'suspended'].includes(sStatus)))
      || (userRole === 'student' && ['inactive', 'suspended'].includes(sStatus))
    ) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản không thể đăng nhập. Vui lòng liên hệ quản trị.',
      });
    }
    if (userRole === 'student' && user.freePortal !== true && !studentHasLearningAccess(user)) {
      return res.status(403).json({
        success: false,
        code: 'NEEDS_RE_ENROLL',
        redirect: '/dangkykhoahoc',
        phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
        message: 'Bạn không còn khóa học đang học (đã hủy/hoàn phí). Vui lòng đăng ký và thanh toán khóa mới để đăng nhập lại.',
      });
    }

    const isMobileClient = clientType === 'mobile' || ['android', 'ios'].includes(String(platform || '').toLowerCase());
    if (isMobileClient && !isMobileMultiSessionAuthEnabled()) {
      return res.status(404).json({
        success: false,
        code: 'MOBILE_SESSION_AUTH_DISABLED',
        message: 'Đăng nhập mobile chưa được bật.',
      });
    }

    await revokePreviousMobileSessions({
      userId: user._id,
      role: userRole,
      io: req.app.get('io'),
    });

    const newTokenVersion = (user.tokenVersion || 0) + 1;
    user.tokenVersion = newTokenVersion;
    user.mustChangePassword = true;
    clearUserLoginFailures(user);
    const isFirstLoginSession = resolveFirstLoginSession(user);
    user.lastLogin = new Date();
    user.loginCount = Math.max(0, Number(user.loginCount) || 0) + 1;
    if (userRole === 'student') user.lastAccessAt = new Date();
    user.markModified('tokenVersion');

    if (isMobileClient) {
      const mobilePlatform = ['android', 'ios', 'web'].includes(String(platform || '').toLowerCase())
        ? String(platform).toLowerCase()
        : 'web';
      const mobileFp = String(deviceFingerprint || '').trim();
      const knownDeviceMobile = mobileFp
        ? trackStudentKnownDevice(user, userRole, mobileFp, req, mobilePlatform)
        : null;
      if (await enforceStudentDeviceLockIfNeeded(req, res, user, userRole, knownDeviceMobile)) return;

      user.refreshToken = undefined;
      await user.save({ validateModifiedOnly: true });
      fireStudentDeviceAlert(req, user, userRole, knownDeviceMobile);

      const sessionId = crypto.randomUUID();
      const refreshJti = crypto.randomUUID();
      const tokens = generateTokens({
        id: String(user._id),
        role: userRole,
        name: user.name,
        adminRole: null,
        permissions: [],
        branchId: null,
        branchCode: '',
        tokenVersion: newTokenVersion,
        sid: sessionId,
        jti: refreshJti,
        pwdReset: true,
      }, 'mobile');
      const refreshClaims = jwt.decode(tokens.refreshToken);
      if (!refreshClaims?.exp) throw new Error('Unable to determine refresh token expiry');

      const now = new Date();
      const sessionService = require('../services/mobileAuthSessionService');
      await sessionService.createSession({
        sessionId,
        userId: user._id,
        role: userRole,
        clientType: 'mobile',
        platform: mobilePlatform,
        deviceLabel: String(deviceLabel || '').trim().slice(0, 100),
        appVersion: String(appVersion || '').trim().slice(0, 50),
        userAgent: String(req.get('user-agent') || '').slice(0, 300),
        createdAt: now,
        lastUsedAt: now,
        absoluteExpiresAt: new Date(refreshClaims.exp * 1000),
        revokedAt: null,
        revocationReason: '',
        refreshFamilyId: crypto.randomUUID(),
        currentRefreshJtiHash: sessionService.hashRefreshJti(refreshJti),
      });
      await deviceSessionService.revokeOtherDeviceSessions({
        currentSessionId: sessionId,
        userId: String(user._id),
        scope: 'mine',
        actor: { id: String(user._id), role: userRole },
        io: req.app.get('io'),
        reason: 'session_replaced',
      });
      disconnectUserSockets(req.app.get('io'), user._id);

      return res.json({
        success: true,
        message: 'Xác thực thành công! Vui lòng đặt mật khẩu mới.',
        data: {
          user: {
            _id: user._id,
            name: user.name,
            role: userRole,
            phone: normalizeVNPhone(user.phone) || user.phone || '',
            email: user.email || '',
            status: user.status,
            course: user.course,
            remainingSessions: user.remainingSessions,
            isFirstLogin: !!user.isFirstLogin,
            isFirstLoginSession,
            loginCount: user.loginCount,
            mustChangePassword: true,
            showWelcomeCelebration:
              (userRole === 'student' || userRole === 'teacher')
              && user.welcomeCelebrationSeen === false,
            avatar: user.avatar || '',
            gender: user.gender || '',
            ...(userRole === 'teacher' ? {
              testScore: user.testScore,
              testStatus: user.testStatus,
              practicalStatus: user.practicalStatus,
              specialty: user.specialty,
              subjectIds: Array.isArray(user.subjectIds) ? user.subjectIds : [],
            } : {
              subscription: subscriptionStatusOf(user, new Date(), await getSubscriptionXpConfig()),
              ...freePortalFlags(user),
            }),
          },
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          sessionId,
        },
      });
    }

    const webFp = String(deviceFingerprint || '').trim();
    const knownDeviceWeb = webFp ? trackStudentKnownDevice(user, userRole, webFp, req) : null;
    if (await enforceStudentDeviceLockIfNeeded(req, res, user, userRole, knownDeviceWeb)) return;
    if (webFp) user.deviceFingerprint = webFp;

    const dsid = deviceSessionService.createDeviceSessionId();
    const { accessToken, refreshToken } = generateTokens({
      id: user._id,
      role: userRole,
      name: user.name,
      adminRole: null,
      permissions: [],
      branchId: null,
      branchCode: '',
      tokenVersion: newTokenVersion,
      dsid,
      pwdReset: true,
    }, 'public');

    user.refreshToken = refreshToken;
    await user.save({ validateModifiedOnly: true });
    await deviceSessionService.recordWebDeviceSession({
      sessionId: dsid,
      userId: String(user._id),
      userName: user.name,
      role: userRole,
      adminRole: '',
      req,
      fingerprint: webFp,
      loginChannel: 'forgot_password_otp',
    });
    await deviceSessionService.revokeOtherDeviceSessions({
      currentSessionId: dsid,
      userId: String(user._id),
      scope: 'mine',
      actor: { id: String(user._id), role: userRole },
      io: req.app.get('io'),
      reason: 'session_replaced',
    });
    disconnectUserSockets(req.app.get('io'), user._id);
    fireStudentDeviceAlert(req, user, userRole, knownDeviceWeb);

    return res.json({
      success: true,
      message: 'Xác thực thành công! Vui lòng đặt mật khẩu mới.',
      data: {
        user: {
          _id: user._id,
          name: user.name,
          role: userRole,
          phone: normalizeVNPhone(user.phone || user.zalo) || user.phone || user.zalo || '',
          email: user.email || '',
          status: user.status,
          course: user.course,
          remainingSessions: user.remainingSessions,
          isFirstLogin: !!user.isFirstLogin,
          isFirstLoginSession,
          loginCount: user.loginCount,
          mustChangePassword: true,
          showWelcomeCelebration:
            (userRole === 'student' || userRole === 'teacher')
            && user.welcomeCelebrationSeen === false,
          avatar: user.avatar || '',
          gender: user.gender || '',
          ...(userRole === 'teacher' ? {
            testScore: user.testScore,
            testStatus: user.testStatus,
            practicalStatus: user.practicalStatus,
            specialty: user.specialty,
            subjectIds: Array.isArray(user.subjectIds) ? user.subjectIds : [],
          } : {
            subscription: subscriptionStatusOf(user, new Date(), await getSubscriptionXpConfig()),
            ...freePortalFlags(user),
          }),
        },
        accessToken,
        refreshToken,
        deviceSessionId: dsid,
      },
    });
  } catch (error) {
    logger.error('[AUTH] forgot-password/verify error:', error);
    if (error.code === 'MOBILE_SESSION_REVOCATION_FAILED') return mobileSessionRevocationFailure(res);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── POST /api/auth/admin/generate-otp ───────────────────────────────────────
/**
 * @route   POST /api/auth/admin/generate-otp
 * @desc    Admin sinh OTP 120s cho học viên/giảng viên. Admin tự gửi qua Zalo.
 * @access  Admin only
 */
function hasAdminResetPermission(actor, targetRole) {
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  if (actor.role !== 'staff') return false;
  const perms = Array.isArray(actor.permissions) ? actor.permissions : [];
  const requiredPerm = targetRole === 'student' ? 'students' : 'teachers';
  return perms.includes(requiredPerm) || perms.includes('settings') || perms.includes('users');
}

function isProtectedAdminAccount(targetUser) {
  if (!targetUser) return false;
  return targetUser.role === 'admin'
    || targetUser.adminRole === 'SUPER_ADMIN'
    || targetUser.adminRole === 'HIGH_ADMIN';
}

function isRequesterSuperAdmin(actor) {
  return Boolean(actor && (actor.id === 'admin' || actor.adminRole === 'SUPER_ADMIN'));
}

router.post('/admin/generate-otp', authMiddleware, sensitiveFlowLimiter, policyShadowAuth('admin_generate_otp'), async (req, res) => {
  try {
    const { userId, userRole } = req.body;
    if (!hasAdminResetPermission(req.user, userRole)) {
      return res.status(403).json({ success: false, message: 'Không có quyền' });
    }
    if (!userId) return res.status(400).json({ success: false, message: 'Thiếu userId' });

    let user = null;
    if (userRole === 'teacher') {
      user = await Teacher.findById(userId).select('name phone zalo email role adminRole');
    } else {
      user = await Student.findById(userId).select('name phone zalo email role');
    }
    if (!user) return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });
    if (isProtectedAdminAccount(user) && !isRequesterSuperAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Chỉ Super Admin mới có quyền thao tác tài khoản quản trị' });
    }

    const phone = normalizeVNPhone(user.phone);
    if (!phone) return res.status(400).json({ success: false, message: 'Người dùng chưa có số điện thoại' });

    // Tạo OTP 6 số, hiệu lực 120 giây
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const key = `${phone}:${userRole || 'student'}`;
    otpStore.set(key, {
      otp, expiresAt: Date.now() + 120000,
      userId: user._id.toString(), userName: user.name, role: userRole || 'student'
    });
    setTimeout(() => otpStore.delete(key), 125000);

    // Gửi OTP qua queue (Zalo OA / email) - không trả mã về client
    const job = await enqueueOtp({
      phone: (user.zalo || phone).trim(),
      email: user.email || undefined,
      otp,
      userName: user.name,
    }).catch((err) => {
      logger.warn('[AUTH] enqueueOtp:', err.message);
      return null;
    });

    logger.info(
      { userId: String(user._id), phone: maskPhone(phone), jobId: job?.id || null },
      '[ADMIN OTP] OTP queued',
    );

    // Không trả OTP plaintext trong JSON (tránh XSS / proxy log / session bị đánh cắp)
    return res.json({
      success: true,
      data: {
        phone,
        zalo: user.zalo || phone,
        name: user.name,
        expiresIn: 120,
        queued: Boolean(job),
        queueMode: job?.mode,
        delivery: job ? 'queued' : 'manual_channel_required',
        message: job
          ? 'OTP đã được đưa vào hàng đợi gửi (Zalo/email). Không hiển thị mã trên giao diện.'
          : 'OTP đã tạo. Hệ thống chưa gửi được qua kênh tự động - yêu cầu người dùng dùng Quên mật khẩu sau khi Admin kích hoạt gửi tay ngoài hệ thống, hoặc thử lại.',
      },
    });
  } catch (error) {
    logger.error('[AUTH] admin/generate-otp error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});


// ─── POST /api/auth/reset-password-request (backward compat - DISABLED FOR SECURITY) ─────────────────
router.post('/reset-password-request', sensitiveFlowLimiter, policyShadowAuth('reset_password_request'), async (req, res) => {
  return res.status(410).json({ success: false, message: 'Phương thức này đã bị gỡ bỏ vì lý do bảo mật. Vui lòng dùng luồng Quên mật khẩu chính thức.' });
});


// ─── POST /api/auth/admin/reset-password ─────────────────────────────────────
/**
 * @route   POST /api/auth/admin/reset-password
 * @desc    Admin cấp lại mật khẩu cho giảng viên/học viên
 * @access  Admin only
 */
router.post('/admin/reset-password', authMiddleware, sensitiveFlowLimiter, policyShadowAuth('admin_reset_password'), async (req, res) => {
  try {
    const { userId, userRole, newPassword } = req.body;
    if (!hasAdminResetPermission(req.user, userRole)) {
      return res.status(403).json({ success: false, message: 'Không có quyền thực hiện' });
    }

    if (!userId || !newPassword) {
      return res.status(400).json({ success: false, message: 'Thiếu userId hoặc mật khẩu mới' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Mật khẩu mới phải ít nhất 6 ký tự' });
    }

    const Model = userRole === 'student' ? Student : Teacher;
    const user = await Model.findById(userId);

    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });
    }
    if (isProtectedAdminAccount(user) && !isRequesterSuperAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Chỉ Super Admin mới có quyền cấp lại mật khẩu tài khoản quản trị' });
    }

    user.password = newPassword;
    user.isFirstLogin = false;
    // Vô hiệu phiên đăng nhập cũ
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.refreshToken = undefined;
    await user.save({ validateModifiedOnly: true });
    try {
      await revokeMobileSessionsForUser({
        userId,
        role: userRole === 'student' ? 'student' : user.role || 'teacher',
        reason: 'admin_password_reset',
        io: req.app.get('io'),
      });
    } catch (revokeError) {
      logger.error('[AUTH] Password reset but mobile session revocation failed:', revokeError);
      return res.status(503).json({
        success: false,
        code: 'MOBILE_SESSION_REVOCATION_FAILED',
        message: 'Mật khẩu đã được cấp lại nhưng chưa thể thu hồi toàn bộ phiên mobile.',
      });
    }

    return res.json({
      success: true,
      message: `Đã cấp lại mật khẩu cho ${user.name}`,
      data: { name: user.name, phone: user.phone }
    });

  } catch (error) {
    logger.error('[AUTH] Admin reset password error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── PUT /api/auth/admin/profile ─────────────────────────────────────────────
/**
 * @route   PUT /api/auth/admin/profile
 * @desc    Admin đổi tên hiển thị và/hoặc mật khẩu
 * @access  Admin only
 */
router.put('/admin/profile', authMiddleware, policyShadowAuth('admin_profile'), async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'staff') {
      return res.status(403).json({ success: false, message: 'Chỉ Admin/Nhân viên mới được thay đổi' });
    }

    const { name, oldPassword, newPassword } = req.body;
    const userId = req.user.id;

    // Hardcoded admin - lưu vào SystemSettings
    if (userId === 'admin') {
      let sysSettings = await SystemSettings.findOne({ _key: 'main' });
      if (!sysSettings) sysSettings = new SystemSettings({ _key: 'main' });

      let changed = false;

      // Đổi tên - đồng bộ cả SystemSettings và Teacher collection
      if (name && name.trim()) {
        const newName = name.trim();
        sysSettings.adminName = newName;
        changed = true;
        await Teacher.updateMany(
          { $or: [{ adminRole: 'SUPER_ADMIN' }, { role: 'admin', adminRole: { $nin: ['STAFF', 'HIGH_ADMIN', 'SUPPORT'] } }] },
          { $set: { name: newName } }
        );
      }

      // Đổi mật khẩu
      if (newPassword) {
        if (!oldPassword) {
          return res.status(400).json({ success: false, message: 'Vui lòng nhập mật khẩu hiện tại' });
        }
        if (newPassword.length < 6) {
          return res.status(400).json({ success: false, message: 'Mật khẩu mới phải ít nhất 6 ký tự' });
        }

        // Xác thực mật khẩu cũ
        const oldPwMatch = await verifyAdminPassword(oldPassword, sysSettings);

        if (!oldPwMatch) {
          return res.status(401).json({ success: false, message: 'Mật khẩu hiện tại không đúng' });
        }

        // Hash và lưu mật khẩu mới
        const salt = await bcrypt.genSalt(10);
        sysSettings.adminPasswordHash = await bcrypt.hash(newPassword, salt);
        changed = true;
      }

      if (!changed) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập thông tin cần thay đổi' });
      }

      sysSettings.markModified('adminPasswordHash');
      sysSettings.markModified('adminName');
      await sysSettings.save();
      await invalidateSettingsCache();

      return res.json({
        success: true,
        message: 'Cập nhật thông tin Admin thành công!',
        data: { name: sysSettings.adminName || 'Admin' }
      });
    }

    const user = await Teacher.findById(userId).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });
    }

    // Đổi tên - nếu là Super Admin thì đồng bộ cả SystemSettings
    if (name && name.trim()) {
      const newName = name.trim();
      user.name = newName;
      if (user.adminRole === 'SUPER_ADMIN') {
        await SystemSettings.findOneAndUpdate({ _key: 'main' }, { $set: { adminName: newName } }, { upsert: true });
        await invalidateSettingsCache();
      }
    }

    // Đổi mật khẩu (yêu cầu mật khẩu cũ)
    if (newPassword) {
      if (!oldPassword) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập mật khẩu hiện tại' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'Mật khẩu mới phải ít nhất 6 ký tự' });
      }
      const isMatch = await user.comparePassword(oldPassword);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Mật khẩu hiện tại không đúng' });
      }
      user.password = newPassword;
    }

    await user.save({ validateModifiedOnly: true });

    return res.json({
      success: true,
      message: 'Cập nhật thông tin thành công',
      data: { name: user.name }
    });

  } catch (error) {
    logger.error('[AUTH] Admin profile update error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ─── Cổng miễn phí (luyện tập hằng ngày) ─────────────────────────────────────
const FREE_PORTAL_OAUTH_STATE = 'free_portal_oauth_state';

router.post('/register-free', sensitiveFlowLimiter, policyShadowAuth('register_free'), async (req, res) => {
  try {
    const { name, age, phone, password, email } = req.body || {};
    const displayName = String(name || '').trim();
    const parsedAge = freePortalSocial.parseAge(age);
    const rawPhone = String(phone || '').trim();
    const canonicalPhone = rawPhone ? normalizeVNPhone(rawPhone) : '';
    const rawEmail = String(email || '').trim().toLowerCase();
    if (displayName.length < 2) {
      return res.status(400).json({ success: false, message: 'Hãy nhập họ tên' });
    }
    if (!parsedAge) {
      return res.status(400).json({ success: false, message: 'Tuổi từ 10 đến 80' });
    }
    if (!rawPhone && !rawEmail) {
      return res.status(400).json({ success: false, message: 'Hãy nhập số điện thoại hoặc email' });
    }
    if (rawPhone && !canonicalPhone) {
      return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ success: false, message: 'Mật khẩu cần ít nhất 6 ký tự' });
    }
    if (rawEmail && !LOGIN_EMAIL_RE.test(rawEmail)) {
      return res.status(400).json({ success: false, message: 'Địa chỉ email không hợp lệ' });
    }
    if (canonicalPhone) {
      const existing = await Student.findOne({ $or: [{ phone: canonicalPhone }, { zalo: canonicalPhone }], deletedAt: null });
      if (existing) {
        if (existing.freePortal === true) {
          return res.status(409).json({
            success: false,
            code: 'ACCOUNT_ALREADY_EXISTS',
            suggestLogin: true,
            message: 'Số điện thoại đã có tài khoản miễn phí. Hãy đăng nhập.',
          });
        }
        return res.status(409).json({
          success: false,
          code: 'ACCOUNT_ALREADY_EXISTS',
          suggestLogin: true,
          message: 'Số này đã thuộc học viên trung tâm. Hãy đăng nhập ở trang trung tâm.',
        });
      }
    }
    if (rawEmail) {
      const existingByEmail = await Student.findOne({ email: rawEmail, deletedAt: null });
      if (existingByEmail) {
        if (existingByEmail.freePortal === true) {
          return res.status(409).json({
            success: false,
            code: 'ACCOUNT_ALREADY_EXISTS',
            suggestLogin: true,
            message: 'Email đã có tài khoản miễn phí. Hãy đăng nhập.',
          });
        }
        return res.status(409).json({
          success: false,
          code: 'ACCOUNT_ALREADY_EXISTS',
          suggestLogin: true,
          message: 'Email này đã thuộc học viên trung tâm. Hãy đăng nhập.',
        });
      }
    }
    try {
      const { assertUniqueContact } = require('../utils/uniqueContact');
      await assertUniqueContact({
        ...(canonicalPhone ? { phone: canonicalPhone } : {}),
        ...(rawEmail ? { email: rawEmail } : {}),
      });
    } catch (dupErr) {
      if (dupErr.status === 409) {
        return res.status(409).json({
          success: false,
          code: 'ACCOUNT_ALREADY_EXISTS',
          suggestLogin: true,
          message: dupErr.message,
        });
      }
      throw dupErr;
    }
    await Student.create({
      name: displayName,
      ...(canonicalPhone ? { phone: canonicalPhone, zalo: canonicalPhone } : {}),
      ...(rawEmail ? { email: rawEmail } : {}),
      age: parsedAge,
      password,
      course: FREE_COURSE_NAME,
      price: 0,
      paid: true,
      paidAmount: 0,
      status: 'Đang học',
      learningMode: 'ONLINE',
      accountType: 'dewskill',
      freePortal: true,
      freeUnlocked: false,
      enrollments: [{
        courseName: FREE_COURSE_NAME,
        price: 0,
        paid: true,
        status: 'active',
        learningAccess: true,
        isPrimary: true,
        totalSessions: 0,
        remainingSessions: 0,
      }],
    });
    return res.status(201).json({ success: true, message: 'Tạo tài khoản thành công. Hãy đăng nhập.' });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'Số điện thoại đã tồn tại' });
    }
    logger.error('[AUTH] register-free error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

// ─── Cổng OTP Gmail / SMS đăng ký miễn phí ────────────────────────────────────
router.post('/free-portal/send-otp', sensitiveFlowLimiter, policyShadowAuth('register_free'), async (req, res) => {
  try {
    const { name, age, identifier, email, phone, password } = req.body || {};
    const result = await freePortalOtp.sendRegisterOtp({ name, age, identifier, email, phone, password });
    return res.json(result);
  } catch (err) {
    logger.error('[AUTH] free-portal send-otp error:', err);
    return res.status(err.status || 500).json({
      success: false,
      ...(err.code ? { code: err.code } : {}),
      ...(err.status === 409 ? { suggestLogin: true } : {}),
      message: err.message || 'Lỗi server',
    });
  }
});

router.post('/free-portal/resend-otp', sensitiveFlowLimiter, policyShadowAuth('register_free'), async (req, res) => {
  try {
    const { identifier, email, phone } = req.body || {};
    const result = await freePortalOtp.resendRegisterOtp({ identifier, email, phone });
    return res.json(result);
  } catch (err) {
    logger.error('[AUTH] free-portal resend-otp error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

router.post('/free-portal/verify-otp', sensitiveFlowLimiter, policyShadowAuth('register_free'), async (req, res) => {
  try {
    const { identifier, email, phone, otp, deviceFingerprint } = req.body || {};
    const result = await freePortalOtp.verifyOtpAndRegister({ identifier, email, phone, otp, deviceFingerprint });
    return res.json(result);
  } catch (err) {
    logger.error('[AUTH] free-portal verify-otp error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

router.get('/free-portal/social/status', (req, res) => {
  res.json({ success: true, data: freePortalSocial.socialStatus() });
});

router.post('/free-portal/social/exchange', loginLimiter, policyShadowAuth('login_public'), async (req, res) => {
  try {
    const { ticket, deviceFingerprint } = req.body || {};
    if (!ticket) return res.status(400).json({ success: false, message: 'Thiếu phiên mạng xã hội' });
    const result = await freePortalSocial.exchangeTicket(String(ticket), deviceFingerprint, req);
    if (result.needsProfile) {
      return res.json({
        success: true,
        needsProfile: true,
        ticket: result.ticket,
        name: result.name,
        email: result.email,
        provider: result.provider,
      });
    }
    return res.json({ success: true, needsProfile: false, data: result.session });
  } catch (err) {
    logger.error('[AUTH] free-portal social exchange:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

router.post('/free-portal/social/complete', sensitiveFlowLimiter, policyShadowAuth('register_free'), async (req, res) => {
  try {
    const { ticket, name, age, phone, email, deviceFingerprint } = req.body || {};
    if (!ticket) return res.status(400).json({ success: false, message: 'Thiếu phiên mạng xã hội' });
    const session = await freePortalSocial.completeProfile({
      token: String(ticket),
      name,
      age,
      phone,
      email,
      fingerprint: deviceFingerprint,
      req,
    });
    return res.json({ success: true, data: session });
  } catch (err) {
    logger.error('[AUTH] free-portal social complete:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Lỗi server' });
  }
});

router.get('/free-portal/:provider', (req, res) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    if (!['google', 'facebook'].includes(provider)) {
      return res.status(404).json({ success: false, message: 'Provider không hỗ trợ' });
    }
    const state = crypto.randomBytes(16).toString('hex');
    const secure = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    res.cookie(FREE_PORTAL_OAUTH_STATE, state, { httpOnly: true, sameSite: 'lax', maxAge: 600000, secure });
    return res.redirect(freePortalSocial.authUrl(provider, req, state));
  } catch (err) {
    logger.error('[AUTH] free-portal oauth start:', err);
    return res.redirect(freePortalSocial.frontUrl({ socialError: err.message || 'Không mở được đăng nhập mạng xã hội' }));
  }
});

router.get('/free-portal/:provider/callback', async (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  try {
    if (!['google', 'facebook'].includes(provider)) {
      return res.redirect(freePortalSocial.frontUrl({ socialError: 'Provider không hỗ trợ' }));
    }
    const { code, state, error: oauthError } = req.query || {};
    if (oauthError) {
      return res.redirect(freePortalSocial.frontUrl({ socialError: String(oauthError) }));
    }
    const saved = req.cookies?.[FREE_PORTAL_OAUTH_STATE];
    res.clearCookie(FREE_PORTAL_OAUTH_STATE);
    if (!state || !saved || state !== saved) {
      return res.redirect(freePortalSocial.frontUrl({ socialError: 'Phiên OAuth không hợp lệ' }));
    }
    if (!code) {
      return res.redirect(freePortalSocial.frontUrl({ socialError: 'Thiếu mã xác nhận' }));
    }
    const profile = await freePortalSocial.fetchProfile(provider, req, String(code));
    const ticket = freePortalSocial.ticketFor(profile);
    return res.redirect(freePortalSocial.frontUrl({ socialTicket: ticket }));
  } catch (err) {
    logger.error('[AUTH] free-portal oauth callback:', err);
    return res.redirect(freePortalSocial.frontUrl({ socialError: err.message || 'Đăng nhập mạng xã hội thất bại' }));
  }
});

module.exports = router;
module.exports._test = {
  lookupUserByPhone,
  lookupUserByEmail,
  findPhoneMatches,
  normalizeVNPhone,
  socialOAuthDisabled,
  trackStudentKnownDevice,
  enforceStudentDeviceLockIfNeeded,
  canViewAllDeviceSessions,
  canManageAllDeviceSessions,
};
