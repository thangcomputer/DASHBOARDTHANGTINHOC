'use strict';

function callParticipantKey(participant) {
  return `${participant.role}:${participant.id}`;
}

function reserveCallParticipants(activeCalls, callId, caller, peer) {
  const callerKey = callParticipantKey(caller);
  const peerKey = callParticipantKey(peer);
  if (!callId || !caller.id || !peer.id || callerKey === peerKey) return false;
  if (activeCalls.has(callerKey) || activeCalls.has(peerKey)) return false;
  activeCalls.set(callerKey, callId);
  activeCalls.set(peerKey, callId);
  return true;
}

function releaseCallParticipants(activeCalls, call) {
  for (const participant of [call.caller, call.peer]) {
    const key = callParticipantKey(participant);
    if (activeCalls.get(key) === call.callId) activeCalls.delete(key);
  }
}

function resolveCallEndStatus(callStatus, isCaller) {
  if (callStatus !== 'ringing') return 'completed';
  return isCaller ? 'cancelled' : 'missed';
}

function getCallDurationSeconds(answeredAt, endedAt) {
  if (!answeredAt || !endedAt) return 0;
  return Math.max(0, Math.floor((new Date(endedAt).getTime() - new Date(answeredAt).getTime()) / 1000));
}

/** Thời gian giữ cuộc gọi khi thiết bị đang gọi bị rớt mạng. */
const CALL_RECONNECT_GRACE_MS = 15_000;

/** Người này là bên gọi hay bên nhận của cuộc gọi. */
function callSideOf(call, participant) {
  const key = callParticipantKey(participant);
  if (key === callParticipantKey(call.caller)) return 'caller';
  if (key === callParticipantKey(call.peer)) return 'peer';
  return null;
}

/** Chỉ thiết bị đang giữ cuộc gọi được điều khiển; trống hoặc đang rớt mạng thì kết nối khác của người đó được thay. */
function mayControlCall(call, side, socketId) {
  const holder = call.sockets[side];
  return !holder || holder === socketId || Boolean(call.lost[side]);
}

async function findCallRecipientSockets(fetchSockets, wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const sockets = await fetchSockets();
    if (sockets.length) return sockets;
    if (attempt === 0) await wait(3_000);
  }
  return [];
}

module.exports = {
  callParticipantKey,
  reserveCallParticipants,
  releaseCallParticipants,
  resolveCallEndStatus,
  getCallDurationSeconds,
  findCallRecipientSockets,
  CALL_RECONNECT_GRACE_MS,
  callSideOf,
  mayControlCall,
};
