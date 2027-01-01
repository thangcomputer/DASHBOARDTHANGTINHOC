const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('i18n constants and normalization default safely to Vietnamese', async () => {
  const {
    DEFAULT_LANGUAGE,
    SUPPORTED_LANGUAGES,
    LANG_STORAGE_KEY,
    MOBILE_LANG_STORAGE_KEY,
    normalizeLanguage,
    viOrEn,
  } = await import('../../shared/i18n/translate.mjs');

  assert.equal(DEFAULT_LANGUAGE, 'vi');
  assert.deepEqual(SUPPORTED_LANGUAGES, ['vi', 'en']);
  assert.equal(LANG_STORAGE_KEY, 'dewskill_lang');
  assert.equal(MOBILE_LANG_STORAGE_KEY, '@dewskill_lang');

  assert.equal(normalizeLanguage(undefined), 'vi');
  assert.equal(normalizeLanguage(null), 'vi');
  assert.equal(normalizeLanguage(''), 'vi');
  assert.equal(normalizeLanguage('fr'), 'vi');
  assert.equal(normalizeLanguage('vi'), 'vi');
  assert.equal(normalizeLanguage('en'), 'en');
  assert.equal(normalizeLanguage('EN'), 'en');
  assert.equal(normalizeLanguage('en-US'), 'en');

  assert.equal(viOrEn('vi', 'Trang chủ', 'Home'), 'Trang chủ');
  assert.equal(viOrEn('en', 'Trang chủ', 'Home'), 'Home');
});

test('translateText & translateInterpolatedParts translate core Web/Mobile UI phrases accurately and preserve data', async () => {
  const { translateText, translateInterpolatedParts } = await import('../../shared/i18n/translate.mjs');

  // Default / 'vi' leaves text byte-for-byte intact
  assert.equal(translateText('Đăng nhập tài khoản', 'vi'), 'Đăng nhập tài khoản');
  assert.equal(translateText('  Luyện tập hàng ngày  ', 'vi'), '  Luyện tập hàng ngày  ');

  // Core UI phrases translate cleanly in 'en'
  for (const vi of [
    'Đăng nhập',
    'Đăng xuất',
    'Trang chủ',
    'Hồ sơ',
    'Cài đặt và hỗ trợ',
    'Luyện tập',
    'Tiếp tục',
    'Bắt đầu',
    'Mở khóa chủ đề',
    'Mở sẵn, không chờ chủ đề trước',
    'Theo lộ trình, hoàn thành chủ đề trước',
    'Chủ đề theo lộ trình chỉ mở sau khi hoàn thành tất cả bài trong chủ đề liền trước.',
  ]) {
    const en = translateText(vi, 'en');
    assert.ok(en && en !== vi, `Expected English translation for "${vi}", got "${en}"`);
  }

  // Preserves surrounding whitespace & punctuation
  assert.match(translateText('  Đăng nhập  ', 'en'), /^\s+Sign [Ii]n\s+$/);
  assert.equal(
    translateText('Phổ biến nhất · Giữ chuỗi siêu dễ', 'en'),
    'Most Popular · Keep your streak with ease'
  );

  // Interpolated JSX child parts preserve numeric values
  const partsVi = ['Đạt ', 8, '/', 10, ' câu đúng'];
  assert.deepEqual(translateInterpolatedParts(partsVi, 'vi'), partsVi);
  const partsEn = translateInterpolatedParts(partsVi, 'en');
  assert.ok(Array.isArray(partsEn));
  assert.ok(partsEn.includes(8) && partsEn.includes(10));
  const joinedEn = partsEn.map((p) => String(p)).join('');
  assert.ok(!/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(joinedEn), joinedEn);

  // Emails, URLs, and raw codes stay untouched
  assert.equal(translateText('hotro@thangtinhoc.vn', 'en'), 'hotro@thangtinhoc.vn');
  assert.equal(translateText('https://dewskill.vn/practice', 'en'), 'https://dewskill.vn/practice');
  assert.equal(translateText('TTH-XXXX-XXXX', 'en'), 'TTH-XXXX-XXXX');
});

