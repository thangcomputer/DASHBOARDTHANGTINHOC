/**
 * Wrapper an toàn cho deploy_scripts/sync_vps.cjs — giữ nguyên DB tin nhắn, uploads/ và .env.
 */
'use strict';

const { runSafeVpsUpdate } = require('./deploy_pull_build.cjs');

runSafeVpsUpdate().catch((err) => {
  console.error('❌ Sync VPS failed:', err.message || err);
  process.exit(1);
});
