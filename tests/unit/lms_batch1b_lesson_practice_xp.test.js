'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

const rules = require('../../services/lessonPracticeRules');
const lessonPracticeService = require('../../services/lessonPracticeService');
const lmsProgressService = require('../../services/lmsProgressService');
const lessonPracticeRoutes = require('../../routes/lessonPracticeRoutes');

const LessonItem = require('../../models/LessonItem');
const LessonUnit = require('../../models/LessonUnit');
const LessonSubject = require('../../models/LessonSubject');
const LessonUnitProgress = require('../../models/LessonUnitProgress');
const LessonAnswer = require('../../models/LessonAnswer');
const Student = require('../../models/Student');
const Course = require('../../models/Course');
const SystemSettings = require('../../models/SystemSettings');
const LmsXpGrant = require('../../models/LmsXpGrant');
const LmsXpSettings = require('../../models/LmsXpSettings');
const LmsLearnerProgress = require('../../models/LmsLearnerProgress');
const DailyPracticeProfile = require('../../models/DailyPracticeProfile');
const dailyPracticeService = require('../../services/dailyPracticeService');
const dailyPracticeRules = require('../../services/dailyPracticeRules');
const learningGoalService = require('../../services/learningGoalService');

test('match publicItem hides pair.id on rights and gradeObjective enforces hashed matchRightToken', () => {
  const item = {
    _id: new mongoose.Types.ObjectId(),
    type: 'match',
    prompt: 'Ghép cặp',
    pairs: [
      { id: 'left-1', left: 'Word', right: 'Soạn thảo' },
      { id: 'left-2', left: 'Excel', right: 'Bảng tính' },
    ],
  };
  const pub = rules.publicItem(item);
  assert.deepEqual(pub.lefts.map((l) => l.id), ['left-1', 'left-2']);
  assert.equal(pub.rights.length, 2);
  for (const r of pub.rights) {
    assert.notEqual(r.id, 'left-1');
    assert.notEqual(r.id, 'left-2');
    assert.match(r.id, /^r_[a-f0-9]{12}$/);
  }
  assert.equal(
    rules.gradeObjective(item, {
      matches: [
        { leftId: 'left-1', rightId: 'left-1' },
        { leftId: 'left-2', rightId: 'left-2' },
      ],
    }).correct,
    false,
  );
  const t1 = rules.matchRightToken(item, 'left-1');
  const t2 = rules.matchRightToken(item, 'left-2');
  assert.equal(
    rules.gradeObjective(item, {
      matches: [
        { leftId: 'left-1', rightId: t1 },
        { leftId: 'left-2', rightId: t2 },
      ],
    }).correct,
    true,
  );
});

