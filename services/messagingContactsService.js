/**
 * Phase 6 - Contacts discovery orchestration.
 * Policy authority: MessagingPolicy.canDiscoverContacts (pure).
 * This module: load candidates + map + filter. No second matrix.
 */
'use strict';

const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Branch = require('../models/Branch');
const { isMessagingLimitedToSupport } = require('./freePortal');

function isGiaSuTinHoc24hStudentDoc(doc) {
  if (!doc) return false;
  return String(doc.accountType || '').toLowerCase() === 'dewskill' || doc.freePortal === true;
}
const {
  canDiscoverContacts,
  resolveAuthoritativeTenantId,
  resolveProductRole,
  getMessagingRole,
  PRODUCT_ROLES,
} = require('./messagingPolicy');

const CONTACT_SELECT = [
  'name adminRole gender phone branchId branchCode avatar role status accountType freePortal',
  'age course totalSessions remainingSessions completedSessions notes enrollments',
  'specialty averageRating ratingCount voiceRegion startDate experience experienceYears',
].join(' ');

const COMPACT_CONTACT_SELECT = [
  'name adminRole gender phone branchId branchCode avatar role status accountType freePortal',
  'course',
].join(' ');

function branchRefKey(value) {
  if (!value) return '';
  return String(value._id || value.id || value).trim();
}

function staffDisplayName(rawName) {
  return (rawName && String(rawName).trim()) ? String(rawName).trim() : 'Nhân viên';
}

async function loadBranchesOnce(branchIds = [], branchCodesWithoutId = []) {
  const ids = [...new Set(
    branchIds
      .filter(Boolean)
      .map(branchRefKey)
      .filter((id) => id.length === 24),
  )];
  const codes = [...new Set(
    branchCodesWithoutId
      .filter(Boolean)
      .map((code) => String(code).trim().toUpperCase()),
  )];
  const tenantMap = new Map();
  const profileMap = new Map();
  const rows = [];
  if (ids.length) {
    const byId = await Branch.find({ _id: { $in: ids } })
      .select('name code address phone tenantId')
      .lean();
    if (Array.isArray(byId)) rows.push(...byId);
  }
  const missingCodes = codes.filter((c) => !rows.some((r) => String(r?.code || '').trim().toUpperCase() === c));
  if (missingCodes.length) {
    const byCode = await Branch.find({ code: { $in: missingCodes } })
      .select('name code address phone tenantId')
      .lean();
    if (Array.isArray(byCode)) rows.push(...byCode);
  }
  for (const row of rows) {
    if (!row?._id) continue;
    const key = String(row._id);
    profileMap.set(key, row);
    if (row.code) profileMap.set(String(row.code).toUpperCase(), row);
    if (row.tenantId != null && row.tenantId !== '') {
      tenantMap.set(key, String(row.tenantId));
    }
  }
  return { branchTenantMap: tenantMap, branchProfileMap: profileMap };
}

function tenantForDoc(doc, branchTenantMap) {
  if (doc?.tenantId != null && doc.tenantId !== '') return String(doc.tenantId);
  const bid = doc?.branchId != null ? String(doc.branchId) : null;
  if (bid && branchTenantMap.has(bid)) return branchTenantMap.get(bid);
  // Align with messagingPolicy.resolveAuthoritativeTenantId when Branch.tenantId is unset
  if (bid) return `branch:${bid}`;
  return null;
}

