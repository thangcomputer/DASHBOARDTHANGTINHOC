import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePracticeFinishState } from '../../shared/dailyPractice/finishResultState.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('resolvePracticeFinishState returns sad mood + sad sound when failed (both first attempt and review)', () => {
  // Review fail: 2/10 (0 stars)
  const reviewFailLow = resolvePracticeFinishState({
    total: 10,
    correctCount: 2,
    scorePercent: 20,
    passed: false,
    stars: 0,
    xpDisabled: true,
    path: { passed: false, scorePercent: 20, passPercent: 70, review: true },
  });
  assert.equal(reviewFailLow.passed, false);
  assert.equal(reviewFailLow.stars, 0);
  assert.equal(reviewFailLow.webMascotMood, 'sad');
  assert.equal(reviewFailLow.mobileMascotMood, 'sad');
  assert.equal(reviewFailLow.soundKey, 'sad');
  assert.equal(reviewFailLow.mobileSoundKey, 'sad');
  assert.equal(reviewFailLow.headline, 'Chưa đạt yêu cầu!');

  // Review fail: 6/9 (67% < 70%)
  const reviewFailBorder = resolvePracticeFinishState({
    total: 9,
    correctCount: 6,
    scorePercent: 67,
    passed: false,
    stars: 1,
    xpDisabled: true,
    path: { passed: false, scorePercent: 67, passPercent: 70, review: true },
  });
  assert.equal(reviewFailBorder.passed, false);
  assert.equal(reviewFailBorder.stars, 1);
  assert.equal(reviewFailBorder.webMascotMood, 'sad');
  assert.equal(reviewFailBorder.soundKey, 'sad');

  // First attempt fail
  const firstFail = resolvePracticeFinishState({
    total: 10,
    correctCount: 5,
    scorePercent: 50,
    passed: false,
    stars: 1,
    path: { passed: false, scorePercent: 50, passPercent: 70, review: false },
  });
  assert.equal(firstFail.passed, false);
  assert.equal(firstFail.webMascotMood, 'sad');
  assert.equal(firstFail.soundKey, 'sad');
});

test('resolvePracticeFinishState returns happy mood + celebration sound when passed (both first attempt and review)', () => {
  const reviewPass = resolvePracticeFinishState({
    total: 9,
    correctCount: 8,
    scorePercent: 89,
    passed: true,
    stars: 2,
    xpDisabled: true,
    path: { passed: true, scorePercent: 89, passPercent: 70, review: true },
  });
  assert.equal(reviewPass.passed, true);
  assert.equal(reviewPass.stars, 2);
  assert.equal(reviewPass.webMascotMood, 'completed');
  assert.equal(reviewPass.mobileMascotMood, 'celebrate');
  assert.equal(reviewPass.soundKey, 'complete');
  assert.equal(reviewPass.mobileSoundKey, 'win');

  const perfectPass = resolvePracticeFinishState({
    total: 10,
    correctCount: 10,
    scorePercent: 100,
    passed: true,
    stars: 3,
    path: { passed: true, scorePercent: 100, passPercent: 80, review: false },
  });
  assert.equal(perfectPass.passed, true);
  assert.equal(perfectPass.isPerfect, true);
  assert.equal(perfectPass.stars, 3);
  assert.equal(perfectPass.webMascotMood, 'celebrate');
  assert.equal(perfectPass.soundKey, 'mascotVictory');
  assert.equal(perfectPass.mobileSoundKey, 'mascotVictory');
});

test('Web and Mobile finish popups wire Mascot emotion and pass/fail sounds cleanly', () => {
  const webModal = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/PracticeCompletionModal.jsx'),
    'utf8',
  );
  assert.match(webModal, /resolvePracticeFinishState/);
  assert.match(webModal, /GameSoundManager\.play\(soundKey\)/);
  assert.match(webModal, /<Mascot[\s\S]*mood=\{webMascotMood\}/);
  assert.doesNotMatch(webModal, /<GiaSuTinHoc24hMascotAvatar/);

  const dewSoundSrc = fs.readFileSync(path.join(rootDir, 'client/src/utils/dewSound.js'), 'utf8');
  assert.match(dewSoundSrc, /sad\(\)/);
  assert.match(dewSoundSrc, /victory\(\)/);

  const webSoundSrc = fs.readFileSync(path.join(rootDir, 'client/src/utils/sound.js'), 'utf8');
  assert.match(webSoundSrc, /dewSound\.sad\(\)/);
  assert.match(webSoundSrc, /dewSound\.victory\(\)/);

  const mobilePopup = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dailyPractice/AchievementPopup.tsx'),
    'utf8',
  );
  assert.match(mobilePopup, /resolvePracticeFinishState/);
  assert.match(mobilePopup, /<Mascot mood=\{mascotMood\}/);
  assert.doesNotMatch(mobilePopup, /<GiaSuTinHoc24hMascotAvatar/);
});

