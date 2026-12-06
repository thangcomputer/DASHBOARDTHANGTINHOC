'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('LMS fullscreen video players portal to document.body and keep 16:9 responsive sizing without clipping', () => {
  for (const relPath of [
    'client/src/components/TeacherTrainingLMS.jsx',
    'client/src/components/StudentTrainingLMS.jsx',
  ]) {
    const src = read(relPath);
    assert.match(src, /import\s+\{\s*createPortal\s*\}\s+from\s+'react-dom'/, `${relPath} must import createPortal`);
    assert.match(src, /createPortal\(playerView,\s*document\.body\)/, `${relPath} must portal playerView to document.body`);
    assert.match(src, /fixed inset-0 z-\[100\] flex flex-col w-full h-\[100dvh\] max-h-\[100dvh\]/, `${relPath} must use h-[100dvh] w-full container`);
    assert.doesNotMatch(src, /fixed inset-0 z-\[100\][^>]*w-screen h-screen/, `${relPath} must not use w-screen h-screen`);
    assert.match(src, /aspect-video max-h-\[68dvh\][\s\S]*max-w-\[min\(100%,calc\(68dvh\*16\/9\)\)\]/, `${relPath} must cap width proportionally at 16:9`);
    assert.doesNotMatch(src, /h-\[calc\(48dvh\+40px\)\]/, `${relPath} must not use mismatched calc(48dvh+40px) video height`);
  }
});

test('LMS YouTube poster images use object-contain to prevent edge clipping', () => {
  const teacherSrc = read('client/src/components/TeacherTrainingLMS.jsx');
  const studentVideoSrc = read('client/src/components/lms/StudentVideoPlayer.jsx');

  assert.match(teacherSrc, /i\.ytimg\.com\/vi\/[\s\S]*?object-contain/);
  assert.match(studentVideoSrc, /i\.ytimg\.com\/vi\/[\s\S]*?object-contain/);
});

test('DashboardLayout hides mobile bottom footer while LMS fullscreen player is open', () => {
  const layoutSrc = read('client/src/components/DashboardLayout.jsx');
  assert.match(layoutSrc, /showMobileFooter\s*=[\s\S]*&&\s*!practiceSessionActive[\s\S]*&&\s*!lmsPlayerOpen/);
});
