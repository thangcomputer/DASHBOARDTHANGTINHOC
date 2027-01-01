import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  GENERIC_CORRECT_LINE, buildCenterLessonSummary, enteredExplanation, resumeDelayMs,
} from '../../shared/dailyPractice/centerLessonFinish.mjs';
import { resolvePracticeFinishState } from '../../shared/dailyPractice/finishResultState.mjs';

const rules = createRequire(import.meta.url)('../../services/lessonPracticeRules.js');
const mcq = {
  _id: 'q1',
  type: 'mcq',
  prompt: 'In đậm?',
  options: [{ id: 'a', text: 'Ctrl + B' }, { id: 'b', text: 'Ctrl + I' }],
  correctOptionId: 'a',
  explanation: 'B là Bold.',
};

test('câu khen chung ở máy chủ và ở giao diện là một', () => {
  assert.equal(rules.GENERIC_CORRECT_LINE, GENERIC_CORRECT_LINE);
});

test('trả lời đúng thì hiện lời giải thích đã nhập, kể cả câu đã lưu câu khen chung', () => {
  const view = rules.withConfirmedAnswer(mcq, { correct: true, explanation: GENERIC_CORRECT_LINE });
  assert.equal(view.explanation, 'B là Bold.');
});

test('câu chưa nhập giải thích vẫn hiện câu khen chung; lời AI chấm tự luận giữ nguyên', () => {
  assert.equal(rules.withConfirmedAnswer({ ...mcq, explanation: '  ' }, { correct: true, explanation: GENERIC_CORRECT_LINE }).explanation, GENERIC_CORRECT_LINE);
  assert.equal(rules.withConfirmedAnswer({ ...mcq, type: 'written' }, { correct: true, explanation: 'Bạn nêu đủ ý.' }).explanation, 'Bạn nêu đủ ý.');
});

test('chưa trả lời đúng thì không gửi đáp án hay lời giải thích', () => {
  const view = rules.publicItem(mcq);
  assert.equal('explanation' in view, false);
  assert.equal('correctOptionId' in view, false);
});

test('có lời giải thích thì chờ đủ để đọc, không có thì giữ nhịp cũ', () => {
  assert.equal(resumeDelayMs(GENERIC_CORRECT_LINE, 550), 550);
  assert.equal(resumeDelayMs('', 1050), 1050);
  assert.equal(resumeDelayMs('Ngắn', 550), 2500);
  assert.equal(resumeDelayMs('x'.repeat(1000), 550), 8000);
  assert.equal(enteredExplanation(' Vì B là Bold. '), 'Vì B là Bold.');
});

test('tổng kết: đúng hết từ đầu là hoàn hảo, từng sai thì không', () => {
  const items = [{ ...mcq, id: 'q1' }, { ...mcq, id: 'q2' }, { ...mcq, id: 'q3' }];
  const perfect = buildCenterLessonSummary({ items, xp: 15, bonusXp: 20 });
  assert.equal(resolvePracticeFinishState(perfect).isPerfect, true);
  assert.equal(perfect.studyXpGained + perfect.completionBonusXp, 35);
  const retried = buildCenterLessonSummary({ items, wrongItemIds: new Set(['q2']) });
  const state = resolvePracticeFinishState(retried);
  assert.equal(retried.correctCount, 2);
  assert.equal(state.passed, true);
  assert.equal(state.isPerfect, false);
  assert.deepEqual(retried.review.map((row) => row.id), ['q2']);
  assert.equal(retried.reviewAll[0].correctAnswer.text, 'Ctrl + B');
});

test('tổng kết: có câu sai không bị coi là lượt ôn tập "Không tính XP"', () => {
  const items = [{ id: 'a', prompt: 'A' }, { id: 'b', prompt: 'B' }];
  const earned = buildCenterLessonSummary({ id: 'u', items, wrongItemIds: ['a'], xp: 10, bonusXp: 20 });
  assert.equal(earned.review.length, 1);
  assert.equal(resolvePracticeFinishState(earned).isReview, false);
  assert.equal(resolvePracticeFinishState(buildCenterLessonSummary({ id: 'u', items, review: true })).isReview, true);
});
