/**
 * Service quản lý gửi và xác minh mã OTP (Gmail hoặc SMS điện thoại) cho đăng ký tài khoản GiaSuTinHoc24h / Mobile App.
 * Giúp xác thực người dùng thật và ngăn spam tài khoản.
 */
const crypto = require('crypto');
const Student = require('../models/Student');
const { FREE_COURSE_NAME } = require('./freePortal');
const { issueSession } = require('./freePortalSocial');
const { sendEmail, isEmailConfigured } = require('./messaging/email');
const { getBrandMeta, buildOtpEmailPayload } = require('./messaging/otpEmailTemplate');
const { sendSms, isSmsConfigured } = require('./messaging/sms');
const { normalizeVNPhone } = require('../utils/phoneIdentity');
const { assertUniqueContact } = require('../utils/uniqueContact');
const logger = require('../config/logger');

const EMAIL_RE = /^[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;

// Bộ nhớ tạm lưu trữ phiên OTP chờ kích hoạt (Key: canonicalEmail hoặc canonicalPhone)
const pendingRegistrations = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, data] of pendingRegistrations.entries()) {
    if (data.expiresAt < now) {
      pendingRegistrations.delete(key);
    }
  }
}, 120000).unref();

function buildRegisterOtpEmailPayload({ name, otp }) {
  const meta = getBrandMeta('dewskill');
  return buildOtpEmailPayload({
    brand: 'dewskill',
    recipientName: name || 'bạn',
    introHtml: `Mã OTP xác thực đăng ký tài khoản <strong style="color:${meta.brandHighlight};">GiaSuTinHoc24h</strong> của bạn là:`,
    otp,
    expiryMinutes: 5,
    securityNotice: 'Vui lòng không chia sẻ mã OTP này với bất kỳ ai để đảm bảo an toàn tài khoản của bạn.',
    subject: `${meta.subjectPrefix} Mã xác thực đăng ký tài khoản: ${otp}`,
    text: `${meta.subjectPrefix} Xin chao ${name}, ma xac thuc dang ky cua ban la: ${otp}. Hieu luc 5 phut.`,
  });
}

function resolveContactInput({ identifier, email, phone }) {
  const rawIdentifier = String(identifier || '').trim();
  const rawEmail = String(email || '').trim().toLowerCase();
  const rawPhone = String(phone || '').trim();

  if (rawIdentifier) {
    if (EMAIL_RE.test(rawIdentifier.toLowerCase())) {
      const cleanEmail = rawIdentifier.toLowerCase();
      const extraPhone = rawPhone ? normalizeVNPhone(rawPhone) : '';
      return { contactType: 'email', key: cleanEmail, email: cleanEmail, phone: extraPhone };
    }
    const cleanPhone = normalizeVNPhone(rawIdentifier);
    if (cleanPhone) {
      const extraEmail = rawEmail && EMAIL_RE.test(rawEmail) ? rawEmail : '';
      return { contactType: 'sms', key: cleanPhone, email: extraEmail, phone: cleanPhone };
    }
    return null;
  }

  if (rawEmail && EMAIL_RE.test(rawEmail)) {
    const extraPhone = rawPhone ? normalizeVNPhone(rawPhone) : '';
    if (rawPhone && !extraPhone) return null;
    return { contactType: 'email', key: rawEmail, email: rawEmail, phone: extraPhone };
  }

  if (rawPhone) {
    const cleanPhone = normalizeVNPhone(rawPhone);
    if (!cleanPhone) return null;
    return { contactType: 'sms', key: cleanPhone, email: '', phone: cleanPhone };
  }

  return null;
}

function parseAgeOptional(age) {
  if (age === undefined || age === null || String(age).trim() === '') return 18;
  const n = Number.parseInt(String(age).trim(), 10);
  if (!Number.isFinite(n) || n < 10 || n > 80) return null;
  return n;
}

