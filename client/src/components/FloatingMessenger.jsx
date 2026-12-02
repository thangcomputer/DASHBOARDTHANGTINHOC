/**
 * Chat nổi kiểu Messenger:
 * - Panel "Hỗ trợ online" (danh bạ) tách khỏi cửa sổ chat
 * - Mỗi người = 1 chat-head tròn; bấm head → mở cửa sổ, người trước thu thành head
 * - Gửi text / link / ảnh (không thay Inbox)
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Headphones, Info, MessageCircle, MessageSquare, Minus, Search, Send, X, Circle,
  ImagePlus, Paperclip, Plus, Loader2, MoreVertical, Edit3, RotateCcw, Bot, UserRound, Check,
  Copy, Scaling, Calendar, Lock,
  Smile, Users,
} from 'lucide-react';
import ScheduleMessagePreviewModal, {
  resolveScheduleMessagePayload,
} from './ScheduleMessagePreviewModal';
import AiUsageIndicator, { AI_QUOTA_UPDATED_EVENT, emitAiQuotaUpdated } from './ui/AiUsageIndicator';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { getPresenceUserId } from '../utils/presence';
import { useData } from '../context/DataContext';
import { useFloatingMessenger } from '../context/FloatingMessengerContext';
import { useFreePortalMenu } from './student/dailyPractice/FreeFeatureLock';
import { isFreePortalSelfRegistrationStudent } from '../utils/enrollments';
import { isRealAvatar, resolveAvatarUrl } from '../utils/defaultAvatars';
import { normalizeChatRole } from '../utils/chatConversationId';
import { getMessagingRole } from '../lib/messagingRoles';
import { messagesAPI, aiSupportAPI, resolveMediaUrl } from '../services/api';
import { useToast } from '../utils/useToast';
import {
  isSuperAdminViewer,
  isElevatedPresenceDirectoryViewer,
  buildSupportDirectory,
  findDesignatedSupportAgent,
  isDesignatedSupportContact,
} from '../utils/supportPresence';
import {
  AI_SUPPORT_PEER,
  isAiSupportPeer,
  canOfferHumanEscalation,
  lastMeaningfulAiReplyId,
  isAiSupportConversationId,
  buildAiSupportConversationId,
  AI_SUPPORT_STATUS,
  isHumanSupportSender,
  isAiWelcomeReply,
  isAiFaqChipLabel,
  TEACHER_WELCOME_CHIPS,
  STUDENT_WELCOME_CHIPS,
  isAwaitingAiReply,
} from '../utils/aiSupport';
import { MessageRichText } from '../utils/messageRichText';
import { copyableTextFromMessage } from '../utils/messageRichTextUtils';
import { buildChatStickerToken, getChatStickerFromMessage } from '../utils/chatStickers';
import { getChatFileType } from '../utils/chatFileType';
import ScreenCaptureButton from './ScreenCaptureButton';
import StickerPicker from './StickerPicker';
import ChatStickerImage from './ChatStickerImage';
import AiAutoReplyComposerControl, {
  AiAutoReplyStatusBanner,
  AiAutoReplyMessageHeader,
  AiAutoReplyMessageFooter,
  isAiAutoReplyMessage,
} from './AiAutoReplyComposerControl';
import { isFreePortalLocked } from './student/dailyPractice/FreeFeatureLock';
import { useLanguage } from '../context/LanguageContext';
import { translateText } from '../../../shared/i18n/translate.mjs';

const ROLE_LABEL = {
  admin: 'Quản trị viên',
  staff: 'Giáo vụ / Hỗ trợ',
  teacher: 'GV',
  student: 'HV',
  SUPER_ADMIN: 'Super Admin',
  HIGH_ADMIN: 'Admin cấp cao',
  ADMIN_STAFF: 'Giáo vụ',
  SUPPORT: 'Hỗ trợ',
  LEGACY_ROOT: 'Super Admin',
};
const CHAT_ROLE_LABEL = {
  admin: 'Quản trị viên',
  staff: 'Hỗ trợ trực tiếp',
  teacher: 'Giảng viên',
  student: 'Học viên',
};
const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|bmp|svg)(\?|$)/i;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const CHAT_FILE_ACCEPT = '.jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z,.txt,.mp4,.webm,.mp3,.wav';
const FM_SIZE_KEY = 'cms_fm_win_size';
const FM_SIZE_DEFAULT = { w: 400, h: 480 };
const FM_DRAFT_KEY_PREFIX = 'cms_fm_draft_v1';

function readChatDraft(storageKey) {
  try {
    return localStorage.getItem(storageKey) || '';
  } catch {
    return '';
  }
}

function persistChatDraft(storageKey, text) {
  try {
    if (text) localStorage.setItem(storageKey, text);
    else localStorage.removeItem(storageKey);
  } catch {
    // Draft persistence is best-effort when browser storage is unavailable.
  }
}

function readFmSize() {
  try {
    const raw = localStorage.getItem(FM_SIZE_KEY);
    if (!raw) return { ...FM_SIZE_DEFAULT };
    const parsed = JSON.parse(raw);
    const w = Number(parsed.w);
    const h = Number(parsed.h);
    if (!Number.isFinite(w) || !Number.isFinite(h)) return { ...FM_SIZE_DEFAULT };
    return clampFmSize(w, h);
  } catch {
    return { ...FM_SIZE_DEFAULT };
  }
}

function clampFmSize(w, h) {
  const maxW = Math.max(320, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 24);
  const maxH = Math.max(360, (typeof window !== 'undefined' ? window.innerHeight : 800) - 72);
  return {
    w: Math.min(Math.max(320, Math.round(w)), Math.min(760, maxW)),
    h: Math.min(Math.max(380, Math.round(h)), Math.min(860, maxH)),
  };
}

function persistFmSize(size) {
  try { localStorage.setItem(FM_SIZE_KEY, JSON.stringify(size)); } catch { /* ignore */ }
}

async function copyMessageToClipboard(text) {
  const plain = copyableTextFromMessage(text);
  if (!plain) return false;
  try {
    await navigator.clipboard.writeText(plain);
    return true;
  } catch {
    return false;
  }
}

function CopyHoverButton({ text }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  if (!String(text || '').trim() || text === '[Hình ảnh]') return null;
  return (
    <button
      type="button"
      className="cms-fm-copy shrink-0"
      title="Sao chép"
      aria-label="Sao chép tin nhắn"
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const ok = await copyMessageToClipboard(text);
        if (!ok) {
          toast.error('Không sao chép được');
          return;
        }
        setCopied(true);
        toast.success('Đã sao chép');
        window.setTimeout(() => setCopied(false), 1200);
      }}
    >
      {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
    </button>
  );
}

function TypingIndicator({ label = 'Đang gõ' }) {
  return (
    <div className="cms-fm-typing justify-start">
      <span className="text-[11px] text-slate-500 font-medium">{label}</span>
      <span className="cms-fm-typing__dots" aria-hidden="true">
        <span /><span /><span />
      </span>
    </div>
  );
}

function isImageMessage(m) {
  if (!m || m.isRecalled) return false;
  if (m.messageType === 'image') return true;
  if (m.messageType === 'file' && m.fileUrl && IMAGE_EXT_RE.test(`${m.fileName || ''} ${m.fileUrl || ''}`)) {
    return true;
  }
  return false;
}

function isAssistantSender(m) {
  const sid = String(m?.senderId || '');
  if (sid === AI_SUPPORT_PEER.id || sid === 'system') return true;
  return String(m?.senderRole || '').toLowerCase() === 'system';
}

function isOutgoingMessengerMessage(m, meId) {
  const sid = String(m?.senderId || '');
  const me = String(meId || '');
  if (!sid || !me || isAssistantSender(m)) return false;
  return sid === me;
}

function AvatarImage({ user, className = '', alt = '' }) {
  const [src, setSrc] = useState(() => resolveAvatarUrl(user));
  const fallbackSrc = useMemo(
    () => resolveAvatarUrl({ ...user, avatar: '' }),
    [user],
  );

  useEffect(() => {
    setSrc(resolveAvatarUrl(user));
  }, [user]);

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => {
        if (src !== fallbackSrc) setSrc(fallbackSrc);
      }}
    />
  );
}

