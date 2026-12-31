const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const MOBILE_SRC = path.join(ROOT, 'thang-tin-hoc-mobile', 'src');

function readMobile(relPath) {
  return fs.readFileSync(path.join(MOBILE_SRC, relPath), 'utf8');
}

test('GiaSuTinHoc24h mobile UI kit primitives and modals exist with collision-safe SVG IDs', () => {
  const requiredFiles = [
    'components/giasutinhoc24h/DewGradientFill.tsx',
    'components/giasutinhoc24h/DewButton.tsx',
    'components/giasutinhoc24h/DewCard.tsx',
    'components/giasutinhoc24h/DewWaterOrb.tsx',
    'components/giasutinhoc24h/DewScreenBackdrop.tsx',
    'components/giasutinhoc24h/DewCourseEnrollmentModal.tsx',
    'components/giasutinhoc24h/DewAiPlanCard.tsx',
    'components/giasutinhoc24h/DewAiPackagesModal.tsx',
    'theme/giaSuTinHoc24hTokens.ts',
    'utils/giaSuTinHoc24hTheme.ts',
    'services/giaSuTinHoc24hClassApi.ts',
    'data/aiPackagesData.ts',
    'hooks/useAiQuota.ts',
  ];

  for (const rel of requiredFiles) {
    assert.equal(fs.existsSync(path.join(MOBILE_SRC, rel)), true, `Missing ${rel}`);
  }

  for (const svgComponent of ['components/giasutinhoc24h/DewGradientFill.tsx', 'components/giasutinhoc24h/DewWaterOrb.tsx']) {
    const src = readMobile(svgComponent);
    assert.match(src, /useId\s*\(/, `${svgComponent} must use React.useId() for SVG gradient IDs`);
  }

  const gradSrc = readMobile('components/giasutinhoc24h/DewGradientFill.tsx');
  assert.match(gradSrc, /viewBox="0 0 100 100"/, 'DewGradientFill.tsx must use viewBox="0 0 100 100" for native scaling');
  assert.match(gradSrc, /parseColorWithAlpha/, 'DewGradientFill.tsx must split alpha into stopOpacity for native');
  assert.doesNotMatch(gradSrc, /rx=\{borderRadius\}/, 'DewGradientFill.tsx must clip pills via View instead of SVG rx/ry');

  const duoBtnSrc = readMobile('components/duo/DuoButton.tsx');
  assert.match(duoBtnSrc, /!disableDewStyle/, 'DuoButton.tsx must delegate to DewButton unless disableDewStyle is set');
  assert.match(duoBtnSrc, /<DewButton/, 'DuoButton.tsx must delegate to DewButton for DewSkill accounts');

  const uiBtnSrc = readMobile('components/ui.tsx');
  assert.match(uiBtnSrc, /useIsGiaSuTinHoc24hAccount/, 'ui.tsx must detect DewSkill student accounts');
  assert.match(uiBtnSrc, /<DewButton/, 'ui.tsx PrimaryButton must delegate to DewButton for DewSkill accounts');
});

test('GiaSuTinHoc24h mobile services expose full Web API and realtime socket parity', () => {
  const classApi = readMobile('services/giaSuTinHoc24hClassApi.ts');
  for (const endpoint of [
    '/dewskill-classes/my-visible',
    '/dewskill-classes/catalog-ui',
    '/dewskill-classes/my/checkout',
    '/dewskill-classes/my/redeem-code',
    '/dewskill-classes/my/payment-sessions/',
    '/dewskill-classes/my/purchase-history',
  ]) {
    assert.equal(classApi.includes(endpoint), true, `giaSuTinHoc24hClassApi.ts missing endpoint ${endpoint}`);
  }

  const aiApi = readMobile('services/aiSupportApi.ts');
  for (const token of [
    '/ai-support/packages',
    '/ai-support/packages/checkout',
    '/ai-support/packages/session/',
    '/ai-support/packages/simulate-paid',
    'AI_PLAN_UPDATED_EVENT',
    'OPEN_AI_PACKAGES_EVENT',
    'openAiPackagesModal',
  ]) {
    assert.equal(aiApi.includes(token), true, `aiSupportApi.ts missing ${token}`);
  }

  const socketSrc = readMobile('services/socketService.ts');
  for (const evt of [
    'AI_PACKAGE_PAID',
    'GIASUTINHOC24H_CLASS_PAID',
    'GIASUTINHOC24H_CLASS_EXPIRED',
    'GIASUTINHOC24H_CATALOG_UI_UPDATED',
  ]) {
    assert.equal(socketSrc.includes(evt), true, `socketService.ts missing event ${evt}`);
  }
});

test('DewCourseEnrollmentModal enforces Store-compliant Companion/IAP mode with zero VietQR or external checkout', () => {
  const modalSrc = readMobile('components/giasutinhoc24h/DewCourseEnrollmentModal.tsx');
  for (const expectedText of [
    'companionReadOnly',
    'Đồng bộ quyền truy cập',
    'Liên hệ hỗ trợ',
    'Đồng bộ quyền đã có',
    'Khôi phục giao dịch mua',
    'STORE_TERMS_URL',
    'STORE_PRIVACY_URL',
    'cleanCourseShortTitle',
  ]) {
    assert.equal(modalSrc.includes(expectedText), true, `DewCourseEnrollmentModal.tsx missing "${expectedText}"`);
  }
  assert.match(modalSrc, /!companionReadOnly \? \([\s\S]*?styles\.benefitsList/);
  assert.ok(modalSrc.includes('Quyền khóa học được đồng bộ theo tài khoản của bạn.'));
  assert.ok(!modalSrc.includes('Cần trợ giúp về khóa học hoặc quyền truy cập?'));
  assert.ok(modalSrc.includes("navigationRef.navigate('Support')"), 'Companion flow opens in-app support');
  for (const forbidden of ['Chuyển khoản QR', 'Nhập mã kích hoạt', 'Số tài khoản', 'Tư vấn Zalo', 'VietQR']) {
    assert.equal(modalSrc.includes(forbidden), false, `DewCourseEnrollmentModal.tsx must not contain "${forbidden}"`);
  }
});

test('GiaSuTinHoc24h theme and APIs are strictly isolated to GiaSuTinHoc24h student accounts', () => {
  const themeUtil = readMobile('utils/giaSuTinHoc24hTheme.ts');
  assert.match(themeUtil, /isGiaSuTinHoc24hAccount/);
  assert.match(themeUtil, /isFreePortalMenu/);
  assert.match(themeUtil, /role !== 'student'/);

  const rootNav = readMobile('navigation/RootNavigator.tsx');
  assert.match(rootNav, /isFreePortalMenu/);
  assert.doesNotMatch(rootNav, /<SubscriptionStatusCard compact variant="drawer" \/>/);

  const homeSrc = readMobile('screens/HomeScreen.tsx');
  assert.match(homeSrc, /<DewScreenBackdrop/);
  assert.doesNotMatch(homeSrc, /<DewAiPlanCard/, 'HomeScreen must hide Trợ lý AI DewSkill card on Overview');
  assert.match(rootNav, /<DewAiPlanCard/, 'RootNavigator drawer must keep DewAiPlanCard');

  const featureSrc = readMobile('screens/FeatureScreens.tsx');
  assert.match(featureSrc, /\{!isTeacher \? <DewScreenBackdrop/);

  const uiSrc = readMobile('components/ui.tsx');
  assert.match(uiSrc, /styles\.brandingTopBarDew/);
  assert.match(uiSrc, /styles\.topBarActionDew/);

  const quickAiSrc = readMobile('components/QuickAiPopupModal.tsx');
  assert.match(quickAiSrc, /AI_PLAN_UPDATED_EVENT/);
  assert.match(quickAiSrc, /SOCKET_EVENTS\.AI_PACKAGE_PAID/);
  assert.match(quickAiSrc, /isDewStudent \?/);
});

test('Daily Practice GiaSuTinHoc24h sync parity components and screen wiring exist', () => {
  const dpComponents = [
    'components/dailyPractice/DewdropStageStepper.tsx',
    'components/dailyPractice/DewdropHorizontalJourney.tsx',
    'components/dailyPractice/StageNodePopover.tsx',
    'components/dailyPractice/DropletExercisesPanel.tsx',
  ];
  for (const rel of dpComponents) {
    assert.equal(fs.existsSync(path.join(MOBILE_SRC, rel)), true, `Missing ${rel}`);
  }

  const stepperSrc = readMobile('components/dailyPractice/DewdropStageStepper.tsx');
  assert.match(stepperSrc, /useId\s*\(/, 'DewdropStageStepper must sanitize useId() for SVG gradients/clipPaths');

  const dpApi = readMobile('services/dailyPracticeApi.ts');
  assert.match(dpApi, /submitExercise/, 'dailyPracticeApi.ts must expose submitExercise()');
  assert.match(dpApi, /studyXpTotal/, 'dailyPracticeApi.ts must type studyXpTotal on DpStats');

  const heroSrc = readMobile('components/dailyPractice/DailyPracticeHero.tsx');
  assert.match(heroSrc, /Hỗ trợ AI/, 'DailyPracticeHero must include Hỗ trợ AI tile in DewSkill path mode');
  assert.match(heroSrc, /XP Học tập/, 'DailyPracticeHero must include XP Học tập tile in DewSkill path mode');
  assert.doesNotMatch(heroSrc, /đúng \+5 XP · sai −5 XP/);
  assert.match(heroSrc, /flat\s+disabled=\{primaryDisabled\}/, 'DailyPracticeHero CTAs must use flat buttons');
  assert.match(heroSrc, /icon=\{<Play size=\{16\} color="#FFFFFF" fill="#FFFFFF" \/>\}/, 'Study CTA must use a play icon');

  const questionsSrc = readMobile('components/dailyPractice/Questions.tsx');
  assert.match(questionsSrc, /dewShadows/, 'Questions.tsx must style DewSkill frosted option pills via dewShadows');

  const screenSrc = readMobile('screens/DailyPracticeScreen.tsx');
  assert.match(screenSrc, /DewdropHorizontalJourney/, 'DailyPracticeScreen must render DewdropHorizontalJourney for DewSkill');
  assert.match(screenSrc, /StageNodePopover/, 'DailyPracticeScreen must render StageNodePopover for DewSkill');
  assert.match(screenSrc, /giaSuTinHoc24hClassApi\.myVisible/, 'DailyPracticeScreen must load enrolled DewSkill courses via myVisible()');
  assert.match(screenSrc, /VietnamJourneyStage/, 'DailyPracticeScreen must preserve VietnamJourneyStage for non-DewSkill paths');
  assert.match(screenSrc, /enrolledCourses\.length > 1/, 'DailyPracticeScreen should only show Course Switcher bar when 2+ courses are enrolled');
  assert.match(screenSrc, /isWide \?/, 'DailyPracticeScreen must gate right-column DailyPracticeGoalPanel to wide screens so mobile avoids duplicating goal cards');
  assert.match(screenSrc, /compact\s+spaced=/, 'DailyPracticeScreen must render compact SpacedReviewCard on narrow mobile');

  const homeSrc = readMobile('screens/HomeScreen.tsx');
  assert.match(homeSrc, /dewStudentScreen/, 'HomeScreen must use transparent dewStudentScreen style so DewScreenBackdrop stays visible');
  assert.match(homeSrc, /dewTopStack/, 'HomeScreen must render separate greeting dewHeroCard and dewHeroResumeBox matching Web App');
  assert.match(homeSrc, /dewHeroResumeBox/, 'HomeScreen must render HỌC TIẾP 1 CHẠM card below DewSkill greeting card');
  assert.match(homeSrc, /Đăng ký thêm khóa/, 'HomeScreen must render Đăng ký thêm khóa CTA matching Web Overview');
  assert.match(homeSrc, /Lịch học hôm nay/, 'HomeScreen must render Lịch học hôm nay section matching Web Overview');
  assert.match(homeSrc, /Việc cần làm hôm nay/, 'HomeScreen must render Việc cần làm hôm nay card matching Web Overview');
  assert.match(homeSrc, /<DuoDailyQuestsCard[\s\S]*?dewdropStyle/, 'HomeScreen must render DuoDailyQuestsCard with dewdropStyle matching Web Overview');

  assert.match(screenSrc, /dewUnitHeaderFooter/, 'DailyPracticeScreen UnitStageHeader must stack CTA cleanly on footer to avoid clipping');
  assert.match(screenSrc, /dewMobileTopBar/, 'DailyPracticeScreen must render compact 1-row DewSkill mobile top bar');
  assert.match(screenSrc, /dewMobileStageHeroCard/, 'DailyPracticeScreen must render unified stage hero for unlocked and locked units');
  assert.match(screenSrc, /dewStagePreviewBtn/, 'DailyPracticeScreen must render Xem trước preview button inside locked stage banner footer');

  const webPathView = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/student/dailyPractice/PathView.jsx'),
    'utf8',
  );
  assert.match(webPathView, /expandedLockedIds/, 'Web PathView must collapse locked units under unified stage banner preview');

  const webStageHeader = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/student/dailyPractice/PathUnitStageHeader.jsx'),
    'utf8',
  );
  assert.match(webStageHeader, /<DewMascotCoachAvatar|<GiaSuTinHoc24hMascotAvatar|<Mascot/, 'Web PathUnitStageHeader must place 3D Mascot in mobile glossy hero card');

  const webSidebar = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/AppSidebar.jsx'),
    'utf8',
  );
  assert.match(
    webSidebar,
    /cms-mobile-bottom-nav\s+cms-mobile-bottom-nav--dock/,
    'Web AppSidebar must render docked GiaSuTinHoc24h mobile bottom bar',
  );
  assert.match(webSidebar, /grid-cols-5/, 'Web AppSidebar DewSkill mobile bar must use 5-column grid');
  assert.match(webSidebar, /cms-mobile-bottom-nav__label/, 'Web AppSidebar DewSkill mobile labels must stay clean without clipping');

  const webOverview = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/student/StudentOverviewTab.jsx'),
    'utf8',
  );
  assert.match(webOverview, /<DewMascotCoachAvatar|<GiaSuTinHoc24hMascotAvatar|<Mascot/, 'Web StudentOverviewTab must render 3D Mascot in mobile DewSkill greeting');
  assert.match(webOverview, /HỌC TIẾP 1 CHẠM/, 'Web StudentOverviewTab must render HỌC TIẾP 1 CHẠM resume card on mobile');
  assert.match(webOverview, /(?:bg-(?:red|emerald)-600|bg-\[#DC2626\])/, 'Web StudentOverviewTab must style HỌC TIẾP 1 CHẠM bar with a calm brand token');
  assert.match(webOverview, /overflow-x-auto pb-2 snap-x/, 'Web StudentOverviewTab must render horizontal snap carousel for Khóa học của tôi on mobile');
  assert.doesNotMatch(webOverview, /Trợ lý AI DewSkill/, 'Web StudentOverviewTab must hide Trợ lý AI DewSkill card on Overview');
  assert.doesNotMatch(webOverview, /DewAiRobotIcon/, 'Web StudentOverviewTab must not retain unused DewAiRobotIcon');
  const sidebarAiPlanPath = path.resolve(__dirname, '../../client/src/components/ai/SidebarAIPlanCard.jsx');
  assert.equal(fs.existsSync(sidebarAiPlanPath), true, 'ai/SidebarAIPlanCard.jsx must remain intact for sidebar');

  assert.match(homeSrc, /<DewMascotCoachAvatar|<GiaSuTinHoc24hMascotAvatar|<Mascot/, 'Mobile HomeScreen must render 3D Mascot inside dewHeroCard');
  assert.match(homeSrc, /getMobileCourseSubjectVisual/, 'Mobile HomeScreen must render 3D subject icons inside Khóa học của tôi cards');
  assert.match(homeSrc, /dewHeroMascotWrap/, 'Mobile HomeScreen must position Mascot at top-right of dewHeroCard');

  const aiPlanCardSrc = readMobile('components/giasutinhoc24h/DewAiPlanCard.tsx');
  assert.match(aiPlanCardSrc, /DewAiRobotSvg/, 'DewAiPlanCard must render crisp SVG AI Robot inside emerald badge');
  assert.match(aiPlanCardSrc, /cardIconForeground/, 'DewAiPlanCard must layer icon foreground above DewGradientFill');

  const navSrc = readMobile('navigation/RootNavigator.tsx');
  assert.match(navSrc, /navItemDewClean/, 'RootNavigator must remove boxy square tab borders in DewSkill bottom nav');
  assert.match(navSrc, /navLabelDew/, 'RootNavigator must give DewSkill tab labels roomy lineHeight without clipping');

  const msgSrc = readMobile('screens/MessageScreens.tsx');
  assert.match(msgSrc, /useIsGiaSuTinHoc24hAccount/, 'MessageScreens must isolate DewSkill 3D droplet filters and backdrop');
  assert.match(msgSrc, /filterChipDew/, 'MessageScreens must render DewButton filter pills (Tất cả / Giảng viên / Nhóm) for DewSkill');
  assert.match(msgSrc, /infoCardDew/, 'MessageScreens must style Info & Report Violation modals in 3D Dewdrop for DewSkill');

  const alertHostSrc = readMobile('components/AppAlertHost.tsx');
  assert.match(alertHostSrc, /DewGradientFill/, 'AppAlertHost must render DewGradientFill accent in Alert/Confirm popups');
  assert.match(alertHostSrc, /<DewButton/, 'AppAlertHost must render DewButton actions for popups');

  const webModal = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/utils/Modal.jsx'),
    'utf8',
  );
  assert.match(webModal, /getGiaSuTinHoc24hThemeAttr/, 'Web Modal.jsx must isolate DewSkill modal theme');
  assert.match(webModal, /dew-btn-primary/, 'Web Modal.jsx must render flat branded buttons for DewSkill accounts');

  const webInbox = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/Inbox.jsx'),
    'utf8',
  );
  assert.match(
    webInbox,
    /isFreePortalStudent \|\| getGiaSuTinHoc24hThemeAttr\(currentUser\) === 'giasutinhoc24h'/,
    'Web Inbox must apply GiaSuTinHoc24h 3D droplet filters for GiaSuTinHoc24h student accounts',
  );

  const stepperCheck = readMobile('components/dailyPractice/DewdropStageStepper.tsx');
  assert.match(stepperCheck, /mobileTimelineList/, 'DewdropStageStepper must render Crystal Roadmap Timeline on mobile without clipping nodes');
  assert.match(stepperCheck, /DewdropMiniIcon/, 'DewdropStageStepper must render 3D mini crystal droplets in mobile timeline');
  assert.match(stepperCheck, /decorative\s*\n\s*\/>/, 'DewdropStageStepper must render decorative DewButton inside Pressable card to avoid nested <button>');
  assert.match(stepperCheck, /miniLiquidWrap/, 'DewdropMiniIcon must layer liquid SVG above ring Circle so droplets stay vibrant');
  assert.match(stepperCheck, /borderLeftWidth:\s*2/, 'DewdropStageStepper must render visible vertical rail connectors between droplets');
  assert.match(stepperCheck, /#2563EB/, 'DewdropStageStepper active droplet theme must sync royal blue accents with Web');

  const mobPopover = readMobile('components/dailyPractice/StageNodePopover.tsx');
  assert.match(mobPopover, /nấc chinh phục/, 'Mobile StageNodePopover must render Web 3-tier nấc chinh phục view');
  assert.match(mobPopover, /FlameDropletIcon/, 'Mobile StageNodePopover must render FlameDropletIcon on active tier');
  assert.match(mobPopover, /Làm ngay/, 'Mobile StageNodePopover must launch unlocked tier in 1 tap with Làm ngay');
  assert.match(mobPopover, /Ôn lại/, 'Mobile StageNodePopover must launch completed tier in 1 tap with Ôn lại');

  assert.match(screenSrc, /isStudyFirstNode/, 'Mobile DailyPracticeScreen must match Web toggleHub study/clipboard MilestoneHubModal behavior');
  assert.match(screenSrc, /<VideoLessonWorkspace/, 'Mobile DailyPracticeScreen must open VideoLessonWorkspace for DewSkill Học bài matching Web');
  const mobWorkspace = readMobile('components/dailyPractice/VideoLessonWorkspace.tsx');
  assert.match(mobWorkspace, /Tóm tắt nội dung bài học/, 'Mobile VideoLessonWorkspace must render Tóm tắt nội dung bài học card');
  assert.match(mobWorkspace, /Câu hỏi kiểm tra nhanh/, 'Mobile VideoLessonWorkspace must render Câu hỏi kiểm tra nhanh card');
  assert.match(mobWorkspace, /answerVideoCheck/, 'Mobile VideoLessonWorkspace must call answerVideoCheck API');
  assert.match(mobWorkspace, /completeSection/, 'Mobile VideoLessonWorkspace must sync completeSection API on completion');
  assert.match(mobWorkspace, /Sang Vòng 2: Luyện tập/, 'Mobile VideoLessonWorkspace must offer Sang Vòng 2: Luyện tập CTA');

  const dewBtnSrc = readMobile('components/giasutinhoc24h/DewButton.tsx');
  assert.match(dewBtnSrc, /decorative\?:\s*boolean;/, 'DewButton must expose decorative prop');
  assert.match(dewBtnSrc, /if\s*\(decorative\)/, 'DewButton must render View instead of Pressable when decorative=true');

  const aiArtSrc = readMobile('components/ai/aiSearchArt.tsx');
  assert.match(aiArtSrc, /useId\s*\(/, 'aiSearchArt must use React.useId() for SVG gradient IDs');
  assert.doesNotMatch(aiArtSrc, /const\s+SQ_GRAD\s*=/, 'aiSearchArt must not hardcode static SQ_GRAD ID');

  const aiBtnSrc = readMobile('components/ai/AiSearchHeaderButton.tsx');
  assert.match(aiBtnSrc, /<Search\b/, 'AiSearchHeaderButton must render Search icon without colliding inline SVG IDs');
  assert.doesNotMatch(aiBtnSrc, /const\s+BADGE_GRAD\s*=/, 'AiSearchHeaderButton must not hardcode static BADGE_GRAD ID');

  function collectMobileTsFiles(dir) {
    let files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files = files.concat(collectMobileTsFiles(fullPath));
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
    return files;
  }

  for (const filePath of collectMobileTsFiles(MOBILE_SRC)) {
    const content = fs.readFileSync(filePath, 'utf8');
    assert.doesNotMatch(
      content,
      /useNativeDriver:\s*true\b/,
      `${path.relative(MOBILE_SRC, filePath)} must guard useNativeDriver with Platform.OS !== 'web'`,
    );
  }
});

test('Header AI pill, Resources, and Exam Room match Mobile DewSkill upgrades', () => {
  const aiBtnSrc = readMobile('components/ai/AiSearchHeaderButton.tsx');
  assert.match(aiBtnSrc, /Platform\.OS === 'web'/, 'AiSearchHeaderButton must use CSS linear-gradient on Web so AI pill never loses gradient across tabs');

  const webAiPill = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/ui/AiSearchPillButton.jsx'),
    'utf8',
  );
  assert.match(webAiPill, /ai-search-pill-btn__badge\s+dew-btn-primary/, 'Web AiSearchPillButton must apply dew-btn-primary across all accounts');

  const dewCss = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/styles/giasutinhoc24h-dewdrop.css'),
    'utf8',
  );
  assert.match(dewCss, /\.ai-search-pill-btn__badge\.dew-btn-primary/, 'giasutinhoc24h-dewdrop.css must style AI badge explicitly');

  const featureSrc = readMobile('screens/FeatureScreens.tsx');
  assert.match(featureSrc, /DewMascotFolderHero/, 'Mobile StudentResourcesScreen must include 3D Mascot + Folder empty hero');
  assert.match(featureSrc, /Chưa có tài liệu cho lớp này/, 'Mobile StudentResourcesScreen must show DewSkill empty title');
  assert.match(featureSrc, /Vào Luyện tập ngay/, 'Mobile StudentResourcesScreen must include CTA to DailyPractice');
  assert.match(featureSrc, /isDewStudent[\s\S]*Tài liệu[\s\S]*Bài tập/, 'Mobile StudentResourcesScreen must restrict DewSkill tabs to Tài liệu and Bài tập');

  const webTraining = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/StudentTrainingLMS.jsx'),
    'utf8',
  );
  assert.match(webTraining, /t\.key === 'software' \? 'hidden md:flex'/, 'Web StudentTrainingLMS must hide Phần mềm tab on Mobile DewSkill');
  assert.match(webTraining, /Chưa có tài liệu cho lớp này/, 'Web StudentTrainingLMS must show DewSkill empty card');
  assert.match(webTraining, /Vào Luyện tập ngay/, 'Web StudentTrainingLMS must navigate to /student/daily-practice');

  const examMobileSrc = readMobile('screens/StudentExamScreen.tsx');
  for (const label of [
    'Phòng thi & Luyện đề',
    'Bài kiểm tra chủ đề',
    'Luyện thi MOS / IC3',
    'Bảng điểm & Chứng nhận',
    'Thi thực hành chứng nhận hỗ trợ đầy đủ trên máy tính',
  ]) {
    assert.equal(examMobileSrc.includes(label), true, `StudentExamScreen.tsx missing "${label}"`);
  }

  const webExamSrc = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/StudentExamRoom.jsx'),
    'utf8',
  );
  for (const label of [
    'Bài kiểm tra chủ đề',
    'Luyện thi MOS / IC3',
    'Bảng điểm &amp; Chứng nhận',
    'Thi thực hành chứng nhận hỗ trợ đầy đủ trên máy tính',
    'hidden md:block',
  ]) {
    assert.equal(webExamSrc.includes(label), true, `StudentExamRoom.jsx missing "${label}"`);
  }
});

