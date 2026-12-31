const MobilePushToken = require('../models/MobilePushToken');
const logger = require('../config/logger');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_TICKET_LIMIT = 100;
const DEDUP_CACHE = new Map();
const DEDUP_MAX_SIZE = 5000;

const ROOM_ROLES = {
  ALL_TEACHER: ['teacher'],
  ALL_STUDENT: ['student'],
  ALL_ADMIN: [],
  ALL_STAFF: [],
  ALL_SUPPORT: [],
};

function isPromotionNotification(data = {}) {
  const type = String(data.type || '').toUpperCase();
  return type === 'PROMO'
    || data.payload?.kind === 'promotion'
    || data.payload?.isPromotion === true;
}

function parseBranchReceiver(key) {
  const match = /^ALL_(STUDENT|TEACHER)_(.+)$/.exec(String(key || '').trim());
  if (!match) return null;
  const branchKey = match[2].trim();
  if (!branchKey) return null;
  return {
    role: match[1] === 'STUDENT' ? 'student' : 'teacher',
    branchKey,
  };
}

function pruneDedupCache(now = Date.now()) {
  if (DEDUP_CACHE.size < DEDUP_MAX_SIZE) return;
  for (const [key, expiresAt] of DEDUP_CACHE.entries()) {
    if (expiresAt <= now) DEDUP_CACHE.delete(key);
  }
  if (DEDUP_CACHE.size >= DEDUP_MAX_SIZE) {
    DEDUP_CACHE.clear();
  }
}

function shouldDeduplicate(dedupKey, ttlMs = 30_000) {
  if (!dedupKey) return false;
  const now = Date.now();
  const existingExpiry = DEDUP_CACHE.get(dedupKey);
  if (existingExpiry && existingExpiry > now) {
    return true;
  }
  pruneDedupCache(now);
  DEDUP_CACHE.set(dedupKey, now + ttlMs);
  return false;
}

function buildDedupKey(targetKey, eventName, data = {}) {
  const entityId = String(
    data.notificationId
    || data.messageId
    || data.callId
    || data.scheduleId
    || data.assignmentId
    || data.quizId
    || data.id
    || '',
  );
  if (!entityId) return '';
  const extra = data.offsetMinutes != null ? `:${data.offsetMinutes}` : '';
  return `${targetKey}:${eventName}:${entityId}${extra}`;
}

