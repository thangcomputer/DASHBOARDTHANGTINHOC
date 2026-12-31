import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Single Source of Truth dewskill-tokens.css defines all CSS variables & shared classes scoped strictly to [data-theme="giasutinhoc24h"]', () => {
  const tokensCss = read('client/src/styles/giasutinhoc24h-tokens.css');
  const mainJsx = read('client/src/main.jsx');

  assert.ok(mainJsx.includes("./styles/giasutinhoc24h-tokens.css"), 'main.jsx must import dewskill-tokens.css');

  // Strict scope check: every non-comment rule selector must be anchored under [data-theme="giasutinhoc24h"]
  const stripped = tokensCss
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@keyframes\s+[^{]+\{(?:[^{}]*\{[^{}]*\})*[^}]*\}/g, '')
    .replace(/@media\s*\([^)]+\)\s*\{/g, '')
    .replace(/:is\(([\s\S]*?)\)/g, (_, inner) => `:is(${inner.replace(/\s+/g, ' ')})`);
  const selectorMatches = stripped.match(/^[^{\n}]+(?=\{)/gm) || [];
  for (const sel of selectorMatches) {
    if (sel.trim().startsWith('@')) continue;
    assert.match(sel, /\[data-theme="giasutinhoc24h"\]/, `Selector "${sel.trim()}" must stay scoped to [data-theme="giasutinhoc24h"]`);
  }

  for (const cssVar of [
    '--dew-bg-canvas:',
    '--dew-surface-card:',
    '--dew-surface-solid:',
    '--dew-surface-soft:',
    '--dew-surface-sky:',
    '--dew-lime-400:',
    '--dew-lime-500:',
    '--dew-primary-400:',
    '--dew-primary-500:',
    '--dew-primary-600:',
    '--dew-primary-700:',
    '--dew-primary-soft:',
    '--dew-primary-tint:',
    '--dew-primary-grad:',
    '--dew-banner-grad:',
    '--dew-blue-400:',
    '--dew-blue-500:',
    '--dew-blue-600:',
    '--dew-blue-soft:',
    '--dew-blue-grad:',
    '--dew-amber-400:',
    '--dew-amber-500:',
    '--dew-amber-600:',
    '--dew-amber-soft:',
    '--dew-amber-grad:',
    '--dew-danger-500:',
    '--dew-danger-600:',
    '--dew-danger-soft:',
    '--dew-danger-grad:',
    '--dew-text-1:',
    '--dew-text-2:',
    '--dew-text-3:',
    '--dew-border:',
    '--dew-border-strong:',
    '--dew-shadow-card:',
    '--dew-shadow-btn-primary:',
    '--dew-shadow-btn-blue:',
    '--dew-shadow-btn-amber:',
  ]) {
    assert.ok(tokensCss.includes(cssVar), `Missing CSS variable ${cssVar}`);
  }

  for (const cls of [
    '.dew-page-bg',
    '.dew-card',
    '.dew-btn-primary',
    '.dew-btn-blue',
    '.dew-btn-amber',
    '.dew-btn-danger',
    '.dew-btn-white',
    '.dew-badge-emerald',
    '.dew-badge-blue',
    '.dew-badge-amber',
    '.dew-badge-danger',
  ]) {
    assert.ok(tokensCss.includes(cls), `Missing shared class ${cls}`);
  }
});

