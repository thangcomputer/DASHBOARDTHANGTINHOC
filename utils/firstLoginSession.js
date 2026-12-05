'use strict';

/**
 * Determine whether the current authentication constitutes the user's first login session.
 * Evaluated BEFORE updating `lastLogin`, `lastAccessAt`, or `loginCount`.
 */
function resolveFirstLoginSession(user) {
  const hadPriorLogin = Boolean(
    user?.lastLogin
    || user?.lastAccessAt
    || Number(user?.loginCount || 0) > 0
    || user?.welcomeCelebrationSeen === true
    || user?.freeSurvey?.answeredAt,
  );
  return !hadPriorLogin || user?.isFirstLogin === true;
}

module.exports = { resolveFirstLoginSession };
