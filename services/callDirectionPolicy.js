const { getMessagingRole } = require('../utils/messagingRoles');

const SUPPORT_ADMIN_ROLES = new Set(['SUPPORT', 'SUPPORT_AGENT']);

function canInitiateCall(caller, recipientRole) {
  const callerRole = getMessagingRole(caller || {});
  const normalizedRecipientRole = String(recipientRole || '').trim().toLowerCase();

  if (
    (callerRole === 'student' && normalizedRecipientRole === 'teacher')
    || (callerRole === 'teacher' && normalizedRecipientRole === 'student')
  ) {
    return true;
  }

  const adminRole = String(caller?.adminRole || '').trim().toUpperCase();
  const productRole = String(caller?.productRole || '').trim().toUpperCase();
  const isSupportAgent = SUPPORT_ADMIN_ROLES.has(adminRole)
    || SUPPORT_ADMIN_ROLES.has(productRole)
    || callerRole === 'support';

  return isSupportAgent && normalizedRecipientRole === 'student';
}

module.exports = { canInitiateCall };
