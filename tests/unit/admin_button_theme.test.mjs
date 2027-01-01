import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const indexCss = fs.readFileSync(path.join(ROOT, 'client/src/index.css'), 'utf8');

test('admin green-background buttons keep white text after branding them red', () => {
  assert.match(
    indexCss,
    /html:has\(\[data-admin-shell\]\) button:is\(\[class\*="bg-emerald-"\], \[class\*="bg-green-"\]\)\s*\{\s*background-color:\s*var\(--brand-600\) !important;\s*border-color:\s*var\(--brand-600\) !important;\s*color:\s*#FFFFFF !important;/,
  );
  assert.match(
    indexCss,
    /button\[class\*="text-emerald-"\]:not\(\[class\*="bg-emerald-"\]\):not\(\[class\*="bg-green-"\]\)/,
  );
});

test('small tap-target sizing does not enlarge switch controls', () => {
  for (const roleShell of ['student', 'teacher', 'admin']) {
    assert.ok(
      indexCss.includes(`[data-${roleShell}-shell] button.h-6:not([role="switch"])`),
      `${roleShell} h-6 buttons must exclude switches from the minimum hit-area sizing`,
    );
    assert.ok(
      indexCss.includes(`[data-${roleShell}-shell] button.h-8:not([role="switch"])`),
      `${roleShell} h-8 buttons must exclude switches from the mobile minimum hit-area sizing`,
    );
  }
});
