import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  MessageCircle, Send, X, Search, ChevronLeft, Phone, PhoneMissed, PhoneOff, PhoneIncoming, PhoneOutgoing,
  User, Circle, Image, Paperclip, Download,
  Clock as ClockIcon, CheckCircle2, Users, Plus, Trash2, RotateCcw, MoreHorizontal, EyeOff, AlertCircle, ZoomIn, ChevronDown, Copy, LogOut, UserPlus, Calendar, Pin, PinOff, Info, Reply, Video, Lock, Flag, Ban,
  AlertTriangle,
} from 'lucide-react';
import AiRobotAvatar from './ui/AiRobotAvatar';
import { useSocket } from '../context/SocketContext';
import { useData, buildConversationId } from '../context/DataContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { setActiveInboxConvId } from '../utils/activeInboxConv';
import { isMissedCall, isRedCallStatus, formatCallStatusText, mergeCallSummaryIntoConversation } from '../utils/callStatus';
import { startVoiceCall, patchCallHistoryList } from '../utils/webCall';
import { extractClipboardChatFile, isChatImageFile, validateChatUploadFile } from '../utils/chatPasteFile';
import { MESSAGE_REACTIONS } from '../utils/chatReactions';
import { MessageReactionCorner } from './chat/MessageReactionControls';
import { useToast } from '../utils/useToast';
import { isFreePortalLocked } from '../utils/freePortalSession';
import { messagesAPI, studentsAPI, callHistoryAPI, aiSupportAPI, resolveMediaUrl } from '../services/api';
import { mapStudent } from '../lib/entityMaps';
import TeacherStudentWeekSlotSheet from './teacher/TeacherStudentWeekSlotSheet';
import { displayFileName } from '../utils/validators';
import { isRealAvatar, resolveAvatarUrl } from '../utils/defaultAvatars';
import { Megaphone, Loader2 } from 'lucide-react';
import { resolveMessagingActor, displayRoleLabel, DISPLAY_ROLE, isAliveMessagingPeer, isSpecialMessagingPeerId } from '../lib/messagingIdentity';
import {
  mergeConversationsById,
  mergeDirectConversationsByPeer,
} from '../lib/conversationList';
import { getMessagingRole } from '../lib/messagingRoles';
import {
  formatLocalDateKey,
  getScheduleDisplayKind,
  isScheduleOngoingNow,
  normalizeScheduleDate,
  parseTimeToMinutes,
} from '../utils/scheduleTime';
import {
  resolveMessagingDeepLink,
  existingPeerIdsFromConversations,
} from '../utils/messagingDeepLink';
import { matchesPersonSearch } from '../utils/personSearch';
import CmsSelect from './ui/CmsSelect';
import { useActiveCourse } from '../context/ActiveCourseContext';
import { MessageRichText } from '../utils/messageRichText';
import ScheduleMessagePreviewModal, {
  resolveScheduleMessagePayload,
} from './ScheduleMessagePreviewModal';
import SupportAiHandoffPanel from './support/SupportAiHandoffPanel';
import ScreenCaptureButton from './ScreenCaptureButton';
import {
  isFreePortalSelfRegistrationStudent,
  getActiveClientEnrollments,
  expandStudentsForTeacher,
} from '../utils/enrollments';
import {
  resolveStudentChatInfo,
  formatCompactContactStatus,
} from '../../../shared/students/teacherAssignedStudents.mjs';
import {
  isAiSupportConversationId,
  AI_ESCALATE_MARKER,
  AI_SUPPORT_PEER,
  AI_SUPPORT_STATUS,
  STUDENT_WELCOME_CHIPS,
  isAwaitingAiReply,
  isAiWelcomeReply,
  isAiIdlePing,
  isAiIdleEnd,
  isAiIdleStill,
  handoffReasonLabel,
} from '../utils/aiSupport';
import { buildChatStickerToken, getChatStickerFromMessage } from '../utils/chatStickers';
import { getChatFileType } from '../utils/chatFileType';
import CommunicationPreferences from './CommunicationPreferences';
import { getGiaSuTinHoc24hThemeAttr } from '../utils/giaSuTinHoc24hTheme';
import StickerPicker from './StickerPicker';
import AiAutoReplyComposerControl, {
  AiAutoReplyStatusBanner,
  AiAutoReplyMessageHeader,
  AiAutoReplyMessageFooter,
  isAiAutoReplyMessage,
} from './AiAutoReplyComposerControl';
import useAIQuota, { dispatchOpenAiPackagesModal } from '../hooks/useAIQuota';
import AiQuotaOutNotice from './ai/AiQuotaOutNotice';
import VoiceInputButton from './ui/VoiceInputButton';
// ─── Helpers ──────────────────────────────────────────────────────────────────
const showFileName = (name) => displayFileName(name);

/** Hiển thị tên: chữ cái đầu mỗi từ in hoa, còn lại thường (VD: SUPPORT TIN HỌC → Support Tin Học). */
const formatDisplayName = (name) => {
  const raw = String(name || '').trim();
  if (!raw) return '';
  return raw
    .toLocaleLowerCase('vi-VN')
    .split(/(\s+)/)
    .map((part) => {
      if (!part || /^\s+$/.test(part)) return part;
      return part.charAt(0).toLocaleUpperCase('vi-VN') + part.slice(1);
    })
    .join('');
};

/** Bỏ epoch / ngày rác (tránh hiện "01/01" khi chưa có tin nhắn). */
const MIN_ACTIVITY_MS = Date.UTC(2000, 0, 1);

function normalizeClassroomUrl(value) {
  const url = String(value || '').trim();
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function isScheduleInTimeWindowNow(schedule, now = new Date()) {
  if (!schedule) return false;
  const status = String(schedule.status || '');
  if (status === 'cancelled' || status === 'no_show') return false;
  if (isScheduleOngoingNow(schedule, now)) return true;
  if (normalizeScheduleDate(schedule.date) !== formatLocalDateKey(now)) return false;
  const start = parseTimeToMinutes(schedule.startTime);
  const end = parseTimeToMinutes(schedule.endTime);
  if (start == null) return false;
  const current = parseTimeToMinutes(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  );
  if (current == null) return false;
  return end == null ? current >= start : (current >= start && current <= end);
}

function toValidActivityDate(date) {
  if (date == null || date === '') return null;
  const d = date instanceof Date ? date : new Date(date);
  const t = d.getTime();
  if (!Number.isFinite(t) || t < MIN_ACTIVITY_MS) return null;
  return d;
}

const formatTime = (date) => {
  const d = toValidActivityDate(date);
  if (!d) return '';
  const now = new Date();
  const diffMs = now - d;
  if (diffMs < 0) return '';
  if (diffMs < 60000) return 'Vừa xong';
  if (diffMs < 3600000) return `${Math.floor(diffMs / 60000)} phút`;
  if (diffMs < 86400000) return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  if (diffMs < 86400000 * 7) return d.toLocaleDateString('vi-VN', { weekday: 'short' });
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' });
};

const formatMessageTime = (date) => {
  const d = toValidActivityDate(date);
  if (!d) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};

function getMessageDateInfo(date) {
  const d = toValidActivityDate(date);
  if (!d) return null;
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfMessageDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayDiff = Math.round((startOfToday - startOfMessageDay) / 86400000);
  const label = dayDiff === 0
    ? 'Hôm nay'
    : dayDiff === 1
      ? 'Hôm qua'
      : d.toLocaleDateString('vi-VN', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
  return { key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, label };
}

function getConversationDraftStorageKey(userId, conversationId) {
  if (!userId || !conversationId) return '';
  return `cms-chat-draft:v1:${encodeURIComponent(String(userId))}:${encodeURIComponent(String(conversationId))}`;
}

function readConversationDraft(key) {
  if (!key || typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(key) || '';
  } catch (error) {
    console.warn('Không thể tải bản nháp tin nhắn:', error);
    return '';
  }
}

function maskPhoneLastFour(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 5) return '****';
  return `${digits.slice(0, -4)}****`;
}

function findCurrentAiSessionStartIndex(messages, escalateIdx) {
  const end = escalateIdx >= 0 ? escalateIdx : messages.length;
  let start = 0;
  for (let i = 0; i < end; i += 1) {
    if (isAiWelcomeReply(messages[i]?.content)) start = i;
  }
  return start;
}

function isHandoffMetaMessage(m) {
  const content = String(m?.content || '');
  if (isAiWelcomeReply(content)) return true;
  if (isAiIdlePing(content)) return true;
  if (isAiIdleEnd(content)) return true;
  if (isAiIdleStill(content)) return true;
  if (content.includes(AI_ESCALATE_MARKER)) return true;
  return false;
}

function splitHandoffSummary(text) {
  const raw = String(text || '');
  const marker = 'Hội thoại gần nhất:';
  const i = raw.indexOf(marker);
  if (i < 0) return { head: raw.trim(), transcript: '', footer: '' };
  const head = raw.slice(0, i).trim().replace(
    /Lý do chuyển:\s*([A-Z_]+)/i,
    (_, reason) => `Lý do chuyển: ${handoffReasonLabel(reason)}`,
  );
  const rest = raw.slice(i + marker.length).trim();
  const footerIdx = rest.search(/Cần Support xem lại/i);
  if (footerIdx >= 0) {
    return {
      head,
      transcript: rest.slice(0, footerIdx).trim(),
      footer: rest.slice(footerIdx).trim(),
    };
  }
  return { head, transcript: rest, footer: '' };
}

// Keep contact/messaging roles canonical - do NOT collapse staff→admin (splits threads).
const normalizeRole = (role) => (role === 'support' ? 'staff' : role);
const entityId = (value) => String(value?._id || value?.id || value || '');

const isAttachmentExpired = (msg) =>
  Boolean(msg?.fileExpired) ||
  ((msg?.messageType === 'image' || msg?.messageType === 'file') && !msg?.fileUrl && !msg?.isRecalled);

const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|bmp|heic|heif|svg)(\?.*)?$/i;

const isImageMessage = (msg) => {
  if (!msg?.fileUrl || msg.isRecalled || isAttachmentExpired(msg)) return false;
  if (msg.messageType === 'image') return true;
  return IMAGE_EXT_RE.test(`${msg.fileName || ''} ${msg.fileUrl || ''}`);
};

const AI_SUGGESTION_TAG = /\[GỢI Ý:\s*([^\]]*)\]/gi;

function stripAiSuggestions(text) {
  return String(text || '').replace(AI_SUGGESTION_TAG, '').trim();
}

function aiSuggestionChips(text) {
  return [...String(text || '').matchAll(AI_SUGGESTION_TAG)]
    .flatMap((match) => match[1].split('|'))
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label, index) => ({ id: `sug-${index}`, label }));
}

function attachmentCaption(msg) {
  const t = String(msg?.content || '').trim();
  if (!t || t === '[Hình ảnh]') return '';
  if (msg?.messageType === 'file' && (t.startsWith('Đã gửi tệp:') || t === String(msg?.fileName || '').trim())) {
    return '';
  }
  return t;
}

function ImageLightbox({ preview, onClose, onDownload }) {
  if (!preview || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex flex-col bg-black/95"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white shrink-0" onClick={(e) => e.stopPropagation()}>
        <p className="text-sm font-bold truncate min-w-0">{showFileName(preview.fileName)}</p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onDownload(preview.fileUrl, preview.fileName)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold transition-colors"
          >
            <Download size={14} /> Tải ảnh
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>
      </div>
      <div
        className="flex-1 flex items-center justify-center p-4 min-h-0 overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={preview.src}
          alt={showFileName(preview.fileName)}
          className="max-w-full max-h-[calc(100dvh-5rem)] w-auto h-auto object-contain rounded-lg shadow-2xl select-none"
          draggable={false}
        />
      </div>
      <p className="text-center text-white/50 text-[11px] font-bold pb-4 shrink-0">Bấm nền tối hoặc ESC để đóng</p>
    </div>,
    document.body
  );
}

const messageIsFromMe = (msg, currentUserId, currentUserRole) => {
  if (String(msg.senderId) === String(currentUserId)) return true;
  const r = String(currentUserRole || '').toLowerCase();
  // Legacy: một số tin cũ có senderId='admin' (đã từng gom identity).
  // Chỉ "hardcoded admin" (id='admin') mới coi đây là tin của mình,
  // nếu không sẽ làm STAFF thấy tin của SUPER_ADMIN bị đảo chiều.
  if ((r === 'admin' || r === 'staff') && String(currentUserId) === 'admin' && String(msg.senderId) === 'admin') return true;
  return false;
};

/** Mở menu xuống dưới nếu không đủ chỗ trên (đụng header / mép vùng tin). */
function usePlaceChatMenuBelow(open, estimatedHeight = 48) {
  const wrapRef = useRef(null);
  const [placeBelow, setPlaceBelow] = useState(false);
  const [alignMenuRight, setAlignMenuRight] = useState(false);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const measure = () => {
      const el = wrapRef.current;
      if (!el) return;
      const scroller = el.closest('.cms-chat-messages');
      const menu = el.querySelector('.cms-chat-message-options-menu');
      if (!menu) return;
      const r = el.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const clipRect = scroller?.getBoundingClientRect();
      const clipTop = clipRect?.top ?? 0;
      const clipBottom = clipRect?.bottom ?? window.innerHeight;
      const clipLeft = clipRect?.left ?? 0;
      const clipRight = clipRect?.right ?? window.innerWidth;
      const spaceAbove = r.top - clipTop;
      const spaceBelow = clipBottom - r.bottom;
      const menuHeight = menuRect.height || estimatedHeight;
      setPlaceBelow(spaceAbove < menuHeight + 8 && spaceBelow > spaceAbove);

      const spaceRight = clipRight - r.left;
      const spaceLeft = r.right - clipLeft;
      setAlignMenuRight(spaceRight < menuRect.width && spaceLeft > spaceRight);
    };
    measure();
    const scroller = wrapRef.current?.closest('.cms-chat-messages');
    scroller?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      scroller?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [open, estimatedHeight]);

  return [wrapRef, placeBelow, alignMenuRight];
}

const DEW_ROLE_AVATARS = Object.freeze({
  support: '/assets/avatars/support_male.png',
  support_female: '/assets/avatars/support_female.png',
  teacher: '/assets/avatars/teacher.png',
  student: '/assets/avatars/student.png',
  staff: '/assets/avatars/staff.png',
  admin: '/assets/avatars/admin.png',
});

/** Avatar minh họa đồng bộ với Mobile App — CHỈ dùng cho Hộp thư tài khoản GiaSuTinHoc24h. */
function resolveDewInboxAvatarUrl(userObj = {}) {
  const real = resolveAvatarUrl(userObj);
  if (isRealAvatar(userObj?.avatar || userObj?.avatarUrl)) return real;
  const ar = String(userObj?.adminRole || '').toUpperCase();
  const r = String(userObj?.role || '').toLowerCase();
  const g = String(userObj?.gender || '').toLowerCase();
  if (ar === 'SUPPORT' || r === 'support') {
    return (g === 'female' || g === 'nữ' || g === 'nu') ? DEW_ROLE_AVATARS.support_female : DEW_ROLE_AVATARS.support;
  }
  if (ar === 'STAFF' || r === 'staff') return DEW_ROLE_AVATARS.staff;
  if (r === 'teacher') return DEW_ROLE_AVATARS.teacher;
  if (r === 'student') return DEW_ROLE_AVATARS.student;
  if (r === 'admin') return DEW_ROLE_AVATARS.admin;
  return DEW_ROLE_AVATARS.support;
}

function areConsecutiveMessagesInGroup(first, second) {
  if (!first || !second || first.messageType === 'system' || second.messageType === 'system') return false;
  if (!first.senderId || String(first.senderId) !== String(second.senderId)) return false;

  const firstTime = new Date(first.time).getTime();
  const secondTime = new Date(second.time).getTime();
  const elapsed = secondTime - firstTime;
  return Number.isFinite(firstTime)
    && Number.isFinite(secondTime)
    && elapsed >= 0
    && elapsed < 5 * 60 * 1000
    && getMessageDateInfo(first.time)?.key === getMessageDateInfo(second.time)?.key;
}

function ChatFlipWrap({ open, onClose, estimatedHeight = 160, className = 'relative', children }) {
  const [wrapRef, placeBelow, alignMenuRight] = usePlaceChatMenuBelow(open, estimatedHeight);

  useEffect(() => {
    if (!open || !onClose) return undefined;
    const closeOnOutsidePointer = (event) => {
      if (!wrapRef.current?.contains(event.target)) onClose();
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer, true);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer, true);
    };
  }, [open, onClose, wrapRef]);

  return (
    <div className={className} ref={wrapRef}>
      {typeof children === 'function' ? children(placeBelow, alignMenuRight) : children}
    </div>
  );
}

