const test = require('node:test');
const assert = require('node:assert/strict');
const { planShuffle, dependsOnPosition, parseArgs } = require('../../scripts/shuffle_daily_practice_answers');

const make = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({
  _id: `q${i}`, topicId: 't1', unitId: null, prompt: `Câu ${i}`, hint: '', explanation: '',
  options: [`đúng ${i}`, 'b', 'c', 'd'], correctIndex: 0, ...extra,
}));
const applied = (questions, plan) => questions.map((q) => ({ ...q, ...plan.changes.find((c) => c.id === q._id)?.after }));

test('trộn đều, giữ nguyên nội dung đáp án đúng và chạy lại không đổi nữa', () => {
  const questions = make(8);
  const after = applied(questions, planShuffle(questions));
  assert.deepEqual(after.map((q) => q.correctIndex), [0, 1, 2, 3, 0, 1, 2, 3]);
  after.forEach((q, i) => assert.equal(q.options[q.correctIndex], `đúng ${i}`));
  assert.equal(planShuffle(after).changes.length, 0);
});

test('nhiều nhóm nhỏ vẫn rải đủ A-D và không nhóm nào còn trùng một ô', () => {
  const questions = Array.from({ length: 6 }, (_, t) => make(2).map((q, i) => ({
    ...q, _id: `t${t}q${i}`, topicId: `t${t}`, options: i ? ['đúng', 'b', 'c', 'd'] : ['đúng', 'b', 'c'],
  }))).flat();
  const after = applied(questions, planShuffle(questions));
  assert.equal(new Set(after.map((q) => q.correctIndex)).size, 4);
  after.forEach((q) => assert.equal(q.options[q.correctIndex], 'đúng'));
  assert.equal(planShuffle(after).changes.length, 0);
});

test('không đụng nhóm đã rải đáp án hoặc câu hỏng dữ liệu', () => {
  const mixed = make(4);
  mixed[2].correctIndex = 1;
  assert.equal(planShuffle(mixed).changes.length, 0);
  assert.equal(planShuffle(make(3, { correctIndex: 9 })).changes.length, 0);
});

test('bỏ qua cả nhóm khi có học viên đang làm bài', () => {
  const plan = planShuffle(make(4), new Set(['q1']));
  assert.equal(plan.changes.length, 0);
  assert.equal(plan.busyGroups, 1);
});

test('nhận ra câu phụ thuộc vị trí phương án, không nhầm câu thường', () => {
  const [q] = make(1);
  for (const option of ['Tất cả các đáp án trên', 'Cả A và B', 'A, C', 'All of the above']) {
    assert.equal(dependsOnPosition({ ...q, options: ['x', option] }), true, option);
  }
  assert.equal(dependsOnPosition({ ...q, explanation: 'Đáp án B sai vì thiếu dấu bằng' }), true);
  for (const explanation of ['Đáp án đúng: Con trỏ chuột', 'Đáp án đúng: Ctrl + B', 'Đáp án có dấu bằng', 'Ổ C: chứa hệ thống']) {
    assert.equal(dependsOnPosition({ ...q, explanation }), false, explanation);
  }
});

test('tham số sai thì dừng, mặc định là chạy thử', () => {
  assert.equal(parseArgs([]).apply, false);
  assert.throws(() => parseArgs(['--aply']));
  assert.throws(() => parseArgs(['--restore=']));
  assert.throws(() => parseArgs(['--apply', '--restore=x.json']));
});
