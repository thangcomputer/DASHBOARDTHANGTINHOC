'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const readClient = (relPath) =>
  fs.readFileSync(path.join(ROOT, 'client', 'src', relPath), 'utf8').replace(/\r\n/g, '\n');

test('giasutinhoc24h-dewdrop.css defines Batch 2 motion keyframes and disables them under prefers-reduced-motion', () => {
  const css = readClient('styles/giasutinhoc24h-dewdrop.css');
  for (const keyframe of [
    '@keyframes dew-checkpoint-glow',
    '@keyframes dew-xp-fly-badge',
    '@keyframes dew-confetti-burst',
    '@keyframes dew-connector-flow',
    '@keyframes dew-active-halo',
    '@keyframes dew-otp-pop',
    '@keyframes dew-arrow-nudge',
  ]) {
    assert.ok(css.includes(keyframe), `Missing ${keyframe}`);
  }

  const reducedBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  for (const cls of [
    '.dew-otp-pop',
    '.dew-otp-verified-pop',
    '.dew-checkpoint-active-glow',
    '.dew-xp-fly-badge',
    '.dew-confetti-piece',
    '.dew-connector-flow',
    '.dew-active-halo',
    '.dew-arrow-nudge',
  ]) {
    assert.ok(reducedBlock.includes(cls), `prefers-reduced-motion must disable ${cls}`);
  }
});

test('FreePortalPage renders 6-box auto-submit OTP with paste, channel-aware copy, and Sparkles CTA on register', () => {
  const src = readClient('components/FreePortalPage.jsx');
  assert.ok(src.includes('Array.from({ length: 6 }'), 'Must render 6 separate OTP input boxes');
  assert.ok(src.includes('handleOtpDigitChange'));
  assert.ok(src.includes('handleOtpKeyDown'));
  assert.ok(src.includes('handleOtpPaste'));
  assert.ok(src.includes('submitVerifyOtp'));
  assert.ok(src.includes('lastAutoSubmittedOtpRef'));
  assert.ok(src.includes('dew-otp-verified-pop'));
  assert.ok(src.includes('otpDeliveryInfo?.channel === \'sms\''));
  assert.ok(src.includes('isRegister && !pending\n                        ? <Sparkles size={14} />'));
});

test('VideoLessonWorkspace supports checkpoint glow, floating +5 XP burst, confetti, wrong shake, and smooth scroll', () => {
  const src = readClient('components/student/dailyPractice/VideoLessonWorkspace.jsx');
  assert.ok(src.includes('useReducedMotion'));
  assert.ok(src.includes('quizSectionRef'));
  assert.ok(src.includes('videoSectionRef'));
  assert.ok(src.includes('scrollIntoView'));
  assert.ok(src.includes('dew-checkpoint-active-glow'));
  assert.ok(src.includes('dew-xp-fly-badge'));
  assert.ok(src.includes('dew-confetti-piece'));
  assert.ok(src.includes('dew-animate-shake'));
  assert.ok(src.includes('dew-mascot-happy'));
  assert.ok(src.includes('dew-arrow-nudge'));
  assert.ok(src.includes('<span>{userXP} XP</span>'), 'Header XP wallet must not show redundant + before balance');
});

test('DewdropStageStepper renders active ambient halo, hover tooltip, flowing connectors, and untruncated compact labels', () => {
  const src = readClient('components/student/dailyPractice/DewdropStageStepper.jsx');
  assert.ok(src.includes('dew-active-halo'));
  assert.ok(src.includes('role="tooltip"'));
  assert.ok(src.includes('dew-connector-flow'));
  assert.ok(src.includes("{compact ? stage?.label : `${stage?.id} · ${stage?.label}`}"));
});

test('FreeFeatureLock renders contextual blurred previews, benefits list, and dual CTAs while keeping all exports', () => {
  const src = readClient('components/student/dailyPractice/FreeFeatureLock.jsx');
  assert.ok(src.includes('resolveLockContextKey'));
  assert.ok(src.includes('ContextualMockPreview'));
  assert.ok(src.includes('blur-[3.5px]'));
  assert.ok(src.includes('Quay về Luyện tập miễn phí'));
  assert.ok(src.includes('Đăng ký gói khóa học để mở khóa'));
  assert.ok(src.includes('useFreePortalLock'));
  assert.ok(src.includes('useFreePortalMenu'));
  assert.ok(src.includes('FreeHiddenRoute'));
});
