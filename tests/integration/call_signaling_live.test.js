'use strict';

/**
 * Báo hiệu cuộc gọi qua máy chủ thật (kiểm thử 30/12/2026):
 * báo lỗi đủ mã, rớt mạng ngắn không mất cuộc gọi, nghe hoặc từ chối ở một máy thì máy khác tắt chuông.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const { assertTestDatabaseEnvironment } = require('../setup/testDatabaseGuard');

const baseUrl = process.env.TEST_API_BASE_URL || '';
const hasTestDb = /\/(test_[^/?]*|[^/?]*_test)(\?|$)/i.test(String(process.env.TEST_DATABASE_URI || ''));
let io = null;
try {
  ({ io } = require('socket.io-client'));
} catch {
  try { ({ io } = require(path.join(__dirname, '../../client/node_modules/socket.io-client'))); } catch { /* bỏ qua bài kiểm */ }
}
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('báo hiệu cuộc gọi', {
  timeout: 90000,
  skip: baseUrl && hasTestDb && io ? false : 'cần TEST_API_BASE_URL, TEST_DATABASE_URI và socket.io-client',
}, async (t) => {
  await mongoose.connect(assertTestDatabaseEnvironment(process.env).uri, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;
  const branchId = new mongoose.Types.ObjectId();
  const teacherId = new mongoose.Types.ObjectId();
  const sockets = new Set();
  const students = [];

  const tag = crypto.randomInt(1e6, 9e6);
  await db.collection('teachers').insertOne({ _id: teacherId, name: 'GV gọi', phone: `090${tag}`, role: 'teacher', status: 'active', branchId, tokenVersion: 0 });

  t.after(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await db.collection('teachers').deleteOne({ _id: teacherId });
    await db.collection('students').deleteMany({ _id: { $in: students } });
    await db.collection('schedules').deleteMany({ teacherId });
    await db.collection('callhistories').deleteMany({ $or: [{ callerId: String(teacherId) }, { peerId: String(teacherId) }] });
    await mongoose.disconnect();
  });

  const connect = (id, role) => new Promise((resolve, reject) => {
    const token = jwt.sign({ id: String(id), role, name: role, tokenVersion: 0, branchId: String(branchId) }, process.env.JWT_SECRET, { expiresIn: '10m' });
    const socket = io(baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.add(socket);
    socket.seen = [];
    socket.onAny((event, payload) => {
      if (event.startsWith('call:') && event !== 'call:history-updated') socket.seen.push({ event, ...payload });
    });
    socket.on('connect', () => { socket.emit('register', {}); setTimeout(() => resolve(socket), 400); });
    socket.on('connect_error', reject);
  });
  const got = (socket, event, reason) => socket.seen.filter((item) => item.event === event && (!reason || item.reason === reason));
  const until = async (check, label) => {
    for (let i = 0; i < 100; i += 1) {
      if (check()) return;
      await wait(50);
    }
    assert.fail(`Quá 5 giây chưa thấy: ${label}`);
  };
  // Mỗi tình huống dùng một học viên riêng và giảng viên gọi
  const newStudent = async () => {
    const _id = new mongoose.Types.ObjectId();
    students.push(_id);
    await db.collection('students').insertOne({ _id, name: 'HV gọi', phone: `091${tag + students.length}`, status: 'Đang học', branchId, teacherId, assignedTeacherId: teacherId, tokenVersion: 0 });
    await db.collection('schedules').insertOne({ teacherId, studentId: _id, date: new Date(), status: 'scheduled', branchId });
    return { id: _id, conversationId: [`student_${_id}`, `teacher_${teacherId}`].sort().join('__') };
  };
  const invite = (caller, conversationId) => {
    const call = { callId: `call-${crypto.randomUUID()}`, conversationId };
    caller.emit('call:invite', { ...call, callType: 'audio', participantName: 'HV' });
    return call;
  };
  const answeredCall = async (caller, callee, conversationId) => {
    const call = invite(caller, conversationId);
    await until(() => got(callee, 'call:incoming').length, 'đổ chuông');
    callee.emit('call:accept', call);
    await until(() => got(caller, 'call:accepted').length, 'đã nghe');
    return call;
  };

  await t.test('người nhận ngoại tuyến: báo lỗi có đủ mã cuộc gọi', async () => {
    const student = await newStudent();
    const teacher = await connect(teacherId, 'teacher');
    const call = invite(teacher, student.conversationId);
    await until(() => got(teacher, 'call:error').length, 'báo ngoại tuyến');
    const [error] = got(teacher, 'call:error');
    assert.equal(error.code, 'USER_OFFLINE');
    assert.equal(error.callId, call.callId);
    assert.equal(error.conversationId, call.conversationId);
    teacher.disconnect();
  });

  await t.test('nghe ở máy A: máy B tắt chuông và không phá được cuộc gọi', async () => {
    const student = await newStudent();
    const [teacher, a, b] = await Promise.all([connect(teacherId, 'teacher'), connect(student.id, 'student'), connect(student.id, 'student')]);
    const call = await answeredCall(teacher, a, student.conversationId);
    await until(() => got(b, 'call:ended', 'answered_elsewhere').length, 'máy B tắt chuông');
    assert.equal(got(a, 'call:ended').length, 0);
    b.emit('call:accept', call);
    b.emit('call:end', call);
    await until(() => got(b, 'call:error').length, 'máy B bị từ chối');
    b.disconnect();
    await wait(400);
    assert.equal(got(teacher, 'call:ended').length, 0);
    a.emit('call:end', call);
    await until(() => got(teacher, 'call:ended', 'ended').length, 'kết thúc từ máy A');
    a.disconnect(); teacher.disconnect();
  });

  await t.test('từ chối ở máy A: máy B tắt chuông', async () => {
    const student = await newStudent();
    const [teacher, a, b] = await Promise.all([connect(teacherId, 'teacher'), connect(student.id, 'student'), connect(student.id, 'student')]);
    const call = invite(teacher, student.conversationId);
    await until(() => got(a, 'call:incoming').length && got(b, 'call:incoming').length, 'hai máy đổ chuông');
    a.emit('call:reject', call);
    await until(() => got(b, 'call:ended', 'declined').length, 'máy B tắt chuông');
    assert.equal(got(teacher, 'call:rejected').length, 1);
    a.disconnect(); b.disconnect(); teacher.disconnect();
  });

  await t.test('rớt mạng rồi nối lại: cuộc gọi còn, tin không mất', async () => {
    const student = await newStudent();
    const [teacher, a] = await Promise.all([connect(teacherId, 'teacher'), connect(student.id, 'student')]);
    const call = await answeredCall(teacher, a, student.conversationId);
    a.disconnect();
    await wait(300);
    teacher.emit('call:offer', { ...call, description: { type: 'offer', sdp: 'v=0' } });
    await wait(700);
    const back = await connect(student.id, 'student');
    assert.equal(got(back, 'call:offer').length, 0);
    back.emit('call:resume', call);
    await until(() => got(back, 'call:offer').length === 1, 'nhận tin đã giữ lại');
    assert.equal(got(teacher, 'call:ended').length, 0);
    back.emit('call:answer', { ...call, description: { type: 'answer', sdp: 'v=0' } });
    await until(() => got(teacher, 'call:answer').length === 1, 'trả lời sau khi nối lại');
    teacher.emit('call:end', call);
    await until(() => got(back, 'call:ended').length, 'kết thúc');
    back.disconnect(); teacher.disconnect();
  });

  await t.test('người gọi rớt mạng khi đang đổ chuông vẫn nhận được trả lời', async () => {
    const student = await newStudent();
    const [teacher, a] = await Promise.all([connect(teacherId, 'teacher'), connect(student.id, 'student')]);
    const call = invite(teacher, student.conversationId);
    await until(() => got(a, 'call:incoming').length, 'đổ chuông');
    teacher.disconnect();
    await wait(300);
    a.emit('call:accept', call);
    const back = await connect(teacherId, 'teacher');
    back.emit('call:resume', call);
    await until(() => got(back, 'call:accepted').length, 'biết đã được nghe');
    back.emit('call:end', call);
    await until(() => got(a, 'call:ended').length, 'kết thúc');
    a.disconnect(); back.disconnect();
  });

  await t.test('không quay lại: kết thúc sau thời gian chờ, và người ngoài không chiếm được', async () => {
    const student = await newStudent();
    const outsider = await newStudent();
    const [teacher, a, x] = await Promise.all([connect(teacherId, 'teacher'), connect(student.id, 'student'), connect(outsider.id, 'student')]);
    const call = await answeredCall(teacher, a, student.conversationId);
    a.disconnect();
    x.emit('call:resume', call);
    await until(() => got(x, 'call:error').length, 'người ngoài bị từ chối');
    await wait(10_000);
    assert.equal(got(teacher, 'call:ended').length, 0);
    await wait(3_000);
    await until(() => got(teacher, 'call:ended', 'disconnected').length, 'kết thúc khi quá hạn');
    const late = await connect(student.id, 'student');
    late.emit('call:resume', call);
    await until(() => got(late, 'call:error').length, 'cuộc gọi không còn');
    assert.equal(got(late, 'call:error')[0].code, 'CALL_NOT_AVAILABLE');
    late.disconnect(); teacher.disconnect(); x.disconnect();
  });
});
