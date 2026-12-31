/**
 * Canonical direct/group message send - shared by HTTP + Socket.
 * LIVE messaging only. Does not touch Enterprise RBAC.
 * Phase 8.24: conversationId from DB-resolved peer transport role (ignore wrong client role).
 */
const mongoose = require('mongoose');
const Message = require('../models/Message');
const Group = require('../models/Group');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const Branch = require('../models/Branch');
const ConversationVisibility = require('../models/ConversationVisibility');

async function resolveBranchCode(branchCode, branchId) {
  const clean = String(branchCode || '').trim();
  if (clean) return clean;
  if (!branchId || !mongoose.Types.ObjectId.isValid(String(branchId)) || mongoose.connection.readyState !== 1) {
    return '';
  }
  const branchDoc = await Branch.findById(branchId).select('code').lean().catch(() => null);
  return String(branchDoc?.code || '').trim();
}
const { getMessagingRole } = require('../utils/messagingRoles');
const {
  resolveMessagingIdentity,
  enrichMessageIdentities,
} = require('./messagingIdentity');
const { buildCanonicalConversationId } = require('./messagingPairing');
const { assertCanDirectMessage } = require('./chatAccessService');
const { isMessagingLimitedToSupport } = require('./freePortal');
const { sanitizeMessageDoc, resolveDiskPath } = require('../utils/messageFileRetention');
const { emitToRooms } = require('../utils/realtimeEmit');
const {
  runWithMessagingCorrelation,
  logPolicyDecision,
  logPersisted,
  getCorrelation,
  newCorrelationId,
} = require('./messagingObservability');
const CHAT_STICKER_CATALOG = require('../shared/messaging/chatStickers.json');

const VALID_CHAT_STICKER_IDS = new Set(CHAT_STICKER_CATALOG.map((sticker) => sticker.id));

const isStaffAccount = (u = {}) =>
  u.role === 'staff' || u.adminRole === 'STAFF' || u.adminRole === 'SUPPORT';
const isSuperAdminAccount = (u = {}) => u.id === 'admin' || u.adminRole === 'SUPER_ADMIN';
const isHighAdminAccount = (u = {}) => u.adminRole === 'HIGH_ADMIN';
const isAdminLevelAccount = (u = {}) => isSuperAdminAccount(u) || isHighAdminAccount(u);

function toClientMessage(doc) {
  const plain = doc?.toObject ? doc.toObject() : { ...(doc || {}) };
  return sanitizeMessageDoc(plain);
}

async function sendCanonicalMessage(args = {}) {
  const corr = getCorrelation();
  const meta = {
    correlationId: corr.correlationId || newCorrelationId('msg'),
    requestId: corr.requestId || null,
    channel: corr.channel || (args.io ? 'socket' : 'http'),
  };
  return runWithMessagingCorrelation(meta, () => sendCanonicalMessageInner(args));
}

/**
 * Persist + emit a private/group message.
 * Sender identity always from `sender` (JWT user), never from client body fields.
 *
 * @returns {Promise<{ ok: true, message, clientMessage, conversationId } | { ok: false, status: number, message: string, code?: string, policy?: string }>}
 */