// ─── MAIN INBOX ──────────────────────────────────────────────────────────────
const Inbox = ({ currentUserId = 'admin', currentUserName = 'Admin', currentUserRole = 'admin' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const aiQuota = useAIQuota({ autoFetch: true });
  const socketCtx = useSocket();
  const { isConnected, onlineUsers, lastSeenUsers, joinGroupChat, onMessageReceive, onReactionReceive, onRecallReceive, onMessagePinned, onGroupDelete, onContactListUpdated, onAiAutoReplyStatus, socket, emitTypingStart, emitTypingStop, onTypingChange } = socketCtx;
  const {
    getConversations, getMessages: ctxGetMessages, sendMessage: ctxSendMessage,
    markMessagesRead, syncMessages, recallMessage: ctxRecallMessage, createChatGroup, deleteChatGroup, leaveChatGroup, addGroupMembers, groups,
    teachers, students, staffs, toggleMessageReaction: ctxToggleReaction,
    softDeleteMessage: ctxDeleteMessage, currentUser, messages: contextMessages,
    schedules, addSchedule, updateSchedule, cancelSchedule, getStudentsByTeacher,
    callSummaries, markCallsSeen,
  } = useData();
  const isHighAdmin = currentUser?.adminRole === 'HIGH_ADMIN';
  const isSuperAdmin = currentUser?.id === 'admin' || currentUser?.adminRole === 'SUPER_ADMIN';
  const isSupportAgent = ['SUPPORT', 'SUPPORT_AGENT'].includes(String(currentUser?.adminRole || '').toUpperCase());
  const isStaffAccount = !isSuperAdmin && !isHighAdmin && !isSupportAgent
    && (currentUser?.adminRole === 'STAFF' || currentUserRole === 'staff');
  const isFreePortalStudent = useMemo(() => {
    if (currentUserRole !== 'student') return false;
    if (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student')) {
      return true;
    }
    if (currentUser?.freePortal === true || isFreePortalSelfRegistrationStudent(currentUser)) {
      return true;
    }
    try {
      const stored = JSON.parse(localStorage.getItem('student_user') || 'null');
      if (stored?.freePortal === true || isFreePortalSelfRegistrationStudent(stored)) return true;
    } catch { /* noop */ }
    const me = (students || []).find((s) => String(s?.id || s?._id) === String(currentUserId));
    return Boolean(me?.freePortal === true || isFreePortalSelfRegistrationStudent(me));
  }, [currentUserRole, currentUserId, currentUser, students]);
  const _isGreenTheme = currentUserRole === 'teacher' || isFreePortalStudent;
  const isDewInbox = currentUserRole === 'student'
    && (isFreePortalStudent || getGiaSuTinHoc24hThemeAttr(currentUser) === 'giasutinhoc24h');
  const { activeCourseId } = useActiveCourse();
  const [inboxCourseFilter, setInboxCourseFilter] = useState('all');
  const userClosedDesktopConvRef = useRef(false);
  const locallyDeletedGroupIdsRef = useRef(new Set());
  const notifiedDeletedGroupIdsRef = useRef(new Set());
  const [scheduleNow, setScheduleNow] = useState(() => new Date());
  const [activeConv, setActiveConv] = useState(null);
  const [openingDewAi, setOpeningDewAi] = useState(false);
  const [aiSupportStatus, setAiSupportStatus] = useState(AI_SUPPORT_STATUS.AI_ACTIVE);
  const [aiSupportActionBusy, setAiSupportActionBusy] = useState(false);
  // Hội thoại với Admin Super một chiều (server cũng chặn); chỉ SUPER_ADMIN và HIGH_ADMIN được nhắn (STAFF bị chặn 2 chiều).
  const superAdminReadOnly = Boolean(
    activeConv
    && !activeConv.isGroup
    && !isSuperAdmin
    && currentUser?.adminRole !== 'HIGH_ADMIN'
    && (String(activeConv.user?.id || '') === 'admin'
      || activeConv.user?.adminRole === 'SUPER_ADMIN'
      || activeConv.user?.productRole === 'SUPER_ADMIN'),
  );
  const [aiHandoffSession, setAiHandoffSession] = useState(null);
  const [showPriorAiThread, setShowPriorAiThread] = useState(false);
  const [handoffQueue, setHandoffQueue] = useState([]);
  const [aiAutoReplyState, setAiAutoReplyState] = useState(null);
  useEffect(() => {
    const intervalId = window.setInterval(() => setScheduleNow(new Date()), 15000);
    return () => window.clearInterval(intervalId);
  }, []);

  const handoffUserIds = useMemo(
    () => new Set((handoffQueue || []).map((item) => String(item.userId || '')).filter(Boolean)),
    [handoffQueue],
  );

  const [deletedGroupIds, setDeletedGroupIds] = useState(() => new Set());
  const dataContextConvs = useMemo(
    () => {
      const conversations = getConversations(currentUserId);
      if (!Array.isArray(conversations)) return [];
      return conversations.filter((conversation) => {
        if (!conversation?.isGroup) return true;
        const groupId = String(conversation.user?.groupId || conversation.groupId || conversation.id || '')
          .replace(/^group_/, '');
        return !deletedGroupIds.has(groupId);
      });
    },
    [getConversations, currentUserId, deletedGroupIds],
  );
  const [contacts, setContacts] = useState([]);
  const [contactsLoaded, setContactsLoaded] = useState(false);
  const [serverConversations, setServerConversations] = useState([]);
  const [threadReadOnlyMeta, setThreadReadOnlyMeta] = useState({ convId: '', readOnly: false, readOnlyReason: '' });
  const [seedContact, setSeedContact] = useState(null); // navigation intent - gated by resolveMessagingDeepLink
  const [hiddenList, setHiddenList] = useState([]);
  const [pinnedConversationIds, setPinnedConversationIds] = useState(() => new Set());
  const [pinningConversationId, setPinningConversationId] = useState(null);
  const [contactTab, setContactTab] = useState('all'); // 'all', 'student', 'teacher', 'admin', 'group'

  const serverConvById = useMemo(() => {
    const map = new Map();
    (serverConversations || []).forEach((c) => {
      if (c?.conversationId) map.set(String(c.conversationId), c);
    });
    return map;
  }, [serverConversations]);

  const serverConvByPeer = useMemo(() => {
    const map = new Map();
    (serverConversations || []).forEach((c) => {
      if (c?.otherUser?.id != null) map.set(String(c.otherUser.id), c);
    });
    return map;
  }, [serverConversations]);

  const activeServerConv = useMemo(() => {
    if (!activeConv || activeConv.isGroup) return null;
    const byId = activeConv.id ? serverConvById.get(String(activeConv.id)) : null;
    if (byId) return byId;
    const peerId = activeConv.user?.id != null ? String(activeConv.user.id) : '';
    return peerId ? (serverConvByPeer.get(peerId) || null) : null;
  }, [activeConv, serverConvById, serverConvByPeer]);

  const activePeerRoleNorm = String(activeConv?.user?.role || '').toLowerCase();
  const canCallActiveConversation = Boolean(
    activeConv
    && !activeConv.isGroup
    && !activeConv.isAiSupport
    && !activeConv.isAiHandoff
    && (
      ((currentUserRole === 'student' && activePeerRoleNorm === 'teacher')
        || (currentUserRole === 'teacher' && activePeerRoleNorm === 'student'))
      || (
        isSupportAgent
        && getMessagingRole({
          id: currentUserId,
          role: currentUserRole,
          adminRole: currentUser?.adminRole,
        }) === 'staff'
        && activePeerRoleNorm === 'student'
      )
    ),
  );
  const isTeacherStudentActivePair = Boolean(
    activeConv
    && !activeConv.isGroup
    && !activeConv.isAiSupport
    && !activeConv.isAiHandoff
    && ((currentUserRole === 'student' && activePeerRoleNorm === 'teacher')
      || (currentUserRole === 'teacher' && activePeerRoleNorm === 'student')),
  );
  const assignmentReadOnly = Boolean(
    activeConv
    && !activeConv.isGroup
    && !activeConv.isAiSupport
    && !activeConv.isAiHandoff
    && (
      (threadReadOnlyMeta.convId === String(activeConv.id || '') && threadReadOnlyMeta.readOnly)
      || activeServerConv?.readOnly
      || (isTeacherStudentActivePair
        && contactsLoaded
        && !contacts.some((c) => String(c.id) === String(activeConv.user?.id || '')))
    ),
  );
  const conversationReadOnly = Boolean(superAdminReadOnly || assignmentReadOnly);
  const conversationReadOnlyReason = superAdminReadOnly
    ? 'Chỉ Admin Super được gửi tin nhắn trong cuộc trò chuyện này.'
    : (
      (threadReadOnlyMeta.convId === String(activeConv?.id || '') ? threadReadOnlyMeta.readOnlyReason : '')
      || activeServerConv?.readOnlyReason
      || 'Phân công giảng dạy đã kết thúc — chỉ có thể xem lại lịch sử tin nhắn.'
    );

  const isUserOnline = useCallback((userId) => {
    if (!userId || !onlineUsers || !Array.isArray(onlineUsers)) return false;
    const targetStr = String(userId);
    return onlineUsers.some((u) => {
      const id = String(u?.userId || u?.id || '');
      return id && id === targetStr;
    });
  }, [onlineUsers]);

  const getUserStatusText = useCallback((userId, isOnline) => {
    if (isOnline) {
      return (
        <span className="text-emerald-600 font-bold flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Trực tuyến
        </span>
      );
    }
    if (!userId || !lastSeenUsers) return <span className="text-slate-400">Chưa có dữ liệu truy cập</span>;
    const lastSeenTime = lastSeenUsers[String(userId)];
    if (!lastSeenTime) return <span className="text-slate-400">Chưa có dữ liệu truy cập</span>;

    try {
      const lastSeenDate = new Date(lastSeenTime);
      if (Number.isNaN(lastSeenDate.getTime())) return <span className="text-slate-400">Chưa có dữ liệu truy cập</span>;
      const now = new Date();
      const dateLabel = lastSeenDate.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        ...(lastSeenDate.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
      });
      const timeLabel = lastSeenDate.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return (
        <span className="text-slate-500 font-medium">
          Truy cập lần cuối: {dateLabel}, {timeLabel}
        </span>
      );
    } catch {
      return <span className="text-slate-400">Chưa có dữ liệu truy cập</span>;
    }
  }, [lastSeenUsers]);

  const getPeerCompactStatus = useCallback((userId, isOnline) => {
    if (isOnline) return 'Trực tuyến';
    if (!userId || !lastSeenUsers) return '';
    const lastSeenTime = lastSeenUsers[String(userId)];
    if (!lastSeenTime) return '';
    try {
      const lastSeenDate = new Date(lastSeenTime);
      if (Number.isNaN(lastSeenDate.getTime())) return '';
      const timeLabel = lastSeenDate.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return formatCompactContactStatus(`Lần cuối: ${timeLabel}`);
    } catch {
      return '';
    }
  }, [lastSeenUsers]);

  useEffect(() => {
    let alive = true;
    messagesAPI.getContacts()
      .then((res) => {
        if (!alive) return;
        if (res?.success) setContacts(Array.isArray(res.data) ? res.data : []);
        else setContacts([]);
      })
      .catch(() => {
        if (alive) setContacts([]);
      })
      .finally(() => {
        if (alive) setContactsLoaded(true);
      });

    messagesAPI.getHiddenConversations()
      .then((hiddenRes) => {
        if (alive && hiddenRes?.success) setHiddenList(hiddenRes.data);
      })
      .catch(() => { });

    if (currentUserId && messagesAPI.getConversations) {
      messagesAPI.getConversations(currentUserId)
        .then((convsRes) => {
          if (alive && convsRes?.success && Array.isArray(convsRes.data)) {
            setServerConversations(convsRes.data);
          }
        })
        .catch(() => { });
    }
    return () => { alive = false; };
  }, [currentUserId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await messagesAPI.getPinnedConversations();
        if (!res?.success || !Array.isArray(res.data)) {
          throw new Error(res?.message || 'Không thể tải danh sách hội thoại đã ghim.');
        }
        if (!cancelled) setPinnedConversationIds(new Set(res.data.map(String)));
      } catch (error) {
        if (!cancelled) {
          toast.error(error?.message || 'Không thể tải danh sách hội thoại đã ghim.');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [currentUserId, toast]);

  // 📡 Re-fetch danh bạ khi server thông báo CONTACT_LIST_UPDATED (sau xếp lớp)
  const refreshContacts = useCallback(async () => {
    try {
      const [res, convsRes] = await Promise.all([
        messagesAPI.getContacts({ force: true }),
        currentUserId && messagesAPI.getConversations
          ? messagesAPI.getConversations(currentUserId).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (res?.success) setContacts(Array.isArray(res.data) ? res.data : []);
      else setContacts([]);
      if (convsRes?.success && Array.isArray(convsRes.data)) setServerConversations(convsRes.data);
    } catch {
      setContacts([]);
    } finally {
      setContactsLoaded(true);
    }
  }, [currentUserId]);

  useEffect(() => {
    const cid = activeConv?.id ? String(activeConv.id) : '';
    if (!cid || activeConv?.isGroup || activeConv?.isAiSupport || activeConv?.isAiHandoff) {
      setThreadReadOnlyMeta({ convId: cid, readOnly: false, readOnlyReason: '' });
      return undefined;
    }
    let alive = true;
    setThreadReadOnlyMeta({
      convId: cid,
      readOnly: Boolean(activeServerConv?.readOnly),
      readOnlyReason: String(activeServerConv?.readOnlyReason || ''),
    });
    if (messagesAPI.getConversation) {
      messagesAPI.getConversation(cid, { limit: 1 })
        .then((res) => {
          if (!alive || !res?.success) return;
          setThreadReadOnlyMeta({
            convId: cid,
            readOnly: Boolean(res.readOnly),
            readOnlyReason: String(res.readOnlyReason || ''),
          });
        })
        .catch(() => { });
    }
    return () => { alive = false; };
  }, [activeConv?.id, activeConv?.isGroup, activeConv?.isAiSupport, activeConv?.isAiHandoff, activeServerConv?.readOnly, activeServerConv?.readOnlyReason]);

  useEffect(() => {
    if (!conversationReadOnly) return;
    setReplyMessage(null);
    setPendingImage(null);
  }, [conversationReadOnly]);

  // Không tự động gọi purgeOrphans khi mở Hộp thư để bảo toàn tuyệt đối lịch sử tin nhắn cũ.

  useEffect(() => {
    if (!onContactListUpdated) return;
    const unsub = onContactListUpdated(() => {
      refreshContacts();
    });
    return unsub;
  }, [onContactListUpdated, refreshContacts]);

  // Đồng bộ danh sách liên hệ khi có thay đổi nhân sự/học viên (không gọi lại mỗi data:refresh)
  useEffect(() => {
    if (!socket) return;
    let t = null;
    const bump = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        t = null;
        refreshContacts();
      }, 1500);
    };
    ['student:new', 'student:assigned', 'teacher:new'].forEach((ev) => socket.on(ev, bump));
    return () => {
      if (t) clearTimeout(t);
      ['student:new', 'student:assigned', 'teacher:new'].forEach((ev) => socket.off(ev, bump));
    };
  }, [socket, refreshContacts]);

  const [messages, setMessages] = useState([]);
  const [callHistoryState, setCallHistoryState] = useState({ conversationId: '', calls: [] });
  const sendingRef = useRef(false);
  const [isSending, setIsSending] = useState(false);
  const [conversationDrafts, setConversationDrafts] = useState({});
  const activeDraftStorageKey = getConversationDraftStorageKey(currentUserId, activeConv?.id);
  const newMsg = activeDraftStorageKey
    ? (Object.prototype.hasOwnProperty.call(conversationDrafts, activeDraftStorageKey)
      ? conversationDrafts[activeDraftStorageKey]
      : readConversationDraft(activeDraftStorageKey))
    : '';
  const setNewMsg = (value) => {
    if (!activeDraftStorageKey) return;
    const nextDraft = typeof value === 'function' ? value(newMsg) : value;
    setConversationDrafts((current) => ({ ...current, [activeDraftStorageKey]: nextDraft }));
    try {
      if (nextDraft) window.sessionStorage.setItem(activeDraftStorageKey, nextDraft);
      else window.sessionStorage.removeItem(activeDraftStorageKey);
    } catch (error) {
      console.warn('Không thể lưu bản nháp tin nhắn:', error);
      toast.error('Không thể lưu bản nháp trên thiết bị này.');
    }
  };
  const clearConversationDraft = (key) => {
    if (!key) return;
    setConversationDrafts((current) => ({ ...current, [key]: '' }));
    try {
      window.sessionStorage.removeItem(key);
    } catch (error) {
      console.warn('Không thể xóa bản nháp tin nhắn đã gửi:', error);
      toast.error('Không thể xóa bản nháp đã gửi khỏi thiết bị này.');
    }
  };
  const restoreConversationDraftIfEmpty = (key, draftText) => {
    if (!key || !draftText) return;
    let restored = false;
    setConversationDrafts((current) => {
      if (String(current[key] || '').trim()) return current;
      restored = true;
      return { ...current, [key]: draftText };
    });
    if (restored) {
      try {
        if (!window.sessionStorage.getItem(key)) {
          window.sessionStorage.setItem(key, draftText);
        }
      } catch { /* ignore storage restore errors */ }
    }
  };
  const [replyMessage, setReplyMessage] = useState(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showPeerInfo, setShowPeerInfo] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [peerStudentDetail, setPeerStudentDetail] = useState(null);
  const [blockedUserIds, setBlockedUserIds] = useState([]);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportModalTarget, setReportModalTarget] = useState(null);
  const [reportReason, setReportReason] = useState('inappropriate');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!currentUserId) return undefined;
    messagesAPI.getBlockedUsers?.()
      .then((res) => {
        if (!active) return;
        const ids = Array.isArray(res?.blockedUserIds) ? res.blockedUserIds.map(String) : [];
        setBlockedUserIds(ids);
      })
      .catch(() => { });
    return () => { active = false; };
  }, [currentUserId]);

  useEffect(() => {
    setPeerStudentDetail(null);
  }, [activeConv?.user?.id, activeConv?.isGroup]);

  useEffect(() => {
    if ((!showPeerInfo && !showScheduleModal) || !activeConv?.user || activeConv.isGroup) return undefined;
    const targetPeerRole = String(activeConv.user.role || '').toLowerCase();
    if (targetPeerRole !== 'student') return undefined;
    const peerId = String(activeConv.user.id || activeConv.user._id || '');
    if (!peerId) return undefined;

    let cancelled = false;
    studentsAPI.getById(peerId)
      .then((res) => {
        if (!cancelled && res?.success && res?.data) {
          setPeerStudentDetail(mapStudent(res.data));
        }
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [showPeerInfo, showScheduleModal, activeConv]);
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageSearch, setMessageSearch] = useState('');
  const [touchActionsMessageId, setTouchActionsMessageId] = useState(null);
  const [pinnedMessageObj, setPinnedMessageObj] = useState(null);

  useEffect(() => {
    setShowPeerInfo(false);
    setShowGroupInfo(false);
    setShowMessageSearch(false);
    setMessageSearch('');
  }, [activeConv?.id]);

  // Đầu khung chat chỉ còn Meet và gọi; thông tin và tìm tin nhắn mở bằng tên hoặc ảnh đại diện.
  const openConversationInfo = () => {
    if (!activeConv) return;
    if (activeConv.isAiSupport) {
      setShowMessageSearch((open) => !open);
      return;
    }
    setShowMessageSearch(false);
    if (activeConv.isGroup) setShowGroupInfo((open) => !open);
    else setShowPeerInfo((open) => !open);
  };

  useEffect(() => {
    if (!showPeerInfo && !showMessageSearch) return undefined;
    const handleOutsidePopupClick = (event) => {
      if (event.target.closest?.('[data-chat-popup]')) return;
      setShowPeerInfo(false);
      setShowMessageSearch(false);
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setShowPeerInfo(false);
        setShowMessageSearch(false);
      }
    };
    document.addEventListener('mousedown', handleOutsidePopupClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsidePopupClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showPeerInfo, showMessageSearch]);

  useEffect(() => {
    const closeTouchActions = (event) => {
      if (event.target.closest?.('[data-message-actions-row]')) return;
      setTouchActionsMessageId(null);
    };
    document.addEventListener('pointerdown', closeTouchActions);
    return () => document.removeEventListener('pointerdown', closeTouchActions);
  }, []);

  const peerProfile = useMemo(() => {
    if (!activeConv?.user || activeConv.isGroup) return null;
    const peerId = String(activeConv.user.id || activeConv.user._id || '');
    const contactProfile = (contacts || []).find((person) => String(person.id || person._id || '') === peerId);
    const fetchedStudent = (peerStudentDetail && String(peerStudentDetail.id || peerStudentDetail._id || '') === peerId)
      ? peerStudentDetail
      : null;
    const localProfile = fetchedStudent || [students, teachers, staffs]
      .flatMap((list) => Array.isArray(list) ? list : [])
      .find((person) => String(person.id || person._id || '') === peerId);
    const merged = {
      ...activeConv.user,
      ...(contactProfile || {}),
      ...(localProfile || {}),
      // Giữ các trường liên lạc từ contactProfile nếu localProfile không có
      personalPhone: localProfile?.personalPhone || contactProfile?.personalPhone || localProfile?.phone || contactProfile?.phone,
      branchPhone: contactProfile?.branchPhone || localProfile?.branchPhone,
    };
    const mergedRole = String(merged.role || activeConv.user.role || '').toLowerCase();
    if (mergedRole === 'student') {
      const chatInfo = resolveStudentChatInfo(merged, {
        viewerRole: currentUserRole,
        viewerId: currentUserId,
      });
      merged.course = chatInfo.course;
      merged.remainingSessions = chatInfo.remainingSessions;
      merged.totalSessions = chatInfo.totalSessions ?? merged.totalSessions;
      merged.completedSessions = chatInfo.completedSessions ?? merged.completedSessions;
      if (chatInfo.hasActiveEnrollment) {
        merged.status = 'Đang học';
      }
      merged.adminNoteForDisplay = chatInfo.notes;
      merged.scopedEnrollments = chatInfo.scopedEnrollments;
    }
    return merged;
  }, [activeConv, contacts, students, teachers, staffs, peerStudentDetail, currentUserRole, currentUserId]);

  const peerRegisteredCourseNames = useMemo(() => {
    if (!peerProfile) return [];
    const names = (Array.isArray(peerProfile.scopedEnrollments) ? peerProfile.scopedEnrollments : [])
      .map((entry) => String(entry?.courseName || entry?.course || entry?.name || '').trim())
      .filter((name) => {
        const normalized = name.toLocaleLowerCase('vi');
        return Boolean(name)
          && normalized !== '(đã hủy)'
          && normalized !== 'chưa xếp lớp'
          && normalized !== 'tài khoản miễn phí'
          && !normalized.includes('miễn phí');
      });
    if (!names.length) {
      const rawNames = [
        ...(Array.isArray(peerProfile.enrollments) ? peerProfile.enrollments : []),
        ...(Array.isArray(peerProfile.courses) ? peerProfile.courses : []),
      ].map((entry) => String(entry?.courseName || entry?.course || entry?.name || '').trim());
      names.push(...rawNames);
    }
    if (!names.length) {
      const rootCourse = String(peerProfile.course || peerProfile.courseName || '').trim();
      const normalized = rootCourse.toLocaleLowerCase('vi');
      if (rootCourse
        && normalized !== '(đã hủy)'
        && normalized !== 'chưa xếp lớp'
        && normalized !== 'tài khoản miễn phí'
        && !normalized.includes('miễn phí')) {
        names.push(rootCourse);
      }
    }
    return [...new Set(names)];
  }, [peerProfile]);

  const peerRole = String(peerProfile?.role || activeConv?.user?.role || '').toLowerCase();
  const activePeerIdStr = String(activeConv?.user?.id || activeConv?.user?._id || '');
  const isPeerBlocked = Boolean(activePeerIdStr && blockedUserIds.includes(activePeerIdStr));
  const canBlockPeer = Boolean(
    activePeerIdStr
    && !activeConv?.isGroup
    && !activeConv?.isAiSupport
    && activePeerIdStr !== 'admin'
    && activePeerIdStr !== 'ai_support'
    && activePeerIdStr !== String(currentUserId || ''),
  );

  const handleToggleBlockPeer = async () => {
    if (!canBlockPeer || !activePeerIdStr || blockBusy) return;
    if (isPeerBlocked) {
      setBlockBusy(true);
      try {
        await messagesAPI.unblockUser(activePeerIdStr);
        setBlockedUserIds((prev) => prev.filter((id) => id !== activePeerIdStr));
        toast.success?.('Đã bỏ chặn người dùng.');
      } catch (err) {
        toast.error?.(err?.message || 'Không thể bỏ chặn người dùng lúc này.');
      } finally {
        setBlockBusy(false);
      }
      return;
    }
    setBlockConfirmOpen(true);
  };

  const handleConfirmBlockPeer = async () => {
    if (!canBlockPeer || !activePeerIdStr || blockBusy) return;
    setBlockBusy(true);
    try {
      await messagesAPI.blockUser(activePeerIdStr, peerRole);
      setBlockedUserIds((prev) => (prev.includes(activePeerIdStr) ? prev : [...prev, activePeerIdStr]));
      setBlockConfirmOpen(false);
      toast.success?.('Đã chặn người dùng này.');
    } catch (err) {
      toast.error?.(err?.message || 'Không thể chặn người dùng lúc này.');
    } finally {
      setBlockBusy(false);
    }
  };

  const handleSubmitReport = async (event) => {
    event?.preventDefault?.();
    if (!reportModalTarget || reportBusy) return;
    setReportBusy(true);
    try {
      await messagesAPI.reportViolation({
        conversationId: reportModalTarget.conversationId || '',
        reportedUserId: reportModalTarget.reportedUserId || '',
        reportedUserRole: reportModalTarget.reportedUserRole || '',
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportModalTarget(null);
      setReportDetails('');
      toast.success?.('Đã gửi báo cáo vi phạm. Quản trị viên sẽ xem xét xử lý.');
    } catch (err) {
      toast.error?.(err?.message || 'Không thể gửi báo cáo vi phạm lúc này.');
    } finally {
      setReportBusy(false);
    }
  };

  const canViewTeacherDetails = ['student', 'admin', 'staff'].includes(String(currentUserRole).toLowerCase());
  const viewerRole = String(currentUserRole || '').toLowerCase();
  const canShowClassroomButton = !activeConv?.isGroup
    && ((viewerRole === 'teacher' && peerRole === 'student')
      || (viewerRole === 'student' && peerRole === 'teacher'));
  const classroomJoin = useMemo(() => {
    if (!canShowClassroomButton || !activeConv?.user) return { url: '', scheduleId: '' };

    const peerId = entityId(activeConv.user);
    const isTeacher = viewerRole === 'teacher';
    const studentId = isTeacher ? peerId : String(currentUserId || '');
    const teacherId = isTeacher ? String(currentUserId || '') : peerId;
    const studentProfile = isTeacher
      ? peerProfile
      : (students || []).find((student) => entityId(student) === studentId) || currentUser;
    const enrollments = Array.isArray(studentProfile?.enrollments)
      ? studentProfile.enrollments
      : Array.isArray(studentProfile?.courses)
        ? studentProfile.courses
        : [];
    const matchingSchedules = (Array.isArray(schedules) ? schedules : [])
      .filter((schedule) => {
        const status = String(schedule?.status || '');
        if (status === 'cancelled' || status === 'no_show') return false;
        if (entityId(schedule.studentId) !== studentId || entityId(schedule.teacherId) !== teacherId) {
          return false;
        }
        if (isScheduleInTimeWindowNow(schedule, scheduleNow)) return true;
        if (status !== 'scheduled') return false;
        const kind = getScheduleDisplayKind(schedule, scheduleNow);
        return kind === 'upcoming' || kind === 'ongoing' || kind === 'awaiting_confirm';
      })
      .sort((a, b) => {
        const liveDifference = Number(isScheduleInTimeWindowNow(b, scheduleNow))
          - Number(isScheduleInTimeWindowNow(a, scheduleNow));
        if (liveDifference) return liveDifference;
        const dateDifference = normalizeScheduleDate(a.date).localeCompare(normalizeScheduleDate(b.date));
        return dateDifference || String(a.startTime || '').localeCompare(String(b.startTime || ''));
      });

    const schedule = matchingSchedules.find((item) => isScheduleInTimeWindowNow(item, scheduleNow))
      || matchingSchedules[0]
      || null;
    const scheduleCourse = String(schedule?.course || schedule?.courseName || '').trim().toLowerCase();
    const scheduleEnrollmentId = entityId(schedule?.enrollmentId);
    const nonCancelledEnrollments = enrollments.filter(
      (e) => !['cancelled', 'refunded'].includes(String(e?.status || '').toLowerCase()),
    );
    const matchedEnrollment = (scheduleEnrollmentId && enrollments.find((e) => (
      entityId(e) === scheduleEnrollmentId || String(e?.enrollmentId || '').trim() === scheduleEnrollmentId
    )))
      || (scheduleCourse && nonCancelledEnrollments.find((e) => (
        entityId(e?.teacherId) === teacherId
        && String(e?.courseName || e?.name || '').trim().toLowerCase() === scheduleCourse
      )))
      || (scheduleCourse && nonCancelledEnrollments.find((e) => (
        String(e?.courseName || e?.name || '').trim().toLowerCase() === scheduleCourse
      )))
      || (!scheduleCourse && nonCancelledEnrollments.find((e) => entityId(e?.teacherId) === teacherId))
      || null;
    const matchedIsCancelled = matchedEnrollment
      && ['cancelled', 'refunded'].includes(String(matchedEnrollment?.status || '').toLowerCase());
    const allowRootFallback = enrollments.length === 0
      ? (!entityId(studentProfile?.teacherId) || entityId(studentProfile?.teacherId) === teacherId)
      : (matchedEnrollment && !matchedIsCancelled && (Boolean(matchedEnrollment?.isPrimary) || enrollments.length === 1));
    const resolvedFallbackLink = (matchedEnrollment && !matchedIsCancelled ? String(matchedEnrollment?.linkHoc || '').trim() : '')
      || (allowRootFallback
        ? String(
          studentProfile?.joinClassUrl
          || studentProfile?.linkHoc
          || studentProfile?.online_meeting_url
          || '',
        ).trim()
        : '');
    return {
      url: normalizeClassroomUrl(
        schedule?.linkHoc
        || schedule?.meetingUrl
        || resolvedFallbackLink
        || '',
      ),
      scheduleId: String(schedule?._id || schedule?.id || ''),
    };
  }, [
    canShowClassroomButton,
    activeConv,
    viewerRole,
    currentUserId,
    schedules,
    scheduleNow,
    peerProfile,
    students,
    currentUser,
  ]);
  const isClassTime = canShowClassroomButton && (Array.isArray(schedules) ? schedules : []).some((schedule) => (
    entityId(schedule.studentId) === (viewerRole === 'teacher' ? entityId(activeConv?.user) : String(currentUserId || ''))
    && entityId(schedule.teacherId) === (viewerRole === 'teacher' ? String(currentUserId || '') : entityId(activeConv?.user))
    && isScheduleInTimeWindowNow(schedule, scheduleNow)
  ));
  const pendingAttendanceSchedule = viewerRole === 'student' && peerRole === 'teacher'
    ? (Array.isArray(schedules) ? schedules : [])
      .filter((schedule) => (
        String(schedule?.status || '') === 'scheduled'
        && ['pending', 'confirm_expired'].includes(String(schedule?.studentConfirmStatus || '').toLowerCase())
        && entityId(schedule.studentId) === String(currentUserId || '')
        && entityId(schedule.teacherId) === entityId(activeConv?.user)
      ))
      .sort((a, b) => normalizeScheduleDate(a.date).localeCompare(normalizeScheduleDate(b.date))
        || String(a.startTime || '').localeCompare(String(b.startTime || '')))[0] || null
    : null;
  const shouldMaskPeerPhone = (['student', 'teacher'].includes(viewerRole) && ['admin', 'staff'].includes(peerRole))
    || (viewerRole === 'teacher' && peerRole === 'student')
    || (viewerRole === 'student' && peerRole === 'teacher');
  const isBranchPhone = ['admin', 'staff'].includes(peerRole) && Boolean(peerProfile?.branchPhone);
  const phoneForDisplay = ['admin', 'staff'].includes(peerRole)
    ? peerProfile?.branchPhone
    : peerProfile?.personalPhone || peerProfile?.phone;
  const displayPeerPhone = phoneForDisplay
    ? (shouldMaskPeerPhone && !isBranchPhone ? maskPhoneLastFour(phoneForDisplay) : phoneForDisplay)
    : 'Chưa cập nhật';

  const teacherExperience = useMemo(() => {
    if (!peerProfile) return '';
    if (peerProfile.experience || peerProfile.experienceYears) {
      return peerProfile.experience || `${peerProfile.experienceYears} năm`;
    }
    if (!peerProfile.startDate) return '';
    const years = Math.max(0, Math.floor((Date.now() - new Date(peerProfile.startDate).getTime()) / (365.25 * 86400000)));
    return years ? `${years} năm` : 'Dưới 1 năm';
  }, [peerProfile]);

  const teacherVoiceLabel = {
    bac: 'Miền Bắc',
    trung: 'Miền Trung',
    nam: 'Miền Nam',
    tay: 'Miền Tây',
  }[peerProfile?.voiceRegion] || peerProfile?.voiceRegion || '';

  const teacherAverageRating = Number(peerProfile?.averageRating);
  const teacherRatingCount = Number(peerProfile?.ratingCount ?? peerProfile?.totalRatings ?? 0);
  const teacherRatingLabel = Number.isFinite(teacherAverageRating) && (teacherRatingCount > 0 || teacherAverageRating > 0)
    ? `${teacherAverageRating.toFixed(1)} / 5 sao`
    : 'Chưa có đánh giá';


  // Đóng hội thoại chỉ khi peer chắc chắn ghost (không dùng students/teachers/staffs local -
  // Admin/Staff thường students=[], GV chỉ có teachers=[self] → trước đây kill nhầm mọi chat).
  useEffect(() => {
    if (!activeConv || activeConv.isGroup || activeConv.isAiHandoff || activeConv.isAiSupport) return;
    if (!contactsLoaded) return;
    const peerId = activeConv.user?.id;
    if (!peerId || isSpecialMessagingPeerId(peerId)) return;

    const peerAdminRole = String(activeConv.user?.adminRole || activeConv.user?.productRole || '').toUpperCase();
    const forbiddenSuperStaff = (isSuperAdmin && peerAdminRole === 'STAFF')
      || (isStaffAccount && (String(peerId) === 'admin' || peerAdminRole === 'SUPER_ADMIN'));
    const alive = !forbiddenSuperStaff && (
      serverConvByPeer.has(String(peerId))
      || isAliveMessagingPeer(peerId, {
        contacts,
        students,
        teachers,
        staffs,
      })
    );
    if (alive) return;

    setActiveConv(null);
    setMessages([]);
  }, [activeConv, contactsLoaded, contacts, students, teachers, staffs, serverConvByPeer, isSuperAdmin, isStaffAccount]);
  const [pendingImage, setPendingImage] = useState(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const attachMenuRef = useRef(null);
  useEffect(() => {
    if (!attachMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (!attachMenuRef.current?.contains(e.target)) setAttachMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [attachMenuOpen]);
  // Ghim chỉ lấy từ tin của hội thoại đang mở - tránh dính ghim sang người khác khi đổi chat.
  useEffect(() => {
    const convId = activeConv?.id ? String(activeConv.id) : '';
    if (!convId) {
      setPinnedMessageObj(null);
      return;
    }
    const localPinned = messages.find((m) => m.isPinned);
    setPinnedMessageObj(localPinned || null);
  }, [activeConv?.id, messages]);

  const resolveGroupSendFlags = (conv) => {
    const convId = String(conv?.id || '');
    const isGroup = Boolean(
      conv?.isGroup
      || convId.startsWith('group_')
      || String(conv?.user?.role || '').toLowerCase() === 'group'
    );
    const groupId = isGroup
      ? String(conv?.user?.id || conv?.groupId || (convId.startsWith('group_') ? convId.slice(6) : '') || '')
      : null;
    return { isGroup, groupId: groupId || null };
  };

  const handlePinMessage = async (msgId) => {
    if (!activeConv || conversationReadOnly) return;
    try {
      const isCurrentlyPinned = activeConv?.metadata?.pinnedMessageId === String(msgId)
        || messages.some((m) => m.isPinned && String(m.id || m._id) === String(msgId));
      const targetMsg = messages.find((m) => String(m.id) === String(msgId));
      const isSchedulePin = Boolean(resolveScheduleMessagePayload(targetMsg));
      const res = await messagesAPI.pinMessage(activeConv.id, msgId);
      if (res?.success) {
        toast.success(res.message || 'Đã cập nhật ghim');
        const nextPinnedId = res.pinnedMessageId || null;
        setActiveConv(prev => ({
          ...prev,
          metadata: {
            ...prev.metadata,
            pinnedMessageId: nextPinnedId
          }
        }));
        setMessages((prev) => prev.map((m) => ({
          ...m,
          isPinned: nextPinnedId ? String(m.id || m._id) === String(nextPinnedId) : false,
        })));
        if (activeConv && activeConv.user && activeConv.user.id) {
          const { isGroup: sendIsGroup, groupId: sendGroupId } = resolveGroupSendFlags(activeConv);
          const pinLabel = isSchedulePin ? 'lịch học' : 'một tin nhắn';
          const properMsg = {
            conversationId: activeConv.id,
            senderId: currentUserId,
            senderName: currentUserName,
            senderRole: currentUserRole,
            receiverId: activeConv.user.id,
            receiverName: activeConv.user.name,
            receiverRole: sendIsGroup ? 'group' : activeConv.user.role,
            content: !isCurrentlyPinned
              ? `${currentUserName || 'Người dùng'} đã ghim ${pinLabel}.`
              : `${currentUserName || 'Người dùng'} đã bỏ ghim ${pinLabel}.`,
            messageType: 'system',
            isGroup: sendIsGroup,
            groupId: sendGroupId,
          };

          await ctxSendMessage(properMsg);
        }
      } else {
        toast.error(res?.message || 'Lỗi khi ghim tin nhắn');
      }
    } catch {
      toast.error('Lỗi khi ghim tin nhắn');
    }
  };

  const startReply = (msg) => {
    if (!msg || msg.isRecalled || conversationReadOnly) return;
    const sticker = getChatStickerFromMessage(msg);
    setReplyMessage({
      id: String(msg.id || msg._id || ''),
      senderName: msg.senderName || 'Người dùng',
      content: sticker ? `[Sticker: ${sticker.name}]` : String(msg.content || '').slice(0, 500),
      messageType: msg.messageType || 'text',
    });
    setShowMessageOptions(null);
    window.setTimeout(() => inputRef.current?.focus(), 50);
  };

  const scrollToMessage = (msgId) => {
    if (!msgId) return;
    document.getElementById(`msg-${msgId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const conversations = useMemo(() => {
    const entries = [];

    // Dedupe contacts từ API (tránh duplicate key + không lọc bỏ High Admin)
    const seenContacts = new Set();
    const uniqueContacts = (contacts || []).filter((c) => {
      if (!c?.id) return false;
      const idStr = String(c.id);
      if (seenContacts.has(idStr)) return false;
      seenContacts.add(idStr);
      return true;
    });

    const activityById = new Map();
    const activityByPeer = new Map();
    (dataContextConvs || []).forEach((dc) => {
      if (!dc?.id || isAiSupportConversationId(dc.id)) return;
      const id = String(dc.id);
      activityById.set(id, dc);
      if (!dc.isGroup && dc.user?.id != null) {
        activityByPeer.set(String(dc.user.id), dc);
      }
    });

    const hiddenSet = new Set((hiddenList || []).map(String));
    const seenConvIds = new Set();
    const contactById = new Map(uniqueContacts.map((c) => [String(c.id), c]));
    const contactIdSet = new Set(contactById.keys());
    // SUPER: chỉ peers trong GET /contacts (HIGH_ADMIN) - không leak STAFF hay students/teachers local.
    // STAFF: ẩn SUPER_ADMIN 2 chiều.
    const isListedPeer = (peerId, peerMeta = null) => {
      const id = String(peerId || '');
      if (!id) return false;
      const metaAdminRole = String(peerMeta?.adminRole || peerMeta?.productRole || '').toUpperCase();
      if (isStaffAccount && (id === 'admin' || metaAdminRole === 'SUPER_ADMIN')) return false;
      if (isSuperAdmin && metaAdminRole === 'STAFF') return false;
      if (isSpecialMessagingPeerId(id) && !isSuperAdmin && !isStaffAccount) return true;
      if (!contactsLoaded) return true;
      if (isSuperAdmin) return contactIdSet.has(id);
      return contactIdSet.has(id)
        || serverConvByPeer.has(id)
        || isAliveMessagingPeer(id, { contacts, students, teachers, staffs });
    };
    const pushEntry = (entry) => {
      const id = String(entry?.id || '');
      if (!id || seenConvIds.has(id)) return false;
      if (!entry?.isGroup && entry?.user?.id && !isListedPeer(entry.user.id, entry.user)) return false;
      seenConvIds.add(id);
      entries.push(entry);
      return true;
    };

    uniqueContacts.forEach((c) => {
      if (String(c.id) === String(currentUserId) || String(c.id) === 'ai_support') return;
      if (isHighAdmin && (c.productRole === 'STUDENT' || normalizeRole(c.role) === 'student')) return;
      if (isSupportAgent && handoffUserIds.has(String(c.id))) return;
      // Transport role for conversation IDs; product/adminRole for tab presentation (Phase 6).
      const role = c.transportRole || getMessagingRole({
        id: c.id,
        role: c.role,
        adminRole: c.adminRole,
      });
      const myRole = getMessagingRole({
        id: currentUserId,
        role: currentUserRole,
      }) || normalizeRole(currentUserRole);
      const builtId = String(buildConversationId(myRole, currentUserId, role, c.id));

      // Prefer exact conversationId; fallback peer id (role mismatch must not hide contact)
      const existingConv = activityById.get(builtId)
        || activityByPeer.get(String(c.id))
        || ((c.id === 'admin' || c.adminRole === 'SUPER_ADMIN') ? activityByPeer.get('admin') : null);
      const canonicalId = existingConv?.id && !isAiSupportConversationId(existingConv.id)
        ? String(existingConv.id)
        : builtId;
      if (isAiSupportConversationId(canonicalId)) return;
      if (seenConvIds.has(canonicalId)) return;

      pushEntry({
        id: canonicalId,
        isGroup: false,
        isHidden: hiddenSet.has(canonicalId),
        user: {
          id: c.id,
          name: c.name,
          role,
          adminRole: c.adminRole || existingConv?.user?.adminRole || null,
          productRole: c.productRole || null,
          avatar: c.avatar || existingConv?.user?.avatar,
          gender: c.gender,
          phone: c.phone || '',
          personalPhone: c.personalPhone || '',
          branchPhone: c.branchPhone || '',
          branchName: c.branchName || '',
          branchCode: c.branchCode || '',
          address: c.address || '',
          online: isUserOnline(c.id),
        },
        lastMessage: existingConv?.lastMessage || 'Bắt đầu cuộc trò chuyện',
        lastTime: toValidActivityDate(existingConv?.lastTime),
        unread: existingConv?.unread || 0,
      });
    });

    // Phase 7: deep-link seed if peer is in contacts/activity, or trusted teacher→HV nav.
    // Server still authorizes sends; this only seeds Inbox UX.
    if (seedContact?.id && String(seedContact.id) !== String(currentUserId)) {
      const activityPeerIds = existingPeerIdsFromConversations(dataContextConvs);
      const gate = resolveMessagingDeepLink({
        peerId: seedContact.id,
        contacts: uniqueContacts,
        existingPeerIds: activityPeerIds,
      });
      if (gate.allowed || seedContact.trusted) {
        const seedRole = normalizeRole(seedContact.role);
        if (isHighAdmin && seedRole === 'student' && seedContact.adminRole !== 'STAFF' && seedContact.adminRole !== 'SUPPORT') {
          /* High Admin không mở thread học viên */
        } else {
          const role = getMessagingRole({
            id: seedContact.id,
            role: seedContact.role,
            adminRole: seedContact.adminRole,
          }) || normalizeRole(seedContact.role);
          const myRole = getMessagingRole({
            id: currentUserId,
            role: currentUserRole,
            adminRole: currentUser?.adminRole,
          }) || normalizeRole(currentUserRole);
          const builtId = String(buildConversationId(myRole, currentUserId, role, seedContact.id));
          const existingConv = activityById.get(builtId) || activityByPeer.get(String(seedContact.id));
          const canonicalId = existingConv?.id && !isAiSupportConversationId(existingConv.id)
            ? String(existingConv.id)
            : builtId;
          if (
            isAiSupportConversationId(canonicalId)
            || (isSupportAgent && handoffUserIds.has(String(seedContact.id)))
            || seenConvIds.has(canonicalId)
          ) {
            /* skip AI handoff / queue peers */
          } else {
            // Prefer contact row metadata when peer is discoverable
            const fromContact = contactById.get(String(seedContact.id));
            pushEntry({
              id: canonicalId,
              isGroup: false,
              isHidden: false,
              user: {
                id: seedContact.id,
                name: fromContact?.name || seedContact.name,
                role: fromContact?.transportRole || role,
                adminRole: fromContact?.adminRole || seedContact.adminRole || null,
                productRole: fromContact?.productRole || null,
                avatar: fromContact?.avatar || seedContact.avatar,
                gender: fromContact?.gender || seedContact.gender,
                phone: fromContact?.phone || seedContact.phone || '',
                online: isUserOnline(seedContact.id),
              },
              lastMessage: existingConv?.lastMessage || 'Bắt đầu cuộc trò chuyện',
              lastTime: toValidActivityDate(existingConv?.lastTime)
                || (gate.mode === 'AUTHORIZED_CONTACT' || seedContact.trusted ? null : new Date()),
              unread: existingConv?.unread || 0,
            });
          }
        }
      }
    }

    // Phase 6: include message-activity DMs from dataContext (not discovery seeds).
    // Discovery contacts come only from GET /api/messages/contacts above.
    (dataContextConvs || []).forEach((dc) => {
      if (!dc?.id) return;
      const id = String(dc.id);
      if (isAiSupportConversationId(id) || seenConvIds.has(id)) return;
      const peerRole = normalizeRole(dc.user?.role);
      if (isHighAdmin && peerRole === 'student' && dc.user?.adminRole !== 'STAFF' && dc.user?.adminRole !== 'SUPPORT') return;
      const peerId = dc.user?.id != null ? String(dc.user.id) : '';
      if (!dc.isGroup && peerId && !isListedPeer(peerId, dc.user)) return;
      if (isSupportAgent && peerId && handoffUserIds.has(peerId)) return;
      const fromContact = peerId
        ? contactById.get(peerId)
        : null;
      const fromServerConv = !dc.isGroup && peerId ? serverConvByPeer.get(peerId) : null;
      pushEntry({
        ...dc,
        id,
        isHidden: hiddenSet.has(id),
        ...(fromServerConv?.readOnly ? { readOnly: true, readOnlyReason: fromServerConv.readOnlyReason || '' } : {}),
        user: {
          ...(dc.user || {}),
          adminRole: fromContact?.adminRole || fromServerConv?.otherUser?.adminRole || dc.user?.adminRole || null,
          productRole: fromContact?.productRole || dc.user?.productRole || null,
          gender: fromContact?.gender || dc.user?.gender,
          avatar: fromContact?.avatar || fromServerConv?.otherUser?.avatar || dc.user?.avatar,
          online: isUserOnline(dc.user?.id),
        },
      });
    });

    // Canonical id merge + newest lastTime first (immutable)
    const merged = mergeDirectConversationsByPeer(mergeConversationsById(entries));
    if (!callSummaries) return merged;
    return merged.map((entry) => {
      if (entry.isGroup || isAiSupportConversationId(entry.id)) return entry;
      const summary = callSummaries.byConversation?.get(String(entry.id))
        || (entry.user?.id != null ? callSummaries.byPeer?.get(String(entry.user.id)) : null);
      return summary ? mergeCallSummaryIntoConversation(entry, summary) : entry;
    });
  }, [contacts, contactsLoaded, dataContextConvs, hiddenList, currentUserRole, currentUserId, onlineUsers, seedContact, isHighAdmin, isSuperAdmin, isStaffAccount, isSupportAgent, handoffUserIds, serverConvByPeer, students, teachers, staffs, callSummaries]);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [visibleConvCount, setVisibleConvCount] = useState(60);
  useEffect(() => {
    setVisibleConvCount(60);
  }, [contactTab, inboxCourseFilter, search]);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const stickerSendingRef = useRef(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [createGroupType, setCreateGroupType] = useState('general'); // 'general' | 'dewskill_class'
  const [selectedDewClassId, setSelectedDewClassId] = useState('');
  const [dewGroupOptions, setDewGroupOptions] = useState({ classes: [], students: [], teachers: [] });
  const [dewGroupOptionsLoading, setDewGroupOptionsLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [groupToDelete, setGroupToDelete] = useState(null);
  const [groupToLeave, setGroupToLeave] = useState(null);

  useEffect(() => {
    if ((!showCreateGroup && !showAddMemberModal) || currentUserRole === 'student') return;
    let alive = true;
    setDewGroupOptionsLoading(true);
    messagesAPI.getGiaSuTinHoc24hClassGroupOptions()
      .then((res) => {
        if (!alive || !res?.success || !res?.data) return;
        setDewGroupOptions({
          classes: Array.isArray(res.data.classes) ? res.data.classes : [],
          students: Array.isArray(res.data.students) ? res.data.students : [],
          teachers: Array.isArray(res.data.teachers) ? res.data.teachers : [],
        });
      })
      .catch(() => { })
      .finally(() => {
        if (alive) setDewGroupOptionsLoading(false);
      });
    return () => { alive = false; };
  }, [showCreateGroup, showAddMemberModal, currentUserRole]);

  const groupCandidatePool = useMemo(() => {
    const map = new Map();
    const pushUser = (u) => {
      if (!u?.id) return;
      const id = String(u.id);
      if (id === String(currentUserId) || id === 'admin' || id === 'ai_support') return;
      const existing = map.get(id);
      if (existing) {
        map.set(id, {
          ...existing,
          ...u,
          id,
          accountType: u.accountType || existing.accountType || null,
          classIds: Array.isArray(u.classIds) && u.classIds.length ? u.classIds : (existing.classIds || []),
        });
      } else {
        map.set(id, { ...u, id, classIds: Array.isArray(u.classIds) ? u.classIds : [] });
      }
    };
    (contacts || []).forEach(pushUser);
    (dewGroupOptions.teachers || []).forEach(pushUser);
    (dewGroupOptions.students || []).forEach(pushUser);
    if (isSuperAdmin || isHighAdmin) {
      (teachers || []).forEach((t) => pushUser({
        id: String(t._id || t.id || ''),
        name: t.name || 'Giảng viên',
        role: t.role || 'teacher',
        adminRole: t.adminRole || null,
        phone: t.phone || '',
        avatar: t.avatar || '',
      }));
      (staffs || []).forEach((st) => pushUser({
        id: String(st._id || st.id || ''),
        name: st.name || 'Nhân viên',
        role: st.role || 'staff',
        adminRole: st.adminRole || 'STAFF',
        phone: st.phone || '',
        avatar: st.avatar || '',
      }));
      (students || []).forEach((s) => pushUser({
        id: String(s._id || s.id || ''),
        name: s.name || 'Học viên',
        role: 'student',
        accountType: s.accountType || (s.freePortal ? 'dewskill' : 'center'),
        phone: s.phone || '',
        avatar: s.avatar || '',
      }));
    }
    return Array.from(map.values());
  }, [contacts, dewGroupOptions.students, dewGroupOptions.teachers, teachers, staffs, students, currentUserId, isSuperAdmin, isHighAdmin]);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  // Trạng thái recall đang xử lý
  const [recallingId, setRecallingId] = useState(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingActiveRef = useRef(false);

  // Broadcast states
  const [broadcastConfig, setBroadcastConfig] = useState(null); // { targetRole: 'student', label: 'Học viên' }
  const [broadcastContent, setBroadcastContent] = useState('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [imagePreview, setImagePreview] = useState(null);
  const [schedulePreview, setSchedulePreview] = useState(null);

  useEffect(() => {
    if (!imagePreview) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setImagePreview(null);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [imagePreview]);

  const openImagePreview = useCallback((msg) => {
    if (!msg?.fileUrl) return;
    setImagePreview({
      src: resolveMediaUrl(msg.fileUrl),
      fileUrl: msg.fileUrl,
      fileName: msg.fileName || 'image',
    });
  }, []);

  // ─── Join groups ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (activeConv && activeConv.isGroup) {
      const gid = activeConv.user?.id || activeConv.groupId || (activeConv.id?.startsWith('group_') ? activeConv.id.slice(6) : null);
      if (gid) joinGroupChat(gid);
    }
  }, [activeConv, joinGroupChat]);

  useEffect(() => {
    if (groups && groups.length > 0) {
      groups.forEach(g => {
        const gid = g._id || g.id;
        if (gid) joinGroupChat(gid);
      });
    }
  }, [groups, joinGroupChat]);

  // ─── Sync messages khi mount ─────────────────────────────────────────────────
  useEffect(() => {
    if (currentUserId && syncMessages) {
      syncMessages(currentUserId);
    }
  }, [currentUserId, syncMessages]);

  // Reconnect resync: rejoin active group rooms and catch up missed messages/contacts
  const wasConnectedRef = useRef(isConnected);
  useEffect(() => {
    const prev = wasConnectedRef.current;
    wasConnectedRef.current = isConnected;
    if (!isConnected || prev) return;
    if (activeConv?.isGroup) {
      const gid = activeConv.user?.id || activeConv.groupId || (activeConv.id?.startsWith('group_') ? activeConv.id.slice(6) : null);
      if (gid) joinGroupChat(gid);
    }
    if (Array.isArray(groups)) {
      groups.forEach((g) => {
        const gid = g._id || g.id;
        if (gid) joinGroupChat(gid);
      });
    }
    if (currentUserId && syncMessages) syncMessages(currentUserId);
    refreshContacts();
  }, [isConnected, activeConv, groups, joinGroupChat, currentUserId, syncMessages, refreshContacts]);

  const activeGroupObj = useMemo(() => {
    if (!activeConv?.isGroup) return null;
    const gid = String(activeConv.user?.id || activeConv.groupId || String(activeConv.id || '').replace(/^group_/, ''));
    return (groups || []).find((g) => String(g._id || g.id) === gid) || null;
  }, [activeConv, groups]);

  // ─── Helper tra cứu tên người gửi - resolve by senderId, never role==="admin" alone ──
  const resolveSenderName = useCallback((msg) => {
    if (!msg) return 'Người dùng';
    if (String(msg.senderId) === String(currentUserId)) return currentUserName || 'Người dùng';
    if (msg.sender?.displayName) return msg.sender.displayName;
    const groupParticipant = (activeGroupObj?.participants || activeConv?.participants || [])
      .find((p) => String(p?.userId || '') === String(msg.senderId || ''));
    if (groupParticipant?.name) return groupParticipant.name;
    const actor = resolveMessagingActor(
      {
        id: msg.senderId,
        role: msg.senderRole,
        name: msg.senderName,
        avatar: msg.senderAvatar || msg.sender?.avatar,
        adminRole: msg.sender?.adminRole,
      },
      { teachers: teachers || [], students: students || [], staffs: staffs || [] },
    );
    return actor.displayName || 'Người dùng';
  }, [currentUserId, currentUserName, activeGroupObj, activeConv, teachers, students, staffs]);

  const resolveSenderMeta = useCallback((msg) => {
    if (!msg) {
      return { displayName: 'Người dùng', displayRole: DISPLAY_ROLE.UNKNOWN, avatar: '', role: 'unknown', adminRole: null };
    }
    if (String(msg.senderId || '') === AI_SUPPORT_PEER.id) {
      return {
        displayName: 'AI Tin Học',
        displayRole: DISPLAY_ROLE.UNKNOWN,
        avatar: '',
        role: 'system',
        adminRole: null,
      };
    }
    const groupParticipant = (activeGroupObj?.participants || activeConv?.participants || [])
      .find((p) => String(p?.userId || '') === String(msg.senderId || ''));
    if (msg.sender?.displayName && msg.sender?.id) {
      return {
        displayName: msg.sender.displayName,
        displayRole: msg.sender.displayRole || DISPLAY_ROLE.UNKNOWN,
        avatar: msg.sender.avatar || msg.senderAvatar || groupParticipant?.avatar || '',
        role: msg.sender.role || msg.senderRole,
        adminRole: msg.sender.adminRole || groupParticipant?.adminRole || null,
      };
    }
    return resolveMessagingActor(
      {
        id: msg.senderId,
        role: msg.senderRole || groupParticipant?.role,
        name: groupParticipant?.name || msg.senderName,
        avatar: msg.senderAvatar || groupParticipant?.avatar,
        adminRole: msg.sender?.adminRole || groupParticipant?.adminRole,
      },
      { teachers: teachers || [], students: students || [], staffs: staffs || [] },
    );
  }, [isDewInbox, activeGroupObj, activeConv, teachers, students, staffs]);

  const resolveMessageAvatar = useCallback((msg) => {
    const senderId = String(msg?.senderId || '');
    const peerId = String(activeConv?.user?.id || activeConv?.user?._id || '');
    const liveMsgAvatar = msg?.sender?.avatar || msg?.senderAvatar || '';
    if (!activeConv?.isGroup && senderId === peerId) {
      return {
        ...activeConv.user,
        avatar: isRealAvatar(liveMsgAvatar) ? liveMsgAvatar : (activeConv.user?.avatar || ''),
      };
    }
    const groupParticipant = (activeGroupObj?.participants || activeConv?.participants || [])
      .find((p) => String(p?.userId || '') === senderId);
    const senderProfile = [contacts, students, teachers, staffs]
      .flatMap((list) => Array.isArray(list) ? list : [])
      .find((person) => String(person.id || person._id || '') === senderId);
    const bestAvatar = [
      liveMsgAvatar,
      groupParticipant?.avatar,
      senderProfile?.avatar,
      senderProfile?.avatarUrl,
    ].find((candidate) => isRealAvatar(candidate)) || '';
    return {
      ...(senderProfile || {}),
      ...(msg?.sender || {}),
      id: senderId,
      name: msg?.sender?.displayName || groupParticipant?.name || senderProfile?.name || msg?.senderName,
      role: msg?.sender?.role || groupParticipant?.role || senderProfile?.role || msg?.senderRole,
      adminRole: msg?.sender?.adminRole || groupParticipant?.adminRole || senderProfile?.adminRole || msg?.senderAdminRole,
      avatar: bestAvatar,
    };
  }, [activeConv, activeGroupObj, contacts, students, teachers, staffs]);

  // ─── Load messages khi chọn conversation (tránh loop: không phụ thuộc identity ctxGetMessages) ──
  const activeConvId = activeConv?.id ? String(activeConv.id) : '';
  const callHistory = useMemo(
    () => callHistoryState.conversationId === activeConvId ? callHistoryState.calls : [],
    [activeConvId, callHistoryState],
  );
  const shouldLoadCallHistory = Boolean(
    activeConvId
    && !activeConv?.isGroup
    && !activeConv?.isAiHandoff
    && !activeConv?.isAiSupport
    && !isFreePortalLocked(currentUser)
    && ['student', 'teacher', 'staff', 'support'].includes(getMessagingRole({
      id: currentUserId,
      role: currentUserRole,
      adminRole: currentUser?.adminRole,
    })),
  );

  useEffect(() => {
    let active = true;
    if (!shouldLoadCallHistory) return undefined;

    const loadCallHistory = async () => {
      try {
        const calls = await callHistoryAPI.getForConversation(activeConvId);
        if (active) setCallHistoryState({ conversationId: activeConvId, calls });
      } catch (error) {
        if (active) {
          toast.error(error?.message || 'Không thể tải lịch sử cuộc gọi.');
        }
      }
    };
    const onCallHistoryChanged = (event) => {
      if (!event?.conversationId || String(event.conversationId) === activeConvId) {
        if (event?.callId && event?.status) {
          setCallHistoryState((prev) => (
            prev.conversationId === activeConvId
              ? { ...prev, calls: patchCallHistoryList(prev.calls, event) }
              : prev
          ));
        }
        void loadCallHistory();
      }
    };
    const callHistoryEvents = [
      'call:incoming',
      'call:checking',
      'call:ringing',
      'call:accepted',
      'call:rejected',
      'call:ended',
      'call:timeout',
      'call:error',
      'call:history-updated',
    ];

    void loadCallHistory();
    callHistoryEvents.forEach((eventName) => socket?.on(eventName, onCallHistoryChanged));
    return () => {
      active = false;
      callHistoryEvents.forEach((eventName) => socket?.off(eventName, onCallHistoryChanged));
    };
  }, [activeConvId, shouldLoadCallHistory, socket, toast]);

  const activeConvMsgKey = useMemo(() => {
    if (!activeConvId || !Array.isArray(contextMessages)) return '';
    const gid = activeConvId.startsWith('group_') ? activeConvId.slice(6) : '';
    return contextMessages
      .filter((m) => m && (
        String(m.convId || '') === activeConvId
        || String(m.conversationId || '') === activeConvId
        || (m.isGroup && m.groupId && `group_${m.groupId}` === activeConvId)
        || (gid && String(m.groupId || '') === gid)
      ))
      .map((m) => `${m.id}:${m.read ? 1 : 0}:${m.isRecalled ? 1 : 0}:${m.isPinned ? 1 : 0}:${m.failed ? 1 : 0}:${(m.reactions || []).map((r) => `${r.userId}:${r.type}`).join(',')}`)
      .join('|');
  }, [contextMessages, activeConvId]);

  const mapContextMsg = useCallback((m) => {
    const meta = resolveSenderMeta(m);
    return {
      id: m.id,
      senderId: m.senderId,
      senderName: String(m.senderId) === String(currentUserId)
        ? (currentUserName || meta.displayName)
        : meta.displayName,
      senderRole: m.senderRole || meta.role || (m.senderId === 'admin' ? 'admin' : activeConv?.user?.role),
      senderAdminRole: meta.adminRole,
      senderDisplayRole: meta.displayRole,
      senderAvatar: meta.avatar || m.senderAvatar || '',
      content: m.content,
      time: m.time,
      isRead: m.read,
      isRecalled: m.isRecalled || false,
      recipientRejected: m.recipientRejected || false,
      messageType: m.messageType || 'text',
      fileName: m.fileName,
      fileUrl: m.fileUrl,
      fileExpired: m.fileExpired || false,
      reactions: m.reactions || [],
      isPinned: m.isPinned || false,
      failed: Boolean(m.failed),
      failReason: m.failReason || '',
      senderType: m.senderType || (String(m.senderId) === 'ai_support' ? 'ai' : 'human'),
      aiMetadata: m.aiMetadata && typeof m.aiMetadata === 'object' ? m.aiMetadata : null,
      payload: m.payload && typeof m.payload === 'object' ? m.payload : null,
    };
  }, [resolveSenderMeta, currentUserId, currentUserName, activeConv?.user?.role]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    if (activeConv?.isAiHandoff) return;
    const msgs = ctxGetMessages(activeConvId);
    setMessages(msgs.map(mapContextMsg));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional fingerprint deps
  }, [activeConvId, activeConvMsgKey, activeConv?.isAiHandoff]);

  // Đồng bộ trực tiếp lịch sử chat Trợ lý AI GiaSuTinHoc24h từ server (khớp 100% với Mobile App & FloatingMessenger)
  const awaitingDewAiReply = Boolean(
    activeConv?.isAiSupport
    && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE
    && isAwaitingAiReply(messages, currentUserId),
  );
  // Hết lượt trong ngày và đang nói chuyện với AI (không phải nhân viên) thì không cho gửi.
  const aiQuotaOut = Boolean(
    activeConv?.isAiSupport
    && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE
    && aiQuota.applies
    && !aiQuota.isUnlimited
    && aiQuota.aiQuotaPercent <= 0,
  );

  useEffect(() => {
    if (!activeConv?.isAiSupport || !activeConvId) return undefined;
    let alive = true;
    messagesAPI.getHistory(activeConvId)
      .then((res) => {
        if (!alive || !Array.isArray(res?.data)) return;
        const serverRows = res.data.map((m) => mapContextMsg({
          ...m,
          id: String(m._id || m.id),
          convId: activeConvId,
          conversationId: activeConvId,
          time: m.createdAt || m.time || new Date(),
          read: m.isRead ?? m.read ?? true,
        }));
        setMessages((prev) => {
          if (serverRows.length >= prev.length) return serverRows;
          const byId = new Map(serverRows.map((x) => [String(x.id), x]));
          prev.forEach((x) => {
            if (String(x.id).startsWith('temp_') && !byId.has(String(x.id))) {
              byId.set(String(x.id), x);
            }
          });
          return Array.from(byId.values()).sort((a, b) => new Date(a.time || 0) - new Date(b.time || 0));
        });
      })
      .catch(() => { });
    return () => { alive = false; };
  }, [activeConv?.isAiSupport, activeConvId, mapContextMsg]);

  useEffect(() => {
    if (!awaitingDewAiReply || !currentUserId || !syncMessages) return undefined;
    const timer = window.setInterval(() => {
      syncMessages(currentUserId);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [awaitingDewAiReply, currentUserId, syncMessages]);

  const handleOpenPinnedDewAi = useCallback(async () => {
    if (openingDewAi || !currentUserId) return;
    setOpeningDewAi(true);
    setReplyMessage(null);
    userClosedDesktopConvRef.current = false;
    try {
      const res = await aiSupportAPI.open();
      if (!res?.success || !res?.data?.conversationId) {
        throw new Error(res?.message || 'Không thể mở AI Tin Học lúc này.');
      }
      const convId = String(res.data.conversationId);
      const nextStatus = res.data?.session?.status
        || (res.data?.session?.escalated ? AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT : AI_SUPPORT_STATUS.AI_ACTIVE);
      setAiSupportStatus(nextStatus);
      setActiveConv({
        id: convId,
        isGroup: false,
        isAiSupport: true,
        user: {
          id: AI_SUPPORT_PEER.id,
          name: 'AI Tin Học',
          role: 'system',
          online: true,
        },
      });
      await syncMessages?.(currentUserId);
    } catch (err) {
      toast.error(err?.message || 'AI Tin Học chưa sẵn sàng');
    } finally {
      setOpeningDewAi(false);
    }
  }, [openingDewAi, currentUserId, syncMessages, toast]);

  const handleResetDewAi = useCallback(async () => {
    if (!activeConv?.isAiSupport || !activeConv?.id || aiSupportActionBusy) return;
    setAiSupportActionBusy(true);
    try {
      const res = await aiSupportAPI.reset(activeConv.id);
      if (!res?.success) throw new Error(res?.message || 'Không thể bắt đầu phiên mới');
      setAiSupportStatus(AI_SUPPORT_STATUS.AI_ACTIVE);
      await syncMessages?.(currentUserId);
      toast.success('AI Tin Học đã sẵn sàng — bạn có thể hỏi tiếp!');
    } catch (err) {
      toast.error(err?.message || 'Không bật lại được Trợ lý AI');
    } finally {
      setAiSupportActionBusy(false);
    }
  }, [activeConv?.isAiSupport, activeConv?.id, aiSupportActionBusy, syncMessages, currentUserId, toast]);

  const handleEscalateDewAi = useCallback(async () => {
    if (!activeConv?.isAiSupport || !activeConv?.id || aiSupportActionBusy) return;
    setAiSupportActionBusy(true);
    try {
      const res = await aiSupportAPI.escalate(activeConv.id);
      if (!res?.success) throw new Error(res?.message || 'Không chuyển được tới nhân viên hỗ trợ');
      setAiSupportStatus(res.data?.session?.status || AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT);
      await syncMessages?.(currentUserId);
      toast.success('Đã chuyển yêu cầu tới nhân viên hỗ trợ trực tiếp.');
    } catch (err) {
      toast.error(err?.message || 'Không chuyển được yêu cầu hỗ trợ');
    } finally {
      setAiSupportActionBusy(false);
    }
  }, [activeConv?.isAiSupport, activeConv?.id, aiSupportActionBusy, syncMessages, currentUserId, toast]);

  useEffect(() => {
    if (!activeConv?.isAiHandoff || !activeConvId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await aiSupportAPI.thread(activeConvId);
        if (cancelled || !res?.success) return;
        setAiHandoffSession(res.data?.session || null);
        const rows = (res.data?.messages || []).map((m) => ({
          id: String(m._id || m.id),
          senderId: m.senderId,
          senderName: m.senderName,
          senderRole: m.senderRole,
          content: m.content,
          time: m.createdAt || m.time,
          isRead: m.isRead,
          isRecalled: m.isRecalled || false,
          messageType: m.messageType || 'text',
          fileName: m.fileName,
          fileUrl: m.fileUrl,
        }));
        setMessages(rows);
      } catch {
        /* ignore */
      }
    })();
    return () => { cancelled = true; };
  }, [activeConv?.isAiHandoff, activeConvId]);

  useEffect(() => {
    setShowPriorAiThread(false);
  }, [activeConvId]);

  const handoffSummaryParts = useMemo(
    () => splitHandoffSummary(aiHandoffSession?.handoffSummary),
    [aiHandoffSession?.handoffSummary],
  );

  const aiHistorySplit = useMemo(() => {
    if (!activeConv?.isAiHandoff) {
      return { hiddenCount: 0, visible: messages, sessionStart: 0, escalateIdx: -1 };
    }
    const escalateIdx = messages.findIndex((m) => String(m.content || '').includes(AI_ESCALATE_MARKER));
    if (escalateIdx <= 0) {
      return { hiddenCount: 0, visible: messages, sessionStart: 0, escalateIdx };
    }
    const sessionStart = findCurrentAiSessionStartIndex(messages, escalateIdx);
    return {
      sessionStart,
      escalateIdx,
      hiddenCount: escalateIdx - sessionStart,
      visible: messages.slice(escalateIdx),
    };
  }, [activeConv?.isAiHandoff, messages]);

  const priorAiMessages = useMemo(() => {
    if (!activeConv?.isAiHandoff || aiHistorySplit.escalateIdx <= 0) return [];
    const { sessionStart, escalateIdx } = aiHistorySplit;
    return messages.slice(sessionStart, escalateIdx).filter((m) => {
      if (m.isRecalled) return false;
      if (String(m.messageType || 'text') === 'system') return false;
      if (isHandoffMetaMessage(m)) return false;
      return Boolean(String(m.content || '').trim());
    });
  }, [activeConv?.isAiHandoff, aiHistorySplit, messages]);

  const showHandoffSummaryPanel = Boolean(
    activeConv?.isAiHandoff && (aiHandoffSession?.handoffSummary || priorAiMessages.length > 0),
  );

  const messagesToRender = showHandoffSummaryPanel
    ? aiHistorySplit.visible
    : ((activeConv?.isAiHandoff && !showPriorAiThread)
      ? aiHistorySplit.visible
      : messages);
  const callEventMessages = useMemo(() => callHistory.map((call) => ({
    id: `call-${call.callId}`,
    time: call.startedAt,
    content: formatCallStatusText(call),
    senderName: call.participantName || '',
    callEvent: call,
  })), [callHistory]);
  const conversationItemsToRender = useMemo(() => (
    [...messagesToRender, ...callEventMessages]
      .map((item, index) => ({
        item,
        index,
        timestamp: toValidActivityDate(item.time)?.getTime() || 0,
      }))
      .sort((a, b) => a.timestamp - b.timestamp || a.index - b.index)
      .map(({ item }) => item)
  ), [callEventMessages, messagesToRender]);
  const normalizedMessageSearch = messageSearch.trim().toLocaleLowerCase('vi-VN');
  const displayedMessages = normalizedMessageSearch
    ? conversationItemsToRender.filter((message) => (
      `${message.content || ''} ${message.senderName || ''}`
        .toLocaleLowerCase('vi-VN')
        .includes(normalizedMessageSearch)
    ))
    : conversationItemsToRender;
  const lastAiReply = displayedMessages[displayedMessages.length - 1]?.content;
  const aiReplyChips = displayedMessages.length === 0 || isAiWelcomeReply(lastAiReply)
    ? STUDENT_WELCOME_CHIPS
    : aiSuggestionChips(lastAiReply);

  const markedReadConvRef = useRef('');
  useEffect(() => {
    if (!activeConvId) {
      markedReadConvRef.current = '';
      return;
    }
    if (markedReadConvRef.current === activeConvId) return;
    markedReadConvRef.current = activeConvId;
    markMessagesRead(activeConvId, currentUserId, (currentUserRole === 'admin') ? ['admin'] : []);
  }, [activeConvId, markMessagesRead, currentUserId, currentUserRole]);

  // ─── Socket real-time listeners ──────────────────────────────────────────────
  useEffect(() => {
    let unsubRecall, unsubReaction, unsubMsg, unsubPinned, unsubGroupDelete;

    if (onMessagePinned) {
      unsubPinned = onMessagePinned((data) => {
        if (activeConv && String(data.conversationId) === String(activeConv.id)) {
          setActiveConv(prev => ({
            ...prev,
            metadata: { ...prev.metadata, pinnedMessageId: data.isPinned ? data.messageId : null }
          }));
          setMessages(prev => prev.map(m => {
            if (String(m.id) === String(data.messageId)) return { ...m, isPinned: data.isPinned };
            if (data.isPinned && m.isPinned) return { ...m, isPinned: false };
            return m;
          }));
        }
      });
    }

    if (onGroupDelete) {
      unsubGroupDelete = onGroupDelete((data) => {
        const deletedGroupId = String(data?.groupId || '');
        if (!deletedGroupId) return;

        const isViewingDeletedGroup = Boolean(
          activeConv
          && (activeConv.isGroup || String(activeConv.id).startsWith('group_'))
          && (String(activeConv.id) === `group_${deletedGroupId}` || String(activeConv.user?.id) === deletedGroupId),
        );
        const deletedByMe = Boolean(
          locallyDeletedGroupIdsRef.current.has(deletedGroupId)
          || (data?.deletedBy?.id && String(data.deletedBy.id) === String(currentUserId || '')),
        );

        // Tự động đóng khung chat nếu đang xem nhóm vừa bị xóa (Side-effect toast nằm ngoài updater)
        if (isViewingDeletedGroup) {
          setActiveConv(null);
          if (!deletedByMe && !notifiedDeletedGroupIdsRef.current.has(deletedGroupId)) {
            notifiedDeletedGroupIdsRef.current.add(deletedGroupId);
            toast.info(`Nhóm "${data.groupName || 'này'}" đã bị giải tán.`);
          }
        }

        // Xóa nhóm khỏi danh sách hội thoại
        setDeletedGroupIds((prev) => new Set(prev).add(deletedGroupId));
      });
    }

    if (onMessageReceive) {
      unsubMsg = onMessageReceive((data) => {
        // Chỉ cập nhật nếu tin nhắn thuộc cuộc trò chuyện đang chọn
        if (activeConv && (String(data.conversationId) === String(activeConv.id))) {
          setMessages(prev => {
            if (prev.some(m => String(m.id) === String(data._id))) return prev;
            const mappedMsg = {
              id: data._id,
              senderId: data.senderId,
              senderName: resolveSenderName(data),
              senderRole: data.senderRole,
              senderAdminRole: data.sender?.adminRole || resolveSenderMeta(data).adminRole,
              senderDisplayRole: data.sender?.displayRole || resolveSenderMeta(data).displayRole,
              senderAvatar: data.sender?.avatar || data.senderAvatar || resolveSenderMeta(data).avatar || '',
              content: data.content,
              time: new Date(data.createdAt || Date.now()),
              isRead: data.isRead || false,
              isRecalled: data.isRecalled || false,
              recipientRejected: data.recipientRejected || false,
              messageType: data.messageType || 'text',
              fileName: data.fileName,
              fileUrl: data.fileUrl,
              fileExpired: data.fileExpired || false,
              reactions: data.reactions || [],
              isPinned: data.isPinned || false,
              senderType: data.senderType || (String(data.senderId) === 'ai_support' ? 'ai' : 'human'),
              aiMetadata: data.aiMetadata && typeof data.aiMetadata === 'object' ? data.aiMetadata : null,
              payload: data.payload && typeof data.payload === 'object' ? data.payload : null,
            };
            return [...prev, mappedMsg];
          });
          markMessagesRead(activeConv.id, currentUserId, (currentUserRole === 'admin') ? ['admin'] : []);
        }
      });
    }

    if (onRecallReceive) {
      unsubRecall = onRecallReceive((data) => {
        setMessages(prev => prev.map(m =>
          String(m.id) === String(data.messageId)
            ? { ...m, isRecalled: true, content: 'Tin nhắn đã được thu hồi' }
            : m
        ));
      });
    }

    if (onReactionReceive) {
      unsubReaction = onReactionReceive((data) => {
        setMessages(prev => prev.map(m =>
          String(m.id) === String(data.messageId) ? { ...m, reactions: data.reactions } : m
        ));
      });
    }

    return () => {
      if (unsubMsg) unsubMsg();
      if (unsubRecall) unsubRecall();
      if (unsubReaction) unsubReaction();
      if (unsubPinned) unsubPinned();
      if (unsubGroupDelete) unsubGroupDelete();
    };
  }, [activeConv, onMessageReceive, onRecallReceive, onReactionReceive, onMessagePinned, onGroupDelete, currentUserId, currentUserRole, markMessagesRead, resolveSenderName, resolveSenderMeta, toast]);

  const isStaffOrAdminViewer = Boolean(currentUserRole && String(currentUserRole).toLowerCase() !== 'student');
  const isStudentDirectPeer = Boolean(
    activeConvId
    && !activeConv?.isGroup
    && !activeConv?.isAiHandoff
    && (
      String(activeConv?.user?.role || activeConv?.role || '').toLowerCase() === 'student'
      || String(activeConv?.user?.productRole || '').toUpperCase() === 'STUDENT'
      || String(activeConvId).includes('student_')
    )
  );
  const canManageAiAutoReply = Boolean(isStaffOrAdminViewer && isStudentDirectPeer);
  const showAiAutoReplyButton = Boolean(activeConvId && isStaffOrAdminViewer);
  const isAdminViewer = Boolean(
    String(currentUserRole || '').toLowerCase() === 'admin'
    || isSuperAdmin
    || isHighAdmin
  );
  const aiAutoReplyIneligibleReason = activeConv?.isGroup
    ? 'AI tự động trả lời chỉ áp dụng cho hộp thư trực tiếp 1-1 với học viên, không áp dụng cho nhóm chat.'
    : activeConv?.isAiHandoff
      ? 'Đây là phiên Hỗ trợ AI chuyển tiếp (Handoff). AI tự động trả lời áp dụng cho hộp thư trực tiếp giữa giảng viên/nhân sự hỗ trợ và học viên.'
      : 'Hội thoại hiện tại không phải với học viên. GiaSuTinHoc24h AI tự động trả lời chỉ kích hoạt trong hộp thư trực tiếp với học viên.';

  useEffect(() => {
    setAiAutoReplyState(null);
  }, [activeConvId]);

  useEffect(() => {
    if (!onAiAutoReplyStatus || !canManageAiAutoReply || !activeConvId) return undefined;
    return onAiAutoReplyStatus((payload) => {
      const targetIds = [payload?.conversationId, ...(payload?.aliasConversationIds || [])].map(String);
      if (!targetIds.includes(String(activeConvId))) return;
      setAiAutoReplyState((prev) => ({
        ...(prev || {}),
        ...payload,
      }));
    });
  }, [onAiAutoReplyStatus, canManageAiAutoReply, activeConvId]);

  useEffect(() => {
    if (!socket || !activeConv?.isAiHandoff) return undefined;
    const onUserMsg = (payload) => {
      if (String(payload?.conversationId) !== String(activeConv.id)) return;
      setMessages((prev) => {
        const key = `${payload.userId}:${payload.content}:${payload.conversationId}`;
        if (prev.some((m) => `${m.senderId}:${m.content}:${activeConv.id}` === key)) return prev;
        return [...prev, {
          id: `handoff_${Date.now()}`,
          senderId: payload.userId,
          senderName: payload.userName || 'Người dùng',
          senderRole: payload.userRole || 'student',
          content: payload.content,
          time: new Date(),
          messageType: 'text',
        }];
      });
    };
    socket.on('ai-support:user-message', onUserMsg);
    return () => socket.off('ai-support:user-message', onUserMsg);
  }, [socket, activeConv?.isAiHandoff, activeConv?.id]);

  // ─── Thu hồi tin nhắn ────────────────────────────────────────────────────────
  // ── Copy tin nhắn ──
  const handleCopyText = useCallback((text) => {
    if (navigator.clipboard && text) {
      navigator.clipboard.writeText(text);
      toast.success('Đã sao chép tin nhắn');
    }
  }, [toast]);

  const handleCopyImage = useCallback(async (url) => {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      toast.error('Trình duyệt không hỗ trợ sao chép ảnh. Bạn có thể tải ảnh về thiết bị.');
      return;
    }
    const imagePromise = fetch(resolveMediaUrl(url))
      .then((response) => {
        if (!response.ok) throw new Error('Không thể tải ảnh để sao chép.');
        return response.blob();
      })
      .then(async (blob) => {
        if (blob.type === 'image/png') return blob;
        if (!blob.type.startsWith('image/')) throw new Error('Tệp này không phải ảnh hợp lệ.');
        const bitmap = await createImageBitmap(blob);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          canvas.getContext('2d').drawImage(bitmap, 0, 0);
          return await new Promise((resolve, reject) => {
            canvas.toBlob((pngBlob) => {
              if (pngBlob) resolve(pngBlob);
              else reject(new Error('Không thể xử lý ảnh để sao chép.'));
            }, 'image/png');
          });
        } finally {
          bitmap.close();
        }
      });
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': imagePromise })]);
      toast.success('Đã sao chép ảnh. Bạn có thể dán vào nơi cần dùng.');
    } catch (error) {
      toast.error(error?.message || 'Không thể sao chép ảnh. Hãy thử tải ảnh về thiết bị.');
    }
  }, [toast]);

  // ── Thu hồi tin nhắn ──
  const handleRecall = useCallback(async (msgId) => {
    if (recallingId) return; // Chống double click
    setRecallingId(msgId);

    // Optimistic update ngay lập tức
    setMessages(prev => prev.map(m =>
      String(m.id) === String(msgId)
        ? { ...m, isRecalled: true, content: 'Tin nhắn đã được thu hồi' }
        : m
    ));

    try {
      await ctxRecallMessage(msgId);
    } catch {
      // Rollback nếu API thất bại
      setMessages(prev => prev.map(m =>
        String(m.id) === String(msgId) ? { ...m, isRecalled: false } : m
      ));
      toast?.error('Không thể thu hồi tin nhắn. Vui lòng thử lại.');
    } finally {
      setRecallingId(null);
    }
  }, [recallingId, ctxRecallMessage, toast]);

  // ─── Xóa mềm lịch sử cá nhân ───────────────────────────────────────────────
  const [showMessageOptions, setShowMessageOptions] = useState(null);
  const [showConvOptions, setShowConvOptions] = useState(null);

  useEffect(() => {
    if (!showConvOptions) return undefined;
    const handleOutsidePointerDown = (event) => {
      const target = event.target;
      const menuRoot = target instanceof Element
        ? target.closest('[data-conv-options-root]')
        : null;
      if (menuRoot?.getAttribute('data-conv-options-root') !== String(showConvOptions)) {
        setShowConvOptions(null);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [showConvOptions]);

  const handleDeleteHistory = useCallback(async (msgId) => {
    setShowMessageOptions(null);
    try {
      await ctxDeleteMessage(msgId);
      setMessages(prev => prev.filter(m => String(m.id) !== String(msgId)));
    } catch {
      toast?.error('Không thể xóa lịch sử lúc này.');
    }
  }, [ctxDeleteMessage, toast]);

  // ─── Toggle reaction ──────────────────────────────────────────────────────────
  const handleReaction = useCallback(async (messageId, type) => {
    if (conversationReadOnly) return;
    // Optimistic update
    setMessages(prev => prev.map(m => {
      if (String(m.id) !== String(messageId)) return m;
      const reactions = [...(m.reactions || [])];
      const userReactions = reactions.filter((reaction) => String(reaction.userId) === String(currentUserId));
      const isSameReaction = userReactions.some((reaction) => reaction.type === type);
      const otherReactions = reactions.filter((reaction) => String(reaction.userId) !== String(currentUserId));
      return {
        ...m,
        reactions: isSameReaction
          ? otherReactions
          : [...otherReactions, { userId: currentUserId, type, userName: currentUserName }],
      };
    }));

    try {
      await ctxToggleReaction(messageId, type);
    } catch {
      toast?.error('Không thể cập nhật cảm xúc cho tin nhắn.');
    }
  }, [conversationReadOnly, currentUserId, currentUserName, ctxToggleReaction]);

  const resolveConversationCallTarget = useCallback((conv) => {
    if (!conv || conv.isGroup || conv.isAiSupport || conv.isAiHandoff) return null;
    const peerId = conv.user?.id != null ? String(conv.user.id) : '';
    const peerRole = normalizeRole(conv.user?.role);
    const pairOk = (currentUserRole === 'student' && peerRole === 'teacher')
      || (currentUserRole === 'teacher' && peerRole === 'student')
      || (
        isSupportAgent
        && getMessagingRole({
          id: currentUserId,
          role: currentUserRole,
          adminRole: currentUser?.adminRole,
        }) === 'staff'
        && peerRole === 'student'
      );
    if (!peerId || !pairOk || conv.readOnly) return null;
    const myRole = getMessagingRole({ id: currentUserId, role: currentUserRole }) || normalizeRole(currentUserRole);
    const conversationId = String(conv.id || buildConversationId(myRole, currentUserId, peerRole, peerId));
    return {
      conversationId,
      participantId: peerId,
      participantRole: peerRole,
      participantName: formatDisplayName(conv.user?.name) || (peerRole === 'teacher' ? 'Giảng viên' : 'Học viên'),
      participantAvatar: conv.user?.avatar || '',
    };
  }, [currentUser, currentUserId, currentUserRole, isSupportAgent]);

  const handleCallbackConversation = useCallback((conv, event = null) => {
    event?.stopPropagation?.();
    const target = resolveConversationCallTarget(conv);
    if (!target) {
      toast.error('Chỉ hỗ trợ gọi giữa học viên và giảng viên, hoặc chuyên viên hỗ trợ gọi học viên.');
      return;
    }
    void markCallsSeen?.({ conversationId: target.conversationId });
    startVoiceCall(target);
  }, [markCallsSeen, resolveConversationCallTarget, toast]);

  // ─── Gửi tin nhắn ────────────────────────────────────────────────────────────
  const selectConversation = (conv, { markMissedSeen = false } = {}) => {
    if (markMissedSeen && conv?.id) {
      void markCallsSeen?.({ conversationId: String(conv.id) });
    }
    setReplyMessage(null);
    setPinnedMessageObj(null);
    const activateConversation = (target) => {
      if (String(activeConv?.id || '') !== String(target?.id || '')) {
        setMessages([]);
      }
      setActiveConv(target);
    };
    const { isGroup } = resolveGroupSendFlags(conv);
    // Never rebuild group threads as DM conversationIds
    if (isGroup) {
      const gid = String(conv?.user?.id || conv?.groupId || (String(conv?.id || '').startsWith('group_') ? String(conv.id).slice(6) : ''));
      activateConversation({
        ...conv,
        isGroup: true,
        id: gid ? `group_${gid}` : conv.id,
        user: { ...(conv.user || {}), id: gid || conv?.user?.id, role: 'group' },
      });
      return;
    }
    // Nếu conv truyền vào là object từ danh bạ (chưa có id hoặc id kiểu r_i__r_i)
    if (conv.user && !conv.lastMessage) {
      const peerRole = getMessagingRole({
        id: conv.user.id,
        role: conv.user.role,
        adminRole: conv.user.adminRole,
      }) || normalizeRole(conv.user.role);
      const myRole = getMessagingRole({ id: currentUserId, role: currentUserRole }) || normalizeRole(currentUserRole);
      const properId = buildConversationId(myRole, currentUserId, peerRole, conv.user.id);

      // Kiểm tra xem đã có conv này trong dataContext chưa
      const existing = dataContextConvs.find(dc => dc.id === properId);
      if (existing) {
        activateConversation(existing);
      } else {
        activateConversation({ ...conv, id: properId });
      }
    } else {
      activateConversation(conv);
    }
  };

  const requestedContact = location.state?.selectUser || null;
  const requestedPeerId = String(
    location.state?.selectUserId
    || requestedContact?.id
    || location.state?.openPeerId
    || '',
  );
  const requestedGroupId = String(location.state?.openGroupId || '');

  useEffect(() => {
    setActiveInboxConvId(activeConv?.id || '');
    return () => setActiveInboxConvId('');
  }, [activeConv?.id]);
  useEffect(() => {
    if (!requestedPeerId) return;
    if (String(seedContact?.id || '') === requestedPeerId) return;

    const existing = dataContextConvs.find((conversation) => (
      !conversation.isGroup
      && String(conversation.user?.id || '') === requestedPeerId
    ));
    const contact = contacts.find((person) => String(person.id || person._id || '') === requestedPeerId);
    setSeedContact({
      ...(requestedContact || {}),
      id: requestedPeerId,
      name: requestedContact?.name || existing?.user?.name || contact?.name || 'Người dùng',
      role: requestedContact?.role || existing?.user?.role || contact?.role || 'student',
      avatar: requestedContact?.avatar || existing?.user?.avatar || contact?.avatar || '',
      trusted: Boolean(requestedContact?.trusted),
    });
  }, [
    contacts,
    dataContextConvs,
    requestedContact,
    requestedPeerId,
    seedContact?.id,
  ]);

  useEffect(() => {
    if (!requestedPeerId || !contactsLoaded) return;

    const target = conversations.find((conversation) => (
      !conversation.isGroup
      && String(conversation.user?.id || '') === requestedPeerId
    ));
    if (!target) return;

    setPinnedMessageObj(null);
    if (String(activeConv?.id || '') !== String(target.id || '')) {
      setMessages([]);
      setActiveConv(target);
    }
    navigate({
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
    }, { replace: true, state: null });
  }, [
    contactsLoaded,
    conversations,
    location.hash,
    location.pathname,
    location.search,
    requestedPeerId,
    navigate,
    activeConv?.id,
  ]);

  useEffect(() => {
    if (!requestedGroupId || !contactsLoaded) return;
    const targetConvId = requestedGroupId.startsWith('group_')
      ? requestedGroupId
      : `group_${requestedGroupId}`;
    const target = conversations.find((conversation) => (
      conversation.isGroup && String(conversation.id || '') === targetConvId
    ));
    if (!target) return;

    setPinnedMessageObj(null);
    if (String(activeConv?.id || '') !== String(target.id || '')) {
      setMessages([]);
      setActiveConv(target);
    }
    navigate({
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
    }, { replace: true, state: null });
  }, [
    contactsLoaded,
    conversations,
    location.hash,
    location.pathname,
    location.search,
    requestedGroupId,
    navigate,
    activeConv?.id,
  ]);

  // Deep-link có thể chọn hội thoại trước khi lịch sử tin nhắn tải xong; khi danh sách
  // có id thật (có tin) cho cùng người nhận thì chuyển sang id đó để hiện tin cũ.
  useEffect(() => {
    if (!activeConv || activeConv.isGroup || activeConv.isAiHandoff || activeConv.isAiSupport) return;
    const currentId = String(activeConv.id || '');
    const peerId = String(activeConv.user?.id || '');
    if (!currentId || !peerId || currentId.startsWith('group_')) return;
    if (ctxGetMessages(currentId).length) return;
    const twin = conversations.find((conversation) => (
      !conversation.isGroup
      && String(conversation.user?.id || '') === peerId
      && String(conversation.id || '') !== currentId
    ));
    if (!twin || !ctxGetMessages(twin.id).length) return;
    setActiveConv(twin);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ctxGetMessages đổi theo contextMessages
  }, [activeConv, conversations, contextMessages]);

  const handlePaste = async (e) => {
    if (!activeConv || conversationReadOnly || isUploading) return;
    const pastedFile = extractClipboardChatFile(e.clipboardData);
    if (!pastedFile) return;

    e.preventDefault();
    const check = validateChatUploadFile(pastedFile);
    if (!check.ok) {
      setUploadError(check.error);
      toast.error(check.error);
      setTimeout(() => setUploadError(''), 4000);
      return;
    }

    setIsUploading(true);
    setUploadError('');

    try {
      const uploadRes = await messagesAPI.uploadMessageFile(pastedFile);
      if (!uploadRes.success) throw new Error(uploadRes.message || 'Lỗi lưu trữ tệp');

      setPendingImage({
        url: uploadRes.url,
        fileName: pastedFile.name || (check.isImage ? 'screenshot.png' : 'clipboard-file'),
        isImage: check.isImage,
      });
      toast.success(check.isImage
        ? 'Đã dán ảnh từ bộ nhớ tạm! Nhấn Enter hoặc nút Gửi để gửi.'
        : `Đã dán tệp ${pastedFile.name || ''}! Nhấn Enter hoặc nút Gửi để gửi.`);
    } catch (err) {
      setUploadError((check.isImage ? 'Tải ảnh thất bại: ' : 'Tải tệp thất bại: ') + (err.message || ''));
      setTimeout(() => setUploadError(''), 4000);
    } finally {
      setIsUploading(false);
    }
  };

  /** Chụp màn hình → pending (giống dán ảnh), Enter mới gửi. */
  const stageScreenshotForSend = useCallback(async (file) => {
    if (!file || !activeConv) return;
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      setUploadError('Ảnh quá lớn. Giới hạn 10MB.');
      setTimeout(() => setUploadError(''), 4000);
      return;
    }
    setIsUploading(true);
    setUploadError('');
    try {
      const uploadRes = await messagesAPI.uploadMessageFile(file);
      if (!uploadRes.success) throw new Error(uploadRes.message || 'Lỗi lưu trữ ảnh');
      setPendingImage({
        url: uploadRes.url,
        fileName: file.name || 'screenshot.png',
      });
      toast.success('Đã gắn ảnh chụp màn hình. Nhấn Enter hoặc nút Gửi để gửi.');
      setTimeout(() => inputRef.current?.focus(), 50);
    } catch (err) {
      setUploadError('Tải ảnh thất bại: ' + (err.message || ''));
      setTimeout(() => setUploadError(''), 4000);
      toast.error(err.message || 'Không gắn được ảnh chụp');
    } finally {
      setIsUploading(false);
    }
  }, [activeConv, toast]);

  const startInboxTyping = () => {
    if (!activeConvId || !emitTypingStart || typingActiveRef.current) return;
    typingActiveRef.current = true;
    emitTypingStart(activeConvId, currentUserName);
  };

  const stopInboxTyping = () => {
    if (!typingActiveRef.current) return;
    typingActiveRef.current = false;
    if (activeConvId) emitTypingStop?.(activeConvId);
  };

  const appendHandoffMessage = (m) => {
    if (!m) return;
    const id = String(m._id || m.id || '');
    setMessages((prev) => {
      if (id && prev.some((x) => String(x.id) === id)) return prev;
      return [...prev, {
        id: id || String(Date.now()),
        senderId: m.senderId,
        senderName: m.senderName,
        senderRole: m.senderRole,
        content: m.content,
        time: m.createdAt || new Date(),
        messageType: m.messageType || 'text',
        fileUrl: m.fileUrl || '',
        fileName: m.fileName || '',
      }];
    });
  };

  const sendHandoffReply = async ({ content = '', fileUrl = '', fileName = '', messageType = 'text' }) => {
    const res = await aiSupportAPI.reply(activeConv.id, {
      content,
      fileUrl,
      fileName,
      messageType,
    });
    if (!res?.success) throw new Error(res?.message || 'Không gửi được');
    appendHandoffMessage(res.data?.message);
    if (res.data?.session) setAiHandoffSession(res.data.session);
  };

  const handleSend = async (messageOverride, payloadOverride = null) => {
    if (conversationReadOnly) return false;
    if (aiQuotaOut) return false;
    if (sendingRef.current) return false;
    const hasMessageOverride = typeof messageOverride === 'string' && Boolean(messageOverride);
    const sendingDraftKey = activeDraftStorageKey;
    const contentText = hasMessageOverride ? messageOverride.trim() : newMsg.trim();
    const savedPendingImage = pendingImage;
    const savedReply = replyMessage;
    if ((!contentText && !savedPendingImage) || !activeConv || (hasMessageOverride && savedPendingImage)) return false;

    sendingRef.current = true;
    setIsSending(true);
    stopInboxTyping();
    const replyPayload = savedReply
      ? { replyTo: { ...savedReply } }
      : undefined;
    const messagePayload = { ...(replyPayload || {}), ...(payloadOverride || {}) };

    // Xóa ô nhập liệu ngay lập tức để tránh cảm giác gửi chậm hoặc bấm Enter lần nữa gây trùng tin.
    if (!hasMessageOverride) clearConversationDraft(sendingDraftKey);
    if (savedPendingImage) setPendingImage(null);
    if (savedReply) setReplyMessage(null);
    setTimeout(() => inputRef.current?.focus(), 0);

    try {
      if (activeConv.isAiHandoff) {
        const pendingIsImage = savedPendingImage ? savedPendingImage.isImage !== false : true;
        try {
          await sendHandoffReply({
            content: contentText,
            fileUrl: savedPendingImage?.url || '',
            fileName: savedPendingImage?.fileName || '',
            messageType: savedPendingImage ? (pendingIsImage ? 'image' : 'file') : 'text',
          });
          window.dispatchEvent(new Event('cms-chat-message-sent'));
          return true;
        } catch (err) {
          toast.error(err.message || 'Không gửi được');
          if (!hasMessageOverride && contentText) restoreConversationDraftIfEmpty(sendingDraftKey, contentText);
          if (savedPendingImage) setPendingImage((cur) => cur || savedPendingImage);
          if (savedReply) setReplyMessage((cur) => cur || savedReply);
          return false;
        }
      }

      let sendSucceeded = true;
      if (savedPendingImage) {
        const pendingIsImage = savedPendingImage.isImage !== false;
        const { isGroup: sendIsGroup, groupId: sendGroupId } = resolveGroupSendFlags(activeConv);
        const msgData = {
          conversationId: activeConv.id,
          senderId: currentUserId,
          senderName: currentUserName,
          senderRole: currentUserRole,
          receiverId: activeConv.user.id,
          receiverName: activeConv.user.name,
          receiverRole: sendIsGroup ? 'group' : activeConv.user.role,
          content: contentText || (pendingIsImage ? '[Hình ảnh]' : `Đã gửi tệp: ${savedPendingImage.fileName}`),
          messageType: pendingIsImage ? 'image' : 'file',
          fileUrl: savedPendingImage.url,
          fileName: savedPendingImage.fileName,
          isGroup: sendIsGroup,
          groupId: sendGroupId,
          payload: Object.keys(messagePayload).length ? messagePayload : undefined,
        };
        const sentImg = await ctxSendMessage(msgData);
        if (sentImg?.failed) {
          toast.error(sentImg.failReason || 'Không gửi được tin nhắn');
          if (contentText) restoreConversationDraftIfEmpty(sendingDraftKey, contentText);
          setPendingImage((cur) => cur || savedPendingImage);
          if (savedReply) setReplyMessage((cur) => cur || savedReply);
          sendSucceeded = false;
        }
      } else if (contentText) {
        const { isGroup: sendIsGroup, groupId: sendGroupId } = resolveGroupSendFlags(activeConv);
        const msgData = {
          conversationId: activeConv.id,
          senderId: currentUserId,
          senderName: currentUserName,
          senderRole: currentUserRole,
          receiverId: activeConv.user.id,
          receiverName: activeConv.user.name,
          receiverRole: sendIsGroup ? 'group' : activeConv.user.role,
          content: contentText,
          messageType: 'text',
          isGroup: sendIsGroup,
          groupId: sendGroupId,
          payload: Object.keys(messagePayload).length ? messagePayload : undefined,
        };
        const sent = await ctxSendMessage(msgData);
        if (sent?.failed) {
          toast.error(sent.failReason || 'Không gửi được tin nhắn');
          if (!hasMessageOverride) restoreConversationDraftIfEmpty(sendingDraftKey, contentText);
          if (savedReply) setReplyMessage((cur) => cur || savedReply);
          sendSucceeded = false;
        }
      }

      if (sendSucceeded) window.dispatchEvent(new Event('cms-chat-message-sent'));
      setTimeout(() => inputRef.current?.focus(), 50);
      return sendSucceeded;
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleStickerSend = async (sticker) => {
    if (conversationReadOnly || stickerSendingRef.current) return false;
    const token = buildChatStickerToken(sticker.id);
    if (!token) return false;

    stickerSendingRef.current = true;
    try {
      return await handleSend(token, { type: 'sticker', sticker_id: sticker.id });
    } catch (err) {
      toast.error(err.message || 'Không gửi được sticker');
      return false;
    } finally {
      stickerSendingRef.current = false;
    }
  };

  const handleEmojiInsert = (emoji) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? newMsg.length;
    const end = input?.selectionEnd ?? start;
    const updatedMessage = `${newMsg.slice(0, start)}${emoji}${newMsg.slice(end)}`;
    setNewMsg(updatedMessage);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !activeConv || conversationReadOnly) return;

    const isImage = isChatImageFile(file);
    const maxSize = 10 * 1024 * 1024;
    const maxLabel = '10MB';

    if (file.size > maxSize) {
      setUploadError(`File quá lớn. Giới hạn ${maxLabel}.`);
      e.target.value = '';
      setTimeout(() => setUploadError(''), 4000);
      return;
    }

    setIsUploading(true);
    setUploadError('');

    try {
      const uploadRes = await messagesAPI.uploadMessageFile(file);
      if (!uploadRes.success) throw new Error(uploadRes.message || 'Lỗi hệ thống lưu trữ');

      if (activeConv.isAiHandoff) {
        await sendHandoffReply({
          content: '',
          fileUrl: uploadRes.url,
          fileName: file.name,
          messageType: isImage ? 'image' : 'file',
        });
        return;
      }

      const { isGroup: sendIsGroup, groupId: sendGroupId } = resolveGroupSendFlags(activeConv);
      const msgData = {
        conversationId: activeConv.id,
        senderId: currentUserId,
        senderName: currentUserName,
        senderRole: currentUserRole,
        receiverId: activeConv.user.id,
        receiverName: activeConv.user.name,
        receiverRole: sendIsGroup ? 'group' : activeConv.user.role,
        content: isImage ? '[Hình ảnh]' : `Đã gửi tệp: ${file.name}`,
        messageType: isImage ? 'image' : 'file',
        fileUrl: uploadRes.url,
        fileName: file.name,
        isGroup: sendIsGroup,
        groupId: sendGroupId,
        payload: replyMessage ? { replyTo: { ...replyMessage } } : undefined,
      };

      await ctxSendMessage(msgData);
      setReplyMessage(null);
    } catch (err) {
      setUploadError('Tải tệp thất bại: ' + (err.message || ''));
      setTimeout(() => setUploadError(''), 4000);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (!activeConvId || !messagesEndRef.current) return;

    const timeoutId = window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });
    }, 40);

    return () => window.clearTimeout(timeoutId);
  }, [activeConvId, messages.length]);

  useEffect(() => {
    setPeerTyping(false);
    return () => {
      if (typingActiveRef.current) {
        typingActiveRef.current = false;
        emitTypingStop?.(activeConvId);
      }
    };
  }, [activeConvId, emitTypingStop]);

  useEffect(() => {
    if (!onTypingChange || !activeConvId) return undefined;
    return onTypingChange(({ conversationId, userId, show }) => {
      if (String(conversationId) !== String(activeConvId)) return;
      if (String(userId) === String(currentUserId)) return;
      setPeerTyping(!!show);
    });
  }, [onTypingChange, activeConvId, currentUserId]);

  const handleDownload = useCallback(async (url, fileName) => {
    const safeName = showFileName(fileName);
    const fullUrl = resolveMediaUrl(url);
    if (!fullUrl) return;
    if (typeof window.showSaveFilePicker === 'function') {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: safeName || 'download' });
        const response = await fetch(fullUrl);
        if (!response.ok) throw new Error(`Không tải được tệp (HTTP ${response.status}).`);
        const writable = await handle.createWritable();
        await writable.write(await response.blob());
        await writable.close();
      } catch (error) {
        if (error?.name !== 'AbortError') {
          toast.error(error instanceof Error ? error.message : 'Không thể lưu tệp.');
        }
      } finally {
        setShowMessageOptions(null);
      }
      return;
    }

    try {
      const response = await fetch(fullUrl);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = safeName || 'download';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch {
      const link = document.createElement('a');
      link.href = fullUrl;
      link.download = safeName || 'download';
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    setShowMessageOptions(null);
  }, []);

  const handleKeyPress = (e) => {
    if (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.repeat || sendingRef.current) return;
      handleSend();
    }
  };

  const handleHideConversation = async (e, convId) => {
    e.stopPropagation();
    try {
      // Ẩn + đánh dấu đã đọc để badge không còn báo tin chưa đọc
      await markMessagesRead(convId, currentUserId, (currentUserRole === 'admin') ? ['admin'] : []);
      const res = await messagesAPI.hideConversation(convId);
      if (res.success) {
        setHiddenList(prev => [...prev, convId]);
        if (activeConv?.id === convId) {
          setActiveConv(null);
        }
        toast.success('Đã ẩn cuộc trò chuyện');
      }
    } catch {
      toast.error('Lỗi khi ẩn cuộc trò chuyện');
    }
  };

  const dewClassGroups = useMemo(() => {
    if (!isFreePortalStudent) return [];
    return (conversations || [])
      .filter((c) => {
        if (!c?.isGroup) return false;
        if (c.isHidden) return false;
        return true;
      })
      .slice()
      .sort((a, b) => {
        const aClass = a.groupType === 'dewskill_class' || a.dewskillClassId ? 1 : 0;
        const bClass = b.groupType === 'dewskill_class' || b.dewskillClassId ? 1 : 0;
        if (aClass !== bClass) return bClass - aClass;
        return String(a.user?.name || '').localeCompare(String(b.user?.name || ''), 'vi');
      });
  }, [conversations, isFreePortalStudent]);

  useEffect(() => {
    if (!isFreePortalStudent || inboxCourseFilter === 'all') return;
    if (!dewClassGroups.some((g) => String(g.id) === String(inboxCourseFilter))) {
      setInboxCourseFilter('all');
    }
  }, [isFreePortalStudent, inboxCourseFilter, dewClassGroups]);

  const filteredConvs = conversations.filter(c => {
    if (isAiSupportConversationId(c.id)) return false;
    if (isSupportAgent && handoffUserIds.has(String(c.user?.id || ''))) return false;
    const isSearching = search.trim().length > 0;
    if (!isSearching && c.isHidden) return false;

    if (isFreePortalStudent && inboxCourseFilter !== 'all') {
      if (String(c.id) !== String(inboxCourseFilter)) return false;
    }

    if (isSearching) {
      const hit = matchesPersonSearch(search, {
        name: c.user?.name || '',
        phone: c.user?.phone || '',
        zalo: c.user?.zalo || '',
      });
      if (!hit) return false;
    }

    if (contactTab === 'all') return true;
    if (contactTab === 'group') return c.isGroup;
    const r = normalizeRole(c.user?.role);
    const ar = String(c.user?.adminRole || '').toUpperCase();
    // Phase 8.24: Admin = SUPER/HIGH only; Staff vs Support tabs
    if (contactTab === 'admin') {
      return r === 'admin' && ar !== 'STAFF' && ar !== 'SUPPORT';
    }
    if (contactTab === 'staff') {
      return r === 'staff' && ar !== 'SUPPORT';
    }
    if (contactTab === 'support') {
      return ar === 'SUPPORT';
    }
    return r === contactTab;
  });

  const contactSearchSuggestions = useMemo(() => {
    const q = search.trim();
    if (!q) return [];
    return conversations.filter((c) => {
      if (isAiSupportConversationId(c.id)) return false;
      if (isSupportAgent && handoffUserIds.has(String(c.user?.id || ''))) return false;
      return matchesPersonSearch(q, {
        name: c.user?.name || '',
        phone: c.user?.phone || '',
        zalo: c.user?.zalo || '',
      });
    }).slice(0, 8);
  }, [search, conversations, isSupportAgent, handoffUserIds]);

  // Ưu tiên hội thoại đã ghim, sau đó người đang online và hoạt động mới nhất.
  // Các conversation chưa có hoạt động giữ nguyên thứ tự danh bạ.
  const sortedConvs = filteredConvs
    .map((conversation, index) => ({
      conversation,
      index,
      pinned: pinnedConversationIds.has(String(conversation.id)) ? 1 : 0,
      online: !conversation.isGroup && isUserOnline(conversation.user?.id) ? 1 : 0,
      activityTime: toValidActivityDate(conversation.lastTime)?.getTime() || 0,
    }))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return b.pinned - a.pinned;
      if (a.online !== b.online) return b.online - a.online;
      const aHasActivity = a.activityTime > 0 ? 1 : 0;
      const bHasActivity = b.activityTime > 0 ? 1 : 0;
      if (aHasActivity !== bHasActivity) return bHasActivity - aHasActivity;
      if (a.activityTime !== b.activityTime) return b.activityTime - a.activityTime;
      return a.index - b.index;
    })
    .map(({ conversation }) => conversation);

  const toggleConversationPin = async (event, conversation) => {
    event.stopPropagation();
    if (pinningConversationId) return;
    const conversationId = String(conversation.id);
    const pinned = !pinnedConversationIds.has(conversationId);
    setPinningConversationId(conversationId);
    try {
      const res = await messagesAPI.setConversationPinned(conversationId, pinned);
      if (!res?.success) {
        throw new Error(res?.message || 'Không thể cập nhật ghim cuộc trò chuyện.');
      }
      setPinnedConversationIds((previous) => {
        const next = new Set(previous);
        if (pinned) next.add(conversationId);
        else next.delete(conversationId);
        return next;
      });
      toast.success(pinned ? 'Đã ghim cuộc trò chuyện' : 'Đã bỏ ghim cuộc trò chuyện');
    } catch (error) {
      toast.error(error?.message || 'Không thể cập nhật ghim cuộc trò chuyện.');
    } finally {
      setPinningConversationId(null);
    }
  };

  // Auto-select from navigation - Phase 7: never invent unauthorized peers
  const hasAutoSelected = useRef(false);
  const draftAppliedKey = useRef('');
  const lastDeepLinkId = useRef('');
  useEffect(() => {
    const selectId = location.state?.selectUserId;
    const selectUser = location.state?.selectUser;
    if (selectId && String(selectId) !== lastDeepLinkId.current) {
      lastDeepLinkId.current = String(selectId);
      hasAutoSelected.current = false;
      draftAppliedKey.current = '';
    }

    if (selectUser?.id) {
      const next = {
        id: String(selectUser.id),
        name: selectUser.name || 'Người dùng',
        role: normalizeRole(selectUser.role || 'admin'),
        adminRole: selectUser.adminRole || null,
        avatar: selectUser.avatar,
        phone: selectUser.phone || '',
        trusted: Boolean(selectUser.trusted),
      };
      setSeedContact((prev) => {
        if (
          prev
          && String(prev.id) === next.id
          && prev.name === next.name
          && String(prev.adminRole || '') === String(next.adminRole || '')
          && String(prev.role || '') === String(next.role || '')
          && Boolean(prev.trusted) === next.trusted
        ) {
          return prev;
        }
        return next;
      });
    } else if (selectId) {
      setSeedContact((prev) => {
        if (prev && String(prev.id) === String(selectId)) return prev;
        return {
          id: String(selectId),
          name: 'Người dùng',
          role: 'student',
        };
      });
    }

    if (!selectId || hasAutoSelected.current) return;
    // Wait for contacts so we can distinguish Case A (existing) vs Case B (unauthorized new)
    if (!contactsLoaded) return;

    const found = conversations.find((c) => String(c.user?.id) === String(selectId));
    if (found) {
      hasAutoSelected.current = true;
      selectConversation(found);
      return;
    }

    // Peer is an authorized contact - wait for seedContact merge into conversations
    const inContacts = (contacts || []).some((c) => String(c?.id) === String(selectId));
    if (inContacts) return;
    // Teacher→assigned-student deep link: wait for trusted seed merge
    if (selectUser?.trusted || (seedContact?.trusted && String(seedContact.id) === String(selectId))) return;

    // Not in merged list (contacts + activity) → do not create a synthetic conversation
    hasAutoSelected.current = true;
  }, [location.state?.selectUserId, location.state?.selectUser, location.state?.draftMessage, conversations, currentUserId, currentUserRole, contactsLoaded, contacts, seedContact]);

  // Apply draft when conversation becomes active after deep-link
  useEffect(() => {
    const selectId = location.state?.selectUserId;
    const draft = location.state?.draftMessage;
    if (!selectId || !draft || !activeConv) return;
    if (String(activeConv.user?.id) !== String(selectId)) return;
    const key = `${selectId}::${String(draft).slice(0, 48)}`;
    if (draftAppliedKey.current === key) return;
    draftAppliedKey.current = key;
    setNewMsg(String(draft));
  }, [location.state?.selectUserId, location.state?.draftMessage, activeConv?.id, activeConv?.user?.id]);

  // Auto-select first conversation on Desktop so right panel shows real thread immediately
  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth < 768) return;
    if (activeConv || location.state?.selectUserId || userClosedDesktopConvRef.current) return;
    if (!sortedConvs || sortedConvs.length === 0) return;
    const preferred = isFreePortalStudent && activeCourseId
      ? sortedConvs.find((c) => c.isGroup && String(c.dewskillClassId || '') === String(activeCourseId)) || sortedConvs[0]
      : sortedConvs[0];
    if (preferred) selectConversation(preferred);
  }, [activeConv, location.state?.selectUserId, sortedConvs.length, isFreePortalStudent, activeCourseId]);

  return (
    <div data-theme={getGiaSuTinHoc24hThemeAttr(isFreePortalStudent ? { ...(currentUser || {}), freePortal: true } : currentUser)} className="cms-chat-shell">
      {/* ═══════ MAIN AREA ═══════ */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* ── Sidebar: Conversations ── */}
        <div className={`
          w-full md:w-[clamp(260px,36%,310px)] lg:w-[340px] xl:w-[370px] flex flex-col flex-shrink-0 min-w-0
          bg-[#F8FAFC] border-r border-slate-200
          ${activeConv ? 'hidden md:flex' : 'flex'}
        `}>
          {/* Search & Add Group */}
          <div className="cms-chat-search-sticky !bg-transparent !border-b-0 !pb-2">
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => {
                    window.setTimeout(() => setSearchFocused(false), 180);
                  }}
                  placeholder={isDewInbox ? 'Tìm giảng viên, nhóm lớp...' : 'Tìm họ, tên, tên đệm, SĐT...'}
                  className="w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-medium text-slate-700 placeholder:text-slate-400 shadow-xs outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200/60 transition"
                  autoComplete="off"
                  aria-label="Tìm kiếm danh bạ"
                  aria-autocomplete="list"
                  aria-expanded={searchFocused && contactSearchSuggestions.length > 0}
                />
                {searchFocused && search.trim() && contactSearchSuggestions.length > 0 && (
                  <ul
                    className="absolute left-0 right-0 top-full mt-1 z-50 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1"
                    role="listbox"
                  >
                    {contactSearchSuggestions.map((c) => (
                      <li key={c.id} role="option">
                        <button
                          type="button"
                          className="w-full text-left px-3 py-2 hover:bg-slate-100 transition-colors"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            selectConversation(c, { markMissedSeen: true });
                            setSearchFocused(false);
                          }}
                        >
                          <span className="block text-sm font-medium text-slate-800 truncate">
                            {formatDisplayName(c.user?.name) || 'Không rõ tên'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {currentUserRole !== 'student' && (
                <button
                  type="button"
                  onClick={() => setShowCreateGroup(true)}
                  className="dew-btn-white w-11 h-11 sm:w-11 sm:h-11 flex shrink-0 items-center justify-center rounded-full cursor-pointer text-red-600"
                  title="Tạo nhóm chat"
                  aria-label="Tạo nhóm chat"
                >
                  <Plus size={20} strokeWidth={2.5} />
                </button>
              )}
            </div>

            {/* Hàng Tabs (Pills) Phân loại danh bạ */}
            <div className="flex flex-nowrap items-center gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible py-1">
              {[
                { id: 'all', label: 'Tất cả' },
                currentUserRole === 'teacher'
                  ? { id: 'student', label: 'Học viên' }
                  : { id: 'teacher', label: 'Giảng viên' },
                { id: 'group', label: 'Nhóm' },
              ].map(tab => {
                const active = contactTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setContactTab(tab.id);
                      if (tab.id !== 'group') setInboxCourseFilter('all');
                    }}
                    className={active
                      ? 'rounded-full bg-red-600 border border-red-600 text-white min-h-[38px] px-4 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap'
                      : 'dew-btn-white min-h-[38px] px-4 py-2 text-xs sm:text-sm font-bold text-slate-600 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap'}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            {!isConnected && (
              <div
                className="mt-2 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
                role="status"
                aria-live="polite"
              >
                <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                <span>Đang kết nối lại để đồng bộ tin nhắn…</span>
              </div>
            )}
          </div>

          {/* Conversation list */}
          <div className={`relative z-0 isolate flex-1 min-h-0 overflow-y-auto px-3 py-2.5 overscroll-contain ${isDewInbox
            ? 'bg-transparent'
            : (currentUserRole === 'teacher' ? 'bg-[#F5F8FC] space-y-1' : 'bg-white space-y-1')
            }`}>
            {isSupportAgent ? (
              <SupportAiHandoffPanel
                onQueueChange={setHandoffQueue}
                onOpen={async (item) => {
                  setReplyMessage(null);
                  setActiveConv({
                    id: item.conversationId,
                    isAiHandoff: true,
                    user: {
                      id: item.userId,
                      name: item.userName || 'Người dùng',
                      role: item.userRole || 'student',
                    },
                  });
                  setAiHandoffSession(item);
                  try {
                    const res = await aiSupportAPI.claim(item.conversationId);
                    if (res?.success && res.data?.session) setAiHandoffSession(res.data.session);
                  } catch {
                    /* queue still opens thread */
                  }
                }}
              />
            ) : null}
            {(() => {
              const showPinnedDewAi = Boolean(
                (isDewInbox || currentUserRole === 'student')
                && contactTab === 'all'
                && inboxCourseFilter === 'all'
                && (!search.trim() || /ai|trợ lý|tro ly|dewskill|giasutinhoc|tin học|tin hoc|hỗ trợ|ho tro/i.test(search.trim())),
              );
              const showContactsSkeleton = !contactsLoaded && sortedConvs.length === 0;
              const displayedConvs = sortedConvs.slice(0, visibleConvCount);
              const unseenMissedConvs = ['student', 'teacher'].includes(currentUserRole)
                ? sortedConvs.filter((c) => Number(c.unseenMissedCount) > 0 && !c.isGroup)
                : [];
              const newestMissedConv = unseenMissedConvs[0] || null;
              const totalUnseenMissed = Number(callSummaries?.totalUnseenMissed) || 0;
              const listItems = (
                <>
                  {totalUnseenMissed > 0 && newestMissedConv ? (
                    <div
                      role="region"
                      aria-label="Thông báo cuộc gọi nhỡ"
                      className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50/90 px-3 py-2.5 shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => selectConversation(newestMissedConv, { markMissedSeen: true })}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                          <PhoneMissed size={15} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-extrabold text-red-700">
                            {totalUnseenMissed} cuộc gọi nhỡ chưa gọi lại
                          </span>
                          <span className="block truncate text-[11px] font-medium text-red-600/90">
                            {formatDisplayName(newestMissedConv.user?.name)}
                          </span>
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {resolveConversationCallTarget(newestMissedConv) ? (
                          <button
                            type="button"
                            onClick={(e) => handleCallbackConversation(newestMissedConv, e)}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-red-600 px-2.5 text-[11px] font-extrabold text-white hover:bg-red-700 transition cursor-pointer"
                          >
                            <Phone size={12} aria-hidden="true" />
                            <span>Gọi lại</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void markCallsSeen?.({ markAll: true });
                          }}
                          className="inline-flex h-8 items-center rounded-full border border-red-200 bg-white px-2 text-[11px] font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                          title="Đánh dấu đã xem cuộc gọi nhỡ"
                        >
                          Đã xem
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {showPinnedDewAi ? (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => { void handleOpenPinnedDewAi(); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void handleOpenPinnedDewAi();
                        }
                      }}
                      aria-label="Mở AI Tin Học Trực tuyến 24/7"
                      className={`flex items-center gap-3 px-3.5 py-3 transition-colors cursor-pointer ${!isDewInbox ? 'rounded-2xl border border-slate-200/90 shadow-xs mb-1.5 ' : ''}${activeConv?.isAiSupport
                        ? 'bg-slate-100'
                        : 'bg-white hover:bg-slate-50'
                        }`}
                    >
                      <div className="relative shrink-0 isolate">
                        <AiRobotAvatar size={44} className="relative z-[1] shadow-xs" />
                        <span
                          className="absolute -bottom-0.5 -right-1 z-[2] px-1.5 h-4 rounded border border-slate-200 bg-white text-slate-900 text-[9px] font-black leading-none flex items-center justify-center shadow-xs"
                        >
                          AI
                        </span>
                        <span
                          className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white z-[3]"
                          title="Trực tuyến 24/7"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex-1 min-w-0 text-left">
                        <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                          <h4 className="font-bold text-[#1E293B] text-[15px] leading-snug truncate">
                            AI Tin Học
                          </h4>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                            <span>Trực tuyến 24/7</span>
                          </span>
                        </div>
                        <p className="text-[12.5px] font-medium text-slate-500 truncate">
                          {openingDewAi ? 'Đang kết nối Trợ lý AI...' : 'Giải đáp bài tập, Office, MOS & LMS tức thì'}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  {showContactsSkeleton ? (
                    <div className="space-y-2 py-1" aria-busy="true" aria-label="Đang tải danh bạ">
                      {[0, 1, 2, 3].map((idx) => (
                        <div key={idx} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-3.5 py-3 animate-pulse">
                          <div className="h-11 w-11 shrink-0 rounded-full bg-slate-200/80" />
                          <div className="flex-1 space-y-2">
                            <div className="h-3.5 w-2/3 rounded bg-slate-200/80" />
                            <div className="h-3 w-1/2 rounded bg-slate-100" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {displayedConvs.map(conv => {
                    const isGroup = Boolean(
                      conv.isGroup
                      || String(conv.id || '').startsWith('group_')
                      || String(conv.user?.role || '').toLowerCase() === 'group'
                      || (groups || []).some((g) => String(g._id || g.id) === String(conv.user?.id))
                    );
                    const convAvatarSrc = isDewInbox
                      ? resolveDewInboxAvatarUrl(conv.user)
                      : resolveAvatarUrl(conv.user);
                    const peerOnline = !isGroup && isUserOnline(conv.user.id);
                    return (
                      <div
                        key={conv.id}
                        onClick={() => selectConversation({ ...conv, isGroup }, { markMissedSeen: true })}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectConversation({ ...conv, isGroup }, { markMissedSeen: true });
                          }
                        }}
                        className={isDewInbox
                          ? `group flex items-center gap-3 px-3.5 py-3 transition-colors cursor-pointer ${activeConv?.id === conv.id ? 'bg-slate-100' : 'bg-white hover:bg-slate-50/80'
                          }`
                          : `cms-chat-conv-row group border border-slate-100 bg-white shadow-sm ${activeConv?.id === conv.id ? 'cms-chat-conv-row-active' : 'hover:bg-gray-50'}`}
                      >
                        <div className="relative shrink-0 isolate">
                          <div className={`${isDewInbox ? 'w-11 h-11' : 'w-12 h-12 sm:w-[52px] sm:h-[52px]'} rounded-full flex items-center justify-center text-white text-sm font-semibold relative z-[1] overflow-hidden ${isGroup ? 'cms-chat-group-badge bg-indigo-600' : 'bg-white ring-2 shadow-sm ' + (
                            conv.user.role === 'teacher' ? 'ring-amber-400/80'
                              : conv.user.role === 'student' ? 'ring-sky-400/80'
                                : String(conv.user.adminRole || '').toUpperCase() === 'SUPPORT' ? 'ring-blue-400/80'
                                  : conv.user.role === 'admin' ? 'ring-rose-400/80'
                                    : 'ring-slate-300'
                          )
                            }`}>
                            {isGroup ? (
                              isRealAvatar(conv.user?.avatar) ? (
                                <img
                                  src={resolveMediaUrl(conv.user.avatar)}
                                  alt={conv.user.name || ''}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Users size={20} />
                              )
                            ) : (
                              <img
                                src={convAvatarSrc}
                                alt={conv.user.name || ''}
                                loading="lazy"
                                decoding="async"
                                className={`w-full h-full object-cover ${isRealAvatar(conv.user?.avatar) ? 'cms-fm-avatar--photo' : ''}`}
                                onError={(e) => {
                                  const el = e.currentTarget;
                                  if (el.dataset.fallback === '1') return;
                                  el.dataset.fallback = '1';
                                  el.src = resolveAvatarUrl({ ...conv.user, avatar: '' });
                                }}
                              />
                            )}
                          </div>
                          {!isGroup && (
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 z-[2] text-[8px] px-1 min-w-[18px] h-4 rounded-md font-black leading-none flex items-center justify-center shadow-sm border border-white ${conv.user.role === 'teacher' ? 'bg-amber-700 text-white'
                                : conv.user.role === 'student' ? 'bg-sky-700 text-white'
                                  : String(conv.user.adminRole || '').toUpperCase() === 'SUPPORT' ? 'bg-blue-600 text-white'
                                    : String(conv.user.adminRole || '').toUpperCase() === 'STAFF' || conv.user.role === 'staff' ? 'bg-slate-600 text-white'
                                    : conv.user.role === 'admin' ? 'bg-rose-600 text-white'
                                      : 'bg-slate-600 text-white'
                                }`}
                            >
                              {conv.user.role === 'teacher' ? 'GV' : conv.user.role === 'student' ? 'HV' : (
                                String(conv.user.adminRole || '').toUpperCase() === 'SUPPORT'
                                  ? 'HT'
                                  : String(conv.user.adminRole || '').toUpperCase() === 'STAFF' || conv.user.role === 'staff'
                                    ? 'NV'
                                    : 'AD'
                              )}
                            </span>
                          )}
                          {!isGroup && peerOnline && (
                            <span
                              className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white z-[3] shadow-sm"
                              title="Đang online"
                              aria-label="Đang online"
                            />
                          )}
                        </div>
                        <div className="flex-1 text-left min-w-0 pr-1">
                          <div className="flex justify-between items-center gap-2 mb-0.5">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <h4 className={`truncate text-[#1E293B] ${isDewInbox ? 'font-bold text-[15px]' : 'font-semibold text-base'}`}>
                                {formatDisplayName(conv.user.name)}
                              </h4>
                              {isGroup && (conv.groupType === 'dewskill_class' || conv.dewskillClassId) && (
                                <span className="shrink-0 text-[9px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-full">
                                  Nhóm lớp
                                </span>
                              )}
                              {pinnedConversationIds.has(String(conv.id)) && (
                                <Pin size={12} className="shrink-0 rotate-45 text-blue-600" aria-label="Cuộc trò chuyện đã ghim" />
                              )}
                              {!isGroup && (
                                <span
                                  className={`shrink-0 w-2 h-2 rounded-full ${peerOnline ? (isDewInbox ? 'bg-red-600' : 'bg-emerald-500') : 'bg-[#CBD5E1]'}`}
                                  title={peerOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                                  aria-label={peerOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <div className="relative" data-conv-options-root={conv.id}>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowConvOptions((current) => (current === conv.id ? null : conv.id));
                                  }}
                                  aria-label="Tùy chọn cuộc trò chuyện"
                                  aria-expanded={showConvOptions === conv.id}
                                  className={isDewInbox
                                    ? 'w-8 h-8 rounded-full bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer'
                                    : 'text-slate-400 hover:text-slate-700 bg-white shadow-sm border border-slate-200 opacity-100 transition-opacity p-1 rounded-lg hover:bg-slate-50 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100'}
                                  title="Tùy chọn"
                                >
                                  <MoreHorizontal size={15} />
                                </button>
                                {showConvOptions === conv.id && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute right-0 top-full z-[100] mt-1.5 flex min-w-52 flex-col gap-1 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-[0_12px_30px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5 animate-in fade-in zoom-in-95 duration-100"
                                  >
                                    <button
                                      type="button"
                                      disabled={pinningConversationId === String(conv.id)}
                                      aria-pressed={pinnedConversationIds.has(String(conv.id))}
                                      onClick={(e) => {
                                        setShowConvOptions(null);
                                        toggleConversationPin(e, conv);
                                      }}
                                      className="flex min-h-10 items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
                                    >
                                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                        {pinnedConversationIds.has(String(conv.id)) ? <PinOff size={14} /> : <Pin size={14} />}
                                      </span>
                                      <span>{pinnedConversationIds.has(String(conv.id)) ? 'Bỏ ghim cuộc trò chuyện' : 'Ghim cuộc trò chuyện'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        setShowConvOptions(null);
                                        handleHideConversation(e, conv.id);
                                      }}
                                      className="flex min-h-10 items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-bold text-red-600 transition-colors hover:bg-red-50"
                                    >
                                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500">
                                        <EyeOff size={14} />
                                      </span>
                                      <span>Ẩn trò chuyện</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                              {!isDewInbox && (
                                <span className="text-xs text-slate-400 font-medium tabular-nums">
                                  {formatTime(
                                    toValidActivityDate(conv.lastTime)
                                    || (!conv.isGroup && lastSeenUsers?.[String(conv.user?.id)])
                                    || null,
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 overflow-hidden">
                            <p className={`text-[13px] truncate flex-1 min-w-0 flex items-center gap-1 ${(conv.unseenMissedCount > 0 || conv.lastActivityIsRedCall)
                              ? 'text-red-600 font-bold'
                              : conv.unread > 0
                                ? 'text-slate-900 font-bold border-l-[3px] border-red-600 pl-1.5'
                                : 'text-slate-500 font-medium'
                              }`}>
                              {conv.lastActivityType === 'call' ? (
                                conv.lastActivityIsMissed
                                  ? <PhoneMissed size={13} className="shrink-0 text-red-600" aria-hidden="true" />
                                  : conv.lastActivityIsRedCall
                                    ? <PhoneOff size={13} className="shrink-0 text-red-600" aria-hidden="true" />
                                    : <Phone size={13} className="shrink-0 text-green-600" aria-hidden="true" />
                              ) : null}
                              <span className="truncate">
                                {conv.unseenMissedCount > 0 && conv.lastActivityType !== 'call'
                                  ? `Cuộc gọi nhỡ · ${conv.lastMessage || 'Bắt đầu cuộc trò chuyện'}`
                                  : (conv.lastMessage || 'Bắt đầu cuộc trò chuyện')}
                              </span>
                            </p>
                            {currentUserRole === 'admin' && conv.user.phone && (
                              <a
                                href={`https://zalo.me/${conv.user.phone.replace(/\s+/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="shrink-0 transition-opacity hover:opacity-90 cursor-pointer"
                                title="Chat Zalo"
                              >
                                <span className="inline-flex items-center bg-brand-zalo text-white text-[9px] font-black px-1.5 py-0.5 rounded-sm tracking-wide">Zalo</span>
                              </a>
                            )}
                            {(conv.unseenMissedCount > 0 || (conv.lastActivityIsMissed && conv.lastActivityType === 'call')) && resolveConversationCallTarget(conv) ? (
                              <button
                                type="button"
                                onClick={(e) => handleCallbackConversation(conv, e)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-600 hover:bg-red-600 hover:text-white transition cursor-pointer"
                                title={`Gọi lại cho ${formatDisplayName(conv.user?.name)}`}
                                aria-label={`Gọi lại cho ${formatDisplayName(conv.user?.name)}`}
                              >
                                <Phone size={10} aria-hidden="true" />
                                <span>Gọi lại</span>
                              </button>
                            ) : null}
                            {conv.unread > 0 && (
                              <div className="flex gap-1 items-center shrink-0">
                                <span className="px-1.5 py-0.5 min-w-[20px] text-center bg-red-600 rounded-full text-white text-[10px] font-extrabold shadow-xs">
                                  {conv.unseenMissedCount > 0
                                    ? (conv.unread > 1 ? `Nhỡ · ${conv.unread}` : 'Nhỡ')
                                    : (conv.unread > 99 ? '99+' : conv.unread)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {sortedConvs.length > visibleConvCount ? (
                    <div className="pt-2 pb-1 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleConvCount((n) => n + 60)}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-xs hover:bg-slate-50 transition"
                      >
                        Xem thêm liên hệ (còn {sortedConvs.length - visibleConvCount})
                      </button>
                    </div>
                  ) : null}
                </>
              );

              if (isDewInbox) {
                if (!showPinnedDewAi && sortedConvs.length === 0) {
                  return (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                      <p className="text-sm font-bold text-slate-700">
                        {contactTab === 'group' ? 'Chưa có nhóm theo lớp' : 'Chưa có liên hệ phù hợp'}
                      </p>
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {contactTab === 'group'
                          ? 'Admin hoặc Giảng viên sẽ tạo và thêm tài khoản GiaSuTinHoc24h của bạn vào nhóm lớp.'
                          : 'Thử từ khóa khác hoặc chọn mục Tất cả để trò chuyện cùng AI Tin Học.'}
                      </p>
                    </div>
                  );
                }
                return (
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.05)] divide-y divide-slate-100 overflow-visible [&>*:first-child]:rounded-t-2xl [&>*:last-child]:rounded-b-2xl">
                    {listItems}
                  </div>
                );
              }
              return listItems;
            })()}
          </div>
        </div>

        {/* ── Chat Area ── */}
        <div className={`flex-1 flex flex-col bg-[#F8FAFC] min-w-0 ${!activeConv ? 'hidden md:flex' : 'flex'} relative`}>
          {!activeConv ? (
            /* Empty state */
            <div className="flex-1 flex items-center justify-center p-8 bg-white/50 backdrop-blur-sm">
              <div className="text-center animate-in fade-in zoom-in duration-500">
                <div className="mb-6 relative inline-block">
                  <div className="absolute inset-0 bg-blue-100 rounded-full blur-2xl opacity-20 animate-pulse" />
                  <div className="relative w-24 h-24 bg-white rounded-[32px] shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] border border-slate-100 flex items-center justify-center">
                    <MessageCircle size={40} className="text-blue-500" />
                  </div>
                  <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-emerald-500 rounded-2xl flex items-center justify-center text-white shadow-lg border-2 border-white rotate-12">
                    <CheckCircle2 size={20} />
                  </div>
                </div>
                <h3 className="text-slate-900 font-black text-xl mb-2">Trung tâm Tin học & Công nghệ</h3>
                <p className="text-slate-500 font-bold max-w-sm mx-auto text-[14px] leading-relaxed">
                  Chọn một cuộc trò chuyện từ danh sách bên trái để bắt đầu thảo luận hoặc gửi tài liệu.
                </p>
                <div className="mt-8 flex flex-wrap gap-3 justify-center">
                  {['admin', 'staff'].includes(currentUserRole) && !(isSupportAgent && !currentUser?.branchId) ? (
                    <>
                      <button
                        onClick={() => setBroadcastConfig({ targetRole: 'admin', label: 'Kênh Admin' })}
                        className="px-4 py-2 bg-white hover:bg-slate-50 rounded-2xl text-[10px] font-black text-slate-600  tracking-widest border border-slate-100 shadow-sm transition-all active:scale-95"
                      >
                        <Megaphone size={14} className="mr-1.5 inline-block align-[-2px]" aria-hidden="true" />Gửi toàn bộ Admin
                      </button>
                      <button
                        onClick={() => setBroadcastConfig({ targetRole: 'teacher', label: 'Giảng viên' })}
                        className="px-4 py-2 bg-white hover:bg-slate-50 rounded-2xl text-[10px] font-black text-slate-600  tracking-widest border border-slate-100 shadow-sm transition-all active:scale-95"
                      >
                        <Megaphone size={14} className="mr-1.5 inline-block align-[-2px]" aria-hidden="true" />Gửi toàn bộ Giảng viên
                      </button>
                      {!isHighAdmin ? (
                        <button
                          onClick={() => setBroadcastConfig({ targetRole: 'student', label: 'Học viên' })}
                          className="px-4 py-2 bg-white hover:bg-slate-50 rounded-2xl text-[10px] font-black text-slate-600  tracking-widest border border-slate-100 shadow-sm transition-all active:scale-95"
                        >
                          <Megaphone size={14} className="mr-1.5 inline-block align-[-2px]" aria-hidden="true" />Gửi toàn bộ Học viên
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="px-3 py-1.5 bg-white rounded-xl text-[10px] font-black text-slate-400  tracking-widest border border-slate-100 shadow-sm">Kênh Admin</span>
                      <span className="px-3 py-1.5 bg-white rounded-xl text-[10px] font-black text-slate-400  tracking-widest border border-slate-100 shadow-sm">Giảng viên</span>
                      <span className="px-3 py-1.5 bg-white rounded-xl text-[10px] font-black text-slate-400  tracking-widest border border-slate-100 shadow-sm">Học viên</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="cms-chat-header">
                <div className="flex items-center gap-2 md:gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      userClosedDesktopConvRef.current = true;
                      hasAutoSelected.current = true;
                      setShowPeerInfo(false);
                      setShowGroupInfo(false);
                      setShowMessageSearch(false);
                      setActiveConv(null);
                    }}
                    className="md:hidden shrink-0 w-10 h-10 flex items-center justify-center hover:bg-gray-100 rounded-xl text-slate-700 transition-colors cursor-pointer"
                    aria-label="Quay lại danh sách"
                  >
                    <ChevronLeft size={22} />
                  </button>
                  <div
                    onClick={openConversationInfo}
                    data-chat-popup
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 md:gap-3 rounded-xl transition-colors hover:bg-slate-50"
                    title="Xem thông tin và tìm tin nhắn"
                  >
                  <button
                    type="button"
                    aria-label="Thông tin và tìm tin nhắn"
                    className="relative shrink-0 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                  >
                    <div className={`w-11 h-11 rounded-full flex items-center justify-center text-white text-xs font-semibold overflow-hidden ring-2 ring-white ${activeConv.isAiSupport
                      ? 'shadow-xs'
                      : activeConv.isGroup
                        ? 'cms-chat-group-badge bg-indigo-600'
                        : 'bg-white shadow-sm'
                      }`}>
                      {activeConv.isAiSupport ? (
                        <AiRobotAvatar size={44} ringClass="" />
                      ) : activeConv.isGroup ? (
                        isRealAvatar(activeConv.user?.avatar) ? (
                          <img
                            src={resolveMediaUrl(activeConv.user.avatar)}
                            alt={activeConv.user.name || ''}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Users size={18} />
                        )
                      ) : (
                        <img
                          src={isDewInbox ? resolveDewInboxAvatarUrl(activeConv.user) : resolveAvatarUrl(activeConv.user)}
                          alt={activeConv.user.name || ''}
                          className={`w-full h-full object-cover ${isRealAvatar(activeConv.user?.avatar) ? 'cms-fm-avatar--photo' : ''}`}
                          onError={(e) => {
                            const el = e.currentTarget;
                            if (el.dataset.fallback === '1') return;
                            el.dataset.fallback = '1';
                            el.src = resolveAvatarUrl({ ...activeConv.user, avatar: '' });
                          }}
                        />
                      )}
                    </div>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button type="button" className="min-w-0 cursor-pointer truncate text-left font-semibold text-slate-900 text-[15px] xl:text-base focus-visible:outline-none focus-visible:underline">{formatDisplayName(activeConv.user.name)}</button>
                      {activeConv.isAiSupport && (
                        <span className="hidden shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-700 sm:inline-flex">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                          <span className="whitespace-nowrap">
                            {aiSupportStatus === AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT
                              ? 'Đang chờ nhân viên'
                              : aiSupportStatus === AI_SUPPORT_STATUS.SUPPORT_ACTIVE
                                ? 'Nhân viên đang hỗ trợ'
                                : 'Trực tuyến 24/7'}
                          </span>
                        </span>
                      )}
                      {activeConv.user.branchCode && (
                        <span className="hidden sm:inline-flex shrink-0 bg-slate-100 text-slate-700 text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-sm whitespace-nowrap">
                          Cơ sở: {activeConv.user.branchCode}
                        </span>
                      )}
                      {currentUserRole === 'admin' && activeConv.user.phone && (
                        <a
                          href={`https://zalo.me/${(activeConv.user.branchPhone || activeConv.user.phone).replace(/\s+/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0 hover:scale-110 transition-transform cursor-pointer"
                          title="Chat Zalo"
                        >
                          <span className="bg-brand-zalo text-white text-[10px] font-black px-2 py-0.5 rounded shadow-sm tracking-wide">Zalo</span>
                        </a>
                      )}

                    </div>
                    <p className="text-xs text-slate-500 font-medium truncate">
                      {activeConv.isAiSupport
                        ? 'Giải đáp bài tập, Office, MOS & LMS tức thì'
                        : activeConv.isGroup
                          ? (() => {
                            const memberCount = Array.isArray(activeGroupObj?.participants)
                              ? activeGroupObj.participants.length
                              : (Array.isArray(activeConv.participants) ? activeConv.participants.length : 0);
                            return memberCount > 0 ? `${memberCount} thành viên` : 'Nhóm trò chuyện';
                          })()
                          : getUserStatusText(activeConv.user.id, isUserOnline(activeConv.user.id))}
                    </p>
                  </div>
                  </div>
                </div>
                {activeConv.isAiSupport ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE ? (
                      <button
                        type="button"
                        disabled={aiSupportActionBusy}
                        onClick={() => { void handleEscalateDewAi(); }}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                        title="Chuyển sang nhân viên hỗ trợ trực tiếp"
                      >
                        <span>Gặp nhân viên</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={aiSupportActionBusy}
                      onClick={() => { void handleResetDewAi(); }}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      title="Bắt đầu phiên hỏi AI mới"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      <span className="hidden sm:inline md:hidden xl:inline whitespace-nowrap">Phiên mới</span>
                    </button>
                  </div>
                ) : null}
                {canShowClassroomButton && (
                  isClassTime && classroomJoin.url ? (
                    <a
                      href={classroomJoin.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`cms-inbox-classroom-button inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-2.5 text-xs font-bold text-white transition-colors hover:bg-red-700 sm:px-3 ${isClassTime ? 'is-live' : ''}`}
                      aria-label={isClassTime ? 'Lớp học đang diễn ra, vào lớp ngay' : 'Vào lớp học ngay'}
                      title={isClassTime ? 'Buổi học đang diễn ra. Bấm để vào lớp Meet' : 'Vào lớp học ngay'}
                    >
                      {isClassTime && <span className="cms-inbox-classroom-live-dot" aria-hidden="true" />}
                      <Video size={16} aria-hidden="true" />
                      <span className="hidden sm:inline md:hidden xl:inline whitespace-nowrap">{isClassTime ? 'Vào lớp học' : 'Vào lớp học ngay'}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-10 shrink-0 cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-opacity sm:px-3 border-slate-200 bg-slate-50 text-slate-400 opacity-70"
                      aria-label={isClassTime ? 'Lớp học đang diễn ra nhưng chưa có link' : 'Lớp học chưa đến giờ'}
                      title={isClassTime ? 'Buổi học đang diễn ra nhưng chưa có link lớp' : 'Lớp học chưa đến giờ'}
                    >
                      <Video size={16} aria-hidden="true" />
                      <span className="hidden sm:inline md:hidden xl:inline whitespace-nowrap">{isClassTime ? 'Vào lớp học ngay' : 'Sắp đến giờ học'}</span>
                    </button>
                  )
                )}
                {pendingAttendanceSchedule ? (
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('cms:open-student-attendance-confirm', {
                        detail: { scheduleId: entityId(pendingAttendanceSchedule) },
                      }));
                    }}
                    data-chat-popup
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-100 sm:px-3"
                    aria-label="Mở xác nhận điểm danh"
                    title="Xác nhận điểm danh buổi học"
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span className="hidden sm:inline md:hidden xl:inline whitespace-nowrap">Điểm danh</span>
                  </button>
                ) : null}
                {canCallActiveConversation && !conversationReadOnly ? (
                  <button
                    type="button"
                    onClick={(e) => handleCallbackConversation(activeConv, e)}
                    className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    aria-label="Gọi thoại"
                    title="Gọi thoại"
                  >
                    <Phone size={18} />
                  </button>
                ) : null}
                {activeConv.isGroup && (() => {
                  const groupIdStr = activeConv.id.replace('group_', '');
                  const groupObj = groups?.find(g => String(g._id) === groupIdStr || String(g.id) === groupIdStr);
                  const participantsList = Array.isArray(groupObj?.participants)
                    ? groupObj.participants
                    : (Array.isArray(activeConv.participants) ? activeConv.participants : []);
                  const isCreator = Boolean(
                    groupObj
                    && (
                      String(groupObj.createdBy?.userId) === String(currentUserId)
                      || (isSuperAdmin && String(groupObj.createdBy?.userId) === 'admin')
                    ),
                  );
                  const canAddMembers = Boolean(
                    isCreator
                    || isSuperAdmin
                    || isHighAdmin
                    || (groupObj?.groupType === 'dewskill_class' && currentUserRole !== 'student')
                  );
                  return (
                    <div className="relative h-10 w-0">
                      {showGroupInfo && (
                        <div
                          data-chat-popup
                          onMouseDown={(event) => event.stopPropagation()}
                          className="cms-compact-popup absolute right-0 top-11 z-40 max-h-[min(68vh,26rem)] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-xl"
                        >
                          <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                            <div className="flex items-center gap-1.5">
                              <Users size={15} className="text-slate-700" />
                              <h3 className="text-[13px] font-black text-slate-800">
                                Thành viên nhóm ({participantsList.length})
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowGroupInfo(false)}
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                              aria-label="Đóng"
                            >
                              <X size={14} />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setShowGroupInfo(false); setShowMessageSearch(true); }}
                            className="mb-2 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-slate-100 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200"
                          >
                            <Search size={16} aria-hidden="true" />
                            <span>Tìm kiếm tin nhắn</span>
                          </button>
                          <div className="space-y-2">
                            {participantsList.map((member) => {
                              const mRole = String(member?.role || 'student').toLowerCase();
                              const mAdminRole = String(member?.adminRole || '').toUpperCase();
                              const mAvatarSrc = (isDewInbox ? resolveDewInboxAvatarUrl : resolveAvatarUrl)({
                                id: member?.userId,
                                name: member?.name,
                                role: mRole,
                                adminRole: mAdminRole || null,
                                avatar: member?.avatar || '',
                              });
                              const mRoleLabel = mRole === 'admin'
                                ? (mAdminRole === 'HIGH_ADMIN' ? 'Admin cấp cao' : 'Admin')
                                : mRole === 'staff'
                                  ? (mAdminRole === 'SUPPORT' ? 'Hỗ trợ' : 'Nhân viên')
                                  : mRole === 'teacher'
                                    ? 'Giảng viên'
                                    : 'Học viên';
                              return (
                                <div key={String(member?.userId || member?.name)} className="flex items-center gap-2.5 rounded-xl bg-slate-50/90 px-2.5 py-2">
                                  <img
                                    src={mAvatarSrc}
                                    alt={member?.name || ''}
                                    className="h-8 w-8 shrink-0 rounded-full border border-slate-200 bg-white object-cover"
                                    onError={(e) => {
                                      e.currentTarget.onerror = null;
                                      e.currentTarget.src = resolveAvatarUrl({ name: member?.name || '', avatar: '' });
                                    }}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-[12px] font-bold text-slate-800">{formatDisplayName(member?.name || 'Thành viên')}</p>
                                    <p className="text-[10px] font-semibold text-slate-500">
                                      {String(member?.userId) === String(groupObj?.createdBy?.userId) ? `Người tạo · ${mRoleLabel}` : mRoleLabel}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="mt-3 grid gap-2">
                            {canAddMembers && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowGroupInfo(false);
                                  setSelectedParticipants([]);
                                  setMemberSearch('');
                                  setShowAddMemberModal(true);
                                }}
                                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-blue-50 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                              >
                                <UserPlus size={16} aria-hidden="true" />
                                <span>Thêm thành viên</span>
                              </button>
                            )}
                            {(isCreator || isSuperAdmin) ? (
                              <button
                                type="button"
                                onClick={() => { setShowGroupInfo(false); setGroupToDelete(groupIdStr); }}
                                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-red-50 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100"
                              >
                                <Trash2 size={16} aria-hidden="true" />
                                <span>Xóa nhóm</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => { setShowGroupInfo(false); setGroupToLeave(groupIdStr); }}
                                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-orange-50 text-sm font-semibold text-orange-600 transition-colors hover:bg-orange-100"
                              >
                                <LogOut size={16} aria-hidden="true" />
                                <span>Rời nhóm</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
                {activeConv.isAiHandoff ? (
                  (() => {
                    const isResolved = aiHandoffSession?.status === 'SUPPORT_RESOLVED';
                    return (
                      <button
                        type="button"
                        disabled={isResolved}
                        onClick={async () => {
                          if (isResolved) return;
                          try {
                            const res = await aiSupportAPI.resolve(activeConv.id);
                            if (!res?.success) throw new Error(res?.message || 'Không đóng được');
                            setAiHandoffSession(res.data?.session || null);
                            toast.success('Đã đánh dấu xử lý xong');
                            // Đã kết thúc yêu cầu hỗ trợ: quay về danh bạ thay vì giữ
                            // người dùng trong cuộc hội thoại AI đã đóng.
                            setActiveConv(null);
                            setPinnedMessageObj(null);
                          } catch (err) {
                            toast.error(err.message || 'Không đóng được yêu cầu');
                          }
                        }}
                        className={`flex shrink-0 items-center justify-center px-3 h-9 rounded-xl text-[10px] font-black  tracking-wide ${isResolved
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                          }`}
                        title={isResolved ? 'Yêu cầu đã được xử lý' : 'Xử lý xong yêu cầu'}
                      >
                        {isResolved ? 'Đã xử lý' : 'Xử lý xong'}
                      </button>
                    );
                  })()
                ) : null}
              </div>

              {showMessageSearch && (
                <div data-chat-popup className="shrink-0 border-b border-slate-200 bg-white px-3 py-2 shadow-sm">
                  <div className="flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
                    <Search size={16} className="shrink-0 text-slate-400" />
                    <input
                      type="search"
                      value={messageSearch}
                      onChange={(event) => setMessageSearch(event.target.value)}
                      placeholder="Tìm trong tin nhắn cũ..."
                      className="min-w-0 flex-1 bg-transparent py-2 text-sm text-slate-700 outline-none"
                      autoFocus
                    />
                    {messageSearch.trim() && (
                      <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                        {displayedMessages.length} kết quả
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => { setMessageSearch(''); setShowMessageSearch(false); }}
                      className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-200"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}

              {pinnedMessageObj && (() => {
                const pinnedSchedule = resolveScheduleMessagePayload(pinnedMessageObj);
                const pinnedIsAiSupportMessage = isAiAutoReplyMessage(pinnedMessageObj)
                  || String(pinnedMessageObj.senderId || '') === 'ai_support'
                  || isAiSupportConversationId(activeConv?.id);
                return (
                  <div
                    onClick={() => {
                      const el = document.getElementById(`msg-${pinnedMessageObj.id || pinnedMessageObj._id}`);
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        el.classList.add('animate-pulse', 'bg-blue-50/50');
                        setTimeout(() => el.classList.remove('animate-pulse', 'bg-blue-50/50'), 2000);
                      }
                    }}
                    className={`mx-3 mt-2 px-4 py-2.5 cursor-pointer transition-colors rounded-xl flex items-center justify-between gap-3 shadow-sm relative group overflow-hidden shrink-0 ${pinnedSchedule
                      ? 'bg-violet-50/70 hover:bg-violet-50 border border-violet-100/80'
                      : 'bg-blue-50/50 hover:bg-blue-50 border border-blue-100/50'
                      }`}>
                    <div className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-xl ${pinnedSchedule ? 'bg-violet-500' : 'bg-blue-400'}`}></div>
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${pinnedSchedule ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-600'
                        }`}>
                        {pinnedSchedule ? <Calendar size={12} /> : <Pin size={12} className="rotate-45" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-[10px] font-bold  tracking-widest mb-0.5 ${pinnedSchedule ? 'text-violet-800' : 'text-blue-800'
                          }`}>
                          {pinnedSchedule ? 'Lịch học đã ghim' : 'Tin nhắn đã ghim'}
                        </p>
                        <p className="text-xs text-slate-700 font-medium truncate">
                          {pinnedSchedule
                            ? [
                              [pinnedSchedule.weekday, pinnedSchedule.dateLabel].filter(Boolean).join(' · '),
                              pinnedSchedule.startTime && pinnedSchedule.endTime
                                ? `${pinnedSchedule.startTime}–${pinnedSchedule.endTime}`
                                : '',
                              pinnedSchedule.course,
                            ].filter(Boolean).join(' · ') || pinnedMessageObj.content
                            : (pinnedMessageObj.messageType === 'system' ? pinnedMessageObj.content
                              : (isImageMessage(pinnedMessageObj) ? '[Hình ảnh] ' + attachmentCaption(pinnedMessageObj)
                                : pinnedMessageObj.messageType === 'file' ? '[Tệp đính kèm]' : pinnedMessageObj.content))}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {pinnedSchedule ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSchedulePreview(pinnedSchedule);
                          }}
                          className="w-7 h-7 flex items-center justify-center rounded-lg text-violet-600 hover:bg-white transition-colors shadow-sm"
                          title="Xem chi tiết lịch"
                          aria-label="Xem chi tiết lịch"
                        >
                          <Calendar size={14} />
                        </button>
                      ) : null}
                      {!pinnedIsAiSupportMessage && !conversationReadOnly && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePinMessage(pinnedMessageObj.id || pinnedMessageObj._id);
                          }}
                          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-white transition-colors opacity-0 group-hover:opacity-100 shrink-0 shadow-sm"
                          title="Bỏ ghim"
                        >
                          <PinOff size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {showHandoffSummaryPanel ? (
                <div className="mx-3 mt-2 mb-0 px-3 py-2 rounded-xl bg-amber-50 border border-amber-100 text-[11px] text-amber-950 leading-snug">
                  <p className="font-black  tracking-wide text-amber-800 mb-1">Tóm tắt cho Support (nội bộ)</p>
                  {handoffSummaryParts.head ? (
                    <p className="whitespace-pre-wrap">{handoffSummaryParts.head}</p>
                  ) : null}
                  {priorAiMessages.length > 0 || handoffSummaryParts.transcript ? (
                    <button
                      type="button"
                      onClick={() => setShowPriorAiThread((v) => !v)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-black  tracking-wide text-amber-800 hover:text-amber-950"
                    >
                      <ChevronDown size={14} className={`transition-transform ${showPriorAiThread ? 'rotate-180' : ''}`} />
                      {showPriorAiThread ? 'Thu gọn' : 'Xem lịch sử AI'}
                      {!showPriorAiThread && priorAiMessages.length > 0
                        ? ` (${priorAiMessages.length} tin với Trợ lý AI)`
                        : ''}
                    </button>
                  ) : null}
                  {showPriorAiThread && (priorAiMessages.length > 0 || handoffSummaryParts.transcript) ? (
                    <div className="cms-handoff-transcript mt-1.5 border-t border-amber-100 pt-1.5">
                      <p className="font-bold mb-1.5">Hội thoại với Trợ lý AI:</p>
                      {priorAiMessages.length > 0 ? (
                        <ul className="space-y-2">
                          {priorAiMessages.map((msg) => {
                            const isAi = String(msg.senderId) === AI_SUPPORT_PEER.id;
                            return (
                              <li key={msg.id} className="rounded-lg bg-white/60 border border-amber-100/80 px-2 py-1.5">
                                <p className="text-[10px] font-black  tracking-wide text-amber-800 mb-0.5">
                                  {isAi ? 'Trợ lý AI' : (msg.senderName || 'Học viên / Giảng viên')}
                                </p>
                                <div className="whitespace-pre-wrap break-words text-[11px] leading-snug">
                                  <MessageRichText text={msg.content} mine={false} />
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="whitespace-pre-wrap">{handoffSummaryParts.transcript}</p>
                      )}
                    </div>
                  ) : null}
                  {handoffSummaryParts.footer ? (
                    <p className="mt-1.5 text-amber-800/80 italic">{handoffSummaryParts.footer}</p>
                  ) : (
                    <p className="mt-1.5 text-amber-800/80 italic">
                      Cần Support xem lại lịch sử trên và tiếp tục hỗ trợ, không hỏi lại từ đầu.
                    </p>
                  )}
                </div>
              ) : null}

              {/* Messages */}
              <div className="cms-chat-messages">
                {activeConv.isAiHandoff && aiHistorySplit.hiddenCount > 0 && !showHandoffSummaryPanel ? (
                  <div className="flex justify-center py-2">
                    <button
                      type="button"
                      onClick={() => setShowPriorAiThread((v) => !v)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 hover:bg-slate-200"
                    >
                      <ChevronDown size={14} className={`transition-transform ${showPriorAiThread ? 'rotate-180' : ''}`} />
                      {showPriorAiThread ? 'Thu gọn lịch sử AI' : `Hiển thị thêm ${aiHistorySplit.hiddenCount} tin nhắn với Trợ lý AI`}
                    </button>
                  </div>
                ) : null}
                {displayedMessages.map((msg, index) => {
                  const messageDate = getMessageDateInfo(msg.time);
                  const previousMessage = index > 0 ? displayedMessages[index - 1] : null;
                  const previousMessageDate = index > 0
                    ? getMessageDateInfo(previousMessage?.time)
                    : null;
                  const showDateDivider = messageDate && messageDate.key !== previousMessageDate?.key;
                  const dateDivider = showDateDivider ? (
                    <div className="my-2 flex justify-center px-2" aria-label={messageDate.label}>
                      <span className="rounded-lg bg-slate-500 px-2.5 py-1 text-[11px] font-bold text-white">
                        {messageDate.label}
                      </span>
                    </div>
                  ) : null;
                  if (msg.callEvent) {
                    const call = msg.callEvent;
                    const missed = isMissedCall(call);
                    const isRed = isRedCallStatus(call);
                    const callColor = isRed ? 'text-red-600' : 'text-green-600';
                    const CallIcon = missed || call.status === 'busy'
                      ? PhoneMissed
                      : ['rejected', 'cancelled', 'failed'].includes(call.status)
                        ? PhoneOff
                        : call.direction === 'incoming'
                          ? PhoneIncoming
                          : PhoneOutgoing;
                    const duration = call.durationSeconds > 0
                      ? ` · ${Math.floor(call.durationSeconds / 60)}:${String(call.durationSeconds % 60).padStart(2, '0')}`
                      : '';
                    const canCallback = Boolean(canCallActiveConversation && !conversationReadOnly && isRed);
                    return (
                      <React.Fragment key={msg.id}>
                        {dateDivider}
                        <div className="flex w-full justify-center py-1.5">
                          <div className={`flex max-w-[92%] items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 ${isRed
                            ? 'border-red-200 bg-red-50/75'
                            : 'border-slate-200 bg-slate-50'
                            }`}>
                            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${isRed ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'
                              }`}>
                              <CallIcon size={15} aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className={`text-xs font-extrabold ${callColor}`}>{msg.content}{duration}</p>
                              <p className="text-[11px] font-medium text-slate-500">
                                {call.direction === 'outgoing' ? 'Cuộc gọi đi' : 'Cuộc gọi đến'}
                                {call.participantName ? ` · ${call.participantName}` : ''}
                                {msg.time ? ` · ${formatMessageTime(msg.time)}` : ''}
                              </p>
                            </div>
                            {canCallback ? (
                              <button
                                type="button"
                                onClick={(e) => handleCallbackConversation(activeConv, e)}
                                className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-red-700 transition cursor-pointer"
                              >
                                <Phone size={11} aria-hidden="true" />
                                <span>Gọi lại</span>
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  }
                  const isMine = messageIsFromMe(msg, currentUserId, currentUserRole);
                  const isAiAutoReplyMsg = isAiAutoReplyMessage(msg);
                  const isAiSupportMessage = isAiAutoReplyMsg
                    || String(msg.senderId || '') === 'ai_support'
                    || isAiSupportConversationId(activeConv?.id);
                  const nextMessage = displayedMessages[index + 1];
                  const previousMessageContinuesGroup = areConsecutiveMessagesInGroup(previousMessage, msg);
                  const nextMessageStartsGroup = !areConsecutiveMessagesInGroup(msg, nextMessage);
                  const showMessageTimestamp = nextMessageStartsGroup;
                  const role = normalizeRole(msg.senderRole);
                  const messageAvatar = resolveMessageAvatar(msg);
                  const stickerMessage = !msg.isRecalled ? getChatStickerFromMessage(msg) : null;
                  const isStickerMessage = Boolean(stickerMessage);
                  const badgeLabel = msg.senderDisplayRole
                    ? displayRoleLabel(msg.senderDisplayRole)
                    : (String(msg.senderAdminRole || '').toUpperCase() === 'SUPPORT' ? 'Hỗ trợ'
                      : role === 'admin' ? 'Admin'
                        : role === 'staff' ? 'Giáo vụ'
                          : role === 'teacher' ? 'Giảng viên'
                            : 'Học viên');

                  const bubbleRoleClass =
                    !isMine && (role === 'admin' || String(msg.senderAdminRole || '').toUpperCase() === 'SUPPORT')
                      ? 'cms-bubble-other-admin'
                      : !isMine && role === 'staff'
                        ? 'cms-bubble-other-admin'
                        : !isMine && role === 'teacher'
                          ? 'cms-bubble-other-teacher'
                          : !isMine && role === 'student'
                            ? 'cms-bubble-other-student'
                            : '';

                  const hasReactions = MESSAGE_REACTIONS.some((reaction) => (
                    (msg.reactions || []).some((item) => item.type === reaction.type)
                  ));
                  const isInlineImageBubble = isImageMessage(msg) && !msg.isRecalled && !isAttachmentExpired(msg);
                  const anchorReactionOnImage = isInlineImageBubble && !attachmentCaption(msg);
                  const reactionCornerNode = !isAiSupportMessage && !msg.isRecalled && (!conversationReadOnly || hasReactions) ? (
                    <MessageReactionCorner
                      msgId={msg.id}
                      reactions={msg.reactions || []}
                      currentUserId={currentUserId}
                      readOnly={conversationReadOnly}
                      onReact={handleReaction}
                      align={isMine ? 'right' : 'left'}
                      className={anchorReactionOnImage ? 'right-1.5 !-bottom-2.5' : 'right-1'}
                    />
                  ) : null;

                  if (msg.messageType === 'system') {
                    const scheduleInfo = resolveScheduleMessagePayload(msg);
                    const isSchedulePinned = activeConv?.metadata?.pinnedMessageId === String(msg.id);
                    const canPinSchedule = !conversationReadOnly && scheduleInfo && !String(msg.id).startsWith('temp_');
                    return (
                      <React.Fragment key={msg.id}>
                        {dateDivider}
                        <div id={`msg-${msg.id}`} className="flex justify-center my-3 group/sysmsg">
                          <span className={`inline-flex items-center gap-1.5 max-w-[92%] px-3 py-1.5 text-xs font-medium rounded-full shadow-sm ${isSchedulePinned
                            ? 'bg-violet-50 text-violet-800 border border-violet-200'
                            : 'bg-slate-100 text-slate-500'
                            }`}>
                            {isSchedulePinned ? (
                              <Pin size={11} className="shrink-0 rotate-45 text-violet-600" aria-hidden="true" />
                            ) : null}
                            <span className="min-w-0 leading-snug">{msg.content}</span>
                            {scheduleInfo ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSchedulePreview(scheduleInfo)}
                                  className="shrink-0 w-7 h-7 rounded-full bg-violet-100 text-violet-700 hover:bg-violet-200 flex items-center justify-center transition"
                                  title="Xem chi tiết lịch"
                                  aria-label="Xem chi tiết lịch"
                                >
                                  <Calendar size={14} />
                                </button>
                                {canPinSchedule ? (
                                  <button
                                    type="button"
                                    onClick={() => handlePinMessage(msg.id)}
                                    className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition ${isSchedulePinned
                                      ? 'bg-violet-200 text-violet-800'
                                      : 'bg-white/80 text-slate-400 hover:bg-violet-100 hover:text-violet-700 opacity-100 sm:opacity-0 sm:group-hover/sysmsg:opacity-100'
                                      }`}
                                    title={isSchedulePinned ? 'Bỏ ghim lịch này' : 'Ghim lịch này'}
                                    aria-label={isSchedulePinned ? 'Bỏ ghim lịch này' : 'Ghim lịch này'}
                                  >
                                    <Pin size={14} className={isSchedulePinned ? 'text-violet-700' : ''} />
                                  </button>
                                ) : null}
                              </>
                            ) : null}
                          </span>
                        </div>
                      </React.Fragment>
                    );
                  }

                  return (
                    <React.Fragment key={msg.id}>
                      {dateDivider}
                      <div
                        id={`msg-${msg.id}`}
                        data-message-actions-row
                        onClick={(event) => {
                          if (window.matchMedia?.('(hover: none)').matches
                            && !event.target.closest?.('button, a, input, textarea')) {
                            setTouchActionsMessageId((current) => current === msg.id ? null : msg.id);
                          }
                        }}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'} group/msg relative group-hover/msg:z-20 group-focus-within/msg:z-20 ${touchActionsMessageId === msg.id ? 'is-message-actions-active' : ''} ${previousMessageContinuesGroup ? '-mt-1.5' : ''}`}
                      >
                        <div className={`relative ${isMine ? 'max-w-[85%] items-end' : 'w-full items-start gap-2'} flex ${isMine ? 'flex-col' : 'flex-row'}`}>
                          {!isMine && (
                            (isAiAutoReplyMsg || String(msg.senderId || '') === AI_SUPPORT_PEER.id) ? (
                              <AiRobotAvatar size={34} className="mt-0.5" ringClass="border border-slate-200 shadow-sm" />
                            ) : (
                              <img
                                src={(isDewInbox ? resolveDewInboxAvatarUrl : resolveAvatarUrl)({
                                  ...messageAvatar,
                                  id: messageAvatar?.id || messageAvatar?._id || msg.senderId,
                                  name: messageAvatar?.name || msg.senderName,
                                  role: messageAvatar?.role || role,
                                  adminRole: messageAvatar?.adminRole || msg.senderAdminRole,
                                  avatar: messageAvatar?.avatar || messageAvatar?.avatarUrl || msg.senderAvatar,
                                })}
                                alt=""
                                aria-hidden="true"
                                className={`mt-0.5 h-[34px] w-[34px] shrink-0 rounded-full border border-slate-200 bg-white object-cover ${isRealAvatar(messageAvatar?.avatar || messageAvatar?.avatarUrl || msg.senderAvatar) ? 'cms-fm-avatar--photo' : ''}`}
                                onError={(event) => {
                                  event.currentTarget.onerror = null;
                                  event.currentTarget.src = resolveAvatarUrl({
                                    id: messageAvatar?.id || messageAvatar?._id || msg.senderId,
                                    name: messageAvatar?.name || msg.senderName,
                                    role: messageAvatar?.role || role,
                                    adminRole: messageAvatar?.adminRole || msg.senderAdminRole,
                                    gender: messageAvatar?.gender || messageAvatar?.genderCode,
                                    avatar: '',
                                  });
                                }}
                              />
                            )
                          )}
                          <div className={`relative flex min-w-0 flex-col ${isMine ? 'items-end' : 'flex-1 items-start'}`}>
                            {!isMine && isAiAutoReplyMsg ? (
                              <AiAutoReplyMessageHeader isMine={false} />
                            ) : !isMine && activeConv?.isGroup && (
                              <div className="mb-1 ml-1 flex min-w-0 items-center gap-1.5">
                                <p className="min-w-0 truncate text-xs font-semibold text-gray-500">{msg.senderName}</p>
                                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${role === 'admin' ? 'bg-rose-600 text-white' :
                                  role === 'staff' ? 'bg-amber-600 text-white' :
                                    role === 'teacher' ? 'bg-indigo-600 text-white' : 'bg-slate-600 text-white'
                                  }`}>
                                  {badgeLabel}
                                </span>
                              </div>
                            )}

                            {/* Bubble + action buttons */}
                            <div className={`cms-chat-message-content flex max-w-full min-w-0 items-end gap-1.5 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>

                              {/* Message bubble */}
                              <div className={`cms-chat-message-bubble relative min-w-0 text-[14px] leading-relaxed transition-all ${isInlineImageBubble ? 'cms-chat-bubble--media w-fit max-w-[min(320px,74vw)] !p-0 !overflow-visible !bg-transparent !shadow-none !border-transparent' : isStickerMessage ? 'cms-chat-sticker-bubble' : 'px-4 py-2.5'} ${isMine ? 'cms-bubble-mine' : 'cms-bubble-other'} ${bubbleRoleClass} ${isAiAutoReplyMsg && !msg.isRecalled ? '!w-full !max-w-full !border-slate-200 !bg-slate-50' : ''}`}>
                                {!msg.isRecalled && msg.payload?.replyTo && (
                                  <button
                                    type="button"
                                    onClick={() => scrollToMessage(msg.payload.replyTo.id)}
                                    className="mb-1 block w-full truncate border-l-2 border-slate-400 pl-1.5 text-left text-xs italic text-slate-500 transition hover:text-slate-700"
                                    title="Đi đến tin nhắn được trả lời"
                                  >
                                    ↪ {msg.payload.replyTo.content || (msg.payload.replyTo.messageType === 'image' ? '[Hình ảnh]' : '[Tệp đính kèm]')}
                                  </button>
                                )}
                                {msg.isRecalled ? (
                                  <p className="italic text-gray-400 flex items-center gap-1.5 text-xs">
                                    <RotateCcw size={12} /> Tin nhắn đã được thu hồi
                                  </p>
                                ) : isAttachmentExpired(msg) ? (
                                  <p className="italic text-amber-600/90 flex items-start gap-1.5 text-xs leading-relaxed">
                                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                                    <span>{msg.content || 'Tệp đính kèm đã hết hạn lưu trữ (10 ngày) và không còn được lưu trên hệ thống.'}</span>
                                  </p>
                                ) : isImageMessage(msg) ? (
                                  <div className="w-fit max-w-full space-y-0">
                                    <div className="relative inline-block w-fit max-w-full">
                                      <div
                                        role="button"
                                        tabIndex={0}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openImagePreview(msg);
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            openImagePreview(msg);
                                          }
                                        }}
                                        className="group/img relative inline-block w-fit max-w-full cursor-zoom-in touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700/70 bg-white dark:bg-slate-900 shadow-2xs"
                                        title="Bấm để xem ảnh lớn"
                                      >
                                        <img
                                          src={resolveMediaUrl(msg.fileUrl)}
                                          alt={showFileName(msg.fileName) || 'Hình ảnh'}
                                          className="block w-auto h-auto max-w-[min(320px,74vw)] max-h-[280px] sm:max-h-[300px] object-contain select-none"
                                          draggable={false}
                                        />
                                        <span
                                          className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white shadow-sm opacity-0 transition-opacity duration-150 group-hover/img:opacity-100 group-focus-visible/img:opacity-100 pointer-events-none"
                                          aria-hidden="true"
                                        >
                                          <ZoomIn size={13} />
                                        </span>
                                      </div>
                                      {anchorReactionOnImage ? reactionCornerNode : null}
                                    </div>
                                    {attachmentCaption(msg) ? (
                                      <div className={`max-w-[min(320px,74vw)] whitespace-pre-wrap break-words px-4 py-2.5 mt-1 rounded-[9px] ${isMine ? 'border border-[#D1E1F2] bg-[#E4F0FF] text-slate-800' : 'border border-slate-200 bg-white text-slate-800'}`}>
                                        <MessageRichText text={attachmentCaption(msg)} mine={isMine} highlight={normalizedMessageSearch} />
                                      </div>
                                    ) : null}
                                  </div>
                                ) : msg.messageType === 'file' ? (
                                  <div className="space-y-1.5">
                                    {(() => {
                                      const fileType = getChatFileType(msg.fileName, msg.fileUrl);
                                      return (
                                        <a href={resolveMediaUrl(msg.fileUrl)} target="_blank" rel="noreferrer" className={`cms-inbox-file-link flex items-center gap-3 py-2 px-3 rounded-xl transition hover:opacity-80 ${isMine ? 'bg-white/10' : 'bg-gray-100'}`}>
                                          <div className={`flex h-10 min-w-10 items-center justify-center rounded-lg px-1.5 text-[10px] font-black tracking-wide shadow-sm ${fileType.badgeClass}`}>
                                            {fileType.extension}
                                          </div>
                                          <div className="flex flex-col min-w-0">
                                            <span className="font-semibold text-xs truncate max-w-[150px]">{showFileName(msg.fileName)}</span>
                                            <span className="text-[10px] font-medium opacity-60">{fileType.label}</span>
                                          </div>
                                        </a>
                                      );
                                    })()}
                                    {attachmentCaption(msg) ? (
                                      <div className="whitespace-pre-wrap break-words px-0.5">
                                        <MessageRichText text={attachmentCaption(msg)} mine={isMine} highlight={normalizedMessageSearch} />
                                      </div>
                                    ) : null}
                                  </div>
                                ) : (
                                  <div className="whitespace-pre-wrap break-words">
                                    <MessageRichText text={isMine ? msg.content : stripAiSuggestions(msg.content)} payload={msg.payload} mine={isMine} highlight={normalizedMessageSearch} />
                                  </div>
                                )}
                                {isAiAutoReplyMsg && !msg.isRecalled ? (
                                  <AiAutoReplyMessageFooter msg={msg} />
                                ) : null}
                                {(showMessageTimestamp || isStickerMessage) && formatMessageTime(msg.time) && (
                                  <div className={`${anchorReactionOnImage ? 'mt-1.5' : 'mt-1'} self-start text-[11px] leading-[14px] font-medium tabular-nums text-slate-500`}>
                                    {formatMessageTime(msg.time)}
                                  </div>
                                )}
                                {!anchorReactionOnImage ? reactionCornerNode : null}

                              </div>

                              <ChatFlipWrap
                                open={showMessageOptions === msg.id}
                                onClose={() => setShowMessageOptions(null)}
                                estimatedHeight={240}
                                className="relative self-center"
                              >
                                {(placeBelow, alignMenuRight) => (
                                  <>
                                    <div className="cms-chat-message-actions flex shrink-0 items-center gap-1">
                                      {!conversationReadOnly && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            startReply(msg);
                                            setTouchActionsMessageId(null);
                                          }}
                                          className="cms-chat-hover-action flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-800"
                                          title="Trả lời tin nhắn"
                                          aria-label="Trả lời tin nhắn"
                                        >
                                          <Reply size={14} />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setShowMessageOptions(showMessageOptions === msg.id ? null : msg.id);
                                          setTouchActionsMessageId(null);
                                        }}
                                        className="cms-chat-hover-action flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-800 active:scale-90"
                                        title="Tùy chọn"
                                        aria-label="Tùy chọn tin nhắn"
                                      >
                                        <MoreHorizontal size={14} />
                                      </button>
                                    </div>
                                    {showMessageOptions === msg.id && (
                                      <div
                                        onClick={(event) => event.stopPropagation()}
                                        className={`cms-chat-message-options-menu absolute ${placeBelow ? 'top-full mt-1' : 'bottom-full mb-1'} z-50 min-w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-[0_10px_30px_rgba(15,23,42,0.18)] animate-in fade-in zoom-in-95 duration-100 flex flex-col ${alignMenuRight ? 'right-0' : 'left-0'}`}
                                      >
                                        {!isAiSupportMessage && !msg.isRecalled && !conversationReadOnly && (
                                          <button
                                            onClick={() => {
                                              handlePinMessage(msg.id);
                                              setShowMessageOptions(null);
                                            }}
                                            className="flex w-full items-center gap-3 whitespace-nowrap px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                                          >
                                            {activeConv?.metadata?.pinnedMessageId === String(msg.id) || msg.isPinned
                                              ? <PinOff size={12} />
                                              : <Pin size={12} />}
                                            {activeConv?.metadata?.pinnedMessageId === String(msg.id) || msg.isPinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
                                          </button>
                                        )}
                                        {!isAiSupportMessage && msg.fileUrl && !msg.isRecalled && !isAttachmentExpired(msg) && (
                                          <button
                                            onClick={() => {
                                              handleDownload(msg.fileUrl, msg.fileName);
                                              setShowMessageOptions(null);
                                            }}
                                            className="flex w-full items-center gap-3 whitespace-nowrap px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                                          >
                                            <Download size={12} /> Tải {msg.messageType === 'image' ? 'ảnh' : 'tệp'}
                                          </button>
                                        )}
                                        {!isAiSupportMessage && isImageMessage(msg) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              handleCopyImage(msg.fileUrl);
                                              setShowMessageOptions(null);
                                            }}
                                            className="flex w-full items-center gap-3 whitespace-nowrap px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                                          >
                                            <Copy size={12} /> Sao chép ảnh
                                          </button>
                                        )}
                                        {!msg.isRecalled &&
                                          !isImageMessage(msg) &&
                                          !msg.fileUrl &&
                                          !['file', 'video'].includes(String(msg.messageType || '').toLowerCase()) && (
                                            <button
                                              onClick={() => {
                                                handleCopyText(msg.content || msg.fileName);
                                                setShowMessageOptions(null);
                                              }}
                                              className="flex w-full items-center gap-3 whitespace-nowrap px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                                            >
                                              <Copy size={12} /> Copy tin nhắn
                                            </button>
                                          )}
                                        {isMine && !isAiSupportMessage && !msg.isRecalled && (() => {
                                          const now = new Date();
                                          const sentAt = new Date(msg.time);
                                          const diffHours = (now - sentAt) / (1000 * 60 * 60);
                                          return diffHours <= 24;
                                        })() && (
                                            <button
                                              onClick={() => {
                                                handleRecall(msg.id);
                                                setShowMessageOptions(null);
                                              }}
                                              disabled={recallingId === msg.id}
                                              className="flex w-full items-center gap-3 whitespace-nowrap px-3 py-2 text-left text-sm font-medium text-amber-600 transition-colors hover:bg-amber-50 disabled:opacity-50"
                                            >
                                              {recallingId === msg.id
                                                ? <span className="w-3 h-3 border-2 border-amber-300 border-t-amber-600 rounded-full inline-block animate-spin" />
                                                : <RotateCcw size={12} />
                                              } Thu hồi
                                            </button>
                                          )}
                                        {!isAiSupportMessage ? <button
                                          onClick={() => {
                                            handleDeleteHistory(msg.id);
                                            setShowMessageOptions(null);
                                          }}
                                          className="flex w-full items-center gap-3 whitespace-nowrap border-t border-slate-100 px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                                        >
                                          <Trash2 size={12} /> Xóa chỉ ở phía tôi
                                        </button> : null}
                                      </div>
                                    )}
                                  </>
                                )}
                              </ChatFlipWrap>
                            </div>

                            {/* Delivery status stays below the message/actions row. */}
                            <div className={`mt-1 flex w-full flex-col gap-1 ${isMine ? 'items-end' : 'items-start'}`}>
                              <div className="flex items-center gap-1.5">
                                {activeConv?.metadata?.pinnedMessageId === String(msg.id) && (
                                  <span className="text-[10px] text-blue-500 font-bold flex items-center gap-0.5" title="Tin nhắn này đang được ghim">
                                    <Pin size={10} className="rotate-45" />
                                  </span>
                                )}
                                {isMine && !msg.isRecalled && (String(msg.id).startsWith('temp_') || msg.failed) ? (
                                  <span title={msg.failReason || 'Chưa gửi được (Kết nối yếu)'}>
                                    <AlertCircle size={10} className={`text-red-500 ${msg.failed ? '' : 'animate-pulse'}`} />
                                  </span>
                                ) : nextMessageStartsGroup && isMine && !msg.isRecalled && !msg.recipientRejected && !isAiSupportConversationId(activeConv?.id) && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 font-semibold ${msg.isRead ? 'text-emerald-600' : 'text-slate-400'
                                      }`}
                                    title={msg.isRead ? 'Đã đọc' : 'Chưa đọc'}
                                  >
                                    <CheckCircle2 size={11} aria-hidden="true" />
                                    <span>{msg.isRead ? 'Đã đọc' : 'Chưa đọc'}</span>
                                  </span>
                                )}
                              </div>
                              {isMine && msg.recipientRejected && !msg.isRecalled ? (
                                <span className="text-[11px] font-semibold text-red-600">
                                  Người nhận từ chối tin nhắn.
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
                {activeConv?.isAiSupport && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE && !awaitingDewAiReply && !aiQuotaOut && aiReplyChips.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 px-1 py-2">
                    {aiReplyChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => { void handleSend(chip.label); }}
                        className="rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {awaitingDewAiReply ? (
                  <div className="flex items-center gap-2 px-1 py-1.5">
                    <AiRobotAvatar size={24} ringClass="border border-slate-200" />
                    <p className="text-[12px] text-emerald-700 font-semibold animate-pulse">
                      AI Tin Học đang trả lời •••
                    </p>
                  </div>
                ) : null}
                {peerTyping ? (
                  <div className="flex justify-start px-1 py-1">
                    <p className="text-[12px] text-slate-500 font-medium">Đang gõ •••</p>
                  </div>
                ) : null}
                <div ref={messagesEndRef} />
              </div>

              {/* Input area */}
              <div className="cms-chat-input-bar relative z-10">
                {uploadError && (
                  <div className="mb-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 font-medium flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
                    <span>{uploadError}</span>
                  </div>
                )}
                {replyMessage && !conversationReadOnly && (
                  <div className="mx-auto mb-2 flex max-w-4xl items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2">
                    <div className="min-w-0 border-l-2 border-blue-500 pl-2.5">
                      <p className="text-xs font-semibold text-blue-700">Trả lời {replyMessage.senderName}</p>
                      <p className="truncate text-xs text-slate-600">
                        {replyMessage.content || (replyMessage.messageType === 'image' ? '[Hình ảnh]' : '[Tệp đính kèm]')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyMessage(null)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-white hover:text-slate-800"
                      title="Hủy trả lời"
                      aria-label="Hủy trả lời"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}
                {!conversationReadOnly ? (
                  <AiAutoReplyStatusBanner visible={canManageAiAutoReply} state={aiAutoReplyState} />
                ) : null}
                {conversationReadOnly ? (
                  <div
                    className="mx-auto flex max-w-4xl items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-500"
                    role="status"
                  >
                    <Lock size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{conversationReadOnlyReason}</span>
                  </div>
                ) : aiQuotaOut ? (
                  <AiQuotaOutNotice
                    className="mx-auto max-w-4xl"
                    onUpgrade={normalizeRole(currentUserRole) === 'student' ? () => dispatchOpenAiPackagesModal(null) : null}
                    onAskStaff={() => { void handleEscalateDewAi(); }}
                  />
                ) : (
                  <div className="flex items-center gap-2 relative max-w-4xl mx-auto">
                    <input type="file" ref={fileInputRef} accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z,.txt,.mp4,.webm,.mp3,.wav" className="hidden" onChange={handleFileUpload} />
                    <input type="file" ref={imageInputRef} accept="image/*" className="hidden" onChange={handleFileUpload} />

                    <div ref={attachMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setAttachMenuOpen((v) => !v)}
                        disabled={isUploading}
                        className={`flex h-10 w-10 items-center justify-center rounded-full border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${attachMenuOpen
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-600'
                          : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:text-emerald-600'
                          }`}
                        title="Đính kèm ảnh hoặc tệp"
                        aria-label="Đính kèm ảnh hoặc tệp"
                        aria-expanded={attachMenuOpen}
                      >
                        {isUploading ? (
                          <span className="w-5 h-5 border-2 border-emerald-300 border-t-emerald-600 rounded-full inline-block animate-spin" />
                        ) : (
                          <Plus size={19} className={`transition-transform duration-150 ${attachMenuOpen ? 'rotate-45' : ''}`} />
                        )}
                      </button>
                      <div className={`absolute bottom-full left-0 z-30 mb-2 w-48 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl ${attachMenuOpen ? '' : 'hidden'}`}>
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => {
                            setAttachMenuOpen(false);
                            imageInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                        >
                          <Image size={16} className="shrink-0 text-emerald-600" />
                          <span>Gửi hình ảnh</span>
                        </button>
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => {
                            setAttachMenuOpen(false);
                            fileInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                        >
                          <Paperclip size={16} className="shrink-0 text-sky-600" />
                          <span>Gửi file tài liệu</span>
                        </button>
                        <div className="mt-0.5 hidden border-t border-slate-100 pt-0.5 lg:block">
                          <ScreenCaptureButton
                            size={16}
                            disabled={isUploading || !activeConv}
                            buttonClassName="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                            className="w-full"
                            label="Chụp màn hình"
                            title="Chụp màn hình"
                            onCaptured={(file) => {
                              setAttachMenuOpen(false);
                              stageScreenshotForSend(file);
                            }}
                            onError={(msg) => {
                              setAttachMenuOpen(false);
                              toast.error(msg);
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 relative flex min-w-0 flex-col justify-end">
                      {pendingImage && (() => {
                        const pendingIsImage = pendingImage.isImage !== false;
                        const fileType = !pendingIsImage ? getChatFileType(pendingImage.fileName, pendingImage.url) : null;
                        return (
                          <div className="mb-2 p-2 bg-blue-50/90 border border-blue-200 rounded-xl flex items-center justify-between gap-2 animate-in fade-in duration-200">
                            <div className="flex items-center gap-2 min-w-0">
                              {pendingIsImage ? (
                                <img
                                  src={resolveMediaUrl(pendingImage.url)}
                                  alt="Preview"
                                  className="w-10 h-10 object-cover rounded-lg border border-blue-200 shrink-0"
                                />
                              ) : (
                                <div className={`flex h-10 min-w-10 items-center justify-center rounded-lg px-1.5 text-[10px] font-black tracking-wide shrink-0 shadow-xs ${fileType.badgeClass}`}>
                                  {fileType.extension}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 truncate">
                                  {pendingIsImage ? 'Ảnh từ bộ nhớ tạm (Clipboard)' : 'Tệp từ bộ nhớ tạm (Clipboard)'}
                                </p>
                                <p className="text-[11px] text-blue-600 font-semibold truncate">{pendingImage.fileName}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPendingImage(null)}
                              className="w-7 h-7 rounded-lg bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition shrink-0"
                              title={pendingIsImage ? 'Bỏ chọn ảnh' : 'Bỏ chọn tệp'}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        );
                      })()}
                      <div className="flex w-full min-w-0 items-center rounded-full border border-slate-200 bg-white pl-3.5 pr-1 focus-within:border-slate-400 transition">
                        <input
                          ref={inputRef}
                          value={newMsg}
                          onChange={e => {
                            setNewMsg(e.target.value);
                            startInboxTyping();
                          }}
                          onFocus={startInboxTyping}
                          onBlur={stopInboxTyping}
                          onKeyDown={handleKeyPress}
                          onPaste={handlePaste}
                          className="cms-chat-composer-input min-w-0 flex-1 h-11 border-0 bg-transparent px-0 py-0 text-sm leading-[44px] text-slate-800 placeholder:text-slate-400 outline-none focus:outline-none focus-visible:outline-none"
                          placeholder={pendingImage ? "Nhập thêm lời nhắn rồi nhấn Gửi..." : "Nhập tin nhắn..."}
                        />
                        {!activeConv?.isAiSupport
                          && !activeConv?.isAiHandoff
                          && !isAiSupportConversationId(activeConv?.id) ? (
                            <StickerPicker
                              key={activeConv?.id || 'no-conversation'}
                              inline
                              buttonClassName="!h-8 !w-8 !border-0 !bg-transparent !shadow-none rounded-full text-slate-400 hover:text-slate-700 shrink-0"
                              disabled={isUploading || Boolean(pendingImage) || !activeConv}
                              onPickEmoji={handleEmojiInsert}
                              onSendSticker={handleStickerSend}
                            />
                          ) : null}
                        <VoiceInputButton
                          key={`mic-${activeConv?.id || 'no-conversation'}`}
                          size={32}
                          disabled={isUploading || !activeConv}
                          onText={(text) => {
                            setNewMsg((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
                            inputRef.current?.focus();
                          }}
                        />
                      </div>
                    </div>
                    <AiAutoReplyComposerControl
                      conversationId={activeConvId}
                      visible={showAiAutoReplyButton}
                      eligible={canManageAiAutoReply}
                      ineligibleReason={aiAutoReplyIneligibleReason}
                      isAdminViewer={isAdminViewer}
                      state={aiAutoReplyState}
                      onStateChange={setAiAutoReplyState}
                    />
                    <button
                      onClick={() => {
                        const aiBlocked = isAiSupportConversationId(activeConv?.id)
                          && aiQuota.applies
                          && !aiQuota.isUnlimited
                          && aiQuota.aiQuotaPercent <= 0;
                        if (aiBlocked) {
                          dispatchOpenAiPackagesModal(null);
                          return;
                        }
                        handleSend();
                      }}
                      disabled={isSending || (
                        !isAiSupportConversationId(activeConv?.id)
                        && !newMsg.trim()
                        && !pendingImage
                      )}
                      className={`dew-btn-primary cms-chat-composer-send h-10 w-10 flex items-center justify-center shrink-0 cursor-pointer ${
                        isAiSupportConversationId(activeConv?.id)
                          && aiQuota.applies
                          && !aiQuota.isUnlimited
                          && aiQuota.aiQuotaPercent <= 0
                          ? '!bg-[#F59E0B] !opacity-100'
                          : 'disabled:opacity-45'
                      }`}
                      title={isAiSupportConversationId(activeConv?.id)
                        && aiQuota.applies
                        && !aiQuota.isUnlimited
                        && aiQuota.aiQuotaPercent <= 0
                        ? 'Mở gói Hỏi AI'
                        : 'Gửi tin nhắn'}
                    >
                      <Send size={18} className="translate-x-[-1px] translate-y-[1px]" />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Create Group Modal ── */}
      {showCreateGroup && (() => {
        const selectedDewClass = (dewGroupOptions.classes || []).find((c) => String(c.id) === String(selectedDewClassId)) || null;
        const classStudentIdSet = new Set((selectedDewClass?.studentIds || []).map(String));
        const modalCandidates = groupCandidatePool
          .filter((u) => !memberSearch || matchesPersonSearch(memberSearch, {
            name: u.name,
            phone: u.phone,
            zalo: u.zalo,
          }))
          .slice()
          .sort((a, b) => {
            if (createGroupType === 'dewskill_class') {
              const aInClass = classStudentIdSet.has(String(a.id)) ? 1 : 0;
              const bInClass = classStudentIdSet.has(String(b.id)) ? 1 : 0;
              if (aInClass !== bInClass) return bInClass - aInClass;
              const aDew = a.accountType === 'dewskill' ? 1 : 0;
              const bDew = b.accountType === 'dewskill' ? 1 : 0;
              if (aDew !== bDew) return bDew - aDew;
            }
            const aOn = isUserOnline(a.id) ? 1 : 0;
            const bOn = isUserOnline(b.id) ? 1 : 0;
            if (aOn !== bOn) return bOn - aOn;
            return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
          });
        const selectAllClassStudents = () => {
          if (!selectedDewClass || !classStudentIdSet.size) return;
          const byId = new Map(selectedParticipants.map((p) => [String(p.userId), p]));
          groupCandidatePool.forEach((u) => {
            if (classStudentIdSet.has(String(u.id))) {
              byId.set(String(u.id), { userId: u.id, name: u.name, role: u.role || 'student' });
            }
          });
          setSelectedParticipants(Array.from(byId.values()));
        };
        return (
          <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-[24px] overflow-hidden shadow-2xl animate-in slide-in-from-bottom-4 duration-280 max-h-[min(92dvh,760px)] flex flex-col">
              <div className="px-5 py-4 bg-red-600 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Users size={18} className="text-emerald-200 shrink-0" />
                  <h3 className="font-semibold text-base tracking-tight truncate">
                    {createGroupType === 'dewskill_class' ? 'Tạo nhóm theo lớp GiaSuTinHoc24h' : 'Tạo nhóm chat mới'}
                  </h3>
                </div>
                <button type="button" onClick={() => setShowCreateGroup(false)} className="w-10 h-10 flex items-center justify-center hover:bg-white/10 rounded-xl transition-colors" aria-label="Đóng"><X size={18} /></button>
              </div>
              <div className="p-5 space-y-4 overflow-y-auto min-h-0 flex-1">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateGroupType('general');
                      setSelectedDewClassId('');
                    }}
                    className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${createGroupType === 'general'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    Nhóm thường
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateGroupType('dewskill_class')}
                    className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${createGroupType === 'dewskill_class'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-emerald-700'
                      }`}
                  >
                    Nhóm theo lớp GiaSuTinHoc24h
                  </button>
                </div>

                {createGroupType === 'dewskill_class' && (
                  <div>
                    <label className="text-[13px] font-medium text-slate-600 mb-1.5 block">Chọn lớp GiaSuTinHoc24h</label>
                    <CmsSelect
                      headerLabel="Lớp GiaSuTinHoc24h"
                      value={selectedDewClassId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedDewClassId(nextId);
                        const picked = (dewGroupOptions.classes || []).find((c) => String(c.id) === String(nextId));
                        if (picked && (!groupName.trim() || groupName.startsWith('Nhóm '))) {
                          setGroupName(`Nhóm ${picked.name}`);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-sm font-semibold text-slate-800"
                    >
                      <option value="">— Chọn lớp GiaSuTinHoc24h (hoặc nhập tên nhóm tự do) —</option>
                      {(dewGroupOptions.classes || []).map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}{cls.studentCount ? ` (${cls.studentCount} HV)` : ''}
                        </option>
                      ))}
                    </CmsSelect>
                    {selectedDewClass && classStudentIdSet.size > 0 && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 px-3 py-2">
                        <span className="text-xs font-medium text-emerald-800">
                          Có <strong>{classStudentIdSet.size}</strong> tài khoản GiaSuTinHoc24h trong lớp này
                        </span>
                        <button
                          type="button"
                          onClick={selectAllClassStudents}
                          className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          Chọn tất cả HV lớp này
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="text-[13px] font-medium text-slate-600 mb-1.5 block">Tên nhóm</label>
                  <input
                    type="text"
                    value={groupName}
                    onChange={e => setGroupName(e.target.value)}
                    placeholder={createGroupType === 'dewskill_class' ? 'Ví dụ: Nhóm Tin học Lớp 3A...' : 'Ví dụ: Nhóm học tập...'}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/10 focus:bg-white transition-all font-medium text-sm text-slate-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[13px] font-medium text-slate-600">
                      Chọn thành viên ({selectedParticipants.length})
                    </label>
                    {dewGroupOptionsLoading && (
                      <span className="text-[11px] font-medium text-emerald-600">Đang tải tài khoản GiaSuTinHoc24h…</span>
                    )}
                  </div>
                  <div className="relative mb-3">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={e => setMemberSearch(e.target.value)}
                      placeholder="Tìm họ, tên, SĐT (gồm tài khoản GiaSuTinHoc24h)..."
                      className="w-full pl-9 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-300 focus:bg-white transition-all font-medium text-slate-700"
                    />
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                    {modalCandidates.map(u => {
                      const isSelected = selectedParticipants.some(p => String(p.userId) === String(u.id));
                      const isInSelectedClass = classStudentIdSet.has(String(u.id));
                      return (
                        <label key={u.id} className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer border transition-all group ${isSelected ? 'bg-emerald-50 border-emerald-200 shadow-sm' : 'bg-slate-50 border-transparent hover:bg-slate-100'}`}>
                          <div className="relative">
                            <input
                              type="checkbox"
                              className="w-5 h-5 rounded-md border-2 border-slate-200 text-emerald-600 focus:ring-emerald-500 transition-all cursor-pointer"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedParticipants([...selectedParticipants, { userId: u.id, name: u.name, role: u.role || 'student' }]);
                                else setSelectedParticipants(selectedParticipants.filter(p => String(p.userId) !== String(u.id)));
                              }}
                            />
                          </div>
                          <img
                            src={resolveAvatarUrl(u)}
                            alt={u.name || ''}
                            className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200 bg-white"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = resolveAvatarUrl({ name: u.name || '', avatar: '' });
                            }}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-slate-800 text-sm leading-tight truncate">{formatDisplayName(u.name)}</p>
                              {u.accountType === 'dewskill' && (
                                <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">GiaSuTinHoc24h</span>
                              )}
                              {isInSelectedClass && (
                                <span className="shrink-0 rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">Lớp này</span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 font-medium">
                              {u.role === 'admin' ? 'Nhân viên / Admin' :
                                u.role === 'teacher' ? 'Giảng viên' : 'Học viên'}
                              {u.phone ? ` · ${u.phone}` : ''}
                              {isUserOnline(u.id) ? ' · Online' : ''}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCreateGroup(false)}
                    className="flex-1 min-h-12 py-3 px-4 bg-slate-100 text-slate-600 rounded-xl font-semibold text-sm hover:bg-slate-200 transition-all"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    disabled={!groupName.trim() || selectedParticipants.length === 0}
                    onClick={async () => {
                      try {
                        const newGroup = await createChatGroup(groupName, selectedParticipants, {
                          groupType: createGroupType,
                          dewskillClassId: createGroupType === 'dewskill_class' && selectedDewClassId ? selectedDewClassId : undefined,
                          dewskillClassName: createGroupType === 'dewskill_class' ? (selectedDewClass?.name || groupName.trim()) : undefined,
                        });
                        if (newGroup?.success && newGroup?.data) {
                          setShowCreateGroup(false);
                          setGroupName('');
                          setCreateGroupType('general');
                          setSelectedDewClassId('');
                          setSelectedParticipants([]);
                          setMemberSearch('');
                          toast?.success(createGroupType === 'dewskill_class' ? 'Đã tạo nhóm theo lớp GiaSuTinHoc24h!' : 'Tạo nhóm thành công!');
                        } else {
                          toast?.error(newGroup?.message || 'Không thể tạo nhóm. Vui lòng thử lại.');
                        }
                      } catch {
                        toast?.error('Lỗi kết nối máy chủ.');
                      }
                    }}
                    className="flex-[1.4] min-h-12 py-3 px-4 bg-emerald-600 text-white rounded-xl font-semibold text-sm hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm"
                  >
                    {createGroupType === 'dewskill_class' ? 'Tạo nhóm lớp ngay' : 'Tạo nhóm ngay'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Delete Group Confirm Modal ── */}
      {groupToDelete && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-sm rounded-[32px] overflow-hidden shadow-2xl animate-in zoom-in slide-in-from-bottom-4 duration-500 text-center p-8">
            <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
              <Trash2 size={32} className="text-red-500" />
            </div>
            <h3 className="font-black text-xl text-slate-800 mb-2">Xóa Nhóm Này?</h3>
            <p className="text-sm text-slate-500 font-bold mb-8 leading-relaxed">
              Toàn bộ tin nhắn và dữ liệu nhóm sẽ bị <span className="text-red-500">xóa vĩnh viễn</span> và không thể khôi phục. Bạn chắc chắn chứ?
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setGroupToDelete(null)}
                className="flex-1 py-3.5 px-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-xs  hover:bg-slate-200 transition-all"
              >
                Hủy bỏ
              </button>
              <button
                onClick={async () => {
                  const targetGroupId = String(groupToDelete || '');
                  if (targetGroupId) locallyDeletedGroupIdsRef.current.add(targetGroupId);
                  const res = await deleteChatGroup(groupToDelete);
                  const ok = res === true || res?.success === true;
                  if (ok) {
                    toast.success('Đã xóa nhóm vĩnh viễn');
                    setActiveConv(null);
                  } else {
                    if (targetGroupId) locallyDeletedGroupIdsRef.current.delete(targetGroupId);
                    toast.error(res?.message || 'Có lỗi xảy ra khi xóa nhóm');
                  }
                  setGroupToDelete(null);
                }}
                className="flex-1 py-3.5 px-4 bg-emerald-500 text-white rounded-2xl font-black text-xs  hover:bg-emerald-600 transition-all shadow-lg shadow-slate-900/10"
              >
                Xóa Vĩnh Viễn
              </button>
            </div>
          </div>
        </div>
      )}
      <ImageLightbox
        preview={imagePreview}
        onClose={() => setImagePreview(null)}
        onDownload={handleDownload}
      />

      {/* ── Broadcast Message Modal ── */}
      {broadcastConfig && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-lg rounded-[32px] overflow-hidden shadow-2xl animate-in zoom-in slide-in-from-bottom-8 duration-500">
            <div className="bg-red-600 px-8 py-6 flex items-center justify-between">
              <div>
                <h3 className="text-white font-black text-lg flex items-center gap-2">
                  <Megaphone size={20} /> Gửi tin nhắn hàng loạt
                </h3>
                <p className="text-blue-100 text-[11px] font-bold  tracking-widest opacity-80 mt-1">
                  Đối tượng: <span className="text-white bg-white/20 px-2 py-0.5 rounded-lg ml-1">{broadcastConfig.label}</span>
                </p>
              </div>
              <button aria-label="Đóng" onClick={() => setBroadcastConfig(null)} className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-all"><X size={20} /></button>
            </div>

            <div className="p-8">
              <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 mb-6 flex gap-3 items-start">
                <AlertCircle size={20} className="text-amber-500 flex-shrink-0 mt-0.5" />
                <p className="text-[13px] text-amber-700 font-bold leading-relaxed">
                  Tin nhắn này sẽ được gửi <span className="underline decoration-2">riêng biệt</span> tới từng người dùng thuộc nhóm <span className="text-amber-800 font-black">{broadcastConfig.label}</span>.
                  {currentUserRole === 'staff' && ' Bạn chỉ có thể gửi cho người dùng thuộc cùng chi nhánh.'}
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="text-[10px] font-black text-slate-400  tracking-widest block px-1">Nội dung thông báo</label>
                    <VoiceInputButton
                      size={32}
                      disabled={isBroadcasting}
                      onText={(text) => setBroadcastContent((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))}
                    />
                  </div>
                  <textarea
                    value={broadcastContent}
                    onChange={(e) => setBroadcastContent(e.target.value)}
                    placeholder="Nhập nội dung tin nhắn gửi đi..."
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-[24px] px-6 py-5 text-[15px] font-medium outline-none focus:border-blue-500 focus:bg-white transition-all h-40 resize-none shadow-inner"
                    autoFocus
                  />
                </div>

                <div className="flex gap-4 pt-2">
                  <button
                    onClick={() => setBroadcastConfig(null)}
                    disabled={isBroadcasting}
                    className="flex-1 py-4 px-6 bg-slate-100 text-slate-600 rounded-2xl font-black text-xs  tracking-widest hover:bg-slate-200 transition-all disabled:opacity-50"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    onClick={async () => {
                      if (!broadcastContent.trim()) return toast.error('Vui lòng nhập nội dung');
                      setIsBroadcasting(true);
                      try {
                        const res = await messagesAPI.broadcast(broadcastConfig.targetRole, broadcastContent);
                        if (res.success) {
                          toast.success(res.message || 'Đã gửi tin nhắn thành công');
                          setBroadcastConfig(null);
                          setBroadcastContent('');
                        } else {
                          toast.error(res.message || 'Lỗi khi gửi tin nhắn');
                        }
                      } catch {
                        toast.error('Lỗi kết nối máy chủ');
                      } finally {
                        setIsBroadcasting(false);
                      }
                    }}
                    disabled={isBroadcasting || !broadcastContent.trim()}
                    className="flex-[2] py-4 px-6 bg-red-600 text-white rounded-2xl font-black text-xs  tracking-widest hover:shadow-xl hover:shadow-slate-900/10 transition-all flex items-center justify-center gap-2 disabled:opacity-50 active:scale-95"
                  >
                    {isBroadcasting ? (
                      <><Loader2 size={16} className="animate-spin" /> Đang gửi...</>
                    ) : (
                      <><Send size={16} /> Gửi ngay bây giờ</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 🔴 Leave Group Confirm Modal 🔴 */}
      {groupToLeave && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-sm rounded-[32px] overflow-hidden shadow-2xl animate-in zoom-in slide-in-from-bottom-4 duration-500 text-center p-8">
            <div className="w-20 h-20 bg-orange-50 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
              <LogOut size={32} className="text-orange-500" />
            </div>
            <h3 className="font-black text-xl text-slate-800 mb-2">Rời khỏi nhóm?</h3>
            <p className="text-sm text-slate-500 font-bold mb-8 leading-relaxed">
              Bạn sẽ không còn nhận được tin nhắn và nhóm sẽ biến mất khỏi danh sách của bạn.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setGroupToLeave(null)}
                className="flex-1 py-3.5 px-4 bg-slate-100 text-slate-600 rounded-2xl font-black text-xs  hover:bg-slate-200 transition-all"
              >
                Hủy
              </button>
              <button
                onClick={async () => {
                  const res = await leaveChatGroup(groupToLeave);
                  const ok = res === true || res?.success === true;
                  if (ok) {
                    toast?.success('Đã rời khỏi nhóm');
                    setActiveConv(null);
                  } else {
                    toast?.error(res?.message || 'Có lỗi xảy ra khi rời nhóm');
                  }
                  setGroupToLeave(null);
                }}
                className="flex-1 py-3.5 px-4 bg-orange-500 text-white rounded-2xl font-black text-xs  hover:bg-orange-600 transition-all shadow-lg shadow-orange-200"
              >
                Xác nhận rời
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🟢 Add Member Modal 🟢 */}
      {showAddMemberModal && (() => {
        const groupIdStr = String(activeConv?.id || '').replace('group_', '');
        const groupObj = groups?.find((g) => String(g._id || g.id) === groupIdStr);
        const linkedClassId = String(groupObj?.dewskillClassId || activeConv?.dewskillClassId || '');
        const linkedClassObj = linkedClassId
          ? (dewGroupOptions.classes || []).find((c) => String(c.id) === linkedClassId)
          : null;
        const classStudentIdSet = new Set((linkedClassObj?.studentIds || []).map(String));
        const existingMemberIds = new Set((groupObj?.participants || []).map((p) => String(p.userId)));
        const addableClassStudents = groupCandidatePool.filter(
          (u) => classStudentIdSet.has(String(u.id)) && !existingMemberIds.has(String(u.id)),
        );
        const candidates = groupCandidatePool
          .filter((u) => !memberSearch || matchesPersonSearch(memberSearch, {
            name: u.name,
            phone: u.phone,
            zalo: u.zalo,
          }))
          .slice()
          .sort((a, b) => {
            const aInClass = classStudentIdSet.has(String(a.id)) ? 1 : 0;
            const bInClass = classStudentIdSet.has(String(b.id)) ? 1 : 0;
            if (aInClass !== bInClass) return bInClass - aInClass;
            const aDew = a.accountType === 'dewskill' ? 1 : 0;
            const bDew = b.accountType === 'dewskill' ? 1 : 0;
            if (groupObj?.groupType === 'dewskill_class' && aDew !== bDew) return bDew - aDew;
            const aOn = isUserOnline(a.id) ? 1 : 0;
            const bOn = isUserOnline(b.id) ? 1 : 0;
            if (aOn !== bOn) return bOn - aOn;
            return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
          });
        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white w-full max-w-[500px] max-h-[85vh] rounded-[32px] overflow-hidden flex flex-col shadow-2xl animate-in zoom-in slide-in-from-bottom-4 duration-500">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <UserPlus size={18} className="text-blue-500 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-semibold text-base tracking-tight truncate">Thêm thành viên</h3>
                    {linkedClassObj?.name ? (
                      <p className="text-[11px] font-semibold text-emerald-700 truncate">Lớp: {linkedClassObj.name}</p>
                    ) : null}
                  </div>
                </div>
                <button type="button" onClick={() => setShowAddMemberModal(false)} className="w-10 h-10 flex items-center justify-center hover:bg-slate-100 rounded-xl transition-colors" aria-label="Đóng"><X size={18} /></button>
              </div>
              <div className="p-5 space-y-4 overflow-y-auto min-h-0 flex-1">
                {addableClassStudents.length > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2">
                    <span className="text-xs font-medium text-emerald-800">
                      Còn <strong>{addableClassStudents.length}</strong> HV lớp này chưa vào nhóm
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const byId = new Map(selectedParticipants.map((p) => [String(p.userId), p]));
                        addableClassStudents.forEach((u) => {
                          byId.set(String(u.id), { userId: u.id, name: u.name, role: u.role || 'student' });
                        });
                        setSelectedParticipants(Array.from(byId.values()));
                      }}
                      className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                  </div>
                )}
                <div>
                  <div className="relative mb-3">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={e => setMemberSearch(e.target.value)}
                      placeholder="Tìm họ, tên, SĐT (gồm tài khoản GiaSuTinHoc24h)..."
                      className="w-full pl-9 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-300 focus:bg-white transition-all font-medium text-slate-700"
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                    {candidates.map(u => {
                      const isAlreadyInGroup = existingMemberIds.has(String(u.id));
                      const isInClass = classStudentIdSet.has(String(u.id));

                      const roleLabel = u.role === 'admin' ? (u.adminRole === 'SUPER_ADMIN' ? 'Super Admin' : u.adminRole === 'HIGH_ADMIN' ? 'Admin cấp cao' : 'Quản trị viên')
                        : u.role === 'staff' ? (u.adminRole === 'SUPPORT' ? 'Support viên' : 'Admin Chi nhánh')
                          : u.role === 'teacher' ? 'Giảng viên'
                            : (u.accountType === 'dewskill' ? 'Học viên GiaSuTinHoc24h' : 'Học viên');
                      const roleColor = u.role === 'admin' ? 'bg-rose-600 text-white' : u.role === 'staff' ? 'bg-amber-600 text-white' : u.role === 'teacher' ? 'bg-blue-600 text-white' : 'bg-green-600 text-white';
                      const isSelected = selectedParticipants.some(p => String(p.userId) === String(u.id));

                      return (
                        <div key={u.id} className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${isAlreadyInGroup ? 'bg-slate-50 border-transparent opacity-70' : isSelected ? 'border-blue-500 bg-blue-50' : 'border-slate-100 hover:border-blue-200 cursor-pointer'}`}
                          onClick={() => {
                            if (isAlreadyInGroup) return;
                            if (isSelected) setSelectedParticipants(selectedParticipants.filter(p => String(p.userId) !== String(u.id)));
                            else setSelectedParticipants([...selectedParticipants, { userId: u.id, name: u.name, role: u.role || 'student' }]);
                          }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img src={resolveAvatarUrl(u)} className="w-10 h-10 rounded-full object-cover shrink-0" alt="" />
                            <div className="min-w-0 truncate">
                              <p className="text-[13px] font-bold text-slate-800 truncate leading-tight mb-1">{formatDisplayName(u.name)}</p>
                              <div className="flex items-center gap-1">
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${roleColor}`}>{roleLabel}</span>
                                {isInClass && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-sky-100 text-sky-700">Lớp này</span>
                                )}
                              </div>
                            </div>
                          </div>
                          {!isAlreadyInGroup ? (
                            <div className="shrink-0 ml-3">
                              <input
                                type="checkbox"
                                className="w-5 h-5 rounded-md border-2 border-slate-200 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer pointer-events-none"
                                checked={isSelected}
                                readOnly
                              />
                            </div>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400 bg-slate-200 px-2 py-1 rounded shrink-0">Đã tham gia</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddMemberModal(false)}
                    className="flex-1 min-h-12 py-3 px-4 bg-slate-100 text-slate-600 rounded-xl font-semibold text-sm hover:bg-slate-200 transition-all"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    disabled={selectedParticipants.length === 0}
                    onClick={async () => {
                      try {
                        const res = await addGroupMembers(groupIdStr, selectedParticipants);
                        if (res?.success) {
                          setShowAddMemberModal(false);
                          setSelectedParticipants([]);
                          setMemberSearch('');
                          toast?.success('Đã thêm thành viên!');
                        } else {
                          toast?.error(res?.message || 'Không thể thêm thành viên.');
                        }
                      } catch {
                        toast?.error('Lỗi kết nối máy chủ.');
                      }
                    }}
                    className="flex-[1.4] min-h-12 py-3 px-4 bg-blue-600 text-white rounded-xl font-semibold text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm"
                  >
                    Thêm ({selectedParticipants.length})
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {showScheduleModal && activeConv && !activeConv.isGroup && activeConv.user && (
        (() => {
          const targetId = String(activeConv.user.id || activeConv.user._id || '');
          const convCourse = String(activeConv.user.course || '').trim().toLowerCase();
          const isTeacherViewer = String(currentUserRole || '').toLowerCase() === 'teacher';
          const isAliveRow = (s) => {
            if (!s || s.interactionLocked) return false;
            const es = String(s.enrollmentStatus || '').toLowerCase();
            const st = String(s.status || '').toLowerCase();
            return es !== 'cancelled' && es !== 'refunded' && st !== 'thôi học';
          };

          const rawStudent = (
            (peerStudentDetail && String(peerStudentDetail.id || peerStudentDetail._id || '') === targetId)
              ? peerStudentDetail
              : null
          ) || (students || []).find((s) => String(s.id || s._id) === targetId) || peerProfile;
          const teacherRowsFromCtx = (isTeacherViewer && typeof getStudentsByTeacher === 'function')
            ? (getStudentsByTeacher(currentUserId) || []).filter(
              (s) => String(s.id || s._id) === targetId,
            )
            : [];
          const teacherRowsFallback = (isTeacherViewer && !teacherRowsFromCtx.length && rawStudent)
            ? expandStudentsForTeacher([rawStudent], currentUserId)
            : [];
          const adminRows = (!isTeacherViewer && rawStudent)
            ? getActiveClientEnrollments(rawStudent)
              .filter((e) => e && e.teacherId && String(e.status || 'active').toLowerCase() !== 'completed')
              .map((e, idx) => ({
                ...rawStudent,
                id: rawStudent.id || rawStudent._id || targetId,
                _id: rawStudent._id || rawStudent.id || targetId,
                _enrollmentKey: `${rawStudent._id || rawStudent.id || targetId}-${e.enrollmentId || idx}`,
                _enrollmentId: e.enrollmentId || `enr-${idx}`,
                registeredAt: e.registeredAt || null,
                course: e.courseName || e.name || rawStudent.course,
                teacherId: e.teacherId,
                teacherName: e.teacherName || '',
                totalSessions: e.totalSessions || 12,
                remainingSessions: e.remainingSessions ?? Math.max(0, (e.totalSessions || 12) - (Number(e.completedSessions) || 0)),
                completedSessions: e.completedSessions ?? 0,
                enrollmentStatus: e.status || 'active',
                interactionLocked: false,
                status: 'Đang học',
              }))
            : [];

          const candidateRows = isTeacherViewer
            ? (teacherRowsFromCtx.length
              ? teacherRowsFromCtx
              : (teacherRowsFallback.length ? teacherRowsFallback : (rawStudent ? [rawStudent] : [])))
            : (adminRows.length ? adminRows : (rawStudent ? [rawStudent] : []));

          const aliveRows = candidateRows.filter(isAliveRow);
          const enrollments = (aliveRows.length ? aliveRows : candidateRows).slice();
          const preferred = enrollments.find((s) => String(s.enrollmentStatus || '').toLowerCase() === 'active' && String(s.course || '').trim().toLowerCase() === convCourse)
            || enrollments.find((s) => String(s.enrollmentStatus || '').toLowerCase() === 'active')
            || enrollments.find((s) => String(s.course || '').trim().toLowerCase() === convCourse)
            || enrollments[0]
            || {
            id: activeConv.user.id,
            _id: activeConv.user.id,
            name: activeConv.user.name || 'Học viên',
            course: peerProfile?.course || activeConv.user.course || '',
            branchCode: activeConv.user.branchCode || '',
          };
          const resolvedSheetTeacherId = isTeacherViewer
            ? currentUserId
            : String(preferred?.teacherId?._id || preferred?.teacherId || rawStudent?.teacherId?._id || rawStudent?.teacherId || '');
          if (!isTeacherViewer && !resolvedSheetTeacherId) {
            return (
              <div className="fixed inset-0 z-[10040] flex items-center justify-center bg-black/40 p-4">
                <div className="bg-white rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-3 text-center">
                  <p className="text-sm font-bold text-slate-800">
                    {(!rawStudent?.enrollments && !rawStudent?.courses)
                      ? 'Đang tải thông tin khóa học...'
                      : 'Học viên chưa có khóa đang học được phân công giảng viên.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowScheduleModal(false)}
                    className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            );
          }
          return (
            <TeacherStudentWeekSlotSheet
              student={preferred}
              enrollments={enrollments.length ? enrollments : [preferred]}
              teacherId={resolvedSheetTeacherId}
              schedules={schedules || []}
              addSchedule={addSchedule}
              updateSchedule={updateSchedule}
              cancelSchedule={cancelSchedule}
              onClose={() => setShowScheduleModal(false)}
            />
          );
        })()
      )}

      <ScheduleMessagePreviewModal
        open={!!schedulePreview}
        data={schedulePreview}
        onClose={() => setSchedulePreview(null)}
      />

      {showPeerInfo && activeConv && !activeConv.isGroup && !activeConv.isAiSupport && typeof document !== 'undefined' && createPortal(
        (() => {
          const compactStatus = getPeerCompactStatus(activeConv.user?.id, isUserOnline(activeConv.user?.id));
          const roleLabel = peerRole === 'student'
            ? 'Học viên'
            : peerRole === 'teacher'
              ? 'Giảng viên'
              : (displayRoleLabel(peerRole, activeConv.user?.adminRole) || 'Liên hệ');
          const displayName = formatDisplayName(peerProfile?.name || activeConv.user?.name || 'Liên hệ');
          const showPrivacy = ['student', 'teacher'].includes(currentUserRole)
            && ['student', 'teacher'].includes(peerRole)
            && currentUserRole !== peerRole;
          const canSchedulePeer = peerRole === 'student'
            && ['teacher', 'admin', 'staff'].includes(String(currentUserRole || '').toLowerCase());

          return (
            <div
              className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowPeerInfo(false)}
              role="dialog"
              aria-modal="true"
              aria-label={`Thông tin ${roleLabel.toLowerCase()}`}
            >
              <div
                data-chat-popup
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="relative w-full max-w-[380px] max-h-[88vh] overflow-y-auto rounded-[28px] bg-white/[0.98] dark:bg-slate-900/[0.98] border border-slate-200/90 dark:border-slate-700/90 shadow-2xl p-5"
              >
                <button
                  type="button"
                  onClick={() => setShowPeerInfo(false)}
                  aria-label="Đóng"
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
                >
                  <X size={16} />
                </button>

                <img
                  src={resolveAvatarUrl(activeConv.user)}
                  alt=""
                  className={`w-16 h-16 mx-auto rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800 shadow-sm ${isRealAvatar(activeConv.user?.avatar) ? 'cms-fm-avatar--photo' : ''}`}
                  onError={(e) => {
                    const el = e.currentTarget;
                    if (el.dataset.fallback === '1') return;
                    el.dataset.fallback = '1';
                    el.src = resolveAvatarUrl({ ...activeConv.user, avatar: '' });
                  }}
                />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 mt-2.5 text-center truncate px-6">
                  {displayName}
                </h3>
                <div className="mt-1.5 flex items-center justify-center flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-green-50 dark:bg-green-950/50 border border-green-500/50 text-green-700 dark:text-green-300 text-xs font-semibold">
                    {roleLabel}
                  </span>
                  {compactStatus ? (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      · {compactStatus}
                    </span>
                  ) : null}
                </div>

                {peerRole === 'teacher' && canViewTeacherDetails ? (
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Độ tuổi</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {peerProfile?.age ? `${peerProfile.age} tuổi` : 'Chưa cập nhật'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Kinh nghiệm</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {teacherExperience || 'Chưa cập nhật'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-950/50 px-3 py-2.5">
                      <p className="text-[11px] text-sky-600 dark:text-sky-300">Chuyên môn</p>
                      <p className="text-xs text-sky-700 dark:text-sky-200 font-bold line-clamp-2 mt-0.5" title={peerProfile?.specialty || ''}>
                        {peerProfile?.specialty || 'Chưa cập nhật'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Đánh giá · Giọng</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 line-clamp-2">
                        {teacherRatingLabel}{teacherVoiceLabel ? ` · ${teacherVoiceLabel}` : ''}
                      </p>
                    </div>
                  </div>
                ) : peerRole === 'admin' || peerRole === 'staff' ? (
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Chi nhánh</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 line-clamp-2">
                        {peerProfile?.branchName || peerProfile?.branchCode || 'Chưa cập nhật'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-950/50 px-3 py-2.5">
                      <p className="text-[11px] text-sky-600 dark:text-sky-300">Số điện thoại</p>
                      <p className="text-xs text-sky-700 dark:text-sky-200 font-bold mt-0.5">
                        {displayPeerPhone}
                      </p>
                    </div>
                    <div className="col-span-2 rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Địa chỉ</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                        {peerProfile?.address || 'Chưa cập nhật'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Khóa đã đăng ký</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2 mt-0.5" title={
                        (peerProfile?.scopedEnrollments || []).map((entry) => entry.courseName).filter(Boolean).join(', ')
                      }>
                        {peerRegisteredCourseNames.length ? peerRegisteredCourseNames.join(', ') : 'Chưa đăng ký khóa học'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Độ tuổi</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {peerProfile?.age ? `${peerProfile.age} tuổi` : 'Chưa cập nhật'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-950/50 px-3 py-2.5">
                      <p className="text-[11px] text-sky-600 dark:text-sky-300">Trạng thái đăng ký</p>
                      <p className="text-xs text-sky-700 dark:text-sky-200 font-bold mt-0.5">
                        {peerRegisteredCourseNames.length ? 'Đã đăng ký khóa học' : 'Chưa đăng ký khóa học'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 px-3 py-2.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Ghi chú</p>
                      <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 line-clamp-3 break-words" title={peerProfile?.adminNoteForDisplay || peerProfile?.teacherAlert || peerProfile?.adminNotes || peerProfile?.notes || ''}>
                        {peerProfile?.adminNoteForDisplay || peerProfile?.teacherAlert || peerProfile?.adminNotes || peerProfile?.notes || 'Chưa có ghi chú'}
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowPeerInfo(false);
                    setShowMessageSearch(true);
                  }}
                  className="mt-3.5 w-full h-10 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Search size={16} aria-hidden="true" />
                  <span>Tìm kiếm tin nhắn</span>
                </button>

                {canSchedulePeer && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPeerInfo(false);
                      setShowScheduleModal(true);
                    }}
                    className="mt-3.5 w-full h-10 rounded-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    title="Xếp lịch tuần cho học viên này"
                  >
                    <Calendar size={16} aria-hidden="true" />
                    <span>Xếp lịch tuần</span>
                  </button>
                )}

                {showPrivacy ? (
                  <CommunicationPreferences role={currentUserRole} variant="inline" />
                ) : null}

                <div className={`mt-4 grid gap-2.5 ${canBlockPeer ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPeerInfo(false);
                      setReportReason('inappropriate');
                      setReportDetails('');
                      setReportModalTarget({
                        conversationId: activeConv.id || '',
                        reportedUserId: activePeerIdStr,
                        reportedUserRole: peerRole,
                        label: displayName || 'người dùng này',
                      });
                    }}
                    className="h-10 rounded-full bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 text-red-600 dark:text-red-300 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Flag size={14} aria-hidden="true" />
                    <span>Báo cáo</span>
                  </button>
                  {canBlockPeer ? (
                    <button
                      type="button"
                      disabled={blockBusy}
                      onClick={() => { void handleToggleBlockPeer(); }}
                      className={`h-10 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${isPeerBlocked
                        ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                    >
                      <Ban size={14} aria-hidden="true" />
                      <span>{blockBusy ? 'Đang lưu…' : isPeerBlocked ? 'Bỏ chặn' : 'Chặn'}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })(),
        document.body,
      )}

      {reportModalTarget && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[60] bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => { if (!reportBusy) setReportModalTarget(null); }}
          role="dialog"
          aria-modal="true"
          aria-label="Báo cáo vi phạm"
        >
          <form
            onSubmit={handleSubmitReport}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[380px] rounded-[28px] bg-white/[0.98] dark:bg-slate-900/[0.98] border border-slate-200/90 dark:border-slate-700/90 shadow-2xl p-5"
          >
            <button
              type="button"
              disabled={reportBusy}
              onClick={() => setReportModalTarget(null)}
              aria-label="Đóng"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
            >
              <X size={16} />
            </button>
            <div className="flex items-center gap-2.5 pr-8">
              <span className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-300 flex items-center justify-center shrink-0">
                <Flag size={16} />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">Báo cáo vi phạm</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Báo cáo {reportModalTarget.label} đến quản trị viên</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {[
                ['inappropriate', 'Nội dung không phù hợp'],
                ['harassment', 'Quấy rối'],
                ['spam', 'Spam'],
                ['scam', 'Lừa đảo'],
                ['other', 'Khác'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setReportReason(key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${reportReason === key
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={3}
              placeholder="Mô tả chi tiết vi phạm (tùy chọn)..."
              className="mt-3 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-400"
            />
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportModalTarget(null)}
                className="h-10 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="h-10 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
              >
                {reportBusy ? 'Đang gửi…' : 'Gửi báo cáo'}
              </button>
            </div>
          </form>
        </div>,
        document.body,
      )}

      {blockConfirmOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[10002] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget && !blockBusy) setBlockConfirmOpen(false); }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5">
            <h4 className="text-base font-extrabold text-slate-900 dark:text-slate-100">Chặn liên lạc?</h4>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              Chặn liên lạc với người dùng này? Hai bên sẽ không thể gửi tin nhắn mới cho đến khi bỏ chặn.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={blockBusy}
                onClick={() => setBlockConfirmOpen(false)}
                className="h-10 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={blockBusy}
                onClick={handleConfirmBlockPeer}
                className="h-10 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
              >
                {blockBusy ? 'Đang xử lý…' : 'Chặn người dùng'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};

export default Inbox;
