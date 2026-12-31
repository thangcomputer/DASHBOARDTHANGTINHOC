'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Center and GiaSuTinHoc24h student video lesson pages use 1-column flow with question pill bar, 2-column options grid, and pinned footer', () => {
  const centerSrc = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  const dewSrc = read('client/src/components/student/dailyPractice/VideoLessonWorkspace.jsx');

  // Vertical 1-column order: Video -> Câu hỏi kiểm tra nhanh -> Tóm tắt nội dung bài học -> pinned footer
  assert.doesNotMatch(centerSrc, /lg:col-span-7/);
  assert.doesNotMatch(centerSrc, /lg:col-span-5/);
  assert.match(centerSrc, /Câu hỏi kiểm tra nhanh[\s\S]*flex flex-wrap items-center gap-1\.5 border-b border-slate-200 pb-3[\s\S]*Tóm tắt nội dung bài học[\s\S]*data-lesson-fixed-footer/);
  assert.match(centerSrc, /<footer[\s\S]*data-lesson-fixed-footer[\s\S]*sticky bottom-0/);

  assert.doesNotMatch(dewSrc, /lg:col-span-7/);
  assert.doesNotMatch(dewSrc, /lg:col-span-5/);
  assert.match(dewSrc, /Câu hỏi kiểm tra nhanh[\s\S]*flex flex-wrap items-center gap-1\.5 border-b border-slate-200 pb-3[\s\S]*grid grid-cols-1 gap-2\.5 sm:grid-cols-2[\s\S]*Tóm tắt nội dung bài học[\s\S]*data-lesson-fixed-footer/);
  assert.match(dewSrc, /<footer[\s\S]*data-lesson-fixed-footer[\s\S]*shrink-0/);

  // Footer contains Bài trước and Tiếp tục bài học; quiz card does NOT
  for (const src of [centerSrc, dewSrc]) {
    const footerMatch = src.match(/<footer[\s\S]*data-lesson-fixed-footer[\s\S]*<\/footer>/);
    assert.ok(footerMatch, 'Expected persistent lesson footer');
    const footerLabelCalls = src === centerSrc
      ? ["unitFooterLabel(prevUnit, 'prev')", "unitFooterLabel(nextUnit, 'next')"]
      : ["stageFooterLabel(prevNode, 'prev')", "stageFooterLabel(nextNode, 'next')"];
    for (const labelCall of footerLabelCalls) {
      assert.ok(footerMatch[0].includes(labelCall), `Footer must render ${labelCall}`);
    }
    assert.match(src, /function (?:unit|stage)FooterLabel[\s\S]*'Bài trước'[\s\S]*'Tiếp tục bài học'/);

    const quizSection = src.slice(
      src.lastIndexOf('Câu hỏi kiểm tra nhanh'),
      src.lastIndexOf('Tóm tắt nội dung bài học'),
    );
    assert.equal(quizSection.includes('Tiếp tục bài học'), false, 'Quiz card must not render Tiếp tục bài học button');
    assert.equal(quizSection.includes('Tiếp tục xem video'), false, 'Locked question button must not say Tiếp tục xem video');
    assert.match(quizSection, /Xem video đến mốc|Phát video để xác định mốc mở/);
  }
});

test('DashboardLayout hides global mobile bottom dock when viewing a lesson via query param', () => {
  const layoutSrc = read('client/src/components/DashboardLayout.jsx');
  assert.match(
    layoutSrc,
    /isLessonPracticeCoursePage\s*=[\s\S]*\/student\/daily-practice[\s\S]*new URLSearchParams\(location\.search\)\.get\('unitId'\)/,
  );
});

test('InlineNonMcqInput drag questions support mouse/touch pointer drag-and-drop alongside arrow buttons', () => {
  const centerSrc = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  assert.match(centerSrc, /import \{ createPortal \} from 'react-dom'/);
  assert.match(centerSrc, /GripVertical/);
  assert.match(centerSrc, /data-inline-drop-order=\{idx\}/);
  assert.match(centerSrc, /onPointerDown=\{dragDisabled \? undefined : \(e\) => startRowDrag\(e, oid, idx, rowText\)\}/);
  assert.match(centerSrc, /window\.addEventListener\('pointermove', handlePointerMove, \{ passive: false \}\)/);
  assert.match(centerSrc, /window\.addEventListener\('pointerup', handlePointerUp\)/);
  assert.match(centerSrc, /window\.addEventListener\('pointercancel', handlePointerCancel\)/);
  assert.match(centerSrc, /onPointerDown=\{\(e\) => e\.stopPropagation\(\)\}/);
  assert.match(centerSrc, /createPortal\(/);
});
