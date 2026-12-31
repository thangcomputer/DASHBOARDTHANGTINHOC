import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { finishXpBreakdown, withCompletionBonus } from '../../shared/dailyPractice/finishXpBonus.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('phần thưởng hoàn thành = tổng XP tăng thêm trừ điểm câu hỏi', () => {
  const summary = withCompletionBonus({ studyXpGained: 25, stats: { studyXpTotal: 165 } }, 100);
  assert.equal(summary.completionBonusXp, 40);
  assert.equal(finishXpBreakdown(25, 40), '25 XP câu đúng · 40 XP thưởng hoàn thành');
});

test('không có thưởng thêm thì không hiện dòng giải thích', () => {
  const summary = withCompletionBonus({ studyXpGained: 25, stats: { studyXpTotal: 125 } }, 100);
  assert.equal(summary.completionBonusXp, 0);
  assert.equal(finishXpBreakdown(25, 0), '');
});

test('thiếu số liệu hoặc tổng XP lệch thì không bịa ra thưởng', () => {
  const noStats = { studyXpGained: 25 };
  assert.equal(withCompletionBonus(noStats, 100), noStats);
  assert.equal(withCompletionBonus(undefined, 100), undefined);
  const lower = withCompletionBonus({ studyXpGained: 25, stats: { studyXpTotal: 90 } }, 100);
  assert.equal(lower.completionBonusXp, 0);
});

test('web và app dùng chung cách tính thưởng', () => {
  for (const file of [
    'client/src/components/student/dailyPractice/DailyPracticePage.jsx',
    'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx',
  ]) assert.match(read(file), /withCompletionBonus\(/, file);
});

test('đáp án đúng ở bài học trung tâm dùng màu xanh', () => {
  const page = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  assert.match(page, /!opacity-100 border-emerald-600 bg-emerald-50/);
});