test('Web app wires LanguageProvider, DOM auto-translator, logout persistence, and switchers', () => {
  const logoutStorage = read('client/src/utils/logoutStorage.js');
  assert.match(logoutStorage, /'dewskill_lang'/);

  const appJsx = read('client/src/App.jsx');
  assert.match(appJsx, /import\s+\{\s*LanguageProvider\s*\}\s+from\s+'\.\/context\/LanguageContext'/);
  assert.match(appJsx, /<LanguageProvider>[\s\S]*<\/LanguageProvider>/);

  const switcher = read('client/src/components/LanguageSwitcher.jsx');
  assert.match(switcher, /data-no-translate="true"/);
  assert.match(switcher, /Tiếng Việt/);
  assert.match(switcher, /English/);

  for (const rel of [
    'client/src/components/LoginPage.jsx',
    'client/src/components/FreePortalPage.jsx',
    'client/src/components/AdminLoginPage.jsx',
    'client/src/components/student/StudentProfileTab.jsx',
    'client/src/components/teacher/TeacherProfileTab.jsx',
  ]) {
    assert.match(read(rel), /<LanguageSwitcher\b/, `${rel} should render <LanguageSwitcher />`);
  }
  assert.doesNotMatch(read('client/src/components/DashboardLayout.jsx'), /<LanguageSwitcher\b/);

  const webShare = read('client/src/components/student/ShareAchievementModal.jsx');
  assert.match(webShare, /useLanguage/);
  assert.match(webShare, /translateText|\btr\(/);
});

test('Mobile app wires LanguageProvider, Metro react-native wrapper, switchers, and native share translation', () => {
  const appTsx = read('thang-tin-hoc-mobile/App.tsx');
  assert.match(appTsx, /<LanguageProvider>[\s\S]*<AppNavigationShell[\s\S]*<\/LanguageProvider>/);

  const metroConfig = read('thang-tin-hoc-mobile/metro.config.js');
  assert.match(metroConfig, /moduleName === 'react-native'/);
  assert.match(metroConfig, /moduleName === 'react-native-web'/);
  assert.match(metroConfig, /webShims/);
  assert.match(metroConfig, /reactNativeTranslated\.ts/);

  for (const shimName of ['Alert', 'Animated', 'Button', 'RefreshControl', 'Share', 'Text', 'TextInput']) {
    const shimRel = `thang-tin-hoc-mobile/src/i18n/webShims/${shimName}.ts`;
    assert.equal(fs.existsSync(path.join(ROOT, shimRel)), true, `Missing web shim: ${shimRel}`);
  }

  const rnWrapper = read('thang-tin-hoc-mobile/src/i18n/reactNativeTranslated.ts');
  for (const symbol of ['RawText', 'Text', 'TextInput', 'Animated', 'Alert', 'translateInterpolatedParts', 'translateText']) {
    assert.match(rnWrapper, new RegExp(`\\b${symbol}\\b`), `reactNativeTranslated.ts missing ${symbol}`);
  }

  const mobileSwitcher = read('thang-tin-hoc-mobile/src/components/LanguageSwitcher.tsx');
  assert.match(mobileSwitcher, /RawText/);
  assert.match(mobileSwitcher, /Tiếng Việt/);
  assert.match(mobileSwitcher, /English/);

  for (const rel of [
    'thang-tin-hoc-mobile/src/screens/LoginScreen.tsx',
    'thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx',
    'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx',
    'thang-tin-hoc-mobile/src/screens/ParityScreens.tsx',
  ]) {
    assert.match(read(rel), /<LanguageSwitcher\b/, `${rel} should render <LanguageSwitcher />`);
  }
  assert.doesNotMatch(read('thang-tin-hoc-mobile/src/components/ui.tsx'), /<LanguageSwitcher\b/);

  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.match(rootNav, /translateText\(/);

  const mobileShare = read('thang-tin-hoc-mobile/src/components/ShareAchievementModal.tsx');
  assert.match(mobileShare, /useLanguage/);
  assert.match(mobileShare, /translateText/);
});

test('Settings & support card defaults collapsed and expands on click across Mobile and Web profiles', () => {
  const mobileProfile = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.match(mobileProfile, /useState\(false\);\s*[\r\n]/);
  assert.match(mobileProfile, /const \[showSupportSettings, setShowSupportSettings\] = useState\(false\)/);
  assert.match(mobileProfile, /accessibilityState=\{\{\s*expanded:\s*showSupportSettings\s*\}\}/);
  assert.match(mobileProfile, /\{showSupportSettings \?/);

  const webStudentProfile = read('client/src/components/student/StudentProfileTab.jsx');
  assert.match(webStudentProfile, /support:\s*false/);
  assert.match(webStudentProfile, /toggleSection\('support'\)/);
  assert.match(webStudentProfile, /\{openSections\.support &&/);

  const webTeacherProfile = read('client/src/components/teacher/TeacherProfileTab.jsx');
  assert.match(webTeacherProfile, /const \[showSupportSettings, setShowSupportSettings\] = useState\(false\)/);
  assert.match(webTeacherProfile, /\{showSupportSettings &&/);
});

test('Student, Teacher, Shared, and Mobile regression phrases translate completely to English without mixed fragments', async () => {
  const { translateText, translateInterpolatedParts } = await import('../../shared/i18n/translate.mjs');
  const VI_ACCENT_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

  const expectedCases = [
    ['3/3 xong', '3/3 done'],
    ['0/4 ngày', '0/4 days'],
    ['2 giờ 20 phút', '2 hr 20 min'],
    ['Lên Bạc: 58p', 'Next (Silver): 58m'],
    ['Rank Kim Cương · Mục tiêu 5g/ngày', 'Diamond Rank · Goal: 5h/day'],
    ['0 bạn · +0 XP', '0 invited · +0 XP'],
    ['0 ngày đạt · 2 phút - Học thêm 5 phút để vượt #4.', '0 goal days · 2 min - Study 5 min more to pass #4.'],
    ['ĐÃ HOÀN THÀNH HÔM NAY', 'COMPLETED TODAY'],
    ['ÔN TẬP THÊM', 'PRACTICE MORE'],
    ['Gửi mã cho bạn bè cùng học - cả 2 nhận ngay +50 XP!', 'Share your code with friends - both get +50 XP!'],
    ['MÃ CỦA BẠN', 'YOUR CODE'],
    ['Nhận XP', 'Claim XP'],
    ['Cập nhật mật khẩu đăng nhập', 'Update your sign-in password'],
    ['Phiên bản 1.0.0 • Kênh web', 'Version 1.0.0 • Channel web'],
    ['Tháng 1', 'Month 1'],
    ['Tháng 12', 'Month 12'],
    ['Mở khóa thi lại', 'Unlock Retake'],
    ['KHÔNG GIAN LÀM VIỆC', 'WORKSPACE'],
    ['KHÔNG GIAN HỌC TẬP', 'LEARNING SPACE'],
    ['Tiến độ: 4/10 buổi', 'Progress: 4/10 sessions'],
    ['Đúng', 'Correct'],
    ['Chưa làm', 'Not Started'],
    ['Nâng cấp', 'Upgrade'],
    ['Vào lớp ngay', 'Join Class Now'],
  ];

  for (const [vi, enExpected] of expectedCases) {
    const out = translateText(vi, 'en');
    assert.equal(out, enExpected, `Expected "${vi}" -> "${enExpected}", got "${out}"`);
    assert.ok(!VI_ACCENT_RE.test(out), `Leaked Vietnamese diacritics for "${vi}": "${out}"`);
  }

  // Mixed interpolated parts matching JSX fragments like {done}/{total} xong and {count} bạn · +{xp} XP
  const questParts = translateInterpolatedParts([3, '/', 3, ' xong'], 'en');
  assert.equal(questParts.map(String).join(''), '3/3 done');

  const refParts = translateInterpolatedParts([2, ' bạn · +', 50, ' XP'], 'en');
  assert.equal(refParts.map(String).join(''), '2 invited · +50 XP');

  // Verify Metro Windows normalization & DOM grouped element translation helpers are wired
  const metroConfig = read('thang-tin-hoc-mobile/metro.config.js');
  assert.match(metroConfig, /normPath/);
  const rnWrapper = read('thang-tin-hoc-mobile/src/i18n/reactNativeTranslated.ts');
  assert.match(rnWrapper, /flattenChildren/);
  const domTranslator = read('client/src/i18n/domAutoTranslator.js');
  assert.match(domTranslator, /syncTextGroupElement/);
  assert.match(domTranslator, /getDirectTextNodes/);
});

test('weekday dates, subscription plan cycles, AI welcome message, and AI query language detection', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const { detectQueryLanguage } = require('../../services/aiSupportService');

  const VI_ACCENT_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

  const exactCases = [
    ['Luyện tập', 'Practice'],
    ['Luyện tập hằng ngày', 'Practice'],
    ['Lớp học đã đăng ký', 'Enrolled classes'],
    ['Lịch sử thanh toán', 'Payment History'],
    ['Nhịp học mỗi ngày', 'Daily study pace'],
    ['Thông tin cá nhân', 'Personal Information'],
    ['Thay đổi mật khẩu', 'Change password'],
    ['Câu hỏi kiểm tra nhanh', 'Quick check questions'],
    ['Bắt đầu xem video', 'Start watching video'],
    ['Tóm tắt nội dung bài học', 'Lesson content summary'],
    ['Điều khoản sử dụng & Chính sách bảo mật', 'Terms of Use & Privacy Policy'],
    ['Nhiệm vụ hôm nay', 'Daily Quests'],
    ['Giới thiệu bạn bè', 'Refer Friends'],
    ['Bảng xếp hạng tuần', 'Weekly Leaderboard'],
    ['Khóa học của tôi', 'My Courses'],
    ['Còn 7 giờ 0 phút', '7 hr 0 min left'],
    ['Cập nhật Hồ sơ Cá nhân', 'Update Personal Profile'],
    ['Xóa tài khoản vĩnh viễn', 'Delete Account Permanently'],
    ['Gói 3 tháng', '3-Month Plan'],
    ['500 XP mỗi ngày · Còn 81 ngày', '500 XP/day · 81 days left'],
    ['500 XP mỗi ngày · 81 days left', '500 XP/day · 81 days left'],
    ['Thứ Năm, 19/11/2026', 'Thursday, 19/11/2026'],
    ['Chủ Nhật, 22/11/2026', 'Sunday, 22/11/2026'],
  ];

  for (const [input, expected] of exactCases) {
    const out = translateText(input, 'en');
    assert.equal(out, expected, `Expected "${input}" -> "${expected}", got "${out}"`);
    assert.ok(!VI_ACCENT_RE.test(out), `Leaked Vietnamese diacritics for "${input}": "${out}"`);
  }

  const viWelcome = 'Xin chào 0988888888! Mình là Trợ lý AI Tin Học của Thắng Tin Học. Mình hỗ trợ Word, Excel, PowerPoint, MOS, LMS và học tập. Bạn hỏi gì về tin học cũng được nhé!';
  const enWelcome = translateText(viWelcome, 'en');
  assert.ok(!VI_ACCENT_RE.test(enWelcome), `Welcome message still had Vietnamese: "${enWelcome}"`);
  assert.match(enWelcome, /Hello 0988888888!/);
  assert.match(enWelcome, /Office IT AI Assistant at Thang Tin Hoc/);

  assert.equal(detectQueryLanguage('hello what is sumif do you'), 'en');
  assert.equal(detectQueryLanguage('hàm sumif dùng thế nào'), 'vi');
  assert.equal(
    detectQueryLanguage(
      '[Hình ảnh]',
      [{ senderId: 'u1', messageType: 'text', content: 'please help me with this VLOOKUP error' }],
    ),
    'en',
  );
});

test('mobile app strings and dynamic templates translate without leaking Vietnamese diacritics', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;
  const cases = [
    ['7 ngày', '7 days'],
    ['Hôm nay đã đạt 50 XP', '50 XP earned today'],
    ['Đạt 80% · Chu kỳ đã kết thúc', '80% achieved · Cycle ended'],
    ['Chặng 2 · Lộ trình trong chặng', 'Unit 2 · Unit Path'],
    ['Chặng 2 · Đạt 80% để vượt chặng', 'Unit 2 · Score 80% to pass'],
    ['Đăng ký gói để mở Chặng 2', 'Subscribe to unlock Unit 2'],
    ['19 tháng 11, 2 buổi', '19/11 - 2 sessions'],
    ['Hạn: 25/11/2026 · còn 6 ngày', 'Expires: 25/11/2026 · 6 days left'],
    ['Buổi 3: Đã điểm danh hoàn thành buổi học', 'Session 3: Marked session as completed'],
    ['Không thể tải tài nguyên: tài khoản mobile không hợp lệ.', 'Unable to load materials: invalid account.'],
    ['Tạo bài\ntập mới', 'New\nAssignment'],
    ['Lưu mục tiêu', 'Save Goal'],
    ['Lưu ghi chú', 'Save Notes'],
    ['Lưu thông tin', 'Save Info'],
    ['Lưu tiến độ', 'Save Progress'],
    ['45 min / 2 giờ', '45 min / 2 hr'],
    ['1 giờ 30 phút / 2 giờ', '1 hr 30 min / 2 hr'],
    ['Gia hạn tài khoản 3 tháng', 'Renew Account (3 months)'],
    ['Gói tài khoản của Alex đã hết hạn ngày 25/11/2026. Gia hạn để tiếp tục học - tiến độ học vẫn được giữ nguyên.', "Alex's account plan expired on 25/11/2026. Renew to continue learning - all your progress is saved."],
    ['AI chưa chấp nhận (−5 XP). Hãy gửi ảnh mới.', 'Not accepted by AI (−5 XP). Please submit a new screenshot.'],
    ['Chưa đúng (−5 XP). Hãy chọn lại nhé!', 'Incorrect (−5 XP). Please try choosing again!'],
    ['Đúng lần đầu +5 XP và xem tiếp. Sai mất 5 XP rồi nhập lại.', 'First try +5 XP and continue. Wrong deducts 5 XP before entering again.'],
    ['Chưa có câu đến hạn hôm nay (5 câu sẽ nhắc lại từ 25/11/2026). Bạn vẫn có thể ôn sớm ngay!', 'None due today (5 upcoming starting 25/11/2026). Review early anytime!'],
    ['Đạt 80% để vượt chặng', 'Score 80% to pass'],
    ['Chưa qua bước Excel', 'Did not pass step Excel'],
    ['Chưa qua bài kiểm tra vượt chặng', 'Did not pass the jump-ahead test'],
    ['Thực hành: Chờ chấm', 'Practice: Pending grading'],
    ['Thoát giữa giờ · Chuyển tab', 'Left mid-quiz · Switched tab'],
    ['Chống tua video', 'Fast-forward disabled'],
    ['Đã thêm 10 câu. Bỏ qua 2 dòng không hợp lệ.', 'Added 10 questions. Skipped 2 invalid rows.'],
    ['Tích lũy 1.250 XP, bấm để mua thêm XP', 'Total 1.250 XP accumulated, tap to buy more XP'],
    ['BẢNG KÊ THU NHẬP THÁNG 11/2026', 'INCOME STATEMENT - MONTH 11/2026'],
    ['Tổng 4 buổi', 'Total 4 sessions'],
    ['6 học viên tham gia', '6 learners'],
    ['6 HV', '6 learners'],
    ['16/11 – 22/11 · 6 học viên tham gia', '16/11 – 22/11 · 6 learners'],
    ['Xem video', 'Watch Video'],
    ['Xem video YouTube', 'Watch YouTube Video'],
    ['Tải lại trang sẽ mất XP!', 'Reloading will cost XP!'],
    ['Lượt luyện tập trước đã hủy', 'Previous Practice Session Canceled'],
    ['Mất tối đa −25 XP nếu tải lại', 'Up to −25 XP penalty if reloading'],
    [
      'Bạn vừa tải lại hoặc rời trang khi đang luyện. Lượt đó đã bị hủy (có thể mất tối đa −25 XP). Lần sau bấm Thoát hoặc F5 để xác nhận trước khi rời.',
      'You reloaded or left during practice. That session was canceled (up to −25 XP lost). Please confirm via Exit next time.',
    ],
    [
      'Bạn vừa tải lại hoặc rời trang khi đang luyện. Lượt trước đã bị hủy - hãy bắt đầu lượt mới khi sẵn sàng.',
      'You reloaded or left during practice. The previous session was canceled - start a new one when ready.',
    ],
    [
      'Bạn vừa tải lại hoặc rời trang khi đang luyện. Lượt trước đã bị hủy - bắt đầu lượt mới khi sẵn sàng.',
      'You reloaded or left during practice. The previous session was canceled - start a new one when ready.',
    ],
    [
      'Đây là lượt bắt buộc. Tải lại trang lúc này sẽ hủy lượt và mất tối đa −25 XP.',
      'Mandatory round. Reloading now cancels the session and loses up to −25 XP.',
    ],
    [
      'Tải lại trang lúc này sẽ hủy lượt luyện tập và mất tối đa −25 XP.',
      'Reloading now cancels the practice session and loses up to −25 XP.',
    ],
    [
      'Tải lại trang lúc này sẽ hủy tiến độ lượt luyện tập hiện tại.',
      'Reloading now will cancel your current practice progress.',
    ],
    ['Tải lại và mất tối đa 25 XP', 'Reload & Lose up to 25 XP'],
    ['Địa chỉ URL', 'URL Address'],
    ['Thay đổi chưa lưu', 'Unsaved Changes'],
    ['Chỉ chọn file ảnh (JPG, PNG, WEBP, GIF).', 'Please select an image file only (JPG, PNG, WEBP, GIF).'],
  ];

  for (const [vi, expected] of cases) {
    const out = translateText(vi, 'en');
    assert.equal(out, expected);
    assert.equal(VI_DIACRITIC.test(out), false, `Vietnamese leak in "${vi}" -> "${out}"`);
  }
});

test('Full GiaSuTinHoc24h & Mobile English audit: sidebar, profile, audio/voice, AI plans, courses, XP shop, inbox, practice', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const VI_DIACRITIC = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

  const auditCases = [
    // Sidebar & Navigation
    ['Danh mục khóa học', 'Course Catalog'],
    ['Cửa hàng Đổi XP', 'XP Rewards Shop'],
    ['Luyện tập tự do', 'Free Practice'],
    ['Học viên GiaSuTinHoc24h', 'GiaSuTinHoc24h Learner'],

    // Settings & Audio / Voice / Haptics / Sounds
    ['Ngôn ngữ, thông báo thiết bị & hỗ trợ', 'Language, device notifications & support'],
    ['ÂM THANH, GIỌNG ĐỌC & RUNG PHẢN HỒI', 'AUDIO, VOICE & HAPTIC FEEDBACK'],
    ['Tên Hạt Nước gọi bạn:', 'Droplet calls you:'],
    ['Tài khoản đang lưu SĐT/email thay cho họ tên - bấm để đặt tên thật', 'Account stores phone/email instead of a name — tap to set your real name'],
    ['Đặt tên ngay', 'Set Name'],
    ['Giọng đọc Hạt Nước', 'Droplet Voice'],
    ['Đọc khen & động viên giọng miền Bắc', 'Read praise & encouragement aloud'],
    ['Rung phản hồi', 'Haptic Feedback'],
    ['Rung nhẹ khi chọn đáp án đúng, combo & hoàn thành', 'Gentle vibration on correct answers, combos & completions'],
    ['Âm thanh thông báo', 'Notification Sound'],
    ['Tiếng giọt nước khi có thông báo, tin nhắn & thưởng XP', 'Water droplet chime for notifications, messages & XP rewards'],
    ['Giọt Sương Mai', 'Morning Dew'],
    ['Thanh, gọn, nhẹ nhàng', 'Crisp, clean & gentle'],
    ['Giọt Nước Kép', 'Double Droplet'],
    ['Vui tai kiểu "tinh-tong"', 'Playful "ding-dong" chime'],
    ['Bong Bóng Pha Lê', 'Crystal Bubble'],
    ['Trong trẻo, nổi bật', 'Clear & bright'],

    // Profile: Payment History, Mascot Card, AI Plan, Enrolled Courses
    ['Lịch sử thanh toán', 'Payment History'],
    ['Lịch sử đăng ký khóa học', 'Course Enrollment History'],
    ['Mua: 01/12/2026', 'Purchased: 01/12/2026'],
    ['MASCOT ĐỒNG HÀNH', 'COMPANION MASCOT'],
    ['Mũ Tốt nghiệp', 'Graduation Cap'],
    ['Vương miện Cao thủ MOS', 'MOS Master Crown'],
    ['Hiển thị đồng bộ toàn tài khoản GiaSuTinHoc24h', 'Synced across your GiaSuTinHoc24h account'],
    ['Đồng bộ toàn tài khoản GiaSuTinHoc24h', 'Synced across your GiaSuTinHoc24h account'],
    ['Đổi phụ kiện', 'Change Accessory'],
    ['Gói hỗ trợ AI', 'AI Support Plan'],
    ['Gói AI Miễn phí', 'Free AI Plan'],
    ['Gói AI 12 Tháng', '12-Month AI Plan'],
    ['Còn 92% dung lượng AI hôm nay', '92% AI quota left today'],
    ['Hạn đến 27/02/2028 · Còn 453 ngày sử dụng', 'Valid until 27/02/2028 · 453 days remaining'],
    ['+ Đăng ký thêm khóa', '+ Add Course'],
    ['+ Đăng ký thêm', '+ Add Course'],
    ['Đã kích hoạt ✓', 'Activated ✓'],
    ['Có học Meet GV', 'Live Teacher Meet'],
    ['Gói 12 tháng · Còn 363 ngày · Hết hạn 29/11/2027', '12-Month Plan · 363 days left · Expires 29/11/2027'],
    ['Gói Hỏi AI Dài Hạn · 12 tháng · 479.000đ', 'Long-Term AI Plan · 12 mo · 479.000₫'],
    ['Gói Hỏi AI Tiêu Chuẩn · 3 tháng · 149.000đ', 'Standard AI Plan · 3 months · 149.000₫'],
    ['Tin học Lớp 1–2 (Khởi động)', 'Grades 1–2 Informatics (Starter)'],
    ['Tin học Lớp 3 – Kết nối tri thức', 'Grade 3 Informatics – Connect Knowledge'],
    ['Word & PowerPoint Công sở Chuyên nghiệp', 'Professional Office Word & PowerPoint'],

    // XP Rewards Shop
    ['Phụ kiện Mascot · Chỉ dùng XP học tập', 'Mascot Accessories · Learning XP only'],
    ['380 XP hiện có', '380 XP available'],
    ['Đã mở 4/6 mẫu', 'Unlocked 4/6 items'],
    ['VẬT PHẨM HỖ TRỢ HỌC TẬP', 'STUDY POWER-UPS'],
    ['1 Khiên', '1 Shield'],
    ['Khiên Giọt Băng', 'Ice Drop Shield'],
    ['Bảo vệ chuỗi học 1 ngày bận', 'Protects your streak for 1 busy day'],
    ['Đang giữ: 1 khiên', 'Owned: 1 shield'],
    ['Đổi · 150 XP', 'Redeem · 150 XP'],
    ['Nhân đôi XP (15 phút)', 'Double XP (15 min)'],
    ['Tăng tốc tích điểm khi luyện tập', 'Earn 2x XP while practicing'],
    ['Đổi · 120 XP', 'Redeem · 120 XP'],
    ['Khôi phục chuỗi ngày', 'Streak Repair'],
    ['Cứu chuỗi vừa lỡ trong 24 giờ', 'Restore a streak missed within 24h'],
    ['Chuỗi học đang an toàn', 'Your streak is safe'],
    ['Chuỗi đang an toàn', 'Streak is safe'],
    ['PHỤ KIỆN MASCOT GIASUTINHOC24H', 'GIASUTINHOC24H MASCOT ACCESSORIES'],
    ['4/6 mẫu', '4/6 items'],
    ['Phụ kiện Mascot', 'Mascot Accessory'],
    ['Trang bị', 'Equip'],
    ['Kính Lập trình viên', 'Coder Glasses'],
    ['Mở khóa · 150 XP', 'Unlock · 150 XP'],

    // Inbox, Daily Practice, Chest & Checkout
    ['Nhóm theo lớp:', 'Class groups:'],
    ['Trợ lý AI GiaSuTinHoc24h', 'GiaSuTinHoc24h AI Assistant'],
    ['Trực tuyến 24/7', 'Online 24/7'],
    ['Chạm để mở rương!', 'Tap to open chest!'],
    ['Hoàn thành 10/10 · Rương thưởng', 'Completed 10/10 · Reward Chest'],
    ['Bấm nhận quà →', 'Claim Reward →'],
    ['Tuyệt vời, tiếp tục →', 'Awesome, Continue →'],
    ['Mở khóa thành công', 'Unlocked Successfully'],
    ['Tìm kiếm khóa học...', 'Search courses...'],
    ['Truy cập lần cuối: 10:30', 'Last seen: 10:30'],
    ['Hôm nay bạn đã sử dụng hết XP, bạn có thể ôn bài cũ hoặc đợi ngày mai.', 'You’ve used all your XP today. Review past lessons or come back tomorrow!'],
  ];

  for (const [vi, expected] of auditCases) {
    const out = translateText(vi, 'en');
    assert.equal(out, expected, `Mismatch for "${vi}": got "${out}", expected "${expected}"`);
    assert.equal(VI_DIACRITIC.test(out), false, `Vietnamese leak in "${vi}" -> "${out}"`);
  }

  // Component-level checks (LanguageSwitcher sublabel + Profile callName lang prop)
  assert.match(read('client/src/components/LanguageSwitcher.jsx'), /language === 'en' \? 'Default' : 'Mặc định'/);
  assert.match(read('client/src/components/student/StudentProfileTab.jsx'), /getLearnerCallName\(studentData,\s*language\)/);
  assert.match(read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewMobileSplashLoader.tsx'), /getLearnerCallName\(user,\s*language\)/);
});

test('Center Student English audit: AI modal, multi-line notifications, payment receipts, profile, daily practice, hero taglines', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

  const centerCases = [
    ['Gói hỗ trợ AI', 'AI Support Plan'],
    ['Gói AI 12 Tháng', '12-Month AI Plan'],
    ['✨ Gói hỗ trợ AI', '✨ AI Support Plan'],
    ['Lịch sử thanh toán', 'Payment History'],
    ['1 giao dịch', '1 transaction'],
    ['3 giao dịch', '3 transactions'],
    ['Xem và chỉnh sửa họ tên, liên hệ, hồ sơ', 'View & edit your name, contact info, and profile'],
    ['Ngôn ngữ, thông báo thiết bị & hỗ trợ', 'Language, device notifications & support'],
    ['Chi tiết thông báo thanh toán', 'Payment Notification Details'],
    ['CHI TIẾT THÔNG BÁO THANH TOÁN', 'PAYMENT NOTIFICATION DETAILS'],
    ['Chi tiết giao dịch ›', 'Transaction Details ›'],
    ['Bạn đang sử dụng Gói Dài Hạn · 12 tháng (hạn đến 28/02/2028).', 'You are currently on Long-Term Plan · 12 Months (Valid until 28/02/2028).'],
    ['Bạn đang sử dụng Gói Tiêu Chuẩn · 3 tháng (hạn đến 28/02/2028). Bạn có thể nâng cấp lên gói dài hạn hơn bất kỳ lúc nào.', 'You are currently on Standard Plan · 3 Months (Valid until 28/02/2028). You can upgrade to a longer plan anytime.'],
    ['/ 24 giờ', '/ 24 hours'],
    ['/ 90 ngày', '/ 90 days'],
    ['/ 365 ngày', '/ 365 days'],
    ['149.000đ / 90 ngày', '149.000₫ / 90 days'],
    ['479.000đ / 365 ngày', '479.000₫ / 365 days'],
    ['Kích hoạt tự động qua VietQR trong 1–3 phút · Dùng chung trên Web & Mobile · Hỗ trợ:', 'Auto-activated via VietQR in 1–3 mins · Synced across Web & Mobile · Support:'],
    ['Kích hoạt thành công Hỏi AI Dài Hạn · 12 Tháng!', 'Successfully activated Long-Term AI Plan · 12 mo!'],
    ['Sản phẩm: Gói Hỏi AI Dài Hạn · 12 tháng\nThời gian mua: 18:34 · 30/11/2026\nSố tiền: 479.000đ (Chuyển khoản QR)...', 'Product: Long-Term AI Plan · 12 mo\nPurchased at: 18:34 · 30/11/2026\nAmount: 479.000₫ (QR Bank Transfer)...'],
    ['Còn 363 ngày (~12 tháng)', '363 days left (~12 mo)'],
    ['12 tháng · Hết hạn 29/11/2027', '12 mo · Expires 29/11/2027'],
    ['Quyền lợi: Hỏi AI không giới hạn (Unlimited) trên Web & Mobile.', 'Benefits: Unlimited AI Q&A on Web & Mobile.'],
    ['Chuyển khoản QR · 479.000đ · Gói 12 tháng · Hỏi AI Không giới hạn', 'QR Bank Transfer · 479.000₫ · 12-Month Plan · Unlimited AI Q&A'],
    ['3 · Bài tập tự nhập', '3 · Typed Exercises'],
    ['4 · Thực hành nâng cao', '4 · Advanced Practice'],
    ['Bạn đã bỏ lỡ 1 ngày rồi - cố gắng hoàn thành chuỗi hôm nay để lấy lại nhịp học nhé!', 'You missed 1 day(s) — complete today’s session to get back into your study rhythm!'],
    ['Hỗ trợ AI', 'AI Support'],
    ['XP Học tập', 'Learning XP'],
    ['Đang học: Học máy tính cơ bản · 0/1 bài (trả lời đúng +5 XP · sai −5 XP)', 'Studying: BASIC COMPUTER SKILLS · 0/1 lessons (Correct +5 XP · Wrong −5 XP)'],
    ['Học hôm nay: +0 XP', 'Studied today: +0 XP'],
    ['0/1 bài hoàn thành', '0/1 lessons completed'],
    ['Lesson 1: Chặn 1', 'Lesson 1: Unit 1'],
    ['1 video · 3 câu hỏi · 1 nội dung', '1 video · 3 questions · 1 item'],
    ['Chu kỳ 1–3–7 ngày · +15 XP', '1–3–7 day review · +15 XP'],
  ];

  for (const [vi, expected] of centerCases) {
    const out = translateText(vi, 'en');
    assert.equal(out, expected, `Center mismatch for "${vi}": got "${out}", expected "${expected}"`);
    assert.equal(VI_DIACRITIC.test(out), false, `Vietnamese leak in "${vi}" -> "${out}"`);
  }

  // Verify domAutoTranslator groups contiguous text runs even alongside inline icons (<svg/>)
  const domTr = read('client/src/i18n/domAutoTranslator.js');
  assert.match(domTr, /getContiguousTextRuns/);
  assert.match(domTr, /syncTextRun/);

  // Verify DashboardLayout uses 'Lịch học' (Schedule) instead of 'Lịch dạy' for student notifications
  const layout = read('client/src/components/DashboardLayout.jsx');
  assert.match(layout, /label:\s*role === 'student' \? 'Lịch học' : 'Lịch dạy'/);
});

test('Admin employee, teacher, payroll, and course-editor screenshot text translates in English', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const { formatStarBonusRule } = await import('../../client/src/utils/teacherCommission.js');
  const { buildTeacherPayoutTransferNote } = await import('../../client/src/utils/teacherPayoutNote.js');

  const cases = [
    ['Thêm Nhân viên mới', 'Add New Employee'],
    ['Thanh toán lương nhân viên', 'Employee Salary Payments'],
    ['Chưa có lịch sử trả lương', 'No salary payment history yet'],
    ['Ngày trả', 'Payment Date'],
    ['Chỉnh sửa quyền', 'Edit Permissions'],
    ['Tạo tài khoản nội bộ', 'Create Internal Account'],
    ['Đổi quyền', 'Change Permissions'],
    ['Tạo mật khẩu ngẫu nhiên', 'Generate Random Password'],
    ['Thưởng sao / tháng (VNĐ)', 'Star Bonus / Month (VND)'],
    ['Lương / buổi', 'Pay / Session'],
    ['Số tiền chuyển (VNĐ)', 'Transfer Amount (VND)'],
    ['Nội dung CK', 'Transfer Note'],
    ['Chọn từng khóa học từ danh mục Admin', 'Select Courses from the Admin Catalog'],
    ['Đồng bộ từ khóa Admin', 'Synced from Admin course'],
    ['Khóa Admin đã gỡ khỏi danh mục', 'Admin course removed from catalog'],
    ['Khóa video tự tạo', 'Custom video course'],
    ['Chưa có bài giảng', 'No lessons yet'],
    ['Giáo trình', 'Curriculum'],
    ['Mở giáo trình', 'Open curriculum'],
    ['Danh mục Admin hiện có', 'Admin catalog has'],
    ['chưa thêm', 'not added'],
    ['Đồng bộ từ khóa Admin', 'Synced from Admin course'],
    ['Khóa Admin đã gỡ khỏi danh mục', 'Admin course removed from catalog'],
    ['Khóa video tự tạo', 'Custom video course'],
    ['Chương mới', 'New section'],
    ['Bài học mới', 'New lesson'],
    ['Tên bài học', 'Lesson title'],
    ['Thời lượng (s)', 'Duration (s)'],
    ['Chống tua (antiSeek)', 'Prevent seeking (antiSeek)'],
    ['Cho phép mở bài sớm (allowEarlyAccess)', 'Allow early lesson access (allowEarlyAccess)'],
    ['Cho xem thử (khóa trả phí)', 'Allow preview (paid course)'],
    ['Thêm bài giảng mới', 'Add New Lesson'],
    ['Tải tệp lên', 'Upload file'],
    ['Mở / tải', 'Open / download'],
    ['Sửa tiêu đề', 'Edit title'],
    ['Xóa tài liệu', 'Delete material'],
    ['Chưa thiết lập URL', 'URL not set'],
    ['Lên', 'Move up'],
    ['Xuống', 'Move down'],
    ['Mời học Meet', 'Invite to Meet'],
    ['Phân tầng Model AI & Hạn mức theo gói học viên', 'AI Model Tiers & Limits by Student Plan'],
    ['Chốt chặn Fair-Use & Thông số kỹ thuật', 'Fair Use Thresholds & Technical Settings'],
    ['Model Câu khó & Ảnh', 'Hard Questions & Images Model'],
    ['Ngưỡng Fair-Use', 'Fair Use Threshold'],
    ['Tốc độ gửi tối đa', 'Maximum Request Rate'],
    ['Ưu đãi Giới thiệu bạn bè (Giảm học phí)', 'Refer a Friend (Tuition Discount)'],
    ['Lượt được giới thiệu', 'Referred Students'],
    ['Tạo mã kích hoạt', 'Create Activation Code'],
    ['Ghi chú lô', 'Batch Note'],
    ['Mọi gói', 'All Plans'],
    ['Đếm số học viên riêng biệt đánh giá từ 5 sao trở lên trong tháng. Khi đủ điều kiện, khoản thưởng được cộng vào lần trả lương tiếp theo; nếu chưa trả, khoản thưởng sẽ được giữ lại. Điểm uy tín trung bình vẫn được cộng dồn trong toàn bộ thời gian.', 'Counts distinct students who gave a 5-star rating or higher this month. Eligible bonuses are added to the next payroll; unpaid bonuses carry over. The average reputation score continues to accumulate over time.'],
    ['Chưa cấp quyền', 'Not Approved'],
    ['Thêm Phần/Chương mới', 'Add Section/Chapter'],
    ['Chương trình đào tạo', 'Curriculum'],
    ['Tài liệu đính kèm khóa học', 'Course Materials'],
    ['Xoá ngay', 'Delete Now'],
    ['Tất cả dữ liệu liên quan sẽ bị xoá vĩnh viễn.', 'All related data will be permanently deleted.'],
  ];

  for (const [vi, expected] of cases) {
    assert.equal(translateText(vi, 'en'), expected, `Expected "${vi}" -> "${expected}"`);
  }

  const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếểễìíịỉĩòóọỏõôồốổỗơờớợởỡùúụủũưừứựửữỳýỷỹđ]/i;
  const localizedComponents = [
    'client/src/components/EmployeeManagementTab.jsx',
    'client/src/components/StaffManagementTab.jsx',
    'client/src/components/admin/shared/EditTeacherModal.jsx',
    'client/src/components/admin/shared/TeacherPayoutModal.jsx',
    'client/src/components/admin/shared/ResetPasswordOtpModal.jsx',
    'client/src/components/admin/shared/ConfirmDeleteEntityModal.jsx',
    'client/src/components/admin/shared/AddTeacherModal.jsx',
    'client/src/components/admin/tabs/AdminTrainingTab.jsx',
    'client/src/components/AdminCourseBuilder.jsx',
    'client/src/components/admin/subscription/AdminAiModelPolicyPanel.jsx',
    'client/src/components/admin/subscription/AdminReferralConfigPanel.jsx',
    'client/src/components/admin/tabs/AdminSubscriptionTab.jsx',
    'client/src/components/admin/tabs/AdminMeetClassTab.jsx',
  ];
  const untranslatedUi = [];
  for (const rel of localizedComponents) {
    const source = read(rel);
    for (const [, args] of source.matchAll(/\btr\(([^)]*)\)/g)) {
      for (const [, vi] of args.matchAll(/'([^']+)'/g)) {
        const english = translateText(vi, 'en');
        if (VI_DIACRITIC.test(english)) untranslatedUi.push(`${rel}: ${vi}`);
      }
    }
  }
  assert.deepEqual(untranslatedUi, [], `Untranslated UI text:\n${untranslatedUi.join('\n')}`);

  assert.match(formatStarBonusRule({}, 'en'), /students rated .* this month/);
  assert.match(
    buildTeacherPayoutTransferNote([{ sessionNo: 2, studentName: 'Alex', date: '2026-12-27' }], {
      monthLabel: 'Month 12/2026',
      language: 'en',
    }),
    /^Session 2 - Alex \(.*\) · Month 12\/2026$/,
  );

  for (const rel of [
    'client/src/components/EmployeeManagementTab.jsx',
    'client/src/components/StaffManagementTab.jsx',
    'client/src/components/admin/shared/EditTeacherModal.jsx',
    'client/src/components/admin/shared/TeacherPayoutModal.jsx',
    'client/src/components/admin/shared/ResetPasswordOtpModal.jsx',
    'client/src/components/admin/shared/ConfirmDeleteEntityModal.jsx',
    'client/src/components/admin/shared/AddTeacherModal.jsx',
    'client/src/components/admin/tabs/AdminTrainingTab.jsx',
    'client/src/components/AdminCourseBuilder.jsx',
    'client/src/components/admin/subscription/AdminAiModelPolicyPanel.jsx',
    'client/src/components/admin/subscription/AdminReferralConfigPanel.jsx',
    'client/src/components/admin/tabs/AdminSubscriptionTab.jsx',
    'client/src/components/admin/tabs/AdminMeetClassTab.jsx',
  ]) {
    assert.match(read(rel), /useLanguage/, `${rel} should respond to language changes`);
  }
});