test('confirmItem blocks infinite XP farming via resetPractice and concurrent calls', async () => {
  const origItemFindById = LessonItem.findById;
  const origItemFind = LessonItem.find;
  const origUnitFindById = LessonUnit.findById;
  const origSubjectFindById = LessonSubject.findById;
  const origStudentFindById = Student.findById;
  const origSettingsFindOne = SystemSettings.findOne;
  const origCourseFind = Course.find;
  const origProgressFindOne = LessonUnitProgress.findOne;
  const origProgressUpdateOne = LessonUnitProgress.updateOne;
  const origAnswerFindOne = LessonAnswer.findOne;
  const origAnswerUpdate = LessonAnswer.findOneAndUpdate;
  const origAnswerFind = LessonAnswer.find;
  const origGetProfile = dailyPracticeService.getProfile;
  const origAdjustXp = dailyPracticeService.adjustProfileXp;
  const origGrantCreate = LmsXpGrant.create;
  const origXpSettingsFindOne = LmsXpSettings.findOne;
  const origGrantActivity = lmsProgressService.grantActivity;
  const origProfileFindUpdate = DailyPracticeProfile.findOneAndUpdate;

  try {
    const studentId = new mongoose.Types.ObjectId();
    const subjectId = new mongoose.Types.ObjectId();
    const unitId = new mongoose.Types.ObjectId();
    const itemId = new mongoose.Types.ObjectId();
    const itemDoc = {
      _id: itemId,
      unitId,
      subjectId,
      type: 'mcq',
      options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
      correctOptionId: 'a',
    };
    const unitDoc = { _id: unitId, subjectId, isActive: true, videos: [], contents: [] };
    const subjectDoc = { _id: subjectId, slug: 'word', examSubjectId: 'word', isActive: true, unlockMode: 'open' };

    LessonItem.findById = async () => itemDoc;
    LessonItem.find = () => ({ select: () => ({ lean: async () => [itemDoc] }) });
    LessonUnit.findById = async () => unitDoc;
    LessonSubject.findById = async () => subjectDoc;
    Student.findById = () => ({
      select: () => ({
        lean: async () => ({
          _id: studentId,
          accountType: 'center',
          freePortal: false,
          enrollments: [{ courseName: 'Word', status: 'active', learningAccess: true, examSubjects: ['word'] }],
        }),
      }),
    });
    SystemSettings.findOne = () => ({ select: () => ({ lean: async () => ({}) }) });
    Course.find = () => ({ select: () => ({ lean: async () => [] }) });
    LessonUnitProgress.findOne = () => ({
      select: () => ({ lean: async () => ({ status: 'in_progress' }) }),
      then: (fn) => Promise.resolve({ status: 'in_progress' }).then(fn),
    });
    LessonUnitProgress.updateOne = async () => ({ modifiedCount: 1 });
    LessonAnswer.findOne = async () => null;
    LessonAnswer.findOneAndUpdate = async () => ({
      _id: new mongoose.Types.ObjectId(),
      correct: true,
      explanation: 'OK',
      answer: { choiceId: 'a' },
    });
    LessonAnswer.find = () => ({ select: () => ({ lean: async () => [{ itemId, correct: true }] }) });
    dailyPracticeService.getProfile = async () => ({ xpTotal: 100, studyXpTotal: 50, streak: 0 });

    let adjustCalls = 0;
    dailyPracticeService.adjustProfileXp = async () => {
      adjustCalls += 1;
      return { xpTotal: 100, studyXpTotal: 60 };
    };
    LmsXpSettings.findOne = () => ({ lean: async () => null });
    lmsProgressService.grantActivity = async () => ({ xpTotal: 0 });
    DailyPracticeProfile.findOneAndUpdate = () => ({
      lean: async () => ({ streak: 1, bestStreak: 1 }),
    });

    const seenKeys = new Set();
    LmsXpGrant.create = async ({ sourceKey }) => {
      if (seenKeys.has(sourceKey)) {
        const dup = new Error('dup');
        dup.code = 11000;
        throw dup;
      }
      seenKeys.add(sourceKey);
      return { _id: new mongoose.Types.ObjectId() };
    };

    const first = await lessonPracticeService.confirmItem(studentId, itemId, { choiceId: 'a' });
    assert.equal(first.firstTimeCredit, true);
    assert.equal(first.questionXpDelta, dailyPracticeRules.QUESTION_STAKE_XP);
    assert.equal(adjustCalls, 1);

    // Simulate resetPractice deleted LessonAnswer, then re-confirming same item
    const second = await lessonPracticeService.confirmItem(studentId, itemId, { choiceId: 'a' });
    assert.equal(second.firstTimeCredit, false);
    assert.equal(second.questionXpDelta, 0);
    assert.equal(adjustCalls, 1);
  } finally {
    LessonItem.findById = origItemFindById;
    LessonItem.find = origItemFind;
    LessonUnit.findById = origUnitFindById;
    LessonSubject.findById = origSubjectFindById;
    Student.findById = origStudentFindById;
    SystemSettings.findOne = origSettingsFindOne;
    Course.find = origCourseFind;
    LessonUnitProgress.findOne = origProgressFindOne;
    LessonUnitProgress.updateOne = origProgressUpdateOne;
    LessonAnswer.findOne = origAnswerFindOne;
    LessonAnswer.findOneAndUpdate = origAnswerUpdate;
    LessonAnswer.find = origAnswerFind;
    dailyPracticeService.getProfile = origGetProfile;
    dailyPracticeService.adjustProfileXp = origAdjustXp;
    LmsXpGrant.create = origGrantCreate;
    LmsXpSettings.findOne = origXpSettingsFindOne;
    lmsProgressService.grantActivity = origGrantActivity;
    DailyPracticeProfile.findOneAndUpdate = origProfileFindUpdate;
  }
});