function mapContactFromDoc(doc, transportRoleHint, branchTenantMap, branchProfileMap, { compact = false } = {}) {
  const embeddedBranch = doc?.branchId && typeof doc.branchId === 'object' ? doc.branchId : null;
  const branch = doc?.branchId
    ? branchProfileMap.get(branchRefKey(doc.branchId))
    || embeddedBranch
    : (doc?.branchCode ? branchProfileMap.get(String(doc.branchCode).toUpperCase()) : null);
  const id = String(doc._id || doc.id);
  const role = transportRoleHint
    || getMessagingRole({ id, role: doc.role, adminRole: doc.adminRole });
  const productRole = resolveProductRole({
    id,
    role: doc.role,
    adminRole: doc.adminRole,
  }) || (role === 'teacher' ? PRODUCT_ROLES.TEACHER
    : role === 'student' ? PRODUCT_ROLES.STUDENT : null);
  const transportRole = getMessagingRole({
    id,
    role: doc.role || role,
    adminRole: doc.adminRole,
  });
  if (compact) {
    return {
      id,
      name: doc.name || 'Không rõ tên',
      role: transportRole,
      transportRole,
      adminRole: doc.adminRole || null,
      productRole,
      status: doc.status || '',
      gender: doc.gender || '',
      phone: doc.phone || '',
      personalPhone: doc.phone || '',
      branchPhone: branch?.phone || '',
      course: doc.course || '',
      branchName: branch?.name || '',
      avatar: doc.avatar || String(doc.name || 'U').substring(0, 2).toUpperCase(),
      branchId: doc.branchId ? branchRefKey(doc.branchId) : null,
      branchCode: doc.branchCode || branch?.code || branch?.name || branchRefKey(doc.branchId),
      tenantId: tenantForDoc(doc, branchTenantMap),
    };
  }
  const rawEnrollments = Array.isArray(doc.enrollments) ? doc.enrollments : [];
  const aliveEnrollments = rawEnrollments.filter(
    (e) => e && !['cancelled', 'refunded'].includes(String(e.status || '').toLowerCase()),
  );
  const primaryActive = aliveEnrollments.find((e) => e.isPrimary && String(e.status || '').toLowerCase() === 'active')
    || aliveEnrollments.find((e) => String(e.status || '').toLowerCase() === 'active')
    || aliveEnrollments.find((e) => e.isPrimary)
    || aliveEnrollments[0]
    || null;
  const compactEnrollments = rawEnrollments.length
    ? rawEnrollments.map((e, idx) => ({
      _id: e._id ? String(e._id) : undefined,
      id: e._id ? String(e._id) : `enr-${idx}`,
      enrollmentId: e._id ? String(e._id) : `enr-${idx}`,
      courseName: e.courseName || '',
      teacherId: e.teacherId ? String(e.teacherId._id || e.teacherId) : '',
      teacherName: e.teacherName || '',
      teacherAlert: String(e.teacherAlert || '').trim(),
      status: e.status || 'active',
      totalSessions: e.totalSessions ?? 12,
      remainingSessions: e.remainingSessions ?? null,
      completedSessions: e.completedSessions ?? 0,
      isPrimary: !!e.isPrimary,
    }))
    : undefined;
  const resolvedCourse = (doc.course && doc.course !== '(Đã hủy)')
    ? doc.course
    : (primaryActive?.courseName || doc.course || '');
  const contactTeacherAlert = String(
    primaryActive?.teacherAlert
    || aliveEnrollments.find((e) => String(e?.teacherAlert || '').trim())?.teacherAlert
    || '',
  ).trim();

  return {
    id,
    name: doc.name || 'Không rõ tên',
    role: transportRole,
    transportRole,
    adminRole: doc.adminRole || null,
    productRole,
    status: doc.status || '',
    gender: doc.gender || '',
    phone: doc.phone || '',
    personalPhone: doc.phone || '',
    branchPhone: branch?.phone || '',
    age: doc.age ?? null,
    course: resolvedCourse,
    totalSessions: primaryActive?.totalSessions ?? doc.totalSessions ?? null,
    remainingSessions: primaryActive?.remainingSessions ?? doc.remainingSessions ?? null,
    completedSessions: primaryActive?.completedSessions ?? doc.completedSessions ?? null,
    notes: doc.notes || '',
    teacherAlert: contactTeacherAlert,
    ...(compactEnrollments ? { enrollments: compactEnrollments } : {}),
    specialty: doc.specialty || '',
    averageRating: doc.averageRating ?? null,
    ratingCount: doc.ratingCount ?? 0,
    voiceRegion: doc.voiceRegion || '',
    startDate: doc.startDate || null,
    experience: doc.experience || '',
    experienceYears: doc.experienceYears ?? null,
    address: doc.address || branch?.address || '',
    branchName: branch?.name || '',
    avatar: doc.avatar || String(doc.name || 'U').substring(0, 2).toUpperCase(),
    branchId: doc.branchId ? branchRefKey(doc.branchId) : null,
    branchCode: doc.branchCode || branch?.code || branch?.name || branchRefKey(doc.branchId),
    tenantId: tenantForDoc(doc, branchTenantMap),
  };
}