async function sendCanonicalMessageInner({
  sender,
  receiverId,
  receiverName,
  receiverRole,
  content,
  messageType = 'text',
  fileUrl = '',
  fileName = '',
  isGroup = false,
  groupId = null,
  conversationId: clientConversationId = null,
  payload = null,
  notifyUser,
  io,
} = {}) {
  if (!sender) return { ok: false, status: 401, message: 'Chua xac thuc', code: 'MESSAGING_AUTH_REQUIRED' };
  if (
    payload?.type === 'sticker'
    && !VALID_CHAT_STICKER_IDS.has(String(payload.sticker_id || ''))
  ) {
    return { ok: false, status: 400, message: 'Sticker không hợp lệ', code: 'MESSAGING_INVALID_STICKER' };
  }

  const senderId = String(sender.id || sender._id || '');
  const senderIdentity = resolveMessagingIdentity(sender);
  const senderRole = senderIdentity.role;
  let senderName = senderIdentity.displayName || 'User';

  const ridHint = String(receiverId || '');
  const rRoleHint = String(receiverRole || '').toLowerCase();
  const clientConvId = String(clientConversationId || '');
  // Defense: client may forget isGroup but still target a group thread
  let resolvedGroupId = groupId ? String(groupId) : null;
  if (!resolvedGroupId && clientConvId.startsWith('group_')) {
    resolvedGroupId = clientConvId.slice('group_'.length);
  }
  if (!resolvedGroupId && rRoleHint === 'group' && mongoose.Types.ObjectId.isValid(ridHint)) {
    resolvedGroupId = ridHint;
  }
  let resolvedIsGroup = Boolean(isGroup) || Boolean(resolvedGroupId) || rRoleHint === 'group' || clientConvId.startsWith('group_');
  if (resolvedIsGroup && !resolvedGroupId && mongoose.Types.ObjectId.isValid(ridHint)) {
    resolvedGroupId = ridHint;
  }
  const isGroupFinal = Boolean(resolvedIsGroup && resolvedGroupId);
  const groupIdFinal = isGroupFinal ? resolvedGroupId : null;

  // Mọi mã ALL_* đều là phòng phát chung (vd ALL_STUDENT), không phải một người nhận
  const isBroadcast = ridHint.startsWith('ALL_');

  if (isBroadcast) {
    return { ok: false, status: 400, message: 'Broadcast phai dung endpoint/socket broadcast rieng' };
  }

  let pair = null;
  if (isGroupFinal && groupIdFinal) {
    const group = await Group.findById(groupIdFinal).select('participants').lean();
    if (!group) return { ok: false, status: 404, message: 'Không tìm thấy nhóm chat' };
    const isMember = (group.participants || []).some((p) => String(p.userId) === senderId);
    if (!isMember && !isSuperAdminAccount(sender)) {
      return { ok: false, status: 403, message: 'Bạn không thuộc nhóm chat này' };
    }
    if (senderRole === 'student') {
      const student = await Student.findById(senderId)
        .select('accountType freePortal freeUnlocked subscription enrollments').lean();
      if (await isMessagingLimitedToSupport(student)) {
        return { ok: false, status: 403, message: 'Tính năng này đang khóa. Đăng ký gói khóa học để mở.', code: 'FREE_PORTAL_LOCKED' };
      }
    }
  } else {
    // Phase 4: REST + Socket share MessagingPolicy via assertCanDirectMessage
    pair = await assertCanDirectMessage(sender, ridHint, rRoleHint);
    if (!pair.ok) {
      logPolicyDecision({
        allowed: false,
        code: pair.code,
        reason: pair.message,
        policy: pair.policy,
        scope: pair.scope,
        senderId,
        receiverId: ridHint,
        senderProductRole: sender.adminRole || senderRole,
        receiverProductRole: null,
        senderTransportRole: senderRole,
        receiverTransportRole: rRoleHint || null,
        tenantId: sender.tenantId || null,
        branchId: sender.branchId || null,
      });
      return {
        ok: false,
        status: 403,
        message: pair.message || 'Không được nhắn tin đến người này',
        code: pair.code,
        policy: pair.policy,
      };
    }
    logPolicyDecision({
      allowed: true,
      code: pair.code,
      reason: 'PAIR_ALLOWED',
      policy: pair.policy || 'PAIRING_824',
      scope: pair.scope,
      senderId,
      receiverId: pair.finalReceiverId || ridHint,
      senderProductRole: pair.senderProduct || sender.adminRole || null,
      receiverProductRole: pair.productRole || null,
      senderTransportRole: senderRole,
      receiverTransportRole: pair.transportRole || null,
      tenantId: sender.tenantId || null,
      branchId: sender.branchId || null,
    });
  }

  const rid = pair ? String(pair.finalReceiverId || ridHint) : ridHint;
  const rRole = pair ? String(pair.transportRole || rRoleHint) : rRoleHint;
  const peerDoc = pair?.peer || null;

  let conversationId;
  if (isGroupFinal && groupIdFinal) {
    conversationId = `group_${groupIdFinal}`;
  } else {
    conversationId = buildCanonicalConversationId(sender, rRole, rid);
  }

  if (!isGroupFinal && rid && rid !== 'admin' && rid !== 'ai_support' && mongoose.connection.readyState === 1) {
    const UserBlock = require('../models/UserBlock');
    const blockDoc = await UserBlock.findOne({
      $or: [
        { blockerId: senderId, blockedId: rid },
        { blockerId: rid, blockedId: senderId },
      ],
    }).select('_id').lean();
    if (blockDoc) {
      return {
        ok: false,
        status: 403,
        message: 'Không thể gửi tin nhắn vì hai người dùng đang chặn liên lạc.',
        code: 'MESSAGING_USER_BLOCKED',
      };
    }
  }

  let recipientRejected = false;
  if (!isGroupFinal && ['student', 'teacher'].includes(senderRole) && ['student', 'teacher'].includes(rRole)) {
    const { getCommunicationPreferences, getMessageRejectionPreference } = require('./communicationPreferences');
    const recipientPreferences = await getCommunicationPreferences(rid, rRole);
    recipientRejected = getMessageRejectionPreference(recipientPreferences, senderRole);
  }

  let sBranch = '';
  if (senderId === 'admin') {
    sBranch = 'HỆ THỐNG';
    if (mongoose.connection.readyState === 1) {
      try {
        const SystemSettings = require('../models/SystemSettings');
        const sys = await SystemSettings.findOne({ _key: 'main' }).select('adminName').lean();
        if (sys?.adminName && String(sys.adminName).trim()) senderName = String(sys.adminName).trim();
      } catch { /* ignore */ }
    }
  } else if (mongoose.Types.ObjectId.isValid(senderId)) {
    if (senderRole === 'teacher' || senderRole === 'admin' || senderRole === 'staff') {
      const t = await Teacher.findById(senderId).select('branchId branchCode name').lean();
      sBranch = await resolveBranchCode(t?.branchCode, t?.branchId || sender.branchId);
      if (t?.name && String(t.name).trim()) senderName = String(t.name).trim();
    } else if (senderRole === 'student') {
      const s = await Student.findById(senderId).select('branchId branchCode name').lean();
      sBranch = await resolveBranchCode(s?.branchCode, s?.branchId || sender.branchId);
      if (s?.name && String(s.name).trim()) senderName = String(s.name).trim();
    }
  }

  let rBranch = peerDoc?.branchCode || '';
  let resolvedReceiverName = receiverName || peerDoc?.name || '';
  if (!isGroupFinal) {
    if (rid === 'admin') {
      rBranch = 'HỆ THỐNG';
      if (!resolvedReceiverName) resolvedReceiverName = 'Admin';
    } else if (rid === 'ai_support') {
      if (!resolvedReceiverName) resolvedReceiverName = 'Trợ lý Thắng Tin Học';
    } else if (mongoose.Types.ObjectId.isValid(rid)) {
      if (rRole === 'student') {
        const s = (!rBranch || !resolvedReceiverName)
          ? await Student.findById(rid).select('branchId branchCode name').lean()
          : null;
        rBranch = await resolveBranchCode(rBranch || s?.branchCode, peerDoc?.branchId || s?.branchId);
        if (!resolvedReceiverName) resolvedReceiverName = s?.name || 'Học viên';
      } else {
        const t = (!rBranch || !resolvedReceiverName)
          ? await Teacher.findById(rid).select('branchId branchCode name').lean()
          : null;
        rBranch = await resolveBranchCode(rBranch || t?.branchCode, peerDoc?.branchId || t?.branchId);
        if (!resolvedReceiverName) resolvedReceiverName = t?.name || 'Người nhận';
      }
    }
  }
  if (!resolvedReceiverName && !isGroupFinal) resolvedReceiverName = 'Người nhận';

  // Defense-in-depth branch check (pairing already scoped STAFF)
  if (
    !isAdminLevelAccount(sender)
    && (senderRole === 'staff' || isStaffAccount(sender))
    && rRole === 'student'
    && sender.adminRole !== 'SUPPORT'
  ) {
    if (sBranch && rBranch && sBranch !== rBranch) {
      return { ok: false, status: 403, message: 'Bạn không được phép nhắn tin cho học viên chi nhánh khác' };
    }
  }

  let finalReceiverId = isGroupFinal ? groupIdFinal : rid;
  let finalReceiverName = isGroupFinal ? 'Group' : resolvedReceiverName;
  let finalReceiverRole = isGroupFinal ? 'admin' : rRole;

  if (!isGroupFinal && rid === 'ai_support') {
    finalReceiverRole = 'system';
  }

  if (
    !isGroupFinal
    && senderRole === 'student'
    && rRole === 'admin'
  ) {
    if (rid === 'admin' || !mongoose.Types.ObjectId.isValid(rid)) {
      finalReceiverId = 'admin';
      finalReceiverName = resolvedReceiverName || 'Quản trị viên';
      finalReceiverRole = 'admin';
    }
  }

  const isAiImage = !isGroupFinal
    && String(finalReceiverId) === 'ai_support'
    && String(messageType || '') === 'image'
    && String(fileUrl || '').trim();
  let aiReusedSameImage = false;
  if (isAiImage) {
    const {
      ensureSession,
      peekImageQuota,
      peekQuestionQuota,
      imageLimitReply,
      questionLimitReply,
      resolveStudentQuotaUser,
    } = require('./aiSupportService');
    const quotaSender = await resolveStudentQuotaUser(sender);
    const sessionDoc = await ensureSession({
      conversationId,
      userId: senderId,
      userRole: senderRole,
      branchId: sender.branchId || '',
    });
    const initialPeek = peekImageQuota(sessionDoc, quotaSender);
    if (initialPeek.allowed === false) {
      return {
        ok: false,
        status: 403,
        code: 'AI_IMAGE_QUOTA',
        message: imageLimitReply(initialPeek.limit, 'vi'),
        remaining: 0,
        limit: initialPeek.limit,
      };
    }
    const qPeek = peekQuestionQuota(sessionDoc, quotaSender);
    if (qPeek.applies && !(Number(qPeek.remaining) > 0)) {
      return {
        ok: false,
        status: 403,
        code: 'AI_QUESTION_QUOTA',
        message: questionLimitReply(qPeek.limit, 'vi'),
        remaining: 0,
        limit: qPeek.limit,
      };
    }
    // Hỏi lại cùng URL ảnh đã gửi trước đó → không tính phụ thu ảnh thêm
    aiReusedSameImage = Boolean(await Message.exists({
      conversationId,
      senderId: String(senderId),
      fileUrl: String(fileUrl).trim(),
      messageType: 'image',
      isRecalled: { $ne: true },
    }));
  }

  const ALLOWED_CLIENT_MESSAGE_TYPES = new Set(['text', 'image', 'file', 'sticker', 'gif']);
  const safeMessageType = ALLOWED_CLIENT_MESSAGE_TYPES.has(messageType) ? messageType : 'text';
  let safeFileUrl = '';
  if (fileUrl && typeof fileUrl === 'string') {
    const trimmedUrl = fileUrl.trim();
    if (trimmedUrl.includes('..') || trimmedUrl.includes('\0')) {
      return { ok: false, status: 400, message: 'Đường dẫn tệp không hợp lệ' };
    }
    const isLocalMsgUpload = trimmedUrl.startsWith('/uploads/') || /^https?:\/\/[^/]+\/uploads\//i.test(trimmedUrl);
    if (isLocalMsgUpload && !resolveDiskPath(trimmedUrl)) {
      return { ok: false, status: 400, message: 'Đường dẫn tệp tin nhắn không hợp lệ' };
    }
    safeFileUrl = trimmedUrl;
  }

  const messagePayload = {
    conversationId,
    senderId,
    senderName,
    senderRole,
    senderBranchCode: sBranch,
    senderType: 'human',
    aiMetadata: null,
    receiverId: finalReceiverId,
    receiverName: finalReceiverName,
    receiverRole: finalReceiverRole,
    receiverBranchCode: rBranch,
    content: String(content || '').replace(/\r\n?/g, '\n').trim(),
    messageType: safeMessageType,
    fileUrl: safeFileUrl,
    fileName: fileName || '',
    isGroup: Boolean(isGroupFinal),
    groupId: isGroupFinal ? groupIdFinal : null,
    recipientRejected,
  };
  if (payload != null && typeof payload === 'object') {
    const safePayload = { ...payload };
    // Anti-spoofing: client không bao giờ được tự gắn metadata aiAutoReply
    delete safePayload.aiAutoReply;
    delete safePayload.senderType;
    if (Object.keys(safePayload).length > 0) {
      messagePayload.payload = safePayload;
    }
  }

  const message = await Message.create(messagePayload);

  logPersisted({
    messageId: message._id,
    conversationId,
    senderId,
    receiverId: finalReceiverId,
    senderRole,
    receiverRole: finalReceiverRole,
  });

  if (isGroupFinal && groupIdFinal) {
    await Group.findByIdAndUpdate(groupIdFinal, {
      lastMessage: { content: message.content, senderName, sentAt: new Date() },
    });
  }

  const unhideIds = [...new Set(
    [senderId, ...(!recipientRejected ? [String(finalReceiverId)] : [])].filter(Boolean).map(String),
  )];
  if (unhideIds.length) {
    await ConversationVisibility.findOneAndUpdate(
      { conversationId },
      { $pullAll: { hiddenByUsers: unhideIds } },
      { upsert: true },
    );
  }

  const [clientMessage] = await enrichMessageIdentities([message]);

  if (io && typeof notifyUser === 'function') {
    if (isGroupFinal && groupIdFinal) {
      const targetRooms = [`group_${groupIdFinal}`];
      const pushTargets = [];
      let groupName = '';
      try {
        const groupDoc = await Group.findById(groupIdFinal).select('name participants').lean();
        groupName = String(groupDoc?.name || '');
        if (groupDoc?.participants) {
          groupDoc.participants.forEach((p) => {
            if (p?.userId && String(p.userId) !== senderId) {
              const uid = String(p.userId);
              targetRooms.push(uid);
              pushTargets.push({ role: p.role || 'student', userId: uid });
            }
          });
        }
      } catch (_) { /* ignore */ }
      emitToRooms(io, targetRooms, 'message:receive', clientMessage);
      notifyUser(senderRole, senderId, 'message:sent', clientMessage);
      if (pushTargets.length) {
        const mobilePushService = require('./mobilePushService');
        const groupPushPayload = { ...clientMessage, groupName };
        pushTargets.forEach((t) => {
          mobilePushService.dispatchToUser(t.role, t.userId, 'message:receive', groupPushPayload);
        });
      }
    } else {
      if (!recipientRejected) {
        notifyUser(finalReceiverRole, finalReceiverId, 'message:receive', clientMessage);
      }
      notifyUser(senderRole, senderId, 'message:sent', clientMessage);

      // Broadcast cho admin/support nếu đây là hội thoại AI để cập nhật realtime cho Support viên
      if (conversationId && conversationId.includes('system_ai_support')) {
        io.to('ALL_SUPPORT').emit('message:receive', clientMessage);
      }
    }
  }

  // Trợ lý AI - hook riêng, không ảnh hưởng luồng tin nhắn thường
  if (
    !isGroupFinal
    && String(finalReceiverId) === 'ai_support'
    && require('./aiSupportService').isAiSupportEnabled()
    && (String(content || '').trim() || isAiImage)
  ) {
    try {
      const { scheduleAiSupportReply } = require('./aiSupportService');
      scheduleAiSupportReply({
        conversationId,
        sender,
        userText: String(content || '').trim(),
        imageFileUrl: isAiImage ? String(fileUrl || '') : '',
        reusedSameImage: Boolean(aiReusedSameImage),
        io,
        notifyUser,
      });
    } catch (hookErr) {
      const logger = require('../config/logger');
      logger.warn({ err: hookErr?.message }, '[AI Support] post-send hook');
    }
  }

  // GiaSuTinHoc24h AI Auto-Reply trong hộp thư Giảng viên & Admin (không chặn gửi tin thường)
  if (!isGroupFinal && String(finalReceiverId) !== 'ai_support' && !recipientRejected) {
    try {
      const { handlePostMessageAutoReply } = require('./aiAutoReplyService');
      await handlePostMessageAutoReply({
        message,
        sender,
        conversationId,
        finalReceiverId,
        finalReceiverRole,
        finalReceiverName,
        isGroup: isGroupFinal,
        io,
        notifyUser,
      });
    } catch (autoReplyErr) {
      const logger = require('../config/logger');
      logger.warn({ err: autoReplyErr?.message, conversationId }, '[AI Auto-Reply] post-send hook failed');
    }
  }

  return {
    ok: true,
    message,
    clientMessage,
    conversationId,
  };
}

module.exports = {
  sendCanonicalMessage,
  toClientMessage,
  isAdminLevelAccount,
  getMessagingRole,
  resolveMessagingIdentity,
  enrichMessageIdentities,
};
