'use strict';

const { getMessagingRole, parseDirectConversationTokens } = require('./messagingRoles');

function resolveCallPeer(user, conversationId, targetId) {
  if (!user || !conversationId || String(conversationId).startsWith('group_')) return null;

  const tokens = parseDirectConversationTokens(String(conversationId));
  if (!tokens || tokens.length !== 2) return null;

  const userId = String(user.id || user._id || '');
  const role = getMessagingRole(user);
  const adminRole = String(user.adminRole || '').trim().toUpperCase();
  const isSupportAgent = role === 'support'
    || adminRole === 'SUPPORT'
    || adminRole === 'SUPPORT_AGENT';
  if (!userId) return null;
  if (!['student', 'teacher', 'staff'].includes(role) && !isSupportAgent) return null;

  const self = tokens.find((token) => token.id === userId && token.role === role);
  const peer = tokens.find((token) => token !== self);
  if (!self || !peer) return null;
  const allowedPair = (
    (role === 'student' && peer.role === 'teacher')
    || (role === 'teacher' && peer.role === 'student')
    || (isSupportAgent && role === 'staff' && peer.role === 'student')
  );
  if (!allowedPair) return null;
  if (targetId != null && String(targetId) !== peer.id) return null;

  return peer;
}

module.exports = { resolveCallPeer };
