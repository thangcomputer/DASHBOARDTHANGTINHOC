import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeCourseProgress,
  extractCourseTopicIds,
  resolveCourseTopics,
} from '../../shared/dailyPractice/courseProgress.mjs';
import {
  TOPIC_GROUP_THEMES,
  findUnitAndTopic,
  formatTopicBannerTitle,
  formatUnitBannerTitle,
  getTopicLockReason,
  isEntireCourseCompleted,
  isTopicCompletedItem,
  isTopicLockedItem,
  resolveDisplayUnitForTopic,
  resolveLessonCardPalette,
  resolveTopicGroupTheme,
  resolveTopicThemesForList,
  resolveUpgradeCourse,
} from '../../shared/dailyPractice/pathTopicsAccordion.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('shared computeCourseProgress aggregates doneSteps/totalSteps across all course topics and uses Chủ đề label', () => {
  const course = {
    topicIds: ['t1', { _id: 't2' }],
  };
  assert.deepEqual(extractCourseTopicIds(course), ['t1', 't2']);

  const pathTopics = [
    {
      topic: { id: 't1', name: 'Windows' },
      completedUnits: 1,
      totalUnits: 2,
      units: [
        {
          id: 'u1',
          index: 1,
          state: 'completed',
          steps: [
            { state: 'completed' },
            { state: 'completed' },
            { state: 'completed' },
          ],
        },
        {
          id: 'u2',
          index: 2,
          state: 'active',
          steps: [
            { state: 'active' },
            { state: 'locked' },
          ],
        },
      ],
    },
    {
      topic: { id: 't2', name: 'Word' },
      completedUnits: 0,
      totalUnits: 1,
      units: [
        {
          id: 'u3',
          index: 1,
          state: 'locked',
          steps: [
            { state: 'completed' },
            { state: 'completed' },
            { state: 'locked' },
            { state: 'locked' },
            { state: 'locked' },
          ],
        },
      ],
    },
    {
      topic: { id: 't3', name: 'Excluded' },
      completedUnits: 2,
      totalUnits: 2,
      units: [
        { id: 'u9', index: 1, state: 'completed', steps: [{ state: 'completed' }] },
      ],
    },
  ];

  const progress = computeCourseProgress({ ...course, accessLevel: 'full' }, pathTopics);
  assert.equal(progress.doneSteps, 5);
  assert.equal(progress.totalSteps, 10);
  assert.equal(progress.progress, 50);
  assert.equal(progress.activeUnitIndex, 2);
  assert.equal(progress.currentStage, 'Chủ đề 2 · Đã hoàn thành 50%');
  assert.doesNotMatch(progress.currentStage, /Chặng/i);

  const fallbackProgress = computeCourseProgress(
    { topicIds: ['t1'], accessLevel: 'trial' },
    [
      {
        topic: { id: 't1' },
        completedUnits: 1,
        totalUnits: 4,
        units: [],
      },
    ],
  );
  assert.equal(fallbackProgress.doneUnits, 1);
  assert.equal(fallbackProgress.totalUnits, 4);
  assert.equal(fallbackProgress.progress, 25);

  const zeroTrial = computeCourseProgress(
    { topicIds: ['t1'], accessLevel: 'trial' },
    [{ topic: { id: 't1' }, completedUnits: 0, totalUnits: 2, units: [] }],
  );
  assert.equal(zeroTrial.currentStage, 'Chủ đề khởi động · Học thử 0%');
});

test('course scope includes only explicitly linked topics and flags courses without playable mappings', () => {
  const pathTopics = [
    { topic: { id: 't1', name: 'Tin học 1' } },
    { topic: { id: 't2', name: 'Tin học 2' } },
  ];

  assert.deepEqual(resolveCourseTopics({
    name: 'Tin học Excel',
    track: 'excel',
    dailyPracticeTopicIds: [],
  }, pathTopics), {
    topics: [],
    needsTopicMapping: true,
  });
  assert.deepEqual(resolveCourseTopics({
    dailyPracticeTopicIds: [{ _id: 't2' }],
  }, pathTopics), {
    topics: [pathTopics[1]],
    needsTopicMapping: false,
  });
  assert.deepEqual(resolveCourseTopics({
    dailyPracticeTopicIds: [{ _id: 'missing' }],
  }, pathTopics), {
    topics: [],
    needsTopicMapping: true,
  });
});

