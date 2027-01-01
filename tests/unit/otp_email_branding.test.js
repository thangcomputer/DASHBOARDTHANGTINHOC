'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolveFromHeader } = require('../../services/messaging/email');
const {
  resolveEmailPublicOrigin,
  resolveEmailBrand,
  getBrandMeta,
  buildOtpEmailPayload,
} = require('../../services/messaging/otpEmailTemplate');

const ROOT = path.resolve(__dirname, '..', '..');

test('all email illustration and icon PNG assets exist and are valid PNGs', () => {
  const expectedFiles = [
    'dewskill-otp-hero.png',
    'center-otp-hero.png',
    'dewskill-otp-wave.png',
    'center-otp-wave.png',
    'icon-copy-dew.png',
    'icon-copy-center.png',
    'icon-clock-dew.png',
    'icon-clock-center.png',
  ];
  for (const name of expectedFiles) {
    const fullPath = path.join(ROOT, 'assets', 'email', name);
    assert.ok(fs.existsSync(fullPath), `${name} must exist`);
    const buf = fs.readFileSync(fullPath);
    assert.ok(buf.length > 500 && buf.length < 300000, `${name} size ${buf.length} is reasonable`);
    assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${name} must start with PNG magic header`);
  }
});

test('server.js exposes /api/public/email-assets statically before helmet/csrf', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  const emailAssetsPos = serverSrc.indexOf("app.use('/api/public/email-assets'");
  const helmetPos = serverSrc.indexOf('app.use(helmet(');
  const csrfPos = serverSrc.indexOf("app.use('/api', csrfProtection)");
  assert.ok(emailAssetsPos > 0, 'server.js mounts /api/public/email-assets');
  assert.ok(emailAssetsPos < helmetPos && emailAssetsPos < csrfPos, 'must mount before helmet and csrf');
});

test('resolveEmailBrand maps GiaSuTinHoc24h vs Center accounts accurately', () => {
  assert.equal(resolveEmailBrand({ user: { accountType: 'dewskill' }, role: 'student' }), 'dewskill');
  assert.equal(resolveEmailBrand({ user: { freePortal: true }, role: 'student' }), 'dewskill');
  assert.equal(resolveEmailBrand({ user: { accountType: 'center', freePortal: false }, role: 'student' }), 'center');
  assert.equal(resolveEmailBrand({ user: { freePortal: true }, role: 'teacher' }), 'center');
  assert.equal(resolveEmailBrand({ user: {}, role: 'admin' }), 'center');
});

test('buildOtpEmailPayload uses HTTPS asset URLs with ZERO attachments, continuous 6-digit OTP, and copy chip', () => {
  const origin = resolveEmailPublicOrigin();
  assert.match(origin, /^https?:\/\//i);

  const dew = buildOtpEmailPayload({
    brand: 'dewskill',
    recipientName: '<script>alert(1)</script>',
    otp: '482736',
    subject: '[GiaSuTinHoc24h] OTP: 482736',
    text: '482736',
  });
  assert.equal(dew.fromName, 'GiaSuTinHoc24h');
  assert.deepEqual(dew.attachments, [], 'must NOT include downloadable file attachments');
  assert.equal(dew.html.includes('cid:'), false, 'must NOT use cid: inline images');
  assert.ok(dew.html.includes('/api/public/email-assets/dewskill-otp-hero.png'));
  assert.ok(dew.html.includes('/api/public/email-assets/icon-copy-dew.png'));
  assert.ok(dew.html.includes('/api/public/email-assets/dewskill-otp-wave.png'));
  assert.ok(dew.html.includes('Sao chép mã'));
  assert.ok(dew.html.includes('482736'), 'OTP must be continuous without spaces for clean selection');
  assert.equal(dew.html.includes('4 8 2 7 3 6'), false);
  assert.ok(dew.html.includes('Đội ngũ GiaSuTinHoc24h'));
  assert.ok(dew.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const center = buildOtpEmailPayload({
    brand: 'center',
    recipientName: 'Phí Văn Thắng',
    otp: '629187',
    subject: '[Thắng Tin Học] OTP: 629187',
    text: '629187',
  });
  assert.equal(center.fromName, 'Thắng Tin Học');
  assert.deepEqual(center.attachments, []);
  assert.ok(center.html.includes('/api/public/email-assets/center-otp-hero.png'));
  assert.ok(center.html.includes('/api/public/email-assets/icon-copy-center.png'));
  assert.ok(center.html.includes('/api/public/email-assets/center-otp-wave.png'));
  assert.ok(center.html.includes('Thắng Tin Học Team'));
  assert.ok(center.html.includes(getBrandMeta('center').otpText));
});

test('resolveFromHeader rewrites display name while keeping verified SMTP address', () => {
  assert.equal(
    resolveFromHeader('"Thắng Tin Học" <hotrodewskill@gmail.com>', 'GiaSuTinHoc24h'),
    '"GiaSuTinHoc24h" <hotrodewskill@gmail.com>',
  );
  assert.equal(
    resolveFromHeader('hotrodewskill@gmail.com', 'Thắng Tin Học'),
    '"Thắng Tin Học" <hotrodewskill@gmail.com>',
  );
});
