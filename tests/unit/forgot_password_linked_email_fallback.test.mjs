import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

function withEnv(vars, fn) {
  const backup = {};
  for (const [k, v] of Object.entries(vars)) {
    backup[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of Object.entries(backup)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    });
}

test('createAndSendForgotPasswordOtp falls back to linked Gmail when SMS is not configured and verifies with phone', async () => {
  const nodemailer = require('nodemailer');
  const origCreateTransport = nodemailer.createTransport;
  const origRandomInt = crypto.randomInt;
  const sentEmails = [];

  nodemailer.createTransport = () => ({
    sendMail: async (mail) => {
      sentEmails.push(mail);
      return { messageId: 'mock-msg-1' };
    },
  });

  // Ensure email.js / forgotPasswordOtpService use fresh env & stubbed transporter
  delete require.cache[require.resolve('../../services/messaging/email')];
  delete require.cache[require.resolve('../../services/messaging/sms')];
  delete require.cache[require.resolve('../../services/forgotPasswordOtpService')];

  const svc = require('../../services/forgotPasswordOtpService');
  svc._memoryStoreForTest.clear();
  crypto.randomInt = () => 482910;

  try {
    await withEnv(
      {
        ESMS_API_KEY: undefined,
        ESMS_SECRET_KEY: undefined,
        SPEEDSMS_ACCESS_TOKEN: undefined,
        TWILIO_ACCOUNT_SID: undefined,
        TWILIO_AUTH_TOKEN: undefined,
        TWILIO_FROM_NUMBER: undefined,
        SMS_WEBHOOK_URL: undefined,
        GMAIL_USER: 'center.sender@gmail.com',
        GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
        SMTP_HOST: undefined,
        SMTP_FROM: undefined,
      },
      async () => {
        const res = await svc.createAndSendForgotPasswordOtp({
          user: {
            _id: 'stu-linked-1',
            name: 'Nguyen Hoang',
            phone: '0912345678',
            email: 'student.linked@gmail.com',
          },
          role: 'student',
          contactType: 'sms',
          contactValue: '0912345678',
        });

        assert.equal(res.ok, true);
        assert.equal(res.deliveryOk, true);
        assert.deepEqual(res.sentVia, ['email']);
        assert.equal(res.deliveryChannel, 'email');
        assert.equal(res.fallbackToLinkedEmail, true);
        assert.equal(res.maskedDeliveryTarget, 'st***@gmail.com');
        assert.equal(res.hasLinkedEmail, true);
        assert.equal(Object.hasOwn(res, 'otp'), false);
        assert.equal(Object.hasOwn(res, 'devOtp'), false);

        assert.equal(sentEmails.length, 1);
        assert.equal(sentEmails[0].to, 'student.linked@gmail.com');
        assert.match(sentEmails[0].subject, /482910/);
      },
    );

    // Still verifies against entered phone number
    const verifyRes = await svc.verifyForgotPasswordOtp({
      role: 'student',
      contactType: 'sms',
      contactValue: '0912345678',
      code: '482910',
    });
    assert.equal(verifyRes.ok, true);
    assert.equal(verifyRes.userId, 'stu-linked-1');
  } finally {
    nodemailer.createTransport = origCreateTransport;
    crypto.randomInt = origRandomInt;
    delete require.cache[require.resolve('../../services/messaging/email')];
    delete require.cache[require.resolve('../../services/messaging/sms')];
    delete require.cache[require.resolve('../../services/forgotPasswordOtpService')];
  }
});

test('authRoutes, freePortalOtp, Web ForgotPasswordModal, and Mobile LoginScreen wire linked-Gmail fallback', () => {
  const routesSrc = read('routes/authRoutes.js');
  const regOtpSrc = read('services/freePortalOtp.js');
  const webModalSrc = read('client/src/components/ForgotPasswordModal.jsx');
  const mobileServiceSrc = read('thang-tin-hoc-mobile/src/services/mockService.ts');
  const mobileLoginSrc = read('thang-tin-hoc-mobile/src/screens/LoginScreen.tsx');

  assert.match(routesSrc, /otpResult\?\.deliveryChannel/);
  assert.match(routesSrc, /fallbackToLinkedEmail/);
  assert.match(routesSrc, /maskedDeliveryTarget/);

  assert.match(regOtpSrc, /Gửi email dự phòng thất bại/);
  assert.match(regOtpSrc, /fallbackToLinkedEmail:\s*true/);

  assert.match(webModalSrc, /fallbackToLinkedEmail/);
  assert.match(webModalSrc, /Gmail liên kết/);

  assert.match(mobileServiceSrc, /fallbackToLinkedEmail\?:\s*boolean/);
  assert.match(mobileServiceSrc, /maskedDeliveryTarget\?:\s*string/);
  assert.match(mobileLoginSrc, /fallbackToLinkedEmail/);
  assert.match(mobileLoginSrc, /Gmail liên kết/);
});
