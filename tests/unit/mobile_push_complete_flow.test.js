'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

const {
  buildEventNotification,
  formatMessagePreviewBody,
  isPromotionNotification,
  makePushMessage,
  parseBranchReceiver,
  preferenceKeyForEvent,
  shouldDeliverToDevice,
} = require('../../services/mobilePushService');
const { normalizePreferences } = require('../../routes/mobilePushTokenRoutes');

test('buildEventNotification exposes real titles/bodies for study/teacher/center/promo while keeping FINANCE/message private', () => {
  assert.deepEqual(buildEventNotification('notification', {
    type: 'COURSE',
    title: 'Bài giảng mới: Excel PivotTable',
    content: 'Giảng viên vừa đăng bài mới trong khóa học của bạn.',
  }), {
    title: 'Bài giảng mới: Excel PivotTable',
    body: 'Giảng viên vừa đăng bài mới trong khóa học của bạn.',
    channelId: 'default',
  });

  assert.deepEqual(buildEventNotification('notification', {
    type: 'SCHEDULE',
    title: 'Đổi lịch học',
    content: 'Buổi học chuyển sang 19:30 thứ 5.',
  }), {
    title: 'Đổi lịch học',
    body: 'Buổi học chuyển sang 19:30 thứ 5.',
    channelId: 'schedule',
  });

  assert.deepEqual(buildEventNotification('notification', {
    type: 'EVALUATION',
    title: 'Giảng viên đã nhận xét',
    content: 'Điểm thực hành tuần này: 9/10.',
  }), {
    title: 'Giảng viên đã nhận xét',
    body: 'Điểm thực hành tuần này: 9/10.',
    channelId: 'default',
  });

  assert.deepEqual(buildEventNotification('notification', {
    type: 'SYSTEM',
    title: 'Học bổng tháng 12',
    content: 'Giảm 20% khi đăng ký sớm.',
    payload: { kind: 'promotion', isPromotion: true },
  }), {
    title: 'Học bổng tháng 12',
    body: 'Giảm 20% khi đăng ký sớm.',
    channelId: 'promo',
  });

  assert.deepEqual(buildEventNotification('class:reminder', {
    isLive: true,
    course: 'Tin học văn phòng',
    startTime: '19:30',
  }), {
    title: 'Buổi học đang bắt đầu',
    body: 'Đã đến giờ vào lớp Tin học văn phòng (19:30).',
    channelId: 'schedule',
  });

  // Lock-screen privacy preserved
  assert.deepEqual(buildEventNotification('notification', {
    type: 'FINANCE',
    title: 'Đã thu 2.500.000đ',
    content: 'Chi tiết học phí nhạy cảm',
  }), {
    title: 'Thông báo tài chính',
    body: 'Bạn có thông báo mới.',
    channelId: 'default',
  });
  assert.deepEqual(buildEventNotification('message:receive', { content: 'secret' }), {
    title: 'Tin nhắn mới',
    body: 'Bạn vừa nhận được tin nhắn mới.',
    channelId: 'default',
  });
});

