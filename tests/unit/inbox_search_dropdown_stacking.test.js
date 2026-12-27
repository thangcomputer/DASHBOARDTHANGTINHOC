'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function readSource(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Inbox contact search dropdown stays above conversation list badges and status dots', () => {
  const css = readSource('client/src/index.css');
  const stickyMatch = css.match(/\.cms-chat-search-sticky\s*\{[^}]*z-index:\s*(\d+)/);
  assert.ok(stickyMatch, '.cms-chat-search-sticky defines z-index');
  assert.ok(Number(stickyMatch[1]) >= 40, 'sticky search container z-index must be >= 40');

  const inbox = readSource('client/src/components/Inbox.jsx');
  assert.ok(
    inbox.includes('className="absolute left-0 right-0 top-full mt-1 z-50 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1"'),
    'contact search dropdown uses z-50',
  );
  assert.ok(
    inbox.includes('relative z-0 isolate flex-1 min-h-0 overflow-y-auto'),
    'conversation list creates an isolated lower stacking context (z-0 isolate)',
  );

  const listStart = inbox.indexOf('{displayedConvs.map(conv => {');
  const listSlice = inbox.slice(listStart, listStart + 10000);
  assert.ok(listSlice.includes('relative shrink-0 isolate'), 'avatar wrapper isolates local badges');
  assert.ok(listSlice.includes('z-[2]') && listSlice.includes('z-[3]'), 'avatar badges/dots use local z-[2]/z-[3]');
  assert.equal(listSlice.includes('z-20'), false, 'conversation list rows must not use z-20 badges');
  assert.equal(listSlice.includes('z-30'), false, 'conversation list rows must not use z-30 dots');
});