async function dispatchRegistrationOtp({ contactType, email, phone, name, otp }) {
  const emailPayload = buildRegisterOtpEmailPayload({ name, otp });
  if (contactType === 'email') {
    const configured = isEmailConfigured();
    let sent = false;
    if (configured) {
      const res = await sendEmail({
        to: email,
        ...emailPayload,
      });
      sent = Boolean(res?.ok);
      if (!sent) {
        logger.warn({ email, err: res?.error || res?.reason }, '[Register OTP] Gửi email thất bại');
      }
    } else if (process.env.NODE_ENV !== 'production') {
      logger.info(`[Register OTP] (Dev - Chưa cấu hình SMTP) Mã OTP của ${email}: ${otp}`);
    }
    return { channel: 'email', channelConfigured: configured, delivered: sent };
  }

  const configured = isSmsConfigured();
  let sent = false;
  if (configured) {
    const res = await sendSms({
      phone,
      code: otp,
      message: `[GiaSuTinHoc24h] Ma xac thuc dang ky tai khoan cua ban la: ${otp} (hieu luc 5 phut).`,
    });
    sent = Boolean(res?.ok);
    if (!sent) {
      logger.warn({ err: res?.error || res?.reason }, '[Register OTP] Gửi SMS thất bại');
    }
  }
  if ((!configured || !sent) && email && EMAIL_RE.test(email) && isEmailConfigured()) {
    const emailRes = await sendEmail({
      to: email,
      ...emailPayload,
    });
    if (emailRes?.ok) {
      return { channel: 'email', channelConfigured: true, delivered: true, fallbackToLinkedEmail: true };
    }
    logger.warn({ email, err: emailRes?.error || emailRes?.reason }, '[Register OTP] Gửi email dự phòng thất bại');
  }
  if (!configured && process.env.NODE_ENV !== 'production') {
    logger.info(`[Register OTP] (Dev - Chưa cấu hình SMS) Mã OTP của ${phone}: ${otp}`);
  }
  return { channel: 'sms', channelConfigured: configured, delivered: sent, fallbackToLinkedEmail: false };
}

/**
 * Production không có devOtp: nếu mã không gửi được thì phải báo lỗi rõ ràng,
 * không để người dùng chờ một mã không bao giờ tới.
 */
function assertOtpDelivered({ contactType, delivery }) {
  if (delivery.delivered || process.env.NODE_ENV !== 'production') return;
  const err = new Error(contactType === 'email'
    ? 'Chưa gửi được mã tới Gmail này. Vui lòng thử lại sau ít phút hoặc đăng ký bằng số điện thoại.'
    : 'Chưa gửi được mã qua SMS. Vui lòng thử lại sau ít phút hoặc đăng ký bằng Gmail.');
  err.status = 503;
  err.code = 'OTP_DELIVERY_FAILED';
  throw err;
}

/**
 * Gửi hoặc tạo mã OTP xác thực đăng ký (hỗ trợ cả Gmail và Số điện thoại SMS).
 */