test('makeup attendance notifications translate across student and teacher account views', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  assert.equal(translateText('Yêu cầu điểm danh bù mới', 'en'), 'New Makeup Attendance Request');
  assert.equal(
    translateText('GV Giảng Viên Nâng Cao Online gửi yêu cầu (makeup) cho HV ĐẶNG NGA.', 'en'),
    'Instructor Giảng Viên Nâng Cao Online submitted a makeup attendance request for Student ĐẶNG NGA.',
  );
  assert.equal(
    translateText('GV Giảng Viên Nâng Cao Online điểm danh HV THẮNG PHÍ - THVP Nâng cao (1 kèm 1): buổi 2/10.', 'en'),
    'Instructor Giảng Viên Nâng Cao Online marked Student THẮNG PHÍ - THVP Nâng cao (1 kèm 1): Session 2/10.',
  );
  assert.equal(
    translateText('GV Alex gửi yêu cầu (substitute) cho HV Sam.', 'en'),
    'Instructor Alex submitted a substitute instructor request for Student Sam.',
  );
  assert.equal(
    translateText('GV Alex gửi yêu cầu (late_attendance) cho HV Sam.', 'en'),
    'Instructor Alex submitted a late attendance request for Student Sam.',
  );
});

test('15-screenshot EN audit: leaderboard trailing sep, catalog, course modal, notifications, daily practice, mascot coach', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const { buildStageCoachLine, buildStreakCoachLine } = await import('../../shared/dailyPractice/mascotCoachLines.mjs');
  const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

  const regressionCases = [
    // Image 1: Weekly leaderboard trailing inline separator
    ['0/2 ngày · ', '0/2 days · '],
    ['0/2 ngày · 28 min', '0/2 days · 28 min'],

    // Image 2: Show more courses button
    ['Hiển thị thêm 2 khóa học', 'Show 2 more courses'],
    ['Hiển thị thêm 1 khóa học', 'Show 1 more course'],

    // Image 3: CoursePreviewModal
    [
      'Chương trình GiaSuTinHoc24h · Trình bày tiểu luận, báo cáo thực tập, slide bảo vệ và xử lý bảng số liệu.',
      'GiaSuTinHoc24h Curriculum · Format essays, internship reports, thesis defense slides & data tables.',
    ],
    ['Bạn đang học thử (1 chủ đề đầu miễn phí)', 'You are on a free trial (first 1 topic free)'],
    [
      ' để mở toàn bộ bài học, phòng thi chứng chỉ & học Meet cùng giảng viên. Hết hạn sẽ khóa & đặt lại về ban đầu.',
      ' to unlock all lessons, exam room & live Meet with instructor. Access locks & resets upon expiry.',
    ],
    [
      ' để mở toàn bộ bài học, phòng thi chứng chỉ & học Meet cùng giảng viên · Học phí: 1.290.000đ. Hết hạn sẽ khóa & đặt lại về ban đầu.',
      ' to unlock all lessons, exam room & live Meet with instructor · Tuition: 1.290.000₫. Access locks & resets upon expiry.',
    ],
    ['Đăng ký & Chuyển khoản', 'Enroll & Bank Transfer'],
    ['Đăng ký & Chuyển khoản (1.290.000đ)', 'Enroll & Bank Transfer (1.290.000₫)'],
    ['Thời hạn học 12 tháng: Còn 365 ngày', 'Course duration 12 mo: 365 days left'],
    ['Phòng thi chứng chỉ đi kèm (1)', 'Included Certificate Exam Rooms (1)'],

    // Images 4 & 15: Finance & enrollment notifications
    ['Kích hoạt thành công Gói Hỏi AI Dài Hạn · 12 Tháng', 'Successfully activated Long-Term AI Plan · 12 mo'],
    ['Đã kích hoạt thành công Hỏi AI Dài Hạn · 12 Tháng!', 'Successfully activated Long-Term AI Plan · 12 mo!'],
    [
      'Sản phẩm: Gói Hỏi AI Dài Hạn · 12 Tháng\nThời gian mua: 01/12/2026\nSố tiền: 479.000đ (Chuyển khoản QR)',
      'Product: Long-Term AI Plan · 12 mo\nPurchased at: 01/12/2026\nAmount: 479.000₫ (QR Bank Transfer)',
    ],
    ['Đăng ký thành công Tin học Lớp 3 – Kết nối tri thức', 'Successfully enrolled in Grade 3 Informatics – Connect Knowledge'],
    ['Đăng ký thành công Word & PowerPoint Công sở Chuyên nghiệp', 'Successfully enrolled in Professional Office Word & PowerPoint'],
    ['Đăng ký thành công Tin học Lớp 1–2 (Khởi động)', 'Successfully enrolled in Grades 1–2 Informatics (Starter)'],

    // Images 5–12 & 14: Daily Practice units, videos, questions, order steps, choose course
    ['Khởi động & Màn hình nền Windows', 'Windows Startup & Desktop'],
    ['Quản lý Tệp & Thư mục (File Explorer)', 'File & Folder Management (File Explorer)'],
    ['Bài tập tự nhập: Chặng 2', 'Typed Exercises: Unit 2'],
    ['Video hướng dẫn: Làm quen Windows & Phím tắt nhanh', 'Tutorial Video: Getting Started with Windows & Quick Shortcuts'],
    [
      'Thanh nằm ở mép dưới màn hình chứa nút Start và đồng hồ hệ thống gọi là gì?',
      'What is the bar along the bottom edge of the screen containing the Start button and system clock called?',
    ],
    ['Taskbar (Thanh tác vụ)', 'Taskbar'],
    ['Sai', 'Incorrect'],
    ['Nút New desktop xuất hiện ở màn hình Task View.', 'The "New desktop" button appears on the Task View screen.'],
    [
      'Sắp xếp các bước ghim một ứng dụng yêu thích cố định lên thanh Taskbar:',
      'Order the steps to permanently pin a favorite app to the Taskbar:',
    ],
    [
      'Mở Start Menu hoặc tìm tên ứng dụng → Nhấp chuột phải vào biểu tượng ứng dụng → Chọn mục Pin to taskbar → Kiểm tra biểu tượng đã xuất hiện cố định trên thanh tác vụ',
      'Open the Start Menu or search for the app name → Right-click the app icon → Select "Pin to taskbar" → Verify the icon is now pinned on the Taskbar',
    ],
    ['Tin học Lớp 1–2', 'Grades 1–2 Informatics'],
    ['Tin học văn phòng cơ bản', 'Basic Office IT'],
    ['KHÓA HỌC POWERPOINT - CANVA LẺ', 'PowerPoint & Canva Single Course'],
  ];

  for (const [vi, expected] of regressionCases) {
    const out = translateText(vi, 'en');
    assert.equal(out, expected, `Regression mismatch for "${vi}": got "${out}", expected "${expected}"`);
    assert.equal(VI_DIACRITIC.test(out), false, `Vietnamese leak in "${vi}" -> "${out}"`);
  }

  // Image 13: Mascot stage bubble translates VI stageTitle and defaults 'bạn' -> 'friend' in EN
  const completedCoach = buildStageCoachLine({
    callName: 'Nhan',
    stageTitle: 'Khởi động & Màn hình nền Windows',
    done: true,
    lang: 'en',
  });
  assert.equal(
    completedCoach,
    'Nhan finished Windows Startup & Desktop brilliantly! Review it or jump to the next stage!',
  );
  assert.equal(VI_DIACRITIC.test(completedCoach), false);

  const defaultCallCoach = buildStageCoachLine({
    stageTitle: 'Quản lý Tệp & Thư mục (File Explorer)',
    progressPct: 10,
    lang: 'en',
  });
  assert.equal(
    defaultCallCoach,
    "Hi friend, let's conquer File & Folder Management (File Explorer) together right now!",
  );
  assert.equal(VI_DIACRITIC.test(defaultCallCoach), false);

  const defaultStreakCoach = buildStreakCoachLine({ streak: 3, lang: 'en' });
  assert.equal(VI_DIACRITIC.test(defaultStreakCoach), false);
});

