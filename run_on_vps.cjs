/**
 * run_on_vps.cjs — Cập nhật code từ GitHub + restart PM2 an toàn trên VPS
 * (giữ nguyên .env, uploads/messages và lịch sử tin nhắn MongoDB).
 */
'use strict';

const { runSafeVpsUpdate } = require('./deploy_scripts/deploy_pull_build.cjs');

runSafeVpsUpdate({ skipClientBuild: process.env.SKIP_CLIENT_BUILD === '1' }).catch((err) => {
  console.error('❌ Error:', err.message || err);
  console.log('\nHoặc chạy trực tiếp trên VPS:');
  console.log('  bash deploy_scripts/vps_safe_update.sh');
  process.exit(1);
});
