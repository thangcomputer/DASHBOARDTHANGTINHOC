'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('VPS deploy scripts never wipe project dir, uploads/, backups/, or overwrite existing .env', () => {
  const safeShell = read('deploy_scripts/vps_safe_update.sh');
  const safeShellCode = safeShell
    .split('\n')
    .filter((line) => !line.trim().startsWith('#'))
    .join('\n');
  assert.ok(!safeShell.includes('\r\n'), 'vps_safe_update.sh must use LF line endings for Linux VPS');
  assert.ok(!/rm\s+-rf\s+["']?\$?\{?(?:APP_DIR|projectPath)\}?\s*\/\*/i.test(safeShellCode), 'never rm -rf project dir');
  assert.ok(!/\bgit\s+clean\b/i.test(safeShellCode), 'never runs git clean (would risk deleting uploads/.env)');
  assert.ok(!/\bgit\s+stash\s+[^\n]*-u\b/i.test(safeShellCode), 'git stash must not include untracked files');
  assert.ok(!/npm\s+(?:ci|install)\s+--omit=dev\s+--legacy-peer-deps/i.test(safeShellCode), 'backend npm install must not use --legacy-peer-deps (connect-mongo requires mongodb peer)');
  assert.ok(safeShell.includes('messages_snapshot.json.gz'), 'snapshots messages before update');
  assert.ok(safeShell.includes('POST_MESSAGES') && safeShell.includes('PRE_MESSAGES'), 'verifies message count before and after update');
  assert.ok(safeShell.includes('POST_UPLOAD_FILES') && safeShell.includes('PRE_UPLOAD_FILES'), 'verifies uploads/messages count before and after update');

  for (const scriptPath of [
    'deploy_scripts/deploy_pull_build.cjs',
    'deploy_scripts/deploy_vps.cjs',
    'deploy_scripts/sync_vps.cjs',
    'sync_vps.cjs',
    'run_on_vps.cjs',
  ]) {
    const src = read(scriptPath);
    assert.ok(!/rm\s+-rf\s+[^\n]*projectPath/i.test(src), `${scriptPath} must not rm -rf projectPath`);
    assert.ok(!/rm\s+-rf\s+[^\n]*uploads/i.test(src), `${scriptPath} must not delete uploads`);
    assert.ok(!/cat\s*>\s*[^\n]*\.env\b/i.test(src), `${scriptPath} must not overwrite .env`);
    assert.ok(
      src.includes('vps_safe_update.sh') || src.includes('runSafeVpsUpdate'),
      `${scriptPath} delegates to safe VPS update flow`,
    );
  }

  const fixServer = read('deploy_scripts/fix_server.cjs');
  assert.ok(fixServer.includes('--force-overwrite-env'), 'fix_server.cjs refuses to overwrite existing .env by default');

  const dockerProd = read('docker-compose.prod.yml');
  assert.ok(dockerProd.includes('/app/uploads'), 'docker-compose.prod.yml mounts persistent /app/uploads volume');
  assert.ok(dockerProd.includes('/app/backups'), 'docker-compose.prod.yml mounts persistent /app/backups volume');
});

test('App does not auto-delete message history or attachments by default on reload/restart', async () => {
  const fm = read('client/src/components/FloatingMessenger.jsx');
  assert.equal(
    fm.includes('aiSupportAPI.clearHistory()'),
    false,
    'FloatingMessenger must not auto-clear AI chat history on new sessions',
  );

  const inbox = read('client/src/components/Inbox.jsx');
  assert.equal(
    inbox.includes('messagesAPI.purgeOrphans()'),
    false,
    'Inbox must not automatically purge messages on mount',
  );

  const prevRetention = process.env.MESSAGE_FILE_RETENTION_DAYS;
  try {
    delete process.env.MESSAGE_FILE_RETENTION_DAYS;
    delete require.cache[require.resolve('../../utils/messageFileRetention')];
    const retention = require('../../utils/messageFileRetention');
    assert.equal(retention.RETENTION_DAYS, 0, 'message file retention defaults to 0 (keep forever)');
    let findCalled = false;
    const purged = await retention.purgeExpiredMessageFiles({
      find() {
        findCalled = true;
        return { limit: async () => [] };
      },
    });
    assert.equal(purged, 0);
    assert.equal(findCalled, false, 'purgeExpiredMessageFiles is a no-op when retention is disabled');

    const oldAttachment = {
      messageType: 'image',
      fileUrl: '/uploads/messages/old-photo.png',
      fileExpired: false,
      createdAt: new Date('2020-01-01T00:00:00Z'),
    };
    const sanitized = retention.sanitizeMessageDoc(oldAttachment);
    assert.equal(sanitized.fileExpired, false);
    assert.equal(sanitized.fileUrl, '/uploads/messages/old-photo.png');

    delete require.cache[require.resolve('../../services/fileService')];
    const fileService = require('../../services/fileService');
    assert.equal(fileService.expiresAtFor('messages'), null, 'new message attachments do not auto-expire by default');
  } finally {
    if (prevRetention === undefined) delete process.env.MESSAGE_FILE_RETENTION_DAYS;
    else process.env.MESSAGE_FILE_RETENTION_DAYS = prevRetention;
    delete require.cache[require.resolve('../../utils/messageFileRetention')];
    delete require.cache[require.resolve('../../services/fileService')];
  }
});
