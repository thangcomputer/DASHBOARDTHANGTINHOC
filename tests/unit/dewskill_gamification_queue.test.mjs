import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  COMBO_BONUS_XP,
  STREAK_SHOWN_DATE_KEY,
  buildDewCelebrationQueue,
  buildStreakWeekDays,
  canShowStreakCelebrationToday,
  evaluateComboStep,
  getRemainingQuestionsMessage,
  isStageUnlockPassed,
  markStreakCelebrationShownToday,
  resolvePracticeMascotMood,
  resolveStageBadgeTitle,
} from '../../client/src/utils/dewCelebrationQueue.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, val) {
      map.set(key, String(val));
    },
  };
}

test('evaluateComboStep: tăng +1 khi đúng, reset về 0 khi sai, cộng +5 XP tại mốc x3 và x5 trên DewSkill', () => {
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 0, isCorrect: true, isDewSkill: true }),
    { nextCombo: 1, isMilestone: false, bonusXp: 0, shouldShowBadge: false },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 2, isCorrect: true, isDewSkill: true }),
    { nextCombo: 3, isMilestone: true, bonusXp: COMBO_BONUS_XP, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 3, isCorrect: true, isDewSkill: true }),
    { nextCombo: 4, isMilestone: false, bonusXp: 0, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 4, isCorrect: true, isDewSkill: true }),
    { nextCombo: 5, isMilestone: true, bonusXp: COMBO_BONUS_XP, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 2, isCorrect: true, isDewSkill: true, xpDisabled: true }),
    { nextCombo: 3, isMilestone: true, bonusXp: 0, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 2, isCorrect: true, isDewSkill: false }),
    { nextCombo: 3, isMilestone: true, bonusXp: 0, shouldShowBadge: false },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 5, isCorrect: false, isDewSkill: true }),
    { nextCombo: 0, isMilestone: false, bonusXp: 0, shouldShowBadge: false },
  );
});

test('getRemainingQuestionsMessage: chỉ hiển thị khi còn 1 hoặc 2 câu', () => {
  assert.equal(getRemainingQuestionsMessage(2), 'Chỉ còn 2 câu nữa là hoàn thành lượt học!');
  assert.equal(getRemainingQuestionsMessage(1), 'Chỉ còn 1 câu nữa là hoàn thành lượt học!');
  assert.equal(getRemainingQuestionsMessage(0), '');
  assert.equal(getRemainingQuestionsMessage(3), '');
  assert.equal(getRemainingQuestionsMessage(10), '');
});

test('resolvePracticeMascotMood: reading, cheering, focused, sad trên DewSkill và giữ legacy cho tài khoản Trung tâm', () => {
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true }), 'reading');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true, difficulty: 'hard' }), 'focused');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true, step: 'challenge' }), 'focused');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true, testOut: true }), 'focused');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true, difficulty: 'hard', correctCombo: 3 }), 'cheering');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true, result: { correct: true } }), 'cheering');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true, result: { correct: false } }), 'incorrect');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: true, quitOpen: true, result: { correct: true } }), 'sad');

  assert.equal(resolvePracticeMascotMood({ isDewSkill: false, difficulty: 'hard' }), 'learning');
  assert.equal(resolvePracticeMascotMood({ isDewSkill: false, result: { correct: true } }), 'correct');
});

test('canShowStreakCelebrationToday & markStreakCelebrationShownToday: chống spam tối đa 1 lần/ngày', () => {
  const storage = createMemoryStorage();
  assert.equal(canShowStreakCelebrationToday('2026-11-29', storage), true);
  assert.equal(markStreakCelebrationShownToday('2026-11-29', storage), true);
  assert.equal(storage.getItem(STREAK_SHOWN_DATE_KEY), '2026-11-29');
  assert.equal(canShowStreakCelebrationToday('2026-11-29', storage), false);
  assert.equal(canShowStreakCelebrationToday('2026-11-30', storage), true);
});

