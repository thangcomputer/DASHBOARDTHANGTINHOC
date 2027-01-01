const express = require('express');
const router = express.Router();
const Message = require('../models/Message');
const Group = require('../models/Group');
const { authMiddleware } = require('../middleware/auth');
const { policyShadowMessage } = require('../middleware/policyShadowMessage');
const { messagesCutoverGate } = require('../middleware/messagesCutoverGate');
const { dataScopeObserve } = require('../middleware/dataScopeObserve');

router.use(authMiddleware);

/** Phase 7.20: auth → policyShadowMessage → messagesCutoverGate → handler */
function messagesGuard(action) {
  return [policyShadowMessage(action), messagesCutoverGate(action)];
}

const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const GiaSuTinHoc24hClass = require('../models/GiaSuTinHoc24hClass');
const StudentGiaSuTinHoc24hClassAccess = require('../models/StudentGiaSuTinHoc24hClassAccess');
const ConversationVisibility = require('../models/ConversationVisibility');
const logger = require('../config/logger');
const { buildConversationId } = require('../utils/chatConversationId');
const {
  getMessagingRole,
  canAccessDirectConversation,
  parseDirectConversationTokens,
} = require('../utils/messagingRoles');
const {
  expandConversationIdAliases,
  PRODUCT_ROLES,
  resolveProductRole,
} = require('../services/messagingPairing');
const { canSendMessage, canDiscoverContacts, evaluateDirectSendFromPreloaded, enrichActorIdentity } = require('../services/messagingPolicy');
const { listDiscoverableContacts } = require('../services/messagingContactsService');
const UserBlock = require('../models/UserBlock');
const { sanitizeMessages, sanitizeMessageDoc } = require('../utils/messageFileRetention');
const { enrichMessageIdentities, enrichGroupDocuments } = require('../services/messagingIdentity');
const { normalizeMulterFile } = require('../utils/escapeRegex');
const { purgeOrphanMessages } = require('../services/userCascadeCleanup');
const { emitToRooms } = require('../utils/realtimeEmit');
const isStaffAccount = (u = {}) => u.role === 'staff' || u.adminRole === 'STAFF' || u.adminRole === 'SUPPORT';
const isSuperAdminAccount = (u = {}) => u.id === 'admin' || u.adminRole === 'SUPER_ADMIN';
const isHighAdminAccount = (u = {}) => u.adminRole === 'HIGH_ADMIN';
/** SUPER_ADMIN + HIGH_ADMIN - chia sẻ admin mailbox legacy (không gồm STAFF/SUPPORT) */
const isAdminLevelAccount = (u = {}) => isSuperAdminAccount(u) || isHighAdminAccount(u);

function isSpecialPeerId(id) {
  const s = String(id || '');
  return !s || s === 'admin' || s.startsWith('ALL_') || s.startsWith('group_');
}

function resolveViewerReadState(msg, viewerTargetIds) {
  if (!msg || typeof msg !== 'object') return false;
  const isGroupMsg = Boolean(
    msg.isGroup
    || msg.groupId
    || String(msg.conversationId || '').startsWith('group_'),
  );
  if (!isGroupMsg) return Boolean(msg.isRead);
  const viewerSet = viewerTargetIds instanceof Set
    ? viewerTargetIds
    : new Set((Array.isArray(viewerTargetIds) ? viewerTargetIds : [viewerTargetIds]).map(String).filter(Boolean));
  const readBy = Array.isArray(msg.readBy) ? msg.readBy.map(String).filter(Boolean) : [];
  if (readBy.length === 0) return Boolean(msg.isRead);
  if (viewerSet.has(String(msg.senderId || ''))) {
    return readBy.some((id) => !viewerSet.has(id));
  }
  return readBy.some((id) => viewerSet.has(id));
}

function hasGiaSuTinHoc24hGroupManagePermission(user = {}) {
  if (isSuperAdminAccount(user) || isHighAdminAccount(user)) return true;
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return perms.includes('manage_dewskill_classes') || perms.includes('manage_dewskill_students');
}

async function isBlockedBetween(userA, userB) {
  const a = String(userA || '').trim();
  const b = String(userB || '').trim();
  if (!a || !b || a === b) return false;
  try {
    const blocked = await UserBlock.exists({
      $or: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    });
    return Boolean(blocked);
  } catch {
    return false;
  }
}

/**
 * Management rule: SUPER_ADMIN and STAFF must never contact or expose history to each other.
 */
function isSuperStaffForbiddenPair(reqUser = {}, peer = {}) {
  const actorIsSuper = isSuperAdminAccount(reqUser) || resolveProductRole(reqUser) === PRODUCT_ROLES.SUPER_ADMIN;
  const actorProductRole = resolveProductRole(reqUser);
  const actorIsStaff = actorProductRole === PRODUCT_ROLES.STAFF;
  if (!actorIsSuper && !actorIsStaff) return false;
  if (!peer) return false;
  const peerId = String(peer.id || peer._id || '');
  const peerProductRole = peer.productRole || resolveProductRole({
    id: peerId,
    role: peer.role,
    adminRole: peer.adminRole,
  });
  if (actorIsSuper) return peerProductRole === PRODUCT_ROLES.STAFF;
  return peerId === 'admin' || peerProductRole === PRODUCT_ROLES.SUPER_ADMIN;
}

async function resolveDirectSendPermission(reqUser, conversationId, explicitPeer = null) {
  const cid = String(conversationId || '');
  if (!cid || cid.startsWith('group_') || cid.includes('system_ai_support') || cid.includes('ALL_')) {
    return { canSend: true, readOnly: false, readOnlyReason: '', forbiddenSuperStaff: false };
  }
  const actorId = String(reqUser?.id || reqUser?._id || '');
  let peerId = explicitPeer?.id ? String(explicitPeer.id) : '';
  let peerRole = explicitPeer?.role ? String(explicitPeer.role) : '';
  let peerAdminRole = explicitPeer?.adminRole || null;
  if (!peerId) {
    const tokens = parseDirectConversationTokens(cid) || [];
    const peerToken = tokens.find((t) => t.id !== actorId && !(isAdminLevelAccount(reqUser) && t.id === 'admin'));
    if (peerToken) {
      peerId = peerToken.id;
      peerRole = peerToken.role;
    }
  }
  if (!peerId || peerId === 'ai_support') {
    return { canSend: true, readOnly: false, readOnlyReason: '', forbiddenSuperStaff: false };
  }
  const mongoose = require('mongoose');
  if (!peerAdminRole && peerId !== 'admin' && peerRole !== 'student' && mongoose.Types.ObjectId.isValid(peerId)) {
    const tDoc = await Teacher.findById(peerId).select('role adminRole').lean().catch(() => null);
    if (tDoc) {
      peerAdminRole = tDoc.adminRole || null;
      peerRole = tDoc.role || peerRole;
    }
  }
  if (isSuperStaffForbiddenPair(reqUser, { id: peerId, role: peerRole, adminRole: peerAdminRole })) {
    return {
      canSend: false,
      readOnly: true,
      readOnlyReason: 'Admin Super và Nhân viên không được phép nhắn tin trực tiếp với nhau.',
      forbiddenSuperStaff: true,
    };
  }
  const actorRole = getMessagingRole(reqUser);
  const isTeacherStudentPair = (
    (actorRole === 'teacher' && peerRole === 'student')
    || (actorRole === 'student' && peerRole === 'teacher')
  );
  const blocked = await isBlockedBetween(actorId, peerId);
  if (blocked) {
    return {
      canSend: false,
      readOnly: true,
      readOnlyReason: 'Cuộc trò chuyện đang bị chặn liên hệ — chỉ có thể xem lại lịch sử.',
      forbiddenSuperStaff: false,
    };
  }
  const decision = await canSendMessage(reqUser, peerId, peerRole);
  if (!decision.allowed) {
    const reason = isTeacherStudentPair
      ? 'Phân công giảng dạy đã kết thúc — chỉ có thể xem lại lịch sử tin nhắn.'
      : (decision.reason || 'Bạn không có quyền gửi tin mới trong hội thoại này.');
    return { canSend: false, readOnly: true, readOnlyReason: reason, forbiddenSuperStaff: false };
  }
  return { canSend: true, readOnly: false, readOnlyReason: '', forbiddenSuperStaff: false };
}

/**
 * Batch version of filterAliveConversationPeers + resolveDirectSendPermission for GET /conversations/:userId.
 * Replaces 5*N-8*N sequential/parallel Mongoose queries with ~5 fixed batch queries.
 */