test('lmsProgressService.grantExam does not double-grant across concurrent 90% and 100% submissions', async () => {
  const origSettingsFindOne = LmsXpSettings.findOne;
  const origGrantFind = LmsXpGrant.find;
  const origGrantCreate = LmsXpGrant.create;
  const origProgressFindOne = LmsLearnerProgress.findOne;
  const origProgressFindOneAndUpdate = LmsLearnerProgress.findOneAndUpdate;
  const origProfileUpdateOne = DailyPracticeProfile.updateOne;
  const origAdjustXp = dailyPracticeService.adjustProfileXp;

  try {
    const studentId = new mongoose.Types.ObjectId();
    LmsXpSettings.findOne = () => ({ lean: async () => null });
    DailyPracticeProfile.updateOne = async () => ({ modifiedCount: 1 });
    const grants = [];
    LmsXpGrant.find = () => ({
      select: () => ({
        lean: async () => grants,
      }),
    });
    LmsXpGrant.create = async (doc) => {
      if (grants.some((g) => g.sourceKey === doc.sourceKey)) {
        const dup = new Error('dup');
        dup.code = 11000;
        throw dup;
      }
      grants.push(doc);
      return doc;
    };
    let xpTotal = 0;
    LmsLearnerProgress.findOne = () => ({
      lean: async () => ({ studentId, xpTotal, streak: 1, bestStreak: 1, lastStudyDay: '' }),
    });
    LmsLearnerProgress.findOneAndUpdate = async (_q, update) => {
      xpTotal += Number(update?.$inc?.xpTotal || 0);
      return { studentId, xpTotal, streak: 1, bestStreak: 1 };
    };
    dailyPracticeService.adjustProfileXp = async () => ({ streak: 1 });

    await Promise.all([
      lmsProgressService.grantExam(studentId, 'excel', 90),
      lmsProgressService.grantExam(studentId, 'excel', 100),
    ]);
    assert.equal(xpTotal, 40, `Expected max exam100 (40 XP), got ${xpTotal}`);
  } finally {
    LmsXpSettings.findOne = origSettingsFindOne;
    LmsXpGrant.find = origGrantFind;
    LmsXpGrant.create = origGrantCreate;
    LmsLearnerProgress.findOne = origProgressFindOne;
    LmsLearnerProgress.findOneAndUpdate = origProgressFindOneAndUpdate;
    DailyPracticeProfile.updateOne = origProfileUpdateOne;
    dailyPracticeService.adjustProfileXp = origAdjustXp;
  }
});

test('lessonPracticeRoutes enforces MANAGE_STUDENT_TRAINING on GET /subjects and firstTimeCredit on confirm', async () => {
  const getSubjectsLayer = lessonPracticeRoutes.stack.find((l) => l.route?.path === '/subjects' && l.route.methods.get);
  assert.ok(getSubjectsLayer);
  const src = fs.readFileSync(path.join(__dirname, '../../routes/lessonPracticeRoutes.js'), 'utf8');
  assert.ok(src.includes('checkPermission(PERMISSIONS.MANAGE_STUDENT_TRAINING)(req, res'));
  assert.ok(src.includes('data.firstTimeCredit === true'));

  const origConfirm = lessonPracticeService.confirmItem;
  const origTrack = learningGoalService.trackStudyActivity;
  try {
    let tracked = 0;
    learningGoalService.trackStudyActivity = () => { tracked += 1; };
    lessonPracticeService.confirmItem = async () => ({
      alreadyConfirmed: false,
      firstTimeCredit: false,
      retry: false,
    });
    const confirmLayer = lessonPracticeRoutes.stack.find((l) => l.route?.path === '/my/items/:id/confirm' && l.route.methods.post);
    const handler = confirmLayer.route.stack[confirmLayer.route.stack.length - 1].handle;
    const out = { statusCode: 200, body: null };
    const res = {
      status(c) { out.statusCode = c; return this; },
      json(b) { out.body = b; return this; },
    };
    await handler({ user: { id: '507f1f77bcf86cd799439011', role: 'student' }, params: { id: 'i1' }, body: {} }, res);
    assert.equal(tracked, 0);
  } finally {
    lessonPracticeService.confirmItem = origConfirm;
    learningGoalService.trackStudyActivity = origTrack;
  }
});

