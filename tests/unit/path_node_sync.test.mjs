import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolvePathNodeDisplay } from '../../shared/dailyPractice/pathNodeDisplay.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');

test('resolvePathNodeDisplay synchronizes Study node without real completion and Milestone Vượt chặng label', () => {
  const unit = {
    id: 'u-tong-hop',
    state: 'active',
    completedSections: [],
    watchedVideoIds: [],
    passedExercises: [],
    skippedExercises: [],
  };

  // Case 1: Backend returned state='completed' on empty Học bài study node (0 completedSections, 0 levels)
  const studyNode = {
    key: 'study-1',
    kind: 'study',
    icon: 'book',
    label: 'Học bài',
    state: 'completed',
    levels: [],
    exercises: [],
  };
  const studyDisplay = resolvePathNodeDisplay(unit, studyNode, 0, 5, { lockedUnit: false });
  assert.equal(studyDisplay.displayLabel, 'Học bài');
  assert.equal(studyDisplay.hasRealServerStudyCompletion, false);
  assert.equal(studyDisplay.effectiveDone, false);
  assert.equal(studyDisplay.effectiveState, 'active');
  assert.equal(studyDisplay.progress, 0);

  // Case 2: Backend returned real completion (watchedVideoIds non-empty)
  const unitWatched = { ...unit, watchedVideoIds: ['vid-1'] };
  const studyWatchedDisplay = resolvePathNodeDisplay(unitWatched, studyNode, 0, 5, { lockedUnit: false });
  assert.equal(studyWatchedDisplay.hasRealServerStudyCompletion, true);
  assert.equal(studyWatchedDisplay.effectiveDone, true);
  assert.equal(studyWatchedDisplay.effectiveState, 'completed');
  assert.equal(studyWatchedDisplay.progress, 100);

  // Case 3: Last crown node with raw label 'Hoàn thành' or legacy 'Vượt chặng' normalizes to 'Hoàn thành'
  const milestoneNode = {
    key: 'milestone',
    icon: 'crown',
    label: 'Vượt chặng',
    state: 'locked',
    levels: [
      { key: 'learn', state: 'locked' },
      { key: 'practice', state: 'locked' },
      { key: 'challenge', state: 'locked' },
    ],
  };
  const milestoneDisplay = resolvePathNodeDisplay(unit, milestoneNode, 4, 5, { lockedUnit: false });
  assert.equal(milestoneDisplay.isMilestone, true);
  assert.equal(milestoneDisplay.displayLabel, 'Hoàn thành');
  assert.equal(milestoneDisplay.effectiveState, 'locked');
  assert.equal(milestoneDisplay.progress, 0);
});

test('Web and Mobile share resolvePathNodeDisplay, remove 3D glossy Làm ngay, and hide misleading 0% green dots/bars', () => {
  const webJourney = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/DewdropHorizontalJourney.jsx'), 'utf8');
  const mobJourney = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropHorizontalJourney.tsx'), 'utf8');
  const webRoadmap = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/PathUnitRoadmapModal.jsx'), 'utf8');
  const webPopover = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/StageNodePopover.jsx'), 'utf8');
  const mobPopover = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/StageNodePopover.tsx'), 'utf8');
  const webStepper = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/DewdropStageStepper.jsx'), 'utf8');
  const mobStepper = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropStageStepper.tsx'), 'utf8');
  const webPath = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/PathView.jsx'), 'utf8');
  const mobScreen = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'), 'utf8');

  // Shared helper consumed everywhere
  for (const [name, src] of [
    ['DewdropHorizontalJourney.jsx', webJourney],
    ['DewdropHorizontalJourney.tsx', mobJourney],
    ['PathUnitRoadmapModal.jsx', webRoadmap],
    ['PathView.jsx', webPath],
    ['DailyPracticeScreen.tsx', mobScreen],
  ]) {
    assert.match(src, /resolvePathNodeDisplay/, `${name} must use resolvePathNodeDisplay`);
  }

  // No 3D gloss shine on "Làm ngay" button and neutral 0/3 badge when incomplete
  assert.doesNotMatch(mobPopover, /tierStartGloss/, 'Mobile StageNodePopover must not render 3D tierStartGloss overlay');
  assert.doesNotMatch(webPopover, /from-white\/35/, 'Web StageNodePopover must not render 3D gloss span');
  assert.match(mobPopover, /backgroundColor:\s*'#F1F5F9'/, 'Mobile 0/3 tier pill should use neutral slate background when incomplete');

  // Mobile Roadmap header must be clean light theme instead of green gradient(tone.from, tone.to)
  const roadmapSection = mobScreen.slice(mobScreen.indexOf('function UnitStageRoadmapModal'), mobScreen.indexOf('function UnitStageRoadmapModal') + 4500);
  assert.doesNotMatch(roadmapSection, /gradient\(tone\.from,\s*tone\.to\)/, 'UnitStageRoadmapModal header must not use green gradient');
  assert.match(roadmapSection, /resolvePathNodeDisplay/);
  assert.match(roadmapSection, /display\.displayLabel/);

  // Stepper dots must not paint dot 0 green when t.done is false, and mini progress track must not render a stub when pct === 0
  assert.doesNotMatch(webStepper, /!\s*t\.done\s*&&\s*!\(isCurrent\s*&&\s*i\s*===\s*0\)/, 'Web dotColor must not mark tier 0 green before completion');
  assert.doesNotMatch(mobStepper, /!\s*t\.done\s*&&\s*!\(isCurrent\s*&&\s*i\s*===\s*0\)/, 'Mobile dotColor must not mark tier 0 green before completion');
  assert.doesNotMatch(webStepper, /Math\.max\(12,\s*pct\)/, 'Web mini progress track must not render a 12% stub at 0%');
  assert.doesNotMatch(mobStepper, /Math\.max\(12,\s*pct\)/, 'Mobile mini progress track must not render a 12% stub at 0%');
});
