'use strict';

/**
 * Replica-set-aware MongoDB Transaction helper (CRIT-06).
 * - Uses Mongo multi-document transaction when connected to a replica set.
 * - Gracefully falls back to executing `workFn(null)` when running standalone
 *   MongoDB or inside disconnected unit-test mocks, preserving caller explicit rollbacks.
 * - Never retries domain/validation/conflict errors.
 */
const mongoose = require('mongoose');

function isTransactionUnsupportedError(err) {
  if (!err) return false;
  if (err.code === 20 || err.codeName === 'IllegalOperation') return true;
  const msg = String(err.message || '');
  return (
    /Transaction numbers are only allowed on a replica set/i.test(msg)
    || /withTransaction is not a function/i.test(msg)
    || /sessions? are not supported/i.test(msg)
  );
}

function withSessionOpt(session) {
  return session ? { session } : {};
}

async function runInMongoTransaction(workFn, { logger = null } = {}) {
  if (
    mongoose.connection?.readyState !== 1
    || typeof mongoose.startSession !== 'function'
  ) {
    return workFn(null);
  }

  let session = null;
  let committed = false;
  let insideWorkStarted = false;
  try {
    session = await mongoose.startSession();
    if (!session || typeof session.withTransaction !== 'function') {
      return workFn(null);
    }
    let result;
    await session.withTransaction(async () => {
      insideWorkStarted = true;
      result = await workFn(session);
    });
    committed = true;
    return result;
  } catch (err) {
    if (!committed && isTransactionUnsupportedError(err)) {
      if (logger && typeof logger.debug === 'function') {
        logger.debug('[mongoTransaction] standalone fallback: %s', err.message);
      }
      // Safe fallback only when transaction couldn't run on standalone server
      if (!insideWorkStarted || isTransactionUnsupportedError(err)) {
        return workFn(null);
      }
    }
    throw err;
  } finally {
    if (session && typeof session.endSession === 'function') {
      await session.endSession().catch(() => {});
    }
  }
}

module.exports = {
  isTransactionUnsupportedError,
  withSessionOpt,
  runInMongoTransaction,
};
