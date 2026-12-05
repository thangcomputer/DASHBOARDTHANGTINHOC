import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const QUESTION_FILES = [
  'client/src/components/student/dailyPractice/MatchingQuestionCard.jsx',
  'client/src/components/student/dailyPractice/FillBlankQuestionCard.jsx',
  'client/src/components/student/dailyPractice/CategorySortQuestion.jsx',
  'client/src/components/student/dailyPractice/Questions.jsx',
];

test('Floating drag portals avoid dew-btn-white position:relative override and enforce inline fixed positioning', () => {
  for (const relPath of QUESTION_FILES) {
    const src = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    const portalIdx = src.indexOf('createPortal(');
    assert.ok(portalIdx !== -1, `${relPath} must use createPortal for drag preview`);
    const portalSlice = src.slice(portalIdx, portalIdx + 650);

    assert.doesNotMatch(portalSlice, /dew-btn-white/, `${relPath} drag portal must NOT apply dew-btn-white`);
    assert.match(portalSlice, /position:\s*'fixed'/, `${relPath} drag portal must set inline position: 'fixed'`);
    assert.match(portalSlice, /pointerEvents:\s*'none'/, `${relPath} drag portal must set inline pointerEvents: 'none'`);
  }
});

test('All 4 Web drag-and-drop question cards keep elements mounted while dragging and harden pointer lifecycle', () => {
  for (const relPath of QUESTION_FILES) {
    const src = fs.readFileSync(path.join(rootDir, relPath), 'utf8');

    assert.match(src, /pointerId:\s*event\.pointerId/, `${relPath} must track pointerId`);
    assert.match(src, /onDragStart=/, `${relPath} must prevent native HTML5 drag interference`);
    assert.match(src, /dew-dragging-active/, `${relPath} must toggle dew-dragging-active on body`);
    assert.doesNotMatch(src, /if\s*\(isBeingDragged\)\s*\{/, `${relPath} must keep dragged element mounted instead of swapping`);
  }
});

test('MatchingQuestionCard expands drop hit target to full row and index.css defines grab/grabbing cursors', () => {
  const matchSrc = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/MatchingQuestionCard.jsx'),
    'utf8',
  );
  const cssSrc = fs.readFileSync(path.join(rootDir, 'client/src/index.css'), 'utf8');

  const dropSlotMatches = matchSrc.match(/data-drop-slot=\{index\}/g) || [];
  assert.ok(dropSlotMatches.length >= 2, 'MatchingQuestionCard must put data-drop-slot on both row and slot box');
  assert.match(cssSrc, /body\s+\[data-drag-handle='true'\][\s\S]*cursor:\s*grab\s*!important/);
  assert.match(cssSrc, /body\.dew-dragging-active[\s\S]*cursor:\s*grabbing\s*!important/);
});