test('buildStreakWeekDays: luôn trả đủ 7 ngày T2 -> CN và đánh dấu ngày đạt chuỗi', () => {
  const days = buildStreakWeekDays({ streakDays: 2, todayKey: '2026-11-28' }); // Thứ 7
  assert.equal(days.length, 7);
  assert.deepEqual(days.map((d) => d.label), ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
  assert.deepEqual(
    days.map((d) => d.achieved),
    [false, false, false, false, true, true, false],
  );
});

test('resolveStageBadgeTitle & isStageUnlockPassed: đặt danh hiệu đúng chủ đề và chỉ mở khóa khi đạt passPercent', () => {
  assert.equal(resolveStageBadgeTitle({ topicName: 'Windows cơ bản' }), 'Chiến binh Windows');
  assert.equal(resolveStageBadgeTitle({ topicName: 'Soạn thảo Word nâng cao' }), 'Bậc thầy Word');
  assert.equal(resolveStageBadgeTitle({ topicName: 'Bảng tính Excel 365' }), 'Cao thủ Excel');
  assert.equal(resolveStageBadgeTitle({ topicName: 'Kỹ năng số' }), 'Chiến binh Kỹ năng số');

  assert.equal(isStageUnlockPassed({ path: { passed: true, scorePercent: 80, passPercent: 80, unlockedUnit: { id: 'u2', index: 2 } } }), true);
  assert.equal(isStageUnlockPassed({ path: { passed: true, scorePercent: 70, passPercent: 80, unlockedUnit: { id: 'u2', index: 2 } } }), false);
  assert.equal(isStageUnlockPassed({ path: { passed: false, scorePercent: 50, passPercent: 80, testOut: true } }), false);
  assert.equal(isStageUnlockPassed({ path: { passed: true, scorePercent: 90, passPercent: 80 } }), false);
});

test('buildDewCelebrationQueue: bài thường đầu ngày enqueue completion -> streak; lần 2 chỉ completion; vượt chặng gộp thành stage_unlock duy nhất', () => {
  const storageFirst = createMemoryStorage();
  const normalSummary = {
    firstToday: true,
    streakIncreased: true,
    stats: { streak: 2 },
    xp: 25,
    path: { unitId: 'u1', unitTitle: 'Làm quen Windows', passed: true, scorePercent: 90, passPercent: 80 },
  };
  const queueFirst = buildDewCelebrationQueue(normalSummary, { todayKey: '2026-11-29', storage: storageFirst });
  assert.deepEqual(queueFirst.map((i) => i.type), ['completion', 'streak']);
  assert.equal(queueFirst[1].payload.streakDays, 2);
  assert.equal(queueFirst[1].payload.week.length, 7);

  const storageSecond = createMemoryStorage({ [STREAK_SHOWN_DATE_KEY]: '2026-11-29' });
  const queueSecond = buildDewCelebrationQueue(normalSummary, { todayKey: '2026-11-29', storage: storageSecond });
  assert.deepEqual(queueSecond.map((i) => i.type), ['completion']);

  const unlockSummary = {
    firstToday: true,
    streakIncreased: true,
    stats: { streak: 3 },
    studyXpGained: 60,
    path: {
      unitId: 'u1',
      unitTitle: 'Làm quen Windows',
      testOut: true,
      passed: true,
      scorePercent: 90,
      passPercent: 80,
      unitCompleted: true,
      unlockedUnit: { id: 'u2', index: 2, title: 'Chặng 2' },
    },
  };
  const path = {
    topics: [{ topic: { id: 't1', name: 'Windows cơ bản' }, units: [{ id: 'u1', index: 1, title: 'Làm quen Windows' }] }],
  };
  const unlockQueue = buildDewCelebrationQueue(unlockSummary, { path, todayKey: '2026-11-29', storage: storageFirst });
  assert.equal(unlockQueue.length, 1);
  assert.equal(unlockQueue[0].type, 'stage_unlock');
  assert.equal(unlockQueue[0].payload.currentStageTitle, 'Chặng 1');
  assert.equal(unlockQueue[0].payload.nextStageTitle, 'Chặng 2');
  assert.equal(unlockQueue[0].payload.badgeTitle, 'Chiến binh Windows');
  assert.equal(unlockQueue[0].payload.xpReward, 60);
  assert.equal(unlockQueue[0].payload.showInlineStreak, true);
});

test('Gamification DewSkill: kiểm tra cô lập [data-theme="dewskill"] / isDewSkillAccount và âm thanh + modal', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const comboBadge = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/ComboBadge.jsx'), 'utf8');
  const streakModal = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/StreakCelebrationModal.jsx'), 'utf8');
  const unlockModal = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/StageUnlockBadgeModal.jsx'), 'utf8');
  const finishOverlay = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/PracticeFinishOverlay.jsx'), 'utf8');
  const topBar = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/PracticeTopBar.jsx'), 'utf8');
  const exitModal = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/ExitPracticeWarningModal.jsx'), 'utf8');
  const dailyPracticePage = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/DailyPracticePage.jsx'), 'utf8');

  assert.ok(comboBadge.includes('isDewSkillAccount()'));
  assert.ok(comboBadge.includes('Combo ×{combo} · Chuỗi đúng liên tiếp!'));
  assert.ok(streakModal.includes('Giữ vững chuỗi ngày!'));
  assert.ok(streakModal.includes('Tiếp tục chinh phục →'));
  assert.ok(streakModal.includes('dewSound.complete()'));
  assert.ok(unlockModal.includes('ShareAchievementModal'));
  assert.ok(unlockModal.includes('Vào Chặng mới →'));
  assert.ok(unlockModal.includes('Chia sẻ thành tích'));
  assert.ok(unlockModal.includes('dewSound.complete()'));
  assert.ok(finishOverlay.includes('isDewSkillAccount()') && finishOverlay.includes('<Celebration'));
  assert.ok(topBar.includes('getRemainingQuestionsMessage'));
  assert.ok(exitModal.includes('mood="sad"'));
  assert.ok(dailyPracticePage.includes('celebrationQueue') && dailyPracticePage.includes('buildDewCelebrationQueue'));
  assert.ok(dailyPracticePage.includes('dewSound.correct()'));
});
