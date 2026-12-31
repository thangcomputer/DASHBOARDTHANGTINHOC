'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const DailyPracticeQuestion = require('../../models/DailyPracticeQuestion');
const service = require('../../services/dailyPracticeService');

function stubQuestionFind(t) {
  const originalFind = DailyPracticeQuestion.find;
  const calls = {};
  DailyPracticeQuestion.find = (filter) => {
    calls.filter = filter;
    return {
      sort(value) {
        calls.sort = value;
        return this;
      },
      skip(value) {
        calls.skip = value;
        return this;
      },
      limit(value) {
        calls.limit = value;
        return this;
      },
      async lean() {
        return [];
      },
    };
  };
  t.after(() => {
    DailyPracticeQuestion.find = originalFind;
  });
  return calls;
}

test('admin question list accepts bounded pagination while preserving its default page size', async (t) => {
  const calls = stubQuestionFind(t);
  await service.listQuestions({
    topicId: '507f1f77bcf86cd799439011',
    limit: '2',
    offset: '3',
  });
  assert.equal(calls.skip, 3);
  assert.equal(calls.limit, 2);

  await service.listQuestions({ topicId: '507f1f77bcf86cd799439011' });
  assert.equal(calls.skip, 0);
  assert.equal(calls.limit, 500);
});

test('admin question pagination clamps oversized pages and ignores invalid offsets', async (t) => {
  const calls = stubQuestionFind(t);
  await service.listQuestions({
    topicId: '507f1f77bcf86cd799439011',
    limit: '9000',
    offset: '-4',
  });
  assert.equal(calls.skip, 0);
  assert.equal(calls.limit, 500);
});
