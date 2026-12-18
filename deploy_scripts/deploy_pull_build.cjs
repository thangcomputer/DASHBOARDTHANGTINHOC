/**
 * Deploy an toàn từ GitHub lên VPS (qua SSH):
 * - KHÔNG xóa thư mục dự án, KHÔNG xóa uploads/ hay backups/, KHÔNG ghi đè .env
 * - Tự sao lưu nhanh collection messages & groups trước khi pull
 * - Cập nhật code bằng git pull, build client, restart PM2 và đối soát số lượng tin nhắn trước/sau
 *
 * Cấu hình SSH trong .env: VPS_HOST + VPS_PASSWORD (hoặc VPS_SSH_KEY_PATH)
 * Tùy chọn: VPS_APP_DIR, DEPLOY_BRANCH (mặc định: main), SKIP_CLIENT_BUILD=1
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { NodeSSH } = require('node-ssh');
const { getVpsSshConfig } = require('./_vpsConnect.cjs');

const CANDIDATE_APPS = [
  process.env.VPS_APP_DIR,
  '/www/wwwroot/dashboard-thangtinhoc-edu-vn',
  '/www/wwwroot/dashboardthangtinhoc',
  '/www/wwwroot/dashboard.giasutinhoc24h.com',
  '/www/wwwroot/dashboard.thangtinhoc.edu.vn',
].filter(Boolean);

const BRANCH = (process.env.DEPLOY_BRANCH || 'main').trim();

async function resolveRemoteAppDir(ssh) {
  for (const dir of CANDIDATE_APPS) {
    const res = await ssh.execCommand(`test -f "${dir}/server.js" && echo OK`);
    if (String(res.stdout || '').includes('OK')) return dir;
  }
  throw new Error(
    `Không tìm thấy thư mục dự án chứa server.js trên VPS (đã kiểm tra: ${CANDIDATE_APPS.join(', ')}). Hãy đặt VPS_APP_DIR.`,
  );
}

async function runSafeVpsUpdate(options = {}) {
  const ssh = new NodeSSH();
  const branch = String(options.branch || BRANCH || 'main').trim();
  const skipClientBuild = options.skipClientBuild ?? (process.env.SKIP_CLIENT_BUILD === '1');
  const skipNpmInstall = options.skipNpmInstall ?? (process.env.SKIP_NPM_INSTALL === '1');

  console.log('🔗 Đang kết nối SSH tới VPS...');
  await ssh.connect({ ...getVpsSshConfig(), readyTimeout: 20000 });

  try {
    const appDir = await resolveRemoteAppDir(ssh);
    console.log(`📁 Thư mục ứng dụng trên VPS: ${appDir}`);

    const localScriptPath = path.join(__dirname, 'vps_safe_update.sh');
    const remoteTempScript = `/tmp/vps_safe_update_${Date.now()}.sh`;
    const scriptContent = fs.readFileSync(localScriptPath, 'utf8').replace(/\r\n/g, '\n');

    await ssh.execCommand(`cat > "${remoteTempScript}" << 'VPS_SAFE_UPDATE_EOF'\n${scriptContent}\nVPS_SAFE_UPDATE_EOF\nchmod +x "${remoteTempScript}"`);

    const envPrefix = [
      `APP_DIR="${appDir}"`,
      `BRANCH="${branch}"`,
      `SKIP_CLIENT_BUILD="${skipClientBuild ? '1' : '0'}"`,
      `SKIP_NPM_INSTALL="${skipNpmInstall ? '1' : '0'}"`,
    ].join(' ');

    console.log(`\n🚀 Đang chạy cập nhật an toàn (branch=${branch})...`);
    const res = await ssh.execCommand(`${envPrefix} bash "${remoteTempScript}"`, {
      cwd: appDir,
      execOptions: { maxBuffer: 30 * 1024 * 1024 },
      onStdout: (chunk) => process.stdout.write(chunk.toString('utf8')),
      onStderr: (chunk) => process.stderr.write(chunk.toString('utf8')),
    });

    await ssh.execCommand(`rm -f "${remoteTempScript}"`).catch(() => {});

    if (typeof res.code === 'number' && res.code !== 0) {
      throw new Error(`Cập nhật VPS thất bại (exit ${res.code})`);
    }
    console.log('\n✅ HOÀN TẤT CẬP NHẬT VPS AN TOÀN (ĐÃ BẢO TOÀN LỊCH SỬ TIN NHẮN).');
  } finally {
    ssh.dispose();
  }
}

if (require.main === module) {
  runSafeVpsUpdate().catch((err) => {
    console.error('❌ DEPLOY FAILED:', err.message || err);
    process.exit(1);
  });
}

module.exports = { runSafeVpsUpdate };
