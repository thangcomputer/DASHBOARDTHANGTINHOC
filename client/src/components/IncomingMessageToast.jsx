import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, Phone, PhoneMissed, Users, X } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useData } from '../context/DataContext';
import { useFloatingMessenger } from '../context/FloatingMessengerContext';
import { displayRoleLabel, resolveDisplayRole, resolveMessagingActor } from '../lib/messagingIdentity';
import { getMessagingRole } from '../lib/messagingRoles';
import { buildConversationId, normalizeChatRole } from '../utils/chatConversationId';
import { isRealAvatar, resolveAvatarUrl } from '../utils/defaultAvatars';
import { copyableTextFromMessage } from '../utils/messageRichTextUtils';
import { getChatStickerFromMessage } from '../utils/chatStickers';
import { resolveScheduleMessagePayload } from './ScheduleMessagePreviewModal';
import { AI_SUPPORT_PEER, isAiSupportConversationId } from '../utils/aiSupport';
import { getActiveInboxConvId } from '../utils/activeInboxConv';
import { isUnseenMissedCall } from '../utils/callStatus';
import { startVoiceCall } from '../utils/webCall';

const AUTO_DISMISS_MS = 10000;
const EXIT_ANIM_MS = 260;
const MAX_VISIBLE_TOASTS = 3;

function resolveRoleLabel(peer) {
  if (!peer) return '';
  if (peer.id === 'ai_support') return 'Trợ lý AI';
  if (peer.isGroup) return 'Nhóm chat';
  const fromDisplay = displayRoleLabel(peer.displayRole);
  if (fromDisplay && fromDisplay !== 'Người dùng') return fromDisplay;
  const fromRole = displayRoleLabel(resolveDisplayRole(peer));
  return fromRole && fromRole !== 'Người dùng' ? fromRole : '';
}

function formatMessagePreview(data) {
  if (!data) return 'Bạn có tin nhắn mới';
  if (data.isRecalled) return 'Tin nhắn đã được thu hồi';

  const scheduleInfo = resolveScheduleMessagePayload(data);
  if (scheduleInfo) {
    return `Lịch học: ${scheduleInfo.subject || scheduleInfo.title || 'Chi tiết buổi học'}`;
  }

  const sticker = getChatStickerFromMessage(data);
  if (sticker) {
    return sticker.label ? `Đã gửi nhãn dán: ${sticker.label}` : 'Đã gửi một nhãn dán';
  }

  const msgType = String(data.messageType || '').toLowerCase();
  const cleanContent = copyableTextFromMessage(data.content || '').replace(/\s+/g, ' ').trim();

  if (msgType === 'image') {
    return cleanContent && !/^\[?(?:ảnh|hình ảnh)\]?$/i.test(cleanContent)
      ? `Hình ảnh: ${cleanContent}`
      : 'Đã gửi một hình ảnh';
  }
  if (msgType === 'audio' || msgType === 'voice') {
    return 'Đã gửi tin nhắn thoại';
  }
  if (msgType === 'file' || data.fileName) {
    return data.fileName ? `Tệp đính kèm: ${data.fileName}` : 'Đã gửi một tệp đính kèm';
  }
  if (cleanContent) return cleanContent;
  if (data.fileUrl) return 'Đã gửi tệp đính kèm';
  return 'Bạn có tin nhắn mới';
}