test('Admin settings forms and expanded actions translate fully to English', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const cases = [
    ['Tên chủ tk', 'Account holder name'],
    ['Quản lý Học phí Khóa học', 'Course Fee Management'],
    ['Tên khóa học', 'Course Name'],
    ['Thêm khóa học mới', 'Add New Course'],
    ['Lưu ý giá cũ:', 'Existing pricing:'],
    ['Học viên đã đăng ký trước giữ nguyên giá cũ.', 'Previously enrolled students keep their existing price.'],
    ['Điều chỉnh từng học viên › Quản lý Học viên.', 'Adjust individual student pricing › Manage Students.'],
    ['Thời gian khuyến mãi', 'Discount Period'],
    ['Bắt đầu', 'Start'],
    ['Đã xuất bản, chưa có dàn ý chương.', 'Published without a chapter outline.'],
    ['Để trống cả hai nếu muốn giữ mức giảm không thời hạn. Khi đặt lịch, giá giảm chỉ áp dụng trong khoảng thời gian này.', 'Leave both empty for an unlimited discount. When scheduled, the discount applies only during this period.'],
    ['Để trống để dùng màu mặc định.', 'Leave blank to use the default color.'],
    ['Cấu hình Hóa đơn', 'Invoice Settings'],
    ['Logo · chữ ký · dấu mộc trên phiếu thu A5', 'Logo · signature · stamp on A5 receipts'],
    ['Logo hóa đơn (300x100px)', 'Invoice Logo (300x100px)'],
    ['Nội dung dấu mộc', 'Stamp Text'],
    ['Vd: đã thanh toán', 'e.g. paid'],
    ['Thêm chủ đề', 'Add Topic'],
    ['Tên chủ đề', 'Topic Name'],
    ['Thứ tự hiển thị', 'Display Order'],
    ['Khóa toàn bộ môn (bắt buộc mua gói mới được mở, kể cả Chặng 1)', 'Lock all topics (requires a new subscription to unlock, including Stage 1)'],
    ['Học viên luyện xong chủ đề sẽ được gợi ý xem video này; đang học video sẽ được gợi ý luyện chủ đề này.', 'Students will be prompted to watch this video after finishing the topic, or to practice the topic while watching the video.'],
    ['Bấm Soạn hạt ở từng hạt nước để thêm Video (có mốc trả lời), Nội dung, File, Trắc nghiệm 3 cấp hoặc Đề bài tập tự nhập.', 'Click Edit Drop on each drop to add a video (with answer checkpoints), content, files, three-level quizzes, or custom-answer exercises.'],
    ['Tạo form', 'Create Form'],
    ['Tên form', 'Form Name'],
    ['Tạo báo cáo', 'Create Report'],
    ['Tên báo cáo', 'Report Name'],
    ['Lưu báo cáo', 'Save Report'],
    ['Hoc vien', 'Students'],
    ['Xóa form và toàn bộ bài nộp?', 'Delete this form and all submissions?'],
    ['Thay đổi giá chỉ ảnh hưởng học viên đăng ký mới', 'Price changes only affect newly enrolled students'],
    ['Tải lên', 'Upload'],
    ['Thêm chi nhánh mới', 'Add New Branch'],
    ['Xóa chi nhánh', 'Delete Branch'],
    ['123 Đường ABC, Quận X', '123 ABC Street, District X'],
    ['Dùng làm prefix trong nội dung QR chuyển khoản (VD: CS1 TTH123 Nop hoc phi)', 'Used as the prefix in bank transfer QR details (e.g. CS1 TTH123 tuition payment)'],
    ['Môn thi trong Phòng Thi (3)', 'Exam Subjects (3)'],
    ['Sửa môn Excel Nâng Cao', 'Edit subject Excel Nâng Cao'],
    ['Xóa môn Excel Nâng Cao khỏi hệ thống', 'Delete subject Excel Nâng Cao from the system'],
    ['Chọn ngày lễ thủ công', 'Choose a Holiday Manually'],
    ['Thêm sự kiện / banner mới', 'Add Event / Banner'],
    ['Quản lý Banner Ngày lễ & Khung Avatar Đồng bộ', 'Holiday Banners & Synced Avatar Frames'],
    ['Tự động theo ngày (Mặc định)', 'Automatic by Date (Default)'],
    ['Hiển thị sớm trước ngày lễ (Tự động)', 'Show in Advance (Automatic)'],
    ['Mặc định đồng bộ', 'Default Sync'],
    ['Quốc Khánh (02/09)', 'National Day (Sep 2)'],
    ['Giáng Sinh Noel (25/12)', 'Christmas (Dec 25)'],
    ['01/09 – 03/09 (tự hiện sớm theo cấu hình)', '01/09 – 03/09 (shown early based on settings)'],
    ['Xem 3s', 'Preview for 3s'],
    ['Hiện/ẩn mật khẩu', 'Show/hide password'],
    ['Chọn vùng miền giọng đọc', 'Choose voice region'],
    ['Tối đa lượt AI liên tiếp', 'Maximum Consecutive AI Replies'],
    ['10 lượt / ngày', '10 replies / day'],
    ['GiaSuTinHoc24h AI Auto-Reply toàn hệ thống', 'GiaSuTinHoc24h System-Wide AI Auto-Reply'],
    ['Trung tâm kiểm soát', 'Control Center'],
    ['Ngưng hoạt động khóa học Khóa học Word (1 kèm 1)', 'Deactivate course Khóa học Word (1 kèm 1)'],
    ['Gộp môn thi từ THVP Nâng cao (1 kèm 1)', 'Merge exam subjects from THVP Nâng cao (1 kèm 1)'],
    ['Google Authenticator / Authy · đăng nhập nội bộ cần OTP 6 số.', 'Google Authenticator / Authy · internal sign-in requires a 6-digit OTP.'],
    [
      'Vô hiệu hóa chi nhánh "CS1"? Dữ liệu học viên và lịch dạy vẫn được giữ lại nhưng chi nhánh này sẽ không còn xuất hiện trong danh sách hoạt động.',
      'Deactivate branch "CS1"? Student and teaching schedule data will be preserved, but this branch will no longer appear in active lists.',
    ],
    ['Đối tượng (khớp tab Danh mục học viên) *', 'Audience (matches the Student Categories tab) *'],
    ['Trình độ (khớp bộ lọc Trình độ học viên)', 'Level (matches the student Level filter)'],
    ['Trang Học viên sẽ xếp khóa này vào:', 'Students will see this course under:'],
    ['Mô tả ngắn hiển thị trên thẻ khóa học', 'Short description shown on course cards'],
    ['PNG, JPG, WEBP hoặc GIF · tối đa 5MB', 'PNG, JPG, WEBP, or GIF · up to 5 MB'],
    ['2. Học phí, Thời hạn & Hiển thị', '2. Pricing, Duration & Visibility'],
    ['Kích hoạt gói GiaSuTinHoc24h (Mở toàn bộ bài tập & phòng thi)', 'Enable the GiaSuTinHoc24h plan (unlock all exercises & exam rooms)'],
    ['Cấp học / Nhóm đối tượng', 'Grade / Audience Group'],
    ['Trình độ mục tiêu', 'Target Level'],
    ['Tên phần mềm', 'Software Name'],
    ['Link tải / mở', 'Download / Open Link'],
    ['Đáp án - bấm chữ cái để chọn đúng', 'Answer - click a letter to mark the correct option'],
    ['File đề riêng (PDF / Excel)', 'Separate Exam File (PDF / Excel)'],
    ['Chọn file PDF / Excel', 'Choose PDF / Excel File'],
    ['Gợi ý chấm / đáp án mẫu', 'Grading Guide / Sample Answer'],
    ['Chấm điểm TL', 'Written Score'],
    ['Chấm lại', 'Regrade'],
    ['Bạn có chắc muốn xoá tài liệu', 'Are you sure you want to delete the material'],
    ['dành cho học viên không?', 'for this student?'],
    ['Học viên đang ở gói Vĩnh viễn. Việc cập nhật sẽ chuyển sang', 'This student is on a lifetime plan. Updating will switch them to'],
    ['Tên môn tự động đồng bộ từ Quản lý Khóa học', 'Subject name syncs automatically from Course Management'],
    ['Khóa tuần tự (hoàn thành bài trước mới mở bài sau)', 'Sequential Unlock (complete a lesson to unlock the next)'],
  ];

  for (const [vi, expected] of cases) {
    assert.equal(translateText(vi, 'en'), expected, vi);
  }
});

