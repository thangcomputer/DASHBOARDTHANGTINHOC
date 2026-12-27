export const WEB_CALL_START_EVENT = 'cms:start-voice-call';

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
