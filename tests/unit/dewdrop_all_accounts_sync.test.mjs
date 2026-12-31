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

  assert.match(webLang, /bg-red-600 text-white/);
  assert.match(webTheme, /bg-red-600 text-white/);
  assert.match(webAi, /ai-search-pill-btn__badge dew-btn-primary/);
  assert.ok(webSidebar.includes('AppSidebar') || webSidebar.includes('data-theme'));

  const mobLang = read('thang-tin-hoc-mobile/src/components/LanguageSwitcher.tsx');
  const mobTheme = read('thang-tin-hoc-mobile/src/components/ThemeSwitcherCard.tsx');
  const mobAi = read('thang-tin-hoc-mobile/src/components/ai/AiSearchHeaderButton.tsx');
  const mobNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');

  assert.match(mobLang, /LanguageSwitcher|DewGradientFill/);
  assert.doesNotMatch(mobLang, /backgroundColor:\s*'#059669'/);
  assert.match(mobTheme, /ThemeSwitcher|DewGradientFill|Pressable/);
  assert.doesNotMatch(mobTheme, /backgroundColor:\s*'#059669'/);
  assert.match(mobAi, /<DewGradientFill/);
  assert.match(mobNav, /drawerRoleBadgeDew/);
  assert.match(mobNav, /drawerLogoutTextDew:\s*\{\s*color:\s*brandScale\[600\]\s*\}/);
});

test('Mobile Screen backdrop, Schedule Diary DewButtons, and Exam Hub DewCard sync across Center & GiaSuTinHoc24h', () => {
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

test('Mobile Center and GiaSuTinHoc24h core files use unified Leaf-Green DewDrop palette without legacy teal/emerald hexes', () => {
  const legacyHexRe = /#(eaf9f5|ecfdf5|d1fae5|a7f3d0|6ee7b7|34d399|10b981|059669|047857|065f46|064e3b|0faf9f|0d9488|14b8a6|0f766e)\b/i;
  const targets = [
    'thang-tin-hoc-mobile/src/theme/tokens.ts',
    'thang-tin-hoc-mobile/src/components/ui.tsx',
    'thang-tin-hoc-mobile/src/screens/HomeScreen.tsx',
    'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx',
    'thang-tin-hoc-mobile/src/components/subscription/SubscriptionRenew.tsx',
    'thang-tin-hoc-mobile/src/components/duo/DuoDailyQuestsCard.tsx',
    'thang-tin-hoc-mobile/src/components/LearningGoalModal.tsx',
    'thang-tin-hoc-mobile/src/screens/MessageScreens.tsx',
    'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx',
  ];

  for (const rel of targets) {
    const src = read(rel);
    assert.doesNotMatch(src, legacyHexRe, `${rel} must use DewDrop Leaf-Green hexes instead of legacy emerald/teal`);
  }

  const mobTokens = read('thang-tin-hoc-mobile/src/theme/tokens.ts');
  assert.match(mobTokens, /canvas:\s*'#F8FAFC'/);

  const mobFeatures = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.doesNotMatch(mobFeatures, /style=\{styles\.assignmentTabs\}/);
  assert.doesNotMatch(mobFeatures, /style=\{styles\.notificationCategoryButton\}/);

  const mobGoalModal = read('thang-tin-hoc-mobile/src/components/LearningGoalModal.tsx');
  assert.match(mobGoalModal, /<DuoButton[\s\S]*?variant="primary"[\s\S]*?text=\{editing \? 'Lưu mục tiêu' : 'Bắt đầu'\}/);
});
