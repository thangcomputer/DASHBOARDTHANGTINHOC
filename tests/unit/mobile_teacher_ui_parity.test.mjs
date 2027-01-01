import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('DewScreenBackdrop deduplicates nested backdrops via context and AppScreen enables it for teachers', () => {
  const backdropSrc = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewScreenBackdrop.tsx');
  assert.match(backdropSrc, /export const DewBackdropProvider = DewBackdropContext\.Provider/);
  assert.match(backdropSrc, /const hasAncestorBackdrop = useContext\(DewBackdropContext\)/);
  assert.match(backdropSrc, /if \(hasAncestorBackdrop\) return null/);

  const uiSrc = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  assert.match(uiSrc, /const isTeacher = auth\?\.user\?\.role === 'teacher'/);
  assert.match(uiSrc, /\{isTeacher \? <DewScreenBackdrop \/> : null\}/);
  assert.match(uiSrc, /<DewBackdropProvider value=\{isTeacher\}>/);

  const messagesSrc = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
  assert.match(
    messagesSrc,
    /contentStyle=\{\[styles\.chatScreen, user\?\.role === 'teacher' && \{ backgroundColor: 'transparent' \}\]\}/,
    'ConversationScreen must allow DewScreenBackdrop to show for teachers',
  );

  const legalSrc = read('thang-tin-hoc-mobile/src/screens/LegalDocumentScreen.tsx');
  assert.match(legalSrc, /const isTeacher = auth\?\.user\?\.role === 'teacher'/);
  assert.match(legalSrc, /\{isTeacher \? <DewScreenBackdrop \/> : null\}/);
});

