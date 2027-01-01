'use strict';
/**
 * Tạo 12 tài khoản kiểm thử (2 chi nhánh) qua API của một máy chủ THỬ đang chạy.
 * Chỉ chạy khi cơ sở dữ liệu có tên bắt đầu bằng "test_" và nằm trên máy này.
 *
 *   QA_API=http://127.0.0.1:5095 QA_DB=mongodb://127.0.0.1:27017/test_lms_qa QA_JWT_SECRET=<JWT_SECRET của máy chủ thử> node scripts/seed_12_tai_khoan_kiem_thu.cjs
 *
 * Chạy lại nhiều lần không tạo trùng.
 */
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const API = process.env.QA_API || 'http://127.0.0.1:5095';
const DB = process.env.QA_DB || 'mongodb://127.0.0.1:27017/test_lms_qa';
const SECRET = process.env.QA_JWT_SECRET || '';
const PASSWORD = 'KiemThu@2026';

const BRANCHES = [
  { code: 'CNT1', name: 'Chi nhánh Kiểm thử 1' },
  { code: 'CNT2', name: 'Chi nhánh Kiểm thử 2' },
];
const COURSES = [
  { name: 'Khóa Word (kiểm thử)', price: 1200000, totalSessions: 12 },
  { name: 'Khóa Excel (kiểm thử)', price: 1500000, totalSessions: 12 },
  { name: 'Tin học văn phòng tổng hợp (kiểm thử)', price: 2500000, totalSessions: 24 },
];
// Môn phụ trách: phân công giảng viên chỉ chạy khi môn của khóa khớp môn của giảng viên.
const SUBJECTS = [
  { id: 'word', label: 'Word', minutes: 30 },
  { id: 'excel', label: 'Excel', minutes: 30 },
  { id: 'powerpoint', label: 'PowerPoint', minutes: 30 },
];
const COURSE_SUBJECTS = [['word'], ['excel'], ['powerpoint']];
const TEACHER_SUBJECTS = [['word'], ['word', 'excel'], ['powerpoint']];
const BRANCH_ADMIN_PERMISSIONS = [
  'manage_students', 'manage_schedule', 'manage_finance', 'manage_messages', 'view_logs',
  'view_teachers', 'manage_teachers', 'view_branch_revenue', 'view_evaluations',
];
const STAFF = [
  { name: 'ADMIN_CN_01', phone: '0900001401', adminRole: 'STAFF', branch: 0, permissions: BRANCH_ADMIN_PERMISSIONS },
  { name: 'ADMIN_CN_02', phone: '0900001402', adminRole: 'STAFF', branch: 1, permissions: BRANCH_ADMIN_PERMISSIONS },
  { name: 'SUPPORT_IT_01', phone: '0900001501', adminRole: 'SUPPORT' },
];
const TEACHERS = [
  { name: 'GV_TEST_01', phone: '0900001101', specialty: 'Word', branch: 0 },
  { name: 'GV_TEST_02', phone: '0900001102', specialty: 'Excel', branch: 0 },
  { name: 'GV_TEST_03', phone: '0900001103', specialty: 'PowerPoint', branch: 1 },
];
const STUDENTS = [
  { name: 'HV_TT_01', phone: '0900001201', course: 0, teacher: 0, branch: 0 },
  { name: 'HV_TT_02', phone: '0900001202', course: 1, teacher: 1, branch: 0 },
  { name: 'HV_TT_03', phone: '0900001203', course: 2, teacher: 2, branch: 1 },
];
const FREE = [
  { name: 'HV_FREE_01', phone: '0900001301' },
  { name: 'HV_FREE_02', phone: '0900001302' },
  { name: 'HV_FREE_03', phone: '0900001303' },
];

function assertScratch() {
  const url = new URL(DB);
  if (!/^(127\.0\.0\.1|localhost)$/.test(url.hostname) || !/^\/test_/.test(url.pathname)) {
    throw new Error('Từ chối: chỉ chạy trên cơ sở dữ liệu test_* ở máy này.');
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(API)) throw new Error('Từ chối: máy chủ phải ở máy này.');
  if (!SECRET) throw new Error('Thiếu QA_JWT_SECRET.');
}