test('Apple 4.5.4 promotional opt-in is enforced strictly in preferences and delivery checks', () => {
  const defaults = normalizePreferences({});
  assert.equal(defaults.promotions, false);
  assert.equal(normalizePreferences({ promotions: true }).promotions, true);

  const promoEvent = {
    type: 'SYSTEM',
    title: 'Ưu đãi khóa học',
    content: 'Chi tiết ưu đãi',
    payload: { kind: 'promotion', isPromotion: true },
  };
  assert.equal(isPromotionNotification(promoEvent), true);
  assert.equal(preferenceKeyForEvent('notification', promoEvent), 'promotions');

  assert.equal(shouldDeliverToDevice({ token: 'ExponentPushToken[x]' }, 'notification', promoEvent), false);
  assert.equal(shouldDeliverToDevice({ token: 'ExponentPushToken[x]', preferences: defaults }, 'notification', promoEvent), false);
  assert.equal(
    shouldDeliverToDevice({ token: 'ExponentPushToken[x]', preferences: normalizePreferences({ promotions: true }) }, 'notification', promoEvent),
    true,
  );

  const promoMsg = makePushMessage(
    { token: 'ExponentPushToken[x]', soundEnabled: true },
    { title: 'Ưu đãi', body: 'Nội dung', channelId: 'promo' },
    'notification',
    promoEvent,
  );
  assert.equal(promoMsg.channelId, 'promo');
  assert.equal(promoMsg.data.category, 'promo');

  const broadcastMsg = makePushMessage(
    { token: 'ExponentPushToken[x]', soundEnabled: true },
    { title: 'Thông báo từ Trung tâm', body: 'Nội dung', channelId: 'default' },
    'notification',
    { type: 'SYSTEM', payload: { kind: 'admin_broadcast', deepLink: 'thangtinhoc://messages' } },
  );
  assert.equal(broadcastMsg.data.category, 'message');
  assert.equal(broadcastMsg.data.deepLink, 'thangtinhoc://messages');
});

test('parseBranchReceiver resolves student/teacher branch rooms cleanly', () => {
  assert.deepEqual(parseBranchReceiver('ALL_STUDENT_CS1'), { role: 'student', branchKey: 'CS1' });
  assert.deepEqual(parseBranchReceiver('ALL_TEACHER_64abc1234567890123456789'), {
    role: 'teacher',
    branchKey: '64abc1234567890123456789',
  });
  assert.equal(parseBranchReceiver('ALL_STUDENT'), null);
  assert.equal(parseBranchReceiver('ALL_ADMIN_CS1'), null);
  assert.equal(parseBranchReceiver('GLOBAL'), null);
});

