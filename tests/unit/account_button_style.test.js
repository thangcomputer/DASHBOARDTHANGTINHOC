'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('account theme is selected correctly and water-drop button effects are flattened for both themes', () => {
  const layout = read('client/src/components/DashboardLayout.jsx');
  assert.match(layout, /document\.body\.setAttribute\('data-theme',\s*isFreePortalStudent\s*\?\s*'dewskill'\s*:\s*'center'\)/);
  assert.match(layout, /data-theme=\{isFreePortalStudent\s*\?\s*'dewskill'\s*:\s*'center'\}/);

  const styles = read('client/src/styles/darkMode.css');
  assert.match(styles, /:is\(\[data-theme="center"\],\s*\[data-theme="dewskill"\]\)/);
  assert.match(styles, /\.dew-btn-droplet-primary/);
  assert.match(styles, /box-shadow:\s*0 1px 2px rgba\(15,\s*23,\s*42,\s*0\.12\)\s*!important/);
  assert.match(styles, /content:\s*none\s*!important/);
});
