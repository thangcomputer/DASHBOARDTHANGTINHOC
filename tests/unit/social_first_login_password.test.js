'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-123456';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-123456';

const ROOT = path.resolve(__dirname, '..', '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Google/Facebook first-time OAuth signup requires password setup, and subsequent logins skip it', async () => {
  const Student = require('../../models/Student');
  const Teacher = require('../../models/Teacher');
  const deviceSessionService = require('../../services/deviceSessionService');
  const socketHub = require('../../config/socketHub');

  const socialPath = require.resolve('../../services/freePortalSocial');
  delete require.cache[socialPath];
  const freePortalSocial = require('../../services/freePortalSocial');

  const origStudentFindOne = Student.findOne;
  const origTeacherFindOne = Teacher.findOne;
  const origFindById = Student.findById;
  const origCreate = Student.create;
  const origRecordSession = deviceSessionService.recordWebDeviceSession;
  const origRevokeOther = deviceSessionService.revokeOtherDeviceSessions;
  const origGetIo = socketHub.getIo;

  const dbStudents = [];
  const makeDoc = (raw) => ({
    ...raw,
    _id: raw._id || `stu_${dbStudents.length + 1}`,
    markModified() {},
    async save() { return this; },
  });
  const wrapQuery = (matched) => {
    const q = {
      select() { return q; },
      lean() { return Promise.resolve(matched); },
      then(resolve, reject) { return Promise.resolve(matched).then(resolve, reject); },
    };
    return q;
  };

  Teacher.findOne = () => wrapQuery(null);
  Student.findOne = (query) => {
    let matched = null;
    if (query.googleId) {
      matched = dbStudents.find((s) => s.googleId === query.googleId) || null;
    } else if (query.facebookId) {
      matched = dbStudents.find((s) => s.facebookId === query.facebookId) || null;
    } else if (query.email) {
      const emailRx = query.email instanceof RegExp ? query.email : null;
      matched = dbStudents.find((s) => (
        (emailRx ? emailRx.test(String(s.email || '')) : s.email === query.email)
        && (s.freePortal === true || s.accountType === 'dewskill')
      )) || null;
    } else if (query.$or) {
      for (const clause of query.$or) {
        if (clause.email) {
          matched = dbStudents.find((s) => s.email === clause.email) || null;
          if (matched) break;
        }
      }
    }
    return wrapQuery(matched);
  };
  Student.findById = async (id) => dbStudents.find((s) => String(s._id) === String(id)) || null;
  Student.create = async (payload) => {
    const doc = makeDoc(payload);
    dbStudents.push(doc);
    return doc;
  };
  deviceSessionService.recordWebDeviceSession = async () => {};
  deviceSessionService.revokeOtherDeviceSessions = async () => {};
  socketHub.getIo = () => null;

  try {
    // 1. First-time Google registration -> requires password setup
    const googleTicket1 = freePortalSocial.ticketFor({
      provider: 'google',
      providerId: 'g-1001',
      name: 'Nguyễn Văn A',
      email: 'oauth.user@gmail.com',
      avatar: 'https://example.com/a.png',
    });
    const first = await freePortalSocial.exchangeTicket(googleTicket1, 'fp-1');
    assert.equal(dbStudents.length, 1);
    assert.equal(first.session.user.isFirstLogin, true);
    assert.equal(first.session.user.mustChangePassword, true);

    // Simulate user completing mandatory password setup via /api/auth/change-password
    dbStudents[0].isFirstLogin = false;
    dbStudents[0].mustChangePassword = false;

    // 2. Subsequent login/signup with same Google account -> enters directly without password prompt
    const googleTicket2 = freePortalSocial.ticketFor({
      provider: 'google',
      providerId: 'g-1001',
      name: 'Nguyễn Văn A',
      email: 'oauth.user@gmail.com',
      avatar: '',
    });
    const second = await freePortalSocial.exchangeTicket(googleTicket2, 'fp-2');
    assert.equal(dbStudents.length, 1, 'must reuse existing account');
    assert.equal(second.session.user.mustChangePassword, false);

    // 3. Logging in with Facebook sharing the same email links facebookId & preserves mustChangePassword=false
    const fbTicket = freePortalSocial.ticketFor({
      provider: 'facebook',
      providerId: 'fb-2002',
      name: 'Nguyễn Văn A FB',
      email: 'oauth.user@gmail.com',
      avatar: '',
    });
    const linked = await freePortalSocial.exchangeTicket(fbTicket, 'fp-3');
    assert.equal(dbStudents.length, 1, 'must link same-email account');
    assert.equal(dbStudents[0].facebookId, 'fb-2002');
    assert.equal(linked.session.user.mustChangePassword, false);

    // 4. First-time Facebook signup -> requires password setup
    const fbNewTicket = freePortalSocial.ticketFor({
      provider: 'facebook',
      providerId: 'fb-9999',
      name: 'Trần Thị B',
      email: 'fb.only@gmail.com',
      avatar: '',
    });
    const fbFirst = await freePortalSocial.exchangeTicket(fbNewTicket, 'fp-4');
    assert.equal(dbStudents.length, 2);
    assert.equal(fbFirst.session.user.isFirstLogin, true);
    assert.equal(fbFirst.session.user.mustChangePassword, true);
  } finally {
    Student.findOne = origStudentFindOne;
    Teacher.findOne = origTeacherFindOne;
    Student.findById = origFindById;
    Student.create = origCreate;
    deviceSessionService.recordWebDeviceSession = origRecordSession;
    deviceSessionService.revokeOtherDeviceSessions = origRevokeOther;
    socketHub.getIo = origGetIo;
    delete require.cache[socialPath];
  }
});

test('Web and Mobile mandatory password modals distinguish first-time social setup vs OTP reset', () => {
  const layoutSrc = read('client/src/components/DashboardLayout.jsx');
  assert.ok(layoutSrc.includes('const isSocialFirstSetup = Boolean(isOtpReset && session?.isFirstLogin === true);'));
  assert.ok(layoutSrc.includes('Tạo mật khẩu cho tài khoản'));
  assert.ok(layoutSrc.includes('Đăng ký bằng Google / Facebook thành công.'));
  assert.ok(layoutSrc.includes('Đặt lại mật khẩu mới'));

  const mobileModalSrc = read('thang-tin-hoc-mobile/src/components/ForcePasswordResetModal.tsx');
  assert.ok(mobileModalSrc.includes('isFirstLogin?: boolean;'));
  assert.ok(mobileModalSrc.includes('Tạo mật khẩu bảo vệ tài khoản'));
});