function formatClockTime(value) {
  const date = new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function ToastAvatar({ user, isMissedCall = false }) {
  const [src, setSrc] = useState(() => resolveAvatarUrl(user));
  const fallbackSrc = useMemo(() => resolveAvatarUrl({ ...user, avatar: '' }), [user]);

  useEffect(() => {
    setSrc(resolveAvatarUrl(user));
  }, [user]);

  return (
    <div className="relative shrink-0">
      <img
        src={src}
        alt=""
        aria-hidden="true"
        className={`h-10 w-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700 ${isRealAvatar(user?.avatar) ? '' : 'bg-slate-100 dark:bg-slate-800'}`}
        onError={() => {
          if (src !== fallbackSrc) setSrc(fallbackSrc);
        }}
      />
      <span
        aria-hidden="true"
        className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-white ring-2 ring-white dark:ring-slate-900"
      >
        {isMissedCall
          ? <PhoneMissed size={9} strokeWidth={2.5} />
          : user?.isGroup
            ? <Users size={9} strokeWidth={2.5} />
            : <MessageCircle size={9} strokeWidth={2.5} />}
      </span>
    </div>
  );
}

/**
 * Thông báo tin nhắn mới & cuộc gọi nhỡ trượt từ bên phải ra và tự biến mất sau 10 giây.
 */
export default function IncomingMessageToast({ session, role }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { onMessageReceive, onCallMissed } = useSocket() || {};
  const {
    students = [],
    teachers = [],
    staffs = [],
    groups = [],
    recentCalls = [],
    getConversations,
    markMessagesRead,
    markCallsSeen,
  } = useData() || {};
  const { tabs = [], openChat } = useFloatingMessenger();

  const meId = String(session?.id || session?._id || '').trim();
  const meRole = useMemo(() => getMessagingRole(session) || role || 'student', [session, role]);

  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const seenMsgIdsRef = useRef(new Map());
  const seenCallIdsRef = useRef(new Set());
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  const clearItemTimers = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (!entry) return;
    if (entry.leaveTimer) window.clearTimeout(entry.leaveTimer);
    if (entry.removeTimer) window.clearTimeout(entry.removeTimer);
    timersRef.current.delete(id);
  }, []);

  const removeToast = useCallback((id) => {
    clearItemTimers(id);
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, [clearItemTimers]);

  const dismiss = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (entry?.leaveTimer) window.clearTimeout(entry.leaveTimer);
    if (entry?.removeTimer) window.clearTimeout(entry.removeTimer);
    setToasts((prev) => prev.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
    const removeTimer = window.setTimeout(() => removeToast(id), EXIT_ANIM_MS);
    timersRef.current.set(id, { leaveTimer: null, removeTimer });
  }, [removeToast]);

  const pushToast = useCallback((item) => {
    if (!item?.id) return;
    setToasts((prev) => {
      const filtered = prev.filter((x) => x.id !== item.id);
      const next = [item, ...filtered];
      if (next.length > MAX_VISIBLE_TOASTS) {
        next.slice(MAX_VISIBLE_TOASTS).forEach((evicted) => clearItemTimers(evicted.id));
      }
      return next.slice(0, MAX_VISIBLE_TOASTS);
    });

    clearItemTimers(item.id);
    const leaveTimer = window.setTimeout(() => {
      setToasts((prev) => prev.map((x) => (x.id === item.id ? { ...x, leaving: true } : x)));
    }, AUTO_DISMISS_MS - EXIT_ANIM_MS);
    const removeTimer = window.setTimeout(() => removeToast(item.id), AUTO_DISMISS_MS);
    timersRef.current.set(item.id, { leaveTimer, removeTimer });
  }, [clearItemTimers, removeToast]);

  const enqueueMissedCallToast = useCallback((callInfo) => {
    if (!meId || !callInfo?.callId || !callInfo?.participantId) return;
    const callId = String(callInfo.callId);
    if (seenCallIdsRef.current.has(callId)) return;
    seenCallIdsRef.current.add(callId);

    const participantId = String(callInfo.participantId);
    const rawRole = String(callInfo.participantRole || 'teacher');
    const actor = resolveMessagingActor(
      {
        id: participantId,
        role: rawRole,
        name: callInfo.participantName || 'Người gọi',
      },
      { teachers, students, staffs },
    );
    const peerRole = normalizeChatRole(actor.role || rawRole);
    const peer = {
      id: participantId,
      name: actor.displayName || callInfo.participantName || (peerRole === 'teacher' ? 'Giảng viên' : 'Học viên'),
      role: peerRole,
      displayRole: actor.displayRole,
      adminRole: actor.adminRole,
      avatar: actor.avatar || '',
      trusted: true,
    };
    const convId = String(
      callInfo.conversationId || buildConversationId(normalizeChatRole(meRole), meId, peerRole, participantId),
    );
    const clock = formatClockTime(callInfo.startedAt);

    pushToast({
      id: `call_missed_${callId}`,
      kind: 'missed_call',
      callId,
      convId,
      peer,
      roleLabel: resolveRoleLabel(peer),
      preview: clock ? `Cuộc gọi nhỡ · lúc ${clock}` : 'Cuộc gọi nhỡ',
      leaving: false,
    });
  }, [meId, meRole, pushToast, staffs, students, teachers]);

  useEffect(() => {
    const timerMap = timersRef.current;
    return () => {
      timerMap.forEach((entry) => {
        if (entry?.leaveTimer) window.clearTimeout(entry.leaveTimer);
        if (entry?.removeTimer) window.clearTimeout(entry.removeTimer);
      });
      timerMap.clear();
    };
  }, []);

  useEffect(() => {
    if (!onMessageReceive || !meId) return undefined;

    return onMessageReceive((data) => {
      if (!data || data.recipientRejected) return;
      const senderId = String(data.senderId || '').trim();
      if (!senderId || senderId === meId) return;
      if (data.isRecalled) return;
      if (String(data.messageType || '').toLowerCase() === 'system' && !String(data.content || '').trim()) {
        return;
      }

      const myIds = new Set([meId, String(session?.id || ''), String(session?._id || '')].filter(Boolean));
      const receiverId = String(data.receiverId || data.recipientId || data.toUserId || '');
      const forMe = String(data.receiverId) === meId
        || myIds.has(receiverId)
        || (meRole === 'admin' && receiverId === 'admin')
        || (meRole === 'support' && receiverId === 'support');
      const isGroupMessage = Boolean(
        data.isGroup
        || data.groupId
        || String(data.conversationId || '').startsWith('group_'),
      );
      if (!forMe && !isGroupMessage) return;

      const msgId = String(data._id || data.id || '');
      const now = Date.now();
      if (msgId) {
        const seenAt = seenMsgIdsRef.current.get(msgId);
        if (seenAt && now - seenAt < 10000) return;
        seenMsgIdsRef.current.set(msgId, now);
        if (seenMsgIdsRef.current.size > 120) {
          for (const [k, at] of seenMsgIdsRef.current.entries()) {
            if (now - at >= 15000) seenMsgIdsRef.current.delete(k);
          }
        }
      }

      const groupId = isGroupMessage
        ? String(
          data.groupId
          || (String(data.conversationId || '').startsWith('group_')
            ? String(data.conversationId).slice(6)
            : ''),
        )
        : '';
      const group = isGroupMessage
        ? (groups || []).find((g) => String(g?._id || g?.id || '') === groupId)
        : null;
      const conversations = typeof getConversations === 'function' ? (getConversations(meId) || []) : [];
      const knownPeer = !isGroupMessage
        ? conversations.find((conv) => !conv.isGroup && String(conv.user?.id || '') === senderId)
        : null;

      let peer;
      let convId;
      if (isGroupMessage) {
        convId = groupId ? `group_${groupId}` : String(data.conversationId || '');
        peer = {
          id: groupId,
          groupId,
          conversationId: convId,
          isGroup: true,
          name: group?.name || data.groupName || data.receiverName || 'Nhóm chat',
          role: 'group',
          avatar: group?.avatar || 'GN',
          participants: group?.participants || [],
        };
      } else if (senderId === 'ai_support' || isAiSupportConversationId(data.conversationId)) {
        peer = { ...AI_SUPPORT_PEER };
        convId = String(data.conversationId || '');
      } else {
        const actor = resolveMessagingActor(
          {
            id: senderId,
            role: knownPeer?.user?.role || data.senderRole || 'student',
            name: knownPeer?.user?.name || data.senderName || 'Người dùng',
            displayName: knownPeer?.user?.name || data.sender?.displayName || data.senderName || 'Người dùng',
            avatar: knownPeer?.user?.avatar || data.sender?.avatar || data.sender?.avatarUrl || data.senderAvatar || data.senderPhoto || '',
            adminRole: knownPeer?.user?.adminRole || data.sender?.adminRole || null,
            displayRole: knownPeer?.user?.displayRole || data.sender?.displayRole || null,
          },
          { teachers, students, staffs },
        );
        const peerRole = normalizeChatRole(actor.role || data.senderRole || 'student');
        peer = {
          id: senderId,
          name: actor.displayName || 'Người dùng',
          role: peerRole,
          displayRole: actor.displayRole,
          adminRole: actor.adminRole,
          avatar: actor.avatar || '',
          gender: knownPeer?.user?.gender || data.sender?.gender || '',
          trusted: true,
        };
        convId = String(
          data.conversationId || buildConversationId(normalizeChatRole(meRole), meId, peerRole, senderId),
        );
      }

      // Nếu người dùng đang mở đúng cuộc trò chuyện này ở màn hình hiện tại thì không hiện toast thừa
      const openFloating = (tabsRef.current || []).some((t) => (
        !t.minimized && (
          (convId && t.id === convId)
          || (!isGroupMessage
            && String(t.user?.id || '') === peer.id
            && normalizeChatRole(t.user?.role) === normalizeChatRole(peer.role))
        )
      ));
      const onInboxPage = location.pathname.includes('/inbox');
      const isViewingInInbox = onInboxPage
        && Boolean(convId)
        && getActiveInboxConvId() === convId;
      // Đang ở trang tin nhắn thì AI trả lời không cần báo góc màn hình
      // (tin chào còn đến trước cả lúc khung chat AI mở xong).
      const isAiOnInboxPage = onInboxPage && peer.id === AI_SUPPORT_PEER.id;
      if (openFloating || isViewingInInbox || isAiOnInboxPage) return;

      const senderLabel = isGroupMessage
        ? (data.sender?.displayName || data.senderName || '')
        : '';
      const rawPreview = formatMessagePreview(data);
      const preview = senderLabel && !rawPreview.startsWith(senderLabel)
        ? `${senderLabel}: ${rawPreview}`
        : rawPreview;

      const toastKey = msgId ? `msg_${msgId}` : `msg_${now}_${Math.random().toString(36).slice(2, 7)}`;
      pushToast({
        id: toastKey,
        kind: 'message',
        convId,
        peer,
        roleLabel: resolveRoleLabel(peer),
        preview,
        leaving: false,
      });
    });
  }, [
    onMessageReceive,
    meId,
    meRole,
    session?.id,
    session?._id,
    groups,
    students,
    teachers,
    staffs,
    getConversations,
    location.pathname,
    pushToast,
  ]);

  // Thông báo ngay khi có cuộc gọi nhỡ mới (call:missed socket)
  useEffect(() => {
    if (!onCallMissed || !meId) return undefined;
    return onCallMissed((data) => {
      if (!data?.callId || !data?.caller?.id) return;
      enqueueMissedCallToast({
        callId: data.callId,
        conversationId: data.conversationId,
        participantId: data.caller.id,
        participantRole: data.caller.role,
        participantName: data.caller.name,
        startedAt: data.startedAt || data.endedAt,
      });
    });
  }, [enqueueMissedCallToast, meId, onCallMissed]);

  // Nhắc 1 lần/phiên trình duyệt nếu đang có cuộc gọi nhỡ chưa xem khi mở trang (không ở sẵn trong hội thoại đó)
  useEffect(() => {
    if (!meId || !Array.isArray(recentCalls) || recentCalls.length === 0) return;
    const storageKey = `cms_toasted_missed_${meId}`;
    let stored = [];
    try {
      stored = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(stored)) stored = [];
    } catch {
      stored = [];
    }
    const toastedSet = new Set(stored.map(String));
    const unseen = recentCalls.filter((call) => (
      isUnseenMissedCall(call) && !toastedSet.has(String(call.callId))
    )).slice(0, 2);

    if (unseen.length === 0) return;
    unseen.forEach((call) => {
      toastedSet.add(String(call.callId));
      enqueueMissedCallToast(call);
    });
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(Array.from(toastedSet).slice(-50)));
    } catch { /* ignore storage limit */ }
  }, [enqueueMissedCallToast, meId, recentCalls]);

  const handleOpenToast = (item) => {
    if (!item?.peer) return;
    dismiss(item.id);

    if (item.kind === 'missed_call' && item.convId) {
      void markCallsSeen?.({ conversationId: item.convId });
    }

    if (location.pathname.includes('/inbox')) {
      const inboxPath = role === 'student'
        ? '/student/inbox'
        : role === 'teacher'
          ? '/teacher/inbox'
          : '/admin/inbox';
      navigate(inboxPath, {
        state: item.peer.isGroup
          ? { openGroupId: item.peer.groupId }
          : { openPeerId: item.peer.id },
      });
      return;
    }

    openChat(item.peer, { expand: true });
    window.dispatchEvent(new CustomEvent('cms:open-chat', { detail: { ...item.peer, trusted: true } }));
    if (item.convId && typeof markMessagesRead === 'function') {
      markMessagesRead(item.convId, meId);
    }
  };

  const handleCallbackFromToast = (e, item) => {
    e.stopPropagation();
    dismiss(item.id);
    if (!item?.convId || !item?.peer?.id || !item?.peer?.role) return;
    void markCallsSeen?.({ conversationId: item.convId });
    startVoiceCall({
      conversationId: item.convId,
      participantId: item.peer.id,
      participantRole: item.peer.role,
      participantName: item.peer.name,
      participantAvatar: item.peer.avatar || '',
    });
  };

  if (!meId || toasts.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="region"
      aria-live="polite"
      aria-label="Thông báo tin nhắn mới"
      className="pointer-events-none fixed top-3 right-3 sm:top-[74px] sm:right-5 z-[100060] flex w-[min(360px,calc(100vw-1.5rem))] flex-col gap-2.5"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role="button"
          tabIndex={0}
          onClick={() => handleOpenToast(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleOpenToast(item);
            }
          }}
          className={`${item.leaving ? 'cms-msg-toast-out' : 'cms-msg-toast-in'} pointer-events-auto group relative overflow-hidden rounded-2xl border border-slate-200/95 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] hover:border-red-200 dark:hover:border-red-800/70 transition-colors cursor-pointer`}
        >
          <div className="flex items-start gap-3 px-3.5 pt-3 pb-2.5">
            <ToastAvatar user={item.peer} isMissedCall={item.kind === 'missed_call'} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 pr-6">
                <span className="truncate text-[13.5px] font-extrabold text-slate-900 dark:text-white leading-tight">
                  {item.peer?.name || (item.kind === 'missed_call' ? 'Cuộc gọi nhỡ' : 'Tin nhắn mới')}
                </span>
                {item.roleLabel ? (
                  <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {item.roleLabel}
                  </span>
                ) : null}
              </div>
              <p className={`mt-1 line-clamp-2 text-[12.5px] leading-snug break-words ${
                item.kind === 'missed_call'
                  ? 'font-bold text-red-600 dark:text-red-400'
                  : 'font-medium text-slate-600 dark:text-slate-300'
              }`}>
                {item.preview}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-600 dark:text-red-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden="true" />
                  <span>{item.kind === 'missed_call' ? 'Bấm để mở hộp thư' : 'Tin nhắn mới · Bấm để trả lời'}</span>
                </div>
                {item.kind === 'missed_call' ? (
                  <button
                    type="button"
                    onClick={(e) => handleCallbackFromToast(e, item)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-red-700 transition cursor-pointer"
                  >
                    <Phone size={11} aria-hidden="true" />
                    <span>Gọi lại</span>
                  </button>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (item.kind === 'missed_call' && item.convId) {
                  void markCallsSeen?.({ conversationId: item.convId });
                }
                dismiss(item.id);
              }}
              aria-label={item.kind === 'missed_call' ? 'Đóng thông báo cuộc gọi nhỡ' : 'Đóng thông báo tin nhắn'}
              className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="h-[2.5px] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-full bg-red-600 cms-msg-toast-progress" />
          </div>
        </div>
      ))}
    </div>,
    document.body,
  );
}
