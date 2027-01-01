'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const DailyPracticeQuestion = require('../../models/DailyPracticeQuestion');
const DailyPracticeUnit = require('../../models/DailyPracticeUnit');
const pathService = require('../../services/dailyPracticePathService');

test('updateUnit accepts a lock-mode-only update and preserves omitted fields', async () => {
  const originalFindByIdAndUpdate = DailyPracticeUnit.findByIdAndUpdate;
  const originalAggregate = DailyPracticeQuestion.aggregate;
  const id = new mongoose.Types.ObjectId();
  const topicId = new mongoose.Types.ObjectId();
  const existingUnit = {
    _id: id,
    topicId,
    title: 'Bài 2',
    description: 'Mô tả bài',
    active: true,
    lockMode: 'sequential',
    videos: [],
    stepVideos: {},
    pathNodes: [],
  };
  let updateDocument;

  DailyPracticeUnit.findByIdAndUpdate = (_id, update) => {
    updateDocument = update;
    return { lean: async () => ({ ...existingUnit, ...update.$set }) };
  };
  DailyPracticeQuestion.aggregate = async () => [];

  try {
    const updated = await pathService.updateUnit(id.toString(), { lockMode: 'unlocked' });
    assert.deepEqual(updateDocument, { $set: { lockMode: 'unlocked' } });
    assert.equal(updated.lockMode, 'unlocked');
    assert.equal(updated.title, existingUnit.title);
    assert.equal(updated.description, existingUnit.description);
  } finally {
    DailyPracticeUnit.findByIdAndUpdate = originalFindByIdAndUpdate;
    DailyPracticeQuestion.aggregate = originalAggregate;
  }
});
