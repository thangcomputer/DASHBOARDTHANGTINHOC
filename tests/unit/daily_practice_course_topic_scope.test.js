'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const GiaSuTinHoc24hClass = require('../../models/GiaSuTinHoc24hClass');
const StudentGiaSuTinHoc24hClassAccess = require('../../models/StudentGiaSuTinHoc24hClassAccess');
const pathService = require('../../services/dailyPracticePathService');

test('full class access unlocks only linked topics, never every topic for an empty mapping', async () => {
  const originalAccessFind = StudentGiaSuTinHoc24hClassAccess.find;
  const originalClassFind = GiaSuTinHoc24hClass.find;
  const studentId = new mongoose.Types.ObjectId();
  const emptyClassId = new mongoose.Types.ObjectId();
  const mappedClassId = new mongoose.Types.ObjectId();
  const linkedTopicId = new mongoose.Types.ObjectId();

  StudentGiaSuTinHoc24hClassAccess.find = () => ({
    select: () => ({
      lean: async () => [
        { classId: emptyClassId },
        { classId: mappedClassId },
      ],
    }),
  });
  GiaSuTinHoc24hClass.find = () => ({
    select: () => ({
      lean: async () => [
        { dailyPracticeTopicIds: [] },
        { dailyPracticeTopicIds: [linkedTopicId] },
      ],
    }),
  });

  try {
    const topicIds = await pathService.loadFullAccessTopicIds(studentId);
    assert.deepEqual([...topicIds], [String(linkedTopicId)]);

    GiaSuTinHoc24hClass.find = () => ({
      select: () => ({
        lean: async () => [{ dailyPracticeTopicIds: [] }],
      }),
    });
    StudentGiaSuTinHoc24hClassAccess.find = () => ({
      select: () => ({
        lean: async () => [{ classId: emptyClassId }],
      }),
    });

    assert.deepEqual([...await pathService.loadFullAccessTopicIds(studentId)], []);
  } finally {
    StudentGiaSuTinHoc24hClassAccess.find = originalAccessFind;
    GiaSuTinHoc24hClass.find = originalClassFind;
  }
});
