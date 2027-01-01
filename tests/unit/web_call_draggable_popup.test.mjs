import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clampCallPopupPosition } from '../../client/src/utils/webCall.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readUtf8 = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('clampCallPopupPosition keeps floating call popup inside viewport bounds', () => {
  assert.deepEqual(
    clampCallPopupPosition({
      x: 240,
      y: 120,
      width: 340,
      height: 150,
      viewportWidth: 1280,
      viewportHeight: 720,
    }),
    { x: 240, y: 120 },
  );

  // Negative overflow clamps to margin
  assert.deepEqual(
    clampCallPopupPosition({
      x: -100,
      y: -50,
      width: 340,
      height: 150,
      viewportWidth: 1280,
      viewportHeight: 720,
      margin: 8,
    }),
    { x: 8, y: 8 },
  );

  // Right / bottom overflow clamps cleanly inside viewport
  assert.deepEqual(
    clampCallPopupPosition({
      x: 2000,
      y: 900,
      width: 340,
      height: 150,
      viewportWidth: 1280,
      viewportHeight: 720,
      margin: 8,
    }),
    { x: 932, y: 562 },
  );

  // Small mobile viewport does not produce negative coords
  assert.deepEqual(
    clampCallPopupPosition({
      x: 100,
      y: 800,
      width: 340,
      height: 150,
      viewportWidth: 360,
      viewportHeight: 640,
      margin: 8,
    }),
    { x: 12, y: 482 },
  );
});

test('WebCallManager wires pointer dragging, button exclusion, resize clamping, and session persistence', () => {
  const src = readUtf8('client/src/components/WebCallManager.jsx');
  assert.ok(src.includes('clampCallPopupPosition'), 'uses clampCallPopupPosition helper');
  assert.ok(src.includes('onPointerDown={handleCallPopupPointerDown}'), 'binds onPointerDown');
  assert.ok(src.includes('onPointerMove={handleCallPopupPointerMove}'), 'binds onPointerMove');
  assert.ok(src.includes('onPointerUp={handleCallPopupPointerEnd}'), 'binds onPointerUp');
  assert.ok(src.includes('setPointerCapture'), 'captures pointer during drag');
  assert.ok(src.includes("closest?.('button"), 'ignores drags started inside interactive buttons');
  assert.ok(src.includes("addEventListener('resize'"), 're-clamps position on window resize');
  assert.ok(src.includes('sessionStorage.setItem(CALL_POPUP_POS_STORAGE_KEY'), 'persists popup position in sessionStorage');
  assert.ok(src.includes('touch-none select-none'), 'prevents accidental text selection/scroll while dragging');
  assert.ok(src.includes('<GripHorizontal'), 'renders visible drag handle indicator');
});