test('GiaSuTinHoc24h finish mascot uses pure SVG + 60fps keyframes (NO GIF) on Web and Mobile without affecting Center', () => {
  const tokensCss = fs.readFileSync(
    path.join(rootDir, 'client/src/styles/giasutinhoc24h-tokens.css'),
    'utf8',
  );
  for (const keyframe of ['dewTearRain', 'dewSadSway', 'dewHappyBounce', 'dewWinkEye']) {
    assert.match(tokensCss, new RegExp(`@keyframes\\s+${keyframe}\\b`), `Missing @keyframes ${keyframe}`);
  }
  for (const cls of ['.dew-tear-drop', '.dew-sad-body', '.dew-happy-body', '.dew-wink-eye']) {
    assert.match(
      tokensCss,
      new RegExp(`\\[data-theme="giasutinhoc24h"\\]\\s*\\${cls}`),
      `Missing scoped [data-theme="giasutinhoc24h"] ${cls}`,
    );
  }

  const webSvg = fs.readFileSync(
    path.join(rootDir, 'client/src/components/giasutinhoc24h/DewFinishMascotSvg.jsx'),
    'utf8',
  );
  assert.doesNotMatch(webSvg, /\.gif/i);
  assert.doesNotMatch(webSvg, /<img\b/i);
  assert.match(webSvg, /className="dew-sad-body"/);
  assert.match(webSvg, /className="dew-tear-drop"/);
  assert.match(webSvg, /className="dew-happy-body"/);
  assert.match(webSvg, /className="dew-wink-eye"/);
  const webTearMatches = webSvg.match(/id:\s*'(?:l|r)[1-3]'/g) || [];
  assert.equal(webTearMatches.length, 6, 'Web SVG mascot must render 6 staggered teardrops');

  const mobileSvg = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewFinishMascotSvg.tsx'),
    'utf8',
  );
  assert.doesNotMatch(mobileSvg, /\.gif/i);
  assert.doesNotMatch(mobileSvg, /<Image\b/);
  assert.match(mobileSvg, /from 'react-native-svg'/);
  assert.match(mobileSvg, /Animated\.loop/);
  const mobileTearMatches = mobileSvg.match(/id:\s*'(?:l|r)[1-3]'/g) || [];
  assert.equal(mobileTearMatches.length, 6, 'Mobile SVG mascot must render 6 staggered teardrops');

  const webModal = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/PracticeCompletionModal.jsx'),
    'utf8',
  );
  assert.match(webModal, /if\s*\(isGiaSuTinHoc24h\)/);
  assert.match(webModal, /<DewFinishMascotSvg\s+passed=\{passed\}/);
  assert.match(webModal, /Cố lên nhé, chưa đạt rồi!/);
  assert.match(webModal, /Xuất sắc! Vượt qua rồi!/);
  assert.match(webModal, /Làm lại ngay/);
  assert.match(webModal, /Tiếp tục học/);
  // Center branch stays intact with <Mascot />
  assert.match(webModal, /<Mascot[\s\S]*mood=\{webMascotMood\}/);

  const mobilePopup = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dailyPractice/AchievementPopup.tsx'),
    'utf8',
  );
  assert.match(mobilePopup, /if\s*\(isGiaSuTinHoc24h\)/);
  assert.match(mobilePopup, /<DewFinishMascotSvg\s+passed=\{passed\}/);
  assert.match(mobilePopup, /Cố lên nhé, chưa đạt rồi!/);
  assert.match(mobilePopup, /Xuất sắc! Vượt qua rồi!/);
  assert.match(mobilePopup, /Làm lại ngay/);
  assert.match(mobilePopup, /Tiếp tục học/);
  // Center branch stays intact with <Mascot />
  assert.match(mobilePopup, /<Mascot mood=\{mascotMood\}/);
});
