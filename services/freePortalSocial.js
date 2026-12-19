'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Student = require('../models/Student');
const { FREE_COURSE_NAME, freePortalFlags } = require('./freePortal');
const { normalizeVNPhone } = require('../utils/phoneIdentity');
const { assertUniqueContact } = require('../utils/uniqueContact');
const deviceSessionService = require('./deviceSessionService');
const { revokeMobileSessionsForUser } = require('./mobileAuthSessionSecurity');
const socketHub = require('../config/socketHub');
const { resolveFirstLoginSession } = require('../utils/firstLoginSession');

const PROVIDERS = {
  google: 'googleId',
  facebook: 'facebookId',
};

function profileReady(student) {
  const age = Number(student?.age);
  const phone = normalizeVNPhone(student?.phone);
  return Number.isInteger(age) && age >= 10 && age <= 80 && Boolean(phone);
}

function parseAge(value) {
  const age = Number(value);
  if (!Number.isInteger(age) || age < 10 || age > 80) return null;
  return age;
}

function clientOrigin() {
  return String(process.env.CLIENT_URL || process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
}

function apiOrigin(req) {
  if (process.env.OAUTH_PUBLIC_ORIGIN) {
    return String(process.env.OAUTH_PUBLIC_ORIGIN).replace(/\/$/, '');
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  let host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  host = host.replace(/^\[::1\]/, '127.0.0.1').replace(/^::1/, '127.0.0.1');
  return `${proto}://${host}`;
}

function getCredentials(provider) {
  let id = '';
  let secret = '';
  if (provider === 'google') {
    id = String(process.env.GOOGLE_CLIENT_ID || '').trim();
    secret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
  } else if (provider === 'facebook') {
    id = String(process.env.FACEBOOK_APP_ID || '').trim();
    secret = String(process.env.FACEBOOK_APP_SECRET || '').trim();
  }
  if (!id || !secret) {
    try {
      const secPath = path.join(__dirname, '../landingpage-dewskill/data/admin-security.json');
      if (fs.existsSync(secPath)) {
        const sec = JSON.parse(fs.readFileSync(secPath, 'utf8'));
        if (provider === 'google') {
          id = id || String(sec.googleClientId || '').trim();
          secret = secret || String(sec.googleClientSecret || '').trim();
        } else if (provider === 'facebook') {
          id = id || String(sec.facebookAppId || '').trim();
          secret = secret || String(sec.facebookAppSecret || '').trim();
        }
      }
      const sitePath = path.join(__dirname, '../landingpage-dewskill/data/site.json');
      if (fs.existsSync(sitePath)) {
        const site = JSON.parse(fs.readFileSync(sitePath, 'utf8'));
        if (provider === 'google') {
          id = id || String(site.googleClientId || '').trim();
          secret = secret || String(site.googleClientSecret || '').trim();
        } else if (provider === 'facebook') {
          id = id || String(site.facebookAppId || '').trim();
          secret = secret || String(site.facebookAppSecret || '').trim();
        }
      }
    } catch {
      // ignore
    }
  }
  return { id, secret };
}

function providerSetup(provider, req) {
  const redirectUri = `${apiOrigin(req)}/api/auth/free-portal/${provider}/callback`;
  const creds = getCredentials(provider);
  if (!creds.id || !creds.secret) return null;
  return { id: creds.id, secret: creds.secret, redirectUri };
}

function socialStatus() {
  const g = getCredentials('google');
  const f = getCredentials('facebook');
  return {
    google: Boolean(g.id && g.secret),
    facebook: Boolean(f.id && f.secret),
  };
}

function signTicket(payload) {
  return jwt.sign(
    { ...payload, purpose: 'free-portal-social' },
    process.env.JWT_SECRET,
    { expiresIn: '20m' },
  );
}

function readTicket(token) {
  const data = jwt.verify(token, process.env.JWT_SECRET);
  if (data?.purpose !== 'free-portal-social') {
    const error = new Error('Phiên mạng xã hội không hợp lệ');
    error.status = 401;
    throw error;
  }
  if (!PROVIDERS[data.provider] || !data.providerId) {
    const error = new Error('Phiên mạng xã hội không hợp lệ');
    error.status = 401;
    throw error;
  }
  return data;
}

function frontUrl(query) {
  const url = new URL('/DANGNHAPMIENPHI', clientOrigin());
  Object.entries(query).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, String(value));
  });
  return url.toString();
}

