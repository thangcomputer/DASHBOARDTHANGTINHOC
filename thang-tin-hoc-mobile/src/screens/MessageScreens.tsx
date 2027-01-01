import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fixedColor } from '../theme/darkAdapt';
import {
  ActivityIndicator,
  Alert,
  AppState,
  DeviceEventEmitter,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Ban, Bot, CalendarDays, Camera, Check, CheckCircle2, ChevronLeft, Clock, Copy, Download, EyeOff, FileText, Flag, Headphones, ImagePlus, Lock, LogOut, MessageCircle, MessageSquare,
  MoreHorizontal, Paperclip, Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Pin, PinOff, Plus, Reply, RotateCcw, Search, Send, Smile, Sparkles, ThumbsUp, Trash2, UserPlus, UserRound, Users, Video, X,
} from 'lucide-react-native';
import { AppHeader, AppScreen, Avatar, Card, ChromeScrollView, EmptyState, ErrorState, LoadingSkeleton, PrimaryButton, SearchField } from '../components/ui';
import { useAuth } from '../app/AuthContext';
import { DewButton } from '../components/giasutinhoc24h/DewButton';
import { DewGradientFill } from '../components/giasutinhoc24h/DewGradientFill';
import { DewScreenBackdrop } from '../components/giasutinhoc24h/DewScreenBackdrop';
import { isFreePortalMenu } from '../components/FreePortalModals';
import { dewGradients } from '../theme/giaSuTinHoc24hTokens';
import { useIsGiaSuTinHoc24hAccount } from '../utils/giaSuTinHoc24hTheme';
import { messageService, scheduleService } from '../services/mockService';
import type { GiaSuTinHoc24hClassGroupOptions } from '../services/messageApi';
import { getMobileImageSource } from '../services/apiClient';
import {
  AI_SUPPORT_WELCOME_CHIPS,
  AI_SUPPORT_STATUS,
  canOfferHumanEscalation,
  endAiSupportConversation,
  escalateAiSupportConversation,
  getAiSupportReplyPresentation,
  isAiSupportWelcome,
  lastMeaningfulAiReplyId,
  openAiSupportConversation,
  openAiPackagesModal,
  resetAiSupportConversation,
  type AiSupportStatus,
} from '../services/aiSupportApi';
import { MessageRichText } from '../components/MessageRichText';
import { AiRobotAvatar } from '../components/ai/AiRobotAvatar';
import { TypingDots } from '../components/TypingDots';
import { downloadChatAttachment, openChatAttachment } from '../services/chatFileAccess';
import {
  blockChatUser,
  buildDirectConversationId,
  getBlockedChatUsers,
  getChatReactionEmoji,
  getChatReactionType,
  getConversationAiAutoReplyState,
  getMessageThreadPage,
  mapLiveChatMessage,
  mapLiveReaction,
  MESSAGE_PAGE_SIZE,
  reportChatViolation,
  unblockChatUser,
  updateConversationAiAutoReplyConfig,
  type AiAutoReplyState,
  type ChatReportReason,
} from '../services/messageApi';
import {
  emitTypingStart,
  emitTypingStop,
  getLastSeenUsersSnapshot,
  getOnlineUsersSnapshot,
  SOCKET_EVENTS,
  joinChatGroup,
} from '../services/socketService';

const MOBILE_OPEN_FREE_LOCK_MODAL_EVENT = 'mobile:open-free-lock-modal';
import {
  formatCallStatusText,
  getCallHistory,
  isMissedCallEntry,
  isRedCallEvent,
  markCallsSeen,
  type CallHistoryEntry,
} from '../services/callHistoryApi';
import { CommunicationPreferencesCard } from '../components/CommunicationPreferencesCard';
import { getTeacherPublicCard } from '../services/teacherApi';
import { getStudentChatCard, getStudentDetail } from '../services/studentApi';
import { getAvatarInitials, getContactAvatarSource, getRoleBadgeConfig, hasCustomAvatarUri } from '../utils/contactAvatars';
import { getCurrentLanguage } from '../i18n/LanguageContext';
import { translateText } from '../i18n/lazyTranslate';
import { formatCompactContactStatus } from '../../../shared/students/teacherAssignedStudents.mjs';
import { useMockResource } from '../hooks/useMockResource';
import { useAiQuota } from '../hooks/useAiQuota';
import { AiQuotaOutNotice } from '../components/ai/AiQuotaOutNotice';
import { VoiceInputButton } from '../components/ai/VoiceInputButton';
import { useAppTheme } from '../theme/ThemeContext';
import { brandScale, colors, radius, spacing, typography, theme, createThemedStyles } from '../theme/tokens';
import type { AppStackParamList } from '../navigation/types';
import type { ChatMessage, Conversation, ScheduleItem } from '../types';
import {
  type ChatSticker,
  buildChatStickerToken,
  CHAT_STICKERS,
  getChatStickerImage,
  matchesChatStickerSearch,
  STICKER_CATEGORIES,
} from '../utils/chatStickers';
import { conversationDrafts, clearConversationDrafts as clearStoredConversationDrafts } from '../utils/conversationDrafts';

type Navigation = NativeStackNavigationProp<AppStackParamList>;
type PickerTab = 'emoji' | 'sticker' | 'gif' | 'attachment';
export function clearConversationDrafts() {
  clearStoredConversationDrafts();
}
const aiSupportStatuses = Object.values(AI_SUPPORT_STATUS) as AiSupportStatus[];

function resolveAiSupportStatus(value?: string): AiSupportStatus {
  return aiSupportStatuses.find((status) => status === value) || AI_SUPPORT_STATUS.AI_ACTIVE;
}

function getScheduleMeetState(
  schedule: { date?: string; startTime?: string; endTime?: string; status: string; meetingUrl?: string },
  now: Date,
  fallbackMeetingUrl = '',
) {
  if (schedule.status === 'cancelled' || !schedule.date || !schedule.startTime) return null;
  const date = schedule.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const startTime = schedule.startTime.match(/^(\d{1,2}):(\d{2})/);
  const endTime = schedule.endTime?.match(/^(\d{1,2}):(\d{2})/);
  if (!date || !startTime) return null;
  const [, year, month, day] = date;
  const startHour = Number(startTime[1]);
  const startMinute = Number(startTime[2]);
  if ([startHour, startMinute].some((value) => !Number.isFinite(value) || value < 0)) return null;
  if (startHour > 23 || startMinute > 59) return null;
  const startAt = Date.UTC(Number(year), Number(month) - 1, Number(day), startHour - 7, startMinute);
  let endAt = startAt + 90 * 60 * 1000;
  if (endTime) {
    const endHour = Number(endTime[1]);
    const endMinute = Number(endTime[2]);
    if (![endHour, endMinute].every(Number.isFinite) || endHour > 23 || endMinute > 59) return null;
    endAt = Date.UTC(Number(year), Number(month) - 1, Number(day), endHour - 7, endMinute);
  }
  const nowMs = now.getTime();
  if (nowMs > endAt) return null;
  if (schedule.status !== 'upcoming' && nowMs < startAt) return null;
  return {
    isLive: nowMs >= startAt,
    meetingUrl: normalizeMeetingUrl(schedule.meetingUrl) || normalizeMeetingUrl(fallbackMeetingUrl),
    startAt: startAt,
  };
}

function getAttendanceConfirmUnlockAt(schedule: ScheduleItem) {
  const date = String(schedule.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const time = String(schedule.startTime || '').match(/^(\d{1,2}):(\d{2})/);
  if (!date || !time) return null;
  const [, year, month, day] = date;
  const hour = Number(time[1]);
  const minute = Number(time[2]);
  if (hour > 23 || minute > 59) return null;
  return Date.UTC(Number(year), Number(month) - 1, Number(day), hour - 7, minute)
    + 15 * 60 * 1000;
}

function getVietnamDateKey(value: string | Date | undefined) {
  const raw = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = value instanceof Date ? value : new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function canTeacherMarkAttendance(schedule: ScheduleItem, now: Date) {
  if (!['upcoming', 'completed'].includes(schedule.status) || !schedule.id) return false;
  const date = String(schedule.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const startTime = String(schedule.startTime || '').match(/^(\d{1,2}):(\d{2})/);
  if (!date || !startTime) return false;
  const [, year, month, day] = date;
  const startHour = Number(startTime[1]);
  const startMinute = Number(startTime[2]);
  if (startHour > 23 || startMinute > 59) return false;
  const startAt = Date.UTC(Number(year), Number(month) - 1, Number(day), startHour - 7, startMinute);
  const endTime = String(schedule.endTime || '').match(/^(\d{1,2}):(\d{2})/);
  const endAt = endTime
    ? Date.UTC(Number(year), Number(month) - 1, Number(day), Number(endTime[1]) - 7, Number(endTime[2]))
    : startAt + 90 * 60 * 1000;
  const attendanceUnlockAt = startAt + 15 * 60 * 1000;
  const attendanceDeadline = endAt + 60 * 60 * 1000;
  return now.getTime() >= attendanceUnlockAt && now.getTime() <= attendanceDeadline;
}

function isTeacherAttendanceMarked(schedule: ScheduleItem) {
  return schedule.confirmedByStudent
    || schedule.status === 'completed'
    || ['accepted', 'admin_approved']
      .includes(String(schedule.attendanceConfirmStatus || ''));
}

function isTeacherAttendanceAwaitingConfirm(schedule: ScheduleItem) {
  return schedule.attendanceConfirmPending
    || String(schedule.attendanceConfirmStatus || '') === 'pending';
}

function isTeacherAttendanceUnderReview(schedule: ScheduleItem) {
  return String(schedule.attendanceConfirmStatus || '') === 'disputed';
}

function getPresenceUserIds(users: unknown[]) {
  return users.map((item) => {
    if (!item || typeof item !== 'object') return '';
    const user = item as { userId?: string; id?: string };
    return String(user.userId || user.id || '');
  }).filter(Boolean);
}

function formatLastSeenStatus(timestamp?: string) {
  if (!timestamp) return 'Chưa có dữ liệu truy cập';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Chưa có dữ liệu truy cập';
  const now = new Date();
  const dateLabel = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
  const timeLabel = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const isToday = date.toDateString() === now.toDateString();
  return isToday ? `Lần cuối: ${timeLabel}` : `Lần cuối: ${dateLabel} ${timeLabel}`;
}

function normalizeMeetingUrl(value: unknown) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

function scheduleDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getWeekDays(offset: number) {
  const nowParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const nowValues = Object.fromEntries(nowParts.map((part) => [part.type, part.value]));
  const monday = new Date(Date.UTC(Number(nowValues.year), Number(nowValues.month) - 1, Number(nowValues.day), 12));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) + offset * 7);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + index);
    return {
      dateKey: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`,
      weekday: index === 6 ? 'Chủ nhật' : `Thứ ${index + 2}`,
      label: new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).format(date),
    };
  });
}

function getVietnamMinute(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return Number(values.hour) * 60 + Number(values.minute);
}

function timeToMinutes(value?: string) {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function normalizeCourseName(value?: string) {
  return String(value || '').trim().toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function getScheduleEndTime(startTime: string) {
  const start = timeToMinutes(startTime);
  if (start == null) return '';
  const end = start + 90;
  if (end >= 24 * 60) return '23:59';
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

const WEEKLY_SCHEDULE_TIMES = Array.from({ length: 32 }, (_, index) => {
  const minutes = 7 * 60 + index * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}).filter((time) => (timeToMinutes(time) || 0) + 90 <= 24 * 60);

const CHAT_EMOJIS = [
  '😀', '😃', '😄', '😁', '😆', '😂', '😊', '😍',
  '🥰', '😘', '😎', '🤩', '🥳', '😢', '😭', '😡',
  '🤔', '👍', '❤️', '🔥', '🎉', '🙏', '👌', '💯',
  '😅', '😲', '😇', '😱', '👏', '🤝', '💪', '✨',
  '✅', '📚', '💡', '💕', '💖', '💔', '🙄', '🤗',
  '😴', '😣', '🤧', '😒', '😚', '😳', '🙁', '😤',
];

const SEARCH_TOKEN_SPLIT = /[^a-z0-9]+/;
const AI_REPLY_WAIT_MS = 90 * 1000;

function getChatAttachmentType(name: string) {
  const extension = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || '';
  const types: Record<string, { label: string; color: string }> = {
    doc: { label: 'Tài liệu Word', color: '#1D4ED8' },
    docx: { label: 'Tài liệu Word', color: '#1D4ED8' },
    xls: { label: 'Bảng tính Excel', color: '#15803D' },
    xlsx: { label: 'Bảng tính Excel', color: '#15803D' },
    ppt: { label: 'Bài thuyết trình PowerPoint', color: '#C2410C' },
    pptx: { label: 'Bài thuyết trình PowerPoint', color: '#C2410C' },
    pdf: { label: 'Tài liệu PDF', color: brandScale[600] },
    txt: { label: 'Tệp văn bản', color: '#475569' },
    zip: { label: 'Tệp ZIP', color: '#B45309' },
    rar: { label: 'Tệp RAR', color: '#B45309' },
    '7z': { label: 'Tệp 7Z', color: '#B45309' },
  };
  return {
    extension: extension ? extension.toUpperCase() : 'FILE',
    ...(types[extension] || { label: 'Tệp đính kèm', color: '#475569' }),
  };
}

function unaccent(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function matchesContactSearch(query: string, conversation: Conversation) {
  const tokens = unaccent(query).split(SEARCH_TOKEN_SPLIT).filter(Boolean);
  if (!tokens.length) return true;
  const name = unaccent(conversation.name);
  const extra = unaccent(conversation.zalo || '');
  const phoneDigits = normalizePhoneDigits(conversation.phone);
  const zaloDigits = normalizePhoneDigits(conversation.zalo);
  const nameTokens = tokens.filter((token) => !/^\d+$/.test(token)).slice(0, 8);
  const queryDigits = normalizePhoneDigits(tokens.filter((token) => /^\d+$/.test(token)).join(''));
  const nameMatches = nameTokens.every((token) => name.includes(token) || extra.includes(token));
  const phoneMatches = !queryDigits || (queryDigits.length >= 2
    && (phoneDigits.includes(queryDigits) || zaloDigits.includes(queryDigits)));
  return nameMatches && phoneMatches;
}

function normalizePhoneDigits(value?: string) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.startsWith('84') && digits.length >= 4
    ? `0${digits.slice(2)}`
    : digits;
}

function groupMemberRoleLabel(role: string, adminRole?: string | null) {
  const normalized = role.toLowerCase();
  if (normalized === 'teacher') return 'Giảng viên';
  if (normalized === 'student') return 'Học viên';
  if (normalized === 'admin') {
    if (adminRole === 'SUPER_ADMIN') return 'Super Admin';
    if (adminRole === 'HIGH_ADMIN') return 'Admin cấp cao';
    return 'Quản trị viên';
  }
  if (normalized === 'staff' || normalized === 'support') return 'Nhân viên';
  return 'Thành viên';
}

function groupSenderRoleBadge(role?: string, adminRole?: string | null) {
  const ar = String(adminRole || '').toUpperCase();
  const r = String(role || '').toLowerCase();
  if (ar === 'SUPER_ADMIN') return { label: 'Super Admin', bg: '#E11D48' };
  if (ar === 'HIGH_ADMIN') return { label: 'Admin cấp cao', bg: '#E11D48' };
  if (ar === 'SUPPORT' || r === 'support') return { label: 'Hỗ trợ', bg: '#2563EB' };
  if (ar === 'STAFF' || r === 'staff') return { label: 'Nhân viên', bg: '#D97706' };
  if (r === 'admin') return { label: 'Admin', bg: '#E11D48' };
  if (r === 'teacher') return { label: 'Giảng viên', bg: '#334155' };
  return { label: 'Học viên', bg: '#475569' };
}

type InboxConversationRowProps = {
  conversation: Conversation;
  index: number;
  totalCount: number;
  showPinnedAi: boolean;
  isDark: boolean;
  isDewStudent: boolean;
  isOnline: boolean;
  isMenuOpen: boolean;
  onOpenConversation: (conversation: Conversation, isOnline: boolean) => void;
  onOpenOptions: (conversation: Conversation, pageY?: number) => void;
  onSetOptionBtnRef: (conversationId: string, node: React.ElementRef<typeof View> | null) => void;
  onCallback?: (conversation: Conversation) => void;
  canCallback?: boolean;
};

const InboxConversationRow = React.memo(function InboxConversationRow({
  conversation,
  index,
  totalCount,
  showPinnedAi,
  isDark,
  isDewStudent,
  isOnline,
  isMenuOpen,
  onOpenConversation,
  onOpenOptions,
  onSetOptionBtnRef,
  onCallback,
  canCallback = false,
}: InboxConversationRowProps) {
  const badge = getRoleBadgeConfig(
    conversation.participantRole || conversation.role,
    conversation.adminRole,
  );
  const avatarSource = getContactAvatarSource(
    conversation.participantRole || conversation.role,
    conversation.adminRole,
    conversation.avatarUri,
  );
  const isFirst = index === 0;
  const isLast = index === totalCount - 1;

  return (
    <View
      style={[
        styles.contactRow,
        isFirst && styles.contactRowFirst,
        isLast && styles.contactRowLast,
        isMenuOpen && styles.contactRowMenuOpen,
        !isLast && styles.contactRowDivider,
      ]}
    >
      <View style={styles.contactRowContent}>
        <Pressable
          onPress={() => onOpenConversation(conversation, isOnline)}
          style={({ pressed }) => [styles.contactRowMain, pressed && styles.contactRowPressed]}
          accessibilityRole="button"
          accessibilityLabel={`Mở cuộc trò chuyện với ${conversation.name}`}
        >
          <View style={styles.avatarContainer}>
            {conversation.category === 'group' && !avatarSource ? (
              <View style={[styles.avatarRing, styles.groupAvatarCircle, { borderColor: badge.ring }]}>
                <Users size={22} color="#FFFFFF" strokeWidth={2} />
              </View>
            ) : avatarSource ? (
              <View style={[styles.avatarRing, { borderColor: badge.ring }]}>
                <Image source={avatarSource} style={styles.avatarImg} />
              </View>
            ) : (
              <View style={[styles.avatarRing, { borderColor: badge.ring }]}>
                <View
                  style={[
                    styles.avatarImg,
                    styles.avatarInitialsCircle,
                    { backgroundColor: isDark ? `${badge.bg}30` : `${badge.bg}1A` },
                  ]}
                >
                  <Text style={[styles.avatarInitialsText, { color: isDark ? '#F8FAFC' : badge.bg }]}>
                    {getAvatarInitials(conversation.name)}
                  </Text>
                </View>
              </View>
            )}
            <View style={[styles.roleBadgePill, { backgroundColor: badge.bg }]}>
              <Text style={styles.roleBadgePillText}>
                {conversation.roleBadge || badge.label}
              </Text>
            </View>
            {isOnline ? <View style={styles.onlineDot} /> : null}
          </View>

          <View style={styles.contactInfoCol}>
            <View style={styles.contactHeaderRow}>
              <View style={styles.contactNameStatusRow}>
                <Text numberOfLines={1} style={styles.contactNameText}>
                  {conversation.name}
                </Text>
                {conversation.category === 'group' && (conversation.groupType === 'dewskill_class' || conversation.dewskillClassId) ? (
                  <View style={styles.dewClassGroupTag}>
                    <Text style={styles.dewClassGroupTagText}>Nhóm lớp</Text>
                  </View>
                ) : null}
                {conversation.isPinned ? <Pin size={12} color="#2563EB" /> : null}
                {isDewStudent ? (
                  <View
                    style={[
                      styles.dewContactDot,
                      isOnline ? styles.dewContactDotOnline : styles.dewContactDotOffline,
                    ]}
                  />
                ) : isOnline ? (
                  <View style={styles.statusPillOnline}>
                    <Text style={styles.statusPillOnlineText}>online</Text>
                  </View>
                ) : (
                  <View style={styles.statusPillOffline}>
                    <Text style={styles.statusPillOfflineText}>offline</Text>
                  </View>
                )}
              </View>
              {conversation.time ? (
                <Text style={styles.contactTimeText}>{conversation.time}</Text>
              ) : null}
            </View>

            <View style={styles.contactMessageRow}>
              {(conversation.lastActivityType === 'call' || Number(conversation.unseenMissedCount) > 0) ? (
                conversation.lastActivityIsMissed || Number(conversation.unseenMissedCount) > 0
                  ? <PhoneMissed size={14} color={brandScale[600]} />
                  : conversation.lastActivityIsRedCall
                    ? <PhoneOff size={14} color={brandScale[600]} />
                    : <Phone size={14} color="#16A34A" />
              ) : null}
              <Text
                numberOfLines={1}
                style={[
                  styles.contactMessageText,
                  conversation.unread > 0 && styles.contactMessageTextUnread,
                  (conversation.lastActivityIsRedCall || Number(conversation.unseenMissedCount) > 0) && styles.contactMessageTextMissed,
                ]}
              >
                {Number(conversation.unseenMissedCount) > 0 && conversation.lastActivityType !== 'call'
                  ? `Cuộc gọi nhỡ · ${conversation.lastMessage || 'Bắt đầu cuộc trò chuyện'}`
                  : (conversation.lastMessage || 'Bắt đầu cuộc trò chuyện')}
              </Text>
              {conversation.unread > 0 ? (
                <View style={styles.unreadCountBadge}>
                  <Text style={styles.unreadCountText}>
                    {Number(conversation.unseenMissedCount) > 0
                      ? (conversation.unread > 1 ? `Nhỡ · ${conversation.unread}` : 'Nhỡ')
                      : (conversation.unread > 99 ? '99+' : conversation.unread)}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>
        {canCallback && (Number(conversation.unseenMissedCount) > 0 || conversation.lastActivityIsMissed) ? (
          <Pressable
            onPress={() => onCallback?.(conversation)}
            style={({ pressed }) => [styles.rowCallbackBtn, pressed && styles.rowCallbackBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Gọi lại cho ${conversation.name}`}
          >
            <Phone size={10} color={brandScale[600]} />
            <Text style={styles.rowCallbackBtnText}>Gọi lại</Text>
          </Pressable>
        ) : null}
      </View>
      <View
        collapsable={false}
        ref={(node) => { onSetOptionBtnRef(conversation.id, node); }}
        style={styles.contactOptionsWrap}
      >
        <Pressable
          onPress={(event) => onOpenOptions(conversation, event.nativeEvent?.pageY)}
          style={({ pressed }) => [styles.contactOptionsButton, pressed && styles.optionsMenuItemPressed]}
          accessibilityRole="button"
          hitSlop={6}
          accessibilityLabel={`Tùy chọn cuộc trò chuyện với ${conversation.name}`}
          accessibilityState={{ expanded: isMenuOpen }}
        >
          <MoreHorizontal size={18} color="#64748B" />
        </Pressable>
      </View>
    </View>
  );
});

