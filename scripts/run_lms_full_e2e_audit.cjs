'use strict';

require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { io: ioClient } = require('socket.io-client');

const BASE = 'http://127.0.0.1:5000/api';
const SOCKET_URL = 'http://127.0.0.1:5000';
const BACKUP_DIR = path.resolve(__dirname, '../backups/pre-reset-2026-12-04');

const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Schedule = require('../models/Schedule');
const ScheduleHistory = require('../models/ScheduleHistory');
const Message = require('../models/Message');
const Invoice = require('../models/Invoice');
const LedgerEntry = require('../models/LedgerEntry');
const PaymentSession = require('../models/PaymentSession');
const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');
const GiaSuTinHoc24hClassPurchaseLog = require('../models/GiaSuTinHoc24hClassPurchaseLog');
const TeacherAssignmentSegment = require('../models/TeacherAssignmentSegment');
const { buildConversationId } = require('../utils/chatConversationId');

const summaryPath = path.join(BACKUP_DIR, 'seed_summary.json');
const seedData = JSON.parse(fs.readFileSync(summaryPath, 'utf8')).seedSummary;

const results = [];
async function check(moduleName, testName, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ module: moduleName, name: testName, status: 'PASS', ms: Date.now() - started, detail: detail || '' });
    console.log(`PASS [${moduleName}] ${testName}${detail ? ' — ' + detail : ''}`);
  } catch (err) {
    results.push({ module: moduleName, name: testName, status: 'FAIL', ms: Date.now() - started, error: err.message });
    console.error(`FAIL [${moduleName}] ${testName} — ${err.message}`);
  }
}

async function api(urlPath, { method = 'GET', token = '', body = null, headers = {} } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      Origin: 'http://localhost:5173',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  return { status: res.status, ok: res.ok, json };
}

async function loginInternal(identifier, password) {
  const cap = await api('/auth/captcha');
  assert.equal(cap.status, 200, 'captcha must return 200');
  return api('/auth/login/internal', {
    method: 'POST',
    body: { identifier, password, captchaId: cap.json.cid, captchaAnswer: cap.json.answer },
  });
}

