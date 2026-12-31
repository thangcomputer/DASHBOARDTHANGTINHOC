'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const compact = (value) => value.replace(/\s+/g, '').replace(/0px/g, '0');

test('mobile droplet shadows match the web button and bottom navigation', () => {
  const css = compact(read('client/src/index.css'));
  const sidebar = compact(read('client/src/components/AppSidebar.jsx'));
  const tokens = compact(read('thang-tin-hoc-mobile/src/theme/tokens.ts'));

  assert.ok(css.includes("[data-button-droplet]bodybutton:not(:disabled):not([aria-disabled='true'])"));
  assert.ok(css.includes('box-shadow:none;'));
  assert.ok(css.includes('transform:scale(0.985);'));
  assert.ok(tokens.includes("button:'none'"));
  assert.ok(tokens.includes("buttonPressed:'none'"));

  assert.ok(sidebar.includes('cms-mobile-bottom-nav__tile'));
  assert.ok(tokens.includes("navTile:'none'"));
  assert.ok(tokens.includes("navTileActive:'none'"));
  assert.ok(tokens.includes("navHome:'none'"));
});

test('mobile tab bars share one droplet nav item with a round home button', () => {
  const navigator = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  const ui = read('thang-tin-hoc-mobile/src/components/ui.tsx');

  assert.ok((navigator.match(/<StudentFiveTabBar/g) || []).length >= 2);
  assert.ok(navigator.includes('function NavTabContent('));
  assert.ok(navigator.includes('isHome,'));
  assert.ok(navigator.includes('navTileHome: { width: 54, height: 54, borderWidth: 2'));
  assert.ok(navigator.includes('size={isHome ? 32 : dewdropStyle ? 24 : 23}'));
  assert.ok(navigator.includes('navTileDewClean: { width: 42, height: 34'));
  assert.ok(navigator.includes('size={isHome ? 32 : 28}'));
  assert.ok(navigator.includes('size={28}'));
  assert.ok(navigator.includes('studentDewDroplet:'));
  assert.ok(navigator.includes('width: 48'));
  assert.ok(navigator.includes('isHome ? styles.navItemHome : styles.navItemCard'));
  assert.ok(navigator.includes('{isHome ? null : ('));
  assert.ok(navigator.includes('boxShadow: droplet.navBar'));
  assert.ok(navigator.includes('boxShadow: droplet.button'));
  assert.ok(ui.includes("boxShadow: 'none'"));
});
