import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('DashboardLayout enforces unified 1180px desktop container for all accounts, full-width Inbox, and max-w-5xl practice exception', () => {
  const layout = read('client/src/components/DashboardLayout.jsx');

  // Unified standard desktop container (>= 1024px) for all accounts (student, teacher, admin, staff)
  assert.ok(
    layout.includes('lg:max-w-[1180px] lg:mx-auto lg:px-8 lg:py-6'),
    'DashboardLayout must apply unified lg:max-w-[1180px] lg:mx-auto lg:px-8 lg:py-6 desktop container',
  );
  // Zero double-padding on desktop scroll wrapper while keeping mobile padding untouched
  assert.ok(
    layout.includes('cms-page-gutter cms-shell-gutter py-3 sm:py-4 lg:px-0 lg:py-0'),
    'Scroll container must neutralize outer gutter/padding on desktop (>= 1024px) to avoid double padding',
  );
  // Exception 1: Inbox / BI / Immersive remain full-width & full-height
  assert.ok(
    layout.includes('cms-page min-w-0 w-full max-w-none flex-1 min-h-0 h-full flex flex-col overflow-hidden'),
    'Inbox/BI/Immersive pages must preserve max-w-none w-full full-height layout',
  );
  // Exception 2: Practice / Interactive lesson screens stay focused at max-w-5xl mx-auto
  assert.ok(
    layout.includes('lg:max-w-5xl lg:mx-auto lg:px-8 lg:py-6'),
    'Active practice/interactive lesson pages must keep max-w-5xl mx-auto focus container on desktop',
  );
  assert.ok(layout.includes("data-desktop-container="), 'DashboardLayout should expose data-desktop-container marker');
});

