'use strict';

/**
 * Hồi quy cho kiểm thử 12 tài khoản (31/12/2026): buổi Meet và phòng học theo chi nhánh,
 * link phòng học an toàn, quyền soạn đề, quyền gửi đánh giá, link video trả phí, thông báo cho giảng viên.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

process.env.JWT_SECRET ||= crypto.randomBytes(32).toString('hex');
process.env.JWT_REFRESH_SECRET ||= crypto.randomBytes(32).toString('hex');

const { assertTestDatabaseEnvironment } = require('../setup/testDatabaseGuard');
const { isSafeMeetingLink } = require('../../utils/meetingLink');
const Branch = require('../../models/Branch');
const LessonQuiz = require('../../models/LessonQuiz');
const MeetClass = require('../../models/MeetClass');
const Message = require('../../models/Message');
const Notification = require('../../models/Notification');
const Schedule = require('../../models/Schedule');
const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const VideoCoursePurchase = require('../../models/VideoCoursePurchase');
const { hideUnpaidVideoUrls } = require('../../utils/videoCourseAccess');

const hasTestDb = /\/(test_[^/?]*|[^/?]*_test)(\?|$)/i.test(String(process.env.TEST_DATABASE_URI || ''));
const oid = () => new mongoose.Types.ObjectId();

test('link phòng học chỉ nhận địa chỉ web', () => {
  for (const ok of ['', undefined, null, 'https://meet.google.com/abc', 'http://a.vn', 'meet.google.com/abc', 'localhost:3000/x']) {
    assert.equal(isSafeMeetingLink(ok), true, String(ok));
  }
  for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:x', 'java\nscript:x', 'data:text/html,x', 'file:///c:/x', 'vbscript:x']) {
    assert.equal(isSafeMeetingLink(bad), false, bad);
  }
});

test('phạm vi chi nhánh và vai trò của lịch, Meet, đề, đánh giá, video', {
  timeout: 60000,
  skip: hasTestDb ? false : 'TEST_DATABASE_URI (test_* or *_test DB) not set',
}, async (t) => {
  process.env.NODE_ENV = 'test';
  await mongoose.connect(assertTestDatabaseEnvironment(process.env).uri, { serverSelectionTimeoutMS: 5000 });

  const tag = crypto.randomBytes(4).toString('hex');
  const course = `Khóa ${tag}`;
  const [bA, bB, adA, adB, sup, tA, tB, sA, sB] = Array.from({ length: 9 }, oid);
  const phone = (() => { let n = Number(`9${Date.now()}`.slice(-8)); return () => `09${String(n++).slice(-8)}`; })();
  const person = (_id, extra) => {
    const p = phone();
    return { _id, name: `P ${tag}`, phone: p, zalo: p, password: 'x', tokenVersion: 0, status: 'active', createdAt: new Date(), ...extra };
  };
  const permissions = ['manage_students', 'manage_schedule'];
  const enrol = (teacherId) => ({
    course, teacherId, paid: true, totalSessions: 12, completedSessions: 0, remainingSessions: 12,
    enrollments: [{ _id: oid(), courseName: course, teacherId, status: 'active', isPrimary: true, paid: true, learningAccess: true, totalSessions: 12, completedSessions: 0, remainingSessions: 12 }],
  });
  await Branch.collection.insertMany([
    { _id: bA, name: `A ${tag}`, code: `A${tag}` },
    { _id: bB, name: `B ${tag}`, code: `B${tag}` },
  ]);
  await Teacher.collection.insertMany([
    person(adA, { role: 'staff', adminRole: 'STAFF', branchId: bA, branchCode: `A${tag}`, permissions }),
    person(adB, { role: 'staff', adminRole: 'STAFF', branchId: bB, branchCode: `B${tag}`, permissions }),
    person(sup, { role: 'staff', adminRole: 'SUPPORT', permissions: [] }),
    person(tA, { role: 'teacher', branchId: bA }),
    person(tB, { role: 'teacher', branchId: bB }),
  ]);
  await Student.collection.insertMany([
    person(sA, { branchId: bA, ...enrol(tA) }),
    person(sB, { branchId: bB, ...enrol(tB) }),
  ]);

  const app = express();
  app.use(express.json());
  // Bộ phát giả: chỉ để các nhánh gửi thông báo được chạy
  const io = { to: () => io, emit: () => true, except: () => io, in: () => io, fetchSockets: async () => [] };
  app.set('io', io);
  app.use('/schedules', require('../../routes/scheduleRoutes'));
  app.use('/meet-classes', require('../../routes/meetClassRoutes'));
  app.use('/class-room', require('../../routes/classRoomRoutes'));
  app.use('/quizzes', require('../../routes/quizRoutes'));
  app.use('/messages', require('../../routes/messageRoutes'));
  app.use('/evaluations', require('../../routes/evaluationRoutes'));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });

  const roles = new Map([[adA, 'staff'], [adB, 'staff'], [sup, 'staff'], [tA, 'teacher'], [tB, 'teacher'], [sA, 'student'], [sB, 'student']]);
  const call = async (who, method, path, body) => {
    const token = jwt.sign({ id: String(who), role: roles.get(who), tokenVersion: 0, ...(who === sup ? { adminRole: 'SUPPORT' } : {}) }, process.env.JWT_SECRET, {
      expiresIn: '5m', ...(roles.get(who) === 'staff' ? { audience: 'internal' } : {}),
    });
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };

  try {
    const day = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);

    await t.test('buổi Meet: chi nhánh khác không thấy, không đổi link, không hủy, không vào phòng', async () => {
      const row = await MeetClass.create({ title: tag, day, slot: 'evening', startTime: '19:00', endTime: '21:00', linkHoc: 'https://a.vn', studentIds: [sB], students: [{ id: sB, name: 'x' }], teacherId: tB });
      const list = async (who) => (await call(who, 'GET', '/meet-classes')).json.data.some((x) => x.title === tag);
      assert.equal(await list(adA), false);
      assert.equal(await list(adB), true);
      assert.equal((await call(adA, 'PATCH', `/meet-classes/${row._id}/link`, { linkHoc: 'https://evil.vn' })).status, 404);
      assert.equal((await call(adA, 'POST', `/meet-classes/${row._id}/cancel`)).status, 404);
      const enter = async (who) => (await call(who, 'POST', '/class-room/ticket', { scheduleId: String(row._id) })).status;
      assert.deepEqual([await enter(adA), await enter(tA), await enter(sA), await enter(sup)], [403, 403, 403, 403]);
      assert.deepEqual([await enter(adB), await enter(tB), await enter(sB)], [200, 200, 200]);
      assert.equal((await call(adB, 'PATCH', `/meet-classes/${row._id}/link`, { linkHoc: 'https://b.vn' })).status, 200);
      assert.equal((await call(adB, 'POST', `/meet-classes/${row._id}/cancel`)).status, 200);
    });

    await t.test('lịch học: sai ngày, link độc hại, giảng viên chi nhánh khác bị từ chối; giảng viên được báo', async () => {
      const base = { studentId: String(sA), teacherId: String(tA), date: day, startTime: '08:00', endTime: '09:30' };
      const create = (extra) => call(adA, 'POST', '/schedules', { ...base, ...extra });
      for (const bad of [{ date: '2099-02-31' }, { date: 'abc' }, { linkHoc: 'javascript:alert(1)' }, { teacherId: String(tB) }]) {
        assert.equal((await create(bad)).status, 400, JSON.stringify(bad));
      }
      const made = await create({});
      assert.equal(made.status, 201, made.json.message);
      const id = made.json.data._id;
      assert.equal((await call(adA, 'PUT', `/schedules/${id}`, { teacherId: String(tB) })).status, 400);
      const enter = async (who) => (await call(who, 'POST', '/class-room/ticket', { scheduleId: id })).status;
      assert.deepEqual([await enter(adA), await enter(tA), await enter(sA), await enter(adB), await enter(sup)], [200, 200, 200, 403, 403]);
      assert.equal((await call(adA, 'PATCH', `/schedules/${id}/cancel`, { reason: 'nghỉ' })).status, 200);
      const titles = async () => (await Notification.find({ receivers: String(tA) }).lean()).map((n) => n.title).join('|');
      for (let i = 0; i < 40 && !/hủy/.test(await titles()); i += 1) await new Promise((r) => { setTimeout(r, 50); });
      assert.match(await titles(), /Lịch dạy mới/);
      assert.match(await titles(), /Ca dạy bị hủy/);
    });

    await t.test('đề trắc nghiệm: chỉ giảng viên phụ trách; đánh giá: chỉ học viên', async () => {
      const quiz = (target) => ({ title: tag, targetStudentIds: [String(target)], questions: [{ questionText: 'x', options: ['1', '2'], correctAnswer: 0 }] });
      assert.equal((await call(sA, 'POST', '/quizzes/create', quiz(sB))).status, 403);
      assert.equal((await call(sup, 'POST', '/quizzes/create', quiz(sB))).status, 403);
      assert.equal((await call(tA, 'POST', '/quizzes/create', quiz(sB))).status, 403);
      assert.equal((await call(tA, 'POST', '/quizzes/create', quiz(sA))).status, 200);
      for (const who of [tA, tB, sup, adB]) {
        const r = await call(who, 'POST', '/evaluations', { type: 'teacher_rating', studentId: String(sA), targetTeacherId: String(tA), criteria: { stars: 5 } });
        assert.equal(r.status, 403);
      }
    });

    await t.test('gửi hàng loạt: giảng viên và Hỗ trợ bị chặn, Admin chi nhánh chỉ tới người của mình', async () => {
      const all = (who, receiverId) => call(who, 'POST', '/messages', { receiverId, receiverRole: 'student', content: tag });
      for (const who of [tA, sup, adA]) {
        for (const room of ['ALL_STUDENT', 'ALL_TEACHER', `ALL_STUDENT_B${tag}`]) {
          assert.ok((await all(who, room)).status >= 400, room);
        }
      }
      const send = (who) => call(who, 'POST', '/messages/broadcast', { targetRole: 'student', content: tag });
      assert.equal((await send(tA)).status, 403);
      assert.equal((await send(sup)).status, 403);
      assert.equal((await send(adA)).status, 200);
      const rows = await Message.find({ content: tag }).lean();
      assert.deepEqual(rows.map((m) => String(m.receiverId)), [String(sA)]);
    });

    await t.test('danh sách khóa giấu link video trả phí tới khi mua, giữ bài xem thử', async () => {
      const lesson = (id, isPreview) => ({ id, isPreview, videoUrl: 'https://v', url: 'https://v' });
      const courses = [{ id: `p${tag}`, price: 1000, lessons: [lesson('1', true), lesson('2', false)] }, { id: `f${tag}`, price: 0, lessons: [lesson('3', false)] }];
      const [paid, free] = await hideUnpaidVideoUrls(sA, courses);
      assert.equal(paid.lessons[0].videoUrl, 'https://v');
      assert.equal(paid.lessons[1].videoUrl, undefined);
      assert.equal(free.lessons[0].videoUrl, 'https://v');
      assert.equal(courses[0].lessons[1].videoUrl, 'https://v', 'không sửa dữ liệu gốc');
      await VideoCoursePurchase.collection.insertOne({ studentId: sA, courseId: `p${tag}`, status: 'paid', ref: tag });
      assert.equal((await hideUnpaidVideoUrls(sA, courses))[0].lessons[1].videoUrl, 'https://v');
    });
  } finally {
    await new Promise((resolve) => { server.close(resolve); server.closeAllConnections?.(); });
    const people = [adA, adB, sup, tA, tB, sA, sB];
    await Promise.all([
      Branch.deleteMany({ _id: { $in: [bA, bB] } }),
      Teacher.collection.deleteMany({ _id: { $in: people } }),
      Student.collection.deleteMany({ _id: { $in: people } }),
      Schedule.collection.deleteMany({ studentId: { $in: people } }),
      MeetClass.deleteMany({ title: tag }),
      Message.deleteMany({ content: tag }),
      LessonQuiz.deleteMany({ title: tag }),
      Notification.deleteMany({ receivers: { $in: people.map(String) } }),
      VideoCoursePurchase.collection.deleteMany({ studentId: sA }),
    ]);
    await mongoose.disconnect();
  }
});