test('lessonPracticeService preserves videoId on importBackup, enforces sequential unlock, and does not downgrade completed units', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../../services/lessonPracticeService.js'), 'utf8');
  assert.ok(src.includes('rules.isUnitLocked(units, doneIds, uid, previewUnitIds)'));
  assert.ok(src.includes('rules.isUnitLocked(units, doneIds, String(unit._id), previewUnitIds)'));
  assert.ok(!src.includes('rules.isUnitLocked(subject,'));
  assert.ok(src.includes('completedUnitIds(studentId, subject._id, units)'));
  assert.ok(src.includes('const previouslyCompleted = Boolean(existing?.completedAt || existing?.status === \'completed\')'));
  assert.ok(!src.includes("{ ...rules.normalizeItem(itemEntry), videoId: '', unitId: unit._id"));
  assert.ok(src.includes('skipDailyPracticeSync: true'));

  const makeChain = (rows) => ({
    select() { return this; },
    sort() { return this; },
    lean: async () => rows,
  });

  const stuId = new mongoose.Types.ObjectId();
  const subId = new mongoose.Types.ObjectId();
  const courseId = new mongoose.Types.ObjectId();
  const unit1Id = new mongoose.Types.ObjectId();
  const unit2Id = new mongoose.Types.ObjectId();
  const unit3Id = new mongoose.Types.ObjectId();

  const subjectDoc = {
    _id: subId,
    name: 'Môn kiểm thử',
    slug: 'mon-kiem-thu',
    examSubjectId: 'mon-kiem-thu',
    unlockMode: 'sequential',
    isActive: true,
    sortOrder: 1,
  };
  const unitDocs = [
    { _id: unit1Id, subjectId: subId, title: 'Buổi 1', sortOrder: 1, isActive: true, isPreviewAllowed: false },
    { _id: unit2Id, subjectId: subId, title: 'Buổi 2', sortOrder: 2, isActive: true, isPreviewAllowed: false },
    { _id: unit3Id, subjectId: subId, title: 'Buổi 3', sortOrder: 3, isActive: true, isPreviewAllowed: true },
  ];

  const orig = {
    studentFindById: Student.findById,
    settingsFindOne: SystemSettings.findOne,
    courseFind: Course.find,
    subjectFind: LessonSubject.find,
    subjectFindById: LessonSubject.findById,
    unitFind: LessonUnit.find,
    progressFind: LessonUnitProgress.find,
    itemFind: LessonItem.find,
    answerFind: LessonAnswer.find,
  };

  try {
    Student.findById = () => makeChain({
      _id: stuId,
      accountType: 'center',
      freePortal: false,
      course: 'Môn kiểm thử',
      courseId,
      enrollments: [{ courseId, courseName: 'Môn kiểm thử', examSubjects: ['mon-kiem-thu'], status: 'active', learningAccess: true }],
    });
    SystemSettings.findOne = () => makeChain({ examSubjectsCustomRaw: [] });
    Course.find = () => makeChain([{ _id: courseId, name: 'Môn kiểm thử', examSubjects: ['mon-kiem-thu'], status: 'published' }]);
    LessonSubject.find = () => makeChain([subjectDoc]);
    LessonSubject.findById = async () => subjectDoc;
    LessonUnit.find = () => makeChain(unitDocs);
    LessonUnitProgress.find = () => makeChain([]);
    LessonItem.find = () => makeChain([]);
    LessonAnswer.find = () => makeChain([]);

    const result = await lessonPracticeService.listUnitsForStudent(String(stuId), String(subId));
    assert.deepEqual(
      result.units.map((u) => u.locked),
      [false, true, false],
    );
  } finally {
    Student.findById = orig.studentFindById;
    SystemSettings.findOne = orig.settingsFindOne;
    Course.find = orig.courseFind;
    LessonSubject.find = orig.subjectFind;
    LessonSubject.findById = orig.subjectFindById;
    LessonUnit.find = orig.unitFind;
    LessonUnitProgress.find = orig.progressFind;
    LessonItem.find = orig.itemFind;
    LessonAnswer.find = orig.answerFind;
  }
});

test('shadow training module secures admin progress and awaits repositories without .sort()/.lean() on Promise', () => {
  const routeSrc = fs.readFileSync(path.join(__dirname, '../../modules/course/routes/trainingRoutes.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(__dirname, '../../modules/course/services/TrainingApplicationService.js'), 'utf8');
  assert.ok(routeSrc.includes('checkPermission(PERMISSIONS.MANAGE_TRAINING)'));
  assert.ok(!appSrc.includes('findMany({ courseId, isActive: true }).sort'));
  assert.ok(!/trainingProgressRepository\.findMany\([^;]*\)\.lean\(\)/.test(appSrc));
});
