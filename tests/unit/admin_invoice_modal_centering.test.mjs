import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('giasutinhoc24h-dewdrop.css prevents dew-modal-in from overriding .cms-sheet translate(-50%, -50%) centering', () => {
  const css = read('client/src/styles/giasutinhoc24h-dewdrop.css');

  assert.match(css, /\[data-theme="giasutinhoc24h"\]\s*\.cms-sheet\.dew-modal/);
  assert.match(css, /animation:\s*cms-sheet-up/);
  assert.match(css, /@media\s*\(min-width:\s*768px\)\s*\{[\s\S]*animation:\s*cms-modal-pop/);
});

test('Modal.jsx portals ModalUI into document.body and avoids dew-modal-in class on .cms-sheet', () => {
  const modalSrc = read('client/src/utils/Modal.jsx');

  assert.match(modalSrc, /createPortal\(/);
  assert.match(modalSrc, /document\.body/);
  assert.doesNotMatch(modalSrc, /cms-sheet[^`]*dew-modal-in/);
});
