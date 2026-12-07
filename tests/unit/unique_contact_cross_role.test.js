'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Student = require('../../models/Student');
const Teacher = require('../../models/Teacher');
const { assertUniqueContact } = require('../../utils/uniqueContact');
const authRouter = require('../../routes/authRoutes');

function stubQuery(result) {
  return {
    select() { return this; },
    limit() { return this; },
    lean() { return Promise.resolve(result); },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
}

test('assertUniqueContact rejects MASTER_ADMIN_PHONE and MASTER_ADMIN_EMAIL', async () => {
  const prevPhone = process.env.MASTER_ADMIN_PHONE;
  const prevEmail = process.env.MASTER_ADMIN_EMAIL;
  process.env.MASTER_ADMIN_PHONE = '0935758462';
  process.env.MASTER_ADMIN_EMAIL = 'admin@thangtinhoc.vn';

  const origStudentFindOne = Student.findOne;
  const origTeacherFindOne = Teacher.findOne;
  Student.findOne = () => stubQuery(null);
  Teacher.findOne = () => stubQuery(null);

  try {
    await assert.rejects(
      () => assertUniqueContact({ phone: '0935758462' }),
      (err) => err.status === 409 && /Admin/i.test(err.message),
    );
    await assert.rejects(
      () => assertUniqueContact({ phone: '+84935758462' }),
      (err) => err.status === 409 && /Admin/i.test(err.message),
    );
    await assert.rejects(
      () => assertUniqueContact({ email: 'ADMIN@thangtinhoc.vn' }),
      (err) => err.status === 409 && /Admin/i.test(err.message),
    );
    await assert.equal(
      await assertUniqueContact({ phone: '0911222333', email: 'new@example.com' }),
      true,
    );
  } finally {
    Student.findOne = origStudentFindOne;
    Teacher.findOne = origTeacherFindOne;
    if (prevPhone === undefined) delete process.env.MASTER_ADMIN_PHONE;
    else process.env.MASTER_ADMIN_PHONE = prevPhone;
    if (prevEmail === undefined) delete process.env.MASTER_ADMIN_EMAIL;
    else process.env.MASTER_ADMIN_EMAIL = prevEmail;
  }
});

test('assertUniqueContact labels admin/staff conflicts accurately and checks email case-insensitively', async () => {
  const origStudentFindOne = Student.findOne;
  const origTeacherFindOne = Teacher.findOne;

  Student.findOne = () => stubQuery(null);
  Teacher.findOne = (q) => {
    if (q?.email instanceof RegExp && q.email.test('boss@thangtinhoc.vn')) {
      return stubQuery({ name: 'Admin A', email: 'Boss@thangtinhoc.vn', role: 'admin' });
    }
    return stubQuery(null);
  };

  try {
    await assert.rejects(
      () => assertUniqueContact({ email: 'boss@thangtinhoc.vn' }),
      (err) => err.status === 409 && err.message.includes('quản trị viên'),
    );
  } finally {
    Student.findOne = origStudentFindOne;
    Teacher.findOne = origTeacherFindOne;
  }
});

test('lookupUserByPhone and lookupUserByEmail fail closed for MASTER_ADMIN and cross-role duplicates', async () => {
  const prevPhone = process.env.MASTER_ADMIN_PHONE;
  const prevEmail = process.env.MASTER_ADMIN_EMAIL;
  process.env.MASTER_ADMIN_PHONE = '0935758462';
  process.env.MASTER_ADMIN_EMAIL = 'admin@thangtinhoc.vn';

  const origStudentFind = Student.find;
  const origTeacherFind = Teacher.find;

  // Simulate duplicate email existing in both Student and Teacher
  Student.find = () => stubQuery([{ _id: 's1', email: 'dup@gmail.com' }]);
  Teacher.find = () => stubQuery([{ _id: 't1', email: 'dup@gmail.com', role: 'teacher' }]);

  try {
    assert.equal(await authRouter._test.lookupUserByPhone('0935758462', 'student'), null);
    assert.equal(await authRouter._test.lookupUserByPhone('0935758462', 'teacher'), null);
    assert.equal(await authRouter._test.lookupUserByEmail('admin@thangtinhoc.vn', 'student'), null);
    assert.equal(await authRouter._test.lookupUserByEmail('dup@gmail.com', 'student'), null);
    assert.equal(await authRouter._test.lookupUserByEmail('dup@gmail.com', 'teacher'), null);

    // Admin stored in Teacher collection cannot log in as teacher via email
    Student.find = () => stubQuery([]);
    Teacher.find = () => stubQuery([{ _id: 'a1', email: 'staff@thangtinhoc.vn', role: 'admin' }]);
    assert.equal(await authRouter._test.lookupUserByEmail('staff@thangtinhoc.vn', 'teacher'), null);

    // Student with phone saved in zalo (e.g. Gmail-registered student updating profile) resolves via lookupUserByPhone
    let seenStudentQuery = null;
    Student.find = (q) => {
      seenStudentQuery = q;
      return stubQuery([{ _id: 's_zalo', zalo: '0945353454', email: 'thuong@gmail.com' }]);
    };
    Teacher.find = () => stubQuery([]);
    const foundZalo = await authRouter._test.lookupUserByPhone('0945353454', 'student');
    assert.equal(foundZalo?.user?._id, 's_zalo');
    assert.ok(
      Array.isArray(seenStudentQuery?.$or)
        && seenStudentQuery.$or.some((c) => c.phone)
        && seenStudentQuery.$or.some((c) => c.zalo),
      'findPhoneMatches must query both phone and zalo fields',
    );
  } finally {
    Student.find = origStudentFind;
    Teacher.find = origTeacherFind;
    if (prevPhone === undefined) delete process.env.MASTER_ADMIN_PHONE;
    else process.env.MASTER_ADMIN_PHONE = prevPhone;
    if (prevEmail === undefined) delete process.env.MASTER_ADMIN_EMAIL;
    else process.env.MASTER_ADMIN_EMAIL = prevEmail;
  }
});

test('assertUniqueContact and auth lookups ignore soft-deleted records (deletedAt: null)', async () => {
  const origStudentFindOne = Student.findOne;
  const origTeacherFindOne = Teacher.findOne;
  const origStudentFind = Student.find;
  const origTeacherFind = Teacher.find;

  const findOneQueries = [];
  const findQueries = [];
  Student.findOne = (q) => { findOneQueries.push({ role: 'student', q }); return stubQuery(null); };
  Teacher.findOne = (q) => { findOneQueries.push({ role: 'teacher', q }); return stubQuery(null); };
  Student.find = (q) => {
    findQueries.push({ role: 'student', q });
    return stubQuery([{ _id: 's_new', phone: '0967326783', email: 'vui@example.com' }]);
  };
  Teacher.find = (q) => {
    findQueries.push({ role: 'teacher', q });
    return stubQuery([]);
  };

  try {
    assert.equal(await assertUniqueContact({ phone: '0967326783', email: 'vui@example.com' }), true);
    assert.equal(findOneQueries.length, 4);
    for (const entry of findOneQueries) {
      assert.equal(entry.q?.deletedAt, null, `${entry.role} unique contact query must filter deletedAt: null`);
    }

    const byPhone = await authRouter._test.lookupUserByPhone('0967326783', 'student');
    assert.equal(byPhone?.user?._id, 's_new');
    const byEmail = await authRouter._test.lookupUserByEmail('vui@example.com', 'student');
    assert.equal(byEmail?.user?._id, 's_new');
    assert.equal(findQueries.length, 4);
    for (const entry of findQueries) {
      assert.equal(entry.q?.deletedAt, null, `${entry.role} auth query must filter deletedAt: null`);
    }
  } finally {
    Student.findOne = origStudentFindOne;
    Teacher.findOne = origTeacherFindOne;
    Student.find = origStudentFind;
    Teacher.find = origTeacherFind;
  }
});

