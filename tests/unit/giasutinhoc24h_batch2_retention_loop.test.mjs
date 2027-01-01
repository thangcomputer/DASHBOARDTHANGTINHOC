import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  TRY_DEMO_QUESTIONS,
  evaluateTryDemoAnswer,
  summarizeTryDemoSession,
} from '../../shared/dailyPractice/tryDemoQuestions.mjs';
import {
  MICRO_GOAL_PRESETS,
  getMicroGoalPreset,
  normalizeMicroGoalMinutes,
} from '../../shared/dailyPractice/microGoalPresets.mjs';
import {
  WEEKLY_LEAGUE_TIERS,
  formatWeeklyLeagueCountdown,
  getLeagueZoneDividers,
  weeklyRankOf,
} from '../../shared/dailyPractice/weeklyLeague.mjs';
import { computeSmartStreakReminders } from '../../shared/dailyPractice/streakReminderPlan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Shared tryDemoQuestions evaluates 3 interactive Office questions and summarizes up to +15 XP', () => {
  assert.equal(TRY_DEMO_QUESTIONS.length, 3);

  const q1Ok = evaluateTryDemoAnswer('word_save', 0);
  assert.equal(q1Ok.found, true);
  assert.equal(q1Ok.correct, true);
  assert.equal(q1Ok.xpEarned, 5);

  const q2Bad = evaluateTryDemoAnswer('excel_sum', 0);
  assert.equal(q2Bad.found, true);
  assert.equal(q2Bad.correct, false);
  assert.equal(q2Bad.xpEarned, 0);

  const perfect = summarizeTryDemoSession([
    evaluateTryDemoAnswer('word_save', 0),
    evaluateTryDemoAnswer('excel_sum', 1),
    evaluateTryDemoAnswer('ppt_start', 2),
  ]);
  assert.equal(perfect.correctCount, 3);
  assert.equal(perfect.earnedXp, 15);
  assert.match(perfect.badgeLabel, /3\/3/);

  const minStarter = summarizeTryDemoSession([
    evaluateTryDemoAnswer('word_save', 3),
    evaluateTryDemoAnswer('excel_sum', 0),
    evaluateTryDemoAnswer('ppt_start', 0),
  ]);
  assert.equal(minStarter.correctCount, 0);
  assert.equal(minStarter.earnedXp, 5);
});

test('Shared microGoalPresets normalizes 5/10/15/20 min/day and weeklyLeague computes dividers & VN countdown', () => {
  assert.deepEqual(MICRO_GOAL_PRESETS.map((p) => p.minutes), [5, 10, 15, 20]);
  assert.equal(normalizeMicroGoalMinutes(5), 5);
  assert.equal(normalizeMicroGoalMinutes('20'), 20);
  assert.equal(normalizeMicroGoalMinutes(99), 10);
  assert.equal(getMicroGoalPreset(15).xpTarget, 50);

  assert.equal(WEEKLY_LEAGUE_TIERS.length, 5);
  assert.deepEqual(getLeagueZoneDividers(2), { promoteCount: 0, promoteAfterIndex: -1, demoteBeforeIndex: -1 });
  assert.deepEqual(getLeagueZoneDividers(5), { promoteCount: 2, promoteAfterIndex: 1, demoteBeforeIndex: -1 });
  assert.deepEqual(getLeagueZoneDividers(8), { promoteCount: 3, promoteAfterIndex: 2, demoteBeforeIndex: 6 });
  assert.deepEqual(getLeagueZoneDividers(12), { promoteCount: 5, promoteAfterIndex: 4, demoteBeforeIndex: 9 });

  // Sunday 20:00 VN = Sunday 13:00 UTC (2026-12-06T13:00:00Z -> ~4 hours before 23:59:59 VN)
  const sundayEveningCountdown = formatWeeklyLeagueCountdown(Date.parse('2026-12-06T13:00:00Z'));
  assert.equal(sundayEveningCountdown.daysLeft, 0);
  assert.equal(sundayEveningCountdown.hoursLeft, 4);
  assert.equal(sundayEveningCountdown.urgent, true);
  assert.match(sundayEveningCountdown.label, /Còn 4 giờ/);
});

test('Shared streakReminderPlan skips when playedToday=true and schedules 20:00 & 22:00 VN slots otherwise', () => {
  const afternoonUtc = Date.parse('2026-12-09T09:00:00Z'); // 16:00 VN
  const skipped = computeSmartStreakReminders({ playedToday: true, streak: 5, nowMs: afternoonUtc });
  assert.equal(skipped.shouldSchedule, false);
  assert.equal(skipped.reminders.length, 0);

  const active = computeSmartStreakReminders({
    playedToday: false,
    streak: 4,
    iceShields: 2,
    nowMs: afternoonUtc,
  });
  assert.equal(active.shouldSchedule, true);
  assert.equal(active.reminders.length, 2);
  assert.equal(active.reminders[0].slotId, 'evening_20');
  assert.equal(active.reminders[1].slotId, 'last_call_22');
  assert.match(active.reminders[1].body, /Khiên Băng/);
});

