const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Backend allows all students to access mascot/XP shop while keeping GiaSuTinHoc24h path isolated', () => {
  const routesSrc = read('routes/dailyPracticeRoutes.js');
  assert.match(routesSrc, /router\.get\('\/my\/shop',\s*\.\.\.requireStudent,/);
  assert.match(routesSrc, /router\.post\('\/my\/shop\/redeem',\s*\.\.\.requireStudent,/);
  assert.match(routesSrc, /router\.post\('\/my\/shop\/equip',\s*\.\.\.requireStudent,/);
  assert.match(routesSrc, /router\.put\('\/my\/path\/active-topic',\s*\.\.\.requireGiaSuTinHoc24hPath,/);

  const classServiceSrc = read('services/giaSuTinHoc24hClassService.js');
  assert.match(classServiceSrc, /tuitionLedgerRows/);
  assert.match(classServiceSrc, /'metadata\.purchaseType':\s*\{\s*\$nin:\s*\['ai_package',\s*'dewskill_class'\]\s*\}/);
  assert.match(classServiceSrc, /purchaseType:\s*'tuition'/);
  assert.match(classServiceSrc, /if \(sessId && seenSessionIds\.has\(sessId\)\) continue;/);
});

test('Web student profile unifies all 7 Dewdrop sections across Center and GiaSuTinHoc24h accounts', () => {
  const dpApi = read('client/src/services/dailyPracticeApi.js');
  assert.doesNotMatch(dpApi, /if \(isGiaSuTinHoc24hAccount\(\)\)\s*\{\s*const ownedList/);

  const editableAvatar = read('client/src/components/EditableAvatar.jsx');
  assert.match(editableAvatar, /useMascotFallback\s*=\s*false/);
  assert.match(editableAvatar, /showMascotFallback/);

  const xpShop = read('client/src/components/student/dailyPractice/GiaSuTinHoc24hXPShop.jsx');
  assert.match(xpShop, /data-theme="giasutinhoc24h"/);
  assert.doesNotMatch(xpShop, /if \(!isGiaSuTinHoc24h\)\s*return\s*<Navigate/);

  const webProfile = read('client/src/components/student/StudentProfileTab.jsx');
  assert.match(webProfile, /data-theme="giasutinhoc24h"/);
  assert.match(webProfile, /blankPlaceholder/);
  assert.doesNotMatch(webProfile, /useMascotFallback/);
  assert.match(webProfile, /data-dewskill-profile-mascot="true"/);
  assert.doesNotMatch(webProfile, /Chỉnh sửa hồ sơ/);
  assert.doesNotMatch(webProfile, /Mascot đồng hành/);
  assert.match(webProfile, /Hồ sơ cá nhân[\s\S]*?Đổi phụ kiện/);
  assert.match(webProfile, /Gói hỗ trợ AI/);
  assert.doesNotMatch(webProfile, /Khóa học &amp; Chứng nhận/);
  assert.doesNotMatch(webProfile, /courseCertTab/);
  assert.doesNotMatch(webProfile, /toggleSection\('freeSubjects'\)/);
  assert.doesNotMatch(webProfile, /Khóa học đã đăng ký/);
  assert.doesNotMatch(webProfile, /Môn học &amp; Chứng nhận/);
  assert.doesNotMatch(webProfile, /Đăng ký thêm khóa/);
  assert.match(webProfile, /Lịch sử thanh toán/);
  assert.doesNotMatch(webProfile, /isFreePortal\s*\?\s*openAddCourse\(\)\s*:\s*navigate\('\/student\/center-info'\)/);
  assert.match(webProfile, /Thông tin cá nhân/);
  assert.match(webProfile, /Cài đặt và hỗ trợ/);
});

test('Mobile student profile unifies all 7 sections and 7-row menu while preserving Teacher profile', () => {
  const classApi = read('thang-tin-hoc-mobile/src/services/giaSuTinHoc24hClassApi.ts');
  assert.match(classApi, /purchaseType\?:\s*'course'\s*\|\s*'ai_package'\s*\|\s*'tuition'/);

  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.match(rootNav, /const canUseXpShop = Boolean\(user && user\.role === 'student'\);/);

  const mobProfile = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.doesNotMatch(mobProfile, /<SubscriptionStatusCard\s*\/>/);
  assert.match(mobProfile, /\{!isTeacher \? <DewScreenBackdrop \/> : null\}/);
  assert.match(mobProfile, /blankPlaceholder/);
  assert.doesNotMatch(mobProfile, /useMascotFallback=\{!isTeacher\}/);
  assert.match(mobProfile, /HỒ SƠ CÁ NHÂN/);
  assert.doesNotMatch(mobProfile, /label=\{width < 380 \? 'Chỉnh sửa' : 'Chỉnh sửa hồ sơ'\}/);
  assert.doesNotMatch(mobProfile, /MASCOT ĐỒNG HÀNH/);
  assert.match(mobProfile, /studentProfileHero[\s\S]*?Đổi phụ kiện/);
  assert.match(mobProfile, /Gói hỗ trợ AI/);
  assert.doesNotMatch(mobProfile, /Khóa học &amp; Chứng nhận/);
  assert.doesNotMatch(mobProfile, /courseCertTab/);
  assert.doesNotMatch(mobProfile, /toggleStudentSection\('subjects'\)/);
  assert.doesNotMatch(mobProfile, /Khóa học đã đăng ký/);
  assert.doesNotMatch(mobProfile, /Đăng ký thêm khóa/);
  assert.doesNotMatch(mobProfile, /navigation\.navigate\(isFreePortal\s*\?\s*'StudentCourses'\s*:\s*'CenterInfo'\)/);
  assert.doesNotMatch(mobProfile, /Môn học &amp; Chứng nhận/);
  assert.match(mobProfile, /Lịch sử thanh toán/);
  assert.match(mobProfile, /title="Thông tin cá nhân"/);
  assert.match(mobProfile, /title="Cài đặt và hỗ trợ"/);
  assert.match(mobProfile, /\{isTeacher && !user\?\.previewMode \?/);
});

test('Home, Daily Practice & XP Shop use studyXpTotal uniformly and sync realtime across Center & GiaSuTinHoc24h', () => {
  const mobHome = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.match(mobHome, /styles\.bXpBadgeText\}[^>]*>\{`\$\{dewStudyXp\.toLocaleString\('vi-VN'\)\} XP`\}/);
  assert.doesNotMatch(mobHome, /styles\.bXpBadgeText\}[^>]*>\{`\$\{\(practiceStats\?\.xpTotal/);
  assert.match(mobHome, /onPress=\{\(\) => setXpShopOpen\(true\)\}[\s\S]*?styles\.bXpBadgeText/);
  assert.match(mobHome, /\{!isTeacher \?\s*\(\s*<GiaSuTinHoc24hXPShopModal/);
  assert.match(mobHome, /if \(typeof detail\.studyXpTotal === 'number'\) patch\.studyXpTotal = detail\.studyXpTotal;/);

  const mobHero = read('thang-tin-hoc-mobile/src/components/dailyPractice/DailyPracticeHero.tsx');
  assert.match(mobHero, /useAiQuota\(\{\s*autoFetch:\s*true\s*\}\)/);
  assert.match(mobHero, /Hỗ trợ AI/);
  assert.match(mobHero, /<Text style=\{styles\.statLabel\}>XP Học tập · Đổi<\/Text>[\s\S]*?\{studyXp\.toLocaleString\('vi-VN'\)\}/);
  assert.doesNotMatch(mobHero, /<Text style=\{styles\.statLabel\}>XP Học tập · Đổi<\/Text>[\s\S]*?stats\?\.xpTotal/);

  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.match(rootNav, /\{!isTeacher \?\s*\(\s*<DewAiPlanCard/);
  assert.match(rootNav, /'THANGTINHOC'/);
  assert.doesNotMatch(rootNav, /<SubscriptionStatusCard compact/);

  const quickAi = read('thang-tin-hoc-mobile/src/components/QuickAiPopupModal.tsx');
  assert.match(quickAi, /role === 'student' && aiPlanCard\.isSubscribed/);

  const mobDpApi = read('thang-tin-hoc-mobile/src/services/dailyPracticeApi.ts');
  assert.match(mobDpApi, /typeof obj\.studyXpTotal === 'number'/);
  assert.match(mobDpApi, /typeof obj\.userXP === 'number'/);

  const webDpApi = read('client/src/services/dailyPracticeApi.js');
  assert.match(webDpApi, /typeof payload\.studyXpTotal === 'number'/);
  assert.match(webDpApi, /typeof payload\.userXP === 'number'/);

  const mobCourses = read('thang-tin-hoc-mobile/src/screens/CourseVideosScreen.tsx');
  assert.match(mobCourses, /const \[studyXp, setStudyXp\]/);
  assert.match(mobCourses, /const displayXp = studyXp \?\? walletXp/);
  assert.match(mobCourses, /studyXpTotal: data\.studyXpTotal/);

  const webLesson = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  assert.match(webLesson, /const \[studyXp, setStudyXp\]/);
  assert.match(webLesson, /const displayXp = studyXp \?\? walletXp/);
  assert.match(webLesson, /studyXpTotal: data\.studyXpTotal/);

  const mobVideoWs = read('thang-tin-hoc-mobile/src/components/dailyPractice/VideoLessonWorkspace.tsx');
  assert.match(mobVideoWs, /res\?\.stats\?\.studyXpTotal/);
  assert.match(mobVideoWs, /studyXpTotal: resData\.studyXpTotal/);
});