function mapElevated(doc, forceProduct, branchTenantMap, branchProfileMap) {
  const embeddedBranch = doc?.branchId && typeof doc.branchId === 'object' ? doc.branchId : null;
  const branch = doc?.branchId
    ? branchProfileMap.get(branchRefKey(doc.branchId))
    || embeddedBranch
    : (doc?.branchCode ? branchProfileMap.get(String(doc.branchCode).toUpperCase()) : null);
  const ar = forceProduct || (doc.adminRole === 'HIGH_ADMIN' ? 'HIGH_ADMIN' : 'SUPER_ADMIN');
  const adminId = (String(doc._id) === 'admin' || doc.phone === 'admin') ? 'admin' : String(doc._id);
  return {
    id: adminId,
    name: (doc.name && String(doc.name).trim())
      ? String(doc.name).trim()
      : (ar === 'HIGH_ADMIN' ? 'Admin cấp cao' : 'Super Admin'),
    role: 'admin',
    transportRole: 'admin',
    adminRole: ar,
    productRole: ar,
    phone: doc.phone || '',
    personalPhone: doc.phone || '',
    branchPhone: branch?.phone || '',
    age: doc.age ?? null,
    specialty: doc.specialty || '',
    averageRating: doc.averageRating ?? null,
    ratingCount: doc.ratingCount ?? 0,
    voiceRegion: doc.voiceRegion || '',
    startDate: doc.startDate || null,
    experience: doc.experience || '',
    experienceYears: doc.experienceYears ?? null,
    address: doc.address || branch?.address || '',
    branchName: branch?.name || '',
    avatar: doc.avatar || String(doc.name || 'AD').substring(0, 2).toUpperCase(),
    branchId: doc.branchId ? branchRefKey(doc.branchId) : null,
    branchCode: doc.branchCode || branch?.code || branch?.name || branchRefKey(doc.branchId),
    tenantId: tenantForDoc(doc, branchTenantMap),
    gender: doc.gender || '',
  };
}

async function loadHighAdminDocs(selectFields = CONTACT_SELECT) {
  return Teacher.find({ adminRole: 'HIGH_ADMIN' }, selectFields).lean();
}

async function loadSuperAdminDocs(selectFields = CONTACT_SELECT) {
  return Teacher.find(
    {
      $or: [
        { adminRole: 'SUPER_ADMIN' },
        { phone: 'admin', adminRole: { $nin: ['STAFF', 'SUPPORT', 'HIGH_ADMIN'] } },
      ],
    },
    selectFields,
  ).lean();
}

/** Read-only display name for root SUPER (id=admin). Never creates/updates settings. */
async function resolveRootSuperAdminProfile() {
  try {
    const SystemSettings = require('../models/SystemSettings');
    const s = await SystemSettings.findOne({ _key: 'main' }).select('adminName adminAvatar').lean();
    return {
      name: s?.adminName && String(s.adminName).trim() ? String(s.adminName).trim() : '',
      avatar: s?.adminAvatar || '',
    };
  } catch (_) { /* ignore */ }
  return {
    name: process.env.ADMIN_NAME && String(process.env.ADMIN_NAME).trim()
      ? String(process.env.ADMIN_NAME).trim()
      : 'Super Admin',
    avatar: '',
  };
}

function isRootSuperAdminDoc(doc) {
  if (!doc) return false;
  return String(doc._id) === 'admin' || String(doc.phone || '') === 'admin' || String(doc.id || '') === 'admin';
}

/**
 * In-memory only: ensure HIGH discovery includes canonical root SUPER (id=admin)
 * when no Teacher document exists. Does not write MongoDB.
 */
async function ensureRootSuperAdminAmongDocs(superDocs) {
  const list = Array.isArray(superDocs) ? [...superDocs] : [];
  if (list.some(isRootSuperAdminDoc)) return list;
  const profile = await resolveRootSuperAdminProfile();
  list.push({
    _id: 'admin',
    id: 'admin',
    name: profile.name || 'Super Admin',
    avatar: profile.avatar,
    phone: 'admin',
    role: 'admin',
    adminRole: 'SUPER_ADMIN',
  });
  return list;
}

