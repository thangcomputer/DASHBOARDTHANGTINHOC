'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolveFromHeader } = require('../../services/messaging/email');
const {
  resolveEmailBrand,
  getBrandMeta,
  buildOtpEmailPayload,
} = require('../../services/messaging/otpEmailTemplate');

const ROOT = path.resolve(__dirname, '..', '..');

test('email brand PNG assets exist and are compact valid PNGs', () => {
  for (const name of ['dewskill-logo.png', 'thang-tin-hoc-logo.png']) {
    const fullPath = path.join(ROOT, 'assets', 'email', name);
    assert.ok(fs.existsSync(fullPath), `${name} must exist`);
    const buf = fs.readFileSync(fullPath);
    assert.ok(buf.length > 1000 && buf.length < 150000, `${name} size ${buf.length} should be compact`);
    assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${name} must start with PNG magic header`);
  }
});

test('resolveEmailBrand maps DewSkill vs Center accounts accurately', () => {
  assert.equal(resolveEmailBrand({ user: { accountType: 'dewskill' }, role: 'student' }), 'dewskill');
  assert.equal(resolveEmailBrand({ user: { freePortal: true }, role: 'student' }), 'dewskill');
  assert.equal(resolveEmailBrand({ user: { accountType: 'center', freePortal: false }, role: 'student' }), 'center');
  assert.equal(resolveEmailBrand({ user: { freePortal: true }, role: 'teacher' }), 'center');
  assert.equal(resolveEmailBrand({ user: {}, role: 'admin' }), 'center');
});

test('buildOtpEmailPayload embeds inline brand logo cid, escapes XSS, and distinguishes themes', () => {
  const dew = buildOtpEmailPayload({
    brand: 'dewskill',
    recipientName: '<script>alert(1)</script>',
    badgeLabel: 'Khôi phục mật khẩu',
    heading: 'Đặt lại mật khẩu',
    introHtml: 'Xin nhập mã:',
    otp: '123456',
    subject: '[DewSkill] OTP: 123456',
    text: '123456',
  });
  assert.equal(dew.fromName, 'DewSkill');
  assert.equal(dew.attachments.length, 1);
  assert.equal(dew.attachments[0].cid, 'brand-logo');
  assert.equal(dew.attachments[0].filename, 'dewskill-logo.png');
  assert.ok(dew.html.includes('src="cid:brand-logo"'));
  assert.ok(dew.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(dew.html.includes('1 2 3 4 5 6'));
  assert.ok(dew.html.includes('#15803D'));

  const center = buildOtpEmailPayload({
    brand: 'center',
    recipientName: 'Phí Văn Thắng',
    otp: '654321',
    subject: '[Thắng Tin Học] OTP: 654321',
    text: '654321',
  });
  assert.equal(center.fromName, 'Thắng Tin Học');
  assert.equal(center.attachments[0].filename, 'thang-tin-hoc-logo.png');
  assert.ok(center.html.includes(getBrandMeta('center').accentColor));
});

test('resolveFromHeader rewrites display name while keeping verified SMTP address', () => {
  assert.equal(
    resolveFromHeader('"Thắng Tin Học" <hotrodewskill@gmail.com>', 'DewSkill'),
    '"DewSkill" <hotrodewskill@gmail.com>',
  );
  assert.equal(
    resolveFromHeader('hotrodewskill@gmail.com', 'Thắng Tin Học'),
    '"Thắng Tin Học" <hotrodewskill@gmail.com>',
  );
  assert.equal(
    resolveFromHeader('"Thắng Tin Học" <hotrodewskill@gmail.com>', ''),
    '"Thắng Tin Học" <hotrodewskill@gmail.com>',
  );
});