function ReactionPicker({ msgId, isMine, onReact, myReactions = [] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  return (
    <div className="relative flex items-center shrink-0" ref={ref}>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className="cms-fm-reaction-trigger w-9 h-9 flex items-center justify-center text-slate-400 hover:text-pink-500 transition rounded-full hover:bg-white hover:shadow-sm opacity-70 sm:opacity-0 sm:group-hover:opacity-100"
        title="Thả cảm xúc"
        aria-label="Thả cảm xúc"
        aria-expanded={open}
      >
        <Smile size={14} />
      </button>
      {open ? (
        <div
          className={`absolute bottom-full mb-1 ${isMine ? 'right-0' : 'left-0'} z-[200] flex items-center gap-1 rounded-full border border-slate-100 bg-white px-2 py-1.5 shadow-xl`}
          onClick={(event) => event.stopPropagation()}
        >
          {[
            { type: 'heart', label: 'Tim', icon: '❤️', active: 'bg-emerald-50' },
            { type: 'like', label: 'Thích', icon: '👍', active: 'bg-blue-50' },
          ].map((reaction) => (
            <button
              key={reaction.type}
              type="button"
              onClick={() => {
                onReact?.(msgId, reaction.type);
                setOpen(false);
              }}
              className={`cms-fm-reaction-option w-9 h-9 flex items-center justify-center rounded-full text-lg transition hover:scale-110 ${myReactions.includes(reaction.type) ? reaction.active : ''}`}
              title={reaction.label}
              aria-label={reaction.label}
            >
              {reaction.icon}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MessageReactions({ m, mine, meId, onReact, enabled = true }) {
  if (!enabled) return null;
  if (!Array.isArray(m?.reactions) || m.reactions.length === 0) {
    return (
      <ReactionPicker
        msgId={m.id || m._id}
        isMine={mine}
        onReact={onReact}
        myReactions={[]}
      />
    );
  }
  const heartCount = m.reactions.filter((reaction) => reaction.type === 'heart').length;
  const likeCount = m.reactions.filter((reaction) => reaction.type === 'like').length;
  const myReactions = m.reactions
    .filter((reaction) => String(reaction.userId) === String(meId))
    .map((reaction) => reaction.type);
  return (
    <div className="flex items-end gap-1">
      {(heartCount > 0 || likeCount > 0) ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-100 bg-white px-1.5 py-0.5 text-[11px] shadow-sm">
          {heartCount > 0 ? <span>{`❤️${heartCount > 1 ? ` ${heartCount}` : ''}`}</span> : null}
          {likeCount > 0 ? <span>{`👍${likeCount > 1 ? ` ${likeCount}` : ''}`}</span> : null}
        </span>
      ) : null}
      <ReactionPicker
        msgId={m.id || m._id}
        isMine={mine}
        onReact={onReact}
        myReactions={myReactions}
      />
    </div>
  );
}

function MessageBubble({
  m,
  mine,
  meId,
  onReact,
  reactionsEnabled = true,
  senderLabel = '',
  chips = null,
  onChip,
  onSchedulePreview,
}) {
  if (m.isRecalled) {
    return (
      <div className={`cms-fm-bubble ${mine ? 'is-mine' : 'is-theirs'} opacity-70 italic w-fit max-w-[88%]`}>
        Tin nhắn đã thu hồi
      </div>
    );
  }

  if (m.messageType === 'system') {
    const scheduleInfo = resolveScheduleMessagePayload(m);
    return (
      <div className="w-full flex justify-center">
        <span className="inline-flex items-center gap-1.5 max-w-[95%] text-[11px] text-center text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 font-semibold leading-snug">
          <span className="min-w-0">{m.content}</span>
          {scheduleInfo ? (
            <button
              type="button"
              onClick={() => onSchedulePreview?.(scheduleInfo)}
              className="shrink-0 w-6 h-6 rounded-full bg-violet-100 text-violet-700 hover:bg-violet-200 flex items-center justify-center transition"
              title="Xem chi tiết lịch"
              aria-label="Xem chi tiết lịch"
            >
              <Calendar size={12} />
            </button>
          ) : null}
        </span>
      </div>
    );
  }

  const isAiAuto = isAiAutoReplyMessage(m);
  const nameLabel = senderLabel || (!mine && !isAiAuto && isHumanSupportSender(m)
    ? (m.senderName || 'Nhân viên hỗ trợ')
    : null);
  const nameLabelClass = senderLabel
    ? 'text-[10px] font-bold text-violet-700 mb-0.5 px-1'
    : 'text-[10px] font-bold text-emerald-700 mb-0.5 px-1';

  const sticker = getChatStickerFromMessage(m);
  if (sticker) {
    const sentAt = new Date(m.time || m.createdAt || '');
    const timeLabel = Number.isNaN(sentAt.getTime())
      ? ''
      : new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(sentAt);
    const read = Boolean(m.isRead ?? m.read);
    const status = String(m.id || '').startsWith('temp_') ? 'Đang gửi' : read ? 'Đã xem' : 'Đã gửi';

    return (
      <div className="w-fit max-w-[88%]">
        {nameLabel ? <p className={nameLabelClass}>{nameLabel}</p> : null}
        <div className="cms-chat-sticker-message">
          <ChatStickerImage sticker={sticker} allowFallback className="cms-chat-sticker-image" />
        </div>
        {(timeLabel || mine) ? (
          <p className={`cms-chat-sticker-meta ${mine ? 'text-right' : 'text-left'}`}>
            {timeLabel}{timeLabel && mine ? ' · ' : ''}{mine ? status : ''}
          </p>
        ) : null}
        <MessageReactions m={m} mine={mine} meId={meId} onReact={onReact} enabled={reactionsEnabled} />
      </div>
    );
  }

  if (isImageMessage(m) && m.fileUrl) {
    return (
      <div className="w-fit max-w-[88%]">
        {nameLabel ? <p className={nameLabelClass}>{nameLabel}</p> : null}
        <div className={`cms-fm-bubble cms-fm-bubble--media ${mine ? 'is-mine' : 'is-theirs'}`}>
          <a href={resolveMediaUrl(m.fileUrl)} target="_blank" rel="noreferrer" className="block">
            <img
              src={resolveMediaUrl(m.fileUrl)}
              alt={m.fileName || 'Hình ảnh'}
              className="cms-fm-img"
            />
          </a>
          {m.content && m.content !== '[Hình ảnh]' && (
            <div className="mt-1.5 whitespace-pre-wrap break-words px-0.5">
              <MessageRichText text={m.content} mine={mine} />
            </div>
          )}
        </div>
        <MessageReactions m={m} mine={mine} meId={meId} onReact={onReact} enabled={reactionsEnabled} />
      </div>
    );
  }

  if (m.messageType === 'file' && m.fileUrl) {
    const fileType = getChatFileType(m.fileName, m.fileUrl);
    return (
      <div className="w-fit max-w-[88%]">
        {nameLabel ? <p className={nameLabelClass}>{nameLabel}</p> : null}
        <div className={`cms-fm-bubble ${mine ? 'is-mine' : 'is-theirs'}`}>
          <a
            href={resolveMediaUrl(m.fileUrl)}
            target="_blank"
            rel="noreferrer"
            className={`cms-fm-file ${mine ? 'is-mine' : ''}`}
          >
            <span className={`mr-2 inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md px-1 text-[9px] font-black tracking-wide ${fileType.badgeClass}`}>
              {fileType.extension}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{m.fileName || 'Tệp đính kèm'}</span>
              <span className="text-[10px] opacity-60">{fileType.label}</span>
            </span>
          </a>
        </div>
        <MessageReactions m={m} mine={mine} meId={meId} onReact={onReact} enabled={reactionsEnabled} />
      </div>
    );
  }

  let displayContent = String(m.content || '');
  let extractedChips = [...(chips || [])];

  if (!mine) {
    const suggestionRe = /\[GỢI Ý:\s*(.*?)\]/gi;
    let match;
    while ((match = suggestionRe.exec(displayContent)) !== null) {
      const suggestions = match[1].split('|').map((s) => s.trim()).filter(Boolean);
      suggestions.forEach((s, idx) => {
        extractedChips.push({ id: `sug-${match.index}-${idx}`, label: s });
      });
    }
    displayContent = displayContent.replace(/\[GỢI Ý:\s*(.*?)\]/gi, '').trim();
  }

  return (
    <div className="w-fit max-w-[88%]">
      {!mine && isAiAuto ? <AiAutoReplyMessageHeader isMine={false} /> : null}
      {nameLabel ? <p className={nameLabelClass}>{nameLabel}</p> : null}
      <div className={`cms-fm-bubble ${mine ? 'is-mine' : 'is-theirs'} ${isAiAuto ? '!border-emerald-200 !bg-emerald-50/60' : ''}`}>
        <div className="whitespace-pre-wrap">
          <MessageRichText text={displayContent} mine={mine} />
        </div>
        {isAiAuto ? <AiAutoReplyMessageFooter msg={m} /> : null}
        {Array.isArray(extractedChips) && extractedChips.length > 0 ? (
          <div className="mt-2 flex flex-col gap-1.5">
            {extractedChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => onChip?.(chip)}
                className="w-full text-left text-[12px] font-semibold leading-snug px-3 py-2 rounded-lg border border-emerald-200 bg-[#d4edda] text-emerald-900 hover:bg-emerald-100"
              >
                {chip.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <MessageReactions m={m} mine={mine} meId={meId} onReact={onReact} enabled={reactionsEnabled} />
    </div>
  );
}

function ChatWindow({
  tab, meId, draftStorageKey, messages, onClose, onMinimize, onSend, onSendFile, onSendExistingImage, onRecall, onReact, onlineUsers = [], isSuper = false,
  peerTyping = false, isAiPeer = false, aiStatus = AI_SUPPORT_STATUS.AI_ACTIVE,
  canShowEscalate = false, feedbackPhase = '', supportOnline = false,
  onEscalate, onResetAi, onEndAi, onAgree, onDisagree, onMoreYes, onMoreNo,
  onDisagreeReason, onDisagree2, onFinalExplain, onFinalStaff,
  escalating = false, resettingAi = false,
  onTypingStart, onTypingStop,
  sending = false,
  imageQuota = { allowed: true, remaining: 5, limit: 5, used: 0 },
  questionQuota = { applies: false, remaining: null, limit: 10, used: 0 },
  viewerRole = 'student',
  fullPage = false,
  canManageAiAutoReply = false,
  showAiAutoReplyButton = false,
  aiAutoReplyIneligibleReason = '',
  isAdminViewer = false,
  aiAutoReplyState = null,
  onAiAutoReplyStateChange,
  readOnly = false,
  readOnlyReason = '',
}) {
  const toast = useToast();
  const { language } = useLanguage();
  const [text, setText] = useState(() => readChatDraft(draftStorageKey));
  const [uploading, setUploading] = useState(false);
  const [pendingImage, setPendingImage] = useState(null);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const infoPopupRef = useRef(null);
  const pendingUrlRef = useRef('');
  const [activeMsgOptions, setActiveMsgOptions] = useState(null);
  const [schedulePreview, setSchedulePreview] = useState(null);
  const messagesBodyRef = useRef(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const imageRef = useRef(null);
  const attachmentRef = useRef(null);
  const stickerSendingRef = useRef(false);
  const typingTimerRef = useRef(null);
  const typingActiveRef = useRef(false);
  const [winSize, setWinSize] = useState(readFmSize);
  const resizeRef = useRef({ active: false, x: 0, y: 0, w: 0, h: 0 });
  const [, setAiWaitTick] = useState(0);
  const awaitingAiReply = isAiPeer
    && aiStatus === AI_SUPPORT_STATUS.AI_ACTIVE
    && isAwaitingAiReply(messages, meId);
  const aiSessionEnded = isAiPeer
    && (aiStatus === AI_SUPPORT_STATUS.CLOSED || feedbackPhase === 'ended');

  useEffect(() => {
    if (!awaitingAiReply) return undefined;
    const timer = window.setInterval(() => setAiWaitTick((tick) => tick + 1), 5000);
    return () => window.clearInterval(timer);
  }, [awaitingAiReply]);

  useEffect(() => {
    persistChatDraft(draftStorageKey, text);
  }, [draftStorageKey, text]);

  useEffect(() => {
    if (!infoOpen) return undefined;
    const closeOnOutsidePointer = (event) => {
      if (!infoPopupRef.current?.contains(event.target)) setInfoOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer);
  }, [infoOpen]);

  const isOnline = useMemo(() => {
    if (isAiSupportPeer(tab.user)) return true;
    if (tab.user?.isGroup) return false;
    const peerId = String(tab.user.id || '');
    if (!peerId || !Array.isArray(onlineUsers)) return false;
    return onlineUsers.some(u => getPresenceUserId(u) === peerId);
  }, [onlineUsers, tab.user.id, tab.user.isGroup]);

  const displayRoleLabel = useMemo(() => {
    const adminRole = String(tab.user.adminRole || '').toUpperCase();
    if (adminRole === 'SUPPORT' || adminRole === 'ADMIN_STAFF') return 'Hỗ trợ trực tiếp';
    return CHAT_ROLE_LABEL[normalizeChatRole(tab.user.role)]
      || ROLE_LABEL[tab.user.role]
      || tab.user.role
      || 'Hỗ trợ viên';
  }, [tab.user.adminRole, tab.user.role]);

  const displayName = useMemo(() => {
    if (isAiPeer && (
      aiStatus === AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT
      || aiStatus === AI_SUPPORT_STATUS.SUPPORT_ACTIVE
    )) {
      return 'Hỗ trợ trực tiếp';
    }
    return tab.user.name || 'Hỗ trợ viên';
  }, [tab.user.name, isAiPeer, aiStatus]);

  const lastWelcomeIdx = useMemo(() => {
    if (!isAiPeer) return -1;
    return messages.reduce((acc, x, i) => (isAiWelcomeReply(x.content) ? i : acc), -1);
  }, [isAiPeer, messages]);

  const welcomeChips = viewerRole === 'teacher'
    ? TEACHER_WELCOME_CHIPS
    : viewerRole === 'student'
      ? STUDENT_WELCOME_CHIPS
      : null;

  const showWelcomeChips = useMemo(() => {
    if (!welcomeChips || lastWelcomeIdx < 0) return false;
    if (aiStatus !== AI_SUPPORT_STATUS.AI_ACTIVE) return false;
    return !messages.slice(lastWelcomeIdx + 1).some((x) => (
      x.messageType !== 'system'
      && String(x.senderId || '') !== 'ai_support'
      && !x.isRecalled
    ));
  }, [welcomeChips, lastWelcomeIdx, aiStatus, messages]);

  const displayMessages = useMemo(() => {
    if (!isAiPeer || messages.some((message) => isAiWelcomeReply(message.content))) {
      return messages;
    }
    const audience = viewerRole === 'teacher' ? 'Thầy/Cô' : 'Bạn';
    return [{
      id: `ai-welcome-${tab.id}`,
      senderId: AI_SUPPORT_PEER.id,
      senderName: AI_SUPPORT_PEER.name,
      senderRole: AI_SUPPORT_PEER.role,
      content: `Xin chào ${audience}! Em là Trợ lý AI Tin Học của Thắng Tin Học. Em hỗ trợ Word, Excel, PowerPoint, MOS, LMS và giảng dạy. Thầy/Cô hỏi gì ạ?`,
      messageType: 'text',
      read: true,
      time: new Date(),
      isWelcomeFallback: true,
    }, ...messages];
  }, [isAiPeer, messages, tab.id, viewerRole]);
  const visibleMessages = useMemo(() => {
    const query = messageSearchQuery.trim().toLocaleLowerCase('vi');
    if (!query) return displayMessages;
    return displayMessages.filter((message) => String(message.content || '').toLocaleLowerCase('vi').includes(query));
  }, [displayMessages, messageSearchQuery]);

  const [statusFlash, setStatusFlash] = useState('');
  const prevAiStatusRef = useRef(aiStatus);

  useEffect(() => {
    if (!isAiPeer) return undefined;
    if (prevAiStatusRef.current === aiStatus) return undefined;
    prevAiStatusRef.current = aiStatus;
    let text = '';
    if (aiStatus === AI_SUPPORT_STATUS.SUPPORT_ACTIVE) {
      text = 'Đã kết nối nhân viên hỗ trợ';
    } else if (aiStatus === AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT) {
      text = supportOnline
        ? 'Đã gửi yêu cầu hỗ trợ - nhân viên sẽ tiếp nhận tại đây.'
        : 'Đã gửi yêu cầu. Chưa có nhân viên trực tuyến - bạn cứ nhắn tiếp.';
    }
    if (!text) {
      setStatusFlash('');
      return undefined;
    }
    setStatusFlash(text);
    const timer = setTimeout(() => setStatusFlash(''), 4500);
    return () => clearTimeout(timer);
  }, [aiStatus, isAiPeer, supportOnline]);

  useLayoutEffect(() => {
    const body = messagesBodyRef.current;
    if (!body) return undefined;
    const scrollToLatest = () => {
      body.scrollTop = body.scrollHeight;
      endRef.current?.scrollIntoView({ block: 'end' });
    };
    scrollToLatest();
    const frame = requestAnimationFrame(scrollToLatest);
    return () => cancelAnimationFrame(frame);
  }, [displayMessages.length, messages.length, tab.id, peerTyping, sending, awaitingAiReply]);

  useEffect(() => {
    inputRef.current?.focus();
    return () => {
      if (typingActiveRef.current && onTypingStop) onTypingStop(tab.id);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [tab.id, onTypingStop]);

  useEffect(() => {
    setPendingImage(null);
    if (pendingUrlRef.current) {
      URL.revokeObjectURL(pendingUrlRef.current);
      pendingUrlRef.current = '';
    }
  }, [tab.id]);

  useEffect(() => () => {
    if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
  }, []);

  useEffect(() => {
    const handleClickOutside = () => setActiveMsgOptions(null);
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  const handleRecallMessage = async (msgId) => {
    try {
      if (onRecall) {
        await onRecall(msgId);
        toast.success('Đã thu hồi tin nhắn');
      }
    } catch {
      toast.error('Không thể thu hồi tin nhắn');
    }
  };

  const handleReaction = async (msgId, type) => {
    if (readOnly) return;
    try {
      await onReact?.(msgId, type);
    } catch (error) {
      toast.error(error?.message || 'Không thể thả cảm xúc');
    }
  };

  const handleEditMessage = (msg) => {
    if (readOnly) return;
    const raw = typeof msg === 'string' ? { content: msg } : (msg || {});
    const content = String(raw.content || '').trim();
    const caption = content && content !== '[Hình ảnh]' ? content : '';
    const hasImage = isImageMessage(raw) && Boolean(raw.fileUrl);

    if (!caption && !hasImage) return;

    if (pendingUrlRef.current) {
      URL.revokeObjectURL(pendingUrlRef.current);
      pendingUrlRef.current = '';
    }

    if (hasImage) {
      setPendingImage({
        file: null,
        url: resolveMediaUrl(raw.fileUrl),
        name: raw.fileName || 'ảnh',
        existingFileUrl: String(raw.fileUrl),
      });
    } else {
      setPendingImage(null);
    }

    setText(caption);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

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

  const talkingToHuman = isAiPeer && (
    aiStatus === AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT
    || aiStatus === AI_SUPPORT_STATUS.SUPPORT_ACTIVE
  );
  const aiImageLimited = Boolean(isAiPeer && !talkingToHuman);
  const rawImgPercentLeft = imageQuota?.percentLeft ?? imageQuota?.remaining;
  const aiImageLeft = rawImgPercentLeft == null ? NaN : Number(rawImgPercentLeft);
  const rawImgLimit = imageQuota?.limit === null || imageQuota?.limit === undefined || imageQuota?.limit === ''
    ? NaN
    : Number(imageQuota.limit);
  const imageLimit = Number.isFinite(rawImgLimit) ? rawImgLimit : 100;
  const imageDisallowed = Boolean(aiImageLimited && (imageQuota?.allowed === false || imageLimit === 0));
  const imageBlocked = aiImageLimited && (imageDisallowed || !(aiImageLeft > 0));
  const canAttachImage = !isAiPeer || talkingToHuman || (aiImageLimited && !imageBlocked);
  const questionLimited = Boolean(isAiPeer && !talkingToHuman && questionQuota?.applies);
  const rawQuestionLeft = questionQuota?.percentLeft ?? questionQuota?.remaining;
  const questionLeft = rawQuestionLeft == null ? NaN : Number(rawQuestionLeft);
  const questionBlocked = questionLimited && !(questionLeft > 0);

  const applyWinSize = useCallback((next) => {
    const clamped = clampFmSize(next.w, next.h);
    setWinSize(clamped);
    persistFmSize(clamped);
  }, []);

  const startResize = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    resizeRef.current = {
      active: true,
      x: e.clientX,
      y: e.clientY,
      w: winSize.w,
      h: winSize.h,
    };
    const onMove = (ev) => {
      if (!resizeRef.current.active) return;
      const dw = resizeRef.current.x - ev.clientX;
      const dh = resizeRef.current.y - ev.clientY;
      applyWinSize({ w: resizeRef.current.w + dw, h: resizeRef.current.h + dh });
    };
    const onUp = () => {
      resizeRef.current.active = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [winSize, applyWinSize]);

  const toggleWide = useCallback(() => {
    const wide = winSize.w >= 560;
    applyWinSize(wide ? FM_SIZE_DEFAULT : { w: 640, h: Math.max(winSize.h, 560) });
  }, [winSize, applyWinSize]);

  const clearPendingImage = () => {
    if (pendingUrlRef.current) {
      URL.revokeObjectURL(pendingUrlRef.current);
      pendingUrlRef.current = '';
    }
    setPendingImage(null);
  };

  const stageImage = (file) => {
    if (!file || uploading || imageBlocked) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Chỉ đính kèm ảnh.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error('Ảnh quá lớn (tối đa 10MB)');
      return;
    }
    if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    const url = URL.createObjectURL(file);
    pendingUrlRef.current = url;
    setPendingImage({ file, url, name: file.name });
    inputRef.current?.focus();
  };

  const stageAttachment = (file) => {
    if (!file || uploading || sending) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error('Tệp quá lớn (tối đa 10MB)');
      return;
    }
    if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    const url = URL.createObjectURL(file);
    pendingUrlRef.current = url;
    setPendingImage({
      file,
      url,
      name: file.name,
      isImage: file.type.startsWith('image/'),
    });
    inputRef.current?.focus();
  };

  const submit = async (e) => {
    e?.preventDefault?.();
    if (readOnly) return;
    const body = text.trim();
    if (uploading || sending) return;
    if (questionBlocked) {
      toast.error('Bạn đã dùng hết 100% hạn mức AI hôm nay (0% còn lại). Bấm Cần nhân viên hỗ trợ nếu vẫn cần giúp.');
      return;
    }
    if (!body && !pendingImage) return;
    if (typingActiveRef.current && onTypingStop) {
      typingActiveRef.current = false;
      onTypingStop(tab.id);
    }
    if (pendingImage?.file) {
      setUploading(true);
      try {
        const ok = await onSendFile(tab, pendingImage.file, body);
        if (ok !== false) {
          setText('');
          clearPendingImage();
        }
      } catch (err) {
        toast?.error(err?.message || 'Gửi ảnh thất bại');
      } finally {
        setUploading(false);
      }
      return;
    }
    if (pendingImage?.existingFileUrl && onSendExistingImage) {
      setUploading(true);
      try {
        const ok = await onSendExistingImage(
          tab,
          pendingImage.existingFileUrl,
          body,
          pendingImage.name || '',
        );
        if (ok !== false) {
          setText('');
          clearPendingImage();
        }
      } catch (err) {
        toast?.error(err?.message || 'Gửi ảnh thất bại');
      } finally {
        setUploading(false);
      }
      return;
    }
    try {
      const sent = await onSend(tab, body);
      if (sent !== false) setText('');
    } catch (err) {
      toast?.error(err?.message || 'Gửi tin nhắn thất bại');
    }
  };

  const handleInputChange = (e) => {
    if (readOnly) return;
    setText(e.target.value);
    if (!onTypingStart) return;
    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      onTypingStart(tab.id);
    }
  };

  const handleInputFocus = () => {
    if (readOnly || !onTypingStart || typingActiveRef.current) return;
    typingActiveRef.current = true;
    onTypingStart(tab.id);
  };

  const handleEmojiInsert = (emoji) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? text.length;
    const end = input?.selectionEnd ?? start;
    setText(`${text.slice(0, start)}${emoji}${text.slice(end)}`);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const handleStickerSend = async (sticker) => {
    if (readOnly || stickerSendingRef.current || uploading || sending || pendingImage || questionBlocked) return false;
    const token = buildChatStickerToken(sticker.id);
    if (!token) return false;

    stickerSendingRef.current = true;
    try {
      return await onSend(tab, token, { type: 'sticker', sticker_id: sticker.id });
    } finally {
      stickerSendingRef.current = false;
    }
  };

  const handleInputBlur = () => {
    persistChatDraft(draftStorageKey, text);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (typingActiveRef.current && onTypingStop) {
      typingActiveRef.current = false;
      onTypingStop(tab.id);
    }
  };

  const pickImage = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stageImage(file);
  };

  const handlePaste = (e) => {
    if (isAiPeer && imageBlocked) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    let imageFile = null;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        imageFile = items[i].getAsFile();
        break;
      }
    }
    if (!imageFile || uploading) return;
    e.preventDefault();
    stageImage(imageFile);
  };

  return (
    <div
      className={`cms-fm-window is-active${fullPage ? ' is-full-page' : ''}`}
      style={{ width: winSize.w, height: winSize.h, maxWidth: 'calc(100vw - 1rem)', maxHeight: 'calc(100dvh - 5rem)' }}
    >
      <button
        type="button"
        className="cms-fm-resize"
        title="Kéo góc để phóng to / thu nhỏ"
        aria-label="Kéo để đổi kích thước khung chat"
        onPointerDown={startResize}
        onDoubleClick={() => applyWinSize(FM_SIZE_DEFAULT)}
      >
        <Scaling size={14} />
      </button>
      <div className="cms-fm-window__head">
        {fullPage ? (
          <button
            type="button"
            className="cms-fm-icon-btn"
            onClick={() => onClose(tab.id)}
            aria-label="Quay lại trang hỗ trợ"
          >
            <ArrowLeft size={18} />
          </button>
        ) : null}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="relative shrink-0">
            {tab.user?.isGroup ? (
              <span className="w-9 h-9 rounded-full flex items-center justify-center bg-gradient-to-br from-emerald-500 to-emerald-700 text-white ring-1 ring-emerald-200">
                <Users size={19} strokeWidth={2.4} />
              </span>
            ) : isAiPeer ? (
              <span className="w-9 h-9 rounded-full flex items-center justify-center bg-emerald-600 text-white ring-1 ring-emerald-200 shadow-sm">
                <Bot size={20} strokeWidth={2.3} />
              </span>
            ) : (
              <AvatarImage
                user={{ ...tab.user, role: tab.user.role === 'admin' && !isSuper ? 'staff' : tab.user.role, name: displayName }}
                className={`w-9 h-9 rounded-full object-cover ring-1 ring-slate-200 ${isRealAvatar(tab.user?.avatar) ? 'cms-fm-avatar--photo' : ''}`}
              />
            )}
            <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white ${aiSessionEnded ? 'bg-slate-300' : (isOnline || isAiPeer ? 'bg-emerald-500' : 'bg-slate-300')}`} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-slate-900 truncate leading-tight">
              {isAiPeer ? 'Trợ lý AI' : displayName}
            </p>
            <p className={`text-[10px] font-semibold ${tab.user?.isGroup ? 'text-slate-500' : (aiSessionEnded ? 'text-slate-400' : (isOnline || isAiPeer ? 'text-emerald-600' : 'text-slate-400'))}`}>
              {isAiPeer
                ? (aiSessionEnded ? 'Phiên hỗ trợ đã kết thúc' : 'Đang trực tuyến')
                : tab.user?.isGroup
                  ? (() => {
                    const memberCount = Array.isArray(tab.user?.participants) ? tab.user.participants.length : 0;
                    return memberCount > 0 ? `${memberCount} thành viên` : 'Nhóm trò chuyện';
                  })()
                  : `${displayRoleLabel} · ${isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {fullPage && !isAiPeer ? (
            <>
              <button
                type="button"
                className="cms-fm-icon-btn"
                onClick={() => {
                  setMessageSearchOpen((open) => !open);
                  setMessageSearchQuery('');
                  setInfoOpen(false);
                }}
                aria-label={messageSearchOpen ? 'Đóng tìm kiếm tin nhắn' : 'Tìm kiếm tin nhắn'}
                title="Tìm trong tin nhắn"
              >
                <Search size={18} />
              </button>
              <button
                type="button"
                className="cms-fm-icon-btn"
                onClick={() => {
                  setInfoOpen((open) => !open);
                  setMessageSearchOpen(false);
                }}
                aria-label={infoOpen ? 'Đóng thông tin liên hệ' : 'Thông tin liên hệ'}
                title="Thông tin liên hệ"
              >
                <Info size={18} />
              </button>
            </>
          ) : null}
          {!fullPage ? (
            <>
              <button
                type="button"
                className="cms-fm-icon-btn"
                onClick={toggleWide}
                title={winSize.w >= 560 ? 'Thu về kích thước mặc định' : 'Phóng rộng khung chat'}
                aria-label={winSize.w >= 560 ? 'Thu nhỏ khung' : 'Phóng rộng khung chat'}
              >
                <Scaling size={14} />
              </button>
              <button type="button" className="cms-fm-icon-btn" onClick={() => onMinimize(tab.id)} aria-label="Thu nhỏ thành biểu tượng">
                <Minus size={14} />
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="cms-fm-icon-btn"
            onClick={() => onClose(tab.id)}
            aria-label={fullPage ? 'Đóng hỗ trợ' : 'Đóng chat'}
            title={fullPage ? 'Đóng hỗ trợ' : 'Đóng chat'}
          >
            <X size={fullPage ? 16 : 14} />
          </button>
        </div>
      </div>
      {isAiPeer && statusFlash ? (
        <p className={`shrink-0 px-3 py-1.5 text-[10px] font-semibold text-center leading-snug border-b animate-in fade-in duration-200 ${aiStatus === AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT
          ? 'border-amber-100 bg-amber-50 text-amber-800'
          : 'border-emerald-100 bg-emerald-50 text-emerald-800'
          }`}>
          {statusFlash}
        </p>
      ) : null}

      {fullPage && !isAiPeer && messageSearchOpen ? (
        <div className="cms-fm-page-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={messageSearchQuery}
            onChange={(event) => setMessageSearchQuery(event.target.value)}
            placeholder="Tìm trong tin nhắn..."
            aria-label="Tìm trong tin nhắn"
            autoFocus
          />
          {messageSearchQuery ? (
            <span>{visibleMessages.length} kết quả</span>
          ) : null}
        </div>
      ) : null}
      {fullPage && !isAiPeer && infoOpen ? (
        <div ref={infoPopupRef} className="cms-fm-page-info" role="dialog" aria-label="Thông tin nhân viên">
          <div className="cms-fm-page-info__title">
            <Info size={16} aria-hidden="true" />
            <span>{isAiPeer ? 'Thông tin trợ lý' : 'Thông tin nhân viên'}</span>
          </div>
          <div className="cms-fm-page-info__field">
            <span>Tên nhân viên</span>
            <strong>{displayName || 'Chưa cập nhật'}</strong>
          </div>
          <div className="cms-fm-page-info__grid">
            <div className="cms-fm-page-info__field is-branch">
              <span>Chi nhánh</span>
              <strong>{tab.user.branchName || tab.user.branchCode || 'Chưa cập nhật'}</strong>
            </div>
            <div className="cms-fm-page-info__field is-phone">
              <span>Số điện thoại</span>
              <strong>{tab.user.branchPhone || tab.user.phone || 'Chưa cập nhật'}</strong>
            </div>
          </div>
          <div className="cms-fm-page-info__field">
            <span>Địa chỉ</span>
            <strong>{tab.user.address || 'Chưa cập nhật'}</strong>
          </div>
        </div>
      ) : null}

      <div ref={messagesBodyRef} className="cms-fm-window__body">
        {visibleMessages.length === 0 ? (
          messageSearchQuery ? (
            <p className="text-center text-[12px] text-slate-500 py-8">Không tìm thấy tin nhắn phù hợp.</p>
          ) : (
            fullPage ? null : (
              <p className="text-center text-[12px] text-slate-400 py-8 px-3 font-medium">
                {isAiPeer
                  ? 'Hỏi Trợ lý AI về tin học, Office, MOS, LMS…'
                  : `Chat với ${tab.user.name}. Có thể gửi ảnh, dán ảnh màn hình hoặc dán link.`}
              </p>
            )
          )
        ) : (
          visibleMessages.map((m, idx) => {
            const sentByMe = isOutgoingMessengerMessage(m, meId);
            const alignEnd = sentByMe && !(isAiPeer && isImageMessage(m));
            const msgId = m.id || m._id;
            const showOptions = activeMsgOptions === msgId;
            const isNearTop = idx < 3 || idx < messages.length / 2;
            const prev = idx > 0 ? messages[idx - 1] : null;
            if (
              m.messageType === 'system'
              && prev?.messageType === 'system'
              && String(prev.content || '').trim() === String(m.content || '').trim()
            ) {
              return null;
            }

            return (
              <div key={msgId} className={`group relative flex w-full items-center gap-1 ${m.messageType === 'system' ? 'justify-center' : (alignEnd ? 'justify-end' : 'justify-start')}`}>
                {sentByMe && !m.isRecalled && !readOnly && (
                  <div className="relative shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleEditMessage(m)}
                      className="w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                      title="Chỉnh sửa / Hỏi lại"
                    >
                      <Edit3 size={13} />
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMsgOptions(showOptions ? null : msgId);
                        }}
                        className="w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition"
                        title="Tùy chọn tin nhắn"
                      >
                        <MoreVertical size={14} />
                      </button>
                      {showOptions && (
                        <div
                          className={`absolute ${isNearTop ? 'top-full mt-1' : 'bottom-full mb-1'} left-0 z-[200] bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 w-36 text-xs font-semibold animate-in fade-in zoom-in-95 duration-150 shadow-slate-900/20`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMsgOptions(null);
                              handleRecallMessage(msgId);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-red-600 hover:bg-red-50 text-left transition font-bold"
                          >
                            <RotateCcw size={14} className="shrink-0 text-red-600" />
                            <span className="whitespace-nowrap">Thu hồi tin nhắn</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <MessageBubble
                  m={m}
                  mine={alignEnd}
                  meId={meId}
                  onReact={handleReaction}
                  reactionsEnabled={!isAiPeer && !readOnly}
                  senderLabel={isAiPeer && sentByMe && isImageMessage(m) && !alignEnd ? 'Bạn gửi' : ''}
                  chips={
                    isAiPeer
                      && (showWelcomeChips || m.isWelcomeFallback)
                      && (m.isWelcomeFallback || idx === lastWelcomeIdx)
                      ? welcomeChips
                      : null
                  }
                  onChip={(chip) => onSend(tab, translateText(chip.label, language))}
                  onSchedulePreview={setSchedulePreview}
                />
                {!isAiPeer && !m.isRecalled && m.messageType !== 'system' ? (
                  <CopyHoverButton text={m.content} />
                ) : null}
              </div>
            );
          })
        )}
        {peerTyping || sending || awaitingAiReply ? (
          <TypingIndicator
            label={isAiPeer && aiStatus === AI_SUPPORT_STATUS.AI_ACTIVE
              ? 'Trợ lý AI đang trả lời'
              : sending ? 'Đang gửi' : 'Đang gõ'}
          />
        ) : null}
        <div ref={endRef} />
      </div>

      {/* ── Feedback panel: đặt NGOÀI body để không che nội dung chat ── */}
      {isAiPeer ? (
        <div className="cms-fm-feedback-panel">
          {aiStatus === AI_SUPPORT_STATUS.AI_ACTIVE && !peerTyping && (questionBlocked || (imageBlocked && !imageDisallowed)) ? (
            <div className="space-y-2">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-[11px] font-semibold leading-snug text-amber-900">
                Bạn đã dùng hết 100% hạn mức AI hôm nay (0% còn lại).
                <span className="block mt-0.5 font-medium text-amber-800">
                  Reset 00:00 (giờ Việt Nam). Cần gấp → chuyển nhân viên hỗ trợ.
                </span>
              </div>
              <button
                type="button"
                disabled={escalating}
                onClick={() => onEscalate?.(tab)}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-amber-200 bg-amber-100 text-amber-900 text-[10px] font-black  tracking-wide hover:bg-amber-200 disabled:opacity-50 transition-colors"
              >
                {escalating ? <Loader2 size={14} className="animate-spin" /> : <UserRound size={14} />}
                Chuyển sang hỗ trợ trực tiếp
              </button>
            </div>
          ) : null}

          {/* Reset AI khi đã escalate/resolved */}
          {!aiSessionEnded && (aiStatus === AI_SUPPORT_STATUS.SUPPORT_RESOLVED
            || aiStatus === AI_SUPPORT_STATUS.CLOSED
            || aiStatus === AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT) ? (
            <button
              type="button"
              disabled={resettingAi}
              onClick={() => onResetAi?.(tab)}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl border border-violet-200 bg-violet-50 text-violet-900 text-[10px] font-black  tracking-wide hover:bg-violet-100 disabled:opacity-50 transition-colors"
            >
              {resettingAi ? <Loader2 size={14} className="animate-spin" /> : <Bot size={14} />}
              Hỏi Trợ lý AI
            </button>
          ) : null}

          {aiSessionEnded ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center space-y-2">
              <div>
                <p className="text-[11.5px] font-extrabold text-slate-800">Phiên trả lời với Trợ lý AI đã kết thúc</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Xin chào, hẹn gặp lại bạn.</p>
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={resettingAi}
                  onClick={() => onResetAi?.(tab)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                >
                  {resettingAi ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}
                  Bắt đầu phiên mới
                </button>
                {typeof onClose === 'function' ? (
                  <button
                    type="button"
                    onClick={() => onClose(tab.id)}
                    className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    Đóng
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Luồng feedback chính */}
          {!aiSessionEnded && aiStatus === AI_SUPPORT_STATUS.AI_ACTIVE && !peerTyping && !questionBlocked ? (
            <div className="space-y-1.5">

              {/* Bước 0: Lần 1 - đồng ý / không - chỉ hiện khi có AI reply và canShowEscalate */}
              {(!feedbackPhase || feedbackPhase === 'agree') && canShowEscalate ? (
                <>
                  <p className="text-[11px] text-slate-500 text-center font-semibold">Bạn đồng ý câu trả lời này không?</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => onAgree?.(tab)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-[10px] font-black  tracking-wide hover:bg-emerald-100 transition-colors">
                      <Check size={14} /> Có
                    </button>
                    <button type="button" onClick={() => onDisagree?.(tab)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-[10px] font-black  tracking-wide hover:bg-slate-50 transition-colors">
                      <X size={14} /> Không
                    </button>
                  </div>
                  <div className="flex justify-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => onEndAi?.(tab)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[10.5px] font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                    >
                      Đã hỗ trợ xong · Kết thúc phiên
                    </button>
                  </div>
                </>
              ) : null}

              {/* Bước 1: Chọn lý do không đồng ý (lần 1) */}
              {feedbackPhase === 'disagree_reason' ? (
                <>
                  <p className="text-[11px] text-slate-600 text-center font-semibold">Bạn chưa hài lòng vì?</p>
                  <div className="flex flex-col gap-1.5">
                    {[
                      { label: 'Tôi không hiểu chỗ này', value: 'unclear' },
                      { label: 'Câu trả lời chưa đúng trọng tâm', value: 'offtopic' },
                      { label: 'Nội dung còn ít quá', value: 'too_short' },
                    ].map((r) => (
                      <button key={r.value} type="button"
                        onClick={() => onDisagreeReason?.(tab, r.value)}
                        className="w-full flex items-center justify-start gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-[11px] font-semibold hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800 transition-colors text-left">
                        <MessageSquare size={13} className="shrink-0 text-slate-400" />
                        {r.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              {/* Bước 2: Đang chờ AI giải thích lại */}
              {feedbackPhase === 're_explain' ? (
                <p className="text-[11px] text-blue-700 bg-blue-50 border border-blue-100 rounded-xl px-3 py-2 text-center font-semibold leading-snug">
                  Trợ lý AI đang giải thích thêm cho bạn…
                </p>
              ) : null}

              {/* Bước 3: Lần 2 - đồng ý kết quả tiếp theo không? */}
              {feedbackPhase === 'disagree2' ? (
                <>
                  <p className="text-[11px] text-slate-600 text-center font-semibold">Bạn có đồng ý với kết quả tiếp theo này không?</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => onAgree?.(tab)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-[10px] font-black  tracking-wide hover:bg-emerald-100 transition-colors">
                      <Check size={14} /> Có
                    </button>
                    <button type="button" onClick={() => onDisagree2?.(tab)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-[10px] font-black  tracking-wide hover:bg-slate-50 transition-colors">
                      <X size={14} /> Không
                    </button>
                  </div>
                </>
              ) : null}

              {/* Bước 4: Lựa chọn cuối - giải thích thêm hay gặp nhân viên */}
              {feedbackPhase === 'final_choice' ? (
                <>
                  <p className="text-[11px] text-slate-600 text-center font-semibold">Bạn muốn?</p>
                  <div className="flex flex-col gap-1.5">
                    <button type="button" onClick={() => onFinalExplain?.(tab)}
                      className="w-full flex items-center justify-center gap-2 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-900 text-[10px] font-black  tracking-wide hover:bg-blue-100 transition-colors">
                      <Bot size={14} /> Giải thích thêm 1 lần nữa
                    </button>
                    <button type="button"
                      disabled={escalating}
                      onClick={() => onFinalStaff?.(tab)}
                      className="w-full flex items-center justify-center gap-2 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-[10px] font-black  tracking-wide hover:bg-amber-100 disabled:opacity-50 transition-colors">
                      {escalating ? <Loader2 size={14} className="animate-spin" /> : <UserRound size={14} />}
                      Gặp nhân viên trực tiếp
                    </button>
                  </div>
                </>
              ) : null}

              {/* Bước cuối: Đồng ý → hỏi thêm không */}
              {feedbackPhase === 'more' ? (
                <>
                  <p className="text-[11px] text-slate-600 text-center font-semibold">Bạn cần hỗ trợ thêm câu hỏi nào nữa không?</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => onMoreYes?.(tab)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-[10px] font-black  tracking-wide hover:bg-emerald-100 transition-colors">
                      <Check size={14} /> Có
                    </button>
                    <button type="button" onClick={() => onMoreNo?.(tab)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-[10px] font-black  tracking-wide hover:bg-slate-50 transition-colors">
                      <X size={14} /> Không
                    </button>
                  </div>
                </>
              ) : null}

              {feedbackPhase === 'invite' ? (
                <p className="text-[11px] text-violet-800 bg-violet-50 border border-violet-100 rounded-xl px-3 py-2 text-center font-semibold leading-snug">
                  Mời bạn đặt câu hỏi.
                </p>
              ) : null}
              {feedbackPhase === 'staff' ? (
                <button type="button" disabled={escalating} onClick={() => onEscalate?.(tab)}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-[10px] font-black  tracking-wide hover:bg-amber-100 disabled:opacity-50 transition-colors">
                  {escalating ? <Loader2 size={14} className="animate-spin" /> : <UserRound size={14} />}
                  Cần nhân viên hỗ trợ
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {readOnly ? (
        <div
          className="cms-fm-window__foot flex items-center gap-2 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-500"
          role="status"
        >
          <Lock size={14} className="shrink-0 text-slate-400" aria-hidden="true" />
          <span>{readOnlyReason || 'Cuộc trò chuyện này hiện chỉ cho phép xem lại lịch sử.'}</span>
        </div>
      ) : aiSessionEnded ? (
        <div className="cms-fm-window__foot flex items-center justify-between gap-2 bg-slate-50 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-600">
            <Check size={14} className="shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="truncate">Phiên hỗ trợ với Trợ lý AI đã kết thúc</span>
          </div>
          <button
            type="button"
            disabled={resettingAi}
            onClick={() => onResetAi?.(tab)}
            className="shrink-0 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
          >
            Phiên mới
          </button>
        </div>
      ) : (
        <form className="cms-fm-window__foot" onSubmit={submit}>
          <AiAutoReplyStatusBanner compact visible={canManageAiAutoReply} state={aiAutoReplyState} />
          {pendingImage ? (
            <div className="cms-fm-pending">
              {pendingImage.isImage === false ? (
                <span className="cms-fm-pending__thumb flex items-center justify-center bg-slate-100 text-slate-500">
                  <Paperclip size={16} aria-hidden="true" />
                </span>
              ) : (
                <img src={pendingImage.url} alt="" className="cms-fm-pending__thumb" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-slate-800 truncate">
                  {pendingImage.existingFileUrl
                    ? 'Ảnh kèm câu hỏi'
                    : pendingImage.isImage === false ? 'Tệp đã chọn' : 'Ảnh đã chọn'}
                </p>
                <p className="text-[10px] text-slate-500 truncate">{pendingImage.name || 'ảnh'}</p>
              </div>
              <button
                type="button"
                className="cms-fm-pending__remove"
                onClick={clearPendingImage}
                disabled={uploading}
                title="Bỏ ảnh"
                aria-label="Bỏ ảnh"
              >
                <X size={14} />
              </button>
            </div>
          ) : null}
          <div className="cms-fm-window__compose items-center gap-1.5">
            {(canAttachImage || imageBlocked || isAiPeer) ? (
              <div ref={attachMenuRef} className="relative shrink-0">
                <input ref={imageRef} type="file" accept="image/*" className="hidden" onChange={pickImage} />
                <input
                  ref={attachmentRef}
                  type="file"
                  accept={CHAT_FILE_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) stageAttachment(file);
                  }}
                />
                <button
                  type="button"
                  className={`cms-fm-attach ${attachMenuOpen ? '!bg-emerald-50 !text-emerald-600 !border-emerald-300' : ''}`}
                  disabled={uploading || sending || questionBlocked}
                  onClick={() => setAttachMenuOpen((v) => !v)}
                  title="Gửi ảnh hoặc tệp"
                  aria-label="Đính kèm ảnh hoặc tệp"
                  aria-expanded={attachMenuOpen}
                >
                  <Plus size={18} className={`transition-transform duration-150 ${attachMenuOpen ? 'rotate-45' : ''}`} />
                </button>
                <div className={`absolute bottom-full left-0 z-30 mb-2 w-48 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl ${attachMenuOpen ? '' : 'hidden'}`}>
                  <button
                    type="button"
                    disabled={uploading || imageBlocked || questionBlocked}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      if (!imageBlocked) imageRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 !shadow-none"
                  >
                    <ImagePlus size={15} className="shrink-0 text-emerald-600" />
                    <span>{imageDisallowed ? 'Không hỗ trợ ảnh (gói miễn phí)' : (imageBlocked ? 'Hết hạn mức AI hôm nay' : `Gửi hình ảnh${Number.isFinite(aiImageLeft) ? ` (còn ${aiImageLeft}%)` : ''}`)}</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploading || sending || questionBlocked}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      attachmentRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 !shadow-none"
                  >
                    <Paperclip size={15} className="shrink-0 text-sky-600" />
                    <span>Gửi file tài liệu</span>
                  </button>
                  <div className="mt-0.5 hidden border-t border-slate-100 pt-0.5 lg:block">
                    <ScreenCaptureButton
                      size={15}
                      disabled={uploading || imageBlocked || questionBlocked}
                      buttonClassName="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 !shadow-none"
                      className="w-full"
                      label="Chụp màn hình"
                      title={imageDisallowed ? 'Tài khoản miễn phí không hỗ trợ gửi ảnh cho Trợ lý AI' : (imageBlocked ? 'Bạn đã dùng hết 100% hạn mức AI hôm nay - ngày mai gửi tiếp' : 'Chụp màn hình Word/Excel/PPT để AI xem')}
                      onCaptured={(file) => {
                        setAttachMenuOpen(false);
                        stageImage(file);
                      }}
                      onError={(msg) => {
                        setAttachMenuOpen(false);
                        toast.error(msg);
                      }}
                    />
                  </div>
                </div>
              </div>
            ) : null}
            <div className="flex min-w-0 flex-1 items-center rounded-full border border-slate-200 bg-slate-50/80 pl-3.5 pr-1 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-500/20 transition">
              <input
                ref={inputRef}
                value={text}
                onChange={handleInputChange}
                onFocus={handleInputFocus}
                onBlur={handleInputBlur}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    submit(e);
                  }
                }}
                onPaste={canAttachImage ? handlePaste : undefined}
                placeholder={
                  uploading
                    ? 'Đang gửi ảnh…'
                    : sending
                      ? (isAiPeer ? 'Trợ lý AI đang trả lời…' : 'Đang gửi…')
                      : questionBlocked
                        ? 'Hết 100% hạn mức AI hôm nay (0% còn lại)'
                        : pendingImage
                          ? (isAiPeer ? 'Nhập câu hỏi rồi nhấn Gửi…' : 'Nhập lời nhắn rồi nhấn Gửi…')
                          : (isAiPeer ? 'Hỏi tin học, Office, MOS, LMS…' : 'Nhập tin nhắn...')
                }
                disabled={uploading || sending || questionBlocked}
                className="min-w-0 flex-1 border-0 bg-transparent py-2 text-sm text-slate-800 placeholder:text-slate-400 outline-none"
              />
              {!isAiPeer ? (
                <StickerPicker
                  key={tab.id}
                  inline
                  buttonClassName="!h-8 !w-8 !border-0 !bg-transparent !shadow-none rounded-full text-slate-400 hover:text-emerald-600 shrink-0"
                  disabled={uploading || sending || questionBlocked || Boolean(pendingImage)}
                  onPickEmoji={handleEmojiInsert}
                  onSendSticker={handleStickerSend}
                />
              ) : null}
            </div>
          <AiAutoReplyComposerControl
            compact
            conversationId={tab.id}
            visible={showAiAutoReplyButton || canManageAiAutoReply}
            eligible={canManageAiAutoReply}
            ineligibleReason={aiAutoReplyIneligibleReason}
            isAdminViewer={isAdminViewer}
            state={aiAutoReplyState}
            onStateChange={onAiAutoReplyStateChange}
          />
          <button type="submit" disabled={(!text.trim() && !pendingImage) || uploading || sending || questionBlocked} className="cms-fm-send shrink-0" aria-label={sending ? 'Đang xử lý' : 'Gửi'}>
            {uploading || sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </div>
        {isAiPeer && !talkingToHuman ? (
        <AiUsageIndicator
          applies={questionQuota?.applies ?? (viewerRole === 'student' || viewerRole === 'teacher')}
          percentLeft={questionLimited ? questionLeft : 100}
          resetInMs={questionQuota?.resetInMs}
          resetsAt={questionQuota?.resetsAt}
          imageDisallowed={imageDisallowed}
          isEn={language === 'en'}
          className="mt-1 pl-1"
        />
      ) : null}
    </form>
  )
}

<ScheduleMessagePreviewModal
  open={!!schedulePreview}
  data={schedulePreview}
  onClose={() => setSchedulePreview(null)}
/>
    </div >
  );
}

export default function FloatingMessenger({ session, role, hidden = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isInbox = location.pathname.includes('/inbox');
  const toast = useToast();
  const {
    onlineUsers, onMessageReceive, onContactListUpdated, onAiAutoReplyStatus,
    onTypingChange, emitTypingStart, emitTypingStop, socket,
  } = useSocket() || {};
  const {
    sendMessage, getMessages, getConversations, markMessagesRead, recallMessage,
    syncMessages, toggleMessageReaction, groups,
  } = useData();
  const {
    supportOpen, setSupportOpen, tabs, activeTabId,
    openChat, closeChat, minimizeChat, minimizeAllChats,
  } = useFloatingMessenger();
  const freePortalMenu = useFreePortalMenu(session);

  const [aiOpening, setAiOpening] = useState(false);
  const [escalatingId, setEscalatingId] = useState(null);
  const [resettingAiId, setResettingAiId] = useState(null);
  const [aiStatusMap, setAiStatusMap] = useState({});
  const [aiFeedback, setAiFeedback] = useState({});
  const [aiAutoReplyMap, setAiAutoReplyMap] = useState({});
  const [peerTypingMap, setPeerTypingMap] = useState({});
  const [sendingMap, setSendingMap] = useState({});
  const [aiImageQuota, setAiImageQuota] = useState({ allowed: true, remaining: 100, limit: 100, used: 0, percentLeft: 100 });
  const [aiQuestionQuota, setAiQuestionQuota] = useState({
    applies: false, remaining: 100, limit: 100, used: 0, percentLeft: 100,
  });
  const [supportDirectoryMode, setSupportDirectoryMode] = useState('all');
  const [supportChatPage, setSupportChatPage] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('cms-support-chat-page', supportChatPage);
    return () => document.body.classList.remove('cms-support-chat-page');
  }, [supportChatPage]);

  const isSupportRoute = location.pathname.endsWith('/support') || location.pathname.includes('/support');

  const closeAllSupportChats = useCallback(() => {
    setSupportChatPage(false);
    document.body.classList.remove('cms-support-chat-page');
    const currentTabs = tabsRef.current || [];
    currentTabs.forEach((t) => {
      const isSupportPeer = isAiSupportPeer(t.user)
        || String(t.user?.role || '').toLowerCase() === 'support'
        || String(t.user?.adminRole || '').toUpperCase() === 'SUPPORT'
        || String(t.user?.id || '') === 'support'
        || String(t.user?.name || '').toLowerCase().includes('support');
      if (isSupportPeer) {
        closeChat(t.id);
      } else {
        minimizeChat(t.id);
      }
    });
    if (activeTabId) {
      closeChat(activeTabId);
    }
    minimizeAllChats();
  }, [activeTabId, closeChat, minimizeChat, minimizeAllChats]);

  useEffect(() => {
    if (!isSupportRoute) {
      if (supportChatPage || document.body.classList.contains('cms-support-chat-page')) {
        closeAllSupportChats();
      }
    }
  }, [isSupportRoute, supportChatPage, closeAllSupportChats]);

  useEffect(() => {
    const onExitSupport = () => {
      closeAllSupportChats();
    };
    window.addEventListener('cms:exit-support-page', onExitSupport);
    return () => window.removeEventListener('cms:exit-support-page', onExitSupport);
  }, [closeAllSupportChats]);

  useEffect(() => {
    if (!onAiAutoReplyStatus) return undefined;
    return onAiAutoReplyStatus((payload) => {
      const targetIds = [payload?.conversationId, ...(payload?.aliasConversationIds || [])]
        .filter(Boolean)
        .map(String);
      if (!targetIds.length) return;
      setAiAutoReplyMap((prev) => {
        const next = { ...prev };
        targetIds.forEach((cid) => {
          next[cid] = { ...(prev[cid] || {}), ...payload };
        });
        return next;
      });
    });
  }, [onAiAutoReplyStatus]);

  const meId = String(session?.id || session?._id || '');
  const { language } = useLanguage();
  const meName = session?.name || 'Tôi';
  const meRole = normalizeChatRole(getMessagingRole(session) || role || session?.role || 'student');
  const canUseAiSupport = meRole === 'student' || meRole === 'teacher';
  const freePortalApiLocked = isFreePortalLocked(session);
  const defaultImgLimit = freePortalApiLocked ? 0 : 100;

  const syncQuotaPayload = useCallback((imgQ, qstQ, broadcast = true) => {
    if (imgQ) {
      const rawLim = imgQ.limit === null || imgQ.limit === undefined || imgQ.limit === ''
        ? NaN
        : Number(imgQ.limit);
      const limit = Number.isFinite(rawLim) ? rawLim : defaultImgLimit;
      const pctLeft = imgQ.percentLeft ?? imgQ.remaining ?? limit;
      setAiImageQuota({
        allowed: imgQ.allowed !== false && limit > 0,
        remaining: Number(pctLeft),
        percentLeft: Number(pctLeft),
        limit,
        used: Number(imgQ.used ?? 0),
      });
    }
    if (qstQ) {
      const rawLim = Number(qstQ.limit);
      const limit = Number.isFinite(rawLim) && rawLim > 0 ? rawLim : 100;
      const pctLeft = qstQ.percentLeft ?? qstQ.remaining;
      setAiQuestionQuota({
        applies: Boolean(qstQ.applies),
        remaining: pctLeft == null ? null : Number(pctLeft),
        percentLeft: pctLeft == null ? 100 : Number(pctLeft),
        limit,
        used: Number(qstQ.used ?? 0),
        resetInMs: qstQ.resetInMs,
        resetsAt: qstQ.resetsAt,
      });
    }
    if (broadcast && (imgQ || qstQ)) {
      emitAiQuotaUpdated({
        _origin: 'fm',
        ...(imgQ ? { imageQuota: imgQ } : {}),
        ...(qstQ ? { questionQuota: qstQ } : {}),
      });
    }
  }, [defaultImgLimit]);

  useEffect(() => {
    const onQuotaUpdated = (event) => {
      const detail = event?.detail;
      if (!detail || typeof detail !== 'object' || detail._origin === 'fm') return;
      if (detail.imageQuota || detail.questionQuota) {
        syncQuotaPayload(detail.imageQuota || null, detail.questionQuota || null, false);
      }
    };
    window.addEventListener(AI_QUOTA_UPDATED_EVENT, onQuotaUpdated);
    return () => window.removeEventListener(AI_QUOTA_UPDATED_EVENT, onQuotaUpdated);
  }, [syncQuotaPayload]);

  // HV/GV: không tự mở cửa sổ chat ngay khi login.
  // Chỉ hiển thị khi người dùng đã bấm (FAB hoặc chat-head).
  const [userOpenedChat, setUserOpenedChat] = useState(false);

  useEffect(() => {
    const onOpenChat = () => setUserOpenedChat(true);
    window.addEventListener('cms:open-chat', onOpenChat);
    return () => window.removeEventListener('cms:open-chat', onOpenChat);
  }, []);
  // UI: staff/admin hide student quick-support chrome
  const isSuper = isSuperAdminViewer(session);
  const isTrueSuperAdmin = meId === 'admin' || session?.adminRole === 'SUPER_ADMIN';
  const isStaffActor = !isTrueSuperAdmin
    && String(session?.adminRole || '').toUpperCase() !== 'HIGH_ADMIN'
    && String(session?.adminRole || '').toUpperCase() !== 'SUPPORT'
    && (String(session?.adminRole || '').toUpperCase() === 'STAFF' || meRole === 'staff');
  // Directory: only SUPER/HIGH may browse presence; others use GET /contacts
  const usePresenceDirectory = isElevatedPresenceDirectoryViewer(session);

  // Elevated + non-elevated: GET /contacts is the authorization source.
  // Presence only overlays online - never fall back to local staffs[] for WHO.
  const [fmContacts, setFmContacts] = useState([]);
  const [fmContactsLoaded, setFmContactsLoaded] = useState(false);
  useEffect(() => {
    if (freePortalApiLocked) {
      setFmContacts([]);
      setFmContactsLoaded(true);
      return undefined;
    }
    const fetchContacts = () => {
      messagesAPI.getContacts().then((res) => {
        const data = res?.success && Array.isArray(res.data) ? res.data : [];
        setFmContacts(data);
      }).catch(() => {
        setFmContacts([]);
      }).finally(() => {
        setFmContactsLoaded(true);
      });
    };
    fetchContacts();
    if (onContactListUpdated) {
      const unsub = onContactListUpdated(() => fetchContacts());
      return unsub;
    }
    return undefined;
  }, [usePresenceDirectory, onContactListUpdated, freePortalApiLocked]);

  const conversations = useMemo(() => {
    const raw = meId ? (getConversations(meId) || []) : [];
    if (isStaffActor) {
      return raw.filter((c) => {
        if (!c) return false;
        if (c.isGroup) return true;
        const pid = c.user?.id != null ? String(c.user.id) : '';
        const ar = String(c.user?.adminRole || c.user?.productRole || '').toUpperCase();
        return pid !== 'admin' && ar !== 'SUPER_ADMIN';
      });
    }
    if (!isTrueSuperAdmin) return raw;
    // SUPER: HIGH_ADMIN từ contacts + các nhóm chat tham gia/tạo
    const allowed = new Set((fmContacts || []).map((c) => String(c.id)));
    return raw.filter((c) => {
      if (!c) return false;
      if (c.isGroup) return true;
      const pid = c.user?.id != null ? String(c.user.id) : '';
      if (allowed.size > 0) return allowed.has(pid);
      const ar = String(c.user?.adminRole || c.user?.productRole || '').toUpperCase();
      return ar === 'HIGH_ADMIN';
    });
  }, [getConversations, meId, isTrueSuperAdmin, isStaffActor, fmContacts]);

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + (Number(c.unread) || 0), 0),
    [conversations],
  );

  const unreadByPeer = useMemo(() => {
    const map = new Map();
    for (const c of conversations) {
      if (!c?.user?.id || !(c.unread > 0)) continue;
      const key = c.isGroup
        ? String(c.id)
        : `${normalizeChatRole(c.user.role)}_${c.user.id}`;
      map.set(key, Number(c.unread) || 0);
    }
    return map;
  }, [conversations]);

  const effectiveStaffs = fmContacts;

  const getFreshTabUser = useCallback((tab) => {
    if (!tab?.user || tab.user.isGroup) return tab?.user;
    const peerId = String(tab.user.id || '');
    const contact = fmContacts.find((item) => String(item?.id || '') === peerId);
    if (!contact) return tab.user;
    return {
      ...tab.user,
      id: peerId,
      name: contact.name || tab.user.name,
      avatar: contact.avatar
        || contact.avatarUrl
        || contact.photo
        || contact.photoUrl
        || tab.user.avatar
        || '',
      gender: contact.gender || tab.user.gender || '',
      adminRole: contact.adminRole || tab.user.adminRole || null,
      productRole: contact.productRole || tab.user.productRole || null,
      phone: contact.phone || tab.user.phone || '',
      personalPhone: contact.personalPhone || tab.user.personalPhone || '',
      branchName: contact.branchName || contact.branchCode || tab.user.branchName || tab.user.branchCode || '',
      branchCode: contact.branchCode || tab.user.branchCode || '',
      branchPhone: contact.branchPhone || tab.user.branchPhone || '',
      address: contact.address || tab.user.address || '',
    };
  }, [fmContacts]);

  const getFreshTab = useCallback((tab) => (
    tab ? { ...tab, user: getFreshTabUser(tab) } : tab
  ), [getFreshTabUser]);

  const directory = useMemo(
    () => {
      const base = buildSupportDirectory({
        session,
        onlineUsers,
        meId,
        staffs: effectiveStaffs,
        supportAgentsOnly: canUseAiSupport,
      });
      const withAi = canUseAiSupport
        ? {
          ...base,
          groups: [
            {
              key: 'ai',
              label: 'Trợ lý AI',
              people: [{ ...AI_SUPPORT_PEER, online: true, displayRole: 'AI' }],
            },
            ...base.groups,
          ],
        }
        : base;
      const activityByPeer = new Map(
        conversations
          .filter((conversation) => !conversation?.isGroup && conversation?.user?.id != null)
          .map((conversation) => [
            String(conversation.user.id),
            new Date(conversation.lastTime || 0).getTime() || 0,
          ]),
      );
      return {
        ...withAi,
        groups: withAi.groups.map((group) => ({
          ...group,
          people: [...group.people].sort((a, b) => {
            const onlineDiff = Number(b.online) - Number(a.online);
            if (onlineDiff !== 0) return onlineDiff;
            const activityDiff = (activityByPeer.get(String(b.id)) || 0)
              - (activityByPeer.get(String(a.id)) || 0);
            if (activityDiff !== 0) return activityDiff;
            return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
          }),
        })),
      };
    },
    [session, onlineUsers, meId, effectiveStaffs, canUseAiSupport, conversations],
  );

  /** HV/GV dùng AI-first: không mở danh bạ. Nhân viên nhắn tới thì hiện chat-head. */
  const showHumanSupportPanel = supportOpen;
  const visibleSupportGroups = supportDirectoryMode === 'staff'
    ? directory.groups.filter((group) => group.key !== 'ai')
    : directory.groups;

  const unreadConversations = useMemo(() => {
    const list = conversations.filter((c) => (c.unread || 0) > 0 && !c.isGroup);
    if (usePresenceDirectory) return list.slice(0, 8);
    // Non-elevated: nhận tin từ chuyên viên SUPPORT hoặc HIGH_ADMIN / SUPER_ADMIN / STAFF
    return list.filter((c) => {
      const ar = String(c.user?.adminRole || c.user?.productRole || '').toUpperCase();
      if (canUseAiSupport) return ar === 'SUPPORT' || ar === 'HIGH_ADMIN' || ar === 'SUPER_ADMIN';
      const r = String(c.user?.role || '').toLowerCase();
      return r === 'staff' || r === 'admin' || ar === 'STAFF' || ar === 'SUPPORT' || ar === 'HIGH_ADMIN' || ar === 'SUPER_ADMIN';
    }).slice(0, 8);
  }, [conversations, usePresenceDirectory, canUseAiSupport]);

  const shouldForceMinimize = !userOpenedChat && (meRole === 'student' || meRole === 'teacher');
  const uiTabs = shouldForceMinimize
    ? (Array.isArray(tabs) ? tabs.map((t) => ({ ...t, minimized: true })) : [])
    : tabs;

  const openWindowRaw = uiTabs.find((t) => !t.minimized) || null;
  const openWindow = openWindowRaw && isAiSupportPeer(openWindowRaw.user)
    ? {
      ...openWindowRaw,
      id: buildAiSupportConversationId(meRole, meId),
      user: { ...AI_SUPPORT_PEER },
    }
    : openWindowRaw;
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  useEffect(() => {
    if (!canUseAiSupport || !meId || isInbox || freePortalApiLocked) return undefined;
    let tokenTail = '';
    try {
      tokenTail = String(
        localStorage.getItem('student_access_token')
        || localStorage.getItem('teacher_access_token')
        || '',
      ).slice(-16);
    } catch { /* ignore */ }
    const key = `cms_ai_hist_reset_${meId}_${tokenTail}`;
    try {
      if (sessionStorage.getItem(key) === '1') return undefined;
      sessionStorage.setItem(key, '1');
    } catch { /* ignore */ }
    let cancelled = false;
    (async () => {
      try {
        await aiSupportAPI.clearHistory();
        if (!cancelled) await syncMessages?.(meId);
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [canUseAiSupport, meId, isInbox, syncMessages, freePortalApiLocked]);

  useEffect(() => {
    if (!onTypingChange) return undefined;
    return onTypingChange(({ conversationId, userId, show }) => {
      const cid = String(conversationId || '');
      if (!cid) return;
      if (String(userId) === String(meId)) return;
      setPeerTypingMap((prev) => {
        const next = { ...prev };
        if (show) next[cid] = true;
        else delete next[cid];
        return next;
      });
    });
  }, [onTypingChange, meId]);

  const handleTypingStart = useCallback((conversationId) => {
    emitTypingStart?.(conversationId, meName);
  }, [emitTypingStart, meName]);

  const handleTypingStop = useCallback((conversationId) => {
    emitTypingStop?.(conversationId);
  }, [emitTypingStop]);

  const handleOpenAiSupport = useCallback(async () => {
    if (!canUseAiSupport || aiOpening) return;
    setUserOpenedChat(true);
    openChat(AI_SUPPORT_PEER, { expand: true });
    setSupportOpen(false);
    setAiOpening(true);
    try {
      const res = await aiSupportAPI.open();
      if (!res?.success) throw new Error(res?.message || 'Không mở được Trợ lý AI');
      const convId = res.data?.conversationId;
      if (convId) {
        const status = res.data?.session?.status
          || (res.data?.session?.escalated ? AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT : AI_SUPPORT_STATUS.AI_ACTIVE);
        setAiStatusMap((prev) => ({ ...prev, [convId]: status }));
        syncQuotaPayload(res.data?.session?.imageQuota, res.data?.session?.questionQuota);
      }
      await syncMessages?.(meId);
    } catch (err) {
      toast.error(err.message || 'Trợ lý AI chưa sẵn sàng');
    } finally {
      setAiOpening(false);
    }
  }, [canUseAiSupport, aiOpening, syncMessages, meId, openChat, setSupportOpen, syncQuotaPayload, toast]);

  useEffect(() => {
    const onOpenSupport = () => { void handleOpenAiSupport(); };
    window.addEventListener('cms:open-support', onOpenSupport);
    return () => window.removeEventListener('cms:open-support', onOpenSupport);
  }, [handleOpenAiSupport]);

  useEffect(() => {
    const onChooseSupport = (event) => {
      const mode = event.detail?.mode;
      const initialPrompt = event.detail?.prompt;
      if (mode === 'ai') {
        setSupportChatPage(true);
        if (initialPrompt && meId) {
          try {
            const cid = buildAiSupportConversationId(meRole, meId);
            sessionStorage.setItem(`${FM_DRAFT_KEY_PREFIX}_${encodeURIComponent(meId)}_${encodeURIComponent(cid)}`, initialPrompt);
          } catch { /* ignore */ }
        }
        void handleOpenAiSupport();
      } else if (mode === 'staff') {
        const passedContact = event.detail?.contact && isDesignatedSupportContact(event.detail.contact)
          ? event.detail.contact
          : null;
        const supportContact = findDesignatedSupportAgent(fmContacts, onlineUsers) || passedContact;
        if (!supportContact) {
          toast.error('Hiện chưa có Chuyên viên Hỗ trợ nào được phân công.');
          return;
        }
        setSupportChatPage(true);
        setUserOpenedChat(true);
        setSupportDirectoryMode('staff');
        setSupportOpen(false);
        openChat(supportContact, { expand: true });
      }
    };
    window.addEventListener('cms:open-support-choice', onChooseSupport);
    return () => window.removeEventListener('cms:open-support-choice', onChooseSupport);
  }, [fmContacts, handleOpenAiSupport, meId, meRole, onlineUsers, openChat, setSupportOpen, toast]);

  const handleSupportFabClick = () => {
    if (meRole === 'student' || meRole === 'teacher') {
      setSupportOpen(false);
      navigate(`/${meRole}/support`);
      return;
    }
    setSupportDirectoryMode('all');
    setSupportOpen((v) => !v);
  };

  const handleEscalate = useCallback(async (tab) => {
    if (!tab?.id || escalatingId) return;
    setEscalatingId(tab.id);
    try {
      const res = await aiSupportAPI.escalate(tab.id);
      if (!res?.success) throw new Error(res?.message || 'Không chuyển được');
      setAiStatusMap((prev) => ({
        ...prev,
        [tab.id]: res.data?.session?.status || AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT,
      }));
      setSendingMap((prev) => {
        if (!prev[tab.id]) return prev;
        const next = { ...prev };
        delete next[tab.id];
        return next;
      });
      setPeerTypingMap((prev) => {
        if (!prev[tab.id]) return prev;
        const next = { ...prev };
        delete next[tab.id];
        return next;
      });
      setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 'idle' } }));
      if (!res.data?.alreadyEscalated) {
        await syncMessages?.(meId);
      }
      toast.success('Đã chuyển tới nhân viên hỗ trợ. Bạn cứ nhắn tiếp trong cuộc trò chuyện này.');
      setSupportOpen(false);
    } catch (err) {
      toast.error(err.message || 'Không chuyển được yêu cầu');
    } finally {
      setEscalatingId(null);
    }
  }, [escalatingId, syncMessages, meId, toast, setSupportOpen]);

  const handleResetAi = useCallback(async (tab) => {
    if (!tab?.id || resettingAiId) return;
    setResettingAiId(tab.id);
    try {
      const res = await aiSupportAPI.reset(tab.id);
      if (!res?.success) throw new Error(res?.message || 'Không bật lại được Trợ lý AI');
      setAiStatusMap((prev) => ({ ...prev, [tab.id]: AI_SUPPORT_STATUS.AI_ACTIVE }));
      setAiFeedback((prev) => ({ ...prev, [tab.id]: { phase: 'invite', replyId: prev[tab.id]?.replyId || '' } }));
      toast.success('Trợ lý AI đã sẵn sàng - bạn có thể hỏi tiếp');
    } catch (err) {
      toast.error(err.message || 'Không bật lại được Trợ lý AI');
    } finally {
      setResettingAiId(null);
    }
  }, [resettingAiId, toast]);

  const handleEndAi = useCallback(async (tab) => {
    if (!tab?.id) return;
    setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 'ended' } }));
    setAiStatusMap((prev) => ({ ...prev, [tab.id]: AI_SUPPORT_STATUS.CLOSED }));
    try {
      await aiSupportAPI.end(tab.id);
    } catch {
      /* giữ trạng thái kết thúc trên giao diện */
    }
  }, []);

  useEffect(() => {
    const aiTab = tabs.find((t) => isAiSupportPeer(t.user));
    if (!aiTab?.id) return;
    aiSupportAPI.open().then((res) => {
      if (res?.success && res.data?.conversationId === aiTab.id) {
        const status = res.data?.session?.status
          || (res.data?.session?.escalated ? AI_SUPPORT_STATUS.WAITING_FOR_SUPPORT : AI_SUPPORT_STATUS.AI_ACTIVE);
        setAiStatusMap((prev) => ({ ...prev, [aiTab.id]: status }));
        syncQuotaPayload(res.data?.session?.imageQuota, res.data?.session?.questionQuota);
      }
    }).catch(() => { });
  }, [tabs, activeTabId, syncQuotaPayload]);

  useEffect(() => {
    if (!socket) return undefined;
    const onStatus = (payload) => {
      const cid = String(payload?.conversationId || '');
      if (!cid || !payload?.status) return;
      const resolvedBySupport = payload.status === AI_SUPPORT_STATUS.SUPPORT_RESOLVED;
      const nextStatus = resolvedBySupport
        ? AI_SUPPORT_STATUS.AI_ACTIVE
        : payload.status;
      setAiStatusMap((prev) => ({ ...prev, [cid]: nextStatus }));
      if (nextStatus === AI_SUPPORT_STATUS.CLOSED) {
        setAiFeedback((prev) => ({ ...prev, [cid]: { ...(prev[cid] || {}), phase: 'ended' } }));
      }
      if (resolvedBySupport) {
        // Support đã đóng yêu cầu: chuyển người dùng về AI ngay, không cần
        // bấm thêm nút "Hỏi Trợ lý AI".
        aiSupportAPI.reset(cid).catch(() => { });
      }
      if (nextStatus !== AI_SUPPORT_STATUS.AI_ACTIVE) {
        setSendingMap((prev) => {
          if (!prev[cid]) return prev;
          const next = { ...prev };
          delete next[cid];
          return next;
        });
        setPeerTypingMap((prev) => {
          if (!prev[cid]) return prev;
          const next = { ...prev };
          delete next[cid];
          return next;
        });
      }
      syncQuotaPayload(payload.imageQuota, payload.questionQuota);
    };
    socket.on('ai-support:status', onStatus);
    return () => socket.off('ai-support:status', onStatus);
  }, [socket, syncQuotaPayload]);

  useEffect(() => {
    if (!socket || canUseAiSupport) return undefined;
    const onEscalated = (payload) => {
      const peerId = String(payload?.userId || '');
      if (!peerId || peerId === meId || !payload?.conversationId) return;
      const peer = {
        id: peerId,
        name: payload.userName || 'Học viên',
        role: normalizeChatRole(payload.userRole || 'student'),
        avatar: payload.avatar
          || payload.avatarUrl
          || payload.photo
          || payload.photoUrl
          || '',
        online: true,
      };
      setUserOpenedChat(true);
      openChat(peer, { expand: false });
    };
    socket.on('ai-support:escalate', onEscalated);
    return () => socket.off('ai-support:escalate', onEscalated);
  }, [socket, canUseAiSupport, meId, openChat, setUserOpenedChat]);

  // Tin đến → chat-head + badge (không cướp cửa sổ đang mở); tách khỏi Inbox
  useEffect(() => {
    if (!onMessageReceive || !meId) return undefined;
    return onMessageReceive((data) => {
      if (!data) return;
      if (String(data.senderId) === meId) return;
      const myIds = new Set([
        meId,
        String(session?.id || ''),
        String(session?._id || ''),
      ].filter(Boolean));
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

      const groupId = isGroupMessage
        ? String(
          data.groupId
          || (String(data.conversationId || '').startsWith('group_')
            ? String(data.conversationId).slice(6)
            : ''),
        )
        : '';
      const group = isGroupMessage
        ? (groups || []).find((item) => String(item?._id || item?.id || '') === groupId)
        : null;
      const knownPeer = !isGroupMessage
        ? conversations.find((conversation) => (
          !conversation.isGroup
          && String(conversation.user?.id || '') === String(data.senderId)
        ))
        : null;
      const peer = isGroupMessage
        ? {
          id: groupId,
          groupId,
          conversationId: `group_${groupId}`,
          isGroup: true,
          name: group?.name || data.groupName || data.receiverName || 'Nhóm chat',
          role: 'group',
          avatar: group?.avatar || 'GN',
          participants: group?.participants || [],
        }
        : String(data.senderId) === 'ai_support'
          ? { ...AI_SUPPORT_PEER }
          : {
            id: String(data.senderId),
            name: knownPeer?.user?.name || data.sender?.displayName || data.senderName || 'Người dùng',
            role: normalizeChatRole(knownPeer?.user?.role || data.senderRole || 'student'),
            adminRole: knownPeer?.user?.adminRole || data.sender?.adminRole || null,
            avatar: knownPeer?.user?.avatar
              || knownPeer?.user?.avatarUrl
              || data.sender?.avatar
              || data.sender?.avatarUrl
              || data.senderAvatar
              || data.senderPhoto
              || '',
            gender: knownPeer?.user?.gender || data.sender?.gender || '',
          };

      if (String(data.senderId) === 'ai_support' && data.conversationId) {
        setPeerTypingMap((prev) => {
          const next = { ...prev };
          delete next[String(data.conversationId)];
          return next;
        });
      }

      if (isAiSupportConversationId(data.conversationId)) {
        const aiOpen = tabsRef.current.some((t) => !t.minimized && isAiSupportPeer(t.user));
        // HV/GV: chỉ mở chat-head + badge, không tự bung cửa sổ.
        if (!aiOpen) openChat(AI_SUPPORT_PEER, { expand: false });
        return;
      }

      const peerRole = String(peer.role || '').toLowerCase();
      const peerAdminRole = String(peer.adminRole || data.sender?.productRole || '').toUpperCase();
      const isHumanSupport = peerRole === 'staff'
        || peerAdminRole === 'SUPPORT'
        || peerAdminRole === 'STAFF';
      if (isHumanSupport) setSupportOpen(false);

      const current = tabsRef.current;
      if (isGroupMessage && group?.participants) {
        const memberIds = new Set(
          group.participants.map((member) => String(member?.userId || member?.id || '')),
        );
        current
          .filter((tab) => !tab.user?.isGroup && memberIds.has(String(tab.user?.id || '')))
          .forEach((tab) => closeChat(tab.id));
      }
      const alreadyThis = current.some((t) => (
        !t.minimized && (
          (isGroupMessage && t.id === `group_${groupId}`)
          || (!isGroupMessage
            && t.user.id === peer.id
            && normalizeChatRole(t.user.role) === peer.role)
        )
      ));
      openChat(peer, { expand: alreadyThis });
    });
  }, [onMessageReceive, meId, meRole, openChat, closeChat, setSupportOpen, groups, conversations]);

  useEffect(() => {
    if (!meId || !activeTabId) return;
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab || tab.minimized) return;
    const unread = conversations.find((c) => c.id === activeTabId)?.unread || 0;
    if (unread > 0) markMessagesRead?.(activeTabId, meId);
  }, [activeTabId, tabs, conversations, meId, markMessagesRead]);

  const handleAgree = useCallback((tab) => {
    if (!tab?.id) return;
    setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 'more' } }));
  }, []);

  const handleDisagree = useCallback((tab) => {
    if (!tab?.id) return;
    // Lần 1 nhấn Không → hiện 3 lý do
    setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 'disagree_reason' } }));
  }, []);

  const handleMoreYes = useCallback((tab) => {
    if (!tab?.id) return;
    setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 'invite' } }));
  }, []);

  const handleMoreNo = useCallback((tab) => {
    void handleEndAi(tab);
  }, [handleEndAi]);

  /** Gửi tin nhắn lên AI từ feedback flow (không cần handleSend) */
  const sendAiMessage = useCallback(async (tab, text) => {
    if (!tab?.id || !text) return;
    if (sendingMap[tab.id]) return;
    // KHÔNG reset phase ở đây - phase đã được set trước khi gọi hàm này
    // useEffect sẽ chuyển phase khi AI trả lời xong
    setSendingMap((prev) => ({ ...prev, [tab.id]: true }));
    try {
      const sent = await sendMessage({
        conversationId: buildAiSupportConversationId(meRole, meId),
        senderId: meId,
        senderName: meName,
        senderRole: meRole,
        receiverId: AI_SUPPORT_PEER.id,
        receiverName: AI_SUPPORT_PEER.name,
        receiverRole: AI_SUPPORT_PEER.role,
        content: text,
        messageType: 'text',
        isGroup: false,
      });
      if (sent?.failed) throw new Error(sent.failReason || 'Gửi tin nhắn thất bại');
    } catch (err) {
      setSendingMap((prev) => {
        const next = { ...prev };
        delete next[tab.id];
        return next;
      });
      toast.error(err?.message || 'Gửi tin nhắn thất bại');
    }
  }, [sendMessage, meRole, meId, meName, sendingMap, toast]);

  /** Người dùng chọn lý do không đồng ý → gửi yêu cầu AI giải thích thêm */
  const handleDisagreeReason = useCallback(async (tab, reason) => {
    if (!tab?.id) return;
    // Chuyển phase sang re_explain ngay để UI hiện thông báo
    setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 're_explain' } }));
    const reasonText = {
      unclear: 'Tôi không hiểu câu trả lời vừa rồi, bạn có thể giải thích rõ hơn không?',
      offtopic: 'Câu trả lời chưa đúng trọng tâm câu hỏi của tôi, bạn hãy trả lời lại đúng vào câu hỏi hơn.',
      too_short: 'Câu trả lời còn quá ngắn, bạn hãy giải thích đầy đủ và chi tiết hơn.',
    }[reason] || 'Bạn có thể giải thích thêm không?';
    try {
      await sendAiMessage(tab, translateText(reasonText, language));
    } catch { /* ignore */ }
  }, [sendAiMessage, language]);

  /** Người dùng nhấn Không lần 2 → hiện lựa chọn cuối */
  const handleDisagree2 = useCallback((tab) => {
    if (!tab?.id) return;
    setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 'final_choice' } }));
  }, []);

  /** Giải thích thêm 1 lần nữa → gửi tin AI, quay về re_explain */
  const handleFinalExplain = useCallback(async (tab) => {
    if (!tab?.id) return;
    setAiFeedback((prev) => ({ ...prev, [tab.id]: { ...(prev[tab.id] || {}), phase: 're_explain' } }));
    try {
      await sendAiMessage(tab, translateText('Bạn có thể giải thích thêm một lần nữa với nhiều ví dụ và chi tiết hơn không?', language));
    } catch { /* ignore */ }
  }, [sendAiMessage, language]);

  /** Gặp nhân viên trực tiếp → chuyển ngay sang cuộc trò chuyện với chuyên viên hỗ trợ được phân công */
  const handleFinalStaff = useCallback(async (tab) => {
    if (!tab?.id) return;
    void aiSupportAPI.escalate(tab.id).catch(() => null);
    const supportContact = findDesignatedSupportAgent(fmContacts, onlineUsers);
    if (supportContact) {
      closeChat(tab.id);
      openChat(supportContact, { expand: true });
    } else {
      await handleEscalate(tab);
    }
  }, [closeChat, fmContacts, handleEscalate, onlineUsers, openChat]);

  const handleSupportPageClose = (convId) => {
    closeChat(convId);
    setSupportChatPage(false);
  };
  const handleSupportPageMinimize = (convId) => {
    minimizeChat(convId);
    setSupportChatPage(false);
  };

  const openWindowMessages = openWindow ? (getMessages(openWindow.id) || []) : [];
  const openWindowStatus = openWindow
    ? (aiStatusMap[openWindow.id] || AI_SUPPORT_STATUS.AI_ACTIVE)
    : AI_SUPPORT_STATUS.AI_ACTIVE;
  const openWindowId = openWindow?.id || '';
  const [openWindowReadOnly, setOpenWindowReadOnly] = useState({ convId: '', readOnly: false, readOnlyReason: '' });

  useEffect(() => {
    const cid = String(openWindowId || '');
    if (!cid || !openWindow || openWindow.user?.isGroup || isAiSupportPeer(openWindow.user)) {
      setOpenWindowReadOnly({ convId: cid, readOnly: false, readOnlyReason: '' });
      return undefined;
    }
    let alive = true;
    setOpenWindowReadOnly({ convId: cid, readOnly: false, readOnlyReason: '' });
    if (messagesAPI.getConversation) {
      messagesAPI.getConversation(cid, { limit: 1 })
        .then((res) => {
          if (!alive || !res?.success) return;
          setOpenWindowReadOnly({
            convId: cid,
            readOnly: Boolean(res.readOnly),
            readOnlyReason: String(res.readOnlyReason || ''),
          });
        })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [openWindowId, openWindow?.user?.id, openWindow?.user?.isGroup, fmContacts]);

  const openWindowSuperAdminReadOnly = Boolean(
    openWindow
    && !openWindow.user?.isGroup
    && !isTrueSuperAdmin
    && String(session?.adminRole || '').toUpperCase() !== 'HIGH_ADMIN'
    && (String(openWindow.user?.id || '') === 'admin'
      || String(openWindow.user?.adminRole || '').toUpperCase() === 'SUPER_ADMIN'
      || String(openWindow.user?.productRole || '').toUpperCase() === 'SUPER_ADMIN'),
  );
  const openWindowPeerRoleNorm = String(openWindow?.user?.role || '').toLowerCase();
  const openWindowIsTeacherStudentPair = Boolean(
    openWindow
    && !openWindow.user?.isGroup
    && !isAiSupportPeer(openWindow.user)
    && ((meRole === 'student' && openWindowPeerRoleNorm === 'teacher')
      || (meRole === 'teacher' && openWindowPeerRoleNorm === 'student')),
  );
  const openWindowAssignmentReadOnly = Boolean(
    openWindow
    && !openWindow.user?.isGroup
    && !isAiSupportPeer(openWindow.user)
    && (
      (openWindowReadOnly.convId === openWindowId && openWindowReadOnly.readOnly)
      || (openWindowIsTeacherStudentPair
        && fmContactsLoaded
        && !fmContacts.some((c) => String(c.id) === String(openWindow.user?.id || '')))
    ),
  );
  const openWindowIsReadOnly = Boolean(openWindowSuperAdminReadOnly || openWindowAssignmentReadOnly);
  const openWindowReadOnlyReason = openWindowSuperAdminReadOnly
    ? 'Chỉ Admin Super được gửi tin nhắn trong cuộc trò chuyện này.'
    : ((openWindowReadOnly.convId === openWindowId ? openWindowReadOnly.readOnlyReason : '')
      || 'Phân công giảng dạy đã kết thúc — chỉ có thể xem lại lịch sử tin nhắn.');
  const latestAiReplyId = (openWindow && isAiSupportPeer(openWindow.user))
    ? lastMeaningfulAiReplyId(openWindowMessages, meId)
    : '';

  const clearAiFeedbackPrompt = useCallback((tab) => {
    if (!tab?.id || !isAiSupportPeer(tab.user)) return;
    setAiFeedback((prev) => {
      const cur = prev[tab.id];
      if (!cur?.phase || cur.phase === 'idle') return prev;
      return { ...prev, [tab.id]: { ...cur, phase: 'idle' } };
    });
  }, []);

  useEffect(() => {
    if (!openWindowId || !latestAiReplyId) return;
    if (openWindowStatus !== AI_SUPPORT_STATUS.AI_ACTIVE) return;
    setAiFeedback((prev) => {
      const cur = prev[openWindowId];
      if (cur?.replyId === latestAiReplyId) return prev;
      // Nếu đang ở phase re_explain → AI vừa trả lời xong → chuyển sang disagree2
      const nextPhase = cur?.phase === 're_explain' ? 'disagree2' : 'agree';
      return { ...prev, [openWindowId]: { phase: nextPhase, replyId: latestAiReplyId } };
    });
  }, [openWindowId, openWindowStatus, latestAiReplyId]);

  useEffect(() => {
    if (!openWindowId || !latestAiReplyId || !isAiSupportConversationId(openWindowId)) return;
    setSendingMap((prev) => {
      if (!prev[openWindowId]) return prev;
      const next = { ...prev };
      delete next[openWindowId];
      return next;
    });
  }, [openWindowId, latestAiReplyId]);

  const handleSend = async (tab, content, payload = null) => {
    const body = String(content || '').trim();
    if (!body) return false;

    const isAi = isAiSupportPeer(tab.user);
    const isGroup = Boolean(tab.user?.isGroup);
    const aiStatus = isAi
      ? (aiStatusMap[tab.id] || AI_SUPPORT_STATUS.AI_ACTIVE)
      : AI_SUPPORT_STATUS.SUPPORT_ACTIVE;
    const aiIsProcessing = isAi && aiStatus === AI_SUPPORT_STATUS.AI_ACTIVE;
    if (sendingMap[tab.id] && aiIsProcessing) return false;
    if (isAi && !aiIsProcessing && sendingMap[tab.id]) {
      setSendingMap((prev) => {
        const next = { ...prev };
        delete next[tab.id];
        return next;
      });
    }
    if (isAi && aiQuestionQuota.applies && !(Number(aiQuestionQuota.remaining) > 0)) {
      if (aiIsProcessing && !isAiFaqChipLabel(body, meRole)) {
        toast.error('Bạn đã dùng hết 100% hạn mức AI hôm nay (0% còn lại). Bấm Cần nhân viên hỗ trợ nếu vẫn cần giúp.');
        return false;
      }
    }
    if (isAi) {
      clearAiFeedbackPrompt(tab);
    }

    setSendingMap((prev) => ({ ...prev, [tab.id]: true }));
    try {
      const sent = await sendMessage({
        conversationId: isAi ? buildAiSupportConversationId(meRole, meId) : tab.id,
        senderId: meId,
        senderName: meName,
        senderRole: meRole,
        receiverId: isAi ? AI_SUPPORT_PEER.id : (isGroup ? tab.user.groupId : tab.user.id),
        receiverName: isAi ? AI_SUPPORT_PEER.name : tab.user.name,
        receiverRole: isAi ? AI_SUPPORT_PEER.role : (isGroup ? 'group' : tab.user.role),
        content: body,
        messageType: 'text',
        isGroup,
        groupId: isGroup ? tab.user.groupId : null,
        payload,
      });
      if (sent?.failed) {
        throw new Error(sent.failReason || 'Gửi tin nhắn thất bại');
      }
    } catch (err) {
      setSendingMap((prev) => {
        const next = { ...prev };
        delete next[tab.id];
        return next;
      });
      toast.error(err?.message || 'Gửi tin nhắn thất bại');
      return false;
    }
    if (!isAi || !aiIsProcessing) {
      setSendingMap((prev) => {
        const next = { ...prev };
        delete next[tab.id];
        return next;
      });
    }
    return true;
  };

  const handleSendFile = async (tab, file, caption = '') => {
    if (!file) return false;
    if (file.size > MAX_FILE_BYTES) {
      toast.error('Tệp quá lớn (tối đa 10MB)');
      return false;
    }
    const isImage = file.type.startsWith('image/');
    const isAi = isAiSupportPeer(tab.user);
    const isGroup = Boolean(tab.user?.isGroup);
    const status = aiStatusMap[tab.id] || AI_SUPPORT_STATUS.AI_ACTIVE;
    const quotaApplies = isAi && status === AI_SUPPORT_STATUS.AI_ACTIVE;
    if (quotaApplies && aiQuestionQuota.applies && !(Number(aiQuestionQuota.remaining) > 0)) {
      toast.error('Bạn đã dùng hết 100% hạn mức AI hôm nay (0% còn lại). Bấm Cần nhân viên hỗ trợ nếu vẫn cần giúp.');
      return false;
    }
    if (isImage && quotaApplies && (aiImageQuota.allowed === false || Number(aiImageQuota.limit) === 0)) {
      toast.error('Tài khoản miễn phí không hỗ trợ gửi hình ảnh cho Trợ lý AI.');
      return false;
    }
    if (isImage && quotaApplies && !(Number(aiImageQuota.remaining) > 0)) {
      toast.error('Bạn đã dùng hết 100% hạn mức AI hôm nay (0% còn lại). Ngày mai gửi tiếp nhé.');
      return false;
    }
    const resolvePrevImgLim = (prev) => {
      const parsed = Number(prev.limit);
      return prev.limit !== null && prev.limit !== undefined && Number.isFinite(parsed) ? parsed : defaultImgLimit;
    };
    const content = String(caption || '').trim() || (isImage ? '[Hình ảnh]' : file.name);
    try {
      const uploadRes = await messagesAPI.uploadMessageFile(file);
      if (!uploadRes?.success) throw new Error(uploadRes?.message || 'Upload thất bại');
      if (isAi) clearAiFeedbackPrompt(tab);
      const sent = await sendMessage({
        conversationId: isAi ? buildAiSupportConversationId(meRole, meId) : tab.id,
        senderId: meId,
        senderName: meName,
        senderRole: meRole,
        receiverId: isAi ? AI_SUPPORT_PEER.id : (isGroup ? tab.user.groupId : tab.user.id),
        receiverName: isAi ? AI_SUPPORT_PEER.name : tab.user.name,
        receiverRole: isAi ? AI_SUPPORT_PEER.role : (isGroup ? 'group' : tab.user.role),
        content,
        messageType: isImage ? 'image' : 'file',
        fileUrl: uploadRes.url,
        fileName: file.name,
        isGroup,
        groupId: isGroup ? tab.user.groupId : null,
      });
      if (sent?.failed) {
        const reason = String(sent.failReason || '');
        if (/ảnh hôm nay|không hỗ trợ gửi hình ảnh|AI_IMAGE_QUOTA/i.test(reason)) {
          setAiImageQuota((prev) => {
            const lim = resolvePrevImgLim(prev);
            return { ...prev, allowed: lim > 0, remaining: 0, percentLeft: 0, used: 100 };
          });
        }
        toast.error(sent.failReason || 'Gửi ảnh thất bại');
        return false;
      }
      return true;
    } catch (err) {
      const code = err?.code || err?.data?.code;
      if (code === 'AI_IMAGE_QUOTA') {
        setAiImageQuota((prev) => {
          const lim = resolvePrevImgLim(prev);
          return { ...prev, allowed: lim > 0, remaining: 0, percentLeft: 0, used: 100 };
        });
      } else if (code === 'AI_QUESTION_QUOTA') {
        setAiQuestionQuota((prev) => ({
          ...prev, applies: true, remaining: 0, percentLeft: 0, limit: 100, used: 100,
        }));
      }
      toast.error(err.message || 'Gửi ảnh thất bại');
      return false;
    }
  };

  /** Gửi lại ảnh đã có (Hỏi lại) - không upload mới, không trừ thêm phụ thu ảnh. */
  const handleSendExistingImage = async (tab, fileUrl, caption = '', fileName = '') => {
    const url = String(fileUrl || '').trim();
    if (!url) return false;
    const isAi = isAiSupportPeer(tab.user);
    const isGroup = Boolean(tab.user?.isGroup);
    const status = aiStatusMap[tab.id] || AI_SUPPORT_STATUS.AI_ACTIVE;
    const quotaApplies = isAi && status === AI_SUPPORT_STATUS.AI_ACTIVE;
    if (quotaApplies && aiQuestionQuota.applies && !(Number(aiQuestionQuota.remaining) > 0)) {
      toast.error('Bạn đã dùng hết 100% hạn mức AI hôm nay (0% còn lại). Bấm Cần nhân viên hỗ trợ nếu vẫn cần giúp.');
      return false;
    }
    const content = String(caption || '').trim() || '[Hình ảnh]';
    try {
      if (isAi) clearAiFeedbackPrompt(tab);
      const sent = await sendMessage({
        conversationId: isAi ? buildAiSupportConversationId(meRole, meId) : tab.id,
        senderId: meId,
        senderName: meName,
        senderRole: meRole,
        receiverId: isAi ? AI_SUPPORT_PEER.id : (isGroup ? tab.user.groupId : tab.user.id),
        receiverName: isAi ? AI_SUPPORT_PEER.name : tab.user.name,
        receiverRole: isAi ? AI_SUPPORT_PEER.role : (isGroup ? 'group' : tab.user.role),
        content,
        messageType: 'image',
        fileUrl: url,
        fileName: fileName || 'ảnh',
        isGroup,
        groupId: isGroup ? tab.user.groupId : null,
      });
      if (sent?.failed) {
        toast.error(sent.failReason || 'Gửi ảnh thất bại');
        return false;
      }
      return true;
    } catch (err) {
      toast.error(err.message || 'Gửi ảnh thất bại');
      return false;
    }
  };

  const badgeCount = unreadTotal > 0 ? unreadTotal : 0;
  const badgeLabel = badgeCount > 99 ? '99+' : String(badgeCount);

  const openWindowCanEscalate = Boolean(
    openWindow
    && isAiSupportPeer(openWindow.user)
    && openWindowStatus === AI_SUPPORT_STATUS.AI_ACTIVE
    && canOfferHumanEscalation(openWindowMessages, meId),
  );
  const openWindowFeedback = openWindow ? (aiFeedback[openWindow.id]?.phase || '') : '';

  const supportOnline = Array.isArray(onlineUsers) && onlineUsers.some((u) => {
    const ar = String(u.adminRole || u.productRole || '').toUpperCase();
    return ar === 'SUPPORT';
  });

  const supportFabRef = useRef(null);
  const supportDragRef = useRef(null);
  const suppressSupportClickRef = useRef(false);
  const supportClickTimeoutRef = useRef(null);
  const [supportFabOffset, setSupportFabOffset] = useState(0);
  const supportFabOffsetRef = useRef(0);

  const clampSupportFabTop = (top, height) => {
    const headerBottom = document.querySelector('#main-content header')?.getBoundingClientRect().bottom || 0;
    const footer = document.querySelector('nav[aria-label="Điều hướng chính"]');
    const footerTop = footer?.getAttribute('aria-hidden') !== 'true'
      ? footer?.getBoundingClientRect().top
      : null;
    const fallbackFooterTop = window.innerHeight - (window.matchMedia('(min-width: 768px)').matches ? 100 : 76);
    const minTop = headerBottom + 8;
    const maxTop = Math.max(minTop, (footerTop || fallbackFooterTop) - height - 8);
    return Math.max(minTop, Math.min(maxTop, top));
  };

  const handleSupportPointerDown = (event) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    supportDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTop: rect.top,
      startOffset: supportFabOffsetRef.current,
      moved: false,
    };
    const captureTarget = event.target;
    if (typeof captureTarget.setPointerCapture === 'function') {
      captureTarget.setPointerCapture(event.pointerId);
    } else {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handleSupportPointerMove = (event) => {
    const drag = supportDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientY - drag.startY) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const top = clampSupportFabTop(drag.startTop + event.clientY - drag.startY, event.currentTarget.offsetHeight);
    const offset = drag.startOffset + top - drag.startTop;
    supportFabOffsetRef.current = offset;
    setSupportFabOffset(offset);
  };

  const handleSupportPointerUp = (event) => {
    const drag = supportDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    supportDragRef.current = null;
    if (!drag.moved) return;
    suppressSupportClickRef.current = true;
    window.clearTimeout(supportClickTimeoutRef.current);
    supportClickTimeoutRef.current = window.setTimeout(() => {
      suppressSupportClickRef.current = false;
    }, 0);
  };

  const handleSupportClickCapture = (event) => {
    if (!suppressSupportClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressSupportClickRef.current = false;
    window.clearTimeout(supportClickTimeoutRef.current);
  };

  useEffect(() => {
    const clampAfterResize = () => {
      const element = supportFabRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const offset = supportFabOffsetRef.current + clampSupportFabTop(rect.top, rect.height) - rect.top;
      supportFabOffsetRef.current = offset;
      setSupportFabOffset(offset);
    };
    window.addEventListener('resize', clampAfterResize);
    return () => {
      window.removeEventListener('resize', clampAfterResize);
      window.clearTimeout(supportClickTimeoutRef.current);
    };
  }, []);

  const fabExpanded = canUseAiSupport ? showHumanSupportPanel : supportOpen;

  if (!meId || isInbox || hidden) return null;

  return (
    <div className={`cms-fm-root${supportChatPage ? ' is-page-chat' : ''}`} aria-live="polite">
      {/* Cửa sổ chat đang mở (tối đa 1) */}
      {openWindow && (
        <>
          <div className="cms-fm-stage">
            <ChatWindow
              key={openWindow.id}
              tab={getFreshTab(openWindow)}
              meId={meId}
              draftStorageKey={`${FM_DRAFT_KEY_PREFIX}_${encodeURIComponent(meId)}_${encodeURIComponent(openWindow.id)}`}
              onlineUsers={onlineUsers}
              isSuper={isSuper}
              messages={openWindowMessages}
              onClose={supportChatPage ? handleSupportPageClose : closeChat}
              onMinimize={supportChatPage ? handleSupportPageMinimize : minimizeChat}
              onSend={handleSend}
              onSendFile={handleSendFile}
              onSendExistingImage={handleSendExistingImage}
              onRecall={recallMessage}
              onReact={toggleMessageReaction}
              peerTyping={!!peerTypingMap[openWindow.id]}
              sending={Boolean(sendingMap[openWindow.id] && (
                !isAiSupportPeer(openWindow.user)
                || openWindowStatus === AI_SUPPORT_STATUS.AI_ACTIVE
              ))}
              isAiPeer={isAiSupportPeer(openWindow.user)}
              aiStatus={openWindowStatus}
              canShowEscalate={openWindowCanEscalate}
              feedbackPhase={openWindowFeedback}
              supportOnline={supportOnline}
              onEscalate={handleEscalate}
              onResetAi={handleResetAi}
              onEndAi={handleEndAi}
              onAgree={handleAgree}
              onDisagree={handleDisagree}
              onMoreYes={handleMoreYes}
              onMoreNo={handleMoreNo}
              onDisagreeReason={handleDisagreeReason}
              onDisagree2={handleDisagree2}
              onFinalExplain={handleFinalExplain}
              onFinalStaff={handleFinalStaff}
              escalating={escalatingId === openWindow.id}
              resettingAi={resettingAiId === openWindow.id}
              onTypingStart={handleTypingStart}
              onTypingStop={handleTypingStop}
              imageQuota={aiImageQuota}
              questionQuota={aiQuestionQuota}
              viewerRole={meRole}
              fullPage={supportChatPage}
              showAiAutoReplyButton={Boolean(
                openWindow
                && !isAiSupportPeer(openWindow.user)
                && meRole !== 'student'
              )}
              canManageAiAutoReply={Boolean(
                openWindow
                && !openWindow.user?.isGroup
                && !isAiSupportPeer(openWindow.user)
                && meRole !== 'student'
                && (
                  String(openWindow.user?.role || '').toLowerCase() === 'student'
                  || String(openWindow.user?.productRole || '').toUpperCase() === 'STUDENT'
                  || String(openWindow.id || '').includes('student_')
                )
              )}
              aiAutoReplyIneligibleReason={openWindow?.user?.isGroup
                ? 'AI tự động trả lời chỉ áp dụng cho hộp thư trực tiếp 1-1 với học viên, không áp dụng cho nhóm chat.'
                : 'Hội thoại hiện tại không phải với học viên. DewSkill AI tự động trả lời chỉ kích hoạt trong hộp thư trực tiếp với học viên.'}
              isAdminViewer={Boolean(
                meRole === 'admin'
                || String(session?.adminRole || '').toUpperCase() === 'SUPER_ADMIN'
                || String(session?.adminRole || '').toUpperCase() === 'HIGH_ADMIN'
              )}
              aiAutoReplyState={aiAutoReplyMap[openWindow.id] || null}
              onAiAutoReplyStateChange={(nextState) => {
                if (!nextState) return;
                setAiAutoReplyMap((prev) => ({ ...prev, [openWindow.id]: nextState }));
              }}
              readOnly={openWindowIsReadOnly}
              readOnlyReason={openWindowReadOnlyReason}
            />
          </div>
        </>
      )}

      <div className="cms-fm-dock">
        {/* Panel danh bạ nhân viên - HV/GV chỉ sau escalate AI */}
        {showHumanSupportPanel ? (
          <div className="cms-fm-support">
            <div className="cms-fm-support__head">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <span className="cms-fm-support__head-icon" aria-hidden="true">
                    <Headphones size={15} />
                  </span>
                  Hỗ trợ
                  {unreadTotal > 0 && (
                    <span className="cms-fm-unread-pill">{badgeLabel} mới</span>
                  )}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 font-medium">
                  {usePresenceDirectory
                    ? 'Học viên, giảng viên, admin chi nhánh đang online'
                    : (canUseAiSupport
                      ? (supportDirectoryMode === 'staff'
                        ? 'Chọn một chuyên viên để trò chuyện trực tiếp'
                        : 'Trợ lý AI và chuyên viên hỗ trợ trực tiếp')
                      : 'Gửi tin nhắn trực tiếp tới bộ phận Hỗ trợ viên')}
                </p>
              </div>
              <button
                type="button"
                className="cms-fm-icon-btn"
                onClick={() => setSupportOpen(false)}
                aria-label="Đóng danh bạ hỗ trợ"
              >
                <X size={14} />
              </button>
            </div>
            <div className="cms-fm-support__body">
              {unreadConversations.length > 0 && (
                <div className="px-2 pb-2 mb-1 border-b border-slate-50">
                  <p className="text-[10px] font-black  tracking-wide text-emerald-600 px-1 mb-1">
                    Tin chưa đọc
                  </p>
                  <ul className="space-y-0.5">
                    {unreadConversations.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setUserOpenedChat(true);
                            openChat(c.user, { expand: true });
                            markMessagesRead?.(c.id, meId);
                          }}
                          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-emerald-50 text-left transition-colors"
                        >
                          <span className="relative shrink-0">
                            <AvatarImage
                              user={c.user}
                              className={`w-9 h-9 rounded-full object-cover ${isRealAvatar(c.user?.avatar) ? 'cms-fm-avatar--photo' : ''}`}
                            />
                            <span className="absolute -top-0.5 -right-0.5 min-w-[1rem] h-4 px-1 rounded-full bg-emerald-600 text-[9px] font-black text-white flex items-center justify-center ring-2 ring-white">
                              {c.unread > 99 ? '99+' : c.unread}
                            </span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-bold text-slate-800 truncate">{c.user.name}</span>
                            <span className="block text-[11px] text-slate-500 truncate">{c.lastMessage}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {visibleSupportGroups.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-slate-400 font-medium">
                  <Circle size={28} className="mx-auto mb-2 text-slate-200" />
                  {canUseAiSupport ? 'Hiện chưa có chuyên viên hỗ trợ.' : 'Chưa có ai đang online'}
                </div>
              ) : (
                visibleSupportGroups.map((group) => (
                  <div key={group.key} className="px-1 pb-2 mb-1">
                    <p className="text-[10px] font-black  tracking-wide text-slate-400 px-1.5 mb-1">
                      {group.label}
                    </p>
                    <ul className="space-y-0.5">
                      {group.people.map((p) => {
                        const peerUnread = unreadByPeer.get(`${normalizeChatRole(p.role)}_${p.id}`) || 0;
                        const isAi = isAiSupportPeer(p);
                        const online = isAi || (p.online === true
                          && Array.isArray(onlineUsers)
                          && onlineUsers.some((user) => getPresenceUserId(user) === String(p.id || '')));
                        return (
                          <li key={`${p.role}_${p.id}`}>
                            <button
                              type="button"
                              onClick={() => {
                                if (isAiSupportPeer(p)) {
                                  handleOpenAiSupport();
                                } else {
                                  setUserOpenedChat(true);
                                  openChat(p, { expand: true });
                                }
                              }}
                              className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-slate-50 text-left transition-colors group"
                            >
                              <span className="relative shrink-0">
                                <AvatarImage
                                  user={{ ...p, role: p.displayRole || p.role }}
                                  className={`w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 ${isRealAvatar(p.avatar) ? 'cms-fm-avatar--photo' : ''}`}
                                />
                                <span
                                  className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white ${online ? 'bg-emerald-500' : 'bg-slate-300'}`}
                                />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[13px] font-bold text-slate-800 truncate group-hover:text-emerald-600">
                                  {p.name}
                                </span>
                                <span className="block text-[11px] text-slate-500 font-medium">
                                  {ROLE_LABEL[p.adminRole] || ROLE_LABEL[p.displayRole] || ROLE_LABEL[p.role] || p.role}
                                  {' · '}
                                  {online ? 'Trực tuyến' : 'Ngoại tuyến'}
                                </span>
                              </span>
                              {peerUnread > 0 ? (
                                <span className="min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-emerald-600 text-[10px] font-black text-white flex items-center justify-center">
                                  {peerUnread > 99 ? '99+' : peerUnread}
                                </span>
                              ) : (
                                <MessageCircle size={14} className="text-slate-300 group-hover:text-emerald-500 shrink-0" />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {/* Floating Hỗ trợ FAB đã được ẩn theo yêu cầu (vẫn giữ khung chat & mở qua mục Hỗ trợ trên sidebar) */}
      </div>
    </div>
  );
}

/** Helper: mở chat từ bất kỳ đâu (không cần hook) */
export function openSiteChat(person) {
  window.dispatchEvent(new CustomEvent('cms:open-chat', { detail: person }));
}