async function loadCandidateDocs(actorUser, { queryBranchId, compact = false } = {}) {
  const selectFields = compact ? COMPACT_CONTACT_SELECT : CONTACT_SELECT;
  const userId = String(actorUser.id || actorUser._id || '');
  const userRole = String(actorUser.role || '').toLowerCase();
  const adminRole = actorUser.adminRole || null;
  const candidates = [];

  const pushTeachers = (docs, meta = {}) => {
    for (const d of docs || []) candidates.push({ doc: d, kind: 'teacher', ...meta });
  };
  const pushStudents = (docs, meta = {}) => {
    for (const d of docs || []) candidates.push({ doc: d, kind: 'student', ...meta });
  };

  if (adminRole === 'SUPER_ADMIN' || userId === 'admin') {
    pushTeachers(await loadHighAdminDocs(selectFields), { elevated: 'HIGH_ADMIN' });
  } else if (adminRole === 'HIGH_ADMIN') {
    const branchFilter = queryBranchId && queryBranchId !== 'all'
      ? { branchId: queryBranchId }
      : {};
    const [supersRaw, staffDocs, teacherDocs, highs] = await Promise.all([
      loadSuperAdminDocs(selectFields),
      Teacher.find({ adminRole: { $in: ['STAFF', 'SUPPORT', 'SUPPORT_AGENT'] }, ...branchFilter }, selectFields).lean(),
      Teacher.find({ role: 'teacher', status: { $in: ['Active', 'active'] }, ...branchFilter }, selectFields).lean(),
      loadHighAdminDocs(selectFields),
    ]);
    // HIGH: GV + admin + staff + support - không load học viên
    const supers = await ensureRootSuperAdminAmongDocs(supersRaw);
    pushTeachers(supers, { elevated: 'SUPER_ADMIN' });
    pushTeachers(highs.filter((h) => String(h._id) !== userId), { elevated: 'HIGH_ADMIN' });
    pushTeachers(staffDocs);
    pushTeachers(teacherDocs);
  } else if (adminRole === 'SUPPORT' || adminRole === 'SUPPORT_AGENT') {
    const [highs, staffDocs, teacherDocs, studentDocs] = await Promise.all([
      loadHighAdminDocs(selectFields),
      Teacher.find({ adminRole: 'STAFF' }, selectFields).lean(),
      Teacher.find({ role: 'teacher', status: { $in: ['Active', 'active'] } }, selectFields).lean(),
      Student.find({ status: { $nin: ['deleted', 'cancelled', 'archived'] } }, selectFields).lean(),
    ]);
    pushTeachers(highs, { elevated: 'HIGH_ADMIN' });
    pushTeachers(staffDocs);
    pushTeachers(teacherDocs);
    pushStudents(studentDocs);
  } else if (adminRole === 'STAFF') {
    const staffUser = await Teacher.findById(userId).select('branchId').lean();
    const staffBranchId = staffUser?.branchId ? String(staffUser.branchId) : null;
    if (!staffBranchId) {
      const [highs, supportDocs] = await Promise.all([
        loadHighAdminDocs(selectFields),
        Teacher.find({ adminRole: { $in: ['SUPPORT', 'SUPPORT_AGENT'] }, $or: [{ branchId: null }, { branchId: { $exists: false } }] }, selectFields).lean(),
      ]);
      pushTeachers(highs, { elevated: 'HIGH_ADMIN' });
      pushTeachers(supportDocs);
    } else {
      const teacherQ = { role: 'teacher', status: { $in: ['Active', 'active'] }, branchId: staffBranchId };
      const studentQ = {
        branchId: staffBranchId,
        accountType: { $nin: ['dewskill'] },
        freePortal: { $nin: [true] },
        status: { $nin: ['deleted', 'cancelled', 'archived'] },
      };
      const supportQ = { adminRole: { $in: ['SUPPORT', 'SUPPORT_AGENT'] }, $or: [{ branchId: staffBranchId }, { branchId: null }, { branchId: { $exists: false } }] };
      const [highs, supportDocs, teacherDocs, studentDocs] = await Promise.all([
        loadHighAdminDocs(selectFields),
        Teacher.find(supportQ, selectFields).lean(),
        Teacher.find(teacherQ, selectFields).lean(),
        Student.find(studentQ, selectFields).lean(),
      ]);
      pushTeachers(highs, { elevated: 'HIGH_ADMIN' });
      pushTeachers(supportDocs);
      pushTeachers(teacherDocs);
      pushStudents((studentDocs || []).filter((s) => !isGiaSuTinHoc24hStudentDoc(s)));
    }
  } else if (userRole === 'teacher') {
    const { studentMatchesTeacher } = require('./enrollmentService');
    const [teacher, highs] = await Promise.all([
      Teacher.findById(userId).select('branchId assignedStudents').lean(),
      loadHighAdminDocs(selectFields),
    ]);
    const teacherBranchId = teacher?.branchId ? String(teacher.branchId) : null;
    const assignedIds = (teacher?.assignedStudents || []).filter(Boolean).map(String);
    const studentQuery = {
      $or: [
        { teacherId: userId },
        { 'enrollments.teacherId': userId },
        ...(assignedIds.length ? [{ _id: { $in: assignedIds } }] : []),
      ],
    };
    const staffQuery = teacherBranchId
      ? {
        adminRole: { $in: ['STAFF', 'SUPPORT', 'SUPPORT_AGENT'] },
        $or: [{ branchId: teacherBranchId }, { branchId: null }, { branchId: { $exists: false } }],
      }
      : { adminRole: { $in: ['SUPPORT', 'SUPPORT_AGENT'] } };
    const [staffDocs, studentDocs] = await Promise.all([
      Teacher.find(staffQuery, selectFields).lean(),
      Student.find(studentQuery, selectFields).lean(),
    ]);
    const activeAssignedStudents = (studentDocs || []).filter((s) => studentMatchesTeacher(s, userId));
    pushTeachers(highs, { elevated: 'HIGH_ADMIN' });
    pushTeachers(staffDocs);
    pushStudents(activeAssignedStudents, { assigned: true });
  } else if (userRole === 'student') {
    const student = await Student.findById(userId)
      .select('branchId teacherId enrollments.teacherId enrollments.status enrollments.courseName enrollments.learningAccess enrollments.completedSessions enrollments.totalSessions accountType freePortal freeUnlocked subscription')
      .lean();
    const isGiaSuTinHoc24hStudent = isGiaSuTinHoc24hStudentDoc(student);
    const studentBranchId = student?.branchId ? String(student.branchId) : null;
    const enrollments = Array.isArray(student?.enrollments) ? student.enrollments : [];
    const myTeacherIds = new Set();
    if (await isMessagingLimitedToSupport(student)) {
      // Tài khoản miễn phí chưa có gói: danh bạ chỉ có chuyên viên hỗ trợ
    } else if (enrollments.length > 0) {
      enrollments.forEach((e) => {
        if (e?.teacherId && e.status !== 'cancelled' && e.status !== 'refunded') {
          myTeacherIds.add(String(e.teacherId));
        }
      });
    } else if (student?.teacherId) {
      myTeacherIds.add(String(student.teacherId));
    }
    const teacherIdList = [...myTeacherIds].filter(Boolean);
    const staffOnlyQuery = studentBranchId
      ? { adminRole: 'STAFF', branchId: studentBranchId }
      : { adminRole: 'STAFF', $or: [{ branchId: null }, { branchId: { $exists: false } }] };
    const supportQuery = studentBranchId
      ? {
        adminRole: { $in: ['SUPPORT', 'SUPPORT_AGENT'] },
        $or: [{ branchId: studentBranchId }, { branchId: null }, { branchId: { $exists: false } }],
      }
      : { adminRole: { $in: ['SUPPORT', 'SUPPORT_AGENT'] } };
    const [staffDocs, supportDocs, teacherDocs] = await Promise.all([
      isGiaSuTinHoc24hStudent || !studentBranchId
        ? Promise.resolve([])
        : Teacher.find(staffOnlyQuery, selectFields).lean(),
      Teacher.find(supportQuery, selectFields).lean(),
      teacherIdList.length
        ? Teacher.find({ _id: { $in: teacherIdList }, role: 'teacher', status: { $in: ['Active', 'active'] } }, selectFields).lean()
        : Promise.resolve([]),
    ]);
    pushTeachers(staffDocs);
    pushTeachers(supportDocs);
    pushTeachers(teacherDocs, { assigned: true });
  }

  return candidates;
}