test('All 10 Mobile GiaSuTinHoc24h screens & shell upgrades preserve parity and isolation', () => {
  const navSrc = readMobile('navigation/RootNavigator.tsx');
  assert.match(navSrc, /outlineStyle:\s*'none'/, 'StudentFiveTabBar must suppress black browser focus outline on Web');
  assert.match(navSrc, /navItemDewActive/, 'StudentFiveTabBar must apply soft emerald background on active DewSkill tab');

  const webSidebar = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/AppSidebar.jsx'),
    'utf8',
  );
  assert.match(webSidebar, /focus-visible:ring-0/, 'Web DewSkill sidebar must suppress focus ring');
  assert.match(webSidebar, /border-0/, 'Web DewSkill mobile bottom bar must suppress borders');

  const homeSrc = readMobile('screens/HomeScreen.tsx');
  assert.match(homeSrc, /Laptop/, 'Mobile HomeScreen must differentiate Lớp 3 icon from Lớp 1–2');
  assert.match(homeSrc, /BookOpen/, 'Mobile HomeScreen must differentiate Lớp 4 icon');

  const featureSrc = readMobile('screens/FeatureScreens.tsx');
  assert.match(featureSrc, /dewDayStripGrid/, 'ScheduleScreen must render 7-day pill strip for DewSkill instead of horizontal scrollbar table');
  assert.match(featureSrc, /Hôm nay chưa có lịch Meet/, 'ScheduleScreen must show DewSkill Mascot empty state when no Meet slot exists');
  assert.match(featureSrc, /Tự luyện 15 phút ngay/, 'ScheduleScreen empty state must provide direct practice CTA');
  assert.match(featureSrc, /blankPlaceholder/, 'ProfileScreen must leave student profile avatar blank until student uploads a photo');
  assert.doesNotMatch(featureSrc, /useMascotFallback=\{!isTeacher\}/, 'ProfileScreen must not show mascot fallback in student avatar slot');
  assert.doesNotMatch(featureSrc, /<Text style=\{styles\.dewUnlimitedPillText\}>Unlimited<\/Text>/, 'ProfileScreen must localize Unlimited badge to Không giới hạn');
  assert.match(featureSrc, /Không giới hạn/, 'ProfileScreen must show Không giới hạn badge');
  assert.match(featureSrc, /styles\.dewUnlimitedPill/, 'ProfileScreen must render soft amber Không giới hạn pill matching Web');
  assert.match(featureSrc, /variant="primary"[\s\S]*?label=\{aiPlanCard\.isSubscribed \? 'Gia hạn' : 'Nâng cấp'\}/, 'ProfileScreen must render glossy green Gia hạn / Nâng cấp DewButton matching Web');
  assert.match(featureSrc, /dewNotifFilterRow/, 'NotificationsScreen must show Tất cả | Học tập | Tài chính filter tabs for DewSkill');
  assert.match(featureSrc, /Đọc tất cả/, 'NotificationsScreen must provide Đọc tất cả button for DewSkill');

  const msgSrc = readMobile('screens/MessageScreens.tsx');
  assert.match(msgSrc, /Tìm giảng viên, nhóm lớp\.\.\./, 'MessagesScreen must shorten search placeholder for DewSkill');
  assert.match(msgSrc, /AI Tin Học/, 'MessagesScreen must pin AI Tin Học channel for DewSkill');
  assert.match(msgSrc, /Trực tuyến 24\/7/, 'MessagesScreen pinned AI row must show Trực tuyến 24/7');

  const coursesSrc = readMobile('screens/StudentCoursesScreen.tsx');
  assert.match(coursesSrc, /styles\.thumbFg/, 'StudentCoursesScreen must layer SVG thumbnails above DewGradientFill');

  const paritySrc = readMobile('screens/ParityScreens.tsx');
  assert.match(paritySrc, /FeedMarkdownText/, 'FeedScreen must render Markdown headings/bold instead of raw # and **');
  assert.match(paritySrc, /brokenImages/, 'FeedScreen must collapse broken/missing image frames onError');

  const webFeed = fs.readFileSync(
    path.resolve(__dirname, '../../client/src/components/FeedBoard.jsx'),
    'utf8',
  );
  assert.match(webFeed, /renderFeedMarkdownBody/, 'Web FeedBoard must render Markdown headings and bold text cleanly');

  const supportSrc = readMobile('screens/SupportEntryScreen.tsx');
  assert.match(supportSrc, /AI Tin Học/, 'SupportEntryScreen must show AI Tin Học directly on main screen for DewSkill');
  assert.match(supportSrc, /Nhân viên hỗ trợ trực tiếp/, 'SupportEntryScreen must show Nhân viên hỗ trợ trực tiếp directly on main screen');
  assert.match(supportSrc, /0984 623 486/, 'SupportEntryScreen must show Hotline & Zalo card directly for DewSkill');

  const quickAiSrc = readMobile('components/QuickAiPopupModal.tsx');
  assert.match(quickAiSrc, /isDewSubscribed/, 'QuickAiPopupModal must sync paid DewSkill plan status');
  assert.match(quickAiSrc, /questionQuotaApplies && !isDewSubscribed/, 'QuickAiPopupModal must hide % quota bar and Nâng cấp AI for paid DewSkill plans');
  assert.match(quickAiSrc, /Hàm VLOOKUP/, 'QuickAiPopupModal must render 3 quick suggestion chips for DewSkill');
  assert.match(quickAiSrc, /Tạo mục lục Word/);
  assert.match(quickAiSrc, /Mẹo thi MOS/);

  // Drawer menu contrast & full course unlock (including Feed / Bảng tin)
  const dewTokensTs = fs.readFileSync(
    path.resolve(__dirname, '../../thang-tin-hoc-mobile/src/theme/giaSuTinHoc24hTokens.ts'),
    'utf8',
  );
  assert.match(
    dewTokensTs,
    /sidebarActive:\s*\['#C62828',\s*'#A61E1E',\s*'#8B1A1A'\]/,
    'Mobile sidebarActive must use crisp 3D red gradient behind white text',
  );
  assert.match(navSrc, /drawerDew:\s*\{[^}]*backgroundColor:\s*'#FFFFFF'/, 'Mobile drawerDew must stay opaque white');
  assert.match(navSrc, /drawerItemActiveDew:\s*\{[^}]*backgroundColor:\s*(?:'#FEF2F2'|brandScale\[(?:600|700)\])/, 'Mobile drawerItemActiveDew must use red or neutral active styling');

  const subApiSrc = readMobile('services/subscriptionApi.ts');
  assert.match(subApiSrc, /export function hasOwnedCourseAccess/, 'subscriptionApi must export hasOwnedCourseAccess');
  assert.match(subApiSrc, /if \(hasOwnedCourseAccess\(user, subscription\)\) return true;/, 'hasFeedPostAccess must unlock Bảng tin when course is owned');
  assert.match(navSrc, /!hasOwnedCourseAccess\(user, subscription\?\.subscription\)/, 'RootNavigator must check hasOwnedCourseAccess before locking tabs/drawer');
  assert.match(paritySrc, /!hasOwnedCourseAccess\(user, subscription\?\.subscription\)/, 'FeedScreen must unlock Bảng tin when course is owned');
});