function authUrl(provider, req, state) {
  const setup = providerSetup(provider, req);
  if (!setup) {
    const error = new Error(provider === 'google'
      ? 'Chưa cấu hình đăng nhập Google'
      : 'Chưa cấu hình đăng nhập Facebook');
    error.status = 503;
    throw error;
  }
  if (provider === 'google') {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', setup.id);
    url.searchParams.set('redirect_uri', setup.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }
  const url = new URL('https://www.facebook.com/v21.0/dialog/oauth');
  url.searchParams.set('client_id', setup.id);
  url.searchParams.set('redirect_uri', setup.redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('scope', 'email,public_profile');
  return url.toString();
}

async function fetchProfile(provider, req, code) {
  const setup = providerSetup(provider, req);
  if (!setup) {
    const error = new Error('Chưa cấu hình đăng nhập mạng xã hội');
    error.status = 503;
    throw error;
  }
  if (provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: setup.id,
        client_secret: setup.secret,
        redirect_uri: setup.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const token = await tokenRes.json();
    if (!tokenRes.ok || !token.access_token) {
      const error = new Error('Google chưa xác nhận tài khoản');
      error.status = 401;
      throw error;
    }
    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const info = await infoRes.json();
    if (!infoRes.ok || !info.sub) {
      const error = new Error('Không lấy được hồ sơ Google');
      error.status = 401;
      throw error;
    }
    return {
      provider,
      providerId: String(info.sub),
      name: String(info.name || '').trim(),
      email: String(info.email || '').trim().toLowerCase(),
      avatar: String(info.picture || ''),
    };
  }
  const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
  tokenUrl.searchParams.set('client_id', setup.id);
  tokenUrl.searchParams.set('client_secret', setup.secret);
  tokenUrl.searchParams.set('redirect_uri', setup.redirectUri);
  tokenUrl.searchParams.set('code', code);
  const tokenRes = await fetch(tokenUrl);
  const token = await tokenRes.json();
  if (!tokenRes.ok || !token.access_token) {
    const error = new Error('Facebook chưa xác nhận tài khoản');
    error.status = 401;
    throw error;
  }
  const infoUrl = new URL('https://graph.facebook.com/me');
  infoUrl.searchParams.set('fields', 'id,name,email,picture');
  infoUrl.searchParams.set('access_token', token.access_token);
  const infoRes = await fetch(infoUrl);
  const info = await infoRes.json();
  if (!infoRes.ok || !info.id) {
    const error = new Error('Không lấy được hồ sơ Facebook');
    error.status = 401;
    throw error;
  }
  return {
    provider,
    providerId: String(info.id),
    name: String(info.name || '').trim(),
    email: String(info.email || '').trim().toLowerCase(),
    avatar: String(info.picture?.data?.url || ''),
  };
}

async function issueSession(student, fingerprint, req = null) {
  const fresh = await Student.findById(student._id);
  if (!fresh) {
    const error = new Error('Không thấy tài khoản');
    error.status = 404;
    throw error;
  }
  const io = req?.app?.get?.('io') || socketHub.getIo();
  const tokenVersion = (fresh.tokenVersion || 0) + 1;
  const dsid = deviceSessionService.createDeviceSessionId();
  const payload = {
    id: fresh._id,
    role: 'student',
    name: fresh.name,
    adminRole: null,
    permissions: [],
    branchId: null,
    branchCode: '',
    tokenVersion,
    dsid,
    aud: 'public',
  };
  const accessToken = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  });
  const isFirstLoginSession = resolveFirstLoginSession(fresh);
  fresh.tokenVersion = tokenVersion;
  fresh.refreshToken = refreshToken;
  fresh.lastLogin = new Date();
  fresh.lastAccessAt = new Date();
  fresh.loginCount = Math.max(0, Number(fresh.loginCount) || 0) + 1;
  fresh.loginAttempts = 0;
  fresh.loginLockUntil = null;
  if (fingerprint) fresh.deviceFingerprint = String(fingerprint).slice(0, 200);
  fresh.markModified('tokenVersion');
  await fresh.save({ validateModifiedOnly: true });

  await deviceSessionService.recordWebDeviceSession({
    sessionId: dsid,
    userId: String(fresh._id),
    userName: fresh.name,
    role: 'student',
    adminRole: '',
    req,
    fingerprint: fingerprint ? String(fingerprint).slice(0, 200) : '',
    loginChannel: 'free_portal',
  });
  await revokeMobileSessionsForUser({
    userId: fresh._id,
    role: 'student',
    reason: 'session_replaced',
    io,
  }).catch(() => {});
  await deviceSessionService.revokeOtherDeviceSessions({
    currentSessionId: dsid,
    userId: String(fresh._id),
    scope: 'mine',
    actor: { id: String(fresh._id), role: 'student' },
    io,
    reason: 'session_replaced',
  }).catch(() => {});
  if (io) {
    try {
      const userRoom = io.in(String(fresh._id));
      userRoom.emit('auth:session-replaced', {});
      userRoom.disconnectSockets(true);
    } catch { /* ignore */ }
  }

  return {
    accessToken,
    refreshToken,
    deviceSessionId: dsid,
    user: {
      _id: fresh._id,
      id: fresh._id,
      name: fresh.name,
      role: 'student',
      phone: normalizeVNPhone(fresh.phone) || fresh.phone || '',
      status: fresh.status,
      course: fresh.course,
      avatar: fresh.avatar || '',
      gender: fresh.gender || '',
      isFirstLogin: Boolean(fresh.isFirstLogin),
      isFirstLoginSession,
      loginCount: fresh.loginCount,
      mustChangePassword: Boolean(fresh.mustChangePassword),
      showWelcomeCelebration: fresh.welcomeCelebrationSeen === false,
      ...freePortalFlags(fresh),
    },
  };
}