async function sendRegisterOtp({ name, age, identifier, email, phone, password }) {
  const displayName = String(name || '').trim();
  const parsedAge = parseAgeOptional(age);
  const resolved = resolveContactInput({ identifier, email, phone });

  if (displayName.length < 2) {
    const err = new Error('Hãy nhập họ và tên (ít nhất 2 ký tự)');
    err.status = 400;
    throw err;
  }
  if (!parsedAge) {
    const err = new Error('Tuổi hợp lệ từ 10 đến 80');
    err.status = 400;
    throw err;
  }
  if (!resolved) {
    const err = new Error('Vui lòng nhập số điện thoại hoặc Gmail hợp lệ');
    err.status = 400;
    throw err;
  }
  if (!password || String(password).length < 6) {
    const err = new Error('Mật khẩu cần ít nhất 6 ký tự');
    err.status = 400;
    throw err;
  }

  if (resolved.phone) {
    const existingPhone = await Student.findOne({ $or: [{ phone: resolved.phone }, { zalo: resolved.phone }], deletedAt: null });
    if (existingPhone) {
      const err = new Error(
        existingPhone.freePortal === true
          ? 'Số điện thoại này đã có tài khoản. Hãy đăng nhập.'
          : 'Số này thuộc học viên khóa học trung tâm. Hãy đăng nhập ở trang LMS.',
      );
      err.status = 409;
      err.code = 'ACCOUNT_ALREADY_EXISTS';
      throw err;
    }
  }

  if (resolved.email) {
    const existingEmail = await Student.findOne({ email: resolved.email, deletedAt: null });
    if (existingEmail) {
      const err = new Error('Địa chỉ Gmail này đã được sử dụng. Vui lòng đăng nhập.');
      err.status = 409;
      err.code = 'ACCOUNT_ALREADY_EXISTS';
      throw err;
    }
  }

  try {
    await assertUniqueContact({
      ...(resolved.phone ? { phone: resolved.phone } : {}),
      ...(resolved.email ? { email: resolved.email } : {}),
    });
  } catch (dupErr) {
    if (dupErr && dupErr.status === 409) {
      dupErr.code = 'ACCOUNT_ALREADY_EXISTS';
    }
    throw dupErr;
  }

  const current = pendingRegistrations.get(resolved.key);
  const now = Date.now();
  if (current && now - current.lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - current.lastSentAt)) / 1000);
    const err = new Error(`Vui lòng chờ ${waitSec} giây trước khi gửi lại mã.`);
    err.status = 429;
    throw err;
  }

  const otp = String(crypto.randomInt(100000, 1000000));

  pendingRegistrations.set(resolved.key, {
    key: resolved.key,
    contactType: resolved.contactType,
    name: displayName,
    age: parsedAge,
    email: resolved.email || '',
    phone: resolved.phone || '',
    password: String(password),
    otp,
    attempts: 0,
    createdAt: now,
    lastSentAt: now,
    expiresAt: now + OTP_TTL_MS,
  });

  const delivery = await dispatchRegistrationOtp({
    contactType: resolved.contactType,
    email: resolved.email,
    phone: resolved.phone,
    name: displayName,
    otp,
  });
  // Xóa phiên chờ để người dùng thử lại ngay, không bị giữ 45 giây vì một mã chưa từng được gửi.
  if (!delivery.delivered && process.env.NODE_ENV === 'production') pendingRegistrations.delete(resolved.key);
  assertOtpDelivered({ contactType: resolved.contactType, delivery });

  const targetLabel = resolved.contactType === 'email' ? resolved.email : resolved.phone;
  const devOtpField = process.env.NODE_ENV !== 'production' && !delivery.delivered ? { devOtp: otp } : {};

  return {
    success: true,
    identifier: targetLabel,
    email: resolved.email || '',
    phone: resolved.phone || '',
    channel: delivery.channel,
    channelConfigured: delivery.channelConfigured,
    emailSent: delivery.channel === 'email' && delivery.delivered,
    smsSent: delivery.channel === 'sms' && delivery.delivered,
    expiresIn: 300,
    resendAfterSec: 45,
    ...devOtpField,
    message: delivery.delivered
      ? `Mã xác thực 6 chữ số đã được gửi tới ${targetLabel}`
      : `Đã tạo mã xác thực cho ${targetLabel}`,
  };
}

/**
 * Gửi lại mã OTP cho phiên đăng ký đang chờ xác thực (Gmail hoặc SĐT).
 */
