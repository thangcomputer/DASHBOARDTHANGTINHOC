import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('Web VideoLessonWorkspace automatically resumes playback on correct checkpoint answer without re-pausing', () => {
  const src = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/VideoLessonWorkspace.jsx'),
    'utf8',
  );

  // Sync ref prevents 250ms poll from immediately re-pausing on the checkpoint just passed
  assert.match(src, /const passedIdsRef = useRef\(passedIds\)/);
  assert.match(src, /!passedIdsRef\.current\.has\(chk\.id\)/);

  // Correct answer handler updates ref + state and schedules automatic video resume
  assert.match(src, /const handleCorrectAnswerResume = useCallback/);
  assert.match(src, /resumePlaybackWithoutRestart\(\)/);
  assert.match(src, /handleCorrectAnswerResume\(activeQuestion\.id\)/);
  assert.match(src, /Đang tiếp tục phát video/);
});

test('Mobile VideoLessonWorkspace automatically resumes playback on correct checkpoint answer without re-pausing', () => {
  const src = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dailyPractice/VideoLessonWorkspace.tsx'),
    'utf8',
  );

  assert.match(src, /const passedIdsRef = useRef\(passedIds\)/);
  assert.match(src, /!passedIdsRef\.current\.has\(chk\.id\)/);
  assert.match(src, /const handleCorrectAnswerResume = useCallback/);
  assert.match(src, /handlePlayVideo\(\)/);
  assert.match(src, /handleCorrectAnswerResume\(activeQuestion\.id\)/);
  assert.match(src, /Đang tiếp tục phát video/);
});

test('LessonPracticeCatalogPage (Web) and CourseVideosScreen (Mobile) resume video on any correct answer', () => {
  const webCatalog = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx'),
    'utf8',
  );
  const mobileCourse = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/screens/CourseVideosScreen.tsx'),
    'utf8',
  );

  assert.match(webCatalog, /if \(selectedVideoHasUrl && !data\.xpExhausted\)/);
  assert.match(webCatalog, /playerControlRef\.current\?\.play\?\.\(\)/);
  assert.match(mobileCourse, /if \(selectedVideoHasUrl && !data\.xpExhausted\)/);
  assert.match(mobileCourse, /playerApiRef\.current\?\.play\?\.\(\)/);
});