async function resolveDirectSendPermissionsBatch(reqUser, conversations = []) {
  const list = Array.isArray(conversations) ? conversations : [];
  if (!list.length) return [];

  const mongoose = require('mongoose');
  const Branch = require('../models/Branch');
  const SystemSettings = require('../models/SystemSettings');
  const actorId = String(reqUser?.id || reqUser?._id || '');

  const peerIds = [...new Set(
    list
      .map((c) => String(c?.otherUser?.id || ''))
      .filter((id) => id && !isSpecialPeerId(id)),
  )];
  const hasRootAdmin = list.some((c) => String(c?.otherUser?.id || '') === 'admin');
  const peerObjectIds = peerIds.filter((id) => mongoose.Types.ObjectId.isValid(id));

  const [teachers, students, rootAdminSettings, blockRows, enrichedActor] = await Promise.all([
    peerObjectIds.length
      ? Teacher.find({ _id: { $in: peerObjectIds } })
        .select('_id name avatar role adminRole branchId branchCode status tenantId')
        .lean()
      : Promise.resolve([]),
    peerObjectIds.length
      ? Student.find({ _id: { $in: peerObjectIds } })
        .select('_id name avatar role branchId branchCode teacherId enrollments status tenantId accountType freePortal')
        .lean()
      : Promise.resolve([]),
    hasRootAdmin
      ? SystemSettings.findOne({ _key: 'main' }).select('adminName adminAvatar').lean().catch(() => null)
      : Promise.resolve(null),
    actorId && peerIds.length
      ? UserBlock.find({
        $or: [
          { blockerId: actorId, blockedId: { $in: peerIds } },
          { blockerId: { $in: peerIds }, blockedId: actorId },
        ],
      }).select('blockerId blockedId').lean().catch(() => [])
      : Promise.resolve([]),
    enrichActorIdentity(reqUser),
  ]);

  const blockedPeers = new Set();
  for (const row of blockRows || []) {
    const b1 = String(row.blockerId || '');
    const b2 = String(row.blockedId || '');
    if (b1 === actorId && b2) blockedPeers.add(b2);
    if (b2 === actorId && b1) blockedPeers.add(b1);
  }

  const teacherById = new Map((teachers || []).map((t) => [String(t._id), t]));
  const studentById = new Map((students || []).map((s) => [String(s._id), s]));

  const branchIds = new Set();
  const collectBranchId = (doc) => {
    const raw = doc?.branchId;
    if (!raw) return;
    const bid = typeof raw === 'object' && raw._id != null ? String(raw._id) : String(raw);
    if (bid && mongoose.Types.ObjectId.isValid(bid)) branchIds.add(bid);
  };
  collectBranchId(enrichedActor);
  for (const t of teachers || []) collectBranchId(t);
  for (const s of students || []) collectBranchId(s);

  const branchTenantMap = new Map();
  if (branchIds.size > 0) {
    const branchDocs = await Branch.find({ _id: { $in: [...branchIds] } }).select('tenantId').lean();
    for (const b of branchDocs || []) {
      const bid = String(b._id);
      branchTenantMap.set(
        bid,
        b.tenantId != null && b.tenantId !== '' ? String(b.tenantId) : `branch:${bid}`,
      );
    }
  }

  const resolveBatchTenant = (entity = {}) => {
    if (entity.tenantId != null && String(entity.tenantId) !== '') return String(entity.tenantId);
    const raw = entity.branchId;
    if (!raw) return null;
    const bid = typeof raw === 'object' && raw._id != null ? String(raw._id) : String(raw);
    return branchTenantMap.get(bid) || null;
  };

  const actorTenantId = resolveBatchTenant(enrichedActor);
  const actorRole = getMessagingRole(reqUser);
  const out = [];

  for (const rawConv of list) {
    const cid = String(rawConv?.conversationId || '');
    const id = String(rawConv?.otherUser?.id || '');
    const isGroupConv = cid.startsWith('group_') || String(rawConv?.otherUser?.role || '') === 'group';
    if (!isGroupConv && !isSpecialPeerId(id) && !teacherById.has(id) && !studentById.has(id)) {
      continue;
    }

    let conv = rawConv;
    if (id === 'admin' && rootAdminSettings) {
      conv = {
        ...rawConv,
        otherUser: {
          ...rawConv.otherUser,
          name: (rootAdminSettings.adminName && String(rootAdminSettings.adminName).trim()) || rawConv.otherUser.name,
          avatar: rootAdminSettings.adminAvatar || rawConv.otherUser.avatar || '',
        },
      };
    } else {
      const liveTeacher = teacherById.get(id);
      const liveStudent = studentById.get(id);
      const live = liveTeacher || liveStudent;
      if (live) {
        conv = {
          ...rawConv,
          otherUser: {
            ...rawConv.otherUser,
            name: (live.name && String(live.name).trim()) || rawConv.otherUser.name,
            avatar: live.avatar || rawConv.otherUser.avatar || '',
            ...(liveTeacher?.adminRole ? { adminRole: liveTeacher.adminRole } : {}),
          },
        };
      }
    }

    if (isSuperStaffForbiddenPair(reqUser, conv?.otherUser)) continue;

    if (!cid || cid.startsWith('group_') || cid.includes('system_ai_support') || cid.includes('ALL_')) {
      const perm = { canSend: true, readOnly: false, readOnlyReason: '' };
      out.push({ ...conv, canSend: perm.canSend, readOnly: perm.readOnly });
      continue;
    }

    let peerId = conv.otherUser?.id ? String(conv.otherUser.id) : '';
    let peerRole = conv.otherUser?.role ? String(conv.otherUser.role) : '';
    let peerAdminRole = conv.otherUser?.adminRole || null;
    if (!peerId) {
      const tokens = parseDirectConversationTokens(cid) || [];
      const peerToken = tokens.find((t) => t.id !== actorId && !(isAdminLevelAccount(reqUser) && t.id === 'admin'));
      if (peerToken) {
        peerId = peerToken.id;
        peerRole = peerToken.role;
      }
    }
    if (!peerId || peerId === 'ai_support') {
      out.push({ ...conv, canSend: true, readOnly: false });
      continue;
    }

    const peerTeacher = teacherById.get(peerId);
    const peerStudent = studentById.get(peerId);
    if (!peerAdminRole && peerTeacher) {
      peerAdminRole = peerTeacher.adminRole || null;
      peerRole = peerTeacher.role || peerRole;
    }

    if (isSuperStaffForbiddenPair(reqUser, { id: peerId, role: peerRole, adminRole: peerAdminRole })) {
      continue;
    }

    if (blockedPeers.has(peerId)) {
      out.push({
        ...conv,
        canSend: false,
        readOnly: true,
        readOnlyReason: 'Cuộc trò chuyện đang bị chặn liên hệ — chỉ có thể xem lại lịch sử.',
      });
      continue;
    }

    let resolved = null;
    let recipientTenantId = null;
    if (peerId === 'admin') {
      const engine = {
        ok: true,
        isBroadcast: false,
        peer: { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN', name: 'Super Admin' },
        productRole: PRODUCT_ROLES.SUPER_ADMIN,
        transportRole: 'admin',
        finalReceiverId: 'admin',
      };
      resolved = {
        ok: true,
        isBroadcast: false,
        recipient: {
          id: 'admin',
          tenantId: null,
          branchId: null,
          branchCode: '',
          productRole: PRODUCT_ROLES.SUPER_ADMIN,
          adminRole: 'SUPER_ADMIN',
          transportRole: 'admin',
          name: 'Super Admin',
          status: null,
        },
        _engine: engine,
      };
    } else if (peerRole === 'student' && peerStudent) {
      const p = { ...peerStudent, id: String(peerStudent._id) };
      recipientTenantId = resolveBatchTenant(p);
      resolved = {
        ok: true,
        isBroadcast: false,
        recipient: {
          id: p.id,
          tenantId: recipientTenantId,
          branchId: p.branchId != null && p.branchId !== '' ? String(p.branchId) : null,
          branchCode: p.branchCode ? String(p.branchCode) : '',
          productRole: PRODUCT_ROLES.STUDENT,
          adminRole: null,
          transportRole: 'student',
          name: p.name || null,
          status: p.status || null,
        },
        _engine: {
          ok: true,
          peer: p,
          productRole: PRODUCT_ROLES.STUDENT,
          transportRole: 'student',
          finalReceiverId: p.id,
        },
      };
    } else if (peerTeacher || peerStudent) {
      const raw = peerTeacher || peerStudent;
      const p = { ...raw, id: String(raw._id) };
      const isStu = !peerTeacher;
      const productRole = isStu
        ? PRODUCT_ROLES.STUDENT
        : (resolveProductRole({ id: p.id, role: p.role, adminRole: p.adminRole })
          || (p.role === 'teacher' ? PRODUCT_ROLES.TEACHER : PRODUCT_ROLES.STAFF));
      const transportRole = isStu
        ? 'student'
        : getMessagingRole({ id: p.id, role: p.role, adminRole: p.adminRole });
      recipientTenantId = resolveBatchTenant(p);
      resolved = {
        ok: true,
        isBroadcast: false,
        recipient: {
          id: p.id,
          tenantId: recipientTenantId,
          branchId: p.branchId != null && p.branchId !== '' ? String(p.branchId) : null,
          branchCode: p.branchCode ? String(p.branchCode) : '',
          productRole,
          adminRole: p.adminRole || null,
          transportRole,
          name: p.name || null,
          status: p.status || null,
        },
        _engine: {
          ok: true,
          peer: p,
          productRole,
          transportRole,
          finalReceiverId: p.id,
        },
      };
    } else {
      resolved = { ok: false, reason: 'Không tìm thấy liên hệ' };
    }

    const dec = await evaluateDirectSendFromPreloaded({
      enrichedActor,
      receiverId: peerId,
      hint: peerRole,
      resolved,
      actorTenantId,
      recipientTenantId,
      preloadedActor: true,
      preloadedPeer: true,
    });
    const isTeacherStudentPair = (
      (actorRole === 'teacher' && peerRole === 'student')
      || (actorRole === 'student' && peerRole === 'teacher')
    );
    if (!dec.allowed) {
      const reason = isTeacherStudentPair
        ? 'Phân công giảng dạy đã kết thúc — chỉ có thể xem lại lịch sử tin nhắn.'
        : (dec.reason || 'Bạn không có quyền gửi tin mới trong hội thoại này.');
      out.push({
        ...conv,
        canSend: false,
        readOnly: true,
        readOnlyReason: reason,
      });
    } else {
      out.push({ ...conv, canSend: true, readOnly: false });
    }
  }

  return out;
}

async function resolveAndValidateGroupParticipants(rawParticipants, actorUser, { resolvedGroupType, resolvedClassId } = {}) {
  const mongoose = require('mongoose');
  const actorId = String(actorUser?.id || actorUser?._id || '');
  const isDewAdmin = hasGiaSuTinHoc24hGroupManagePermission(actorUser);
  const rawIds = [...new Set(
    (Array.isArray(rawParticipants) ? rawParticipants : [])
      .map((p) => String(p?.userId || '').trim())
      .filter((id) => id && id !== actorId),
  )];
  if (!rawIds.length) return { ok: false, status: 400, message: 'Vui lòng chọn ít nhất một thành viên khác bạn' };

  const validObjIds = rawIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
  const [studentDocs, teacherDocs] = await Promise.all([
    validObjIds.length
      ? Student.find({ _id: { $in: validObjIds }, status: { $nin: ['deleted', 'cancelled', 'archived'] } })
        .select('_id name role accountType freePortal branchId teacherId enrollments status accountLocked')
        .lean()
      : Promise.resolve([]),
    validObjIds.length
      ? Teacher.find({ _id: { $in: validObjIds }, status: { $nin: ['suspended', 'inactive'] } })
        .select('_id name role adminRole branchId')
        .lean()
      : Promise.resolve([]),
  ]);

  const studentMap = new Map(studentDocs.map((s) => [String(s._id), s]));
  const teacherMap = new Map(teacherDocs.map((t) => [String(t._id), t]));
  const discoverableSet = !isDewAdmin
    ? new Set((await listDiscoverableContacts(actorUser)).map((c) => String(c.id)))
    : null;
  let classAccessSet = null;
  if (resolvedGroupType === 'dewskill_class' && resolvedClassId) {
    const accessRows = await StudentGiaSuTinHoc24hClassAccess.find({
      classId: resolvedClassId,
      isVisible: { $ne: false },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    }).select('studentId').lean();
    classAccessSet = new Set(accessRows.map((a) => String(a.studentId)));
  }

  const resolved = [];
  for (const uid of rawIds) {
    if (uid === 'admin') {
      if (!isDewAdmin) {
        return { ok: false, status: 403, message: 'Không thể thêm quản trị cấp cao ngoài phạm vi vào nhóm' };
      }
      resolved.push({ userId: 'admin', name: 'Super Admin', role: 'admin', joinedAt: new Date() });
      continue;
    }
    const st = studentMap.get(uid);
    const tc = teacherMap.get(uid);
    if (!st && !tc) {
      return { ok: false, status: 400, message: 'Thành viên được chọn không tồn tại hoặc đã bị khóa' };
    }
    if (await isBlockedBetween(actorId, uid)) {
      return { ok: false, status: 403, message: 'Không thể thêm người dùng đang có chặn liên hệ' };
    }
    const realName = String((st || tc).name || '').trim() || 'Thành viên';
    const realRole = st ? 'student' : (normalizeGroupRole(tc.adminRole) || normalizeGroupRole(tc.role) || 'teacher');

    if (resolvedGroupType === 'dewskill_class') {
      if (st && String(st.accountType || '').toLowerCase() !== 'dewskill' && st.freePortal !== true) {
        return { ok: false, status: 403, message: 'Nhóm lớp GiaSuTinHoc24h chỉ nhận học viên GiaSuTinHoc24h' };
      }
      if (st && classAccessSet && !isDewAdmin && !classAccessSet.has(uid)) {
        return { ok: false, status: 403, message: 'Học viên chưa thuộc lớp GiaSuTinHoc24h này' };
      }
      if (!isDewAdmin && !discoverableSet.has(uid)) {
        return { ok: false, status: 403, message: 'Bạn không có quyền thêm thành viên ngoài phạm vi phụ trách' };
      }
    } else if (!isDewAdmin) {
      if (!discoverableSet.has(uid)) {
        return { ok: false, status: 403, message: 'Chỉ được thêm người trong danh bạ được phân công/phạm vi của bạn' };
      }
    } else if (isHighAdminAccount(actorUser) && st) {
      // HIGH_ADMIN được quản trị tạo nhóm lớp nếu cần, nhưng vẫn log/giữ kiểm soát chặt
    }

    resolved.push({ userId: uid, name: realName.slice(0, 100), role: realRole, joinedAt: new Date() });
  }
  return { ok: true, participants: resolved };
}

async function filterAliveConversationPeers(conversations) {
  const peerIds = [...new Set(
    (conversations || [])
      .map((c) => String(c?.otherUser?.id || ''))
      .filter((id) => id && !isSpecialPeerId(id)),
  )];
  const hasRootAdmin = (conversations || []).some((c) => String(c?.otherUser?.id || '') === 'admin');
  if (peerIds.length === 0 && !hasRootAdmin) return conversations || [];

  const mongoose = require('mongoose');
  const objectIds = peerIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
  const SystemSettings = require('../models/SystemSettings');
  const [teachers, students, rootAdminSettings] = await Promise.all([
    objectIds.length ? Teacher.find({ _id: { $in: objectIds } }).select('_id name avatar adminRole').lean() : Promise.resolve([]),
    objectIds.length ? Student.find({ _id: { $in: objectIds } }).select('_id name avatar').lean() : Promise.resolve([]),
    hasRootAdmin ? SystemSettings.findOne({ _key: 'main' }).select('adminName adminAvatar').lean().catch(() => null) : Promise.resolve(null),
  ]);
  const liveById = new Map();
  for (const t of teachers) {
    liveById.set(String(t._id), { name: t.name || '', avatar: t.avatar || '', adminRole: t.adminRole || null });
  }
  for (const s of students) {
    liveById.set(String(s._id), { name: s.name || '', avatar: s.avatar || '', adminRole: null });
  }

  return (conversations || [])
    .filter((c) => {
      const id = String(c?.otherUser?.id || '');
      if (isSpecialPeerId(id)) return true;
      return liveById.has(id);
    })
    .map((c) => {
      const id = String(c?.otherUser?.id || '');
      if (id === 'admin' && rootAdminSettings) {
        return {
          ...c,
          otherUser: {
            ...c.otherUser,
            name: (rootAdminSettings.adminName && String(rootAdminSettings.adminName).trim()) || c.otherUser.name,
            avatar: rootAdminSettings.adminAvatar || c.otherUser.avatar || '',
          },
        };
      }
      const live = liveById.get(id);
      if (!live) return c;
      return {
        ...c,
        otherUser: {
          ...c.otherUser,
          name: (live.name && String(live.name).trim()) || c.otherUser.name,
          avatar: live.avatar || c.otherUser.avatar || '',
          ...(live.adminRole ? { adminRole: live.adminRole } : {}),
        },
      };
    });
}

function toClientMessage(doc) {
  const plain = doc?.toObject ? doc.toObject() : { ...(doc || {}) };
  return sanitizeMessageDoc(plain);
}

/** Hiển thị tin nhắn tới học viên: STAFF vs SUPER_ADMIN */
const DEPT_STAFF_LABEL = 'Phòng Giáo Vụ';
const DEPT_SUPER_LABEL = 'ADMIN CẤP CAO';

function staffDisplayName(rawName, branchCode) {
  return (rawName && rawName.trim()) ? rawName.trim() : 'Nhân viên';
}

function deptOutboundToStudent(reqUser) {
  if (isStaffAccount(reqUser)) return DEPT_STAFF_LABEL;
  if (isAdminLevelAccount(reqUser)) return DEPT_SUPER_LABEL;
  if (reqUser.role === 'admin' || reqUser.role === 'staff') return DEPT_SUPER_LABEL;
  return null;
}
// AdminUser was wrong, they are stored in Teacher

// ══ GET /api/messages/contacts  ── Phase 6: MessagingPolicy.canDiscoverContacts ══
// Orchestration: messagingContactsService loads candidates → policy filters.
router.get('/contacts', messagesGuard('contacts'), dataScopeObserve('message'), async (req, res) => {
  try {
    const { listDiscoverableContacts } = require('../services/messagingContactsService');
    const { branch_id: queryBranchId, mode } = req.query;
    const compact = String(mode || '').toLowerCase() === 'compact';
    const data = await listDiscoverableContacts(req.user, { queryBranchId, compact });
    res.json({ success: true, data });
  } catch (err) {
    logger.error('[CONTACTS]', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Danh sách lớp GiaSuTinHoc24h, tài khoản GiaSuTinHoc24h, giảng viên và các nhóm theo lớp ──
router.get('/dewskill-class-group-options', async (req, res) => {
  try {
    if (!req.user || req.user.role === 'student') {
      return res.status(403).json({ success: false, message: 'Chỉ Admin hoặc Giảng viên được sử dụng tính năng này' });
    }
    const actorId = String(req.user.id || req.user._id || '');
    const hasDewPerm = hasGiaSuTinHoc24hGroupManagePermission(req.user);
    const isTeacherUser = req.user.role === 'teacher';
    if (!hasDewPerm && !isTeacherUser) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền quản lý nhóm lớp GiaSuTinHoc24h' });
    }
    const nowMs = Date.now();

    const groupFilter = hasDewPerm
      ? { $or: [{ groupType: 'dewskill_class' }, { dewskillClassId: { $ne: null } }] }
      : {
        $and: [
          { $or: [{ groupType: 'dewskill_class' }, { dewskillClassId: { $ne: null } }] },
          { 'participants.userId': actorId },
        ],
      };

    if (!hasDewPerm) {
      const groupDocs = await Group.find(groupFilter).sort({ updatedAt: -1 }).lean();
      const enrichedGroupDocs = await enrichGroupDocuments(groupDocs);
      const groups = enrichedGroupDocs.map((g) => ({
        ...g,
        id: String(g._id),
        dewskillClassId: g.dewskillClassId ? String(g.dewskillClassId) : null,
      }));
      return res.json({
        success: true,
        data: { classes: [], students: [], teachers: [], groups },
      });
    }

    const [classDocs, accessDocs, studentDocs, teacherDocs, groupDocs] = await Promise.all([
      GiaSuTinHoc24hClass.find({ isActive: { $ne: false } })
        .select('_id name code tier grade sortOrder')
        .sort({ sortOrder: 1, name: 1 })
        .lean(),
      StudentGiaSuTinHoc24hClassAccess.find({ isVisible: { $ne: false } })
        .select('studentId classId accessLevel expiresAt')
        .lean(),
      Student.find({
        $or: [{ accountType: 'dewskill' }, { freePortal: true }],
        status: { $nin: ['deleted', 'cancelled', 'archived'] },
      })
        .select('_id name phone avatar email status accountType freePortal')
        .sort({ name: 1 })
        .lean(),
      Teacher.find({
        role: 'teacher',
        status: { $in: ['Active', 'active'] },
      })
        .select('_id name phone avatar role adminRole')
        .sort({ name: 1 })
        .lean(),
      Group.find(groupFilter).sort({ updatedAt: -1 }).lean(),
    ]);

    const classStudentMap = new Map();
    const studentClassMap = new Map();
    for (const acc of accessDocs) {
      if (acc.expiresAt && new Date(acc.expiresAt).getTime() <= nowMs) continue;
      const cid = String(acc.classId || '');
      const sid = String(acc.studentId || '');
      if (!cid || !sid) continue;
      if (!classStudentMap.has(cid)) classStudentMap.set(cid, new Set());
      classStudentMap.get(cid).add(sid);
      if (!studentClassMap.has(sid)) studentClassMap.set(sid, new Set());
      studentClassMap.get(sid).add(cid);
    }

    const classes = classDocs.map((cls) => {
      const id = String(cls._id);
      const studentIds = [...(classStudentMap.get(id) || [])];
      return {
        id,
        name: cls.name || '',
        code: cls.code || '',
        tier: cls.tier || '',
        grade: cls.grade ?? null,
        studentIds,
        studentCount: studentIds.length,
      };
    });

    const students = studentDocs.map((st) => {
      const id = String(st._id);
      return {
        id,
        name: st.name || 'Học viên GiaSuTinHoc24h',
        phone: st.phone || '',
        email: st.email || '',
        avatar: st.avatar || '',
        role: 'student',
        accountType: 'dewskill',
        classIds: [...(studentClassMap.get(id) || [])],
      };
    });

    const teachers = teacherDocs.map((t) => ({
      id: String(t._id),
      name: t.name || 'Giảng viên',
      phone: t.phone || '',
      avatar: t.avatar || '',
      role: 'teacher',
      adminRole: t.adminRole || null,
    }));

    const enrichedGroupDocs = await enrichGroupDocuments(groupDocs);
    const groups = enrichedGroupDocs.map((g) => ({
      ...g,
      id: String(g._id),
      dewskillClassId: g.dewskillClassId ? String(g.dewskillClassId) : null,
    }));

    return res.json({
      success: true,
      data: { classes, students, teachers, groups },
    });
  } catch (err) {
    logger.error('[DEWSKILL-CLASS-GROUP-OPTIONS]', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});


// ── Lấy danh sách cuộc trò chuyện ──
router.get('/conversations/:userId', messagesGuard('conversations'), async (req, res) => {
  try {
    const userId = String(req.params.userId || '');
    const isSelf = String(req.user.id) === userId || String(req.user._id) === userId;
    const isRootMailbox = isSuperAdminAccount(req.user) && userId === 'admin';

    // Bảo vệ: chỉ chính user đó (hoặc SUPER_ADMIN đọc hộp thư gốc 'admin')
    if (!isSelf && !isRootMailbox) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xem thông tin này' });
    }

    // Branch Filtering logic
    const isSuperAdmin = isAdminLevelAccount(req.user);
    const userBranch = req.user.branchCode || '';

    // Legacy shared admin mailbox (senderId/receiverId === 'admin') - SUPER/HIGH only.
    // STAFF/SUPPORT must not inherit other staff's admin_admin traffic.
    const viewerTargetIds = isAdminLevelAccount(req.user) ? ['admin', String(userId)] : [String(userId)];
    const viewerTargetSet = new Set(viewerTargetIds);
    const matchQuery = {
      isGroup: { $ne: true },
      conversationId: { $not: /^group_/ },
      hiddenFor: { $nin: viewerTargetIds },
      $or: [
        { senderId: userId },
        { receiverId: userId },
        { 'aiMetadata.recipientId': String(userId) },
        ...(isAdminLevelAccount(req.user)
          ? [{ senderId: 'admin' }, { receiverId: 'admin' }, { 'aiMetadata.recipientId': 'admin' }]
          : [])
      ],
      $and: [
        { $or: [{ recipientRejected: { $ne: true } }, { senderId: String(userId) }] },
      ],
    };

    // If STAFF or TEACHER, filter by their branch (keep own empty-branch messages like AI/HIGH_ADMIN)
    if (!isSuperAdmin && userBranch) {
      matchQuery.$and.push(
        {
          $or: [
            { senderBranchCode: userBranch },
            { receiverBranchCode: userBranch },
            { 'aiMetadata.recipientId': String(userId) },
            {
              $and: [
                { $or: [{ senderBranchCode: { $in: ['', null] } }, { senderBranchCode: { $exists: false } }] },
                { $or: [{ receiverBranchCode: { $in: ['', null] } }, { receiverBranchCode: { $exists: false } }] },
              ],
            },
            // Không leak hộp chung admin cho STAFF/TEACHER
            ...(isAdminLevelAccount(req.user) ? [{ senderId: 'admin' }, { receiverId: 'admin' }] : [])
          ]
        },
      );
    }

    const messages = await Message.aggregate([
      { $match: matchQuery },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$conversationId',
          lastMessage: { $first: '$$ROOT' },
          unreadCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ['$receiverId', isAdminLevelAccount(req.user) ? ['admin', String(userId)] : [String(userId)]] },
                    { $eq: ['$isRead', false] },
                    { $ne: ['$messageType', 'system'] },
                    { $ne: ['$isRecalled', true] },
                    { $ne: ['$senderId', 'ai_support'] },
                  ]
                }, 1, 0,
              ]
            }
          },
        }
      },
      { $sort: { 'lastMessage.createdAt': -1 } },
    ]);

    const conversations = messages.map(m => {
      const lm = m.lastMessage;
      if (lm.senderId === 'ai_support' && lm.aiMetadata?.source === 'ai_auto_reply') {
        const viewerIsStudent = String(lm.receiverId) === String(userId);
        return {
          conversationId: m._id,
          otherUser: viewerIsStudent
            ? {
              id: lm.aiMetadata.recipientId || 'admin',
              name: lm.aiMetadata.recipientName || 'Giảng viên',
              role: lm.aiMetadata.recipientRole || 'teacher',
            }
            : {
              id: lm.aiMetadata.studentId || lm.receiverId,
              name: lm.aiMetadata.studentName || lm.receiverName || 'Học viên',
              role: 'student',
            },
          lastMessage: {
            content: lm.content,
            createdAt: lm.createdAt,
          },
          unreadCount: m.unreadCount,
        };
      }
      const isReceiver = viewerTargetSet.has(String(lm.receiverId || ''));
      return {
        conversationId: m._id,
        otherUser: {
          id: isReceiver ? lm.senderId : lm.receiverId,
          name: isReceiver ? lm.senderName : lm.receiverName,
          role: isReceiver ? lm.senderRole : lm.receiverRole,
        },
        lastMessage: {
          content: lm.isRecalled ? 'Tin nhắn đã được thu hồi' : lm.content,
          createdAt: lm.createdAt,
        },
        unreadCount: m.unreadCount,
      };
    });

    const withReadOnlyState = await resolveDirectSendPermissionsBatch(req.user, conversations);
    res.json({ success: true, data: withReadOnlyState });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Dọn tin nhắn orphan (peer đã xóa tài khoản) - SUPER/HIGH ──
