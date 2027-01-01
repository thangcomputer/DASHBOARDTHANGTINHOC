'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const webhookRoutes = require('../../routes/webhookRoutes');
const Course = require('../../models/Course');
const Student = require('../../models/Student');
const LedgerEntry = require('../../models/LedgerEntry');
const PaymentSession = require('../../models/PaymentSession');
const SepayWebhookEvent = require('../../models/SepayWebhookEvent');

const STUDENT_ID = '507f1f77bcf86cd799439011';
const COURSE_ID = '507f1f77bcf86cd799439022';
const BODY = { id: 'tx-1', content: 'HV000123 HOC PHI 12345', transferAmount: 1500000 };

async function send(body = BODY) {
  const layer = webhookRoutes.stack.find((l) => l.route?.path === '/sepay');
  const out = { statusCode: 200, body: null };
  const res = {
    status(code) { out.statusCode = code; return this; },
    json(payload) { out.body = payload; return this; },
  };
  await layer.route.stack.at(-1).handle({ body, headers: {}, ip: '', app: { get: () => null } }, res);
  return out;
}

/** DB giả tối thiểu: 1 giao dịch, 1 phiên, 1 học viên, sổ cái theo idempotencyKey. */
function fakeDb(t) {
  const db = {
    event: null,
    session: {
      _id: 's1', sessionId: 'ps_1', ref: 'HV000123 HOC PHI 12345', amount: 1500000, status: 'pending',
      kind: 'tuition', studentId: STUDENT_ID, courseId: COURSE_ID, courseName: 'Excel',
    },
    enrollments: [],
    ledger: new Map(),
    failSave: false,
    failLedger: false,
    codeMatchCalls: 0,
  };
  t.mock.method(SepayWebhookEvent, 'create', async (doc) => {
    if (db.event) throw Object.assign(new Error('dup'), { code: 11000 });
    db.event = { matched: false, sessionId: '', ...doc };
  });
  t.mock.method(SepayWebhookEvent, 'findOne', () => ({ select: () => ({ lean: async () => db.event }) }));
  t.mock.method(SepayWebhookEvent, 'findOneAndUpdate', async (_f, u) => {
    if (db.event.matched || (db.event.leaseUntil && db.event.leaseUntil > new Date())) return null;
    return Object.assign(db.event, u.$set);
  });
  t.mock.method(SepayWebhookEvent, 'updateOne', async (_f, u) => Object.assign(db.event, u.$set));
  t.mock.method(PaymentSession, 'findOne', async (f) => (
    f.sessionId === db.session.sessionId
      && (['pending', 'expired'].includes(db.session.status) || db.session.gatewayTxnId === f.$or[1].gatewayTxnId)
      ? { ...db.session } : null));
  t.mock.method(PaymentSession, 'find', () => ({
    limit: async () => (db.session.status === 'pending' ? [{ ...db.session }] : []),
  }));
  t.mock.method(PaymentSession, 'findOneAndUpdate', async (_f, u) => ({ ...Object.assign(db.session, u.$set) }));
  t.mock.method(PaymentSession, 'findByIdAndUpdate', async (_id, u) => Object.assign(db.session, u.$set));
  t.mock.method(Course, 'findById', () => ({ select: () => ({ lean: async () => ({ totalSessions: 10 }) }) }));
  t.mock.method(Student, 'findById', async () => ({
    _id: STUDENT_ID,
    enrollments: [...db.enrollments],
    async save() {
      if (db.failSave) throw new Error('mongo down');
      db.enrollments = this.enrollments.map((e, i) => ({ _id: `enr${i}`, ...e }));
      this.enrollments = db.enrollments;
    },
  }));
  t.mock.method(Student, 'find', () => {
    db.codeMatchCalls += 1;
    return { select: () => ({ limit: () => ({ lean: async () => [] }) }) };
  });
  t.mock.method(LedgerEntry, 'create', async (doc) => {
    if (db.failLedger) throw new Error('ledger down');
    if (db.ledger.has(doc.idempotencyKey)) throw Object.assign(new Error('dup'), { code: 11000 });
    const entry = { _id: 'l1', ...doc };
    db.ledger.set(doc.idempotencyKey, entry);
    return entry;
  });
  t.mock.method(LedgerEntry, 'findOne', async (f) => db.ledger.get(f.idempotencyKey) || null);
  return db;
}

test('lỗi mở khóa học: trả 500, không ghi sổ, gửi lại thì xử lý xong kể cả khi phiên đã hết hạn', async (t) => {
  const db = fakeDb(t);
  db.failSave = true;
  const first = await send();
  assert.equal(first.statusCode, 500);
  assert.equal(first.body.success, false);
  assert.equal(db.ledger.size, 0);
  assert.equal(db.event.matched, false);
  assert.equal(db.codeMatchCalls, 0, 'không được rơi xuống khớp theo mã học viên');

  db.failSave = false;
  db.session.status = 'expired';
  const second = await send();
  assert.equal(second.statusCode, 200);
  assert.equal(db.enrollments.length, 1);
  assert.equal(db.ledger.size, 1);
  assert.equal(db.event.matched, true);
  assert.equal(db.session.status, 'paid');

  const third = await send();
  assert.equal(third.body.duplicate, true);
  assert.equal(db.enrollments.length, 1);
});

test('lỗi ghi sổ sau khi đã mở khóa: gửi lại không tạo trùng enrollment', async (t) => {
  const db = fakeDb(t);
  db.failLedger = true;
  assert.equal((await send()).statusCode, 500);
  assert.equal(db.enrollments.length, 1);
  db.failLedger = false;
  assert.equal((await send()).statusCode, 200);
  assert.equal(db.enrollments.length, 1);
  assert.equal(db.ledger.size, 1);
  assert.equal([...db.ledger.values()][0].enrollmentId, 'enr0');
});

test('process chết giữa chừng: đang giữ lease thì 503, hết lease thì chạy tiếp', async (t) => {
  const db = fakeDb(t);
  db.event = { matched: false, sessionId: 'ps_1', leaseUntil: new Date(Date.now() + 30000) };
  Object.assign(db.session, { status: 'paid', gatewayTxnId: 'tx-1' });
  assert.equal((await send()).statusCode, 503);
  assert.equal(db.enrollments.length, 0);
  db.event.leaseUntil = new Date(Date.now() - 1);
  assert.equal((await send()).statusCode, 200);
  assert.equal(db.enrollments.length, 1);
  assert.equal(db.event.matched, true);
});

test('giao dịch không liên quan vẫn trả 200 để SePay không gửi lại', async (t) => {
  const db = fakeDb(t);
  const out = await send({ id: 'tx-9', content: 'tien an trua', transferAmount: 50000 });
  assert.equal(out.statusCode, 200);
  assert.equal(out.body.success, true);
  assert.equal(db.event.matched, false);
  assert.equal(db.event.leaseUntil, null);
});
