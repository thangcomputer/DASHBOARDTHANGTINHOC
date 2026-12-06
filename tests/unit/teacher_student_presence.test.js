'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  extractAssignedTeacherIds,
  buildScopedPresencePayloads,
} = require('../../services/presenceScoping');

const ROOT = path.resolve(__dirname, '..', '..');

test('extractAssignedTeacherIds resolves non-cancelled enrollments, legacy teacherId, and extra Teacher.assignedStudents', () => {
  assert.deepEqual(
    extractAssignedTeacherIds({
      teacherId: 'legacy-teacher',
      enrollments: [
        { teacherId: 'teacher-1', status: 'active' },
        { teacherId: 'teacher-cancelled', status: 'cancelled' },
        { teacherId: 'teacher-refunded', status: 'refunded' },
        { teacherId: { _id: 'teacher-2' }, status: 'paused' },
      ],
    }, ['teacher-3', 'teacher-1']).sort(),
    ['teacher-1', 'teacher-2', 'teacher-3'],
  );

  assert.deepEqual(
    extractAssignedTeacherIds({ teacherId: 'legacy-teacher', enrollments: [] }, ['teacher-extra']).sort(),
    ['legacy-teacher', 'teacher-extra'],
  );
});

test('buildScopedPresencePayloads gives each teacher their online assigned students without leaking students to other students or unrelated teachers', () => {
  const allPresence = [
    { userId: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN', name: 'Super Admin', branchId: null },
    { userId: 'staff-1', role: 'staff', adminRole: 'STAFF', name: 'Giáo vụ A', branchId: 'b1' },
    { userId: 'teacher-1', role: 'teacher', name: 'GV Một', branchId: 'b1' },
    { userId: 'teacher-2', role: 'teacher', name: 'GV Hai', branchId: 'b2' },
    { userId: 'stu-same', role: 'student', name: 'HV Cùng CN', branchId: 'b1', assignedTeacherIds: ['teacher-1'] },
    { userId: 'stu-cross', role: 'student', name: 'HV Khác CN', branchId: 'b2', assignedTeacherIds: ['teacher-1'] },
    { userId: 'stu-branchless-web', role: 'student', name: 'HV Chưa CN', branchId: null, assignedTeacherIds: ['teacher-1'] },
    { userId: 'stu-branchless-web', role: 'student', name: 'HV Chưa CN', branchId: null, assignedTeacherIds: ['teacher-2'] },
    { userId: 'stu-other', role: 'student', name: 'HV Lớp Khác', branchId: 'b1', assignedTeacherIds: ['teacher-2'] },
  ];

  const { full, byBranchRoom, byTeacherRoom } = buildScopedPresencePayloads(allPresence);

  assert.equal(full.length, 8, 'full list deduplicates multi-socket users and omits raw assignedTeacherIds');
  for (const row of full) {
    assert.equal('assignedTeacherIds' in row, false);
  }

  const t1Ids = new Set((byTeacherRoom.get('teacher_teacher-1') || []).map((r) => `${r.role}:${r.userId}`));
  assert.ok(t1Ids.has('student:stu-same'), 'teacher-1 sees same-branch assigned student');
  assert.ok(t1Ids.has('student:stu-cross'), 'teacher-1 sees cross-branch assigned student');
  assert.ok(t1Ids.has('student:stu-branchless-web'), 'teacher-1 sees branchless assigned student');
  assert.ok(!t1Ids.has('student:stu-other'), 'teacher-1 does not see unassigned student');
  assert.ok(t1Ids.has('admin:admin') && t1Ids.has('staff:staff-1'), 'teacher-1 still sees admin and staff');

  const t2Ids = new Set((byTeacherRoom.get('teacher_teacher-2') || []).map((r) => `${r.role}:${r.userId}`));
  assert.ok(t2Ids.has('student:stu-other'), 'teacher-2 sees stu-other');
  assert.ok(t2Ids.has('student:stu-branchless-web'), 'teacher-2 receives merged multi-socket assigned student');
  assert.ok(!t2Ids.has('student:stu-same'), 'teacher-2 does not see teacher-1 student');

  for (const [room, rows] of byBranchRoom.entries()) {
    assert.ok(room.startsWith('presence_'));
    assert.equal(
      rows.some((r) => r.role === 'student'),
      false,
      `${room} must never expose online students to other students`,
    );
  }

  const b2Rows = byBranchRoom.get('presence_b2') || [];
  assert.ok(
    b2Rows.some((r) => r.role === 'teacher' && r.userId === 'teacher-1'),
    'presence_b2 includes cross-branch assigned online teacher-1 for stu-cross',
  );
  const noneRows = byBranchRoom.get('presence_none') || [];
  assert.ok(
    noneRows.some((r) => r.role === 'teacher' && r.userId === 'teacher-1'),
    'presence_none includes assigned online teacher-1 for stu-branchless-web',
  );
});

test('server.js wires assignedTeacherIds and routes teacher presence exclusively through teacher_<id> rooms', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.ok(serverSrc.includes("require('./services/presenceScoping')"));
  assert.ok(serverSrc.includes('buildScopedPresencePayloads'));
  assert.ok(serverSrc.includes('extractAssignedTeacherIds'));
  assert.ok(serverSrc.includes('for (const [teacherRoom, teacherPayload] of byTeacherRoom.entries())'));
  assert.ok(serverSrc.includes("else if (messagingRole !== 'teacher')"));
});
