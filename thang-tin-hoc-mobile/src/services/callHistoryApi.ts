import { mobileApiRequest } from './apiClient';

export type CallHistoryEntry = {
  callId: string;
  conversationId: string;
  direction: 'incoming' | 'outgoing';
  participantId: string;
  participantRole: 'student' | 'teacher' | 'staff';
  participantName: string;
  status: 'ringing' | 'active' | 'missed' | 'rejected' | 'completed' | 'busy' | 'cancelled' | 'failed';
  startedAt: string;
  durationSeconds: number;
  reason: string;
  missedSeenAt?: string | null;
  isUnseenMissed?: boolean;
};

type CallLike = Pick<CallHistoryEntry, 'status' | 'direction'> & {
  missedSeenAt?: string | null;
  isUnseenMissed?: boolean;
};

const RED_ONLY_CALL_STATUSES = new Set(['missed', 'rejected', 'busy', 'failed']);

export function isMissedCallEntry(call?: CallLike | null): boolean {
  if (!call) return false;
  return call.status === 'missed' || (call.status === 'cancelled' && call.direction === 'incoming');
}

export function isUnseenMissedCallEntry(call?: CallLike | null): boolean {
  if (!call) return false;
  if (typeof call.isUnseenMissed === 'boolean') return call.isUnseenMissed;
  return call.direction === 'incoming' && isMissedCallEntry(call) && !call.missedSeenAt;
}

export function isRedCallEvent(call?: CallLike | null): boolean {
  if (!call) return false;
  return RED_ONLY_CALL_STATUSES.has(call.status) || isMissedCallEntry(call);
}

export function formatCallStatusText(call: Pick<CallHistoryEntry, 'status' | 'direction'>): string {
  if (call.status === 'missed') return call.direction === 'incoming' ? 'Cuộc gọi nhỡ' : 'Không có người trả lời';
  if (call.status === 'rejected') return call.direction === 'incoming' ? 'Bạn đã từ chối cuộc gọi' : 'Người nhận đã từ chối cuộc gọi';
  if (call.status === 'busy') return 'Máy bận';
  if (call.status === 'cancelled') return call.direction === 'incoming' ? 'Cuộc gọi nhỡ' : 'Đã hủy cuộc gọi';
  if (call.status === 'completed') return 'Cuộc gọi đã kết thúc';
  if (call.status === 'failed') return 'Cuộc gọi không kết nối được';
  return call.status === 'active' ? 'Cuộc gọi thoại' : 'Đang gọi';
}

export function formatCallPreviewText(call: CallHistoryEntry): string {
  const base = formatCallStatusText(call);
  if (call.status === 'completed' && call.durationSeconds > 0) {
    const mins = Math.floor(call.durationSeconds / 60);
    const secs = String(call.durationSeconds % 60).padStart(2, '0');
    return `${base} · ${mins}:${secs}`;
  }
  return base;
}

export type ConversationCallSummary = {
  latestCall: CallHistoryEntry;
  latestCallMs: number;
  unseenMissedCount: number;
};

export function summarizeMobileCallsByConversation(calls: CallHistoryEntry[]) {
  const byConversation = new Map<string, ConversationCallSummary>();
  const byPeer = new Map<string, ConversationCallSummary>();

  const updateMap = (map: Map<string, ConversationCallSummary>, key: string, call: CallHistoryEntry, callMs: number) => {
    if (!key) return;
    const prev = map.get(key);
    const unseenInc = isUnseenMissedCallEntry(call) ? 1 : 0;
    if (!prev) {
      map.set(key, {
        latestCall: call,
        latestCallMs: callMs,
        unseenMissedCount: unseenInc,
      });
      return;
    }
    if (callMs > prev.latestCallMs) {
      prev.latestCall = call;
      prev.latestCallMs = callMs;
    }
    prev.unseenMissedCount += unseenInc;
  };

  for (const call of calls || []) {
    if (!call?.callId) continue;
    const ms = new Date(call.startedAt).getTime();
    const callMs = Number.isNaN(ms) ? 0 : ms;
    updateMap(byConversation, String(call.conversationId || ''), call, callMs);
    updateMap(byPeer, String(call.participantId || ''), call, callMs);
  }

  return { byConversation, byPeer };
}

export async function getCallHistory(conversationId?: string) {
  const query = new URLSearchParams({ limit: '100' });
  if (conversationId) query.set('conversationId', conversationId);
  const response = await mobileApiRequest<{ data?: CallHistoryEntry[] }>(`/calls/history?${query.toString()}`);
  if (!Array.isArray(response.data)) throw new Error('Dữ liệu lịch sử cuộc gọi không hợp lệ.');
  return response.data;
}

export async function markCallsSeen(options: { conversationId?: string; callIds?: string[]; markAll?: boolean }) {
  return mobileApiRequest<{ success?: boolean; modifiedCount?: number }>('/calls/seen', {
    method: 'POST',
    body: JSON.stringify(options),
  });
}