test('All card-based pages neutralize conflicting inner desktop max-w/px padding and unify space-y-6 & gap-5 rhythm', () => {
  const indexCss = read('client/src/index.css');
  const catalogCss = read('client/src/components/student/courses/catalogMarketplace.css');
  const studentDashboard = read('client/src/components/StudentDashboard.jsx');
  const overview = read('client/src/components/student/StudentOverviewTab.jsx');
  const catalog = read('client/src/components/student/courses/StudentCoursesCatalogPage.jsx');
  const scheduleTab = read('client/src/components/student/StudentScheduleTab.jsx');
  const scheduleView = read('client/src/components/student/StudentScheduleView.jsx');
  const materialsLms = read('client/src/components/StudentTrainingLMS.jsx');
  const feedBoard = read('client/src/components/FeedBoard.jsx');
  const support = read('client/src/components/SupportEntryPage.jsx');
  const profile = read('client/src/components/student/StudentProfileTab.jsx');
  const dailyPractice = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  const pathVideoModal = read('client/src/components/student/dailyPractice/PathVideoModal.jsx');
  const xpShop = read('client/src/components/student/dailyPractice/GiaSuTinHoc24hXPShop.jsx');
  const teacherOverview = read('client/src/components/teacher/TeacherOverviewTab.jsx');
  const teacherProfile = read('client/src/components/teacher/TeacherProfileTab.jsx');

  // CSS rules for >= 1024px alignment
  assert.match(indexCss, /@media \(min-width: 1024px\) \{\s*\.cms-feed-column \{\s*max-width: none;/);
  assert.match(indexCss, /@media \(min-width: 1024px\) \{\s*\.cms-sd-page \{\s*padding-inline: 0;\s*padding-block: 0;/);
  assert.match(catalogCss, /@media \(min-width: 1024px\) \{[\s\S]*?\.dew-marketplace-canvas[\s\S]*?background: transparent;/);

  // StudentDashboard removes redundant top spacer on desktop
  assert.ok(studentDashboard.includes('className="pt-4 lg:hidden"'), 'StudentDashboard must hide redundant top pt-4 spacer on desktop');

  // Tổng quan: unified lg:!gap-6 and lg:gap-5 column gaps
  assert.ok(overview.includes('lg:!gap-6 lg:mb-0'), 'StudentOverviewTab must use 24px vertical gap on desktop');
  assert.ok(overview.includes('lg:grid-cols-12 lg:gap-5'), 'Center StudentOverviewTab must use gap-5 between grid columns');
  assert.ok(overview.includes('md:gap-5 lg:gap-5 xl:grid-cols-12'), 'DewSkill StudentOverviewTab must use gap-5 between grid columns');

  // Danh mục khóa học: zero double horizontal padding on desktop, unified space-y-6 & gap-5
  assert.ok(catalog.includes('lg:px-0 lg:py-0'), 'StudentCoursesCatalogPage must remove outer canvas padding on desktop');
  assert.ok(catalog.includes('max-w-7xl lg:max-w-none lg:space-y-6'), 'StudentCoursesCatalogPage inner wrapper must fill 1180px container with space-y-6');
  assert.ok(catalog.includes('lg:grid-cols-12 lg:gap-5'), 'StudentCoursesCatalogPage hero grid must use lg:gap-5');

  // Lịch học
  assert.ok(scheduleTab.includes('lg:pb-0'), 'StudentScheduleTab must clear bottom padding on desktop');
  assert.ok(scheduleView.includes('lg:space-y-6'), 'StudentScheduleView must use lg:space-y-6 between sections');

  // Bài tập & tài nguyên
  assert.ok(materialsLms.includes('mb-5 lg:mb-6'), 'StudentTrainingLMS tab bar must align to 24px spacing on desktop');
  assert.ok(materialsLms.includes('lg:grid-cols-4 gap-4 md:gap-5'), 'StudentTrainingLMS grids must use gap-5');

  // Bảng tin
  assert.ok(feedBoard.includes('cms-feed-column pt-4 pb-8 space-y-4 lg:pt-0 lg:pb-0 lg:space-y-6'), 'FeedBoard must align vertically and expand to 1180px on desktop');

  // Hỗ trợ
  assert.ok(support.includes('max-w-5xl lg:max-w-none pt-4 pb-12 px-3 sm:px-6 lg:px-0 lg:py-0 space-y-6'), 'SupportEntryPage must align flush to 1180px container on desktop');
  assert.ok(support.includes('grid grid-cols-1 sm:grid-cols-2 gap-3'), 'SupportEntryPage contact strip must stack on phones and use two columns above');

  // Hồ sơ (Học viên & Giảng viên)
  assert.ok(profile.includes('max-w-6xl lg:max-w-none mx-auto space-y-4 sm:space-y-5 lg:space-y-6 py-2 sm:py-4 lg:py-0 px-1 sm:px-2 lg:px-0'), 'StudentProfileTab must align flush to 1180px container on desktop');
  assert.ok(teacherProfile.includes('max-w-6xl lg:max-w-none mx-auto space-y-4 sm:space-y-5 lg:space-y-6 py-2 sm:py-4 lg:py-0 px-1 sm:px-2 lg:px-0'), 'TeacherProfileTab must align flush to 1180px container on desktop');
  assert.ok(teacherOverview.includes('lg:py-0 space-y-4 lg:space-y-6'), 'TeacherOverviewTab must align top padding and space-y-6 on desktop');

  // Luyện tập hằng ngày & Cửa hàng XP + Video tương tác
  assert.ok(dailyPractice.includes('dp-shell mx-auto w-full max-w-5xl'), 'Center active lesson view in DailyPracticePage must keep max-w-5xl mx-auto');
  assert.match(dailyPractice, /dp-shell mx-auto w-full min-w-0 max-w-6xl lg:max-w-none space-y-4 md:space-y-5 lg:space-y-6/, 'DailyPracticePage home view must fill 1180px container with lg:space-y-6');
  assert.ok(dailyPractice.includes('lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-5'), 'DailyPracticePage 2-col grid must use lg:gap-5');
  assert.ok(pathVideoModal.includes('max-w-5xl mx-auto'), 'PathVideoModal must use max-w-5xl mx-auto');
  assert.ok(xpShop.includes('lg:px-0 lg:py-0 lg:!bg-none lg:!bg-transparent'), 'GiaSuTinHoc24hXPShop must clear double canvas padding on desktop');
  assert.ok(xpShop.includes('max-w-5xl lg:max-w-none space-y-6'), 'GiaSuTinHoc24hXPShop must fill 1180px container on desktop');
});
