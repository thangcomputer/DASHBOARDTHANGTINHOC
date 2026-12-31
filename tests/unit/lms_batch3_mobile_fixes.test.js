'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const readMobile = (relPath) =>
  fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile', 'src', relPath), 'utf8').replace(/\r\n/g, '\n');

test('videoWatchGuard exposes getWatchedSeconds and enforces 70% actual watch ratio', () => {
  const src = readMobile('screens/videoWatchGuard.ts');
  assert.ok(src.includes('getWatchedSeconds()'), 'videoWatchGuard must expose getWatchedSeconds()');

  // Evaluate pure TS function after stripping minimal types
  const jsSrc = src
    .replace(/export\s+type\s+VideoWatchTick\s*=\s*\{[\s\S]*?\};/, '')
    .replace(/export\s+function\s+createVideoWatchGuard\(/, 'function createVideoWatchGuard(')
    .replace(/toleranceSeconds:\s*number,\s*/g, 'toleranceSeconds, ')
    .replace(/time:\s*number,\s*duration:\s*number,\s*playing:\s*boolean,\s*antiSeekEnabled:\s*boolean,\s*completed:\s*boolean,\s*\):\s*VideoWatchTick/g, 'time, duration, playing, antiSeekEnabled, completed)')
    .replace(/target:\s*number/g, 'target')
    + '\nreturn { createVideoWatchGuard };';

  const { createVideoWatchGuard } = new Function(jsSrc)();
  const guard = createVideoWatchGuard(2, 0, 0);
  // Jump straight to end with anti-seek off: maxPosition moves to 100 but watchedSeconds stays 0 => not eligible
  const tick1 = guard.tick(100, 100, true, false, false);
  assert.equal(tick1.eligible, false);
  assert.equal(guard.getWatchedSeconds(), 0);

  // Simulate watching 71 seconds linearly
  let sec = 0;
  const g2 = createVideoWatchGuard(2, 0, 0);
  for (let t = 1; t <= 71; t += 1) {
    sec = t;
    g2.tick(t, 100, true, true, false);
  }
  const tick2 = g2.tick(sec + 0.5, 100, true, true, false);
  assert.equal(tick2.eligible, true);
  assert.ok(g2.getWatchedSeconds() >= 70);
});

test('DailyPracticeScreen and VideoLessonWorkspace reset state safely and support protected media & fullscreen checkpoints', () => {
  const dpSrc = readMobile('screens/DailyPracticeScreen.tsx');
  assert.ok(
    dpSrc.includes('key={`${mUnit?.id || \'\'}:${mNode?.key || \'\'}`}'),
    'DailyPracticeScreen must key VideoLessonWorkspace by unitId and nodeKey',
  );
  assert.ok(dpSrc.includes('resumeUnitId={pendingCenterUnitId}'));
  assert.ok(dpSrc.includes('resumeSectionId={pendingCenterSectionId}'));
  assert.ok(dpSrc.includes('invalidateLearningGoalCache();'));

  const wsSrc = readMobile('components/dailyPractice/VideoLessonWorkspace.tsx');
  assert.ok(wsSrc.includes('setPassedIds(new Set());'));
  assert.ok(wsSrc.includes('setUnitVideosData(null);'));
  assert.ok(wsSrc.includes('isDirectVideoUrl(p) ? resolveMobileProtectedUrl(p) : p'));
  assert.ok(wsSrc.includes('studentId: userId || \'\''));
  assert.ok(wsSrc.includes('const resumeTimeBucket = Math.floor(currentTime / 10);'));
  assert.ok(wsSrc.includes('checkpointGateModal={({ isFullscreen }) =>'));
  assert.ok(wsSrc.includes('pausedCheckpointSec={pausedCheckpoint && !isVideoFullscreen ? pausedCheckpoint.atSec : null}'));
  assert.ok(wsSrc.includes('videoMarkedRef.current = false;\n                  return false;'));
  assert.equal(wsSrc.includes('allExercisesDone && exercisesList.length === 0'), false);
});

test('CourseVideosScreen, courseVideoApi, and offlineVideos fix sort, hotspot contain math, auth URLs, timing, and resume', () => {
  const cvSrc = readMobile('screens/CourseVideosScreen.tsx');
  assert.ok(cvSrc.includes("QUESTION_TYPES = new Set(['hotspot', 'mcq', 'multi', 'match', 'drag', 'sort', 'written'])"));
  assert.ok(cvSrc.includes("question.type === 'sort'"));
  assert.ok(cvSrc.includes('directVideo ? resolveMobileProtectedUrl(playableUrl) : resolveMobilePublicUrl(playableUrl)'));
  assert.ok(cvSrc.includes('timingPending'));
  assert.ok(cvSrc.includes('if (q.timingPending && !videoDone && !isReviewUnit) return false;'));
  assert.ok(cvSrc.includes('Image.getSize('));
  assert.ok(cvSrc.includes('containRect'));
  assert.ok(cvSrc.includes('if (!ok) autoMarkedNotesRef.current.delete(key);'));
  assert.ok(cvSrc.includes('if (!ok) autoMarkedVideosRef.current.delete(key);'));
  assert.ok(cvSrc.includes('studyXpTotal: data.studyXpTotal'));
  assert.ok(cvSrc.includes('saveLastStudySession('));
  assert.ok(cvSrc.includes('resumeSubjectId: undefined,'));

  const cvApiSrc = readMobile('services/courseVideoApi.ts');
  assert.ok(cvApiSrc.includes('invalidateLearningGoalCache();'));
  assert.equal(cvApiSrc.includes('emitDailyPracticeStats('), false, 'courseVideoApi must not emit duplicate stats event');

  const offlineSrc = readMobile('services/offlineVideos.ts');
  assert.ok(offlineSrc.includes('resolveMobileProtectedUrl(url)'));
  assert.ok(offlineSrc.includes("mime.includes('application/json')"));
  assert.ok(offlineSrc.includes("headText.startsWith('{') || headText.startsWith('<html') || headText.startsWith('<!doctype')"));
});