test('Admin access, catalog editor, and material actions translate their expanded UI', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const cases = [
    [
      'Hệ thống sẽ tạo/cập nhật khóa học Lớp 4–12 theo SGK, gồm chương và bài học chờ video. Khóa mới mặc định "Ẩn (Nháp)"; phần videoUrl để trống để quay sau.',
      'The system will create or update Grade 4–12 textbook courses, including chapters and lessons awaiting videos. New courses default to "Hidden (Draft)"; leave videoUrl blank to add videos later.',
    ],
    ['Chọn các lớp học được hiển thị trên Web & App của học viên này.', 'Choose which classes are visible on this student’s web and app.'],
    ['Mức truy cập', 'Access Level'],
    ['Ngày hết hạn (bỏ trống = vĩnh viễn)', 'Expiration Date (leave blank for no expiration)'],
    ['Bật/tắt nhanh quyền nhìn thấy hoặc thu hồi quyền của từng học viên.', 'Quickly toggle visibility or revoke access for each student.'],
    ['Danh sách học viên được phép hiển thị', 'Students with Class Visibility Access'],
    ['Tự chuyển các lớp đang "Ẩn (Nháp)" vừa chọn sang chế độ "Chỉ học viên được cấp quyền" để học viên thấy ngay', 'Automatically switch selected “Hidden (Draft)” classes to “Assigned Students Only” so students can see them immediately'],
    ['Trình chỉnh sửa Giao diện Danh mục khóa học GiaSuTinHoc24h', 'GiaSuTinHoc24h Course Catalog UI Editor'],
    ['Xem trước bố cục trang Danh mục học viên', 'Student Catalog Layout Preview'],
    ['1. Cài đặt hiển thị & Tiêu đề khu vực', '1. Display Settings & Section Title'],
    ['Hiện thanh Bộ lọc cấp học & trình độ (Tầng 2)', 'Show Grade & Level Filters (Section 2)'],
    ['Kiểu hiển thị hình ảnh', 'Image Display Mode'],
    ['Khóa học *', 'Course *'],
    ['- Chọn khóa học đã tạo -', '- Select a created course -'],
    ['Danh sách được đồng bộ trực tiếp từ các khóa học đã tạo.', 'This list syncs directly from created courses.'],
    ['Nếu điền link, học viên sẽ thấy nút "Mở link" thay vì tải file.', 'If you enter a link, students will see an “Open Link” button instead of a download button.'],
    ['Nội dung (có định dạng)', 'Content (formatted)'],
    ['GiaSuTinHoc24h · Quản lý khóa học', 'GiaSuTinHoc24h · Course Management'],
    ['Danh sách khóa học', 'Course List'],
    ['Phân quyền học viên', 'Student Access'],
    ['Trình độ (khớp bộ lọc học viên)', 'Level (matches student filters)'],
    ['Cấu hình nhanh Đối tượng, Trình độ (Cơ bản / Trung cấp / Nâng cao) và Quyền hiển thị ngay trên từng dòng.', 'Quickly configure Audience, Level (Basic / Intermediate / Advanced), and visibility on each row.'],
    ['Chế độ hiển thị', 'Visibility Mode'],
    ['Hiển thị banner', 'Show Banner'],
    ['Xóa khóa', 'Delete Class'],
    ['Các phân quyền hiển thị gắn với khóa này cũng sẽ bị gỡ bỏ.', 'Any visibility permissions tied to this course will also be removed.'],
  ];
  const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

  for (const [vi, expected] of cases) {
    const translated = translateText(vi, 'en');
    assert.equal(translated, expected, vi);
    assert.equal(VI_DIACRITIC.test(translated), false, `Vietnamese text leaked in: ${vi}`);
  }
});

