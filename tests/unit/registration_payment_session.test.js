'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const webhookRoutes = require('../../routes/webhookRoutes');
const registration = require('../../services/registrationPaymentService');
const Branch = require('../../models/Branch');
const Course = require('../../models/Course');
const PaymentSession = require('../../models/PaymentSession');
const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');

const COURSE_ID = '507f1f77bcf86cd799439022';
const BRANCH_ID = '507f1f77bcf86cd799439033';
const INPUT = { name: 'nguyễn  văn a', age: '20', gender: 'male', phone: '0912 345 678', courseId: COURSE_ID, branchId: BRANCH_ID };

function setup(t, { student = null, teacher = null } = {}) {
  const lean = (value) => ({ select: () => ({ lean: async () => value }) });
  t.mock.method(Course, 'findOne', () => lean({ _id: COURSE_ID, name: 'Excel', price: 1500000 }));
  t.mock.method(Branch, 'findOne', () => lean({ _id: BRANCH_ID, code: 'CS1' }));
  t.mock.method(Branch, 'exists', async () => ({ _id: BRANCH_ID }));
  // Vừa await trực tiếp (findStudentByPhone) vừa .select().lean() (assertUniqueContact)
  t.mock.method(Student, 'findOne', () => Object.assign(Promise.resolve(student), lean(student)));
  t.mock.method(Teacher, 'findOne', () => lean(teacher));
  const created = [];
  t.mock.method(PaymentSession, 'create', async (doc) => { created.push(doc); return doc; });
  return created;
}

test('đăng ký công khai: giá, tên khóa, nội dung CK do server quyết định', async (t) => {
  const created = setup(t);
  const out = await registration.createRegistrationSession({ ...INPUT, amount: 1000, ref: 'hack', studentId: 'x' });
  assert.equal(created.length, 1);
  assert.equal(out.amount, 1500000);
  assert.equal(out.courseName, 'Excel');
  assert.equal(out.studentId, null);
  assert.equal(out.studentName, 'NGUYỄN VĂN A');
  assert.deepEqual(out.registration, { phone: '0912345678', age: 20, gender: 'male' });
  assert.match(out.ref, /^DK[A-Z0-9]{10}$/);
  assert.match(out.sessionId, /^reg_[0-9a-f]{32}$/);
});

test('đăng ký công khai: từ chối số đang có tài khoản học, số nhân viên và dữ liệu sai', async (t) => {
  const active = { enrollments: [{ courseName: 'Word', status: 'active' }] };
  let created = setup(t, { student: active });
  await assert.rejects(registration.createRegistrationSession(INPUT), { status: 409, code: 'ACCOUNT_ALREADY_EXISTS' });
  t.mock.restoreAll();
  created = setup(t, { teacher: { name: 'Bí Mật', role: 'teacher' } });
  await assert.rejects(registration.createRegistrationSession(INPUT), (err) => {
    assert.equal(err.status, 409);
    assert.doesNotMatch(err.message, /Bí Mật/);
    return true;
  });
  await assert.rejects(registration.createRegistrationSession({ ...INPUT, phone: '123' }), { status: 400 });
  await assert.rejects(registration.createRegistrationSession({ ...INPUT, age: '5' }), { status: 400 });
  await assert.rejects(registration.createRegistrationSession({ ...INPUT, branchId: '' }), { status: 400 });
  assert.equal(created.length, 0);
});

test('học viên đã hủy khóa được đăng ký lại vào đúng hồ sơ cũ', async (t) => {
  setup(t, { student: { _id: 's1', enrollments: [{ courseName: 'Word', status: 'cancelled' }] } });
  assert.equal((await registration.createRegistrationSession(INPUT)).studentId, 's1');
});

test('tách mã đăng ký từ nội dung ngân hàng, kể cả khi bị dính chữ', () => {
  assert.ok(registration.extractRegistrationRefs('mbvcb.123 xdkabcdefgh23 ct tu').includes('DKABCDEFGH23'));
  assert.deepEqual(registration.extractRegistrationRefs('HV000123 HOC PHI 12345'), []);
});

test('trạng thái chỉ báo paid khi khóa học đã được mở', async (t) => {
  let enrolled = null;
  t.mock.method(PaymentSession, 'findOne', () => ({
    select: () => ({ lean: async () => ({ status: 'paid', createdAt: new Date() }) }),
  }));
  t.mock.method(Student, 'exists', async () => enrolled);
  assert.equal((await registration.getRegistrationStatus('reg_1', 900000)).status, 'pending');
  enrolled = { _id: 's1' };
  assert.equal((await registration.getRegistrationStatus('reg_1', 900000)).status, 'paid');
});

test('chỉ hai route đăng ký là công khai; tạo phiên có giới hạn tần suất', () => {
  const routes = webhookRoutes.stack.filter((l) => l.route).map((l) => l.route);
  const stackOf = (path) => routes.find((r) => r.path === path).stack;
  assert.equal(stackOf('/registration-session').length, 2);
  assert.ok(stackOf('/payment-session').length > 2);
  assert.ok(stackOf('/payment-session/:id').length > 1);
});