async function listDiscoverableContacts(actorUser, options = {}) {
  const actorId = String(actorUser.id || actorUser._id || '');
  const compact = options?.compact === true;
  const actor = {
    id: actorId,
    role: actorUser.role,
    adminRole: actorUser.adminRole,
    branchId: actorUser.branchId ? branchRefKey(actorUser.branchId) : null,
    branchCode: actorUser.branchCode || '',
    tenantId: actorUser.tenantId != null && actorUser.tenantId !== '' ? String(actorUser.tenantId) : null,
  };

  const candidates = await loadCandidateDocs(actorUser, options);
  const branchIds = [
    actor.branchId,
    ...candidates.map((c) => (c.doc?.branchId != null ? branchRefKey(c.doc.branchId) : null)),
  ];
  const branchCodesWithoutId = candidates
    .filter((c) => !c.doc?.branchId && c.doc?.branchCode)
    .map((c) => c.doc.branchCode);
  const { branchTenantMap, branchProfileMap } = await loadBranchesOnce(branchIds, branchCodesWithoutId);

  if (!actor.tenantId && actor.branchId) {
    if (branchTenantMap.has(actor.branchId)) {
      actor.tenantId = branchTenantMap.get(actor.branchId);
    } else if (branchProfileMap.has(actor.branchId)) {
      actor.tenantId = `branch:${actor.branchId}`;
    } else if (actor.branchId.length !== 24) {
      actor.tenantId = null;
    } else {
      actor.tenantId = await resolveAuthoritativeTenantId({ tenantId: null, branchId: actor.branchId });
    }
  }

  const out = [];
  const seen = new Set();

  for (const cand of candidates) {
    const doc = cand.doc;
    if (!doc) continue;
    const mapped = cand.elevated
      ? mapElevated(doc, cand.elevated, branchTenantMap, branchProfileMap)
      : mapContactFromDoc(
        doc,
        cand.kind === 'student' ? 'student' : undefined,
        branchTenantMap,
        branchProfileMap,
        { compact },
      );

    if (cand.kind === 'teacher' && ['SUPPORT', 'SUPPORT_AGENT'].includes(String(doc.adminRole || '').toUpperCase())) {
      mapped.name = staffDisplayName(doc.name);
      mapped.productRole = PRODUCT_ROLES.SUPPORT;
      mapped.adminRole = 'SUPPORT';
      mapped.role = 'staff';
      mapped.transportRole = 'staff';
    } else if (cand.kind === 'teacher' && (doc.adminRole === 'STAFF' || mapped.productRole === PRODUCT_ROLES.STAFF)) {
      mapped.name = staffDisplayName(doc.name);
    }

    if (!mapped.id || mapped.id === actorId) continue;
    if (seen.has(mapped.id)) continue;

    const sameBranch = Boolean(
      actor.branchId
      && mapped.branchId
      && String(actor.branchId) === String(mapped.branchId),
    );

    const targetRoleForPolicy = mapped.productRole === PRODUCT_ROLES.TEACHER
      ? 'teacher'
      : mapped.productRole === PRODUCT_ROLES.STUDENT
        ? 'student'
        : (mapped.adminRole ? 'admin' : mapped.role);

    const decision = canDiscoverContacts(actor, {
      id: mapped.id,
      role: targetRoleForPolicy,
      adminRole: mapped.adminRole,
      branchId: mapped.branchId,
      branchCode: mapped.branchCode,
      tenantId: mapped.tenantId,
    }, {
      sameBranch: actor.branchId && mapped.branchId ? sameBranch : undefined,
      assigned: cand.assigned === true,
      allowUnknownBranch: !actor.branchId || !mapped.branchId,
    });

    if (!decision.allowed) continue;
    seen.add(mapped.id);
    out.push(mapped);
  }

  return out;
}

module.exports = {
  listDiscoverableContacts,
  /** WRAPPER - re-export of MessagingPolicy.canDiscoverContacts (no second matrix). */
  canDiscoverContacts,
  /** Test/helper: in-memory root SUPER ensure (no DB write). */
  ensureRootSuperAdminAmongDocs,
  isRootSuperAdminDoc,
};