export function MessagesScreen() {
  const isInboxFocused = useIsFocused();
  const navigation = useNavigation<Navigation>();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { user } = useAuth();
  const { isDark } = useAppTheme();
  const isDewStudent = useIsGiaSuTinHoc24hAccount();
  const isTeacher = user?.role === 'teacher';
  const canManageGroups = isTeacher || ['admin', 'staff'].includes(String(user?.role || '').toLowerCase());
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'student' | 'teacher' | 'recruitment' | 'admin' | 'support' | 'group'>('all');
  const [classGroupFilter, setClassGroupFilter] = useState<string>('all');
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [createGroupType, setCreateGroupType] = useState<'general' | 'dewskill_class'>('general');
  const [selectedDewClassId, setSelectedDewClassId] = useState('');
  const [dewGroupOptions, setDewGroupOptions] = useState<GiaSuTinHoc24hClassGroupOptions>({ classes: [], students: [], teachers: [] });
  const [groupName, setGroupName] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>(() => getPresenceUserIds(getOnlineUsersSnapshot()));
  const onlineUserIdSet = useMemo(() => new Set(onlineUserIds), [onlineUserIds]);
  const [socketStatus, setSocketStatus] = useState('');
  const [pinningConversationId, setPinningConversationId] = useState<string | null>(null);
  const [hidingConversationId, setHidingConversationId] = useState<string | null>(null);
  const [optimisticHiddenIds, setOptimisticHiddenIds] = useState<string[]>([]);
  const [optionsMenuTarget, setOptionsMenuTarget] = useState<{ conversation: Conversation; top: number; right: number } | null>(null);
  const optionBtnRefs = useRef<Record<string, React.ElementRef<typeof View> | null>>({});
  const [openingAiChannel, setOpeningAiChannel] = useState(false);
  const handleOpenPinnedDewAi = async () => {
    if (openingAiChannel || !user) return;
    setOpeningAiChannel(true);
    try {
      const support = await openAiSupportConversation();
      navigation.navigate('Conversation', {
        conversationId: support.conversationId,
        conversationName: 'AI Tin Học',
        participantId: 'ai_support',
        participantRole: 'system',
        participantOnline: true,
        supportStatus: support.status,
      });
    } catch (err) {
      Alert.alert('AI Tin Học', err instanceof Error ? err.message : 'Không thể mở AI Tin Học ngay lúc này.');
    } finally {
      setOpeningAiChannel(false);
    }
  };
  const isBrandStudent = Boolean(user && user.role === 'student' && !isFreePortalMenu(user));
  const categoryFilters = user?.role === 'teacher'
    ? [
      { id: 'all' as const, label: 'Tất cả' },
      { id: 'student' as const, label: 'Học viên' },
      { id: 'group' as const, label: 'Nhóm' },
    ]
    : [
      { id: 'all' as const, label: 'Tất cả' },
      { id: 'teacher' as const, label: 'Giảng viên' },
      { id: 'group' as const, label: 'Nhóm' },
    ];
  const loader = useCallback(
    () => messageService.conversations(isTeacher ? 'teacher' : 'student', user),
    [isTeacher, user],
  );
  const resource = useMockResource(loader);
  const inboxReloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didInitialInboxFocusRef = useRef(false);
  const scheduleInboxSilentReload = useCallback(() => {
    if (inboxReloadTimerRef.current) clearTimeout(inboxReloadTimerRef.current);
    inboxReloadTimerRef.current = setTimeout(() => {
      inboxReloadTimerRef.current = null;
      resource.silentReload();
    }, 1200);
  }, [resource.silentReload]);
  useEffect(() => () => {
    if (inboxReloadTimerRef.current) {
      clearTimeout(inboxReloadTimerRef.current);
      inboxReloadTimerRef.current = null;
    }
  }, []);
  useFocusEffect(useCallback(() => {
    if (!didInitialInboxFocusRef.current) {
      didInitialInboxFocusRef.current = true;
    } else {
      scheduleInboxSilentReload();
    }
    return () => {
      setOptionsMenuTarget(null);
    };
  }, [scheduleInboxSilentReload]));
  useEffect(() => {
    const subscriptions = [
      DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_RECEIVED, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_SENT_ACK, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_PINNED, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.GROUP_NEW, (group: { _id?: string; id?: string }) => {
        const groupId = String(group?._id || group?.id || '');
        if (groupId) joinChatGroup(groupId);
        scheduleInboxSilentReload();
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.GROUP_DELETE, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CONTACT_UPDATED, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_HISTORY_UPDATED, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_MISSED, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_SEEN, scheduleInboxSilentReload),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.CONNECTED, () => setSocketStatus('')),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.DISCONNECTED, () => setSocketStatus('Đang kết nối lại để đồng bộ tin nhắn…')),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.ERROR, (error: { message?: string }) => {
        setSocketStatus(error?.message || 'Kết nối thời gian thực đang gặp sự cố.');
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.ONLINE_USERS, (users: unknown) => {
        if (Array.isArray(users)) {
          setOnlineUserIds(getPresenceUserIds(users));
        }
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [scheduleInboxSilentReload]);
  useEffect(() => {
    if (!isInboxFocused) return undefined;
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') scheduleInboxSilentReload();
    }, 60000);
    return () => clearInterval(interval);
  }, [isInboxFocused, scheduleInboxSilentReload]);
  useEffect(() => {
    if (!canManageGroups || !showCreateGroup || !user) return undefined;
    let alive = true;
    messageService.getGiaSuTinHoc24hClassGroupOptions(user)
      .then((opts) => {
        if (alive) setDewGroupOptions(opts);
      })
      .catch(() => { });
    return () => { alive = false; };
  }, [canManageGroups, showCreateGroup, user]);

  const selectedDewClass = useMemo(
    () => (dewGroupOptions.classes || []).find((c) => c.id === selectedDewClassId) || null,
    [dewGroupOptions.classes, selectedDewClassId],
  );
  const selectedDewClassStudentSet = useMemo(
    () => new Set((selectedDewClass?.studentIds || []).map(String)),
    [selectedDewClass],
  );

  const availableMembers = useMemo(() => {
    const byParticipantId = new Map<string, Conversation>();
    (resource.data || [])
      .filter((item) => item.category !== 'group')
      .forEach((item) => {
        const pid = String(item.participantId || item.id);
        byParticipantId.set(pid, item);
      });
    if (canManageGroups) {
      (dewGroupOptions.students || []).forEach((st) => {
        const sid = String(st.id);
        if (!sid || sid === String(user?.id || '')) return;
        const existing = byParticipantId.get(sid);
        if (existing) {
          byParticipantId.set(sid, {
            ...existing,
            accountType: 'dewskill',
            dewClassIds: st.classIds || [],
          });
        } else {
          byParticipantId.set(sid, {
            id: `dew_student_${sid}`,
            name: st.name || 'Học viên GiaSuTinHoc24h',
            role: 'Học viên GiaSuTinHoc24h',
            accountType: 'dewskill',
            dewClassIds: st.classIds || [],
            category: 'student',
            participantId: sid,
            participantRole: 'student',
            phone: st.phone || '',
            avatarUri: st.avatar || '',
            lastMessage: '',
            time: '',
            unread: 0,
            color: '#334155',
          });
        }
      });
    }
    return Array.from(byParticipantId.values());
  }, [resource.data, canManageGroups, dewGroupOptions.students, user?.id]);

  const groupCandidates = useMemo(() => (
    availableMembers
      .filter((item) => matchesContactSearch(memberSearch, item))
      .slice()
      .sort((a, b) => {
        if (createGroupType === 'dewskill_class') {
          const aIn = selectedDewClassStudentSet.has(String(a.participantId || '')) ? 1 : 0;
          const bIn = selectedDewClassStudentSet.has(String(b.participantId || '')) ? 1 : 0;
          if (aIn !== bIn) return bIn - aIn;
          const aDew = a.accountType === 'dewskill' ? 1 : 0;
          const bDew = b.accountType === 'dewskill' ? 1 : 0;
          if (aDew !== bDew) return bDew - aDew;
        }
        return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
      })
  ), [availableMembers, memberSearch, createGroupType, selectedDewClassStudentSet]);

  const dewClassGroups = useMemo(() => {
    if (!isDewStudent) return [];
    return (resource.data || [])
      .filter((item) => item.category === 'group')
      .slice()
      .sort((a, b) => {
        const aClass = a.groupType === 'dewskill_class' || a.dewskillClassId ? 1 : 0;
        const bClass = b.groupType === 'dewskill_class' || b.dewskillClassId ? 1 : 0;
        if (aClass !== bClass) return bClass - aClass;
        return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
      });
  }, [resource.data, isDewStudent]);

  useEffect(() => {
    if (!isDewStudent || classGroupFilter === 'all') return;
    if (!dewClassGroups.some((g) => g.id === classGroupFilter)) {
      setClassGroupFilter('all');
    }
  }, [isDewStudent, classGroupFilter, dewClassGroups]);

  const conversations = (resource.data || []).filter((item) => (
    (category === 'all' || item.category === category)
    && (!isDewStudent || classGroupFilter === 'all' || item.id === classGroupFilter)
    && (query.trim().length > 0 || (!item.isHidden && !optimisticHiddenIds.includes(item.id)))
    && matchesContactSearch(query, item)
  ));
  const sortedConversations = conversations
    .map((conversation, index) => ({
      conversation,
      index,
      pinned: conversation.isPinned ? 1 : 0,
      online: conversation.category !== 'group' && onlineUserIds.includes(String(conversation.participantId || '')) ? 1 : 0,
    }))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return b.pinned - a.pinned;
      if (a.online !== b.online) return b.online - a.online;
      const aActivity = a.conversation.lastActivityAt || 0;
      const bActivity = b.conversation.lastActivityAt || 0;
      if (aActivity !== bActivity) return bActivity - aActivity;
      return a.index - b.index;
    })
    .map(({ conversation }) => conversation);
  const openConversationOptions = useCallback((conversation: Conversation, fallbackPageY?: number) => {
    if (optionsMenuTarget?.conversation.id === conversation.id) {
      setOptionsMenuTarget(null);
      return;
    }
    const MENU_WIDTH = 224;
    const MENU_HEIGHT = 104;
    const placeMenu = (anchorTop: number, anchorRight: number, anchorHeight = 36) => {
      const safeRight = Math.max(12, Math.min(Math.max(12, windowWidth - MENU_WIDTH - 12), anchorRight));
      const fitsBelow = anchorTop + MENU_HEIGHT <= windowHeight - 16;
      const safeTop = fitsBelow
        ? Math.max(16, anchorTop)
        : Math.max(16, anchorTop - anchorHeight - 12 - MENU_HEIGHT);
      setOptionsMenuTarget({ conversation, top: safeTop, right: safeRight });
    };
    const anchorNode = optionBtnRefs.current[conversation.id];
    if (anchorNode && typeof anchorNode.measureInWindow === 'function') {
      anchorNode.measureInWindow((x: number, y: number, width: number, height: number) => {
        if (width > 0 || height > 0 || y > 0) {
          placeMenu(y + height + 6, windowWidth - (x + width), height || 36);
        } else {
          placeMenu((fallbackPageY || 180) + 22, 20, 36);
        }
      });
      return;
    }
    placeMenu((fallbackPageY || 180) + 22, 20, 36);
  }, [optionsMenuTarget?.conversation.id, windowHeight, windowWidth]);
  const toggleConversationPin = async (conversation: Conversation) => {
    if (!user || pinningConversationId) return;
    setPinningConversationId(conversation.id);
    try {
      await messageService.setConversationPinned(conversation.id, !conversation.isPinned, user);
      await resource.reload();
    } catch (error) {
      Alert.alert(
        'Không thể cập nhật ghim liên hệ',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    } finally {
      setPinningConversationId(null);
    }
  };
  const handleHideConversation = async (conversation: Conversation) => {
    if (!user || hidingConversationId) return;
    setHidingConversationId(conversation.id);
    setOptimisticHiddenIds((prev) => (prev.includes(conversation.id) ? prev : [...prev, conversation.id]));
    try {
      await messageService.hideConversation(conversation.id, user);
      await resource.reload();
    } catch (error) {
      Alert.alert(
        'Không thể ẩn cuộc trò chuyện',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    } finally {
      setOptimisticHiddenIds((prev) => prev.filter((id) => id !== conversation.id));
      setHidingConversationId(null);
    }
  };
  const createGroup = async () => {
    const groupTitle = groupName.trim();
    const participants = availableMembers.filter((member) => selectedMembers.includes(member.id));
    if (!groupTitle || participants.length === 0) {
      Alert.alert('Thiếu thông tin', 'Nhập tên nhóm và chọn ít nhất một thành viên khác.');
      return;
    }
    setIsCreatingGroup(true);
    try {
      await messageService.createGroup(groupTitle, participants, user, {
        groupType: createGroupType,
        dewskillClassId: createGroupType === 'dewskill_class' && selectedDewClassId ? selectedDewClassId : undefined,
        dewskillClassName: createGroupType === 'dewskill_class' ? (selectedDewClass?.name || groupTitle) : undefined,
      });
      await resource.reload();
      setCategory('group');
      setGroupName('');
      setCreateGroupType('general');
      setSelectedDewClassId('');
      setMemberSearch('');
      setSelectedMembers([]);
      setShowCreateGroup(false);
    } catch (error) {
      Alert.alert('Không tạo được nhóm', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const showPinnedAiRow = (isDewStudent || user?.role === 'student')
    && category === 'all'
    && (!query.trim() || /ai|trợ lý|tro ly|dewskill|giasutinhoc|tin học|tin hoc|hỗ trợ|ho tro/i.test(query.trim()));
  const canCallbackConversation = useCallback((conversation: Conversation) => {
    if (!user || conversation.readOnly || conversation.category === 'group' || !conversation.participantId) return false;
    const peerRole = String(
      conversation.participantRole
      || (conversation.category === 'support' ? 'staff' : conversation.category)
      || '',
    ).toLowerCase();
    return (user.role === 'student' && peerRole === 'teacher')
      || (user.role === 'teacher' && peerRole === 'student')
      || (['SUPPORT', 'SUPPORT_AGENT'].includes(String(user.adminRole || '').toUpperCase()) && peerRole === 'student');
  }, [user]);

  const handleCallbackConversation = useCallback((conversation: Conversation) => {
    if (!canCallbackConversation(conversation) || !conversation.participantId) return;
    const peerRole = conversation.participantRole
      || (conversation.category === 'support' ? 'staff' : conversation.category)
      || '';
    void markCallsSeen({ conversationId: conversation.id }).then(() => {
      resource.silentReload();
    }).catch(() => { });
    const callId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    navigation.navigate('Call', {
      callId,
      conversationId: conversation.id,
      conversationName: conversation.name,
      participantId: conversation.participantId,
      participantRole: peerRole,
      participantName: conversation.name,
      direction: 'outgoing',
    });
  }, [canCallbackConversation, navigation, resource.silentReload]);

  const handleOpenConversationRow = useCallback((conversation: Conversation, isOnline: boolean) => {
    setOptionsMenuTarget(null);
    if (Number(conversation.unseenMissedCount) > 0) {
      void markCallsSeen({ conversationId: conversation.id }).catch(() => { });
    }
    navigation.navigate('Conversation', {
      conversationId: conversation.id,
      conversationName: conversation.name,
      participantId: conversation.participantId,
      participantRole: conversation.participantRole || conversation.category,
      participantAdminRole: conversation.adminRole,
      participantOnline: isOnline,
      participantAvatarUri: conversation.avatarUri,
      ...(conversation.readOnly ? { readOnly: true, readOnlyReason: conversation.readOnlyReason } : {}),
    });
  }, [navigation]);
  const handleSetOptionBtnRef = useCallback((conversationId: string, node: React.ElementRef<typeof View> | null) => {
    optionBtnRefs.current[conversationId] = node;
  }, []);
  const renderConversationRow = useCallback(({ item: conversation, index }: { item: Conversation; index: number }) => {
    const isOnline = conversation.category !== 'group'
      && Boolean(conversation.participantId && onlineUserIdSet.has(conversation.participantId));
    return (
      <InboxConversationRow
        conversation={conversation}
        index={index}
        totalCount={sortedConversations.length}
        showPinnedAi={showPinnedAiRow}
        isDark={isDark}
        isDewStudent={isDewStudent}
        isOnline={isOnline}
        isMenuOpen={optionsMenuTarget?.conversation.id === conversation.id}
        onOpenConversation={handleOpenConversationRow}
        onOpenOptions={openConversationOptions}
        onSetOptionBtnRef={handleSetOptionBtnRef}
        onCallback={handleCallbackConversation}
        canCallback={canCallbackConversation(conversation)}
      />
    );
  }, [
    canCallbackConversation,
    handleCallbackConversation,
    handleOpenConversationRow,
    handleSetOptionBtnRef,
    isDark,
    isDewStudent,
    onlineUserIdSet,
    openConversationOptions,
    optionsMenuTarget?.conversation.id,
    showPinnedAiRow,
    sortedConversations.length,
  ]);
  const pinnedAiHeaderNode = showPinnedAiRow ? (
    <View style={[styles.contactListCard, { marginBottom: sortedConversations.length ? 8 : 0 }]}>
      <Pressable
        onPress={() => { void handleOpenPinnedDewAi(); }}
        disabled={openingAiChannel}
        style={[
          styles.contactRow,
          styles.contactRowFirst,
          styles.contactRowLast,
          styles.dewPinnedAiRow,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Mở AI Tin Học Trực tuyến 24/7"
      >
        <View style={styles.contactRowMain}>
          <View style={styles.avatarContainer}>
            <View style={styles.dewPinnedAiAvatar}>
              <AiRobotAvatar size={44} borderRadius={22} />
            </View>
            <View style={[styles.roleBadgePill, { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0', paddingHorizontal: 5 }]}>
              <Text numberOfLines={1} style={[styles.roleBadgePillText, { color: '#0F172A' }]}>AI</Text>
            </View>
            <View style={styles.onlineDot} />
          </View>
          <View style={styles.contactInfoCol}>
            <View style={styles.contactHeaderRow}>
              <View style={styles.contactNameStatusRow}>
                <Text numberOfLines={1} style={styles.contactNameText}>
                  AI Tin Học
                </Text>
                <View style={styles.dewPinnedAiOnlinePill}>
                  <View style={styles.dewSoftOnlineDot} />
                  <Text style={styles.dewPinnedAiOnlineText}>Trực tuyến 24/7</Text>
                </View>
              </View>
            </View>
            <Text numberOfLines={1} style={styles.contactMessageText}>
              {openingAiChannel ? 'Đang kết nối Trợ lý AI...' : 'Giải đáp bài tập, Office, MOS & LMS tức thì'}
            </Text>
          </View>
        </View>
      </Pressable>
    </View>
  ) : null;

  return (
    <AppScreen
      scroll={false}
      contentStyle={{ ...styles.inboxScreen, backgroundColor: 'transparent', paddingBottom: 0 }}
      safeAreaStyle={{ backgroundColor: '#F8FAFC' }}
    >
      <DewScreenBackdrop />
      <AppHeader title="Hộp thư" icon={MessageCircle} />
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={isDewStudent ? 'Tìm giảng viên, nhóm lớp...' : 'Tìm họ, tên, tên đệm, SĐT...'}
      />
      {socketStatus ? <Text style={styles.socketStatus}>{socketStatus}</Text> : null}
      <View style={[styles.inboxFilterRow, !canManageGroups && styles.inboxFilterRowStudent]}>
        {canManageGroups ? (
          <Pressable onPress={() => setShowCreateGroup(true)} style={styles.createGroupButton} accessibilityRole="button" accessibilityLabel="Tạo nhóm chat">
            <Plus size={24} color={theme.brand} strokeWidth={2} />
          </Pressable>
        ) : null}
        <ScrollView
          style={styles.filtersWrapper}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersScroll}
        >
          {categoryFilters.map((filter) => {
            const active = category === filter.id;
            return (
              <Pressable
                key={filter.id}
                onPress={() => {
                  setCategory(filter.id);
                  if (filter.id !== 'group') setClassGroupFilter('all');
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterChipDew,
                  Platform.OS === 'web' && ({ outlineStyle: 'none', outlineWidth: 0 } as never),
                  {
                    paddingHorizontal: 14,
                    paddingVertical: 7,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? '#C62828' : '#E2E8F0',
                    backgroundColor: active ? '#C62828' : '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                ]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: active ? '#FFFFFF' : '#334155' }}>
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {resource.loading ? <LoadingSkeleton /> : null}
      {resource.error ? <ErrorState onRetry={resource.reload} /> : null}
      {!resource.loading && !resource.error && !sortedConversations.length && !showPinnedAiRow ? (
        <EmptyState
          title={isDewStudent && category === 'group' ? 'Chưa có nhóm theo lớp' : 'Chưa có liên hệ'}
          message={isDewStudent && category === 'group'
            ? 'Admin hoặc Giảng viên sẽ tạo và thêm tài khoản GiaSuTinHoc24h của bạn vào nhóm lớp.'
            : 'Danh bạ được tải trực tiếp từ tài khoản trên máy chủ.'}
        />
      ) : null}
      {!resource.loading && !resource.error && (sortedConversations.length > 0 || showPinnedAiRow) ? (
        <FlatList
          data={sortedConversations}
          keyExtractor={(item) => item.id}
          renderItem={renderConversationRow}
          ListHeaderComponent={pinnedAiHeaderNode ?? undefined}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: spacing.xl + 72 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
        />
      ) : null}
      <Modal
        visible={Boolean(optionsMenuTarget)}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setOptionsMenuTarget(null)}
      >
        <View style={styles.convOptionsModalRoot}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOptionsMenuTarget(null)}
            accessibilityRole="button"
            accessibilityLabel="Đóng menu tùy chọn cuộc trò chuyện"
          />
          {optionsMenuTarget ? (
            <View
              style={[
                styles.convOptionsModalCard,
                { top: optionsMenuTarget.top, right: optionsMenuTarget.right },
              ]}
            >
              <Pressable
                onPress={() => {
                  const target = optionsMenuTarget.conversation;
                  setOptionsMenuTarget(null);
                  void toggleConversationPin(target);
                }}
                disabled={pinningConversationId === optionsMenuTarget.conversation.id}
                style={({ pressed, hovered }: any) => [
                  styles.convOptionsModalItem,
                  (pressed || hovered) && styles.convOptionsModalItemPressed,
                  pinningConversationId === optionsMenuTarget.conversation.id && styles.convOptionsModalItemDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={optionsMenuTarget.conversation.isPinned
                  ? `Bỏ ghim ${optionsMenuTarget.conversation.name}`
                  : `Ghim ${optionsMenuTarget.conversation.name}`}
                accessibilityState={{
                  disabled: pinningConversationId === optionsMenuTarget.conversation.id,
                  selected: Boolean(optionsMenuTarget.conversation.isPinned),
                }}
              >
                <View style={styles.convOptionsModalIconBox}>
                  {optionsMenuTarget.conversation.isPinned
                    ? <PinOff size={16} color="#475569" />
                    : <Pin size={16} color="#475569" />}
                </View>
                <Text style={styles.convOptionsModalLabel}>
                  {optionsMenuTarget.conversation.isPinned ? 'Bỏ ghim cuộc trò chuyện' : 'Ghim cuộc trò chuyện'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const target = optionsMenuTarget.conversation;
                  setOptionsMenuTarget(null);
                  void handleHideConversation(target);
                }}
                disabled={hidingConversationId === optionsMenuTarget.conversation.id}
                style={({ pressed, hovered }: any) => [
                  styles.convOptionsModalItem,
                  (pressed || hovered) && styles.convOptionsModalItemDangerPressed,
                  hidingConversationId === optionsMenuTarget.conversation.id && styles.convOptionsModalItemDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Ẩn trò chuyện với ${optionsMenuTarget.conversation.name}`}
                accessibilityState={{ disabled: hidingConversationId === optionsMenuTarget.conversation.id }}
              >
                <View style={styles.convOptionsModalIconBoxDanger}>
                  <EyeOff size={16} color="#EF4444" />
                </View>
                <Text style={styles.convOptionsModalLabelDanger}>Ẩn trò chuyện</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
      <Modal visible={canManageGroups && showCreateGroup} transparent animationType="slide" onRequestClose={() => setShowCreateGroup(false)}>
        <View style={styles.groupModalBackdrop}>
          <View style={styles.groupModal}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>
                {createGroupType === 'dewskill_class' ? 'Tạo nhóm theo lớp GiaSuTinHoc24h' : 'Tạo nhóm chat mới'}
              </Text>
              <Pressable onPress={() => setShowCreateGroup(false)} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Đóng tạo nhóm"><Text style={styles.createGroupText}>Đóng</Text></Pressable>
            </View>
            <View style={styles.dewGroupModeRow}>
              <Pressable
                onPress={() => {
                  setCreateGroupType('general');
                  setSelectedDewClassId('');
                }}
                style={[styles.dewGroupModeBtn, createGroupType === 'general' && styles.dewGroupModeBtnActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.dewGroupModeText, createGroupType === 'general' && styles.dewGroupModeTextActive]}>
                  Nhóm thường
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setCreateGroupType('dewskill_class')}
                style={[styles.dewGroupModeBtn, createGroupType === 'dewskill_class' && styles.dewGroupModeBtnActiveGreen]}
                accessibilityRole="button"
              >
                <Text style={[styles.dewGroupModeText, createGroupType === 'dewskill_class' && styles.dewGroupModeTextActiveWhite]}>
                  Nhóm theo lớp GiaSuTinHoc24h
                </Text>
              </Pressable>
            </View>
            {createGroupType === 'dewskill_class' && dewGroupOptions.classes.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.role}>Chọn lớp GiaSuTinHoc24h</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {dewGroupOptions.classes.map((cls) => {
                    const active = selectedDewClassId === cls.id;
                    return (
                      <Pressable
                        key={cls.id}
                        onPress={() => {
                          setSelectedDewClassId(cls.id);
                          if (!groupName.trim() || groupName.startsWith('Nhóm ')) {
                            setGroupName(`Nhóm ${cls.name}`);
                          }
                        }}
                        style={[styles.dewGroupClassChip, active && styles.dewGroupClassChipActive]}
                      >
                        <Text style={[styles.dewGroupClassChipText, active && styles.dewGroupClassChipTextActive]}>
                          {cls.name}{cls.studentCount ? ` (${cls.studentCount})` : ''}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {selectedDewClass && selectedDewClassStudentSet.size > 0 ? (
                  <Pressable
                    onPress={() => {
                      const next = new Set(selectedMembers);
                      availableMembers.forEach((m) => {
                        if (selectedDewClassStudentSet.has(String(m.participantId || ''))) next.add(m.id);
                      });
                      setSelectedMembers(Array.from(next));
                    }}
                    style={styles.dewSelectAllClassBtn}
                  >
                    <Text style={styles.dewSelectAllClassBtnText}>
                      Chọn tất cả HV lớp này ({selectedDewClassStudentSet.size})
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <Text style={styles.role}>Tên nhóm</Text>
            <TextInput
              value={groupName}
              onChangeText={setGroupName}
              placeholder={createGroupType === 'dewskill_class' ? 'Ví dụ: Nhóm Tin học Lớp 3A' : 'Ví dụ: Nhóm học tập'}
              style={styles.messageInput}
            />
            <Text style={styles.role}>Chọn thành viên ({selectedMembers.length})</Text>
            <SearchField value={memberSearch} onChangeText={setMemberSearch} placeholder="Tìm họ, tên, SĐT (gồm tài khoản GiaSuTinHoc24h)..." />
            <ScrollView style={styles.memberList}>
              {groupCandidates.map((member) => {
                const selected = selectedMembers.includes(member.id);
                const inClass = selectedDewClassStudentSet.has(String(member.participantId || ''));
                return (
                  <Pressable key={member.id} onPress={() => setSelectedMembers((current) => selected ? current.filter((id) => id !== member.id) : [...current, member.id])} style={styles.memberRow} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}>
                    <Avatar name={member.name} color={member.color} avatar={member.avatar || member.avatarUri} size={34} />
                    <View style={styles.conversationCopy}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <Text style={styles.title}>{member.name}</Text>
                        {member.accountType === 'dewskill' ? (
                          <View style={styles.dewClassGroupTag}>
                            <Text style={styles.dewClassGroupTagText}>GiaSuTinHoc24h</Text>
                          </View>
                        ) : null}
                        {inClass ? (
                          <View style={[styles.dewClassGroupTag, { backgroundColor: '#E0F2FE', borderColor: '#BAE6FD' }]}>
                            <Text style={[styles.dewClassGroupTagText, { color: '#0369A1' }]}>Lớp này</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.role}>{member.role}{member.phone ? ` · ${member.phone}` : ''}</Text>
                    </View>
                    <Text style={[styles.memberCheck, selected && styles.memberCheckSelected]}>{selected ? '✓' : ''}</Text>
                  </Pressable>
                );
              })}
              {!groupCandidates.length ? <EmptyState title="Không có thành viên" message="Không tìm thấy liên hệ phù hợp để thêm vào nhóm." /> : null}
            </ScrollView>
            {user?.previewMode ? <Text style={styles.note}>Bản xem trước chỉ lưu nhóm trên thiết bị.</Text> : null}
            <PrimaryButton
              title={isCreatingGroup ? 'Đang tạo nhóm…' : (createGroupType === 'dewskill_class' ? 'Tạo nhóm lớp' : 'Tạo nhóm chat')}
              disabled={isCreatingGroup || !groupName.trim() || selectedMembers.length < 1}
              onPress={() => { void createGroup(); }}
            />
            <PrimaryButton title="Hủy bỏ" variant="quiet" onPress={() => setShowCreateGroup(false)} />
          </View>
        </View>
      </Modal>
    </AppScreen>
  );
}

type ConversationComposerBarProps = {
  draftKey: string;
  draftRef: React.MutableRefObject<string>;
  clearDraftRef: React.MutableRefObject<((key: string) => void) | null>;
  appendDraftRef: React.MutableRefObject<((suffix: string) => void) | null>;
  conversationReadOnly: boolean;
  isPreview: boolean;
  conversationId: string;
  isAiSupportConversation?: boolean;
  userName?: string;
  sending: boolean;
  hasSelectedAttachment: boolean;
  canManageAiAutoReply: boolean;
  aiAutoReplyEnabled: boolean;
  windowWidth: number;
  stopTyping: () => void;
  typingActiveRef: React.MutableRefObject<boolean>;
  typingStopTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  onSend: () => void;
  onOpenAttachmentPicker: () => void;
  onPickCamera: () => void;
  onPickDocument: () => void;
  onOpenStickerPicker: () => void;
  hideStickerPicker?: boolean;
  onOpenAiModal: () => void;
};

const ConversationComposerBar = React.memo(function ConversationComposerBar({
  draftKey,
  draftRef,
  clearDraftRef,
  appendDraftRef,
  conversationReadOnly,
  isPreview,
  conversationId,
  isAiSupportConversation = false,
  userName,
  sending,
  hasSelectedAttachment,
  canManageAiAutoReply,
  aiAutoReplyEnabled,
  windowWidth,
  stopTyping,
  typingActiveRef,
  typingStopTimerRef,
  onSend,
  onOpenAttachmentPicker,
  onPickCamera,
  onPickDocument,
  onOpenStickerPicker,
  hideStickerPicker = false,
  onOpenAiModal,
}: ConversationComposerBarProps) {
  const [draftState, setDraftState] = useState(() => ({
    key: draftKey,
    text: conversationDrafts.get(draftKey) || '',
  }));
  const draft = draftState.key === draftKey
    ? draftState.text
    : conversationDrafts.get(draftKey) || '';
  draftRef.current = draft;

  const updateDraft = useCallback((text: string) => {
    draftRef.current = text;
    if (text) conversationDrafts.set(draftKey, text);
    else conversationDrafts.delete(draftKey);
    setDraftState({ key: draftKey, text });
  }, [draftKey, draftRef]);

  useEffect(() => {
    clearDraftRef.current = (key: string) => {
      conversationDrafts.delete(key);
      if (key === draftKey) draftRef.current = '';
      setDraftState((current) => (current.key === key ? { key, text: '' } : current));
    };
    appendDraftRef.current = (suffix: string) => {
      updateDraft(`${draftRef.current}${suffix}`);
    };
    return () => {
      clearDraftRef.current = null;
      appendDraftRef.current = null;
    };
  }, [appendDraftRef, clearDraftRef, draftKey, draftRef, updateDraft]);

  const handleDraftChange = useCallback((text: string) => {
    if (conversationReadOnly) return;
    updateDraft(String(text).replace(/\r\n?/g, '\n'));
    if (isPreview || !text.trim() || conversationId.startsWith('group_')) {
      stopTyping();
      return;
    }
    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      emitTypingStart(conversationId, userName || 'Người dùng');
    }
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = setTimeout(stopTyping, 1600);
  }, [conversationId, conversationReadOnly, isPreview, stopTyping, typingActiveRef, typingStopTimerRef, updateDraft, userName]);

  const sendDisabled = sending || (!isAiSupportConversation && !draft.trim() && !hasSelectedAttachment);
  // Màn hẹp không đủ chỗ cho thêm một nút: ô còn trống thì nút ghi âm thế chỗ nút gửi (vốn đang tắt).
  const [micActive, setMicActive] = useState(false);
  const micInSendSlot = !isAiSupportConversation && !isPreview && !conversationReadOnly
    && (micActive || (!draft.trim() && !hasSelectedAttachment));
  const appendSpoken = (spoken: string) => updateDraft(`${draftRef.current.trim()} ${spoken}`.trim().slice(0, 500));
  const showVoiceNotice = (message: string) => Alert.alert('Ghi âm', message);
  // Giảng viên trên màn hẹp có thêm nút AI: khi đang có chữ thì thu bớt nút để còn đọc được tin nhắn.
  const tightComposer = canManageAiAutoReply && windowWidth < 400;
  const hideExtraTools = tightComposer && Boolean(draft.trim());

  return (
    <View style={styles.composerBar}>
      <View style={styles.composerTools}>
        <Pressable
          onPress={onOpenAttachmentPicker}
          style={styles.composerIcon}
          accessibilityRole="button"
          accessibilityLabel="Gửi ảnh"
        >
          <ImagePlus size={20} color="#64748B" />
        </Pressable>
        {!hideExtraTools ? (
          <>
            <Pressable
              onPress={onPickCamera}
              style={styles.composerIcon}
              accessibilityRole="button"
              accessibilityLabel="Chụp ảnh"
            >
              <Camera size={20} color="#64748B" />
            </Pressable>
            <Pressable
              onPress={onPickDocument}
              style={styles.composerIcon}
              accessibilityRole="button"
              accessibilityLabel="Đính kèm tệp"
            >
              <Paperclip size={20} color="#64748B" />
            </Pressable>
          </>
        ) : null}
      </View>
      <View style={styles.composerInputPill}>
        <TextInput
          value={draft}
          onChangeText={handleDraftChange}
          placeholder={tightComposer ? 'Aa' : 'Nhắn tin...'}
          placeholderTextColor="#94A3B8"
          style={styles.composerTextInput}
          multiline
          textAlignVertical="center"
          numberOfLines={5}
          maxLength={500}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={onSend}
          onBlur={stopTyping}
          accessibilityLabel="Nhập tin nhắn"
        />
        {!hideStickerPicker ? (
          <Pressable onPress={onOpenStickerPicker} style={styles.composerEmoji} accessibilityRole="button" accessibilityLabel="Mở bảng emoji, sticker và GIF">
            <Smile size={20} color="#94A3B8" />
          </Pressable>
        ) : null}
        {isAiSupportConversation && !isPreview && !conversationReadOnly ? (
          <VoiceInputButton
            key={conversationId}
            disabled={sending}
            onText={appendSpoken}
            onNotice={showVoiceNotice}
          />
        ) : null}
      </View>
      {canManageAiAutoReply ? (
        <Pressable
          onPress={onOpenAiModal}
          style={[
            styles.composerAiBtn,
            aiAutoReplyEnabled && styles.composerAiBtnActive,
            tightComposer && styles.composerAiBtnCompact,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Cài đặt AI tự động trả lời"
          accessibilityState={{ selected: aiAutoReplyEnabled }}
        >
          <Sparkles size={14} color={aiAutoReplyEnabled ? '#0F172A' : '#64748B'} />
          {!tightComposer ? (
            <Text style={[styles.composerAiBtnText, aiAutoReplyEnabled && styles.composerAiBtnTextActive]}>
              AI
            </Text>
          ) : null}
          {aiAutoReplyEnabled ? (
            <View style={styles.composerAiOnBadge}>
              <Text style={styles.composerAiOnBadgeText}>{windowWidth < 360 ? 'ON' : 'Bật'}</Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {micInSendSlot ? (
        <VoiceInputButton
          key={conversationId}
          size={38}
          disabled={sending}
          onActiveChange={setMicActive}
          onText={appendSpoken}
          onNotice={showVoiceNotice}
        />
      ) : (
      <Pressable
        onPress={onSend}
        disabled={sendDisabled}
        style={[styles.composerSendBtn, sendDisabled && styles.composerSendBtnDisabled]}
        accessibilityRole="button"
        accessibilityLabel="Gửi tin nhắn"
        accessibilityState={{ disabled: sendDisabled }}
      >
        <Send size={18} color="#FFFFFF" />
      </Pressable>
      )}
    </View>
  );
});

export function ConversationScreen() {
  const route = useRoute<NativeStackScreenProps<AppStackParamList, 'Conversation'>['route']>();
  const navigation = useNavigation<Navigation>();
  const isFocused = useIsFocused();
  const { width: windowWidth } = useWindowDimensions();
  const { user } = useAuth();
  const { isDark } = useAppTheme();
  const isDewStudent = useIsGiaSuTinHoc24hAccount();
  const isTeacher = user?.role === 'teacher';
  const isPreview = Boolean(user?.previewMode);
  const [showInfo, setShowInfo] = useState(false);
  const isGroupConversation = route.params.conversationId.startsWith('group_')
    || String(route.params.participantRole || '').toLowerCase() === 'group';
  const isAiSupportConversation = route.params.conversationId.includes('system_ai_support');
  // Hội thoại với Admin Super một chiều (server cũng chặn); chỉ SUPER_ADMIN và HIGH_ADMIN được nhắn (STAFF bị chặn 2 chiều).
  const { participantId: chatPeerId, participantAdminRole: chatPeerAdminRole } = route.params;
  const superAdminReadOnly = !isGroupConversation
    && !['SUPER_ADMIN', 'HIGH_ADMIN'].includes(String(user?.adminRole || ''))
    && (chatPeerId === 'admin' || chatPeerAdminRole === 'SUPER_ADMIN');
  const [threadReadOnly, setThreadReadOnly] = useState(Boolean(route.params.readOnly));
  const [threadReadOnlyReason, setThreadReadOnlyReason] = useState(String(route.params.readOnlyReason || ''));
  useEffect(() => {
    setThreadReadOnly(Boolean(route.params.readOnly));
    setThreadReadOnlyReason(String(route.params.readOnlyReason || ''));
  }, [route.params.conversationId, route.params.readOnly, route.params.readOnlyReason]);
  useEffect(() => {
    if (isPreview || isGroupConversation || isAiSupportConversation || !user || user.previewMode) return undefined;
    let alive = true;
    const syncThreadMeta = () => {
      void getMessageThreadPage(route.params.conversationId, user, 1)
        .then((page) => {
          if (!alive) return;
          setThreadReadOnly(Boolean(page.readOnly));
          if (page.readOnlyReason) setThreadReadOnlyReason(page.readOnlyReason);
        })
        .catch(() => { });
    };
    syncThreadMeta();
    const contactSub = DeviceEventEmitter.addListener(SOCKET_EVENTS.CONTACT_UPDATED, syncThreadMeta);
    return () => {
      alive = false;
      contactSub.remove();
    };
  }, [isAiSupportConversation, isGroupConversation, isPreview, route.params.conversationId, user]);
  const conversationReadOnly = superAdminReadOnly || threadReadOnly;
  const conversationReadOnlyReason = superAdminReadOnly
    ? 'Chỉ Admin Super được gửi tin nhắn trong cuộc trò chuyện này.'
    : (threadReadOnlyReason || 'Phân công giảng dạy đã kết thúc — chỉ có thể xem lại lịch sử tin nhắn.');
  const aiQuota = useAiQuota({ autoFetch: isAiSupportConversation && !isPreview });
  const [aiSupportStatus, setAiSupportStatus] = useState<AiSupportStatus>(
    () => resolveAiSupportStatus(route.params.supportStatus),
  );
  const [aiSupportBusy, setAiSupportBusy] = useState(false);
  // Chỉ khoá khi đang hỏi AI; đã chuyển sang nhân viên thì vẫn nhắn được dù hết lượt.
  const aiQuotaLocked = isAiSupportConversation && aiQuota.isOutOfQuota
    && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE;
  const [aiSupportError, setAiSupportError] = useState('');
  const groupId = isGroupConversation ? route.params.conversationId.slice('group_'.length) : '';
  const [groupDetails, setGroupDetails] = useState<Conversation | null>(null);
  const [groupContacts, setGroupContacts] = useState<Conversation[]>([]);
  const [groupDetailsError, setGroupDetailsError] = useState('');
  const [groupDetailsVersion, setGroupDetailsVersion] = useState(0);
  const [showAddGroupMembers, setShowAddGroupMembers] = useState(false);
  const [groupMemberSearch, setGroupMemberSearch] = useState('');
  const [selectedGroupMemberIds, setSelectedGroupMemberIds] = useState<string[]>([]);
  const [groupManagementBusy, setGroupManagementBusy] = useState(false);
  const [groupActionDialog, setGroupActionDialog] = useState<'leave' | 'delete' | null>(null);
  const [groupActionError, setGroupActionError] = useState('');
  const [showWeekSchedule, setShowWeekSchedule] = useState(false);
  const [scheduleWeekOffset, setScheduleWeekOffset] = useState(0);
  const [scheduleDate, setScheduleDate] = useState<string | null>(null);
  const [scheduleEditId, setScheduleEditId] = useState<string | null>(null);
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleCourse, setScheduleCourse] = useState('');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [teacherAttendanceModalVisible, setTeacherAttendanceModalVisible] = useState(false);
  const [teacherAttendanceGrade, setTeacherAttendanceGrade] = useState('0');
  const [teacherAttendanceNote, setTeacherAttendanceNote] = useState('');
  const [teacherAttendancePending, setTeacherAttendancePending] = useState<{ scheduleId: string; endsAt: number; grade: number; note: string } | null>(null);
  const [teacherAttendanceRemaining, setTeacherAttendanceRemaining] = useState(0);
  const [teacherAttendanceBusy, setTeacherAttendanceBusy] = useState(false);
  const [teacherAttendanceSavedScheduleId, setTeacherAttendanceSavedScheduleId] = useState('');
  const teacherAttendanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const groupDeleteRequested = useRef(false);
  const handledDeletedGroupRef = useRef<Set<string>>(new Set());
  const [isPeerBlocked, setIsPeerBlocked] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    messageId?: string;
    reportedUserId?: string;
    reportedUserRole?: string;
    label?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<ChatReportReason>('inappropriate');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const canBlockOrReportPeer = !isPreview
    && !isGroupConversation
    && !isAiSupportConversation
    && Boolean(chatPeerId)
    && chatPeerId !== 'admin'
    && chatPeerId !== 'ai_support';

  useEffect(() => {
    if (!canBlockOrReportPeer || !chatPeerId) {
      setIsPeerBlocked(false);
      return;
    }
    let alive = true;
    getBlockedChatUsers()
      .then((ids) => {
        if (alive) setIsPeerBlocked(ids.includes(String(chatPeerId)));
      })
      .catch(() => { });
    return () => { alive = false; };
  }, [canBlockOrReportPeer, chatPeerId]);

  const handleToggleBlockPeer = () => {
    if (!canBlockOrReportPeer || !chatPeerId || blockBusy) return;
    if (isPeerBlocked) {
      setBlockBusy(true);
      void unblockChatUser(chatPeerId)
        .then(() => {
          setIsPeerBlocked(false);
          Alert.alert('Đã bỏ chặn', 'Bạn có thể tiếp tục trao đổi với người dùng này.');
        })
        .catch((err: unknown) => {
          Alert.alert('Không thể bỏ chặn', err instanceof Error ? err.message : 'Vui lòng thử lại.');
        })
        .finally(() => setBlockBusy(false));
      return;
    }
    Alert.alert(
      'Chặn người dùng',
      'Sau khi chặn, hai bên sẽ không thể gửi tin nhắn 1-1 cho nhau cho đến khi bạn bỏ chặn.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Chặn',
          style: 'destructive',
          onPress: () => {
            setBlockBusy(true);
            void blockChatUser(chatPeerId, String(route.params.participantRole || ''), 'Blocked by user from mobile chat')
              .then(() => {
                setIsPeerBlocked(true);
                setShowInfo(false);
                Alert.alert('Đã chặn', 'Đã chặn liên lạc với người dùng này.');
              })
              .catch((err: unknown) => {
                Alert.alert('Không thể chặn', err instanceof Error ? err.message : 'Vui lòng thử lại.');
              })
              .finally(() => setBlockBusy(false));
          },
        },
      ],
    );
  };

  const handleSubmitChatReport = async () => {
    if (!reportTarget || reportBusy) return;
    setReportBusy(true);
    try {
      await reportChatViolation({
        conversationId: route.params.conversationId,
        messageId: reportTarget.messageId,
        reportedUserId: reportTarget.reportedUserId || chatPeerId,
        reportedUserRole: reportTarget.reportedUserRole || route.params.participantRole,
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportTarget(null);
      setReportDetails('');
      Alert.alert('Đã gửi báo cáo', 'Quản trị viên đã nhận được báo cáo nội dung vi phạm của bạn.');
    } catch (err) {
      Alert.alert('Không thể gửi báo cáo', err instanceof Error ? err.message : 'Vui lòng thử lại.');
    } finally {
      setReportBusy(false);
    }
  };
  useEffect(() => {
    const nextStatus = resolveAiSupportStatus(route.params.supportStatus);
    setAiSupportStatus(nextStatus);
    if (nextStatus === AI_SUPPORT_STATUS.CLOSED) {
      setAiFeedbackPhase('ended');
    }
  }, [route.params.supportStatus]);
  useEffect(() => {
    if (!isAiSupportConversation || isPreview) return undefined;
    const subscription = DeviceEventEmitter.addListener(
      SOCKET_EVENTS.AI_SUPPORT_STATUS,
      (payload: unknown) => {
        if (!payload || typeof payload !== 'object') return;
        const event = payload as { conversationId?: string; status?: string };
        if (event.conversationId !== route.params.conversationId || !event.status) return;
        const resolved = resolveAiSupportStatus(event.status);
        setAiSupportStatus(resolved);
        if (resolved === AI_SUPPORT_STATUS.CLOSED) {
          setAiFeedbackPhase('ended');
        } else if (resolved === AI_SUPPORT_STATUS.AI_ACTIVE) {
          setAiFeedbackPhase((prev) => (prev === 'ended' ? 'invite' : prev));
        }
      },
    );
    return () => subscription.remove();
  }, [isAiSupportConversation, isPreview, route.params.conversationId]);
  const navigateToHumanSupport = async () => {
    if (aiSupportBusy) return;
    setAiSupportBusy(true);
    setAiSupportError('');
    try {
      void escalateAiSupportConversation(route.params.conversationId).catch(() => null);

      let targetContact: Conversation | null = null;
      if (user) {
        try {
          const supportContacts = (await messageService.supportContacts(user))
            .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)));
          const contacts = supportContacts.length
            ? supportContacts
            : await messageService.conversations(user.role, user);
          targetContact = supportContacts[0]
            || contacts.find((contact) => (
              contact.category === 'support'
              || ['SUPPORT', 'SUPPORT_AGENT'].includes(String(contact.adminRole || '').toUpperCase())
              || String(contact.role || '').toLowerCase() === 'support'
            ))
            || contacts.find((contact) => contact.participantRole === 'staff' || contact.participantRole === 'admin')
            || contacts.find((contact) => contact.category === 'admin' || contact.category === 'recruitment')
            || null;
        } catch {
          targetContact = null;
        }
      }

      if (targetContact) {
        navigation.replace('Conversation', {
          conversationId: targetContact.id,
          conversationName: targetContact.name || 'Nhân viên Support Tin Học',
          participantId: targetContact.participantId,
          participantRole: targetContact.participantRole || 'staff',
          participantAdminRole: targetContact.adminRole,
          participantOnline: Boolean(targetContact.online),
          ...(targetContact.avatarUri ? { participantAvatarUri: targetContact.avatarUri } : {}),
        });
      } else {
        Alert.alert(
          'Chưa có nhân viên trực tuyến',
          'Yêu cầu của bạn đã được chuyển sang hàng đợi hỗ trợ. Nhân viên sẽ phản hồi tại đây.',
        );
      }
    } catch (err: any) {
      Alert.alert('Không thể chuyển tiếp', err?.message || 'Lỗi kết nối. Vui lòng thử lại sau.');
    } finally {
      setAiSupportBusy(false);
    }
  };

  const changeAiSupportStatus = async () => {
    if (!isAiSupportConversation || aiSupportBusy) return;
    if (aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE) {
      await navigateToHumanSupport();
      return;
    }
    setAiSupportBusy(true);
    setAiSupportError('');
    try {
      const status = aiSupportStatus === AI_SUPPORT_STATUS.SUPPORT_RESOLVED
        || aiSupportStatus === AI_SUPPORT_STATUS.CLOSED
        ? await resetAiSupportConversation(route.params.conversationId)
        : await escalateAiSupportConversation(route.params.conversationId);
      setAiSupportStatus(resolveAiSupportStatus(status));
      resource.reload();
    } catch (error) {
      setAiSupportError(error instanceof Error ? error.message : 'Không thể cập nhật yêu cầu hỗ trợ.');
    } finally {
      setAiSupportBusy(false);
    }
  };
  const threadLoader = useCallback(
    () => messageService.thread(route.params.conversationId, user?.role === 'teacher' ? 'teacher' : 'student', user),
    [route.params.conversationId, user?.role, user],
  );
  const resource = useMockResource(threadLoader);
  useEffect(() => {
    if (!isGroupConversation || !user || isPreview) {
      setGroupDetails(null);
      setGroupContacts([]);
      setGroupDetailsError('');
      return undefined;
    }
    let active = true;
    setGroupDetailsError('');
    Promise.all([
      messageService.conversations(user.role, user),
      user.role !== 'student'
        ? messageService.getGiaSuTinHoc24hClassGroupOptions(user).catch(() => ({ classes: [], students: [], teachers: [] }))
        : Promise.resolve({ classes: [], students: [], teachers: [] }),
    ])
      .then(([conversations, dewOpts]) => {
        if (!active) return;
        const group = conversations.find((conversation) => conversation.id === route.params.conversationId);
        if (!group) {
          setGroupDetails(null);
          setGroupDetailsError('Không thể tải thông tin nhóm. Bạn có thể đã rời nhóm hoặc nhóm đã bị xóa.');
          return;
        }
        setGroupDetails(group);
        const merged = new Map<string, Conversation>();
        conversations
          .filter((conversation) => conversation.category !== 'group')
          .forEach((c) => {
            const pid = String(c.participantId || c.id);
            merged.set(pid, c);
          });
        (dewOpts.students || []).forEach((st) => {
          const sid = String(st.id);
          if (!sid || sid === String(user.id)) return;
          if (!merged.has(sid)) {
            merged.set(sid, {
              id: `dew_student_${sid}`,
              name: st.name || 'Học viên GiaSuTinHoc24h',
              role: 'Học viên GiaSuTinHoc24h',
              accountType: 'dewskill',
              dewClassIds: st.classIds || [],
              category: 'student',
              participantId: sid,
              participantRole: 'student',
              phone: st.phone || '',
              avatarUri: st.avatar || '',
              lastMessage: '',
              time: '',
              unread: 0,
              color: '#334155',
            });
          }
        });
        setGroupContacts(Array.from(merged.values()));
      })
      .catch((error: unknown) => {
        if (!active) return;
        setGroupDetailsError(error instanceof Error ? error.message : 'Không thể tải thông tin nhóm.');
      });
    return () => {
      active = false;
    };
  }, [groupDetailsVersion, isGroupConversation, isPreview, route.params.conversationId, user]);
  const isFreePortal = Boolean(user && user.role === 'student' && isFreePortalMenu(user));
  const scheduleLoader = useCallback(
    () => (user?.role === 'teacher' || (user?.role === 'student' && !isFreePortal))
      ? scheduleService.list(user.role)
      : Promise.resolve([]),
    [user?.role, isFreePortal],
  );
  const scheduleResource = useMockResource(scheduleLoader);
  const pendingAttendanceLoader = useCallback(
    () => (user?.role === 'student' && !isFreePortal) ? scheduleService.pendingAttendanceConfirm(user) : Promise.resolve([]),
    [user, isFreePortal],
  );
  const pendingAttendanceResource = useMockResource(pendingAttendanceLoader);
  const [scheduleNow, setScheduleNow] = useState(() => new Date());
  const [attendancePromptSchedule, setAttendancePromptSchedule] = useState<ScheduleItem | null>(null);
  const [attendancePromptBusy, setAttendancePromptBusy] = useState(false);
  const [handledAttendancePromptIds, setHandledAttendancePromptIds] = useState<string[]>([]);
  useEffect(() => {
    if (!isFocused) return undefined;
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') setScheduleNow(new Date());
    }, 30000);
    return () => clearInterval(interval);
  }, [isFocused]);
  useEffect(() => {
    if (isFreePortal || !isFocused) return undefined;
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') scheduleResource.silentReload();
    }, 30000);
    return () => clearInterval(interval);
  }, [isFocused, scheduleResource.silentReload, isFreePortal]);
  useEffect(() => {
    const scheduleEvents = [
      SOCKET_EVENTS.SCHEDULE_NEW,
      SOCKET_EVENTS.SCHEDULE_UPDATED,
      SOCKET_EVENTS.SCHEDULE_CANCELLED,
    ];
    const idOf = (value: unknown) => {
      if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        return String(record._id || record.id || '');
      }
      return String(value || '');
    };
    const subscriptions = scheduleEvents.map((eventName) => DeviceEventEmitter.addListener(eventName, (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const event = payload as Record<string, unknown>;
      const schedule = event.schedule && typeof event.schedule === 'object'
        ? event.schedule as Record<string, unknown>
        : event;
      const peerId = user?.role === 'teacher'
        ? idOf(schedule.studentId || event.studentId)
        : idOf(schedule.teacherId || event.teacherId);
      if (peerId && peerId !== String(route.params.participantId || '')) return;
      scheduleResource.silentReload();
    }));
    const refreshSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.DATA_REFRESH, (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const type = String((payload as Record<string, unknown>).type || '').toLowerCase();
      if (type === 'schedule' || type === 'schedules') scheduleResource.silentReload();
    });
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      refreshSubscription.remove();
    };
  }, [route.params.participantId, scheduleResource.silentReload, user?.role]);
  useEffect(() => {
    if (isFreePortal || !isFocused) return undefined;
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') pendingAttendanceResource.silentReload();
    }, 30000);
    return () => clearInterval(interval);
  }, [isFocused, pendingAttendanceResource.silentReload, isFreePortal]);
  useEffect(() => {
    if (!user) return undefined;
    const eventNames = [
      SOCKET_EVENTS.ATTENDANCE_AWAITING_CONFIRM,
      SOCKET_EVENTS.ATTENDANCE_DISPUTED,
      SOCKET_EVENTS.ATTENDANCE_CONFIRMED,
      SOCKET_EVENTS.ATTENDANCE_REJECTED,
      SOCKET_EVENTS.ATTENDANCE_ADMIN_MAKEUP_COMPLETED,
    ];
    const subscriptions = eventNames.map((eventName) => DeviceEventEmitter.addListener(eventName, (payload: {
      scheduleId?: string;
      studentId?: string;
      teacherId?: string;
      studentConfirmStatus?: string;
      kind?: string;
      course?: string;
    }) => {
      if (payload?.studentId && user.role === 'student' && String(payload.studentId) !== user.id) return;
      if (payload?.teacherId && user.role === 'teacher' && String(payload.teacherId) !== user.id) return;
      scheduleResource.silentReload();
      pendingAttendanceResource.silentReload();
      if (eventName === SOCKET_EVENTS.ATTENDANCE_AWAITING_CONFIRM) return;

      const currentParticipantId = String(route.params.participantId || '');
      const belongsToConversation = user.role === 'teacher'
        ? Boolean(payload.studentId && String(payload.studentId) === currentParticipantId)
        : Boolean(payload.teacherId && String(payload.teacherId) === currentParticipantId);
      if (!belongsToConversation) return;

      if (eventName === SOCKET_EVENTS.ATTENDANCE_DISPUTED && user.role === 'teacher') {
        Alert.alert('Học viên không đồng ý', 'Buổi học đang chờ Admin xử lý và chưa được tính.');
      } else if (eventName === SOCKET_EVENTS.ATTENDANCE_CONFIRMED) {
        if (user.role === 'teacher') {
          Alert.alert('Đã xác nhận điểm danh', 'Học viên đã đồng ý; buổi học được tính vào tiến độ.');
        } else if (payload.studentConfirmStatus === 'admin_approved') {
          Alert.alert('Admin đã chấp thuận', 'Buổi học đã được ghi nhận vào tiến độ.');
        }
      } else if (eventName === SOCKET_EVENTS.ATTENDANCE_REJECTED) {
        Alert.alert(
          'Buổi học không được tính',
          payload.kind === 'admin_makeup_rejected'
            ? 'Admin không tính buổi điểm danh bù. Buổi này không cộng tiến độ hoặc lương.'
            : 'Admin không chấp thuận tranh chấp. Buổi này không cộng tiến độ hoặc lương.',
        );
      } else if (eventName === SOCKET_EVENTS.ATTENDANCE_ADMIN_MAKEUP_COMPLETED) {
        Alert.alert('Admin đã điểm danh bù', 'Buổi học đã được ghi nhận vào tiến độ.');
      }
    }));
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [pendingAttendanceResource.reload, route.params.participantId, scheduleResource.reload, user]);
  const teacherCardLoader = useCallback(async () => {
    const teacherId = route.params.participantId;
    if (!showInfo || route.params.participantRole !== 'teacher' || !teacherId || isPreview) return null;
    return getTeacherPublicCard(teacherId);
  }, [showInfo, route.params.participantId, route.params.participantRole, isPreview]);
  const teacherCard = useMockResource(teacherCardLoader);
  const studentCardLoader = useCallback(async () => {
    const studentId = route.params.participantId;
    const role = String(user?.role || '').toLowerCase();
    const adminRole = String(user?.adminRole || '').toUpperCase();
    const canViewStudentCard = role === 'teacher'
      || role === 'staff'
      || role === 'admin'
      || adminRole === 'SUPPORT'
      || adminRole === 'SUPPORT_AGENT';
    if (!canViewStudentCard || route.params.participantRole !== 'student' || !studentId || isPreview) return null;
    return getStudentChatCard(studentId, role === 'teacher' ? user?.id : undefined);
  }, [user?.id, user?.role, route.params.participantId, route.params.participantRole, isPreview]);
  const studentCard = useMockResource(studentCardLoader);
  const ownStudentProfileLoader = useCallback(
    () => user?.role === 'student' && !isPreview ? getStudentDetail(user) : Promise.resolve(null),
    [isPreview, user],
  );
  const ownStudentProfile = useMockResource(ownStudentProfileLoader);
  useEffect(() => {
    if (!user) return undefined;
    const eventNames = [
      SOCKET_EVENTS.ATTENDANCE_CONFIRMED,
      SOCKET_EVENTS.ATTENDANCE_REJECTED,
      SOCKET_EVENTS.ATTENDANCE_ADMIN_MAKEUP_COMPLETED,
    ];
    const subscriptions = eventNames.map((eventName) => DeviceEventEmitter.addListener(eventName, (payload: {
      studentId?: string;
      teacherId?: string;
    }) => {
      if (user.role === 'student' && String(payload?.studentId || '') === user.id) {
        ownStudentProfile.reload();
      }
      if (user.role === 'teacher'
        && String(payload?.teacherId || '') === user.id
        && String(payload?.studentId || '') === String(route.params.participantId || '')) {
        studentCard.reload();
      }
    }));
    const refreshSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.DATA_REFRESH, (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const type = String((payload as Record<string, unknown>).type || '').toLowerCase();
      if (type === 'student' || type === 'students') {
        if (user.role === 'student') ownStudentProfile.reload();
        if (user.role === 'teacher') studentCard.reload();
      }
    });
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      refreshSubscription.remove();
    };
  }, [ownStudentProfile.reload, route.params.participantId, studentCard.reload, user]);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState('');
  const threadScrollOffsetRef = useRef(0);
  const threadContentHeightRef = useRef(0);
  const prependPendingRef = useRef(false);
  useEffect(() => {
    setOlderMessages([]);
    setOlderHasMore(null);
    setOlderError('');
    prependPendingRef.current = false;
  }, [route.params.conversationId]);
  const [callHistory, setCallHistory] = useState<CallHistoryEntry[]>([]);
  const [presenceOnlineUsers, setPresenceOnlineUsers] = useState<unknown[]>(getOnlineUsersSnapshot);
  const [presenceLastSeen, setPresenceLastSeen] = useState<Record<string, string>>(getLastSeenUsersSnapshot);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingActiveRef = useRef(false);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peerTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const subscriptions = [
      DeviceEventEmitter.addListener(SOCKET_EVENTS.ONLINE_USERS, (users: unknown) => {
        setPresenceOnlineUsers(Array.isArray(users) ? users : []);
      }),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.LAST_SEEN_USERS, (lastSeen: unknown) => {
        if (lastSeen && typeof lastSeen === 'object' && !Array.isArray(lastSeen)) {
          setPresenceLastSeen(lastSeen as Record<string, string>);
        }
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  useEffect(() => {
    if (isPreview || !isFocused) return undefined;
    const interval = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      threadLoader().then((latest) => {
        if (latest && Array.isArray(latest)) {
          setMessages(latest);
        }
      }).catch((error: unknown) => {
        console.warn('Không thể đồng bộ dự phòng cuộc trò chuyện:', error);
      });
    }, 20000);
    return () => clearInterval(interval);
  }, [isFocused, isPreview, threadLoader]);

  const draftKey = `${user?.id || 'anonymous'}:${route.params.conversationId}`;
  const draftRef = useRef(conversationDrafts.get(draftKey) || '');
  const clearComposerDraftRef = useRef<((key: string) => void) | null>(null);
  const appendComposerDraftRef = useRef<((suffix: string) => void) | null>(null);
  const clearDraft = useCallback((key: string) => {
    conversationDrafts.delete(key);
    if (key === draftKey) draftRef.current = '';
    clearComposerDraftRef.current?.(key);
  }, [draftKey]);
  const stopTyping = useCallback(() => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (!typingActiveRef.current) return;
    typingActiveRef.current = false;
    emitTypingStop(route.params.conversationId);
  }, [route.params.conversationId]);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [picker, setPicker] = useState<PickerTab | null>(null);
  const [stickerCategory, setStickerCategory] = useState('all');
  const [stickerSearch, setStickerSearch] = useState('');
  const [recentStickerIds, setRecentStickerIds] = useState<string[]>([]);
  const [selectedAttachment, setSelectedAttachment] = useState<{
    name: string;
    type: 'image' | 'file';
    uri?: string;
    mimeType?: string;
    size?: number;
    file?: Blob;
  } | null>(null);
  useEffect(() => {
    if (!conversationReadOnly) return;
    setReplyingTo(null);
    setSelectedAttachment(null);
    setPicker(null);
  }, [conversationReadOnly]);
  const [sending, setSending] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<ChatMessage[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchRequestRef = useRef(0);
  const [reactionPopupMsgId, setReactionPopupMsgId] = useState<string | null>(null);
  const [optionsMenuMsgId, setOptionsMenuMsgId] = useState<string | null>(null);
  useEffect(() => {
    if (!optionsMenuMsgId || Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('#chat-options-menu')) return;
      setOptionsMenuMsgId(null);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer, true);
  }, [optionsMenuMsgId]);
  const reactionHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const EMOJI_REACTIONS = ['❤️', '😂', '😲', '😭', '😡'];
  const ALL_REACTIONS = ['👍', ...EMOJI_REACTIONS];
  const [hoverMsgId, setHoverMsgId] = useState<string | null>(null);
  const bubbleWidthsRef = useRef<Record<string, number>>({});
  const threadRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const thread = useMemo(() => {
    const callMessages: ChatMessage[] = callHistory.map((call) => {
      const callDate = new Date(call.startedAt);
      const time = Number.isNaN(callDate.getTime())
        ? ''
        : callDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const statusText = formatCallStatusText(call);
      return {
        id: `call-${call.callId}`,
        text: statusText,
        time,
        timestampMs: callDate.getTime(),
        mine: call.direction === 'outgoing',
        callEvent: {
          direction: call.direction,
          status: call.status,
          durationSeconds: call.durationSeconds,
          participantName: call.participantName,
        },
      };
    });
    const latest = messages || resource.data || [];
    const latestIds = new Set(latest.map((message) => message.id));
    const older = olderMessages.filter((message) => !latestIds.has(message.id));
    return [...older, ...latest, ...callMessages]
      .sort((left, right) => (left.timestampMs || 0) - (right.timestampMs || 0));
  }, [callHistory, messages, olderMessages, resource.data]);
  const [aiWaitNow, setAiWaitNow] = useState(() => Date.now());
  const aiAwaitingReply = useMemo(() => {
    if (!isAiSupportConversation || isPreview || aiSupportStatus !== AI_SUPPORT_STATUS.AI_ACTIVE) return false;
    for (let index = thread.length - 1; index >= 0; index -= 1) {
      const message = thread[index];
      if (message.messageType === 'system' || message.recalled || message.callEvent) continue;
      if (!message.mine) return false;
      const msgTime = message.timestampMs || aiWaitNow;
      return aiWaitNow - msgTime < AI_REPLY_WAIT_MS;
    }
    return false;
  }, [aiSupportStatus, aiWaitNow, isAiSupportConversation, isPreview, thread]);
  useEffect(() => {
    setAiWaitNow(Date.now());
    if (!aiAwaitingReply) return undefined;
    const timer = setInterval(() => setAiWaitNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [aiAwaitingReply, thread.length]);
  useEffect(() => {
    if (isAiSupportConversation && (sending || aiAwaitingReply)) {
      threadRef.current?.scrollToEnd({ animated: true });
    }
  }, [isAiSupportConversation, sending, aiAwaitingReply]);
  const latestServerMessages = messages || resource.data || [];
  const canLoadOlder = !isPreview
    && !isSearching
    && (olderHasMore ?? latestServerMessages.length >= MESSAGE_PAGE_SIZE);
  const loadOlderMessages = async () => {
    if (loadingOlder || !user) return;
    const oldest = [...olderMessages, ...latestServerMessages].find((message) => /^[a-f0-9]{24}$/i.test(message.id));
    if (!oldest) {
      setOlderHasMore(false);
      return;
    }
    setLoadingOlder(true);
    setOlderError('');
    try {
      const page = await messageService.olderThread(route.params.conversationId, oldest.id, user);
      prependPendingRef.current = page.messages.length > 0;
      setOlderMessages((current) => [...page.messages, ...current]);
      setOlderHasMore(page.hasMore);
    } catch (error) {
      setOlderError(error instanceof Error ? error.message : 'Không tải được tin nhắn cũ hơn.');
    } finally {
      setLoadingOlder(false);
    }
  };
  const lastAiWelcomeIndex = useMemo(
    () => thread.reduce((lastIndex, message, index) => (
      isAiSupportConversation
        && !message.mine
        && message.senderId === 'ai_support'
        && isAiSupportWelcome(message.text)
        ? index
        : lastIndex
    ), -1),
    [isAiSupportConversation, thread],
  );
  const showAiWelcomeChips = Boolean(
    isAiSupportConversation
    && !isPreview
    && !isSearching
    && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE
    && lastAiWelcomeIndex >= 0
    && !thread.slice(lastAiWelcomeIndex + 1).some((message) => (
      message.mine && message.messageType !== 'system' && !message.recalled
    )),
  );
  const aiWelcomeChips = user?.role === 'teacher'
    ? AI_SUPPORT_WELCOME_CHIPS.teacher
    : AI_SUPPORT_WELCOME_CHIPS.student;

  const [aiFeedbackPhase, setAiFeedbackPhase] = useState<'agree' | 'disagree_reason' | 're_explain' | 'disagree2' | 'final_choice' | 'more' | 'invite' | 'ended' | 'idle'>('agree');

  const latestAiReplyId = useMemo(() => {
    if (!isAiSupportConversation) return '';
    return lastMeaningfulAiReplyId(thread, user?.id);
  }, [isAiSupportConversation, thread, user?.id]);

  const canShowEscalate = Boolean(
    isAiSupportConversation
    && !isPreview
    && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE
    && canOfferHumanEscalation(thread, user?.id)
  );

  const lastAiReplyIdRef = useRef('');
  useEffect(() => {
    if (!latestAiReplyId) return;
    if (aiSupportStatus === AI_SUPPORT_STATUS.CLOSED) {
      lastAiReplyIdRef.current = latestAiReplyId;
      return;
    }
    if (lastAiReplyIdRef.current === latestAiReplyId) return;
    lastAiReplyIdRef.current = latestAiReplyId;
    setAiFeedbackPhase((prev) => (prev === 're_explain' ? 'disagree2' : 'agree'));
  }, [latestAiReplyId, aiSupportStatus]);
  const conversationName = isAiSupportConversation
    ? 'Trợ lý AI'
    : route.params.conversationName || 'Cuộc trò chuyện';
  const resolvedConversationName = route.params.participantRole === 'student'
    ? (studentCard.data?.name || conversationName)
    : conversationName;
  const canManageAiAutoReply = Boolean(
    !isPreview
    && !isGroupConversation
    && !isAiSupportConversation
    && user
    && user.role !== 'student'
    && (
      String(route.params.participantRole || '').toLowerCase() === 'student'
      || String(route.params.conversationId || '').includes('student_')
    ),
  );
  const [aiAutoReplyState, setAiAutoReplyState] = useState<AiAutoReplyState | null>(null);
  const [aiAutoReplyModalOpen, setAiAutoReplyModalOpen] = useState(false);
  const [aiAutoReplySaving, setAiAutoReplySaving] = useState(false);
  const [aiCountdownTick, setAiCountdownTick] = useState(0);

  useEffect(() => {
    if (!canManageAiAutoReply || !isFocused) return;
    let active = true;
    void getConversationAiAutoReplyState(route.params.conversationId)
      .then((state) => {
        if (active && state) setAiAutoReplyState(state);
      })
      .catch(() => { /* ignore transient fetch failure */ });
    return () => { active = false; };
  }, [canManageAiAutoReply, isFocused, route.params.conversationId]);

  useEffect(() => {
    if (!isFocused || !canManageAiAutoReply || aiAutoReplyState?.status !== 'pending' || !aiAutoReplyState?.dueAt) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') setAiCountdownTick((tick) => tick + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isFocused, canManageAiAutoReply, aiAutoReplyState?.status, aiAutoReplyState?.dueAt]);

  const aiAutoReplyStatusNotice = useMemo(() => {
    void aiCountdownTick;
    if (!canManageAiAutoReply || !aiAutoReplyState) return null;
    const st = aiAutoReplyState.status;
    if (st === 'pending' && aiAutoReplyState.dueAt) {
      const diffMs = new Date(aiAutoReplyState.dueAt).getTime() - Date.now();
      if (diffMs <= 0) {
        return { text: 'AI đang chờ · Chuẩn bị phản hồi...', tone: 'emerald' as const };
      }
      const totalSec = Math.ceil(diffMs / 1000);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const ss = String(totalSec % 60).padStart(2, '0');
      return { text: `AI đang chờ · AI sẽ trả lời sau ${mm}:${ss}`, tone: 'emerald' as const };
    }
    if (st === 'processing') {
      return { text: 'GiaSuTinHoc24h AI đang soạn phản hồi...', tone: 'emerald' as const };
    }
    if (st === 'cancelled_human') {
      return { text: aiAutoReplyState.statusLabel || 'Đã hủy vì giảng viên trả lời', tone: 'slate' as const };
    }
    if (st === 'sent') {
      return { text: 'AI đã tự động trả lời', tone: 'emerald' as const };
    }
    if (st === 'needs_human') {
      return { text: 'AI không thể trả lời, cần giảng viên hỗ trợ', tone: 'amber' as const };
    }
    return null;
  }, [canManageAiAutoReply, aiAutoReplyState, aiCountdownTick]);

  const handleUpdateMobileAiAutoReply = async (patch: { enabled?: boolean; delayMinutes?: number }) => {
    if (!canManageAiAutoReply || aiAutoReplySaving) return;
    setAiAutoReplySaving(true);
    try {
      const updated = await updateConversationAiAutoReplyConfig(route.params.conversationId, patch);
      if (updated) setAiAutoReplyState(updated);
    } catch (error) {
      Alert.alert('Không cập nhật được', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setAiAutoReplySaving(false);
    }
  };
  const canShowMeetButton = Boolean(
    user
    && user.role !== route.params.participantRole
    && (route.params.participantRole === 'student' || route.params.participantRole === 'teacher'),
  );
  const meetingSchedule = useMemo(() => {
    if (
      !user
      || !route.params.participantId
      || route.params.participantRole === user.role
      || !['student', 'teacher'].includes(route.params.participantRole || '')
    ) return null;
    const participantId = String(route.params.participantId);
    const scheduleList = scheduleResource.data || [];
    const resolveEnrollmentLink = (courseName?: string) => {
      const normalizedCourse = String(courseName || '').trim().toLowerCase();
      if (user.role === 'teacher') {
        const list = (studentCard.data?.enrollments || []).filter(
          (e) => !['cancelled', 'refunded'].includes(String(e.status || '').toLowerCase()),
        );
        const matched = (normalizedCourse && list.find((e) => (
          (!e.teacherId || e.teacherId === user.id)
          && String(e.courseName || '').trim().toLowerCase() === normalizedCourse
        )))
          || (!normalizedCourse && list.find((e) => e.teacherId === user.id))
          || null;
        return normalizeMeetingUrl(matched?.linkHoc || '');
      }
      const rawEnrollments = Array.isArray(ownStudentProfile.data?.enrollments)
        ? ownStudentProfile.data.enrollments
        : [];
      const nonCancelledRaw = rawEnrollments.filter((entry) => (
        entry
        && typeof entry === 'object'
        && !['cancelled', 'refunded'].includes(String((entry as Record<string, unknown>).status || '').toLowerCase())
      ));
      const extractEntryTeacherId = (entry: Record<string, unknown>) => (
        entry.teacherId && typeof entry.teacherId === 'object'
          ? String((entry.teacherId as Record<string, unknown>)._id || (entry.teacherId as Record<string, unknown>).id || '')
          : String(entry.teacherId || '')
      );
      const matchedRaw = (normalizedCourse && nonCancelledRaw.find((entry) => (
        extractEntryTeacherId(entry) === participantId
        && String(entry.courseName || entry.course || '').trim().toLowerCase() === normalizedCourse
      )))
        || (normalizedCourse && nonCancelledRaw.find((entry) => (
          String(entry.courseName || entry.course || '').trim().toLowerCase() === normalizedCourse
        )))
        || (!normalizedCourse && nonCancelledRaw.find((entry) => extractEntryTeacherId(entry) === participantId))
        || null;
      const directLink = typeof matchedRaw?.linkHoc === 'string' ? matchedRaw.linkHoc.trim() : '';
      if (directLink) return normalizeMeetingUrl(directLink);
      const allowRootFallback = rawEnrollments.length === 0
        ? (!ownStudentProfile.data?.teacherId || String(ownStudentProfile.data.teacherId) === participantId)
        : Boolean(matchedRaw && (Boolean(matchedRaw.isPrimary) || rawEnrollments.length === 1));
      if (!allowRootFallback) return '';
      return normalizeMeetingUrl(
        ownStudentProfile.data?.joinClassUrl
        || ownStudentProfile.data?.linkHoc
        || ownStudentProfile.data?.online_meeting_url
        || '',
      );
    };
    return scheduleList
      .filter((schedule) => user.role === 'teacher'
        ? schedule.studentId === participantId
        : schedule.teacherId === participantId)
      .map((schedule) => getScheduleMeetState(
        schedule,
        scheduleNow,
        resolveEnrollmentLink(schedule.courseName || schedule.subject)
        || (user.role === 'teacher' && !(studentCard.data?.enrollments?.length) ? normalizeMeetingUrl(studentCard.data?.meetingUrl) : ''),
      ))
      .filter((schedule): schedule is NonNullable<typeof schedule> => Boolean(schedule))
      .sort((left, right) => (
        Number(right.isLive) - Number(left.isLive)
        || Number(Boolean(right.meetingUrl)) - Number(Boolean(left.meetingUrl))
        || left.startAt - right.startAt
      ))[0] || null;
  }, [
    route.params.participantId,
    route.params.participantRole,
    scheduleNow,
    scheduleResource.data,
    studentCard.data?.enrollments,
    studentCard.data?.meetingUrl,
    ownStudentProfile.data,
    user,
  ]);
  const canScheduleStudent = Boolean(
    isTeacher
    && route.params.participantRole === 'student'
    && route.params.participantId
    && !isPreview,
  );
  const weeklyScheduleDays = getWeekDays(scheduleWeekOffset);
  const activeScheduleEnrollments = (studentCard.data?.enrollments || [])
    .filter((enrollment) => enrollment.status === 'Đang học');
  const scheduleCourses = activeScheduleEnrollments.length
    ? activeScheduleEnrollments.map((enrollment) => enrollment.courseName)
    : studentCard.data?.course && studentCard.data.course !== 'Chưa cập nhật'
      ? [studentCard.data.course]
      : [];
  const selectedScheduleEnrollment = activeScheduleEnrollments.find(
    (enrollment) => enrollment.courseName === scheduleCourse,
  );
  const studentWeeklySchedules = (scheduleResource.data || []).filter(
    (schedule) => schedule.studentId === String(route.params.participantId || ''),
  );
  const todayScheduleKey = scheduleDateKey(new Date());
  const selectedCourseSchedules = studentWeeklySchedules.filter((schedule) => (
    schedule.status !== 'cancelled'
    && normalizeCourseName(schedule.courseName || schedule.subject) === normalizeCourseName(scheduleCourse)
  ));
  const selectedCourseCompletedOnCalendar = selectedCourseSchedules.filter(
    (schedule) => schedule.status === 'completed',
  ).length;
  const selectedCoursePriorCredit = Math.max(
    0,
    (selectedScheduleEnrollment?.completedSessions || 0) - selectedCourseCompletedOnCalendar,
  );
  const selectedCourseRemaining = selectedScheduleEnrollment?.totalSessions
    ? Math.max(0, selectedScheduleEnrollment.totalSessions - selectedCourseSchedules.length - selectedCoursePriorCredit)
    : null;
  const currentMinute = getVietnamMinute();
  const getSlotConflict = (startTime: string) => {
    if (!scheduleDate || !user?.id) return '';
    const start = timeToMinutes(startTime);
    if (start == null) return 'Khung giờ không hợp lệ.';
    const end = start + 90;
    if (scheduleDate === todayScheduleKey && end <= currentMinute) return 'Ca học đã kết thúc, không thể xếp vào giờ này.';
    for (const schedule of scheduleResource.data || []) {
      if (schedule.id === scheduleEditId || schedule.date !== scheduleDate || schedule.status === 'cancelled') continue;
      if (schedule.studentId === String(route.params.participantId || '')) {
        return 'Học viên đã có lịch khác trong ngày này.';
      }
      if (schedule.teacherId !== user.id) continue;
      const otherStart = timeToMinutes(schedule.startTime);
      if (otherStart == null) continue;
      const otherEnd = timeToMinutes(schedule.endTime) ?? otherStart + 90;
      if (start < otherEnd && otherStart < end) return 'Khung giờ trùng với lịch dạy khác.';
    }
    return '';
  };
  const openWeeklySchedule = () => {
    if (!canScheduleStudent || !studentCard.data) return;
    const firstCourse = activeScheduleEnrollments[0]?.courseName || studentCard.data.course;
    setScheduleWeekOffset(0);
    setScheduleDate(null);
    setScheduleEditId(null);
    setScheduleTime('');
    setScheduleCourse(firstCourse);
    setShowInfo(false);
    setShowWeekSchedule(true);
    if (scheduleResource.error) scheduleResource.reload();
  };
  const selectScheduleDay = (date: string, schedule?: ScheduleItem) => {
    setScheduleDate(date);
    setScheduleEditId(schedule?.id || null);
    setScheduleTime(schedule?.startTime || '');
    if (schedule?.courseName) setScheduleCourse(schedule.courseName);
  };
  const saveWeeklySchedule = async () => {
    if (!user || !route.params.participantId || !scheduleDate || !scheduleTime || !scheduleCourse) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn khóa học, ngày và khung giờ.');
      return;
    }
    if (scheduleDate < todayScheduleKey) {
      Alert.alert('Không thể xếp lịch', 'Không thể tạo hoặc đổi lịch cho ngày đã qua.');
      return;
    }
    const conflict = getSlotConflict(scheduleTime);
    if (conflict) {
      Alert.alert('Khung giờ không khả dụng', conflict);
      return;
    }
    if (!scheduleEditId && selectedCourseRemaining != null) {
      if (selectedCourseRemaining <= 0) {
        Alert.alert('Đã đủ số buổi', 'Khóa học này không còn buổi để xếp lịch.');
        return;
      }
    }
    setScheduleBusy(true);
    try {
      const endTime = getScheduleEndTime(scheduleTime);
      if (scheduleEditId) {
        await scheduleService.update(scheduleEditId, { date: scheduleDate, startTime: scheduleTime, endTime }, user);
      } else {
        await scheduleService.create({
          teacherId: user.id,
          studentId: route.params.participantId,
          date: scheduleDate,
          startTime: scheduleTime,
          endTime,
          course: scheduleCourse,
          ...(selectedScheduleEnrollment?.id ? { enrollmentId: selectedScheduleEnrollment.id } : {}),
        }, user);
      }
      scheduleResource.reload();
      setScheduleDate(null);
      setScheduleEditId(null);
      setScheduleTime('');
      Alert.alert('Đã lưu lịch', scheduleEditId ? 'Lịch học đã được cập nhật.' : 'Lịch học mới đã được tạo.');
    } catch (error) {
      Alert.alert('Không thể lưu lịch', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setScheduleBusy(false);
    }
  };
  const confirmCancelWeeklySchedule = (schedule: ScheduleItem) => {
    Alert.alert('Hủy buổi học', 'Bạn có chắc muốn hủy lịch này không?', [
      { text: 'Giữ lịch', style: 'cancel' },
      {
        text: 'Hủy lịch',
        style: 'destructive',
        onPress: () => {
          setScheduleBusy(true);
          scheduleService.cancel(schedule.id, 'Giảng viên hủy lịch', user)
            .then(() => {
              scheduleResource.reload();
              if (scheduleEditId === schedule.id) {
                setScheduleDate(null);
                setScheduleEditId(null);
                setScheduleTime('');
              }
            })
            .catch((error: unknown) => {
              Alert.alert('Không thể hủy lịch', error instanceof Error ? error.message : 'Vui lòng thử lại.');
            })
            .finally(() => setScheduleBusy(false));
        },
      },
    ]);
  };
  const pendingAttendanceSchedule = useMemo(() => {
    if (user?.role !== 'student' || route.params.participantRole !== 'teacher' || !route.params.participantId) return null;
    return (pendingAttendanceResource.data || [])
      .filter((schedule) => (
        schedule.teacherId === String(route.params.participantId)
        && schedule.attendanceConfirmPending
        && !handledAttendancePromptIds.includes(schedule.id)
      ))
      .sort((left, right) => (
        (getAttendanceConfirmUnlockAt(left) || 0) - (getAttendanceConfirmUnlockAt(right) || 0)
      ))[0] || null;
  }, [
    route.params.participantId,
    route.params.participantRole,
    pendingAttendanceResource.data,
    handledAttendancePromptIds,
    user?.role,
  ]);
  useEffect(() => {
    if (!pendingAttendanceSchedule || attendancePromptBusy) return;
    if (attendancePromptSchedule?.id === pendingAttendanceSchedule.id) return;
    setAttendancePromptSchedule(pendingAttendanceSchedule);
  }, [attendancePromptBusy, attendancePromptSchedule?.id, pendingAttendanceSchedule]);
  const teacherAttendanceSchedule = useMemo(() => {
    if (user?.role !== 'teacher' || route.params.participantRole !== 'student' || !route.params.participantId) return null;
    return (scheduleResource.data || [])
      .filter((schedule) => (
        schedule.studentId === String(route.params.participantId)
        && schedule.teacherId === String(user.id)
        && getVietnamDateKey(schedule.date) === getVietnamDateKey(scheduleNow)
        && !['cancelled', 'no_show'].includes(schedule.status)
        && (
          canTeacherMarkAttendance(schedule, scheduleNow)
          || isTeacherAttendanceMarked(schedule)
          || isTeacherAttendanceAwaitingConfirm(schedule)
          || isTeacherAttendanceUnderReview(schedule)
        )
      ))
      .sort((left, right) => {
        const attendanceRank = (schedule: ScheduleItem) => (
          isTeacherAttendanceAwaitingConfirm(schedule) || isTeacherAttendanceUnderReview(schedule)
            ? 0
            : !isTeacherAttendanceMarked(schedule) && canTeacherMarkAttendance(schedule, scheduleNow)
              ? 1
              : 2
        );
        return attendanceRank(left) - attendanceRank(right)
          || (left.date || '').localeCompare(right.date || '')
          || (left.startTime || '').localeCompare(right.startTime || '');
      })[0] || null;
  }, [
    route.params.participantId,
    route.params.participantRole,
    scheduleNow,
    scheduleResource.data,
    user,
  ]);
  const teacherAttendanceEnrollment = useMemo(() => {
    if (!teacherAttendanceSchedule || !studentCard.data?.enrollments) return null;
    const courseName = String(teacherAttendanceSchedule.courseName || teacherAttendanceSchedule.title || '').trim().toLocaleLowerCase('vi');
    return studentCard.data.enrollments.find((enrollment) => (
      enrollment.courseName.trim().toLocaleLowerCase('vi') === courseName
    )) || null;
  }, [studentCard.data?.enrollments, teacherAttendanceSchedule]);
  const teacherAttendanceCompleted = teacherAttendanceEnrollment?.completedSessions || 0;
  const teacherAttendanceTotal = teacherAttendanceEnrollment?.totalSessions || 0;
  const teacherAttendanceMarked = Boolean(
    teacherAttendanceSchedule
    && isTeacherAttendanceMarked(teacherAttendanceSchedule),
  );
  const teacherAttendanceAwaitingConfirm = Boolean(
    teacherAttendanceSchedule
    && !teacherAttendanceMarked
    && (teacherAttendanceSavedScheduleId === teacherAttendanceSchedule.id
      || isTeacherAttendanceAwaitingConfirm(teacherAttendanceSchedule)),
  );
  const teacherAttendanceUnderReview = Boolean(
    teacherAttendanceSchedule
    && isTeacherAttendanceUnderReview(teacherAttendanceSchedule),
  );
  const teacherAttendanceLocked = teacherAttendanceMarked
    || teacherAttendanceAwaitingConfirm
    || teacherAttendanceUnderReview;
  const localSearchResults = searchText.trim()
    ? thread.filter((message) => (
      `${message.text} ${message.attachmentName || ''} ${message.senderName || ''}`
        .toLocaleLowerCase('vi-VN')
        .includes(searchText.trim().toLocaleLowerCase('vi-VN'))
    ))
    : thread;
  const baseMessages = searchText.trim() ? searchResults ?? localSearchResults : thread;
  const visibleMessages = isAiSupportConversation
    ? baseMessages.filter((message) => !String(message.text || '').includes('Đã chuyển yêu cầu tới nhân viên hỗ trợ'))
    : baseMessages;

  useEffect(() => {
    if (!isFocused || !teacherAttendancePending) return undefined;
    const updateRemaining = () => {
      setTeacherAttendanceRemaining(Math.max(0, Math.ceil((teacherAttendancePending.endsAt - Date.now()) / 1000)));
    };
    updateRemaining();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') updateRemaining();
    }, 500);
    return () => clearInterval(interval);
  }, [isFocused, teacherAttendancePending]);

  useEffect(() => () => {
    if (teacherAttendanceTimerRef.current) clearTimeout(teacherAttendanceTimerRef.current);
  }, []);

  const openTeacherAttendanceModal = () => {
    if (!teacherAttendanceSchedule || teacherAttendancePending || isTeacherAttendanceMarked(teacherAttendanceSchedule)) return;
    setTeacherAttendanceGrade(String(teacherAttendanceEnrollment?.avgGrade || 0));
    setTeacherAttendanceNote(
      `Buổi ${Math.min(teacherAttendanceCompleted + 1, teacherAttendanceTotal || teacherAttendanceCompleted + 1)}: Đã điểm danh hoàn thành buổi học`,
    );
    setTeacherAttendanceModalVisible(true);
  };

  const confirmTeacherAttendance = () => {
    if (!teacherAttendanceSchedule || !user || teacherAttendanceBusy || teacherAttendancePending) return;
    const parsedGrade = Number(teacherAttendanceGrade.replace(',', '.'));
    if (!Number.isFinite(parsedGrade) || parsedGrade < 0 || parsedGrade > 10) {
      Alert.alert('Điểm không hợp lệ', 'Vui lòng nhập điểm từ 0 đến 10.');
      return;
    }
    const selectedSchedule = teacherAttendanceSchedule;
    const payload = {
      scheduleId: selectedSchedule.id,
      endsAt: Date.now() + 10_000,
      grade: parsedGrade,
      note: teacherAttendanceNote.trim(),
    };
    setTeacherAttendanceModalVisible(false);
    setTeacherAttendancePending(payload);
    setTeacherAttendanceRemaining(10);
    teacherAttendanceTimerRef.current = setTimeout(async () => {
      teacherAttendanceTimerRef.current = null;
      setTeacherAttendanceBusy(true);
      try {
        await scheduleService.markAttendance(
          selectedSchedule.id,
          { grade: payload.grade, note: payload.note },
          user,
        );
        setTeacherAttendancePending(null);
        setTeacherAttendanceSavedScheduleId(selectedSchedule.id);
        scheduleResource.reload();
      } catch (error) {
        setTeacherAttendancePending(null);
        Alert.alert('Không thể ghi nhận điểm danh', error instanceof Error ? error.message : 'Vui lòng thử lại.');
      } finally {
        setTeacherAttendanceBusy(false);
      }
    }, 10_000);
  };

  const cancelTeacherAttendance = () => {
    if (!teacherAttendancePending || teacherAttendanceBusy) return;
    if (teacherAttendanceTimerRef.current) clearTimeout(teacherAttendanceTimerRef.current);
    teacherAttendanceTimerRef.current = null;
    setTeacherAttendancePending(null);
    Alert.alert('Đã hủy điểm danh', 'Buổi học chưa được ghi nhận.');
  };

  const respondToChatAttendance = async (decision: 'accept' | 'dispute') => {
    if (!attendancePromptSchedule || attendancePromptBusy) return;
    setAttendancePromptBusy(true);
    try {
      const result = await scheduleService.confirmAttendance(attendancePromptSchedule.id, decision, user);
      setHandledAttendancePromptIds((current) => [...new Set([...current, attendancePromptSchedule.id])]);
      setAttendancePromptSchedule(null);
      scheduleResource.reload();
      pendingAttendanceResource.reload();
      Alert.alert(
        decision === 'accept' ? 'Đã xác nhận điểm danh' : 'Đã gửi phản hồi',
        result.disputed
          ? 'Buổi học đang chờ trung tâm xử lý và chưa được tính vào tiến độ.'
          : 'Buổi học đã được ghi nhận vào tiến độ.',
      );
    } catch (error) {
      Alert.alert('Không thể xác nhận điểm danh', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setAttendancePromptBusy(false);
    }
  };

  useEffect(() => {
    if (
      isPreview
      || !user
      || route.params.conversationId.startsWith('group_')
      || !['student', 'teacher', 'staff'].includes(
        String(user.adminRole || '').toUpperCase() === 'SUPPORT'
          || String(user.adminRole || '').toUpperCase() === 'SUPPORT_AGENT'
          ? 'staff'
          : String(user.role || '').toLowerCase(),
      )
    ) {
      setCallHistory([]);
      return undefined;
    }

    let active = true;
    const loadCallHistory = () => {
      void getCallHistory(route.params.conversationId)
        .then((calls) => {
          if (active) setCallHistory(calls);
          if (calls.some((call) => call.isUnseenMissed)) {
            void markCallsSeen({ conversationId: route.params.conversationId }).catch(() => { });
          }
        })
        .catch((error: unknown) => {
          if (active) console.error('Không thể tải lịch sử cuộc gọi trong cuộc trò chuyện.', error);
        });
    };
    loadCallHistory();
    const subscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.CALL_HISTORY_UPDATED, (event: { conversationId?: string }) => {
      if (!event?.conversationId || event.conversationId === route.params.conversationId) loadCallHistory();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [isPreview, route.params.conversationId, user]);
  const pinnedMessage = useMemo(() => {
    if (!pinnedId) return null;
    return thread.find((item) => item.id === pinnedId) || null;
  }, [pinnedId, thread]);
  const isGroupCreator = Boolean(groupDetails?.groupCreatorId && groupDetails.groupCreatorId === user?.id);
  const groupParticipantIds = new Set((groupDetails?.groupParticipants || []).map((participant) => participant.userId));
  const availableGroupMembers = groupContacts
    .filter((contact) => contact.participantId && !groupParticipantIds.has(contact.participantId))
    .filter((contact) => ['student', 'teacher', 'admin', 'staff', 'support'].includes(String(contact.participantRole).toLowerCase()))
    .filter((contact) => matchesContactSearch(groupMemberSearch, contact));
  const groupMemberCount = groupDetails?.groupParticipants?.length;
  const peerId = String(route.params.participantId || '');
  const aiSessionEnded = isAiSupportConversation
    && (aiSupportStatus === AI_SUPPORT_STATUS.CLOSED || aiFeedbackPhase === 'ended');
  const isPeerOnline = isAiSupportConversation
    ? !aiSessionEnded
    : Boolean(peerId && getPresenceUserIds(presenceOnlineUsers).includes(peerId));
  const contactStatus = isAiSupportConversation
    ? (aiSessionEnded ? 'Phiên hỗ trợ đã kết thúc' : 'Đang trực tuyến')
    : isGroupConversation
      ? (groupMemberCount == null ? '' : `${groupMemberCount} thành viên`)
      : isPeerOnline
        ? 'Trực tuyến'
        : formatLastSeenStatus(presenceLastSeen[peerId]);
  const contactRole = ({
    admin: 'Admin',
    group: 'Nhóm',
    recruitment: 'Tuyển sinh',
    student: 'Học viên',
    support: 'Hỗ trợ',
    teacher: 'Giảng viên',
  } as Record<string, string>)[route.params.participantRole || ''] || 'Liên hệ';
  const infoDisplayName = teacherCard.data?.name || studentCard.data?.name || conversationName;
  const messageConversation: Conversation = {
    id: route.params.conversationId,
    name: conversationName,
    role: route.params.participantRole || '',
    participantId: route.params.participantId,
    participantRole: route.params.participantRole,
    lastMessage: '',
    time: '',
    unread: 0,
    color: colors.blueSoft,
  };
  const recentStickers = recentStickerIds
    .map((id) => CHAT_STICKERS.find((sticker) => sticker.id === id))
    .filter((sticker): sticker is ChatSticker => {
      if (!sticker) return false;
      return (stickerCategory === 'all' || sticker.category === stickerCategory)
        && matchesChatStickerSearch(sticker, stickerSearch);
    });
  const visibleStickers = CHAT_STICKERS.filter((sticker) =>
    (stickerCategory === 'all' || sticker.category === stickerCategory)
    && matchesChatStickerSearch(sticker, stickerSearch));

  const appendMessage = useCallback((message: ChatMessage) => {
    setMessages((current) => {
      const currentMessages = current || resource.data || [];
      const index = currentMessages.findIndex((item) => item.id === message.id);
      if (index < 0) return [...currentMessages, message];
      return currentMessages.map((item, itemIndex) => itemIndex === index ? message : item);
    });
  }, [resource.data]);

  useEffect(() => () => {
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      emitTypingStop(route.params.conversationId);
    }
    if (peerTypingTimerRef.current) clearTimeout(peerTypingTimerRef.current);
  }, [route.params.conversationId]);

  useEffect(() => {
    if (isPreview || !user) return undefined;
    const subscription = DeviceEventEmitter.addListener(
      SOCKET_EVENTS.TYPING_CHANGE,
      (event: { conversationId?: string; userId?: string; isTyping?: boolean }) => {
        if (String(event?.conversationId || '') !== route.params.conversationId) return;
        if (String(event?.userId || '') === user.id) return;
        setPeerTyping(event?.isTyping === true);
        if (peerTypingTimerRef.current) clearTimeout(peerTypingTimerRef.current);
        if (event?.isTyping) {
          peerTypingTimerRef.current = setTimeout(() => setPeerTyping(false), 5000);
        }
      },
    );
    return () => subscription.remove();
  }, [isPreview, route.params.conversationId, user]);

  useEffect(() => {
    const query = searchText.trim();
    if (!isSearching || !query || isPreview || !user) {
      searchRequestRef.current += 1;
      setSearchResults(null);
      setSearchLoading(false);
      setSearchError('');
      return undefined;
    }

    const requestId = ++searchRequestRef.current;
    let active = true;
    setSearchResults(null);
    setSearchLoading(true);
    setSearchError('');
    const timer = setTimeout(() => {
      messageService.search(route.params.conversationId, query, user)
        .then((results) => {
          if (active && searchRequestRef.current === requestId) setSearchResults(results);
        })
        .catch((error: unknown) => {
          if (active && searchRequestRef.current === requestId) {
            setSearchError(error instanceof Error ? error.message : 'Không thể tìm kiếm tin nhắn.');
          }
        })
        .finally(() => {
          if (active && searchRequestRef.current === requestId) setSearchLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isSearching, searchText, isPreview, route.params.conversationId, user]);

  useEffect(() => {
    if (!route.params.conversationId.startsWith('group_')) return undefined;
    const gid = route.params.conversationId.slice('group_'.length);
    joinChatGroup(gid);
    const connectedSub = DeviceEventEmitter.addListener(SOCKET_EVENTS.CONNECTED, () => {
      joinChatGroup(gid);
    });
    return () => connectedSub.remove();
  }, [route.params.conversationId]);

  useEffect(() => {
    if (!isGroupConversation) return undefined;
    const refreshGroup = (event: { _id?: string; id?: string }) => {
      if (String(event?._id || event?.id || '') === groupId) {
        setGroupDetailsVersion((version) => version + 1);
      }
    };
    const subscription = DeviceEventEmitter.addListener(
      SOCKET_EVENTS.GROUP_DELETE,
      (event: { groupId?: string; deletedBy?: { id?: string } }) => {
        if (String(event?.groupId || '') !== groupId) return;
        if (handledDeletedGroupRef.current.has(groupId)) return;
        handledDeletedGroupRef.current.add(groupId);
        const deletedByMe = Boolean(
          groupDeleteRequested.current
          || (event?.deletedBy?.id && String(event.deletedBy.id) === String(user?.id || '')),
        );
        if (!deletedByMe) {
          Alert.alert('Nhóm đã bị xóa', 'Nhóm chat này không còn khả dụng.');
        }
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate('MainTabs', { screen: 'Messages' });
      },
    );
    const newGroupSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.GROUP_NEW, refreshGroup);
    const contactUpdatedSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.CONTACT_UPDATED, () => {
      setGroupDetailsVersion((version) => version + 1);
      void resource.reload();
    });
    return () => {
      subscription.remove();
      newGroupSubscription.remove();
      contactUpdatedSubscription.remove();
    };
  }, [groupId, isGroupConversation, navigation, resource.reload]);

  const returnToInbox = () => {
    Keyboard.dismiss();
    setShowInfo(false);
    setIsSearching(false);
    setPicker(null);
    const navState = navigation.getState?.();
    if (navigation.canGoBack() && (navState?.index ?? 1) > 0) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs', { screen: 'Messages' });
    }
  };
  const addSelectedGroupMembers = async () => {
    if (!groupId || !user || groupManagementBusy) return;
    const selected = groupContacts.filter((contact) => (
      contact.participantId && selectedGroupMemberIds.includes(contact.participantId)
    ));
    if (!selected.length) return;
    setGroupManagementBusy(true);
    try {
      await messageService.addGroupMembers(groupId, selected, user);
      setShowAddGroupMembers(false);
      setSelectedGroupMemberIds([]);
      setGroupMemberSearch('');
      setGroupDetailsVersion((version) => version + 1);
      resource.reload();
      Alert.alert('Đã thêm thành viên', `Đã thêm ${selected.length} thành viên vào nhóm.`);
    } catch (error) {
      Alert.alert('Không thể thêm thành viên', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setGroupManagementBusy(false);
    }
  };
  const confirmLeaveGroup = () => {
    setGroupActionError('');
    setGroupActionDialog('leave');
  };
  const confirmDeleteGroup = () => {
    setGroupActionError('');
    setGroupActionDialog('delete');
  };
  const runGroupAction = async () => {
    if (!user || !groupActionDialog || groupManagementBusy) return;
    setGroupManagementBusy(true);
    setGroupActionError('');
    try {
      if (groupActionDialog === 'leave') {
        await messageService.leaveGroup(groupId, user);
      } else {
        groupDeleteRequested.current = true;
        await messageService.deleteGroup(groupId, user);
      }
      setGroupActionDialog(null);
      returnToInbox();
    } catch (error) {
      if (groupActionDialog === 'delete') groupDeleteRequested.current = false;
      setGroupActionError(error instanceof Error ? error.message : 'Không thể hoàn tất thao tác. Vui lòng thử lại.');
    } finally {
      setGroupManagementBusy(false);
    }
  };

  useEffect(() => {
    const pinned = thread.find((message) => message.pinned);
    setPinnedId(pinned?.id || null);
  }, [thread]);

  const markCurrentConversationRead = useCallback(() => {
    if (!isFocused || isPreview || resource.loading || resource.error || !user) return;
    messageService.markRead(route.params.conversationId, user)
      .then(() => DeviceEventEmitter.emit('mobile:message-read'))
      .catch((error: unknown) => {
        Alert.alert('Không cập nhật được hộp thư', error instanceof Error ? error.message : 'Vui lòng thử lại.');
      });
  }, [isFocused, isPreview, resource.error, resource.loading, route.params.conversationId, user]);

  useEffect(() => {
    if (isPreview || !user) return;
    const handleLiveMessage = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const raw = payload as Record<string, unknown>;
      if (String(raw.conversationId || '') !== route.params.conversationId) return;
      const message = mapLiveChatMessage(raw, user);
      appendMessage(message);
      if (!message.mine && isFocused) markCurrentConversationRead();
    };
    const subscriptions = [
      DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_RECEIVED, handleLiveMessage),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_SENT_ACK, handleLiveMessage),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_SEND_ERROR, (event: { conversationId?: string; message?: string }) => {
        if (event?.conversationId && event.conversationId !== route.params.conversationId) return;
        Alert.alert('Không gửi được tin nhắn', event?.message || 'Người nhận từ chối tin nhắn.');
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [appendMessage, isFocused, isPreview, markCurrentConversationRead, route.params.conversationId, user]);

  useEffect(() => {
    if (isPreview || !user) return;
    const isCurrentConversation = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return false;
      const eventConversationId = String((payload as Record<string, unknown>).conversationId || '');
      return !eventConversationId || eventConversationId === route.params.conversationId;
    };
    const reactionSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_REACTION, (payload: unknown) => {
      if (!isCurrentConversation(payload) || !payload || typeof payload !== 'object') return;
      const event = payload as Record<string, unknown>;
      const mapped = mapLiveReaction(event.reactions, user.id);
      setMessages((current) => (current || resource.data || []).map((message) =>
        message.id === String(event.messageId) ? { ...message, ...mapped } : message
      ));
      setSearchResults((current) => current?.map((message) =>
        message.id === String(event.messageId) ? { ...message, ...mapped } : message
      ) || null);
    });
    const recallSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_RECALLED, (payload: unknown) => {
      if (!isCurrentConversation(payload) || !payload || typeof payload !== 'object') return;
      const messageId = String((payload as Record<string, unknown>).messageId || '');
      setMessages((current) => (current || resource.data || []).map((message) =>
        message.id === messageId ? { ...message, recalled: true } : message
      ));
      setSearchResults((current) => current?.map((message) =>
        message.id === messageId ? { ...message, recalled: true } : message
      ) || null);
    });
    const deleteSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_DELETED, (payload: unknown) => {
      if (!isCurrentConversation(payload) || !payload || typeof payload !== 'object') return;
      const messageId = String((payload as Record<string, unknown>).messageId || '');
      setMessages((current) => (current || resource.data || []).filter((message) => message.id !== messageId));
      setSearchResults((current) => current?.filter((message) => message.id !== messageId) || null);
    });
    const pinnedSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_PINNED, (payload: unknown) => {
      if (!isCurrentConversation(payload) || !payload || typeof payload !== 'object') return;
      const event = payload as Record<string, unknown>;
      const messageId = String(event.messageId || '');
      const isPinned = event.isPinned === true;
      setPinnedId(isPinned ? messageId : null);
      setMessages((current) => (current || resource.data || []).map((message) => ({
        ...message,
        pinned: isPinned ? message.id === messageId : message.id === messageId ? false : message.pinned,
      })));
      setSearchResults((current) => current?.map((message) => ({
        ...message,
        pinned: isPinned ? message.id === messageId : message.id === messageId ? false : message.pinned,
      })) || null);
    });
    const readAckSubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.READ_ACK, (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const event = payload as Record<string, unknown>;
      if (String(event.conversationId || '') !== route.params.conversationId) return;
      if (event.selfSync === true || (event.readerId && String(event.readerId) === String(user.id))) return;
      const markOwnMessagesRead = (message: ChatMessage) =>
        message.mine && !message.recipientRejected ? { ...message, state: 'read' as const } : message;
      setMessages((current) => (current || resource.data || []).map(markOwnMessagesRead));
      setSearchResults((current) => current?.map(markOwnMessagesRead) || null);
    });
    const aiAutoReplySubscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.AI_AUTO_REPLY_STATUS, (payload: unknown) => {
      if (!canManageAiAutoReply || !payload || typeof payload !== 'object') return;
      const event = payload as Record<string, unknown>;
      const aliases = Array.isArray(event.aliasConversationIds) ? event.aliasConversationIds.map(String) : [];
      const conv = String(event.conversationId || '');
      if (conv !== route.params.conversationId && !aliases.includes(route.params.conversationId)) return;
      setAiAutoReplyState((prev) => ({
        ...(prev || {
          conversationId: route.params.conversationId,
          enabled: true,
          delayMinutes: 5,
          globalEnabled: true,
          allowTeacherToggle: true,
          canToggle: true,
          status: 'idle',
        }),
        ...(event as Partial<AiAutoReplyState>),
      }));
    });
    return () => {
      reactionSubscription.remove();
      recallSubscription.remove();
      deleteSubscription.remove();
      pinnedSubscription.remove();
      readAckSubscription.remove();
      aiAutoReplySubscription.remove();
    };
  }, [canManageAiAutoReply, isPreview, resource.data, route.params.conversationId, user]);

  const send = async (quickPrompt?: string) => {
    if (conversationReadOnly) return;
    if (aiQuotaLocked) return;
    stopTyping();
    const sendingDraftKey = draftKey;
    const isQuickPrompt = typeof quickPrompt === 'string';
    const text = (isQuickPrompt ? quickPrompt : draftRef.current)
      .replace(/\r\n?/g, '\n')
      .trim();
    const attachment = isQuickPrompt ? null : selectedAttachment;
    if (isAiSupportConversation && aiFeedbackPhase !== 're_explain') {
      setAiFeedbackPhase('agree');
    }
    const messageText = attachment
      ? text || (attachment.type === 'image' ? '[Hình ảnh]' : `Đã gửi tệp: ${attachment.name}`)
      : text;
    const attachmentUpload = attachment?.uri ? {
      uri: attachment.uri,
      name: attachment.name,
      mimeType: attachment.mimeType || (attachment.type === 'image' ? 'image/jpeg' : 'application/octet-stream'),
      size: attachment.size,
      file: attachment.file,
    } : undefined;
    if (!messageText && !attachment) return;
    if (!isPreview) {
      if (attachment && !attachmentUpload) {
        Alert.alert('Không thể gửi tệp', 'Vui lòng chọn lại tệp từ thiết bị.');
        return;
      }
      setSending(true);
      try {
        const sentMessage = await messageService.send(
          messageConversation,
          messageText,
          user,
          attachmentUpload,
          isQuickPrompt ? undefined : replyingTo || undefined,
        );
        appendMessage(sentMessage);
        if (!isQuickPrompt) {
          clearDraft(sendingDraftKey);
          setReplyingTo(null);
          setSelectedAttachment(null);
        }
      } catch (error) {
        Alert.alert('Không gửi được tin nhắn', error instanceof Error ? error.message : 'Vui lòng thử lại.');
      } finally {
        setSending(false);
      }
      return;
    }
    setMessages((current) => [
      ...(current || resource.data || []),
      {
        id: `local-${Date.now()}`,
        text: messageText,
        time: 'Vừa xong',
        timestampMs: Date.now(),
        mine: true,
        ...(isTeacher ? { state: 'sent' as const } : {}),
        replyToText: replyingTo?.text,
        ...(replyingTo?.id ? { replyTo: { id: replyingTo.id, content: replyingTo.text } } : {}),
        ...(selectedAttachment ? { attachmentName: selectedAttachment.name, attachmentType: selectedAttachment.type } : {}),
      },
    ]);
    clearDraft(sendingDraftKey);
    setReplyingTo(null);
    setSelectedAttachment(null);
  };

  const sentInitialPromptRef = useRef('');
  useEffect(() => {
    const prompt = String(route.params.initialPrompt || '').trim();
    if (!prompt || !isAiSupportConversation || resource.loading || conversationReadOnly) return;
    const key = `${route.params.conversationId}::${prompt}`;
    if (sentInitialPromptRef.current === key) return;
    sentInitialPromptRef.current = key;
    try {
      navigation.setParams({ initialPrompt: undefined });
    } catch {
      /* ignore if setParams unsupported */
    }
    void send(prompt);
  }, [conversationReadOnly, isAiSupportConversation, navigation, resource.loading, route.params.conversationId, route.params.initialPrompt]);

  const handleAiAgree = () => {
    setAiFeedbackPhase('more');
  };

  const handleAiDisagree = () => {
    setAiFeedbackPhase('disagree_reason');
  };

  const handleAiMoreYes = () => {
    setAiFeedbackPhase('invite');
  };

  const handleEndAiSession = async () => {
    setAiFeedbackPhase('ended');
    setAiSupportStatus(AI_SUPPORT_STATUS.CLOSED);
    if (!isPreview && isAiSupportConversation) {
      try {
        await endAiSupportConversation(route.params.conversationId);
      } catch {
        /* giữ trạng thái kết thúc trên UI */
      }
    }
  };

  const handleStartNewAiSession = async () => {
    if (aiSupportBusy) return;
    setAiSupportBusy(true);
    try {
      if (!isPreview && isAiSupportConversation) {
        const nextStatus = await resetAiSupportConversation(route.params.conversationId);
        setAiSupportStatus(resolveAiSupportStatus(nextStatus));
      } else {
        setAiSupportStatus(AI_SUPPORT_STATUS.AI_ACTIVE);
      }
      setAiFeedbackPhase('invite');
    } catch {
      setAiSupportStatus(AI_SUPPORT_STATUS.AI_ACTIVE);
      setAiFeedbackPhase('invite');
    } finally {
      setAiSupportBusy(false);
    }
  };

  const handleAiMoreNo = () => {
    void handleEndAiSession();
  };

  const handleAiDisagreeReason = async (reason: string) => {
    setAiFeedbackPhase('re_explain');
    const lang = getCurrentLanguage();
    const rawReasonText = {
      unclear: 'Tôi không hiểu câu trả lời vừa rồi, bạn có thể giải thích rõ hơn không?',
      offtopic: 'Câu trả lời chưa đúng trọng tâm câu hỏi của tôi, bạn hãy trả lời lại đúng vào câu hỏi hơn.',
      too_short: 'Câu trả lời còn quá ngắn, bạn hãy giải thích đầy đủ và chi tiết hơn.',
    }[reason] || 'Bạn có thể giải thích thêm không?';
    try {
      await send(translateText(rawReasonText, lang));
    } catch { }
  };

  const handleAiDisagree2 = () => {
    setAiFeedbackPhase('final_choice');
  };

  const handleAiFinalExplain = async () => {
    setAiFeedbackPhase('re_explain');
    const lang = getCurrentLanguage();
    try {
      await send(translateText('Bạn có thể giải thích thêm một lần nữa với nhiều ví dụ và chi tiết hơn không?', lang));
    } catch { }
  };

  const handleAiFinalStaff = async () => {
    await navigateToHumanSupport();
  };

  const setAttachmentFromDevice = (attachment: { name: string; uri: string; mimeType: string; size?: number; file?: Blob }) => {
    const maxSize = 50 * 1024 * 1024;
    if (attachment.size != null && attachment.size > maxSize) {
      Alert.alert('Tệp quá lớn', 'Kích thước tệp tối đa là 50 MB.');
      return;
    }
    const extension = attachment.name.split('.').pop()?.toLowerCase() || '';
    const allowedExtensions = new Set([
      'jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx',
      'ppt', 'pptx', 'zip', 'rar', '7z', 'txt', 'mp4', 'webm', 'mp3', 'wav',
    ]);
    if (!allowedExtensions.has(extension)) {
      Alert.alert('Định dạng chưa hỗ trợ', 'Có thể gửi ảnh, PDF, Office, ZIP/RAR, video hoặc âm thanh được hỗ trợ.');
      return;
    }
    setSelectedAttachment({
      ...attachment,
      type: attachment.mimeType.startsWith('image/') ? 'image' : 'file',
    });
    setPicker(null);
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      setAttachmentFromDevice({
        name: file.name,
        uri: file.uri,
        mimeType: file.mimeType || 'application/octet-stream',
        size: file.size,
        file: file.file,
      });
    } catch (error) {
      Alert.alert('Không mở được danh sách tệp', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    }
  };

  const pickImage = async (useCamera = false) => {
    try {
      const permission = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Cần quyền truy cập', useCamera
          ? 'Cho phép camera để chụp ảnh gửi trong tin nhắn.'
          : 'Cho phép truy cập ảnh để chọn hình gửi trong tin nhắn.');
        return;
      }
      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.85,
          preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        });
      if (result.canceled) return;
      const image = result.assets[0];
      const mimeType = image.mimeType || 'image/jpeg';
      const knownImageExtensions: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/gif': 'gif',
        'image/webp': 'webp',
      };
      const extension = knownImageExtensions[mimeType.toLowerCase()]
        || image.fileName?.split('.').pop()?.toLowerCase()
        || 'jpg';
      setAttachmentFromDevice({
        name: `image-${Date.now()}.${extension}`,
        uri: image.uri,
        mimeType,
        size: image.fileSize,
        file: image.file,
      });
    } catch (error) {
      Alert.alert('Không thể chọn ảnh', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    }
  };

  const sendSticker = async (stickerId: string) => {
    const token = buildChatStickerToken(stickerId);
    if (!token || sending) return;
    if (isPreview) {
      setMessages((current) => [
        ...(current || resource.data || []),
        {
          id: `local-${Date.now()}`,
          text: '',
          stickerId,
          time: 'Vừa xong',
          mine: true,
          replyToText: replyingTo?.text || replyingTo?.attachmentName,
          ...(replyingTo?.id ? { replyTo: { id: replyingTo.id, content: replyingTo.text || replyingTo.attachmentName || '' } } : {}),
        },
      ]);
    } else {
      setSending(true);
      try {
        const sentMessage = await messageService.send(messageConversation, token, user, undefined, replyingTo || undefined);
        appendMessage(sentMessage);
        setReplyingTo(null);
      } catch (error) {
        Alert.alert('Không gửi được sticker', error instanceof Error ? error.message : 'Vui lòng thử lại.');
        return;
      } finally {
        setSending(false);
      }
    }
    setReplyingTo(null);
    setRecentStickerIds((current) => [stickerId, ...current.filter((id) => id !== stickerId)].slice(0, 16));
    setPicker(null);
  };

  const openAttachment = async (url?: string) => {
    if (!url) {
      Alert.alert('Không có tệp', 'Tin nhắn này không có liên kết tệp.');
      return;
    }
    try {
      await openChatAttachment(url);
    } catch (error) {
      Alert.alert('Không thể mở tệp', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    }
  };

  const downloadAttachment = async (message: ChatMessage) => {
    if (!message.attachmentUrl || !message.attachmentName) {
      Alert.alert('Không thể tải tệp', 'Tin nhắn này không có liên kết tệp.');
      return;
    }
    try {
      await downloadChatAttachment(message.attachmentUrl, message.attachmentName);
    } catch (error) {
      Alert.alert('Không thể tải tệp', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    }
  };

  const insertEmoji = (emoji: string) => {
    appendComposerDraftRef.current?.(emoji);
    setPicker(null);
  };

  const toggleMessageReaction = async (msgId: string, emoji: string) => {
    if (isAiSupportConversation || conversationReadOnly) return;
    const type = getChatReactionType(emoji);
    if (!type) {
      Alert.alert('Không thể thả cảm xúc', 'Cảm xúc này chưa được hỗ trợ.');
      return;
    }
    if (isPreview) {
      const userId = user?.id || 'preview';
      const updateReaction = (item: ChatMessage) => {
        if (item.id !== msgId) return item;
        const reactions = item.reactions || [];
        const alreadyReacted = reactions.some((reaction) => reaction.userId === userId && reaction.type === type);
        const nextReactions = reactions.filter((reaction) => reaction.userId !== userId);
        if (!alreadyReacted) nextReactions.push({ type, userId });
        return {
          ...item,
          reactions: nextReactions,
          reaction: alreadyReacted ? undefined : emoji,
        };
      };
      setMessages((current) => (current || resource.data || []).map(updateReaction));
      setSearchResults((current) => current?.map(updateReaction) || null);
      return;
    }
    try {
      const result = await messageService.react(msgId, emoji, user);
      const updateReaction = (item: ChatMessage) => item.id === msgId ? { ...item, ...result } : item;
      setMessages((current) => (current || resource.data || []).map(updateReaction));
      setSearchResults((current) => current?.map(updateReaction) || null);
    } catch (error) {
      Alert.alert('Không thể thả cảm xúc', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    }
  };

  const handleLikeHoverIn = (msgId: string) => {
    if (isAiSupportConversation || conversationReadOnly) return;
    if (reactionHoverTimerRef.current) {
      clearTimeout(reactionHoverTimerRef.current);
      reactionHoverTimerRef.current = null;
    }
    setReactionPopupMsgId(msgId);
  };

  const handleLikeHoverOut = () => {
    if (reactionHoverTimerRef.current) clearTimeout(reactionHoverTimerRef.current);
    reactionHoverTimerRef.current = setTimeout(() => {
      setReactionPopupMsgId(null);
    }, 650);
  };

  const handleReactionPopupHoverIn = () => {
    if (reactionHoverTimerRef.current) {
      clearTimeout(reactionHoverTimerRef.current);
      reactionHoverTimerRef.current = null;
    }
  };

  const handleCopyMessage = (text: string) => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setOptionsMenuMsgId(null);
    Alert.alert('Đã copy', 'Nội dung tin nhắn đã được sao chép vào bộ nhớ tạm.');
  };

  const handleTogglePin = async (msgId: string) => {
    if (conversationReadOnly) return;
    const nextPinnedId = pinnedId === msgId ? null : msgId;
    if (!isPreview) {
      try {
        await messageService.togglePin(route.params.conversationId, msgId, user);
      } catch (error) {
        Alert.alert('Không thể ghim tin nhắn', error instanceof Error ? error.message : 'Vui lòng thử lại.');
        return;
      }
    }
    setPinnedId(nextPinnedId);
    const updatePin = (message: ChatMessage) => ({
      ...message,
      pinned: nextPinnedId ? message.id === nextPinnedId : message.id === msgId ? false : message.pinned,
    });
    setMessages((current) => (current || resource.data || []).map(updatePin));
    setSearchResults((current) => current?.map(updatePin) || null);
    setOptionsMenuMsgId(null);
  };

  const handleRecallMessage = async (msgId: string) => {
    if (!isPreview) {
      try {
        await messageService.recall(msgId, user);
      } catch (error) {
        Alert.alert('Không thể thu hồi tin nhắn', error instanceof Error ? error.message : 'Vui lòng thử lại.');
        return;
      }
    }
    const markRecalled = (item: ChatMessage) => item.id === msgId ? { ...item, recalled: true } : item;
    setMessages((current) => (current || resource.data || []).map(markRecalled));
    setSearchResults((current) => current?.map(markRecalled) || null);
    setOptionsMenuMsgId(null);
  };

  const handleDeleteForMe = async (msgId: string) => {
    if (!isPreview) {
      try {
        await messageService.deleteForMe(msgId, user);
      } catch (error) {
        Alert.alert('Không thể xóa tin nhắn', error instanceof Error ? error.message : 'Vui lòng thử lại.');
        return;
      }
    }
    setMessages((current) => (current || resource.data || []).filter((item) => item.id !== msgId));
    setSearchResults((current) => current?.filter((item) => item.id !== msgId) || null);
    setOptionsMenuMsgId(null);
  };

  const handleMessageMenu = (message: ChatMessage) => {
    setOptionsMenuMsgId((cur) => cur === message.id ? null : message.id);
  };

  const olderCountRef = useRef(0);
  useEffect(() => {
    if (olderCountRef.current !== olderMessages.length) {
      olderCountRef.current = olderMessages.length;
      return;
    }
    if (prependPendingRef.current) return;
    if (!resource.loading) threadRef.current?.scrollToEnd({ animated: true });
  }, [olderMessages.length, resource.loading, thread.length]);

  useEffect(() => {
    if (!isFocused || isPreview || resource.loading || resource.error || !user) return undefined;
    const connectedSubscription = DeviceEventEmitter.addListener(
      SOCKET_EVENTS.CONNECTED,
      markCurrentConversationRead,
    );
    markCurrentConversationRead();
    return () => connectedSubscription.remove();
  }, [isFocused, isPreview, markCurrentConversationRead, resource.error, resource.loading, user]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 4 : 0}>
      <AppScreen scroll={false} contentStyle={[styles.chatScreen, user?.role === 'teacher' && { backgroundColor: 'transparent' }]}>
        <View style={styles.chatHeader}>
          <Pressable
            onPress={returnToInbox}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 8 }}
            style={({ pressed }) => [
              styles.chatHeaderBack,
              pressed && (isDark ? styles.chatHeaderBackPressedDark : styles.chatHeaderBackPressed),
              Platform.OS === 'web' && ({ cursor: 'pointer' } as never),
            ]}
            accessibilityRole="button"
            accessibilityLabel="Quay lại danh sách"
          >
            <ChevronLeft size={22} color={isDark ? '#F1F5F9' : colors.ink} />
          </Pressable>
          <Pressable
            onPress={() => setShowInfo(true)}
            style={({ pressed }) => [styles.chatHeaderIdentity, pressed && { opacity: 0.6 }, Platform.OS === 'web' && ({ cursor: 'pointer' } as never)]}
            accessibilityRole="button"
            accessibilityLabel={`Thông tin và tìm tin nhắn: ${resolvedConversationName}`}
          >
          <View style={styles.chatHeaderAvatarWrap}>
            {(() => {
              const headerAvatarSource = getContactAvatarSource(
                route.params.participantRole,
                route.params.participantAdminRole,
                isGroupConversation
                  ? (groupDetails?.avatarUri || route.params.participantAvatarUri)
                  : route.params.participantAvatarUri,
              );
              const headerBadge = getRoleBadgeConfig(route.params.participantRole, route.params.participantAdminRole);
              if (isAiSupportConversation) {
                return (
                  <AiRobotAvatar
                    size={38}
                    borderRadius={19}
                    borderWidth={1}
                    borderColor="#E2E8F0"
                  />
                );
              }
              if (isGroupConversation && !headerAvatarSource) {
                return (
                  <View style={styles.groupHeaderAvatar}>
                    <Users size={20} color="#FFFFFF" strokeWidth={2} />
                  </View>
                );
              }
              if (headerAvatarSource) {
                return <Image source={headerAvatarSource} style={styles.chatHeaderAvatarImg} />;
              }
              return (
                <View
                  style={[
                    styles.chatHeaderAvatarImg,
                    styles.avatarInitialsCircle,
                    { backgroundColor: isDark ? `${headerBadge.bg}30` : `${headerBadge.bg}1A` },
                  ]}
                >
                  <Text style={[styles.chatHeaderAvatarInitialsText, { color: isDark ? '#F8FAFC' : headerBadge.bg }]}>
                    {getAvatarInitials(resolvedConversationName)}
                  </Text>
                </View>
              );
            })()}
          </View>
          <View style={styles.chatHeaderCopy}>
            <Text numberOfLines={1} style={styles.chatHeaderName}>{resolvedConversationName}</Text>
            <Text numberOfLines={1} style={[styles.chatHeaderStatus, isPeerOnline && styles.online]}>
              {contactStatus}
            </Text>
          </View>
          </Pressable>
          {canShowMeetButton ? (
            <Pressable
              onPress={() => {
                if (!meetingSchedule?.isLive || !meetingSchedule.meetingUrl) return;
                void Linking.openURL(meetingSchedule.meetingUrl).catch((error: unknown) => {
                  Alert.alert('Không mở được lớp học', error instanceof Error ? error.message : 'Vui lòng thử lại.');
                });
              }}
              disabled={!meetingSchedule?.isLive || !meetingSchedule.meetingUrl}
              style={[
                styles.chatHeaderAction,
                styles.meetHeaderAction,
                meetingSchedule?.isLive ? styles.meetHeaderActionLive : styles.meetHeaderActionUpcoming,
              ]}
              accessibilityRole="button"
              accessibilityLabel={meetingSchedule?.isLive
                ? meetingSchedule.meetingUrl ? 'Vào lớp học đang diễn ra' : 'Lớp học đang diễn ra nhưng chưa có liên kết'
                : 'Meet chưa đến giờ học, nút đang tắt'}
              accessibilityHint={meetingSchedule?.isLive && meetingSchedule.meetingUrl ? 'Mở liên kết Meet' : undefined}
            >
              {meetingSchedule?.isLive ? <View style={styles.meetHeaderLiveDot} /> : null}
              <Video size={18} color={meetingSchedule?.isLive ? '#FFFFFF' : '#94A3B8'} />
            </Pressable>
          ) : null}
          {pendingAttendanceSchedule ? (
            <Pressable
              onPress={() => setAttendancePromptSchedule(pendingAttendanceSchedule)}
              style={[styles.chatHeaderAction, styles.attendanceHeaderAction]}
              accessibilityRole="button"
              accessibilityLabel="Xác nhận điểm danh buổi học"
            >
              <CheckCircle2 size={20} color="#16A34A" />
            </Pressable>
          ) : null}
          {!conversationReadOnly
            && user
            && (
              (user.role === 'student' && route.params.participantRole === 'teacher')
              || (user.role === 'teacher' && route.params.participantRole === 'student')
              || (['SUPPORT', 'SUPPORT_AGENT'].includes(String(user.adminRole || '').toUpperCase())
                && route.params.participantRole === 'student')
            )
            && route.params.participantId ? (
            <Pressable
              onPress={() => {
                const callId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
                navigation.navigate('Call', {
                  callId,
                  conversationId: route.params.conversationId,
                  conversationName,
                  participantId: route.params.participantId!,
                  participantRole: route.params.participantRole!,
                  participantName: conversationName,
                  direction: 'outgoing',
                });
              }}
              style={styles.chatHeaderAction}
              accessibilityRole="button"
              accessibilityLabel="Gọi thoại"
            >
              <Phone size={20} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {/* Chuyển sang nhân viên hỗ trợ khi cần thiết */}
        {false ? (
          <View style={styles.aiSupportStatusCard}>
            <Pressable
              onPress={() => { void changeAiSupportStatus(); }}
              accessibilityRole="button"
              accessibilityLabel="Chuyển sang nhân viên hỗ trợ"
            >
              <Text style={styles.aiSupportActionText}>Chuyển sang nhân viên hỗ trợ</Text>
            </Pressable>
          </View>
        ) : null}
        {isSearching ? (
          <View>
            <View style={styles.inlineSearch}>
              <Search size={18} color={colors.muted} />
              <TextInput value={searchText} onChangeText={setSearchText} placeholder="Tìm kiếm tin nhắn cũ" style={styles.inlineSearchInput} autoFocus />
              <Pressable onPress={() => { setSearchText(''); setIsSearching(false); }} accessibilityRole="button" accessibilityLabel="Đóng tìm kiếm" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <X size={18} color={colors.muted} />
              </Pressable>
            </View>
            {searchText.trim() ? (
              <Text style={styles.searchStatus}>
                {searchLoading ? 'Đang tìm trong cuộc trò chuyện…' : searchError || `${visibleMessages.length} kết quả`}
              </Text>
            ) : null}
          </View>
        ) : null}
        {pinnedMessage ? (
          <View style={styles.pinnedBannerCard}>
            <View style={styles.pinnedBannerAccent} />
            <View style={styles.pinnedBannerBody}>
              <View style={styles.pinnedBannerIconWrap}>
                <Pin size={14} color="#2563EB" style={{ transform: [{ rotate: '45deg' }] }} />
              </View>
              <View style={styles.pinnedBannerContent}>
                <Text style={styles.pinnedBannerTitle}>Tin nhắn đã ghim</Text>
                <Text numberOfLines={1} style={styles.pinnedBannerText}>
                  {pinnedMessage.recalled
                    ? 'Tin nhắn đã được thu hồi'
                    : pinnedMessage.text
                      || (pinnedMessage.attachmentType === 'image' ? '[Hình ảnh]' : pinnedMessage.attachmentName)
                      || (pinnedMessage.stickerId ? '[Sticker]' : 'Tin nhắn')}
                </Text>
              </View>
            </View>
            {!conversationReadOnly ? (
              <Pressable
                onPress={() => { void handleTogglePin(pinnedMessage.id); }}
                hitSlop={8} style={styles.pinnedBannerUnpinBtn}
                accessibilityRole="button"
                accessibilityLabel="Bỏ ghim tin nhắn"
              >
                <PinOff size={16} color="#94A3B8" />
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View style={styles.threadSurface}>
          <ChromeScrollView
            ref={threadRef}
            style={styles.threadScroll}
            contentContainerStyle={styles.thread}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onScroll={(event) => {
              threadScrollOffsetRef.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
            onContentSizeChange={(_width, height) => {
              const previousHeight = threadContentHeightRef.current;
              threadContentHeightRef.current = height;
              if (prependPendingRef.current) {
                prependPendingRef.current = false;
                threadRef.current?.scrollTo({
                  y: Math.max(0, threadScrollOffsetRef.current + height - previousHeight),
                  animated: false,
                });
                return;
              }
              threadRef.current?.scrollToEnd({ animated: true });
            }}
          >
            {resource.loading ? <LoadingSkeleton rows={2} /> : null}
            {resource.error ? <ErrorState onRetry={resource.reload} /> : null}
            {!resource.loading && !resource.error && canLoadOlder ? (
              <View style={styles.loadOlderWrap}>
                <Pressable
                  onPress={() => { void loadOlderMessages(); }}
                  disabled={loadingOlder}
                  style={styles.loadOlderButton}
                  accessibilityRole="button"
                  accessibilityLabel="Xem tin nhắn cũ hơn"
                >
                  {loadingOlder
                    ? <ActivityIndicator size="small" color={theme.brand} />
                    : <Text style={styles.loadOlderText}>Xem tin nhắn cũ hơn</Text>}
                </Pressable>
                {olderError ? <Text style={styles.loadOlderError}>{olderError}</Text> : null}
              </View>
            ) : null}
            {!resource.loading && !resource.error && !thread.length ? <EmptyState title="Bắt đầu cuộc trò chuyện" message="Gửi lời chào đầu tiên nhé." /> : null}
            {!resource.loading && !resource.error && isSearching && !visibleMessages.length ? (
              <EmptyState title="Không tìm thấy tin nhắn" message="Thử từ khóa khác." />
            ) : null}
            {visibleMessages.length > 0 ? (
              <View style={styles.dateDividerWrap}>
                <View style={styles.dateDividerPill}>
                  <Text style={styles.dateDividerText}>
                    {/^\d{1,2}:\d{2}$/.test(visibleMessages[visibleMessages.length - 1].time)
                      ? `${visibleMessages[visibleMessages.length - 1].time} · `
                      : ''}Hôm nay
                  </Text>
                </View>
              </View>
            ) : null}
            {!resource.loading && !resource.error && visibleMessages.map((message, index) => {
              if (message.messageType === 'system') {
                return (
                  <View key={message.id} style={styles.systemMessageRow}>
                    <View style={styles.systemMessageCard}>
                      <CalendarDays size={14} color={theme.brand} />
                      <Text style={styles.systemMessageText}>{message.text}</Text>
                      {message.time ? <Text style={styles.systemMessageTime}>{message.time}</Text> : null}
                    </View>
                  </View>
                );
              }
              if (message.callEvent) {
                const call = message.callEvent;
                const missed = isMissedCallEntry(call);
                const isRed = isRedCallEvent(call);
                const callColor = isRed ? '#C62828' : '#16A34A';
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
                const canCallbackCard = Boolean(
                  isRed
                  && !conversationReadOnly
                  && user
                  && user.role !== route.params.participantRole
                  && (route.params.participantRole === 'student' || route.params.participantRole === 'teacher')
                  && route.params.participantId,
                );
                return (
                  <View key={message.id} style={styles.callEventRow}>
                    <View style={[styles.callEventCard, isRed && styles.callEventCardMissed]}>
                      <CallIcon size={15} color={callColor} />
                      <View style={styles.callEventCopy}>
                        <Text style={[styles.callEventTitle, { color: callColor }]}>{message.text}{duration}</Text>
                        <Text style={styles.callEventSubtitle}>
                          {call.direction === 'outgoing' ? `Cuộc gọi đi${call.participantName ? ` · ${call.participantName}` : ''}` : `Cuộc gọi đến${call.participantName ? ` · ${call.participantName}` : ''}`}
                          {message.time ? ` · ${message.time}` : ''}
                        </Text>
                      </View>
                      {canCallbackCard ? (
                        <Pressable
                          onPress={() => {
                            void markCallsSeen({ conversationId: route.params.conversationId }).catch(() => { });
                            const callId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
                            navigation.navigate('Call', {
                              callId,
                              conversationId: route.params.conversationId,
                              conversationName,
                              participantId: route.params.participantId!,
                              participantRole: route.params.participantRole!,
                              participantName: conversationName,
                              direction: 'outgoing',
                            });
                          }}
                          style={({ pressed }) => [styles.callEventCallbackBtn, pressed && styles.callEventCallbackBtnPressed]}
                          accessibilityRole="button"
                          accessibilityLabel={`Gọi lại ${conversationName}`}
                        >
                          <Phone size={12} color="#FFFFFF" />
                          <Text style={styles.callEventCallbackText}>Gọi lại</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              }
              const isMine = message.mine;
              const bubbleWidth = bubbleWidthsRef.current[message.id] || 0;
              const menuAlignLeft = isMine
                ? bubbleWidth >= windowWidth * 0.45
                : bubbleWidth < windowWidth * 0.45;
              const reactionPopupAlignLeft = !isMine && bubbleWidth < windowWidth * 0.45;
              const previousMessage = visibleMessages[index - 1];
              const nextMessage = visibleMessages[index + 1];
              const sameSenderAsPrev = Boolean(
                previousMessage
                && (
                  message.mine
                  || (previousMessage.senderId && message.senderId
                    ? String(previousMessage.senderId) === String(message.senderId)
                    : (!previousMessage.senderName || !message.senderName || previousMessage.senderName === message.senderName))
                ),
              );
              const sameSenderAsNext = Boolean(
                nextMessage
                && (
                  message.mine
                  || (nextMessage.senderId && message.senderId
                    ? String(nextMessage.senderId) === String(message.senderId)
                    : (!nextMessage.senderName || !message.senderName || nextMessage.senderName === message.senderName))
                ),
              );
              const continuesPreviousGroup = Boolean(
                previousMessage
                && previousMessage.mine === message.mine
                && sameSenderAsPrev,
              );
              const endsSenderGroup = !nextMessage
                || nextMessage.mine !== message.mine
                || !sameSenderAsNext;
              const isGroupedMessage = continuesPreviousGroup || !endsSenderGroup;
              const reactionCounts = Array.from(new Set((message.reactions || []).map((reaction) => reaction.type)))
                .map((type) => ({
                  type,
                  emoji: getChatReactionEmoji(type),
                  count: message.reactions?.filter((reaction) => reaction.type === type).length || 0,
                }))
                .filter((reaction) => reaction.emoji);
              const isActive = optionsMenuMsgId === message.id || reactionPopupMsgId === message.id;
              const isAiSupportAssistantMessage = isAiSupportConversation
                && !message.mine
                && message.senderId === 'ai_support'
                && !message.recalled;
              const isAiAutoReplyMsg = !isAiSupportConversation
                && !message.mine
                && !message.recalled
                && (message.senderType === 'ai' || message.aiMetadata?.source === 'ai_auto_reply' || message.senderId === 'ai_support');
              const isAiAssistantRow = !isMine && (
                isAiSupportAssistantMessage
                || isAiAutoReplyMsg
                || message.senderId === 'ai_support'
                || isAiSupportConversation
              );
              const aiReplyPresentation = isAiSupportAssistantMessage && !message.attachmentType
                ? getAiSupportReplyPresentation(message.text)
                : { content: message.text, suggestions: [] as string[] };
              const promptChips = isAiSupportAssistantMessage
                && !isPreview
                && !isSearching
                && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE
                ? lastAiWelcomeIndex === index && showAiWelcomeChips
                  ? aiWelcomeChips
                  : aiReplyPresentation.suggestions.map((label, suggestionIndex) => ({
                    id: `suggestion-${suggestionIndex}`,
                    label,
                  }))
                : [];
              const showReactionControls = !isAiAssistantRow && !conversationReadOnly && (
                Platform.OS !== 'web'
                || hoverMsgId === message.id
                || reactionPopupMsgId === message.id
              );
              const showActions = (
                optionsMenuMsgId === message.id
                || (Platform.OS === 'web' && hoverMsgId === message.id && reactionPopupMsgId !== message.id)
              );
              const rowHoverProps: any = Platform.OS === 'web'
                ? {
                  onMouseEnter: () => setHoverMsgId(message.id),
                  onMouseLeave: () => setHoverMsgId((cur) => (cur === message.id ? null : cur)),
                }
                : {};

              const bubble = (
                <View
                  style={[
                    styles.bubbleWrap,
                    !isMine && styles.bubbleWrapOther,
                    isAiAssistantRow && styles.bubbleWrapAi,
                  ]}
                  onLayout={(event) => { bubbleWidthsRef.current[message.id] = event.nativeEvent.layout.width; }}
                >
                  <View
                    style={[
                      styles.bubble,
                      isMine ? styles.bubbleMine : styles.bubbleOther,
                      (isAiSupportAssistantMessage || isAiAutoReplyMsg) && styles.bubbleAiSupport,
                      isAiAutoReplyMsg && styles.bubbleAiAutoReply,
                      message.attachmentType === 'image' && styles.imageMessageBubble,
                      message.recalled && styles.recalledMessageBubble,
                      message.stickerId && !message.text && !message.attachmentName && !message.gifLabel ? styles.stickerBubble : null,
                      pinnedId === message.id && styles.pinnedBubble,
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        if (Platform.OS === 'web') {
                          setHoverMsgId((cur) => (cur === message.id ? null : message.id));
                        } else {
                          handleMessageMenu(message);
                        }
                      }}
                      onLongPress={() => handleMessageMenu(message)}
                      delayLongPress={350}
                      accessibilityRole="button"
                      accessibilityLabel={isMine ? 'Tin nhắn của tôi' : 'Tin nhắn'}
                    >
                      {message.replyToText && !isAiSupportConversation ? (
                        <View style={isMine ? styles.replyPreviewMine : styles.replyPreviewOther}>
                          <Text numberOfLines={1} style={isMine ? styles.replyPreviewTextMine : styles.replyPreviewTextOther}>↪ {message.replyToText}</Text>
                        </View>
                      ) : null}
                      {message.recalled ? (
                        <View style={styles.recalledMessageContent}>
                          <RotateCcw size={12} color="#9CA3AF" />
                          <Text style={styles.recalledMessageText}>Tin nhắn đã được thu hồi</Text>
                        </View>
                      ) : message.stickerId ? (
                        <Image
                          source={getChatStickerImage(message.stickerId)}
                          style={styles.chatSticker}
                          resizeMode="contain"
                          accessibilityLabel={CHAT_STICKERS.find((sticker) => sticker.id === message.stickerId)?.name || 'Sticker'}
                        />
                      ) : message.sticker ? (
                        <Text style={styles.sticker}>{message.sticker}</Text>
                      ) : null}
                      {pinnedId === message.id ? (
                        <View style={styles.messagePinnedLabel}>
                          <Pin size={10} color="#1D4ED8" />
                          <Text style={styles.messagePinnedLabelText}>Đã ghim</Text>
                        </View>
                      ) : null}
                      {message.gifLabel ? (
                        <View style={styles.chatGif}>
                          <Text style={styles.chatGifText}>GIF</Text>
                          <Text style={isMine ? styles.messageTextMine : styles.messageTextOther}>{message.gifLabel}</Text>
                        </View>
                      ) : null}
                      {isAiAutoReplyMsg ? (
                        <View style={styles.aiAutoReplyIdentityRow}>
                          <Text style={styles.aiAutoReplySenderName}>GiaSuTinHoc24h AI</Text>
                          <View style={styles.aiAutoReplyBadgePill}>
                            <Text style={styles.aiAutoReplyBadgeText}>Trợ lý AI</Text>
                          </View>
                        </View>
                      ) : null}
                      {message.text && !message.recalled && message.attachmentType !== 'file' ? (
                        message.attachmentType === 'image' ? (
                          <View style={[styles.imageCaption, isMine ? styles.imageCaptionMine : styles.imageCaptionOther]}>
                            <MessageRichText text={aiReplyPresentation.content} mine={isMine} />
                          </View>
                        ) : (
                          <MessageRichText text={aiReplyPresentation.content} mine={isMine} />
                        )
                      ) : null}
                    </Pressable>
                    {message.attachmentName && !message.recalled ? (
                      <Pressable
                        onPress={() => { void openAttachment(message.attachmentUrl); }}
                        onLongPress={() => handleMessageMenu(message)}
                        delayLongPress={350}
                        accessibilityRole="button"
                        accessibilityLabel={message.attachmentType === 'image' ? `Xem ảnh ${message.attachmentName}` : `Mở tệp ${message.attachmentName}`}
                      >
                        {message.attachmentType === 'image' && message.attachmentUrl ? (
                          <Image source={getMobileImageSource(message.attachmentUrl)} style={styles.messageImageAttachment} resizeMode="contain" />
                        ) : message.attachmentType !== 'image' ? (
                          <View style={[styles.fileAttachmentCard, isMine ? styles.fileAttachmentCardMine : styles.fileAttachmentCardOther]}>
                            <View style={[styles.fileTypeBadge, { backgroundColor: getChatAttachmentType(message.attachmentName).color }]}>
                              <Text style={styles.fileTypeBadgeText}>{getChatAttachmentType(message.attachmentName).extension}</Text>
                            </View>
                            <View style={styles.fileAttachmentInfo}>
                              <Text numberOfLines={1} style={styles.fileAttachmentName}>{message.attachmentName}</Text>
                              <Text numberOfLines={1} style={styles.fileAttachmentType}>{getChatAttachmentType(message.attachmentName).label}</Text>
                            </View>
                          </View>
                        ) : null}
                      </Pressable>
                    ) : null}
                    {message.text && message.attachmentType === 'file' && !message.recalled ? (
                      <Text style={[styles.fileAttachmentCaption, isMine ? styles.messageTextMine : styles.messageTextOther]}>{message.text}</Text>
                    ) : null}
                    {endsSenderGroup && message.time ? (
                      <Text style={styles.messageBubbleTime}>{message.time}</Text>
                    ) : null}
                    {isAiAutoReplyMsg ? (
                      <Text style={styles.aiAutoReplyFooterCaption}>
                        {message.aiMetadata?.caption || 'AI tự động phản hồi vì giảng viên chưa trả lời trong thời gian chờ.'}
                      </Text>
                    ) : null}
                  </View>

                  {/* Bottom-right Corner: Reactions Badge + Like Button */}
                  {!isAiAssistantRow && !isAiSupportConversation && !message.recalled && (reactionCounts.length > 0 || showReactionControls) ? (
                    <View style={styles.bubbleBottomRight}>
                      {reactionCounts.map(({ type, emoji, count }) => (
                        <Pressable
                          key={type}
                          disabled={conversationReadOnly}
                          onPress={() => { void toggleMessageReaction(message.id, emoji!); }}
                          style={styles.reactionBadge}
                          accessibilityRole="button"
                          accessibilityLabel={`Cảm xúc ${type}, ${count}`}
                        >
                          <Text style={styles.reactionBadgeEmoji}>{emoji}</Text>
                          {count > 1 ? <Text style={styles.reactionBadgeCount}>{count}</Text> : null}
                        </Pressable>
                      ))}

                      {showReactionControls ? (
                        <View
                          style={styles.likeCornerContainer}
                          // @ts-ignore web-only hover events
                          onMouseEnter={() => handleLikeHoverIn(message.id)}
                          onMouseLeave={handleLikeHoverOut}
                        >
                          {reactionPopupMsgId === message.id ? (
                            <View
                              style={[
                                styles.reactionPopupBridge,
                                {
                                  width: Math.min(174, windowWidth - 24),
                                  left: reactionPopupAlignLeft ? 0 : undefined,
                                  right: reactionPopupAlignLeft ? undefined : -10,
                                },
                              ]}
                            >
                              <View style={styles.reactionPopupBar}>
                                {ALL_REACTIONS.map((emoji) => (
                                  <Pressable
                                    key={emoji}
                                    onPress={() => {
                                      void toggleMessageReaction(message.id, emoji);
                                      setReactionPopupMsgId(null);
                                    }}
                                    style={({ hovered, pressed }: any) => [
                                      styles.reactionPopupEmojiBtn,
                                      message.reaction === emoji && styles.reactionPopupEmojiBtnSelected,
                                      (hovered || pressed) && styles.reactionPopupEmojiBtnHover,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Cảm xúc ${emoji}`}
                                  >
                                    <Text style={styles.reactionPopupEmojiText}>{emoji}</Text>
                                  </Pressable>
                                ))}
                              </View>
                            </View>
                          ) : null}
                          <Pressable
                            onPress={() => {
                              setReactionPopupMsgId((current) => current === message.id ? null : message.id);
                            }}
                            onLongPress={() => setReactionPopupMsgId(message.id)}
                            delayLongPress={280}
                            style={[styles.likeCornerBtn, message.reaction ? styles.likeCornerBtnActive : null]}
                            accessibilityRole="button"
                            accessibilityLabel={message.reaction ? `Đã thả ${message.reaction}` : 'Thích'}
                          >
                            {message.reaction ? (
                              <Text style={styles.likeCornerEmojiText}>{message.reaction}</Text>
                            ) : (
                              <ThumbsUp size={12} color="#64748B" />
                            )}
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );

              const actions = isAiSupportConversation ? null : (
                <View
                  style={[
                    isMine ? styles.msgActionsMine : styles.msgActionsOther,
                    !showActions && styles.msgActionsHidden,
                    isActive && { zIndex: 999999 },
                  ]}
                  pointerEvents={showActions ? 'auto' : 'none'}
                >
                  <View style={styles.actionBtnsPill}>
                    {!conversationReadOnly ? (
                      <Pressable
                        onPress={() => {
                          setReplyingTo(message);
                          setOptionsMenuMsgId(null);
                        }}
                        style={({ hovered }: any) => [styles.msgActionBtn, hovered && styles.msgActionBtnHover]}
                        accessibilityRole="button"
                        accessibilityLabel="Trả lời"
                      >
                        <Reply size={14} color="#64748B" />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => {
                        setOptionsMenuMsgId((cur) => (cur === message.id ? null : message.id));
                        setReactionPopupMsgId(null);
                      }}
                      style={({ hovered }: any) => [
                        styles.msgActionBtn,
                        (hovered || optionsMenuMsgId === message.id) && styles.msgActionBtnHover,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Tùy chọn"
                    >
                      <MoreHorizontal size={14} color={optionsMenuMsgId === message.id ? '#1E293B' : '#64748B'} />
                    </Pressable>
                  </View>

                  {optionsMenuMsgId === message.id ? (
                    <View
                      nativeID="chat-options-menu"
                      style={[
                        isMine ? styles.optionsMenuCardMine : styles.optionsMenuCardOther,
                        { width: Math.min(188, windowWidth - 32), left: menuAlignLeft ? 0 : undefined, right: menuAlignLeft ? undefined : 0 },
                      ]}
                    >
                      {!isAiAssistantRow && message.attachmentUrl && message.attachmentName && !message.recalled ? (
                        <Pressable
                          onPress={() => {
                            setOptionsMenuMsgId(null);
                            void downloadAttachment(message);
                          }}
                          style={({ pressed, hovered }: any) => [
                            styles.optionsMenuItem,
                            (pressed || hovered) && styles.optionsMenuItemPressed,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel="Tải tệp"
                        >
                          <Download size={16} color="#475569" />
                          <Text style={styles.optionsMenuItemText}>Tải {message.attachmentType === 'image' ? 'ảnh' : 'tệp'}</Text>
                        </Pressable>
                      ) : null}
                      {!isAiAssistantRow && !message.recalled && !conversationReadOnly ? (
                        <Pressable
                          onPress={() => handleTogglePin(message.id)}
                          style={({ pressed, hovered }: any) => [
                            styles.optionsMenuItem,
                            (pressed || hovered) && styles.optionsMenuItemPressed,
                          ]}
                          accessibilityRole="button"
                        >
                          {pinnedId === message.id ? <PinOff size={16} color="#475569" /> : <Pin size={16} color="#475569" />}
                          <Text numberOfLines={1} style={styles.optionsMenuItemText}>
                            {pinnedId === message.id ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
                          </Text>
                        </Pressable>
                      ) : null}
                      {!message.recalled && message.text ? (
                        <Pressable
                          onPress={() => handleCopyMessage(message.text)}
                          style={({ pressed, hovered }: any) => [
                            styles.optionsMenuItem,
                            (pressed || hovered) && styles.optionsMenuItemPressed,
                          ]}
                          accessibilityRole="button"
                        >
                          <Copy size={16} color="#475569" />
                          <Text style={styles.optionsMenuItemText}>Copy tin nhắn</Text>
                        </Pressable>
                      ) : null}
                      {isMine && !message.recalled ? (
                        <Pressable
                          onPress={() => handleRecallMessage(message.id)}
                          style={({ pressed, hovered }: any) => [
                            styles.optionsMenuItem,
                            (pressed || hovered) && styles.optionsMenuItemPressed,
                          ]}
                          accessibilityRole="button"
                        >
                          <RotateCcw size={16} color="#D97706" />
                          <Text style={[styles.optionsMenuItemText, styles.optionsMenuItemAmber]}>Thu hồi</Text>
                        </Pressable>
                      ) : null}
                      {!isAiAssistantRow ? (<Pressable
                        onPress={() => handleDeleteForMe(message.id)}
                        style={({ pressed, hovered }: any) => [
                          styles.optionsMenuItem,
                          styles.optionsMenuItemBorderTop,
                          (pressed || hovered) && styles.optionsMenuItemPressed,
                        ]}
                        accessibilityRole="button"
                      >
                        <Trash2 size={16} color={brandScale[600]} />
                        <Text style={[styles.optionsMenuItemText, styles.optionsMenuItemRed]}>Xóa chỉ ở phía tôi</Text>
                      </Pressable>) : null}
                      {!isMine && !message.recalled && !isAiSupportConversation && !isPreview ? (
                        <Pressable
                          onPress={() => {
                            setOptionsMenuMsgId(null);
                            setReportReason('inappropriate');
                            setReportDetails('');
                            setReportTarget({
                              messageId: message.id,
                              reportedUserId: message.senderId || chatPeerId,
                              reportedUserRole: message.senderRole || route.params.participantRole,
                              label: message.senderName || 'tin nhắn này',
                            });
                          }}
                          style={({ pressed, hovered }: any) => [
                            styles.optionsMenuItem,
                            styles.optionsMenuItemBorderTop,
                            (pressed || hovered) && styles.optionsMenuItemPressed,
                          ]}
                          accessibilityRole="button"
                        >
                          <Flag size={16} color={brandScale[600]} />
                          <Text style={[styles.optionsMenuItemText, styles.optionsMenuItemRed]}>Báo cáo vi phạm</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );

              if (isMine) {
                return (
                  <View
                    key={message.id}
                    style={[styles.messageRowMine, isGroupedMessage && styles.messageRowGrouped, isActive && styles.messageRowActive]}
                    {...rowHoverProps}
                  >
                    <View style={[styles.messageMineContainer, isActive && { zIndex: 999999 }]}>
                      <View style={[styles.bubbleAndActionsRowMine, isActive && { zIndex: 999999 }]}>
                        {actions}
                        {bubble}
                      </View>
                      {!isAiSupportConversation && endsSenderGroup ? (
                        <View style={styles.msgFooterMine}>
                          {!message.recipientRejected ? (
                            <View style={styles.readStatusWrap}>
                              <Clock size={12} color="#94A3B8" />
                              <Text style={styles.readStatusText}>
                                {message.state === 'read' ? 'Đã xem' : 'Chưa đọc'}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                      {message.recipientRejected && !message.recalled ? (
                        <Text style={styles.messageRejectedNotice}>Người nhận từ chối tin nhắn.</Text>
                      ) : null}
                    </View>
                  </View>
                );
              }

              const groupParticipant = isGroupConversation && message.senderId
                ? groupDetails?.groupParticipants?.find((p) => String(p.userId) === String(message.senderId))
                : undefined;
              const resolvedSenderName = (message.senderName && message.senderName.trim())
                || (groupParticipant?.name && groupParticipant.name.trim())
                || 'Thành viên';
              const resolvedSenderRole = message.senderRole || groupParticipant?.role || route.params.participantRole || 'student';
              const resolvedSenderAdminRole = message.senderAdminRole || groupParticipant?.adminRole || (!isGroupConversation ? route.params.participantAdminRole : null);
              const resolvedSenderAvatarUri = message.senderAvatarUri
                || groupParticipant?.avatar
                || (!isGroupConversation ? route.params.participantAvatarUri : undefined);
              const showGroupSenderHeader = isGroupConversation
                && !message.mine
                && !isAiAutoReplyMsg
                && message.senderId !== 'ai_support';
              const senderRoleBadgeInfo = showGroupSenderHeader
                ? groupSenderRoleBadge(resolvedSenderRole, resolvedSenderAdminRole)
                : null;

              return (
                <View
                  key={message.id}
                  style={[
                    styles.messageRowOther,
                    isAiAssistantRow && styles.messageRowAiAssistant,
                    isGroupedMessage && styles.messageRowGrouped,
                    isActive && styles.messageRowActive,
                  ]}
                  {...rowHoverProps}
                >
                  <View style={styles.otherAvatarWrap}>
                    {(() => {
                      if (message.senderId === 'ai_support' || isAiSupportConversation) {
                        return (
                          <AiRobotAvatar
                            size={32}
                            borderRadius={16}
                            borderWidth={1}
                            borderColor="#E2E8F0"
                          />
                        );
                      }
                      const senderRole = isGroupConversation || isAiSupportConversation
                        ? resolvedSenderRole
                        : route.params.participantRole;
                      const senderAdminRole = isGroupConversation || isAiSupportConversation
                        ? resolvedSenderAdminRole
                        : route.params.participantAdminRole;
                      const senderAvatarSource = getContactAvatarSource(
                        senderRole,
                        senderAdminRole,
                        resolvedSenderAvatarUri,
                      );
                      if (senderAvatarSource) {
                        return <Image source={senderAvatarSource} style={styles.otherAvatarImg} />;
                      }
                      const senderBadge = getRoleBadgeConfig(senderRole, senderAdminRole);
                      return (
                        <View
                          style={[
                            styles.otherAvatarImg,
                            styles.avatarInitialsCircle,
                            { backgroundColor: isDark ? `${senderBadge.bg}30` : `${senderBadge.bg}1A` },
                          ]}
                        >
                          <Text style={[styles.otherAvatarInitialsText, { color: isDark ? '#F8FAFC' : senderBadge.bg }]}>
                            {getAvatarInitials(resolvedSenderName || conversationName)}
                          </Text>
                        </View>
                      );
                    })()}
                  </View>
                  <View
                    style={[
                      styles.messageOtherContainer,
                      isAiAssistantRow && styles.messageOtherContainerAi,
                      isActive && { zIndex: 999999 },
                    ]}
                  >
                    {showGroupSenderHeader ? (
                      <View style={styles.groupSenderHeader}>
                        <Text numberOfLines={1} style={styles.groupSenderName}>{resolvedSenderName}</Text>
                        {senderRoleBadgeInfo ? (
                          <View style={[styles.groupSenderRolePill, { backgroundColor: senderRoleBadgeInfo.bg }]}>
                            <Text style={styles.groupSenderRoleText}>{senderRoleBadgeInfo.label}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                    <View
                      style={[
                        styles.bubbleAndActionsRowOther,
                        isAiAssistantRow && styles.bubbleAndActionsRowAi,
                        isActive && { zIndex: 999999 },
                      ]}
                    >
                      {bubble}
                      {actions}
                    </View>
                    {promptChips.length ? (
                      <View style={styles.aiSupportPromptList}>
                        {promptChips.map((prompt) => (
                          <Pressable
                            key={prompt.id}
                            onPress={() => { void send(translateText(prompt.label, getCurrentLanguage())); }}
                            disabled={sending}
                            style={[styles.aiSupportPromptButton, sending && styles.aiSupportPromptButtonDisabled]}
                            accessibilityRole="button"
                            accessibilityLabel={`Hỏi trợ lý: ${prompt.label}`}
                          >
                            <Text style={styles.aiSupportPromptText}>{prompt.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
            {((isAiSupportConversation && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE && (sending || aiAwaitingReply || peerTyping)) || (!isAiSupportConversation && (peerTyping || aiAwaitingReply))) ? (
              <View style={styles.typingIndicator}>
                <Text style={styles.typingIndicatorText}>
                  {isAiSupportConversation && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE
                    ? 'AI đang trả lời'
                    : `${route.params.conversationName || 'Đối phương'} đang nhập...`}
                </Text>
                {isAiSupportConversation && aiSupportStatus === AI_SUPPORT_STATUS.AI_ACTIVE ? (
                  <TypingDots color="#475569" size={5} />
                ) : null}
              </View>
            ) : null}
            {((canShowEscalate && !peerTyping && !aiAwaitingReply) || aiSessionEnded) ? (
              <View style={styles.aiFeedbackContainer}>
                {!aiSessionEnded && (!aiFeedbackPhase || aiFeedbackPhase === 'agree') ? (
                  <View style={styles.aiFeedbackSection}>
                    <Text style={styles.aiFeedbackTitle}>Bạn đồng ý câu trả lời này không?</Text>
                    <View style={styles.aiFeedbackRow}>
                      <Pressable
                        onPress={handleAiAgree}
                        style={({ pressed }) => [styles.aiFeedbackBtnAgree, pressed && { opacity: 0.8 }]}
                        accessibilityRole="button"
                        accessibilityLabel="Đồng ý câu trả lời"
                      >
                        <Check size={14} color="#166534" />
                        <Text style={styles.aiFeedbackBtnAgreeText}>Có</Text>
                      </Pressable>
                      <Pressable
                        onPress={handleAiDisagree}
                        style={({ pressed }) => [styles.aiFeedbackBtnDisagree, pressed && { opacity: 0.8 }]}
                        accessibilityRole="button"
                        accessibilityLabel="Không đồng ý câu trả lời"
                      >
                        <X size={14} color="#475569" />
                        <Text style={styles.aiFeedbackBtnDisagreeText}>Không</Text>
                      </Pressable>
                    </View>
                    <Pressable
                      onPress={() => { void handleEndAiSession(); }}
                      style={({ pressed }) => [styles.aiEndSessionChip, pressed && { opacity: 0.8 }]}
                      accessibilityRole="button"
                      accessibilityLabel="Kết thúc phiên hỗ trợ"
                    >
                      <Text style={styles.aiEndSessionChipText}>Đã hỗ trợ xong · Kết thúc phiên</Text>
                    </Pressable>
                  </View>
                ) : null}

                {aiFeedbackPhase === 'disagree_reason' ? (
                  <View style={styles.aiFeedbackSection}>
                    <Text style={styles.aiFeedbackTitle}>Bạn chưa hài lòng vì?</Text>
                    <View style={styles.aiReasonCol}>
                      {[
                        { label: 'Tôi không hiểu chỗ này', value: 'unclear' },
                        { label: 'Câu trả lời chưa đúng trọng tâm', value: 'offtopic' },
                        { label: 'Nội dung còn ít quá', value: 'too_short' },
                      ].map((r) => (
                        <Pressable
                          key={r.value}
                          onPress={() => void handleAiDisagreeReason(r.value)}
                          style={({ pressed }) => [styles.aiReasonBtn, pressed && { backgroundColor: '#EFF6FF' }]}
                          accessibilityRole="button"
                          accessibilityLabel={r.label}
                        >
                          <MessageSquare size={14} color="#94A3B8" />
                          <Text style={styles.aiReasonText}>{r.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}

                {aiFeedbackPhase === 're_explain' ? (
                  <View style={styles.aiReExplainNotice}>
                    <Text style={styles.aiReExplainText}>Trợ lý AI đang giải thích thêm cho bạn…</Text>
                  </View>
                ) : null}

                {aiFeedbackPhase === 'disagree2' ? (
                  <View style={styles.aiFeedbackSection}>
                    <Text style={styles.aiFeedbackTitle}>Bạn có đồng ý với kết quả tiếp theo này không?</Text>
                    <View style={styles.aiFeedbackRow}>
                      <Pressable
                        onPress={handleAiAgree}
                        style={({ pressed }) => [styles.aiFeedbackBtnAgree, pressed && { opacity: 0.8 }]}
                      >
                        <Check size={14} color="#166534" />
                        <Text style={styles.aiFeedbackBtnAgreeText}>Có</Text>
                      </Pressable>
                      <Pressable
                        onPress={handleAiDisagree2}
                        style={({ pressed }) => [styles.aiFeedbackBtnDisagree, pressed && { opacity: 0.8 }]}
                      >
                        <X size={14} color="#475569" />
                        <Text style={styles.aiFeedbackBtnDisagreeText}>Không</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {aiFeedbackPhase === 'final_choice' ? (
                  <View style={styles.aiFeedbackSection}>
                    <Text style={styles.aiFeedbackTitle}>Bạn muốn?</Text>
                    <View style={styles.aiReasonCol}>
                      <Pressable
                        onPress={() => void handleAiFinalExplain()}
                        style={({ pressed }) => [styles.aiFinalExplainBtn, pressed && { opacity: 0.8 }]}
                      >
                        <Bot size={14} color="#0284C7" />
                        <Text style={styles.aiFinalExplainText}>Giải thích thêm 1 lần nữa</Text>
                      </Pressable>
                      <Pressable
                        disabled={aiSupportBusy}
                        onPress={() => void handleAiFinalStaff()}
                        style={({ pressed }) => [styles.aiFinalStaffBtn, pressed && { opacity: 0.8 }, aiSupportBusy && { opacity: 0.5 }]}
                      >
                        {aiSupportBusy ? <ActivityIndicator size="small" color="#92400E" /> : <UserRound size={14} color="#92400E" />}
                        <Text style={styles.aiFinalStaffText}>Gặp nhân viên trực tiếp</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {aiFeedbackPhase === 'more' ? (
                  <View style={styles.aiFeedbackSection}>
                    <Text style={styles.aiFeedbackTitle}>Bạn cần hỗ trợ thêm câu hỏi nào nữa không?</Text>
                    <View style={styles.aiFeedbackRow}>
                      <Pressable
                        onPress={handleAiMoreYes}
                        style={({ pressed }) => [styles.aiFeedbackBtnAgree, pressed && { opacity: 0.8 }]}
                      >
                        <Check size={14} color="#166534" />
                        <Text style={styles.aiFeedbackBtnAgreeText}>Có</Text>
                      </Pressable>
                      <Pressable
                        onPress={handleAiMoreNo}
                        style={({ pressed }) => [styles.aiFeedbackBtnDisagree, pressed && { opacity: 0.8 }]}
                      >
                        <X size={14} color="#475569" />
                        <Text style={styles.aiFeedbackBtnDisagreeText}>Không</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {aiFeedbackPhase === 'invite' ? (
                  <View style={styles.aiInviteNotice}>
                    <Text style={styles.aiInviteText}>Mời bạn đặt câu hỏi.</Text>
                  </View>
                ) : null}

                {aiSessionEnded ? (
                  <View style={styles.aiEndedNotice}>
                    <Text style={styles.aiEndedTitle}>Phiên trả lời với Trợ lý AI đã kết thúc</Text>
                    <Text style={styles.aiEndedText}>Xin chào, hẹn gặp lại bạn.</Text>
                    <View style={styles.aiEndedActionsRow}>
                      <Pressable
                        onPress={() => { void handleStartNewAiSession(); }}
                        disabled={aiSupportBusy}
                        style={({ pressed }) => [styles.aiRestartSessionBtn, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                        accessibilityLabel="Bắt đầu phiên mới"
                      >
                        <RotateCcw size={14} color="#334155" />
                        <Text style={styles.aiRestartSessionBtnText}>Bắt đầu phiên mới</Text>
                      </Pressable>
                      <Pressable
                        onPress={returnToInbox}
                        style={({ pressed }) => [styles.aiCloseSessionBtn, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                        accessibilityLabel="Đóng phiên hỗ trợ"
                      >
                        <Text style={styles.aiCloseSessionBtnText}>Đóng</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ChromeScrollView>
        </View>
        {replyingTo && !isAiSupportConversation && !conversationReadOnly ? (
          <View style={styles.replyBar}>
            <Text numberOfLines={1} style={styles.replyBarText}>
              Trả lời: {replyingTo.recalled ? 'Tin nhắn đã được thu hồi' : replyingTo.text || replyingTo.attachmentName || (replyingTo.stickerId ? '[Sticker]' : 'Tin nhắn')}
            </Text>
            <Pressable onPress={() => setReplyingTo(null)} accessibilityRole="button" accessibilityLabel="Hủy trả lời"><Text style={styles.cancelReply}>×</Text></Pressable>
          </View>
        ) : null}
        {
          selectedAttachment && !conversationReadOnly ? (
            <View style={styles.replyBar}>
              <Text numberOfLines={1} style={styles.replyBarText}>Tệp đã chọn: {selectedAttachment.name}</Text>
              <Pressable onPress={() => setSelectedAttachment(null)} accessibilityRole="button" accessibilityLabel="Bỏ tệp đã chọn"><Text style={styles.cancelReply}>×</Text></Pressable>
            </View>
          ) : null
        }
        {
          aiAutoReplyStatusNotice && !conversationReadOnly ? (
            <View
              style={[
                styles.aiAutoReplyStatusBar,
                aiAutoReplyStatusNotice.tone === 'amber' && styles.aiAutoReplyStatusBarAmber,
                aiAutoReplyStatusNotice.tone === 'slate' && styles.aiAutoReplyStatusBarSlate,
              ]}
            >
              <Sparkles
                size={14}
                color={aiAutoReplyStatusNotice.tone === 'amber' ? '#B45309' : aiAutoReplyStatusNotice.tone === 'slate' ? '#475569' : '#15803D'}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.aiAutoReplyStatusText,
                  aiAutoReplyStatusNotice.tone === 'amber' && styles.aiAutoReplyStatusTextAmber,
                  aiAutoReplyStatusNotice.tone === 'slate' && styles.aiAutoReplyStatusTextSlate,
                ]}
              >
                {aiAutoReplyStatusNotice.text}
              </Text>
            </View>
          ) : null
        }
        {
          conversationReadOnly ? (
            <View style={[styles.composerBar, styles.composerLocked]} accessibilityRole="text">
              <Lock size={16} color="#94A3B8" />
              <Text style={styles.composerLockedText}>{conversationReadOnlyReason}</Text>
            </View>
          ) : aiQuotaLocked ? (
            <AiQuotaOutNotice
              onUpgrade={user?.role === 'student' ? () => openAiPackagesModal(null) : null}
              onAskStaff={() => { void navigateToHumanSupport(); }}
              askingStaff={aiSupportBusy}
            />
          ) : aiSessionEnded ? (
            <View style={[styles.composerBar, styles.composerLocked]} accessibilityRole="text">
              <Check size={16} color="#16A34A" />
              <Text style={styles.composerLockedText}>Phiên hỗ trợ với Trợ lý AI đã kết thúc.</Text>
              <Pressable
                onPress={() => { void handleStartNewAiSession(); }}
                disabled={aiSupportBusy}
                style={({ pressed }) => [styles.aiRestartFooterBtn, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel="Hỏi phiên mới"
              >
                <Text style={styles.aiRestartFooterBtnText}>Phiên mới</Text>
              </Pressable>
            </View>
          ) : (
            <ConversationComposerBar
              draftKey={draftKey}
              draftRef={draftRef}
              clearDraftRef={clearComposerDraftRef}
              appendDraftRef={appendComposerDraftRef}
              conversationReadOnly={conversationReadOnly}
              isPreview={isPreview}
              conversationId={route.params.conversationId}
              isAiSupportConversation={isAiSupportConversation}
              userName={user?.name}
              sending={sending}
              hasSelectedAttachment={Boolean(selectedAttachment)}
              canManageAiAutoReply={canManageAiAutoReply}
              aiAutoReplyEnabled={Boolean(aiAutoReplyState?.enabled)}
              windowWidth={windowWidth}
              stopTyping={stopTyping}
              typingActiveRef={typingActiveRef}
              typingStopTimerRef={typingStopTimerRef}
                    onSend={() => { void send(); }}
              onOpenAttachmentPicker={() => setPicker('attachment')}
              onPickCamera={() => { if (isPreview) setPicker('attachment'); else void pickImage(true); }}
              onPickDocument={() => { if (isPreview) setPicker('attachment'); else void pickDocument(); }}
              onOpenStickerPicker={() => setPicker('sticker')}
              hideStickerPicker={isAiSupportConversation}
              onOpenAiModal={() => {
                Keyboard.dismiss();
                setAiAutoReplyModalOpen(true);
              }}
            />
          )
        }
        <Modal
          visible={aiAutoReplyModalOpen && canManageAiAutoReply}
          transparent
          animationType="fade"
          onRequestClose={() => setAiAutoReplyModalOpen(false)}
        >
          <View style={styles.pickerBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setAiAutoReplyModalOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Đóng cài đặt AI tự động trả lời"
            />
            <View style={styles.aiAutoReplySheet}>
              <View style={styles.aiAutoReplyHandle} />
              <View style={styles.aiAutoReplySheetHeader}>
                <View style={styles.aiAutoReplySheetTitleWrap}>
                  <View style={styles.aiAutoReplyIconBadge}>
                    <Sparkles size={16} color="#FFFFFF" />
                  </View>
                  <View style={styles.aiAutoReplyTitleMeta}>
                    <Text style={styles.aiAutoReplySheetTitle} numberOfLines={1}>AI tự động trả lời</Text>
                    <Text style={styles.aiAutoReplySheetSub} numberOfLines={1}>Trợ lý GiaSuTinHoc24h AI</Text>
                  </View>
                </View>
                <View style={[styles.aiAutoReplyStateChip, aiAutoReplyState?.enabled && styles.aiAutoReplyStateChipOn]}>
                  <View style={[styles.aiAutoReplyStateDot, aiAutoReplyState?.enabled && styles.aiAutoReplyStateDotOn]} />
                  <Text
                    style={[styles.aiAutoReplyStateChipText, aiAutoReplyState?.enabled && styles.aiAutoReplyStateChipTextOn]}
                    numberOfLines={1}
                  >
                    {aiAutoReplyState?.enabled ? 'Đang bật' : 'Đang tắt'}
                  </Text>
                </View>
              </View>

              <View style={[styles.aiAutoReplySwitchRow, aiAutoReplyState?.enabled && styles.aiAutoReplySwitchRowOn]}>
                <View style={styles.aiAutoReplySwitchCopy}>
                  <Text style={styles.aiAutoReplySwitchLabel}>Tự động trả lời khi chưa có phản hồi</Text>
                  <Text style={styles.aiAutoReplySwitchSub}>GiaSuTinHoc24h AI hỗ trợ học viên khi bạn chưa kịp trả lời</Text>
                </View>
                <Switch
                  value={Boolean(aiAutoReplyState?.enabled)}
                  disabled={aiAutoReplySaving || aiAutoReplyState?.canToggle === false}
                  onValueChange={(nextVal) => {
                    void handleUpdateMobileAiAutoReply({
                      enabled: nextVal,
                      delayMinutes: aiAutoReplyState?.delayMinutes || 5,
                    });
                  }}
                  trackColor={{ false: '#CBD5E1', true: '#0F172A' }}
                  thumbColor={aiAutoReplyState?.enabled ? '#FFFFFF' : '#FFFFFF'}
                />
              </View>

              <View style={styles.aiAutoReplyDelayHeaderRow}>
                <Text style={styles.aiAutoReplyDelayHeading}>Thời gian chờ giảng viên/Admin</Text>
                <View style={styles.aiAutoReplyDelaySummaryChip}>
                  <Text style={styles.aiAutoReplyDelaySummaryText}>{aiAutoReplyState?.delayMinutes || 5} phút</Text>
                </View>
              </View>
              <View style={styles.aiAutoReplyDelayGrid}>
                {[1, 3, 5, 10, 15, 30].map((mins) => {
                  const active = (aiAutoReplyState?.delayMinutes || 5) === mins;
                  return (
                    <Pressable
                      key={mins}
                      disabled={aiAutoReplySaving || aiAutoReplyState?.canToggle === false}
                      onPress={() => { void handleUpdateMobileAiAutoReply({ delayMinutes: mins }); }}
                      style={[
                        styles.aiAutoReplyDelayChip,
                        active && styles.aiAutoReplyDelayChipActive,
                        aiAutoReplyState?.canToggle === false && styles.aiAutoReplyDisabled,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.aiAutoReplyDelayChipText, active && styles.aiAutoReplyDelayChipTextActive]}>
                        {mins} phút
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.aiAutoReplyDescCard}>
                <Text style={styles.aiAutoReplyDesc}>
                  Nếu giảng viên hoặc Admin chưa phản hồi trong {aiAutoReplyState?.delayMinutes || 5} phút, GiaSuTinHoc24h AI sẽ tự động trả lời học viên.
                </Text>
              </View>

              {aiAutoReplyState?.canToggle === false ? (
                <View style={styles.aiAutoReplyLockBanner}>
                  <Lock size={14} color="#92400E" />
                  <Text style={styles.aiAutoReplyLockText}>
                    {aiAutoReplyState?.lockedReason || 'Admin đang khóa cài đặt AI tự động trả lời.'}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={() => setAiAutoReplyModalOpen(false)}
                style={styles.aiAutoReplyCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Xong"
              >
                <Text style={styles.aiAutoReplyCloseBtnText}>Xong</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        <Modal visible={picker !== null} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
          <View style={styles.pickerBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setPicker(null)}
              accessibilityRole="button"
              accessibilityLabel="Đóng bảng emoji, sticker và GIF"
            />
            <View style={[styles.pickerCard, picker === 'attachment' && styles.attachmentPickerCard]}>
              {picker === 'attachment' ? (
                <View style={styles.rowBetween}><Text style={styles.title}>Ảnh và tệp đính kèm</Text><Pressable onPress={() => setPicker(null)} accessibilityRole="button"><Text style={styles.createGroupText}>Đóng</Text></Pressable></View>
              ) : (
                <View style={styles.pickerBody}>
                  <View style={styles.pickerTabs}>
                    {(['emoji', 'sticker', 'gif'] as const).map((tab) => (
                      <Pressable
                        key={tab}
                        onPress={() => setPicker(tab)}
                        style={[styles.pickerTab, picker === tab && styles.pickerTabActive]}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: picker === tab }}
                      >
                        <Text style={[styles.pickerTabText, picker === tab && styles.pickerTabTextActive]}>
                          {tab === 'emoji' ? 'Emoji' : tab === 'sticker' ? 'Sticker' : 'GIF'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={[styles.pickerPanel, picker === 'sticker' && styles.stickerPickerPanel]}>
                    {picker === 'sticker' ? (
                      <>
                        <TextInput
                          value={stickerSearch}
                          onChangeText={setStickerSearch}
                          placeholder="Tìm sticker..."
                          placeholderTextColor={colors.muted}
                          style={styles.stickerSearch}
                          accessibilityLabel="Tìm sticker"
                        />
                        <ScrollView horizontal style={styles.stickerCategoryScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stickerCategories}>
                          {STICKER_CATEGORIES.map((item) => (
                            <Pressable
                              key={item.id}
                              onPress={() => setStickerCategory(item.id)}
                              style={[styles.stickerCategory, stickerCategory === item.id && styles.stickerCategoryActive]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: stickerCategory === item.id }}
                            >
                              <Text style={[styles.stickerCategoryText, stickerCategory === item.id && styles.stickerCategoryTextActive]}>{item.label}</Text>
                            </Pressable>
                          ))}
                        </ScrollView>
                        <ScrollView style={styles.pickerContent} contentContainerStyle={styles.stickerSections} keyboardShouldPersistTaps="handled">
                          {recentStickers.length > 0 ? (
                            <View style={styles.stickerSection}>
                              <Text style={styles.stickerSectionTitle}>Gần đây</Text>
                              <View style={styles.stickerGrid}>
                                {recentStickers.map((sticker) => (
                                  <Pressable key={`recent-${sticker.id}`} onPress={() => void sendSticker(sticker.id)} disabled={sending} style={styles.stickerTile} accessibilityRole="button" accessibilityLabel={`Gửi sticker: ${sticker.name}`}>
                                    <Image source={getChatStickerImage(sticker.id)} style={styles.stickerImage} resizeMode="contain" />
                                  </Pressable>
                                ))}
                              </View>
                            </View>
                          ) : null}
                          {STICKER_CATEGORIES.slice(1)
                            .filter((item) => stickerCategory === 'all' || item.id === stickerCategory)
                            .map((item) => {
                              const stickers = visibleStickers.filter((sticker) => sticker.category === item.id);
                              if (!stickers.length) return null;
                              return (
                                <View key={item.id} style={styles.stickerSection}>
                                  <Text style={styles.stickerSectionTitle}>{item.label}</Text>
                                  <View style={styles.stickerGrid}>
                                    {stickers.map((sticker) => (
                                      <Pressable key={sticker.id} onPress={() => void sendSticker(sticker.id)} disabled={sending} style={styles.stickerTile} accessibilityRole="button" accessibilityLabel={`Gửi sticker: ${sticker.name}`}>
                                        <Image source={getChatStickerImage(sticker.id)} style={styles.stickerImage} resizeMode="contain" />
                                      </Pressable>
                                    ))}
                                  </View>
                                </View>
                              );
                            })}
                          {!visibleStickers.length ? <Text style={styles.pickerEmpty}>{stickerSearch.trim() ? 'Không tìm thấy sticker phù hợp.' : 'Danh mục này chưa có sticker.'}</Text> : null}
                        </ScrollView>
                      </>
                    ) : null}
                    {picker === 'emoji' ? (
                      <ScrollView style={[styles.pickerContent, styles.emojiPickerContent]} contentContainerStyle={styles.emojiGrid} keyboardShouldPersistTaps="handled">
                        {CHAT_EMOJIS.map((emoji, index) => (
                          <Pressable key={`${emoji}-${index}`} onPress={() => insertEmoji(emoji)} style={styles.emojiTile} accessibilityRole="button" accessibilityLabel={`Chèn emoji ${emoji}`}>
                            <Text style={styles.sticker}>{emoji}</Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    ) : null}
                    {picker === 'gif' ? (
                      <View style={[styles.gifEmpty, styles.gifPickerContent]}>
                        <Text style={styles.gifBadge}>GIF</Text>
                        <Text style={styles.gifTitle}>Thư viện GIF đang trống</Text>
                        <Text style={styles.gifDescription}>Có thể thêm GIF vào thư mục public/gifs khi bộ ảnh được cung cấp.</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              )}
              {picker === 'attachment' ? (
                <>
                  <Pressable style={styles.pickerOption} onPress={() => {
                    if (isPreview) {
                      setSelectedAttachment({ name: 'Anh-minh-hoa-demo.jpg', type: 'image' });
                      setPicker(null);
                    } else {
                      void pickImage();
                    }
                  }}><ImagePlus size={18} color={theme.brand} /><Text style={styles.role}>{isPreview ? 'Chọn ảnh mẫu' : 'Chọn ảnh từ thiết bị'}</Text></Pressable>
                  <Pressable style={styles.pickerOption} onPress={() => {
                    if (isPreview) {
                      setSelectedAttachment({ name: 'Tai-lieu-demo.pdf', type: 'file' });
                      setPicker(null);
                    } else {
                      void pickDocument();
                    }
                  }}><FileText size={18} color={theme.brand} /><Text style={styles.role}>{isPreview ? 'Chọn tệp mẫu' : 'Chọn tệp từ thiết bị'}</Text></Pressable>
                  {selectedAttachment ? <Pressable style={styles.pickerOption} onPress={() => setSelectedAttachment(null)}><Text style={styles.role}>Bỏ tệp đang chọn</Text></Pressable> : null}
                  <Text style={styles.note}>{isPreview ? 'Bản xem trước không tải hoặc truyền dữ liệu thật.' : 'Tối đa 50 MB; ảnh, PDF, Office, ZIP/RAR, video và âm thanh được hỗ trợ.'}</Text>
                </>
              ) : null}
            </View>
          </View>
        </Modal>
        {
          teacherAttendanceModalVisible ? (
            <Modal
              visible
              transparent
              animationType="fade"
              onRequestClose={() => setTeacherAttendanceModalVisible(false)}
            >
              <View style={styles.infoBackdrop}>
                <View style={styles.teacherAttendanceModal}>
                  <View style={styles.teacherAttendanceModalHeader}>
                    <View style={styles.teacherAttendanceModalIcon}><CheckCircle2 size={22} color="#FFFFFF" /></View>
                    <View style={styles.teacherAttendanceModalHeading}>
                      <Text style={styles.teacherAttendanceModalTitle}>ĐIỂM DANH &amp; CHẤM ĐIỂM</Text>
                      <Text numberOfLines={2} style={styles.teacherAttendanceModalSubtitle}>
                        {teacherAttendanceSchedule?.courseName || teacherAttendanceSchedule?.title}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setTeacherAttendanceModalVisible(false)}
                      accessibilityRole="button"
                      accessibilityLabel="Đóng popup điểm danh"
                      style={styles.teacherAttendanceModalClose}
                    >
                      <X size={20} color="#FFFFFF" />
                    </Pressable>
                  </View>
                  <ScrollView contentContainerStyle={styles.teacherAttendanceModalBody} keyboardShouldPersistTaps="handled">
                    <View style={styles.teacherAttendanceStudentBox}>
                      <Text style={styles.teacherAttendanceFieldCaption}>Học viên</Text>
                      <Text style={styles.teacherAttendanceStudentName}>{conversationName}</Text>
                      <Text style={styles.teacherAttendanceProgress}>
                        Tiến độ hiện tại: {teacherAttendanceCompleted}/{teacherAttendanceTotal} buổi
                      </Text>
                    </View>
                    <View>
                      <Text style={styles.teacherAttendanceFieldLabel}>Đánh giá buổi học (0-10)</Text>
                      <View style={styles.teacherAttendanceGradeRow}>
                        <View style={styles.teacherAttendanceGradeStepper}>
                          <Pressable
                            onPress={() => setTeacherAttendanceGrade(String(Math.min(10, (Number(teacherAttendanceGrade.replace(',', '.')) || 0) + 1)))}
                            style={styles.teacherAttendanceGradeStep}
                            accessibilityRole="button"
                            accessibilityLabel="Tăng điểm"
                          >
                            <Text style={styles.teacherAttendanceStepText}>⌃</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setTeacherAttendanceGrade(String(Math.max(0, (Number(teacherAttendanceGrade.replace(',', '.')) || 0) - 1)))}
                            style={styles.teacherAttendanceGradeStep}
                            accessibilityRole="button"
                            accessibilityLabel="Giảm điểm"
                          >
                            <Text style={styles.teacherAttendanceStepText}>⌄</Text>
                          </Pressable>
                        </View>
                        <TextInput
                          value={teacherAttendanceGrade}
                          onChangeText={setTeacherAttendanceGrade}
                          keyboardType="decimal-pad"
                          accessibilityLabel="Điểm buổi học từ 0 đến 10"
                          style={styles.teacherAttendanceGradeValue}
                        />
                        <Text style={styles.teacherAttendanceGradeMaximum}>/ 10</Text>
                      </View>
                    </View>
                    <View>
                      <Text style={styles.teacherAttendanceFieldLabel}>Ghi chú nhanh</Text>
                      <TextInput
                        value={teacherAttendanceNote}
                        onChangeText={setTeacherAttendanceNote}
                        placeholder="Ví dụ: Học tốt, nộp bài đầy đủ..."
                        multiline
                        textAlignVertical="top"
                        style={styles.teacherAttendanceNoteInput}
                      />
                    </View>
                    <View style={styles.teacherAttendanceModalActions}>
                      <Pressable
                        onPress={() => setTeacherAttendanceModalVisible(false)}
                        style={({ pressed }) => [
                          styles.teacherAttendanceCancelButton,
                          pressed && styles.teacherAttendanceCancelButtonPressed,
                        ]}
                        accessibilityRole="button"
                      >
                        <Text style={styles.teacherAttendanceCancelText}>Hủy</Text>
                      </Pressable>
                      <Pressable
                        onPress={confirmTeacherAttendance}
                        style={({ pressed }) => [
                          styles.teacherAttendanceConfirmButton,
                          pressed && styles.teacherAttendanceConfirmButtonPressed,
                        ]}
                        accessibilityRole="button"
                      >
                        <Text style={styles.teacherAttendanceConfirmText}>Xác nhận điểm danh</Text>
                      </Pressable>
                    </View>
                  </ScrollView>
                </View>
              </View >
            </Modal >
          ) : null
        }
        <Modal
          visible={Boolean(attendancePromptSchedule)}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!attendancePromptBusy) return;
          }}
        >
          <View style={styles.infoBackdrop}>
            <View style={styles.attendancePromptCard}>
              <View style={styles.attendancePromptHeader}>
                <Text style={styles.attendancePromptEyebrow}>Xác nhận điểm danh</Text>
                <Text style={styles.attendancePromptSessionLabel}>Buổi học</Text>
                <Text style={styles.attendancePromptSessionNumber}>
                  {attendancePromptSchedule?.attendanceSessionNumber || '?'}
                  <Text style={styles.attendancePromptSessionTotal}>/{attendancePromptSchedule?.attendanceTotalSessions || '?'}</Text>
                </Text>
                <Text style={styles.attendancePromptCourse}>
                  {attendancePromptSchedule?.courseName || attendancePromptSchedule?.title || 'Buổi học'}
                </Text>
              </View>
              <View style={styles.attendancePromptDetails}>
                <Text style={styles.attendancePromptDetailLabel}>Giảng viên hướng dẫn</Text>
                <Text style={styles.attendancePromptTeacher}>
                  {attendancePromptSchedule?.teacherName || 'Giảng viên'}
                </Text>
                <Text style={styles.attendancePromptDate}>
                  {[attendancePromptSchedule?.weekday, attendancePromptSchedule?.dateLabel].filter(Boolean).join(' · ')}
                </Text>
                <Text style={styles.attendancePromptTime}>
                  Ca {attendancePromptSchedule?.startTime || '-'}{attendancePromptSchedule?.endTime ? ` - ${attendancePromptSchedule.endTime}` : ''} · Giờ Việt Nam (UTC+7)
                </Text>
              </View>
              <Text style={styles.attendancePromptMessage}>
                Vui lòng xác nhận buổi học này. Bạn cần chọn một trong hai nút bên dưới để tiếp tục sử dụng hệ thống.
              </Text>
              <View style={styles.attendancePromptActions}>
                <Pressable
                  onPress={() => { void respondToChatAttendance('accept'); }}
                  disabled={attendancePromptBusy}
                  style={({ pressed }) => [
                    styles.attendancePromptButton,
                    styles.attendancePromptAccept,
                    attendancePromptBusy && styles.attendancePromptDisabled,
                    pressed && !attendancePromptBusy && styles.attendancePromptButtonPressed,
                  ]}
                  accessibilityRole="button"
                >
                  <CheckCircle2 size={16} color="#FFFFFF" />
                  <Text style={styles.attendancePromptAcceptText}>
                    {attendancePromptBusy ? 'Đang gửi…' : 'Đồng ý'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => { void respondToChatAttendance('dispute'); }}
                  disabled={attendancePromptBusy}
                  style={({ pressed }) => [
                    styles.attendancePromptButton,
                    styles.attendancePromptDispute,
                    attendancePromptBusy && styles.attendancePromptDisabled,
                    pressed && !attendancePromptBusy && styles.attendancePromptButtonPressed,
                  ]}
                  accessibilityRole="button"
                >
                  <X size={16} color="#FFFFFF" />
                  <Text style={styles.attendancePromptDisputeText}>Không đồng ý</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
        <Modal
          visible={groupActionDialog !== null}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!groupManagementBusy) {
              setGroupActionDialog(null);
              setGroupActionError('');
            }
          }}
        >
          <View style={styles.groupActionBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => {
                if (!groupManagementBusy) {
                  setGroupActionDialog(null);
                  setGroupActionError('');
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Đóng xác nhận"
            />
            <View style={styles.groupActionCard}>
              <View style={[
                styles.groupActionIcon,
                groupActionDialog === 'delete' ? styles.groupActionIconDelete : styles.groupActionIconLeave,
              ]}>
                {groupActionDialog === 'delete'
                  ? <Trash2 size={22} color={brandScale[600]} />
                  : <LogOut size={22} color="#C2410C" />}
              </View>
              <Text style={styles.groupActionTitle}>
                {groupActionDialog === 'delete' ? 'Xóa nhóm vĩnh viễn?' : 'Rời khỏi nhóm?'}
              </Text>
              <Text style={styles.groupActionDescription}>
                {groupActionDialog === 'delete'
                  ? 'Toàn bộ tin nhắn và dữ liệu nhóm sẽ bị xóa, không thể khôi phục.'
                  : 'Bạn sẽ không còn nhận được tin nhắn trong nhóm này.'}
              </Text>
              {groupActionError ? (
                <Text accessibilityRole="alert" style={styles.groupActionError}>{groupActionError}</Text>
              ) : null}
              <View style={styles.groupActionButtons}>
                <Pressable
                  onPress={() => {
                    setGroupActionDialog(null);
                    setGroupActionError('');
                  }}
                  disabled={groupManagementBusy}
                  style={[styles.groupActionButton, styles.groupActionCancel]}
                  accessibilityRole="button"
                >
                  <Text style={styles.groupActionCancelText}>Hủy</Text>
                </Pressable>
                <Pressable
                  onPress={() => { void runGroupAction(); }}
                  disabled={groupManagementBusy}
                  style={[
                    styles.groupActionButton,
                    groupActionDialog === 'delete' ? styles.groupActionDelete : styles.groupActionLeave,
                    groupManagementBusy && styles.groupActionButtonDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={groupActionDialog === 'delete' ? 'Xác nhận xóa nhóm' : 'Xác nhận rời nhóm'}
                >
                  <Text style={styles.groupActionConfirmText}>
                    {groupManagementBusy
                      ? 'Đang xử lý…'
                      : groupActionDialog === 'delete' ? 'Xóa nhóm' : 'Rời nhóm'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
        <Modal
          visible={showAddGroupMembers}
          transparent
          animationType="slide"
          onRequestClose={() => {
            if (!groupManagementBusy) setShowAddGroupMembers(false);
          }}
        >
          <View style={styles.groupManagementBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => {
                if (!groupManagementBusy) setShowAddGroupMembers(false);
              }}
              accessibilityRole="button"
              accessibilityLabel="Đóng thêm thành viên"
            />
            <View style={styles.groupManagementSheet}>
              <View style={styles.groupManagementHeader}>
                <View style={styles.groupManagementHeadingCopy}>
                  <Text style={styles.groupManagementTitle}>Thêm thành viên</Text>
                  <Text style={styles.groupManagementSubtitle}>
                    {groupMemberCount || 0} thành viên hiện tại
                  </Text>
                </View>
                <Pressable
                  onPress={() => setShowAddGroupMembers(false)}
                  disabled={groupManagementBusy}
                  style={styles.groupManagementClose}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng"
                >
                  <X size={20} color={colors.muted} />
                </Pressable>
              </View>
              <View style={styles.groupMemberSearch}>
                <Search size={18} color={colors.muted} />
                <TextInput
                  value={groupMemberSearch}
                  onChangeText={setGroupMemberSearch}
                  placeholder="Tìm tên, số điện thoại..."
                  placeholderTextColor="#94A3B8"
                  style={styles.groupMemberSearchInput}
                  accessibilityLabel="Tìm thành viên"
                />
                {groupMemberSearch ? (
                  <Pressable onPress={() => setGroupMemberSearch('')} accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm">
                    <X size={18} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
              <ScrollView
                style={styles.groupMemberCandidates}
                contentContainerStyle={styles.groupMemberCandidatesContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {groupDetailsError ? (
                  <Text style={styles.groupMemberEmpty}>{groupDetailsError}</Text>
                ) : availableGroupMembers.length ? availableGroupMembers.map((contact) => {
                  const id = String(contact.participantId);
                  const selected = selectedGroupMemberIds.includes(id);
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setSelectedGroupMemberIds((current) => (
                        selected
                          ? current.filter((memberId) => memberId !== id)
                          : [...current, id]
                      ))}
                      style={[styles.groupMemberCandidate, selected && styles.groupMemberCandidateSelected]}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Thêm ${contact.name}`}
                      accessibilityState={{ checked: selected }}
                    >
                      <Avatar
                        name={contact.name}
                        color="#E8EEF8"
                        size={42}
                        imageSource={contact.avatarUri ? getMobileImageSource(contact.avatarUri) : undefined}
                      />
                      <View style={styles.groupMemberCandidateCopy}>
                        <Text numberOfLines={1} style={styles.groupMemberCandidateName}>{contact.name}</Text>
                        <Text style={styles.groupMemberCandidateRole}>
                          {groupMemberRoleLabel(contact.participantRole || '', contact.adminRole)}
                        </Text>
                      </View>
                      <View style={[styles.groupMemberCheckbox, selected && styles.groupMemberCheckboxSelected]}>
                        {selected ? <Check size={16} color="#FFFFFF" strokeWidth={3} /> : null}
                      </View>
                    </Pressable>
                  );
                }) : (
                  <Text style={styles.groupMemberEmpty}>Không còn thành viên phù hợp để thêm.</Text>
                )}
              </ScrollView>
              <View style={styles.groupManagementActions}>
                <Pressable
                  onPress={() => setShowAddGroupMembers(false)}
                  disabled={groupManagementBusy}
                  style={[styles.groupManagementButton, styles.groupManagementCancel]}
                  accessibilityRole="button"
                >
                  <Text style={styles.groupManagementCancelText}>Hủy</Text>
                </Pressable>
                <Pressable
                  onPress={() => { void addSelectedGroupMembers(); }}
                  disabled={!selectedGroupMemberIds.length || groupManagementBusy}
                  style={[
                    styles.groupManagementButton,
                    styles.groupManagementConfirm,
                    (!selectedGroupMemberIds.length || groupManagementBusy) && styles.groupManagementButtonDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Thêm ${selectedGroupMemberIds.length} thành viên`}
                >
                  <Text style={styles.groupManagementConfirmText}>
                    {groupManagementBusy ? 'Đang thêm...' : `Thêm${selectedGroupMemberIds.length ? ` (${selectedGroupMemberIds.length})` : ''}`}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
        <Modal visible={showInfo} transparent animationType="fade" onRequestClose={() => setShowInfo(false)}>
          <View
            style={[
              styles.infoBackdrop,
              {
                padding: 16,
                backgroundColor: 'rgba(15, 23, 42, 0.42)',
                ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(4px)' } as Record<string, unknown>) : {}),
              },
            ]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setShowInfo(false)}
              accessibilityRole="button"
              accessibilityLabel="Đóng thông tin liên hệ"
            />
            <View
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: 380,
                maxHeight: '88%',
                borderRadius: 28,
                backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(51, 65, 85, 0.9)' : 'rgba(226, 232, 240, 0.9)',
                padding: 20,
                shadowColor: '#0F172A',
                shadowOpacity: 0.24,
                shadowRadius: 24,
                shadowOffset: { width: 0, height: 12 },
                elevation: 16,
              }}
            >
              <Pressable
                onPress={() => setShowInfo(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                style={{
                  position: 'absolute',
                  top: 16,
                  right: 16,
                  zIndex: 10,
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} color={isDark ? '#CBD5E1' : '#475569'} />
              </Pressable>
              <ScrollView
                style={{ width: '100%' }}
                contentContainerStyle={{ alignItems: 'center' }}
                showsVerticalScrollIndicator={false}
                bounces={false}
              >
                {isGroupConversation && !hasCustomAvatarUri(groupDetails?.avatarUri || route.params.participantAvatarUri) ? (
                  <View style={[styles.groupInfoAvatar, { width: 64, height: 64, borderRadius: 32 }]}>
                    <Users size={26} color="#FFFFFF" strokeWidth={2} />
                  </View>
                ) : (
                  <Avatar
                    name={infoDisplayName}
                    color="#F6E9D9"
                    size={64}
                    imageSource={getContactAvatarSource(
                      route.params.participantRole,
                      route.params.participantAdminRole,
                      isGroupConversation
                        ? (groupDetails?.avatarUri || route.params.participantAvatarUri)
                        : route.params.participantAvatarUri,
                    )}
                  />
                )}
                <Text
                  style={{
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    fontSize: 16,
                    fontWeight: '800',
                    marginTop: 10,
                    textAlign: 'center',
                  }}
                >
                  {infoDisplayName}
                </Text>
                <View
                  style={{
                    marginTop: 6,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                  }}
                >
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 2,
                      borderRadius: 999,
                      backgroundColor: isDark ? 'rgba(34, 197, 94, 0.16)' : '#F8FAFC',
                      borderWidth: 1,
                      borderColor: 'rgba(34, 197, 94, 0.5)',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: isDark ? '#E2E8F0' : '#15803D',
                      }}
                    >
                      {contactRole}
                    </Text>
                  </View>
                  {formatCompactContactStatus(contactStatus) ? (
                    <Text
                      style={{
                        fontSize: 12,
                        color: isDark ? '#94A3B8' : '#64748B',
                      }}
                    >
                      · {formatCompactContactStatus(contactStatus)}
                    </Text>
                  ) : null}
                </View>

                <Pressable
                  onPress={() => {
                    setShowInfo(false);
                    setSearchText('');
                    setIsSearching(true);
                  }}
                  style={[styles.infoActionButton, isDark && styles.infoActionButtonDark]}
                  accessibilityRole="button"
                  accessibilityLabel="Tìm kiếm tin nhắn cũ"
                >
                  <Search size={16} color={isDark ? '#E2E8F0' : '#334155'} />
                  <Text style={[styles.infoActionText, isDark && { color: '#E2E8F0' }]}>Tìm kiếm tin nhắn</Text>
                </Pressable>
                {isGroupConversation && (isGroupCreator || (isTeacher && groupDetails?.groupType === 'dewskill_class')) ? (
                  <Pressable
                    onPress={() => {
                      setShowInfo(false);
                      setSelectedGroupMemberIds([]);
                      setGroupMemberSearch('');
                      // Chờ bảng thông tin đóng hẳn rồi mới mở bảng chọn (iOS không chồng hai Modal).
                      setTimeout(() => setShowAddGroupMembers(true), 250);
                    }}
                    style={[styles.infoActionButton, isDark && styles.infoActionButtonDark, groupManagementBusy && styles.groupActionDisabled]}
                    disabled={groupManagementBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Thêm thành viên vào nhóm"
                  >
                    <UserPlus size={16} color="#2563EB" />
                    <Text style={[styles.infoActionText, isDark && { color: '#E2E8F0' }]}>Thêm thành viên</Text>
                  </Pressable>
                ) : null}
                {isGroupConversation && isGroupCreator && user?.role !== 'student' ? (
                  <Pressable
                    onPress={() => {
                      setShowInfo(false);
                      setTimeout(confirmDeleteGroup, 250);
                    }}
                    style={[styles.infoActionButton, isDark && styles.infoActionButtonDark, groupManagementBusy && styles.groupActionDisabled]}
                    disabled={groupManagementBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Xóa nhóm vĩnh viễn"
                  >
                    <Trash2 size={16} color="#C2410C" />
                    <Text style={[styles.infoActionText, { color: '#C2410C' }]}>Xóa nhóm</Text>
                  </Pressable>
                ) : isGroupConversation && groupDetails && !isGroupCreator ? (
                  <Pressable
                    onPress={() => {
                      setShowInfo(false);
                      setTimeout(confirmLeaveGroup, 250);
                    }}
                    style={[styles.infoActionButton, isDark && styles.infoActionButtonDark, groupManagementBusy && styles.groupActionDisabled]}
                    disabled={groupManagementBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Rời nhóm"
                  >
                    <LogOut size={16} color="#C2410C" />
                    <Text style={[styles.infoActionText, { color: '#C2410C' }]}>Rời nhóm</Text>
                  </Pressable>
                ) : null}
                {isGroupConversation ? (
                  <View style={styles.groupInfoMembers}>
                    <Text style={[styles.groupInfoHeading, isDark && { color: '#F1F5F9' }]}>Thành viên nhóm</Text>
                    {groupDetailsError ? (
                      <Text style={styles.groupInfoEmpty}>{groupDetailsError}</Text>
                    ) : groupDetails?.groupParticipants?.length ? (
                      <ScrollView style={styles.groupInfoList} nestedScrollEnabled>
                        {groupDetails.groupParticipants.map((participant) => (
                          <View key={participant.userId} style={[styles.groupInfoMember, isDark && { borderBottomColor: '#1E293B' }]}>
                            <Avatar
                              name={participant.name}
                              color="#E8EEF8"
                              size={34}
                              imageSource={getContactAvatarSource(
                                participant.role,
                                participant.adminRole,
                                participant.avatar,
                              )}
                            />
                            <View style={styles.groupInfoMemberCopy}>
                              <Text numberOfLines={1} style={[styles.groupInfoMemberName, isDark && { color: '#F1F5F9' }]}>{participant.name}</Text>
                              <Text style={styles.groupInfoMemberRole}>
                                {participant.userId === groupDetails.groupCreatorId
                                  ? 'Người tạo nhóm'
                                  : groupMemberRoleLabel(participant.role, participant.adminRole)}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </ScrollView>
                    ) : (
                      <Text style={styles.groupInfoEmpty}>Đang tải danh sách thành viên…</Text>
                    )}
                  </View>
                ) : null}

                {route.params.participantRole === 'teacher' ? (
                  <View style={[styles.teacherDetails, { marginTop: 16, gap: 8 }]}>
                    {teacherCard.loading ? (
                      <Text style={styles.teacherDetailsMessage}>Đang tải thông tin giảng viên...</Text>
                    ) : teacherCard.error ? (
                      <View style={styles.teacherDetailsError}>
                        <Text style={styles.teacherDetailsMessage}>Không thể tải thông tin giảng viên.</Text>
                        <Pressable onPress={teacherCard.reload} accessibilityRole="button">
                          <Text style={styles.teacherDetailsRetry}>Thử lại</Text>
                        </Pressable>
                      </View>
                    ) : teacherCard.data ? (
                      <>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1, borderRadius: 16, backgroundColor: isDark ? '#1E293B' : '#F8FAFC', paddingHorizontal: 12, paddingVertical: 10, gap: 2 }}>
                            <Text style={{ fontSize: 11, color: isDark ? '#94A3B8' : '#64748B' }}>Độ tuổi</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#F1F5F9' : '#0F172A' }}>
                              {teacherCard.data.age ? `${teacherCard.data.age} tuổi` : 'Chưa cập nhật'}
                            </Text>
                          </View>
                          <View style={{ flex: 1, borderRadius: 16, backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#FFFBEB', paddingHorizontal: 12, paddingVertical: 10, gap: 2 }}>
                            <Text style={{ fontSize: 11, color: isDark ? '#FCD34D' : '#D97706' }}>Kinh nghiệm</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#FDE68A' : '#B45309' }}>
                              {teacherCard.data.experience || 'Chưa cập nhật'}
                            </Text>
                          </View>
                        </View>
                        <View style={{ borderRadius: 16, backgroundColor: isDark ? 'rgba(14, 165, 233, 0.16)' : '#F0F9FF', paddingHorizontal: 12, paddingVertical: 10, gap: 2 }}>
                          <Text style={{ fontSize: 11, color: isDark ? '#7DD3FC' : '#0284C7' }}>Chuyên môn</Text>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#BAE6FD' : '#0369A1' }}>
                            {teacherCard.data.specialty || 'Chưa cập nhật'}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1, borderRadius: 16, backgroundColor: isDark ? '#1E293B' : '#F8FAFC', paddingHorizontal: 12, paddingVertical: 10, gap: 2 }}>
                            <Text style={{ fontSize: 11, color: isDark ? '#94A3B8' : '#64748B' }}>Đánh giá</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#F1F5F9' : '#0F172A' }}>
                              {teacherCard.data.ratingCount > 0
                                ? `${teacherCard.data.averageRating.toFixed(1)} / 5 sao`
                                : 'Chưa có đánh giá'}
                            </Text>
                          </View>
                          <View style={{ flex: 1, borderRadius: 16, backgroundColor: isDark ? '#1E293B' : '#F8FAFC', paddingHorizontal: 12, paddingVertical: 10, gap: 2 }}>
                            <Text style={{ fontSize: 11, color: isDark ? '#94A3B8' : '#64748B' }}>Giọng</Text>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#F1F5F9' : '#0F172A' }}>
                              {({
                                bac: 'Miền Bắc',
                                trung: 'Miền Trung',
                                nam: 'Miền Nam',
                                tay: 'Miền Tây',
                              } as Record<string, string>)[teacherCard.data.voiceRegion] || teacherCard.data.voiceRegion || 'Chưa cập nhật'}
                            </Text>
                          </View>
                        </View>
                      </>
                    ) : (
                      <Text style={styles.teacherDetailsMessage}>Chưa có thông tin giảng viên.</Text>
                    )}
                  </View>
                ) : null}

                {route.params.participantRole === 'student' ? (
                  <View style={{ width: '100%', marginTop: 16, gap: 8 }}>
                    {studentCard.loading ? (
                      <Text style={styles.teacherDetailsMessage}>Đang tải thông tin học viên...</Text>
                    ) : studentCard.error ? (
                      <View style={styles.teacherDetailsError}>
                        <Text style={styles.teacherDetailsMessage}>Không thể tải thông tin học viên.</Text>
                        <Pressable onPress={studentCard.reload} accessibilityRole="button">
                          <Text style={styles.teacherDetailsRetry}>Thử lại</Text>
                        </Pressable>
                      </View>
                    ) : studentCard.data ? (
                      <>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View
                            style={{
                              flex: 1,
                              borderRadius: 16,
                              backgroundColor: isDark ? '#1E293B' : 'rgba(248, 250, 252, 0.9)',
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              gap: 2,
                            }}
                          >
                            <Text style={{ fontSize: 11, color: isDark ? '#94A3B8' : '#64748B' }}>Khóa đã đăng ký</Text>
                            <Text
                              numberOfLines={3}
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: isDark ? '#F1F5F9' : '#0F172A',
                              }}
                            >
                              {studentCard.data.isRegistered
                                ? studentCard.data.courseNames.join(', ')
                                : 'Chưa đăng ký khóa học'}
                            </Text>
                          </View>
                          <View
                            style={{
                              flex: 1,
                              borderRadius: 16,
                              backgroundColor: isDark ? '#1E293B' : 'rgba(248, 250, 252, 0.9)',
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              gap: 2,
                            }}
                          >
                            <Text style={{ fontSize: 11, color: isDark ? '#94A3B8' : '#64748B' }}>Độ tuổi</Text>
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: isDark ? '#F1F5F9' : '#0F172A',
                              }}
                            >
                              {studentCard.data.age ? `${studentCard.data.age} tuổi` : 'Chưa cập nhật'}
                            </Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View
                            style={{
                              flex: 1,
                              borderRadius: 16,
                              backgroundColor: isDark ? 'rgba(14, 165, 233, 0.16)' : 'rgba(240, 249, 255, 0.85)',
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              gap: 2,
                            }}
                          >
                            <Text style={{ fontSize: 11, color: isDark ? '#7DD3FC' : '#0284C7' }}>Trạng thái đăng ký</Text>
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: isDark ? '#BAE6FD' : '#0369A1',
                              }}
                            >
                              {studentCard.data.isRegistered
                                ? 'Đã đăng ký khóa học'
                                : 'Chưa đăng ký khóa học'}
                            </Text>
                          </View>
                          <View
                            style={{
                              flex: 1,
                              borderRadius: 16,
                              backgroundColor: isDark ? '#1E293B' : 'rgba(248, 250, 252, 0.9)',
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              gap: 2,
                            }}
                          >
                            <Text style={{ fontSize: 11, color: isDark ? '#94A3B8' : '#64748B' }}>Ghi chú</Text>
                            <Text
                              numberOfLines={3}
                              style={{
                                fontSize: 12,
                                color: isDark ? '#CBD5E1' : '#64748B',
                              }}
                            >
                              {studentCard.data.notes || 'Chưa có ghi chú'}
                            </Text>
                          </View>
                        </View>
                      </>
                    ) : (
                      <Text style={styles.teacherDetailsMessage}>Chưa có thông tin học viên.</Text>
                    )}
                  </View>
                ) : null}

                {isTeacher && route.params.participantRole === 'student' && route.params.participantId ? (
                  <Pressable
                    onPress={openWeeklySchedule}
                    disabled={!canScheduleStudent || studentCard.loading || !studentCard.data}
                    style={[
                      {
                        marginTop: 14,
                        width: '100%',
                        height: 40,
                        borderRadius: 999,
                        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.22)' : '#EEF2FF',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      },
                      (!canScheduleStudent || studentCard.loading || !studentCard.data) && { opacity: 0.5 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Xếp lịch tuần cho học viên"
                  >
                    <CalendarDays size={16} color={isDark ? '#C7D2FE' : '#4338CA'} />
                    <Text
                      style={{
                        color: isDark ? '#C7D2FE' : '#4338CA',
                        fontSize: 14,
                        fontWeight: '600',
                      }}
                    >
                      Xếp lịch tuần
                    </Text>
                  </Pressable>
                ) : null}

                {!isPreview && user
                  && ['student', 'teacher'].includes(user.role)
                  && ['student', 'teacher'].includes(route.params.participantRole || '')
                  && user.role !== route.params.participantRole ? (
                  <View style={{ width: '100%' }}>
                    <CommunicationPreferencesCard role={user.role} variant="inline" />
                  </View>
                ) : null}

                {!isPreview && !isAiSupportConversation ? (
                  <View
                    style={{
                      width: '100%',
                      marginTop: 16,
                      flexDirection: 'row',
                      gap: 10,
                    }}
                  >
                    <Pressable
                      onPress={() => {
                        setShowInfo(false);
                        setReportReason('inappropriate');
                        setReportDetails('');
                        setReportTarget({
                          reportedUserId: chatPeerId,
                          reportedUserRole: route.params.participantRole,
                          label: conversationName || 'cuộc trò chuyện này',
                        });
                      }}
                      style={{
                        flex: 1,
                        height: 40,
                        borderRadius: 999,
                        backgroundColor: isDark ? 'rgba(239, 68, 68, 0.18)' : '#FEF2F2',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Báo cáo"
                    >
                      <Flag size={14} color={isDark ? '#FCA5A5' : brandScale[600]} />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '600',
                          color: isDark ? '#FCA5A5' : brandScale[600],
                        }}
                      >
                        Báo cáo
                      </Text>
                    </Pressable>
                    {canBlockOrReportPeer ? (
                      <Pressable
                        onPress={handleToggleBlockPeer}
                        disabled={blockBusy}
                        style={{
                          flex: 1,
                          height: 40,
                          borderRadius: 999,
                          backgroundColor: isPeerBlocked
                            ? (isDark ? 'rgba(34, 197, 94, 0.2)' : '#F8FAFC')
                            : (isDark ? '#1E293B' : '#F1F5F9'),
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          opacity: blockBusy ? 0.55 : 1,
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={isPeerBlocked ? 'Bỏ chặn' : 'Chặn'}
                      >
                        <Ban
                          size={14}
                          color={isPeerBlocked
                            ? (isDark ? '#E2E8F0' : '#15803D')
                            : (isDark ? '#E2E8F0' : '#334155')}
                        />
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '600',
                            color: isPeerBlocked
                              ? (isDark ? '#E2E8F0' : '#15803D')
                              : (isDark ? '#E2E8F0' : '#334155'),
                          }}
                        >
                          {blockBusy ? 'Đang lưu…' : isPeerBlocked ? 'Bỏ chặn' : 'Chặn'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </ScrollView>
            </View>
          </View>
        </Modal>
        <Modal visible={Boolean(reportTarget)} transparent animationType="fade" onRequestClose={() => { if (!reportBusy) setReportTarget(null); }}>
          <View style={styles.infoBackdrop}>
            <View style={[styles.infoCard, styles.infoCardDew, { alignItems: 'stretch' }]}>
              <View pointerEvents="none" style={styles.dewModalTopBar}>
                <DewGradientFill colors={dewGradients.red} direction="horizontal" borderRadius={0} />
              </View>
              <View style={styles.dewReportTopRow}>
                <View style={styles.dewReportIconBadge}>
                  <Flag size={20} color="#E11D48" strokeWidth={2} />
                </View>
                <Pressable
                  onPress={() => { if (!reportBusy) setReportTarget(null); }}
                  hitSlop={8} style={({ pressed }) => [styles.dewReportCloseBtn, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng báo cáo vi phạm"
                >
                  <X size={16} color="#64748B" />
                </Pressable>
              </View>
              <Text style={[styles.infoName, { textAlign: 'left', fontSize: 18 }]}>Báo cáo vi phạm</Text>
              <Text style={[styles.infoStatus, { textAlign: 'left', color: '#475569' }]}>Gửi báo cáo {reportTarget?.label || 'nội dung'} đến quản trị viên kiểm duyệt</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: spacing.xs }}>
                {([
                  ['inappropriate', 'Nội dung không phù hợp'],
                  ['harassment', 'Quấy rối'],
                  ['spam', 'Spam / Quảng cáo'],
                  ['scam', 'Lừa đảo'],
                  ['other', 'Khác'],
                ] as const).map(([key, label]) => (
                  <DewButton
                    key={key}
                    variant={reportReason === key ? 'red' : 'white'}
                    size="xs"
                    label={label}
                    onPress={() => setReportReason(key)}
                    style={{ paddingHorizontal: 14 }}
                  />
                ))}
              </View>
              <TextInput
                value={reportDetails}
                onChangeText={setReportDetails}
                placeholder="Mô tả thêm chi tiết vi phạm (tùy chọn)..."
                placeholderTextColor="#94A3B8"
                multiline
                style={[
                  { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: spacing.sm, minHeight: 74, textAlignVertical: 'top', color: colors.ink, backgroundColor: colors.canvas, outlineStyle: 'none' as never },
                  styles.dewReportTextarea,
                ]}
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <DewButton
                    variant="white"
                    size="md"
                    fullWidth
                    disabled={reportBusy}
                    label="Hủy"
                    onPress={() => setReportTarget(null)}
                  />
                </View>
                <View style={{ flex: 1.4 }}>
                  <DewButton
                    variant="red"
                    size="md"
                    fullWidth
                    disabled={reportBusy}
                    label={reportBusy ? 'Đang gửi…' : 'Gửi báo cáo'}
                    onPress={() => { void handleSubmitChatReport(); }}
                  />
                </View>
              </View>
            </View>
          </View>
        </Modal>
        <Modal visible={showWeekSchedule} transparent animationType="slide" onRequestClose={() => setShowWeekSchedule(false)}>
          <View style={styles.weekScheduleBackdrop}>
            <View style={styles.weekScheduleSheet}>
              <View style={styles.weekScheduleHeader}>
                <View style={styles.weekScheduleHeading}>
                  <Text style={styles.weekScheduleTitle}>Xếp lịch tuần</Text>
                  <Text numberOfLines={1} style={styles.weekScheduleSubtitle}>{studentCard.data?.name || conversationName}</Text>
                </View>
                <Pressable
                  onPress={() => setShowWeekSchedule(false)}
                  style={styles.weekScheduleClose}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng xếp lịch tuần"
                >
                  <X size={20} color={colors.muted} />
                </Pressable>
              </View>
              <View style={styles.weekScheduleNavigator}>
                <Pressable
                  onPress={() => { setScheduleWeekOffset((offset) => offset - 1); setScheduleDate(null); }}
                  style={styles.weekScheduleArrow}
                  accessibilityRole="button"
                  accessibilityLabel="Tuần trước"
                >
                  <Text style={styles.weekScheduleArrowText}>‹</Text>
                </Pressable>
                <Pressable
                  onPress={() => { setScheduleWeekOffset(0); setScheduleDate(null); }}
                  accessibilityRole="button"
                  accessibilityLabel="Về tuần hiện tại"
                >
                  <Text style={styles.weekScheduleRange}>
                    {weeklyScheduleDays[0]?.label} – {weeklyScheduleDays[6]?.label}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => { setScheduleWeekOffset((offset) => offset + 1); setScheduleDate(null); }}
                  style={styles.weekScheduleArrow}
                  accessibilityRole="button"
                  accessibilityLabel="Tuần sau"
                >
                  <Text style={styles.weekScheduleArrowText}>›</Text>
                </Pressable>
              </View>
              {scheduleResource.loading ? <Text style={styles.weekScheduleHint}>Đang tải lịch học…</Text> : null}
              {scheduleResource.error ? (
                <Pressable onPress={scheduleResource.reload} style={styles.weekScheduleError} accessibilityRole="button">
                  <Text style={styles.weekScheduleErrorText}>Không tải được lịch. Chạm để thử lại.</Text>
                </Pressable>
              ) : null}
              <ScrollView
                style={styles.weekScheduleDays}
                contentContainerStyle={styles.weekScheduleDaysContent}
                showsVerticalScrollIndicator
                keyboardShouldPersistTaps="handled"
              >
                {weeklyScheduleDays.map((day) => {
                  const scheduled = studentWeeklySchedules.find(
                    (item) => item.date === day.dateKey && item.status !== 'cancelled',
                  );
                  const isPast = day.dateKey < todayScheduleKey;
                  const scheduledStart = timeToMinutes(scheduled?.startTime);
                  const scheduledEnd = timeToMinutes(scheduled?.endTime) ?? (scheduledStart == null ? null : scheduledStart + 90);
                  const isElapsed = day.dateKey === todayScheduleKey && scheduledEnd != null && scheduledEnd <= currentMinute;
                  const isLocked = isPast || scheduled?.status === 'completed' || isElapsed || scheduleResource.loading || scheduleResource.error;
                  return (
                    <View key={day.dateKey} style={styles.weekScheduleDayRow}>
                      <View style={styles.weekScheduleDayCopy}>
                        <Text style={styles.weekScheduleDayName}>{day.weekday}</Text>
                        <Text style={styles.weekScheduleDayDate}>{day.label}</Text>
                        <Text numberOfLines={1} style={scheduled ? styles.weekScheduleBooked : styles.weekScheduleEmpty}>
                          {scheduled
                            ? `${scheduled.startTime || scheduled.time}${scheduled.endTime ? ` – ${scheduled.endTime}` : ''} · ${scheduled.status === 'completed' ? 'Đã dạy' : 'Đã xếp'}`
                            : isPast ? 'Ngày đã qua' : 'Chưa xếp ca'}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => selectScheduleDay(day.dateKey, scheduled)}
                        disabled={isLocked}
                        style={[styles.weekScheduleDayAction, isLocked && styles.weekScheduleDayActionDisabled]}
                        accessibilityRole="button"
                        accessibilityLabel={`${scheduled ? 'Đổi giờ' : 'Xếp ca'} ${day.weekday} ${day.label}`}
                      >
                        <Text style={styles.weekScheduleDayActionText}>{scheduled ? 'Đổi giờ' : 'Xếp ca'}</Text>
                      </Pressable>
                      {scheduled && scheduled.status !== 'completed' ? (
                        <Pressable
                          onPress={() => confirmCancelWeeklySchedule(scheduled)}
                          disabled={scheduleBusy}
                          style={styles.weekScheduleCancel}
                          accessibilityRole="button"
                          accessibilityLabel={`Hủy lịch ${day.weekday} ${day.label}`}
                        >
                          <Text style={styles.weekScheduleCancelText}>Hủy</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
                {scheduleDate ? (
                  <View style={styles.weekScheduleEditor}>
                    <Text style={styles.weekScheduleEditorTitle}>
                      {scheduleEditId ? 'Đổi khung giờ' : 'Chọn khóa học và giờ học'}
                    </Text>
                    {!scheduleEditId ? (
                      <>
                        <Text style={styles.weekScheduleFieldLabel}>Khóa học</Text>
                        {scheduleCourses.length ? (
                          <View style={styles.weekScheduleCourseChoices}>
                            {scheduleCourses.map((course) => (
                              <Pressable
                                key={course}
                                onPress={() => setScheduleCourse(course)}
                                style={[styles.weekScheduleCourse, scheduleCourse === course && styles.weekScheduleCourseSelected]}
                                accessibilityRole="button"
                                accessibilityState={{ selected: scheduleCourse === course }}
                              >
                                <Text style={[styles.weekScheduleCourseText, scheduleCourse === course && styles.weekScheduleCourseTextSelected]}>{course}</Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : (
                          <Text style={styles.weekScheduleErrorText}>Học viên chưa có khóa học đang học để xếp lịch.</Text>
                        )}
                        {selectedCourseRemaining != null ? (
                          <Text style={styles.weekScheduleHint}>
                            Còn {selectedCourseRemaining} buổi
                          </Text>
                        ) : null}
                      </>
                    ) : null}
                    <Text style={styles.weekScheduleFieldLabel}>Ca học (90 phút)</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weekScheduleTimeChoices}>
                      {WEEKLY_SCHEDULE_TIMES.map((time) => {
                        const conflict = getSlotConflict(time);
                        return (
                          <Pressable
                            key={time}
                            onPress={() => setScheduleTime(time)}
                            disabled={Boolean(conflict) || scheduleBusy}
                            style={[
                              styles.weekScheduleTime,
                              scheduleTime === time && styles.weekScheduleTimeSelected,
                              Boolean(conflict) && styles.weekScheduleTimeDisabled,
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: scheduleTime === time, disabled: Boolean(conflict) || scheduleBusy }}
                            accessibilityLabel={`${time}${conflict ? `, ${conflict}` : ''}`}
                          >
                            <Text style={[
                              styles.weekScheduleTimeText,
                              scheduleTime === time && styles.weekScheduleTimeTextSelected,
                              Boolean(conflict) && styles.weekScheduleTimeTextDisabled,
                            ]}>{time}</Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                    {scheduleTime ? <Text style={styles.weekScheduleHint}>Kết thúc lúc {getScheduleEndTime(scheduleTime)}</Text> : null}
                    <PrimaryButton
                      title={scheduleBusy ? 'Đang lưu…' : scheduleEditId ? 'Lưu thay đổi' : 'Tạo lịch học'}
                      disabled={scheduleBusy || !scheduleTime || !scheduleCourse || scheduleResource.loading || scheduleResource.error}
                      loading={scheduleBusy}
                      onPress={() => { void saveWeeklySchedule(); }}
                    />
                    <Pressable
                      onPress={() => { setScheduleDate(null); setScheduleEditId(null); setScheduleTime(''); }}
                      style={styles.weekScheduleEditorClose}
                      accessibilityRole="button"
                    >
                      <Text style={styles.weekScheduleEditorCloseText}>Đóng phần chọn ca</Text>
                    </Pressable>
                  </View>
                ) : null}
              </ScrollView>
            </View>
          </View>
        </Modal >
      </AppScreen >
    </KeyboardAvoidingView >
  );
}

const styles = createThemedStyles((colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.canvas },
  chatScreen: { flex: 1, paddingBottom: spacing.xs, gap: spacing.xs, backgroundColor: '#FFFFFF' },
  conversation: { flexDirection: 'row', alignItems: 'center' },
  inboxScreen: { paddingBottom: spacing.xl },
  chatHeader: { position: 'relative', zIndex: 30, elevation: 6, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 5, paddingRight: 7, paddingVertical: 6, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  chatHeaderBack: { width: 40, height: 40, borderRadius: 20, flexShrink: 0, zIndex: 20, alignItems: 'center', justifyContent: 'center' },
  chatHeaderBackPressed: { backgroundColor: '#F1F5F9' },
  chatHeaderBackPressedDark: { backgroundColor: '#1E293B' },
  chatHeaderIdentity: { flex: 1, minWidth: 0, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoActionButton: { width: '100%', height: 40, marginTop: 10, borderRadius: 999, backgroundColor: '#F1F5F9', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  infoActionButtonDark: { backgroundColor: '#1E293B' },
  infoActionText: { fontSize: 14, fontWeight: '600', color: '#334155' },
  chatHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  chatHeaderName: { color: '#1E293B', fontSize: typography.body, fontWeight: '700' },
  chatHeaderStatus: { color: '#64748B', fontSize: typography.micro, fontWeight: '500' },
  aiSupportStatusCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA' },
  aiSupportStatusCopy: { flex: 1, minWidth: 0, gap: 2 },
  aiSupportStatusTitle: { color: '#9A3412', fontSize: typography.caption, fontWeight: '800' },
  aiSupportStatusMessage: { color: '#7C2D12', fontSize: typography.micro, lineHeight: 16 },
  aiSupportError: { color: '#B91C1C', fontSize: typography.micro, fontWeight: '600' },
  aiSupportAction: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: spacing.sm, borderRadius: radius.sm, backgroundColor: '#C2410C' },
  aiSupportActionDisabled: { opacity: 0.6 },
  aiSupportActionText: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '800' },
  aiSupportPromptList: { alignSelf: 'stretch', flexDirection: 'column', gap: 6, paddingTop: spacing.xs },
  aiSupportPromptButton: { alignSelf: 'stretch', width: '100%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', alignItems: 'flex-start', justifyContent: 'center' },
  aiSupportPromptButtonDisabled: { opacity: 0.55 },
  aiSupportPromptText: { color: '#334155', fontSize: 12.5, fontWeight: '700', textAlign: 'left', lineHeight: 18 },
  chatHeaderAction: { width: 34, height: 40, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  groupAddHeaderAction: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#EFF6FF' },
  groupDeleteHeaderAction: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#FEF2F2' },
  groupLeaveHeaderAction: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#FFF7ED' },
  groupActionDisabled: { opacity: 0.5 },
  meetHeaderAction: { minWidth: 44, height: 34, paddingHorizontal: 10, borderRadius: 9999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  meetHeaderActionLive: { backgroundColor: brandScale[600], borderWidth: 1, borderColor: brandScale[600] },
  meetHeaderActionUpcoming: { backgroundColor: '#F1F5F9', opacity: 0.55 },
  meetHeaderLiveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: fixedColor('#FFFFFF') },
  attendanceHeaderAction: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  teacherAttendanceModal: { width: '100%', maxWidth: 420, maxHeight: '90%', overflow: 'hidden', borderRadius: 18, backgroundColor: '#FFFFFF' },
  teacherAttendanceModalHeader: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#0DA76B' },
  teacherAttendanceModalIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.2)' },
  teacherAttendanceModalHeading: { flex: 1, minWidth: 0, gap: 3 },
  teacherAttendanceModalTitle: { color: '#FFFFFF', fontSize: typography.body, fontWeight: '900' },
  teacherAttendanceModalSubtitle: { color: '#F1F5F9', fontSize: typography.micro, fontWeight: '800' },
  teacherAttendanceModalClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  teacherAttendanceModalBody: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.lg },
  teacherAttendanceStudentBox: { gap: 3, padding: spacing.md, borderWidth: 1, borderColor: '#C9F5E0', borderRadius: 22, backgroundColor: '#F8FAFC' },
  teacherAttendanceFieldCaption: { color: '#334155', fontSize: typography.micro, fontWeight: '900', letterSpacing: 0.6 },
  teacherAttendanceStudentName: { color: '#334155', fontSize: typography.heading, fontWeight: '900' },
  teacherAttendanceProgress: { color: '#334155', fontSize: typography.caption, fontWeight: '700' },
  teacherAttendanceFieldLabel: { marginBottom: spacing.xs, color: '#64748B', fontSize: typography.micro, fontWeight: '900', letterSpacing: 0.5 },
  teacherAttendanceGradeRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: '#E5EDF5', borderRadius: 18, backgroundColor: '#F8FAFC' },
  teacherAttendanceGradeStepper: { gap: 2 },
  teacherAttendanceGradeStep: { width: 35, height: 27, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DBE4EF', borderRadius: 8, backgroundColor: '#FFFFFF' },
  teacherAttendanceStepText: { color: '#64748B', fontSize: typography.heading, lineHeight: 19, fontWeight: '800' },
  teacherAttendanceGradeValue: { flex: 1, color: '#334155', fontSize: typography.body, fontWeight: '800', paddingVertical: spacing.xs },
  teacherAttendanceGradeMaximum: { color: '#CBD5E1', fontSize: typography.body, fontWeight: '900' },
  teacherAttendanceNoteInput: { minHeight: 82, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderColor: '#E5EDF5', borderRadius: 18, backgroundColor: '#F8FAFC', color: colors.ink, fontSize: typography.caption, fontWeight: '600' },
  teacherAttendanceModalActions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  teacherAttendanceCancelButton: {
    minHeight: 40,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.22)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  teacherAttendanceCancelButtonPressed: {
    transform: [{ translateY: 1 }],
    backgroundColor: '#F8FAFC',
  },
  teacherAttendanceCancelText: { color: '#64748B', fontSize: typography.caption, fontWeight: '900' },
  teacherAttendanceConfirmButton: {
    minHeight: 40,
    flex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderRadius: 9999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    shadowColor: '#334155',
    shadowOpacity: 0.24,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  teacherAttendanceConfirmButtonPressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.92,
  },
  teacherAttendanceConfirmText: { color: '#FFFFFF', fontSize: typography.caption, fontWeight: '900', textAlign: 'center' },
  attendancePromptCard: { width: '100%', maxWidth: 380, overflow: 'hidden', borderRadius: 18, backgroundColor: colors.surface },
  attendancePromptHeader: { minHeight: 148, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 16, backgroundColor: '#D7192D' },
  attendancePromptEyebrow: { color: '#F1F5F9', fontSize: typography.micro, fontWeight: '900', letterSpacing: 2 },
  attendancePromptSessionLabel: { color: '#FFFFFF', fontSize: typography.caption, fontWeight: '800' },
  attendancePromptSessionNumber: { color: '#FFFFFF', fontSize: 36, lineHeight: 42, fontWeight: '900' },
  attendancePromptSessionTotal: { color: '#E2E8F0', fontSize: typography.title, fontWeight: '800' },
  attendancePromptCourse: { color: '#FFFFFF', fontSize: typography.caption, lineHeight: 18, fontWeight: '800', textAlign: 'center' },
  attendancePromptDetails: { marginHorizontal: spacing.md, marginTop: spacing.md, padding: spacing.md, gap: 5, borderWidth: 1, borderColor: '#E8EEF5', borderRadius: 16, backgroundColor: '#F8FAFC' },
  attendancePromptDetailLabel: { color: '#64748B', fontSize: typography.micro, fontWeight: '900' },
  attendancePromptTeacher: { color: '#172033', fontSize: typography.body, fontWeight: '900' },
  attendancePromptDate: { color: '#64748B', fontSize: typography.caption },
  attendancePromptTime: { color: '#334155', fontSize: typography.caption, fontWeight: '600' },
  attendancePromptMessage: { marginHorizontal: spacing.md, marginTop: spacing.md, color: colors.muted, fontSize: typography.caption, lineHeight: 20, textAlign: 'center' },
  attendancePromptActions: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.md },
  attendancePromptButton: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9999,
    borderWidth: 1,
  },
  attendancePromptButtonPressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.92,
  },
  attendancePromptAccept: {
    backgroundColor: '#F1F5F9',
    borderColor: 'rgba(255,255,255,0.34)',
    shadowColor: '#334155',
    shadowOpacity: 0.24,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  attendancePromptDispute: {
    backgroundColor: '#334155',
    borderColor: 'rgba(255,255,255,0.28)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 3,
  },
  attendancePromptAcceptText: { color: '#FFFFFF', fontSize: typography.caption, fontWeight: '800' },
  attendancePromptDisputeText: { color: '#FFFFFF', fontSize: typography.caption, fontWeight: '800' },
  attendancePromptDisabled: { opacity: 0.6 },
  attendancePromptClose: { color: colors.muted, fontSize: typography.small, fontWeight: '600', paddingVertical: spacing.xs },
  inlineSearch: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md },
  inlineSearchInput: { flex: 1, minWidth: 0, color: colors.ink, fontSize: typography.small },
  searchStatus: { color: colors.muted, fontSize: typography.caption, paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  callEventRow: { width: '100%', alignItems: 'center', paddingVertical: spacing.xs },
  systemMessageRow: { width: '100%', alignItems: 'center', paddingVertical: spacing.xs },
  systemMessageCard: { maxWidth: '94%', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  systemMessageText: { flexShrink: 1, color: colors.ink, fontSize: typography.caption, lineHeight: 18, textAlign: 'center' },
  systemMessageTime: { color: colors.muted, fontSize: typography.micro },
  callEventCard: { maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  callEventCardMissed: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  callEventCopy: { flexShrink: 1, gap: 2 },
  callEventTitle: { fontSize: typography.micro, fontWeight: '700' },
  callEventSubtitle: { color: '#64748B', fontSize: typography.micro },
  callEventCallbackBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: brandScale[600], marginLeft: 4 },
  callEventCallbackBtnPressed: { backgroundColor: brandScale[700] },
  callEventCallbackText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  inboxFilterRow: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.xs },
  inboxFilterRowStudent: { gap: 0 },
  createGroupButton: { width: 42, height: 42, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: radius.sm, backgroundColor: colors.brandSoft },
  createGroupText: { color: colors.brand, fontSize: 11, fontWeight: '700' },
  groupModalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  groupModal: { maxHeight: '88%', gap: spacing.md, padding: spacing.lg, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surface },
  closeButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: spacing.sm },
  memberList: { maxHeight: 260, borderTopWidth: 1, borderTopColor: colors.line, borderBottomWidth: 1, borderBottomColor: colors.line },
  memberRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.line },
  memberCheck: { width: 24, height: 24, textAlign: 'center', textAlignVertical: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 6, color: colors.muted, overflow: 'hidden' },
  memberCheckSelected: { color: '#FFFFFF', backgroundColor: colors.brand, borderColor: colors.brand },
  filtersWrapper: { flex: 1, minWidth: 0 },
  filtersScroll: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  filterChipDew: { minHeight: 38, paddingHorizontal: 18 },
  filterChip: {
    minHeight: 38,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.22)',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 7,
    justifyContent: 'center',
    alignItems: 'center',
    outlineStyle: 'none' as never,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  filterChipActive: {
    backgroundColor: brandScale[600],
    borderColor: brandScale[600],
    shadowColor: brandScale[600],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 1,
  },
  filterChipActiveBrand: {
    backgroundColor: brandScale[600],
    borderColor: brandScale[600],
    shadowColor: brandScale[600],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 1,
  },
  filterText: { color: '#64748B', fontSize: 13, fontWeight: '800' },
  filterTextActive: { color: '#FFFFFF', fontWeight: '900' },
  dewClassGroupBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  dewClassGroupLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
    flexShrink: 0,
  },
  dewClassGroupScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
  },
  dewClassGroupEmptyPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#E2E8F0',
    backgroundColor: 'rgba(236, 253, 245, 0.85)',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dewClassGroupEmptyText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  dewClassGroupTag: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  dewClassGroupTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#334155',
  },
  dewGroupModeRow: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 4,
  },
  dewGroupModeBtn: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewGroupModeBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  dewGroupModeBtnActiveGreen: {
    backgroundColor: '#F1F5F9',
  },
  dewGroupModeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  dewGroupModeTextActive: {
    color: '#0F172A',
    fontWeight: '800',
  },
  dewGroupModeTextActiveWhite: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  dewGroupClassChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  dewGroupClassChipActive: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  dewGroupClassChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  dewGroupClassChipTextActive: {
    color: '#334155',
  },
  dewSelectAllClassBtn: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dewSelectAllClassBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  contactListCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    overflow: 'visible',
    marginTop: spacing.xs,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  contactRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 9, gap: 6, backgroundColor: '#FFFFFF' },
  contactRowFirst: { borderTopLeftRadius: 15, borderTopRightRadius: 15 },
  contactRowLast: { borderBottomLeftRadius: 15, borderBottomRightRadius: 15 },
  contactRowMenuOpen: { zIndex: 30, elevation: 30 },
  contactRowContent: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  contactRowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 4, gap: 10, borderRadius: radius.md },
  contactRowPressed: { backgroundColor: '#F8FAFC' },
  contactRowDivider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  contactOptionsWrap: { position: 'relative', zIndex: 1 },
  contactOptionsButton: { width: 36, height: 36, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: '#F8FAFC' },
  contactOptionsMenu: { position: 'absolute', top: 38, right: 0, width: 220, maxWidth: 260, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden', paddingVertical: 4, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 18, elevation: 999, zIndex: 999 },
  convOptionsModalRoot: { flex: 1, position: 'relative' },
  convOptionsModalCard: {
    position: 'absolute',
    width: 224,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.95)',
    padding: 6,
    gap: 4,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 20,
  },
  convOptionsModalItem: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'transparent',
  },
  convOptionsModalItemPressed: { backgroundColor: '#F1F5F9' },
  convOptionsModalItemDangerPressed: { backgroundColor: '#FEF2F2' },
  convOptionsModalItemDisabled: { opacity: 0.5 },
  convOptionsModalIconBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  convOptionsModalIconBoxDanger: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  convOptionsModalLabel: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: '#334155',
  },
  convOptionsModalLabelDanger: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: brandScale[600],
  },
  avatarContainer: { width: 42, height: 42, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  avatarRing: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, overflow: 'hidden', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  groupAvatarCircle: { backgroundColor: '#F1F5F9' },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarInitialsCircle: { alignItems: 'center', justifyContent: 'center' },
  avatarInitialsText: { fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  chatHeaderAvatarInitialsText: { fontSize: 13.5, fontWeight: '800', letterSpacing: 0.3 },
  otherAvatarInitialsText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.2 },
  roleBadgePill: { position: 'absolute', bottom: -2, right: -2, minWidth: 18, height: 16, paddingHorizontal: 3, borderRadius: 4, borderWidth: 1, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  roleBadgePillText: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '900', lineHeight: 14 },
  onlineDot: { position: 'absolute', top: -1, right: -1, width: 12, height: 12, borderRadius: 6, backgroundColor: '#22C55E', borderWidth: 2, borderColor: '#FFFFFF', zIndex: 10 },
  contactInfoCol: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 4 },
  contactHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  contactNameStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  contactNameText: { fontSize: typography.body, fontWeight: '700', color: '#1E293B', flexShrink: 1 },
  statusPillOnline: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  statusPillOnlineText: { fontSize: typography.micro, fontWeight: '600', color: '#15803D' },
  statusPillOffline: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  statusPillOfflineText: { fontSize: typography.micro, fontWeight: '600', color: '#64748B' },
  contactTimeText: { fontSize: typography.micro, fontWeight: '500', color: '#64748B' },
  contactMessageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  contactMessageText: { fontSize: typography.caption, color: '#64748B', flex: 1 },
  contactMessageTextUnread: { color: '#1E293B', fontWeight: '600' },
  contactMessageTextMissed: { color: brandScale[600], fontWeight: '700' },
  rowCallbackBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  rowCallbackBtnPressed: { backgroundColor: '#FEE2E2' },
  rowCallbackBtnText: { color: brandScale[600], fontSize: 10.5, fontWeight: '800' },
  unreadCountBadge: { minWidth: 20, height: 18, paddingHorizontal: 6, borderRadius: 9, backgroundColor: brandScale[600], alignItems: 'center', justifyContent: 'center' },
  unreadCountText: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '800' },
  chatHeaderAvatarWrap: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  chatHeaderAvatarImg: { width: 38, height: 38, borderRadius: 19 },
  groupHeaderAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  groupInfoAvatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  aiChatbotAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  conversationCopy: { flex: 1, gap: 3 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { color: colors.ink, fontSize: typography.body, fontWeight: '700', flexShrink: 1 },
  time: { color: colors.muted, fontSize: typography.caption },
  role: { color: colors.brand, fontSize: typography.caption, fontWeight: '600' },
  onlineStatus: { fontSize: typography.micro, fontWeight: '700' },
  online: { color: colors.greenText },
  offline: { color: colors.muted },
  preview: { color: colors.muted, fontSize: typography.small, flex: 1 },
  unread: { minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: 5, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  unreadText: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '800' },
  note: { color: colors.muted, fontSize: typography.caption, textAlign: 'center', lineHeight: 18, marginTop: spacing.sm },
  socketStatus: { color: colors.red, fontSize: typography.caption, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  dateDividerWrap: { alignItems: 'center', marginVertical: 10, paddingHorizontal: spacing.sm },
  loadOlderWrap: { alignItems: 'center', gap: 4, marginTop: 4, marginBottom: 2 },
  loadOlderButton: { minHeight: 34, minWidth: 150, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  loadOlderText: { color: colors.brand, fontSize: typography.caption, fontWeight: '700' },
  loadOlderError: { color: '#DC2626', fontSize: 12, textAlign: 'center' },
  dateDividerPill: { backgroundColor: '#64748B', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  dateDividerText: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '700' },
  threadSurface: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 14, backgroundColor: '#EAEBEE' },
  threadScroll: { flex: 1, backgroundColor: 'transparent' },
  thread: { paddingTop: spacing.sm, paddingHorizontal: spacing.sm, paddingBottom: spacing.xxl, flexGrow: 1, backgroundColor: 'transparent' },
  messageRowMine: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 14, position: 'relative', zIndex: 1 },
  messageRowGrouped: { marginBottom: 8 },
  messageMineContainer: { maxWidth: '96%', alignItems: 'flex-end', position: 'relative' },
  bubbleAndActionsRowMine: { width: 'auto', maxWidth: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', position: 'relative', zIndex: 100 },
  msgActionsMine: { position: 'relative', marginRight: 6, zIndex: 200 },
  actionBtnsPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reactionBtnContainer: { position: 'relative', alignItems: 'center', justifyContent: 'center', zIndex: 300 },
  msgActionBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center', shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 2, elevation: 1 },
  msgActionBtnActive: { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' },
  msgActionBtnHover: { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
  msgActionsHidden: { opacity: 0 },
  messageRowActive: { zIndex: 999999, elevation: 999999, position: 'relative' },
  bubbleWrap: { position: 'relative', width: 'auto', maxWidth: '96%', minWidth: 0, flexShrink: 1, alignSelf: 'flex-end' },
  bubbleWrapOther: { width: 'auto', maxWidth: '100%', flexShrink: 1, alignSelf: 'flex-start' },
  bubbleWrapAi: { width: '100%', maxWidth: '100%', flexGrow: 0 },
  bubbleBottomRight: { position: 'absolute', bottom: -11, right: 4, flexDirection: 'row', alignItems: 'center', gap: 4, zIndex: 200 },
  reactionBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 9999, paddingHorizontal: 6, paddingVertical: 1.5, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 3 },
  reactionBadgeEmoji: { fontSize: typography.micro },
  reactionBadgeCount: { fontSize: typography.micro, fontWeight: '700', color: '#475569' },
  reactionBadgeText: { fontSize: typography.micro, color: '#475569', fontWeight: '600' },
  likeCornerContainer: { position: 'relative', zIndex: 300 },
  likeCornerBtn: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center', shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 3 },
  likeCornerBtnActive: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  likeCornerEmojiText: { fontSize: typography.micro, lineHeight: 14 },
  reactionPopupBridge: { position: 'absolute', bottom: 24, right: -10, paddingBottom: 8, backgroundColor: 'transparent', zIndex: 999999, elevation: 999999 },
  reactionPopupBar: { width: '100%', flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: '#FFFFFF', borderRadius: 9999, paddingHorizontal: 4, paddingVertical: 3, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#0F172A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 14, elevation: 999999 },
  reactionPopupEmojiBtn: { width: 23, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  reactionPopupEmojiBtnHover: { backgroundColor: '#F1F5F9', transform: [{ scale: 1.1 }] },
  reactionPopupEmojiBtnSelected: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  reactionPopupEmojiText: { fontSize: 15 },
  optionsMenuCardMine: { position: 'absolute', top: 32, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden', paddingVertical: 4, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.22, shadowRadius: 24, elevation: 999999, zIndex: 999999 },
  optionsMenuCardOther: { position: 'absolute', top: 32, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden', paddingVertical: 4, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.22, shadowRadius: 24, elevation: 999999, zIndex: 999999 },
  optionsMenuItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#FFFFFF' },
  optionsMenuItemPressed: { backgroundColor: '#F8FAFC' },
  optionsMenuItemBorderTop: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  optionsMenuItemText: { flexShrink: 1, fontSize: 12, fontWeight: '500', color: '#334155' },
  optionsMenuItemAmber: { color: '#B45309' },
  optionsMenuItemRed: { color: brandScale[600] },
  bubble: { borderRadius: 9, paddingHorizontal: 14, paddingVertical: 12, position: 'relative', maxWidth: '100%', minWidth: 0, flexShrink: 1 },
  bubbleMine: { backgroundColor: '#E4F0FF', borderWidth: 1, borderColor: '#D1E1F2' },
  bubbleOther: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  bubbleAiSupport: { width: '100%', maxWidth: '100%', alignSelf: 'stretch' },
  imageMessageBubble: { paddingHorizontal: 0, paddingVertical: 0, backgroundColor: 'transparent', borderWidth: 0 },
  recalledMessageBubble: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#E4F0FF', borderWidth: 1, borderColor: '#D1E1F2', borderRadius: 9 },
  recalledMessageContent: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  recalledMessageText: { color: '#64748B', fontSize: typography.micro, fontStyle: 'italic' },
  imageCaption: { maxWidth: 220, marginTop: spacing.xs, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  imageCaptionMine: { backgroundColor: '#E4F0FF', borderWidth: 1, borderColor: '#D1E1F2' },
  imageCaptionOther: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  fileAttachmentCard: { width: 220, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 9, padding: 8, borderRadius: 10 },
  fileAttachmentCardMine: { backgroundColor: '#F2F7FF' },
  fileAttachmentCardOther: { backgroundColor: '#F1F5F9' },
  fileTypeBadge: { width: 36, height: 36, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  fileTypeBadgeText: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '900' },
  fileAttachmentInfo: { flex: 1, minWidth: 0, gap: 2 },
  fileAttachmentName: { color: '#1E293B', fontSize: typography.micro, fontWeight: '600' },
  fileAttachmentType: { color: '#64748B', fontSize: typography.micro },
  fileAttachmentCaption: { marginTop: 4, paddingHorizontal: 2, fontSize: typography.caption, lineHeight: 18 },
  stickerBubble: { padding: 0, backgroundColor: 'transparent', borderWidth: 0 },
  chatSticker: { width: 120, height: 120 },
  pinnedBubble: { borderWidth: 1.5, borderColor: '#93C5FD' },
  messagePinnedLabel: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: '#DBEAFE' },
  messagePinnedLabelText: { color: '#1D4ED8', fontSize: 10, fontWeight: '700' },
  pinnedBannerCard: { marginHorizontal: 12, marginTop: 8, marginBottom: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#F0F9FF', borderWidth: 1, borderColor: '#BAE6FD', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', position: 'relative', overflow: 'hidden', shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  pinnedBannerAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: '#3B82F6' },
  pinnedBannerBody: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, paddingLeft: 4 },
  pinnedBannerIconWrap: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  pinnedBannerContent: { flex: 1, minWidth: 0 },
  pinnedBannerTitle: { fontSize: typography.micro, fontWeight: '800', letterSpacing: 0.6, color: '#1D4ED8', marginBottom: 1 },
  pinnedBannerText: { fontSize: typography.caption, fontWeight: '500', color: '#334155' },
  pinnedBannerUnpinBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 6, marginLeft: 8 },
  messageTextMine: { color: '#1E293B', fontSize: typography.small, lineHeight: 20 },
  messageTextOther: { color: '#1E293B', fontSize: typography.small, lineHeight: 20 },
  messageBubbleTime: { alignSelf: 'flex-start', marginTop: 4, color: '#64748B', fontSize: 11, lineHeight: 14, fontWeight: '500' },
  attachmentNameMine: { color: '#1E293B', fontSize: typography.caption, fontWeight: '600' },
  attachmentNameOther: { color: '#1E293B', fontSize: typography.caption, fontWeight: '600' },
  replyPreviewMine: { borderLeftWidth: 2, borderLeftColor: '#3B82F6', paddingLeft: 6, marginBottom: 4 },
  replyPreviewTextMine: { color: '#64748B', fontSize: typography.micro, fontStyle: 'italic' },
  replyPreviewOther: { borderLeftWidth: 2, borderLeftColor: '#94A3B8', paddingLeft: 6, marginBottom: 4 },
  replyPreviewTextOther: { color: '#64748B', fontSize: typography.micro, fontStyle: 'italic' },
  msgFooterMine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 4, paddingRight: 4, zIndex: 1 },
  messageRejectedNotice: { marginTop: 2, paddingRight: 4, color: brandScale[600], fontSize: typography.micro, fontWeight: '700', textAlign: 'right' },
  readStatusWrap: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#64748B', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  readStatusText: { color: '#FFFFFF', fontSize: typography.micro, fontWeight: '600' },
  messageRowOther: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 14 },
  messageRowAiAssistant: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  otherAvatarWrap: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  otherAvatarImg: { width: 32, height: 32, borderRadius: 16 },
  aiMessageAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  messageOtherContainer: { flex: 1, width: '100%', maxWidth: '100%', minWidth: 0, alignItems: 'flex-start' },
  messageOtherContainerAi: { width: '100%', flex: 0, alignItems: 'stretch' },
  groupSenderHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, marginLeft: 2, maxWidth: '100%' },
  groupSenderName: { color: '#475569', fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  groupSenderRolePill: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6, flexShrink: 0 },
  groupSenderRoleText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', lineHeight: 13 },
  bubbleAndActionsRowOther: { width: 'auto', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', zIndex: 100 },
  bubbleAndActionsRowAi: { width: '100%', alignItems: 'stretch' },
  msgActionsOther: { position: 'relative', marginLeft: 6, zIndex: 200, flexShrink: 0 },
  typingIndicator: { alignSelf: 'flex-start', marginTop: spacing.xs, marginLeft: 42, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0', flexDirection: 'row', alignItems: 'center', gap: 6 },
  typingIndicatorText: { color: '#334155', fontSize: 12.5, fontWeight: '700' },
  aiFeedbackContainer: { alignSelf: 'stretch', marginTop: 14, marginBottom: 8, paddingHorizontal: 12 },
  aiFeedbackSection: { alignSelf: 'stretch', alignItems: 'center', gap: 8 },
  aiFeedbackTitle: { fontSize: 11, fontWeight: '700', color: '#64748B', textAlign: 'center' },
  aiFeedbackRow: { alignSelf: 'stretch', flexDirection: 'row', gap: 10 },
  aiFeedbackBtnAgree: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  aiFeedbackBtnAgreeText: { fontSize: 12, fontWeight: '800', color: '#334155' },
  aiFeedbackBtnDisagree: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  aiFeedbackBtnDisagreeText: { fontSize: 12, fontWeight: '800', color: '#475569' },
  aiReasonCol: { alignSelf: 'stretch', flexDirection: 'column', gap: 6 },
  aiReasonBtn: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  aiReasonText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  aiReExplainNotice: { alignSelf: 'stretch', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', alignItems: 'center' },
  aiReExplainText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8', textAlign: 'center' },
  aiFinalExplainBtn: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' },
  aiFinalExplainText: { fontSize: 12, fontWeight: '800', color: '#0369A1' },
  aiFinalStaffBtn: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
  aiFinalStaffText: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  aiInviteNotice: { alignSelf: 'stretch', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#DDD6FE', backgroundColor: '#F5F3FF', alignItems: 'center' },
  aiInviteText: { fontSize: 12, fontWeight: '700', color: '#6D28D9', textAlign: 'center' },
  aiEndedNotice: { alignSelf: 'stretch', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', alignItems: 'center', gap: 6 },
  aiEndedTitle: { fontSize: 12.5, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  aiEndedText: { fontSize: 12, fontWeight: '600', color: '#64748B', textAlign: 'center' },
  aiEndedActionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  aiRestartSessionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  aiRestartSessionBtnText: { fontSize: 12, fontWeight: '800', color: '#334155' },
  aiCloseSessionBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  aiCloseSessionBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  aiEndSessionChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  aiEndSessionChipText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  aiRestartFooterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: brandScale[600] },
  aiRestartFooterBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  sticker: { fontSize: 38, lineHeight: 46 },
  composerBar: { alignSelf: 'stretch', marginHorizontal: 10, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 18, overflow: 'hidden' },
  composerLocked: { gap: 8, paddingHorizontal: spacing.lg, paddingVertical: 14, backgroundColor: '#F1F5F9' },
  composerLockedText: { flex: 1, color: '#64748B', fontSize: 13, fontWeight: '700' },
  composerTools: { flexDirection: 'row', alignItems: 'center', gap: 1, flexShrink: 0 },
  composerIcon: { width: 30, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  composerInputPill: { flex: 1, minWidth: 0, height: 44, maxHeight: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 22, paddingHorizontal: 10, paddingVertical: 0, overflow: 'hidden' },
  composerTextInput: { flex: 1, minWidth: 0, height: 44, maxHeight: 44, color: '#1E293B', fontSize: 14, lineHeight: 20, paddingTop: (Platform.OS === 'android' ? 11 : 12), paddingBottom: (Platform.OS === 'android' ? 11 : 12), paddingHorizontal: 0, includeFontPadding: false, textAlign: 'left', textAlignVertical: 'center', ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0, lineHeight: '20px', paddingTop: 12, paddingBottom: 12, height: '44px' } as never) : {}) },
  composerEmoji: { width: 26, height: 38, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  composerAiBtn: { height: 38, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 19, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  composerAiBtnActive: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  composerAiBtnCompact: { paddingHorizontal: 8 },
  composerAiBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  composerAiBtnTextActive: { color: '#334155' },
  composerAiOnBadge: { borderRadius: 999, backgroundColor: brandScale[600], paddingHorizontal: 6, paddingVertical: 2 },
  composerAiOnBadgeText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  composerSendBtn: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center', shadowColor: brandScale[600], shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.16, shadowRadius: 3, elevation: 1 },
  bubbleAiAutoReply: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  aiAutoReplyIdentityRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  aiAutoReplySenderName: { color: '#334155', fontSize: 11.5, fontWeight: '800' },
  aiAutoReplyBadgePill: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 999, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  aiAutoReplyBadgeText: { color: '#334155', fontSize: 9.5, fontWeight: '800' },
  aiAutoReplyFooterCaption: { marginTop: 6, paddingTop: 5, borderTopWidth: 1, borderTopColor: '#F1F5F9', color: '#334155', fontSize: 10.5, fontStyle: 'italic', lineHeight: 14 },
  aiAutoReplyStatusBar: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: -spacing.sm, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  aiAutoReplyStatusBarAmber: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  aiAutoReplyStatusBarSlate: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  aiAutoReplyStatusText: { flex: 1, color: '#334155', fontSize: 11.5, fontWeight: '700' },
  aiAutoReplyStatusTextAmber: { color: '#92400E' },
  aiAutoReplyStatusTextSlate: { color: '#475569' },
  aiAutoReplySheet: { width: '100%', paddingHorizontal: spacing.lg, paddingTop: 10, paddingBottom: spacing.xl, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: '#FFFFFF', gap: 14 },
  aiAutoReplyHandle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 999, backgroundColor: '#E2E8F0', marginBottom: 2 },
  aiAutoReplySheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  aiAutoReplySheetTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  aiAutoReplyIconBadge: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  aiAutoReplyTitleMeta: { flex: 1, minWidth: 0 },
  aiAutoReplySheetTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  aiAutoReplySheetSub: { fontSize: 11.5, fontWeight: '500', color: '#64748B', marginTop: 1 },
  aiAutoReplyStateChip: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#F1F5F9' },
  aiAutoReplyStateChipOn: { backgroundColor: '#F1F5F9' },
  aiAutoReplyStateDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#94A3B8' },
  aiAutoReplyStateDotOn: { backgroundColor: '#F1F5F9' },
  aiAutoReplyStateChipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  aiAutoReplyStateChipTextOn: { color: '#334155' },
  aiAutoReplySwitchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  aiAutoReplySwitchRowOn: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  aiAutoReplySwitchCopy: { flex: 1, minWidth: 0, gap: 3 },
  aiAutoReplySwitchLabel: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  aiAutoReplySwitchSub: { fontSize: 11.5, color: '#64748B', lineHeight: 16 },
  aiAutoReplyDelayHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  aiAutoReplyDelayHeading: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  aiAutoReplyDelaySummaryChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  aiAutoReplyDelaySummaryText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  aiAutoReplyDelayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aiAutoReplyDelayChip: { flexBasis: '31%', flexGrow: 1, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  aiAutoReplyDelayChipActive: { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
  aiAutoReplyDelayChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  aiAutoReplyDelayChipTextActive: { color: '#FFFFFF' },
  aiAutoReplyDescCard: { padding: 12, borderRadius: 14, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#F1F5F9' },
  aiAutoReplyDesc: { fontSize: 11.5, color: '#64748B', lineHeight: 17 },
  aiAutoReplyLockBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 12, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  aiAutoReplyLockText: { flex: 1, fontSize: 11.5, fontWeight: '600', color: '#92400E' },
  aiAutoReplyDisabled: { opacity: 0.45 },
  aiAutoReplyCloseBtn: { marginTop: 2, minHeight: 40, borderRadius: 12, backgroundColor: brandScale[600], alignItems: 'center', justifyContent: 'center' },
  aiAutoReplyCloseBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  messageInput: { minHeight: 42, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvas, color: colors.ink, fontSize: typography.small },
  composerSendBtnDisabled: { backgroundColor: '#FCA5A5', opacity: 0.72, shadowOpacity: 0 },
  replyBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.brandSoft, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  replyBarText: { flex: 1, color: colors.brandDark, fontSize: typography.caption, fontWeight: '600' },
  cancelReply: { color: colors.brandDark, fontSize: typography.title, paddingHorizontal: spacing.sm },
  pickerBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  pickerCard: { height: '48%', maxHeight: 400, minHeight: 280, gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xl, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surface },
  attachmentPickerCard: { height: 'auto', maxHeight: '45%', minHeight: 0, paddingBottom: spacing.lg },
  pickerBody: { flex: 1, minHeight: 0, gap: spacing.sm },
  pickerTabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  pickerTab: { flex: 1, height: 42, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  pickerTabActive: { borderBottomColor: colors.brand },
  pickerTabText: { color: colors.muted, fontSize: typography.caption, fontWeight: '700' },
  pickerTabTextActive: { color: colors.brand },
  stickerSearch: { height: 40, flexShrink: 0, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvas, color: colors.ink, fontSize: typography.small },
  stickerCategories: { alignItems: 'center', gap: spacing.xs, paddingBottom: 2 },
  stickerCategory: { paddingHorizontal: spacing.sm, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.canvas },
  stickerCategoryActive: { backgroundColor: colors.brand },
  stickerCategoryText: { color: colors.muted, fontSize: typography.caption, fontWeight: '700' },
  stickerCategoryTextActive: { color: '#FFFFFF' },
  pickerPanel: { flex: 1, minHeight: 0 },
  stickerPickerPanel: { gap: spacing.xs },
  stickerCategoryScroller: { flexGrow: 0, flexShrink: 0, minHeight: 34 },
  pickerContent: { flex: 1, minHeight: 0 },
  stickerSections: { paddingBottom: spacing.sm },
  stickerSection: { marginBottom: spacing.xs },
  stickerSectionTitle: { marginBottom: 2, color: colors.muted, fontSize: typography.micro, fontWeight: '800', letterSpacing: 1 },
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' },
  stickerTile: { width: '24%', aspectRatio: 1, margin: '0.5%', alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  stickerImage: { width: 58, height: 58, maxWidth: '100%' },
  pickerEmpty: { paddingVertical: spacing.xl, color: colors.muted, textAlign: 'center', fontSize: typography.small },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', paddingBottom: spacing.sm },
  emojiTile: { width: '16.66%', height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  emojiPickerContent: { paddingTop: spacing.sm },
  gifEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.xl },
  gifPickerContent: { minHeight: 0 },
  gifBadge: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.canvas, color: colors.ink, fontSize: typography.title, fontWeight: '800' },
  gifTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '700' },
  gifDescription: { maxWidth: 280, color: colors.muted, textAlign: 'center', fontSize: typography.caption, lineHeight: 18 },
  pickerOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.canvas },
  chatGif: { minWidth: 112, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.goldSoft },
  chatGifText: { color: colors.brand, fontSize: typography.caption, fontWeight: '900', letterSpacing: 1 },
  messageImageAttachment: { width: 180, height: 150, borderRadius: radius.md },
  chatAttachment: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  infoBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, backgroundColor: colors.overlay },
  infoCard: { width: '100%', maxWidth: 360, maxHeight: '86%', alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  infoCardDew: {
    position: 'relative',
    overflow: 'hidden',
    maxWidth: 388,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    shadowColor: '#334155',
    shadowOpacity: 0.22,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  dewModalTopBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 4, zIndex: 2 },
  dewReportTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  dewReportIconBadge: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#FFF1F2', borderWidth: 1, borderColor: '#FECDD3', alignItems: 'center', justifyContent: 'center' },
  dewReportCloseBtn: { width: 40, height: 40, borderRadius: 999, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', outlineStyle: 'none' as never },
  dewReportTextarea: { borderRadius: 18, borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', padding: 12, minHeight: 82 },
  infoName: { color: colors.ink, fontSize: typography.heading, fontWeight: '800', textAlign: 'center' },
  infoRole: { color: colors.brand, fontSize: typography.small, fontWeight: '700', textTransform: 'capitalize' },
  infoStatus: { color: colors.muted, fontSize: typography.caption },
  groupInfoMembers: { width: '100%', gap: spacing.xs, marginTop: spacing.sm },
  groupInfoHeading: { color: colors.ink, fontSize: typography.caption, fontWeight: '800' },
  groupInfoList: { maxHeight: 210, width: '100%' },
  groupInfoMember: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  groupInfoMemberCopy: { flex: 1, minWidth: 0, gap: 2 },
  groupInfoMemberName: { color: colors.ink, fontSize: typography.caption, fontWeight: '700' },
  groupInfoMemberRole: { color: colors.muted, fontSize: typography.micro },
  groupInfoEmpty: { color: colors.muted, fontSize: typography.micro, lineHeight: 18 },
  groupActionBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(15, 23, 42, 0.56)' },
  groupActionCard: { width: '100%', maxWidth: 360, alignItems: 'center', gap: spacing.md, padding: spacing.xl, borderRadius: 24, backgroundColor: colors.surface },
  groupActionIcon: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27 },
  groupActionIconLeave: { backgroundColor: '#FFF7ED' },
  groupActionIconDelete: { backgroundColor: '#FEF2F2' },
  groupActionTitle: { color: colors.ink, fontSize: typography.heading, fontWeight: '800', textAlign: 'center' },
  groupActionDescription: { color: colors.muted, fontSize: typography.caption, lineHeight: 20, textAlign: 'center' },
  groupActionError: { width: '100%', padding: spacing.sm, borderRadius: 10, backgroundColor: '#FEF2F2', color: '#B91C1C', fontSize: typography.micro, lineHeight: 18, textAlign: 'center' },
  groupActionButtons: { width: '100%', flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  groupActionButton: { minHeight: 46, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  groupActionCancel: { backgroundColor: '#F1F5F9' },
  groupActionLeave: { backgroundColor: '#EA580C' },
  groupActionDelete: { backgroundColor: brandScale[600] },
  groupActionButtonDisabled: { opacity: 0.55 },
  groupActionCancelText: { color: colors.ink, fontSize: typography.caption, fontWeight: '700' },
  groupActionConfirmText: { color: '#FFFFFF', fontSize: typography.caption, fontWeight: '800' },
  groupManagementBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.48)' },
  groupManagementSheet: { maxHeight: '88%', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.surface },
  groupManagementHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  groupManagementHeadingCopy: { flex: 1, gap: 3 },
  groupManagementTitle: { color: colors.ink, fontSize: typography.heading, fontWeight: '800' },
  groupManagementSubtitle: { color: colors.muted, fontSize: typography.micro },
  groupManagementClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#F1F5F9' },
  groupMemberSearch: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: '#F8FAFC' },
  groupMemberSearchInput: { flex: 1, minWidth: 0, color: colors.ink, fontSize: typography.caption, paddingVertical: spacing.sm },
  groupMemberCandidates: { flexGrow: 0, minHeight: 90, maxHeight: 360 },
  groupMemberCandidatesContent: { gap: spacing.xs, paddingVertical: spacing.xs },
  groupMemberCandidate: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: 15, backgroundColor: colors.surface },
  groupMemberCandidateSelected: { borderColor: '#93C5FD', backgroundColor: '#EFF6FF' },
  groupMemberCandidateCopy: { flex: 1, minWidth: 0, gap: 3 },
  groupMemberCandidateName: { color: colors.ink, fontSize: typography.caption, fontWeight: '700' },
  groupMemberCandidateRole: { color: colors.muted, fontSize: typography.micro },
  groupMemberCheckbox: { width: 23, height: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: 7, backgroundColor: colors.surface },
  groupMemberCheckboxSelected: { borderColor: colors.blue, backgroundColor: colors.blue },
  groupMemberEmpty: { paddingVertical: spacing.xl, color: colors.muted, fontSize: typography.caption, textAlign: 'center' },
  groupManagementActions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  groupManagementButton: { minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  groupManagementCancel: { backgroundColor: '#F1F5F9' },
  groupManagementConfirm: { backgroundColor: colors.brand },
  groupManagementButtonDisabled: { opacity: 0.45 },
  groupManagementCancelText: { color: colors.ink, fontSize: typography.caption, fontWeight: '700' },
  groupManagementConfirmText: { color: '#FFFFFF', fontSize: typography.caption, fontWeight: '800' },
  teacherDetails: { width: '100%', gap: spacing.xs, marginTop: spacing.xs },
  teacherDetailRow: { flexDirection: 'row', gap: spacing.xs },
  teacherDetail: { flex: 1, minHeight: 58, justifyContent: 'center', gap: 3, padding: spacing.sm },
  teacherDetailSlate: { backgroundColor: '#F8FAFC' },
  teacherDetailAmber: { backgroundColor: '#FFFBEB' },
  teacherDetailBlue: { backgroundColor: '#EFF6FF' },
  teacherDetailYellow: { backgroundColor: '#FEFCE8' },
  teacherDetailViolet: { backgroundColor: '#F5F3FF' },
  teacherDetailLabel: { color: '#64748B', fontSize: typography.caption },
  teacherDetailLabelAmber: { color: '#B45309', fontSize: typography.caption },
  teacherDetailLabelBlue: { color: '#2563EB', fontSize: typography.caption },
  teacherDetailLabelYellow: { color: '#CA8A04', fontSize: typography.caption },
  teacherDetailLabelViolet: { color: '#7C3AED', fontSize: typography.caption },
  teacherDetailValue: { color: '#334155', fontSize: typography.caption, fontWeight: '700' },
  teacherDetailValueAmber: { color: '#B45309', fontSize: typography.caption, fontWeight: '700' },
  teacherDetailValueBlue: { color: '#1D4ED8', fontSize: typography.caption, fontWeight: '700' },
  teacherDetailValueYellow: { color: '#A16207', fontSize: typography.caption, fontWeight: '700' },
  teacherDetailsMessage: { color: colors.muted, fontSize: typography.caption, textAlign: 'center' },
  teacherDetailsError: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm },
  teacherDetailsRetry: { color: colors.brand, fontSize: typography.caption, fontWeight: '700' },
  weekScheduleButton: { width: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginTop: spacing.xs, borderRadius: radius.md, borderWidth: 1, borderColor: '#DDD6FE', backgroundColor: '#F5F3FF' },
  weekScheduleButtonDisabled: { opacity: 0.5 },
  weekScheduleButtonText: { color: '#6D28D9', fontSize: typography.small, fontWeight: '800' },
  weekScheduleBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  weekScheduleSheet: { maxHeight: '92%', paddingTop: spacing.lg, paddingHorizontal: spacing.md, paddingBottom: spacing.xl, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surface },
  weekScheduleHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  weekScheduleHeading: { flex: 1, gap: 2 },
  weekScheduleTitle: { color: colors.ink, fontSize: typography.heading, fontWeight: '800' },
  weekScheduleSubtitle: { color: colors.muted, fontSize: typography.caption },
  weekScheduleClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.canvas },
  weekScheduleNavigator: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm, paddingVertical: spacing.xs, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#E2E8F0' },
  weekScheduleArrow: { width: 40, height: 38, alignItems: 'center', justifyContent: 'center' },
  weekScheduleArrowText: { color: colors.brand, fontSize: typography.display, lineHeight: 30, fontWeight: '700' },
  weekScheduleRange: { color: colors.ink, fontSize: typography.small, fontWeight: '800' },
  weekScheduleHint: { marginTop: 4, color: colors.muted, fontSize: typography.caption },
  weekScheduleError: { marginVertical: spacing.xs, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: '#FEF2F2' },
  weekScheduleErrorText: { color: '#B91C1C', fontSize: typography.caption, fontWeight: '600' },
  weekScheduleDays: { flexShrink: 1, marginTop: spacing.xs },
  weekScheduleDaysContent: { gap: spacing.xs, paddingBottom: spacing.md },
  weekScheduleDayRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: colors.surface },
  weekScheduleDayCopy: { flex: 1, minWidth: 0, gap: 2 },
  weekScheduleDayName: { color: colors.ink, fontSize: typography.caption, fontWeight: '800' },
  weekScheduleDayDate: { color: colors.muted, fontSize: typography.micro },
  weekScheduleBooked: { color: '#6D28D9', fontSize: typography.micro, fontWeight: '700' },
  weekScheduleEmpty: { color: colors.muted, fontSize: typography.micro },
  weekScheduleDayAction: { minHeight: 34, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.sm, backgroundColor: '#EDE9FE' },
  weekScheduleDayActionDisabled: { opacity: 0.45 },
  weekScheduleDayActionText: { color: '#6D28D9', fontSize: typography.micro, fontWeight: '800' },
  weekScheduleCancel: { minHeight: 34, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.sm, backgroundColor: '#FEF2F2' },
  weekScheduleCancelText: { color: brandScale[700], fontSize: typography.micro, fontWeight: '800' },
  weekScheduleEditor: { gap: spacing.xs, marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: '#F8FAFC' },
  weekScheduleEditorTitle: { color: colors.ink, fontSize: typography.small, fontWeight: '800' },
  weekScheduleFieldLabel: { marginTop: spacing.xs, color: colors.muted, fontSize: typography.caption, fontWeight: '700' },
  weekScheduleCourseChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  weekScheduleCourse: { maxWidth: '100%', paddingHorizontal: spacing.sm, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: colors.surface },
  weekScheduleCourseSelected: { borderColor: '#7C3AED', backgroundColor: '#EDE9FE' },
  weekScheduleCourseText: { color: colors.ink, fontSize: typography.micro, fontWeight: '600' },
  weekScheduleCourseTextSelected: { color: '#6D28D9', fontWeight: '800' },
  weekScheduleTimeChoices: { gap: spacing.xs, paddingVertical: 2 },
  weekScheduleTime: { minWidth: 58, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs, paddingVertical: spacing.sm, borderRadius: radius.sm, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: colors.surface },
  weekScheduleTimeSelected: { borderColor: '#7C3AED', backgroundColor: '#EDE9FE' },
  weekScheduleTimeDisabled: { borderColor: '#E2E8F0', backgroundColor: '#F1F5F9' },
  weekScheduleTimeText: { color: colors.ink, fontSize: typography.micro, fontWeight: '700' },
  weekScheduleTimeTextSelected: { color: '#6D28D9', fontWeight: '900' },
  weekScheduleTimeTextDisabled: { color: '#64748B' },
  weekScheduleEditorClose: { minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  weekScheduleEditorCloseText: { color: colors.muted, fontSize: typography.caption, fontWeight: '700' },
  infoClose: { minHeight: 42, minWidth: 100, marginTop: spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.brandSoft },
  infoCloseText: { color: colors.brandDark, fontSize: typography.small, fontWeight: '800' },
  inboxLockedContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, minHeight: 420 },
  inboxLockedCard: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 24, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 4 },
  inboxLockedIconCircle: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  inboxLockedTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A', marginBottom: 8, textAlign: 'center' },
  inboxLockedDesc: { fontSize: 13, lineHeight: 20, color: '#64748B', textAlign: 'center', marginBottom: 20 },
  inboxLockedBenefits: { width: '100%', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#F1F5F9', marginBottom: 20 },
  inboxBenefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inboxBenefitDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  inboxBenefitText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#1E293B' },
  inboxLockedCtaBtn: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 9999, backgroundColor: brandScale[600], borderWidth: 1, borderColor: 'rgba(255,255,255,0.34)' },
  inboxLockedCtaText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  dewPinnedAiRow: {
    backgroundColor: '#FFFFFF',
  },
  dewPinnedAiAvatar: {
    position: 'relative',
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  dewPinnedAiOnlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dewSoftOnlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22C55E',
  },
  dewPinnedAiOnlineText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#334155',
  },
  dewContactDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dewContactDotOnline: {
    backgroundColor: '#F1F5F9',
  },
  dewContactDotOffline: {
    backgroundColor: '#CBD5E1',
  },
}), { remapGreen: true });