test('VideoPlayerFrame native & web harden thresholdReached, YouTube ENDED guard, fullscreen state, and player controls', () => {
  const nativeSrc = readMobile('screens/VideoPlayerFrame.native.tsx');
  assert.ok(nativeSrc.includes('autoplayOnLoad'));
  assert.ok(nativeSrc.includes('autoplay:autoplayOnLoad?1:0'));
  assert.ok(nativeSrc.includes('video.autoplay=autoplayOnLoad;'));
  assert.ok(nativeSrc.includes('markCompleted:function(){'));
  assert.ok(nativeSrc.includes('guard.getWatchedSeconds?guard.getWatchedSeconds():0'));
  assert.ok(nativeSrc.includes('if(dur>0&&watched/dur>=0.7){'));
  assert.ok(nativeSrc.includes('fullscreenResumeSec'));
  assert.equal(/setIsFullscreen\([^)]*onFullscreenChange/.test(nativeSrc), false);

  const webSrc = readMobile('screens/VideoPlayerFrame.web.tsx');
  assert.ok(webSrc.includes('internalPlayerApiRef'));
  assert.ok(webSrc.includes("JSON.stringify({ method: 'pause' })"));
  assert.ok(webSrc.includes("JSON.stringify({ method: 'play' })"));
  assert.ok(webSrc.includes('watchedEnough = dur > 0 && watched / dur >= 0.7'));
  assert.ok(webSrc.includes('state === 0 && watchedEnough'));
  assert.ok(webSrc.includes('new youtube.Player(mountNode'));
  assert.ok(webSrc.includes('autoplay: appearance === \'window\' ? 0 : 1'));
  assert.ok(webSrc.includes('YouTube tải video quá lâu.'));
  // thresholdReached should not be set before `.then((saved) =>` resolves
  assert.equal(/if \(tick\.eligible[^\n]*\n\s*thresholdReached = true;/.test(webSrc), false);
});

test('Goal cache invalidation, leaderboard crash guard, center heartbeat, locked courses, and timeout cleanups are intact', () => {
  const goalApi = readMobile('services/learningGoalApi.ts');
  assert.ok(goalApi.includes('export function invalidateLearningGoalCache()'));

  const dpApi = readMobile('services/dailyPracticeApi.ts');
  assert.ok(dpApi.includes('invalidateLearningGoalCache();'));

  const mergedCard = readMobile('components/LmsGoalMergedCard.tsx');
  assert.ok(mergedCard.includes("else loadGoal();"));
  assert.ok(mergedCard.includes("trim().charAt(0) || '?'"));
  assert.ok(mergedCard.includes('celebTimerRef'));
  assert.equal(mergedCard.includes('getStudyResumePoint'), false);

  const goalCard = readMobile('components/LearningGoalCard.tsx');
  assert.equal(goalCard.includes('getStudyResumePoint'), false);

  const goalModal = readMobile('components/LearningGoalModal.tsx');
  assert.ok(goalModal.includes('isActivelyStudying() || isStudyMediaPlaying()'));

  const coursesScreen = readMobile('screens/StudentCoursesScreen.tsx');
  assert.ok(coursesScreen.includes("'Nội dung đang khóa'"));

  const paymentModal = readMobile('components/CoursePaymentModal.tsx');
  assert.ok(paymentModal.includes('restoreViaNativeStore'));
  assert.equal(paymentModal.includes('buildVietQrUrl'), false);
  assert.equal(paymentModal.includes('simulateCoursePurchase'), false);

  const progressCard = readMobile('components/LmsProgressCard.tsx');
  assert.ok(progressCard.includes('celebTimerRef'));

  const lessonTabs = readMobile('screens/VideoLessonTabs.tsx');
  assert.ok(lessonTabs.includes('copiedTimerRef'));

  const dewModal = readMobile('components/giasutinhoc24h/DewCourseEnrollmentModal.tsx');
  assert.ok(dewModal.includes('restoreViaNativeStore'));
  assert.equal(dewModal.includes('buildVietQrUrl'), false);
});

test('No Batch 3 edited mobile file introduces unguarded useNativeDriver: true', () => {
  const editedFiles = [
    'screens/DailyPracticeScreen.tsx',
    'components/dailyPractice/VideoLessonWorkspace.tsx',
    'screens/CourseVideosScreen.tsx',
    'services/courseVideoApi.ts',
    'services/offlineVideos.ts',
    'screens/videoWatchGuard.ts',
    'screens/VideoPlayerFrame.native.tsx',
    'screens/VideoPlayerFrame.web.tsx',
    'services/learningGoalApi.ts',
    'services/dailyPracticeApi.ts',
    'components/LmsGoalMergedCard.tsx',
    'components/LearningGoalCard.tsx',
    'components/LearningGoalModal.tsx',
    'screens/StudentCoursesScreen.tsx',
    'components/CoursePaymentModal.tsx',
    'components/LmsProgressCard.tsx',
    'screens/VideoLessonTabs.tsx',
    'components/giasutinhoc24h/DewCourseEnrollmentModal.tsx',
  ];
  for (const rel of editedFiles) {
    const src = readMobile(rel);
    assert.doesNotMatch(src, /useNativeDriver:\s*true\b/, `${rel} must not use unguarded useNativeDriver: true`);
  }
});