test('Static wiring: chat broadcast push, first-login prompt, promo toggle, and Admin UI options', () => {
  const messageRoutes = read('routes/messageRoutes.js');
  const dispatchMatches = messageRoutes.match(/dispatchToReceivers\(/g) || [];
  assert.ok(dispatchMatches.length >= 2, 'Expected mobile push dispatch in both isBroadcast and /broadcast');

  const authCtx = read('thang-tin-hoc-mobile/src/app/AuthContext.tsx');
  assert.ok(authCtx.includes('ensureMobilePushPermissionOnSignIn'));
  assert.ok(authCtx.includes('registerMobilePushNotifications'));

  const pushClient = read('thang-tin-hoc-mobile/src/services/mobilePushNotifications.ts');
  assert.ok(pushClient.includes('requestPermission = false'));
  assert.ok(pushClient.includes('ensureMobilePushPermissionOnSignIn'));
  assert.ok(pushClient.includes('promotions: false'));

  const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(featureScreens.includes("key: 'promotions'"));
  assert.ok(featureScreens.includes('Khuyến mãi & Sự kiện'));

  const adminPage = read('client/src/components/NotificationCenterPage.jsx');
  assert.ok(adminPage.includes("kind: 'promotion'"));
  assert.ok(adminPage.includes('ALL_STUDENT_${bid}'));
  assert.ok(adminPage.includes('ALL_TEACHER_${bid}'));
});

test('Messenger/Zalo Option 1: rich message preview, privacy toggle, inline reply, call actions, and in-app banner', () => {
  assert.equal(formatMessagePreviewBody({ messageType: 'image' }), '📷 Đã gửi một hình ảnh');
  assert.equal(formatMessagePreviewBody({ messageType: 'file', fileName: 'baitap.xlsx' }), '📎 Đã gửi tệp: baitap.xlsx');
  assert.equal(formatMessagePreviewBody({ messageType: 'sticker' }), '😊 Đã gửi một nhãn dán');
  assert.equal(formatMessagePreviewBody({ messageType: 'gif' }), '🎞️ Đã gửi một ảnh động');
  assert.equal(formatMessagePreviewBody({ content: 'Em nộp bài rồi ạ!' }), 'Em nộp bài rồi ạ!');

  const defaults = normalizePreferences({});
  assert.equal(defaults.showMessagePreview, true);
  assert.equal(normalizePreferences({ showMessagePreview: false }).showMessagePreview, false);

  const dmMsg = makePushMessage(
    { token: 'ExponentPushToken[x]', soundEnabled: true, preferences: defaults },
    { title: 'Tin nhắn mới', body: 'Bạn vừa nhận được tin nhắn mới.', channelId: 'default' },
    'message:receive',
    {
      conversationId: 'group_g1',
      senderId: 'u1',
      senderRole: 'teacher',
      senderName: 'Cô Lan',
      groupName: 'Lớp Excel K12',
      isGroup: true,
      groupId: 'g1',
      content: 'Tối nay kiểm tra nhé các em!',
    },
  );
  assert.equal(dmMsg.title, 'Cô Lan · Lớp Excel K12');
  assert.equal(dmMsg.body, 'Tối nay kiểm tra nhé các em!');
  assert.equal(dmMsg.channelId, 'message');
  assert.equal(dmMsg.categoryId, 'message');
  assert.equal(dmMsg.data.threadId, 'group_g1');

  const maskedMsg = makePushMessage(
    { token: 'ExponentPushToken[x]', soundEnabled: true, preferences: normalizePreferences({ showMessagePreview: false }) },
    { title: 'Tin nhắn mới', body: 'Bạn vừa nhận được tin nhắn mới.', channelId: 'default' },
    'message:receive',
    { conversationId: 'c1', senderName: 'Cô Lan', content: 'Nội dung riêng tư' },
  );
  assert.equal(maskedMsg.title, 'Tin nhắn mới');
  assert.equal(maskedMsg.body, 'Bạn vừa nhận được tin nhắn mới.');

  const callMsg = makePushMessage(
    { token: 'ExponentPushToken[x]', soundEnabled: true, preferences: defaults },
    { title: 'Cuộc gọi đến', body: 'Bạn có một cuộc gọi đến.', channelId: 'calls', priority: 'high' },
    'call:incoming',
    { callId: 'call1', conversationId: 'c1', caller: { id: 't1', role: 'teacher', name: 'Thầy Thắng' } },
  );
  assert.equal(callMsg.channelId, 'calls');
  assert.equal(callMsg.categoryId, 'calls');
  assert.equal(callMsg.ttl, 45);
  assert.equal(callMsg.body, 'Thầy Thắng đang gọi thoại cho bạn');

  const missedMsg = makePushMessage(
    { token: 'ExponentPushToken[x]', soundEnabled: true, preferences: defaults },
    { title: 'Cuộc gọi nhỡ', body: 'Bạn có một cuộc gọi nhỡ.', channelId: 'calls' },
    'call:missed',
    { caller: { name: 'Thầy Thắng' } },
  );
  assert.equal(missedMsg.body, 'Bạn có cuộc gọi nhỡ từ Thầy Thắng.');

  const pushClient = read('thang-tin-hoc-mobile/src/services/mobilePushNotifications.ts');
  assert.ok(pushClient.includes('QUICK_REPLY'));
  assert.ok(pushClient.includes('ACCEPT_CALL'));
  assert.ok(pushClient.includes('REJECT_CALL'));

  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.ok(rootNav.includes('InAppMessageBanner'));
  assert.ok(rootNav.includes('MOBILE_NOTIFICATION_ACTIONS.QUICK_REPLY'));
  assert.ok(rootNav.includes('MOBILE_NOTIFICATION_ACTIONS.ACCEPT_CALL'));
  assert.ok(rootNav.includes('MOBILE_NOTIFICATION_ACTIONS.REJECT_CALL'));

  const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(featureScreens.includes("key: 'showMessagePreview'"));
});
