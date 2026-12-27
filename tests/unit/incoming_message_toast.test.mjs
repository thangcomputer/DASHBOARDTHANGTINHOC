import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('IncomingMessageToast slides in from right and auto-dismisses after 10s', () => {
  const toastSrc = read('client/src/components/IncomingMessageToast.jsx');
  const css = read('client/src/index.css');
  const layout = read('client/src/components/DashboardLayout.jsx');
  const inbox = read('client/src/components/Inbox.jsx');

  assert.ok(toastSrc.includes('AUTO_DISMISS_MS = 10000'), 'Auto dismiss must be exact 10000ms (10s)');
  assert.ok(toastSrc.includes('onMessageReceive'), 'Must subscribe to real-time incoming messages');
  assert.ok(toastSrc.includes('openChat(item.peer, { expand: true })'), 'Clicking toast must open floating chat');
  assert.ok(css.includes('@keyframes cmsMsgToastIn'), 'Must define slide-in-from-right animation');
  assert.ok(css.includes('translate3d(calc(100% + 28px), 0, 0)'), 'Must animate cleanly from/to right edge');
  assert.ok(css.includes('cmsMsgToastCountdown 10000ms linear forwards'), 'Progress indicator must match 10s duration');
  assert.ok(layout.includes('<IncomingMessageToast session={session} role={role} />'), 'Must mount globally in DashboardLayout');
  assert.ok(inbox.includes('setActiveInboxConvId'), 'Inbox must sync active conversation id to avoid duplicate toast');
});