async function loginPublic(identifier, password, role, endpoint = '/auth/login/public') {
  return api(endpoint, {
    method: 'POST',
    body: { identifier, password, role, ...(endpoint.includes('/mobile') ? { platform: 'android' } : {}) },
  });
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  const cleanupFns = [];

  try {
    // Create temporary SUPPORT test user inside Teacher collection (valid VN prefix 0711...)
    const tempSupport = await Teacher.create({
      name: 'SUPPORT_AUDIT_TMP',
      phone: '0711000099',
      email: 'support_tmp@test.lms.local',
      password: 'TestSupport@2026',
      role: 'staff',
      adminRole: 'SUPPORT',
      permissions: ['manage_messages'],
      status: 'active',
      isFirstLogin: false,
      mustChangePassword: false,
    });
    cleanupFns.push(async () => { await Teacher.deleteOne({ _id: tempSupport._id }); });

    const tokens = {};
    const t1 = seedData.teachers.find((t) => t.code === 'TEACHER_01');
    const t2 = seedData.teachers.find((t) => t.code === 'TEACHER_02');
    const t3 = seedData.teachers.find((t) => t.code === 'TEACHER_03');
    const s1 = seedData.students.find((s) => s.code === 'STUDENT_01');
    const s2 = seedData.students.find((s) => s.code === 'STUDENT_02');
    const s3 = seedData.students.find((s) => s.code === 'STUDENT_03');
    const s4 = seedData.students.find((s) => s.code === 'STUDENT_04');
    const s5 = seedData.students.find((s) => s.code === 'STUDENT_05');

    // ── MODULE 1: AUTH & LOGIN ───────────────────────────────────────────────
    await check('Auth', 'SUPER_ADMIN, HIGH_ADMIN, STAFF, and SUPPORT internal login', async () => {
      const sa = await loginInternal(process.env.MASTER_ADMIN_PHONE, process.env.MASTER_ADMIN_PASSWORD || 'admin123');
      assert.equal(sa.status, 200);
      assert.equal(sa.json.data?.user?.adminRole, 'SUPER_ADMIN');
      tokens.superAdmin = sa.json.data.accessToken;

      const ha = await loginInternal('0900000000', '0900000000');
      assert.equal(ha.status, 200);
      assert.equal(ha.json.data?.user?.adminRole, 'HIGH_ADMIN');
      tokens.highAdmin = ha.json.data.accessToken;

      const st = await loginInternal('0700000000', '0700000000');
      assert.equal(st.status, 200);
      assert.equal(st.json.data?.user?.adminRole, 'STAFF');
      tokens.staffOnline = st.json.data.accessToken;

      const sup = await loginInternal('0711000099', 'TestSupport@2026');
      assert.equal(sup.status, 200, JSON.stringify(sup.json));
      assert.equal(sup.json.data?.user?.adminRole, 'SUPPORT');
      tokens.support = sup.json.data.accessToken;
      return 'All 4 internal sub-roles authenticated';
    });

    await check('Auth', 'TEACHER_01..03 and STUDENT_01..05 web + mobile single-session auth', async () => {
      // Mobile login on S01 issues mobile token & replaces older sessions (single-session security)
      const mob = await loginPublic(s1.phone, 'TestStudent@2026', 'student', '/auth/login/mobile');
      assert.equal(mob.status, 200);
      assert.ok(mob.json.data?.accessToken);

      for (const t of [t1, t2, t3]) {
        const r = await loginPublic(t.phone, 'TestTeacher@2026', 'teacher');
        assert.equal(r.status, 200, `${t.code} failed`);
        tokens[t.code] = r.json.data.accessToken;
      }
      for (const s of [s1, s2, s3, s4, s5]) {
        const r = await loginPublic(s.phone, 'TestStudent@2026', 'student');
        assert.equal(r.status, 200, `${s.code} failed`);
        tokens[s.code] = r.json.data.accessToken;
      }
      // Prior mobile token should now be revoked by web login
      const mobRevoked = await api('/auth/me', { token: mob.json.data.accessToken });
      assert.equal(mobRevoked.status, 401);
      return '8 public accounts + mobile endpoint + single-session revocation verified';
    });

    await check('Auth', 'Reject wrong password and cross-portal logins', async () => {
      const bad = await loginPublic(s1.phone, 'WrongPass123', 'student');
      assert.equal(bad.status, 401);
      const stuOnInternal = await loginInternal(s1.phone, 'TestStudent@2026');
      assert.ok([401, 403].includes(stuOnInternal.status));
      const adminOnPublic = await loginPublic('0900000000', '0900000000', 'teacher');
      assert.equal(adminOnPublic.status, 404, 'Admin invisible on public teacher portal (404)');
      return '401/403/404 cross-portal barriers verified';
    });

    // ── MODULE 2: COURSES & DEWSKILL VS CENTER ISOLATION ───────────────────────
    await check('Courses', 'Center /api/courses and GiaSuTinHoc24h /api/dewskill-classes strict separation', async () => {
      const cRes = await api('/courses?status=published', { token: tokens.superAdmin });
      assert.equal(cRes.status, 200);
      const cNames = (cRes.json.data || []).map((c) => c.name);
      assert.equal(cNames.length, 3);
      assert.ok(cNames.every((n) => n.startsWith('CENTER_')));

      const dsRes = await api('/dewskill-classes', { token: tokens.superAdmin });
      assert.equal(dsRes.status, 200);
      const dsItems = dsRes.json.data?.items || [];
      assert.equal(dsItems.length, 3);
      assert.ok(dsItems.every((c) => String(c.name || '').startsWith('DEWSKILL_')));

      const s4Vis = await api('/dewskill-classes/my-visible', { token: tokens.STUDENT_04 });
      assert.equal(s4Vis.status, 200);
      const s4List = Array.isArray(s4Vis.json.data) ? s4Vis.json.data : [];
      const fullClasses = s4List.filter((c) => c.accessLevel === 'full');
      assert.equal(fullClasses.length, 2, 'STUDENT_04 must own 2 full GiaSuTinHoc24h classes');

      const s5Vis = await api('/dewskill-classes/my-visible', { token: tokens.STUDENT_05 });
      assert.equal(s5Vis.status, 200);
      const s5List = Array.isArray(s5Vis.json.data) ? s5Vis.json.data : [];
      const s5Full = s5List.filter((c) => c.accessLevel === 'full');
      assert.equal(s5Full.length, 0, 'STUDENT_05 must have 0 full GiaSuTinHoc24h classes');
      return '3 Center courses + 3 GiaSuTinHoc24h classes isolated';
    });

    // ── MODULE 3: ENROLLMENT & DEWSKILL REGISTRATION FLOWS ───────────────────
    await check('Enrollment', 'GiaSuTinHoc24h self-register -> login -> checkout -> simulate-paid -> auto-unlock & Ledger dewskill', async () => {
      const reg = await api('/auth/register-free', {
        method: 'POST',
        body: { name: 'PROBE DEWSKILL E2E', age: 20, phone: '0988990001', password: 'ProbePass@1' },
      });
      assert.equal(reg.status, 201, `register-free status=${reg.status} ${JSON.stringify(reg.json)}`);

      const loginProbe = await loginPublic('0988990001', 'ProbePass@1', 'student');
      assert.equal(loginProbe.status, 200);
      const probeId = loginProbe.json.data?.user?.id || loginProbe.json.data?.user?._id;
      const probeToken = loginProbe.json.data?.accessToken;
      try {
        const ds1 = seedData.dewskillClasses[0];
        const chk = await api('/dewskill-classes/my/checkout', {
          method: 'POST',
          token: probeToken,
          body: { classId: ds1.id },
        });
        assert.ok([200, 201].includes(chk.status), `checkout=${chk.status}`);
        const sid = chk.json.data?.sessionId;
        assert.ok(sid);

        const sim = await api(`/dewskill-classes/my/payment-sessions/${sid}/simulate-paid`, {
          method: 'POST',
          token: probeToken,
        });
        assert.equal(sim.status, 200);

        const meAfter = await api('/auth/me', { token: probeToken });
        assert.equal(meAfter.json.data?.freeUnlocked, true, 'GiaSuTinHoc24h student unlocked after class purchase');
        const led = await LedgerEntry.findOne({ studentId: probeId, status: 'posted' }).lean();
        assert.equal(led?.ecosystem, 'dewskill', 'Purchase must post to GiaSuTinHoc24h ecosystem');
        assert.equal(led?.businessLine, 'dewskill_class');
        return 'GiaSuTinHoc24h online register -> login -> checkout -> simulate -> unlocked + GiaSuTinHoc24h ledger';
      } finally {
        if (probeId && mongoose.Types.ObjectId.isValid(probeId)) {
          await StudentGiaSuTinHoc24hClassAccess.deleteMany({ studentId: probeId });
          await GiaSuTinHoc24hClassPurchaseLog.deleteMany({ studentId: probeId });
          await PaymentSession.deleteMany({ studentId: probeId });
          await LedgerEntry.deleteMany({ studentId: probeId });
          await Student.deleteOne({ _id: probeId });
        }
      }
    });

    await check('Enrollment', 'Center admin create student -> unpaid block -> pay -> assign teacher -> learning access', async () => {
      const c1 = seedData.centerCourses[0];
      const createRes = await api('/students', {
        method: 'POST',
        token: tokens.superAdmin,
        body: {
          name: 'PROBE CENTER E2E',
          phone: '0988990002',
          zalo: '0988990002',
          course: c1.name,
          courseId: c1.id,
          price: c1.price,
          paid: false,
          totalSessions: 12,
          branchId: seedData.branches.online.id,
        },
      });
      assert.equal(createRes.status, 201, JSON.stringify(createRes.json));
      const pid = createRes.json.data?._id;
      const enrId = String(createRes.json.data?.enrollments?.[0]?._id || '');
      try {
        const loginUnpaid = await loginPublic('0988990002', '0988990002', 'student');
        assert.equal(loginUnpaid.status, 403, 'Unpaid Center student without learningAccess denied login');

        const payRes = await api(`/students/${pid}/enrollments/${enrId}/pay`, {
          method: 'PUT',
          token: tokens.superAdmin,
          body: { paymentMethod: 'bank_transfer', note: 'Probe E2E pay' },
        });
        assert.equal(payRes.status, 200, JSON.stringify(payRes.json));

        const assignRes = await api(`/students/${pid}/assign-teacher`, {
          method: 'PUT',
          token: tokens.superAdmin,
          body: { teacherId: t1.id, enrollmentId: enrId },
        });
        assert.equal(assignRes.status, 200, JSON.stringify(assignRes.json));

        const loginPaid = await loginPublic('0988990002', '0988990002', 'student');
        assert.equal(loginPaid.status, 200, JSON.stringify(loginPaid.json));
        const led = await LedgerEntry.findOne({ studentId: pid, type: 'payment', status: 'posted' }).lean();
        assert.equal(led?.ecosystem, 'center', 'Center tuition must post to center ecosystem');
        return 'Center create -> unpaid 403 -> pay -> assign -> login 200 + Center ledger';
      } finally {
        if (pid && mongoose.Types.ObjectId.isValid(pid)) {
          await Invoice.deleteMany({ hocVien: pid });
          await LedgerEntry.deleteMany({ studentId: pid });
          await TeacherAssignmentSegment.deleteMany({ studentId: pid });
          await Teacher.updateMany({}, { $pull: { assignedStudents: new mongoose.Types.ObjectId(pid) } });
          await Student.deleteOne({ _id: pid });
        }
      }
    });

    // ── MODULE 4: ATTENDANCE & SCHEDULE RBAC ─────────────────────────────────
    await check('Attendance', 'Teacher marks live session -> student confirms -> history & rate snapshot', async () => {
      const now = new Date();
      const start = new Date(now.getTime() - 25 * 60 * 1000);
      const vnParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false,
      }).formatToParts(start);
      const getP = (k) => vnParts.find((x) => x.type === k)?.value || '';
      const startDate = new Date(`${getP('year')}-${getP('month')}-${getP('day')}T00:00:00.000+07:00`);
      const startTime = `${getP('hour')}:${getP('minute')}`;
      const endDate = new Date(now.getTime() + 65 * 60 * 1000);
      const vnEnd = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false,
      }).formatToParts(endDate);
      const endTime = `${vnEnd.find((x) => x.type === 'hour')?.value}:${vnEnd.find((x) => x.type === 'minute')?.value}`;

      const probeSched = await Schedule.create({
        teacherId: t1.id,
        teacherName: t1.name,
        studentId: s1.id,
        studentName: s1.name,
        courseId: seedData.centerCourses[0].id,
        course: seedData.centerCourses[0].name,
        branchId: seedData.branches.online.id,
        date: startDate,
        startTime,
        endTime,
        status: 'scheduled',
        note: 'Probe E2E attendance',
      });
      try {
        const crossMark = await api(`/schedules/${probeSched._id}`, {
          method: 'PUT',
          token: tokens.TEACHER_02,
          body: { status: 'completed', note: 'Cross teacher attempt' },
        });
        assert.equal(crossMark.status, 403, 'Cross-teacher mark must return 403');

        const markRes = await api(`/schedules/${probeSched._id}`, {
          method: 'PUT',
          token: tokens.TEACHER_01,
          body: { status: 'completed', note: 'Probe teacher mark' },
        });
        assert.equal(markRes.status, 200, JSON.stringify(markRes.json));
        assert.equal(markRes.json.awaitingStudentConfirm, true);

        const confRes = await api(`/schedules/${probeSched._id}/student-confirm`, {
          method: 'POST',
          token: tokens.STUDENT_01,
          body: { decision: 'accept' },
        });
        assert.equal(confRes.status, 200, JSON.stringify(confRes.json));
        const updated = await Schedule.findById(probeSched._id).lean();
        assert.equal(updated.status, 'completed');
        assert.equal(updated.salaryRateSnapshot, 150000);
        assert.equal(updated.studentConfirmStatus, 'accepted');
        return 'Cross-teacher 403, teacher mark -> student accept -> snapshot 150k';
      } finally {
        await ScheduleHistory.deleteMany({ scheduleId: probeSched._id });
        await Schedule.deleteOne({ _id: probeSched._id });
        await Student.updateOne(
          { _id: s1.id },
          { $set: { completedSessions: 2, remainingSessions: 10, 'enrollments.0.completedSessions': 2, 'enrollments.0.remainingSessions': 10 } },
        );
      }
    });

    await check('Attendance', 'Paid schedule locked (409), future schedule blocked, duplicate slot blocked', async () => {
      const paidSched = await Schedule.findOne({ teacherId: t1.id, is_paid_to_teacher: true }).lean();
      assert.ok(paidSched);
      const editPaid = await api(`/schedules/${paidSched._id}`, {
        method: 'PUT',
        token: tokens.superAdmin,
        body: { note: 'Attempt edit paid schedule' },
      });
      assert.equal(editPaid.status, 409);

      const futureSched = await Schedule.findOne({ teacherId: t1.id, status: 'scheduled' }).lean();
      assert.ok(futureSched);
      const markFuture = await api(`/schedules/${futureSched._id}`, {
        method: 'PUT',
        token: tokens.TEACHER_01,
        body: { status: 'completed' },
      });
      assert.ok([400, 403, 409].includes(markFuture.status), `future status=${markFuture.status}`);

      const dup = await api('/schedules', {
        method: 'POST',
        token: tokens.superAdmin,
        body: {
          teacherId: t1.id,
          studentId: s1.id,
          course: seedData.centerCourses[0].name,
          date: '2026-12-10',
          startTime: '09:00',
          endTime: '10:30',
        },
      });
      assert.ok([400, 409].includes(dup.status), `dup status=${dup.status}`);
      return 'Paid lock 409 + future attendance blocked + duplicate slot blocked';
    });

    // ── MODULE 5: FINANCE & ACCOUNTING PARITY ────────────────────────────────
    await check('Finance', 'Summary API strictly separates Center vs GiaSuTinHoc24h + excludes voided/cancelled', async () => {
      const [cSum, dSum, aSum] = await Promise.all([
        api('/finance/summary?ecosystem=center', { token: tokens.superAdmin }),
        api('/finance/summary?ecosystem=dewskill', { token: tokens.superAdmin }),
        api('/finance/summary?ecosystem=all', { token: tokens.superAdmin }),
      ]);
      assert.equal(cSum.status, 200);
      assert.equal(cSum.json.data.payments, 10200000);
      assert.equal(cSum.json.data.refunds, 3000000);
      assert.equal(cSum.json.data.net, 7200000);
      assert.equal(cSum.json.data.costs, 1000000);
      assert.equal(cSum.json.data.profit, 6200000);

      assert.equal(dSum.json.data.payments, 2100000);
      assert.equal(dSum.json.data.costs, 200000);
      assert.equal(dSum.json.data.profit, 1900000);

      assert.equal(aSum.json.data.net, 9300000);
      assert.equal(aSum.json.data.costs, 1200000);
      assert.equal(aSum.json.data.profit, 8100000);
      return 'Center net=7.2M/profit=6.2M; GiaSuTinHoc24h net=2.1M/profit=1.9M';
    });

    await check('Finance', 'Student Finance Cards exact partial payment, refund, cancel & debt parity', async () => {
      const [c1, c2, c3] = await Promise.all([
        api(`/finance/students/${s1.id}`, { token: tokens.superAdmin }),
        api(`/finance/students/${s2.id}`, { token: tokens.superAdmin }),
        api(`/finance/students/${s3.id}`, { token: tokens.superAdmin }),
      ]);
      assert.equal(c1.json.data.activeCourseValue, 2400000);
      assert.equal(c1.json.data.paidCashIn, 2400000);
      assert.equal(c1.json.data.outstanding, 0);

      assert.equal(c2.json.data.activeCourseValue, 5400000);
      assert.equal(c2.json.data.paidCashIn, 3000000);
      assert.equal(c2.json.data.outstanding, 2400000);

      assert.equal(c3.json.data.activeCourseValue, 3600000);
      assert.equal(c3.json.data.paidCashIn, 1800000);
      assert.equal(c3.json.data.outstanding, 1800000);
      assert.equal(c3.json.data.refundedCashOut, 3000000);
      return 'Debts S01=0, S02=2.4M, S03=1.8M (Total=4.2M)';
    });

    await check('Finance', 'Analytics & BI exclude GiaSuTinHoc24h students from Center metrics + 4-way reconciliation', async () => {
      const [rev, bi, fourWay] = await Promise.all([
        api('/analytics/revenue?period=1m&ecosystem=center', { token: tokens.superAdmin }),
        api('/bi/overview?period=1m&ecosystem=center', { token: tokens.superAdmin }),
        api('/finance/reconciliation-4-way?month=2026-12', { token: tokens.superAdmin }),
      ]);
      assert.equal(rev.status, 200);
      assert.equal(rev.json.data.newStudentsCount, 3, 'Only 3 Center students counted in Center analytics');
      assert.equal(rev.json.data.totalRevenue, 7200000);
      assert.equal(bi.status, 200);
      assert.equal(bi.json.data.kpis.studentsTotal, 3, 'BI Center KPIs must exclude 2 GiaSuTinHoc24h students');
      assert.equal(bi.json.data.kpis.revenuePeriod, 7200000);
      assert.equal(fourWay.status, 200);
      return `Analytics newStudentsCount=${rev.json.data.newStudentsCount}, BI total=${bi.json.data.kpis.studentsTotal}`;
    });

    // ── MODULE 6: TEACHER PAYROLL ────────────────────────────────────────────
    await check('Payroll', 'Admin /api/payroll?month=2026-12 totals & Teacher self-only access', async () => {
      const pr = await api('/payroll?month=2026-12', { token: tokens.superAdmin });
      assert.equal(pr.status, 200);
      const list = pr.json.data?.statements || pr.json.data || [];
      assert.equal(list.length, 3);
      const byId = Object.fromEntries(list.map((row) => [String(row.teacherId), row]));
      assert.equal(byId[t1.id].netPayableAmount, 300000);
      assert.equal(byId[t1.id].status, 'paid');
      assert.equal(byId[t2.id].netPayableAmount, 400000);
      assert.equal(byId[t2.id].paidAmount, 200000);
      assert.equal(byId[t2.id].remainingAmount, 200000);
      assert.equal(byId[t2.id].status, 'partially_paid');
      assert.equal(byId[t3.id].netPayableAmount, 750000);
      assert.equal(byId[t3.id].status, 'approved');

      const t1Self = await api(`/teachers/${t1.id}/finance`, { token: tokens.TEACHER_01 });
      assert.equal(t1Self.status, 200);
      const t1Other = await api(`/teachers/${t2.id}/finance`, { token: tokens.TEACHER_01 });
      assert.equal(t1Other.status, 403, 'Teacher must not view other teacher finance');

      const t1Payroll = await api('/payroll?month=2026-12', { token: tokens.TEACHER_01 });
      assert.equal(t1Payroll.status, 200);
      const t1Rows = Array.isArray(t1Payroll.json.data) ? t1Payroll.json.data : [];
      assert.equal(t1Rows.length, 1, 'TEACHER_01 must only see own payroll statement');
      assert.equal(String(t1Rows[0].teacherId), t1.id);

      const t1OtherStmt = await api(`/payroll/${byId[t2.id]._id}`, { token: tokens.TEACHER_01 });
      assert.equal(t1OtherStmt.status, 403, 'Teacher must not view other teacher payroll statement');

      const stuBlock = await api('/payroll?month=2026-12', { token: tokens.STUDENT_01 });
      assert.equal(stuBlock.status, 403, 'Student must receive 403 on GET /api/payroll');

      const stuStmtBlock = await api(`/payroll/${byId[t1.id]._id}`, { token: tokens.STUDENT_01 });
      assert.equal(stuStmtBlock.status, 403, 'Student must receive 403 on GET /api/payroll/:id');

      return 'Payroll 300k(paid) + 400k(200k paid) + 750k(approved); teacher self-only & student 403';
    });

    // ── MODULE 7: MESSAGING, PERMISSIONS & REALTIME SOCKET.IO ────────────────
    await check('Messaging', 'RBAC contacts matrix + locked GiaSuTinHoc24h 403 + group isolation', async () => {
      const s4Contacts = await api('/messages/contacts', { token: tokens.STUDENT_04 });
      assert.equal(s4Contacts.status, 200);
      const s4Ids = new Set((s4Contacts.json.data || []).map((c) => String(c.id || c._id)));
      assert.ok(!s4Ids.has('6a8a8168f87563fa48d4a0ae'), 'GiaSuTinHoc24h STUDENT_04 must NOT see STAFF online');
      assert.ok(!s4Ids.has('6a8a8109f87563fa48d4a0a1'), 'Student must NOT see HIGH_ADMIN');

      const s5Contacts = await api('/messages/contacts', { token: tokens.STUDENT_05 });
      assert.equal(s5Contacts.status, 403, 'Locked GiaSuTinHoc24h STUDENT_05 must get 403 on contacts');

      const s1Contacts = await api('/messages/contacts', { token: tokens.STUDENT_01 });
      assert.equal(s1Contacts.status, 200);
      const s1Ids = new Set((s1Contacts.json.data || []).map((c) => String(c.id || c._id)));
      assert.ok(s1Ids.has(t1.id), 'STUDENT_01 must see assigned TEACHER_01');
      assert.ok(!s1Ids.has(t2.id), 'STUDENT_01 must NOT see unassigned TEACHER_02');
      assert.ok(s1Ids.has('6a8a8168f87563fa48d4a0ae'), 'Center STUDENT_01 must see same-branch STAFF online');

      const badDm = await api('/messages', {
        method: 'POST',
        token: tokens.STUDENT_04,
        body: { receiverId: '6a8a8168f87563fa48d4a0ae', receiverRole: 'staff', content: 'Probe DM' },
      });
      assert.equal(badDm.status, 403);

      const haStu = await api('/messages', {
        method: 'POST',
        token: tokens.highAdmin,
        body: { receiverId: s1.id, receiverRole: 'student', content: 'Probe HA->Stu' },
      });
      assert.equal(haStu.status, 403);

      const addCenterToDewGroup = await api('/messages/groups', {
        method: 'POST',
        token: tokens.superAdmin,
        body: {
          name: 'Probe Mixed GiaSuTinHoc24h Group',
          groupType: 'dewskill_class',
          dewskillClassId: seedData.dewskillClasses[0].id,
          participants: [
            { userId: s1.id, name: s1.name, role: 'student' },
          ],
        },
      });
      assert.equal(addCenterToDewGroup.status, 403);
      return 'Contact matrix + cross-ecosystem DM & group blocks enforced';
    });

    await check('Messaging', 'Socket.IO realtime DM send/receive + HTTP read receipt persistence', async () => {
      const sockT1 = ioClient(SOCKET_URL, { auth: { token: tokens.TEACHER_01 }, transports: ['websocket'] });
      const sockS1 = ioClient(SOCKET_URL, { auth: { token: tokens.STUDENT_01 }, transports: ['websocket'] });
      cleanupFns.push(async () => {
        sockT1.disconnect();
        sockS1.disconnect();
      });

      await Promise.all([
        new Promise((res, rej) => {
          sockT1.once('connect', res);
          sockT1.once('connect_error', rej);
          setTimeout(() => rej(new Error('T1 socket connect timeout')), 5000);
        }),
        new Promise((res, rej) => {
          sockS1.once('connect', res);
          sockS1.once('connect_error', rej);
          setTimeout(() => rej(new Error('S1 socket connect timeout')), 5000);
        }),
      ]);

      const cid = buildConversationId('teacher', t1.id, 'student', s1.id);
      const uniqueText = `Realtime E2E ping ${Date.now()}`;
      const recvPromise = new Promise((res, rej) => {
        const timer = setTimeout(() => rej(new Error('Did not receive message:receive within 5s')), 5000);
        sockS1.on('message:receive', (msg) => {
          if (msg && msg.content === uniqueText) {
            clearTimeout(timer);
            res(msg);
          }
        });
      });

      sockT1.emit('message:send', {
        receiverId: s1.id,
        receiverRole: 'student',
        receiverName: s1.name,
        content: uniqueText,
        messageType: 'text',
      });

      const received = await recvPromise;
      cleanupFns.push(async () => {
        if (received?._id) await Message.deleteOne({ _id: received._id });
      });

      const markRead = await api(`/messages/read/${cid}`, { method: 'PUT', token: tokens.STUDENT_01 });
      assert.equal(markRead.status, 200);
      const dbMsg = await Message.findById(received._id).lean();
      assert.equal(dbMsg.isRead, true, 'HTTP PUT /read must persist isRead=true');
      return `Socket message delivered (${received._id}) + read receipt persisted`;
    });

    // ── MODULE 8: CROSS-ECOSYSTEM & INTEGRITY EDGE CASES (PHASE 10) ──────────
    await check('Integrity', 'Cross-ecosystem endpoint isolation (GiaSuTinHoc24h /schedules 403, Center /meet-classes locked)', async () => {
      const dewSched = await api(`/schedules/student/${s4.id}`, { token: tokens.STUDENT_04 });
      assert.equal(dewSched.status, 403);
      const ctrMeet = await api('/meet-classes/mine', { token: tokens.STUDENT_01 });
      assert.equal(ctrMeet.status, 200);
      assert.equal(ctrMeet.json.meetAccess, false);
      assert.equal((ctrMeet.json.data || []).length, 0);
      const dewMeet = await api('/meet-classes/mine', { token: tokens.STUDENT_04 });
      assert.equal(dewMeet.status, 200);
      assert.equal((dewMeet.json.data || []).length, 1);
      return 'GiaSuTinHoc24h /schedules=403; Center /meet-classes meetAccess=false & data=[]; GiaSuTinHoc24h /meet-classes=1';
    });

    await check('Integrity', 'Specialization check + Teacher reassignment preserves historical completed schedules + Lock check', async () => {
      const s1Doc = await Student.findById(s1.id).lean();
      const s1EnrId = String(s1Doc.enrollments[0]._id);

      // 1. Subject specialization check: CENTER_01 requires ['basic','word'], TEACHER_02 only has ['word','ppt'] -> 400
      const mismatchAssign = await api(`/students/${s1.id}/assign-teacher`, {
        method: 'PUT',
        token: tokens.superAdmin,
        body: { teacherId: t2.id, enrollmentId: s1EnrId, reason: 'Mismatch subject test' },
      });
      assert.equal(mismatchAssign.status, 400, 'Assigning mismatched specialty teacher must be rejected 400');

      // 2. Valid reassignment on STUDENT_02 CENTER_02 (subject 'word', branch 'online'): TEACHER_02 -> TEACHER_01 -> TEACHER_02
      const s2Doc = await Student.findById(s2.id).lean();
      const s2EnrId = String(s2Doc.enrollments[0]._id);
      const oldCompletedBefore = await Schedule.countDocuments({ studentId: s2.id, teacherId: t2.id, status: 'completed' });

      const reassign = await api(`/students/${s2.id}/assign-teacher`, {
        method: 'PUT',
        token: tokens.superAdmin,
        body: { teacherId: t1.id, enrollmentId: s2EnrId, reason: 'Audit temporary reassign' },
      });
      assert.equal(reassign.status, 200, JSON.stringify(reassign.json));

      const oldCompletedAfter = await Schedule.countDocuments({ studentId: s2.id, teacherId: t2.id, status: 'completed' });
      assert.equal(oldCompletedAfter, oldCompletedBefore, 'Historical completed schedules must stay attributed to TEACHER_02');

      // Restore to TEACHER_02 and clean up probe assignment segment
      const restoreAssign = await api(`/students/${s2.id}/assign-teacher`, {
        method: 'PUT',
        token: tokens.superAdmin,
        body: { teacherId: t2.id, enrollmentId: s2EnrId, reason: 'Restore original teacher' },
      });
      assert.equal(restoreAssign.status, 200);
      await TeacherAssignmentSegment.deleteMany({ studentId: s2.id, reason: { $ne: 'Phân công GV chính khóa CENTER_02' } });
      await TeacherAssignmentSegment.updateOne(
        { studentId: s2.id, teacherId: t2.id, reason: 'Phân công GV chính khóa CENTER_02' },
        { $set: { endedAt: null } },
      );

      // 3. Account lock check
      await Student.updateOne({ _id: s1.id }, { $set: { accountLocked: true, accountLockReason: 'E2E lock check' } });
      const lockedLogin = await loginPublic(s1.phone, 'TestStudent@2026', 'student');
      assert.ok([401, 403].includes(lockedLogin.status));
      await Student.updateOne({ _id: s1.id }, { $set: { accountLocked: false, accountLockReason: '' } });
      return `Mismatch=400; oldCompleted=${oldCompletedAfter} preserved; locked=${lockedLogin.status}`;
    });
  } finally {
    for (const fn of cleanupFns.reverse()) {
      try { await fn(); } catch (err) { console.warn('Cleanup warn:', err.message); }
    }
    await mongoose.disconnect();
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  const out = {
    executedAt: new Date().toISOString(),
    total: results.length,
    passed,
    failed,
    results,
  };
  fs.writeFileSync(path.join(BACKUP_DIR, 'e2e_audit_results.json'), JSON.stringify(out, null, 2), 'utf8');
  console.log(`\n=== E2E AUDIT SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

main().catch(async (err) => {
  console.error('[E2E] FATAL:', err);
  try { await mongoose.disconnect(); } catch { /* ignore */ }
  process.exit(1);
});