function buildEventNotification(eventName, data = {}) {
  switch (eventName) {
    case 'message:receive':
      return { title: 'Tin nhắn mới', body: 'Bạn vừa nhận được tin nhắn mới.', channelId: 'default' };
    case 'call:incoming':
      return { title: 'Cuộc gọi đến', body: 'Bạn có một cuộc gọi đến.', channelId: 'calls', priority: 'high' };
    case 'call:missed':
      return { title: 'Cuộc gọi nhỡ', body: 'Bạn có một cuộc gọi nhỡ.', channelId: 'calls' };
    case 'quiz:assigned':
      return { title: 'Bài kiểm tra mới', body: 'Bạn vừa được giao một bài kiểm tra.', channelId: 'default' };
    case 'assignment:new':
      return { title: 'Bài tập mới', body: 'Bạn vừa được giao một bài tập mới.', channelId: 'default' };
    case 'assignment:deadline':
      return { title: 'Sắp đến hạn nộp bài', body: 'Bạn có bài tập sắp đến hạn nộp.', channelId: 'default' };
    case 'assignment:graded':
      return { title: 'Kết quả bài tập', body: 'Giảng viên đã chấm điểm bài tập của bạn.', channelId: 'default' };
    case 'class:started':
      return { title: 'Buổi học đang bắt đầu', body: 'Đã đến giờ vào lớp học trực tuyến.', channelId: 'schedule' };
    case 'class:reminder': {
      const offset = Number(data.offsetMinutes);
      if (offset === 1440) {
        return { title: 'Nhắc lịch học ngày mai', body: 'Bạn có buổi học vào ngày mai (trước 24 giờ).', channelId: 'schedule' };
      }
      if (offset === 60) {
        return { title: 'Lịch học sau 60 phút', body: 'Buổi học của bạn sẽ bắt đầu sau 60 phút.', channelId: 'schedule' };
      }
      if (offset === 15) {
        return { title: 'Lịch học sau 15 phút', body: 'Hãy chuẩn bị vào lớp, buổi học bắt đầu sau 15 phút.', channelId: 'schedule' };
      }
      if (data.isLive) {
        const courseName = String(data.course || '').trim();
        const startLabel = String(data.startTime || '').trim();
        return {
          title: 'Buổi học đang bắt đầu',
          body: courseName
            ? `Đã đến giờ vào lớp ${courseName.slice(0, 80)}${startLabel ? ` (${startLabel})` : ''}.`
            : 'Đã đến giờ vào lớp học trực tuyến.',
          channelId: 'schedule',
        };
      }
      return { title: 'Nhắc lịch học', body: 'Bạn sắp có lịch học.', channelId: 'default' };
    }
    case 'schedule:new':
      return { title: 'Lịch học mới', body: 'Bạn có lịch học mới được cập nhật.', channelId: 'schedule' };
    case 'schedule:updated':
    case 'schedule:cancelled':
      return { title: 'Lịch học được cập nhật', body: 'Có thay đổi trong lịch học của bạn.', channelId: 'default' };
    case 'notification': {
      const type = String(data.type || '').toUpperCase();
      if (type === 'MESSAGE') return null;
      if (isPromotionNotification(data)) {
        return {
          title: String(data.title || 'Ưu đãi & Sự kiện từ GiaSuTinHoc24h').slice(0, 100),
          body: String(data.content || 'Xem ngay ưu đãi mới dành cho bạn.').slice(0, 240),
          channelId: 'promo',
        };
      }
      if (data.payload?.kind === 'feed_interaction') {
        return {
          title: String(data.title || 'Thông báo mới').slice(0, 100),
          body: String(data.content || 'Bạn có thông báo mới.').slice(0, 240),
          channelId: 'default',
        };
      }
      if (type === 'FINANCE') {
        return {
          title: 'Thông báo tài chính',
          body: 'Bạn có thông báo mới.',
          channelId: 'default',
        };
      }
      const titles = {
        SYSTEM: 'Thông báo từ trung tâm',
        SCHEDULE: 'Cập nhật lịch học',
        QUIZ: 'Bài kiểm tra mới',
        ASSIGNMENT: 'Thông báo bài tập',
        COURSE: 'Thông báo khóa học',
        EVALUATION: 'Thông báo đánh giá',
        EXAM: 'Thông báo kỳ thi',
      };
      const channelId = type === 'SCHEDULE' ? 'schedule' : 'default';
      if (data.title || data.content) {
        return {
          title: String(data.title || titles[type] || 'Thông báo mới').slice(0, 100),
          body: String(data.content || 'Bạn có thông báo mới.').slice(0, 240),
          channelId,
        };
      }
      return {
        title: titles[type] || 'Thông báo mới',
        body: 'Bạn có thông báo mới.',
        channelId,
      };
    }
    default:
      return null;
  }
}

function preferenceKeyForEvent(eventName, data = {}) {
  switch (eventName) {
    case 'class:reminder':
    case 'class:started':
      return 'scheduleReminders';
    case 'schedule:new':
    case 'schedule:updated':
    case 'schedule:cancelled':
      return 'scheduleChanges';
    case 'message:receive':
      return 'messages';
    case 'call:incoming':
    case 'call:missed':
      return 'calls';
    case 'quiz:assigned':
    case 'assignment:new':
    case 'assignment:deadline':
    case 'assignment:graded':
      return 'assignmentsAndQuizzes';
    case 'notification': {
      if (isPromotionNotification(data)) return 'promotions';
      const type = String(data.type || '').toUpperCase();
      if (type === 'SCHEDULE') return 'scheduleChanges';
      if (type === 'FINANCE' || type === 'COURSE') return 'financeAndCourses';
      if (type === 'QUIZ' || type === 'EXAM' || type === 'EVALUATION' || type === 'ASSIGNMENT') return 'assignmentsAndQuizzes';
      return 'adminAnnouncements';
    }
    default:
      return null;
  }
}

function shouldDeliverToDevice(device, eventName, data = {}) {
  const prefKey = preferenceKeyForEvent(eventName, data);
  const prefs = device?.preferences;
  // Apple Guideline 4.5.4: promotional push requires explicit opt-in
  if (prefKey === 'promotions') {
    return Boolean(prefs?.promotions === true);
  }
  if (!prefs || typeof prefs !== 'object') return true;
  if (prefKey && prefs[prefKey] === false) {
    return false;
  }
  if (eventName === 'class:reminder' && data.offsetMinutes != null && Array.isArray(prefs.reminderOffsetsMinutes)) {
    const offset = Number(data.offsetMinutes);
    if ([1440, 60, 15].includes(offset) && !prefs.reminderOffsetsMinutes.includes(offset)) {
      return false;
    }
  }
  return true;
}

