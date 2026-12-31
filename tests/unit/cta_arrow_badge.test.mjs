import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const CTA_FILES = [
  'client/src/components/student/dailyPractice/AnswerFeedbackBanner.jsx',
  'client/src/components/student/dailyPractice/UnitStageChest.jsx',
  'client/src/components/student/dailyPractice/PracticeCompletionModal.jsx',
  'client/src/components/student/dailyPractice/PracticeReadyModal.jsx',
  'client/src/components/student/dailyPractice/DewdropStageStepper.jsx',
  'client/src/components/student/dailyPractice/PathView.jsx',
  'client/src/components/student/dailyPractice/StageUnlockBadgeModal.jsx',
  'client/src/components/student/dailyPractice/StreakCelebrationModal.jsx',
  'client/src/components/student/courses/CoursePreviewModal.jsx',
  'client/src/components/ai/SidebarAIPlanCard.jsx',
  'client/src/components/ai/AIPackagesView.jsx',
  'client/src/components/lms/LessonAiAssistantPanel.jsx',
  'client/src/components/ui/AiUsageIndicator.jsx',
  'client/src/components/StudentTrainingLMS.jsx',
  'client/src/components/FreePortalPage.jsx',
  'client/src/components/student/LmsGoalMergedCard.jsx',
  'client/src/components/admin/tabs/AdminOverviewTab.jsx',
  'client/src/components/admin/giaSuTinHoc24hClasses/GiaSuTinHoc24hCatalogUiEditor.jsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/MobileAnswerFeedback.tsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/UnitStageChest.tsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/AchievementPopup.tsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropStageStepper.tsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/DailyPracticeSideCards.tsx',
  'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewAiPlanCard.tsx',
  'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewAiPackagesModal.tsx',
  'thang-tin-hoc-mobile/src/components/subscription/SubscriptionRenew.tsx',
  'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx',
  'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx',
];

const FORBIDDEN_CTA_ARROW_RE = /(?:Continue|Tiếp tục|Got it, continue|Đã hiểu, tiếp tục|Bấm nhận quà|Tuyệt vời, tiếp tục|Làm lại ngay|Tiếp tục học|Vượt chặng|Mở khóa chặng|Mở khóa Chặng|Vào Chặng mới|Vào ôn ngay|Vào kiểm tra ngay|Vào học ngay|Ôn sớm ngay|Tiếp tục chinh phục|Đăng ký mở toàn bộ|Nâng cấp không giới hạn|Nâng cấp gói|Đăng ký khóa học|Vào Luyện tập ngay|Tự luyện 15 phút ngay|Đăng nhập LMS tại đây|Thiết bị & 2FA OTP|Sau)\s*→|←\s*(?:Trước|Sửa SĐT)/;

test('Web and Mobile CtaArrowBadge components exist and replace raw Unicode button arrows across CTA files', () => {
  const webBadge = read('client/src/components/ui/CtaArrowBadge.jsx');
  const mobileBadge = read('thang-tin-hoc-mobile/src/components/ui/CtaArrowBadge.tsx');
  assert.ok(webBadge.includes('rounded-full') && webBadge.includes('<svg'), 'Web CtaArrowBadge must render circular SVG arrow');
  assert.ok(mobileBadge.includes('Svg') && mobileBadge.includes('Path'), 'Mobile CtaArrowBadge must render circular SVG arrow');

  for (const rel of CTA_FILES) {
    const src = read(rel);
    assert.ok(src.includes('CtaArrowBadge'), `${rel} must use CtaArrowBadge`);
    assert.doesNotMatch(src, FORBIDDEN_CTA_ARROW_RE, `${rel} must not contain raw Unicode → / ← on CTA buttons`);
  }

  for (const dataFile of ['client/src/data/aiPackagesData.js', 'thang-tin-hoc-mobile/src/data/aiPackagesData.ts']) {
    assert.doesNotMatch(read(dataFile), /→/, `${dataFile} must not include raw → in ctaLabel`);
  }
});
