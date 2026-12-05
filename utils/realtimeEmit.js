/**
 * Room-scoped Socket.IO emits - tránh io.emit toàn cục (cross-branch leak).
 * Rooms: userId, ALL_ADMIN, ALL_STAFF, ALL_SUPPORT, branch_{id}, teacher_{id}, student_{id}
 *
 * Fail-closed: thiếu branchId → chỉ ALL_ADMIN (không fan-out ALL_STAFF/ALL_SUPPORT/global).
 */
const logger = require('../config/logger');

/** Authenticated role rooms - không gồm socket chưa register / guest */
const AUTHENTICATED_ROLE_ROOMS = [
  'ALL_ADMIN',
  'ALL_STAFF',
  'ALL_SUPPORT',
  'ALL_TEACHER',
  'ALL_STUDENT',
];

function branchRoom(branchId) {
  if (branchId == null || branchId === '') return null;
  return `branch_${String(branchId)}`;
}

/**
 * Emit một event tới tập rooms duy nhất trong một lần chained `.to(...)` call
 * (Socket.IO tự deduplicate các socket nằm trong nhiều rooms).
 * Tự động fallback sang loop từng room nếu mock `io` tối giản không trả về chainable `.to`.
 */
function emitToRooms(io, rooms, event, payload) {
  if (!io || !event) return;
  const uniqueRooms = [
    ...new Set((rooms || []).map((r) => String(r || '').trim()).filter(Boolean)),
  ];
  if (!uniqueRooms.length) return;

  let target = io.to(uniqueRooms[0]);
  if (target && typeof target.to === 'function') {
    for (let i = 1; i < uniqueRooms.length; i += 1) {
      target = target.to(uniqueRooms[i]);
    }
    target.emit(event, payload);
    return;
  }

  for (let i = 0; i < uniqueRooms.length; i += 1) {
    const t = i === 0 ? target : io.to(uniqueRooms[i]);
    if (t && typeof t.emit === 'function') {
      t.emit(event, payload);
    }
  }
}

/**
 * Emit tới chi nhánh (+ ALL_ADMIN để Super/High nhận). Không dùng GLOBAL.
 * Không silent-fallback sang ALL_STAFF khi thiếu branch.
 */
function emitBranch(io, branchId, event, payload) {
  if (!io) return;
  const room = branchRoom(branchId);
  if (room) {
    emitToRooms(io, [room, 'ALL_ADMIN'], event, payload);
    return;
  }
  logger.warn(
    { event, reason: 'missing_branchId' },
    '[realtime] emitBranch fail-closed - ALL_ADMIN only',
  );
  emitToRooms(io, ['ALL_ADMIN'], event, payload);
}

function emitUser(io, userId, event, payload) {
  if (!io || !userId) return;
  emitToRooms(io, [String(userId)], event, payload);
}

function emitUsers(io, userIds, event, payload) {
  if (!io) return;
  emitToRooms(io, (userIds || []).filter(Boolean).map(String), event, payload);
}

/**
 * System-wide to authenticated role rooms only.
 * Dùng cho settings TENANT/GLOBAL và SYSTEM_RESET - không io.emit(*) toàn socket.
 * Payload phải không chứa secret.
 */
function emitSystemWide(io, event, payload) {
  if (!io) return;
  emitToRooms(io, AUTHENTICATED_ROLE_ROOMS, event, payload);
}

/** data:refresh scoped theo branch + optional user rooms */
function emitDataRefresh(io, payload, { branchId, userIds } = {}) {
  if (!io) return;
  const room = branchRoom(branchId);
  if (!room) {
    logger.warn(
      { event: 'data:refresh', reason: 'missing_branchId' },
      '[realtime] emitBranch fail-closed - ALL_ADMIN only',
    );
  }
  const rooms = [
    room || null,
    'ALL_ADMIN',
    ...(userIds || []).filter(Boolean).map(String),
  ];
  emitToRooms(io, rooms, 'data:refresh', payload);
}

/**
 * Teacher business event: branch + teacher user room + teacher_{id} room.
 */
function emitTeacherEvent(io, teacherLike, event, payload) {
  if (!io) return;
  const branchId = teacherLike?.branchId || null;
  const tid = teacherLike?._id || teacherLike?.id || teacherLike?.teacherId;
  const room = branchRoom(branchId);
  if (!room) {
    logger.warn(
      { event, reason: 'missing_branchId' },
      '[realtime] emitBranch fail-closed - ALL_ADMIN only',
    );
  }
  const rooms = [room || null, 'ALL_ADMIN'];
  if (tid) {
    const id = String(tid);
    rooms.push(id, `teacher_${id}`);
  }
  emitToRooms(io, rooms, event, payload);
}

/**
 * Finance / ledger style: branch + optional user rooms. Never global.
 */
function emitFinanceEvent(io, { branchId, userIds } = {}, event, payload) {
  if (!io) return;
  const room = branchRoom(branchId);
  if (!room) {
    logger.warn(
      { event, reason: 'missing_branchId' },
      '[realtime] emitBranch fail-closed - ALL_ADMIN only',
    );
  }
  const rooms = [
    room || null,
    'ALL_ADMIN',
    ...(userIds || []).filter(Boolean).map(String),
  ];
  emitToRooms(io, rooms, event, payload);
}

/** Normalize user/ref id - tránh String(populatedDoc) === "[object Object]". */
function asRoomId(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'object') {
    const id = value._id || value.id;
    return id != null ? String(id) : '';
  }
  return String(value);
}

/**
 * Schedule / attendance: branch + teacher + student user rooms.
 */
function emitScheduleEvent(io, { branchId, teacherId, studentId } = {}, event, payload) {
  if (!io) return;
  const sid = asRoomId(studentId);
  const tid = asRoomId(teacherId);
  const room = branchRoom(branchId);
  if (!room) {
    logger.warn(
      { event, reason: 'missing_branchId' },
      '[realtime] emitBranch fail-closed - ALL_ADMIN only',
    );
  }
  const rooms = [room || null, 'ALL_ADMIN'];
  if (tid) rooms.push(tid, `teacher_${tid}`);
  if (sid) rooms.push(sid, `student_${sid}`);
  emitToRooms(io, rooms, event, payload);
}

module.exports = {
  AUTHENTICATED_ROLE_ROOMS,
  branchRoom,
  emitToRooms,
  emitBranch,
  emitUser,
  emitUsers,
  emitSystemWide,
  emitDataRefresh,
  emitTeacherEvent,
  emitFinanceEvent,
  emitScheduleEvent,
};
