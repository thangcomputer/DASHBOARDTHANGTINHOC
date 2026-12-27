import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolveNodeExerciseProgress } from '../../shared/dailyPractice/nodeExerciseProgress.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const require = createRequire(import.meta.url);

test('Backend mapExercises provides smart hints and skipped state for students', () => {
  const { mapExercises } = require('../../services/dailyPracticePathService');

  const mapped = mapExercises(
    [
      {
        id: 'ex-1',
        title: 'Khóa màn hình bảo mật nhanh',
        prompt: 'Gõ tổ hợp phím tắt khóa màn hình Windows',
        expectedAnswers: ['Windows + L'],
        hint: '',
      },
      {
        id: 'ex-2',
        title: 'Hàm tính tổng có điều kiện',
        prompt: 'Nhập công thức SUMIF',
        expectedAnswers: ['=SUMIF(A2:A20, "Laptop", D2:D20)'],
        hint: '',
      },
      {
        id: 'ex-3',
        title: 'Gợi ý tùy chỉnh',
        prompt: 'Câu 3',
        hint: 'Nhấn tổ hợp Ctrl + Shift + Esc',
      },
    ],
    {
      admin: false,
      nodeKey: 'ex-node',
      passedSet: new Set(['ex-node:ex-3']),
      skippedSet: new Set(['ex-node:ex-1']),
    },
  );

  assert.equal(mapped[0].passed, false);
  assert.equal(mapped[0].skipped, true);
  assert.match(mapped[0].hint, /Windows \+ L|Windows \+/i);

  assert.equal(mapped[1].passed, false);
  assert.equal(mapped[1].skipped, false);
  assert.match(mapped[1].hint, /SUMIF/);

  assert.equal(mapped[2].passed, true);
  assert.equal(mapped[2].skipped, false);
  assert.equal(mapped[2].hint, 'Nhấn tổ hợp Ctrl + Shift + Esc');
});

test('Backend exposes hint & skip-stage routes and unlocks next stage when exercises are skipped', () => {
  const modelSrc = fs.readFileSync(path.join(rootDir, 'models/DailyPracticePathProgress.js'), 'utf8');
  assert.match(modelSrc, /skippedExercises:\s*\{\s*type:\s*\[String\]/);

  const routeSrc = fs.readFileSync(path.join(rootDir, 'routes/dailyPracticeRoutes.js'), 'utf8');
  assert.match(routeSrc, /\/exercises\/:exerciseId\/hint/);
  assert.match(routeSrc, /\/exercises\/skip-stage/);

  const svcSrc = fs.readFileSync(path.join(rootDir, 'services/dailyPracticePathService.js'), 'utf8');
  assert.match(svcSrc, /async function getNodeExerciseHint\(/);
  assert.match(svcSrc, /async function skipNodeExercisesForStage\(/);
  assert.match(svcSrc, /skippedExercises\.has\(key\)/);
  assert.match(svcSrc, /\$pull:\s*\{\s*skippedExercises:\s*progressKey\s*\}/);
});

test('Web and Mobile DropletExercisesPanel implement Gợi ý -> Bỏ qua làm sau and Qua chặng confirmation popup', () => {
  const webSrc = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/DropletExercisesPanel.jsx'),
    'utf8',
  );
  const mobileSrc = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dailyPractice/DropletExercisesPanel.tsx'),
    'utf8',
  );

  for (const [label, src] of [['Web', webSrc], ['Mobile', mobileSrc]]) {
    assert.match(src, /Gợi ý/, `${label} must render Gợi ý button`);
    assert.match(src, /Bỏ qua làm sau/, `${label} must switch button to Bỏ qua làm sau after revealing hint`);
    assert.match(src, /Bạn còn .*unfinishedCount.* câu chưa làm được/, `${label} must show unfinished count in confirmation popup`);
    assert.match(src, /Làm lại/, `${label} popup must include Làm lại button`);
    assert.match(src, /Bỏ qua, đến phần mới/, `${label} popup must include Bỏ qua, đến phần mới button`);
    assert.match(src, /skipNodeExercises/, `${label} must call skipNodeExercises API on confirm`);
  }
});

test('resolveNodeExerciseProgress reports exact % done and marks skipped-incomplete nodes red on Web & Mobile', () => {
  const sampleNode = {
    key: 'ex-node',
    exercises: [
      { id: 'ex-1' },
      { id: 'ex-2' },
      { id: 'ex-3' },
    ],
  };

  // Bỏ qua cả 3 câu -> 0% + chưa hoàn thành (đỏ)
  const skipAll = resolveNodeExerciseProgress(sampleNode, {
    passedExercises: [],
    skippedExercises: ['ex-node:ex-1', 'ex-node:ex-2', 'ex-node:ex-3'],
  });
  assert.equal(skipAll.passedCount, 0);
  assert.equal(skipAll.skippedCount, 3);
  assert.equal(skipAll.percent, 0);
  assert.equal(skipAll.hasSkippedIncomplete, true);

  // Làm 2 câu, bỏ qua 1 câu -> 67% + chưa hoàn thành (đỏ)
  const skipOne = resolveNodeExerciseProgress(sampleNode, {
    passedExercises: ['ex-node:ex-1', 'ex-node:ex-2'],
    skippedExercises: ['ex-node:ex-3'],
  });
  assert.equal(skipOne.passedCount, 2);
  assert.equal(skipOne.skippedCount, 1);
  assert.equal(skipOne.percent, 67);
  assert.equal(skipOne.hasSkippedIncomplete, true);

  // Quay lại làm xong nốt câu thứ 3 -> 100% + hết đỏ (xanh hoàn thành)
  const allDone = resolveNodeExerciseProgress(sampleNode, {
    passedExercises: ['ex-node:ex-1', 'ex-node:ex-2', 'ex-node:ex-3'],
    skippedExercises: [],
  });
  assert.equal(allDone.passedCount, 3);
  assert.equal(allDone.skippedCount, 0);
  assert.equal(allDone.percent, 100);
  assert.equal(allDone.hasSkippedIncomplete, false);

  // Kiểm tra Web & Mobile đều có theme giọt nước đỏ 'incomplete' + thẻ đỏ + % thực tế
  const webJourney = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/DewdropHorizontalJourney.jsx'),
    'utf8',
  );
  const webStepper = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/DewdropStageStepper.jsx'),
    'utf8',
  );
  const mobileJourney = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropHorizontalJourney.tsx'),
    'utf8',
  );
  const mobileStepper = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropStageStepper.tsx'),
    'utf8',
  );

  const pathNodeDisplay = fs.readFileSync(
    path.join(rootDir, 'shared/dailyPractice/pathNodeDisplay.mjs'),
    'utf8',
  );
  assert.match(pathNodeDisplay, /resolveNodeExerciseProgress/, 'shared path display resolver must calculate exercise progress');
  for (const [label, src] of [['Web Journey', webJourney], ['Mobile Journey', mobileJourney]]) {
    assert.match(src, /resolvePathNodeDisplay/, `${label} must use the shared path display resolver`);
    assert.match(src, /'incomplete'/, `${label} must emit incomplete status for skipped-unfinished nodes`);
  }
  for (const [label, src] of [['Web Stepper', webStepper], ['Mobile Stepper', mobileStepper]]) {
    assert.match(src, /incomplete:\s*\{[\s\S]*#EF4444/, `${label} must define red droplet theme for incomplete status`);
    assert.match(src, /Bấm để làm tiếp/, `${label} must prompt clicking to continue unfinished exercises`);
  }
});