async function resendRegisterOtp({ identifier, email, phone }) {
  const resolved = resolveContactInput({ identifier, email, phone });
  const current = resolved ? pendingRegistrations.get(resolved.key) : null;
  if (!current) {
    const err = new Error('Phiên đăng ký đã hết hạn. Vui lòng nhập lại thông tin.');
    err.status = 400;
    throw err;
  }

  const now = Date.now();
  if (now - current.lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - current.lastSentAt)) / 1000);
    const err = new Error(`Vui lòng chờ ${waitSec} giây trước khi gửi lại mã.`);
    err.status = 429;
    throw err;
  }

  const newOtp = String(crypto.randomInt(100000, 1000000));
  current.otp = newOtp;
  current.attempts = 0;
  current.lastSentAt = now;
  current.expiresAt = now + OTP_TTL_MS;

  const delivery = await dispatchRegistrationOtp({
    contactType: current.contactType,
    email: current.email,
    phone: current.phone,
    name: current.name,
    otp: newOtp,
  });
  if (!delivery.delivered && process.env.NODE_ENV === 'production') current.lastSentAt = 0;
  assertOtpDelivered({ contactType: current.contactType, delivery });

  const devOtpField = process.env.NODE_ENV !== 'production' && !delivery.delivered ? { devOtp: newOtp } : {};
  return {
    success: true,
    identifier: current.key,
    email: current.email,
    phone: current.phone,
    channel: delivery.channel,
    channelConfigured: delivery.channelConfigured,
    emailSent: delivery.channel === 'email' && delivery.delivered,
    smsSent: delivery.channel === 'sms' && delivery.delivered,
    resendAfterSec: 45,
    ...devOtpField,
    message: `Đã gửi lại mã xác thực tới ${current.key}`,
  };
}

/**
 * Xác thực mã OTP (Gmail hoặc SĐT) và tạo tài khoản Student mới.
 * Tài khoản mới tạo tự kích hoạt hoàn chỉnh (isFirstLogin=false, mustChangePassword=false) để vào học ngay không cần đổi mật khẩu.
 */
async function verifyOtpAndRegister({ identifier, email, phone, otp, deviceFingerprint }) {
  const resolved = resolveContactInput({ identifier, email, phone });
  const code = String(otp || '').replace(/\D/g, '');

  if (!resolved || code.length !== 6) {
    const err = new Error('Vui lòng nhập đầy đủ SĐT/Gmail và mã xác thực 6 chữ số');
    err.status = 400;
    throw err;
  }

  const pending = pendingRegistrations.get(resolved.key);
  if (!pending) {
    const err = new Error('Mã xác thực đã hết hạn hoặc không tồn tại. Vui lòng gửi lại mã mới.');
    err.status = 400;
    throw err;
  }

  if (Date.now() > pending.expiresAt) {
    pendingRegistrations.delete(resolved.key);
    const err = new Error('Mã xác thực đã quá hạn 5 phút. Vui lòng yêu cầu mã mới.');
    err.status = 400;
    throw err;
  }

  if (pending.attempts >= 5) {
    pendingRegistrations.delete(resolved.key);
    const err = new Error('Bạn đã nhập sai mã quá 5 lần. Vui lòng yêu cầu mã mới.');
    err.status = 429;
    throw err;
  }

  const a = Buffer.from(String(pending.otp || ''), 'utf8');
  const b = Buffer.from(code, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    pending.attempts += 1;
    const remaining = 5 - pending.attempts;
    if (remaining <= 0) {
      pendingRegistrations.delete(resolved.key);
      const err = new Error('Bạn đã nhập sai mã quá 5 lần. Vui lòng yêu cầu mã mới.');
      err.status = 429;
      throw err;
    }
    const err = new Error(`Mã xác thực không chính xác. Bạn còn ${remaining} lần thử.`);
    err.status = 400;
    throw err;
  }

  const student = await Student.create({
    name: pending.name,
    ...(pending.phone ? { phone: pending.phone, zalo: pending.phone } : {}),
    ...(pending.email ? { email: pending.email } : {}),
    age: pending.age || 18,
    password: pending.password,
    course: FREE_COURSE_NAME,
    price: 0,
    paid: true,
    paidAmount: 0,
    status: 'Đang học',
    learningMode: 'ONLINE',
    accountType: 'dewskill',
    freePortal: true,
    freeUnlocked: false,
    isFirstLogin: false,
    mustChangePassword: false,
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

  pendingRegistrations.delete(resolved.key);

  const session = await issueSession(student, deviceFingerprint);

  return {
    success: true,
    message: 'Xác thực tài khoản thành công!',
    data: session,
  };
}

module.exports = {
  sendRegisterOtp,
  resendRegisterOtp,
  verifyOtpAndRegister,
  _pendingRegistrationsForTest: pendingRegistrations,
};
