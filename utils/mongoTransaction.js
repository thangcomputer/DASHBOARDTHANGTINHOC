'use strict';

/**
 * Replica-set-aware MongoDB Transaction helper (CRIT-06).
 * - Uses Mongo multi-document transaction when connected to a replica set.
 * - Gracefully falls back to executing `workFn(null)` when running standalone
 *   MongoDB or inside disconnected unit-test mocks, preserving caller explicit rollbacks.
 * - Never retries domain/validation/conflict errors.
 */
const mongoose = require('mongoose');

function isRetryableWritesUnsupportedError(err) {
  if (!err) return false;
  const orig = err.originalError;
  if (orig && (orig.code === 20 || orig.codeName === 'IllegalOperation')) return true;
  const msg = String(err.message || '');
  return (
    /does not support retryable writes/i.test(msg)
    || /retryable writes are not supported/i.test(msg)
  );
}

function isTransactionUnsupportedError(err) {
  if (!err) return false;
  if (err.code === 20 || err.codeName === 'IllegalOperation') return true;
  if (isRetryableWritesUnsupportedError(err)) return true;
  const msg = String(err.message || '');
  return (
    /Transaction numbers are only allowed on a replica set/i.test(msg)
    || /withTransaction is not a function/i.test(msg)
    || /sessions? are not supported/i.test(msg)
    || /transactions? are not supported/i.test(msg)
  );
}

const nonTransactionalClients = new WeakSet();

function getMongoClient(connection = mongoose.connection) {
  try {
    return typeof connection?.getClient === 'function' ? connection.getClient() : null;
  } catch {
    return null;
  }
}

function isStandaloneTopology(connection = mongoose.connection) {
  const client = getMongoClient(connection);
  const topoType = client?.topology?.description?.type;
  return topoType === 'Single';
}

function isNonTransactionalConnection(connection = mongoose.connection) {
  const client = getMongoClient(connection);
  if (client && nonTransactionalClients.has(client)) return true;
  return isStandaloneTopology(connection);
}

function disableClientRetryWrites(connection = mongoose.connection) {
  let mutated = false;
  const client = getMongoClient(connection);
  try {
    if (client) {
      if (client.options && client.options.retryWrites !== false) {
        client.options.retryWrites = false;
        mutated = true;
      }
      if (client.s?.options && client.s.options.retryWrites !== false) {
        client.s.options.retryWrites = false;
        mutated = true;
      }
      if (client.topology?.s?.options && client.topology.s.options.retryWrites !== false) {
        client.topology.s.options.retryWrites = false;
        mutated = true;
      }
    }
    if (connection?.db?.s?.options && connection.db.s.options.retryWrites !== false) {
      connection.db.s.options.retryWrites = false;
      mutated = true;
    }
  } catch {
    // ignore mutation errors on mocks or closed clients
  }
  if (mutated && client && typeof client === 'object') {
    nonTransactionalClients.add(client);
  }
  return mutated;
}

function withSessionOpt(session) {
  return session ? { session } : {};
}

async function runInMongoTransaction(workFn, { logger = null } = {}) {
  const runWithoutTransaction = async () => {
    try {
      return await workFn(null);
    } catch (err) {
      if (isRetryableWritesUnsupportedError(err)) {
        disableClientRetryWrites(mongoose.connection);
        if (logger && typeof logger.warn === 'function') {
          logger.warn('[mongoTransaction] retryable writes unsupported - disabled retryWrites and retrying without session: %s', err.message);
        }
        return workFn(null);
      }
      throw err;
    }
  };

  if (
    mongoose.connection?.readyState !== 1
    || typeof mongoose.startSession !== 'function'
    || isNonTransactionalConnection(mongoose.connection)
  ) {
    return runWithoutTransaction();
  }

  let session = null;
  let committed = false;
  let insideWorkStarted = false;
  try {
    session = await mongoose.startSession();
    if (!session || typeof session.withTransaction !== 'function') {
      return runWithoutTransaction();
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
      if (isRetryableWritesUnsupportedError(err)) {
        disableClientRetryWrites(mongoose.connection);
        if (logger && typeof logger.warn === 'function') {
          logger.warn('[mongoTransaction] standalone/non-retryable fallback: %s', err.message);
        }
      } else if (logger && typeof logger.debug === 'function') {
        logger.debug('[mongoTransaction] standalone fallback: %s', err.message);
      }
      // Safe fallback only when transaction couldn't run on standalone server
      if (!insideWorkStarted || isTransactionUnsupportedError(err)) {
        return runWithoutTransaction();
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
  isRetryableWritesUnsupportedError,
  isTransactionUnsupportedError,
  disableClientRetryWrites,
  isStandaloneTopology,
  withSessionOpt,
  runInMongoTransaction,
};
