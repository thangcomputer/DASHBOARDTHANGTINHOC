'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('account theme is selected correctly and water-drop button effects are flattened for both themes', () => {
  const layout = read('client/src/components/DashboardLayout.jsx');
  assert.match(layout, /document\.body\.setAttribute\('data-theme',\s*isFreePortalStudent\s*\?\s*'giasutinhoc24h'\s*:\s*'center'\)/);
  assert.match(layout, /data-theme=\{isFreePortalStudent\s*\?\s*'giasutinhoc24h'\s*:\s*'center'\}/);

  const styles = read('client/src/styles/darkMode.css');
  assert.match(styles, /:is\(\[data-theme="center"\],\s*\[data-theme="giasutinhoc24h"\]\)/);
  assert.match(styles, /\.dew-btn-droplet-primary/);
  assert.match(styles, /box-shadow:\s*none\s*!important/);
  assert.match(styles, /content:\s*none\s*!important/);

  const mobileButton = read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewButton.tsx');
  assert.match(mobileButton, /flat = true/);
  assert.match(mobileButton, /boxShadow:\s*flat\s*\?\s*'none'/);

  const gameButtonCss = read('client/src/index.css');
  assert.match(gameButtonCss, /body button\.dp-game-btn\s*\{\s*box-shadow:\s*none\s*!important;/);
  assert.match(gameButtonCss, /body button\.dp-3d-btn:not\(:disabled\)[^{]*\{[^}]*box-shadow:\s*none\s*!important/s);
  assert.match(gameButtonCss, /body button\[class\*='border-b-4'\]\s*\{\s*border-bottom-width:\s*1px !important;\s*box-shadow:\s*none !important;/);
  const searchButtonCss = read('client/src/components/ui/AiSearchPillButton.css');
  assert.match(searchButtonCss, /\.ai-search-pill-btn\s*\{[^}]*box-shadow:\s*none;/s);

  for (const file of [
    'client/src/components/student/dailyPractice/PracticeCompletionModal.jsx',
    'client/src/components/student/dailyPractice/PracticeReadyModal.jsx',
    'client/src/components/student/dailyPractice/MultipleChoiceCard.jsx',
    'client/src/components/student/dailyPractice/Questions.jsx',
  ]) {
    assert.doesNotMatch(read(file), /border-b-4|shadow-\[0_10px/);
  }

  assert.match(gameButtonCss, /body button\.dp-node,[\s\S]*?box-shadow:\s*none\s*!important/);
});
