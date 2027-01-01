import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('Backend mascot TTS sends pure text without English director prompt and validates WAV duration', () => {
  const ttsRoute = fs.readFileSync(path.join(rootDir, 'routes/ttsRoutes.js'), 'utf8');

  // Tuyệt đối không chèn prompt chỉ dẫn tiếng Anh vào contents (nguyên nhân model đọc tiếng Anh trước tiếng Việt)
  assert.doesNotMatch(ttsRoute, /buildDirectorPrompt/);
  assert.doesNotMatch(ttsRoute, /Speak in lively/i);
  assert.doesNotMatch(ttsRoute, /Say ONLY this exact/i);
  assert.match(ttsRoute, /contents:\s*\[\{\s*parts:\s*\[\{\s*text(?::\s*promptText)?\s*\}\]\s*\}\]/);

  // Kiểm tra parseWavPcm + cắt khoảng lặng + chặn WAV dài bất thường cho cả audio/wav lẫn PCM
  assert.match(ttsRoute, /function parseWavPcm\(/);
  assert.match(ttsRoute, /function getMaxReasonableDurationSec\(/);
  assert.match(ttsRoute, /mime\.includes\('wav'\)/);
  assert.match(ttsRoute, /const TTS_VERSION = 'v8'/);
  assert.match(ttsRoute, /LEGACY_CACHE_VERSIONS/);
});

test('Web and Mobile mascot voice modules are synced to cache v8 and purge legacy Browser caches', () => {
  const webVoice = fs.readFileSync(path.join(rootDir, 'client/src/utils/dewMascotVoice.js'), 'utf8');
  const mobileVoice = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/utils/dewMascotVoice.ts'), 'utf8');

  for (const [label, src] of [['Web', webVoice], ['Mobile', mobileVoice]]) {
    assert.match(src, /const TTS_API_VERSION = '8'/, `${label} must bump TTS_API_VERSION to 8`);
    assert.match(src, /cleanupLegacyBrowserTtsCaches\(\)/, `${label} must purge legacy dew-mascot-tts-v* caches`);
    assert.match(src, /onloadedmetadata/, `${label} must adjust safety timeout from real audio duration`);
  }
});

test('Stage banner on Web and Mobile omits speech bubble and autoSpeak while retaining mascot avatar', () => {
  const webStage = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/PathUnitStageHeader.jsx'),
    'utf8',
  );
  const mobileDp = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'),
    'utf8',
  );

  assert.doesNotMatch(webStage, /DewMascotCoach/);
  assert.doesNotMatch(webStage, /autoSpeak/);
  assert.match(webStage, /GiaSuTinHoc24hMascotAvatar/);

  assert.doesNotMatch(mobileDp, /DewMascotCoach/);
  assert.doesNotMatch(mobileDp, /autoSpeak/);
  assert.doesNotMatch(mobileDp, /showStageCoach/);
  assert.match(mobileDp, /GiaSuTinHoc24hMascotAvatar/);
});
