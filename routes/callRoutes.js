'use strict';

const express = require('express');
const CallHistory = require('../models/CallHistory');
const { authMiddleware } = require('../middleware/auth');
const { getMessagingRole } = require('../utils/messagingRoles');
const { canViewConversation } = require('../services/messagingPolicy');
const logger = require('../config/logger');

const router = express.Router();
router.use(authMiddleware);

const MISSED_STATUS_LIST = ['missed', 'cancelled'];

function isIncomingMissedCall(call, outgoing) {
  return !outgoing && MISSED_STATUS_LIST.includes(call?.status);
}

function reconcileStaleCallRecord(call, activeCallSessions, nowMs = Date.now()) {
  if (!call || !['ringing', 'active'].includes(call.status)) {
    return { call, staleUpdate: null };
  }
  if (!(activeCallSessions instanceof Map) || activeCallSessions.has(call.callId)) {
    return { call, staleUpdate: null };
  }
  const startedMs = new Date(call.startedAt).getTime();
  if (!Number.isFinite(startedMs) || (nowMs - startedMs) <= 5000) {
    return { call, staleUpdate: null };
  }
  const reconciledStatus = call.status === 'ringing' ? 'missed' : 'completed';
  const endedAt = new Date(nowMs);
  const answeredMs = call.answeredAt ? new Date(call.answeredAt).getTime() : NaN;
  const durationSeconds = reconciledStatus === 'completed' && Number.isFinite(answeredMs)
    ? Math.max(0, Math.round((nowMs - answeredMs) / 1000))
    : 0;
  const reason = 'stale_reconciled';
  return {
    call: {
      ...call,
      status: reconciledStatus,
      endedAt,
      durationSeconds,
      reason,
    },
    staleUpdate: {
      callId: call.callId,
      status: reconciledStatus,
      endedAt,
      durationSeconds,
      reason,
    },
  };
}

router.get('/history', async (req, res) => {
  const userId = String(req.user?.id || req.user?._id || '');
  const role = getMessagingRole(req.user);
  if (!userId || !['student', 'teacher', 'staff'].includes(role)) {
    return res.status(403).json({ success: false, message: 'Chỉ giảng viên, học viên và chuyên viên hỗ trợ có thể xem lịch sử cuộc gọi.' });
  }

  const requestedLimit = Number.parseInt(String(req.query.limit || ''), 10);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 50;
  const conversationId = String(req.query.conversationId || '').trim();
  if (conversationId && !canViewConversation(req.user, conversationId).allowed) {
    return res.status(403).json({ success: false, message: 'Bạn không có quyền xem lịch sử cuộc gọi của cuộc trò chuyện này.' });
  }

  try {
    const conversationFilter = conversationId ? { conversationId } : {};
    const calls = await CallHistory.find({
      ...conversationFilter,
      $or: [
        { callerId: userId, callerRole: role },
        { peerId: userId, peerRole: role },
      ],
    })
      .sort({ startedAt: -1 })
      .limit(limit)
      .lean();

    const activeCallSessions = req.app?.get?.('activeCallSessions');
    const staleUpdates = [];
    const reconciledCalls = calls.map((call) => {
      const result = reconcileStaleCallRecord(call, activeCallSessions);
      if (result.staleUpdate) staleUpdates.push(result.staleUpdate);
      return result.call;
    });
    if (staleUpdates.length) {
      await Promise.allSettled(
        staleUpdates.map((item) => CallHistory.updateOne(
          { callId: item.callId, status: { $in: ['ringing', 'active'] } },
          {
            $set: {
              status: item.status,
              endedAt: item.endedAt,
              durationSeconds: item.durationSeconds,
              reason: item.reason,
            },
          },
        ).exec()),
      );
    }

    return res.json({
      success: true,
      data: reconciledCalls.map((call) => {
        const outgoing = call.callerId === userId && call.callerRole === role;
        const missed = isIncomingMissedCall(call, outgoing);
        return {
          callId: call.callId,
          conversationId: call.conversationId,
          direction: outgoing ? 'outgoing' : 'incoming',
          participantId: outgoing ? call.peerId : call.callerId,
          participantRole: outgoing ? call.peerRole : call.callerRole,
          participantName: outgoing ? call.peerName : call.callerName,
          status: call.status,
          startedAt: call.startedAt,
          durationSeconds: call.durationSeconds,
          reason: call.reason,
          missedSeenAt: call.missedSeenAt || null,
          isUnseenMissed: Boolean(missed && !call.missedSeenAt),
        };
      }),
    });
  } catch (error) {
    logger.error({ err: error.message, userId, role }, 'Call history lookup failed');
    return res.status(500).json({ success: false, message: 'Không thể tải lịch sử cuộc gọi.' });
  }
});

router.post('/seen', async (req, res) => {
  const userId = String(req.user?.id || req.user?._id || '');
  const role = getMessagingRole(req.user);
  if (!userId || !['student', 'teacher', 'staff'].includes(role)) {
    return res.status(403).json({ success: false, message: 'Chỉ giảng viên, học viên và chuyên viên hỗ trợ có thể cập nhật trạng thái cuộc gọi.' });
  }

  const conversationId = String(req.body?.conversationId || '').trim();
  const rawCallIds = Array.isArray(req.body?.callIds) ? req.body.callIds : [];
  const callIds = rawCallIds.map((id) => String(id || '').trim()).filter(Boolean).slice(0, 100);
  const markAll = req.body?.markAll === true;

  if (!conversationId && callIds.length === 0 && !markAll) {
    return res.status(400).json({ success: false, message: 'Thiếu thông tin cuộc trò chuyện hoặc cuộc gọi cần đánh dấu đã xem.' });
  }
  if (conversationId && !canViewConversation(req.user, conversationId).allowed) {
    return res.status(403).json({ success: false, message: 'Bạn không có quyền cập nhật cuộc trò chuyện này.' });
  }

  try {
    const filter = {
      peerId: userId,
      peerRole: role,
      status: { $in: MISSED_STATUS_LIST },
      $or: [{ missedSeenAt: null }, { missedSeenAt: { $exists: false } }],
    };
    if (conversationId) filter.conversationId = conversationId;
    if (callIds.length > 0) filter.callId = { $in: callIds };

    const seenAt = new Date();
    const result = await CallHistory.updateMany(filter, { $set: { missedSeenAt: seenAt } });
    const io = req.app?.get?.('io');
    if (io) {
      io.to(userId).emit('call:seen', {
        conversationId,
        callIds,
        seenAt: seenAt.toISOString(),
      });
    }
    return res.json({
      success: true,
      modifiedCount: result.modifiedCount || 0,
      seenAt: seenAt.toISOString(),
    });
  } catch (error) {
    logger.error({ err: error.message, userId, role }, 'Mark missed calls seen failed');
    return res.status(500).json({ success: false, message: 'Không thể đánh dấu đã xem cuộc gọi nhỡ.' });
  }
});

router.reconcileStaleCallRecord = reconcileStaleCallRecord;
module.exports = router;