function resolveNotificationCategoryAndLink(eventName, data = {}) {
  const type = String(data.type || '').toUpperCase();
  if (isPromotionNotification(data)) {
    return {
      category: 'promo',
      deepLink: String(data.payload?.deepLink || 'thangtinhoc://notifications'),
    };
  }
  if (data.payload?.kind === 'admin_broadcast') {
    return {
      category: 'message',
      deepLink: String(data.payload?.deepLink || 'thangtinhoc://messages'),
    };
  }
  if (eventName === 'call:incoming' || eventName === 'call:missed') {
    return { category: 'calls', deepLink: 'thangtinhoc://notifications' };
  }
  if (eventName === 'message:receive') {
    const cid = String(data.conversationId || '');
    return {
      category: 'message',
      deepLink: cid ? `thangtinhoc://messages/${encodeURIComponent(cid)}` : 'thangtinhoc://messages',
    };
  }
  if (
    eventName === 'class:reminder'
    || eventName === 'class:started'
    || eventName.startsWith('schedule:')
    || type === 'SCHEDULE'
  ) {
    const sid = String(data.scheduleId || data.payload?.scheduleId || '');
    return {
      category: 'schedule',
      deepLink: sid ? `thangtinhoc://schedule?focusScheduleId=${encodeURIComponent(sid)}` : 'thangtinhoc://schedule',
    };
  }
  if (eventName.startsWith('assignment:') || type === 'ASSIGNMENT') {
    const aid = String(data.assignmentId || data.payload?.assignmentId || '');
    return {
      category: 'default',
      deepLink: aid ? `thangtinhoc://assignments/${encodeURIComponent(aid)}` : 'thangtinhoc://assignments',
    };
  }
  if (eventName === 'quiz:assigned' || type === 'EXAM' || type === 'QUIZ') {
    const qid = String(data.quizId || data.payload?.quizId || '');
    return {
      category: 'default',
      deepLink: qid ? `thangtinhoc://exam/${encodeURIComponent(qid)}` : 'thangtinhoc://notifications',
    };
  }
  if (type === 'FINANCE') {
    return { category: 'default', deepLink: 'thangtinhoc://tuition' };
  }
  if (type === 'COURSE') {
    return { category: 'default', deepLink: 'thangtinhoc://courses' };
  }
  return { category: 'default', deepLink: 'thangtinhoc://notifications' };
}

function logDispatchError(error, eventName) {
  logger.error({ err: error, eventName }, '[MOBILE_PUSH] Failed to send push notification');
}