test('Teacher bottom nav uses StudentFiveTabBar capsule style without Feed or Support while sidebar keeps them', () => {
  const navSrc = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');

  const teacherFn = navSrc.match(/function getTeacherFiveTabItems\(\): StudentBarTabItem\[\] \{([\s\S]*?)\n\}/);
  assert.ok(teacherFn, 'getTeacherFiveTabItems should exist');
  const body = teacherFn[1];

  const tabNames = [...body.matchAll(/name: '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(tabNames, ['Home', 'Schedule', 'Finance', 'Messages', 'Profile']);
  assert.ok(!body.includes("'Feed'"));
  assert.ok(!body.includes("'Support'"));

  const persistentBlock = navSrc.match(/const PersistentTabBar = React\.memo\([\s\S]*?\n\}\);/);
  assert.ok(persistentBlock, 'PersistentTabBar block should exist');
  assert.match(persistentBlock[0], /<StudentFiveTabBar/, 'PersistentTabBar must delegate both roles to StudentFiveTabBar');
  assert.match(navSrc, /tabBar=\{renderCapsuleTabBar\}/, 'MainTabs must use renderCapsuleTabBar for both roles');

  const drawerBlock = navSrc.match(/const menuSections = useMemo<MenuSection\[\]>\(\(\) => \([\s\S]*?\), \[freeMenu, isTeacher\]\);/);
  assert.ok(drawerBlock, 'FloatingNavigationMenu menuSections should exist');
  assert.match(drawerBlock[0], /destination: 'Feed'/);
  assert.match(drawerBlock[0], /destination: 'Support'/);
});

test('Mobile BrandingTopBar and Web dew-topbar use flush top/side white glass bar with rounded bottom corners', () => {
  const uiSrc = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  assert.match(uiSrc, /const BRANDING_HEADER_HEIGHT = (?:58|60);/);
  assert.match(uiSrc, /brandingTopBarContainer:\s*\{[^\n]*paddingHorizontal:\s*0/);
  assert.match(uiSrc, /brandingTopBar:\s*\{[^}]*borderBottomLeftRadius:\s*(?:18|26)/);
  assert.match(uiSrc, /brandingTopBar:\s*\{[^\n]*overflow:\s*'visible'/);
  assert.match(uiSrc, /styles\.brandingTopBar,\s*floating && styles\.brandingTopBarContainerFloating/, 'BrandingTopBar must flatten Animated.View so backdropFilter blurs ScrollView');

  const dewCss = read('client/src/styles/dewdropStudentTheme.css');
  assert.match(
    dewCss,
    /\.cms-topbar\.dew-topbar \.cms-topbar__row\s*\{[^}]*border-radius:\s*0 0 26px 26px;/,
    'Web dew-topbar row must sit flush top/sides with rounded bottom corners',
  );

  const darkCss = read('client/src/styles/darkMode.css');
  assert.match(
    darkCss,
    /\.cms-topbar \.cms-topbar__row\s*\{[^}]*border-radius:\s*0 0 26px 26px;/,
    'Web dark mode topbar row must sit flush top/sides with rounded bottom corners',
  );
});

test('Web and Mobile floating headers overlay scrollable content so scrolling reaches top edge flush', () => {
  const layoutSrc = read('client/src/components/DashboardLayout.jsx');
  assert.match(layoutSrc, /cms-topbar--floating/);
  assert.match(layoutSrc, /cms-main-scroll--under-topbar/);

  const indexCss = read('client/src/index.css');
  assert.match(
    indexCss,
    /#main-content>header\.cms-topbar\.cms-topbar--floating\s*\{[^}]*position:\s*absolute;/,
  );
  assert.match(indexCss, /#main-content>\.cms-main-scroll--under-topbar\s*\{/);

  const uiSrc = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  assert.match(uiSrc, /<BrandingTopBar floating \/>/);
  assert.match(uiSrc, /<View style=\{styles\.floatingHeaderSpacer\} \/>/);
  assert.match(
    uiSrc,
    /brandingTopBarContainerFloating:\s*\{[^}]*position:\s*'absolute'/,
  );
  assert.match(
    uiSrc,
    /minHeight:\s*0,[\s\S]*?paddingTop:\s*headerProgress\.interpolate[\s\S]*?paddingBottom:\s*headerProgress\.interpolate[\s\S]*?borderBottomWidth:\s*headerProgress\.interpolate[\s\S]*?overflow:\s*'hidden'/,
    'Non-floating BrandingTopBar must collapse minHeight/padding/border when hidden so no blank top gap remains',
  );
});

test('Web and Mobile scroll containers keep bottom spacing tight instead of leaving oversized blank tail space', () => {
  const homeSrc = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.doesNotMatch(homeSrc, /paddingBottom:\s*128/);

  const layoutSrc = read('client/src/components/DashboardLayout.jsx');
  assert.ok(layoutSrc.includes('pb-[calc(1rem+env(safe-area-inset-bottom,0px))]'));

  const studentOverviewSrc = read('client/src/components/student/StudentOverviewTab.jsx');
  assert.doesNotMatch(studentOverviewSrc, /th-dashboard-overview--student[^"]*pb-24/);

  const indexCss = read('client/src/index.css');
  assert.doesNotMatch(
    indexCss,
    /#main-content\s*>\s*\.overflow-y-auto\s*\{[^}]*padding-bottom:\s*calc\((?:[4-9]|\d{2})/,
    'index.css must not re-introduce oversized bottom padding on mobile scroll container',
  );
});

test('Header and Footer across Web and Mobile share bright crystal liquid glass finish', () => {
  const dewCss = read('client/src/styles/dewdropStudentTheme.css');
  assert.match(dewCss, /backdrop-filter:\s*blur\(24px\)\s*saturate\(200%\)\s*brightness\(1\.06\)/);

  const tokensCss = read('client/src/styles/giasutinhoc24h-tokens.css');
  assert.match(tokensCss, /backdrop-filter:\s*blur\(24px\)\s*saturate\(200%\)\s*brightness\(1\.06\)/);

  const uiSrc = read('thang-tin-hoc-mobile/src/components/ui.tsx');
  assert.match(uiSrc, /backdropFilter:\s*'blur\(24px\)\s*saturate\(200%\)\s*brightness\(1\.06\)'/);
  assert.match(uiSrc, /backgroundColor:\s*'transparent'/);
  assert.match(uiSrc, /styles\.capsuleGlassSpecular/);

  const navSrc = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.match(navSrc, /backdropFilter:\s*'blur\(24px\)\s*saturate\(200%\)\s*brightness\(1\.06\)'/);
  assert.match(navSrc, /backgroundColor:\s*'transparent'/);
  assert.match(navSrc, /styles\.capsuleGlassSpecular/);
});
