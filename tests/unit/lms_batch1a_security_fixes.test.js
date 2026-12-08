'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const webhookRoutes = require('../../routes/webhookRoutes');
const trainingRoutes = require('../../routes/trainingRoutes');
const courseRoutes = require('../../routes/courseRoutes');
const TrainingProgress = require('../../models/TrainingProgress');
const SystemSettings = require('../../models/SystemSettings');
const Course = require('../../models/Course');
const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const VideoCoursePurchase = require('../../models/VideoCoursePurchase');
const LmsLessonQa = require('../../models/LmsLessonQa');
const cache = require('../../utils/cache');
const { fulfillCoursePurchase } = require('../../services/lessonPracticePurchaseService');
const { fulfillVideoCoursePurchase } = require('../../services/videoCoursePurchaseService');

function findRouteHandler(router, method, routePath) {
  const m = method.toLowerCase();
  const layer = router.stack.find((l) => (
    l.route
    && l.route.path === routePath
    && l.route.methods[m]
  ));
  assert.ok(layer, `Expected route ${method.toUpperCase()} ${routePath}`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function mockRes() {
  const out = { statusCode: 200, body: null };
  const res = {
    status(code) { out.statusCode = code; return this; },
    json(payload) { out.body = payload; return this; },
  };
  return { out, res };
}

test('webhookRoutes blocks course_purchase/video_course session creation', async () => {
  const handler = findRouteHandler(webhookRoutes, 'post', '/payment-session');
  for (const kind of ['course_purchase', 'video_course', 'daily_practice_xp', 'ai_package']) {
    const { out, res } = mockRes();
    await handler({
      user: { id: '507f1f77bcf86cd799439011', role: 'student' },
      body: { kind, ref: 'TEST 123', amount: 1000, courseId: '507f1f77bcf86cd799439022' },
    }, res);
    assert.equal(out.statusCode, 400, `Expected 400 for kind=${kind}`);
    assert.equal(out.body?.success, false);
  }
});

test('fulfillCoursePurchase rejects underpaid amount and reactivates existing enrollment without duplicate', async () => {
  const origStudentFind = Student.findById;
  const origCourseFind = Course.findById;
  try {
    const courseId = new mongoose.Types.ObjectId();
    Course.findById = () => ({
      select: () => ({
        lean: async () => ({
          _id: courseId,
          name: 'Excel Nâng Cao',
          price: 1500000,
          discountPrice: 1500000,
          discountPercent: 0,
          examSubjects: ['excel'],
          totalSessions: 12,
        }),
      }),
    });

    const studentDoc = {
      _id: new mongoose.Types.ObjectId(),
      name: 'HV A',
      enrollments: [{
        _id: new mongoose.Types.ObjectId(),
        courseId,
        courseName: 'Excel Nâng Cao',
        status: 'active',
        learningAccess: false,
        paid: false,
        price: 0,
      }],
      async save() { return this; },
    };
    Student.findById = async () => studentDoc;

    await assert.rejects(
      () => fulfillCoursePurchase({
        session: { sessionId: 'ps-underpaid', studentId: studentDoc._id, courseId },
        amount: 1000,
      }),
      /Số tiền thanh toán không khớp/,
    );
    assert.equal(studentDoc.enrollments.length, 1);
    assert.equal(studentDoc.enrollments[0].learningAccess, false);
  } finally {
    Student.findById = origStudentFind;
    Course.findById = origCourseFind;
  }
});

test('fulfillVideoCoursePurchase rejects unknown courseId and underpaid amount', async () => {
  const origPurchaseFindById = VideoCoursePurchase.findById;
  const origPurchaseFindOne = VideoCoursePurchase.findOne;
  const origSettingsFindOne = SystemSettings.findOne;
  try {
    VideoCoursePurchase.findById = () => ({ lean: async () => null });
    VideoCoursePurchase.findOne = () => ({ select: () => ({ lean: async () => null }) });
    SystemSettings.findOne = () => ({
      lean: async () => ({
        studentTrainingRawData: {
          videos: [{ id: 'vc-1', title: 'Word Pro', price: 500000 }],
        },
        trainingRawData: { videos: [] },
      }),
    });

    await assert.rejects(
      () => fulfillVideoCoursePurchase({
        session: { sessionId: 'ps-no-course', studentId: new mongoose.Types.ObjectId(), courseName: 'vc-1' },
        amount: 1000,
      }),
      /Không tìm thấy khóa video hợp lệ/,
    );

    VideoCoursePurchase.findById = () => ({
      lean: async () => ({ _id: new mongoose.Types.ObjectId(), courseId: 'vc-1', status: 'pending' }),
    });
    await assert.rejects(
      () => fulfillVideoCoursePurchase({
        session: {
          sessionId: 'ps-under',
          studentId: new mongoose.Types.ObjectId(),
          purchaseId: new mongoose.Types.ObjectId(),
        },
        amount: 1000,
      }),
      /Số tiền thanh toán không đủ giá khóa video/,
    );
  } finally {
    VideoCoursePurchase.findById = origPurchaseFindById;
    VideoCoursePurchase.findOne = origPurchaseFindOne;
    SystemSettings.findOne = origSettingsFindOne;
  }
});

test('TrainingProgress schema enforces {userId, courseId, lessonId} unique index and includes student role', () => {
  const roleEnum = TrainingProgress.schema.path('userRole').enumValues;
  assert.ok(roleEnum.includes('student'));
  const indexes = TrainingProgress.schema.indexes();
  const uniqueIdx = indexes.find(([, opts]) => opts && opts.unique === true);
  assert.ok(uniqueIdx, 'Expected unique index on TrainingProgress');
  assert.deepEqual(uniqueIdx[0], { userId: 1, courseId: 1, lessonId: 1 });
});

test('trainingRoutes blocks students from /teacher/overview, scopes findCourseInSettings, and validates /reviews rating', async () => {
  const teacherOverview = findRouteHandler(trainingRoutes, 'get', '/teacher/overview');
  {
    const { out, res } = mockRes();
    await teacherOverview({ user: { id: 's1', role: 'student' } }, res);
    assert.equal(out.statusCode, 403);
  }

  const postReview = findRouteHandler(trainingRoutes, 'post', '/reviews');
  {
    const { out, res } = mockRes();
    await postReview({
      user: { id: 's1', role: 'student' },
      body: { courseId: 'c1', rating: 0, comment: 'Test' },
      app: { get: () => null },
    }, res);
    assert.equal(out.statusCode, 400);
  }

  const origSettings = SystemSettings.findOne;
  const origProgressFind = TrainingProgress.find;
  const origTeacherFind = Teacher.find;
  try {
    SystemSettings.findOne = () => ({
      lean: async () => ({
        trainingRawData: {
          videos: [{
            id: 'teacher-only-1',
            title: 'Internal',
            lessons: [{ id: 'tl1', title: 'L1', videoUrl: 'https://youtu.be/secretTeacher' }],
          }],
        },
        studentTrainingRawData: {
          videos: [{
            id: 'student-paid-1',
            title: 'Paid Student Course',
            price: 300000,
            lessons: [{ id: 'sl1', title: 'S1', videoUrl: 'https://youtu.be/secretStudent' }],
          }],
        },
      }),
    });
    VideoCoursePurchase.findOne = () => ({ select: () => ({ lean: async () => null }) });

    // Student cannot access teacher course lessons
    const getLessons = findRouteHandler(trainingRoutes, 'get', '/courses/:id/lessons');
    {
      const { out, res } = mockRes();
      await getLessons({ user: { id: '507f1f77bcf86cd799439011', role: 'student' }, params: { id: 'teacher-only-1' } }, res);
      assert.equal(out.statusCode, 404);
    }

    // Student cannot leak paid videoUrl via POST /qa
    const postQa = findRouteHandler(trainingRoutes, 'post', '/qa');
    {
      const { out, res } = mockRes();
      await postQa({
        user: { id: '507f1f77bcf86cd799439011', role: 'student' },
        body: { courseId: 'student-paid-1', lessonId: 'sl1', title: 'Check leak' },
        app: { get: () => null },
      }, res);
      assert.equal(out.statusCode, 403);
    }

    // GET /qa for student requires courseId or qaId and masks locked videoUrl
    const getQa = findRouteHandler(trainingRoutes, 'get', '/qa');
    {
      const { out, res } = mockRes();
      await getQa({ user: { id: '507f1f77bcf86cd799439011', role: 'student' }, query: {} }, res);
      assert.equal(out.statusCode, 400);
    }

    const origQaFind = LmsLessonQa.find;
    try {
      LmsLessonQa.find = () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [{
              _id: new mongoose.Types.ObjectId(),
              courseId: 'student-paid-1',
              lessonId: 'sl1',
              audience: 'student',
              title: 'Q',
              videoUrl: 'https://youtu.be/secretStudent',
            }],
          }),
        }),
      });
      const { out, res } = mockRes();
      await getQa({
        user: { id: '507f1f77bcf86cd799439011', role: 'student' },
        query: { courseId: 'student-paid-1' },
      }, res);
      assert.equal(out.statusCode, 200);
      assert.equal(out.body?.data?.[0]?.videoUrl, '');
    } finally {
      LmsLessonQa.find = origQaFind;
    }

    // GET /admin/progress/:courseId works with SystemSettings string courseId
    TrainingProgress.find = () => ({
      lean: async () => [{ userId: 't1', lessonId: 'tl1', completedAt: new Date() }],
    });
    Teacher.find = () => ({
      select: () => ({
        lean: async () => [{ _id: 't1', name: 'GV A', status: 'active' }],
      }),
    });
    const adminProgress = findRouteHandler(trainingRoutes, 'get', '/admin/progress/:courseId');
    {
      const { out, res } = mockRes();
      await adminProgress({ user: { id: 'admin', role: 'admin' }, params: { courseId: 'teacher-only-1' } }, res);
      assert.equal(out.statusCode, 200);
      assert.equal(out.body?.data?.[0]?.totalLessons, 1);
      assert.equal(out.body?.data?.[0]?.progressPct, 100);
    }
  } finally {
    SystemSettings.findOne = origSettings;
    TrainingProgress.find = origProgressFind;
    Teacher.find = origTeacherFind;
  }
});