async function main() {
  assertScratch();
  await mongoose.connect(DB);
  const db = mongoose.connection.db;
  const settings = await db.collection('systemsettings').findOne({ _key: 'main' });
  const token = jwt.sign({ id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN', name: 'Admin thử', tokenVersion: settings?.adminTokenVersion || 0 }, SECRET, { expiresIn: '1h', audience: 'internal' });
  const post = async (path, body, auth = true, method = 'POST') => {
    const res = await fetch(`${API}/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', origin: process.env.QA_ORIGIN || 'http://127.0.0.1:5199', ...(auth ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${path} ${body.name || ''}: ${res.status} ${json.message || ''}`);
    return json.data;
  };
  const ensure = async (collection, query, create) => {
    const found = await db.collection(collection).findOne(query);
    if (found) return String(found._id);
    await create();
    const made = await db.collection(collection).findOne(query);
    if (!made) throw new Error(`Không tạo được ${JSON.stringify(query)}`);
    return String(made._id);
  };

  const branches = [];
  for (const b of BRANCHES) branches.push(await ensure('branches', { code: b.code }, () => post('/branches', { ...b, address: 'Địa chỉ thử' })));
  const courses = [];
  for (const c of COURSES) courses.push(await ensure('courses', { name: c.name }, () => post('/courses', { ...c, description: 'Khóa dùng để kiểm thử' })));
  for (const s of STAFF) {
    const { branch, ...body } = s;
    await ensure('teachers', { phone: s.phone }, () => post('/staff', { ...body, password: PASSWORD, ...(branch != null ? { branchId: branches[branch], branchCode: BRANCHES[branch].code } : {}) }));
  }
  const teachers = [];
  for (const t of TEACHERS) {
    teachers.push(await ensure('teachers', { phone: t.phone }, () => post('/teachers', {
      name: t.name, phone: t.phone, password: PASSWORD, specialty: t.specialty, status: 'active', branchId: branches[t.branch], branchCode: BRANCHES[t.branch].code, baseSalaryPerSession: 100000, age: 30,
    })));
  }
  const known = (settings?.examSubjectsCustomRaw || []).map((x) => x.id);
  for (const x of SUBJECTS) if (!known.includes(x.id)) await post('/settings/exam-subjects', x);
  for (let i = 0; i < courses.length; i += 1) await post(`/courses/${courses[i]}`, { ...COURSES[i], examSubjects: COURSE_SUBJECTS[i] }, true, 'PUT');
  for (let i = 0; i < teachers.length; i += 1) await post(`/teachers/${teachers[i]}`, { subjectIds: TEACHER_SUBJECTS[i] }, true, 'PUT');
  for (const s of STUDENTS) {
    await ensure('students', { phone: s.phone }, () => post('/students', {
      name: s.name, phone: s.phone, zalo: s.phone, password: PASSWORD, age: 20, courseId: courses[s.course], course: COURSES[s.course].name, price: COURSES[s.course].price, branchId: branches[s.branch], branchCode: BRANCHES[s.branch].code, teacherId: teachers[s.teacher],
    }));
  }
  // Học viên trung tâm luôn được cấp mật khẩu ban đầu là số điện thoại, nên đổi qua đúng chức năng đổi mật khẩu.
  for (const s of STUDENTS) {
    const login = (password) => fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: process.env.QA_ORIGIN || 'http://127.0.0.1:5199' },
      body: JSON.stringify({ phone: s.phone, password, role: 'student', deviceId: `seed-${s.phone}`, forceLogin: true }),
    });
    const first = await login(s.phone);
    if (!first.ok) continue; // đã đổi ở lần chạy trước
    const json = await first.json();
    const own = json.data?.accessToken || json.data?.user?.accessToken || json.accessToken;
    const changed = await fetch(`${API}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: process.env.QA_ORIGIN || 'http://127.0.0.1:5199', authorization: `Bearer ${own}` },
      body: JSON.stringify({ currentPassword: s.phone, oldPassword: s.phone, newPassword: PASSWORD, confirmPassword: PASSWORD }),
    });
    if (!changed.ok) throw new Error(`Đổi mật khẩu ${s.name}: ${changed.status} ${(await changed.json().catch(() => ({}))).message || ''}`);
  }
  for (const f of FREE) await ensure('students', { phone: f.phone }, () => post('/auth/register-free', { ...f, age: 20, password: PASSWORD }, false));

  console.log(`Đã có đủ tài khoản trong ${mongoose.connection.name}. Mật khẩu chung: ${PASSWORD}`);
  for (const row of [...TEACHERS, ...STUDENTS, ...FREE, ...STAFF]) console.log(`  ${row.name.padEnd(14)} ${row.phone}`);
  await mongoose.disconnect();
}

main().catch((err) => { console.error(err.message); process.exit(1); });