test('course topic scope uses only explicit links and flags missing playable mappings', () => {
  const pathTopics = [
    { topic: { id: 't1', name: 'Tin học 1' } },
    { topic: { id: 't2', name: 'Tin học 2' } },
  ];

  assert.deepEqual(resolveCourseTopics({
    name: 'Tin học Excel',
    track: 'excel',
    dailyPracticeTopicIds: [],
  }, pathTopics), {
    topics: [],
    needsTopicMapping: true,
  });
  assert.deepEqual(resolveCourseTopics({
    dailyPracticeTopicIds: [{ _id: 't2' }],
  }, pathTopics), {
    topics: [pathTopics[1]],
    needsTopicMapping: false,
  });
  assert.deepEqual(resolveCourseTopics({
    dailyPracticeTopicIds: [{ _id: 'missing' }],
  }, pathTopics), {
    topics: [],
    needsTopicMapping: true,
  });
});

test('Web ActiveCourseContext and Mobile HomeScreen share computeCourseProgress', () => {
  const webCtx = read('client/src/context/ActiveCourseContext.jsx');
  const mobileHome = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');

  assert.match(webCtx, /shared\/dailyPractice\/courseProgress\.mjs/);
  assert.match(webCtx, /computeCourseProgress\(/);
  assert.match(mobileHome, /shared\/dailyPractice\/courseProgress\.mjs/);
  assert.match(mobileHome, /computeCourseProgress\(/);
});

test('Mobile dailyPracticeApi matches Web constants, colors, cache TTL, endpoints, and XP display', () => {
  const apiSrc = read('thang-tin-hoc-mobile/src/services/dailyPracticeApi.ts');

  assert.match(apiSrc, /export const TEST_OUT_XP = 40;/);
  assert.match(apiSrc, /DP_CACHE_TTL_MS = 4 \* 1000/);
  assert.match(apiSrc, /studyXpGained\?: number/);
  assert.match(apiSrc, /opts\?: \{ force\?: boolean \}/);

  assert.match(apiSrc, /red:\s*\{[^}]*#F87171[^}]*#B91C1C/s);
  assert.match(apiSrc, /teal:\s*\{[^}]*#2DD4BF[^}]*#0F766E/s);

  assert.match(apiSrc, /\/path\/units\/\$\{encodeURIComponent\(unitId\)\}\/videos\/\$\{encodeURIComponent\(videoId\)\}\/checks\/\$\{encodeURIComponent\(cleanCheckId\)\}\/answer/);
  assert.match(apiSrc, /\/path\/units\/\$\{encodeURIComponent\(unitId\)\}\/videos\/\$\{encodeURIComponent\(videoId\)\}\/checks\/\$\{encodeURIComponent\(cleanCheckId\)\}\/hint/);
  assert.match(apiSrc, /\/path\/units\/\$\{encodeURIComponent\(unitId\)\}\/videos\/\$\{encodeURIComponent\(videoId\)\}\/checks\/\$\{encodeURIComponent\(cleanCheckId\)\}\/skip/);

  const finishStart = apiSrc.indexOf('export function practiceFinishXpDisplay');
  assert.ok(finishStart >= 0, 'practiceFinishXpDisplay must exist');
  const finishBody = apiSrc.slice(finishStart, finishStart + 900);
  assert.match(finishBody, /studyXpGained/);
});

test('Web and Mobile student views replace user-facing Chặng unit labels with Chủ đề and keep subject strip visible on phone', () => {
  const files = [
    'client/src/components/student/dailyPractice/PathUnitStageHeader.jsx',
    'client/src/components/student/StudentOverviewTab.jsx',
    'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx',
    'thang-tin-hoc-mobile/src/screens/HomeScreen.tsx',
    'thang-tin-hoc-mobile/src/components/dailyPractice/DailyPracticeHero.tsx',
    'thang-tin-hoc-mobile/src/components/DailyPracticeOverviewCard.tsx',
  ];

  const banned = [
    /CHẶNG \$\{unit\.index\}/,
    /Chặng \$\{unit\.index\}/,
    /Học thử Chặng 1/,
    /Mở khóa Chặng/,
  ];

  for (const rel of files) {
    const src = read(rel);
    for (const pattern of banned) {
      assert.doesNotMatch(src, pattern, `${rel} must not contain legacy label ${pattern}`);
    }
  }

  const mobileDp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.doesNotMatch(mobileDp, /isWide && unlockedPathTopics\.length > 1/);
  assert.doesNotMatch(mobileDp, /DP_TOPIC_COLORS\.emerald/);
});

test('pathTopicsAccordion helper classifies locked/completed topics and prevents early Finale Cup', () => {
  const lockedSet = new Set(['t2']);
  const t1 = {
    topic: { id: 't1', name: 'Topic 1' },
    completedUnits: 2,
    totalUnits: 2,
    units: [{ id: 'u1', index: 1, state: 'completed', steps: [{ state: 'completed' }], pathNodes: [] }],
  };
  const t2 = {
    topic: { id: 't2', name: 'Topic 2' },
    completedUnits: 0,
    totalUnits: 1,
    units: [
      {
        id: 'u2',
        index: 1,
        state: 'active',
        steps: [{ key: 'learn', state: 'active' }],
        pathNodes: [{ key: 'study', state: 'active', levels: [{ key: 'learn', state: 'active' }] }],
      },
    ],
  };

  assert.equal(isTopicLockedItem(t1, lockedSet), false);
  assert.equal(isTopicCompletedItem(t1, false), true);
  assert.equal(isTopicLockedItem(t2, lockedSet), true);
  assert.equal(isTopicCompletedItem(t2, true), false);
  assert.equal(isEntireCourseCompleted([t1, t2], lockedSet), false);
  assert.equal(isEntireCourseCompleted([t1], new Set()), true);

  const previewUnit = resolveDisplayUnitForTopic(t2.units[0], true);
  assert.equal(previewUnit.state, 'locked');
  assert.equal(previewUnit.requiresSubscription, true);
  assert.equal(previewUnit.steps[0].state, 'locked');
  assert.equal(previewUnit.pathNodes[0].state, 'locked');
  assert.equal(previewUnit.pathNodes[0].levels[0].state, 'locked');

  const hit = findUnitAndTopic([t1, t2], 'u2', lockedSet);
  assert.ok(hit);
  assert.equal(hit.topicLocked, true);
  assert.equal(hit.unit.state, 'locked');
  assert.equal(findUnitAndTopic([t1, t2], 'missing', lockedSet), null);

  const sequentialTopic = {
    topic: { id: 't3', name: 'Topic 3', requiresPreviousTopic: true, previousTopicName: 'Topic 2' },
    locked: true,
    units: [{ id: 'u3', state: 'locked', requiresPreviousTopic: true, requiresSubscription: false }],
  };
  const sequencePreview = findUnitAndTopic([sequentialTopic], 'u3', new Set());
  assert.equal(sequencePreview.unit.state, 'locked');
  assert.equal(sequencePreview.unit.requiresSubscription, false, 'topic sequence lock must not appear as a purchase lock');
});

test('Web PathView and Mobile DailyPracticeScreen render interactive next-topic lock accordion and hide dimmed trophy', () => {
  const webPath = read('client/src/components/student/dailyPractice/PathView.jsx');
  const webPage = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  const mobileDp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');

  for (const [label, src] of [['Web PathView', webPath], ['Mobile DailyPracticeScreen', mobileDp]]) {
    assert.match(src, /shared\/dailyPractice\/pathTopicsAccordion\.mjs/, `${label} must import pathTopicsAccordion.mjs`);
    assert.match(src, /Chủ đề tiếp theo · Đã khóa/, `${label} must label locked next topic divider`);
    assert.match(src, /Bấm để xem danh sách bài/, `${label} must hint tapping locked topic expands lessons`);
    assert.match(src, /allCourseDone/, `${label} must gate CourseFinaleCup behind allCourseDone`);
    assert.match(src, /findUnitAndTopic/, `${label} must resolve modals across expanded topics`);
  }

  assert.match(mobileDp, /topics=\{filteredPathTopics\}/);
  assert.match(mobileDp, /lockedTopicIds=\{lockedTrialTopicIds\}/);
  assert.doesNotMatch(mobileDp, /CourseFinaleCup\s+courseDone=\{!current\.next/);
  assert.match(webPage, /scopedPathWithLocks/);
  assert.match(webPage, /lockedTopicIds=\{freePortal \? lockedTrialTopicIds : null\}/);
});

test('Unit stage banner promotes lesson title to top row and drops redundant CHỦ ĐỀ eyebrow', () => {
  assert.equal(
    formatUnitBannerTitle({ index: 1, title: 'Bài 1. Phần cứng và phần mềm máy tính' }),
    'Bài 1. Phần cứng và phần mềm máy tính',
  );
  assert.equal(
    formatUnitBannerTitle({ index: 2, title: 'Làm quen Windows' }),
    'Bài 2. Làm quen Windows',
  );
  assert.equal(formatUnitBannerTitle({ index: 3, title: '' }), 'Bài 3');
  assert.equal(formatUnitBannerTitle({}), 'Bài học');

  const webHeader = read('client/src/components/student/dailyPractice/PathUnitStageHeader.jsx');
  const mobileDp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');

  assert.match(webHeader, /formatUnitBannerTitle\(unit\)/);
  assert.doesNotMatch(webHeader, /Chủ đề \$\{unit\.index\}/);
  assert.doesNotMatch(webHeader, /CHỦ ĐỀ \$\{unit\.index\}/);

  assert.match(mobileDp, /formatUnitBannerTitle\(unit\)/);
  assert.doesNotMatch(mobileDp, /`CHỦ ĐỀ \$\{unit\.index\}`/);
});

test('Hierarchy inversion: Topic uses hero banner (Hình 1) and Lesson uses light card (Hình 2) on Web and Mobile', () => {
  assert.equal(
    formatTopicBannerTitle({ topic: { name: 'Chủ đề 1. Máy tính và em' } }, 0),
    'Chủ đề 1. Máy tính và em',
  );
  assert.equal(
    formatTopicBannerTitle({ topic: { name: 'Máy tính và em' } }, 1),
    'Chủ đề 2. Máy tính và em',
  );
  assert.equal(formatTopicBannerTitle({}, 2), 'Chủ đề 3');

  const activeCard = resolveLessonCardPalette({}, { locked: false, done: false, activeAndStarted: true });
  const doneCard = resolveLessonCardPalette({}, { locked: false, done: true });
  const lockedSubCard = resolveLessonCardPalette({ requiresSubscription: true }, { locked: true });
  assert.equal(activeCard.isLightBg, true);
  assert.equal(activeCard.textColor, '#0F172A');
  assert.equal(activeCard.borderColor, '#7DD3FC');
  assert.equal(doneCard.isLightBg, true);
  assert.equal(doneCard.borderColor, '#86EFAC');
  assert.equal(lockedSubCard.isLightBg, true);
  assert.equal(lockedSubCard.borderColor, '#FDE68A');

  const webPath = read('client/src/components/student/dailyPractice/PathView.jsx');
  const webUnitHeader = read('client/src/components/student/dailyPractice/PathUnitStageHeader.jsx');
  const mobileDp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');

  assert.match(webPath, /formatTopicBannerTitle\(topicItem,\s*topicIdx\)/);
  assert.match(webPath, /resolveTopicThemesForList\(topics,\s*lockedTopicIds\)/);
  assert.match(webPath, /shell\.bg/);
  assert.match(webPath, /shell\.borderColor/);
  assert.match(webUnitHeader, /resolveLessonCardPalette\(unit,\s*\{\s*locked,\s*done,\s*activeAndStarted\s*\}\)/);

  assert.match(mobileDp, /formatTopicBannerTitle\(topicItem,\s*topicIdx\)/);
  assert.match(mobileDp, /resolveTopicThemesForList\(topics,\s*lockedTopicIds\)/);
  assert.match(mobileDp, /dewTopicGroupShell/);
  assert.match(mobileDp, /shell\.bg/);
  assert.match(mobileDp, /shell\.borderColor/);
  assert.match(mobileDp, /resolveLessonCardPalette\(unit,\s*\{\s*locked,\s*done,\s*activeAndStarted\s*\}\)/);
});

test('Per-topic distinct themes and pastel backdrop shells prevent adjacent collisions', () => {
  assert.equal(TOPIC_GROUP_THEMES.length, 8);
  const distinctKeys = new Set(TOPIC_GROUP_THEMES.map((t) => t.key));
  assert.equal(distinctKeys.size, 8);

  const coloredTopics = [
    { topic: { id: 't1', color: 'red' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
    { topic: { id: 't2', color: 'blue' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
    { topic: { id: 't3', color: 'teal' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
    { topic: { id: 't4', color: 'purple' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
    { topic: { id: 't5', color: 'amber' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
    { topic: { id: 't6', color: 'green' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
  ];
  const resolved = resolveTopicThemesForList(coloredTopics, new Set(['t6']));
  assert.deepEqual(resolved.map((t) => t.key), ['crimson', 'ocean', 'teal', 'indigo', 'amber', 'emerald']);
  assert.equal(resolved[5].shell.dashed, true);
  assert.equal(resolved[5].hero.baseHex, '#475569');
  assert.equal(resolved[0].shell.dashed, false);

  const sameDefaults = [
    { topic: { id: 'a', color: 'blue' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
    { topic: { id: 'b', color: 'blue' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
    { topic: { id: 'c', color: 'blue' }, totalUnits: 1, completedUnits: 0, units: [{ state: 'active' }] },
  ];
  const deduped = resolveTopicThemesForList(sameDefaults);
  assert.notEqual(deduped[0].key, deduped[1].key);
  assert.notEqual(deduped[1].key, deduped[2].key);

  const hexTopic = resolveTopicGroupTheme({ topic: { color: '#D96B55' } }, 0);
  assert.equal(hexTopic.key, 'crimson');
});

test('Unified Lesson Card joins header and droplet journey flush with refined divider line', () => {
  const webHeader = read('client/src/components/student/dailyPractice/PathUnitStageHeader.jsx');
  const webJourney = read('client/src/components/student/dailyPractice/DewdropHorizontalJourney.jsx');
  const webPath = read('client/src/components/student/dailyPractice/PathView.jsx');
  const mobileJourney = read('thang-tin-hoc-mobile/src/components/dailyPractice/DewdropHorizontalJourney.tsx');
  const mobileDp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');

  assert.match(webHeader, /attachedBottom = false/);
  assert.match(webJourney, /attachedTop = false/);
  assert.match(webPath, /attachedBottom=\{showJourney\}/);
  assert.match(webPath, /attachedTop/);
  assert.match(webPath, /data-lesson-divider="true"/);

  assert.match(mobileJourney, /attachedTop = false/);
  assert.match(mobileDp, /attachedBottom = false/);
  assert.match(mobileDp, /dewUnifiedLessonCard/);
  assert.match(mobileDp, /dewLessonDividerRow/);
  assert.match(mobileDp, /attachedBottom=\{attach\}/);
  assert.match(mobileDp, /attachedTop/);
});

test('PathView topicThemes useMemo stays before early loading returns on Web and Mobile', () => {
  const webPath = read('client/src/components/student/dailyPractice/PathView.jsx');
  const mobileDp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');

  const webMemoIdx = webPath.indexOf('const topicThemes = useMemo(() => resolveTopicThemesForList(topics, lockedTopicIds)');
  const webReturnIdx = webPath.indexOf('if (loading && !path)');
  assert.ok(webMemoIdx > 0 && webReturnIdx > webMemoIdx, 'Web topicThemes useMemo must run before early loading return');

  const mobileMemoIdx = mobileDp.indexOf('const topicThemes = useMemo(() => resolveTopicThemesForList(topics, lockedTopicIds)');
  const mobileReturnIdx = mobileDp.indexOf('if (loading && !topics.length) return <ActivityIndicator');
  assert.ok(mobileMemoIdx > 0 && mobileReturnIdx > mobileMemoIdx, 'Mobile topicThemes useMemo must run before early loading return');
});

test('getTopicLockReason separates subscription, sequential, and admin locks without false upgrade prompts', () => {
  const openTopic = { topic: { id: 't1', unlockMode: 'open' }, units: [{ id: 'u1', state: 'active' }] };
  const seqTopic = {
    topic: { id: 't2', unlockMode: 'sequential', requiresPreviousTopic: true, previousTopicName: 'Chủ đề 1' },
    locked: true,
    units: [{ id: 'u2', state: 'locked', requiresPreviousTopic: true, requiresSubscription: false }],
  };
  const adminTopic = {
    topic: { id: 't3', unlockMode: 'locked', adminLocked: true },
    locked: true,
    units: [{ id: 'u3', state: 'locked', adminLocked: true, requiresSubscription: false }],
  };
  const subTopic = {
    topic: { id: 't4', unlockMode: 'sequential', requiresSubscription: true },
    locked: true,
    units: [{ id: 'u4', state: 'locked', requiresSubscription: true }],
  };

  assert.equal(getTopicLockReason(openTopic), null);
  assert.equal(getTopicLockReason(seqTopic), 'sequential');
  assert.equal(getTopicLockReason(adminTopic), 'admin');
  assert.equal(getTopicLockReason(subTopic), 'subscription');
  assert.equal(getTopicLockReason(openTopic, new Set(['t1'])), 'subscription');
  assert.equal(getTopicLockReason(adminTopic, new Set(['t3'])), 'admin');

  const ownedSeqTopic = {
    topic: {
      id: 't5',
      unlockMode: 'sequential',
      requiresPreviousTopic: true,
      previousTopicName: 'Chủ đề 1',
      hasFullAccess: true,
      requiresSubscription: false,
    },
    locked: true,
    units: [{ id: 'u5', state: 'locked', requiresPreviousTopic: true, requiresSubscription: false }],
  };
  const ownedOpenTopic = {
    topic: {
      id: 't6',
      unlockMode: 'open',
      hasFullAccess: true,
      requiresSubscription: false,
    },
    locked: false,
    units: [{ id: 'u6', state: 'active', requiresSubscription: false }],
  };
  assert.equal(getTopicLockReason(ownedSeqTopic, new Set(['t5'])), 'sequential');
  assert.equal(getTopicLockReason(ownedOpenTopic, new Set(['t6'])), null);

  const webPage = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.match(webPage, /activeCourse\.status === 'trial'/);
  assert.doesNotMatch(webPage, /displayScopedPathTopics\.filter\(\(item\) => item\.locked\)/);

  const seqPreview = resolveDisplayUnitForTopic(seqTopic.units[0], 'sequential');
  assert.equal(seqPreview.requiresSubscription, false);
  assert.equal(seqPreview.requiresPreviousTopic, true);
  assert.equal(seqPreview.adminLocked, false);

  const adminPreview = resolveDisplayUnitForTopic(adminTopic.units[0], 'admin');
  assert.equal(adminPreview.requiresSubscription, false);
  assert.equal(adminPreview.adminLocked, true);

  const subPreview = resolveDisplayUnitForTopic(subTopic.units[0], 'subscription');
  assert.equal(subPreview.requiresSubscription, true);

  const webPath = read('client/src/components/student/dailyPractice/PathView.jsx');
  const mobileDp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  const adminTab = read('client/src/components/admin/tabs/AdminDailyPracticeTab.jsx');

  assert.match(webPath, /getTopicLockReason/);
  assert.match(mobileDp, /getTopicLockReason/);
  assert.match(adminTab, /dp-course-preview-topics/);
  assert.match(adminTab, /dp-topic-quick-unlock-mode/);
  assert.match(adminTab, /dailyPracticeApi\.admin\.updateUnit\(unit\.id, \{[\s\S]*?lockMode: nextMode[\s\S]*?\}\)/);
});

test('DailyPracticePage maps resolveCourseTopics return keys cleanly without leaving scopedPathTopics undefined', () => {
  const matched = resolveCourseTopics(
    { topicIds: ['t2'] },
    [{ topic: { id: 't1' } }, { topic: { id: 't2' } }],
  );
  assert.deepEqual(matched, { topics: [{ topic: { id: 't2' } }], needsTopicMapping: false });

  const missing = resolveCourseTopics({ topicIds: ['t9'] }, [{ topic: { id: 't1' } }]);
  assert.deepEqual(missing, { topics: [], needsTopicMapping: true });

  const webPage = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.doesNotMatch(webPage, /return resolveCourseTopics\(activeCourse, allTopics\)/);
  assert.match(webPage, /scopedPathTopics: Array\.isArray\(resolved\?\.topics\) \? resolved\.topics : \[\]/);
  assert.match(webPage, /needsCourseTopicMapping: Boolean\(resolved\?\.needsTopicMapping\)/);
});

test('resolveUpgradeCourse targets active trial course or unowned topic course and never returns an owned course', () => {
  const ownedClass4 = {
    _id: 'cls4',
    name: 'Tin học Lớp 4 - Kết nối tri thức',
    accessLevel: 'full',
    dailyPracticeTopicIds: [{ _id: 't1', name: 'Chủ đề 1' }],
  };
  const trialClass5NoTopics = {
    _id: 'cls5',
    name: 'Tin học Lớp 5 - Kết nối tri thức',
    accessLevel: 'preview',
    dailyPracticeTopicIds: [],
  };
  const trialClass5WithTopics = {
    _id: 'cls5',
    name: 'Tin học Lớp 5 - Kết nối tri thức',
    accessLevel: 'preview',
    dailyPracticeTopicIds: [{ _id: 't5a' }, { _id: 't5b' }],
  };
  const trialClass6 = {
    _id: 'cls6',
    name: 'Tin học Lớp 6 - Kết nối tri thức',
    accessLevel: 'preview',
    dailyPracticeTopicIds: [{ _id: 't6a' }],
  };

  assert.equal(
    resolveUpgradeCourse([ownedClass4, trialClass5NoTopics], { id: 'cls5', rawClass: trialClass5NoTopics }, 't1')?._id,
    'cls5',
    'active trial course with fallback topics must open checkout for itself, never the owned class',
  );
  assert.equal(
    resolveUpgradeCourse([ownedClass4, trialClass5WithTopics], { id: 'cls5', rawClass: trialClass5WithTopics }, 't5b')?._id,
    'cls5',
  );
  assert.equal(
    resolveUpgradeCourse([ownedClass4, trialClass5WithTopics, trialClass6], { id: 'cls4', rawClass: ownedClass4 }, 't5b')?._id,
    'cls5',
  );
  assert.equal(
    resolveUpgradeCourse([ownedClass4, trialClass5WithTopics], { id: 'cls4', rawClass: ownedClass4 }, 't1')?._id,
    'cls5',
    'must skip owned course matching clicked topic and pick an unowned course',
  );
  assert.equal(
    resolveUpgradeCourse([ownedClass4], { id: 'cls4', rawClass: ownedClass4 }, 't1'),
    null,
    'must never return an already-owned course when all visible classes are owned',
  );

  const webPath = read('client/src/components/student/dailyPractice/PathView.jsx');
  assert.match(webPath, /export \{ resolveUpgradeCourse \}/);
  assert.match(webPath, /onUpgrade=\{\(\) => \{\s*gameSounds\.tap\(\);\s*openUpgradeModal\(topicItem\.topic\?\.id\);/);
  assert.match(webPath, /openUpgradeModal\(topicItem\.topic\?\.id\);\s*\}\}\s*className="shrink-0 rounded-xl bg-amber-500/);
  assert.match(webPath, /course=\{lockedUpgradeCourse\}/);
  assert.match(webPath, /setLockedUpgradeCourse\(null\)/);

  const webPage = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.match(webPage, /course=\{lockedUpgradeCourse\}/);
  assert.match(webPage, /setLockedUpgradeCourse\(null\)/);

  const modalSrc = read('client/src/components/student/courses/CourseEnrollmentModal.jsx');
  assert.match(modalSrc, /if \(activatedHandledRef\.current\)/);
});
