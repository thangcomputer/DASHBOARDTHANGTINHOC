export const WEB_CALL_START_EVENT = 'cms:start-voice-call';
export const ACTIVE_CALL_LEAVE_WARNING = 'Bạn đang trong cuộc gọi. Tải lại hoặc rời trang sẽ kết thúc cuộc gọi hiện tại.';

/**
 * Determine whether browser reload/close should prompt before leaving.
 */
export function shouldWarnBeforeUnloadCall({ callLive = false, hasIncomingCall = false } = {}) {
  return Boolean(callLive || hasIncomingCall);
}

/**
 * Immediately patch a matching call entry in local call-history state from a realtime event.
 */
export function patchCallHistoryList(calls, event) {
  if (!Array.isArray(calls) || !event?.callId || !event?.status) return calls;
  let changed = false;
  const next = calls.map((call) => {
    if (!call || String(call.callId) !== String(event.callId)) return call;
    changed = true;
    return {
      ...call,
      status: event.status,
      ...(typeof event.durationSeconds === 'number' ? { durationSeconds: event.durationSeconds } : {}),
      ...(typeof event.reason === 'string' ? { reason: event.reason } : {}),
    };
  });
  return changed ? next : calls;
}

/**
 * Trigger an outgoing WebRTC audio call via the mounted WebCallManager.
 */
export function startVoiceCall({
  conversationId,
  participantId,
  participantRole,
  participantName,
  participantAvatar = '',
} = {}) {
  if (typeof window === 'undefined') return false;
  if (!conversationId || !participantId || !participantRole) return false;
  window.dispatchEvent(new CustomEvent(WEB_CALL_START_EVENT, {
    detail: {
      conversationId: String(conversationId),
      participantId: String(participantId),
      participantRole: String(participantRole),
      participantName: String(participantName || ''),
      participantAvatar: String(participantAvatar || ''),
    },
  }));
  return true;
}

/**
 * Clamp floating call popup coordinates so it always stays inside the viewport.
 */
export function clampCallPopupPosition({
  x,
  y,
  width,
  height,
  viewportWidth,
  viewportHeight,
  margin = 8,
}) {
  const safeMargin = Number.isFinite(Number(margin)) ? Math.max(0, Number(margin)) : 8;
  const safeW = Number.isFinite(Number(width)) ? Math.max(0, Number(width)) : 0;
  const safeH = Number.isFinite(Number(height)) ? Math.max(0, Number(height)) : 0;
  const safeVW = Number.isFinite(Number(viewportWidth)) ? Math.max(safeMargin * 2, Number(viewportWidth)) : 1280;
  const safeVH = Number.isFinite(Number(viewportHeight)) ? Math.max(safeMargin * 2, Number(viewportHeight)) : 720;

  const maxX = Math.max(safeMargin, safeVW - safeW - safeMargin);
  const maxY = Math.max(safeMargin, safeVH - safeH - safeMargin);

  const clampedX = Math.min(Math.max(safeMargin, Number(x) || 0), maxX);
  const clampedY = Math.min(Math.max(safeMargin, Number(y) || 0), maxY);

  return {
    x: Math.round(clampedX),
    y: Math.round(clampedY),
  };
}
