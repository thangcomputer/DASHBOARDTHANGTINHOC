'use strict';

function mapOnlineUser(u) {
  return {
    userId: u.userId,
    role: u.role,
    adminRole: u.adminRole || null,
    name: u.name,
    avatar: u.avatar || '',
    branchId: u.branchId,
    connectedAt: u.connectedAt,
  };
}

function isOpsPresenceUser(row) {
  return (
    row.role === 'admin'
    || row.role === 'staff'
    || row.role === 'support'
    || row.adminRole === 'STAFF'
    || row.adminRole === 'SUPPORT'
    || row.userId === 'admin'
  );
}

/**
 * Mirrors studentMatchesTeacher in services/enrollmentService.js while also merging
 * legacy Teacher.assignedStudents IDs so assigned students appear online to their teachers
 * regardless of branchId differences.
 */
function extractAssignedTeacherIds(studentDoc, extraTeacherIds = []) {
  const ids = new Set();
  const enrollments = Array.isArray(studentDoc?.enrollments) ? studentDoc.enrollments : [];
  if (enrollments.length > 0) {
    enrollments.forEach((enr) => {
      if (!enr?.teacherId) return;
      const st = String(enr.status || 'active').toLowerCase();
      if (st === 'cancelled' || st === 'refunded') return;
      const tid = String(enr.teacherId?._id || enr.teacherId || '').trim();
      if (tid) ids.add(tid);
    });
  } else if (studentDoc?.teacherId) {
    const tid = String(studentDoc.teacherId?._id || studentDoc.teacherId || '').trim();
    if (tid) ids.add(tid);
  }
  (Array.isArray(extraTeacherIds) ? extraTeacherIds : []).forEach((rawId) => {
    const tid = String(rawId?._id || rawId || '').trim();
    if (tid) ids.add(tid);
  });
  return [...ids];
}

function dedupePresenceRows(rows) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const key = `${row.role}_${row.userId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

/**
 * Builds role- and branch-scoped `users:online` payloads:
 * - `full`: Ops roles (Admin/Staff/Support)
 * - `byBranchRoom`: Student rooms (`presence_<branchId>` / `presence_none`), strictly excluding students
 * - `byTeacherRoom`: `teacher_<id>` rooms receiving ops + same-branch teachers + ONLY that teacher's assigned online students
 */
function buildScopedPresencePayloads(allPresence = []) {
  const fullByUser = new Map();
  const studentAssignedTeachers = new Map();
  const onlineTeachers = [];

  for (const user of allPresence) {
    if (!user || !user.userId) continue;
    const mapped = mapOnlineUser(user);
    const key = `${mapped.role}_${mapped.userId}`;
    if (!fullByUser.has(key)) {
      fullByUser.set(key, mapped);
    }
    if (mapped.role === 'teacher') {
      onlineTeachers.push(mapped);
    }
    if (mapped.role === 'student') {
      const uid = String(mapped.userId);
      if (!studentAssignedTeachers.has(uid)) {
        studentAssignedTeachers.set(uid, new Set());
      }
      const set = studentAssignedTeachers.get(uid);
      (Array.isArray(user.assignedTeacherIds) ? user.assignedTeacherIds : []).forEach((tid) => {
        const clean = String(tid || '').trim();
        if (clean) set.add(clean);
      });
    }
  }

  const full = [...fullByUser.values()];
  const admins = full.filter(isOpsPresenceUser);
  const onlineTeacherById = new Map(onlineTeachers.map((t) => [String(t.userId), t]));

  const byBranchRaw = new Map();
  for (const user of allPresence) {
    if (!user || !user.userId) continue;
    const bid = user.branchId ? String(user.branchId) : '_none';
    if (!byBranchRaw.has(bid)) byBranchRaw.set(bid, []);
    byBranchRaw.get(bid).push(user);
  }

  const byBranchRoom = new Map();
  for (const [bid, users] of byBranchRaw.entries()) {
    const room = bid === '_none' ? 'presence_none' : `presence_${bid}`;
    // Keep student-to-student online visibility hidden in presence_* rooms,
    // while including online assigned teachers (supports cross-branch teachers).
    const localRows = bid === '_none'
      ? users.filter((u) => u.role === 'teacher').map(mapOnlineUser)
      : users.filter((u) => u.role !== 'student').map(mapOnlineUser);
    const assignedTeachersForStudents = [];
    for (const u of users) {
      if (u.role !== 'student') continue;
      for (const tid of (Array.isArray(u.assignedTeacherIds) ? u.assignedTeacherIds : [])) {
        const clean = String(tid || '').trim();
        const t = clean ? onlineTeacherById.get(clean) : null;
        if (t) assignedTeachersForStudents.push(t);
      }
    }
    byBranchRoom.set(room, dedupePresenceRows([...localRows, ...assignedTeachersForStudents, ...admins]));
  }

  const byTeacherRoom = new Map();
  const onlineStudents = full.filter((row) => row.role === 'student');
  for (const teacher of onlineTeachers) {
    const tid = String(teacher.userId);
    const teacherRoom = `teacher_${tid}`;
    if (byTeacherRoom.has(teacherRoom)) continue;
    const teacherBranch = teacher.branchId ? String(teacher.branchId) : '_none';
    const branchTeachers = onlineTeachers.filter(
      (other) => (other.branchId ? String(other.branchId) : '_none') === teacherBranch,
    );
    const assignedStudents = onlineStudents.filter((student) => {
      const teachersForStudent = studentAssignedTeachers.get(String(student.userId));
      return teachersForStudent ? teachersForStudent.has(tid) : false;
    });
    byTeacherRoom.set(
      teacherRoom,
      dedupePresenceRows([...assignedStudents, ...branchTeachers, ...admins]),
    );
  }

  return { full, byBranchRoom, byTeacherRoom };
}

module.exports = {
  mapOnlineUser,
  extractAssignedTeacherIds,
  buildScopedPresencePayloads,
};
