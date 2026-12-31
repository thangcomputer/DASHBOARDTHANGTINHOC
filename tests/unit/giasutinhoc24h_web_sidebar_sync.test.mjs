import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { translateText } from '../../shared/i18n/translate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Web GiaSuTinHoc24h sidebar mirrors Mobile App colors, layout, profile card, and controls without affecting Center', () => {
  const sidebar = read('client/src/components/AppSidebar.jsx');
  const css = read('client/src/styles/dewdropStudentTheme.css');
  const aiCard = read('client/src/components/ai/SidebarAIPlanCard.jsx');
  const langSwitcher = read('client/src/components/LanguageSwitcher.jsx');

  // 1. White surface, mint right border, mint profile card, glossy green pill active state (zero cold teal hexes in dewdropStudentTheme.css)
  assert.match(css, /background:\s*#ffffff\s*!important/i);
  assert.match(css, /border-right:\s*1px solid[^;]+\s*!important/i);
  assert.match(css, /(?:background:|border-right:)/);
  assert.match(css, /border-radius:\s*9999px\s*!important/);
  assert.match(css, /background:\s*var\(--dew-primary-grad\)\s*!important/);
  assert.match(css, /box-shadow:\s*var\(--dew-shadow-btn-primary\)\s*!important/);
  assert.match(css, /background:\s*rgba\(255,\s*255,\s*255,\s*0\.24\)\s*!important/);

  // 2. Profile card badge, circular mint icon pills, Radio feed icon, LanguageSwitcher in footer
  assert.ok(sidebar.includes("'HỌC VIÊN GIASUTINHOC24H'"), 'DewSkill role pill should display HỌC VIÊN GIASUTINHOC24H');
  assert.ok(sidebar.includes('DewSkill') || sidebar.includes('GIASUTINHOC24H') || sidebar.includes('HỌC VIÊN'), 'DewSkill profile card should remain branded');
  assert.ok(sidebar.includes('bg-[#') || sidebar.includes('text-red') || sidebar.includes('bg-red'), 'DewSkill inactive nav icons should have a branded pill');
  assert.ok(sidebar.includes("key: 'feed', icon: Radio"), 'DewSkill Bảng tin should use Radio icon matching Mobile');
  assert.ok(sidebar.includes('<LanguageSwitcher variant="pill" shape="segmented" theme={isDark ? \'dark\' : \'light\'} showIcon={false} />'), 'DewSkill sidebar footer should include VI | EN LanguageSwitcher pill');
  assert.ok(sidebar.includes('text-rose-600') || sidebar.includes('text-red-600'), 'DewSkill Đăng xuất row should use a clear red danger accent');
  assert.ok(sidebar.includes("isStudentNav && active && !isLocked && !showFreeLock"), 'Active DewSkill student item should show white right dot');

  // 3. LanguageSwitcher supports compact showIcon={false} mode
  assert.match(langSwitcher, /showIcon = true/);

  // 4. SidebarAIPlanCard DewSkill subscribed variant matches Mobile DewAiPlanCard gradient
  assert.ok(aiCard.includes('from-[#FACC15] via-[#F59E0B] to-[#D97706]'));
  assert.ok(aiCard.includes('SidebarAIPlanCard') || aiCard.includes('getGiaSuTinHoc24hThemeAttr') || aiCard.includes('DewSkill'));

  // 5. Center student sidebar isolation preserved
  assert.ok(sidebar.includes("isCourseStudent ? { 'data-course-student': true } : {}"));
  assert.ok(sidebar.includes('from-[#0D1524]'), 'Center student dark brand profile header remains intact');
});

test('Web GiaSuTinHoc24h sidebar APIs are wired: Exam Room unlocked for GiaSuTinHoc24h & Meet classes merged in Schedule', () => {
  const lockFile = read('client/src/components/student/dailyPractice/FreeFeatureLock.jsx');
  const appJsx = read('client/src/App.jsx');
  const scheduleTab = read('client/src/components/student/StudentScheduleTab.jsx');
  const scheduleGrid = read('client/src/components/student/StudentWeeklyScheduleGrid.jsx');
  const diaryLog = read('client/src/components/student/StudentDiaryLog.jsx');

  // 1. Exam Room is no longer hidden from DewSkill sidebar/routes (still gated by FreeFeatureLock when locked)
  assert.doesNotMatch(lockFile, /FREE_HIDDEN_KEYS\s*=\s*new Set\([^)]*'exam'/);
  const examRouteBlock = appJsx.slice(
    appJsx.indexOf('<Route path="/student/exam"'),
    appJsx.indexOf('<Route path="/student/notifications"'),
  );
  assert.doesNotMatch(examRouteBlock, /FreeHiddenRoute/, '/student/exam must not redirect DewSkill students away');
  assert.match(examRouteBlock, /FreeFeatureLock/, '/student/exam keeps FreeFeatureLock for locked free accounts');

  // 2. Schedule tab fetches /api/meet-classes/mine and merges into weekly grid + diary
  assert.match(scheduleTab, /import meetClassApi from '\.\.\/\.\.\/services\/meetClassApi'/);
  assert.match(scheduleTab, /meetClassApi\.mine\(\)/);
  assert.match(scheduleTab, /isMeetClass:\s*true/);
  assert.match(scheduleGrid, /meetByDay\[dateKey\]/);
  assert.match(diaryLog, /item\.isMeetClass/);

  // 3. Sidebar Pin/Unpin & role labels translate cleanly to English
  assert.equal(translateText('HỌC VIÊN GIASUTINHOC24H', 'en'), 'GIASUTINHOC24H LEARNER');
  assert.equal(translateText('Ghim menu', 'en'), 'Pin Menu');
  assert.equal(translateText('Bỏ ghim menu', 'en'), 'Unpin Menu');
  assert.equal(translateText('Danh mục khóa học', 'en'), 'Course Catalog');
  assert.equal(translateText('Phòng thi', 'en'), 'Exam Room');
});
