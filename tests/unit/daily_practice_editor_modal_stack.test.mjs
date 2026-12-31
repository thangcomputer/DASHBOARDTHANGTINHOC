import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const adminTab = fs.readFileSync(
  path.join(root, 'client/src/components/admin/tabs/AdminDailyPracticeTab.jsx'),
  'utf8',
);

test('lesson activity composer is a full-page workspace and hides while editing an activity', () => {
  const pageStart = adminTab.indexOf('{editingUnit && (');
  const pageEnd = adminTab.indexOf('{modal && (', pageStart);
  const workspace = adminTab.slice(pageStart, pageEnd);

  assert.match(workspace, /fixed inset-0 z-\[9100\] overflow-y-auto/);
  assert.match(workspace, /editingActivity \? 'hidden' : ''/);
  assert.match(workspace, /Chỉnh sửa nội dung bài/);
  assert.doesNotMatch(workspace, /<Modal/);
  assert.match(adminTab, /onEditingChange=\{setEditingActivity\}/);
  assert.match(adminTab, /onEditingChange\(true\)/);
  assert.match(adminTab, /onEditingChange\(false\)/);
});

test('topic editor modal is square with a scrollable content area', () => {
  assert.match(adminTab, /function Modal\(\{[^}]*square = false/);
  assert.match(adminTab, /width: squareSize, height: squareSize/);
  assert.match(adminTab, /square\s+footer=\{/);
  assert.match(adminTab, /min-h-0 flex-1 overflow-y-auto/);
});

test('full-page activity editor labels are translated', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  assert.equal(translateText('Chỉnh sửa nội dung bài', 'en'), 'Edit Lesson Content');
  assert.equal(translateText('Hoạt động học tập', 'en'), 'Learning Activities');
});
