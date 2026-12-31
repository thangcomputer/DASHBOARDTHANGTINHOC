'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('AppSidebar prioritizes student schedule & assignments and compacts footer to utility strip + action row', () => {
  const sidebar = read('client/src/components/AppSidebar.jsx');

  // Core learning space ordering: Tổng quan -> Lịch học -> Bài tập và tài nguyên -> Luyện tập -> Phòng thi -> Hộp thư
  const dashIdx = sidebar.indexOf("key: 'dashboard', icon: Home");
  const schedIdx = sidebar.indexOf("key: 'schedule', icon: CalendarDays");
  const matIdx = sidebar.indexOf("key: 'materials-files', icon: FileBox");
  const pracIdx = sidebar.indexOf("key: 'daily-practice', icon: Gamepad2");
  const examIdx = sidebar.indexOf("key: 'exam', icon: GraduationCap");
  const inboxIdx = sidebar.indexOf("key: 'inbox', icon: MessageCircle");

  assert.ok(dashIdx > 0 && dashIdx < schedIdx, 'Lịch học phải đứng ngay sau Tổng quan');
  assert.ok(schedIdx < matIdx, 'Bài tập và tài nguyên đứng ngay sau Lịch học');
  assert.ok(matIdx < pracIdx, 'Luyện tập đứng sau Bài tập và tài nguyên');
  assert.ok(pracIdx < examIdx, 'Phòng thi đứng sau Luyện tập');
  assert.ok(examIdx < inboxIdx, 'Hộp thư đứng sau Phòng thi');

  // Compact footer: utility strip combines LanguageSwitcher, ThemeModeCard, mute, and pin
  assert.ok(sidebar.includes('pb-6 space-y-0.5 overflow-y-auto'), 'giữ cấu trúc cuộn nav');
  assert.ok(sidebar.includes('<LanguageSwitcher variant="pill" shape="segmented" theme={isDark ? \'dark\' : \'light\'} showIcon={false} />'));
  assert.ok(sidebar.includes('<ThemeModeCard variant="pill" shape="segmented" />'));
  assert.ok(sidebar.includes('config.bottomItems.length === 2'));
  assert.ok(sidebar.includes('min-h-[38px]'));

  // Mobile drawer mirrors compact 2-row footer: utility strip + Hồ sơ / Đăng xuất action row
  const mobileNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.ok(mobileNav.includes('drawerFooterUtilityBar'));
  assert.ok(mobileNav.includes('drawerFooterActionRow'));
  assert.ok(mobileNav.includes('<LanguageSwitcher variant="pill"'));
  assert.ok(mobileNav.includes('<ThemeSwitcherCard variant="pill" />'));
  assert.ok(mobileNav.includes('drawerFooterSoundBtn'));
  assert.ok(mobileNav.includes('drawerFooterProfileBtn'));
  assert.ok(mobileNav.includes('drawerFooterLogoutBtn'));
  assert.ok(!mobileNav.includes('>Ngôn ngữ</Text>'));
  assert.ok(!mobileNav.includes('>Giao diện</Text>'));
});

