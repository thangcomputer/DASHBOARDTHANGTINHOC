'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const webhookRoutes = require('../../routes/webhookRoutes');
const Course = require('../../models/Course');
const Student = require('../../models/Student');
const PaymentSession = require('../../models/PaymentSession');
const SepayWebhookEvent = require('../../models/SepayWebhookEvent');

const STUDENT_ID = '507f1f77bcf86cd799439011';
const COURSE_ID = '507f1f77bcf86cd799439022';

function handlerOf(routePath) {
  const layer = webhookRoutes.stack.find((l) => l.route?.path === routePath && l.route.methods.post);
  return layer.route.stack.at(-1).handle;
}

async function call(routePath, req) {
  const out = { statusCode: 200, body: null };
  const res = {
    status(code) { out.statusCode = code; return this; },
    json(payload) { out.body = payload; return this; },
  };
  await handlerOf(routePath)({ headers: {}, app: { get: () => null }, ...req }, res);
  return out;
}

const lean = (doc) => ({ select: () => ({ lean: async () => doc }) });

function setup(t, { course = { _id: COURSE_ID, name: 'Excel Nâng Cao', price: 1500000 } } = {}) {
  const created = [];
  t.mock.method(Student, 'findById', () => lean({
    _id: STUDENT_ID, name: 'NGUYEN VAN A', studentCode: 'HV000123', branchId: null, branchCode: 'CS1',
  }));
  const courseQuery = t.mock.method(Course, 'findOne', () => lean(course));
  t.mock.method(PaymentSession, 'exists', async () => null);
  t.mock.method(PaymentSession, 'create', async (doc) => { created.push(doc); return doc; });
  return { created, courseQuery };
}

for (const route of ['/payment-session', '/create-session']) {
  test(`${route}: học viên không tự đặt được giá, tên khóa hay nội dung CK`, async (t) => {
    const { created, courseQuery } = setup(t);
    const out = await call(route, {
      user: { id: STUDENT_ID, role: 'student' },
      body: { ref: 'a', amount: 1000, courseId: COURSE_ID, courseName: 'Giả', studentId: 'someone-else' },
    });
    assert.equal(out.statusCode, 200);
    assert.equal(created.length, 1);
    assert.equal(created[0].amount, 1500000);
    assert.equal(created[0].courseName, 'Excel Nâng Cao');
    assert.equal(created[0].studentId, STUDENT_ID);
    assert.match(created[0].ref, /^HV000123 HOC PHI \d{5}$/);
    assert.equal(out.body.ref, created[0].ref);
    assert.equal(out.body.amount, 1500000);
    const filter = courseQuery.mock.calls[0].arguments[0];
    assert.equal(filter.status, 'published');
    assert.equal(filter.deletedAt, null);
  });
}

test('học viên được áp giá giảm còn hiệu lực', async (t) => {
  const { created } = setup(t, { course: { _id: COURSE_ID, name: 'Excel', price: 1500000, discountPercent: 20 } });
  await call('/payment-session', { user: { id: STUDENT_ID, role: 'student' }, body: { courseId: COURSE_ID } });
  assert.equal(created[0].amount, 1199000);
});

test('từ chối khóa thiếu, không bán hoặc giá 0', async (t) => {
  const { created, courseQuery } = setup(t);
  const user = { id: STUDENT_ID, role: 'student' };
  assert.equal((await call('/payment-session', { user, body: { amount: 1000, ref: 'hoc phi 123' } })).statusCode, 400);
  courseQuery.mock.mockImplementation(() => lean(null));
  assert.equal((await call('/payment-session', { user, body: { courseId: COURSE_ID } })).statusCode, 404);
  courseQuery.mock.mockImplementation(() => lean({ _id: COURSE_ID, name: 'X', price: 0 }));
  assert.equal((await call('/payment-session', { user, body: { courseId: COURSE_ID } })).statusCode, 400);
  assert.equal(created.length, 0);
});

test('giảng viên bị chặn; admin vẫn nhập được giá nhưng ref ngắn hoặc số tiền 0 bị từ chối', async (t) => {
  const { created } = setup(t);
  const body = { content: 'NGUYENVA HV000999 Nop hoc phi', amount: 900000 };
  assert.equal((await call('/create-session', { user: { id: 't1', role: 'teacher' }, body })).statusCode, 403);
  const user = { id: 'admin', role: 'admin' };
  assert.equal((await call('/create-session', { user, body: { ...body, content: 'a' } })).statusCode, 400);
  assert.equal((await call('/create-session', { user, body: { ...body, amount: 0 } })).statusCode, 400);
  assert.equal(created.length, 0);
  assert.equal((await call('/create-session', { user, body })).statusCode, 200);
  assert.equal(created[0].amount, 900000);
  assert.equal(created[0].ref, 'nguyenva hv000999 nop hoc phi');
});

test('webhook SePay không khớp phiên có số tiền 0 hoặc sai số tiền', async (t) => {
  t.mock.method(SepayWebhookEvent, 'create', async () => ({}));
  t.mock.method(SepayWebhookEvent, 'updateOne', async () => ({}));
  t.mock.method(PaymentSession, 'find', () => ({
    limit: async () => [
      { _id: '1', ref: 'chuyen', amount: 0 },
      { _id: '2', ref: 'chuyen', amount: 1000 },
    ],
  }));
  const claim = t.mock.method(PaymentSession, 'findOneAndUpdate', async () => null);
  t.mock.method(Student, 'find', () => ({ select: () => ({ limit: () => ({ lean: async () => [] }) }) }));
  const out = await call('/sepay', { body: { id: 'tx1', content: 'chuyen tien', transferAmount: 500000 } });
  assert.equal(out.statusCode, 200);
  assert.equal(claim.mock.callCount(), 0);
});
