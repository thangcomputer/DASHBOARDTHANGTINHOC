import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractClipboardChatFile,
  isChatImageFile,
  validateChatUploadFile,
} from '../../client/src/utils/chatPasteFile.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('extractClipboardChatFile supports copied Word/Excel/PDF files and ignores plain text', () => {
  const docx = new File([new Uint8Array([80, 75, 3, 4])], 'bai_tap_excel.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const fromFiles = extractClipboardChatFile({ files: [docx], items: [] });
  assert.equal(fromFiles?.name, 'bai_tap_excel.xlsx');

  const noTypeZip = new File([new Uint8Array([80, 75, 3, 4])], 'de_thi.zip', { type: '' });
  const fromItems = extractClipboardChatFile({
    files: [],
    items: [
      { kind: 'string', type: 'text/plain', getAsFile: () => null },
      { kind: 'file', type: '', getAsFile: () => noTypeZip },
    ],
  });
  assert.equal(fromItems?.name, 'de_thi.zip');
  assert.equal(fromItems?.type, 'application/octet-stream');

  const plainTextOnly = extractClipboardChatFile({
    files: [],
    items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
  });
  assert.equal(plainTextOnly, null);
});

test('validateChatUploadFile validates extensions, images, and 10MB limit', () => {
  const docx = new File([new Uint8Array([80, 75])], 'giao_an.docx', { type: '' });
  assert.deepEqual(validateChatUploadFile(docx), { ok: true, isImage: false, error: '' });

  const png = new File([new Uint8Array([137, 80, 78, 71])], 'screen.png', { type: '' });
  assert.equal(isChatImageFile(png), true);
  assert.deepEqual(validateChatUploadFile(png), { ok: true, isImage: true, error: '' });

  const exe = new File([new Uint8Array([77, 90])], 'setup.exe', { type: 'application/x-msdownload' });
  const bad = validateChatUploadFile(exe);
  assert.equal(bad.ok, false);

  const huge = { name: 'big.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 };
  const tooBig = validateChatUploadFile(huge);
  assert.equal(tooBig.ok, false);
});

test('Inbox and FloatingMessenger both wire extractClipboardChatFile and handle non-image pasted files', () => {
  const inbox = read('client/src/components/Inbox.jsx');
  const fm = read('client/src/components/FloatingMessenger.jsx');
  assert.ok(inbox.includes('extractClipboardChatFile'), 'Inbox handlePaste must use extractClipboardChatFile');
  assert.ok(inbox.includes("pendingIsImage ? 'image' : 'file'"), 'Inbox handleSend must send pasted files as messageType file');
  assert.ok(fm.includes('extractClipboardChatFile'), 'FloatingMessenger handlePaste must use extractClipboardChatFile');
  assert.ok(fm.includes('stageAttachment(pastedFile)'), 'FloatingMessenger handlePaste must stage any valid copied file');
  assert.ok(fm.includes('onPaste={!readOnly ? handlePaste : undefined}'), 'FloatingMessenger input must keep onPaste enabled for files');
});
