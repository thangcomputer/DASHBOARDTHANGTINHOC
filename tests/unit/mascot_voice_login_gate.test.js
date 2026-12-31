'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { resolveFirstLoginSession } = require('../../utils/firstLoginSession');

const ROOT = path.join(__dirname, '../..');
const readRel = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('resolveFirstLoginSession detects brand-new vs returning Center & GiaSuTinHoc24h accounts', () => {
  // 1. Brand-new Center student (never logged in)
  assert.equal(resolveFirstLoginSession({
    accountType: 'center',
    freePortal: false,
    isFirstLogin: false,
    lastLogin: null,
    lastAccessAt: null,
    loginCount: 0,
    welcomeCelebrationSeen: false,
  }), true);

  // 2. Brand-new GiaSuTinHoc24h student (never logged in)
  assert.equal(resolveFirstLoginSession({
    accountType: 'dewskill',
    freePortal: true,
    isFirstLogin: false,
    lastLogin: null,
    lastAccessAt: null,
    loginCount: 0,
    welcomeCelebrationSeen: false,
  }), true);

  // 3. Center student flagged with isFirstLogin=true even if lastAccessAt exists
  assert.equal(resolveFirstLoginSession({
    accountType: 'center',
    isFirstLogin: true,
    lastAccessAt: new Date(),
    loginCount: 1,
  }), true);

  // 4. Returning Center student (has lastAccessAt & loginCount >= 1)
  assert.equal(resolveFirstLoginSession({
    accountType: 'center',
    freePortal: false,
    isFirstLogin: false,
    lastLogin: new Date(),
    lastAccessAt: new Date(),
    loginCount: 1,
    welcomeCelebrationSeen: true,
  }), false);

  // 5. Returning GiaSuTinHoc24h student (completed first login previously)
  assert.equal(resolveFirstLoginSession({
    accountType: 'dewskill',
    freePortal: true,
    isFirstLogin: false,
    lastLogin: new Date(),
    loginCount: 1,
  }), false);

  // 6. Legacy returning account with welcomeCelebrationSeen=true or freeSurvey.answeredAt
  assert.equal(resolveFirstLoginSession({
    accountType: 'dewskill',
    welcomeCelebrationSeen: true,
  }), false);
  assert.equal(resolveFirstLoginSession({
    accountType: 'dewskill',
    freeSurvey: { answeredAt: new Date() },
  }), false);
});

test('Web loginOverlayGate separates pending checks from active overlays without deadlocking', async () => {
  const gateUrl = new URL(`file:///${path.join(ROOT, 'client/src/utils/loginOverlayGate.js').replace(/\\/g, '/')}`).href;
  const gate = await import(gateUrl);

  gate.setLoginOverlayCheckPending('popup-checking', true);
  assert.equal(gate.hasBlockingLoginOverlay(), false, 'Pending checks must not deadlock PopupBanner/LoginInbox');
  assert.equal(gate.hasAnyBlockingStartupOverlay(), true, 'Pending checks must block mascot greeting voice');

  gate.setLoginOverlayCheckPending('popup-checking', false);
  assert.equal(gate.hasAnyBlockingStartupOverlay(), false);

  gate.setLoginOverlay('free-survey', true);
  assert.equal(gate.hasBlockingLoginOverlay(), true);
  assert.equal(gate.hasAnyBlockingStartupOverlay(), true);

  gate.setLoginOverlay('free-survey', false);
  assert.equal(gate.hasAnyBlockingStartupOverlay(), false);
});

test('Web & Mobile DewMascotCoach enforce startup overlay gate and first-login suppression', () => {
  const webCoach = readRel('client/src/components/giasutinhoc24h/DewMascotCoach.jsx');
  assert.match(webCoach, /hasAnyBlockingStartupOverlay/);
  assert.match(webCoach, /subscribeLoginOverlays/);
  assert.match(webCoach, /isFirstLoginSession\s*===\s*true/);
  assert.match(webCoach, /isFirstLogin\s*===\s*true/);
  assert.match(webCoach, /suppressFirstLogin/);

  const mobileCoach = readRel('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewMascotCoach.tsx');
  assert.match(mobileCoach, /hasAnyMobileOverlayOrCheck/);
  assert.match(mobileCoach, /subscribeMobileOverlays/);
  assert.match(mobileCoach, /isFirstLoginSession\s*===\s*true/);
  assert.match(mobileCoach, /isFirstLogin\s*===\s*true/);
  assert.match(mobileCoach, /suppressFirstLogin/);

  // Ensure coachSpokenStore has zero cyclic imports from AuthContext or screens
  const spokenStore = readRel('thang-tin-hoc-mobile/src/utils/coachSpokenStore.ts');
  assert.doesNotMatch(spokenStore, /AuthContext|MessageScreens|DewMascotCoach/);
});