async function postMessages(messages) {
  for (let offset = 0; offset < messages.length; offset += EXPO_TICKET_LIMIT) {
    const batch = messages.slice(offset, offset + EXPO_TICKET_LIMIT);
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Expo Push Service returned HTTP ${response.status}.`);
    }
    const result = await response.json();
    if (!Array.isArray(result.data) || result.data.length !== batch.length) {
      throw new Error('Expo Push Service returned an invalid ticket response.');
    }
    const tickets = result.data;
    for (let index = 0; index < tickets.length; index += 1) {
      const ticket = tickets[index];
      if (ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        await MobilePushToken.updateOne(
          { token: batch[index]?.to },
          { $set: { enabled: false } },
        );
      } else if (ticket?.status === 'error') {
        logger.warn(
          { error: ticket.message, code: ticket.details?.error },
          '[MOBILE_PUSH] Expo rejected a push notification',
        );
      }
    }
  }
}

function formatMessagePreviewBody(data = {}) {
  const msgType = String(data.messageType || '').toLowerCase();
  if (msgType === 'image') return '📷 Đã gửi một hình ảnh';
  if (msgType === 'file') {
    const fileName = String(data.fileName || '').trim();
    return fileName
      ? `📎 Đã gửi tệp: ${fileName.slice(0, 80)}`
      : '📎 Đã gửi một tệp đính kèm';
  }
  if (msgType === 'sticker') return '😊 Đã gửi một nhãn dán';
  if (msgType === 'gif') return '🎞️ Đã gửi một ảnh động';
  const text = String(data.content || '').replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 160) : 'Bạn vừa nhận được tin nhắn mới.';
}

function makePushMessage(device, notification, eventName, data = {}) {
  const { category, deepLink } = resolveNotificationCategoryAndLink(eventName, data);
  const pushData = {
    event: eventName,
    category,
    deepLink,
  };
  if (data.notificationId) pushData.notificationId = String(data.notificationId);
  if (data.scheduleId || data.payload?.scheduleId) pushData.scheduleId = String(data.scheduleId || data.payload?.scheduleId);
  if (data.conversationId || data.payload?.conversationId) pushData.conversationId = String(data.conversationId || data.payload?.conversationId);
  if (data.assignmentId || data.payload?.assignmentId) pushData.assignmentId = String(data.assignmentId || data.payload?.assignmentId);
  if (data.quizId || data.payload?.quizId) pushData.quizId = String(data.quizId || data.payload?.quizId);
  if (data.offsetMinutes != null) pushData.offsetMinutes = Number(data.offsetMinutes);

  let title = notification.title;
  let body = notification.body;
  let effectiveChannel = notification.channelId;
  let categoryId;
  let ttl;

  if (eventName === 'message:receive') {
    effectiveChannel = 'message';
    categoryId = 'message';
    const conversationId = String(data.conversationId || '');
    const senderName = String(data.senderName || '').trim();
    const groupName = String(data.groupName || '').trim();
    const isGroup = Boolean(data.isGroup || conversationId.startsWith('group_'));
    if (data.senderId) pushData.senderId = String(data.senderId);
    if (data.senderRole) pushData.senderRole = String(data.senderRole);
    if (senderName) pushData.senderName = senderName.slice(0, 80);
    pushData.isGroup = isGroup;
    if (data.groupId) pushData.groupId = String(data.groupId);
    if (groupName) pushData.groupName = groupName.slice(0, 80);
    if (conversationId) pushData.threadId = conversationId;

    if (device?.preferences?.showMessagePreview !== false) {
      if (senderName) {
        title = groupName
          ? `${senderName.slice(0, 50)} · ${groupName.slice(0, 40)}`
          : senderName.slice(0, 80);
      }
      body = formatMessagePreviewBody(data);
    }
  } else if (eventName === 'call:incoming') {
    effectiveChannel = 'calls';
    categoryId = 'calls';
    ttl = 45;
    pushData.callId = String(data.callId || '');
    pushData.conversationId = String(data.conversationId || '');
    const callerName = String(data.caller?.name || '').trim();
    pushData.caller = {
      id: String(data.caller?.id || ''),
      role: String(data.caller?.role || ''),
      name: (callerName || 'Người gọi').slice(0, 100),
    };
    if (callerName) {
      body = `${callerName.slice(0, 80)} đang gọi thoại cho bạn`;
    }
  } else if (eventName === 'call:missed') {
    effectiveChannel = 'calls';
    const callerName = String(data.caller?.name || '').trim();
    if (callerName) {
      body = `Bạn có cuộc gọi nhỡ từ ${callerName.slice(0, 80)}.`;
    }
  } else if (category === 'schedule' || category === 'promo') {
    categoryId = category;
  }

  const message = {
    to: device.token,
    title,
    body,
    priority: notification.priority || 'high',
    channelId: device.soundEnabled ? effectiveChannel : 'silent',
    data: pushData,
    ...(categoryId ? { categoryId } : {}),
    ...(ttl ? { ttl } : {}),
  };
  if (typeof data.badge === 'number' && Number.isFinite(data.badge) && data.badge >= 0) {
    message.badge = data.badge;
  }
  if (device.soundEnabled) message.sound = 'default';
  return message;
}

async function sendToDevices(devices, notification, eventName, data) {
  const eligible = (devices || []).filter((device) => shouldDeliverToDevice(device, eventName, data));
  if (!eligible.length) return;
  await postMessages(eligible.map((device) => makePushMessage(device, notification, eventName, data)));
}

function dispatchToUser(role, userId, eventName, data = {}) {
  const notification = buildEventNotification(eventName, data);
  if (!notification || !userId || !['student', 'teacher'].includes(String(role))) return Promise.resolve(false);
  const dedupKey = buildDedupKey(`${role}:${userId}`, eventName, data);
  if (dedupKey && shouldDeduplicate(dedupKey, eventName === 'class:reminder' ? 90_000 : 20_000)) {
    return Promise.resolve(false);
  }
  return MobilePushToken.find({ userId: String(userId), role, enabled: true })
    .lean()
    .then((devices) => {
      if (!devices.length) return false;
      void sendToDevices(devices, notification, eventName, data)
        .catch((error) => logDispatchError(error, eventName));
      return true;
    })
    .catch((error) => {
      logDispatchError(error, eventName);
      return false;
    });
}

async function resolveBranchReceiverUserIds(branchReceivers) {
  if (!branchReceivers.length) return [];
  const mongoose = require('mongoose');
  const Student = require('../models/Student');
  const Teacher = require('../models/Teacher');
  const resolved = [];
  for (const { role, branchKey } of branchReceivers) {
    const conds = [{ branchCode: branchKey }];
    if (mongoose.Types.ObjectId.isValid(branchKey)) {
      conds.push({ branchId: branchKey });
    }
    const query = conds.length > 1 ? { $or: conds } : conds[0];
    const Model = role === 'student' ? Student : Teacher;
    const docs = await Model.find(role === 'teacher' ? { role: 'teacher', ...query } : query)
      .select('_id')
      .lean();
    for (const doc of docs) {
      if (doc?._id) resolved.push(String(doc._id));
    }
  }
  return resolved;
}

function dispatchToReceivers(receivers, notificationData = {}) {
  const notification = buildEventNotification('notification', notificationData);
  if (!notification) return;
  const receiversList = Array.isArray(receivers) ? receivers : [receivers];
  const userIds = new Set();
  const roles = new Set();
  const branchReceivers = [];

  for (const receiver of receiversList) {
    const key = String(receiver || '');
    if (!key) continue;
    if (key === 'GLOBAL' || key === 'ALL') {
      roles.add('student');
      roles.add('teacher');
    } else if (ROOM_ROLES[key]) {
      ROOM_ROLES[key].forEach((role) => roles.add(role));
    } else {
      const branch = parseBranchReceiver(key);
      if (branch) {
        branchReceivers.push(branch);
      } else if (!key.startsWith('ALL_')) {
        userIds.add(key);
      }
    }
  }
  if (!userIds.size && !roles.size && !branchReceivers.length) return;

  const branchKeyParts = branchReceivers.map((b) => `branch:${b.role}:${b.branchKey}`);
  const dedupKey = buildDedupKey([...userIds, ...roles, ...branchKeyParts].sort().join(','), 'notification', notificationData);
  if (dedupKey && shouldDeduplicate(dedupKey, 20_000)) return;

  Promise.resolve()
    .then(async () => {
      if (branchReceivers.length) {
        const branchIds = await resolveBranchReceiverUserIds(branchReceivers);
        branchIds.forEach((id) => userIds.add(id));
      }
      const targets = [];
      if (userIds.size) targets.push({ userId: { $in: [...userIds] } });
      if (roles.size) targets.push({ role: { $in: [...roles] } });
      if (!targets.length) return [];
      return MobilePushToken.find({ enabled: true, $or: targets }).lean();
    })
    .then((devices) => {
      if (devices.length) {
        return sendToDevices(devices, notification, 'notification', notificationData);
      }
      return undefined;
    })
    .catch((error) => logDispatchError(error, 'notification'));
}

function revokeScheduleReminders(io, { scheduleId, userIds = [] } = {}) {
  const sid = String(scheduleId || '');
  if (!sid) return;
  for (const offset of [1440, 60, 15]) {
    for (const uid of userIds) {
      if (!uid) continue;
      DEDUP_CACHE.delete(`student:${uid}:class:reminder:${sid}:${offset}`);
      DEDUP_CACHE.delete(`teacher:${uid}:class:reminder:${sid}:${offset}`);
    }
  }
  if (io) {
    for (const uid of userIds) {
      if (uid) io.to(String(uid)).emit('schedule:reminder-revoked', { scheduleId: sid });
    }
  }
}

module.exports = {
  buildEventNotification,
  dispatchToReceivers,
  dispatchToUser,
  formatMessagePreviewBody,
  isPromotionNotification,
  makePushMessage,
  parseBranchReceiver,
  preferenceKeyForEvent,
  revokeScheduleReminders,
  shouldDeliverToDevice,
  shouldDeduplicate,
  _test: { DEDUP_CACHE },
};