router.post('/purge-orphans', messagesGuard('purge_orphans'), async (req, res) => {
  try {
    if (!isAdminLevelAccount(req.user) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Không có quyền dọn tin nhắn orphan' });
    }
    const result = await purgeOrphanMessages();
    res.json({
      success: true,
      message: `Đã xóa ${result.deletedMessages || 0} tin nhắn orphan`,
      data: result,
    });
  } catch (err) {
    logger.error('[MESSAGES] purge-orphans:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Tìm kiếm tin nhắn toàn cục (bỏ qua is_hidden) ──
router.get('/search/:userId', messagesGuard('search'), async (req, res) => {
  try {
    const userId = String(req.params.userId || '');
    const { q } = req.query;
    const isSelf = String(req.user.id) === userId || String(req.user._id) === userId;
    const isRootMailbox = isSuperAdminAccount(req.user) && userId === 'admin';

    if (!isSelf && !isRootMailbox) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền tìm kiếm' });
    }

    if (!q) return res.json({ success: true, data: [] });

    const { sanitizeRegex } = require('../middleware/sanitizeRegex');
    const safeQ = sanitizeRegex(q);
    const conversationId = String(req.query.conversationId || '');

    const isSuperAdmin = isAdminLevelAccount(req.user);
    const userBranch = req.user.branchCode || '';

    const searchQuery = {
      $and: [
        { $or: [{ recipientRejected: { $ne: true } }, { senderId: String(req.user.id) }] },
        {
          $or: [
            { senderId: userId },
            { receiverId: userId },
            ...(isAdminLevelAccount(req.user) ? [{ senderId: 'admin' }, { receiverId: 'admin' }] : []),
          ],
        },
        {
          $or: [
            { content: { $regex: safeQ, $options: 'i' } },
            { fileName: { $regex: safeQ, $options: 'i' } },
          ],
        },
      ],
    };

    if (conversationId) {
      let conversationIds = [conversationId];
      let isParticipant = false;
      if (conversationId.startsWith('group_')) {
        const mongoose = require('mongoose');
        const groupId = conversationId.slice('group_'.length);
        if (mongoose.Types.ObjectId.isValid(groupId)) {
          const group = await Group.findOne({
            _id: groupId,
            'participants.userId': String(req.user.id),
          }).select('_id').lean();
          isParticipant = Boolean(group) || isSuperAdminAccount(req.user);
        }
      } else {
        const expanded = expandConversationIdAliases(conversationId);
        conversationIds = expanded.ids;
        isParticipant = conversationIds.some((id) => canAccessDirectConversation(id, req.user));
      }

      if (!isParticipant) {
        return res.status(403).json({ success: false, message: 'Bạn không thuộc cuộc hội thoại này' });
      }

      searchQuery.conversationId = { $in: conversationIds };
      searchQuery.hiddenFor = { $ne: String(req.user.id) };
      if (conversationId.startsWith('group_')) searchQuery.$and.splice(1, 1);
    }

    if (!conversationId && !isSuperAdmin && userBranch) {
      searchQuery.$and.push(
        {
          $or: [
            { senderBranchCode: userBranch },
            { receiverBranchCode: userBranch },
            {
              $and: [
                { $or: [{ senderBranchCode: { $in: ['', null] } }, { senderBranchCode: { $exists: false } }] },
                { $or: [{ receiverBranchCode: { $in: ['', null] } }, { receiverBranchCode: { $exists: false } }] },
              ],
            },
          ],
        },
      );
    }

    const messages = await Message.find(searchQuery).sort({ createdAt: -1 }).limit(50);

    res.json({ success: true, data: sanitizeMessages(messages) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Lấy danh sách cuộc trò chuyện bị ẨN (phải đặt TRƯỚC /:conversationId vì không thì "hidden" bị coi là conversationId → 403) ──
router.get('/hidden', messagesGuard('hidden'), async (req, res) => {
  try {
    const userId = req.user.id;
    const hiddenRows = await ConversationVisibility.find({ hiddenByUsers: userId }).lean();
    const hiddenList = hiddenRows.map(r => r.conversationId);
    res.json({ success: true, data: hiddenList });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/pinned-conversations', messagesGuard('pinned_conversations'), async (req, res) => {
  try {
    const userIds = [...new Set([req.user.id, req.user._id].filter(Boolean).map(String))];
    const rows = await ConversationVisibility.find({ pinnedByUsers: { $in: userIds } })
      .select('conversationId')
      .lean();
    res.json({ success: true, data: rows.map((row) => row.conversationId) });
  } catch (err) {
    logger.error('[MESSAGES] pinned-conversations:', err.message);
    res.status(500).json({ success: false, message: 'Không thể tải danh sách hội thoại đã ghim.' });
  }
});

router.put('/pin-conversation/:conversationId', messagesGuard('pin_conversation'), async (req, res) => {
  try {
    const conversationId = String(req.params.conversationId || '');
    const { pinned } = req.body || {};
    if (!conversationId || typeof pinned !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Trạng thái ghim cuộc trò chuyện không hợp lệ.' });
    }

    const userIds = [...new Set([req.user.id, req.user._id].filter(Boolean).map(String))];
    let isParticipant = false;
    if (conversationId.startsWith('group_')) {
      const mongoose = require('mongoose');
      const groupId = conversationId.slice('group_'.length);
      if (mongoose.Types.ObjectId.isValid(groupId)) {
        isParticipant = Boolean(await Group.findOne({
          _id: groupId,
          'participants.userId': { $in: userIds },
        }).select('_id').lean());
      }
    } else {
      isParticipant = canAccessDirectConversation(conversationId, req.user);
    }

    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Bạn không thuộc cuộc hội thoại này.' });
    }

    const userId = String(req.user.id || req.user._id);
    const update = pinned
      ? { $addToSet: { pinnedByUsers: userId } }
      : { $pull: { pinnedByUsers: { $in: userIds } } };
    await ConversationVisibility.findOneAndUpdate(
      { conversationId },
      update,
      { upsert: pinned, returnDocument: 'after' },
    );
    res.json({ success: true, data: { conversationId, pinned } });
  } catch (err) {
    logger.error('[MESSAGES] pin-conversation:', err.message);
    res.status(500).json({ success: false, message: 'Không thể cập nhật ghim cuộc trò chuyện.' });
  }
});

// ── Báo cáo tin nhắn / người dùng vi phạm (UGC Safety) ──
router.post('/report', async (req, res) => {
  try {
    const reporterId = String(req.user?.id || req.user?._id || '');
    const reporterRole = getMessagingRole(req.user);
    const {
      conversationId = '',
      messageId = null,
      reportedUserId = '',
      reportedUserRole = '',
      reason = 'inappropriate',
      details = '',
    } = req.body || {};

    if (!conversationId && !reportedUserId && !messageId) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin cuộc trò chuyện hoặc nội dung cần báo cáo.' });
    }

    const ChatReport = require('../models/ChatReport');
    const ALLOWED_REASONS = new Set(['spam', 'harassment', 'inappropriate', 'scam', 'other']);
    const normalizedReason = ALLOWED_REASONS.has(String(reason)) ? String(reason) : 'other';

    let messageExcerpt = '';
    let resolvedReportedUserId = String(reportedUserId || '');
    let resolvedReportedRole = String(reportedUserRole || '');
    let resolvedConversationId = String(conversationId || '');

    if (messageId) {
      const mongoose = require('mongoose');
      if (!mongoose.Types.ObjectId.isValid(String(messageId))) {
        return res.status(400).json({ success: false, message: 'Mã tin nhắn không hợp lệ.' });
      }
      const msg = await Message.findById(messageId).select('senderId receiverId senderRole content conversationId isGroup groupId').lean();
      if (!msg) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy tin nhắn cần báo cáo.' });
      }
      let hasAccess = String(msg.senderId) === reporterId || String(msg.receiverId) === reporterId;
      if (!hasAccess && msg.isGroup && msg.groupId) {
        const grp = await Group.findById(msg.groupId).select('participants').lean();
        hasAccess = Boolean(grp?.participants?.some((p) => String(p.userId) === reporterId));
      } else if (!hasAccess && msg.conversationId && !String(msg.conversationId).startsWith('group_')) {
        hasAccess = canAccessDirectConversation(msg.conversationId, req.user);
      }
      if (!hasAccess && !isSuperAdminAccount(req.user)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền báo cáo tin nhắn này.' });
      }
      messageExcerpt = String(msg.content || '').slice(0, 500);
      if (!resolvedReportedUserId) resolvedReportedUserId = String(msg.senderId || '');
      if (!resolvedReportedRole) resolvedReportedRole = String(msg.senderRole || '');
      if (!resolvedConversationId) resolvedConversationId = String(msg.conversationId || '');
    }

    if (!resolvedConversationId) {
      resolvedConversationId = buildConversationId(reporterRole, reporterId, resolvedReportedRole || 'user', resolvedReportedUserId || 'unknown');
    }

    const report = await ChatReport.create({
      reporterId,
      reporterRole,
      reportedUserId: resolvedReportedUserId,
      reportedUserRole: resolvedReportedRole,
      conversationId: resolvedConversationId,
      messageId: messageId ? String(messageId) : null,
      messageExcerpt,
      reason: normalizedReason,
      details: String(details || '').trim().slice(0, 1000),
    });

    const io = req.app?.get?.('io');
    const NotificationService = require('../services/NotificationService');
    await NotificationService.notifyAdmins(
      io,
      'Báo cáo nội dung tin nhắn',
      `Người dùng ${req.user?.name || reporterId} đã báo cáo vi phạm (${normalizedReason}) trong hội thoại ${resolvedConversationId}.`,
      { kind: 'chat_report', reportId: String(report._id), conversationId: resolvedConversationId },
      '/admin',
    ).catch((e) => logger.warn('[MESSAGES] notifyAdmins report error:', e.message));

    const { writeAudit } = require('../services/auditLogService');
    await writeAudit({
      action: 'CHAT_UGC_REPORTED',
      actorUserId: reporterId,
      actorRole: reporterRole,
      entityType: 'ChatReport',
      entityId: String(report._id),
      newValue: {
        reportedUserId: resolvedReportedUserId,
        conversationId: resolvedConversationId,
        messageId: messageId ? String(messageId) : null,
        reason: normalizedReason,
      },
      ip: req.ip || '',
      userAgent: String(req.headers['user-agent'] || ''),
    });

    return res.status(201).json({
      success: true,
      data: report,
      message: 'Đã ghi nhận báo cáo vi phạm. Quản trị viên sẽ xem xét xử lý.',
    });
  } catch (err) {
    logger.error('[MESSAGES] report error:', err);
    return res.status(500).json({ success: false, message: 'Không thể gửi báo cáo lúc này.' });
  }
});

// ── Danh sách người dùng đã chặn trong Chat ──
router.get('/blocks', async (req, res) => {
  try {
    const blockerId = String(req.user?.id || req.user?._id || '');
    const UserBlock = require('../models/UserBlock');
    const docs = await UserBlock.find({ blockerId }).sort({ createdAt: -1 }).lean();
    return res.json({
      success: true,
      data: docs,
      blockedUserIds: docs.map((d) => String(d.blockedId)),
    });
  } catch (err) {
    logger.error('[MESSAGES] get blocks error:', err);
    return res.status(500).json({ success: false, message: 'Không thể tải danh sách chặn.' });
  }
});

// ── Chặn người dùng trong Chat ──
router.post('/block', async (req, res) => {
  try {
    const blockerId = String(req.user?.id || req.user?._id || '');
    const blockerRole = getMessagingRole(req.user);
    const blockedId = String(req.body?.blockedUserId || '').trim();
    const blockedRole = String(req.body?.blockedUserRole || '').trim();
    const reason = String(req.body?.reason || '').trim().slice(0, 300);

    if (!blockedId || blockedId === blockerId) {
      return res.status(400).json({ success: false, message: 'Người dùng cần chặn không hợp lệ.' });
    }
    if (blockedId === 'admin' || blockedId === 'ai_support') {
      return res.status(403).json({ success: false, message: 'Không thể chặn tài khoản hỗ trợ hệ thống.' });
    }

    const UserBlock = require('../models/UserBlock');
    const doc = await UserBlock.findOneAndUpdate(
      { blockerId, blockedId },
      { $set: { blockerRole, blockedRole, reason } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).lean();

    const { writeAudit } = require('../services/auditLogService');
    await writeAudit({
      action: 'CHAT_USER_BLOCKED',
      actorUserId: blockerId,
      actorRole: blockerRole,
      entityType: 'UserBlock',
      entityId: blockedId,
      newValue: { blockedId, blockedRole, reason },
      ip: req.ip || '',
      userAgent: String(req.headers['user-agent'] || ''),
    });

    const io = req.app?.get?.('io');
    if (io) {
      io.to(blockerId).emit('chat:block-updated', { blockedId, blocked: true });
    }

    return res.status(201).json({
      success: true,
      data: doc,
      message: 'Đã chặn liên lạc với người dùng này.',
    });
  } catch (err) {
    logger.error('[MESSAGES] block error:', err);
    return res.status(500).json({ success: false, message: 'Không thể chặn người dùng lúc này.' });
  }
});

// ── Bỏ chặn người dùng trong Chat ──
router.delete('/block/:blockedUserId', async (req, res) => {
  try {
    const blockerId = String(req.user?.id || req.user?._id || '');
    const blockedId = String(req.params.blockedUserId || '').trim();
    if (!blockedId) {
      return res.status(400).json({ success: false, message: 'Thiếu mã người dùng.' });
    }
    const UserBlock = require('../models/UserBlock');
    await UserBlock.deleteOne({ blockerId, blockedId });

    const io = req.app?.get?.('io');
    if (io) {
      io.to(blockerId).emit('chat:block-updated', { blockedId, blocked: false });
    }

    return res.json({
      success: true,
      message: 'Đã bỏ chặn người dùng.',
    });
  } catch (err) {
    logger.error('[MESSAGES] unblock error:', err);
    return res.status(500).json({ success: false, message: 'Không thể bỏ chặn lúc này.' });
  }
});

// ── GiaSuTinHoc24h AI Auto-Reply (Inbox Giảng viên & Admin) ──
router.get('/ai-auto-reply/global', async (req, res) => {
  try {
    if (String(req.user?.role || '').toLowerCase() === 'student') {
      return res.status(403).json({ success: false, message: 'Học viên không có quyền truy cập cấu hình AI.' });
    }
    const { getGlobalAiAutoReplySettings } = require('../services/aiAutoReplyService');
    const data = await getGlobalAiAutoReplySettings();
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

router.put('/ai-auto-reply/global', async (req, res) => {
  try {
    const { updateGlobalAiAutoReplySettings } = require('../services/aiAutoReplyService');
    const data = await updateGlobalAiAutoReplySettings(req.user, req.body || {}, {
      io: req.app?.get?.('io'),
      notifyUser: req.app?.notifyUser,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

router.get('/ai-auto-reply/history', async (req, res) => {
  try {
    const { listAiAutoReplyHistory } = require('../services/aiAutoReplyService');
    const data = await listAiAutoReplyHistory(req.user, {
      page: req.query.page,
      limit: req.query.limit,
      status: req.query.status,
      conversationId: req.query.conversationId,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

router.post('/ai-auto-reply/:conversationId/admin-disable', async (req, res) => {
  try {
    const { adminDisableConversationAutoReply } = require('../services/aiAutoReplyService');
    const data = await adminDisableConversationAutoReply(req.user, req.params.conversationId, {
      io: req.app?.get?.('io'),
      notifyUser: req.app?.notifyUser,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

router.get('/ai-auto-reply/:conversationId', async (req, res) => {
  try {
    const { getConversationAiAutoReplyState } = require('../services/aiAutoReplyService');
    const data = await getConversationAiAutoReplyState(req.user, req.params.conversationId);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

router.put('/ai-auto-reply/:conversationId', async (req, res) => {
  try {
    const { updateConversationAiAutoReplyConfig } = require('../services/aiAutoReplyService');
    const data = await updateConversationAiAutoReplyConfig(req.user, req.params.conversationId, req.body || {}, {
      io: req.app?.get?.('io'),
      notifyUser: req.app?.notifyUser,
    });
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
});

// ── Lấy tin nhắn của cuộc trò chuyện ──
router.get('/:conversationId', messagesGuard('get_conversation'), async (req, res) => {
  try {
    const { conversationId } = req.params;

    // Bảo vệ: participant canonical HOẶC legacy admin_admin chỉ SUPER/HIGH
    const isGroupConv = String(conversationId || '').startsWith('group_');
    let isParticipant = false;
    let queryIds = [conversationId];
    if (isGroupConv) {
      const mongoose = require('mongoose');
      const groupId = String(conversationId).slice('group_'.length);
      if (mongoose.Types.ObjectId.isValid(groupId)) {
        const g = await Group.findOne({
          _id: groupId,
          'participants.userId': String(req.user.id),
        }).select('_id').lean();
        isParticipant = !!g || isSuperAdminAccount(req.user);
      }
    } else {
      const { canonical, ids } = expandConversationIdAliases(conversationId);
      queryIds = ids;
      isParticipant = ids.some((id) => canAccessDirectConversation(id, req.user));
      // Prefer canonical for response continuity when aliased
      if (canonical && canonical !== conversationId) {
        // still query both ids; access already checked
      }
    }

    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Bạn không thuộc cuộc hội thoại này' });
    }
    const readOnlyMeta = isGroupConv
      ? { canSend: true, readOnly: false, readOnlyReason: '', forbiddenSuperStaff: false }
      : await resolveDirectSendPermission(req.user, conversationId);
    if (readOnlyMeta.forbiddenSuperStaff) {
      return res.status(403).json({ success: false, message: 'Không được phép truy cập hội thoại này' });
    }
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 200));
    const filter = {
      conversationId: { $in: queryIds },
      hiddenFor: { $ne: req.user.id },
      $and: [{ $or: [{ recipientRejected: { $ne: true } }, { senderId: String(req.user.id) }] }],
    };
    const before = String(req.query.before || '').trim();
    if (before) {
      const mongoose = require('mongoose');
      const cursor = mongoose.Types.ObjectId.isValid(before)
        ? await Message.findOne({ _id: before, conversationId: { $in: queryIds } }).select('createdAt').lean()
        : null;
      if (!cursor) {
        return res.status(400).json({ success: false, message: 'Mốc tải tin cũ không hợp lệ' });
      }
      filter.$and.push({
        $or: [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
        ],
      });
    }
    const newestFirst = await Message.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1);
    const hasMore = newestFirst.length > limit;
    const messages = newestFirst.slice(0, limit).reverse();

    const sanitized = sanitizeMessages(messages);
    const enriched = await enrichMessageIdentities(sanitized);
    const viewerIdsForRead = new Set(
      isAdminLevelAccount(req.user)
        ? ['admin', String(req.user.id || ''), String(req.user._id || '')].filter(Boolean)
        : [String(req.user.id || ''), String(req.user._id || '')].filter(Boolean),
    );
    const dataWithReadState = enriched.map((m) => (
      m?.isGroup || m?.groupId || String(m?.conversationId || '').startsWith('group_')
        ? { ...m, isRead: resolveViewerReadState(m, viewerIdsForRead) }
        : m
    ));
    res.json({
      success: true,
      data: dataWithReadState,
      hasMore,
      canSend: readOnlyMeta.canSend,
      readOnly: readOnlyMeta.readOnly,
      ...(readOnlyMeta.readOnlyReason ? { readOnlyReason: readOnlyMeta.readOnlyReason } : {}),
      conversationId: expandConversationIdAliases(conversationId).canonical,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Lấy toàn bộ tin nhắn của một user (để đồng bộ) ──
router.get('/sync/:userId', messagesGuard('sync'), async (req, res) => {
  try {
    const userId = String(req.params.userId || '');
    const isSelf = String(req.user.id) === userId || String(req.user._id) === userId;
    const isRootMailbox = isSuperAdminAccount(req.user) && userId === 'admin';
    if (!isSelf && !isRootMailbox) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền đồng bộ dữ liệu này' });
    }

    const targetIds = [...new Set([
      userId,
      String(req.user.id || ''),
      String(req.user._id || ''),
      ...(isAdminLevelAccount(req.user) ? ['admin'] : []),
    ].filter(Boolean))];

    // Chỉ đồng bộ các nhóm mà user hiện là thành viên
    const userGroups = await Group.find({
      'participants.userId': { $in: targetIds },
    });
    const groupIds = userGroups.map(g => String(g._id));

    // Lấy tin nhắn cá nhân + tin nhắn nhóm
    // Legacy receiverId/senderId 'admin' chỉ cho SUPER/HIGH - không fan-out cho STAFF
    const syncRole = getMessagingRole(req.user);
    const broadcastIds = syncRole === 'student'
      ? ['ALL_USERS', 'ALL_STUDENTS']
      : syncRole === 'teacher'
        ? ['ALL_USERS', 'ALL_TEACHERS']
        : ['ALL_USERS'];
    const messages = await Message.find({
      $and: [
        { $or: [{ recipientRejected: { $ne: true } }, { senderId: String(req.user.id) }] },
        {
          $or: [
            { senderId: { $in: targetIds } },
            { receiverId: { $in: targetIds } },
            { 'aiMetadata.recipientId': { $in: targetIds } },
            { receiverId: { $in: broadcastIds } },
            ...(isAdminLevelAccount(req.user) ? [{ senderId: 'admin' }, { receiverId: 'admin' }, { 'aiMetadata.recipientId': 'admin' }] : []),
            ...(groupIds.length > 0 ? [
              { conversationId: { $in: groupIds.map(id => `group_${id}`) } },
              { groupId: { $in: groupIds } },
              { isGroup: true, groupId: { $in: groupIds } },
            ] : []),
          ],
        },
      ],
      hiddenFor: { $nin: targetIds }
    }).sort({ createdAt: -1 }).limit(1000);

    const sanitized = sanitizeMessages(messages.reverse());
    const enriched = await enrichMessageIdentities(sanitized);
    const selfIdSet = new Set(targetIds.map(String));
    const filteredSync = enriched.filter((m) => {
      if (m?.isGroup || m?.groupId || String(m?.conversationId || '').startsWith('group_')) return true;
      const sId = String(m?.senderId || '');
      const senderIsSelf = selfIdSet.has(sId) || (isAdminLevelAccount(req.user) && sId === 'admin');
      const peerObj = senderIsSelf
        ? {
          id: m?.receiver?.id || m?.receiverId,
          role: m?.receiver?.role || m?.receiverRole,
          adminRole: m?.receiver?.adminRole || null,
          productRole: m?.receiver?.productRole || null,
        }
        : {
          id: m?.sender?.id || m?.senderId,
          role: m?.sender?.role || m?.senderRole,
          adminRole: m?.sender?.adminRole || null,
          productRole: m?.sender?.productRole || null,
        };
      return !isSuperStaffForbiddenPair(req.user, peerObj);
    }).map((m) => (
      m?.isGroup || m?.groupId || String(m?.conversationId || '').startsWith('group_')
        ? { ...m, isRead: resolveViewerReadState(m, selfIdSet) }
        : m
    ));
    res.json({ success: true, data: filteredSync });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Create uploads/messages folder if not exists
const uploadDir = 'uploads/messages';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const allowedMsgExt = /\.(jpe?g|png|gif|webp|pdf|docx?|xlsx?|pptx?|zip|rar|7z|txt|mp4|webm|mp3|wav)$/i;
const allowedMsgMime = /^(image\/(jpeg|png|gif|webp)|application\/pdf|application\/zip|application\/x-zip-compressed|application\/x-rar-compressed|application\/vnd\.rar|application\/x-7z-compressed|application\/vnd\.[a-z0-9.+-]+|application\/msword|application\/x-ole-storage|application\/octet-stream|text\/plain|video\/(mp4|webm)|audio\/(mpeg|mp3|wav|x-wav|wave))$/i;
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const base = path.basename(file.originalname || 'file', ext).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${base}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const okMime = allowedMsgMime.test(file.mimetype || '');
    const okExt = allowedMsgExt.test(file.originalname || '');
    // Bắt buộc cả mime và extension (chống spoof một phía)
    if (okMime && okExt) return cb(null, true);
    cb(new Error('Định dạng file không được phép'));
  },
});

// ── Upload file ──
router.post('/upload', messagesGuard('upload'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Không có file' });
    normalizeMulterFile(req.file);

    const { validateUploadedFileMagic } = require('../utils/uploadSniff');
    const sniff = validateUploadedFileMagic(req.file.path, req.file.originalname || req.file.filename);
    if (!sniff.ok) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
      return res.status(400).json({
        success: false,
        message: 'Nội dung file không khớp định dạng khai báo',
        code: 'MAGIC_MISMATCH',
      });
    }

    const fileUrl = `/${req.file.path.replace(/\\/g, '/')}`;
    // Đăng ký FileAsset (Phase 8) - không chặn response nếu registry lỗi
    try {
      const fileService = require('../services/fileService');
      await fileService.registerUploadedFile(req.file, {
        category: 'messages',
        uploadedBy: String(req.user?.id || ''),
        uploadedByRole: req.user?.role || '',
        relatedType: 'message',
      });
    } catch (regErr) {
      logger.warn({ err: regErr.message }, '[MESSAGES] FileAsset register failed');
    }
    res.json({ success: true, url: fileUrl, name: req.file.originalname });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Gửi tin nhắn ──
router.post('/', messagesGuard('send'), async (req, res) => {
  try {
    const senderId = req.user.id;
    const senderRole = getMessagingRole(req.user);
    const senderName = req.user.name;

    const { receiverId, receiverName, receiverRole, content, isGroup, groupId, messageType, fileUrl, fileName, conversationId: bodyConversationId, payload } = req.body;

    const isBroadcast = receiverId === 'ALL_USERS' || receiverId === 'ALL_STUDENTS' || receiverId === 'ALL_TEACHERS';
    if (isBroadcast && !(req.user.role === 'admin' || req.user.role === 'staff')) {
      return res.status(403).json({ success: false, message: 'Chỉ admin/staff được gửi thông báo broadcast' });
    }
    if (isBroadcast && (receiverId === 'ALL_STUDENTS' || receiverId === 'ALL_USERS') && isHighAdminAccount(req.user)) {
      return res.status(403).json({ success: false, message: 'Admin cấp cao không gửi thông báo tới học viên' });
    }
    if (isBroadcast && isStaffAccount(req.user) && !req.user.branchId) {
      return res.status(403).json({ success: false, message: 'Nhân viên không thuộc chi nhánh không thể phát thông báo hàng loạt' });
    }
    if (isBroadcast && !isSuperAdminAccount(req.user) && !isHighAdminAccount(req.user) && receiverId === 'ALL_USERS') {
      return res.status(403).json({ success: false, message: 'Chỉ quản trị nền tảng được phát thông báo toàn hệ thống' });
    }

    // Broadcast keeps dedicated path (role/global rooms). DM/group use canonical service.
    if (isBroadcast) {
      const conversationId = [`${senderRole}_${senderId}`, `system_${String(receiverId).replace(/[^a-zA-Z0-9_]/g, '_')}`].sort().join('__');
      const ALLOWED_CLIENT_TYPES = new Set(['text', 'image', 'file', 'sticker', 'gif']);
      const safeType = ALLOWED_CLIENT_TYPES.has(messageType) ? messageType : 'text';
      const { resolveDiskPath } = require('../utils/messageFileRetention');
      const rawUrl = typeof fileUrl === 'string' ? fileUrl.trim() : '';
      if (rawUrl && (rawUrl.includes('..') || ((rawUrl.startsWith('/uploads/') || /^https?:\/\/[^/]+\/uploads\//i.test(rawUrl)) && !resolveDiskPath(rawUrl)))) {
        return res.status(400).json({ success: false, message: 'Đường dẫn tệp không hợp lệ' });
      }
      const message = await Message.create({
        conversationId,
        senderId,
        senderName: senderName || 'Admin',
        senderRole,
        senderBranchCode: req.user.branchCode || '',
        receiverId,
        receiverName: 'Thông báo hệ thống',
        receiverRole: 'system',
        receiverBranchCode: '',
        content,
        messageType: safeType,
        fileUrl: rawUrl,
        fileName: fileName || '',
        isGroup: false,
        groupId: null,
      });
      const clientMessage = toClientMessage(message);
      const io = req.app.get('io');
      const bCode = req.user.branchCode ? String(req.user.branchCode) : '';
      if (io) {
        if (receiverId === 'ALL_USERS') io.emit('message:receive', clientMessage);
        else if (receiverId === 'ALL_STUDENTS') {
          if (isStaffAccount(req.user) && bCode) io.to(`ALL_STUDENT_${bCode}`).emit('message:receive', clientMessage);
          else io.to('ALL_STUDENT').emit('message:receive', clientMessage);
        } else if (receiverId === 'ALL_TEACHERS') {
          if (isStaffAccount(req.user) && bCode) io.to(`ALL_TEACHER_${bCode}`).emit('message:receive', clientMessage);
          else io.to('ALL_TEACHER').emit('message:receive', clientMessage);
        }
        req.app.notifyUser(senderRole, senderId, 'message:sent', clientMessage);
      }
      const pushReceiver = receiverId === 'ALL_USERS'
        ? 'GLOBAL'
        : receiverId === 'ALL_STUDENTS'
          ? (isStaffAccount(req.user) && bCode ? `ALL_STUDENT_${bCode}` : 'ALL_STUDENT')
          : (isStaffAccount(req.user) && bCode ? `ALL_TEACHER_${bCode}` : 'ALL_TEACHER');
      require('../services/mobilePushService').dispatchToReceivers(pushReceiver, {
        type: 'SYSTEM',
        title: `Thông báo từ ${senderName || 'Trung tâm'}`,
        content: String(content || 'Bạn có tin nhắn thông báo mới từ trung tâm.'),
        payload: { kind: 'admin_broadcast', deepLink: 'thangtinhoc://messages' },
        notificationId: String(message._id),
      });
      return res.status(201).json({ success: true, data: clientMessage });
    }

    const { sendCanonicalMessage } = require('../services/directMessageService');
    const {
      runWithMessagingCorrelation,
      newCorrelationId,
    } = require('../services/messagingObservability');
    const correlationId = req.correlationId || req.headers['x-correlation-id'] || newCorrelationId('http');
    req.correlationId = correlationId;
    const result = await runWithMessagingCorrelation({
      correlationId,
      requestId: req.requestId || req.id || correlationId,
      channel: 'http',
    }, () => sendCanonicalMessage({
      sender: req.user,
      receiverId,
      receiverName,
      receiverRole,
      content,
      messageType,
      fileUrl,
      fileName,
      isGroup,
      groupId,
      conversationId: bodyConversationId || null,
      payload: payload && typeof payload === 'object' ? payload : null,
      notifyUser: req.app.notifyUser,
      io: req.app.get('io'),
    }));
    if (!result.ok) {
      return res.status(result.status || 400).json({
        success: false,
        message: result.message,
        ...(result.code ? { code: result.code } : {}),
        ...(result.policy ? { policy: result.policy } : {}),
      });
    }
    return res.status(201).json({ success: true, data: result.clientMessage });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Ẩn cuộc trò chuyện ──
router.post('/hide/:conversationId', messagesGuard('hide'), async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user.id;

    await ConversationVisibility.findOneAndUpdate(
      { conversationId },
      { $addToSet: { hiddenByUsers: userId } },
      { upsert: true, returnDocument: 'after' }
    );
    res.json({ success: true, message: 'Đã ẩn cuộc trò chuyện' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Đánh dấu đã đọc ──
router.put('/read/:conversationId', messagesGuard('read'), async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const { conversationId } = req.params;
    const readerId = req.user.id;
    const isGroupConv = String(conversationId || '').startsWith('group_');
    let allowed = false;
    if (isGroupConv) {
      const groupId = String(conversationId).slice('group_'.length);
      if (mongoose.Types.ObjectId.isValid(groupId)) {
        const readerIds = isAdminLevelAccount(req.user)
          ? ['admin', String(readerId)]
          : [String(readerId)];
        const g = await Group.findOne({
          _id: groupId,
          $or: [
            { 'participants.userId': { $in: readerIds } },
            { 'createdBy.userId': { $in: readerIds } },
          ],
        }).select('_id').lean();
        allowed = !!g || isAdminLevelAccount(req.user);
      }
    } else {
      const { ids } = expandConversationIdAliases(conversationId);
      allowed = ids.some((id) => canAccessDirectConversation(id, req.user));
    }
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Thao tác không hợp lệ' });
    }

    const receiverTargets = isAdminLevelAccount(req.user)
      ? ['admin', String(readerId)]
      : [String(readerId)];

    const readIds = isGroupConv
      ? [conversationId]
      : expandConversationIdAliases(conversationId).ids;

    const filter = isGroupConv
      ? {
        conversationId,
        senderId: { $nin: receiverTargets },
        readBy: { $nin: receiverTargets },
      }
      : {
        conversationId: { $in: readIds },
        receiverId: { $in: receiverTargets },
        isRead: false,
        recipientRejected: { $ne: true },
      };

    const updateDoc = isGroupConv
      ? {
        $addToSet: { readBy: { $each: receiverTargets } },
        $set: { readAt: new Date() },
      }
      : {
        $set: { isRead: true, readAt: new Date() },
        $addToSet: { readBy: { $each: receiverTargets } },
      };

    await Message.updateMany(filter, updateDoc);

    if (typeof req.app.notifyUser === 'function') {
      req.app.notifyUser(getMessagingRole(req.user), String(readerId), 'message:read_ack', {
        conversationId,
        readerId: String(readerId),
        selfSync: true,
      });
    }
    res.json({ success: true, message: 'Đã đánh dấu đọc' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Ghim tin nhắn ──
router.put('/:conversationId/pin', messagesGuard('reaction'), async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { messageId } = req.body;
    const message = await Message.findOne({ _id: messageId, conversationId });
    if (!message) return res.status(404).json({ success: false, message: 'Không tìm thấy tin nhắn' });

    const isGroupConv = String(conversationId).startsWith('group_');
    let canPin = false;
    if (isGroupConv) {
      const groupId = String(conversationId).slice('group_'.length);
      const group = await Group.findById(groupId).select('participants').lean();
      canPin = Boolean(
        group?.participants?.some((p) => String(p.userId) === String(req.user.id))
        || isSuperAdminAccount(req.user),
      );
    } else {
      canPin = canAccessDirectConversation(conversationId, req.user);
      if (canPin) {
        const perm = await resolveDirectSendPermission(req.user, conversationId);
        if (!perm.canSend) {
          return res.status(403).json({ success: false, message: perm.readOnlyReason || 'Cuộc trò chuyện chỉ đọc — không thể ghim tin nhắn' });
        }
      }
    }
    if (!canPin) {
      return res.status(403).json({ success: false, message: 'Bạn không thuộc cuộc hội thoại này' });
    }

    // Toggle pin status
    message.isPinned = !message.isPinned;
    await message.save();

    // If it is pinned, unpin all others in this conversation
    if (message.isPinned) {
      await Message.updateMany(
        { conversationId, _id: { $ne: message._id }, isPinned: true },
        { $set: { isPinned: false } }
      );
    }

    const io = req.app.get('io');
    if (io) {
      const pinPayload = {
        conversationId,
        messageId: String(message._id),
        isPinned: message.isPinned
      };
      if (conversationId.startsWith('group_')) {
        io.to(conversationId).emit('message:pinned', pinPayload);
      } else {
        const parts = (conversationId || '').split('__');
        parts.forEach(p => {
          if (!p) return;
          const sepIdx = p.indexOf('_');
          if (sepIdx <= 0) return;
          const role = p.slice(0, sepIdx);
          const id = p.slice(sepIdx + 1);
          if (role && id) {
            req.app.notifyUser(role, id, 'message:pinned', pinPayload);
          }
        });
      }
    }

    res.json({ success: true, message: message.isPinned ? 'Đã ghim tin nhắn' : 'Đã bỏ ghim', pinnedMessageId: message.isPinned ? message._id : null });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Phản ứng (Reaction) ──
router.patch('/:messageId/reaction', messagesGuard('reaction'), async (req, res) => {
  try {
    const { messageId } = req.params;
    const { type } = req.body;
    if (!['like', 'heart', 'laugh', 'wow', 'sad', 'angry'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Loại reaction không hợp lệ' });
    }
    const userId = req.user.id;
    const userName = req.user.name;

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Không tìm thấy tin nhắn' });
    if (String(message.conversationId || '').includes('system_ai_support')) {
      return res.status(403).json({ success: false, message: 'Không thể thả cảm xúc trong cuộc trò chuyện với Trợ lý AI' });
    }

    // BUG-04: Kiểm tra user thuộc cuộc hội thoại
    if (message.isGroup && message.groupId) {
      const group = await Group.findById(message.groupId).select('participants').lean();
      const isMember = group && (group.participants || []).some(p => String(p.userId) === String(userId));
      if (!isMember && !isSuperAdminAccount(req.user)) {
        return res.status(403).json({ success: false, message: 'Bạn không thuộc nhóm chat này' });
      }
    } else {
      const isParticipant = String(message.senderId) === String(userId) ||
        String(message.receiverId) === String(userId) ||
        String(message.aiMetadata?.recipientId || '') === String(userId) ||
        (isAdminLevelAccount(req.user) && (message.senderId === 'admin' || message.receiverId === 'admin' || message.aiMetadata?.recipientId === 'admin'));
      if (!isParticipant) {
        return res.status(403).json({ success: false, message: 'Bạn không thuộc cuộc hội thoại này' });
      }
      const perm = await resolveDirectSendPermission(req.user, message.conversationId);
      if (!perm.canSend) {
        return res.status(403).json({ success: false, message: perm.readOnlyReason || 'Cuộc trò chuyện chỉ đọc — không thể thả cảm xúc' });
      }
    }

    const userReactions = message.reactions.filter(r => String(r.userId) === String(userId));
    const isSameReaction = userReactions.some(r => r.type === type);
    message.reactions = message.reactions.filter(r => String(r.userId) !== String(userId));
    if (!isSameReaction) {
      message.reactions.push({ type, userId, userName });
    }

    await message.save();

    // Phát real-time via Socket.io
    const io = req.app.get('io');
    if (io) {
      if (message.isGroup && message.groupId) {
        io.to(`group_${message.groupId}`).emit('message:reaction', {
          messageId: message._id,
          reactions: message.reactions,
          groupId: message.groupId,
          conversationId: message.conversationId
        });
      } else {
        // BUG-16: Parse conversationId đúng bằng indexOf thay vì split
        const parts = (message.conversationId || '').split('__');
        parts.forEach(p => {
          if (!p) return;
          const sepIdx = p.indexOf('_');
          if (sepIdx <= 0) return;
          const role = p.slice(0, sepIdx);
          const id = p.slice(sepIdx + 1);
          if (role && id) {
            req.app.notifyUser(role, id, 'message:reaction', {
              messageId: message._id,
              reactions: message.reactions,
              conversationId: message.conversationId
            });
          }
        });

        if (message.conversationId && message.conversationId.includes('system_ai_support')) {
          io.to('ALL_SUPPORT').emit('message:reaction', {
            messageId: message._id,
            reactions: message.reactions,
            conversationId: message.conversationId
          });
        }
      }
    }

    res.json({ success: true, data: message.reactions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Thu hồi tin nhắn ──
router.patch('/:messageId/recall', messagesGuard('recall'), async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Không tìm thấy tin nhắn' });

    const senderMatch = String(message.senderId) === String(userId)
      || (isSuperAdminAccount(req.user) && message.senderId === 'admin');
    if (!senderMatch) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thu hồi tin nhắn này' });
    }

    // 24h limit check
    const now = new Date();
    const sentAt = new Date(message.createdAt);
    const diffHours = (now - sentAt) / (1000 * 60 * 60);
    if (diffHours > 24) {
      return res.status(403).json({ success: false, message: 'Chỉ có thể thu hồi tin nhắn trong vòng 24 giờ kể từ lúc gửi' });
    }

    // BUG-11: Xóa file đính kèm khi thu hồi
    if (['file', 'image'].includes(message.messageType) && message.fileUrl && !message.fileExpired) {
      const { expireMessageFile } = require('../utils/messageFileRetention');
      await expireMessageFile(message, { save: false });
    }

    message.isRecalled = true;
    message.content = 'Tin nhắn đã được thu hồi';
    await message.save();

    const io = req.app.get('io');
    if (io) {
      if (message.isGroup && message.groupId) {
        io.to(`group_${message.groupId}`).emit('message:recall', {
          messageId: message._id,
          groupId: message.groupId,
          conversationId: message.conversationId,
        });
      } else {
        // BUG-08: Parse conversationId đúng bằng indexOf thay vì split('_')
        const parts = (message.conversationId || '').split('__');
        parts.forEach(p => {
          if (!p) return;
          const sepIdx = p.indexOf('_');
          if (sepIdx <= 0) return;
          const role = p.slice(0, sepIdx);
          const id = p.slice(sepIdx + 1);
          if (role && id) {
            req.app.notifyUser(role, id, 'message:recall', {
              messageId: message._id,
              conversationId: message.conversationId
            });
          }
        });

        if (message.conversationId && message.conversationId.includes('system_ai_support')) {
          io.to('ALL_SUPPORT').emit('message:recall', {
            messageId: message._id,
            conversationId: message.conversationId
          });
        }
      }
    }

    res.json({ success: true, data: message });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Xóa mềm tin nhắn (Chỉ xóa phía mình) ──
router.patch('/:messageId/soft-delete', messagesGuard('soft_delete'), async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ success: false, message: 'Không tìm thấy tin nhắn' });

    // BUG-04: Kiểm tra user thuộc cuộc hội thoại trước khi cho xóa
    if (message.isGroup && message.groupId) {
      const group = await Group.findById(message.groupId).select('participants').lean();
      const isMember = group && (group.participants || []).some(p => String(p.userId) === String(userId));
      if (!isMember && !isSuperAdminAccount(req.user)) {
        return res.status(403).json({ success: false, message: 'Bạn không thuộc nhóm chat này' });
      }
    } else {
      const isParticipant = String(message.senderId) === String(userId) ||
        String(message.receiverId) === String(userId) ||
        String(message.aiMetadata?.recipientId || '') === String(userId) ||
        (isAdminLevelAccount(req.user) && (message.senderId === 'admin' || message.receiverId === 'admin' || message.aiMetadata?.recipientId === 'admin'));
      if (!isParticipant) {
        return res.status(403).json({ success: false, message: 'Bạn không thuộc cuộc hội thoại này' });
      }
      const perm = await resolveDirectSendPermission(req.user, message.conversationId);
      if (!perm.canSend) {
        return res.status(403).json({ success: false, message: perm.readOnlyReason || 'Cuộc trò chuyện chỉ đọc — không thể xóa tin nhắn' });
      }
    }

    // Thêm userId vào mảng hiddenFor nếu chưa có
    if (!message.hiddenFor) message.hiddenFor = [];
    if (!message.hiddenFor.includes(userId)) {
      message.hiddenFor.push(userId);
      await message.save();
    }

    const io = req.app.get('io');
    if (io && typeof req.app.notifyUser === 'function') {
      req.app.notifyUser(getMessagingRole(req.user), userId, 'message:delete', {
        messageId: String(message._id),
        conversationId: message.conversationId,
      });
    }

    res.json({ success: true, message: 'Đã xóa tin nhắn', data: message.hiddenFor });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const normalizeGroupRole = (r) => {
  const upper = String(r || '').toUpperCase();
  if (upper === 'HIGH_ADMIN' || upper === 'SUPER_ADMIN' || upper === 'ADMIN') return 'admin';
  if (upper === 'STAFF' || upper === 'SUPPORT') return 'staff';
  if (String(r).toLowerCase() === 'teacher') return 'teacher';
  if (String(r).toLowerCase() === 'student') return 'student';
  if (String(r).toLowerCase() === 'staff') return 'staff';
  return null;
};

// ── Tạo nhóm mới ──
router.post('/groups', messagesGuard('group_create'), async (req, res) => {
  try {
    if (req.user.role === 'student') {
      return res.status(403).json({ success: false, message: 'Học viên không có quyền tạo nhóm' });
    }
    const { name, participants, groupType: rawGroupType, dewskillClassId, dewskillClassName } = req.body;

    // BUG-03: Validate tên nhóm
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Tên nhóm không được để trống' });
    }

    // Validate & sanitize participants
    if (!Array.isArray(participants) || participants.length === 0) {
      return res.status(400).json({ success: false, message: 'Danh sách thành viên không hợp lệ' });
    }

    const creatorRole = normalizeGroupRole(req.user.adminRole) || normalizeGroupRole(req.user.role) || 'admin';

    let resolvedGroupType = rawGroupType === 'dewskill_class' ? 'dewskill_class' : 'general';
    let resolvedClassId = null;
    let resolvedClassName = typeof dewskillClassName === 'string' ? dewskillClassName.trim().slice(0, 160) : '';
    if (resolvedGroupType === 'dewskill_class' && !hasGiaSuTinHoc24hGroupManagePermission(req.user)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền tạo nhóm lớp GiaSuTinHoc24h' });
    }
    if (dewskillClassId) {
      const mongoose = require('mongoose');
      if (!mongoose.Types.ObjectId.isValid(String(dewskillClassId))) {
        return res.status(400).json({ success: false, message: 'Mã lớp GiaSuTinHoc24h không hợp lệ' });
      }
      if (!hasGiaSuTinHoc24hGroupManagePermission(req.user)) {
        return res.status(403).json({ success: false, message: 'Bạn không có quyền tạo nhóm lớp GiaSuTinHoc24h' });
      }
      const cls = await GiaSuTinHoc24hClass.findById(String(dewskillClassId)).select('_id name').lean();
      if (!cls) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy lớp GiaSuTinHoc24h đã chọn' });
      }
      resolvedGroupType = 'dewskill_class';
      resolvedClassId = cls._id;
      resolvedClassName = cls.name || resolvedClassName;
    }

    const validated = await resolveAndValidateGroupParticipants(participants, req.user, {
      resolvedGroupType,
      resolvedClassId,
    });
    if (!validated.ok) {
      return res.status(validated.status || 403).json({ success: false, message: validated.message });
    }
    const uniqueParticipants = validated.participants;

    const group = await Group.create({
      name: String(name).trim().slice(0, 100),
      groupType: resolvedGroupType,
      dewskillClassId: resolvedClassId,
      dewskillClassName: resolvedClassName,
      participants: [...uniqueParticipants, { userId: req.user.id, name: req.user.name, role: creatorRole }],
      createdBy: { userId: req.user.id, name: req.user.name }
    });

    const [enrichedGroup] = await enrichGroupDocuments([group]);

    const io = req.app.get('io');
    if (io) {
      enrichedGroup.participants.forEach(p => {
        req.app.notifyUser(p.role, p.userId.toString(), 'group:new', enrichedGroup);
        if (resolvedGroupType === 'dewskill_class') {
          req.app.notifyUser(p.role, p.userId.toString(), 'CONTACT_LIST_UPDATED', { groupId: String(group._id) });
        }
      });
    }

    res.status(201).json({ success: true, data: enrichedGroup });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Lấy danh sách nhóm của user ──
router.get('/groups/user/:userId', messagesGuard('group_list'), async (req, res) => {
  try {
    const targetId = String(req.params.userId || '');
    const isSelf = String(req.user.id) === targetId || String(req.user._id) === targetId;
    const isRootMailbox = isSuperAdminAccount(req.user) && targetId === 'admin';
    if (!isSelf && !isRootMailbox) {
      return res.status(403).json({ success: false, message: 'Không có quyền xem nhóm của người khác' });
    }

    const targetIds = [...new Set([
      targetId,
      String(req.user.id || ''),
      String(req.user._id || ''),
      ...(isSuperAdminAccount(req.user) ? ['admin'] : []),
    ].filter(Boolean))];

    const groups = await Group.find({
      'participants.userId': { $in: targetIds },
    }).sort({ updatedAt: -1 });
    const groupConversationIds = groups.map((group) => `group_${group._id}`);
    const unreadRows = groupConversationIds.length
      ? await Message.aggregate([
        {
          $match: {
            conversationId: { $in: groupConversationIds },
            isRecalled: { $ne: true },
            messageType: { $ne: 'system' },
            senderId: { $nin: [...targetIds, 'ai_support'] },
            hiddenFor: { $nin: targetIds },
            readBy: { $nin: targetIds },
            $or: [
              { isRead: false },
              { 'readBy.0': { $exists: true } },
            ],
          },
        },
        { $group: { _id: '$conversationId', unreadCount: { $sum: 1 } } },
      ])
      : [];
    const unreadByConversation = new Map(
      unreadRows.map((row) => [String(row._id), Number(row.unreadCount) || 0]),
    );
    const enrichedGroups = await enrichGroupDocuments(groups);
    const data = enrichedGroups.map((group) => ({
      ...group,
      unreadCount: unreadByConversation.get(`group_${group._id}`) || 0,
    }));
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Rời nhóm ──
router.post('/groups/:groupId/leave', async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = String(req.user.id);
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ success: false, message: 'Không tìm thấy nhóm' });

    const isMember = group.participants.some(p => String(p.userId) === userId);
    if (!isMember) return res.status(400).json({ success: false, message: 'Bạn không phải là thành viên nhóm này' });

    group.participants = group.participants.filter(p => String(p.userId) !== userId);
    if (String(group.createdBy?.userId || '') === userId) {
      const nextOwner = group.participants.find((p) => p.role !== 'student') || null;
      group.createdBy = nextOwner
        ? { userId: String(nextOwner.userId), name: String(nextOwner.name || '') }
        : { userId: '', name: '' };
    }
    await group.save();

    const systemMsg = await Message.create({
      conversationId: `group_${groupId}`,
      senderId: req.user.id,
      senderName: 'Thông báo hệ thống',
      senderRole: 'system',
      receiverId: groupId,
      receiverName: group.name,
      receiverRole: 'group',
      content: `${req.user.name} đã rời khỏi nhóm.`,
      messageType: 'system'
    });

    const io = req.app.get('io');
    if (io) {
      io.in(userId).socketsLeave(`group_${groupId}`);
      io.to(`group_${groupId}`).emit('message:receive', systemMsg);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Thêm thành viên vào nhóm ──
router.post('/groups/:groupId/members', async (req, res) => {
  try {
    const { groupId } = req.params;
    const { participants } = req.body;
    const group = await Group.findById(groupId);

    if (!group) return res.status(404).json({ success: false, message: 'Không tìm thấy nhóm' });

    const isCreator = String(group.createdBy?.userId) === String(req.user.id)
      && group.participants.some((p) => String(p.userId) === String(req.user.id));
    const hasDewPerm = hasGiaSuTinHoc24hGroupManagePermission(req.user);
    const isTeacherInClassGroup = group.groupType === 'dewskill_class'
      && req.user.role === 'teacher'
      && group.participants.some((p) => String(p.userId) === String(req.user.id));
    if (!isCreator && !hasDewPerm && !isTeacherInClassGroup) {
      return res.status(403).json({ success: false, message: 'Chỉ người tạo nhóm hoặc quản trị/giảng viên lớp mới có quyền thêm thành viên' });
    }

    if (!Array.isArray(participants) || participants.length === 0) {
      return res.status(400).json({ success: false, message: 'Danh sách thành viên không hợp lệ' });
    }

    const validated = await resolveAndValidateGroupParticipants(participants, req.user, {
      resolvedGroupType: group.groupType,
      resolvedClassId: group.dewskillClassId,
    });
    if (!validated.ok) {
      return res.status(validated.status || 403).json({ success: false, message: validated.message });
    }

    // Filter out already existing participants
    const newMembers = validated.participants.filter(np =>
      !group.participants.some(op => String(op.userId) === String(np.userId))
    );

    if (newMembers.length > 0) {
      group.participants.push(...newMembers);
      await group.save();
    }

    const [enrichedGroup] = await enrichGroupDocuments([group]);

    if (newMembers.length > 0) {
      const io = req.app.get('io');
      for (const member of newMembers) {
        const liveMember = (enrichedGroup.participants || []).find((p) => String(p.userId) === String(member.userId));
        const displayName = liveMember?.name || member.name;
        const systemMsg = await Message.create({
          conversationId: `group_${groupId}`,
          senderId: req.user.id,
          senderName: 'Thông báo hệ thống',
          senderRole: 'system',
          receiverId: groupId,
          receiverName: group.name,
          receiverRole: 'group',
          content: `${displayName} đã được thêm vào nhóm.`,
          messageType: 'system'
        });

        if (io) {
          io.to(`group_${groupId}`).emit('message:receive', systemMsg);
        }

        // Notify the new member to join the group locally
        req.app.notifyUser(member.role, member.userId, 'group:new', enrichedGroup);
      }
      if (io && (group.groupType === 'dewskill_class' || group.dewskillClassId)) {
        (enrichedGroup.participants || []).forEach((p) => {
          if (p?.userId) req.app.notifyUser(p.role || 'student', String(p.userId), 'CONTACT_LIST_UPDATED', { groupId: String(group._id) });
        });
      }
    }

    res.json({ success: true, data: enrichedGroup });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Xóa thành viên khỏi nhóm ──
router.delete('/groups/:groupId/members/:memberId', async (req, res) => {
  try {
    if (req.user.role === 'student') {
      return res.status(403).json({ success: false, message: 'Học viên không có quyền xóa thành viên nhóm' });
    }
    const { groupId, memberId } = req.params;
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ success: false, message: 'Không tìm thấy nhóm' });

    const isCreator = String(group.createdBy?.userId) === String(req.user.id)
      && group.participants.some((p) => String(p.userId) === String(req.user.id));
    const hasDewPerm = hasGiaSuTinHoc24hGroupManagePermission(req.user);
    const isTeacherInClassGroup = group.groupType === 'dewskill_class'
      && req.user.role === 'teacher'
      && group.participants.some((p) => String(p.userId) === String(req.user.id));
    if (!isCreator && !hasDewPerm && !isTeacherInClassGroup) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa thành viên khỏi nhóm này' });
    }

    const removed = group.participants.find((p) => String(p.userId) === String(memberId));
    if (!removed) {
      return res.status(404).json({ success: false, message: 'Thành viên không nằm trong nhóm' });
    }
    if (String(removed.userId) === String(group.createdBy?.userId)) {
      return res.status(400).json({ success: false, message: 'Không thể xóa người tạo nhóm' });
    }
    if (isTeacherInClassGroup && !isCreator && !hasDewPerm && removed.role !== 'student') {
      return res.status(403).json({ success: false, message: 'Giảng viên chỉ được xóa học viên khỏi nhóm lớp' });
    }

    group.participants = group.participants.filter((p) => String(p.userId) !== String(memberId));
    await group.save();

    const systemMsg = await Message.create({
      conversationId: `group_${groupId}`,
      senderId: req.user.id,
      senderName: 'Thông báo hệ thống',
      senderRole: 'system',
      receiverId: groupId,
      receiverName: group.name,
      receiverRole: 'group',
      content: `${removed.name} đã được xóa khỏi nhóm.`,
      messageType: 'system',
    });

    const io = req.app.get('io');
    if (io) {
      io.in(String(removed.userId)).socketsLeave(`group_${groupId}`);
      io.to(`group_${groupId}`).emit('message:receive', systemMsg);
      req.app.notifyUser(removed.role, String(removed.userId), 'group:deleted', { groupId: String(group._id) });
    }

    const [enrichedGroup] = await enrichGroupDocuments([group]);
    return res.json({ success: true, data: enrichedGroup });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});


// ── Xóa nhóm vĩnh viễn ──
router.delete('/groups/:groupId', messagesGuard('group_delete'), async (req, res) => {
  try {
    if (req.user.role === 'student') {
      return res.status(403).json({ success: false, message: 'Học viên không có quyền xóa nhóm' });
    }
    const { groupId } = req.params;

    // BUG-02: Kiểm tra quyền - chỉ creator hoặc SuperAdmin mới được xóa nhóm
    const group = await Group.findById(groupId).select('createdBy participants name').lean();
    if (!group) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy nhóm' });
    }
    const isCreator = String(group.createdBy?.userId) === String(req.user.id)
      && group.participants.some((p) => String(p.userId) === String(req.user.id));
    if (!isCreator && !isSuperAdminAccount(req.user)) {
      return res.status(403).json({ success: false, message: 'Chỉ người tạo nhóm hoặc Super Admin mới có quyền xóa nhóm' });
    }

    // Xóa tất cả tin nhắn của nhóm này
    await Message.deleteMany({ conversationId: `group_${groupId}` });

    // Xóa Group
    await Group.findByIdAndDelete(groupId);

    // Phát sự kiện Real-time group:deleted đến các thành viên nhóm & đá khỏi room
    const io = req.app.get('io');
    if (io) {
      const deletePayload = {
        groupId: String(groupId),
        groupName: group.name || 'Nhóm',
        deletedBy: {
          id: String(req.user.id),
          name: req.user.name || 'Quản trị viên',
          role: req.user.role || 'admin',
        },
      };

      // Phát sự kiện đúng 1 lần qua chained room targeting để tránh member nhận trùng
      const targetRooms = [`group_${groupId}`];
      const pushTargets = [];
      if (Array.isArray(group.participants)) {
        group.participants.forEach((p) => {
          if (p && p.userId) {
            const memberRole = p.role || 'student';
            const uid = String(p.userId);
            targetRooms.push(uid === 'admin' ? 'admin' : uid);
            pushTargets.push({ role: memberRole, userId: uid });
          }
        });
      }
      emitToRooms(io, targetRooms, 'group:deleted', deletePayload);
      io.in(`group_${groupId}`).socketsLeave(`group_${groupId}`);
      if (pushTargets.length) {
        const mobilePushService = require('../services/mobilePushService');
        pushTargets.forEach((t) => {
          mobilePushService.dispatchToUser(t.role, t.userId, 'group:deleted', deletePayload);
        });
      }
    }

    res.json({ success: true, message: 'Đã xóa nhóm vĩnh viễn' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Lấy số tin nhắn chưa đọc ──
router.get('/unread/:userId', messagesGuard('unread'), async (req, res) => {
  try {
    const { userId } = req.params;
    if (req.user.id !== userId) {
      return res.status(403).json({ success: false, message: 'Quyền truy cập bị từ chối' });
    }
    const receiverTargets = isAdminLevelAccount(req.user) ? ['admin', String(userId)] : [String(userId)];
    const senderNin = [String(userId)];
    const countFilter = {
      receiverId: { $in: receiverTargets },
      isRead: false,
      isRecalled: { $ne: true },
      recipientRejected: { $ne: true },
      messageType: { $ne: 'system' },
      senderId: { $nin: senderNin },
      hiddenFor: { $nin: receiverTargets },
    };
    // Bỏ tin AI khỏi badge (tin người thật) - trừ khi ?includeAi=1
    const includeAi = req.query.includeAi === '1' || req.query.includeAi === 'true';
    if (!includeAi) {
      senderNin.push('ai_support');
      countFilter.senderId = { $nin: senderNin };
      countFilter.conversationId = { $not: /system_ai_support/ };
    }
    const count = await Message.countDocuments(countFilter);
    res.json({ success: true, data: { unreadCount: count } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


// ══ POST /api/chat/broadcast  ──  Gửi tin nhắn hàng loạt ══
router.post('/broadcast', messagesGuard('broadcast'), async (req, res) => {
  try {
    const { role: userRole, id: userId, adminRole, name: userName } = req.user;
    const { targetRole, content, messageType = 'text', fileUrl, fileName } = req.body;

    // Chỉ Admin hoặc STAFF mới được gửi broadcast
    if (userRole !== 'admin' && userRole !== 'staff') {
      return res.status(403).json({ success: false, message: 'Không có quyền thực hiện' });
    }
    if (adminRole === 'HIGH_ADMIN' && targetRole === 'student') {
      return res.status(403).json({ success: false, message: 'Admin cấp cao không gửi thông báo tới học viên' });
    }

    if (!['student', 'teacher', 'admin'].includes(targetRole)) {
      return res.status(400).json({ success: false, message: 'Đối tượng nhận không hợp lệ' });
    }

    if (!content && messageType === 'text') {
      return res.status(400).json({ success: false, message: 'Nội dung không được trống' });
    }

    // Lấy branchId của người gửi (nếu là STAFF thì chỉ gửi trong branch đó)
    let senderDoc = null;
    const mongoose = require('mongoose');
    if (mongoose.Types.ObjectId.isValid(userId)) {
      senderDoc = await Teacher.findById(userId).select('branchId branchCode').lean();
    }
    const branchScoped = isStaffAccount(req.user) && !isAdminLevelAccount(req.user);
    if (branchScoped && !senderDoc?.branchId) {
      return res.status(403).json({ success: false, message: 'Nhân viên không thuộc chi nhánh không thể phát thông báo hàng loạt' });
    }
    const branchFilter = branchScoped ? { branchId: senderDoc.branchId } : {};

    let targets = [];
    if (targetRole === 'student') {
      targets = await Student.find(branchFilter, '_id name phone branchCode').lean();
    } else if (targetRole === 'teacher') {
      targets = await Teacher.find({ role: 'teacher', status: { $in: ['Active', 'active'] }, ...branchFilter }, '_id name phone branchCode').lean();
    } else if (targetRole === 'admin') {
      // Gửi cho toàn bộ Admin/Staff
      targets = await Teacher.find({ role: { $in: ['admin', 'staff'] }, ...branchFilter }, '_id name phone adminRole branchCode').lean();
    }

    const io = req.app.get('io');
    const results = [];

    // BUG-07: Tạo tin nhắn hàng loạt bằng insertMany thay vì loop save
    const bulkDocs = [];
    for (const target of targets) {
      if (target._id.toString() === userId) continue;

      const receiverId = target._id.toString();
      const receiverName = target.name;
      const receiverRole = (targetRole === 'admin')
        ? (target.adminRole === 'STAFF' ? 'staff' : 'admin')
        : targetRole;

      const conversationId = buildConversationId(userRole, userId, receiverRole, receiverId);

      bulkDocs.push({
        conversationId,
        senderId: userId,
        senderName: userName || 'Người gửi',
        senderRole: userRole,
        senderBranchCode: senderDoc?.branchCode || '',
        receiverId,
        receiverName,
        receiverRole,
        receiverBranchCode: target.branchCode || '',
        content,
        messageType,
        fileUrl: fileUrl || '',
        fileName: fileName || '',
      });
    }

    // Batch insert (tối đa 200 mỗi lần để tránh quá tải)
    const BATCH_SIZE = 200;
    for (let i = 0; i < bulkDocs.length; i += BATCH_SIZE) {
      const batch = bulkDocs.slice(i, i + BATCH_SIZE);
      const saved = await Message.insertMany(batch, { ordered: false });
      results.push(...saved);
    }

    // Emit socket real-time cho từng người nhận
    if (io) {
      for (const msg of results) {
        const msgPayload = toClientMessage(msg);
        io.to(String(msg.receiverId)).emit('message:receive', msgPayload);
      }
      // Đồng bộ 1 lần cho admin/staff (tránh gửi trùng nếu socket tham gia cả 2 room)
      if (results.length > 0) {
        const lastPayload = toClientMessage(results[results.length - 1]);
        const staffRooms = !branchScoped ? ['ALL_STAFF'] : senderDoc.branchCode ? [`ALL_STAFF_${senderDoc.branchCode}`] : [];
        emitToRooms(io, ['ALL_ADMIN', ...staffRooms], 'message:receive', lastPayload);
      }
    }

    if ((targetRole === 'student' || targetRole === 'teacher') && results.length > 0) {
      const pushReceiverIds = [...new Set(results.map((m) => String(m.receiverId || '')).filter(Boolean))];
      require('../services/mobilePushService').dispatchToReceivers(pushReceiverIds, {
        type: 'SYSTEM',
        title: `Thông báo từ ${userName || 'Trung tâm'}`,
        content: String(content || 'Bạn có tin nhắn thông báo mới từ trung tâm.'),
        payload: { kind: 'admin_broadcast', deepLink: 'thangtinhoc://messages' },
        notificationId: `broadcast:${Date.now()}`,
      });
    }

    res.json({
      success: true,
      message: `Đã gửi tin nhắn tới ${results.length} người dùng.`,
      count: results.length
    });

  } catch (err) {
    logger.error('[BROADCAST] Error:', err);
    res.status(500).json({ success: false, message: 'Lỗi hệ thống khi gửi broadcast' });
  }
});

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'File quá lớn (tối đa 50MB).' });
    }
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err && err.message === 'Định dạng file không được phép') {
    return res.status(400).json({ success: false, message: err.message });
  }
  next(err);
});

router.resolveDirectSendPermissionsBatch = resolveDirectSendPermissionsBatch;

module.exports = router;
