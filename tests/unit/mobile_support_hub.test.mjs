import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('mobile SupportEntryScreen renders full support hub matching Image 4 without old modal', () => {
  const src = read('thang-tin-hoc-mobile/src/screens/SupportEntryScreen.tsx');

  for (const expected of [
    'Trung tâm Hỗ trợ GiaSuTinHoc24h',
    'Gợi ý câu hỏi nhanh:',
    'Hỏi Trợ lý AI ngay',
    'Chuyên viên Hỗ trợ Trực tiếp',
    'Câu hỏi thường gặp (FAQ)',
    'support@giasutinhoc24h.com',
    '08:00 – 21:30 hàng ngày',
    'AI_SUPPORT_WELCOME_CHIPS',
    'isFreePortalLocked',
    'initialPrompt',
  ]) {
    assert.ok(src.includes(expected), `Expected SupportEntryScreen to include: ${expected}`);
  }

  assert.ok(
    !src.includes('Bạn muốn trò chuyện với ai?'),
    'Old intermediate support modal should be removed',
  );
});

test('Conversation route and screen wire initialPrompt auto-send cleanly', () => {
  const typesSrc = read('thang-tin-hoc-mobile/src/navigation/types.ts');
  const msgSrc = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');

  assert.match(typesSrc, /Conversation:\s*\{[\s\S]*initialPrompt\?:\s*string;/);
  assert.ok(msgSrc.includes('route.params.initialPrompt'));
  assert.ok(msgSrc.includes('sentInitialPromptRef'));
  assert.ok(msgSrc.includes('void send(prompt)'));
});
