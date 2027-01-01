import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  ACTIVE_CALL_LEAVE_WARNING,
  patchCallHistoryList,
  shouldWarnBeforeUnloadCall,
} from '../../client/src/utils/webCall.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

const callRoutes = require('../../routes/callRoutes');

test('reconcileStaleCallRecord closes orphaned ringing/active calls and preserves live or fresh calls', () => {
  const now = 1_700_000_120_000;
  const activeSessions = new Map([['live-1', {}]]);

  // Live session in Map must stay untouched
  const live = { callId: 'live-1', status: 'active', startedAt: new Date(now - 60_000) };
  assert.equal(callRoutes.reconcileStaleCallRecord(live, activeSessions, now).staleUpdate, null);

  // Fresh call (<= 5s) must stay untouched to avoid racing initial setup
  const fresh = { callId: 'fresh-1', status: 'ringing', startedAt: new Date(now - 2_000) };
  assert.equal(callRoutes.reconcileStaleCallRecord(fresh, activeSessions, now).staleUpdate, null);

  // Orphaned ringing call -> missed
  const orphanRinging = { callId: 'old-ring', status: 'ringing', startedAt: new Date(now - 60_000) };
  const ringRes = callRoutes.reconcileStaleCallRecord(orphanRinging, activeSessions, now);
  assert.equal(ringRes.call.status, 'missed');
  assert.equal(ringRes.staleUpdate.status, 'missed');
  assert.equal(ringRes.staleUpdate.durationSeconds, 0);
  assert.equal(ringRes.staleUpdate.reason, 'stale_reconciled');

  // Orphaned active call -> completed with computed duration
  const orphanActive = {
    callId: 'old-active',
    status: 'active',
    startedAt: new Date(now - 120_000),
    answeredAt: new Date(now - 95_000),
  };
  const activeRes = callRoutes.reconcileStaleCallRecord(orphanActive, activeSessions, now);
  assert.equal(activeRes.call.status, 'completed');
  assert.equal(activeRes.staleUpdate.durationSeconds, 95);
  assert.equal(activeRes.staleUpdate.reason, 'stale_reconciled');

  // Already completed call -> untouched
  const done = { callId: 'done-1', status: 'completed', startedAt: new Date(now - 60_000) };
  assert.equal(callRoutes.reconcileStaleCallRecord(done, activeSessions, now).staleUpdate, null);
});

test('patchCallHistoryList updates matching call status immediately and leaves others intact', () => {
  const calls = [
    { callId: 'c1', status: 'active', durationSeconds: 0 },
    { callId: 'c2', status: 'completed', durationSeconds: 45 },
  ];
  const patched = patchCallHistoryList(calls, {
    callId: 'c1',
    status: 'completed',
    durationSeconds: 128,
    reason: 'ended',
  });
  assert.equal(patched[0].status, 'completed');
  assert.equal(patched[0].durationSeconds, 128);
  assert.equal(patched[0].reason, 'ended');
  assert.equal(patched[1], calls[1]);

  // No-op when callId not present
  assert.equal(patchCallHistoryList(calls, { callId: 'missing', status: 'missed' }), calls);
});

test('shouldWarnBeforeUnloadCall returns true only during active or incoming call', () => {
  assert.equal(shouldWarnBeforeUnloadCall({ callLive: false, hasIncomingCall: false }), false);
  assert.equal(shouldWarnBeforeUnloadCall({ callLive: true, hasIncomingCall: false }), true);
  assert.equal(shouldWarnBeforeUnloadCall({ callLive: false, hasIncomingCall: true }), true);
  assert.ok(ACTIVE_CALL_LEAVE_WARNING.includes('cuộc gọi'));
});

test('Static wiring: server emits call:history-updated, Web & Mobile listen, reload/back guards exist', () => {
  const serverJs = read('server.js');
  assert.ok(serverJs.includes("app.set('activeCallSessions', activeCallSessions);"));
  const emitMatches = serverJs.match(/emitCallHistoryUpdated\(/g) || [];
  assert.ok(emitMatches.length >= 6, 'Expected emitCallHistoryUpdated definition + calls on invite/accept/finish/abandon/reject');

  const inbox = read('client/src/components/Inbox.jsx');
  assert.ok(inbox.includes("'call:history-updated'"));
  assert.ok(inbox.includes('patchCallHistoryList'));

  const dataMessaging = read('client/src/context/useDataMessaging.js');
  assert.ok(dataMessaging.includes("'call:history-updated'"));

  const mobileSocket = read('thang-tin-hoc-mobile/src/services/socketService.ts');
  assert.ok(mobileSocket.includes("instance.on('call:history-updated'"));

  const webCallManager = read('client/src/components/WebCallManager.jsx');
  assert.ok(webCallManager.includes("window.addEventListener('beforeunload', onBeforeUnload)"));
  assert.ok(webCallManager.includes("window.addEventListener('pagehide', onPageHide)"));
  assert.ok(webCallManager.includes('window.__CMS_ACTIVE_CALL__ = warnActive'));

  const callScreen = read('thang-tin-hoc-mobile/src/screens/CallScreen.tsx');
  assert.ok(callScreen.includes("window.addEventListener('beforeunload', onBeforeUnload)"));
  assert.ok(callScreen.includes("navigation.addListener('beforeRemove'"));
});
