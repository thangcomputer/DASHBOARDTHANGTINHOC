/**
 * sync_vps.cjs — Cập nhật source code từ GitHub lên VPS an toàn,
 * tuyệt đối không xóa uploads/, backups/, .env hay dữ liệu tin nhắn MongoDB.
 */
'use strict';

const { runSafeVpsUpdate } = require('./deploy_scripts/deploy_pull_build.cjs');

runSafeVpsUpdate().catch((err) => {
  console.error('❌ Sync VPS failed:', err.message || err);
  process.exit(1);
});