test('Center student lesson practice, streak hero, and AI plans render fully in English', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const { buildHeroStreakTagline } = await import('../../shared/dailyPractice/heroTagline.mjs');
  const { AI_PACKAGES, AI_PACKAGE_CARDS } = await import('../../client/src/data/aiPackagesData.js');
  const VI_DIACRITIC = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếểễìíỉĩòóọỏõôồốộơờớợởỡùúụủũưừứửữựỳýỷỹđ]/i;

  const lessonCases = [
    ['0/10 câu đã xong', '0/10 questions completed'],
    ['Câu hỏi kiểm tra nhanh', 'Quick check questions'],
    ['Đang phát video', 'Playing video'],
    ['Kiểm tra trước', 'Previous test'],
    ['Tiếp tục luyện tập', 'Continue practice'],
    ['Xem video đến mốc 5:37 để mở Câu 1', 'Watch video to 5:37 to unlock Q1'],
    [
      'Đã xem 4:25 / 5:37 - xem tới đâu câu trắc nghiệm mở tới đó.',
      'Watched 4:25 / 5:37 — quiz questions unlock as you watch.',
    ],
  ];
  for (const [source, expected] of lessonCases) {
    assert.equal(translateText(source, 'en'), expected, source);
  }

  const streakLine = buildHeroStreakTagline({ playedToday: true, streak: 1 }, { mode: 'free' });
  assert.equal(
    translateText(streakLine, 'en'),
    'Awesome! You completed today’s streak (1 day) — 6 days left to earn +100 XP.',
  );
  const heroSource = read('client/src/components/student/dailyPractice/DailyPracticeHero.jsx');
  assert.match(heroSource, /renderHighlightedTagline\(tr\(tagline\)\)/);
  assert.match(heroSource, /days\?/);

  const packageCopy = Object.values(AI_PACKAGES).flatMap((plan) => [
    plan.badge,
    plan.name,
    plan.shortLabel,
    plan.durationLabel,
    plan.savingsLabel,
    plan.subtitle,
    plan.ctaLabel,
    ...plan.benefits,
  ]).concat(AI_PACKAGE_CARDS.flatMap((card) => [
    card.badge,
    card.title,
    card.subtitle,
    ...card.benefits,
  ])).filter(Boolean);
  for (const source of packageCopy) {
    const translated = translateText(source, 'en');
    assert.equal(VI_DIACRITIC.test(translated), false, `Vietnamese package copy leaked: ${source} -> ${translated}`);
  }
  assert.equal(
    translateText('27 lượt giải bài nâng cao & đọc ảnh/ngày (tối đa 12 ảnh)', 'en'),
    '27 advanced problem-solving & image-reading requests per day (up to 12 images)',
  );
  assert.equal(
    translateText('3 lượt giải file bài tập/ngày (Word, Excel, PDF)', 'en'),
    '3 exercise-file solutions per day (Word, Excel, PDF)',
  );

  const packagesView = read('client/src/components/ai/AIPackagesView.jsx');
  assert.match(packagesView, /const \{ language, tr \} = useLanguage\(\)/);
  assert.match(packagesView, /toLocaleString\('en-US'\).*VND/);
  assert.match(packagesView, /<span>\{tr\(benefit\)\}<\/span>/);
  const lessonView = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  assert.match(lessonView, /tr\(`\$\{confirmedCount\}\/\$\{totalCount\} câu đã xong`\)/);
  assert.match(lessonView, /tr\(unitFooterLabel\(nextUnit, 'next'\)\)/);
});