async function findByProvider(profile) {
  const field = PROVIDERS[profile.provider];
  const byProvider = await Student.findOne({ [field]: profile.providerId, deletedAt: null });
  if (byProvider) return byProvider;

  const email = String(profile.email || '').trim().toLowerCase();
  if (!email) return null;

  const byEmail = await Student.findOne({
    email,
    deletedAt: null,
    $or: [{ freePortal: true }, { accountType: 'dewskill' }],
  });
  if (!byEmail) return null;
  if (byEmail[field] && byEmail[field] !== profile.providerId) return null;

  const hadSocialProvider = Boolean(byEmail.googleId || byEmail.facebookId);
  byEmail[field] = profile.providerId;
  // Giữ nguyên tên và ảnh đại diện của tài khoản đăng ký đầu tiên
  if (!hadSocialProvider && profile.avatar && !byEmail.avatar) {
    byEmail.avatar = profile.avatar;
  }
  await byEmail.save({ validateModifiedOnly: true });
  return byEmail;
}

function ticketFor(profile) {
  return signTicket(profile);
}

async function exchangeTicket(token, fingerprint, req = null) {
  const profile = readTicket(token);
  let student = await findByProvider(profile);
  if (!student) {
    const field = PROVIDERS[profile.provider];
    const email = String(profile.email || '').trim().toLowerCase();
    if (email) {
      await assertUniqueContact({ email });
    }
    const displayName = String(profile.name || '').trim() || 'Học viên GiaSuTinHoc24h';
    student = await Student.create({
      name: displayName,
      email: email || undefined,
      zalo: email ? undefined : `${profile.provider}_${profile.providerId}`,
      avatar: profile.avatar || '',
      password: crypto.randomBytes(24).toString('hex'),
      [field]: profile.providerId,
      course: FREE_COURSE_NAME,
      price: 0,
      paid: true,
      paidAmount: 0,
      status: 'Đang học',
      learningMode: 'ONLINE',
      accountType: 'dewskill',
      freePortal: true,
      freeUnlocked: false,
      isFirstLogin: true,
      mustChangePassword: true,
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
  }
  return { needsProfile: false, session: await issueSession(student, fingerprint, req) };
}

async function completeProfile({ token, name, age, phone, email, fingerprint, req = null }) {
  const profile = readTicket(token);
  const parsedAge = parseAge(age);
  const canonicalPhone = normalizeVNPhone(phone);
  const displayName = String(name || profile.name || '').trim();
  const rawEmail = String(email || profile.email || '').trim().toLowerCase();
  if (!parsedAge) {
    const error = new Error('Tuổi từ 10 đến 80');
    error.status = 400;
    throw error;
  }
  if (!canonicalPhone) {
    const error = new Error('Số điện thoại không hợp lệ');
    error.status = 400;
    throw error;
  }
  if (displayName.length < 2) {
    const error = new Error('Hãy nhập họ tên');
    error.status = 400;
    throw error;
  }
  const field = PROVIDERS[profile.provider];
  let student = await findByProvider(profile);
  if (student && profileReady(student)) {
    return issueSession(student, fingerprint, req);
  }
  const byPhone = await Student.findOne({ $or: [{ phone: canonicalPhone }, { zalo: canonicalPhone }], deletedAt: null });
  if (byPhone && (!student || String(byPhone._id) !== String(student._id))) {
    if (byPhone.freePortal !== true) {
      const error = new Error('Số này đã thuộc học viên của trung tâm. Hãy đăng nhập ở trang trung tâm.');
      error.status = 409;
      throw error;
    }
    if (byPhone[field] && byPhone[field] !== profile.providerId) {
      const error = new Error('Số điện thoại này đã gắn với tài khoản mạng xã hội khác.');
      error.status = 409;
      throw error;
    }
    student = byPhone;
  }
  await assertUniqueContact({
    phone: canonicalPhone,
    zalo: canonicalPhone,
    ...(rawEmail ? { email: rawEmail } : {}),
    ...(student?._id ? { excludeRole: 'student', excludeId: student._id } : {}),
  });
  if (student) {
    student.name = displayName;
    student.phone = canonicalPhone;
    student.zalo = canonicalPhone;
    student.age = parsedAge;
    student[field] = profile.providerId;
    if (rawEmail) student.email = rawEmail;
    if (profile.avatar && !student.avatar) student.avatar = profile.avatar;
    student.freePortal = true;
    await student.save();
    return issueSession(student, fingerprint, req);
  }
  student = await Student.create({
    name: displayName,
    phone: canonicalPhone,
    zalo: canonicalPhone,
    age: parsedAge,
    email: rawEmail || undefined,
    avatar: profile.avatar || '',
    password: crypto.randomBytes(24).toString('hex'),
    [field]: profile.providerId,
    course: FREE_COURSE_NAME,
    price: 0,
    paid: true,
    paidAmount: 0,
    status: 'Đang học',
    learningMode: 'ONLINE',
    accountType: 'dewskill',
    freePortal: true,
    freeUnlocked: false,
    isFirstLogin: true,
    mustChangePassword: true,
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
  return issueSession(student, fingerprint, req);
}

module.exports = {
  profileReady,
  parseAge,
  socialStatus,
  authUrl,
  fetchProfile,
  frontUrl,
  ticketFor,
  exchangeTicket,
  completeProfile,
  issueSession,
};
