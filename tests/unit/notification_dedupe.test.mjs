import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  emitToRooms,
  emitBranch,
  emitScheduleEvent,
  emitSystemWide,
} = require('../../utils/realtimeEmit');

function makeChainableMockIo() {
  const emits = [];
  const io = {
    to(firstRoom) {
      const rooms = [String(firstRoom)];
      const chain = {
        to(nextRoom) {
          rooms.push(String(nextRoom));
          return chain;
        },
        emit(event, payload) {
          emits.push({ rooms: [...rooms], event, payload });
        },
      };
      return chain;
    },
  };
  return { io, emits };
}

test('emitToRooms chains unique rooms into a single emit call and falls back on non-chainable io', () => {
  const { io, emits } = makeChainableMockIo();
  emitToRooms(io, ['r1', 'r2', 'r1', '', null, 'r3'], 'group:deleted', { groupId: 'g1' });

  assert.equal(emits.length, 1);
  assert.deepEqual(emits[0].rooms, ['r1', 'r2', 'r3']);
  assert.equal(emits[0].event, 'group:deleted');

  // Fallback on minimal mock without chainable .to()
  const minimalRooms = [];
  const minimalIo = {
    to(r) {
      minimalRooms.push(String(r));
      return { emit() {} };
    },
  };
  emitToRooms(minimalIo, ['a', 'b', 'a'], 'ping', { ok: true });
  assert.deepEqual(minimalRooms, ['a', 'b']);
});

test('emitBranch, emitScheduleEvent, and emitSystemWide emit once per broadcast', () => {
  const { io: io1, emits: e1 } = makeChainableMockIo();
  emitBranch(io1, 'b1', 'data:refresh', { x: 1 });
  assert.equal(e1.length, 1);
  assert.deepEqual(e1[0].rooms, ['branch_b1', 'ALL_ADMIN']);

  const { io: io2, emits: e2 } = makeChainableMockIo();
  emitScheduleEvent(io2, { branchId: 'b1', teacherId: 't1', studentId: 's1' }, 'attendance:disputed', { id: 'sc1' });
  assert.equal(e2.length, 1);
  assert.deepEqual(e2[0].rooms, ['branch_b1', 'ALL_ADMIN', 't1', 'teacher_t1', 's1', 'student_s1']);

  const { io: io3, emits: e3 } = makeChainableMockIo();
  emitSystemWide(io3, 'SYSTEM_RESET', {});
  assert.equal(e3.length, 1);
  assert.deepEqual(e3[0].rooms, ['ALL_ADMIN', 'ALL_STAFF', 'ALL_SUPPORT', 'ALL_TEACHER', 'ALL_STUDENT']);
});

test('toast.jsx deduplicates all toast variants and supports object options', () => {
  const src = read('client/src/utils/toast.jsx');
  assert.match(src, /activeToastsRef/);
  assert.match(src, /recentToastsRef/);
  assert.match(src, /dedupeKey/);
  assert.match(src, /dedupeWindowMs/);
  assert.match(src, /opts\.duration/);
});

test('Inbox.jsx keeps toast outside setActiveConv updater and skips disbanded toast for deleter', () => {
  const src = read('client/src/components/Inbox.jsx');
  assert.match(src, /locallyDeletedGroupIdsRef/);
  assert.match(src, /notifiedDeletedGroupIdsRef/);
  assert.match(src, /deletedByMe/);
  assert.doesNotMatch(src, /setActiveConv\(\(prev\)\s*=>\s*\{[\s\S]{0,220}toast\.info/);
});

test('TuitionPaymentModal.jsx guards polling and socket handlers against duplicate completion toasts', () => {
  const src = read('client/src/components/TuitionPaymentModal.jsx');
  assert.match(src, /paidHandledRef/);
  assert.equal((src.match(/paidHandledRef\.current = true/g) || []).length, 2);
});

test('SocketContext.jsx deduplicates duplicate message:receive, group:deleted, notify sounds, and class reminders', () => {
  const src = read('client/src/context/SocketContext.jsx');
  assert.match(src, /recentMessageIds/);
  assert.match(src, /recentDeletedGroups/);
  assert.match(src, /playNotifySoundOnce/);
  assert.match(src, /class_reminder_/);
});

test('Mobile AppAlertHost.tsx, socketService.ts, and MessageScreens.tsx deduplicate alerts and group deletions', () => {
  const alertHost = read('thang-tin-hoc-mobile/src/components/AppAlertHost.tsx');
  assert.match(alertHost, /recentAlertsRef/);
  assert.match(alertHost, /prev\.some/);

  const socketSvc = read('thang-tin-hoc-mobile/src/services/socketService.ts');
  assert.match(socketSvc, /recentDeletedGroups/);

  const msgScreens = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
  assert.match(msgScreens, /handledDeletedGroupRef/);
  assert.match(msgScreens, /deletedByMe/);
});
