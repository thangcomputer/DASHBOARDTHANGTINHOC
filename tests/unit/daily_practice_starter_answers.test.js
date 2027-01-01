const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../../services/dailyPracticeRules');
const { STARTER_TOPICS } = require('../../services/dailyPracticeStarter');

test('spreadCorrectOption giữ nguyên nội dung đáp án đúng khi đổi vị trí', () => {
  const q = { options: ['đúng', 'b', 'c', 'd'], correctIndex: 0 };
  for (let i = 0; i < 9; i += 1) {
    const out = rules.spreadCorrectOption(q, i);
    assert.equal(out.options[out.correctIndex], 'đúng');
    assert.deepEqual([...out.options].sort(), [...q.options].sort());
    assert.equal(out.correctIndex, i % 4);
  }
  assert.deepEqual(q.options, ['đúng', 'b', 'c', 'd']);
});

test('bộ câu mẫu không để đáp án đúng luôn ở ô A', () => {
  for (const topic of STARTER_TOPICS) {
    const positions = topic.questions
      .map((q, index) => (q.type === 'mcq' ? rules.spreadCorrectOption(q, index).correctIndex : null))
      .filter((value) => value !== null);
    if (positions.length > 1) assert.ok(new Set(positions).size > 1, topic.name);
  }
});