test('teacher, student and sign-up screens translate to English (web and app share the dictionary)', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const cases = {
    'Cấp tài khoản Giảng viên': 'Teacher accounts',
    'Đang nói chuyện · 17:29': 'In call · 17:29',
    'Thứ Bảy 02-01': 'Saturday 02-01',
    'Chào mừng An đến với GiaSuTinHoc24h!': 'Welcome An to GiaSuTinHoc24h!',
    'Mở rương thưởng & nhận phụ kiện Mascot': 'Open reward chests & get mascot accessories',
    'Chủ đề 1. Microsoft Excel': 'Topic 1. Microsoft Excel',
    'Còn 2 ngày 8 giờ': '2 days 8 hours left',
    'Nhiệm vụ hôm nay 1/3, có thưởng chờ nhận': "Today's quests 1/3, reward waiting",
    'Môn PowerPoint chưa có bài học nào.': 'PowerPoint has no lessons yet.',
    'Giảng viên: Thầy An': 'Teacher: An',
    '0/5 HV': '0/5 students',
    'Đã xếp lịch học thành công cho học viên vào ngày 1/1/2027 từ 18:00 đến 19:30.':
      'The lesson was scheduled for the student on 1/1/2027 from 18:00 to 19:30.',
  };
  for (const [vi, en] of Object.entries(cases)) assert.equal(translateText(vi, 'en'), en);
  // Chữ người dùng tự gõ thì giữ nguyên.
  assert.equal(translateText('Nguyễn Văn An: em nộp bài rồi ạ', 'en'), 'Nguyễn Văn An: em nộp bài rồi ạ');
});
