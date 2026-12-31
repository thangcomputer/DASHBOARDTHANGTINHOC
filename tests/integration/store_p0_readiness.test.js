'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('P0-1: native companion mode hides dead-end upgrade/buy/VND promo CTAs and fixes XP routing', () => {
  const aiPlanCard = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewAiPlanCard.tsx');
  assert.ok(aiPlanCard.includes('isNativeCompanionMode()'));
  assert.ok(aiPlanCard.includes('Làm mới lúc 00:00'));

  const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(featureScreens.includes('!isNativeCompanionMode()'));

  const dailyPractice = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(dailyPractice.includes('const nativeCompanion = isNativeCompanionMode()'));
  assert.ok(dailyPractice.includes('capReached && nextStep && !isNativeCompanionMode()'));
  assert.equal(dailyPractice.includes('openAiPackagesModal(null);\r\n  };\r\n\r\n  useFocusEffect'), false);
  assert.equal(dailyPractice.includes('openAiPackagesModal(null);\n  };\n\n  useFocusEffect'), false);

  const subRenew = read('thang-tin-hoc-mobile/src/components/subscription/SubscriptionRenew.tsx');
  assert.ok(subRenew.includes('isNativeCompanionMode()'));
  assert.ok(subRenew.includes('isNativeStorePlatform()'));
  assert.ok(subRenew.includes('Thông tin gói học đã đồng bộ trên tài khoản'));

  const courses = read('thang-tin-hoc-mobile/src/screens/StudentCoursesScreen.tsx');
  assert.ok(courses.includes('!isNativeCompanionMode()\r\n          && referralDiscount?.enabled !== false')
    || courses.includes('!isNativeCompanionMode()\n          && referralDiscount?.enabled !== false'));

  const parity = read('thang-tin-hoc-mobile/src/screens/ParityScreens.tsx');
  assert.ok(parity.includes('isNativeCompanionMode()'));
  assert.ok(parity.includes('Bạn đang ở chế độ xem bảng tin.'));

  const home = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.ok(home.includes('!nativeCompanion && (practice?.referral || practiceStats?.referral)'));
  assert.ok(home.includes("nativeCompanion ? t('Xem khóa học', 'View courses') : t('Đăng ký khóa học', 'Enroll in course')"));
});

test('P0-2: SupportEntryScreen & LoginScreen block external Zalo/billing leaks on native and guard devOtp', () => {
  const support = read('thang-tin-hoc-mobile/src/screens/SupportEntryScreen.tsx');
  assert.equal(support.includes('Hỗ trợ đang khóa'), false);
  assert.ok(support.includes('isNativeStorePlatform()'));
  assert.ok(support.includes('!nativeStore'));
  assert.ok(support.includes('0984 623 486'));

  const login = read('thang-tin-hoc-mobile/src/screens/LoginScreen.tsx');
  assert.ok(login.includes('__DEV__ && registerDeliveryMeta?.devOtp'));
  assert.equal(login.includes('log server'), false);
  assert.equal(login.includes('SMTP/Gmail'), false);
  assert.equal(login.includes('zalo.me'), false);
  assert.equal(login.includes('Chat Zalo'), false);
  assert.ok(login.includes("mailto:support@giasutinhoc24h.com"));
});

test('P0-3: Apple 3.1.2 disclosure, payment source mapping, visible account deletion (Web + Mobile)', () => {
  const paymentModal = read('thang-tin-hoc-mobile/src/components/CoursePaymentModal.tsx');
  assert.equal(paymentModal.includes('(SKU)'), false);
  assert.ok(paymentModal.includes('STORE_TERMS_URL'));
  assert.ok(paymentModal.includes('STORE_PRIVACY_URL'));
  assert.ok(paymentModal.includes('tự động gia hạn'));
  assert.ok(paymentModal.includes('24 giờ'));

  const iapService = read('thang-tin-hoc-mobile/src/services/nativeIapService.ts');
  assert.equal(iapService.includes('Development Build'), false);

  const enrollment = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewCourseEnrollmentModal.tsx');
  assert.equal(enrollment.includes('Giá dự kiến:'), false);

  for (const rel of [
    'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewCourseEnrollmentModal.tsx',
    'thang-tin-hoc-mobile/src/components/CoursePaymentModal.tsx',
    'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewAiPackagesModal.tsx',
    'thang-tin-hoc-mobile/src/components/subscription/SubscriptionRenew.tsx',
    'thang-tin-hoc-mobile/src/services/nativeIapService.ts',
  ]) {
    const src = read(rel);
    for (const forbidden of ['VietQR', 'Chuyển khoản QR', 'Nhập mã kích hoạt', 'Số tài khoản', 'Tư vấn Zalo']) {
      assert.equal(src.includes(forbidden), false, `${rel} must not contain "${forbidden}"`);
    }
  }

  const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(featureScreens.includes("item.source === 'apple_iap'"));
  assert.ok(featureScreens.includes("'App Store'"));
  assert.ok(featureScreens.includes("item.source === 'google_play'"));
  assert.ok(featureScreens.includes("'Google Play'"));
  assert.equal(featureScreens.includes('Google/Facebook'), false);
  assert.equal(featureScreens.includes('sổ cái kế toán'), false);
  assert.equal(featureScreens.includes('đăng nhập MXH'), false);
  assert.equal(featureScreens.includes('đang chờ Trung tâm cấu hình'), false);
  assert.ok(featureScreens.includes('Xóa tài khoản vĩnh viễn'));
  assert.ok(featureScreens.includes('__DEV__ && records.some((record) => record.qaFixture)'));

  const webProfile = read('client/src/components/student/StudentProfileTab.jsx');
  const webApi = read('client/src/services/api.js');
  assert.ok(webProfile.includes('api.auth.deleteAccount('));
  assert.ok(webApi.includes("apiFetch('/auth/delete-account'"));
  assert.ok(webProfile.includes('/dieu-khoan'));
  assert.ok(webProfile.includes('/bao-mat'));
  assert.equal(webProfile.includes('đang chờ Trung tâm cấu hình'), false);
});

