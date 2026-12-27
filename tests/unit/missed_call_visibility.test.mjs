import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMissedCall,
  isUnseenMissedCall,
  isRedCallStatus,
  formatCallStatusText,
  summarizeCallsByConversation,
  mergeCallSummaryIntoConversation,
} from '../../client/src/utils/callStatus.js';

test('incoming cancelled call counts as missed call and renders in red', () => {
  const incomingCancelled = {
    callId: 'c-1',
    conversationId: 'student_s1__teacher_t1',
    direction: 'incoming',
    participantId: 't1',
    participantRole: 'teacher',
    participantName: 'GV khóa nâng cao',
    status: 'cancelled',
    startedAt: '2026-12-25T16:31:00.000Z',
    durationSeconds: 0,
    missedSeenAt: null,
  };
  const outgoingCancelled = {
    ...incomingCancelled,
    callId: 'c-2',
    direction: 'outgoing',
  };

  assert.equal(isMissedCall(incomingCancelled), true);
  assert.equal(isUnseenMissedCall(incomingCancelled), true);
  assert.equal(isRedCallStatus(incomingCancelled), true);
  assert.equal(formatCallStatusText(incomingCancelled), 'Cuộc gọi nhỡ');

  assert.equal(isMissedCall(outgoingCancelled), false);
  assert.equal(isUnseenMissedCall(outgoingCancelled), false);
  assert.equal(isRedCallStatus(outgoingCancelled), false);
  assert.equal(formatCallStatusText(outgoingCancelled), 'Đã hủy cuộc gọi');
});

test('mergeCallSummaryIntoConversation surfaces newer missed call outside and stays idempotent', () => {
  const convId = 'student_s1__teacher_t1';
  const calls = [
    {
      callId: 'c-missed',
      conversationId: convId,
      direction: 'incoming',
      participantId: 't1',
      participantRole: 'teacher',
      participantName: 'GV khóa nâng cao',
      status: 'cancelled',
      startedAt: '2026-12-25T16:31:00.000Z',
      durationSeconds: 0,
      missedSeenAt: null,
    },
  ];
  const { byConversation } = summarizeCallsByConversation(calls);
  const summary = byConversation.get(convId);
  assert.ok(summary);
  assert.equal(summary.unseenMissedCount, 1);

  const baseConv = {
    id: convId,
    isGroup: false,
    user: { id: 't1', role: 'teacher', name: 'GV khóa nâng cao' },
    lastMessage: 'xcvzv',
    lastTime: new Date('2026-12-25T16:30:00.000Z'),
    unread: 1,
  };

  const mergedOnce = mergeCallSummaryIntoConversation(baseConv, summary);
  const mergedTwice = mergeCallSummaryIntoConversation(mergedOnce, summary);

  assert.equal(mergedOnce.lastMessage, 'Cuộc gọi nhỡ');
  assert.equal(mergedOnce.lastActivityType, 'call');
  assert.equal(mergedOnce.lastActivityIsMissed, true);
  assert.equal(mergedOnce.lastActivityIsRedCall, true);
  assert.equal(mergedOnce.unseenMissedCount, 1);
  assert.equal(mergedOnce.unread, 2);
  assert.equal(mergedTwice.unread, 2);
});

test('seen missed call clears unseenMissedCount and unread bump while preserving missed label', () => {
  const convId = 'student_s1__teacher_t1';
  const seenCall = {
    callId: 'c-seen',
    conversationId: convId,
    direction: 'incoming',
    participantId: 't1',
    participantRole: 'teacher',
    participantName: 'GV khóa nâng cao',
    status: 'missed',
    startedAt: '2026-12-25T16:31:00.000Z',
    durationSeconds: 0,
    missedSeenAt: '2026-12-25T16:32:00.000Z',
  };
  const { byConversation, totalUnseenMissed } = summarizeCallsByConversation([seenCall]);
  assert.equal(totalUnseenMissed, 0);

  const merged = mergeCallSummaryIntoConversation({
    id: convId,
    isGroup: false,
    user: { id: 't1', role: 'teacher', name: 'GV khóa nâng cao' },
    lastMessage: 'xcvzv',
    lastTime: new Date('2026-12-25T16:30:00.000Z'),
    unread: 0,
  }, byConversation.get(convId));

  assert.equal(merged.lastMessage, 'Cuộc gọi nhỡ');
  assert.equal(merged.unseenMissedCount, 0);
  assert.equal(merged.hasMissedCall, true);
  assert.equal(merged.unread, 0);
});
