'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('P1-1: haptics decoupled from sound & tactile spring motion added across core controls', () => {
  const gameSounds = read('thang-tin-hoc-mobile/src/components/dailyPractice/useGameSounds.ts');
  assert.ok(gameSounds.includes('if (!isHapticsEnabled()) return;'));
  assert.equal(gameSounds.includes('if (!mobileSoundEnabledCache) return;'), false);

  const dewBtn = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewButton.tsx');
  assert.ok(dewBtn.includes('pressAnim'));
  assert.ok(dewBtn.includes('flat = true'));
  assert.ok(dewBtn.includes('hasGloss: true'));

  const feedback = read('thang-tin-hoc-mobile/src/components/dailyPractice/MobileAnswerFeedback.tsx');
  assert.ok(feedback.includes('mascotBounce'));
  assert.ok(feedback.includes('styles.dewCheckCircle, { transform: [{ scale: checkPop }] }'));
  assert.ok(feedback.includes('styles.dewOkXpBadge, { transform: [{ scale: xpPop }] }'));

  const achievement = read('thang-tin-hoc-mobile/src/components/dailyPractice/AchievementPopup.tsx');
  assert.ok(achievement.includes('AchievementConfettiBurst'));
  assert.ok(achievement.includes('starAnims'));
  assert.ok(achievement.includes('statAnims'));

  const dpScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(dpScreen.includes('questionSlide'));
  assert.ok(dpScreen.includes('progressPulse'));

  const streakModal = read('thang-tin-hoc-mobile/src/components/dailyPractice/StreakCelebrationModal.tsx');
  assert.ok(streakModal.includes('flamePulse'));
  assert.ok(streakModal.includes('dayAnims'));
  assert.ok(streakModal.includes('displayStreak'));

  const unlockBanner = read('thang-tin-hoc-mobile/src/components/dailyPractice/LevelUnlockBanner.tsx');
  assert.ok(unlockBanner.includes('enterAnim'));
  assert.ok(unlockBanner.includes('sparklePulse'));
  assert.ok(unlockBanner.includes("triggerMobileHaptic('celebration')"));

  const chest = read('thang-tin-hoc-mobile/src/components/dailyPractice/UnitStageChest.tsx');
  assert.ok(chest.includes('chestShakeX'));
  assert.ok(chest.includes("triggerDewHaptic('medium')"));
  assert.ok(chest.includes("triggerDewHaptic('celebration')"));
});

test('P1-2: onboarding simplified (no Age input & discreet teacher link) and jargon removed', () => {
  const login = read('thang-tin-hoc-mobile/src/screens/LoginScreen.tsx');
  assert.equal(login.includes('accessibilityLabel="Tuổi"'), false);
  assert.equal(login.includes('Tuổi hợp lệ từ 10 đến 80'), false);
  // Mẫu "Đỏ thương hiệu" (12/2026): chọn Học viên / Giảng viên ngay đầu form, mỗi vai trò đọc được bằng trình đọc màn hình.
  assert.match(login, /styles\.roleSwitch\}[^>]*accessibilityRole="tablist"/);
  assert.match(login, /accessibilityRole="tab"\s+accessibilityState=\{\{ selected: active \}\}/);
  assert.ok(login.includes('Đăng nhập dành cho Giảng viên'));
  assert.ok(login.includes("t('Đăng nhập dành cho Giảng viên', 'Sign in for Teachers')"));

  for (const rel of [
    'thang-tin-hoc-mobile/src/data/aiPackagesData.ts',
    'client/src/data/aiPackagesData.js',
    'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewAiPackagesModal.tsx',
    'client/src/components/ai/AIPackagesView.jsx',
  ]) {
    const src = read(rel);
    for (const jargon of ['Model Nhanh', 'Model Mạnh', 'Gemini Flash', 'Gemini Pro', 'Chính sách Fair-Use', 'fallback nâng cao']) {
      assert.equal(src.includes(jargon), false, `${rel} still contains ${jargon}`);
    }
  }

  const freePortal = read('client/src/components/FreePortalPage.jsx');
  assert.equal(freePortal.includes('Đăng nhập LMS tại đây'), false);

  const dpScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.equal(dpScreen.includes('Hết XP free'), false);
  assert.equal(dpScreen.includes('XP ròng lượt này'), false);
  assert.equal(dpScreen.includes('SHARE THÀNH TÍCH'), false);

  const dewPremiere = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewPremiere.tsx');
  assert.equal(dewPremiere.includes('Ví XP hôm nay'), false);
  assert.equal(dewPremiere.includes('ví XP'), false);
});

test('P1-3: zero mixed SHARE/Unlimited labels and zero raw Unicode emojis in audited UI chrome', () => {
  for (const rel of [
    'thang-tin-hoc-mobile/src/components/ShareAchievementModal.tsx',
    'thang-tin-hoc-mobile/src/components/dailyPractice/AchievementPopup.tsx',
    'thang-tin-hoc-mobile/src/components/dailyPractice/Celebration.tsx',
    'thang-tin-hoc-mobile/src/screens/CertPrepScreens.tsx',
    'thang-tin-hoc-mobile/src/screens/StudentExamScreen.tsx',
    'client/src/components/student/dailyPractice/DailyPracticePage.jsx',
    'client/src/components/student/certPrep/CertPrepResultSummary.jsx',
    'client/src/components/student/lessonPractice/LessonPracticePlayerPage.jsx',
    'client/src/components/student/StudentQuizExamRoom.jsx',
  ]) {
    const src = read(rel);
    assert.equal(src.includes('SHARE THÀNH TÍCH'), false, `${rel} has SHARE THÀNH TÍCH`);
    assert.equal(src.includes('SHARE KẾT QUẢ'), false, `${rel} has SHARE KẾT QUẢ`);
    assert.equal(/label="SHARE"/.test(src), false, `${rel} has label="SHARE"`);
  }

  for (const rel of [
    'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewAiPlanCard.tsx',
    'thang-tin-hoc-mobile/src/components/dailyPractice/DailyPracticeHero.tsx',
    'client/src/components/ai/SidebarAIPlanCard.jsx',
  ]) {
    assert.equal(/'Unlimited'|\bUnlimited\b(?!')/.test(read(rel).replace(/isPaidUnlimited/g, '')), false, `${rel} still contains Unlimited pill`);
  }

  assert.equal(read('thang-tin-hoc-mobile/src/components/LanguageSwitcher.tsx').includes('🌐'), false);
  assert.equal(read('thang-tin-hoc-mobile/src/components/LanguageSwitcher.tsx').includes('🇻🇳'), false);
  assert.equal(read('thang-tin-hoc-mobile/src/components/ThemeSwitcherCard.tsx').includes('🌓'), false);
  assert.equal(read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx').includes('👨 Nam'), false);
  assert.equal(read('client/src/components/StudentProfileUpdateModal.jsx').includes('👨 Nam'), false);
  assert.equal(read('thang-tin-hoc-mobile/src/components/dailyPractice/AchievementPopup.tsx').includes('🌿'), false);
  assert.equal(read('thang-tin-hoc-mobile/src/screens/VideoLessonTabs.tsx').includes('📌 Quan trọng'), false);
  assert.equal(read('thang-tin-hoc-mobile/src/screens/StudentCoursesScreen.tsx').includes('Đã sở hữu ✓'), false);
});
