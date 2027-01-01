import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { summarizeDailyQuests } from '../../shared/dailyPractice/dailyQuestSummary.mjs';
import { ROAD_NODE_SIZE, ROAD_WIDTH, roadNodeLeft, roadSegments } from '../../shared/dailyPractice/windingRoad.mjs';
import { isMilestoneSnoozed, snoozeMilestone, MILESTONE_SNOOZE_DAYS } from '../../client/src/utils/milestoneSnooze.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('tóm tắt nhiệm vụ ngày: đếm đúng việc xong và thưởng chưa nhận', () => {
  assert.deepEqual(summarizeDailyQuests(), { done: 0, total: 3, claimable: 0 });
  const full = summarizeDailyQuests({ answers: 10, videos: 1, xp: 50, claimedIds: [] });
  assert.equal(full.done, 3);
  assert.equal(full.claimable, 3);
  assert.equal(summarizeDailyQuests({ answers: 9, videos: 0, xp: 49 }).done, 0);
});

test('đường lộ trình: vòng luôn nằm trong khung, đầu và cuối không vẽ thừa', () => {
  for (let i = 0; i < 9; i += 1) assert.ok(roadNodeLeft(i) >= 0 && roadNodeLeft(i) + ROAD_NODE_SIZE <= ROAD_WIDTH);
  assert.ok(!roadSegments(0, 3).top && roadSegments(0, 3).bottom);
  assert.ok(roadSegments(2, 3).top && !roadSegments(2, 3).bottom);
});

test('Để sau: ẩn đúng thời hạn, theo từng học viên và từng mốc', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const now = 1_000_000;
  snoozeMilestone('a', 'lesson_1', now, storage);
  assert.equal(isMilestoneSnoozed('a', 'lesson_1', now + 1, storage), true);
  assert.equal(isMilestoneSnoozed('b', 'lesson_1', now + 1, storage), false);
  assert.equal(isMilestoneSnoozed('a', 'course_end', now + 1, storage), false);
  assert.equal(isMilestoneSnoozed('a', 'lesson_1', now + MILESTONE_SNOOZE_DAYS * 86_400_000, storage), false);
  const broken = { getItem() { throw new Error('chặn'); }, setItem() { throw new Error('chặn'); } };
  assert.doesNotThrow(() => snoozeMilestone('a', 'x', now, broken));
  assert.equal(isMilestoneSnoozed('a', 'x', now, broken), false);
});

test('Học tiếp vào thẳng câu hỏi; tin nhắn và đánh giá không chặn màn hình học viên', () => {
  assert.match(read('client/src/components/student/StudentOverviewTab.jsx'), /daily-practice\?practice=next/);
  assert.match(read('client/src/components/student/dailyPractice/DailyPracticePage.jsx'), /searchParams\.get\('practice'\) === 'next'/);
  assert.match(read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx'), /practice: 'next'/);
  assert.match(read('client/src/components/LoginInboxAlertPopup.jsx'), /showMsg = role !== 'student'/);
  const dash = read('client/src/components/StudentDashboard.jsx');
  assert.match(dash, /<MilestoneRatingCard/);
  assert.doesNotMatch(dash, /setTimeout\(\(\) => setActiveMilestone/);
});

test('Tên lửa nước Học tiếp: không có hiệu ứng thì vẫn vào bài đúng một lần; app và web cùng nhịp', async () => {
  const { launchDropletRocket } = await import('../../client/src/utils/dropletRocket.js');
  let opened = 0;
  launchDropletRocket(null, () => { opened += 1; });
  assert.equal(opened, 1);

  const web = read('client/src/utils/dropletRocket.js');
  const app = read('thang-tin-hoc-mobile/src/components/DropletRocketHost.tsx');
  for (const name of ['LAUNCH_MS', 'TOTAL_MS']) {
    const ms = new RegExp(`const ${name} = (\\d+)`);
    assert.equal(web.match(ms)[1], app.match(ms)[1]);
  }
  for (const source of [web, app]) assert.match(source, /prefersReducedMotion\(\)\) \{\s*onLaunch/);
  for (const file of [
    'client/src/components/student/StudentOverviewTab.jsx',
    'client/src/components/student/dailyPractice/DailyPracticePage.jsx',
    'thang-tin-hoc-mobile/src/components/home/ContinueCard.tsx',
    'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx',
  ]) assert.match(read(file), /launchDropletRocket\(/);
});
