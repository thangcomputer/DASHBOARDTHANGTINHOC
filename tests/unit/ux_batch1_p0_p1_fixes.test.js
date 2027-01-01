const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Onboarding coordinator: prevents overlapping startup modals, adds skip & GiaSuTinHoc24h copy, and cleans CourseOnboardingModal', () => {
  const dashboardLayout = read('client/src/components/DashboardLayout.jsx');
  const activeCourseCtx = read('client/src/context/ActiveCourseContext.jsx');
  const freeSurvey = read('client/src/components/student/FreeSurveyModal.jsx');
  const onboardingModal = read('client/src/components/student/courses/CourseOnboardingModal.jsx');

  assert.match(dashboardLayout, /pathname\.includes\('\/xp-shop'\)\)\s*return\s*'Cửa hàng XP'/);
  assert.match(dashboardLayout, /session\?\.freePortal === true && session\?\.freeUnlocked !== true/);

  assert.match(activeCourseCtx, /subscribeLoginOverlays/);
  assert.match(activeCourseCtx, /addEventListener\('free-survey-done'/);
  assert.match(activeCourseCtx, /setLoginOverlay\('course-onboarding',\s*showOnboardingModal\)/);
  assert.match(activeCourseCtx, /!blockedByStartupModal/);
  assert.match(activeCourseCtx, /preferredTierStorageKey/);

  assert.match(freeSurvey, /handleSkip/);
  assert.match(freeSurvey, />\s*Bỏ qua\s*</);
  assert.match(freeSurvey, /Cơ duyên nào đưa bạn đến với GiaSuTinHoc24h\?/);

  assert.match(onboardingModal, /const active = tier\.key === displayTier/);
  assert.match(onboardingModal, /overflow-x-hidden overflow-y-auto/);
  assert.match(onboardingModal, /grid grid-cols-1 gap-2\.5/);
  assert.match(onboardingModal, /text-xs font-extrabold leading-snug/);
});

test('GiaSuTinHoc24h Dark Mode overrides cover canvases, cards, stepper, rings, quiz & lazy LoadingScreen', () => {
  const darkCss = read('client/src/styles/darkMode.css');
  const journey = read('client/src/components/student/dailyPractice/DewdropHorizontalJourney.jsx');
  const stepper = read('client/src/components/student/dailyPractice/DewdropStageStepper.jsx');
  const lockFile = read('client/src/components/student/dailyPractice/FreeFeatureLock.jsx');
  const loadingScreen = read('client/src/components/LoadingScreen.jsx');

  for (const selector of [
    'html[data-theme="dark"] [data-theme="giasutinhoc24h"]',
    '.dew-stepper-surface',
    '.dew-ring-bg',
    '.dew-quiz-canvas',
    '.dew-btn-white',
    '.dew-lock-surface',
    '.dew-lock-scrim',
  ]) {
    assert.ok(darkCss.includes(selector), `darkMode.css missing ${selector}`);
  }

  assert.ok(journey.includes('dew-stepper-surface'));
  assert.ok(stepper.includes('dew-ring-bg'));
  assert.ok(lockFile.includes('dew-lock-surface'));
  assert.ok(lockFile.includes('dew-lock-scrim'));
  assert.match(loadingScreen, /dark:bg-slate-950\/85/);
  assert.match(loadingScreen, /dark:text-slate-100/);
  assert.doesNotMatch(loadingScreen, /rgba\(248,\s*250,\s*252,\s*0\.72\)/);
});

test('VideoLessonWorkspace defaults null volume to 80 and guides paused checkpoint overlay clearly', () => {
  const workspace = read('client/src/components/student/dailyPractice/VideoLessonWorkspace.jsx');

  assert.match(workspace, /const raw = localStorage\.getItem\('dew_video_volume'\);\s*if \(raw !== null && raw !== ''\)/);
  assert.match(workspace, /Trả lời câu hỏi bên dưới để tiếp tục/);
  assert.match(workspace, /const blockingCheckpoint = !isPlaying/);
});

test('Unmapped courses are not given shared topics, and catalog tier URL personalization remains intact', () => {
  const dailyPractice = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  const stageHeader = read('client/src/components/student/dailyPractice/PathUnitStageHeader.jsx');
  const catalog = read('client/src/components/student/courses/StudentCoursesCatalogPage.jsx');

  assert.match(dailyPractice, /needsCourseTopicMapping/);
  assert.match(dailyPractice, /Chủ đề của khóa học chưa được cấu hình hoặc chưa có nội dung khả dụng/);
  assert.doesNotMatch(dailyPractice, /usingSharedStarterFallback/);
  assert.match(stageHeader, /!locked && !done && !activeAndStarted && doneSteps === 0 && rawCtaLabel === 'Tiếp tục học'[\s\S]*'Bắt đầu học'/);
  assert.match(catalog, /isPlaceholderHeroSlide/);
  assert.match(catalog, /Banner mới/);
  assert.match(catalog, /const tierParam = searchParams\.get\('tier'\);[\s\S]*setSelectedCategory\(tierParam\)/);
});

test('Navigation shortcuts, non-truncating search placeholder & Mobile bottom dock labels/lock badges', () => {
  const loginPage = read('client/src/components/LoginPage.jsx');
  const sidebar = read('client/src/components/AppSidebar.jsx');
  const searchAi = read('client/src/components/ui/DewHeaderSearchAI.jsx');

  assert.match(loginPage, /\/DANGNHAPMIENPHI\?mode=register/);
  assert.match(loginPage, /Đăng ký học thử miễn phí/);
  assert.doesNotMatch(
    sidebar,
    /key:\s*'daily-practice'[^\n]*hideInSidebar:\s*true/,
    'daily-practice must be visible in GiaSuTinHoc24h sidebar',
  );
  assert.match(sidebar, /pb-6 space-y-0\.5 overflow-y-auto/);
  assert.match(sidebar, /h-\[66px\].*dew-bottom-dock/);
  assert.match(sidebar, /locked && !\(tab\.badge > 0\)/);
  assert.match(searchAi, /Tìm bài học hoặc hỏi AI\.\.\./);
});

test('API client deduplicates startup GET requests and shares getWebSettingsCached', () => {
  const api = read('client/src/services/api.js');
  const loadingScreen = read('client/src/components/LoadingScreen.jsx');
  const sidebar = read('client/src/components/AppSidebar.jsx');
  const staffPopup = read('client/src/components/StaffPopup.jsx');
  const loginPage = read('client/src/components/LoginPage.jsx');
  const freePortal = read('client/src/components/FreePortalPage.jsx');

  assert.match(api, /SHORT_TTL_GET_PATHS/);
  assert.match(api, /export async function getWebSettingsCached/);
  assert.match(api, /clearShortTtlGetCache/);
  assert.doesNotMatch(api, /getStudentExamConfig:\s*async\s*\(\)\s*=>\s*\{\s*const res = await apiFetch\(`\/settings\/student-exam-config\?_=\$\{Date\.now\(\)\}`/);

  for (const [name, src] of [
    ['LoadingScreen.jsx', loadingScreen],
    ['AppSidebar.jsx', sidebar],
    ['StaffPopup.jsx', staffPopup],
    ['LoginPage.jsx', loginPage],
    ['FreePortalPage.jsx', freePortal],
  ]) {
    assert.ok(src.includes('getWebSettingsCached'), `${name} should use getWebSettingsCached`);
    assert.doesNotMatch(src, /fetch\([^)]*settings\/web/, `${name} must not call raw fetch(/settings/web)`);
  }
});
