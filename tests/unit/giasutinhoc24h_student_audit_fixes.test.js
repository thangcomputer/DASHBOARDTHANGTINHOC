'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { isAllowedWhenExpired, isFreePortalRequestBlocked } = require('../../middleware/auth');

const ROOT = path.resolve(__dirname, '..', '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('middleware allows expired GiaSuTinHoc24h daily-practice/xp-shop while keeping expired center student blocked', () => {
  const past = new Date(Date.now() - 86400000);
  const expiredDew = { accountType: 'dewskill', freePortal: true, enrollments: [], subscription: { plan: '1m', expiresAt: past } };
  const expiredCenter = { accountType: 'center', freePortal: false, enrollments: [{ courseName: 'Excel 1 kèm 1', status: 'active' }], subscription: { plan: '1m', expiresAt: past } };

  assert.equal(isAllowedWhenExpired({ originalUrl: '/api/daily-practice/my/overview' }, expiredDew), true);
  assert.equal(isAllowedWhenExpired({ originalUrl: '/api/daily-practice/my/shop' }, expiredDew), true);
  assert.equal(isAllowedWhenExpired({ originalUrl: '/api/daily-practice/my/overview' }, expiredCenter), false);
  assert.equal(isAllowedWhenExpired({ originalUrl: '/api/daily-practice/my/overview' }, null), false);
});

test('isFreePortalRequestBlocked recognizes accountType=dewskill and re-locks when subscription expired without owned class', () => {
  const past = new Date(Date.now() - 86400000);
  const expiredUnlocked = {
    accountType: 'dewskill',
    freePortal: true,
    freeUnlocked: true,
    enrollments: [],
    subscription: { plan: '1m', expiresAt: past },
    _hasActiveGiaSuTinHoc24hClass: false,
  };
  assert.equal(isFreePortalRequestBlocked({ originalUrl: '/api/messages/conversations' }, expiredUnlocked), true);
  assert.equal(
    isFreePortalRequestBlocked(
      { originalUrl: '/api/messages/conversations' },
      { ...expiredUnlocked, _hasActiveGiaSuTinHoc24hClass: true },
    ),
    false,
  );
  assert.equal(
    isFreePortalRequestBlocked(
      { originalUrl: '/api/schedules' },
      { accountType: 'dewskill', freePortal: false, freeUnlocked: false, enrollments: [] },
    ),
    true,
  );
});

test('giaSuTinHoc24hStudentRoutes writes valid Student.subscription schema and queries isVisible on class access', () => {
  const src = read('routes/giaSuTinHoc24hStudentRoutes.js');
  assert.ok(src.includes('function inferSubscriptionPlan('));
  assert.ok(src.includes('plan: inferSubscriptionPlan('));
  assert.ok(src.includes('activatedAt: null'));
  assert.equal(src.includes("status: 'expired'"), false);
  assert.equal(src.includes('planLabel: String(body.planLabel'), false);
  assert.ok(src.includes('StudentGiaSuTinHoc24hClassAccess.find({ studentId: student._id, isVisible: true })'));
});

test('SubscriptionGate syncs free-portal-locked when subscription unlock status revokes or expires', () => {
  const src = read('client/src/components/student/subscription/SubscriptionGate.jsx');
  assert.ok(src.includes('else if (!shouldUnlock && parsed.freeUnlocked === true)'));
  assert.ok(src.includes("window.dispatchEvent(new CustomEvent('free-portal-locked'))"));
});

test('App.jsx gates GiaSuTinHoc24h routes consistently across center-info, cert-prep, daily-practice & xp-shop', () => {
  const src = read('client/src/App.jsx');
  assert.ok(src.includes('<FreeHiddenRoute session={session}><CenterInfoPage session={session} role="student" /></FreeHiddenRoute>'));
  assert.equal((src.match(/<SelfStudyLock><CertPrep/g) || []).length, 4);
  assert.ok(src.includes("allowWhenExpired={session?.freePortal === true || session?.accountType === 'dewskill'}"));
});

test('GiaSuTinHoc24h catalog featured banner avoids support lock loop and checkout page syncs unlock state', () => {
  const catalog = read('client/src/components/student/courses/StudentCoursesCatalogPage.jsx');
  assert.ok(catalog.includes("if (freeLocked && ctaTarget === '/student/support')"));
  assert.ok(catalog.includes('scrollToCourses();'));

  const checkout = read('client/src/components/student/courses/StudentCourseCheckoutPage.jsx');
  assert.ok(checkout.includes("window.dispatchEvent(new CustomEvent('free-portal-unlocked'))"));
  assert.ok(checkout.includes('refreshCourses?.().catch(() => {})'));
});

test('StudentOverviewTab, ExamRoom, AccessGate & StudentDashboard handle GiaSuTinHoc24h state cleanly', () => {
  const overview = read('client/src/components/student/StudentOverviewTab.jsx');
  assert.ok(overview.includes('const practiceLocked = portalSub?.state === \'expired\' && !freePortalAccount;'));
  assert.ok(overview.includes('const canOpenScheduleTab = meetScheduleEmptyMode === \'default\' && (!freePortalAccount || meetAccess);'));

  const exam = read('client/src/components/StudentExamRoom.jsx');
  assert.ok(exam.includes('!isFreePortalCourseName(name) && !isPlaceholderCourseName(name)'));

  const gate = read('client/src/components/student/StudentLearningAccessGate.jsx');
  assert.ok(gate.includes("student?.accountType === 'dewskill' || sessionProp?.accountType === 'dewskill'"));

  const dash = read('client/src/components/StudentDashboard.jsx');
  assert.ok(dash.includes('if (freeMenu || isFreeStudent) return undefined;'));
});
