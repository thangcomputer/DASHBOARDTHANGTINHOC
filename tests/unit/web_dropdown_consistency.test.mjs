import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

function collectComponentFiles(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectComponentFiles(fullPath, results);
    } else if (entry.isFile() && /\.(jsx|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('Zero raw native JSX <select> elements remain under client/src/components', () => {
  const componentsDir = path.join(rootDir, 'client/src/components');
  const files = collectComponentFiles(componentsDir);
  const offenders = [];

  for (const file of files) {
    const cleanSrc = stripComments(fs.readFileSync(file, 'utf8'));
    if (/<select(?:\s|>|\/)/m.test(cleanSrc)) {
      offenders.push(path.relative(rootDir, file));
    }
  }

  assert.deepEqual(offenders, [], `Found raw <select> elements in: ${offenders.join(', ')}`);
});

test('CmsSelect uses frosted-glass Leaf-Green GiaSuTinHoc24h styling without blue highlights', () => {
  const src = fs.readFileSync(path.join(rootDir, 'client/src/components/ui/CmsSelect.jsx'), 'utf8');

  assert.match(src, /rounded-2xl/);
  assert.match(src, /backdrop-blur-xl/);
  assert.match(src, /--dew-primary-soft/);
  assert.match(src, /--dew-primary-700/);
  assert.match(src, /position:\s*'fixed'/);
  assert.match(src, /headerLabel/);
  assert.doesNotMatch(src, /blue-50\b/);
  assert.doesNotMatch(src, /blue-400\b/);
});

test('DailyPracticePage mobile course/topic menu uses Leaf-Green instead of blue highlight', () => {
  const dpSrc = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/DailyPracticePage.jsx'),
    'utf8',
  );
  const idx = dpSrc.indexOf('Lớp đang học');
  assert.ok(idx !== -1, 'DailyPracticePage mobile course menu should exist');
  const menuSlice = dpSrc.slice(idx, idx + 2500);
  assert.doesNotMatch(menuSlice, /--dew-blue-soft/);
  assert.doesNotMatch(menuSlice, /--dew-blue-600/);
});
