/**
 * Wrapper an toàn cho deploy_vps.cjs:
 * Trước đây script này chạy `rm -rf` toàn bộ thư mục dự án và ghi đè `.env`,
 * gây mất `uploads/messages/` và có nguy cơ trỏ sai MongoDB (mất lịch sử tin nhắn).
 * Hiện chuyển sang dùng luồng cập nhật an toàn từ GitHub (`deploy_pull_build.cjs`).
 */
'use strict';

const { runSafeVpsUpdate } = require('./deploy_pull_build.cjs');

runSafeVpsUpdate().catch((err) => {
  console.error('❌ Error during safe VPS update:', err.message || err);
  process.exit(1);
});
