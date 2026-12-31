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

test('evaluateComboStep: tăng +1 khi đúng, reset về 0 khi sai, mốc x3 và x5 không báo XP vì máy chủ không cộng', () => {
  assert.equal(COMBO_BONUS_XP, 0);
  assert.match(fs.readFileSync(new URL('../../thang-tin-hoc-mobile/src/utils/dewCelebrationQueue.ts', import.meta.url), 'utf8'), /COMBO_BONUS_XP = 0;/);
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 0, isCorrect: true, isGiaSuTinHoc24h: true }),
    { nextCombo: 1, isMilestone: false, bonusXp: 0, shouldShowBadge: false },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 2, isCorrect: true, isGiaSuTinHoc24h: true }),
    { nextCombo: 3, isMilestone: true, bonusXp: 0, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 3, isCorrect: true, isGiaSuTinHoc24h: true }),
    { nextCombo: 4, isMilestone: false, bonusXp: 0, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 4, isCorrect: true, isGiaSuTinHoc24h: true }),
    { nextCombo: 5, isMilestone: true, bonusXp: 0, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 2, isCorrect: true, isGiaSuTinHoc24h: true, xpDisabled: true }),
    { nextCombo: 3, isMilestone: true, bonusXp: 0, shouldShowBadge: true },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 2, isCorrect: true, isGiaSuTinHoc24h: false }),
    { nextCombo: 3, isMilestone: true, bonusXp: 0, shouldShowBadge: false },
  );
  assert.deepEqual(
    evaluateComboStep({ prevCombo: 5, isCorrect: false, isGiaSuTinHoc24h: true }),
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

test('resolvePracticeMascotMood: reading, cheering, focused, sad trên GiaSuTinHoc24h và giữ legacy cho tài khoản Trung tâm', () => {
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true }), 'reading');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true, difficulty: 'hard' }), 'focused');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true, step: 'challenge' }), 'focused');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true, testOut: true }), 'focused');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true, difficulty: 'hard', correctCombo: 3 }), 'cheering');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true, result: { correct: true } }), 'cheering');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true, result: { correct: false } }), 'incorrect');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: true, quitOpen: true, result: { correct: true } }), 'sad');

  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: false, difficulty: 'hard' }), 'learning');
  assert.equal(resolvePracticeMascotMood({ isGiaSuTinHoc24h: false, result: { correct: true } }), 'correct');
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
  assert.equal(unlockQueue[0].payload.currentStageTitle, 'Chủ đề 1');
  assert.equal(unlockQueue[0].payload.nextStageTitle, 'Chủ đề 2');
  assert.equal(unlockQueue[0].payload.badgeTitle, 'Chiến binh Windows');
  assert.equal(unlockQueue[0].payload.xpReward, 60);
  assert.equal(unlockQueue[0].payload.showInlineStreak, true);
});

test('Gamification GiaSuTinHoc24h: kiểm tra cô lập [data-theme="giasutinhoc24h"] / isGiaSuTinHoc24hAccount và âm thanh + modal', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const comboBadge = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/ComboBadge.jsx'), 'utf8');
  const streakModal = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/StreakCelebrationModal.jsx'), 'utf8');
  const unlockModal = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/StageUnlockBadgeModal.jsx'), 'utf8');
  const finishOverlay = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/PracticeFinishOverlay.jsx'), 'utf8');
  const topBar = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/PracticeTopBar.jsx'), 'utf8');
  const exitModal = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/ExitPracticeWarningModal.jsx'), 'utf8');
  const dailyPracticePage = fs.readFileSync(path.join(root, 'client/src/components/student/dailyPractice/DailyPracticePage.jsx'), 'utf8');

  assert.ok(comboBadge.includes('isGiaSuTinHoc24hAccount()'));
  assert.ok(comboBadge.includes('Combo ×{combo} · Chuỗi đúng liên tiếp!'));
  assert.ok(streakModal.includes('Giữ vững chuỗi ngày!'));
  assert.ok(streakModal.includes('Tiếp tục chinh phục'));
  assert.ok(streakModal.includes('dewSound.complete()'));
  assert.ok(unlockModal.includes('ShareAchievementModal'));
  assert.ok(unlockModal.includes('Vào Chủ đề mới'));
  assert.ok(unlockModal.includes('Chia sẻ thành tích'));
  assert.ok(unlockModal.includes('dewSound.complete()'));
  assert.ok(finishOverlay.includes('isGiaSuTinHoc24hAccount()') && finishOverlay.includes('<Celebration'));
  assert.ok(topBar.includes('getRemainingQuestionsMessage'));
  assert.ok(exitModal.includes('mood="sad"'));
  assert.ok(dailyPracticePage.includes('celebrationQueue') && dailyPracticePage.includes('buildDewCelebrationQueue'));
  assert.ok(dailyPracticePage.includes('dewSound.correct()'));
});
