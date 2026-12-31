import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Đợt 1 Practice Flow: Continue buttons never lock during mascot speech and completion modal never pairs +XP with Không tính XP', () => {
  const webFeedback = read('client/src/components/student/dailyPractice/AnswerFeedbackBanner.jsx');
  assert.doesNotMatch(webFeedback, /disabled=\{busy \|\| isSpeaking\}/);
  assert.doesNotMatch(webFeedback, /if \(isSpeaking\) return;/);
  assert.match(webFeedback, /cancelMascotSpeech\(\)/);

  const mobFeedback = read('thang-tin-hoc-mobile/src/components/dailyPractice/MobileAnswerFeedback.tsx');
  assert.doesNotMatch(mobFeedback, /disabled=\{busy \|\| isSpeaking\}/);
  assert.doesNotMatch(mobFeedback, /if \(isSpeaking\) return;/);

  const webPractice = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.doesNotMatch(webPractice, /if \(isMascotSpeaking\(\)\) return;/);
  assert.doesNotMatch(webPractice, /top-\[62px\]/);
  assert.match(webPractice, /mobileCourseMenuRef[\s\S]*?md:hidden relative z-20/);
  assert.match(webPractice, /handleFinishContinue[\s\S]*?resumeMilestoneAfterPractice\(false\)/);

  const completionModal = read('client/src/components/student/dailyPractice/PracticeCompletionModal.jsx');
  assert.match(completionModal, /const isNoXpReview = isReview && !\(xpDisplay\.amount > 0\)/);

  const dashboardLayout = read('client/src/components/DashboardLayout.jsx');
  assert.match(dashboardLayout, /onPartCompleted[\s\S]*?session\?\.freePortal === true \|\| session\?\.accountType === 'dewskill'/);
});

test('Đợt 1 Duolingo Effects: Combo overlays enabled for GiaSuTinHoc24h, QuizProgressBar wired into PracticeTopBar, and Interactive Quest Chests across Web & Mobile', () => {
  const webPractice = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.doesNotMatch(webPractice, /\{!isGiaSuTinHoc24h && comboCelebration \?/);
  assert.match(webPractice, /<ComboCelebrationOverlay[\s\S]*?bonusXp=\{isGiaSuTinHoc24h \? lastComboBonus : 0\}/);

  const webCombo = read('client/src/components/student/dailyPractice/ComboCelebrationOverlay.jsx');
  assert.match(webCombo, /bonusXp > 0/);
  assert.match(webCombo, /\+\{bonusXp\} XP Combo!/);

  const mobPractice = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.doesNotMatch(mobPractice, /!isGiaSuTinHoc24hPlay && \[3, 5, 10\]\.includes\(nextCombo\)/);
  assert.doesNotMatch(mobPractice, /\{!isGiaSuTinHoc24hPlay && comboCelebration \?/);
  assert.match(mobPractice, /<MobileComboCelebrationOverlay[\s\S]*?bonusXp=\{comboBonusXp\}/);

  const mobCombo = read('thang-tin-hoc-mobile/src/components/dailyPractice/MobileComboCelebrationOverlay.tsx');
  assert.match(mobCombo, /\+\$\{bonusXp\} XP Combo!/);

  const topBar = read('client/src/components/student/dailyPractice/PracticeTopBar.jsx');
  assert.match(topBar, /import \{ QuizProgressBar \} from '\.\/AnimatedProgressBar'/);
  assert.match(topBar, /<QuizProgressBar/);

  const webQuests = read('client/src/components/duo/DuoDailyQuestsCard.jsx');
  const mobQuests = read('thang-tin-hoc-mobile/src/components/duo/DuoDailyQuestsCard.tsx');
  assert.match(webQuests, /Mở rương/);
  assert.match(webQuests, /Hoàn thành 3\/3 Nhiệm vụ hôm nay!/);
  assert.match(mobQuests, /Mở rương/);
  assert.match(mobQuests, /Hoàn thành 3\/3 Nhiệm vụ hôm nay!/);
});

test('Đợt 1 Checkout & Onboarding Polish: live QR countdown, deferred unlock guide, companionReadOnly IAP guard, DewPremiere survey gating, and FreeSurvey skip', () => {
  const webCheckout = read('client/src/components/student/courses/CourseEnrollmentModal.jsx');
  assert.match(webCheckout, /dewSound\.victory\(\)/);
  assert.match(webCheckout, /triggerDewHaptic\('complete'\)/);
  assert.match(webCheckout, /<DewSplashParticles active variant="crown"/);
  assert.match(webCheckout, /pendingUnlockDispatchRef/);
  assert.match(webCheckout, /(?:đang chờ|xác nhận|kích hoạt)/i);
  assert.match(webCheckout, /Phiên QR đã hết hạn/);

  const webPreview = read('client/src/components/student/courses/CoursePreviewModal.jsx');
  assert.match(webPreview, /Nội dung mở thêm khi đăng ký trọn khóa/);

  const mobCheckout = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewCourseEnrollmentModal.tsx');
  assert.match(mobCheckout, /companionReadOnly/);
  assert.match(mobCheckout, /restoreViaNativeStore/);
  const nativeIap = read('thang-tin-hoc-mobile/src/services/nativeIapService.ts');
  assert.match(nativeIap, /restoreMobileBillingPurchases/);
  assert.match(mobCheckout, /triggerDewHaptic\('complete'\)/);
  assert.doesNotMatch(mobCheckout, /VietQR|Chuyển khoản QR|Nhập mã kích hoạt|Tư vấn Zalo/);
  assert.doesNotMatch(mobCheckout, /Alert\.alert\('Kích hoạt thành công'/);
  assert.doesNotMatch(mobCheckout, /Alert\.alert\('Mở khóa thành công'/);

  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.match(rootNav, /surveyPending[\s\S]*?surveyDismissed/);

  const mobSurvey = read('thang-tin-hoc-mobile/src/components/FreePortalModals.tsx');
  assert.match(mobSurvey, /Cơ duyên nào đưa bạn đến với GiaSuTinHoc24h\?/);
  assert.match(mobSurvey, /Bỏ qua/);

  const mobPremiere = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewPremiere.tsx');
  assert.match(mobPremiere, /<DewScreenBackdrop \/>/);
  assert.match(mobPremiere, /<GiaSuTinHoc24hMascotAvatar/);
  assert.match(mobPremiere, /<DewButton/);
  assert.match(mobPremiere, /Bắt đầu học ngay/);
  assert.match(mobPremiere, /markDewPremiereSeen\(/);
});
