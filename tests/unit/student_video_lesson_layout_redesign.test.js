'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Center and DewSkill student video lesson pages use 1-column flow with question pill bar, 2-column options grid, and pinned footer', () => {
  const centerSrc = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  const dewSrc = read('client/src/components/student/dailyPractice/VideoLessonWorkspace.jsx');

  // Vertical 1-column order: Video -> Câu hỏi kiểm tra nhanh -> Tóm tắt thao tác nhanh -> pinned footer
  assert.doesNotMatch(centerSrc, /lg:col-span-7/);
  assert.doesNotMatch(centerSrc, /lg:col-span-5/);
  assert.match(centerSrc, /Câu hỏi kiểm tra nhanh[\s\S]*flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3[\s\S]*grid grid-cols-1 gap-2\.5 sm:grid-cols-2[\s\S]*Tóm tắt thao tác nhanh[\s\S]*data-lesson-fixed-footer/);
  assert.match(centerSrc, /<footer[\s\S]*data-lesson-fixed-footer[\s\S]*sticky bottom-0/);

  assert.doesNotMatch(dewSrc, /lg:col-span-7/);
  assert.doesNotMatch(dewSrc, /lg:col-span-5/);
  assert.match(dewSrc, /Câu hỏi kiểm tra nhanh[\s\S]*flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3[\s\S]*grid grid-cols-1 gap-2\.5 sm:grid-cols-2[\s\S]*Tóm tắt thao tác nhanh[\s\S]*data-lesson-fixed-footer/);
  assert.match(dewSrc, /<footer[\s\S]*data-lesson-fixed-footer[\s\S]*shrink-0/);

  // Footer contains Bài trước and Tiếp tục bài học; quiz card does NOT
  for (const src of [centerSrc, dewSrc]) {
    const footerMatch = src.match(/<footer[\s\S]*data-lesson-fixed-footer[\s\S]*<\/footer>/);
    assert.ok(footerMatch, 'Expected persistent lesson footer');
    assert.ok(footerMatch[0].includes('Bài trước'));
    assert.ok(footerMatch[0].includes('Tiếp tục bài học'));

    const quizSection = src.slice(
      src.indexOf('Câu hỏi kiểm tra nhanh'),
      src.indexOf('Tóm tắt thao tác nhanh'),
    );
    assert.equal(quizSection.includes('Tiếp tục bài học'), false, 'Quiz card must not render Tiếp tục bài học button');
  }
});

test('DashboardLayout hides global mobile bottom dock when viewing a lesson via query param', () => {
  const layoutSrc = read('client/src/components/DashboardLayout.jsx');
  assert.match(
    layoutSrc,
    /isLessonPracticeCoursePage\s*=[\s\S]*\/student\/daily-practice[\s\S]*new URLSearchParams\(location\.search\)\.get\('unitId'\)/,
  );
});