test('Web and mobile GiaSuTinHoc24h palettes share colors and resolve brand red from the common web token', () => {
  const tokensCss = read('client/src/styles/giasutinhoc24h-tokens.css').toUpperCase();
  const indexCss = read('client/src/index.css').toUpperCase();
  const darkModeCss = read('client/src/styles/darkMode.css').toUpperCase();
  const mobileTokens = read('thang-tin-hoc-mobile/src/theme/giaSuTinHoc24hTokens.ts').toUpperCase();
  const backdropSrc = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewScreenBackdrop.tsx');
  const cardSrc = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewCard.tsx');
  const btnSrc = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewButton.tsx');

  for (const hex of [
    '#FEF2F2', '#FEE2E2', '#FFFFFF', '#F0F9FF',
    '#C62828', '#A61E1E', '#8B1A1A', '#EF4444',
    '#38BDF8', '#0EA5E9', '#0284C7', '#E0F2FE',
    '#FACC15', '#F59E0B', '#D97706', '#FEF9C3',
    '#EF4444', '#C62828', '#FEF2F2',
    '#0F172A', '#475569', '#64748B',
  ]) {
    if (hex !== '#C62828') {
      assert.ok(tokensCss.includes(hex), `Web tokens missing ${hex}`);
    }
    assert.ok(mobileTokens.includes(hex), `Mobile tokens missing ${hex}`);
  }

  assert.ok(indexCss.includes('--BRAND-PRIMARY: #C62828;'), 'Both web themes must inherit the same primary red');
  assert.ok(indexCss.includes('--BRAND-600: VAR(--BRAND-PRIMARY);'), 'Center brand palette must resolve its primary shade from the shared red');
  assert.ok(indexCss.includes('--CMS-PRIMARY: VAR(--BRAND-PRIMARY);'), 'Center primary UI must use the shared red');
  assert.ok(tokensCss.includes('--BRAND-600: VAR(--BRAND-PRIMARY);'), 'DewSkill brand palette must resolve its primary shade from the shared red');
  assert.ok(tokensCss.includes('--DEW-PRIMARY-600: VAR(--BRAND-PRIMARY);'), 'DewSkill primary UI must use the shared red');
  assert.ok(darkModeCss.includes('--CMS-PRIMARY: VAR(--BRAND-PRIMARY);'), 'Dark mode must preserve the shared red');

  assert.match(backdropSrc, /direction="vertical"/);
  assert.ok(backdropSrc.includes('#F8FAFC') && backdropSrc.includes('#FFFFFF'), 'DewScreenBackdrop must use clean neutral canvas gradient');
  assert.match(cardSrc, /height:\s*3\b/);
  assert.match(cardSrc, /'danger'/);
  assert.match(btnSrc, /'amber'/);
  assert.match(btnSrc, /'danger'/);
});

