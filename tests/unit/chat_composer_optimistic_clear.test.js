'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function readSource(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Inbox clears input draft synchronously before network send, prevents double Enter/click, and guards IME composition', () => {
  const inbox = readSource('client/src/components/Inbox.jsx');

  assert.ok(inbox.includes('const sendingRef = useRef(false);'), 'Inbox defines sendingRef lock');
  assert.ok(inbox.includes('restoreConversationDraftIfEmpty'), 'Inbox defines safe failure draft restore');
  assert.ok(
    inbox.includes('if (sendingRef.current) return false;'),
    'handleSend blocks concurrent re-entry',
  );

  const sendStart = inbox.indexOf('const handleSend = async');
  const sendBody = inbox.slice(sendStart, sendStart + 3500);
  const clearIdx = sendBody.indexOf('clearConversationDraft(sendingDraftKey)');
  const handoffIdx = sendBody.indexOf('await sendHandoffReply');
  const ctxSendIdx = sendBody.indexOf('await ctxSendMessage');

  assert.ok(clearIdx > 0 && handoffIdx > clearIdx, 'clearConversationDraft runs before await sendHandoffReply');
  assert.ok(clearIdx > 0 && ctxSendIdx > clearIdx, 'clearConversationDraft runs before await ctxSendMessage');

  const keyPressStart = inbox.indexOf('const handleKeyPress = (e) =>');
  const keyPressBody = inbox.slice(keyPressStart, keyPressStart + 300);
  assert.ok(keyPressBody.includes('e.isComposing') && keyPressBody.includes('229'), 'handleKeyPress guards IME composition');
  assert.ok(keyPressBody.includes('e.repeat || sendingRef.current'), 'handleKeyPress guards key repeat and in-flight send');
  assert.match(inbox, /disabled=\{isSending \|\| \([\s\S]{0,120}?!newMsg\.trim\(\)\s*&& !pendingImage\s*\)\}/, 'Send button disables while sending');
});

test('FloatingMessenger clears input synchronously before onSend, locks concurrent submits, and guards IME composition', () => {
  const fm = readSource('client/src/components/FloatingMessenger.jsx');

  assert.ok(fm.includes('const submitLockRef = useRef(false);'), 'FloatingMessenger defines submitLockRef');
  const submitStart = fm.indexOf('const submit = async (e) =>');
  const submitBody = fm.slice(submitStart, submitStart + 2000);
  assert.ok(submitBody.includes('if (uploading || sending || submitLockRef.current) return;'));

  const clearIdx = submitBody.lastIndexOf("setText('');");
  const sendIdx = submitBody.indexOf('await onSend(tab, body)');
  assert.ok(clearIdx > 0 && sendIdx > clearIdx, 'FloatingMessenger clears text before await onSend');
  assert.ok(submitBody.includes('setText((cur) => (cur ? cur : body))'), 'FloatingMessenger restores text on failure');

  const keyDownIdx = fm.indexOf('if (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229)');
  assert.ok(keyDownIdx > 0, 'FloatingMessenger input guards IME composition');
  const keyDownBlock = fm.slice(keyDownIdx, keyDownIdx + 260);
  assert.ok(keyDownBlock.includes('e.repeat || submitLockRef.current'), 'FloatingMessenger input guards key repeat and concurrent submit');
});
