import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('StudentsScreen and sibling Mobile horizontal ScrollViews prevent flexGrow vertical stretching', () => {
  const featureSrc = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.match(featureSrc, /<ScrollView horizontal style=\{styles\.studentFiltersScroll\}/);
  assert.match(featureSrc, /studentFiltersScroll:\s*\{\s*flexGrow:\s*0,\s*flexShrink:\s*0\s*\}/);

  const coursesSrc = read('thang-tin-hoc-mobile/src/screens/StudentCoursesScreen.tsx');
  assert.match(coursesSrc, /<ChromeScrollView/);
  assert.doesNotMatch(coursesSrc, /<ScrollView horizontal/);

  for (const rel of [
    'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx',
    'thang-tin-hoc-mobile/src/screens/CourseVideosScreen.tsx',
    'thang-tin-hoc-mobile/src/screens/TeacherFinanceScreen.tsx',
  ]) {
    const src = read(rel);
    assert.match(src, /<ScrollView horizontal style=\{\{\s*flexGrow:\s*0,\s*flexShrink:\s*0\s*\}\}/, `${rel} must constrain horizontal ScrollView flexGrow/flexShrink`);
  }
});

test('CenterInfoScreen collapses failed banner/gallery images and falls back to bundled logo-lms.png', () => {
  const paritySrc = read('thang-tin-hoc-mobile/src/screens/ParityScreens.tsx');

  assert.match(paritySrc, /bannerLoadFailed/);
  assert.match(paritySrc, /logoLoadFailed/);
  assert.match(paritySrc, /brokenCenterImages/);
  assert.match(paritySrc, /setBannerLoadFailed\(true\)/);
  assert.match(paritySrc, /setLogoLoadFailed\(true\)/);
  assert.match(paritySrc, /assets\/logo-lms\.png/);
});
