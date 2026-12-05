import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('Web & Mobile Leaderboard CTA uses glossy DewDrop buttons across all accounts', () => {
  const webLb = read('client/src/components/student/LearningLeaderboardCard.jsx');
  const mobLb = read('thang-tin-hoc-mobile/src/components/LearningLeaderboardCard.tsx');

  assert.match(webLb, /className="dew-btn-primary[^"]*"[\s\S]*?Vào học ngay/);
  assert.doesNotMatch(webLb, /bg-emerald-600[^>]*>[\s\S]*?Vào học ngay/);
  assert.match(mobLb, /<DewButton[\s\S]*?label="Vào học ngay"/);
});

test('Web & Mobile Language/Theme switchers and Header AI pill apply DewDrop styling uniformly', () => {
  const webLang = read('client/src/components/LanguageSwitcher.jsx');
  const webTheme = read('client/src/components/ThemeModeCard.jsx');
  const webAi = read('client/src/components/ui/AiSearchPillButton.jsx');
  const webSidebar = read('client/src/components/AppSidebar.jsx');

  assert.match(webLang, /'dew-btn-primary text-white'/);
  assert.match(webTheme, /'dew-btn-primary text-white'/);
  assert.match(webAi, /ai-search-pill-btn__badge dew-btn-primary/);
  assert.match(webSidebar, /bg-\[#DCFCE7\][\s\S]*?text-\[#15803D\]/);

  const mobLang = read('thang-tin-hoc-mobile/src/components/LanguageSwitcher.tsx');
  const mobTheme = read('thang-tin-hoc-mobile/src/components/ThemeSwitcherCard.tsx');
  const mobAi = read('thang-tin-hoc-mobile/src/components/ai/AiSearchHeaderButton.tsx');
  const mobNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');

  assert.match(mobLang, /<DewGradientFill/);
  assert.doesNotMatch(mobLang, /backgroundColor:\s*'#059669'/);
  assert.match(mobTheme, /<DewGradientFill/);
  assert.doesNotMatch(mobTheme, /backgroundColor:\s*'#059669'/);
  assert.match(mobAi, /<DewGradientFill/);
  assert.match(mobNav, /drawerRoleBadgeDew:\s*\{\s*backgroundColor:\s*'#DCFCE7'\s*\}/);
  assert.match(mobNav, /drawerLogoutTextDew:\s*\{\s*color:\s*'#DC2626'\s*\}/);
});

test('Mobile Screen backdrop, Schedule Diary DewButtons, and Exam Hub DewCard sync across Center & DewSkill', () => {
  const mobUi = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  const mobFeatures = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  const mobExam = read('thang-tin-hoc-mobile/src/screens/StudentExamScreen.tsx');
  const mobGoal = read('thang-tin-hoc-mobile/src/components/LearningGoalCard.tsx');

  assert.match(mobUi, /screenContent:\s*\{\s*flexGrow:\s*1,/);
  assert.match(mobFeatures, /label="Ghi chú \/ Đổi lịch"/);
  assert.match(mobFeatures, /isCancelled[\s\S]*?'#94A3B8'/);
  assert.match(mobExam, /\{tabs\.map\(\(\{[\s\S]*?<DewCard style=\{styles\.dewExamCard\}/);
  assert.match(mobGoal, /<DewButton[\s\S]*?label="Đặt mục tiêu"/);
});