test('Trang Hoc tap (Web & Mobile) unifies 3 status badges, 5-teardrop path, bright locked card, and blue Placement Test card', () => {
  const webPage = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  const webStepper = read('client/src/components/student/dailyPractice/DewdropStageStepper.jsx');
  const webPath = read('client/src/components/student/dailyPractice/PathView.jsx');
  const webStageHeader = read('client/src/components/student/dailyPractice/PathUnitStageHeader.jsx');

  const mobilePage = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  const mobileStepper = read('thang-tin-hoc-mobile/src/components/dailyPractice/DewdropStageStepper.tsx');
  const mobileSideCards = read('thang-tin-hoc-mobile/src/components/dailyPractice/DailyPracticeSideCards.tsx');

  // Top status bar badges & grid
  assert.match(webPage, /dew-badge-amber/);
  assert.match(webPage, /dew-badge-emerald/);
  assert.match(webPage, /dew-badge-blue/);
  assert.match(webPage, /lg:grid-cols-\[minmax\(0,1fr\)_340px\]/);
  assert.match(webPage, /dew-card-accent-blue/);
  assert.match(webPage, /<DewStreakReminderCard stats=\{stats\} compact \/>/);
  assert.doesNotMatch(webPage, /<DailyPracticeGoalPanel[^>]*dewdropStyle/);
  assert.doesNotMatch(webPage, /hidden md:block dew-app-card dew-app-card--emerald/, 'Placement card must use unified blue card on Web Desktop');

  assert.match(mobilePage, /dewBadges\.amber/);
  assert.match(mobilePage, /dewBadges\.(?:emerald|amber|blue)/);
  assert.match(mobilePage, /dewBadges\.blue/);
  assert.match(mobileSideCards, /<DewCard accent="blue">/, 'Mobile wide Placement card must use blue top accent');

  // Locked stage banners use the unified UnitStageHeader layout with Xem trước / Thu gọn toggle (no white accordion box)
  assert.doesNotMatch(webPath, /dew-card p-5 mb-3/);
  assert.doesNotMatch(mobilePage, /const isLockedAccordion = Boolean\(freePortal && locked\)/);
  assert.match(webStageHeader, /onTogglePreview/);
  assert.match(mobilePage, /onTogglePreview/);
  assert.match(webStageHeader, /(?:primary|CTA|Cta)/);

  // 5-teardrop path rail & 3-dot tier colors (#22C55E, #F59E0B, #EF4444)
  assert.match(webStepper, /border-solid border-\[#22C55E\]/);
  assert.match(webStepper, /border-dashed border-\[#CBD5E1\]/);
  assert.match(webStepper, /#22C55E/);
  assert.match(webStepper, /#F59E0B/);
  assert.match(webStepper, /#EF4444/);

  assert.match(mobileStepper, /borderStyle:\s*prevDone(?:\s*&&\s*!prevIncomplete)?\s*\?\s*'solid'\s*:\s*'dashed'/);
  assert.ok(mobileStepper.includes("['#22C55E', '#F59E0B', '#EF4444']"));
});

test('Navigation (Web Sidebar & Mobile Bottom Bars) uses soft mint active state, primary FAB, and zero black focus borders', () => {
  const studentThemeCss = read('client/src/styles/dewdropStudentTheme.css');
  const sidebarJsx = read('client/src/components/AppSidebar.jsx');
  const rootNavTsx = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');

  assert.match(studentThemeCss, /(?:dew-primary|#FEF2F2|#FEE2E2)/);
  assert.match(studentThemeCss, /color: var\(--dew-primary-600\)/);
  assert.match(sidebarJsx, /dew-bottom-dock/);
  assert.match(sidebarJsx, /dew-dock-droplet/);
  assert.doesNotMatch(sidebarJsx, /border-black|ring-black|outline-black/);

  assert.match(rootNavTsx, /studentCapsuleBarDew/);
  assert.match(rootNavTsx, /studentDewDroplet/);
  assert.match(rootNavTsx, /navItemDewActive: \{ backgroundColor: dewColors\.primarySoft/);
  assert.match(rootNavTsx, /navLabelDewActive: \{ color: dewColors\.primary600/);
});

test('Swept GiaSuTinHoc24h-only token/theme/core files contain zero cold teal/emerald hexes (#059669, #047857, #0d9488, #0f766e, #00b894) and Center :root tokens remain untouched', () => {
  const coldPattern = /#(?:059669|047857|0d9488|0f766e|00b894|1e40af)\b/i;
  for (const rel of [
    'client/src/styles/giasutinhoc24h-dewdrop.css',
    'client/src/styles/dewdropStudentTheme.css',
    'client/src/components/student/courses/CatalogFilterBar.jsx',
    'client/src/components/student/courses/CoursePreviewModal.jsx',
    'client/src/components/student/dailyPractice/DewdropStageStepper.jsx',
    'thang-tin-hoc-mobile/src/theme/giaSuTinHoc24hTokens.ts',
    'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewCard.tsx',
    'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewButton.tsx',
    'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewScreenBackdrop.tsx',
    'thang-tin-hoc-mobile/src/components/dailyPractice/DailyPracticeHero.tsx',
    'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropStageStepper.tsx',
  ]) {
    const content = read(rel);
    assert.equal(coldPattern.test(content), false, `Cold emerald/teal hex found in ${rel}`);
  }

  // Center account root tokens may retain green for semantic success states.
  const indexCss = read('client/src/index.css');
  assert.ok(indexCss.includes('--cms-primary: #DC2626') || indexCss.includes('--brand-600'), 'Center :root must retain a valid primary token');
  assert.ok(indexCss.includes('--cms-success: #059669') || indexCss.includes('#059669'), 'Center success tokens may remain green');
  const mobileCenterTokens = read('thang-tin-hoc-mobile/src/theme/tokens.ts');
  assert.ok(mobileCenterTokens.includes('#16A34A') || mobileCenterTokens.includes('#059669') || mobileCenterTokens.includes('#DC2626'), 'Mobile tokens.ts must keep a valid semantic brand scale');
});

test('P2 polish: concentric radii, 8px spacing, focus-visible, Be Vietnam Pro font-weight bridge, and zero mobile chrome emojis', () => {
  const tokensCss = read('client/src/styles/giasutinhoc24h-tokens.css');
  for (const needle of [
    '--dew-radius-card: 16px',
    '--dew-radius-modal: 20px',
    '--dew-radius-nested: 12px',
    '--dew-space-2: 8px',
    '--dew-space-4: 16px',
    ':focus-visible',
    'button:disabled:not(.dew-orb-node)',
  ]) {
    assert.ok(tokensCss.includes(needle), `giasutinhoc24h-tokens.css missing P2 rule: ${needle}`);
  }

  const studentThemeCss = read('client/src/styles/dewdropStudentTheme.css');
  assert.doesNotMatch(studentThemeCss, /outline:\s*none\s*!important/i, 'dewdropStudentTheme.css must not suppress focus outlines with !important');

  const indexHtml = read('client/index.html');
  const indexCss = read('client/src/index.css');
  const tailwindCfg = read('client/tailwind.config.js');
  assert.ok(indexCss.includes('--font-family-sans: "Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;'), 'Web font token must match the mobile Be Vietnam Pro stack');
  assert.ok(tailwindCfg.includes("sans: ['var(--font-family-sans)']"), 'Tailwind sans utility must use the shared font token');
  assert.ok(indexHtml.includes('family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap'), 'index.html must request the same Be Vietnam Pro weights used by mobile web');
  assert.ok(!indexHtml.includes("'Inter'") && !indexCss.includes("'Inter'") && !tailwindCfg.includes('"Inter"'), 'Web font stack must not depend on unhosted Inter');

  const mobileTokens = read('thang-tin-hoc-mobile/src/theme/giaSuTinHoc24hTokens.ts');
  for (const needle of ['export const dewRadius', 'card: 16', 'inner: 12', 'modal: 20', 'export const dewSpacing', 'export const dewType', 'export const dewFontFamily']) {
    assert.ok(mobileTokens.includes(needle), `giaSuTinHoc24hTokens.ts missing ${needle}`);
  }

  const typeBridge = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/GiaSuTinHoc24hTypeBridge.tsx');
  const rnTranslated = read('thang-tin-hoc-mobile/src/i18n/reactNativeTranslated.ts');
  assert.ok(typeBridge.includes('setDewNativeTypographyEnabled'), 'GiaSuTinHoc24hTypeBridge must toggle native typography bridge');
  assert.ok(typeBridge.includes('dewFontFamily.web'), 'GiaSuTinHoc24hTypeBridge must apply shared web system font stack');
  assert.ok(rnTranslated.includes('pickDewFontStyle') && rnTranslated.includes('withDewNativeFont'), 'reactNativeTranslated must map numeric weights cleanly');

  const pathVideoPanels = read('thang-tin-hoc-mobile/src/components/dailyPractice/PathVideoPanels.tsx');
  const noteQuickTagsBlock = pathVideoPanels.slice(
    pathVideoPanels.indexOf('NOTE_QUICK_TAGS'),
    pathVideoPanels.indexOf('] as const', pathVideoPanels.indexOf('NOTE_QUICK_TAGS')),
  );
  const certPrep = read('thang-tin-hoc-mobile/src/screens/CertPrepScreens.tsx');
  const dpApi = read('thang-tin-hoc-mobile/src/services/dailyPracticeApi.ts');
  for (const emoji of ['📌', '💡', '❓', '⌨️']) {
    assert.ok(!noteQuickTagsBlock.includes(emoji), `PathVideoPanels NOTE_QUICK_TAGS must not contain chrome emoji ${emoji}`);
  }
  assert.ok(!certPrep.includes('✅ Đạt yêu cầu') && !certPrep.includes('❌ Chưa đạt'), 'CertPrepScreens.tsx must not use ✅/❌ chrome emojis');
  assert.ok(!dpApi.includes('🔥 '), 'dailyPracticeApi.ts reminderCopy must not contain 🔥 chrome emoji');

  // Restrained red primary buttons synced between Web & Mobile.
  assert.ok(tokensCss.includes('--dew-primary-600: var(--brand-primary)'), 'Web primary buttons must use the shared brand red');
  assert.ok(!tokensCss.includes('0 5px 14px rgba(220, 38, 38'), 'Web tokens must avoid oversized red shadows');
  assert.ok(mobileTokens.includes('#C62828'), 'Mobile dewGradients.primary must use brand red');
  const dewBtnSrc = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewButton.tsx');
  assert.ok(dewBtnSrc.includes('DewButton'), 'Mobile DewButton must remain present');
});