test('courseRoutes blocks public includeDeleted/status=all and strips protected fields on PUT', async () => {
  const origCacheWrap = cache.wrap;
  const origCourseFind = Course.find;
  const origCourseFindOne = Course.findOne;
  const origCourseUpdate = Course.findByIdAndUpdate;
  const origCourseFindById = Course.findById;
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-batch1a';
  try {
    let capturedFilter = null;
    cache.wrap = async (_key, _ttl, fn) => fn();
    Course.find = (filter) => {
      capturedFilter = filter;
      return {
        sort: () => ({
          lean: async () => [{
            _id: new mongoose.Types.ObjectId(),
            name: 'Word',
            price: 500000,
            discountPercent: 50,
            discountPrice: 250000,
            discountStartsAt: new Date(Date.now() - 86400000),
            discountEndsAt: new Date(Date.now() - 3600000),
          }],
        }),
      };
    };

    const listCourses = findRouteHandler(courseRoutes, 'get', '/');
    const { out: pubOut, res: pubRes } = mockRes();
    await listCourses({
      headers: {},
      cookies: {},
      query: { includeDeleted: 'true', status: 'all' },
    }, pubRes);
    assert.equal(pubOut.statusCode, 200);
    assert.equal(capturedFilter.deletedAt, null);
    assert.equal(capturedFilter.status, 'published');
    assert.equal(pubOut.body?.data?.[0]?.effectivePrice, 500000);

    const staffToken = jwt.sign({ id: 'staff1', role: 'admin' }, process.env.JWT_SECRET);
    await listCourses({
      headers: { authorization: `Bearer ${staffToken}` },
      cookies: {},
      query: { includeDeleted: 'true', status: 'all' },
    }, mockRes().res);
    assert.equal('deletedAt' in capturedFilter, false);
    assert.equal('status' in capturedFilter, false);

    let capturedOneFilter = null;
    Course.findOne = async (filter) => {
      capturedOneFilter = filter;
      return null;
    };
    const getOne = findRouteHandler(courseRoutes, 'get', '/:id');
    await getOne({ headers: {}, cookies: {}, params: { id: 'word' } }, mockRes().res);
    assert.equal(capturedOneFilter.deletedAt, null);
    assert.equal(capturedOneFilter.status, 'published');

    let capturedUpdateBody = null;
    Course.findById = () => ({ lean: async () => ({ _id: '1' }) });
    Course.findByIdAndUpdate = async (_id, body) => {
      capturedUpdateBody = body;
      return { _id: '1', name: 'Word', price: 100, toObject: () => ({ _id: '1', name: 'Word', price: 100 }) };
    };
    const putCourse = findRouteHandler(courseRoutes, 'put', '/:id');
    await putCourse({
      params: { id: '507f1f77bcf86cd799439011' },
      body: {
        name: 'Word',
        courseCode: 'HACKED',
        deletedAt: new Date(),
        deletedBy: 'hacker',
        enrollCount: 9999,
      },
    }, mockRes().res);
    assert.equal('courseCode' in capturedUpdateBody, false);
    assert.equal('deletedAt' in capturedUpdateBody, false);
    assert.equal('deletedBy' in capturedUpdateBody, false);
    assert.equal('enrollCount' in capturedUpdateBody, false);
  } finally {
    cache.wrap = origCacheWrap;
    Course.find = origCourseFind;
    Course.findOne = origCourseFindOne;
    Course.findByIdAndUpdate = origCourseUpdate;
    Course.findById = origCourseFindById;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});