test('StudentOverviewTab uses real course names in nextLessons and prioritizes schedule & tasks above fold', () => {
  const overview = read('client/src/components/student/StudentOverviewTab.jsx');

  assert.ok(
    overview.includes("name: item.course || item.title || item.subject || item.content || item.courseName || currentCourseName || 'Buổi học'"),
    'Lịch học tiếp theo phải ưu tiên tên khóa học thực (item.course)',
  );
  assert.ok(
    overview.includes("item.teacherName || item.teacher || ''"),
    'Lịch học tiếp theo lưu tên giảng viên',
  );

  // Center student left column: Lịch học hôm nay -> Khóa học của tôi -> Học tiếp 1 chạm
  const leftOrderMatch = overview.match(/\{\s*todayScheduleSection\s*\}\s*\{\s*centerCourseSection\s*\}\s*\{\s*resumeOneTapCard\s*\}/);
  assert.ok(leftOrderMatch, 'Cột trái Trung tâm ưu tiên Lịch học hôm nay -> Khóa học của tôi -> Học tiếp 1 chạm');

  // Right column: Việc cần làm hôm nay -> Bảng xếp hạng tuần
  const tasksPos = overview.indexOf('{todayTasksSection}');
  const lbPos = overview.indexOf('<LearningLeaderboardCard dewdropStyle={freePortalUi} />');
  assert.ok(tasksPos > 0 && lbPos > 0 && tasksPos < lbPos, 'Việc cần làm hôm nay đứng trên Bảng xếp hạng tuần');

  // Primary button focus when class is live
  assert.ok(overview.includes('const hasLiveTodayClass = todayClasses.some((c) => c.live);'));
  assert.ok(overview.includes("variant={hasLiveTodayClass ? 'secondary' : 'primary'}"));

  // Clock icon instead of Plus in Lịch học tiếp theo
  const nextSectionStart = overview.indexOf('Lịch học tiếp theo');
  const nextSectionEnd = overview.indexOf('const centerCourseSection');
  assert.ok(nextSectionStart > 0 && nextSectionEnd > nextSectionStart);
  const nextSectionSlice = overview.slice(nextSectionStart, nextSectionEnd);
  assert.ok(nextSectionSlice.includes('<Clock size={10}'), 'Lịch học tiếp theo dùng icon Clock thay cho dấu +');
  assert.ok(!nextSectionSlice.includes('<Plus '), 'Lịch học tiếp theo không dùng icon Plus gây hiểu nhầm');
});

test('WelcomeHero compacts desktop spacing and DewHeaderSearchAI hides Ctrl K for students', () => {
  const hero = read('client/src/components/WelcomeHero.jsx');
  assert.ok(hero.includes('md:px-6 md:py-4'), 'WelcomeHero desktop dùng padding gọn hơn');
  assert.ok(hero.includes('w-28 h-24 md:w-36 md:h-28'), 'Artwork 3D seasonal desktop kích thước cân đối');
  assert.ok(hero.includes('seasonalTheme.holidayPillText'), 'WelcomeHero hỗ trợ badge ngày lễ');
  assert.ok(!hero.includes('overviewSafeSize'), 'Không còn symbol lỗi overviewSafeSize');

  const searchAi = read('client/src/components/ui/DewHeaderSearchAI.jsx');
  assert.ok(searchAi.includes('showShortcut = true'));
  assert.ok(searchAi.includes('{showShortcut ? ('));

  const layout = read('client/src/components/DashboardLayout.jsx');
  assert.ok(layout.includes("showShortcut={role !== 'student'}"), 'Ẩn badge Ctrl K với học viên');
  assert.ok(layout.includes('pr-1.5 sm:pr-2'), 'Chừa khoảng trống phải cho chuông thông báo topbar');
});

test('StudentTrainingLMS declares courseIdAliasesMemo and addOwnedCourseIds before effects, and AppSidebar clears drawer focus cleanly', () => {
  const lms = read('client/src/components/StudentTrainingLMS.jsx');
  const aliasDeclIdx = lms.indexOf('const courseIdAliasesMemo = useCallback');
  const ownedDeclIdx = lms.indexOf('const addOwnedCourseIds = useCallback');
  const effectDepIdx = lms.indexOf('[selectedCourse, addOwnedCourseIds, courseIdAliasesMemo]');
  assert.ok(aliasDeclIdx > 0 && ownedDeclIdx > 0 && effectDepIdx > 0);
  assert.ok(aliasDeclIdx < effectDepIdx, 'courseIdAliasesMemo phải khai báo trước useEffect dùng nó');
  assert.ok(ownedDeclIdx < effectDepIdx, 'addOwnedCourseIds phải khai báo trước useEffect dùng nó');

  const sidebar = read('client/src/components/AppSidebar.jsx');
  assert.ok(sidebar.includes('inert={!mobileOpen}'), 'Drawer mobile cần inert khi đóng để không giữ focus');
  assert.ok(
    sidebar.includes('blurActiveInside(mobileDrawerRef.current)'),
    'AppSidebar blur phần tử đang focus trong drawer trước khi đóng',
  );
});

