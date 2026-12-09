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
  assert.ok(sidebar.includes('<LanguageSwitcher variant="pill" theme={isDark ? \'dark\' : \'light\'} showIcon={false} />'));
  assert.ok(sidebar.includes('<ThemeModeCard variant="pill" />'));
  assert.ok(sidebar.includes('config.bottomItems.length === 2'));
  assert.ok(sidebar.includes('min-h-[38px]'));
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
  assert.ok(hero.includes('w-20 h-20 md:w-24 md:h-24'), 'Mascot desktop kích thước gọn');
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
    sidebar.includes('mobileDrawerRef.current?.contains(document.activeElement)'),
    'AppSidebar blur phần tử đang focus trong drawer trước khi đóng',
  );
});
