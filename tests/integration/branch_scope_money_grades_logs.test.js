'use strict';

/**
 * Hồi quy cho nhóm lỗi tiền và dữ liệu (kiểm thử 30/12/2026):
 * doanh thu theo chi nhánh, hủy bút toán, đáp án trắc nghiệm, quyền chấm điểm, quyền xem nhật ký.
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
const Assignment = require('../../models/Assignment');
const Branch = require('../../models/Branch');
const LedgerEntry = require('../../models/LedgerEntry');
const LessonQuiz = require('../../models/LessonQuiz');
const Student = require('../../models/Student');
const Submission = require('../../models/Submission');
const SystemLog = require('../../models/SystemLog');
const Teacher = require('../../models/Teacher');
const { toSingleBranchId } = require('../../middleware/branchAccessHelper');
const { SYSTEM_LOG_VISIBLE_ACTIONS } = require('../../constants/systemLogActions');

const hasTestDb = /\/(test_[^/?]*|[^/?]*_test)(\?|$)/i.test(String(process.env.TEST_DATABASE_URI || ''));
const oid = () => new mongoose.Types.ObjectId();

test('toSingleBranchId nhận ObjectId và chuỗi, không nhầm với toán tử lọc', () => {
  const id = oid();
  assert.equal(toSingleBranchId(id), String(id));
  assert.equal(toSingleBranchId(String(id)), String(id));
  assert.equal(toSingleBranchId({ $in: [id] }), null);
  assert.equal(toSingleBranchId(null), null);
});

test('tiền, điểm, đáp án và nhật ký đúng phạm vi', {
  timeout: 60000,
  skip: hasTestDb ? false : 'TEST_DATABASE_URI (test_* or *_test DB) not set',
}, async (t) => {
  process.env.NODE_ENV = 'test';
  await mongoose.connect(assertTestDatabaseEnvironment(process.env).uri, { serverSelectionTimeoutMS: 5000 });

  const tag = crypto.randomBytes(4).toString('hex');
  const course = `Khóa ${tag}`;
  const [bA, bB, stA, stB, stNone, tA, tB, sA, sB] = Array.from({ length: 9 }, oid);
  const phone = (() => { let n = Number(`9${Date.now()}`.slice(-8)); return () => `09${String(n++).slice(-8)}`; })();
  const person = (_id, extra) => {
    const p = phone();
    return { _id, name: `P ${tag}`, phone: p, zalo: p, password: 'x', tokenVersion: 0, status: 'active', createdAt: new Date(), ...extra };
  };
  const staffPerms = ['manage_students', 'manage_finance', 'view_branch_revenue', 'view_logs'];
  const enrol = (teacherId) => ({ course, teacherId, enrollments: [{ _id: oid(), courseName: course, teacherId, status: 'active' }] });

  // Ghi thẳng collection: chỉ cần dữ liệu phân quyền, không chạy hook tạo tài khoản
  await Branch.collection.insertMany([
    { _id: bA, name: `A ${tag}`, code: `A${tag}` },
    { _id: bB, name: `B ${tag}`, code: `B${tag}` },
  ]);
  await Teacher.collection.insertMany([
    person(stA, { role: 'staff', adminRole: 'STAFF', branchId: bA, branchCode: `A${tag}`, permissions: staffPerms }),
    person(stB, { role: 'staff', adminRole: 'STAFF', branchId: bB, branchCode: `B${tag}`, permissions: staffPerms }),
    person(stNone, { role: 'staff', adminRole: 'STAFF', branchId: bA, branchCode: `A${tag}`, permissions: ['manage_messages'] }),
    person(tA, { role: 'teacher', branchId: bA }),
    person(tB, { role: 'teacher', branchId: bB }),
  ]);
  await Student.collection.insertMany([
    person(sA, { branchId: bA, ...enrol(tA) }),
    person(sB, { branchId: bB, ...enrol(tB) }),
  ]);
  const entry = (type, amount, branchId, extra = {}) => ({
    idempotencyKey: `${tag}:${type}:${branchId}:${amount}:${extra.source || ''}`, type, amount, branchId, status: 'posted', ecosystem: 'center', source: 'manual', postedAt: new Date(), ...extra,
  });
  const [payA, , salaryA] = await LedgerEntry.create([
    entry('payment', 1000, bA, { studentId: sA }),
    entry('payment', 5000, bB, { studentId: sB }),
    entry('salary', 300, bA),
  ]);

  const app = express();
  app.use(express.json());
  app.use('/finance', require('../../routes/financeRoutes'));
  app.use('/analytics', require('../../routes/analyticsRoutes'));
  app.use('/assignments', require('../../routes/assignmentRoutes'));
  app.use('/quizzes', require('../../routes/quizRoutes'));
  app.use('/system-logs', require('../../routes/systemLogRoutes'));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });

  const roles = new Map([[stA, 'staff'], [stB, 'staff'], [stNone, 'staff'], [tA, 'teacher'], [tB, 'teacher'], [sA, 'student'], [sB, 'student']]);
  const call = async (who, method, path, body) => {
    const token = jwt.sign({ id: String(who), role: roles.get(who), tokenVersion: 0 }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  const summary = async (who) => (await call(who, 'GET', '/finance/summary')).body.data;

  t.after(async () => {
    await new Promise((resolve) => { server.close(resolve); server.closeAllConnections?.(); });
    await Promise.all([
      Branch.deleteMany({ _id: { $in: [bA, bB] } }),
      Teacher.deleteMany({ _id: { $in: [stA, stB, stNone, tA, tB] } }),
      Student.deleteMany({ _id: { $in: [sA, sB] } }),
      LedgerEntry.deleteMany({ branchId: { $in: [bA, bB] } }),
      Assignment.deleteMany({ courseId: course }),
      Submission.deleteMany({ studentId: { $in: [sA, sB] } }),
      LessonQuiz.deleteMany({ courseName: course }),
      SystemLog.deleteMany({ message: tag }),
    ]);
    await mongoose.disconnect();
  });

  await t.test('chi nhánh chỉ thấy tiền của mình', async () => {
    assert.equal((await summary(stA)).payments, 1000);
    assert.equal((await summary(stB)).payments, 5000);
    assert.equal((await call(stA, 'GET', '/analytics/revenue')).body.data.totalRevenue, 1000);
    const lines = (await call(stA, 'GET', '/finance/ledger')).body.data;
    const items = lines.items || lines;
    assert.equal(items.length, 2);
    assert.ok(items.every((line) => String(line.branchId?._id || line.branchId) === String(bA)));
    assert.equal((await call(stA, 'GET', `/finance/summary?branchId=${bB}`)).status, 403);
  });

  await t.test('hủy bút toán đưa tổng về đúng như chưa từng ghi', async () => {
    assert.equal((await summary(stA)).profit, 700);
    assert.equal((await call(stA, 'POST', `/finance/ledger/${salaryA._id}/void`, { reason: 'nhầm' })).status, 200);
    assert.equal((await summary(stA)).profit, 1000);
    assert.equal((await call(stA, 'POST', `/finance/ledger/${payA._id}/void`, { reason: 'nhầm' })).status, 200);
    assert.equal((await summary(stA)).profit, 0);
    // Dòng đảo do phiên bản cũ để lại không được làm lệch tổng
    await LedgerEntry.create(entry('adjustment', 300, bA, { source: 'void', metadata: { direction: 'credit' } }));
    const after = await summary(stA);
    assert.equal(after.adjustments, 0);
    assert.equal(after.profit, 0);
  });

  await t.test('học viên không nhận đáp án trước khi nộp', async () => {
    const quiz = await LessonQuiz.create({
      title: tag, courseName: course, teacherId: tA, teacherName: 'GV', targetStudentIds: [sA], status: 'active',
      questions: [{ questionText: '1+1', options: ['1', '2'], correctAnswer: 1 }],
      submissions: [{ studentId: sB, answers: [1], score: 100 }],
    });
    const open = await call(sA, 'GET', `/quizzes/${quiz._id}`);
    assert.equal(open.status, 200);
    assert.equal(open.body.data.questions.length, 1);
    assert.doesNotMatch(JSON.stringify(open.body), /correctAnswer/);
    const list = await call(sA, 'GET', '/quizzes/student');
    assert.equal(list.body.data.length, 1);
    assert.equal(list.body.data[0].submissions, undefined);
  });

  await t.test('chỉ người phụ trách mới chấm, xem và xóa', async () => {
    const work = await Assignment.create({ title: tag, courseId: course, studentId: sA, teacherId: tA, deadline: new Date() });
    const sub = await Submission.create({ assignmentId: work._id, studentId: sA, submittedFileUrl: '/x.docx' });
    const grade = (who) => call(who, 'PUT', `/assignments/submissions/${sub._id}/grade`, { grade: 8 });
    const view = (who) => call(who, 'GET', `/assignments/student/${sA}/course/${encodeURIComponent(course)}`);
    const list = (who) => call(who, 'GET', `/assignments/course/${encodeURIComponent(course)}`);
    for (const who of [tB, stB, stNone]) {
      assert.equal((await grade(who)).status, 403);
      assert.equal((await view(who)).status, 403);
    }
    for (const who of [stB, stNone]) {
      assert.equal((await call(who, 'DELETE', `/assignments/${work._id}`)).status, 403);
    }
    assert.equal((await Submission.findById(sub._id).lean()).grade, null);
    assert.equal((await list(sA)).status, 403);
    assert.deepEqual((await list(tB)).body.data, []);
    assert.equal((await list(tA)).body.data[0].submissions.length, 1);
    for (const who of [tA, stA]) {
      assert.equal((await view(who)).status, 200);
      assert.equal((await grade(who)).status, 200);
    }
  });

  await t.test('nhật ký cần quyền và chỉ trong chi nhánh', async () => {
    const row = (user_id, branchCode) => ({ user_id: String(user_id), branchCode, action: SYSTEM_LOG_VISIBLE_ACTIONS[0], message: tag });
    const [, , rowB] = await SystemLog.create([row(stA, `A${tag}`), row(sA, ''), row(stB, `B${tag}`)]);
    assert.equal((await call(stNone, 'GET', '/system-logs')).status, 403);
    const seen = (await call(stA, 'GET', '/system-logs?limit=200')).body.data;
    assert.deepEqual(seen.map((l) => l.user_id).sort(), [String(stA), String(sA)].sort());
    assert.equal((await call(stA, 'DELETE', `/system-logs/${rowB._id}`)).status, 404);
    assert.equal((await call(stB, 'DELETE', `/system-logs/${rowB._id}`)).status, 200);
  });
});