test('Responsive narrow-window polish: AppSidebar uses inert on bottom docks, grids stack cleanly when pinned, and Leaderboard/DailyPracticeHero/Inbox never crush text', () => {
  const sidebar = read('client/src/components/AppSidebar.jsx');
  assert.ok(sidebar.includes('const mobileDockRef = useRef(null);'));
  assert.ok(sidebar.includes('inert={!footerShown}'));
  assert.ok(!sidebar.includes('aria-hidden={!footerShown}'));
  assert.ok(!sidebar.includes('aria-hidden={!mobileOpen}'));
  const studentDockStart = sidebar.indexOf("role === 'student' && !isTabletOrLarger ? (");
  const studentDockEnd = sidebar.indexOf(') : (', studentDockStart);
  const studentDock = sidebar.slice(studentDockStart, studentDockEnd);
  const studentTabOrder = ['key: \'schedule\'', 'key: \'daily-practice\'', 'key: \'dashboard\'', 'key: \'inbox\'', 'key: \'profile\'']
    .map((key) => studentDock.indexOf(key));
  assert.ok(studentTabOrder.every((index) => index >= 0));
  assert.deepEqual(studentTabOrder, [...studentTabOrder].sort((a, b) => a - b));
  assert.ok(studentDock.includes("const isHome = tab.key === 'dashboard';"));
  assert.ok(studentDock.includes('w-11 h-11 rounded-full border-2 border-white bg-red-600'));

  const indexCss = read('client/src/index.css');
  assert.match(indexCss, /html\.cms-sidebar-pinned \.cms-overview-grid/);
  assert.match(indexCss, /\.cms-overview-shell\s*>\s*\.cms-overview-split\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*!important;/);
  assert.match(indexCss, /\.cms-overview-shell\s*>\s*\.cms-overview-split\s*>\s*\*\s*\{\s*grid-column:\s*1\s*\/\s*-1;/);
  assert.match(indexCss, /@container overview \(min-width:\s*900px\)\s*\{[\s\S]*?\.cms-overview-shell\s*>\s*\.cms-overview-split\s*\{\s*grid-template-columns:\s*repeat\(12,\s*minmax\(0,\s*1fr\)\)\s*!important;/);

  const overview = read('client/src/components/student/StudentOverviewTab.jsx');
  assert.ok(overview.includes('cms-overview-grid grid min-w-0'));

  const dailyPage = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.ok(dailyPage.includes('cms-overview-grid flex flex-col'));

  const lb = read('client/src/components/student/LearningLeaderboardCard.jsx');
  assert.ok(lb.includes('min-w-[200px] flex-1'));
  assert.ok(lb.includes('flex flex-wrap items-center justify-between gap-2.5'));

  const hero = read('client/src/components/student/dailyPractice/DailyPracticeHero.jsx');
  assert.ok(hero.includes('xl:flex-row xl:items-center xl:gap-6'));
  assert.ok(hero.includes('useSeasonalBannerTheme') || hero.includes('getSeasonalBannerTheme'));
  assert.ok(hero.includes('seasonalTheme.mascotImage'));
  assert.ok(hero.includes('seasonalTheme.holidayPillText'));
  assert.ok(!hero.includes('trả lời đúng +5 XP · sai −5 XP'));
  assert.ok(hero.includes("style={{ boxShadow: 'none' }}"));
  assert.ok(hero.includes('<Play size={14} fill="currentColor" aria-hidden="true" />'));

  const inbox = read('client/src/components/Inbox.jsx');
  assert.ok(inbox.includes('md:w-[clamp(260px,36%,310px)]'));
  assert.ok(inbox.includes('hidden sm:inline md:hidden xl:inline whitespace-nowrap'));
  assert.ok(inbox.includes('className="text-xs text-slate-500 font-medium truncate"'));
});

test('Inbox & FloatingMessenger chat images shrink-wrap tightly without cropping or oversized Phóng to overlay', () => {
  const inbox = read('client/src/components/Inbox.jsx');
  assert.ok(inbox.includes('cms-chat-bubble--media w-fit max-w-[min(320px,74vw)]'));
  assert.ok(inbox.includes('block w-auto h-auto max-w-[min(320px,74vw)] max-h-[280px] sm:max-h-[300px] object-contain select-none'));
  assert.ok(inbox.includes('group-hover/img:opacity-100 group-focus-visible/img:opacity-100'));
  assert.ok(!inbox.includes('<ZoomIn size={12} /> Phóng to'), 'Không giữ chữ Phóng to đè cố định lên ảnh nhỏ');
  assert.ok(inbox.includes('const anchorReactionOnImage = isInlineImageBubble && !attachmentCaption(msg);'));
  assert.ok(inbox.includes("anchorReactionOnImage ? 'right-1.5 !-bottom-2.5' : 'right-1'"));

  const indexCss = read('client/src/index.css');
  assert.match(indexCss, /\.cms-chat-bubble--media\s*\{[\s\S]*?width:\s*fit-content;/);
  assert.match(indexCss, /\.cms-fm-img\s*\{[\s\S]*?object-contain/);
});

test('Modal width rules for .dew-modal and .cms-modal-panel stay in @layer components so Tailwind max-w-* utilities are never overridden to 100vw', () => {
  const indexCss = read('client/src/index.css');
  assert.match(
    indexCss,
    /@layer components\s*\{[\s\S]*?\.cms-sheet,\s*\.dew-modal\s*\{\s*max-width:\s*calc\(100vw - 1rem\);/,
    '.dew-modal max-width fallback must live inside @layer components',
  );
  assert.doesNotMatch(
    indexCss,
    /\.cms-sheet,\s*\.cms-modal-panel,\s*\.dew-modal\s*\{[^}]*max-width:\s*calc\(100vw/,
    'Unlayered .dew-modal must not set max-width: calc(100vw...) after Tailwind utilities',
  );
});

test('GiaSuTinHoc24h DailyPracticePage uses compact unified DailyPracticeHero and displays all enrolled courses directly above the path/goal grid', () => {
  const dp = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  const heroIdx = dp.indexOf('<DailyPracticeHero');
  const switcherIdx = dp.indexOf('aria-label="Đổi khóa học đã đăng ký"');
  const gridIdx = dp.indexOf('cms-overview-grid flex flex-col');

  assert.ok(heroIdx !== -1 && switcherIdx !== -1 && gridIdx !== -1, 'DailyPracticePage must render Hero, Enrolled Courses bar, and main grid');
  assert.ok(heroIdx < switcherIdx && switcherIdx < gridIdx, 'Enrolled Courses switcher must sit below DailyPracticeHero and directly above the path/goal grid');
  assert.ok(!dp.slice(heroIdx, switcherIdx).includes('courseSwitcher='), 'DailyPracticeHero should use the unified compact layout without top courseSwitcher row for DewSkill');
  assert.ok(dp.includes('Khóa học của tôi'), 'Course list includes both enrolled and trial courses');
  assert.ok(dp.includes('{enrolledCourses.length}'), 'Enrolled courses section must show total registered count');
  assert.ok(dp.includes('enrolledCourses.map((course)'), 'Enrolled courses section must render every registered class');
  assert.doesNotMatch(dp, /mobileCourseMenuRef[\s\S]{0,120}\bsticky\b/, 'DewSkill narrow quick bar must not stick/float over content on scroll');
  assert.doesNotMatch(dp, /top-\[62px\]/, 'DewSkill narrow quick bar must not add top-[62px] on top of scroll-padding-top');
});

test('VideoLessonWorkspace header and fullscreen dialog stay responsive on narrow viewports without giant pill deformation or rounded fullscreen edges', () => {
  const ws = read('client/src/components/student/dailyPractice/VideoLessonWorkspace.jsx');
  const tokens = read('client/src/styles/giasutinhoc24h-tokens.css');

  assert.match(ws, /className="fixed inset-0 z-\[9200\] flex flex-col overflow-hidden !rounded-none/);
  assert.match(ws, /<header className="mx-auto flex w-full max-w-5xl flex-col gap-2\.5 rounded-2xl[\s\S]*?md:flex-row md:items-center md:justify-between/);
  assert.doesNotMatch(ws, /<header[^>]*rounded-full/);
  assert.match(tokens, /\[data-theme="giasutinhoc24h"\] \[role="dialog"\]:not\(\.fixed\.inset-0\)/);
});
