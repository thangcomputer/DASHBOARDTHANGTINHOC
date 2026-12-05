import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const MOBILE_DOCUMENT_OPENER_FILES = [
  'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx',
  'thang-tin-hoc-mobile/src/screens/ParityScreens.tsx',
  'thang-tin-hoc-mobile/src/screens/VideoLessonTabs.tsx',
  'thang-tin-hoc-mobile/src/screens/CertPrepScreens.tsx',
  'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/DropletExercisesPanel.tsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/MilestoneHubModal.tsx',
  'thang-tin-hoc-mobile/src/components/dailyPractice/VideoLessonWorkspace.tsx',
];

test('Mobile student schedule course picker modal is centered with Leaf-Green selection highlight', () => {
  const src = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx'),
    'utf8',
  );

  const modalMatch = src.match(/<Modal visible=\{showStudentCoursePicker\}[\s\S]{0,450}/);
  assert.ok(modalMatch, 'showStudentCoursePicker modal should exist in FeatureScreens.tsx');
  assert.match(modalMatch[0], /styles\.centeredPickerBackdrop/);
  assert.match(modalMatch[0], /styles\.centeredPickerCard/);

  assert.match(src, /sortMenuCard:\s*\{[^}]*alignSelf:\s*'center'/);
  assert.match(src, /sortMenuOptionSelected:\s*\{\s*backgroundColor:\s*colors\.brandSoft\s*\}/);
  assert.doesNotMatch(src, /sortMenuOptionSelected:\s*\{\s*backgroundColor:\s*'#EFF6FF'/);
});

test('Mobile apiClient exposes resolveMobileProtectedUrl with same-origin /uploads access_token protection', () => {
  const apiSrc = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/services/apiClient.ts'),
    'utf8',
  );

  assert.match(apiSrc, /export function resolveMobileProtectedUrl\(/);
  assert.match(apiSrc, /MOBILE_PUBLIC_UPLOAD_PREFIXES/);
  assert.match(apiSrc, /targetUrl\.origin === apiUrl\.origin && targetUrl\.pathname\.startsWith\('\/uploads\/'\)/);
  assert.match(apiSrc, /searchParams\.set\('access_token',\s*accessToken\)/);
});

test('All 8 Mobile document/file opener modules wire resolveMobileProtectedUrl', () => {
  for (const relPath of MOBILE_DOCUMENT_OPENER_FILES) {
    const src = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    assert.match(src, /resolveMobileProtectedUrl\(/, `${relPath} must call resolveMobileProtectedUrl(...)`);
  }
});