test('P0-4: zero gambling copy, dev/Rickroll leaks, old domains, or conflicting hotlines', () => {
  const dpScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  const dpApi = read('thang-tin-hoc-mobile/src/services/dailyPracticeApi.ts');
  const topBar = read('client/src/components/student/dailyPractice/PracticeTopBar.jsx');
  for (const [name, content] of [['DailyPracticeScreen', dpScreen], ['dailyPracticeApi', dpApi], ['PracticeTopBar', topBar]]) {
    assert.equal(/Cược để vượt chặng|Mất trắng|mất trắng|Hoàn cược|XP cược|cược\b/.test(content.replace(/\/\/.*$/gm, '')), false, `gambling copy left in ${name}`);
  }

  const survey = read('client/src/components/student/FreeSurveyModal.jsx');
  assert.equal(survey.includes('Sợ bị lừa đảo'), false);
  assert.ok(survey.includes("scam: 'Lo ngại chất lượng không như kỳ vọng'"));

  const studentLms = read('client/src/components/StudentTrainingLMS.jsx');
  const teacherLms = read('client/src/components/TeacherTrainingLMS.jsx');
  const builder = read('client/src/components/AdminCourseBuilder.jsx');
  assert.equal(studentLms.includes('dQw4w9WgXcQ'), false);
  assert.equal(teacherLms.includes('dQw4w9WgXcQ'), false);
  assert.equal(builder.includes('dQw4w9WgXcQ'), false);

  const freePortal = read('client/src/components/FreePortalPage.jsx');
  assert.equal(freePortal.includes('log server'), false);
  assert.equal(freePortal.includes('trong .env'), false);
  assert.ok(freePortal.includes('import.meta.env.DEV && devOtpNotice'));

  const forgotWeb = read('client/src/components/ForgotPasswordModal.jsx');
  assert.equal(forgotWeb.includes('log server'), false);
  assert.equal(forgotWeb.includes('SMTP/Gmail'), false);

  const shareModal = read('client/src/components/student/ShareAchievementModal.jsx');
  assert.equal(shareModal.includes('thanh-tich-dewskill.png'), false);
  assert.ok(shareModal.includes('thanh-tich-giasutinhoc24h.png'));

  const appJson = read('thang-tin-hoc-mobile/app.json');
  const linking = read('thang-tin-hoc-mobile/src/navigation/linking.ts');
  assert.equal(appJson.includes('thangtinhoc.edu.vn'), false);
  assert.equal(linking.includes('thangtinhoc.edu.vn'), false);

  const otpSvc = read('services/freePortalOtp.js');
  assert.equal(otpSvc.includes('[Thang Tin Hoc]'), false);
  assert.ok(otpSvc.includes('[GiaSuTinHoc24h]'));

  const adminZalo = read('client/src/utils/adminZaloContact.js');
  assert.ok(adminZalo.includes('0984623486'));
  assert.equal(adminZalo.includes('THẮNG TIN HỌC'), false);

  const loginWeb = read('client/src/components/LoginPage.jsx');
  assert.ok(loginWeb.includes('0984 623 486'));
  assert.equal(loginWeb.includes('093 5758 462'), false);

  const legal = read('shared/legal/termsAndPrivacy.mjs');
  assert.equal(legal.includes('093 5758 462'), false);
  assert.equal(legal.includes('0935758462'), false);
  assert.equal(legal.includes('Thắng Tin Học'), false);
  assert.equal(legal.includes('VietQR'), false);
  assert.ok(legal.includes('0984 623 486'));
});