test('Nhắc học hẹn trước nhiều ngày: bỏ ngày đã học, mỗi ngày sau một lần 20:00, không hứa giữ chuỗi đã đứt', () => {
  const nowMs = Date.parse('2026-12-31T09:00:00Z'); // 16:00 VN
  const hour = (r) => new Date(nowMs + r.secondsDelay * 1000).toISOString();

  const played = computeSmartStreakReminders({ playedToday: true, streak: 5, nowMs, daysAhead: 3 }).reminders;
  assert.deepEqual(played.map(hour), ['2027-01-01T13:00:00.000Z', '2027-01-02T13:00:00.000Z', '2027-01-03T13:00:00.000Z']);
  assert.match(played[0].title, /5 ngày/);
  assert.doesNotMatch(played[1].title, /5 ngày/);

  const missed = computeSmartStreakReminders({ playedToday: false, streak: 5, nowMs, daysAhead: 1 }).reminders;
  assert.deepEqual(missed.map((r) => [r.dayOffset, r.hour]), [[0, 20], [0, 22], [1, 20]]);
  assert.doesNotMatch(missed[2].title, /5 ngày/);

  const center = computeSmartStreakReminders({ playedToday: true, streak: 5, nowMs, daysAhead: 2, brandName: 'Thắng Tin Học' }).reminders;
  assert.ok(center.every((r) => r.title.includes('Thắng Tin Học') && !/GiaSuTinHoc24h/.test(r.title + r.body)));

  assert.deepEqual(weeklyRankOf({ me: { rank: 2 }, participants: 9 }), { rank: 2, total: 9 });
  assert.equal(weeklyRankOf({ me: { rank: null }, participants: 9 }), null);
});

test('Đợt 2 Web & Mobile Wiring: 30s Demo, Micro-Goal, Weekly League + Quests in Practice, Smart Push, Social High-Five & Mascot Profile Badge', () => {
  // 1. Pre-signup 30s quiz + Micro-Goal
  const freePortal = read('client/src/components/FreePortalPage.jsx');
  assert.match(freePortal, /(?:Try30s|MiniQuiz|30s)/);
  assert.match(freePortal, /Thử ngay 3 câu cực dễ \(30s\)/);

  const mobileLogin = read('thang-tin-hoc-mobile/src/screens/LoginScreen.tsx');
  assert.doesNotMatch(mobileLogin, /Thử ngay 3 câu cực dễ \(30s\)/);
  assert.doesNotMatch(mobileLogin, /Chat Zalo/);

  // 2. Daily Practice rail surfaces Quests, Micro-Goal, Leaderboard & preserves safe mascot welcome
  const webPractice = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.match(webPractice, /<DewMicroGoalCard/);
  assert.match(webPractice, /<DuoDailyQuestsCard/);
  assert.doesNotMatch(webPractice, /<LearningLeaderboardCard/);
  assert.match(webPractice, /<DewStreakReminderCard stats=\{stats\} compact/);

  const mobPractice = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.match(mobPractice, /<DewMicroGoalCard/);
  assert.match(mobPractice, /<DuoDailyQuestsCard/);
  assert.doesNotMatch(mobPractice, /<LearningLeaderboardCard/);
  assert.match(mobPractice, /label="Học tiếp"[\s\S]*?<PathView[\s\S]*?<SpacedReviewRow/);
  assert.match(mobPractice, /syncSmartStreakReminders/);

  // 3. Leaderboard preserves overview_redesign constraint while adding Weekly League zones & countdown
  const webLb = read('client/src/components/student/LearningLeaderboardCard.jsx');
  assert.doesNotMatch(webLb, /openLearningGoal/);
  assert.match(webLb, /Vùng thăng hạng/);
  assert.match(webLb, /formatWeeklyLeagueCountdown/);

  const mobLb = read('thang-tin-hoc-mobile/src/components/LearningLeaderboardCard.tsx');
  assert.match(mobLb, /Vùng thăng hạng/);
  assert.match(mobLb, /formatWeeklyLeagueCountdown/);

  // 4. Smart push reminders on Mobile
  const mobPush = read('thang-tin-hoc-mobile/src/services/mobilePushNotifications.ts');
  assert.match(mobPush, /export async function syncSmartStreakReminders/);
  assert.match(mobPush, /enableSmartStreakRemindersWithPermission/);
  assert.match(mobPush, /disableSmartStreakReminders/);

  // 5. Social Honor enabled for GiaSuTinHoc24h + High-Five CTA
  const webHonor = read('client/src/components/student/StreakHonorToast.jsx');
  assert.doesNotMatch(webHonor, /accountType === 'dewskill'/);
  assert.match(webHonor, /Chúc mừng/);

  const mobHonor = read('thang-tin-hoc-mobile/src/components/StreakHonorPopup.tsx');
  assert.doesNotMatch(mobHonor, /!isFreePortalMenu\(user\)/);
  assert.match(mobHonor, /Chúc mừng/);

  // 6. Profile Companion Showcase while keeping blankPlaceholder invariant intact
  const webProfile = read('client/src/components/student/StudentProfileTab.jsx');
  assert.match(webProfile, /blankPlaceholder/);
  assert.match(webProfile, /data-dewskill-profile-companion="true"/);

  const mobProfile = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.match(mobProfile, /blankPlaceholder/);
  assert.match(mobProfile, /Bạn đồng hành/);
});
