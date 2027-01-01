/**
 * Shared call status & missed-call summary helpers for Web Inbox, Sidebar badge, and Toast.
 */

const RED_ONLY_CALL_STATUSES = new Set(['missed', 'rejected', 'busy', 'failed']);

export function isMissedCall(call) {
  if (!call) return false;
  return call.status === 'missed' || (call.status === 'cancelled' && call.direction === 'incoming');
}

export function isUnseenMissedCall(call) {
  if (!call) return false;
  return call.direction === 'incoming' && isMissedCall(call) && !call.missedSeenAt;
}

export function isRedCallStatus(call) {
  if (!call) return false;
  return RED_ONLY_CALL_STATUSES.has(call.status) || isMissedCall(call);
}

export function formatCallStatusText(call) {
  if (!call) return 'Cuộc gọi';
  const incoming = call.direction === 'incoming';
  if (call.status === 'missed') return incoming ? 'Cuộc gọi nhỡ' : 'Không có người trả lời';
  if (call.status === 'rejected') return incoming ? 'Bạn đã từ chối cuộc gọi' : 'Người nhận đã từ chối cuộc gọi';
  if (call.status === 'busy') return 'Máy bận';
  if (call.status === 'cancelled') return incoming ? 'Cuộc gọi nhỡ' : 'Đã hủy cuộc gọi';
  if (call.status === 'completed') return 'Cuộc gọi đã kết thúc';
  if (call.status === 'failed') return 'Cuộc gọi không kết nối được';
  if (call.status === 'active') return 'Cuộc gọi thoại';
  return 'Đang gọi';
}

export function formatCallDurationSuffix(durationSeconds) {
  const secs = Number(durationSeconds) || 0;
  if (secs <= 0) return '';
  return ` · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

export function formatCallPreviewText(call) {
  if (!call) return '';
  const base = formatCallStatusText(call);
  if (call.status === 'completed') {
    return `${base}${formatCallDurationSuffix(call.durationSeconds)}`;
  }
  return base;
}

function toTimestampMs(value) {
  if (!value) return 0;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Group recent call entries by conversationId and participantId so list views
 * can display missed-call badges & latest call preview before clicking inside.
 */
export function summarizeCallsByConversation(calls) {
  const byConversation = new Map();
  const byPeer = new Map();
  let totalUnseenMissed = 0;

  if (!Array.isArray(calls) || calls.length === 0) {
    return { byConversation, byPeer, totalUnseenMissed };
  }

  const upsertBucket = (map, key, call) => {
    if (!key) return;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = {
        latestCall: null,
        latestCallMs: 0,
        latestMissedCall: null,
        unseenMissedCount: 0,
        unseenMissedCalls: [],
      };
      map.set(key, bucket);
    }
    const callMs = toTimestampMs(call.startedAt);
    if (!bucket.latestCall || callMs > bucket.latestCallMs) {
      bucket.latestCall = call;
      bucket.latestCallMs = callMs;
    }
    if (isMissedCall(call) && (!bucket.latestMissedCall || callMs > toTimestampMs(bucket.latestMissedCall.startedAt))) {
      bucket.latestMissedCall = call;
    }
    if (isUnseenMissedCall(call)) {
      const alreadyTracked = bucket.unseenMissedCalls.some((item) => item.callId === call.callId);
      if (!alreadyTracked) {
        bucket.unseenMissedCount += 1;
        bucket.unseenMissedCalls.push(call);
      }
    }
  };

  for (const call of calls) {
    if (!call || !call.callId) continue;
    if (isUnseenMissedCall(call)) totalUnseenMissed += 1;
    upsertBucket(byConversation, String(call.conversationId || ''), call);
    upsertBucket(byPeer, String(call.participantId || ''), call);
  }

  return { byConversation, byPeer, totalUnseenMissed };
}

/**
 * Merge latest call / unseen missed call summary onto a Web conversation item
 * without changing conversations that have no call history.
 */
export function mergeCallSummaryIntoConversation(conversation, summary) {
  if (!conversation || !summary?.latestCall) return conversation;

  const latestCall = summary.latestCall;
  const latestCallMs = summary.latestCallMs || toTimestampMs(latestCall.startedAt);
  const currentLastMessage = String(conversation.lastMessage || '').trim();
  const isPlaceholder = !currentLastMessage
    || currentLastMessage === 'Bắt đầu cuộc trò chuyện'
    || currentLastMessage === 'Lịch sử cuộc trò chuyện';
  const currentMsgMs = isPlaceholder ? 0 : toTimestampMs(conversation.lastTime);
  const callIsNewer = latestCallMs > 0 && latestCallMs >= currentMsgMs;
  const unseenMissedCount = Number(summary.unseenMissedCount) || 0;
  const latestMissedCall = summary.latestMissedCall || null;
  const baseMessageUnread = typeof conversation.unreadMessages === 'number'
    ? conversation.unreadMessages
    : Math.max(0, (Number(conversation.unread) || 0) - (Number(conversation.unseenMissedCount) || 0));

  return {
    ...conversation,
    latestCall,
    latestMissedCall,
    unreadMessages: baseMessageUnread,
    unseenMissedCount,
    hasMissedCall: unseenMissedCount > 0 || isMissedCall(latestCall),
    unread: baseMessageUnread + unseenMissedCount,
    ...(callIsNewer
      ? {
        lastMessage: formatCallPreviewText(latestCall),
        lastTime: new Date(latestCall.startedAt),
        lastActivityType: 'call',
        lastActivityIsRedCall: isRedCallStatus(latestCall),
        lastActivityIsMissed: isMissedCall(latestCall),
      }
      : {}),
  };
}
