const mongoose = require('mongoose');
const logger = require('./logger');
const ensureIndexes = require('./ensureIndexes');
const { disableClientRetryWrites } = require('../utils/mongoTransaction');

function resolveMongoConnectOptions(uri, env = process.env) {
  const override = String(env.MONGO_RETRY_WRITES ?? '').trim().toLowerCase();
  if (override === 'false' || override === '0') {
    return { retryWrites: false };
  }
  if (override === 'true' || override === '1') {
    return { retryWrites: true };
  }
  const u = String(uri || '').trim();
  if (/[?&]retryWrites=/i.test(u)) {
    return {};
  }
  if (/(?:[?&]replicaSet=)|(?:mongodb\+srv:\/\/)/i.test(u)) {
    return {};
  }
  return { retryWrites: false };
}

function resolveDatabaseUri(env = process.env) {
  if (env.NODE_ENV === 'test') {
    const { assertTestDatabaseEnvironment } = require('../tests/setup/testDatabaseGuard');
    return assertTestDatabaseEnvironment(env).uri;
  }
  if (env.NODE_ENV === 'staging' && ['1', 'true'].includes(String(env.ENFORCE_STAGING_DB_ISOLATION || '').toLowerCase())) {
    const { assertStagingDatabaseEnvironment } = require('./stagingDatabaseGuard');
    return assertStagingDatabaseEnvironment(env).uri;
  }
  const uri = String(env.MONGODB_URI || '').trim();
  if (!uri) throw new Error('MONGODB_URI is required');
  return uri;
}

async function probeAndGuardRetryWrites(conn, connectOptions = {}) {
  try {
    const uri = String(process.env.MONGODB_URI || '');
    const explicitTrue = connectOptions.retryWrites === true || /[?&]retryWrites=true\b/i.test(uri);
    if (explicitTrue) return;

    const client = typeof conn?.connection?.getClient === 'function' ? conn.connection.getClient() : null;
    const topoType = client?.topology?.description?.type || '';
    let storageEngineName = '';
    try {
      const status = await conn.connection.db.admin().command({ serverStatus: 1 });
      storageEngineName = String(status?.storageEngine?.name || '').toLowerCase();
    } catch {
      // serverStatus may require higher privilege on managed clusters — ignore cleanly
    }

    if (topoType === 'Single' || ['mmapv1', 'ephemeralfortest'].includes(storageEngineName)) {
      if (disableClientRetryWrites(conn.connection)) {
        logger.warn(
          `[DB] MongoDB topology=${topoType || 'unknown'} engine=${storageEngineName || 'unknown'} — đã tự động tắt retryWrites để tránh lỗi ghi.`,
        );
      }
    }
  } catch (err) {
    logger.warn(`[DB] probeAndGuardRetryWrites skipped: ${err.message}`);
  }
}

const connectDB = async () => {
  try {
    const uri = resolveDatabaseUri();
    const connectOptions = resolveMongoConnectOptions(uri);
    const conn = await mongoose.connect(uri, connectOptions);
    logger.info(`✅ MongoDB đã kết nối: ${conn.connection.host}`);
    if (process.env.NODE_ENV === 'test') return conn;
    await probeAndGuardRetryWrites(conn, connectOptions);
    // Không block boot nếu index sync chậm / lỗi tạm thời
    ensureIndexes().catch((err) => {
      logger.warn(`⚠️  ensureIndexes: ${err.message}`);
    });
    // Multi-tenant: tenant mac dinh + gan chi nhanh orphan
    try {
      const tenantService = require('../services/tenantService');
      tenantService.ensureDefaultTenant().catch((err) => {
        logger.warn(`⚠️  ensureDefaultTenant: ${err.message}`);
      });
    } catch (err) {
      logger.warn(`⚠️  tenantService: ${err.message}`);
    }
  } catch (error) {
    logger.error(`❌ Lỗi kết nối MongoDB: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
module.exports.resolveDatabaseUri = resolveDatabaseUri;
module.exports.resolveMongoConnectOptions = resolveMongoConnectOptions;
